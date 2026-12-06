import Foundation

/// 「温故 · 温习」二期:别处还没会的(设计稿 §4.5)与本周学过的章(§七 二期 3)。
///
/// **只读来源**:背诵、自测 / 考一考各有自己的「会了 / 再来」记录与出题次序(ReciteStore / QuizStore),
/// 概念卡只有「打开过」;这里只从 UserDefaults 现扫出各自还没会的数量,点进去是它们自己的界面——不并进温习的间隔调度、不另存状态。
enum Elsewhere {
    enum Kind: String, Equatable { case recite, quiz, mingli }

    /// 一处还没会的:哪本书(命理底座为组名 mingli)、哪一组 / 哪种题、还没会几条。
    struct Item: Equatable, Identifiable {
        var kind: Kind
        var book: String
        /// 背诵:组名(读法包 recite 的 title);自测:题型 kind(带背诵组时「kind|组」);命理底座:题型。
        var part: String
        var count: Int
        var id: String { "\(kind.rawValue):\(book):\(part)" }
    }

    /// 本机记录键 → 哪一类、哪本书、哪一部分。键:`desk.recite.<书>|<组>`、`desk.quiz.<书>|<题型>[|<组>]`、`desk.quiz.mingli|<题型>`。
    static func parse(_ key: String) -> (kind: Kind, book: String, part: String)? {
        let (kind, rest): (Kind, Substring)
        if key.hasPrefix("desk.recite.") { (kind, rest) = (.recite, key.dropFirst("desk.recite.".count)) }
        else if key.hasPrefix("desk.quiz.") { (kind, rest) = (.quiz, key.dropFirst("desk.quiz.".count)) }
        else { return nil }
        guard let bar = rest.firstIndex(of: "|") else { return nil }
        let book = String(rest[..<bar]), part = String(rest[rest.index(after: bar)...])
        guard !book.isEmpty, !part.isEmpty else { return nil }
        if kind == .quiz, book == MingliQuiz.group { return (.mingli, book, part) }
        return (kind, book, part)
    }

    /// 一份记录里还没会的条数:过过(点过会了或再来)、现在不算会的。没碰过的不算(那是「还没背」,不是「没会」)。
    static func notKnown(_ recs: [String: ReciteStore.Rec]) -> Int { recs.values.filter { !$0.known }.count }

    /// 扫一遍本机记录。records:键 → 解好的记录(App 里从 UserDefaults 取;单测直接给)。
    /// keep:这本书还在不在(删了的书不列)。次序:背诵在前、自测、命理底座;同类按书、按部分。
    static func scan(_ records: [String: [String: ReciteStore.Rec]], keep: (Kind, String) -> Bool = { _, _ in true }) -> [Item] {
        var out: [Item] = []
        for (k, recs) in records {
            guard let p = parse(k), keep(p.kind, p.book) else { continue }
            let n = notKnown(recs)
            if n > 0 { out.append(Item(kind: p.kind, book: p.book, part: p.part, count: n)) }
        }
        let rank: [Kind: Int] = [.recite: 0, .quiz: 1, .mingli: 2]
        return out.sorted { (rank[$0.kind]!, $0.book, $0.part) < (rank[$1.kind]!, $1.book, $1.part) }
    }

    /// App 里:从 UserDefaults 现扫。
    static func scanDefaults(keep: (Kind, String) -> Bool) -> [Item] {
        var recs: [String: [String: ReciteStore.Rec]] = [:]
        let dec = JSONDecoder()
        for (k, v) in UserDefaults.standard.dictionaryRepresentation() where parse(k) != nil {
            if let d = v as? Data, let r = try? dec.decode([String: ReciteStore.Rec].self, from: d) { recs[k] = r }
        }
        return scan(recs, keep: keep)
    }

    // MARK: 本周学过的章

    /// 一章:哪本书、书内第几章、这周最后一天读它是哪天、这周读了几秒。
    struct Chapter: Equatable, Identifiable, Hashable {
        var book: String
        var no: Int
        var last: String
        var sec: Int
        var id: String { "\(book)#\(no)" }
    }

    /// 从时长记录里挑出 since(含)以来读过、且已「学过」的章。
    /// where_:键里的章 → 书桌的书与书内章号(归不上的跳过);learned:这一章算不算学过。新的在前。
    static func chapters(days: [String: ReadDay], since: String, where where_: (Src) -> (book: String, no: Int)?,
                         learned: (Src) -> Bool) -> [Chapter] {
        var acc: [String: Chapter] = [:]
        var srcOf: [String: Src] = [:]
        for (k, e) in days where e.sec > 0 && k.prefix(10) >= since {
            guard let (day, src) = DayTotals.parse(k), let at = where_(src) else { continue }
            let id = "\(at.book)#\(at.no)"
            var c = acc[id] ?? Chapter(book: at.book, no: at.no, last: day, sec: 0)
            c.sec += e.sec
            if day > c.last { c.last = day }
            acc[id] = c
            srcOf[id] = src
        }
        return acc.values.filter { srcOf[$0.id].map(learned) ?? false }
            .sorted { ($0.last, $1.book, $1.no) > ($1.last, $0.book, $0.no) }
    }
}
