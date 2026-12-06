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

    // MARK: U-16 按章长算的门槛

    /// 长章照旧 3 分钟,短章按它本来多长算(每分钟 300 字),下限 45 秒、上限 180 秒。
    func testLearnedSecByChars() {
        XCTAssertEqual(Stats.learnedSec(chars: 0), 180, "算不出字数的按上限")
        XCTAssertEqual(Stats.learnedSec(chars: 40), 45, "四十来字的短章:下限 45 秒")
        XCTAssertEqual(Stats.learnedSec(chars: 224), 45, "边界之下仍是 45 秒")
        XCTAssertEqual(Stats.learnedSec(chars: 225), 45, "225 字正好 45 秒")
        XCTAssertEqual(Stats.learnedSec(chars: 300), 60, "一分钟 300 字")
        XCTAssertEqual(Stats.learnedSec(chars: 600), 120)
        XCTAssertEqual(Stats.learnedSec(chars: 900), 180, "900 字正好到上限")
        XCTAssertEqual(Stats.learnedSec(chars: 5000), 180, "长章不超过 3 分钟")
        // 门槛一律落在 45…180 之间
        for n in stride(from: 0, through: 4000, by: 7) {
            let v = Stats.learnedSec(chars: n)
            XCTAssertTrue((Stats.learnedFloor...Stats.learnedCap).contains(v), "\(n) 字 → \(v)")
        }
    }

    /// 章末页「再读 N 分钟 / N 秒就算学过」。
    func testToGoWording() {
        XCTAssertEqual(ChapterLearnedTag.toGo(100), "再读 2 分钟就算学过")
        XCTAssertEqual(ChapterLearnedTag.toGo(60), "再读 1 分钟就算学过")
        XCTAssertEqual(ChapterLearnedTag.toGo(40), "再读 40 秒就算学过")
        XCTAssertEqual(ChapterLearnedTag.toGo(0), "再读 1 秒就算学过")
    }
}
