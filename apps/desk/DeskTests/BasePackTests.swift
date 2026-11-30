import XCTest
@testable import Desk

/// 组包(规格 §6.4b)的解码、前置分层、反查「用到它的」、calc 的解析与现算。
/// 现算一节把组包真源 scripts/authored/desk-base/mingli.json(入库的那份;构建产物与它同形)里各卡的 calc 全跑一遍(路径由本文件 #filePath 推出)。
final class BasePackTests: XCTestCase {
    private func decode(_ json: String) throws -> BasePack { try JSONDecoder().decode(BasePack.self, from: Data(json.utf8)) }

    // MARK: 解码

    func testDecodeLenient() throws {
        let p = try decode("""
        {"group":"mingli","v":1,"unknownTop":{"x":1},
         "concepts":{
           "a":{"name":"甲乙","tier":"basic","brief":"一句","futureKey":[1,2],
                "rules":[{"note":"好的","at":{"book":"zhenquan","ch":4,"seg":1,"k":"阳"}},{"note":"缺落点"}],
                "cites":"写坏了","schools":[{"note":"缺名字"},{"name":"真诠","note":"一句"}],
                "origin":{"text":"","quotes":[]},"calc":["shishen(甲,庚)=七杀",3]},
           "b":{"aliases":["没名字"]},
           "c":{"name":"丙","needs":["a","nope"],"aliases":["丙火",""]},
           "d":"不是对象"
         },
         "history":[{"title":"一节","body":["一段"]},{"title":"","body":[]},"坏"]}
        """)
        XCTAssertEqual(p.group, "mingli")
        XCTAssertEqual(Set(p.concepts.keys), ["a", "c"], "缺名字、不是对象的单条丢掉")
        let a = try XCTUnwrap(p.concepts["a"])
        XCTAssertTrue(a.isBasic)
        XCTAssertEqual(a.rules.count, 1, "缺落点的判法丢掉")
        XCTAssertEqual(a.rules[0].at.book, "zhenquan")
        XCTAssertTrue(a.cites.isEmpty, "写坏的整节当没有")
        XCTAssertEqual(a.schools.map(\.name), ["真诠"])
        XCTAssertNil(a.origin, "空的来历当没有")
        XCTAssertEqual(a.calc, ["shishen(甲,庚)=七杀"])
        XCTAssertEqual(p.concepts["c"]?.tier, "concept", "缺 tier 当 concept")
        XCTAssertEqual(p.concepts["c"]?.aliases, ["丙火"])
        XCTAssertEqual(p.history.map(\.title), ["一节"])
        XCTAssertEqual(p.concept(named: "丙火"), "c")
        XCTAssertEqual(p.concept(named: "甲乙"), "a")
        XCTAssertNil(p.concept(named: "甲"))
        XCTAssertEqual(p.needs(of: "c"), ["a"], "指不到的前置跳过")
    }

    func testDecodeMissingKeys() throws {
        let p = try decode(#"{"group":"zhongyi"}"#)
        XCTAssertTrue(p.concepts.isEmpty)
        XCTAssertTrue(p.history.isEmpty)
        XCTAssertTrue(p.books.isEmpty)
        XCTAssertEqual(p.footnote, "研习文献\u{FF0C}不作诊疗。")
        XCTAssertNil(BasePack.footnote("ru"))
        XCTAssertThrowsError(try decode(#"{"concepts":{}}"#), "没有 group 的不认")
        XCTAssertFalse(try decode(#"{"group":"x","v":2}"#).isSupported)
    }

    func testDebugPath() {
        XCTAssertEqual(BaseStore.debugPath("mingli=/a/b.json;zhongyi=/c.json", "zhongyi"), "/c.json")
        XCTAssertNil(BaseStore.debugPath("mingli=/a/b.json", "zhongyi"))
        XCTAssertNil(BaseStore.debugPath("http://localhost:8765/desk/v1/", "mingli"), "内容服务地址不当组包路径")
    }

    // MARK: 分层与反查

    private func graph() -> BasePack {
        func c(_ n: String, _ needs: [String], tier: String = "basic") -> BasePack.Concept { .init(name: n, tier: tier, needs: needs) }
        return BasePack(group: "mingli", concepts: [
            "yinyang": c("阴阳", []), "wuxing": c("五行", []),
            "tiangan": c("天干", ["yinyang", "wuxing"]), "dizhi": c("地支", ["yinyang", "wuxing", "ghost"]),
            "ganzhi": c("干支", ["tiangan", "dizhi"]), "shishen": c("十神", ["ganzhi", "wuxing"]),
            "lone": c("孤", ["ghost"]),                                  // 前置全指不到:算第一层
            "shangguan": c("伤官", ["shishen"], tier: "concept"),
            "loopA": c("环甲", ["loopB"]), "loopB": c("环乙", ["loopA"]),  // 成环(闸挡;这里不死循环)
        ])
    }

    func testLayers() {
        let p = graph()
        let ls = p.layers(["yinyang", "wuxing", "tiangan", "dizhi", "ganzhi", "shishen", "lone"])
        XCTAssertEqual(ls.count, 4)
        XCTAssertEqual(Set(ls[0]), ["yinyang", "wuxing", "lone"])
        XCTAssertEqual(Set(ls[1]), ["tiangan", "dizhi"])
        XCTAssertEqual(ls[2], ["ganzhi"])
        XCTAssertEqual(ls[3], ["shishen"])
        // 只算 ids 之内的前置:shishen 的前置 ganzhi 不在里面,只靠 wuxing → 第二层
        XCTAssertEqual(p.layers(["wuxing", "shishen"]), [["wuxing"], ["shishen"]])
        // 成环的不卡死,各自落在某一层
        XCTAssertEqual(p.layers(["loopA", "loopB"]).flatMap { $0 }.sorted(), ["loopA", "loopB"])
        // basicLayers 不含 concept 层的卡
        XCTAssertFalse(p.basicLayers.flatMap { $0 }.contains("shangguan"))
    }

    func testUsers() {
        let p = graph()
        XCTAssertEqual(p.users(of: "shishen"), ["shangguan"])
        XCTAssertEqual(Set(p.users(of: "wuxing")), ["tiangan", "dizhi", "shishen"])
        XCTAssertEqual(p.users(of: "wuxing").first.flatMap { p.concepts[$0]?.isBasic }, true, "底座在前")
        XCTAssertTrue(p.users(of: "shangguan").isEmpty)
        XCTAssertEqual(p.order("shangguan", "yinyang"), false, "概念排在底座后")
    }

    // MARK: calc

    func testCalcParse() {
        XCTAssertEqual(ConceptCalc.parse("shishen(甲,庚)=七杀"), .init(fn: "shishen", args: ["甲", "庚"], expect: ["七杀"], school: "顺逆"))
        XCTAssertEqual(ConceptCalc.parse("changsheng（乙，午）＝长生｜沐浴＠同生")?.expect, ["长生", "沐浴"])
        XCTAssertEqual(ConceptCalc.parse("changsheng(乙,午)=长生@同生")?.school, "同生")
        XCTAssertNil(ConceptCalc.parse("shishen(甲,庚)=七杀@同生"), "只有 changsheng 能写 @说")
        XCTAssertNil(ConceptCalc.parse("changsheng(甲,亥)=长生@别家"))
        XCTAssertNil(ConceptCalc.parse("甲见庚为七杀"))
        XCTAssertNil(ConceptCalc.parse("shishen(甲,庚)="))
    }

    func testCalcEvaluateAndPhrase() {
        func line(_ s: String) -> String? { ConceptCalc.line(s)?.text }
        XCTAssertEqual(line("shishen(甲,庚)=七杀"), "甲 见 庚 · 七杀")
        XCTAssertEqual(line("chong(子,午)=是"), "子 午 · 相冲")
        XCTAssertEqual(line("nayin(甲子)=海中金"), "甲子 · 海中金")
        XCTAssertEqual(line("changsheng(甲,亥)=长生"), "甲 在 亥 · 长生")
        XCTAssertEqual(line("canggan(寅)=甲丙戊"), "寅 藏 甲 丙 戊")
        XCTAssertEqual(line("jiazi(癸亥)=60"), "癸亥 · 六十甲子第六十")
        XCTAssertEqual(line("liuhe(午,未)=合"), "午 未 · 六合")
        XCTAssertEqual(line("ganhe(甲,乙)=否"), "甲 乙 · 不合")
        XCTAssertEqual(line("wangxiang(土,辰)=旺"), "土 在 辰月 · 旺", "按四季土旺(与闸同:辰戌丑未皆土)")
        XCTAssertNil(line("shishen(甲,庚)=正官"), "对不上不显示")
        XCTAssertNil(line("foo(甲)=乙"), "引擎没有的函数不显示")
        XCTAssertNil(line("shishen(甲)=七杀"), "参数个数不对不显示")
        // 阴干长生:顺逆与同生两说
        XCTAssertEqual(ConceptCalc.line("changsheng(乙,午)=长生")?.note, nil)
        let same = ConceptCalc.line("changsheng(乙,亥)=长生@同生")
        XCTAssertEqual(same?.text, "乙 在 亥 · 长生")
        XCTAssertEqual(same?.note, "此依阴阳同生同死之说")
        XCTAssertNil(ConceptCalc.line("changsheng(乙,亥)=长生"), "按阳顺阴逆乙在亥是死")
    }

    /// 构建产物里各卡的 calc 逐条现算:必须全部算得出且一致(不一致的逐条列在失败信息里,不改数据)。
    func testMingliBaseCalcAll() throws {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
            .appendingPathComponent("../../../scripts/authored/desk-base/mingli.json").standardized
        guard FileManager.default.fileExists(atPath: url.path) else { throw XCTSkip("没有组包真源:\(url.path)") }
        let data = try Data(contentsOf: url)
        let p = try JSONDecoder().decode(BasePack.self, from: data)
        XCTAssertEqual(p.group, "mingli")
        // 原样数一遍(看解码有没有丢卡)
        let raw = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        XCTAssertEqual(p.concepts.count, (raw["concepts"] as? [String: Any])?.count, "组包里的卡全部解得出")
        var n = 0, bad: [String] = []
        for (id, c) in p.concepts.sorted(by: { $0.key < $1.key }) {
            for s in c.calc {
                n += 1
                if let why = ConceptCalc.verify(s) { bad.append("\(id) · \(s):\(why)") }
                else if ConceptCalc.line(s) == nil { bad.append("\(id) · \(s):算得出但没有说法模板") }
            }
        }
        print("[calc] 现算 \(n) 条,不一致 \(bad.count) 条")
        XCTAssertGreaterThan(n, 0)
        XCTAssertTrue(bad.isEmpty, bad.joined(separator: "\n"))
        // 前置都指得到(闸也核;这里核 App 的分层用得上)
        for (id, c) in p.concepts { for k in c.needs { XCTAssertNotNil(p.concepts[k], "\(id) 的前置 \(k) 指不到") } }
        XCTAssertFalse(p.basicLayers.isEmpty)
    }

    /// 夹具(版式用):带 history 的裁剪组包解得出,空的一节丢掉。
    func testHistoryFixture() throws {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/mingli.history.base.json")
        let p = try JSONDecoder().decode(BasePack.self, from: Data(contentsOf: url))
        XCTAssertEqual(p.history.count, 2)
        XCTAssertEqual(p.concepts.count, 6)
    }
}
