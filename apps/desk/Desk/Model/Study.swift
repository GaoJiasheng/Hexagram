import Foundation
import Observation

/// 读法包 v1(格式 docs/desk-reading-spec.md §1;道理 docs/desk-reading-design.md):一本书自己的「形」。
/// 由 scripts/desk/build-study.mjs 生成;内置六本随 App 带(Desk/Study/<id>.study.json),其余按清单 `study` 下载。
/// 每个字段都可缺省、某一块写坏了只丢那一块——老文件(周易第一期没有 v)、只写了一部分的书都要解得出来。
/// 周易第一期的 wenyan(文言分节)、gua(各卦提要)两个字段保留。
struct StudyPack: Decodable {
    /// 落点:章号(内容包 chapters[].no,1 起)、段下标(segs 下标,0 起;nil = 整章)、该段原文的精确子串(nil = 整段)。
    /// book:跨书落点(规格 §5.1 K)——书桌的书 id;nil = 本书。解包时与本书同 id 的已归一成 nil(见 StudyPack.init)。
    struct Loc: Codable, Hashable {
        var ch: Int
        var seg: Int?
        var k: String?
        var book: String? = nil
        /// 这个落点盖不盖得住本书的某一段(只到章的落点盖住整章;别的书的落点一律不盖)。
        func covers(ch c: Int, seg s: Int) -> Bool { book == nil && ch == c && (seg == nil || seg == s) }
        /// 指到别的书(相对正读的这本 own)。
        func isForeign(to own: String) -> Bool { book != nil && book != own }
        /// 去掉 book(落到那本书自己的坐标里用)。
        var local: Loc { Loc(ch: ch, seg: seg, k: k) }
        /// 与本书同 id 的 book 归一成 nil。
        func normalized(_ own: String) -> Loc { book == own ? local : self }
    }

    enum LayerStyle: String { case flush, flushBold = "flush-bold", indent, rule, quiet }

    /// 章号范围(含两端)。
    struct ChapterRange: Decodable, Hashable {
        var from: Int
        var to: Int
        func contains(_ ch: Int) -> Bool { from <= ch && ch <= to }
    }

    struct Layer: Decodable, Hashable {
        var name: String
        var note: String      // 说明卡底下那一段交代(缺省为空)
        var toc: String?      // 目录里这一层的一句交代
        var style: String?    // 原样存;认不出的样式不至于让整层解不开
        var card: String?     // 这一层的说明卡
        var chapters: ChapterRange?   // 整章的层(庄子内 / 外 / 杂篇):覆盖这些章
        /// 节头(线头)写什么:"kicker" = 用节卡的 kicker 代替层名(颜氏家训「例 · 正 · 魏夫人教子」);nil = 层名
        var head: String?
        var styleKind: LayerStyle? { style.flatMap(LayerStyle.init(rawValue:)) }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            name = (try? c.decode(String.self, forKey: .name)) ?? ""
            note = (try? c.decode(String.self, forKey: .note)) ?? ""
            toc = try? c.decode(String.self, forKey: .toc)
            style = try? c.decode(String.self, forKey: .style)
            card = try? c.decode(String.self, forKey: .card)
            chapters = try? c.decode(ChapterRange.self, forKey: .chapters)
            head = try? c.decode(String.self, forKey: .head)
        }
        private enum K: String, CodingKey { case name, note, toc, style, card, chapters, head }
    }

    /// 一段的标记:属哪一层、段名与说明卡、说话人、段旨、汇读键、从这段起 / 到这段止的节。
    struct Mark: Decodable, Hashable {
        var layer: String?
        var label: String?
        var card: String?
        var speaker: String?
        var gist: String?
        var set: String?
        var says: [Say]       // 这一段里谁开口(论语)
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
            says = (try? c.decode([Lenient<Say>].self, forKey: .says))?.compactMap(\.value) ?? []
            open = Self.strings(c, .open)
            close = Self.strings(c, .close)
        }
        private static func strings(_ c: KeyedDecodingContainer<K>, _ k: K) -> [String] {
            if let s = try? c.decode(String.self, forKey: k) { return [s] }
            return (try? c.decode([String].self, forKey: k)) ?? []
        }
        private enum K: String, CodingKey { case layer, label, card, speaker, gist, set, says, open, close }
    }
    /// 一处开口:k 是引出说话的那几个字(原文子串),n 是它在段里第几次出现(1 起;nil = 第一次)。
    /// to:收口(神峰「书云：“……”」,观数第 5 批后半):这一声到哪几个字为止(含),在开口之后第一次出现处;没有 = 到下一个整段的开口或段末。
    struct Say: Decodable, Hashable { var k: String; var who: String; var n: Int? = nil; var to: String? = nil }

    /// 数组里某一条解不开只丢那一条。
    struct Lenient<T: Decodable>: Decodable {
        var value: T?
        init(from d: Decoder) throws { value = try? T(from: d) }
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
    /// 由这一处来的成语。from 是原文里的出处句;later = 后人概括(原文里没有这几个字)。
    struct Chengyu: Decodable, Hashable {
        var text: String
        var from: String
        var note: String?
        var later: Bool
        var at: Loc?
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            text = try c.decode(String.self, forKey: .text)
            from = (try? c.decode(String.self, forKey: .from)) ?? ""
            note = try? c.decode(String.self, forKey: .note)
            later = (try? c.decode(Bool.self, forKey: .later)) ?? false
            at = try? c.decode(Loc.self, forKey: .at)
        }
        private enum K: String, CodingKey { case text, from, note, later, at }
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
        var chengyu: [Chengyu]?   // 由它来的成语
        /// 证据卡(键以 ev: 起)的引文:每条是站内书级导读的原话(闸核子串),排成引文块、注「站内导读」(规格 §5.1b)。
        var cites: [Cite]?
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            same = try? c.decode(String.self, forKey: .same)
            name = try? c.decode(String.self, forKey: .name)
            short = try? c.decode(String.self, forKey: .short)
            layer = try? c.decode(String.self, forKey: .layer)
            kicker = try? c.decode(String.self, forKey: .kicker)
            brief = try? c.decode(String.self, forKey: .brief)
            intro = try? c.decode(String.self, forKey: .intro)
            body = try? c.decode([String].self, forKey: .body)
            eg = try? c.decode(Eg.self, forKey: .eg)
            see = try? c.decode([String].self, forKey: .see)
            set = try? c.decode(String.self, forKey: .set)
            chengyu = (try? c.decode([Lenient<Chengyu>].self, forKey: .chengyu))?.compactMap(\.value)
            cites = (try? c.decode([Lenient<Cite>].self, forKey: .cites))?.compactMap(\.value).filter { !$0.quote.isEmpty }
        }
        private enum K: String, CodingKey { case same, name, short, layer, kicker, brief, intro, body, eg, see, set, chengyu, cites }
    }
    struct Cite: Decodable, Hashable { var quote: String }

    // —— C 结构目录 ——
    struct Outline: Decodable, Hashable {
        var kind: String              // tree · grid · matrix · list · chain
        var title: String?
        var note: String?             // 这张目录的一句交代(孙子:「通行的一种分法,不是原书所分」)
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
        var at: Loc?          // 指到一处(list;chain 的一环:经文里说它的那一处)
        var gloss: Loc?       // chain 的一环:后文解它的那一段(可跨书)
        var card: String?
        var layer: String?    // 这一块属哪一层(庄子内篇 → nei)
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

    // —— C′ 第二目录(论语孔门四科、庄子寓言目录)——
    struct Index: Decodable, Hashable {
        var key: String
        var title: String
        var note: String?
        var at: Loc?          // 这张目录本身出自哪里(四科出先进篇)
        var card: String?
        var items: [IndexItem]
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            key = try c.decode(String.self, forKey: .key)
            title = (try? c.decode(String.self, forKey: .title)) ?? key
            note = try? c.decode(String.self, forKey: .note)
            at = try? c.decode(Loc.self, forKey: .at)
            card = try? c.decode(String.self, forKey: .card)
            items = (try? c.decode([Lenient<IndexItem>].self, forKey: .items))?.compactMap(\.value) ?? []
        }
        private enum K: String, CodingKey { case key, title, note, at, card, items }
    }
    struct IndexItem: Decodable, Hashable {
        var title: String
        var note: String?
        var at: Loc?
        var card: String?
        var sets: [String]?   // 这一条下挂的汇读(四科「德行」→ 四个人)
        var tags: [String]?   // 标签(寓言的母题),也是汇读键
    }

    // —— D 互指 ——
    struct Xref: Decodable, Hashable {
        var from: Loc
        var to: Loc           // 可带 book:跨书互指(K)
        var kind: String      // quote 引用 · echo 重出 · gloss 解说 · sequel 接着讲
        var note: String?
    }
    /// 被别的书引的这一处(构建时机算,读法包可选键 `backrefs`):at 本书落点,from 引它的那一处(带 book)。
    /// kind 缺省当 quote(反向念「被引于」)。
    struct Backref: Decodable, Hashable {
        var at: Loc
        var from: Loc
        var kind: String?
        var note: String?
    }

    // —— M 辨伪(规格 §5.1 M、§5.1b;只有 kind == "forgery" 的包才有)——
    /// 一处破绽:落点、类型、一句说明、依据(basis.at 对方原文 / basis.quote 站内导读原话)、挂到哪一种手法(cards["trick:<键>"])。
    struct Flaw: Decodable, Hashable {
        var at: Loc
        var kind: String
        var note: String?
        var trick: String?
        var basis: Basis?
        struct Basis: Decodable, Hashable { var at: Loc?; var quote: String? }
        /// 类型的中文名(五种;认不出的写「破绽」)。
        var kindName: String { Self.names[kind] ?? "破绽" }
        static let names = ["misquote": "引文对不上", "unsourced": "出处待考", "staged": "做旧的痕迹", "selfclash": "自相矛盾", "history": "偷换史事"]
        /// 手法卡的键:数据里写 trick 的短键(staged),卡在 cards["trick:staged"];已写全的照用。
        var trickCard: String? { trick.map { $0.hasPrefix("trick:") ? $0 : "trick:" + $0 } }
    }
    /// 拆这一卷:它说了什么 · 它依附什么 · 偷换在哪 · 怎么识破(可省)。
    struct Dissect: Decodable, Hashable {
        var says: String
        var leans: [Lean]
        var swap: String
        var spot: String?
        struct Lean: Decodable, Hashable { var note: String; var at: Loc? }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            says = (try? c.decode(String.self, forKey: .says)) ?? ""
            leans = (try? c.decode([Lenient<Lean>].self, forKey: .leans))?.compactMap(\.value) ?? []
            swap = (try? c.decode(String.self, forKey: .swap)) ?? ""
            spot = try? c.decode(String.self, forKey: .spot)
        }
        private enum K: String, CodingKey { case says, leans, swap, spot }
        /// 章题下那一行用的头一句:到第一个「。」或「；」为止(含),没有就整句。
        var firstSentence: String {
            let stops: Set<Character> = ["。", "；", "！", "？"]
            guard let i = says.firstIndex(where: { stops.contains($0) }) else { return says }
            // 断在分号上的:话没说完,不留一个悬着的「;」,换成省略号
            return says[i] == "；" ? String(says[..<i]) + "…" : String(says[...i])
        }
    }

    // —— E 汇读 ——
    struct SetItem: Decodable, Hashable { var at: Loc; var note: String?; var story: String? }   // story:这一处在哪则故事里(节键)
    struct StudySet: Decodable, Hashable {
        var kind: String      // person · concept · line …
        var name: String
        var card: String?
        var note: String?
        var aliases: [String]?   // 人名的别称(子贡 / 赐),闸核「名字在段里」时一并认
        var items: [SetItem]
    }

    // —— F 说话人 ——
    /// kind == "book":说话人是一部书(引《诗》《书》,规格 §5.1「小扩展」F):另一种淡色、不进「只看一个人」,点了走同一处的跨书互指。
    /// kind == "role":设辞 / 泛称(「执无鬼者」「或曰」「问者」,规格 §8.1b):开口标记照旧着色,但同 book 一样
    /// 不进「这是谁说的」「这是对谁说的」的题与干扰项、不出「只看一个人」。
    struct Speaker: Decodable, Hashable {
        var name: String; var short: String?; var set: String?; var card: String?
        var kind: String? = nil
        var book: String? = nil
        /// 整段淡染的一种声音(神峰通考:old 旧说、later 后人补入;规格 §6.13)。只给不是「人」的说话人。
        var tone: String? = nil
        var isBook: Bool { kind == "book" }
        var isRole: Bool { kind == "role" }
        /// 是一个具体的人(不是引书、不是设辞):只有这样的才进自测与「只看一个人」。
        var isPerson: Bool { !isBook && !isRole }
    }

    // —— G 背与测 ——
    struct Recite: Decodable, Hashable {
        var title: String
        var note: String?
        var set: String?
        var items: [Loc]?
        /// 与 items 一一对应的附注(「扶摇直上 · 鲲鹏图南」);没写的是 nil。
        var itemNotes: [String?]
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            title = try c.decode(String.self, forKey: .title)
            note = try? c.decode(String.self, forKey: .note)
            set = try? c.decode(String.self, forKey: .set)
            items = try? c.decode([Loc].self, forKey: .items)
            itemNotes = (try? c.decode([Noted].self, forKey: .items))?.map(\.note) ?? []
        }
        func note(at i: Int) -> String? { itemNotes.indices.contains(i) ? itemNotes[i] : nil }
        private struct Noted: Decodable { var note: String? }
        private enum K: String, CodingKey { case title, note, set, items }
    }
    struct Quiz: Decodable, Hashable { var kind: String; var title: String?; var set: String?; var recite: String?; var items: [QuizRef]? }
    /// 题源的一条(现在只有「这是对谁说的」whom 用):落点 + 问者(说话人 id)。
    struct QuizRef: Decodable, Hashable {
        var ch: Int
        var seg: Int?
        var k: String?
        var who: String?
        var loc: Loc { Loc(ch: ch, seg: seg, k: k) }
    }

    // —— H 筛读 ——
    /// 按规则筛段的读法:story 只读故事起止之内 · monologue 只读一人独白 · dialogue 只读问答。
    enum PathRule: String { case story, monologue, dialogue }
    struct ReadPath: Decodable, Hashable {
        var key: String
        var title: String
        var note: String?
        var rule: String?     // 原样存;认不出的规则不至于让整条解不开
        var ruleKind: PathRule? { rule.flatMap(PathRule.init(rawValue:)) }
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
        var lists: [StepList]?    // 这一步里的几组列举(五事、七计……)
        /// 从 from 那一段中间起的步:这一步开头的几个字(该段原文子串,取第一次出现处);nil = 从段首起。见 StepStarts。
        var k: String?
    }
    struct StepList: Decodable, Hashable { var title: String; var items: [StepItem] }
    struct StepItem: Decodable, Hashable { var k: String; var at: Loc }

    // —— L 叠章(诗经;机算,规格 §5.1 L、§5.1b)——
    /// 一首诗:title 诗题段、from–to 整首诗的段范围、repeat 是否重章、swaps 机算的换字(可省)、per 一章占几段(缺省 1)。
    struct Stanza: Decodable, Hashable {
        var title: Int
        var from: Int
        var to: Int
        var `repeat`: Bool
        var swaps: [String]?
        var per: Int?
        init(title: Int, from: Int, to: Int, repeat r: Bool, swaps: [String]? = nil, per: Int? = nil) {
            self.title = title; self.from = from; self.to = to; self.repeat = r; self.swaps = swaps; self.per = per
        }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            title = try c.decode(Int.self, forKey: .title)
            from = try c.decode(Int.self, forKey: .from)
            to = try c.decode(Int.self, forKey: .to)
            `repeat` = (try? c.decode(Bool.self, forKey: .repeat)) ?? false
            swaps = try? c.decode([String].self, forKey: .swaps)
            per = try? c.decode(Int.self, forKey: .per)
        }
        private enum K: String, CodingKey { case title, from, to, `repeat`, swaps, per }
        /// 一章占几段:写坏的(不整除、小于 1)当一段一章。
        var segsPerStanza: Int {
            let n = to - from + 1
            guard let p = per, p >= 1, n > 0, n % p == 0 else { return 1 }
            return p
        }
        /// 各章的段范围。
        var stanzaRanges: [ClosedRange<Int>] {
            guard to >= from else { return [] }
            let g = segsPerStanza
            return stride(from: from, through: to, by: g).map { $0...min($0 + g - 1, to) }
        }
        /// 这一段在不在这首诗里(含诗题)。
        func contains(seg: Int) -> Bool { title <= seg && seg <= max(to, title) }
    }

    // —— 周易第一期 ——
    struct Group: Codable, Hashable { var at: Int; var title: String }
    struct Wenyan: Codable, Hashable { var note: String; var groups: [Group] }
    struct GuaInfo: Codable, Hashable { var summary: String }

    /// 本 App 认得的最高格式版本;下载来的包高于它就不用(退回随 App 带的那份)。
    static let supportedVersion = 1

    var book: String
    var v: Int?               // 第一期的周易文件没有,当 1
    /// 「forgery」= 托名伪书(规格 §5.1 M):阅读页常驻「⚠ 托名 · 疑现代伪作」、破绽、拆这一卷,不出背诵 / 自测 / 读法。
    var kind: String?
    var isForgery: Bool { kind == "forgery" }
    var layers: [String: Layer]
    var marks: [String: [String: Mark]]     // 章号 → 段下标 → 标记(键是字符串,照 JSON 原样)
    var cards: [String: Card]
    /// 结构图:数据里可以是一个对象,也可以是数组(第一张是主图,规格 §5.1b)。认不出 kind 的不丢,由调用处跳过。
    var outlines: [Outline]
    /// 主图(第一张)。
    var outline: Outline? { outlines.first }
    var indexes: [Index]      // 第二目录
    var xrefs: [Xref]
    var backrefs: [Backref]   // 被别的书引的各处(机算;老包没有)
    var sets: [String: StudySet]
    var speakers: [String: Speaker]
    var recite: [Recite]
    var quiz: [Quiz]
    var paths: [ReadPath]
    var parallel: [Int]       // 适合分行读的章(道德经)
    var skeleton: [String: Skeleton]
    var wenyan: [String: Wenyan]?
    var gua: [String: GuaInfo]?
    var flaws: [Flaw]
    var dissect: [String: Dissect]
    /// 叠章(诗经):章号 → 各首诗。老包没有这个键,是空表。
    var stanzas: [String: [Stanza]]
    /// 这本书挂哪一组的组包(规格 §6.4:命理九本是 "mingli");没有概念层的书 nil。
    var base: String?
    /// 每章的前置条(机算,规格 §6.2):章号 → 概念 id(已按前置深度由浅到深排)。
    var needs: [String: [String]]
    /// 正文里的四柱(机算,规格 §6.4):kind「case」命例(正文里四柱后一枚「盘」字小章,点了出命例盘,见 PillarChart.swift)·
    /// 「generic」泛举的干支(不出盘)。at:四柱在该段原文里的 utf16 下标;dayun:紧跟着的大运(原书所列);
    /// dayunSeg:大运另起一段时是哪一段。缺 ch / seg / pillars 的条目丢掉。
    var pillars: [PillarSpot]
    /// 格律(机算,规格 §8.1b W1;诗词曲几本才有):章 → 段 → 各句的平仄串、韵部、色号。没有的书 nil。
    var prosody: StudyProsody?
    struct PillarSpot: Decodable, Hashable {
        var ch: Int
        var seg: Int
        var at: Int?
        var raw: String?
        var pillars: [String]
        var kind: String?
        var dayun: [String]?
        var dayunSeg: Int?
    }
    /// 命例走读(机算,观数;规格 §6.9):站内 cases/<书>.json 换成书桌落点——一例一条,落在命例四柱那一段(ch, seg);
    /// 每步亮几个字(focus)+ 任氏一句原话(quote,在 seg 那一段)+ 一句人话(say);record 步是原书所记其人生平,照录不评。
    var walk: [Walk] = []
    struct Walk: Decodable, Hashable {
        var ch: Int
        var seg: Int
        var id: String
        var title: String
        var concept: String?
        var why: String?
        var steps: [Step]
        struct Step: Decodable, Hashable {
            var focus: [String]?
            var quote: String
            var seg: Int
            var say: String?
            var record: Bool?
        }
    }
    /// 命例一步步拆(观数;规格 §6.15;真源 scripts/authored/desk-guide):走读的下一代——同一段几处命例靠 raw 分,每例带「先想一下」。
    /// 老包没有这个键时,由 walk 顶上(没有问句)。
    var guide: [Guide] = []
    struct Guide: Decodable, Hashable, Identifiable {
        var id: String
        var ch: Int
        var seg: Int
        var raw: String?
        var title: String
        var concept: String?
        var why: String?
        var ask: [Ask]
        var steps: [Walk.Step]
        /// 先想一下:答案揭在第 at 步(0 起),问在那一步之前。pick = 在盘上点一个字;opts = 两三个说法里选一个。
        struct Ask: Decodable, Hashable {
            var at: Int
            var q: String
            var pick: [String]?
            var opts: [String]?
            var ans: Int?
            /// 认得的问法(App 不认识的形状不问,直接往下走)。
            var valid: Bool { (pick?.isEmpty == false) || (opts.map { o in ans.map { o.indices.contains($0) } ?? false } ?? false) }
        }
        init(id: String, ch: Int, seg: Int, raw: String?, title: String, concept: String?, why: String?, ask: [Ask], steps: [Walk.Step]) {
            self.id = id; self.ch = ch; self.seg = seg; self.raw = raw; self.title = title; self.concept = concept; self.why = why; self.ask = ask; self.steps = steps
        }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            id = try c.decode(String.self, forKey: .id); ch = try c.decode(Int.self, forKey: .ch); seg = try c.decode(Int.self, forKey: .seg)
            raw = try? c.decode(String.self, forKey: .raw); title = try c.decode(String.self, forKey: .title)
            concept = try? c.decode(String.self, forKey: .concept); why = try? c.decode(String.self, forKey: .why)
            steps = (try c.decode([Lenient<Walk.Step>].self, forKey: .steps)).compactMap(\.value)
            let n = steps.count
            ask = ((try? c.decode([Lenient<Ask>].self, forKey: .ask)) ?? []).compactMap(\.value).filter { $0.valid && $0.at >= 0 && $0.at < n }
            if steps.isEmpty { throw DecodingError.dataCorruptedError(forKey: .steps, in: c, debugDescription: "没有步骤") }
        }
        private enum K: String, CodingKey { case id, ch, seg, raw, title, concept, why, ask, steps }
    }
    /// 本章图 / 段尾图(机算,观数第 3 批;规格 §6.10):seg 为 nil 的排在章首「本章图」条上,有 seg 的在那一段段尾一枚「图」。
    /// kit 是底座件名(MingliKit 的十件之一),s 是件的初始状态,lit 是高亮的几项;why 一句说是什么,k 是依据(章题或原文子串)。
    var figs: [Fig] = []
    /// 原文旁的图(规格 §6.14;真源 scripts/authored/desk-tu)。不认识的画法略过。
    var tu: [Tu] = []
    struct Fig: Decodable, Hashable {
        var ch: Int
        var seg: Int?
        var kit: String
        var s: FigState
        var lit: [String]
        var why: String
        var k: String
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            ch = try c.decode(Int.self, forKey: .ch)
            seg = try? c.decode(Int.self, forKey: .seg)
            kit = try c.decode(String.self, forKey: .kit)
            s = (try? c.decode(FigState.self, forKey: .s)) ?? FigState()
            lit = (try? c.decode([String].self, forKey: .lit)) ?? []
            why = (try? c.decode(String.self, forKey: .why)) ?? ""
            k = (try? c.decode(String.self, forKey: .k)) ?? ""
        }
        init(ch: Int, seg: Int? = nil, kit: String, s: FigState = FigState(), lit: [String] = [], why: String = "", k: String = "") {
            self.ch = ch; self.seg = seg; self.kit = kit; self.s = s; self.lit = lit; self.why = why; self.k = k
        }
        private enum K: String, CodingKey { case ch, seg, kit, s, lit, why, k }
    }
    /// 件的初始状态(各件只认自己那几个键,别的忽略)。
    struct FigState: Decodable, Hashable {
        var pick: String? = nil
        var day: String? = nil
        var show: [String]? = nil
        var among: [String]? = nil
        var gan: String? = nil
        var rule: Int? = nil
        var compare: Bool? = nil
        var month: String? = nil
        var filter: String? = nil
        var year: String? = nil
        var siling: Bool? = nil
        var hour: Bool? = nil
        // 第 5 批:装卦分步(本卦 / 变卦 / 停在哪一步)· 起卦演算(读法包 meihua 第几例)
        var gua: String? = nil
        var bian: String? = nil
        var step: String? = nil
        var ex: Int? = nil
        // 第 5 批后半:病药(part 只看四病 bing / 四药 yao)· 起例演示(li 读法包 qili 的哪一种;ex 同上,第几例)
        var part: String? = nil
        var li: String? = nil
    }
    /// 进阶书各自的形(机算 / 少量策展,观数第 4 批;规格 §6.11):五行大义配属总图(peishu)、李虚中卷上甲子目录(jiazi)、
    /// 渊海藏遁歌卡(gejue)。各书至多一份;不认识的 kind 当没有。
    var xing: Xing?
    struct Xing: Decodable, Hashable {
        var kind: String
        var title: String?
        var note: String?
        // peishu
        var cols: [String]?
        var rows: [Row]?
        var cells: [String: Cell]?
        // jiazi
        var ch: Int?
        var items: [String: Item]?
        // gejue
        var at: Loc?
        var lines: [Line]?
        struct Row: Decodable, Hashable { var key: String; var title: String; var ch: Int }
        struct Cell: Decodable, Hashable { var v: String; var at: Loc; var alt: Alt? }
        struct Alt: Decodable, Hashable { var v: String; var at: Loc; var who: String }
        struct Item: Decodable, Hashable { var seg: Int; var k: String }
        struct Line: Decodable, Hashable { var zhi: String; var gans: [String]; var k: String }
        func cell(_ row: String, _ wx: String) -> Cell? { cells?["\(row)|\(wx)"] }
        static let kinds: Set<String> = ["peishu", "jiazi", "gejue"]
    }
    /// 增删卜易的卦例(机算,观数第 5 批;规格 §6.12):每张装卦表一条——表在 (ch, seg),rows 照录原文(下标 0 = 初爻),
    /// head 是表前的例句(卦名 k、例句 q),date 是例句里的月建 / 日辰,say 是表后紧接的书里的话(段号)。
    /// 几本书对着看(碰到这本书的几组)· 周易各卦六爻走一遍(CrossStore.swift)。
    var cmp: [Cmp] = []
    var yao: [YaoWalk] = []
    var guali: [Guali] = []
    struct Guali: Decodable, Hashable {
        var ch: Int
        var seg: Int
        var ben: String
        var bian: String?
        var moving: [Int]
        var rows: [Row]
        var head: Head?
        var date: GDate?
        var say: [Int]
        struct Row: Decodable, Hashable { var l: String; var r: String?; var s: String? }
        struct Head: Decodable, Hashable { var seg: Int; var k: String?; var q: String }
        struct GDate: Decodable, Hashable { var month: String?; var day: String?; var year: String?; var seg: Int; var k: String; var from: String? }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            ch = try c.decode(Int.self, forKey: .ch); seg = try c.decode(Int.self, forKey: .seg)
            ben = try c.decode(String.self, forKey: .ben); bian = try? c.decode(String.self, forKey: .bian)
            moving = (try? c.decode([Int].self, forKey: .moving)) ?? []
            rows = try c.decode([Row].self, forKey: .rows)
            head = try? c.decode(Head.self, forKey: .head); date = try? c.decode(GDate.self, forKey: .date)
            say = (try? c.decode([Int].self, forKey: .say)) ?? []
        }
        private enum K: String, CodingKey { case ch, seg, ben, bian, moving, rows, head, date, say }
        /// 例句写的那一天的日干(「甲寅」→ 甲;只写了支的 nil)。
        var dayGan: String? { date?.day.flatMap { $0.count == 2 ? String($0.prefix(1)) : nil } }
    }
    /// 这一章里装卦表与例句卦名:段 → guali 下标(表那一段与例句那一段都认)。
    func gualiSegs(ch: Int) -> [Int: Int] {
        var out: [Int: Int] = [:]
        for (i, g) in guali.enumerated() where g.ch == ch { out[g.seg] = i }
        return out
    }
    func gualiHeads(ch: Int) -> [Int: [Int]] {
        var out: [Int: [Int]] = [:]
        for (i, g) in guali.enumerated() where g.ch == ch && g.head?.k != nil { out[g.head!.seg, default: []].append(i) }
        return out
    }
    /// 梅花易数书中占例的起卦数(机算 + 策展,观数第 5 批;规格 §6.12):一例一条,落在给了数的那一段。
    var meihua: [MeihuaCase] = []
    struct MeihuaCase: Decodable, Hashable {
        var id: String
        var ch: Int
        var seg: Int
        var title: String
        var up: [Part]
        var down: [Part]
        var add: Bool
        var extra: [Part]
        var nk: NK
        var yk: String?
        var ynote: String?
        var sums: [String]
        var say: [Int]
        struct Part: Decodable, Hashable { var t: String; var n: Int; var k: String }
        struct NK: Decodable, Hashable { var ben: String; var bian: String?; var hu: String? }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            id = try c.decode(String.self, forKey: .id); ch = try c.decode(Int.self, forKey: .ch); seg = try c.decode(Int.self, forKey: .seg)
            title = (try? c.decode(String.self, forKey: .title)) ?? ""
            up = try c.decode([Part].self, forKey: .up); down = try c.decode([Part].self, forKey: .down)
            add = (try? c.decode(Bool.self, forKey: .add)) ?? false
            extra = (try? c.decode([Part].self, forKey: .extra)) ?? []
            nk = try c.decode(NK.self, forKey: .nk)
            yk = try? c.decode(String.self, forKey: .yk); ynote = try? c.decode(String.self, forKey: .ynote)
            sums = (try? c.decode([String].self, forKey: .sums)) ?? []
            say = (try? c.decode([Int].self, forKey: .say)) ?? []
        }
        private enum K: String, CodingKey { case id, ch, seg, title, up, down, add, extra, nk, yk, ynote, sums, say }
    }
    /// 神峰通考的辟谬 → 立说对照与病药结构(机算 + 少量策展,观数第 5 批后半;规格 §6.13)。
    var bolun: Bolun?
    struct Bolun: Decodable, Hashable {
        var miu: [Miu]
        var li: [Li]
        var bingyao: Bingyao?
        struct Miu: Decodable, Hashable { var key: String; var title: String; var at: Loc; var bo: Loc; var li: Loc?; var to: String? }
        struct Li: Decodable, Hashable { var key: String; var title: String; var gist: String; var at: Loc; var parts: [Part]? }
        struct Part: Decodable, Hashable { var key: String; var name: String; var gist: String; var at: Loc }
        struct Bingyao: Decodable, Hashable {
            var def: Def
            var src: Loc
            var bing: [Part]
            var yao: [Part]
            var pairs: [Pair]
            struct Def: Decodable, Hashable { var bing: Loc; var yao: Loc }
            struct Pair: Decodable, Hashable { var bing: String; var yao: String; var at: Loc }
        }
    }
    /// 命理探原起例门演示与全书门目(字段名沿用节本时代的「八卷存缺」)(机算 + 策展,观数第 5 批后半;规格 §6.13)。演示的数一律是书里给的,规则由 QiliRules 现算。
    var qili: Qili?
    struct Qili: Decodable, Hashable {
        var demos: [Demo]
        var vols: [Vol]
        var skipped: [Skip]
        struct Rule: Decodable, Hashable { var seg: Int; var k: String; var who: String? }
        struct Xin: Decodable, Hashable { var ch: Int; var seg: Int; var k: String }
        struct Demo: Decodable, Hashable {
            var key: String; var title: String; var ch: Int
            var rules: [Rule]
            var xin: Xin?
            var exs: [Ex]
        }
        /// 一例:in 是书里给的数(各种起例各认各的键),out 是书里写出的结果。
        struct Ex: Decodable, Hashable {
            var seg: Int; var k: String; var title: String
            var rule: Int?
            var note: String?
            var dk: String?; var qk: String?; var yk: String?; var mk: String?
            /// 大运八步另起一段时(订正本列式在下一段)所在的段;nil 即同 seg
            var yseg: Int?
            var input: In
            var out: Out
            private enum CodingKeys: String, CodingKey { case seg, k, title, rule, note, dk, qk, yk, mk, yseg, input = "in", out }
        }
        struct Moment: Decodable, Hashable { var m: Int; var d: Int; var h: String }
        struct In: Decodable, Hashable {
            var now: String?; var age: Int?
            var year: String?; var birth: Moment?; var lichun: Moment?
            var yearGan: String?; var m: Int?
            var base: String?; var from: Int?; var to: Int?
            var dayGan: String?; var h: String?
            var male: Bool?; var month: String?; var days: Int?; var shi: Int?
            var mg: String?; var yz: String?; var lz: String?; var lnGan: String?
            var day: String?; var hour: String?; var forward: Bool?
        }
        /// 结果:一个干支、几个干支,或大运的 { qi, yun }。
        enum Out: Decodable, Hashable {
            case one(String), list([String]), dayun(qi: String, yun: [String])
            init(from d: Decoder) throws {
                let c = try d.singleValueContainer()
                if let s = try? c.decode(String.self) { self = .one(s); return }
                if let a = try? c.decode([String].self) { self = .list(a); return }
                struct D: Decodable { var qi: String; var yun: [String] }
                let x = try c.decode(D.self)
                self = .dayun(qi: x.qi, yun: x.yun)
            }
        }
        struct Vol: Decodable, Hashable { var juan: String; var name: String; var from: Int?; var to: Int?; var miss: [Miss] }
        struct Miss: Decodable, Hashable { var title: String; var why: String }
        struct Skip: Decodable, Hashable { var title: String; var ch: Int; var k: String; var why: String }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            demos = (try? c.decode([Lenient<Demo>].self, forKey: .demos))?.compactMap(\.value) ?? []
            vols = (try? c.decode([Vol].self, forKey: .vols)) ?? []
            skipped = (try? c.decode([Skip].self, forKey: .skipped)) ?? []
        }
        private enum K: String, CodingKey { case demos, vols, skipped }
        func demo(_ key: String) -> Demo? { demos.first { $0.key == key } }
    }

    /// 这一章挂了「演算」的段:段 → meihua 下标(同一段几例的,取头一例;演算页里可切换)。
    func meihuaSegs(ch: Int) -> [Int: Int] {
        var out: [Int: Int] = [:]
        for (i, m) in meihua.enumerated() where m.ch == ch && out[m.seg] == nil { out[m.seg] = i }
        return out
    }

    /// 章首「本章图」:(figs 下标, 图)。
    func headFigs(ch: Int) -> [(Int, Fig)] { figs.enumerated().filter { $0.element.ch == ch && $0.element.seg == nil }.map { ($0.offset, $0.element) } }
    /// 这一章挂了段尾图的段:段下标 → figs 下标(一段至多一枚)。
    func segFigs(ch: Int) -> [Int: Int] {
        var out: [Int: Int] = [:]
        for (i, f) in figs.enumerated() where f.ch == ch { if let s = f.seg, out[s] == nil { out[s] = i } }
        return out
    }
    /// 这一处四柱(全书下标)有没有走读。
    func walk(forPillar i: Int) -> Walk? {
        guard let p = pillars[safe: i] else { return nil }
        return walk.first { $0.ch == p.ch && $0.seg == p.seg }
    }
    /// 这一处四柱(全书下标)的一步步拆:先找 guide(同段几例按 raw 分),没有就拿老的 walk 顶上。
    func guide(forPillar i: Int) -> Guide? {
        guard let p = pillars[safe: i] else { return nil }
        if let g = guide.first(where: { $0.ch == p.ch && $0.seg == p.seg && ($0.raw == nil || $0.raw == p.raw) }) { return g }
        return walk(forPillar: i).map { Guide(id: $0.id, ch: $0.ch, seg: $0.seg, raw: p.raw, title: $0.title, concept: $0.concept, why: $0.why, ask: [], steps: $0.steps) }
    }
    /// 一条拆法落在哪一处四柱(全书下标)。
    func pillarIndex(of g: Guide) -> Int? {
        pillars.firstIndex { $0.kind == "case" && $0.ch == g.ch && $0.seg == g.seg && (g.raw == nil || $0.raw == g.raw) }
    }
    /// 这一章要用到的概念 id(没有的是空)。
    func needs(ch: Int) -> [String] { needs[String(ch)] ?? [] }

    /// 节的起止(由 marks 的 open / close 配出来;交叉、不成对的在构建期被闸挡掉,这里只按栈配)。
    struct Section: Hashable { var key: String; var from: Loc; var to: Loc }
    private(set) var sections: [Section] = []

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        book = try c.decode(String.self, forKey: .book)
        v = try? c.decode(Int.self, forKey: .v)
        kind = try? c.decode(String.self, forKey: .kind)
        // 一块解不开只丢这一块:读法包是新加字段最多的地方
        layers = (try? c.decode([String: Layer].self, forKey: .layers)) ?? [:]
        marks = (try? c.decode([String: [String: Mark]].self, forKey: .marks)) ?? [:]
        cards = (try? c.decode([String: Card].self, forKey: .cards)) ?? [:]
        if let a = try? c.decode([Lenient<Outline>].self, forKey: .outline) { outlines = a.compactMap(\.value) }
        else { outlines = (try? c.decode(Outline.self, forKey: .outline)).map { [$0] } ?? [] }
        indexes = (try? c.decode([Lenient<Index>].self, forKey: .indexes))?.compactMap(\.value) ?? []
        xrefs = (try? c.decode([Lenient<Xref>].self, forKey: .xrefs))?.compactMap(\.value) ?? []
        backrefs = (try? c.decode([Lenient<Backref>].self, forKey: .backrefs))?.compactMap(\.value) ?? []
        sets = (try? c.decode([String: StudySet].self, forKey: .sets)) ?? [:]
        speakers = (try? c.decode([String: Speaker].self, forKey: .speakers)) ?? [:]
        recite = (try? c.decode([Recite].self, forKey: .recite)) ?? []
        quiz = (try? c.decode([Quiz].self, forKey: .quiz)) ?? []
        paths = (try? c.decode([ReadPath].self, forKey: .paths)) ?? []
        parallel = (try? c.decode([Int].self, forKey: .parallel)) ?? []
        skeleton = (try? c.decode([String: Skeleton].self, forKey: .skeleton)) ?? [:]
        wenyan = try? c.decode([String: Wenyan].self, forKey: .wenyan)
        gua = try? c.decode([String: GuaInfo].self, forKey: .gua)
        flaws = (try? c.decode([Lenient<Flaw>].self, forKey: .flaws))?.compactMap(\.value) ?? []
        dissect = (try? c.decode([String: Lenient<Dissect>].self, forKey: .dissect))?.compactMapValues(\.value) ?? [:]
        stanzas = (try? c.decode([String: [Lenient<Stanza>]].self, forKey: .stanzas))?.mapValues { $0.compactMap(\.value) } ?? [:]
        base = (try? c.decode(String.self, forKey: .base)).flatMap { $0.isEmpty ? nil : $0 }
        needs = (try? c.decode([String: [Lenient<String>]].self, forKey: .needs))?.mapValues { $0.compactMap(\.value) } ?? [:]
        pillars = (try? c.decode([Lenient<PillarSpot>].self, forKey: .pillars))?.compactMap(\.value) ?? []
        walk = (try? c.decode([Lenient<Walk>].self, forKey: .walk))?.compactMap(\.value) ?? []
        guide = (try? c.decode([Lenient<Guide>].self, forKey: .guide))?.compactMap(\.value) ?? []
        figs = (try? c.decode([Lenient<Fig>].self, forKey: .figs))?.compactMap(\.value).filter { FigKit(rawValue: $0.kit) != nil } ?? []
        tu = ((try? c.decode([JSONValue].self, forKey: .tu)) ?? []).enumerated().compactMap { Tu($1, index: $0) }
        xing = (try? c.decode(Xing.self, forKey: .xing)).flatMap { Xing.kinds.contains($0.kind) ? $0 : nil }
        guali = (try? c.decode([Lenient<Guali>].self, forKey: .guali))?.compactMap(\.value).filter { LiuyaoRules.binary($0.ben) != nil && $0.rows.count == 6 } ?? []
        cmp = (try? c.decode([Lenient<Cmp>].self, forKey: .cmp))?.compactMap(\.value) ?? []
        yao = (try? c.decode([Lenient<YaoWalk>].self, forKey: .yao))?.compactMap(\.value) ?? []
        meihua = (try? c.decode([Lenient<MeihuaCase>].self, forKey: .meihua))?.compactMap(\.value) ?? []
        bolun = try? c.decode(Bolun.self, forKey: .bolun)
        qili = (try? c.decode(Qili.self, forKey: .qili)).flatMap { $0.demos.isEmpty ? nil : $0 }
        prosody = (try? c.decode(StudyProsody.self, forKey: .prosody)).flatMap { $0.chapters.isEmpty ? nil : $0 }
        sections = Self.pairSections(marks)
        // 跨书落点里写的就是本书的,当本书的落点(covers / 反向记号都按本书算)
        let own = book
        xrefs = xrefs.map { Xref(from: $0.from.local, to: $0.to.normalized(own), kind: $0.kind, note: $0.note) }    // from 不许带 book(闸也挡)
        backrefs = backrefs.compactMap { b in b.from.isForeign(to: own) ? Backref(at: b.at.local, from: b.from, kind: b.kind, note: b.note) : nil }
        for (k, st) in sets { var st = st; st.items = st.items.map { var i = $0; i.at = i.at.normalized(own); return i }; sets[k] = st }
        flaws = flaws.map { var f = $0; f.at = f.at.local; let b = f.basis?.at?.normalized(own); f.basis?.at = b; return f }     // 破绽落在本书
        for (k, d) in dissect { var d = d; d.leans = d.leans.map { var l = $0; l.at = l.at?.normalized(own); return l }; dissect[k] = d }
        for (i, o) in outlines.enumerated() {
            outlines[i].nodes = o.nodes?.map { $0.normalized(own) }
        }
        // 伪书不给背诵、自测、读法(闸也挡;这里再收一道,老包、手写的试验包不至于漏出来)
        if kind == "forgery" { recite = []; quiz = []; paths = [] }
    }
    private enum K: String, CodingKey { case book, v, kind, layers, marks, cards, outline, indexes, xrefs, backrefs, sets, speakers, recite, quiz, paths, parallel, skeleton, wenyan, gua, flaws, dissect, stanzas, base, needs, pillars, walk, guide, tu, figs, xing, prosody, guali, meihua, bolun, qili, cmp, yao }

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
    func dissect(ch: Int) -> Dissect? { dissect[String(ch)] }
    /// 落在这一段的破绽(flaws 的下标)。
    func flaws(ch: Int, seg: Int) -> [Int] { flaws.indices.filter { flaws[$0].at.covers(ch: ch, seg: seg) } }
    /// 这一段在骨架的第几步(0 起):起点不晚于它的最后一步;落在两步之间的空当里算前一步,在第一步之前的不算。
    func stepIndex(ch: Int, seg: Int) -> Int? {
        guard let steps = skeleton(ch: ch)?.steps else { return nil }
        return steps.lastIndex { $0.from <= seg }
    }
    /// 一组列举锚在哪一段(摊开的入口排在这一段前):条目落点里最靠前的那一段。
    static func anchorSeg(_ l: StepList) -> Int? { l.items.compactMap(\.at.seg).min() }
    /// 一章里有列举的段:段下标 → 锚在这一段的各组列举(按骨架里的先后)。
    func spreads(ch: Int) -> [Int: [StepList]] { spreadGroups(ch: ch).mapValues { $0.map(\.list) } }
    /// 一步的段旨:步自己有 gist 用它;没有的,列出它盖住的各段的段旨(marks[].gist)。
    func stepGists(ch: Int, _ s: Step) -> [String] {
        if let g = s.gist, !g.isEmpty { return [g] }
        return (s.from...max(s.from, s.to)).compactMap { mark(ch: ch, seg: $0)?.gist }.filter { !$0.isEmpty }
    }
    func index(_ key: String) -> Index? { indexes.first { $0.key == key } }
    /// 这一章的各首诗(叠章,诗经);没有的是空。
    func poems(ch: Int) -> [Stanza] { stanzas[String(ch)] ?? [] }
    /// 诗题在第 seg 段的那首诗。
    func poem(ch: Int, titleSeg seg: Int) -> Stanza? { poems(ch: ch).first { $0.title == seg } }
    /// 第 seg 段所在的那首诗(诗题段也算)。
    func poem(ch: Int, seg: Int) -> Stanza? { poems(ch: ch).first { $0.contains(seg: seg) } }
    /// 这一章适不适合分行读(道德经:排比、对句多的章)。
    func isParallel(ch: Int) -> Bool { parallel.contains(ch) }
    /// 覆盖这一章的整章层(庄子:内 / 外 / 杂篇)。
    func chapterLayer(ch: Int) -> (key: String, layer: Layer)? {
        layers.filter { $0.value.chapters?.contains(ch) == true }.min { $0.key < $1.key }.map { ($0.key, $0.value) }
    }
    /// 一章的章卡:第 0 段只有 card、没有 label 与 layer 时就是(整章层的卡构建时已补进第 0 段)。
    func chapterCardKey(ch: Int) -> String? {
        guard let m = mark(ch: ch, seg: 0), m.label == nil, m.layer == nil else { return nil }
        return m.card
    }
    /// 某一处成语出自哪张卡(反查:点原文里的出处句)。
    func chengyu(at ch: Int, seg: Int) -> [(card: String, item: Chengyu)] {
        cards.sorted { $0.key < $1.key }.flatMap { k, c in (c.chengyu ?? []).filter { $0.at?.covers(ch: ch, seg: seg) == true }.map { (k, $0) } }
    }
    /// 某一则故事(节键)出现在哪些汇读里。
    func sets(story key: String) -> [(key: String, set: StudySet)] {
        sets.filter { $0.value.items.contains { $0.story == key } }.sorted { $0.key < $1.key }.map { ($0.key, $0.value) }
    }
    /// 「只读故事」一类读法(rule: story)认的节:故事 story:,颜氏家训的事例 li:(此前只认 story:,「只读事例」一段也排不出、显示「暂无」)。
    static func isStoryKey(_ k: String) -> Bool { k.hasPrefix("story:") || k.hasPrefix("li:") }
    /// 这一段在不在某条读法里:有 items 的以 items 为准(论语独白 / 问答两条是构建期机算好的);
    /// 只有 rule: story 的,看这一段落不落在 story: 开头的节里;别的判不了返回 nil(由调用方按 layer / speaker / set 筛)。
    func path(_ p: ReadPath, includes ch: Int, seg: Int) -> Bool? {
        if let items = p.items, !items.isEmpty { return items.contains { $0.covers(ch: ch, seg: seg) } }
        if p.ruleKind == .story { return sections(at: ch, seg: seg).contains { Self.isStoryKey($0.key) } }
        return nil
    }

    /// 从这一段出发的互指(这一段里有字句说的是别处)。
    func xrefs(from ch: Int, seg: Int) -> [Xref] { xrefs.filter { $0.from.covers(ch: ch, seg: seg) } }
    /// 指到这一段的互指(反向记号:谁引过这一段)。只认本书内的;别的书引它的见 backrefs(at:seg:)。
    func xrefs(to ch: Int, seg: Int) -> [Xref] { xrefs.filter { $0.to.covers(ch: ch, seg: seg) } }
    /// 别的书引到这一段的(读法包 backrefs)。
    func backrefs(at ch: Int, seg: Int) -> [Backref] { backrefs.filter { $0.at.covers(ch: ch, seg: seg) } }

    /// 引书说话人点了去哪:同一段里从这几个字出发的跨书互指(k 相交的优先;没有相交的,取这几个字之后、本段下一处开口之前起头的第一条)。
    /// sayRange / 各 k 的位置都是该段原文里的 utf16 区间。找不到返回 nil(只着色,点了不响应)。
    func citeXref(ch: Int, seg: Int, text o: String, sayRange r: NSRange, nextSay: Int?) -> Int? {
        let ns = o as NSString
        let cands: [(i: Int, r: NSRange)] = xrefs.enumerated().compactMap { i, x in
            guard x.to.book != nil, x.from.covers(ch: ch, seg: seg), let k = x.from.k, !k.isEmpty else { return nil }
            let kr = ns.range(of: k)
            return kr.location == NSNotFound ? nil : (i, kr)
        }
        if let hit = cands.first(where: { NSIntersectionRange($0.r, r).length > 0 }) { return hit.i }
        let limit = nextSay ?? ns.length
        return cands.filter { $0.r.location >= NSMaxRange(r) && $0.r.location < limit }.min { $0.r.location < $1.r.location }?.i
    }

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
        for s in sections(at: ch, seg: seg).reversed() {
            if let l = mark(ch: s.from.ch, seg: s.from.seg ?? 0)?.layer { return l }
            // 开节那段没标层的,用这一节的卡所属的层(庄子的故事卡都属「故事」层:八十九则不必在段上各写一遍)
            if let ck = sectionCardKey(s.key), let l = cards[ck]?.layer, layers[l] != nil { return l }
        }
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
    /// 下好新读法包时加一:书首页在 body 里经 pack() 读到它,加书后马上打开书首页也会在包到了时刷新;阅读页另看它重排。
    @MainActor @Observable final class Signal {
        static let shared = Signal()
        fileprivate(set) var version = 0
    }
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
        _ = Signal.shared.version
        if let c = cache[book] { return c }
        #if DEBUG
        // 调试入口:DESK_STUDY=<路径> 读这份读法包(只顶替 book 与它相同的那本书),试读法包而不进仓库;
        // 要同时顶替几本:DESK_STUDY=<书id>=<路径>;<书id>=<路径>
        if let v = ProcessInfo.processInfo.environment["DESK_STUDY"], let f = debugStudyPath(v, book),
           let p = decode(try? Data(contentsOf: URL(fileURLWithPath: f)), book) {
            cache[book] = p
            return p
        }
        #endif
        let p = decode(try? Data(contentsOf: local(book)), book) ?? bundled(book)
        cache[book] = p
        return p
    }

    /// DESK_STUDY 的值里给这本书的路径:老写法(只一个路径)对哪本书都返回它(解包时 book 不同的自然不用);
    /// 新写法「id=路径;id=路径」只返回这本书的。路径是绝对路径(以 / 起),id 里不会有 /,据此分辨两种写法。
    nonisolated static func debugStudyPath(_ v: String, _ book: String) -> String? {
        let parts = v.split(separator: ";").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        guard parts.contains(where: { !$0.hasPrefix("/") }) else { return parts.first }
        for p in parts {
            guard let eq = p.firstIndex(of: "="), !p[..<eq].contains("/") else { continue }
            if p[..<eq] == book { return String(p[p.index(after: eq)...]) }
        }
        return nil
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
        #if DEBUG
        // 调试顶替的那本(DESK_STUDY):不拿清单上的包把它盖掉
        if let v = ProcessInfo.processInfo.environment["DESK_STUDY"], debugStudyPath(v, b.id) != nil { return }
        #endif
        if localName(b.id) == info.file, FileManager.default.fileExists(atPath: local(b.id).path) { return }
        loading.insert(b.id)
        defer { loading.remove(b.id) }
        guard let (data, resp) = try? await Library.session.data(from: Library.base.appendingPathComponent(info.file)),
              (resp as? HTTPURLResponse)?.statusCode == 200, let p = decode(data, b.id) else { failed.insert(info.file); return }   // 坏包不落盘
        do { try data.write(to: local(b.id), options: .atomic) } catch { return }
        UserDefaults.standard.set(info.file, forKey: "desk.study.\(b.id)")
        cache[b.id] = p
        Signal.shared.version += 1
    }
}

/// 排版里 `.deskCard` 的值除了说明卡,还有几个入口(以「@」起头,卡键不会这样起):
/// 「@dissect:章」拆这一卷(伪书)·「@flaw:i」第 i 条破绽的卡(破绽不打 .deskCard,点波浪线时由阅读页拼这个值走同一条路)·
/// 「@stanza:章:诗题段」叠章对照(诗经)·「@skeleton:章」这一篇怎么走 ·「@spread:章:段」把这一段的列举摊开成表(「@spread:章:段:步」从按步分开显示的步名行下进来,
/// 表滚到这一步的第一组)·「@fold:章:起:止」筛读时略掉的几段,点了展开这一处。
enum StudyEntry {
    case skeleton(ch: Int), spread(ch: Int, seg: Int, step: Int? = nil), fold(ch: Int, from: Int, to: Int), dissect(ch: Int), flaw(Int), stanza(ch: Int, seg: Int)
    /// 「@pillar:<i>」正文里命例后的「盘」字小章:读法包 pillars 的第 i 处(全书下标)。
    case pillar(Int)
    /// 「@concept:<id>」章首前置条上的一个概念(组包,规格 §6.3)。
    case concept(String)
    /// 「@prosody:章:段」韵文段下的格律行(规格 §8.8 W1):点了出这一段逐字的平仄与韵部(入声字另注)。
    case prosody(ch: Int, seg: Int)
    /// 「@fig:<i>」本章图 / 段尾图(观数第 3 批):读法包 figs 的第 i 枚,点了出那一件、预置好初始状态。
    case fig(Int)
    /// 「@tu:章:<id>」原文旁的图:点开看大图(TuPage)。
    case tu(ch: Int, String)
    /// 「@form:<键>」进阶书的形(观数第 4 批):「tiaohou:甲:寅」调候矩阵停在那一格 ·「gejue」歌诀卡……(BookForms.swift)。
    case form(String)
    /// 「@guali:<i>」增删卜易的卦签(观数第 5 批):读法包 guali 的第 i 张表,点了出卦例盘。
    case guali(Int)
    /// 「@qigua:<i>」梅花易数占例的「演算」(观数第 5 批):读法包 meihua 的第 i 例。
    case qigua(Int)
    /// 「@cmp:章:段」段尾「对看」小签:这一段在别的书里也有,几本书对着看。
    case cmp(ch: Int, seg: Int)
    init?(_ raw: String) {
        guard raw.hasPrefix("@") else { return nil }
        let p = raw.dropFirst().split(separator: ":").map(String.init)
        if p.count >= 2, p[0] == "form", MingliForm(rawValue: p[1]) != nil { self = .form(p.dropFirst().joined(separator: ":")) }
        else if p.count == 2, p[0] == "concept", !p[1].isEmpty { self = .concept(p[1]) }
        else if p.count == 2, p[0] == "pillar", let i = Int(p[1]) { self = .pillar(i) }
        else if p.count == 2, p[0] == "fig", let i = Int(p[1]) { self = .fig(i) }
        else if p.count == 3, p[0] == "tu", let c = Int(p[1]) { self = .tu(ch: c, p[2]) }
        else if p.count == 2, p[0] == "guali", let i = Int(p[1]) { self = .guali(i) }
        else if p.count == 2, p[0] == "qigua", let i = Int(p[1]) { self = .qigua(i) }
        else if p.count == 3, p[0] == "cmp", let c = Int(p[1]), let s = Int(p[2]) { self = .cmp(ch: c, seg: s) }
        else if p.count == 2, p[0] == "skeleton", let c = Int(p[1]) { self = .skeleton(ch: c) }
        else if p.count == 2, p[0] == "dissect", let c = Int(p[1]) { self = .dissect(ch: c) }
        else if p.count == 2, p[0] == "flaw", let i = Int(p[1]) { self = .flaw(i) }
        else if p.count == 3, p[0] == "stanza", let c = Int(p[1]), let s = Int(p[2]) { self = .stanza(ch: c, seg: s) }
        else if p.count == 3, p[0] == "prosody", let c = Int(p[1]), let s = Int(p[2]) { self = .prosody(ch: c, seg: s) }
        else if p.count == 3, p[0] == "spread", let c = Int(p[1]), let s = Int(p[2]) { self = .spread(ch: c, seg: s) }
        else if p.count == 4, p[0] == "spread", let c = Int(p[1]), let s = Int(p[2]), let i = Int(p[3]) { self = .spread(ch: c, seg: s, step: i) }
        else if p.count == 4, p[0] == "fold", let c = Int(p[1]), let a = Int(p[2]), let b = Int(p[3]) { self = .fold(ch: c, from: a, to: b) }
        else { return nil }
    }
    var raw: String {
        switch self {
        case .skeleton(let c): return "@skeleton:\(c)"
        case .spread(let c, let s, let i): return "@spread:\(c):\(s)" + (i.map { ":\($0)" } ?? "")
        case .fold(let c, let a, let b): return "@fold:\(c):\(a):\(b)"
        case .dissect(let c): return "@dissect:\(c)"
        case .flaw(let i): return "@flaw:\(i)"
        case .stanza(let c, let s): return "@stanza:\(c):\(s)"
        case .concept(let id): return "@concept:" + id
        case .pillar(let i): return "@pillar:\(i)"
        case .prosody(let c, let s): return "@prosody:\(c):\(s)"
        case .fig(let i): return "@fig:\(i)"
        case .tu(let c, let id): return "@tu:\(c):\(id)"
        case .form(let k): return "@form:" + k
        case .guali(let i): return "@guali:\(i)"
        case .qigua(let i): return "@qigua:\(i)"
        case .cmp(let c, let s): return "@cmp:\(c):\(s)"
        }
    }
    /// 旁白自定义动作的名字。
    var actionName: String {
        switch self {
        case .skeleton: return "这一篇怎么走"
        case .spread: return "摊开成表"
        case .fold(_, let a, let b): return "展开略去的 \(b - a + 1) 段"
        case .dissect: return "拆这一卷"
        case .flaw: return "破绽"
        case .stanza: return "叠章对照"
        case .concept: return "概念"
        case .pillar: return "命例盘"
        case .prosody: return "逐字格律"
        case .fig: return "看图"
        case .tu: return "看大图"
        case .form(let k): return k.hasPrefix("ziwei") ? "十二宫安星" : "回到这本书的形"
        case .guali: return "卦例盘"
        case .qigua: return "起卦演算"
        case .cmp: return "几本书对着看"
        }
    }
}

// MARK: H 筛读(规格 §2 H)

/// 一条读法落到书上:每一章是整章在路径上,还是只有其中几段;不在表里的章不在路径上。
struct PathPlan: Equatable {
    enum Span: Equatable { case whole, segs(Set<Int>) }
    var key: String
    var title: String
    var note: String?
    var chapters: [Int: Span]
    /// 路径上的章,按路径的次序:手排的路径(items)保留作者给的次序(帛书的次序德经在前、先上再下后中……),
    /// 规则路径(故事 / 层 / 说话人 / 汇读)按章号。与网站 build-study-assets 的 `c` 同一口径。
    var order: [Int] = []

    /// 次序不是章号升序:上一处 / 下一处照路径次序走,表单与筛读条注「按此序」。
    var isOrdered: Bool { order.indices.dropFirst().contains { order[$0] < order[$0 - 1] } }
    /// 当前章是路径上的第几处(1 起);不在路径上为 nil。
    func position(_ ch: Int) -> Int? { order.firstIndex(of: ch).map { $0 + 1 } }
    /// 路径次序上的下一章 / 上一章:当前章在路径上按它在 order 里的位置走;不在路径上的(无从定位)退回按章号找最近的前后一处。
    func next(after ch: Int) -> Int? {
        if let i = order.firstIndex(of: ch) { return order.indices.contains(i + 1) ? order[i + 1] : nil }
        return order.first { $0 > ch }
    }
    func prev(before ch: Int) -> Int? {
        if let i = order.firstIndex(of: ch) { return i > 0 ? order[i - 1] : nil }
        return order.last { $0 < ch }
    }
    /// 从 ch 起落到路径上:ch 在路径上就是它;否则路径次序上第一处章号不小于 ch 的,再没有就回到起点。
    func landing(from ch: Int) -> Int? { onPath(ch) ? ch : (order.first { $0 >= ch } ?? order.first) }

    /// 全是整章(先读四篇、道经、只读内篇):正文不筛,只管目录变淡与翻页跳章。
    var isChapterLevel: Bool { chapters.values.allSatisfy { $0 == .whole } }
    /// 这一章在不在路径上(有段在才算)。
    func onPath(_ ch: Int) -> Bool {
        switch chapters[ch] {
        case .whole: return true
        case .segs(let s): return !s.isEmpty
        case nil: return false
        }
    }
    /// 这一章要排哪几段:nil = 整章照排;集合 = 只排这几段(不在路径上的章,段级路径下是空集——整章收成一行)。
    func visible(_ ch: Int) -> Set<Int>? {
        switch chapters[ch] {
        case .whole: return nil
        case .segs(let s): return s
        case nil: return isChapterLevel ? nil : []
        }
    }
    var chapterCount: Int { chapters.keys.filter(onPath).count }
    /// 段数(整章的按 segs 数那一章的段数)。
    func segCount(_ segs: (Int) -> Int) -> Int {
        chapters.reduce(0) { n, e in
            switch e.value { case .whole: return n + segs(e.key); case .segs(let s): return n + s.count }
        }
    }
}

extension StudyPack {
    /// 「只看一个人」的动态路径:键 `speaker:<who>`。
    func speakerPath(_ who: String) -> ReadPath? {
        guard let sp = speakers[who], sp.isPerson else { return nil }      // 引书、设辞不进「只看一个人」
        return ReadPath(key: "speaker:" + who, title: "只看" + sp.name, note: nil, rule: nil, layer: nil, speaker: who, set: nil, items: nil)
    }
    /// 按键取读法:数据里的 paths,或 `speaker:<who>`。
    func readPath(_ key: String) -> ReadPath? {
        if key.hasPrefix("speaker:") { return speakerPath(String(key.dropFirst("speaker:".count))) }
        return path(key)
    }
    /// 开口的人,按 says 出现次数多少排:人、开口几次、涉及几段。
    func speakerRanking() -> [(key: String, speaker: Speaker, says: Int, segs: Int)] {
        var says: [String: Int] = [:], segs: [String: Int] = [:]
        for (_, ss) in marks { for (_, m) in ss {
            for s in m.says { says[s.who, default: 0] += 1 }
            for w in Set(m.says.map(\.who)) { segs[w, default: 0] += 1 }
        } }
        return says.compactMap { k, n in speakers[k].flatMap { $0.isPerson ? (k, $0, n, segs[k] ?? 0) : nil } }
            .sorted { ($1.says, $0.key) < ($0.says, $1.key) }
    }

    /// 一条读法落到书上(书有 chapters 章,第 ch 章 segs(ch) 段)。取法依次:items(机算好的、或章级的「先读几篇」)·
    /// rule: story(故事起止之内)· layer(标了这一层的段,与 layers[].chapters 盖住的整章)· speaker(这个人开口的段)· set(汇读各处)。
    func plan(_ p: ReadPath, chapters n: Int, segs: (Int) -> Int) -> PathPlan {
        var out: [Int: PathPlan.Span] = [:]
        var seen: [Int] = []          // 手排路径的章,按 items 里第一次出现的先后
        func add(_ ch: Int, _ seg: Int?) {
            guard (1...max(n, 1)).contains(ch) else { return }
            if !seen.contains(ch) { seen.append(ch) }
            guard let seg else { out[ch] = .whole; return }
            if case .whole = out[ch] { return }
            guard seg >= 0, seg < segs(ch) else { return }
            if case .segs(var s) = out[ch] { s.insert(seg); out[ch] = .segs(s) } else { out[ch] = .segs([seg]) }
        }
        if let items = p.items, !items.isEmpty {
            for l in items where l.book == nil { add(l.ch, l.seg) }
        } else if p.ruleKind == .story {
            for s in sections where Self.isStoryKey(s.key) {
                for ch in s.from.ch...max(s.from.ch, s.to.ch) where (1...max(n, 1)).contains(ch) {
                    let a = ch == s.from.ch ? (s.from.seg ?? 0) : 0
                    let b = ch == s.to.ch ? (s.to.seg ?? segs(ch) - 1) : segs(ch) - 1
                    if a <= b { for i in a...b { add(ch, i) } }
                }
            }
        } else if let l = p.layer {
            if let r = layers[l]?.chapters { for ch in r.from...max(r.from, r.to) { add(ch, nil) } }
            for ck in marks.keys {
                guard let ch = Int(ck), (1...max(n, 1)).contains(ch) else { continue }
                if case .whole = out[ch] { continue }
                for i in 0..<segs(ch) where layerKey(ch: ch, seg: i) == l { add(ch, i) }
            }
        } else if let w = p.speaker {
            for (ck, ss) in marks {
                guard let ch = Int(ck) else { continue }
                for (sk, m) in ss where m.says.contains(where: { $0.who == w }) { if let i = Int(sk) { add(ch, i) } }
            }
        } else if let k = p.set, let st = sets[k] {
            for it in st.items where it.at.book == nil { add(it.at.ch, it.at.seg) }
        }
        var plan = PathPlan(key: p.key, title: p.title, note: p.note, chapters: out)
        let manual = !(p.items ?? []).isEmpty
        plan.order = manual ? seen.filter(plan.onPath) : out.keys.filter(plan.onPath).sorted()
        return plan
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

// MARK: C 结构目录的查询(书首页的结构图、目录分层用)

extension StudyPack.Node {
    /// 这个节点盖住的章:自己写了 from / to 就用;只写了 at 的指那一章;都没写的取子节点的最小 / 最大。
    var span: ClosedRange<Int>? {
        if let f = from ?? at?.ch { return f...max(f, to ?? f) }
        let cs = (children ?? []).compactMap(\.span)
        guard let lo = cs.map(\.lowerBound).min(), let hi = cs.map(\.upperBound).max() else { return nil }
        return lo...hi
    }
    /// 点了进哪一章:at 优先(清单里的一则故事指到段),否则范围的头一章。
    var target: Int? { at?.ch ?? span?.lowerBound }
}

extension StudyPack.Node {
    /// 与本书同 id 的 book 归一成 nil(子节点一并)。
    func normalized(_ own: String) -> StudyPack.Node {
        var n = self
        n.at = at?.normalized(own)
        n.gloss = gloss?.normalized(own)
        n.children = children?.map { $0.normalized(own) }
        return n
    }
}

extension StudyPack.Outline {
    enum Kind: String { case tree, grid, matrix, list, chain }
    var kindValue: Kind? { Kind(rawValue: kind) }

    /// tree 的顶层节点折成目录的分部(代替 book.parts);不是 tree、或有节点算不出范围的,返回 nil 照旧用书自己的分部。
    var tocParts: [BookPart]? {
        guard kindValue == .tree, let ns = nodes, !ns.isEmpty else { return nil }
        var out: [BookPart] = []
        for n in ns {
            guard let s = n.span else { return nil }
            // 各块须依次接着、不重叠:一卷成书(止学十个论题都落在第一卷)按块分部,目录里同一章会重复十遍
            if let last = out.last, s.lowerBound <= last.to { return nil }
            out.append(BookPart(title: n.title, from: s.lowerBound, to: s.upperBound, note: n.note))
        }
        return out
    }
}

// MARK: C 结构图 chain:读到哪一环(规格 §5.1「小扩展」C)

extension StudyPack.Outline {
    /// 一处在书里的先后:(章, 段, 段内 utf16 偏移);有 k 的取 k 第一次出现处,没有的取段首。别的书的落点返回 nil。
    static func order(_ l: StudyPack.Loc, text: (Int, Int) -> String?) -> (Int, Int, Int)? {
        guard l.book == nil else { return nil }
        let seg = l.seg ?? 0
        var off = 0
        if let k = l.k, !k.isEmpty, let o = text(l.ch, seg) {
            let r = (o as NSString).range(of: k)
            if r.location != NSNotFound { off = r.location }
        }
        return (l.ch, seg, off)
    }

    /// 链上读到哪一环(0 起;不是 chain、或读的位置在所有环之前返回 nil)。
    /// pos:读到的 (章, 段, 页首在该段原文里的 utf16 偏移)。text(章, 段):本书该段原文(算 k 的位置)。
    /// 每一环有一两个「点」:经文里说它的 at,与本书之内解它的 gloss(跨书的 gloss 不算)。取不晚于 pos 的点里最靠后的那个,
    /// 它属哪一环就亮哪一环;同一个点几环共有(两环的 gloss 在同一段)取链上靠前的。
    /// 只按 at 判会出错:大学八环的 at 全在首段、且原文先倒着说一遍,链序与原文先后相反——读到后文解「正心」那一段时,
    /// 按 at 判永远落在最后一环;算上 gloss 才对得上「读到哪一环」。
    func chainLit(ch: Int, seg: Int, off: Int, text: (Int, Int) -> String?) -> Int? {
        guard kindValue == .chain, let ns = nodes else { return nil }
        let pos = (ch, seg, off)
        var best: (key: (Int, Int, Int), ring: Int)?
        for (i, n) in ns.enumerated() {
            for l in [n.at, n.gloss].compactMap({ $0 }) {
                guard let k = Self.order(l, text: text), k <= pos else { continue }
                if best == nil || k > best!.key { best = (k, i) }      // 同点的不换:保留链上靠前的
            }
        }
        return best?.ring
    }
}

// MARK: 一段里的几种声音(神峰通考,观数第 5 批后半;规格 §6.13)

extension StudyPack {
    /// 一声的范围(UTF-16 下标):整段的开口(没有收口)从开口起到下一个整段开口或段末;带收口的从开口起到收口末字,是压在整段那一声上的「段中引文」。
    struct VoiceSpan: Hashable { var range: NSRange; var who: String; var inner: Bool }
    /// 先列整段的,再列段中引文(按起点);着色照这个次序,里层盖外层。开口或收口在段里找不到的那一声略去。
    static func voiceSpans(_ o: String, says: [Say]) -> [VoiceSpan] {
        let ns = o as NSString
        func nth(_ k: String, _ n: Int) -> Int? {
            var from = 0, at = NSNotFound
            for _ in 0..<max(1, n) {
                let r = ns.range(of: k, options: [], range: NSRange(location: from, length: ns.length - from))
                guard r.location != NSNotFound else { return nil }
                at = r.location; from = r.location + 1
            }
            return at
        }
        var outer: [(Int, Say)] = [], inner: [VoiceSpan] = []
        for s in says {
            guard let a = nth(s.k, s.n ?? 1) else { continue }
            if let to = s.to {
                let from = a + (s.k as NSString).length
                let r = ns.range(of: to, options: [], range: NSRange(location: from, length: ns.length - from))
                guard r.location != NSNotFound else { continue }
                inner.append(VoiceSpan(range: NSRange(location: a, length: NSMaxRange(r) - a), who: s.who, inner: true))
            } else { outer.append((a, s)) }
        }
        outer.sort { $0.0 < $1.0 }
        var out: [VoiceSpan] = []
        for (i, (a, s)) in outer.enumerated() {
            let end = i + 1 < outer.count ? outer[i + 1].0 : ns.length
            out.append(VoiceSpan(range: NSRange(location: a, length: end - a), who: s.who, inner: false))
        }
        return out + inner.sorted { $0.range.location < $1.range.location }
    }
    /// 这本书有没有「整段淡染」的声音(神峰):有才出章首那一行「三种声音」。
    var hasTones: Bool { speakers.values.contains { $0.tone != nil } }
}
