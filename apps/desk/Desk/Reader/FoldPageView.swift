import UIKit

/// 仿真翻页的几何:平面折页(纸沿一条直的折痕翻过去),不是系统卷页那种卷筒。
///
/// 坐标是翻页视图自己的(左上原点,书脊在左边缘 x = 0)。被翻起的那一角原来在 corner,现在在 tip;
/// 折痕是 corner—tip 连线的中垂线。纸上在折痕「corner 一侧」的部分被翻起来,关于折痕做镜像后落到另一侧:
/// - flatPart:当前页还平着的部分(A);
/// - liftedPart:被翻起部分原来占的地方,露出下一页(C);
/// - backPart:翻过来的那一片背面(B)= liftedPart 关于折痕的镜像。
struct FoldGeometry {
    let size: CGSize
    let corner: CGPoint
    let tip: CGPoint
    /// 折痕上的一点(corner 与 tip 的中点)
    let mid: CGPoint
    /// 折痕的单位法向,指向 corner 一侧
    let normal: CGPoint
    /// corner 到 tip 的距离;0 = 还没折
    let length: CGFloat

    init(size: CGSize, corner: CGPoint, tip: CGPoint) {
        self.size = size; self.corner = corner; self.tip = tip
        let dx: CGFloat = corner.x - tip.x
        let dy: CGFloat = corner.y - tip.y
        let len: CGFloat = (dx * dx + dy * dy).squareRoot()
        length = len
        mid = CGPoint(x: (corner.x + tip.x) / 2, y: (corner.y + tip.y) / 2)
        normal = len > 0 ? CGPoint(x: dx / len, y: dy / len) : CGPoint(x: 1, y: 0)
    }

    var isFlat: Bool { length < 0.5 }

    /// 点到折痕的有向距离:正 = 在 corner 一侧(被翻起的那边)
    func side(_ p: CGPoint) -> CGFloat {
        let ax: CGFloat = (p.x - mid.x) * normal.x
        let ay: CGFloat = (p.y - mid.y) * normal.y
        return ax + ay
    }

    private var page: [CGPoint] {
        [CGPoint(x: 0, y: 0), CGPoint(x: size.width, y: 0), CGPoint(x: size.width, y: size.height), CGPoint(x: 0, y: size.height)]
    }
    var flatPart: [CGPoint] { Self.clip(page) { -side($0) } }
    var liftedPart: [CGPoint] { Self.clip(page) { side($0) } }
    var backPart: [CGPoint] { liftedPart.map { $0.applying(reflection) } }

    /// 关于折痕的镜像:P' = P − 2((P − M)·n) n
    var reflection: CGAffineTransform {
        let nx: CGFloat = normal.x, ny: CGFloat = normal.y
        let d: CGFloat = 2 * (mid.x * nx + mid.y * ny)
        return CGAffineTransform(a: 1 - 2 * nx * nx, b: -2 * nx * ny, c: -2 * nx * ny, d: 1 - 2 * ny * ny, tx: d * nx, ty: d * ny)
    }

    /// 折痕方向的角(法向的角):阴影条沿法向铺
    var angle: CGFloat { atan2(normal.y, normal.x) }

    /// 已翻过去多少:0 = 平着,1 = 整页翻到书脊另一边
    var flipped: CGFloat { max(0, min(1, (corner.x - tip.x) / (2 * size.width))) }

    /// 半平面裁凸多边形(Sutherland–Hodgman 的一刀):留 value ≥ 0 的部分
    static func clip(_ poly: [CGPoint], value: (CGPoint) -> CGFloat) -> [CGPoint] {
        var out: [CGPoint] = []
        guard !poly.isEmpty else { return out }
        for i in 0..<poly.count {
            let a = poly[i], b = poly[(i + 1) % poly.count]
            let da = value(a), db = value(b)
            if da >= 0 { out.append(a) }
            if (da >= 0) != (db >= 0) {
                let t: CGFloat = da / (da - db)
                out.append(CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t))
            }
        }
        return out
    }

    /// 翻起的角不能被拖离书脊太远(纸连在书脊上,不能撕下来):书脊上每一点都得留在折痕平着的那一侧,
    /// 即书脊两端 S 都满足 |tip − S| ≤ |corner − S|。两个圆盘交替投影几次即收敛。竖直折(按在中段)只沿水平走。
    static func constrain(_ t: CGPoint, corner: CGPoint, size: CGSize, vertical: Bool) -> CGPoint {
        let W = size.width, H = size.height
        if vertical { return CGPoint(x: max(-W, min(corner.x, t.x)), y: corner.y) }
        var p = CGPoint(x: min(t.x, corner.x), y: max(0, min(H, t.y)))
        let spine = [CGPoint(x: 0, y: 0), CGPoint(x: 0, y: H)]
        for _ in 0..<6 {
            for s in spine {
                let rx: CGFloat = corner.x - s.x, ry: CGFloat = corner.y - s.y
                let r: CGFloat = (rx * rx + ry * ry).squareRoot()
                let dx: CGFloat = p.x - s.x, dy: CGFloat = p.y - s.y
                let d: CGFloat = (dx * dx + dy * dy).squareRoot()
                if d > r, d > 0 { p = CGPoint(x: s.x + dx * r / d, y: s.y + dy * r / d) }
            }
        }
        return p
    }

    static func path(_ poly: [CGPoint]) -> CGPath {
        let p = CGMutablePath()
        guard let first = poly.first else { return p }
        p.move(to: first)
        for q in poly.dropFirst() { p.addLine(to: q) }
        p.closeSubpath()
        return p
    }
}

/// 仿真翻页的容器(微信读书那样的平面折页,自绘,取代系统 .pageCurl):
/// 当前页与下一页都是真页面(不截图,字保持清晰);只有翻起来那一片的背面用当前页的快照——按下时截一次,
/// 关于折痕镜像、盖一层这本书的纸色,淡淡透出反字。
/// 往后翻:从右边往左拖,按下靠上 / 靠下从右上 / 右下角折起,按在中段整条右边竖着翻;往前翻:往右拖,上一页从左边倒着折回来。
final class FoldPageViewController: UIViewController, UIGestureRecognizerDelegate {
    // MARK: 可调的几个数

    /// 背面透出反字的程度(薄纸感):盖在镜像快照上的那层纸的不透明度 = 1 − 这个数。
    static let showThrough: CGFloat = 0.1
    /// 深色下浅字透在暗纸上,同样的比例看着更显:再打这个折扣,两边看着一样淡
    static let darkShowThroughScale: CGFloat = 0.8
    /// 背面的纸罩的薄纱:浅色是纸色的不透明度,深色是白的不透明度(见 backView)
    static let lightVeil: CGFloat = 0.75
    static let darkLift: CGFloat = 0.04
    /// 松手:手指速度超过这个(点 / 秒)就按甩的方向定翻还是回
    static let flingVelocity: CGFloat = 260
    /// 松手:慢慢拖的,往后翻翻过这么多(折起部分占整页翻程的比例,0.25 ≈ 手指过了页面正中)就翻过去,否则弹回
    static let commitForward: CGFloat = 0.25
    /// 松手:往前翻,上一页折回来这么多就落下
    static let commitBackward: CGFloat = 0.3
    /// 松手后的完成动画(减速)
    static let settleDuration: Double = 0.34
    static let returnDuration: Double = 0.3
    /// 程序翻页(旁白翻页、跳章)的自动折页
    static let autoDuration: Double = 0.42
    /// 手指按在页面里(不在角上)时,角从原位过渡到手指底下要走的距离(占页宽)
    static let catchUp: CGFloat = 0.35

    // MARK: 数据

    var pageAfter: (PageRef) -> PageRef? = { _ in nil }
    var pageBefore: (PageRef) -> PageRef? = { _ in nil }
    var makePage: (PageRef) -> UIViewController = { _ in UIViewController() }
    /// 排版没完(超大章分片排)时不起折页
    var canTurn: () -> Bool = { true }
    /// 这一页能不能趁空先备好(它所在的章已经排好;没排好的不碰,碰了就在主线程上整章排)
    var canPrepare: (PageRef) -> Bool = { _ in false }
    /// 手指翻页落定
    var onLanded: (PageRef) -> Void = { _ in }
    /// 这本书的纸色(背面盖的那一层)
    var paper: UIColor = .systemBackground

    var currentRef: PageRef? { pages[cur]?.ref }
    var currentPage: UIViewController? { pages[cur]?.vc }

    // MARK: 视图

    /// 两张页面各占一个托板,轮流当「当前页」;折页时上面那张托板挂 A 区的遮罩
    private let holders = [UIView(), UIView()]
    private var pages: [(ref: PageRef, vc: UIViewController)?] = [nil, nil]
    private var cur = 0
    private let topMask = CAShapeLayer()
    /// 下一页上沿折痕的投影
    private let castHost = UIView()
    private let cast = CAGradientLayer()
    /// 背面那一片投在当前页平着部分上的淡影
    private let flapShadowHost = UIView()
    private let flapShadow = CAShapeLayer()
    /// 背面分两层。flapView:翻起那页的快照,关于折痕镜像(透出来的反字);
    /// backView:盖在上面的纸,不镜像,按屏幕位置铺当前页的底子(纸色 + 主题色 + 题头插画)再罩一层薄纱,
    /// 所以背面的纸和它四周的页面同一个色调——深色下插画把页面提亮了,只铺平纸色的背面会比四周暗,像个洞(2026-12-06 修)。
    /// 折痕处一道暗边挂在 backView 上。
    private let flapView = UIView()
    private let flapMask = CAShapeLayer()
    private var flapSnapshot: UIView?
    private let backView = UIView()
    private let backMask = CAShapeLayer()
    private let backVeil = UIView()
    private let backCrease = CAGradientLayer()
    private var backPaper: UIView?

    private let pan = UIPanGestureRecognizer()

    private struct Fold {
        var forward: Bool
        var corner: CGPoint
        var vertical: Bool
        var start: CGPoint
        var tip: CGPoint
        var target: PageRef
        var userDriven: Bool
        var castAlpha: CGFloat
        var flapShadowAlpha: CGFloat
    }
    private var fold: Fold?
    /// 手势起来了但没有可翻的页(第一页再往前、末页再往后)
    private var blocked = false

    private struct Anim {
        var from: CGPoint
        var to: CGPoint
        var begin: CFTimeInterval
        var duration: Double
        var auto: Bool
        var commit: Bool
    }
    private var anim: Anim?
    private var link: CADisplayLink?

    // MARK: 生命周期

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .clear
        view.clipsToBounds = true
        for h in holders {
            h.frame = view.bounds
            h.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            view.addSubview(h)
        }
        for v in [castHost, flapShadowHost] {
            v.frame = view.bounds
            v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            v.isUserInteractionEnabled = false
            v.isHidden = true
            view.addSubview(v)
        }
        castHost.layer.addSublayer(cast)
        cast.anchorPoint = CGPoint(x: 0, y: 0.5)
        cast.startPoint = CGPoint(x: 0, y: 0.5)
        cast.endPoint = CGPoint(x: 1, y: 0.5)
        flapShadowHost.layer.addSublayer(flapShadow)
        flapShadow.fillColor = nil
        flapShadow.shadowOffset = .zero

        flapView.isUserInteractionEnabled = false
        flapView.isHidden = true
        flapView.layer.anchorPoint = .zero
        flapView.layer.mask = flapMask
        view.addSubview(flapView)

        backView.isUserInteractionEnabled = false
        backView.isHidden = true
        backView.frame = view.bounds
        backView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        backView.layer.mask = backMask
        backVeil.frame = backView.bounds
        backVeil.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        backView.addSubview(backVeil)
        backView.layer.addSublayer(backCrease)
        backCrease.anchorPoint = CGPoint(x: 0, y: 0.5)
        backCrease.startPoint = CGPoint(x: 0, y: 0.5)
        backCrease.endPoint = CGPoint(x: 1, y: 0.5)
        view.addSubview(backView)

        pan.addTarget(self, action: #selector(panned(_:)))
        pan.maximumNumberOfTouches = 1
        pan.delegate = self
        view.addGestureRecognizer(pan)
    }

    private var laidSize: CGSize = .zero
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let b = view.bounds
        if b.size != laidSize {
            // 转屏、分栏变了:折到一半的收掉(外面随后按新版面重置)
            if laidSize != .zero, fold != nil { abortFold() }
            laidSize = b.size
        }
        CATransaction.begin(); CATransaction.setDisableActions(true)
        flapView.layer.setAffineTransform(.identity)
        flapView.bounds = CGRect(origin: .zero, size: b.size)
        flapView.layer.position = .zero
        flapSnapshot?.frame = flapView.bounds
        CATransaction.commit()
        for p in pages { p?.vc.view.frame = b }
        if fold != nil { render() }
    }

    deinit { link?.invalidate() }

    /// 纸上各处(正文区、页脚、声明条)挪了位置:两张页面各自重排一下。
    func relayoutPages() {
        for p in pages { p?.vc.view.setNeedsLayout() }
    }

    #if DEBUG
    /// 调试(出样张):DESK_FOLD=0.35 开页 2.5 秒后从右下角往后折起、停在这个进度(0–1,同程序翻页走的路)不动,
    /// DESK_FOLD=0.62,0.6 角停在整页宽高的这个比例处;
    /// DESK_FOLD=demo 连着慢慢往后自动折三页(录屏看整张纸怎么翻)。
    private static var debugDone = false
    static let perf = ProcessInfo.processInfo.environment["DESK_PERF"] == "1"
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !Self.debugDone, let v = ProcessInfo.processInfo.environment["DESK_FOLD"] else { return }
        Self.debugDone = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in self?.debugFold(v, left: v == "demo" ? 3 : 0) }
    }

    private func debugFold(_ v: String, left: Int) {
        guard fold == nil, let r = currentRef, let target = pageAfter(r) else { return }
        let corner = CGPoint(x: view.bounds.width, y: view.bounds.height)
        if v == "demo" {
            beginFold(forward: true, target: target, corner: corner, vertical: false, start: corner, userDriven: true)
            startAnim(to: .zero, duration: 2.4, auto: true, commit: true)
            if left > 1 { DispatchQueue.main.asyncAfter(deadline: .now() + 3.4) { [weak self] in self?.debugFold(v, left: left - 1) } }
            return
        }
        beginFold(forward: true, target: target, corner: corner, vertical: false, start: corner, userDriven: false)
        guard var f = fold else { return }
        // 「0.62,0.6」:角拉到整页宽高的这个比例处(看角怎么翻起)
        let xy = v.split(separator: ",").compactMap { Double($0) }.map { CGFloat($0) }
        let t = xy.count == 2 ? CGPoint(x: xy[0] * corner.x, y: xy[1] * corner.y) : autoTip(xy.first ?? 0.3, forward: true)
        f.tip = FoldGeometry.constrain(t, corner: corner, size: view.bounds.size, vertical: false)
        fold = f
        render()
    }
    #endif

    // MARK: 换页

    /// 外面换到某一页(首次显示、跳章、旁白翻页、版面重置)。animated 时自动折一次(往后从右下角折过去,往前倒着来)。
    func show(_ r: PageRef, forward: Bool, animated: Bool) {
        if anim != nil || fold != nil { abortFold() }
        dropPrepared()        // 版面可能换了(重排、跳章):备好的那一页作废
        if pan.state == .began || pan.state == .changed { pan.isEnabled = false; pan.isEnabled = true }
        guard animated, currentRef != nil, view.window != nil, view.bounds.width > 0, !UIAccessibility.isReduceMotionEnabled else {
            replaceCurrent(r)
            return
        }
        let W = view.bounds.width, H = view.bounds.height
        let corner = CGPoint(x: W, y: H)
        beginFold(forward: forward, target: r, corner: corner, vertical: false, start: corner, userDriven: false)
        guard fold != nil else { replaceCurrent(r); return }
        startAnim(to: .zero, duration: Self.autoDuration, auto: true, commit: true)
    }

    private func replaceCurrent(_ r: PageRef) {
        removePage(at: cur)
        install(r, at: cur)
        view.bringSubviewToFront(holders[cur])
        resetVisuals()
        prepareSoon()
    }

    // MARK: 趁空备下一页

    /// 落定后过一小会儿(手停下来、主线程空闲),把往后翻的那一页先建好,垫在当前页底下(当前页是不透明的纸,看不见它;
    /// 旁白也读不到)。下一次往后折起手就直接用它——此前每次起手现建页面,正文栏加页脚约 8 毫秒(模拟器),
    /// 其中页脚那一份 SwiftUI 约 4.5 毫秒。往前翻、跳章、重排照旧现建。
    private var prepareWork: DispatchWorkItem?
    func prepareSoon() {
        prepareWork?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.prepare() }
        prepareWork = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25, execute: w)
    }

    private func prepare() {
        prepareWork = nil
        guard fold == nil, anim == nil, view.window != nil, view.bounds.width > 0, canTurn(),
              let r = currentRef, let t = pageAfter(r), canPrepare(t) else { return }
        let other = 1 - cur
        if pages[other]?.ref == t { return }
        removePage(at: other)
        holders[other].layer.mask = nil
        holders[other].accessibilityElementsHidden = true
        view.insertSubview(holders[other], belowSubview: holders[cur])
        install(t, at: other)
        #if DEBUG
        let t0 = CACurrentMediaTime()
        #endif
        holders[other].layoutIfNeeded()
        #if DEBUG
        if Self.perf { NSLog("DESKPERF fold 备好下一页 %.2f ms", (CACurrentMediaTime() - t0) * 1000) }
        #endif
    }

    private func dropPrepared() {
        prepareWork?.cancel(); prepareWork = nil
        if fold == nil { removePage(at: 1 - cur) }
    }

    private func install(_ r: PageRef, at i: Int) {
        let vc = makePage(r)
        addChild(vc)
        vc.view.frame = view.bounds
        vc.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        holders[i].addSubview(vc.view)
        vc.didMove(toParent: self)
        pages[i] = (r, vc)
    }

    private func removePage(at i: Int) {
        guard let p = pages[i] else { return }
        p.vc.willMove(toParent: nil)
        p.vc.view.removeFromSuperview()
        p.vc.removeFromParent()
        pages[i] = nil
    }

    // MARK: 折页

    private func beginFold(forward: Bool, target: PageRef, corner: CGPoint, vertical: Bool, start: CGPoint, userDriven: Bool) {
        let W = view.bounds.width
        let other = 1 - cur
        #if DEBUG
        let t0 = CACurrentMediaTime()
        #endif
        // 往后翻的那一页趁空备好了(prepareSoon):直接用,起手不再现建页面(正文栏、页脚各一份 SwiftUI)
        let reuse = pages[other]?.ref == target
        prepareWork?.cancel(); prepareWork = nil
        if !reuse {
            removePage(at: other)
            install(target, at: other)
        }
        holders[other].accessibilityElementsHidden = false
        #if DEBUG
        if Self.perf {
            holders[other].layoutIfNeeded()
            NSLog("DESKPERF fold 新页 %.2f ms%@", (CACurrentMediaTime() - t0) * 1000, reuse ? "(备好的)" : "")
        }
        #endif
        let top = forward ? cur : other, under = forward ? other : cur
        let dark = traitCollection.userInterfaceStyle == .dark
        let startTip = forward ? corner : CGPoint(x: -W, y: corner.y)
        fold = Fold(forward: forward, corner: corner, vertical: vertical, start: start, tip: startTip, target: target, userDriven: userDriven,
                    castAlpha: dark ? 0.42 : 0.16, flapShadowAlpha: dark ? 0.5 : 0.17)

        CATransaction.begin(); CATransaction.setDisableActions(true)
        // 次序:下一页 · 投影 · 当前页(遮罩) · 背面的影 · 背面
        view.sendSubviewToBack(holders[top])
        view.sendSubviewToBack(castHost)
        view.sendSubviewToBack(holders[under])
        view.bringSubviewToFront(flapShadowHost)
        view.bringSubviewToFront(flapView)
        view.bringSubviewToFront(backView)
        holders[under].layer.mask = nil
        holders[top].layer.mask = topMask
        configureShadows(dark: dark)
        render()
        CATransaction.commit()

        // 背面要的那一份快照:翻起来的那张页(往后翻是当前页,往前翻是上一页)。按下时截一次
        flapSnapshot?.removeFromSuperview()
        flapSnapshot = nil
        // 只截底子与正文,不带页脚、声明条(它们镜像到背面会透出一条反字的页脚);不是整张纸的页面才截整页
        let topVC = pages[top]?.vc
        if let snap = (topVC as? CurlPageController)?.backSnapshot(afterScreenUpdates: !forward) ?? topVC?.view.snapshotView(afterScreenUpdates: !forward) {
            snap.frame = flapView.bounds
            snap.isUserInteractionEnabled = false
            flapView.insertSubview(snap, at: 0)
            flapSnapshot = snap
        }
        // 背面的纸:取按下前屏幕上那一页(当前页)的底子——往后翻它就是翻起的这页,往前翻它是背面四周露着的那页;
        // 背面要和四周的页面同一个色调。它早已画在屏幕上,快照不必等屏幕更新。拿不到就退回平纸色
        backPaper?.removeFromSuperview()
        backPaper = nil
        let bd = ((pages[cur]?.vc as? CurlPageController)?.backdropView).flatMap { $0.snapshotView(afterScreenUpdates: false) }
        let sheet = bd ?? UIView()
        if bd == nil { sheet.backgroundColor = paper }
        sheet.frame = backView.bounds
        sheet.isUserInteractionEnabled = false
        backView.insertSubview(sheet, at: 0)
        backPaper = sheet
        // 薄纱:浅色罩一层纸色(插画在背面淡下去,纸比四周略白);深色罩一点白(纸抬起来迎着光,略亮于四周,不比页面暗)
        backVeil.backgroundColor = dark ? UIColor.white.withAlphaComponent(Self.darkLift) : paper.resolvedColor(with: traitCollection).withAlphaComponent(Self.lightVeil)
        backView.alpha = 1 - Self.showThrough * (dark ? Self.darkShowThroughScale : 1)
    }

    private func configureShadows(dark: Bool) {
        // 浅色下用暖褐而不是纯黑,免得在米色纸上发灰发脏;深色下纸本身就暗,用黑
        let ink = dark ? UIColor.black : UIColor(red: 0.30, green: 0.20, blue: 0.10, alpha: 1)
        cast.colors = [ink.withAlphaComponent(1).cgColor, ink.withAlphaComponent(0.35).cgColor, ink.withAlphaComponent(0).cgColor]
        cast.locations = [0, 0.3, 1]
        let crease: CGFloat = dark ? 0.32 : 0.10
        backCrease.colors = [ink.withAlphaComponent(crease).cgColor, ink.withAlphaComponent(crease * 0.3).cgColor, ink.withAlphaComponent(0).cgColor]
        backCrease.locations = [0, 0.4, 1]
        flapShadow.shadowColor = ink.cgColor
        flapShadow.shadowRadius = dark ? 7 : 6
    }

    /// 按当前 tip 摆好三块区域与阴影。只改遮罩路径与几个层的位置,不截图、不重画页面。
    private func render() {
        guard let f = fold else { return }
        let size = view.bounds.size
        let g = FoldGeometry(size: size, corner: f.corner, tip: f.tip)
        CATransaction.begin(); CATransaction.setDisableActions(true)
        defer { CATransaction.commit() }
        topMask.frame = CGRect(origin: .zero, size: size)
        flapMask.frame = CGRect(origin: .zero, size: size)
        if g.isFlat {
            topMask.path = CGPath(rect: CGRect(origin: .zero, size: size), transform: nil)
            flapView.isHidden = true; backView.isHidden = true; castHost.isHidden = true; flapShadowHost.isHidden = true
            return
        }
        topMask.path = FoldGeometry.path(g.flatPart)
        flapMask.path = FoldGeometry.path(g.liftedPart)
        flapView.layer.setAffineTransform(g.reflection)
        backMask.frame = CGRect(origin: .zero, size: size)
        backMask.path = FoldGeometry.path(g.backPart)
        flapView.isHidden = false
        backView.isHidden = false
        castHost.isHidden = false
        flapShadowHost.isHidden = false

        // 刚起手与快翻完时阴影跟着淡出,翻完那一刻换页不跳
        let fl = g.flipped
        let fadeIn: CGFloat = min(1, fl / 0.06)
        let fadeOut: CGFloat = min(1, (1 - fl) / 0.12)
        let fade: CGFloat = max(0, min(fadeIn, fadeOut))
        let span: CGFloat = (size.width * size.width + size.height * size.height).squareRoot() * 2.2
        let rot = CGAffineTransform(rotationAngle: g.angle)

        let cw: CGFloat = min(34, max(8, g.length * 0.16))
        cast.bounds = CGRect(x: 0, y: 0, width: cw, height: span)
        cast.position = g.mid
        cast.setAffineTransform(rot)
        cast.opacity = Float(f.castAlpha * fade)

        let bw: CGFloat = min(20, max(5, g.length * 0.08))
        backCrease.bounds = CGRect(x: 0, y: 0, width: bw, height: span)
        backCrease.position = g.mid
        backCrease.setAffineTransform(CGAffineTransform(rotationAngle: g.angle + .pi))     // 背面在折痕平着的那一侧(−法向)

        flapShadow.shadowPath = FoldGeometry.path(g.backPart)
        flapShadow.shadowOpacity = Float(f.flapShadowAlpha * fade)
    }

    /// 折完 / 弹回:干净地换成新页(或留在原页),收掉遮罩与背面。
    private func finishFold(commit: Bool) {
        stopLink()
        anim = nil
        guard let f = fold else { return }
        CATransaction.begin(); CATransaction.setDisableActions(true)
        let other = 1 - cur
        if commit {
            removePage(at: cur)
            cur = other
        } else {
            removePage(at: other)
        }
        fold = nil
        view.bringSubviewToFront(holders[cur])
        resetVisuals()
        CATransaction.commit()
        if commit, f.userDriven, let r = currentRef { onLanded(r) }
        prepareSoon()
    }

    /// 中途收掉(外面换页、转屏):留在原页,不报落定。
    private func abortFold() {
        stopLink()
        anim = nil
        guard fold != nil else { return }
        CATransaction.begin(); CATransaction.setDisableActions(true)
        removePage(at: 1 - cur)
        fold = nil
        view.bringSubviewToFront(holders[cur])
        resetVisuals()
        CATransaction.commit()
        prepareSoon()
    }

    private func resetVisuals() {
        CATransaction.begin(); CATransaction.setDisableActions(true)
        holders[0].layer.mask = nil
        holders[1].layer.mask = nil
        flapSnapshot?.removeFromSuperview()
        flapSnapshot = nil
        backPaper?.removeFromSuperview()
        backPaper = nil
        backView.isHidden = true
        flapView.isHidden = true
        flapView.layer.setAffineTransform(.identity)
        castHost.isHidden = true
        flapShadowHost.isHidden = true
        flapShadow.shadowPath = nil
        CATransaction.commit()
    }

    // MARK: 手势

    private var selecting: Bool {
        ((currentPage as? CurlPageController)?.inner as? TextPageController)?.hasSelection == true
    }

    func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
        guard g === pan else { return true }
        guard canTurn(), currentRef != nil, !selecting else { return false }      // 选着字时拖的是选区拖柄
        let v = pan.velocity(in: view)
        return abs(v.x) > abs(v.y) * 0.5          // 竖着拖不翻页
    }

    /// 章末页是能竖着滚的 SwiftUI 滚动视图:它的拖动等折页手势先判(横着拖起折页,竖着拖折页不起、交还给它滚)。
    /// 正文栏的文本视图也是滚动视图,但不滚、且长按选字要立即起,不在此列。
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
        g === pan && other is UIPanGestureRecognizer && other.view is UIScrollView && !(other.view is UITextView)
    }

    @objc private func panned(_ g: UIPanGestureRecognizer) {
        let p = g.location(in: view)
        switch g.state {
        case .began:
            blocked = false
            if anim != nil { settleNow() }      // 上一下还在动画里:直接落定,接着翻
            guard fold == nil, let r = currentRef, canTurn() else { blocked = true; return }
            let tr = g.translation(in: view), v = g.velocity(in: view)
            let dx = abs(tr.x) > 0.5 ? tr.x : v.x
            let forward = dx < 0
            guard let target = forward ? pageAfter(r) : pageBefore(r) else { blocked = true; return }
            let start = CGPoint(x: p.x - tr.x, y: p.y - tr.y)
            let W = view.bounds.width, H = view.bounds.height
            let corner: CGPoint
            let vertical: Bool
            if start.y < H / 3 { corner = CGPoint(x: W, y: 0); vertical = false }
            else if start.y > H * 2 / 3 { corner = CGPoint(x: W, y: H); vertical = false }
            else { corner = CGPoint(x: W, y: start.y); vertical = true }
            beginFold(forward: forward, target: target, corner: corner, vertical: vertical, start: start, userDriven: true)
            track(p)
        case .changed:
            if !blocked { track(p) }
        case .ended, .cancelled, .failed:
            if !blocked { release(velocity: g.state == .ended ? g.velocity(in: view) : .zero, cancelled: g.state != .ended) }
            blocked = false
        default: break
        }
    }

    /// 手指 → 被翻起那一角的位置
    private func track(_ p: CGPoint) {
        guard var f = fold, anim == nil else { return }
        let size = view.bounds.size
        let W = size.width
        var t: CGPoint
        if f.forward {
            // 角从原位开始跟手:手指往左走出 catchUp 之后,角就在手指底下
            let travel: CGFloat = max(0, f.start.x - p.x)
            let k: CGFloat = max(0, 1 - travel / (W * Self.catchUp))
            t = CGPoint(x: p.x + (f.corner.x - f.start.x) * k, y: p.y + (f.corner.y - f.start.y) * k)
        } else {
            // 上一页从书脊外折回来:手指走完剩下的路程时正好铺平
            let denom: CGFloat = max(W - f.start.x, W * 0.5)
            let d: CGFloat = p.x - f.start.x
            t = CGPoint(x: -W + 2 * W * d / denom, y: f.corner.y + (p.y - f.start.y) * 0.6)
        }
        f.tip = FoldGeometry.constrain(t, corner: f.corner, size: size, vertical: f.vertical)
        fold = f
        render()
    }

    private func release(velocity v: CGPoint, cancelled: Bool) {
        guard let f = fold else { return }
        let g = FoldGeometry(size: view.bounds.size, corner: f.corner, tip: f.tip)
        let fl = g.flipped
        let commit: Bool
        if cancelled { commit = false }
        else if f.forward { commit = v.x < -Self.flingVelocity || (v.x <= Self.flingVelocity && fl > Self.commitForward) }
        else { commit = v.x > Self.flingVelocity || (v.x >= -Self.flingVelocity && (1 - fl) > Self.commitBackward) }
        let W = view.bounds.width
        let end = f.forward == commit ? CGPoint(x: -W, y: f.corner.y) : f.corner
        startAnim(to: end, duration: commit ? Self.settleDuration : Self.returnDuration, auto: false, commit: commit)
    }

    // MARK: 动画

    private func startAnim(to end: CGPoint, duration: Double, auto: Bool, commit: Bool) {
        guard let f = fold else { return }
        anim = Anim(from: f.tip, to: end, begin: CACurrentMediaTime(), duration: duration, auto: auto, commit: commit)
        stopLink()
        let l = CADisplayLink(target: WeakTarget(self), selector: #selector(WeakTarget.tick))
        l.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
        l.add(to: .main, forMode: .common)
        link = l
    }

    private func stopLink() { link?.invalidate(); link = nil }

    /// 自动折页(程序翻页)走的路:角从右下角出发,略向上拱一点,折到书脊另一边
    private func autoTip(_ e: CGFloat, forward: Bool) -> CGPoint {
        let W = view.bounds.width, H = view.bounds.height
        let s: CGFloat = forward ? e : 1 - e
        return CGPoint(x: W - 2 * W * s, y: H - H * 0.2 * sin(.pi * s))
    }

    fileprivate func tick() {
        guard let a = anim, var f = fold else { stopLink(); return }
        let t = min(1, (CACurrentMediaTime() - a.begin) / a.duration)
        let size = view.bounds.size
        if a.auto {
            // 先加速后减速
            let e: CGFloat = CGFloat(t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2)
            f.tip = FoldGeometry.constrain(autoTip(e, forward: f.forward), corner: f.corner, size: size, vertical: false)
        } else {
            // 减速
            let e: CGFloat = CGFloat(1 - pow(1 - t, 3))
            let x: CGFloat = a.from.x + (a.to.x - a.from.x) * e
            let y: CGFloat = a.from.y + (a.to.y - a.from.y) * e
            f.tip = FoldGeometry.constrain(CGPoint(x: x, y: y), corner: f.corner, size: size, vertical: f.vertical)
        }
        fold = f
        render()
        if t >= 1 { finishFold(commit: a.commit) }
    }

    /// 动画还没走完就又按下去了:直接落到终点
    private func settleNow() {
        guard let a = anim else { return }
        finishFold(commit: a.commit)
    }
}

/// CADisplayLink 会强引用 target:隔一层弱引用,控制器释放时不被拖住。
private final class WeakTarget: NSObject {
    weak var owner: FoldPageViewController?
    init(_ o: FoldPageViewController) { owner = o }
    @objc func tick() { owner?.tick() }
}
