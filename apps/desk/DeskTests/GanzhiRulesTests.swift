import XCTest
@testable import Desk

/// 干支规则(GanzhiRules)对拍:夹具由站内 src/features/shared/ganzhi/index.js 算出
/// (scripts/desk/study/derive-ganzhi-fixtures.mjs → DeskTests/Fixtures/ganzhi-fixtures.json),逐项比对。
/// 站内无函数的三样(旺相休囚死、阴阳同生同死的长生、纳音五行)夹具也只用站内函数拼,拼法见夹具 _doc。
final class GanzhiRulesTests: XCTestCase {
    struct Fixture: Decodable {
        struct Gan: Decodable { var char: String; var wuxing: String; var yinyang: String }
        struct Zhi: Decodable { var char: String; var wuxing: String; var yinyang: String; var cangGan: [String] }
        struct Jiazi: Decodable { var index: Int; var ganzhi: String; var nayin: String; var nayinWuxing: String }
        struct Wx: Decodable { var wx: String; var sheng: String; var ke: String; var shengBy: String; var keBy: String }
        struct Rel: Decodable { var a: String; var b: String; var rel: String }
        struct WangMonth: Decodable {
            struct S: Decodable { var wx: String; var state: String }
            var zhi: String; var ling: String; var states: [S]
        }
        struct Shishen: Decodable { var day: String; var other: String; var name: String }
        struct Kind: Decodable { var name: String; var kind: String }
        struct CS: Decodable { var gan: String; var zhi: String; var stage: String }
        struct MG: Decodable { var yearGan: String; var monthZhi: String; var gan: String }
        struct HG: Decodable { var dayGan: String; var hourZhi: String; var gan: String }
        struct HZ: Decodable { var hour: Int; var zhi: String }
        struct Hechong: Decodable {
            struct GH: Decodable { var pair: [String]; var hua: String }
            struct LH: Decodable { var pair: [String]; var hua: String?; var note: String? }
            struct SH: Decodable { var zhi: [String]; var ju: String }
            struct SV: Decodable { var zhi: [String]; var fang: String }
            struct XI: Decodable {
                var zhi: [String]; var name: String; var isSelf: Bool
                enum CodingKeys: String, CodingKey { case zhi, name, isSelf = "self" }
            }
            struct P: Decodable { var a: String; var b: String; var hit: Bool }
            var ganHe: [GH]; var liuhe: [LH]; var sanhe: [SH]; var sanhui: [SV]
            var liuchong: [[String]]; var xing: [XI]; var liuhai: [[String]]
            var isGanHe: [P]; var isLiuhe: [P]; var isChong: [P]; var isHai: [P]
        }
        struct Jie: Decodable { var jie: String; var monthZhi: String }
        struct FindSeg: Decodable {
            struct H: Decodable { var index: Int; var raw: String; var pillars: [String] }
            var ch: Int; var seg: Int; var text: String; var hits: [H]
        }
        struct CaseSeg: Decodable { var ch: Int; var seg: Int; var text: String; var pillars: [String]?; var dayun: [String]? }
        struct ChartCase: Decodable {
            struct Cell: Decodable { var char: String; var wuxing: String; var yinyang: String?; var shishen: String? }
            struct Pillar: Decodable {
                var name: String; var ganzhi: String; var gan: Cell; var zhi: Cell; var cangGan: [Cell]
                var nayin: String; var changsheng: String
            }
            struct Chart: Decodable { var dayGan: String; var dayWuxing: String; var pillars: [Pillar]; var wuxingCount: [String: Int] }
            var book: String; var ch: Int; var seg: Int; var pillars: [String]; var dayun: [String]?; var chart: Chart
        }
        var gan: [Gan]; var zhi: [Zhi]; var jiazi: [Jiazi]; var wuxing: [Wx]; var wuxingRelation: [Rel]
        var wangxiang: [String: [WangMonth]]
        var shishen: [Shishen]; var shishenKind: [Kind]; var changsheng: [String: [CS]]
        var monthGan: [MG]; var hourGan: [HG]; var hourToZhi: [HZ]
        var hechong: Hechong; var jieqi: [Jie]
        var findPillars: [FindSeg]; var caseSegs: [CaseSeg]; var charts: [ChartCase]
    }

    private func fixture() throws -> Fixture {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "ganzhi-fixtures", withExtension: "json"), "夹具没拷进测试包")
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }

    func testBasics() throws {
        let f = try fixture()
        XCTAssertEqual(f.gan.map(\.char), GanzhiRules.gan)
        XCTAssertEqual(f.zhi.map(\.char), GanzhiRules.zhi)
        for g in f.gan {
            XCTAssertEqual(GanzhiRules.ganWuxing(g.char), g.wuxing, "\(g.char) 五行")
            XCTAssertEqual(GanzhiRules.wuxingOf(g.char), g.wuxing, "\(g.char) wuxingOf")
            XCTAssertEqual(GanzhiRules.yinYang(g.char), g.yinyang, "\(g.char) 阴阳")
        }
        for z in f.zhi {
            XCTAssertEqual(GanzhiRules.zhiWuxing(z.char), z.wuxing, "\(z.char) 五行")
            XCTAssertEqual(GanzhiRules.wuxingOf(z.char), z.wuxing, "\(z.char) wuxingOf")
            XCTAssertEqual(GanzhiRules.yinYang(z.char), z.yinyang, "\(z.char) 阴阳")
            XCTAssertEqual(GanzhiRules.cangGan(z.char), z.cangGan, "\(z.char) 藏干")
        }
        XCTAssertEqual(f.jiazi.count, 60)
        for j in f.jiazi {
            XCTAssertEqual(GanzhiRules.jiazi[j.index], j.ganzhi)
            XCTAssertEqual(GanzhiRules.jiaziIndex(j.ganzhi), j.index)
            XCTAssertTrue(GanzhiRules.isValidGanZhi(j.ganzhi))
            XCTAssertEqual(GanzhiRules.nayin(j.ganzhi), j.nayin, "\(j.ganzhi) 纳音")
            XCTAssertEqual(GanzhiRules.nayinWuxing(j.ganzhi), j.nayinWuxing, "\(j.ganzhi) 纳音五行")
        }
        XCTAssertFalse(GanzhiRules.isValidGanZhi("甲丑"))
        XCTAssertNil(GanzhiRules.nayin("甲丑"))
    }

    func testWuxing() throws {
        let f = try fixture()
        for w in f.wuxing {
            XCTAssertEqual(GanzhiRules.shengOf(w.wx), w.sheng)
            XCTAssertEqual(GanzhiRules.keOf(w.wx), w.ke)
            XCTAssertEqual(GanzhiRules.shengBy(w.wx), w.shengBy)
            XCTAssertEqual(GanzhiRules.keBy(w.wx), w.keBy)
        }
        XCTAssertEqual(f.wuxingRelation.count, 25)
        for r in f.wuxingRelation { XCTAssertEqual(GanzhiRules.relation(r.a, r.b)?.rawValue, r.rel, "\(r.a)→\(r.b)") }
        for (key, rule) in [("liuyue", GanzhiRules.LingRule.liuyue), ("siji", .siji)] {
            let months = try XCTUnwrap(f.wangxiang[key])
            XCTAssertEqual(months.count, 12)
            for m in months {
                XCTAssertEqual(GanzhiRules.lingWuxing(monthZhi: m.zhi, rule: rule), m.ling, "\(key) \(m.zhi) 当令")
                for s in m.states { XCTAssertEqual(GanzhiRules.wangxiang(s.wx, monthZhi: m.zhi, rule: rule), s.state, "\(key) \(m.zhi) \(s.wx)") }
            }
        }
    }

    func testShishenAndChangsheng() throws {
        let f = try fixture()
        XCTAssertEqual(f.shishen.count, 100)
        for s in f.shishen { XCTAssertEqual(GanzhiRules.shishen(day: s.day, other: s.other), s.name, "\(s.day) 见 \(s.other)") }
        XCTAssertEqual(f.shishenKind.map(\.name), GanzhiRules.shishenNames)
        for k in f.shishenKind { XCTAssertEqual(GanzhiRules.shishenKind(k.name)?.rawValue, k.kind, k.name) }
        for (key, rule) in [("tongxing", GanzhiRules.ChangshengRule.yangShunYinNi), ("tongsheng", .tongShengTongSi)] {
            let rows = try XCTUnwrap(f.changsheng[key])
            XCTAssertEqual(rows.count, 120)
            for c in rows { XCTAssertEqual(GanzhiRules.changsheng(c.gan, c.zhi, rule: rule), c.stage, "\(key) \(c.gan)\(c.zhi)") }
        }
        for c in f.changsheng["tongxing"]! { XCTAssertEqual(GanzhiRules.changsheng(c.gan, c.zhi), c.stage, "默认 = 站内通行之法") }
    }

    func testDunGan() throws {
        let f = try fixture()
        for m in f.monthGan { XCTAssertEqual(GanzhiRules.monthGan(yearGan: m.yearGan, monthZhi: m.monthZhi), m.gan, "\(m.yearGan)年\(m.monthZhi)月") }
        for h in f.hourGan { XCTAssertEqual(GanzhiRules.hourGan(dayGan: h.dayGan, hourZhi: h.hourZhi), h.gan, "\(h.dayGan)日\(h.hourZhi)时") }
        for h in f.hourToZhi { XCTAssertEqual(GanzhiRules.hourToZhi(h.hour), h.zhi, "\(h.hour) 点") }
        XCTAssertNil(GanzhiRules.hourToZhi(24))
        for j in f.jieqi {
            XCTAssertEqual(GanzhiRules.monthZhi(ofJie: j.jie), j.monthZhi, j.jie)
            XCTAssertEqual(GanzhiRules.jie(ofMonthZhi: j.monthZhi), j.jie, j.monthZhi)
        }
        XCTAssertEqual(GanzhiRules.jieOfMonth, f.jieqi.map(\.jie))
    }

    func testHechong() throws {
        let h = try fixture().hechong
        XCTAssertEqual(GanzhiRules.ganHe.map(\.pair), h.ganHe.map(\.pair))
        XCTAssertEqual(GanzhiRules.ganHe.map(\.hua), h.ganHe.map(\.hua))
        XCTAssertEqual(GanzhiRules.liuhe.map(\.pair), h.liuhe.map(\.pair))
        XCTAssertEqual(GanzhiRules.liuhe.map(\.hua), h.liuhe.map(\.hua))
        XCTAssertEqual(GanzhiRules.liuhe.map(\.note), h.liuhe.map(\.note))
        XCTAssertEqual(GanzhiRules.sanhe.map(\.zhi), h.sanhe.map(\.zhi))
        XCTAssertEqual(GanzhiRules.sanhe.map(\.ju), h.sanhe.map(\.ju))
        XCTAssertEqual(GanzhiRules.sanhui.map(\.zhi), h.sanhui.map(\.zhi))
        XCTAssertEqual(GanzhiRules.sanhui.map(\.fang), h.sanhui.map(\.fang))
        XCTAssertEqual(GanzhiRules.liuchong, h.liuchong)
        XCTAssertEqual(GanzhiRules.xing.map(\.zhi), h.xing.map(\.zhi))
        XCTAssertEqual(GanzhiRules.xing.map(\.name), h.xing.map(\.name))
        XCTAssertEqual(GanzhiRules.xing.map(\.isSelf), h.xing.map(\.isSelf))
        XCTAssertEqual(GanzhiRules.liuhai, h.liuhai)
        for p in h.isGanHe { XCTAssertEqual(GanzhiRules.isGanHe(p.a, p.b), p.hit, "五合 \(p.a)\(p.b)") }
        for p in h.isLiuhe { XCTAssertEqual(GanzhiRules.isLiuhe(p.a, p.b), p.hit, "六合 \(p.a)\(p.b)") }
        for p in h.isChong { XCTAssertEqual(GanzhiRules.isChong(p.a, p.b), p.hit, "六冲 \(p.a)\(p.b)") }
        for p in h.isHai { XCTAssertEqual(GanzhiRules.isHai(p.a, p.b), p.hit, "六害 \(p.a)\(p.b)") }
    }

    func testFindPillarsAndCaseSegs() throws {
        let f = try fixture()
        for s in f.findPillars {
            let got = GanzhiRules.findPillars(s.text)
            XCTAssertEqual(got.map(\.index), s.hits.map(\.index), "真诠 \(s.ch)·\(s.seg) 下标")
            XCTAssertEqual(got.map(\.raw), s.hits.map(\.raw), "真诠 \(s.ch)·\(s.seg) 原串")
            XCTAssertEqual(got.map(\.pillars), s.hits.map(\.pillars), "真诠 \(s.ch)·\(s.seg) 四柱")
        }
        for s in f.caseSegs {
            let got = GanzhiRules.caseSeg(s.text)
            XCTAssertEqual(got?.pillars, s.pillars, "滴天髓 \(s.ch)·\(s.seg) 四柱")
            XCTAssertEqual(got?.dayun, s.dayun, "滴天髓 \(s.ch)·\(s.seg) 大运")
        }
    }

    func testCharts() throws {
        let f = try fixture()
        XCTAssertGreaterThanOrEqual(f.charts.count, 40)
        for c in f.charts {
            let at = "\(c.book) \(c.ch)·\(c.seg) \(c.pillars.joined(separator: " "))"
            let g = try XCTUnwrap(GanzhiRules.analyze(c.pillars, dayun: c.dayun ?? []), at)
            XCTAssertEqual(GanzhiRules.parsePillars(c.pillars.joined(separator: " ")), c.pillars, at)
            XCTAssertEqual(g.dayGan, c.chart.dayGan, at)
            XCTAssertEqual(g.dayWuxing, c.chart.dayWuxing, at)
            XCTAssertEqual(g.wuxingCount, c.chart.wuxingCount, at + " 五行计数")
            XCTAssertEqual(g.dayun, c.dayun ?? [], at + " 大运")
            XCTAssertEqual(g.pillars.count, 4)
            for (p, e) in zip(g.pillars, c.chart.pillars) {
                let w = at + " " + e.name
                XCTAssertEqual(p.name, e.name, w)
                XCTAssertEqual(p.ganzhi, e.ganzhi, w)
                XCTAssertEqual([p.gan.char, p.gan.wuxing, p.gan.yinyang, p.gan.shishen],
                               [e.gan.char, e.gan.wuxing, e.gan.yinyang ?? "", e.gan.shishen ?? ""], w + " 干")
                XCTAssertEqual([p.zhi.char, p.zhi.wuxing, p.zhi.yinyang], [e.zhi.char, e.zhi.wuxing, e.zhi.yinyang ?? ""], w + " 支")
                XCTAssertEqual(p.cangGan.map { [$0.char, $0.wuxing, $0.shishen] }, e.cangGan.map { [$0.char, $0.wuxing, $0.shishen ?? ""] }, w + " 藏干")
                XCTAssertEqual(p.nayin, e.nayin, w + " 纳音")
                XCTAssertEqual(p.changsheng, e.changsheng, w + " 长生")
            }
        }
    }

    func testBadInput() {
        XCTAssertNil(GanzhiRules.ganWuxing("子"))
        XCTAssertNil(GanzhiRules.relation("木", "风"))
        XCTAssertNil(GanzhiRules.shishen(day: "甲", other: "子"))
        XCTAssertNil(GanzhiRules.cangGan("甲"))
        XCTAssertNil(GanzhiRules.changsheng("子", "甲"))
        XCTAssertNil(GanzhiRules.parsePillars("辛卯 丁酉 庚午"))
        XCTAssertNil(GanzhiRules.parsePillars("壬戌 丁未 戊甲 乙卯"), "戊甲不是合法干支(真诠底本原样)")
        XCTAssertNil(GanzhiRules.analyze(["甲子", "乙丑"]))
        XCTAssertNil(GanzhiRules.caseSeg("甲子 乙丑 丙寅"))
        XCTAssertNil(GanzhiRules.monthZhi(ofJie: "雨水"), "中气不定月")
    }
}
