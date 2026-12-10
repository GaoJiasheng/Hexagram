import SwiftUI
import UIKit

/// 长按选字后的菜单项。
enum ReaderMenuAction {
    case mark([HLPiece], color: Int)    // 划线
    case annotate([HLPiece])            // 批注:先划一条默认色,再写批注
    case find(String)                   // 查本书
}

/// 一页正文:一栏或并排两栏不可编辑的文本框。每栏一个独立的 ColumnTextView(自己的 storage / 排版器 / 容器),
/// 字的范围与断行取自这一章共用排版器的分页结果(见 ChapterLayout.makeColumnView)——这样每一页、每一栏都能长按选字。
final class TextPageController: UIViewController, UITextViewDelegate, UIGestureRecognizerDelegate {
    let ref: PageRef
    private let layout: ChapterLayout
    private let pageSize: CGSize
    private var columns: [(index: Int, view: ColumnTextView, clip: ColumnClipView)] = []
    /// 点了带注的字词:注与它所在的段下标(本页这一章里的)。
    var onNote: ((Note, Int?) -> Void)?
    /// 点了段名、爻题、篇首说明:值是说明卡的键(见 StudyCardRef)。
    var onCard: ((String) -> Void)?
    /// 点了正文(不落在注释词、互指等上):段号与这一段在屏上的位置(旁白的「看译文」动作没有位置,给 nil)。
    var onSeg: ((Int, SegAnchor?) -> Void)?
    var onHighlight: ((String) -> Void)?
    var onMenu: ((ReaderMenuAction) -> Void)?
    /// 点了互指的字句:值是这几个字上的互指记号(见 .deskXref)。
    var onXref: (([String]) -> Void)?
    /// 点了着色的说话人名字:值是说话人的键(见 .deskSpeaker)。
    var onSpeaker: ((String) -> Void)?
    /// 点了引书的说话人(「诗云」):值是同一处那条跨书互指的记号(见 .deskCite)。
    var onCite: ((String) -> Void)?
    /// 互指记号 → 对方那一处的名字(旁白的「又见:…」动作用)。
    var xrefName: ((String) -> String?)?
    /// 旁白翻页(三指轻扫、「上一页 / 下一页」动作):true 往后。翻得动返回 true。
    var onTurn: ((Bool) -> Bool)?
    /// 此刻是不是「全部展开译文」(那时单段的看译文 / 收起不起作用,不给这个动作)。
    var translationAll: (() -> Bool)?
    /// 点在字外的纸上(离每一行都远):点的位置的横坐标与本页宽(分左边 / 中间 / 右边,见 GestureRules.paperZone)。
    var onPaper: ((CGFloat, CGFloat) -> Void)?
    /// 这一页有没有正选着的字(仿真翻页时,选着字就不让翻页手势抢走拖动)。
    var hasSelection: Bool { columns.contains { $0.view.selectedRange.length > 0 } }

    init(ref: PageRef, layout: ChapterLayout, pageSize: CGSize) {
        self.ref = ref; self.layout = layout; self.pageSize = pageSize
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .clear
        for i in layout.columnIndices(ofPage: ref.page) {
            let tv = layout.makeColumnView(i)
            tv.delegate = self
            let tap = UITapGestureRecognizer(target: self, action: #selector(tapped(_:)))
            tap.name = "desk.tap"
            tap.delegate = self
            tv.addGestureRecognizer(tap)
            let clip = ColumnClipView(tv)
            installAccessibility(column: tv, clip: clip, layout: layout)
            view.addSubview(clip)
            columns.append((i, tv, clip))
        }
        // 栏外的纸(四边留白、最后一页字下面的空白):文本框收不到,页面自己接
        let paper = UITapGestureRecognizer(target: self, action: #selector(paperTapped(_:)))
        paper.name = "desk.paper"
        paper.delegate = self
        view.addGestureRecognizer(paper)
    }

    /// 栏外轻点:点在某一栏的文本框上的交给那一栏(文本框自己判是字还是纸);栏的裁切框比字高,框里字下面的空白也算纸。
    @objc private func paperTapped(_ g: UITapGestureRecognizer) {
        let p = g.location(in: view)
        var hit = view.hitTest(p, with: nil)
        while let h = hit, h !== view { if h is ColumnTextView { return }; hit = h.superview }
        paper(at: p)
    }

    /// 点到了纸:选着字时只是取消选择;长按松手的那一下不算。
    private func paper(at p: CGPoint) {
        if hasSelection { return }
        if ProcessInfo.processInfo.systemUptime - downAt > 0.45 { return }
        onPaper?(p.x, view.bounds.width)
    }

    func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

    /// 按下的时刻:按得久的是长按选字,松手时轻点手势也会报一次,要认出来丢掉。
    private var downAt: TimeInterval = 0
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        downAt = touch.timestamp
        return true
    }

    /// 轻点:破绽 → 破绽卡;注释词 → 出注;互指 → 预览条;划线 → 划线面板;其余正文 → 展开 / 收起这一段的译文。正选着字时轻点只取消选择。
    @objc private func tapped(_ g: UITapGestureRecognizer) {
        guard let tv = g.view as? ColumnTextView else { return }
        // 正选着字(或长按选字刚松手,轻点手势也会报一次):不出注、不展开,取消选择交给系统
        if hasSelection { return }
        if ProcessInfo.processInfo.systemUptime - downAt > 0.45 { return }
        let lm = tv.layoutManager, c = tv.textContainer
        guard tv.textStorage.length > 0 else { return }
        let p = g.location(in: tv)
        let glyph = lm.glyphIndex(for: p, in: c)
        let line = lm.lineFragmentRect(forGlyphAt: glyph, effectiveRange: nil)
        guard line.insetBy(dx: 0, dy: -6).contains(p) else {
            // 离最近一行也远(字下面的空白、大段间的缝):是点在纸上;贴着行的缝里不算(多半是想点那一段)
            if GestureRules.isPaper(tapY: p.y, lineTop: line.minY, lineBottom: line.maxY) { paper(at: g.location(in: view)) }
            return
        }
        let local = lm.characterIndexForGlyph(at: glyph)
        let ch = local + tv.offset
        let box = lm.boundingRect(forGlyphRange: NSRange(location: glyph, length: 1), in: c)
        // 四柱签(命理书):整枚可点,排在最前——签上的字也可能带注、带划线,点签就是要看盘
        if let pl = layout.pillar(atCharacter: ch), box.insetBy(dx: -6, dy: -8).contains(p) || lm.boundingRect(forGlyphRange: lm.glyphRange(forCharacterRange: NSIntersectionRange(NSRange(location: pl.range.location - tv.offset, length: pl.range.length), NSRange(location: 0, length: tv.textStorage.length)), actualCharacterRange: nil), in: c).insetBy(dx: -8, dy: -8).contains(p) {
            onCard?(StudyEntry.pillar(pl.idx).raw)
            return
        }
        // 破绽(伪书才有):排在注释词之前——这类书读的就是破绽,而被标的那句往往字字有注,注在前破绽就点不到了。
        // 句里的注在破绽卡底下照列(StudyFlawPage「这句里的字词」)。波浪线在字下沿之下,点的范围往下多放。
        if let f = layout.flawIndices(atCharacter: ch)?.first, box.insetBy(dx: -4, dy: -6).offsetBy(dx: 0, dy: 4).contains(p) {
            onCard?(StudyEntry.flaw(f).raw)
            return
        }
        if let n = layout.note(atCharacter: ch), box.insetBy(dx: -4, dy: -6).contains(p) {
            onNote?(n, layout.noteSeg(atCharacter: ch))
            return
        }
        // 互指:线画在字下沿之下,点的范围往下多放一点
        if let t = layout.xrefTokens(atCharacter: ch), box.insetBy(dx: -4, dy: -6).offsetBy(dx: 0, dy: 3).contains(p) {
            onXref?(t)
            return
        }
        if let id = layout.highlightID(atCharacter: ch), box.insetBy(dx: -4, dy: -6).contains(p) {
            onHighlight?(id)
            return
        }
        // 引书(「诗云」):同一处有跨书互指的走它的预览条;没有的不响应(落到下面「展开译文」也不该:点的是标记)
        if let c = layout.cite(atCharacter: ch), box.insetBy(dx: -4, dy: -6).contains(p) {
            if let t = c.token { onCite?(t) }
            return
        }
        // 说话人的名字:出他的汇读(没有汇读的出人物卡)。注释词、互指、划线在前
        if let who = layout.speaker(atCharacter: ch), box.insetBy(dx: -4, dy: -6).contains(p) {
            onSpeaker?(who)
            return
        }
        // 段名、爻题:出说明卡(点在这一行的字附近才算,行尾的空白仍是「展开译文」)
        if let hit = layout.card(atCharacter: ch) {
            let lr = NSIntersectionRange(NSRange(location: hit.range.location - tv.offset, length: hit.range.length), NSRange(location: 0, length: tv.textStorage.length))
            if lr.length > 0, lm.boundingRect(forGlyphRange: lm.glyphRange(forCharacterRange: lr, actualCharacterRange: nil), in: c).insetBy(dx: -14, dy: -8).contains(p) {
                onCard?(hit.key)
                return
            }
        }
        if let s = layout.seg(atCharacter: ch) { onSeg?(s, segAnchor(s, in: tv, tap: tv.convert(p, to: nil))) }
    }

    /// 这一段在所点那一栏里看得见的字框、那一栏的框(窗口坐标)。译文卡摆在它旁边。
    private func segAnchor(_ s: Int, in tv: ColumnTextView, tap: CGPoint) -> SegAnchor? {
        guard let clip = tv.superview else { return nil }
        var r: NSRange?
        tv.textStorage.enumerateAttribute(.deskSeg, in: NSIntersectionRange(tv.visible, NSRange(location: 0, length: tv.textStorage.length))) { v, rr, _ in
            guard v as? Int == s else { return }
            r = r.map { NSUnionRange($0, rr) } ?? rr
        }
        guard let r else { return nil }
        let lm = tv.layoutManagerD
        let box = lm.boundingRect(forGlyphRange: lm.glyphRange(forCharacterRange: r, actualCharacterRange: nil), in: tv.textContainer)
        return SegAnchor(seg: tv.convert(box, to: nil), column: clip.convert(clip.bounds.insetBy(dx: 0, dy: ColumnClipView.margin), to: nil), tap: tap)
    }


    /// 长按选字后的菜单:换成我们自己的——划线(四色)、批注、查本书、拷贝。不要系统的查询、翻译、共享。
    /// 选中的只有章题、条号等不属于任何段的字时,不给划线 / 批注。
    func textView(_ textView: UITextView, editMenuForTextIn range: NSRange, suggestedActions: [UIMenuElement]) -> UIMenu? {
        // 本栏的下标换成整章的
        let local = range
        let range = NSRange(location: local.location + ((textView as? ColumnTextView)?.offset ?? 0), length: local.length)
        let all = layout.storage.string as NSString
        guard range.length > 0, NSMaxRange(range) <= all.length else { return UIMenu(children: []) }
        let text = all.substring(with: range)
        let pieces = layout.pieces(in: range)
        let done = { [weak textView] in textView?.selectedTextRange = nil }
        var items: [UIMenuElement] = []
        if !pieces.isEmpty {
            let dots = (0..<4).map { c -> UIAction in
                let a = UIAction(title: HLColor.names[c], image: HLColor.dot(c)) { [weak self] _ in self?.onMenu?(.mark(pieces, color: c)); done() }
                a.accessibilityLabel = "划\(HLColor.names[c])线"
                return a
            }
            items.append(UIMenu(title: "划线", image: UIImage(systemName: "highlighter"), options: [], preferredElementSize: .small, children: dots))
            items.append(UIAction(title: "批注") { [weak self] _ in self?.onMenu?(.annotate(pieces)); done() })
        }
        let q = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if !q.isEmpty {
            items.append(UIAction(title: "查本书") { [weak self] _ in self?.onMenu?(.find(q)); done() })
        }
        items.append(UIAction(title: "拷贝") { _ in UIPasteboard.general.string = text; done() })
        return UIMenu(children: items)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        // 整页(一栏或两栏 + 中缝)水平居中;最后一页只有左栏时,左栏仍在原位,不挪到中间
        let x0 = (view.bounds.width - pageSize.width) / 2
        for (k, col) in columns.enumerated() {
            let m = ColumnClipView.margin
            col.clip.frame = CGRect(x: x0 + CGFloat(k) * (layout.columnWidth + layout.gutter), y: -m, width: layout.columnWidth,
                                    height: layout.height(ofColumn: col.index, full: pageSize.height) + m * 2)
        }
    }

    func textViewDidChangeSelection(_ textView: UITextView) { (textView as? ColumnTextView)?.clampSelection() }

    /// 长按不出系统的链接预览菜单(注释词已不带 .link,留着以防别处的链接)。
    func textView(_ textView: UITextView, menuConfigurationFor textItem: UITextItem, defaultMenu: UIMenu) -> UITextItem.MenuConfiguration? { nil }
}

/// 阅读页上一个连续手势的阶段(上滑合书:值是竖直位移;双指捏合:值是缩放倍数)。
enum ReaderGesturePhase: Equatable {
    case changed(CGFloat)
    case ended(CGFloat, velocity: CGFloat)
    case cancelled
}

/// 轻点的那一段在屏上的位置(窗口坐标):这一段在所点那一栏里看得见的字框、那一栏的框、点在哪。
struct SegAnchor: Equatable {
    var seg: CGRect
    var column: CGRect
    var tap: CGPoint
}

/// 章末页:SwiftUI 画的,套一层带页码的控制器。
final class EndPageController: UIHostingController<AnyView> {
    let ref: PageRef
    init(ref: PageRef, content: AnyView) {
        self.ref = ref
        super.init(rootView: content)
        view.backgroundColor = .clear
    }
    @MainActor required dynamic init?(coder: NSCoder) { fatalError() }
}

/// 仿真翻页时一页的底子:纸色 + 顶上一抹主题色 + 本章题头插画(或章号水印),与阅读页背后那层画法一致、按屏幕坐标对齐——
/// 折起来的那一页是不透明的纸,折痕那边露出的是下一页自己的底子,不是透出来的字。
struct PageBackdropSpec {
    var paper: UIColor
    var accent: UIColor
    var accent2: UIColor
    var art: UIImage?
    var artOpacity: CGFloat        // 浅色下的不透明度;深色再乘 0.55(同 ReaderScreen.backdrop)
    var watermark: String
}

final class PageBackdropView: UIView {
    let spec: PageBackdropSpec
    /// 翻页控制器的视图:本页在整屏底子坐标里的位置按它算(滑动时页面在挪,不能拿页面自己去换算)。
    weak var anchor: UIView?
    private var origin: CGPoint { guard let a = anchor, let w = a.window else { return .zero }; return a.convert(CGPoint.zero, to: w) }
    private var canvas: CGSize { anchor?.window?.bounds.size ?? .zero }
    override func didMoveToWindow() { super.didMoveToWindow(); setNeedsDisplay() }

    init(spec: PageBackdropSpec) {
        self.spec = spec
        super.init(frame: .zero)
        isOpaque = true
        contentMode = .redraw
        isUserInteractionEnabled = false
        registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (v: PageBackdropView, _) in v.setNeedsDisplay() }
    }
    required init?(coder: NSCoder) { fatalError() }

    override func draw(_ rect: CGRect) {
        guard let ctx = UIGraphicsGetCurrentContext() else { return }
        let tc = traitCollection
        let dark = tc.userInterfaceStyle == .dark
        spec.paper.resolvedColor(with: tc).setFill()
        ctx.fill(bounds)
        let W = canvas.width > 0 ? canvas.width : bounds.width, H = canvas.height > 0 ? canvas.height : bounds.height
        let o = origin
        ctx.saveGState()
        ctx.translateBy(x: -o.x, y: -o.y)
        // 顶上一抹主题色(整屏高的前四分之一)
        let a1 = spec.accent.resolvedColor(with: tc), a2 = spec.accent2.resolvedColor(with: tc)
        if let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                              colors: [a1.withAlphaComponent(0.14).cgColor, a2.withAlphaComponent(0.05).cgColor, a2.withAlphaComponent(0).cgColor] as CFArray,
                              locations: [0, 0.5, 1]) {
            ctx.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: H * 0.25), options: [])
        }
        if let img = spec.art {
            let ah = min(H * 0.52, W * 0.8)
            let box = CGRect(x: 0, y: H - ah, width: W, height: ah)
            let scale = max(box.width / img.size.width, box.height / img.size.height)
            let iw = img.size.width * scale, ih = img.size.height * scale
            let r = CGRect(x: box.midX - iw / 2, y: box.maxY - ih, width: iw, height: ih)
            ctx.setAlpha(spec.artOpacity * (dark ? 0.55 : 1))
            ctx.beginTransparencyLayer(auxiliaryInfo: nil)
            ctx.clip(to: box)
            img.draw(in: r)
            // 自下而上淡出:上沿透明,到一半八成,底部全显
            ctx.setBlendMode(.destinationIn)
            if let m = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                                  colors: [UIColor.black.withAlphaComponent(0).cgColor, UIColor.black.withAlphaComponent(0.8).cgColor, UIColor.black.cgColor] as CFArray,
                                  locations: [0, 0.5, 1]) {
                ctx.drawLinearGradient(m, start: CGPoint(x: 0, y: box.minY), end: CGPoint(x: 0, y: box.maxY), options: [])
            }
            ctx.endTransparencyLayer()
        } else if !spec.watermark.isEmpty {
            var size = min(W * 0.42, 340)
            let s = spec.watermark as NSString
            var attrs: [NSAttributedString.Key: Any] = [.font: Fonts.uiSong(size, bold: true), .foregroundColor: a1.withAlphaComponent(0.05)]
            var sz = s.size(withAttributes: attrs)
            let maxW = W * 0.92
            if sz.width > maxW { size *= maxW / sz.width; attrs[.font] = Fonts.uiSong(size, bold: true); sz = s.size(withAttributes: attrs) }
            s.draw(at: CGPoint(x: W - W * 0.04 - sz.width, y: H - H * 0.05 - sz.height), withAttributes: attrs)
        }
        ctx.restoreGState()
    }
}

/// 仿真翻页时纸上几样东西的位置(翻页控件自己的坐标;纸铺满整屏)。
/// 正文区与阅读页版面那一栏同一个框——分页按它的大小排,只是纸比它大,四边留白、页脚、声明条也在纸上。
struct CurlFrames: Equatable {
    var text: CGRect = .zero
    var footer: CGRect = .zero
    var banner: CGRect = .zero

    /// 阅读页上量到的位置(同一个坐标系里):纸本身、正文区、页脚、声明条。
    struct Measured: Equatable {
        var paper: CGRect = .zero
        var text: CGRect = .zero
        var footer: CGRect = .zero
        var banner: CGRect = .zero
        /// 换成纸自己的坐标
        var relative: CurlFrames {
            let dx = -paper.minX, dy = -paper.minY
            return CurlFrames(text: text.offsetBy(dx: dx, dy: dy), footer: footer.offsetBy(dx: dx, dy: dy),
                              banner: banner == .zero ? .zero : banner.offsetBy(dx: dx, dy: dy))
        }
    }
}

/// 仿真翻页时纸上的一块 SwiftUI(页脚、声明条):每次重画都调一次 make,
/// 里面读到的阅读状态(读法、顺着读、学过的小印……)变了就跟着刷新。
struct LivePagePart: View {
    let make: () -> AnyView
    var body: some View { make() }
}

/// 仿真翻页的一页:一整张纸。底子铺满,正文页(或章末页)作子控制器放在正文区,页脚、声明条放在版面上原来的位置。
final class CurlPageController: UIViewController {
    let ref: PageRef
    let inner: UIViewController
    private let backdrop: PageBackdropView
    private let footer: UIViewController?
    private let banner: UIViewController?
    /// 纸上各处的位置(随转屏、分栏变)
    var frames: () -> CurlFrames? = { nil }
    /// 这一页的底子(仿真翻页的背面用它的快照垫纸)
    var backdropView: UIView { backdrop }
    init(ref: PageRef, inner: UIViewController, backdrop: PageBackdropView, footer: AnyView?, banner: AnyView?) {
        self.ref = ref; self.inner = inner; self.backdrop = backdrop
        self.footer = footer.map { Self.host($0) }
        self.banner = banner.map { Self.host($0) }
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError() }

    private static func host(_ v: AnyView) -> UIViewController {
        let h = UIHostingController(rootView: v.frame(maxWidth: .infinity, maxHeight: .infinity))
        h.view.backgroundColor = .clear
        h.safeAreaRegions = []          // 位置由外面给定(阅读页上量好的),不再自己让安全区
        h.sizingOptions = []
        return h
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        backdrop.frame = view.bounds
        backdrop.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(backdrop)
        // 次序:底子 · 页脚 · 声明条 · 正文(正文区不盖页脚,点页脚的按钮落在页脚上)
        for c in [footer, banner, inner].compactMap({ $0 }) {
            addChild(c)
            view.addSubview(c.view)
            c.didMove(toParent: self)
        }
        // 旁白顺序按版面:声明条、正文、页脚
        view.accessibilityElements = [banner?.view, inner.view, footer?.view].compactMap { $0 }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let f = frames()
        let text = f?.text ?? .zero
        inner.view.frame = text.isEmpty ? view.bounds : text
        footer?.view.frame = f?.footer ?? .zero
        banner?.view.frame = f?.banner ?? .zero
        footer?.view.isHidden = (f?.footer ?? .zero).isEmpty
        banner?.view.isHidden = (f?.banner ?? .zero).isEmpty
    }

    /// 背面透印用的快照:底子 + 正文,不带页脚与声明条——它们镜像过去会在背面透出一条反着的页脚。
    func backSnapshot(afterScreenUpdates: Bool) -> UIView? {
        guard let bd = backdrop.snapshotView(afterScreenUpdates: afterScreenUpdates) else { return nil }
        let box = UIView(frame: view.bounds)
        box.isUserInteractionEnabled = false
        bd.frame = backdrop.frame
        box.addSubview(bd)
        if let tx = inner.view.snapshotView(afterScreenUpdates: afterScreenUpdates) {
            tx.frame = inner.view.frame
            box.addSubview(tx)
        }
        return box
    }
}

/// 左右翻页的容器。滑动:系统的 UIPageViewController(.scroll);仿真:自绘的平面折页 FoldPageViewController(翻页方式设置)。
/// 换翻页方式时外面换 id 重建本控制器,model.current 不变,停在同一页。
struct PagedReader: UIViewControllerRepresentable {
    let model: ReaderModel
    let version: Int            // 排版版本:变了就整体重置到 model.current
    var curl = false
    /// 仿真翻页时每页的底子(滑动时页面透明,底子是阅读页背后那一层)。
    var backdrop: ((PageRef) -> PageBackdropSpec)?
    /// 仿真翻页:纸铺满整个翻页控件,正文、页脚、声明条各在哪(nil = 滑动,控件就是正文区)
    var frames: CurlFrames?
    /// 仿真翻页:每页纸上的页脚、声明条(声明条只有每章第一页有,其余页 nil)
    var pageFooter: ((PageRef) -> AnyView)?
    var pageBanner: ((PageRef) -> AnyView?)?
    /// 注与它在哪(这一页所在章、段;k 是注的词)。
    let onNote: (Note, StudyPack.Loc?) -> Void
    var onCard: (String) -> Void = { _ in }
    let onSeg: (PageRef, Int, SegAnchor?) -> Void
    let endPage: (PageRef) -> AnyView
    var onHighlight: (String) -> Void = { _ in }
    var onMenu: (PageRef, ReaderMenuAction) -> Void = { _, _ in }
    var onXref: ([String]) -> Void = { _ in }
    var onSpeaker: (String) -> Void = { _ in }
    var onCite: (String) -> Void = { _ in }
    /// 点在字外的纸上:哪一块(左 / 中 / 右,见 GestureRules.paperZone)。
    var onPaper: (PaperZone) -> Void = { _ in }
    /// 上滑合书:推着走、松手、作罢(见 ReaderGesturePhase)。
    var onLift: (ReaderGesturePhase) -> Void = { _ in }
    /// 双指捏合:当前的缩放倍数、松手、作罢。
    var onPinch: (ReaderGesturePhase) -> Void = { _ in }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIViewController(context: Context) -> UIViewController {
        let c = context.coordinator
        if curl {
            // 仿真:平面折页。只认拖动,不加「点页边翻页」(滑动模式也没有;轻点留给「看译文」)
            let fold = FoldPageViewController()
            fold.paper = backdrop?(model.current).paper ?? .systemBackground
            fold.pageAfter = { [weak c] r in c?.parent.model.after(r) }
            fold.pageBefore = { [weak c] r in c?.parent.model.before(r) }
            fold.makePage = { [weak c] r in c?.controller(for: r) ?? UIViewController() }
            fold.canTurn = { [weak c] in c?.parent.model.isLaidOut ?? false }      // 排版没完不起折页、不去取下一页
            fold.canPrepare = { [weak c] r in c?.parent.model.hasLayout(r.ch) ?? false }
            model.onPrefetched = { [weak fold] in fold?.prepareSoon() }      // 下一章预排好了:章末页上把下一章第一页也先备好
            fold.onLanded = { [weak c] r in
                guard let c else { return }
                c.shown = r
                c.parent.model.landed(on: r)
            }
            c.fold = fold
            c.host = fold.view
            c.installGestures(on: fold.view)
            return fold
        }
        let pvc = UIPageViewController(transitionStyle: .scroll, navigationOrientation: .horizontal, options: [.interPageSpacing: 24])
        pvc.dataSource = context.coordinator
        pvc.delegate = context.coordinator
        pvc.view.backgroundColor = .clear
        context.coordinator.pvc = pvc
        context.coordinator.host = pvc.view
        context.coordinator.installGestures(on: pvc.view)
        return pvc
    }

    func updateUIViewController(_ vc: UIViewController, context: Context) {
        let c = context.coordinator
        c.parent = self
        if c.frames != frames {
            // 转屏、分栏、声明条出没:纸上各处挪位(分页不受影响;版面大小变了的,下面按新版本整体重置)
            c.frames = frames
            (vc as? FoldPageViewController)?.relayoutPages()
        }
        guard model.pageSize != .zero else { return }
        if c.shownVersion != version || c.shown != model.current {
            let dir: UIPageViewController.NavigationDirection = {
                guard let s = c.shown, c.shownVersion == version else { return .forward }
                return (model.current.ch, model.current.page) < (s.ch, s.page) ? .reverse : .forward
            }()
            // 跳章、跳到划线等程序翻页:开了「减弱动态效果」就直接换页,不滑过去(手指翻页照常跟手)
            let animated = c.shownVersion == version && c.shown != nil && !UIAccessibility.isReduceMotionEnabled
            c.shownVersion = version
            c.shown = model.current
            if let fold = vc as? FoldPageViewController {
                // 仿真:相邻一页(旁白翻页)与跳章都自动折一次(往后从右下角折过去);减弱动态效果时直接换页
                fold.paper = backdrop?(model.current).paper ?? .systemBackground
                fold.show(model.current, forward: dir == .forward, animated: animated)
            } else if let pvc = vc as? UIPageViewController {
                pvc.setViewControllers([c.controller(for: model.current)], direction: dir, animated: animated)
            }
        }
    }

    final class Coordinator: NSObject, UIPageViewControllerDataSource, UIPageViewControllerDelegate, UIGestureRecognizerDelegate {
        var parent: PagedReader
        var shown: PageRef?
        var shownVersion = -1
        weak var pvc: UIPageViewController?
        weak var fold: FoldPageViewController?
        /// 翻页容器的视图:仿真时每页底子按它在屏幕上的位置对齐
        weak var host: UIView?
        /// 仿真翻页:纸上各处的位置(每页布局时来取)
        var frames: CurlFrames?
        init(_ p: PagedReader) { parent = p; frames = p.frames }

        // MARK: 上滑合书、双指调字号(装在翻页控件上,滑动 / 仿真两种都有)

        private let liftPan = UIPanGestureRecognizer()
        private let pinch = UIPinchGestureRecognizer()
        /// 上滑那一指按下的时刻(按下后停顿过的是长按选字,不是上滑)
        private var touchDown: TimeInterval = 0

        func installGestures(on v: UIView) {
            liftPan.name = "desk.lift"
            liftPan.maximumNumberOfTouches = 1
            liftPan.delegate = self
            liftPan.addTarget(self, action: #selector(lifted(_:)))
            v.addGestureRecognizer(liftPan)
            pinch.name = "desk.pinch"
            pinch.delegate = self
            pinch.addTarget(self, action: #selector(pinched(_:)))
            v.addGestureRecognizer(pinch)
        }

        /// 正显示着的那一页的正文控制器(章末页是 nil)。
        private var currentText: TextPageController? {
            let vc = fold?.currentPage ?? pvc?.viewControllers?.first
            return vc as? TextPageController ?? (vc as? CurlPageController)?.inner as? TextPageController
        }

        /// 翻页的拖动正在动的,让它作罢:上滑、捏合起来了,页面不再横着跟手。滑动翻页是那个滚动视图的拖动;
        /// 仿真翻页是折页控件自己的拖动(两指先后落下时,先落的那一指可能已经起了折页,作罢后折起的角弹回)。
        private func cancelPaging() {
            if let pv = pvc?.view {
                for case let s as UIScrollView in pv.subviews { s.panGestureRecognizer.isEnabled = false; s.panGestureRecognizer.isEnabled = true }
            }
            for r in fold?.view.gestureRecognizers ?? [] where r !== liftPan && r is UIPanGestureRecognizer && (r.state == .began || r.state == .changed) {
                r.isEnabled = false; r.isEnabled = true
            }
        }

        func gestureRecognizer(_ g: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
            if g === liftPan { touchDown = touch.timestamp }
            return true
        }

        func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
            let m = parent.model
            if g === liftPan {
                // 章末页能竖着滚,不接;选着字时拖的是拖柄
                guard DeskGesture.swipeExit.isOn, m.isLaidOut, !m.isEndPage(m.current), currentText?.hasSelection != true,
                      let w = liftPan.view?.window else { return false }
                let start = liftPan.location(in: w).y - liftPan.translation(in: w).y
                return GestureRules.exitBegins(velocity: liftPan.velocity(in: w), heldFor: ProcessInfo.processInfo.systemUptime - touchDown,
                                               startY: start, height: w.bounds.height)
            }
            if g === pinch {
                return DeskGesture.pinchSize.isOn && m.isLaidOut && currentText?.hasSelection != true
            }
            return true
        }

        func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
            // 上滑与仿真翻页按方向分开(一个只认很竖的,一个只认偏横的),与正文的轻点、长按都可同时;捏合与上滑互斥
            !((g === liftPan && other === pinch) || (g === pinch && other === liftPan))
        }

        @objc private func lifted(_ g: UIPanGestureRecognizer) {
            let w = g.view?.window
            let dy = g.translation(in: w).y
            switch g.state {
            case .began: cancelPaging(); parent.onLift(.changed(dy))
            case .changed: parent.onLift(.changed(dy))
            case .ended: parent.onLift(.ended(dy, velocity: g.velocity(in: w).y))
            default: parent.onLift(.cancelled)
            }
        }

        @objc private func pinched(_ g: UIPinchGestureRecognizer) {
            switch g.state {
            case .began: cancelPaging(); parent.onPinch(.changed(g.scale))
            case .changed: parent.onPinch(.changed(g.scale))
            case .ended: parent.onPinch(.ended(g.scale, velocity: g.velocity))
            default: parent.onPinch(.cancelled)
            }
        }

        func controller(for r: PageRef) -> UIViewController {
            let m = parent.model
            let vc: UIViewController
            if m.isEndPage(r) {
                vc = EndPageController(ref: r, content: AnyView(parent.endPage(r)
                    .accessibilityScrollAction { [weak self] edge in _ = self?.turn(from: r, forward: edge == .trailing || edge == .bottom) }))
            }
            else {
                let t = TextPageController(ref: r, layout: m.layout(r.ch), pageSize: m.pageSize)
                t.onNote = { [weak self] n, seg in self?.parent.onNote(n, seg.map { StudyPack.Loc(ch: r.ch, seg: $0, k: n.k) }) }
                t.onCard = { [weak self] k in self?.parent.onCard(k) }
                t.onSeg = { [weak self] s, a in self?.parent.onSeg(r, s, a) }
                t.onHighlight = { [weak self] id in self?.parent.onHighlight(id) }
                t.onMenu = { [weak self] a in self?.parent.onMenu(r, a) }
                t.onXref = { [weak self] x in self?.parent.onXref(x) }
                t.onSpeaker = { [weak self] w in self?.parent.onSpeaker(w) }
                t.onCite = { [weak self] x in self?.parent.onCite(x) }
                t.xrefName = { [weak m] x in m?.xrefTargetName(x) }
                t.onTurn = { [weak self] f in self?.turn(from: r, forward: f) ?? false }
                t.translationAll = { [weak m] in m?.showTranslation ?? false }
                t.onPaper = { [weak self] x, w in self?.parent.onPaper(GestureRules.paperZone(x: x, width: w, edgeTurn: DeskGesture.edgeTurn.isOn)) }
                vc = t
            }
            if parent.curl, let spec = parent.backdrop?(r) {
                // 仿真翻页:页面铺一层不透明的底子(按屏幕坐标对齐阅读页背后那一层)。
                // 套一层容器:章末页是 SwiftUI 宿主,内容画在宿主视图自己的层上,底子不能插在它里面
                let bg = PageBackdropView(spec: spec)
                bg.anchor = host
                // 页脚、声明条画在纸上,随纸一起翻;每次重画再取一遍,读法条、学过的小印等跟着变
                let footer: AnyView? = parent.pageFooter == nil ? nil : AnyView(LivePagePart { [weak self] in self?.parent.pageFooter?(r) ?? AnyView(EmptyView()) })
                let banner: AnyView? = parent.pageBanner?(r) == nil ? nil : AnyView(LivePagePart { [weak self] in self?.parent.pageBanner?(r) ?? AnyView(EmptyView()) })
                let page = CurlPageController(ref: r, inner: vc, backdrop: bg, footer: footer, banner: banner)
                page.frames = { [weak self] in self?.frames }
                return page
            }
            return vc
        }

        /// 旁白翻页:落到相邻一页(updateUIViewController 见 current 变了就换页),再报页码、把焦点挪到新页上。
        func turn(from r: PageRef, forward: Bool) -> Bool {
            let m = parent.model
            guard let to = forward ? m.after(r) : m.before(r) else { return false }
            m.landed(on: to)
            let n = m.pageCount(to.ch)
            let say = m.isEndPage(to) ? "本章完" : "第 \(to.page + 1) 页，共 \(n - 1) 页"
            UIAccessibility.post(notification: .pageScrolled, argument: say)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { UIAccessibility.post(notification: .layoutChanged, argument: nil) }
            return true
        }

        private func ref(of vc: UIViewController) -> PageRef? {
            (vc as? TextPageController)?.ref ?? (vc as? EndPageController)?.ref ?? (vc as? CurlPageController)?.ref
        }

        func pageViewController(_ pvc: UIPageViewController, viewControllerBefore vc: UIViewController) -> UIViewController? {
            guard let r = ref(of: vc), let b = parent.model.before(r) else { return nil }
            return controller(for: b)
        }

        func pageViewController(_ pvc: UIPageViewController, viewControllerAfter vc: UIViewController) -> UIViewController? {
            guard let r = ref(of: vc), let a = parent.model.after(r) else { return nil }
            return controller(for: a)
        }

        func pageViewController(_ pvc: UIPageViewController, didFinishAnimating finished: Bool, previousViewControllers: [UIViewController], transitionCompleted completed: Bool) {
            guard completed, let vc = pvc.viewControllers?.first, let r = ref(of: vc) else { return }
            shown = r
            parent.model.landed(on: r)
        }
    }
}
