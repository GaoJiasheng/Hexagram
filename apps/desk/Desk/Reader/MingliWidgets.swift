import SwiftUI
import UIKit

// 概念卡里的「拨一拨」:七张小表(规格 docs/desk-reading-spec.md §6.2「底座卡」、§6.3 第 5 条)。表数据全由引擎现算(Model/MingliTables.swift),
// 这里只管排、管点。**小工具都是表,不是算命**:只能选一个干 / 支 / 月 / 五行,出来的是规则对应的那一格;不设输入生辰,
// 不出吉凶强弱。各家不一处给两段开关,两说并陈、看不出谁是默认。
// 格子、五行五色、字号照命例盘(PillarViews.swift)的路子。图形(环、圈、连线)对读屏隐藏,由下面的几行字承担;
// 凡可聚焦的元素点按区不小于 44×44,只起颜色对照作用的图例对读屏隐藏。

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

/// 一张小表:题 + 「出处 ›」、表、卡底一行「表由规则算出，只陈述规则。」。
struct MingliWidget: View {
    let kind: MingliTables.Kind
    let concept: BasePack.Concept
    let book: BookInfo
    let accent: Color
    let seed: WidgetSeed
    var jump: (StudyPack.Loc) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center, spacing: 8) {
                Text(kind.title).font(Fonts.song(18, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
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
            switch kind {
            case .shishen: ShishenTable(seed: seed, accent: accent)
            case .shengke: ShengkeRing(seed: seed, accent: accent)
            case .yueling: YuelingTable(seed: seed, concept: concept, book: book, accent: accent, jump: jump)
            case .changsheng: ChangshengTable(seed: seed, accent: accent)
            case .hechong: HechongTable(seed: seed, accent: accent)
            case .nayin: NayinTable(seed: seed, accent: accent)
            case .jieqi: JieqiTable(seed: seed, accent: accent)
            }
            Text(MingliTables.footnote).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
        .padding(.horizontal, 14).padding(.top, 6).padding(.bottom, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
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

// MARK: 1 · 十神表

struct ShishenTable: View {
    let accent: Color
    @State private var day: String
    @State private var picked: String?

    init(seed: WidgetSeed, accent: Color) {
        self.accent = accent
        let d = seed.pick.flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲"
        _day = State(initialValue: d)
        _picked = State(initialValue: seed.other.flatMap { GanzhiRules.isGan($0) ? $0 : nil })
    }

    var body: some View {
        let groups = MingliTables.shishen(day: day)
        VStack(alignment: .leading, spacing: 12) {
            rowLabel("日主")
            EvenRows {
                ForEach(GanzhiRules.gan, id: \.self) { g in
                    PickCell(text: g, color: gColor(g), selected: g == day, accent: accent, spoken: "日主" + FW.comma + g) {
                        withAnimation(.easeOut(duration: 0.15)) { day = g; picked = nil }
                    }
                }
            }
            VStack(spacing: 6) {
                ForEach(groups, id: \.title) { grp in
                    HStack(spacing: 8) {
                        Text(grp.title).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                            .frame(width: 36, alignment: .leading).accessibilityHidden(true)
                        ForEach(grp.cells, id: \.gan) { c in cell(grp, c) }
                    }
                }
            }
            ResultLine(text: picked.flatMap { MingliTables.shishenSentence(day: day, other: $0) } ?? "点一格\u{FF0C}看这个干对日主\(day)为什么是这一神。", accent: accent)
        }
    }

    private func cell(_ grp: MingliTables.ShishenGroup, _ c: MingliTables.ShishenCell) -> some View {
        let on = picked == c.gan
        return Button {
            withAnimation(.easeOut(duration: 0.15)) { picked = on ? nil : c.gan }
        } label: {
            HStack(spacing: 8) {
                Text(c.gan).font(Fonts.song(24, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(c.wuxing))
                VStack(alignment: .leading, spacing: 1) {
                    Text(c.name).font(Fonts.sys(14.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                    Text(c.gan == day ? "日主自己" : (c.sameYinYang ? "阴阳同" : "阴阳异")).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, minHeight: 50, alignment: .leading)
            .background(on ? accent.opacity(0.16) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(on ? accent.opacity(0.6) : Ink.line, lineWidth: on ? 1.2 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(grp.title + FW.comma + c.gan + FW.comma + c.name)
        .accessibilityValue(on ? "已选" : "")
        .accessibilityHint("说这一神是怎么推出来的")
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 2 · 五行生克环

/// 画圈用:第 i 个点(共 n 个)在圆上的位置,第 0 个在正上方,顺时针。
func ringPoint(_ i: Int, _ n: Int, center c: CGPoint, r: CGFloat) -> CGPoint {
    let a = -Double.pi / 2 + Double(i) * 2 * .pi / Double(n)
    return CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
}
/// 十二地支盘上第 i 支(子 = 0)的位置:子在正下方(北)、卯在左(东)、午在上(南)、酉在右(西)——
/// 与白话十二支盘(DizhiBoard)、网站同一个朝向(概念卡的合冲刑害环此前子在上,两处朝向相反)。
func zhiPoint(_ i: Int, center c: CGPoint, r: CGFloat) -> CGPoint {
    let a = (90.0 + Double(i) * 30) * .pi / 180
    return CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
}
/// 箭头:落在 p,从 q 方向来。
func arrowHead(_ p: CGPoint, from q: CGPoint, len: CGFloat = 8) -> Path {
    let ang = atan2(p.y - q.y, p.x - q.x)
    var path = Path()
    for s in [-1.0, 1.0] {
        let a = ang + .pi - s * 0.42
        path.move(to: p)
        path.addLine(to: CGPoint(x: p.x + len * cos(a), y: p.y + len * sin(a)))
    }
    return path
}
/// 线段两头各缩进 d(不压在圆圈上)。
func trimmed(_ a: CGPoint, _ b: CGPoint, _ d: CGFloat) -> (CGPoint, CGPoint) {
    let dx = b.x - a.x, dy = b.y - a.y, l = max(hypot(dx, dy), 0.001)
    return (CGPoint(x: a.x + dx / l * d, y: a.y + dy / l * d), CGPoint(x: b.x - dx / l * d, y: b.y - dy / l * d))
}

/// 五行生克环。概念卡里的小表用缺省(生克都画、无标签);白话里的交互件(BHWidget wuxing)另给:
/// mode 只画生 / 只画克 / 都画,labels 每行圈外一行小字(中医「肝 · 胆」、十神「印绶 · 生我」),highlight 预先描一圈。
struct ShengkeRing: View {
    enum Mode { case both, sheng, ke }
    let accent: Color
    var mode: Mode = .both
    var labels: [String: String] = [:]
    var highlight: Set<String> = []
    @State private var sel: String?

    init(seed: WidgetSeed, accent: Color, mode: Mode = .both, labels: [String: String] = [:], highlight: Set<String> = []) {
        self.accent = accent
        self.mode = mode
        self.labels = labels
        self.highlight = highlight
        _sel = State(initialValue: seed.pick.flatMap { GanzhiRules.wuxing.contains($0) ? $0 : nil })
    }

    private func shown(_ e: MingliTables.Edge) -> Bool { mode == .both || (mode == .sheng) == (e.kind == .sheng) }
    /// 选中那一行的几条线(按「它生、生它、它克、克它」),只取这张图画的那一种。
    private func lines(_ w: String) -> [(label: String, edge: MingliTables.Edge)] {
        let ls = MingliTables.shengkeLines(w)
        return zip(["它生", "生它", "它克", "克它"], ls).map { ($0, $1) }.filter { shown($0.edge) }
    }

    var body: some View {
        let picked = sel.map(lines) ?? []
        let lit = picked.map(\.edge)
        let pad: CGFloat = labels.isEmpty ? 30 : 64
        VStack(alignment: .leading, spacing: 12) {
            GeometryReader { g in
                let side = min(g.size.width, g.size.height)
                let c = CGPoint(x: g.size.width / 2, y: g.size.height / 2)
                let r = side / 2 - pad
                ZStack {
                    Canvas { ctx, _ in draw(ctx, c: c, r: r, lit: Set(lit)) }
                        .accessibilityHidden(true)
                    ForEach(Array(GanzhiRules.wuxing.enumerated()), id: \.offset) { i, w in
                        if let l = labels[w] { label(l, i, c: c, r: r, width: g.size.width) }
                        node(w).position(ringPoint(i, 5, center: c, r: r))
                    }
                }
            }
            .aspectRatio(1, contentMode: .fit).frame(maxWidth: labels.isEmpty ? 320 : 360)
            .frame(maxWidth: .infinity)
            HStack(spacing: 14) {
                if mode != .ke { legendLine(dashed: false, color: accent, text: "外圈箭头 · 生") }
                if mode != .sheng { legendLine(dashed: false, color: Ink.soft, text: "内里星线 · 克") }
            }
            .frame(maxWidth: .infinity)
            .accessibilityHidden(true)       // 只是线的颜色对照;关系由下面几行字说
            if let s = sel {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(0..<picked.count, id: \.self) { k in
                        let label = picked[k].label, e = picked[k].edge
                        HStack(spacing: 10) {
                            Text(label).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).frame(width: 34, alignment: .leading)
                            edgeText(e)
                        }
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(e.text)
                    }
                }
                .padding(.horizontal, 12).padding(.vertical, 10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
                .onChange(of: s) { _, _ in UIAccessibility.post(notification: .announcement, argument: lit.map(\.text).joined(separator: FW.comma)) }
            } else {
                ResultLine(text: overview, accent: accent)
            }
        }
    }

    /// 圈外的一行小字:左右两行贴在圆圈外侧(向外对齐),上下三行沿半径放在圈外。
    /// 左右两行在窄屏上放不下一行(「印绶 · 生我」六七个字)时,从「 · 」处折成两行,不伸进卡片内边距。
    private func label(_ l: String, _ i: Int, c: CGPoint, r: CGFloat, width: CGFloat) -> some View {
        let p = ringPoint(i, 5, center: c, r: r)
        let cosA = cos(-Double.pi / 2 + Double(i) * 2 * .pi / 5)
        let side = abs(cosA) > 0.8
        let room = width / 2 - abs(p.x - c.x) - 27 - 2
        let est = l.reduce(CGFloat(0)) { $0 + ($1.isASCII || $1 == "·" ? 4 : 10.5) }
        let wrap = side && est > room && l.contains(" · ")
        let shown = wrap ? l.replacingOccurrences(of: " · ", with: "\n") : l
        let t = Text(shown).font(Fonts.sys(10.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            .lineLimit(wrap ? 2 : 1).multilineTextAlignment(cosA > 0 ? .leading : .trailing).fixedSize()
        return Group {
            if side {
                t.frame(width: 120, alignment: cosA > 0 ? .leading : .trailing)
                    .position(x: p.x + (cosA > 0 ? 1 : -1) * (27 + 60), y: p.y)
            } else {
                t.position(ringPoint(i, 5, center: c, r: r + 36))
            }
        }
        .accessibilityHidden(true)
    }

    /// 没选时那一句:这张图画了哪几条线,再一句怎么点。
    private var overview: String {
        let all = MingliTables.allEdges
        let sheng: String = "相生" + FW.colon + all.filter { $0.kind == .sheng }.map(\.text).joined(separator: FW.dun) + "。"
        let ke: String = "相克" + FW.colon + all.filter { $0.kind == .ke }.map(\.text).joined(separator: FW.dun) + "。"
        switch mode {
        case .both: return sheng + "\n" + ke + "\n点一行\u{FF0C}看它生谁、谁生它、它克谁、谁克它。"
        case .sheng: return sheng + "\n点一行\u{FF0C}看它生谁、谁生它。"
        case .ke: return ke + "\n点一行\u{FF0C}看它克谁、谁克它。"
        }
    }

    private func edgeText(_ e: MingliTables.Edge) -> some View {
        HStack(spacing: 0) {
            Text(e.from).foregroundStyle(WuxingColor.of(e.from))
            Text(e.kind == .sheng ? "生" : "克").foregroundStyle(Ink.text)
            Text(e.to).foregroundStyle(WuxingColor.of(e.to))
        }
        .font(Fonts.song(17, bold: true, grow: Fonts.growGrid))
    }

    private func node(_ w: String) -> some View {
        let on = sel == w
        let dim = sel != nil && !on && !lines(sel!).contains { $0.edge.from == w || $0.edge.to == w }
        let ring = highlight.contains(w)
        return Button { withAnimation(.easeOut(duration: 0.15)) { sel = on ? nil : w } } label: {
            Text(w).font(Fonts.song(21, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(w))
                .frame(width: 46, height: 46)
                .background(on ? WuxingColor.of(w).opacity(0.16) : .clear, in: Circle())
                .background(Ink.card, in: Circle())
                .overlay(Circle().stroke(WuxingColor.of(w).opacity(on ? 0.9 : 0.5), lineWidth: on ? 2 : 1))
                .overlay(Circle().stroke(accent.opacity(ring ? 0.7 : 0), style: StrokeStyle(lineWidth: 1.4, dash: [3, 3])).padding(-5))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .opacity(dim ? 0.5 : 1)
        .accessibilityLabel("五行" + FW.comma + w + (labels[w].map { FW.comma + $0 } ?? ""))
        .accessibilityValue(on ? "已选" : "")
    }

    private func draw(_ ctx: GraphicsContext, c: CGPoint, r: CGFloat, lit: Set<MingliTables.Edge>) {
        let nodeR: CGFloat = 27
        let idx = Dictionary(uniqueKeysWithValues: GanzhiRules.wuxing.enumerated().map { ($0.element, $0.offset) })
        for e in MingliTables.allEdges where shown(e) {
            guard let i = idx[e.from], let j = idx[e.to] else { continue }
            let on = lit.contains(e)
            let alpha: Double = lit.isEmpty ? 0.7 : (on ? 1 : 0.2)
            let width: CGFloat = on ? 2.4 : 1.3
            let color = e.kind == .sheng ? accent : Ink.soft
            var path = Path()
            var tail = CGPoint.zero, head = CGPoint.zero
            if e.kind == .sheng {
                // 外圈:沿圆弧从 i 到 j,两头让开圆圈
                let a0 = -Double.pi / 2 + Double(i) * 2 * .pi / 5, a1 = a0 + 2 * .pi / 5
                let d = Double(nodeR + 3) / Double(r)
                let n = 24
                for k in 0...n {
                    let a = a0 + d + (a1 - a0 - 2 * d) * Double(k) / Double(n)
                    let p = CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
                    if k == 0 { path.move(to: p) } else { path.addLine(to: p) }
                    if k == n - 1 { tail = p }
                    if k == n { head = p }
                }
            } else {
                let (p, q) = trimmed(ringPoint(i, 5, center: c, r: r), ringPoint(j, 5, center: c, r: r), nodeR + 3)
                path.move(to: p); path.addLine(to: q)
                tail = p; head = q
            }
            path.addPath(arrowHead(head, from: tail, len: on ? 10 : 8))
            ctx.stroke(path, with: .color(color.opacity(alpha)), style: StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round))
        }
    }
}

func legendLine(dashed: Bool, color: Color, text: String) -> some View {
    HStack(spacing: 5) {
        Rectangle().fill(color).frame(width: 18, height: 1.6)
        Text(text).font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
    }
}

// MARK: 3 · 月令旺相表

private struct YuelingTable: View {
    let concept: BasePack.Concept
    let book: BookInfo
    let accent: Color
    var jump: (StudyPack.Loc) -> Void
    @State private var month: String
    @State private var rule: Int

    init(seed: WidgetSeed, concept: BasePack.Concept, book: BookInfo, accent: Color, jump: @escaping (StudyPack.Loc) -> Void) {
        self.concept = concept; self.book = book; self.accent = accent; self.jump = jump
        _month = State(initialValue: seed.pick.flatMap { GanzhiRules.isZhi($0) ? $0 : nil } ?? "寅")
        _rule = State(initialValue: min(max(seed.rule ?? 0, 0), 1))
    }

    /// 这一说在卡上(rules / schools / cites)找得到的落点:k 里含说法的那几个字。
    private func source(_ r: GanzhiRules.LingRule) -> StudyPack.Loc? {
        let key = MingliTables.lingRuleKey(r)
        let locs = concept.rules.map(\.at) + concept.schools.compactMap(\.at) + concept.cites.map(\.at)
        return locs.first { ($0.k ?? "").contains(key) }
    }

    var body: some View {
        let r = MingliTables.lingRules[rule]
        let cells = MingliTables.wangxiang(month: month, rule: r)
        let ling = GanzhiRules.lingWuxing(monthZhi: month, rule: r) ?? ""
        let mname = MingliTables.monthName(month) ?? ""
        VStack(alignment: .leading, spacing: 12) {
            rowLabel("月")
            EvenRows(minItem: 50) {
                ForEach(MingliTables.monthOrder, id: \.self) { z in
                    PickCell(text: z, sub: MingliTables.monthName(z), color: gColor(z), selected: z == month, accent: accent,
                             spoken: "月" + FW.comma + z + "月" + FW.comma + (MingliTables.monthName(z) ?? ""), size: 19) {
                        withAnimation(.easeOut(duration: 0.15)) { month = z }
                    }
                }
            }
            TwoWay(names: MingliTables.lingRules.map(MingliTables.lingRuleName), selected: rule, accent: accent, spokenPrefix: "当令怎么定") { rule = $0 }
            VStack(alignment: .leading, spacing: 2) {
                ForEach(Array(MingliTables.lingRules.enumerated()), id: \.offset) { _, lr in sourceLine(lr) }
            }
            HStack(spacing: 6) {
                ForEach(cells, id: \.wuxing) { c in
                    let on = c.state == "旺"
                    VStack(spacing: 2) {
                        Text(c.wuxing).font(Fonts.song(20, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(c.wuxing))
                        Text(c.state).font(Fonts.sys(16, weight: on ? .bold : .medium, grow: Fonts.growGrid)).foregroundStyle(on ? accent : Ink.soft)
                    }
                    .frame(maxWidth: .infinity, minHeight: 58)
                    .background(on ? accent.opacity(0.13) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 9))
                    .overlay(RoundedRectangle(cornerRadius: 9).stroke(on ? accent.opacity(0.55) : Ink.line, lineWidth: on ? 1.2 : 0.5))
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(month)月\u{FF08}\(mname)\u{FF09}\(ling)当令" + FW.colon + cells.map { $0.wuxing + $0.state }.joined(separator: FW.comma) + "。")
            if MingliTables.lingRuleUnstated(month, r) {
                Text("此说于辰戌丑三月未明言\u{FF0C}这里按春、秋、冬三季排").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            }
            ResultLine(text: "\(month)月\u{FF08}\(mname)\u{FF09}\(ling)当令\u{FF1A}当令者旺\u{FF0C}令所生者相\u{FF0C}生令者休\u{FF0C}克令者囚\u{FF0C}令所克者死。", accent: accent)
        }
    }

    @ViewBuilder private func sourceLine(_ r: GanzhiRules.LingRule) -> some View {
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
        } else {
            Text(name).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
    }
}

// MARK: 4 · 十二长生表

private struct ChangshengTable: View {
    let accent: Color
    @State private var gan: String
    @State private var rule: Int

    init(seed: WidgetSeed, accent: Color) {
        self.accent = accent
        _gan = State(initialValue: seed.pick.flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲")
        _rule = State(initialValue: min(max(seed.rule ?? 0, 0), 1))
    }

    var body: some View {
        let differ = MingliTables.changshengRulesDiffer(gan)
        let r = MingliTables.changshengRules[differ ? rule : 0]
        let row = MingliTables.changsheng(gan, rule: r)
        VStack(alignment: .leading, spacing: 12) {
            rowLabel("天干")
            EvenRows {
                ForEach(GanzhiRules.gan, id: \.self) { g in
                    PickCell(text: g, color: gColor(g), selected: g == gan, accent: accent, spoken: "天干" + FW.comma + g) {
                        withAnimation(.easeOut(duration: 0.15)) { gan = g }
                    }
                }
            }
            TwoWay(names: MingliTables.changshengRules.map(MingliTables.changshengRuleName), selected: differ ? rule : 0, disabled: !differ,
                   accent: accent, spokenPrefix: "阴干怎么排") { rule = $0 }
            Text(note(differ)).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            EvenRows(minItem: 50) {
                ForEach(row, id: \.zhi) { c in
                    let mark = MingliTables.changshengMarked.contains(c.stage)
                    VStack(spacing: 1) {
                        Text(c.zhi).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(c.zhi))
                        Text(c.stage).font(Fonts.sys(13, weight: mark ? .bold : .regular, grow: Fonts.growGrid)).foregroundStyle(mark ? accent : Ink.soft)
                            .lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .background(mark ? accent.opacity(0.11) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 9))
                    .overlay(RoundedRectangle(cornerRadius: 9).stroke(mark ? accent.opacity(0.45) : Ink.line, lineWidth: mark ? 1 : 0.5))
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(spokenRow(row, differ ? r : nil))
        }
    }

    /// 读屏念整张:「乙，依阳顺阴逆：子，病；丑，衰；……」。
    private func spokenRow(_ row: [MingliTables.ChangshengCell], _ r: GanzhiRules.ChangshengRule?) -> String {
        let head: String = gan + (r.map { FW.comma + "依" + MingliTables.changshengRuleName($0) } ?? "")
        let cells: [String] = row.map { $0.zhi + FW.comma + $0.stage }
        return head + FW.colon + cells.joined(separator: FW.semi) + "。"
    }

    /// 开关旁那行:阳干两说相同;阴干两说各从哪支起、顺逆。
    private func note(_ differ: Bool) -> String {
        guard differ else {
            let s = MingliTables.changshengStart(gan, rule: .yangShunYinNi)
            return "阳干两说相同" + (s.map { FW.comma + gan + "长生在" + $0.zhi + FW.comma + "顺行" } ?? "") + "。"
        }
        let parts = MingliTables.changshengRules.compactMap { r -> String? in
            MingliTables.changshengStart(gan, rule: r).map { MingliTables.changshengRuleName(r) + FW.colon + gan + "长生在" + $0.zhi + FW.comma + ($0.forward ? "顺行" : "逆行") }
        }
        return "阴干两说不同" + FW.colon + parts.joined(separator: FW.semi) + "。"
    }
}

// MARK: 5 · 合冲刑害表

private struct HechongTable: View {
    let accent: Color
    @State private var mode: Int        // 0 天干 · 1 地支
    @State private var gan: String
    @State private var zhi: String

    init(seed: WidgetSeed, accent: Color) {
        self.accent = accent
        let p = seed.pick ?? ""
        _mode = State(initialValue: GanzhiRules.isGan(p) ? 0 : 1)
        _gan = State(initialValue: GanzhiRules.isGan(p) ? p : "甲")
        _zhi = State(initialValue: GanzhiRules.isZhi(p) ? p : "子")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            TwoWay(names: ["天干", "地支"], selected: mode, accent: accent, spokenPrefix: "看") { mode = $0 }
            if mode == 0 { ganPart } else { zhiPart }
        }
    }

    /// 「甲与己五合，化土」。
    static func heSpoken(_ g: String) -> String {
        guard let h = MingliTables.ganHe(g) else { return g }
        let a: String = g + "与" + h.partner + "五合"
        return a + FW.comma + "化" + h.hua
    }

    private var ganPart: some View {
        VStack(alignment: .leading, spacing: 12) {
            rowLabel("天干")
            EvenRows {
                ForEach(GanzhiRules.gan, id: \.self) { g in
                    PickCell(text: g, color: gColor(g), selected: g == gan, accent: accent, spoken: "天干" + FW.comma + g) {
                        withAnimation(.easeOut(duration: 0.15)) { gan = g }
                    }
                }
            }
            if let h = MingliTables.ganHe(gan) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(gan).foregroundStyle(gColor(gan))
                    Text("合").foregroundStyle(Ink.soft)
                    Text(h.partner).foregroundStyle(gColor(h.partner))
                    Text("\u{FF0C}化").foregroundStyle(Ink.soft)
                    Text(h.hua).foregroundStyle(WuxingColor.of(h.hua))
                }
                .font(Fonts.song(22, bold: true, grow: Fonts.growGrid))
                .padding(.horizontal, 12).padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Self.heSpoken(gan))
                .onChange(of: gan) { _, g in UIAccessibility.post(notification: .announcement, argument: Self.heSpoken(g)) }
                // 五合全表,选中的那一对加重
                HStack(spacing: 6) {
                    ForEach(GanzhiRules.ganHe, id: \.hua) { p in
                        let on = p.pair.contains(gan)
                        VStack(spacing: 1) {
                            Text(p.pair.joined()).font(Fonts.song(15, bold: true, grow: Fonts.growGrid)).foregroundStyle(on ? Ink.text : Ink.soft)
                            Text("化" + p.hua).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(on ? WuxingColor.of(p.hua) : Ink.faint)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 6)
                        .background(on ? accent.opacity(0.12) : .clear, in: RoundedRectangle(cornerRadius: 8))
                    }
                }
                .accessibilityHidden(true)      // 上面一句已说了这一对;全表只是对照
            }
        }
    }

    private var zhiPart: some View {
        let rel = MingliTables.zhiRelations(zhi)
        let lines = rel.map(MingliTables.zhiLines) ?? []
        return VStack(alignment: .leading, spacing: 12) {
            GeometryReader { g in
                let side = min(g.size.width, g.size.height)
                let c = CGPoint(x: g.size.width / 2, y: g.size.height / 2)
                let r = side / 2 - 26
                ZStack {
                    Canvas { ctx, _ in if let rel { draw(ctx, rel, c: c, r: r) } }
                        .accessibilityHidden(true)
                    ForEach(Array(GanzhiRules.zhi.enumerated()), id: \.offset) { i, z in
                        node(z, rel).position(zhiPoint(i, center: c, r: r))
                            .accessibilitySortPriority(Double(12 - i))
                    }
                }
            }
            .aspectRatio(1, contentMode: .fit).frame(maxWidth: 340)      // 先定方再限宽:反过来写,宽屏上限了宽、高仍按整宽取方,环被拉得很高
            .frame(maxWidth: .infinity)
            ChipFlow(spacing: 12) {
                legend("合", .solid)
                legend("冲", .double)
                legend("刑", .dotted)
                legend("害", .dashed)
                HStack(spacing: 5) {
                    Circle().stroke(accent.opacity(0.7), lineWidth: 1.2).frame(width: 12, height: 12)
                    Text("会").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                }
            }
            .frame(maxWidth: .infinity)
            .accessibilityHidden(true)      // 线型的对照;关系由下面逐行的字说
            VStack(alignment: .leading, spacing: 4) {
                ForEach(lines, id: \.label) { l in
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text(l.label).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).frame(width: 34, alignment: .leading)
                        Text(l.text).font(Fonts.song(16.5, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 0)
                    }
                    .frame(minHeight: 28)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(zhi + l.label + FW.colon + l.text)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
            .onChange(of: zhi) { _, z in
                if let r = MingliTables.zhiRelations(z) {
                    UIAccessibility.post(notification: .announcement, argument: MingliTables.zhiLines(r).map { $0.label + FW.colon + $0.text }.joined(separator: FW.semi))
                }
            }
        }
    }

    private enum LineStyle { case solid, double, dotted, dashed }
    private func stroke(_ s: LineStyle, on: Bool = true) -> StrokeStyle {
        switch s {
        case .solid, .double: return StrokeStyle(lineWidth: 1.8, lineCap: .round)
        case .dotted: return StrokeStyle(lineWidth: 2.2, lineCap: .round, dash: [0.1, 5])
        case .dashed: return StrokeStyle(lineWidth: 1.8, lineCap: .butt, dash: [7, 4])
        }
    }
    private func legend(_ t: String, _ s: LineStyle) -> some View {
        HStack(spacing: 5) {
            Canvas { ctx, size in
                let y = size.height / 2
                for dy in (s == .double ? [-2.2, 2.2] : [0.0]) {
                    var p = Path(); p.move(to: CGPoint(x: 1, y: y + dy)); p.addLine(to: CGPoint(x: size.width - 1, y: y + dy))
                    ctx.stroke(p, with: .color(accent), style: stroke(s))
                }
            }
            .frame(width: 26, height: 10)
            Text(t).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        }
    }

    private func node(_ z: String, _ rel: MingliTables.ZhiRelations?) -> some View {
        let on = z == zhi
        let related: Bool = {
            guard let rel, !on else { return false }
            return rel.liuhe?.partner == z || rel.sanhe?.others.contains(z) == true || rel.sanhui?.others.contains(z) == true
                || rel.chong == z || rel.xing?.others.contains(z) == true || rel.hai == z
        }()
        return Button { withAnimation(.easeOut(duration: 0.15)) { zhi = z } } label: {
            Text(z).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(z))
                .frame(width: 44, height: 44)
                .background(on ? accent.opacity(0.18) : .clear, in: Circle())
                .background(Ink.card, in: Circle())      // 连线从这一支的圆心画出:底下垫实色,线不透出来
                .overlay(Circle().stroke(on ? accent.opacity(0.85) : (related ? accent.opacity(0.4) : Ink.line), lineWidth: on ? 2 : 1))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .opacity(on || related ? 1 : 0.55)
        .accessibilityLabel("地支" + FW.comma + z)
        .accessibilityValue(on ? "已选" : "")
    }

    private func draw(_ ctx: GraphicsContext, _ rel: MingliTables.ZhiRelations, c: CGPoint, r: CGFloat) {
        let idx = Dictionary(uniqueKeysWithValues: GanzhiRules.zhi.enumerated().map { ($0.element, $0.offset) })
        guard let i0 = idx[rel.zhi] else { return }
        let p0 = zhiPoint(i0, center: c, r: r)
        // 连线:六合、三合实线;冲双线;刑点线;害虚线。同一对上有两种关系的,各自往旁边让一点
        var links: [(String, LineStyle)] = []
        if let l = rel.liuhe { links.append((l.partner, .solid)) }
        for o in rel.sanhe?.others ?? [] { links.append((o, .solid)) }
        if let o = rel.chong { links.append((o, .double)) }
        for o in rel.xing?.others ?? [] { links.append((o, .dotted)) }
        if let o = rel.hai { links.append((o, .dashed)) }
        let color = accent.opacity(0.85)
        for (k, link) in links.enumerated() {
            guard let j = idx[link.0] else { continue }
            let same = links.enumerated().filter { $0.element.0 == link.0 }.map(\.offset)
            let shift = CGFloat((same.firstIndex(of: k) ?? 0)) * 6 - CGFloat(same.count - 1) * 3
            let (a, b) = trimmed(p0, zhiPoint(j, center: c, r: r), 24)
            let dx = b.x - a.x, dy = b.y - a.y, l = max(hypot(dx, dy), 0.001)
            let nx = -dy / l, ny = dx / l
            for dd in (link.1 == .double ? [-2.2, 2.2] : [0.0]) {
                let o = shift + CGFloat(dd)
                var p = Path()
                p.move(to: CGPoint(x: a.x + nx * o, y: a.y + ny * o))
                p.addLine(to: CGPoint(x: b.x + nx * o, y: b.y + ny * o))
                ctx.stroke(p, with: .color(color), style: stroke(link.1))
            }
        }
        // 三会:圈出同方另两支;自刑:选中的那支外面一圈点线
        for o in rel.sanhui?.others ?? [] {
            guard let j = idx[o] else { continue }
            let p = zhiPoint(j, center: c, r: r)
            ctx.stroke(Path(ellipseIn: CGRect(x: p.x - 27, y: p.y - 27, width: 54, height: 54)), with: .color(accent.opacity(0.7)), lineWidth: 1.2)
        }
        if rel.xing?.isSelf == true {
            ctx.stroke(Path(ellipseIn: CGRect(x: p0.x - 28, y: p0.y - 28, width: 56, height: 56)), with: .color(color), style: stroke(.dotted))
        }
    }
}

// MARK: 6 · 六十甲子纳音表

private struct NayinTable: View {
    let accent: Color
    @State private var filter: String?
    @State private var sel: Int?

    init(seed: WidgetSeed, accent: Color) {
        self.accent = accent
        let p = seed.pick ?? ""
        _sel = State(initialValue: GanzhiRules.jiaziIndex(p).map { $0 / 2 })
        _filter = State(initialValue: GanzhiRules.wuxing.contains(p) ? p : nil)
    }

    var body: some View {
        let groups = MingliTables.nayinGroups
        VStack(alignment: .leading, spacing: 12) {
            rowLabel("按纳音五行筛")
            EvenRows {
                ForEach(GanzhiRules.wuxing, id: \.self) { w in
                    PickCell(text: w, color: WuxingColor.of(w), selected: filter == w, accent: accent, spoken: "纳音属" + w, size: 18) {
                        withAnimation(.easeOut(duration: 0.15)) { filter = filter == w ? nil : w }
                    }
                }
            }
            VStack(alignment: .leading, spacing: 6) {
                ForEach(Array(MingliTables.nayinXun.enumerated()), id: \.offset) { xi, xun in
                    EvenRows(spacing: 5, minItem: 62) {
                        ForEach(xun, id: \.index) { g in block(g) }
                    }
                    .accessibilityElement(children: .contain)
                    .accessibilityLabel((xun.first?.pair.first ?? "") + "旬")
                    if xi < 5 { Color.clear.frame(height: 1).accessibilityHidden(true) }
                }
            }
            ResultLine(text: sel.flatMap { groups[safe: $0]?.sentence }
                       ?? (filter.map { f in "纳音属\(f)的\(groups.filter { $0.wuxing == f }.count)组已加重\u{FF0C}点一组看它的名字。" } ?? "六十甲子两两一组\u{FF0C}共三十个纳音名\u{FF1B}点一组看它属哪一行。"),
                       accent: accent)
        }
    }

    private func block(_ g: MingliTables.NayinGroup) -> some View {
        let on = sel == g.index
        let hit = filter.map { $0 == g.wuxing }
        return Button { withAnimation(.easeOut(duration: 0.15)) { sel = on ? nil : g.index } } label: {
            VStack(spacing: 1) {
                Text(g.pair.joined()).font(Fonts.song(14.5, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.7)
                Text(g.name).font(Fonts.sys(12, weight: hit == true ? .bold : .medium, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(g.wuxing))
                    .lineLimit(1).minimumScaleFactor(0.7)
            }
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(on ? accent.opacity(0.18) : (hit == true ? WuxingColor.of(g.wuxing).opacity(0.12) : Ink.paper.opacity(0.6)), in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(on ? accent.opacity(0.7) : (hit == true ? WuxingColor.of(g.wuxing).opacity(0.6) : Ink.line),
                                                              lineWidth: on || hit == true ? 1.2 : 0.5))
            .opacity(hit == false ? 0.35 : 1)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(g.pair.joined(separator: FW.dun) + FW.comma + g.name)
        .accessibilityValue(on ? "已选" : (hit == true ? "属" + g.wuxing + FW.comma + "已加重" : ""))
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 7 · 节气月令表

private struct JieqiTable: View {
    let accent: Color
    @State private var year: Int?      // 年干五组的第几组

    init(seed: WidgetSeed, accent: Color) {
        self.accent = accent
        _year = State(initialValue: seed.pick.flatMap { p in MingliTables.yearGanGroups.firstIndex { $0.contains(p) } })
    }

    var body: some View {
        let yg = year.map { MingliTables.yearGanGroups[$0][0] }
        let rows = MingliTables.jieqi(yearGan: yg)
        VStack(alignment: .leading, spacing: 12) {
            rowLabel("年干")
            EvenRows {
                ForEach(Array(MingliTables.yearGanGroups.enumerated()), id: \.offset) { i, pair in
                    PickCell(text: pair.joined(), selected: year == i, accent: accent, spoken: "年干" + FW.comma + pair.joined(separator: "或"), size: 17) {
                        withAnimation(.easeOut(duration: 0.15)) { year = year == i ? nil : i }
                    }
                }
            }
            VStack(spacing: 0) {
                HStack(spacing: 0) {
                    head("月支"); head("俗称"); head("起于"); head(yg == nil ? "" : "月干支")
                }
                .padding(.bottom, 4)
                .accessibilityHidden(true)
                ForEach(rows, id: \.zhi) { r in
                    HStack(spacing: 0) {
                        Text(r.zhi + "月").font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(r.zhi)).frame(maxWidth: .infinity, alignment: .leading)
                        Text(r.monthName).font(Fonts.sys(14, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).frame(maxWidth: .infinity, alignment: .leading)
                        Text(r.jie).font(Fonts.song(16, grow: Fonts.growGrid)).foregroundStyle(Ink.text).frame(maxWidth: .infinity, alignment: .leading)
                        Group {
                            if let gz = r.monthGanzhi {
                                HStack(spacing: 0) {
                                    Text(String(gz.prefix(1))).foregroundStyle(gColor(String(gz.prefix(1))))
                                    Text(String(gz.suffix(1))).foregroundStyle(gColor(String(gz.suffix(1))))
                                }
                                .font(Fonts.song(17, bold: true, grow: Fonts.growGrid))
                            } else { Text("") }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .frame(minHeight: 44)
                    .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(spokenRow(r))
                }
            }
            Text("年干定月干\u{FF0C}旧称五虎遁" + yearNote(rows))
                .font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            Text("只列十二个「节」\u{FF0C}中气不列。").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
    }

    private func spokenRow(_ r: MingliTables.JieqiRow) -> String {
        let a: String = r.zhi + "月" + FW.comma + r.monthName + FW.comma + r.jie + "起"
        guard let gz = r.monthGanzhi else { return a }
        return a + FW.comma + "月干支" + gz
    }

    /// 「；甲、己年正月起丙寅」或「；选一组年干，补出各月的月干」。
    private func yearNote(_ rows: [MingliTables.JieqiRow]) -> String {
        guard let y = year, let first = rows.first?.monthGanzhi else { return "\u{FF1B}选一组年干\u{FF0C}补出各月的月干。" }
        return "\u{FF1B}" + MingliTables.yearGanGroups[y].joined(separator: FW.dun) + "年正月起" + first + "。"
    }

    private func head(_ t: String) -> some View {
        Text(t).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).frame(maxWidth: .infinity, alignment: .leading)
    }
}
