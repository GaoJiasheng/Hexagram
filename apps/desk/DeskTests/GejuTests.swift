import XCTest
@testable import Desk

/// 取格规则层(MingliGeju)对拍:夹具由站内 src/features/shared/ganzhi/geju.js 算出
/// (scripts/desk/study/derive-geju-fixtures.mjs → DeskTests/Fixtures/geju-fixtures.json):
/// 十干 × 十二月令 × 月令藏干的全部透干组合,逐项比对;格名表、顺逆引文、说明表逐字比对。
final class GejuTests: XCTestCase {
    struct Fixture: Decodable {
        struct C: Decodable { var gan: String; var role: String; var shishen: String; var tou: Bool }
        struct Ge: Decodable { var name: String; var ch: Int; var use: String }
        struct Case: Decodable {
            var dayGan: String; var monthZhi: String; var tou: [String]
            var cang: [C]; var main: String; var reason: String; var jian: [String]
            var ge: Ge; var kind: String; var zaqi: Bool; var lu: Bool; var yangren: Bool; var notes: [String]
        }
        struct N: Decodable { var say: String; var quote: String; var ch: Int; var title: String }
        var cases: [Case]
        var shunNiQuote: [String: String]
        var notes: [String: N]
    }

    private func fixture() throws -> Fixture {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "geju-fixtures", withExtension: "json"), "夹具没拷进测试包")
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }

    func testAllCombinations() throws {
        let f = try fixture()
        XCTAssertEqual(f.cases.count, 700)
        for k in f.cases {
            let tag = "\(k.dayGan)\(k.monthZhi) 透\(k.tou.joined())"
            let r = try XCTUnwrap(MingliGeju.determine(dayGan: k.dayGan, monthZhi: k.monthZhi, tou: k.tou), tag)
            XCTAssertEqual(r.cang.map(\.gan), k.cang.map(\.gan), tag)
            XCTAssertEqual(r.cang.map(\.role), k.cang.map(\.role), tag)
            XCTAssertEqual(r.cang.map(\.shishen), k.cang.map(\.shishen), tag)
            XCTAssertEqual(r.cang.map(\.tou), k.cang.map(\.tou), tag)
            XCTAssertEqual(r.main.gan, k.main, tag)
            XCTAssertEqual(r.reason.rawValue, k.reason, tag)
            XCTAssertEqual(r.jian.map(\.gan), k.jian, tag)
            XCTAssertEqual(r.ge, MingliGeju.Ge(name: k.ge.name, ch: k.ge.ch, use: k.ge.use), tag)
            XCTAssertEqual(r.kind.rawValue, k.kind, tag)
            XCTAssertEqual([r.zaqi, r.lu, r.yangren], [k.zaqi, k.lu, k.yangren], tag)
            XCTAssertEqual(r.notes, k.notes, tag)
        }
    }

    func testQuotesAndNotesVerbatim() throws {
        let f = try fixture()
        XCTAssertEqual(MingliGeju.shunNiQuote, f.shunNiQuote)
        XCTAssertEqual(Set(MingliGeju.notes.keys), Set(f.notes.keys))
        for (k, n) in f.notes {
            let m = try XCTUnwrap(MingliGeju.notes[k])
            XCTAssertEqual(m.say, n.say, k)
            XCTAssertEqual(m.quote, n.quote, k)
            XCTAssertEqual(m.ch, n.ch, k)
            XCTAssertEqual(m.title, n.title, k)
        }
        // 每个格都有一句顺逆引文
        for g in Array(MingliGeju.ge.values) + [MingliGeju.geYangren, MingliGeju.geLujie] { XCTAssertNotNil(MingliGeju.shunNiQuote[g.name], g.name) }
    }

    func testInvalidInput() {
        XCTAssertNil(MingliGeju.determine(dayGan: "子", monthZhi: "寅"))
        XCTAssertNil(MingliGeju.determine(dayGan: "甲", monthZhi: "甲"))
    }
}
