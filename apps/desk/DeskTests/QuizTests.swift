import XCTest
@testable import Desk

/// 自测出题(Model/Quiz.swift):六本随 App 带的读法包 + 内置内容包,各种题都出得来;四选一四项互不相同、恰一项正确;
/// 「这是谁说的」遮完不含答案;一轮的题数与先后。
final class QuizTests: XCTestCase {
    static let books = ["yijing", "daodejing", "lunyu", "sunzi", "zhuangzi", "guiguzi"]

    /// 随 App 带的那份读法包(不走 StudyStore:模拟器里可能留着下载过的旧包)。
    private func study(_ id: String) throws -> StudyPack {
        let u = try XCTUnwrap(Bundle.main.url(forResource: "\(id).study", withExtension: "json"), "\(id) 读法包没带进 App")
        return try JSONDecoder().decode(StudyPack.self, from: Data(contentsOf: u))
    }
    private func pack(_ id: String) throws -> BookPack {
        let dir = try XCTUnwrap(Bundle.main.url(forResource: "BundledPacks", withExtension: nil), "App 里没有内置内容包")
        struct M: Decodable { struct B: Decodable { var id: String; var file: String }; var books: [B] }
        let m = try JSONDecoder().decode(M.self, from: Data(contentsOf: dir.appendingPathComponent("manifest.json")))
        let f = try XCTUnwrap(m.books.first { $0.id == id }?.file)
        return try JSONDecoder().decode(BookPack.self, from: Data(contentsOf: dir.appendingPathComponent(f)))
    }

    /// 每本书点名的每种题都出得来,且出满一轮;打印各书各题的题数(交回说明里引)。
    func testEveryBookEveryKind() throws {
        let expect: [String: [String]] = [
            "yijing": ["gua-name", "next-line"], "daodejing": ["next-line"], "lunyu": ["next-line", "who-said", "whom"],
            "sunzi": ["next-line", "list-recall"], "guiguzi": ["next-line", "list-recall"], "zhuangzi": ["next-line", "chengyu-source"],
        ]
        for id in Self.books {
            let s = try study(id), p = try pack(id)
            XCTAssertEqual(s.quiz.map(\.kind), expect[id], "\(id) 点名的题型")
            for q in s.quiz {
                var rng = QuizRNG(seed: 7)
                let b = QuizMaker.bank(q, study: s, pack: p, rng: &rng)
                print("[quiz] \(id) · \(q.kind)\(q.recite.map { "(\($0))" } ?? "") · \(b.items.count) 题" + (b.why.map { " · \($0)" } ?? ""))
                XCTAssertGreaterThanOrEqual(b.items.count, QuizMaker.roundSize, "\(id) \(q.kind) 出不满一轮:\(b.why ?? "")")
                XCTAssertEqual(Set(b.items.map(\.id)).count, b.items.count, "\(id) \(q.kind) 题键重复")
                for it in b.items {
                    XCTAssertTrue(Self.books.contains(id))
                    XCTAssertNotNil(p.chapter(it.at.ch), "\(id) \(it.id) 去原文的章不存在")
                    if let seg = it.at.seg { XCTAssertNotNil(p.chapter(it.at.ch)?.segs[safe: seg], "\(id) \(it.id) 段不存在") }
                    if it.kind == .listRecall {
                        XCTAssertTrue((3...12).contains(it.list.count), "\(it.id) 项数")
                        XCTAssertFalse(it.isChoice)
                        continue
                    }
                    try assertFourChoices(it, "\(id) \(it.id)")
                }
                var r2 = QuizRNG(seed: 9)
                XCTAssertEqual(QuizMaker.round(b.items, recs: [:], rng: &r2).count, QuizMaker.roundSize, "\(id) \(q.kind) 一轮 10 题")
            }
        }
    }

    private func assertFourChoices(_ it: QuizItem, _ at: String) throws {
        XCTAssertEqual(it.choices.count, 4, at + " 四项")
        XCTAssertEqual(Set(it.choices.map(\.text)).count, 4, at + " 四项互不相同")
        let right = try XCTUnwrap(it.correct, at + " 正确项下标")
        XCTAssertEqual(it.choices.filter { $0 == right }.count, 1, at + " 恰一项正确")
        if it.figureChoices || it.promptBinary != nil {
            XCTAssertEqual(Set(it.choices.compactMap(\.binary)).count, 4, at + " 四个卦画互不相同")
        }
    }

    func testWhoSaidMasking() throws {
        let s = try study("lunyu"), p = try pack("lunyu")
        let q = try XCTUnwrap(s.quiz.first { $0.kind == "who-said" })
        var rng = QuizRNG(seed: 3)
        let b = QuizMaker.bank(q, study: s, pack: p, rng: &rng)
        XCTAssertGreaterThan(b.items.count, 300)
        for it in b.items {
            let name = try XCTUnwrap(it.correct?.text)
            XCTAssertFalse(it.prompt.contains(name), "\(it.id) 遮完仍含「\(name)」:\(it.prompt)")
            XCTAssertTrue(it.prompt.contains(QuizMaker.mask), "\(it.id) 没遮")
            XCTAssertFalse(it.prompt.contains(String(repeating: QuizMaker.mask, count: QuizMaker.maskRun + 1)), "\(it.id) 方块格数随名字字数变:\(it.prompt)")
            XCTAssertFalse(QuizMaker.spokenMasked(it.prompt).contains(QuizMaker.mask))
        }
        // 孔子占比:一轮里不超过四成(连做二十轮)
        let kongzi = s.speaker("kongzi")!.name
        for seed in 1...20 {
            var r = QuizRNG(seed: UInt64(seed))
            let round = QuizMaker.round(b.items, recs: [:], rng: &r)
            XCTAssertEqual(round.count, 10)
            XCTAssertLessThanOrEqual(round.filter { $0.correct?.text == kongzi }.count, 4, "第 \(seed) 轮孔子过多")
        }
    }

    /// 「成语出自哪一则」:成语与则名相同或互为子串的不出(题面即答案;与网站 c16338e5 同)。
    func testChengyuGivesAway() throws {
        XCTAssertTrue(QuizMaker.chengyuGivesAway("庖丁解牛", "庖丁解牛"))
        XCTAssertTrue(QuizMaker.chengyuGivesAway("木鸡", "呆若木鸡"))
        XCTAssertTrue(QuizMaker.chengyuGivesAway("呆若木鸡", "木鸡"))
        XCTAssertFalse(QuizMaker.chengyuGivesAway("游刃有余", "庖丁解牛"))
        let s = try study("zhuangzi"), p = try pack("zhuangzi")
        let q = try XCTUnwrap(s.quiz.first { $0.kind == "chengyu-source" })
        var rng = QuizRNG(seed: 5)
        let b = QuizMaker.bank(q, study: s, pack: p, rng: &rng)
        XCTAssertFalse(b.items.isEmpty)
        for it in b.items {
            let cy = it.prompt.trimmingCharacters(in: CharacterSet(charactersIn: "「」")), name = try XCTUnwrap(it.correct?.text)
            XCTAssertFalse(cy.contains(name) || name.contains(cy), "\(it.id):「\(cy)」出自「\(name)」,题面即答案")
        }
    }

    func testMaskSpeaker() {
        let m = { (t: String, k: String, name: String, short: String?) in
            QuizMaker.maskSpeaker(t, says: [StudyPack.Say(k: k, who: "x", n: nil)], name: name, short: short, aliases: [])
        }
        XCTAssertEqual(m("子曰：学而时习之", "子曰", "孔子", "子"), "□□曰：学而时习之")
        XCTAssertEqual(m("曾子曰：吾日三省吾身", "曾子曰", "曾子", nil), "□□曰：吾日三省吾身")
        XCTAssertEqual(m("孔子对曰：举直错诸枉", "孔子对曰", "孔子", "子"), "□□对曰：举直错诸枉")
        // k 里没有名字:名字在段里别处,整段里遮掉
        XCTAssertEqual(m("子使漆雕开仕。对曰：吾斯之未能信", "对曰", "漆雕开", nil), "子使□□仕。对曰：吾斯之未能信")
        // k 里找不到名字:只遮第一个动词之前那一截(主语);动词以后是受话人,不遮(与网站 drill.js 4fea5c2a 同)
        XCTAssertEqual(m("夫子喟然叹曰：吾与点也", "夫子喟然叹曰", "孔子", "子"), "□□喟然叹曰：吾与点也")
        XCTAssertEqual(m("帝谓张弘策曰：可", "帝谓张弘策曰", "梁武帝", nil), "□□谓张弘策曰：可", "遮主语「帝」,不遮受话人")
        XCTAssertEqual(m("说燕文侯曰：燕东有朝鲜", "说燕文侯曰", "苏秦", nil), "说燕文侯曰：燕东有朝鲜", "主语省了:k 里一个不遮(题面不净的由出题处丢弃)")
        XCTAssertEqual(m("门人辞于荀卿曰：去之", "门人辞于荀卿曰", "某客", nil), "□□辞于荀卿曰：去之")
        XCTAssertEqual(m("曾子有疾，召门弟子曰：启予足", "召门弟子曰", "某人", nil), "曾子有疾，召门弟子曰：启予足", "「召」起头:门弟子是受话人")
        // 第 n 次出现
        let t = QuizMaker.maskSpeaker("子曰：甲。子曰：乙。", says: [StudyPack.Say(k: "子曰", who: "x", n: 2)], name: "孔子", short: "子", aliases: [])
        XCTAssertEqual(t, "子曰：甲。□□曰：乙。", "一字的「子」也显两格,格数不透露字数")
        XCTAssertEqual(QuizMaker.spokenMasked("□□曰：可"), "某某曰：可")
    }

    func testSplitAndQuestion() {
        XCTAssertEqual(QuizMaker.splitLine("道可道，非常道")?.upper, "道可道，")
        XCTAssertEqual(QuizMaker.splitLine("道可道，非常道")?.lower, "非常道")
        XCTAssertEqual(QuizMaker.splitLine("象曰：天行健，君子以自强不息。")?.upper, "象曰：天行健，")
        XCTAssertEqual(QuizMaker.splitLine("象曰：天行健，君子以自强不息。")?.lower, "君子以自强不息。")
        XCTAssertEqual(QuizMaker.splitLine("象曰：山上有泽，咸；君子以虚受人。")?.upper, "象曰：山上有泽，咸；")
        XCTAssertEqual(QuizMaker.splitLine("象曰：山上有泽，咸；君子以虚受人。")?.lower, "君子以虚受人。")
        XCTAssertNil(QuizMaker.splitLine("上善若水"))
        XCTAssertEqual(QuizMaker.listQuestion("五事", count: 5), "五事是哪五事？")
        XCTAssertEqual(QuizMaker.listQuestion("将之五德", count: 5), "将之五德是哪五德？")
        XCTAssertEqual(QuizMaker.listQuestion("诡道十二", count: 12), "诡道十二是哪十二项？")
        XCTAssertEqual(QuizMaker.listQuestion("阳之言（曰始）", count: 9), "阳之言（曰始）是哪九项？")
    }

    /// 认卦:干扰项上卦或下卦与本卦相同(各有七卦可取,三项都该是);答后的「上卦某 · 下卦某」对。
    func testGuaDistractors() throws {
        let s = try study("yijing"), p = try pack("yijing")
        let q = try XCTUnwrap(s.quiz.first { $0.kind == "gua-name" })
        var rng = QuizRNG(seed: 11)
        let b = QuizMaker.bank(q, study: s, pack: p, rng: &rng)
        XCTAssertEqual(b.items.count, 64)
        var byFigure = 0
        for it in b.items {
            let right = try XCTUnwrap(it.correct?.binary)
            for c in it.choices where c.binary != right {
                let x = try XCTUnwrap(c.binary)
                XCTAssertTrue(x.prefix(3) == right.prefix(3) || x.suffix(3) == right.suffix(3), "\(it.id) 干扰项 \(c.text) 上下卦都不同")
            }
            if it.promptBinary != nil { byFigure += 1; XCTAssertFalse(it.figureChoices) } else { XCTAssertTrue(it.figureChoices); XCTAssertEqual(it.prompt, it.correct?.text) }
        }
        XCTAssertGreaterThan(byFigure, 10); XCTAssertLessThan(byFigure, 54)   // 两种变体都出
        let qian = try XCTUnwrap(b.items.first { $0.id == "1" })
        XCTAssertEqual(qian.extra, "上卦乾 · 下卦乾")
        let tai = try XCTUnwrap(b.items.first { $0.id == "11" })
        XCTAssertEqual(tai.extra, "上卦坤 · 下卦乾")
    }

    /// 一轮的先后:还不会的先出,再出没做过的,会了的最后;不足 10 题有几题出几题。
    func testRoundOrder() {
        let items = (1...15).map { i in QuizItem(id: "\(i)", kind: .nextLine, head: "", prompt: "", question: "", source: "", at: StudyPack.Loc(ch: 1)) }
        var recs: [String: ReciteStore.Rec] = [:]
        for i in 1...8 { var r = ReciteStore.Rec(); r.n = 1; r.last = Double(i); recs["\(i)"] = r }        // 1–8 会了
        var w = ReciteStore.Rec(); w.again = 5; recs["9"] = w                                             // 9 还不会
        var rng = QuizRNG(seed: 1)
        let r = QuizMaker.round(items, recs: recs, rng: &rng)
        XCTAssertEqual(r.count, 10)
        XCTAssertEqual(r.first?.id, "9")
        XCTAssertEqual(Set(r[1...6].map(\.id)), Set(["10", "11", "12", "13", "14", "15"]))
        XCTAssertEqual(r[7...].map(\.id), ["1", "2", "3"])       // 会了的按最久没碰的
        var r2 = QuizRNG(seed: 1)
        XCTAssertEqual(QuizMaker.round(Array(items.prefix(4)), recs: [:], rng: &r2).count, 4)
    }
}
