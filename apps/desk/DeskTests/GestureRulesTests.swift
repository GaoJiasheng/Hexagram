import XCTest
@testable import Desk

/// 手势判定规则(docs/desk-gestures.md):点纸分三块、上滑合书起不起 / 合不合、捏合换档、温习卡滑向、下拉收起、首次提示。
final class GestureRulesTests: XCTestCase {

    func testPaperZones() {
        let w: CGFloat = 400
        XCTAssertEqual(GestureRules.paperZone(x: 20, width: w, edgeTurn: true), .previous)
        XCTAssertEqual(GestureRules.paperZone(x: 119, width: w, edgeTurn: true), .previous)
        XCTAssertEqual(GestureRules.paperZone(x: 200, width: w, edgeTurn: true), .chrome)
        XCTAssertEqual(GestureRules.paperZone(x: 281, width: w, edgeTurn: true), .next)
        XCTAssertEqual(GestureRules.paperZone(x: 390, width: w, edgeTurn: true), .next)
        // 关了「点页边翻页」:整张纸都是中间(只管工具)
        XCTAssertEqual(GestureRules.paperZone(x: 20, width: w, edgeTurn: false), .chrome)
        XCTAssertEqual(GestureRules.paperZone(x: 390, width: w, edgeTurn: false), .chrome)
        XCTAssertEqual(GestureRules.paperZone(x: 10, width: 0, edgeTurn: true), .chrome)
    }

    func testPaperNeedsClearanceFromLines() {
        // 行框 100–130:贴着行的缝里不算纸,离开 14 点以上才算
        XCTAssertFalse(GestureRules.isPaper(tapY: 140, lineTop: 100, lineBottom: 130))
        XCTAssertFalse(GestureRules.isPaper(tapY: 90, lineTop: 100, lineBottom: 130))
        XCTAssertTrue(GestureRules.isPaper(tapY: 150, lineTop: 100, lineBottom: 130))
        XCTAssertTrue(GestureRules.isPaper(tapY: 80, lineTop: 100, lineBottom: 130))
    }

    func testExitBeginsOnlyForQuickUpwardVerticalDrags() {
        let h: CGFloat = 874
        // 快、往上、很竖:起
        XCTAssertTrue(GestureRules.exitBegins(velocity: CGPoint(x: 40, y: -600), heldFor: 0.08, startY: 500, height: h))
        // 往下:不起(往下拉不是合书)
        XCTAssertFalse(GestureRules.exitBegins(velocity: CGPoint(x: 0, y: 600), heldFor: 0.08, startY: 500, height: h))
        // 偏横(仿真翻页的地盘:横的 ≥ 竖的一半):不起
        XCTAssertFalse(GestureRules.exitBegins(velocity: CGPoint(x: 300, y: -500), heldFor: 0.08, startY: 500, height: h))
        // 长按过(选字后拖拖柄):不起
        XCTAssertFalse(GestureRules.exitBegins(velocity: CGPoint(x: 0, y: -600), heldFor: 0.6, startY: 500, height: h))
        // 从屏底系统那一条起:不起
        XCTAssertFalse(GestureRules.exitBegins(velocity: CGPoint(x: 0, y: -600), heldFor: 0.05, startY: h - 20, height: h))
    }

    func testExitAndFoldDirectionsDoNotOverlap() {
        // 仿真翻页起手条件:|vx| > |vy| * 0.5;上滑起手条件:|vy| > |vx| * 2。扫一圈方向,两者不能同时成立
        for deg in stride(from: 0.0, to: 360.0, by: 1.0) {
            let a = deg * .pi / 180
            let v = CGPoint(x: cos(a) * 800, y: sin(a) * 800)
            let fold = abs(v.x) > abs(v.y) * 0.5
            let exit = GestureRules.exitBegins(velocity: v, heldFor: 0.05, startY: 400, height: 874)
            XCTAssertFalse(fold && exit, "方向 \(deg)° 两个手势都起了")
        }
    }

    func testExitCommit() {
        let h: CGFloat = 874       // 距离 = min(160, 174.8) = 160
        XCTAssertEqual(GestureRules.exitDistance(height: h), 160)
        XCTAssertTrue(GestureRules.exitCommits(dy: -170, vy: 0, height: h))
        XCTAssertFalse(GestureRules.exitCommits(dy: -120, vy: 0, height: h))
        // 甩得快:推出一小段就算
        XCTAssertTrue(GestureRules.exitCommits(dy: -60, vy: -1200, height: h))
        XCTAssertFalse(GestureRules.exitCommits(dy: -30, vy: -1200, height: h))
        // 推过了线又往回拉:不合
        XCTAssertFalse(GestureRules.exitCommits(dy: -200, vy: 400, height: h))
        // 矮屏(分屏的小窗):距离按屏高两成,不低于 80
        XCTAssertEqual(GestureRules.exitDistance(height: 300), 80)
    }

    func testExitLiftRubberBands() {
        let h: CGFloat = 874
        XCTAssertEqual(GestureRules.exitLift(dy: 30, height: h), 0)          // 往下不动
        XCTAssertEqual(GestureRules.exitLift(dy: -100, height: h), -100)     // 线内跟手
        XCTAssertEqual(GestureRules.exitLift(dy: -260, height: h), -(160 + 100 * 0.35), accuracy: 0.001)   // 线外越推越沉
        XCTAssertEqual(GestureRules.exitProgress(dy: -80, height: h), 0.5, accuracy: 0.001)
        XCTAssertEqual(GestureRules.exitProgress(dy: -400, height: h), 1)
        XCTAssertEqual(GestureRules.exitProgress(dy: 50, height: h), 0)
    }

    func testPinchLevels() {
        let std = TextSize.standard.rawValue
        XCTAssertEqual(GestureRules.pinchLevel(base: std, scale: 1), std)
        XCTAssertEqual(GestureRules.pinchLevel(base: std, scale: 1.1), std)         // 不到一档不动
        XCTAssertEqual(GestureRules.pinchLevel(base: std, scale: 1.2), std + 1)
        XCTAssertEqual(GestureRules.pinchLevel(base: std, scale: 1.45), std + 2)
        XCTAssertEqual(GestureRules.pinchLevel(base: std, scale: 4), TextSize.allCases.count - 1)   // 封顶
        XCTAssertEqual(GestureRules.pinchLevel(base: std, scale: 0.8), std - 1)
        XCTAssertEqual(GestureRules.pinchLevel(base: std, scale: 0.2), 0)           // 封底
        XCTAssertEqual(GestureRules.pinchLevel(base: std, scale: 0), std)
    }

    func testCardSwipe() {
        let w: CGFloat = 360        // 距离 = min(110, 100.8) = 100.8
        XCTAssertEqual(GestureRules.cardSwipe(dx: 120, vx: 0, width: w), .right)
        XCTAssertEqual(GestureRules.cardSwipe(dx: -120, vx: 0, width: w), .left)
        XCTAssertNil(GestureRules.cardSwipe(dx: 60, vx: 0, width: w))
        XCTAssertEqual(GestureRules.cardSwipe(dx: 50, vx: 900, width: w), .right)      // 甩
        XCTAssertNil(GestureRules.cardSwipe(dx: 130, vx: -600, width: w))              // 滑过去又往回拉
        XCTAssertNil(GestureRules.cardSwipe(dx: -130, vx: 600, width: w))
        XCTAssertTrue(GestureRules.isHorizontal(CGSize(width: 40, height: 10)))
        XCTAssertFalse(GestureRules.isHorizontal(CGSize(width: 20, height: 18)))       // 斜着的交给滚动
    }

    func testPullClose() {
        XCTAssertFalse(GestureRules.pullCloses(overscroll: 60))
        XCTAssertTrue(GestureRules.pullCloses(overscroll: 95))
        XCTAssertEqual(GestureRules.pullProgress(overscroll: 45), 0.5, accuracy: 0.001)
        XCTAssertEqual(GestureRules.pullProgress(overscroll: -20), 0)
    }

    func testReaderHintListsOnlyEnabled() {
        XCTAssertEqual(GestureRules.readerHint(Set(DeskGesture.allCases)), "点页边翻页 · 上滑合上书 · 双指调字号")
        XCTAssertEqual(GestureRules.readerHint([.swipeExit]), "上滑合上书")
        XCTAssertNil(GestureRules.readerHint([.cardSwipe, .pullClose, .tapChrome]))
    }

    func testGestureSwitchesDefaultOn() {
        let g = DeskGesture.pinchSize
        let saved = UserDefaults.standard.object(forKey: g.key)
        defer { UserDefaults.standard.set(saved, forKey: g.key) }
        UserDefaults.standard.removeObject(forKey: g.key)
        XCTAssertTrue(g.isOn)
        UserDefaults.standard.set(false, forKey: g.key)
        XCTAssertFalse(g.isOn)
        // 键都不重、都在 desk.gesture. 下
        XCTAssertEqual(Set(DeskGesture.allCases.map(\.key)).count, DeskGesture.allCases.count)
        XCTAssertTrue(DeskGesture.allCases.allSatisfy { $0.key.hasPrefix("desk.gesture.") })
    }
}
