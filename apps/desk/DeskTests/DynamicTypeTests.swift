import XCTest
import UIKit
@testable import Desk

/// 走查 U-9:界面字号统一经 Fonts.scaled 换算。默认系统字号下一点不差(分页、版式回归都按默认档),
/// 放大时按各自的文本样式放、封顶 growMax(网格件 growGrid),fixed 不动。
final class DynamicTypeTests: XCTestCase {
    private let sizes: [CGFloat] = [7, 8, 9, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 17, 18, 19, 20, 21, 22, 24, 26, 28, 30, 34, 40, 46, 68]

    func testDefaultCategoryIsIdentity() {
        for s in sizes {
            XCTAssertEqual(Fonts.scaled(s, grow: Fonts.growMax, in: .large), s)
            XCTAssertEqual(Fonts.scaled(s, grow: Fonts.growGrid, in: .large), s)
        }
        XCTAssertEqual(Fonts.gridFactor(), Fonts.scaled(14, grow: Fonts.growGrid) / 14)
    }

    func testLargerCategoriesGrowWithinCap() {
        for c in [UIContentSizeCategory.extraLarge, .extraExtraLarge, .extraExtraExtraLarge, .accessibilityMedium, .accessibilityExtraExtraExtraLarge] {
            for s in sizes {
                let v = Fonts.scaled(s, grow: Fonts.growMax, in: c)
                XCTAssertGreaterThanOrEqual(v, s, "\(c.rawValue) \(s)")
                XCTAssertLessThanOrEqual(v, s * Fonts.growMax + 0.001, "\(c.rawValue) \(s)")
                XCTAssertLessThanOrEqual(Fonts.scaled(s, grow: Fonts.growGrid, in: c), s * Fonts.growGrid + 0.001)
                XCTAssertEqual(Fonts.scaled(s, grow: Fonts.fixed, in: c), s)
            }
        }
        // 较大一档(xxLarge)正文确实变大;辅助最大档封顶在 1.6 倍(不退回不放大)
        XCTAssertGreaterThan(Fonts.scaled(17, grow: Fonts.growMax, in: .extraExtraLarge), 17)
        XCTAssertEqual(Fonts.scaled(17, grow: Fonts.growMax, in: .accessibilityExtraExtraExtraLarge), 17 * Fonts.growMax, accuracy: 0.001)
    }

    func testStylePickedBySize() {
        XCTAssertEqual(Fonts.textStyle(for: 11), .caption2)
        XCTAssertEqual(Fonts.textStyle(for: 12), .caption1)
        XCTAssertEqual(Fonts.textStyle(for: 13), .footnote)
        XCTAssertEqual(Fonts.textStyle(for: 15), .subheadline)
        XCTAssertEqual(Fonts.textStyle(for: 17), .body)
        XCTAssertEqual(Fonts.textStyle(for: 20), .title3)
        XCTAssertEqual(Fonts.textStyle(for: 28), .title1)
        XCTAssertEqual(Fonts.textStyle(for: 34), .largeTitle)
    }
}
