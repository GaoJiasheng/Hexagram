import XCTest
@testable import Desk

/// 诗经背诵「名篇三十首」按段列了 169 条:一首诗的诗身各段都在组里时并成一条,计数与「会了没有」按首算;
/// 只挑了几句的照旧一段一条。老记录(一段一条的键)经 legacy 照认。
@MainActor
final class RecitePoemTests: XCTestCase {
    private func seg(_ o: String, title: Bool = false) -> Seg { Seg(o: o, t: nil, n: nil, label: nil, line: nil, kind: title ? "title" : nil) }

    private func fixtures() throws -> (BookPack, BookInfo) {
        let ch = Chapter(no: 1, title: "周南", src: Src(corpus: "ru", slug: "shijing", ch: 1), kind: nil, gua: nil,
                         segs: [seg("《关雎》", title: true), seg("关关雎鸠，在河之洲。"), seg("窈窕淑女，君子好逑。"),
                                seg("《葛覃》", title: true), seg("葛之覃兮，施于中谷，"), seg("维叶萋萋。")],
                         yanyi: nil, meta: nil, verse: nil)
        let dir = try XCTUnwrap(Bundle.main.url(forResource: "BundledPacks", withExtension: nil))
        let m = try JSONDecoder().decode(Manifest.self, from: Data(contentsOf: dir.appendingPathComponent("manifest.json")))
        let book = try XCTUnwrap(m.books.first { $0.id == "shijing" } ?? m.books.first)
        return (BookPack(id: "shijing", version: "t", chapters: [ch]), book)
    }

    private func group(_ items: String) throws -> StudyPack {
        let json = "{\"book\":\"shijing\",\"v\":1,\"recite\":[{\"title\":\"名篇\",\"items\":" + items + "}]}"
        return try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
    }

    func testWholePoemBecomesOneCard() throws {
        let (p, b) = try fixtures()
        let s = try group(#"[{"ch":1,"seg":1,"note":"关雎 · 1/2"},{"ch":1,"seg":2,"note":"关雎 · 2/2"},{"ch":1,"seg":4},{"ch":1,"seg":5,"k":"维叶萋萋"}]"#)
        let cards = ReciteDeck.cards(s.recite[0], study: s, pack: p, book: b)
        XCTAssertEqual(cards.map(\.id), ["1.1-2", "1.4", "1.5.维叶萋萋"], "关雎整首一条;葛覃只列了一段整段 + 一句 k:照旧")
        XCTAssertEqual(cards[0].title, "周南 · 关雎")
        XCTAssertEqual(cards[0].text, "关关雎鸠，在河之洲。\n窈窕淑女，君子好逑。")
        XCTAssertEqual(cards[0].legacy, ["1.1", "1.2"])
        // 老记录:两段都会了 → 这首算会;只会一段 → 不算
        let r = ReciteStore.Rec(n: 1, last: 10, again: nil)
        XCTAssertEqual(ReciteStore.rec(cards[0], in: ["1.1": r, "1.2": r])?.known, true)
        XCTAssertEqual(ReciteStore.rec(cards[0], in: ["1.1": r])?.known, false)
        XCTAssertEqual(ReciteStore.shared.progress("rp-test-\(UUID().uuidString)", "名篇", cards: cards).total, 3)
    }
}
