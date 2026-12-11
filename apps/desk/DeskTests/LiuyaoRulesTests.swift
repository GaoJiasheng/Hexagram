import XCTest
@testable import Desk

/// 观数组第 5 批:六爻装卦(LiuyaoRules)与梅花起卦(MeihuaRules)。
/// 夹具 DeskTests/Fixtures/liuyao-fixtures.json 由 scripts/desk/study/derive-liuyao-fixtures.mjs 从站内引擎(bagong / najia / meihua)
/// 与站内《增删卜易》《梅花易数》原文算出 / 解析出(规格 docs/desk-mingli-interactive-design.md §5、§6)。
final class LiuyaoRulesTests: XCTestCase {
    typealias L = LiuyaoRules

    struct Fixture: Decodable {
        struct NJ: Decodable { var gan: String; var zhi: String; var element: String; var liuqin: String }
        struct Hex: Decodable { var name: String; var binary: String; var palace: String; var element: String; var generation: Int; var shi: Int; var ying: Int; var najia: [NJ] }
        struct Row: Decodable { var l: String; var r: String?; var s: String? }
        struct Table: Decodable { var ch: Int; var seg: Int; var ben: String; var bian: String?; var moving: [Int]; var rows: [Row]; var day: String? }
        struct Known: Decodable, Hashable { var ch: Int; var seg: Int; var pos: Int; var side: String; var field: String; var book: String?; var engine: String?; var why: String }
        struct MH: Decodable { var id: String; var up: [Int]; var down: [Int]; var add: Bool; var extra: [Int]; var upN: Int; var downN: Int; var yaoN: Int
            var upper: String; var lower: String; var dong: Int; var ben: String; var bian: String; var hu: [String]; var ti: String; var yong: String }
        struct Site: Decodable { var kind: String; var nianZhi: Int?; var yue: Int?; var ri: Int?; var shiZhi: Int?; var a: Int?; var b: Int?; var upper: String; var lower: String; var dong: Int }
        var hexagrams: [Hex]
        var tables: [Table]
        var known: [Known]
        var shenTable: [String: [String]]
        var texts: [String: String]
        var meihua: [MH]
        var meihuaSite: [Site]
    }
    private static let fx: Fixture = {
        let url = Bundle(for: LiuyaoRulesTests.self).url(forResource: "liuyao-fixtures", withExtension: "json")!
        return try! JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }()

    // MARK: 与站内引擎对拍(64 卦)

    func testPalaceAndNajiaMatchSiteEngine() {
        let f = Self.fx
        XCTAssertEqual(f.hexagrams.count, 64)
        for h in f.hexagrams {
            XCTAssertEqual(L.binary(h.name), h.binary, h.name)
            let p = L.palace(h.binary)!
            XCTAssertEqual(p.name, h.palace, h.name)
            XCTAssertEqual(p.wuxing, h.element, h.name)
            XCTAssertEqual(p.generation, h.generation, h.name)
            XCTAssertEqual(p.shi, h.shi, h.name)
            XCTAssertEqual(p.ying, h.ying, h.name)
            let nj = L.najia(h.binary)!
            for (i, x) in h.najia.enumerated() {
                XCTAssertEqual(nj[i].gan, x.gan, "\(h.name) 第 \(i + 1) 爻纳干")
                XCTAssertEqual(nj[i].zhi, x.zhi, "\(h.name) 第 \(i + 1) 爻纳支")
                XCTAssertEqual(nj[i].wuxing, x.element, "\(h.name) 第 \(i + 1) 爻五行")
                XCTAssertEqual(L.liuqin(nj[i].wuxing, gong: p.wuxing), x.liuqin, "\(h.name) 第 \(i + 1) 爻六亲")
            }
        }
    }

    func testPalacesPartitionSixtyFour() {
        var all = Set<String>()
        for t in L.palaceOrder { let s = L.sequence(of: t); XCTAssertEqual(s.count, 8); all.formUnion(s) }
        XCTAssertEqual(all.count, 64)
        XCTAssertEqual(L.fullName(L.binary("姤")!), "天风姤")
        XCTAssertEqual(L.fullName(L.binary("乾")!), "乾为天")
    }

    // MARK: 全书装卦表全量复现

    /// 从卦名 + 动爻排表,与原文表逐项比:地支、五行、六亲、世应(左栏),变卦那一爻的地支、五行、六亲(右栏),六神(有日干的)。
    /// 不一致的各项须与夹具 known 逐条相同(每条写了原因);复现率打印出来。
    func testReproduceAllBookTables() {
        let f = Self.fx
        var diffs: [Fixture.Known] = []
        var exact = 0, items = 0
        for t in f.tables {
            let b = L.binary(t.ben)!
            let gan = t.day.flatMap { $0.count == 2 ? String($0.prefix(1)) : nil }
            let board = L.board(b, moving: t.moving, dayGan: gan)!
            XCTAssertEqual(board.bian.flatMap(L.name), t.bian, "第 \(t.ch) 章第 \(t.seg) 段的变卦")
            var bad = false
            func cmp(_ pos: Int, _ side: String, _ field: String, _ book: String?, _ eng: String?) {
                items += 1
                if book != eng { bad = true; diffs.append(Fixture.Known(ch: t.ch, seg: t.seg, pos: pos, side: side, field: field, book: book, engine: eng, why: "")) }
            }
            for (i, r) in t.rows.enumerated() {
                let l = board.lines[i]
                let it = L.parseItem(r.l)!
                XCTAssertEqual(it.yang, l.yang); XCTAssertEqual(it.moving, l.moving)
                cmp(l.pos, "l", "地支", it.zhi, l.najia.zhi)
                cmp(l.pos, "l", "五行", it.wuxing, l.najia.wuxing)
                if let lq = it.liuqin { cmp(l.pos, "l", "六亲", lq, l.liuqin) }
                cmp(l.pos, "l", "世应", it.mark, l.mark)
                if let rr = r.r, let bl = board.bianLines?[i] {
                    let rt = L.parseItem(rr)!
                    cmp(l.pos, "r", "地支", rt.zhi, bl.najia.zhi)
                    cmp(l.pos, "r", "五行", rt.wuxing, bl.najia.wuxing)
                    if let lq = rt.liuqin { cmp(l.pos, "r", "六亲", lq, bl.liuqin) }
                    XCTAssertEqual(rt.yang, bl.yang)
                }
                if let s = r.s, l.shen != nil { cmp(l.pos, "l", "六神", L.shenVariant[s] ?? s, l.shen) }
            }
            if !bad { exact += 1 }
        }
        let key = { (k: Fixture.Known) in "\(k.ch):\(k.seg):\(k.pos):\(k.side):\(k.field):\(k.book ?? "-"):\(k.engine ?? "-")" }
        XCTAssertEqual(Set(diffs.map(key)), Set(f.known.map(key)), "复现的不一致须与夹具 known 清单逐条相同")
        print("[liuyao] 装卦表 \(f.tables.count) 张,逐项完全复现 \(exact) 张(\(String(format: "%.1f", Double(exact) * 100 / Double(f.tables.count)))%),比了 \(items) 项,不一致 \(diffs.count) 项")
        XCTAssertGreaterThanOrEqual(exact, 436)
    }

    // MARK: 六神、旬空、月破照原书

    func testLiushenMatchesBookTable() {
        let f = Self.fx
        XCTAssertEqual(Set(f.shenTable.keys), Set(GanzhiRules.gan))
        for (g, col) in f.shenTable { XCTAssertEqual(L.liushen(dayGan: g), col, "\(g) 日") }
    }

    func testXunkongYuepoMatchBook() {
        let t = Self.fx.texts
        // 《旬空章》:甲子旬中，戌亥空。……
        let xk = (t["30:0"]! + t["30:1"]!)
        for start in ["甲子", "甲戌", "甲申", "甲午", "甲辰", "甲寅"] {
            let k = L.xunKong(day: start)!.joined()
            XCTAssertTrue(xk.contains(start + "旬中\u{FF0C}" + k + "空"), start + " 旬空 " + k)
            // 旬中十日都一样
            let i = GanzhiRules.jiaziIndex(start)!
            for d in 0..<10 { XCTAssertEqual(L.xunKong(day: GanzhiRules.jiazi[i + d])!.joined(), k) }
        }
        // 《月破章》:正申，二酉……(正月建寅)
        let po = t["35:0"]!.components(separatedBy: "\u{FF0C}")
        for (i, item) in po.enumerated() {
            let month = GanzhiRules.zhi[(i + 2) % 12]
            XCTAssertEqual(L.yuePo(month: month), item.replacingOccurrences(of: "\u{3002}", with: "").last.map(String.init), "\(month) 月")
        }
    }

    func testRuleAnchorsInBook() {
        let t = Self.fx.texts
        for (rule, a) in L.anchors {
            let o = t["\(a.ch):\(a.seg)"]
            XCTAssertNotNil(o, "\(rule) 的落点段没进夹具")
            XCTAssertTrue(o?.contains(a.k) ?? false, "\(rule):「\(a.k)」不是第 \(a.ch) 章第 \(a.seg) 段的原文子串")
        }
    }

    /// 《浑天甲子章》逐卦写的纳支,与纳甲表逐一相同。
    func testNajiaTableMatchesHuntian() {
        let o = Self.fx.texts["5:0"]!
        for t in L.palaceOrder {
            let z = L.najiaZhi[t]!
            let inner = z.prefix(3).map { $0 + GanzhiRules.zhiWuxing($0)! }.joined(separator: "、")
            XCTAssertTrue(o.contains(t + "在内卦\u{FF0C}" + inner), t + " 内卦")
            // 兑在外卦那一句在本段末尾,被截在下一段
            if t == "兑" { continue }
            let outer = z.suffix(3).map { $0 + GanzhiRules.zhiWuxing($0)! }.joined(separator: "、")
            XCTAssertTrue(o.contains(t + "在外卦\u{FF0C}" + outer), t + " 外卦")
        }
    }

    func testFushenFromPalaceHead() {
        // 姤(乾宫一世)缺妻财:伏在本宫首卦乾的二爻寅木
        let fs = L.fushen(L.binary("姤")!)
        XCTAssertEqual(fs.map(\.liuqin), ["妻财"])
        XCTAssertEqual(fs.first?.pos, 2); XCTAssertEqual(fs.first?.najia.zhi, "寅")
        XCTAssertTrue(L.fushen(L.binary("乾")!).isEmpty)
    }

    func testParseItem() {
        XCTAssertEqual(L.parseItem("兄弟卯木⚊世")?.mark, "世")
        XCTAssertEqual(L.parseItem("官鬼酉金○应")?.moving, true)
        XCTAssertEqual(L.parseItem("官鬼寅木⚊伏父母巳火")?.fu, "父母巳火")
        XCTAssertEqual(L.parseItem("戌土⚊")?.liuqin, nil)
        XCTAssertNil(L.parseItem("兄弟卯⚊"))
    }

    // MARK: 文字不出断语

    func testTextHasNoVerdict() {
        let f = Self.fx
        var lines: [String] = [GuaText.foot, GuaText.legend, MeihuaText.foot]
        for t in f.tables.prefix(60) {
            let b = L.binary(t.ben)!
            let gan = t.day.flatMap { $0.count == 2 ? String($0.prefix(1)) : nil }
            let board = L.board(b, moving: t.moving, dayGan: gan)!
            for l in board.lines { lines += GuaText.line(l, board: board, month: "寅", day: t.day ?? "甲子", book: nil).lines }
            for s in ZhuangguaSteps.Step.allCases { lines.append(GuaText.step(s, board: board, dayGan: gan ?? "甲")) }
        }
        for b in GuaTable.hexagrams.values { lines += GuaText.gong(b, count: 1)?.lines ?? [] }
        for l in lines { for w in KitText.verdictWords where l.contains(w) { XCTFail("「\(w)」出现在:\(l)") } }
    }

    // MARK: 梅花

    func testMeihuaBookExamples() {
        for m in Self.fx.meihua {
            let x = m.extra.reduce(0, +), u = m.up.reduce(0, +), d = m.down.reduce(0, +)
            let c = MeihuaRules.cast(up: u, down: m.add ? u + d : d, yao: u + d + x)
            XCTAssertEqual(c.upN, m.upN, m.id); XCTAssertEqual(c.downN, m.downN, m.id); XCTAssertEqual(c.yaoN, m.yaoN, m.id)
            XCTAssertEqual(c.upper, m.upper, m.id); XCTAssertEqual(c.lower, m.lower, m.id); XCTAssertEqual(c.dong, m.dong, m.id)
            XCTAssertEqual(L.name(c.ben), m.ben, m.id); XCTAssertEqual(L.name(c.bian), m.bian, m.id)
            XCTAssertEqual(c.hu, m.hu, m.id); XCTAssertEqual(c.ti, m.ti, m.id); XCTAssertEqual(c.yong, m.yong, m.id)
        }
        XCTAssertEqual(Self.fx.meihua.count, 14)
    }

    func testMeihuaMatchesSiteEngine() {
        for s in Self.fx.meihuaSite {
            let c = s.kind == "time" ? MeihuaRules.byTime(nianZhi: s.nianZhi!, yue: s.yue!, ri: s.ri!, shiZhi: s.shiZhi!) : MeihuaRules.byNumber(s.a!, s.b!)
            XCTAssertEqual(c.upper, s.upper, "\(s)"); XCTAssertEqual(c.lower, s.lower, "\(s)"); XCTAssertEqual(c.dong, s.dong, "\(s)")
        }
    }

    func testMeihuaRelationNoVerdict() {
        for a in MeihuaRules.xiantian { for b in MeihuaRules.xiantian {
            let r = MeihuaRules.relation(a, toTi: b)!
            XCTAssertTrue(["比和", "生体", "克体", "体生", "体克"].contains(r))
        } }
        XCTAssertEqual(MeihuaRules.relation("离", toTi: "兑"), "克体")    // 观梅:离火克兑金
        XCTAssertEqual(MeihuaRules.division(34, by: 8).rest, 2)
        XCTAssertEqual(MeihuaRules.division(16, by: 8).rest, 8)
    }

    // MARK: 读法包解码

    func testDecodeGualiAndMeihua() throws {
        let json = """
        {"book":"zengshan","v":1,"guali":[{"ch":10,"seg":3,"ben":"巽","bian":"涣","moving":[3],
          "rows":[{"l":"妻财丑土⚋","r":"兄弟寅木⚋"},{"l":"父母亥水⚊","r":"妻财辰土⚊"},{"l":"官鬼酉金○应","r":"子孙午火⚋"},{"l":"妻财未土⚋","r":"妻财未土⚋"},{"l":"子孙巳火⚊","r":"子孙巳火⚊"},{"l":"兄弟卯木⚊世","r":"兄弟卯木⚊"}],
          "head":{"seg":2,"k":"巽之涣","q":"巳月甲寅日，占往营中贸易。得“巽之涣"},"date":{"month":"巳","day":"甲寅","seg":2,"k":"巳月甲寅日"},"say":[4]},
          {"ch":1,"seg":0,"ben":"不是卦","moving":[],"rows":[]}],
         "meihua":[{"id":"guanmei","ch":29,"seg":0,"title":"观梅占","up":[{"t":"辰年","n":5,"k":"辰年五数"},{"t":"十二月","n":12,"k":"x"},{"t":"十七日","n":17,"k":"y"}],
          "down":[{"t":"申时","n":9,"k":"z"}],"add":true,"nk":{"ben":"泽火革","bian":"初爻变咸","hu":"互见乾巽"},"yk":"余一为动爻","say":[1]}],
         "figs":[{"ch":5,"kit":"zhuanggua","s":{"gua":"姤","step":"najia"},"why":"纳甲","k":"浑天甲子"},{"ch":12,"kit":"qigua","s":{"ex":0},"why":"演算","k":"卦以八除"}]}
        """
        let p = try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
        XCTAssertEqual(p.guali.count, 1)
        XCTAssertEqual(p.guali[0].dayGan, "甲")
        XCTAssertEqual(p.gualiSegs(ch: 10), [3: 0])
        XCTAssertEqual(p.gualiHeads(ch: 10), [2: [0]])
        XCTAssertEqual(p.meihua.count, 1)
        XCTAssertEqual(p.meihuaSegs(ch: 29), [0: 0])
        let c = MeihuaRules.cast(p.meihua[0])
        XCTAssertEqual(L.name(c.ben), "革"); XCTAssertEqual(c.dong, 1)
        XCTAssertEqual(p.figs.map(\.kit), ["zhuanggua", "qigua"])
        XCTAssertEqual(p.figs[0].s.gua, "姤"); XCTAssertEqual(p.figs[1].s.ex, 0)
        XCTAssertEqual(StudyEntry("@guali:3").map { $0.raw }, "@guali:3")
        XCTAssertEqual(StudyEntry("@qigua:2").map { $0.raw }, "@qigua:2")
        XCTAssertNotNil(StudyEntry("@guali:3").flatMap(StudyRoute.init))
    }
}
