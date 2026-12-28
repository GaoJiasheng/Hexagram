import Foundation
import Observation
import UIKit

// 组包(规格 docs/desk-reading-spec.md §6.4、§6.4b):一组书共用的概念层——底座卡、概念卡,以后还有 history(小史)、
// allusions(出典)、course(带读)。真源 scripts/authored/desk-base/<组>.json,闸 scripts/desk/check-desk-base.mjs,
// 构建产物 public/desk/v1/<组>.base.<哈希>.json;清单里各书条目的 `base: {group, file, bytes}` 指到它,
// 书自己的读法包根上 `base: "<组>"` 说这本书属哪一组。
// 解码一律宽容:缺的键当没有,认不出的键不理,单条坏的丢掉那一条(组包会一直长新键)。

/// 组包。
struct BasePack: Decodable {
    var group: String
    var v: Int?
    var books: [String]
    var concepts: [String: Concept]
    /// 这门学问的来路(小史与小传);现在的组包还没有,有了才出。
    var history: [HistoryItem]
    /// 出典层(规格 §6.4b、§6.7):典故 id → 典故。诗词曲、古文、儒法诸组才有;没有的组是空表。
    var allusions: [String: Allusion]
    /// 带读(规格 §6.2「带读」、§6.4b `course`):入门十课,一课是卡与原文落点交替的一串步。没有的组是空表。
    var course: [Lesson]
    /// 机算小表(规格 §6.7「小表按组加」;scripts/desk/base-tables.mjs 出,真源里没有):中医「六经与藏象」「药方索引」、
    /// 内丹「隐语表」、周易「占辞」。没有的组是空表。见 BaseTable.swift。
    var tables: [BaseTable]
    /// 观数:穷通宝鉴调候矩阵(机算,scripts/desk/mingli-extras.mjs 从站内 matrix/qiongtong.json 换成书桌落点;规格 §6.9)。
    /// 命例盘三派镜头的「调候」一格查它。别的组 nil。
    var tiaohou: Tiaohou? = nil
    struct Tiaohou: Decodable, Hashable {
        var book: String
        var cells: [Cell]
        struct Cell: Decodable, Hashable {
            var gan: String
            var zhi: String
            var month: String
            /// 原书此格所取之干(依原文先后)。
            var yong: [String]
            var quote: String
            var at: StudyPack.Loc
            /// 这一格那一节的起头段(书里「正月甲木」那一段)。
            var sec: Int?
            var gist: String?
            /// 原书前后说法有出入的交代(13 格)。
            var unsure: String?
            /// 与邻月合论(「五六月」)。
            var shared: String?
        }
        func cell(gan: String, zhi: String) -> Cell? { cells.first { $0.gan == gan && $0.zhi == zhi } }
    }

    /// 同造对看 / 学完去读 / 十四本先后 / 走一年(观数;见 MingliKit/LearnViews.swift)。老包没有,空着。
    var same: [Same] = []
    var reads: [[Read]] = []
    var road: [RoadStop] = []
    var year: [Year] = []

    /// 落点(一律带 book;用的时候按正读的书归一成本书 / 跨书)。
    typealias Loc = StudyPack.Loc

    struct Concept: Decodable, Hashable {
        var name: String
        var aliases: [String]
        /// basic 底座 · concept 概念;认不出的当 concept。
        var tier: String
        var brief: String
        var body: [String]
        /// 前置:先懂哪几张(概念 id)。指不到的在用的时候跳过。
        var needs: [String]
        var rules: [Point]
        var eg: Point?
        var cites: [Point]
        var schools: [School]
        var origin: Origin?
        /// 可算的断言(`shishen(甲,庚)=七杀`),界面上现算一遍,对得上才显示(ConceptCalc)。
        var calc: [String]
        var widget: String?

        var isBasic: Bool { tier == "basic" }
        var tierName: String { isBasic ? "底座" : "概念" }

        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            name = try c.decode(String.self, forKey: .name)
            guard !name.isEmpty else { throw DecodingError.dataCorruptedError(forKey: .name, in: c, debugDescription: "没有名字") }
            aliases = ((try? c.decode([String].self, forKey: .aliases)) ?? []).filter { !$0.isEmpty }
            tier = (try? c.decode(String.self, forKey: .tier)) ?? "concept"
            brief = (try? c.decode(String.self, forKey: .brief)) ?? ""
            body = ((try? c.decode([String].self, forKey: .body)) ?? []).filter { !$0.isEmpty }
            needs = (try? c.decode([String].self, forKey: .needs)) ?? []
            rules = (try? c.decode([StudyPack.Lenient<Point>].self, forKey: .rules))?.compactMap(\.value) ?? []
            eg = try? c.decode(Point.self, forKey: .eg)
            cites = (try? c.decode([StudyPack.Lenient<Point>].self, forKey: .cites))?.compactMap(\.value) ?? []
            schools = (try? c.decode([StudyPack.Lenient<School>].self, forKey: .schools))?.compactMap(\.value) ?? []
            origin = (try? c.decode(Origin.self, forKey: .origin)).flatMap { $0.isEmpty ? nil : $0 }
            calc = ((try? c.decode([StudyPack.Lenient<String>].self, forKey: .calc))?.compactMap(\.value) ?? [])
            widget = try? c.decode(String.self, forKey: .widget)
        }
        init(name: String, aliases: [String] = [], tier: String = "concept", brief: String = "", needs: [String] = []) {
            self.name = name; self.aliases = aliases; self.tier = tier; self.brief = brief; self.needs = needs
            body = []; rules = []; eg = nil; cites = []; schools = []; origin = nil; calc = []; widget = nil
        }
        private enum K: String, CodingKey { case name, aliases, tier, brief, body, needs, rules, eg, cites, schools, origin, calc, widget }
    }
    /// 一处原文落点 + 一句说明(判法、例、书证共用)。落点必须有,说明可缺。
    struct Point: Decodable, Hashable {
        var note: String
        var at: Loc
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            at = try c.decode(Loc.self, forKey: .at)
            note = (try? c.decode(String.self, forKey: .note)) ?? ""
        }
        private enum K: String, CodingKey { case note, at }
    }
    /// 各家:书名(或人名)+ 一句 + 原文落点(可缺)。
    struct School: Decodable, Hashable {
        var name: String
        var note: String
        var at: Loc?
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            name = try c.decode(String.self, forKey: .name)
            note = (try? c.decode(String.self, forKey: .note)) ?? ""
            at = try? c.decode(Loc.self, forKey: .at)
        }
        private enum K: String, CodingKey { case name, note, at }
    }
    /// 来历:一段话 + 站内导读 / 人物志的原话(引文块)+ 一处落点(可缺)。
    struct Origin: Decodable, Hashable {
        var text: String
        var quotes: [String]
        var at: Loc?
        var isEmpty: Bool { text.isEmpty && quotes.isEmpty && at == nil }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            text = (try? c.decode(String.self, forKey: .text)) ?? ""
            quotes = ((try? c.decode([String].self, forKey: .quotes)) ?? []).filter { !$0.isEmpty }
            at = try? c.decode(Loc.self, forKey: .at)
        }
        private enum K: String, CodingKey { case text, quotes, at }
    }
    /// 小史的一节:题、几段、引文。
    struct HistoryItem: Decodable, Hashable {
        var title: String
        var body: [String]
        var quotes: [String]
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            title = (try? c.decode(String.self, forKey: .title)) ?? ""
            body = ((try? c.decode([String].self, forKey: .body)) ?? []).filter { !$0.isEmpty }
            quotes = ((try? c.decode([String].self, forKey: .quotes)) ?? []).filter { !$0.isEmpty }
            guard !title.isEmpty || !body.isEmpty else { throw DecodingError.dataCorrupted(.init(codingPath: d.codingPath, debugDescription: "空的一节")) }
        }
        private enum K: String, CodingKey { case title, body, quotes }
    }
    /// 带读的一课:题(「第一课 干支」)、一句交代(可缺)、几步。题空的、一步都解不出的课丢掉。
    struct Lesson: Decodable, Hashable {
        var title: String
        var note: String?
        var steps: [CourseStep]
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            title = ((try? c.decode(String.self, forKey: .title)) ?? "").trimmingCharacters(in: .whitespaces)
            note = (try? c.decode(String.self, forKey: .note)).flatMap { $0.isEmpty ? nil : $0 }
            steps = (try? c.decode([StudyPack.Lenient<CourseStep>].self, forKey: .steps))?.compactMap(\.value) ?? []
            guard !title.isEmpty, !steps.isEmpty else { throw DecodingError.dataCorrupted(.init(codingPath: d.codingPath, debugDescription: "空的一课")) }
        }
        init(title: String, note: String? = nil, steps: [CourseStep]) { self.title = title; self.note = note; self.steps = steps }
        private enum K: String, CodingKey { case title, note, steps }
    }
    /// 一步:一张卡(概念 id)或一处原文(落点,须带 book)。两样都写了的按卡算;都没有的、落点没有 book 的丢掉。
    enum CourseStep: Decodable, Hashable {
        case concept(String)
        case at(Loc)
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            if let id = try? c.decode(String.self, forKey: .concept), !id.isEmpty { self = .concept(id); return }
            if let l = try? c.decode(Loc.self, forKey: .at), let b = l.book, !b.isEmpty, l.ch >= 1 { self = .at(l); return }
            throw DecodingError.dataCorrupted(.init(codingPath: d.codingPath, debugDescription: "认不出的一步"))
        }
        private enum K: String, CodingKey { case concept, at }
    }

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        group = try c.decode(String.self, forKey: .group)
        v = try? c.decode(Int.self, forKey: .v)
        books = (try? c.decode([String].self, forKey: .books)) ?? []
        concepts = (try? c.decode([String: StudyPack.Lenient<Concept>].self, forKey: .concepts))?.compactMapValues(\.value) ?? [:]
        history = (try? c.decode([StudyPack.Lenient<HistoryItem>].self, forKey: .history))?.compactMap(\.value) ?? []
        allusions = (try? c.decode([String: StudyPack.Lenient<Allusion>].self, forKey: .allusions))?.compactMapValues(\.value) ?? [:]
        course = (try? c.decode([StudyPack.Lenient<Lesson>].self, forKey: .course))?.compactMap(\.value) ?? []
        tables = (try? c.decode([StudyPack.Lenient<BaseTable>].self, forKey: .tables))?.compactMap(\.value) ?? []
        tiaohou = try? c.decode(Tiaohou.self, forKey: .tiaohou)
        same = (try? c.decode([StudyPack.Lenient<Same>].self, forKey: .same))?.compactMap(\.value) ?? []
        reads = (try? c.decode([[StudyPack.Lenient<Read>]].self, forKey: .reads))?.map { $0.compactMap(\.value) } ?? []
        road = (try? c.decode([StudyPack.Lenient<RoadStop>].self, forKey: .road))?.compactMap(\.value) ?? []
        year = (try? c.decode([StudyPack.Lenient<Year>].self, forKey: .year))?.compactMap(\.value) ?? []
        index = Self.makeIndex(concepts)
        usesIndex = Self.makeUsesIndex(allusions)
    }
    init(group: String, concepts: [String: Concept], history: [HistoryItem] = [], allusions: [String: Allusion] = [:], course: [Lesson] = [], tables: [BaseTable] = []) {
        self.group = group; v = 1; books = []; self.concepts = concepts; self.history = history; self.allusions = allusions; self.course = course; self.tables = tables
        index = Self.makeIndex(concepts)
        usesIndex = Self.makeUsesIndex(allusions)
    }
    private enum K: String, CodingKey { case group, v, books, concepts, history, allusions, course, tables, tiaohou, same, reads, road, year }

    /// 典故用处的反查:书 → 「章:段」→ (典故 id, 那一处的 k)。见 Allusions.swift 的 allusions(book:ch:seg:k:)。
    private(set) var usesIndex: [String: [String: [(id: String, k: String)]]] = [:]

    static let supportedVersion = 1
    var isSupported: Bool { (v ?? 1) <= Self.supportedVersion }

    // MARK: 查询

    /// 名字与别称 → 概念 id(名字优先于别称;闸保证不撞,撞了取 id 小的)。
    private var index: [String: String] = [:]
    private static func makeIndex(_ cs: [String: Concept]) -> [String: String] {
        var out: [String: String] = [:]
        for (id, c) in cs.sorted(by: { $0.key < $1.key }) { for a in c.aliases where out[a] == nil { out[a] = id } }
        for (id, c) in cs.sorted(by: { $0.key > $1.key }) { out[c.name] = id }
        return out
    }
    /// 一个词(注的 k)整个等于某概念的名字或别称 → 它的 id。
    func concept(named k: String) -> String? { index[k.trimmingCharacters(in: .whitespaces)] }

    /// 这张卡的前置里指得到的。
    func needs(of id: String) -> [String] { (concepts[id]?.needs ?? []).filter { concepts[$0] != nil && $0 != id } }

    /// 用到它的:以它为前置的各卡(底座在前,各按名字的拼音)。
    func users(of id: String) -> [String] {
        concepts.filter { $0.key != id && $0.value.needs.contains(id) }.map(\.key).sorted(by: order)
    }

    /// 底座在前、概念在后,各按名字的拼音。
    func order(_ a: String, _ b: String) -> Bool {
        let ca = concepts[a], cb = concepts[b]
        let ta = ca?.isBasic == true ? 0 : 1, tb = cb?.isBasic == true ? 0 : 1
        if ta != tb { return ta < tb }
        let pa = Self.pinyin(ca?.name ?? a), pb = Self.pinyin(cb?.name ?? b)
        return pa != pb ? pa < pb : a < b
    }
    static func pinyin(_ s: String) -> String {
        (s.applyingTransform(.toLatin, reverse: false) ?? s).applyingTransform(.stripDiacritics, reverse: false) ?? s
    }

    /// 全部卡,底座在前、概念在后。
    var allIDs: [String] { concepts.keys.sorted(by: order) }

    /// 按前置深度分层(只看 ids 之内的前置;表里指不到的、不在 ids 里的前置不算):第一层没有前置,往下每层的卡,
    /// 其前置都落在上面几层,且至少一张在紧上一层。成环的(闸挡,这里兜底)按已走到的深度断开。各层按拼音排。
    func layers(_ ids: [String]) -> [[String]] {
        let set = Set(ids)
        var depth: [String: Int] = [:]
        var visiting: Set<String> = []
        func d(_ id: String) -> Int {
            if let v = depth[id] { return v }
            if visiting.contains(id) { return 0 }
            visiting.insert(id)
            let ns = (concepts[id]?.needs ?? []).filter { set.contains($0) && $0 != id }
            let v = ns.isEmpty ? 0 : 1 + (ns.map(d).max() ?? -1)
            visiting.remove(id)
            depth[id] = v
            return v
        }
        for id in ids where set.contains(id) { _ = d(id) }
        let n = (depth.values.max() ?? -1) + 1
        return (0..<n).map { lv in depth.filter { $0.value == lv }.map(\.key).sorted(by: order) }.filter { !$0.isEmpty }
    }

    /// 底座前置图的边(书首页「底座」画成图,观数第 3 批 §4 第 6 条):ids 之内「前置 → 卡」,去掉能经别的路走到的那条(传递归约),
    /// 免得「干支 → 十神」与「干支 → 日主 → 十神」两条都画、图成一团。
    func prereqEdges(_ ids: [String]) -> [(from: String, to: String)] {
        let set = Set(ids)
        let direct: [String: [String]] = Dictionary(uniqueKeysWithValues: ids.map { id in (id, (concepts[id]?.needs ?? []).filter { set.contains($0) && $0 != id }) })
        func reach(_ from: String, _ to: String, skip: String) -> Bool {
            // to 的前置里,除 skip 这条直连以外,能不能经别的前置往上走到 from
            var stack = (direct[to] ?? []).filter { $0 != skip }, seen: Set<String> = []
            while let x = stack.popLast() {
                if x == from { return true }
                if seen.insert(x).inserted { stack += direct[x] ?? [] }
            }
            return false
        }
        var out: [(String, String)] = []
        for id in ids { for n in direct[id] ?? [] where !reach(n, id, skip: n) { out.append((n, id)) } }
        return out.map { (from: $0.0, to: $0.1) }
    }

    /// 前置图的各层,层内按上一层父卡的平均位置排(交叉少些);第一层照拼音。
    func graphLayers(_ layers: [[String]]) -> [[String]] {
        var out: [[String]] = []
        var pos: [String: Double] = [:]
        for (i, ids) in layers.enumerated() {
            let row: [String]
            if i == 0 { row = ids } else {
                let bary: (String) -> Double = { id in
                    let ps = (self.concepts[id]?.needs ?? []).compactMap { pos[$0] }
                    return ps.isEmpty ? .infinity : ps.reduce(0, +) / Double(ps.count)
                }
                row = ids.enumerated().sorted { (bary($0.element), $0.offset) < (bary($1.element), $1.offset) }.map(\.element)
            }
            for (j, id) in row.enumerated() { pos[id] = Double(j) / Double(max(row.count - 1, 1)) }
            out.append(row)
        }
        return out
    }

    /// 底座卡分层(书首页「底座」)。
    var basicLayers: [[String]] { layers(concepts.filter { $0.value.isBasic }.map(\.key)) }

    /// 底座按书过滤的组:组里的书体裁各异(诗词曲:小令 / 套数 / 宫调只属元曲),底座卡只在它落点所在的书上出。
    /// 别的组的底座是全组共通的基础,一律全出。
    static let basicByBook: Set<String> = ["shici"]
    /// 一张卡的落点落在哪几本书(判法、例、书证、各家、来历)。
    func books(of id: String) -> Set<String> {
        guard let c = concepts[id] else { return [] }
        let locs = c.rules.map(\.at) + c.cites.map(\.at) + [c.eg?.at, c.origin?.at].compactMap { $0 } + c.schools.compactMap(\.at)
        return Set(locs.compactMap(\.book))
    }
    /// 这本书首页「底座」出的卡分层;按书过滤的组只留落点在这本书的卡(没有就是空,书首页不出「底座」那一块)。
    func basicLayers(for book: String) -> [[String]] {
        guard Self.basicByBook.contains(group) else { return basicLayers }
        return layers(concepts.filter { $0.value.isBasic && books(of: $0.key).contains(book) }.map(\.key))
    }

    /// 卡底常驻的一句(按组);别的组不出。
    var footnote: String? { Self.footnote(group) }
    static func footnote(_ group: String) -> String? {
        switch group {
        case "mingli": return "只讲书里怎么说\u{FF0C}不作推断。"
        case "zhongyi": return "研习文献\u{FF0C}不作诊疗。"
        // 丹经三本(参同契 / 黄庭 / 悟真篇)的隐语卡:与命理、中医同为红线最严的一组(规格 §8.3)
        case "dao": return "只讲书里怎么用这些词\u{FF0C}不演工法。"
        default: return nil
        }
    }
}

/// 清单里一本书的组包(可选;老清单没有)。写坏了当没有,不连累这本书进书目。
struct BaseInfo: Codable, Hashable {
    var group: String
    var file: String
    var bytes: Int?
    /// 「这门学问的来路」页顶的题图(base-art.<键>.<哈希>.jpg);没有图的组不带。写坏了当没有。
    var art: Art?
    struct Art: Codable, Hashable {
        var file: String
        var bytes: Int?
    }
    init(from d: Decoder) throws {
        let c = try? d.container(keyedBy: K.self)
        group = (try? c?.decode(String.self, forKey: .group)) ?? ""
        file = (try? c?.decode(String.self, forKey: .file)) ?? ""
        bytes = try? c?.decode(Int.self, forKey: .bytes)
        art = (try? c?.decode(Art.self, forKey: .art)).flatMap { $0.file.isEmpty ? nil : $0 }
    }
    private enum K: String, CodingKey { case group, file, bytes, art }
}

// MARK: 载入

/// 组包:下载过的存在 Library 的 packs 目录(base.<组>.json,一组一份,几本书共用),跟着书一起下。
/// 书通过自己读法包的 `base` 找到组包;没有读法包(或读法包还没下好)时退到清单书条目的 base.group。
@MainActor
@Observable
final class BaseStore {
    static let shared = BaseStore()
    @ObservationIgnored private var cache: [String: BasePack?] = [:]
    @ObservationIgnored private var loading: Set<String> = []
    @ObservationIgnored private var failed: Set<String> = []
    /// 下好新包时加一,看着它的界面(书首页)跟着刷新。
    private(set) var version = 0
    /// 组包本身换了(下好新包)才加一;题图下好不算。阅读页看它重排:章首前置条(「这一章要用到」)在排版里,
    /// 组包晚到时此前排好的那一章少这一条,不重排就比下次打开少一两行、分页差一页(诗经第一章、长短经第二卷复现过)。
    private(set) var packVersion = 0

    private static let dir: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("packs", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    private static func local(_ g: String) -> URL { dir.appendingPathComponent("base.\(g).json") }
    private static func localName(_ g: String) -> String? { UserDefaults.standard.string(forKey: "desk.base.\(g)") }

    /// 这本书属哪一组(没有组包的书 nil)。
    func group(of book: String) -> String? {
        if let g = StudyStore.pack(book)?.base, !g.isEmpty { return g }
        if let g = Library.shared.book(book)?.base?.group, !g.isEmpty { return g }
        return nil
    }
    /// 这本书的组包。
    func pack(for book: String) -> BasePack? { group(of: book).flatMap { pack($0) } }

    func pack(_ group: String) -> BasePack? {
        _ = version
        if let c = cache[group] { return c }
        #if DEBUG
        // 调试顶替:DESK_BASE=<组>=<路径>;<组>=<路径>(DESK_BASE 也是内容服务地址的开关,值里有「://」的是地址,这里不认)
        if let v = ProcessInfo.processInfo.environment["DESK_BASE"], let f = Self.debugPath(v, group),
           let p = Self.decode(try? Data(contentsOf: URL(fileURLWithPath: f)), group) {
            cache[group] = p
            return p
        }
        #endif
        let p = Self.decode(try? Data(contentsOf: Self.local(group)), group)
        cache[group] = p
        return p
    }

    /// DESK_BASE 的值里给这一组的路径(「组=路径;组=路径」);值是网址的返回 nil。
    nonisolated static func debugPath(_ v: String, _ group: String) -> String? {
        guard !v.contains("://") else { return nil }
        for p in v.split(separator: ";").map({ $0.trimmingCharacters(in: .whitespaces) }) {
            guard let eq = p.firstIndex(of: "="), p[..<eq] == group else { continue }
            return String(p[p.index(after: eq)...])
        }
        return nil
    }

    nonisolated static func decode(_ d: Data?, _ group: String) -> BasePack? {
        guard let d, let p = try? JSONDecoder().decode(BasePack.self, from: d), p.group == group, p.isSupported else { return nil }
        return p
    }

    /// 清单上这本书挂着组包、本机没有(或文件名变了)就下载;组包带题图的,题图随后一起下。下不到不碍读书,下次再试。
    func ensure(_ b: BookInfo) async {
        await ensurePack(b)
        await ensureArt(b)
    }

    private func ensurePack(_ b: BookInfo) async {
        guard !b.isDeskbook, let info = b.base, !info.group.isEmpty, !info.file.isEmpty,
              !loading.contains(info.group), !failed.contains(info.file) else { return }
        let g = info.group
        if Self.localName(g) == info.file, FileManager.default.fileExists(atPath: Self.local(g).path) { return }
        loading.insert(g)
        defer { loading.remove(g) }
        guard let (data, resp) = try? await Library.session.data(from: Library.base.appendingPathComponent(info.file)),
              (resp as? HTTPURLResponse)?.statusCode == 200, let p = Self.decode(data, g) else { failed.insert(info.file); return }
        do { try data.write(to: Self.local(g), options: .atomic) } catch { return }
        UserDefaults.standard.set(info.file, forKey: "desk.base.\(g)")
        cache[g] = p
        version += 1
        packVersion += 1
    }

    // MARK: 来路页题图

    @ObservationIgnored private var artCache: [String: UIImage] = [:]
    private static func localArt(_ g: String) -> URL { dir.appendingPathComponent("base-art.\(g).jpg") }
    private static func localArtName(_ g: String) -> String? { UserDefaults.standard.string(forKey: "desk.base.art.\(g)") }

    /// 这一组「来路」页的题图;没下到(或这一组没有图)nil,页上不占位。
    func art(_ group: String) -> UIImage? {
        _ = version
        if let i = artCache[group] { return i }
        var url = Self.localArt(group)
        #if DEBUG
        // 调试顶替:DESK_BASE_ART=<组>=<本机图片路径>;<组>=<路径>
        if let v = ProcessInfo.processInfo.environment["DESK_BASE_ART"], let f = Self.debugPath(v, group) { url = URL(fileURLWithPath: f) }
        #endif
        guard FileManager.default.fileExists(atPath: url.path), let img = Downsample.image(url, maxPixel: 1600) else { return nil }
        artCache[group] = img
        return img
    }

    /// 清单上这一组带题图、本机没有(或文件名变了)就下载,存在组包旁边。
    private func ensureArt(_ b: BookInfo) async {
        guard !b.isDeskbook, let info = b.base, !info.group.isEmpty, let a = info.art,
              !loading.contains("art:" + info.group), !failed.contains(a.file) else { return }
        let g = info.group
        if Self.localArtName(g) == a.file, FileManager.default.fileExists(atPath: Self.localArt(g).path) { return }
        loading.insert("art:" + g)
        defer { loading.remove("art:" + g) }
        guard let (data, resp) = try? await Library.session.data(from: Library.base.appendingPathComponent(a.file)),
              (resp as? HTTPURLResponse)?.statusCode == 200, UIImage(data: data) != nil else { failed.insert(a.file); return }
        do { try data.write(to: Self.localArt(g), options: .atomic) } catch { return }
        UserDefaults.standard.set(a.file, forKey: "desk.base.art.\(g)")
        artCache[g] = nil
        version += 1
    }
}

// MARK: 带读的进度

/// 带读看过哪几步(本机;键 desk.course.<组>,值是逗号连起来的「课下标.步下标」,下标都是组包里的原下标)。
/// 概念步「看过」与 ConceptSeen 互通:那张卡在别处打开过也算(见 BasePack.isStepSeen)。
enum CourseProgress {
    static func key(_ group: String) -> String { "desk.course.\(group)" }
    static func token(_ lesson: Int, _ step: Int) -> String { "\(lesson).\(step)" }
    static func parse(_ raw: String) -> Set<String> {
        Set(raw.split(separator: ",").map(String.init).filter { t in
            let p = t.split(separator: ".")
            return p.count == 2 && p.allSatisfy { Int($0) != nil }
        })
    }
    static func all(_ group: String) -> Set<String> { parse(UserDefaults.standard.string(forKey: key(group)) ?? "") }
    static func mark(_ group: String, _ lesson: Int, _ step: Int) {
        var s = all(group)
        guard s.insert(token(lesson, step)).inserted else { return }
        UserDefaults.standard.set(s.sorted().joined(separator: ","), forKey: key(group))
    }
}

extension BasePack {
    /// 一课里出得来的步:(组包里的原下标, 步)。概念指不到的丢掉;落点由 ok 判(那本书不在书目里、章段越界的丢掉)。
    func courseSteps(_ lesson: Int, at ok: (Loc) -> Bool) -> [(index: Int, step: CourseStep)] {
        guard course.indices.contains(lesson) else { return [] }
        return course[lesson].steps.enumerated().compactMap { i, s in
            switch s {
            case .concept(let id): return concepts[id] == nil ? nil : (i, s)
            case .at(let l): return ok(l) ? (i, s) : nil
            }
        }
    }

    /// 这一步看过没有:记过「课.步」的,或是一张在别处打开过的卡。
    func isStepSeen(_ lesson: Int, _ index: Int, _ step: CourseStep, marks: Set<String>, concepts seen: Set<String>) -> Bool {
        if marks.contains(CourseProgress.token(lesson, index)) { return true }
        if case .concept(let id) = step { return seen.contains(id) }
        return false
    }

    /// 课表:每一课出得来几步、看过几步。一步都出不来的课不列。
    func courseStatus(marks: Set<String>, concepts seen: Set<String>, at ok: (Loc) -> Bool) -> [(lesson: Int, seen: Int, total: Int)] {
        course.indices.compactMap { i in
            let ss = courseSteps(i, at: ok)
            guard !ss.isEmpty else { return nil }
            return (i, ss.filter { isStepSeen(i, $0.index, $0.step, marks: marks, concepts: seen) }.count, ss.count)
        }
    }

    /// 书首页那一行的小字:一步没看过「共 N 课」· 看了一些「学到第 N 课」(第一个没看完的课)· 全看完「N 课都看过了」。
    static func courseLine(_ status: [(lesson: Int, seen: Int, total: Int)]) -> String {
        let n = Numerals.chinese(status.count)
        if status.allSatisfy({ $0.seen == 0 }) { return "共\(n)课" }
        guard let cur = status.first(where: { $0.seen < $0.total }) else { return "\(n)课都看过了" }
        return "学到第\(Numerals.chinese(cur.lesson + 1))课"
    }
}

// MARK: 打开过的卡

/// 打开过哪几张概念卡(本机;键 desk.concept.seen.<组>,值是逗号连起来的 id 集合)。章首前置条变淡、书首页「底座」打勾。
/// 不限主线程:排版的绘制(DeskLayoutManager)也读它。
enum ConceptSeen {
    static func key(_ group: String) -> String { "desk.concept.seen.\(group)" }
    static func parse(_ raw: String) -> Set<String> { Set(raw.split(separator: ",").map(String.init)) }
    static func all(_ group: String) -> Set<String> { parse(UserDefaults.standard.string(forKey: key(group)) ?? "") }
    static func isSeen(_ group: String, _ id: String) -> Bool { all(group).contains(id) }
    static func mark(_ group: String, _ id: String) {
        var s = all(group)
        guard s.insert(id).inserted else { return }
        UserDefaults.standard.set(s.sorted().joined(separator: ","), forKey: key(group))
    }
}

// MARK: 看过的词

/// 观数各书:点开看过注的词(本机;键 desk.term.seen)与打开过的概念卡,正文里不再划线——越读越清爽,还划着的就是没见过的。
/// 排版的绘制逐处问它,所以集合留在内存里(加锁,不限主线程)。
enum TermSeen {
    static let group = "mingli"
    static let key = "desk.term.seen"
    private static let lock = NSLock()
    nonisolated(unsafe) private static var plain: Set<String>?
    nonisolated(unsafe) private static var concepts: (raw: String, ids: Set<String>)?

    static var on: Bool { UserDefaults.standard.object(forKey: NoteLines.fadeKey) as? Bool ?? true }
    static func mark(_ k: String) {
        lock.lock(); defer { lock.unlock() }
        var s = plain ?? load()
        guard s.insert(k).inserted else { return }
        plain = s
        UserDefaults.standard.set(s.sorted().joined(separator: ","), forKey: key)
    }
    /// 都重新划上。概念卡的打勾是另一回事、不动它:只记下「到此为止看过的」,算作没看过。
    static func reset() {
        lock.lock(); defer { lock.unlock() }
        plain = []
        UserDefaults.standard.removeObject(forKey: key)
        UserDefaults.standard.set(UserDefaults.standard.string(forKey: ConceptSeen.key(group)) ?? "", forKey: key + ".base")
        concepts = nil
    }
    private static func load() -> Set<String> { ConceptSeen.parse(UserDefaults.standard.string(forKey: key) ?? "") }
    /// 这处线藏不藏。t 见 NSAttributedString.Key.deskTerm。
    static func hidden(_ t: String) -> Bool {
        guard on else { return false }
        if t.hasSuffix("*") { return true }
        lock.lock(); defer { lock.unlock() }
        let k = String(t.dropFirst(2))
        if t.hasPrefix("p:") { let s = plain ?? load(); plain = s; return s.contains(k) }
        let raw = UserDefaults.standard.string(forKey: ConceptSeen.key(group)) ?? ""
        if concepts?.raw != raw { concepts = (raw, ConceptSeen.parse(raw).subtracting(ConceptSeen.parse(UserDefaults.standard.string(forKey: key + ".base") ?? ""))) }
        return concepts?.ids.contains(k) ?? false
    }
}

// MARK: 算一算(calc)

/// 卡上「可算的断言」(语法见 scripts/desk/check-desk-base.mjs 的 CALC_HELP / parseCalc):用干支规则引擎现算,
/// 算得出、且是卡上写的结果之一,才排成一行读得懂的话。引擎里没有的函数、参数不认的,一律不显示。
enum ConceptCalc {
    struct Parsed: Equatable {
        var fn: String
        var args: [String]
        var expect: [String]
        /// changsheng 的说法:顺逆(默认)· 同生。
        var school: String
    }
    struct Line: Equatable, Hashable {
        var text: String
        /// 带 @同生 的:标一句小字。
        var note: String?
        var spoken: String
    }

    static let schools = ["顺逆", "同生"]

    /// 全角括号、逗号、等号、竖线、@ 一律当半角;去掉空白。
    static func normalize(_ s: String) -> String {
        var o = s
        for (a, b) in [("（", "("), ("）", ")"), ("，", ","), ("＝", "="), ("｜", "|"), ("＠", "@")] { o = o.replacingOccurrences(of: a, with: b) }
        return o.filter { !$0.isWhitespace }
    }

    /// 解析:函数名(参数,…)=期望值[|期望值…][@说]。读不懂的返回 nil。
    static func parse(_ src: String) -> Parsed? {
        let s = normalize(src)
        guard let open = s.firstIndex(of: "("), let close = s.firstIndex(of: ")"), open < close else { return nil }
        let fn = String(s[..<open])
        guard !fn.isEmpty, fn.allSatisfy({ $0.isASCII && $0.isLowercase }) else { return nil }
        let argStr = s[s.index(after: open)..<close]
        guard !argStr.contains("("), !argStr.contains(")") else { return nil }
        var rest = s[s.index(after: close)...]
        guard rest.first == "=" else { return nil }
        rest = rest.dropFirst()
        var school: String?
        if let at = rest.firstIndex(of: "@") { school = String(rest[rest.index(after: at)...]); rest = rest[..<at] }
        let expect = rest.split(separator: "|").map(String.init).filter { !$0.isEmpty }
        guard !expect.isEmpty else { return nil }
        if let school {
            guard fn == "changsheng", schools.contains(school) else { return nil }
        }
        return Parsed(fn: fn, args: argStr.split(separator: ",").map(String.init).filter { !$0.isEmpty }, expect: expect, school: school ?? "顺逆")
    }

    /// 现算:引擎算出的值;函数不认、参数个数不对、引擎不认参数的返回 nil。
    static func evaluate(_ p: Parsed) -> String? {
        typealias G = GanzhiRules
        let a = p.args
        func need(_ n: Int) -> Bool { a.count == n }
        func pairIn(_ pairs: [[String]]) -> Bool { pairs.contains { Set($0) == Set([a[0], a[1]]) && a[0] != a[1] } }
        switch p.fn {
        case "shishen": return need(2) ? G.shishen(day: a[0], other: a[1]) : nil
        case "ganwx": return need(1) ? G.ganWuxing(a[0]) : nil
        case "zhiwx": return need(1) ? G.zhiWuxing(a[0]) : nil
        case "yinyang": return need(1) ? G.yinYang(a[0]) : nil
        case "sheng": return need(1) ? G.shengOf(a[0]) : nil
        case "ke": return need(1) ? G.keOf(a[0]) : nil
        case "shengby": return need(1) ? G.shengBy(a[0]) : nil
        case "keby": return need(1) ? G.keBy(a[0]) : nil
        case "rel": return need(2) ? G.relation(a[0], a[1])?.rawValue : nil
        case "canggan": return need(1) ? G.cangGan(a[0])?.joined() : nil
        case "yueling": return need(1) ? G.lingWuxing(monthZhi: a[0], rule: .siji) : nil
        case "wangxiang": return need(2) ? G.wangxiang(a[0], monthZhi: a[1], rule: .siji) : nil
        case "ganhe":
            guard need(2), G.isGan(a[0]), G.isGan(a[1]) else { return nil }
            return G.ganHe.first { Set($0.pair) == Set(a) && a[0] != a[1] }?.hua ?? "否"
        case "liuhe":
            guard need(2), G.isZhi(a[0]), G.isZhi(a[1]) else { return nil }
            guard let h = G.liuhe.first(where: { Set($0.pair) == Set(a) && a[0] != a[1] }) else { return "否" }
            return h.hua ?? "合"
        case "chong":
            guard need(2), G.isZhi(a[0]), G.isZhi(a[1]) else { return nil }
            return pairIn(G.liuchong) ? "是" : "否"
        case "hai":
            guard need(2), G.isZhi(a[0]), G.isZhi(a[1]) else { return nil }
            return pairIn(G.liuhai) ? "是" : "否"
        case "xing":
            guard need(2), G.isZhi(a[0]), G.isZhi(a[1]) else { return nil }
            let g = G.xing.first { x in a[0] == a[1] ? x.isSelf && x.zhi.contains(a[0]) : !x.isSelf && x.zhi.contains(a[0]) && x.zhi.contains(a[1]) }
            return g?.name ?? "否"
        case "sanhe":
            guard need(3), a.allSatisfy(G.isZhi) else { return nil }
            return G.sanhe.first { $0.zhi.sorted() == a.sorted() }?.ju ?? "否"
        case "sanhui":
            guard need(3), a.allSatisfy(G.isZhi) else { return nil }
            return G.sanhui.first { $0.zhi.sorted() == a.sorted() }?.fang ?? "否"
        case "nayin": return need(1) ? G.nayin(a[0]) : nil
        case "monthgan": return need(2) ? G.monthGan(yearGan: a[0], monthZhi: a[1]) : nil
        case "hourgan": return need(2) ? G.hourGan(dayGan: a[0], hourZhi: a[1]) : nil
        case "jiazi": return need(1) ? G.jiaziIndex(a[0]).map { String($0 + 1) } : nil
        case "changsheng":
            guard need(2) else { return nil }
            return G.changsheng(a[0], a[1], rule: p.school == "同生" ? .tongShengTongSi : .yangShunYinNi)
        default: return nil
        }
    }

    /// 一条 calc 的核对结果:nil = 过;否则是给人看的原因(单测逐条报)。
    static func verify(_ src: String) -> String? {
        guard let p = parse(src) else { return "读不懂" }
        guard let got = evaluate(p) else { return "引擎算不出（\(p.fn)）" }
        return p.expect.contains(got) ? nil : "引擎算出「\(got)」，卡上写的是「\(p.expect.joined(separator: "|"))」"
    }

    /// 能显示的一行;算不出、对不上的 nil。
    static func line(_ src: String) -> Line? {
        guard let p = parse(src), let got = evaluate(p), p.expect.contains(got) else { return nil }
        guard let t = phrase(p, got) else { return nil }
        return Line(text: t, note: p.fn == "changsheng" && p.school == "同生" ? "此依阴阳同生同死之说" : nil,
                    spoken: t.replacingOccurrences(of: " · ", with: ",").replacingOccurrences(of: " ", with: ""))
    }

    /// 各函数的说法模板。
    static func phrase(_ p: Parsed, _ v: String) -> String? {
        let a = p.args
        let j = a.joined(separator: " ")
        switch p.fn {
        case "shishen": return "\(a[0]) 见 \(a[1]) · \(v)"
        case "ganwx", "zhiwx": return "\(a[0]) · 属\(v)"
        case "yinyang": return "\(a[0]) · \(v)"
        case "sheng": return "\(a[0]) 生 \(v)"
        case "ke": return "\(a[0]) 克 \(v)"
        case "shengby": return "\(v) 生 \(a[0])"
        case "keby": return "\(v) 克 \(a[0])"
        case "rel":
            switch v {
            case "同": return "\(a[0]) \(a[1]) · 同类"
            case "生": return "\(a[0]) 生 \(a[1])"
            case "克": return "\(a[0]) 克 \(a[1])"
            case "被生": return "\(a[1]) 生 \(a[0])"
            case "被克": return "\(a[1]) 克 \(a[0])"
            default: return nil
            }
        case "canggan": return "\(a[0]) 藏 " + v.map(String.init).joined(separator: " ")
        case "yueling": return "\(a[0])月 · \(v)当令"
        case "wangxiang": return "\(a[0]) 在 \(a[1])月 · \(v)"
        case "ganhe": return v == "否" ? "\(j) · 不合" : "\(j) · 合化\(v)"
        case "liuhe": return v == "否" ? "\(j) · 不合" : v == "合" ? "\(j) · 六合" : "\(j) · 六合化\(v)"
        case "chong": return "\(j) · " + (v == "是" ? "相冲" : "不冲")
        case "hai": return "\(j) · " + (v == "是" ? "相害" : "不害")
        case "xing": return "\(j) · " + (v == "否" ? "不刑" : v)
        case "sanhe": return "\(j) · " + (v == "否" ? "不成局" : "三合\(v)局")
        case "sanhui": return "\(j) · " + (v == "否" ? "不成方" : "三会\(v)方")
        case "nayin": return "\(a[0]) · \(v)"
        case "monthgan": return "\(a[0])年 \(a[1])月 · 月干\(v)"
        case "hourgan": return "\(a[0])日 \(a[1])时 · 时干\(v)"
        case "jiazi": return Int(v).map { "\(a[0]) · 六十甲子第\(Numerals.chinese($0))" }
        case "changsheng": return "\(a[0]) 在 \(a[1]) · \(v)"
        default: return nil
        }
    }
}
