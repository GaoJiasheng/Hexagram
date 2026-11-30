import XCTest
@testable import Desk

/// 命例盘(规格 §6.2、§6.3 第 2 条):盘的数据、评语里的字 → 亮哪几格、评语取段、pillars 解码。
/// 夹具 DeskTests/Fixtures/pillar-cases.json 从构建产物裁出(读法包的四柱落点 + 内容包该段起的几段原文),
/// 每例的 expect 由站内引擎 src/features/shared/ganzhi/index.js 的 analyzePillars 算出,不凭记忆写。
@MainActor
final class PillarChartTests: XCTestCase {
    private struct Fixture: Decodable {
        struct Exp: Decodable {
            struct G: Decodable { var char: String; var wuxing: String; var yinyang: String?; var shishen: String? }
            var ganzhi: String; var gan: G; var zhi: G; var cangGan: [G]; var nayin: String
        }
        struct Case: Decodable {
            var book: String
            var spot: StudyPack.PillarSpot
            var spots: [StudyPack.PillarSpot]
            var segs: [String: String]
            var expect: [Exp]
        }
        var cases: [Case]
    }

    private func cases() throws -> [Fixture.Case] {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/pillar-cases.json")
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url)).cases
    }
    private func fixture(_ raw: String) throws -> Fixture.Case { try XCTUnwrap(try cases().first { $0.spot.raw == raw }, "夹具里没有 \(raw)") }
    private func chart(_ raw: String) throws -> PillarCase { try XCTUnwrap(PillarCase(try fixture(raw).spot)) }

    private let c = "\u{FF0C}", k = "\u{FF1A}", f = "\u{FF1B}", d = "\u{3001}"

    // MARK: 盘的数据与站内引擎一致

    func testChartMatchesSiteEngine() throws {
        let all = try cases()
        XCTAssertGreaterThanOrEqual(all.count, 4)
        for fx in all {
            let pc = try XCTUnwrap(PillarCase(fx.spot), fx.spot.raw ?? "")
            for (i, e) in fx.expect.enumerated() {
                let p = pc.chart.pillars[i]
                XCTAssertEqual(p.ganzhi, e.ganzhi)
                XCTAssertEqual(p.gan.char, e.gan.char); XCTAssertEqual(p.gan.wuxing, e.gan.wuxing)
                XCTAssertEqual(p.gan.yinyang, e.gan.yinyang); XCTAssertEqual(p.gan.shishen, e.gan.shishen, "\(fx.spot.raw ?? "") 第\(i)柱十神")
                XCTAssertEqual(p.zhi.char, e.zhi.char); XCTAssertEqual(p.zhi.wuxing, e.zhi.wuxing)
                XCTAssertEqual(p.cangGan.map(\.char), e.cangGan.map(\.char))
                XCTAssertEqual(p.cangGan.map(\.wuxing), e.cangGan.map(\.wuxing))
                XCTAssertEqual(p.cangGan.map(\.shishen), e.cangGan.map { $0.shishen ?? "" }, "\(fx.spot.raw ?? "") 第\(i)柱藏干十神")
                XCTAssertEqual(p.nayin, e.nayin)
            }
        }
    }

    func testDayunSteps() throws {
        let pc = try chart("辛卯 丁酉 庚午 丙子")
        XCTAssertEqual(pc.dayun.map(\.ganzhi), ["丙申", "乙未", "癸巳", "壬辰", "庚寅", "己丑", "戊子", "丁亥"])
        XCTAssertEqual(pc.dayun.first?.shishen, "七杀")       // 丙对庚
        XCTAssertTrue(try chart("庚午、乙酉、甲子、乙亥").dayun.isEmpty)
    }

    // MARK: 字 → 亮哪几格

    func testLightCells() throws {
        let ch = try chart("庚午、乙酉、甲子、乙亥").chart     // 日主甲;午藏丁己,酉藏辛,子藏癸,亥藏壬甲
        let L = PillarLight.cells
        XCTAssertEqual(L("乙", ch), [.gan(1), .gan(3)], "天干字")
        XCTAssertEqual(L("甲", ch), [.gan(2), .cang(3, 1)], "天干字连同藏干")
        XCTAssertEqual(L("子", ch), [.zhi(2)], "地支字")
        XCTAssertEqual(L("丙", ch), [], "盘上没有的字对不上")
        XCTAssertEqual(L("七杀", ch), [.gan(0)])
        XCTAssertEqual(L("偏官", ch), [.gan(0)]); XCTAssertEqual(L("七煞", ch), [.gan(0)])
        XCTAssertEqual(L("伤官", ch), [.cang(0, 0)], "十神名只落在藏干上")
        XCTAssertEqual(L("官杀", ch), [.gan(0), .cang(1, 0)], "统称")
        XCTAssertEqual(L("印绶", ch), [.cang(2, 0), .cang(3, 0)])
        XCTAssertEqual(L("印", ch), [.cang(2, 0), .cang(3, 0)])
        XCTAssertEqual(L("比劫", ch), [.gan(1), .gan(3), .cang(3, 1)], "日柱天干是日主,不算比肩")
        XCTAssertEqual(L("日主", ch), [.gan(2)]); XCTAssertEqual(L("日元", ch), [.gan(2)])
        XCTAssertEqual(L("月令", ch), [.zhi(1)]); XCTAssertEqual(L("提纲", ch), [.zhi(1)])
        XCTAssertEqual(L("时干", ch), [.gan(3)]); XCTAssertEqual(L("年支", ch), [.zhi(0)])
    }

    func testTokens() throws {
        let pc = try chart("庚午、乙酉、甲子、乙亥")
        let t = PillarLight.tokens("两乙合庚\u{FF0C}甲日隔之\u{FF0C}仍作合煞留官", chart: pc.chart)
        XCTAssertEqual(t.map(\.term), ["乙", "庚", "甲"], "煞、官单字不是统称")
        // 长词优先;「自己」的己不算;对不上的(丙)不做成可点
        XCTAssertEqual(PillarLight.tokens("七杀印绶伤官丙自己己", chart: pc.chart).map(\.term), ["七杀", "印绶", "伤官", "己"])
        // skip:四柱那一串不扫
        let s = "如庚午\u{3001}乙酉\u{3001}甲子\u{3001}乙亥\u{FF0C}两乙合庚"
        XCTAssertEqual(PillarLight.tokens(s, chart: pc.chart, skip: [NSRange(location: 1, length: 11)]).map(\.range.location), [14, 16])
        XCTAssertEqual(pc.litAnnouncement([.gan(1), .gan(3)]), "亮起\(k)月干乙\(d)时干乙")
        XCTAssertEqual(pc.cellName(.cang(0, 0)), "年支午中藏丁")
    }

    // MARK: 说明与读屏

    func testExplainAndSpoken() throws {
        let pc = try chart("庚午、乙酉、甲子、乙亥")
        XCTAssertEqual(pc.explain(.gan(0))?.text, "庚\(k)金。日主甲属木\(c)金克木\(c)同为阳\(c)所以是七杀。")
        XCTAssertEqual(pc.explain(.gan(1))?.text, "乙\(k)木。日主甲也属木\(c)同类\(c)一阴一阳\(c)所以是劫财。")
        XCTAssertEqual(pc.explain(.zhi(0))?.text, "午\(k)火。午里藏丁\(d)己\(k)丁是本气\(c)己是中气。")
        XCTAssertEqual(pc.explain(.zhi(2))?.text, "子\(k)水。子里只藏癸\(c)是本气。")
        XCTAssertEqual(pc.explain(.cang(0, 0))?.text, "丁\(k)藏在午里\(c)是本气。丁属火\(f)日主甲属木\(c)木生火\(c)一阴一阳\(c)所以是伤官。")
        XCTAssertEqual(pc.explain(.cang(0, 0))?.terms, ["藏干", "伤官", "十神"])
        XCTAssertEqual(pc.spoken(pillar: 0), "年柱\(k)庚午。天干庚\(c)金\(c)七杀\(f)地支午\(c)火\(c)藏丁\(d)己。纳音路旁土。")
        XCTAssertEqual(pc.spoken(pillar: 2), "日柱\(k)甲子。天干甲\(c)木\(c)日主\(f)地支子\(c)水\(c)藏癸。纳音海中金。")
        // 我方句子里不许有断语词
        let all = (0..<4).flatMap { i in [PillarCell.gan(i), .zhi(i)] + pc.chart.pillars[i].cangGan.indices.map { PillarCell.cang(i, $0) } }
            .compactMap { pc.explain($0)?.text }.joined()
        for w in ["吉", "凶", "贵", "贱", "富", "贫", "旺", "弱", "成格", "破格", "喜", "忌"] { XCTAssertFalse(all.contains(w), "说明里出现了「\(w)」") }
    }

    // MARK: 评语取段

    private func quotes(_ raw: String) throws -> [PillarQuote] {
        let fx = try fixture(raw)
        return PillarQuotes.quotes(fx.spot, spots: fx.spots, text: { fx.segs[String($0)] })
    }

    func testQuoteNextSegments() throws {
        // 滴天髓:那一段只有四柱(连大运);取后面紧跟的一段,下一段又是命例即止
        let q = try quotes("辛卯 丁酉 庚午 丙子")
        XCTAssertEqual(q.map(\.seg), [3, 4])
        XCTAssertEqual(q[0].bold, NSRange(location: 0, length: 11))
        XCTAssertEqual(q[0].skip.first.map(NSMaxRange), ("辛卯 丁酉 庚午 丙子 丙申 乙未 癸巳 壬辰 庚寅 己丑 戊子 丁亥" as NSString).length, "四柱连大运都不做成可点")
        XCTAssertEqual(q[0].k, "辛卯 丁酉 庚午 丙子")
        XCTAssertTrue(q[1].text.hasPrefix("天干庚辛丙丁"))
        XCTAssertNil(q[1].k)
    }

    func testQuoteSameSegment() throws {
        // 子平真诠:同一段里四柱后面的话;上文带到最近的句号
        let q = try quotes("庚午、乙酉、甲子、乙亥")
        XCTAssertEqual(q.count, 1)
        XCTAssertTrue(q[0].text.hasPrefix("如庚午"))
        XCTAssertTrue(q[0].text.hasSuffix("无减福也。"))
        XCTAssertEqual(q[0].bold?.location, 1)
    }

    func testQuoteStopsAtNextCase() throws {
        // 同一段里还有下一处命例:到它为止
        let q = try quotes("壬申、癸丑、己丑、甲戌")
        XCTAssertEqual(q.count, 1)
        XCTAssertTrue(q[0].text.hasSuffix("皆误收格局也。"), q[0].text)
        XCTAssertFalse(q[0].text.contains("己未"))
        let q2 = try quotes("己未、壬申、戊子、庚申")
        XCTAssertTrue(q2[0].text.hasPrefix("如己未"), q2[0].text)
    }

    func testClip() {
        let long = String(repeating: "甲", count: 400)
        let s = PillarQuotes.clip(long)
        XCTAssertTrue(s.hasSuffix("…"))
        XCTAssertEqual(s.count, PillarQuotes.cap + 1)
        XCTAssertEqual(PillarQuotes.clip("短"), "短")
    }

    func testHeadingWhenNoComment() throws {
        // 穷通宝鉴:先论后列四柱,四柱后面没有评语——找同一章里四柱之前最近的小标题(原书卷八「十月庚金」一节,文字取自内容包)
        let segs: [Int: String] = [
            79: "九月庚金\(k)",
            80: "十月庚金\(k)",
            81: "十月庚金\(c)水冷性寒\(c)非丁莫造\(c)非丙不暖。",
            82: "丁甲两透\(c)支无水局\(c)一榜有之。",
            83: "丁亥 辛亥 庚子 壬午",
            84: "壬辰 辛亥 庚辰 丙子",
            85: "十一月庚金\(k)",
        ]
        let spot = StudyPack.PillarSpot(ch: 8, seg: 84, at: 0, raw: "壬辰 辛亥 庚辰 丙子", pillars: ["壬辰", "辛亥", "庚辰", "丙子"], kind: "case")
        let other = StudyPack.PillarSpot(ch: 8, seg: 83, at: 0, raw: "丁亥 辛亥 庚子 壬午", pillars: ["丁亥", "辛亥", "庚子", "壬午"], kind: "case")
        let text: (Int) -> String? = { segs[$0] }
        let q = PillarQuotes.quotes(spot, spots: [other, spot], text: text)
        XCTAssertEqual(q.map(\.seg), [84], "下一段是小标题:不算评语")
        let h = try XCTUnwrap(PillarQuotes.heading(spot, text: text))
        XCTAssertEqual(h.seg, 80, "取最近的那个,不取更上面的「九月庚金」")
        XCTAssertEqual(h.title, "十月庚金")
        // 章首之前没有小标题:不出
        XCTAssertNil(PillarQuotes.heading(StudyPack.PillarSpot(ch: 8, seg: 2, raw: "x", pillars: [], kind: "case"), text: { [0: "论庚金", 1: "庚金带杀\(c)刚健为最。"][$0] }))
        // 长段以冒号收尾的不是小标题
        XCTAssertNil(PillarQuotes.heading(StudyPack.PillarSpot(ch: 1, seg: 1, raw: "x", pillars: [], kind: "case"), text: { [0: "书曰水冷金寒爱丙丁又曰金水伤官要见官\(k)"][$0] }))
    }

    // MARK: 概念卡「一个例」落到命例

    func testEgLandsOnCase() throws {
        let fx = try fixture("辛卯 丁酉 庚午 丙子")
        let json = try JSONSerialization.data(withJSONObject: ["book": "ditiansui", "pillars": try JSONSerialization.jsonObject(with: JSONEncoder().encode(fx.spots.map(Enc.init)))])
        let st = try JSONDecoder().decode(StudyPack.self, from: json)
        let idx = try XCTUnwrap(st.pillars.firstIndex { $0.raw == "辛卯 丁酉 庚午 丙子" })
        let text: (Int) -> String? = { fx.segs[String($0)] }
        XCTAssertEqual(st.pillarCase(at: StudyPack.Loc(ch: 4, seg: 3), text: text), idx, "同一段")
        XCTAssertEqual(st.pillarCase(at: StudyPack.Loc(ch: 4, seg: 4, k: "然五行无土"), text: text), idx, "命例段后面的评语段")
        XCTAssertNil(st.pillarCase(at: StudyPack.Loc(ch: 5, seg: 4), text: text))
    }
    private struct Enc: Encodable {
        var ch: Int, seg: Int, at: Int?, raw: String?, pillars: [String], kind: String?, dayun: [String]?, dayunSeg: Int?
        init(_ s: StudyPack.PillarSpot) { ch = s.ch; seg = s.seg; at = s.at; raw = s.raw; pillars = s.pillars; kind = s.kind; dayun = s.dayun; dayunSeg = s.dayunSeg }
    }

    // MARK: pillars 解码

    func testDecodeLenient() throws {
        let json = """
        {"book":"x","pillars":[
          {"ch":1,"seg":0,"at":0,"raw":"甲子乙丑丙寅丁卯","pillars":["甲子","乙丑","丙寅","丁卯"],"kind":"generic"},
          {"seg":2,"pillars":["庚午","乙酉","甲子","乙亥"],"kind":"case"},
          {"ch":2,"seg":2,"pillars":"庚午","kind":"case"},
          {"ch":3,"seg":1,"raw":"庚午、乙酉、甲子、乙亥","pillars":["庚午","乙酉","甲子","乙亥"],"kind":"case","dayun":["丙戌","丁亥"],"dayunSeg":2},
          {"ch":3,"seg":4,"pillars":["甲丑","乙酉","甲子","乙亥"],"kind":"case"},
          7
        ]}
        """
        let st = try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
        XCTAssertEqual(st.pillars.count, 3, "缺 ch、pillars 不是数组、根本不是对象的三条丢掉")
        XCTAssertNil(st.pillarCase(0), "泛举的不出盘")
        XCTAssertEqual(st.pillarCase(1)?.chart.dayun, ["丙戌", "丁亥"])
        XCTAssertEqual(st.pillars[1].dayunSeg, 2)
        XCTAssertNil(st.pillarCase(2), "不合法的干支不出盘")
        XCTAssertEqual(st.casePillars(ch: 3), [1, 2])
        let none = try JSONDecoder().decode(StudyPack.self, from: Data(#"{"book":"x"}"#.utf8))
        XCTAssertTrue(none.pillars.isEmpty)
        let bad = try JSONDecoder().decode(StudyPack.self, from: Data(#"{"book":"x","pillars":{"a":1}}"#.utf8))
        XCTAssertTrue(bad.pillars.isEmpty)
        XCTAssertEqual(StudyEntry("@pillar:12").map(\.raw), "@pillar:12")
        XCTAssertEqual(StudyEntry.pillar(3).actionName, "命例盘")
    }
}
