import SwiftUI
import UIKit

/// 旺相轮(底座件库 §2):外圈十二月成一条四季色带(各月按这一说的当令之行着色),里面五行五点成环。
/// 拨月份 → 「旺 · 相 · 死 · 囚 · 休」五个字作一圈绕着转,旺字停到当令那一行;两说开关(土旺四季 / 六月土旺)。
/// 点一行 → 它这个月为什么是这一字。减弱动态效果:不转,淡到新位置。
struct WangxiangWheel: View {
    typealias Rule = GanzhiRules.LingRule
    let accent: Color
    var highlight: Set<String> = []
    @State private var month: String
    @State private var rule: Int
    @State private var sel: String?
    @State private var rot: Double
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    init(month: String? = nil, rule: Int? = nil, selected: String? = nil, accent: Color, highlight: Set<String> = []) {
        self.accent = accent
        self.highlight = highlight
        let m = month.flatMap { GanzhiRules.isZhi($0) ? $0 : nil } ?? "寅"
        let r = min(max(rule ?? 0, 0), 1)
        _month = State(initialValue: m)
        _rule = State(initialValue: r)
        _sel = State(initialValue: selected.flatMap { GanzhiRules.wuxing.contains($0) ? $0 : nil })
        _rot = State(initialValue: Self.target(m, MingliTables.lingRules[r]))
    }

    /// 五个字整圈该转到的角度:旺字停在当令之行。
    static func target(_ m: String, _ r: Rule) -> Double {
        let ling = GanzhiRules.lingWuxing(monthZhi: m, rule: r) ?? "木"
        return Double(GanzhiRules.wuxing.firstIndex(of: ling) ?? 0) * 72
    }
    private var lingRule: Rule { MingliTables.lingRules[rule] }

    private func set(month m: String? = nil, rule r: Int? = nil) {
        let nm = m ?? month, nr = r ?? rule
        let t = KitMotion.nearest(Self.target(nm, MingliTables.lingRules[nr]), to: rot)
        if m != nil, m != month { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
        withAnimation(KitMotion.anim(reduce, 0.4)) { month = nm; rule = nr; rot = t }
    }

    var body: some View {
        let ling = GanzhiRules.lingWuxing(monthZhi: month, rule: lingRule) ?? ""
        VStack(alignment: .leading, spacing: 12) {
            TwoWay(names: MingliTables.lingRules.map(MingliTables.lingRuleName), selected: rule, accent: accent, spokenPrefix: "当令怎么定") { set(rule: $0) }
            KitDial(maxPhone: 390, maxPad: 520) { s in
                let c = CGPoint(x: s / 2, y: s / 2)
                let rM = s / 2 - 24
                let rW = s / 2 - 80
                ZStack {
                    Canvas { ctx, _ in drawBand(ctx, c: c, r: rM) }.accessibilityHidden(true)
                    ForEach(Array(MingliTables.monthOrder.enumerated()), id: \.offset) { i, z in
                        monthNode(z).position(anglePoint(Double(i) * 30, center: c, r: rM))
                    }
                    Canvas { ctx, _ in
                        ctx.stroke(Path(ellipseIn: CGRect(x: c.x - rW, y: c.y - rW, width: 2 * rW, height: 2 * rW)), with: .color(Ink.line), lineWidth: 0.8)
                    }
                    .accessibilityHidden(true)
                    ForEach(Array(GanzhiRules.wuxing.enumerated()), id: \.offset) { i, w in
                        wxNode(w).position(anglePoint(Double(i) * 72, center: c, r: rW))
                    }
                    // 五个字:一圈一起转
                    ZStack {
                        ForEach(Array(MingliTables.wangxiangCycle.enumerated()), id: \.offset) { k, st in
                            stateTag(st)
                                .modifier(OnRing(angle: Double(k) * 72 + (reduce ? Self.target(month, lingRule) : rot), radius: rW - 42))
                                .position(c)
                        }
                    }
                    .id(reduce ? month + "\(rule)" : "states")
                    .transition(.opacity)
                    .accessibilityHidden(true)
                    VStack(spacing: 0) {
                        Text(month + "月").font(Fonts.song(20, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(month))
                        Text(ling + "当令").font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(ling))
                    }
                    .position(c)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(spoken(ling))
                }
            }
            if MingliTables.lingRuleUnstated(month, lingRule) {
                Text("此说于辰戌丑三月未明言\u{FF0C}这里按春、秋、冬三季排。").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            }
            KitDetail(data: sel.flatMap { KitText.wangxiang(month: month, wuxing: $0, rule: lingRule) },
                      hint: "外圈点一个月换月令\u{FF1B}点里面一行看它这个月为什么是这一字。", accent: accent)
        }
        .kitDebugAuto { v in if GanzhiRules.isZhi(v) { set(month: v) } }
    }

    private func spoken(_ ling: String) -> String {
        let cells = MingliTables.wangxiang(month: month, rule: lingRule).map { $0.wuxing + $0.state }
        return month + "月\u{FF08}" + (MingliTables.monthName(month) ?? "") + "\u{FF09}" + ling + "当令" + FW.colon + cells.joined(separator: FW.comma) + "。"
    }

    private func monthNode(_ z: String) -> some View {
        let on = z == month
        let ling = GanzhiRules.lingWuxing(monthZhi: z, rule: lingRule) ?? ""
        return Button { set(month: z) } label: {
            VStack(spacing: -1) {
                Text(z).font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(on ? Color.white : gColor(z))
                Text((MingliTables.monthName(z) ?? "").replacingOccurrences(of: "月", with: "")).font(Fonts.sys(8.5, grow: Fonts.growGrid))
                    .foregroundStyle(on ? Color.white.opacity(0.9) : Ink.faint).lineLimit(1).fixedSize()
            }
            .frame(width: 38, height: 38)
            .background(on ? WuxingColor.of(ling) : Ink.card, in: Circle())
            .overlay(Circle().stroke(on ? Color.clear : WuxingColor.of(ling).opacity(0.45), lineWidth: 1))
            .frame(width: 44, height: 44).contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(z + "月" + FW.comma + (MingliTables.monthName(z) ?? "") + FW.comma + ling + "当令")
        .accessibilityValue(on ? "已选" : "")
        .accessibilityHint("换到这个月")
    }

    private func wxNode(_ w: String) -> some View {
        let on = sel == w
        let st = GanzhiRules.wangxiang(w, monthZhi: month, rule: lingRule) ?? ""
        let hl = highlight.contains(w)
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { sel = on ? nil : w }
        } label: {
            Text(w).font(Fonts.song(21, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(w))
                .frame(width: 46, height: 46)
                .background(on ? WuxingColor.of(w).opacity(0.16) : Ink.card, in: Circle())
                .overlay(Circle().stroke(WuxingColor.of(w).opacity(on ? 0.9 : 0.5), lineWidth: on ? 2 : 1))
                .overlay(Circle().stroke(accent.opacity(hl ? 0.8 : 0), style: StrokeStyle(lineWidth: 1.4, dash: [3, 3])).padding(-5))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(w + FW.comma + st)
        .accessibilityValue(on ? "已选" : "")
        .accessibilityHint("说它这个月为什么是" + st)
    }

    private func stateTag(_ st: String) -> some View {
        let wang = st == "旺"
        return Text(st).font(Fonts.song(15, bold: true, grow: Fonts.growGrid))
            .foregroundStyle(wang ? Color.white : Ink.text)
            .frame(width: 28, height: 28)
            .background(wang ? accent : Ink.paper, in: Circle())
            .overlay(Circle().stroke(wang ? .clear : Ink.line, lineWidth: 1))
    }

    /// 外圈四季色带:各月一段,按这一说的当令之行淡淡着色;选中那一月加深。
    private func drawBand(_ ctx: GraphicsContext, c: CGPoint, r: CGFloat) {
        for (i, z) in MingliTables.monthOrder.enumerated() {
            let ling = GanzhiRules.lingWuxing(monthZhi: z, rule: lingRule) ?? ""
            let a0 = Double(i) * 30 - 15 - 90, a1 = a0 + 30
            var p = Path()
            p.addArc(center: c, radius: r + 20, startAngle: .degrees(a0), endAngle: .degrees(a1), clockwise: false)
            p.addArc(center: c, radius: r - 20, startAngle: .degrees(a1), endAngle: .degrees(a0), clockwise: true)
            p.closeSubpath()
            ctx.fill(p, with: .color(WuxingColor.of(ling).opacity(z == month ? 0.28 : 0.12)))
            ctx.stroke(p, with: .color(Ink.card), lineWidth: 1.5)
        }
    }
}
