import XCTest
@testable import Desk

/// 云同步增量回传(2026-12-07,docs/sync-delta.md):回包的读法与整值键缓存,新老服务端两个方向。
final class SyncDeltaTests: XCTestCase {
    private func json(_ d: Data?) -> [String: Any]? { d.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } }

    /// 老服务端:没有 delta 标记 = 整表。缓存照回包重建(回包没有的键清掉),游标为 nil。
    func testOldServerFullResponseRebuildsCache() {
        var cache: [String: Data] = ["settings": try! JSONSerialization.data(withJSONObject: ["value": ["x": 1], "at": 1])]
        let r: [String: Any] = ["ok": true, "data": ["readPos": ["value": ["lunyu": ["ch": 1, "seg": 2]], "at": 5]]]
        let a = SyncEngine.absorb(r, sent: [:], cache: &cache)
        XCTAssertFalse(a.delta)
        XCTAssertNil(a.cursor)
        XCTAssertNil(a.keys)
        XCTAssertNil(cache["settings"])
        XCTAssertEqual((json(cache["readPos"])?["at"] as? NSNumber)?.intValue, 5)
        XCTAssertNil(a.view["settings"])
    }

    /// 新服务端增量:整值键没变不回 → 视图里用缓存补上;回了就更新缓存;游标与键清单照取。
    func testDeltaFillsUnchangedScalarsFromCache() {
        var cache: [String: Data] = [
            "readPos": try! JSONSerialization.data(withJSONObject: ["value": ["lunyu": ["ch": 3, "seg": 0]], "at": 7]),
            "settings": try! JSONSerialization.data(withJSONObject: ["value": ["deskGoal": 60], "at": 8]),
        ]
        let r: [String: Any] = [
            "ok": true, "delta": true, "cursor": NSNumber(value: Int64(1_800_000_000_123)), "keys": ["highlights", "reviews"],
            "data": [
                "settings": ["value": ["deskGoal": 90], "at": 9],
                "highlights": ["value": ["h2": ["deleted": true, "at": "2026-12-07T00:00:00.000Z"]], "at": 1],
            ],
        ]
        let a = SyncEngine.absorb(r, sent: [:], cache: &cache)
        XCTAssertTrue(a.delta)
        XCTAssertEqual(a.cursor, 1_800_000_000_123)
        XCTAssertEqual(a.keys ?? [], ["highlights", "reviews"])
        let rp = a.view["readPos"] as? [String: Any]
        XCTAssertEqual((rp?["at"] as? NSNumber)?.intValue, 7)
        XCTAssertEqual((json(cache["settings"])?["at"] as? NSNumber)?.intValue, 9)
        // 部分表照常解:只有 h2 一条墓碑
        let t = SyncEngine.RemoteTables(a.view)
        XCTAssertEqual(t.highlights?.count, 1)
        XCTAssertEqual(t.highlights?.first?.deleted, true)
        XCTAssertNil(t.readDays)
    }

    /// 交上去的整值键,增量回包里没有 = 云端合并结果就是交上去的那份:缓存记它。
    func testDeltaOmittedSentKeyCachesWhatWasSent() {
        var cache: [String: Data] = [:]
        let sent: [String: Any] = ["readPos": ["value": ["lunyu": ["ch": 4, "seg": 1]], "at": 42]]
        let r: [String: Any] = ["ok": true, "delta": true, "cursor": 10, "keys": [], "data": [:]]
        let a = SyncEngine.absorb(r, sent: sent, cache: &cache)
        XCTAssertEqual((json(cache["readPos"])?["at"] as? NSNumber)?.intValue, 42)
        XCTAssertEqual(((a.view["readPos"] as? [String: Any])?["at"] as? NSNumber)?.intValue, 42)
    }

    /// 增量的部分表并进本机:没出现在回包里的条目原样留着,墓碑生效。
    @MainActor
    func testPartialTableMergesWithoutDroppingLocal() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("desksyncdelta-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let s = HighlightStore(file: dir.appendingPathComponent("h.json"))
        func h(_ text: String, _ at: String) -> [String: Any] {
            ["book": "lunyu", "corpus": "ru", "slug": "lunyu", "ch": 1, "no": 1, "layer": "o", "seg": 0, "start": 0, "end": 2, "text": text, "color": 0, "at": at]
        }
        s.applyRemote(["a": h("学而", "2026-12-01T00:00:00.000Z"), "b": h("时习", "2026-12-01T00:00:00.000Z")])
        XCTAssertEqual(s.items.filter { !$0.deleted }.count, 2)
        // 增量回包:只有 b 的墓碑
        s.applyRemote(["b": ["deleted": true, "at": "2026-12-02T00:00:00.000Z"]])
        XCTAssertNotNil(s.get("a"), "回包里没有的条目不动")
        XCTAssertNil(s.get("b"), "墓碑生效")
    }
}
