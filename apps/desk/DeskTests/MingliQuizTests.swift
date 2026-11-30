import XCTest
@testable import Desk

/// 命理底座的客观题(Model/MingliQuiz.swift)与论语「这是对谁说的」(Model/Quiz.swift 的 whom)。
/// 命理:每种题型穷举全部题键、每个题键换几个种子出题,另以几百个种子随机出题,逐题核——
/// 答案由引擎另算一遍对得上、选项里恰有一个对、干扰项都不对(也由引擎核)、题干不出两说不一的月份与阴干的长生、
/// 合冲刑害不出同时有两种关系的那几对;我方文字里没有吉凶一类的话。
final class MingliQuizTests: XCTestCase {
    typealias G = GanzhiRules
    typealias K = MingliQuiz.Kind

    /// 引擎另算:这一题哪些选项算对(题键 → 可接受的答案)。与出题代码分开写,不调 MingliQuiz 的出题函数。
    private func accepted(_ key: String) -> Set<String> {
        let p = key.split(separator: "|").map(String.init)
        switch p[0] {
        case "shishen": return [G.shishen(day: p[1], other: p[2])!]
        case "shengke":
            switch p[2] {
            case "sheng": return [G.shengOf(p[1])!]
            case "shengby": return [G.shengBy(p[1])!]
            case "ke": return [G.keOf(p[1])!]
            default: return [G.keBy(p[1])!]
            }
        case "canggan": return [G.cangGan(p[1])!.joined(separator: FW.dun)]
        case "hechong":
            if p[1] == "liuhe" { return Set(G.zhi.filter { G.isLiuhe(p[2], $0) }) }
            let r = MingliQuiz.zhiRelations(p[1], p[2])
            return r.isEmpty ? ["都不是"] : Set(r)
        case "ganhe":
            if p[1] == "hua" { return [G.ganHe.first { $0.pair.joined() == p[2] }!.hua] }
            return Set(G.gan.filter { G.isGanHe(p[1], $0) })
        case "sanhe":
            let s = G.sanhe.first { $0.ju == p[1] }!
            if p.count == 2 { return [s.ju + "局"] }
            let shown = s.zhi.filter { $0 != p[2] }
            return Set(G.zhi.filter { z in !shown.contains(z) && G.sanhe.contains { $0.ju == p[1] && Set($0.zhi) == Set(shown + [z]) } })
        case "nayin": return [G.nayin(p[1])!]
        case "changsheng":
            if p[2].hasPrefix("@") { let st = String(p[2].dropFirst()); return Set(G.zhi.filter { G.changsheng(p[1], $0) == st }) }
            return [G.changsheng(p[1], p[2])!]
        case "yueling":
            if p.count == 2 { return [G.lingWuxing(monthZhi: p[1], rule: .siji)!] }
            return [G.wangxiang(p[2], monthZhi: p[1], rule: .siji)!]
        case "jieqi":
            if let z = G.monthZhi(ofJie: p[1]) { return [MingliQuiz.monthLabel(z)] }
            return [G.jie(ofMonthZhi: p[1])!]
        case "wudun": return [G.monthGan(yearGan: p[1], monthZhi: p[2])!]
        default: return []
        }
    }

    private static let banned = ["此命", "富贵", "吉", "凶", "命好", "命坏", "成败", "贫贱", "寿夭", "主贵", "主富"]

    private func check(_ it: QuizItem, _ at: String) {
        let ok = accepted(it.id)
        XCTAssertFalse(ok.isEmpty, at + " 引擎算不出答案")
        let pentad = it.id.hasPrefix("hechong|") && !it.id.hasPrefix("hechong|liuhe")
        XCTAssertEqual(it.choices.count, pentad ? 5 : 4, at + " 选项数")
        XCTAssertEqual(Set(it.choices.map(\.text)).count, it.choices.count, at + " 选项互不相同")
        guard let right = it.correct else { return XCTFail(at + " 没有正确项") }
        XCTAssertTrue(ok.contains(right.text), at + " 答案「\(right.text)」引擎不认(应为 \(ok))")
        XCTAssertEqual(it.choices.filter { ok.contains($0.text) }.count, 1, at + " 选项里恰一项对")
        XCTAssertEqual(it.kind, .mingli)
        XCTAssertEqual(it.ref?.kind.rawValue, String(it.id.split(separator: "|")[0]), at + " 题型")
        for t in [it.prompt, it.question, it.source, it.extra ?? ""] {
            for w in Self.banned { XCTAssertFalse(t.contains(w), at + " 文字里有「\(w)」:\(t)") }
        }
        XCTAssertFalse(it.source.isEmpty, at + " 没有解析")
    }

    /// 每种题型穷举全部题键,每个题键换三个种子出题,逐题核;打印各题型可出的题数(交回说明里引)。
    func testExhaustive() {
        var total = 0
        for k in K.allCases {
            let keys = MingliQuiz.keys(k)
            XCTAssertEqual(Set(keys).count, keys.count, "\(k) 题键重复")
            XCTAssertGreaterThanOrEqual(keys.count, QuizMaker.roundSize, "\(k) 出不满一轮")
            for key in keys {
                for seed in [1, 2, 3] as [UInt64] {
                    var r = QuizRNG(seed: seed)
                    guard let it = MingliQuiz.item(key, rng: &r) else { XCTFail("\(key) 出不了题"); continue }
                    XCTAssertEqual(it.id, key)
                    check(it, key)
                }
            }
            print("[mingli-quiz] \(k.rawValue) \(k.title) · \(keys.count) 题")
            total += keys.count
        }
        print("[mingli-quiz] 合计 \(total) 题")
    }

    /// 几百个种子随机出题(one):同上逐题核。
    func testRandomSeeds() {
        for k in K.allCases {
            for seed in 1...300 {
                guard let it = MingliQuiz.one(k, seed: UInt64(seed)) else { XCTFail("\(k) 种子 \(seed) 出不了题"); continue }
                check(it, "\(k) 种子 \(seed) \(it.id)")
            }
        }
    }

    /// 两说不一的不出:月令只出两说当令一致的月(辰、戌、丑不出),十二长生只出阳干。
    func testNoDisputed() {
        XCTAssertEqual(Set(MingliQuiz.agreedMonths), Set(["寅", "卯", "巳", "午", "未", "申", "酉", "亥", "子"]))
        for key in MingliQuiz.keys(.yueling) {
            var r = QuizRNG(seed: 1)
            let it = MingliQuiz.item(key, rng: &r)!
            for z in ["辰", "戌", "丑"] { XCTAssertFalse(it.prompt.contains(z + "月"), "\(key) 题干出了\(z)月") }
            let p = key.split(separator: "|").map(String.init)
            if p.count == 3 { XCTAssertEqual(G.wangxiang(p[2], monthZhi: p[1], rule: .siji), G.wangxiang(p[2], monthZhi: p[1], rule: .liuyue)) }
        }
        let yin = Set(G.gan.filter { G.yinYang($0) == "阴" })
        for key in MingliQuiz.keys(.changsheng) {
            let g = String(key.split(separator: "|")[1])
            XCTAssertFalse(yin.contains(g), "\(key) 出了阴干")
            var r = QuizRNG(seed: 1)
            let it = MingliQuiz.item(key, rng: &r)!
            for y in yin { XCTAssertFalse(it.prompt.contains(y), "\(key) 题干里有阴干\(y)") }
            XCTAssertFalse(MingliTables.changshengRulesDiffer(g), "\(g) 两说不同")
        }
        // 阴干、辰月的题键给了也出不了
        var r = QuizRNG(seed: 1)
        XCTAssertNil(MingliQuiz.item("changsheng|乙|午", rng: &r))
        XCTAssertNil(MingliQuiz.item("yueling|辰", rng: &r))
        XCTAssertNil(MingliQuiz.item("yueling|丑|水", rng: &r))
    }

    /// 合冲刑害:同时有两种关系的那几对不出(寅巳刑害、寅申刑冲、巳申刑合、丑未刑冲);同局同方的不拿来答「都不是」。
    func testHechongPairs() {
        let pairs = MingliQuiz.hechongPairs.map { $0.0 + $0.1 }
        for bad in ["寅巳", "寅申", "巳申", "丑未"] { XCTAssertFalse(pairs.contains(bad), "\(bad) 兼两种关系,不该出") }
        for (a, b) in MingliQuiz.hechongPairs {
            XCTAssertLessThanOrEqual(MingliQuiz.zhiRelations(a, b).count, 1, "\(a)\(b)")
            if MingliQuiz.zhiRelations(a, b).isEmpty { XCTAssertFalse(MingliQuiz.sameGroup(a, b), "\(a)\(b) 同局同方却答都不是") }
        }
        var all = 0
        for i in 0..<12 { for j in (i + 1)..<12 where MingliQuiz.zhiRelations(G.zhi[i], G.zhi[j]).count >= 2 { all += 1 } }
        XCTAssertEqual(all, 4, "兼两种关系的对数")
        // 几样都有
        let ans = Dictionary(grouping: MingliQuiz.keys(.hechong).filter { !$0.contains("liuhe|") }, by: { accepted($0).first! }).mapValues(\.count)
        print("[mingli-quiz] 合冲刑害按答案:", ans.sorted { $0.key < $1.key })
        for r in MingliQuiz.hechongOptions { XCTAssertGreaterThan(ans[r] ?? 0, 0, "没有答「\(r)」的题") }
        var rr = QuizRNG(seed: 4)
        let it = MingliQuiz.item("hechong|子|午", rng: &rr)!
        XCTAssertEqual(it.choices.map(\.text), MingliQuiz.hechongOptions)
        XCTAssertEqual(it.correct?.text, "六冲")
    }

    /// 解析句与小表、命例盘同一套句式;干扰项的偏好(十神取同类阴阳相反的那个、纳音取同五行)。
    func testSentencesAndDistractors() {
        var r = QuizRNG(seed: 1)
        let ss = MingliQuiz.item("shishen|甲|庚", rng: &r)!
        XCTAssertEqual(ss.source, "庚\u{FF1A}金。日主甲属木\u{FF0C}金克木\u{FF0C}同为阳\u{FF0C}所以是七杀。")
        XCTAssertTrue(ss.choices.map(\.text).contains("正官"), "七杀题的干扰项要有正官")
        XCTAssertEqual(ss.ref?.seed, WidgetSeed(pick: "甲", other: "庚"))
        XCTAssertEqual(MingliQuiz.sanheSentence(G.sanhe[0]), "申、子、辰三合水局\u{FF1A}水长生在申、帝旺在子、墓在辰。")
        XCTAssertEqual(MingliQuiz.changshengWalk("甲", to: "子"), "甲为阳干\u{FF0C}长生在亥\u{FF0C}顺行\u{FF1A}亥长生、子沐浴。")
        XCTAssertEqual(MingliQuiz.wudunSentence("甲", "辰"), "甲、己之年\u{FF0C}寅月起丙寅\u{FF0C}逐月顺推\u{FF0C}到辰月是戊辰。")
        for seed in 1...50 {
            var rr = QuizRNG(seed: UInt64(seed))
            let ny = MingliQuiz.item("nayin|甲子", rng: &rr)!
            for c in ny.choices { XCTAssertTrue(MingliTables.nayinGroups.contains { $0.name == c.text && $0.wuxing == "金" }, "纳音干扰项不同五行:\(c.text)") }
        }
    }

    /// 混着考的一轮:10 题、不重复、各题型轮着出。
    func testMixedRound() {
        var rng = QuizRNG(seed: 5)
        let bank = MingliQuiz.bank(K.allCases, rng: &rng)
        XCTAssertEqual(bank.count, K.allCases.reduce(0) { $0 + MingliQuiz.keys($1).count })
        for seed in 1...30 {
            var r = QuizRNG(seed: UInt64(seed))
            let round = MingliQuiz.round(bank, kinds: K.allCases, recs: [:], rng: &r)
            XCTAssertEqual(round.count, 10)
            XCTAssertEqual(Set(round.map(\.id)).count, 10)
            XCTAssertEqual(Set(round.compactMap(\.ref?.kind)).count, 10, "十种题型各一题")
        }
        // 还不会的先出
        var recs: [String: ReciteStore.Rec] = [:]
        var w = ReciteStore.Rec(); w.again = 1; recs["nayin|甲子"] = w
        var r = QuizRNG(seed: 2)
        XCTAssertTrue(MingliQuiz.round(bank, kinds: K.allCases, recs: recs, rng: &r).contains { $0.id == "nayin|甲子" })
        // 单一题型:合冲刑害同一答案不超过四成
        var r2 = QuizRNG(seed: 3)
        let hb = MingliQuiz.bank([.hechong], rng: &r2)
        for seed in 1...30 {
            var rr = QuizRNG(seed: UInt64(seed))
            let one = MingliQuiz.round(hb, kinds: [.hechong], recs: [:], rng: &rr)
            XCTAssertEqual(one.count, 10)
            XCTAssertLessThanOrEqual(one.filter { $0.cap == "都不是" }.count, 4)
        }
        XCTAssertEqual(QuizStore.key(group: MingliQuiz.group, .shishen), "desk.quiz.mingli|shishen")
    }

    // MARK: 这是对谁说的

    private func lunyu() throws -> (StudyPack, BookPack) {
        let u = try XCTUnwrap(Bundle.main.url(forResource: "lunyu.study", withExtension: "json"))
        let s = try JSONDecoder().decode(StudyPack.self, from: Data(contentsOf: u))
        let dir = try XCTUnwrap(Bundle.main.url(forResource: "BundledPacks", withExtension: nil))
        struct M: Decodable { struct B: Decodable { var id: String; var file: String }; var books: [B] }
        let m = try JSONDecoder().decode(M.self, from: Data(contentsOf: dir.appendingPathComponent("manifest.json")))
        let f = try XCTUnwrap(m.books.first { $0.id == "lunyu" }?.file)
        return (s, try JSONDecoder().decode(BookPack.self, from: Data(contentsOf: dir.appendingPathComponent(f))))
    }

    func testWhomDecode() throws {
        let json = #"{"book":"x","v":1,"quiz":[{"kind":"whom","title":"这是对谁说的","items":[{"ch":2,"seg":5,"k":"父母","who":"mengwubo"}]},{"kind":"next-line","title":"接下句"}]}"#
        let s = try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
        XCTAssertEqual(s.quiz.map(\.kind), ["whom", "next-line"], "带 items 的 whom 不连累别的题型")
        XCTAssertEqual(s.quiz[0].items?.first?.who, "mengwubo")
        XCTAssertEqual(s.quiz[0].items?.first?.loc, StudyPack.Loc(ch: 2, seg: 5, k: "父母"))
        XCTAssertEqual(QuizKind(rawValue: "whom"), .whom)
    }

    func testWhomBank() throws {
        let (s, p) = try lunyu()
        let q = try XCTUnwrap(s.quiz.first { $0.kind == "whom" })
        XCTAssertEqual(q.items?.count, 32)
        for seed in 1...20 {
            var rng = QuizRNG(seed: UInt64(seed))
            let b = QuizMaker.bank(q, study: s, pack: p, rng: &rng)
            XCTAssertNil(b.why, b.why ?? "")
            XCTAssertEqual(b.items.count, 32)
            for it in b.items {
                let ref = try XCTUnwrap(q.items?.first { "\($0.ch).\($0.seg ?? -1)" == it.id })
                let name = try XCTUnwrap(s.speaker(ref.who ?? "")?.name)
                XCTAssertEqual(it.kind, .whom)
                XCTAssertEqual(it.choices.count, 4)
                XCTAssertEqual(Set(it.choices.map(\.text)).count, 4)
                XCTAssertEqual(it.correct?.text, name, "\(it.id) 答案")
                XCTAssertEqual(it.choices.filter { $0.text == name }.count, 1, "\(it.id) 干扰项里不许有正确答案")
                XCTAssertFalse(it.choices.contains { $0.text == "孔子" }, "\(it.id) 孔子不作选项")
                XCTAssertTrue(it.prompt.contains(ref.k ?? "~"), "\(it.id) 题面是答语")
                XCTAssertFalse(it.prompt.contains(name), "\(it.id) 题面泄底")
                XCTAssertTrue(it.context?.contains(ref.k ?? "~") == true)
                XCTAssertEqual(it.at, ref.loc)
            }
        }
        // 同一章里开过口的人优先:2.6 子游问孝那一章(为政)有十来位开口的人,干扰项三个都该是为政篇里开过口的
        var rng = QuizRNG(seed: 3)
        let b = QuizMaker.bank(q, study: s, pack: p, rng: &rng)
        let it = try XCTUnwrap(b.items.first { $0.id == "2.6" })
        let local = Set(s.marks(ch: 2).values.flatMap(\.says).compactMap { s.speaker($0.who)?.name })
        for c in it.choices { XCTAssertTrue(local.contains(c.text), "2.6 干扰项「\(c.text)」不在为政篇里开过口") }
        // 不够 12 条不出
        var q2 = q
        q2.items = Array(q.items!.prefix(11))
        var r2 = QuizRNG(seed: 1)
        XCTAssertTrue(QuizMaker.bank(q2, study: s, pack: p, rng: &r2).items.isEmpty)
    }
}
