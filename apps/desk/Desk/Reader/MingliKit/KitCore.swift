import SwiftUI
import UIKit

// 观数组底座件库 MingliKit(规格 docs/desk-mingli-interactive-design.md §1 七条规矩、§2 件库表)。
// 九件:五行环、十神盘、支环、长生轮、旺相轮、甲子轮、节气年轮、藏干柱、起柱演示——每件一个 View,
// 对外只收「初始状态 + 高亮」两类参数,概念卡、白话、命例盘、自测里是同一个视图。
// 这一份放各件共用的:动画口径、详情小卡、按类开关、圈上的几何、横滑渐隐。
//
// 规矩(每件都守):
//  · 轻点 = 详情(件下一张小卡:是什么、怎么来的、可选「看概念卡 ›」);拨 / 选 = 换参数;不用长按。
//  · 动画讲道理:0.25–0.45 秒的弹簧;系统「减弱动态效果」打开时一律淡入淡出,不转、不数、不流。
//  · 只排结构,不出判断:件里的字只陈述规则怎么推,文字生成集中在 KitText(单测扫断语字样)。

// MARK: 动画口径

enum KitMotion {
    #if DEBUG
    /// 调试:DESK_KIT_SLOW=8 把件里的动画放慢 8 倍(截关键帧用)。
    static let slow: Double = Double(ProcessInfo.processInfo.environment["DESK_KIT_SLOW"] ?? "") ?? 1
    /// 调试:DESK_KIT_REDUCE=1 当作系统「减弱动态效果」已打开(模拟器不便改系统设置时截图用)。
    static let forceReduce = ProcessInfo.processInfo.environment["DESK_KIT_REDUCE"] == "1"
    #else
    static let slow: Double = 1
    static let forceReduce = false
    #endif
    /// 讲道理的那一下:弹簧,response 0.25–0.45 秒。
    static func spring(_ d: Double = 0.38) -> Animation { .spring(response: max(0.25, min(d, 0.45)) * slow, dampingFraction: 0.84) }
    /// 减弱动态效果时的替身:淡入淡出。
    static func fade(_ d: Double = 0.25) -> Animation { .easeInOut(duration: d * slow) }
    static func anim(_ reduce: Bool, _ d: Double = 0.38) -> Animation { reduce ? fade() : spring(d) }
    /// 分步动画每一步的间隔(纳秒)。
    static func stepNanos(_ s: Double) -> UInt64 { UInt64(s * slow * 1_000_000_000) }

    /// target 加减若干整圈后,离 current 最近的那个角度(整圈转时走近路)。
    static func nearest(_ target: Double, to current: Double) -> Double {
        let k = ((current - target) / 360).rounded()
        return target + k * 360
    }
}

// MARK: 「看概念卡 ›」

/// 详情小卡里「看概念卡 ›」:can 说这张卡去得了(宿主手里有、且不是眼下这张),open 去那里。参数是卡名(「六冲」「十二长生」)。
/// 宿主(概念卡、白话)给就出,不给不出。
struct KitConceptLinker {
    var can: (String) -> Bool
    var open: (String) -> Void
}
private struct KitOpenConceptKey: EnvironmentKey { static let defaultValue: KitConceptLinker? = nil }
extension EnvironmentValues {
    var kitOpenConcept: KitConceptLinker? {
        get { self[KitOpenConceptKey.self] }
        set { self[KitOpenConceptKey.self] = newValue }
    }
}

// MARK: 详情小卡

/// 轻点之后件下那张小卡:题、几行字(** 加粗)、可选的概念卡入口。
struct KitDetailData: Equatable {
    var title: String
    var lines: [String]
    /// 「看概念卡 ›」可去的卡名,按先后。
    var concepts: [String] = []
}

struct KitDetail: View {
    let data: KitDetailData?
    let hint: String
    let accent: Color
    @Environment(\.kitOpenConcept) private var openConcept

    var body: some View {
        Group {
            if let d = data {
                VStack(alignment: .leading, spacing: 7) {
                    Text(d.title).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent)
                        .accessibilityAddTraits(.isHeader)
                    ForEach(Array(d.lines.enumerated()), id: \.offset) { _, l in
                        Text(BHAttr.text(l, accent: accent, boldColor: Ink.text)).font(Fonts.sys(15, grow: Fonts.growGrid)).lineSpacing(4.5)
                            .foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                    }
                    let names = openConcept.map { l in d.concepts.filter(l.can) } ?? []
                    if let openConcept, !names.isEmpty {
                        ChipFlow(spacing: 8) {
                            ForEach(names, id: \.self) { n in
                                Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); openConcept.open(n) } label: {
                                    HStack(spacing: 3) {
                                        Text(names.count == 1 ? "看概念卡 · " + n : n).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid))
                                        Image(systemName: "chevron.right").font(Fonts.sys(9.5, weight: .bold, grow: Fonts.growGrid)).accessibilityHidden(true)
                                    }
                                    .foregroundStyle(accent)
                                    .padding(.horizontal, 10).frame(minHeight: 44)
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("看概念卡" + FW.comma + n)
                            }
                        }
                        .padding(.top, -4)
                    }
                }
                .padding(.horizontal, 12).padding(.vertical, 10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 11))
                .overlay(RoundedRectangle(cornerRadius: 11).stroke(accent.opacity(0.18), lineWidth: 0.5))
                .transition(.opacity)
            } else {
                Text(hint).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .onChange(of: data) { _, d in
            guard let d, UIAccessibility.isVoiceOverRunning else { return }
            UIAccessibility.post(notification: .announcement, argument: ([d.title] + d.lines.map(BHText.plain)).joined(separator: FW.semi))
        }
    }
}

/// 件底一行:只排结构,不作断语。
struct KitFoot: View {
    var extra: String? = nil
    var body: some View {
        Text((extra.map { $0 + " " } ?? "") + KitText.foot).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            .fixedSize(horizontal: false, vertical: true)
    }
}

// MARK: 按类开关

/// 一枚开关签:线型小样 + 名;开着的底色加深。读屏念「六冲，直径，正对面」值「连线已显示」。
struct KitChip<Swatch: View>: View {
    let label: String
    let spoken: String
    let isOn: Bool
    let accent: Color
    @ViewBuilder var swatch: () -> Swatch
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                swatch().frame(width: 22, height: 12).opacity(isOn ? 1 : 0.45)
                Text(label).font(Fonts.sys(13.5, weight: isOn ? .semibold : .regular, grow: Fonts.growGrid)).foregroundStyle(isOn ? Ink.text : Ink.soft)
            }
            .padding(.horizontal, 11).frame(minHeight: 44)
            .background(isOn ? accent.opacity(0.12) : Ink.paper.opacity(0.6), in: Capsule())
            .overlay(Capsule().stroke(isOn ? accent.opacity(0.5) : Ink.line, lineWidth: isOn ? 1 : 0.5))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spoken)
        .accessibilityValue(isOn ? "已显示" : "未显示")
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// 一个开 / 关(「两说并排」「人元司令」):系统开关样式,读屏照系统念。
struct KitSwitch: View {
    let label: String
    @Binding var isOn: Bool
    let accent: Color
    var body: some View {
        Toggle(isOn: $isOn) {
            Text(label).font(Fonts.sys(14, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
        }
        .tint(accent)
        .frame(minHeight: 44)
    }
}

// MARK: 精简摆法(自测配图)

/// 自测答完的配图只为「看图」(观数第 4 批收第 3 批的粗糙):件收起拨参数的那几排、盘缩小,对错与图一屏看完,不用再滚。
private struct KitCompactKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var kitCompact: Bool {
        get { self[KitCompactKey.self] }
        set { self[KitCompactKey.self] = newValue }
    }
}
/// 精简摆法下手机上盘的边长上限。
let kitCompactDial: CGFloat = 268

// MARK: 盘的尺寸

/// 方形的盘:宽度跟容器走,iPhone 封顶 maxPhone、iPad(宽的尺寸类)封顶 maxPad;content 拿到边长。
struct KitDial<C: View>: View {
    @Environment(\.horizontalSizeClass) private var hsc
    @Environment(\.kitCompact) private var compact
    var maxPhone: CGFloat = 400
    var maxPad: CGFloat = 560
    @ViewBuilder let content: (CGFloat) -> C
    var body: some View {
        GeometryReader { g in
            content(min(g.size.width, g.size.height)).frame(width: g.size.width, height: g.size.height)
        }
        .aspectRatio(1, contentMode: .fit)      // 先定方再限宽(反过来写,宽屏上高度仍按整宽取方)
        .frame(maxWidth: compact ? min(hsc == .regular ? maxPad : maxPhone, hsc == .regular ? 360 : kitCompactDial) : (hsc == .regular ? maxPad : maxPhone))
        .frame(maxWidth: .infinity)
    }
}

// MARK: 圈上的几何

/// 画圈用:第 i 个点(共 n 个)在圆上的位置,第 0 个在正上方,顺时针。
func ringPoint(_ i: Int, _ n: Int, center c: CGPoint, r: CGFloat) -> CGPoint {
    let a = -Double.pi / 2 + Double(i) * 2 * .pi / Double(n)
    return CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
}
/// 角度(度,0 = 正上方,顺时针)→ 圆上的点。
func anglePoint(_ deg: Double, center c: CGPoint, r: CGFloat) -> CGPoint {
    let a = (deg - 90) * .pi / 180
    return CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
}
/// 十二地支盘上第 i 支(子 = 0)的位置:子在正下方(北)、卯在左(东)、午在上(南)、酉在右(西)——与网站同一朝向。
func zhiPoint(_ i: Int, center c: CGPoint, r: CGFloat) -> CGPoint {
    let a = (90.0 + Double(i) * 30) * .pi / 180
    return CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a))
}
/// 第 i 支在盘上的角度(度,0 = 正上方,顺时针):子 180、卯 270、午 0、酉 90。
func zhiAngle(_ i: Int) -> Double { Double(180 + i * 30).truncatingRemainder(dividingBy: 360) }
/// 箭头:落在 p,从 q 方向来。
func arrowHead(_ p: CGPoint, from q: CGPoint, len: CGFloat = 8) -> Path {
    let ang = atan2(p.y - q.y, p.x - q.x)
    var path = Path()
    for s in [-1.0, 1.0] {
        let a = ang + .pi - s * 0.42
        path.move(to: p)
        path.addLine(to: CGPoint(x: p.x + len * cos(a), y: p.y + len * sin(a)))
    }
    return path
}
/// 线段两头各缩进 d(不压在圆圈上)。
func trimmed(_ a: CGPoint, _ b: CGPoint, _ d: CGFloat) -> (CGPoint, CGPoint) {
    let dx = b.x - a.x, dy = b.y - a.y, l = max(hypot(dx, dy), 0.001)
    return (CGPoint(x: a.x + dx / l * d, y: a.y + dy / l * d), CGPoint(x: b.x - dx / l * d, y: b.y - dy / l * d))
}
/// 一段从 a 到 b 的弧(二次贝塞尔):弧顶离弦中点 apex(点数,正为往 toward 那一侧)。
/// 弧顶 = 控制点偏移的一半,所以控制点偏 2 × apex。
func bowPath(_ a: CGPoint, _ b: CGPoint, apex: CGFloat, toward c: CGPoint) -> (path: Path, ctrl: CGPoint) {
    let mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
    let dx = b.x - a.x, dy = b.y - a.y, l = max(hypot(dx, dy), 0.001)
    var nx = -dy / l, ny = dx / l
    // 法线朝向 c(盘心);弦正过盘心时任取一侧
    if (c.x - mx) * nx + (c.y - my) * ny < 0 { nx = -nx; ny = -ny }
    let ctrl = CGPoint(x: mx + nx * apex * 2, y: my + ny * apex * 2)
    var p = Path()
    p.move(to: a)
    p.addQuadCurve(to: b, control: ctrl)
    return (p, ctrl)
}

/// 沿圆走的定位:angle(度,0 = 正上方,顺时针)可做动画——角度插值,点沿弧走,不走直线。
/// 用法:node.modifier(OnRing(angle:radius:)).position(center)。
struct OnRing: GeometryEffect {
    var angle: Double
    var radius: CGFloat
    var animatableData: Double {
        get { angle }
        set { angle = newValue }
    }
    func effectValue(size: CGSize) -> ProjectionTransform {
        let a = (angle - 90) * .pi / 180
        return ProjectionTransform(CGAffineTransform(translationX: radius * cos(a), y: radius * sin(a)))
    }
}

// MARK: 横滑渐隐

/// iPhone 上放不下的一排:可横滑,右缘渐隐提示「还有」;滑到头渐隐撤掉。放得下就原样不滑。
struct FadeScroll<C: View>: View {
    @ViewBuilder let content: () -> C
    @State private var outer: CGFloat = 0
    @State private var inner: CGFloat = 0
    @State private var offset: CGFloat = 0

    var body: some View {
        let more = inner - outer - offset > 4
        let back = offset > 4
        ScrollView(.horizontal, showsIndicators: false) {
            content()
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { inner = $0 }
                .background(GeometryReader { g in
                    Color.clear.preference(key: FadeScrollOffset.self, value: -g.frame(in: .named("fadeScroll")).minX)
                })
        }
        .coordinateSpace(name: "fadeScroll")
        .onPreferenceChange(FadeScrollOffset.self) { offset = $0 }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { outer = $0 }
        .scrollDisabled(inner <= outer + 1)
        .mask {
            HStack(spacing: 0) {
                LinearGradient(colors: [.black.opacity(back ? 0 : 1), .black], startPoint: .leading, endPoint: .trailing).frame(width: 22)
                Rectangle().fill(.black)
                LinearGradient(colors: [.black, .black.opacity(more ? 0 : 1)], startPoint: .leading, endPoint: .trailing).frame(width: 40)
            }
        }
        .overlay(alignment: .trailing) {
            if more {
                Image(systemName: "chevron.compact.right").font(Fonts.sys(18, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                    .padding(.trailing, 2).allowsHitTesting(false).accessibilityHidden(true)
            }
        }
    }
}
private struct FadeScrollOffset: PreferenceKey {
    static let defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

/// 一行小标签(「日主」「月」……)读屏跳过。
func kitLabel(_ t: String) -> some View {
    Text(t).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(Ink.faint).accessibilityHidden(true)
}

/// 一个干支(两字)按各自五行着色。
func ganzhiText(_ gz: String, size: CGFloat, bold: Bool = true) -> some View {
    HStack(spacing: 0) {
        ForEach(Array(gz.map(String.init).enumerated()), id: \.offset) { _, c in
            Text(c).foregroundStyle(gColor(c))
        }
    }
    .font(Fonts.song(size, bold: bold, grow: Fonts.growGrid))
}
