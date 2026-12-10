import SwiftUI
import UIKit

// 白话里的交互件(规格 docs/desk-baihua-spec.md §1.2):观数九本白话的四柱图、五行生克图、十神盘、十二支盘、六十甲子盘、
// 起柱演示、节气时间表、可点矩阵、取格流程。参数与站内同一套(打包时过站内 schema.js 的闸),排法、点法照书桌现有的件:
// 点一格出说明(不靠悬停、不靠长按)、选中的底色加深描边、五行五色、图形对读屏隐藏而由一行字承担。
// **件只排结构、不出判断**:我方的字只陈述规则怎么推,不出吉凶、强弱、格局高低。
// 十神盘、五行生克图、十二支盘、六十甲子盘、起柱演示、节气年轮直接用底座件库 MingliKit 的件(Reader/MingliKit,
// 与概念卡同一个视图,白话里只换初始状态,参数照旧);四柱图、可点矩阵、取格流程在这里与 WidgetViews2.swift。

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
        case .dizhi:
            let show = Set(w.strs("show").compactMap(MingliTables.ZhiRel.init(rawValue:)))
            ZhiRing(show: show.isEmpty ? [.chong] : show, focus: Set(w.strs("focus")),
                    selected: BHWidgetDebug.demo ? (w.strs("focus").first ?? "子") : nil, accent: accent, accent2: accent2)
        case .jiazi:
            JiaziWheel(selected: BHWidgetDebug.demo ? (w.strs("highlight").first ?? "甲子") : nil, accent: accent, highlight: Set(w.strs("highlight")))
        case .qizhu: QizhuDemo(hour: w.str("which") == "hour", gan: w.str("gan"), selected: BHWidgetDebug.demo ? 0 : nil, accent: accent)
        case .jieqi:
            if let t = Self.timetable(w) {
                JieqiWheel(timetable: t, selected: BHWidgetDebug.demo ? 0 : nil, accent: accent)
            } else {
                Text("这一年的节气表没有带上。").font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
        case .matrix: MatrixBoard(w: w, accent: accent)
        case .geju: GejuBoard(w: w, accent: accent)
        }
    }

    private var wuxing: some View {
        let mode: WuxingRing.Mode = w.str("mode") == "sheng" ? .sheng : w.str("mode") == "ke" ? .ke : .both
        var labels: [String: String] = [:]
        if case .object(let o)? = w.p["labels"] { for (k, v) in o { if let s = v.string { labels[k] = s } } }
        let center = w.str("center").flatMap { GanzhiRules.wuxing.contains($0) ? $0 : nil }
        return WuxingRing(selected: center, accent: accent, mode: mode, labels: labels, highlight: Set(w.strs("highlight")))
    }

    private var shishen: some View {
        let day = w.str("dayGan").flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲"
        let other: String? = BHWidgetDebug.demo ? GanzhiRules.gan.first { $0 != day } : nil
        return ShishenDial(day: day, picked: other, accent: accent)
    }

    /// 白话节气件的参数(构建期算好的一年交节表:start、rows)→ 年轮的时刻表。
    /// rows 依时间先后;各「节」按出现次序排成连续的指针位置(这一年立春 = 0,其前的小寒 = -2,次年立春 = 24)。
    static func timetable(_ w: BHWidget) -> JieqiWheel.Timetable? {
        guard let year = Int(w.str("year") ?? "") else { return nil }
        let rows: [(name: String, kind: String, at: String, y: String, m: String)] = (w.p["rows"]?.array ?? []).compactMap { v in
            guard let n = v["name"]?.string, let k = v["kind"]?.string, let at = v["at"]?.string,
                  let y = v["y"]?.string, let m = v["m"]?.string else { return nil }
            return (n, k, at, y, m)
        }
        guard let lichun = rows.first(where: { $0.kind == "lichun" }) else { return nil }
        var times: [Int: String] = [:]
        var prev = -25
        var civil: [String] = []
        for r in rows {
            if r.kind == "jie" || r.kind == "lichun", let j = GanzhiRules.jieOfMonth.firstIndex(of: r.name) {
                let t = j * 2
                var p = prev + 1
                while ((p % 24) + 24) % 24 != t { p += 1 }
                times[p] = String(r.at.prefix(16))
                prev = p
            } else if r.kind == "yuandan" || r.kind == "chunjie" {
                let what = r.kind == "yuandan" ? "公历新年" : "农历正月初一"
                civil.append(r.name + "\u{FF08}" + String(r.at.prefix(10)) + "\u{FF0C}" + what + "\u{FF09}" + FW.colon + "年柱仍是" + r.y + "、月柱仍是" + r.m + "——都不从这一天换。")
            }
        }
        return JieqiWheel.Timetable(year: year, yearPillar: lichun.y, jieTimes: times, civil: civil)
    }

    static func title(_ k: BHWidget.Kind) -> String {
        switch k {
        case .sizhu: return "四柱图"
        case .wuxing: return "五行生克图"
        case .shishen: return "十神盘"
        case .dizhi: return "十二支盘"
        case .jiazi: return "六十甲子盘"
        case .qizhu: return "起柱演示"
        case .jieqi: return "节气年轮"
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
