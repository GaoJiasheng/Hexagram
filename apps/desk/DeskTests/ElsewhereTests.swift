import XCTest
@testable import Desk

/// 温故 · 温习二期:「别处还没会的」现扫与「本周学过的章」(设计稿 §4.5、§七 二期 2–3)。
@MainActor
final class ElsewhereTests: XCTestCase {
    private typealias Rec = ReciteStore.Rec

    /// 记录键认得出三类;别的键不认。
    func testParseKeys() {
        XCTAssertEqual(Elsewhere.parse("desk.recite.lunyu|学而")?.kind, .recite)
        XCTAssertEqual(Elsewhere.parse("desk.recite.lunyu|学而")?.part, "学而")
        let q = Elsewhere.parse("desk.quiz.daodejing|next-line|全书")
        XCTAssertEqual(q?.kind, .quiz); XCTAssertEqual(q?.book, "daodejing"); XCTAssertEqual(q?.part, "next-line|全书")
        XCTAssertEqual(Elsewhere.parse("desk.quiz.mingli|shishen")?.kind, .mingli)
        XCTAssertNil(Elsewhere.parse("desk.recite.mode"))
        XCTAssertNil(Elsewhere.parse("desk.readPos"))
        XCTAssertNil(Elsewhere.parse("desk.quiz.|x"))
    }

    /// 还没会 = 过过、现在不算会;没碰过的不算,会了的不算,会了之后又点「再来」的算。
    func testNotKnown() {
        let recs: [String: Rec] = [
            "a": Rec(n: 1, last: 10, again: nil),        // 会了
            "b": Rec(n: 0, last: nil, again: 5),         // 只点过再来
            "c": Rec(n: 2, last: 10, again: 20),         // 会了又忘
            "d": Rec(n: 1, last: 30, again: 20),         // 忘了又会
        ]
        XCTAssertEqual(Elsewhere.notKnown(recs), 2)
    }

    /// 扫一遍:零条的不列、删了的书不列,次序背诵 → 自测 → 命理底座。
    func testScanOrdersAndFilters() {
        let miss = Rec(n: 0, last: nil, again: 1)
        let ok = Rec(n: 1, last: 2, again: nil)
        let recs: [String: [String: Rec]] = [
            "desk.quiz.mingli|shishen": ["x": miss],
            "desk.quiz.lunyu|who-said": ["1": miss, "2": miss],
            "desk.recite.lunyu|学而": ["1": miss],
            "desk.recite.sunzi|计篇": ["1": ok],
            "desk.recite.gone|x": ["1": miss],
        ]
        let items = Elsewhere.scan(recs) { _, book in book != "gone" }
        XCTAssertEqual(items.map(\.id), ["recite:lunyu:学而", "quiz:lunyu:who-said", "mingli:mingli:shishen"])
        XCTAssertEqual(items.map(\.count), [1, 2, 1])
    }

    /// 本周学过的章:只取 since 以来有时长、归得上书、且学过的;同一章几天几台设备合成一条,最近读的在前。
    func testWeekChapters() {
        let a = Src(corpus: "dao", slug: "daodejing", ch: 1)
        let b = Src(corpus: "dao", slug: "daodejing", ch: 2)
        let c = Src(corpus: "dao", slug: "daodejing", ch: 3)
        let days: [String: ReadDay] = [
            "2026-12-07|dao|daodejing|1|aa": ReadDay(sec: 100, n: 1, at: Date(), c: 0),
            "2026-12-08|dao|daodejing|1|bb": ReadDay(sec: 100, n: 1, at: Date(), c: 0),
            "2026-12-09|dao|daodejing|2|aa": ReadDay(sec: 200, n: 1, at: Date(), c: 0),
            "2026-12-06|dao|daodejing|3|aa": ReadDay(sec: 500, n: 1, at: Date(), c: 0),   // 上周
            "2026-12-09|dao|other|1|aa": ReadDay(sec: 500, n: 1, at: Date(), c: 0),        // 归不上书
            "2026-12-08|dao|daodejing|3|aa": ReadDay(sec: 0, n: 1, at: Date(), c: 10),     // 本周没时长
        ]
        let place: (Src) -> (book: String, no: Int)? = { $0.slug == "daodejing" ? ("daodejing", $0.ch) : nil }
        let learned: Set<Src> = [a, b, c]
        let out = Elsewhere.chapters(days: days, since: "2026-12-07", where: place, learned: { learned.contains($0) })
        XCTAssertEqual(out.map(\.no), [2, 1])
        XCTAssertEqual(out.first { $0.no == 1 }?.sec, 200)
        XCTAssertEqual(out.first { $0.no == 1 }?.last, "2026-12-08")
        // 没学过的章不列
        let out2 = Elsewhere.chapters(days: days, since: "2026-12-07", where: place, learned: { $0 == b })
        XCTAssertEqual(out2.map(\.no), [2])
    }
}
