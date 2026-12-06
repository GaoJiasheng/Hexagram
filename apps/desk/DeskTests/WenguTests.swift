import XCTest
@testable import Desk

/// 「温故」(docs/desk-notes-review-design.md):温习调度表、每日队列、挖空、上文;札记的筛选、分节、导出。
/// 温习状态用临时目录里的 review.json 与独立的 UserDefaults,不碰 App 的真文件。
@MainActor
final class WenguTests: XCTestCase {
    private var dir: URL!
    private var defaults: UserDefaults!
    private let suite = "desk.wengu.tests"

    override func setUp() async throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("deskwengu-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defaults = UserDefaults(suiteName: suite)
        defaults.removePersistentDomain(forName: suite)
    }
    override func tearDown() async throws {
        try? FileManager.default.removeItem(at: dir)
        defaults.removePersistentDomain(forName: suite)
    }

    private var file: URL { dir.appendingPathComponent("review.json") }

    private func h(_ id: String, _ text: String = "上善若水，水善利万物而不争。", layer: String = "o", color: Int = 0, note: String? = nil,
                   book: String = "daodejing", no: Int = 8, seg: Int = 0, at: TimeInterval = 0, deleted: Bool = false) -> Highlight {
        Highlight(id: id, book: book, corpus: "dao", slug: book, ch: no, no: no, layer: layer, seg: seg, start: 0, end: text.count,
                  text: text, color: color, note: note, at: Date(timeIntervalSince1970: 1_700_000_000 + at), deleted: deleted)
    }

    // MARK: 日子

    func testDayMath() {
        XCTAssertEqual(ReviewDay.add(1, to: "2026-12-31"), "2027-01-01")
        XCTAssertEqual(ReviewDay.add(30, to: "2026-02-15"), "2026-03-17")
        XCTAssertEqual(ReviewDay.add(-1, to: "2026-03-01"), "2026-02-28")
        XCTAssertEqual(ReviewDay.between("2026-12-07", "2026-12-14"), 7)
        XCTAssertEqual(ReviewDay.between("2026-12-14", "2026-12-07"), -7)
    }

    // MARK: 调度表(设计稿 §4.2 每一格)

    func testLadderEveryCell() {
        let L = ReviewRule.ladder
        XCTAssertEqual(L, [1, 3, 7, 14, 30, 60, 120])
        for lv in 0..<L.count {
            // 记得:级 +1(封顶),间隔取新级
            let up = min(lv + 1, L.count - 1)
            XCTAssertEqual(ReviewRule.nextLevel(lv, .remembered), up)
            XCTAssertEqual(ReviewRule.interval(from: lv, .remembered), L[up])
            // 模糊:级 −1(不低于 0)
            let down = max(lv - 1, 0)
            XCTAssertEqual(ReviewRule.nextLevel(lv, .fuzzy), down)
            XCTAssertEqual(ReviewRule.interval(from: lv, .fuzzy), L[down])
            // 忘了:回 0,明天
            XCTAssertEqual(ReviewRule.nextLevel(lv, .forgot), 0)
            XCTAssertEqual(ReviewRule.interval(from: lv, .forgot), 1)
        }
    }

    func testAnswerNewCardAndProgression() {
        let t = "2026-12-07"
        var c = ReviewRule.answer(nil, .remembered, today: t)
        XCTAssertEqual(c.level, 1); XCTAssertEqual(c.due, "2026-12-10"); XCTAssertEqual(c.reps, 1); XCTAssertEqual(c.intro, t); XCTAssertEqual(c.last, t)
        c = ReviewRule.answer(c, .remembered, today: "2026-12-10")
        XCTAssertEqual(c.level, 2); XCTAssertEqual(c.due, "2026-12-17")
        c = ReviewRule.answer(c, .fuzzy, today: "2026-12-17")
        XCTAssertEqual(c.level, 1); XCTAssertEqual(c.due, "2026-12-20")
        c = ReviewRule.answer(c, .forgot, today: "2026-12-20")
        XCTAssertEqual(c.level, 0); XCTAssertEqual(c.due, "2026-12-21"); XCTAssertEqual(c.lapses, 1); XCTAssertEqual(c.reps, 4)
        // 新卡忘了 / 模糊都是明天
        XCTAssertEqual(ReviewRule.answer(nil, .forgot, today: t).due, "2026-12-08")
        XCTAssertEqual(ReviewRule.answer(nil, .fuzzy, today: t).due, "2026-12-08")
        // 顶级记得仍是 120 天
        let top = ReviewCard(level: 6, due: t, reps: 9, intro: "2026-01-01")
        XCTAssertEqual(ReviewRule.answer(top, .remembered, today: t).due, ReviewDay.add(120, to: t))
    }

    func testNextLabels() {
        XCTAssertEqual(ReviewRule.nextLabel(nil, .remembered), "3 天后")
        XCTAssertEqual(ReviewRule.nextLabel(nil, .fuzzy), "明天")
        XCTAssertEqual(ReviewRule.nextLabel(ReviewCard(level: 4, due: "", intro: ""), .remembered), "两个月后")
    }

    // MARK: 队列

    func testQueueOrderCapsAndEligibility() {
        let t = "2026-12-07"
        let hs = [h("a", at: 1), h("b", at: 2), h("c", at: 3), h("d", at: 4), h("e", at: 5),
                  h("short", "道"), h("gone", at: 0, deleted: true), h("off", at: 6), h("later", at: 7)]
        let cards: [String: ReviewCard] = [
            "a": ReviewCard(level: 3, due: "2026-12-05", intro: "x"),     // 逾期两天
            "b": ReviewCard(level: 1, due: t, intro: "x"),                // 今天
            "c": ReviewCard(level: 0, due: t, intro: "x"),                // 今天、级更低
            "off": ReviewCard(level: 0, due: "2026-12-01", intro: "x", off: true),
            "later": ReviewCard(level: 2, due: "2026-12-09", intro: "x"),
        ]
        // 到期的:逾期最久在先,同日低级在先;然后新卡新划的先(e、d);「道」一个字不进;删了的、不温的不进
        XCTAssertEqual(ReviewRule.queue(hs, cards: cards, today: t, remaining: 20, newLeft: 5), ["a", "c", "b", "e", "d"])
        // 新卡额度 1
        XCTAssertEqual(ReviewRule.queue(hs, cards: cards, today: t, remaining: 20, newLeft: 1), ["a", "c", "b", "e"])
        // 当天划的第二天起才进
        let made = ReviewDay.local(hs[4].at)
        XCTAssertFalse(ReviewRule.queue(hs, cards: [:], today: made, remaining: 20, newLeft: 20).contains("e"))
        XCTAssertTrue(ReviewRule.queue(hs, cards: [:], today: ReviewDay.add(1, to: made), remaining: 20, newLeft: 20).contains("e"))
        // 总额度 2
        XCTAssertEqual(ReviewRule.queue(hs, cards: cards, today: t, remaining: 2, newLeft: 5), ["a", "c"])
        XCTAssertEqual(ReviewRule.queue(hs, cards: cards, today: t, remaining: 0, newLeft: 5), [])
        // 提前温:一周内到期的旧卡
        XCTAssertEqual(ReviewRule.ahead(hs, cards: cards, today: t), ["later"])
        XCTAssertEqual(ReviewRule.newCap(daily: 20), 5)
        XCTAssertEqual(ReviewRule.newCap(daily: 10), 3)
    }

    func testStoreAnswerLogStreakAndPersistence() {
        let s = ReviewStore(file: file, defaults: defaults)
        XCTAssertEqual(s.daily, 20)
        let hs = [h("a", at: 1), h("b", at: 2)]
        XCTAssertEqual(s.queue(hs, today: "2026-12-07"), ["b", "a"], "新划的先")
        s.answer("a", .remembered, today: "2026-12-07")
        s.answer("b", .forgot, today: "2026-12-07")
        XCTAssertEqual(s.doneToday("2026-12-07"), 2)
        XCTAssertEqual(s.newToday("2026-12-07"), 2)
        XCTAssertEqual(s.queue(hs, today: "2026-12-07"), [], "两条都推后了")
        XCTAssertEqual(s.queue(hs, today: "2026-12-08"), ["b"], "忘了的明天再见")
        XCTAssertEqual(s.status(hs[0], today: "2026-12-07"), "3 天后")
        XCTAssertEqual(s.status(hs[1], today: "2026-12-07"), "明天温")
        // 提前温不占当天额度
        s.answer("a", .remembered, today: "2026-12-08", ahead: true)
        XCTAssertEqual(s.doneToday("2026-12-08"), 0)
        XCTAssertEqual(s.card("a")?.level, 2)
        // 连续天数:今天没温则截至昨天
        XCTAssertEqual(s.streak("2026-12-07"), 1)
        XCTAssertEqual(s.streak("2026-12-08"), 1)
        XCTAssertEqual(s.streak("2026-12-09"), 0)
        // 不温 / 恢复
        s.setOff("b", true, today: "2026-12-08")
        XCTAssertEqual(s.status(hs[1], today: "2026-12-08"), "不温")
        XCTAssertEqual(s.queue(hs, today: "2026-12-08"), [])
        s.setOff("b", false, today: "2026-12-08")
        XCTAssertEqual(s.queue(hs, today: "2026-12-08"), ["b"])
        // 每日上限存本机
        s.setDaily(30)
        XCTAssertEqual(ReviewStore(file: file, defaults: defaults).daily, 30)
        // 落盘读得回来
        let r = ReviewStore(file: file, defaults: defaults)
        XCTAssertEqual(r.card("a")?.level, 2)
        XCTAssertEqual(r.log["2026-12-07"], ReviewDayLog(r: 1, m: 0, f: 1, n: 2))
    }

    func testCorruptFileIsQuarantinedNotOverwritten() throws {
        try Data("{\"v\":1,\"cards\":{\"a\":{\"level\":1}".utf8).write(to: file)
        let s = ReviewStore(file: file, defaults: defaults)
        XCTAssertTrue(s.cards.isEmpty)
        XCTAssertEqual(RecordFile.backups(of: file).count, 1, "坏文件改名留底")
    }

    func testPruneKeepsRecentOrphans() {
        let s = ReviewStore(file: file, defaults: defaults)
        s.answer("old", .remembered, today: "2026-10-01", now: Date(timeIntervalSinceNow: -40 * 86400))
        s.answer("new", .remembered, today: "2026-12-01", now: Date())
        s.answer("kept", .remembered, today: "2026-10-01", now: Date(timeIntervalSinceNow: -40 * 86400))
        s.prune(known: ["kept"])
        XCTAssertNil(s.card("old"), "划线已不在、30 天没动:清掉")
        XCTAssertNotNil(s.card("new"), "30 天内动过的留着(同步可能还没把划线带回来)")
        XCTAssertNotNil(s.card("kept"), "划线还在(含墓碑)的留着")
    }

    // MARK: 卡的样式

    func testModesRotate() {
        XCTAssertEqual(ReviewRule.modes(h("a")), [.cloze, .cue])
        XCTAssertEqual(ReviewRule.modes(h("a", note: "批注")), [.cloze, .cue, .note])
        XCTAssertEqual(ReviewRule.modes(h("a", layer: "t")), [.reread])
        XCTAssertEqual(ReviewRule.modes(h("a", layer: "t", note: "批注")), [.note])
        XCTAssertEqual(ReviewRule.modes(h("a", "道可")), [.reread], "原文不到 4 字只能再读")
        XCTAssertEqual(ReviewRule.mode(h("a", note: "n"), reps: 0), .cloze)
        XCTAssertEqual(ReviewRule.mode(h("a", note: "n"), reps: 1), .cue)
        XCTAssertEqual(ReviewRule.mode(h("a", note: "n"), reps: 2), .note)
        XCTAssertEqual(ReviewRule.mode(h("a", note: "n"), reps: 3), .cloze)
    }

    func testClozeHidesLaterClauseNeverFirst() {
        let s = "上善若水，水善利万物而不争，处众人之所恶。"
        let p0 = ReviewRule.cloze(s, turn: 0)
        XCTAssertEqual(p0.filter(\.hidden).map(\.text), ["水善利万物而不争"])
        XCTAssertEqual(p0.map(\.text).joined(), s, "拼回去一字不差")
        let p1 = ReviewRule.cloze(s, turn: 1)
        XCTAssertEqual(p1.filter(\.hidden).map(\.text), ["处众人之所恶"])
        XCTAssertEqual(ReviewRule.cloze(s, turn: 2).filter(\.hidden).map(\.text), ["水善利万物而不争"], "轮回来")
        // 只有一句:留前三分之一
        let one = ReviewRule.cloze("学而时习之不亦说乎", turn: 0)
        XCTAssertEqual(one.map(\.text), ["学而时", "习之不亦说乎"])
        XCTAssertEqual(one.map(\.hidden), [false, true])
        XCTAssertEqual(ReviewRule.cloze("道", turn: 0), [ClozePiece(text: "道", hidden: false)])
    }

    func testCueContext() {
        let seg = "天下皆知美之为美，斯恶已；皆知善之为善，斯不善已。"
        XCTAssertEqual(ReviewRule.cueContext(seg: seg, start: 13, previous: nil), "天下皆知美之为美，斯恶已；")
        XCTAssertEqual(ReviewRule.cueContext(seg: seg, start: 13, previous: nil, limit: 5), "……，斯恶已；")
        XCTAssertEqual(ReviewRule.cueContext(seg: seg, start: 0, previous: "道可道，非常道。"), "道可道，非常道。", "段首取上一段")
        XCTAssertEqual(ReviewRule.cueContext(seg: seg, start: 0, previous: nil), "")
        XCTAssertEqual(ReviewRule.meaningfulCount("上善，若水。"), 4)
    }

    // MARK: 札记

    private let metas: [String: NoteBookMeta] = ["daodejing": NoteBookMeta(title: "道德经", group: "道"),
                                                 "lunyu": NoteBookMeta(title: "论语", group: "儒")]

    func testFilterCombinations() {
        let hs = [h("1", "上善若水", color: 0, note: "水的三样"),
                  h("2", "学而时习之", color: 1, book: "lunyu", no: 1),
                  h("3", "其译文", layer: "t", color: 2),
                  h("4", "白话一句", layer: "b:1-3", color: 3, note: "好"),
                  h("5", "已删", deleted: true)]
        let meta: (String) -> NoteBookMeta? = { self.metas[$0] }
        func ids(_ f: NotesFilter) -> [String] { NotesQuery.filter(hs, f, meta: meta).map(\.id) }
        XCTAssertEqual(ids(NotesFilter()), ["1", "2", "3", "4"], "删了的不出")
        var f = NotesFilter(); f.onlyNotes = true
        XCTAssertEqual(ids(f), ["1", "4"])
        f = NotesFilter(); f.colors = [1, 2]
        XCTAssertEqual(ids(f), ["2", "3"])
        f = NotesFilter(); f.layer = "b"
        XCTAssertEqual(ids(f), ["4"], "白话含细粒度白话")
        f = NotesFilter(); f.layer = "o"
        XCTAssertEqual(ids(f), ["1", "2"])
        f = NotesFilter(); f.group = "儒"
        XCTAssertEqual(ids(f), ["2"])
        f = NotesFilter(); f.book = "daodejing"; f.onlyNotes = true
        XCTAssertEqual(ids(f), ["1", "4"])
        // 搜索:原字、批注、书名;多个词都要中
        f = NotesFilter(); f.query = "三样"
        XCTAssertEqual(ids(f), ["1"])
        f = NotesFilter(); f.query = "论语"
        XCTAssertEqual(ids(f), ["2"])
        f = NotesFilter(); f.query = "道德经 水"
        XCTAssertEqual(ids(f), ["1"])
        XCTAssertTrue(f.isActive)
        f.clear()
        XCTAssertFalse(f.isActive)
    }

    func testSectionsByTimeAndBook() {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(identifier: "Asia/Shanghai")!
        let now = Date(timeIntervalSince1970: 1_765_080_000)    // 2025-12-07 12:00 +08
        func hAt(_ id: String, daysBack: Double, book: String = "daodejing", no: Int = 1, seg: Int = 0) -> Highlight {
            var x = h(id, book: book, no: no, seg: seg); x.at = now.addingTimeInterval(-daysBack * 86400); return x
        }
        let hs = [hAt("a", daysBack: 0), hAt("b", daysBack: 1, seg: 1), hAt("c", daysBack: 3, seg: 2), hAt("d", daysBack: 40, seg: 3),
                  hAt("e", daysBack: 400, book: "lunyu"), hAt("f", daysBack: 2, book: "lunyu", no: 3), hAt("g", daysBack: 2.5, no: 1, seg: 4)]
        let meta: (String) -> NoteBookMeta? = { self.metas[$0] }
        let t = NotesQuery.sections(hs, sort: .recent, meta: meta, now: now, calendar: cal)
        XCTAssertEqual(t.map(\.title), ["今天", "昨天", "近一周", "10 月", "2024 年 11 月"])
        XCTAssertEqual(t[2].items.map(\.id), ["f", "g", "c"], "节内新的在前")
        let b = NotesQuery.sections(hs, sort: .book, meta: meta, now: now, calendar: cal)
        XCTAssertEqual(b.map(\.title), ["《道德经》", "《论语》"], "最近动过的书在前")
        XCTAssertEqual(b[0].items.map(\.id), ["a", "b", "c", "d", "g"], "按章段")
        XCTAssertEqual(b[1].items.map(\.id), ["e", "f"], "按章")
    }

    func testExportMarkdownAndPlain() {
        let hs = [h("1", "上善若水", note: "水的三样", no: 8), h("2", "学而时习之", book: "lunyu", no: 1), h("3", "道可道", no: 1)]
        let labels = NotesExport.Labels(book: { self.metas[$0]?.title ?? $0 }, chapter: { "第\($0.no)章" }, spot: { _ in "原文 · 第 1 段" })
        let md = NotesExport.markdown(hs, labels: labels, scope: "全部", date: "2026年12月7日")
        XCTAssertTrue(md.hasPrefix("# 温故 · 札记\n\n2026年12月7日导出 · 全部 · 3 条划线 · 1 条批注"))
        // 书按出现先后,章按序号
        let dao = md.range(of: "## 《道德经》")!, lun = md.range(of: "## 《论语》")!
        XCTAssertLessThan(dao.lowerBound, lun.lowerBound)
        XCTAssertLessThan(md.range(of: "### 第1章")!.lowerBound, md.range(of: "### 第8章")!.lowerBound)
        XCTAssertTrue(md.contains("> 上善若水\n\n水的三样\n\n"))
        let plain = NotesExport.plain(hs, labels: labels)
        XCTAssertTrue(plain.contains("《道德经》第8章 · 原文 · 第 1 段\n「上善若水」\n批注\u{FF1A}水的三样"))
        XCTAssertEqual(plain.components(separatedBy: "\n\n").count, 3)
    }

    // MARK: 深链

    func testDeepLinks() {
        let r = WenguRouter()
        XCTAssertTrue(r.handle(URL(string: "guanxiangdesk://wengu")!)); XCTAssertEqual(r.request, .notes)
        XCTAssertTrue(r.handle(URL(string: "guanxiangdesk://wengu/review")!)); XCTAssertEqual(r.request, .review)
        r.request = nil
        XCTAssertFalse(r.handle(URL(string: "guanxiangdesk://auth?code=x")!)); XCTAssertNil(r.request)
        XCTAssertFalse(r.handle(URL(string: "https://hexa.gavin.pub/wengu")!))
    }
}
