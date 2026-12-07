import Foundation

// 自测(读法包 G 的后半,docs/desk-reading-spec.md §2 G):题型由 App 内置,题目全部从读法包里现成的数据现场出,
// 读法包只点名「这本书用哪几种题、拿哪一组数据」(quiz[].kind / recite)。不打分排名、不提醒、不记历史成绩;
// 每题「会了 / 还不会」记在本机(同背诵的存法),只用来决定下次先出哪些。
// 本文件只放出题(纯函数,不碰界面、不碰存储),闸 scripts/desk/check-desk-study.mjs 的 quizShortfall 与这里同一套规则。

enum QuizKind: String, CaseIterable {
    case nextLine = "next-line"          // 接下句:给上句,四选一选下文
    case whoSaid = "who-said"            // 这是谁说的(论语):遮住说话人,四选一
    case listRecall = "list-recall"      // 列举接答(孙子、鬼谷子):逐项显,自己判会不会
    case chengyuSource = "chengyu-source"// 成语出处(庄子):给成语,四选一选出自哪一则
    case guaName = "gua-name"            // 认卦(周易):给卦画选卦名,或给卦名选卦画
    case whom = "whom"                   // 这是对谁说的(论语):给孔子的答语,四选一选问者;题源在读法包 quiz.items
    /// 命理底座的客观题(MingliQuiz.swift):题目由干支引擎现出,不由读法包点名(读法包里写了这个 kind 也出不了题)。
    case mingli = "mingli"
}

/// 四选一的一项。认卦的「给卦名选卦画」那一变体,选项显示卦画(binary),text 只给读屏以外的地方用。
struct QuizChoice: Hashable {
    var text: String
    var binary: String? = nil
}

/// 列举接答的一项:名目(k)与原文里说它的那一句。
struct QuizListEntry: Hashable {
    var k: String
    var line: String
}

struct QuizItem: Identifiable, Hashable {
    /// 记录键:只由数据定(章.段.句、说话人段、列举名、成语、卦序),换一轮、换选项不变。
    var id: String
    var kind: QuizKind
    /// 题头小字:出处(学而第一、始计第一、第一卦)。
    var head: String
    /// 题面:上句 / 遮了名的那一段 / 「游刃有余」/ 卦名。认卦给卦画时题面是空串,卦画在 promptBinary。
    var prompt: String
    var promptBinary: String? = nil
    /// 问句:「下一句是?」「这是谁说的?」
    var question: String
    var choices: [QuizChoice] = []
    /// choices 里正确的那一项的下标;列举接答没有选项,为 -1。
    var answer: Int = -1
    /// 选项画卦画(认卦的反向变体)。
    var figureChoices = false
    var list: [QuizListEntry] = []
    /// 答后显示的原文那一句。
    var source: String
    /// 答后另起一行的说明(上卦某 · 下卦某;成语是后人概括的那一句交代)。
    var extra: String? = nil
    /// 「去原文」落到哪里。
    var at: StudyPack.Loc
    /// 一轮里限比例的那一类(这是谁说的:说话人键,任何一人不超过四成——不然「孔子」太好猜)。
    var cap: String? = nil
    /// 命理题:题型与「看这张卡 / 在表里看」的去处。
    var ref: MingliQuiz.Ref? = nil
    /// 这是对谁说的:答后显示的那一段原文(问句与答句都在),contextKey 是答句(加重)。
    var context: String? = nil
    var contextKey: String? = nil
    /// 新题型(命理、这是对谁说的)读屏用「选项一」与「对 / 不对，应为某某」的念法。
    var plainSpoken: Bool { kind == .mingli || kind == .whom }

    var isChoice: Bool { !choices.isEmpty }
    var correct: QuizChoice? { choices.indices.contains(answer) ? choices[answer] : nil }
}

/// 可定种子的随机数(SplitMix64):DESK_QUIZ_SEED 给了就每次出一样的题,截图、审计、单测用;不给用系统随机种子。
struct QuizRNG: RandomNumberGenerator {
    private var state: UInt64
    init(seed: UInt64) { state = seed }
    init() { state = UInt64.random(in: 0...UInt64.max) }
    mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
}

enum QuizMaker {
    /// 一轮的题数。
    static let roundSize = 10
    /// 一类(一个说话人)在一轮里最多占几成。
    static let capShare = 0.4

    /// 一种题这本书能出的全部题目;出不满的,why 说为什么。
    struct Bank {
        var items: [QuizItem]
        var why: String?
    }

    static func bank(_ q: StudyPack.Quiz, study: StudyPack, pack: BookPack, unit: String = "章", rng: inout QuizRNG) -> Bank {
        guard let kind = QuizKind(rawValue: q.kind) else { return Bank(items: [], why: "不认识的题型「\(q.kind)」") }
        switch kind {
        case .nextLine: return nextLine(q, study: study, pack: pack, unit: unit, rng: &rng)
        case .whoSaid: return whoSaid(study: study, pack: pack, unit: unit, rng: &rng)
        case .listRecall: return listRecall(study: study, pack: pack, unit: unit)
        case .chengyuSource: return chengyu(study: study, pack: pack, unit: unit, rng: &rng)
        case .guaName: return guaName(pack: pack, rng: &rng)
        case .whom: return whom(q, study: study, pack: pack, unit: unit, rng: &rng)
        case .mingli: return Bank(items: [], why: "命理底座的题由引擎现出\u{FF0C}不由读法包点名")
        }
    }

    /// 一轮:先出「还不会」的(答错过、之后没答对),再出没做过的,各自打乱;会了的按最久没碰的排后面。取前 size 题,
    /// 同一类(cap)不超过 capShare。
    static func round(_ items: [QuizItem], recs: [String: ReciteStore.Rec], size: Int = roundSize, rng: inout QuizRNG) -> [QuizItem] {
        let wrong = items.filter { recs[$0.id].map { !$0.known } ?? false }
        let fresh = items.filter { recs[$0.id] == nil }
        let known = items.filter { recs[$0.id]?.known == true }
            .enumerated().sorted { a, b in
                let ta = recs[a.element.id]?.touched ?? 0, tb = recs[b.element.id]?.touched ?? 0
                return ta != tb ? ta < tb : a.offset < b.offset
            }.map(\.element)
        let ordered = wrong.shuffled(using: &rng) + fresh.shuffled(using: &rng) + known
        let n = min(size, items.count)
        let limit = max(1, Int(Double(n) * capShare))
        var out: [QuizItem] = []
        var used: [String: Int] = [:]
        for it in ordered where out.count < n {
            if let c = it.cap {
                guard used[c, default: 0] < limit else { continue }
                used[c, default: 0] += 1
            }
            out.append(it)
        }
        return out
    }

    // MARK: 四选一的公用

    /// 正确项 + 干扰项打乱成四项;干扰项与正确项、彼此都不同,凑不满三个返回 nil。
    static func choices(_ right: QuizChoice, from pool: [QuizChoice], rng: inout QuizRNG) -> (choices: [QuizChoice], answer: Int)? {
        var seen: Set<String> = [right.text]
        var picks: [QuizChoice] = []
        for c in pool where picks.count < 3 && !seen.contains(c.text) {
            seen.insert(c.text); picks.append(c)
        }
        guard picks.count == 3 else { return nil }
        let all = (picks + [right]).shuffled(using: &rng)
        return (all, all.firstIndex(of: right)!)
    }

    fileprivate static func head(_ pack: BookPack, _ ch: Int, unit: String) -> String {
        // 篇题自带序号的(学而第一、始计第一)只写篇题;不带的(道德经「治大国」、庄子「逍遥游」)写「第六十章 · 治大国」
        pack.chapter(ch).map { c in
            if c.kind == "gua" { return "第\(Numerals.chinese(c.no))卦" }
            if c.kind == "text" || c.title.hasSuffix("第" + Numerals.chinese(c.no)) { return c.title }
            return c.numberedLabel(unit: unit, spaced: false)
        } ?? ""
    }

    private static func text(_ l: StudyPack.Loc, pack: BookPack) -> String? {
        guard let c = pack.chapter(l.ch), l.ch > 0 else { return nil }
        guard let s = l.seg else { return c.segs.map(\.o).joined() }
        guard let o = c.segs[safe: s]?.o else { return nil }
        if let k = l.k, !k.isEmpty { return o.contains(k) ? k : nil }
        return o
    }

    // MARK: 接下句

    /// 一条切成上句与下文:按句读切(同背诵)。上句到第一个句号 / 分号 / 问号 / 叹号为止(「山上有泽，咸；」|「君子以虚受人。」);
    /// 这样的停顿不在中间的,前后两半对仗(句数成双、逐句字数一样)的从中间切,否则上句只取第一句(「天行健，」|「君子以自强不息。」)。
    /// 冒号收尾的引子(「象曰：」)并进上句。只有一句的切不开,返回 nil。
    static let majorStops: Set<Character> = ["\u{3002}", "\u{FF1B}", "\u{FF1F}", "\u{FF01}", ".", ";", "?", "!"]
    static func splitLine(_ s: String) -> (upper: String, lower: String)? {
        let cl = ReciteDeck.clauses(s.trimmingCharacters(in: .whitespacesAndNewlines))
        func end(_ c: String) -> Character? { c.trimmingCharacters(in: .whitespaces).last { !ReciteDeck.closers.contains($0) } }
        var u = 0
        while u < cl.count - 1, let e = end(cl[u]), e == "\u{FF1A}" || e == ":" { u += 1 }
        if let m = cl.indices.first(where: { $0 >= u && end(cl[$0]).map(majorStops.contains) == true }), m < cl.count - 1 { u = m }
        else {
            // 中间没有句末停顿、句数成双且前后两半逐句字数一样的(信心铭四句一条「至道无难 唯嫌拣择 但莫憎爱 洞然明白」、
            // 菜根谭「听静夜之钟声、唤醒梦中之梦、观澄潭之月影、窥见身外之身。」):对仗的两半,从中间切
            let body = Array(cl[u...])
            let n = body.count
            if n >= 4, n % 2 == 0 {
                let len = body.map { $0.filter { !ReciteDeck.isMark($0) }.count }
                if Array(len[..<(n / 2)]) == Array(len[(n / 2)...]) { u += n / 2 - 1 }
            }
        }
        guard u + 1 < cl.count else { return nil }
        let lower = cl[(u + 1)...].joined().trimmingCharacters(in: .whitespacesAndNewlines)
        guard !lower.isEmpty else { return nil }
        return (cl[...u].joined().trimmingCharacters(in: .whitespacesAndNewlines), lower)
    }

    private static func nextLine(_ q: StudyPack.Quiz, study: StudyPack, pack: BookPack, unit: String, rng: inout QuizRNG) -> Bank {
        guard let g = q.recite.flatMap({ t in study.recite.first { $0.title == t } }) ?? (q.recite == nil ? study.recite.first : nil) else {
            return Bank(items: [], why: q.recite.map { "没有背诵组「\($0)」" } ?? "这本书没有背诵组")
        }
        let locs = g.items ?? g.set.flatMap { study.set($0)?.items.map(\.at) } ?? []
        struct Entry { var id: String; var upper: String; var lower: String; var full: String; var at: StudyPack.Loc }
        var es: [Entry] = []
        var seen = Set<String>(), lowers = Set<String>()
        var single = 0
        for l in locs {
            guard let t = text(l, pack: pack) else { continue }
            guard let sp = splitLine(t) else { single += 1; continue }
            let id = "\(l.ch)" + (l.seg.map { ".\($0)" } ?? "") + (l.k.map { ".\($0)" } ?? "")
            guard seen.insert(id).inserted, lowers.insert(sp.lower).inserted else { continue }
            es.append(Entry(id: id, upper: sp.upper, lower: sp.lower, full: t, at: l))
        }
        var items: [QuizItem] = []
        for e in es {
            // 干扰项:同组别的条目的下文,取长短最接近的八条里随机三条(太短太长的一眼就排除了)
            // 上句相同的条(孙子两条「兵者，」)的下文不作干扰项,免得两个都对
            let near = es.filter { $0.id != e.id && $0.upper != e.upper }.shuffled(using: &rng)
                .sorted { abs($0.lower.count - e.lower.count) < abs($1.lower.count - e.lower.count) }.prefix(8)
            guard let ch = choices(QuizChoice(text: e.lower), from: Array(near).shuffled(using: &rng).map { QuizChoice(text: $0.lower) }, rng: &rng) else { continue }
            items.append(QuizItem(id: e.id, kind: .nextLine, head: head(pack, e.at.ch, unit: unit), prompt: e.upper, question: "下一句是\u{FF1F}",
                                  choices: ch.choices, answer: ch.answer, source: e.full, at: e.at))
        }
        var why: String?
        if single > 0 { why = "「\(g.title)」里 \(single) 条只有一句，切不出上下句，不出题" }
        if items.isEmpty { why = "「\(g.title)」里凑不出四个互不相同的下文" }
        return Bank(items: items, why: why)
    }

    // MARK: 这是谁说的

    /// 引出说话的字里,「曰」「问」这类动词留着,只遮人名部分。
    static let sayVerbs: Set<Character> = Set("曰问对谓言语请吿告叹喟然于")
    static let mask: Character = "\u{25A1}"   // □
    /// k 里找不到名字时只遮到第一个这类字之前(主语的位置):动词以后是受话人——「说燕文侯曰」「帝谓张弘策曰」「辞于荀卿曰」
    /// 此前把动词以外的字全遮,遮成了受话人(长短经,2026-12-07 第一轮复走)。与网站 drill.js 的 STOP_VERBS 同一张表(4fea5c2a)。
    static let stopVerbs: Set<Character> = sayVerbs.union("说谢见遗戒呼呈辞让劝谏召命令诣喻责称")

    /// 遮住的一处一律显成这么几格,不随名字字数变:等长的方块等于把字数交了出去(论语「□曰」几乎只有「子」对得上)。
    static let maskRun = 2

    /// 把说话人遮掉:① 各处 k 里的人名(名字 / 别称 / 短称,长的优先)遮掉,k 里找不到名字的,遮掉第一个动词(stopVerbs)之前的字;
    /// ② 段里别处出现的名字与两字以上的别称也一并遮掉(遮完题面里不再有答案)。连着遮的一处显成固定 maskRun 格。
    static func maskSpeaker(_ text: String, says: [StudyPack.Say], name: String, short: String?, aliases: [String]) -> String {
        var cs = Array(text)
        var hide = [Bool](repeating: false, count: cs.count)
        func ranges(of s: String, in r: Range<Int>) -> [Range<Int>] {
            let p = Array(s)
            guard !p.isEmpty, r.count >= p.count else { return [] }
            var out: [Range<Int>] = []
            var i = r.lowerBound
            while i + p.count <= r.upperBound {
                if Array(cs[i..<(i + p.count)]) == p { out.append(i..<(i + p.count)); i += p.count } else { i += 1 }
            }
            return out
        }
        let tokens = ([name] + aliases + [short].compactMap { $0 }).filter { !$0.isEmpty }.sorted { $0.count > $1.count }
        for s in says {
            let hits = ranges(of: s.k, in: 0..<cs.count)
            guard let r = hits[safe: (s.n ?? 1) - 1] else { continue }
            // 只对上一个字的短称(「子」)不单遮:「夫子喟然叹曰」只遮「子」会剩下「夫□」,等于没遮——这时照下面的办法遮动词前那一截
            if let t = tokens.lazy.compactMap({ t in ranges(of: t, in: r).first }).first, t.count >= 2 {
                for i in t { hide[i] = true }
            } else {
                for i in r {
                    if stopVerbs.contains(cs[i]) { break }
                    if !ReciteDeck.isMark(cs[i]) { hide[i] = true }
                }
            }
        }
        for t in ([name] + aliases).filter({ $0.count >= 2 }) {
            for r in ranges(of: t, in: 0..<cs.count) { for i in r { hide[i] = true } }
        }
        var out = ""
        for i in cs.indices {
            if !hide[i] { out.append(cs[i]) }
            else if i == 0 || !hide[i - 1] { out += String(repeating: mask, count: maskRun) }
        }
        return out
    }

    /// 给读屏念的题面:一串方块念成「某某」。
    static func spokenMasked(_ s: String) -> String {
        var out = "", run = 0
        for c in s {
            if c == mask { run += 1; continue }
            if run > 0 { out += "某某"; run = 0 }
            out.append(c)
        }
        if run > 0 { out += "某某" }
        return out
    }

    private static func whoSaid(study: StudyPack, pack: BookPack, unit: String, rng: inout QuizRNG) -> Bank {
        guard !study.speakers.isEmpty else { return Bank(items: [], why: "这本书没有说话人") }
        let ranking = study.speakerRanking()
        // 干扰项从开口最多的十来位里取(冷门人名一眼就排除)
        var top: [String] = []
        for r in ranking where !top.contains(r.speaker.name) { top.append(r.speaker.name) }
        var items: [QuizItem] = []
        var dropped = 0
        let chs = study.marks.keys.compactMap(Int.init).sorted()
        for ch in chs {
            guard let c = pack.chapter(ch) else { continue }
            for (seg, m) in study.marks(ch: ch).sorted(by: { $0.key < $1.key }) {
                let says = m.says.filter { study.speaker($0.who)?.isPerson ?? true }     // 引书(诗云、书曰)、设辞(或曰、执无鬼者)不算开口的人
                let ws = Set(says.map(\.who))
                guard ws.count == 1, let who = ws.first, let sp = study.speaker(who), let o = c.segs[safe: seg]?.o else { continue }
                let aliases = sp.set.flatMap { study.set($0)?.aliases } ?? []
                let masked = maskSpeaker(o, says: says, name: sp.name, short: sp.short, aliases: aliases)
                guard !masked.contains(sp.name), masked != o else { dropped += 1; continue }
                let pool = Array(top.filter { $0 != sp.name }.prefix(10)).shuffled(using: &rng) + top.filter { $0 != sp.name }.dropFirst(10)
                guard let chs = choices(QuizChoice(text: sp.name), from: pool.map { QuizChoice(text: $0) }, rng: &rng) else { dropped += 1; continue }
                items.append(QuizItem(id: "\(ch).\(seg)", kind: .whoSaid, head: head(pack, ch, unit: unit), prompt: masked, question: "这是谁说的\u{FF1F}",
                                      choices: chs.choices, answer: chs.answer, source: o, at: StudyPack.Loc(ch: ch, seg: seg), cap: who))
            }
        }
        return Bank(items: items, why: items.isEmpty ? "没有只有一人开口的段" : dropped > 0 ? "\(dropped) 段遮不干净，不出题" : nil)
    }

    // MARK: 列举接答

    /// 「五事」五项 →「五事是哪五事?」;「诡道十二」→「诡道十二是哪十二项?」;题名里没有这个数的 →「…是哪九项?」。
    static func listQuestion(_ title: String, count: Int) -> String {
        let n = Numerals.chinese(count)
        if let r = title.range(of: n, options: .backwards) {
            let tail = String(title[r.upperBound...])
            if !tail.isEmpty, !tail.contains(where: { ReciteDeck.isMark($0) }) { return "\(title)是哪\(n)\(tail)\u{FF1F}" }
        }
        return "\(title)是哪\(n)项\u{FF1F}"
    }

    private static func listRecall(study: StudyPack, pack: BookPack, unit: String) -> Bank {
        var items: [QuizItem] = []
        var skipped = 0
        var seen = Set<String>()
        for ch in study.skeleton.keys.compactMap(Int.init).sorted() {
            guard let sk = study.skeleton(ch: ch) else { continue }
            for st in sk.steps { for l in st.lists ?? [] {
                guard (3...12).contains(l.items.count), let first = l.items.first else { skipped += 1; continue }
                let id = "\(ch).\(l.title)"
                guard seen.insert(id).inserted else { continue }
                let es = l.items.map { it in QuizListEntry(k: it.k, line: it.at.k ?? text(it.at, pack: pack) ?? "") }
                let h = head(pack, ch, unit: unit)
                items.append(QuizItem(id: id, kind: .listRecall, head: h, prompt: listQuestion(l.title, count: l.items.count), question: "",
                                      list: es, source: "", at: StudyPack.Loc(ch: first.at.ch, seg: first.at.seg)))
            } }
        }
        return Bank(items: items, why: items.isEmpty ? "没有 3–12 项的列举" : skipped > 0 ? "\(skipped) 组列举不在 3–12 项之间，不出题" : nil)
    }

    // MARK: 成语出处

    /// 成语与则名相同或互为子串:这条不出「成语出自哪一则」。
    static func chengyuGivesAway(_ text: String, _ name: String) -> Bool {
        !text.isEmpty && !name.isEmpty && (text.contains(name) || name.contains(text))
    }

    private static func chengyu(study: StudyPack, pack: BookPack, unit: String, rng: inout QuizRNG) -> Bank {
        let cards = study.cards.filter { !($0.value.chengyu ?? []).isEmpty && $0.value.name != nil }.sorted { $0.key < $1.key }
        let names = cards.compactMap(\.value.name).reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        var items: [QuizItem] = []
        var seen = Set<String>()
        for (key, card) in cards {
            guard let name = card.name else { continue }
            let home = study.sections.first { $0.key == key }?.from
            for cy in card.chengyu ?? [] {
                // 成语与则名相同或互为子串(庖丁解牛 / 庖丁解牛、呆若木鸡 / 木鸡):题面即答案,不出(与网站 drill.js chengyuGivesAway 同,c16338e5)
                if Self.chengyuGivesAway(cy.text, name) { continue }
                guard let at = cy.at ?? home, seen.insert(cy.text).inserted else { continue }
                guard let ch = choices(QuizChoice(text: name), from: names.shuffled(using: &rng).map { QuizChoice(text: $0) }, rng: &rng) else { continue }
                let extra = cy.note ?? (cy.later ? "「\(cy.text)」是后人概括\u{FF0C}原文里没有这几个字" : nil)
                items.append(QuizItem(id: "\(key).\(cy.text)", kind: .chengyuSource, head: head(pack, at.ch, unit: unit), prompt: "「\(cy.text)」",
                                      question: "出自哪一则\u{FF1F}", choices: ch.choices, answer: ch.answer,
                                      source: cy.from, extra: extra, at: at))
            }
        }
        return Bank(items: items, why: items.isEmpty ? "说明卡里没有可出题的成语" : nil)
    }

    // MARK: 认卦

    /// 三爻 → 经卦名。
    static func trigramName(_ bits: String) -> String? { GuaTable.trigrams.first { $0.value == bits }?.key }
    /// 上卦、下卦(binary 自下而上:前三位下卦、后三位上卦)。
    static func trigrams(_ b: String) -> (upper: String, lower: String)? {
        guard b.count == 6 else { return nil }
        guard let lo = trigramName(String(b.prefix(3))), let up = trigramName(String(b.suffix(3))) else { return nil }
        return (up, lo)
    }

    private static func guaName(pack: BookPack, rng: inout QuizRNG) -> Bank {
        struct G { var n: Int; var name: String; var full: String; var b: String }
        var gs: [G] = []
        for n in 1...64 {
            let c = pack.chapter(n)
            guard let b = c?.gua?.binary ?? GuaRules.binary(of: n), let name = c?.gua?.name ?? GuaRules.name(of: n) else { continue }
            gs.append(G(n: n, name: name, full: c?.gua?.fullName ?? name, b: b))
        }
        var items: [QuizItem] = []
        for g in gs {
            guard let t = trigrams(g.b) else { continue }
            // 干扰项:上卦或下卦相同的优先(各七卦),不够再从其余里补
            let same = gs.filter { $0.n != g.n && ($0.b.suffix(3) == g.b.suffix(3) || $0.b.prefix(3) == g.b.prefix(3)) }.shuffled(using: &rng)
            let rest = gs.filter { $0.n != g.n && !same.map(\.n).contains($0.n) }.shuffled(using: &rng)
            let pool = (same + rest).map { QuizChoice(text: $0.name, binary: $0.b) }
            guard let ch = choices(QuizChoice(text: g.name, binary: g.b), from: pool, rng: &rng) else { continue }
            let byFigure = Bool.random(using: &rng)     // true:给卦画选卦名;false:给卦名选卦画
            items.append(QuizItem(id: "\(g.n)", kind: .guaName, head: "第\(Numerals.chinese(g.n))卦",
                                  prompt: byFigure ? "" : g.name, promptBinary: byFigure ? g.b : nil,
                                  question: byFigure ? "这是哪一卦\u{FF1F}" : "哪一个是「\(g.name)」的卦画\u{FF1F}",
                                  choices: ch.choices, answer: ch.answer, figureChoices: !byFigure,
                                  source: g.full, extra: "上卦\(t.upper) · 下卦\(t.lower)", at: StudyPack.Loc(ch: g.n, seg: 0)))
        }
        return Bank(items: items, why: items.isEmpty ? "书里没有带卦画的章" : nil)
    }
}

// MARK: 这是对谁说的

extension QuizMaker {
    /// 题源至少这么多条才出(同闸 check-desk-study 的 WHOM_MIN)。
    static let whomMin = 12

    /// 这是对谁说的(论语):题面是孔子那句答语,四选一选问者。干扰项取书里别的问者(题源里的),同一章里开过口的人优先(更像);
    /// 孔子与引书不作干扰项。题源一条站不住(落点不在、k 不是原文子串、问者不在 speakers 里)就跳过。
    fileprivate static func whom(_ q: StudyPack.Quiz, study: StudyPack, pack: BookPack, unit: String, rng: inout QuizRNG) -> Bank {
        let refs = q.items ?? []
        let askerName: (String?) -> String? = { w in w.flatMap { study.speaker($0) }.flatMap { $0.isPerson ? $0.name : nil } }
        let askers = refs.compactMap { askerName($0.who) }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        var items: [QuizItem] = []
        var seen = Set<String>()
        var dropped = 0
        for r in refs {
            guard let k = r.k, !k.isEmpty, let seg = r.seg, let o = pack.chapter(r.ch)?.segs[safe: seg]?.o, o.contains(k),
                  let name = askerName(r.who), seen.insert(k).inserted else { dropped += 1; continue }
            // 同一章里开过口的人(除孔子、引书、答案本人)
            let local = study.marks(ch: r.ch).values.flatMap(\.says).map(\.who)
                .filter { $0 != "kongzi" && $0 != r.who }.compactMap(askerName)
                .reduce(into: [String]()) { if !$0.contains($1) && $1 != name { $0.append($1) } }
            let pool = local.shuffled(using: &rng) + askers.filter { $0 != name && !local.contains($0) }.shuffled(using: &rng)
            guard let ch = choices(QuizChoice(text: name), from: pool.map { QuizChoice(text: $0) }, rng: &rng) else { dropped += 1; continue }
            var it = QuizItem(id: "\(r.ch).\(seg)", kind: .whom, head: head(pack, r.ch, unit: unit), prompt: "「\(k)」", question: "这句话是答谁的\u{FF1F}",
                              choices: ch.choices, answer: ch.answer, source: o, at: StudyPack.Loc(ch: r.ch, seg: seg, k: k), cap: r.who)
            it.context = o
            it.contextKey = k
            items.append(it)
        }
        var why: String? = dropped > 0 ? "\(dropped) 条题源站不住\u{FF0C}不出题" : nil
        if items.count < whomMin { why = "题源只有 \(items.count) 条\u{FF0C}不足 \(whomMin) 条" }
        return Bank(items: items.count < whomMin ? [] : items, why: why)
    }
}

// MARK: 本机记录

/// 自测记录:每本书每种题一份,键 `desk.quiz.<书 id>|<题型>[|<背诵组>]`,值同背诵({题键: Rec})。登录后随账号入云(drillRecs,见 DrillSync)。
@Observable @MainActor
final class QuizStore {
    static let shared = QuizStore()
    private var groups: [String: [String: ReciteStore.Rec]] = [:]

    static func key(_ book: String, _ q: StudyPack.Quiz) -> String { "desk.quiz.\(book)|\(q.kind)" + (q.recite.map { "|\($0)" } ?? "") }
    /// 命理底座的题:不属哪一本书,按组记(九本共用一份),一种题型一份:`desk.quiz.mingli|shishen`;题键带题型与关键参数(`shishen|甲|庚`)。
    nonisolated static func key(group: String, _ kind: MingliQuiz.Kind) -> String { "desk.quiz.\(group)|\(kind.rawValue)" }

    func recs(_ book: String, _ q: StudyPack.Quiz) -> [String: ReciteStore.Rec] { recs(key: Self.key(book, q)) }
    func mark(_ book: String, _ q: StudyPack.Quiz, item: String, known: Bool) { mark(key: Self.key(book, q), item: item, known: known) }

    func recs(key k: String) -> [String: ReciteStore.Rec] {
        if let g = groups[k] { return g }
        let g = UserDefaults.standard.data(forKey: k).flatMap { try? JSONDecoder().decode([String: ReciteStore.Rec].self, from: $0) } ?? [:]
        groups[k] = g
        return g
    }

    func mark(key k: String, item: String, known: Bool) {
        var g = recs(key: k)
        var r = g[item] ?? ReciteStore.Rec()
        let now = Date().timeIntervalSince1970
        if known { r.n += 1; r.last = now } else { r.again = now }
        g[item] = r
        groups[k] = g
        if let d = try? JSONEncoder().encode(g) { UserDefaults.standard.set(d, forKey: k) }
        DrillSync.shared.changed(localKey: k, item: item)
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

    #if DEBUG
    func reset(_ book: String, _ q: StudyPack.Quiz) { reset(key: Self.key(book, q)) }
    func reset(key k: String) {
        groups[k] = [:]
        UserDefaults.standard.removeObject(forKey: k)
    }
    #endif
}
