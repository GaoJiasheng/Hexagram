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
}
