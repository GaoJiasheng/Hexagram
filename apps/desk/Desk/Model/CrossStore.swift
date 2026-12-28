import Foundation
import Observation

// 几本书对着看与百家争鸣(规格 docs/desk-reading-spec.md §6.21、§6.22)。
// 对着看:读法包 cmp 带着碰到这本书的几组(离线能看);全部的在索引文件里。
// 争鸣:清单 manifest.cross 指一份索引(88 场的题、各家、碰到哪几章),一场的内容点开时才下,下过就存本机。

extension StudyPack {
    /// 同一句话、同一件事、同一个问题,几本书各怎么说。kind:differ 说法不合 · angle 各看一面 · copy 两书都有 · quote 引来另作他用。
    struct Cmp: Decodable, Hashable, Identifiable {
        var id: String
        var title: String
        var kind: String
        var note: String
        var at: [At]
        var topic: String?
        struct At: Decodable, Hashable {
            var book: String
            var ch: Int
            var seg: Int
            var k: String
            var say: String
            var loc: Loc { Loc(ch: ch, seg: seg, k: k, book: book) }
        }
        var kindName: String {
            switch kind { case "differ": return "说法不合"; case "copy": return "两书都有"; case "quote": return "引来另用"; default: return "各看一面" }
        }
    }
    /// 周易一卦六爻从初走到上。shape:line 一件事一步步往上 · cases 六种处境并排。
    struct YaoWalk: Decodable, Hashable {
        var ch: Int
        var title: String
        var say: String
        var shape: String
        var steps: [Step]
        /// 乾用九、坤用六。
        var all: String?
        /// 插图的键(tu-<键>.jpg)与图说;图没做的没有。
        var art: String?
        var caption: String?
        struct Step: Decodable, Hashable { var now: String; var turn: String?; var k: String; var seg: Int }
        var isLine: Bool { shape == "line" }
    }

    func yaoWalk(ch: Int) -> YaoWalk? { yao.first { $0.ch == ch && $0.steps.count == 6 } }
    /// 这一段(这一章)里能对着看的几组。
    func cmps(ch: Int, seg: Int? = nil) -> [Cmp] { cmp.filter { c in c.at.contains { $0.book == book && $0.ch == ch && (seg == nil || $0.seg == seg) } } }
    /// 段 → 这一段有没有对着看(排版挂段尾小签用)。
    func cmpSegs(ch: Int) -> Set<Int> { Set(cmp.flatMap(\.at).filter { $0.book == book && $0.ch == ch }.map(\.seg)) }
}

struct CrossInfo: Codable, Hashable { var file: String; var bytes: Int?; var topics: Int?; var cmp: Int? }

struct CrossPack: Decodable {
    var v: Int
    var divisions: [Division]
    var topics: [Topic]
    var cmp: [StudyPack.Cmp]
    struct Division: Decodable, Hashable { var key: String; var title: String }
    struct Topic: Decodable, Hashable, Identifiable {
        var id: String
        var title: String
        var division: String
        var question: String
        /// 同门自己人的争论。
        var intra: Bool?
        var turns: Int?
        var schools: [School]
        var at: [Place]
        var file: String
        var names: String { schools.map(\.label).joined(separator: " · ") }
    }
    struct School: Decodable, Hashable { var key: String; var label: String; var stance: String? }
    /// 「["mengzi", 11]」
    struct Place: Decodable, Hashable {
        var book: String; var ch: Int
        init(from d: Decoder) throws { var c = try d.unkeyedContainer(); book = try c.decode(String.self); ch = try c.decode(Int.self) }
    }
    static let supported = 1

    private enum K: String, CodingKey { case v, divisions, topics, cmp }
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        v = try c.decode(Int.self, forKey: .v)
        divisions = (try? c.decode([Division].self, forKey: .divisions)) ?? []
        topics = (try? c.decode([Lenient<Topic>].self, forKey: .topics))?.compactMap(\.value) ?? []
        cmp = (try? c.decode([Lenient<StudyPack.Cmp>].self, forKey: .cmp))?.compactMap(\.value) ?? []
    }
}

/// 一场争鸣。
struct DebateDetail {
    struct Turn: Decodable, Hashable {
        var school: String
        var rebut: String?
        var point: String
        var gloss: String?
        var quote: String?
        var label: String?
        var at: StudyPack.Loc?
    }
    struct Round: Decodable, Hashable { var phase: String; var turns: [Turn] }
    struct Term: Decodable, Hashable { var t: String; var g: String }
    private struct Raw: Decodable { var v: Int; var id: String; var framing: String?; var rounds: [Round]; var coda: String?; var terms: [Term]?; var guide: [String]? }

    var id: String
    var framing: String
    var rounds: [Round]
    var coda: String
    var terms: [Term]
    var guide: [String]
    /// 讲这一场的长文(块同白话深读)。
    var essay: BHChapter?

    init?(_ data: Data) {
        guard let r = try? JSONDecoder().decode(Raw.self, from: data), r.v <= CrossPack.supported, !r.rounds.isEmpty else { return nil }
        id = r.id; framing = r.framing ?? ""; rounds = r.rounds; coda = r.coda ?? ""; terms = r.terms ?? []; guide = r.guide ?? []
        if let e = (try? JSONDecoder().decode(JSONValue.self, from: data))?["essay"] {
            let blocks = (e["blocks"]?.array ?? []).compactMap { BHBlock($0) }
            if !blocks.isEmpty { essay = BHChapter(no: 0, title: e["title"]?.string ?? "", subtitle: e["subtitle"]?.string, idea: e["idea"]?.string, hero: nil, blocks: blocks) }
        }
    }
}

@MainActor
@Observable
final class CrossStore {
    static let shared = CrossStore()
    private(set) var pack: CrossPack?
    /// 索引没取到(离线且本机没有)。
    private(set) var failed = false
    @ObservationIgnored private var loading = false
    @ObservationIgnored private var details: [String: DebateDetail] = [:]
    private static let nameKey = "desk.cross.file"
    private static let seenKey = "desk.debate.seen"
    private(set) var seen: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "desk.debate.seen") ?? [])

    private static let dir: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("cross", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    private static var local: URL { dir.appendingPathComponent("cross.json") }

    init() { pack = Self.decode(try? Data(contentsOf: Self.local)) }

    nonisolated static func decode(_ d: Data?) -> CrossPack? {
        guard let d, let p = try? JSONDecoder().decode(CrossPack.self, from: d), p.v <= CrossPack.supported, !p.topics.isEmpty else { return nil }
        return p
    }

    /// 清单指的索引本机没有(或换了新的)就下。取不到照旧用本机那份。
    func ensure() async {
        guard !loading, let info = Library.shared.manifest?.cross else { if pack == nil { failed = Library.shared.loadError != nil }; return }
        if pack != nil, UserDefaults.standard.string(forKey: Self.nameKey) == info.file { return }
        loading = true
        defer { loading = false }
        guard let d = await Self.get(info.file), let p = Self.decode(d) else { failed = pack == nil; return }
        try? d.write(to: Self.local, options: .atomic)
        UserDefaults.standard.set(info.file, forKey: Self.nameKey)
        pack = p; failed = false
    }

    private static func get(_ file: String) async -> Data? {
        guard let (d, r) = try? await Library.session.data(from: Library.base.appendingPathComponent(file)), (r as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return d
    }

    func topic(_ id: String) -> CrossPack.Topic? { pack?.topics.first { $0.id == id } }
    /// 用到这一章的几场。
    func topics(book: String, ch: Int) -> [CrossPack.Topic] { pack?.topics.filter { $0.at.contains { $0.book == book && $0.ch == ch } } ?? [] }

    /// 一场的内容:内存 → 本机 → 下载。文件名带内容哈希,名字变了就是换过内容。
    func detail(_ t: CrossPack.Topic) async -> DebateDetail? {
        if let d = details[t.file] { return d }
        let name = (t.file as NSString).lastPathComponent, f = Self.dir.appendingPathComponent(name)
        if let d = (try? Data(contentsOf: f)).flatMap(DebateDetail.init) { details[t.file] = d; return d }
        guard let data = await Self.get(t.file), let d = DebateDetail(data) else { return nil }
        // 这一场的旧内容清掉
        for old in (try? FileManager.default.contentsOfDirectory(atPath: Self.dir.path)) ?? [] where old.hasPrefix(t.id + ".") { try? FileManager.default.removeItem(at: Self.dir.appendingPathComponent(old)) }
        try? data.write(to: f, options: .atomic)
        details[t.file] = d
        return d
    }

    func markSeen(_ id: String) {
        guard seen.insert(id).inserted else { return }
        UserDefaults.standard.set(seen.sorted(), forKey: Self.seenKey)
    }

    /// 今天这一场:没看过的里面按日子轮着来,都看过了就从头。
    func today(_ now: Date = Date()) -> CrossPack.Topic? {
        guard let all = pack?.topics, !all.isEmpty else { return nil }
        let day = Calendar.current.ordinality(of: .day, in: .era, for: now) ?? 0
        return all[(day * 31) % all.count]
    }
}
