import XCTest
@testable import Desk

/// 六爻走一遍、几本书对着看、百家争鸣(规格 §6.20–§6.22)。
final class AroundTests: XCTestCase {
    private func study(_ extra: String, book: String = "lunyu") throws -> StudyPack {
        try JSONDecoder().decode(StudyPack.self, from: Data("{\"v\":1,\"book\":\"\(book)\",\"shape\":\"dialogue\",\(extra)}".utf8))
    }

    func testCmpDecodesAndFindsBySegment() throws {
        let p = try study(#""cmp":[{"id":"c001","title":"题","kind":"differ","note":"差别","at":[{"book":"lunyu","ch":15,"seg":0,"k":"君子固穷","say":"甲"},{"book":"xunzi","ch":28,"seg":4,"k":"遇不遇者","say":"乙"}]},{"id":"坏的"}]"#)
        XCTAssertEqual(p.cmp.count, 1, "坏的一组跳过,不拖累别的")
        XCTAssertEqual(p.cmps(ch: 15, seg: 0).map(\.id), ["c001"])
        XCTAssertEqual(p.cmps(ch: 15).count, 1)
        XCTAssertTrue(p.cmps(ch: 28).isEmpty, "别的书的章号不算本书的")
        XCTAssertEqual(p.cmpSegs(ch: 15), [0])
        XCTAssertEqual(p.cmp[0].kindName, "说法不合")
        XCTAssertEqual(p.cmp[0].at[1].loc.book, "xunzi")
    }

    func testYaoNeedsSixSteps() throws {
        let step = #"{"now":"处境","k":"原话","seg":3}"#
        func one(_ n: Int, _ ch: Int) -> String { "{\"ch\":\(ch),\"title\":\"题\",\"say\":\"一句\",\"shape\":\"line\",\"steps\":[\(Array(repeating: step, count: n).joined(separator: ","))]}" }
        let p = try study("\"yao\":[\(one(6, 53)),\(one(5, 54))]", book: "yijing")
        XCTAssertEqual(p.yaoWalk(ch: 53)?.isLine, true)
        XCTAssertNil(p.yaoWalk(ch: 54), "不足六爻的不出")
        XCTAssertNil(p.yaoWalk(ch: 1))
    }

    func testCmpEntryRoundTrip() {
        guard case .cmp(let c, let s)? = StudyEntry(StudyEntry.cmp(ch: 15, seg: 0).raw) else { return XCTFail("段尾小签的记号认不回来") }
        XCTAssertEqual(c, 15); XCTAssertEqual(s, 0)
    }

    func testCrossIndex() {
        let j = #"{"v":1,"divisions":[{"key":"xin","title":"心与性"}],"topics":[{"id":"wuwei","title":"无为","division":"xin","question":"问","intra":true,"turns":6,"schools":[{"key":"laozi","label":"老子","stance":"静"}],"at":[["daodejing",37]],"file":"zm/wuwei.1.json","bytes":10},{"id":"坏"}],"cmp":[]}"#
        let p = CrossStore.decode(Data(j.utf8))
        XCTAssertEqual(p?.topics.count, 1)
        XCTAssertEqual(p?.topics[0].at[0].book, "daodejing")
        XCTAssertEqual(p?.topics[0].at[0].ch, 37)
        XCTAssertNil(CrossStore.decode(Data(j.replacingOccurrences(of: "\"v\":1", with: "\"v\":2").utf8)), "版本新于本机认得的,不用")
        XCTAssertNil(CrossStore.decode(nil))
    }

    func testDebateDetail() {
        let j = #"{"v":1,"id":"wuwei","framing":"起","rounds":[{"phase":"立论","turns":[{"school":"laozi","point":"说","quote":"道常无为","label":"《道德经》","at":{"book":"daodejing","ch":37,"seg":0,"k":"道常无为"}},{"school":"zhuangzi","rebut":"laozi","point":"驳"}]}],"coda":"收","terms":[{"t":"无为","g":"讲法"}],"guide":["一段"],"essay":{"title":"长文","blocks":[{"t":"p","x":"正文"}]}}"#
        let d = DebateDetail(Data(j.utf8))
        XCTAssertEqual(d?.rounds.first?.turns.count, 2)
        XCTAssertEqual(d?.rounds[0].turns[0].at?.book, "daodejing")
        XCTAssertEqual(d?.rounds[0].turns[1].rebut, "laozi")
        XCTAssertEqual(d?.terms.count, 1)
        XCTAssertNil(DebateDetail(Data("{}".utf8)))
    }
}
