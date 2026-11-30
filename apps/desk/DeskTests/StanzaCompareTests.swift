import XCTest
@testable import Desk

/// 叠章对照(规格 §5.1 L、§5.1b stanzas):对齐函数与读法包 stanzas 的解码。
/// 原文夹具 DeskTests/Fixtures/shijing-stanzas.json 从诗经内容包裁出(诗题段至末段,连同草稿里那首诗的 stanzas 条目),不凭记忆写。
@MainActor
final class StanzaCompareTests: XCTestCase {
    private struct Fixture: Decodable {
        struct Poem: Decodable { var name: String; var ch: Int; var stanza: StudyPack.Stanza; var segs: [String: String] }
        var poems: [Poem]
    }

    private func poem(_ name: String) throws -> Fixture.Poem {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/shijing-stanzas.json")
        let fx = try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
        return try XCTUnwrap(fx.poems.first { $0.name == name }, "夹具里没有《\(name)》")
    }

    private func compare(_ name: String) throws -> StanzaCompare.Result {
        let p = try poem(name)
        return StanzaCompare.compare(p.stanza) { p.segs[String($0)] }
    }

    private func swapped(_ r: StanzaCompare.Result) -> [String] { r.stanzas.map { $0.repeats ? String($0.swapped) : "-" } }

    func testFuyi() throws {
        let r = try compare("芣苢")
        XCTAssertEqual(r.stanzas.count, 3)
        XCTAssertEqual(String(r.swaps), "采有掇捋袺襭")
        XCTAssertEqual(swapped(r), ["采有", "掇捋", "袺襭"])
        XCTAssertEqual(r.stanzas.map(\.reference), [1, 0, 1], "第一章对第二章,其余对前一章")
        // 第一章「采采芣苢，薄言采之，」:分句后第二行里只有「采」加重,其余淡,标点照常
        let l = r.stanzas[0].lines[1]
        XCTAssertEqual(String(l.map(\.ch)), "薄言采之\u{FF0C}")
        XCTAssertEqual(l.map(\.mark), [.same, .same, .swap, .same, .punct])
        XCTAssertEqual(r.stanzas[0].lines.count, 4, "按原文标点断成四行")
        XCTAssertEqual(StanzaCompare.summary(stanzas: r.stanzas.count, swaps: r.swaps.count), "三章\u{FF0C}只换六个字")
        XCTAssertEqual(StudyStanzaPage.spoken(r.stanzas[1]), "二章\u{FF1A}采采芣苢\u{FF0C}薄言掇之\u{FF0C}采采芣苢\u{FF0C}薄言捋之。\u{FF1B}换了\u{FF1A}掇\u{3001}捋")
    }

    /// 长短不一的两章(魏风《园有桃》48 / 49 字):走最长公共子序列。
    func testUnequalLength() throws {
        let p = try poem("园有桃")
        let r = StanzaCompare.compare(p.stanza) { p.segs[String($0)] }
        let a = StanzaCompare.han(r.stanzas[0].text), b = StanzaCompare.han(r.stanzas[1].text)
        XCTAssertNotEqual(a.count, b.count)
        XCTAssertTrue(r.stanzas.allSatisfy(\.repeats))
        XCTAssertEqual(swapped(r), ["桃殽我歌且谣知骄", "棘食聊以行国不罔极"])
        // 对上的字数 = 最长公共子序列长度;加重的 = 没对上的
        let same = r.stanzas[1].lines.joined().filter { $0.mark == .same }.count
        XCTAssertEqual(same, StanzaCompare.lcs(b, a).len)
        XCTAssertEqual(r.stanzas[1].lines.joined().filter { $0.mark == .swap }.count, b.count - same)
    }

    /// 夹着不叠的章:召南《行露》首章另起(只有它不叠,整章照常、不淡不重);邶风《燕燕》末章另起。
    func testNonRepeatingStanza() throws {
        let x = try compare("行露")
        XCTAssertEqual(swapped(x), ["-", "雀角屋狱室家足", "鼠牙墉讼亦女从"])
        XCTAssertNil(x.stanzas[0].reference)
        XCTAssertTrue(x.stanzas[0].lines.joined().allSatisfy { $0.mark == .plain || $0.mark == .punct })
        XCTAssertEqual(x.stanzas[1].reference, 2, "前一章不叠,改对后一章")
        XCTAssertTrue(StudyStanzaPage.spoken(x.stanzas[0]).hasSuffix("\u{FF1B}此章不叠"))
        let y = try compare("燕燕")
        XCTAssertEqual(swapped(y).last, "-")
        XCTAssertEqual(y.stanzas.filter(\.repeats).count, 3)
        // 小雅《鱼丽》前三章与后三章各成一组:第四章与第三章不叠,对第五章
        let z = try compare("鱼丽")
        XCTAssertEqual(z.stanzas.map(\.reference), [1, 0, 1, 4, 3, 4])
        XCTAssertEqual(swapped(z), ["鲿鲨旨多", "鲂鳢多旨", "鰋鲤旨有", "多嘉", "旨偕", "有时"])
    }

    /// per:一章不止一段(秦风《黄鸟》一章四段,三章)。章按 per 并段再比,章号按章算。
    func testPer() throws {
        let p = try poem("黄鸟")
        XCTAssertEqual(p.stanza.per, 4)
        XCTAssertEqual(p.stanza.stanzaRanges, [20...23, 24...27, 28...31])
        let r = StanzaCompare.compare(p.stanza) { p.segs[String($0)] }
        XCTAssertEqual(r.stanzas.count, 3)
        XCTAssertEqual(r.stanzas.map(\.segs.lowerBound), [20, 24, 28], "「二章」落到第 24 段")
        XCTAssertEqual(swapped(r), ["棘奄息特", "桑仲行防", "楚针虎御"])
        XCTAssertEqual(String(r.swaps), p.stanza.swaps?.joined())
        // per 写坏(不整除)当一段一章
        let bad = StudyPack.Stanza(title: 0, from: 1, to: 5, repeat: true, per: 2)
        XCTAssertEqual(bad.stanzaRanges.count, 5)
    }

    func testDecodeStanzas() throws {
        let p = try JSONDecoder().decode(StudyPack.self, from: Data("""
        {"book":"shijing","v":1,"stanzas":{"1":[{"title":0,"from":1,"to":10,"repeat":false},
          {"title":36,"from":37,"to":39,"repeat":true,"swaps":["采","有"]},{"title":"坏"},{"title":40,"from":41,"to":43}],
          "11":[{"title":19,"from":20,"to":31,"repeat":true,"per":4}]}}
        """.utf8))
        XCTAssertEqual(p.poems(ch: 1).count, 3, "解不开的一条丢掉;缺 repeat 当不重章")
        XCTAssertEqual(p.poem(ch: 1, titleSeg: 36)?.repeat, true)
        XCTAssertEqual(p.poem(ch: 1, titleSeg: 40)?.repeat, false)
        XCTAssertEqual(p.poem(ch: 1, seg: 38)?.title, 36)
        XCTAssertEqual(p.poem(ch: 1, seg: 36)?.title, 36, "诗题段算这首诗")
        XCTAssertNil(p.poem(ch: 2, seg: 0))
        XCTAssertEqual(p.poem(ch: 11, titleSeg: 19)?.per, 4)
        // 老包没有 stanzas
        let old = try JSONDecoder().decode(StudyPack.self, from: Data(#"{"book":"lunyu","v":1}"#.utf8))
        XCTAssertTrue(old.stanzas.isEmpty)
        XCTAssertEqual(StudyEntry("@stanza:1:36")?.raw, "@stanza:1:36")
        XCTAssertEqual(StudyEntry.stanza(ch: 1, seg: 36).actionName, "叠章对照")
    }

    func testSummaryWording() {
        XCTAssertEqual(StanzaCompare.summary(stanzas: 2, swaps: 2), "两章\u{FF0C}只换两个字")
        XCTAssertEqual(StanzaCompare.summary(stanzas: 3, swaps: 15), "三章\u{FF0C}换了十五个字")
        XCTAssertEqual(StanzaCompare.lines("岂曰无衣\u{3001}与子同袍。"), ["岂曰无衣\u{3001}", "与子同袍。"])
    }
    func testSummaryPartial() {
        XCTAssertEqual(StanzaCompare.summary(stanzas: 3, swaps: 6, repeating: 3), "三章\u{FF0C}只换六个字")
        XCTAssertEqual(StanzaCompare.summary(stanzas: 5, swaps: 8, repeating: 2), "五章\u{FF0C}其中两章叠\u{FF0C}只换八个字")
        XCTAssertEqual(StanzaCompare.summary(stanzas: 3, swaps: 6), "三章\u{FF0C}只换六个字")
    }
}
