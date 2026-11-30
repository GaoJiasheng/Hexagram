import Foundation

/// 读法包(docs/desk-reading-design.md):一本书自己的「形」——各层文字的说明卡、分节、各卦提要。
/// 现在随 App 带(Desk/Study/<id>.study.json,由 scripts/desk/build-study.mjs 生成),只有周易一本。
struct StudyPack: Codable {
    struct Layer: Codable, Hashable {
        var name: String
        var note: String
        var toc: String?      // 目录里这一层的一句交代
    }
    struct Eg: Codable, Hashable { var q: String; var from: String }
    struct Card: Codable, Hashable {
        var same: String?     // 与另一张卡同一份内容(系辞上、系辞下 → 系辞)
        var name: String?
        var layer: String?
        var kicker: String?
        var brief: String?
        var intro: String?    // 单独成篇的传:篇首那一段
        var body: [String]?
        var eg: Eg?
    }
    struct Group: Codable, Hashable { var at: Int; var title: String }
    struct Wenyan: Codable, Hashable { var note: String; var groups: [Group] }
    struct GuaInfo: Codable, Hashable { var summary: String }

    var book: String
    var layers: [String: Layer]
    var cards: [String: Card]
    var wenyan: [String: Wenyan]?
    var gua: [String: GuaInfo]?

    func card(_ key: String) -> Card? {
        guard let c = cards[key] else { return nil }
        if let s = c.same { return cards[s] }
        return c
    }
}

@MainActor
enum StudyStore {
    private static var cache: [String: StudyPack?] = [:]
    static func pack(_ book: String) -> StudyPack? {
        if let c = cache[book] { return c }
        var p: StudyPack?
        if let u = Bundle.main.url(forResource: "\(book).study", withExtension: "json"), let d = try? Data(contentsOf: u) {
            p = try? JSONDecoder().decode(StudyPack.self, from: d)
        }
        cache[book] = p
        return p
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

/// 周易一卦里的一段是哪一种文字。经:卦辞、爻辞、用九用六;传:彖、大象、小象、文言。
enum YiPart: String {
    case judgment, tuan, daxiang, line, xiaoxiang, use, wenyan

    static func of(_ s: Seg) -> YiPart? {
        switch s.label {
        case "卦辞": return .judgment
        case "彖": return .tuan
        case "文言": return .wenyan
        case "象": return s.line == nil ? .daxiang : .xiaoxiang
        default:
            guard let l = s.line else { return nil }
            return l == 7 ? .use : .line
        }
    }

    var isJing: Bool { self == .judgment || self == .line || self == .use }
    /// 页面上的段名
    var tag: String {
        switch self {
        case .judgment: "卦辞"
        case .tuan: "彖传"
        case .daxiang: "大象"
        case .line: "爻辞"
        case .xiaoxiang: "小象"
        case .use: "用九"
        case .wenyan: "文言传"
        }
    }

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
