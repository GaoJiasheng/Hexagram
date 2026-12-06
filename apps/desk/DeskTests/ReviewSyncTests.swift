import XCTest
@testable import Desk

/// 温习进度入云(`reviews` 键,2026-12-07):推上去的样子、云端来的怎么并、两台设备的记账怎么合。
@MainActor
final class ReviewSyncTests: XCTestCase {
    private var dir: URL!
    private var defaults: UserDefaults!
    private var file: URL { dir.appendingPathComponent("review.json") }

    override func setUp() async throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("deskreviewsync-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defaults = UserDefaults(suiteName: "deskreviewsync-\(UUID().uuidString)")
    }
    override func tearDown() async throws { try? FileManager.default.removeItem(at: dir) }

    private func store(_ dev: String = "ipad") -> ReviewStore { ReviewStore(file: file, defaults: defaults, dev: dev) }

    /// 评一次分:卡与本机当天的记账都标成待推;推上去的样子字段齐全,at 是 ISO 字符串(服务端按它比新旧)。
    func testAnswerMarksDirtyAndWires() throws {
        let s = store()
        s.answer("h1", .remembered, today: "2026-12-07", now: Date(timeIntervalSince1970: 1_796_000_000))
        XCTAssertEqual(s.dirty.keys, ["h1", "log|2026-12-07|ipad"])
        let w = try XCTUnwrap(s.wire("h1"))
        XCTAssertEqual(w["level"] as? Int, 1)
        XCTAssertEqual(w["due"] as? String, "2026-12-10")
        XCTAssertEqual(w["intro"] as? String, "2026-12-07")
        XCTAssertEqual(w["at"] as? String, API.iso(Date(timeIntervalSince1970: 1_796_000_000)))
        let l = try XCTUnwrap(s.wire("log|2026-12-07|ipad"))
        XCTAssertEqual(l["r"] as? Int, 1); XCTAssertEqual(l["n"] as? Int, 1)
        // 推完清掉;重开文件 dirty 还在(没推之前退出不丢)
        let s2 = store()
        XCTAssertEqual(s2.dirty.keys.count, 2)
        s2.clearDirty(s2.dirty.stamps)
        XCTAssertTrue(store().dirty.isEmpty)
    }

    /// 解析:卡、记账两种;墓碑、缺字段、坏日子的不收;级封在阶梯之内。
    func testParseRemote() {
        let at = "2026-12-07T05:00:00.000Z"
        let m: [String: Any] = [
            "h1": ["level": 9, "due": "2026-12-14", "reps": 2, "lapses": 1, "last": "2026-12-07", "intro": "2026-12-01", "off": false, "at": at],
            "h2": ["deleted": true, "at": at],
            "h3": ["level": 1, "at": at],
            "log|2026-12-07|phone": ["r": 3, "m": 1, "f": 2, "n": 1, "at": at],
            "log|bad|phone": ["r": 3, "at": at],
        ]
        let r = ReviewStore.parseRemote(m)
        XCTAssertEqual(r.count, 2)
        XCTAssertTrue(r.contains(.log(day: "2026-12-07", dev: "phone", ReviewDayLog(r: 3, m: 1, f: 2, n: 1))))
        guard case .card(let k, let c)? = r.first(where: { if case .card = $0 { return true }; return false }) else { return XCTFail() }
        XCTAssertEqual(k, "h1"); XCTAssertEqual(c.level, ReviewRule.ladder.count - 1); XCTAssertEqual(c.lapses, 1); XCTAssertEqual(c.last, "2026-12-07")
    }

    /// 并入:新的卡盖旧的、旧的不盖新的;本机已没那条划线又 30 天没动的卡不收;本机自己的记账以本机为准,
    /// 别的设备的记账与本机相加(今日已温、连续天数都算上)。并入的不再标待推。
    func testApplyRemote() {
        let s = store()
        let now = Date(timeIntervalSince1970: 1_796_000_000)
        s.answer("h1", .remembered, today: "2026-12-07", now: now)
        s.clearDirty(s.dirty.stamps)
        let older = ReviewCard(level: 0, due: "2026-12-08", reps: 1, intro: "2026-12-07", at: now.addingTimeInterval(-60))
        let newer = ReviewCard(level: 3, due: "2026-12-21", reps: 4, intro: "2026-12-01", at: now.addingTimeInterval(60))
        let ancient = ReviewCard(level: 2, due: "2026-10-01", reps: 2, intro: "2026-09-01", at: now.addingTimeInterval(-40 * 86400))
        s.applyRemote(parsed: [.card("h1", older), .card("h2", newer), .card("gone", ancient), .card("kept", ancient),
                               .log(day: "2026-12-07", dev: "phone", ReviewDayLog(r: 4, m: 0, f: 1, n: 2)),
                               .log(day: "2026-12-06", dev: "phone", ReviewDayLog(r: 2)),
                               .log(day: "2026-12-07", dev: "ipad", ReviewDayLog(r: 99))],
                      known: ["h1", "h2", "kept"], now: now)
        XCTAssertEqual(s.card("h1")?.level, 1, "旧的不盖新的")
        XCTAssertEqual(s.card("h2")?.level, 3)
        XCTAssertNil(s.card("gone"), "本机没这条划线、30 天没动:不收")
        XCTAssertEqual(s.card("kept")?.level, 2, "划线还在的老卡照收")
        XCTAssertEqual(s.doneToday("2026-12-07"), 1 + 5, "本机 1 + 手机 5;本机自己的键以本机为准")
        XCTAssertEqual(s.newToday("2026-12-07"), 1 + 2)
        XCTAssertEqual(s.streak("2026-12-07"), 2, "手机昨天温过,连续两天")
        XCTAssertTrue(s.dirty.isEmpty, "云端来的不再推回去")
        // 落盘后别的设备的记账还在
        XCTAssertEqual(store().doneToday("2026-12-07"), 6)
        // 再来一份同样的不变;更新的盖掉
        s.applyRemote(parsed: [.card("h2", newer)], known: ["h2"], now: now)
        XCTAssertEqual(s.card("h2"), newer)
    }

    /// 登录那一刻全量重推:本机的卡与本机的记账都标上;别的设备的记账不推。
    func testMarkAllDirtyAndReset() {
        let s = store()
        s.answer("h1", .fuzzy, today: "2026-12-06")
        s.answer("h2", .remembered, today: "2026-12-07")
        s.applyRemote(parsed: [.log(day: "2026-12-07", dev: "phone", ReviewDayLog(r: 1))], known: [], now: Date())
        s.clearDirty(s.dirty.stamps)
        s.markAllDirty()
        XCTAssertEqual(s.dirty.keys, ["h1", "h2", "log|2026-12-06|ipad", "log|2026-12-07|ipad"])
        s.resetAll()
        XCTAssertTrue(s.cards.isEmpty)
        XCTAssertEqual(s.doneToday("2026-12-07"), 0)
    }
}
