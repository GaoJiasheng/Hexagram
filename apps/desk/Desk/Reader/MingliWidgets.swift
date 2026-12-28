import SwiftUI
import UIKit

// 概念卡里的「拨一拨」(规格 docs/desk-reading-spec.md §6.2「底座卡」、§6.3 第 5 条)。卡上 widget 键认的七种与键名不变,
// 渲染一律换成底座件库 MingliKit 的件(Reader/MingliKit,规格 docs/desk-mingli-interactive-design.md §2):
// 十神盘、五行环、旺相轮、长生轮、支环(+ 天干五合小环)、甲子轮、节气年轮;另有四张没有 widget 键的底座卡按卡名挂件
// (六十甲子 → 甲子轮、四柱 → 起柱演示、人元 → 藏干柱、三刑 → 支环只开三刑)。
// **小工具只排结构,不是算命**:只能选一个干 / 支 / 月 / 五行,出来的是规则对应的那一格;不设输入生辰,不出吉凶强弱。
// 各家不一处给两段开关,两说并陈、看不出谁是默认。这一份留着外框与几样共用的小件(格子、两段开关、结果句)。

/// 小表的初值:选了哪个(干 / 支 / 月支 / 五行 / 干支)、另一个(十神表里点亮的那一格)、开关拨到第几说。
/// 从命例盘、调试开关或卡上的算例来;都没有就用各表自己的默认。
struct WidgetSeed: Hashable {
    var pick: String? = nil
    var other: String? = nil
    var rule: Int? = nil

    /// 前者有的用前者,缺的再看后者。
    func or(_ b: WidgetSeed) -> WidgetSeed { WidgetSeed(pick: pick ?? b.pick, other: other ?? b.other, rule: rule ?? b.rule) }

    /// 从卡上的算例取初值:十神表取 shishen(甲,…) 的日主、长生表取 changsheng(甲,…) 的干(带 @同生 的拨到第二说)……
    static func from(calc: [String], kind: MingliTables.Kind) -> WidgetSeed {
        for src in calc {
            guard let p = ConceptCalc.parse(src), let a0 = p.args.first else { continue }
            switch (kind, p.fn) {
            case (.shishen, "shishen"): return WidgetSeed(pick: a0)
            case (.shengke, "sheng"), (.shengke, "ke"), (.shengke, "shengby"), (.shengke, "keby"): return WidgetSeed(pick: a0)
            case (.yueling, "yueling"): return WidgetSeed(pick: a0)
            case (.yueling, "wangxiang"): if let m = p.args[safe: 1] { return WidgetSeed(pick: m) }
            case (.changsheng, "changsheng"): return WidgetSeed(pick: a0, rule: p.school == "同生" ? 1 : nil)
            case (.hechong, "ganhe"), (.hechong, "zhiwx"), (.hechong, "chong"), (.hechong, "hai"), (.hechong, "liuhe"),
                 (.hechong, "xing"), (.hechong, "sanhe"), (.hechong, "sanhui"): return WidgetSeed(pick: a0)
            case (.nayin, "nayin"): return WidgetSeed(pick: a0)
            case (.jieqi, "monthgan"): return WidgetSeed(pick: a0)
            default: continue
            }
        }
        return WidgetSeed()
    }

    #if DEBUG
    /// 调试开关(截图、审计用),只在 DESK_WIDGET 等于这张表的名字时生效:
    /// DESK_WIDGET=<shishen|shengke|yueling|changsheng|hechong|nayin|jieqi> 直接开这张小表所在的卡并滚到表(阅读页、书首页都认);
    /// DESK_WIDGET_PICK=<干 / 支 / 月支 / 五行 / 干支>(十神表可写「甲|庚」:日主甲、点亮庚那一格;合冲刑害表给干即切到「天干」);
    /// DESK_WIDGET_RULE=<0|1> 开关拨到第几说(月令旺相:0 土旺四季、1 六月土旺;十二长生:0 阳顺阴逆、1 阴阳同生同死)。
    static func debug(_ kind: MingliTables.Kind) -> WidgetSeed {
        let env = ProcessInfo.processInfo.environment
        guard env["DESK_WIDGET"] == kind.rawValue else { return WidgetSeed() }
        var s = WidgetSeed()
        if let p = env["DESK_WIDGET_PICK"], !p.isEmpty {
            let parts = p.split(separator: "|").map(String.init)
            s.pick = parts.first
            s.other = parts[safe: 1]
        }
        s.rule = env["DESK_WIDGET_RULE"].flatMap(Int.init)
        return s
    }
    #endif
}

extension BasePack {
    /// 带这种小表的卡(调试开关、命例盘「在十神表里看」用):名字对得上的优先,再按底座在前、拼音序取第一张。
    func widgetCard(_ kind: MingliTables.Kind) -> String? {
        let ids = allIDs.filter { concepts[$0]?.widget == kind.rawValue }
        for n in kind.preferredNames { if let id = ids.first(where: { concepts[$0]?.name == n }) { return id } }
        return ids.first
    }
}

// MARK: 外框

/// 没有 widget 键、按卡名挂件的四张底座卡。
enum KitExtra: String, CaseIterable {
    case jiazi, qizhu, canggan, sanxing
    /// 观数第 4 批:「格局」卡挂真诠的取格四步、「调候」卡挂穷通的调候矩阵(与书首页的形是同一个视图)。
    case geju, tiaohou
    static func forConcept(_ name: String) -> KitExtra? {
        ["六十甲子": .jiazi, "四柱": .qizhu, "人元": .canggan, "三刑": .sanxing, "格局": .geju, "调候": .tiaohou][name]
    }
    var title: String {
        switch self {
        case .jiazi: return "甲子轮"; case .qizhu: return "起柱演示"; case .canggan: return "藏干柱"; case .sanxing: return "三刑 · 支环"
        case .geju: return "取格四步 · 子平真诠"; case .tiaohou: return "调候矩阵 · 穷通宝鉴"
        }
    }
}

/// 一张小件:题 + 「出处 ›」、件、卡底一行「只排结构，不作断语。」。
struct MingliWidget: View {
    enum Mount: Equatable { case table(MingliTables.Kind), extra(KitExtra) }
    let mount: Mount
    let concept: BasePack.Concept
    let book: BookInfo
    let accent: Color
    let seed: WidgetSeed
    var jump: (StudyPack.Loc) -> Void

    init(kind: MingliTables.Kind, concept: BasePack.Concept, book: BookInfo, accent: Color, seed: WidgetSeed, jump: @escaping (StudyPack.Loc) -> Void) {
        mount = .table(kind); self.concept = concept; self.book = book; self.accent = accent; self.seed = seed; self.jump = jump
    }
    init(extra: KitExtra, concept: BasePack.Concept, book: BookInfo, accent: Color, seed: WidgetSeed, jump: @escaping (StudyPack.Loc) -> Void) {
        mount = .extra(extra); self.concept = concept; self.book = book; self.accent = accent; self.seed = seed; self.jump = jump
    }

    private var title: String {
        switch mount { case .table(let k): return k.title; case .extra(let e): return e.title }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center, spacing: 8) {
                Text(title).font(Fonts.song(18, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                if let at = concept.rules.first?.at {
                    Button { jump(at) } label: {
                        HStack(spacing: 3) {
                            Text("出处").font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
                            Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid))
                        }
                        .foregroundStyle(accent)
                        .padding(.horizontal, 10)
                        .frame(minWidth: 44, minHeight: 44)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("出处" + FW.colon + CrossBook.bookTitle(at.book ?? book.id))
                    .accessibilityHint("去书里讲这条规则的那一段")
                }
            }
            content
            KitFoot()
        }
        .padding(.horizontal, 14).padding(.top, 6).padding(.bottom, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
    }

    @ViewBuilder private var content: some View {
        let a2 = book.theme.accent2Color
        switch mount {
        case .table(.shishen): ShishenDial(day: seed.pick, picked: seed.other, accent: accent)
        case .table(.shengke): WuxingRing(selected: seed.pick, accent: accent)
        case .table(.yueling):
            WangxiangWheel(month: seed.pick, rule: seed.rule, accent: accent)
            YuelingSources(concept: concept, book: book, accent: accent, jump: jump)
        case .table(.changsheng): ChangshengWheel(gan: seed.pick, rule: seed.rule, accent: accent)
        case .table(.hechong): HechongKit(seed: seed, concept: concept, accent: accent, accent2: a2)
        case .table(.nayin):
            JiaziWheel(selected: seed.pick.flatMap { GanzhiRules.isValidGanZhi($0) ? $0 : nil }, filter: seed.pick, accent: accent)
        case .table(.jieqi): JieqiWheel(yearGan: seed.pick, accent: accent)
        case .extra(.jiazi): JiaziWheel(selected: seed.pick, accent: accent)
        case .extra(.qizhu): QizhuDemo(hour: seed.rule == 1, gan: seed.pick, accent: accent)
        case .extra(.canggan): CangganBars(siling: seed.rule == 1, selected: seed.pick, accent: accent)
        case .extra(.sanxing): ZhiRing(show: [.xing], selected: seed.pick, accent: accent, accent2: a2)
        case .extra(.geju): GejuSteps(accent: accent, here: book.id, open: jump)
        case .extra(.tiaohou):
            if let b = BaseStore.shared.pack(for: book.id), let t = b.tiaohou { TiaohouPage(t: t, years: b.year, accent: accent, open: jump) }
        }
    }
}

/// 卡上的算例,收在小表下面一行(点开看)。
struct CalcFold: View {
    let lines: [ConceptCalc.Line]
    let accent: Color
    @State private var open = false
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { withAnimation(.easeOut(duration: 0.18)) { open.toggle() } } label: {
                HStack(spacing: 6) {
                    Text("卡上的算例").font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    Text("\(lines.count) 条").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                    Image(systemName: "chevron.down").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                        .rotationEffect(.degrees(open ? 180 : 0))
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("卡上的算例，\(lines.count) 条")
            .accessibilityValue(open ? "已展开" : "已收起")
            if open { ConceptCalcView(lines: lines, accent: accent) }
        }
    }
}

// MARK: 共用的小件

/// 一排等宽的格子:放得下就一行,放不下均分成两行、三行……每格至少 minItem 宽、44 高。
struct EvenRows: Layout {
    var spacing: CGFloat = 6
    var minItem: CGFloat = 46
    var minHeight: CGFloat = 44

    private func per(_ n: Int, _ w: CGFloat) -> Int {
        guard n > 0, w.isFinite else { return max(n, 1) }
        for rows in 1...n {
            let k = Int((Double(n) / Double(rows)).rounded(.up))
            if (w - spacing * CGFloat(k - 1)) / CGFloat(k) >= minItem { return k }
        }
        return 1
    }
    private func layout(_ w: CGFloat, _ subviews: Subviews) -> (k: Int, item: CGFloat, rows: [CGFloat]) {
        let n = subviews.count, k = per(n, w)
        let item = max((w - spacing * CGFloat(k - 1)) / CGFloat(k), 1)
        var rows: [CGFloat] = []
        for r in stride(from: 0, to: n, by: k) {
            let h = subviews[r..<min(r + k, n)].map { $0.sizeThatFits(ProposedViewSize(width: item, height: nil)).height }.max() ?? 0
            rows.append(max(h, minHeight))
        }
        return (k, item, rows)
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? CGFloat(subviews.count) * (minItem + spacing)
        let l = layout(w, subviews)
        return CGSize(width: w, height: l.rows.reduce(0, +) + spacing * CGFloat(max(l.rows.count - 1, 0)))
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let l = layout(b.width, subviews)
        var y = b.minY
        for (ri, h) in l.rows.enumerated() {
            for c in 0..<l.k {
                let i = ri * l.k + c
                guard i < subviews.count else { break }
                subviews[i].place(at: CGPoint(x: b.minX + CGFloat(c) * (l.item + spacing), y: y), proposal: ProposedViewSize(width: l.item, height: h))
            }
            y += h + spacing
        }
    }
}

/// 选择用的一格:字(五行着色)+ 一行小字;选中的底色加深、描边。读屏念「日主，甲」值「已选」。
struct PickCell: View {
    let text: String
    var sub: String? = nil
    var color: Color = Ink.text
    let selected: Bool
    let accent: Color
    let spoken: String
    var size: CGFloat = 21
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            VStack(spacing: 1) {
                Text(text).font(Fonts.song(size, bold: true, grow: Fonts.growGrid)).foregroundStyle(color).lineLimit(1).minimumScaleFactor(0.6)
                if let sub { Text(sub).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.7) }
            }
            .frame(maxWidth: .infinity, minHeight: 44)
            .padding(.vertical, 2)
            .background(selected ? accent.opacity(0.14) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(selected ? accent.opacity(0.6) : Ink.line, lineWidth: selected ? 1.2 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken)
        .accessibilityValue(selected ? "已选" : "")
        .accessibilityAddTraits(.isButton)
    }
}

/// 一行小标签(「日主」「月」……),读屏跳过(各格自己念)。
func rowLabel(_ t: String) -> some View {
    Text(t).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(Ink.faint).accessibilityHidden(true)
}

/// 两段开关:两说并排、一样大,选中的一段底色加深——看得出是「两说」,不是「默认与例外」。
struct TwoWay: View {
    let names: [String]
    let selected: Int
    var disabled = false
    let accent: Color
    let spokenPrefix: String
    var pick: (Int) -> Void
    var body: some View {
        HStack(spacing: 0) {
            ForEach(names.indices, id: \.self) { i in
                Button { pick(i) } label: {
                    Text(names[i]).font(Fonts.sys(14, weight: selected == i ? .semibold : .regular, grow: Fonts.growGrid))
                        .foregroundStyle(disabled ? Ink.faint : (selected == i ? Ink.text : Ink.soft))
                        .lineLimit(1).minimumScaleFactor(0.75)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(selected == i && !disabled ? accent.opacity(0.14) : .clear, in: RoundedRectangle(cornerRadius: 9))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(disabled)
                .accessibilityLabel(spokenPrefix + FW.comma + names[i])
                .accessibilityValue(selected == i ? "已选" : "")
            }
        }
        .padding(3)
        .background(Ink.paper.opacity(0.7), in: RoundedRectangle(cornerRadius: 11))
        .overlay(RoundedRectangle(cornerRadius: 11).stroke(Ink.line, lineWidth: 0.5))
        .opacity(disabled ? 0.6 : 1)
    }
}

/// 结果那一句:读屏照读;变了就播报。
struct ResultLine: View {
    let text: String
    let accent: Color
    var body: some View {
        Text(text).font(Fonts.sys(15.5, grow: Fonts.growGrid)).lineSpacing(5).foregroundStyle(Ink.text)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 12).padding(.vertical, 10)
            .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
            .onChange(of: text) { _, t in UIAccessibility.post(notification: .announcement, argument: t) }
    }
}

func gColor(_ c: String) -> Color { WuxingColor.of(GanzhiRules.wuxingOf(c) ?? "") }

// MARK: 旺相轮下的两说出处

/// 「土旺四季」「六月土旺」两说各自在卡上(rules / schools / cites)找得到的落点:k 里含说法的那几个字;点了去原文。
private struct YuelingSources: View {
    let concept: BasePack.Concept
    let book: BookInfo
    let accent: Color
    var jump: (StudyPack.Loc) -> Void

    private func source(_ r: GanzhiRules.LingRule) -> StudyPack.Loc? {
        let key = MingliTables.lingRuleKey(r)
        let locs = concept.rules.map(\.at) + concept.schools.compactMap(\.at) + concept.cites.map(\.at)
        return locs.first { ($0.k ?? "").contains(key) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            ForEach(Array(MingliTables.lingRules.enumerated()), id: \.offset) { _, lr in line(lr) }
        }
    }

    @ViewBuilder private func line(_ r: GanzhiRules.LingRule) -> some View {
        let name = MingliTables.lingRuleName(r)
        if let at = source(r) {
            let title: String = CrossBook.bookTitle(at.book ?? book.id)
            let quote: String = title + "\u{300C}" + (at.k ?? "") + "\u{300D}"
            let spoken: String = name + FW.comma + "出处" + title + FW.colon + (at.k ?? "")
            Button { jump(at) } label: {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(name).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    Text(quote).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                        .multilineTextAlignment(.leading)
                    Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent)
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(spoken)
            .accessibilityHint("去那里")
        }
    }
}

// MARK: 合冲刑害:天干五合小环 / 支环

/// 合冲刑害卡:天干一面是五合小环,地支一面是支环;支环先开哪几类看卡名(三合卡只开三合……)。
private struct HechongKit: View {
    let concept: BasePack.Concept
    let accent: Color
    let accent2: Color
    let seed: WidgetSeed
    @State private var mode: Int        // 0 天干 · 1 地支

    init(seed: WidgetSeed, concept: BasePack.Concept, accent: Color, accent2: Color) {
        self.seed = seed; self.concept = concept; self.accent = accent; self.accent2 = accent2
        let p = seed.pick ?? ""
        _mode = State(initialValue: GanzhiRules.isGan(p) || (concept.name == "天干五合" && !GanzhiRules.isZhi(p)) ? 0 : 1)
    }

    /// 卡名 → 支环先开的几类。
    static func show(for name: String) -> Set<MingliTables.ZhiRel> {
        switch name {
        case "三合": return [.sanhe]
        case "六合": return [.liuhe]
        case "六冲": return [.chong]
        case "六害": return [.hai]
        case "三刑": return [.xing]
        default: return [.chong, .liuhe, .sanhe]
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            TwoWay(names: ["天干", "地支"], selected: mode, accent: accent, spokenPrefix: "看") { m in withAnimation(KitMotion.fade(0.2)) { mode = m } }
            if mode == 0 {
                GanHeRing(selected: seed.pick.flatMap { GanzhiRules.isGan($0) ? $0 : nil }, accent: accent)
            } else {
                ZhiRing(show: Self.show(for: concept.name), selected: seed.pick.flatMap { GanzhiRules.isZhi($0) ? $0 : nil }, accent: accent, accent2: accent2)
            }
        }
    }
}

// MARK: 卡 → 件(带读十课里直接嵌件,观数第 3 批 §4 第 5 条)

extension BasePack {
    /// 这张卡挂的件,写成一枚图(与阅读页「本章图」同一个 FigKitView):卡的 widget 键(七种)或按卡名挂件的四张底座卡;没有件的 nil。
    func conceptFig(_ id: String) -> StudyPack.Fig? {
        guard let c = concepts[id] else { return nil }
        func f(_ kit: String, _ s: StudyPack.FigState = StudyPack.FigState()) -> StudyPack.Fig { StudyPack.Fig(ch: 0, kit: kit, s: s, why: c.name) }
        if let w = c.widget.flatMap(MingliTables.Kind.init(rawValue:)) {
            switch w {
            case .shishen: return f("shishen")
            case .shengke: return f("wuxing")
            case .yueling: return f("wangxiang")
            case .changsheng: return f("changsheng")
            case .nayin: return f("jiazi")
            case .jieqi: return f("jieqi")
            case .hechong:
                if c.name == "天干五合" { return f("ganhe") }
                let show: [String] = ["三合": ["sanhe"], "六合": ["liuhe"], "六冲": ["chong"], "六害": ["hai"], "三刑": ["xing"]][c.name] ?? ["chong", "liuhe", "sanhe"]
                return f("zhi", StudyPack.FigState(show: show))
            }
        }
        switch KitExtra.forConcept(c.name) {
        case .jiazi: return f("jiazi")
        case .qizhu: return f("qizhu")
        case .canggan: return f("canggan")
        case .sanxing: return f("zhi", StudyPack.FigState(show: ["xing"]))
        case .geju, .tiaohou, nil: return nil
        }
    }
}
