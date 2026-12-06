import Foundation
import Observation

/// 一本书内容包的轻量摘要:各章坐标与字数、总览坐标、学完的键。统计、书桌的进度条、同步找坐标只要这些,
/// 不必把整本书(原文、译文、注释,大的一本好几 MB)读进内存。
/// 第一次用到时从内容包算一遍(算完包就放掉,不进 Library 的缓存),按书 id + 版本存盘(Application Support/packSummaries.json)。
struct PackSummary: Codable, Equatable {
    var version: String
    /// 各章坐标,下标 = 章号 − 1
    var srcs: [Src]
    /// 各章字数(典籍是原文字数,文章书是文章字数)
    var chars: [Int]
    /// 书包的全书总览(第 0 章)
    var overview: Src?
    /// 学完的键(corpus:slug,一本书有几个 slug 就几条)
    var keys: [String]
    /// 各章题名、是不是不排号的「传文」章(周易十翼 kind == text)、书包章的分钟数(0 = 没写),全书总览的题名。
    /// 书桌首页「接着学」「今日一章」只要这几样,有了就不必为一行字把整本书解进内存(走查 P-3)。老摘要没有这几项(nil)。
    var titles: [String]?
    var textKinds: [Bool]?
    var minutes: [Int]?
    var overviewTitle: String?

    @MainActor init(_ p: BookPack) {
        version = p.version
        srcs = p.chapters.map(\.src)
        chars = p.chapters.map { $0.segs.isEmpty ? ($0.meta?.chars ?? 0) : $0.segs.reduce(0) { $0 + ReaderModel.charCount($1.o) } }
        overview = p.overview?.src
        keys = FinishedStore.keys(p)
        titles = p.chapters.map(\.title)
        textKinds = p.chapters.map { $0.kind == "text" }
        minutes = p.chapters.map { $0.meta?.minutes ?? 0 }
        overviewTitle = p.overview?.title
    }

    var hasTitles: Bool { titles != nil && textKinds != nil && minutes != nil }
    /// 一章的题名与是否传文章(0 = 总览);没有这一章 nil。
    func head(_ no: Int) -> (title: String, text: Bool)? {
        if no == 0 { return overviewTitle.map { ($0, false) } }
        guard let t = titles?[safe: no - 1] else { return nil }
        return (t, textKinds?[safe: no - 1] ?? false)
    }

    var count: Int { srcs.count }
    /// 章号 → 坐标(0 = 总览)
    func src(_ no: Int) -> Src? { no == 0 ? overview : srcs[safe: no - 1] }
    /// 坐标 → 章号(总览为 0)
    func no(of s: Src) -> Int? { s == overview ? 0 : srcs.firstIndex(of: s).map { $0 + 1 } }
}

@MainActor
final class PackSummaries {
    static let shared = PackSummaries()
    private var map: [String: PackSummary]
    private var dirty = false
    private let file: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return d.appendingPathComponent("packSummaries.json")
    }()

    init() {
        map = (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode([String: PackSummary].self, from: $0) } ?? [:]
    }

    /// 摘要是从「顶着用的旧包」算的(清单已换新包、新包还没下好):记下它替清单上哪个版本顶着,
    /// 免得版本永远对不上、每次统计都把旧包整本再解一遍(走查 P-4)。只记在内存里:下次启动再算一次。
    private var staleFor: [String: String] = [:]
    /// 本机没有内容包的书(没下):记下当时的清单版本与 Library.packGen,包目录没变就不再去翻目录找包(走查 P-4 / P-15:
    /// 统计整体重算对书目里每本书都问一遍,没下的书每问一次就列两遍目录)。
    private var missing: [String: (version: String, gen: Int)] = [:]

    /// 这本书的摘要;本机没有内容包(没下)为 nil。版本对不上就重算。
    func of(_ b: BookInfo) -> PackSummary? {
        if let s = map[b.id], s.version == b.version || staleFor[b.id] == b.version { return s }
        let gen = Library.shared.packGen
        if let m = missing[b.id], m.version == b.version, m.gen == gen { return nil }
        // 书包的版本号只在 info 里(r<revision>);官方典籍是清单里的内容哈希
        guard let p = Library.shared.peekPack(b) else { missing[b.id] = (b.version, gen); return nil }
        missing[b.id] = nil
        let s = PackSummary(p)
        staleFor[b.id] = p.version == b.version ? nil : b.version
        map[b.id] = s
        scheduleSave()
        return s
    }

    /// 带章题的摘要(书桌首页用)。老摘要没有章题的,这一次照旧读包补上(读进 Library 的缓存,随后点开阅读页还用得上),存盘后以后就不必再读。
    func titled(_ b: BookInfo) -> PackSummary? {
        guard let s = of(b) else { return nil }
        if s.hasTitles { return s }
        guard let p = Library.shared.pack(b) else { return s }
        var t = s
        t.titles = p.chapters.map(\.title)
        t.textKinds = p.chapters.map { $0.kind == "text" }
        t.minutes = p.chapters.map { $0.meta?.minutes ?? 0 }
        t.overviewTitle = p.overview?.title
        map[b.id] = t
        scheduleSave()
        return t
    }

    /// 装上新版 / 删书时丢掉旧摘要。
    func forget(_ id: String) {
        staleFor[id] = nil; missing[id] = nil
        if map.removeValue(forKey: id) != nil { scheduleSave() }
    }

    private func scheduleSave() {
        guard !dirty else { return }
        dirty = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            guard let self else { return }
            self.dirty = false
            if let d = try? JSONEncoder().encode(self.map) { try? d.write(to: self.file, options: .atomic) }
        }
    }
}

/// 本进程占用的内存(phys_footprint,与 Xcode 内存表、系统杀后台时看的是同一个数)。
enum MemoryFootprint {
    static func bytes() -> Int {
        var info = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        let r = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
        return r == KERN_SUCCESS ? Int(info.phys_footprint) : 0
    }
}
