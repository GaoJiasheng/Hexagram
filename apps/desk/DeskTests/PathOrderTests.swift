import XCTest
@testable import Desk

/// 筛读路径的次序(与网站 4bb10f61 同口径):手排的路径(items)保留作者给的次序,上一处 / 下一处按路径次序走;
/// 规则路径(汇读、层、说话人……)照旧按章号。
@MainActor
final class PathOrderTests: XCTestCase {

    private func pack(_ paths: String) throws -> StudyPack {
        let json = #"{"book":"t","v":1,"paths":"# + paths + #","sets":{"s:1":{"kind":"theme","name":"组","items":[{"at":{"ch":5,"seg":0}},{"at":{"ch":2,"seg":1}},{"at":{"ch":5,"seg":1}}]}}}"#
        return try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
    }

    /// 帛书的次序:德经(4–6)在前、道经(1–3)在后——第 6 章之后是第 1 章,第 4 章之前没有。
    func testManualOrderKept() throws {
        let s = try pack(#"[{"key":"boshu","title":"帛书的次序","items":[{"ch":4},{"ch":5},{"ch":6},{"ch":1},{"ch":2},{"ch":3}]}]"#)
        let plan = s.plan(try XCTUnwrap(s.path("boshu")), chapters: 6) { _ in 3 }
        XCTAssertEqual(plan.order, [4, 5, 6, 1, 2, 3])
        XCTAssertTrue(plan.isOrdered)
        XCTAssertEqual(plan.next(after: 6), 1, "第六章之后照路径走到第一章")
        XCTAssertNil(plan.next(after: 3), "路径最后一处之后没有下一处")
        XCTAssertNil(plan.prev(before: 4), "起点之前没有上一处")
        XCTAssertEqual(plan.prev(before: 1), 6)
        XCTAssertEqual(plan.position(4), 1)
        XCTAssertEqual(plan.position(2), 5)
        XCTAssertEqual(plan.landing(from: 2), 2, "在路径上就停在原章")
    }

    /// 「先读四篇」7、8、2、4:不在路径上的章(无从定位)退回按章号找最近的前后一处;落脚找章号不小于它的第一处,没有回起点。
    func testOffPathFallsBackByNumber() throws {
        let s = try pack(#"[{"key":"first4","title":"先读四篇","items":[{"ch":7},{"ch":8},{"ch":2},{"ch":4},{"ch":7,"seg":1}]}]"#)
        let plan = s.plan(try XCTUnwrap(s.path("first4")), chapters: 9) { _ in 3 }
        XCTAssertEqual(plan.order, [7, 8, 2, 4], "重复的章只取第一次出现的位置")
        XCTAssertEqual(plan.next(after: 8), 2)
        XCTAssertEqual(plan.next(after: 4), nil)
        XCTAssertEqual(plan.next(after: 5), 7, "第五章不在路径上:按路径次序找第一处章号大于它的")
        XCTAssertEqual(plan.prev(before: 5), 4)
        XCTAssertEqual(plan.landing(from: 5), 7)
        XCTAssertEqual(plan.landing(from: 9), 7, "后面再没有就回到起点")
        XCTAssertNil(plan.position(5))
    }

    /// 升序的手排路径与规则路径(汇读组)不注「按此序」,次序按章号。
    func testRulePathsSortedByNumber() throws {
        let s = try pack(#"[{"key":"asc","title":"升序","items":[{"ch":1},{"ch":3}]},{"key":"grp","title":"组","set":"s:1"}]"#)
        let asc = s.plan(try XCTUnwrap(s.path("asc")), chapters: 6) { _ in 3 }
        XCTAssertFalse(asc.isOrdered)
        XCTAssertEqual(asc.next(after: 1), 3)
        let grp = s.plan(try XCTUnwrap(s.path("grp")), chapters: 6) { _ in 3 }
        XCTAssertEqual(grp.order, [2, 5], "汇读的落点先 5 后 2,路径照章号排")
        XCTAssertFalse(grp.isOrdered)
        XCTAssertEqual(grp.prev(before: 5), 2)
    }

    /// 落点段号越界(此段不存在)的章不算在路径上,也不进次序。
    func testOutOfRangeSegSkipped() throws {
        let s = try pack(#"[{"key":"x","title":"x","items":[{"ch":3,"seg":9},{"ch":2,"seg":0},{"ch":1}]}]"#)
        let plan = s.plan(try XCTUnwrap(s.path("x")), chapters: 4) { _ in 3 }
        XCTAssertEqual(plan.order, [2, 1])
        XCTAssertTrue(plan.isOrdered)
    }
}
