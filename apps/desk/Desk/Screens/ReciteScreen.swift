import SwiftUI

// 背诵(读法包 G,docs/desk-reading-spec.md §2):选一组 `recite` → 一条一屏,原文遮住,轻点逐句显;
// 「会了 / 再来一遍」记在本机,进学习时长。不打分、不排名、不提醒。

// MARK: 一条

/// 背诵的一条:一屏的原文。落点只有章的,整章连成一条,长了按段切成几条(见 ReciteDeck.budget)。
struct ReciteCard: Identifiable, Hashable {
    /// 记录用的键:「章」「章.段」「章.段.句」;整章切开的是「章.起-止」。只由数据决定,换屏幕、换字号不变。
    var id: String
    var ch: Int
    var src: Src
    var title: String         // 出处:第八章 · 上善若水
    var text: String
    var trans: String?
    /// 按句读切开的各句(含句末标点);两种遮法都按它一句一句显。
    var clauses: [String] { ReciteDeck.clauses(text) }
}

enum ReciteDeck {
    /// 整章一条的上限(原文字数)。按手机标准字号一屏约放得下的量定一个固定值——
    /// 不随屏幕现算,否则同一条换台设备就成了别的键,「会了」的记录对不上。
    static let budget = 100

    /// 一组的各条,照数据里的次序。坏落点(章段不存在、k 不在段里)跳过。
    static func cards(_ g: StudyPack.Recite, study: StudyPack, pack: BookPack, book: BookInfo) -> [ReciteCard] {
        let locs = g.items ?? g.set.flatMap { study.set($0)?.items.map(\.at) } ?? []
        var out: [ReciteCard] = []
        var seen = Set<String>()
        for l in locs {
            guard let c = pack.chapter(l.ch), l.ch > 0 else { continue }
            let head = c.numberedLabel(unit: book.unit, spaced: false)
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
            // 整章:按段累加,到上限就另起一条(不在段中间切,一段超长就自成一条)
            var pieces: [[Int]] = [[]]
            var n = 0
            for (i, s) in c.segs.enumerated() {
                let len = s.o.count
                if n > 0 && n + len > budget { pieces.append([]); n = 0 }
                pieces[pieces.count - 1].append(i); n += len
            }
            pieces = pieces.filter { !$0.isEmpty }
            let verse = book.isVerse(c)
            for (pi, idx) in pieces.enumerated() {
                let key = pieces.count == 1 ? "\(l.ch)" : "\(l.ch).\(idx.first!)-\(idx.last!)"
                let segs = idx.map { c.segs[$0] }
                let ts = segs.compactMap(\.t).filter { !$0.isEmpty }
                let title = pieces.count == 1 ? head : head + " · \(pi + 1)/\(pieces.count)"
                if seen.insert(key).inserted {
                    out.append(ReciteCard(id: key, ch: c.no, src: c.src, title: title, text: segs.map(\.o).joined(separator: verse ? "\n" : ""),
                                          trans: ts.isEmpty ? nil : ts.joined()))
                }
            }
        }
        return out
    }

    /// 断句的标点:句末与句中停顿(顿号不断——「居善地、心善渊」一类连举照一句背)。全角一律写转义(见 CLAUDE.md 数据规则 4)。
    private static let stops: Set<Character> = ["\u{FF0C}", "\u{3002}", "\u{FF1B}", "\u{FF1A}", "\u{FF1F}", "\u{FF01}", ",", ".", ";", ":", "?", "!", "\n"]
    /// 句末标点后面紧跟的收引号、收括号归上一句。
    static let closers: Set<Character> = ["\u{300D}", "\u{300F}", "\u{201D}", "\u{2019}", "\u{FF09}", ")", "\u{3011}"]

    static func clauses(_ s: String) -> [String] {
        var out: [String] = []
        var cur = ""
        var cut = false
        for ch in s {
            if cut && !closers.contains(ch) { if !cur.isEmpty { out.append(cur) }; cur = ""; cut = false }
            cur.append(ch)
            if stops.contains(ch) { cut = true }
        }
        if !cur.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { out.append(cur) }
        return out
    }

    /// 标点、空白、符号:遮的时候照常显示,只遮字。
    static func isMark(_ c: Character) -> Bool { c.isPunctuation || c.isWhitespace || c.isSymbol }
}

// MARK: 本机记录

/// 背诵记录:每本书每组一份,键 `desk.recite.<书 id>|<组名>`,值是 {条键: Rec} 的 JSON。只在本机,不进同步。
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

    func recs(_ book: String, _ group: String) -> [String: Rec] {
        let k = Self.key(book, group)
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
    }

    /// 会了几条 / 共几条。
    func progress(_ book: String, _ group: String, cards: [ReciteCard]) -> (known: Int, total: Int) {
        let r = recs(book, group)
        return (cards.filter { r[$0.id]?.known == true }.count, cards.count)
    }

    /// 这一轮的次序:没会的在前(没碰过的最先,其余按最久没过的),会了的按最久没复习的排后面。
    func order(_ book: String, _ group: String, cards: [ReciteCard]) -> [ReciteCard] {
        let r = recs(book, group)
        let pending = cards.filter { r[$0.id]?.known != true }
        let known = cards.filter { r[$0.id]?.known == true }
        func byAge(_ xs: [ReciteCard]) -> [ReciteCard] {
            xs.enumerated().sorted { a, b in
                let ta = r[a.element.id]?.touched ?? 0, tb = r[b.element.id]?.touched ?? 0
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
                        Image(systemName: "text.quote").font(.system(size: 16, weight: .medium)).foregroundStyle(book.theme.accentColor).frame(width: 22)
                        VStack(alignment: .leading, spacing: 3) {
                            Text("背诵").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                            Text(rows.map { "\($0.0) \($0.1.known) / \($0.1.total)" }.joined(separator: " · "))
                                .font(.system(size: 12.5)).foregroundStyle(Ink.soft).lineLimit(2)
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(.system(size: 12, weight: .bold)).foregroundStyle(Ink.faint)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 13)
                    .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
                    .contentShape(RoundedRectangle(cornerRadius: 14))
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("背诵," + rows.map { "\($0.0),会了 \($0.1.known) 条,共 \($0.1.total) 条" }.joined(separator: ";"))
                .accessibilityAddTraits(.isButton)
            }
        }
    }

    private func combined(_ s: StudyPack, rows: [(String, (known: Int, total: Int))], quiz: @escaping (Int) -> Void) -> some View {
        let accent = book.theme.accentColor
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 10) {
                Image(systemName: "text.quote").font(.system(size: 16, weight: .medium)).foregroundStyle(accent).frame(width: 22)
                Text("背诵与自测").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                Spacer(minLength: 0)
                Text("记录只在本机").font(.system(size: 11.5)).foregroundStyle(Ink.faint)
            }
            .padding(.bottom, 6)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            .accessibilityIdentifier("背诵与自测")
            ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                Rectangle().fill(Ink.line).frame(height: 0.5)
                row(title: r.0, sub: "会了 \(r.1.known) / \(r.1.total)", icon: nil, value: r.1.total > 0 ? Double(r.1.known) / Double(r.1.total) : 0) { open(i) }
                    .accessibilityLabel("背诵 · \(r.0),会了 \(r.1.known) 条,共 \(r.1.total) 条")
            }
            Text("自测").font(.system(size: 12, weight: .semibold)).kerning(2).foregroundStyle(accent)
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
                    Image(systemName: icon).font(.system(size: 14, weight: .medium)).foregroundStyle(book.theme.accentColor).frame(width: 22)
                }
                VStack(alignment: .leading, spacing: 5) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(title).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                        Spacer(minLength: 6)
                        Text(sub).font(.system(size: 12.5)).foregroundStyle(Ink.soft)
                    }
                    if let value { ProgressBar(value: value, tint: book.theme.accentColor) }
                }
                Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold)).foregroundStyle(Ink.faint)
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
                Image(systemName: "xmark").font(.system(size: 15, weight: .semibold)).frame(width: 38, height: 38)
                    .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Circle())
            }
            .accessibilityLabel("关闭背诵")
            if group != nil, (study?.recite.count ?? 0) > 1 {
                Button { clock.settle(); group = nil } label: {
                    Text("换一组").font(.system(size: 14, weight: .semibold)).padding(.horizontal, 12).frame(height: 38)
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
                    Label(mode.label, systemImage: "eye.slash").font(.system(size: 14, weight: .semibold))
                        .padding(.horizontal, 12).frame(height: 38)
                        .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Capsule())
                }
                .accessibilityLabel("遮法:\(mode.label)")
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
                Text("《\(book.title)》· 选一组").font(.system(size: 14)).foregroundStyle(Ink.soft)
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
                    .accessibilityLabel("\(g.title),会了 \(p.known) 条,共 \(p.total) 条")
                    .accessibilityAddTraits(.isButton)
                }
                Text("记录只存在这台设备上。").font(.system(size: 12)).foregroundStyle(Ink.faint).padding(.top, 4)
            }
            .padding(.horizontal, 22).padding(.top, 12)
            .frame(maxWidth: 640).frame(maxWidth: .infinity)
        }
    }

    // MARK: 一条一屏

    private func session(_ c: ReciteCard) -> some View {
        let cl = c.clauses
        let all = revealed >= cl.count
        return GeometryReader { geo in
            let auto = min(34, max(22, floor(geo.size.width / 22)))        // 同阅读页的自适应字号
            let font = floor(auto * 1.08 * TextSize.of(textSize).scale)
            VStack(spacing: 0) {
                HStack {
                    Text(c.title).font(Fonts.song(15)).foregroundStyle(Ink.soft).lineLimit(1)
                    Spacer()
                    Text("还剩 \(queue.count) 条 · 共 \(total)").font(.system(size: 12.5)).foregroundStyle(Ink.faint)
                }
                .accessibilityElement(children: .combine)
                .padding(.bottom, 14)
                TopThirdScroll {
                    VStack(alignment: .leading, spacing: 18) {
                        masked(cl, font: font)
                            .lineSpacing(font * 0.62)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(Rectangle())
                            .onTapGesture { revealNext(cl.count) }
                            .accessibilityElement(children: .ignore)
                            .accessibilityLabel(spoken(cl))
                            .accessibilityHint(all ? "" : "轻点显出下一句")
                            .accessibilityAddTraits(all ? [] : .isButton)
                            .accessibilityAction { revealNext(cl.count) }
                        if showTrans, let t = c.trans {
                            HStack(alignment: .top, spacing: 10) {
                                RoundedRectangle(cornerRadius: 1.5).fill(theme.accent2Color.opacity(0.7)).frame(width: 3)
                                Text(t).font(Font(Fonts.uiSong(max(15, font * 0.66)) as CTFont)).foregroundStyle(Ink.soft)
                                    .lineSpacing(5).fixedSize(horizontal: false, vertical: true)
                            }
                            .accessibilityElement(children: .combine)
                            .accessibilityLabel("译文:" + t)
                        }
                    }
                    .padding(.vertical, 8)
                }
                aids(c, all: all, count: cl.count)
                answerButtons
            }
            .padding(.horizontal, geo.size.width > 600 ? 48 : 26)
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
            .padding(.bottom, 8)
            .offset(x: drag)
            .rotationEffect(.degrees(Double(drag) / 60))
            .gesture(DragGesture(minimumDistance: 24)
                .onChanged { v in if abs(v.translation.width) > abs(v.translation.height) { drag = v.translation.width } }
                .onEnded { v in
                    let w = v.translation.width
                    if w > 90 { answer(known: true) } else if w < -90 { answer(known: false) }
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
                    // 字与字之间留一丝缝,遮块一个字一格,不糊成一条
                    if j > 0 { var gap = AttributedString("\u{200A}"); gap.foregroundColor = .clear; a += gap }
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
            if mode == .first, let f = s.first(where: { !ReciteDeck.isMark($0) }) { return "\(f)……,已遮住" }
            return "已遮住"
        }.joined(separator: " ")
    }

    /// 正文下面一行:看译文 · 显出下一句 / 再遮上。
    private func aids(_ c: ReciteCard, all: Bool, count: Int) -> some View {
        HStack(spacing: 10) {
            if c.trans != nil {
                Button { clock.touch(); withAnimation(.easeOut(duration: 0.2)) { showTrans.toggle() } } label: {
                    chip(showTrans ? "收起译文" : "看译文", icon: "text.alignleft")
                }
                .accessibilityLabel(showTrans ? "收起译文" : "看译文")
            }
            Spacer()
            if all {
                Button { resetReveal() } label: { chip("再遮上", icon: "eye.slash") }
                    .accessibilityLabel("再遮上")
            } else {
                Button { revealNext(count) } label: { chip("显出下一句", icon: "eye") }
                    .accessibilityLabel("显出下一句")
            }
        }
        .padding(.vertical, 10)
    }

    private func chip(_ s: String, icon: String) -> some View {
        Label(s, systemImage: icon).font(.system(size: 13.5, weight: .medium))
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
            .accessibilityHint("这一条放到这一轮后面再背;也可以左滑")
            Button { answer(known: true) } label: {
                Label("会了", systemImage: "checkmark").font(Fonts.song(17, bold: true))
                    .frame(maxWidth: .infinity).padding(.vertical, 14)
                    .foregroundStyle(.white)
                    .background(theme.accentColor, in: RoundedRectangle(cornerRadius: 14))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("会了")
            .accessibilityHint("记下这一条,换下一条;也可以右滑")
        }
    }

    // MARK: 一组过完

    private func finished(_ g: StudyPack.Recite) -> some View {
        let cards = study.map { ReciteDeck.cards(g, study: $0, pack: target.pack, book: book) } ?? []
        let p = ReciteStore.shared.progress(book.id, g.title, cards: cards)
        return VStack(spacing: 16) {
            Spacer()
            Image(systemName: "checkmark.seal").font(.system(size: 40, weight: .light)).foregroundStyle(theme.accentColor).accessibilityHidden(true)
            Text(cards.isEmpty ? "这一组没有能背的条目" : "这一轮过完了").font(Fonts.song(22, bold: true)).foregroundStyle(Ink.text)
            if !cards.isEmpty {
                Text("「\(g.title)」会了 \(p.known) 条,共 \(p.total) 条").font(.system(size: 14)).foregroundStyle(Ink.soft)
                Button { begin() } label: {
                    Text("再过一遍").font(Fonts.song(17, bold: true)).padding(.horizontal, 28).padding(.vertical, 12)
                        .foregroundStyle(.white).background(theme.accentColor, in: Capsule())
                }
                .buttonStyle(.plain)
            }
            Button("返回") { dismiss() }.font(.system(size: 15, weight: .medium)).foregroundStyle(Ink.soft)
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
            resetReveal()
        }
    }

    private func revealNext(_ n: Int) {
        clock.touch()
        guard revealed < n else { return }
        withAnimation(.easeOut(duration: 0.18)) { revealed += 1 }
    }

    private func resetReveal() {
        clock.touch()
        revealed = mode.initial(card?.clauses.count ?? 0)
    }

    private func startClock() {
        guard phase == .active, let c = card else { clock.settle(); return }
        clock.start(c.src)
    }

    #if DEBUG
    /// DESK_RECITE_MODE=first|prev 选遮法;DESK_RECITE_REVEAL=n 一进来就显出 n 句(-1 全显);DESK_RECITE_TRANS=1 展开译文。出样张用。
    private func debugSetup() {
        let env = ProcessInfo.processInfo.environment
        if let m = env["DESK_RECITE_MODE"], ReciteMode(rawValue: m) != nil { modeRaw = m }
        DispatchQueue.main.async {
            if group != nil && queue.isEmpty { begin() } else { resetReveal() }
            if let r = env["DESK_RECITE_REVEAL"].flatMap(Int.init) { revealed = r < 0 ? (card?.clauses.count ?? 0) : r }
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
