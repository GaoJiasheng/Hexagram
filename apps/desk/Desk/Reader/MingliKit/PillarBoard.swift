import SwiftUI
import UIKit

/// 命例盘 2.0 的盘面(规格 docs/desk-mingli-interactive-design.md §3;底座件库 §2 的一件,四处复用:命例盘、白话四柱图、走读、概念卡)。
/// 四柱四栏:天干、地支,下挂藏干;顶上一排分层开关(十神 · 藏干 · 长生 · 纳音 · 旬空 · 关系线)。
/// 关系画出来:天干五合 = 干与干之间往上拱的弧;地支的冲合刑害 = 支与支之间往下拱的弧(冲实线、合双线、害虚线、刑带箭头),
/// 三合三会 = 三支垂下来汇成一道梳;通根 = 天干到同类藏干的细线。叠在一起的按跨度分层,层与层错开 14 点。
/// 盘下五行计数条(可连藏干,本中余气 3 : 2 : 1 分一支)、大运时间条(原书列了才有:点一步 → 那一步作第五栏,与原局的关系画出来、原局对应格微亮)。
/// 轻点一格 / 一条线的小签 = 详情小卡;不用长按。**只排结构,不作断语。**
struct PillarBoard: View {
    enum Layer: String, CaseIterable, Hashable {
        case shishen, canggan, changsheng, nayin, kong, lines
        var label: String {
            switch self { case .shishen: return "十神"; case .canggan: return "藏干"; case .changsheng: return "长生"; case .nayin: return "纳音"; case .kong: return "旬空"; case .lines: return "关系线" }
        }
    }
    /// 外面要盘上亮的东西:评语里点的那条说法(画哪几条线、亮哪几格、缺哪几个字),或走读这一步的字。
    struct Lit: Equatable {
        var rels: [PillarRel] = []
        var cells: [PillarCell] = []
        var note: String? = nil
    }

    let chart: GanzhiRules.Chart
    let accent: Color
    var accent2: Color? = nil
    /// 原书所列大运(没有就不出时间条)。
    var dayun: [String] = []
    /// 外面给的亮(评语联动、走读、白话图注点名的字)。
    var lit: Lit? = nil
    /// 盘上一枚枚亮的字(白话图注点名的、走读这一步的):干、支同字的都亮。
    var focus: Set<String> = []
    /// focus 亮的字之外的淡下去(走读要;白话图注只点名、不淡别的字)。
    var focusDims = true
    var showToggles = true
    /// 「先想一下」时点盘上的字作答(只收八个正字,藏干照旧说明);nil = 平时。
    var answer: ((String) -> Void)? = nil
    /// 点过、不是答案的字(画一道淡叉线)。
    var missed: Set<String> = []

    /// 一步步拆时的紧凑盘:不出开关、计数条、大运条与说明;关系线只画亮着的几个字之间的。
    var compact = false

    @State private var layers: Set<Layer>
    @State private var picked: PillarCell?
    @State private var pickedRel: PillarRel?
    @State private var yun: Int?
    @State private var cangCount = false
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }
    private var a2: Color { accent2 ?? accent }

    init(chart: GanzhiRules.Chart, accent: Color, accent2: Color? = nil, dayun: [String] = [], lit: Lit? = nil, focus: Set<String> = [],
         layers: Set<Layer> = [.shishen, .canggan, .lines], focusDims: Bool = true, showToggles: Bool = true, picked: PillarCell? = nil, yun: Int? = nil,
         answer: ((String) -> Void)? = nil, missed: Set<String> = [], compact: Bool = false) {
        self.answer = answer; self.missed = missed; self.compact = compact
        self.chart = chart; self.accent = accent; self.accent2 = accent2; self.dayun = dayun.filter(GanzhiRules.isValidGanZhi)
        self.lit = lit; self.focus = focus; self.focusDims = focusDims; self.showToggles = showToggles
        _layers = State(initialValue: layers)
        _picked = State(initialValue: picked)
        _yun = State(initialValue: yun.flatMap { dayun.indices.contains($0) ? $0 : nil })
    }

    private var yunGZ: String? { yun.flatMap { dayun[safe: $0] } }
    private var natalRels: [PillarRel] { PillarRelations.all(chart) }
    private var yunRels: [PillarRel] { yunGZ.map { PillarRelations.withDayun(chart, $0) } ?? [] }

    /// 盘上要画的线:关系线层开着时画原局全部(通根细线另算)+ 大运那一步;评语点的那条总是画。
    private var drawn: [PillarRel] {
        if compact { let f = Set(focusCells); return natalRels.filter { !f.isEmpty && Set($0.cells).isSubset(of: f) } }
        var out: [PillarRel] = layers.contains(.lines) ? natalRels : []
        out += yunRels
        for r in litRels where !out.contains(r) { out.append(r) }
        return out
    }
    /// 评语点的关系落成盘上的线:原局里已有同类、同几格的(「亥卯未全」= 原局的亥卯未木局)就用原局那一条,不重画一道。
    private var litRels: [PillarRel] {
        let all = PillarRelations.all(chart) + yunRels
        return (lit?.rels ?? []).map { r in all.first { $0.kind == r.kind && Set($0.cells) == Set(r.cells) } ?? r }
    }
    /// 强调的线:评语点的;选了大运时是那一步的;选了一条线的小签时是它;都没有时全部照常。
    private var strong: Set<PillarRel>? {
        if let r = pickedRel { return [r] }
        if let l = lit, !l.rels.isEmpty { return Set(litRels) }
        if yun != nil { return Set(yunRels) }
        return nil
    }
    /// 亮的格(其余淡下去):评语 / 走读给的;选了大运时原局里与它相关的格「微亮」(不淡别的)。
    private var litCells: Set<PillarCell>? {
        if let l = lit, !l.cells.isEmpty { return Set(l.cells) }
        if !focus.isEmpty { return Set(focusCells) }
        return nil
    }
    private var focusCells: [PillarCell] {
        var out: [PillarCell] = []
        for (i, p) in chart.pillars.enumerated() {
            if focus.contains(p.gan.char) { out.append(.gan(i)) }
            if focus.contains(p.zhi.char) { out.append(.zhi(i)) }
        }
        // 只在藏干里的(甲藏在寅里):亮那个藏干
        for f in focus where !out.contains(where: { BoardText.char($0, chart: chart, yun: nil) == f }) {
            for (i, p) in chart.pillars.enumerated() { for (j, cg) in p.cangGan.enumerated() where cg.char == f { out.append(.cang(i, j)) } }
        }
        return out
    }
    private var warmCells: Set<PillarCell> { Set(yunRels.flatMap(\.cells).filter { if case .gan(4) = $0 { return false }; if case .zhi(4) = $0 { return false }; return true }) }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if showToggles && !compact { toggles }
            board
            if let n = lit?.note {
                Text(n).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                    .transition(.opacity)
            }
            if layers.contains(.kong) { kongRow }
            if !compact { countBar }
            if !dayun.isEmpty && !compact { dayunStrip }
            if !compact || picked != nil || pickedRel != nil { KitDetail(data: detail, hint: "轻点一个字\u{FF0C}看它是怎么来的\u{FF1B}点线上的小签\u{FF0C}看那条关系。", accent: accent) }
        }
        .animation(KitMotion.anim(reduce, 0.3), value: lit)
        .animation(KitMotion.anim(reduce, 0.3), value: yun)
        .animation(KitMotion.fade(0.2), value: layers)
    }

    private var detail: KitDetailData? {
        if let r = pickedRel { return BoardText.relation(r, chart: chart, yun: yunGZ) }
        if let c = picked { return BoardText.cell(c, chart: chart, yun: yunGZ, rels: drawn + PillarRelations.tongen(chart)) }
        if let y = yun, let gz = yunGZ { return BoardText.yun(gz, index: y, chart: chart, rels: yunRels) }
        return nil
    }

    // MARK: 开关

    private var toggles: some View {
        ChipFlow(spacing: 6) {
            ForEach(Layer.allCases, id: \.self) { l in
                KitChip(label: l.label, spoken: "盘上显示" + l.label, isOn: layers.contains(l), accent: accent, swatch: { swatch(l) }) {
                    if layers.contains(l) { layers.remove(l) } else { layers.insert(l) }
                }
            }
        }
    }
    @ViewBuilder private func swatch(_ l: Layer) -> some View {
        switch l {
        case .lines:
            Canvas { ctx, size in
                var p = Path(); p.move(to: CGPoint(x: 1, y: 2)); p.addQuadCurve(to: CGPoint(x: size.width - 1, y: 2), control: CGPoint(x: size.width / 2, y: size.height + 6))
                ctx.stroke(p, with: .color(accent), lineWidth: 1.6)
            }
        case .kong: Text("空").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent)
        case .shishen: Text("官").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        case .canggan: Text("藏").font(Fonts.song(10, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        case .changsheng: Text("旺").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        case .nayin: Text("音").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        }
    }

    // MARK: 盘

    /// 各条线的层(跨度小的在内层;同一层的不交叠)。
    private func levels(_ rs: [PillarRel], gan: Bool) -> [PillarRel: Int] {
        let mine = rs.filter { r in gan ? r.kind.isGan : (!r.kind.isGan && r.kind != .tongen && r.kind != .tou) }
        func span(_ r: PillarRel) -> (Int, Int) {
            let cols = r.cells.map(Self.col)
            return (cols.min() ?? 0, cols.max() ?? 0)
        }
        var out: [PillarRel: Int] = [:]
        var placed: [(Int, Int, Int)] = []
        for r in mine.sorted(by: { let a = span($0), b = span($1); return (a.1 - a.0, a.0) < (b.1 - b.0, b.0) }) {
            let (lo, hi) = span(r)
            var lv = 0
            while placed.contains(where: { $0.2 == lv && $0.0 < hi && lo < $0.1 || ($0.2 == lv && $0.0 == lo && $0.1 == hi) }) { lv += 1 }
            placed.append((lo, hi, lv))
            out[r] = lv
        }
        return out
    }
    static func col(_ c: PillarCell) -> Int { switch c { case .gan(let i), .zhi(let i), .cang(let i, _): return i } }
    private static let laneStep: CGFloat = 18
    private func laneH(_ lv: [PillarRel: Int]) -> CGFloat { lv.isEmpty ? 6 : CGFloat((lv.values.max() ?? 0) + 1) * Self.laneStep + 14 }

    private var board: some View {
        let rs = drawn
        let gl = levels(rs, gan: true), zl = levels(rs, gan: false)
        // 通根细线:平时只画日主的(满盘都画会交叉成一团);点了哪一干画哪一干的;评语点的通根 / 透照画
        let rootsOf: (PillarCell) -> [PillarRel] = { g in PillarRelations.tongen(chart).filter { $0.cells[0] == g } }
        var roots: [PillarRel] = lit?.rels.filter { $0.kind == .tongen || $0.kind == .tou } ?? []
        if layers.contains(.lines), roots.isEmpty, !compact {
            if let p = picked, case .gan(let i) = p, i < 4 { roots = rootsOf(p) } else { roots = rootsOf(.gan(2)) }
        }
        let n = yunGZ == nil ? 4 : 5
        return HStack(alignment: .top, spacing: 0) {
            ForEach(0..<n, id: \.self) { i in
                column(i, ganLane: laneH(gl), zhiLane: laneH(zl))
                    .transition(.opacity.combined(with: .move(edge: .trailing)))
            }
        }
        .padding(.vertical, 10).padding(.horizontal, 4)
        .backgroundPreferenceValue(BoardAnchors.self) { anchors in
            GeometryReader { g in
                Canvas { ctx, _ in
                    var rects: [PillarCell: CGRect] = [:]
                    for (k, a) in anchors { rects[k] = g[a] }
                    drawLines(ctx, rects: rects, rels: rs, roots: roots, gl: gl, zl: zl)
                }
            }
            .accessibilityHidden(true)
        }
        .overlayPreferenceValue(BoardAnchors.self) { anchors in
            GeometryReader { g in
                let rects = Dictionary(uniqueKeysWithValues: anchors.map { ($0.key, g[$0.value]) })
                let pos = tagPositions(rs, rects: rects, gl: gl, zl: zl)
                ZStack { ForEach(Array(rs.enumerated()), id: \.offset) { _, r in relTag(r, rects: rects, gl: gl, zl: zl, at: pos[r]) } }
            }
        }
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
    }

    private func column(_ i: Int, ganLane: CGFloat, zhiLane: CGFloat) -> some View {
        let isYun = i == 4
        let gz = isYun ? (yunGZ ?? "甲子") : chart.pillars[i].ganzhi
        let g = String(gz.prefix(1)), z = String(gz.suffix(1))
        let label = isYun ? "运" + "\u{00B7}" + "\((yun ?? 0) + 1)" : PillarCase.pillarLabels[i]
        let ss = i == 2 ? "日主" : (GanzhiRules.shishen(day: chart.dayGan, other: g) ?? "")
        return VStack(spacing: 4) {
            Text(label).font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(isYun ? a2 : Ink.faint).lineLimit(1)
                .accessibilityHidden(true)
            if layers.contains(.shishen) {
                Text(ss).font(Fonts.sys(12, weight: i == 2 ? .semibold : .medium, grow: Fonts.growGrid)).foregroundStyle(i == 2 ? accent : Ink.soft)
                    .lineLimit(1).minimumScaleFactor(0.75).accessibilityHidden(true)
            }
            Color.clear.frame(height: ganLane)
            charCell(.gan(i), g, spoken: (isYun ? "大运天干" : GanzhiRules.pillarNames[i] + "干") + g + FW.comma + ss)
            charCell(.zhi(i), z, spoken: (isYun ? "大运地支" : GanzhiRules.pillarNames[i] + "支") + z)
            Color.clear.frame(height: zhiLane)
            if layers.contains(.changsheng) {
                Text(GanzhiRules.changsheng(chart.dayGan, z) ?? "").font(Fonts.sys(11.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .accessibilityLabel("日主在" + z + "为" + (GanzhiRules.changsheng(chart.dayGan, z) ?? ""))
            }
            if layers.contains(.canggan), !isYun {
                VStack(spacing: 2) {
                    ForEach(Array(chart.pillars[i].cangGan.enumerated()), id: \.offset) { j, cg in cangCell(i, j, cg) }
                }
                .frame(minHeight: compact ? 76 : 120, alignment: .top)
            } else if layers.contains(.canggan) {
                Color.clear.frame(height: compact ? 76 : 120)
            }
            if layers.contains(.nayin) {
                Text(GanzhiRules.nayin(gz) ?? "").font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineLimit(1).minimumScaleFactor(0.7)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 2)
        .background((i == 2 ? accent.opacity(0.05) : (isYun ? a2.opacity(0.07) : .clear)), in: RoundedRectangle(cornerRadius: 10))
    }

    private func state(_ c: PillarCell) -> (on: Bool, dim: Bool, warm: Bool) {
        let on = picked == c || (litCells?.contains(c) ?? false)
        let dims = lit.map { !$0.cells.isEmpty } ?? false || focusDims
        let dim = dims ? (litCells.map { !$0.contains(c) } ?? false) : false
        // 点了一干:它的同类之根(藏干)也微亮——细线从干连过去,中途被地支格挡住一截,靠这一亮对上
        let root: Bool = {
            guard let p = picked, case .gan = p, case .cang = c else { return false }
            return PillarRelations.tongen(chart).contains { $0.cells == [p, c] }
        }()
        return (on, dim, warmCells.contains(c) || root)
    }

    private func charCell(_ c: PillarCell, _ ch: String, spoken: String) -> some View {
        let st = state(c)
        let wx = GanzhiRules.wuxingOf(ch) ?? ""
        let kong: Bool = {
            guard layers.contains(.kong), case .zhi(let i) = c, i < 4 else { return false }
            return PillarRelations.kong(chart).day.contains(ch)
        }()
        let wrong = answer != nil && missed.contains(ch)
        return Button { if let answer, !isYunCell(c) { answer(ch) } else { tap(c) } } label: {
            Text(ch).font(Fonts.song(30, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(wx))
                .frame(width: 50, height: 46)
                .background(st.on ? accent.opacity(0.18) : (st.warm ? a2.opacity(0.13) : Ink.card), in: RoundedRectangle(cornerRadius: 9))
                .overlay(RoundedRectangle(cornerRadius: 9).stroke(st.on ? accent.opacity(0.7) : (st.warm ? a2.opacity(0.5) : .clear), lineWidth: 1.2))
                .overlay {
                    if answer != nil, !isYunCell(c) {
                        RoundedRectangle(cornerRadius: 9).stroke(accent.opacity(wrong ? 0.12 : 0.5), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                    }
                }
                .overlay(alignment: .topTrailing) {
                    if kong {
                        Text("空").font(Fonts.sys(9, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent)
                            .padding(.horizontal, 2.5).background(Ink.card, in: Capsule()).overlay(Capsule().stroke(accent.opacity(0.6), lineWidth: 0.6))
                            .offset(x: 6, y: -5)
                    }
                }
                .anchorPreference(key: BoardAnchors.self, value: .bounds) { [c: $0] }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(st.dim || wrong ? 0.3 : 1)
        .accessibilityLabel(spoken + (kong ? FW.comma + "日柱旬空" : ""))
        .accessibilityValue(st.on ? "亮着" : "")
        .accessibilityHint(answer == nil ? "说这个字是怎么来的" : "选这个字作答")
    }
    /// 大运那一柱(盘上第五列)不是四柱的字。
    private func isYunCell(_ c: PillarCell) -> Bool {
        switch c { case .gan(let i), .zhi(let i), .cang(let i, _): return i > 3 }
    }

    private func cangCell(_ i: Int, _ j: Int, _ cg: GanzhiRules.Chart.Cang) -> some View {
        let c = PillarCell.cang(i, j)
        let st = state(c)
        return Button { tap(c) } label: {
            VStack(spacing: 0) {
                Text(cg.char).font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(cg.wuxing))
                if layers.contains(.shishen) && !compact {
                    Text(cg.shishen).font(Fonts.sys(10, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.75)
                }
            }
            .frame(width: 44)
            .frame(minHeight: compact ? 24 : 36)
            .background(st.on ? accent.opacity(0.18) : (st.warm ? a2.opacity(0.13) : Ink.card), in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(st.on ? accent.opacity(0.7) : .clear, lineWidth: 1.1))
            .anchorPreference(key: BoardAnchors.self, value: .bounds) { [c: $0] }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(st.dim ? 0.3 : 1)
        .accessibilityLabel(chart.pillars[i].zhi.char + "中藏" + cg.char + FW.comma + (GanzhiRules.cangGanRoles[safe: j] ?? "") + FW.comma + cg.shishen)
        .accessibilityValue(st.on ? "亮着" : "")
    }

    private func tap(_ c: PillarCell) {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        withAnimation(KitMotion.fade(0.18)) {
            pickedRel = nil
            picked = picked == c ? nil : c
        }
    }

    // MARK: 线

    private func color(_ k: PillarRel.Kind) -> Color {
        switch k {
        case .chong: return accent
        case .liuhe, .banhe, .sanhe, .sanhui, .ganhe: return a2
        case .xing: return Ink.text.opacity(0.8)
        case .hai: return Ink.soft
        case .tongen: return Ink.faint
        case .tou: return accent
        }
    }

    private func alpha(_ r: PillarRel) -> Double { strong.map { $0.contains(r) ? 1 : 0.14 } ?? 0.9 }

    /// 一条线的端点:地支取格底中点、天干取格顶中点(多条线落在同一格上时,按层左右错开一点,免得端点叠成一团)。
    private func end(_ c: PillarCell, _ rects: [PillarCell: CGRect], gan: Bool, lv: Int) -> CGPoint? {
        guard let r = rects[c] else { return nil }
        let dx = CGFloat(lv % 3 - 1) * 5
        return gan ? CGPoint(x: r.midX + dx, y: r.minY) : CGPoint(x: r.midX + dx, y: r.maxY)
    }

    private func apexY(_ rel: PillarRel, rects: [PillarCell: CGRect], gan: Bool, lv: Int) -> CGFloat? {
        let ys = rel.cells.compactMap { rects[$0] }.map { gan ? $0.minY : $0.maxY }
        guard let y0 = gan ? ys.min() : ys.max() else { return nil }
        let d = 12 + CGFloat(lv) * Self.laneStep
        return gan ? y0 - d : y0 + d
    }

    private func drawLines(_ ctx: GraphicsContext, rects: [PillarCell: CGRect], rels: [PillarRel], roots: [PillarRel], gl: [PillarRel: Int], zl: [PillarRel: Int]) {
        // 通根 / 透:天干格底 → 藏干格顶的细线(在格子后面,穿过地支格那一截被格子挡住)
        for r in roots {
            guard let a = rects[r.cells[0]], let b = rects[r.cells[1]] else { continue }
            var p = Path(); p.move(to: CGPoint(x: a.midX, y: a.maxY)); p.addLine(to: CGPoint(x: b.midX, y: b.minY))
            let on = (strong?.contains(r) ?? false) || picked == r.cells[0]
            ctx.stroke(p, with: .color((r.kind == .tou ? accent : Ink.faint).opacity(on ? 0.95 : (strong == nil ? 0.5 : 0.1))),
                       style: StrokeStyle(lineWidth: on ? 1.6 : 0.9, lineCap: .round, dash: r.kind == .tou ? [] : [2, 3]))
        }
        for r in rels where r.kind != .tongen && r.kind != .tou {
            let gan = r.kind.isGan
            guard let lv = (gan ? gl : zl)[r], let ay = apexY(r, rects: rects, gan: gan, lv: lv) else { continue }
            let col = color(r.kind).opacity(alpha(r))
            let pts = r.cells.compactMap { end($0, rects, gan: gan, lv: lv) }
            guard pts.count == r.cells.count, pts.count >= 2 else { continue }
            if r.kind == .sanhe || r.kind == .sanhui {
                // 一道梳:各支垂下来,汇到一条横杠
                let xs = pts.map(\.x)
                var p = Path()
                for q in pts { p.move(to: q); p.addLine(to: CGPoint(x: q.x, y: ay)) }
                p.move(to: CGPoint(x: xs.min()!, y: ay)); p.addLine(to: CGPoint(x: xs.max()!, y: ay))
                if r.kind == .sanhui {
                    let band = Path(roundedRect: CGRect(x: xs.min()! - 4, y: ay - 4, width: xs.max()! - xs.min()! + 8, height: 8), cornerRadius: 4)
                    ctx.fill(band, with: .color(color(r.kind).opacity(alpha(r) * 0.25)))
                }
                ctx.stroke(p, with: .color(col), style: StrokeStyle(lineWidth: 1.6, lineCap: .round, lineJoin: .round))
                for q in pts { ctx.fill(Path(ellipseIn: CGRect(x: q.x - 2.5, y: q.y - 2.5, width: 5, height: 5)), with: .color(col)) }
                continue
            }
            let a = pts[0], b = pts[1]
            func arc(_ off: CGFloat) -> Path {
                var p = Path()
                p.move(to: CGPoint(x: a.x + off, y: a.y))
                // 两端竖直出发、在 ay 处走平:三次贝塞尔
                p.addCurve(to: CGPoint(x: b.x - off, y: b.y), control1: CGPoint(x: a.x + off, y: ay + (gan ? 1 : -1) * off), control2: CGPoint(x: b.x - off, y: ay + (gan ? 1 : -1) * off))
                return p
            }
            switch r.kind {
            case .liuhe, .ganhe:
                ctx.stroke(arc(-1.6), with: .color(col), style: StrokeStyle(lineWidth: 1.3, lineCap: .round))
                ctx.stroke(arc(1.6), with: .color(col), style: StrokeStyle(lineWidth: 1.3, lineCap: .round))
            case .hai:
                ctx.stroke(arc(0), with: .color(col), style: StrokeStyle(lineWidth: 1.6, lineCap: .butt, dash: [5, 4]))
            case .banhe:
                ctx.stroke(arc(0), with: .color(col), style: StrokeStyle(lineWidth: 1.4, lineCap: .round, dash: [1.5, 3.5]))
            case .xing:
                ctx.stroke(arc(0), with: .color(col), style: StrokeStyle(lineWidth: 1.6, lineCap: .round))
                // 箭头落在「被刑」那一支(cells[1]),从上方竖直进来
                let from = CGPoint(x: b.x, y: ay)
                ctx.stroke(arrowHead(b, from: from, len: 7), with: .color(col), style: StrokeStyle(lineWidth: 1.6, lineCap: .round))
            default:
                ctx.stroke(arc(0), with: .color(col), style: StrokeStyle(lineWidth: 2, lineCap: .round))
            }
        }
    }

    /// 小签落在线的最低(最高)处:三次贝塞尔两控制点都在 ay 上,弧顶只到端点往 ay 走 3/4;梳状的就在横杠上。
    private func tagY(_ r: PillarRel, rects: [PillarCell: CGRect], gan: Bool, ay: CGFloat) -> CGFloat {
        if r.kind == .sanhe || r.kind == .sanhui { return ay }
        let ys = r.cells.compactMap { rects[$0] }.map { gan ? $0.minY : $0.maxY }
        guard let y0 = gan ? ys.min() : ys.max() else { return ay }
        return y0 + (ay - y0) * 0.75
    }

    /// 各线小签的落点,彼此避让(观数第 3 批收第 2 批的粗糙:关系多时小签纵向挨得太近、叠在一起)。
    private func tagPositions(_ rs: [PillarRel], rects: [PillarCell: CGRect], gl: [PillarRel: Int], zl: [PillarRel: Int]) -> [PillarRel: CGPoint] {
        var items: [TagSlot] = [], keys: [PillarRel] = []
        for r in rs where r.kind != .tongen && r.kind != .tou {
            let gan = r.kind.isGan
            guard let lv = (gan ? gl : zl)[r], let ay = apexY(r, rects: rects, gan: gan, lv: lv) else { continue }
            let xs = r.cells.compactMap { rects[$0]?.midX }
            guard let lo = xs.min(), let hi = xs.max() else { continue }
            items.append(TagSlot(x: (lo + hi) / 2, y: tagY(r, rects: rects, gan: gan, ay: ay), lo: lo, hi: hi, dir: gan ? -1 : 1, lane: lv))
            keys.append(r)
        }
        let out = TagSlot.avoid(items)
        return Dictionary(uniqueKeysWithValues: zip(keys, out).map { ($0, $1) })
    }

    /// 线顶上的小签(「冲」「金局」):点了看这条关系。at:避让后的落点(没有就用线顶)。
    @ViewBuilder private func relTag(_ r: PillarRel, rects: [PillarCell: CGRect], gl: [PillarRel: Int], zl: [PillarRel: Int], at: CGPoint? = nil) -> some View {
        let gan = r.kind.isGan
        if r.kind != .tongen, r.kind != .tou, let lv = (gan ? gl : zl)[r], let ay = apexY(r, rects: rects, gan: gan, lv: lv) {
            let xs = r.cells.compactMap { rects[$0]?.midX }
            if let lo = xs.min(), let hi = xs.max() {
                let text: String = {
                    switch r.kind {
                    case .sanhe:
                        let z = BoardText.char(r.cells[0], chart: chart, yun: yunGZ)
                        return (GanzhiRules.sanhe.first { $0.zhi.contains(z) }?.ju ?? "") + "局"
                    case .sanhui:
                        let z = BoardText.char(r.cells[0], chart: chart, yun: yunGZ)
                        return (GanzhiRules.sanhui.first { $0.zhi.contains(z) }?.fang ?? "") + "方"
                    case .ganhe: return "合"
                    default: return r.kind.label
                    }
                }()
                let on = pickedRel == r
                Button {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    withAnimation(KitMotion.fade(0.18)) { picked = nil; pickedRel = on ? nil : r }
                } label: {
                    Text(text).font(Fonts.sys(10.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(color(r.kind))
                        .padding(.horizontal, 4).padding(.vertical, 0.5)
                        .background(on ? color(r.kind).opacity(0.2) : Ink.card, in: Capsule())
                        .overlay(Capsule().stroke(color(r.kind).opacity(0.5), lineWidth: 0.6))
                        .frame(minWidth: 30, minHeight: 22)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .opacity(alpha(r) < 0.5 ? 0.35 : 1)
                .position(at ?? CGPoint(x: (lo + hi) / 2, y: tagY(r, rects: rects, gan: gan, ay: ay)))
                .accessibilityLabel(r.name)
                .accessibilityHint("说这条关系")
            }
        }
    }

    // MARK: 旬空、计数、大运

    private var kongRow: some View {
        let (dk, yk) = PillarRelations.kong(chart)
        let d: String = chart.pillars[2].ganzhi, y: String = chart.pillars[0].ganzhi
        let dl: String = "日柱" + d + "在" + (GanzhiRules.xun(d) ?? "") + "旬" + FW.comma + dk.joined() + "空" + FW.semi
        let yl: String = "年柱" + y + "在" + (GanzhiRules.xun(y) ?? "") + "旬" + FW.comma + yk.joined() + "空\u{FF08}盘上「空」按日柱标\u{FF09}"
        return HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text("旬空").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent)
            Text(dl + yl)
                .font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }

    private var countBar: some View {
        let cnt = PillarRelations.count(chart, cang: cangCount)
        let total = max(cnt.values.reduce(0, +), 0.001)
        func fmt(_ v: Double) -> String { v == v.rounded() ? String(Int(v)) : String(format: "%.1f", v) }
        return VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .center) {
                Text("五行计数").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent)
                Spacer(minLength: 6)
                Toggle(isOn: Binding(get: { cangCount }, set: { v in withAnimation(KitMotion.anim(reduce, 0.35)) { cangCount = v } })) {
                    Text("连藏干").font(Fonts.sys(13, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                }
                .toggleStyle(.switch).tint(accent).fixedSize()
                .accessibilityLabel("五行计数连藏干一起数")
            }
            GeometryReader { g in
                HStack(spacing: 2) {
                    ForEach(GanzhiRules.wuxing, id: \.self) { w in
                        let v = cnt[w] ?? 0
                        if v > 0 {
                            RoundedRectangle(cornerRadius: 4).fill(WuxingColor.of(w).opacity(0.85))
                                .frame(width: max(4, (g.size.width - 8) * v / total))
                        }
                    }
                }
            }
            .frame(height: 12)
            .accessibilityHidden(true)
            HStack(spacing: 6) {
                ForEach(GanzhiRules.wuxing, id: \.self) { w in
                    let v = cnt[w] ?? 0
                    HStack(spacing: 3) {
                        Text(w).font(Fonts.song(14, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(w))
                        Text(fmt(v)).font(Fonts.num(13.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(v == 0 ? Ink.faint : Ink.text)
                            .contentTransition(.numericText())
                    }
                    .frame(maxWidth: .infinity, minHeight: 28)
                    .background(Ink.paper.opacity(v == 0 ? 0.3 : 0.7), in: RoundedRectangle(cornerRadius: 8))
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("五行计数" + (cangCount ? "\u{FF0C}连藏干" : "\u{FF0C}天干四、地支四") + FW.colon + GanzhiRules.wuxing.map { $0 + fmt(cnt[$0] ?? 0) }.joined(separator: FW.comma))
            Text(cangCount ? "天干各计 1\u{FF1B}一支的 1 按本气、中气、余气 3 : 2 : 1 分给它的藏干\u{FF08}只示主次\u{FF0C}不是哪一家的分数\u{FF09}。" : "天干四、地支四\u{FF0C}各按本身五行计 1。")
                .font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
        }
    }

    private var dayunStrip: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("大运").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                Text("原书所列\u{FF0C}照排\u{FF1B}点一步看它与原局的合冲").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            FadeScroll {
                HStack(spacing: 6) {
                    ForEach(Array(dayun.enumerated()), id: \.offset) { k, gz in yunCell(k, gz) }
                }
                .padding(.vertical, 2)
            }
        }
    }

    private func yunCell(_ k: Int, _ gz: String) -> some View {
        let on = yun == k
        let n = PillarRelations.withDayun(chart, gz).count
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            picked = nil; pickedRel = nil
            yun = on ? nil : k
        } label: {
            VStack(spacing: 2) {
                Text(GanzhiRules.shishen(day: chart.dayGan, other: String(gz.prefix(1))) ?? "").font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                ganzhiText(gz, size: 18)
                Text(n > 0 ? "\(n) 线" : "—").font(Fonts.sys(9.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(n > 0 ? a2 : Ink.faint)
            }
            .padding(.horizontal, 9).padding(.vertical, 6)
            .frame(minWidth: 52, minHeight: 44)
            .background(on ? a2.opacity(0.16) : Ink.card, in: RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(on ? a2.opacity(0.75) : Ink.line, lineWidth: on ? 1.4 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("大运第 \(k + 1) 步" + FW.comma + gz + (n > 0 ? FW.comma + "与原局 \(n) 条关系" : ""))
        .accessibilityValue(on ? "已选" : "")
    }
}

/// 盘上各格的位置(画线用)。
struct BoardAnchors: PreferenceKey {
    static let defaultValue: [PillarCell: Anchor<CGRect>] = [:]
    static func reduce(value: inout [PillarCell: Anchor<CGRect>], nextValue: () -> [PillarCell: Anchor<CGRect>]) {
        value.merge(nextValue()) { $1 }
    }
}


/// 线签的避让(纯函数,DeskTests/PillarTagAvoidTests 核):每枚签想落在线顶 (x, y);按层由内到外排,与已放的签相叠(签约 w × h)时,
/// 先在这条线的横向跨度 [lo, hi] 里左右挪(±1、±2 个签宽),挪不开再往外(天干往上、地支往下)推半个签高,至多推三次。
struct TagSlot: Equatable {
    var x: CGFloat, y: CGFloat, lo: CGFloat, hi: CGFloat
    /// 往外推的方向:天干一侧 -1(往上),地支一侧 +1(往下)。
    var dir: CGFloat
    var lane: Int
    static let w: CGFloat = 30, h: CGFloat = 17

    static func avoid(_ items: [TagSlot]) -> [CGPoint] {
        var placed: [CGRect] = []
        var out = Array(repeating: CGPoint.zero, count: items.count)
        let order = items.indices.sorted { (items[$0].lane, items[$0].x) < (items[$1].lane, items[$1].x) }
        for i in order {
            let it = items[i]
            let step = w + 4
            let xs: [CGFloat] = [0, 1, -1, 2, -2].map { it.x + $0 * step }.filter { $0 == it.x || ($0 >= it.lo + w * 0.3 && $0 <= it.hi - w * 0.3) }
            var chosen: CGPoint? = nil
            for push in 0...3 where chosen == nil {
                let y = it.y + it.dir * CGFloat(push) * h * 0.6
                for x in xs {
                    let r = CGRect(x: x - w / 2, y: y - h / 2, width: w, height: h)
                    if !placed.contains(where: { $0.insetBy(dx: -1.5, dy: -1.5).intersects(r) }) { chosen = CGPoint(x: x, y: y); break }
                }
            }
            let p = chosen ?? CGPoint(x: it.x, y: it.y + it.dir * 3 * h * 0.6)
            placed.append(CGRect(x: p.x - w / 2, y: p.y - h / 2, width: w, height: h))
            out[i] = p
        }
        return out
    }
}
