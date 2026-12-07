import XCTest
import UIKit
@testable import Desk

/// 章末一段被页缝切开时,新的一页不只剩它的两三行尾巴(走查:黄庭第 12 章、阴符经、天隐子、韬晦术、坐忘论各一页只剩上一页译文的尾巴)。
/// 规则在 ChapterLayout.straddle(分页新旧两路共用,逐页一致另见 PaginationParityTests)。
@MainActor
final class TailWidowTests: XCTestCase {

    /// 末页只有上一页那一段的 ≤ 3 行:算「孤零零的尾巴」。
    private func widow(_ l: ChapterLayout) -> Bool {
        guard l.pageCount >= 2 else { return false }
        let last = l.pageCount - 1
        let here = l.segs(onPage: last)
        guard here.count == 1, l.segs(onPage: last - 1).last == here[0] else { return false }
        return l.lineCount(in: l.pageChars[last]) <= ChapterLayout.widowLines
    }

    func testNoTailOnlyLastPage() {
        var cases = 0, widows: [String] = []
        let sizes: [(CGFloat, CGSize, Int)] = [(22, CGSize(width: 350, height: 680), 1), (19, CGSize(width: 390, height: 740), 1),
                                               (24, CGSize(width: 760, height: 1040), 1), (35, CGSize(width: 1052, height: 670), 2)]
        for (fs, size, cols) in sizes {
            for seed: UInt64 in 1...40 {
                var st = ReaderStyle(); st.fontSize = fs; st.showTranslation = true
                let ch = ColumnLayoutTests.chapter(seed: seed &* 7919, segs: 3 + Int(seed % 9))
                // 每种尺寸再挪几档高度,让末段的切点落在各处
                for dh: CGFloat in [0, 13, 29, 47] {
                    let l = ChapterLayout(chapter: ch, unit: "章", pageSize: CGSize(width: size.width, height: size.height - dh), columns: cols, style: st)
                    cases += 1
                    if widow(l) { widows.append("seed \(seed) fs \(fs) \(size) -\(dh) cols \(cols) pages \(l.pageCount)") }
                }
            }
        }
        XCTAssertGreaterThan(cases, 500)
        XCTAssertTrue(widows.isEmpty, "末页只剩尾巴 \(widows.count) 处:\(widows.prefix(8).joined(separator: " | "))")
    }
}
