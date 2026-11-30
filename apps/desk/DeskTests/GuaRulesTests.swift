import XCTest
@testable import Desk

/// 卦与爻位规则(GuaRules)对拍:夹具由站内 transforms.js / positions.js 算出(scripts/authored/desk-study/drafts/yijing-fixtures.json,
/// 拷到 DeskTests/Fixtures/)。64 卦 × 综错互、384 爻逐项比对。
final class GuaRulesTests: XCTestCase {
    struct Fixture: Decodable {
        struct Hex: Decodable { var id: Int; var name: String; var binary: String; var zong: Int; var cuo: Int; var hu: Int }
        struct Line: Decodable {
            var hex: Int; var pos: Int; var yang: Bool; var dangWei: Bool; var deZhong: Bool; var zhongZheng: Bool
            var yingPos: Int; var xianYing: Bool; var chengGang: Bool; var chengYang: Bool; var title: String
        }
        var hexagrams: [Hex]
        var lines: [Line]
    }

    private func fixture() throws -> Fixture {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "yijing-fixtures", withExtension: "json"), "夹具没拷进测试包")
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }

    func testHexagrams() throws {
        let f = try fixture()
        XCTAssertEqual(f.hexagrams.count, 64)
        XCTAssertEqual(GuaRules.order.count, 64)
        for h in f.hexagrams {
            XCTAssertEqual(GuaRules.name(of: h.id), h.name, "卦序 \(h.id)")
            XCTAssertEqual(GuaRules.binary(of: h.id), h.binary, "\(h.name) 卦画")
            XCTAssertEqual(GuaRules.number(of: h.binary), h.id, "\(h.name) 卦画 → 卦序")
            let l = try XCTUnwrap(GuaRules.links(of: h.id), h.name)
            XCTAssertEqual(l.zong, h.zong, "\(h.name) 综")
            XCTAssertEqual(l.cuo, h.cuo, "\(h.name) 错")
            XCTAssertEqual(l.hu, h.hu, "\(h.name) 互")
        }
    }

    func testLines() throws {
        let f = try fixture()
        XCTAssertEqual(f.lines.count, 384)
        for x in f.lines {
            let b = try XCTUnwrap(GuaRules.binary(of: x.hex))
            let p = try XCTUnwrap(GuaRules.analyze(x.pos, b))
            let at = "卦 \(x.hex) 第 \(x.pos) 爻"
            XCTAssertEqual(p.isYang, x.yang, at + " 阴阳")
            XCTAssertEqual(p.dangWei, x.dangWei, at + " 当位")
            XCTAssertEqual(p.deZhong, x.deZhong, at + " 得中")
            XCTAssertEqual(p.zhongZheng, x.zhongZheng, at + " 中正")
            XCTAssertEqual(p.corresPos, x.yingPos, at + " 应位")
            XCTAssertEqual(p.xianYing, x.xianYing, at + " 有应")
            XCTAssertEqual(p.chengGang, x.chengGang, at + " 乘刚")
            XCTAssertEqual(p.chengYang, x.chengYang, at + " 承阳")
            XCTAssertEqual(p.title, x.title, at + " 爻题")
            XCTAssertEqual(GuaRules.position(ofTitle: x.title), x.pos, at + " 爻题 → 爻位")
        }
    }

    /// 按住一爻看之卦:翻转这一位(同站内 getBianGua)。
    func testZhiGua() {
        XCTAssertEqual(GuaRules.zhi(of: 1, pos: 1), 44, "乾初九变 → 姤")
        XCTAssertEqual(GuaRules.zhi(of: 2, pos: 1), 24, "坤初六变 → 复")
        XCTAssertEqual(GuaRules.zhi(of: 11, pos: 3), 19, "泰九三变 → 临")
        XCTAssertEqual(GuaRules.bian("111111", moving: [1, 2]), "001111")
        XCTAssertNil(GuaRules.zhi(of: 1, pos: 7))
        // 一爻变两次回到本卦;六十四卦每一爻变出的都是别的卦
        for n in 1...64 { for pos in 1...6 {
            let z = GuaRules.zhi(of: n, pos: pos)
            XCTAssertNotNil(z); XCTAssertNotEqual(z, n)
            XCTAssertEqual(GuaRules.zhi(of: z!, pos: pos), n)
        } }
    }

    func testBadInput() {
        XCTAssertNil(GuaRules.analyze(0, "111111"))
        XCTAssertNil(GuaRules.analyze(1, "1111"))
        XCTAssertNil(GuaRules.binary(of: 65))
        XCTAssertNil(GuaRules.position(ofTitle: "用九"))
    }
}
