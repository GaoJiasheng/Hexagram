import SwiftUI
import UIKit

/// 长生轮(底座件库 §2):外圈十二阶段固定(正上方长生,顺时针到养),内圈十二支可转。
/// 拨日干 → 内圈转到这个干的长生位;阳干顺行(子丑寅顺时针排)、阴干逆行(内圈翻成逆时针),转到位后亮光沿长生→养走一遍。
/// 「两说」开关(阳顺阴逆 / 阴阳同生同死),可两盘并排对转。点一支 → 这个干在这一支是哪一位、怎么数到的。
/// 减弱动态效果:不转、不走,直接淡到新位置。
struct ChangshengWheel: View {
    @Environment(\.kitCompact) private var compact
    typealias Rule = GanzhiRules.ChangshengRule
    let accent: Color
    var highlight: Set<String> = []
    @State private var gan: String
    @State private var rule: Int
    @State private var compare: Bool
    @State private var sel: String?
    /// 两说各自内圈的转角与方向(+1 顺 / -1 逆)。
    @State private var pose: [Rule: (rot: Double, dir: Double)]
    @State private var walk: Int?
    @State private var walkToken = 0
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    @Environment(\.horizontalSizeClass) private var hsc
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    init(gan: String? = nil, rule: Int? = nil, compare: Bool = false, selected: String? = nil, accent: Color, highlight: Set<String> = []) {
        self.accent = accent
        self.highlight = highlight
        let g = gan.flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲"
        _gan = State(initialValue: g)
        _rule = State(initialValue: min(max(rule ?? 0, 0), 1))
        _compare = State(initialValue: compare)
        _sel = State(initialValue: selected.flatMap { GanzhiRules.isZhi($0) ? $0 : nil })
        var p: [Rule: (Double, Double)] = [:]
        for r in MingliTables.changshengRules { p[r] = Self.target(g, r) }
        _pose = State(initialValue: p)
    }

    /// 这个干、这一说下内圈该停的转角与方向:长生那一支转到正上方。
    static func target(_ g: String, _ r: Rule) -> (rot: Double, dir: Double) {
        guard let start = GanzhiRules.changshengOrder(g, rule: r)?.first, let s0 = GanzhiRules.zhiIndex(start),
              let fw = GanzhiRules.changshengForward(g, rule: r) else { return (0, 1) }
        let d: Double = fw ? 1 : -1
        return (-d * Double(s0) * 30, d)
    }

    private var primary: Rule { MingliTables.changshengRules[MingliTables.changshengRulesDiffer(gan) ? rule : 0] }

    private func setGan(_ g: String) {
        guard g != gan else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        var p = pose
        for r in MingliTables.changshengRules {
            let t = Self.target(g, r)
            p[r] = (KitMotion.nearest(t.rot, to: pose[r]?.rot ?? 0), t.dir)
        }
        withAnimation(KitMotion.anim(reduce, 0.45)) { gan = g; pose = p; sel = nil }
        walkToken += 1
    }

    var body: some View {
        let differ = MingliTables.changshengRulesDiffer(gan)
        VStack(alignment: .leading, spacing: 12) {
            if !compact {
                kitLabel("拨日干")
                EvenRows {
                    ForEach(GanzhiRules.gan, id: \.self) { g in
                        PickCell(text: g, color: gColor(g), selected: g == gan, accent: accent, spoken: "天干" + FW.comma + g) { setGan(g) }
                    }
                }
                TwoWay(names: MingliTables.changshengRules.map(MingliTables.changshengRuleName), selected: differ ? rule : 0, disabled: !differ || compare,
                       accent: accent, spokenPrefix: "阴干怎么排") { i in withAnimation(KitMotion.fade(0.25)) { rule = i }; walkToken += 1 }
                KitSwitch(label: "两说并排对看", isOn: Binding(get: { compare }, set: { v in withAnimation(KitMotion.fade(0.25)) { compare = v } }), accent: accent)
            }
            Text(note(differ)).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            if compare {
                let stack = hsc == .regular ? AnyLayout(HStackLayout(alignment: .top, spacing: 12)) : AnyLayout(VStackLayout(spacing: 14))
                stack {
                    ForEach(MingliTables.changshengRules, id: \.self) { r in
                        VStack(spacing: 4) {
                            Text(MingliTables.changshengRuleName(r)).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                            wheel(r, maxPhone: 340, maxPad: 380)
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
            } else {
                wheel(primary, maxPhone: 390, maxPad: 520)
            }
            KitDetail(data: sel.flatMap { KitText.changsheng(gan: gan, zhi: $0, rule: primary) },
                      hint: "点内圈一个地支\u{FF0C}看" + gan + "在那里是哪一位、怎么数到的\u{FF1B}点外圈一位看它落在哪支。", accent: accent)
        }
        .task(id: walkToken) {
            guard walkToken > 0, !reduce else { return }
            try? await Task.sleep(nanoseconds: KitMotion.stepNanos(0.45))
            for k in 0..<12 {
                if Task.isCancelled { return }
                walk = k
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(0.075))
            }
            walk = nil
        }
        .kitDebugAuto { v in if GanzhiRules.isGan(v) { setGan(v) } }
    }

    /// 开关旁那行:阳干两说相同;阴干两说各从哪支起、顺逆。
    private func note(_ differ: Bool) -> String {
        guard differ else { return "阳干两说相同" + FW.comma + KitText.changshengRuleSay(gan, .yangShunYinNi) + "。" }
        let parts = MingliTables.changshengRules.map { MingliTables.changshengRuleName($0) + FW.colon + KitText.changshengRuleSay(gan, $0) }
        return "阴干两说不同" + FW.colon + parts.joined(separator: FW.semi) + "。"
    }

    private func wheel(_ r: Rule, maxPhone: CGFloat, maxPad: CGFloat) -> some View {
        let p = pose[r] ?? (0, 1)
        let order = GanzhiRules.changshengOrder(gan, rule: r) ?? []
        return KitDial(maxPhone: maxPhone, maxPad: maxPad) { s in
            let c = CGPoint(x: s / 2, y: s / 2)
            let rOut = s / 2 - 22
            let rIn = s / 2 - 64
            ZStack {
                Canvas { ctx, _ in drawGuides(ctx, c: c, rOut: rOut, rIn: rIn, dir: p.dir) }.accessibilityHidden(true)
                ForEach(0..<12, id: \.self) { k in
                    stageLabel(k, zhi: order[safe: k]).position(anglePoint(Double(k) * 30, center: c, r: rOut))
                }
                ZStack {
                    ForEach(Array(GanzhiRules.zhi.enumerated()), id: \.offset) { i, z in
                        let t = Self.target(gan, r)
                        let ang = reduce ? t.dir * Double(i) * 30 + t.rot : p.dir * Double(i) * 30 + p.rot
                        zhiNode(z, stage: order.firstIndex(of: z))
                            .modifier(OnRing(angle: ang, radius: rIn))
                            .position(c)
                    }
                }
                .id(reduce ? gan + "\(r)" : "ring")
                .transition(.opacity)
                VStack(spacing: 1) {
                    Text(gan).font(Fonts.song(28, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(gan))
                    Text(p.dir > 0 ? "顺行" : "逆行").font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                        .contentTransition(.opacity)
                    Text("长生在" + (order.first ?? "")).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                }
                .position(c)
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func stageLabel(_ k: Int, zhi: String?) -> some View {
        let name = GanzhiRules.changshengNames[k]
        let mark = MingliTables.changshengMarked.contains(name)
        let lit = walk == k || (sel != nil && sel == zhi)
        return Button {
            guard let zhi else { return }
            withAnimation(KitMotion.fade(0.2)) { sel = sel == zhi ? nil : zhi }
        } label: {
            Text(name).font(Fonts.sys(name.count > 1 ? 11.5 : 12.5, weight: mark || lit ? .bold : .medium, grow: Fonts.growGrid))
                .foregroundStyle(lit ? Color.white : (mark ? accent : Ink.soft))
                .lineLimit(1).fixedSize()
                .padding(.horizontal, 5).padding(.vertical, 2)
                .background(lit ? accent : (mark ? accent.opacity(0.1) : .clear), in: Capsule())
                .frame(minWidth: 40, minHeight: 36)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("第\(k + 1)位" + FW.comma + name + (zhi.map { FW.comma + "落在" + $0 } ?? ""))
    }

    private func zhiNode(_ z: String, stage: Int?) -> some View {
        let isSel = sel == z
        let lit = walk != nil && walk == stage
        let hl = highlight.contains(z)
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { sel = isSel ? nil : z }
        } label: {
            Text(z).font(Fonts.song(18, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(z))
                .frame(width: 38, height: 38)
                .background(isSel || lit ? accent.opacity(lit ? 0.3 : 0.18) : Ink.card, in: Circle())
                .overlay(Circle().stroke(isSel ? accent.opacity(0.85) : (lit ? accent : Ink.line), lineWidth: isSel || lit ? 2 : 1))
                .overlay(Circle().stroke(accent.opacity(hl ? 0.8 : 0), style: StrokeStyle(lineWidth: 1.4, dash: [3, 3])).padding(-4))
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(z + FW.comma + gan + (stage.map { "在此为" + GanzhiRules.changshengNames[$0] } ?? ""))
        .accessibilityValue(isSel ? "已选" : "")
    }

    /// 内外两圈的界线、十二条对位刻度,盘心外一圈箭头示内圈地支的走向(顺时针 = 顺行)。
    private func drawGuides(_ ctx: GraphicsContext, c: CGPoint, rOut: CGFloat, rIn: CGFloat, dir: Double) {
        let mid = (rOut + rIn) / 2
        ctx.stroke(Path(ellipseIn: CGRect(x: c.x - mid, y: c.y - mid, width: 2 * mid, height: 2 * mid)), with: .color(Ink.line), lineWidth: 0.8)
        for k in 0..<12 {
            var p = Path()
            p.move(to: anglePoint(Double(k) * 30, center: c, r: rIn + 22))
            p.addLine(to: anglePoint(Double(k) * 30, center: c, r: rOut - 18))
            ctx.stroke(p, with: .color(Ink.line), lineWidth: 0.8)
        }
        // 走向箭头:一段 300° 的弧,箭头在地支递增的方向
        let ra = rIn - 34
        var arc = Path()
        let n = 40
        var last = CGPoint.zero, prev = CGPoint.zero
        for k in 0...n {
            let a = 200 + dir * 280 * Double(k) / Double(n)
            let q = anglePoint(a, center: c, r: ra)
            if k == 0 { arc.move(to: q) } else { arc.addLine(to: q) }
            if k == n - 1 { prev = q }
            if k == n { last = q }
        }
        ctx.stroke(arc, with: .color(accent.opacity(0.35)), style: StrokeStyle(lineWidth: 1.2, lineCap: .round, dash: [3, 3]))
        ctx.stroke(arrowHead(last, from: prev, len: 7), with: .color(accent.opacity(0.6)), style: StrokeStyle(lineWidth: 1.4, lineCap: .round))
    }
}
