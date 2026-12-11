import SwiftUI
import UIKit

/// 十神盘(底座件库 §2):日主居中,十干按木火土金水绕一圈,五个扇区(同我 · 我生 · 我克 · 克我 · 生我)固定不动。
/// 拨日主 → 十干整圈转,把日主那一行转进「同我」,各干的十神名淡出淡入换上新名——讲的是「十神是相对关系」。
/// 点一干 → 为什么是这一神;点盘心 → 日主是什么。减弱动态效果:不转,直接淡到新位置。
struct ShishenDial: View {
    @Environment(\.kitCompact) private var compact
    let accent: Color
    /// 预先描一圈的干或十神名。
    var highlight: Set<String> = []
    @State private var day: String
    @State private var picked: String?
    @State private var rot: Double
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    init(day: String? = nil, picked: String? = nil, accent: Color, highlight: Set<String> = []) {
        self.accent = accent
        self.highlight = highlight
        let d = day.flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲"
        _day = State(initialValue: d)
        _picked = State(initialValue: picked.flatMap { GanzhiRules.isGan($0) ? $0 : nil })
        _rot = State(initialValue: MingliTables.dialRotation(day: d) ?? 0)
    }

    private func setDay(_ g: String) {
        guard g != day else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        let target = KitMotion.nearest(MingliTables.dialRotation(day: g) ?? 0, to: rot)
        withAnimation(KitMotion.anim(reduce, 0.42)) {
            day = g
            picked = nil
            rot = target
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if !compact {
                kitLabel("拨日主")
                EvenRows {
                    ForEach(GanzhiRules.gan, id: \.self) { g in
                        PickCell(text: g, color: gColor(g), selected: g == day, accent: accent, spoken: "日主" + FW.comma + g) { setDay(g) }
                    }
                }
            }
            KitDial(maxPhone: 380, maxPad: 520) { s in
                let c = CGPoint(x: s / 2, y: s / 2)
                let rOut = s / 2 - 4
                // 十干落在半径 rNode 的圈上,相邻两干隔 30°:节点做成圆、直径不超过相邻两点的弦长减 5 点——
                // 整圈转的时候各点沿圆走,圆与圆之间的距离处处不变,转到哪里都不会叠(第一批是 50×52 的方块,弦长只有 46,一转就叠)
                let rNode = s / 2 - 66
                let d = min(50, 2 * rNode * sin(.pi / 12) - 5)
                ZStack {
                    Canvas { ctx, _ in drawSectors(ctx, c: c, rOut: rOut, rIn: s * 0.17) }.accessibilityHidden(true)
                    ForEach(Array(MingliTables.dialSectors.enumerated()), id: \.offset) { k, sec in
                        sectorTitle(sec.1, sec.2, k: k, c: c, r: rOut - 15)
                    }
                    // 十干:整圈转(角度动画,沿弧走)。减弱动态效果:整圈换一个身份淡入淡出,不转
                    ZStack {
                        ForEach(GanzhiRules.gan, id: \.self) { g in
                            ganNode(g, d: d)
                                .modifier(OnRing(angle: (MingliTables.dialBaseAngle(g) ?? 0) + (reduce ? (MingliTables.dialRotation(day: day) ?? 0) : rot), radius: rNode))
                                .position(c)
                        }
                    }
                    .id(reduce ? day : "ring")
                    .transition(.opacity)
                    center.position(c)
                }
            }
            KitDetail(data: picked.flatMap { KitText.shishen(day: day, gan: $0) },
                      hint: "点一个干\u{FF0C}看它对日主" + day + "为什么是这一神\u{FF1B}点盘心看日主。", accent: accent)
            Text("十干排成一圈不动其序\u{FF1B}换日主时整圈转\u{FF0C}五个扇区不动——十神是相对日主而言的。")
                .font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
        .kitDebugAuto { v in if GanzhiRules.isGan(v) { setDay(v) } }
    }

    private var center: some View {
        let on = picked == day
        return Button { withAnimation(KitMotion.fade(0.2)) { picked = on ? nil : day } } label: {
            VStack(spacing: 0) {
                Text("日主").font(Fonts.sys(10.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(Ink.faint)
                Text(day).font(Fonts.song(30, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(day))
                    .contentTransition(.opacity)
                Text((GanzhiRules.yinYang(day) ?? "") + (GanzhiRules.ganWuxing(day) ?? "")).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            }
            .frame(width: 78, height: 78)
            .background(on ? accent.opacity(0.14) : Ink.card, in: Circle())
            .overlay(Circle().stroke(accent.opacity(on ? 0.8 : 0.4), lineWidth: on ? 2 : 1))
            .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("日主" + FW.comma + day)
        .accessibilityHint("说日主是什么")
    }

    private func ganNode(_ g: String, d: CGFloat) -> some View {
        let isDay = g == day
        let name = isDay ? "日主" : (GanzhiRules.shishen(day: day, other: g) ?? "")
        let on = picked == g
        let hl = highlight.contains(g) || highlight.contains(name)
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { picked = on ? nil : g }
        } label: {
            VStack(spacing: -1) {
                Text(g).font(Fonts.song(d * 0.42, bold: true, grow: 1)).foregroundStyle(gColor(g))
                Text(name).font(Fonts.sys(max(9, d * 0.2), weight: isDay ? .bold : .medium, grow: 1))
                    .foregroundStyle(isDay ? accent : Ink.soft)
                    .lineLimit(1).fixedSize()
                    .id(day + g)
                    .transition(.opacity)
            }
            .frame(width: d, height: d)
            .background(on ? accent.opacity(0.16) : Ink.card, in: Circle())
            .overlay(Circle().stroke(on ? accent.opacity(0.8) : (isDay ? accent.opacity(0.5) : Ink.line), lineWidth: on ? 1.8 : 1))
            .overlay(Circle().stroke(accent.opacity(hl ? 0.75 : 0), style: StrokeStyle(lineWidth: 1.3, dash: [3, 3])).padding(-3))
            .frame(minWidth: 44, minHeight: 44)
            .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(g + FW.comma + name + (hl ? FW.comma + "点到的" : ""))
        .accessibilityValue(on ? "已选" : "")
        .accessibilityHint("说这一神是怎么推出来的")
    }

    /// 扇区名:正上方「同我」起顺时针;下一行小字是这一类的两神。
    private func sectorTitle(_ t: String, _ names: [String], k: Int, c: CGPoint, r: CGFloat) -> some View {
        VStack(spacing: 0) {
            Text(t).font(Fonts.sys(11.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(k == 0 ? accent : Ink.soft)
            Text(names.joined(separator: "·")).font(Fonts.sys(9.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
        .fixedSize()
        .position(anglePoint(Double(k) * 72, center: c, r: r - 4))
        .accessibilityHidden(true)
    }

    private func drawSectors(_ ctx: GraphicsContext, c: CGPoint, rOut: CGFloat, rIn: CGFloat) {
        for k in 0..<5 {
            let a0 = (Double(k) * 72 - 36 - 90) * .pi / 180, a1 = (Double(k) * 72 + 36 - 90) * .pi / 180
            var p = Path()
            p.addArc(center: c, radius: rOut, startAngle: .radians(a0), endAngle: .radians(a1), clockwise: false)
            p.addArc(center: c, radius: rIn, startAngle: .radians(a1), endAngle: .radians(a0), clockwise: true)
            p.closeSubpath()
            ctx.fill(p, with: .color(k == 0 ? accent.opacity(0.09) : (k % 2 == 0 ? Ink.paper.opacity(0.55) : Ink.paper.opacity(0.25))))
            ctx.stroke(p, with: .color(Ink.line), lineWidth: 0.8)
        }
    }
}
