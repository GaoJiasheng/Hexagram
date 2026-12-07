import XCTest

/// 阅读与浏览的手势(docs/desk-gestures.md)在真界面上走一遍:上滑合书、点纸翻页 / 收起工具、双指调字号、关掉开关后不再起、
/// 温习卡右滑、白话深读下拉收起、iPad 书首页下拉收起。样张存到 /tmp/desk-gesture-shots/(本机),并作附件。
/// 需要本机内容服务:cd <仓库>/public && python3 -m http.server 8765。只连本机,账号后端指向不存在的端口。
final class GestureTests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }

    /// defaults:走 NSArgumentDomain(-key value),盖过本机存的。默认从「手势全开、字号标准、提示看过」起;用例可改其中几项。
    private func launch(_ env: [String: String], defaults: [String: String] = [:]) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment = env.merging(["DESK_API": "http://127.0.0.1:9/api", "DESK_TEXTSIZE": "1"]) { a, _ in a }
        // 内容服务另起在别的端口(拷出来的一份包,免得被同时重建的 public/desk/v1 打断):xcodebuild 前设 TEST_RUNNER_DESK_BASE=http://…/desk/v1/
        if let b = ProcessInfo.processInfo.environment["DESK_BASE"] { app.launchEnvironment["DESK_BASE"] = b }
        // 字号不走参数域(那样捏合写进去的也读不回来),由 DESK_TEXTSIZE=1 在启动时写成标准
        var d = ["desk.tip.readerGestures": "YES", "desk.tip.reviewSwipe": "YES"]
        for g in ["swipeExit", "edgeTurn", "tapChrome", "pinchSize", "cardSwipe", "pullClose"] { d["desk.gesture." + g] = "YES" }
        d.merge(defaults) { _, b in b }
        app.launchArguments = d.sorted { $0.key < $1.key }.flatMap { ["-" + $0.key, $0.value] }
        app.launch()
        return app
    }

    private func shot(_ name: String) {
        let s = XCUIScreen.main.screenshot()
        let a = XCTAttachment(screenshot: s); a.name = name; a.lifetime = .keepAlways; add(a)
        let dir = URL(fileURLWithPath: "/tmp/desk-gesture-shots/" + (pad ? "ipad" : "iphone"))
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try? s.pngRepresentation.write(to: dir.appendingPathComponent(name + ".png"))
    }

    private func element(_ app: XCUIApplication, _ label: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    /// 从书桌点开道德经(真弹出方式:书桌上 fullScreenCover)。
    private func openBook(_ app: XCUIApplication, file: StaticString = #filePath, line: UInt = #line) {
        let q = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH '道德经'"))
        XCTAssertTrue(q.firstMatch.waitForExistence(timeout: 30), "书桌上没有道德经", file: file, line: line)
        // iPad 书桌上道德经有几处(接着读、书架):点第一处点得着的
        let card = q.allElementsBoundByIndex.first { $0.isHittable } ?? q.firstMatch
        card.tap()
        XCTAssertTrue(element(app, "目录").waitForExistence(timeout: 20), "阅读页没打开", file: file, line: line)
        sleep(2)
    }

    private func drag(_ app: XCUIApplication, from: CGVector, to: CGVector, hold: TimeInterval = 0.02, velocity: XCUIGestureVelocity = .fast) {
        let a = app.coordinate(withNormalizedOffset: from), b = app.coordinate(withNormalizedOffset: to)
        a.press(forDuration: hold, thenDragTo: b, withVelocity: velocity, thenHoldForDuration: 0.05)
    }

    /// 上滑合书:短推弹回、推过线回书桌;关掉开关后推不动。
    func testSwipeUpClosesBook() {
        let app = launch(["DESK_DEMO": "seed"])
        openBook(app)
        shot("01-reader")
        // 只推一小段:弹回,仍在阅读页
        drag(app, from: CGVector(dx: 0.5, dy: 0.6), to: CGVector(dx: 0.5, dy: 0.55), velocity: .slow)
        sleep(1)
        XCTAssertTrue(element(app, "目录").exists, "推一小段就合上了")
        // 推过线
        drag(app, from: CGVector(dx: 0.5, dy: 0.7), to: CGVector(dx: 0.5, dy: 0.25))
        sleep(2)
        XCTAssertFalse(element(app, "目录").exists, "上滑没合上书")
        shot("02-after-swipe-up-desk")

        // 设置里「手势」一组展开,各项是开关
        openBook(app)
        app.buttons["阅读设置"].tap()
        let gestures = element(app, "手势")
        XCTAssertTrue(gestures.waitForExistence(timeout: 5))
        gestures.tap()
        let sw = app.switches.matching(NSPredicate(format: "label BEGINSWITH '上滑合上书'")).firstMatch
        XCTAssertTrue(sw.waitForExistence(timeout: 5))
        shot("03-settings-gestures")
    }

    /// 关掉「上滑合上书」(本机设置为 NO):再推不动。
    func testSwipeUpOffDoesNothing() {
        let app = launch(["DESK_DEMO": "seed"], defaults: ["desk.gesture.swipeExit": "NO"])
        openBook(app)
        drag(app, from: CGVector(dx: 0.5, dy: 0.7), to: CGVector(dx: 0.5, dy: 0.25))
        sleep(2)
        XCTAssertTrue(element(app, "目录").exists, "关了开关还能上滑合书")
    }

    /// 样张:上滑到一半(底下露出书桌)、字号条、收起工具。
    func testVisualStates() {
        let app = launch(["DESK_DEMO": "seed", "DESK_LIFT": "-170"])
        openBook(app)
        sleep(1)
        shot("04-lift-armed")
        app.terminate()
        let app2 = launch(["DESK_DEMO": "seed", "DESK_HUD": "2"])
        openBook(app2)
        shot("05-pinch-hud")
        app2.terminate()
        let app3 = launch(["DESK_DEMO": "seed", "DESK_TIP": "1"], defaults: ["desk.tip.readerGestures": "NO"])
        // 首次提示:打开后 1.2 秒浮出
        let q3 = app3.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH '道德经'"))
        XCTAssertTrue(q3.firstMatch.waitForExistence(timeout: 30))
        (q3.allElementsBoundByIndex.first { $0.isHittable } ?? q3.firstMatch).tap()
        XCTAssertTrue(app3.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH '提示：'")).firstMatch.waitForExistence(timeout: 8), "首次提示没出")
        shot("06-first-tip")
    }

    /// 点纸:中间收起 / 呼出右上按钮,右边翻到下一页(短章就是章末页)。
    func testTapPaper() {
        let app = launch(["DESK_DEMO": "seed"])
        openBook(app)
        // 道德经第八章一页写不满:页面中下部是空白的纸
        let blank = CGVector(dx: 0.5, dy: 0.8)
        app.coordinate(withNormalizedOffset: blank).tap()
        sleep(1)
        if element(app, "目录").exists { shot("fail-07") }
        XCTAssertFalse(element(app, "目录").exists, "点纸中间没收起工具")
        shot("07-chrome-hidden")
        app.coordinate(withNormalizedOffset: blank).tap()
        sleep(1)
        XCTAssertTrue(element(app, "目录").exists, "再点没呼出工具")
        // 右边留白:下一页
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.5)).tap()
        let end = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH '读完这一'")).firstMatch
        XCTAssertTrue(end.waitForExistence(timeout: 5), "点右边没翻页")
        shot("08-edge-next")
        // 章末页不接点纸;往回滑一页再点左边留白回不去的(第一章第一页之前没有页)不报错
    }

    /// 双指张开:字号从标准往上跳(模拟器的捏合到 ×1.4 上下,即一档「大」),设置里跟着变;捏拢再回去。
    func testPinchTextSize() {
        let app = launch(["DESK_DEMO": "seed"])
        openBook(app)
        // 在正文上捏(以整个 App 为元素捏时,iPad 上两指有一指会落在右上的悬浮按钮上,那一指不算进正文的捏合)
        func text() -> XCUIElement { app.staticTexts.matching(NSPredicate(format: "label CONTAINS '居善地'")).firstMatch }
        XCTAssertTrue(text().waitForExistence(timeout: 5))
        text().pinch(withScale: 1.6, velocity: 1)
        sleep(2)
        shot("13-after-pinch-bigger")
        let sizes = ["小", "标准", "大", "特大"]
        func current() -> Int? {
            app.buttons["阅读设置"].tap()
            _ = app.buttons["标准"].waitForExistence(timeout: 5)
            let i = sizes.firstIndex { app.buttons[$0].isSelected }
            // 收起设置浮层:点浮层外(页面左上角那一片空白,章题之上)
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.97)).tap()
            sleep(1)
            if app.buttons["标准"].exists { app.coordinate(withNormalizedOffset: CGVector(dx: 0.03, dy: 0.5)).tap(); sleep(1) }
            shot("15-pinch-check")
            return i
        }
        let big = current()
        XCTAssertNotNil(big)
        XCTAssertGreaterThan(big ?? 0, 1, "捏合后字号没变大")
        text().pinch(withScale: 0.5, velocity: -1)
        sleep(2)
        let small = current()
        XCTAssertLessThan(small ?? 9, big ?? 0, "捏拢后字号没变小")
    }

    /// 温习卡:点卡翻开,右滑 = 记得,进到第二张。
    func testReviewSwipe() {
        let app = launch(["DESK_WENGU_SEED": "1", "DESK_OPEN": "review"])
        let start = app.buttons["开始温习"].firstMatch
        XCTAssertTrue(start.waitForExistence(timeout: 30), "温习页没出来")
        start.tap()
        let first = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH '1 / '")).firstMatch
        XCTAssertTrue(first.waitForExistence(timeout: 10), "温习没开始")
        let card = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS '》·'")).firstMatch
        XCTAssertTrue(card.exists)
        card.tap()          // 没翻开时点卡 = 翻开
        sleep(1)
        shot("09-review-card")
        let c = card.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.5))
        c.press(forDuration: 0.02, thenDragTo: card.coordinate(withNormalizedOffset: CGVector(dx: 1.1, dy: 0.5)), withVelocity: .default, thenHoldForDuration: 0.05)
        let second = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH '2 / '")).firstMatch
        XCTAssertTrue(second.waitForExistence(timeout: 5), "右滑没记下这一张")
        shot("10-review-next")
    }

    /// 白话深读:滚到顶再往下拉,收起回阅读页。
    func testBaihuaPullClose() {
        let app = launch(["DESK_OPEN": "baihua", "DESK_BOOK": "daodejing", "DESK_CH": "8"])
        XCTAssertTrue(app.buttons["回到原文"].waitForExistence(timeout: 30))
        sleep(2)
        drag(app, from: CGVector(dx: 0.5, dy: 0.3), to: CGVector(dx: 0.5, dy: 0.75), velocity: .slow)
        sleep(2)
        XCTAssertFalse(app.buttons["回到原文"].exists, "下拉没收起白话深读")
        shot("11-baihua-pulled")
    }

    /// iPad:书首页全屏,滚到顶再往下拉收起。
    func testBookHomePullCloseOnPad() throws {
        try XCTSkipUnless(pad, "手机上书首页是页卡,系统自带下拉收起")
        let app = launch(["DESK_DEMO": "seed", "DESK_OPEN": "bookhome", "DESK_BOOK": "daodejing"])
        XCTAssertTrue(app.buttons["关闭"].waitForExistence(timeout: 30))
        sleep(2)
        shot("12-bookhome")
        drag(app, from: CGVector(dx: 0.5, dy: 0.3), to: CGVector(dx: 0.5, dy: 0.7), velocity: .slow)
        sleep(2)
        XCTAssertFalse(app.buttons["关闭"].exists, "下拉没收起书首页")
    }

    /// iPad 书首页往上滚过题图:顶上垫一条纸色底衬,正文不压在「关闭」钮与状态栏下(样张 12b,看图核)。
    func testBookHomeScrolledScrimOnPad() throws {
        try XCTSkipUnless(pad, "手机上书首页是页卡")
        let app = launch(["DESK_DEMO": "seed", "DESK_OPEN": "bookhome", "DESK_BOOK": "shangjunshu"])
        XCTAssertTrue(app.buttons["关闭"].waitForExistence(timeout: 30))
        sleep(2)
        drag(app, from: CGVector(dx: 0.5, dy: 0.8), to: CGVector(dx: 0.5, dy: 0.25), velocity: .slow)
        sleep(1)
        shot("12b-bookhome-scrolled")
        XCTAssertTrue(app.buttons["关闭"].isHittable, "滚上去以后「关闭」钮仍点得着")
    }

    /// iPad 横屏:目录侧栏往右一推收起。
    func testTocPanelSwipeRightOnPad() throws {
        try XCTSkipUnless(pad, "目录侧栏只在 iPad 横屏出")
        XCUIDevice.shared.orientation = .landscapeLeft
        defer { XCUIDevice.shared.orientation = .portrait }
        let app = launch(["DESK_DEMO": "seed"])
        openBook(app)
        app.buttons["目录"].tap()
        let close = app.buttons["收起目录"]
        XCTAssertTrue(close.waitForExistence(timeout: 5), "横屏没出目录侧栏")
        sleep(1)
        shot("14-toc-panel")
        // 从侧栏中部往右推出屏外
        drag(app, from: CGVector(dx: 0.78, dy: 0.5), to: CGVector(dx: 1.0, dy: 0.5), velocity: .fast)
        sleep(1)
        XCTAssertFalse(close.exists, "右推没收起目录侧栏")
    }
}
