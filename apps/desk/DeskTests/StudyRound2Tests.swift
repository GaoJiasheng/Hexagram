import XCTest
@testable import Desk

/// 第二轮读法界面单第二批(规格 docs/desk-reading-spec.md §8.1b、§8.8 W2 / W3 / W6 / W7):
/// 设辞说话人(kind role)不进自测与「只看一个人」、方的汇读定义段在前、信心铭 / 菜根谭后集的切句。
/// 切句用的是这两本书内容包里的原句(public/desk/v1 的 xinxinming / caigentan 内容包,与读法包「名句」组的落点同一处),不凭记忆写。
@MainActor
final class StudyRound2Tests: XCTestCase {

    // MARK: 切句(接下句 / 背诵)

    /// 信心铭:四字句之间只有两个空格、没有标点。一段空白算一处停顿,空白随上一句。
    func testXinxinmingClauses() {
        let o = "至道无难  唯嫌拣择  但莫憎爱  洞然明白  毫厘有差  天地悬隔"      // 信心铭第 1 章第 0 段
        let cl = ReciteDeck.clauses(o)
        XCTAssertEqual(cl.map { $0.trimmingCharacters(in: .whitespaces) }, ["至道无难", "唯嫌拣择", "但莫憎爱", "洞然明白", "毫厘有差", "天地悬隔"])
        XCTAssertEqual(cl.joined(), o, "切句不增删字")
        // 接下句:两句一条上下各一句;四句一条从中间切(前后两半对仗)
        XCTAssertEqual(QuizMaker.splitLine("毫厘有差  天地悬隔")?.upper, "毫厘有差")
        XCTAssertEqual(QuizMaker.splitLine("毫厘有差  天地悬隔")?.lower, "天地悬隔")
        let four = QuizMaker.splitLine("至道无难  唯嫌拣择  但莫憎爱  洞然明白")
        XCTAssertEqual(four?.upper, "至道无难  唯嫌拣择")
        XCTAssertEqual(four?.lower, "但莫憎爱  洞然明白")
        let eye = QuizMaker.splitLine("眼若不眠  诸梦自除  心若不异  万法一如")
        XCTAssertEqual(eye?.upper, "眼若不眠  诸梦自除")
        XCTAssertEqual(eye?.lower, "心若不异  万法一如")
    }

    /// 菜根谭后集:底本拿顿号当逗号,全条没有一个逗号。有句末标点时顿号算停顿。
    func testCaigentanHoujiClauses() {
        let a = "谭山林之乐者、未必真得山林之趣。厌名利之谈者、未必尽忘名利之情。"      // 第 2 章第 1 段
        XCTAssertEqual(ReciteDeck.clauses(a), ["谭山林之乐者、", "未必真得山林之趣。", "厌名利之谈者、", "未必尽忘名利之情。"])
        XCTAssertEqual(QuizMaker.splitLine(a)?.upper, "谭山林之乐者、未必真得山林之趣。")
        XCTAssertEqual(QuizMaker.splitLine(a)?.lower, "厌名利之谈者、未必尽忘名利之情。")
        // 一句四截、前后两半对仗:从中间切,不再只切出第一截(旧切法把整条当一句,出不了题)
        let b = "听静夜之钟声、唤醒梦中之梦、观澄潭之月影、窥见身外之身。"      // 第 2 章第 6 段
        XCTAssertEqual(ReciteDeck.clauses(b).count, 4)
        XCTAssertEqual(QuizMaker.splitLine(b)?.upper, "听静夜之钟声、唤醒梦中之梦、")
        XCTAssertEqual(QuizMaker.splitLine(b)?.lower, "观澄潭之月影、窥见身外之身。")
        let c = "宠辱不惊、闲看庭前花开花落。去留无意、漫随天外云巻云舒。"      // 第 2 章第 69 段
        XCTAssertEqual(QuizMaker.splitLine(c)?.upper, "宠辱不惊、闲看庭前花开花落。")
        XCTAssertEqual(QuizMaker.splitLine(c)?.lower, "去留无意、漫随天外云巻云舒。")
        // 四截但前后不对仗(3·3·3·3 之后另起「知此」):照旧切在句号上
        let d = "伏久者、飞必高、开先者、谢独早。知此、可以免蹭蹬之忧、可以消躁急之念。"      // 第 2 章第 76 段
        XCTAssertEqual(QuizMaker.splitLine(d)?.upper, "伏久者、飞必高、开先者、谢独早。")
    }

    /// 有逗号的照旧不断顿号(连举照一句背);没有句末标点的顿号连举也不断。
    func testDunKeptWithComma() {
        XCTAssertEqual(ReciteDeck.clauses("居善地、心善渊，与善仁、言善信。"), ["居善地、心善渊，", "与善仁、言善信。"])
        XCTAssertEqual(ReciteDeck.clauses("贫穷布施难、豪贵学道难"), ["贫穷布施难、豪贵学道难"])
        // 没有逗号、有句号,但顿号两边有不到四个字的一截:是连举,不断(吴子「先明四轻、二重、一信」)
        XCTAssertEqual(ReciteDeck.clauses("先明四轻、二重、一信。"), ["先明四轻、二重、一信。"])
        // 句数成双但前后两半字数不一样的不从中间切(只取第一句,同旧做法)
        XCTAssertEqual(QuizMaker.splitLine("知人者智，自知者明，胜人者有力，自胜者强。")?.upper, "知人者智，")
    }

    // MARK: 设辞说话人(kind role)

    private func lunyu() throws -> (StudyPack, BookPack) {
        let u = try XCTUnwrap(Bundle.main.url(forResource: "lunyu.study", withExtension: "json"))
        let s = try JSONDecoder().decode(StudyPack.self, from: Data(contentsOf: u))
        let dir = try XCTUnwrap(Bundle.main.url(forResource: "BundledPacks", withExtension: nil))
        struct M: Decodable { struct B: Decodable { var id: String; var file: String }; var books: [B] }
        let m = try JSONDecoder().decode(M.self, from: Data(contentsOf: dir.appendingPathComponent("manifest.json")))
        let f = try XCTUnwrap(m.books.first { $0.id == "lunyu" }?.file)
        return (s, try JSONDecoder().decode(BookPack.self, from: Data(contentsOf: dir.appendingPathComponent(f))))
    }

    /// 把论语里的子贡、引书之外再标成设辞(role)试:「这是谁说的」里既不当答案也不当干扰项,「只看一个人」与排名里没有他。
    func testRoleSpeakerExcluded() throws {
        var (s, p) = try lunyu()
        let role = "zigong", name = try XCTUnwrap(s.speaker(role)?.name)
        var before = QuizRNG(seed: 5)
        let q = StudyPack.Quiz(kind: "who-said", title: nil, set: nil, recite: nil, items: nil)
        XCTAssertTrue(QuizMaker.bank(q, study: s, pack: p, rng: &before).items.contains { $0.correct?.text == name }, "标 role 之前子贡是会出题的")
        s.speakers[role]?.kind = "role"
        XCTAssertTrue(s.speaker(role)?.isRole == true)
        XCTAssertFalse(s.speaker(role)?.isPerson ?? true)
        XCTAssertNil(s.speakerPath(role), "设辞不出「只看一个人」")
        XCTAssertFalse(s.speakerRanking().contains { $0.key == role })
        for seed in 1...6 {
            var rng = QuizRNG(seed: UInt64(seed))
            let b = QuizMaker.bank(q, study: s, pack: p, rng: &rng)
            XCTAssertFalse(b.items.isEmpty)
            for it in b.items {
                XCTAssertFalse(it.choices.contains { $0.text == name }, "\(it.id) 设辞进了选项")
                XCTAssertNotEqual(it.cap, role)
            }
        }
        // 「这是对谁说的」:问者是设辞的题源不出题
        var w = try XCTUnwrap(s.quiz.first { $0.kind == "whom" })
        w.items = (w.items ?? []).map { var r = $0; if r.who == "zigong" { r.who = role }; return r }
        var rng = QuizRNG(seed: 2)
        let wb = QuizMaker.bank(w, study: s, pack: p, rng: &rng)
        XCTAssertFalse(wb.items.contains { $0.choices.contains { $0.text == name } }, "设辞不作问者、不作干扰项")
    }

    // MARK: 方的汇读(W3)

    /// 数据里定义段排在中间(老包按书的次序写)也一样:表单里第一条是「方」,其余按书的次序;别的种类照旧按书的次序。
    func testFormulaDefinitionFirst() throws {
        let json = #"""
        {"book":"shanghanlun","v":1,
         "indexes":[{"key":"formulas","title":"方名","note":"按方首见先后;只列出处与原文","items":[{"title":"桂枝汤","sets":["formula:f1"],"note":"3 处","at":{"ch":5,"seg":12,"k":"桂枝汤"}}]}],
         "sets":{"formula:f1":{"kind":"formula","name":"桂枝汤","items":[{"at":{"ch":5,"seg":11,"k":"桂枝汤"}},{"at":{"ch":5,"seg":12,"k":"桂枝汤"},"note":"方"},{"at":{"ch":5,"seg":15,"k":"桂枝汤"}}]},
                 "form:f1":{"kind":"form","name":"蝶恋花","items":[{"at":{"ch":26,"seg":0}},{"at":{"ch":20,"seg":0}}]}}}
        """#
        let s = try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
        XCTAssertEqual(s.orderedItems("formula:f1").map { $0.at.seg }, [12, 11, 15])
        XCTAssertEqual(s.orderedItems("formula:f1").first?.note, "方")
        XCTAssertEqual(s.orderedItems("form:f1").map(\.at.ch), [20, 26])
        XCTAssertEqual(s.trail("formula:f1", index: 0)?.locs.first?.seg, 12, "顺着读也从方的定义处起")
        XCTAssertEqual(s.kindLabel(set: "formula:f1"), "方")
        XCTAssertTrue(s.isFormulaIndex(try XCTUnwrap(s.index("formulas"))))
        XCTAssertEqual(StudyKind.unit("form"), "首")
        XCTAssertEqual(StudyKind.unit("formula"), "处")
    }

    /// 词牌 / 词人汇读的种类名取挂它那张目录的题名(宋词「词牌」、元曲「曲牌」「宫调」)。
    func testCatalogKindLabel() throws {
        let json = #"""
        {"book":"yuanqu","v":1,
         "indexes":[{"key":"qupai","title":"曲牌","items":[{"title":"沉醉东风","sets":["form:f1"],"note":"6 首"}]},
                    {"key":"gongdiao","title":"宫调","items":[{"title":"双调","sets":["mode:m1"],"note":"23 首"}]}],
         "sets":{"form:f1":{"kind":"form","name":"沉醉东风","items":[{"at":{"ch":9,"seg":0}}]},
                 "mode:m1":{"kind":"form","name":"双调","items":[{"at":{"ch":9,"seg":0,"k":"【双调】"}}]}}}
        """#
        let s = try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
        XCTAssertEqual(s.kindLabel(set: "form:f1"), "曲牌")
        XCTAssertEqual(s.kindLabel(set: "mode:m1"), "宫调")
        XCTAssertFalse(s.isFormulaIndex(try XCTUnwrap(s.index("qupai"))))
    }
}
