import Foundation
import Observation
import UIKit

// 我的书房(2027-01-01):书单、一章怎样算读过、一本书读了多少。
// 规则与网站 src/features/shufang/progress.js 逐条相同,改一边要改另一边(规格 docs/reading-stats-plan.md §9)。

/// 随 App 带的逐章原文字数与「书桌的书 → 站内坐标键」(scripts/desk/build-study-sizes.mjs 生成,与网站同一份字数)。
final class StudySizes: @unchecked Sendable {
    static let shared = StudySizes()
    struct Size: Decodable { var c: [Int]; var s: [String: Int]? }
    private struct File: Decodable { var books: [String: [String]]; var sizes: [String: Size] }
    /// 书桌的书 id → 键 `corpus:slug`(庄子三个、周易六个,其余各一个)。
    let books: [String: [String]]
    let sizes: [String: Size]

    private init() {
        let f = Bundle.main.url(forResource: "study-sizes", withExtension: "json")
            .flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode(File.self, from: $0) }
        books = f?.books ?? [:]
        sizes = f?.sizes ?? [:]
    }

    /// 这一章的原文字数;不是站内典籍(书包的章)为 nil。
    func chars(_ s: Src) -> Int? { sizes["\(s.corpus):\(s.slug)"]?.c[safe: s.ch - 1] }
    /// 网站上这一章分几屏(书桌不分屏,但网站读的那几屏要照算)。
    func screens(_ s: Src) -> Int { sizes["\(s.corpus):\(s.slug)"]?.s?[String(s.ch)] ?? 1 }
}

/// 一章带章末记号的阅读凭据:秒数、几条记录到过章末、网站分屏的各屏。legacy = 老记录(没记章末)的秒数。
struct ReadTally: Equatable {
    var sec = 0
    var ends = 0
    var p: [Int: [Int]] = [:]
    var legacy = 0
    var isZero: Bool { sec == 0 && ends == 0 && p.isEmpty }

    mutating func add(sec s: Int, end: Int, p q: [String: [Int]]?, sign: Int) {
        sec += s; ends += end
        for (k, v) in q ?? [:] {
            guard let n = Int(k), v.count >= 2 else { continue }
            let o = p[n] ?? [0, 0]
            let x = [o[0] + sign * v[0], o[1] + sign * (v[1] != 0 ? 1 : 0)]
            p[n] = x == [0, 0] ? nil : x
        }
    }
}

enum StudyRules {
    /// 这么多字要停多久(秒):约每分钟 200 字,最短 15 秒、最长 3 分钟;六千字以上的长章按每六千字 3 分钟往上加。
    static func needSec(_ chars: Int) -> Int {
        if chars > 6000 { return round(Double(chars) * 0.03) }
        return min(180, max(15, round(Double(chars) * 0.3)))
    }
    /// 与 JS 的 Math.round 同(.5 进位)。
    private static func round(_ x: Double) -> Int { Int((x + 0.5).rounded(.down)) }

    static func chapterKey(_ s: Src) -> String { "\(s.corpus)|\(s.slug)|\(s.ch)" }

    static func measured(chars: Int, screens: Int, _ t: ReadTally) -> Double {
        let need = needSec(chars)
        if t.sec + t.legacy >= need, t.ends > 0 || t.legacy >= need { return 1 }
        guard screens > 1 else { return 0 }
        let each = needSecScreen(Double(chars) / Double(screens))
        let n = (1...screens).filter { i in t.p[i].map { $0[1] > 0 && $0[0] >= each } ?? false }.count
        return Double(n) / Double(screens)
    }
    private static func needSecScreen(_ c: Double) -> Int { c > 6000 ? round(c * 0.03) : min(180, max(15, round(c * 0.3))) }

    private static let cn = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"]
    /// 成数的写法:未读 / 初展卷 / 百之七 / 四成七 / 读毕。
    static func cheng(_ f: Double) -> String {
        if !(f > 0) { return "未读" }
        if f >= 1 { return "读毕" }
        let n = min(99, Int(f * 100))
        if n < 1 { return "初展卷" }
        if n < 10 { return "百之\(cn[n])" }
        return "\(cn[n / 10])成\(cn[n % 10])"
    }
    static func percent(_ f: Double) -> String { f >= 1 ? "100%" : f > 0 && f < 0.01 ? "不到 1%" : "\(Int(f * 100))%" }
}

/// 跟着账号走的一张小表(逐条按时刻新者胜):书单 studyList(`corpus:slug`)、读过的章 chapterMarks(`corpus|slug|ch`)。
/// Application Support/<name>.json;一时读不出就先不写盘、不参与同步(护栏同 RecordFile)。
@MainActor
@Observable
final class RecStore {
    static let list = RecStore("studyList")
    static let marks = RecStore("chapterMarks")

    /// done 只有「读过的章」有:true 读过,false 自己划掉的(自动规则不再动它)。
    struct Rec: Codable, Equatable { var at: Date; var done: Bool? = nil; var deleted: Bool? = nil }
    private struct FileV1: Codable { var recs: [String: Rec]; var dirty: DirtySet }

    let name: String
    private(set) var recs: [String: Rec] = [:]
    @ObservationIgnored private(set) var dirty = DirtySet()
    @ObservationIgnored private(set) var held = false
    private let file: URL

    init(_ name: String, dir: URL? = nil) {
        self.name = name
        file = (dir ?? ReadDaysStore.defaultFile.deletingLastPathComponent()).appendingPathComponent("\(name).json")
        load()
    }

    private func load() {
        switch RecordFile.read(file) {
        case .missing: held = false
        case .failed: held = true
        case .data(let d):
            held = false
            let dec = JSONDecoder(); dec.dateDecodingStrategy = .iso8601
            guard let f = try? dec.decode(FileV1.self, from: d) else { RecordFile.quarantine(file); return }
            let mine = recs, mineDirty = dirty
            recs = f.recs; dirty = f.dirty
            // 读不出期间新记的并回来
            for (k, r) in mine where (recs[k]?.at ?? .distantPast) < r.at { recs[k] = r }
            for k in mineDirty.keys { dirty.mark(k) }
        }
    }

    func isOn(_ k: String) -> Bool { recs[k].map { $0.deleted != true } ?? false }
    var hasAny: Bool { recs.values.contains { $0.deleted != true } }

    func put(_ xs: [(String, Rec)]) {
        guard !xs.isEmpty else { return }
        for (k, r) in xs { recs[k] = r; dirty.mark(k) }
        save()
        SyncEngine.shared.noteChange()
    }

    func wire(_ k: String) -> [String: Any]? {
        guard let r = recs[k] else { return nil }
        var w: [String: Any] = ["at": API.iso(r.at)]
        if let d = r.done { w["done"] = d }
        if r.deleted == true { w["deleted"] = true }
        return w
    }
    func markAllDirty() { for k in recs.keys { dirty.mark(k) }; save() }
    func clearDirty(_ snap: [String: Int]) { guard !snap.isEmpty else { return }; dirty.clear(snap); save() }
    func resetAll() { held = false; recs = [:]; dirty.removeAll(); save() }

    nonisolated static func parseRemote(_ map: [String: Any]) -> [(key: String, rec: Rec)] {
        map.compactMap { k, raw in
            guard let r = raw as? [String: Any], let at = API.date(r["at"]) else { return nil }
            return (k, Rec(at: at, done: r["done"] as? Bool, deleted: r["deleted"] as? Bool == true ? true : nil))
        }
    }

    func applyRemote(parsed: [(key: String, rec: Rec)]) {
        if held { load() }
        guard !held else { return }
        var next = recs
        for (k, x) in parsed { if let cur = next[k], cur.at >= x.at { continue }; next[k] = x }
        if next != recs { recs = next; save() }
    }

    private func save() {
        if held { load() }
        guard !held else { return }
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601
        if let d = try? e.encode(FileV1(recs: recs, dirty: dirty)) { try? d.write(to: file, options: .atomic) }
    }
}

/// 书单与一本书的进度。书单只收站内典籍(书包不进:网站那边没有)。
@MainActor
enum StudyShelf {
    static let yijing = "yijing:hexagrams"
    /// 书单里用的键:易经合作一部。
    static func listKey(_ k: String) -> String { k.hasPrefix("yijing:") ? yijing : k }

    static func keys(_ id: String) -> [String] { StudySizes.shared.books[id] ?? [] }
    static func canList(_ b: BookInfo) -> Bool { !b.isDeskbook && !keys(b.id).isEmpty }
    static func isOn(_ b: BookInfo) -> Bool { keys(b.id).contains { RecStore.list.isOn(listKey($0)) } }

    /// 计数用的单位。周易连十翼 99 章一起数,不能写「99 卦」(网站同)。
    static func unit(_ b: BookInfo) -> String { keys(b.id).contains(yijing) ? "章" : b.unit }

    static func set(_ b: BookInfo, _ on: Bool) {
        let now = Date()
        let ks = Set(keys(b.id).map(listKey)).filter { RecStore.list.isOn($0) != on }
        RecStore.list.put(ks.map { ($0, .init(at: now, deleted: on ? nil : true)) })
    }

    /// 书单里的书,先放进来的在前(次序与网站同)。网站上只放了庄子内篇的,这里的庄子也只算内篇。
    static func books() -> [BookInfo] {
        func at(_ b: BookInfo) -> Date { keys(b.id).compactMap { k in RecStore.list.isOn(listKey(k)) ? RecStore.list.recs[listKey(k)]?.at : nil }.max() ?? .distantPast }
        return (Library.shared.manifest?.books ?? []).filter(isOn).map { ($0, at($0)) }.sorted { $0.1 < $1.1 }.map(\.0)
    }

    struct Cell: Identifiable, Equatable { var src: Src; var no: Int; var v: Double; var id: Src { src } }
    struct Progress { var cells: [Cell]; var chars: Int; var read: Double; var done: Int; var finished: Bool }

    static func progress(_ b: BookInfo) -> Progress {
        var cells: [Cell] = [], total = 0, got = 0.0, no = 0
        var fin = true
        for k in keys(b.id) {
            guard let size = StudySizes.shared.sizes[k] else { continue }
            let p = k.split(separator: ":", maxSplits: 1).map(String.init)
            let on = RecStore.list.isOn(listKey(k))
            for (i, c) in size.c.enumerated() {
                no += 1
                guard on else { continue }
                let src = Src(corpus: p[0], slug: p[1], ch: i + 1)
                let v = Stats.shared.fraction(src)
                cells.append(Cell(src: src, no: no, v: v))
                total += c; got += Double(c) * v
            }
            if on, FinishedStore.shared.recs[k].map({ $0.deleted }) ?? true { fin = false }
        }
        let done = cells.filter { $0.v >= 1 }.count
        if cells.isEmpty { fin = false }
        return Progress(cells: cells, chars: total, read: fin ? Double(total) : got, done: done, finished: fin || (!cells.isEmpty && done == cells.count))
    }

    static func overall(_ ps: [Progress]) -> Double {
        let t = ps.reduce(0) { $0 + $1.chars }
        return t > 0 ? ps.reduce(0) { $0 + $1.read } / Double(t) : 0
    }

    /// 手动标:读过 / 划掉。
    static func mark(_ cells: [Cell], read: Bool) {
        let now = Date()
        RecStore.marks.put(cells.filter { ($0.v >= 1) != read }.map { (StudyRules.chapterKey($0.src), .init(at: now, done: read)) })
    }

    /// 最近读过的一章:同一天同一章各设备合成一行,时刻取最晚一次、时长相加(网站 readStats.js 的 recentReads 同)。
    struct Read: Identifiable, Equatable { var id: String; var corpus: String; var slug: String; var ch: String; var at: Date; var sec: Int }
    nonisolated static func recentReads(_ days: [String: ReadDay]) -> [Read] {
        var rows: [String: Read] = [:]
        for (k, e) in days {
            let p = k.split(separator: "|", omittingEmptySubsequences: false).map(String.init)
            guard p.count >= 4, !p[1].isEmpty, !p[2].isEmpty, e.at > .distantPast else { continue }
            let id = p[0..<4].joined(separator: "|")
            if let r = rows[id] { rows[id]!.sec = r.sec + e.sec; rows[id]!.at = max(r.at, e.at) }
            else { rows[id] = Read(id: id, corpus: p[1], slug: p[2], ch: p[3], at: e.at, sec: e.sec) }
        }
        return rows.values.filter { $0.sec > 0 }.sorted { ($0.at, $0.id) > ($1.at, $1.id) }
    }

    /// 站内坐标 → 书桌的书与书内章号;没下载的书也认得。
    static func locate(_ corpus: String, _ slug: String, _ ch: Int) -> (book: BookInfo, no: Int)? {
        let key = "\(corpus):\(slug)"
        guard let id = bookOfKey[key], let b = Library.shared.book(id), let n = StudySizes.shared.sizes[key]?.c.count, ch >= 1, ch <= n else { return nil }
        let before = keys(id).prefix { $0 != key }.reduce(0) { $0 + (StudySizes.shared.sizes[$1]?.c.count ?? 0) }
        return (b, before + ch)
    }
    /// 键 `corpus:slug` → 书桌的书。
    static let bookOfKey: [String: String] = Dictionary(StudySizes.shared.books.flatMap { id, ks in ks.map { ($0, id) } }, uniquingKeysWith: { a, _ in a })

    /// 案头一句:书单里的书,一天一句;与网站同一条规矩(scene.js 的 lineOfDay),同一天两边是同一句。
    struct Quote: Equatable { var q: String; var label: String; var corpus: String; var slug: String; var ch: Int }
    static let quotes: [Quote] = {
        guard let d = ShufangArt.data("quotes.json"), let rows = try? JSONSerialization.jsonObject(with: d) as? [[Any]] else { return [] }
        return rows.compactMap { r in
            guard r.count == 5, let q = r[0] as? String, let l = r[1] as? String, let c = r[2] as? String, let s = r[3] as? String, let n = r[4] as? Int else { return nil }
            return Quote(q: q, label: l, corpus: c, slug: s, ch: n)
        }
    }()
    static func lineOfDay(_ all: [Quote], on: (String) -> Bool, now: Date = Date()) -> Quote? {
        let mine = all.filter { on("\($0.corpus):\($0.slug)") }
        let day = Int((now.timeIntervalSince1970 + Double(TimeZone.current.secondsFromGMT(for: now))) / 86400)
        return mine.isEmpty ? nil : mine[day % mine.count]
    }

    /// 接着读:书单里最近读的那一本,哪台设备上读的都算;上次那一章读完了就往后找第一章没读的。
    static func next(_ items: [(BookInfo, Progress)], reads: [Read]? = nil) -> (book: BookInfo, no: Int)? {
        for r in reads ?? Stats.shared.recentReads {
            guard let id = bookOfKey["\(r.corpus):\(r.slug)"], let (b, p) = items.first(where: { $0.0.id == id }), !p.finished else { continue }
            let at = p.cells.firstIndex { $0.src.corpus == r.corpus && $0.src.slug == r.slug && String($0.src.ch) == r.ch } ?? 0
            if let c = p.cells[at...].first(where: { $0.v < 1 }) ?? p.cells.first(where: { $0.v < 1 }) { return (b, c.no) }
        }
        return nil
    }
}

/// 随 App 带的书房图(ShufangArt 文件夹):书斋 `shufang-<时辰>`、头像 `avatar-<键>`、封面题图 `art-<书>`。
enum ShufangArt {
    private static let cache = NSCache<NSString, UIImage>()
    static func data(_ name: String) -> Data? {
        Bundle.main.url(forResource: "ShufangArt", withExtension: nil).flatMap { try? Data(contentsOf: $0.appendingPathComponent(name)) }
    }
    static func image(_ name: String) -> UIImage? {
        if let c = cache.object(forKey: name as NSString) { return c }
        guard let i = data("\(name).webp").flatMap(UIImage.init(data:)) else { return nil }
        cache.setObject(i, forKey: name as NSString)
        return i
    }
    /// 四幅书斋按钟点换天光;深色外观一律用夜里那幅(网站 scene.js 的 sceneOf 同)。
    static func scene(hour: Int, dark: Bool) -> String {
        if dark || hour >= 19 || hour < 5 { return "ye" }
        if hour < 9 { return "chen" }
        return hour < 16 ? "zhou" : "mu"
    }
    static let sceneAlt = ["chen": "清晨的书斋，窗外山间有雾", "zhou": "白日的书斋，窗外青山", "mu": "傍晚的书斋，窗外落日", "ye": "夜里的书斋，案上一盏灯，窗外满月"]
}
