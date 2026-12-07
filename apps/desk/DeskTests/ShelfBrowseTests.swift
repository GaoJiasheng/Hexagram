import XCTest
@testable import Desk

/// 书房的排法与标签计数(规格 docs/books-interaction-polish.md §2)。
final class ShelfBrowseTests: XCTestCase {
    private func item(_ id: String, _ title: String, tags: [String] = [], category: String? = nil, updated: String? = nil) -> ShelfItem {
        ShelfItem(id: id, revision: 1, kind: "book", title: title, subtitle: nil, authors: nil, summary: nil, category: category, tags: tags,
                  unit: "章", chapters: 3, chars: nil, bytes: nil, sha256: nil, theme: nil, cover: nil, banner: nil, package: nil, updatedAt: updated)
    }

    func testRecentNewestFirstThenTitle() {
        let xs = [item("a", "乙", updated: "2026-11-01T00:00:00Z"), item("b", "甲", updated: "2026-12-01T00:00:00Z"), item("c", "丙", updated: "2026-11-01T00:00:00Z")]
        // 新上架的在前;同一天上架的按书名(本机排序规则,只核两者都在、且在最新那本之后)
        let ids = ShelfSort.sorted(xs, by: .recent, lastRead: { _ in nil }).map(\.id)
        XCTAssertEqual(ids.first, "b")
        XCTAssertEqual(Set(ids.dropFirst()), ["a", "c"])
    }

    func testReadingFirstByLastReadThenUnreadByTitle() {
        let xs = [item("a", "B 书"), item("b", "A 书"), item("c", "C 书"), item("d", "D 书")]
        let t0 = Date(timeIntervalSince1970: 1000)
        let read: [String: Date] = ["c": t0, "d": t0.addingTimeInterval(60)]
        XCTAssertEqual(ShelfSort.sorted(xs, by: .reading, lastRead: { read[$0] }).map(\.id), ["d", "c", "b", "a"])
    }

    func testTitleOrder() {
        let xs = [item("a", "b"), item("b", "a"), item("c", "C")]
        XCTAssertEqual(ShelfSort.sorted(xs, by: .title, lastRead: { _ in nil }).map(\.id), ["b", "a", "c"])
    }

    func testTagCountsIncludeCategoryOnceAndSkipOther() {
        let xs = [item("a", "一", tags: ["哲学", "人生"], category: "哲学"), item("b", "二", tags: ["人生"], category: "人生"), item("c", "三", tags: [], category: nil)]
        let c = ShelfSort.tagCounts(xs)
        XCTAssertEqual(c.map(\.0), ["人生", "哲学"])
        XCTAssertEqual(c.map(\.1), [2, 1])
    }
}

/// 文章书的书内全文搜索(规格 §2.6)。
final class ArticleSearchTests: XCTestCase {
    func testFindsAcrossChaptersWithContextAndPlainText() {
        let arts: [(no: Int, blocks: [BHBlock])] = [
            (0, [.lead("全书讲**第二座山**。")]),
            (1, [.h2("两座山"), .p("第一座山是自我的山，第二座山是为他人的山。"), .fig(cap: "图", fig: nil)]),
            (2, [.callout(tone: "note", label: "打个比方", items: ["山谷里的人"]), .ask(q: "哪座山？", a: "第二座山")]),
        ]
        let hits = ArticleSearch.find("山", in: arts, ctx: 3)
        XCTAssertEqual(hits.first?.no, 0)
        XCTAssertEqual(hits.first?.match, "山")
        // 记号已去:命中前面是「…第二座」,不带 **
        XCTAssertEqual(hits.first?.before, "…第二座")
        XCTAssertTrue(hits.contains { $0.no == 2 && $0.block == 1 })
        XCTAssertFalse(hits.contains { $0.no == 1 && $0.block == 2 })     // 配图不搜
        XCTAssertEqual(Set(ArticleSearch.find("第二座山", in: arts).map(\.no)), [0, 1, 2])
        XCTAssertEqual(ArticleSearch.find("山", in: arts, limit: 2).count, 2)
        XCTAssertTrue(ArticleSearch.find("  ", in: arts).isEmpty)
    }
}
