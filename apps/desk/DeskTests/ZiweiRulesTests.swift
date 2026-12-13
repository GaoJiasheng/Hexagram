import XCTest
import CryptoKit
@testable import Desk

/// 观数组第 5 批收尾:紫微斗数十二宫安星(ZiweiRules)。
/// 夹具 DeskTests/Fixtures/ziwei-fixtures.json 由 scripts/desk/study/derive-ziwei-fixtures.mjs 从站内引擎
/// src/features/shared/ziwei/anxing.js(唯一真源)算出;同一脚本把站内规则表逐字拷进 Desk/Model/ziwei-anxing.json。
final class ZiweiRulesTests: XCTestCase {
    typealias Z = ZiweiRules

    struct Fixture: Decodable {
        struct Case: Decodable {
            var `in`: [Val]
            var m: Int
            var sn: String
            var ming: String
            var shen: String
            var ju: [Val]
            var zw: String
            var tf: String
            var hua: String
            var zhu: String
            var gan: String
            var name: String
            var flag: String
            var stars: String
            var cs: String
            var bs: String
            var dx: [Int]
            var xx: [Int]
            var r: String
            var qk: [String?]
            var t: String
            /// 只 variantCases 有:「规则 id:读法 id」、该规则那一步的 [result, basis]、该步记下的 variant
            var v: String?
            var kt: [String]?
            var vs: String?
        }
        struct TextCase: Decodable { var `in`: [Val]; var steps: [[String]] }
        struct Solar: Decodable { var ymdh: [Int]; var late: Bool; var out: [Val] }
        /// 夹具里混排的字符串 / 数 / 真假。
        enum Val: Decodable {
            case s(String), i(Int), b(Bool)
            init(from d: Decoder) throws {
                let c = try d.singleValueContainer()
                if let b = try? c.decode(Bool.self) { self = .b(b) }
                else if let i = try? c.decode(Int.self) { self = .i(i) }
                else { self = .s(try c.decode(String.self)) }
            }
            var s: String { if case .s(let v) = self { return v }; return "" }
            var i: Int { if case .i(let v) = self { return v }; return -1 }
            var b: Bool { if case .b(let v) = self { return v }; return false }
        }
        var tableSha256: String
        var ruleIds: [String]
        var palaceNames: [String]
        var changsheng: [String]
        var boshi: [String]
        var starRule: [String: String]
        var starKind: [String: String]
        var texts: [String: String]
        var solar: [Solar]
        var textCases: [TextCase]
        var cases: [Case]
        var variantCases: [Case]
    }
    private static let fx: Fixture = {
        let url = Bundle(for: ZiweiRulesTests.self).url(forResource: "ziwei-fixtures", withExtension: "json")!
        return try! JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }()
    private static let b62 = Array("0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ")

    private func input(_ v: [Fixture.Val]) -> Z.Input {
        let gz = v[0].s
        return Z.Input(yearGan: String(gz.prefix(1)), yearZhi: String(gz.suffix(1)), month: v[1].i, leap: v[2].b, day: v[3].i,
                       hour: GanzhiRules.zhiIndex(v[4].s)!, gender: v[5].s)
    }
    private func hex(_ s: String) -> [Int] { s.map { Int(String($0), radix: 16)! } }

    // MARK: 606 例全量对拍

    /// 每例逐项比:月、顺逆、命身宫、局、紫微天府、四化、命主身主,十二宫各自的干、名、命身、星(名 · 类 · 规则 · 四化,按安星先后)、
    /// 长生、博士、大小限,以及 38 步的 ruleId · qk · 动到的宫。打印第一处差异与对上的例数。
    func testAllCasesMatchSiteEngine() {
        let f = Self.fx
        XCTAssertEqual(f.cases.count, 606)
        var ok = 0
        var firstDiff: String?
        var nDiff = 0
        for c in f.cases {
            guard let r = Z.anxing(input(c.in)) else { nDiff += 1; firstDiff = firstDiff ?? "\(c.in):排不出"; continue }
            let diffs = self.diffs(c, r)
            if diffs.isEmpty { ok += 1 } else {
                nDiff += 1
                if firstDiff == nil { firstDiff = "\(c.in.map { "\($0.s)\($0.i == -1 ? "" : String($0.i))\($0.b ? "闰" : "")" }) \(diffs.first!)" }
            }
        }
        print("紫微安星对拍:\(ok)/\(f.cases.count) 例逐项一致")
        XCTAssertEqual(nDiff, 0, "第一处差异:\(firstDiff ?? "")")
    }

    /// 异文读法(魁钺「他本」):传入规则表里那一组后与站内逐项一致;魁钺那一步的文字、variant 标记一字不差;
    /// 同本书的年干不带 variant,辛 / 丙 / 丁年落宫与默认不同。
    func testVariantCasesMatchSite() throws {
        let f = Self.fx
        let t = try XCTUnwrap(Z.table)
        XCTAssertEqual(f.variantCases.count, 20)
        var nOver = 0
        for c in f.variantCases {
            let parts = try XCTUnwrap(c.v).split(separator: ":").map(String.init)
            let v = try XCTUnwrap(t.variant(parts[0], parts[1]), "规则表里没有 \(c.v ?? "")")
            let r = try XCTUnwrap(Z.anxing(input(c.in), variants: [parts[0]: v]))
            let d = diffs(c, r)
            XCTAssertTrue(d.isEmpty, "\(c.in.map(\.s)) \(d.first ?? "")")
            let s = try XCTUnwrap(r.steps.first { $0.ruleId == parts[0] })
            XCTAssertEqual([s.result, s.basis], c.kt)
            XCTAssertEqual(s.variant, c.vs)
            XCTAssertEqual(r.variants, [parts[0]: parts[1]])
            if s.variant != nil {
                nOver += 1
                XCTAssertNotEqual(Z.anxing(input(c.in))!.whereIs("天钺"), r.whereIs("天钺"), "他本落宫应与本书不同")
            }
        }
        XCTAssertGreaterThan(nOver, 0)
        // 不传读法:照本书,不带 variant
        XCTAssertTrue(Z.anxing(.bookExample)!.steps.allSatisfy { $0.variant == nil })
        // 辛年:本书魁寅钺午 → 他本魁午钺寅;丙年钺戌 → 他本钺酉
        let v = try XCTUnwrap(t.variant("kuiyue", "taben"))
        let xin = Z.Input(yearGan: "辛", yearZhi: "未", month: 1, day: 1, hour: 0, gender: "男")
        XCTAssertEqual([Z.anxing(xin)!.whereIs("天魁"), Z.anxing(xin)!.whereIs("天钺")], ["寅", "午"])
        XCTAssertEqual([Z.anxing(xin, variants: ["kuiyue": v])!.whereIs("天魁"), Z.anxing(xin, variants: ["kuiyue": v])!.whereIs("天钺")], ["午", "寅"])
        let bing = Z.Input(yearGan: "丙", yearZhi: "寅", month: 1, day: 1, hour: 0, gender: "男")
        XCTAssertEqual(Z.anxing(bing, variants: ["kuiyue": v])!.whereIs("天钺"), "酉")
        XCTAssertEqual(v.lines, ["辛": "六辛逢马虎", "丙丁": "丙丁猪鸡位"])
    }

    /// 魁钺那一步说现用哪种读法:照本书 / 开着他本、这一年另落 / 开着他本、这一年两本同句;别的步不说。
    func testKuiyueReadingLine() throws {
        let t = try XCTUnwrap(Z.table)
        let v = try XCTUnwrap(t.variant("kuiyue", "taben"))
        let xin = Z.Input(yearGan: "辛", yearZhi: "未", month: 1, day: 1, hour: 0, gender: "男")
        let jia = Z.Input.bookExample
        let ky = { (c: Z.Chart) in c.steps[c.step("kuiyue")!] }
        let book = try XCTUnwrap(ZiweiText.readingLine(ky(Z.anxing(xin)!), table: t, taben: false))
        XCTAssertTrue(book.hasPrefix("现照本书"), book)
        XCTAssertTrue(book.contains("「六辛逢马虎」「丙丁猪鸡位」"), "他本两句按歌诀先后:\(book)")
        let on = try XCTUnwrap(ZiweiText.readingLine(ky(Z.anxing(xin, variants: ["kuiyue": v])!), table: t, taben: true))
        XCTAssertTrue(on.contains("现用他本") && on.contains("「六辛逢马虎」") && on.contains("本书作「六辛逢虎马」"), on)
        let same = try XCTUnwrap(ZiweiText.readingLine(ky(Z.anxing(jia, variants: ["kuiyue": v])!), table: t, taben: true))
        XCTAssertTrue(same.contains("与本书同句「甲戊庚牛羊」"), same)
        let a = Z.anxing(jia)!
        XCTAssertNil(ZiweiText.readingLine(a.steps[a.step("lucun")!], table: t, taben: true))
        // 用了他本的那一步,来历签说他本(卡下仍引本书原句);中宫小卡只出读法名;同句的年干仍是「本书」
        XCTAssertEqual(t.tag(for: ky(Z.anxing(xin, variants: ["kuiyue": v])!)), "他本 \u{B7} 下引本书原句")
        XCTAssertEqual(t.tag(for: ky(Z.anxing(xin, variants: ["kuiyue": v])!), brief: true), "他本")
        XCTAssertEqual(t.tag(for: ky(Z.anxing(jia, variants: ["kuiyue": v])!)), "本书")
        // 页面开关默认开(owner 2026-12-14 定),引擎默认仍照本书;盘下那句两种状态都说清现照哪种、另一种是什么
        XCTAssertEqual(v.defaultOn, true)
        let noteOn = try XCTUnwrap(ZiweiText.tabenNote(t, on: true))
        XCTAssertTrue(noteOn.contains("默认按通行的他本歌诀「六辛逢马虎」「丙丁猪鸡位」") && noteOn.contains("本书原句「六辛逢虎马」「丙丁猪狗位」照录"), noteOn)
        let noteOff = try XCTUnwrap(ZiweiText.tabenNote(t, on: false))
        XCTAssertTrue(noteOff.hasPrefix("天魁天钺现照本书「六辛逢虎马」「丙丁猪狗位」"), noteOff)
        // 回放头几步外圈空着,中宫说一句;到安紫微那一步起不说
        let zi = try XCTUnwrap(t.index("ziwei"))
        let hint = try XCTUnwrap(ZiweiText.emptyHint(t, upto: 0))
        XCTAssertTrue(hint.contains("第 \(zi + 1) 步起才往宫里安星"), hint)
        XCTAssertNotNil(ZiweiText.emptyHint(t, upto: zi - 1))
        XCTAssertNil(ZiweiText.emptyHint(t, upto: zi))
        for s in [book, on, same, noteOn, noteOff, hint] { for w in KitText.verdictWords { XCTAssertFalse(s.contains(w), "「\(w)」出现在:\(s)") } }
    }

    /// 一例与站内结果逐项比,返回差异(空 = 一致)。
    private func diffs(_ c: Fixture.Case, _ r: Z.Chart) -> [String] {
        let f = Self.fx
        var diffs: [String] = []
        func eq<T: Equatable>(_ a: T, _ b: T, _ what: String) { if a != b { diffs.append("\(what):Swift \(a) · 站内 \(b)") } }
        do {
            eq(r.month, c.m, "归月"); eq(r.shunNi, c.sn, "顺逆")
            eq(r.mingGong, c.ming, "命宫"); eq(r.shenGong, c.shen, "身宫")
            eq(r.ju.n, c.ju[0].i, "局数"); eq(r.ju.nayin, c.ju[1].s, "纳音"); eq(r.ju.name, c.ju[2].s, "局名")
            eq(r.ziwei, c.zw, "紫微"); eq(r.tianfu, c.tf, "天府")
            eq(Z.hua.map { r.sihua[$0] ?? "" }.joined(), c.hua, "四化")
            eq(r.mingzhu + r.shenzhu, c.zhu, "命主身主")
            eq(r.palaces.map(\.gan).joined(), c.gan, "宫干")
            eq(r.palaces.map(\.name), hex(c.name).map { f.palaceNames[$0] }, "宫名")
            eq(r.palaces.map { ($0.isMing ? 1 : 0) + ($0.isShen ? 2 : 0) }, c.flag.map { Int(String($0))! }, "命身")
            let starsSite = c.stars.components(separatedBy: "|")
            for (i, p) in r.palaces.enumerated() {
                let mine = p.stars.map { $0.name + ($0.hua ?? "") }.joined(separator: " ")
                eq(mine, starsSite[i], "\(p.zhi)宫诸星")
                for s in p.stars {
                    eq(s.rule, f.starRule[s.name] ?? "?", "\(s.name)的规则")
                    eq(s.kind, f.starKind[s.name] ?? "?", "\(s.name)的类")
                }
                eq(p.daxian.to, p.daxian.from + 9, "\(p.zhi)宫大限十年")
            }
            eq(r.palaces.map(\.changsheng), hex(c.cs).map { f.changsheng[$0] }, "长生")
            eq(r.palaces.map(\.boshi), hex(c.bs).map { f.boshi[$0] }, "博士")
            eq(r.palaces.map(\.daxian.from), c.dx, "大限")
            eq(r.palaces.map(\.xiaoxian), c.xx, "小限")
            eq(r.steps.map(\.ruleId), c.r.map { f.ruleIds[Self.b62.firstIndex(of: $0)!] }, "步骤次序")
            eq(r.steps.map(\.qk), c.qk, "原文分句键")
            eq(r.steps.map { $0.touched.joined() }, c.t.components(separatedBy: "|"), "各步动到的宫")
        }
        return diffs
    }

    /// 几例的步骤文字(白话那一句与怎么数来的)一字不差。
    func testStepTextMatchesSite() {
        for t in Self.fx.textCases {
            guard let r = Z.anxing(input(t.in)) else { XCTFail("排不出"); continue }
            XCTAssertEqual(r.steps.count, t.steps.count)
            for (i, s) in r.steps.enumerated() {
                XCTAssertEqual(s.result, t.steps[i][0], "\(t.in.map(\.s)) 第 \(i + 1) 步 result")
                XCTAssertEqual(s.basis, t.steps[i][1], "\(t.in.map(\.s)) 第 \(i + 1) 步 basis")
            }
        }
    }

    // MARK: 书中自举之例

    func testBookExamples() {
        // 「假如正月生子时就在寅宫安身命，丑时逆转丑安命，顺去卯安身」
        let a = Z.anxing(.bookExample)!
        XCTAssertEqual(a.mingGong, "寅"); XCTAssertEqual(a.shenGong, "寅")
        var b = Z.Input.bookExample; b.hour = 1
        let rb = Z.anxing(b)!
        XCTAssertEqual(rb.mingGong, "丑"); XCTAssertEqual(rb.shenGong, "卯")
        // 「如是正月初一生者是火局，酉宫起初一日，就从酉宫起紫微」
        XCTAssertEqual(a.ju.name, "火六局"); XCTAssertEqual(a.ziwei, "酉")
        XCTAssertEqual(a.steps[a.step("ziwei")!].qk, "6-1")
        // 「如甲生人廉贞化禄、破军化权、武曲化科、太阳化忌是也」
        XCTAssertEqual(a.sihua, ["禄": "廉贞", "权": "破军", "科": "武曲", "忌": "太阳"])
        // 「如子时生者劫空俱在亥宫」
        XCTAssertEqual(a.whereIs("地劫"), "亥"); XCTAssertEqual(a.whereIs("天空"), "亥")
        // 文昌「从戌上起子时，就在戌宫安，若丑时逆至酉宫安之」;文曲「生子时就在辰宫安，若丑时顺去巳宫安之」
        XCTAssertEqual(a.whereIs("文昌"), "戌"); XCTAssertEqual(rb.whereIs("文昌"), "酉")
        XCTAssertEqual(a.whereIs("文曲"), "辰"); XCTAssertEqual(rb.whereIs("文曲"), "巳")
        // 右弼「如正月便成戌宫安之，二月在酉宫」
        XCTAssertEqual(a.whereIs("右弼"), "戌")
        var feb = Z.Input.bookExample; feb.month = 2
        XCTAssertEqual(Z.anxing(feb)!.whereIs("右弼"), "酉")
        // 「假如癸禄在子，丑宫安擎羊，亥宫安陀罗」
        let gui = Z.anxing(Z.Input(yearGan: "癸", yearZhi: "亥", month: 1, day: 1, hour: 1, gender: "女"))!
        XCTAssertEqual(gui.whereIs("禄存"), "子"); XCTAssertEqual(gui.whereIs("擎羊"), "丑"); XCTAssertEqual(gui.whereIs("陀罗"), "亥")
        // 「又若闰月正月生者要在二月内起安身命」
        var leap = Z.Input.bookExample; leap.leap = true
        let rl = Z.anxing(leap)!
        XCTAssertEqual(rl.month, 2)
        XCTAssertEqual(rl.mingGong, Z.anxing(feb)!.mingGong)
        // 十二宫自命宫逆转:命宫寅 → 兄弟丑 → 妻妾子
        XCTAssertEqual(a.palace("丑")?.name, "兄弟"); XCTAssertEqual(a.palace("子")?.name, "妻妾")
        // 甲年寅宫起丙(「甲己之岁起丙寅」)
        XCTAssertEqual(a.palace("寅")?.gan, "丙")
    }

    func testInvalidInputsGiveNil() {
        XCTAssertNil(Z.anxing(Z.Input(yearGan: "甲", yearZhi: "丑", month: 1, day: 1, hour: 0, gender: "男")), "干支阴阳不配")
        XCTAssertNil(Z.anxing(Z.Input(yearGan: "甲", yearZhi: "子", month: 13, day: 1, hour: 0, gender: "男")))
        XCTAssertNil(Z.anxing(Z.Input(yearGan: "甲", yearZhi: "子", month: 1, day: 31, hour: 0, gender: "男")))
        XCTAssertNil(Z.anxing(Z.Input(yearGan: "甲", yearZhi: "子", month: 1, day: 1, hour: 12, gender: "男")))
        XCTAssertNil(Z.anxing(Z.Input(yearGan: "甲", yearZhi: "子", month: 1, day: 1, hour: 0, gender: "")))
    }

    // MARK: 规则表

    /// 随 App 带的规则表与站内那份逐字相同(sha256),规则次序与夹具一致。
    func testBundledTableIsSiteCopy() throws {
        let url = try XCTUnwrap([Bundle.main, Bundle(for: ZiweiRulesTests.self)].lazy.compactMap { $0.url(forResource: "ziwei-anxing", withExtension: "json") }.first,
                                "App 里没有 ziwei-anxing.json")
        let digest = SHA256.hash(data: try Data(contentsOf: url)).map { String(format: "%02x", $0) }.joined()
        XCTAssertEqual(digest, Self.fx.tableSha256, "规则表与站内不一致:重跑 node scripts/desk/study/derive-ziwei-fixtures.mjs")
        let t = try XCTUnwrap(Z.table)
        XCTAssertEqual(t.rules.map(\.id), Self.fx.ruleIds)
        XCTAssertEqual(t.source.ch, Z.chapter); XCTAssertEqual(t.source.slug, Z.book)
        XCTAssertEqual(t.rules.map(\.step), Array(1...t.rules.count))
        XCTAssertEqual(t.rules.filter(\.isTongxing).map(\.id), ["ziwei", "tianfu", "huoling-shi", "daxian-sui"])
    }

    /// 每条「本书」规则的 kw、每句分句原文,都是第 57 章所指那一段原文的精确子串;通行法不许挂原文冒充。
    func testQuotesAreChapterSubstrings() throws {
        let t = try XCTUnwrap(Z.table)
        let texts = Self.fx.texts
        var n = 0
        for r in t.rules {
            XCTAssertEqual(r.ch, Z.chapter)
            if r.isTongxing {
                XCTAssertNil(r.kw, "\(r.id) 是通行法,不该有 kw"); XCTAssertNil(r.p)
            } else {
                let p = try XCTUnwrap(r.p, r.id), kw = try XCTUnwrap(r.kw, r.id)
                let o = try XCTUnwrap(texts[String(p)], "\(r.id):夹具里没有第 \(p) 段")
                XCTAssertTrue(o.contains(kw), "\(r.id):「\(kw)」不在第 57 章第 \(p) 段")
                n += 1
            }
            for (k, q) in r.quotes ?? [:] {
                let o = try XCTUnwrap(texts[String(q.p)], "\(r.id).\(k):夹具里没有第 \(q.p) 段")
                XCTAssertTrue(o.contains(q.kw), "\(r.id).\(k):「\(q.kw)」不在第 57 章第 \(q.p) 段")
                n += 1
            }
        }
        XCTAssertGreaterThan(n, 120)
    }

    /// 引擎走全部 60 年干支 × 男女:每步的 ruleId 都在表里、qk 都能在该条 quotes 里找到(按局安紫微例外:歌诀只举了头几日);
    /// 每条规则都被用到;按局安紫微歌诀举到的那几日标「通行安法 · 歌诀此日相合」。
    func testStepsResolveToTable() throws {
        let t = try XCTUnwrap(Z.table)
        var seen = Set<String>()
        for y in 0..<60 {
            for (mo, lp, d, h) in [(1, false, 1, 0), (5, true, 17, 7), (12, true, 30, 11), (8, false, y % 30 + 1, y % 12)] {
                for g in ["男", "女"] {
                    let r = try XCTUnwrap(Z.anxing(Z.Input(yearGan: Z.gan[y % 10], yearZhi: Z.zhi[y % 12], month: mo, leap: lp, day: d, hour: h, gender: g)))
                    XCTAssertEqual(r.steps.map(\.ruleId), t.rules.map(\.id), "步骤次序即规则表次序(回放的第几步 = 规则表第几条)")
                    for s in r.steps {
                        seen.insert(s.ruleId)
                        let rule = try XCTUnwrap(t.rule(s.ruleId), s.ruleId)
                        if let k = s.qk, s.ruleId != "ziwei" { XCTAssertNotNil(rule.quotes?[k], "\(s.ruleId) 的 qk「\(k)」") }
                        if !rule.isTongxing { XCTAssertNotNil(t.quote(for: s), "\(s.ruleId) 本书的步一定有原文") }
                    }
                }
            }
        }
        XCTAssertEqual(seen, Set(t.rules.map(\.id)))
        let eg = Z.anxing(.bookExample)!
        XCTAssertEqual(t.tag(for: eg.steps[eg.step("ziwei")!]), "通行安法 \u{B7} 歌诀此日相合")
        XCTAssertEqual(t.tag(for: eg.steps[eg.step("tianfu")!]), "底本未载 \u{B7} 通行安法")
        XCTAssertEqual(t.tag(for: eg.steps[eg.step("ming")!]), "本书")
        // 阅读页段首签:第 57 章挂了规则的段(第 2 段即安命宫那一段)
        XCTAssertEqual(t.segRules[0], "ming")
        XCTAssertEqual(Set(t.segRules.values).count, t.segRules.count)
    }

    // MARK: 公历换算

    /// 与站内 lunar-javascript 同一批换算例对:年以正月初一换年、闰月、23 点两种口径。
    func testSolarConversionMatchesSite() {
        var bad: [String] = []
        for s in Self.fx.solar {
            let y = s.ymdh
            guard let l = Z.lunar(year: y[0], month: y[1], day: y[2], clockHour: y[3], lateZiNextDay: s.late) else { bad.append("\(y) 换不出"); continue }
            let mine = "\(l.yearGan)\(l.yearZhi) \(l.month)\(l.leap ? "闰" : "") \(l.day) \(Z.zhi[l.hour])"
            let site = "\(s.out[0].s) \(s.out[1].i)\(s.out[2].b ? "闰" : "") \(s.out[3].i) \(s.out[4].s)"
            if mine != site { bad.append("\(y)\(s.late ? "" : " 23 点不进日"):Swift \(mine) · 站内 \(site)") }
        }
        print("公历换算对拍:\(Self.fx.solar.count - bad.count)/\(Self.fx.solar.count)")
        XCTAssertTrue(bad.isEmpty, bad.joined(separator: "\n"))
        XCTAssertNil(Z.lunar(year: 2023, month: 2, day: 30, clockHour: 1), "2 月 30 日")
        XCTAssertEqual(Z.hourIndex(clock: 23), 0); XCTAssertEqual(Z.hourIndex(clock: 0), 0); XCTAssertEqual(Z.hourIndex(clock: 1), 1); XCTAssertEqual(Z.hourIndex(clock: 22), 11)
    }

    // MARK: 不出断语

    /// 盘上与回放里会出现的字:各步白话、规则表的 what / note / 分句原文、件里的说明文字,一个断语字样都不许有
    /// (宫名「福德」是宫名,不算)。
    func testNoVerdictWords() throws {
        let t = try XCTUnwrap(Z.table)
        var texts: [String] = ZiweiText.fixedLines
        for r in t.rules { texts += [r.name, r.what, r.note ?? ""] + (r.quotes ?? [:]).values.map(\.kw) + [r.kw ?? ""] }
        for x in t.notCovered { texts += [x.name, x.why] }
        texts += MingliForm.allCases.map(\.note)
        for y in 0..<60 { for g in ["男", "女"] {
            let r = Z.anxing(Z.Input(yearGan: Z.gan[y % 10], yearZhi: Z.zhi[y % 12], month: y % 12 + 1, leap: y % 7 == 0, day: y % 30 + 1, hour: y % 12, gender: g))!
            texts += r.steps.flatMap { [$0.result, $0.basis, ZiweiText.display($0.result)] }
            for p in r.palaces { texts += [ZiweiText.palaceSpoken(p, chart: r)] }
            texts += [ZiweiText.summary(r)]
        } }
        for s in texts {
            let s2 = s.replacingOccurrences(of: "福德", with: "")
            for w in KitText.verdictWords { XCTAssertFalse(s2.contains(w), "「\(w)」出现在:\(s)") }
        }
    }
}
