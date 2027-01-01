import Foundation
import Observation
import UIKit

/// 云同步(与网站同一个 POST /api/sync)。只在登录后联网;未登录时各项数据照常只存本机。
///
/// 同步的键:
/// - `highlights` / `readDays` / `finished` / `reviews`:逐条合并的键(服务端按记录里的 at 取新者,删除走墓碑)。只推本机改过的那几条。
///   `reviews`(温习进度,2026-12-07)是后加的键:服务端没登记它时整包 400,所以只在某一轮回包里见到 `reviews`(= 服务端认它)以后才推,
///   之前改的先攒着(dirty 不清),认了以后的下一轮一起推。
///   `drillRecs`(背诵与自测「会了 / 再来」,2026-12-07,见 DrillSync)同此:回包 keys 里见到它才推。
/// - `readPos`:整值新者胜。先取云端值,只改自己读过的那些 slug,其余原样带回;书桌的条目多带 at、dev。
/// - `corpusMarks` / `corpusNotes` / `bookmarks`:网站上的收藏与批注,只取不推(KeptStore,2027-01-01)。
/// - `settings`:整值新者胜,是网站的设置。其中 `shareReading == false`(「把我的研读时长计入账号」关着)时,时长不推也不取。
///   先取云端值,只合进书桌自己的字段(deskGoal)再推,不动网站写的其余字段。
///
/// 增量回传(2026-12-07,docs/sync-delta.md):请求带 `since`(上一轮回包的 `cursor`;没有就是 null = 要整表),
/// 新服务端回 `delta: true`,data 里只放 since 之后云端变过的条目、以及本机交上去却没被采纳的条目;逐条合并的键是「部分表」,
/// 并入规则本来就是逐条比时间,照旧。整值键 readPos / settings 没变就不回,本机缓存云端那份(Meta.cloud)做底。
/// 老服务端不认 since、回包没有 delta 标记:照旧当整表处理,游标作废。本机某张表一时读不出(held)没并进去时游标不前进,下一轮再取。
///
/// 节奏:本机有改动后约 15 秒推一次(其间再改就顺延,最长不超过 60 秒);退到后台立即推;启动与回到前台拉一次;
/// 失败按 15 秒起翻倍退避(封顶 10 分钟)重试,不弹错。
///
/// 进度冲突只提示不自动跳:拉到云端的某本书位置与本机不同、且不是本机上次推上去的,就记进 `pending`,
/// 阅读页打开这本书时出一条小提示;选过的位置不再问。
@MainActor
@Observable
final class SyncEngine {
    static let shared = SyncEngine()

    private(set) var syncing = false
    private(set) var failing = false
    private(set) var lastSyncAt: Date?
    /// 学习时长跟不跟账号走(网站设置里的开关;关着时只记在本机)。
    private(set) var readingShared = true
    /// 云端(另一台设备)读到的位置:书 → 章(书内序号)、段。
    private(set) var pending: [String: ReadPos] = [:]

    private struct Meta: Codable {
        var seen: [String: String] = [:]      // slug → 上次见到的云端位置「ch:seg」
        var pushed: [String: String] = [:]    // slug → 本机上次推上去的位置
        var dismissed: [String: String] = [:] // 书 → 用户已经选过的那个云端位置「no:seg」
        var pending: [String: ReadPos] = [:]
        var lastSyncAt: Date?
        /// 服务端认不认 `reviews` 键(上一轮回包里有没有它)。老服务端不认时推了会整包 400。
        var reviewsOK: Bool? = nil
        /// 服务端认不认 `drillRecs` 键(同 reviewsOK)。
        var drillOK: Bool? = nil
        /// 服务端认不认 `studyList` / `chapterMarks`(同 reviewsOK,两个键同时上的)。
        var shufangOK: Bool? = nil
        /// 取过网站的收藏与批注没有(2027-01-01 起取;nil = 游标已经越过它们,头一回要整表)。
        var keptOK: Bool? = nil
        /// 账号里「把我的研读时长计入账号」关着(网站的设置);nil = 开着。
        var readingOff: Bool? = nil
        /// 增量同步游标(服务端上一轮回包的 cursor,毫秒);nil = 下一轮要整表。
        var cursor: Int64? = nil
        /// 整值键云端那份的缓存(JSON 的 {value, at}):增量回包里没变的键不回,拿这份做底。
        /// 可选:老版本存下的 Meta 没有这一项,非可选会让整份解码失败、丢掉 seen / pushed。
        var cloud: [String: Data]? = nil
    }
    @ObservationIgnored private var meta = Meta()
    @ObservationIgnored private var timer: Task<Void, Never>?
    @ObservationIgnored private var firstDirty: Date?
    @ObservationIgnored private var failures = 0
    @ObservationIgnored private var retryAt: Date?
    @ObservationIgnored private var again = false
    @ObservationIgnored private var loginMerge = false
    @ObservationIgnored private var lastPull = Date.distantPast

    static let debounce: TimeInterval = 15
    static let maxWait: TimeInterval = 60

    init() {
        if let d = UserDefaults.standard.data(forKey: "desk.sync.meta"), let m = try? JSONDecoder().decode(Meta.self, from: d) {
            meta = m; pending = m.pending; lastSyncAt = m.lastSyncAt
            // 上一版不认这两个键,游标已经越过了别的设备写下的那些:头一回从头要整表
            if m.shufangOK == nil || m.keptOK == nil { meta.cursor = nil }
            readingShared = m.readingOff != true
        }
    }

    private var token: String? { AccountStore.shared.token }

    // MARK: 节奏

    /// 本机数据改了:约 15 秒后推(再改顺延,自第一次改动起最长 60 秒)。
    func noteChange() {
        guard token != nil else { return }
        let now = Date()
        if firstDirty == nil { firstDirty = now }
        var at = min(now.addingTimeInterval(Self.debounce), firstDirty!.addingTimeInterval(Self.maxWait))
        if let r = retryAt, r > at { at = r }      // 正在退避:不提前
        dlog("noteChange → push in \(Int(at.timeIntervalSinceNow))s")
        schedule(at: at)
    }

    /// 启动、回到前台:拉一次(3 秒内不重复)。
    func appActive() {
        guard token != nil, Date().timeIntervalSince(lastPull) > 3 else { return }
        lastPull = Date()
        Task { await run() }
    }

    /// 退到后台:先让时钟结清,立即推一次(向系统要一点后台时间)。
    func appBackground() {
        ReadClock.active?.settle()
        ReadDaysStore.shared.flush()          // 时长是合并写的:退到后台前落盘
        ReadTotalsStore.shared.flush()        // 累计卷同样是合并写的(本机派生,不进同步)
        guard token != nil else { return }
        var bg = UIBackgroundTaskIdentifier.invalid
        bg = UIApplication.shared.beginBackgroundTask(withName: "desk.sync") { UIApplication.shared.endBackgroundTask(bg) }
        Task {
            await run()
            UIApplication.shared.endBackgroundTask(bg)
        }
    }

    /// 「立即同步」。
    func syncNow() { retryAt = nil; failures = 0; Task { await run() } }

    private func schedule(at: Date) {
        timer?.cancel()
        let wait = max(0, at.timeIntervalSinceNow)
        timer = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            guard !Task.isCancelled, let self else { return }
            // 另起一个任务去跑:run() 开头会取消待发的定时器,不能让它把自己这一轮的网络请求也取消掉
            self.timer = nil
            Task { await self.run() }
        }
    }

    // MARK: 登录 / 登出

    /// 刚登录:把本机已有的数据与云端合并(逐条合并的键全部推一遍;readPos 先比对、按冲突规则走)。
    func didLogin() {
        meta = Meta()
        pending = [:]
        lastSyncAt = nil
        readingShared = true
        loginMerge = true
        KeptStore.shared.resetAll()
        HighlightStore.shared.markAllDirty()
        ReadDaysStore.shared.markAllDirty()
        FinishedStore.shared.markAllDirty()
        ReviewStore.shared.markAllDirty()
        DrillSync.shared.markAllDirty()
        RecStore.list.markAllDirty(); RecStore.marks.markAllDirty()
        DeskSettings.shared.markDirty()
        save()
        retryAt = nil; failures = 0
        Task { await run() }
    }

    /// 登出:本机数据都留着,只忘掉与这个账号的同步记录。
    func didLogout() {
        timer?.cancel(); timer = nil
        meta = Meta()
        pending = [:]
        lastSyncAt = nil
        readingShared = true
        failing = false
        failures = 0; retryAt = nil; firstDirty = nil
        save()
    }

    // MARK: 一轮

    private func run() async {
        guard let t = token else { return }
        dlog("run (syncing=\(syncing))")
        if syncing { again = true; return }
        syncing = true
        timer?.cancel(); timer = nil
        firstDirty = nil
        do {
            try await cycle(t)
            failures = 0; retryAt = nil; failing = false
            lastSyncAt = Date()
            lastPull = Date()
            meta.lastSyncAt = lastSyncAt
            save()
        } catch let e as API.Failure where e.status == 401 {
            syncing = false
            AccountStore.shared.dropSession()
            return
        } catch {
            dlog("failed: \(error) [\(API.lastNetError)]")
            failures += 1
            failing = true
            let delay = min(600, Self.debounce * pow(2, Double(failures - 1)))
            retryAt = Date().addingTimeInterval(delay)
            schedule(at: retryAt!)
        }
        syncing = false
        if again {
            again = false
            if failures == 0 { await run() }
        }
    }

    private var nowMS: Int64 { Int64(Date().timeIntervalSince1970 * 1000) }

    private func cycle(_ t: String) async throws {
        // ① 逐条合并的键:只推改过的那几条;响应里是云端合并后的全部键,顺带就是一次拉取
        let hs = HighlightStore.shared, rd = ReadDaysStore.shared, fin = FinishedStore.shared
        hs.retryHeld(); rd.retryHeld()
        // 本机记录文件一时读不出(held):这一份先不推(内存里只有读不出以后新记的,推上去会盖掉云端)
        let rv = ReviewStore.shared
        rv.retryHeld()
        let hSnap = hs.held ? [:] : hs.dirty.stamps, rSnap = rd.held || !readingShared ? [:] : rd.dirty.stamps, fSnap = fin.dirty.stamps
        let vSnap = (rv.held || meta.reviewsOK != true) ? [:] : rv.dirty.stamps
        let dr = DrillSync.shared
        let dSnap = meta.drillOK != true ? [:] : dr.dirty.stamps
        let sl = RecStore.list, cm = RecStore.marks
        let lSnap = meta.shufangOK != true ? [:] : sl.dirty.stamps, cSnap = meta.shufangOK != true ? [:] : cm.dirty.stamps
        var data: [String: Any] = [:]
        func pack(_ snap: [String: Int], _ wire: (String) -> [String: Any]?) -> [String: Any]? {
            var m: [String: Any] = [:]
            for k in snap.keys { if let w = wire(k) { m[k] = w } }
            return m.isEmpty ? nil : ["value": m, "at": nowMS]
        }
        if let v = pack(hSnap, hs.wire) { data["highlights"] = v }
        if let v = pack(rSnap, rd.wire) { data["readDays"] = v }
        if let v = pack(fSnap, fin.wire) { data["finished"] = v }
        if let v = pack(vSnap, rv.wire) { data["reviews"] = v }
        if let v = pack(dSnap, dr.wire) { data["drillRecs"] = v }
        if let v = pack(lSnap, sl.wire) { data[sl.name] = v }
        if let v = pack(cSnap, cm.wire) { data[cm.name] = v }
        dlog("push① \(data.keys.sorted()) h=\(hSnap.count) r=\(rSnap.count) f=\(fSnap.count) v=\(vSnap.count) d=\(dSnap.count)")
        let since: Any = meta.cursor.map { NSNumber(value: $0) } ?? NSNull()
        let r1 = try await API.call("POST", "sync", body: ["data": data, "since": since], token: t, timeout: 30)
        hs.clearDirty(hSnap); rd.clearDirty(rSnap); fin.clearDirty(fSnap); rv.clearDirty(vSnap); dr.clearDirty(dSnap); sl.clearDirty(lSnap); cm.clearDirty(cSnap)
        var cache = meta.cloud ?? [:]
        let a1 = Self.absorb(r1, sent: [:], cache: &cache)
        meta.cloud = cache
        let d1 = a1.view
        dlog("pull① delta=\(a1.delta) keys=\(((r1["data"] as? [String: Any]) ?? [:]).keys.sorted())")
        // 服务端认不认 reviews:回包里有它就认(增量回包看 keys 清单)。头一回认出来、本机又有攒着的温习改动:这一轮完了再跑一轮推上去
        let ok = a1.keys.map { $0.contains("reviews") } ?? (d1["reviews"] != nil)
        if ok, meta.reviewsOK != true, !rv.dirty.isEmpty { again = true }
        meta.reviewsOK = ok
        let dOK = a1.keys.map { $0.contains("drillRecs") } ?? (d1["drillRecs"] != nil)
        if dOK, meta.drillOK != true, !dr.dirty.isEmpty { again = true }
        meta.drillOK = dOK
        let sOK = a1.keys.map { $0.contains(sl.name) } ?? (d1[sl.name] != nil)
        if sOK, meta.shufangOK != true, !sl.dirty.isEmpty || !cm.dirty.isEmpty { again = true }
        meta.shufangOK = sOK
        let reopened = noteReadingSwitch(((d1["settings"] as? [String: Any])?["value"] as? [String: Any])?["shareReading"] as? Bool != false)
        // 逐条合并的表在后台解好,主线程只做比较与并入(走查 P-8;新服务端只回变了的条目,老服务端仍是整表)
        let parsed = await Task.detached(priority: .utility) { RemoteTables(d1) }.value
        apply(d1, parsed)
        // 游标:老服务端作废;本机哪张表一时读不出、云端的没并进去,游标不前进(下一轮从旧游标再取)
        if !a1.delta { meta.cursor = nil }
        else if !(hs.held || rd.held || rv.held || sl.held || cm.held || KeptStore.shared.held) { meta.cursor = a1.cursor }
        if reopened { meta.cursor = nil }
        if !KeptStore.shared.held { meta.keptOK = true }

        if loginMerge {
            // 登录那一刻:本机有位置、云端没提示冲突的书,把本机位置推上去(有冲突的先不推,等用户选)
            loginMerge = false
            ProgressStore.shared.markAllDirty(ProgressStore.shared.pos.keys.filter { pending[$0] == nil })
        }

        // ② 整值新者胜的键:拿 ① 取回的云端值做底,只改自己的部分
        let pSnap = ProgressStore.shared.dirty.stamps
        let settingsDirty = DeskSettings.shared.dirty
        guard !pSnap.isEmpty || settingsDirty else { return }
        var data2: [String: Any] = [:]
        var commits: [(String, String)] = []
        if !pSnap.isEmpty, let rp = d1["readPos"] as? [String: Any] {
            var v = rp["value"] as? [String: Any] ?? [:]
            let cloudAt = (rp["at"] as? NSNumber)?.int64Value ?? 0
            var any = false
            for b in pSnap.keys {
                guard let p = ProgressStore.shared.pos[b], let c = chapter(book: b, no: p.ch) else { continue }
                v[c.src.slug] = ["ch": c.src.ch, "seg": p.seg, "at": API.iso(p.at), "dev": rd.dev]
                commits.append((c.src.slug, "\(c.src.ch):\(p.seg)"))
                any = true
            }
            if any { data2["readPos"] = ["value": v, "at": max(nowMS, cloudAt + 1)] }
        }
        let settingsStamp = Date()
        if settingsDirty {
            let st = d1["settings"] as? [String: Any]
            var v = st?["value"] as? [String: Any] ?? [:]
            for (k, x) in DeskSettings.shared.fields { v[k] = x }
            let cloudAt = (st?["at"] as? NSNumber)?.int64Value ?? 0
            data2["settings"] = ["value": v, "at": max(nowMS, cloudAt + 1)]
        }
        if data2.isEmpty { ProgressStore.shared.clearDirty(pSnap); return }
        dlog("push② \(data2.keys.sorted())")
        // 第二轮也带游标:不带就成了老客户端、整表回传;这一轮回包里的逐条表不并(游标不动,下一轮会再取到)
        let since2: Any = meta.cursor.map { NSNumber(value: $0) } ?? NSNull()
        let r2 = try await API.call("POST", "sync", body: ["data": data2, "since": since2], token: t, timeout: 30)
        var cache2 = meta.cloud ?? [:]
        let d2 = Self.absorb(r2, sent: data2, cache: &cache2).view
        meta.cloud = cache2
        ProgressStore.shared.clearDirty(pSnap)
        if settingsDirty { DeskSettings.shared.pushed(at: settingsStamp) }
        for (slug, sig) in commits { meta.pushed[slug] = sig; meta.seen[slug] = sig }
        if let rp = d2["readPos"] as? [String: Any] { detect(rp["value"]) }
        save()
    }

    /// 整值键(readPos / settings)在缓存里保有云端那份。
    nonisolated static let cachedKeys = ["readPos", "settings"]

    /// 读一份 /sync 回包:更新整值键缓存,返回「云端视图」(回包 data,缺的整值键用缓存补上)。
    /// - sent: 这一轮交上去的整值键条目。增量回包里没有它 = 云端合并结果与交上去的相同,缓存记交上去的那份。
    /// - 老服务端(没有 delta 标记)是整表:缓存照回包重建,游标为 nil。
    nonisolated static func absorb(_ r: [String: Any], sent: [String: Any], cache: inout [String: Data])
        -> (view: [String: Any], delta: Bool, cursor: Int64?, keys: [String]?) {
        let d = r["data"] as? [String: Any] ?? [:]
        let delta = r["delta"] as? Bool == true
        var view = d
        for k in cachedKeys {
            if let e = d[k] { cache[k] = try? JSONSerialization.data(withJSONObject: e) }
            else if !delta { cache[k] = nil }
            else if let s = sent[k] { cache[k] = try? JSONSerialization.data(withJSONObject: s) }
            if view[k] == nil, delta, let raw = cache[k], let e = try? JSONSerialization.jsonObject(with: raw) { view[k] = e }
        }
        let cursor = delta ? (r["cursor"] as? NSNumber)?.int64Value : nil
        return (view, delta, cursor, delta ? r["keys"] as? [String] : nil)
    }

    /// 同步回来的逐条合并表,解好的样子(后台线程上解,见 cycle)。增量回包里是「部分表」,并入规则照旧逐条比时间。
    struct RemoteTables {
        var highlights: [HighlightStore.Remote]?
        var readDays: [(key: String, day: ReadDay)]?
        var finished: [(key: String, rec: FinishedStore.Rec)]?
        var reviews: [ReviewStore.Remote]?
        var drill: [DrillSync.Remote]?
        var list: [(key: String, rec: RecStore.Rec)]?
        var marks: [(key: String, rec: RecStore.Rec)]?
        var kept: [(key: String, rec: KeptStore.Rec)]
        nonisolated init(_ d: [String: Any]) {
            func value(_ k: String) -> [String: Any]? { (d[k] as? [String: Any])?["value"] as? [String: Any] }
            highlights = value("highlights").map(HighlightStore.parseRemote)
            readDays = value("readDays").map(ReadDaysStore.parseRemote)
            finished = value("finished").map(FinishedStore.parseRemote)
            reviews = value("reviews").map(ReviewStore.parseRemote)
            drill = value("drillRecs").map(DrillSync.parseRemote)
            list = value("studyList").map(RecStore.parseRemote)
            marks = value("chapterMarks").map(RecStore.parseRemote)
            kept = KeptStore.wireKeys.flatMap { k in value(k).map { KeptStore.parseRemote(k, $0) } ?? [] }
        }
    }

    private func apply(_ d: [String: Any], _ t: RemoteTables) {
        if let m = t.highlights { HighlightStore.shared.applyRemote(parsed: m) }
        if readingShared, let m = t.readDays { ReadDaysStore.shared.applyRemote(parsed: m) }
        if let m = t.finished { FinishedStore.shared.applyRemote(parsed: m) }
        if let m = t.reviews { ReviewStore.shared.applyRemote(parsed: m, known: Set(HighlightStore.shared.items.map(\.id))) }
        if let m = t.drill { DrillSync.shared.applyRemote(parsed: m) }
        if let m = t.list { RecStore.list.applyRemote(parsed: m) }
        if let m = t.marks { RecStore.marks.applyRemote(parsed: m) }
        if !t.kept.isEmpty { KeptStore.shared.applyRemote(parsed: t.kept) }
        if let s = d["settings"] as? [String: Any], let v = s["value"] as? [String: Any], let at = (s["at"] as? NSNumber)?.doubleValue {
            DeskSettings.shared.applyRemote(v, at: Date(timeIntervalSince1970: at / 1000))
        }
        if let rp = d["readPos"] as? [String: Any] { detect(rp["value"]) }
        save()
    }

    /// 网站上把「计入账号」关了 / 开了。关着时本机的先攒着;重新打开,全部补推一遍(关着那段时间服务端一律不收)。
    /// 回 true = 刚重新打开:关着时略过的云端时长要从头取,游标作废。
    private func noteReadingSwitch(_ on: Bool) -> Bool {
        guard on != readingShared else { return false }
        readingShared = on
        meta.readingOff = on ? nil : true
        ReadDaysStore.shared.markAllDirty()
        if on { again = true }
        return on
    }

    // MARK: 进度冲突

    /// 看云端 readPos 里哪些 slug 变了(与上次见到的不同)、又不是本机推的:按书归拢,与本机位置比。
    private func detect(_ value: Any?) {
        guard let v = value as? [String: Any] else { return }
        struct Cand { var no: Int; var seg: Int; var at: Date? }
        var cands: [String: Cand] = [:]
        for (slug, raw) in v {
            guard let r = raw as? [String: Any], let ch = (r["ch"] as? NSNumber)?.intValue else { continue }
            let seg = (r["seg"] as? NSNumber)?.intValue ?? 0
            let sig = "\(ch):\(seg)"
            if meta.seen[slug] == sig { continue }
            guard let (book, no) = locate(slug: slug, ch: ch) else { continue }   // 这本书的内容包还没下:下次再看
            meta.seen[slug] = sig
            if meta.pushed[slug] == sig { continue }
            let at = API.date(r["at"])
            if let c = cands[book], (c.at ?? .distantPast) >= (at ?? .distantPast) { continue }
            cands[book] = Cand(no: no, seg: seg, at: at)
        }
        for (b, c) in cands {
            guard let local = ProgressStore.shared.pos[b] else {
                ProgressStore.shared.adoptRemote(b, ch: c.no, seg: c.seg, at: c.at ?? Date())   // 本机没读过这本:直接用云端的位置
                continue
            }
            if local.ch == c.no && local.seg == c.seg { pending[b] = nil; continue }
            if let at = c.at, at < local.at { continue }                // 云端那条比本机旧,不打扰
            if meta.dismissed[b] == "\(c.no):\(c.seg)" { continue }
            pending[b] = ReadPos(ch: c.no, seg: c.seg, at: c.at ?? Date())
        }
        meta.pending = pending
    }

    /// 用户对提示做了选择(跳过去 / 留在这里):这个位置不再问。
    func resolve(_ book: String) {
        guard let p = pending[book] else { return }
        meta.dismissed[book] = "\(p.ch):\(p.seg)"
        pending[book] = nil
        meta.pending = pending
        save()
    }

    /// 本机自己读到了云端那个位置:提示自然消失。
    func localMoved(_ book: String, ch: Int, seg: Int) {
        guard let p = pending[book], p.ch == ch, p.seg == seg else { return }
        pending[book] = nil
        meta.pending = pending
        save()
    }

    // MARK: 坐标换算(书桌的书 · 章序号 ↔ 站内 slug · 章号)

    private func chapter(book: String, no: Int) -> Chapter? {
        guard let b = Library.shared.book(book), let p = Library.shared.pack(b) else { return nil }
        return p.chapter(no)
    }

    private func locate(slug: String, ch: Int) -> (String, Int)? {
        for b in Library.shared.allBooks {
            guard let p = PackSummaries.shared.of(b) else { continue }
            if let o = p.overview, o.slug == slug, o.ch == ch { return (b.id, 0) }
            if let i = p.srcs.firstIndex(where: { $0.slug == slug && $0.ch == ch }) { return (b.id, i + 1) }
        }
        return nil
    }

    private func save() {
        meta.pending = pending
        if let d = try? JSONEncoder().encode(meta) { UserDefaults.standard.set(d, forKey: "desk.sync.meta") }
    }

    private func dlog(_ s: String) {
        #if DEBUG
        // 调试:追加到 Library/Caches/desksync.log(模拟器里看节奏用)
        let f = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("desksync.log")
        let line = "\(API.iso(Date())) \(s)\n"
        if let h = try? FileHandle(forWritingTo: f) { h.seekToEndOfFile(); h.write(Data(line.utf8)); try? h.close() }
        else { try? Data(line.utf8).write(to: f) }
        #endif
    }

    // MARK: 界面用

    func statusText(now: Date = Date()) -> String {
        if failing { return "等待联网" }
        guard let t = lastSyncAt else { return syncing ? "正在同步…" : "还没同步" }
        let s = now.timeIntervalSince(t)
        if s < 60 { return "刚刚同步" }
        if s < 3600 { return "\(Int(s / 60)) 分钟前同步" }
        if s < 86400 { return "\(Int(s / 3600)) 小时前同步" }
        return "\(Int(s / 86400)) 天前同步"
    }
}
