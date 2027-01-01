import Foundation
import Observation

/// 一天在一章读了多久:与网站 readDays 同一形状。sec 活跃秒数 · n 读了几次 · at 最后改动 · c 当天在这一章读过的原文字数。
struct ReadDay: Codable, Equatable {
    var sec: Int = 0
    var n: Int = 0
    var at: Date = Date()
    var c: Int = 0
    /// 读到过章末没有(1 / 0);nil = 2027-01 以前的老记录,没记这一项(「读过」只看时长)。
    var e: Int? = nil
    /// 网站长章分屏:屏号 → [秒, 读到屏末没有]。书桌不写,只原样带着。
    var p: [String: [Int]]? = nil
}

/// 学习时长日聚合。键与网站一致:`YYYY-MM-DD|corpus|slug|ch|dev`(日期按本地时区)。别的设备的记录也存着(统计用,M4)。
/// Application Support/readDays.json。改动先记在内存里,约 2 秒内的几次合成一次写盘(走查 P-7);退到后台、同步前立即写。
/// 读盘护栏见 RecordFile(走查 U-8)。
@MainActor
@Observable
final class ReadDaysStore {
    static let shared = ReadDaysStore(totals: .shared, archive: .shared)
    private(set) var days: [String: ReadDay] = [:]
    /// 时长累计卷(走查 U-7):裁掉老日子以后「学过」不消失。纯本机派生,与这里的记录增删同步清理。
    /// 单测里构造的 store 不带它(不碰 App 的真文件)。
    @ObservationIgnored private let totals: ReadTotalsStore?
    /// 时长归档(走查 U-7 后半):裁掉的老日子折进这里,统计照算。单测里构造的 store 不带它时,裁掉就是丢掉(此前的行为)。
    @ObservationIgnored let archive: ReadArchiveStore?
    @ObservationIgnored private(set) var dirty = DirtySet()
    /// 今天已计过字数的段(`slug|ch|seg`),同一天同一段不重复计。只留当天。
    @ObservationIgnored private var counted: [String: Set<String>] = [:]
    /// 本机设备号:16 位十六进制,第一次用时生成,存着不变。
    let dev: String
    /// 文件在、却一时读不出(见 RecordFile):先不写盘、不参与同步。此时 days 里只有读不出以后新记的(从零记起),读出来后加到盘上那份上。
    @ObservationIgnored private(set) var held = false

    /// 改动流水(统计按它增量更新,走查 P-7):每改一个键记一笔「改前 · 改后」。没人取、或一次改得太多就作废,统计那边整体重算。
    struct Change { var key: String; var old: ReadDay?; var new: ReadDay? }
    @ObservationIgnored private var journal: [Change] = []
    @ObservationIgnored private var journalValid = true
    /// 每改一次加一(统计看它,不看整张 days)。
    private(set) var rev = 0

    private static let keepDays = 400
    private static let maxKeys = 2500
    private static let journalCap = 4000
    /// 几次改动合成一次写盘的等待(秒)。
    static let writeDelay: TimeInterval = 2

    private let file: URL
    nonisolated static var defaultFile: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d.appendingPathComponent("readDays.json")
    }
    private struct FileV1: Codable { var v = 1; var days: [String: ReadDay]; var dirty: DirtySet; var counted: [String: Set<String>] }
    private struct LooseV1: Decodable { var days: [String: Lossy<ReadDay>]?; var dirty: DirtySet?; var counted: [String: Set<String>]? }
    // 不再 prettyPrinted(省一半体积与编码时间);读的一方照旧认带缩进的老文件
    private static let encoder: JSONEncoder = { let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; e.outputFormatting = [.sortedKeys]; return e }()
    private static let decoder: JSONDecoder = { let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d }()

    /// 待写盘(合并写的那一次还没到)。
    @ObservationIgnored private(set) var pendingWrite = false
    @ObservationIgnored private var writeTask: Task<Void, Never>?
    /// 写过几次盘(调试与单测看合并写有没有起作用)。
    @ObservationIgnored private(set) var writes = 0

    init(file: URL = ReadDaysStore.defaultFile, dev fixedDev: String? = nil, totals: ReadTotalsStore? = nil, archive: ReadArchiveStore? = nil) {
        self.file = file
        self.totals = totals
        self.archive = archive
        if let fixedDev { dev = fixedDev }
        else if let d = UserDefaults.standard.string(forKey: "desk.dev"), d.count == 16 { dev = d }
        else {
            var bytes = [UInt8](repeating: 0, count: 8)
            _ = SecRandomCopyBytes(kSecRandomDefault, 8, &bytes)
            dev = bytes.map { String(format: "%02x", $0) }.joined()
            UserDefaults.standard.set(dev, forKey: "desk.dev")
        }
        switch RecordFile.read(file) {
        case .missing: break
        case .data(let d): adopt(d, merging: false)
        case .failed: held = true
        }
    }

    /// 吃进盘上的一份。解不开:改名留底,逐条救回,马上写一份好的。
    /// merging:内存里是「读不出期间」从零记起的增量,逐键加到盘上那份上(同步在此期间不并云端,所以内存里只有本机新记的)。
    private func adopt(_ d: Data, merging: Bool) {
        var disk: [String: ReadDay] = [:]
        var dDirty = DirtySet()
        var dCounted: [String: Set<String>] = [:]
        var repaired = false
        if let f = try? Self.decoder.decode(FileV1.self, from: d) { disk = f.days; dDirty = f.dirty; dCounted = f.counted }
        else {
            RecordFile.quarantine(file)
            if let f = try? Self.decoder.decode(LooseV1.self, from: d) {
                disk = (f.days ?? [:]).compactMapValues(\.value); dDirty = f.dirty ?? DirtySet(); dCounted = f.counted ?? [:]
            }
            repaired = true
        }
        if merging {
            for (k, v) in days {
                guard var e = disk[k] else { disk[k] = v; continue }
                e.sec += v.sec; e.n += v.n; e.c += v.c; e.at = max(e.at, v.at)
                if let x = v.e { e.e = max(e.e ?? 0, x) }
                disk[k] = e
            }
            for k in dirty.keys { dDirty.mark(k) }
            for (day, set) in counted { dCounted[day, default: []].formUnion(set) }
            journalValid = false
        }
        days = disk; dirty = dDirty; counted = dCounted
        if merging { rev += 1 }
        if repaired || merging { flush() }
    }

    /// 读不出过:再读一次,读到了就并进来。
    func retryHeld() {
        guard held else { return }
        switch RecordFile.read(file) {
        case .failed: return
        case .missing: held = false
        case .data(let d): held = false; adopt(d, merging: true)
        }
    }

    /// 改一个键,记进流水。
    private func put(_ k: String, _ v: ReadDay?) {
        let old = days[k]
        days[k] = v
        if journalValid {
            if journal.count >= Self.journalCap { journal = []; journalValid = false }
            else { journal.append(Change(key: k, old: old, new: v)) }
        }
    }

    /// 统计取走流水;nil = 流水作废过(统计整体重算一次)。取走后重新开始记。
    func drainJournal() -> [Change]? {
        defer { journal = []; journalValid = true }
        return journalValid ? journal : nil
    }

    static func day(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    /// 某一章累计秒数(全部日子、全部设备),直接扫日聚合;阅读页每拍判断「学过」用。
    func totalSec(_ src: Src) -> Int {
        let needle = "|\(src.corpus)|\(src.slug)|\(src.ch)|"
        var n = 0
        for (k, e) in days where k.dropFirst(10).hasPrefix(needle) { n += e.sec }
        return n
    }

    func key(_ src: Src, at d: Date = Date()) -> String { "\(Self.day(d))|\(src.corpus)|\(src.slug)|\(src.ch)|\(dev)" }

    /// 记一段时长。final = 一次阅读结清(次数 +1);false = 中途先存一笔(防闪退丢)。
    func addTime(_ src: Src, sec: Int, final: Bool, day: Date) {
        guard sec > 0 || final else { return }
        let k = key(src, at: day)
        var e = days[k] ?? ReadDay()
        e.sec += max(0, sec)
        e.e = e.e ?? 0
        if final { e.n += 1 }
        e.at = Date()
        put(k, e)
        changed(k)
    }

    /// 一页显示满 3 秒:把这页各段的原文字数计入(当天已计过的段跳过)。
    /// 这页的段当天都计过了:什么都不改、不写盘(走查 P-7:此前照样整份重写)。
    func addChars(_ src: Src, segs: [(seg: Int, chars: Int)], now: Date = Date()) {
        let today = Self.day(now)
        var seen = counted[today] ?? []
        let dayChanged = counted.count != 1 || counted[today] == nil
        var add = 0
        var inserted = false
        for s in segs {
            let id = "\(src.slug)|\(src.ch)|\(s.seg)"
            if seen.insert(id).inserted { add += s.chars; inserted = true }
        }
        guard inserted || dayChanged else { return }
        counted = [today: seen]
        guard add > 0 else { scheduleWrite(); return }
        let k = key(src, at: now)
        var e = days[k] ?? ReadDay()
        e.c += add
        e.e = e.e ?? 0
        e.at = Date()
        put(k, e)
        changed(k)
    }

    /// 读到了这一章的末尾(今天这一条上记一笔;记过了就不动)。书包的章不按这条规则,不记。
    func markEnd(_ src: Src, now: Date = Date()) {
        guard StudySizes.shared.chars(src) != nil else { return }
        let k = key(src, at: now)
        var e = days[k] ?? ReadDay(sec: 0, n: 0, at: now, c: 0)
        guard e.e != 1 else { return }
        e.e = 1
        e.at = now
        put(k, e)
        changed(k)
    }

    /// 这一章读到过末尾没有(任何一天、任何设备);直接扫日聚合,计时那一拍用。
    func hasEnd(_ src: Src) -> Bool {
        let needle = "|\(src.corpus)|\(src.slug)|\(src.ch)|"
        return days.contains { $0.value.e == 1 && $0.key.dropFirst(10).hasPrefix(needle) }
    }

    /// 每章最近一次的时刻(落「读过」记号时用)。
    func lastAt() -> [Src: Date] {
        var out: [Src: Date] = [:]
        for (k, e) in days { if let s = DayTotals.parse(k)?.src { out[s] = max(out[s] ?? .distantPast, e.at) } }
        return out
    }

    private func changed(_ k: String) {
        dirty.mark(k)
        prune()
        bump()
        scheduleWrite()
        SyncEngine.shared.noteChange()
    }

    private func bump() { rev += 1 }

    /// 只在越界时才扫(此前每一笔都把全部键扫一遍)。
    @ObservationIgnored private var pruneFloor = ""
    /// 裁:400 天以前的、超出 2500 条的最老几天。带归档时裁掉的折进归档(走查 U-7 后半),并且**按整天裁**——
    /// 归档靠「早于水位的都折过」防重复累加,一天折一半会让另一半永远进不去。归档一时读不出:这一次不裁(多留一阵,不丢)。
    private func prune() {
        if let archive, !archive.canFold { return }
        var floor = Self.day(Date().addingTimeInterval(-Double(Self.keepDays) * 86400))
        if let a = archive, a.through > floor { floor = a.through }
        var gone: [String] = []
        if floor != pruneFloor {
            pruneFloor = floor
            gone = days.keys.filter { $0.prefix(10) < floor }
        }
        if days.count - gone.count > Self.maxKeys {
            if archive == nil {
                let goneSet = Set(gone)
                gone += days.keys.filter { !goneSet.contains($0) }.sorted().prefix(days.count - gone.count - Self.maxKeys)
            } else {
                // 按日数,从最老的一天起整天裁,直到不超
                var perDay: [String: Int] = [:]
                for k in days.keys where k.prefix(10) >= floor { perDay[String(k.prefix(10)), default: 0] += 1 }
                var left = days.count - gone.count
                for d in perDay.keys.sorted() {
                    guard left > Self.maxKeys else { break }
                    left -= perDay[d]!
                    floor = Self.nextDay(d)
                }
                pruneFloor = floor
                gone = days.keys.filter { $0.prefix(10) < floor }
            }
        }
        // 什么都没裁就不动水位:新装的设备第一次同步拉回来的老日子还要能折进来
        guard !gone.isEmpty else { return }
        if let archive {
            archive.fold(gone.compactMap { k in days[k].map { (k, $0) } }, through: floor)
            // 归档变了:统计整体重算一次(归档那部分不走流水)
            journal = []; journalValid = false
        }
        for k in gone { put(k, nil) }
    }

    /// 后一天(YYYY-MM-DD)。
    static func nextDay(_ d: String) -> String {
        guard let x = Stats.date(d) else { return d }
        return day(Stats.add(1, to: x))
    }

    /// 早于归档水位的日子(已折进归档的):云端再送回来也不收。
    private var archivedBefore: String { archive?.through ?? "" }

    /// 合并写:约 writeDelay 秒内的改动写一次。
    private func scheduleWrite() {
        pendingWrite = true
        guard writeTask == nil else { return }
        writeTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(Self.writeDelay * 1_000_000_000))
            guard let self, !Task.isCancelled else { return }
            self.writeTask = nil
            self.flush()
        }
    }

    /// 立即写盘(退到后台、同步前、合并写到点)。
    func flush() {
        writeTask?.cancel(); writeTask = nil
        retryHeld()
        guard !held else { return }
        pendingWrite = false
        #if DEBUG
        let t0 = Date()
        #endif
        if let d = try? Self.encoder.encode(FileV1(days: days, dirty: dirty, counted: counted)) {
            try? d.write(to: file, options: .atomic)
            writes += 1
            #if DEBUG
            if Stats.perf { NSLog("DESKPERF readDays 写盘 %.2f ms (%d 条, %d 字节, 第 %d 次)", Date().timeIntervalSince(t0) * 1000, days.count, d.count, writes) }
            #endif
        }
    }

    // MARK: 云同步

    func wire(_ k: String) -> [String: Any]? {
        guard let e = days[k] else { return nil }
        var w: [String: Any] = ["sec": e.sec, "n": e.n, "at": API.iso(e.at), "c": e.c]
        if let x = e.e { w["e"] = x }
        if let p = e.p { w["p"] = p }
        return w
    }
    func markAllDirty() { for k in days.keys { dirty.mark(k) }; flush() }
    func clearDirty(_ snap: [String: Int]) { dirty.clear(snap); scheduleWrite() }

    /// 删书时连记录一起删:这本书各章的时长与字数清零(不删键:云端按并集合并,删键会被拉回来;清零的记录推上去,别的设备也跟着清零)。
    func zero(corpus: String, slug: String) {
        retryHeld()
        totals?.zero(corpus: corpus, slug: slug)      // 累计卷也清掉,否则「学过」在删了记录之后还留着(走查 U-7)
        if archive?.rows.isEmpty == false { archive?.zero(corpus: corpus, slug: slug); journalValid = false; bump() }
        let needle = "|\(corpus)|\(slug)|"
        var any = false
        for (k, e) in days where k.dropFirst(10).hasPrefix(needle) && (e.sec > 0 || e.c > 0 || e.n > 0) {
            put(k, ReadDay(sec: 0, n: 0, at: Date(), c: 0))
            dirty.mark(k); any = true
        }
        if any { bump(); flush(); SyncEngine.shared.noteChange() }
    }
    /// 书包换了版式(章号整体挪位):本机这台设备记下的这本书的时长与字数搬到新章号上,旧键清零(清零的推上云,别处跟着清)。
    /// 只搬本机设备号的键——别的设备的键由那台设备装上新版时自己搬,免得同一笔被搬两次。
    func remapOwn(corpus: String, slug: String, _ f: (Int) -> Int) {
        totals?.remap(corpus: corpus, slug: slug, f)
        if archive?.rows.isEmpty == false { archive?.remap(corpus: corpus, slug: slug, f); journalValid = false; bump() }
        let needle = "|\(corpus)|\(slug)|"
        let now = Date()
        var moved: [String: ReadDay] = [:]
        var olds: [String] = []
        for (k, e) in days where k.dropFirst(10).hasPrefix(needle) && k.hasSuffix("|\(dev)") {
            let parts = k.split(separator: "|", omittingEmptySubsequences: false)
            guard parts.count == 5, let ch = Int(parts[3]) else { continue }
            olds.append(k)
            let nk = "\(parts[0])|\(corpus)|\(slug)|\(f(ch))|\(dev)"
            var m = moved[nk] ?? ReadDay(sec: 0, n: 0, at: now, c: 0)
            m.sec += e.sec; m.n += e.n; m.c += e.c; m.at = now
            moved[nk] = m
        }
        guard !olds.isEmpty else { return }
        for k in olds where moved[k] == nil { put(k, ReadDay(sec: 0, n: 0, at: now, c: 0)); dirty.mark(k) }
        for (k, v) in moved { put(k, v); dirty.mark(k) }
        bump()
        flush()
        SyncEngine.shared.noteChange()
    }

    /// 换账号时选了「不并入」:本机的时长记录全部清掉(设备号不变)。
    func resetAll() {
        held = false                      // 用户要清空:盘上那份不再并回来
        totals?.resetAll()
        archive?.resetAll()
        days = [:]; dirty.removeAll(); counted = [:]
        journal = []; journalValid = false
        bump(); flush()
    }

    #if DEBUG
    /// 调试(DESK_PERF=1):同一份数据,照改前的写法(带缩进)与现在的写法各编码写盘 7 次,记中位数(走查 P-7 的前后对比)。
    func debugBenchWrite() {
        let old = JSONEncoder(); old.dateEncodingStrategy = .iso8601; old.outputFormatting = [.sortedKeys, .prettyPrinted]
        let f = FileV1(days: days, dirty: dirty, counted: counted)
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("readDays-bench.json")
        func med(_ e: JSONEncoder) -> (Double, Int) {
            var ts: [Double] = []; var n = 0
            for _ in 0..<7 {
                let t0 = Date()
                if let d = try? e.encode(f) { try? d.write(to: tmp, options: .atomic); n = d.count }
                ts.append(Date().timeIntervalSince(t0) * 1000)
            }
            return (ts.sorted()[3], n)
        }
        let a = med(old), b = med(Self.encoder)
        NSLog("DESKPERF bench 写盘 改前(带缩进) %.2f ms / %d 字节 · 改后 %.2f ms / %d 字节(%d 条)", a.0, a.1, b.0, b.1, days.count)
        try? FileManager.default.removeItem(at: tmp)
    }

    /// 调试入口用:整批写入(键已带日期与设备号),只写本机、不标脏(不推上云)。
    func seedDemo(_ map: [String: ReadDay]) {
        for (k, v) in map { put(k, v) }
        bump(); flush()
    }
    #endif

    func applyRemote(_ map: [String: Any]) { applyRemote(parsed: Self.parseRemote(map)) }

    /// 云端来的各条(已解好;解析放在后台做,走查 P-8)。
    nonisolated static func parseRemote(_ map: [String: Any]) -> [(key: String, day: ReadDay)] {
        map.compactMap { k, raw in
            guard let r = raw as? [String: Any], r["deleted"] as? Bool != true, let at = API.date(r["at"]) else { return nil }
            return (k, ReadDay(sec: (r["sec"] as? NSNumber)?.intValue ?? 0, n: (r["n"] as? NSNumber)?.intValue ?? 0, at: at, c: (r["c"] as? NSNumber)?.intValue ?? 0,
                               e: (r["e"] as? NSNumber)?.intValue,
                               p: (r["p"] as? [String: [Any]])?.mapValues { $0.map { ($0 as? NSNumber)?.intValue ?? 0 } }))
        }
    }

    func applyRemote(parsed: [(key: String, day: ReadDay)]) {
        retryHeld()
        guard !held else { return }       // 本机那份还没读出来:云端的先不并(下一轮同步还会带回来)
        var changed = false
        let floor = archivedBefore
        for (k, d) in parsed {
            if !floor.isEmpty, k.prefix(10) < floor { continue }      // 已折进归档(走查 U-7 后半),不再收
            if let cur = days[k], cur.at >= d.at { continue }
            put(k, d)
            changed = true
        }
        if changed { pruneFloor = ""; prune(); bump(); scheduleWrite() }     // 云端来的可能有过期的键:整张扫一遍
    }
}

/// 学完的书:键 `corpus:slug`(与网站 finished 键一致),一本书有几个 slug 就记几条。
@MainActor
@Observable
final class FinishedStore {
    static let shared = FinishedStore()
    struct Rec: Codable, Equatable { var at: Date; var deleted = false }
    private(set) var recs: [String: Rec] = [:]
    @ObservationIgnored private(set) var dirty = DirtySet()

    init() {
        let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601
        if let x = UserDefaults.standard.data(forKey: "desk.finished"), let r = try? d.decode([String: Rec].self, from: x) { recs = r }
        if let x = UserDefaults.standard.data(forKey: "desk.finished.dirty"), let r = try? JSONDecoder().decode(DirtySet.self, from: x) { dirty = r }
    }

    static func keys(_ pack: BookPack) -> [String] {
        var seen: [String] = []
        for c in pack.chapters { let k = "\(c.src.corpus):\(c.src.slug)"; if !seen.contains(k) { seen.append(k) } }
        return seen
    }

    func isFinished(_ pack: BookPack) -> Bool { Self.keys(pack).allSatisfy { recs[$0].map { !$0.deleted } ?? false } }

    func markFinished(_ pack: BookPack) {
        let now = Date()
        for k in Self.keys(pack) where recs[k].map({ $0.deleted }) ?? true { recs[k] = Rec(at: now); dirty.mark(k) }
        save()
        SyncEngine.shared.noteChange()
    }

    #if DEBUG
    func seedDemo(_ pack: BookPack, at: Date) { for k in Self.keys(pack) where recs[k] == nil { recs[k] = Rec(at: at) }; save() }
    #endif

    func wire(_ k: String) -> [String: Any]? {
        guard let r = recs[k] else { return nil }
        return r.deleted ? ["deleted": true, "at": API.iso(r.at)] : ["at": API.iso(r.at)]
    }
    func markAllDirty() { for k in recs.keys { dirty.mark(k) }; save() }
    func clearDirty(_ snap: [String: Int]) { dirty.clear(snap); save() }
    func resetAll() { recs = [:]; dirty.removeAll(); save() }
    /// 撤销学完(删书连记录一起删时):留墓碑,推上云。
    func unmark(_ k: String) {
        guard let r = recs[k], !r.deleted else { return }
        recs[k] = Rec(at: Date(), deleted: true); dirty.mark(k); save()
        SyncEngine.shared.noteChange()
    }
    var hasAny: Bool { recs.values.contains { !$0.deleted } }

    func applyRemote(_ map: [String: Any]) { applyRemote(parsed: Self.parseRemote(map)) }

    /// 云端来的各条(已解好;解析放在后台做,走查 P-8)。
    nonisolated static func parseRemote(_ map: [String: Any]) -> [(key: String, rec: Rec)] {
        map.compactMap { k, raw in
            guard let r = raw as? [String: Any], let at = API.date(r["at"]) else { return nil }
            return (k, Rec(at: at, deleted: r["deleted"] as? Bool == true))
        }
    }

    func applyRemote(parsed: [(key: String, rec: Rec)]) {
        var changed = false
        for (k, x) in parsed {
            if let cur = recs[k], cur.at >= x.at { continue }
            recs[k] = x
            changed = true
        }
        if changed { save() }
    }

    private func save() {
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601
        if let x = try? e.encode(recs) { UserDefaults.standard.set(x, forKey: "desk.finished") }
        if let x = try? JSONEncoder().encode(dirty) { UserDefaults.standard.set(x, forKey: "desk.finished.dirty") }
    }
}

/// 书桌自己的设置:跟着账号走,写在网站 settings 里自己的字段上(其余字段是网站的,原样带回)。
/// 目前只有每周目标 deskGoal(分钟,默认 120);在「我的书房」里设。
@MainActor
@Observable
final class DeskSettings {
    static let shared = DeskSettings()
    private(set) var deskGoal: Int
    @ObservationIgnored private(set) var at: Date
    @ObservationIgnored private(set) var dirty: Bool

    /// 目标的改动史(只存本机,不进同步的 settings):哪天起改成多少分钟。连续周数按「那一周生效的目标」判,
    /// 不拿现在的目标去量过去的周。第一次改目标时先补一条「此前一直是旧目标」(day = "0000-00-00")。
    struct GoalChange: Codable, Equatable { var day: String; var min: Int }
    @ObservationIgnored private(set) var history: [GoalChange]

    init() {
        let u = UserDefaults.standard
        deskGoal = u.object(forKey: "desk.goal") as? Int ?? 120
        at = u.object(forKey: "desk.goal.at") as? Date ?? .distantPast
        dirty = u.bool(forKey: "desk.goal.dirty")
        history = (u.data(forKey: "desk.goal.history")).flatMap { try? JSONDecoder().decode([GoalChange].self, from: $0) } ?? []
    }

    /// 某一周(给这一周的周日)生效的目标(分钟):这一周结束前最后一次改成的值;没有改动史就是现在的目标。
    func goal(weekEnding sunday: String) -> Int {
        history.last { $0.day <= sunday }?.min ?? history.first?.min ?? deskGoal
    }

    private func record(_ m: Int, from old: Int, on day: String) {
        if history.isEmpty { history.append(GoalChange(day: "0000-00-00", min: old)) }
        if let i = history.lastIndex(where: { $0.day <= day }), history[i].day == day { history[i].min = m }
        else { history.append(GoalChange(day: day, min: m)); history.sort { $0.day < $1.day } }
        if history.count > 200 { history.removeFirst(history.count - 200) }
    }

    /// 用户自己设过目标没有(没设过时首页卡上给「设定目标」入口)。
    var isGoalSet: Bool { at != .distantPast }

    /// 推上去时写进 settings 的字段。
    var fields: [String: Any] { ["deskGoal": deskGoal] }

    func setGoal(_ m: Int) {
        guard m != deskGoal || at == .distantPast else { return }
        if m != deskGoal { record(m, from: deskGoal, on: ReadDaysStore.day(Date())) }
        deskGoal = m; at = Date(); dirty = true
        save()
        SyncEngine.shared.noteChange()
    }

    func markDirty() { if at != .distantPast { dirty = true; save() } }
    func pushed(at stamp: Date) { if at <= stamp { dirty = false }; save() }

    /// 云端 settings 里有书桌的字段、且比本机新:用云端的。
    func applyRemote(_ settings: [String: Any], at cloudAt: Date) {
        guard !dirty, cloudAt > at, let g = (settings["deskGoal"] as? NSNumber)?.intValue, g > 0 else { return }
        if g != deskGoal { record(g, from: deskGoal, on: ReadDaysStore.day(cloudAt)) }
        deskGoal = g; at = cloudAt
        save()
    }

    /// 换账号时选了「不并入」:目标回到默认、改动史清空,登录后从云端取。
    func resetAll() { deskGoal = 120; at = .distantPast; dirty = false; history = []; save() }

    private func save() {
        let u = UserDefaults.standard
        u.set(deskGoal, forKey: "desk.goal"); u.set(at, forKey: "desk.goal.at"); u.set(dirty, forKey: "desk.goal.dirty")
        if let d = try? JSONEncoder().encode(history) { u.set(d, forKey: "desk.goal.history") }
    }

    #if DEBUG
    /// 调试:DESK_GOALHIST=2026-10-01:60,2026-11-10:300 直接写入改动史(测连续周数按当周目标判)。
    func seedHistory(_ spec: String) {
        history = spec.split(separator: ",").compactMap { p in
            let kv = p.split(separator: ":"); guard kv.count == 2, let m = Int(kv[1]) else { return nil }
            return GoalChange(day: String(kv[0]), min: m)
        }.sorted { $0.day < $1.day }
        if let last = history.last { deskGoal = last.min; if at == .distantPast { at = Date() } }
        save()
    }
    #endif
}
