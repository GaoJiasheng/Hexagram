import XCTest
@testable import Desk

/// 出典层(规格 §6.4b allusions、§6.7):组包里典故的解码、正文一处注到典故的反查、书首页典故列表的分节与筛选。
final class AllusionTests: XCTestCase {
    private func decode(_ json: String) throws -> BasePack { try JSONDecoder().decode(BasePack.self, from: Data(json.utf8)) }

    // MARK: 解码

    func testDecodeMissingKey() throws {
        let p = try decode(#"{"group":"guwen","concepts":{}}"#)
        XCTAssertTrue(p.allusions.isEmpty)
        XCTAssertFalse(p.hasAllusions)
        XCTAssertTrue(p.allusions(book: "guwenguanzhi", ch: 1, seg: 0, k: "孝子不匮").isEmpty)
        XCTAssertTrue(p.allusionCounts(in: "guwenguanzhi").isEmpty)
        XCTAssertTrue(try decode(#"{"group":"guwen","allusions":"写坏了"}"#).allusions.isEmpty, "整个键写坏当没有")
    }

    func testDecodeLenient() throws {
        let p = try decode("""
        {"group":"guwen","v":1,
         "allusions":{
           "a1":{"name":"孝子不匮","from":"《诗经 · 大雅·既醉》","at":{"book":"shijing","ch":24,"seg":31,"k":"孝子不匮"},
                 "uses":[{"book":"guwenguanzhi","ch":1,"seg":6,"k":"孝子不匮，永锡尔类"},{"ch":2,"seg":0,"k":"缺书"},"坏",{"book":"kewen","ch":3}],
                 "futureKey":1},
           "a2":{"name":"大义灭亲","from":"《左传 · 隐公四年》","story":["夹具占位:一段。","",3,"夹具占位:二段。"],
                 "uses":[{"book":"guwenguanzhi","ch":3,"seg":1,"k":"石碏"}]},
           "a3":{"name":"里革谏网鱼","uses":[{"book":"guwenguanzhi","ch":40,"seg":0,"k":"宣公"}],"at":{"ch":1,"seg":0}},
           "a4":{"from":"没名字"},
           "a5":"不是对象",
           "a6":{"name":"  "}
         }}
        """)
        XCTAssertEqual(Set(p.allusions.keys), ["a1", "a2", "a3"], "没名字、空名字、不是对象的整条丢掉")
        let a1 = try XCTUnwrap(p.allusions["a1"])
        XCTAssertEqual(a1.at?.book, "shijing")
        XCTAssertTrue(a1.story.isEmpty)
        XCTAssertEqual(a1.uses.count, 2, "缺 book 的、不是对象的用处丢掉;缺段缺 k 的留着(只是认不出注)")
        XCTAssertEqual(a1.work, "诗经")
        XCTAssertEqual(a1.fromLine, "出自《诗经 · 大雅·既醉》")
        let a2 = try XCTUnwrap(p.allusions["a2"])
        XCTAssertNil(a2.at)
        XCTAssertEqual(a2.story, ["夹具占位:一段。", "夹具占位:二段。"], "空段、不是字符串的段丢掉")
        XCTAssertEqual(a2.work, "左传")
        let a3 = try XCTUnwrap(p.allusions["a3"])
        XCTAssertNil(a3.at, "不带 book 的出处落点当没有")
        XCTAssertTrue(a3.story.isEmpty)
        XCTAssertNil(a3.fromLine)
        XCTAssertNil(a3.work)
        XCTAssertTrue(p.hasAllusions)
    }

    // MARK: 反查

    private var sample: BasePack {
        get throws {
            try decode("""
            {"group":"guwen","allusions":{
              "a1":{"name":"孝子不匮","from":"《诗经 · 大雅·既醉》","uses":[{"book":"g","ch":1,"seg":6,"k":"孝子不匮，永锡尔类"},{"book":"g","ch":21,"seg":1,"k":"孝子不匮"}]},
              "a2":{"name":"采蘩祭祀","from":"《诗经 · 召南·采蘩》","uses":[{"book":"g","ch":2,"seg":1,"k":"苹、蘩"}]},
              "a3":{"name":"采苹祭祀","from":"《诗经 · 召南·采苹》","uses":[{"book":"g","ch":2,"seg":1,"k":"苹、蘩"}]},
              "a4":{"name":"大义灭亲","from":"《左传 · 隐公四年》","uses":[{"book":"g","ch":3,"seg":1,"k":"厚"},{"book":"g","ch":3,"seg":1,"k":"石碏"}]},
              "a5":{"name":"克己复礼","from":"《论语 · 颜渊》","uses":[{"book":"g","ch":32,"seg":6,"k":"克己复礼"},{"book":"k","ch":4,"seg":0,"k":"克己"}]},
              "a6":{"name":"颜回好学","from":"《论语 · 雍也》","uses":[{"book":"g","ch":80,"seg":1,"k":"颜回"}]},
              "a7":{"name":"完璧归赵","from":"《史记 · 廉颇蔺相如列传》","uses":[{"book":"g","ch":220,"seg":0,"k":"蔺相如"}]},
              "a8":{"name":"渑池之会","from":"《史记 · 廉颇蔺相如列传》","uses":[{"book":"g","ch":220,"seg":0,"k":"蔺相如"}]},
              "a9":{"name":"宾至如归","from":"《左传 · 襄公三十一年》","uses":[{"book":"g","ch":25,"seg":2,"k":"宾至如归"}]},
              "a10":{"name":"里革谏网鱼","from":"《国语 · 鲁语》","uses":[{"book":"g","ch":40,"seg":0,"k":"宣公"}]}
            }}
            """)
        }
    }

    func testLookupSameSegSameK() throws {
        let p = try sample
        XCTAssertEqual(p.allusions(book: "g", ch: 21, seg: 1, k: "孝子不匮"), ["a1"])
        XCTAssertEqual(p.allusions(book: "g", ch: 2, seg: 1, k: "苹、蘩"), ["a2", "a3"], "一处是两条典故的用处:都出,按 id")
        XCTAssertEqual(p.allusions(book: "g", ch: 3, seg: 1, k: "厚"), ["a4"], "k 相同的一个字也认")
    }

    func testLookupSubstring() throws {
        let p = try sample
        XCTAssertEqual(p.allusions(book: "g", ch: 1, seg: 6, k: "孝子不匮"), ["a1"], "注的词是用处 k 的子串")
        XCTAssertEqual(p.allusions(book: "g", ch: 1, seg: 6, k: "孝子不匮，永锡尔类也"), ["a1"], "用处 k 是注的词的子串")
        XCTAssertEqual(p.allusions(book: "g", ch: 3, seg: 1, k: "石碏谏"), ["a4"])
        XCTAssertTrue(p.allusions(book: "g", ch: 3, seg: 1, k: "石").isEmpty, "互为子串只重合一个字的不认")
        XCTAssertTrue(p.allusions(book: "g", ch: 3, seg: 1, k: "厚之").isEmpty, "短的那个(厚)只一个字:不认")
        XCTAssertTrue(p.allusions(book: "g", ch: 2, seg: 1, k: "、蘩").isEmpty, "标点不算字:重合只一个字")
    }

    func testLookupOtherSegOrBook() throws {
        let p = try sample
        XCTAssertTrue(p.allusions(book: "g", ch: 21, seg: 2, k: "孝子不匮").isEmpty, "不同段不认")
        XCTAssertTrue(p.allusions(book: "g", ch: 22, seg: 1, k: "孝子不匮").isEmpty, "不同章不认")
        XCTAssertTrue(p.allusions(book: "k", ch: 21, seg: 1, k: "孝子不匮").isEmpty, "不同书不认")
        XCTAssertEqual(p.allusions(book: "k", ch: 4, seg: 0, k: "克己"), ["a5"])
    }

    func testKeyMatch() {
        XCTAssertTrue(BasePack.allusionKeyMatches("尾生", "尾生抱柱"))
        XCTAssertTrue(BasePack.allusionKeyMatches(" 尾生 ", "尾生"))
        XCTAssertFalse(BasePack.allusionKeyMatches("", ""))
        XCTAssertFalse(BasePack.allusionKeyMatches("尾", "尾生"))
        XCTAssertFalse(BasePack.allusionKeyMatches("抱柱", "尾生"))
    }

    func testIsHere() {
        let here = StudyPack.Loc(ch: 1, seg: 6, k: "孝子不匮", book: "g")
        XCTAssertTrue(BasePack.isHere(StudyPack.Loc(ch: 1, seg: 6, k: "孝子不匮，永锡尔类", book: "g"), here))
        XCTAssertFalse(BasePack.isHere(StudyPack.Loc(ch: 1, seg: 6, k: "《诗》", book: "g"), here), "同段另一处 k 对不上的不是这里")
        XCTAssertFalse(BasePack.isHere(StudyPack.Loc(ch: 1, seg: 6, k: "孝子不匮", book: "k"), here))
        XCTAssertFalse(BasePack.isHere(StudyPack.Loc(ch: 1, seg: 6, k: "孝子不匮", book: "g"), nil))
    }

    // MARK: 用到它的地方

    func testUsesGrouping() throws {
        let p = try sample
        let g = p.allusionUses("a5", current: "k")
        XCTAssertEqual(g.map(\.book), ["k", "g"], "正读的这本在前")
        let g2 = p.allusionUses("a1", current: "g")
        XCTAssertEqual(g2.first?.uses.map(\.ch), [1, 21], "组内按章段排")
    }

    // MARK: 列表

    func testCounts() throws {
        let p = try sample
        XCTAssertEqual(p.allusionCounts(in: "g").count, 10)
        XCTAssertEqual(p.allusionCounts(in: "g")["a4"], 2)
        XCTAssertEqual(p.allusionCounts(in: "k"), ["a5": 1])
    }

    func testSectionsBySource() throws {
        let p = try sample
        let s = p.allusionSections(book: "g")
        // 诗经 3 条、左传 2、论语 2、史记 2(同为 2 条的按拼音:lun < shi < zuo),只一条的国语收进「其他各书」
        XCTAssertEqual(s.map(\.title), ["诗经", "论语", "史记", "左传", BasePack.otherWorks])
        XCTAssertEqual(s[0].ids, ["a2", "a3", "a1"], "节内按名字拼音:采蘩 < 采苹 < 孝子")
        XCTAssertEqual(s.last?.ids, ["a10"])
    }

    func testSectionsFilter() throws {
        let p = try sample
        let s = p.allusionSections(book: "g", query: "采")
        XCTAssertEqual(s, [BasePack.AllusionSection(title: "诗经", ids: ["a2", "a3"])])
        // 按出处筛:筛之后只剩一条的出处不挪进「其他各书」(这一判断看筛之前)
        let t = p.allusionSections(book: "g", query: "史记")
        XCTAssertEqual(t, [BasePack.AllusionSection(title: "史记", ids: ["a8", "a7"])])
        let u = p.allusionSections(book: "g", query: "颜回")
        XCTAssertEqual(u.map(\.title), ["论语"])
        XCTAssertTrue(p.allusionSections(book: "g", query: "没有这条").isEmpty)
        XCTAssertEqual(p.allusionSections(book: "g", query: "  ").count, 5, "空白当没筛")
    }

    func testSectionsByChapter() throws {
        let p = try sample
        let s = p.allusionSections(book: "g", sort: .chapter) { "第\($0)篇" }
        XCTAssertEqual(s.map(\.title), ["第1篇", "第2篇", "第3篇", "第25篇", "第32篇", "第40篇", "第80篇", "第220篇"])
        XCTAssertEqual(s[1].ids, ["a2", "a3"])
        XCTAssertEqual(p.allusionSections(book: "k", sort: .chapter) { "第\($0)篇" }.map(\.title), ["第4篇"])
    }

    func testWork() {
        XCTAssertEqual(BasePack.Allusion(name: "x", from: "《易传》").work, "易传")
        XCTAssertEqual(BasePack.Allusion(name: "x", from: "《庄子 · 盗跖》").work, "庄子")
        XCTAssertEqual(BasePack.Allusion(name: "x", from: "史记·项羽本纪").work, "史记")
        XCTAssertNil(BasePack.Allusion(name: "x").work)
    }
}
