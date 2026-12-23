import SwiftUI

// 沉浸阅读(Zen,2026-12-17 owner 提):一屏只读一段 / 一句,字放大;这一段的译文、注、概念、典故、互见都摊在同一屏。
// 阅读页工具条「静」进来,落在当前页首那一段;退出回到阅读页最后读到的那一段。原有的分页阅读仍是默认。
//
// 翻屏用横向分页的 ScrollView:窗口 = 上一章末屏 + 本章各屏 + 本章「读完」一屏 + 下一章首屏,翻进别的章时以那一章为中心换窗口
// (各屏的 id 不变,停的位置不动)。章次跟读法(筛读)走,略去的段不进。
// 续读位置、学习时长、读过的字数、学过与否照阅读页的口径记(ReaderModel.zenLand)。

struct ZenTarget: Identifiable {
    let id = UUID()
    var ch: Int
    var seg: Int
    var offset = 0
}

private enum ZenSheet: Identifiable {
    case study(StudyRoute, StudyPack.Loc?)
    case hl(String)
    case editNote(String)
    var id: String {
        switch self {
        case .study(let r, let l): return "study:" + r.id + (l.map { ":\($0.ch):\($0.seg ?? -1)" } ?? "")
        case .hl(let i): return "hl:" + i
        case .editNote(let i): return "edit:" + i
        }
    }
}

/// 沉浸阅读的本机设置。
enum ZenPrefs {
    static let transKey = "desk.zen.trans"     // 译文展开(默认开)
    static let sizeKey = "desk.zen.size"       // 字号四档(0…3,默认 1)
    static let artKey = "desk.zen.art"         // 底子用插画(默认开)
    static let scales: [CGFloat] = [0.84, 1, 1.16, 1.32]
    static let sizeNames = ["小", "标准", "大", "特大"]
}

/// 沉浸阅读的状态:各章的屏、正停在哪一屏、点亮的注、译文开合、字号;一屏一屏的页面(各自的宿主控制器)都看它。
@MainActor @Observable
final class ZenState {
    let model: ReaderModel
    var current: ZenUnit?
    var focus: ZenNoteRef?
    var showTrans: Bool { didSet { UserDefaults.standard.set(showTrans, forKey: ZenPrefs.transKey) } }
    var sizeRaw: Int { didSet { UserDefaults.standard.set(sizeRaw, forKey: ZenPrefs.sizeKey) } }
    /// 程序翻屏(键盘、章末按钮、跳转):翻到哪一屏、往哪边;pager 见 token 变了就翻。nil 方向 = 直接换、不动画。
    var request: (unit: ZenUnit, forward: Bool?, token: Int)?
    @ObservationIgnored private var cache: [Int: [ZenUnit]] = [:]
    @ObservationIgnored private var token = 0
    // 页面上的操作交给沉浸页(开表单、划线、工具条)
    @ObservationIgnored var onAction: (ZenAction) -> Void = { _ in }
    @ObservationIgnored var onHighlight: (String) -> Void = { _ in }
    @ObservationIgnored var onBlank: () -> Void = {}
    @ObservationIgnored var onMark: ([HLPiece], Int) -> Void = { _, _ in }
    @ObservationIgnored var onAnnotate: ([HLPiece]) -> Void = { _ in }
    @ObservationIgnored var onExit: () -> Void = {}
    @ObservationIgnored var onLanded: (ZenUnit) -> Void = { _ in }

    init(model: ReaderModel) {
        self.model = model
        let d = UserDefaults.standard
        showTrans = d.object(forKey: ZenPrefs.transKey) as? Bool ?? true
        sizeRaw = min(max(d.object(forKey: ZenPrefs.sizeKey) as? Int ?? 1, 0), 3)
    }

    var book: BookInfo { model.book }
    var scale: CGFloat { ZenPrefs.scales[min(max(sizeRaw, 0), 3)] }

    /// 一章的各屏(切好缓存着;筛读改了要清,沉浸页开着时读法不会变)。
    func units(_ c: Int) -> [ZenUnit] {
        if let u = cache[c] { return u }
        let study = StudyStore.pack(book.id)
        let chap = model.chapter(c)
        let marks = study?.marks(ch: c) ?? [:]
        let starts = Set(marks.filter { !$0.value.open.isEmpty }.map(\.key))
        var per: [Int: Int] = [:]
        for p in study?.poems(ch: c) ?? [] { if let n = p.per { per[p.title] = n } }
        let u = ZenDeck.units(chapter: chap, visible: model.plan?.visible(c), verse: (book.verse ?? false) || (chap.verse ?? false),
                              layer: { marks[$0]?.layer }, sectionStarts: starts, stanzaPer: per)
        cache[c] = u
        return u
    }

    /// 后一屏:本章下一屏 → 本章「读完」→ 下一章(读法次序)头一屏。没有段可读的章跳过。
    func after(_ u: ZenUnit) -> ZenUnit? {
        if !u.isEnd {
            let us = units(u.ch)
            if let i = us.firstIndex(where: { $0.id == u.id }), us.indices.contains(i + 1) { return us[i + 1] }
            return .end(u.ch)
        }
        var c = u.ch
        while let n = model.nextChapter(after: c) {
            if let f = units(n).first { return f }
            c = n
        }
        return nil
    }

    /// 前一屏:本章上一屏;本章头一屏往前是上一章的末一屏(不经过上一章的「读完」);「读完」往前是本章末一屏。
    func before(_ u: ZenUnit) -> ZenUnit? {
        let us = units(u.ch)
        if u.isEnd { return us.last ?? prevChapterLast(u.ch) }
        if let i = us.firstIndex(where: { $0.id == u.id }), i > 0 { return us[i - 1] }
        return prevChapterLast(u.ch)
    }
    private func prevChapterLast(_ ch: Int) -> ZenUnit? {
        var c = ch
        while let p = model.prevChapter(before: c) {
            if let l = units(p).last { return l }
            c = p
        }
        return nil
    }

    func go(_ u: ZenUnit, forward: Bool?) {
        token += 1
        request = (u, forward, token)
    }

    func step(_ d: Int, animated: Bool) -> Bool {
        guard let c = current, let t = d > 0 ? after(c) : before(c) else { return false }
        go(t, forward: animated ? d > 0 : nil)
        return true
    }
}

struct ZenScreen: View {
    let model: ReaderModel
    let target: ZenTarget
    /// 跳到别的书(跨书互见、概念卡里的别书落点):先退出沉浸,交给阅读页去开那本书。
    var onForeign: (StudyPack.Loc) -> Void

    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
    @AppStorage(ZenPrefs.artKey) private var showArt = true
    @AppStorage("desk.hlColor") private var lastColor = 0

    @State private var state: ZenState
    @State private var chromeOn = true
    @State private var hideWork: DispatchWorkItem?
    @State private var sheet: ZenSheet?
    /// 跳过去之前那一屏(互见、卡片里的落点):底下挂一个「回到刚才」,自己往后翻了几屏就收掉。
    @State private var backTo: ZenUnit?
    @State private var turnsSinceJump = 0
    @FocusState private var keyFocus: Bool

    init(model: ReaderModel, target: ZenTarget, onForeign: @escaping (StudyPack.Loc) -> Void) {
        self.model = model; self.target = target; self.onForeign = onForeign
        let st = ZenState(model: model)
        let us = st.units(target.ch)
        if let i = ZenDeck.index(of: target.seg, offset: target.offset, in: us), us.indices.contains(i) { st.current = us[i] }
        else { st.current = us.first ?? .end(target.ch) }
        _state = State(initialValue: st)
    }

    private var book: BookInfo { model.book }
    private var theme: BookTheme { book.theme }
    private var ch: Int { state.current?.ch ?? target.ch }

    var body: some View {
        ZStack {
            backdrop.accessibilityHidden(true)
            ZenPager(state: state).ignoresSafeArea(.container, edges: .horizontal)
        }
        .overlay(alignment: .top) { if chromeOn || voiceOver { topBar.transition(.opacity) } }
        .overlay(alignment: .bottom) { bottomBar }
        .overlay(alignment: .bottomLeading) { if let b = backTo { backButton(b).transition(.opacity.combined(with: .move(edge: .bottom))) } }
                // 状态栏整段沉浸期间都收起:跟着工具条一隐一现的话,安全区一变整屏字会上下跳
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
        .focusable()
        .focused($keyFocus)
        .focusEffectDisabled()
        .onKeyPress(.rightArrow) { step(1); return .handled }
        .onKeyPress(.leftArrow) { step(-1); return .handled }
        .onKeyPress(.downArrow) { step(1); return .handled }
        .onKeyPress(.upArrow) { step(-1); return .handled }
        .onKeyPress(.space) { step(1); return .handled }
        .onKeyPress(.escape) { dismiss(); return .handled }
        .accessibilityAction(.escape) { dismiss() }
        .sheet(item: $sheet) { s in sheetView(s) }
        .onAppear { start() }
        .onChange(of: sheet == nil) { _, closed in if closed { keyFocus = true } }
        #if DEBUG
        .onAppear { debugSetup() }
        #endif
    }

    // MARK: 翻屏

    private func start() {
        keyFocus = true
        state.onAction = act
        state.onHighlight = { model.touch(); sheet = .hl($0) }
        state.onBlank = toggleChrome
        state.onMark = mark
        state.onAnnotate = annotate
        state.onExit = { dismiss() }
        state.onLanded = { u in
            state.focus = nil
            if backTo != nil {
                if u.id == backTo?.id { backTo = nil } else { turnsSinceJump += 1; if turnsSinceJump > 3 { withAnimation { backTo = nil } } }
            }
            if !u.isEnd, let p = u.pieces.first, let o = model.chapter(u.ch).segs[safe: p.seg]?.o {
                model.zenLand(ch: u.ch, segs: u.segs, start: o.charOffset(utf16: p.range.location), end: o.charOffset(utf16: NSMaxRange(p.range)))
            }
            model.touch()
        }
        if let u = state.current { state.onLanded(u) }
        scheduleHide(after: 2.4)
    }

    private func step(_ d: Int) {
        model.touch()
        if !state.step(d, animated: !reduceMotion) { UIImpactFeedbackGenerator(style: .rigid).impactOccurred(intensity: 0.5) }
    }

    /// 跳到本书一处(互见、卡片里的落点):直接落到那一屏。
    private func jump(_ l: StudyPack.Loc) {
        if l.isForeign(to: book.id) { onForeign(l); dismiss(); return }
        let l = l.local
        guard model.pack.chapters.indices.contains(l.ch - 1) else { return }
        let seg = l.seg ?? 0
        var off = 0
        if let k = l.k, !k.isEmpty, let o = model.chapter(l.ch).segs[safe: seg]?.o {
            let r = (o as NSString).range(of: k)
            if r.location != NSNotFound { off = r.location }
        }
        let us = state.units(l.ch)
        guard let i = ZenDeck.index(of: seg, offset: off, in: us), us.indices.contains(i) else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        if let cur = state.current, cur.id != us[i].id {
            withAnimation(.easeOut(duration: 0.2)) { backTo = cur }
            turnsSinceJump = -1          // 落地那一下不算翻
        }
        state.go(us[i], forward: nil)
    }

    private func act(_ a: ZenAction) {
        model.touch()
        switch a {
        case .study(let r):
            let here = state.current.flatMap { $0.isEnd ? nil : StudyPack.Loc(ch: $0.ch, seg: $0.firstSeg) }
            sheet = .study(r, here)
        case .jump(let l): jump(l)
        }
    }

    private func mark(_ pieces: [HLPiece], _ color: Int) {
        guard let u = state.current, !pieces.isEmpty else { return }
        lastColor = color
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        _ = model.addHighlights(pieces, inChapter: u.ch, color: color)
    }

    private func annotate(_ pieces: [HLPiece]) {
        guard let u = state.current, !pieces.isEmpty else { return }
        let made = model.addHighlights(pieces, inChapter: u.ch, color: lastColor)
        if let h = made.first { sheet = .editNote(h.id) }
    }

    // MARK: 工具条

    private func toggleChrome() {
        model.touch()
        withAnimation(.easeInOut(duration: 0.2)) { chromeOn.toggle() }
        if chromeOn { scheduleHide(after: 4) }
    }

    private func scheduleHide(after s: Double) {
        hideWork?.cancel()
        guard !voiceOver else { return }
        let w = DispatchWorkItem { withAnimation(.easeInOut(duration: 0.35)) { chromeOn = false } }
        hideWork = w
        DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: w)
    }

    private func backButton(_ b: ZenUnit) -> some View {
        let c = model.chapter(b.ch)
        let label: String = {
            if let l = c.segs[safe: b.firstSeg]?.label, !l.isEmpty, b.ch == ch { return l }
            return c.numberedLabel(unit: book.unit)
        }()
        return Button {
            model.touch()
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            state.go(b, forward: nil)
            withAnimation(.easeOut(duration: 0.2)) { backTo = nil }
        } label: {
            HStack(spacing: 6) {
                Image(systemName: "arrow.uturn.backward").font(Fonts.sys(12, weight: .bold))
                Text("回到刚才").font(Fonts.sys(13, weight: .semibold))
                Text(label).font(Fonts.song(13)).foregroundStyle(Ink.soft).lineLimit(1)
            }
            .foregroundStyle(theme.accentColor)
            .padding(.horizontal, 14).padding(.vertical, 9)
            .background(.ultraThinMaterial, in: Capsule())
            .overlay(Capsule().stroke(theme.accentColor.opacity(0.25), lineWidth: 0.5))
        }
        .buttonStyle(.plain)
        .padding(.leading, 18).padding(.bottom, 40)
        .accessibilityLabel("回到刚才：\(label)")
    }

    private var topBar: some View {
        HStack(spacing: ReaderChrome.gap) {
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(Fonts.sys(15, weight: .semibold)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                    .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Circle()).floatHit()
            }
            .accessibilityLabel("退出沉浸阅读")
            Spacer()
            Button {
                model.touch(); UIImpactFeedbackGenerator(style: .light).impactOccurred()
                withAnimation(.easeInOut(duration: 0.22)) { state.showTrans.toggle() }
                scheduleHide(after: 4)
            } label: {
                Text("译").font(Fonts.song(15, bold: true)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                    .foregroundStyle(state.showTrans ? .white : Ink.text)
                    .background(state.showTrans ? AnyShapeStyle(theme.accentColor) : AnyShapeStyle(.ultraThinMaterial), in: Circle())
                    .floatHit()
            }
            .accessibilityLabel(state.showTrans ? "收起译文" : "展开译文")
            Menu {
                Picker("字号", selection: Binding(get: { state.sizeRaw }, set: { state.sizeRaw = $0; model.touch(); scheduleHide(after: 4) })) {
                    ForEach(0..<4, id: \.self) { i in Text(ZenPrefs.sizeNames[i]).tag(i) }
                }
                .pickerStyle(.inline)
            } label: {
                Text("大小").font(Fonts.song(13, bold: true)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                    .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Circle()).floatHit()
            }
            .accessibilityLabel("沉浸阅读的字号：\(ZenPrefs.sizeNames[state.sizeRaw])")
            if ArtStore.shared.has(book, .head(ch)) {
                Button { model.touch(); withAnimation(.easeInOut(duration: 0.3)) { showArt.toggle() }; scheduleHide(after: 4) } label: {
                    Image(systemName: showArt ? "photo.fill" : "photo").font(Fonts.sys(15, weight: .semibold))
                        .frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                        .foregroundStyle(showArt ? theme.accentColor : Ink.text)
                        .background(.ultraThinMaterial, in: Circle()).floatHit()
                }
                .accessibilityLabel(showArt ? "底子换成纯纸色" : "底子铺插画")
            }
        }
        .padding(.horizontal, 14).padding(.top, 6)
    }

    /// 底部:一根细进度线(本章读到第几屏);工具条出着时另有一行章名与屏数。
    private var bottomBar: some View {
        let us = state.units(ch)
        let cur = state.current
        let i = cur.flatMap { u in u.isEnd ? us.count - 1 : us.firstIndex { $0.id == u.id } } ?? 0
        let frac = us.isEmpty ? 0 : CGFloat(i + 1) / CGFloat(us.count)
        return VStack(spacing: 8) {
            if chromeOn || voiceOver {
                HStack {
                    Text(model.caption(ch)).font(Fonts.sys(12, weight: .medium)).foregroundStyle(Ink.faint).lineLimit(1)
                    if model.learnedFlash == ch { LearnedStamp(color: theme.accentColor).transition(.scale.combined(with: .opacity)) }
                    Spacer()
                    if cur?.isEnd != true { Text("\(i + 1) / \(us.count)").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint) }
                }
                .transition(.opacity)
                .accessibilityElement(children: .combine)
            }
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(Ink.line)
                    Capsule().fill(theme.accentColor.opacity(0.7)).frame(width: max(3, g.size.width * frac))
                }
            }
            .frame(height: 2)
            .accessibilityHidden(true)
            .animation(.easeOut(duration: 0.25), value: frac)
        }
        .padding(.horizontal, 22).padding(.bottom, 10)
        .allowsHitTesting(false)
    }

    // MARK: 底子

    private var backdrop: some View {
        let art = showArt ? ArtStore.shared.image(book, .head(ch)) : nil
        return ZStack {
            theme.paperColor
            LinearGradient(colors: [theme.accentColor.opacity(0.10), .clear], startPoint: .top, endPoint: .center)
            if let img = art {
                GeometryReader { geo in
                    Image(uiImage: img).resizable().scaledToFill()
                        .frame(width: geo.size.width, height: min(geo.size.height * 0.5, geo.size.width * 0.75), alignment: .bottom)
                        .clipped()
                        .opacity(scheme == .dark ? 0.14 : 0.2)
                        .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black.opacity(0.7), location: 0.6), .init(color: .black, location: 1)],
                                             startPoint: .top, endPoint: .bottom))
                        .frame(maxHeight: .infinity, alignment: .bottom)
                }
                .id(ch)
                .transition(.opacity)
            }
        }
        .ignoresSafeArea()
        .animation(.easeInOut(duration: 0.4), value: ch)
    }

    // MARK: 表单

    @ViewBuilder private func sheetView(_ s: ZenSheet) -> some View {
        switch s {
        case .study(let r, let here):
            StudyBrowser(book: book, pack: model.pack, start: r, accent: theme.accentColor, startDetent: .medium, here: here) { loc, _ in
                sheet = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { jump(loc) }
            }
        case .hl(let id):
            HighlightPanel(id: id) { sheet = .editNote(id) }
        case .editNote(let id):
            NoteEditor(id: id).presentationDetents([.medium, .large])
        }
    }

    #if DEBUG
    /// 调试:DESK_ZEN_NOTE=1 点亮这一屏第一条注;DESK_ZEN_CHROME=0 / 1 收起 / 常开工具条;DESK_ZEN_STEP=n 往后翻 n 屏(负数往前)。
    private func debugSetup() {
        let env = ProcessInfo.processInfo.environment
        let n = env["DESK_ZEN_STEP"].flatMap(Int.init) ?? 0
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
            for k in 0..<abs(n) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.6 * Double(k)) { step(n > 0 ? 1 : -1) } }
            if env["DESK_ZEN_CHROME"] == "0" { hideWork?.cancel(); chromeOn = false }
            if env["DESK_ZEN_CHROME"] == "1" { hideWork?.cancel(); chromeOn = true }
        }
        if env["DESK_ZEN_NOTE"] == "1" {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.4 + 0.6 * Double(abs(n))) {
                guard let u = state.current, !u.isEnd else { return }
                let c = model.chapter(u.ch)
                state.focus = ZenText(unit: u, chapter: c, verse: (book.verse ?? false) || (c.verse ?? false)).notes.first?.ref
            }
        }
    }
    #endif
}

// MARK: - 翻屏容器

/// 左右翻屏:系统的 UIPageViewController(.scroll),一屏一个宿主控制器,前后屏由 ZenState 现给(跨章也是)。
struct ZenPager: UIViewControllerRepresentable {
    let state: ZenState

    func makeCoordinator() -> Coordinator { Coordinator(state) }

    func makeUIViewController(context: Context) -> UIPageViewController {
        let pvc = UIPageViewController(transitionStyle: .scroll, navigationOrientation: .horizontal, options: [.interPageSpacing: 0])
        pvc.dataSource = context.coordinator
        pvc.delegate = context.coordinator
        pvc.view.backgroundColor = .clear
        if let u = state.current { pvc.setViewControllers([context.coordinator.page(u)], direction: .forward, animated: false) }
        context.coordinator.pvc = pvc
        context.coordinator.observe()
        return pvc
    }

    func updateUIViewController(_ pvc: UIPageViewController, context: Context) {}

    final class Coordinator: NSObject, UIPageViewControllerDataSource, UIPageViewControllerDelegate {
        let state: ZenState
        weak var pvc: UIPageViewController?
        private var handled = 0
        init(_ s: ZenState) { state = s }

        func page(_ u: ZenUnit) -> ZenPageHost {
            let h = ZenPageHost(rootView: ZenPageRoot(unit: u, state: state))
            h.unit = u
            h.view.backgroundColor = .clear
            h.sizingOptions = []
            return h
        }

        /// 程序翻屏:看 state.request 的 token 变了没有(观察跟踪,变了再挂一次)。
        func observe() {
            withObservationTracking { _ = state.request?.token } onChange: { [weak self] in
                DispatchQueue.main.async { self?.apply(); self?.observe() }
            }
        }
        private func apply() {
            guard let r = state.request, r.token != handled, let pvc else { return }
            handled = r.token
            let animated = r.forward != nil
            pvc.setViewControllers([page(r.unit)], direction: r.forward == false ? .reverse : .forward, animated: animated) { [weak self] _ in
                self?.landed(r.unit)
            }
            if !animated { landed(r.unit) }
        }
        private func landed(_ u: ZenUnit) {
            guard state.current?.id != u.id else { return }
            state.current = u
            state.onLanded(u)
        }

        func pageViewController(_ p: UIPageViewController, viewControllerBefore vc: UIViewController) -> UIViewController? {
            guard let u = (vc as? ZenPageHost)?.unit, let b = state.before(u) else { return nil }
            return page(b)
        }
        func pageViewController(_ p: UIPageViewController, viewControllerAfter vc: UIViewController) -> UIViewController? {
            guard let u = (vc as? ZenPageHost)?.unit, let a = state.after(u) else { return nil }
            return page(a)
        }
        func pageViewController(_ p: UIPageViewController, didFinishAnimating finished: Bool, previousViewControllers: [UIViewController], transitionCompleted completed: Bool) {
            guard completed, let u = (p.viewControllers?.first as? ZenPageHost)?.unit else { return }
            landed(u)
        }
    }
}

final class ZenPageHost: UIHostingController<ZenPageRoot> {
    var unit: ZenUnit?
}

/// 一屏的根:章末「读完」或一屏正文。
struct ZenPageRoot: View {
    let unit: ZenUnit
    let state: ZenState
    var body: some View {
        if unit.isEnd { ZenEndPage(ch: unit.ch, state: state) }
        else { ZenPageView(unit: unit, state: state) }
    }
}

/// 章末一屏:本章读完(学过盖印)· 下一章 · 回到阅读页。
struct ZenEndPage: View {
    let ch: Int
    let state: ZenState
    var body: some View {
        let model = state.model
        let book = model.book
        let theme = book.theme
        let next = state.after(.end(ch))
        let src = model.chapter(ch).src
        let learned = Stats.shared.sec(src) >= Stats.shared.learnedSec(src)
        return VStack(spacing: 22) {
            Spacer()
            Text(model.chapter(ch).numberedLabel(unit: book.unit)).font(Fonts.sys(14, weight: .medium)).foregroundStyle(Ink.faint)
            Text(next == nil ? "全书读完" : "本\(book.unit)读完").font(Fonts.song(40, bold: true)).foregroundStyle(Ink.text)
            if learned { LearnedStamp(color: theme.accentColor).scaleEffect(1.6).padding(.vertical, 6) }
            if let n = next {
                Button { model.touch(); state.go(n, forward: true) } label: {
                    HStack(spacing: 8) {
                        Text("下一\(book.unit)").font(Fonts.sys(13, weight: .semibold)).foregroundStyle(theme.accentColor)
                        Text(model.chapter(n.ch).numberedLabel(unit: book.unit)).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text).lineLimit(1)
                        Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(theme.accentColor)
                    }
                    .padding(.horizontal, 18).padding(.vertical, 12)
                    .background(theme.accentColor.opacity(0.1), in: Capsule())
                }
                .buttonStyle(.plain)
            }
            Button { state.onExit() } label: {
                Text("回到阅读页").font(Fonts.sys(15, weight: .semibold)).foregroundStyle(Ink.soft)
                    .padding(.horizontal, 16).frame(minHeight: 44)
            }
            .buttonStyle(.plain)
            Spacer()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
        .onTapGesture { state.onBlank() }
    }
}

// MARK: - 一屏

/// 一屏:眉题 + 原文(大字)+ 解说。iPad 横屏左右摆(原文左、解说右),竖屏与手机上下摆。
struct ZenPageView: View {
    let unit: ZenUnit
    let state: ZenState
    @AppStorage(ReadingFont.key) private var fontRaw = ReadingFont.song.rawValue

    private var model: ReaderModel { state.model }
    private var face: ReadingFont { ReadingFont.resolve(fontRaw) }
    private var scale: CGFloat { state.scale }
    /// 点亮的注只在正停着的这一屏上算(邻屏预载着时不跟着亮)
    private var focus: ZenNoteRef? { state.current?.id == unit.id ? state.focus : nil }
    private var focusBinding: Binding<ZenNoteRef?> { Binding(get: { focus }, set: { state.focus = $0 }) }
    private var transBinding: Binding<Bool> { Binding(get: { state.showTrans }, set: { state.showTrans = $0 }) }

    private var book: BookInfo { model.book }
    private var theme: BookTheme { book.theme }
    private var chapter: Chapter { model.chapter(unit.ch) }
    private var study: StudyPack? { StudyStore.pack(book.id) }
    private var verse: Bool { (book.verse ?? false) || (chapter.verse ?? false) }

    var body: some View {
        let text = ZenText(unit: unit, chapter: chapter, verse: verse)
        let gloss = makeGloss(text)
        _ = HighlightStore.shared.version      // 划线变了重画
        let hs = HighlightStore.shared.inChapter(book: book.id, no: unit.ch)
        return GeometryReader { g in
            let wide = g.size.width > g.size.height && g.size.width >= 900
            let phone = g.size.width < 600
            if wide {
                HStack(spacing: 0) {
                    original(text, gloss: gloss, hs: hs, width: g.size.width * 0.56, height: g.size.height, phone: false, wide: true)
                        .frame(width: g.size.width * 0.56)
                    Rectangle().fill(Ink.line).frame(width: 0.5).padding(.vertical, 90)
                    panel(gloss, base: 40 * scale)
                        .padding(.leading, 40).padding(.trailing, 48).padding(.top, 70).padding(.bottom, 54)
                }
            } else {
                let origH = g.size.height * (gloss.isEmpty ? 0.86 : phone ? 0.46 : 0.5)
                VStack(spacing: 0) {
                    original(text, gloss: gloss, hs: hs, width: g.size.width, height: origH, phone: phone, wide: false)
                        .frame(height: origH)
                    if !gloss.isEmpty {
                        Rectangle().fill(Ink.line).frame(height: 0.5).padding(.horizontal, phone ? 26 : 64)
                        panel(gloss, base: (phone ? 28 : 40) * scale)
                            .padding(.horizontal, phone ? 22 : 64).padding(.top, 14).padding(.bottom, 54)
                            .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.04), .init(color: .black, location: 0.94), .init(color: .clear, location: 1)],
                                                 startPoint: .top, endPoint: .bottom))
                    }
                }
            }
        }
    }

    // MARK: 原文

    private func original(_ text: ZenText, gloss: ZenGloss, hs: [Highlight], width: CGFloat, height: CGFloat, phone: Bool, wide: Bool) -> some View {
        let hPad: CGFloat = phone ? 26 : wide ? 72 : 64
        let top: CGFloat = phone ? 64 : 76, bottom: CGFloat = phone ? 18 : 40
        let kickH: CGFloat = 44
        let box = CGSize(width: min(width - hPad * 2, phone ? 520 : 760), height: height - top - bottom - kickH)
        let range: ClosedRange<CGFloat> = phone ? (20 * scale)...(36 * scale) : (28 * scale)...(60 * scale)
        let fit = ZenFit.size(text.string, face: face, in: box, range: range, verse: verse)
        let concepts = Set(gloss.notes.filter { $0.concept != nil }.map(\.ref))
        return VStack(alignment: .leading, spacing: 14) {
            Spacer(minLength: top - 14)
            kicker.frame(height: kickH - 14, alignment: .bottomLeading)
            ZenTextView(text: text, chapter: chapter, face: face, size: fit.size, verse: verse, scrolls: !fit.fits, accent: theme.accentUI,
                        concepts: concepts, focus: focus, highlights: hs,
                        onNote: { r in withAnimation(.easeOut(duration: 0.18)) { state.focus = focus == r ? nil : r } },
                        onHighlight: { state.onHighlight($0) }, onBlank: { state.onBlank() },
                        onMark: { state.onMark($0, $1) }, onAnnotate: { state.onAnnotate($0) }, onTouch: { model.touch() })
                .frame(width: box.width, height: fit.fits ? nil : box.height)
            Spacer(minLength: bottom)
        }
        .frame(width: box.width)
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
        .onTapGesture { state.onBlank() }
    }

    /// 眉题:伪书标记 · 诗题 / 爻 / 段名 · 切开的第几屏。
    private var kicker: some View {
        HStack(spacing: 10) {
            if study?.isForgery == true {
                Text(ForgeryText.badge).font(Fonts.sys(12.5, weight: .semibold)).foregroundStyle(Color.inkWarn)
            }
            if let g = chapter.gua {
                Image(uiImage: Hexagram.image(binary: g.binary, side: 22, color: theme.accentUI)).accessibilityLabel(g.fullName)
            }
            ForEach(Array(kickerParts.enumerated()), id: \.offset) { i, s in
                if i > 0 { Text("·").foregroundStyle(Ink.faint) }
                Text(s).font(Fonts.song(15, bold: i == kickerParts.count - 1)).foregroundStyle(i == kickerParts.count - 1 ? theme.accentColor : Ink.soft).lineLimit(1)
            }
            if unit.parts > 1 {
                Text("\(unit.part + 1) / \(unit.parts)").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint)
                    .padding(.horizontal, 7).padding(.vertical, 2).overlay(Capsule().stroke(Ink.line))
                    .accessibilityLabel("这一段的第\(unit.part + 1)屏，共\(unit.parts)屏")
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var kickerParts: [String] {
        var out: [String] = []
        let c = chapter
        out.append(c.gua?.fullName ?? c.numberedLabel(unit: book.unit))
        if let t = unit.title, let s = c.segs[safe: t]?.o {
            out.append(s.trimmingCharacters(in: CharacterSet(charactersIn: "《》 ")))
        }
        let s = c.segs[unit.firstSeg]
        let m = study?.mark(ch: unit.ch, seg: unit.firstSeg)
        if let l = s.label, !l.isEmpty {
            out.append(l == "象" && s.line != nil ? "小象" : l)
        } else if let l = m?.label, !l.isEmpty {
            out.append(l)
        } else if let layer = m?.layer, let name = study?.layers[layer]?.name, !name.isEmpty {
            out.append(name)
        }
        return out
    }

    // MARK: 解说

    private func panel(_ gloss: ZenGloss, base: CGFloat) -> some View {
        ZenPanel(gloss: gloss, accent: theme.accentColor, book: book.id, ch: unit.ch, base: base, showTrans: transBinding, focus: focusBinding,
                 onAction: { state.onAction($0) }, onTouch: { model.touch() })
    }

    private func makeGloss(_ text: ZenText) -> ZenGloss {
        var g = ZenGloss()
        let c = chapter
        let ch = unit.ch
        // 段旨
        for s in unit.segs { if let x = study?.mark(ch: ch, seg: s)?.gist, !x.isEmpty, !g.gists.contains(x) { g.gists.append(x) } }
        // 译文
        // 各截译文:原文接着排的(上一截没在句末收住),译文也接着排;诗、句末收住的另起一行
        var tj = ""
        for (i, p) in unit.pieces.enumerated() {
            guard let t = unit.trans[safe: i] ?? nil, !t.isEmpty else { continue }
            if !tj.isEmpty {
                let prevO = i > 0 ? (c.segs[safe: unit.pieces[i - 1].seg].map { ($0.o as NSString).substring(with: unit.pieces[i - 1].range) } ?? "") : ""
                tj += (verse || ZenDeck.endsSentence(prevO)) ? "\n" : ""
            }
            tj += t.trimmingCharacters(in: .whitespacesAndNewlines)
            _ = p
        }
        if !tj.isEmpty { g.trans = tj; g.transWhole = unit.transWhole }
        // 原文旁的图:一段切成几屏时,跟着它说的那几个字走;字不在哪一屏里(机算的图)就放在这一段的最后一屏
        if model.showTu {
            let all = TuLines.chapter(study, c)
            for s in Set(unit.segs).sorted() {
                for t in all[s] ?? [] where unit.parts <= 1 || ZenDeck.holds(t.k, unit: unit, seg: s, in: c) {
                    var t = t; t.cite = false
                    g.tus.append(t)
                }
            }
        }
        // 注 · 概念 · 典故
        let base = BaseStore.shared.pack(for: book.id)
        for n in text.notes {
            guard let note = c.segs[safe: n.ref.seg]?.n?[safe: n.ref.idx] else { continue }
            let cid = base?.concept(named: note.k)
            let concept = cid.flatMap { id in base?.concepts[id].map { (id: id, name: $0.name) } }
            let als = (base?.hasAllusions == true ? base?.allusions(book: book.id, ch: ch, seg: n.ref.seg, k: note.k) : nil) ?? []
            g.notes.append(.init(ref: n.ref, note: note, concept: concept, allusions: als.compactMap { id in base?.allusions[id].map { (id: id, name: $0.name) } }))
        }
        // 互见、破绽:落点在这一屏里的(带 k 的看 k 落在不在这一屏的字里;不带 k 的算在这一段的头一屏)
        if let st = study {
            func inUnit(_ l: StudyPack.Loc, reverse: Bool) -> Bool {
                guard let seg = l.seg, let sp = text.spans.first(where: { $0.seg == seg }), let o = c.segs[safe: seg]?.o else { return false }
                guard let k = l.k, !k.isEmpty else { return unit.part == 0 }
                guard let r = ChapterLayout.xrefRange(o, k: k, reverse: reverse) else { return unit.part == 0 }
                return r.location >= sp.range.location && r.location < NSMaxRange(sp.range)
            }
            var toks: [String] = []
            for (i, x) in st.xrefs.enumerated() {
                if x.from.covers(ch: ch, seg: x.from.seg ?? -1), inUnit(x.from, reverse: false) { toks.append("f\(i)") }
                if x.to.covers(ch: ch, seg: x.to.seg ?? -1), inUnit(x.to, reverse: true) { toks.append("t\(i)") }
            }
            for (i, b) in st.backrefs.enumerated() where b.at.covers(ch: ch, seg: b.at.seg ?? -1) && inUnit(b.at, reverse: true) { toks.append("b\(i)") }
            for t in toks {
                guard let ref = XrefRef(t), let peer = ref.peer(st) else { continue }
                let name = model.xrefTargetName(t) ?? "第 \(peer.other.ch) \(book.unit)"
                // 这一头挂在哪几个字上
                let mine: StudyPack.Loc? = {
                    guard let i = Int(t.dropFirst()) else { return nil }
                    switch t.first {
                    case "f": return st.xrefs[safe: i]?.from
                    case "t": return st.xrefs[safe: i]?.to
                    case "b": return st.backrefs[safe: i]?.at
                    default: return nil
                    }
                }()
                let l = ZenGloss.Link(id: t, kind: XrefRef.kindLabel(peer.kind, reverse: peer.reverse), name: name,
                                      loc: peer.other.normalized(book.id), here: mine?.k, there: peer.other.k)
                // 一模一样的两条(同字同处)只留一条
                if g.links.contains(where: { $0.kind == l.kind && $0.name == l.name && $0.here == l.here && $0.there == l.there }) { continue }
                g.links.append(l)
            }
            if st.isForgery {
                for s in unit.segs {
                    for fi in st.flaws(ch: ch, seg: s) where inUnit(st.flaws[fi].at, reverse: true) && !g.flaws.contains(where: { $0.id == fi }) {
                        g.flaws.append(.init(id: fi, kind: st.flaws[fi].kindName, note: st.flaws[fi].note))
                    }
                }
            }
        }
        // 声明(中医「不构成医疗建议」等):阅读页每页都挂着,这里也每屏都挂
        if let d = book.disclaimers, !d.isEmpty, study?.isForgery != true { g.disclaimers = d }
        return g
    }
}
