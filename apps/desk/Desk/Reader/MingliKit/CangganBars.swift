import SwiftUI
import UIKit

/// 藏干柱(底座件库 §2):十二支各一根竖条(寅月起),本气 / 中气 / 余气分段(《渊海子平》藏干歌);
/// 「人元司令」开关:改按《三命通会·论人元司事》那两张表分段,段长 = 司令日数(两表并陈、照录,篇末醉醒子之驳一并列出)。
/// 点一段 → 是谁、几分 / 几日、原文哪句。iPhone 上一排放不下:可横滑,右缘渐隐提示。
struct CangganBars: View {
    let accent: Color
    var highlight: Set<String> = []
    /// 给了日主,详情里多一句「对日主是什么」。
    var dayGan: String? = nil
    @State private var siling: Bool
    @State private var source: Int
    @State private var sel: Sel?
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    struct Sel: Equatable { let zhi: String; let j: Int }

    init(siling: Bool = false, source: Int = 0, selected: String? = nil, dayGan: String? = nil, accent: Color, highlight: Set<String> = []) {
        self.accent = accent
        self.highlight = highlight
        self.dayGan = dayGan.flatMap { GanzhiRules.isGan($0) ? $0 : nil }
        _siling = State(initialValue: siling)
        _source = State(initialValue: min(max(source, 0), 1))
        _sel = State(initialValue: selected.flatMap { GanzhiRules.isZhi($0) ? Sel(zhi: $0, j: 0) : nil })
    }

    private var src: MingliTables.SilingSource { MingliTables.SilingSource.allCases[source] }
    static let barH: CGFloat = 176
    static let colW: CGFloat = 42

    /// 一根柱上的各段:(字, 五行色所属, 段长占比, 段里的小字, 读屏)。藏干歌模式下段长只示主次(3 : 2 : 1)。
    private func segs(_ z: String) -> [(text: String, wx: String, frac: CGFloat, sub: String, spoken: String)] {
        if siling {
            let ss = MingliTables.siling(z, src)
            let total = CGFloat(max(30, ss.reduce(0) { $0 + $1.days }))
            return ss.map { s in
                (s.gan ?? s.name, s.wuxing, CGFloat(s.days) / total, "\(s.days)日", s.name + "\(s.days)日")
            }
        }
        let cg = GanzhiRules.cangGan(z) ?? []
        let w: [CGFloat] = [3, 2, 1]
        let sum = cg.indices.reduce(CGFloat(0)) { $0 + w[$1] }
        return cg.enumerated().map { j, g in
            (g, GanzhiRules.ganWuxing(g) ?? "", w[j] / sum, String(GanzhiRules.cangGanRoles[j].prefix(1)), g + GanzhiRules.cangGanRoles[j])
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            KitSwitch(label: "人元司令\u{FF08}按日数分段\u{FF09}", isOn: Binding(get: { siling }, set: { v in withAnimation(KitMotion.anim(reduce, 0.4)) { siling = v; sel = nil } }), accent: accent)
            if siling {
                TwoWay(names: MingliTables.SilingSource.allCases.map(\.name), selected: source, accent: accent, spokenPrefix: "司令表") { i in
                    withAnimation(KitMotion.anim(reduce, 0.4)) { source = i; sel = nil }
                }
            }
            FadeScroll {
                HStack(alignment: .bottom, spacing: 6) {
                    ForEach(MingliTables.monthOrder, id: \.self) { z in column(z).id("cg:" + z) }   // id:宿主可把某一支滚进屏(歌诀卡)
                }
                .padding(.vertical, 4)
            }
            Group {
                if siling {
                    Text("段长 = 司令日数\u{FF08}自下而上依原文先后\u{FF09}。同篇两表数目不一\u{FF0C}篇末引醉醒子驳之\u{FF1A}「" + MingliTables.silingRebuttal + "」——照录并陈\u{FF0C}不取一家。")
                } else {
                    Text("自下而上\u{FF1A}本气、中气、余气\u{FF08}《渊海子平》藏干歌\u{FF09}\u{FF1B}段长只示主次\u{FF0C}不是天数——天数诸书不一\u{FF0C}开「人元司令」看书里的两张表。")
                }
            }
            .font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            KitDetail(data: detail, hint: "点柱上一段\u{FF0C}看是谁、怎么来的。", accent: accent)
        }
        .kitDebugAuto { v in if v == "siling" { withAnimation(KitMotion.anim(reduce, 0.4)) { siling.toggle(); sel = nil } } }
    }

    private var detail: KitDetailData? {
        guard let s = sel else { return nil }
        return siling ? KitText.siling(zhi: s.zhi, index: s.j, source: src, dayGan: dayGan) : KitText.canggan(zhi: s.zhi, index: s.j, dayGan: dayGan)
    }

    private func column(_ z: String) -> some View {
        let ss = segs(z)
        let hl = highlight.contains(z)
        let dim = !highlight.isEmpty && !hl
        return VStack(spacing: 4) {
            VStack(spacing: 1.5) {
                // 自下而上:数组第 0 段在最下
                ForEach(Array(ss.enumerated().reversed()), id: \.offset) { j, sg in
                    segment(z, j, sg)
                }
            }
            .frame(width: Self.colW, height: Self.barH, alignment: .bottom)
            .padding(2)
            .background(Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(hl ? accent.opacity(0.8) : Ink.line, style: StrokeStyle(lineWidth: hl ? 1.4 : 0.6, dash: hl ? [3, 3] : [])))
            Text(z).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(z))
            Text((MingliTables.monthName(z) ?? "").replacingOccurrences(of: "月", with: "")).font(Fonts.sys(9.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                .lineLimit(1).fixedSize()
        }
        .opacity(dim ? 0.5 : 1)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(z + (MingliTables.monthName(z) ?? ""))
    }

    private func segment(_ z: String, _ j: Int, _ sg: (text: String, wx: String, frac: CGFloat, sub: String, spoken: String)) -> some View {
        let on = sel == Sel(zhi: z, j: j)
        let h = max(Self.barH * sg.frac - 1.5, 14)
        let col = WuxingColor.of(sg.wx)
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { sel = on ? nil : Sel(zhi: z, j: j) }
        } label: {
            VStack(spacing: 0) {
                Text(sg.text).font(Fonts.song(sg.text.count > 1 ? 11 : (h > 30 ? 16 : 12), bold: true, grow: Fonts.growGrid))
                    .foregroundStyle(col).lineLimit(1).minimumScaleFactor(0.6)
                if h > 40 { Text(sg.sub).font(Fonts.sys(9.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1).fixedSize() }
            }
            .frame(width: Self.colW, height: h)
            .background(col.opacity(on ? 0.34 : 0.15), in: RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(on ? accent : col.opacity(0.35), lineWidth: on ? 1.8 : 0.6))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(z + "中" + sg.spoken)
        .accessibilityValue(on ? "已选" : "")
    }
}
