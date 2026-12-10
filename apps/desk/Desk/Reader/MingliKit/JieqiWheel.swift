import SwiftUI
import UIKit

/// 节气年轮(底座件库 §2):二十四节气一圈(立春在正上方),节(换月)长刻度、中气短刻度;内圈十二个月,月干按五虎遁排出。
/// 拖指针(或按「上一气 / 下一气」)→ 月柱只在「节」上换,年柱只在立春换——指针越过立春,年柱换一位。
/// 点一个节气 → 它是节还是中气、换不换月。书桌不带历法:年份只是「某个干支年」;白话里那一份预算好的交节时刻(某一年)照列在详情里。
/// 减弱动态效果:指针不转动,直接跳;年柱、月柱换时只淡入。
struct JieqiWheel: View {
    /// 白话那一份:某一公历年的交节时刻(构建期用历法库算好的)。
    struct Timetable: Equatable {
        var year: Int
        /// 立春之后的那个年柱。
        var yearPillar: String
        /// 指针位置(以这一年立春为 0,节气为单位)→ 交节时刻。只有「节」。
        var jieTimes: [Int: String]
        /// 元旦、春节那两行(「元旦 01-01:年柱乙巳、月柱戊子——都不换」)。
        var civil: [String]
    }

    let accent: Color
    var timetable: Timetable? = nil
    @State private var base: Int          // 指针转过第 0 圈立春后的年柱(六十甲子下标)
    @State private var p: Double          // 指针位置:立春 = 0,每个节气 1
    @State private var sel: Int?
    @State private var dragLast: Double?
    @State private var flashY = 0
    @State private var flashM = 0
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    init(yearGan: String? = nil, yearPillar: String? = nil, timetable: Timetable? = nil, position: Double = -1.5, selected: Int? = nil, accent: Color) {
        self.accent = accent
        self.timetable = timetable
        var b = 0
        if let y = timetable?.yearPillar ?? yearPillar, let i = GanzhiRules.jiaziIndex(y) { b = i }
        else if let g = yearGan, let i = GanzhiRules.jiazi.firstIndex(where: { $0.hasPrefix(g) }) { b = i }
        _base = State(initialValue: b)
        _p = State(initialValue: position)
        _sel = State(initialValue: selected.flatMap { (0..<24).contains($0) ? $0 : nil })
    }

    // MARK: 由指针算出

    private var turn: Int { Int(floor(p / 24)) }
    private var yearIdx: Int { ((base + turn) % 60 + 60) % 60 }
    private var yearPillar: String { GanzhiRules.jiazi[yearIdx] }
    private var term: Int { min(max(Int(floor(p - Double(turn) * 24)), 0), 23) }
    private var monthZhi: String { MingliTables.monthOrder[term / 2] }
    private var monthPillar: String { (GanzhiRules.monthGan(yearGan: String(yearPillar.first!), monthZhi: monthZhi) ?? "") + monthZhi }

    private func move(to np: Double, animated: Bool) {
        let oldY = yearPillar, oldM = monthPillar
        if animated && !reduce { withAnimation(KitMotion.spring(0.32)) { p = np } } else { p = np }
        if oldY != yearPillar { flashY += 1 }
        if oldM != monthPillar { flashM += 1 }
        if oldY != yearPillar || oldM != monthPillar {
            UIImpactFeedbackGenerator(style: oldY != yearPillar ? .medium : .light).impactOccurred()
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let t = timetable {
                Text(verbatim: "以 \(t.year) 年为例\u{FF08}立春后为" + t.yearPillar + "年\u{FF09}\u{FF1B}交节时刻按北京时间\u{FF0C}点节气看。")
                    .font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            }
            KitDial(maxPhone: 390, maxPad: 540) { s in dial(s) }
            HStack(spacing: 8) {
                kitButton("上一气", icon: "chevron.left", disabled: false, accent: accent) { move(to: (p - 0.5).rounded(.down) - 0.5, animated: true) }
                kitButton("下一气", icon: "chevron.right", disabled: false, accent: accent) { move(to: (p + 0.5).rounded(.down) + 0.5, animated: true) }
                Spacer(minLength: 0)
                if timetable == nil {
                    Button { withAnimation(KitMotion.fade(0.2)) { base = (base + 1) % 60 } } label: {
                        Text("换一年").font(Fonts.sys(13, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(accent)
                            .padding(.horizontal, 10).frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("基准年往后挪一位")
                }
            }
            Text("指针可拖\u{FF1A}越过「节」月柱换\u{FF0C}越过中气不换\u{FF1B}越过立春年柱才换。").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                .fixedSize(horizontal: false, vertical: true)
            if let t = timetable, !t.civil.isEmpty {
                VStack(alignment: .leading, spacing: 3) {
                    ForEach(t.civil, id: \.self) { l in Text(l).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft) }
                }
            }
            KitDetail(data: sel.flatMap { KitText.jieqiTerm($0, time: time(of: $0)) }, hint: "点圈上一个节气\u{FF0C}看它是节还是中气、换不换月。", accent: accent)
        }
        .kitDebugAuto { v in if let x = Double(v) { move(to: x, animated: true) } }
    }

    /// 这个节气离指针最近的一次交节时刻(白话那一份才有)。
    private func time(of t: Int) -> String? {
        guard let tt = timetable, t % 2 == 0 else { return nil }
        let cands = tt.jieTimes.keys.filter { (($0 % 24) + 24) % 24 == t }
        guard let k = cands.min(by: { abs(Double($0) - p) < abs(Double($1) - p) }) else { return nil }
        return tt.jieTimes[k]
    }

    private func dial(_ s: CGFloat) -> some View {
        let c = CGPoint(x: s / 2, y: s / 2)
        let rL = s / 2 - 20
        let rT = rL - 22
        let rM1 = rT - 18, rM0 = rM1 - 44
        return ZStack {
            Canvas { ctx, _ in draw(ctx, c: c, rT: rT, rM0: rM0, rM1: rM1) }
                .accessibilityHidden(true)
            ForEach(0..<24, id: \.self) { t in
                termLabel(t).position(anglePoint(Double(t) * 15, center: c, r: rL))
            }
            ForEach(0..<12, id: \.self) { m in
                let z = MingliTables.monthOrder[m]
                let gz = (GanzhiRules.monthGan(yearGan: String(yearPillar.first!), monthZhi: z) ?? "") + z
                ganzhiText(gz, size: 13, bold: m == term / 2)
                    .opacity(m == term / 2 ? 1 : 0.7)
                    .position(anglePoint(Double(m) * 30 + 15, center: c, r: (rM0 + rM1) / 2))
                    .accessibilityHidden(true)
            }
            // 指针
            ZStack {
                Capsule().fill(accent).frame(width: 2.4, height: rT - rM1 + 4).offset(y: -(rT + rM1 - 4) / 2)
                Circle().fill(accent).frame(width: 9, height: 9).offset(y: -rT)
            }
            .frame(width: s, height: s)
            .rotationEffect(.degrees(p * 15))
            .allowsHitTesting(false)
            // 拖指针只认节气圈与月份那一圈(圆环);盘心、圈外照旧能上下滚动页面
            Color.clear
                .contentShape(RingBand(inner: rM0 - 6, outer: rT + 6), eoFill: true)
                .gesture(drag(c))
            centerCard.position(c)
        }
        .accessibilityElement(children: .contain)
        .accessibilityAdjustableAction { d in move(to: d == .increment ? (p + 0.5).rounded(.down) + 0.5 : (p - 0.5).rounded(.down) - 0.5, animated: false) }
    }

    private func drag(_ c: CGPoint) -> some Gesture {
        DragGesture(minimumDistance: 4).onChanged { v in
            let a = angle(v.location, c)
            if let last = dragLast {
                var d = a - last
                if d > 180 { d -= 360 }
                if d < -180 { d += 360 }
                move(to: p + d / 15, animated: false)
            }
            dragLast = a
        }.onEnded { _ in
            dragLast = nil
            move(to: p.rounded(.down) + 0.5, animated: true)
        }
    }

    private func angle(_ q: CGPoint, _ c: CGPoint) -> Double {
        var a = atan2(q.y - c.y, q.x - c.x) * 180 / .pi + 90
        if a < 0 { a += 360 }
        return a
    }

    private var centerSpoken: String {
        let a: String = "年柱" + yearPillar + FW.comma + "月柱" + monthPillar
        return a + FW.comma + GanzhiRules.jieqi24[term].name + "之后"
    }

    private var centerCard: some View {
        VStack(spacing: 4) {
            pillarRow("年柱", yearPillar, flash: flashY)
            pillarRow("月柱", monthPillar, flash: flashM)
            Text(GanzhiRules.jieqi24[term].name + "之后").font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
        .padding(8)
        .background(Ink.card.opacity(0.95), in: RoundedRectangle(cornerRadius: 12))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(centerSpoken)
        .accessibilityHint("上下轻扫走一个节气")
    }

    private func pillarRow(_ label: String, _ gz: String, flash: Int) -> some View {
        HStack(spacing: 6) {
            Text(label).font(Fonts.sys(10.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            ganzhiText(gz, size: 21)
                .id(gz)
                .transition(.opacity)
                .padding(.horizontal, 4)
                .modifier(KitFlash(trigger: flash, color: accent, reduce: reduce))
        }
        .animation(KitMotion.fade(0.25), value: gz)
    }

    private func termLabel(_ t: Int) -> some View {
        let tm = GanzhiRules.jieqi24[t]
        let on = sel == t
        let here = term == t
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { sel = on ? nil : t }
        } label: {
            Text(tm.name).font(Fonts.sys(tm.isJie ? 11.5 : 10.5, weight: tm.isJie ? .semibold : .regular, grow: Fonts.growGrid))
                .foregroundStyle(on ? Color.white : (t == 0 ? accent : (tm.isJie ? Ink.text : Ink.faint)))
                .lineLimit(1).fixedSize()
                .padding(.horizontal, 4).padding(.vertical, 2)
                .background(on ? accent : (here ? accent.opacity(0.14) : .clear), in: Capsule())
                .frame(minWidth: 36, minHeight: 34)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tm.name + FW.comma + (tm.isJie ? "节" : "中气"))
        .accessibilityValue(on ? "已选" : "")
    }

    private func draw(_ ctx: GraphicsContext, c: CGPoint, rT: CGFloat, rM0: CGFloat, rM1: CGFloat) {
        ctx.stroke(Path(ellipseIn: CGRect(x: c.x - rT, y: c.y - rT, width: 2 * rT, height: 2 * rT)), with: .color(Ink.line), lineWidth: 1)
        for t in 0..<24 {
            let jie = t % 2 == 0
            var p = Path()
            p.move(to: anglePoint(Double(t) * 15, center: c, r: rT - (jie ? 12 : 5)))
            p.addLine(to: anglePoint(Double(t) * 15, center: c, r: rT + (jie ? 8 : 3)))
            ctx.stroke(p, with: .color(t == 0 ? accent : (jie ? Ink.text.opacity(0.7) : Ink.faint)), lineWidth: t == 0 ? 3 : (jie ? 1.6 : 1))
        }
        // 十二个月:从各自的节起,一月一段
        for m in 0..<12 {
            let a0 = Double(m) * 30 - 90 + 0.6, a1 = a0 + 30 - 1.2
            var w = Path()
            w.addArc(center: c, radius: rM1, startAngle: .degrees(a0), endAngle: .degrees(a1), clockwise: false)
            w.addArc(center: c, radius: rM0, startAngle: .degrees(a1), endAngle: .degrees(a0), clockwise: true)
            w.closeSubpath()
            let z = MingliTables.monthOrder[m]
            ctx.fill(w, with: .color(m == term / 2 ? accent.opacity(0.2) : WuxingColor.of(GanzhiRules.zhiWuxing(z) ?? "").opacity(0.07)))
        }
        // 立春:年界
        ctx.draw(Text("年界").font(Fonts.sys(9, weight: .bold, grow: Fonts.growGrid)).foregroundColor(accent), at: anglePoint(0, center: c, r: rM0 - 10))
    }
}

/// 换了就闪一下(年柱、月柱):主题色底一亮一灭;减弱动态效果时不闪。
struct KitFlash: ViewModifier {
    let trigger: Int
    let color: Color
    let reduce: Bool
    @State private var lit = false
    func body(content: Content) -> some View {
        content
            .background(RoundedRectangle(cornerRadius: 6).fill(color.opacity(lit ? 0.25 : 0)))
            .onChange(of: trigger) { _, _ in
                guard !reduce else { return }
                withAnimation(.easeOut(duration: 0.12 * KitMotion.slow)) { lit = true }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5 * KitMotion.slow) { withAnimation(.easeOut(duration: 0.4 * KitMotion.slow)) { lit = false } }
            }
    }
}

/// 圆环(拖指针的手势区)。
struct RingBand: Shape {
    let inner: CGFloat
    let outer: CGFloat
    func path(in rect: CGRect) -> Path {
        let c = CGPoint(x: rect.midX, y: rect.midY)
        var p = Path()
        p.addEllipse(in: CGRect(x: c.x - outer, y: c.y - outer, width: 2 * outer, height: 2 * outer))
        p.addEllipse(in: CGRect(x: c.x - inner, y: c.y - inner, width: 2 * inner, height: 2 * inner))
        return p
    }
}
