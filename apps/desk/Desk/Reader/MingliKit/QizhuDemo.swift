import SwiftUI
import UIKit

/// 起柱演示(底座件库 §2):五虎遁(年上起月)/ 五鼠遁(日上起时)。
/// 选一个干 → 口诀那一句亮起,十二格从起头一格一格数出来,上面一排天干随着走;点一格 → 这一格是怎么数到的。
/// 口诀取《三命通会·论遁月时》原文。减弱动态效果:不数,十二格一起淡入。
struct QizhuDemo: View {
    let accent: Color
    @State private var hour: Bool
    @State private var gan: String
    @State private var pick: Int?
    /// 已数出几格(0…12)。
    @State private var shown: Int = 12
    @State private var countToken = 0
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    /// 口诀(站内 QizhuDemo 同)。
    static let wuhu = ["甲己之年丙作首", "乙庚之岁戊为头", "丙辛之岁寻庚上", "丁壬壬位顺行流", "更有戊癸何处起\u{FF0C}甲寅之上好追求"]
    static let wushu = ["甲己还加甲", "乙庚丙作初", "丙辛从戊起", "丁壬庚子居", "戊癸何方发\u{FF0C}壬子是直途"]
    static let monthNames = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"]
    static let hourRange = ["23–1", "1–3", "3–5", "5–7", "7–9", "9–11", "11–13", "13–15", "15–17", "17–19", "19–21", "21–23"]

    init(hour: Bool = false, gan: String? = nil, selected: Int? = nil, accent: Color) {
        self.accent = accent
        _hour = State(initialValue: hour)
        _gan = State(initialValue: gan.flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲")
        _pick = State(initialValue: selected.flatMap { (0..<12).contains($0) ? $0 : nil })
    }

    private var order: [String] { hour ? GanzhiRules.zhi : MingliTables.monthOrder }
    private func label(_ i: Int) -> String { hour ? GanzhiRules.zhi[i] + "时 " + Self.hourRange[i] : Self.monthNames[i] }
    private func gz(_ i: Int) -> String {
        let z = order[i]
        let g = hour ? GanzhiRules.hourGan(dayGan: gan, hourZhi: z) : GanzhiRules.monthGan(yearGan: gan, monthZhi: z)
        return (g ?? "") + z
    }

    private func restart() {
        pick = nil
        if reduce { withAnimation(KitMotion.fade(0.3)) { shown = 12 } } else { shown = 0; countToken += 1 }
    }

    var body: some View {
        let verses = hour ? Self.wushu : Self.wuhu
        let heIdx = (GanzhiRules.ganIndex(gan) ?? 0) % 5
        let counting = shown < 12
        let cur = counting ? max(shown - 1, 0) : (pick ?? -1)
        let curGan = cur >= 0 ? String(gz(cur).prefix(1)) : nil
        VStack(alignment: .leading, spacing: 12) {
            TwoWay(names: ["年上起月 · 五虎遁", "日上起时 · 五鼠遁"], selected: hour ? 1 : 0, accent: accent, spokenPrefix: "起柱方式") { i in
                hour = i == 1; restart()
            }
            kitLabel(hour ? "日干" : "年干")
            EvenRows {
                ForEach(GanzhiRules.gan, id: \.self) { g in
                    PickCell(text: g, color: gColor(g), selected: g == gan, accent: accent, spoken: (hour ? "日干" : "年干") + FW.comma + g) {
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        gan = g; restart()
                    }
                }
            }
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(verses.enumerated()), id: \.offset) { i, line in
                    Text(line).font(Fonts.song(15.5, bold: i == heIdx, grow: Fonts.growGrid)).foregroundStyle(i == heIdx ? accent : Ink.soft)
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .background(i == heIdx ? accent.opacity(0.09) : .clear, in: RoundedRectangle(cornerRadius: 6))
                        .accessibilityLabel(line + (i == heIdx ? FW.comma + "当前这一句" : ""))
                }
            }
            // 天干一排:数到哪一格,这一格的天干亮
            HStack(spacing: 2) {
                ForEach(GanzhiRules.gan, id: \.self) { g in
                    Text(g).font(Fonts.song(15, bold: g == curGan, grow: Fonts.growGrid)).foregroundStyle(g == curGan ? Color.white : gColor(g))
                        .frame(maxWidth: .infinity, minHeight: 26)
                        .background(g == curGan ? accent : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 6))
                }
            }
            .accessibilityHidden(true)
            EvenRows(spacing: 6, minItem: 74, minHeight: 56) {
                ForEach(0..<12, id: \.self) { i in cell(i, cur: counting && i == cur) }
            }
            KitDetail(data: pick.flatMap { KitText.qizhu(gan: gan, hour: hour, index: $0) }, hint: "点一格\u{FF0C}看这个干支是怎么顺数出来的。", accent: accent)
            Text(BHAttr.text("起头的干定了\u{FF0C}后面只是顺着天干一格一格往下排\u{FF1B}**甲与己、乙与庚、丙与辛、丁与壬、戊与癸**这五对起的是同一个头\u{FF0C}所以口诀只有五句。", accent: accent, boldColor: Ink.text))
                .font(Fonts.sys(13, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
        .task(id: countToken) {
            guard countToken > 0 else { return }
            for k in 1...12 {
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(k == 1 ? 0.18 : 0.11))
                if Task.isCancelled { return }
                withAnimation(KitMotion.spring(0.26)) { shown = k }
            }
        }
        .kitDebugAuto { v in if GanzhiRules.isGan(v) { gan = v; restart() } }
    }

    private func cell(_ i: Int, cur: Bool) -> some View {
        let on = pick == i
        let s = gz(i)
        let visible = i < shown
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { pick = on ? nil : i; shown = 12 }
        } label: {
            VStack(spacing: 1) {
                ganzhiText(s, size: 19)
                Text(label(i)).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.7)
            }
            .opacity(visible ? 1 : 0)
            .scaleEffect(visible || reduce ? 1 : 0.85)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(on || cur ? accent.opacity(0.16) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(on || cur ? accent.opacity(0.7) : (i == 0 ? accent.opacity(0.4) : Ink.line), lineWidth: on || cur ? 1.4 : (i == 0 ? 1 : 0.5)))
            .overlay(alignment: .topLeading) {
                if i == 0 { Text("起").font(Fonts.sys(9.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent).padding(4) }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label(i) + FW.comma + s + (i == 0 ? FW.comma + "口诀起头" : ""))
        .accessibilityValue(on ? "已选" : "")
        .accessibilityAddTraits(.isButton)
    }
}
