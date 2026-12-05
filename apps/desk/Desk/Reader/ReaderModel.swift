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
    static let prosodyKey = "desk.prosody"
    var fontSize: CGFloat = 22
    private(set) var face: ReadingFont = .song
    @ObservationIgnored private var revealed: [Int: Set<Int>] = [:]   // 章 → 点开了译文的段
    var layoutVersion = 0
    private(set) var pageSize: CGSize = .zero       // 整页正文区(双栏时含中缝)
    private(set) var columns = 1                      // iPad 横屏 2 栏,其余 1 栏
    @ObservationIgnored private var layouts: [Int: ChapterLayout] = [:]
    @ObservationIgnored private var anchorSeg = 0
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
    /// 刚学过(累计满 3 分钟)的那一章:页脚落一个小印,2 秒后淡去。
    var learnedFlash: Int?
    /// 这一章打开时还没学过:计时满 3 分钟时要给反馈。已学过的章不再给。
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

    /// 路径上从 ch 起(含)往后第一章;没有就从头找。
    private func pathChapter(from ch: Int) -> Int? {
        guard let p = plan else { return ch }
        let n = pack.chapters.count
        return (ch...max(ch, n)).first(where: p.onPath) ?? (1...max(n, 1)).first(where: p.onPath)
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

    /// 读法里下一章 / 上一章(没有读法就是相邻一章)。
    func nextChapter(after ch: Int) -> Int? {
        let n = pack.chapters.count
        guard ch < n else { return nil }
        guard let p = plan else { return ch + 1 }
        return ((ch + 1)...n).first(where: p.onPath)
    }
    func prevChapter(before ch: Int) -> Int? {
        guard ch > 1 else { return nil }
        guard let p = plan else { return ch - 1 }
        return (1..<ch).reversed().first(where: p.onPath)
    }

    /// 点开一处略掉的段:只展开这一处,落到它的第一段。
    func unfold(ch: Int, from: Int, to: Int) {
        guard pageSize != .zero, from <= to else { return }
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
        var st = style
        st.revealed = revealed[ch] ?? []
        st.visible = plan?.visible(ch).map { unfoldCh == ch ? $0.union(unfoldSegs) : $0 }
        let l = ChapterLayout(chapter: chapter(ch), unit: book.unit, pageSize: pageSize, columns: columns, style: st,
                              highlights: HighlightStore.shared.inChapter(book: book.id, no: ch))
        layouts[ch] = l
        if layouts.count > 6 { for k in layouts.keys where abs(k - current.ch) > 2 { layouts[k] = nil } }
        return l
    }

    /// 正文页数 + 1 张章末页
    func pageCount(_ ch: Int) -> Int { layout(ch).pageCount + 1 }
    func isEndPage(_ r: PageRef) -> Bool { r.page >= layout(r.ch).pageCount }
    var isEndPageSafe: Bool { pageSize != .zero && isEndPage(current) }

    func after(_ r: PageRef) -> PageRef? {
        if r.page + 1 < pageCount(r.ch) { return PageRef(ch: r.ch, page: r.page + 1) }
        return nextChapter(after: r.ch).map { PageRef(ch: $0, page: 0) }      // 筛读时跳到路径上的下一章
    }

    func before(_ r: PageRef) -> PageRef? {
        if r.page > 0 { return PageRef(ch: r.ch, page: r.page - 1) }
        return prevChapter(before: r.ch).map { PageRef(ch: $0, page: pageCount($0) - 1) }
    }

    /// 页面大小、栏数(转屏)或「显示译文」变了:重排,落回原来那一段。
    func relayout(size: CGSize, fontSize: CGFloat, columns: Int = 1, face: ReadingFont = .song) {
        guard size.width > 50, size.height > 50 else { return }
        if size == pageSize && fontSize == self.fontSize && columns == self.columns && face == self.face && !layouts.isEmpty { return }
        pageSize = size
        self.fontSize = fontSize
        self.columns = columns
        self.face = face
        rebuild()
    }

    func toggleTranslation() { showTranslation.toggle(); revealed.removeAll(); rebuild() }

    /// 这本书有没有格律层(读法包 prosody):没有的书工具条不出「格律」。
    var hasProsody: Bool { StudyStore.pack(book.id)?.prosody != nil }
    /// 开 / 关格律:记到本机,重排,落回原来那一段。
    func toggleProsody() {
        showProsody.toggle()
        UserDefaults.standard.set(showProsody, forKey: Self.prosodyKey)
        rebuild()
    }

    /// 轻点一段:展开 / 收起这一段的译文。留在这一段所在的页。
    /// 这一段若从前一页起头(点的是它在这一页的后半),展开 / 收起后仍留在这一页,不跳回段首那页(走查 U-2)。
    func toggle(seg: Int, inChapter ch: Int) {
        guard !showTranslation, !(chapter(ch).segs[seg].t ?? "").isEmpty else { return }
        // 改之前:这一段从第几页起头、现在在它的第几页
        let onPage: Int? = current.ch == ch ? current.page : nil
        let oldStart: Int? = layouts[ch]?.page(forSeg: seg)
        var s = revealed[ch] ?? []
        if s.contains(seg) { s.remove(seg) } else { s.insert(seg) }
        revealed[ch] = s
        anchorSeg = seg
        rebuild()
        guard let onPage, let oldStart, onPage > oldStart, current.ch == ch else { return }
        // 译文排在这一段原文之后,段首之后的几页原文版面不变:照原来隔了几页落回去,
        // 但不越过这一段的末页(收起时译文那几页没了)
        let l = layout(ch)
        let start = l.page(forSeg: seg)
        let segCount = chapter(ch).segs.count
        let last = seg + 1 < segCount ? l.page(forSeg: seg + 1) : l.pageCount - 1
        let want = min(start + (onPage - oldStart), max(start, min(last, l.pageCount - 1)))
        guard want != current.page else { return }
        current = PageRef(ch: ch, page: want)
        layoutVersion += 1
        remember()
    }

    /// 读法包换了(刚下好):按新包重排,留在原来那一段。
    func reloadStudy() { rebuild() }

    private func rebuild() {
        guard pageSize != .zero else { return }
        layouts.removeAll()
        current = PageRef(ch: current.ch, page: layout(current.ch).page(forSeg: anchorSeg))
        layoutVersion += 1
        remember()   // 一打开就算读到这里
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
            for ch in 1...pack.chapters.count {
                var st = style; st.revealed = revealed[ch] ?? []
                let l = ChapterLayout(chapter: chapter(ch), unit: book.unit, pageSize: pageSize, columns: columns, style: st)
                counts.append("\(ch):\(l.pageCount)")
                for i in 0..<(l.pageCount * columns) where l.columnIndices(ofPage: i / columns).contains(i) { _ = l.makeColumnView(i) }
            }
            NSLog("DESKPAGECOUNT book=%@ size=%@ cols=%d font=%.0f %@", book.id, "\(pageSize)", columns, fontSize, counts.joined(separator: " "))
            NSLog("DESKVERIFY done ok=%d bad=%d", DeskVerify.ok, DeskVerify.bad)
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
        guard pageSize != .zero, (1...pack.chapters.count).contains(s.ch) else { initialSpot = s; return }
        if keepReturn {
            returnPoint = current; returnSeg = anchorSeg; returnLayout = layouts[current.ch]; turnsSinceJump = 0
        }
        if s.layer == "t", !showTranslation, !(revealed[s.ch] ?? []).contains(s.seg), !(chapter(s.ch).text(seg: s.seg, layer: "t") ?? "").isEmpty {
            revealed[s.ch, default: []].insert(s.seg)
            layouts[s.ch] = nil
        }
        // 筛读时要去的那一段被略掉了(汇读、查本书、顺着读跳进来):就地展开它,不退出读法
        if let vis = plan?.visible(s.ch), !vis.contains(s.seg), !(unfoldCh == s.ch && unfoldSegs.contains(s.seg)) {
            if unfoldCh != s.ch { if let u = unfoldCh { layouts[u] = nil }; unfoldSegs = [] }
            unfoldCh = s.ch
            unfoldSegs.insert(s.seg)
            layouts[s.ch] = nil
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
        if !isEndPage(r) { anchorSeg = layout(r.ch).firstSeg[r.page] }
        if returnPoint != nil { turnsSinceJump += 1; if turnsSinceJump > 4 { returnPoint = nil } }
        if trail != nil { trailTurns += 1; if trailTurns > 3 { trail = nil } }
        remember()
    }

    private func remember() {
        // 点开的略去段换章复原:离开那一章就丢掉它的排版,回来重新收起
        if let u = unfoldCh, u != current.ch { unfoldCh = nil; unfoldSegs = []; layouts[u] = nil }
        ProgressStore.shared.set(book.id, ch: current.ch, seg: anchorSeg)
        // 结构图有 chain 的书:另记页首在段里的偏移(书首页判「读到哪一环」用,同一段里有几环时靠它分)
        if pageSize != .zero, !isEndPage(current), StudyStore.pack(book.id)?.outlines.contains(where: { $0.kindValue == .chain }) == true,
           let fp = layout(current.ch).firstPos(page: current.page) {
            ReadOffset.set(book.id, ch: current.ch, seg: anchorSeg, off: fp.seg == anchorSeg ? fp.off : 0)
        }
        if active { clock.start(chapter(current.ch).src); clock.touch(); armDwell(); arm() }
    }

    // MARK: 学过

    /// 换到一章:它还没学过就「上弦」,计时满 3 分钟那一拍给反馈。同一章在这次打开里只判一次。
    private func arm() {
        let src = chapter(current.ch).src
        guard armedFrom != src else { return }
        armedFrom = src
        armed = ReadDaysStore.shared.totalSec(src) < Stats.learnedSec ? src : nil
    }

    /// 时钟每拍:已存的 + 还没存的 ≥ 180 秒,就是刚学过。
    private func checkLearned() {
        guard let a = armed, let src = clock.src, src == a else { return }
        let total = ReadDaysStore.shared.totalSec(src) + clock.unflushed
        guard total >= Stats.learnedSec else { return }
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

    /// 阅读器到了前台、可见:开始计时(换章时 remember 里自动换段)。
    func resume() {
        active = true
        clock.start(chapter(current.ch).src)
        armDwell()
        arm()
    }

    /// 退到后台、离开阅读器:结清。
    func pause(leaving: Bool = false) {
        active = false
        dwell?.cancel(); dwell = nil
        if leaving { clock.stop() } else { clock.settle() }
    }

    /// 点按、长按、开面板等操作。
    func touch() { if active { clock.touch() } }

    /// 当前这一页显示满 3 秒:把这页各段的原文字数计入当天(同一段一天只计一次)。
    private func armDwell() {
        dwell?.cancel()
        let r = current
        let item = DispatchWorkItem { [weak self] in
            guard let self, self.active, self.current == r, self.pageSize != .zero, !self.isEndPage(r) else { return }
            let c = self.chapter(r.ch)
            let segs = self.layout(r.ch).segs(onPage: r.page).compactMap { i in c.segs[safe: i].map { (seg: i, chars: Self.charCount($0.o)) } }
            ReadDaysStore.shared.addChars(c.src, segs: segs)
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
        current = PageRef(ch: ch, page: pageSize == .zero ? 0 : layout(ch).page(forSeg: seg))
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
    /// 调试:跳到这一章的章末页(出样张)。
    func jumpToEnd() {
        guard pageSize != .zero else { return }
        current = PageRef(ch: current.ch, page: layout(current.ch).pageCount)
        layoutVersion += 1
    }
    #endif

    /// 全书进度 0…1(按章 + 章内页)。
    var bookProgress: Double {
        guard pageSize != .zero else { return 0 }
        let inCh = Double(current.page) / Double(max(pageCount(current.ch), 1))
        return (Double(current.ch - 1) + inCh) / Double(pack.chapters.count)
    }
}
