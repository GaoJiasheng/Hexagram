import XCTest
@testable import Desk

/// 观数组第 5 批后半:《命理探原》起例(QiliRules)与《神峰通考》三种声音(StudyPack.voiceSpans)。
/// 夹具 DeskTests/Fixtures/qili-fixtures.json 由 scripts/desk/study/derive-qili-fixtures.mjs 出:书中 31 例(书里给的数与写出的结果)、
/// 例与规则所在段原文、站内 monthGan / hourGan 全表、lunar-javascript 八字取样(胎元、胎息、命宫)、神峰几段的机算 says。
final class QiliRulesTests: XCTestCase {
    typealias Q = QiliRules

    struct Fixture: Decodable {
        struct Site: Decodable { var monthGan: [String: [String]]; var hourGan: [String: [String]] }
        struct Row: Decodable { var year: String; var month: String; var day: String; var time: String; var taiyuan: String; var taixi: String; var minggong: String }
        struct Voice: Decodable { var ch: Int; var seg: Int; var o: String; var says: [StudyPack.Say] }
        var demos: [StudyPack.Qili.Demo]
        var texts: [String: String]
        var site: Site
        var lunar: [Row]
        var voices: [Voice]
    }
    private static let fx: Fixture = {
        let url = Bundle(for: QiliRulesTests.self).url(forResource: "qili-fixtures", withExtension: "json")!
        return try! JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }()
    private func text(_ ch: Int, _ seg: Int) -> String? { Self.fx.texts["\(ch):\(seg)"] }

    // MARK: 书中的例

    func testEveryBookExampleReproduces() {
        let f = Self.fx
        XCTAssertEqual(f.demos.map(\.key), ["nian", "yue", "ri", "shi", "dayun", "minggong", "xiaoxian", "taiyuan", "xi", "bian", "xiaoyun"])
        var n = 0
        for d in f.demos {
            for e in d.exs {
                n += 1
                XCTAssertEqual(Q.compute(d.key, e), e.out, "\(d.key) · \(e.title)")
                XCTAssertTrue(text(d.ch, e.seg)?.contains(e.k) ?? false, "\(d.key) · \(e.k)")
                switch e.out {
                case .one(let s): XCTAssertTrue(e.k.contains(s), e.k)
                case .list(let a): for s in a { XCTAssertTrue(e.k.contains(s), e.k) }
                case .dayun(let qi, let yun):
                    XCTAssertTrue(e.qk?.contains(qi) ?? false, qi)
                    for s in yun { XCTAssertTrue(e.yk?.contains(s) ?? false, s) }
                }
            }
            for r in d.rules { XCTAssertTrue(text(d.ch, r.seg)?.contains(r.k) ?? false, "\(d.key) 规则 \(r.k)") }
            if let x = d.xin { XCTAssertTrue(text(x.ch, x.seg)?.contains(x.k) ?? false, "\(d.key) 心算") }
        }
        XCTAssertEqual(n, 31)
    }

    func testDayunAgesMatchBookColumns() {
        // 原书列式:起运十岁「初十 二十 ……」,一岁「初一 十一 廿一 卅一 四一……」
        let d = Self.fx.demos.first { $0.key == "dayun" }!
        for e in d.exs {
            guard let days = e.input.days, let shi = e.input.shi, let yk = e.yk else { XCTFail("缺数"); continue }
            let q = Q.qiyun(days: days, shi: shi)
            for a in Q.dayunAges(start: q.years) { XCTAssertTrue(yk.contains(a), "\(a) 不在「\(yk)」") }
        }
        XCTAssertEqual(Q.qiyun(days: 0, shi: 5).text, "一岁欠三百一十天")
        XCTAssertEqual(Q.qiyun(days: 9, shi: 0).text, "三岁")
        XCTAssertEqual(Q.zhNum(310), "三百一十")
    }

    // MARK: 书里两法互证

    func testPalmAndMentalAgree() {
        for m in 1...12 { for h in GanzhiRules.zhi { XCTAssertEqual(Q.minggongPalm(m: m, h: h), Q.minggongXin(m: m, h: h).zhi, "\(m)月\(h)时") } }
        for mg in GanzhiRules.zhi { for y in GanzhiRules.zhi { for l in GanzhiRules.zhi {
            XCTAssertEqual(Q.xiaoxianPalm(mg: mg, yz: y, lz: l), Q.xiaoxianXin(mg: mg, yz: y, lz: l).zhi, "\(mg)\(y)\(l)")
        } } }
        XCTAssertEqual(Q.palaceGZ(yearGan: "甲", zhi: Q.minggongPalm(m: 3, h: "酉")), "戊辰")       // 俞曲园:卯在辰上
    }

    // MARK: 与站内同名规则对拍

    func testMonthAndHourGanMatchSiteTables() {
        let s = Self.fx.site
        for g in GanzhiRules.gan {
            for (i, z) in GanzhiRules.zhi.enumerated() {
                XCTAssertEqual(GanzhiRules.monthGan(yearGan: g, monthZhi: z), s.monthGan[g]?[i], "五虎遁 \(g)\(z)")
                XCTAssertEqual(Q.hourPillar(dayGan: g, h: z), (s.hourGan[g]?[i] ?? "") + z, "五鼠遁 \(g)\(z)")
            }
            for m in 1...12 { XCTAssertEqual(Q.monthPillar(yearGan: g, m: m), (s.monthGan[g]?[GanzhiRules.zhiIndex(Q.monthZhi(m))!] ?? "") + Q.monthZhi(m)) }
        }
    }

    func testTaiyuanXiMinggongMatchLunarSamples() {
        let rows = Self.fx.lunar
        XCTAssertGreaterThan(rows.count, 500)
        for r in rows {
            XCTAssertEqual(Q.taiyuan(month: r.month), r.taiyuan, "胎元 \(r.month)")
            XCTAssertEqual(Q.heOf(r.day), r.taixi, "息 \(r.day)")
            let m = Q.xinNum(Q.z(r.month))
            XCTAssertEqual(Q.palaceGZ(yearGan: Q.g(r.year), zhi: Q.minggongPalm(m: m, h: Q.z(r.time))), r.minggong, "命宫 \(r.year)\(r.month)\(r.time)")
        }
    }

    // MARK: 演示的步

    func testEveryStepHasQuoteInTextAndNoVerdict() {
        let verdict = try! NSRegularExpression(pattern: "[吉凶祸福贵贱寿夭]|主[贵富]|必[发败]")
        for d in Self.fx.demos {
            for e in d.exs {
                let steps = QiliSteps.build(d, e) { ch, s in self.text(ch, s) }
                XCTAssertGreaterThanOrEqual(steps.count, 2, "\(d.key) · \(e.title)")
                XCTAssertEqual(steps.last?.name, "书里写的")
                for st in steps {
                    XCTAssertFalse(st.quotes.isEmpty, "\(d.key) · \(e.title) · \(st.name) 没挂原文")
                    for q in st.quotes {
                        guard let seg = q.seg, let k = q.k else { XCTFail("落点缺段或 k"); continue }
                        XCTAssertTrue(text(q.ch, seg)?.contains(k) ?? false, "\(d.key) · \(st.name) 「\(k)」")
                    }
                    let b = st.body as NSString
                    XCTAssertNil(verdict.firstMatch(in: st.body, range: NSRange(location: 0, length: b.length)), "\(d.key) · \(st.name):\(st.body)")
                }
            }
        }
    }

    // MARK: 神峰 · 三种声音

    func testVoiceSpans() {
        for v in Self.fx.voices {
            let spans = StudyPack.voiceSpans(v.o, says: v.says)
            XCTAssertEqual(spans.count, v.says.count, "\(v.ch):\(v.seg)")
            let ns = v.o as NSString
            for sp in spans {
                let s = ns.substring(with: sp.range)
                // 同一个开口字(「古歌云」)段里出现几次的,按收口认是哪一处
                let say = v.says.first { $0.who == sp.who && s.hasPrefix($0.k) && (sp.inner ? ($0.to.map { s.hasSuffix($0) } ?? false) : $0.to == nil) }
                XCTAssertNotNil(say, "\(v.ch):\(v.seg) 「\(s.prefix(8))」")
                if !sp.inner { XCTAssertEqual(NSMaxRange(sp.range), ns.length, "\(v.ch):\(v.seg) 整段那一声到段末") }
            }
            // 先整段、后段中引文
            if let i = spans.firstIndex(where: \.inner) { XCTAssertTrue(spans[i...].allSatisfy(\.inner)) }
        }
        // 补曰里套一句古歌:里层在外层之内
        let s = StudyPack.voiceSpans("补曰：甲。古歌云：“乙丙。”丁。", says: [.init(k: "补曰", who: "houren"), .init(k: "古歌云", who: "jiushuo", to: "丙。”")])
        XCTAssertEqual(s.map(\.who), ["houren", "jiushuo"])
        XCTAssertEqual(("补曰：甲。古歌云：“乙丙。”丁。" as NSString).substring(with: s[1].range), "古歌云：“乙丙。”")
    }

    func testStudyDecodesBolunQiliTone() throws {
        let json = """
        {"book":"x","v":1,
         "speakers":{"zhangnan":{"name":"张楠"},"jiushuo":{"name":"旧说","kind":"book","tone":"old"}},
         "marks":{"1":{"0":{"says":[{"k":"书云","who":"jiushuo","to":"随。”"}]}}},
         "bolun":{"miu":[{"key":"a","title":"甲","at":{"ch":3,"seg":0,"k":"甲"},"bo":{"ch":3,"seg":0,"k":"乙"},"to":"b"}],
                  "li":[{"key":"b","title":"病药说","gist":"丙","at":{"ch":9,"seg":0,"k":"丙"}}],
                  "bingyao":{"def":{"bing":{"ch":9,"seg":0,"k":"病"},"yao":{"ch":9,"seg":0,"k":"药"}},"src":{"ch":9,"seg":0,"k":"书"},
                             "bing":[{"key":"diao","name":"雕","gist":"纯","at":{"ch":10,"seg":0,"k":"雕"}}],"yao":[],"pairs":[{"bing":"土","yao":"木","at":{"ch":9,"seg":0,"k":"土木"}}]}},
         "qili":{"demos":[{"key":"xi","title":"推息","ch":27,"rules":[{"seg":0,"k":"合处"}],"exs":[{"seg":1,"k":"即己丑是息","title":"甲子日","in":{"day":"甲子"},"out":"己丑"}]}],
                 "vols":[{"juan":"卷一","name":"本原","from":1,"to":13,"miss":[]}],"skipped":[]}}
        """
        let p = try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
        XCTAssertEqual(p.speaker("jiushuo")?.tone, "old")
        XCTAssertTrue(p.hasTones)
        XCTAssertEqual(p.marks(ch: 1)[0]?.says.first?.to, "随。”")
        XCTAssertEqual(p.bolun?.miu.first?.to, "b")
        XCTAssertEqual(p.bolun?.bingyao?.pairs.first?.yao, "木")
        let d = try XCTUnwrap(p.qili?.demo("xi"))
        XCTAssertEqual(Q.compute(d.key, d.exs[0]), .one("己丑"))
        // 张楠是人:进「只看一个人」;旧说(book)不进
        XCTAssertNotNil(p.speakerPath("zhangnan"))
        XCTAssertNil(p.speakerPath("jiushuo"))
    }
}
