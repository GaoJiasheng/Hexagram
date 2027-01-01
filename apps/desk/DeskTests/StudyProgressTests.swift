import XCTest
@testable import Desk

/// 我的书房:「读过」的规则(与网站 src/features/shufang/__tests__/progress.test.js 同一组数)、书单与记号的存取、同步的形状。
@MainActor
final class StudyProgressTests: XCTestCase {
    private var dir: URL!
    override func setUp() async throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("deskshufang-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }
    override func tearDown() async throws { try? FileManager.default.removeItem(at: dir) }
    private let src = Src(corpus: "dao", slug: "daodejing", ch: 3)

    func testNeedSecMatchesWeb() {
        XCTAssertEqual([20, 100, 600, 3000, 6000, 27671].map(StudyRules.needSec), [15, 30, 180, 180, 180, 830])
    }

    func testMeasuredMatchesWeb() {
        func m(_ sec: Int, legacy: Int = 0, ends: Int = 0) -> Double { StudyRules.measured(chars: 100, screens: 1, ReadTally(sec: sec, ends: ends, legacy: legacy)) }
        XCTAssertEqual(m(40), 0, "停够了、没读到末尾")
        XCTAssertEqual(m(40, ends: 1), 1)
        XCTAssertEqual(m(0, legacy: 40), 1, "老记录只看时长")
        XCTAssertEqual(m(20, ends: 1), 0)
        XCTAssertEqual(m(20, legacy: 20), 0, "老的单独不够、新的没到末尾")
        XCTAssertEqual(StudyRules.measured(chars: 1200, screens: 4, ReadTally(sec: 100, p: [1: [95, 1], 2: [5, 1]])), 0.25)
    }

    func testChengMatchesWeb() {
        XCTAssertEqual([0, 0.004, 0.07, 0.1, 0.4, 0.479, 0.999, 1].map(StudyRules.cheng), ["未读", "初展卷", "百之七", "一成", "四成", "四成七", "九成九", "读毕"])
        XCTAssertEqual([0, 0.004, 0.479, 0.999, 1].map(StudyRules.percent), ["0%", "不到 1%", "47%", "99%", "100%"])
    }

    func testSizesBundled() {
        XCTAssertGreaterThanOrEqual(StudySizes.shared.books.count, 90)
        XCTAssertEqual(StudySizes.shared.sizes["dao:daodejing"]?.c.count, 81)
        XCTAssertEqual(StudySizes.shared.books["zhuangzi"]?.count, 3)
        for (id, ks) in StudySizes.shared.books { for k in ks { XCTAssertNotNil(StudySizes.shared.sizes[k], "\(id) \(k)") } }
        XCTAssertNil(StudySizes.shared.chars(Src(corpus: "deskbook", slug: "x", ch: 1)))
    }

    /// 章末记号:新记录带 e;到过章末记 1,再记时间不会退回 0;上云的形状与网站同;网站的分屏记录原样带着。
    func testMarkEndAndWire() {
        let s = ReadDaysStore(file: dir.appendingPathComponent("readDays.json"), dev: "aa")
        s.addTime(src, sec: 20, final: true, day: Date())
        XCTAssertFalse(s.hasEnd(src))
        s.markEnd(src)
        s.addTime(src, sec: 30, final: true, day: Date())
        XCTAssertTrue(s.hasEnd(src))
        let k = s.key(src)
        XCTAssertEqual(s.wire(k)?["e"] as? Int, 1)
        XCTAssertEqual(s.wire(k)?["sec"] as? Int, 50)
        s.applyRemote(["2026-12-30|ru|shijing|3|bb": ["sec": 40, "n": 1, "e": 0, "p": ["1": [30, 1], "2": [10, 0]], "at": API.iso(Date())]])
        XCTAssertEqual(s.days["2026-12-30|ru|shijing|3|bb"]?.p, ["1": [30, 1], "2": [10, 0]])
        // 增量与整体算的结果相同
        var t = DayTotals.full(s.days, bookOf: [:])
        XCTAssertEqual(t.tally[src], ReadTally(sec: 50, ends: 1))
        for (k, e) in s.days { t.add(k, e, sign: -1, bookOf: [:]) }
        XCTAssertEqual(t, DayTotals())
    }

    /// 老文件里没有 e / p:照读,不丢。
    func testOldFileStillReads() throws {
        let f = dir.appendingPathComponent("readDays.json")
        try Data(#"{"v":1,"days":{"2026-12-01|dao|daodejing|3|aa":{"sec":200,"n":1,"at":"2026-12-01T00:00:00Z","c":9}},"dirty":{"stamps":{},"counter":0},"counted":{}}"#.utf8).write(to: f)
        let s = ReadDaysStore(file: f, dev: "aa")
        XCTAssertEqual(s.days["2026-12-01|dao|daodejing|3|aa"]?.sec, 200)
        XCTAssertNil(s.days["2026-12-01|dao|daodejing|3|aa"]?.e)
        XCTAssertTrue(DayTotals.full(s.days, bookOf: [:]).tally.isEmpty)
    }

    /// 小表:落盘读得回来;云端的按时刻新者胜;移出留墓碑。
    func testRecStore() {
        let s = RecStore("t", dir: dir)
        let t0 = Date(timeIntervalSince1970: 1_798_000_000)
        s.put([("dao:daodejing", .init(at: t0)), ("dao|daodejing|3", .init(at: t0, done: true))])
        XCTAssertTrue(s.isOn("dao:daodejing"))
        s.applyRemote(parsed: RecStore.parseRemote(["dao:daodejing": ["deleted": true, "at": API.iso(t0.addingTimeInterval(60))],
                                                   "dao|daodejing|3": ["done": false, "at": API.iso(t0.addingTimeInterval(-60))]]))
        XCTAssertFalse(s.isOn("dao:daodejing"), "云端较新")
        XCTAssertEqual(s.recs["dao|daodejing|3"]?.done, true, "云端较旧,不动")
        XCTAssertEqual(s.wire("dao:daodejing")?["deleted"] as? Bool, true)
        let again = RecStore("t", dir: dir)
        XCTAssertEqual(again.recs.count, 2)
        XCTAssertFalse(again.isOn("dao:daodejing"))
        XCTAssertEqual(again.dirty.keys, s.dirty.keys)
    }

    /// 归档的日子:2027 年前的是老记录(只看时长),之后的不因为归档就变成老记录。
    func testArchivedDaysKeepRule() {
        let a = ReadArchiveStore(file: dir.appendingPathComponent("readArchive.json"))
        a.fold([("2026-12-01|dao|daodejing|3|aa", ReadDay(sec: 50, n: 1, at: Date(), c: 0)),
                ("2027-03-01|dao|daodejing|4|aa", ReadDay(sec: 50, n: 1, at: Date(), c: 0, e: 0))], through: "2027-03-02")
        let t = DayTotals.full([:], archive: a.asDays, bookOf: [:])
        XCTAssertNil(t.tally[src])
        XCTAssertEqual(t.tally[Src(corpus: "dao", slug: "daodejing", ch: 4)], ReadTally(sec: 50))
    }

    func testYijingIsOneBook() {
        XCTAssertEqual(StudyShelf.listKey("yijing:shuogua"), "yijing:hexagrams")
        XCTAssertEqual(StudyShelf.listKey("dao:zhuangzi-neipian"), "dao:zhuangzi-neipian")
    }

    /// 网站上读的导读(章号不是一个数)算进总时长,不归哪一章;首页停留(没有书)不算。
    func testNonChapterTimeCounts() {
        let at = Date()
        var days = ["2027-01-01|dao|daodejing|3|web": ReadDay(sec: 60, n: 1, at: at, c: 0, e: 1),
                    "2027-01-01|dao|daodejing|daodu|web": ReadDay(sec: 100, n: 1, at: at, c: 0)]
        let t = DayTotals.full(days, bookOf: [Src(corpus: "dao", slug: "daodejing", ch: 1): "daodejing"])
        XCTAssertEqual(t.perDay["2027-01-01"]?.sec, 160)
        XCTAssertEqual(t.perBookDay["daodejing"]?["2027-01-01"]?.sec, 100)
        XCTAssertEqual(t.bySrc, [src: 60])
        days["2027-01-01||||web"] = ReadDay(sec: 30, n: 1, at: at, c: 0)
        XCTAssertEqual(DayTotals.full(days, bookOf: [:]).perDay["2027-01-01"]?.sec, 160)
    }

    /// 最近读过:各设备同日同章合成一行,时刻取后读的(网站 readStats.test.js 同)。
    func testRecentReadsMatchesWeb() {
        let now = Date(timeIntervalSince1970: 1_798_800_000)
        let rows = StudyShelf.recentReads([
            "2027-01-01|ru|lunyu|1|a": ReadDay(sec: 600, n: 2, at: now.addingTimeInterval(-900), c: 0),
            "2027-01-01|ru|lunyu|1|b": ReadDay(sec: 60, n: 1, at: now, c: 0),
            "2027-01-01|dao|daodejing|daodu|a": ReadDay(sec: 30, n: 1, at: now.addingTimeInterval(-60), c: 0),
            "2027-01-01||||a": ReadDay(sec: 30, n: 1, at: now, c: 0),
        ])
        XCTAssertEqual(rows.map(\.ch), ["1", "daodu"])
        XCTAssertEqual(rows[0].sec, 660)
        XCTAssertEqual(rows[0].at, now)
    }

    /// 案头一句与网站同一条规矩:书单里的书,按本地日子轮。
    func testQuotesAndScene() {
        let qs = StudyShelf.quotes
        XCTAssertGreaterThan(qs.count, 1000)
        let now = Date(timeIntervalSince1970: 1_798_800_000)
        let day = Int((now.timeIntervalSince1970 + Double(TimeZone.current.secondsFromGMT(for: now))) / 86400)
        let mine = qs.filter { $0.slug == "daodejing" }
        XCTAssertEqual(StudyShelf.lineOfDay(qs, on: { $0 == "dao:daodejing" }, now: now), mine[day % mine.count])
        XCTAssertNil(StudyShelf.lineOfDay(qs, on: { _ in false }))
        XCTAssertEqual([(4, false), (6, false), (12, false), (17, false), (19, false), (12, true)].map { ShufangArt.scene(hour: $0.0, dark: $0.1) }, ["ye", "chen", "zhou", "mu", "ye", "ye"])
        for s in ["chen", "zhou", "mu", "ye"] { XCTAssertNotNil(ShufangArt.image("shufang-\(s)")) }
        XCTAssertNotNil(ShufangArt.image("avatar-crane"))
        for id in StudySizes.shared.books.keys where id != "yijing" { XCTAssertNotNil(ShufangArt.image("art-\(id)"), "\(id) 缺题图:重跑 build-shufang-art.py") }
    }

    /// 网站的收藏与批注:三张表的形状、墓碑、按时刻新者胜、落盘读得回来。
    func testKeptStore() {
        let f = dir.appendingPathComponent("webKept.json")
        let s = KeptStore(file: f)
        let t = Date(timeIntervalSince1970: 1_798_000_000)
        s.applyRemote(parsed: KeptStore.parseRemote("corpusMarks", ["ru:lunyu:1:0": ["corpus": "ru", "slug": "lunyu", "ch": 1, "i": 0, "snippet": "学而时习之", "at": API.iso(t)]])
                      + KeptStore.parseRemote("corpusNotes", ["ru:lunyu:2:3": ["corpus": "ru", "slug": "lunyu", "ch": "2", "i": 3, "text": "记一笔", "snippet": "为政以德", "at": API.iso(t)]])
                      + KeptStore.parseRemote("bookmarks", ["11": ["at": API.iso(t)]]))
        XCTAssertEqual(s.items.count, 3)
        XCTAssertEqual(s.recs["corpusNotes/ru:lunyu:2:3"]?.ch, 2)
        XCTAssertEqual(s.recs["bookmarks/11"]?.slug, "hexagrams")
        s.applyRemote(parsed: KeptStore.parseRemote("corpusMarks", ["ru:lunyu:1:0": ["deleted": true, "at": API.iso(t.addingTimeInterval(5))]]))
        s.applyRemote(parsed: KeptStore.parseRemote("bookmarks", ["11": ["deleted": true, "at": API.iso(t.addingTimeInterval(-5))]]))
        XCTAssertEqual(Set(s.items.map(\.id)), ["corpusNotes/ru:lunyu:2:3", "bookmarks/11"])
        XCTAssertEqual(KeptStore(file: f).recs, s.recs)
    }
}
