import SwiftUI

// 背诵(读法包 G,docs/desk-reading-spec.md §2):选一组 `recite` → 一条一屏,原文遮住,轻点逐句显;
// 「会了 / 再来一遍」记在本机,进学习时长。不打分、不排名、不提醒。

// MARK: 一条

/// 背诵的一条。落点到段 / 句的一屏一条;落点只有章的,一整章(一整篇)是一条,长了按段分成几屏(pages,规格 §8.8 W5)。
struct ReciteCard: Identifiable, Hashable {
    /// 记录用的键:「章」「章.段」「章.段.句」。只由数据决定,换屏幕、换字号不变。
    var id: String
    var ch: Int
    var src: Src
    var title: String         // 出处:第八章 · 上善若水
    /// 一屏的原文与译文;整章一条的可能有几屏,其余都只有一屏。
    var pages: [Page]
    /// 数据里这一条的附注(课本篇目的「九年级上册」)。
    var note: String? = nil
    /// 旧版把长章切成几条时各条的键(「章.起-止」):这一章没有自己的记录时,照它们认「会了」没有(见 ReciteStore.rec)。
    var legacy: [String] = []
    struct Page: Hashable { var text: String; var trans: String? }

    init(id: String, ch: Int, src: Src, title: String, text: String, trans: String?) {
        self.id = id; self.ch = ch; self.src = src; self.title = title; pages = [Page(text: text, trans: trans)]
    }
    init(id: String, ch: Int, src: Src, title: String, pages: [Page], note: String?, legacy: [String]) {
        self.id = id; self.ch = ch; self.src = src; self.title = title; self.pages = pages; self.note = note; self.legacy = legacy
    }
    var text: String { pages.map(\.text).joined(separator: "\n") }
    var trans: String? { pages.first?.trans }
    /// 按句读切开的各句(含句末标点);两种遮法都按它一句一句显。多屏的取第一屏。
    var clauses: [String] { clauses(page: 0) }
    func clauses(page i: Int) -> [String] { pages.indices.contains(i) ? ReciteDeck.clauses(pages[i].text) : [] }
    var isPaged: Bool { pages.count > 1 }
}

enum ReciteDeck {
    /// 整章一条的上限(原文字数)。按手机标准字号一屏约放得下的量定一个固定值——
    /// 不随屏幕现算,否则同一条换台设备就成了别的键,「会了」的记录对不上。
    static let budget = 100
    /// 整章一条分屏时一屏的上限(原文字数;不在段中间分,一段太长的按句末另起一屏)。只管显示,不进记录的键。
    static let pageBudget = 120

    /// 一组的各条,照数据里的次序。坏落点(章段不存在、k 不在段里)跳过。
    static func cards(_ g: StudyPack.Recite, study: StudyPack, pack: BookPack, book: BookInfo) -> [ReciteCard] {
        let locs = g.items ?? g.set.flatMap { study.set($0)?.items.map(\.at) } ?? []
        var out: [ReciteCard] = []
        var seen = Set<String>()
        // 一首诗的各段都在这一组里(诗经「名篇三十首」按段列了 169 条):并成一条,背会的是这一首,计数与「会了没有」按首算
        let whole = wholePoems(locs, pack: pack)
        for (li, l) in locs.enumerated() {
            guard let c = pack.chapter(l.ch), l.ch > 0 else { continue }
            let head = c.numberedLabel(unit: book.unit, spaced: false)
            if let s = l.seg, l.k == nil, let poem = whole[l.ch]?.first(where: { $0.body.contains(s) }) {
                let key = "\(l.ch).\(poem.body.lowerBound)-\(poem.body.upperBound)"
                guard seen.insert(key).inserted else { continue }
                let name = c.segs[poem.title].o.trimmingCharacters(in: CharacterSet(charactersIn: "《》 "))
                out.append(ReciteCard(id: key, ch: c.no, src: c.src, title: c.title.isEmpty ? name : c.title + " · " + name,
                                      pages: pages(c, segs: Array(poem.body), verse: true), note: nil,
                                      legacy: poem.body.map { "\(l.ch).\($0)" }))
                continue
            }
            if let s = l.seg {
                guard let seg = c.segs[safe: s] else { continue }
                var text = seg.o, key = "\(l.ch).\(s)"
                if let k = l.k, !k.isEmpty {
                    guard seg.o.contains(k) else { continue }
                    text = k; key += ".\(k)"
                }
                if seen.insert(key).inserted { out.append(ReciteCard(id: key, ch: c.no, src: c.src, title: head, text: text, trans: seg.t)) }
                continue
            }
            // 整章(整篇):一条,背会的是这一整章;长的分几屏(规格 §8.8 W5「一条 = 一整篇」)。
            // 旧版按 budget 把长章切成几条各记各的,那些键留在 legacy 里,老记录照认
            let key = "\(l.ch)"
            guard seen.insert(key).inserted else { continue }
            let pieces = segGroups(c, limit: budget)
            let legacy = pieces.count > 1 ? pieces.map { "\(l.ch).\($0.first!)-\($0.last!)" } : []
            let note = g.items != nil ? g.note(at: li) : nil
            out.append(ReciteCard(id: key, ch: c.no, src: c.src, title: head, pages: pages(c, verse: book.isVerse(c)), note: note, legacy: legacy))
        }
        return out
    }

    /// 各章里「整首都在这组落点里」的诗:诗题段(kind title)下标与诗身的段区间(到下一诗题或章末)。
    /// 只有诗身每一段都以整段(不带 k)列在组里才算;只挑了几句名句的照旧一段一条。
    static func wholePoems(_ locs: [StudyPack.Loc], pack: BookPack) -> [Int: [(title: Int, body: ClosedRange<Int>)]] {
        var segsBy: [Int: Set<Int>] = [:]
        for l in locs where l.book == nil && l.k == nil { if let s = l.seg { segsBy[l.ch, default: []].insert(s) } }
        var out: [Int: [(title: Int, body: ClosedRange<Int>)]] = [:]
        for (ch, have) in segsBy {
            guard let c = pack.chapter(ch) else { continue }
            let titles = c.segs.indices.filter { c.segs[$0].kind == "title" }
            for (i, t) in titles.enumerated() {
                let end = (i + 1 < titles.count ? titles[i + 1] : c.segs.count) - 1
                guard end > t else { continue }
                let body = (t + 1)...end
                if body.allSatisfy(have.contains) { out[ch, default: []].append((t, body)) }
            }
        }
        return out
    }

    /// 一章的段按字数累加成组,到上限另起一组(不在段中间切,一段超长自成一组)。
    static func segGroups(_ c: Chapter, limit: Int) -> [[Int]] {
        var pieces: [[Int]] = [[]]
        var n = 0
        for (i, s) in c.segs.enumerated() {
            let len = s.o.count
            if n > 0 && n + len > limit { pieces.append([]); n = 0 }
            pieces[pieces.count - 1].append(i); n += len
        }
        return pieces.filter { !$0.isEmpty }
    }

    /// 整章一条的各屏:段按 pageBudget 成组;单独一段就超过一屏半的,按句末(。！？；)另起一屏,译文跟着段走(这一段的译文挂在它的最后一屏)。
    static func pages(_ c: Chapter, verse: Bool) -> [ReciteCard.Page] { pages(c, segs: Array(c.segs.indices), verse: verse) }

    /// 同上,只排这几段(一首诗的诗身)。
    static func pages(_ c: Chapter, segs idx: [Int], verse: Bool) -> [ReciteCard.Page] {
        var out: [ReciteCard.Page] = []
        var buf: [String] = [], tbuf: [String] = [], n = 0
        func flush() {
            guard !buf.isEmpty else { return }
            out.append(.init(text: buf.joined(separator: verse ? "\n" : ""), trans: tbuf.isEmpty ? nil : tbuf.joined()))
            buf = []; tbuf = []; n = 0
        }
        for s in idx.compactMap({ c.segs[safe: $0] }) {
            let len = s.o.count
            let t = (s.t ?? "").isEmpty ? nil : s.t
            if len > pageBudget * 4 / 3 {
                flush()
                let parts = sentenceChunks(s.o, limit: pageBudget)
                for (k, p) in parts.enumerated() { out.append(.init(text: p, trans: k == parts.count - 1 ? t : nil)) }
                continue
            }
            if n > 0 && n + len > pageBudget { flush() }
            buf.append(s.o); if let t { tbuf.append(t) }; n += len
        }
        flush()
        return out.isEmpty ? [.init(text: "", trans: nil)] : out
    }

    /// 一段长文按句末标点切成几块(块数 = 字数 ÷ limit 向上取整,各块大致等长;不在句中切;句末标点后紧跟的收引号随前一块)。
    static func sentenceChunks(_ o: String, limit: Int) -> [String] {
        let ends: Set<Character> = ["\u{3002}", "\u{FF01}", "\u{FF1F}", "\u{FF1B}"]
        // 切成几块就按几块均分(171 字切两块各八十来字,不切成 120 + 51)
        let n = max(1, Int((Double(o.count) / Double(limit)).rounded(.up)))
        let target = max(1, o.count / n)
        var out: [String] = [], cur = "", cut = false
        for ch in o {
            if cut && !closers.contains(ch) { if cur.count >= target { out.append(cur); cur = "" }; cut = false }
            cur.append(ch)
            if ends.contains(ch) { cut = true }
        }
        if !cur.isEmpty { if let last = out.last, cur.count < limit / 3 { out[out.count - 1] = last + cur } else { out.append(cur) } }
        return out
    }

    /// 断句的标点:句末与句中停顿(顿号不断——「居善地、心善渊」一类连举照一句背)。全角一律写转义(见 CLAUDE.md 数据规则 4)。
    private static let stops: Set<Character> = ["\u{FF0C}", "\u{3002}", "\u{FF1B}", "\u{FF1A}", "\u{FF1F}", "\u{FF01}", ",", ".", ";", ":", "?", "!", "\n"]
    /// 句末标点后面紧跟的收引号、收括号归上一句。
    static let closers: Set<Character> = ["\u{300D}", "\u{300F}", "\u{201D}", "\u{2019}", "\u{FF09}", ")", "\u{3011}"]

    /// 切句。另认两种没有逗号的行文(规格 §8.8 之后的补丁):
    /// ① 空白隔开的韵文句(信心铭「至道无难  唯嫌拣择」、坛经偈「佛法在世间 不离世间觉」):一段空白算一处停顿,空白随上一句;
    /// ② 全条没有逗号、拿顿号当逗号的(菜根谭后集「谭山林之乐者、未必真得山林之趣。」):有句末标点时,顿号算一处停顿。
    ///    有逗号的照旧不断顿号(「居善地、心善渊」一类连举照一句背)。
    static func clauses(_ s: String) -> [String] {
        let dun = dunAsComma(s)
        var out: [String] = []
        var cur = ""
        var cut = false
        for ch in s {
            if cut && !closers.contains(ch) && !ch.isWhitespace { if !cur.isEmpty { out.append(cur) }; cur = ""; cut = false }
            cur.append(ch)
            if stops.contains(ch) || (dun && ch == "\u{3001}") || (ch.isWhitespace && cur.contains { !$0.isWhitespace }) { cut = true }
        }
        if !cur.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { out.append(cur) }
        return out
    }
    /// 顿号当逗号用:全条没有逗号,有顿号,也有句末标点(。？！；),且每个顿号两边的一截都不短于四个字
    /// (「先明四轻、二重、一信」「伏久者、飞必高」这类连举不算)。
    static func dunAsComma(_ s: String) -> Bool {
        guard !s.contains("\u{FF0C}"), !s.contains(","), s.contains("\u{3001}"),
              s.contains(where: { $0 == "\u{3002}" || $0 == "\u{FF1F}" || $0 == "\u{FF01}" || $0 == "\u{FF1B}" }) else { return false }
        // 按一切标点切成截,记下每截后面是不是顿号
        var pieces: [(n: Int, dun: Bool)] = []
        var n = 0
        for c in s {
            if isMark(c) { if n > 0 || c == "\u{3001}" { pieces.append((n, c == "\u{3001}")) }; n = 0 } else { n += 1 }
        }
        if n > 0 { pieces.append((n, false)) }
        for (i, p) in pieces.enumerated() where p.dun {
            guard p.n >= 4, i + 1 < pieces.count, pieces[i + 1].n >= 4 else { return false }
        }
        return true
    }

    /// 标点、空白、符号:遮的时候照常显示,只遮字。
    static func isMark(_ c: Character) -> Bool { c.isPunctuation || c.isWhitespace || c.isSymbol }
}

// MARK: 本机记录

/// 背诵记录:每本书每组一份,键 `desk.recite.<书 id>|<组名>`,值是 {条键: Rec} 的 JSON。
/// 登录后随账号入云(键 drillRecs,见 DrillSync):mark 打脏标,云端来的经 merge 并入(缓存与 UserDefaults 一起改)。
@Observable @MainActor
final class ReciteStore {
    static let shared = ReciteStore()

    struct Rec: Codable, Hashable {
        var n = 0             // 点过几次「会了」
        var last: Double?     // 最近一次「会了」(Unix 秒)
        var again: Double?    // 最近一次「再来一遍」
        /// 现在算不算会:点过「会了」,且之后没再点「再来一遍」。
        var known: Bool { n > 0 && (again ?? 0) <= (last ?? 0) }
        /// 最近一次过这一条(会了或再来),排「最久没复习」用。
        var touched: Double { max(last ?? 0, again ?? 0) }
    }

    private var groups: [String: [String: Rec]] = [:]

    static func key(_ book: String, _ group: String) -> String { "desk.recite.\(book)|\(group)" }

    func recs(_ book: String, _ group: String) -> [String: Rec] { recs(key: Self.key(book, group)) }

    func recs(key k: String) -> [String: Rec] {
        if let g = groups[k] { return g }
        let g = UserDefaults.standard.data(forKey: k).flatMap { try? JSONDecoder().decode([String: Rec].self, from: $0) } ?? [:]
        groups[k] = g
        return g
    }

    func mark(_ book: String, _ group: String, card: String, known: Bool) {
        let k = Self.key(book, group)
        var g = recs(book, group)
        var r = g[card] ?? Rec()
        let now = Date().timeIntervalSince1970
        if known { r.n += 1; r.last = now } else { r.again = now }
        g[card] = r
        groups[k] = g
        if let d = try? JSONEncoder().encode(g) { UserDefaults.standard.set(d, forKey: k) }
        DrillSync.shared.changed(localKey: k, item: card)
    }

    /// 并入云端来的几条(DrillSync 调):缓存与 UserDefaults 一起改,界面跟着刷新。
    func merge(key k: String, _ incoming: [DrillSync.Remote]) {
        let m = DrillSync.merge(recs(key: k), incoming)
        guard m.changed else { return }
        groups[k] = m.recs
        if let d = try? JSONEncoder().encode(m.recs) { UserDefaults.standard.set(d, forKey: k) }
    }

    /// 「不并入」清掉本机记录后:内存缓存作废,下次从 UserDefaults 重读。
    func dropCache() { groups = [:] }

    /// 一条的记录:有自己键的用它;整章一条、本机只有旧版分条记录的(「章.起-止」),各条都会了才算会,最近一次过的时间取最晚那条。
    static func rec(_ c: ReciteCard, in r: [String: Rec]) -> Rec? {
        if let x = r[c.id] { return x }
        let olds = c.legacy.compactMap { r[$0] }
        guard !olds.isEmpty else { return nil }
        let t = olds.map(\.touched).max() ?? 0
        if olds.count == c.legacy.count, olds.allSatisfy(\.known) { return Rec(n: 1, last: t, again: nil) }
        return Rec(n: 0, last: nil, again: t)
    }

    /// 会了几条 / 共几条。
    func progress(_ book: String, _ group: String, cards: [ReciteCard]) -> (known: Int, total: Int) {
        let r = recs(book, group)
        return (cards.filter { Self.rec($0, in: r)?.known == true }.count, cards.count)
    }

    /// 这一轮的次序:没会的在前(没碰过的最先,其余按最久没过的),会了的按最久没复习的排后面。
    func order(_ book: String, _ group: String, cards: [ReciteCard]) -> [ReciteCard] {
        let r = recs(book, group)
        let pending = cards.filter { Self.rec($0, in: r)?.known != true }
        let known = cards.filter { Self.rec($0, in: r)?.known == true }
        func byAge(_ xs: [ReciteCard]) -> [ReciteCard] {
            xs.enumerated().sorted { a, b in
                let ta = Self.rec(a.element, in: r)?.touched ?? 0, tb = Self.rec(b.element, in: r)?.touched ?? 0
                return ta != tb ? ta < tb : a.offset < b.offset
            }.map(\.element)
        }
        return byAge(pending) + byAge(known)
    }
}

// MARK: 入口

/// 打开背诵:哪一组(nil = 先选),先出哪一章的那一条(阅读页「背这一章」)。
struct ReciteTarget: Identifiable {
    let id = UUID()
    var book: BookInfo
    var pack: BookPack
    var group: Int?
    var chapter: Int?

    /// 阅读页的「背这一章」:有以整章为落点、包含这一章的组才给。
    @MainActor static func forChapter(_ no: Int, book: BookInfo, pack: BookPack) -> ReciteTarget? {
        guard let s = StudyStore.pack(book.id),
              let g = s.recite.firstIndex(where: { r in (r.items ?? []).contains { $0.ch == no && $0.seg == nil } }) else { return nil }
        return ReciteTarget(book: book, pack: pack, group: g, chapter: no)
    }
}

/// 书首页上的「背诵」一块:每组一行进度,点了进背诵。读法包里没有 recite 就不出。
/// 读法包点名了自测(quiz)的书,这一块改成「背诵与自测」:上面各背诵组(带进度,点一组直接进),下面一节「自测」列点名的题型(共 N 题)。
struct ReciteEntry: View {
    let book: BookInfo
    let pack: BookPack
    /// 进背诵:nil = 先选组
    var open: (Int?) -> Void
    /// 进第几种自测;nil = 不出自测一节
    var quiz: ((Int) -> Void)? = nil
    private var store: ReciteStore { .shared }

    var body: some View {
        if let s = StudyStore.pack(book.id), !s.recite.isEmpty || !s.quiz.isEmpty {
            let rows = s.recite.map { g in (g.title, store.progress(book.id, g.title, cards: ReciteDeck.cards(g, study: s, pack: pack, book: book))) }
            if let quiz, !s.quiz.isEmpty {
                combined(s, rows: rows, quiz: quiz)
            } else if !s.recite.isEmpty {
                Button { open(nil) } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "text.quote").font(Fonts.sys(16, weight: .medium)).foregroundStyle(book.theme.accentColor).frame(width: 22)
                        VStack(alignment: .leading, spacing: 3) {
                            Text("背诵").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                            Text(rows.map { "\($0.0) \($0.1.known) / \($0.1.total)" }.joined(separator: " · "))
                                .font(Fonts.sys(12.5)).foregroundStyle(Ink.soft).lineLimit(2)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(Ink.faint)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 13)
                    .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
                    .contentShape(RoundedRectangle(cornerRadius: 14))
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("背诵，" + rows.map { "\($0.0)，会了 \($0.1.known) 条，共 \($0.1.total) 条" }.joined(separator: ";"))
                .accessibilityAddTraits(.isButton)
            }
        }
    }

    private func combined(_ s: StudyPack, rows: [(String, (known: Int, total: Int))], quiz: @escaping (Int) -> Void) -> some View {
        let accent = book.theme.accentColor
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 10) {
                Image(systemName: "text.quote").font(Fonts.sys(16, weight: .medium)).foregroundStyle(accent).frame(width: 22)
                Text("背诵与自测").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                Spacer(minLength: 0)
                Text("记录只在本机").font(Fonts.sys(11.5)).foregroundStyle(Ink.faint)
            }
            .padding(.bottom, 6)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            .accessibilityIdentifier("背诵与自测")
            ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                Rectangle().fill(Ink.line).frame(height: 0.5)
                row(title: r.0, sub: "会了 \(r.1.known) / \(r.1.total)", icon: nil, value: r.1.total > 0 ? Double(r.1.known) / Double(r.1.total) : 0) { open(i) }
                    .accessibilityLabel("背诵 · \(r.0)，会了 \(r.1.known) 条，共 \(r.1.total) 条")
            }
            Text("自测").font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(accent)
                .padding(.top, rows.isEmpty ? 4 : 16).padding(.bottom, 6)
                .accessibilityAddTraits(.isHeader)
            ForEach(Array(s.quiz.enumerated()), id: \.offset) { i, q in
                let n = QuizCount.of(book, pack: pack, q, study: s)
                Rectangle().fill(Ink.line).frame(height: 0.5)
                row(title: q.title ?? q.kind, sub: n > 0 ? "共 \(n) 题" : "这本书出不了这种题", icon: Self.icon(q.kind), value: nil) { quiz(i) }
                    .disabled(n == 0)
                    .accessibilityLabel("自测 · \(q.title ?? q.kind)," + (n > 0 ? "共 \(n) 题" : "出不了题"))
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 13)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
    }

    static func icon(_ kind: String) -> String {
        switch QuizKind(rawValue: kind) {
        case .nextLine: return "text.append"
        case .whoSaid: return "person.wave.2"
        case .listRecall: return "list.number"
        case .chengyuSource: return "character.book.closed"
        case .guaName: return "square.grid.3x2"
        case .whom: return "bubble.left.and.bubble.right"
        case .mingli: return "checklist"
        case nil: return "questionmark.circle"
        }
    }

    private func row(title: String, sub: String, icon: String?, value: Double?, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                if let icon {
                    Image(systemName: icon).font(Fonts.sys(14, weight: .medium)).foregroundStyle(book.theme.accentColor).frame(width: 22)
                }
                VStack(alignment: .leading, spacing: 5) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(title).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                        Spacer(minLength: 6)
                        Text(sub).font(Fonts.sys(12.5)).foregroundStyle(Ink.soft)
                    }
                    if let value { ProgressBar(value: value, tint: book.theme.accentColor) }
                }
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.vertical, 11)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 背诵页

/// 两种遮法。
enum ReciteMode: String, CaseIterable, Identifiable {
    case first, prev
    static let key = "desk.recite.mode"
    var id: String { rawValue }
    var label: String { self == .first ? "只留首字" : "留上句" }
    /// 一进来显出几句:留上句先给第一句作引子。
    func initial(_ n: Int) -> Int { self == .prev ? min(1, max(n - 1, 0)) : 0 }
}

struct ReciteScreen: View {
    let target: ReciteTarget
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @Environment(\.horizontalSizeClass) private var hSize
    @AppStorage(TextSize.key) private var textSize = TextSize.standard.rawValue
    @AppStorage(ReciteMode.key) private var modeRaw = ReciteMode.first.rawValue

    @State private var group: Int?
    @State private var queue: [ReciteCard] = []
    @State private var total = 0
    @State private var done = 0             // 这一轮点过「会了」的条数
    @State private var revealed = 0
    /// 整章一条分了几屏的(规格 §8.8 W5):正背到第几屏。换条、再过一遍都回第一屏。
    @State private var page = 0
    @State private var showTrans = false
    @State private var drag: CGFloat = 0
    /// 背诵也是学习:计时记在这一条所在的那一章(口径同阅读页,见 ReadClock)。
    @State private var clock = ReadClock()

    private var book: BookInfo { target.book }
    private var theme: BookTheme { book.theme }
    private var study: StudyPack? { StudyStore.pack(book.id) }
    private var mode: ReciteMode { ReciteMode(rawValue: modeRaw) ?? .first }
    private var card: ReciteCard? { queue.first }

    init(target: ReciteTarget) {
        self.target = target
        let n = StudyStore.pack(target.book.id)?.recite.count ?? 0
        _group = State(initialValue: target.group ?? (n == 1 ? 0 : nil))
    }

    var body: some View {
        ZStack {
            theme.paperColor.ignoresSafeArea()
            LinearGradient(colors: [theme.accentColor.opacity(0.12), .clear], startPoint: .top, endPoint: .center)
                .ignoresSafeArea().accessibilityHidden(true)
            VStack(spacing: 0) {
                topBar
                if let g = group, let s = study, s.recite.indices.contains(g) {
                    if let c = card { session(c) } else { finished(s.recite[g]) }
                } else if let s = study {
                    picker(s)
                } else {
                    Spacer()
                    Text("这本书还没有背诵的篇目").font(Fonts.song(17)).foregroundStyle(Ink.soft)
                    Spacer()
                }
            }
        }
        .onAppear { if group != nil && queue.isEmpty { begin() } }
        .onChange(of: group) { _, _ in begin() }
        .onChange(of: card?.id) { _, _ in startClock() }
        .onChange(of: phase) { _, p in if p == .active { startClock() } else { clock.settle() } }
        .onDisappear { clock.stop() }
        #if DEBUG
        .onAppear { debugSetup() }
        #endif
    }

    // MARK: 顶栏

    private var topBar: some View {
        HStack(spacing: 10) {
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(Fonts.sys(15, weight: .semibold)).frame(width: 38, height: 38)
                    .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Circle())
            }
            .accessibilityLabel("关闭背诵")
            if group != nil, (study?.recite.count ?? 0) > 1 {
                Button { clock.settle(); group = nil } label: {
                    Text("换一组").font(Fonts.sys(14, weight: .semibold)).padding(.horizontal, 12).frame(height: 38)
                        .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Capsule())
                }
                .accessibilityLabel("换一组背诵")
            }
            Spacer()
            if group != nil, card != nil {
                Menu {
                    Picker("遮法", selection: Binding(get: { modeRaw }, set: { modeRaw = $0; resetReveal() })) {
                        ForEach(ReciteMode.allCases) { m in Text(m.label).tag(m.rawValue) }
                    }
                    .pickerStyle(.inline)
                } label: {
                    Label(mode.label, systemImage: "eye.slash").font(Fonts.sys(14, weight: .semibold))
                        .padding(.horizontal, 12).frame(height: 38)
                        .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Capsule())
                }
                .accessibilityLabel("遮法：\(mode.label)")
                .accessibilityHint("可换成\(mode == .first ? ReciteMode.prev.label : ReciteMode.first.label)")
            }
        }
        .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 6)
    }

    // MARK: 选组

    private func picker(_ s: StudyPack) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("背诵").font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text)
                Text("《\(book.title)》· 选一组").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                ForEach(Array(s.recite.enumerated()), id: \.offset) { i, g in
                    let p = ReciteStore.shared.progress(book.id, g.title, cards: ReciteDeck.cards(g, study: s, pack: target.pack, book: book))
                    Button { group = i } label: {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(alignment: .firstTextBaseline) {
                                Text(g.title).font(Fonts.song(20, bold: true)).foregroundStyle(Ink.text)
                                Spacer()
                                Text("\(p.known) / \(p.total)").font(Fonts.num(15)).foregroundStyle(p.total > 0 && p.known == p.total ? theme.accentColor : Ink.soft)
                            }
                            ProgressBar(value: p.total == 0 ? 0 : Double(p.known) / Double(p.total), tint: theme.accentColor)
                        }
                        .padding(16)
                        .background(Ink.card, in: RoundedRectangle(cornerRadius: 16))
                        .contentShape(RoundedRectangle(cornerRadius: 16))
                    }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(g.title)，会了 \(p.known) 条，共 \(p.total) 条")
                    .accessibilityAddTraits(.isButton)
                }
                Text("记录只存在这台设备上。").font(Fonts.sys(12)).foregroundStyle(Ink.faint).padding(.top, 4)
            }
            .padding(.horizontal, 22).padding(.top, 12)
            .frame(maxWidth: 640).frame(maxWidth: .infinity)
        }
    }

    // MARK: 一条一屏

    private func session(_ c: ReciteCard) -> some View {
        let pg = c.pages.indices.contains(page) ? page : 0
        let cl = c.clauses(page: pg)
        let all = revealed >= cl.count
        let trans = c.pages[pg].trans
        return GeometryReader { geo in
            let auto = min(34, max(22, floor(geo.size.width / 22)))        // 同阅读页的自适应字号
            let font = floor(auto * 1.08 * TextSize.of(textSize).scale)
            VStack(spacing: 0) {
                HStack(alignment: .firstTextBaseline) {
                    Text(c.title).font(Fonts.song(15)).foregroundStyle(Ink.soft).lineLimit(1)
                    if let n = c.note, !n.isEmpty { Text(n).font(Fonts.sys(12)).foregroundStyle(theme.accentColor).lineLimit(1) }
                    Spacer()
                    Text("还剩 \(queue.count) 条 · 共 \(total)").font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                }
                .accessibilityElement(children: .combine)
                .padding(.bottom, c.isPaged ? 8 : 14)
                if c.isPaged { pageBar(c, page: pg).padding(.bottom, 10) }
                TopThirdScroll {
                    VStack(alignment: .leading, spacing: 18) {
                        masked(cl, font: font)
                            .lineSpacing(font * 0.62)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(Rectangle())
                            .onTapGesture { revealNext(cl.count, card: c) }
                            .accessibilityElement(children: .ignore)
                            .accessibilityLabel(spoken(cl))
                            .accessibilityHint(all ? (pg < c.pages.count - 1 ? "轻点翻到下一屏" : "") : "轻点显出下一句")
                            .accessibilityAddTraits(all && pg == c.pages.count - 1 ? [] : .isButton)
                            .accessibilityAction { revealNext(cl.count, card: c) }
                        if showTrans, let t = trans {
                            HStack(alignment: .top, spacing: 10) {
                                RoundedRectangle(cornerRadius: 1.5).fill(theme.accent2Color.opacity(0.7)).frame(width: 3)
                                Text(t).font(Font(Fonts.uiSong(max(15, font * 0.66)) as CTFont)).foregroundStyle(Ink.soft)
                                    .lineSpacing(5).fixedSize(horizontal: false, vertical: true)
                            }
                            .accessibilityElement(children: .combine)
                            .accessibilityLabel("译文：" + t)
                        }
                    }
                    .padding(.vertical, 8)
                }
                aids(c, page: pg, all: all, count: cl.count)
                answerButtons
            }
            .padding(.horizontal, geo.size.width > 600 ? 48 : 26)
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
            .padding(.bottom, 8)
            .offset(x: drag)
            .rotationEffect(.degrees(Double(drag) / 60))
            .gesture(DragGesture(minimumDistance: 24)
                .onChanged { v in
                    guard DeskGesture.cardSwipe.isOn, abs(v.translation.width) > abs(v.translation.height) else { return }
                    // 滑过界那一下轻震(同温习卡,docs/desk-gestures.md)
                    if (abs(drag) > 90) != (abs(v.translation.width) > 90), abs(v.translation.width) > 90 { GestureHaptics.armed() }
                    drag = v.translation.width
                }
                .onEnded { v in
                    let w = v.translation.width
                    if DeskGesture.cardSwipe.isOn { if w > 90 { answer(known: true) } else if w < -90 { answer(known: false) } }
                    withAnimation(.spring(duration: 0.3)) { drag = 0 }
                })
        }
        .id(c.id)
        .transition(.opacity)
    }

    /// 正文:显出的句照常;没显出的按遮法遮——只留首字的留每句第一个字,留上句的整句遮;标点都留着。
    /// 遮住的字照原样排、字色透明、底下一块淡色,所以版面不跳、句子多长一眼看得出。
    private func masked(_ cl: [String], font: CGFloat) -> Text {
        var a = AttributedString()
        let block = theme.accentColor.opacity(0.13)
        for (i, s) in cl.enumerated() {
            if i < revealed {
                var t = AttributedString(s); t.foregroundColor = Ink.text; a += t
                continue
            }
            var first = mode == .first
            for (j, ch) in s.enumerated() {
                var t = AttributedString(String(ch))
                if ReciteDeck.isMark(ch) { t.foregroundColor = Ink.faint }
                else if first { t.foregroundColor = theme.accentColor; first = false }
                else {
                    t.foregroundColor = .clear; t.backgroundColor = block
                    // 字与字之间留一丝缝,遮块一个字一格,不糊成一条。缝两边夹「词连接符」(U+2060):一句遮着的字不在缝上折行,
                    // 也不在字与字之间折(折在句与句之间);此前「治□」在行尾、「□□。」掉到下一行(走查:司马法、孙子、素问)
                    if j > 0 { var gap = AttributedString("\u{2060}\u{200A}\u{2060}"); gap.foregroundColor = .clear; a += gap }
                }
                a += t
            }
        }
        return Text(a).font(Font(Fonts.uiSong(font) as CTFont))
    }

    /// 给读屏念的:遮住的字不念原文,只念「已遮住」(只留首字的念出首字)。
    private func spoken(_ cl: [String]) -> String {
        cl.enumerated().map { i, s in
            if i < revealed { return s }
            if mode == .first, let f = s.first(where: { !ReciteDeck.isMark($0) }) { return "\(f)……，已遮住" }
            return "已遮住"
        }.joined(separator: " ")
    }

    /// 正文下面一行:看译文 · 显出下一句 / 再遮上。
    private func aids(_ c: ReciteCard, page pg: Int, all: Bool, count: Int) -> some View {
        HStack(spacing: 10) {
            if c.pages[pg].trans != nil {
                Button { clock.touch(); withAnimation(.easeOut(duration: 0.2)) { showTrans.toggle() } } label: {
                    chip(showTrans ? "收起译文" : "看译文", icon: "text.alignleft")
                }
                .accessibilityLabel(showTrans ? "收起译文" : "看译文")
            }
            Spacer()
            if all {
                Button { resetReveal() } label: { chip("再遮上", icon: "eye.slash") }
                    .accessibilityLabel("再遮上")
                // 整篇一条:这一屏显完了,接着背下一屏
                if pg < c.pages.count - 1 {
                    Button { turn(to: pg + 1) } label: { chip("下一屏", icon: "chevron.right") }
                        .accessibilityLabel("下一屏，第 \(pg + 2) 屏，共 \(c.pages.count) 屏")
                }
            } else {
                Button { revealNext(count, card: c) } label: { chip("显出下一句", icon: "eye") }
                    .accessibilityLabel("显出下一句")
            }
        }
        .padding(.vertical, 10)
    }

    /// 整篇一条的分屏条:「第 2 / 7 屏」+ 一排小点(读过的屏实心),左右两个箭头;点点也能跳。
    private func pageBar(_ c: ReciteCard, page pg: Int) -> some View {
        let n = c.pages.count
        return HStack(spacing: 10) {
            Button { turn(to: pg - 1) } label: {
                Image(systemName: "chevron.left").font(Fonts.sys(13, weight: .bold)).frame(width: 32, height: 32).contentShape(Rectangle())
            }
            .buttonStyle(.plain).foregroundStyle(pg > 0 ? theme.accentColor : Ink.faint).disabled(pg == 0)
            .accessibilityLabel("上一屏")
            Text("整篇 · 第 \(pg + 1) / \(n) 屏").font(Fonts.sys(12.5, weight: .semibold)).foregroundStyle(Ink.soft).fixedSize()
            HStack(spacing: 4) {
                ForEach(0..<n, id: \.self) { i in
                    Capsule().fill(i == pg ? theme.accentColor : theme.accentColor.opacity(i < pg ? 0.45 : 0.15))
                        .frame(width: i == pg ? 14 : 6, height: 6)
                        .onTapGesture { turn(to: i) }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .clipped()
            .accessibilityHidden(true)
            Button { turn(to: pg + 1) } label: {
                Image(systemName: "chevron.right").font(Fonts.sys(13, weight: .bold)).frame(width: 32, height: 32).contentShape(Rectangle())
            }
            .buttonStyle(.plain).foregroundStyle(pg < n - 1 ? theme.accentColor : Ink.faint).disabled(pg >= n - 1)
            .accessibilityLabel("下一屏")
        }
        .accessibilityElement(children: .contain)
    }

    /// 换到第 i 屏:遮回去,从这一屏第一句起。
    private func turn(to i: Int) {
        guard let c = card, c.pages.indices.contains(i) else { return }
        clock.touch()
        withAnimation(.easeOut(duration: 0.2)) {
            page = i
            showTrans = false
            revealed = mode.initial(c.clauses(page: i).count)
        }
    }

    private func chip(_ s: String, icon: String) -> some View {
        Label(s, systemImage: icon).font(Fonts.sys(13.5, weight: .medium))
            .padding(.horizontal, 12).padding(.vertical, 8)
            .foregroundStyle(Ink.soft)
            .background(Ink.line.opacity(0.6), in: Capsule())
    }

    /// 底部两个钮:再来一遍(左滑)· 会了(右滑)。
    private var answerButtons: some View {
        HStack(spacing: 12) {
            Button { answer(known: false) } label: {
                Label("再来一遍", systemImage: "arrow.counterclockwise").font(Fonts.song(17, bold: true))
                    .frame(maxWidth: .infinity).padding(.vertical, 14)
                    .foregroundStyle(theme.accentColor)
                    .background(theme.accentColor.opacity(0.1), in: RoundedRectangle(cornerRadius: 14))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("再来一遍")
            .accessibilityHint("这一条放到这一轮后面再背；也可以左滑")
            Button { answer(known: true) } label: {
                Label("会了", systemImage: "checkmark").font(Fonts.song(17, bold: true))
                    .frame(maxWidth: .infinity).padding(.vertical, 14)
                    .foregroundStyle(.white)
                    .background(theme.accentColor, in: RoundedRectangle(cornerRadius: 14))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("会了")
            .accessibilityHint("记下这一条，换下一条；也可以右滑")
        }
    }

    // MARK: 一组过完

    private func finished(_ g: StudyPack.Recite) -> some View {
        let cards = study.map { ReciteDeck.cards(g, study: $0, pack: target.pack, book: book) } ?? []
        let p = ReciteStore.shared.progress(book.id, g.title, cards: cards)
        return VStack(spacing: 16) {
            Spacer()
            Image(systemName: "checkmark.seal").font(Fonts.sys(40, weight: .light)).foregroundStyle(theme.accentColor).accessibilityHidden(true)
            Text(cards.isEmpty ? "这一组没有能背的条目" : "这一轮过完了").font(Fonts.song(22, bold: true)).foregroundStyle(Ink.text)
            if !cards.isEmpty {
                Text("「\(g.title)」会了 \(p.known) 条，共 \(p.total) 条").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                Button { begin() } label: {
                    Text("再过一遍").font(Fonts.song(17, bold: true)).padding(.horizontal, 28).padding(.vertical, 12)
                        .foregroundStyle(.white).background(theme.accentColor, in: Capsule())
                }
                .buttonStyle(.plain)
            }
            Button("返回") { dismiss() }.font(Fonts.sys(15, weight: .medium)).foregroundStyle(Ink.soft)
            Spacer()
        }
        .frame(maxWidth: .infinity)
        .padding(22)
    }

    // MARK: 动作

    /// 进一组:排好这一轮(没会的、最久没复习的先出);从阅读页来的,那一章的条排最前。
    private func begin() {
        guard let g = group, let s = study, s.recite.indices.contains(g) else { queue = []; return }
        let r = s.recite[g]
        let cards = ReciteDeck.cards(r, study: s, pack: target.pack, book: book)
        var q = ReciteStore.shared.order(book.id, r.title, cards: cards)
        if let ch = target.chapter, target.group == g {
            let mine = q.filter { $0.ch == ch }.sorted { cards.firstIndex(of: $0)! < cards.firstIndex(of: $1)! }
            q = mine + q.filter { $0.ch != ch }
        }
        queue = q
        total = cards.count
        done = 0
        page = 0
        resetReveal()
        startClock()
    }

    private func answer(known: Bool) {
        guard let g = group, let s = study, let c = card else { return }
        clock.touch()
        UIImpactFeedbackGenerator(style: known ? .soft : .light).impactOccurred()
        ReciteStore.shared.mark(book.id, s.recite[g].title, card: c.id, known: known)
        withAnimation(.easeInOut(duration: 0.22)) {
            queue.removeFirst()
            if known { done += 1 } else if !queue.isEmpty { queue.append(c) }   // 再来:放到这一轮最后;只剩它一条就下一轮
            showTrans = false
            page = 0
            resetReveal()
        }
    }

    /// 轻点:显出下一句;这一屏显完了、后面还有屏的,翻到下一屏。
    private func revealNext(_ n: Int, card c: ReciteCard? = nil) {
        clock.touch()
        guard revealed < n else {
            if let c, page < c.pages.count - 1 { turn(to: page + 1) }
            return
        }
        withAnimation(.easeOut(duration: 0.18)) { revealed += 1 }
    }

    private func resetReveal() {
        clock.touch()
        revealed = mode.initial(card?.clauses(page: page).count ?? 0)
    }

    private func startClock() {
        guard phase == .active, let c = card else { clock.settle(); return }
        clock.start(c.src)
    }

    #if DEBUG
    /// DESK_RECITE_MODE=first|prev 选遮法;DESK_RECITE_PAGE=p 整篇一条直接到第 p 屏;DESK_RECITE_REVEAL=n 一进来就显出 n 句(-1 全显);DESK_RECITE_TRANS=1 展开译文。出样张用。
    private func debugSetup() {
        let env = ProcessInfo.processInfo.environment
        if let m = env["DESK_RECITE_MODE"], ReciteMode(rawValue: m) != nil { modeRaw = m }
        DispatchQueue.main.async {
            if group != nil && queue.isEmpty { begin() } else { resetReveal() }
            if let p = env["DESK_RECITE_PAGE"].flatMap(Int.init), card?.pages.indices.contains(p) == true { page = p; resetReveal() }      // 整篇一条:直接到第 p 屏(0 起)
            if let r = env["DESK_RECITE_REVEAL"].flatMap(Int.init) { revealed = r < 0 ? (card?.clauses(page: page).count ?? 0) : r }
            if env["DESK_RECITE_TRANS"] == "1" { showTrans = true }
        }
    }
    #endif
}

/// 细进度条(选组页)。
private struct ProgressBar: View {
    var value: Double
    var tint: Color
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Ink.line)
                Capsule().fill(tint).frame(width: max(0, min(1, value)) * g.size.width)
            }
        }
        .frame(height: 4)
        .accessibilityHidden(true)
    }
}
