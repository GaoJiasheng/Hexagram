import SwiftUI
import UIKit
import CoreText

// 白话图的「照原图画」:没有结构化数据的图,内容包里带一串绘图指令(块上的 draw 字段),这里解释、画出来。
// 指令由 scripts/desk/svg-art.mjs 从站内 SVG 压成,指令表见 docs/desk-baihua-spec.md §2.1,两边必须一致。

/// 内容包里的一张图:画布宽高、指令串、图里的字(一段一行,按指令里出现的先后)。
struct SvgDraw: Hashable {
    var w: CGFloat
    var h: CGFloat
    var d: String
    var x: String

    init(w: CGFloat, h: CGFloat, d: String, x: String) { self.w = w; self.h = h; self.d = d; self.x = x }

    init?(_ v: JSONValue) {
        guard case .number(let w)? = v["w"], case .number(let h)? = v["h"], w > 0, h > 0, let d = v["d"]?.string, !d.isEmpty else { return nil }
        self.init(w: w, h: h, d: d, x: v["x"]?.string ?? "")
    }

    var size: CGSize { CGSize(width: w, height: h) }
}

/// 图里的颜色只有十一种名目(站内的 CSS 变量),按 App 的主题色上色。
enum SvgInk: UInt8 {
    case ink = 0x69, soft = 0x73, faint = 0x66          // i s f
    case accent = 0x63, wash = 0x62, seal = 0x75        // c 主色 · b 主色淡底 · u 朱砂
    case line = 0x6C, card = 0x72, paper = 0x70         // l r p
    case ochre = 0x6F, azure = 0x61                     // o a
}

/// 一套配色:主色随书、纸色随书、其余是全 App 的墨色;明暗两色在 resolve 时定下来,之后可以跨线程用。
struct SvgPalette: @unchecked Sendable {
    private let colors: [SvgInk: CGColor]

    @MainActor init(accent: Color, paper: Color, env: EnvironmentValues) {
        let dark = env.colorScheme == .dark
        let cg: (Color) -> CGColor = { $0.resolve(in: env).cgColor }
        colors = [
            .ink: cg(Ink.text), .soft: cg(Ink.soft), .faint: cg(Ink.faint),
            .accent: cg(accent), .wash: cg(accent.opacity(dark ? 0.14 : 0.09)), .seal: cg(Ink.cinnabar),
            .line: cg(Ink.line), .card: cg(Ink.card), .paper: cg(paper),
            .ochre: cg(WuxingColor.of("土")), .azure: cg(WuxingColor.of("水")),
        ]
    }

    func color(_ c: SvgInk, _ alpha: CGFloat) -> CGColor {
        let base = colors[c] ?? UIColor.gray.cgColor
        return alpha >= 1 ? base : (base.copy(alpha: base.alpha * alpha) ?? base)
    }
}

/// 解释好的一张图:一步一步的画法。字在这里就排成 CTLine(颜色画的时候再给),之后不可变,可以在后台线程画。
final class SvgProgram: @unchecked Sendable {
    struct Paint { var ink: SvgInk; var alpha: CGFloat }
    struct Stroke { var paint: Paint; var width: CGFloat; var dash: [CGFloat]; var cap: CGLineCap; var join: CGLineJoin }
    struct Run { var text: String; var line: CTLine; var width: CGFloat; var paint: Paint?; var size: CGFloat }
    struct Chunk { var x: CGFloat; var y: CGFloat; var anchor: Int; var runs: [Run]; var width: CGFloat { runs.reduce(0) { $0 + $1.width } }
        /// 第一个字的左边
        var left: CGFloat { x - (anchor == 1 ? width / 2 : anchor == 2 ? width : 0) }
    }
    enum Step {
        case transform(CGAffineTransform), clip(CGPath), layer(CGFloat), pop
        case shape(CGPath, fill: Paint?, stroke: Stroke?)
        case text(Chunk)
    }

    let size: CGSize
    let steps: [Step]
    /// 指令读到底、字也刚好用完(单测与样张用;坏了也照画读得懂的那一截)。
    let complete: Bool

    private static let cache: NSCache<NSString, SvgProgram> = { let c = NSCache<NSString, SvgProgram>(); c.countLimit = 60; return c }()
    static func of(_ d: SvgDraw) -> SvgProgram {
        let key = (d.d + "\u{1}" + d.x) as NSString
        if let p = cache.object(forKey: key) { return p }
        let p = SvgProgram(d)
        cache.setObject(p, forKey: key)
        return p
    }

    init(_ draw: SvgDraw) {
        size = draw.size
        var steps: [Step] = []
        var texts = draw.x.isEmpty ? [][...] : draw.x.split(separator: "\n", omittingEmptySubsequences: false)[...]
        var r = Reader(draw.d)
        // 画笔状态,缺省值与 svg-art.mjs 的 now 一致
        var fill: SvgInk? = .ink, fillA: CGFloat = 1, stroke: SvgInk?, strokeA: CGFloat = 1, width: CGFloat = 1, dash: [CGFloat] = []
        var cap = CGLineCap.butt, join = CGLineJoin.miter
        var fs: CGFloat = 16, bold = false, anchor = 0, kern: CGFloat = 0
        var chunk: Chunk?
        func flush() { if let c = chunk { steps.append(.text(c)); chunk = nil } }
        func shape(_ p: CGPath, open: Bool = false) {
            let s = stroke.map { Stroke(paint: Paint(ink: $0, alpha: strokeA), width: width, dash: dash, cap: cap, join: join) }
            steps.append(.shape(p, fill: open ? nil : fill.map { Paint(ink: $0, alpha: fillA) }, stroke: s))
        }
        var depth = 0, ok = true
        loop: while let op = r.op() {
            switch op {
            case "f": fill = r.ink()
            case "s": stroke = r.ink()
            case "F": fillA = r.nums().first ?? 1
            case "S": strokeA = r.nums().first ?? 1
            case "w": width = r.nums().first ?? 1
            case "d": dash = r.nums()
            case "k": cap = [.butt, .round, .square][safe: Int(r.nums().first ?? 0)] ?? .butt
            case "j": join = [.miter, .round, .bevel][safe: Int(r.nums().first ?? 0)] ?? .miter
            case "z": fs = r.nums().first ?? 16
            case "b": bold = r.nums().first == 1
            case "a": anchor = Int(r.nums().first ?? 0)
            case "e": kern = r.nums().first ?? 0
            case "t", "T":
                let p = r.nums()
                guard let s = texts.popFirst() else { ok = false; break loop }
                if op == "T" {
                    flush()
                    guard p.count == 2 else { ok = false; break loop }
                    chunk = Chunk(x: p[0], y: p[1], anchor: anchor, runs: [])
                }
                chunk?.runs.append(Self.run(String(s), fs: fs, bold: bold, kern: kern, paint: fill.map { Paint(ink: $0, alpha: fillA) }))
            default:
                flush()
                let p: [CGFloat] = op == "P" || op == "K" ? [] : r.nums()
                switch op {
                case "M" where p.count == 6: steps.append(.transform(CGAffineTransform(a: p[0], b: p[1], c: p[2], d: p[3], tx: p[4], ty: p[5]))); depth += 1
                case "{" where p.count == 1: steps.append(.layer(p[0])); depth += 1
                case "K": guard let q = r.path() else { ok = false; break loop }; steps.append(.clip(q)); depth += 1
                case "}": guard depth > 0 else { ok = false; break loop }; depth -= 1; steps.append(.pop)
                case "P": guard let q = r.path() else { ok = false; break loop }; shape(q)
                case "R" where p.count >= 4: shape(Self.rect(p[0], p[1], p[2], p[3], rx: p[safe: 4] ?? 0, ry: p[safe: 5] ?? p[safe: 4] ?? 0))
                case "C" where p.count == 3: shape(Self.ellipse(p[0], p[1], p[2], p[2]))
                case "E" where p.count == 4: shape(Self.ellipse(p[0], p[1], p[2], p[3]))
                case "L" where p.count == 4: shape(Self.poly(p, close: false), open: true)
                case "G" where p.count >= 4 && p.count % 2 == 0: shape(Self.poly(p, close: true))
                case "Y" where p.count >= 4 && p.count % 2 == 0: shape(Self.poly(p, close: false))
                default: ok = false; break loop          // 不认识的指令(更新的内容包):画到这里为止
                }
            }
        }
        flush()
        while depth > 0 { steps.append(.pop); depth -= 1; ok = false }
        self.steps = steps
        complete = ok && r.atEnd && texts.isEmpty
    }

    /// 图里的字,一处一段(同一处换了颜色、粗细的几截接在一起),按画的先后。旁白读它。
    var texts: [String] {
        steps.compactMap { if case .text(let c) = $0 { return c.runs.map(\.text).joined() } else { return nil } }
    }
    /// 图里最小的字号(画布坐标);没有字给 nil。
    var minFont: CGFloat? {
        steps.compactMap { if case .text(let c) = $0 { return c.runs.map(\.size).min() } else { return nil } }.min()
    }

    // MARK: 画

    /// 把整张图画进 rect(坐标原点在左上、y 向下的上下文;UIKit、SwiftUI Canvas 都是)。
    func draw(in cg: CGContext, rect: CGRect, palette: SvgPalette) {
        cg.saveGState()
        cg.translateBy(x: rect.minX, y: rect.minY)
        cg.scaleBy(x: rect.width / size.width, y: rect.height / size.height)
        cg.clip(to: CGRect(origin: .zero, size: size))      // 与浏览器一样:画布以外的不显示
        cg.setMiterLimit(4)
        var layers: [Bool] = []      // 每一层是不是整体透明的那种(收的时候要先合上)
        for s in steps {
            switch s {
            case .transform(let t): cg.saveGState(); cg.concatenate(t); layers.append(false)
            case .clip(let p): cg.saveGState(); cg.addPath(p); cg.clip(); layers.append(false)
            case .layer(let a): cg.saveGState(); cg.setAlpha(a); cg.beginTransparencyLayer(auxiliaryInfo: nil); layers.append(true)
            case .pop:
                if layers.popLast() == true { cg.endTransparencyLayer() }
                cg.restoreGState()
            case .shape(let p, let fill, let stroke):
                if let fill { cg.setFillColor(palette.color(fill.ink, fill.alpha)); cg.addPath(p); cg.fillPath() }
                if let stroke, stroke.width > 0 {
                    cg.setStrokeColor(palette.color(stroke.paint.ink, stroke.paint.alpha))
                    cg.setLineWidth(stroke.width); cg.setLineCap(stroke.cap); cg.setLineJoin(stroke.join)
                    cg.setLineDash(phase: 0, lengths: stroke.dash)
                    cg.addPath(p); cg.strokePath()
                }
            case .text(let c):
                var x = c.left
                cg.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
                for r in c.runs {
                    if let p = r.paint {
                        cg.setFillColor(palette.color(p.ink, p.alpha))
                        cg.textPosition = CGPoint(x: x, y: c.y)
                        CTLineDraw(r.line, cg)
                    }
                    x += r.width
                }
            }
        }
        cg.restoreGState()
    }

    // MARK: 字与形

    /// 一截字:App 的宋体(带生僻字回落);字距加在每个字后面(含最后一个),宽度也算上,与浏览器的 letter-spacing 一致。
    private static func run(_ s: String, fs: CGFloat, bold: Bool, kern: CGFloat, paint: Paint?) -> Run {
        var at: [NSAttributedString.Key: Any] = [.font: Fonts.uiSong(fs, bold: bold), NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true]
        if kern != 0 { at[.kern] = kern }
        let a = NSMutableAttributedString(string: s, attributes: at)
        // 相邻的全角标点挤掉中间半个字(」「 、」， 一类):浏览器默认这么排(CSS text-spacing-trim),图就是照那个宽度画的
        let u = Array(s.utf16)
        for i in u.indices.dropLast() where squeeze(u[i], u[i + 1]) { a.addAttribute(.kern, value: kern - fs / 2, range: NSRange(location: i, length: 1)) }
        let line = CTLineCreateWithAttributedString(a)
        return Run(text: s, line: line, width: CTLineGetTypographicBounds(line, nil, nil, nil), paint: paint, size: fs)
    }

    private static let openers = Set("「『（《〈【〔［｛〖“‘".utf16), closers = Set("」』）》〉】〕］｝〗”’，。、．；：？！".utf16), dots = Set("・\u{3000}".utf16)
    // 半角括号自己不收,但会让旁边的全角标点收
    private static let halfOpen = Set("([{".utf16), halfClose = Set(")]}".utf16)
    /// 这两个全角标点挨着时,中间的空要不要收掉半个字:前后都是开的;或前面是收的、后面随便哪一类。
    static func squeeze(_ a: UInt16, _ b: UInt16) -> Bool {
        if openers.contains(b) { return openers.contains(a) || closers.contains(a) || dots.contains(a) || halfOpen.contains(a) }
        return closers.contains(a) && (closers.contains(b) || dots.contains(b) || halfClose.contains(b))
    }

    private static func poly(_ p: [CGFloat], close: Bool) -> CGPath {
        let q = CGMutablePath()
        for i in stride(from: 0, to: p.count - 1, by: 2) {
            if i == 0 { q.move(to: CGPoint(x: p[0], y: p[1])) } else { q.addLine(to: CGPoint(x: p[i], y: p[i + 1])) }
        }
        if close { q.closeSubpath() }
        return q
    }
    // 圆与圆角框自己描:起笔的地方、走向与 SVG 一致,虚线的断口才落在同样的位置
    private static let k: CGFloat = 0.5522847498
    private static func ellipse(_ x: CGFloat, _ y: CGFloat, _ rx: CGFloat, _ ry: CGFloat) -> CGPath {
        let q = CGMutablePath()
        q.move(to: CGPoint(x: x + rx, y: y))
        q.addCurve(to: CGPoint(x: x, y: y + ry), control1: CGPoint(x: x + rx, y: y + k * ry), control2: CGPoint(x: x + k * rx, y: y + ry))
        q.addCurve(to: CGPoint(x: x - rx, y: y), control1: CGPoint(x: x - k * rx, y: y + ry), control2: CGPoint(x: x - rx, y: y + k * ry))
        q.addCurve(to: CGPoint(x: x, y: y - ry), control1: CGPoint(x: x - rx, y: y - k * ry), control2: CGPoint(x: x - k * rx, y: y - ry))
        q.addCurve(to: CGPoint(x: x + rx, y: y), control1: CGPoint(x: x + k * rx, y: y - ry), control2: CGPoint(x: x + rx, y: y - k * ry))
        q.closeSubpath()
        return q
    }
    private static func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, rx: CGFloat, ry: CGFloat) -> CGPath {
        guard rx > 0, ry > 0 else { return poly([x, y, x + w, y, x + w, y + h, x, y + h], close: true) }
        let q = CGMutablePath(), a = rx * (1 - k), b = ry * (1 - k), r = x + w, m = y + h
        q.move(to: CGPoint(x: x + rx, y: y))
        q.addLine(to: CGPoint(x: r - rx, y: y))
        q.addCurve(to: CGPoint(x: r, y: y + ry), control1: CGPoint(x: r - a, y: y), control2: CGPoint(x: r, y: y + b))
        q.addLine(to: CGPoint(x: r, y: m - ry))
        q.addCurve(to: CGPoint(x: r - rx, y: m), control1: CGPoint(x: r, y: m - b), control2: CGPoint(x: r - a, y: m))
        q.addLine(to: CGPoint(x: x + rx, y: m))
        q.addCurve(to: CGPoint(x: x, y: m - ry), control1: CGPoint(x: x + a, y: m), control2: CGPoint(x: x, y: m - b))
        q.addLine(to: CGPoint(x: x, y: y + ry))
        q.addCurve(to: CGPoint(x: x + rx, y: y), control1: CGPoint(x: x, y: y + b), control2: CGPoint(x: x + a, y: y))
        q.closeSubpath()
        return q
    }

    // MARK: 读指令

    private struct Reader {
        let s: [UInt8]
        var i = 0
        init(_ t: String) { s = Array(t.utf8) }
        var atEnd: Bool { i >= s.count }

        mutating func op() -> Character? {
            guard i < s.count else { return nil }
            defer { i += 1 }
            return Character(UnicodeScalar(s[i]))
        }
        /// f / s 后面的一个字母;n 与不认识的都当没有。
        mutating func ink() -> SvgInk? {
            guard i < s.count else { return nil }
            defer { i += 1 }
            return SvgInk(rawValue: s[i])
        }
        /// 一串数:空格或负号隔开,整数部分是 0 时省掉(.5、-.5)。
        mutating func nums() -> [CGFloat] {
            var out: [CGFloat] = []
            while i < s.count {
                if s[i] == 0x20 { i += 1; continue }
                let start = i
                var neg = false, v = 0.0, scale = 0.0, digits = 0
                if s[i] == 0x2D { neg = true; i += 1 }
                while i < s.count {
                    let c = s[i]
                    if c >= 0x30, c <= 0x39 { digits += 1; if scale == 0 { v = v * 10 + Double(c - 0x30) } else { v += Double(c - 0x30) * scale; scale /= 10 } }
                    else if c == 0x2E, scale == 0 { scale = 0.1 }
                    else { break }
                    i += 1
                }
                if digits == 0 { i = start; break }
                out.append(CGFloat(neg ? -v : v))
            }
            return out
        }
        /// 路径:绝对坐标的 m l c q z 五种,到分号为止。
        mutating func path() -> CGPath? {
            let q = CGMutablePath()
            while let c = op() {
                if c == ";" { return q }
                let p = nums()
                if c != "m", q.isEmpty { return nil }
                switch c {
                case "m" where p.count == 2: q.move(to: CGPoint(x: p[0], y: p[1]))
                case "l" where p.count == 2: q.addLine(to: CGPoint(x: p[0], y: p[1]))
                case "q" where p.count == 4: q.addQuadCurve(to: CGPoint(x: p[2], y: p[3]), control: CGPoint(x: p[0], y: p[1]))
                case "c" where p.count == 6: q.addCurve(to: CGPoint(x: p[4], y: p[5]), control1: CGPoint(x: p[0], y: p[1]), control2: CGPoint(x: p[2], y: p[3]))
                case "z": q.closeSubpath()
                default: return nil
                }
            }
            return nil
        }
    }
}
