import XCTest
import UIKit
@testable import Desk

/// 第二轮读法界面单(规格 docs/desk-reading-spec.md §8.8):W1 格律的解码与切句、W4 大表分屏、W5 整篇一条的背诵。
/// 夹具 DeskTests/Fixtures/prosody-recite-sample.json 从机算的读法包预览与内容包裁出(唐诗近体两段、宋词、元曲带曲牌题头一段、
/// 悟真篇、古文观止「课本 · 初中」前两篇),不凭记忆写。
@MainActor
final class ProsodyReciteTests: XCTestCase {
    private struct Fixture: Decodable {
        struct Pros: Decodable {
            var book: String; var ch: Int; var scheme: String; var tones: Bool
            var parts: [String: String]
            var segs: [String: Seg]
            struct Seg: Decodable { var o: String; var lines: [StudyProsody.Line] }
        }
        struct Recite: Decodable {
            var group: AnyJSON
            var chapters: [Chapter]
            var book: BookInfo
        }
        var prosody: [Pros]
        var recite: Recite
    }
    /// 原样留着的一段 JSON(拿去喂给别的 Decodable)。
    private struct AnyJSON: Decodable {
        var data: Data
        init(from d: Decoder) throws { data = try JSONSerialization.data(withJSONObject: try d.singleValueContainer().decode(JSONValue.self).any) }
    }
    private enum JSONValue: Decodable {
        case s(String), n(Double), b(Bool), a([JSONValue]), o([String: JSONValue]), null
        init(from d: Decoder) throws {
            let c = try d.singleValueContainer()
            if c.decodeNil() { self = .null } else if let v = try? c.decode(Bool.self) { self = .b(v) } else if let v = try? c.decode(Double.self) { self = .n(v) }
            else if let v = try? c.decode(String.self) { self = .s(v) } else if let v = try? c.decode([JSONValue].self) { self = .a(v) } else { self = .o(try c.decode([String: JSONValue].self)) }
        }
        var any: Any {
            switch self { case .s(let v): return v; case .n(let v): return v; case .b(let v): return v; case .a(let v): return v.map(\.any); case .o(let v): return v.mapValues(\.any); case .null: return NSNull() }
        }
    }

    private func fixture() throws -> Fixture {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/prosody-recite-sample.json")
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }

    // MARK: W1 格律

    /// 一句一项 [平仄串, 韵部键, 色号] 解得开;色号越界当 0;平仄码 p/z/r/d/. 各认得。
    func testLineDecoding() throws {
        let ls = try JSONDecoder().decode([StudyProsody.Line].self, from: Data(#"[["zdpprzp","ps:上平九佳",1],["","",9],["p.","",0]]"#.utf8))
        XCTAssertEqual(ls.count, 3)
        XCTAssertEqual(ls[0].marks, [.ze, .duo, .ping, .ping, .ru, .ze, .ping])
        XCTAssertEqual(ls[0].part, "ps:上平九佳")
        XCTAssertEqual(ls[1].color, 0, "色号只认 0–6")
        XCTAssertEqual(ls[2].marks, [.ping, .none])
        XCTAssertEqual(StudyProsody.Tone.ru.glyph, "●", "入声仍画实心")
        XCTAssertEqual(StudyProsody.Tone.ru.word, "仄（入声）")
        XCTAssertEqual(StudyProsody.Tone.duo.glyph, "◐")
    }

    /// 读法包里的 prosody 整块解得开,坏了的一段只丢那一段;没有 prosody 的包是 nil。
    func testPackDecoding() throws {
        let json = #"{"book":"t","v":1,"prosody":{"parts":{"cl:3":"三部"},"chapters":{"3":{"scheme":"cilin","tones":false,"segs":{"0":[["","cl:3",1]],"1":"坏"}}}}}"#
        let p = try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8))
        let pr = try XCTUnwrap(p.prosody)
        XCTAssertEqual(pr.chapter(3)?.scheme, "cilin")
        XCTAssertEqual(pr.lines(ch: 3, seg: 0)?.count, 1)
        XCTAssertNil(pr.lines(ch: 3, seg: 1), "写坏的一段丢掉")
        XCTAssertNil(pr.lines(ch: 4, seg: 0))
        XCTAssertEqual(pr.partName("cl:3"), "三部")
        XCTAssertEqual(pr.partName("cl:9"), "9", "parts 里没有的退回键尾")
        XCTAssertNil(pr.partName(""))
        XCTAssertNil(try JSONDecoder().decode(StudyPack.self, from: Data(#"{"book":"t"}"#.utf8)).prosody)
        XCTAssertEqual(StudyProsody.schemeName("zhongyuan"), "中原音韵")
    }

    /// 切句与 prosody.js 的 analyzeLine 同一套:夹具里每一段切出的句数都等于数据的句数,标平仄的句字数等于平仄串长(曲牌题头剥掉、冒号也断)。
    func testSplitMatchesData() throws {
        let fx = try fixture()
        XCTAssertEqual(fx.prosody.count, 4)
        for p in fx.prosody {
            for (k, s) in p.segs {
                let parts = StudyProsody.split(s.o)
                XCTAssertEqual(parts.count, s.lines.count, "\(p.book) 第 \(p.ch) 章第 \(k) 段句数")
                XCTAssertNotNil(StudyProsody.pair(s.lines, text: s.o), "\(p.book) \(k) 配得上")
                if p.tones { for (l, t) in zip(s.lines, parts) { XCTAssertEqual(l.tones.count, t.count) } }
            }
        }
        let tang = try XCTUnwrap(fx.prosody.first { $0.book == "tangshi300" }?.segs["1"])
        XCTAssertEqual(StudyProsody.split(tang.o), ["谢公最小偏怜女", "嫁与黔娄百事乖"])
        let qu = try XCTUnwrap(fx.prosody.first { $0.book == "yuanqu" }?.segs.values.first)
        XCTAssertTrue(qu.o.hasPrefix("\u{3010}"), "夹具这一段带曲牌题头")
        XCTAssertFalse(StudyProsody.split(qu.o)[0].contains("六"), "题头「【六煞】」不进第一句")
        // 句数对不上(底本与数据不同步)时不配字
        XCTAssertNil(StudyProsody.pair(Array(tang.lines.prefix(1)), text: tang.o))
    }

    /// 读屏念法:标平仄的逐字念、句末押哪一部;本首里不与别句同部的说出来。
    func testSpoken() throws {
        let fx = try fixture()
        let p = try XCTUnwrap(fx.prosody.first { $0.book == "tangshi300" })
        let pr = try JSONDecoder().decode(StudyProsody.self, from: Data(#"{"parts":{"ps:上平九佳":"九佳"},"chapters":{}}"#.utf8))
        let s = try XCTUnwrap(p.segs["1"])
        let cs = try XCTUnwrap(StudyProsody.pair(s.lines, text: s.o))
        XCTAssertEqual(pr.spoken(s.lines[1], chars: cs[1]), "嫁仄 与两读 黔平 娄平 百仄（入声） 事仄 乖平,「乖」押九佳")
        XCTAssertEqual(pr.spoken(s.lines[0], chars: cs[0]).hasSuffix("「女」不与别句同部"), true)
    }

    /// 排版:格律行只出在开了格律、且读法包里有这一章的书上;行里的平仄占位与韵部签数得对。
    func testTypesetBlock() throws {
        let fx = try fixture()
        let p = try XCTUnwrap(fx.prosody.first { $0.book == "tangshi300" })
        let s = try XCTUnwrap(p.segs["1"])
        let pr = try JSONDecoder().decode(StudyProsody.self, from: Data(#"{"parts":{"ps:上平九佳":"九佳"},"chapters":{}}"#.utf8))
        var st = ReaderStyle(); st.fontSize = 22; st.pageWidth = 360; st.prosody = true
        let b = ChapterLayout.prosodyBlock(s.lines, text: s.o, prosody: pr, tones: true, style: st, ch: 5, seg: 1, center: true, indent: 0, spacing: 20)
        var tones: [String] = [], rhymes = 0
        b.enumerateAttribute(.deskTone, in: NSRange(location: 0, length: b.length)) { v, r, _ in if let v = v as? String { tones += Array(repeating: v, count: r.length) } }
        b.enumerateAttribute(.deskRhyme, in: NSRange(location: 0, length: b.length)) { v, _, _ in if v != nil { rhymes += 1 } }
        XCTAssertEqual(tones.count, 14, "两句各七字,一字一个占位")
        XCTAssertEqual(tones.last, "p|1", "入韵句句末那一符带色号")
        XCTAssertEqual(tones[11], "r", "入声字照样标出")
        XCTAssertEqual(rhymes, 1, "出句不与别句同部,不出签")
        XCTAssertEqual(b.attribute(.deskSeg, at: 0, effectiveRange: nil) as? Int, 1)
        XCTAssertEqual(b.attribute(.deskCard, at: 0, effectiveRange: nil) as? String, "@prosody:5:1")
        XCTAssertTrue((b.attribute(.deskProsody, at: 0, effectiveRange: nil) as? String)?.hasPrefix("格律，") == true)
        XCTAssertNil(b.attribute(.deskLayer, at: 0, effectiveRange: nil), "格律行不进正文层")
        XCTAssertEqual(StudyEntry("@prosody:5:1")?.raw, "@prosody:5:1")
    }

    // MARK: W4 大表

    func testMatrixPaging() {
        XCTAssertEqual(MatrixPaging.pages(rows: 3), [0..<3])
        XCTAssertEqual(MatrixPaging.pages(rows: 10), [0..<10], "穷通十干一屏")
        XCTAssertEqual(MatrixPaging.pages(rows: 60).count, 6, "三命六十日一屏一旬")
        XCTAssertEqual(MatrixPaging.pages(rows: 60).last, 50..<60)
        XCTAssertEqual(MatrixPaging.pages(rows: 0), [])
        XCTAssertFalse(MatrixPaging.isLarge(rows: 3, cols: 6), "本草三品 × 六部照原来的大格")
        XCTAssertFalse(MatrixPaging.isLarge(rows: 5, cols: 3), "孝经五等之孝照原来的大格")
        XCTAssertTrue(MatrixPaging.isLarge(rows: 10, cols: 12))
        XCTAssertEqual(MatrixPaging.label(["甲子", "乙丑", "丙寅"], 0..<3), "甲子–丙寅")
        XCTAssertEqual(MatrixPaging.short("甲子日子时", row: "甲子"), "子时")
        XCTAssertEqual(MatrixPaging.short("丙癸", row: "甲"), "丙癸")
    }

    // MARK: W5 整篇一条的背诵

    private func reciteSetup() throws -> (StudyPack.Recite, BookPack, BookInfo) {
        let fx = try fixture()
        let g = try JSONDecoder().decode(StudyPack.Recite.self, from: fx.recite.group.data)
        let max = fx.recite.chapters.map(\.no).max() ?? 0
        // 内容包只要用到的章:其余章号空着(章号 = 下标 + 1)
        let chs: [Chapter] = (1...max).map { no in
            fx.recite.chapters.first { $0.no == no } ?? Chapter(no: no, title: "", src: Src(corpus: "x", slug: "x", ch: no), segs: [Seg(o: "")])
        }
        return (g, BookPack(id: "guwenguanzhi", version: "t", chapters: chs), fx.recite.book)
    }

    /// 「课本 · 初中」的条目只有 ch:一篇一条(键是章号),附注是学段;长篇分屏,各屏连起来一字不差就是全篇。
    func testWholeEssayCards() throws {
        let (g, pack, book) = try reciteSetup()
        let study = try JSONDecoder().decode(StudyPack.self, from: Data(#"{"book":"guwenguanzhi"}"#.utf8))
        let cards = ReciteDeck.cards(g, study: study, pack: pack, book: book)
        XCTAssertEqual(cards.map(\.id), ["8", "60"], "一整篇是一条")
        XCTAssertEqual(cards[0].note, "九年级上册")
        for c in cards {
            let ch = try XCTUnwrap(pack.chapter(c.ch))
            XCTAssertTrue(c.isPaged, "\(ch.title) 长,分几屏")
            XCTAssertEqual(c.pages.map(\.text).joined(), ch.segs.map(\.o).joined(), "\(ch.title) 各屏连起来就是全篇")
            XCTAssertTrue(c.pages.allSatisfy { !$0.text.isEmpty })
            XCTAssertTrue(c.pages.allSatisfy { $0.text.count <= ReciteDeck.pageBudget * 2 }, "一屏不至于过长")
            XCTAssertFalse(c.clauses(page: c.pages.count - 1).isEmpty)
            XCTAssertTrue(c.clauses(page: c.pages.count).isEmpty, "越界的屏没有句")
        }
        // 第一段 171 字超过一屏的上限,按句末切开;译文挂在它的最后一屏
        let first = try XCTUnwrap(pack.chapter(8)?.segs[0])
        let split = ReciteDeck.sentenceChunks(first.o, limit: ReciteDeck.pageBudget)
        XCTAssertGreaterThan(split.count, 1)
        XCTAssertEqual(split.joined(), first.o)
        XCTAssertEqual(cards[0].pages[split.count - 1].trans, first.t)
        XCTAssertNil(cards[0].pages[0].trans)
    }

    /// 旧版把长章切成几条(「章.起-止」)记的「会了」照认:各条都会了才算会;只会了一部分的算没会、排序按最近一次。
    func testLegacyRecords() throws {
        let (g, pack, book) = try reciteSetup()
        let study = try JSONDecoder().decode(StudyPack.self, from: Data(#"{"book":"guwenguanzhi"}"#.utf8))
        let c = ReciteDeck.cards(g, study: study, pack: pack, book: book)[0]
        XCTAssertEqual(c.legacy, ["8.0-0", "8.1-1", "8.2-2"], "照旧版 budget 100 的切法")
        typealias R = ReciteStore.Rec
        let all = Dictionary(uniqueKeysWithValues: c.legacy.map { ($0, R(n: 1, last: 100, again: nil)) })
        XCTAssertEqual(ReciteStore.rec(c, in: all)?.known, true)
        var part = all; part["8.1-1"] = R(n: 1, last: 50, again: 120)
        XCTAssertEqual(ReciteStore.rec(c, in: part)?.known, false)
        XCTAssertEqual(ReciteStore.rec(c, in: part)?.touched, 120)
        XCTAssertNil(ReciteStore.rec(c, in: [:]))
        // 自己的键优先
        var own = part; own["8"] = R(n: 2, last: 300, again: nil)
        XCTAssertEqual(ReciteStore.rec(c, in: own)?.known, true)
    }

    /// 落点到段的条目照旧一屏一条(不受整篇分屏影响)。
    func testSegItemsUnchanged() throws {
        let (_, pack, book) = try reciteSetup()
        let g = try JSONDecoder().decode(StudyPack.Recite.self, from: Data(#"{"title":"句","items":[{"ch":8,"seg":1}]}"#.utf8))
        let study = try JSONDecoder().decode(StudyPack.self, from: Data(#"{"book":"guwenguanzhi"}"#.utf8))
        let cards = ReciteDeck.cards(g, study: study, pack: pack, book: book)
        XCTAssertEqual(cards.map(\.id), ["8.1"])
        XCTAssertFalse(cards[0].isPaged)
        XCTAssertEqual(cards[0].text, pack.chapter(8)?.segs[1].o)
        XCTAssertTrue(cards[0].legacy.isEmpty)
    }

    /// 章题末的括注作者拆出来单排(阅读页章题):全角、半角、带空格都认;括注里套括号的、整题就是括注的不拆
    func testTitleSplit() {
        XCTAssertEqual(ChapterLayout.titleSplit("念奴娇·赤壁怀古（苏轼）").0, "念奴娇·赤壁怀古")
        XCTAssertEqual(ChapterLayout.titleSplit("念奴娇·赤壁怀古（苏轼）").1, "苏轼")
        XCTAssertEqual(ChapterLayout.titleSplit("乾荷叶 (刘秉忠)").1, "刘秉忠")
        XCTAssertEqual(ChapterLayout.titleSplit("乾荷叶 (刘秉忠)").0, "乾荷叶")
        XCTAssertNil(ChapterLayout.titleSplit("大易总叙章第一").1)
        XCTAssertNil(ChapterLayout.titleSplit("（序）").1)
    }

    /// 粘住的小签按栏宽预先折行:换行只落在签与签之间的空上,不落在签里;每行量得下
    func testWrapJoinedKeepsChipsWhole() {
        let font = UIFont.systemFont(ofSize: 20)
        let chip = { (n: String) in (["\u{2005}"] + n.map(String.init) + ["\u{2005}"]).joined(separator: "\u{2060}") }
        let head = "这一章要用到".map(String.init).joined(separator: "\u{2060}") + "\u{2003}"
        let names = ["轻身延年", "邪气", "咳逆上气", "恶疮", "下利", "疥瘙"]
        for w in stride(from: 240, through: 420, by: 15) {
            let p = NSMutableAttributedString(string: head + names.map(chip).joined(separator: "\u{2004}"), attributes: [.font: font])
            ChapterLayout.wrapJoined(p, width: CGFloat(w))
            let lines = p.string.components(separatedBy: "\u{2028}")
            for l in lines {
                XCTAssertLessThanOrEqual(NSAttributedString(string: l, attributes: [.font: font]).size().width, CGFloat(w) + 0.5, "\(w): \(l)")
            }
            for n in names { XCTAssertTrue(lines.contains { $0.replacingOccurrences(of: "\u{2060}", with: "").contains(n) }, "\(w): \(n) 被拆开") }
        }
        // 栏宽未知(0)不动
        let q = NSMutableAttributedString(string: head + chip("下利"), attributes: [.font: font])
        ChapterLayout.wrapJoined(q, width: 0)
        XCTAssertFalse(q.string.contains("\u{2028}"))
    }
}
