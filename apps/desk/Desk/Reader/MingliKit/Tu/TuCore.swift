import SwiftUI
import UIKit

// 原文旁的图:画法的公共部分(尺寸、字、五行色、箭头)与总入口 TuView。
// 阅读页里是一张静态的画(TuAttachment 用 ImageRenderer 画进排版),点开的大图页(TuPage)与沉浸阅读用的是同一个视图。

/// 画图用的尺寸:宽、放大倍数(随正文字号)、主题色。图里的字按几何算,不再叠系统「文字大小」(正文字号已由读者自己定)。
struct TuCtx {
    var width: CGFloat
    var u: CGFloat = 1
    var accent: Color
    var accent2: Color
    var study: StudyPack? = nil
    var pack: BookPack? = nil
    /// 这张图里有扩展 B 区以后的字(小字改用带生僻字回落的那款)
    var rare = false

    func song(_ s: CGFloat, bold: Bool = false) -> Font { Fonts.song(s * u, bold: bold, grow: Fonts.fixed) }
    func sys(_ s: CGFloat, _ w: Font.Weight = .regular) -> Font { rare ? Fonts.sysExt(s * u, w) : Fonts.sys(s * u, weight: w, grow: Fonts.fixed) }
    /// 正文字号 → 图里的倍数。默认 21 点时为 1;窄屏上不放得太大,免得一行只剩几个字。
    static func scale(fontSize: CGFloat, width: CGFloat) -> CGFloat {
        let s = min(max(fontSize / 21, 0.86), 1.5)
        return min(s, max(1, width / 330))
    }
    func with(width w: CGFloat) -> TuCtx { var c = self; c.width = w; return c }
}

/// 一张图:题 + 画 + 说明。inPage:阅读页里的(带细框);大图页自己有外壳。
struct TuView: View {
    let tu: Tu
    let ctx: TuCtx
    var framed: Bool

    init(tu: Tu, ctx: TuCtx, framed: Bool = true) {
        var c = ctx; c.rare = Fonts.hasRare(tu.title) || Fonts.hasRare(tu.say) || tu.d.hasRare
        self.tu = tu; self.ctx = c; self.framed = framed
    }

    private var inner: CGFloat { ctx.width - (framed ? 28 * min(ctx.u, 1.2) : 0) }

    var body: some View {
        VStack(alignment: .leading, spacing: 11 * ctx.u) {
            if !tu.title.isEmpty {
                HStack(alignment: .firstTextBaseline, spacing: 7 * ctx.u) {
                    RoundedRectangle(cornerRadius: 1).fill(ctx.accent).frame(width: 2.5, height: 12 * ctx.u).offset(y: 1.5)
                    Text(tu.title).font(ctx.sys(14, .semibold)).foregroundStyle(Ink.text)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            TuBody(tu: tu, ctx: ctx.with(width: inner)).frame(maxWidth: .infinity)
            if tu.cite {
                Text("\u{300C}\(tu.k)\u{300D}").font(ctx.song(13)).lineSpacing(3 * ctx.u).foregroundStyle(Ink.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if !tu.say.isEmpty {
                Text(tu.say).font(ctx.sys(12.5)).lineSpacing(3 * ctx.u).foregroundStyle(Ink.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(framed ? 14 * min(ctx.u, 1.2) : 0)
        .frame(width: ctx.width, alignment: .leading)
        .background {
            if framed {
                RoundedRectangle(cornerRadius: 12).fill(Ink.card.opacity(0.72))
                    .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(ctx.accent.opacity(0.22), lineWidth: 0.8))
            }
        }
        .environment(\.dynamicTypeSize, .large)
    }
}

/// 按画法分派。
struct TuBody: View {
    let tu: Tu
    let ctx: TuCtx
    var body: some View {
        let d = tu.d
        switch tu.kind {
        case .fig: if let f = d["fig"] { TuFig(fig: Fig(f), ctx: ctx) }
        case .rel: TuRel(d: d, ctx: ctx)
        case .verse: TuVerse(d: d, ctx: ctx)
        case .ping: TuPing(d: d, ctx: ctx)
        case .jar: TuJar(d: d, ctx: ctx)
        case .hill: TuHill(d: d, ctx: ctx)
        case .zhi: TuZhi(d: d, ctx: ctx)
        case .bar: TuBar(d: d, ctx: ctx)
        case .gong: TuGong(d: d, ctx: ctx)
        case .yao: TuYao(d: d, ctx: ctx)
        case .pan: TuPan(d: d, ctx: ctx)
        case .scene: TuScene(d: d, ctx: ctx)
        case .xiang: TuXiangView(d: d, ctx: ctx)
        case .vs: TuVs(d: d, ctx: ctx)
        case .art: TuArt(d: d, ctx: ctx)
        case .tiyong: if let i = d["ex"]?.int, let e = ctx.study?.meihua[safe: i] { TuTiyong(e: e, ctx: ctx) }
        case .kit:
            if let i = d["fi"]?.int, let f = ctx.study?.figs[safe: i] {
                FigKitView(fig: f, accent: ctx.accent, accent2: ctx.accent2, study: ctx.study, pack: ctx.pack).frame(maxWidth: 360)
            }
        }
    }
}

// MARK: 小件

enum TuColor {
    /// 字的颜色:干支、五行字按五行;卦、十神等用墨色。
    static func of(_ t: String) -> Color {
        guard let c = t.first.map(String.init) else { return Ink.text }
        if notWuxing.contains(t) { return Ink.text }
        if t.count <= 2, let w = GanzhiRules.wuxingOf(c) ?? (GanzhiRules.wuxing.contains(c) ? c : nil) { return WuxingColor.of(w) }
        return Ink.text
    }
    /// 打头的字碰巧是干支、五行字,说的却不是它(「子孙」不是子水)。
    static let notWuxing: Set<String> = ["子孙", "子息", "子女", "子平", "未来", "金银", "土地"]
    static func wx(_ w: String?) -> Color? { w.flatMap { WuxingColor.ui[$0] }.map { Color($0) } }
}

enum TuText {
    /// 几行字:字符串(自带换行)或数组(一项一行)。
    static func lines(_ v: JSONValue?) -> String? {
        let s = v?.string ?? v?.array.map { $0.compactMap(\.string).joined(separator: "\n") }
        return s?.isEmpty == false ? s : nil
    }
}

/// 关系的线:生(顺)实线、泄同生、克朱线、合双线、冲折线、护 / 助虚线、不(拦住了)虚线打叉。
enum TuRelKind: String {
    case sheng = "生", ke = "克", xie = "泄", he = "合", chong = "冲", hu = "护", zhu = "助", gen = "根", tou = "透", xing = "刑", hai = "害", zhi = "制", hua = "化", to = "到"
    var color: Color {
        switch self {
        case .ke, .zhi, .chong, .xing, .hai: return Ink.cinnabar
        case .sheng, .zhu, .hu, .gen: return WuxingColor.of("木")
        case .xie, .hua: return WuxingColor.of("水")
        case .he, .tou: return WuxingColor.of("土")
        case .to: return Ink.soft
        }
    }
    var dashed: Bool { self == .hu || self == .gen || self == .xie }
    var arrow: Bool { !(self == .he || self == .chong || self == .hai) }
}

/// 一条线:从 a 到 b(曲度 bend:正数往左手边弯),末端箭头;blocked 在中点打叉。
struct TuArrow: View {
    let a: CGPoint, b: CGPoint
    let kind: TuRelKind
    var bend: CGFloat = 0
    var blocked = false
    var u: CGFloat = 1

    /// 线上的一点(f 从 0 到 1):编号要让开正中那个叉时用。
    static func point(_ a: CGPoint, _ b: CGPoint, bend: CGFloat, at f: CGFloat) -> CGPoint {
        let m = mid(a, b, bend: bend), c = CGPoint(x: 2 * m.x - (a.x + b.x) / 2, y: 2 * m.y - (a.y + b.y) / 2), g = 1 - f
        return CGPoint(x: g * g * a.x + 2 * g * f * c.x + f * f * b.x, y: g * g * a.y + 2 * g * f * c.y + f * f * b.y)
    }
    static func mid(_ a: CGPoint, _ b: CGPoint, bend: CGFloat) -> CGPoint {
        let dx = b.x - a.x, dy = b.y - a.y, l = max(hypot(dx, dy), 1)
        return CGPoint(x: (a.x + b.x) / 2 + dy / l * bend, y: (a.y + b.y) / 2 - dx / l * bend)
    }
    var body: some View {
        Canvas { g, _ in
            let m = Self.mid(a, b, bend: bend)
            // 二次曲线过 m:控制点 = 2m - (a+b)/2
            let c = CGPoint(x: 2 * m.x - (a.x + b.x) / 2, y: 2 * m.y - (a.y + b.y) / 2)
            var p = Path(); p.move(to: a); p.addQuadCurve(to: b, control: c)
            let col = kind.color.opacity(blocked ? 0.55 : 0.9)
            let w = 1.7 * u
            let dash: [CGFloat] = blocked || kind.dashed ? [4 * u, 3 * u] : []
            if kind == .he {
                g.stroke(p, with: .color(col), style: StrokeStyle(lineWidth: w * 2.4, lineCap: .round))
                g.stroke(p, with: .color(Ink.card), style: StrokeStyle(lineWidth: w * 0.9, lineCap: .round))
            } else {
                g.stroke(p, with: .color(col), style: StrokeStyle(lineWidth: w, lineCap: .round, dash: dash))
            }
            func head(_ tip: CGPoint, _ from: CGPoint) {
                let t = atan2(tip.y - from.y, tip.x - from.x), s = 7 * u
                var h = Path(); h.move(to: tip)
                h.addLine(to: CGPoint(x: tip.x - s * cos(t - 0.42), y: tip.y - s * sin(t - 0.42)))
                h.addLine(to: CGPoint(x: tip.x - s * cos(t + 0.42), y: tip.y - s * sin(t + 0.42)))
                h.closeSubpath()
                g.fill(h, with: .color(col))
            }
            if kind.arrow { head(b, c) }
            if kind == .chong { head(b, c); head(a, c) }
            if blocked {
                let s = 5 * u
                var x = Path()
                x.move(to: CGPoint(x: m.x - s, y: m.y - s)); x.addLine(to: CGPoint(x: m.x + s, y: m.y + s))
                x.move(to: CGPoint(x: m.x + s, y: m.y - s)); x.addLine(to: CGPoint(x: m.x - s, y: m.y + s))
                g.stroke(x, with: .color(Ink.cinnabar), style: StrokeStyle(lineWidth: 2.2 * u, lineCap: .round))
            }
        }
        .allowsHitTesting(false)
    }
}

/// 一个字的圆牌(干支按五行着色);lit 实底,dim 退淡。
struct TuDisc: View {
    let t: String
    var sub: String = ""
    var lit = false, dim = false
    var size: CGFloat = 40
    let ctx: TuCtx
    var tint: Color? = nil
    var body: some View {
        let col = tint ?? TuColor.of(t)
        let long = t.count > 2
        VStack(spacing: 2 * ctx.u) {
            Text(t).font(ctx.song(t.count == 1 ? size * 0.5 / ctx.u : t.count == 2 ? size * 0.36 / ctx.u : 14, bold: true))
                .foregroundStyle(lit ? Color(UIColor.pair("#FFFFFF", "#171513")) : col)
                .lineLimit(1).fixedSize()
                .padding(.horizontal, long ? 10 * ctx.u : 0)
                .frame(minWidth: size, minHeight: long ? size * 0.8 : size)
                .background {
                    if long { Capsule().fill(lit ? col : Ink.card).overlay(Capsule().strokeBorder(col.opacity(0.75), lineWidth: 1.2)) }
                    else { Circle().fill(lit ? col : Ink.card).overlay(Circle().strokeBorder(col.opacity(0.75), lineWidth: 1.2)) }
                }
            if !sub.isEmpty {
                Text(sub).font(ctx.sys(11)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).lineLimit(2).fixedSize()
            }
        }
        .opacity(dim ? 0.38 : 1)
    }
}

/// 原文那几个字(带直角引号的宋体小字)。
struct TuQuote: View {
    let o: String
    let ctx: TuCtx
    var size: CGFloat = 13.5
    var color: Color = Ink.text
    var body: some View {
        Text("\u{300C}" + o + "\u{300D}").font(ctx.song(size)).foregroundStyle(color).lineSpacing(2.5 * ctx.u)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// 白话图解同款结构,收紧成阅读页里的尺寸:两三栏对照一律并排、一条一条的左头右文;其余几种直接用白话那一套。
struct TuFig: View {
    let fig: Fig
    let ctx: TuCtx
    var body: some View {
        if fig.kind == .cols, (2...3).contains(fig.cols.count) { cols }
        else if fig.kind == .rows, let most = fig.items.map({ $0.head.count }).max(), most > 0, most <= 9 { rows(most) }
        else if fig.kind == .table { table }
        else { FigPlain(fig: fig, ctx: FigContext(accent: ctx.accent, accent2: ctx.accent2, book: nil, chapter: 0, width: ctx.width)) }
    }
    private var cols: some View {
        let u = ctx.u, n = CGFloat(fig.cols.count), w = (ctx.width - (n - 1) * 8 * u) / n
        let tone: [Color] = [ctx.accent, ctx.accent2, WuxingColor.of("土")]
        return HStack(alignment: .top, spacing: 8 * u) {
            ForEach(Array(fig.cols.enumerated()), id: \.offset) { i, c in
                VStack(alignment: .leading, spacing: 6 * u) {
                    Text(c.head).font(ctx.song(15, bold: true)).foregroundStyle(tone[i]).fixedSize(horizontal: false, vertical: true)
                    Rectangle().fill(tone[i].opacity(0.35)).frame(height: 1)
                    ForEach(Array(c.lines.enumerated()), id: \.offset) { _, l in
                        VStack(alignment: .leading, spacing: 1 * u) {
                            if !l.head.isEmpty { Text(l.head).font(ctx.sys(13, l.body.isEmpty ? .regular : .semibold)).foregroundStyle(l.accent ? tone[i] : Ink.text) }
                            ForEach(Array(l.body.enumerated()), id: \.offset) { _, b in Text(b).font(ctx.sys(12.5)).foregroundStyle(Ink.soft) }
                        }
                        .lineSpacing(2.5 * u).fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                }
                .padding(9 * u).frame(width: w, alignment: .leading).frame(maxHeight: .infinity)
                .background(tone[i].opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
            }
        }
        .fixedSize(horizontal: false, vertical: true)
    }
    /// 表:列宽按各列最长的字数分,放不下就折行——图是整张画出来的,不能像白话页那样横着滑。
    private var table: some View {
        let u = ctx.u, rows = fig.rows, heads = fig.heads
        let n = max(heads.count, rows.map(\.count).max() ?? 0)
        let ws = Self.widths(rows, heads: heads, n: n, width: ctx.width, u: u)
        func line(_ r: [String], head: Bool) -> some View {
            HStack(alignment: .top, spacing: 0) {
                ForEach(0..<n, id: \.self) { j in
                    Text(r[safe: j] ?? "")
                        .font(head ? ctx.sys(12.5, .semibold) : j == 0 ? ctx.song(14, bold: true) : ctx.sys(13))
                        .foregroundStyle(head ? ctx.accent : j == 0 ? Ink.text : Ink.soft).lineSpacing(2 * u)
                        .padding(.horizontal, 7 * u).padding(.vertical, 7 * u)
                        .frame(width: ws[j], alignment: .leading).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        return VStack(alignment: .leading, spacing: 0) {
            if heads.contains(where: { !$0.isEmpty }) { line(heads, head: true).background(ctx.accent.opacity(0.11)) }
            ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                line(r, head: false).background(i % 2 == 1 ? ctx.accent.opacity(0.04) : .clear)
                    .overlay(alignment: .top) { if i > 0 { Rectangle().fill(Ink.line).frame(height: 0.6) } }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 9))
        .overlay(RoundedRectangle(cornerRadius: 9).stroke(ctx.accent.opacity(0.2), lineWidth: 0.8))
    }
    /// 列宽:先按各列最长一段的字数分,再保底——头一列四个字以内、别的列三个字以内不折行(折了就成一竖列),差的从宽列里匀。
    static func widths(_ rows: [[String]], heads: [String], n: Int, width: CGFloat, u: CGFloat) -> [CGFloat] {
        let most = (0..<n).map { j in
            (rows.map { $0[safe: j] ?? "" } + [heads[safe: j] ?? ""]).map { s in s.split(whereSeparator: { $0 == "\n" || $0 == " " }).map(\.count).max() ?? 0 }.max() ?? 0
        }
        let want = most.map { CGFloat(min(max($0, 2), 12)) + ($0 <= 2 ? 2 : 1.4) }
        let floor = most.enumerated().map { j, m in m <= (j == 0 ? 4 : 3) ? CGFloat(m) * (j == 0 ? 14.4 : 13.4) * u + 15 * u : 0 }
        let plain = want.map { width * $0 / max(1, want.reduce(0, +)) }
        var fixed = [Int: CGFloat]()
        while true {
            let left = width - fixed.values.reduce(0, +), rest = (0..<n).filter { fixed[$0] == nil }, sum = rest.map { want[$0] }.reduce(0, +)
            // 别的列也要留得下三个字,不然就照比例分
            guard !rest.isEmpty, left > CGFloat(rest.count) * 54 * u else { return plain }
            let ws = (0..<n).map { fixed[$0] ?? left * want[$0] / max(1, sum) }
            let short = rest.filter { ws[$0] < floor[$0] - 0.5 }
            if short.isEmpty { return ws }
            for j in short { fixed[j] = floor[j] }
        }
    }
    private func rows(_ most: Int) -> some View {
        let u = ctx.u, hw = min(CGFloat(most) * 15 * u + 6, ctx.width * 0.44)
        return VStack(alignment: .leading, spacing: 8 * u) {
            ForEach(Array(fig.items.enumerated()), id: \.offset) { i, it in
                HStack(alignment: .firstTextBaseline, spacing: 10 * u) {
                    Text(it.head).font(ctx.song(14.5, bold: true)).foregroundStyle(it.accent ? Ink.cinnabar : ctx.accent).frame(width: hw, alignment: .leading).fixedSize(horizontal: false, vertical: true)
                    Text((it.body + it.children.map(\.head)).joined(separator: "\n")).font(ctx.sys(13)).lineSpacing(2.5 * u).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                if i < fig.items.count - 1 { Rectangle().fill(Ink.line).frame(height: 0.6) }
            }
        }
    }
}

extension JSONValue {
    /// 里头有没有扩展 B 区以后的字(图的小字据此换带生僻字回落的那款)。
    var hasRare: Bool {
        switch self {
        case .string(let s): Fonts.hasRare(s)
        case .array(let a): a.contains { $0.hasRare }
        case .object(let o): o.values.contains { $0.hasRare }
        default: false
        }
    }
}
