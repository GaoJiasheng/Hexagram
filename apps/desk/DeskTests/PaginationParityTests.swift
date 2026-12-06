import XCTest
import UIKit
@testable import Desk

/// 分页提速(2026-12-07,走查 P-1 的尾巴)不改分页结果:新路(分页不接文本框、栏的字形范围排时记下、storage 边排边接)
/// 与旧路(每栏接一个 UITextView、整章一次装上)逐页一样——每页起止字、页首段、排完的 storage 都相同。
@MainActor
final class PaginationParityTests: XCTestCase {
    private struct Case { let seed: UInt64; let segs: Int; let fs: CGFloat; let size: CGSize; let cols: Int; let trans: Bool }

    private var cases: [Case] {
        var out: [Case] = []
        let geos: [(CGFloat, CGSize, Int)] = [(22, CGSize(width: 350, height: 680), 1), (19, CGSize(width: 390, height: 740), 1),
                                               (35, CGSize(width: 1052, height: 670), 2), (24, CGSize(width: 760, height: 1040), 1)]
        for (k, g) in geos.enumerated() {
            for seed: UInt64 in 1...3 {
                // 长章(上百段)才会走到「边排边接」;短章一次装上
                let segs = seed == 3 ? 160 : 30
                out.append(Case(seed: seed &* 131 &+ UInt64(k), segs: segs, fs: g.0, size: g.1, cols: g.2, trans: seed != 2))
            }
        }
        return out
    }

    func testMatchesTextViewPagination() {
        var checked = 0
        for c in cases {
            var st = ReaderStyle(); st.fontSize = c.fs; st.showTranslation = c.trans
            let ch = ColumnLayoutTests.chapter(seed: c.seed, segs: c.segs)
            let old = ChapterLayout(chapter: ch, unit: "章", pageSize: c.size, columns: c.cols, style: st, attachTextViews: true)
            let new = ChapterLayout(chapter: ch, unit: "章", pageSize: c.size, columns: c.cols, style: st)
            let tag = "seed \(c.seed) segs \(c.segs) fs \(c.fs) \(c.size) cols \(c.cols) trans \(c.trans)"
            XCTAssertEqual(new.pageCount, old.pageCount, tag)
            XCTAssertEqual(new.pageChars, old.pageChars, tag)
            XCTAssertEqual(new.firstSeg, old.firstSeg, tag)
            XCTAssertTrue(new.storage.isEqual(to: old.storage), "storage 排完应与整章一样:\(tag)")
            for i in 0..<new.containers.count {
                XCTAssertEqual(new.glyphRange(ofColumn: i), new.manager.glyphRange(for: new.containers[i]), "\(tag) 第 \(i) 栏")
            }
            checked += new.pageCount
        }
        XCTAssertGreaterThan(checked, 200)
    }

    /// 分片排(每片极短)与一口气排完逐页一样。
    func testSlicedEqualsOneShot() {
        var st = ReaderStyle(); st.fontSize = 21; st.showTranslation = true
        let ch = ColumnLayoutTests.chapter(seed: 77, segs: 120)
        let one = ChapterLayout(chapter: ch, unit: "章", pageSize: CGSize(width: 360, height: 700), style: st)
        let sliced = ChapterLayout(chapter: ch, unit: "章", pageSize: CGSize(width: 360, height: 700), style: st, lazyPaginate: true)
        var slices = 0
        while !sliced.paginateSlice(until: Date()) { slices += 1 }
        XCTAssertEqual(sliced.layoutProgress, 1)
        XCTAssertGreaterThan(slices, 10)
        XCTAssertEqual(sliced.pageChars, one.pageChars)
        XCTAssertEqual(sliced.firstSeg, one.firstSeg)
        XCTAssertTrue(sliced.storage.isEqual(to: one.storage))
    }
}

/// 「译」来回切:切走前那一版版面留着,切回来且排版用到的都没变就直接换上(不重排);字号一变就不能再用。
@MainActor
final class TranslationFlipTests: XCTestCase {
    private let id = "test-transflip"

    private func model() throws -> ReaderModel {
        let book = try JSONDecoder().decode(BookInfo.self, from: Data("""
        {"id":"\(id)","title":"测","alias":"","era":"","attribution":"","brief":"","howto":"","template":"pianzhang","unit":"篇",
         "chapters":1,"segs":6,"chars":30,"parts":[],"theme":{"accent":"#8A4B2A","accent2":"#4F6F52","paper":"#F2F0E9"},
         "version":"t","file":"\(id).t.json","bytes":1}
        """.utf8))
        let segs = (0..<6).map { #"{"o":"察而后谋，谋而后动，深思远虑，计无不中。第\#($0)段。","t":"先察明再谋划，谋划后再行动，想得深远，算计没有不中的。第\#($0)段的译文。"}"# }.joined(separator: ",")
        let ch = #"{"no":1,"title":"一","src":{"corpus":"t","slug":"\#(id)","ch":1},"segs":[\#(segs)]}"#
        let pack = try JSONDecoder().decode(BookPack.self, from: Data(#"{"id":"\#(id)","version":"t","chapters":[\#(ch)]}"#.utf8))
        let m = ReaderModel(book: book, pack: pack, start: ReadPos(ch: 1, seg: 0, at: Date()))
        m.relayout(size: CGSize(width: 390, height: 600), fontSize: 22)
        return m
    }

    override func tearDown() {
        UserDefaults.standard.removeObject(forKey: ReaderModel.pathDefaultsKey(id))
        ProgressStore.shared.forget(id)
        super.tearDown()
    }

    func testFlipBackReusesLayout() throws {
        let m = try model()
        let plain = m.layout(1)
        m.toggleTranslation()
        let trans = m.layout(1)
        XCTAssertFalse(trans === plain)
        XCTAssertGreaterThan(trans.storage.length, plain.storage.length)
        m.toggleTranslation()
        XCTAssertTrue(m.layout(1) === plain, "切回原文:直接换上切走前那一版")
        m.toggleTranslation()
        XCTAssertTrue(m.layout(1) === trans, "再切到译文:同样换上")
        // 字号变了:旧版面作废
        m.relayout(size: CGSize(width: 390, height: 600), fontSize: 26)
        let big = m.layout(1)
        m.toggleTranslation()
        XCTAssertFalse(m.layout(1) === plain)
        m.toggleTranslation()
        XCTAssertTrue(m.layout(1) === big)
    }
}
