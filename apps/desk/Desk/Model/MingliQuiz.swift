import Foundation

// 命理底座的客观题(规格 docs/desk-reading-spec.md §2「G」、§6.3 第 6 条):题目、选项、答案全由干支规则引擎(GanzhiRules /
// MingliTables)现算,不靠数据。题型照 Quiz.swift 的结构长:出成 QuizItem,一轮、记错题与间隔都走 QuizMaker / QuizStore。
//
// **只考规则本身**(这个干对日主是什么神、这两支是什么关系、这个月哪一行当令……),不出任何带吉凶、强弱、成败的题;
// 题干与解析只陈述规则。各家说法不一之处不出题:
//   · 十二长生只出阳干(阳顺阴逆、阴阳同生同死两说,阳干结果相同;阴干不同,不出);
//   · 月令当令、旺相休囚只出「土旺四季」「六月土旺」两说结果相同的月(由引擎逐月比出来,不写死月份;辰、戌、丑两说不同);
//   · 合冲刑害「是什么关系」不出同时有两种关系的那几对(寅巳刑害、寅申刑冲、巳申刑合、丑未刑冲,由引擎逐对数出来),
//     也不拿同在一个三合局 / 三会方的两支作「都不是」(它们另有关系,只是不在这四样里)。
//
// 每种题型「可出的题」是一张穷举的题键表(keys),题键 = 题型 + 关键参数(`shishen|甲|庚`),也是错题记录的键;
// item(key, rng) 给题键出一题(干扰项按种子随机取),one(kind, seed) 给种子出一题。单测 DeskTests/MingliQuizTests 穷举核。

enum MingliQuiz {
    typealias G = GanzhiRules
    private static let Q = "\u{FF1F}", LP = "\u{FF08}", RP = "\u{FF09}"

    /// 记录用的组名(本机键 `desk.quiz.<组>|<题型>`,与读法包自测的 `desk.quiz.<书>|<题型>` 同一种写法)。
    static let group = "mingli"

    enum Kind: String, CaseIterable, Identifiable {
        case shishen, shengke, canggan, hechong, ganhe, sanhe, nayin, changsheng, yueling, jieqi, wudun
        var id: String { rawValue }
        var title: String {
            switch self {
            case .shishen: return "十神"
            case .shengke: return "五行生克"
            case .canggan: return "地支藏干"
            case .hechong: return "合冲刑害"
            case .ganhe: return "天干五合"
            case .sanhe: return "三合局"
            case .nayin: return "纳音"
            case .changsheng: return "十二长生"
            case .yueling: return "月令当令"
            case .jieqi: return "节与月"
            case .wudun: return "五虎遁"
            }
        }
        /// 选题页上的一句(问什么)。
        var sample: String {
            switch self {
            case .shishen: return "日主甲\u{FF0C}见庚是什么"
            case .shengke: return "木生什么、什么克木"
            case .canggan: return "寅里藏哪几个干"
            case .hechong: return "子与午是什么关系"
            case .ganhe: return "甲与哪个干相合"
            case .sanhe: return "申子辰合成什么局"
            case .nayin: return "甲子、乙丑的纳音"
            case .changsheng: return "甲在亥是哪一位\u{FF08}只出阳干\u{FF09}"
            case .yueling: return "寅月哪一行当令"
            case .jieqi: return "立春起的是哪个月"
            case .wudun: return "甲年寅月的月干"
            }
        }
        var icon: String {
            switch self {
            case .shishen: return "person.2"
            case .shengke: return "arrow.triangle.2.circlepath"
            case .canggan: return "square.stack"
            case .hechong: return "link"
            case .ganhe: return "link.badge.plus"
            case .sanhe: return "triangle"
            case .nayin: return "music.note"
            case .changsheng: return "circle.dashed"
            case .yueling: return "moon"
            case .jieqi: return "calendar"
            case .wudun: return "arrow.forward.to.line"
            }
        }
        /// 对应的小表(「在表里看」);藏干没有小表。
        var widget: MingliTables.Kind? {
            switch self {
            case .shishen: return .shishen
            case .shengke: return .shengke
            case .canggan: return nil
            case .hechong, .ganhe, .sanhe: return .hechong
            case .nayin: return .nayin
            case .changsheng: return .changsheng
            case .yueling: return .yueling
            case .jieqi, .wudun: return .jieqi
            }
        }
    }

    /// 概念卡上「考一考这张」:这张小表对应的题型。
    static func kinds(for w: MingliTables.Kind) -> [Kind] { Kind.allCases.filter { $0.widget == w } }

    /// 题的去处:「看这张卡」找哪几张(按名字或别称,依次)、「在表里看」开哪张表、带什么初值。
    struct Ref: Hashable {
        var kind: Kind
        var concepts: [String]
        var widget: MingliTables.Kind?
        var seed: WidgetSeed
    }

    // MARK: 可出的题(穷举)

    static let hechongOptions = ["六合", "六冲", "相刑", "相害", "都不是"]

    /// 一对地支(不同的两支)在六合、六冲、相刑、相害里占几样(相刑只算三刑、子卯这几组里的两支,自刑不算)。
    static func zhiRelations(_ a: String, _ b: String) -> [String] {
        var out: [String] = []
        if G.isLiuhe(a, b) { out.append("六合") }
        if G.isChong(a, b) { out.append("六冲") }
        if a != b, G.xing.contains(where: { !$0.isSelf && $0.zhi.contains(a) && $0.zhi.contains(b) }) { out.append("相刑") }
        if G.isHai(a, b) { out.append("相害") }
        return out
    }
    /// 同在一个三合局或三会方。
    static func sameGroup(_ a: String, _ b: String) -> Bool {
        G.sanhe.contains { $0.zhi.contains(a) && $0.zhi.contains(b) } || G.sanhui.contains { $0.zhi.contains(a) && $0.zhi.contains(b) }
    }
    /// 「是什么关系」可出的那些对(按地支序,前小后大):恰有一种关系的;四样都不占、又不同局同方的(答「都不是」)。
    static var hechongPairs: [(String, String)] {
        var out: [(String, String)] = []
        for i in 0..<12 { for j in (i + 1)..<12 {
            let a = G.zhi[i], b = G.zhi[j]
            let r = zhiRelations(a, b)
            if r.count == 1 || (r.isEmpty && !sameGroup(a, b)) { out.append((a, b)) }
        } }
        return out
    }
    /// 两说结果相同的月(当令之行一样;旺相休囚由当令推出,也就一样)。
    static var agreedMonths: [String] {
        MingliTables.monthOrder.filter { z in
            let a = G.lingWuxing(monthZhi: z, rule: .siji), b = G.lingWuxing(monthZhi: z, rule: .liuyue)
            return a != nil && a == b
        }
    }
    /// 阳干(十二长生只出这五个)。
    static var yangGan: [String] { G.gan.filter { G.yinYang($0) == "阳" } }

    static func keys(_ k: Kind) -> [String] {
        switch k {
        case .shishen: return G.gan.flatMap { d in G.gan.map { "shishen|\(d)|\($0)" } }
        case .shengke: return G.wuxing.flatMap { w in ["sheng", "shengby", "ke", "keby"].map { "shengke|\(w)|\($0)" } }
        case .canggan: return G.zhi.map { "canggan|\($0)" }
        case .hechong: return hechongPairs.map { "hechong|\($0.0)|\($0.1)" } + G.zhi.map { "hechong|liuhe|\($0)" }
        case .ganhe: return G.gan.map { "ganhe|\($0)" } + G.ganHe.map { "ganhe|hua|\($0.pair.joined())" }
        case .sanhe: return G.sanhe.map { "sanhe|\($0.ju)" } + G.sanhe.flatMap { s in s.zhi.map { "sanhe|\(s.ju)|\($0)" } }
        case .nayin: return MingliTables.nayinGroups.map { "nayin|\($0.pair[0])" }
        case .changsheng:
            return yangGan.flatMap { g in G.zhi.map { "changsheng|\(g)|\($0)" } } + yangGan.flatMap { g in G.changshengNames.map { "changsheng|\(g)|@\($0)" } }
        case .yueling:
            let ms = agreedMonths
            return ms.map { "yueling|\($0)" } + ms.flatMap { z in
                G.wuxing.filter { $0 != G.lingWuxing(monthZhi: z, rule: .siji) }.map { "yueling|\(z)|\($0)" }
            }
        case .jieqi: return G.jieOfMonth.map { "jieqi|\($0)" } + MingliTables.monthOrder.map { "jieqi|\($0)" }
        case .wudun: return G.gan.flatMap { y in MingliTables.monthOrder.map { "wudun|\(y)|\($0)" } }
        }
    }

    static func kind(ofKey key: String) -> Kind? { key.split(separator: "|").first.flatMap { Kind(rawValue: String($0)) } }

    // MARK: 出一题

    /// 给种子出一题(这一种里随机挑一个题键)。
    static func one(_ k: Kind, seed: UInt64) -> QuizItem? {
        var rng = QuizRNG(seed: seed)
        let ks = keys(k)
        guard !ks.isEmpty else { return nil }
        return item(ks[Int(rng.next() % UInt64(ks.count))], rng: &rng)
    }

    /// 几种题的全部题目(一轮从中挑)。
    static func bank(_ kinds: [Kind], rng: inout QuizRNG) -> [QuizItem] {
        kinds.flatMap { k in keys(k).compactMap { item($0, rng: &rng) } }
    }

    /// 混着考的一轮:先出还不会的,其余按题型轮着取(题量大的题型不至于占满一轮)。单一题型照 QuizMaker.round。
    static func round(_ items: [QuizItem], kinds: [Kind], recs: [String: ReciteStore.Rec], size: Int = QuizMaker.roundSize, rng: inout QuizRNG) -> [QuizItem] {
        guard kinds.count > 1 else { return QuizMaker.round(items, recs: recs, size: size, rng: &rng) }
        let wrong = items.filter { recs[$0.id].map { !$0.known } ?? false }.shuffled(using: &rng)
        var out = Array(wrong.prefix(size))
        var used = Set(out.map(\.id))
        var byKind: [Kind: [QuizItem]] = [:]
        for k in kinds {
            let mine = items.filter { $0.ref?.kind == k && !used.contains($0.id) }
            let fresh = mine.filter { recs[$0.id] == nil }.shuffled(using: &rng)
            let known = mine.filter { recs[$0.id] != nil }.sorted { (recs[$0.id]?.touched ?? 0) < (recs[$1.id]?.touched ?? 0) }
            byKind[k] = fresh + known
        }
        var order = kinds.shuffled(using: &rng)
        while out.count < size, !order.isEmpty {
            for k in order where out.count < size {
                guard var q = byKind[k], !q.isEmpty else { continue }
                let it = q.removeFirst()
                byKind[k] = q
                if used.insert(it.id).inserted { out.append(it) }
            }
            order = order.filter { !(byKind[$0] ?? []).isEmpty }
        }
        return out.shuffled(using: &rng)
    }

    /// 正确项在前、干扰项按偏好取三个(偏好的打乱后在前,其余打乱补上),打乱成四项。
    private static func four(_ right: String, prefer: [String], rest: [String], rng: inout QuizRNG) -> (choices: [QuizChoice], answer: Int)? {
        let pool = prefer.filter { $0 != right }.shuffled(using: &rng) + rest.filter { $0 != right && !prefer.contains($0) }.shuffled(using: &rng)
        return QuizMaker.choices(QuizChoice(text: right), from: pool.map { QuizChoice(text: $0) }, rng: &rng)
    }

    private static func make(_ key: String, _ k: Kind, prompt: String, question: String, choices: (choices: [QuizChoice], answer: Int)?,
                             source: String, extra: String? = nil, concepts: [String], seed: WidgetSeed, cap: String? = nil) -> QuizItem? {
        guard let c = choices else { return nil }
        var it = QuizItem(id: key, kind: .mingli, head: k.title, prompt: prompt, question: question, choices: c.choices, answer: c.answer,
                          source: source, extra: extra, at: StudyPack.Loc(ch: 0), cap: cap)
        it.ref = Ref(kind: k, concepts: concepts, widget: k.widget, seed: seed)
        return it
    }

    /// 环上相邻(±1、±2)的几个,作「更像」的干扰项。
    private static func near(_ arr: [String], _ x: String) -> [String] {
        guard let i = arr.firstIndex(of: x) else { return [] }
        let n = arr.count
        return [1, -1, 2, -2].map { arr[(i + $0 + n) % n] }
    }

    static func item(_ key: String, rng: inout QuizRNG) -> QuizItem? {
        let p = key.split(separator: "|").map(String.init)
        guard let k = p.first.flatMap(Kind.init(rawValue:)) else { return nil }
        switch k {
        case .shishen:
            guard p.count == 3, let right = G.shishen(day: p[1], other: p[2]), let rel = G.shishenKind(right),
                  let src = MingliTables.shishenSentence(day: p[1], other: p[2]) else { return nil }
            // 干扰项:同一类里阴阳相反的那一个优先
            let partner = G.shishenNames.filter { G.shishenKind($0) == rel }
            return make(key, k, prompt: "日主\(p[1])\(FW.comma)见\(p[2])是什么\(Q)", question: "十神里的哪一个",
                        choices: four(right, prefer: partner, rest: G.shishenNames, rng: &rng),
                        source: src, concepts: ["十神"], seed: WidgetSeed(pick: p[1], other: p[2]))
        case .shengke:
            guard p.count == 3, G.wuxing.contains(p[1]) else { return nil }
            let w = p[1]
            let right: String?, prompt: String
            switch p[2] {
            case "sheng": right = G.shengOf(w); prompt = "\(w)生什么\(Q)"
            case "shengby": right = G.shengBy(w); prompt = "什么生\(w)\(Q)"
            case "ke": right = G.keOf(w); prompt = "\(w)克什么\(Q)"
            case "keby": right = G.keBy(w); prompt = "什么克\(w)\(Q)"
            default: return nil
            }
            guard let r = right else { return nil }
            let sheng = p[2].hasPrefix("sheng")
            let (a, b) = p[2] == "sheng" || p[2] == "ke" ? (w, r) : (r, w)
            let chain = G.wuxing.compactMap { x in (sheng ? G.shengOf(x) : G.keOf(x)).map { x + (sheng ? "生" : "克") + $0 } }.joined(separator: FW.dun)
            let src = "\(a)\(sheng ? "生" : "克")\(b)。五行相\(sheng ? "生" : "克")\(FW.colon)\(chain)" + (sheng ? "\(FW.comma)挨着的相生。" : "\(FW.comma)隔一位的相克。")
            return make(key, k, prompt: prompt, question: "选一个五行",
                        choices: four(r, prefer: [], rest: G.wuxing.filter { $0 != w }, rng: &rng),
                        source: src, concepts: ["五行生克", "五行"], seed: WidgetSeed(pick: w))
        case .canggan:
            guard p.count == 2, let cs = G.cangGan(p[1]) else { return nil }
            let right = cs.joined(separator: FW.dun)
            let others = G.zhi.filter { $0 != p[1] }.compactMap { G.cangGan($0) }
            return make(key, k, prompt: "\(p[1])里藏哪几个干\(Q)", question: "选一组藏干",
                        choices: four(right, prefer: others.filter { $0.count == cs.count }.map { $0.joined(separator: FW.dun) },
                                      rest: others.map { $0.joined(separator: FW.dun) }, rng: &rng),
                        source: PillarCase.cangLine(p[1], cs), concepts: ["藏干", "人元"], seed: WidgetSeed(pick: p[1]))
        case .hechong:
            if p.count == 3, p[1] == "liuhe" {
                let z = p[2]
                guard let rel = MingliTables.zhiRelations(z), let lh = rel.liuhe else { return nil }
                // 干扰项:与它冲、害、刑、同局的几支更像
                let prefer = [rel.chong, rel.hai].compactMap { $0 } + (rel.xing?.others ?? []) + (rel.sanhe?.others ?? [])
                return make(key, k, prompt: "与\(z)六合的是哪一支\(Q)", question: "选一个地支",
                            choices: four(lh.partner, prefer: prefer, rest: G.zhi.filter { $0 != z }, rng: &rng),
                            source: liuheSentence(z, lh.partner), concepts: ["六合"], seed: WidgetSeed(pick: z))
            }
            guard p.count == 3, G.isZhi(p[1]), G.isZhi(p[2]), p[1] != p[2] else { return nil }
            let a = p[1], b = p[2]
            let r = zhiRelations(a, b)
            guard r.count == 1 || (r.isEmpty && !sameGroup(a, b)) else { return nil }
            let right = r.first ?? "都不是"
            guard let ans = hechongOptions.firstIndex(of: right) else { return nil }
            var it = make(key, k, prompt: "\(a)与\(b)是什么关系\(Q)", question: "在六合、六冲、相刑、相害里选",
                          choices: (hechongOptions.map { QuizChoice(text: $0) }, ans),
                          source: pairSentence(a, b, right), concepts: [["六合": "六合", "六冲": "六冲", "相刑": "三刑", "相害": "六害"][right] ?? "地支", "地支"],
                          seed: WidgetSeed(pick: a), cap: right)
            if right == "相刑", let x = G.xing.first(where: { $0.zhi.contains(a) && $0.zhi.contains(b) && !$0.isSelf }) { it?.ref?.seed = WidgetSeed(pick: x.zhi[0]) }
            return it
        case .ganhe:
            if p.count == 3, p[1] == "hua" {
                guard let h = G.ganHe.first(where: { $0.pair.joined() == p[2] }) else { return nil }
                return make(key, k, prompt: "\(h.pair[0])\(h.pair[1])合化什么\(Q)", question: "选一个五行",
                            choices: four(h.hua, prefer: [], rest: G.wuxing, rng: &rng),
                            source: ganHeSentence(h.pair[0]), concepts: ["天干五合", "五合"], seed: WidgetSeed(pick: h.pair[0]))
            }
            guard p.count == 2, let h = MingliTables.ganHe(p[1]) else { return nil }
            return make(key, k, prompt: "\(p[1])与哪个干相合\(Q)", question: "选一个天干",
                        choices: four(h.partner, prefer: [], rest: G.gan.filter { $0 != p[1] }, rng: &rng),
                        source: ganHeSentence(p[1]), concepts: ["天干五合", "五合"], seed: WidgetSeed(pick: p[1]))
        case .sanhe:
            guard p.count >= 2, let s = G.sanhe.first(where: { $0.ju == p[1] }) else { return nil }
            let src = sanheSentence(s)
            if p.count == 2 {
                return make(key, k, prompt: s.zhi.joined(separator: FW.dun) + "合成什么局\(Q)", question: "选一个局",
                            choices: four(s.ju + "局", prefer: [], rest: G.sanhe.map { $0.ju + "局" }, rng: &rng),
                            source: src, concepts: ["三合"], seed: WidgetSeed(pick: s.zhi[0]))
            }
            guard p.count == 3, s.zhi.contains(p[2]) else { return nil }
            let shown = s.zhi.filter { $0 != p[2] }
            // 干扰项:与这一局同一行的三会方里的支(亥子丑之于水局)更像
            let hui = G.sanhui.first { $0.fang == s.ju }?.zhi ?? []
            return make(key, k, prompt: shown.joined(separator: FW.dun) + "与哪一支合成\(s.ju)局\(Q)", question: "选一个地支",
                        choices: four(p[2], prefer: hui.filter { !s.zhi.contains($0) }, rest: G.zhi.filter { !shown.contains($0) }, rng: &rng),
                        source: src, concepts: ["三合"], seed: WidgetSeed(pick: shown[0]))
        case .nayin:
            guard p.count == 2, let g = MingliTables.nayinGroups.first(where: { $0.pair[0] == p[1] }) else { return nil }
            let all = MingliTables.nayinGroups
            // 干扰项:同一五行的另几个纳音(难一点)
            return make(key, k, prompt: g.pair.joined(separator: FW.dun) + "的纳音是\(Q)", question: "选一个纳音",
                        choices: four(g.name, prefer: all.filter { $0.wuxing == g.wuxing }.map(\.name), rest: all.map(\.name), rng: &rng),
                        source: g.sentence, concepts: ["纳音"], seed: WidgetSeed(pick: g.pair[0]))
        case .changsheng:
            guard p.count == 3, yangGan.contains(p[1]) else { return nil }
            let g = p[1]
            let extra = "只出阳干\u{FF1A}阳干的排法两说相同\u{FF1B}阴干两说不同\u{FF0C}不出题。"
            if p[2].hasPrefix("@") {
                let stage = String(p[2].dropFirst())
                guard let z = G.zhi.first(where: { G.changsheng(g, $0) == stage }) else { return nil }
                return make(key, k, prompt: "\(g)的\(stage)在哪一支\(Q)", question: "选一个地支",
                            choices: four(z, prefer: near(G.zhi, z), rest: G.zhi, rng: &rng),
                            source: changshengWalk(g, to: z), extra: extra, concepts: ["十二长生"], seed: WidgetSeed(pick: g, rule: 0))
            }
            guard let stage = G.changsheng(g, p[2]) else { return nil }
            return make(key, k, prompt: "\(g)在\(p[2])是哪一位\(Q)", question: "十二长生里的哪一位",
                        choices: four(stage, prefer: near(G.changshengNames, stage), rest: G.changshengNames, rng: &rng),
                        source: changshengWalk(g, to: p[2]), extra: extra, concepts: ["十二长生"], seed: WidgetSeed(pick: g, rule: 0))
        case .yueling:
            guard p.count >= 2, agreedMonths.contains(p[1]), let ling = G.lingWuxing(monthZhi: p[1], rule: .siji) else { return nil }
            let z = p[1]
            let m = monthLabel(z)
            let agree = "「土旺四季」「六月土旺」两说在这个月一致。"
            if p.count == 2 {
                return make(key, k, prompt: "\(m)哪一行当令\(Q)", question: "选一个五行",
                            choices: four(ling, prefer: [], rest: G.wuxing, rng: &rng),
                            source: "\(m)\(ling)当令。" + agree, concepts: ["月令"], seed: WidgetSeed(pick: z, rule: 0))
            }
            let w = p[2]
            guard p.count == 3, w != ling, let st = G.wangxiang(w, monthZhi: z, rule: .siji), st == G.wangxiang(w, monthZhi: z, rule: .liuyue) else { return nil }
            return make(key, k, prompt: "\(m)\(ling)当令\(FW.comma)此时\(w)是旺相休囚死里的哪一个\(Q)", question: "选一个",
                        choices: four(st, prefer: [], rest: G.wangxiangNames, rng: &rng),
                        source: "\(m)\(ling)当令。" + wangxiangWhy(ling, w, st) + agree, concepts: ["旺相休囚"], seed: WidgetSeed(pick: z, rule: 0))
        case .jieqi:
            guard p.count == 2 else { return nil }
            let months = MingliTables.monthOrder
            if let z = G.monthZhi(ofJie: p[1]) {
                return make(key, k, prompt: "\(p[1])起的是哪个月\(Q)", question: "选一个月",
                            choices: four(monthLabel(z), prefer: near(months, z).map(monthLabel), rest: months.map(monthLabel), rng: &rng),
                            source: jieSentence(z), extra: jieList, concepts: ["节气"], seed: WidgetSeed())
            }
            guard let j = G.jie(ofMonthZhi: p[1]) else { return nil }
            return make(key, k, prompt: "\(monthLabel(p[1]))以哪个节为始\(Q)", question: "选一个节",
                        choices: four(j, prefer: near(G.jieOfMonth, j), rest: G.jieOfMonth, rng: &rng),
                        source: jieSentence(p[1]), extra: jieList, concepts: ["节气"], seed: WidgetSeed())
        case .wudun:
            guard p.count == 3, let mg = G.monthGan(yearGan: p[1], monthZhi: p[2]) else { return nil }
            return make(key, k, prompt: "\(p[1])年的\(p[2])月\(FW.comma)月干是\(Q)", question: "选一个天干",
                        choices: four(mg, prefer: near(G.gan, mg), rest: G.gan, rng: &rng),
                        source: wudunSentence(p[1], p[2]), concepts: ["五虎遁", "月干", "节气"], seed: WidgetSeed(pick: p[1]))
        }
    }

    // MARK: 解析句(只陈述规则;与小表、命例盘的说明同一套句式)

    static func monthLabel(_ z: String) -> String { z + "月" + (MingliTables.monthName(z).map { LP + $0 + RP } ?? "") }

    static func liuheSentence(_ a: String, _ b: String) -> String {
        let all = G.liuhe.map { $0.pair.joined() }.joined(separator: FW.dun)
        guard let h = G.liuhe.first(where: { $0.pair.contains(a) && $0.pair.contains(b) }) else { return "" }
        let hua = h.hua.map { FW.comma + "化" + $0 + "。" } ?? (FW.semi + (h.note ?? "") + "。")
        return "\(a)与\(b)六合" + hua + "六合是" + all + "。"
    }

    static func pairSentence(_ a: String, _ b: String, _ rel: String) -> String {
        switch rel {
        case "六合": return liuheSentence(a, b)
        case "六冲": return "\(a)与\(b)六冲\(FW.colon)十二支里相隔六位。六冲是" + G.liuchong.map { $0.joined() }.joined(separator: FW.dun) + "。"
        case "相害": return "\(a)与\(b)相害。六害是" + G.liuhai.map { $0.joined() }.joined(separator: FW.dun) + "。"
        case "相刑":
            guard let x = G.xing.first(where: { $0.zhi.contains(a) && $0.zhi.contains(b) && !$0.isSelf }) else { return "" }
            return "\(a)与\(b)相刑\(FW.colon)同在" + x.zhi.joined(separator: FW.dun) + "这一刑里\(FW.comma)名为\(x.name)。"
        default: return "\(a)与\(b)不在六合、六冲、相刑、相害之列。"
        }
    }

    static func ganHeSentence(_ g: String) -> String {
        guard let h = MingliTables.ganHe(g) else { return "" }
        return "\(g)与\(h.partner)五合\(FW.comma)化\(h.hua)。天干五合是" + G.ganHe.map { $0.pair.joined() }.joined(separator: FW.dun) + "。"
    }

    /// 「申、子、辰三合水局：水长生在申、帝旺在子、墓在辰。」(三位由引擎以同一行的阳干算出;阳干两说相同)
    static func sanheSentence(_ s: G.SanHe) -> String {
        guard let yg = G.gan.first(where: { G.ganWuxing($0) == s.ju && G.yinYang($0) == "阳" }) else { return "" }
        let parts = s.zhi.enumerated().compactMap { i, z in G.changsheng(yg, z).map { (i == 0 ? s.ju : "") + $0 + "在" + z } }
        return s.zhi.joined(separator: FW.dun) + "三合\(s.ju)局\(FW.colon)" + parts.joined(separator: FW.dun) + "。"
    }

    /// 「甲为阳干，长生在亥，顺行：亥长生、子沐浴、丑冠带。」(从长生走到所问那一支)
    static func changshengWalk(_ g: String, to z: String) -> String {
        guard let start = MingliTables.changshengStart(g, rule: .yangShunYinNi), let s = G.zhiIndex(start.zhi), let t = G.zhiIndex(z) else { return "" }
        var steps: [String] = []
        var i = s
        while true {
            let zz = G.zhi[i]
            steps.append(zz + (G.changsheng(g, zz) ?? ""))
            if i == t { break }
            i = (i + 1) % 12
        }
        let tong = g == "戊" ? LP + "火土同宫\u{FF0C}与丙同起寅" + RP : ""
        return "\(g)为阳干\(FW.comma)长生在\(start.zhi)\(tong)\(FW.comma)顺行\(FW.colon)" + steps.joined(separator: FW.dun) + "。"
    }

    static func wangxiangWhy(_ ling: String, _ w: String, _ st: String) -> String {
        switch st {
        case "相": return "令所生者相\(FW.colon)\(ling)生\(w)\(FW.comma)所以\(w)相。"
        case "休": return "生令者休\(FW.colon)\(w)生\(ling)\(FW.comma)所以\(w)休。"
        case "囚": return "克令者囚\(FW.colon)\(w)克\(ling)\(FW.comma)所以\(w)囚。"
        case "死": return "令所克者死\(FW.colon)\(ling)克\(w)\(FW.comma)所以\(w)死。"
        default: return "当令者旺。"
        }
    }

    static func jieSentence(_ z: String) -> String {
        guard let j = G.jie(ofMonthZhi: z), let i = MingliTables.monthOrder.firstIndex(of: z) else { return "" }
        let next = MingliTables.monthOrder[(i + 1) % 12]
        return "\(j)起\(monthLabel(z))\(FW.comma)到\(G.jie(ofMonthZhi: next) ?? "")换\(next)月。"
    }
    /// 十二个节各起哪一月(解析下的小字)。
    static var jieList: String {
        "十二节\(FW.colon)" + MingliTables.monthOrder.compactMap { z in G.jie(ofMonthZhi: z).map { $0 + z } }.joined(separator: FW.dun) + "。"
    }

    /// 「甲、己之年，寅月起丙寅，逐月顺推，到辰月是戊辰。」
    static func wudunSentence(_ y: String, _ z: String) -> String {
        guard let grp = MingliTables.yearGanGroups.first(where: { $0.contains(y) }), let first = G.monthGan(yearGan: y, monthZhi: "寅"),
              let mg = G.monthGan(yearGan: y, monthZhi: z) else { return "" }
        let head = grp.joined(separator: FW.dun) + "之年\(FW.comma)寅月起\(first)寅"
        return z == "寅" ? head + "。" : head + "\(FW.comma)逐月顺推\(FW.comma)到\(z)月是\(mg)\(z)。"
    }
}

// MARK: 自测配图(观数第 3 批 §4 第 5 条)

extension MingliQuiz {
    /// 这一题配的图(MingliKit 的件,与阅读页「本章图」同一个视图 FigKitView):
    ///  · 合冲刑害 / 三合:出支环,答前只亮题里的几支、不画线;答完画出那条关系(只画这几支之间的)。
    ///  · 十神:答完出十神盘(日主居中,题里那个干点亮)——答前出盘等于把答案摆出来。
    ///  · 十二长生:答完出长生轮,停在题里的干、点亮题里的支。
    /// 别的题型不配图(nil)。纯函数,DeskTests/MingliQuizFigureTests 核。
    static func figure(_ key: String, answered: Bool) -> StudyPack.Fig? {
        let p = key.split(separator: "|").map(String.init)
        guard let kind = p.first.flatMap(Kind.init(rawValue:)) else { return nil }
        func zhi(_ s: StudyPack.FigState, _ lit: [String]) -> StudyPack.Fig { StudyPack.Fig(ch: 0, kit: "zhi", s: s, lit: lit) }
        switch kind {
        case .hechong where p.count == 3 && p[1] == "liuhe":
            let z = p[2]
            guard let partner = G.liuhe.first(where: { $0.pair.contains(z) })?.pair.first(where: { $0 != z }) else { return nil }
            return answered ? zhi(StudyPack.FigState(show: ["liuhe"], among: [z, partner]), [z, partner]) : zhi(StudyPack.FigState(show: []), [z])
        case .hechong where p.count == 3:
            let (a, b) = (p[1], p[2])
            guard G.isZhi(a), G.isZhi(b) else { return nil }
            return zhi(StudyPack.FigState(show: answered ? ["chong", "liuhe", "xing", "hai"] : [], among: [a, b]), [a, b])
        case .sanhe:
            guard p.count >= 2, let g = G.sanhe.first(where: { $0.ju == p[1] }) else { return nil }
            if answered { return zhi(StudyPack.FigState(show: ["sanhe"], among: g.zhi), g.zhi) }
            return p.count == 3 ? zhi(StudyPack.FigState(show: []), [p[2]]) : nil
        case .shishen where p.count == 3 && answered:
            return StudyPack.Fig(ch: 0, kit: "shishen", s: StudyPack.FigState(pick: p[2], day: p[1]))
        case .changsheng where p.count == 3 && answered:
            let pick = G.isZhi(p[2]) ? p[2] : nil
            return StudyPack.Fig(ch: 0, kit: "changsheng", s: StudyPack.FigState(pick: pick, gan: p[1], rule: 0))
        default: return nil
        }
    }
}
