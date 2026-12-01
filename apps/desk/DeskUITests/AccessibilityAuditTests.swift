import XCTest

/// 旁白自动审计:用调试钩子(DESK_DEMO / DESK_OPEN)直接打开几张主屏,跑 iOS 17 的 performAccessibilityAudit。
/// 动态字号、对比度、文字截断(书名一行截断是版面取舍)不在这次范围,审计时排除;其余问题(缺标签、点按区过小、元素不可达…)一律报出来。
/// 需要本机内容服务:cd <仓库>/public && python3 -m http.server 8765。只连本机,不碰线上账号。
final class AccessibilityAuditTests: XCTestCase {
    override func setUp() { continueAfterFailure = true }

    private func launch(_ env: [String: String]) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment = env
        app.launch()
        return app
    }

    private func audit(_ app: XCUIApplication, wait id: String? = nil, file: StaticString = #filePath, line: UInt = #line) throws {
        if let id { _ = app.descendants(matching: .any)[id].firstMatch.waitForExistence(timeout: 20) } else { sleep(6) }
        try app.performAccessibilityAudit(for: .all.subtracting([.dynamicType, .contrast, .textClipped])) { issue in
            let el = issue.element.map { "\($0.elementType.rawValue) 「\($0.label)」 \($0.frame)" } ?? "-"
            print("[ax-audit] \(issue.auditType) · \(issue.compactDescription) · \(el)")
            return false    // 不吞,全部算失败,便于看清
        }
    }

    func testDeskHome() throws { try audit(launch(["DESK_DEMO": "seed"]), wait: "添书") }
    func testReader() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "daodejing", "DESK_CH": "8"]), wait: "目录") }
    /// 周易:段名(经 · 卦辞、传 · 彖传……)、经传两种版式、卦名下的读音与提要
    func testYijingReader() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "1"]), wait: "目录") }
    /// 周易:点段名出来的说明卡
    func testYijingCard() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "1", "DESK_CARD": "tuan"]), wait: "彖传") }
    /// 孙子:章题下的论点与「这一篇怎么走」入口、段前的「摊开」行;打开「这一篇怎么走」表单
    func testSunziSkeleton() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "sunzi", "DESK_CH": "1", "DESK_OPEN": "skeleton"]), wait: "这一篇怎么走 · 4 步") }
    /// 论语:说话人着色(可点的名字带「某某的话:汇读」动作)、筛读生效(「…… 略 N 段」行与页脚读法条)、读法表单开着
    func testLunyuPathSheet() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "lunyu", "DESK_CH": "1", "DESK_PATH": "kongzi-only", "DESK_OPEN": "paths"]), wait: "同一本书的另一条读法") }
    /// 论语:筛读生效、表单关着(阅读页本身:略去行、页脚读法条、「更多」按钮)
    func testLunyuPathReader() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "lunyu", "DESK_CH": "1", "DESK_PATH": "kongzi-only"]), wait: "更多") }
    /// 周易第二期:乾卦阅读页(页脚小卦画)、卦画表单开着(六爻行 + 相连的卦)
    func testYijingGuaSheet() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "1", "DESK_SEG": "5", "DESK_PATH": "", "DESK_OPEN": "gua"]), wait: "相连的卦") }
    /// 周易第二期:点爻题出的爻位卡(乾九二,卡底有一爻一汇入口)
    func testYijingYaoCard() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "1", "DESK_PATH": "", "DESK_CARD": "line|九二"]), wait: "这一爻别处还讲到 5 处") }
    func testBaihua() throws { try audit(launch(["DESK_OPEN": "baihua", "DESK_BOOK": "daodejing", "DESK_CH": "8"]), wait: "回到原文") }
    func testBookHome() throws { try audit(launch(["DESK_DEMO": "home", "DESK_BOOK": "daodejing"]), wait: nil) }
    /// 自测:四选一题面(论语「这是谁说的」,遮名念作「某某」,选项读「选项 A,某某」),固定种子、先清本机记录
    func testQuizChoice() throws { try audit(launch(["DESK_DEMO": "quiz", "DESK_BOOK": "lunyu", "DESK_QUIZ": "who-said", "DESK_QUIZ_SEED": "5", "DESK_QUIZ_RESET": "1"]), wait: "选项 A") }
    /// 书首页「背诵与自测」卡(论语:名句一组 + 接下句、这是谁说的两种自测)
    func testBookHomeQuizCard() throws { try audit(launch(["DESK_DEMO": "home", "DESK_BOOK": "lunyu"]), wait: "背诵与自测") }
    /// 汇读表单(论语:子贡一组,顶上人物卡入口、按章排的各处)
    func testLunyuSetSheet() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "lunyu", "DESK_CH": "1", "DESK_PATH": "", "DESK_SET": "person:zigong"]), wait: "子贡") }
    /// 第二目录(庄子:寓言目录,可按母题筛)
    func testZhuangziIndex() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "zhuangzi", "DESK_CH": "1", "DESK_PATH": "", "DESK_INDEX": "fables"]), wait: nil) }
    /// 互指预览条(周易:系辞上第八章引爻辞处)
    func testYijingXrefPeek() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "yijing", "DESK_CH": "72", "DESK_SEG": "1", "DESK_PATH": "", "DESK_XREF": "1"]), wait: nil) }
    /// 鬼谷子:章题上方术语卡入口、论点与「这一篇怎么走」、摊开行
    func testGuiguziReader() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "guiguzi", "DESK_CH": "1", "DESK_PATH": ""]), wait: "目录") }
    /// 摊开表(孙子九地篇)
    func testSunziSpread() throws { try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "sunzi", "DESK_CH": "11", "DESK_PATH": "", "DESK_SPREAD": "0"]), wait: "摊开成表 · 第 1 步 · 九地") }
    /// 列举接答(孙子:逐项显、会了 / 再来)
    func testQuizListRecall() throws { try audit(launch(["DESK_DEMO": "quiz", "DESK_BOOK": "sunzi", "DESK_QUIZ": "list-recall", "DESK_QUIZ_SEED": "5", "DESK_QUIZ_RESET": "1", "DESK_QUIZ_REVEAL": "-1"]), wait: nil) }
    /// 鬼谷子捭阖按步分开显示(读法包换成仓库里的试验包 DeskUITests/Fixtures/guiguzi.stepk.study.json:五步、四处从段中间起):
    /// 步名行并进后一段念、带「这一篇怎么走」「摊开成表」动作,断开后的几截各成元素。
    /// 试验包的路径由本文件的 #filePath 推出(模拟器里的 App 读得到本机文件),经调试开关 DESK_STUDY 顶替随 App 带的读法包。
    func testGuiguziStepSplit() throws {
        let fixture = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/guiguzi.stepk.study.json").path
        try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "guiguzi", "DESK_CH": "1", "DESK_PATH": "", "DESK_STUDY": fixture]), wait: "目录")
    }
    /// 跨书互指(规格 §5.1 K):论语学而篇「《诗》云」引书着色 + 跨书互指的细线,预览条开着(指到道德经六十三章,随 App 带、有原文)。
    /// 试验包:论语 DeskUITests/Fixtures/lunyu.cross.study.json(三条跨书互指、一个 kind: book 的说话人)、
    /// 道德经 daodejing.backref.study.json(backrefs:被论语引)。DESK_STUDY 用「书id=路径;书id=路径」同时顶替两本。
    func testCrossBookPeek() throws {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        let study = "lunyu=" + dir.appendingPathComponent("lunyu.cross.study.json").path + ";daodejing=" + dir.appendingPathComponent("daodejing.backref.study.json").path
        try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "lunyu", "DESK_CH": "14", "DESK_SEG": "35", "DESK_PATH": "", "DESK_XREF": "f2", "DESK_STUDY": study]), wait: "去那里:《道德经》· 第六十三章 · 为无为")
    }
    /// 辨伪(规格 §5.1 M):罗织经卷一阅读页——章题上方「⚠ 托名 · 疑现代伪作」、「拆这一卷」入口、破绽波浪线(段上「破绽:引文对不上」动作)。
    /// 试验包 Fixtures/luozhijing.forgery.study.json(草稿 drafts/luozhijing.json 过一遍 build-study 的合并与展开)。
    private var forgeryStudy: String { "luozhijing=" + URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/luozhijing.forgery.study.json").path }
    func testForgeryReader() throws {
        try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "luozhijing", "DESK_CH": "1", "DESK_PATH": "", "DESK_STUDY": forgeryStudy]), wait: "目录")
    }
    /// 「拆这一卷」表单开着(三问 + 怎么识破、依附各处的「去那里」、底下常驻一行)
    func testForgeryDissect() throws {
        try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "luozhijing", "DESK_CH": "1", "DESK_PATH": "", "DESK_STUDY": forgeryStudy, "DESK_OPEN": "dissect"]), wait: "它说了什么")
    }
    /// 大学书首页:八条目链(第一张结构图)+ 全篇怎么分的树(只写 at 的节点)。试验包 Fixtures/daxue.chain.study.json
    func testDaxueChainHome() throws {
        let study = "daxue=" + URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/daxue.chain.study.json").path
        try audit(launch(["DESK_DEMO": "home", "DESK_BOOK": "daxue", "DESK_STUDY": study]), wait: "八条目")
    }
    /// 叠章对照(规格 §5.1 L):诗经芣苢的叠章表单开着(各章「一章：……；换了：采、有」成元素、章首可回正文)。
    /// 试验包 Fixtures/shijing.stanza.study.json(从机算草稿 drafts/shijing-derived.json 裁周南、秦风两章的 stanzas 与诗级目录)。
    func testShijingStanzaSheet() throws {
        let study = "shijing=" + URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/shijing.stanza.study.json").path
        try audit(launch(["DESK_DEMO": "reader", "DESK_BOOK": "shijing", "DESK_CH": "1", "DESK_SEG": "36", "DESK_PATH": "", "DESK_STUDY": study, "DESK_STANZA": "36"]), wait: "叠章对照 · 周南")
    }
    /// 概念层(规格 §6.3):试验包 Fixtures/zhenquan.needs.study.json(读法包只留第四篇的 needs 与 base)、
    /// Fixtures/mingli.concepts.base.json(从构建产物 mingli.base.json 裁出第四篇前置条与十神、十二长生用到的十三张卡)。
    private var conceptEnv: [String: String] {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        return ["DESK_STUDY": "zhenquan=" + dir.appendingPathComponent("zhenquan.needs.study.json").path,
                "DESK_BASE": "mingli=" + dir.appendingPathComponent("mingli.concepts.base.json").path]
    }
    /// 子平真诠第四篇:章题下的前置条(念「这一章要用到:五行、地支……」,每个概念一个动作)。
    func testConceptNeedsReader() throws {
        try audit(launch(conceptEnv.merging(["DESK_DEMO": "reader", "DESK_BOOK": "zhenquan", "DESK_CH": "4", "DESK_PATH": ""]) { $1 }), wait: "目录")
    }
    /// 概念卡「十神」开着:先看 / 用到它的小签、拨一拨(十神表,K6 起取代算一算;算例收在表下)、书里怎么判、书证(各处「去那里」)、卡底常驻一行。
    func testConceptCard() throws {
        try audit(launch(conceptEnv.merging(["DESK_DEMO": "reader", "DESK_BOOK": "zhenquan", "DESK_CH": "4", "DESK_PATH": "", "DESK_CONCEPT": "shishen2"]) { $1 }), wait: "拨一拨")
    }
    /// 带读(规格 §6.2 末尾):试验包 Fixtures/mingli.course.base.json(mingli.concepts.base.json 的十三张卡 + 三课夹具 + 两节小史夹具;
    /// 课里的概念都在卡里、落点取自真源 mingli.json 的判法与例)。课表每行念「第一课 阴阳五行,六步,还没看」。
    private var courseEnv: [String: String] {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        return ["DESK_STUDY": "zhenquan=" + dir.appendingPathComponent("zhenquan.needs.study.json").path,
                "DESK_BASE": "mingli=" + dir.appendingPathComponent("mingli.course.base.json").path,
                "DESK_DEMO": "home", "DESK_BOOK": "zhenquan"]
    }
    /// 课表:各课一行(课名、一句交代、几步、看过几步),卡底常驻一行。
    func testCourseList() throws {
        try audit(launch(courseEnv.merging(["DESK_OPEN": "course"]) { $1 }), wait: "入门三课")
    }
    /// 一课:概念步(一张小卡)与原文步(两三行 · 去那里;书不在本机的给「添到书桌」)交替的竖路,底下「下一课」。
    func testCourseLesson() throws {
        try audit(launch(courseEnv.merging(["DESK_COURSE": "0"]) { $1 }), wait: "第一课 阴阳五行")
    }
    /// 命例盘(规格 §6.3 第 2 条):试验包从构建产物裁出——Fixtures/ditiansui.pillar.study.json(滴天髓四、知命带大运的一例)、
    /// Fixtures/zhenquan.pillar.study.json(子平真诠第六篇不带大运的一例);盘按柱读,各柱带「怎么来的」动作,评语里的字是链接。
    /// 前一例开盘即亮「伤官」、出时干的说明(亮起与说明两种状态都过一遍审计)。
    func testPillarChart() throws {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        let base = ["DESK_BASE": "mingli=" + dir.appendingPathComponent("mingli.concepts.base.json").path, "DESK_DEMO": "reader", "DESK_PATH": "", "DESK_PILLAR": "0"]
        try audit(launch(base.merging(["DESK_BOOK": "ditiansui", "DESK_CH": "4", "DESK_SEG": "3", "DESK_PILLAR_LIT": "伤官", "DESK_PILLAR_CELL": "g3",
                                       "DESK_STUDY": "ditiansui=" + dir.appendingPathComponent("ditiansui.pillar.study.json").path]) { $1 }), wait: "书里的话")
        try audit(launch(base.merging(["DESK_BOOK": "zhenquan", "DESK_CH": "6", "DESK_SEG": "5",
                                       "DESK_STUDY": "zhenquan=" + dir.appendingPathComponent("zhenquan.pillar.study.json").path]) { $1 }), wait: "书里的话")
    }
    /// 概念卡里的七张小表(规格 §6.3 第 5 条):试验包 Fixtures/mingli.widgets.base.json(从构建产物 mingli.base.json 裁出带 widget 的七张底座卡,
    /// 原样未改)。DESK_WIDGET 开带这张表的卡并滚到表;PICK / RULE 拨成有内容可读的状态(选中的格、阴干两说不同、六月土旺的小字)。
    private func widget(_ name: String, _ extra: [String: String] = [:]) throws {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        let env = ["DESK_BASE": "mingli=" + dir.appendingPathComponent("mingli.widgets.base.json").path, "DESK_DEMO": "reader", "DESK_PATH": "",
                   "DESK_STUDY": "zhenquan=" + dir.appendingPathComponent("zhenquan.needs.study.json").path,
                   "DESK_BOOK": "zhenquan", "DESK_CH": "4", "DESK_WIDGET": name]
        try audit(launch(env.merging(extra) { $1 }), wait: "拨一拨")
    }
    func testWidgetShishen() throws { try widget("shishen", ["DESK_WIDGET_PICK": "甲|庚"]) }
    func testWidgetShengke() throws { try widget("shengke", ["DESK_WIDGET_PICK": "木"]) }
    func testWidgetYueling() throws { try widget("yueling", ["DESK_WIDGET_PICK": "辰", "DESK_WIDGET_RULE": "1"]) }
    func testWidgetChangsheng() throws { try widget("changsheng", ["DESK_WIDGET_PICK": "乙", "DESK_WIDGET_RULE": "1"]) }
    func testWidgetHechong() throws { try widget("hechong", ["DESK_WIDGET_PICK": "寅"]) }
    func testWidgetNayin() throws { try widget("nayin", ["DESK_WIDGET_PICK": "甲子"]) }
    func testWidgetJieqi() throws { try widget("jieqi", ["DESK_WIDGET_PICK": "甲"]) }
    /// 命理底座的自测(引擎出题,规格 §6.3 第 6 条):十神题答题中(题干、问句、四个选项读「选项一，七杀」)。组包换成试验包(带小表的七张卡)。
    func testMingliQuizChoice() throws {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        try audit(launch(["DESK_DEMO": "quiz", "DESK_BOOK": "zhenquan", "DESK_QUIZ": "mingli:shishen", "DESK_QUIZ_SEED": "5", "DESK_QUIZ_RESET": "1",
                          "DESK_BASE": "mingli=" + dir.appendingPathComponent("mingli.widgets.base.json").path]), wait: "选项 A")
    }
    /// 论语「这是对谁说的」答后:判定(「不对，应为某某」)、那一段原文(答句加重)、「去那里」。
    /// 读法包用随 App 带的那份(Desk/Study/lunyu.study.json;模拟器里可能留着下载过的旧包,没有 whom)。
    func testWhomAnswered() throws {
        let study = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Desk/Study/lunyu.study.json").path
        try audit(launch(["DESK_DEMO": "quiz", "DESK_BOOK": "lunyu", "DESK_QUIZ": "whom", "DESK_QUIZ_SEED": "5", "DESK_QUIZ_RESET": "1", "DESK_QUIZ_PICK": "wrong",
                          "DESK_STUDY": "lunyu=" + study]), wait: "去那里")
    }
    /// 出典层(规格 §6.7):试验包 Fixtures/guwen.allusions.base.json(从 Codex 的典故表 scripts/.desk-concepts/guwen/table.json 转成组包形态、裁十二条;
    /// 站外几条的 story 是「夹具占位」)、Fixtures/guwenguanzhi.allusion.study.json(读法包只有 base)。
    private var allusionEnv: [String: String] {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        return ["DESK_STUDY": "guwenguanzhi=" + dir.appendingPathComponent("guwenguanzhi.allusion.study.json").path,
                "DESK_BASE": "guwen=" + dir.appendingPathComponent("guwen.allusions.base.json").path,
                "DESK_DEMO": "reader", "DESK_BOOK": "guwenguanzhi", "DESK_PATH": ""]
    }
    /// 典故卡「独善其身」开着:出处在书桌里(原话 · 去那里)、用到它的地方(本书三处标「这里」、课本补编一处、不在本机的书给「添到书桌」)。
    func testAllusionCard() throws {
        try audit(launch(allusionEnv.merging(["DESK_CH": "126", "DESK_ALLUSION": "a200"]) { $1 }), wait: "用到它的地方 · 4 处")
    }
    /// 典故卡「大义灭亲」:出处不在书桌里、有转述(说的是 · 卡底小字)。
    func testAllusionStoryCard() throws {
        try audit(launch(allusionEnv.merging(["DESK_CH": "3", "DESK_ALLUSION": "a004"]) { $1 }), wait: "说的是")
    }
    /// 详注顶上的典故入口(「苹、蘩」一处是两条典故的用处:两条都出,念「典故,采蘩祭祀」)。
    func testAllusionNoteEntry() throws {
        try audit(launch(allusionEnv.merging(["DESK_CH": "2", "DESK_SEG": "1", "DESK_NOTE": "苹、蘩"]) { $1 }), wait: "典故\u{FF0C}采蘩祭祀")
    }
    /// 书首页「典故 ›」进的列表(按出处分节、筛选框、排法两颗)。
    func testAllusionList() throws {
        try audit(launch(allusionEnv.merging(["DESK_DEMO": "home", "DESK_OPEN": "allusions"]) { $1 }), wait: "这本书用到的典故")
    }
    func testMindMap() throws { try audit(launch(["DESK_OPEN": "mindmap", "DESK_BOOK": "g-bafeite-zhi-gudong-de-xin"]), wait: "走读") }
}
