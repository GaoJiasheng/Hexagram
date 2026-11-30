import XCTest
@testable import Desk

/// 骨架按步分开显示(Reader/StepSplit.swift):各步起点、按 (段, 偏移) 判步、插进去的字与正文偏移的互相换算。
/// 换算不依赖界面:InsertMap 只管「正文第几个字 ↔ 排版范围里第几个位置」,ChapterLayout 的划线、选区、页首判步都走它。
final class StepSplitTests: XCTestCase {
    private func step(_ title: String, from: Int, to: Int, k: String? = nil) throws -> StudyPack.Step {
        var d: [String: Any] = ["title": title, "from": from, "to": to]
        if let k { d["k"] = k }
        return try JSONDecoder().decode(StudyPack.Step.self, from: JSONSerialization.data(withJSONObject: d))
    }

    // MARK: 各步起点

    func testNoKMeansNoSplit() throws {
        let steps = [try step("一", from: 0, to: 1), try step("二", from: 2, to: 3)]
        XCTAssertNil(StepStarts(steps: steps) { _ in "甲乙丙" }, "没有带 k 的步:这一章排法不变")
    }

    func testStartsAndIndex() throws {
        let texts = [0: "天下皆知美之为美，斯恶已。皆知善之为善，斯不善已。", 1: "是以圣人处无为之事，行不言之教。"]
        let steps = [try step("美恶", from: 0, to: 0),
                     try step("善不善", from: 0, to: 1, k: "皆知善"),
                     try step("圣人", from: 1, to: 1, k: "行不言")]
        let s = try XCTUnwrap(StepStarts(steps: steps) { texts[$0] })
        XCTAssertEqual(s.starts.map(\.seg), [0, 0, 1])
        XCTAssertEqual(s.starts.map(\.off), [0, 13, 10])
        XCTAssertEqual(s.heads(seg: 0).map(\.step), [0])
        XCTAssertEqual(s.breaks(seg: 0).map(\.step), [1])
        XCTAssertEqual(s.breaks(seg: 1).map(\.step), [2])
        XCTAssertTrue(s.isSplit(seg: 0)); XCTAssertTrue(s.isSplit(seg: 1))
        // 按 (段, 偏移) 判步:同一段里前后两步分得开
        XCTAssertEqual(s.index(seg: 0, off: 0), 0)
        XCTAssertEqual(s.index(seg: 0, off: 12), 0)
        XCTAssertEqual(s.index(seg: 0, off: 13), 1)
        XCTAssertEqual(s.index(seg: 1, off: 0), 1)
        XCTAssertEqual(s.index(seg: 1, off: 9), 1)
        XCTAssertEqual(s.index(seg: 1, off: 10), 2)
        XCTAssertEqual(s.index(seg: 5, off: 0), 2)
    }

    func testFirstOccurrenceAndMissingK() throws {
        let steps = [try step("一", from: 0, to: 0), try step("二", from: 0, to: 0, k: "可"), try step("三", from: 0, to: 0, k: "没有这几个字")]
        let s = try XCTUnwrap(StepStarts(steps: steps) { _ in "乃可捭，乃可阖" })
        XCTAssertEqual(s.starts[1].off, 1, "取第一次出现处")
        XCTAssertEqual(s.starts[2].off, 0, "k 找不到当从段首起(不断开)")
        XCTAssertFalse(s.breaks(seg: 0).contains { $0.step == 2 })
    }

    // MARK: 偏移换算

    /// 原来韵文断行那套(seps:断行符在范围里的位置)的算法,留着与 InsertMap 对照。
    private func oldLocal(_ seps: [Int], _ u: Int, end: Bool) -> Int {
        var shift = 0
        for (j, p) in seps.enumerated() { let b = p - j; if end ? b < u : b <= u { shift += 1 } else { break } }
        return u + shift
    }
    private func oldText(_ seps: [Int], _ loc: Int) -> Int { loc - seps.filter { $0 < loc }.count }

    func testVerseSepsUnchanged() {
        // 正文 20 字,在第 5、9、14 字前各断一行(U+2028):范围里断行符落在 5、10、16
        let seps = [5, 10, 16]
        let m = InsertMap.from(runs: [NSRange(location: 0, length: 23)]) { seps.contains($0) }
        XCTAssertEqual(m.inserts, [.init(at: 5, len: 1), .init(at: 9, len: 1), .init(at: 14, len: 1)])
        for u in 0...20 {
            XCTAssertEqual(m.local(u, end: false), oldLocal(seps, u, end: false), "u=\(u)")
            XCTAssertEqual(m.local(u, end: true), oldLocal(seps, u, end: true), "u=\(u)")
        }
        for loc in 0...23 { XCTAssertEqual(m.text(loc), oldText(seps, loc), "loc=\(loc)") }
    }

    func testBreaksRoundTrip() {
        // 正文 30 字,在第 10、22 字前断开:插进去的一串(换段 + 步名行 + 摊开行)各长 15、8
        let runs = [NSRange(location: 0, length: 10), NSRange(location: 25, length: 12), NSRange(location: 45, length: 8)]
        let m = InsertMap.from(runs: runs) { _ in false }
        XCTAssertEqual(m.inserts, [.init(at: 10, len: 15), .init(at: 22, len: 8)])
        // 正文 → 范围 → 正文,每个位置都回得来
        for u in 0...30 {
            XCTAssertEqual(m.text(m.local(u, end: false)), u, "u=\(u)")
            XCTAssertEqual(m.text(m.local(u, end: true)), u, "u=\(u)")
        }
        // 断开处:区间起点落在下一截开头,区间末端落在上一截末尾(插进去的不算进前一截)
        XCTAssertEqual(m.local(10, end: false), 25)
        XCTAssertEqual(m.local(10, end: true), 10)
        XCTAssertEqual(m.local(22, end: false), 45)
        XCTAssertEqual(m.local(22, end: true), 37)
        // 范围 → 正文:插进去的那一截里的位置都算作断开处
        for loc in 10..<25 { XCTAssertEqual(m.text(loc), 10) }
        for loc in 37..<45 { XCTAssertEqual(m.text(loc), 22) }
        XCTAssertEqual(m.text(53), 30)
        // 跨过断开处的一段划线(正文第 5…15 字):两头换到范围里,中间夹着插进去的 15 个
        XCTAssertEqual(m.local(5, end: false), 5)
        XCTAssertEqual(m.local(15, end: true), 30)
    }

    func testBreaksWithVerseSeps() {
        // 两种插入并存:正文 12 字,第 4 字前断行符,第 8 字前断开(插 6 个)
        let runs = [NSRange(location: 0, length: 9), NSRange(location: 15, length: 4)]
        let m = InsertMap.from(runs: runs) { $0 == 4 }
        XCTAssertEqual(m.inserts, [.init(at: 4, len: 1), .init(at: 8, len: 6)])
        for u in 0...12 { XCTAssertEqual(m.text(m.local(u, end: false)), u) }
        XCTAssertEqual(m.local(8, end: false), 15)
        XCTAssertEqual(m.local(12, end: true), 19)
    }

    // MARK: 试验包(DeskUITests/Fixtures/guiguzi.stepk.study.json)对着内置的鬼谷子内容包

    func testFixtureAgainstBundledPack() throws {
        let fixture = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("DeskUITests/Fixtures/guiguzi.stepk.study.json")
        let study = try JSONDecoder().decode(StudyPack.self, from: Data(contentsOf: fixture))
        let dir = try XCTUnwrap(Bundle.main.url(forResource: "BundledPacks", withExtension: nil), "App 里没有内置内容包")
        struct M: Decodable { struct B: Decodable { var id: String; var file: String }; var books: [B] }
        let m = try JSONDecoder().decode(M.self, from: Data(contentsOf: dir.appendingPathComponent("manifest.json")))
        let f = try XCTUnwrap(m.books.first { $0.id == "guiguzi" }?.file)
        let pack = try JSONDecoder().decode(BookPack.self, from: Data(contentsOf: dir.appendingPathComponent(f)))
        for (no, breaks) in [(1, 4), (12, 2)] {
            let c = pack.chapters[no - 1]
            let sk = try XCTUnwrap(study.skeleton(ch: no))
            let s = try XCTUnwrap(StepStarts(steps: sk.steps) { c.segs.indices.contains($0) ? c.segs[$0].o : nil })
            XCTAssertEqual(s.starts.filter { $0.off > 0 }.count, breaks, "第 \(no) 篇断开处")
            for st in s.starts where st.off > 0 {
                let o = c.segs[st.seg].o as NSString
                XCTAssertEqual(o.substring(from: st.off).hasPrefix(sk.steps[st.step].k!), true)
                XCTAssertEqual(s.index(seg: st.seg, off: st.off), st.step)
                XCTAssertEqual(s.index(seg: st.seg, off: st.off - 1), st.step - 1)
            }
        }
        // 列举落点仍是原来的段(at 不受 k 影响):自测「列举接答」、摊开表照旧取得到
        XCTAssertEqual(study.spreadGroups(ch: 1)[0]?.map(\.step), [0, 3, 3, 3])
        XCTAssertEqual(study.spreadGroups(ch: 12)[0]?.map(\.step), [1, 2])
    }
}
