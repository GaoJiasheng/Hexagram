import XCTest
@testable import Desk

/// 命例盘 2.0 的规则层(Model/PillarRelations.swift)与镜头、盘上的字(规格 docs/desk-mingli-interactive-design.md §3)。
/// 夹具由 scripts/desk/study/derive-pillar-phrase-fixtures.mjs 生成:
///   pillar-phrases.json —— 九本书评语里真实出现的关系说法(三合 / 三会 / 六合 / 半合 / 冲 / 刑 / 害 / 五合 / 透 / 通根)+ 规则上不成立的反例,
///                          「应识别成什么、原局缺哪几个字」由脚本里的一份独立实现 + 站内规则表算出;
///   pillar-lens.json   —— 同一批命例盘过站内 lenses.js(格局镜头、调候镜头)与 analyzePillars(五行计数)。
final class PillarRelationsTests: XCTestCase {
    typealias G = GanzhiRules

    struct Phrases: Decodable {
        struct Item: Decodable { var book: String; var text: String; var pillars: [String]?; var expect: [String]; var missing: [String: [String]] }
        var items: [Item]
    }
    struct Lens: Decodable {
        struct Item: Decodable { var pillars: [String]; var geju: String; var ch: Int; var main: String; var tou: [String]; var tiaohou: [String]?; var unsure: Bool; var count: [String: Int] }
        var items: [Item]
    }

    private func load<T: Decodable>(_ name: String, _ t: T.Type) throws -> T {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: name, withExtension: "json"), "夹具 \(name) 没拷进测试包")
        return try JSONDecoder().decode(T.self, from: Data(contentsOf: url))
    }

    // MARK: 评语关系词

    /// 逐条对拍:识别出的说法(key)与夹具一致;配了盘的,缺字也一致。夹具不少于 40 条、取自九本书、十类都有。
    func testPhraseFixture() throws {
        let f = try load("pillar-phrases", Phrases.self)
        XCTAssertGreaterThanOrEqual(f.items.count, 40, "抽样不少于 40 条")
        XCTAssertEqual(Set(f.items.map(\.book)).count, 9, "九本书都要有")
        let kinds = Set(f.items.flatMap(\.expect).map { String($0.split(separator: ":")[0]) })
        XCTAssertEqual(kinds, ["sanhe", "sanhui", "liuhe", "banhe", "chong", "xing", "hai", "ganhe", "tou", "gen"], "十类说法都要覆盖")
        XCTAssertGreaterThanOrEqual(f.items.filter(\.expect.isEmpty).count, 4, "要有规则上不成立的反例")
        var hit = 0
        for it in f.items {
            let got = PillarPhrases.parse(it.text)
            XCTAssertEqual(got.map(\.key), it.expect, "「\(it.text)」(\(it.book))")
            guard let ps = it.pillars, let chart = G.analyze(ps) else { continue }
            for p in got {
                let placed = PillarPhrases.place(p, in: chart)
                XCTAssertEqual(placed.missing, it.missing[p.key] ?? [], "「\(it.text)」\(p.key) 在 \(ps.joined(separator: " ")) 上缺字")
                // 不缺字的:盘上画得出(三支、两支、两干的有线;透 / 通根至少亮一格)
                if placed.missing.isEmpty {
                    hit += 1
                    switch p.kind {
                    case .tou, .tongen: XCTAssertFalse(placed.cells.isEmpty, "「\(p.text)」盘上没亮格")
                    default: XCTAssertFalse(placed.rels.isEmpty, "「\(p.text)」盘上没画线")
                    }
                }
            }
        }
        XCTAssertGreaterThanOrEqual(hit, 30, "配盘、不缺字的说法要够多")
    }

    /// 范围:关系词的 UTF-16 范围正对原文里那几个字;skip 里的不认。
    func testPhraseRanges() {
        let t = "又见巳酉丑金局，子午冲，透丙。"
        let ps = PillarPhrases.parse(t)
        XCTAssertEqual(ps.map(\.text), ["巳酉丑金局", "子午冲", "透丙"])
        for p in ps { XCTAssertEqual((t as NSString).substring(with: p.range), p.text) }
        let skipped = PillarPhrases.parse(t, skip: [NSRange(location: 2, length: 5)])
        XCTAssertEqual(skipped.map(\.text), ["子午冲", "透丙"])
    }

    // MARK: 原局里的关系

    func testNatalRelations() throws {
        // 辛丑 丁酉 丁巳 丁未:巳酉丑三合金局、丑未冲
        let a = try XCTUnwrap(G.analyze(["辛丑", "丁酉", "丁巳", "丁未"]))
        let ra = PillarRelations.all(a)
        XCTAssertTrue(ra.contains { $0.kind == .sanhe && Set($0.cells) == [.zhi(0), .zhi(1), .zhi(2)] && $0.name == "巳酉丑金局" })
        XCTAssertTrue(ra.contains { $0.kind == .chong && $0.cells == [.zhi(0), .zhi(3)] })
        // 甲子 庚午 丙寅 戊申:子午冲、寅申冲、申刑寅(箭头从申到寅)
        let b = try XCTUnwrap(G.analyze(["甲子", "庚午", "丙寅", "戊申"]))
        let rb = PillarRelations.relations(b.pillars.map(\.ganzhi))
        XCTAssertTrue(rb.contains { $0.kind == .chong && $0.cells == [.zhi(0), .zhi(1)] })
        XCTAssertTrue(rb.contains { $0.kind == .chong && $0.cells == [.zhi(2), .zhi(3)] })
        XCTAssertTrue(rb.contains { $0.kind == .xing && $0.cells == [.zhi(3), .zhi(2)] && $0.name == "申刑寅" })
        XCTAssertFalse(rb.contains { $0.kind == .ganhe })
        // 甲己合、辰辰自刑
        let c = try XCTUnwrap(G.analyze(["甲辰", "己巳", "丙辰", "戊子"]))
        let rc = PillarRelations.relations(c.pillars.map(\.ganzhi))
        XCTAssertTrue(rc.contains { $0.kind == .ganhe && $0.cells == [.gan(0), .gan(1)] && $0.name == "甲己合化土" })
        XCTAssertTrue(rc.contains { $0.kind == .xing && $0.name == "辰辰自刑" })
        // 天干五合的条数 = 站内 GAN_HE 两两相配的数目
        for gz in G.jiazi { for hz in G.jiazi.prefix(12) {
            let r = PillarRelations.relations([gz, hz]).filter { $0.kind == .ganhe }
            XCTAssertEqual(r.count, G.isGanHe(String(gz.prefix(1)), String(hz.prefix(1))) ? 1 : 0)
        } }
    }

    /// 两支之间的冲合害、刑与站内 isChong / isLiuhe / isHai / 三刑方向逐对一致(十二支两两 144 对)。
    func testPairTableAgainstRules() {
        for a in G.zhi { for b in G.zhi where a != b {
            let ga = G.isValidGanZhi("甲" + a) ? "甲" + a : "乙" + a
            let gb = G.isValidGanZhi("丙" + b) ? "丙" + b : "丁" + b
            let r = PillarRelations.relations([ga, gb])
            XCTAssertEqual(r.contains { $0.kind == .chong }, G.isChong(a, b), a + b + "冲")
            XCTAssertEqual(r.contains { $0.kind == .liuhe }, G.isLiuhe(a, b), a + b + "合")
            XCTAssertEqual(r.contains { $0.kind == .hai }, G.isHai(a, b), a + b + "害")
            let arrows = G.xingArrows.filter { ($0.from == a && $0.to == b) || ($0.from == b && $0.to == a) }.count
            XCTAssertEqual(r.filter { $0.kind == .xing }.count, arrows, a + b + "刑")
        } }
    }

    func testDayunRelations() throws {
        let c = try XCTUnwrap(G.analyze(["甲子", "丙寅", "戊辰", "庚申"]))
        // 壬午:子午冲(年支 ↔ 运支);午与寅、戌?(原局无戌)不成三合;丙壬无合
        let r = PillarRelations.withDayun(c, "壬午")
        XCTAssertTrue(r.contains { $0.kind == .chong && $0.cells == [.zhi(0), .zhi(4)] })
        XCTAssertFalse(r.contains { $0.kind == .sanhe })
        // 庚子:与申、辰凑成申子辰水局;运干庚无五合(原局无乙)
        let r2 = PillarRelations.withDayun(c, "庚子")
        XCTAssertTrue(r2.contains { $0.kind == .sanhe && $0.cells.contains(.zhi(4)) && $0.cells.count == 3 })
        // 己巳:甲己合(年干 ↔ 运干)、巳申合、寅巳刑 + 寅巳害
        let r3 = PillarRelations.withDayun(c, "己巳")
        XCTAssertTrue(r3.contains { $0.kind == .ganhe && $0.cells == [.gan(0), .gan(4)] })
        XCTAssertTrue(r3.contains { $0.kind == .liuhe && $0.cells == [.zhi(3), .zhi(4)] })
        XCTAssertTrue(r3.contains { $0.kind == .hai && $0.cells == [.zhi(1), .zhi(4)] })
        XCTAssertTrue(r3.contains { $0.kind == .xing && $0.name == "寅刑巳" })
        // 原局之间的不重出
        XCTAssertTrue(r3.allSatisfy { $0.cells.contains(.zhi(4)) || $0.cells.contains(.gan(4)) })
    }

    func testTongenAndTou() throws {
        // 甲子 丙寅 甲辰 癸亥:甲通根寅(本气甲)、辰(余气乙)、亥(中气甲);寅中丙透在月干
        let c = try XCTUnwrap(G.analyze(["甲子", "丙寅", "甲辰", "癸亥"]))
        let roots = PillarRelations.tongen(c).filter { $0.cells[0] == .gan(2) }
        XCTAssertEqual(Set(roots.map { r -> Int in if case .cang(let j, _) = r.cells[1] { return j }; return -1 }), [1, 2, 3])
        XCTAssertTrue(PillarRelations.tou(c).contains { $0.cells == [.gan(1), .cang(1, 1)] && $0.name == "寅中丙透" })
        // 日干不算透
        XCTAssertFalse(PillarRelations.tou(c).contains { $0.cells[0] == .gan(2) })
    }

    // MARK: 五行计数、三派镜头:与站内对拍

    func testLensAndCountAgainstSite() throws {
        let f = try load("pillar-lens", Lens.self)
        XCTAssertGreaterThan(f.items.count, 100)
        for it in f.items {
            let c = try XCTUnwrap(G.analyze(it.pillars), it.pillars.joined())
            // 五行计数(不连藏干)= 站内 analyzePillars().wuxingCount
            let n = PillarRelations.count(c, cang: false)
            for w in G.wuxing { XCTAssertEqual(n[w] ?? -1, Double(it.count[w] ?? -9), it.pillars.joined() + w) }
            // 连藏干:总数仍是 8
            XCTAssertEqual(PillarRelations.count(c, cang: true).values.reduce(0, +), 8, accuracy: 1e-9)
            // 格局镜头:格名、讲它的章、以谁论
            let g = PillarLensText.geju(c)
            XCTAssertEqual(g.main.replacingOccurrences(of: "\u{FF08}", with: "(").replacingOccurrences(of: "\u{FF09}", with: ")"), it.geju, it.pillars.joined())
            XCTAssertEqual(g.ch, it.ch)
            XCTAssertTrue(g.body.first?.contains("以" + it.main) ?? false, it.pillars.joined())
        }
    }

    /// 调候镜头:组包 tiaohou 查出的这一格与站内 tiaohouLens 一致(用夹具里的用神造一张小矩阵,核查格、出字与「两说」角标)。
    func testTiaohouLens() throws {
        let f = try load("pillar-lens", Lens.self)
        var cells: [BasePack.Tiaohou.Cell] = []
        for it in f.items {
            guard let y = it.tiaohou else { continue }
            let g = String(it.pillars[2].prefix(1)), z = String(it.pillars[1].suffix(1))
            if cells.contains(where: { $0.gan == g && $0.zhi == z }) { continue }
            cells.append(.init(gan: g, zhi: z, month: MingliTables.monthName(z) ?? "", yong: y, quote: "原文", at: StudyPack.Loc(ch: 2, seg: 0, k: "原文", book: "qiongtong"),
                               sec: 0, gist: nil, unsure: it.unsure ? "两说" : nil, shared: nil))
        }
        let t = BasePack.Tiaohou(book: "qiongtong", cells: cells)
        for it in f.items {
            let c = try XCTUnwrap(G.analyze(it.pillars))
            let out = PillarLensText.tiaohou(c, t)
            XCTAssertEqual(out == nil, it.tiaohou == nil)
            if let out, let y = it.tiaohou {
                XCTAssertTrue(out.main.hasSuffix(y.joined(separator: FW.dun)), out.main)
                XCTAssertEqual(out.unsure, it.unsure)
            }
        }
    }

    // MARK: 盘上的字不出断语

    func testBoardTextNoVerdict() throws {
        let f = try load("pillar-lens", Lens.self)
        var texts: [String] = [PillarLensText.foot]
        for it in f.items.prefix(80) {
            let c = try XCTUnwrap(G.analyze(it.pillars))
            let rels = PillarRelations.all(c) + PillarRelations.tou(c)
            var cells: [PillarCell] = []
            for i in 0..<4 { cells += [.gan(i), .zhi(i)] + c.pillars[i].cangGan.indices.map { .cang(i, $0) } }
            for cell in cells { if let d = BoardText.cell(cell, chart: c, yun: nil, rels: rels) { texts += [d.title] + d.lines } }
            for r in rels { let d = BoardText.relation(r, chart: c, yun: nil); texts += [d.title] + d.lines }
            for gz in G.jiazi.prefix(12) {
                let yr = PillarRelations.withDayun(c, gz)
                texts += BoardText.yun(gz, index: 0, chart: c, rels: yr).lines
                for r in yr { texts += BoardText.relation(r, chart: c, yun: gz).lines }
                if let d = BoardText.cell(.zhi(4), chart: c, yun: gz, rels: yr) { texts += d.lines }
            }
            let g = PillarLensText.geju(c), w = PillarLensText.wangshuai(c)
            texts += [g.main, g.look, w.main, w.look] + g.body + w.body
        }
        texts.append(BoardText.missingNote("寅刑巳", ["寅"]))
        XCTAssertGreaterThan(texts.count, 1000)
        for s in texts { for w in KitText.verdictWords { XCTAssertFalse(s.contains(w), "「\(w)」出现在:\(s)") } }
    }

    // MARK: 读法包 walk、组包 tiaohou 的解码

    func testDecodeWalkAndTiaohou() throws {
        let study = """
        {"book":"ditiansui","v":1,"base":"mingli","pillars":[{"ch":4,"seg":7,"at":0,"raw":"壬辰 壬寅 甲寅 庚午","pillars":["壬辰","壬寅","甲寅","庚午"],"kind":"case","dayun":["癸卯"]}],
         "walk":[{"ch":4,"seg":7,"id":"4-7","title":"旺极宜顺","concept":"旺衰","why":"一句","steps":[{"focus":["寅","壬"],"quote":"观其支坐两寅","seg":8,"say":"先数旺的一边"},{"quote":"其人生平","seg":8,"record":true}]},{"bad":1}]}
        """
        let s = try JSONDecoder().decode(StudyPack.self, from: Data(study.utf8))
        XCTAssertEqual(s.walk.count, 1, "坏的一条丢掉、好的留下")
        XCTAssertEqual(s.walk(forPillar: 0)?.id, "4-7")
        XCTAssertEqual(s.walk.first?.steps.last?.record, true)
        let base = """
        {"group":"mingli","v":1,"books":["qiongtong"],"concepts":{},"tiaohou":{"book":"qiongtong","cells":[{"gan":"甲","zhi":"寅","month":"正月","yong":["丙","癸"],"quote":"初春尚有余寒","at":{"book":"qiongtong","ch":2,"seg":9,"k":"初春尚有余寒"},"sec":9,"gist":"取丙火温暖"}]}}
        """
        let b = try JSONDecoder().decode(BasePack.self, from: Data(base.utf8))
        XCTAssertEqual(b.tiaohou?.cell(gan: "甲", zhi: "寅")?.yong, ["丙", "癸"])
        XCTAssertNil(b.tiaohou?.cell(gan: "乙", zhi: "寅"))
    }
}
