import SwiftUI
import UIKit

/// 五行环(底座件库 §2):五点成环;外弧「生」用流动虚线(沿相生方向缓缓流)、内星「克」实线。
/// 点一行 → 生我 / 我生 / 克我 / 我克四条线加重并标字;给了日主,各行旁标十神五类。
/// 减弱动态效果:虚线不流,选中只淡入。
struct WuxingRing: View {
    enum Mode { case both, sheng, ke }
    let accent: Color
    var mode: Mode = .both
    /// 每行圈外一行小字(中医「肝 · 胆」、十神「印绶 · 生我」)。
    var labels: [String: String] = [:]
    /// 预先描一圈的几行(高亮)。
    var highlight: Set<String> = []
    /// 接日主:各行旁标「同我 · 比肩劫财」。
    var dayGan: String? = nil
    @State private var sel: String?
    /// 虚线在流:只在件看得见时流,流几圈(约 6 秒)就停;点一行、重新进入可见时再流一阵。
    /// (第一批是 30 帧一直跑——件滚出屏外、放着不动也在耗电)
    @State private var flowing = false
    @State private var visible = false
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    init(selected: String? = nil, accent: Color, mode: Mode = .both, labels: [String: String] = [:], highlight: Set<String> = [], dayGan: String? = nil) {
        self.accent = accent
        self.mode = mode
        self.labels = labels
        self.highlight = highlight
        self.dayGan = dayGan.flatMap { GanzhiRules.isGan($0) ? $0 : nil }
        _sel = State(initialValue: selected.flatMap { GanzhiRules.wuxing.contains($0) ? $0 : nil })
    }

    /// 每次流多久(秒):虚线一个周期 10 点、每秒走 12 点,6 秒约七圈花纹。
    static let flowSeconds: Double = 6
    private struct FlowKey: Equatable { var visible: Bool; var sel: String? }

    private func shown(_ e: MingliTables.Edge) -> Bool { mode == .both || (mode == .sheng) == (e.kind == .sheng) }
    /// 选中那一行加重的线:(读法, 线)。读法从选中那一行看:我生 / 生我 / 我克 / 克我。
    private func lines(_ w: String) -> [(label: String, edge: MingliTables.Edge)] {
        zip(["我生", "生我", "我克", "克我"], MingliTables.shengkeLines(w)).map { ($0, $1) }.filter { shown($0.edge) }
    }
    private var side: [String: String] {
        guard let d = dayGan, let me = GanzhiRules.ganWuxing(d) else { return labels }
        var out = labels
        for w in GanzhiRules.wuxing where out[w] == nil {
            if let r = GanzhiRules.relation(me, w), let s = MingliTables.dialSectors.first(where: { $0.0 == r }) {
                out[w] = s.1 + " · " + s.2.joined()
            }
        }
        return out
    }

    var body: some View {
        let picked = sel.map(lines) ?? []
        let labelMap = side
        let pad: CGFloat = labelMap.isEmpty ? 34 : 66
        VStack(alignment: .leading, spacing: 12) {
            KitDial(maxPhone: labelMap.isEmpty ? 330 : 380, maxPad: 460) { s in
                let c = CGPoint(x: s / 2, y: s / 2)
                let r = s / 2 - pad
                ZStack {
                    TimelineView(.animation(minimumInterval: 1.0 / 30, paused: reduce || !flowing)) { tl in
                        let phase: CGFloat = reduce ? 0 : CGFloat(tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1000) * 12 / KitMotion.slow)
                        Canvas { ctx, _ in draw(ctx, c: c, r: r, picked: picked, phase: phase) }
                    }
                    .accessibilityHidden(true)
                    ForEach(Array(GanzhiRules.wuxing.enumerated()), id: \.offset) { i, w in
                        if let l = labelMap[w] { sideLabel(l, i, c: c, r: r, width: s) }
                        node(w, picked: picked).position(ringPoint(i, 5, center: c, r: r))
                    }
                    ForEach(Array(picked.enumerated()), id: \.offset) { _, p in
                        edgeTag(p.label, p.edge, c: c, r: r)
                    }
                }
                .animation(KitMotion.anim(reduce, 0.3), value: sel)
            }
            // 看得见没有:件的框与屏幕相交(滚出屏外、表单收起都算看不见)
            .onGeometryChange(for: Bool.self) { g in
                let f = g.frame(in: .global)
                return f.width > 0 && f.maxY > 0 && f.minY < UIScreen.main.bounds.height
            } action: { visible = $0 }
            .onDisappear { visible = false }
            .task(id: FlowKey(visible: visible, sel: sel)) {
                guard visible, !reduce else { flowing = false; return }
                flowing = true
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(Self.flowSeconds))
                if !Task.isCancelled { flowing = false }
            }
            #if DEBUG
            .onChange(of: flowing) { _, f in print("[kit] 五行环虚线" + (f ? "流" : "停")) }
            #endif
            HStack(spacing: 14) {
                if mode != .ke { legend(dashed: true, color: accent, text: "外圈虚线 · 生\u{FF08}顺着流\u{FF09}") }
                if mode != .sheng { legend(dashed: false, color: Ink.soft, text: "内里实线 · 克") }
            }
            .frame(maxWidth: .infinity)
            .accessibilityHidden(true)
            KitDetail(data: sel.flatMap { KitText.wuxing($0, dayGan: dayGan) }, hint: "点一行\u{FF0C}看它生谁、谁生它、它克谁、谁克它。", accent: accent)
        }
        .kitDebugAuto { v in if GanzhiRules.wuxing.contains(v) { sel = v } }
    }

    private func legend(dashed: Bool, color: Color, text: String) -> some View {
        HStack(spacing: 5) {
            Canvas { ctx, size in
                var p = Path(); p.move(to: CGPoint(x: 1, y: size.height / 2)); p.addLine(to: CGPoint(x: size.width - 1, y: size.height / 2))
                ctx.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: 1.8, lineCap: .round, dash: dashed ? [4, 4] : []))
            }
            .frame(width: 22, height: 8)
            Text(text).font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        }
    }

    /// 圈外的一行小字:左右两行贴在圆外侧,上下三行沿半径放在圈外;窄了从「 · 」处折行。
    private func sideLabel(_ l: String, _ i: Int, c: CGPoint, r: CGFloat, width: CGFloat) -> some View {
        let p = ringPoint(i, 5, center: c, r: r)
        let cosA = cos(-Double.pi / 2 + Double(i) * 2 * .pi / 5)
        let isSide = abs(cosA) > 0.8
        let room = width / 2 - abs(p.x - c.x) - 27 - 2
        let est = l.reduce(CGFloat(0)) { $0 + ($1.isASCII || $1 == "·" ? 4 : 10.5) }
        let wrap = isSide && est > room && l.contains(" · ")
        let text = wrap ? l.replacingOccurrences(of: " · ", with: "\n") : l
        let t = Text(text).font(Fonts.sys(10.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            .lineLimit(wrap ? 2 : 1).multilineTextAlignment(cosA > 0 ? .leading : .trailing).fixedSize()
        return Group {
            if isSide {
                t.frame(width: 120, alignment: cosA > 0 ? .leading : .trailing).position(x: p.x + (cosA > 0 ? 1 : -1) * (27 + 60), y: p.y)
            } else {
                t.position(ringPoint(i, 5, center: c, r: r + 38))
            }
        }
        .accessibilityHidden(true)
    }

    /// 加重的线上标一个读法(「我生」「克我」):相生标在外弧中点外侧,相克标在弦中点。
    private func edgeTag(_ label: String, _ e: MingliTables.Edge, c: CGPoint, r: CGFloat) -> some View {
        let idx = Dictionary(uniqueKeysWithValues: GanzhiRules.wuxing.enumerated().map { ($0.element, $0.offset) })
        let i = idx[e.from] ?? 0, j = idx[e.to] ?? 0
        let at: CGPoint
        if e.kind == .sheng {
            at = anglePoint(Double(i) * 72 + 36, center: c, r: r + 17)
        } else {
            let a = ringPoint(i, 5, center: c, r: r), b = ringPoint(j, 5, center: c, r: r)
            // 两条克线在中点附近交叉:标签往箭头那头挪一点,免得叠在一起
            at = CGPoint(x: a.x + (b.x - a.x) * 0.62, y: a.y + (b.y - a.y) * 0.62)
        }
        return Text(label).font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(e.kind == .sheng ? accent : Ink.text)
            .padding(.horizontal, 5).padding(.vertical, 1.5)
            .background(Ink.card.opacity(0.92), in: Capsule())
            .overlay(Capsule().stroke((e.kind == .sheng ? accent : Ink.soft).opacity(0.45), lineWidth: 0.6))
            .position(at)
            .transition(.opacity)
            .accessibilityHidden(true)
    }

    private func node(_ w: String, picked: [(label: String, edge: MingliTables.Edge)]) -> some View {
        let on = sel == w
        let near = picked.contains { $0.edge.from == w || $0.edge.to == w }
        let dim = sel != nil && !on && !near
        let ring = highlight.contains(w)
        let isDay = dayGan.flatMap(GanzhiRules.ganWuxing) == w
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            sel = on ? nil : w
        } label: {
            Text(w).font(Fonts.song(21, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(w))
                .frame(width: 46, height: 46)
                .background(on ? WuxingColor.of(w).opacity(0.16) : .clear, in: Circle())
                .background(Ink.card, in: Circle())
                .overlay(Circle().stroke(WuxingColor.of(w).opacity(on ? 0.9 : 0.5), lineWidth: on ? 2 : 1))
                .overlay(Circle().stroke(accent.opacity(ring || isDay ? 0.75 : 0), style: StrokeStyle(lineWidth: 1.4, dash: isDay ? [] : [3, 3])).padding(-5))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .opacity(dim ? 0.45 : 1)
        .accessibilityLabel("五行" + FW.comma + w + (isDay ? FW.comma + "日主所属" : "") + (labels[w].map { FW.comma + $0 } ?? ""))
        .accessibilityValue(on ? "已选" : "")
        .accessibilityHint("看它的生克四向")
    }

    private func draw(_ ctx: GraphicsContext, c: CGPoint, r: CGFloat, picked: [(label: String, edge: MingliTables.Edge)], phase: CGFloat) {
        let nodeR: CGFloat = 27
        let idx = Dictionary(uniqueKeysWithValues: GanzhiRules.wuxing.enumerated().map { ($0.element, $0.offset) })
        let lit = Set(picked.map(\.edge))
        for e in MingliTables.allEdges where shown(e) {
            guard let i = idx[e.from], let j = idx[e.to] else { continue }
            let on = lit.contains(e)
            let alpha: Double = lit.isEmpty ? 0.75 : (on ? 1 : 0.16)
            let width: CGFloat = on ? 2.6 : 1.4
            var path = Path()
            var tail = CGPoint.zero, head = CGPoint.zero
            if e.kind == .sheng {
                let a0 = Double(i) * 72, a1 = a0 + 72
                let d = Double(nodeR + 3) / Double(r) * 180 / .pi
                let n = 28
                for k in 0...n {
                    let a = a0 + d + (a1 - a0 - 2 * d) * Double(k) / Double(n)
                    let p = anglePoint(a, center: c, r: r)
                    if k == 0 { path.move(to: p) } else { path.addLine(to: p) }
                    if k == n - 1 { tail = p }
                    if k == n { head = p }
                }
                // 相生:虚线顺着生的方向流(dashPhase 递减 = 花纹往前走)
                ctx.stroke(path, with: .color(accent.opacity(alpha)), style: StrokeStyle(lineWidth: width, lineCap: .round, dash: [5, 5], dashPhase: -phase))
                ctx.stroke(arrowHead(head, from: tail, len: on ? 10 : 8), with: .color(accent.opacity(alpha)), style: StrokeStyle(lineWidth: width, lineCap: .round))
            } else {
                let (p, q) = trimmed(ringPoint(i, 5, center: c, r: r), ringPoint(j, 5, center: c, r: r), nodeR + 3)
                path.move(to: p); path.addLine(to: q)
                tail = p; head = q
                path.addPath(arrowHead(head, from: tail, len: on ? 10 : 8))
                ctx.stroke(path, with: .color((on ? Ink.text : Ink.soft).opacity(alpha)), style: StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round))
            }
        }
    }
}
