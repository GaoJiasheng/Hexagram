import Foundation

/// 时长归档(走查 U-7 的后半):readDays 按 400 天 / 2500 条裁掉的老日子,**折进这里而不是丢掉**。
/// 纯本机:不进云同步、不进导出,readDays 的文件格式与同步键一字不改(`readArchive.json`)。
///
/// 此前裁掉就没了——「学过」的印由累计卷(ReadTotalsStore)保住了,但统计页「全部」的时长与字数、学习天数、
/// 学完一本的账单(读了几天、从哪天起)、热力图里被 2500 条上限挤掉的日子,都悄悄少一截。
///
/// 两级:
/// - **按日**:`YYYY-MM-DD|corpus|slug|ch` → [秒, 字](各设备合并)。统计层把它与 days 一起算(`DayTotals.full`),
///   所以总时长、天数、按书按天、热力图逐项与裁之前一样。
/// - **按月**:按日的条目超过 `maxRows` 时,最老的整月折成 `YYYY-MM-01|…` 一条(每章一条)。
///   取舍:秒数与字数一个不丢;那几个月里「哪一天读的」并到当月 1 号,学习天数因此少算——这只发生在
///   归档本身已有三万条(重度阅读约五六年)之后。
///
/// 不重复累加:记一条水位 `through`——早于它的日子都已折过。裁的时候只折 `≥ through` 的,折完把水位抬到裁到的那一天;
/// 云端整表回传、把裁掉的老键再送回来时,早于水位的直接不收(`ReadDaysStore.applyRemote`)。
/// 代价:某台设备很久没同步、等它把早于水位的日子送上来时,那几笔不再计入(只影响统计,不影响「学过」——累计卷取较大)。
@MainActor
final class ReadArchiveStore {
    static let shared = ReadArchiveStore()

    /// 键 `YYYY-MM-DD|corpus|slug|ch` → 秒、字。
    private(set) var rows: [String: Agg] = [:]
    /// 早于这一天的都已折进来(空 = 还没折过)。
    private(set) var through = ""
    /// 文件在、却一时读不出:不折、不写(ReadDaysStore 这时不裁,老日子在 days 里多留一阵)。
    private(set) var held = false
    private(set) var writes = 0

    struct Agg: Equatable { var sec = 0; var c = 0 }

    /// 按日的条目上限;超了最老的整月折成一条。
    static var maxRows = 30000

    private let file: URL
    nonisolated static var defaultFile: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d.appendingPathComponent("readArchive.json")
    }
    /// 盘上:rows 的值是 [秒, 字] 两个数,省体积。
    private struct FileV1: Codable { var v = 1; var through: String; var rows: [String: [Int]] }
    private struct LooseV1: Decodable { var through: String?; var rows: [String: Lossy<[Int]>]? }

    init(file: URL = ReadArchiveStore.defaultFile) {
        self.file = file
        switch RecordFile.read(file) {
        case .missing: break
        case .data(let d): adopt(d)
        case .failed: held = true
        }
    }

    private func adopt(_ d: Data) {
        func take(_ m: [String: [Int]]) {
            rows = m.compactMapValues { $0.count >= 2 ? Agg(sec: $0[0], c: $0[1]) : nil }
        }
        if let f = try? JSONDecoder().decode(FileV1.self, from: d) { through = f.through; take(f.rows); return }
        RecordFile.quarantine(file)
        if let f = try? JSONDecoder().decode(LooseV1.self, from: d) {
            through = f.through ?? ""
            take((f.rows ?? [:]).compactMapValues(\.value))
        }
        flush()
    }

    /// 读不出过:再读一次。读不出期间从不折,所以内存里是空的,读到了直接用盘上那份。
    func retryHeld() {
        guard held else { return }
        switch RecordFile.read(file) {
        case .failed: return
        case .missing: held = false
        case .data(let d): held = false; adopt(d)
        }
    }

    /// 能不能折(读不出时不能:折了写不下去,裁掉的就真丢了)。
    var canFold: Bool { retryHeld(); return !held }

    /// 统计层用:按日条目化成 ReadDay(键是 4 段,`DayTotals.parse` 认)。
    /// 归档不存章末记号:2027 年起的日子记成「没到过章末」(读过的章早落了记号),不能当只看时长的老记录算。
    var asDays: [String: ReadDay] {
        Dictionary(uniqueKeysWithValues: rows.map { k, a in (k, ReadDay(sec: a.sec, n: 0, at: .distantPast, c: a.c, e: k >= "2027-01" ? 0 : nil)) })
    }

    /// 把裁掉的几条折进来。键 `日|corpus|slug|ch|dev`;早于水位的已折过、跳过。折完水位抬到 newThrough。
    func fold(_ removed: [(key: String, day: ReadDay)], through newThrough: String) {
        let old = through
        var any = false
        for (k, e) in removed {
            let parts = k.split(separator: "|", omittingEmptySubsequences: false)
            guard parts.count >= 4, String(parts[0]) >= old, e.sec != 0 || e.c != 0 else { continue }
            let ak = parts[0..<4].joined(separator: "|")
            var a = rows[ak] ?? Agg()
            a.sec += e.sec; a.c += e.c
            rows[ak] = a
            any = true
        }
        if newThrough > through { through = newThrough; any = true }
        guard any else { return }
        compact()
        flush()
    }

    /// 按日条目超过上限:从最老的月起,整月折成 1 号那一条,直到不超。
    private func compact() {
        guard rows.count > Self.maxRows else { return }
        let months = Set(rows.keys.map { String($0.prefix(7)) }).sorted()
        for m in months {
            guard rows.count > Self.maxRows else { break }
            let keys = rows.keys.filter { $0.hasPrefix(m + "-") && !$0.hasPrefix(m + "-01|") }
            guard !keys.isEmpty else { continue }
            for k in keys {
                let a = rows.removeValue(forKey: k)!
                let nk = m + "-01" + k.dropFirst(10)
                var b = rows[nk] ?? Agg()
                b.sec += a.sec; b.c += a.c
                rows[nk] = b
            }
        }
    }

    /// 删书连记录一起删:这本书的归档也清掉。
    func zero(corpus: String, slug: String) {
        let needle = "|\(corpus)|\(slug)|"
        let gone = rows.keys.filter { $0.dropFirst(10).hasPrefix(needle) }
        guard !gone.isEmpty else { return }
        for k in gone { rows[k] = nil }
        flush()
    }

    /// 书包换了版式(章号整体挪位):归档跟着搬(归档不分设备,整本搬)。
    func remap(corpus: String, slug: String, _ f: (Int) -> Int) {
        let needle = "|\(corpus)|\(slug)|"
        var moved: [String: Agg] = [:]
        var olds: [String] = []
        for (k, a) in rows where k.dropFirst(10).hasPrefix(needle) {
            let parts = k.split(separator: "|", omittingEmptySubsequences: false)
            guard parts.count == 4, let ch = Int(parts[3]) else { continue }
            olds.append(k)
            let nk = "\(parts[0])|\(corpus)|\(slug)|\(f(ch))"
            var m = moved[nk] ?? Agg()
            m.sec += a.sec; m.c += a.c
            moved[nk] = m
        }
        guard !olds.isEmpty else { return }
        for k in olds { rows[k] = nil }
        for (k, a) in moved { var b = rows[k] ?? Agg(); b.sec += a.sec; b.c += a.c; rows[k] = b }
        flush()
    }

    /// 换账号时选了「不并入」:整份清掉,水位归零(登录后云端的老日子会重新折进来)。
    func resetAll() {
        held = false
        rows = [:]; through = ""
        flush()
    }

    func flush() {
        retryHeld()
        guard !held else { return }
        let e = JSONEncoder(); e.outputFormatting = [.sortedKeys]
        if let d = try? e.encode(FileV1(through: through, rows: rows.mapValues { [$0.sec, $0.c] })) {
            try? d.write(to: file, options: .atomic)
            writes += 1
        }
    }
}
