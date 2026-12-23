import XCTest
@testable import Desk

/// 轻点一段看译文(ReaderModel.tapSeg):露得出就地展开、停在本页;露不出(段跨几页、段尾在页底)不动正文、出译文卡;
/// 已展开而译文在别页的,点原文出卡不悄悄收起;卡上「在正文里展开」翻到译文起头那页,收起时回到段首那页。
@MainActor
final class TransTapTests: XCTestCase {
    private let id = "test-transtap"

    private func book() throws -> BookInfo {
        try JSONDecoder().decode(BookInfo.self, from: Data("""
        {"id":"\(id)","title":"测","alias":"","era":"","attribution":"","brief":"","howto":"","template":"pianzhang","unit":"篇",
         "chapters":2,"segs":12,"chars":30,"parts":[],"theme":{"accent":"#8A4B2A","accent2":"#4F6F52","paper":"#F2F0E9"},
         "version":"t","file":"\(id).t.json","bytes":1}
        """.utf8))
    }

    /// 第 1 章:第 0 段原文很长(跨两三页)、其后几段短;第 2 章:全是短段。每段都有译文。
    private func pack() throws -> BookPack {
        let long = String(repeating: "君子谋国，而小人谋身。谋国者，先忧天下；谋己者，先利自身。", count: 22)
        let short = (0..<8).map { #"{"o":"察而后谋，谋而后动，深思远虑，计无不中。第\#($0)段。","t":"先察明再谋划，谋划后再行动。第\#($0)段的译文。"}"# }.joined(separator: ",")
        let ch1 = #"{"no":1,"title":"一","src":{"corpus":"t","slug":"\#(id)","ch":1},"segs":[{"o":"\#(long)","t":"君子为国家谋划，小人为自身谋划。这是长段的译文。"},\#(short)]}"#
        let ch2 = #"{"no":2,"title":"二","src":{"corpus":"t","slug":"\#(id)","ch":2},"segs":[\#(short)]}"#
        return try JSONDecoder().decode(BookPack.self, from: Data(#"{"id":"\#(id)","version":"t","chapters":[\#(ch1),\#(ch2)]}"#.utf8))
    }

    private func model(ch: Int, reveal: Set<Int> = []) throws -> ReaderModel {
        let m = ReaderModel(book: try book(), pack: try pack(), start: ReadPos(ch: ch, seg: 0, at: Date()), reveal: reveal)
        m.relayout(size: CGSize(width: 390, height: 600), fontSize: 22)
        return m
    }

    override func tearDown() {
        UserDefaults.standard.removeObject(forKey: ReaderModel.pathDefaultsKey(id))
        ProgressStore.shared.forget(id)
        super.tearDown()
    }

    /// 段跨几页、在段首那页点它:展开了译文也在两页之后——不重排、不跳页,出卡。
    func testLongSegGivesCardAndLeavesPageAlone() throws {
        let m = try model(ch: 1)
        XCTAssertGreaterThan(m.layout(1).page(forCharacter: m.layout(1).originalRange(seg: 0).map { NSMaxRange($0) - 1 } ?? 0), 0, "夹具:第 0 段要跨页")
        let v = m.layoutVersion, pages = m.pageCount(1), at = m.current
        guard case .card(let t, let inline) = m.tapSeg(0, inChapter: 1) else { return XCTFail("该出译文卡") }
        XCTAssertTrue(t.hasPrefix("君子为国家谋划"))
        XCTAssertFalse(inline)
        XCTAssertEqual(m.layoutVersion, v, "出卡时正文不重排")
        XCTAssertEqual(m.pageCount(1), pages)
        XCTAssertEqual(m.current, at)
        XCTAssertNil(m.layout(1).translationRange(seg: 0), "正文里没有展开")
    }

    /// 长段读到后面几页时开关「译」、换字号:留在读到的那几句,不甩回段首;跳转仍落在段首。
    func testRelayoutKeepsPlaceInsideLongSeg() throws {
        let m = try model(ch: 1)
        XCTAssertGreaterThan(m.pageCount(1), 2, "夹具:第 0 段要占三页")
        m.landed(on: PageRef(ch: 1, page: 2))
        let at = try XCTUnwrap(m.layout(1).firstPos(page: 2))
        XCTAssertEqual(at.seg, 0); XCTAssertGreaterThan(at.off, 0)
        m.toggleTranslation()
        XCTAssertEqual(m.current.page, m.layout(1).page(forSeg: 0, off: at.off))
        XCTAssertEqual(m.current.page, 2, "译文排在整段之后,段内各页不动")
        m.toggleTranslation()
        XCTAssertEqual(m.current.page, 2)
        m.relayout(size: CGSize(width: 390, height: 600), fontSize: 30)
        let now = try XCTUnwrap(m.layout(1).firstPos(page: m.current.page))
        XCTAssertLessThanOrEqual(now.off, at.off, "那个字就在这一页上")
        XCTAssertGreaterThan(m.current.page, 2, "字大了,页数往后")
        m.go(to: Spot(ch: 1, seg: 0, layer: "o", start: 0, end: 2))
        XCTAssertEqual(m.current.page, 0, "跳到这一段:落在段首")
    }

    /// 段在页中、译文排得下:就地展开,停在同一页,译文就在这一页上。
    func testShortSegExpandsInPlace() throws {
        let m = try model(ch: 2)
        let at = m.current
        XCTAssertEqual(m.tapSeg(0, inChapter: 2), .toggled)
        XCTAssertEqual(m.current, at, "不跳页")
        let l = m.layout(2)
        let tr = try XCTUnwrap(l.translationRange(seg: 0))
        XCTAssertEqual(l.page(forCharacter: tr.location), at.page, "译文就在本页")
        // 再点收起:回到原样
        XCTAssertEqual(m.tapSeg(0, inChapter: 2), .toggled)
        XCTAssertNil(m.layout(2).translationRange(seg: 0))
        XCTAssertEqual(m.current, at)
    }

    /// 卡上「在正文里展开」:翻到译文起头那页;在那页点译文收起,回到段首那页。
    func testExpandInlineGoesToTranslationAndCollapseComesBack() throws {
        let m = try model(ch: 1)
        let start = m.current
        m.expandInline(seg: 0, inChapter: 1)
        let l = m.layout(1)
        let tr = try XCTUnwrap(l.translationRange(seg: 0))
        XCTAssertEqual(m.current.page, l.page(forCharacter: tr.location), "落在译文起头那页")
        XCTAssertGreaterThan(m.current.page, start.page)
        let onTrans = m.current.page
        XCTAssertEqual(m.tapSeg(0, inChapter: 1), .toggled, "译文就在本页:点它就地收起")
        let l2 = m.layout(1)
        XCTAssertNil(l2.translationRange(seg: 0))
        // 收起后落在这一段原文收尾的那页(接着读下去的地方),不往后跳、也不停在空出来的页上
        let end = l2.page(forCharacter: NSMaxRange(try XCTUnwrap(l2.originalRange(seg: 0))) - 1)
        XCTAssertLessThanOrEqual(m.current.page, onTrans)
        XCTAssertTrue((end...max(end, l2.page(forSeg: 1))).contains(m.current.page), "落在原文收尾那页:\(m.current.page) vs \(end)")
        XCTAssertLessThan(m.current.page, m.pageCount(1) - 1, "不落到章末页")
    }

    /// 已展开、译文在别页:在段首那页点原文——出卡(按钮是「在正文里收起」),不悄悄把别页的译文收掉。
    func testRevealedElsewhereGivesInlineCard() throws {
        let m = try model(ch: 1, reveal: [0])
        XCTAssertNotNil(m.layout(1).translationRange(seg: 0))
        let v = m.layoutVersion
        guard case .card(_, let inline) = m.tapSeg(0, inChapter: 1) else { return XCTFail("该出译文卡") }
        XCTAssertTrue(inline)
        XCTAssertEqual(m.layoutVersion, v)
        XCTAssertNotNil(m.layout(1).translationRange(seg: 0), "没有收起")
    }

    /// 「全部展开译文」时轻点一段不做任何事;没有译文的段同样。
    func testNoOpWhenAllShown() throws {
        let m = try model(ch: 2)
        m.toggleTranslation()
        XCTAssertEqual(m.tapSeg(0, inChapter: 2), .none)
    }
}
