import SwiftUI
import UIKit

/// 甲子轮(底座件库 §2):六十甲子分六旬。总览只画六个旬扇区(旬名大字、旬尾旬空、扇区外缘十柱的纳音色点);
/// 点一旬 → 展开成这一旬的大字环:十二个地支位,十柱按支落位,剩下的两位就是旬空(空着、标「空」)——旬空是怎么来的,一眼看得出。
/// 「走一遍」分步,走到哪一旬就展开哪一旬;点一柱 → 纳音、旬空;纳音五行可筛。减弱动态效果:不自动走、展开只淡入。
/// (第一批是 60 柱一圈小字,iPhone 上字小而密;2026-12-11 第二批改成这样。)
struct JiaziWheel: View {
    let accent: Color
    var highlight: Set<String> = []
    @State private var sel: Int?
    @State private var step: Int = -1
    @State private var playing = false
    @State private var filter: String?
    /// 展开的那一旬(0…5);nil = 六旬总览。
    @State private var xun: Int?
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    /// 当目录用(李虚中命书卷上,观数第 4 批):这一柱在书里的那一条——点了柱,详情下多一块「原书这一条 + 读这一条 ›」。
    struct Entry { let head: String; let text: String; let go: () -> Void }
    var entry: ((String) -> Entry?)? = nil

    init(selected: String? = nil, filter: String? = nil, accent: Color, highlight: Set<String> = [], entry: ((String) -> Entry?)? = nil) {
        self.accent = accent
        self.highlight = highlight
        self.entry = entry
        let i = selected.flatMap(GanzhiRules.jiaziIndex)
        _sel = State(initialValue: i)
        _filter = State(initialValue: filter.flatMap { GanzhiRules.wuxing.contains($0) ? $0 : nil })
        _xun = State(initialValue: i.map { $0 / 10 })
    }

    static func angle(_ i: Int) -> Double { Double(i) * 6 + 3 }
    private var active: Int? { sel ?? (step >= 0 ? step : nil) }

    private func open(_ k: Int?) {
        withAnimation(reduce ? KitMotion.fade(0.25) : KitMotion.spring(0.4)) { xun = k }
    }
    private func choose(_ i: Int?) {
        playing = false
        withAnimation(KitMotion.fade(0.18)) { sel = i }
        if let i, xun != i / 10 { open(i / 10) }
    }
    private func go(_ s: Int) {
        playing = false
        sel = nil
        step = max(-1, min(59, s))
        if step >= 0, xun != step / 10 { open(step / 10) }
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
            HStack(spacing: 8) {
                if let k = xun {
                    kitButton("六旬总览", icon: "circle.grid.cross", disabled: false, accent: accent) { sel = nil; open(nil) }
                    Spacer(minLength: 0)
                    kitButton("上一旬", icon: "chevron.left", disabled: false, accent: accent) { sel = nil; open((k + 5) % 6) }
                    kitButton("下一旬", icon: "chevron.right", disabled: false, accent: accent) { sel = nil; open((k + 1) % 6) }
                } else {
                    Text("点一旬\u{FF0C}展开它的十柱").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                }
            }
            KitDial(maxPhone: 400, maxPad: 560) { s in
                ZStack {
                    if let k = xun {
                        xunDial(k, s).id("x\(k)")
                            .transition(reduce ? .opacity : .opacity.combined(with: .scale(scale: 0.86)))
                    } else {
                        overview(s).id("all")
                            .transition(reduce ? .opacity : .opacity.combined(with: .scale(scale: 1.1)))
                    }
                }
            }
            player
            KitDetail(data: active.flatMap(KitText.jiazi) ?? xun.flatMap(KitText.jiaziXun), hint: "点一旬展开\u{FF0C}再点一柱\u{FF0C}看它的纳音与旬空\u{FF1B}或按「走一遍」。", accent: accent)
            if let i = active, let e = entry?(GanzhiRules.jiazi[i]) { entryBox(e) }
        }
        .task(id: playing) {
            guard playing else { return }
            while playing && step < 59 {
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(0.28))
                if Task.isCancelled || !playing { return }
                step += 1
                if xun != step / 10 { open(step / 10) }
            }
            playing = false
        }
        .kitDebugAuto { v in
            if v == "play" { sel = nil; playing = true } else if v.hasPrefix("xun"), let k = Int(v.dropFirst(3)) { open(k) } else if let n = Int(v) { go(n) } else if let i = GanzhiRules.jiaziIndex(v) { choose(i) }
        }
    }

    /// 书里这一条:头一句加重、往下摘一截,「读这一条 ›」。
    private func entryBox(_ e: Entry) -> some View {
        let rest = e.text.hasPrefix(e.head) ? String(e.text.dropFirst(e.head.count)) : e.text
        let tail = rest.count > 44 ? String(rest.prefix(44)) + "……" : rest
        return VStack(alignment: .leading, spacing: 8) {
            Text("原书这一条").font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(Ink.faint).accessibilityHidden(true)
            (Text(e.head).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundColor(accent) + Text(tail).font(Fonts.song(16, grow: Fonts.growGrid)).foregroundColor(Ink.text))
                .lineSpacing(3).fixedSize(horizontal: false, vertical: true)
            Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); e.go() } label: {
                HStack(spacing: 4) {
                    Text("读这一条").font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
                    Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).accessibilityHidden(true)
                }
                .foregroundStyle(.white).padding(.horizontal, 12).frame(minHeight: 40)
                .background(accent, in: Capsule()).contentShape(Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("读这一条" + FW.comma + e.head)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
        .transition(.opacity)
    }

    // MARK: 总览:六个旬扇区

    private func overview(_ s: CGFloat) -> some View {
        let c = CGPoint(x: s / 2, y: s / 2)
        let rOut = s / 2 - 8, rIn = s * 0.17
        return ZStack {
            Canvas { ctx, _ in
                for k in 0..<6 {
                    let a0 = Double(k) * 60 + 1.2, a1 = Double(k + 1) * 60 - 1.2
                    var p = Path()
                    p.addArc(center: c, radius: rOut, startAngle: .degrees(a0 - 90), endAngle: .degrees(a1 - 90), clockwise: false)
                    p.addArc(center: c, radius: rIn, startAngle: .degrees(a1 - 90), endAngle: .degrees(a0 - 90), clockwise: true)
                    p.closeSubpath()
                    let hasHL = (0..<10).contains { highlight.contains(GanzhiRules.jiazi[k * 10 + $0]) }
                    let isAct = active.map { $0 / 10 == k } ?? false
                    ctx.fill(p, with: .color(isAct ? accent.opacity(0.14) : (k % 2 == 0 ? Ink.paper.opacity(0.7) : Ink.paper.opacity(0.35))))
                    ctx.stroke(p, with: .color(hasHL || isAct ? accent.opacity(0.7) : Ink.line), style: StrokeStyle(lineWidth: hasHL || isAct ? 1.4 : 0.8, dash: hasHL && !isAct ? [3, 3] : []))
                    // 外缘十柱的纳音色点(两柱一音,一对一段)
                    for j in stride(from: 0, to: 10, by: 2) {
                        let gz = GanzhiRules.jiazi[k * 10 + j]
                        let nw = GanzhiRules.nayinWuxing(gz) ?? ""
                        let hit = filter.map { $0 == nw }
                        let b0 = Double(k) * 60 + Double(j) * 6 + 4, b1 = b0 + 12 - 3
                        var arc = Path()
                        arc.addArc(center: c, radius: rOut - 9, startAngle: .degrees(b0 - 90), endAngle: .degrees(b1 - 90), clockwise: false)
                        ctx.stroke(arc, with: .color(WuxingColor.of(nw).opacity(hit == false ? 0.15 : (hit == true ? 1 : 0.75))), style: StrokeStyle(lineWidth: hit == true ? 8 : 6, lineCap: .round))
                    }
                }
            }
            ForEach(0..<6, id: \.self) { k in
                let head = GanzhiRules.jiazi[k * 10]
                let n = filter.map { f in (0..<10).filter { GanzhiRules.nayinWuxing(GanzhiRules.jiazi[k * 10 + $0]) == f }.count }
                VStack(spacing: 2) {
                    Text(head + "旬").font(Fonts.song(max(15, s * 0.05), bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                    Text(GanzhiRules.jiazi[k * 10] + "…" + GanzhiRules.jiazi[k * 10 + 9]).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                    Text((GanzhiRules.xunKong(head) ?? []).joined() + "空").font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                    if let n, let f = filter { Text(f + " × \(n)").font(Fonts.sys(10.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(f)) }
                }
                .fixedSize()
                .position(anglePoint(Double(k) * 60 + 30, center: c, r: (rOut + rIn) / 2 - 4))
                .allowsHitTesting(false)
            }
            VStack(spacing: 2) {
                Text("六十甲子").font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                Text("十柱一旬 · 六旬").font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            .position(c).allowsHitTesting(false)
        }
        .contentShape(Rectangle())
        .onTapGesture { p in
            let dx = p.x - c.x, dy = p.y - c.y, d = hypot(dx, dy)
            guard d > rIn, d < rOut + 6 else { return }
            var deg = atan2(dy, dx) * 180 / .pi + 90
            if deg < 0 { deg += 360 }
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            open(Int(deg / 60) % 6)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("六十甲子\u{FF0C}六旬总览")
        .accessibilityValue("轻点一旬展开")
        .accessibilityHint("上下轻扫换一旬并展开")
        .accessibilityAdjustableAction { d in open(d == .increment ? 0 : 5) }
    }

    // MARK: 展开一旬:十二支位,十柱落位、两位空

    private func xunDial(_ k: Int, _ s: CGFloat) -> some View {
        let c = CGPoint(x: s / 2, y: s / 2)
        let r = s / 2 - 46
        let z0 = GanzhiRules.zhiIndex(String(GanzhiRules.jiazi[k * 10].last!)) ?? 0
        let fs = max(19, min(25, s * 0.062))
        let act = active
        return ZStack {
            Canvas { ctx, _ in
                ctx.stroke(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r)), with: .color(Ink.line), lineWidth: 0.8)
                // 纳音色弧:两柱一段,画在圈外
                for j in stride(from: 0, to: 10, by: 2) {
                    let gz = GanzhiRules.jiazi[k * 10 + j]
                    let nw = GanzhiRules.nayinWuxing(gz) ?? ""
                    let hit = filter.map { $0 == nw }
                    let a0 = Double(j) * 30 - 12, a1 = Double(j + 1) * 30 + 12
                    var arc = Path()
                    arc.addArc(center: c, radius: r + 34, startAngle: .degrees(a0 - 90), endAngle: .degrees(a1 - 90), clockwise: false)
                    ctx.stroke(arc, with: .color(WuxingColor.of(nw).opacity(hit == false ? 0.15 : (hit == true ? 1 : 0.7))), style: StrokeStyle(lineWidth: hit == true ? 7 : 5, lineCap: .round))
                }
            }
            .accessibilityHidden(true)
            // 纳音名:每段弧外侧
            ForEach(0..<5, id: \.self) { m in
                let gz = GanzhiRules.jiazi[k * 10 + m * 2]
                Text(GanzhiRules.nayin(gz) ?? "").font(Fonts.sys(10, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(GanzhiRules.nayinWuxing(gz) ?? ""))
                    .fixedSize().padding(.horizontal, 2).background(Ink.card.opacity(0.85), in: Capsule())
                    .position(anglePoint(Double(m * 2) * 30 + 15, center: c, r: r + 34))
                    .accessibilityHidden(true)
            }
            ForEach(0..<12, id: \.self) { j in slot(k, j, z0: z0, c: c, r: r, fs: fs, act: act) }
            xunCenter(k, act: act, size: r * 1.15).position(c)
        }
        .accessibilityElement(children: .contain)
    }

    @ViewBuilder private func slot(_ k: Int, _ j: Int, z0: Int, c: CGPoint, r: CGFloat, fs: CGFloat, act: Int?) -> some View {
        let p = anglePoint(Double(j) * 30, center: c, r: r)
        if j < 10 {
            pillarSlot(k * 10 + j, fs: fs, act: act).position(p)
        } else {
            kongSlot(GanzhiRules.zhi[(z0 + j) % 12], fs: fs).position(p)
        }
    }

    private func pillarSlot(_ i: Int, fs: CGFloat, act: Int?) -> some View {
        let gz = GanzhiRules.jiazi[i]
        let g = String(gz.prefix(1)), z = String(gz.suffix(1))
        let nw: String = GanzhiRules.nayinWuxing(gz) ?? ""
        let dim: Bool = filter.map { $0 != nw } ?? false
        let on: Bool = act == i
        let hl: Bool = highlight.contains(gz)
        let stroke: Color = on ? accent.opacity(0.85) : (hl ? accent.opacity(0.6) : Ink.line)
        let style = StrokeStyle(lineWidth: on ? 1.8 : 1, dash: hl && !on ? [3, 3] : [])
        let spoken: String = "第 \(i + 1) 位" + FW.comma + gz + FW.comma + "纳音" + (GanzhiRules.nayin(gz) ?? "")
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            choose(sel == i ? nil : i)
        } label: {
            VStack(spacing: 0) {
                Text(g).font(Fonts.song(fs, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(g))
                Text(z).font(Fonts.song(fs, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(z))
            }
            .frame(width: fs * 1.6, height: fs * 2.3)
            .background(on ? accent.opacity(0.2) : Ink.card, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(stroke, style: style))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(dim ? 0.3 : 1)
        .accessibilityLabel(spoken)
        .accessibilityValue(on ? "已选" : "")
    }

    /// 旬空:这两个支位,这一旬的天干已经用完。
    private func kongSlot(_ z: String, fs: CGFloat) -> some View {
        VStack(spacing: 1) {
            Text(z).font(Fonts.song(fs * 0.85, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(z).opacity(0.55))
            Text("空").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent)
        }
        .frame(width: fs * 1.6, height: fs * 2.3)
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(accent.opacity(0.7), style: StrokeStyle(lineWidth: 1.2, dash: [4, 3])))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(z + FW.comma + "旬空")
    }

    private func xunCenter(_ k: Int, act: Int?, size: CGFloat) -> some View {
        let head = GanzhiRules.jiazi[k * 10]
        return VStack(spacing: 3) {
            if let i = act, i / 10 == k {
                let gz = GanzhiRules.jiazi[i]
                Text("第 \(i + 1) 位").font(Fonts.num(11, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                ganzhiText(gz, size: 32)
                Text(GanzhiRules.nayin(gz) ?? "").font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(GanzhiRules.nayinWuxing(gz) ?? ""))
            } else {
                Text(head + "旬").font(Fonts.song(22, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
            }
            Text("十柱走过十支\u{FF0C}余" + (GanzhiRules.xunKong(head) ?? []).joined() + "为空").font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                .multilineTextAlignment(.center)
        }
        .frame(width: size, height: size)
        .allowsHitTesting(false)
    }

    private var player: some View {
        let progress: String = step < 0 ? (reduce ? "用「上一步 / 下一步」走\u{FF0C}或直接点一旬、一柱" : "按「走一遍」从甲子起\u{FF0C}或直接点一旬、一柱")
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
