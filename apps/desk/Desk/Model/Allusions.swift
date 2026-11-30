import Foundation

// 出典层(规格 docs/desk-reading-spec.md §6.4b `allusions`、§6.7):组包里的典故。
// 一条典故 = 名字 + 出处(书名篇名)+ 出处在书桌里的落点(at,有就给原文)或一段转述(story,出处不在书桌里的才写)
// + 书桌里用到它的各处(uses)。阅读页上不另加记号:点开一条注,这一处若是某条典故的用处,详注顶上多一条「典故 · 某某 ›」。
// 解码宽容:缺键当没有;没有名字的整条丢掉;不带 book 的落点、不带 book 的用处丢掉(组包不属于某一本,落点一律带 book)。

extension BasePack {
    struct Allusion: Decodable, Hashable {
        var name: String
        /// 出处的写法照数据(「《庄子 · 盗跖》」);可缺。
        var from: String
        /// 出处在书桌里的那一段(带 book)。
        var at: Loc?
        /// 出处不在书桌里时的转述(两三段)。
        var story: [String]
        /// 用到它的各处(一律带 book)。
        var uses: [Loc]

        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            name = ((try? c.decode(String.self, forKey: .name)) ?? "").trimmingCharacters(in: .whitespaces)
            guard !name.isEmpty else { throw DecodingError.dataCorruptedError(forKey: .name, in: c, debugDescription: "没有名字") }
            from = ((try? c.decode(String.self, forKey: .from)) ?? "").trimmingCharacters(in: .whitespaces)
            at = (try? c.decode(Loc.self, forKey: .at)).flatMap { Self.hasBook($0) ? $0 : nil }
            story = ((try? c.decode([StudyPack.Lenient<String>].self, forKey: .story))?.compactMap(\.value) ?? [])
                .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
            uses = ((try? c.decode([StudyPack.Lenient<Loc>].self, forKey: .uses))?.compactMap(\.value) ?? []).filter(Self.hasBook)
        }
        init(name: String, from: String = "", at: Loc? = nil, story: [String] = [], uses: [Loc] = []) {
            self.name = name; self.from = from; self.at = at; self.story = story; self.uses = uses
        }
        private enum K: String, CodingKey { case name, from, at, story, uses }
        private static func hasBook(_ l: Loc) -> Bool { !(l.book ?? "").isEmpty }

        /// 出处那本书(分节用):「《诗经 · 大雅·既醉》」→ 诗经;「《易传》」→ 易传;没写出处的 nil。
        var work: String? {
            var s = Substring(from)
            if s.hasPrefix("《") { s = s.dropFirst() }
            let end = s.firstIndex { $0 == "·" || $0 == "》" || $0 == "〉" } ?? s.endIndex
            let w = s[..<end].trimmingCharacters(in: .whitespaces)
            return w.isEmpty ? nil : w
        }
        /// 卡上那一行:「出自《庄子 · 盗跖》」。
        var fromLine: String? { from.isEmpty ? nil : "出自" + from }
    }

    var hasAllusions: Bool { !allusions.isEmpty }

    /// 反查表:书 → 「章:段」→ 各处(按典故 id 排)。不带段、不带 k 的用处不进(认不出是哪一条注)。
    static func makeUsesIndex(_ all: [String: Allusion]) -> [String: [String: [(id: String, k: String)]]] {
        var out: [String: [String: [(id: String, k: String)]]] = [:]
        for (id, a) in all.sorted(by: { $0.key < $1.key }) {
            for u in a.uses {
                guard let b = u.book, let seg = u.seg, let k = u.k?.trimmingCharacters(in: .whitespaces), !k.isEmpty else { continue }
                out[b, default: [:]]["\(u.ch):\(seg)", default: []].append((id, k))
            }
        }
        return out
    }

    /// 注的词与某处用处的 k 认不认作同一处:相同;或一个是另一个的子串、且短的那个至少有两个字(只数字,不数标点)。
    static func allusionKeyMatches(_ a: String, _ b: String) -> Bool {
        let a = a.trimmingCharacters(in: .whitespaces), b = b.trimmingCharacters(in: .whitespaces)
        guard !a.isEmpty, !b.isEmpty else { return false }
        if a == b { return true }
        let (short, long) = a.count <= b.count ? (a, b) : (b, a)
        return long.contains(short) && short.filter { $0.isLetter || $0.isNumber }.count >= 2
    }

    /// 这一处(书、章、段、注的词)是哪几条典故的用处:k 相同的在前,子串相合的在后,各按 id;不重复。
    func allusions(book: String, ch: Int, seg: Int, k: String) -> [String] {
        guard let rows = usesIndex[book]?["\(ch):\(seg)"] else { return [] }
        var out: [String] = []
        for r in rows where r.k == k.trimmingCharacters(in: .whitespaces) && !out.contains(r.id) { out.append(r.id) }
        for r in rows where Self.allusionKeyMatches(r.k, k) && !out.contains(r.id) { out.append(r.id) }
        return out.filter { allusions[$0] != nil }
    }

    /// 一条典故的某处用处是不是「这里」(同书同章同段,k 相合;here 没带 k 的同段即算)。
    static func isHere(_ u: Loc, _ here: Loc?) -> Bool {
        guard let here, u.book == here.book, u.ch == here.ch, u.seg == here.seg else { return false }
        guard let hk = here.k, !hk.isEmpty else { return true }
        return allusionKeyMatches(u.k ?? "", hk)
    }

    /// 这本书里用到的典故:id → 这本书里有几处。
    func allusionCounts(in book: String) -> [String: Int] {
        var out: [String: Int] = [:]
        for (id, a) in allusions {
            let n = a.uses.filter { $0.book == book }.count
            if n > 0 { out[id] = n }
        }
        return out
    }

    /// 典故列表的排法:按出处的书分节(默认)· 按在这本书里第一次出现的篇章分节。
    enum AllusionSort: String, CaseIterable { case source = "按出处", chapter = "按篇章" }

    struct AllusionSection: Equatable {
        /// 节名(出处书名 · 「其他各书」· 章题)
        var title: String
        var ids: [String]
    }
    /// 只出一条的出处收进这一节,排在最后。
    static let otherWorks = "其他各书"

    /// 这本书的典故列表:按名字(与出处)筛,再分节。
    /// 按出处:用到两条以上的出处书各一节(条数多的在前,同数按拼音),只一条的收进「其他各书」(这一判断看筛之前);
    /// 按篇章:按这本书里第一次用到它的章分节(章序),节名由调用处给。节内一律按名字的拼音。
    func allusionSections(book: String, query: String = "", sort: AllusionSort = .source, chapterName: (Int) -> String = { "第 \($0) 章" }) -> [AllusionSection] {
        let counts = allusionCounts(in: book)
        let q = query.trimmingCharacters(in: .whitespaces)
        let byName: (String, String) -> Bool = { a, b in
            let pa = Self.pinyin(allusions[a]?.name ?? a), pb = Self.pinyin(allusions[b]?.name ?? b)
            return pa != pb ? pa < pb : a < b
        }
        let shown = counts.keys.filter { id in
            guard !q.isEmpty, let a = allusions[id] else { return true }
            return a.name.contains(q) || a.from.contains(q)
        }
        switch sort {
        case .source:
            var perWork: [String: Int] = [:]
            for id in counts.keys { perWork[allusions[id]?.work ?? Self.otherWorks, default: 0] += 1 }
            var groups: [String: [String]] = [:]
            for id in shown {
                let w = allusions[id]?.work ?? Self.otherWorks
                groups[(perWork[w] ?? 0) >= 2 ? w : Self.otherWorks, default: []].append(id)
            }
            let titles = groups.keys.filter { $0 != Self.otherWorks }.sorted { a, b in
                let na = perWork[a] ?? 0, nb = perWork[b] ?? 0
                return na != nb ? na > nb : Self.pinyin(a) < Self.pinyin(b)
            } + (groups[Self.otherWorks] == nil ? [] : [Self.otherWorks])
            return titles.map { AllusionSection(title: $0, ids: groups[$0]!.sorted(by: byName)) }
        case .chapter:
            func first(_ id: String) -> (Int, Int) {
                (allusions[id]?.uses ?? []).filter { $0.book == book }.map { ($0.ch, $0.seg ?? 0) }.min { $0 < $1 } ?? (Int.max, 0)
            }
            var groups: [Int: [String]] = [:]
            for id in shown { groups[first(id).0, default: []].append(id) }
            return groups.keys.sorted().map { ch in
                AllusionSection(title: chapterName(ch), ids: groups[ch]!.sorted { a, b in
                    let fa = first(a), fb = first(b)
                    return fa != fb ? fa < fb : byName(a, b)
                })
            }
        }
    }

    /// 「用到它的地方」:按书分组(正读的这本在前,别的书按书 id),组内按章、段排。
    func allusionUses(_ id: String, current book: String) -> [(book: String, uses: [Loc])] {
        guard let a = allusions[id] else { return [] }
        var groups: [String: [Loc]] = [:]
        for u in a.uses { groups[u.book ?? "", default: []].append(u) }
        let books = groups.keys.sorted { x, y in x == book ? true : y == book ? false : x < y }
        return books.map { b in (b, groups[b]!.sorted { ($0.ch, $0.seg ?? -1) < ($1.ch, $1.seg ?? -1) }) }
    }
}
