import XCTest
@testable import Desk

/// 辨伪(规格 §5.1 M、§5.1b:kind / flaws / dissect / ev: 卡的 cites)与结构图 chain(outline 可为数组、读到哪一环)。
@MainActor
final class ForgeryChainTests: XCTestCase {
    private func pack(_ json: String) throws -> StudyPack { try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8)) }

    func testForgeryDecodes() throws {
        let p = try pack("""
        {"book":"luozhijing","v":1,"kind":"forgery","source":{"daodu":"luozhijing"},
         "recite":[{"title":"不该有","items":[{"ch":1,"seg":0}]}],"quiz":[{"kind":"next-line"}],"paths":[{"key":"x","title":"x","layer":"zheng"}],
         "flaws":[{"at":{"ch":1,"seg":0,"k":"耻其匿怨而友人也"},"kind":"misquote","trick":"mixquote","note":"改字",
                   "basis":{"at":{"book":"lunyu","ch":5,"seg":24,"k":"匿怨而友其人"}}},
                  {"at":{"ch":2,"seg":0,"k":"(此处残缺)"},"kind":"staged","trick":"trick:staged"},
                  {"at":{"ch":5,"seg":0},"kind":"history","basis":{"quote":"导读原话"}},
                  {"at":{"ch":6,"seg":1},"kind":"selfclash","basis":{"at":{"book":"luozhijing","ch":3,"seg":2}}},
                  {"kind":"misquote"}],
         "dissect":{"1":{"says":"人情多伪；称人多欲。","leans":[{"note":"论语","at":{"book":"lunyu","ch":5,"seg":24}},{"note":"汉书未收"}],"swap":"偷换","spot":"识破"},
                    "2":{"says":"只一句","leans":[],"swap":"s"}},
         "cards":{"ev:catalog":{"name":"书目查不到","cites":[{"quote":"原话一"},{"quote":""},{"x":1}]}}}
        """)
        XCTAssertTrue(p.isForgery)
        XCTAssertTrue(p.recite.isEmpty && p.quiz.isEmpty && p.paths.isEmpty, "伪书不给背诵、自测、读法")
        XCTAssertEqual(p.flaws.count, 4, "缺 at 的一条丢掉,别的照解")
        XCTAssertEqual(p.flaws.map(\.kindName), ["引文对不上", "做旧的痕迹", "偷换史事", "自相矛盾"])
        XCTAssertEqual(p.flaws[0].trickCard, "trick:mixquote")
        XCTAssertEqual(p.flaws[1].trickCard, "trick:staged", "写全的照用")
        XCTAssertEqual(p.flaws[0].basis?.at?.book, "lunyu")
        XCTAssertNil(p.flaws[3].basis?.at?.book, "写的是本书:归一成本书落点")
        XCTAssertEqual(p.flaws[2].basis?.quote, "导读原话")
        XCTAssertEqual(p.flaws(ch: 1, seg: 0), [0])
        XCTAssertEqual(p.flaws(ch: 5, seg: 0), [2])
        XCTAssertEqual(StudyPack.Flaw.names["unsourced"], "出处待考")
        let d = try XCTUnwrap(p.dissect(ch: 1))
        XCTAssertEqual(d.firstSentence, "人情多伪…", "断在分号上的换成省略号")
        XCTAssertEqual(d.leans.count, 2)
        XCTAssertNil(d.leans[1].at)
        XCTAssertEqual(d.spot, "识破")
        XCTAssertEqual(p.dissect(ch: 2)?.firstSentence, "只一句")
        XCTAssertNil(p.dissect(ch: 2)?.spot)
        XCTAssertEqual(p.card("ev:catalog")?.cites?.map(\.quote), ["原话一"])
        XCTAssertEqual(StudyEntry("@dissect:3")?.raw, "@dissect:3")
        XCTAssertEqual(StudyEntry("@flaw:7")?.raw, "@flaw:7")
        XCTAssertEqual(StudyEntry("@flaw:7")?.actionName, "破绽")
        XCTAssertEqual(StudyEntry.flaw(7).raw, "@flaw:7")
        XCTAssertEqual(StudyRoute(.dissect(ch: 2)), .dissect(2))
    }

    func testOrdinaryPackNotForgery() throws {
        let p = try pack(#"{"book":"lunyu","v":1,"recite":[{"title":"a","items":[{"ch":1,"seg":0}]}]}"#)
        XCTAssertFalse(p.isForgery)
        XCTAssertEqual(p.recite.count, 1)
        XCTAssertTrue(p.flaws.isEmpty && p.dissect.isEmpty)
    }

    func testOutlineObjectOrArray() throws {
        let one = try pack(#"{"book":"guiguzi","v":1,"outline":{"kind":"tree","title":"一张","nodes":[{"title":"a","from":1,"to":2}]}}"#)
        XCTAssertEqual(one.outlines.count, 1)
        XCTAssertEqual(one.outline?.title, "一张")
        let two = try pack("""
        {"book":"daxue","v":1,"outline":[
          {"kind":"chain","title":"八条目","nodes":[{"title":"格物","note":"致知在格物","at":{"ch":1,"seg":0,"k":"致知在格物"}},
                                                  {"title":"诚意","at":{"ch":1,"seg":0,"k":"先诚其意"},"gloss":{"ch":1,"seg":1}},
                                                  {"title":"正心","at":{"ch":1,"seg":0,"k":"先正其心"},"gloss":{"book":"daxuewen","ch":1,"seg":3}}]},
          {"kind":"tree","title":"全篇","nodes":[{"title":"首段","at":{"ch":1,"seg":0}}]},
          {"kind":"tree"}]}
        """)
        XCTAssertEqual(two.outlines.map(\.kind), ["chain", "tree", "tree"])
        XCTAssertEqual(two.outline?.kindValue, .chain, "第一张是主图")
        XCTAssertEqual(two.outline?.nodes?[1].gloss, StudyPack.Loc(ch: 1, seg: 1))
        XCTAssertEqual(two.outline?.nodes?[2].gloss?.book, "daxuewen")
        let n = try XCTUnwrap(two.outlines[1].nodes?.first)
        XCTAssertNil(n.from)
        XCTAssertEqual(n.span, 1...1, "只写 at 的节点也算得出它在哪一章")
        XCTAssertEqual(n.target, 1)
        XCTAssertNotNil(two.outlines[1].tocParts, "单章书只写 at 的树照样折得成目录分部")
    }

    /// 读到哪一环:取不晚于读到处的「点」(at 与本书内的 gloss)里最靠后的那个;同一个点几环共有取靠前的;都在后面不亮。
    func testChainLit() throws {
        // 首段:「…先治其国；…先齐其家；…先修其身；…先正其心；…致知在格物」——链序与原文先后相反(大学的样子)
        let seg0 = "古之欲明明德于天下者，先治其国；欲治其国者，先齐其家；欲齐其家者，先修其身；欲修其身者，先正其心；致知在格物。"
        let texts: [Int: String] = [0: seg0, 1: "所谓诚其意者", 7: "所谓修身在正其心者", 8: "所谓齐其家在修其身者", 10: "所谓平天下在治其国者"]
        let o = try XCTUnwrap(pack("""
        {"book":"daxue","v":1,"outline":{"kind":"chain","nodes":[
          {"title":"格物","at":{"ch":1,"seg":0,"k":"致知在格物"}},
          {"title":"正心","at":{"ch":1,"seg":0,"k":"先正其心"},"gloss":{"ch":1,"seg":7}},
          {"title":"修身","at":{"ch":1,"seg":0,"k":"先修其身"},"gloss":{"ch":1,"seg":8}},
          {"title":"齐家","at":{"ch":1,"seg":0,"k":"先齐其家"}},
          {"title":"治国","at":{"ch":1,"seg":0,"k":"先治其国"},"gloss":{"ch":1,"seg":10}},
          {"title":"平天下","at":{"ch":1,"seg":0,"k":"先治其国"},"gloss":{"ch":1,"seg":10}},
          {"title":"跨书","at":{"book":"lunyu","ch":1,"seg":0}}]}}
        """).outline)
        let text: (Int, Int) -> String? = { c, s in c == 1 ? texts[s] : nil }
        let at = { (s: Int, k: String) -> Int in (seg0 as NSString).range(of: k).location }
        XCTAssertNil(o.chainLit(ch: 1, seg: 0, off: 0, text: text), "读到的位置在所有环之前:不亮")
        XCTAssertEqual(o.chainLit(ch: 1, seg: 0, off: at(0, "先治其国"), text: text), 4, "同一点两环共有(治国、平天下):取链上靠前的")
        XCTAssertEqual(o.chainLit(ch: 1, seg: 0, off: at(0, "先齐其家") + 2, text: text), 3, "同段几环:按 k 在段里的位置")
        XCTAssertEqual(o.chainLit(ch: 1, seg: 0, off: at(0, "致知在格物"), text: text), 0)
        XCTAssertEqual(o.chainLit(ch: 1, seg: 7, off: 0, text: text), 1, "读到后文解正心那一段:亮正心")
        XCTAssertEqual(o.chainLit(ch: 1, seg: 9, off: 0, text: text), 2, "落在两环之间:前一个点所属的环")
        XCTAssertEqual(o.chainLit(ch: 1, seg: 12, off: 0, text: text), 4)
        XCTAssertEqual(o.chainLit(ch: 2, seg: 0, off: 0, text: text), 4, "后面的章:最后一个点所属的环")
        let tree = try XCTUnwrap(pack(#"{"book":"x","v":1,"outline":{"kind":"tree","nodes":[{"title":"a","at":{"ch":1,"seg":0}}]}}"#).outline)
        XCTAssertNil(tree.chainLit(ch: 1, seg: 0, off: 0, text: text), "不是 chain 不判")
    }

    func testReadOffset() {
        let b = "test.readoff.\(UUID().uuidString)"
        ReadOffset.set(b, ch: 1, seg: 3, off: 42)
        XCTAssertEqual(ReadOffset.get(b, ch: 1, seg: 3), 42)
        XCTAssertEqual(ReadOffset.get(b, ch: 1, seg: 4), 0, "章段对不上当 0")
        UserDefaults.standard.removeObject(forKey: "desk.readOff.\(b)")
    }
}
