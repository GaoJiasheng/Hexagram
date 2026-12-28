import XCTest
@testable import Desk

/// 命例一步步拆(规格 §6.15):问句挡步、答对揭开、答错留下、直接看、下一例的次序、解码的宽容。
final class GuideTests: XCTestCase {
    private func guide(_ id: String = "a", ask: String = #"[{"at":1,"q":"?","pick":["庚"]}]"#) throws -> StudyPack.Guide {
        let j = #"{"id":"\#(id)","ch":1,"seg":2,"raw":"x","title":"t","ask":\#(ask),"steps":[{"focus":["甲"],"quote":"一","seg":3,"say":"1"},{"focus":["庚"],"quote":"二","seg":3,"say":"2"},{"quote":"三","seg":3,"record":true}]}"#
        return try JSONDecoder().decode(StudyPack.Guide.self, from: Data(j.utf8))
    }

    func testAskBlocksUntilAnswered() throws {
        let g = try guide(); var s = GuideState.start(g)
        XCTAssertEqual(s.shown, 1); XCTAssertNotNil(s.pending(g)); XCTAssertEqual(s.focus(g), [])      // 问在第 1 步之前:全盘都不亮
        s.next(g); XCTAssertEqual(s.shown, 1)
        XCTAssertEqual(s.answer("甲", g), false); XCTAssertEqual(s.missed, ["甲"]); XCTAssertEqual(s.shown, 1)
        XCTAssertEqual(s.answer("庚", g), true); XCTAssertEqual(s.shown, 2); XCTAssertEqual(s.missed, []); XCTAssertEqual(s.focus(g), ["庚"])
        XCTAssertNil(s.answer("庚", g))
        s.next(g); XCTAssertTrue(s.done(g)); XCTAssertEqual(s.focus(g), [])                            // 生平那一步不亮字
        s.next(g); XCTAssertEqual(s.shown, 3)
    }
    func testFirstStepAskAndPeek() throws {
        let g = try guide(ask: #"[{"at":0,"q":"?","opts":["甲说","乙说"],"ans":1}]"#); var s = GuideState.start(g)
        XCTAssertEqual(s.shown, 0); XCTAssertEqual(s.answer("0", g), false)
        s.peek(g); XCTAssertEqual(s.shown, 1); XCTAssertEqual(s.answered[0], false)
        s.next(g); XCTAssertEqual(s.shown, 2)
    }
    func testBadAskDropped() throws {
        XCTAssertTrue(try guide(ask: #"[{"at":9,"q":"?","pick":["庚"]},{"at":1,"q":"?"},{"at":1,"q":"?","opts":["a"],"ans":3}]"#).ask.isEmpty)
    }
    func testNextWrapsAndStops() throws {
        let l = [try guide("a"), try guide("b"), try guide("c")]
        XCTAssertEqual(GuideDone.next(l, after: "a", done: [])?.id, "b")
        XCTAssertEqual(GuideDone.next(l, after: "c", done: ["a"])?.id, "b")
        XCTAssertNil(GuideDone.next(l, after: "b", done: ["a", "c"]))
        XCTAssertEqual(GuideDone.next(l, after: nil, done: ["a"])?.id, "b")
    }
}

/// 看过的词不再划线(规格 §6.17)。
final class TermSeenTests: XCTestCase {
    func testHiddenRules() {
        let d = UserDefaults.standard, keep = [TermSeen.key, TermSeen.key + ".base", ConceptSeen.key(TermSeen.group), NoteLines.fadeKey].map { ($0, d.object(forKey: $0)) }
        defer { TermSeen.reset(); keep.forEach { d.set($0.1, forKey: $0.0) } }
        d.set(true, forKey: NoteLines.fadeKey); d.removeObject(forKey: ConceptSeen.key(TermSeen.group)); TermSeen.reset()
        XCTAssertFalse(TermSeen.hidden("p:通根")); XCTAssertTrue(TermSeen.hidden("p:通根*"))
        TermSeen.mark("通根"); XCTAssertTrue(TermSeen.hidden("p:通根")); XCTAssertFalse(TermSeen.hidden("p:透干"))
        ConceptSeen.mark(TermSeen.group, "yongshen"); XCTAssertTrue(TermSeen.hidden("c:yongshen"))
        TermSeen.reset(); XCTAssertFalse(TermSeen.hidden("p:通根")); XCTAssertFalse(TermSeen.hidden("c:yongshen"))
        ConceptSeen.mark(TermSeen.group, "rizhu"); XCTAssertTrue(TermSeen.hidden("c:rizhu"))
        d.set(false, forKey: NoteLines.fadeKey); XCTAssertFalse(TermSeen.hidden("p:通根*"))
    }
}

/// 学习那几样的解码(规格 §6.16–§6.19):老包没有就空着,坏的一条丢掉不连累别的。
final class LearnPackTests: XCTestCase {
    private func pack(_ extra: String) throws -> BasePack {
        try JSONDecoder().decode(BasePack.self, from: Data(#"{"group":"mingli","v":1,"books":["ditiansui"],"concepts":{}\#(extra)}"#.utf8))
    }
    func testOldPackIsEmpty() throws {
        let p = try pack(""); XCTAssertTrue(p.same.isEmpty && p.reads.isEmpty && p.road.isEmpty && p.year.isEmpty); XCTAssertEqual(p.reads(after: 3).count, 0)
    }
    func testSameNeedsTwoBooks() throws {
        let at = { (b: String) in #"{"book":"\#(b)","ch":1,"seg":2,"raw":"x","say":"s","k":"k","kseg":3}"# }
        let row = { (a: String, b: String, d: String) in #"{"pillars":["\#(d)","乙丑","丙寅","丁卯"],"kind":"differ","title":"t","note":"n","at":[\#(at(a)),\#(at(b))]}"# }
        let p = try pack(#","same":[\#(row("ditiansui", "sanming", "甲子")),\#(row("sanming", "sanming", "甲寅")),{"bad":1}]"#)
        XCTAssertEqual(p.same.count, 2)
        XCTAssertEqual(p.same(["甲子", "乙丑", "丙寅", "丁卯"])?.at[0].loc, StudyPack.Loc(ch: 1, seg: 3, k: "k", book: "ditiansui"))
        XCTAssertNil(p.same(["甲寅", "乙丑", "丙寅", "丁卯"]))
    }
    func testYearNeedsTwelveMonths() throws {
        let m = Array(repeating: #"{"now":"a"}"#, count: 12).joined(separator: ","), s = Array(repeating: #"{"title":"a","say":"b","basis":[]}"#, count: 4).joined(separator: ",")
        let p = try pack(#","year":[{"gan":"甲","say":"x","months":[\#(m)],"seasons":[\#(s)]},{"gan":"乙","say":"x","months":[{"now":"a"}],"seasons":[\#(s)]}]"#)
        XCTAssertNotNil(p.year("甲")); XCTAssertNil(p.year("乙")); XCTAssertNil(p.year("丙"))
    }
}
