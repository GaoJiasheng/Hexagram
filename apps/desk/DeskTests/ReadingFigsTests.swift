import XCTest
@testable import Desk

/// 观数第 3 批「阅读主路径上的图」:读法包 figs 的解码与查询、自测配图、卡 → 件、底座前置图的边与层、命例盘线签避让、
/// 四柱签不断行。件本身的规则在 MingliKitRulesTests。
final class ReadingFigsTests: XCTestCase {
    private func study(_ json: String) throws -> StudyPack { try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8)) }
    private func base(_ json: String) throws -> BasePack { try JSONDecoder().decode(BasePack.self, from: Data(json.utf8)) }

    // MARK: figs

    func testFigsDecodeAndQuery() throws {
        let p = try study("""
        {"book":"zhenquan","v":1,"base":"mingli","figs":[
          {"ch":4,"kit":"changsheng","s":{"compare":true},"why":"十二长生 · 两说","k":"阴阳生死"},
          {"ch":4,"seg":2,"kit":"changsheng","why":"十二长生的次第","k":"长生"},
          {"ch":8,"seg":1,"kit":"zhi","s":{"show":["liuhe"],"among":["卯","戌"]},"lit":["卯","戌"],"why":"六合","k":"卯与戌合"},
          {"ch":8,"kit":"pan","why":"不认识的件","k":"x"},
          {"ch":9,"seg":0,"why":"缺件名","k":"x"},
          {"ch":9,"kit":"wuxing","s":"写坏了","why":"五行生克","k":"生克"}
        ]}
        """)
        XCTAssertEqual(p.figs.count, 4, "不认识的件、缺件名的丢掉;s 写坏了当没有初始状态")
        XCTAssertEqual(p.headFigs(ch: 4).map(\.0), [0])
        XCTAssertEqual(p.headFigs(ch: 4).first?.1.s.compare, true)
        XCTAssertEqual(p.segFigs(ch: 4), [2: 1])
        let z = try XCTUnwrap(p.figs.first { $0.kit == "zhi" })
        XCTAssertEqual(z.s.show, ["liuhe"])
        XCTAssertEqual(z.s.among, ["卯", "戌"])
        XCTAssertEqual(z.lit, ["卯", "戌"])
        XCTAssertEqual(p.figs.last?.s, StudyPack.FigState())
        XCTAssertTrue(p.headFigs(ch: 99).isEmpty)
        XCTAssertEqual(StudyEntry("@fig:3").map(\.raw), "@fig:3")
        if case .fig(let i)? = StudyEntry("@fig:3") { XCTAssertEqual(i, 3) } else { XCTFail("@fig 认不出") }
        if case .fig(2)? = StudyRoute(.fig(2)) {} else { XCTFail("StudyRoute 认不出 fig") }
        XCTAssertTrue(StudyRoute.fig(2).isCard)
    }

    func testFigKitNamesMatchPipeline() {
        // 与 scripts/desk/mingli-figs.mjs 的 KITS 同名同数
        XCTAssertEqual(Set(FigKit.allCases.map(\.rawValue)), ["wuxing", "shishen", "zhi", "ganhe", "changsheng", "wangxiang", "jiazi", "jieqi", "canggan", "qizhu", "zhuanggua", "qigua", "bingyao", "qili"])
        for k in FigKit.allCases { XCTAssertFalse(k.title.isEmpty); XCTAssertNotNil(UIImage(systemName: k.symbol), "图标 \(k.symbol) 在系统里没有") }
    }

    // MARK: 自测配图

    func testQuizFigureHechong() throws {
        let before = try XCTUnwrap(MingliQuiz.figure("hechong|子|午", answered: false))
        XCTAssertEqual(before.kit, "zhi")
        XCTAssertEqual(before.s.show, [], "答前不画线")
        XCTAssertEqual(before.lit, ["子", "午"])
        let after = try XCTUnwrap(MingliQuiz.figure("hechong|子|午", answered: true))
        XCTAssertEqual(after.s.among, ["子", "午"], "答后只画这两支之间的")
        XCTAssertEqual(Set(after.s.show ?? []), ["chong", "liuhe", "xing", "hai"])
        let lh = try XCTUnwrap(MingliQuiz.figure("hechong|liuhe|寅", answered: true))
        XCTAssertEqual(lh.s.show, ["liuhe"])
        XCTAssertEqual(Set(lh.s.among ?? []), ["寅", "亥"])
        XCTAssertEqual(MingliQuiz.figure("hechong|liuhe|寅", answered: false)?.lit, ["寅"])
    }

    func testQuizFigureOthers() throws {
        XCTAssertNil(MingliQuiz.figure("shishen|甲|庚", answered: false), "十神盘答前不出:出了等于把答案摆出来")
        let ss = try XCTUnwrap(MingliQuiz.figure("shishen|甲|庚", answered: true))
        XCTAssertEqual(ss.kit, "shishen"); XCTAssertEqual(ss.s.day, "甲"); XCTAssertEqual(ss.s.pick, "庚")
        let cs = try XCTUnwrap(MingliQuiz.figure("changsheng|丙|寅", answered: true))
        XCTAssertEqual(cs.kit, "changsheng"); XCTAssertEqual(cs.s.gan, "丙"); XCTAssertEqual(cs.s.pick, "寅")
        XCTAssertNil(MingliQuiz.figure("changsheng|丙|@长生", answered: true)?.s.pick)
        let sh = try XCTUnwrap(MingliQuiz.figure("sanhe|水", answered: true))
        XCTAssertEqual(Set(sh.s.among ?? []), ["申", "子", "辰"])
        XCTAssertNil(MingliQuiz.figure("sanhe|水", answered: false))
        XCTAssertNil(MingliQuiz.figure("nayin|甲子", answered: true), "纳音题不配图")
        XCTAssertNil(MingliQuiz.figure("yueling|寅", answered: true))
        // 每一种合冲题键都配得出图
        for k in MingliQuiz.keys(.hechong) { XCTAssertNotNil(MingliQuiz.figure(k, answered: true), k) }
        for k in MingliQuiz.keys(.sanhe) { XCTAssertNotNil(MingliQuiz.figure(k, answered: true), k) }
    }

    // MARK: 卡 → 件、前置图

    private let graphJSON = """
    {"group":"mingli","v":1,"concepts":{
      "ganzhi":{"name":"干支","tier":"basic"},
      "wuxing":{"name":"五行","tier":"basic","widget":"shengke"},
      "rizhu":{"name":"日主","tier":"basic","needs":["ganzhi"]},
      "shishen":{"name":"十神","tier":"basic","needs":["ganzhi","rizhu","wuxing"],"widget":"shishen"},
      "sanhe":{"name":"三合","tier":"basic","needs":["ganzhi"],"widget":"hechong"},
      "ganhe":{"name":"天干五合","tier":"basic","widget":"hechong"},
      "renyuan":{"name":"人元","tier":"basic"},
      "shangguan":{"name":"伤官","tier":"concept","needs":["shishen"]}
    }}
    """

    func testConceptFig() throws {
        let b = try base(graphJSON)
        XCTAssertEqual(b.conceptFig("shishen")?.kit, "shishen")
        XCTAssertEqual(b.conceptFig("wuxing")?.kit, "wuxing")
        XCTAssertEqual(b.conceptFig("sanhe")?.s.show, ["sanhe"])
        XCTAssertEqual(b.conceptFig("ganhe")?.kit, "ganhe")
        XCTAssertEqual(b.conceptFig("renyuan")?.kit, "canggan", "按卡名挂件的底座卡")
        XCTAssertNil(b.conceptFig("rizhu"))
        XCTAssertNil(b.conceptFig("shangguan"))
    }

    func testPrereqEdgesAreTransitivelyReduced() throws {
        let b = try base(graphJSON)
        let ids = b.concepts.filter { $0.value.isBasic }.map(\.key)
        let e = Set(b.prereqEdges(ids).map { $0.from + ">" + $0.to })
        XCTAssertTrue(e.contains("rizhu>shishen"))
        XCTAssertTrue(e.contains("wuxing>shishen"))
        XCTAssertFalse(e.contains("ganzhi>shishen"), "干支 → 日主 → 十神 已能走到,直连的那条不画")
        XCTAssertTrue(e.contains("ganzhi>rizhu"))
        XCTAssertFalse(e.contains { $0.contains("shangguan") }, "不在 ids 里的卡不画")
        let layers = b.graphLayers(b.layers(ids))
        XCTAssertEqual(layers.count, 3)
        XCTAssertEqual(layers.last, ["shishen"])
    }

    // MARK: 命例盘线签避让

    func testTagAvoidSeparatesStackedTags() {
        // 同一中点、相邻两层的三枚签:原样会叠在一起
        let items = (0..<3).map { TagSlot(x: 100, y: 40 + CGFloat($0) * 13.5, lo: 20, hi: 180, dir: 1, lane: $0) }
        let p = TagSlot.avoid(items)
        for i in 0..<p.count { for j in (i + 1)..<p.count {
            let a = CGRect(x: p[i].x - TagSlot.w / 2, y: p[i].y - TagSlot.h / 2, width: TagSlot.w, height: TagSlot.h)
            let b = CGRect(x: p[j].x - TagSlot.w / 2, y: p[j].y - TagSlot.h / 2, width: TagSlot.w, height: TagSlot.h)
            XCTAssertFalse(a.intersects(b), "第 \(i)、\(j) 枚签还叠着")
        } }
        XCTAssertEqual(p[0], CGPoint(x: 100, y: 40), "最内一层不动")
        for (q, it) in zip(p, items) { XCTAssertTrue(q.x >= it.lo && q.x <= it.hi, "签挪出了线的跨度") }
        // 不相叠的不动
        let far = TagSlot.avoid([TagSlot(x: 40, y: 40, lo: 20, hi: 60, dir: -1, lane: 0), TagSlot(x: 160, y: 40, lo: 140, hi: 180, dir: -1, lane: 0)])
        XCTAssertEqual(far, [CGPoint(x: 40, y: 40), CGPoint(x: 160, y: 40)])
    }

    // MARK: 四柱签不断行

    @MainActor func testPillarSignNeverBreaksInside() {
        let lm = DeskLayoutManager()
        let ts = NSTextStorage(string: "如某命甲子乙丑丙寅丁卯，身弱。")
        ts.addLayoutManager(lm)
        ts.addAttribute(.deskPillar, value: 0, range: NSRange(location: 3, length: 8))
        XCTAssertTrue(lm.layoutManager(lm, shouldBreakLineByWordBeforeCharacterAt: 3), "签首之前可以折")
        for i in 4..<11 { XCTAssertFalse(lm.layoutManager(lm, shouldBreakLineByWordBeforeCharacterAt: i), "签里第 \(i) 字之前不许折") }
        XCTAssertTrue(lm.layoutManager(lm, shouldBreakLineByWordBeforeCharacterAt: 11), "签尾之后照常")
        XCTAssertTrue(lm.delegate === lm)
        // 真排一遍:窄栏里签整枚在同一行
        let tc = NSTextContainer(size: CGSize(width: 21 * 9.5, height: 1000))
        tc.lineFragmentPadding = 0
        lm.addTextContainer(tc)
        ts.addAttribute(.font, value: UIFont.systemFont(ofSize: 21), range: NSRange(location: 0, length: ts.length))
        lm.ensureLayout(for: tc)
        let g0 = lm.glyphIndexForCharacter(at: 3), g1 = lm.glyphIndexForCharacter(at: 10)
        XCTAssertEqual(lm.lineFragmentRect(forGlyphAt: g0, effectiveRange: nil).minY, lm.lineFragmentRect(forGlyphAt: g1, effectiveRange: nil).minY, "签被折成了两行")
    }
}
