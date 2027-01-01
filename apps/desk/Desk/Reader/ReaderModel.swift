import UIKit
import Observation

/// 阅读器里的一页:第几章(书内序号)、章内第几页。每章最后多一页「章末页」。
struct PageRef: Hashable {
    var ch: Int
    var page: Int
}

/// 章内一处字:第几章、第几段、哪一层、第几到第几个字(字符数)。跳转、闪动用。
struct Spot: Hashable {
    var ch: Int
    var seg: Int
    var layer: String
    var start: Int
    var end: Int
}

@MainActor
@Observable
final class ReaderModel {
    let book: BookInfo
    let pack: BookPack
    var current: PageRef
    var showTranslation = false
    /// 格律(规格 §8.8 W1):韵文段下排平仄与韵脚。全书通用一个开关,记在本机(同「显示插画」),默认关。
    private(set) var showProsody = UserDefaults.standard.bool(forKey: ReaderModel.prosodyKey)
    /// 只显概念词(设置里的开关,本机;观数第 3 批点线分层)。
    private(set) var showTu = UserDefaults.standard.object(forKey: TuLines.key) as? Bool ?? true
    private(set) var conceptOnly = UserDefaults.standard.bool(forKey: NoteLines.conceptOnlyKey)
    static let prosodyKey = "desk.prosody"
    var fontSize: CGFloat = 22
    private(set) var face: ReadingFont = .song
    @ObservationIgnored private var revealed: [Int: Set<Int>] = [:]   // 章 → 点开了译文的段
    var layoutVersion = 0
    /// 正在分片排版(超大章展开全部译文)时的进度 0…1;nil = 没在排。排的时候页面上出「正在排版 N%」,
    /// 可以取消、也可以直接返回书桌(走查 P-1 的尾巴)。
    private(set) var building: Double?
    @ObservationIgnored private var buildTask: Task<Void, Never>?
    /// 取消这一次排版时怎么退回去(展开全部译文 → 收回去);没有就只能等或返回。
    @ObservationIgnored private var revertBuild: (() -> Void)?
    /// 进度条出不出来:转成分片排之后再等这么久才出,免得一两秒的章闪一下进度条(见 buildShowAfter)。
    private(set) var buildVisible = false
    /// 分片排版的三个数:
    /// firstSlice —— 第一片在主线程上同步排。排得完的(绝大多数章)界面与此前一模一样,连一帧都不差;
    /// slice / sliceGap —— 排不完的转成分片:每片排 30 毫秒、让出 6 毫秒,界面画得出进度、点得动取消;
    /// buildShowAfter —— 转成分片之后再等 0.25 秒才出进度条。
    static let firstSlice: TimeInterval = 0.7
    static let slice: TimeInterval = 0.03
    static let sliceGap: UInt64 = 6_000_000
    static let buildShowAfter: TimeInterval = 0.25
    private(set) var pageSize: CGSize = .zero       // 整页正文区(双栏时含中缝)
    private(set) var columns = 1                      // iPad 横屏 2 栏,其余 1 栏
    @ObservationIgnored private var layouts: [Int: ChapterLayout] = [:]
    /// 走查 P-6:读到一章最后两页时,在主线程空闲时分片预排下一章(与超大章同一套分片:每片 30 毫秒、让出 6 毫秒),
    /// 翻进下一章时不再现排(此前三命通会第 9→10 章手势一起就卡 1.4–1.8 秒)。没排完就翻过去了,剩下的当场排完接着用。
    @ObservationIgnored private var prefetch: (ch: Int, layout: ChapterLayout?, task: Task<Void, Never>)?
    /// 下一章预排好了(仿真翻页借此把下一页先备好,见 FoldPageViewController.prepareSoon)。
    @ObservationIgnored var onPrefetched: (() -> Void)?
    @ObservationIgnored private var anchorSeg = 0 { didSet { anchorOff = 0 } }
    /// 翻到的那一页页首是这一段原文的第几个字(utf16)。开关「译」和图、换字号、转屏重排后回到这个字所在的页;
    /// 一段占十几页的书(三命通会、五行大义)只按段回位会被甩回段首。跳转(改 anchorSeg)自动归零,照旧落在段首。
    @ObservationIgnored private var anchorOff = 0
    /// 「回到原处」:从查本书跳走前的位置(章、页、页首段、当时那一章的排版对象)。翻几页后自己消失。
    private(set) var returnPoint: PageRef?
    @ObservationIgnored private var returnSeg = 0
    @ObservationIgnored private weak var returnLayout: ChapterLayout?
    @ObservationIgnored private var turnsSinceJump = 0
    /// 顺着读:从汇读表单(或第二目录)跳进来时,沿这一组落点走;页脚出「上一处 / 下一处」。翻走几页后自己消失。
    var trail: Trail?
    @ObservationIgnored private var trailTurns = 0
    struct Trail: Equatable {
        var name: String                 // 组名(问仁、技进乎道、寓言目录)
        var locs: [StudyPack.Loc]        // 按章段排好的落点
        var index: Int
    }
    /// 筛读(规格 §2 H):正生效的读法(路径键与它落到书上的样子)。按书记到本机,下次打开还在;不进云同步。
    private(set) var pathKey: String?
    @ObservationIgnored private(set) var plan: PathPlan?
    /// 筛读时点开的略去段:只在这一章(换章复原),记在内存里。
    @ObservationIgnored private var unfoldCh: Int?
    @ObservationIgnored private var unfoldSegs: Set<Int> = []
    static func pathDefaultsKey(_ book: String) -> String { "desk.readPath.\(book)" }
    /// 打开时要先跳到的地方(从别的书的查本书结果、跨书互指点进来)。第一次排好版后执行。
    @ObservationIgnored var initialSpot: Spot?
    /// 从别的书跨书互指「去那里」进来的:页脚出「回到《…》」。翻页、跳章都不清它(规格 §5.1 K:跨书回来的路不能丢)。
    var crossOrigin: CrossOrigin?
    /// 学习时长时钟(见 ReadClock);字数:一页显示满 3 秒才计。
    @ObservationIgnored let clock = ReadClock()
    @ObservationIgnored private var dwell: DispatchWorkItem?
    @ObservationIgnored private(set) var active = false
    /// 刚学过(累计满这一章的读完时长)的那一章:页脚落一个小印,2 秒后淡去。
    var learnedFlash: Int?
    /// 这一章打开时还没学过:计时满那个时长时要给反馈。已学过的章不再给。
    @ObservationIgnored private var armed: Src?
    @ObservationIgnored private var armedFrom: Src?

    init(book: BookInfo, pack: BookPack, start: ReadPos?, reveal: Set<Int> = []) {
        self.book = book
        self.pack = pack
        let ch = min(max(start?.ch ?? 1, 1), pack.chapters.count)
        if !reveal.isEmpty { revealed[ch] = reveal }
        current = PageRef(ch: ch, page: 0)
        anchorSeg = start?.seg ?? 0
        clock.tickHandler = { [weak self] in self?.checkLearned() }
        if let k = UserDefaults.standard.string(forKey: Self.pathDefaultsKey(book.id)), let p = makePlan(k) {
            pathKey = k; plan = p
            // 段级路径下,停在一段都不在路径上的章没意思:挪到路径上的下一章
            if !p.isChapterLevel, !p.onPath(current.ch), let c = pathChapter(from: current.ch) { current = PageRef(ch: c, page: 0); anchorSeg = 0 }
        }
    }

    // MARK: 筛读

    private func makePlan(_ key: String) -> PathPlan? {
        guard let study = StudyStore.pack(book.id), let p = study.readPath(key) else { return nil }
        let chs = pack.chapters
        let plan = study.plan(p, chapters: chs.count) { ch in chs.indices.contains(ch - 1) ? chs[ch - 1].segs.count : 0 }
        return plan.chapters.isEmpty ? nil : plan
    }

    /// 落到路径上:ch 在路径上就是它;否则路径次序上第一处章号不小于 ch 的,没有就回到路径起点。
    private func pathChapter(from ch: Int) -> Int? {
        guard let p = plan else { return ch }
        return p.landing(from: ch)
    }

    /// 回到读法的起点(手排次序的路径:帛书的次序从德经第三十八章起)。
    func goToPathStart() {
        guard let first = plan?.order.first else { return }
        jump(toChapter: first)
    }

    /// 选一条读法(nil = 通读全书)。停在同一段;这一章不在路径上的,挪到路径上的下一章。
    func setPath(_ key: String?) {
        let p = key.flatMap(makePlan)
        pathKey = p == nil ? nil : key
        plan = p
        if let k = pathKey { UserDefaults.standard.set(k, forKey: Self.pathDefaultsKey(book.id)) }
        else { UserDefaults.standard.removeObject(forKey: Self.pathDefaultsKey(book.id)) }
        unfoldCh = nil; unfoldSegs = []
        if let p, !p.onPath(current.ch), let c = pathChapter(from: current.ch) {
            current = PageRef(ch: c, page: 0); anchorSeg = 0; returnPoint = nil
        }
        guard pageSize != .zero else { return }
        rebuild()
    }

    /// 读法里下一章 / 上一章(没有读法就是相邻一章)。读法按路径的次序走(帛书的次序:第八十一章之后是第一章)。
    func nextChapter(after ch: Int) -> Int? {
        if let p = plan { return p.next(after: ch) }
        return ch < pack.chapters.count ? ch + 1 : nil
    }
    func prevChapter(before ch: Int) -> Int? {
        if let p = plan { return p.prev(before: ch) }
        return ch > 1 ? ch - 1 : nil
    }

    /// 点开一处略掉的段:只展开这一处,落到它的第一段。
    func unfold(ch: Int, from: Int, to: Int) {
        guard isLaidOut, from <= to else { return }
        cancelPrefetch()
        if unfoldCh != ch { if let u = unfoldCh { layouts[u] = nil }; unfoldSegs = [] }
        unfoldCh = ch
        unfoldSegs.formUnion(from...to)
        layouts[ch] = nil
        anchorSeg = from
        current = PageRef(ch: ch, page: layout(ch).page(forSeg: from))
        layoutVersion += 1
        remember()
    }

    var style: ReaderStyle {
        var s = ReaderStyle()
        s.showTranslation = showTranslation
        s.prosody = showProsody
        s.conceptOnly = conceptOnly
        s.tu = showTu
        s.accent2 = UIColor(book.theme.accent2Color)
        s.fontSize = fontSize
        s.face = face
        s.bookID = book.id
        s.template = book.template
        s.verse = book.verse ?? false
        s.accent = book.theme.accentUI
        return s
    }

    func chapter(_ no: Int) -> Chapter { pack.chapters[no - 1] }

    /// 页角水印:卦用卦名,十翼的篇章不放,其余用章号。
    func watermark(_ no: Int) -> String {
        let c = chapter(no)
        if let g = c.gua { return g.name }
        return c.kind == "text" ? "" : Numerals.chinese(no)
    }

    /// 页脚那一行:「道德经 · 第八章」「周易 · 乾为天」「周易 · 系辞上 · 第一章」
    func caption(_ no: Int) -> String {
        let c = chapter(no)
        // 伪书(读法包 kind == forgery):书名前带「⚠」,翻到哪一页都记得自己在读一件标本(规格 §5.1 M)
        let t = (StudyStore.pack(book.id)?.isForgery == true ? "⚠ " : "") + book.title
        if c.gua != nil || c.kind == "text" { return "\(t) · \(c.title)" }
        return "\(t) · 第 \(Numerals.chinese(no)) \(book.unit)"
    }

    func layout(_ ch: Int) -> ChapterLayout {
        if let l = layouts[ch] { return l }
        // 正在预排这一章:不重新起头,把剩下的当场排完
        if let p = prefetch, p.ch == ch, let l = p.layout {
            p.task.cancel(); prefetch = nil
            _ = l.paginateSlice(until: nil)
            l.applyHighlights(HighlightStore.shared.inChapter(book: book.id, no: ch))      // 预排期间划线若有改动
            keep(ch, l)
            return l
        }
        let l = makeLayout(ch)
        keep(ch, l)
        return l
    }

    private func keep(_ ch: Int, _ l: ChapterLayout) {
        layouts[ch] = l
        if layouts.count > 6 { for k in layouts.keys where abs(k - current.ch) > 2 { layouts[k] = nil } }
    }

    /// 这一章已经排好(在缓存里)。翻页容器先备下一页前问一句:没排好的不去碰(碰了就在主线程上整章排)。
    func hasLayout(_ ch: Int) -> Bool { layouts[ch] != nil }

    private func cancelPrefetch() { prefetch?.task.cancel(); prefetch = nil }

    /// 停在本章最后两页(含章末页)时预排下一章。
    private func schedulePrefetch() {
        #if DEBUG
        if ProcessInfo.processInfo.environment["DESK_NOPREFETCH"] == "1" { return }      // 量「改之前」
        #endif
        guard isLaidOut, prefetch == nil, let l = layouts[current.ch], current.page >= l.pageCount - 2,
              let next = nextChapter(after: current.ch), layouts[next] == nil else { return }
        let task = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 200_000_000)        // 等翻页落定、手停下来
            guard let self, !Task.isCancelled, self.prefetch?.ch == next else { return }
            #if DEBUG
            let t0 = Date()
            #endif
            let nl = self.makeLayout(next, lazyPaginate: true)
            self.prefetch?.layout = nl
            while !nl.paginateSlice(until: Date().addingTimeInterval(Self.slice)) {
                try? await Task.sleep(nanoseconds: Self.sliceGap)
                guard !Task.isCancelled, self.prefetch?.layout === nl else { return }
            }
            guard !Task.isCancelled, self.prefetch?.layout === nl else { return }
            self.prefetch = nil
            nl.applyHighlights(HighlightStore.shared.inChapter(book: self.book.id, no: next))
            self.keep(next, nl)
            #if DEBUG
            if FoldPageViewController.perf { NSLog("DESKPERF 预排第 %d 章 %.0f ms(分片)", next, Date().timeIntervalSince(t0) * 1000) }
            #endif
            self.onPrefetched?()
        }
        prefetch = (next, nil, task)
    }

    /// 建一章的排版对象(不进缓存)。lazyPaginate:只排文字流、分页交给外面分片推进(见 rebuild)。
    /// reveal:试排用(轻点看译文先试排展开后的样子),不给就按现在点开了的段。
    private func makeLayout(_ ch: Int, lazyPaginate: Bool = false, reveal: Set<Int>? = nil) -> ChapterLayout {
        let st = layoutStyle(ch, reveal: reveal)
        return ChapterLayout(chapter: chapter(ch), unit: book.unit, pageSize: pageSize, columns: columns, style: st,
                             highlights: HighlightStore.shared.inChapter(book: book.id, no: ch), lazyPaginate: lazyPaginate)
    }

    private func layoutStyle(_ ch: Int, reveal: Set<Int>? = nil) -> ReaderStyle {
        var st = style
        st.revealed = reveal ?? revealed[ch] ?? []
        st.visible = plan?.visible(ch).map { unfoldCh == ch ? $0.union(unfoldSegs) : $0 }
        return st
    }

    /// 「译」来回切:切走前那一版排好的版面留一份,再切回来时(同一章、字号字体、页面大小、栏数、点开的段、读法筛读……排版用到的都没变)
    /// 直接换上,不再重排——超大章展开全部译文要排一两秒,来回对照时每切一次都等(走查 P-1 的尾巴)。
    /// 读法包 / 组包换了(reloadStudy)作废;划线在换上时重画。只留一份。
    struct FlipKey: Equatable { let ch: Int; let style: ReaderStyle; let size: CGSize; let columns: Int }
    @ObservationIgnored private var flipBack: (key: FlipKey, layout: ChapterLayout)?
    private func flipKey(_ ch: Int) -> FlipKey {
        var st = layoutStyle(ch)
        st.accent = .clear; st.accent2 = nil; st.text = .clear; st.soft = .clear; st.faint = .clear      // 同一本书的颜色不变(每次取都是新的 UIColor 对象,比不出相等)
        return FlipKey(ch: ch, style: st, size: pageSize, columns: columns)
    }
    /// 切回去时能直接换上的那一版(没有就 nil)。
    private func flipReuse() -> ChapterLayout? {
        guard let fb = flipBack, fb.layout.isReady, fb.key == flipKey(current.ch) else { return nil }
        return fb.layout
    }

    /// 正文页数 + 1 张章末页
    func pageCount(_ ch: Int) -> Int { layout(ch).pageCount + 1 }
    func isEndPage(_ r: PageRef) -> Bool { r.page >= layout(r.ch).pageCount }
    var isEndPageSafe: Bool { isLaidOut && isEndPage(current) }
    /// 版面已经排好、可以问页数与页首段了(正在分片排版时不能问:问一句就会在主线程上整章排一遍)。
    var isLaidOut: Bool { pageSize != .zero && building == nil }

    func after(_ r: PageRef) -> PageRef? {
        if r.page + 1 < pageCount(r.ch) { return PageRef(ch: r.ch, page: r.page + 1) }
        return nextChapter(after: r.ch).map { PageRef(ch: $0, page: 0) }      // 筛读时跳到路径上的下一章
    }

    func before(_ r: PageRef) -> PageRef? {
        if r.page > 0 { return PageRef(ch: r.ch, page: r.page - 1) }
        return prevChapter(before: r.ch).map { PageRef(ch: $0, page: pageCount($0) - 1) }
    }

    /// 只是页面大小在接连变(台前调度 / 分屏拖窗口):第一下照旧马上重排,之后 0.3 秒内再来的合并成一次、停手 0.25 秒后排(走查 P-13:
    /// 此前拖动时每个中间尺寸都整章重排一遍,大章一次就要零点几秒)。转屏、换字号字体、栏数变了不等。
    @ObservationIgnored private var lastSizeChange = Date.distantPast
    @ObservationIgnored private var pendingRelayout: DispatchWorkItem?
    static let resizeQuiet: TimeInterval = 0.25

    /// 页面大小、栏数(转屏)或「显示译文」变了:重排,落回原来那一段。
    func relayout(size: CGSize, fontSize: CGFloat, columns: Int = 1, face: ReadingFont = .song) {
        guard size.width > 50, size.height > 50 else { return }
        if size == pageSize && fontSize == self.fontSize && columns == self.columns && face == self.face && (!layouts.isEmpty || building != nil) {
            pendingRelayout?.cancel(); pendingRelayout = nil      // 又拖回了原来的大小
            return
        }
        let onlySize = pageSize != .zero && fontSize == self.fontSize && columns == self.columns && face == self.face
        let now = Date()
        #if DEBUG
        let debounce = ProcessInfo.processInfo.environment["DESK_NODEBOUNCE"] != "1"
        #else
        let debounce = true
        #endif
        if debounce, onlySize, now.timeIntervalSince(lastSizeChange) < 0.3 {
            lastSizeChange = now
            pendingRelayout?.cancel()
            let w = DispatchWorkItem { [weak self] in
                guard let self else { return }
                self.pendingRelayout = nil
                self.applyRelayout(size: size, fontSize: fontSize, columns: columns, face: face)
            }
            pendingRelayout = w
            DispatchQueue.main.asyncAfter(deadline: .now() + Self.resizeQuiet, execute: w)
            return
        }
        pendingRelayout?.cancel(); pendingRelayout = nil
        applyRelayout(size: size, fontSize: fontSize, columns: columns, face: face)
        lastSizeChange = onlySize ? Date() : .distantPast      // 从排完那一刻算:拖动中下一个尺寸常是排完紧跟着来的
    }

    private func applyRelayout(size: CGSize, fontSize: CGFloat, columns: Int, face: ReadingFont) {
        #if DEBUG
        debugRelayouts += 1
        #endif
        pageSize = size
        self.fontSize = fontSize
        self.columns = columns
        self.face = face
        rebuild()
    }

    func toggleTranslation() {
        let leaving: (key: FlipKey, layout: ChapterLayout)? = isLaidOut ? layouts[current.ch].map { (flipKey(current.ch), $0) } : nil
        showTranslation.toggle()
        revealed.removeAll()
        let was = !showTranslation
        let reuse = flipReuse()
        if leaving != nil { flipBack = leaving }
        // 超大章展开全部译文要排一两秒:排版中途可以取消,收回到展开之前(切走前那一版还留着,取消即换回、不重排)
        rebuild(reusing: reuse, revert: { [weak self] in
            guard let self else { return }
            self.showTranslation = was
            self.revealed.removeAll()
            self.rebuild(reusing: self.flipReuse())
        })
    }

    /// 这本书有没有格律层(读法包 prosody):没有的书工具条不出「格律」。
    var hasProsody: Bool { StudyStore.pack(book.id)?.prosody != nil }
    /// 开 / 关格律:记到本机,重排,落回原来那一段。
    func toggleProsody() {
        showProsody.toggle()
        UserDefaults.standard.set(showProsody, forKey: Self.prosodyKey)
        rebuild()
    }

    /// 这本书的注里有没有分得出的概念词(挂了带概念的组包):设置里才出「只显概念词」。
    var hasConceptLines: Bool { StudyStore.pack(book.id)?.base.flatMap { BaseStore.shared.pack($0) }.map { !$0.concepts.isEmpty } ?? false }
    /// 观数各书:设置里多一条「看过的词不再划线」。
    var fadesTerms: Bool { hasConceptLines && StudyStore.pack(book.id)?.base == TermSeen.group }
    /// 这本书有没有原文旁的图:设置里才出那个开关。
    var hasTu: Bool { StudyStore.pack(book.id).map { !$0.tu.isEmpty || !$0.meihua.isEmpty } ?? false }
    /// 设置里拨了「原文旁的图」:重排,落回原来那一段。
    func setShowTu(_ on: Bool) {
        guard on != showTu else { return }
        showTu = on
        guard hasTu, isLaidOut else { return }
        rebuild()
    }
    /// 设置里拨了「只显概念词」:重排,落回原来那一段(注的线在排版里)。
    func setConceptOnly(_ on: Bool) {
        guard on != conceptOnly else { return }
        conceptOnly = on
        guard hasConceptLines, isLaidOut else { return }
        rebuild()
    }

    /// 轻点一段:展开 / 收起这一段的译文。留在这一段所在的页。
    /// 这一段若从前一页起头(点的是它在这一页的后半),展开 / 收起后仍留在这一页,不跳回段首那页(走查 U-2)。
    /// pulse:排好后让这一段在落定的那页上轻亮一下(轻点看译文的当场反馈;展开的亮译文,收起的亮原文)。
    func toggle(seg: Int, inChapter ch: Int, pulse: Bool = false) {
        guard !showTranslation, !(chapter(ch).segs[seg].t ?? "").isEmpty else { return }
        // 改之前:这一段从第几页起头、现在在它的第几页
        let onPage: Int? = current.ch == ch ? current.page : nil
        let oldStart: Int? = layouts[ch]?.page(forSeg: seg)
        var s = revealed[ch] ?? []
        if s.contains(seg) { s.remove(seg) } else { s.insert(seg) }
        revealed[ch] = s
        anchorSeg = seg
        rebuild(then: { [weak self] in
            guard let self, self.current.ch == ch else { return }
            defer { if pulse { self.pulseSeg(seg, inChapter: ch) } }
            guard let onPage, let oldStart, onPage > oldStart else { return }
            // 译文排在这一段原文之后,段首之后的几页原文版面不变:照原来隔了几页落回去,
            // 但不越过这一段的末页(收起时译文那几页没了)
            let l = self.layout(ch)
            let start = l.page(forSeg: seg)
            let segCount = self.chapter(ch).segs.count
            let last = seg + 1 < segCount ? l.page(forSeg: seg + 1) : l.pageCount - 1
            let want = min(start + (onPage - oldStart), max(start, min(last, l.pageCount - 1)))
            guard want != self.current.page else { return }
            self.current = PageRef(ch: ch, page: want)
            self.layoutVersion += 1
            self.remember()
        })
    }

    /// 轻点一段的结果(见 tapSeg)。
    enum SegTap: Equatable {
        case none           // 这一段没有译文,或正「全部展开译文」:什么也不做
        case toggled        // 就地展开 / 收起了,落定的那页上这一段轻亮一下
        case card(String, inline: Bool)   // 本页露不出译文:正文不动,出译文卡(值是译文;inline = 这一段在正文里已展开,译文排在别页)
    }
    /// 展开后的译文在本页至少露出这么多行才就地展开(整段译文都在本页的不论行数),否则出卡。
    static let minVisibleLines = 2

    /// 轻点一段(owner 实测:段落长时点开的译文排到了下一页 / 下一栏之后,本页毫无变化,以为没点中)。
    /// 展开:先试排展开后的样子——本页这一段的原文不挪、译文在本页露得出(整段都在,或至少两行)才换上,
    /// 停在同一页、新露出的译文轻亮一下;露不出(段尾在页底、段跨几页、短段会被整段挤到下一栏 / 下一页)就不动正文,返回 .card 出译文卡。
    /// 超大章第一片排不完的也出卡(展开要分片排好几秒,先给看译文;卡上「在正文里展开」再走分片排版)。
    /// 已展开的:本页看得见它的译文(点的多半就是译文)就地收起;译文在别页(翻回段首那页又点了它)出卡,不悄悄把别页的译文收掉。
    func tapSeg(_ seg: Int, inChapter ch: Int) -> SegTap {
        guard !showTranslation, chapter(ch).segs.indices.contains(seg), let t = chapter(ch).segs[seg].t, !t.isEmpty else { return .none }
        let open = revealed[ch]?.contains(seg) ?? false
        // 当前页所在这一章已排好的版面(正在分片排版、在章末页、点的不是当前章:没有,照旧就地展开 / 收起)
        let laid: ChapterLayout? = isLaidOut && current.ch == ch && !isEndPage(current) ? layouts[ch].flatMap { $0.pageChars.indices.contains(current.page) ? $0 : nil } : nil
        if open, let l = laid, let tr = l.translationRange(seg: seg), NSIntersectionRange(tr, l.pageChars[current.page]).length == 0 {
            return .card(t, inline: true)
        }
        guard !open, let old = laid else {
            toggle(seg: seg, inChapter: ch, pulse: true)
            return .toggled
        }
        let p0 = current.page
        let reveal = (revealed[ch] ?? []).union([seg])
        let trial = makeLayout(ch, lazyPaginate: true, reveal: reveal)
        guard trial.paginateSlice(until: Date().addingTimeInterval(Self.firstSlice)) else { return .card(t, inline: false) }
        // 本页页首那个字在试排里落在哪一页(这一段之前的版面不变,一般就是同一页)
        let p1 = trial.page(forCharacter: old.pageChars[p0].location)
        // 这一段在本页的原文展开后仍要整截留在这一页
        if let o = old.originalRange(seg: seg) {
            let mine = NSIntersectionRange(o, old.pageChars[p0])
            if mine.length > 0, trial.page(forCharacter: mine.location) != p1 || trial.page(forCharacter: NSMaxRange(mine) - 1) != p1 { return .card(t, inline: false) }
        }
        guard let tr = trial.translationRange(seg: seg), trial.pageChars.indices.contains(p1) else { return .card(t, inline: false) }
        let shown = NSIntersectionRange(tr, trial.pageChars[p1])
        guard shown == tr || trial.lineCount(in: shown) >= Self.minVisibleLines else { return .card(t, inline: false) }
        // 露得出:换上试排好的版面(不再重排一遍),停在同一页
        revealed[ch] = reveal
        layouts[ch] = trial
        anchorSeg = seg
        current = PageRef(ch: ch, page: p1)
        layoutVersion += 1
        remember()
        pulse(shown, in: trial)
        return .toggled
    }

    /// 译文卡上「在正文里展开」:就地展开这一段,翻到译文起头的那一页,译文轻亮一下。
    func expandInline(seg: Int, inChapter ch: Int) {
        guard !showTranslation, !(revealed[ch]?.contains(seg) ?? false), !(chapter(ch).segs[seg].t ?? "").isEmpty else { return }
        revealed[ch, default: []].insert(seg)
        anchorSeg = seg
        rebuild(then: { [weak self] in
            guard let self, self.current.ch == ch else { return }
            let l = self.layout(ch)
            guard let tr = l.translationRange(seg: seg) else { return }
            let p = l.page(forCharacter: tr.location)
            if p != self.current.page {
                self.current = PageRef(ch: ch, page: p)
                self.layoutVersion += 1
                self.remember()
            }
            if l.pageChars.indices.contains(p) { self.pulse(NSIntersectionRange(tr, l.pageChars[p]), in: l) }
        })
    }

    /// 这一段在当前页上轻亮一下:展开着的亮本页露出的译文(没露出就亮原文),收起的亮原文。
    private func pulseSeg(_ seg: Int, inChapter ch: Int) {
        guard isLaidOut, current.ch == ch, !isEndPage(current) else { return }
        let l = layout(ch)
        guard l.pageChars.indices.contains(current.page) else { return }
        let page = l.pageChars[current.page]
        let t = l.translationRange(seg: seg).map { NSIntersectionRange($0, page) }
        if let t, t.length > 0 { pulse(t, in: l); return }
        if let o = l.originalRange(seg: seg) { pulse(NSIntersectionRange(o, page), in: l) }
    }

    /// 一段字轻亮一次。版本一变页面要重建,新的文本框这一拍之后才在(闪动只同步给当时在屏上的文本框),晚一点闪。
    private func pulse(_ r: NSRange, in l: ChapterLayout) {
        pendingPulse?.cancel()
        guard r.length > 0 else { return }
        let w = DispatchWorkItem { [weak l] in l?.flash(r, pulses: 1, peak: 0.22, duration: 0.9) }
        pendingPulse = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12, execute: w)
    }
    /// 还没闪出来的那一下(紧接着又点了一段、出了译文卡:作废,免得它闪完把卡的底色一并抹掉)。
    @ObservationIgnored private var pendingPulse: DispatchWorkItem?

    /// 译文卡开着时,这一段在当前页的原文铺一层淡底色(标出卡译的是哪一段);seg 为 nil 撤掉。
    func tintSeg(_ seg: Int?, inChapter ch: Int) {
        pendingPulse?.cancel(); pendingPulse = nil
        guard let l = layouts[ch] else { return }
        guard let seg, isLaidOut, current.ch == ch, !isEndPage(current), l.pageChars.indices.contains(current.page),
              let o = l.originalRange(seg: seg) else { l.tint(nil); return }
        let r = NSIntersectionRange(o, l.pageChars[current.page])
        l.tint(r.length > 0 ? r : nil)
    }

    /// 读法包换了(刚下好):按新包重排,留在原来那一段。
    func reloadStudy() { flipBack = nil; rebuild() }

    /// 重排当前这一章。第一片同步排完(短章就此结束,与此前一样);排不完的(超大章展开全部译文)转成分片排,
    /// 页面上出进度、可取消——主线程不再被占着好几秒(走查 P-1 的尾巴)。
    /// revert:取消时怎么退回去;then:排好以后还要做的事(轻点看译文落回原页)。
    /// reusing:直接换上这一版、不重排(「译」来回切,见 flipBack)。
    private func rebuild(reusing: ChapterLayout? = nil, revert: (() -> Void)? = nil, then: (() -> Void)? = nil) {
        guard pageSize != .zero else { return }
        buildTask?.cancel(); buildTask = nil
        building = nil; revertBuild = nil; buildVisible = false
        cancelPrefetch()
        layouts.removeAll()
        let ch = current.ch
        if let l = reusing {
            l.applyHighlights(HighlightStore.shared.inChapter(book: book.id, no: ch))      // 切走期间划线若有改动
            l.redrawChips()
            layouts[ch] = l
            finishRebuild(then)
            return
        }
        let l = makeLayout(ch, lazyPaginate: true)
        if l.paginateSlice(until: Date().addingTimeInterval(Self.firstSlice)) {
            layouts[ch] = l
            finishRebuild(then)
            return
        }
        revertBuild = revert
        building = l.layoutProgress
        buildVisible = false
        let t0 = Date()
        buildTask = Task { @MainActor [weak self] in
            while true {
                try? await Task.sleep(nanoseconds: Self.sliceGap)
                guard let self, !Task.isCancelled, self.building != nil else { return }
                if l.paginateSlice(until: Date().addingTimeInterval(Self.slice)) { break }
                self.building = l.layoutProgress
                if !self.buildVisible, Date().timeIntervalSince(t0) >= Self.buildShowAfter { self.buildVisible = true }
            }
            guard let self, !Task.isCancelled else { return }
            self.buildTask = nil
            self.revertBuild = nil
            self.layouts[ch] = l
            self.building = nil
            self.buildVisible = false
            self.finishRebuild(then)
        }
    }

    /// 这一次排版取消了有没有退路(展开全部译文 → 收回去);转屏、换字号一类没有退路,只能等或返回书桌。
    var canCancelBuild: Bool { building != nil && revertBuild != nil }

    /// 取消这一次分片排版:退回取消前的样子(展开全部译文 → 收回去)。
    func cancelBuild() {
        guard building != nil, let back = revertBuild else { return }     // 没有退路的(转屏、换字号)不给取消,只能等或返回书桌
        buildTask?.cancel(); buildTask = nil
        building = nil
        revertBuild = nil
        buildVisible = false
        back()
    }

    private func finishRebuild(_ then: (() -> Void)? = nil) {
        current = PageRef(ch: current.ch, page: layout(current.ch).page(forSeg: anchorSeg, off: anchorOff))
        layoutVersion += 1
        remember()   // 一打开就算读到这里
        then?()
        // 打开即跳(查本书、跨书互指):阅读页正从下面盖上来,闪晚一点,落定了才看得见
        if let s = initialSpot { initialSpot = nil; go(to: s, flashDelay: 0.8) }
        #if DEBUG
        if ProcessInfo.processInfo.environment["DESK_PAGES"] == "1" {
            let l = layout(current.ch)
            NSLog("DESKPAGES firstSeg=%@ pageForSeg=%@ landed=%d", "\(l.firstSeg)", "\((0..<chapter(current.ch).segs.count).map { l.page(forSeg: $0) })", current.page)
        }
        // DESK_VERIFYALL=1:整本书逐章分页,记每章页数;再给每一栏建显示用文本框逐行核对(配 DESK_VERIFY=1)
        if ProcessInfo.processInfo.environment["DESK_VERIFYALL"] == "1" {
            var counts: [String] = []
            var parity = [0, 0]
            for ch in 1...pack.chapters.count {
                var st = style; st.revealed = revealed[ch] ?? []
                let l = ChapterLayout(chapter: chapter(ch), unit: book.unit, pageSize: pageSize, columns: columns, style: st)
                counts.append("\(ch):\(l.pageCount)")
                // DESK_PARITY=1:同一章再按旧路(每栏接文本框)排一遍,逐页比起止字
                if ProcessInfo.processInfo.environment["DESK_PARITY"] == "1" {
                    let old = ChapterLayout(chapter: chapter(ch), unit: book.unit, pageSize: pageSize, columns: columns, style: st, attachTextViews: true)
                    let same = old.pageChars == l.pageChars && old.firstSeg == l.firstSeg
                    parity[same ? 0 : 1] += 1
                    if !same { NSLog("DESKPARITY diff book=%@ ch=%d new=%d old=%d", book.id, ch, l.pageCount, old.pageCount) }
                }
                for i in 0..<(l.pageCount * columns) where l.columnIndices(ofPage: i / columns).contains(i) { _ = l.makeColumnView(i) }
            }
            NSLog("DESKPAGECOUNT book=%@ size=%@ cols=%d font=%.0f %@", book.id, "\(pageSize)", columns, fontSize, counts.joined(separator: " "))
            NSLog("DESKVERIFY done ok=%d bad=%d", DeskVerify.ok, DeskVerify.bad)
            if ProcessInfo.processInfo.environment["DESK_PARITY"] == "1" { NSLog("DESKPARITY book=%@ same=%d diff=%d", book.id, parity[0], parity[1]) }
            // 同一份结果写到 /tmp/desk-pages-<书>.txt(改分页前后逐书比页数用)
            try? "book=\(book.id) size=\(pageSize) cols=\(columns) verify ok=\(DeskVerify.ok) bad=\(DeskVerify.bad)\n\(counts.joined(separator: " "))\n"
                .write(toFile: "/tmp/desk-pages-\(book.id).txt", atomically: true, encoding: .utf8)
        }
        #endif
    }

    // MARK: 划线

    /// 划线记录改了:把已排好的各章重新画一遍(只改属性、不重新分页)。
    /// 章首前置条的小签重画(打开过的概念卡变淡;不重排)。
    func redrawChips() { for l in layouts.values { l.redrawChips() } }
    func redrawArt() { for l in layouts.values { l.redrawArt() } }

    func syncHighlights() {
        for (ch, l) in layouts { l.applyHighlights(HighlightStore.shared.inChapter(book: book.id, no: ch)) }
    }

    @discardableResult
    func addHighlights(_ pieces: [HLPiece], inChapter ch: Int, color: Int, note: String? = nil) -> [Highlight] {
        HighlightStore.shared.add(book: book.id, chapter: chapter(ch), pieces: pieces, color: color, note: note)
    }

    /// 跳到某一处并让它闪两下。是译文层而那段译文没展开,先把它展开。
    /// keepReturn:记下现在的位置,阅读页左下角给「回到原处」。
    func go(to s: Spot, keepReturn: Bool = false, flashDelay: Double = 0.45) {
        guard isLaidOut, (1...pack.chapters.count).contains(s.ch) else { initialSpot = s; return }
        if keepReturn {
            returnPoint = current; returnSeg = anchorSeg; returnLayout = layouts[current.ch]; turnsSinceJump = 0
        }
        if s.layer == "t", !showTranslation, !(revealed[s.ch] ?? []).contains(s.seg), !(chapter(s.ch).text(seg: s.seg, layer: "t") ?? "").isEmpty {
            revealed[s.ch, default: []].insert(s.seg)
            layouts[s.ch] = nil
            cancelPrefetch()
        }
        // 筛读时要去的那一段被略掉了(汇读、查本书、顺着读跳进来):就地展开它,不退出读法
        if let vis = plan?.visible(s.ch), !vis.contains(s.seg), !(unfoldCh == s.ch && unfoldSegs.contains(s.seg)) {
            if unfoldCh != s.ch { if let u = unfoldCh { layouts[u] = nil }; unfoldSegs = [] }
            unfoldCh = s.ch
            unfoldSegs.insert(s.seg)
            layouts[s.ch] = nil
            cancelPrefetch()
        }
        let l = layout(s.ch)
        let r = l.range(seg: s.seg, layer: s.layer, start: s.start, end: s.end)
        anchorSeg = s.seg
        current = PageRef(ch: s.ch, page: r.map { l.page(forCharacter: $0.location) } ?? l.page(forSeg: s.seg))
        layoutVersion += 1
        remember()
        if let r {
            DispatchQueue.main.asyncAfter(deadline: .now() + flashDelay) { [weak l] in l?.flash(r) }
        }
    }

    func go(to h: Highlight) {
        let c = chapter(h.no)
        let p = c.locate(h) ?? (start: h.start, end: h.end)
        go(to: Spot(ch: h.no, seg: h.seg, layer: h.layer, start: p.start, end: p.end))
    }

    /// 回到查本书之前的那一页。那一章没重排过就回原页;重排过(展开了译文等)按页首段落回。
    func goBack() {
        guard let r = returnPoint else { return }
        returnPoint = nil
        anchorSeg = returnSeg
        if let l = layouts[r.ch], l === returnLayout { current = PageRef(ch: r.ch, page: min(r.page, l.pageCount)) }
        else { current = PageRef(ch: r.ch, page: layout(r.ch).page(forSeg: returnSeg)) }
        layoutVersion += 1
        remember()
    }

    /// 从目录跳到别的章之前读到的地方(目录顶上「上次读到」用;跳回去时与当前位置对调)。
    private(set) var lastRead: ReadSpot?
    struct ReadSpot: Equatable { var ch: Int; var seg: Int }
    /// 当前页首那一段。
    var currentSeg: Int { anchorSeg }

    /// 目录里点了一章:记下跳走前的位置。
    func jumpFromTOC(toChapter ch: Int) {
        if ch != current.ch { lastRead = ReadSpot(ch: current.ch, seg: anchorSeg) }
        jump(toChapter: ch)
    }

    /// 目录里点「上次读到」:回去,并把现在的位置记成新的「上次读到」。
    func returnToLastRead() {
        guard let l = lastRead else { return }
        lastRead = ReadSpot(ch: current.ch, seg: anchorSeg)
        jump(toChapter: l.ch, seg: l.seg)
    }

    func jump(toChapter ch: Int) {
        returnPoint = nil
        trail = nil
        anchorSeg = 0
        current = PageRef(ch: ch, page: 0)
        layoutVersion += 1
        remember()
    }

    /// 翻到了某一页:记住位置(章 + 段),立即落盘。
    func landed(on r: PageRef) {
        current = r
        if !isEndPage(r) {
            let l = layout(r.ch)
            anchorSeg = l.firstSeg[r.page]
            if let p = l.firstPos(page: r.page), p.seg == anchorSeg { anchorOff = p.off }
        }
        if returnPoint != nil { turnsSinceJump += 1; if turnsSinceJump > 4 { returnPoint = nil } }
        if trail != nil { trailTurns += 1; if trailTurns > 3 { trail = nil } }
        remember()
    }

    private func remember() {
        // 点开的略去段换章复原:离开那一章就丢掉它的排版,回来重新收起
        if let u = unfoldCh, u != current.ch { unfoldCh = nil; unfoldSegs = []; layouts[u] = nil; if prefetch?.ch == u { cancelPrefetch() } }
        ProgressStore.shared.set(book.id, ch: current.ch, seg: anchorSeg)
        // 结构图有 chain 的书:另记页首在段里的偏移(书首页判「读到哪一环」用,同一段里有几环时靠它分)
        if isLaidOut, !isEndPage(current), StudyStore.pack(book.id)?.outlines.contains(where: { $0.kindValue == .chain }) == true,
           let fp = layout(current.ch).firstPos(page: current.page) {
            ReadOffset.set(book.id, ch: current.ch, seg: anchorSeg, off: fp.seg == anchorSeg ? fp.off : 0)
        }
        if active { clock.start(chapter(current.ch).src); clock.touch(); armDwell(); arm() }
        if active, isEndPageSafe { reachEnd(current.ch) }
        schedulePrefetch()
    }

    // MARK: 学过

    /// 这一章已经存下的累计秒数:日聚合的合计与本机累计卷取较大(走查 U-7)。
    /// 不读 Stats(它的更新晚 0.15 秒,计时这一拍要当下的数)。
    private func storedSec(_ src: Src) -> Int {
        ReadTotalsStore.shared.total(src, now: ReadDaysStore.shared.totalSec(src))
    }

    /// 换到一章:它还没学过就「上弦」,计时满这一章的读完时长那一拍给反馈。同一章在这次打开里只判一次。
    private func arm(_ ch: Int? = nil) {
        let src = chapter(ch ?? current.ch).src
        guard armedFrom != src else { return }
        armedFrom = src
        // 自己划掉过的章不再自动盖印
        armed = RecStore.marks.recs[StudyRules.chapterKey(src)] != nil || Stats.shared.learned(src) ? nil : src
    }

    /// 读到了这一章的末尾(末段那一页停满 3 秒、翻到章末页、沉浸阅读的章末屏)。
    func reachEnd(_ ch: Int) {
        ReadDaysStore.shared.markEnd(chapter(ch).src)
        checkLearned()
    }

    /// 时钟每拍、读到章末时:时间够了、又到过章末,就是刚学过。书包的章只看时间。
    private func checkLearned() {
        guard let a = armed, let src = clock.src, src == a else { return }
        let total = storedSec(src) + clock.unflushed
        guard total >= Stats.shared.learnedSec(src), StudySizes.shared.chars(src) == nil || ReadDaysStore.shared.hasEnd(src) else { return }
        armed = nil
        guard let no = pack.chapters.first(where: { $0.src == src })?.no else { return }
        UIImpactFeedbackGenerator(style: .soft).impactOccurred(intensity: 0.8)
        learnedFlash = no
        // 先存一笔,目录、书桌立刻看得到「学过」
        clock.flushNow()
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.4) { [weak self] in
            if self?.learnedFlash == no { self?.learnedFlash = nil }
        }
    }

    // MARK: 学习时长

    /// 阅读器到了前台、可见:开始计时(换章时 remember 里自动换段)。沉浸阅读开着时按沉浸那一处计。
    func resume() {
        active = true
        if let z = zenSpot {
            clock.start(chapter(z.ch).src)
            arm(z.ch)
            zenArmDwell(z)
            return
        }
        clock.start(chapter(current.ch).src)
        armDwell()
        arm()
    }

    // MARK: 沉浸阅读(Zen,见 Reader/Zen)

    /// 沉浸阅读开着时读到的那一处(章、这一屏各段);nil = 没开。阅读页的分页这时不动,退出时再落回来。
    @ObservationIgnored private(set) var zenSpot: ZenSpot?
    /// start / end:这一屏在头一段原文里的字(字数偏移),退出时落到那几个字所在的页、闪一下。
    struct ZenSpot: Equatable { var ch: Int; var segs: [Int]; var start = 0; var end = 0 }

    /// 沉浸阅读翻到一屏:记续读位置(章 + 这一屏的头一段)、计时换到这一章、这一屏显示满 3 秒把各段原文字数计入当天。
    func zenLand(ch: Int, segs: [Int], start: Int = 0, end: Int = 0) {
        guard pack.chapters.indices.contains(ch - 1), let first = segs.first else { return }
        let z = ZenSpot(ch: ch, segs: segs, start: start, end: end)
        zenSpot = z
        ProgressStore.shared.set(book.id, ch: ch, seg: first)
        guard active else { return }
        clock.start(chapter(ch).src); clock.touch()
        arm(ch)
        zenArmDwell(z)
    }

    /// 退出沉浸阅读:阅读页落到最后读到的那几个字所在的页(长段切成几屏的,落到那一屏的句子那页),闪一下那一处。
    func zenExit() {
        guard let z = zenSpot else { return }
        zenSpot = nil
        dwell?.cancel(); dwell = nil
        let seg = z.segs.first ?? 0
        guard isLaidOut, (1...pack.chapters.count).contains(z.ch) else { jump(toChapter: z.ch, seg: seg); return }
        returnPoint = nil
        trail = nil
        anchorSeg = seg
        let l = layout(z.ch)
        let r = z.end > z.start ? l.range(seg: seg, layer: "o", start: z.start, end: z.end) : nil
        current = PageRef(ch: z.ch, page: r.map { l.page(forCharacter: $0.location) } ?? l.page(forSeg: seg))
        layoutVersion += 1
        remember()
        if let r { DispatchQueue.main.asyncAfter(deadline: .now() + 0.55) { [weak l] in l?.flash(r) } }
    }

    private func zenArmDwell(_ z: ZenSpot) {
        dwell?.cancel()
        let item = DispatchWorkItem { [weak self] in
            guard let self, self.active, self.zenSpot == z else { return }
            let c = self.chapter(z.ch)
            let segs = z.segs.compactMap { i in c.segs[safe: i].map { (seg: i, chars: Self.charCount($0.o)) } }
            ReadDaysStore.shared.addChars(c.src, segs: segs)
            // 末段切成几屏的,要到最后那一屏才算
            if let last = c.segs.indices.last, z.segs.contains(last), z.segs.count > 1 || z.end == 0 || z.end >= c.segs[last].o.count { self.reachEnd(z.ch) }
        }
        dwell = item
        DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: item)
    }

    /// 退到后台、离开阅读器:结清。
    func pause(leaving: Bool = false) {
        active = false
        dwell?.cancel(); dwell = nil
        // 人已经走了就别再排:分片排版占的是主线程,书桌那边会跟着顿
        if leaving { buildTask?.cancel(); buildTask = nil; building = nil; revertBuild = nil; buildVisible = false; cancelPrefetch() }
        if leaving { clock.stop() } else { clock.settle() }
    }

    /// 点按、长按、开面板等操作。
    func touch() { if active { clock.touch() } }

    /// 当前这一页显示满 3 秒:把这页各段的原文字数计入当天(同一段一天只计一次)。
    private func armDwell() {
        dwell?.cancel()
        let r = current
        let item = DispatchWorkItem { [weak self] in
            guard let self, self.active, self.current == r, self.isLaidOut, !self.isEndPage(r) else { return }
            let c = self.chapter(r.ch)
            let shown = self.layout(r.ch).segs(onPage: r.page)
            ReadDaysStore.shared.addChars(c.src, segs: shown.compactMap { i in c.segs[safe: i].map { (seg: i, chars: Self.charCount($0.o)) } })
            if r.page >= self.layout(r.ch).pageCount - 1, let last = c.segs.indices.last, shown.contains(last) { self.reachEnd(r.ch) }
        }
        dwell = item
        DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: item)
    }

    /// 原文字数:只数字,不数标点与空白。
    static func charCount(_ s: String) -> Int {
        s.unicodeScalars.reduce(0) { n, u in
            CharacterSet.punctuationCharacters.contains(u) || CharacterSet.symbols.contains(u) || CharacterSet.whitespacesAndNewlines.contains(u) ? n : n + 1
        }
    }

    /// 跳到另一台设备读到的那一处(章、段)。
    func jump(toChapter ch: Int, seg: Int) {
        guard (1...pack.chapters.count).contains(ch) else { return }
        returnPoint = nil
        anchorSeg = seg
        current = PageRef(ch: ch, page: isLaidOut ? layout(ch).page(forSeg: seg) : 0)
        layoutVersion += 1
        remember()
    }

    // MARK: 读法包的落点(汇读、互指)

    /// 落点 → 跳转用的 Spot:有 k 的落到 k 第一次出现处,没有的落整段;只到章的落第一段。
    func spot(_ l: StudyPack.Loc) -> Spot? {
        guard !l.isForeign(to: book.id), pack.chapters.indices.contains(l.ch - 1) else { return nil }     // 别的书的落点不在这本里
        let l = l.local
        let seg = l.seg ?? 0
        guard let o = chapter(l.ch).text(seg: seg, layer: "o") else { return nil }
        if let k = l.k, !k.isEmpty, let r = o.range(of: k) {
            let a = o.distance(from: o.startIndex, to: r.lowerBound)
            return Spot(ch: l.ch, seg: seg, layer: "o", start: a, end: a + k.count)
        }
        return Spot(ch: l.ch, seg: seg, layer: "o", start: 0, end: o.count)
    }

    /// 从汇读表单 / 互指预览跳到一处:记「回到原处」;带 trail 的进入顺着读。
    func follow(_ l: StudyPack.Loc, trail t: Trail? = nil) {
        guard let s = spot(l) else { return }
        if let t { trail = t; trailTurns = 0 }
        go(to: s, keepReturn: true)
    }

    /// 顺着读:上一处 / 下一处。「回到原处」仍指最初跳进来之前的那一页,不跟着改。
    func trailStep(_ d: Int) {
        guard var t = trail, t.locs.indices.contains(t.index + d), let s = spot(t.locs[t.index + d]) else { return }
        t.index += d
        trail = t
        trailTurns = 0
        go(to: s)
    }

    /// 互指记号(f3 / t3)指向的对方那一处的名字:「第十章 · 载营魄」「学而第一」。
    func xrefTargetName(_ tok: String) -> String? {
        guard let x = XrefRef(tok), let study = StudyStore.pack(book.id), let other = x.peer(study)?.other else { return nil }
        if other.isForeign(to: book.id) { return CrossBook.line(other) }      // 「《诗经》· 商颂 · 玄鸟」
        return StudyPlace.name(book, pack, ch: other.ch)
    }

    /// 跨书互指「去那里」:为那本书建一个阅读页模型,落到那一处(排好版后闪一下),页脚记着回本书的路。
    /// 那本书的内容包不在本机返回 nil(预览条上那时给的是「添到书桌」,不会走到这里)。
    func crossModel(to l: StudyPack.Loc) -> ReaderModel? {
        guard let id = l.book, id != book.id, let b = CrossBook.info(id), Library.shared.isDownloaded(b), let p = Library.shared.pack(b),
              p.chapters.indices.contains(l.ch - 1) else { return nil }
        let m = ReaderModel(book: b, pack: p, start: ReadPos(ch: l.ch, seg: l.seg ?? 0, at: Date()))
        m.initialSpot = m.spot(l.local)
        m.crossOrigin = CrossOrigin(book: book.id, title: book.title)
        return m
    }

    #if DEBUG
    @ObservationIgnored var debugRelayouts = 0
    /// 调试(DESK_RESIZEBURST=1):模拟台前调度拖窗口——接连 30 个中间尺寸、每 16 毫秒一个,数整章重排了几次、主线程被占多久。
    func debugResizeBurst() {
        guard pageSize != .zero else { return }
        let base = pageSize, f = fontSize, c = columns, fc = face
        let r0 = debugRelayouts
        var busy: Double = 0
        func step(_ i: Int) {
            guard i < 30 else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
                    guard let self else { return }
                    NSLog("DESKPERF 拖窗口 30 个尺寸:整章重排 %d 次,同步排版共占主线程 %.0f ms,末了 size=%@", self.debugRelayouts - r0, busy, "\(self.pageSize)")
                }
                return
            }
            let t0 = Date()
            relayout(size: CGSize(width: base.width - CGFloat(i * 4), height: base.height), fontSize: f, columns: c, face: fc)
            busy += Date().timeIntervalSince(t0) * 1000
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.016) { step(i + 1) }
        }
        step(1)
    }
    /// 调试:跳到这一章的章末页(出样张)。
    func jumpToEnd() {
        guard isLaidOut else { return }
        current = PageRef(ch: current.ch, page: layout(current.ch).pageCount)
        layoutVersion += 1
        remember()
    }
    #endif

    /// 全书进度 0…1(按章 + 章内页)。
    var bookProgress: Double {
        guard isLaidOut else { return 0 }
        let inCh = Double(current.page) / Double(max(pageCount(current.ch), 1))
        return (Double(current.ch - 1) + inCh) / Double(pack.chapters.count)
    }
}
