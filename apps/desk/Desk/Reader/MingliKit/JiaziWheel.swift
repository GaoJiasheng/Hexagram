import SwiftUI
import UIKit

/// 甲子轮(底座件库 §2):六十甲子一圈(干在外、支在内),每六十度一旬,旬尾外标这一旬的旬空;
/// 干外一圈色弧是纳音(两柱同纳一音,按纳音五行着色)。「走一遍」分步,指针一格一格转;点一柱 → 纳音、旬空;纳音五行可筛。
/// 轮形放得下 iPhone(不再是被裁的 10×12 网格)。减弱动态效果:不自动走、指针不转,只淡入。
struct JiaziWheel: View {
    let accent: Color
    var highlight: Set<String> = []
    @State private var sel: Int?
    @State private var step: Int = -1
    @State private var playing = false
    @State private var filter: String?
    @State private var needle: Double = 3
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    init(selected: String? = nil, filter: String? = nil, accent: Color, highlight: Set<String> = []) {
        self.accent = accent
        self.highlight = highlight
        let i = selected.flatMap(GanzhiRules.jiaziIndex)
        _sel = State(initialValue: i)
        _filter = State(initialValue: filter.flatMap { GanzhiRules.wuxing.contains($0) ? $0 : nil })
        _needle = State(initialValue: Self.angle(i ?? 0))
    }

    static func angle(_ i: Int) -> Double { Double(i) * 6 + 3 }
    private var active: Int? { sel ?? (step >= 0 ? step : nil) }

    private func point(to i: Int) {
        let t = KitMotion.nearest(Self.angle(i), to: needle)
        if reduce { needle = t } else { withAnimation(KitMotion.spring(0.3)) { needle = t } }
    }
    private func choose(_ i: Int?) {
        playing = false
        withAnimation(KitMotion.fade(0.18)) { sel = i }
        if let i { point(to: i) }
    }
    private func go(_ s: Int) {
        playing = false
        sel = nil
        step = max(-1, min(59, s))
        if step >= 0 { point(to: step) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            kitLabel("按纳音五行筛")
            EvenRows {
                ForEach(GanzhiRules.wuxing, id: \.self) { w in
                    PickCell(text: w, color: WuxingColor.of(w), selected: filter == w, accent: accent, spoken: "纳音属" + w, size: 18) {
                        withAnimation(KitMotion.fade(0.2)) { filter = filter == w ? nil : w }
                    }
                }
            }
            KitDial(maxPhone: 400, maxPad: 560) { s in dial(s) }
            player
            KitDetail(data: active.flatMap(KitText.jiazi), hint: "点圈上任一柱\u{FF0C}看它的纳音与旬空\u{FF1B}或按「走一遍」。", accent: accent)
        }
        .task(id: playing) {
            guard playing else { return }
            while playing && step < 59 {
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(0.24))
                if Task.isCancelled || !playing { return }
                step += 1
                point(to: step)
            }
            playing = false
        }
        .kitDebugAuto { v in
            if v == "play" { sel = nil; playing = true } else if let n = Int(v) { go(n) } else if let i = GanzhiRules.jiaziIndex(v) { choose(i) }
        }
    }

    private func dial(_ s: CGFloat) -> some View {
        let c = CGPoint(x: s / 2, y: s / 2)
        let rG = s / 2 - 40
        let rZ = rG - max(13, s * 0.04)
        let fs = max(10, min(15, s * 0.034))
        let act = active
        return ZStack {
            Canvas { ctx, _ in draw(ctx, c: c, rG: rG, rZ: rZ, fs: fs, act: act) }
            // 指针:盘心到当前一柱,整根转(沿弧)
            ZStack {
                Capsule().fill(accent.opacity(act == nil ? 0 : 0.55)).frame(width: 2, height: rZ - 14 - (rZ - 46))
                    .offset(y: -((rZ - 14) + (rZ - 46)) / 2)
            }
            .frame(width: s, height: s)
            .rotationEffect(.degrees(needle))
            .allowsHitTesting(false)
            centerCard(rZ - 48).position(c)
        }
        .contentShape(Rectangle())
        .onTapGesture { p in
            let dx = p.x - c.x, dy = p.y - c.y, d = hypot(dx, dy)
            guard d > rZ - 26, d < rG + 36 else { return }
            var deg = atan2(dy, dx) * 180 / .pi + 90
            if deg < 0 { deg += 360 }
            let i = Int(deg / 6) % 60
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            choose(sel == i ? nil : i)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("六十甲子盘")
        .accessibilityValue(act.map { i in KitText.jiazi(i).map { ([$0.title] + $0.lines.map(BHText.plain)).joined(separator: FW.semi) } ?? "" } ?? "未选")
        .accessibilityHint("上下轻扫换一柱")
        .accessibilityAdjustableAction { d in
            let cur = act ?? -1
            choose(d == .increment ? (cur + 1) % 60 : (cur + 59) % 60)
        }
    }

    private func centerCard(_ r: CGFloat) -> some View {
        let gz = active.map { GanzhiRules.jiazi[$0] }
        return VStack(spacing: 2) {
            if let i = active, let gz {
                Text("第 \(i + 1) 位").font(Fonts.num(11, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                ganzhiText(gz, size: 30)
                let ny = GanzhiRules.nayin(gz) ?? ""
                Text(ny).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(GanzhiRules.nayinWuxing(gz) ?? ""))
                Text((GanzhiRules.xun(gz) ?? "") + "旬 · " + (GanzhiRules.xunKong(gz) ?? []).joined() + "空").font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            } else {
                Text("六十甲子").font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                Text("十柱一旬 · 六旬").font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
        }
        .id(active ?? -1)
        .transition(.opacity)
        .frame(width: max(r * 2, 80), height: max(r * 2, 80))
        .allowsHitTesting(false)
    }

    private var player: some View {
        let progress: String = step < 0 ? (reduce ? "用「上一步 / 下一步」走\u{FF0C}或直接点任一柱" : "按「走一遍」从甲子起\u{FF0C}或直接点任一柱")
            : "第 \(step + 1) 位 / 60 · " + GanzhiRules.jiazi[step] + (step == 59 ? "——下一步回到甲子" : "")
        return VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                kitButton("上一步", icon: "backward.end.fill", disabled: step <= -1, accent: accent) { go(step - 1) }
                if !reduce {
                    kitButton(playing ? "暂停" : "走一遍", icon: playing ? "pause.fill" : "play.fill", disabled: false, accent: accent) {
                        sel = nil
                        if step >= 59 { step = -1 }
                        playing.toggle()
                    }
                }
                kitButton("下一步", icon: "forward.end.fill", disabled: step >= 59, accent: accent) { go(step + 1) }
            }
            Text(progress).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        }
    }

    private func draw(_ ctx: GraphicsContext, c: CGPoint, rG: CGFloat, rZ: CGFloat, fs: CGFloat, act: Int?) {
        // 旬界与旬名
        for k in 0..<6 {
            var p = Path()
            p.move(to: anglePoint(Double(k) * 60, center: c, r: rZ - 12))
            p.addLine(to: anglePoint(Double(k) * 60, center: c, r: rG + 18))
            ctx.stroke(p, with: .color(Ink.soft.opacity(0.5)), lineWidth: 1)
            let head = GanzhiRules.jiazi[k * 10]
            ctx.draw(Text(head + "旬").font(Fonts.sys(max(9, fs - 1.5), weight: .semibold, grow: Fonts.growGrid)).foregroundColor(Ink.faint),
                     at: anglePoint(Double(k) * 60 + 30, center: c, r: rZ - 26))
            // 旬尾之外标旬空
            let kong = (GanzhiRules.xunKong(head) ?? []).joined()
            ctx.draw(Text(kong + "空").font(Fonts.sys(max(8.5, fs - 2), weight: .medium, grow: Fonts.growGrid)).foregroundColor(accent.opacity(0.85)),
                     at: anglePoint(Double(k) * 60 + 51, center: c, r: rG + 30))
        }
        for i in 0..<60 {
            let gz = GanzhiRules.jiazi[i]
            let g = String(gz.first!), z = String(gz.last!)
            let a = Self.angle(i)
            let nw = GanzhiRules.nayinWuxing(gz) ?? ""
            let hit = filter.map { $0 == nw }
            let isAct = act == i
            let hl = highlight.contains(gz)
            let alpha: Double = hit == false ? 0.25 : 1
            // 纳音色弧:两柱一段
            if i % 2 == 0 {
                var arc = Path()
                arc.addArc(center: c, radius: rG + 13, startAngle: .degrees(a - 3 + 0.8 - 90), endAngle: .degrees(a + 9 - 0.8 - 90), clockwise: false)
                ctx.stroke(arc, with: .color(WuxingColor.of(nw).opacity(hit == true ? 1 : (hit == false ? 0.15 : 0.7))), style: StrokeStyle(lineWidth: hit == true ? 7 : 5, lineCap: .butt))
            }
            if isAct || hl {
                let pg = anglePoint(a, center: c, r: (rG + rZ) / 2)
                let box = CGRect(x: pg.x - fs * 0.85, y: pg.y - (rG - rZ) / 2 - fs * 0.75, width: fs * 1.7, height: (rG - rZ) + fs * 1.5)
                let path = Path(roundedRect: box, cornerRadius: 5).applying(rotate(about: pg, deg: a))
                if isAct { ctx.fill(path, with: .color(accent.opacity(0.22))) }
                ctx.stroke(path, with: .color(accent.opacity(isAct ? 0.9 : 0.6)), style: StrokeStyle(lineWidth: isAct ? 1.4 : 1, dash: isAct ? [] : [2.5, 2.5]))
            }
            let bold = isAct || hl || hit == true
            ctx.draw(Text(g).font(Fonts.song(fs, bold: bold, grow: Fonts.growGrid)).foregroundColor(gColor(g).opacity(alpha)), at: anglePoint(a, center: c, r: rG))
            ctx.draw(Text(z).font(Fonts.song(fs, bold: bold, grow: Fonts.growGrid)).foregroundColor(gColor(z).opacity(alpha)), at: anglePoint(a, center: c, r: rZ))
        }
    }

    /// 绕 p 转 deg 度(把一格的框转成沿半径方向)。
    private func rotate(about p: CGPoint, deg: Double) -> CGAffineTransform {
        CGAffineTransform(translationX: p.x, y: p.y).rotated(by: deg * .pi / 180).translatedBy(x: -p.x, y: -p.y)
    }
}

/// 件里的一枚圆角按钮(上一步 / 走一遍 / 下一步)。
func kitButton(_ t: String, icon: String, disabled: Bool, accent: Color = Ink.cinnabar, action: @escaping () -> Void) -> some View {
    Button(action: action) {
        HStack(spacing: 5) {
            Image(systemName: icon).font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid)).accessibilityHidden(true)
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
