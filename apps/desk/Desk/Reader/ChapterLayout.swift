import UIKit

extension NSAttributedString.Key {
    /// 这段文字属于第几段(0 起);章题等不属于任何段的为 -1。续读、划线都靠它把屏上的字对回段号。
    static let deskSeg = NSAttributedString.Key("desk.seg")
    /// 带注释的字词:值是 "段下标:注释下标"。
    static let deskNote = NSAttributedString.Key("desk.note")
    /// 观数:这处注的词(TermSeen 的值:「c:概念id」/「p:词头」,一章里第二处起尾上加「*」)。画线时按它决定还画不画(看过的词、重复的词不画)。
    static let deskTerm = NSAttributedString.Key("desk.term")
    /// 展开的译文段:值是底色框底边在末行字下面留出的高度。
    static let deskTrans = NSAttributedString.Key("desk.trans")
    /// 正文本身(不含爻题、条号等前缀和段尾换行):值是层名,"o" 原文 · "t" 译文。划线的偏移按它算。
    static let deskLayer = NSAttributedString.Key("desk.layer")
    /// 划线:值是划线 id。只是文字属性,不影响排版(加删划线不重新分页)。
    static let deskHL = NSAttributedString.Key("desk.hl")
    /// 可点开说明卡的段名、爻题、篇首说明:值是「卡键」或「卡键|爻题」(见 StudyCardRef)。
    static let deskCard = NSAttributedString.Key("desk.card")
    /// 低一格排的段(周易的传文):值是缩进量。展开的译文框照它让出左边。
    static let deskIndent = NSAttributedString.Key("desk.indent")
    /// 左侧细线(rule 样式的段,故事、引文):值是这道线属于哪一节(节键;不在节里的是「#段号」)。
    /// 值相同、前后相连的几段画成一道线;两节紧挨着时值不同,线在中间断开。
    static let deskRule = NSAttributedString.Key("desk.rule")
    /// 互指(读法包 xrefs):值是逗号分隔的记号,「f3」= 第 3 条互指的出发处(这几个字说的是别处),「t3」= 第 3 条的被指处。
    /// 同几个字落在几条互指上的,记号并在一起。下面一道细实线由 DeskLayoutManager 自己画——不用 .underlineStyle,
    /// 那样与注释词的点线只能留一种;自己画在字的下沿之下,两道线并存,也不碰排版。
    static let deskXref = NSAttributedString.Key("desk.xref")
    /// 说话人(读法包 marks[].says,规格 §2 F):值是说话人的键。只打在点得开(有汇读或人物卡)的名字上;着色另由 .foregroundColor 管。
    static let deskSpeaker = NSAttributedString.Key("desk.speaker")
    /// 引书的说话人(speakers[].kind == "book",如「诗云」):值是「说话人键|互指记号」,记号是同一处那条跨书互指(f3),没有就空——
    /// 点了走那条互指的预览条,空的不响应。不打 .deskSpeaker(不出人物卡)。
    static let deskCite = NSAttributedString.Key("desk.cite")
    /// 按步分开显示的步名行与它后面的摊开行(规格 §2 I 末):值是第几步(0 起)。分页防孤行、页首判步、旁白改念法靠它。
    static let deskStep = NSAttributedString.Key("desk.step")
    /// 破绽(伪书读法包 flaws,规格 §5.1 M):值是逗号分隔的 flaws 下标。字下面一道警示色的波浪线由 DeskLayoutManager 画
    /// (注释是点线、互指是实线、破绽是波浪线,三样分得开);只打属性,不碰排版。
    static let deskFlaw = NSAttributedString.Key("desk.flaw")
    /// 章首前置条(规格 §6.3)上的一个概念小签:值是「组|概念 id」。底下的圆角底色由 DeskLayoutManager 画,
    /// 打开过的卡(ConceptSeen)画时整签变淡——不进排版,读过一张卡回来不重排、只重画。
    static let deskChip = NSAttributedString.Key("desk.chip")
    /// 前置条这一行(值是「这一章要用到:十神、月令……」,旁白念它)。
    static let deskNeeds = NSAttributedString.Key("desk.needs")
    /// 一段里从中间另起的节头(颜氏家训一段开了几则事例,规格 §1 layers.head):值是节键。分页防孤行靠它(节头不落栏底)。
    static let deskHead = NSAttributedString.Key("desk.head")
    /// 格律行(规格 §8.8 W1)上的一个平仄符号:值是「p / z / r / d / .」,后面可接「|色号」(入韵句句末那一符描成本部的颜色)。
    /// 字本身是一个全角空白占位,圆由 DeskLayoutManager 画(○ 平 · ● 仄与入声 · ◐ 两读 · ◌ 韵书未收)——画时取色,深浅外观自己跟着变。
    static let deskTone = NSAttributedString.Key("desk.tone")
    /// 格律行上的韵部小签(「人 十一真」):值是色号(0 不着色)。框与底色由 DeskLayoutManager 画。
    static let deskRhyme = NSAttributedString.Key("desk.rhyme")
    /// 格律这一段(凡例行与各段下的格律行):值是给读屏念的话。旁白把它单独当一个元素,不并进下一段。
    static let deskProsody = NSAttributedString.Key("desk.prosody")
    /// 原文旁的图(MingliKit/Tu):值是旁白念的话。
    static let deskTu = NSAttributedString.Key("desk.tu")
    /// 命例的四柱签(观数,规格 desk-mingli-interactive-design §3 第 1 条):值是读法包 pillars 的全书下标。
    /// 字的五行色由 .foregroundColor 管;每个干支下的小块、整枚的细框与末尾的「›」由 DeskLayoutManager 画(不进排版)。
    static let deskPillar = NSAttributedString.Key("desk.pillar")
    /// 这一处四柱有「一步步拆」:签尾的「›」换成一枚「拆」字小章(值恒为 true)。
    static let deskGuide = NSAttributedString.Key("desk.guide")
    /// 增删卜易的装卦表(观数第 5 批):值是读法包 guali 的下标。整张表一圈细框、行间空格换成同段换行(一字换一字,偏移不动),由 DeskLayoutManager 画框。
    static let deskGua = NSAttributedString.Key("desk.gua")
    /// 例句里的卦名(「巽之涣」):值是 guali 下标;画法同四柱签的框与「›」。
    static let deskGuaName = NSAttributedString.Key("desk.guaName")
}

extension UIColor {
    /// 辨伪的警示色:暗赭红,深色外观提亮一档(伪书的常驻标、破绽波浪线、拆这一卷入口)。
    static let inkWarn = pair("#9A3B1C", "#E38D62")
}

/// 给展开的译文画一块带左侧色条的圆角底色(TextKit 自带的背景色只能画直角、贴字)。
final class DeskLayoutManager: NSLayoutManager, NSLayoutManagerDelegate {
    var tint: UIColor = .systemTeal

    override init() {
        super.init()
        delegate = self
    }
    required init?(coder: NSCoder) {
        super.init(coder: coder)
        delegate = self
    }

    /// 四柱签整枚不断行(观数第 3 批收第 2 批的粗糙):签里任何一个字前面都不许折行——一行排不下就整枚挪到下一行,
    /// 不再把「丙寅」断成「丙」「寅」两截。签比一整行还长时 TextKit 自会按字折(实际不会:签至多十来个字)。
    func layoutManager(_ layoutManager: NSLayoutManager, shouldBreakLineByWordBeforeCharacterAt charIndex: Int) -> Bool {
        guard let ts = textStorage, charIndex > 0, charIndex < ts.length else { return true }
        guard let v = ts.attribute(.deskPillar, at: charIndex, effectiveRange: nil) as? Int,
              ts.attribute(.deskPillar, at: charIndex - 1, effectiveRange: nil) as? Int == v else { return true }
        return false
    }
    /// 划线 id → (颜色, 有无批注)。画底色时按 storage 上的 .deskHL 查这里。
    var hlStyle: [String: (color: Int, note: Bool)] = [:]
    /// 正在闪的范围与当前透明度(跳转后让落点闪两下)。
    var flashRange: NSRange?
    var flashAlpha: CGFloat = 0
    /// 显示用的单页文本框(ColumnTextView)只装这一栏的字;判断「划线 / 译文块是不是在这里收尾」要回到整章的 storage 看。
    /// source 是整章的 storage,sourceOffset 是本栏第一个字在整章里的下标;为 nil 时就是整章自己。
    weak var source: NSTextStorage?
    var sourceOffset = 0

    /// 本地下标 i 处某属性在整章里的完整范围(换回本地下标;可能超出本地 storage 的两头)。
    private func fullRange(_ key: NSAttributedString.Key, at i: Int, local ts: NSTextStorage) -> NSRange {
        var r = NSRange()
        if let src = source, sourceOffset + i < src.length {
            _ = src.attribute(key, at: sourceOffset + i, longestEffectiveRange: &r, in: NSRange(location: 0, length: src.length))
            r.location -= sourceOffset
        } else {
            _ = ts.attribute(key, at: i, longestEffectiveRange: &r, in: NSRange(location: 0, length: ts.length))
        }
        return r
    }

    /// 只在这几个字上画底色(本地下标);单栏文本框里扩出来的上下文不画。nil 不限。
    var drawLimit: NSRange?

    override func drawBackground(forGlyphRange shown: NSRange, at origin: CGPoint) {
        super.drawBackground(forGlyphRange: shown, at: origin)
        guard let ts = textStorage else { return }
        var chars = characterRange(forGlyphRange: shown, actualGlyphRange: nil)
        var glyphsToShow = shown
        if let lim = drawLimit {
            chars = NSIntersectionRange(chars, lim)
            guard chars.length > 0 else { return }
            glyphsToShow = glyphRange(forCharacterRange: chars, actualCharacterRange: nil)
        }
        defer {
            drawHighlights(ts, chars: chars, glyphsToShow: glyphsToShow, origin: origin)
            if let f = flashRange, flashAlpha > 0.01 {
                let r = NSIntersectionRange(f, chars)
                if r.length > 0 {
                    for b in lineBoxes(ts, glyphs: glyphRange(forCharacterRange: r, actualCharacterRange: nil), origin: origin) {
                        tint.withAlphaComponent(flashAlpha).setFill()
                        UIBezierPath(roundedRect: b.insetBy(dx: -3, dy: -1), cornerRadius: 5).fill()
                    }
                }
            }
        }
        // 互指的细实线:贴在字的下沿(下伸部)之下,注释词的点线在基线附近,两道分得开
        ts.enumerateAttribute(.deskXref, in: chars) { v, r, _ in
            guard v != nil else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            tint.withAlphaComponent(0.75).setFill()
            for b in lineBoxes(ts, glyphs: g, origin: origin) {
                UIBezierPath(rect: CGRect(x: b.minX, y: b.maxY + 0.5, width: b.width, height: 1)).fill()
            }
        }
        // 破绽的波浪线:在字的下沿之下;同几个字上还有互指的实线,波浪线再往下让开一道
        ts.enumerateAttribute(.deskFlaw, in: chars) { v, r, _ in
            guard v != nil else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            var withXref = false
            ts.enumerateAttribute(.deskXref, in: r) { x, _, stop in if x != nil { withXref = true; stop.pointee = true } }
            UIColor.inkWarn.setStroke()
            for b in lineBoxes(ts, glyphs: g, origin: origin) {
                let wave = Self.wave(from: b.minX, to: b.maxX, y: b.maxY + (withXref ? 4.2 : 2.2), amplitude: 1.3, length: 5)
                wave.lineWidth = 1.1
                wave.stroke()
            }
        }
        drawPillarSigns(ts, chars: chars, glyphsToShow: glyphsToShow, origin: origin)
        drawGuaSigns(ts, chars: chars, glyphsToShow: glyphsToShow, origin: origin)
        // 前置条的小签:圆角底色;打开过的淡一些(字在 drawGlyphs 里一并变淡)
        ts.enumerateAttribute(.deskChip, in: chars) { v, r, _ in
            guard let v = v as? String else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            let seen = Self.chipSeen(v)
            for b in lineBoxes(ts, glyphs: g, origin: origin) {
                let box = b.insetBy(dx: 0, dy: -b.height * 0.14)
                tint.withAlphaComponent(seen ? 0.045 : 0.11).setFill()
                UIBezierPath(roundedRect: box, cornerRadius: box.height / 2).fill()
            }
        }
        drawProsody(ts, chars: chars, glyphsToShow: glyphsToShow, origin: origin)
        for b in ruleLines(ts, chars: chars, glyphsToShow: glyphsToShow) {
            tint.withAlphaComponent(0.55).setFill()
            UIBezierPath(roundedRect: b.offsetBy(dx: origin.x, dy: origin.y), cornerRadius: b.width / 2).fill()
        }
        for b in transBoxes(ts, chars: chars, glyphsToShow: glyphsToShow) {
            let box = b.offsetBy(dx: origin.x, dy: origin.y)
            tint.withAlphaComponent(0.09).setFill()
            UIBezierPath(roundedRect: box, cornerRadius: 12).fill()
            tint.withAlphaComponent(0.75).setFill()
            UIBezierPath(roundedRect: CGRect(x: box.minX, y: box.minY + 10, width: 3.5, height: max(box.height - 20, 4)), cornerRadius: 2).fill()
        }
    }

    /// 装卦表(增删卜易):整张表(本栏里看得见的几行)一块圆角底色 + 细框,右下角一枚「卦例盘 ›」小记;
    /// 例句卦名:同四柱签,每行一截细框、末字后「›」。
    private func drawGuaSigns(_ ts: NSTextStorage, chars: NSRange, glyphsToShow: NSRange, origin: CGPoint) {
        ts.enumerateAttribute(.deskGua, in: chars) { v, r, _ in
            guard v != nil else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            // 框按整张表(本栏里有的几行)算,不按这一次要画的几个字形——不然分几次画时框会错成几截
            let full = fullRange(.deskGua, at: r.location, local: ts)
            let local = NSIntersectionRange(full, NSRange(location: 0, length: ts.length))
            let boxes = lineBoxes(ts, glyphs: glyphRange(forCharacterRange: local, actualCharacterRange: nil), origin: origin)
            guard var u = boxes.first else { return }
            for b in boxes.dropFirst() { u = u.union(b) }
            let font = ts.attribute(.font, at: r.location, effectiveRange: nil) as? UIFont
            let endsHere = NSMaxRange(full) <= ts.length
            let label = NSAttributedString(string: "卦例盘 ›", attributes: [.font: UIFont.systemFont(ofSize: max(11, (font?.pointSize ?? 20) * 0.5), weight: .semibold), .foregroundColor: tint.withAlphaComponent(0.85)])
            let lsz = label.size()
            var box = CGRect(x: u.minX - 6, y: u.minY - 6, width: u.width + 18, height: u.height + 12)
            if endsHere { box.size.height += lsz.height + 2; box.size.width = max(box.width, lsz.width + 24) }
            let path = UIBezierPath(roundedRect: box, cornerRadius: 10)
            tint.withAlphaComponent(0.05).setFill(); path.fill()
            tint.withAlphaComponent(0.45).setStroke(); path.lineWidth = 0.9; path.stroke()
            if endsHere { label.draw(at: CGPoint(x: box.maxX - lsz.width - 10, y: box.maxY - lsz.height - 5)) }
        }
        ts.enumerateAttribute(.deskGuaName, in: chars) { v, r, _ in
            guard v != nil else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            let boxes = lineBoxes(ts, glyphs: g, origin: origin)
            let full = fullRange(.deskGuaName, at: r.location, local: ts)
            let endsHere = NSMaxRange(full) <= NSMaxRange(r)
            for (bi, b) in boxes.enumerated() {
                let box = b.insetBy(dx: -4, dy: -b.height * 0.08)
                let path = UIBezierPath(roundedRect: box, cornerRadius: 6)
                tint.withAlphaComponent(0.07).setFill(); path.fill()
                tint.withAlphaComponent(0.55).setStroke(); path.lineWidth = 0.9; path.stroke()
                if bi == boxes.count - 1, endsHere, let font = ts.attribute(.font, at: NSMaxRange(r) - 1, effectiveRange: nil) as? UIFont {
                    let w = font.pointSize * 0.62
                    let cx = box.maxX - 4 - w * 0.5, cy = box.midY, h = font.pointSize * 0.22
                    let chev = UIBezierPath()
                    chev.move(to: CGPoint(x: cx - h * 0.45, y: cy - h)); chev.addLine(to: CGPoint(x: cx + h * 0.45, y: cy)); chev.addLine(to: CGPoint(x: cx - h * 0.45, y: cy + h))
                    chev.lineWidth = 1.5; chev.lineCapStyle = .round; chev.lineJoinStyle = .round
                    tint.withAlphaComponent(0.85).setStroke(); chev.stroke()
                }
            }
        }
    }

    /// 注释词的线:看过的词、同一章里重复的词不再画(TermSeen;只有打了 .deskTerm 的观数各书)。字照样点得开。
    override func drawUnderline(forGlyphRange glyphRange: NSRange, underlineType underlineVal: NSUnderlineStyle, baselineOffset: CGFloat, lineFragmentRect lineRect: CGRect,
                                lineFragmentGlyphRange lineGlyphRange: NSRange, containerOrigin: CGPoint) {
        if let ts = textStorage, glyphRange.length > 0 {
            let c = characterIndexForGlyph(at: glyphRange.location)
            if c < ts.length, let t = ts.attribute(.deskTerm, at: c, effectiveRange: nil) as? String, TermSeen.hidden(t) { return }
        }
        super.drawUnderline(forGlyphRange: glyphRange, underlineType: underlineVal, baselineOffset: baselineOffset, lineFragmentRect: lineRect, lineFragmentGlyphRange: lineGlyphRange, containerOrigin: containerOrigin)
    }

    /// 四柱签:整枚一圈细框(跨行的每行一截)、每个干支下一道小块(左半干的五行色、右半支的五行色)、末字后的「›」。
    private func drawPillarSigns(_ ts: NSTextStorage, chars: NSRange, glyphsToShow: NSRange, origin: CGPoint) {
        ts.enumerateAttribute(.deskPillar, in: chars) { v, r, _ in
            guard v != nil else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            let boxes = lineBoxes(ts, glyphs: g, origin: origin)
            let full = fullRange(.deskPillar, at: r.location, local: ts)
            let endsHere = NSMaxRange(full) <= NSMaxRange(r)
            for (bi, b) in boxes.enumerated() {
                let box = b.insetBy(dx: -4, dy: -b.height * 0.08)
                let path = UIBezierPath(roundedRect: box, cornerRadius: 6)
                tint.withAlphaComponent(0.06).setFill(); path.fill()
                tint.withAlphaComponent(0.55).setStroke(); path.lineWidth = 0.9; path.stroke()
                if bi == boxes.count - 1, endsHere, let font = ts.attribute(.font, at: NSMaxRange(r) - 1, effectiveRange: nil) as? UIFont {
                    // 「拆」小章 / 「›」:画在末字让出的字距里
                    if ts.attribute(.deskGuide, at: r.location, effectiveRange: nil) != nil {
                        let side = font.pointSize * 0.8
                        let q = CGRect(x: box.maxX - 3 - side, y: box.midY - side / 2, width: side, height: side)
                        tint.setFill(); UIBezierPath(roundedRect: q, cornerRadius: side * 0.24).fill()
                        let t = NSAttributedString(string: "拆", attributes: [.font: UIFont.systemFont(ofSize: side * 0.68, weight: .bold), .foregroundColor: UIColor.white])
                        let z = t.size(); t.draw(at: CGPoint(x: q.midX - z.width / 2, y: q.midY - z.height / 2))
                        continue
                    }
                    let w = font.pointSize * 0.62
                    let cx = box.maxX - 4 - w * 0.5, cy = box.midY, h = font.pointSize * 0.22
                    let chev = UIBezierPath()
                    chev.move(to: CGPoint(x: cx - h * 0.45, y: cy - h)); chev.addLine(to: CGPoint(x: cx + h * 0.45, y: cy)); chev.addLine(to: CGPoint(x: cx - h * 0.45, y: cy + h))
                    chev.lineWidth = 1.5; chev.lineCapStyle = .round; chev.lineJoinStyle = .round
                    tint.withAlphaComponent(0.85).setStroke(); chev.stroke()
                }
            }
            // 每个干支(相连的一干一支)下一道小块
            let str = ts.string as NSString
            var k = r.location
            while k + 1 < NSMaxRange(r) {
                let c0 = str.substring(with: NSRange(location: k, length: 1)), c1 = str.substring(with: NSRange(location: k + 1, length: 1))
                guard GanzhiRules.isGan(c0), GanzhiRules.isZhi(c1) else { k += 1; continue }
                let gr = NSIntersectionRange(glyphRange(forCharacterRange: NSRange(location: k, length: 2), actualCharacterRange: nil), glyphsToShow)
                if gr.length == 2, let tc = textContainer(forGlyphAt: gr.location, effectiveRange: nil) {
                    let g0 = boundingRect(forGlyphRange: NSRange(location: gr.location, length: 1), in: tc).offsetBy(dx: origin.x, dy: origin.y)
                    let g1 = boundingRect(forGlyphRange: NSRange(location: gr.location + 1, length: 1), in: tc).offsetBy(dx: origin.x, dy: origin.y)
                    if abs(g0.midY - g1.midY) < 2 {
                        let font = ts.attribute(.font, at: k, effectiveRange: nil) as? UIFont
                        let lf = lineFragmentRect(forGlyphAt: gr.location, effectiveRange: nil)
                        let y = origin.y + lf.minY + location(forGlyphAt: gr.location).y + (font?.pointSize ?? 20) * 0.16
                        let w0 = GanzhiRules.ganWuxing(c0).flatMap { WuxingColor.ui[$0] } ?? .inkSoft
                        let w1 = GanzhiRules.zhiWuxing(c1).flatMap { WuxingColor.ui[$0] } ?? .inkSoft
                        let l = UIBezierPath(roundedRect: CGRect(x: g0.minX + 1.5, y: y, width: g0.width - 2, height: 3.2), byRoundingCorners: [.topLeft, .bottomLeft], cornerRadii: CGSize(width: 1.6, height: 1.6))
                        w0.setFill(); l.fill()
                        let rr = UIBezierPath(roundedRect: CGRect(x: g1.minX + 0.5, y: y, width: min(g1.width, font.map { $0.pointSize } ?? g1.width) - 2, height: 3.2), byRoundingCorners: [.topRight, .bottomRight], cornerRadii: CGSize(width: 1.6, height: 1.6))
                        w1.setFill(); rr.fill()
                    }
                }
                k += 2
            }
        }
    }

    /// 格律行(规格 §8.8 W1):平仄符号一字一圆(○ 平 · ● 仄 / 入声 · ◐ 两读 · ◌ 韵书未收),韵部小签一圈细框(同部同色)。
    /// 符号的字是全角空白占位,这里按字形框画;颜色在画的时候取,深浅外观切换不用重排。
    private func drawProsody(_ ts: NSTextStorage, chars: NSRange, glyphsToShow: NSRange, origin: CGPoint) {
        let ink = UIColor.inkSoft
        ts.enumerateAttribute(.deskTone, in: chars) { v, r, _ in
            guard let v = v as? String, let code = v.first else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0, let font = ts.attribute(.font, at: r.location, effectiveRange: nil) as? UIFont else { return }
            let color = v.split(separator: "|").dropFirst().first.flatMap { Int($0) }.flatMap(RhymeColor.of) ?? ink
            for gi in g.location..<NSMaxRange(g) {
                guard let tc = textContainer(forGlyphAt: gi, effectiveRange: nil) else { continue }
                let box = boundingRect(forGlyphRange: NSRange(location: gi, length: 1), in: tc)
                var lineR = NSRange()
                let lf = lineFragmentRect(forGlyphAt: gi, effectiveRange: &lineR)
                let base = lf.minY + location(forGlyphAt: gi).y
                // 格的中线:这一字到下一字(同一行)的起点之间——格宽含字距补的那一截
                let x0 = lf.minX + location(forGlyphAt: gi).x
                let x1 = gi + 1 < NSMaxRange(lineR) ? lf.minX + location(forGlyphAt: gi + 1).x : box.maxX
                let d = font.pointSize * 0.62
                let c = CGPoint(x: origin.x + (x1 > x0 ? (x0 + x1) / 2 : box.midX), y: origin.y + base - font.capHeight * 0.5)
                Self.toneMark(code, in: CGRect(x: c.x - d / 2, y: c.y - d / 2, width: d, height: d), color: color, faint: .inkFaint)
            }
        }
        ts.enumerateAttribute(.deskRhyme, in: chars) { v, r, _ in
            guard let n = v as? Int else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            let color = RhymeColor.of(n)
            for b in lineBoxes(ts, glyphs: g, origin: origin) {
                let box = b.insetBy(dx: 0, dy: b.height * 0.06)
                let p = UIBezierPath(roundedRect: box, cornerRadius: 4)
                if let color {
                    color.withAlphaComponent(0.12).setFill(); p.fill()
                    color.withAlphaComponent(0.55).setStroke()
                } else {
                    UIColor.inkFaint.withAlphaComponent(0.6).setStroke()
                }
                p.lineWidth = 0.8
                p.stroke()
            }
        }
    }

    /// 画一个平仄符号(阅读页与格律表单共用一套画法):p 空心 · z / r 实心 · d 左半实 · . 虚线圈(淡)。
    static func toneMark(_ code: Character, in rect: CGRect, color: UIColor, faint: UIColor) {
        let lw = max(1, rect.width * 0.14)
        let ring = UIBezierPath(ovalIn: rect.insetBy(dx: lw / 2, dy: lw / 2))
        ring.lineWidth = lw
        switch code {
        case "z", "r":
            color.setFill(); UIBezierPath(ovalIn: rect).fill()
        case "d":
            color.setStroke(); ring.stroke()
            let half = UIBezierPath()
            half.addArc(withCenter: CGPoint(x: rect.midX, y: rect.midY), radius: rect.width / 2, startAngle: .pi / 2, endAngle: .pi * 1.5, clockwise: true)
            half.close()
            color.setFill(); half.fill()
        case "p":
            color.setStroke(); ring.stroke()
        default:
            ring.setLineDash([lw * 0.9, lw * 1.1], count: 2, phase: 0)
            faint.setStroke(); ring.stroke()
        }
    }

    /// 小签的值「组|id」→ 这张卡打开过没有。
    static func chipSeen(_ v: String) -> Bool {
        let p = v.split(separator: "|", maxSplits: 1).map(String.init)
        return p.count == 2 && ConceptSeen.isSeen(p[0], p[1])
    }

    /// 打开过的概念小签,字画淡(只在有 .deskChip 的书上分段画;别的书照旧一次画完)。
    override func drawGlyphs(forGlyphRange glyphsToShow: NSRange, at origin: CGPoint) {
        guard let ts = textStorage, let ctx = UIGraphicsGetCurrentContext() else { super.drawGlyphs(forGlyphRange: glyphsToShow, at: origin); return }
        let chars = characterRange(forGlyphRange: glyphsToShow, actualGlyphRange: nil)
        var faded: [NSRange] = []
        ts.enumerateAttribute(.deskChip, in: chars) { v, r, _ in
            guard let v = v as? String, Self.chipSeen(v) else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            if g.length > 0 { faded.append(g) }
        }
        guard !faded.isEmpty else { super.drawGlyphs(forGlyphRange: glyphsToShow, at: origin); return }
        var cur = glyphsToShow.location
        for f in faded.sorted(by: { $0.location < $1.location }) {
            if f.location > cur { super.drawGlyphs(forGlyphRange: NSRange(location: cur, length: f.location - cur), at: origin) }
            ctx.saveGState()
            ctx.setAlpha(UITraitCollection.current.userInterfaceStyle == .dark ? 0.62 : 0.42)      // 深色底上 0.42 几乎看不见(庄子「无为」)
            super.drawGlyphs(forGlyphRange: f, at: origin)
            ctx.restoreGState()
            cur = NSMaxRange(f)
        }
        if cur < NSMaxRange(glyphsToShow) { super.drawGlyphs(forGlyphRange: NSRange(location: cur, length: NSMaxRange(glyphsToShow) - cur), at: origin) }
    }

    /// 一道波浪线(破绽):从 x0 到 x1,中线 y,半个波长一段二次曲线。
    static func wave(from x0: CGFloat, to x1: CGFloat, y: CGFloat, amplitude a: CGFloat, length l: CGFloat) -> UIBezierPath {
        let p = UIBezierPath()
        p.move(to: CGPoint(x: x0, y: y))
        var x = x0, up = true
        while x < x1 {
            let nx = min(x + l / 2, x1)
            p.addQuadCurve(to: CGPoint(x: nx, y: y), controlPoint: CGPoint(x: (x + nx) / 2, y: y + (up ? -a : a) * 2))
            x = nx; up.toggle()
        }
        p.lineCapStyle = .round
        return p
    }

    /// rule 样式的细线(容器坐标,未加 origin):同一节连着的段画成一道,贴栏的左边。
    /// 跨栏 / 跨页:这一节在本栏之前就开始了,线从本栏第一行的行框顶上起;在本栏之后还没完,线画到本栏最后一行的行框底——
    /// 上下两栏的线因此首尾相接。是否「之前开始 / 之后未完」回到整章的 storage 判断(单栏文本框只装了这一栏的字)。
    func ruleLines(_ ts: NSTextStorage, chars: NSRange, glyphsToShow: NSRange) -> [CGRect] {
        var out: [CGRect] = []
        ts.enumerateAttribute(.deskRule, in: chars) { v, r, _ in
            guard v != nil else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            var firstLF = CGRect.null, lastLF = CGRect.null
            enumerateLineFragments(forGlyphRange: g) { lf, _, _, _, _ in if firstLF.isNull { firstLF = lf }; lastLF = lf }
            guard !firstLF.isNull else { return }
            let full = self.fullRange(.deskRule, at: r.location, local: ts)
            let startsHere = full.location >= r.location
            let endsHere = NSMaxRange(full) <= NSMaxRange(r) && NSMaxRange(g) == NSMaxRange(self.glyphRange(forCharacterRange: r, actualCharacterRange: nil))
            let boxes = self.lineBoxes(ts, glyphs: g, origin: .zero)
            let top = startsHere ? (boxes.first?.minY ?? firstLF.minY) + 2 : firstLF.minY
            let bottom = endsHere ? (boxes.last?.maxY ?? lastLF.maxY) - 2 : lastLF.maxY
            guard bottom > top else { return }
            out.append(CGRect(x: 2, y: top, width: 2, height: bottom - top))
        }
        return out
    }

    /// 展开译文的底色框(容器坐标,未加 origin)。chars / glyphsToShow:这次要画的字与字形。
    func transBoxes(_ ts: NSTextStorage, chars: NSRange, glyphsToShow: NSRange) -> [CGRect] {
        var out: [CGRect] = []
        ts.enumerateAttribute(.deskTrans, in: chars) { v, r, _ in
            guard let pad = v as? CGFloat else { return }
            let g = NSIntersectionRange(glyphRange(forCharacterRange: r, actualCharacterRange: nil), glyphsToShow)
            guard g.length > 0 else { return }
            var box = CGRect.null
            var lastUsed = CGRect.null
            enumerateLineFragments(forGlyphRange: g) { lf, used, _, _, _ in box = box.union(lf); lastUsed = used }
            guard !box.isNull else { return }
            // 只有译文真在这一栏收尾,底边才落在末行字下 pad 处;跨到下一栏的,这一栏照行框画满
            let endsHere = NSMaxRange(g) == NSMaxRange(self.glyphRange(forCharacterRange: r, actualCharacterRange: nil))
                && NSMaxRange(self.fullRange(.deskTrans, at: r.location, local: ts)) <= NSMaxRange(r)
            // 底边从末行的字(usedRect)往下量,不从行框往上扣段后留白:排版器在两种情况下不给末行带段后留白——
            // 文字流的最后一段(单栏文本框装的字正好止于这段译文),和栏底放不下留白时。照「行框 − 留白」扣,末行就被扣掉了。
            if endsHere, !lastUsed.isNull { box.size.height = lastUsed.maxY + pad - box.minY }
            if let ind = ts.attribute(.deskIndent, at: r.location, effectiveRange: nil) as? CGFloat { box.origin.x += ind; box.size.width -= ind }
            out.append(box)
        }
        return out
    }

    /// 划线:每行一块圆角淡色底,高度贴着字(按字体的上下沿算,不含行距);带批注的在末行右上角点一个小圆点。
    private func drawHighlights(_ ts: NSTextStorage, chars: NSRange, glyphsToShow: NSRange, origin: CGPoint) {
        guard !hlStyle.isEmpty else { return }
        ts.enumerateAttribute(.deskHL, in: chars) { v, r, _ in
            guard let id = v as? String, let st = hlStyle[id] else { return }
            let full = glyphRange(forCharacterRange: r, actualCharacterRange: nil)
            let g = NSIntersectionRange(full, glyphsToShow)
            guard g.length > 0 else { return }
            let boxes = lineBoxes(ts, glyphs: g, origin: origin)
            HLColor.fill(st.color).setFill()
            for b in boxes { UIBezierPath(roundedRect: b.insetBy(dx: -2, dy: 0), cornerRadius: 4).fill() }
            // 一条划线可能被同一 id 拆成几段属性(中间夹着注释词),只在真正的末尾画标记
            let tail = fullRange(.deskHL, at: NSMaxRange(r) - 1, local: ts)       // 跨栏的划线,标记画在它真正收尾的那一栏
            if st.note, NSMaxRange(g) == NSMaxRange(full), NSMaxRange(r) == NSMaxRange(tail), !hlContinues(id, after: NSMaxRange(tail), local: ts), let last = boxes.last {
                let d: CGFloat = 7
                HLColor.mark(st.color).setFill()
                UIBezierPath(ovalIn: CGRect(x: last.maxX - d * 0.2, y: last.minY - d * 0.55, width: d, height: d)).fill()
            }
        }
    }

    /// 划线在本地下标 i 之后是不是隔着插进去的步名行接着往下(按步分开显示把一段断开时,同一条划线的属性被切成两截):
    /// 跳过同一段里不属于正文层的字,看下一个正文字是不是同一条划线。
    private func hlContinues(_ id: String, after i: Int, local ts: NSTextStorage) -> Bool {
        let st: NSTextStorage = source ?? ts
        var j = (source == nil ? 0 : sourceOffset) + i
        guard j > 0, j < st.length, let seg = st.attribute(.deskSeg, at: j - 1, effectiveRange: nil) as? Int else { return false }
        while j < st.length, st.attribute(.deskLayer, at: j, effectiveRange: nil) == nil {
            guard st.attribute(.deskSeg, at: j, effectiveRange: nil) as? Int == seg else { return false }
            j += 1
        }
        return j < st.length && st.attribute(.deskHL, at: j, effectiveRange: nil) as? String == id
    }

    /// 一段字形逐行的外框(只到字的上下沿)。
    func lineBoxes(_ ts: NSTextStorage, glyphs g: NSRange, origin: CGPoint) -> [CGRect] {
        var out: [CGRect] = []
        enumerateLineFragments(forGlyphRange: g) { rect, _, container, lineRange, _ in
            let sub = NSIntersectionRange(lineRange, g)
            guard sub.length > 0 else { return }
            // 行尾的换行符不算
            var s = sub
            let lastChar = self.characterIndexForGlyph(at: NSMaxRange(s) - 1)
            if lastChar < ts.length, [10, 0x2028].contains((ts.string as NSString).character(at: lastChar)) { s.length -= 1 }      // 换行、韵文断行符不算
            guard s.length > 0 else { return }
            var b = self.boundingRect(forGlyphRange: s, in: container)
            let font = ts.attribute(.font, at: self.characterIndexForGlyph(at: s.location), effectiveRange: nil) as? UIFont ?? .systemFont(ofSize: 17)
            let base = rect.minY + self.location(forGlyphAt: s.location).y
            b.origin.y = base - font.ascender - 1
            b.size.height = font.ascender - font.descender + 2
            out.append(b.offsetBy(dx: origin.x, dy: origin.y))
        }
        return out
    }
}

struct ReaderStyle: Equatable {
    var fontSize: CGFloat = 21
    var face: ReadingFont = .song       // 正文字体(题名、爻题见 ReadingFont.uiBold)
    var showTranslation = false       // 全部展开译文
    var revealed: Set<Int> = []       // 单独点开译文的段
    var bookID = ""
    var template = ""                 // duanzhang 短章 · yulu 语录 · gua 卦 · pianzhang 篇章
    var verse = false                 // 韵文书:原文按句读断行、居中排(只有部分章是韵文的书看 chapter.verse)
    var pageWidth: CGFloat = 0
    var pageHeight: CGFloat = 0
    var accent: UIColor = .systemTeal
    var text = UIColor.inkText
    var soft = UIColor.inkSoft
    var faint = UIColor.inkFaint
    /// 引书说话人(「诗云」)的颜色:主题色往淡墨里调一档,仍看得出是标记(深浅两种外观各自调)。
    var citeColor: UIColor { accent.mixed(with: soft, 0.45) }
    /// 筛读(规格 §2 H):这一章只排这几段,连着略掉的几段收成一行「…… 略 N 段」。nil = 整章照排。段号不变。
    var visible: Set<Int>? = nil
    /// 格律(规格 §8.8 W1):读法包有 prosody 的章,韵文段下各排一段平仄与韵脚。工具条「格律」开关,默认关。
    var prosody = false
    /// 只显概念词(观数第 3 批 §4 第 3 条,设置里的开关):有组包的书,普通详注的淡点线收起、只留概念词的朱色细线(点字照样出注)。
    var conceptOnly = false
    /// 原文旁的图(设置里的开关;只有带图的书有):图排在它讲的那一段下面。
    var tu = false
    /// 书的第二主色(图里用)。
    var accent2: UIColor? = nil
}

/// 注释词下的线(观数第 3 批 §4 第 3 条「点线分层」):这本书挂了带概念的组包时,注的词头是组包概念名 / 别称的画朱色细实线
/// (点了出注、注顶上一条「概念 ›」),普通详注退成淡点线;没有组包的书照旧一种主题色点线。
enum NoteLines {
    /// 看过的词不再划线(观数;设置里的开关,默认开)。
    static let fadeKey = "desk.notes.fade"
    static let conceptOnlyKey = "desk.notes.conceptOnly"
    /// 概念词那道线的颜色:朱色(深浅两色各一),不随书的主题色变——一眼认得出「这个词有卡」。
    static let concept = UIColor.pair("#C8472F", "#E0654A")
    /// 普通详注的淡点线:主题色压淡。
    static func plain(_ accent: UIColor) -> UIColor { accent.withAlphaComponent(0.36) }
}

/// 一章的排版与分页:整章排成一条文字流,按栏的大小切进一个个文字容器(TextKit 1 的多容器分页)。
/// 每栏一个容器;一页 = 连续 `columns` 个容器(手机与竖屏 1 栏,iPad 横屏 2 栏,像摊开的书,文字从左栏流到右栏)。
/// 一段太长会自然跨页;每页记得自己从哪一段开始,换字号、换设备、转屏后按段号落回同一处。
@MainActor
final class ChapterLayout {
    let chapter: Chapter
    let bookID: String
    let storage: NSTextStorage
    let manager = DeskLayoutManager()
    /// 每栏一个容器(第 p 页是下标 p*columns ..< (p+1)*columns,最后一页可能不满)。
    private(set) var containers: [NSTextContainer] = []
    /// 分页只用文字容器,不再给每栏接一个 UITextView(2026-12-07)。屏上显示的是 makeColumnView 另建的文本框(逐行核对过)。
    /// 此前每栏接一个文本框:文本框初始化那一下(可滚动、容器高度无限)会把整章剩下的字全排一遍,随即又被设属性作废——
    /// 每接一栏就白排一遍余下的全章,栏越多越慢(平方级)。长短经第六卷展开全部译文 12 秒里有 10 秒耗在这里。
    /// 接不接文本框,分页结果逐页一样:单测 PaginationParityTests 与 DESK_VERIFYALL 的对照(DESKPARITY)都核过。
    /// attachTextViews = true 走旧路(每栏接文本框),只给对照用。
    private var textViews: [UITextView] = []
    private let attachTextViews: Bool
    private(set) var firstSeg: [Int] = []     // 每页(第一栏)第一个字所属的段
    let accent: UIColor
    /// 一页几栏(1 或 2)、每栏宽、栏间中缝。整页宽 = columns × columnWidth + (columns-1) × gutter。
    let columns: Int
    let columnWidth: CGFloat
    let gutter: CGFloat

    /// lazyPaginate:只排好文字流、先不分页(分页由外面分片推进,见 paginateSlice)。默认 false = 照旧一口气排完。
    init(chapter: Chapter, unit: String, pageSize: CGSize, columns: Int = 1, gutter: CGFloat = 56, style: ReaderStyle, highlights: [Highlight] = [], lazyPaginate: Bool = false, attachTextViews: Bool = false) {
        self.chapter = chapter
        self.attachTextViews = attachTextViews
        bookID = style.bookID
        accent = style.accent
        stepStarts = Self.stepStarts(chapter, bookID: style.bookID)
        self.columns = max(1, columns)
        self.gutter = self.columns > 1 ? gutter : 0
        columnWidth = floor((pageSize.width - self.gutter * CGFloat(self.columns - 1)) / CGFloat(self.columns))
        let colSize = CGSize(width: columnWidth, height: pageSize.height)
        self.colSize = colSize
        fontSize = style.fontSize
        var style = style
        style.pageWidth = colSize.width
        style.pageHeight = colSize.height
        manager.tint = style.accent
        #if DEBUG
        var t = Date()
        func lap(_ k: String) { LayoutProf.add(k, Date().timeIntervalSince(t)); t = Date() }
        #else
        func lap(_ k: String) {}
        #endif
        let typeset = Self.typeset(chapter, unit: unit, style: style)
        lap("typeset")
        storage = NSTextStorage(attributedString: typeset)
        storage.addLayoutManager(manager)
        lap("storage")
        indexLayers()
        lap("index")
        applyHighlights(highlights)
        lap("hl")
        _ = hasInlineHeads          // 按整章算好(分页时 storage 只装着前面一截)
        if !attachTextViews, storage.length > windowAhead * 2 {
            // 分页时 storage 只装到「排到哪 + 一截」为止,余下的边排边接上(见 ensureWindow);排完 storage 与整章逐字逐属性一样
            pendingTail = storage.attributedSubstring(from: NSRange(location: 0, length: storage.length))
            storage.deleteCharacters(in: NSRange(location: 0, length: storage.length))
            ensureWindow(fromChar: 0)
        }
        // 一段(连同它展开的译文)尽量不拆到两栏:排完看哪一段正好跨在栏缝上(左栏→右栏、右栏→下一页左栏、
        // 单栏时就是页缝),只要它不算长,就把那一栏的文字区截短到这一段的上沿,让它整段落到下一栏,再重排。
        // 用排版器自己的结果判断,不靠估算;特别长的段(超过大半栏)照旧自然跨栏。
        // 一遍走完:每接上一栏就看它和上一栏的栏缝,要截就把上一栏按截短的高度重排,再往下接(长章不再整章反复重排)
        if !lazyPaginate { paginateSlice(until: nil) }
    }

    /// 每页覆盖的字(storage 下标,含两栏)。
    private(set) var pageChars: [NSRange] = []
    /// 每段每层正文在 storage 里的范围:键 "o3" / "t3"。范围里可能夹着排版插进去的字(韵文断行符 U+2028;
    /// 按步分开显示时断开处的换段与步名行),见 maps。
    private var layerRanges: [String: NSRange] = [:]
    /// 插进去的字在该层范围里的位置(InsertMap)。没有插东西的层不在表里。
    private var maps: [String: InsertMap] = [:]
    /// 按步分开显示的章:各步起点(读法包里这一章有一步带 k 才有;没有的章为 nil,排法不变)。
    let stepStarts: StepStarts?

    /// 该层正文第 u 个 utf16 位置在 storage 范围里的相对位置。end:区间的末端(插进去的字不算进前一截)。
    private func local(_ key: String, _ u: Int, end: Bool) -> Int {
        guard let m = maps[key] else { return u }
        return m.local(u, end: end)
    }
    /// storage 范围里的相对位置 → 正文的 utf16 位置(扣掉之前插进去的字)。
    private func textU16(_ key: String, _ loc: Int) -> Int {
        guard let m = maps[key] else { return loc }
        return m.text(loc)
    }
    /// 每段第一个字(含前缀)在 storage 里的下标。
    private var segStart: [Int: Int] = [:]

    private func indexLayers() {
        let all = NSRange(location: 0, length: storage.length)
        // 同一段同一层的正文可能被插进去的步名行隔成几截:各截并成一个范围,截与截之间的空当记进 InsertMap
        var runs: [String: [NSRange]] = [:]
        storage.enumerateAttribute(.deskLayer, in: all) { v, r, _ in
            guard let l = v as? String, let s = storage.attribute(.deskSeg, at: r.location, effectiveRange: nil) as? Int else { return }
            runs["\(l)\(s)", default: []].append(r)
        }
        let ns = storage.string as NSString
        for (key, rs) in runs {
            guard let a = rs.first?.location, let last = rs.last else { continue }
            layerRanges[key] = NSRange(location: a, length: NSMaxRange(last) - a)
            let m = InsertMap.from(runs: rs.map { NSRange(location: $0.location - a, length: $0.length) }) { ns.character(at: a + $0) == 0x2028 }
            if !m.isEmpty { maps[key] = m }
        }
        storage.enumerateAttribute(.deskSeg, in: all) { v, r, _ in
            guard let s = v as? Int, s >= 0, segStart[s] == nil else { return }
            segStart[s] = r.location
        }
    }

    // MARK: 划线

    /// 一个选区(storage 下标)拆成「每段每层一条」;只落在章题、条号、换行上的部分不算。
    func pieces(in sel: NSRange) -> [HLPiece] {
        var out: [HLPiece] = []
        storage.enumerateAttribute(.deskLayer, in: NSIntersectionRange(sel, NSRange(location: 0, length: storage.length))) { v, r, _ in
            guard let l = v as? String, let seg = storage.attribute(.deskSeg, at: r.location, effectiveRange: nil) as? Int,
                  let lr = layerRanges["\(l)\(seg)"], let text = chapter.text(seg: seg, layer: l) else { return }
            let key = "\(l)\(seg)"
            let a = text.charOffset(utf16: textU16(key, r.location - lr.location)), b = text.charOffset(utf16: textU16(key, NSMaxRange(r) - lr.location))
            guard b > a, let t = text.chars(a, b), !t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
            // 同一段同一层被注释词等切成几截的,并成一条
            if let last = out.last, last.seg == seg, last.layer == l, last.end == a { out[out.count - 1].end = b; out[out.count - 1].text += t }
            else { out.append(HLPiece(seg: seg, layer: l, start: a, end: b, text: t)) }
        }
        return out
    }

    /// 某段某层第 start…end 个字在 storage 里的范围。
    func range(seg: Int, layer: String, start: Int, end: Int) -> NSRange? {
        let key = "\(layer)\(seg)"
        guard let lr = layerRanges[key], let text = chapter.text(seg: seg, layer: layer) else { return nil }
        let a = local(key, text.utf16Offset(char: start), end: false), b = local(key, text.utf16Offset(char: end), end: true)
        guard b > a, b <= lr.length else { return nil }
        return NSRange(location: lr.location + a, length: b - a)
    }

    func range(of h: Highlight) -> NSRange? {
        guard let p = chapter.locate(h) else { return nil }
        return range(seg: h.seg, layer: h.layer, start: p.start, end: p.end)
    }

    /// 把这一章的划线画上:只改文字属性、不动排版,然后让相关文本框重绘。
    func applyHighlights(_ hs: [Highlight]) {
        let all = NSRange(location: 0, length: storage.length)
        var dirty: [NSRange] = []
        storage.enumerateAttribute(.deskHL, in: all) { v, r, _ in if v != nil { dirty.append(r) } }
        storage.beginEditing()
        storage.removeAttribute(.deskHL, range: all)
        var styles: [String: (color: Int, note: Bool)] = [:]
        for h in hs.sorted(by: { $0.at < $1.at }) {      // 重叠的,后改的盖在上面
            guard let r = range(of: h) else { continue }
            // 只画在正文上:跨过按步断开处的划线,不盖住中间插进去的步名行
            for sub in layerRuns(in: r) { storage.addAttribute(.deskHL, value: h.id, range: sub) }
            styles[h.id] = (h.color, h.hasNote)
            dirty.append(r)
        }
        storage.endEditing()
        manager.hlStyle = styles
        for r in dirty { manager.invalidateDisplay(forCharacterRange: r) }
        for v in liveViews.allObjects { v.copyHighlights(from: storage, styles: styles) }
    }

    /// 前置条的小签重画一遍(读过一张概念卡回来:变淡;不动排版)。
    func redrawChips() { redraw(ifHas: .deskChip); redraw(ifHas: .deskTerm) }
    /// 原文旁的插图下到了:重画(占位换成画,尺寸不变)。
    func redrawArt() { redraw(ifHas: .deskTu) }
    private func redraw(ifHas key: NSAttributedString.Key) {
        var any = false
        storage.enumerateAttribute(key, in: NSRange(location: 0, length: storage.length)) { v, _, stop in if v != nil { any = true; stop.pointee = true } }
        guard any else { return }
        manager.invalidateDisplay(forCharacterRange: NSRange(location: 0, length: storage.length))
        for v in liveViews.allObjects {
            v.layoutManagerD.invalidateDisplay(forCharacterRange: NSRange(location: 0, length: v.textStorage.length))
            v.setNeedsDisplay()
        }
    }

    // MARK: 显示用的文本框

    /// 屏上正在显示的各栏文本框(弱引用):改划线、闪动时同步给它们。
    private let liveViews = NSHashTable<ColumnTextView>.weakObjects()

    /// 第 i 栏(容器下标)显示用的文本框:自己一份 storage + 自己的排版器 + 一个容器。
    /// 不直接显示分页用的那些文本框——UIKit 的选字只认「一个排版器只接一个容器」的文本框,
    /// 共用一个排版器、接了多个容器的文本框长按选不了字(真机上连第一页也不行)。
    /// 独立 storage 装的是「本栏的字向两头扩到整段」:断行、标点挤压都要看整段上下文(栏首若是接着上一栏的半段,
    /// 只拿后半段重排,「：「」这类相邻标点不再挤压,一行会少排一个字)。扩出来的上下文排在可见区之外,
    /// 由外面一层裁切框(ColumnClipView)挡住;纵向按整章排版里本栏第一行的位置对齐。DEBUG 下可逐行核对(DESK_VERIFY=1)。
    ///
    /// 例外:栏首若是接着上一栏的半段、而这一行以「这类前括号起头,整章分页在新容器的首行会按段首那样挤压括号,
    /// 比连着排多排进一两个字;带上半段上下文重排反而少排,往后的行跟着错位,挤不回来就多出一行、栏底末行被裁切框切掉(长译文跨栏时最常见)。
    /// 所以两种排法都试:先带整段上下文,逐行与整章分页对不上就改从本栏第一个字起排,取逐行一致的那一种。
    ///
    /// 超长段(走查 P-12:五行大义一段五千多字,每翻一页都把整段重排一遍,一页 20–34 ms,寻常页 9–12 ms):
    /// 本栏前后的上下文超过 longContext 个字时,先试只带前后各三行(按整章排版里的行切,起点是一行的行首):
    /// 本栏各行都不是独立排版的第一行,行首缩进、前括号挤压与整章一样;逐行核得上就用它,核不上照旧带整段。
    static let longContext = 600
    static let contextLines = 3
    func makeColumnView(_ i: Int) -> ColumnTextView {
        let chars = manager.characterRange(forGlyphRange: colRange[i], actualGlyphRange: nil)
        let ns = storage.string as NSString
        let head = ns.paragraphRange(for: NSRange(location: chars.location, length: 0))
        let tailEnd = NSMaxRange(ns.paragraphRange(for: NSRange(location: max(NSMaxRange(chars) - 1, chars.location), length: 0)))
        if chars.length > 0, (chars.location - head.location) + max(0, tailEnd - NSMaxRange(chars)) > Self.longContext {
            let from = lineStart(before: chars.location, lines: Self.contextLines, floor: head.location)
            let to = lineEnd(after: NSMaxRange(chars), lines: Self.contextLines, ceil: max(tailEnd, NSMaxRange(chars)))
            let short = columnView(i, from: from, to: to)
            if linesMatch(column: i, view: short) {
                #if DEBUG
                if ProcessInfo.processInfo.environment["DESK_VERIFY"] == "1" { verify(column: i, view: short) }
                #endif
                liveViews.add(short)
                return short
            }
        }
        var v = columnView(i, from: head.location)
        if head.location < chars.location, !linesMatch(column: i, view: v) {
            let alt = columnView(i, from: chars.location)
            if linesMatch(column: i, view: alt) { v = alt }
        }
        #if DEBUG
        if ProcessInfo.processInfo.environment["DESK_VERIFY"] == "1" { verify(column: i, view: v) }
        #endif
        liveViews.add(v)
        return v
    }

    /// 整章排版里,第 c 个字所在行往前数 lines 行的那一行行首(不越过 floor)。
    private func lineStart(before c: Int, lines: Int, floor: Int) -> Int {
        var at = c
        for _ in 0..<lines {
            guard at > floor else { break }
            var r = NSRange()
            manager.lineFragmentRect(forGlyphAt: manager.glyphIndexForCharacter(at: at - 1), effectiveRange: &r)
            at = max(floor, manager.characterRange(forGlyphRange: r, actualGlyphRange: nil).location)
        }
        return at
    }
    /// 整章排版里,从第 c 个字起往后数 lines 行的行尾(不越过 ceil)。
    private func lineEnd(after c: Int, lines: Int, ceil: Int) -> Int {
        var at = c
        for _ in 0..<lines {
            guard at < ceil, at < storage.length else { break }
            var r = NSRange()
            manager.lineFragmentRect(forGlyphAt: manager.glyphIndexForCharacter(at: at), effectiveRange: &r)
            at = min(ceil, max(at + 1, NSMaxRange(manager.characterRange(forGlyphRange: r, actualGlyphRange: nil))))
        }
        return at
    }

    /// 第 i 栏的显示文本框,storage 从整章第 start 个字起、到本栏末字所在段的段尾止(给了 end 就到 end 止)。
    func columnView(_ i: Int, from start: Int, to end: Int? = nil) -> ColumnTextView {
        let c = containers[i], g = colRange[i]
        let chars = manager.characterRange(forGlyphRange: g, actualGlyphRange: nil)
        let ns = storage.string as NSString
        let tail = ns.paragraphRange(for: NSRange(location: max(NSMaxRange(chars) - 1, chars.location), length: 0))
        let span = NSRange(location: start, length: max(end ?? NSMaxRange(tail), NSMaxRange(chars)) - start)
        let sub = NSMutableAttributedString(attributedString: storage.attributedSubstring(from: span))
        let visible = NSRange(location: chars.location - span.location, length: chars.length)
        // 上下文只占位、不显示:字透明,去掉注释词的点线(下划线另有颜色,字透明了它还在)
        for r in [NSRange(location: 0, length: visible.location), NSRange(location: NSMaxRange(visible), length: sub.length - NSMaxRange(visible))] where r.length > 0 {
            sub.removeAttribute(.underlineStyle, range: r)
            sub.addAttribute(.foregroundColor, value: UIColor.clear, range: r)
        }
        let v = ColumnTextView(text: sub, offset: span.location, visible: visible, source: storage, width: c.size.width, tint: accent)
        v.layoutManagerD.hlStyle = manager.hlStyle
        // 纵向对齐:整章排版里本栏第一行的上沿 − 独立排版里同一行的上沿
        if chars.length > 0 {
            let sharedTop = manager.lineFragmentRect(forGlyphAt: g.location, effectiveRange: nil).minY
            let lg = v.layoutManagerD.glyphIndexForCharacter(at: visible.location)
            v.dy = sharedTop - v.layoutManagerD.lineFragmentRect(forGlyphAt: lg, effectiveRange: nil).minY
        }
        return v
    }

    /// 显示文本框里本栏的各行,与整章分页第 i 栏逐行的字范围是否一样。
    func linesMatch(column i: Int, view v: ColumnTextView) -> Bool {
        var shared: [NSRange] = []
        manager.enumerateLineFragments(forGlyphRange: colRange[i]) { _, _, _, g, _ in
            shared.append(self.manager.characterRange(forGlyphRange: g, actualGlyphRange: nil))
        }
        let lm = v.layoutManagerD
        var local: [NSRange] = []
        lm.enumerateLineFragments(forGlyphRange: lm.glyphRange(forCharacterRange: v.visible, actualCharacterRange: nil)) { _, _, _, g, _ in
            var r = lm.characterRange(forGlyphRange: g, actualGlyphRange: nil); r.location += v.offset; local.append(r)
        }
        return shared == local
    }

    #if DEBUG
    /// 逐行核对独立排版与整章分页:本栏每一行的字范围、纵向位置都要一样。不一样就打日志。
    func verify(column i: Int, view v: ColumnTextView) {
        var shared: [(NSRange, CGFloat)] = []
        manager.enumerateLineFragments(forGlyphRange: colRange[i]) { r, _, _, g, _ in
            shared.append((self.manager.characterRange(forGlyphRange: g, actualGlyphRange: nil), r.minY))
        }
        let lm = v.layoutManagerD
        var local: [(NSRange, CGFloat)] = []
        lm.enumerateLineFragments(forGlyphRange: lm.glyphRange(forCharacterRange: v.visible, actualCharacterRange: nil)) { r, _, _, g, _ in
            var cr = lm.characterRange(forGlyphRange: g, actualGlyphRange: nil); cr.location += v.offset
            local.append((cr, r.minY + v.dy))
        }
        var bad = shared.count != local.count ? 1 : 0
        var first = ""
        for (a, b) in zip(shared, local) {
            let same = a.0 == b.0 && abs(a.1 - b.1) <= 0.5
            if !same {
                bad += 1
                if first.isEmpty {
                    let ns = storage.string as NSString
                    first = "\(a.0)@\(a.1) vs \(b.0)@\(b.1) shared=[\(ns.substring(with: a.0))] local=[\(ns.substring(with: b.0))]"
                }
            }
        }
        DeskVerify.record(ok: bad == 0)
        if bad > 0 {
            NSLog("DESKVERIFY ch=%d col=%d lines %d/%d mismatch=%d first=%@", chapter.no, i, shared.count, local.count, bad, first)
        }
    }
    #endif

    /// 一个范围里属于正文层(.deskLayer)的各截。
    func layerRuns(in r: NSRange) -> [NSRange] {
        var out: [NSRange] = []
        storage.enumerateAttribute(.deskLayer, in: NSIntersectionRange(r, NSRange(location: 0, length: storage.length))) { v, rr, _ in if v != nil { out.append(rr) } }
        return out
    }

    /// 某一段原文层的整个范围(按步分开显示时含中间插进去的步名行)。
    func originalRange(seg: Int) -> NSRange? { layerRanges["o\(seg)"] }

    /// 第 p 页页首在哪:(段, 该段原文里的 utf16 偏移)。页首是原文,换算回原文偏移;是步名行,取那一步的起点;
    /// 是译文(排在整段之后),取段尾;是段名、节头,取段首。
    func firstPos(page p: Int) -> (seg: Int, off: Int)? {
        guard pageChars.indices.contains(p) else { return nil }
        var i = pageChars[p].location
        var seg: Int?
        while i < storage.length {
            guard let s = storage.attribute(.deskSeg, at: i, effectiveRange: nil) as? Int, s >= 0 else {
                if seg != nil { break }
                i += 1; continue
            }
            if let g = seg, g != s { break }
            seg = s
            if let l = storage.attribute(.deskLayer, at: i, effectiveRange: nil) as? String {
                if l == "o", let lr = layerRanges["o\(s)"] { return (s, textU16("o\(s)", i - lr.location)) }
                return (s, ((chapter.text(seg: s, layer: "o") ?? "") as NSString).length)
            }
            if let st = storage.attribute(.deskStep, at: i, effectiveRange: nil) as? Int, let start = stepStarts?.starts.first(where: { $0.step == st }) {
                return (s, start.off)
            }
            i += 1
        }
        return seg.map { ($0, 0) }
    }

    /// 按步分开显示的章:第 p 页页首在第几步(0 起)。别的章返回 nil(照旧按段判,见 StudyPack.stepIndex)。
    func stepIndex(page p: Int) -> Int? {
        guard let st = stepStarts, let pos = firstPos(page: p) else { return nil }
        return st.index(seg: pos.seg, off: pos.off)
    }

    /// 某个字上的划线 id。
    func highlightID(atCharacter i: Int) -> String? {
        guard i >= 0, i < storage.length else { return nil }
        return storage.attribute(.deskHL, at: i, effectiveRange: nil) as? String
    }

    private var flashTimer: Timer?
    /// 让一段字闪两下(改底色透明度)。用定时器不用 CADisplayLink / rAF,后台也照常走完。
    /// pulses / peak / duration:轻点看译文那一下只轻亮一次(1 / 0.22 / 0.9),跳转落点照旧两起两落。
    func flash(_ r: NSRange, pulses: Int = 2, peak: CGFloat = 0.4, duration: Double = 1.3) {
        flashTimer?.invalidate()
        manager.flashRange = r
        for v in liveViews.allObjects { v.layoutManagerD.flashRange = Self.local(r, in: v) }
        let t0 = Date()
        let dur = duration
        flashTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 30, repeats: true) { [weak self] t in
            guard let self else { t.invalidate(); return }
            let x = Date().timeIntervalSince(t0) / dur
            let views = self.liveViews.allObjects
            if x >= 1 {
                t.invalidate(); self.manager.flashAlpha = 0; self.manager.flashRange = nil
                for v in views { v.layoutManagerD.flashAlpha = 0; v.layoutManagerD.flashRange = nil }
            } else {
                self.manager.flashAlpha = CGFloat(sin(x * .pi * 2 * Double(pulses) - .pi / 2) * 0.5 + 0.5) * peak   // 默认两起两落
                for v in views { v.layoutManagerD.flashAlpha = self.manager.flashAlpha }
            }
            self.manager.invalidateDisplay(forCharacterRange: r)
            for v in views { v.layoutManagerD.invalidateDisplay(forCharacterRange: NSRange(location: 0, length: v.textStorage.length)) }
        }
    }

    /// 常亮一层淡底色(译文卡开着时,标出它译的是哪一段);nil 撤掉。与 flash 共用一处画法,后来的盖掉前面的。
    func tint(_ r: NSRange?, alpha: CGFloat = 0.1) {
        flashTimer?.invalidate(); flashTimer = nil
        let a: CGFloat = r == nil ? 0 : alpha
        manager.flashRange = r; manager.flashAlpha = a
        for v in liveViews.allObjects {
            v.layoutManagerD.flashRange = r.map { Self.local($0, in: v) }
            v.layoutManagerD.flashAlpha = a
            v.layoutManagerD.invalidateDisplay(forCharacterRange: NSRange(location: 0, length: v.textStorage.length))
        }
    }

    /// 整章下标的范围换成某一栏文本框的本地下标,先截到这一栏装着的字里——起点在这一栏之前时直接减会成负数,
    /// 而 NSRange 在 Foundation 里是无符号的,负的起点一求交集就成了空(长段跨栏时闪动、底色只落在第一栏的原因)。
    private static func local(_ r: NSRange, in v: ColumnTextView) -> NSRange {
        let i = NSIntersectionRange(r, NSRange(location: v.offset, length: v.textStorage.length))
        return NSRange(location: i.length > 0 ? i.location - v.offset : 0, length: i.length)
    }

    /// 某一段译文在 storage 里的范围(没展开的段没有)。
    func translationRange(seg: Int) -> NSRange? { layerRanges["t\(seg)"] }

    /// 一个字范围占了整章排版里的几行。
    func lineCount(in r: NSRange) -> Int {
        guard r.length > 0, NSMaxRange(r) <= storage.length else { return 0 }
        var n = 0
        manager.enumerateLineFragments(forGlyphRange: manager.glyphRange(forCharacterRange: r, actualCharacterRange: nil)) { _, _, _, _, _ in n += 1 }
        return n
    }

    /// 第 p 页上出现的各段(原文或译文有字落在这页就算),按段序。
    func segs(onPage p: Int) -> [Int] {
        guard pageChars.indices.contains(p) else { return [] }
        var out: [Int] = []
        storage.enumerateAttribute(.deskSeg, in: pageChars[p]) { v, _, _ in
            if let s = v as? Int, s >= 0, !out.contains(s) { out.append(s) }
        }
        return out
    }

    /// 第几个字落在第几页。
    func page(forCharacter i: Int) -> Int {
        pageChars.firstIndex { NSMaxRange($0) > i } ?? max(pageCount - 1, 0)
    }

    private var cuts: [Int: CGFloat] = [:]      // 栏(容器下标)→ 截短后的高度
    /// 这一章有没有段中另起的节头(.deskHead,颜氏家训一段多例):有才在栏缝上防它落在栏底
    private lazy var hasInlineHeads: Bool = {
        var any = false
        storage.enumerateAttribute(.deskHead, in: NSRange(location: 0, length: storage.length)) { v, _, stop in if v != nil { any = true; stop.pointee = true } }
        return any
    }()
    private var colFirstSeg: [Int] = []         // 每栏第一个字所属的段

    /// 第几栏(容器下标)文字区的高度。文本框必须照这个高度摆——它会把自己的大小写回文字容器,摆高了被截短的那一栏又会多排进一行。
    func height(ofColumn i: Int, full: CGFloat) -> CGFloat { cuts[i] ?? full }

    /// 第 p 页的栏(容器下标),最后一页可能只有左栏。
    func columnIndices(ofPage p: Int) -> Range<Int> {
        let a = p * columns
        return a..<min(a + columns, containers.count)
    }

    /// 分页时一次预备多少栏(见 paginate)。
    static let columnBatch = 24

    // MARK: 分页(可分片)

    /// 一栏的大小(分页按它切)。
    private let colSize: CGSize
    private let fontSize: CGFloat
    /// 排到哪一个字形了(下一栏从这个字形起);排到哪一个字了;开张没有。
    private var laid = 0
    private var laidChar = 0
    private var started = false
    /// 整章(分页期间 storage 只装着前面一截,整章在这里;排完置 nil)。
    private var pendingTail: NSAttributedString?
    private var fullLength: Int { pendingTail?.length ?? storage.length }
    /// 每栏的字形范围(与 containers 一一对应)。`NSLayoutManager.glyphRange(for:)` 每问一次都从第一栏数起,
    /// 越往后越慢(第 300 栏约 1.2 毫秒;长短经第六卷展开全部译文分页时问了上千次,合计好几秒),所以排的时候就记下来。
    private var colRange: [NSRange] = []
    private var colEndChar: [Int] = []
    /// 第 i 栏(容器下标)的字形范围:同 `manager.glyphRange(for: containers[i])`,不用从头数。
    func glyphRange(ofColumn i: Int) -> NSRange { colRange[i] }

    /// 从第 start 个字形起接着排一栏:c 若正是排进去的那一栏,返回它的字形范围,否则(字排完了、这一栏一行也放不下)返回空。
    /// `textContainer(forGlyphAt:effectiveRange:)` 只找这一个字形落在哪一栏,不从头数栏(约 5 微秒)。
    private func layOut(_ c: NSTextContainer, from start: Int) -> NSRange {
        guard start < manager.numberOfGlyphs else { return NSRange(location: start, length: 0) }
        var r = NSRange()
        guard manager.textContainer(forGlyphAt: start, effectiveRange: &r) === c else { return NSRange(location: start, length: 0) }
        return r
    }

    /// 备用栏(成批预备的文字容器与文本框)。
    private var spareC: [NSTextContainer] = []
    private var spareV: [UITextView?] = []
    /// 分页排完了没有。没排完时 pageCount / firstSeg 还不作数,外面不该来问(见 ReaderModel.isLaidOut)。
    private(set) var isReady = false
    /// 分页进度 0…1(分片排时页面上显示「正在排版 N%」)。
    var layoutProgress: Double { fullLength > 0 ? min(1, Double(laidChar) / Double(fullLength)) : 0 }

    /// 「排到的字」之后至少要装着多少字:一栏最多装多少字的宽松上界(按最小字号约正文七成、一字占 0.8 个字号见方算)再翻倍,至少 3000 字。
    private lazy var windowAhead: Int = {
        let f = max(8, fontSize * 0.7)
        let cap = Int(colSize.width * colSize.height / (f * f * 0.8))
        return max(3000, cap * 2)
    }()
    /// 分页时 storage 不一次装整章,只装到「排到的字 + windowAhead」再往后两个段末(长段整段装上),不够了再接一截。
    /// 为什么:TextKit 1 每接一栏、在最后一栏上排版时,会把这一栏之后**全部**未排的字重新生成一遍字形,
    /// 栏越多、后面的字越多,越慢(平方级;长短经第六卷展开全部译文 419 栏,光字形就重生成了几千万个)。只装前面一截,重生成的只是这一截。
    /// 断行按段排,一栏排到哪只看这一栏和它后面那一行:后面总留着一整段以上,排出来与整章一次装上逐页一样(PaginationParityTests、DESK_PARITY)。
    private func ensureWindow(fromChar ch: Int) {
        guard let full = pendingTail, storage.length - ch < windowAhead else { return }
        let ns = full.string as NSString
        var end = min(ns.length, ch + windowAhead * 2)
        for _ in 0..<2 where end < ns.length { end = NSMaxRange(ns.paragraphRange(for: NSRange(location: end, length: 0))) }
        storage.append(full.attributedSubstring(from: NSRange(location: storage.length, length: end - storage.length)))
        if end >= ns.length { pendingTail = nil }
    }
    /// 第 g 个字形是第几个字(g 已排完时给 storage 末尾)。
    private func charIndex(ofGlyph g: Int, end r: NSRange) -> Int {
        r.length > 0 ? NSMaxRange(manager.characterRange(forGlyphRange: NSRange(location: NSMaxRange(r) - 1, length: 1), actualGlyphRange: nil)) : 0
    }

    /// 排一片。deadline = 这一片排到什么时候为止(nil = 一口气排完);返回「排完了没有」。
    /// **分片与一口气排走的是同一段代码、同一串动作**,只是中间让出 runloop——分页结果一个字不变(走查 P-1 的尾巴:
    /// 超大章展开全部译文要几秒,此前主线程一直被占着,界面像卡死)。TextKit 1 不能在非主线程排版,只能这样分片。
    @discardableResult
    func paginateSlice(until deadline: Date?) -> Bool {
        if isReady { return true }
        if !started { startPagination() }
        #if DEBUG
        var t = Date()
        func lap(_ k: String) { LayoutProf.add(k, Date().timeIntervalSince(t)); t = Date() }
        #else
        func lap(_ k: String) {}
        #endif
        while containers.count < 2000 {
            ensureWindow(fromChar: laidChar)
            if laidChar >= storage.length && pendingTail == nil { break }
            if spareC.isEmpty { provision() }
            lap("provision")
            let c = spareC.removeFirst(), tv = spareV.removeFirst()
            let size = CGSize(width: colSize.width, height: cuts[containers.count] ?? colSize.height)
            if c.size != size { tv?.frame.size = size; c.size = size }
            lap("resize")
            let r = attachTextViews ? manager.glyphRange(for: c) : layOut(c, from: laid)
            lap("glyphRange")
            if r.length == 0 { spareC.insert(c, at: 0); spareV.insert(tv, at: 0); break }
            containers.append(c)
            colRange.append(r)
            if let tv { textViews.append(tv) }
            laid = NSMaxRange(r)
            colEndChar.append(charIndex(ofGlyph: laid, end: r))
            laidChar = colEndChar.last!
            colFirstSeg.append(seg(atGlyph: r.location, upTo: NSMaxRange(r)))
            lap("seg")
            let p = containers.count - 2
            if p >= 0, cuts[p] == nil, let h = straddle(colSize, at: p) {
                cuts[p] = h
                popLast(); popLast()        // 下一圈按截短的高度重排第 p 栏
                #if DEBUG
                LayoutProf.add("pops", 1)
                #endif
            }
            lap("straddle")
            if let deadline, Date() >= deadline { return false }       // 让出一拍,下次接着排(状态都在,接着往下走)
        }
        finishPagination()
        lap("finish")
        #if DEBUG
        LayoutProf.dump("ch\(chapter.no) cols=\(containers.count) chars=\(storage.length)")
        #endif
        return true
    }

    private func startPagination() {
        while !manager.textContainers.isEmpty { manager.removeTextContainer(at: manager.textContainers.count - 1) }
        textViews.forEach { $0.removeFromSuperview() }
        containers.removeAll(); colRange.removeAll(); colFirstSeg.removeAll(); textViews.removeAll()
        started = true
        laid = 0; laidChar = 0; colEndChar.removeAll()
    }

    /// 栏(文字容器)成批预备。备用栏按排版器里的次序排着,用的时候从前头取;栏缝要截时撤回前头。
    ///
    /// 不接文本框时,每栏一接进排版器(还是最后一栏)就排它一遍。TextKit 1 排「最后一栏」时,栏底那一行的取舍与排中间的栏不同:
    /// 栏底一行连行距放不下、去掉行距放得下的,最后一栏照样收下(行框去掉行距),中间的栏把它挤到下一栏;这一栏之后再接新栏,已排的不变。
    /// 旧路每栏接文本框,文本框初始化那一下正是在它还是最后一栏时排了一遍(按无限高,把余下全章排进去,随即缩回)。
    /// 这里同样「在它还是最后一栏时排一遍」,分页逐页与旧路一致(PaginationParityTests、DESK_PARITY)。
    private func provision() {
        var at = laid       // 下一个备用栏从第几个字形起(spareC 此时是空的,备用栏都接在已放好的栏后面);-1 = 字已排完
        var atChar = laidChar
        for _ in 0..<Self.columnBatch {
            let c = NSTextContainer(size: colSize)
            c.lineFragmentPadding = 0
            manager.addTextContainer(c)
            var tv: UITextView?
            if attachTextViews {
                let v = TightTextView(frame: CGRect(origin: .zero, size: c.size), textContainer: c)
                v.isEditable = false
                v.isScrollEnabled = false
                v.isSelectable = true
                v.backgroundColor = .clear
                v.textContainerInset = .zero
                v.contentInsetAdjustmentBehavior = .never
                tv = v
            } else {
                // 趁它还是最后一栏排一遍(见 provision 上面的说明),记下它排到哪,下一个备用栏从那里接着排
                if at >= 0 {
                    ensureWindow(fromChar: atChar)
                    let r = layOut(c, from: at)
                    if r.length > 0 { at = NSMaxRange(r); atChar = charIndex(ofGlyph: at, end: r) } else { at = -1 }
                }
            }
            c.lineFragmentPadding = 0
            c.size = colSize
            spareC.append(c); spareV.append(tv)
        }
    }

    /// 撤掉最后一栏(栏缝要截时,连上一栏一起撤掉重排):放回备用的最前头,它在排版器里的位置不动。
    private func popLast() {
        spareC.insert(containers.removeLast(), at: 0); spareV.insert(attachTextViews ? textViews.removeLast() : nil, at: 0); colFirstSeg.removeLast()
        colRange.removeLast(); colEndChar.removeLast()
        laid = colRange.last.map(NSMaxRange) ?? 0
        laidChar = colEndChar.last ?? 0
    }

    private func finishPagination() {
        if let full = pendingTail {     // 栏数到了上限才会走到这里:余下的接上(不分页),storage 照样是整章
            storage.append(full.attributedSubstring(from: NSRange(location: storage.length, length: full.length - storage.length)))
            pendingTail = nil
        }
        // 没用上的备用栏从排版器里撤掉(都在末尾)
        for _ in spareC { manager.removeTextContainer(at: manager.textContainers.count - 1) }
        spareC.removeAll(); spareV.removeAll()
        // 页首字所属的段:按页(每页第一栏)取
        firstSeg = stride(from: 0, to: containers.count, by: columns).map { colFirstSeg[$0] }
        pageChars = (0..<pageCount).map { p in
            let cols = columnIndices(ofPage: p)
            let a = colRange[cols.lowerBound], b = colRange[cols.upperBound - 1]
            let c0 = manager.characterRange(forGlyphRange: a, actualGlyphRange: nil).location
            let c1 = NSMaxRange(manager.characterRange(forGlyphRange: b, actualGlyphRange: nil))
            return NSRange(location: c0, length: c1 - c0)
        }
        isReady = true
    }

    /// 第 p 栏与第 p+1 栏之间的栏缝:同一段被切开且这段不长(或诗题落在栏底),返回第 p 栏该截到的高度(这一段的上沿);不用截返回 nil。
    private func straddle(_ pageSize: CGSize, at p: Int) -> CGFloat? {
        for p in [p] {
            let a = colRange[p], b = colRange[p + 1]
            guard a.length > 0, b.length > 0 else { continue }
            let lastChar = manager.characterIndexForGlyph(at: NSMaxRange(a) - 1)
            let nextChar = manager.characterIndexForGlyph(at: b.location)
            var range = NSRange()
            guard let s1 = storage.attribute(.deskSeg, at: lastChar, longestEffectiveRange: &range, in: NSRange(location: 0, length: storage.length)) as? Int,
                  s1 >= 0 else { continue }
            // 按步分开显示:栏底只剩步名行(连同摊开行),这一步的正文在下一栏——截在它上沿,步名跟着正文走
            if stepStarts != nil || hasInlineHeads, let cut = stepHeadCut(column: a, pageSize: pageSize) { return cut }
            // 诗题落在栏底、诗在下一栏:题目跟着诗走
            if !NSLocationInRange(nextChar, range), chapter.segs.indices.contains(s1), chapter.segs[s1].kind == "title" {
                let g = manager.glyphRange(forCharacterRange: range, actualCharacterRange: nil)
                guard g.location > a.location else { continue }
                let top = manager.lineFragmentRect(forGlyphAt: g.location, effectiveRange: nil).minY
                if top > pageSize.height * 0.25 { return ceil(top) + 1 }
                continue
            }
            // 小标题(以全角冒号收尾的短段,「十月庚金：」)落在栏底、下一段在下一栏:它跟着下一段走
            if !NSLocationInRange(nextChar, range), isShortHead(s1) {
                let g = manager.glyphRange(forCharacterRange: range, actualCharacterRange: nil)
                guard g.location > a.location else { continue }
                let top = manager.lineFragmentRect(forGlyphAt: g.location, effectiveRange: nil).minY
                if top > pageSize.height * 0.25 { return ceil(top) + 1 }
                continue
            }
            guard NSLocationInRange(nextChar, range) else { continue }
            let g = manager.glyphRange(forCharacterRange: range, actualCharacterRange: nil)
            // 章末一段被页缝切开、新的一页上只剩它的两三行尾巴(多半是译文框的末几行),此外再没别的正文:
            // 段不长就整段挪到新的一页;挪不动整段的(连从页首起、比一页还长的),多带几行过去,不让一页只剩上一页的尾巴
            // (走查:黄庭第 12 章、阴符经、天隐子、韬晦术、坐忘论)。分页新旧两路都走这里,逐页一致(PaginationParityTests)。
            if (p + 1) % columns == 0, let cut = tailWidowCut(seg: g, range: range, a: a, b: b, p: p, pageSize: pageSize) { return cut }
            guard g.location > a.location else { continue }             // 这一段从页首就开始了,本身比一页长,拆是应该的
            var top = manager.lineFragmentRect(forGlyphAt: g.location, effectiveRange: nil).minY
            // 这一段前面紧挨着诗题(或小标题)、它也在本栏:截在它的上沿,题目随这一段一起挪到下一栏
            if s1 > 0, chapter.segs.indices.contains(s1 - 1), chapter.segs[s1 - 1].kind == "title" || isShortHead(s1 - 1), range.location > 0 {
                var tr = NSRange()
                if storage.attribute(.deskSeg, at: range.location - 1, longestEffectiveRange: &tr, in: NSRange(location: 0, length: storage.length)) as? Int == s1 - 1 {
                    let tg = manager.glyphRange(forCharacterRange: tr, actualCharacterRange: nil)
                    if tg.location > a.location { top = manager.lineFragmentRect(forGlyphAt: tg.location, effectiveRange: nil).minY }
                }
            }
            // 这一段留在本栏的只有段名(「传 · 彖传」那一行),正文全在下一栏:不论多长,段名跟着正文走
            var bodyHere = false
            storage.enumerateAttribute(.deskLayer, in: NSIntersectionRange(range, manager.characterRange(forGlyphRange: a, actualGlyphRange: nil))) { v, _, stop in
                if v != nil { bodyHere = true; stop.pointee = true }
            }
            if !bodyHere, top > pageSize.height * 0.25 { return ceil(top) + 1 }
            // 单栏(手机、iPad 竖屏):这一栏还排得下这一段至少 3 行正文,就让它从这里起、拆到下一栏,不整段推走留下大半页空白。
            // 段名、摊开行、译文跟着所在的那一截走。双栏(iPad 横屏)照旧尽量整段放进一栏
            if columns == 1, bodyLines(in: NSIntersectionRange(g, a)) >= 3 { return nil }
            let h1 = manager.boundingRect(forGlyphRange: NSIntersectionRange(g, a), in: containers[p]).height
            let h2 = manager.boundingRect(forGlyphRange: NSIntersectionRange(g, b), in: containers[p + 1]).height
            if top > pageSize.height * 0.25, h1 + h2 <= pageSize.height * 0.7 { return ceil(top) + 1 }   // 向上取整再留一点:取小了上一段的最后一行也会被挤走
        }
        return nil
    }

    var pageCount: Int { (containers.count + columns - 1) / columns }

    /// 新一页的第一栏 b 只装着上一栏那一段的尾巴(≤ widowLines 行正文)、其后再没别的正文时,第 p 栏该截到的高度;不是这种情形返回 nil。
    /// 整段(段首 top 起)放得进一栏、且截后本栏还留着四分之一页以上:截在段首;否则从本栏这一段的末几行里截,
    /// 让挪过去的连尾巴凑够 widowMove 行,本栏这一段至少留 3 行。
    static let widowLines = 3, widowMove = 6
    private func tailWidowCut(seg g: NSRange, range: NSRange, a: NSRange, b: NSRange, p: Int, pageSize: CGSize) -> CGFloat? {
        let bChars = manager.characterRange(forGlyphRange: b, actualGlyphRange: nil)
        let after = NSMaxRange(range)
        if after < NSMaxRange(bChars) {
            var more = false
            storage.enumerateAttribute(.deskLayer, in: NSRange(location: after, length: NSMaxRange(bChars) - after)) { v, _, stop in
                if v != nil { more = true; stop.pointee = true }
            }
            if more { return nil }          // 新的一页上这段之后还有别的正文:不算孤零零的尾巴
        }
        let tail = bodyLines(in: NSIntersectionRange(g, b))
        guard tail > 0, tail <= Self.widowLines else { return nil }
        let h1 = manager.boundingRect(forGlyphRange: NSIntersectionRange(g, a), in: containers[p]).height
        let h2 = manager.boundingRect(forGlyphRange: NSIntersectionRange(g, b), in: containers[p + 1]).height
        if g.location > a.location {
            let top = manager.lineFragmentRect(forGlyphAt: g.location, effectiveRange: nil).minY
            if top > pageSize.height * 0.25, h1 + h2 <= colSize.height * 0.9 { return ceil(top) + 1 }
        }
        // 整段挪不动:本栏这一段的各行上沿,截在倒数第 k 行处
        var tops: [CGFloat] = []
        manager.enumerateLineFragments(forGlyphRange: NSIntersectionRange(g, a)) { r, _, _, _, _ in tops.append(r.minY) }
        let k = Self.widowMove - tail
        guard tops.count - k >= 3 else { return nil }
        let y = tops[tops.count - k]
        return y > pageSize.height * 0.25 ? ceil(y) + 1 : nil
    }

    /// 第 i 段是不是小标题:以全角冒号收尾、不超过 12 个字(穷通宝鉴「十月庚金：」)。
    private func isShortHead(_ i: Int) -> Bool {
        guard chapter.segs.indices.contains(i), chapter.segs[i].kind != "title" else { return false }
        let o = chapter.segs[i].o.trimmingCharacters(in: .whitespaces)
        return o.count <= 12 && o.hasSuffix("\u{FF1A}")
    }

    /// 一段字形里有几行含正文(原文或译文层)。
    private func bodyLines(in g: NSRange) -> Int {
        guard g.length > 0 else { return 0 }
        var n = 0
        manager.enumerateLineFragments(forGlyphRange: g) { _, _, _, lg, _ in
            let r = NSIntersectionRange(self.manager.characterRange(forGlyphRange: lg, actualGlyphRange: nil),
                                        self.manager.characterRange(forGlyphRange: g, actualGlyphRange: nil))
            var body = false
            self.storage.enumerateAttribute(.deskLayer, in: r) { v, _, stop in if v != nil { body = true; stop.pointee = true } }
            if body { n += 1 }
        }
        return n
    }

    /// 一栏(字形范围 a)末尾在最后一个正文字之后只剩几行不是正文、其中有步名行(.deskStep)或段中节头(.deskHead):返回该截到的高度
    /// (最后一个正文字之后第一行的上沿);栏底不是这种情形返回 nil。
    private func stepHeadCut(column a: NSRange, pageSize: CGSize) -> CGFloat? {
        let chars = manager.characterRange(forGlyphRange: a, actualGlyphRange: nil)
        var lastBody: Int?
        storage.enumerateAttribute(.deskLayer, in: chars, options: .reverse) { v, r, stop in
            if v != nil { lastBody = NSMaxRange(r) - 1; stop.pointee = true }
        }
        guard let lb = lastBody, lb + 1 < NSMaxRange(chars) else { return nil }
        let tail = NSRange(location: lb + 1, length: NSMaxRange(chars) - lb - 1)
        var hasStep = false
        storage.enumerateAttribute(.deskStep, in: tail) { v, _, stop in if v != nil { hasStep = true; stop.pointee = true } }
        if !hasStep, hasInlineHeads { storage.enumerateAttribute(.deskHead, in: tail) { v, _, stop in if v != nil { hasStep = true; stop.pointee = true } } }
        guard hasStep else { return nil }
        // 最后一个正文字所在那一行的行尾换行之后,就是要挪走的第一行
        let ns = storage.string as NSString
        var i = tail.location
        while i < NSMaxRange(tail), ns.character(at: i) != 10 { i += 1 }
        let start = i + 1
        guard start < NSMaxRange(chars) else { return nil }
        let top = manager.lineFragmentRect(forGlyphAt: manager.glyphIndexForCharacter(at: start), effectiveRange: nil).minY
        return top > pageSize.height * 0.25 ? ceil(top) + 1 : nil
    }

    private func seg(atGlyph g: Int, upTo end: Int) -> Int {
        var i = manager.characterIndexForGlyph(at: g)
        let stop = min(manager.characterIndexForGlyph(at: max(g, end - 1)), storage.length - 1)
        while i <= stop {   // 页首若是章题,往后找到第一段正文
            if let s = storage.attribute(.deskSeg, at: i, effectiveRange: nil) as? Int, s >= 0 { return s }
            i += 1
        }
        return 0
    }

    /// 某一段落在第几页(续读用):这一段开始的那一页(第一张含该段文字的页),不是「最后一张以它开头的页」。
    func page(forSeg seg: Int) -> Int {
        if let c = segStart[seg] { return page(forCharacter: c) }
        var p = 0
        for (i, s) in firstSeg.enumerated() where s <= seg { p = i }
        return p
    }

    /// 某一段原文的第 off 个字(utf16)落在第几页;off 为 0 就是段首那页。
    func page(forSeg seg: Int, off: Int) -> Int {
        guard off > 0, let lr = layerRanges["o\(seg)"], lr.length > 0 else { return page(forSeg: seg) }
        return page(forCharacter: lr.location + min(local("o\(seg)", off, end: false), lr.length - 1))
    }

    /// 屏上某个字属于第几段(点一段展开译文用);章题、插画返回 nil。
    func seg(atCharacter i: Int) -> Int? {
        guard i >= 0, i < storage.length, let s = storage.attribute(.deskSeg, at: i, effectiveRange: nil) as? Int, s >= 0 else { return nil }
        return s
    }

    /// 某个字上的说明卡(段名、爻题、篇首说明)与它在 storage 里的整段范围。
    func card(atCharacter i: Int) -> (key: String, range: NSRange)? {
        guard i >= 0, i < storage.length else { return nil }
        var r = NSRange()
        guard let k = storage.attribute(.deskCard, at: i, longestEffectiveRange: &r, in: NSRange(location: 0, length: storage.length)) as? String else { return nil }
        return (k, r)
    }

    /// 某个字落在一枚四柱签上:读法包 pillars 的下标与签在 storage 里的整段范围。
    func pillar(atCharacter i: Int) -> (idx: Int, range: NSRange)? {
        guard i >= 0, i < storage.length else { return nil }
        var r = NSRange()
        guard let k = storage.attribute(.deskPillar, at: i, longestEffectiveRange: &r, in: NSRange(location: 0, length: storage.length)) as? Int else { return nil }
        return (k, r)
    }

    /// 某个字上的说话人(见 .deskSpeaker)。
    func speaker(atCharacter i: Int) -> String? {
        guard i >= 0, i < storage.length else { return nil }
        return storage.attribute(.deskSpeaker, at: i, effectiveRange: nil) as? String
    }

    /// 某个字上的引书说话人(见 .deskCite):说话人键与同一处跨书互指的记号(没有的 token 为 nil)。
    func cite(atCharacter i: Int) -> (who: String, token: String?)? {
        guard i >= 0, i < storage.length, let v = storage.attribute(.deskCite, at: i, effectiveRange: nil) as? String else { return nil }
        let p = v.split(separator: "|", maxSplits: 1, omittingEmptySubsequences: false).map(String.init)
        return (p[0], p.count > 1 && !p[1].isEmpty ? p[1] : nil)
    }

    /// 某个字上的破绽(见 .deskFlaw):flaws 的下标。
    func flawIndices(atCharacter i: Int) -> [Int]? {
        guard i >= 0, i < storage.length, let v = storage.attribute(.deskFlaw, at: i, effectiveRange: nil) as? String else { return nil }
        let t = v.split(separator: ",").compactMap { Int($0) }
        return t.isEmpty ? nil : t
    }

    /// 某个字上的互指记号(见 .deskXref)。
    func xrefTokens(atCharacter i: Int) -> [String]? {
        guard i >= 0, i < storage.length, let v = storage.attribute(.deskXref, at: i, effectiveRange: nil) as? String else { return nil }
        let t = v.split(separator: ",").map(String.init)
        return t.isEmpty ? nil : t
    }

    /// 互指落在一段原文里的哪几个字(utf16,相对原文):有 k 取 k 第一次出现处;被指处没写 k 的,取段首第一个分句——
    /// 整段画线太重,不画又点不着;取段首一句当「这里被别处说到」的记号。出发处没写 k 的不标(规格只标有 k 的)。
    static func xrefRange(_ o: String, k: String?, reverse: Bool) -> NSRange? {
        let ns = o as NSString
        if let k, !k.isEmpty {
            let r = ns.range(of: k)
            return r.location == NSNotFound ? nil : r
        }
        guard reverse, ns.length > 0 else { return nil }
        let stops: Set<unichar> = [0xFF0C, 0x3002, 0xFF1B, 0xFF1A, 0xFF01, 0xFF1F]   // ，。；：！？
        var end = 0
        while end < ns.length, end < 16, !stops.contains(ns.character(at: end)) { end += 1 }
        return end > 0 ? NSRange(location: 0, length: end) : nil
    }

    /// 某个字上的注释(.deskNote 的值是「段:注」)。
    func note(atCharacter i: Int) -> Note? {
        guard i >= 0, i < storage.length, let k = storage.attribute(.deskNote, at: i, effectiveRange: nil) as? String else { return nil }
        let parts = k.split(separator: ":").compactMap { Int($0) }
        guard parts.count == 2, chapter.segs.indices.contains(parts[0]), let ns = chapter.segs[parts[0]].n, ns.indices.contains(parts[1]) else { return nil }
        return ns[parts[1]]
    }

    /// 某个字上的注在这一章的第几段(.deskNote 的值「段:注」的前一半);出典层认「这一处」用。只是查询,不碰排版。
    func noteSeg(atCharacter i: Int) -> Int? {
        guard i >= 0, i < storage.length, let k = storage.attribute(.deskNote, at: i, effectiveRange: nil) as? String else { return nil }
        return k.split(separator: ":").first.flatMap { Int($0) }
    }

    /// k 在 o 里第 n 次出现的范围(utf16;n 从 1 起)。
    static func nthRange(_ o: String, _ k: String, _ n: Int) -> NSRange? {
        let ns = o as NSString
        guard !k.isEmpty else { return nil }
        var from = 0, r = NSRange(location: NSNotFound, length: 0)
        for _ in 0..<max(n, 1) {
            guard from <= ns.length else { return nil }
            r = ns.range(of: k, range: NSRange(location: from, length: ns.length - from))
            guard r.location != NSNotFound else { return nil }
            from = NSMaxRange(r)
        }
        return r
    }

    /// 原文以「数字 + 顿号」起头(底本自带的条号,近思录「1、濂溪先生曰」)。阿拉伯数字或中文数字都算。
    static func hasOwnNumber(_ o: String) -> Bool {
        let digits = Set("0123456789０１２３４５６７８９一二三四五六七八九十百零〇")
        var n = 0
        for ch in o {
            if digits.contains(ch) { n += 1; continue }
            return n > 0 && ch == "\u{3001}"
        }
        return false
    }

    /// 韵文断行点(utf16 下标,在这个位置之前插断行):句读 ，。；！？ 之后;紧跟的后引号、括号随前一行;段尾不断。
    static func verseBreaks(_ o: String) -> [Int] {
        let ns = o as NSString
        let stops: Set<unichar> = [0xFF0C, 0x3002, 0xFF1B, 0xFF01, 0xFF1F]                 // ，。；！？
        let closers: Set<unichar> = [0x300D, 0x300F, 0x201D, 0x2019, 0xFF09, 0x300B, 0x3011]   // 」』”’）》】
        var out: [Int] = []
        var i = 0
        while i < ns.length {
            if stops.contains(ns.character(at: i)) {
                var j = i + 1
                while j < ns.length, closers.contains(ns.character(at: j)) { j += 1 }
                if j < ns.length { out.append(j) }
                i = j
            } else { i += 1 }
        }
        return out
    }

    /// 这一章按不按步分开显示:读法包里这一章的骨架有一步带 k 才按(各步起点),否则 nil。
    @MainActor static func stepStarts(_ ch: Chapter, bookID: String) -> StepStarts? {
        guard let sk = StudyStore.pack(bookID)?.skeleton(ch: ch.no), !sk.steps.isEmpty else { return nil }
        return StepStarts(steps: sk.steps) { ch.segs.indices.contains($0) ? ch.segs[$0].o : nil }
    }

    @MainActor static func typeset(_ ch: Chapter, unit: String, style: ReaderStyle) -> NSAttributedString {
        let out = NSMutableAttributedString()
        // 章题:小字序号 + 大字题名。卦:序号后带「下卦 · 上卦」,题名前画卦画;十翼的篇章不标序号。
        let cap = NSMutableParagraphStyle(); cap.paragraphSpacing = 6
        let capAttrs: [NSAttributedString.Key: Any] = [
            .font: UIFont.systemFont(ofSize: max(13, style.fontSize * 0.5), weight: .semibold), .foregroundColor: style.accent, .kern: 4, .paragraphStyle: cap, .deskSeg: -1]
        let study = StudyStore.pack(style.bookID)
        let small = max(12, style.fontSize * 0.52)      // 段名的字号
        // 可点的段名后面跟一个小「i」
        // 段名后的小「i」、骨架入口的小图标:一个 SF Symbol 当附件,主题色
        let glyph: (String, CGFloat) -> NSAttributedString = { name, side in
            let att = NSTextAttachment()
            att.image = UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(pointSize: side, weight: .medium))?
                .withTintColor(style.accent.withAlphaComponent(0.7), renderingMode: .alwaysOriginal)
            let sz = att.image?.size ?? CGSize(width: side, height: side)
            let w = name == "info.circle" ? side : side * sz.width / max(sz.height, 1)
            att.bounds = CGRect(x: 0, y: -side * 0.2, width: w, height: side)
            return NSAttributedString(attachment: att)
        }
        let mark: () -> NSAttributedString = {
            let m = NSMutableAttributedString(string: " ")
            m.append(glyph("info.circle", small * 1.05))
            return m
        }
        let marks = study?.marks(ch: ch.no) ?? [:]
        let spreads = study?.spreads(ch: ch.no) ?? [:]
        // 点线分层用的组包(带概念的才算;只有典故的组照旧一种点线)与这一章的段尾图
        let conceptBase: BasePack? = study?.base.flatMap { BaseStore.shared.pack($0) }.flatMap { $0.concepts.isEmpty ? nil : $0 }
        var termsOnce = Set<String>()      // 观数:这一章里已经画过线的词(第二处起不再画)
        let segFigMap = study?.segFigs(ch: ch.no) ?? [:]
        let cmpSegs = study?.cmpSegs(ch: ch.no) ?? []
        // 卜筮两本(观数第 5 批):增删的装卦表与例句卦名、梅花的「演算」签。读法包没有这两个键的书是空表,一个字节不变
        let tuMap = style.tu ? TuLines.chapter(study, ch) : [:]
        let gualiSegMap = study?.gualiSegs(ch: ch.no) ?? [:]
        let gualiHeadMap = study?.gualiHeads(ch: ch.no) ?? [:]
        let meihuaSegMap = study?.meihuaSegs(ch: ch.no) ?? [:]
        // 紫微十二宫安星(观数第 5 批收尾):《安身命例》里挂了安星规则的段 → 规则 id(规则表随 App 带,不走读法包;别的书、别的章是空表)
        let ziweiSegMap: [Int: String] = style.bookID == ZiweiRules.book && ch.no == ZiweiRules.chapter ? (ZiweiRules.table?.segRules ?? [:]) : [:]
        // 章首段只标了卡、没标段名与层:这一章整篇是哪种文字(周易十翼各篇「传 · 系辞传」、庄子的内外杂篇),章题上方标出,可点出卡
        let headCardKey: String? = marks[0].flatMap { m in m.label == nil && m.layer == nil ? m.card : nil }
        let headCard = headCardKey.flatMap { study?.card($0) }
        let forgery = study?.isForgery == true
        if let g = ch.gua {
            out.append(NSAttributedString(string: "第 \(Numerals.chinese(ch.no)) 卦 · \(g.lower)下\(g.upper)上\n", attributes: capAttrs))
        } else if forgery {
            // 伪书(规格 §5.1 M):章题上方这一行固定是「⚠ 托名 · 疑现代伪作」,警示色,点了出辨伪总卡(cards["forgery"];没有就用章卡)
            let line = NSMutableAttributedString(string: ch.kind == "text" ? "" : "第 \(Numerals.chinese(ch.no)) \(unit) · ", attributes: capAttrs)
            line.append(NSAttributedString(string: "⚠ 托名 · 疑现代伪作", attributes: capAttrs.merging([.foregroundColor: UIColor.inkWarn]) { $1 }))
            let k = study?.card("forgery") != nil ? "forgery" : headCardKey
            if k != nil {
                let m = NSMutableAttributedString(string: " ", attributes: capAttrs)
                let att = NSTextAttachment()
                att.image = UIImage(systemName: "info.circle", withConfiguration: UIImage.SymbolConfiguration(pointSize: small * 1.05, weight: .medium))?
                    .withTintColor(UIColor.inkWarn.withAlphaComponent(0.8), renderingMode: .alwaysOriginal)
                att.bounds = CGRect(x: 0, y: -small * 1.05 * 0.2, width: small * 1.05, height: small * 1.05)
                m.append(NSAttributedString(attachment: att))
                line.append(m)
            }
            line.append(NSAttributedString(string: "\n", attributes: capAttrs))
            line.addAttribute(.kern, value: 2, range: NSRange(location: 0, length: line.length))
            if let k { line.addAttribute(.deskCard, value: k, range: NSRange(location: 0, length: line.length - 1)) }
            out.append(line)
        } else if let k = headCardKey, let c = headCard, let name = c.name {
            // 层名与卡名相同的(庄子「内篇」)只写一遍;卡名以层名起头的(菜根谭「后集：山林也须辨心」、传习录「卷中：…」)也不再叠一遍层名
            let layerName = c.layer.flatMap { study?.layers[$0]?.name }
            let kicker = ([layerName.map { name.hasPrefix($0) } == true ? nil : layerName] + [name]).compactMap { $0 }.joined(separator: " · ")
            let line = NSMutableAttributedString(string: (ch.kind == "text" ? "" : "第 \(Numerals.chinese(ch.no)) \(unit) · ") + kicker)
            line.append(mark())
            line.append(NSAttributedString(string: "\n"))
            line.addAttributes(capAttrs, range: NSRange(location: 0, length: line.length))
            line.addAttribute(.kern, value: 2, range: NSRange(location: 0, length: line.length))
            line.addAttribute(.deskCard, value: k, range: NSRange(location: 0, length: line.length - 1))
            out.append(line)
        } else if ch.kind != "text", ch.title != "第\(Numerals.chinese(ch.no))\(unit)" {      // 难经章题就是「第一难」:眉题不再写一遍
            out.append(NSAttributedString(string: "第 \(Numerals.chinese(ch.no)) \(unit)\n", attributes: capAttrs))
        }
        // 篇首说明:这张卡第一次出现的那一章(系辞上、系辞下各自的第一章)
        let introFirst: Bool = headCardKey.map { k in !(study?.marks ?? [:]).contains { ck, segs in (Int(ck) ?? .max) < ch.no && segs["0"]?.card == k } } ?? false
        let textCard = introFirst ? headCard : nil
        // 骨架(规格 §2 I):章题下一行小字写这一篇的论点,紧跟「这一篇怎么走」入口。排版里固定的两行,不做页内展开(展开会让分页重排)
        let skel = study?.skeleton(ch: ch.no).flatMap { $0.steps.isEmpty ? nil : $0 }
        let skelLine: (CGFloat) -> NSAttributedString = { spacing in
            guard let sk = skel else { return NSAttributedString() }
            let ps = NSMutableParagraphStyle()
            ps.paragraphSpacing = spacing
            ps.lineSpacing = style.fontSize * 0.28
            let size = max(14, style.fontSize * 0.62)
            let p = NSMutableAttributedString(string: sk.thesis.isEmpty ? "" : sk.thesis + "\u{2028}", attributes: [.font: UIFont.systemFont(ofSize: size), .foregroundColor: style.soft])
            let entry = NSMutableAttributedString(string: "这一篇怎么走 ")
            entry.append(glyph("chevron.right", max(10, style.fontSize * 0.42)))
            entry.addAttributes([.font: UIFont.systemFont(ofSize: max(13, style.fontSize * 0.58), weight: .semibold), .foregroundColor: style.accent, .kern: 1],
                                range: NSRange(location: 0, length: entry.length))
            p.append(entry)
            p.append(NSAttributedString(string: "\n", attributes: [.font: UIFont.systemFont(ofSize: size), .foregroundColor: style.soft]))
            p.addAttributes([.paragraphStyle: ps, .deskSeg: -1], range: NSRange(location: 0, length: p.length))
            p.addAttribute(.deskCard, value: StudyEntry.skeleton(ch: ch.no).raw, range: NSRange(location: 0, length: p.length - 1))
            return p
        }
        // 伪书(规格 §5.1 M「拆这一卷」):骨架的位置换成 dissect 的头一句(超长截到一行半)+ 入口「拆这一卷 ›」
        let dis = forgery && skel == nil ? study?.dissect(ch: ch.no) : nil
        let disLine: (CGFloat) -> NSAttributedString = { spacing in
            guard let d = dis else { return NSAttributedString() }
            let ps = NSMutableParagraphStyle()
            ps.paragraphSpacing = spacing
            ps.lineSpacing = style.fontSize * 0.28
            let size = max(14, style.fontSize * 0.62)
            // 一行半:按栏宽能排下的字数估(小字的字宽约等于字号),留一个字给「…」
            let cap = max(8, Int((style.pageWidth / size) * 1.5) - 1)
            let first = d.firstSentence
            let says = first.count > cap ? String(first.prefix(cap - 1)) + "…" : first
            let p = NSMutableAttributedString(string: says.isEmpty ? "" : says + "\u{2028}", attributes: [.font: UIFont.systemFont(ofSize: size), .foregroundColor: style.soft])
            let entry = NSMutableAttributedString(string: "拆这一卷 ")
            let att = NSTextAttachment()
            let side = max(10, style.fontSize * 0.42)
            att.image = UIImage(systemName: "chevron.right", withConfiguration: UIImage.SymbolConfiguration(pointSize: side, weight: .medium))?
                .withTintColor(UIColor.inkWarn.withAlphaComponent(0.8), renderingMode: .alwaysOriginal)
            let sz = att.image?.size ?? CGSize(width: side, height: side)
            att.bounds = CGRect(x: 0, y: -side * 0.2, width: side * sz.width / max(sz.height, 1), height: side)
            entry.append(NSAttributedString(attachment: att))
            entry.addAttributes([.font: UIFont.systemFont(ofSize: max(13, style.fontSize * 0.58), weight: .semibold), .foregroundColor: UIColor.inkWarn, .kern: 1],
                                range: NSRange(location: 0, length: entry.length))
            p.append(entry)
            p.append(NSAttributedString(string: "\n", attributes: [.font: UIFont.systemFont(ofSize: size), .foregroundColor: style.soft]))
            p.addAttributes([.paragraphStyle: ps, .deskSeg: -1], range: NSRange(location: 0, length: p.length))
            p.addAttribute(.deskCard, value: StudyEntry.dissect(ch: ch.no).raw, range: NSRange(location: 0, length: p.length - 1))
            return p
        }
        // 章首的前置条(规格 §6.3):「这一章要用到」+ 各概念的小签(可点出概念卡;打开过的画淡)。读法包有 needs、本机有组包才出;
        // 没有的书这里是 nil,下面的排法一个字节不变
        let needsLine: ((CGFloat) -> NSAttributedString)? = {
            guard let study, let g = study.base, case let ids = study.needs(ch: ch.no), !ids.isEmpty,
                  let base = BaseStore.shared.pack(g) else { return nil }
            let named = ids.compactMap { id in base.concepts[id].map { (id, $0.name) } }
            guard !named.isEmpty else { return nil }
            return { spacing in
                let ps = NSMutableParagraphStyle()
                ps.paragraphSpacing = spacing
                ps.lineSpacing = style.fontSize * 0.5
                let size = max(14, style.fontSize * 0.62)
                let font = UIFont.systemFont(ofSize: size, weight: .medium)
                // 「这一章要用到」几个字之间也不断行(U+2060):小签多、头一个签排不进第一行时,整句挪不动,只把签折到下一行,不把「到」字甩下去
                let p = NSMutableAttributedString(string: "这一章要用到".map(String.init).joined(separator: "\u{2060}") + "\u{2003}", attributes: [
                    .font: UIFont.systemFont(ofSize: max(13, style.fontSize * 0.56), weight: .semibold), .foregroundColor: style.soft, .kern: 1])
                for (i, (id, name)) in named.enumerated() {
                    if i > 0 { p.append(NSAttributedString(string: "\u{2004}", attributes: [.font: font])) }
                    // 签的两头各留四分之一个字的空(U+2005,底色画到这里),字与字、空与字之间不断行(U+2060):一个签不拆到两行
                    let t = (["\u{2005}"] + name.map(String.init) + ["\u{2005}"]).joined(separator: "\u{2060}")
                    p.append(NSAttributedString(string: t, attributes: [.font: font, .foregroundColor: style.accent,
                                                                         .deskChip: g + "|" + id, .deskCard: StudyEntry.concept(id).raw]))
                }
                Self.wrapJoined(p, width: style.pageWidth)
                p.append(NSAttributedString(string: "\n", attributes: [.font: font]))
                p.addAttributes([.paragraphStyle: ps, .deskSeg: -1, .deskNeeds: "这一章要用到\u{FF1A}" + named.map(\.1).joined(separator: "、")],
                                range: NSRange(location: 0, length: p.length))
                return p
            }
        }()
        // 章首「本章图」条(观数第 3 批 §4 第 1 条):前置条下面一行「本章图」+ 一枚枚小签(件的小图标 + 件名),点了出那一件、预置好状态。
        // 读法包有 figs 才出;没有的书一个字节不变
        let headFigs = (study?.headFigs(ch: ch.no) ?? []).compactMap { i, f in FigKit(rawValue: f.kit).map { (i, $0) } }
        let figsLine: ((CGFloat) -> NSAttributedString)? = headFigs.isEmpty ? nil : { spacing in
            let ps = NSMutableParagraphStyle()
            ps.paragraphSpacing = spacing
            ps.lineSpacing = style.fontSize * 0.5
            let size = max(14, style.fontSize * 0.62)
            let font = UIFont.systemFont(ofSize: size, weight: .medium)
            let p = NSMutableAttributedString(string: "本章图".map(String.init).joined(separator: "\u{2060}") + "\u{2003}", attributes: [
                .font: UIFont.systemFont(ofSize: max(13, style.fontSize * 0.56), weight: .semibold), .foregroundColor: style.soft, .kern: 1])
            for (n, (i, kit)) in headFigs.enumerated() {
                if n > 0 { p.append(NSAttributedString(string: "\u{2004}", attributes: [.font: font])) }
                // 签:四分之一字的空 + 小图标 + 件名 + 四分之一字的空,之间都用 U+2060 粘住(一枚签不拆两行,见 wrapJoined)
                let chip = NSMutableAttributedString(string: "\u{2005}\u{2060}", attributes: [.font: font])
                chip.append(glyph(kit.symbol, size * 0.9))
                chip.append(NSAttributedString(string: "\u{2060}" + (["\u{2006}"] + kit.title.map(String.init) + ["\u{2005}"]).joined(separator: "\u{2060}"), attributes: [.font: font]))
                chip.addAttributes([.foregroundColor: style.accent, .deskChip: "fig|\(i)", .deskCard: StudyEntry.fig(i).raw], range: NSRange(location: 0, length: chip.length))
                p.append(chip)
            }
            Self.wrapJoined(p, width: style.pageWidth)
            p.append(NSAttributedString(string: "\n", attributes: [.font: font]))
            p.addAttributes([.paragraphStyle: ps, .deskSeg: -1, .deskNeeds: "本章图\u{FF1A}" + headFigs.map(\.1.title).joined(separator: "、")],
                            range: NSRange(location: 0, length: p.length))
            return p
        }
        // 章首一行「三种声音」(神峰通考,观数第 5 批后半):这一章有说话人标记、且书里有整段淡染的声音才出——张楠(主题色)· 旧说 · 后人补入
        let voiceLine: ((CGFloat) -> NSAttributedString)? = {
            guard let study, study.hasTones, !study.marks(ch: ch.no).values.allSatisfy({ $0.says.isEmpty }) else { return nil }
            let voices = study.speakers.sorted { (a, b) in (a.value.tone == nil ? 0 : a.value.tone == "old" ? 1 : 2, a.key) < (b.value.tone == nil ? 0 : b.value.tone == "old" ? 1 : 2, b.key) }
            return { spacing in
                let ps = NSMutableParagraphStyle()
                ps.paragraphSpacing = spacing
                ps.lineSpacing = style.fontSize * 0.4
                let size = max(13, style.fontSize * 0.56)
                let p = NSMutableAttributedString(string: "三种声音".map(String.init).joined(separator: "\u{2060}") + "\u{2003}", attributes: [
                    .font: UIFont.systemFont(ofSize: size, weight: .semibold), .foregroundColor: style.soft, .kern: 1])
                for (n, (_, sp)) in voices.enumerated() {
                    if n > 0 { p.append(NSAttributedString(string: "\u{2002}·\u{2002}", attributes: [.font: UIFont.systemFont(ofSize: size), .foregroundColor: style.faint])) }
                    let col = sp.tone.map { VoiceTone.strong($0) } ?? style.accent
                    p.append(NSAttributedString(string: "\u{25A0}\u{2060}" + sp.name.map(String.init).joined(separator: "\u{2060}"), attributes: [.font: UIFont.systemFont(ofSize: size, weight: .medium), .foregroundColor: col]))
                }
                Self.wrapJoined(p, width: style.pageWidth)
                p.append(NSAttributedString(string: "\n", attributes: [.font: UIFont.systemFont(ofSize: size)]))
                p.addAttributes([.paragraphStyle: ps, .deskSeg: -1, .deskNeeds: "三种声音\u{FF1A}" + voices.map { $0.value.name }.joined(separator: "、") + "\u{FF1B}张楠只染开口，旧说与后人补入整段淡染"],
                                range: NSRange(location: 0, length: p.length))
                return p
            }
        }()
        let strip = needsLine != nil || figsLine != nil || voiceLine != nil
        let below = skel != nil || dis != nil || strip      // 章题下面还接着骨架 / 拆这一卷那两行 / 前置条 / 本章图
        if !ch.title.isEmpty {
            // 卦名下面一行:读音 + 一句提要;传的第一章:篇首一段说明
            let guaSub: String? = ch.gua.flatMap { g in
                let sum = study?.gua?[String(ch.src.ch)]?.summary
                return [g.pinyin, sum ?? ""].filter { !$0.isEmpty }.joined(separator: "　")
            }.flatMap { $0.isEmpty ? nil : $0 }
            let intro: String? = textCard?.intro
            let hasSub = study != nil && (guaSub != nil || intro != nil)
            let ts = NSMutableParagraphStyle(); ts.paragraphSpacing = hasSub || below ? style.fontSize * 0.4 : style.fontSize * 1.3
            let titleFont = style.face.uiBold(style.fontSize * 1.5)
            let line = NSMutableAttributedString()
            if let g = ch.gua {
                let side = titleFont.capHeight * 1.25
                let att = NSTextAttachment()
                att.image = Hexagram.image(binary: g.binary, side: side, color: style.accent)
                att.bounds = CGRect(x: 0, y: -side * 0.1, width: side, height: side)
                line.append(NSAttributedString(attachment: att))
                line.append(NSAttributedString(string: "  "))
            }
            // 题末带括注作者的(宋词「念奴娇·赤壁怀古（苏轼）」、元曲「乾荷叶 (刘秉忠)」):括注小一号、淡一些、整个不拆行——
            // 不然大字号下会折成「（苏」「轼）」两截
            let (head, tail) = Self.titleSplit(ch.title)
            line.append(NSAttributedString(string: head))
            line.addAttributes([.font: titleFont, .foregroundColor: style.text], range: NSRange(location: 0, length: line.length))
            if let tail {
                let t = (["（"] + tail.map(String.init) + ["）"]).joined(separator: "\u{2060}")
                let tailAttr = NSAttributedString(string: t, attributes: [.font: style.face.uiBold(style.fontSize * 0.95), .foregroundColor: style.soft])
                // 正题加括注一行放不下就让括注另起一行(TextKit 1 不认 U+2060,不这样会折成「（苏」「轼）」)
                let fits = style.pageWidth <= 0 || line.size().width + tailAttr.size().width + style.fontSize * 0.3 <= style.pageWidth - 1
                line.append(NSAttributedString(string: fits ? "\u{2006}" : "\u{2028}", attributes: [.font: titleFont]))
                line.append(tailAttr)
            }
            line.append(NSAttributedString(string: "\n", attributes: [.font: titleFont]))
            line.addAttributes([.paragraphStyle: ts, .deskSeg: -1], range: NSRange(location: 0, length: line.length))
            out.append(line)
            if hasSub {
                let ss = NSMutableParagraphStyle()
                ss.paragraphSpacing = below ? style.fontSize * 0.55 : style.fontSize * 1.2     // 下面还接着骨架那两行
                ss.lineSpacing = style.fontSize * 0.28
                let sub = NSMutableAttributedString(string: (guaSub ?? intro ?? "") + "\n", attributes: [
                    .font: UIFont.systemFont(ofSize: max(14, style.fontSize * 0.62)), .foregroundColor: style.soft, .paragraphStyle: ss, .deskSeg: -1])
                if guaSub != nil, let g = ch.gua, !g.pinyin.isEmpty {
                    sub.addAttributes([.font: UIFont.systemFont(ofSize: max(14, style.fontSize * 0.62), weight: .semibold).rounded, .foregroundColor: style.accent],
                                      range: NSRange(location: 0, length: (g.pinyin as NSString).length))
                } else if intro != nil {
                    sub.addAttribute(.deskCard, value: headCardKey ?? "", range: NSRange(location: 0, length: sub.length - 1))
                }
                out.append(sub)
            }
            if skel != nil { out.append(skelLine(strip ? style.fontSize * 0.55 : style.fontSize * 1.2)) }
            else if dis != nil { out.append(disLine(strip ? style.fontSize * 0.55 : style.fontSize * 1.2)) }
        } else if skel != nil {
            out.append(skelLine(strip ? style.fontSize * 0.55 : style.fontSize * 1.2))
        } else if dis != nil {
            out.append(disLine(strip ? style.fontSize * 0.55 : style.fontSize * 1.2))
        }
        if let needsLine { out.append(needsLine(figsLine != nil || voiceLine != nil ? style.fontSize * 0.35 : style.fontSize * 1.2)) }
        if let figsLine { out.append(figsLine(voiceLine != nil ? style.fontSize * 0.35 : style.fontSize * 1.2)) }
        if let voiceLine { out.append(voiceLine(style.fontSize * 1.2)) }
        // 格律(规格 §8.8 W1):开着、且这一章在读法包 prosody 里的,章首一行凡例(符号与「依韵书所记,不判合律与否」)
        let prosody = style.prosody ? study?.prosody : nil
        if let pr = prosody, let cfg = pr.chapter(ch.no) { out.append(Self.prosodyLegend(cfg, style: style, center: style.verse || (ch.verse ?? false))) }
        // 分层版式(读法包 marks;规格 docs/desk-reading-spec.md §2 A):段按所属层的 style 排——flush 顶格 · flush-bold 顶格加重 ·
        // indent 低一格 · quiet 小一号淡一些 · rule 左侧一道细线(DeskLayoutManager 画)。段上方标段名(层名 · label,有卡的带小 i 可点);
        // 节(open … close)起处另起节头。没有 marks 的书照旧平排。周易的卦另有几样数据表达不了的:爻题着色可点、文言节头下一句交代、爻辞与小象挨着。
        let zi = style.fontSize + 0.6                   // 低一格:一个字宽
        let ruleInset = max(12, style.fontSize * 0.62)  // rule 的段让出左边画线
        let wen = ch.gua != nil ? study?.wenyan?[String(ch.src.ch)] : nil
        let labelLine: (String, String?, Int, CGFloat, String?) -> NSAttributedString = { text, card, seg, indent, rule in
            let ls = NSMutableParagraphStyle()
            ls.paragraphSpacing = style.fontSize * 0.22
            ls.firstLineHeadIndent = indent; ls.headIndent = indent
            let l = NSMutableAttributedString(string: text)
            if card != nil, study != nil { l.append(mark()) }
            l.append(NSAttributedString(string: "\n"))
            l.addAttributes([.font: UIFont.systemFont(ofSize: small, weight: .semibold), .foregroundColor: style.accent, .kern: 2, .paragraphStyle: ls, .deskSeg: seg],
                            range: NSRange(location: 0, length: l.length))
            if let card, study != nil { l.addAttribute(.deskCard, value: card, range: NSRange(location: 0, length: l.length - 1)) }
            if let rule { l.addAttribute(.deskRule, value: rule, range: NSRange(location: 0, length: l.length)) }
            return l
        }
        let gap = style.fontSize * 1.0                  // 段与段之间
        // 按步分开显示(规格 §2 I 末):这一章有带 k 的步才生效;每一步开头一行小字「第 N 步 · 步名」(同段名行的字号、颜色、字距,
        // 可点出「这一篇怎么走」),这一步有列举的,后面跟一行「摊开 · …」(只列这一步的各组)。从段中间起的步在那里另起一段。
        // 步名行与摊开行属于这一步起点所在的那一段(.deskSeg),不进正文层,另打 .deskStep;没有带 k 的章不走这里,排法不变
        let stepSplit: StepStarts? = skel == nil ? nil : StepStarts(steps: skel!.steps) { ch.segs.indices.contains($0) ? ch.segs[$0].o : nil }
        let stepHead: (StepStarts.Start, Int, CGFloat) -> NSAttributedString = { st, seg, indent in
            guard let steps = skel?.steps, steps.indices.contains(st.step) else { return NSAttributedString() }
            let step = steps[st.step]
            let ls = NSMutableParagraphStyle()
            ls.paragraphSpacing = style.fontSize * 0.22
            ls.firstLineHeadIndent = indent; ls.headIndent = indent
            let attrs: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: small, weight: .semibold), .foregroundColor: style.accent, .kern: 2,
                                                        .paragraphStyle: ls, .deskSeg: seg, .deskStep: st.step]
            let out = NSMutableAttributedString()
            let l = NSMutableAttributedString(string: "第 \(st.step + 1) 步 · \(step.title) ")
            l.append(glyph("chevron.right", small * 0.8))
            l.append(NSAttributedString(string: "\n"))
            l.addAttributes(attrs, range: NSRange(location: 0, length: l.length))
            l.addAttribute(.deskCard, value: StudyEntry.skeleton(ch: ch.no).raw, range: NSRange(location: 0, length: l.length - 1))
            out.append(l)
            let lists = (step.lists ?? []).filter { !$0.items.isEmpty && StudyPack.anchorSeg($0) != nil }
            if let a = lists.first.flatMap(StudyPack.anchorSeg) {
                let t = NSMutableAttributedString(attributedString: glyph("tablecells", small * 0.95))
                t.append(NSAttributedString(string: " " + (["摊开"] + lists.map(\.title)).joined(separator: " · ") + "\n"))
                t.addAttributes(attrs, range: NSRange(location: 0, length: t.length))
                t.addAttribute(.deskCard, value: StudyEntry.spread(ch: ch.no, seg: a, step: st.step).raw, range: NSRange(location: 0, length: t.length - 1))
                out.append(t)
            }
            return out
        }
        let tsy = NSMutableParagraphStyle()             // 译文块:左右缩进留出底色的边
        tsy.lineSpacing = style.fontSize * 0.3
        tsy.paragraphSpacingBefore = 12
        tsy.paragraphSpacing = 12 + gap
        tsy.firstLineHeadIndent = 18; tsy.headIndent = 18; tsy.tailIndent = -14
        let verse = style.verse || (ch.verse ?? false)
        // 这一章里的互指两头(读法包 xrefs 的下标 + 哪一头);先按章筛一遍,逐段时不再扫整张表
        // 跨书互指(to 带 book)的被指处在那本书里,不在本书标;别的书引到本书这一段的(backrefs)标成「b3」,同反向记号
        typealias XrefEnd = (tok: String, reverse: Bool, loc: StudyPack.Loc)
        var xrefEnds: [XrefEnd] = []
        let here: (StudyPack.Loc) -> Bool = { $0.book == nil && $0.ch == ch.no && $0.seg != nil }
        for (i, x) in (study?.xrefs ?? []).enumerated() {
            if here(x.from) { xrefEnds.append(("f\(i)", false, x.from)) }
            if here(x.to) { xrefEnds.append(("t\(i)", true, x.to)) }
        }
        for (i, b) in (study?.backrefs ?? []).enumerated() where here(b.at) { xrefEnds.append(("b\(i)", true, b.at)) }
        // 命例(规格 §6.3 第 2 条,命理书):这一章各段里 kind == case 的四柱 → (全书下标, 四柱末尾在该段原文里的 utf16 位置)。
        // 读法包没有 pillars 的书是空表,下面一个字节不变
        var pillarEnds: [Int: [(idx: Int, start: Int, end: Int)]] = [:]
        if let st = study, !st.pillars.isEmpty {
            for pi in st.casePillars(ch: ch.no) {
                let p = st.pillars[pi]
                guard ch.segs.indices.contains(p.seg), let r = PillarQuotes.rawRange(p, ch.segs[p.seg].o as NSString) else { continue }
                pillarEnds[p.seg, default: []].append((pi, r.location, NSMaxRange(r)))
            }
        }
        // 这一章排出来的第一段还没排(从前一章接过来的节,节头「接上 · 节名」排在它前面)
        var firstShown = true
        for (i, s) in ch.segs.enumerated() {
            // 筛读:不在路径上的段不排;连着的几段在第一段处收成一行小字(同段名行的字号与颜色),点了展开这一处。
            // 这一行不属于任何段(.deskSeg -1),页首段、续读都落在路径上的段上;段号照旧,划线、注释坐标不受影响
            if let vis = style.visible, !vis.contains(i) {
                if i == 0 || vis.contains(i - 1) {
                    var j = i
                    while j + 1 < ch.segs.count, !vis.contains(j + 1) { j += 1 }
                    let fs = NSMutableParagraphStyle()
                    fs.paragraphSpacing = gap
                    // 略去的几段都标了层(滴天髓「只读原文」略去原注、任氏曰):收成一道细的一行,写出略的是哪几层(规格 §8.8 W6)
                    let names: [String] = marks.isEmpty ? [] : (i...j).compactMap { k in study?.layerKey(ch: ch.no, seg: k).flatMap { study?.layers[$0]?.name } }
                        .filter { !$0.isEmpty }.reduce(into: []) { if !$0.contains($1) { $0.append($1) } }
                    let thin = !names.isEmpty && names.count <= 3
                    let text = thin ? "┄┄ 略 " + names.joined(separator: " · ") + " \(j - i + 1) 段 ┄┄\n" : "…… 略 \(j - i + 1) 段\n"
                    let l = NSMutableAttributedString(string: text, attributes: [
                        .font: UIFont.systemFont(ofSize: thin ? small * 0.92 : small, weight: thin ? .regular : .semibold),
                        .foregroundColor: thin ? style.soft : style.accent, .kern: thin ? 1 : 2, .paragraphStyle: fs, .deskSeg: -1])
                    l.addAttribute(.deskCard, value: StudyEntry.fold(ch: ch.no, from: i, to: j).raw, range: NSRange(location: 0, length: l.length - 1))
                    out.append(l)
                }
                continue
            }
            let block = NSMutableAttributedString()
            let open = (style.showTranslation || style.revealed.contains(i)) && !(s.t ?? "").isEmpty
            let os = NSMutableParagraphStyle()
            os.lineSpacing = style.fontSize * 0.5
            os.paragraphSpacing = open ? style.fontSize * 0.45 : gap
            // 爻题(初九、六二…用九)排在爻辞前面,用主题色;彖、象的原文自带「彖曰」「象曰」,不另标
            // 语录体(论语)每条前面标条号,小一号、主题色,方便「某篇第几条」这样指认
            let isLine = s.line != nil && s.label != nil && s.label != "象"
            let isTitle = s.kind == "title"          // 诗题(《关雎》):章内小标题
            // 这一段下面要不要排格律行:段与它之间只留一点空,段间的留白挪到格律行后面
            let prosLines: [StudyProsody.Line]? = isTitle ? nil : prosody?.lines(ch: ch.no, seg: i)
            if prosLines != nil { os.paragraphSpacing = style.fontSize * 0.3 }
            let m = marks[i]
            let layerKey = marks.isEmpty ? nil : study?.layerKey(ch: ch.no, seg: i)
            let layer = layerKey.flatMap { study?.layers[$0] }
            let lstyle = layer?.styleKind
            let secs = marks.isEmpty ? [] : (study?.sections(at: ch.no, seg: i) ?? [])
            // 这一段的细线归哪一节:最里层的节;不在节里的连着的 rule 段算一道
            var rule: String? = lstyle == .rule ? (secs.last?.key ?? "~" + (layerKey ?? "")) : nil
            let indent0: CGFloat = switch lstyle { case .indent: zi; case .rule: ruleInset; default: 0 }
            var indent = indent0
            // 一段多节按落点分开(规格 §1 layers.head 下注):这一段起的几节(节卡的 eg.at 落在本段、带 k)有一节不从段首起,
            // 就在各节的 k 处断开另起一段,节头各放在自己那一节前面,细线各管各的;段首到第一节 k 之前的字若不在别的节里,不带线。
            // 只分显示、不动坐标(同按步分开:插进去的换段与节头不进正文层,InsertMap 扣回)。没有这种段的书一个字节不变
            var exPieces: [(start: Int, rule: String?, heads: [StudyPack.Section])] = []
            if !isTitle, let st = study, !secs.isEmpty {
                let L = (s.o as NSString).length
                let opening = secs.filter { $0.from.ch == ch.no && ($0.from.seg ?? 0) == i && st.sectionHeaded($0) }
                let starts: [(off: Int, sec: StudyPack.Section)] = opening.map { sec in
                    var off = 0
                    if let ck = st.sectionCardKey(sec.key), let at = st.card(ck)?.eg?.at, at.book == nil, at.ch == ch.no, at.seg == i,
                       let k = at.k, !k.isEmpty {
                        let r = (s.o as NSString).range(of: k)
                        if r.location != NSNotFound, r.location < L { off = r.location }
                    }
                    return (off, sec)
                }.enumerated().sorted { ($0.element.off, $0.offset) < ($1.element.off, $1.offset) }.map(\.element)
                if starts.contains(where: { $0.off > 0 }) {
                    let outer = secs.filter { o in !opening.contains(o) }
                    let atZero = starts.filter { $0.off == 0 }
                    let firstRule: String? = lstyle == .rule ? (atZero.last?.sec.key ?? outer.last?.key) : nil
                    exPieces = [(0, firstRule, atZero.map(\.sec))]
                    for st0 in starts where st0.off > 0 {
                        if let last = exPieces.last, last.start == st0.off {
                            exPieces[exPieces.count - 1].heads.append(st0.sec)
                            exPieces[exPieces.count - 1].rule = lstyle == .rule ? st0.sec.key : nil
                        } else {
                            exPieces.append((st0.off, lstyle == .rule ? st0.sec.key : nil, [st0.sec]))
                        }
                    }
                    rule = exPieces[0].rule
                    indent = rule != nil || lstyle != .rule ? indent0 : 0
                }
            }
            let exSplit = !exPieces.isEmpty
            let pieceIndent: (String?) -> CGFloat = { r in r != nil || lstyle != .rule ? indent0 : 0 }
            os.firstLineHeadIndent = indent; os.headIndent = indent
            // 爻辞与它的小象挨着(同一爻的两段):中间少留一点
            if ch.gua != nil, isLine, !open, ch.segs.indices.contains(i + 1), ch.segs[i + 1].line == s.line { os.paragraphSpacing = style.fontSize * 0.4 }
            // 从这一段起的节:另起节头「层名 · 节名」(外层在前),可点出节的卡
            // 节头的字:「层名 · 节名」;层写了 head: kicker 的,用节卡的 kicker 代替层名(卡没有 kicker 的仍用层名)
            let secHead: (StudyPack.Section) -> NSMutableAttributedString? = { sec in
                guard let name = study?.sectionName(sec) else { return nil }
                let ck = study?.sectionCardKey(sec.key)
                let hs = NSMutableParagraphStyle()
                hs.paragraphSpacingBefore = style.fontSize * 0.9
                hs.paragraphSpacing = style.fontSize * 0.3
                var lead = layer?.name
                if layer?.head == "kicker", let k = ck.flatMap({ study?.card($0)?.kicker }), !k.isEmpty { lead = k }
                let h = NSMutableAttributedString(string: ([lead].compactMap { $0 }.filter { !$0.isEmpty } + [name]).joined(separator: " · "))
                if ck != nil { h.append(mark()) }
                h.append(NSAttributedString(string: "\n"))
                h.addAttributes([.font: style.face.uiBold(style.fontSize * 1.08), .foregroundColor: style.accent, .kern: 2, .paragraphStyle: hs, .deskSeg: i],
                                range: NSRange(location: 0, length: h.length))
                if let ck { h.addAttribute(.deskCard, value: ck, range: NSRange(location: 0, length: h.length - 1)) }
                return h
            }
            // 从前一章接过来、到这一章才收的节(周易系辞下《本义》第九章跨底本第七、八两章):章里排出来的第一段前面
            // 出「接上 · 节名」(同网站阅读页屏首的续节头),免得这一章开头读者不知道还在哪一节里。只有节跨章的书才有,别的书一个字节不变
            if firstShown {
                for sec in secs where sec.from.ch < ch.no && study?.sectionHeaded(sec) == true {
                    guard let h = secHead(sec) else { continue }
                    h.replaceCharacters(in: NSRange(location: 0, length: 0), with: "接上 · ")      // 沿用后面字的样式与可点的卡
                    block.append(h)
                }
            }
            firstShown = false
            let inlineHeads = Set(exPieces.dropFirst().flatMap(\.heads).map(\.key))
            for sec in secs where sec.from.ch == ch.no && sec.from.seg == i && study?.sectionHeaded(sec) == true && !inlineHeads.contains(sec.key) {
                guard let h = secHead(sec) else { continue }
                let ck = study?.sectionCardKey(sec.key)
                block.append(h)
                // 周易文言:节头下面一句交代
                if ck == "wenyan", let note = wen?.note {
                    let ns = NSMutableParagraphStyle()
                    ns.lineSpacing = style.fontSize * 0.25
                    ns.paragraphSpacing = style.fontSize * 0.7
                    block.append(NSAttributedString(string: note + "\n", attributes: [
                        .font: UIFont.systemFont(ofSize: max(14, style.fontSize * 0.62)), .foregroundColor: style.soft, .paragraphStyle: ns, .deskSeg: i]))
                }
            }
            // 按步分开显示:从这一段段首起的步,步名行排在节头之后、段名之前
            for st in stepSplit?.heads(seg: i) ?? [] {
                let h = NSMutableAttributedString(attributedString: stepHead(st, i, indent))
                if let rule { h.addAttribute(.deskRule, value: rule, range: NSRange(location: 0, length: h.length)) }
                block.append(h)
            }
            // 段名:在另起了节头的节里只写小标本身(节头已经说了是哪一层),其余写「层名 · 段名」
            if let l = m?.label, !l.isEmpty {
                let inHeaded = secs.contains { study?.sectionHeaded($0) == true }
                let text = inHeaded ? l : ([layer?.name].compactMap { $0 }.filter { !$0.isEmpty && $0 != l } + [l]).joined(separator: " · ")      // 段名与层名同字(近思录「卷首提要」)只写一遍
                block.append(labelLine(text, m?.card.flatMap { study?.card($0) != nil ? $0 : nil }, i, indent, rule))
            }
            // 摊开(规格 §2 I):有列举的段,段前一行小字「摊开 · 五事 · 七计」,整行一个入口,点了出表。
            // 走段名行的路子(同字号、同色、同属这一段),分页防孤行、旁白并进后一段都现成
            if stepSplit == nil, let ls = spreads[i], !ls.isEmpty {
                let ps = NSMutableParagraphStyle()
                ps.paragraphSpacing = style.fontSize * 0.22
                ps.firstLineHeadIndent = indent; ps.headIndent = indent
                let l = NSMutableAttributedString(attributedString: glyph("tablecells", small * 0.95))
                l.append(NSAttributedString(string: " " + (["摊开"] + ls.map(\.title)).joined(separator: " · ") + "\n"))
                l.addAttributes([.font: UIFont.systemFont(ofSize: small, weight: .semibold), .foregroundColor: style.accent, .kern: 2, .paragraphStyle: ps, .deskSeg: i],
                                range: NSRange(location: 0, length: l.length))
                l.addAttribute(.deskCard, value: StudyEntry.spread(ch: ch.no, seg: i).raw, range: NSRange(location: 0, length: l.length - 1))
                if let rule { l.addAttribute(.deskRule, value: rule, range: NSRange(location: 0, length: l.length)) }
                block.append(l)
            }
            // 语录体的条号上标;原文自带底本条号(「1、濂溪先生曰」:数字 + 顿号起头)的段不再画,免得叠成「²1、」
            let tag = isLine || isTitle ? (isLine ? s.label! + "　" : "") : (style.template == "yulu" && !Self.hasOwnNumber(s.o) ? "\(i + 1)  " : "")
            // 韵文:逢 ，。；！？ 断行(与网站同一套句读),行间插 U+2028——同一段落内换行,不另起段,
            // 「一段尽量不拆两栏」照旧按段算;原文层的偏移靠 seps 扣回去,划线、注释坐标不变
            let breaks = verse && !isTitle ? Self.verseBreaks(s.o) : []
            var shown = s.o
            for b in breaks.reversed() { shown = (shown as NSString).replacingCharacters(in: NSRange(location: b, length: 0), with: "\u{2028}") }
            let shift: (Int, Bool) -> Int = { u, end in u + breaks.filter { end ? $0 < u : $0 <= u }.count }
            if verse && !isTitle {
                os.alignment = .center
                os.lineSpacing = style.fontSize * 0.42
            }
            if isTitle {
                os.alignment = verse ? .center : .natural
                os.paragraphSpacingBefore = i == 0 ? 0 : style.fontSize * 0.9
                os.paragraphSpacing = open ? style.fontSize * 0.45 : style.fontSize * 0.55
            }
            // 书包典籍的段名(label):原文上方一行小字,主题色;不进原文层,划线偏移不受影响
            if style.template == "deskbook", !isLine, let l = s.label, !l.isEmpty {
                let ls = NSMutableParagraphStyle(); ls.paragraphSpacing = style.fontSize * 0.2
                block.append(NSAttributedString(string: l + "\n", attributes: [
                    .font: UIFont.systemFont(ofSize: max(12, style.fontSize * 0.52), weight: .semibold), .foregroundColor: style.accent,
                    .kern: 2, .paragraphStyle: ls, .deskSeg: i]))
            }
            let para = NSMutableAttributedString(string: tag + shown + "\n", attributes: [
                .font: isTitle ? style.face.uiBold(style.fontSize * 1.08) : lstyle == .flushBold ? style.face.uiBold(style.fontSize)
                    : lstyle == .quiet ? style.face.ui(style.fontSize * 0.88) : style.face.ui(style.fontSize),
                .foregroundColor: isTitle ? style.accent : lstyle == .quiet ? style.soft : style.text, .paragraphStyle: os, .kern: isTitle ? 2 : 0.6, .deskSeg: i])
            let lead = (tag as NSString).length
            para.addAttribute(.deskLayer, value: "o", range: NSRange(location: lead, length: (shown as NSString).length))
            // 段首就是层名(滴天髓「原注：」「任氏曰：」):这几个字染主题色,原注 / 任氏曰一眼分得开(只改颜色,不改字、不改字体)
            if let n = layer?.name, n.count >= 2, s.o.hasPrefix(n), let nx = s.o.dropFirst(n.count).first, nx == "\u{FF1A}" || nx == ":" {
                para.addAttribute(.foregroundColor, value: style.accent, range: NSRange(location: lead, length: (n as NSString).length + 1))
            }
            // 叠章(规格 §5.1 L,诗经):重章的诗,诗题右边一枚细线「叠」字小章,点了出叠章对照。不进正文层(划线、偏移不受影响);
            // 只有读法包里有 stanzas 且这首 repeat 的诗才加,别的书、别的诗一个字节不变
            if isTitle, study?.poem(ch: ch.no, titleSeg: i)?.repeat == true {
                let m = NSMutableAttributedString(attributedString: StanzaBadge.attachment(side: max(13, style.fontSize * 0.68), color: style.accent.withAlphaComponent(0.8)))
                m.addAttributes([.font: style.face.uiBold(style.fontSize * 1.08), .paragraphStyle: os, .deskSeg: i, .kern: 0,
                                 .deskCard: StudyEntry.stanza(ch: ch.no, seg: i).raw], range: NSRange(location: 0, length: m.length))
                para.insert(m, at: para.length - 1)
            }
            if lead > 0, isLine {
                para.addAttributes([.font: style.face.uiBold(style.fontSize), .foregroundColor: style.accent], range: NSRange(location: 0, length: lead))
                // 爻题可点:说这一爻的阴阳与位置(用九 / 用六另有一张卡)
                if ch.gua != nil, study != nil, let l = s.label {
                    para.addAttribute(.deskCard, value: s.line == 7 ? "use" : "line|\(l)", range: NSRange(location: 0, length: (l as NSString).length))
                }
            } else if lead > 0 {
                para.addAttributes([.font: UIFont.systemFont(ofSize: style.fontSize * 0.5, weight: .semibold).rounded, .foregroundColor: style.accent,
                                    .baselineOffset: style.fontSize * 0.28, .kern: 0], range: NSRange(location: 0, length: lead))
            }
            for (j, n) in (s.n ?? []).enumerated() {
                var r = (s.o as NSString).range(of: n.k)
                guard r.location != NSNotFound else { continue }
                let e = shift(NSMaxRange(r), true)
                r.location = shift(r.location, false)
                r.length = e - r.location
                r.location += lead
                // 带注释的字词:下划线 + .deskNote 标记。不加系统「链接」属性(它拖慢分页、还让一页装的行数与显示略有出入);
                // 线靠 .underlineStyle,出注由页面的轻点手势按 .deskNote 判断。
                // 点线分层(观数第 3 批):挂了带概念组包的书,词头是概念名 / 别称的画朱色细实线,普通注退成淡点线(「只显概念词」时不画线、点字照样出注)
                if let cb = conceptBase {
                    if cb.group == TermSeen.group {
                        let t = cb.concept(named: n.k).map { "c:" + $0 } ?? "p:" + n.k
                        para.addAttribute(.deskTerm, value: termsOnce.insert(t).inserted ? t : t + "*", range: r)
                    }
                    if cb.concept(named: n.k) != nil {
                        para.addAttributes([.deskNote: "\(i):\(j)", .underlineStyle: NSUnderlineStyle.single.rawValue, .underlineColor: NoteLines.concept], range: r)
                    } else if style.conceptOnly {
                        para.addAttribute(.deskNote, value: "\(i):\(j)", range: r)
                    } else {
                        para.addAttributes([.deskNote: "\(i):\(j)", .underlineStyle: NSUnderlineStyle.single.rawValue | NSUnderlineStyle.patternDot.rawValue,
                                            .underlineColor: NoteLines.plain(style.accent)], range: r)
                    }
                    continue
                }
                para.addAttributes([.deskNote: "\(i):\(j)",
                                    .underlineStyle: NSUnderlineStyle.single.rawValue | NSUnderlineStyle.patternDot.rawValue,
                                    .underlineColor: style.accent], range: r)
            }
            // 说话人(规格 §2 F):引出说话的那几个字(第 n 次出现)染主题色。只改颜色,不改字、不加粗,分页不受影响;
            // 点得开的(有汇读或人物卡)另打 .deskSpeaker,轻点由页面按它出汇读 / 人物卡(注释词仍优先)
            let sayRanges = (m?.says ?? []).map { Self.nthRange(s.o, $0.k, $0.n ?? 1) }
            // 几种声音整段淡染(神峰通考,观数第 5 批后半):说话人带 tone 的(旧说、后人补入),从开口到收口(或到下一个整段开口、段末)整段换色;
            // 张楠(人)的那几段不染、只染开口。先染整段的、后染段中引文,里层盖外层;只改颜色,分页不受影响
            if let study, study.hasTones, let says = m?.says, !says.isEmpty {
                for v in StudyPack.voiceSpans(s.o, says: says) {
                    guard let tone = study.speaker(v.who)?.tone else {
                        // 段中套在旧说 / 后人里的张楠(少见):回到正文色
                        if v.inner { var r = v.range; let e = shift(NSMaxRange(r), true); r.location = shift(r.location, false); r.length = e - r.location; r.location += lead
                            para.addAttribute(.foregroundColor, value: style.text, range: NSIntersectionRange(r, NSRange(location: 0, length: para.length))) }
                        continue
                    }
                    var r = v.range
                    let e = shift(NSMaxRange(r), true)
                    r.location = shift(r.location, false)
                    r.length = e - r.location
                    r.location += lead
                    para.addAttribute(.foregroundColor, value: VoiceTone.body(tone), range: NSIntersectionRange(r, NSRange(location: 0, length: para.length)))
                }
            }
            for (si, say) in (m?.says ?? []).enumerated() {
                guard let raw = sayRanges[si] else { continue }
                var r = raw
                let end = shift(NSMaxRange(r), true)
                r.location = shift(r.location, false)
                r.length = end - r.location
                r.location += lead
                let sp = study?.speaker(say.who)
                if let tone = sp?.tone {
                    // 带 tone 的开口:那一种声音的深色(不走引书的跨书互指,也不出汇读)
                    para.addAttribute(.foregroundColor, value: VoiceTone.strong(tone), range: r)
                    continue
                }
                if let sp, sp.isBook {
                    // 引书(规格 §5.1 F 扩展):淡一档的颜色;点了走同一处的跨书互指(没有就只着色)
                    para.addAttribute(.foregroundColor, value: style.citeColor, range: r)
                    let next = sayRanges.compactMap { $0 }.map(\.location).filter { $0 >= NSMaxRange(raw) }.min()
                    let x = study?.citeXref(ch: ch.no, seg: i, text: s.o, sayRange: raw, nextSay: next)
                    para.addAttribute(.deskCite, value: say.who + "|" + (x.map { "f\($0)" } ?? ""), range: r)
                    continue
                }
                para.addAttribute(.foregroundColor, value: style.accent, range: r)
                if let sp, sp.set != nil || sp.card != nil { para.addAttribute(.deskSpeaker, value: say.who, range: r) }
            }
            // 互指:只打属性(线由排版器画),不改字、不改字体,分页不受影响
            for e in xrefEnds where e.loc.seg == i {
                guard var r = Self.xrefRange(s.o, k: e.loc.k, reverse: e.reverse) else { continue }
                let end = shift(NSMaxRange(r), true)
                r.location = shift(r.location, false)
                r.length = end - r.location
                r.location += lead
                let tok = e.tok
                var parts: [(NSRange, String?)] = []
                para.enumerateAttribute(.deskXref, in: r) { v, rr, _ in parts.append((rr, v as? String)) }
                for (rr, v) in parts { para.addAttribute(.deskXref, value: v.map { $0 + "," + tok } ?? tok, range: rr) }
            }
            // 破绽(伪书):只打属性,波浪线由排版器画;没写 k 的标段首一句
            if forgery, let st = study {
                for fi in st.flaws(ch: ch.no, seg: i) {
                    guard var r = Self.xrefRange(s.o, k: st.flaws[fi].at.k, reverse: true) else { continue }
                    let end = shift(NSMaxRange(r), true)
                    r.location = shift(r.location, false)
                    r.length = end - r.location
                    r.location += lead
                    var parts: [(NSRange, String?)] = []
                    para.enumerateAttribute(.deskFlaw, in: r) { v, rr, _ in parts.append((rr, v as? String)) }
                    for (rr, v) in parts { para.addAttribute(.deskFlaw, value: v.map { $0 + ",\(fi)" } ?? "\(fi)", range: rr) }
                }
            }
            // 词的换片处原文是两个全角空格(「愁苦。　　问院落」):断行后它们落在行首、把那一行顶偏,排成近乎零宽(字还在,偏移不变)
            if verse, !breaks.isEmpty {
                let ps = para.string as NSString
                for b in breaks {
                    var j = lead + shift(b, false)
                    while j < ps.length, ps.character(at: j) == 0x3000 { para.addAttribute(.font, value: UIFont.systemFont(ofSize: 1), range: NSRange(location: j, length: 1)); j += 1 }
                }
            }
            // 命例:四柱本身渲染成一枚「四柱签」(规格 desk-mingli-interactive-design §3 第 1 条)——干支各按五行着色,
            // 每个干支下一道干色 / 支色的小块、整枚一圈细框,末字后让出一点地方画「›」(框与小块由 DeskLayoutManager 按 .deskPillar 画);
            // 整枚打 .deskCard,轻点出命例盘。不插字:只改颜色与末字的字距,划线、注释的偏移不动
            // 装卦表(增删卜易):六行之间的半角空格换成同段换行 U+2028(一字换一字,划线、注释偏移不动),表成六行;
            // 支与五行字按五行着色;整张表打 .deskGua + .deskCard,轻点出卦例盘
            if !isTitle, let gi = gualiSegMap[i] {
                let o = s.o as NSString
                for k in 0..<o.length {
                    let u = o.character(at: k)
                    let at = lead + shift(k, false)
                    guard at < para.length else { continue }
                    if u == 0x20, (para.string as NSString).character(at: at) == 0x20 { para.replaceCharacters(in: NSRange(location: at, length: 1), with: "\u{2028}"); continue }
                    let c = o.substring(with: NSRange(location: k, length: 1))
                    // ⚊ ⚋ 在宋体里没有,回退到系统符号字体时只有半个字高:换成放大的 Apple Symbols,与汉字等宽等高
                    if u == 0x268A || u == 0x268B, let f = para.attribute(.font, at: at, effectiveRange: nil) as? UIFont,
                       let sym = UIFont(name: "AppleSymbols", size: f.pointSize * 1.5) {
                        // 两个符号字宽不一,右栏会参差:补字距到一个汉字宽
                        let adv = (c as NSString).size(withAttributes: [.font: sym]).width
                        para.addAttributes([.font: sym, .baselineOffset: -f.pointSize * 0.12, .kern: f.pointSize - adv], range: NSRange(location: at, length: 1))
                        continue
                    }
                    if let w = GanzhiRules.zhiWuxing(c) ?? (GanzhiRules.wuxing.contains(c) ? c : nil), let col = WuxingColor.ui[w] {
                        para.addAttribute(.foregroundColor, value: col, range: NSRange(location: at, length: 1))
                    }
                }
                let a = lead + shift(0, false), b = min(lead + shift(o.length, true), para.length)
                if b > a { para.addAttributes([.deskGua: gi, .deskCard: StudyEntry.guali(gi).raw], range: NSRange(location: a, length: b - a)) }
                // 表整体右缩一点,框的左边才落在栏里(栏外的会被裁掉)
                if let ps0 = para.attribute(.paragraphStyle, at: 0, effectiveRange: nil) as? NSParagraphStyle, let ps = ps0.mutableCopy() as? NSMutableParagraphStyle {
                    ps.firstLineHeadIndent += 12; ps.headIndent += 12
                    para.addAttribute(.paragraphStyle, value: ps, range: NSRange(location: 0, length: para.length))
                }
            }
            // 例句里的卦名:签(框 + 「›」),点了出同一张卦例盘
            if !isTitle, let gis = gualiHeadMap[i] {
                let o = s.o as NSString
                for gi in gis {
                    guard let h = study?.guali[safe: gi]?.head, let k = h.k else { continue }
                    let qr = o.range(of: h.q)
                    guard qr.location != NSNotFound else { continue }
                    let kr = NSRange(location: NSMaxRange(qr) - (k as NSString).length, length: (k as NSString).length)
                    let a = lead + shift(kr.location, false), b = lead + shift(NSMaxRange(kr), true)
                    guard b > a, b <= para.length else { continue }
                    para.addAttributes([.deskGuaName: gi, .deskCard: StudyEntry.guali(gi).raw, .foregroundColor: style.accent], range: NSRange(location: a, length: b - a))
                    let font = para.attribute(.font, at: a, effectiveRange: nil) as? UIFont ?? style.face.ui(style.fontSize)
                    para.addAttribute(.kern, value: font.pointSize * 0.62, range: NSRange(location: b - 1, length: 1))
                }
            }
            let pillarIns: [(off: Int, len: Int)] = []
            if !isTitle, let ends = pillarEnds[i] {
                for e in ends where e.end <= (s.o as NSString).length {
                    let a = lead + shift(e.start, false), b = lead + shift(e.end, true)
                    guard b > a, b <= para.length else { continue }
                    let r = NSRange(location: a, length: b - a)
                    para.addAttributes([.deskPillar: e.idx, .deskCard: StudyEntry.pillar(e.idx).raw], range: r)
                    let sub = para.attributedSubstring(from: r).string as NSString
                    for k in 0..<sub.length {
                        let c = sub.substring(with: NSRange(location: k, length: 1))
                        if let w = GanzhiRules.wuxingOf(c), let col = WuxingColor.ui[w] { para.addAttribute(.foregroundColor, value: col, range: NSRange(location: a + k, length: 1)) }
                    }
                    let font = para.attribute(.font, at: a, effectiveRange: nil) as? UIFont ?? style.face.ui(style.fontSize)
                    let guided = study?.guide(forPillar: e.idx) != nil
                    if guided { para.addAttribute(.deskGuide, value: true, range: r) }
                    para.addAttribute(.kern, value: font.pointSize * (guided ? 0.96 : 0.62), range: NSRange(location: b - 1, length: 1))
                }
            }
            let pillarShift: (Int) -> Int = { off in pillarIns.filter { $0.off <= off }.reduce(0) { $0 + $1.len } }
            // 按步分开显示:从这一段中间起的步,在起点处断开另起一段(换段 + 步名行 + 摊开行插进来,不带正文层,
            // 注释、互指、说话人这些已打好的属性随插入自然分在两截上;划线、偏移由 InsertMap 扣回)。
            // 前几截段后留白同段间,译文仍只跟在最后一截后面
            var stepIns: [(off: Int, len: Int)] = []        // 按步断开时插了多长(后面给图算位置)
            if exSplit {
                // 一段多节:节的断点与按步断开的断点一起处理。各截先按所属的节打好段落样式与细线,再从后往前插换段 + 步名行 + 节头
                let L = (s.o as NSString).length
                let stepBs = stepSplit?.breaks(seg: i).filter { $0.off < L } ?? []
                let cuts = Array(Set(exPieces.dropFirst().map(\.start) + stepBs.map(\.off))).sorted()
                let pos: (Int, Bool) -> Int = { u, end in lead + shift(u, end) + pillarShift(u) }
                let piece: (Int) -> (start: Int, rule: String?, heads: [StudyPack.Section]) = { a in exPieces.last { $0.start <= a } ?? exPieces[0] }
                var styles: [Int: NSParagraphStyle] = [:]       // 每截起点 → 它的段落样式
                let bounds = [0] + cuts
                for (n, a) in bounds.enumerated() {
                    let last = n == bounds.count - 1
                    let pc = piece(a)
                    let ps = (os.mutableCopy() as? NSMutableParagraphStyle) ?? NSMutableParagraphStyle()
                    let ind = pieceIndent(pc.rule)
                    ps.firstLineHeadIndent = ind; ps.headIndent = ind
                    if !last { ps.paragraphSpacing = gap }
                    styles[a] = ps
                    let from = a == 0 ? 0 : pos(a, false)
                    let to = last ? para.length : pos(bounds[n + 1], true)
                    guard to > from else { continue }
                    para.addAttribute(.paragraphStyle, value: ps, range: NSRange(location: from, length: to - from))
                    if let r = pc.rule { para.addAttribute(.deskRule, value: r, range: NSRange(location: from, length: to - from)) }
                }
                for (n, c) in cuts.enumerated().reversed() {
                    let at = pos(c, false)
                    let prev = bounds[n]                         // 断点 c 前面那一截的起点
                    let font = para.attribute(.font, at: max(at - 1, 0), effectiveRange: nil) ?? style.face.ui(style.fontSize)
                    var nl: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: style.text, .paragraphStyle: styles[prev] ?? os, .deskSeg: i]
                    if let r = piece(prev).rule { nl[.deskRule] = r }
                    let chunk = NSMutableAttributedString(string: "\n", attributes: nl)
                    let pc = piece(c)
                    for b in stepBs where b.off == c {
                        let h = NSMutableAttributedString(attributedString: stepHead(b, i, pieceIndent(pc.rule)))
                        if let r = pc.rule { h.addAttribute(.deskRule, value: r, range: NSRange(location: 0, length: h.length)) }
                        chunk.append(h)
                    }
                    if pc.start == c {
                        for sec in pc.heads {
                            guard let h = secHead(sec) else { continue }
                            h.addAttribute(.deskHead, value: sec.key, range: NSRange(location: 0, length: h.length))
                            chunk.append(h)
                        }
                    }
                    para.insert(chunk, at: at)
                }
                rule = exPieces.last?.rule
                indent = pieceIndent(rule)
            } else if let split = stepSplit, !isTitle {
                let bs = split.breaks(seg: i).filter { $0.off < (s.o as NSString).length }
                if let lastB = bs.last {
                    let mid = (os.mutableCopy() as? NSMutableParagraphStyle) ?? NSMutableParagraphStyle()
                    mid.paragraphSpacing = gap
                    para.addAttribute(.paragraphStyle, value: mid, range: NSRange(location: 0, length: lead + shift(lastB.off, false) + pillarShift(lastB.off)))
                    for b in bs.reversed() {
                        let at = lead + shift(b.off, false) + pillarShift(b.off)
                        let font = para.attribute(.font, at: max(at - 1, 0), effectiveRange: nil) ?? style.face.ui(style.fontSize)
                        let chunk = NSMutableAttributedString(string: "\n", attributes: [.font: font, .foregroundColor: style.text, .paragraphStyle: mid, .deskSeg: i])
                        chunk.append(stepHead(b, i, indent))
                        para.insert(chunk, at: at)
                        stepIns.append((b.off, chunk.length))
                    }
                }
            }
            // 原文旁的图:长段里插在它讲的那几句说完的地方(tu.at,出包时算好);插进来的不带正文层,划线、偏移由 InsertMap 扣回。
            // 一段多节的(exSplit)各截段落样式不同,仍排段末
            var tailTu = isTitle ? [] : tuMap[i] ?? []
            if !exSplit, !tailTu.isEmpty {
                let L = (s.o as NSString).length
                let mids = tailTu.filter { ($0.at ?? L) < L && ($0.at ?? 0) > 0 }
                tailTu.removeAll { t in mids.contains { $0.id == t.id } }
                for off in Set(mids.compactMap(\.at)).sorted(by: >) {
                    var at = lead + shift(off, true) + pillarShift(off) + stepIns.filter { $0.off < off }.reduce(0) { $0 + $1.len }
                    guard at > lead, at <= para.length else { tailTu += mids.filter { $0.at == off }; continue }
                    // 正好有一处插进来的断行:图自己另起一段,那个断行就不要了(留着会空出一行)
                    if breaks.contains(off), at < para.length, (para.string as NSString).character(at: at) == 0x2028 { para.deleteCharacters(in: NSRange(location: at, length: 1)) }
                    at = min(at, para.length)
                    let head = (para.string as NSString).paragraphRange(for: NSRange(location: at - 1, length: 0)).location
                    let mid = ((para.attribute(.paragraphStyle, at: at - 1, effectiveRange: nil) as? NSParagraphStyle ?? os).mutableCopy() as? NSMutableParagraphStyle) ?? NSMutableParagraphStyle()
                    mid.paragraphSpacing = gap
                    para.addAttribute(.paragraphStyle, value: mid, range: NSRange(location: head, length: at - head))
                    let font = para.attribute(.font, at: at - 1, effectiveRange: nil) ?? style.face.ui(style.fontSize)
                    let chunk = NSMutableAttributedString(string: "\n", attributes: [.font: font, .foregroundColor: style.text, .paragraphStyle: mid, .deskSeg: i])
                    for t in mids where t.at == off { chunk.append(TuLines.block(t, seg: i, study: study, style: style, spacing: gap)) }
                    para.insert(chunk, at: at)
                }
            }
            // 段尾图(观数第 3 批 §4 第 2 条):这一段本身是一张表 / 一首口诀的,段尾一枚「图」签(小图标 + 「图」),点了出对应的件、亮这一段说的几项。
            // 插在段末换行之前,不进正文层(划线、注释坐标不动);底色由 DeskLayoutManager 按 .deskChip 画
            // 长段(观数第 4 批收第 3 批的粗糙):段尾那一枚常落到下一页、读到表的那一页反而看不见——长段改挂在段首(表本就在开头 80 字内,见 mingli-figs.mjs)
            if !isTitle, let fi = segFigMap[i], let kit = study?.figs[safe: fi].flatMap({ FigKit(rawValue: $0.kit) }) {
                let tagFont = UIFont.systemFont(ofSize: small, weight: .semibold)
                let atStart = Self.segFigAtStart(s.o)
                let ps = para.attribute(.paragraphStyle, at: atStart ? min(lead, max(para.length - 1, 0)) : max(para.length - 1, 0), effectiveRange: nil) ?? os
                let t = NSMutableAttributedString(string: atStart ? "" : "\u{2004}", attributes: [.font: style.face.ui(style.fontSize)])
                let chip = NSMutableAttributedString(string: "\u{2005}\u{2060}", attributes: [.font: tagFont])
                chip.append(glyph(kit.symbol, small * 0.95))
                chip.append(NSAttributedString(string: "\u{2060}\u{2006}\u{2060}图\u{2060}\u{2005}", attributes: [.font: tagFont]))
                chip.addAttributes([.foregroundColor: style.accent, .kern: 0.5, .deskChip: "fig|\(fi)", .deskCard: StudyEntry.fig(fi).raw],
                                   range: NSRange(location: 0, length: chip.length))
                t.append(chip)
                if atStart { t.append(NSAttributedString(string: "\u{2004}", attributes: [.font: style.face.ui(style.fontSize)])) }
                t.addAttributes([.paragraphStyle: ps, .deskSeg: i], range: NSRange(location: 0, length: t.length))
                para.insert(t, at: atStart ? min(lead, para.length) : max(para.length - 1, 0))
            }
            // 几本书对着看(规格 §6.21):这一段在别的书里也有,段尾一枚「对看」签
            if !isTitle, cmpSegs.contains(i) {
                let tagFont = UIFont.systemFont(ofSize: small, weight: .semibold)
                let ps = para.attribute(.paragraphStyle, at: max(para.length - 1, 0), effectiveRange: nil) ?? os
                let t = NSMutableAttributedString(string: "\u{2004}", attributes: [.font: style.face.ui(style.fontSize)])
                let chip = NSMutableAttributedString(string: "\u{2005}\u{2060}对\u{2060}看\u{2060}\u{2005}", attributes: [.font: tagFont])
                chip.addAttributes([.foregroundColor: style.accent, .kern: 0.5, .deskChip: "cmp|\(ch.no):\(i)", .deskCard: StudyEntry.cmp(ch: ch.no, seg: i).raw],
                                   range: NSRange(location: 0, length: chip.length))
                t.append(chip)
                t.addAttributes([.paragraphStyle: ps, .deskSeg: i], range: NSRange(location: 0, length: t.length))
                para.insert(t, at: max(para.length - 1, 0))
            }
            // 起卦演算(梅花易数):书里给了起卦数的那一段,段首一枚「演算」签(同段尾图的签,插在段首、不进正文层)
            if !isTitle, segFigMap[i] == nil, let mi = meihuaSegMap[i] {
                let tagFont = UIFont.systemFont(ofSize: small, weight: .semibold)
                let ps = para.attribute(.paragraphStyle, at: min(lead, max(para.length - 1, 0)), effectiveRange: nil) ?? os
                let t = NSMutableAttributedString()
                let chip = NSMutableAttributedString(string: "\u{2005}\u{2060}", attributes: [.font: tagFont])
                chip.append(glyph("function", small * 0.95))
                chip.append(NSAttributedString(string: "\u{2060}\u{2006}\u{2060}演\u{2060}算\u{2060}\u{2005}", attributes: [.font: tagFont]))
                chip.addAttributes([.foregroundColor: style.accent, .kern: 0.5, .deskChip: "qigua|\(mi)", .deskCard: StudyEntry.qigua(mi).raw],
                                   range: NSRange(location: 0, length: chip.length))
                t.append(chip)
                t.append(NSAttributedString(string: "\u{2004}", attributes: [.font: style.face.ui(style.fontSize)]))
                t.addAttributes([.paragraphStyle: ps, .deskSeg: i], range: NSRange(location: 0, length: t.length))
                para.insert(t, at: min(lead, para.length))
            }
            // 十二宫安星(紫微斗数全书第 57 章):这一段是哪条安星诀,段首一枚「安星」签(同「演算」签,插在段首、不进正文层),
            // 点了出十二宫盘、回放停在这一步
            if !isTitle, let rid = ziweiSegMap[i] {
                let tagFont = UIFont.systemFont(ofSize: small, weight: .semibold)
                let ps = para.attribute(.paragraphStyle, at: min(lead, max(para.length - 1, 0)), effectiveRange: nil) ?? os
                let t = NSMutableAttributedString()
                let chip = NSMutableAttributedString(string: "\u{2005}\u{2060}", attributes: [.font: tagFont])
                chip.append(glyph("square.grid.3x3", small * 0.95))
                chip.append(NSAttributedString(string: "\u{2060}\u{2006}\u{2060}安\u{2060}星\u{2060}\u{2005}", attributes: [.font: tagFont]))
                chip.addAttributes([.foregroundColor: style.accent, .kern: 0.5, .deskChip: "ziwei|\(rid)", .deskCard: StudyEntry.form("ziwei:" + rid).raw],
                                   range: NSRange(location: 0, length: chip.length))
                t.append(chip)
                t.append(NSAttributedString(string: "\u{2004}", attributes: [.font: style.face.ui(style.fontSize)]))
                t.addAttributes([.paragraphStyle: ps, .deskSeg: i], range: NSRange(location: 0, length: t.length))
                para.insert(t, at: min(lead, para.length))
            }
            if let rule, !exSplit { para.addAttribute(.deskRule, value: rule, range: NSRange(location: 0, length: para.length)) }
            block.append(para)
            if let pl = prosLines, let pr = prosody, let cfg = pr.chapter(ch.no) {
                let pb = Self.prosodyBlock(pl, text: s.o, prosody: pr, tones: cfg.tones, style: style, ch: ch.no, seg: i,
                                           center: verse, indent: indent, spacing: open ? style.fontSize * 0.45 : gap)
                if let rule { pb.addAttribute(.deskRule, value: rule, range: NSRange(location: 0, length: pb.length)) }
                block.append(pb)
            }
            if open, let t = s.t {
                var tps = tsy
                if indent > 0, let c = tsy.mutableCopy() as? NSMutableParagraphStyle {
                    c.firstLineHeadIndent += indent; c.headIndent += indent
                    tps = c
                }
                let tb = NSMutableAttributedString(string: t + "\n", attributes: [
                    .font: UIFont.systemFont(ofSize: max(15, style.fontSize * 0.62)), .foregroundColor: style.soft, .paragraphStyle: tps, .deskSeg: i, .deskTrans: CGFloat(12)])   // 与段前留白相当
                if indent > 0 { tb.addAttribute(.deskIndent, value: indent, range: NSRange(location: 0, length: tb.length)) }
                tb.addAttribute(.deskLayer, value: "t", range: NSRange(location: 0, length: (t as NSString).length))
                if let rule { tb.addAttribute(.deskRule, value: rule, range: NSRange(location: 0, length: tb.length)) }
                block.append(tb)
            }
            // 原文旁的图:原文(与译文)之后、下一段之前(长段里已经插过的不再排)
            for t in tailTu { block.append(TuLines.block(t, seg: i, study: study, style: style, spacing: gap)) }
            out.append(block)
        }
        return out
    }
}

// MARK: 格律行(规格 §8.8 W1)

extension ChapterLayout {
    /// 格律行的字号(界面元件:随正文字号走,但小一档,免挤坏窄屏)。
    static func prosodySize(_ style: ReaderStyle) -> CGFloat { max(12, style.fontSize * 0.6) }

    /// 平仄符号的占位:一个全角空白(宽一个字),圆由 DeskLayoutManager 按 .deskTone 画。
    /// advance:每个占位要占多宽(给了就用字距补齐到正文一个字的宽,符号正落在各字之下)。
    private static func toneRun(_ codes: [String], font: UIFont, advance: CGFloat? = nil) -> NSAttributedString {
        let out = NSMutableAttributedString()
        let kern = advance.map { max(0, $0 - font.pointSize) } ?? 0
        for c in codes { out.append(NSAttributedString(string: "\u{3000}", attributes: [.font: font, .deskTone: c, .kern: kern])) }
        return out
    }

    /// 韵部小签:「人 十一真」。两头各留四分之一个字的空(框画到这里),字与字之间不断行。
    private static func rhymeTag(end: String?, part: String?, color: Int, size: CGFloat, style: ReaderStyle) -> NSAttributedString {
        let font = UIFont.systemFont(ofSize: size * 0.9, weight: .medium)
        let words = [end, part].compactMap { $0 }.filter { !$0.isEmpty }
        guard !words.isEmpty else { return NSAttributedString() }
        let fg = RhymeColor.of(color) ?? style.soft
        // 没有韵部(本首里不与别句同部)的只写句末字,淡色、不加框
        guard part != nil else { return NSAttributedString(string: words.joined(), attributes: [.font: font, .foregroundColor: style.faint]) }
        let body = words.joined(separator: "\u{2009}")
        let t = (["\u{2005}"] + body.map(String.init) + ["\u{2005}"]).joined(separator: "\u{2060}")
        return NSAttributedString(string: t, attributes: [.font: font, .foregroundColor: fg, .deskRhyme: color])
    }

    /// 一段韵文下面的格律行。标平仄的章一句一行(符号 + 韵部签);只标韵脚的章各句的签顺次排成一行(窄屏自动折行)。
    /// 整段属这一段(.deskSeg),点了出逐字说明(@prosody:章:段);不进正文层,划线、注释坐标不受影响。
    static func prosodyBlock(_ lines: [StudyProsody.Line], text o: String, prosody pr: StudyProsody, tones: Bool, style: ReaderStyle,
                             ch: Int, seg: Int, center: Bool, indent: CGFloat, spacing: CGFloat) -> NSMutableAttributedString {
        let size = prosodySize(style)
        let symFont = UIFont.systemFont(ofSize: size)
        let chars = StudyProsody.pair(lines, text: o)
        let out = NSMutableAttributedString()
        // 标平仄、居中排的韵文(近体一句一行):符号一字一格、格宽同正文一个字,块左齐到正文那一行的起点——
        // 圆正落在各字之下,句末签接在句末标点的位置之后。正文一行 = 字数 + 一个句末标点,每字宽 = 字号 + 字距 0.6
        let adv = style.fontSize + 0.6
        let n = lines.map(\.tones.count).max() ?? 0
        let underChars = tones && center && n > 0 && style.pageWidth > 0 && CGFloat(n + 1) * adv <= style.pageWidth - indent
        let lead: CGFloat = underChars ? indent + floor((style.pageWidth - indent - CGFloat(n + 1) * adv) / 2) : indent
        let gapFont = UIFont.systemFont(ofSize: size * 0.9)
        for (j, l) in lines.enumerated() {
            let cs = chars?[j]
            let end = cs?.last.map(String.init)
            let part = pr.partName(l.part)
            if tones && !l.tones.isEmpty {
                if j > 0 { out.append(NSAttributedString(string: "\u{2028}", attributes: [.font: symFont])) }
                var codes = l.marks.map(\.code)
                if l.color > 0, let last = codes.indices.last { codes[last] += "|\(l.color)" }
                out.append(toneRun(codes, font: symFont, advance: underChars ? adv : nil))
                let tag = rhymeTag(end: part == nil ? nil : end, part: part, color: l.color, size: size, style: style)
                if tag.length > 0 {
                    out.append(NSAttributedString(string: "\u{2002}", attributes: [.font: gapFont]))
                    out.append(tag)
                }
            } else {
                if j > 0 { out.append(NSAttributedString(string: "\u{2002}\u{2002}", attributes: [.font: gapFont])) }
                out.append(rhymeTag(end: end, part: part, color: l.color, size: size, style: style))
            }
        }
        if !tones { wrapJoined(out, width: style.pageWidth - lead) }       // 只标韵脚的一行签:签不拆两截(见 wrapJoined)
        out.append(NSAttributedString(string: "\n", attributes: [.font: symFont]))
        let ps = NSMutableParagraphStyle()
        ps.alignment = center && !underChars ? .center : .natural
        ps.lineSpacing = size * 0.55
        ps.paragraphSpacing = spacing
        ps.firstLineHeadIndent = lead; ps.headIndent = lead
        let spoken = "格律，" + lines.enumerated().map { j, l in pr.spoken(l, chars: chars?[j]) }.joined(separator: "；")
        out.addAttributes([.paragraphStyle: ps, .deskSeg: seg, .deskProsody: spoken, .deskCard: StudyEntry.prosody(ch: ch, seg: seg).raw],
                          range: NSRange(location: 0, length: out.length))
        return out
    }

    /// 用 U+2060 粘起来的一串(前置条小签、韵部签、「这一章要用到」)在 TextKit 1 里照样会在两个汉字之间折行——
    /// NSLayoutManager 的断行不认 WJ(CoreText 认),「下利」会折成「下」「利」两截。这里按栏宽先量一遍:
    /// 粘在一起的算一块、U+2002/2003/2004 与空格算可断的空,放不下的块前把那段空换成一个 U+2028 换行。量不到栏宽(0)就不动。
    static func wrapJoined(_ p: NSMutableAttributedString, width: CGFloat) {
        let s = p.string as NSString
        guard width > 0, s.length > 1 else { return }
        var tokens: [NSRange] = []
        var start = 0
        for i in 1..<s.length {
            let a = s.character(at: i - 1), b = s.character(at: i)
            if a != 0x2060 && b != 0x2060 { tokens.append(NSRange(location: start, length: i - start)); start = i }
        }
        tokens.append(NSRange(location: start, length: s.length - start))
        let gaps: Set<unichar> = [0x2002, 0x2003, 0x2004, 0x20]
        var x: CGFloat = 0
        var gapRun: NSRange? = nil
        var cuts: [NSRange] = []
        for t in tokens {
            let c = s.character(at: t.location)
            if t.length == 1, c == 0x0A || c == 0x2028 { x = 0; gapRun = nil; continue }
            let w = p.attributedSubstring(from: t).size().width
            if t.length == 1, gaps.contains(c) {
                gapRun = gapRun.map { NSRange(location: $0.location, length: $0.length + 1) } ?? t
                x += w
                continue
            }
            if let g = gapRun, x > 0, x + w > width - 1 { cuts.append(g); x = w } else { x += w }
            gapRun = nil
        }
        for g in cuts.reversed() { p.replaceCharacters(in: g, with: "\u{2028}") }
    }

    /// 章题拆成「正题」与题末括注(作者):「念奴娇·赤壁怀古（苏轼）」→ ("念奴娇·赤壁怀古", "苏轼");半角「乾荷叶 (刘秉忠)」同。
    /// 括注里还有括号、或正题为空的,不拆。
    static func titleSplit(_ t: String) -> (String, String?) {
        guard let m = t.wholeMatch(of: /(.+?)\s*[（(]([^（）()]{1,12})[）)]/) else { return (t, nil) }
        let head = String(m.1).trimmingCharacters(in: .whitespaces)
        return head.isEmpty ? (t, nil) : (head, String(m.2))
    }

    /// 章首的格律凡例:「格律 · 平水韵　○ 平　● 仄　◐ 两读　◌ 未收」+「同色为同部 · 依韵书所记,不判合律与否」。不属于任何段。
    static func prosodyLegend(_ cfg: StudyProsody.Chapter, style: ReaderStyle, center: Bool) -> NSAttributedString {
        let size = prosodySize(style)
        let font = UIFont.systemFont(ofSize: size * 0.9, weight: .medium)
        let symFont = UIFont.systemFont(ofSize: size * 0.9)
        let head: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: size * 0.9, weight: .semibold), .foregroundColor: style.accent, .kern: 1.5]
        let plain: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: style.soft]
        let out = NSMutableAttributedString(string: "格律 · " + StudyProsody.schemeName(cfg.scheme), attributes: head)
        if cfg.tones {
            for (c, w) in [("p", "平"), ("z", "仄"), ("d", "两读"), (".", "未收")] {
                out.append(NSAttributedString(string: "\u{2003}", attributes: plain))
                out.append(toneRun([c], font: symFont))
                out.append(NSAttributedString(string: "\u{2009}" + w, attributes: plain))
            }
        }
        out.append(NSAttributedString(string: "\u{2028}", attributes: plain))
        let tail = (cfg.tones ? "入声字亦画实心 · " : "") + "句末同色为同部 · 依韵书所记\u{FF0C}不判合律与否"
        out.append(NSAttributedString(string: tail + "\n", attributes: [.font: UIFont.systemFont(ofSize: size * 0.82), .foregroundColor: style.faint]))
        let ps = NSMutableParagraphStyle()
        ps.alignment = center ? .center : .natural
        ps.lineSpacing = size * 0.35
        ps.paragraphSpacing = style.fontSize * 1.0
        let spoken = "格律，依" + StudyProsody.schemeName(cfg.scheme) + (cfg.tones ? "标平仄：空心圈平，实心圈仄，入声字也是实心，半实两读，虚线圈韵书未收。" : "只标韵脚。")
            + "句末同色为同部。依韵书所记，不判合律与否。"
        out.addAttributes([.paragraphStyle: ps, .deskSeg: -1, .deskProsody: spoken], range: NSRange(location: 0, length: out.length))
        return out
    }
}

extension ChapterLayout {
    /// 段尾图挂在段首还是段尾:长段(一页未必排得下)挂段首,跟着段走;短段照旧挂段尾。
    nonisolated static func segFigAtStart(_ o: String) -> Bool {
        #if DEBUG
        // 调试:DESK_SEGFIG_TAIL=1 照第 3 批的旧样子一律挂段尾(截修前对比图用)
        if ProcessInfo.processInfo.environment["DESK_SEGFIG_TAIL"] == "1" { return false }
        #endif
        return o.count > segFigLong
    }
    nonisolated static let segFigLong = 120
}

enum Numerals {
    private static let d = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"]
    /// 1…999 的中文数字(章号用)。
    static func chinese(_ n: Int) -> String {
        guard n > 0, n < 1000 else { return String(n) }
        var s = ""
        let h = n / 100, t = (n / 10) % 10, o = n % 10
        if h > 0 { s += d[h] + "百" }
        if t > 0 { s += (t == 1 && h == 0 ? "" : d[t]) + "十" } else if h > 0 && o > 0 { s += "零" }
        if o > 0 { s += d[o] }
        return s
    }
}

extension UIImage {
    /// 裁成指定大小(居中铺满)并切圆角。
    func rounded(to size: CGSize, radius: CGFloat) -> UIImage {
        UIGraphicsImageRenderer(size: size).image { _ in
            UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: radius).addClip()
            let scale = max(size.width / self.size.width, size.height / self.size.height)
            let w = self.size.width * scale, h = self.size.height * scale
            draw(in: CGRect(x: (size.width - w) / 2, y: (size.height - h) / 2, width: w, height: h))
        }
    }
}

/// 卦画:六爻自下而上(binary 下标 0 是初爻),阳爻一横、阴爻断开。
enum Hexagram {
    static func image(binary: String, side: CGFloat, color: UIColor) -> UIImage {
        image(binary: binary, size: CGSize(width: side, height: side), color: color)
    }

    /// 任意爻数(六画卦、三画卦、单独一爻)、任意宽高:n 横 n-1 空等分高度。白话图解的卦画也用它(画成模板图,由界面上色)。
    static func image(binary: String, size: CGSize, color: UIColor) -> UIImage {
        let bits = Array(binary)
        let n = max(bits.count, 1)
        return UIGraphicsImageRenderer(size: size).image { _ in
            color.setFill()
            let h = size.height / CGFloat(n * 2 - 1)
            let side = size.width
            for (i, b) in bits.enumerated() {
                let y = size.height - h * CGFloat(i * 2 + 1)
                if b == "1" {
                    UIBezierPath(roundedRect: CGRect(x: 0, y: y, width: side, height: h), cornerRadius: h * 0.25).fill()
                } else {
                    let w = side * 0.42
                    UIBezierPath(roundedRect: CGRect(x: 0, y: y, width: w, height: h), cornerRadius: h * 0.25).fill()
                    UIBezierPath(roundedRect: CGRect(x: side - w, y: y, width: w, height: h), cornerRadius: h * 0.25).fill()
                }
            }
        }
    }
}

extension UIFont {
    /// 同字号的圆体(数字用)
    var rounded: UIFont {
        guard let d = fontDescriptor.withDesign(.rounded) else { return self }
        return UIFont(descriptor: d, size: pointSize)
    }
}


/// 一栏正文的显示文本框:自己一份 storage / 排版器 / 容器(见 ChapterLayout.makeColumnView)。
/// storage 装的是本栏的字扩到整段;offset 是它第一个字在整章 storage 里的下标——点按、选字拿到的本地下标加上它,
/// 就是整章坐标(段号、划线偏移照旧)。visible 是本栏真正显示的那几个字(本地下标)。
/// dy:与整章分页结果对齐的纵向偏移;文本框放在 ColumnClipView 里,frame.y = dy,上下文排在裁切框外。
final class ColumnTextView: TightTextView {
    let offset: Int
    let visible: NSRange
    var dy: CGFloat = 0
    let layoutManagerD: DeskLayoutManager
    /// 整段排完的高度(文本框按它定高)。
    private(set) var fullHeight: CGFloat = 0

    init(text: NSAttributedString, offset: Int, visible: NSRange, source: NSTextStorage, width: CGFloat, tint: UIColor) {
        self.offset = offset
        self.visible = visible
        let st = NSTextStorage(attributedString: text)
        let lm = DeskLayoutManager()
        lm.tint = tint
        lm.source = source
        lm.sourceOffset = offset
        lm.drawLimit = visible
        st.addLayoutManager(lm)
        let big: CGFloat = 1_000_000
        let c = NSTextContainer(size: CGSize(width: width, height: big))
        c.lineFragmentPadding = 0
        lm.addTextContainer(c)
        layoutManagerD = lm
        lm.ensureLayout(for: c)
        let h = ceil(lm.usedRect(for: c).height) + 40
        super.init(frame: CGRect(x: 0, y: 0, width: width, height: h), textContainer: c)
        isEditable = false
        isScrollEnabled = false
        isSelectable = true
        backgroundColor = .clear
        textContainerInset = .zero
        contentInsetAdjustmentBehavior = .never
        tintColor = tint
        // 注释词的样子:字色不变,只在下面加一道主题色的点线
        linkTextAttributes = [.foregroundColor: UIColor.inkText,
                              .underlineStyle: NSUnderlineStyle.single.rawValue | NSUnderlineStyle.patternDot.rawValue,
                              .underlineColor: tint]
        c.size = CGSize(width: width, height: big)      // 文本框会把自己的大小写回容器;容器保持够高,整段都排得下
        fullHeight = h
    }
    required init?(coder: NSCoder) { fatalError() }

    /// 选区只留在本栏看得见的字里(拖柄拖出裁切框,不让选到上下文里去)。
    func clampSelection() {
        let r = selectedRange
        guard r.length > 0 else { return }
        let c = NSIntersectionRange(r, visible)
        if c != r { selectedRange = c.length > 0 ? c : NSRange(location: visible.location, length: 0) }
    }

    /// 整章 storage 的划线属性抄到本栏。
    func copyHighlights(from src: NSTextStorage, styles: [String: (color: Int, note: Bool)]) {
        let all = NSRange(location: 0, length: textStorage.length)
        textStorage.beginEditing()
        textStorage.removeAttribute(.deskHL, range: all)
        let r = NSIntersectionRange(NSRange(location: offset, length: textStorage.length), NSRange(location: 0, length: src.length))
        src.enumerateAttribute(.deskHL, in: r) { v, rr, _ in
            guard let id = v else { return }
            textStorage.addAttribute(.deskHL, value: id, range: NSRange(location: rr.location - offset, length: rr.length))
        }
        textStorage.endEditing()
        layoutManagerD.hlStyle = styles
        layoutManagerD.invalidateDisplay(forCharacterRange: all)
    }
}

/// 一栏的裁切框:栏那么大,把扩出来的上下文(上一栏 / 下一栏的字)挡在外面,也不让点按落到它们上。
final class ColumnClipView: UIView {
    /// 上下各多露一点:选字的拖柄圆头在首行之上,贴边裁会被切掉半个。上下文的字是透明的,露出来也看不见。
    static let margin: CGFloat = 12
    let text: ColumnTextView
    init(_ t: ColumnTextView) {
        text = t
        super.init(frame: .zero)
        clipsToBounds = true
        backgroundColor = .clear
        addSubview(t)
    }
    required init?(coder: NSCoder) { fatalError() }
    override func layoutSubviews() {
        super.layoutSubviews()
        text.frame = CGRect(x: 0, y: text.dy + Self.margin, width: bounds.width, height: text.fullHeight)
    }
}

#if DEBUG
/// DESK_DUMP=1,2,3:把这几章 typeset 的结果(纯文本 + 每个属性段的要点)写到 /tmp/desk-dump-<章号>.txt。
/// 改排版逻辑前后各存一份逐份 diff,保证某本书的排版结果没被顺手改掉。收起 / 全展开译文两种各排一遍。
enum TypesetDump {
    @MainActor static func run(chapters: [Chapter], unit: String, style: ReaderStyle) {
        guard let want = ProcessInfo.processInfo.environment["DESK_DUMP"] else { return }
        let nos = Set(want.split(separator: ",").compactMap { Int($0.trimmingCharacters(in: .whitespaces)) })
        for c in chapters where nos.contains(c.no) {
            var out = ""
            for open in [false, true] {
                var st = style
                st.showTranslation = open
                st.revealed = []
                out += "=== 第 \(c.no) 章 · 译文\(open ? "全展开" : "收起") ===\n"
                out += dump(ChapterLayout.typeset(c, unit: unit, style: st), style: st)
            }
            // DESK_DUMP_HL=1:另排一遍带划线的(每段原文每隔 37 字划 30 字,跨过按步断开处的也有),逐条写出划线盖住的字与
            // 「选区 → 划线片段」换算回来的坐标——只写段内坐标、不写 storage 下标,按步分开前后可逐字比
            if ProcessInfo.processInfo.environment["DESK_DUMP_HL"] == "1" { out += hlDump(c, unit: unit, style: style) }
            try? out.write(toFile: "/tmp/desk-dump-\(c.no).txt", atomically: true, encoding: .utf8)
            NSLog("DESKDUMP ch=%d → /tmp/desk-dump-%d.txt", c.no, c.no)
        }
    }

    @MainActor private static func hlDump(_ c: Chapter, unit: String, style: ReaderStyle) -> String {
        var st = style; st.showTranslation = false; st.revealed = []
        var hs: [Highlight] = []
        for (i, sg) in c.segs.enumerated() {
            let n = sg.o.count
            var a = 0, k = 0
            while a < n {
                let b = min(a + 30, n)
                if let t = sg.o.chars(a, b) {
                    hs.append(Highlight(id: "h\(i)-\(k)", book: style.bookID, corpus: "", slug: "", ch: c.no, no: c.no, layer: "o", seg: i, start: a, end: b,
                                        text: t, color: k % 4, note: k % 3 == 0 ? "批注" : nil, at: Date(timeIntervalSince1970: Double(i * 10000 + k))))
                }
                a += 37; k += 1
            }
        }
        let l = ChapterLayout(chapter: c, unit: unit, pageSize: CGSize(width: 390, height: 700), style: st, highlights: hs)
        let ns = l.storage.string as NSString
        var covered: [String: String] = [:]
        var stray = 0
        l.storage.enumerateAttribute(.deskHL, in: NSRange(location: 0, length: l.storage.length)) { v, r, _ in
            guard let id = v as? String else { return }
            covered[id, default: ""] += ns.substring(with: r)
            l.storage.enumerateAttribute(.deskLayer, in: r) { lv, _, _ in if lv == nil { stray += 1 } }
        }
        var out = "=== 划线 \(hs.count) 条 · 盖到正文层以外的截数 \(stray) ===\n"
        var bad = 0
        for h in hs {
            let pieces = l.range(of: h).map { l.pieces(in: $0) } ?? []
            let back = pieces.map { "\($0.seg)/\($0.layer)/\($0.start)-\($0.end)" }.joined(separator: ",")
            let ok = pieces.count == 1 && pieces[0].seg == h.seg && pieces[0].start == h.start && pieces[0].end == h.end && pieces[0].text == h.text && covered[h.id] == h.text
            if !ok { bad += 1 }
            out += "\(h.id) \(h.seg)/\(h.start)-\(h.end) 盖住「\(covered[h.id] ?? "")」 换算回 \(back) \(ok ? "ok" : "BAD")\n"
        }
        return out + "=== 换算不一致 \(bad) ===\n"
    }

    private static func color(_ v: Any?, _ st: ReaderStyle) -> String {
        guard let c = v as? UIColor else { return "-" }
        let light = UITraitCollection(userInterfaceStyle: .light)
        let hex: (UIColor) -> String = { u in
            var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
            u.resolvedColor(with: light).getRed(&r, green: &g, blue: &b, alpha: &a)
            return String(format: "%02X%02X%02X/%.2f", Int(r * 255), Int(g * 255), Int(b * 255), a)
        }
        let h = hex(c)
        for (name, k) in [("accent", st.accent), ("text", st.text), ("soft", st.soft), ("faint", st.faint), ("clear", UIColor.clear)] where hex(k) == h { return name }
        return h
    }

    private static func dump(_ s: NSAttributedString, style st: ReaderStyle) -> String {
        var out = "--- text ---\n" + s.string.replacingOccurrences(of: "\u{2028}", with: "⏎").replacingOccurrences(of: "\u{FFFC}", with: "▣") + "\n--- runs ---\n"
        s.enumerateAttributes(in: NSRange(location: 0, length: s.length)) { a, r, _ in
            let t = (s.string as NSString).substring(with: r).replacingOccurrences(of: "\n", with: "↵").replacingOccurrences(of: "\u{2028}", with: "⏎").replacingOccurrences(of: "\u{FFFC}", with: "▣")
            var f: [String] = ["@\(r.location)+\(r.length)"]
            if let font = a[.font] as? UIFont {
                f.append(String(format: "size=%.2f", font.pointSize))
                f.append(font.fontDescriptor.symbolicTraits.contains(.traitBold) || font.fontName.lowercased().contains("bold") || font.fontName.contains("Semibold") ? "bold" : "reg")
            }
            f.append("color=" + color(a[.foregroundColor], st))
            if let p = a[.paragraphStyle] as? NSParagraphStyle {
                f.append(String(format: "ind=%.1f/%.1f tail=%.1f sp=%.1f before=%.1f ls=%.1f al=%d", p.firstLineHeadIndent, p.headIndent, p.tailIndent, p.paragraphSpacing, p.paragraphSpacingBefore, p.lineSpacing, p.alignment.rawValue))
            }
            if let k = a[.kern] as? CGFloat { f.append(String(format: "kern=%.1f", k)) }
            if let b = a[.baselineOffset] as? CGFloat { f.append(String(format: "base=%.1f", b)) }
            if let v = a[.deskSeg] { f.append("seg=\(v)") }
            if let v = a[.deskCard] { f.append("card=\(v)") }
            if let v = a[.deskLayer] { f.append("layer=\(v)") }
            if let v = a[.deskIndent] as? CGFloat { f.append(String(format: "indent=%.1f", v)) }
            if let v = a[.deskTrans] as? CGFloat { f.append(String(format: "trans=%.1f", v)) }
            if let v = a[.deskNote] { f.append("note=\(v)") }
            if let v = a[.deskRule] { f.append("rule=\(v)") }
            if let v = a[.deskXref] { f.append("xref=\(v)") }
            if let v = a[.deskSpeaker] { f.append("speaker=\(v)") }
            if let v = a[.deskCite] { f.append("cite=\(v)") }
            if let v = a[.deskStep] { f.append("step=\(v)") }
            if let v = a[.deskFlaw] { f.append("flaw=\(v)") }
            if let v = a[.deskHead] { f.append("head=\(v)") }
            if a[.attachment] != nil { f.append("attach") }
            out += f.joined(separator: " ") + " 「\(t.prefix(24))」\n"
        }
        return out
    }
}

#if DEBUG
/// 调试(DESK_LAYPROF=1):排版各阶段耗时累计,分页排完打一行 DESKLAYPROF。
enum LayoutProf {
    nonisolated(unsafe) static var on = ProcessInfo.processInfo.environment["DESK_LAYPROF"] == "1"
    nonisolated(unsafe) static var acc: [String: Double] = [:]
    static func add(_ k: String, _ v: Double) { if on { acc[k, default: 0] += v } }
    static func dump(_ head: String) {
        guard on else { return }
        let s = acc.sorted { $0.key < $1.key }.map { $0.key == "pops" ? "pops=\(Int($0.value))" : String(format: "%@=%.0fms", $0.key, $0.value * 1000) }.joined(separator: " ")
        NSLog("DESKLAYPROF %@ %@", head, s)
        acc = [:]
    }
}
#endif

/// DESK_VERIFY=1 时累计核对结果,日志里一行汇总。
enum DeskVerify {
    static var ok = 0, bad = 0
    static func record(ok good: Bool) {
        if good { ok += 1 } else { bad += 1 }
        if (ok + bad) % 20 == 0 { NSLog("DESKVERIFY total ok=%d bad=%d", ok, bad) }
    }
}
#endif
