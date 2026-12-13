import XCTest
@testable import Desk

/// 观数第 4 批「进阶书各自的形」:读法包 xing 的解码、入口「@form:…」、穷通页脚落在哪一格、段尾图挂段首还是段尾、
/// 底座图屏外节点的边缘提示、书目清单不走 URLCache。形的数据怎么来与闸在 scripts/desk/mingli-xing.test.js。
final class BookFormsTests: XCTestCase {
    private func study(_ json: String) throws -> StudyPack { try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8)) }

    // MARK: xing

    func testXingPeishuDecode() throws {
        let p = try study("""
        {"book":"wuxingdayi","v":1,"base":"mingli","xing":{"kind":"peishu","title":"五行配属","cols":["木","火","土","金","水"],
          "rows":[{"key":"chang","title":"五常","ch":33}],
          "cells":{"chang|土":{"v":"信","at":{"ch":33,"seg":0,"k":"皆以土为信"},"alt":{"v":"智","at":{"ch":33,"seg":0,"k":"土神则智"},"who":"郑玄"}},
                   "chang|木":{"v":"仁","at":{"ch":33,"seg":0,"k":"木神则仁"}}}}}
        """)
        let x = try XCTUnwrap(p.xing)
        XCTAssertEqual(x.kind, "peishu")
        XCTAssertEqual(x.rows?.first?.ch, 33)
        XCTAssertEqual(x.cell("chang", "土")?.v, "信")
        XCTAssertEqual(x.cell("chang", "土")?.alt?.v, "智")
        XCTAssertEqual(x.cell("chang", "土")?.at.k, "皆以土为信")
        XCTAssertNil(x.cell("chang", "火"))
    }

    func testXingJiaziAndGejueDecode() throws {
        let j = try study("""
        {"book":"lixuzhong","v":1,"xing":{"kind":"jiazi","ch":1,"items":{"甲子":{"seg":0,"k":"甲子天官蔵"},"乙丑":{"seg":2,"k":"乙丑禄官承"}}}}
        """)
        XCTAssertEqual(j.xing?.ch, 1)
        XCTAssertEqual(j.xing?.items?["乙丑"]?.seg, 2)
        let g = try study("""
        {"book":"yuanhai","v":1,"xing":{"kind":"gejue","at":{"ch":3,"seg":0},"lines":[{"zhi":"丑","gans":["癸","辛","己"],"k":"丑癸辛金己土同"}]}}
        """)
        XCTAssertEqual(g.xing?.lines?.first?.gans, ["癸", "辛", "己"])
        XCTAssertEqual(g.xing?.at?.ch, 3)
        // 不认识的 kind 当没有;别的键照常
        let u = try study(#"{"book":"x","v":1,"xing":{"kind":"ziwei"},"figs":[]}"#)
        XCTAssertNil(u.xing)
    }

    // MARK: 入口

    func testFormEntryRoundTrip() throws {
        guard case .form(let k)? = StudyEntry("@form:tiaohou:甲:寅") else { return XCTFail("认不出「@form:tiaohou:甲:寅」") }
        XCTAssertEqual(k, "tiaohou:甲:寅")
        XCTAssertEqual(StudyEntry.form(k).raw, "@form:tiaohou:甲:寅")
        XCTAssertEqual(StudyRoute(StudyEntry.form("gejue")), .form("gejue"))
        XCTAssertNil(StudyEntry("@form:nosuch"), "不认识的形不当入口")
        // 紫微十二宫安星(第 5 批收尾):阅读页「安星」签带规则 id
        guard case .form(let zk)? = StudyEntry("@form:ziwei:ziwei-xi") else { return XCTFail("认不出「@form:ziwei:ziwei-xi」") }
        XCTAssertEqual(zk, "ziwei:ziwei-xi")
        XCTAssertEqual(StudyEntry.form(zk).actionName, "十二宫安星")
        XCTAssertNotEqual(StudyRoute.form("gejue").id, StudyRoute.form("geju").id)
    }

    func testFormKindsAndReplace() {
        XCTAssertEqual(Set(MingliForm.allCases.filter(\.replacesOutline)), [.geju, .tiaohou, .rishi])
        XCTAssertEqual(MingliForm.allCases.filter(\.isEntry), [.gejue, .ziwei])
        for f in MingliForm.allCases { XCTAssertFalse(f.note.range(of: "[吉凶贵贱]", options: .regularExpression) != nil, "\(f) 的交代不许有断语字") }
    }

    // MARK: 穷通页脚

    private func tiaohou() throws -> BasePack.Tiaohou {
        try JSONDecoder().decode(BasePack.Tiaohou.self, from: Data("""
        {"book":"qiongtong","cells":[
          {"gan":"甲","zhi":"寅","month":"正月","yong":["丙","癸"],"quote":"q1","at":{"book":"qiongtong","ch":2,"seg":9,"k":"q1"},"sec":9},
          {"gan":"甲","zhi":"卯","month":"二月","yong":["庚","戊"],"quote":"q2","at":{"book":"qiongtong","ch":2,"seg":14,"k":"q2"},"sec":15,"unsure":"两说"},
          {"gan":"甲","zhi":"午","month":"五月","yong":["癸","丁"],"quote":"q5","at":{"book":"qiongtong","ch":2,"seg":28,"k":"q5"},"sec":28,"shared":"五六月"},
          {"gan":"甲","zhi":"未","month":"六月","yong":["丁","庚"],"quote":"q6","at":{"book":"qiongtong","ch":2,"seg":28,"k":"q6"},"sec":28,"shared":"五六月"},
          {"gan":"乙","zhi":"寅","month":"正月","yong":["丙","癸"],"quote":"q7","at":{"book":"qiongtong","ch":3,"seg":5,"k":"q7"},"sec":5}
        ]}
        """.utf8))
    }

    func testTiaohouCaption() throws {
        let t = try tiaohou()
        XCTAssertNil(TiaohouMatrix.caption(t, ch: 2, firstSeg: 3), "这一干的总论(第一节之前)不落格")
        XCTAssertEqual(TiaohouMatrix.caption(t, ch: 2, firstSeg: 9)?.label, "甲日 · 正月")
        XCTAssertEqual(TiaohouMatrix.caption(t, ch: 2, firstSeg: 14)?.label, "甲日 · 正月", "读到的这一页还在正月那一节里(二月一节从 15 段起)")
        XCTAssertEqual(TiaohouMatrix.caption(t, ch: 2, firstSeg: 20)?.key, "tiaohou:甲:卯")
        XCTAssertEqual(TiaohouMatrix.caption(t, ch: 2, firstSeg: 40)?.label, "甲日 · 五六月", "合论的几个月一并写")
        XCTAssertEqual(TiaohouMatrix.caption(t, ch: 3, firstSeg: 6)?.label, "乙日 · 正月")
        XCTAssertNil(TiaohouMatrix.caption(t, ch: 1, firstSeg: 0), "五行总论不落格")
    }

    // MARK: 三命日时表

    func testRishiOutlinePick() throws {
        let rows = GanzhiRules.jiazi.map { "\"\($0)\"" }.joined(separator: ",")
        let cols = GanzhiRules.zhi.map { "\"\($0)\"" }.joined(separator: ",")
        let p = try study("""
        {"book":"sanming","v":1,"outline":[{"kind":"tree","nodes":[{"title":"x","from":1,"to":2}]},
          {"kind":"matrix","rows":[\(rows)],"cols":[\(cols)],"cells":{"甲子|子":{"title":"甲子日子时","at":{"ch":269,"seg":0}}}}]}
        """)
        let o = try XCTUnwrap(RishiTable.outline(p))
        XCTAssertEqual(o.cell(row: "甲子", col: "子")?.at.ch, 269)
        // 时柱:五鼠遁(甲己还加甲 …… 戊癸壬子)
        XCTAssertEqual(GanzhiRules.hourGan(dayGan: "甲", hourZhi: "子"), "甲")
        XCTAssertEqual(GanzhiRules.hourGan(dayGan: "丙", hourZhi: "午"), "甲")
        XCTAssertEqual(GanzhiRules.hourGan(dayGan: "癸", hourZhi: "亥"), "癸")
    }

    // MARK: 段尾图挂哪里

    func testSegFigPlacement() {
        XCTAssertFalse(ChapterLayout.segFigAtStart("子午相冲，丑未相冲，寅申相冲，卯酉相冲，辰戌相冲，巳亥相冲。"))
        XCTAssertTrue(ChapterLayout.segFigAtStart(String(repeating: "甲", count: ChapterLayout.segFigLong + 1)))
        XCTAssertFalse(ChapterLayout.segFigAtStart(String(repeating: "甲", count: ChapterLayout.segFigLong)))
    }

    // MARK: 底座图边缘提示

    func testBaseGraphHints() {
        let rows = [["a", "b"], ["c", "d", "e", "f"]]
        let fr: [String: CGRect] = [
            "a": CGRect(x: 0, y: 0, width: 60, height: 30), "b": CGRect(x: 70, y: 0, width: 60, height: 30),
            "c": CGRect(x: 0, y: 60, width: 60, height: 30), "d": CGRect(x: 70, y: 60, width: 60, height: 30),
            "e": CGRect(x: 300, y: 60, width: 60, height: 30), "f": CGRect(x: 400, y: 60, width: 60, height: 30),
        ]
        // 看得见 0…320:第二层 e(300…360,截了一截)、f 在右边屏外
        XCTAssertEqual(BaseGraph.hints(rows: rows, frames: fr, offset: 0, width: 320), [BaseGraph.Hint(row: 1, side: .right, ids: ["e", "f"])])
        XCTAssertEqual(BaseGraph.hints(rows: rows, frames: fr, offset: 0, width: 365), [BaseGraph.Hint(row: 1, side: .right, ids: ["f"])], "e 整个看得见就不算")
        // 滑到 150…470:a、b、c、d 在左边
        XCTAssertEqual(BaseGraph.hints(rows: rows, frames: fr, offset: 150, width: 320),
                       [BaseGraph.Hint(row: 0, side: .left, ids: ["a", "b"]), BaseGraph.Hint(row: 1, side: .left, ids: ["c", "d"])])
        // 放得下就没有
        XCTAssertEqual(BaseGraph.hints(rows: rows, frames: fr, offset: 0, width: 600), [])
        XCTAssertEqual(BaseGraph.hints(rows: rows, frames: fr, offset: 0, width: 0), [], "还没量到宽度时不出")
    }

    // MARK: 书目清单不走 URLCache

    /// 本机内容服务(python http.server)只给 Last-Modified、不给 Cache-Control:URLCache 按启发式当新鲜,App 一直拿旧清单,
    /// 读法包的新文件名永远比不上。清单请求不看本地缓存——这里先往缓存里塞一份「一小时内新鲜」的旧清单,再看取到的是不是服务器那份。
    func testManifestRequestIgnoresLocalCache() async throws {
        let req = Library.manifestRequest
        XCTAssertEqual(req.cachePolicy, .reloadIgnoringLocalCacheData)
        XCTAssertEqual(req.url?.lastPathComponent, "manifest.json")
        XCTAssertEqual(Library.freshRequest(URL(string: "https://example.invalid/desk/v1/fonts/index.json")!).cachePolicy, .reloadIgnoringLocalCacheData)

        let cache = URLCache(memoryCapacity: 1 << 20, diskCapacity: 0)
        let old = HTTPURLResponse(url: req.url!, statusCode: 200, httpVersion: "HTTP/1.1",
                                  headerFields: ["Content-Type": "application/json", "Cache-Control": "max-age=3600"])!
        cache.storeCachedResponse(CachedURLResponse(response: old, data: Data(#"{"old":true}"#.utf8)), for: URLRequest(url: req.url!))
        let cfg = URLSessionConfiguration.ephemeral
        cfg.urlCache = cache
        cfg.protocolClasses = [FreshStub.self]
        let session = URLSession(configuration: cfg)
        let (data, _) = try await session.data(for: req)
        XCTAssertEqual(String(decoding: data, as: UTF8.self), #"{"new":true}"#, "清单请求拿到的必须是服务器那份")
    }
}

/// 假的服务器:什么请求都答一份「新清单」。
private final class FreshStub: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        let r = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: r, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(#"{"new":true}"#.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
