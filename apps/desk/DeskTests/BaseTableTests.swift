import XCTest
@testable import Desk

/// 组包的机算小表(规格 §6.7;scripts/desk/base-tables.mjs):宽容解码、卡与表的对应、爻位卡的占辞最长匹配。
final class BaseTableTests: XCTestCase {
    private func decode(_ json: String) throws -> BasePack { try JSONDecoder().decode(BasePack.self, from: Data(json.utf8)) }

    private let json = """
    {"group":"yijing","concepts":{"jx":{"name":"吉凶悔吝","aliases":["吉","悔亡"]},"zc":{"name":"贞字的各种占辞","aliases":["贞吉"]}},
     "tables":[
       {"key":"zhanci","title":"占辞","parts":[{"key":"zhanci","title":"占辞","corner":"套语",
         "cols":[{"key":"gua","title":"卦辞"},{"key":"yao","title":"爻辞"},{"title":"缺键"}],
         "rows":[{"key":"z1","title":"贞吉","concept":"zc"},{"key":"z2","title":"吉","concept":"jx"},{"key":"z3","title":"悔亡","concept":"jx"},{"key":"z4","title":"勿用"},{"title":"缺键"}],
         "cells":{"z1|yao":{"n":25,"items":[{"at":{"book":"yijing","ch":3,"seg":11,"k":"贞吉"},"note":"屯 · 九五"}]},
                  "z2|yao":{"n":1,"items":[{"at":{"ch":1}}]},
                  "z4|yao":{"items":[{"at":{"book":"yijing","ch":1,"seg":3,"k":"勿用"}}]}}}]},
       {"key":"empty","title":"空","parts":[]},
       {"key":"bad","title":"坏","parts":[{"key":"p","cols":[],"rows":[{"key":"r","title":"r"}]}]},
       "不是对象"
     ]}
    """

    func testDecodeLenient() throws {
        let p = try decode(json)
        XCTAssertEqual(p.tables.map(\.key), ["zhanci"], "没有块的表、没有列的块、不是对象的都丢掉")
        let part = try XCTUnwrap(p.table("zhanci")?.parts.first)
        XCTAssertEqual(part.cols.map(\.key), ["gua", "yao"])
        XCTAssertEqual(part.rows.map(\.key), ["z1", "z2", "z3", "z4"])
        XCTAssertEqual(part.cell("z1", "yao")?.n, 25, "n 照实数,items 只列一部分")
        XCTAssertNil(part.cell("z2", "yao"), "落点没有 book 的条目丢掉,丢空了整格丢掉")
        XCTAssertEqual(part.cell("z4", "yao")?.n, 1, "缺 n 按条目数")
        XCTAssertEqual(part.total("z1"), 25)
        XCTAssertEqual(p.table("zhanci")?.summary, "4 套语")
    }

    func testZhanciLongestMatch() throws {
        let p = try decode(json)
        XCTAssertEqual(p.zhanci(in: "屯其膏；小贞吉，大贞凶。").map(\.title), ["贞吉"], "贞吉整个认,不拆出吉")
        XCTAssertEqual(p.zhanci(in: "悔亡，吉。贞吉。").map(\.title), ["悔亡", "吉", "贞吉"], "依次、去重")
        XCTAssertEqual(p.zhanci(in: "潜龙勿用。").map(\.title), ["勿用"])
        XCTAssertTrue(p.zhanci(in: "见龙在田").isEmpty)
        XCTAssertTrue(BasePack(group: "x", concepts: [:]).zhanci(in: "吉").isEmpty, "没有占辞表的组包")
    }

    func testRowsOfConcept() throws {
        let p = try decode(json)
        XCTAssertEqual(p.tableRows(concept: "jx").map(\.row.title), ["吉", "悔亡"])
        let g = ConceptCardPage.groupRows(p.tableRows(concept: "jx"))
        XCTAssertEqual(g.count, 1, "同一张表同一块的几行并成一条")
        XCTAssertEqual(g[0].element.rows.map(\.title), ["吉", "悔亡"])
        XCTAssertTrue(p.tableRows(concept: "nope").isEmpty)
    }

    /// 真产物:build-base 出的 zhongyi / dao / yijing 组包(scripts/.cache/desk-base,不在就跳过)解得开、每张表都在。
    func testBuiltPacksDecode() throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let want = ["zhongyi": ["liujing", "yaofang"], "dao": ["yinyu"], "yijing": ["zhanci"]]
        var seen = 0
        for (g, keys) in want {
            let f = root.appendingPathComponent("scripts/.cache/desk-base/\(g).base.json")
            guard let d = try? Data(contentsOf: f) else { continue }
            seen += 1
            let p = try JSONDecoder().decode(BasePack.self, from: d)
            XCTAssertEqual(p.tables.map(\.key), keys, g)
            for t in p.tables { for part in t.parts { XCTAssertEqual(part.cells.count, part.cells.values.filter { !$0.items.isEmpty }.count) } }
        }
        if seen == 0 { throw XCTSkip("没有 build-base 的产物") }
        if let f = try? Data(contentsOf: root.appendingPathComponent("scripts/.cache/desk-base/yijing.base.json")) {
            let p = try JSONDecoder().decode(BasePack.self, from: f)
            XCTAssertEqual(p.zhanci(in: "屯其膏；小贞吉，大贞凶。").map(\.title), ["贞吉", "贞凶"])
        }
    }
}
