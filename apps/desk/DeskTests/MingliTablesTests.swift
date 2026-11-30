import XCTest
@testable import Desk

/// 概念卡七张小表的表数据(MingliTables):期望值一律直接调引擎,或用站内引擎生成的 Fixtures/ganzhi-fixtures.json,不手写规则表。
final class MingliTablesTests: XCTestCase {
    typealias G = GanzhiRules
    typealias T = MingliTables

    private func fixture() throws -> GanzhiRulesTests.Fixture {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "ganzhi-fixtures", withExtension: "json"))
        return try JSONDecoder().decode(GanzhiRulesTests.Fixture.self, from: Data(contentsOf: url))
    }

    // 1 · 十神表:十格与引擎(及夹具)逐一相等;五类各两格,阴阳同者在前
    func testShishen() throws {
        let f = try fixture()
        for day in G.gan {
            let groups = T.shishen(day: day)
            XCTAssertEqual(groups.map(\.title), ["同我", "我生", "我克", "克我", "生我"])
            let cells = groups.flatMap(\.cells)
            XCTAssertEqual(cells.count, 10)
            XCTAssertEqual(Set(cells.map(\.gan)), Set(G.gan))
            for g in groups {
                XCTAssertEqual(g.cells.count, 2)
                XCTAssertEqual(g.cells.map(\.sameYinYang), [true, false], "\(day) \(g.title)")
                for c in g.cells {
                    XCTAssertEqual(c.name, G.shishen(day: day, other: c.gan))
                    XCTAssertEqual(G.shishenKind(c.name), g.relation)
                    XCTAssertEqual(c.wuxing, G.ganWuxing(c.gan))
                }
            }
            for s in f.shishen where s.day == day {
                XCTAssertEqual(cells.first { $0.gan == s.other }?.name, s.name, "\(day) 见 \(s.other)")
            }
        }
        XCTAssertEqual(T.shishenSentence(day: "甲", other: "庚"), "庚\u{FF1A}金。日主甲属木\u{FF0C}金克木\u{FF0C}同为阳\u{FF0C}所以是七杀。")
    }

    // 2 · 生克环:选一行四条线 = 它生、生它、它克、克它
    func testShengke() throws {
        let f = try fixture()
        XCTAssertEqual(T.allEdges.count, 10)
        for w in f.wuxing {
            let l = T.shengkeLines(w.wx)
            XCTAssertEqual(l.count, 4)
            XCTAssertEqual(l[0], .init(from: w.wx, to: w.sheng, kind: .sheng))
            XCTAssertEqual(l[1], .init(from: w.shengBy, to: w.wx, kind: .sheng))
            XCTAssertEqual(l[2], .init(from: w.wx, to: w.ke, kind: .ke))
            XCTAssertEqual(l[3], .init(from: w.keBy, to: w.wx, kind: .ke))
            XCTAssertTrue(Set(l).isSubset(of: Set(T.allEdges)))
        }
        XCTAssertEqual(T.shengkeLines("木").map(\.text), ["木生火", "水生木", "木克土", "金克木"])
    }

    // 3 · 月令旺相:两说十二月 × 五行与引擎(及夹具)相同;两说只在辰戌丑三月不同(未月两说同为土当令)
    func testYueling() throws {
        let f = try fixture()
        XCTAssertEqual(T.monthOrder.first, "寅")
        XCTAssertEqual(T.monthOrder.count, 12)
        XCTAssertEqual(T.monthName("寅"), "正月")
        XCTAssertEqual(T.monthName("丑"), "十二月")
        for (key, rule) in [("siji", G.LingRule.siji), ("liuyue", .liuyue)] {
            let months = try XCTUnwrap(f.wangxiang[key])
            for m in months {
                let row = T.wangxiang(month: m.zhi, rule: rule)
                XCTAssertEqual(row.map(\.wuxing), G.wuxing)
                for c in row {
                    XCTAssertEqual(c.state, G.wangxiang(c.wuxing, monthZhi: m.zhi, rule: rule))
                    XCTAssertEqual(c.state, m.states.first { $0.wx == c.wuxing }?.state, "\(key) \(m.zhi) \(c.wuxing)")
                }
                XCTAssertEqual(row.filter { $0.state == "旺" }.map(\.wuxing), [m.ling])
            }
        }
        var differ: Set<String> = []
        for z in T.monthOrder where T.wangxiang(month: z, rule: .siji) != T.wangxiang(month: z, rule: .liuyue) { differ.insert(z) }
        XCTAssertEqual(differ, ["辰", "戌", "丑"])
        XCTAssertTrue(differ.isSubset(of: ["辰", "戌", "丑", "未"]))
        XCTAssertEqual(Set(T.monthOrder.filter { T.lingRuleUnstated($0, .liuyue) }), differ)
        XCTAssertFalse(T.monthOrder.contains { T.lingRuleUnstated($0, .siji) })
    }

    // 4 · 十二长生:两说对阳干相同、对阴干不同;与引擎(及夹具)逐格相等
    func testChangsheng() throws {
        let f = try fixture()
        for (key, rule) in [("tongxing", G.ChangshengRule.yangShunYinNi), ("tongsheng", .tongShengTongSi)] {
            let rows = try XCTUnwrap(f.changsheng[key])
            for g in G.gan {
                let row = T.changsheng(g, rule: rule)
                XCTAssertEqual(row.map(\.zhi), G.zhi)
                for c in row { XCTAssertEqual(c.stage, rows.first { $0.gan == g && $0.zhi == c.zhi }?.stage, "\(key) \(g)\(c.zhi)") }
                XCTAssertEqual(Set(row.map(\.stage)).count, 12)
            }
        }
        for (i, g) in G.gan.enumerated() { XCTAssertEqual(T.changshengRulesDiffer(g), i % 2 == 1, g) }
        XCTAssertEqual(T.changshengStart("乙", rule: .yangShunYinNi)?.zhi, "午")
        XCTAssertEqual(T.changshengStart("乙", rule: .yangShunYinNi)?.forward, false)
        XCTAssertEqual(T.changshengStart("乙", rule: .tongShengTongSi)?.zhi, "亥")
        XCTAssertEqual(T.changshengStart("乙", rule: .tongShengTongSi)?.forward, true)
    }

    // 5 · 合冲刑害:每支各关系对称;与夹具的成对判定一致
    func testHechong() throws {
        let f = try fixture()
        for g in G.gan {
            let h = try XCTUnwrap(T.ganHe(g))
            XCTAssertEqual(T.ganHe(h.partner)?.partner, g)
            XCTAssertEqual(T.ganHe(h.partner)?.hua, h.hua)
            XCTAssertEqual(h.hua, f.hechong.ganHe.first { Set($0.pair) == Set([g, h.partner]) }?.hua)
        }
        for z in G.zhi {
            let r = try XCTUnwrap(T.zhiRelations(z))
            if let c = r.chong { XCTAssertEqual(T.zhiRelations(c)?.chong, z, "\(z)冲\(c)"); XCTAssertTrue(G.isChong(z, c)) }
            if let h = r.hai { XCTAssertEqual(T.zhiRelations(h)?.hai, z, "\(z)害\(h)"); XCTAssertTrue(G.isHai(z, h)) }
            if let l = r.liuhe { XCTAssertEqual(T.zhiRelations(l.partner)?.liuhe?.partner, z); XCTAssertTrue(G.isLiuhe(z, l.partner)) }
            for o in r.sanhe?.others ?? [] { XCTAssertTrue(T.zhiRelations(o)?.sanhe?.others.contains(z) == true, "\(z)\(o) 三合") }
            for o in r.sanhui?.others ?? [] { XCTAssertTrue(T.zhiRelations(o)?.sanhui?.others.contains(z) == true, "\(z)\(o) 三会") }
            for o in r.xing?.others ?? [] {
                XCTAssertTrue(T.zhiRelations(o)?.xing?.others.contains(z) == true, "\(z)\(o) 刑")
                XCTAssertEqual(T.zhiRelations(o)?.xing?.name, r.xing?.name)
            }
            XCTAssertNotNil(r.chong); XCTAssertNotNil(r.hai); XCTAssertNotNil(r.liuhe); XCTAssertNotNil(r.sanhe); XCTAssertNotNil(r.sanhui); XCTAssertNotNil(r.xing)
            for z2 in G.zhi where z2 != z {
                XCTAssertEqual(r.chong == z2, f.hechong.isChong.first { Set([$0.a, $0.b]) == Set([z, z2]) }?.hit ?? G.isChong(z, z2))
            }
        }
        // 午未之合引擎无化神,不写
        XCTAssertNil(T.zhiRelations("午")?.liuhe?.hua)
        XCTAssertEqual(T.zhiLines(T.zhiRelations("午")!).first { $0.label == "六合" }?.text, "未")
        XCTAssertEqual(T.zhiRelations("辰")?.xing?.isSelf, true)
        XCTAssertEqual(T.zhiRelations("辰")?.xing?.others, [])
    }

    // 6 · 纳音:三十组、每组两格,与引擎(及夹具)相同;六旬每旬五组
    func testNayin() throws {
        let f = try fixture()
        let gs = T.nayinGroups
        XCTAssertEqual(gs.count, 30)
        for g in gs {
            XCTAssertEqual(g.pair.count, 2)
            for gz in g.pair {
                let j = try XCTUnwrap(f.jiazi.first { $0.ganzhi == gz })
                XCTAssertEqual(j.nayin, g.name)
                XCTAssertEqual(j.nayinWuxing, g.wuxing)
            }
        }
        XCTAssertEqual(gs.flatMap(\.pair), G.jiazi)
        XCTAssertEqual(T.nayinXun.count, 6)
        XCTAssertTrue(T.nayinXun.allSatisfy { $0.count == 5 })
        XCTAssertEqual(T.nayinXun.map { $0[0].pair[0] }, ["甲子", "甲戌", "甲申", "甲午", "甲辰", "甲寅"])
        XCTAssertEqual(gs[0].sentence, "甲子\u{3001}乙丑同纳海中金\u{FF0C}属金。")
    }

    // 7 · 节气月令:十二行(寅起、只列节);五组年干的月干与引擎(及夹具)相同,同组两干相同
    func testJieqi() throws {
        let f = try fixture()
        let rows = T.jieqi()
        XCTAssertEqual(rows.count, 12)
        XCTAssertEqual(rows.map(\.jie), G.jieOfMonth)
        for r in rows {
            XCTAssertNil(r.monthGanzhi)
            XCTAssertEqual(f.jieqi.first { $0.jie == r.jie }?.monthZhi, r.zhi)
        }
        XCTAssertEqual(T.yearGanGroups.count, 5)
        for pair in T.yearGanGroups {
            let a = T.jieqi(yearGan: pair[0]), b = T.jieqi(yearGan: pair[1])
            XCTAssertEqual(a, b, pair.joined())
            for r in a {
                let gz = try XCTUnwrap(r.monthGanzhi)
                XCTAssertEqual(String(gz.suffix(1)), r.zhi)
                XCTAssertEqual(String(gz.prefix(1)), f.monthGan.first { $0.yearGan == pair[0] && $0.monthZhi == r.zhi }?.gan)
            }
        }
        XCTAssertEqual(T.jieqi(yearGan: "甲").first?.monthGanzhi, "丙寅")
    }

    // 初值:卡上的算例 → 小表初值;调试开关不在时为空
    func testSeedFromCalc() {
        XCTAssertEqual(WidgetSeed.from(calc: ["shishen(甲,庚)=七杀"], kind: .shishen).pick, "甲")
        XCTAssertEqual(WidgetSeed.from(calc: ["wangxiang(木,寅)=旺"], kind: .yueling).pick, "寅")
        XCTAssertEqual(WidgetSeed.from(calc: ["changsheng(乙,午)=长生"], kind: .changsheng), WidgetSeed(pick: "乙"))
        XCTAssertEqual(WidgetSeed.from(calc: ["ganhe(甲,己)=土"], kind: .hechong).pick, "甲")
        XCTAssertEqual(WidgetSeed.from(calc: [], kind: .jieqi), WidgetSeed())
        XCTAssertEqual(WidgetSeed(pick: "乙").or(WidgetSeed(pick: "甲", rule: 1)), WidgetSeed(pick: "乙", rule: 1))
    }
}
