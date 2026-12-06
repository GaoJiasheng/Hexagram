import XCTest
import UIKit
@testable import Desk

/// 三档墨色在全部书的纸色上的对比度(走查 U-10 与它的后续)。
/// 口径:淡字(faint)在任何一种纸色、卡片色上都 ≥ 4.5:1(WCAG AA 的小字线);
/// 次级字(soft)与淡字、正文墨色(text)与次级字都隔开 ≥ 1.5 个台阶,层级一眼分得出。
/// 纸色优先从随 App 带的清单里取(加了新书、换了纸色,这条闸自动跟上);取不到就用 2026-12 清单里的那 19 种。
@MainActor
final class ThemeContrastTests: XCTestCase {
    /// 2026-12 清单里的 19 种纸色(取不到清单时的兜底)。
    private static let fallbackPapers = ["#F1EFE9", "#F1F0EA", "#F2EFEA", "#F2F0E9", "#F2F1EA", "#F3F0EA", "#F3F0EB", "#F4EEE9", "#F4EFE7",
                                         "#F4F0E7", "#F5EFE8", "#F5F0E8", "#F5F1E8", "#F5F3EE", "#F6F3EC", "#F6F4EE", "#F6F6EC", "#F7F5EE", "#F8F4EA"]

    private func papers() -> [String] {
        guard let u = Library.bundled?.appendingPathComponent("manifest.json"), let d = try? Data(contentsOf: u),
              let m = try? JSONDecoder().decode(Manifest.self, from: d), !m.books.isEmpty else { return Self.fallbackPapers }
        return Array(Set(m.books.map(\.theme.paper))).sorted()
    }

    private func ratio(_ a: UIColor, _ b: UIColor) -> CGFloat {
        let la = a.luminance, lb = b.luminance
        return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
    }
    private func resolved(_ c: UIColor, _ style: UIUserInterfaceStyle) -> UIColor {
        c.resolvedColor(with: UITraitCollection(userInterfaceStyle: style))
    }

    func testInkLevelsOnEveryPaper() {
        // 浅色:各书纸色 + 全站纸色 + 卡片色;深色:统一的暖黑纸与卡片
        let light = papers() + ["#FBF8F1", "#FFFFFF"]
        let dark = ["#171513", "#24211E"]
        var lines: [String] = []
        for (style, bgs) in [(UIUserInterfaceStyle.light, light), (.dark, dark)] {
            let text = resolved(.inkText, style), soft = resolved(.inkSoft, style), faint = resolved(.inkFaint, style)
            for hex in bgs {
                let bg = UIColor(hex: hex)
                let (t, s, f) = (ratio(text, bg), ratio(soft, bg), ratio(faint, bg))
                lines.append(String(format: "%@ %@ 正文 %.2f · 次级 %.2f · 淡字 %.2f", style == .light ? "浅" : "深", hex, t, s, f))
                XCTAssertGreaterThanOrEqual(f, 4.5, "淡字在 \(hex) 上只有 \(f)")
                XCTAssertGreaterThanOrEqual(s - f, 1.5, "次级字与淡字在 \(hex) 上只差 \(s - f) 个台阶")
                XCTAssertGreaterThanOrEqual(t - s, 1.5, "正文与次级字在 \(hex) 上只差 \(t - s) 个台阶")
            }
        }
        print("[ink-contrast]\n" + lines.joined(separator: "\n"))
    }
}
