import Foundation

/// 背诵与自测的「会了 / 再来」记录入云(键 `drillRecs`,2026-12-07,规格 docs/sync-delta.md「drillRecs」节)。
///
/// 本机两处记录(都在 UserDefaults,值是 {条键: Rec} 的 JSON)与云端平铺一层「<组>#<条>」的对应:
/// - 背诵 `desk.recite.<书>|<背诵组名>` ↔ 组 `<书>|recite|<背诵组名>`
/// - 自测 `desk.quiz.<书>|<题型>[|<背诵组名>]` ↔ 组 `<书>|<题型>[|<背诵组名>]`(命理底座 `desk.quiz.mingli|<题型>` ↔ `mingli|<题型>`)
/// 条 = 记录键原样;云端按**第一个** `#` 切组与条。值 `{n, last?, again?, at}`:last / again 是 Unix 秒(同 Rec),
/// at = 两者较晚那个的 ISO,逐条 at 新者胜;删除走墓碑 `{deleted:true, at}`(眼下两端都没有删除入口,收到时比本机那条新就删掉)。
///
/// 网站的组名过了 `webWording`(「书桌」→「本站」),推上去的组名照同一套改写;拉回来的组名有「本站」时,
/// 拿这本书读法包里的背诵组名改写后比对认回本机的组名(认不出就原样)。
///
/// 写入一律经 ReciteStore / QuizStore 的 `merge`(更新内存缓存 + UserDefaults + 通知界面),同步层不直接写 UserDefaults:
/// 两个 store 各持一份内存缓存,绕过它写的下一次 `mark()` 会拿旧缓存把整组写回、抹掉刚并进来的别处记录。
@MainActor
final class DrillSync {
    static let shared = DrillSync()

    /// 待推的条目(云端键「组#条」);存 UserDefaults,杀掉重开也不丢。
    private(set) var dirty: DirtySet
    private let defaults: UserDefaults
    static let dirtyKey = "desk.drill.dirty"
    static let recitePrefix = "desk.recite."
    static let quizPrefix = "desk.quiz."

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        dirty = defaults.data(forKey: Self.dirtyKey).flatMap { try? JSONDecoder().decode(DirtySet.self, from: $0) } ?? DirtySet()
    }

    private func save() {
        if let d = try? JSONEncoder().encode(dirty) { defaults.set(d, forKey: Self.dirtyKey) }
    }

    // MARK: 键的对应(纯函数)

    /// 同网站 build-study-assets 的 `reword`:我方文字里的「书桌」改口「本站」。
    nonisolated static func webWording(_ s: String) -> String {
        s.replacingOccurrences(of: "本书桌", with: "本站")
            .replacingOccurrences(of: "书桌上", with: "本站").replacingOccurrences(of: "书桌里", with: "本站")
            .replacingOccurrences(of: "书桌", with: "本站")
    }

    /// 本机 UserDefaults 键 → 云端的组。认不出的键返回 nil。
    nonisolated static func wireGroup(localKey k: String) -> String? {
        if k.hasPrefix(recitePrefix) {
            let rest = k.dropFirst(recitePrefix.count)
            guard let bar = rest.firstIndex(of: "|") else { return nil }
            let book = rest[..<bar], group = rest[rest.index(after: bar)...]
            guard !book.isEmpty, !group.isEmpty else { return nil }
            return "\(book)|recite|" + webWording(String(group))
        }
        if k.hasPrefix(quizPrefix) {
            let p = k.dropFirst(quizPrefix.count).split(separator: "|", maxSplits: 2, omittingEmptySubsequences: false).map(String.init)
            guard p.count >= 2, !p[0].isEmpty, !p[1].isEmpty, p[1] != "recite" else { return nil }
            return ([p[0], p[1]] + (p.count == 3 ? [webWording(p[2])] : [])).joined(separator: "|")
        }
        return nil
    }

    /// 云端的组 → 本机 UserDefaults 键。groupNames:这本书读法包里的背诵组名(把「本站」认回「书桌」用;没有就原样)。
    nonisolated static func localKey(wireGroup g: String, groupNames: (String) -> [String] = { _ in [] }) -> String? {
        let p = g.split(separator: "|", maxSplits: 2, omittingEmptySubsequences: false).map(String.init)
        guard p.count >= 2, !p[0].isEmpty, !p[1].isEmpty else { return nil }
        func back(_ name: String) -> String {
            guard name.contains("本站") else { return name }
            return groupNames(p[0]).first { $0 != name && webWording($0) == name } ?? name
        }
        if p[1] == "recite" {
            guard p.count == 3, !p[2].isEmpty else { return nil }
            return recitePrefix + p[0] + "|" + back(p[2])
        }
        return quizPrefix + ([p[0], p[1]] + (p.count == 3 ? [back(p[2])] : [])).joined(separator: "|")
    }

    /// 「组#条」按第一个 # 切。
    nonisolated static func split(_ wireKey: String) -> (group: String, item: String)? {
        guard let i = wireKey.firstIndex(of: "#") else { return nil }
        let g = String(wireKey[..<i]), it = String(wireKey[wireKey.index(after: i)...])
        return g.isEmpty || it.isEmpty ? nil : (g, it)
    }

    /// 一条推上云的样子。
    nonisolated static func wire(_ r: ReciteStore.Rec) -> [String: Any] {
        var w: [String: Any] = ["n": r.n, "at": API.iso(Date(timeIntervalSince1970: r.touched))]
        if let l = r.last { w["last"] = l }
        if let a = r.again { w["again"] = a }
        return w
    }

    /// 云端来的一条(后台线程上解好):rec 为 nil 是墓碑。at 是 Unix 秒。
    struct Remote: Equatable {
        var group: String
        var item: String
        var rec: ReciteStore.Rec?
        var at: Double
    }

    nonisolated static func parseRemote(_ map: [String: Any]) -> [Remote] {
        map.compactMap { k, raw in
            guard let (g, it) = split(k), let r = raw as? [String: Any] else { return nil }
            let at = API.date(r["at"])?.timeIntervalSince1970
            if r["deleted"] as? Bool == true {
                guard let at else { return nil }
                return Remote(group: g, item: it, rec: nil, at: at)
            }
            func num(_ f: String) -> Double? { (r[f] as? NSNumber)?.doubleValue }
            let rec = ReciteStore.Rec(n: max(0, (r["n"] as? NSNumber)?.intValue ?? 0), last: num("last"), again: num("again"))
            let t = rec.touched > 0 ? rec.touched : (at ?? 0)
            guard t > 0 else { return nil }
            return Remote(group: g, item: it, rec: rec, at: t)
        }
    }

    /// 一组记录并进云端来的几条:云端那条比本机那条新(较晚一次会了 / 再来更晚)才收;墓碑比本机新就删。同一时刻本机为准。
    nonisolated static func merge(_ local: [String: ReciteStore.Rec], _ incoming: [Remote]) -> (recs: [String: ReciteStore.Rec], changed: Bool) {
        var g = local, changed = false
        for x in incoming {
            let mine = g[x.item]?.touched ?? -1
            guard x.at > mine else { continue }
            if let r = x.rec {
                if g[x.item] != r { g[x.item] = r; changed = true }
            } else if g[x.item] != nil {
                g[x.item] = nil; changed = true
            }
        }
        return (g, changed)
    }

    // MARK: 改动与推

    /// store 里某条记了「会了 / 再来」:记脏标,约 15 秒后推。
    func changed(localKey k: String, item: String) {
        guard let g = Self.wireGroup(localKey: k) else { return }
        dirty.mark(g + "#" + item)
        save()
        SyncEngine.shared.noteChange()
    }

    /// 推之前:按脏标取本机当前那条。本机已没有的(不该有)跳过。
    func wire(_ wireKey: String) -> [String: Any]? {
        guard let (g, it) = Self.split(wireKey), let lk = Self.localKey(wireGroup: g, groupNames: Self.reciteNames),
              let r = Self.records(localKey: lk)[it] else { return nil }
        return Self.wire(r)
    }

    func clearDirty(_ snap: [String: Int]) { dirty.clear(snap); save() }

    /// 登录那一刻:本机所有背诵 / 自测记录推一遍。
    func markAllDirty() {
        for (k, recs) in Self.allLocal(defaults) {
            guard let g = Self.wireGroup(localKey: k) else { continue }
            for it in recs.keys { dirty.mark(g + "#" + it) }
        }
        save()
    }

    /// 并入云端来的条目:按组归拢,交给各自的 store 并(更新缓存与 UserDefaults)。
    func applyRemote(parsed: [Remote]) {
        var byKey: [String: [Remote]] = [:]
        for x in parsed {
            guard let lk = Self.localKey(wireGroup: x.group, groupNames: Self.reciteNames) else { continue }
            byKey[lk, default: []].append(x)
        }
        for (lk, xs) in byKey {
            if lk.hasPrefix(Self.recitePrefix) { ReciteStore.shared.merge(key: lk, xs) } else { QuizStore.shared.merge(key: lk, xs) }
        }
    }

    /// 本机有没有背诵 / 自测记录(换账号时问「并不并入」用)。
    var hasAny: Bool { Self.allLocal(defaults).values.contains { !$0.isEmpty } }

    /// 「不并入」:背诵与自测记录全部清掉,登录后由云端那一份补上。
    func resetAll() {
        for k in Self.allLocal(defaults).keys { defaults.removeObject(forKey: k) }
        ReciteStore.shared.dropCache()
        QuizStore.shared.dropCache()
        dirty.removeAll()
        save()
    }

    // MARK: 本机记录

    private static func records(localKey k: String) -> [String: ReciteStore.Rec] {
        k.hasPrefix(recitePrefix) ? ReciteStore.shared.recs(key: k) : QuizStore.shared.recs(key: k)
    }

    /// 读法包里的背诵组名(只取已在内存里的读法包,不为此去读盘)。
    nonisolated private static func reciteNames(_ book: String) -> [String] {
        MainActor.assumeIsolated { StudyStore.pack(book)?.recite.map(\.title) ?? [] }
    }

    /// UserDefaults 里全部背诵 / 自测记录:键 → {条: Rec}。
    nonisolated static func allLocal(_ d: UserDefaults) -> [String: [String: ReciteStore.Rec]] {
        var out: [String: [String: ReciteStore.Rec]] = [:]
        let dec = JSONDecoder()
        for (k, v) in d.dictionaryRepresentation() where (k.hasPrefix(recitePrefix) || k.hasPrefix(quizPrefix)) && wireGroup(localKey: k) != nil {
            if let data = v as? Data, let r = try? dec.decode([String: ReciteStore.Rec].self, from: data) { out[k] = r }
        }
        return out
    }
}
