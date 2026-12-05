import Foundation

// 组包的机算小表(规格 docs/desk-reading-spec.md §6.7「小表按组加」、§6.8;构建 scripts/desk/base-tables.mjs,闸 checkTables)。
// 一张表分几块(part):行 × 列,一格是几处原文(t = 格里写的字,没有就写处数)。表里一个讲解的字都没有——讲解在概念卡里,
// 行对得上某张卡的带 concept。解码宽容:单行 / 单格坏了丢那一行 / 那一格,一块没有列的丢那一块,一张没有块的丢整张。

struct BaseTable: Decodable, Hashable, Identifiable {
    var key: String
    var title: String
    var note: String?
    /// 常驻的一行(中医「⚠ 非医疗建议」、内丹「不演工法」)。
    var warn: String?
    var parts: [Part]
    var id: String { key }

    typealias Loc = StudyPack.Loc

    struct Axis: Decodable, Hashable {
        var key: String
        var title: String
    }
    struct Row: Decodable, Hashable, Identifiable {
        var key: String
        var title: String
        /// 名下的一行小字(别称、站内现成的一句交代、原文引句)。
        var sub: String?
        /// 讲这一行的概念卡(组包里的 id)。
        var concept: String?
        /// 这一行本身在原文里的那一处(方的定义段、六经受病之次那一句)。
        var at: Loc?
        /// 这一行的各处取自概念卡上的落点(名字是单字,不按字面查)。
        var fromCard: Bool
        var id: String { key }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            key = try c.decode(String.self, forKey: .key)
            title = try c.decode(String.self, forKey: .title)
            sub = (try? c.decode(String.self, forKey: .sub)).flatMap { $0.isEmpty ? nil : $0 }
            concept = try? c.decode(String.self, forKey: .concept)
            at = try? c.decode(Loc.self, forKey: .at)
            fromCard = (try? c.decode(String.self, forKey: .from)) == "card"
        }
        private enum K: String, CodingKey { case key, title, sub, concept, at, from }
    }
    struct Item: Decodable, Hashable {
        var at: Loc
        var note: String?
    }
    struct Cell: Decodable, Hashable {
        var t: String?
        /// 实有几处(items 至多列前六十处)。
        var n: Int
        var items: [Item]
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            items = (try? c.decode([StudyPack.Lenient<Item>].self, forKey: .items))?.compactMap(\.value).filter { $0.at.book != nil } ?? []
            guard !items.isEmpty else { throw DecodingError.dataCorrupted(.init(codingPath: d.codingPath, debugDescription: "空格")) }
            t = (try? c.decode(String.self, forKey: .t)).flatMap { $0.isEmpty ? nil : $0 }
            n = max((try? c.decode(Int.self, forKey: .n)) ?? items.count, items.count)
        }
        private enum K: String, CodingKey { case t, n, items }
    }
    struct Part: Decodable, Hashable, Identifiable {
        var key: String
        var title: String
        var note: String?
        /// 左上角那一格写什么(行名一栏的栏名)。
        var corner: String?
        var cols: [Axis]
        var rows: [Row]
        var cells: [String: Cell]
        var id: String { key }
        func cell(_ row: String, _ col: String) -> Cell? { cells[row + "|" + col] }
        /// 一行里有几处(各列相加)。
        func total(_ row: String) -> Int { cols.reduce(0) { $0 + (cell(row, $1.key)?.n ?? 0) } }
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            key = try c.decode(String.self, forKey: .key)
            title = (try? c.decode(String.self, forKey: .title)) ?? key
            note = (try? c.decode(String.self, forKey: .note)).flatMap { $0.isEmpty ? nil : $0 }
            corner = try? c.decode(String.self, forKey: .corner)
            cols = (try? c.decode([StudyPack.Lenient<Axis>].self, forKey: .cols))?.compactMap(\.value) ?? []
            rows = (try? c.decode([StudyPack.Lenient<Row>].self, forKey: .rows))?.compactMap(\.value) ?? []
            cells = (try? c.decode([String: StudyPack.Lenient<Cell>].self, forKey: .cells))?.compactMapValues(\.value) ?? [:]
            guard !cols.isEmpty, !rows.isEmpty else { throw DecodingError.dataCorrupted(.init(codingPath: d.codingPath, debugDescription: "空块")) }
        }
        private enum K: String, CodingKey { case key, title, note, corner, cols, rows, cells }
    }

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        key = try c.decode(String.self, forKey: .key)
        title = (try? c.decode(String.self, forKey: .title)) ?? key
        note = (try? c.decode(String.self, forKey: .note)).flatMap { $0.isEmpty ? nil : $0 }
        warn = (try? c.decode(String.self, forKey: .warn)).flatMap { $0.isEmpty ? nil : $0 }
        parts = (try? c.decode([StudyPack.Lenient<Part>].self, forKey: .parts))?.compactMap(\.value) ?? []
        guard !parts.isEmpty else { throw DecodingError.dataCorrupted(.init(codingPath: d.codingPath, debugDescription: "没有块")) }
    }
    private enum K: String, CodingKey { case key, title, note, warn, parts }

    /// 书首页那一行的小字:「五行藏象 · 伤寒六经」「占辞 41 种」。
    var summary: String {
        parts.count > 1 ? parts.map(\.title).joined(separator: " · ") : "\(parts[0].rows.count) \(parts[0].corner ?? "行")"
    }
}

extension BasePack {
    func table(_ key: String) -> BaseTable? { tables.first { $0.key == key } }

    /// 这张卡在哪些表里占一行:(表, 块下标, 行)。概念卡上「各书出处」那一行用。
    func tableRows(concept id: String) -> [(table: BaseTable, part: Int, row: BaseTable.Row)] {
        tables.flatMap { t in t.parts.enumerated().flatMap { i, p in p.rows.filter { $0.concept == id }.map { (t, i, $0) } } }
    }

    /// 周易爻位卡「这一爻的占辞」:按占辞表的行名在这一段原文里做最长匹配、不重叠,依次返回(去重)。
    func zhanci(in text: String) -> [BaseTable.Row] {
        guard let p = table("zhanci")?.parts.first else { return [] }
        let words = p.rows.sorted { $0.title.count > $1.title.count }
        var out: [BaseTable.Row] = []
        var i = text.startIndex
        while i < text.endIndex {
            if let r = words.first(where: { text[i...].hasPrefix($0.title) }) {
                if !out.contains(where: { $0.key == r.key }) { out.append(r) }
                i = text.index(i, offsetBy: r.title.count)
            } else { i = text.index(after: i) }
        }
        return out
    }
}
