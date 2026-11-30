import XCTest
@testable import Desk

/// 跨书互指(规格 docs/desk-reading-spec.md §5.1 K、§5.1b):落点带 book 的解码与归一、backrefs、互指记号、引书说话人找互指、
/// DESK_STUDY 多本顶替的写法,以及跨书进来的阅读页「回到《…》」那条路翻页跳章都不丢。
@MainActor
final class CrossBookTests: XCTestCase {
    private func pack(_ json: String) throws -> StudyPack { try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8)) }

    // MARK: 落点

    func testLocDecodesBook() throws {
        let a = try JSONDecoder().decode(StudyPack.Loc.self, from: Data(#"{"ch":30,"seg":12,"k":"邦畿千里","book":"shijing"}"#.utf8))
        XCTAssertEqual(a.book, "shijing")
        XCTAssertEqual(a.local, StudyPack.Loc(ch: 30, seg: 12, k: "邦畿千里"))
        XCTAssertFalse(a.covers(ch: 30, seg: 12), "别的书的落点不盖本书的段")
        XCTAssertTrue(a.isForeign(to: "daxue"))
        XCTAssertFalse(a.isForeign(to: "shijing"))
        let b = try JSONDecoder().decode(StudyPack.Loc.self, from: Data(#"{"ch":1,"seg":0}"#.utf8))
        XCTAssertNil(b.book, "老写法不带 book")
        XCTAssertTrue(b.covers(ch: 1, seg: 0))
        XCTAssertEqual(StudyPack.Loc(ch: 3, seg: 1, k: nil, book: "lunyu").normalized("lunyu"), StudyPack.Loc(ch: 3, seg: 1), "写的就是本书:归一成本书落点")
    }

    func testPackNormalizesXrefsBackrefsSets() throws {
        let p = try pack("""
        {"book":"lunyu","v":1,
         "xrefs":[{"from":{"ch":1,"seg":14,"k":"如切如磋"},"to":{"book":"shijing","ch":5,"seg":1,"k":"如切如磋"},"kind":"quote"},
                  {"from":{"ch":2,"seg":1},"to":{"book":"lunyu","ch":1,"seg":0},"kind":"echo"},
                  {"from":{"ch":2},"to":"坏的"}],
         "backrefs":[{"at":{"ch":1,"seg":0,"k":"学而"},"from":{"book":"daxue","ch":1,"seg":2,"k":"学"},"note":"引"},
                     {"at":{"ch":1,"seg":0},"from":{"ch":3,"seg":0}},
                     {"at":{"ch":1}}],
         "sets":{"person:x":{"kind":"person","name":"甲","items":[{"at":{"ch":1,"seg":0,"book":"lunyu"}},{"at":{"ch":5,"seg":1,"book":"shijing"}}]}}}
        """)
        XCTAssertEqual(p.xrefs.count, 2, "一条写坏的只丢它自己")
        XCTAssertEqual(p.xrefs[0].to.book, "shijing")
        XCTAssertNil(p.xrefs[1].to.book, "to 指本书的归一成 nil")
        XCTAssertEqual(p.xrefs(to: 1, seg: 0).count, 1, "本书内的反向照旧")
        XCTAssertEqual(p.xrefs(to: 5, seg: 1).count, 0, "跨书的被指处不算本书第 5 章")
        XCTAssertEqual(p.backrefs.count, 1, "from 不是别的书的、解不开的都不要")
        XCTAssertEqual(p.backrefs(at: 1, seg: 0).first?.from.book, "daxue")
        XCTAssertNil(p.sets["person:x"]?.items[0].at.book)
        XCTAssertEqual(p.sets["person:x"]?.items[1].at.book, "shijing")
    }

    func testOldPackWithoutBackrefs() throws {
        let p = try pack(#"{"book":"daodejing","v":1}"#)
        XCTAssertTrue(p.backrefs.isEmpty)
        XCTAssertTrue(p.xrefs.isEmpty)
    }

    // MARK: 互指记号

    func testXrefRefTokens() throws {
        let p = try pack("""
        {"book":"lunyu","v":1,
         "xrefs":[{"from":{"ch":1,"seg":14,"k":"如切如磋"},"to":{"book":"shijing","ch":5,"seg":1},"kind":"quote","note":"子贡引"}],
         "backrefs":[{"at":{"ch":2,"seg":1,"k":"思无邪"},"from":{"book":"xiaojing","ch":1,"seg":0},"note":"被引"}]}
        """)
        let f = try XCTUnwrap(XrefRef("f0")), t = try XCTUnwrap(XrefRef("t0")), b = try XCTUnwrap(XrefRef("b0"))
        XCTAssertEqual([f.token, t.token, b.token], ["f0", "t0", "b0"])
        XCTAssertNil(XrefRef("x0")); XCTAssertNil(XrefRef("b")); XCTAssertNil(XrefRef("b1")?.peer(p))
        XCTAssertEqual(f.peer(p)?.other.book, "shijing")
        XCTAssertEqual(f.peer(p)?.reverse, false)
        XCTAssertEqual(t.peer(p)?.other, StudyPack.Loc(ch: 1, seg: 14, k: "如切如磋"))
        let bp = try XCTUnwrap(b.peer(p))
        XCTAssertEqual(bp.kind, "quote", "backrefs 没写 kind 当引用")
        XCTAssertTrue(bp.reverse)
        XCTAssertEqual(XrefRef.kindLabel(bp.kind, reverse: bp.reverse), "被引于")
        XCTAssertEqual(bp.other.book, "xiaojing")
    }

    // MARK: 引书说话人

    func testBookSpeakerFindsXref() throws {
        let o = "子贡曰：「《诗》云：『如切如磋，如琢如磨。』其斯之谓与？」子曰：「赐也。」"
        let p = try pack("""
        {"book":"lunyu","v":1,
         "speakers":{"shi":{"name":"诗","kind":"book","book":"shijing"},"kongzi":{"name":"孔子","card":"p"}},
         "marks":{"1":{"14":{"says":[{"k":"子贡曰","who":"kongzi"},{"k":"《诗》云","who":"shi"},{"k":"子曰","who":"kongzi"}]}}},
         "xrefs":[{"from":{"ch":1,"seg":14,"k":"如切如磋"},"to":{"book":"shijing","ch":5,"seg":1},"kind":"quote"},
                  {"from":{"ch":1,"seg":14,"k":"其斯"},"to":{"ch":2,"seg":0},"kind":"echo"}]}
        """)
        let ns = o as NSString
        let say = ns.range(of: "《诗》云"), next = ns.range(of: "子曰").location
        XCTAssertEqual(p.citeXref(ch: 1, seg: 14, text: o, sayRange: say, nextSay: next), 0, "这几个字之后、下一处开口之前起头的跨书互指")
        XCTAssertNil(p.citeXref(ch: 1, seg: 14, text: o, sayRange: say, nextSay: ns.range(of: "如切").location), "下一处开口在互指之前:不算")
        XCTAssertEqual(p.citeXref(ch: 1, seg: 14, text: o, sayRange: ns.range(of: "如切如磋，如"), nextSay: nil), 0, "k 相交的优先")
        XCTAssertNil(p.citeXref(ch: 1, seg: 13, text: o, sayRange: say, nextSay: nil), "别的段没有")
        // 引书不进「只看一个人」与说话人排行
        XCTAssertNil(p.speakerPath("shi"))
        XCTAssertNotNil(p.speakerPath("kongzi"))
        XCTAssertFalse(p.speakerRanking().contains { $0.key == "shi" })
        XCTAssertTrue(p.speaker("shi")?.isBook == true)
    }

    // MARK: DESK_STUDY

    func testDebugStudyPath() {
        XCTAssertEqual(StudyStore.debugStudyPath("/tmp/a.json", "lunyu"), "/tmp/a.json", "老写法:一个路径")
        let v = "lunyu=/tmp/l.json;shijing=/tmp/s.json"
        XCTAssertEqual(StudyStore.debugStudyPath(v, "lunyu"), "/tmp/l.json")
        XCTAssertEqual(StudyStore.debugStudyPath(v, "shijing"), "/tmp/s.json")
        XCTAssertNil(StudyStore.debugStudyPath(v, "daodejing"))
        XCTAssertEqual(StudyStore.debugStudyPath("/tmp/a=b.json", "x"), "/tmp/a=b.json", "路径里带等号也认老写法")
    }

    // MARK: 回到《…》

    private func book(_ id: String, _ title: String) throws -> BookInfo {
        try JSONDecoder().decode(BookInfo.self, from: Data("""
        {"id":"\(id)","title":"\(title)","alias":"","era":"","attribution":"","brief":"","howto":"","template":"yulu","unit":"篇",
         "chapters":3,"segs":3,"chars":30,"parts":[],"theme":{"accent":"#8A4B2A","accent2":"#4F6F52","paper":"#F2F0E9"},
         "version":"t","file":"\(id).t.json","bytes":1}
        """.utf8))
    }
    private func bookPack(_ id: String) throws -> BookPack {
        let segs = (0..<40).map { #"{"o":"子曰：学而时习之，不亦说乎？有朋自远方来，不亦乐乎？人不知而不愠，不亦君子乎？第\#($0)段。"}"# }.joined(separator: ",")
        let chs = (1...3).map { #"{"no":\#($0),"title":"第\#($0)","src":{"corpus":"t","slug":"\#(id)","ch":\#($0)},"segs":[\#(segs)]}"# }.joined(separator: ",")
        return try JSONDecoder().decode(BookPack.self, from: Data(#"{"id":"\#(id)","version":"t","chapters":[\#(chs)]}"#.utf8))
    }

    func testCrossOriginSurvivesTurnsAndJumps() throws {
        let m = ReaderModel(book: try book("test-cross-b", "诗经"), pack: try bookPack("test-cross-b"), start: nil)
        m.relayout(size: CGSize(width: 390, height: 600), fontSize: 22)
        XCTAssertGreaterThan(m.pageCount(1), 3, "夹具要够翻几页")
        m.crossOrigin = CrossOrigin(book: "test-cross-a", title: "大学")
        XCTAssertEqual(m.crossOrigin?.label, "回到《大学》")
        // 翻走好几页:同章里的「回到原处」翻 5 页就自己消失,跨书的不消失
        var r = m.current
        for _ in 0..<6 { if let n = m.after(r) { r = n; m.landed(on: r) } }
        XCTAssertNotNil(m.crossOrigin)
        // 目录跳章、另一台设备的位置跳过去、本书内查找跳转:都不丢
        m.jumpFromTOC(toChapter: 3)
        m.jump(toChapter: 2, seg: 1)
        m.go(to: Spot(ch: 1, seg: 0, layer: "o", start: 0, end: 2), keepReturn: true)
        XCTAssertNotNil(m.crossOrigin)
        XCTAssertEqual(m.crossOrigin?.title, "大学")
        UserDefaults.standard.removeObject(forKey: ReaderModel.pathDefaultsKey("test-cross-b"))
        ProgressStore.shared.forget("test-cross-b")
    }

    func testSpotRejectsForeignLoc() throws {
        let m = ReaderModel(book: try book("test-cross-b", "诗经"), pack: try bookPack("test-cross-b"), start: nil)
        XCTAssertNil(m.spot(StudyPack.Loc(ch: 1, seg: 0, k: nil, book: "other")), "别的书的落点不在这本里落")
        XCTAssertNotNil(m.spot(StudyPack.Loc(ch: 1, seg: 0, k: "学而", book: "test-cross-b")), "写的是本书:照落")
        XCTAssertNil(m.crossModel(to: StudyPack.Loc(ch: 1, seg: 0, k: nil, book: "no-such-book")), "书目里没有的书:去不了")
        ProgressStore.shared.forget("test-cross-b")
    }
}
