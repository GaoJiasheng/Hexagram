import XCTest
@testable import Desk

/// 背诵 / 自测记录入云(drillRecs,docs/sync-delta.md「drillRecs」节):键的对应、回包解读、逐条并入、经 store 并入不被旧缓存写回。
@MainActor
final class DrillSyncTests: XCTestCase {
    typealias Rec = ReciteStore.Rec

    func testKeyMapping() {
        XCTAssertEqual(DrillSync.wireGroup(localKey: "desk.recite.lunyu|名句"), "lunyu|recite|名句")
        XCTAssertEqual(DrillSync.wireGroup(localKey: "desk.quiz.lunyu|who-said"), "lunyu|who-said")
        XCTAssertEqual(DrillSync.wireGroup(localKey: "desk.quiz.daodejing|next-line|名句"), "daodejing|next-line|名句")
        XCTAssertEqual(DrillSync.wireGroup(localKey: "desk.quiz.mingli|shishen"), "mingli|shishen", "命理底座的题原样走")
        XCTAssertNil(DrillSync.wireGroup(localKey: "desk.recite.lunyu"))
        XCTAssertNil(DrillSync.wireGroup(localKey: "desk.readPath.lunyu"))
        // 来回一致
        for k in ["desk.recite.lunyu|名句", "desk.quiz.lunyu|who-said", "desk.quiz.daodejing|next-line|名句", "desk.quiz.mingli|shishen"] {
            XCTAssertEqual(DrillSync.localKey(wireGroup: DrillSync.wireGroup(localKey: k)!), k)
        }
        XCTAssertNil(DrillSync.localKey(wireGroup: "lunyu|recite"), "背诵组缺组名")
        XCTAssertNil(DrillSync.localKey(wireGroup: "lunyu"))
        // 组名里有「书桌」:推上去照网站 webWording 改口「本站」,拉回来按读法包里的组名认回
        XCTAssertEqual(DrillSync.wireGroup(localKey: "desk.recite.x|书桌上的句子"), "x|recite|本站的句子")
        XCTAssertEqual(DrillSync.localKey(wireGroup: "x|recite|本站的句子") { _ in ["书桌上的句子", "别的"] }, "desk.recite.x|书桌上的句子")
        XCTAssertEqual(DrillSync.localKey(wireGroup: "x|recite|本站的句子"), "desk.recite.x|本站的句子", "认不出就原样")
        // 「组#条」按第一个 # 切
        XCTAssertEqual(DrillSync.split("lunyu|recite|名句#3.2.学而")?.group, "lunyu|recite|名句")
        XCTAssertEqual(DrillSync.split("a#b#c")?.item, "b#c")
        XCTAssertNil(DrillSync.split("a#"))
        XCTAssertNil(DrillSync.split("ab"))
    }

    func testWireAndParse() throws {
        let r = Rec(n: 2, last: 1_765_000_000.5, again: 1_764_000_000)
        let w = DrillSync.wire(r)
        XCTAssertEqual(w["n"] as? Int, 2)
        XCTAssertEqual(w["last"] as? Double, 1_765_000_000.5)
        XCTAssertEqual(w["again"] as? Double, 1_764_000_000)
        XCTAssertEqual(API.date(w["at"])?.timeIntervalSince1970 ?? 0, 1_765_000_000.5, accuracy: 0.002, "at = 较晚一次的 ISO")
        // 走一遍 JSON(数字成了 NSNumber),解回来与原样相同
        let json = try JSONSerialization.jsonObject(with: JSONSerialization.data(withJSONObject: ["lunyu|recite|名句#1.0": w,
            "lunyu|who-said#2.3": ["deleted": true, "at": "2026-12-07T10:00:00.000Z"],
            "坏键": ["n": 1, "at": "2026-12-07T10:00:00.000Z"],
            "lunyu|who-said#9.9": ["n": 1]])) as! [String: Any]
        let ps = DrillSync.parseRemote(json).sorted { $0.item < $1.item }
        XCTAssertEqual(ps.count, 2, "坏键、没有时刻的跳过")
        XCTAssertEqual(ps[0].rec, r)
        XCTAssertEqual(ps[0].at, r.touched)
        XCTAssertNil(ps[1].rec, "墓碑")
        XCTAssertEqual(ps[1].group, "lunyu|who-said")
    }

    func testMergeRules() {
        let local: [String: Rec] = ["a": Rec(n: 1, last: 100, again: nil), "b": Rec(n: 0, last: nil, again: 200), "c": Rec(n: 3, last: 300, again: nil)]
        func rm(_ item: String, _ rec: Rec?, _ at: Double) -> DrillSync.Remote { DrillSync.Remote(group: "g", item: item, rec: rec, at: at) }
        let m = DrillSync.merge(local, [
            rm("a", Rec(n: 1, last: 100, again: 150), 150),     // 别处后来点了「再来」:收
            rm("b", Rec(n: 1, last: 180, again: nil), 180),      // 比本机旧:不收
            rm("c", nil, 300),                                    // 墓碑与本机同一时刻:本机为准
            rm("d", Rec(n: 1, last: 50, again: nil), 50),        // 本机没有:收
        ])
        XCTAssertTrue(m.changed)
        XCTAssertEqual(m.recs["a"]?.known, false)
        XCTAssertEqual(m.recs["b"], local["b"])
        XCTAssertNotNil(m.recs["c"])
        XCTAssertEqual(m.recs["d"]?.n, 1)
        let del = DrillSync.merge(local, [rm("c", nil, 301)])
        XCTAssertNil(del.recs["c"], "墓碑比本机新:删掉")
        XCTAssertFalse(DrillSync.merge(local, [rm("a", local["a"], 100)]).changed, "自己推上去又回来的一条:不算改动")
    }

    /// 经 store 并入:缓存与 UserDefaults 一起改;之后本机再 mark,不会拿旧缓存把并进来的条目抹掉;并入本身不打脏标。
    func testStoreMergeThenMarkKeepsRemote() {
        let book = "drilltest\(UInt32.random(in: 0...UInt32.max))", group = "名句"
        let k = ReciteStore.key(book, group)
        defer { UserDefaults.standard.removeObject(forKey: k) }
        let store = ReciteStore.shared
        store.mark(book, group, card: "1.0", known: true)          // 先读进缓存
        let before = DrillSync.shared.dirty.stamps.count
        store.merge(key: k, [DrillSync.Remote(group: "\(book)|recite|\(group)", item: "2.0", rec: Rec(n: 1, last: 4_000_000_000, again: nil), at: 4_000_000_000)])
        XCTAssertEqual(DrillSync.shared.dirty.stamps.count, before, "云端来的不打脏标(不回推)")
        XCTAssertEqual(store.recs(book, group)["2.0"]?.n, 1)
        store.mark(book, group, card: "3.0", known: false)
        let saved = UserDefaults.standard.data(forKey: k).flatMap { try? JSONDecoder().decode([String: Rec].self, from: $0) } ?? [:]
        XCTAssertEqual(Set(saved.keys), ["1.0", "2.0", "3.0"], "mark 写回的整组里留着并进来的那条")
        XCTAssertNotNil(DrillSync.shared.dirty.stamps["\(book)|recite|\(group)#3.0"], "本机点的打脏标")
        XCTAssertNotNil(DrillSync.shared.wire("\(book)|recite|\(group)#3.0"))
        // 清掉这次测试留下的脏标
        DrillSync.shared.clearDirty(DrillSync.shared.dirty.stamps.filter { $0.key.hasPrefix(book) })
    }

    /// 回包解读:drillRecs 表随其余逐条表一起解。
    func testRemoteTablesParsesDrill() {
        let d: [String: Any] = ["drillRecs": ["value": ["lunyu|recite|名句#1.0": ["n": 1, "last": 10.0, "at": "1970-01-01T00:00:10.000Z"]], "at": 1]]
        let t = SyncEngine.RemoteTables(d)
        XCTAssertEqual(t.drill?.count, 1)
        XCTAssertNil(SyncEngine.RemoteTables([:]).drill, "回包里没有这张表:不动本机")
    }
}
