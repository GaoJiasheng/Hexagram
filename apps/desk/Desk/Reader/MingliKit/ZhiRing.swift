import SwiftUI
import UIKit

/// 支环(底座件库 §2,以白话「十二支盘」为准):十二支一圈 + 圈外月份 + 圈内藏干。
/// 关系画出来:六冲 = 直径、六合 = 平行弦、三合 = 三角、三会 = 扇面、三刑 = 带箭头的弧(谁刑谁)、六害 = 虚线弧;
/// 同一对支上叠着几种关系的,按次第往盘心错开 ≥ 14 点。按类开关;点一支 → 藏干与它的全部关系;
/// 可传入「高亮这几支」(focus)与「只画这几支之间的」(among)。
struct ZhiRing: View {
    typealias Rel = MingliTables.ZhiRel
    let accent: Color
    let accent2: Color
    var focus: Set<String> = []
    var among: Set<String>? = nil
    @State private var on: Set<Rel>
    @State private var sel: String?
    @State private var showCang: Bool
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    @Environment(\.kitCompact) private var compact
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    /// 圈外月份:子为十一月之建……亥为十月。
    static let monthName = ["十一月", "十二月", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月"]

    init(show: Set<MingliTables.ZhiRel>? = nil, focus: Set<String> = [], among: Set<String>? = nil, selected: String? = nil,
         showCang: Bool = true, accent: Color, accent2: Color? = nil) {
        self.accent = accent
        self.accent2 = accent2 ?? accent
        self.focus = focus
        self.among = among
        _on = State(initialValue: show ?? [.chong, .liuhe, .sanhe])
        _sel = State(initialValue: selected.flatMap { GanzhiRules.isZhi($0) ? $0 : nil })
        _showCang = State(initialValue: showCang)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if !compact { ChipFlow(spacing: 6) {
                ForEach(Rel.allCases, id: \.self) { k in
                    KitChip(label: k.label, spoken: k.label + FW.comma + k.shape, isOn: on.contains(k), accent: accent, swatch: { swatch(k) }) {
                        withAnimation(KitMotion.fade(0.22)) { if on.contains(k) { on.remove(k) } else { on.insert(k) } }
                    }
                }
                KitChip(label: "藏干", spoken: "圈内藏干", isOn: showCang, accent: accent, swatch: {
                    Text("甲").font(Fonts.song(10, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                }) { withAnimation(KitMotion.fade(0.22)) { showCang.toggle() } }
            } }
            KitDial(maxPhone: 400, maxPad: 540) { s in
                let c = CGPoint(x: s / 2, y: s / 2)
                let r = s / 2 - 50
                let geo = ZhiGeometry(c: c, r: r, among: among)
                ZStack {
                    Canvas { ctx, _ in
                        ctx.stroke(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r)), with: .color(Ink.line), lineWidth: 0.8)
                    }
                    // 每类一层,开关只动这一层的透明度(淡入淡出)
                    ForEach(Rel.allCases, id: \.self) { k in
                        Canvas { ctx, _ in geo.draw(ctx, kind: k, sel: sel, color: color(k), style: style(k)) }
                            .opacity(on.contains(k) ? 1 : 0)
                    }
                    .accessibilityHidden(true)
                    ForEach(Array(GanzhiRules.zhi.enumerated()), id: \.offset) { i, z in
                        Text(Self.monthName[i]).font(Fonts.sys(9.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize()
                            .position(zhiPoint(i, center: c, r: r + 36)).accessibilityHidden(true)
                        if showCang { cang(z).position(zhiPoint(i, center: c, r: r - 38)).transition(.opacity) }
                        node(z).position(zhiPoint(i, center: c, r: r))
                    }
                }
            }
            if !compact { Text("子在下\u{FF08}北\u{FF09}、卯在左\u{FF08}东\u{FF09}、午在上\u{FF08}南\u{FF09}、酉在右\u{FF08}西\u{FF09}\u{FF1B}圈外是各支所建之月\u{FF0C}圈内是藏干。")
                .font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true) }
            KitDetail(data: sel.flatMap(KitText.zhi), hint: "点一个地支\u{FF0C}看它的藏干与它牵动的合冲刑害。", accent: accent)
        }
        .kitDebugAuto { v in if GanzhiRules.isZhi(v) { withAnimation(KitMotion.fade(0.2)) { sel = v } } }
    }

    private func color(_ k: Rel) -> Color {
        switch k {
        case .chong: return accent
        case .liuhe, .sanhe, .sanhui: return accent2
        case .xing: return Ink.text.opacity(0.75)
        case .hai: return Ink.soft
        }
    }
    private func style(_ k: Rel) -> StrokeStyle {
        switch k {
        case .chong: return StrokeStyle(lineWidth: 2.0, lineCap: .round)
        case .liuhe: return StrokeStyle(lineWidth: 1.8, lineCap: .round)
        case .sanhe: return StrokeStyle(lineWidth: 1.4, lineCap: .round, lineJoin: .round)
        case .sanhui: return StrokeStyle(lineWidth: 1, lineCap: .round)
        case .xing: return StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round)
        case .hai: return StrokeStyle(lineWidth: 1.6, lineCap: .butt, dash: [6, 4])
        }
    }
    private func swatch(_ k: Rel) -> some View {
        Canvas { ctx, size in
            let y = size.height / 2
            var p = Path()
            switch k {
            case .xing, .hai:
                p.move(to: CGPoint(x: 1, y: y + 3)); p.addQuadCurve(to: CGPoint(x: size.width - 2, y: y + 3), control: CGPoint(x: size.width / 2, y: y - 6))
                if k == .xing { p.addPath(arrowHead(CGPoint(x: size.width - 2, y: y + 3), from: CGPoint(x: size.width / 2, y: y - 4), len: 5)) }
            case .sanhe:
                p.move(to: CGPoint(x: size.width / 2, y: 1)); p.addLine(to: CGPoint(x: size.width - 2, y: size.height - 1)); p.addLine(to: CGPoint(x: 2, y: size.height - 1)); p.closeSubpath()
            case .sanhui:
                ctx.fill(Path(roundedRect: CGRect(x: 1, y: 2, width: size.width - 2, height: size.height - 4), cornerRadius: 3), with: .color(color(k).opacity(0.3)))
                return
            case .liuhe:
                for dy in [-2.5, 2.5] { p.move(to: CGPoint(x: 1, y: y + dy)); p.addLine(to: CGPoint(x: size.width - 1, y: y + dy)) }
            case .chong:
                p.move(to: CGPoint(x: 1, y: y)); p.addLine(to: CGPoint(x: size.width - 1, y: y))
                ctx.fill(Path(ellipseIn: CGRect(x: size.width / 2 - 2, y: y - 2, width: 4, height: 4)), with: .color(color(k)))
            }
            var st = style(k); st.lineWidth = min(st.lineWidth, 1.6)
            ctx.stroke(p, with: .color(color(k)), style: st)
        }
    }

    private func cang(_ z: String) -> some View {
        // 字下垫一块不透明的底衬(第一批是半透明、又整块跟着变淡,关系线从字上穿过去):只让字变淡,底衬一直实着
        let faded = !(sel == nil || sel == z)
        return HStack(spacing: 0) {
            ForEach(Array((GanzhiRules.cangGan(z) ?? []).enumerated()), id: \.offset) { j, g in
                Text(g).font(Fonts.song(j == 0 ? 11.5 : 10, bold: j == 0, grow: Fonts.growGrid)).foregroundStyle(gColor(g).opacity(j == 0 ? 1 : 0.85))
            }
            .opacity(faded ? 0.45 : 1)
        }
        .padding(.horizontal, 4).padding(.vertical, 1.5)
        .background(Ink.card, in: Capsule())
        .overlay(Capsule().stroke(Ink.line, lineWidth: 0.5))
        .accessibilityHidden(true)
    }

    private func node(_ z: String) -> some View {
        let isSel = sel == z
        let foc = focus.contains(z)
        let wx = GanzhiRules.zhiWuxing(z) ?? ""
        let out = among.map { !$0.contains(z) } ?? false
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { sel = isSel ? nil : z }
        } label: {
            Text(z).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(wx))
                .frame(width: 42, height: 42)
                .background(isSel ? accent.opacity(0.18) : .clear, in: Circle())
                .background(Ink.card, in: Circle())      // 底下垫实色:线画到圆心,不透出来
                .overlay(Circle().stroke(isSel ? accent.opacity(0.85) : Ink.line, lineWidth: isSel ? 2 : 1))
                .overlay(Circle().stroke(accent.opacity(foc ? 0.8 : 0), style: StrokeStyle(lineWidth: 1.5, dash: [3, 3])).padding(-5))
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .opacity(out ? 0.4 : 1)
        .accessibilityLabel("地支" + FW.comma + z + FW.comma + (GanzhiRules.yinYang(z) ?? "") + wx + (foc ? FW.comma + "点到的支" : ""))
        .accessibilityValue(isSel ? "已选" : "")
        .accessibilityHint("看它的藏干与合冲刑害")
    }
}

/// 支环的几何:各类关系的线怎么画、叠线怎么错开。不随开关变(开关只管一层显不显),所以开关时线不跳。
struct ZhiGeometry {
    typealias Rel = MingliTables.ZhiRel
    let c: CGPoint
    let r: CGFloat
    let among: Set<String>?
    /// 两支之间的各条线,弧顶离弦中点多远(往盘心为正)。
    let apex: [MingliTables.ZhiLink: CGFloat]

    /// 各类的基准弧顶:冲、合是直线;刑 14、害 8 起弧。
    static func baseApex(_ k: Rel) -> CGFloat {
        switch k { case .xing: return 14; case .hai: return 8; default: return 0 }
    }
    /// 同一对支上的几条线,按次第排:与已排的弧顶相差不到 14 点就再往盘心弯 14 点。
    static func apexes(_ links: [MingliTables.ZhiLink]) -> [MingliTables.ZhiLink: CGFloat] {
        var out: [MingliTables.ZhiLink: CGFloat] = [:]
        var byPair: [String: [CGFloat]] = [:]
        for l in links where l.zhi.count == 2 {
            let key = l.zhi.sorted().joined()
            var a = baseApex(l.kind)
            while (byPair[key] ?? []).contains(where: { abs($0 - a) < 14 }) { a += 14 }
            byPair[key, default: []].append(a)
            out[l] = a
        }
        return out
    }

    init(c: CGPoint, r: CGFloat, among: Set<String>?) {
        self.c = c; self.r = r; self.among = among
        apex = Self.apexes(MingliTables.zhiLinks(Set(Rel.allCases), among: among))
    }

    func point(_ z: String) -> CGPoint? { GanzhiRules.zhiIndex(z).map { zhiPoint($0, center: c, r: r) } }

    func draw(_ ctx: GraphicsContext, kind: Rel, sel: String?, color: Color, style: StrokeStyle) {
        for l in MingliTables.zhiLinks([kind], among: among) {
            let dim = sel != nil && !l.zhi.contains(sel!)
            let col = color.opacity(dim ? 0.07 : 1)
            let pts = l.zhi.compactMap(point)
            guard pts.count == l.zhi.count else { continue }
            switch (kind, pts.count) {
            case (_, 1):
                // 自刑:这一支外面一圈点线
                let p = pts[0]
                ctx.stroke(Path(ellipseIn: CGRect(x: p.x - 27, y: p.y - 27, width: 54, height: 54)), with: .color(col),
                           style: StrokeStyle(lineWidth: 1.8, lineCap: .round, dash: [0.1, 4.5]))
            case (.sanhui, _):
                // 扇面:三支所在的一段圈带
                guard let i0 = GanzhiRules.zhiIndex(l.zhi[0]) else { continue }
                let a0 = zhiAngle(i0) - 17, a1 = a0 + 60 + 34
                var p = Path()
                p.addArc(center: c, radius: r + 25, startAngle: .degrees(a0 - 90), endAngle: .degrees(a1 - 90), clockwise: false)
                p.addArc(center: c, radius: r - 25, startAngle: .degrees(a1 - 90), endAngle: .degrees(a0 - 90), clockwise: true)
                p.closeSubpath()
                ctx.fill(p, with: .color(color.opacity(dim ? 0.04 : 0.13)))
                ctx.stroke(p, with: .color(col.opacity(0.5)), style: style)
            case (.sanhe, _):
                var p = Path()
                p.move(to: pts[0]); for q in pts.dropFirst() { p.addLine(to: q) }; p.closeSubpath()
                ctx.fill(p, with: .color(color.opacity(dim ? 0 : 0.05)))
                ctx.stroke(p, with: .color(col), style: style)
            default:
                let (a, b) = trimmed(pts[0], pts[1], 23)
                let ap = apex[l] ?? 0
                if ap == 0 {
                    var p = Path(); p.move(to: a); p.addLine(to: b)
                    ctx.stroke(p, with: .color(col), style: style)
                } else {
                    let bow = bowPath(a, b, apex: ap, toward: c)
                    ctx.stroke(bow.path, with: .color(col), style: style)
                    if kind == .xing {
                        ctx.stroke(arrowHead(b, from: bow.ctrl, len: 8), with: .color(col), style: StrokeStyle(lineWidth: 1.6, lineCap: .round))
                    }
                }
            }
        }
    }
}

/// 天干五合的小环(合冲刑害卡的「天干」一面):十干一圈,合的两干隔五位、正对;连弧 = 五合,弧上标所化之行。
struct GanHeRing: View {
    let accent: Color
    @State private var sel: String?

    init(selected: String? = nil, accent: Color) {
        self.accent = accent
        _sel = State(initialValue: selected.flatMap { GanzhiRules.isGan($0) ? $0 : nil })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            KitDial(maxPhone: 330, maxPad: 420) { s in
                let c = CGPoint(x: s / 2, y: s / 2)
                let r = s / 2 - 30
                ZStack {
                    Canvas { ctx, _ in draw(ctx, c: c, r: r) }.accessibilityHidden(true)
                    ForEach(GanzhiRules.ganHe, id: \.hua) { h in
                        let i = GanzhiRules.ganIndex(h.pair[0]) ?? 0
                        let on = sel.map { h.pair.contains($0) } ?? false
                        Text("化" + h.hua).font(Fonts.sys(11, weight: on ? .bold : .medium, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(h.hua))
                            .padding(.horizontal, 4).background(Ink.card.opacity(0.9), in: Capsule())
                            .position(anglePoint(Double(i) * 36 - 90, center: c, r: r * 0.45))
                            .opacity(sel == nil || on ? 1 : 0.35)
                            .accessibilityHidden(true)
                    }
                    ForEach(Array(GanzhiRules.gan.enumerated()), id: \.offset) { i, g in
                        node(g).position(ringPoint(i, 10, center: c, r: r))
                    }
                }
            }
            KitDetail(data: sel.flatMap(KitText.ganhe), hint: "点一个天干\u{FF0C}看它与谁五合、化什么。", accent: accent)
        }
    }

    private func node(_ g: String) -> some View {
        let on = sel == g || (sel.flatMap { MingliTables.ganHe($0)?.partner } == g)
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { sel = sel == g ? nil : g }
        } label: {
            Text(g).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(g))
                .frame(width: 42, height: 42)
                .background(on ? accent.opacity(0.18) : Ink.card, in: Circle())
                .overlay(Circle().stroke(on ? accent.opacity(0.85) : Ink.line, lineWidth: on ? 2 : 1))
                .frame(width: 44, height: 44).contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("天干" + FW.comma + g)
        .accessibilityValue(sel == g ? "已选" : "")
    }

    private func draw(_ ctx: GraphicsContext, c: CGPoint, r: CGFloat) {
        ctx.stroke(Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r)), with: .color(Ink.line), lineWidth: 0.8)
        for h in GanzhiRules.ganHe {
            guard let i = GanzhiRules.ganIndex(h.pair[0]), let j = GanzhiRules.ganIndex(h.pair[1]) else { continue }
            let on = sel.map { h.pair.contains($0) } ?? false
            let (a, b) = trimmed(ringPoint(i, 10, center: c, r: r), ringPoint(j, 10, center: c, r: r), 23)
            // 两干正对:连弧往一侧弯(不画成直径,免得与六冲的直径混)
            var p = Path()
            let mid = CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
            let dx = b.x - a.x, dy = b.y - a.y, l = max(hypot(dx, dy), 0.001)
            let ctrl = CGPoint(x: mid.x - dy / l * r * 0.9, y: mid.y + dx / l * r * 0.9)
            p.move(to: a); p.addQuadCurve(to: b, control: ctrl)
            ctx.stroke(p, with: .color(WuxingColor.of(h.hua).opacity(sel == nil ? 0.7 : (on ? 1 : 0.15))), style: StrokeStyle(lineWidth: on ? 2.4 : 1.5, lineCap: .round))
        }
    }
}
