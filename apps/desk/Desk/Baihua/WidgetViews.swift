import SwiftUI
import UIKit

// 白话里的交互件(规格 docs/desk-baihua-spec.md §1.2):观数九本白话的四柱图、五行生克图、十神盘、十二支盘、六十甲子盘、
// 起柱演示、节气时间表、可点矩阵、取格流程。参数与站内同一套(打包时过站内 schema.js 的闸),排法、点法照书桌现有的件:
// 点一格出说明(不靠悬停、不靠长按)、选中的底色加深描边、五行五色、图形对读屏隐藏而由一行字承担。
// **件只排结构、不出判断**:我方的字只陈述规则怎么推,不出吉凶、强弱、格局高低。
// 十神盘、五行生克环直接用概念卡小表的视图(Reader/MingliWidgets.swift);其余七种在这里与 WidgetViews2.swift。

/// 调试:DESK_WG_DEMO=1 各件打开就预选一处(截图看说明面板用)。
enum BHWidgetDebug {
    #if DEBUG
    static let demo = ProcessInfo.processInfo.environment["DESK_WG_DEMO"] == "1"
    #else
    static let demo = false
    #endif
}

/// 一个交互件块:卡片(小题 + 件 + 一行规则性的脚注)+ 卡下的图注(同图解块的图注)。
/// 白话交互件里「讲这一格的是本书第三十二章《论正官》」「原文见本书第…章」:点了去那一章的原文(白话深读页给;没给就是纯文字)。
/// 参数:书 id(nil = 白话所属的这本书)、章号(书内序号)。
private struct BHOpenOriginalKey: EnvironmentKey { static let defaultValue: ((String?, Int) -> Void)? = nil }
extension EnvironmentValues {
    var bhOpenOriginal: ((String?, Int) -> Void)? {
        get { self[BHOpenOriginalKey.self] }
        set { self[BHOpenOriginalKey.self] = newValue }
    }
}

/// 交互件里指向原文某一章的那一行:有去处就是带 › 的链接,没有就是一行小字。
struct BHOriginLine: View {
    let text: String
    var book: String? = nil
    let ch: Int?
    let accent: Color
    @Environment(\.bhOpenOriginal) private var open
    var body: some View {
        if let open, let ch {
            Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); open(book, ch) } label: {
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(text).font(Fonts.sys(12.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(accent)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent)
                        .accessibilityHidden(true)
                }
                .frame(minHeight: 32, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("去读这一章的原文")
        } else {
            Text(text).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        }
    }
}

struct BHWidgetBlock: View {
    let w: BHWidget
    let accent: Color
    let accent2: Color
    let width: CGFloat

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 12) {
                Text(Self.title(w.kind)).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1.5).foregroundStyle(accent)
                    .accessibilityAddTraits(.isHeader)
                content
                Text(foot).font(Fonts.sys(12, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.faint)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, 14).padding(.top, 12).padding(.bottom, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
            if !w.cap.isEmpty {
                Text(w.cap).font(Fonts.sys(13, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.faint)
                    .padding(.horizontal, 6)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .modifier(FigAppear())
    }

    @ViewBuilder private var content: some View {
        switch w.kind {
        case .sizhu: SizhuBoard(w: w, accent: accent)
        case .wuxing: wuxing
        case .shishen: shishen
        case .dizhi: DizhiBoard(w: w, accent: accent, accent2: accent2)
        case .jiazi: JiaziBoard(w: w, accent: accent)
        case .qizhu: QizhuBoard(w: w, accent: accent)
        case .jieqi: JieqiBoard(w: w, accent: accent)
        case .matrix: MatrixBoard(w: w, accent: accent)
        case .geju: GejuBoard(w: w, accent: accent)
        }
    }

    private var wuxing: some View {
        let mode: ShengkeRing.Mode = w.str("mode") == "sheng" ? .sheng : w.str("mode") == "ke" ? .ke : .both
        var labels: [String: String] = [:]
        if case .object(let o)? = w.p["labels"] { for (k, v) in o { if let s = v.string { labels[k] = s } } }
        let center = w.str("center").flatMap { GanzhiRules.wuxing.contains($0) ? $0 : nil }
        return ShengkeRing(seed: WidgetSeed(pick: center), accent: accent, mode: mode, labels: labels, highlight: Set(w.strs("highlight")))
    }

    private var shishen: some View {
        let day = w.str("dayGan").flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲"
        let other: String? = BHWidgetDebug.demo ? GanzhiRules.gan.first { $0 != day } : nil
        return ShishenTable(seed: WidgetSeed(pick: day, other: other), accent: accent)
    }

    static func title(_ k: BHWidget.Kind) -> String {
        switch k {
        case .sizhu: return "四柱图"
        case .wuxing: return "五行生克图"
        case .shishen: return "十神盘"
        case .dizhi: return "十二支盘"
        case .jiazi: return "六十甲子盘"
        case .qizhu: return "起柱演示"
        case .jieqi: return "节气时间表"
        case .matrix: return "表"
        case .geju: return "取格流程"
        }
    }

    /// 卡底一行(站内各件的脚注,只陈述规则)。
    private var foot: String {
        switch w.kind {
        case .sizhu: return "只示结构\u{FF0C}不作断语。"
        case .wuxing: return "相生是相邻\u{FF0C}相克是隔一——五个字排成一圈\u{FF0C}两种关系就都在图上了。"
        case .shishen: return "十神不是某个字自带的属性——换一个日主\u{FF0C}十个名字全部重排。"
        case .dizhi: return "冲是正对面\u{FF0C}三合是等边三角\u{FF0C}六合是一组平行线——关系全写在位置里。"
        case .jiazi: return "十与十二各走一格\u{FF0C}要走六十步才同时回到起点——所以是六十甲子。"
        case .qizhu: return "口诀背后只是一个取余\u{FF1A}十个天干\u{FF0C}只有五种起法。"
        case .jieqi: return "年从立春换\u{FF0C}月从「节」换——八字用的是太阳走到哪\u{FF0C}不是月亮圆几回。"
        case .matrix: return w.str("foot") ?? "横是一类\u{FF0C}竖是另一类——交叉处才是答案。"
        case .geju: return "到格名为止。地支三合会局也会让用神变化\u{FF08}《论用神变化》「丁生亥月\u{FF0C}本为正官\u{FF0C}支全卯未\u{FF0C}则化为印」\u{FF09}\u{FF0C}格局的成败、救应、高低更要看整个八字——原书用了四十章去讲\u{FF0C}请去读书。"
        }
    }
}

// MARK: 共用

/// 说明面板:一行小题 + 一段字(** 加粗);变了就播报。没选时一行灰字提示。
struct WidgetDetail: View {
    let head: String?
    let text: String?
    let hint: String
    let accent: Color

    var body: some View {
        Group {
            if let body = text {
                VStack(alignment: .leading, spacing: 6) {
                    if let head { Text(head).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent) }
                    Text(BHAttr.text(body, accent: accent, boldColor: Ink.text)).font(Fonts.sys(15.5, grow: Fonts.growGrid)).lineSpacing(5).foregroundStyle(Ink.text)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 12).padding(.vertical, 10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
                .accessibilityElement(children: .combine)
            } else {
                Text(hint).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
            }
        }
        .onChange(of: text) { _, t in if let t { UIAccessibility.post(notification: .announcement, argument: BHText.plain(t)) } }
    }
}

/// 一个干 / 支对日主的十神是怎么推出来的(站内 SizhuChart 的 explainGan,带 ** 加粗)。
enum WidgetExplain {
    static func gan(_ c: String, day: String, isDay: Bool) -> String {
        let wx = GanzhiRules.ganWuxing(c) ?? "", yy = GanzhiRules.yinYang(c) ?? ""
        if isDay {
            return c + FW.comma + yy + wx + "。这是**日主**——四柱以日干为「我」\u{FF0C}其余七个字都从它看出去。"
        }
        let me = GanzhiRules.ganWuxing(day) ?? ""
        guard let rel = GanzhiRules.relation(me, wx), let ss = GanzhiRules.shishen(day: day, other: c) else { return c + FW.comma + yy + wx + "。" }
        let r: String
        switch rel {
        case .同: r = "与日主同属" + wx + FW.comma + "是「同我」"
        case .生: r = "日主" + me + "生" + wx + FW.comma + "是「我生」"
        case .克: r = "日主" + me + "克" + wx + FW.comma + "是「我克」"
        case .被克: r = wx + "克日主" + me + FW.comma + "是「克我」"
        case .被生: r = wx + "生日主" + me + FW.comma + "是「生我」"
        }
        let same: String = GanzhiRules.yinYang(day) == yy ? "相同" : "相异"
        return c + FW.comma + yy + wx + "。" + r + FW.semi + "与日主" + day + "阴阳" + same + "——所以是**" + ss + "**。"
    }
}

// MARK: 四柱图(sizhu)

private struct SizhuBoard: View {
    let accent: Color
    let chart: GanzhiRules.Chart?
    let focus: Set<String>
    let layers: Set<String>
    @State private var pick: PillarCell?

    init(w: BHWidget, accent: Color) {
        self.accent = accent
        let c = GanzhiRules.analyze(w.strs("pillars"))
        chart = c
        focus = Set(w.strs("focus"))
        let show = w.strs("show")
        layers = Set(show.isEmpty ? ["shishen", "canggan", "nayin", "count"] : show)
        var first: PillarCell? = nil
        if BHWidgetDebug.demo, let c {
            // 预选:图注点了名的第一个字,没有就日主
            outer: for (i, p) in c.pillars.enumerated() {
                if focus.contains(p.gan.char) { first = .gan(i); break outer }
                if focus.contains(p.zhi.char) { first = .zhi(i); break outer }
            }
            if first == nil { first = .gan(2) }
        }
        _pick = State(initialValue: first)
    }

    var body: some View {
        if let chart {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top, spacing: 0) {
                    ForEach(0..<4, id: \.self) { i in
                        column(chart, i)
                        if i < 3 { Rectangle().fill(Ink.line).frame(width: 0.5).padding(.vertical, 4).accessibilityHidden(true) }
                    }
                }
                .padding(.vertical, 10).padding(.horizontal, 2)
                .background(Ink.paper.opacity(0.55), in: RoundedRectangle(cornerRadius: 12))
                if layers.contains("count") { countRow(chart) }
                let d = detail(chart)
                WidgetDetail(head: d?.head, text: d?.body, hint: "点任何一个字\u{FF0C}看它是什么、十神是怎么推出来的。", accent: accent)
            }
        }
    }

    private func column(_ c: GanzhiRules.Chart, _ i: Int) -> some View {
        let p = c.pillars[i]
        let day = i == 2
        return VStack(spacing: 4) {
            Text(PillarCase.pillarLabels[i]).font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(Ink.faint)
                .accessibilityHidden(true)
            if layers.contains("shishen") {
                Text(p.gan.shishen).font(Fonts.sys(12, weight: day ? .semibold : .medium, grow: Fonts.growGrid))
                    .foregroundStyle(day ? accent : Ink.soft).lineLimit(1).minimumScaleFactor(0.8)
                    .accessibilityHidden(true)
            }
            charCell(.gan(i), p.gan.char, p.gan.wuxing, spoken: GanzhiRules.pillarNames[i] + "干" + p.gan.char + FW.comma + p.gan.yinyang + p.gan.wuxing + FW.comma + p.gan.shishen)
            charCell(.zhi(i), p.zhi.char, p.zhi.wuxing, spoken: GanzhiRules.pillarNames[i] + "支" + p.zhi.char + FW.comma + p.zhi.yinyang + p.zhi.wuxing)
            if layers.contains("canggan") {
                Rectangle().fill(Ink.line).frame(width: 30, height: 0.5).padding(.vertical, 1).accessibilityHidden(true)
                VStack(spacing: 2) {
                    ForEach(Array(p.cangGan.enumerated()), id: \.offset) { j, cg in cangCell(i, j, p, cg) }
                }
                .frame(height: 138, alignment: .top)
            }
            if layers.contains("nayin") { Text(p.nayin).font(Fonts.sys(10, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineLimit(1).minimumScaleFactor(0.7) }
            if layers.contains("changsheng") {
                Text(p.changsheng).font(Fonts.sys(11.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .accessibilityLabel("日主在" + p.zhi.char + "为" + p.changsheng)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 2)
        .background(day ? accent.opacity(0.05) : .clear, in: RoundedRectangle(cornerRadius: 10))
    }

    private func charCell(_ cell: PillarCell, _ ch: String, _ wx: String, spoken: String) -> some View {
        let on = pick == cell
        let foc = focus.contains(ch)
        return Button { toggle(cell) } label: {
            Text(ch).font(Fonts.song(30, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(wx))
                .frame(width: 52, height: 48)
                .background(on ? accent.opacity(0.16) : .clear, in: RoundedRectangle(cornerRadius: 9))
                .overlay(RoundedRectangle(cornerRadius: 9).stroke(on ? accent.opacity(0.6) : .clear, lineWidth: 1.2))
                .overlay(alignment: .bottom) {
                    if foc { Capsule().fill(accent.opacity(0.75)).frame(width: 20, height: 3).offset(y: -3) }
                }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spoken + (foc ? FW.comma + "图注点到的字" : ""))
        .accessibilityValue(on ? "已选" : "")
        .accessibilityHint("说这个字是怎么来的")
    }

    private func cangCell(_ i: Int, _ j: Int, _ p: GanzhiRules.Chart.Pillar, _ cg: GanzhiRules.Chart.Cang) -> some View {
        let cell = PillarCell.cang(i, j)
        let on = pick == cell
        let role: String = GanzhiRules.cangGanRoles[safe: j] ?? ""
        return Button { toggle(cell) } label: {
            VStack(spacing: 0) {
                Text(cg.char).font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(cg.wuxing))
                Text(cg.shishen).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.75)
            }
            .frame(maxWidth: 88, minHeight: 44)      // 宽屏上一栏很宽:选中框只罩住这个字,不铺满整栏
            .background(on ? accent.opacity(0.16) : .clear, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(on ? accent.opacity(0.6) : .clear, lineWidth: 1.2))
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(p.zhi.char + "中藏" + cg.char + FW.comma + role + FW.comma + cg.shishen)
        .accessibilityValue(on ? "已选" : "")
    }

    private func countRow(_ c: GanzhiRules.Chart) -> some View {
        HStack(spacing: 6) {
            ForEach(GanzhiRules.wuxing, id: \.self) { w in
                let n = c.wuxingCount[w] ?? 0
                HStack(spacing: 3) {
                    Text(w).font(Fonts.song(14, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(w))
                    Text("\(n)").font(Fonts.num(14, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(n == 0 ? Ink.faint : Ink.text)
                }
                .frame(maxWidth: .infinity, minHeight: 30)
                .background(Ink.paper.opacity(n == 0 ? 0.3 : 0.7), in: RoundedRectangle(cornerRadius: 8))
                .opacity(n == 0 ? 0.55 : 1)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("八字五行分布\u{FF0C}天干四、地支四" + FW.colon + GanzhiRules.wuxing.map { $0 + "\(c.wuxingCount[$0] ?? 0)" }.joined(separator: FW.comma))
    }

    private func toggle(_ c: PillarCell) {
        withAnimation(.easeOut(duration: 0.15)) { pick = pick == c ? nil : c }
    }

    private func detail(_ c: GanzhiRules.Chart) -> (head: String, body: String)? {
        guard let pick else { return nil }
        switch pick {
        case .gan(let i):
            let p = c.pillars[i]
            return (p.name + "干 · " + p.gan.shishen, WidgetExplain.gan(p.gan.char, day: c.dayGan, isDay: i == 2))
        case .zhi(let i):
            let p = c.pillars[i]
            let cang: String = p.cangGan.map { $0.char + "\u{FF08}" + $0.shishen + "\u{FF09}" }.joined(separator: FW.dun)
            let a: String = p.zhi.char + FW.comma + p.zhi.yinyang + p.zhi.wuxing + "。地支里「藏」着天干" + FW.colon + cang
            let b: String = "——第一个是本气\u{FF0C}十神从藏干看。日主" + c.dayGan + "在" + p.zhi.char + "为「" + p.changsheng + "」。"
            return (p.name + "支 · " + p.zhi.char, a + b)
        case .cang(let i, let j):
            let p = c.pillars[i]
            guard let cg = p.cangGan[safe: j] else { return nil }
            return (p.zhi.char + "中藏" + cg.char + " · " + cg.shishen, WidgetExplain.gan(cg.char, day: c.dayGan, isDay: false) + (j == 0 ? "它是此支的本气。" : ""))
        }
    }
}

// MARK: 十二支盘(dizhi)

/// 合冲刑害六种关系(站内 DizhiRing 的六个开关)。
private enum ZhiRel: String, CaseIterable {
    case chong, sanhe, sanhui, liuhe, xing, hai
    var label: String {
        switch self { case .chong: return "六冲"; case .sanhe: return "三合"; case .sanhui: return "三会"; case .liuhe: return "六合"; case .xing: return "三刑"; case .hai: return "六害" }
    }
    var desc: String {
        switch self {
        case .chong: return "过圆心的直径——正对面"
        case .sanhe: return "等边三角形——三支会成一局"
        case .sanhui: return "相邻三支的弧——同一季会成一方"
        case .liuhe: return "一组互相平行的弦"
        case .xing: return "刑而不合\u{FF0C}形状不一"
        case .hai: return "穿——邻位相犯"
        }
    }
}

private struct DizhiBoard: View {
    let accent: Color
    let accent2: Color
    let focus: Set<String>
    @State private var on: Set<ZhiRel>
    @State private var sel: String?

    /// 地支在盘上的位置:子在正下方(北)、卯在左(东)、午在上(南)、酉在右(西)——同站内。
    static let monthName = ["十一月", "十二月", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月"]

    init(w: BHWidget, accent: Color, accent2: Color) {
        self.accent = accent; self.accent2 = accent2
        focus = Set(w.strs("focus"))
        let s = w.strs("show").compactMap(ZhiRel.init(rawValue:))
        _on = State(initialValue: Set(s.isEmpty ? [.chong] : s))
        _sel = State(initialValue: BHWidgetDebug.demo ? (w.strs("focus").first ?? "子") : nil)
    }

    private func pos(_ i: Int, _ c: CGPoint, _ r: CGFloat) -> CGPoint {
        let a = (90.0 + Double(i) * 30) * .pi / 180
        return CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ChipFlow(spacing: 6) {
                ForEach(ZhiRel.allCases, id: \.self) { k in toggle(k) }
            }
            GeometryReader { g in
                let side = min(g.size.width, g.size.height)
                let c = CGPoint(x: g.size.width / 2, y: g.size.height / 2)
                let r = side / 2 - 56
                ZStack {
                    Canvas { ctx, _ in draw(ctx, c: c, r: r) }.accessibilityHidden(true)
                    ForEach(Array(GanzhiRules.zhi.enumerated()), id: \.offset) { i, z in
                        Text(Self.monthName[i]).font(Fonts.sys(9.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize()
                            .position(pos(i, c, r + 44)).accessibilityHidden(true)      // 圈外 44:让开自刑的点线圈(半径 29)与图注点到的虚线圈
                        node(z).position(pos(i, c, r))
                    }
                }
            }
            .aspectRatio(1, contentMode: .fit).frame(maxWidth: 380)
            .frame(maxWidth: .infinity)
            Text("子在下\u{FF08}北\u{FF09}、卯在左\u{FF08}东\u{FF09}、午在上\u{FF08}南\u{FF09}、酉在右\u{FF08}西\u{FF09}\u{FF1B}圈外小字是各支所建之月。")
                .font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
            let d = detail
            WidgetDetail(head: d?.head, text: d?.body, hint: "点一个地支\u{FF0C}看它的藏干与它牵动的合冲刑害。", accent: accent)
        }
    }

    private func toggle(_ k: ZhiRel) -> some View {
        let isOn = on.contains(k)
        return Button {
            withAnimation(.easeOut(duration: 0.15)) { if isOn { on.remove(k) } else { on.insert(k) } }
        } label: {
            HStack(spacing: 6) {
                swatch(k).frame(width: 20, height: 10)
                Text(k.label).font(Fonts.sys(13.5, weight: isOn ? .semibold : .regular, grow: Fonts.growGrid)).foregroundStyle(isOn ? Ink.text : Ink.soft)
            }
            .padding(.horizontal, 11).frame(minHeight: 44)
            .background(isOn ? accent.opacity(0.12) : Ink.paper.opacity(0.6), in: Capsule())
            .overlay(Capsule().stroke(isOn ? accent.opacity(0.5) : Ink.line, lineWidth: isOn ? 1 : 0.5))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(k.label + FW.comma + k.desc)
        .accessibilityValue(isOn ? "连线已显示" : "连线未显示")
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }

    private func color(_ k: ZhiRel) -> Color {
        switch k { case .chong, .liuhe: return accent; case .sanhe, .sanhui: return accent2; case .xing, .hai: return Ink.soft }
    }
    private func style(_ k: ZhiRel) -> StrokeStyle {
        switch k {
        case .chong, .liuhe, .sanhe: return StrokeStyle(lineWidth: 1.6, lineCap: .round, lineJoin: .round)
        case .sanhui: return StrokeStyle(lineWidth: 5, lineCap: .round)
        case .xing: return StrokeStyle(lineWidth: 2.2, lineCap: .round, dash: [0.1, 5])
        case .hai: return StrokeStyle(lineWidth: 1.6, lineCap: .butt, dash: [7, 4])
        }
    }
    private func swatch(_ k: ZhiRel) -> some View {
        Canvas { ctx, size in
            let y = size.height / 2
            for dy in (k == .chong ? [-2.2, 2.2] : [0.0]) {
                var p = Path(); p.move(to: CGPoint(x: 1, y: y + dy)); p.addLine(to: CGPoint(x: size.width - 1, y: y + dy))
                var s = style(k); if k == .sanhui { s.lineWidth = 3.5 }
                ctx.stroke(p, with: .color(color(k)), style: s)
            }
        }
        .accessibilityHidden(true)
    }

    /// 一组关系:哪几支 + 哪一种。
    private struct Group { let kind: ZhiRel; let zhi: [String]; let isSelf: Bool }
    private var groups: [Group] {
        var out: [Group] = []
        if on.contains(.chong) { out += GanzhiRules.liuchong.map { Group(kind: .chong, zhi: $0, isSelf: false) } }
        if on.contains(.sanhe) { out += GanzhiRules.sanhe.map { Group(kind: .sanhe, zhi: $0.zhi, isSelf: false) } }
        if on.contains(.sanhui) { out += GanzhiRules.sanhui.map { Group(kind: .sanhui, zhi: $0.zhi, isSelf: false) } }
        if on.contains(.liuhe) { out += GanzhiRules.liuhe.map { Group(kind: .liuhe, zhi: $0.pair, isSelf: false) } }
        if on.contains(.xing) { out += GanzhiRules.xing.map { Group(kind: .xing, zhi: $0.zhi, isSelf: $0.isSelf) } }
        if on.contains(.hai) { out += GanzhiRules.liuhai.map { Group(kind: .hai, zhi: $0, isSelf: false) } }
        return out
    }

    private func draw(_ ctx: GraphicsContext, c: CGPoint, r: CGFloat) {
        ctx.stroke(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r)), with: .color(Ink.line), lineWidth: 0.8)
        let idx = Dictionary(uniqueKeysWithValues: GanzhiRules.zhi.enumerated().map { ($0.element, $0.offset) })
        for gp in groups {
            let dim = sel != nil && !gp.zhi.contains(sel!)
            let col = color(gp.kind).opacity(dim ? 0.15 : 0.85)
            let pts = gp.zhi.compactMap { idx[$0] }.map { pos($0, c, r) }
            if gp.isSelf {
                // 自刑:各支外面一圈点线
                for (k, z) in gp.zhi.enumerated() {
                    let d2 = sel != nil && sel != z
                    let p = pts[k]
                    ctx.stroke(Path(ellipseIn: CGRect(x: p.x - 29, y: p.y - 29, width: 58, height: 58)), with: .color(color(.xing).opacity(d2 ? 0.15 : 0.85)), style: style(.xing))
                }
                continue
            }
            var path = Path()
            switch gp.kind {
            case .sanhui:
                guard let i0 = gp.zhi.first.flatMap({ idx[$0] }) else { continue }
                // 三支一段弧(沿盘缘,从第一支到第三支;取点连线,不靠 addArc 的顺逆约定)
                let a0 = (90.0 + Double(i0) * 30) * .pi / 180
                for k in 0...24 {
                    let a = a0 + (Double.pi / 3) * Double(k) / 24
                    let p = CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
                    if k == 0 { path.move(to: p) } else { path.addLine(to: p) }
                }
            case .chong:
                guard pts.count == 2 else { continue }
                let (a, b) = trimmed(pts[0], pts[1], 24)
                let dx = b.x - a.x, dy = b.y - a.y, l = max(hypot(dx, dy), 0.001)
                for o in [-2.2, 2.2] {
                    let nx = -dy / l * o, ny = dx / l * o
                    path.move(to: CGPoint(x: a.x + nx, y: a.y + ny)); path.addLine(to: CGPoint(x: b.x + nx, y: b.y + ny))
                }
            default:
                guard pts.count >= 2 else { continue }
                if pts.count == 2 {
                    let (a, b) = trimmed(pts[0], pts[1], 24)
                    path.move(to: a); path.addLine(to: b)
                } else {
                    path.move(to: pts[0]); for p in pts.dropFirst() { path.addLine(to: p) }; path.closeSubpath()
                }
            }
            ctx.stroke(path, with: .color(col), style: style(gp.kind))
        }
    }

    private func node(_ z: String) -> some View {
        let isSel = sel == z
        let foc = focus.contains(z)
        let wx = GanzhiRules.zhiWuxing(z) ?? ""
        return Button { withAnimation(.easeOut(duration: 0.15)) { sel = isSel ? nil : z } } label: {
            Text(z).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(wx))
                .frame(width: 44, height: 44)
                .background(isSel ? accent.opacity(0.18) : .clear, in: Circle())
                .background(Ink.card, in: Circle())      // 底下垫实色:连线画到圆心,选中的半透明底色不能让线透出来
                .overlay(Circle().stroke(isSel ? accent.opacity(0.85) : Ink.line, lineWidth: isSel ? 2 : 1))
                .overlay(Circle().stroke(accent.opacity(foc ? 0.75 : 0), style: StrokeStyle(lineWidth: 1.4, dash: [3, 3])).padding(-4))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("地支" + FW.comma + z + FW.comma + (GanzhiRules.yinYang(z) ?? "") + wx + (foc ? FW.comma + "图注点到的支" : ""))
        .accessibilityValue(isSel ? "已选" : "")
    }

    private var detail: (head: String, body: String)? {
        guard let z = sel, let cg = GanzhiRules.cangGan(z) else { return nil }
        let wx = GanzhiRules.zhiWuxing(z) ?? "", yy = GanzhiRules.yinYang(z) ?? ""
        let roles = GanzhiRules.cangGanRoles
        let cang: String = cg.enumerated().map { $0.element + "\u{FF08}" + roles[$0.offset] + "\u{FF09}" }.joined(separator: FW.dun)
        let others: ([String]) -> String = { xs in xs.filter { $0 != z }.joined(separator: FW.dun) }
        var lines: [String] = ["藏干" + FW.colon + cang + "。地支不像天干那样纯\u{FF0C}一个支里可以同时含着两三种气。"]
        if let h = GanzhiRules.liuhe.first(where: { $0.pair.contains(z) }) {
            lines.append("六合" + FW.colon + "与" + others(h.pair) + "相合" + (h.hua.map { "\u{FF08}合化" + $0 + "\u{FF09}" } ?? "") + "。")
        } else { lines.append("六合" + FW.colon + "不与谁相合。") }
        if let p = GanzhiRules.liuchong.first(where: { $0.contains(z) }) { lines.append("六冲" + FW.colon + "与" + others(p) + "正对相冲。") }
        else { lines.append("六冲" + FW.colon + "不与谁相冲。") }
        if let s = GanzhiRules.sanhe.first(where: { $0.zhi.contains(z) }) { lines.append("三合局" + FW.colon + "与" + others(s.zhi) + "共成" + s.ju + "局。") }
        else { lines.append("三合局" + FW.colon + "不在三合局中。") }
        if let s = GanzhiRules.sanhui.first(where: { $0.zhi.contains(z) }) { lines.append("三会方" + FW.colon + "与" + others(s.zhi) + "共会" + s.fang + "方。") }
        else { lines.append("三会方" + FW.colon + "不在三会方中。") }
        if let x = GanzhiRules.xing.first(where: { $0.zhi.contains(z) }) {
            lines.append("三刑" + FW.colon + (x.isSelf ? "自刑——不须遇谁\u{FF0C}见本支自成其刑。" : "与" + others(x.zhi) + "相刑\u{FF08}" + x.name + "\u{FF09}。"))
        } else { lines.append("三刑" + FW.colon + "不在三刑之中。") }
        if let p = GanzhiRules.liuhai.first(where: { $0.contains(z) }) { lines.append("六害" + FW.colon + "与" + others(p) + "相害。") }
        else { lines.append("六害" + FW.colon + "不与谁相害。") }
        return (z + " · " + yy + wx, lines.joined(separator: "\n"))
    }
}

// MARK: 六十甲子盘(jiazi)

private struct JiaziBoard: View {
    let accent: Color
    let highlight: Set<String>
    @State private var step: Int = -1          // -1 未开始;0…59 走到第几位
    @State private var playing = false
    @State private var pick: (g: Int, z: Int)? = nil
    @Environment(\.accessibilityReduceMotion) private var reduce
    @Environment(\.colorScheme) private var scheme

    private static let cell: CGFloat = 44
    private static let gap: CGFloat = 3

    init(w: BHWidget, accent: Color) {
        self.accent = accent
        highlight = Set(w.strs("highlight"))
        if BHWidgetDebug.demo {
            let first = w.strs("highlight").first.flatMap(GanzhiRules.jiaziIndex) ?? 0
            _pick = State(initialValue: (first % 10, first % 12))
        }
    }

    /// 第 g 干、第 z 支相配是六十甲子第几位(阴阳不配为 nil)。
    private func index(_ g: Int, _ z: Int) -> Int? { (g % 2 == z % 2) ? GanzhiRules.jiaziIndex(GanzhiRules.gan[g] + GanzhiRules.zhi[z]) : nil }
    private var active: (g: Int, z: Int)? { pick ?? (step >= 0 ? (step % 10, step % 12) : nil) }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ScrollViewReader { proxy in
                HStack(alignment: .top, spacing: Self.gap) {
                    VStack(spacing: Self.gap) {
                        Color.clear.frame(width: 26, height: 24)
                        ForEach(GanzhiRules.gan, id: \.self) { g in
                            Text(g).font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(g)).frame(width: 26, height: Self.cell)
                        }
                    }
                    .accessibilityHidden(true)
                    ScrollView(.horizontal) {
                        VStack(alignment: .leading, spacing: Self.gap) {
                            HStack(spacing: Self.gap) {
                                ForEach(GanzhiRules.zhi, id: \.self) { z in
                                    Text(z).font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(z)).frame(width: Self.cell, height: 24)
                                }
                            }
                            .accessibilityHidden(true)
                            ForEach(0..<10, id: \.self) { g in
                                HStack(spacing: Self.gap) { ForEach(0..<12, id: \.self) { z in cellView(g, z).id(g * 12 + z) } }
                            }
                        }
                    }
                    .scrollIndicators(.visible)
                }
                .onChange(of: step) { _, s in
                    guard s >= 0 else { return }
                    if reduce { proxy.scrollTo((s % 10) * 12 + s % 12) } else { withAnimation { proxy.scrollTo((s % 10) * 12 + s % 12, anchor: .center) } }
                }
            }
            player
            let d = detail
            WidgetDetail(head: d?.head, text: d?.body, hint: "点任意一格\u{FF0C}看它是第几位、为什么\u{FF08}不\u{FF09}存在。", accent: accent)
        }
        .task(id: playing) {
            guard playing else { return }
            while playing && step < 59 {
                try? await Task.sleep(nanoseconds: 650_000_000)
                if Task.isCancelled || !playing { return }
                step += 1
            }
            playing = false
        }
    }

    private func cellView(_ g: Int, _ z: Int) -> some View {
        let i = index(g, z)
        let gz = GanzhiRules.gan[g] + GanzhiRules.zhi[z]
        let isAct = active.map { $0.g == g && $0.z == z } ?? false
        let cur = i != nil && i == step
        let trail = i.map { step >= 0 && $0 < step } ?? false
        let hl = i != nil && highlight.contains(gz)
        // 深色底上主题色淡得多:当前、图注点到的、走过的三档各提一截,否则亮格与普通格几乎分不出(深色时尤甚)
        let dark = scheme == .dark
        let fill: Color = cur ? accent.opacity(dark ? 0.58 : 0.34) : hl ? accent.opacity(dark ? 0.36 : 0.18) : trail ? accent.opacity(dark ? 0.16 : 0.08) : (i == nil ? .clear : Ink.paper.opacity(0.7))
        let label: String = i.map { gz + FW.comma + "六十甲子第 \($0 + 1) 位" + (hl ? FW.comma + "图注点到的" : "") } ?? (gz + FW.comma + "阴阳不配、不存在")
        return Button { playing = false; withAnimation(.easeOut(duration: 0.15)) { pick = (g, z) } } label: {
            VStack(spacing: 0) {
                if let i {
                    Text("\(i + 1)").font(Fonts.num(8.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(cur || hl ? Ink.soft : Ink.faint)
                    Text(gz).font(Fonts.song(13.5, bold: hl || cur, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                }
            }
            .frame(width: Self.cell, height: Self.cell)
            .background(fill, in: RoundedRectangle(cornerRadius: 7))
            .overlay(RoundedRectangle(cornerRadius: 7).stroke(isAct ? accent.opacity(0.9) : hl ? accent.opacity(dark ? 0.8 : 0.5) : (i == nil ? Ink.line.opacity(0.5) : Ink.line), lineWidth: isAct ? 1.6 : hl ? 1 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityValue(isAct ? "已选" : "")
    }

    private var player: some View {
        let progress: String = step < 0 ? "按「走一遍」开始\u{FF0C}或直接点任意格"
            : step < 59 ? "第 \(step + 1) 位 / 60 · " + GanzhiRules.jiazi[step]
            : "第 60 位 / 60 · 癸亥——下一步回到甲子"
        return VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                playerButton("上一步", icon: "backward.end.fill", disabled: step <= -1) { go(step - 1) }
                playerButton(playing ? "暂停" : "走一遍", icon: playing ? "pause.fill" : "play.fill", disabled: false) {
                    pick = nil
                    if step >= 59 { step = -1 }
                    playing.toggle()
                }
                playerButton("下一步", icon: "forward.end.fill", disabled: step >= 59) { go(step + 1) }
            }
            Text(progress).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        }
    }

    private func go(_ s: Int) { playing = false; pick = nil; step = max(-1, min(59, s)) }

    private func playerButton(_ t: String, icon: String, disabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: icon).font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid))
                Text(t).font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
            }
            .foregroundStyle(disabled ? Ink.faint : accent)
            .padding(.horizontal, 12).frame(minHeight: 44)
            .background(accent.opacity(disabled ? 0.04 : 0.1), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(disabled)
        .accessibilityLabel(t)
    }

    private var detail: (head: String, body: String)? {
        guard let a = active else { return nil }
        let gan = GanzhiRules.gan[a.g], zhi = GanzhiRules.zhi[a.z]
        let gy = GanzhiRules.yinYang(gan) ?? "", zy = GanzhiRules.yinYang(zhi) ?? ""
        if let i = index(a.g, a.z) {
            let gz = gan + zhi
            return ("第 \(i + 1) 位 · " + gz, "纳音**" + (GanzhiRules.nayin(gz) ?? "") + "**" + FW.semi + gan + gy + "、" + zhi + zy + FW.comma + "阴阳相配。")
        }
        return (gan + zhi + " 不存在", gan + "属" + gy + "、" + zhi + "属" + zy + "。天干地支同步各走一格\u{FF0C}" + gy + "干永远只会碰上" + gy + "支。")
    }
}
