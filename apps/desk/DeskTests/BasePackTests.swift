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

    /// 底座按书过滤(诗词曲组):只出落点在这本书的底座卡;别的组全出。
    func testBasicLayersByBook() throws {
        let json = """
        {"group":"shici","books":["tangshi300","songci300","yuanqu"],
         "concepts":{
          "xiaoxu":{"name":"小序","tier":"basic","rules":[{"note":"","at":{"book":"songci300","ch":66,"seg":0}}]},
          "xiaoling":{"name":"小令","tier":"basic","cites":[{"note":"","at":{"book":"yuanqu","ch":4,"seg":0}}]},
          "changting":{"name":"长亭","tier":"concept","cites":[{"note":"","at":{"book":"tangshi300","ch":1,"seg":0}}]}}}
        """
        let p = try decode(json)
        XCTAssertEqual(p.basicLayers(for: "songci300").flatMap { $0 }, ["xiaoxu"])
        XCTAssertEqual(p.basicLayers(for: "yuanqu").flatMap { $0 }, ["xiaoling"])
        XCTAssertTrue(p.basicLayers(for: "tangshi300").isEmpty, "没有适用的底座卡就不出")
        let m = try decode(json.replacingOccurrences(of: "\"shici\"", with: "\"mingli\""))
        XCTAssertEqual(Set(m.basicLayers(for: "tangshi300").flatMap { $0 }), ["xiaoxu", "xiaoling"], "别的组不按书过滤")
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

    // MARK: 带读(course)

    func testCourseDecode() throws {
        let p = try decode("""
        {"group":"mingli",
         "concepts":{"tiangan":{"name":"天干"},"dizhi":{"name":"地支"}},
         "course":[
           {"title":"第一课 干支","note":"一句","steps":[
              {"concept":"tiangan"},
              {"at":{"book":"yuanhai","ch":1,"seg":0}},
              {"at":{"ch":1,"seg":0}},
              {"at":{"book":"yuanhai","ch":0}},
              {"concept":""},
              "坏",
              {"what":1},
              {"concept":"dizhi","at":{"book":"yuanhai","ch":2}}]},
           {"title":"","steps":[{"concept":"tiangan"}]},
           {"title":"没有步","steps":[]},
           {"title":"步全坏","steps":["x",{"at":{"ch":1}}]},
           {"title":"第二课","steps":[{"concept":"nope"}]},
           "坏的一课"]}
        """)
        XCTAssertEqual(p.course.map(\.title), ["第一课 干支", "第二课"], "题空的、没有步的、步全坏的、不是对象的课丢掉")
        let l = p.course[0]
        XCTAssertEqual(l.note, "一句")
        XCTAssertEqual(l.steps, [.concept("tiangan"), .at(StudyPack.Loc(ch: 1, seg: 0, book: "yuanhai")), .concept("dizhi")],
                       "没有 book 的落点、章号 0、空 id、认不出的步丢掉;两样都写的按卡算")
        XCTAssertNil(p.course[1].note)
        XCTAssertTrue(try decode(#"{"group":"mingli"}"#).course.isEmpty, "缺键当没有")
        XCTAssertTrue(try decode(#"{"group":"mingli","course":"写坏了"}"#).course.isEmpty)
    }

    func testCourseStepsResolve() throws {
        let p = try decode("""
        {"group":"mingli","concepts":{"tiangan":{"name":"天干"}},
         "course":[{"title":"一","steps":[{"concept":"tiangan"},{"concept":"nope"},{"at":{"book":"a","ch":1,"seg":0}},{"at":{"book":"gone","ch":1}}]},
                   {"title":"二","steps":[{"concept":"nope"},{"at":{"book":"gone","ch":3}}]},
                   {"title":"三","steps":[{"at":{"book":"a","ch":2}}]}]}
        """)
        let ok: (StudyPack.Loc) -> Bool = { $0.book == "a" }
        let ss = p.courseSteps(0, at: ok)
        XCTAssertEqual(ss.map(\.index), [0, 2], "指不到的概念、指不到的段这一步不出;下标是原下标")
        XCTAssertTrue(p.courseSteps(1, at: ok).isEmpty)
        XCTAssertTrue(p.courseSteps(9, at: ok).isEmpty)
        let st = p.courseStatus(marks: [], concepts: [], at: ok)
        XCTAssertEqual(st.map(\.lesson), [0, 2], "一步都出不来的课不列")
        XCTAssertEqual(st.map(\.total), [2, 1])
    }

    func testCourseProgress() throws {
        let p = try decode("""
        {"group":"mingli","concepts":{"tiangan":{"name":"天干"},"dizhi":{"name":"地支"}},
         "course":[{"title":"一","steps":[{"concept":"tiangan"},{"at":{"book":"a","ch":1,"seg":0}}]},
                   {"title":"二","steps":[{"concept":"dizhi"},{"at":{"book":"a","ch":2,"seg":0}}]},
                   {"title":"三","steps":[{"at":{"book":"a","ch":3}}]}]}
        """)
        let ok: (StudyPack.Loc) -> Bool = { _ in true }
        XCTAssertEqual(CourseProgress.parse("0.1,2.0,坏,1,1.x,"), ["0.1", "2.0"], "认不出的记号丢掉")
        XCTAssertEqual(BasePack.courseLine(p.courseStatus(marks: [], concepts: [], at: ok)), "共三课")
        // 概念步看过与 ConceptSeen 互通:地支那张卡在别处打开过,第二课第一步算看过
        XCTAssertTrue(p.isStepSeen(1, 0, .concept("dizhi"), marks: [], concepts: ["dizhi"]))
        XCTAssertFalse(p.isStepSeen(1, 1, .at(StudyPack.Loc(ch: 2, seg: 0, book: "a")), marks: [], concepts: ["dizhi"]))
        var st = p.courseStatus(marks: ["0.0", "0.1"], concepts: ["dizhi"], at: ok)
        XCTAssertEqual(st.map(\.seen), [2, 1, 0])
        XCTAssertEqual(BasePack.courseLine(st), "学到第二课")
        st = p.courseStatus(marks: ["0.1", "1.1", "2.0"], concepts: ["tiangan", "dizhi"], at: ok)
        XCTAssertEqual(BasePack.courseLine(st), "三课都看过了")

        // 记与读(本机 UserDefaults):记过的读得回来,同一步记两次不重复
        let g = "test-course-\(UUID().uuidString.prefix(6))"
        defer { UserDefaults.standard.removeObject(forKey: CourseProgress.key(g)) }
        XCTAssertTrue(CourseProgress.all(g).isEmpty)
        CourseProgress.mark(g, 1, 0)
        CourseProgress.mark(g, 0, 1)
        CourseProgress.mark(g, 1, 0)
        XCTAssertEqual(CourseProgress.all(g), ["1.0", "0.1"])
        XCTAssertEqual(UserDefaults.standard.string(forKey: "desk.course.\(g)"), "0.1,1.0")
    }

    /// 带读的界面夹具(DeskUITests/Fixtures/mingli.course.base.json)解得出:三课,概念步都指得到。
    func testCourseFixture() throws {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("DeskUITests/Fixtures/mingli.course.base.json")
        let p = try JSONDecoder().decode(BasePack.self, from: Data(contentsOf: url))
        XCTAssertEqual(p.course.count, 3)
        for (i, _) in p.course.enumerated() {
            XCTAssertEqual(p.courseSteps(i, at: { _ in true }).count, p.course[i].steps.count, "第 \(i + 1) 课有指不到的概念")
        }
    }

    func testBaseInfoArt() throws {
        let a = try JSONDecoder().decode(BaseInfo.self, from: Data(#"{"group":"mingli","file":"mingli.base.0123456789.json","bytes":9,"art":{"file":"base-art.mingli.0123456789.jpg","bytes":5}}"#.utf8))
        XCTAssertEqual(a.art?.file, "base-art.mingli.0123456789.jpg")
        XCTAssertEqual(a.art?.bytes, 5)
        let b = try JSONDecoder().decode(BaseInfo.self, from: Data(#"{"group":"mingli","file":"x.json","art":"坏"}"#.utf8))
        XCTAssertNil(b.art, "写坏的 art 当没有")
        let c = try JSONDecoder().decode(BaseInfo.self, from: Data(#"{"group":"mingli","file":"x.json","art":{"file":""}}"#.utf8))
        XCTAssertNil(c.art)
    }
}
