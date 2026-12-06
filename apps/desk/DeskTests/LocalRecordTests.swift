import XCTest
@testable import Desk

/// 本机记录文件的护栏与写盘节奏(走查 U-8 / P-7 / U-11)。每条测试用自己的临时目录,不碰 App 的真文件。
@MainActor
final class LocalRecordTests: XCTestCase {
    private var dir: URL!

    override func setUp() async throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("deskrec-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }
    override func tearDown() async throws { try? FileManager.default.removeItem(at: dir) }

    private static let iso: JSONEncoder = { let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; e.outputFormatting = [.sortedKeys, .prettyPrinted]; return e }()

    private func chapter() -> Chapter {
        Chapter(no: 3, title: "测试章", src: Src(corpus: "dao", slug: "daodejing", ch: 3), kind: nil, gua: nil,
                segs: [Seg(o: "不尚贤，使民不争", t: "不推崇贤才", n: nil, label: nil, line: nil, kind: nil)], yanyi: nil, meta: nil, verse: nil)
    }

    // MARK: 划线

    /// 老格式(带缩进、没有 dirty 字段)原样读。
    func testHighlightsOldFormatReads() throws {
        let f = dir.appendingPathComponent("highlights.json")
        let json = """
        {
          "items" : [
            { "at" : "2026-11-01T08:00:00Z", "book" : "daodejing", "ch" : 3, "color" : 1, "corpus" : "dao", "deleted" : false,
              "end" : 2, "id" : "a1", "layer" : "o", "no" : 3, "note" : "批注", "seg" : 0, "slug" : "daodejing", "start" : 0, "text" : "不尚" }
          ],
          "v" : 1
        }
        """
        try Data(json.utf8).write(to: f)
        let s = HighlightStore(file: f)
        XCTAssertFalse(s.held)
        XCTAssertEqual(s.items.map(\.id), ["a1"])
        XCTAssertEqual(s.items.first?.note, "批注")
        XCTAssertTrue(RecordFile.backups(of: f).isEmpty)
    }

    /// 批量删(删书连记录一起删):几百条只写一次盘,删掉的都留墓碑、都记成要推上云的改动(走查 P-14)。
    func testHighlightsBatchDeleteWritesOnce() throws {
        let f = dir.appendingPathComponent("highlights.json")
        let s = HighlightStore(file: f)
        let ch = chapter()
        for _ in 0..<300 { _ = s.add(book: "daodejing", chapter: ch, pieces: [HLPiece(seg: 0, layer: "o", start: 0, end: 2, text: "不尚")], color: 0) }
        XCTAssertEqual(s.alive(book: "daodejing").count, 300)
        let before = s.writes, v0 = s.version
        s.batch { for h in s.alive(book: "daodejing") { s.delete(h.id) } }
        XCTAssertEqual(s.writes - before, 1, "批量只写一次盘")
        XCTAssertEqual(s.version, v0 + 1)
        XCTAssertTrue(s.alive(book: "daodejing").isEmpty)
        XCTAssertEqual(s.items.filter(\.deleted).count, 300)
        XCTAssertEqual(HighlightStore(file: f).items.filter(\.deleted).count, 300, "盘上那份是删完的样子")
    }

    /// 同步回来的整表:先在后台解好、主线程只并入(走查 P-8),结果与原来逐条边解边并一样;顺带量主线程上那一截的耗时。
    func testRemoteMergePreparsedMatchesAndIsCheaper() throws {
        var hmap: [String: Any] = [:], rmap: [String: Any] = [:]
        let base = Date(timeIntervalSince1970: 1_790_000_000)
        for i in 0..<3000 {
            var r: [String: Any] = ["book": "daodejing", "corpus": "dao", "slug": "daodejing", "ch": i % 81 + 1, "no": i % 81 + 1, "layer": "o",
                                    "seg": i % 7, "start": 0, "end": 2, "text": "不尚", "color": i % 4, "at": API.iso(base.addingTimeInterval(Double(i)))]
            if i % 10 == 0 { r = ["deleted": true, "at": API.iso(base.addingTimeInterval(Double(i)))] }
            hmap["h\(i)"] = r
        }
        for i in 0..<2500 {
            rmap["2026-\(String(format: "%02d", i % 12 + 1))-\(String(format: "%02d", i % 28 + 1))|dao|daodejing|\(i % 81 + 1)|dev\(i)"] =
                ["sec": i % 300, "n": 1, "c": i % 50, "at": API.iso(base.addingTimeInterval(Double(i)))]
        }
        let a = HighlightStore(file: dir.appendingPathComponent("a.json")), b = HighlightStore(file: dir.appendingPathComponent("b.json"))
        var t = Date()
        a.applyRemote(hmap)
        let oldH = Date().timeIntervalSince(t)
        let ph = HighlightStore.parseRemote(hmap)
        t = Date()
        b.applyRemote(parsed: ph)
        let newH = Date().timeIntervalSince(t)
        XCTAssertEqual(Set(a.items.map(\.id)), Set(b.items.map(\.id)))
        XCTAssertEqual(a.items.count, 2700)
        XCTAssertEqual(Dictionary(uniqueKeysWithValues: a.items.map { ($0.id, $0) }), Dictionary(uniqueKeysWithValues: b.items.map { ($0.id, $0) }))

        let ra = ReadDaysStore(file: dir.appendingPathComponent("ra.json"), dev: "00000000000000aa")
        let rb = ReadDaysStore(file: dir.appendingPathComponent("rb.json"), dev: "00000000000000aa")
        t = Date()
        ra.applyRemote(rmap)
        let oldR = Date().timeIntervalSince(t)
        let pr = ReadDaysStore.parseRemote(rmap)
        t = Date()
        rb.applyRemote(parsed: pr)
        let newR = Date().timeIntervalSince(t)
        XCTAssertEqual(ra.days, rb.days)
        print(String(format: "DESKPERF 同步并入(主线程):划线 3000 条 %.1f → %.1f ms;时长 2500 条 %.1f → %.1f ms", oldH * 1000, newH * 1000, oldR * 1000, newR * 1000))
    }

    /// 解不开的文件:改名留底(原字节一字不差),能解的条目救回来,主文件马上写成好的。
    func testHighlightsCorruptIsBackedUpAndSalvaged() throws {
        let f = dir.appendingPathComponent("highlights.json")
        // 第二条缺字段(start)——整份按严格格式解不开,逐条解能救回第一条
        let json = """
        {"v":1,"items":[
          {"id":"good","book":"daodejing","corpus":"dao","slug":"daodejing","ch":3,"no":3,"layer":"o","seg":0,"start":0,"end":2,"text":"不尚","color":0,"at":"2026-11-01T08:00:00Z","deleted":false},
          {"id":"bad","book":"daodejing","corpus":"dao","slug":"daodejing","ch":3,"no":3,"layer":"o","seg":0,"end":2,"text":"不尚","color":0,"at":"2026-11-01T08:00:00Z"}
        ]}
        """
        let raw = Data(json.utf8)
        try raw.write(to: f)
        let s = HighlightStore(file: f)
        XCTAssertEqual(s.items.map(\.id), ["good"])
        let bk = RecordFile.backups(of: f)
        XCTAssertEqual(bk.count, 1)
        XCTAssertEqual(try Data(contentsOf: bk[0]), raw, "留底的是原文件,一字不差")
        // 主文件已重写成能读的
        XCTAssertEqual(HighlightStore(file: f).items.map(\.id), ["good"])
    }

    /// 整个不是 JSON(半截文件):留底,内存为空,但留底份还在。之后的写入不会碰留底份。
    func testHighlightsGarbageNeverOverwritten() throws {
        let f = dir.appendingPathComponent("highlights.json")
        let raw = Data("{\"v\":1,\"items\":[{\"id\":\"x\",\"bo".utf8)
        try raw.write(to: f)
        let s = HighlightStore(file: f)
        XCTAssertTrue(s.items.isEmpty)
        s.add(book: "daodejing", chapter: chapter(), pieces: [HLPiece(seg: 0, layer: "o", start: 0, end: 2, text: "不尚")], color: 0)
        let bk = RecordFile.backups(of: f)
        XCTAssertEqual(bk.count, 1)
        XCTAssertEqual(try Data(contentsOf: bk[0]), raw)
    }

    /// 文件在却读不出(这里用同名目录模拟 I/O 失败):不写盘;读得出以后,把这期间记的并到盘上那份上。
    func testHighlightsHeldMergesLater() throws {
        let f = dir.appendingPathComponent("highlights.json")
        try FileManager.default.createDirectory(at: f, withIntermediateDirectories: true)
        let s = HighlightStore(file: f)
        XCTAssertTrue(s.held)
        let made = s.add(book: "daodejing", chapter: chapter(), pieces: [HLPiece(seg: 0, layer: "o", start: 2, end: 4, text: "使民")], color: 2)
        var isDir: ObjCBool = false
        XCTAssertTrue(FileManager.default.fileExists(atPath: f.path, isDirectory: &isDir) && isDir.boolValue, "读不出期间没写盘")
        // 「设备解锁」:原来那份读得出了
        try FileManager.default.removeItem(at: f)
        let old = Highlight(id: "disk1", book: "daodejing", corpus: "dao", slug: "daodejing", ch: 3, no: 3, layer: "o", seg: 0, start: 0, end: 2,
                            text: "不尚", color: 0, note: nil, at: Date(timeIntervalSince1970: 1_700_000_000))
        struct F: Encodable { var v = 1; var items: [Highlight] }
        try Self.iso.encode(F(items: [old])).write(to: f)
        s.retryHeld()
        XCTAssertFalse(s.held)
        XCTAssertEqual(Set(s.items.map(\.id)), Set(["disk1", made[0].id]))
        XCTAssertEqual(Set(HighlightStore(file: f).items.map(\.id)), Set(["disk1", made[0].id]), "并好后写回盘上")
    }

    // MARK: 时长

    private func store(_ f: URL) -> ReadDaysStore { ReadDaysStore(file: f, dev: "00000000000000aa") }

    /// 老格式(带缩进)原样读;新写的不带缩进,仍是同一份结构。
    func testReadDaysOldFormatReadsAndRoundTrips() throws {
        let f = dir.appendingPathComponent("readDays.json")
        let json = """
        {
          "counted" : { "2026-11-01" : [ "daodejing|3|0" ] },
          "days" : { "2026-11-01|dao|daodejing|3|00000000000000aa" : { "at" : "2026-11-01T08:00:00Z", "c" : 8, "n" : 1, "sec" : 200 } },
          "dirty" : { "counter" : 1, "stamps" : { "2026-11-01|dao|daodejing|3|00000000000000aa" : 1 } },
          "v" : 1
        }
        """
        try Data(json.utf8).write(to: f)
        let s = store(f)
        XCTAssertFalse(s.held)
        XCTAssertEqual(s.days.count, 1)
        XCTAssertEqual(s.days.values.first?.sec, 200)
        XCTAssertEqual(s.dirty.keys.count, 1)
        s.addTime(Src(corpus: "dao", slug: "daodejing", ch: 3), sec: 30, final: true, day: Date())
        s.flush()
        let t = store(f)
        XCTAssertEqual(t.days.count, 2)
        XCTAssertEqual(t.days["2026-11-01|dao|daodejing|3|00000000000000aa"]?.sec, 200)
        let o = try JSONSerialization.jsonObject(with: Data(contentsOf: f)) as? [String: Any]
        XCTAssertEqual(Set(o?.keys.map { $0 } ?? []), Set(["v", "days", "dirty", "counted"]), "文件结构不变")
    }

    func testReadDaysCorruptIsBackedUpAndSalvaged() throws {
        let f = dir.appendingPathComponent("readDays.json")
        let json = """
        {"v":1,"days":{"2026-11-01|dao|daodejing|3|aa":{"sec":200,"n":1,"at":"2026-11-01T08:00:00Z","c":8},
                       "2026-11-02|dao|daodejing|4|aa":{"sec":"坏","n":1,"at":"2026-11-02T08:00:00Z","c":8}},
         "dirty":{"stamps":{},"counter":0},"counted":{}}
        """
        let raw = Data(json.utf8)
        try raw.write(to: f)
        let s = store(f)
        XCTAssertEqual(Array(s.days.keys), ["2026-11-01|dao|daodejing|3|aa"])
        let bk = RecordFile.backups(of: f)
        XCTAssertEqual(bk.count, 1)
        XCTAssertEqual(try Data(contentsOf: bk[0]), raw)
        XCTAssertEqual(store(f).days.count, 1)
    }

    func testReadDaysHeldSumsLater() throws {
        let f = dir.appendingPathComponent("readDays.json")
        try FileManager.default.createDirectory(at: f, withIntermediateDirectories: true)
        let s = store(f)
        XCTAssertTrue(s.held)
        let src = Src(corpus: "dao", slug: "daodejing", ch: 3)
        let now = Date()
        s.addTime(src, sec: 50, final: true, day: now)
        s.flush()
        XCTAssertEqual(s.writes, 0, "读不出期间不写盘")
        try FileManager.default.removeItem(at: f)
        let k = s.key(src, at: now)
        struct F: Encodable { var v = 1; var days: [String: ReadDay]; var dirty = DirtySet(); var counted: [String: Set<String>] = [:] }
        try Self.iso.encode(F(days: [k: ReadDay(sec: 300, n: 2, at: now.addingTimeInterval(-60), c: 40)])).write(to: f)
        s.retryHeld()
        XCTAssertFalse(s.held)
        XCTAssertEqual(s.days[k]?.sec, 350, "盘上 300 + 读不出期间 50")
        XCTAssertEqual(s.days[k]?.n, 3)
        XCTAssertEqual(store(f).days[k]?.sec, 350)
    }

    /// 走查 P-7:这一页的段当天已经计过,不改、不写盘;新段合并写(几次改动一次写)。
    func testReadDaysAddCharsSkipsAndCoalesces() throws {
        let f = dir.appendingPathComponent("readDays.json")
        let s = store(f)
        let src = Src(corpus: "dao", slug: "daodejing", ch: 8)
        s.addChars(src, segs: [(0, 20), (1, 30)])
        s.addChars(src, segs: [(2, 10)])
        XCTAssertEqual(s.writes, 0, "合并写:还没到点")
        XCTAssertTrue(s.pendingWrite)
        s.flush()
        XCTAssertEqual(s.writes, 1)
        let rev = s.rev
        s.addChars(src, segs: [(0, 20), (1, 30)])     // 当天计过的段
        XCTAssertFalse(s.pendingWrite, "计过的段不写盘")
        XCTAssertEqual(s.rev, rev, "也不惊动统计")
        XCTAssertEqual(s.days[s.key(src)]?.c, 60)
        s.flush()
        XCTAssertEqual(store(f).days[s.key(src)]?.c, 60)
    }

    func testReadDaysCoalescedWriteLands() async throws {
        let f = dir.appendingPathComponent("readDays.json")
        let s = store(f)
        let src = Src(corpus: "dao", slug: "daodejing", ch: 8)
        for i in 0..<5 { s.addChars(src, segs: [(i, 10)]) }
        try await Task.sleep(nanoseconds: UInt64((ReadDaysStore.writeDelay + 0.6) * 1_000_000_000))
        XCTAssertEqual(s.writes, 1, "五次改动合成一次写")
        XCTAssertEqual(store(f).days[s.key(src)]?.c, 50)
    }

    // MARK: 统计增量

    /// 按改动流水增量加减,与整体重算逐项相同。
    func testDayTotalsIncrementalMatchesFull() throws {
        let f = dir.appendingPathComponent("readDays.json")
        let s = store(f)
        let bookOf: [Src: String] = [Src(corpus: "dao", slug: "daodejing", ch: 1): "daodejing", Src(corpus: "dao", slug: "daodejing", ch: 2): "daodejing",
                                     Src(corpus: "ru", slug: "lunyu", ch: 1): "lunyu"]
        let srcs = Array(bookOf.keys) + [Src(corpus: "web", slug: "other", ch: 9)]
        _ = s.drainJournal()
        var t = DayTotals.full(s.days, bookOf: bookOf)
        var x: UInt64 = 42
        func rnd(_ n: Int) -> Int { x = x &* 6364136223846793005 &+ 1442695040888963407; return Int((x >> 33) % UInt64(n)) }
        for step in 0..<400 {
            let src = srcs[rnd(srcs.count)]
            let day = Date().addingTimeInterval(-Double(rnd(5)) * 86400)
            switch rnd(4) {
            case 0, 1: s.addTime(src, sec: rnd(300), final: rnd(2) == 0, day: day)
            case 2: s.addChars(src, segs: [(rnd(40), rnd(50))])
            default: if step % 50 == 0 { s.zero(corpus: src.corpus, slug: src.slug) } else { s.addTime(src, sec: 5, final: false, day: day) }
            }
            if step % 7 == 0 {
                let j = try XCTUnwrap(s.drainJournal())
                t.apply(j, bookOf: bookOf)
                XCTAssertEqual(t, DayTotals.full(s.days, bookOf: bookOf), "第 \(step) 步")
            }
        }
        if let j = s.drainJournal() { t.apply(j, bookOf: bookOf) }
        XCTAssertEqual(t, DayTotals.full(s.days, bookOf: bookOf))
        s.flush()
    }

    // MARK: 旧版内容包(U-11)

    func testCorePackNameMatching() {
        XCTAssertTrue(Library.isCorePack("daodejing.f456198f40.json", of: "daodejing"))
        XCTAssertFalse(Library.isCorePack("daodejing.baihua.958f61c9ed.json", of: "daodejing"))
        XCTAssertFalse(Library.isCorePack("daodejing.study.ca787bfd30.json", of: "daodejing"))
        XCTAssertFalse(Library.isCorePack("daodejing.study.json", of: "daodejing"))
        XCTAssertFalse(Library.isCorePack("daodejingx.f456198f40.json", of: "daodejing"))
        XCTAssertFalse(Library.isCorePack("base.fo.json", of: "base"))
        XCTAssertFalse(Library.isCorePack("manifest.json", of: "manifest"))
    }

    func testPruneOldPacksKeepsWantedAndOthers() throws {
        let names = ["sunzi.aaaaaa0001.json", "sunzi.bbbbbb0002.json", "sunzi.cccccc0003.json", "sunzi.baihua.dddddd0004.json",
                     "sunzi.study.json", "sunzibingfa.eeeeee0005.json", "base.bingjia.json", "manifest.json"]
        for n in names { try Data("{}".utf8).write(to: dir.appendingPathComponent(n)) }
        XCTAssertEqual(Library.pruneOldPacks(id: "sunzi", keep: "sunzi.bbbbbb0002.json", in: dir), 2)
        let left = Set(try FileManager.default.contentsOfDirectory(atPath: dir.path))
        XCTAssertEqual(left, Set(["sunzi.bbbbbb0002.json", "sunzi.baihua.dddddd0004.json", "sunzi.study.json", "sunzibingfa.eeeeee0005.json",
                                  "base.bingjia.json", "manifest.json"]))
    }

    /// 清单上的那份还没下好:留最近写下的一份顶着用,其余删。
    func testPruneOldPacksWithoutWantedKeepsNewest() throws {
        let fm = FileManager.default
        for (i, n) in ["lunyu.111111.json", "lunyu.222222.json", "lunyu.333333.json"].enumerated() {
            let u = dir.appendingPathComponent(n)
            try Data("{}".utf8).write(to: u)
            try fm.setAttributes([.modificationDate: Date(timeIntervalSince1970: Double(1_700_000_000 + [10, 30, 20][i]))], ofItemAtPath: u.path)
        }
        XCTAssertEqual(Library.pruneOldPacks(id: "lunyu", keep: "lunyu.999999.json", in: dir), 2)
        XCTAssertEqual(try fm.contentsOfDirectory(atPath: dir.path), ["lunyu.222222.json"])
    }
}
