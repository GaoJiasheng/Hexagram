import SwiftUI
import UIKit

// 阅读与浏览的手势(规格 docs/desk-gestures.md):上滑合书、点纸翻页 / 呼出工具、双指调字号、温习卡左右滑、长页下拉收起。
// 判定规则都是纯函数(GestureRules),手势识别器只把数交给它;每样都能在「阅读设置 · 手势」里关掉(DeskGesture)。

/// 可关的几样手势。只存本机;没设过的一律开着。
enum DeskGesture: String, CaseIterable, Identifiable {
    case swipeExit, edgeTurn, tapChrome, pinchSize, cardSwipe, pullClose
    var id: String { rawValue }
    var key: String { "desk.gesture." + rawValue }
    var label: String {
        switch self {
        case .swipeExit: return "上滑合上书"
        case .edgeTurn: return "点页边翻页"
        case .tapChrome: return "点页面中间收起工具"
        case .pinchSize: return "双指捏合调字号"
        case .cardSwipe: return "温习卡左右滑"
        case .pullClose: return "长页顶上下拉收起"
        }
    }
    var detail: String {
        switch self {
        case .swipeExit: return "在正文上往上一推，回到书桌"
        case .edgeTurn: return "点字外的空白：左边上一页，右边下一页"
        case .tapChrome: return "点字外空白的中间，右上的按钮收起 / 再现"
        case .pinchSize: return "两指张开放大一档，捏拢缩小一档"
        case .cardSwipe: return "翻开后右滑记得、左滑忘了"
        case .pullClose: return "书首页（iPad）、白话深读滚到顶再往下拉"
        }
    }
    /// 没设过算开;设过的按 bool 读(也认启动参数里的 YES / NO 字串)
    var isOn: Bool { UserDefaults.standard.object(forKey: key) == nil ? true : UserDefaults.standard.bool(forKey: key) }
}

/// 点在字外的纸上(不落在任何一行字上):三块。
enum PaperZone: Equatable { case previous, next, chrome }

/// 温习卡往哪边滑出去了。
enum SwipeSide: Equatable { case left, right }

enum GestureRules {
    /// 左右各这么宽(占页宽)算「页边」:点了翻页;中间那一块点了呼出 / 收起工具。
    static let edgeFraction: CGFloat = 0.3

    static func paperZone(x: CGFloat, width: CGFloat, edgeTurn: Bool) -> PaperZone {
        guard edgeTurn, width > 0 else { return .chrome }
        if x < width * edgeFraction { return .previous }
        if x > width * (1 - edgeFraction) { return .next }
        return .chrome
    }

    /// 点的地方离最近一行字(行框)有多远才算「纸」:比这近的不算(段间缝、行间缝里点到的,多半是想点那一段)。
    static let paperClearance: CGFloat = 14

    /// 轻点的位置算不算纸:离最近一行的行框上下都超过 paperClearance。
    static func isPaper(tapY: CGFloat, lineTop: CGFloat, lineBottom: CGFloat) -> Bool {
        tapY < lineTop - paperClearance || tapY > lineBottom + paperClearance
    }

    // MARK: 上滑合书

    /// 按下后这么久还没动的,是长按选字(选好再拖拖柄),不是上滑。
    static let holdLimit: TimeInterval = 0.35
    /// 屏底这一条是系统「回主屏幕」的地盘,从这里起的上滑不接。
    static let homeZone: CGFloat = 34

    /// 上滑合书起不起:往上、够竖(竖的分量是横的两倍以上;仿真翻页只认「横的 ≥ 竖的一半」,两者不重叠)、
    /// 按下后没停顿(停顿过的是长按选字)、不是从屏底起的。
    static func exitBegins(velocity v: CGPoint, heldFor: TimeInterval, startY: CGFloat, height: CGFloat) -> Bool {
        guard v.y < 0, abs(v.y) > abs(v.x) * 2 else { return false }
        guard heldFor < holdLimit else { return false }
        return startY < height - homeZone
    }

    /// 推多远松手就合上:屏高的两成,最多 160 点。
    static func exitDistance(height: CGFloat) -> CGFloat { max(80, min(160, height * 0.2)) }

    /// 松手时合不合上:推过了距离,或往上甩得快(且已推出一小段);正往回拉的不合。
    static func exitCommits(dy: CGFloat, vy: CGFloat, height: CGFloat) -> Bool {
        if vy > 250 { return false }
        return dy < -exitDistance(height: height) || (vy < -800 && dy < -50)
    }

    /// 推了多少(0–1,到 1 = 松手就合上),画面跟着它缩、提示跟着它显。
    static func exitProgress(dy: CGFloat, height: CGFloat) -> CGFloat {
        max(0, min(1, -dy / exitDistance(height: height)))
    }

    /// 手指推了 dy,页面实际挪多少:推过了距离以后越推越沉(橡皮筋),不会整页被拖跑。
    static func exitLift(dy: CGFloat, height: CGFloat) -> CGFloat {
        guard dy < 0 else { return 0 }
        let d = exitDistance(height: height)
        if -dy <= d { return dy }
        let over = -dy - d
        return -(d + over * 0.35)
    }

    // MARK: 双指调字号

    /// 捏合每过这个倍数算一档。
    static let pinchStep: CGFloat = 1.15

    /// 捏合到 scale 时,字号落在哪一档(从 base 起算,夹在四档之内)。
    static func pinchLevel(base: Int, scale: CGFloat, levels: Int = TextSize.allCases.count) -> Int {
        guard scale > 0 else { return base }
        let steps = Int((log(scale) / log(pinchStep)).rounded(.towardZero))
        return max(0, min(levels - 1, base + steps))
    }

    // MARK: 温习卡左右滑

    /// 滑多远松手就算数:卡宽的 28%,最多 110 点。
    static func swipeDistance(width: CGFloat) -> CGFloat { max(60, min(110, width * 0.28)) }

    /// 松手时算哪边:滑过了距离,或往一边甩得快(且已滑出一小段);滑回原处的不算。
    static func cardSwipe(dx: CGFloat, vx: CGFloat, width: CGFloat) -> SwipeSide? {
        let d = swipeDistance(width: width)
        if dx > d || (vx > 700 && dx > 40) { return vx < -250 ? nil : .right }
        if dx < -d || (vx < -700 && dx < -40) { return vx > 250 ? nil : .left }
        return nil
    }

    /// 拖动是不是横着的(横的分量是竖的 1.5 倍以上):竖着的交给滚动。
    static func isHorizontal(_ t: CGSize) -> Bool { abs(t.width) > abs(t.height) * 1.5 }

    // MARK: 长页下拉收起

    /// 滚到顶再往下拉这么多(点),松手就收起。
    static let pullDistance: CGFloat = 90

    static func pullProgress(overscroll: CGFloat) -> CGFloat { max(0, min(1, overscroll / pullDistance)) }
    static func pullCloses(overscroll: CGFloat) -> Bool { overscroll >= pullDistance }

    // MARK: 首次轻提示

    /// 阅读页第一次打开时那一行提示:只说开着的几样。都关了就不提示。
    static func readerHint(_ on: Set<DeskGesture>) -> String? {
        var parts: [String] = []
        if on.contains(.edgeTurn) { parts.append("点页边翻页") }
        if on.contains(.swipeExit) { parts.append("上滑合上书") }
        if on.contains(.pinchSize) { parts.append("双指调字号") }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }
}

/// 一次性轻提示:看过(或点掉)就不再出。键在本机。
enum GestureTips {
    static let reader = "desk.tip.readerGestures"
    static let review = "desk.tip.reviewSwipe"
    static func seen(_ key: String) -> Bool { UserDefaults.standard.bool(forKey: key) }
    static func markSeen(_ key: String) { UserDefaults.standard.set(true, forKey: key) }
}

/// 触感:手势里用的几样,一处定(系统「触感反馈」关了自然不震)。
enum GestureHaptics {
    /// 越过了松手即生效的那条线(上滑合书、下拉收起、卡片滑过界)
    static func armed() { UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.7) }
    /// 字号换了一档、点页边翻了一页
    static func tick() { UISelectionFeedbackGenerator().selectionChanged() }
    /// 合上 / 收起
    static func commit() { UIImpactFeedbackGenerator(style: .soft).impactOccurred() }
}

/// 一行浮在页面下方的轻提示(首次使用):几秒后自己淡出,点一下就收。
struct GestureTip: View {
    let text: String
    var icon = "hand.draw"
    let dismiss: () -> Void
    var body: some View {
        Button(action: dismiss) {
            HStack(spacing: 8) {
                Image(systemName: icon).font(Fonts.sys(13, weight: .semibold))
                Text(text).font(Fonts.sys(13.5, weight: .medium)).lineLimit(2).multilineTextAlignment(.leading)
                Image(systemName: "xmark").font(Fonts.sys(10, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .foregroundStyle(Ink.text)
            .padding(.horizontal, 16).padding(.vertical, 11)
            .background(.regularMaterial, in: Capsule())
            .overlay(Capsule().stroke(Ink.line, lineWidth: 1))
            .shadow(color: .black.opacity(0.1), radius: 12, y: 4)
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("提示：" + text)
        .accessibilityHint("轻点收起")
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}

/// 「阅读设置」里的「手势」一组:每样一个开关(系统开关,着书的主题色)。默认收着,点标题展开。
struct GestureSettingsSection: View {
    var tint: Color = Ink.cinnabar
    @State private var open = false
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button { withAnimation(.easeOut(duration: 0.2)) { open.toggle() } } label: {
                HStack {
                    Text("手势").font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(Ink.soft)
                    Spacer()
                    Text(summary).font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                    Image(systemName: "chevron.down").font(Fonts.sys(11, weight: .semibold)).foregroundStyle(Ink.faint)
                        .rotationEffect(.degrees(open ? 0 : -90))
                }
                .frame(minHeight: 32).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("手势")
            .accessibilityValue(summary)
            .accessibilityHint(open ? "收起各项开关" : "展开各项开关")
            if open {
                VStack(spacing: 0) {
                    ForEach(DeskGesture.allCases) { g in
                        GestureSwitchRow(gesture: g, tint: tint)
                        if g != DeskGesture.allCases.last { Divider().overlay(Ink.line).padding(.leading, 12) }
                    }
                }
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
                .padding(.top, 6)
                .transition(.opacity)
            }
        }
    }

    private var summary: String {
        let n = DeskGesture.allCases.filter(\.isOn).count
        return n == DeskGesture.allCases.count ? "全开" : n == 0 ? "全关" : "开 \(n) 项"
    }
}

private struct GestureSwitchRow: View {
    let gesture: DeskGesture
    let tint: Color
    @AppStorage private var on: Bool
    init(gesture: DeskGesture, tint: Color) {
        self.gesture = gesture; self.tint = tint
        _on = AppStorage(wrappedValue: true, gesture.key)
    }
    var body: some View {
        Toggle(isOn: $on) {
            VStack(alignment: .leading, spacing: 2) {
                Text(gesture.label).font(Fonts.sys(15)).foregroundStyle(Ink.text)
                Text(gesture.detail).font(Fonts.sys(11.5)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
            }
        }
        .tint(tint)
        .padding(.horizontal, 12).padding(.vertical, 8)
    }
}

// MARK: 长页下拉收起

/// 放在 ScrollView 的内容里(.background):找到外面那个 UIScrollView,滚到顶再往下拉过 pullDistance、松手就 onClose。
/// progress 报 0–1(画「松手收起」的小条用)。拉过线那一下轻震一下。关了(DeskGesture.pullClose)就什么也不做。
struct PullToClose: UIViewRepresentable {
    var progress: (CGFloat) -> Void = { _ in }
    let onClose: () -> Void

    func makeUIView(context: Context) -> Probe {
        let p = Probe()
        p.coordinator = context.coordinator
        return p
    }
    func updateUIView(_ v: Probe, context: Context) { context.coordinator.parent = self }
    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Probe: UIView {
        weak var coordinator: Coordinator?
        override init(frame: CGRect) { super.init(frame: frame); isUserInteractionEnabled = false; isAccessibilityElement = false }
        required init?(coder: NSCoder) { fatalError() }
        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil else { coordinator?.detach(); return }
            var v = superview
            while let s = v, !(s is UIScrollView) { v = s.superview }
            if let sv = v as? UIScrollView { coordinator?.attach(sv) }
        }
    }

    final class Coordinator: NSObject {
        var parent: PullToClose
        private weak var scroll: UIScrollView?
        private var obs: NSKeyValueObservation?
        private var armed = false
        private var dragging = false
        init(_ p: PullToClose) { parent = p }

        func attach(_ s: UIScrollView) {
            guard scroll !== s else { return }
            detach()
            scroll = s
            s.panGestureRecognizer.addTarget(self, action: #selector(panned(_:)))
            obs = s.observe(\.contentOffset, options: [.new]) { [weak self] s, _ in
                MainActor.assumeIsolated { self?.offsetChanged(s) }
            }
        }

        func detach() {
            scroll?.panGestureRecognizer.removeTarget(self, action: #selector(panned(_:)))
            obs?.invalidate(); obs = nil
            scroll = nil
        }

        private func overscroll(_ s: UIScrollView) -> CGFloat { -(s.contentOffset.y + s.adjustedContentInset.top) }

        private func offsetChanged(_ s: UIScrollView) {
            guard dragging, DeskGesture.pullClose.isOn else { return }
            let o = overscroll(s)
            parent.progress(GestureRules.pullProgress(overscroll: o))
            let now = GestureRules.pullCloses(overscroll: o)
            if now != armed { armed = now; if now { GestureHaptics.armed() } }
        }

        @objc private func panned(_ g: UIPanGestureRecognizer) {
            guard let s = scroll else { return }
            switch g.state {
            case .began:
                // 只有从顶上起手的才算(滚到一半往下拉,是在往回滚)
                dragging = overscroll(s) > -1
                armed = false
            case .ended:
                let close = dragging && DeskGesture.pullClose.isOn && GestureRules.pullCloses(overscroll: overscroll(s))
                dragging = false
                parent.progress(0)
                if close { GestureHaptics.commit(); parent.onClose() }
            case .cancelled, .failed:
                dragging = false
                parent.progress(0)
            default: break
            }
        }
    }
}

/// 下拉收起时顶上那一条小提示:「下拉收起」→ 过线后「松手收起」。
struct PullCloseIndicator: View {
    let progress: CGFloat
    var body: some View {
        if progress > 0.05 {
            HStack(spacing: 6) {
                Image(systemName: progress >= 1 ? "xmark.circle.fill" : "chevron.down")
                    .font(Fonts.sys(13, weight: .semibold))
                Text(progress >= 1 ? "松手收起" : "下拉收起").font(Fonts.sys(13, weight: .medium))
            }
            .foregroundStyle(progress >= 1 ? Ink.text : Ink.soft)
            .padding(.horizontal, 14).padding(.vertical, 7)
            .background(.regularMaterial, in: Capsule())
            .opacity(Double(min(1, progress * 1.4)))
            .padding(.top, 8)
            .accessibilityHidden(true)
            .allowsHitTesting(false)
        }
    }
}

extension View {
    /// 长页(ScrollView 的内容)挂上「滚到顶下拉收起」,顶上浮一条小提示。
    func pullToClose(_ progress: Binding<CGFloat>, onClose: @escaping () -> Void) -> some View {
        background(PullToClose(progress: { p in if abs(progress.wrappedValue - p) > 0.01 || p == 0 { progress.wrappedValue = p } }, onClose: onClose))
    }
}

// MARK: 卡片左右滑

/// 卡片左右滑:跟手挪、微转;滑过界时卡上显出那一边的字(「记得」「忘了」)并轻震;松手过界就算数,否则弹回。
/// 竖着拖的交给外面的滚动。enabled 为 false(没翻开、开关关了)时什么也不做。
struct SwipeJudge: ViewModifier {
    var enabled: Bool
    var left: (label: String, color: Color)
    var right: (label: String, color: Color)
    let onSwipe: (SwipeSide) -> Void
    @State private var dx: CGFloat = 0
    @State private var width: CGFloat = 320
    @State private var armed: SwipeSide?
    @State private var horizontal: Bool?

    func body(content: Content) -> some View {
        let d = GestureRules.swipeDistance(width: width)
        let p = min(1, abs(dx) / d)
        content
            .overlay(alignment: dx > 0 ? .topLeading : .topTrailing) {
                if dx != 0 {
                    let side = dx > 0 ? right : left
                    Text(side.label).font(Fonts.song(20, bold: true)).foregroundStyle(side.color)
                        .padding(.horizontal, 14).padding(.vertical, 6)
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(side.color, lineWidth: 2))
                        .rotationEffect(.degrees(dx > 0 ? -10 : 10))
                        .opacity(Double(p))
                        .padding(18)
                        .accessibilityHidden(true)
                }
            }
            .offset(x: dx)
            .rotationEffect(.degrees(Double(dx) / 40), anchor: .bottom)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
            .simultaneousGesture(DragGesture(minimumDistance: 16)
                .onChanged { v in
                    guard enabled, DeskGesture.cardSwipe.isOn else { return }
                    if horizontal == nil { horizontal = GestureRules.isHorizontal(v.translation) }
                    guard horizontal == true else { return }
                    dx = v.translation.width
                    let now: SwipeSide? = abs(dx) >= d ? (dx > 0 ? .right : .left) : nil
                    if now != armed { armed = now; if now != nil { GestureHaptics.armed() } }
                }
                .onEnded { v in
                    defer { horizontal = nil; armed = nil }
                    guard enabled, DeskGesture.cardSwipe.isOn, horizontal == true else { withAnimation(.spring(duration: 0.3)) { dx = 0 }; return }
                    if let s = GestureRules.cardSwipe(dx: v.translation.width, vx: v.velocity.width, width: width) {
                        withAnimation(.easeIn(duration: 0.16)) { dx = s == .right ? width * 1.2 : -width * 1.2 }
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.16) {
                            onSwipe(s)
                            dx = 0
                        }
                    } else {
                        withAnimation(.spring(duration: 0.3)) { dx = 0 }
                    }
                })
    }
}
