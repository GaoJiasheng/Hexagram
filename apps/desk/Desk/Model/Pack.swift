import Foundation

/// 内容包清单(public/desk/v1/manifest.json,由 scripts/build-desk-packs.mjs 生成)。
struct Manifest: Codable {
    var v: Int
    /// 门类次序(添书 → 典籍按它分栏);老清单没有。
    var categories: [String]?
    /// 百家争鸣与对着看的索引(CrossStore);老清单没有。
    var cross: CrossInfo?
    var books: [BookInfo]

    init(v: Int, categories: [String]? = nil, books: [BookInfo]) { self.v = v; self.categories = categories; self.books = books }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        v = try c.decode(Int.self, forKey: .v)
        categories = try c.decodeIfPresent([String].self, forKey: .categories)
        cross = try? c.decodeIfPresent(CrossInfo.self, forKey: .cross)
        // 一本书解不开不连累整份书目(清单是新加字段最多的地方)
        books = (try c.decode([Lenient<BookInfo>].self, forKey: .books)).compactMap(\.value)
        // 官方典籍的声明:清单写的是 medical / divination / 自写一句,换成要显示的句子(与书包同一套,标准 §6)
        for i in books.indices where books[i].disclaimers == nil {
            if let d = books[i].disclaimer?.lines, !d.isEmpty { books[i].disclaimers = d.map { DeskbookInstaller.disclaimerText[$0] ?? String($0.prefix(120)) } }
        }
    }
}

/// 解不开就是 nil(不抛)。
struct Lenient<T: Decodable>: Decodable {
    var value: T?
    init(from decoder: Decoder) throws { value = try? T(from: decoder) }
}

/// 清单里的声明:一个值或几个值的数组。
struct DisclaimerValue: Codable, Hashable {
    var lines: [String]
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let s = try? c.decode(String.self) { lines = [s] } else { lines = (try? c.decode([String].self)) ?? [] }
        lines = lines.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
    }
    func encode(to encoder: Encoder) throws { var c = encoder.singleValueContainer(); try c.encode(lines) }
}

/// 有几章带译文 / 注释 / 详注(书目页一行小字)。
struct BookLayers: Codable, Hashable {
    var trans: Int
    var notes: Int
    var xiang: Int
}

struct BookPart: Codable, Hashable {
    var title: String
    var from: Int
    var to: Int
    var note: String?
}

struct BookInfo: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var alias: String
    var era: String
    var attribution: String
    var brief: String
    var howto: String
    var template: String      // duanzhang 短章 · yulu 语录 · gua 卦 · pianzhang 篇章
    var unit: String
    var chapters: Int
    var summary: String?      // 有就用它代替「N 章」(周易:六十四卦 · 十翼)
    var segs: Int
    var chars: Int
    var parts: [BookPart]
    var theme: BookTheme
    var version: String
    var file: String
    var bytes: Int
    var art: ArtInfo?         // 插画(可选;老清单没有,一张图都没有的书也没有)
    var baihua: BaihuaInfo?   // 白话深读包(可选;没有白话的书没有)
    var study: StudyInfo?     // 读法包(可选;老清单没有,没写读法的书也没有)
    var base: BaseInfo?       // 组包(可选;只有挂了概念层的书有,规格 §6.4)
    // —— 官方典籍的清单字段(老清单没有,解码为 nil)——
    var disclaimer: DisclaimerValue?   // 原样的声明值;解码后换成 disclaimers
    var verse: Bool?          // 韵文书:按句读断行排
    var bundled: Bool?        // 随 App 带核心包
    var layers: BookLayers?

    // —— 以下只有书包(deskbook)才有;官方典籍的清单里没有这些键,解码为 nil ——
    var origin: BookOrigin?   // nil = 官方典籍 · shelf 书房 · imported 自己导入
    var kind: String?         // classic 典籍 · book 现代书 · collection 文集
    var subtitle: String?
    var authors: [String]?
    var category: String?
    var tags: [String]?
    var disclaimers: [String]? // 已换成要显示的句子(medical / divination 换成标准的措辞)
    var revision: Int?
    var sourceLine: String?   // 内容从哪来,一句话
    var about: String?        // book.json 的 description
    var cover: String?        // 包内路径
    var coverStyle: String?   // 封面的排法:print = 整图满版、书名在上(观书的套色木刻);没有 = 画在上、书名在下
    var banner: String?
    /// 思想脑图(书包根目录的 mindmap.json,导入时解成 mindmap.desk.json):节点数;nil = 这本书没有脑图
    var mindmapNodes: Int?
    /// 脑图超限被截去时的一句说明(超深、超量);没截为 nil
    var mindmapNote: String?
}

/// 书包从哪来。
enum BookOrigin: String, Codable, Hashable {
    case shelf, imported
    var label: String { self == .shelf ? "书房" : "导入" }
}

/// 一本书有哪些插画(public/desk/v1/art/<id>/):cover 竖版封面 · banner 横版题图 · heads 有题头图的章号。
/// v 是这批图的指纹,变了就清本机缓存重下。
struct ArtInfo: Codable, Hashable {
    var cover: Bool
    var banner: Bool
    var heads: [Int]
    var v: String
    /// 原文旁的手绘插图(tu 的 kind「art」)的键:tu-<键>.jpg。老清单没有这一项。
    var tu: [String]? = nil
}

/// 一章在观象站内的坐标;进度、时长、划线都按它记,与网站同一套。
struct Src: Codable, Hashable {
    var corpus: String
    var slug: String
    var ch: Int
}

struct Note: Codable, Hashable {
    var k: String      // 被注的字词(该段原文的子串)
    var d: String      // 释义
    var r: String?     // 读音
    var x: String?     // 展开的一段(详注才有)
}

struct Seg: Codable, Hashable {
    var o: String      // 原文
    var t: String?     // 译文
    var n: [Note]?
    var label: String?   // 段名(易经):卦辞 · 彖 · 象 · 初九… · 用九 · 文言
    var line: Int?       // 易经爻辞与其小象:1…6(初爻为 1),用九 / 用六为 7
    var kind: String?    // "title":诗题段(诗经、唐诗的《X》),排成章内小标题
    var ta: [Int]?       // 沉浸阅读逐句配译文:译文按原文各句切开的切点(UTF-16 下标,个数 = 原文句数 - 1);原文、译文句数本就相同的段不带
}

/// 一卦的卦画信息(易经 kind == "gua" 的章才有)。binary 自下而上,下标 0 是初爻。
struct Gua: Codable, Hashable {
    var name: String
    var fullName: String
    var pinyin: String
    var binary: String
    var upper: String    // 上卦名,如「乾」
    var lower: String    // 下卦名
}

struct Chapter: Codable, Identifiable, Hashable {
    var no: Int
    var title: String
    var src: Src
    var kind: String?    // 易经:"gua" 卦 · "text" 十翼传文;其他书无此字段
    var gua: Gua?
    var segs: [Seg]
    var yanyi: [String]?
    var meta: ChapterMeta?   // 书包的章才有:副题、作者、日期、分钟、题头图、字数、一句话、有无文章
    var verse: Bool?         // 只有部分章是韵文的书:这一章按句读断行排
    var id: Int { no }

    /// 「第 N 卦 · 乾为天」「第八章 · 上善若水」;周易十翼(kind == text)与全书总览(第 0 章)只用题名,不排号——
    /// 不然十翼第八章会叫成「第七十二卦」。spaced:数字两边要不要空格(各处原样)。
    func numberedLabel(unit: String, spaced: Bool = true) -> String {
        if kind == "text" || no == 0 { return title }
        let head = spaced ? "第 \(Numerals.chinese(no)) \(unit)" : "第\(Numerals.chinese(no))\(unit)"
        // 章题本身就是「第六十三难」的(难经)不再叠成「第六十三难 · 第六十三难」
        if title == "第\(Numerals.chinese(no))\(unit)" { return head }
        return title.isEmpty ? head : head + " · " + title
    }
}

/// 书包里一章的目录信息(导入时从 book.json 与章文件里摘出,目录、书的首页用,不用再开章文件)。
struct ChapterMeta: Codable, Hashable {
    var subtitle: String?
    var author: String?
    var date: String?
    var minutes: Int?
    var head: String?        // 题头图(包内路径)
    var chars: Int           // 文章字数(典籍是原文字数)
    var idea: String?
    var article: Bool        // 有文章(书 / 文集的正文;典籍的深读)
    /// 目录里的一行概要(book.json 章的 summary,≤ 80 字);老包没有
    var summary: String? = nil
}

struct BookPack: Codable {
    var id: String
    var version: String
    var chapters: [Chapter]
    /// 书级的全书总览(书包根上的 overview.json):不是一章、没有章号,坐标记作第 0 章。老包、典籍没有。
    var overview: Chapter? = nil

    /// 按章号取:0 = 全书总览(有的话),1… = 正文各章。
    func chapter(_ no: Int) -> Chapter? { no == 0 ? overview : chapters[safe: no - 1] }
    /// 总览(有的话)+ 各章:时长归书、同步找坐标用。学过 / 学完只算 chapters。
    var allChapters: [Chapter] { (overview.map { [$0] } ?? []) + chapters }
}

extension BookInfo {
    /// 书的规模一句话:「81 章」/「六十四卦 · 十翼」
    var sizeLabel: String { summary ?? "\(chapters) \(unit)" }

    /// 书包(书房或自己导入的),不是官方典籍。
    var isDeskbook: Bool { origin != nil }
    /// 没有原文层、一章就是一篇文章的书(现代书、文集):打开直接进文章页。
    var isArticleBook: Bool { kind == "book" || kind == "collection" }
    var isCollection: Bool { kind == "collection" }
    /// 章末那篇长文的叫法:官方典籍是「白话深读」,书包里的典籍是「深读」。
    var deepLabel: String { isDeskbook ? "深读" : "白话深读" }
    var kindLabel: String {
        switch kind { case "book": "现代书"; case "collection": "文集"; default: "典籍" }
    }
    /// 分栏用的门类:书包取 category,没有的归「其他」;官方典籍取清单的门类,老清单没有就是「典籍」。
    var shelfCategory: String { (category ?? "").isEmpty ? (isDeskbook ? "其他" : "典籍") : category! }
    /// 这一章按韵文排(书是韵文,或只这一章是)。
    func isVerse(_ c: Chapter) -> Bool { (verse ?? false) || (c.verse ?? false) }
    /// 核心包 + 白话包的大小(书目页显示)。
    var totalBytes: Int { bytes + (baihua?.bytes ?? 0) }
}
