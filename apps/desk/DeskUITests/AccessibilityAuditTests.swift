import XCTest

/// 旁白自动审计:用调试钩子(DESK_DEMO / DESK_OPEN)直接打开几张主屏,跑 iOS 17 的 performAccessibilityAudit。
/// 动态字号、对比度、文字截断(书名一行截断是版面取舍)不在这次范围,审计时排除;其余问题(缺标签、点按区过小、元素不可达…)一律报出来。
/// 需要本机内容服务:cd <仓库>/public && python3 -m http.server 8765。只连本机,不碰线上账号。
final class AccessibilityAuditTests: XCTestCase {
    override func setUp() { continueAfterFailure = true }

    private func launch(_ env: [String: String]) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment = env
        app.launch()
        return app
    }

    private func audit(_ app: XCUIApplication, wait id: String? = nil, file: StaticString = #filePath, line: UInt = #line) throws {
        if let id { _ = app.descendants(matching: .any)[id].firstMatch.waitForExistence(timeout: 20) } else { sleep(6) }
        try app.performAccessibilityAudit(for: .all.subtracting([.dynamicType, .contrast, .textClipped])) { issue in
            let el = issue.element.map { "\($0.elementType.rawValue) 「\($0.label)」 \($0.frame)" } ?? "-"
            print("[ax-audit] \(issue.auditType) · \(issue.compactDescription) · \(el)")
            return false    // 不吞,全部算失败,便于看清
        }
    }

    func testDeskHome() throws { try audit(launch(["DESK_DEMO": "seed"]), wait: "添书") }
    func testReader() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "daodejing", "DESK_CH": "8"]), wait: "目录") }
    /// 周易:段名(经 · 卦辞、传 · 彖传……)、经传两种版式、卦名下的读音与提要
    func testYijingReader() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "1"]), wait: "目录") }
    /// 周易:点段名出来的说明卡
    func testYijingCard() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "1", "DESK_CARD": "tuan"]), wait: "彖传") }
    /// 孙子:章题下的论点与「这一篇怎么走」入口、段前的「摊开」行;打开「这一篇怎么走」表单
    func testSunziSkeleton() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "sunzi", "DESK_CH": "1", "DESK_OPEN": "skeleton"]), wait: "这一篇怎么走 · 4 步") }
    /// 论语:说话人着色(可点的名字带「某某的话:汇读」动作)、筛读生效(「…… 略 N 段」行与页脚读法条)、读法表单开着
    func testLunyuPathSheet() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "lunyu", "DESK_CH": "1", "DESK_PATH": "kongzi-only", "DESK_OPEN": "paths"]), wait: "同一本书的另一条读法") }
    /// 论语:筛读生效、表单关着(阅读页本身:略去行、页脚读法条、「更多」按钮)
    func testLunyuPathReader() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "lunyu", "DESK_CH": "1", "DESK_PATH": "kongzi-only"]), wait: "更多") }
    /// 周易第二期:乾卦阅读页(页脚小卦画)、卦画表单开着(六爻行 + 相连的卦)
    func testYijingGuaSheet() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "1", "DESK_SEG": "5", "DESK_PATH": "", "DESK_OPEN": "gua"]), wait: "相连的卦") }
    /// 周易第二期:点爻题出的爻位卡(乾九二,卡底有一爻一汇入口)
    func testYijingYaoCard() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "1", "DESK_PATH": "", "DESK_CARD": "line|九二"]), wait: "这一爻别处还讲到 5 处") }
    func testBaihua() throws { try audit(launch(["DESK_OPEN": "baihua", "DESK_BOOK": "daodejing", "DESK_CH": "8"]), wait: "回到原文") }
    func testBookHome() throws { try audit(launch(["DESK_DEMO": "home", "DESK_BOOK": "daodejing"]), wait: nil) }
    /// 自测:四选一题面(论语「这是谁说的」,遮名念作「某某」,选项读「选项 A,某某」),固定种子、先清本机记录
    func testQuizChoice() throws { try audit(launch(["DESK_DEMO": "quiz", "DESK_BOOK": "lunyu", "DESK_QUIZ": "who-said", "DESK_QUIZ_SEED": "5", "DESK_QUIZ_RESET": "1"]), wait: "选项 A") }
    /// 书首页「背诵与自测」卡(论语:名句一组 + 接下句、这是谁说的两种自测)
    func testBookHomeQuizCard() throws { try audit(launch(["DESK_DEMO": "home", "DESK_BOOK": "lunyu"]), wait: "背诵与自测") }
    func testMindMap() throws { try audit(launch(["DESK_OPEN": "mindmap", "DESK_BOOK": "g-bafeite-zhi-gudong-de-xin"]), wait: "走读") }
}
