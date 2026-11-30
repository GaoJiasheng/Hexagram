import Foundation

/// 读法包 v1(格式 docs/desk-reading-spec.md §1;道理 docs/desk-reading-design.md):一本书自己的「形」。
/// 由 scripts/desk/build-study.mjs 生成;内置六本随 App 带(Desk/Study/<id>.study.json),其余按清单 `study` 下载。
/// 每个字段都可缺省、某一块写坏了只丢那一块——老文件(周易第一期没有 v)、只写了一部分的书都要解得出来。
/// 周易第一期的 wenyan(文言分节)、gua(各卦提要)两个字段保留。
struct StudyPack: Decodable {
    /// 落点:章号(内容包 chapters[].no,1 起)、段下标(segs 下标,0 起;nil = 整章)、该段原文的精确子串(nil = 整段)。
    struct Loc: Codable, Hashable {
        var ch: Int
        var seg: Int?
        var k: String?
        /// 这个落点盖不盖得住某一段(只到章的落点盖住整章)。
        func covers(ch c: Int, seg s: Int) -> Bool { ch == c && (seg == nil || seg == s) }
    }

    enum LayerStyle: String { case flush, flushBold = "flush-bold", indent, rule, quiet }

    struct Layer: Decodable, Hashable {
        var name: String
        var note: String      // 说明卡底下那一段交代(缺省为空)
        var toc: String?      // 目录里这一层的一句交代
        var style: String?    // 原样存;认不出的样式不至于让整层解不开
        var styleKind: LayerStyle? { style.flatMap(LayerStyle.init(rawValue:)) }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            name = (try? c.decode(String.self, forKey: .name)) ?? ""
            note = (try? c.decode(String.self, forKey: .note)) ?? ""
            toc = try? c.decode(String.self, forKey: .toc)
            style = try? c.decode(String.self, forKey: .style)
        }
        private enum K: String, CodingKey { case name, note, toc, style }
    }

    /// 一段的标记:属哪一层、段名与说明卡、说话人、段旨、汇读键、从这段起 / 到这段止的节。
    struct Mark: Decodable, Hashable {
        var layer: String?
        var label: String?
        var card: String?
        var speaker: String?
        var gist: String?
        var set: String?
        var open: [String]    // 一段上可以同时起几节(写成字符串或数组都认)
        var close: [String]
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            layer = try? c.decode(String.self, forKey: .layer)
            label = try? c.decode(String.self, forKey: .label)
            card = try? c.decode(String.self, forKey: .card)
            speaker = try? c.decode(String.self, forKey: .speaker)
            gist = try? c.decode(String.self, forKey: .gist)
            set = try? c.decode(String.self, forKey: .set)
            open = Self.strings(c, .open)
            close = Self.strings(c, .close)
        }
        private static func strings(_ c: KeyedDecodingContainer<K>, _ k: K) -> [String] {
            if let s = try? c.decode(String.self, forKey: k) { return [s] }
            return (try? c.decode([String].self, forKey: k)) ?? []
        }
        private enum K: String, CodingKey { case layer, label, card, speaker, gist, set, open, close }
    }

    struct Eg: Decodable, Hashable {
        var q: String
        var from: String
        var at: Loc?          // 没有落点 = 站外引文(书外的话)
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            q = (try? c.decode(String.self, forKey: .q)) ?? ""
            from = (try? c.decode(String.self, forKey: .from)) ?? ""
            at = try? c.decode(Loc.self, forKey: .at)
        }
        private enum K: String, CodingKey { case q, from, at }
    }
    struct Card: Decodable, Hashable {
        var same: String?     // 与另一张卡同一份内容(系辞上、系辞下 → 系辞)
        var name: String?
        var short: String?    // 页脚这类窄处用的短名(文言传 → 文言);缺省用 name
        var layer: String?
        var kicker: String?
        var brief: String?
        var intro: String?    // 单独成篇的传:篇首那一段
        var body: [String]?
        var eg: Eg?
        var see: [String]?    // 卡底下列的相关卡,可以接着点
        var set: String?      // 「全书还有 N 处」进的汇读
    }

    // —— C 结构目录 ——
    struct Outline: Decodable, Hashable {
        var kind: String              // tree · grid · matrix · list
        var title: String?
        var nodes: [Node]?
        var rows: [Axis]?
        var cols: [Axis]?
        var cells: [String: Cell]?    // 键「行键|列键」
        func cell(row: String, col: String) -> Cell? { cells?["\(row)|\(col)"] }
    }
    struct Node: Decodable, Hashable {
        var title: String
        var note: String?
        var from: Int?        // 章号范围(tree / grid)
        var to: Int?
        var at: Loc?          // 指到一处(list)
        var card: String?
        var set: String?
        var children: [Node]?
    }
    /// 方阵的一行 / 一列:数据里可以只写键(字符串),也可以写 {key, title}。
    struct Axis: Decodable, Hashable {
        var key: String
        var title: String
        init(from d: Decoder) throws {
            if let s = try? d.singleValueContainer().decode(String.self) { key = s; title = s; return }
            let c = try d.container(keyedBy: K.self)
            key = try c.decode(String.self, forKey: .key)
            title = (try? c.decode(String.self, forKey: .title)) ?? key
        }
        private enum K: String, CodingKey { case key, title }
    }
    struct Cell: Decodable, Hashable { var title: String?; var at: Loc; var n: Int? }

    // —— D 互指 ——
    struct Xref: Decodable, Hashable {
        var from: Loc
        var to: Loc
        var kind: String      // quote 引用 · echo 重出 · gloss 解说 · sequel 接着讲
        var note: String?
    }

    // —— E 汇读 ——
    struct SetItem: Decodable, Hashable { var at: Loc; var note: String? }
    struct StudySet: Decodable, Hashable {
        var kind: String      // person · concept · line …
        var name: String
        var card: String?
        var note: String?
        var aliases: [String]?   // 人名的别称(子贡 / 赐),闸核「名字在段里」时一并认
        var items: [SetItem]
    }

    // —— F 说话人 ——
    struct Speaker: Decodable, Hashable { var name: String; var short: String?; var set: String?; var card: String? }

    // —— G 背与测 ——
    struct Recite: Decodable, Hashable { var title: String; var set: String?; var items: [Loc]? }
    struct Quiz: Decodable, Hashable { var kind: String; var title: String?; var set: String?; var recite: String?; var items: [Loc]? }

    // —— H 筛读 ——
    struct ReadPath: Decodable, Hashable {
        var key: String
        var title: String
        var note: String?
        var layer: String?
        var speaker: String?
        var set: String?
        var items: [Loc]?
    }

    // —— I 骨架 ——
    struct Skeleton: Decodable, Hashable { var thesis: String; var steps: [Step] }
    struct Step: Decodable, Hashable {
        var title: String
        var gist: String?
        var from: Int         // 本章段下标
        var to: Int
        var items: [StepItem]?
    }
    struct StepItem: Decodable, Hashable { var k: String; var at: Loc }

    // —— 周易第一期 ——
    struct Group: Codable, Hashable { var at: Int; var title: String }
    struct Wenyan: Codable, Hashable { var note: String; var groups: [Group] }
    struct GuaInfo: Codable, Hashable { var summary: String }

    /// 本 App 认得的最高格式版本;下载来的包高于它就不用(退回随 App 带的那份)。
    static let supportedVersion = 1

    var book: String
    var v: Int?               // 第一期的周易文件没有,当 1
    var layers: [String: Layer]
    var marks: [String: [String: Mark]]     // 章号 → 段下标 → 标记(键是字符串,照 JSON 原样)
    var cards: [String: Card]
    var outline: Outline?
    var xrefs: [Xref]
    var sets: [String: StudySet]
    var speakers: [String: Speaker]
    var recite: [Recite]
    var quiz: [Quiz]
    var paths: [ReadPath]
    var skeleton: [String: Skeleton]
    var wenyan: [String: Wenyan]?
    var gua: [String: GuaInfo]?

    /// 节的起止(由 marks 的 open / close 配出来;交叉、不成对的在构建期被闸挡掉,这里只按栈配)。
    struct Section: Hashable { var key: String; var from: Loc; var to: Loc }
    private(set) var sections: [Section] = []

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        book = try c.decode(String.self, forKey: .book)
        v = try? c.decode(Int.self, forKey: .v)
        // 一块解不开只丢这一块:读法包是新加字段最多的地方
        layers = (try? c.decode([String: Layer].self, forKey: .layers)) ?? [:]
        marks = (try? c.decode([String: [String: Mark]].self, forKey: .marks)) ?? [:]
        cards = (try? c.decode([String: Card].self, forKey: .cards)) ?? [:]
        outline = try? c.decode(Outline.self, forKey: .outline)
        xrefs = (try? c.decode([Xref].self, forKey: .xrefs)) ?? []
        sets = (try? c.decode([String: StudySet].self, forKey: .sets)) ?? [:]
        speakers = (try? c.decode([String: Speaker].self, forKey: .speakers)) ?? [:]
        recite = (try? c.decode([Recite].self, forKey: .recite)) ?? []
        quiz = (try? c.decode([Quiz].self, forKey: .quiz)) ?? []
        paths = (try? c.decode([ReadPath].self, forKey: .paths)) ?? []
        skeleton = (try? c.decode([String: Skeleton].self, forKey: .skeleton)) ?? [:]
        wenyan = try? c.decode([String: Wenyan].self, forKey: .wenyan)
        gua = try? c.decode([String: GuaInfo].self, forKey: .gua)
        sections = Self.pairSections(marks)
    }
    private enum K: String, CodingKey { case book, v, layers, marks, cards, outline, xrefs, sets, speakers, recite, quiz, paths, skeleton, wenyan, gua }

    var isSupported: Bool { (v ?? 1) <= Self.supportedVersion }

    // MARK: 查询

    func card(_ key: String) -> Card? {
        guard let c = cards[key] else { return nil }
        if let s = c.same { return cards[s] }
        return c
    }

    /// 某一章有标记的段:段下标 → 标记。
    func marks(ch: Int) -> [Int: Mark] {
        guard let m = marks[String(ch)] else { return [:] }
        return Dictionary(uniqueKeysWithValues: m.compactMap { k, v in Int(k).map { ($0, v) } })
    }
    func mark(ch: Int, seg: Int) -> Mark? { marks[String(ch)]?[String(seg)] }

    func set(_ key: String) -> StudySet? { sets[key] }
    func sets(kind: String) -> [(key: String, set: StudySet)] { sets.filter { $0.value.kind == kind }.sorted { $0.key < $1.key }.map { ($0.key, $0.value) } }
    func speaker(_ key: String) -> Speaker? { speakers[key] }
    func path(_ key: String) -> ReadPath? { paths.first { $0.key == key } }
    func skeleton(ch: Int) -> Skeleton? { skeleton[String(ch)] }

    /// 从这一段出发的互指(这一段里有字句说的是别处)。
    func xrefs(from ch: Int, seg: Int) -> [Xref] { xrefs.filter { $0.from.covers(ch: ch, seg: seg) } }
    /// 指到这一段的互指(反向记号:谁引过这一段)。
    func xrefs(to ch: Int, seg: Int) -> [Xref] { xrefs.filter { $0.to.covers(ch: ch, seg: seg) } }

    /// 盖住这一段的节,外层在前、最里层在后。
    func sections(at ch: Int, seg: Int) -> [Section] {
        sections.filter { s in
            let after = (s.from.ch, s.from.seg ?? 0) <= (ch, seg)
            let before = (ch, seg) <= (s.to.ch, s.to.seg ?? Int.max)
            return after && before
        }
    }

    // MARK: 分层版式(A)

    /// 一段属哪一层:自己标了就是自己的;没标的,跟最里层盖住它的那一节的开头段(故事里的段只在起点写一次层)。
    func layerKey(ch: Int, seg: Int) -> String? {
        if let l = mark(ch: ch, seg: seg)?.layer { return l }
        for s in sections(at: ch, seg: seg).reversed() { if let l = mark(ch: s.from.ch, seg: s.from.seg ?? 0)?.layer { return l } }
        return nil
    }

    /// 一节的说明卡键:先找与节键同名的卡,再去掉末尾「:…」找(wenyan:1 → wenyan;各卦的文言是同一张卡)。
    func sectionCardKey(_ key: String) -> String? {
        if cards[key] != nil { return key }
        if let i = key.lastIndex(of: ":"), cards[String(key[..<i])] != nil { return String(key[..<i]) }
        return nil
    }

    /// 这一节要不要另起节头。开节那段自己就标了段名、且段名的卡就是这节的卡(周易「经 · 爻辞」)时,段名就是节头,不再重写一行;
    /// 找不到卡的节没有名字可写,也不起节头(rule 的线照画)。
    func sectionHeaded(_ s: Section) -> Bool {
        guard let ck = sectionCardKey(s.key) else { return false }
        let m = mark(ch: s.from.ch, seg: s.from.seg ?? 0)
        return !(m?.label != nil && m?.card == ck)
    }

    /// 节名:卡名;没有卡的,用开节那段的段名。short:页脚用的短名。
    func sectionName(_ s: Section, short: Bool = false) -> String? {
        if let k = sectionCardKey(s.key), let c = card(k) ?? cards[k] { return (short ? c.short : nil) ?? c.name }
        return mark(ch: s.from.ch, seg: s.from.seg ?? 0)?.label
    }

    /// 页脚接在章名后面的那一截:这一段在哪一节(另起节头的节,再接节内最近的分节小标,只取「 · 」前半)。
    /// 不在节里的,取本章这一段及以前最近的一个段名(节里的段名不算)。都没有返回 nil。
    func caption(ch: Int, seg: Int) -> String? {
        if let s = sections(at: ch, seg: seg).last, let name = sectionName(s, short: true) {
            guard sectionHeaded(s), s.from.ch == ch else { return name }
            let from = s.from.seg ?? 0
            let sub = marks(ch: ch).filter { $0.key >= from && $0.key <= seg && $0.value.label != nil }.max { $0.key < $1.key }?.value.label
            return name + (sub.map { " · " + ($0.components(separatedBy: " · ").first ?? $0) } ?? "")
        }
        let m = marks(ch: ch)
        for i in stride(from: seg, through: 0, by: -1) {
            if let l = m[i]?.label, sections(at: ch, seg: i).isEmpty { return l }
        }
        return nil
    }

    private static func pairSections(_ marks: [String: [String: Mark]]) -> [Section] {
        // 按阅读次序走一遍:同一段里先开后关(一段自成一节)
        var events: [(ch: Int, seg: Int, close: Bool, key: String)] = []
        for (ck, segs) in marks { guard let ch = Int(ck) else { continue }
            for (sk, m) in segs { guard let seg = Int(sk) else { continue }
                events += m.open.map { (ch, seg, false, $0) } + m.close.map { (ch, seg, true, $0) }
            }
        }
        events.sort { ($0.ch, $0.seg, $0.close ? 1 : 0) < ($1.ch, $1.seg, $1.close ? 1 : 0) }
        var open: [(key: String, at: Loc)] = []
        var out: [Section] = []
        for e in events {
            if !e.close { open.append((e.key, Loc(ch: e.ch, seg: e.seg))); continue }
            guard let i = open.lastIndex(where: { $0.key == e.key }) else { continue }
            out.append(Section(key: e.key, from: open[i].at, to: Loc(ch: e.ch, seg: e.seg)))
            open.remove(at: i)
        }
        // 外层(起得早、止得晚)在前
        return out.sorted { a, b in
            let fa = (a.from.ch, a.from.seg ?? 0), fb = (b.from.ch, b.from.seg ?? 0)
            if fa != fb { return fa < fb }
            return (a.to.ch, a.to.seg ?? 0) > (b.to.ch, b.to.seg ?? 0)
        }
    }
}

/// 清单里一本书的读法包(可选;老清单没有)。一个键写坏了也不连累这本书进书目:解不开就当没有。
struct StudyInfo: Codable, Hashable {
    var file: String
    var bytes: Int?
    init(file: String, bytes: Int? = nil) { self.file = file; self.bytes = bytes }
    init(from d: Decoder) throws {
        let c = try? d.container(keyedBy: K.self)
        file = (try? c?.decode(String.self, forKey: .file)) ?? ""
        bytes = try? c?.decode(Int.self, forKey: .bytes)
    }
    private enum K: String, CodingKey { case file, bytes }
}

/// 读法包:先找下载过的(Library 的 packs 目录,<id>.study.json),没有或格式太新再退回随 App 带的。
/// 清单上有 `study` 而本机没有、或文件名变了,加书 / 打开书时按需下载;下不到不碍读书,下次再试。
@MainActor
enum StudyStore {
    private static var cache: [String: StudyPack?] = [:]
    private static var loading: Set<String> = []
    /// 本次运行里下失败过的文件(不在每次打开时都去连)。
    private static var failed: Set<String> = []

    private static let dir: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("packs", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    private static func local(_ id: String) -> URL { dir.appendingPathComponent("\(id).study.json") }
    /// 本机那份是清单上的哪个文件(文件名带内容哈希;换了就重下)。
    private static func localName(_ id: String) -> String? { UserDefaults.standard.string(forKey: "desk.study.\(id)") }

    static func pack(_ book: String) -> StudyPack? {
        if let c = cache[book] { return c }
        #if DEBUG
        // 调试入口:DESK_STUDY=<路径> 读这份读法包(只顶替 book 与它相同的那本书),试读法包而不进仓库
        if let f = ProcessInfo.processInfo.environment["DESK_STUDY"], let p = decode(try? Data(contentsOf: URL(fileURLWithPath: f)), book) {
            cache[book] = p
            return p
        }
        #endif
        let p = decode(try? Data(contentsOf: local(book)), book) ?? bundled(book)
        cache[book] = p
        return p
    }

    private static func bundled(_ book: String) -> StudyPack? {
        guard let u = Bundle.main.url(forResource: "\(book).study", withExtension: "json") else { return nil }
        return decode(try? Data(contentsOf: u), book)
    }

    /// 解得开、是这本书、格式不比本 App 新,才用。
    private static func decode(_ d: Data?, _ book: String) -> StudyPack? {
        guard let d, let p = try? JSONDecoder().decode(StudyPack.self, from: d), p.book == book, p.isSupported else { return nil }
        return p
    }

    /// 清单上的读法包本机没有(或文件名变了)就下载。新包下好立即替换缓存,下一次排版、开目录就用上。
    static func ensure(_ b: BookInfo) async {
        guard !b.isDeskbook, let info = b.study, !info.file.isEmpty, !loading.contains(b.id), !failed.contains(info.file) else { return }
        if localName(b.id) == info.file, FileManager.default.fileExists(atPath: local(b.id).path) { return }
        loading.insert(b.id)
        defer { loading.remove(b.id) }
        guard let (data, resp) = try? await Library.session.data(from: Library.base.appendingPathComponent(info.file)),
              (resp as? HTTPURLResponse)?.statusCode == 200, let p = decode(data, b.id) else { failed.insert(info.file); return }   // 坏包不落盘
        do { try data.write(to: local(b.id), options: .atomic) } catch { return }
        UserDefaults.standard.set(info.file, forKey: "desk.study.\(b.id)")
        cache[b.id] = p
    }
}

/// 阅读页上点开的一张说明卡。排版里 `.deskCard` 的值是「卡键」或「卡键|爻题」。
struct StudyCardRef: Identifiable, Hashable {
    var book: String
    var key: String
    var lineTitle: String?     // 点的是哪条爻题(「九二」)
    var id: String { book + ":" + key + ":" + (lineTitle ?? "") }

    init(book: String, raw: String) {
        self.book = book
        let parts = raw.split(separator: "|", maxSplits: 1).map(String.init)
        key = parts.first ?? raw
        lineTitle = parts.count > 1 ? parts[1] : nil
    }
}

/// 周易的爻题(分层版式已改读读法包的 marks,这里只剩说明卡用的爻题拆解)。
enum YiPart {
    /// 爻题拆开说:「九二」→ 九是阳爻,二是自下而上第二爻。
    static func explain(lineTitle t: String) -> String? {
        let cs = Array(t)
        guard cs.count == 2 else { return nil }
        let posNames: [Character: String] = ["初": "最下面一爻", "二": "自下而上第二爻", "三": "自下而上第三爻", "四": "自下而上第四爻", "五": "自下而上第五爻", "上": "最上面一爻"]
        let yy: [Character: String] = ["九": "阳爻", "六": "阴爻"]
        // 初九 / 上六:位在前;九二 / 六五:阴阳在前
        if let p = posNames[cs[0]], let y = yy[cs[1]] { return "「\(cs[0])」是\(p)，「\(cs[1])」是\(y)。" }
        if let y = yy[cs[0]], let p = posNames[cs[1]] { return "「\(cs[0])」是\(y)，「\(cs[1])」是\(p)。" }
        return nil
    }
}
