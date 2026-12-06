import Foundation
import Observation

/// 时长累计卷(走查 U-7)。**纯本机派生**:不进云同步、不进导出,也不改 readDays 的文件格式。
///
/// 时长按「日|章|设备」记在 readDays 里,满 400 天 / 2500 条就按日裁掉老的(ReadDaysStore.prune)。
/// 裁掉以后那一章的累计秒数跟着没了,目录与书桌上原本「学过」的印就消失——用户会以为自己没读过。
/// 这一卷按章记「见过的最高累计秒数」(只增不减),判「学过」与各处显示的「这一章读了多久」
/// 都按「这一卷与当前 days 的合计取较大」算(见 total(_:now:))。
///
/// 为什么是「取较大」而不是「裁之前逐笔折进来」:云端按并集合并,同步会把裁掉的老键再送回来、再被裁一次,
/// 逐笔折就会一轮加一遍。取较大则无论送回几次都只算一次(「别重复累加」)。
/// 代价:裁过之后新读的几秒,要等合计重新超过旧的最高值才显出来——「学过」的印不会因此消失,这是要紧的那一头。
///
/// 谁来喂它:统计层(Stats)每更新一次,就把这一轮动过的章的当前合计报过来(observe);
/// 老用户第一次升到新版、盘上没有这一卷时,Stats 启动时的整体重算会按现有 days 现算一份。
/// 这一卷读不出来(或还没有)时,各处照旧只按 days 算——不丢 days。
@MainActor
@Observable
final class ReadTotalsStore {
    static let shared = ReadTotalsStore()

    /// 键 `corpus|slug|ch` → 见过的最高累计秒数。
    private(set) var rows: [String: Int] = [:]
    /// 文件在、却一时读不出(见 RecordFile):先不写盘,免得把「从零记起」的一份盖上去。
    @ObservationIgnored private(set) var held = false

    /// 比 readDays 的 2500 条宽得多:一章一条,读遍站内各书也到不了。超了丢秒数最少的几条(最不可能是「学过」的)。
    static let maxRows = 20000
    /// 几次改动合成一次写盘的等待(秒)。
    static let writeDelay: TimeInterval = 3

    private let file: URL
    nonisolated static var defaultFile: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d.appendingPathComponent("readTotals.json")
    }
    private struct FileV1: Codable { var v = 1; var sec: [String: Int] }
    private struct LooseV1: Decodable { var sec: [String: Lossy<Int>]? }
    private static let encoder: JSONEncoder = { let e = JSONEncoder(); e.outputFormatting = [.sortedKeys]; return e }()

    @ObservationIgnored private(set) var writes = 0
    @ObservationIgnored private(set) var pendingWrite = false
    @ObservationIgnored private var writeTask: Task<Void, Never>?

    init(file: URL = ReadTotalsStore.defaultFile) {
        self.file = file
        switch RecordFile.read(file) {
        case .missing: break
        case .data(let d): adopt(d)
        case .failed: held = true
        }
    }

    /// 吃进盘上的一份。解不开:改名留底,能逐条救的救回来(与划线、时长两份记录同一套护栏)。
    private func adopt(_ d: Data) {
        if let f = try? JSONDecoder().decode(FileV1.self, from: d) { rows = f.sec.filter { $0.value > 0 }; return }
        RecordFile.quarantine(file)
        if let f = try? JSONDecoder().decode(LooseV1.self, from: d) {
            rows = (f.sec ?? [:]).compactMapValues(\.value).filter { $0.value > 0 }
        }
        flush()
    }

    /// 读不出过:再读一次。读到了取两者较大(这一卷本身只增不减,合并就是逐键取大,不会重复累加)。
    func retryHeld() {
        guard held else { return }
        switch RecordFile.read(file) {
        case .failed: return
        case .missing: held = false
        case .data(let d):
            held = false
            let mine = rows
            adopt(d)
            for (k, v) in mine where v > (rows[k] ?? 0) { rows[k] = v }
            flush()
        }
    }

    nonisolated static func key(_ src: Src) -> String { "\(src.corpus)|\(src.slug)|\(src.ch)" }

    /// 这一章见过的最高累计秒数(没记过为 0)。
    func sec(_ src: Src) -> Int { rows[Self.key(src)] ?? 0 }

    /// 这一章的累计秒数:当前 days 的合计(now)与这一卷取较大。
    func total(_ src: Src, now: Int) -> Int { max(now, rows[Self.key(src)] ?? 0) }

    /// 报一章的当前合计:比记着的高就记下来。
    func observe(_ src: Src, sec s: Int) { observe(key: Self.key(src), sec: s) }

    private func observe(key k: String, sec s: Int) {
        guard s > 0, s > (rows[k] ?? 0) else { return }
        rows[k] = s
        prune()
        scheduleWrite()
    }

    /// 报一批章的当前合计。only = 这一轮动过的几章(nil = 整张都报一遍,启动时的整体重算用)。
    func observe(_ bySrc: [Src: Int], only: Set<Src>? = nil) {
        if let only {
            for src in only { observe(key: Self.key(src), sec: bySrc[src] ?? 0) }
        } else {
            for (src, s) in bySrc { observe(key: Self.key(src), sec: s) }
        }
    }

    private func prune() {
        guard rows.count > Self.maxRows else { return }
        let drop = rows.sorted(by: { ($0.value, $0.key) < ($1.value, $1.key) }).prefix(rows.count - Self.maxRows).map(\.key)
        for k in drop { rows[k] = nil }
    }

    /// 删书连记录一起删:这本书各章的那一卷也清掉(否则「学过」会在删了记录之后还留着)。
    func zero(corpus: String, slug: String) {
        let pre = "\(corpus)|\(slug)|"
        let gone = rows.keys.filter { $0.hasPrefix(pre) }
        guard !gone.isEmpty else { return }
        for k in gone { rows[k] = nil }
        flush()
    }

    /// 书包换了版式(章号整体挪位):这一卷跟着搬。
    /// 这一卷是各设备合起来的最高值,整卷搬走;别的设备那几天的 days 还记在旧章号上,
    /// 下一轮 observe 会把旧章号的那一卷重新抬起来——旧新两章一阵子都显「学过」,等 days 老化后自然只剩新的。
    func remap(corpus: String, slug: String, _ f: (Int) -> Int) {
        let pre = "\(corpus)|\(slug)|"
        var moved: [String: Int] = [:]
        var olds: [String] = []
        for (k, v) in rows where k.hasPrefix(pre) {
            guard let ch = Int(k.dropFirst(pre.count)) else { continue }
            olds.append(k)
            let nk = pre + String(f(ch))
            moved[nk] = max(moved[nk] ?? 0, v)
        }
        guard !olds.isEmpty else { return }
        for k in olds { rows[k] = nil }
        for (k, v) in moved { rows[k] = max(rows[k] ?? 0, v) }
        flush()
    }

    /// 换账号时选了「不并入」:整卷清掉。
    func resetAll() {
        held = false
        rows = [:]
        flush()
    }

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

    /// 立即写盘(退到后台、合并写到点)。
    func flush() {
        writeTask?.cancel(); writeTask = nil
        retryHeld()
        guard !held else { return }
        pendingWrite = false
        if let d = try? Self.encoder.encode(FileV1(sec: rows)) {
            try? d.write(to: file, options: .atomic)
            writes += 1
        }
    }
}
