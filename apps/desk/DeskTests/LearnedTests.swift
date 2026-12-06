import XCTest
@testable import Desk

/// 「学过」的两条:时长累计卷(走查 U-7)与按章长算的门槛(走查 U-16)。
/// 每条测试用自己的临时目录,不碰 App 的真文件;readDays 的文件格式一字不改。
@MainActor
final class LearnedTests: XCTestCase {
    private var dir: URL!

    override func setUp() async throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("desklearned-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }
    override func tearDown() async throws { try? FileManager.default.removeItem(at: dir) }

    private var daysFile: URL { dir.appendingPathComponent("readDays.json") }
    private var totalsFile: URL { dir.appendingPathComponent("readTotals.json") }
    private let src = Src(corpus: "dao", slug: "daodejing", ch: 3)
    private let other = Src(corpus: "dao", slug: "daodejing", ch: 9)

    /// 400 天以前的一条(下一次改动就会被裁掉)。
    private func oldKey(_ s: Src) -> String { "2024-01-01|\(s.corpus)|\(s.slug)|\(s.ch)|aa" }

    private func seedDays(_ map: [String: ReadDay]) throws {
        struct F: Encodable { var v = 1; var days: [String: ReadDay]; var dirty = DirtySet(); var counted: [String: Set<String>] = [:] }
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; e.outputFormatting = [.sortedKeys]
        try e.encode(F(days: map)).write(to: daysFile)
    }

    /// 统计那边每更新一次就把当前合计报给累计卷:这里照同一条路走一遍。
    private func report(_ s: ReadDaysStore, _ t: ReadTotalsStore) {
        t.observe(DayTotals.full(s.days, bookOf: [:]).bySrc)
    }

    // MARK: U-7 累计卷

    /// 裁日之后「学过」仍在:readDays 里那一条没了,累计卷还记着 200 秒。
    func testLearnedSurvivesPrune() throws {
        try seedDays([oldKey(src): ReadDay(sec: 200, n: 1, at: Date(timeIntervalSince1970: 1_704_067_200), c: 50)])
        let t = ReadTotalsStore(file: totalsFile)
        let s = ReadDaysStore(file: daysFile, dev: "aa", totals: t)
        XCTAssertEqual(s.totalSec(src), 200)
        report(s, t)
        XCTAssertEqual(t.sec(src), 200)

        s.addTime(other, sec: 10, final: true, day: Date())      // 这一笔会触发按日裁
        XCTAssertEqual(s.totalSec(src), 0, "老日子那一条已被裁掉")
        report(s, t)
        XCTAssertEqual(t.total(src, now: s.totalSec(src)), 200, "累计卷还在,「学过」不消失")
        XCTAssertGreaterThanOrEqual(t.total(src, now: 0), Stats.learnedCap)

        s.flush(); t.flush()
        XCTAssertEqual(ReadTotalsStore(file: totalsFile).sec(src), 200, "落盘后读得回来")
    }

    /// 重复合并不翻倍:同一条报几遍、云端把裁掉的老键再送回来再裁一次,都只算一次。
    func testRepeatedMergeDoesNotDouble() throws {
        try seedDays([oldKey(src): ReadDay(sec: 200, n: 1, at: Date(timeIntervalSince1970: 1_704_067_200), c: 50)])
        let t = ReadTotalsStore(file: totalsFile)
        let s = ReadDaysStore(file: daysFile, dev: "aa", totals: t)
        for _ in 0..<5 { report(s, t) }
        XCTAssertEqual(t.sec(src), 200)
        s.addTime(other, sec: 10, final: true, day: Date())       // 裁掉老键
        // 云端按并集合并,下一轮同步把老键又送回来;applyRemote 末尾会再裁一次
        s.applyRemote([oldKey(src): ["sec": 200, "n": 1, "at": API.iso(Date(timeIntervalSince1970: 1_704_067_200)), "c": 50]])
        for _ in 0..<5 { report(s, t) }
        XCTAssertEqual(t.sec(src), 200, "送回来几次都只算一次")
    }

    /// 累计卷读不出来(这里用同名目录模拟 I/O 失败):不写盘、不报错,各处照旧按 days 算,days 一条不丢。
    func testHeldTotalsKeepsDays() throws {
        try FileManager.default.createDirectory(at: totalsFile, withIntermediateDirectories: true)
        let t = ReadTotalsStore(file: totalsFile)
        XCTAssertTrue(t.held)
        let s = ReadDaysStore(file: daysFile, dev: "aa", totals: t)
        s.addTime(src, sec: 190, final: true, day: Date())
        report(s, t)
        XCTAssertEqual(s.totalSec(src), 190, "days 照记")
        XCTAssertEqual(t.total(src, now: s.totalSec(src)), 190, "读不出这一卷时就按 days 算")
        t.flush()
        XCTAssertEqual(t.writes, 0, "读不出期间不写盘")
        // 读得出来以后,这期间记下的并进去(逐键取大,不重复累加)
        try FileManager.default.removeItem(at: totalsFile)
        t.retryHeld()
        XCTAssertFalse(t.held)
        XCTAssertEqual(t.sec(src), 190)
    }

    /// 删书连记录一起删:这一卷跟着清掉(不然「学过」在删了记录之后还留着)。
    func testZeroClearsTotals() throws {
        let t = ReadTotalsStore(file: totalsFile)
        let s = ReadDaysStore(file: daysFile, dev: "aa", totals: t)
        s.addTime(src, sec: 200, final: true, day: Date())
        report(s, t)
        XCTAssertEqual(t.sec(src), 200)
        s.zero(corpus: "dao", slug: "daodejing")
        XCTAssertEqual(t.sec(src), 0)
        XCTAssertEqual(t.total(src, now: s.totalSec(src)), 0)
    }

    /// 书包换了版式:这一卷跟着搬到新章号。
    func testRemapMovesTotals() throws {
        let t = ReadTotalsStore(file: totalsFile)
        t.observe(Src(corpus: "db", slug: "x", ch: 2), sec: 150)
        t.remap(corpus: "db", slug: "x") { $0 + 10 }
        XCTAssertEqual(t.sec(Src(corpus: "db", slug: "x", ch: 2)), 0)
        XCTAssertEqual(t.sec(Src(corpus: "db", slug: "x", ch: 12)), 150)
    }

    /// 只增不减:报一个更小的合计不往下改。
    func testObserveOnlyGrows() {
        let t = ReadTotalsStore(file: totalsFile)
        t.observe(src, sec: 120)
        t.observe(src, sec: 60)
        XCTAssertEqual(t.sec(src), 120)
        t.observe(src, sec: 300)
        XCTAssertEqual(t.sec(src), 300)
    }

    /// 坏文件:改名留底(原字节一字不差),主文件重写成能读的。
    func testCorruptTotalsBackedUp() throws {
        let raw = Data("{\"v\":1,\"sec\":{\"dao|daodejing|3\":".utf8)
        try raw.write(to: totalsFile)
        let t = ReadTotalsStore(file: totalsFile)
        XCTAssertEqual(t.sec(src), 0)
        let bk = RecordFile.backups(of: totalsFile)
        XCTAssertEqual(bk.count, 1)
        XCTAssertEqual(try Data(contentsOf: bk[0]), raw)
    }

    // MARK: 「学过」门槛(owner 2026-12-06 定一律 3 分钟)

    /// 不论章长短,门槛都是 180 秒。
    func testLearnedSecFlatThreeMinutes() {
        for n in [0, 40, 225, 300, 900, 5000] {
            XCTAssertEqual(Stats.learnedSec(chars: n), 180, "\(n) 字")
        }
    }

    /// 章末页「再读 N 分钟 / N 秒就算学过」。
    func testToGoWording() {
        XCTAssertEqual(ChapterLearnedTag.toGo(100), "再读 2 分钟就算学过")
        XCTAssertEqual(ChapterLearnedTag.toGo(60), "再读 1 分钟就算学过")
        XCTAssertEqual(ChapterLearnedTag.toGo(40), "再读 40 秒就算学过")
        XCTAssertEqual(ChapterLearnedTag.toGo(0), "再读 1 秒就算学过")
    }

    // MARK: U-7 后半:时长归档(裁掉的老日子折进来,不丢)

    private var archiveFile: URL { dir.appendingPathComponent("readArchive.json") }
    private let oldAt = Date(timeIntervalSince1970: 1_704_067_200)

    /// 裁掉的老日子折进归档:两台设备同一天同一章合成一条,总时长、按天、按章与裁之前一样。
    func testArchiveKeepsTotalsAfterPrune() throws {
        try seedDays([oldKey(src): ReadDay(sec: 200, n: 1, at: oldAt, c: 50),
                      "2024-01-01|dao|daodejing|3|bb": ReadDay(sec: 100, n: 1, at: oldAt, c: 30)])
        let a = ReadArchiveStore(file: archiveFile)
        let s = ReadDaysStore(file: daysFile, dev: "aa", archive: a)
        s.addTime(other, sec: 10, final: true, day: Date())      // 触发按日裁
        XCTAssertNil(s.days[oldKey(src)], "days 里那两条裁掉了")
        XCTAssertEqual(a.rows["2024-01-01|dao|daodejing|3"], .init(sec: 300, c: 80), "两台设备合成一条")
        let t = DayTotals.full(s.days, archive: a.asDays, bookOf: [:])
        XCTAssertEqual(t.bySrc[src], 300)
        XCTAssertEqual(t.perDay["2024-01-01"], Stats.Agg(sec: 300, chars: 80))
        XCTAssertEqual(ReadArchiveStore(file: archiveFile).rows, a.rows, "落盘后读得回来")
    }

    /// 云端整表回传、把裁掉的老键再送回来:早于水位的不收,归档不翻倍。新装的设备第一次拉回来的老日子则折进来。
    func testArchiveResendDoesNotDouble() throws {
        let a = ReadArchiveStore(file: archiveFile)
        let s = ReadDaysStore(file: daysFile, dev: "aa", archive: a)
        let remote: [String: Any] = [oldKey(src): ["sec": 200, "n": 1, "at": API.iso(oldAt), "c": 50]]
        s.applyRemote(remote)                                    // 新设备:云端的老日子折进归档
        XCTAssertEqual(a.rows["2024-01-01|dao|daodejing|3"]?.sec, 200)
        XCTAssertFalse(a.through.isEmpty)
        for _ in 0..<3 { s.applyRemote(remote) }
        s.addTime(other, sec: 10, final: true, day: Date())
        XCTAssertEqual(a.rows["2024-01-01|dao|daodejing|3"]?.sec, 200, "送回来几次都只算一次")
        XCTAssertNil(s.days[oldKey(src)])
    }

    /// 超出 2500 条:从最老的一天起整天裁、整天折进归档;裁前裁后合计逐项相同。
    func testArchiveCapCutsWholeDays() throws {
        var seed: [String: ReadDay] = [:]
        let today = Date()
        for d in 0..<27 {
            let day = ReadDaysStore.day(Stats.add(-d - 1, to: today))
            for ch in 1...100 { seed["\(day)|dao|zhuangzi|\(ch)|aa"] = ReadDay(sec: ch, n: 1, at: oldAt, c: 2 * ch) }
        }
        try seedDays(seed)
        let before = DayTotals.full(seed, bookOf: [:])
        let a = ReadArchiveStore(file: archiveFile)
        let s = ReadDaysStore(file: daysFile, dev: "aa", archive: a)
        s.addTime(other, sec: 10, final: false, day: today)
        XCTAssertLessThanOrEqual(s.days.count, 2500)
        // 留下的每一天都是整天(100 条)
        var perDay: [String: Int] = [:]
        for k in s.days.keys where k.contains("zhuangzi") { perDay[String(k.prefix(10)), default: 0] += 1 }
        XCTAssertTrue(perDay.values.allSatisfy { $0 == 100 })
        XCTAssertEqual(perDay.count, 24)
        var after = DayTotals.full(s.days, archive: a.asDays, bookOf: [:])
        after.add(s.key(other, at: today), ReadDay(sec: 10, n: 0, at: today, c: 0), sign: -1, bookOf: [:])
        XCTAssertEqual(after, before)
    }

    /// 归档本身超上限:最老的整月折成 1 号一条,秒数与字数一个不丢。
    func testArchiveMonthlyCompaction() throws {
        let keep = ReadArchiveStore.maxRows
        ReadArchiveStore.maxRows = 4
        defer { ReadArchiveStore.maxRows = keep }
        let a = ReadArchiveStore(file: archiveFile)
        var removed: [(key: String, day: ReadDay)] = []
        for d in 2...6 { removed.append(("2023-03-0\(d)|dao|daodejing|3|aa", ReadDay(sec: 10, n: 1, at: oldAt, c: 1))) }
        removed.append(("2023-04-02|dao|daodejing|3|aa", ReadDay(sec: 7, n: 1, at: oldAt, c: 1)))
        a.fold(removed, through: "2023-05-01")
        XCTAssertEqual(a.rows["2023-03-01|dao|daodejing|3"], .init(sec: 50, c: 5))
        XCTAssertEqual(a.rows["2023-04-02|dao|daodejing|3"], .init(sec: 7, c: 1), "折到不超就停,四月不动")
        XCTAssertEqual(a.rows.values.reduce(0) { $0 + $1.sec }, 57)
    }

    /// 删书连记录一起删、换账号「不并入」:归档跟着清。
    func testArchiveZeroAndReset() throws {
        try seedDays([oldKey(src): ReadDay(sec: 200, n: 1, at: oldAt, c: 50)])
        let a = ReadArchiveStore(file: archiveFile)
        let s = ReadDaysStore(file: daysFile, dev: "aa", archive: a)
        s.addTime(other, sec: 10, final: true, day: Date())
        XCTAssertFalse(a.rows.isEmpty)
        s.zero(corpus: "dao", slug: "daodejing")
        XCTAssertTrue(a.rows.isEmpty)
        s.resetAll()
        XCTAssertEqual(a.through, "")
    }
}
