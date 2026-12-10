import SwiftUI
import UIKit

/// 三派镜头(规格 docs/desk-mingli-interactive-design.md §3 第 6 条;站内 LensCards / lenses.js 的书桌版):同一盘,三本书从三个地方下手。
/// 格局(《子平真诠》,MingliGeju 现算到格名为止)· 旺衰(《滴天髓》,五行计数 + 日主在月令的旺相休囚、有无同类之根)·
/// 调候(《穷通宝鉴》,查组包 tiaohou 这一格原书所取)。每格一句「看哪里」+ 去讲它的那一章;**只写入手处,不出判断,三家不裁断。**
struct PillarLens: View {
    let chart: GanzhiRules.Chart
    let accent: Color
    /// 组包里的调候矩阵(没有就只出前两格)。
    var tiaohou: BasePack.Tiaohou?
    /// 正读的书(落点是这本书的不带 book)。
    let current: String
    var jump: (StudyPack.Loc) -> Void

    private func loc(_ book: String, ch: Int, seg: Int? = nil, k: String? = nil) -> StudyPack.Loc {
        StudyPack.Loc(ch: ch, seg: seg, k: k, book: book == current ? nil : book)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("三派镜头").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                Text("同一盘\u{FF0C}三本书从三个地方下手").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .top, spacing: 10) { cards }.frame(minWidth: 620)
                VStack(alignment: .leading, spacing: 10) { cards }
            }
            Text(PillarLensText.foot).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
        }
    }

    @ViewBuilder private var cards: some View {
        let g = PillarLensText.geju(chart)
        card(tag: "格局 · 《子平真诠》", main: g.main, look: g.look, body: g.body,
             links: g.ch.map { [("读《" + g.title + "》", loc("zhenquan", ch: $0))] } ?? [])
        let w = PillarLensText.wangshuai(chart)
        card(tag: "旺衰 · 《滴天髓》", main: w.main, look: w.look, body: w.body,
             links: [("读《衰旺》", loc("ditiansui", ch: 17)), ("读《月令》", loc("ditiansui", ch: 15))])
        if let t = PillarLensText.tiaohou(chart, tiaohou) {
            card(tag: "调候 · 《穷通宝鉴》", main: t.main, look: t.look, body: t.body, badge: t.unsure ? "两说" : nil,
                 links: t.at.map { [("读原文这一节", loc($0.book ?? "qiongtong", ch: $0.ch, seg: $0.seg, k: $0.k))] } ?? [])
        }
    }

    private func card(tag: String, main: String, look: String, body: [String], badge: String? = nil, links: [(String, StudyPack.Loc)]) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: 6) {
                Text(tag).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(Ink.soft)
                if let badge {
                    Text(badge).font(Fonts.sys(10.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent)
                        .padding(.horizontal, 5).padding(.vertical, 1).overlay(Capsule().stroke(accent.opacity(0.6), lineWidth: 0.7))
                }
            }
            Text(main).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            Text(BHAttr.text("**看哪里**" + FW.colon + look, accent: accent, boldColor: accent)).font(Fonts.sys(14, grow: Fonts.growGrid)).lineSpacing(3.5)
                .foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            ForEach(Array(body.enumerated()), id: \.offset) { _, l in
                Text(BHAttr.text(l, accent: accent, boldColor: Ink.text)).font(Fonts.sys(13, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            ForEach(Array(links.enumerated()), id: \.offset) { _, l in
                Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); jump(l.1) } label: {
                    HStack(spacing: 3) {
                        Text(l.0).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid))
                        Image(systemName: "chevron.right").font(Fonts.sys(9.5, weight: .bold, grow: Fonts.growGrid)).accessibilityHidden(true)
                    }
                    .foregroundStyle(accent).frame(minHeight: 36).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
        .accessibilityElement(children: .contain)
    }
}

/// 三派镜头的字(单测扫断语字样)。
enum PillarLensText {
    typealias G = GanzhiRules
    static let foot = "三家入手处不同\u{FF0C}结论不一定一样——这里只摆各家从哪里看起\u{FF0C}不替它们裁断\u{FF1B}只排结构\u{FF0C}不作断语。"

    struct Out { var main: String; var look: String; var body: [String]; var ch: Int? = nil; var title: String = ""; var unsure = false; var at: StudyPack.Loc? = nil }

    /// 格局:月令藏干 → 谁透 → 以谁论 → 格名(MingliGeju,到格名为止)。透干 = 月令藏干出在年、月、时干上的(同站内 gejuLens)。
    static func geju(_ c: G.Chart) -> Out {
        let mz = c.pillars[1].zhi.char
        let others = [0, 1, 3].map { c.pillars[$0].gan.char }
        let tou = (G.cangGan(mz) ?? []).filter { others.contains($0) }
        guard let r = MingliGeju.determine(dayGan: c.dayGan, monthZhi: mz, tou: tou) else {
            return Out(main: "—", look: "月令", body: [])
        }
        let cang = r.cang.map { $0.gan + "\u{FF08}" + $0.shishen + "\u{FF09}" }.joined(separator: FW.dun)
        let touLine = tou.isEmpty ? "都没有透到年、月、时干上" : "其中" + tou.joined(separator: FW.dun) + "透干"
        var body = ["月令" + mz + "藏" + cang + FW.semi + touLine + " → " + MingliGeju.reasonText(r.reason) + "\u{FF0C}以" + r.main.gan + "\u{FF08}" + r.main.shishen + "\u{FF09}论。"]
        if let q = MingliGeju.shunNiQuote[r.ge.name] { body.append("原书《论用神》" + FW.colon + "「" + q + "」\u{FF08}" + (r.ge.use == "顺" ? "顺用" : "逆用") + "\u{FF09}。") }
        body.append("到格名为止\u{FF1B}成败、救应、高低要看整盘\u{FF0C}原书另有专章。")
        let title = zhenquanTitle(r.ge.ch)
        return Out(main: r.ge.name.replacingOccurrences(of: "(", with: "\u{FF08}").replacingOccurrences(of: ")", with: "\u{FF09}"),
                   look: "先看月令" + mz + "里藏着什么、哪一个透出到天干。", body: body, ch: r.ge.ch, title: title)
    }

    /// 《子平真诠》讲各格的章(书桌章号同站内)。
    static func zhenquanTitle(_ ch: Int) -> String {
        [32: "论正官", 34: "论财", 36: "论印绶", 38: "论食神", 40: "论偏官", 42: "论伤官", 44: "论阳刃", 46: "论建禄月劫"][ch] ?? "子平真诠"
    }

    /// 旺衰:日主在月令的旺相休囚死(两说并陈)、生扶与克泄耗各几字、日主在地支里的同类之根。只数、不断强弱。
    static func wangshuai(_ c: G.Chart) -> Out {
        let mz = c.pillars[1].zhi.char, dw = c.dayWuxing
        let a = G.wangxiang(dw, monthZhi: mz, rule: .siji) ?? "", b = G.wangxiang(dw, monthZhi: mz, rule: .liuyue) ?? ""
        let state = a == b ? "「" + a + "」" : "「" + a + "」\u{FF08}土旺四季\u{FF09}或「" + b + "」\u{FF08}六月土旺\u{FF09}"
        // 生扶(同我、生我)与克泄耗(我生、我克、克我):天干三(不数日主)+ 地支四,按本身五行
        var help = 0, other = 0
        let chars = [0, 1, 3].map { c.pillars[$0].gan.wuxing } + c.pillars.map(\.zhi.wuxing)
        for w in chars { if let r = G.relation(dw, w), r == .同 || r == .被生 { help += 1 } else { other += 1 } }
        let roots: [String] = c.pillars.enumerated().compactMap { i, p in
            guard let k = p.cangGan.firstIndex(where: { $0.wuxing == dw }) else { return nil }
            return p.zhi.char + "\u{FF08}" + G.pillarNames[i] + "支\u{FF0C}" + G.cangGanRoles[k] + p.cangGan[k].char + "\u{FF09}"
        }
        var body = ["日主" + c.dayGan + "属" + dw + FW.comma + "生在" + mz + "月为" + state + "。",
                    "其余七字里\u{FF0C}与日主同类、生日主的 \(help) 个\u{FF1B}日主所生、所克、克日主的 \(other) 个\u{FF08}天干三、地支四\u{FF0C}按本身五行数\u{FF09}。"]
        body.append(roots.isEmpty ? "地支藏干里没有与日主同五行的\u{FF08}无同类之根\u{FF09}。" : "同类之根" + FW.colon + roots.joined(separator: FW.dun) + "。")
        return Out(main: dw + "日主 · 月令" + mz, look: "先掂日主在月令得不得时、地支里有没有根\u{FF0C}再看生扶与克泄的字各有多少。", body: body)
    }

    /// 调候:组包 tiaohou 里「日干 × 月支」那一格原书所取(依原文先后),带原文与两说的交代。
    static func tiaohou(_ c: G.Chart, _ t: BasePack.Tiaohou?) -> Out? {
        guard let t, let cell = t.cell(gan: c.dayGan, zhi: c.pillars[1].zhi.char) else { return nil }
        var body = ["原书此格" + FW.colon + "「" + cell.quote + "」。"]
        if let g = cell.gist { body.append(g + "。") }
        if let u = cell.unsure { body.append("**两说**" + FW.colon + u + "。") }
        if let s = cell.shared { body.append("原书「" + s + "」合论。") }
        return Out(main: c.dayGan + "日生" + cell.month + FW.colon + cell.yong.joined(separator: FW.dun),
                   look: "先问这一月是寒是暖、是燥是湿\u{FF0C}再看原书这一格取哪几干。", body: body, unsure: cell.unsure != nil, at: cell.at)
    }
}
