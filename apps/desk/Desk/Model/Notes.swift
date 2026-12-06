import Foundation

// 「温故 · 札记」的筛选、分节与导出(规格 docs/desk-notes-review-design.md §三)。纯函数,书名 / 组名 / 章名由调用方给(单测不碰书目)。

/// 札记的筛选条件。
struct NotesFilter: Equatable {
    enum Sort: String, CaseIterable { case recent, book }
    var query = ""
    var sort: Sort = .recent
    var onlyNotes = false
    var colors: Set<Int> = []
    /// "o" 原文 · "t" 译文 · "b" 白话(含细粒度白话 b:<篇键>);nil = 各层
    var layer: String?
    /// 组(书目的门类:儒、道、佛……);nil = 全部
    var group: String?
    /// 书 id;nil = 全部
    var book: String?

    /// 有没有在筛(排序不算)。
    var isActive: Bool {
        onlyNotes || !colors.isEmpty || layer != nil || group != nil || book != nil || !terms.isEmpty
    }
    /// 搜索词:按空白拆开,每个都要中。
    var terms: [String] {
        query.split(whereSeparator: { $0.isWhitespace }).map { String($0).lowercased() }
    }
    mutating func clear() { let s = sort; self = NotesFilter(); sort = s }
}

/// 一本书在札记里要用到的名字。
struct NoteBookMeta: Equatable {
    var title: String
    var group: String
}

enum NotesQuery {
    /// 层是否对得上:白话含细粒度白话。
    static func layerMatches(_ h: Highlight, _ layer: String?) -> Bool {
        guard let l = layer else { return true }
        return l == "b" ? h.isBaihua : h.layer == l
    }

    /// 按条件筛(活的划线才算)。搜索在原字、批注、书名里找。
    static func filter(_ hs: [Highlight], _ f: NotesFilter, meta: (String) -> NoteBookMeta?) -> [Highlight] {
        let terms = f.terms
        return hs.filter { h in
            guard !h.deleted else { return false }
            if f.onlyNotes && !h.hasNote { return false }
            if !f.colors.isEmpty && !f.colors.contains(h.color) { return false }
            if !layerMatches(h, f.layer) { return false }
            if let b = f.book, h.book != b { return false }
            let m = meta(h.book)
            if let g = f.group, m?.group != g { return false }
            if !terms.isEmpty {
                let hay = (h.text + "\n" + (h.note ?? "") + "\n" + (m?.title ?? "")).lowercased()
                if !terms.allSatisfy({ hay.contains($0) }) { return false }
            }
            return true
        }
    }

    /// 一本书里的次序:章 → 原文译文在前、白话在后 → 段 → 起点。
    static func bookOrder(_ a: Highlight, _ b: Highlight) -> Bool {
        if a.no != b.no { return a.no < b.no }
        if a.isBaihua != b.isBaihua { return !a.isBaihua }
        if a.seg != b.seg { return a.seg < b.seg }
        if a.layer != b.layer { return a.layer < b.layer }
        return a.start < b.start
    }

    struct Section: Identifiable, Equatable {
        var id: String
        var title: String
        var items: [Highlight]
    }

    /// 分节。按时间:今天 / 昨天 / 本周(近 7 天)/ 本月 / 更早按月,节内新的在前;
    /// 按书:最近动过的书在前,节内按章段。
    static func sections(_ hs: [Highlight], sort: NotesFilter.Sort, meta: (String) -> NoteBookMeta?,
                         now: Date = Date(), calendar: Calendar = .current) -> [Section] {
        switch sort {
        case .book:
            let groups = Dictionary(grouping: hs, by: \.book)
            let order = groups.keys.sorted { a, b in
                let x = groups[a]!.map(\.at).max()!, y = groups[b]!.map(\.at).max()!
                return x != y ? x > y : a < b
            }
            return order.map { id in
                Section(id: "b:" + id, title: "《\(meta(id)?.title ?? id)》", items: groups[id]!.sorted(by: bookOrder))
            }
        case .recent:
            let sorted = hs.sorted { $0.at != $1.at ? $0.at > $1.at : $0.id < $1.id }
            let today = calendar.startOfDay(for: now)
            var out: [Section] = []
            for h in sorted {
                let (key, title) = bucket(h.at, today: today, calendar: calendar)
                if out.last?.id == key { out[out.count - 1].items.append(h) }
                else { out.append(Section(id: key, title: title, items: [h])) }
            }
            return out
        }
    }

    /// 某一刻落在哪一节。
    static func bucket(_ d: Date, today: Date, calendar: Calendar) -> (String, String) {
        let day = calendar.startOfDay(for: d)
        let back = calendar.dateComponents([.day], from: day, to: today).day ?? 0
        if back <= 0 { return ("t0", "今天") }
        if back == 1 { return ("t1", "昨天") }
        if back < 7 { return ("t7", "近一周") }
        let a = calendar.dateComponents([.year, .month], from: d), b = calendar.dateComponents([.year, .month], from: today)
        if a.year == b.year && a.month == b.month { return ("tm", "本月") }
        let y = a.year ?? 0, m = a.month ?? 0
        return (String(format: "m%04d%02d", y, m), y == b.year ? "\(m) 月" : "\(y) 年 \(m) 月")
    }
}

/// 导出:按书 → 章,原文引成 `>`,批注跟在下面,出处一行。导出的是传进来的这些(即当前筛选结果)。
enum NotesExport {
    /// 章名(「第八章 · 上善若水」)与段的说法(「原文 · 第 1 段」)由调用方给。
    struct Labels {
        var book: (String) -> String
        var chapter: (Highlight) -> String
        var spot: (Highlight) -> String
    }

    private static func grouped(_ hs: [Highlight]) -> [(book: String, chapters: [(no: Int, items: [Highlight])])] {
        var order: [String] = []
        var byBook: [String: [Highlight]] = [:]
        for h in hs {
            if byBook[h.book] == nil { order.append(h.book) }
            byBook[h.book, default: []].append(h)
        }
        return order.map { b in
            let rows = byBook[b]!.sorted(by: NotesQuery.bookOrder)
            var chs: [(no: Int, items: [Highlight])] = []
            for h in rows {
                if chs.last?.no == h.no { chs[chs.count - 1].items.append(h) } else { chs.append((h.no, [h])) }
            }
            return (b, chs)
        }
    }

    static func markdown(_ hs: [Highlight], labels: Labels, scope: String, date: String) -> String {
        var out = "# 温故 · 札记\n\n"
        out += "\(date)导出 · \(scope) · \(hs.count) 条划线 · \(hs.filter(\.hasNote).count) 条批注\n\n"
        if hs.isEmpty { return out + "没有札记。\n" }
        for (b, chs) in grouped(hs) {
            out += "## 《\(labels.book(b))》\n\n"
            for (_, items) in chs {
                out += "### \(labels.chapter(items[0]))\n\n"
                for h in items {
                    out += h.text.split(separator: "\n", omittingEmptySubsequences: false).map { "> " + $0 }.joined(separator: "\n") + "\n\n"
                    if h.hasNote, let n = h.note { out += n + "\n\n" }
                    out += "<sub>\(labels.spot(h))</sub>\n\n"
                }
            }
        }
        return out
    }

    static func plain(_ hs: [Highlight], labels: Labels) -> String {
        grouped(hs).flatMap { b, chs in
            chs.flatMap { _, items in
                items.map { h in
                    var s = "《\(labels.book(b))》\(labels.chapter(h)) · \(labels.spot(h))\n「\(h.text)」"
                    if h.hasNote, let n = h.note { s += "\n批注\u{FF1A}" + n }
                    return s
                }
            }
        }.joined(separator: "\n\n")
    }
}
