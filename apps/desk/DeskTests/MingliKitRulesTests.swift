import XCTest
import UIKit
@testable import Desk

/// 底座件库(Reader/MingliKit)新补的规则与几条不许破的约束。
/// 夹具 DeskTests/Fixtures/mingli-kit-fixtures.json 由 scripts/desk/study/derive-mingli-kit-fixtures.mjs 从站内规则层与
/// 站内《三命通会》原文算出 / 解析出(规格 docs/desk-mingli-interactive-design.md §1-7)。
final class MingliKitRulesTests: XCTestCase {
    typealias G = GanzhiRules
    typealias T = MingliTables

    struct Fixture: Decodable {
        struct Term: Decodable { var name: String; var kind: String; var monthZhi: String; var kw: String }
        struct Seg: Decodable { var name: String; var gan: String?; var wuxing: String; var role: String?; var days: Int; var kw: String; var note: String? }
        struct Month: Decodable { var zhi: String; var segs: [Seg] }
        struct Siling: Decodable { var qian: [Month]; var hou: [Month] }
        struct Xing: Decodable { var from: String; var to: String; var kw: String; var group: String }
        struct Kong: Decodable { var ganzhi: String; var xun: String; var kong: [String] }
        struct Order: Decodable { var gan: String; var order: [String] }
        struct CSOrder: Decodable { var tongxing: [Order]; var tongsheng: [Order] }
        var jieqi24: [Term]
        var siling: Siling
        var xing: [Xing]
        var xunkong: [Kong]
        var changshengOrder: CSOrder
    }

    private func fixture() throws -> Fixture {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "mingli-kit-fixtures", withExtension: "json"), "夹具没拷进测试包")
        return try JSONDecoder().decode(Fixture.self, from: Data(contentsOf: url))
    }

    // MARK: 与站内对拍

    func testJieqi24() throws {
        let f = try fixture()
        XCTAssertEqual(G.jieqi24.count, 24)
        for (i, t) in f.jieqi24.enumerated() {
            let m = G.jieqi24[i]
            XCTAssertEqual(m.name, t.name, "第 \(i) 个节气")
            XCTAssertEqual(m.isJie, t.kind == "jie", t.name)
            XCTAssertEqual(m.monthZhi, t.monthZhi, t.name)
            XCTAssertEqual(G.jieqiPair(monthZhi: m.monthZhi), t.kw, "原文写法")
        }
        // 节就是 jieOfMonth,与旧表一致
        XCTAssertEqual(G.jieqi24.filter(\.isJie).map(\.name), G.jieOfMonth)
    }

    func testSilingTables() throws {
        let f = try fixture()
        for (src, months) in [(T.SilingSource.qian, f.siling.qian), (.hou, f.siling.hou)] {
            XCTAssertEqual(months.map(\.zhi), T.monthOrder)
            for m in months {
                let mine = T.siling(m.zhi, src)
                XCTAssertEqual(mine.count, m.segs.count, "\(src) \(m.zhi) 段数")
                for (a, b) in zip(mine, m.segs) {
                    XCTAssertEqual(a.name, b.name); XCTAssertEqual(a.gan, b.gan); XCTAssertEqual(a.wuxing, b.wuxing)
                    XCTAssertEqual(a.role, b.role); XCTAssertEqual(a.days, b.days); XCTAssertEqual(a.kw, b.kw); XCTAssertEqual(a.note, b.note)
                    if let g = a.gan { XCTAssertEqual(G.ganWuxing(g), a.wuxing, a.kw) }
                }
            }
        }
        // 篇首一表各月都是三十日;逐月一表照录(酉 32、子 26)
        XCTAssertTrue(T.monthOrder.allSatisfy { T.siling($0, .qian).reduce(0) { $0 + $1.days } == 30 })
        XCTAssertEqual(T.siling("酉", .hou).reduce(0) { $0 + $1.days }, 32)
    }

    func testXingArrows() throws {
        let f = try fixture()
        XCTAssertEqual(G.xingArrows.map { $0.from + $0.to }, f.xing.map { $0.from + $0.to })
        XCTAssertEqual(G.xingArrows.map(\.kw), f.xing.map(\.kw))
        // 每一箭都在站内三刑表的同一组里
        for a in G.xingArrows {
            XCTAssertNotNil(G.xing.first { !$0.isSelf && $0.zhi.contains(a.from) && $0.zhi.contains(a.to) }, a.kw)
        }
    }

    func testXunKong() throws {
        let f = try fixture()
        XCTAssertEqual(f.xunkong.count, 60)
        for k in f.xunkong {
            XCTAssertEqual(G.xun(k.ganzhi), k.xun, k.ganzhi)
            XCTAssertEqual(G.xunKong(k.ganzhi), k.kong, k.ganzhi)
        }
        XCTAssertEqual(G.xunKong("甲子"), ["戌", "亥"])
        XCTAssertEqual(G.xunKong("乙巳"), ["寅", "卯"], "甲辰旬以寅卯为空亡")
    }

    func testChangshengOrder() throws {
        let f = try fixture()
        for (rule, list) in [(G.ChangshengRule.yangShunYinNi, f.changshengOrder.tongxing), (.tongShengTongSi, f.changshengOrder.tongsheng)] {
            for o in list { XCTAssertEqual(G.changshengOrder(o.gan, rule: rule), o.order, "\(o.gan) \(rule)") }
        }
        // 长生轮的转法:内圈第 i 支停在 dir × i × 30 + rot,正好落在它那一位(k × 30)
        for g in G.gan {
            for r in T.changshengRules {
                let t = ChangshengWheel.target(g, r)
                for (i, z) in G.zhi.enumerated() {
                    guard let k = G.changshengOrder(g, rule: r)?.firstIndex(of: z) else { return XCTFail() }
                    let ang = (t.dir * Double(i) * 30 + t.rot).truncatingRemainder(dividingBy: 360)
                    XCTAssertEqual((ang + 720).truncatingRemainder(dividingBy: 360), Double(k) * 30, accuracy: 0.001, "\(g)\(z)")
                }
            }
        }
    }

    // MARK: 件的几何与排法

    func testWangxiangCycle() {
        for r in T.lingRules {
            for z in G.zhi {
                guard let ling = G.lingWuxing(monthZhi: z, rule: r), let li = G.wuxing.firstIndex(of: ling) else { return XCTFail() }
                for (k, st) in T.wangxiangCycle.enumerated() {
                    XCTAssertEqual(G.wangxiang(G.wuxing[(li + k) % 5], monthZhi: z, rule: r), st, "\(z) \(r) 第 \(k) 字")
                }
                // 五个字的转角:旺字停在当令之行
                XCTAssertEqual(WangxiangWheel.target(z, r), Double(li) * 72)
            }
        }
    }

    func testShishenDialSectors() {
        for d in G.gan {
            guard let rot = T.dialRotation(day: d) else { return XCTFail() }
            for g in G.gan {
                guard let k = T.dialSector(day: d, gan: g), let base = T.dialBaseAngle(g), let n = G.shishen(day: d, other: g) else { return XCTFail() }
                // 名字在这一扇区的两神之中
                XCTAssertTrue(T.dialSectors[k].2.contains(n), "\(d)\(g) \(n)")
                // 转完之后落在第 k 扇区(k × 72 ± 36)里
                var a = (base + rot).truncatingRemainder(dividingBy: 360)
                if a < -36 { a += 360 }
                if a > 324 { a -= 360 }
                XCTAssertEqual(a, Double(k) * 72, accuracy: 20, "\(d) 为日主时 \(g) 落在 \(T.dialSectors[k].1)")
            }
        }
    }

    func testZhiLinks() {
        let all = T.zhiLinks(Set(T.ZhiRel.allCases))
        let count: (T.ZhiRel) -> Int = { k in all.filter { $0.kind == k }.count }
        XCTAssertEqual(count(.chong), 6); XCTAssertEqual(count(.liuhe), 6); XCTAssertEqual(count(.sanhe), 4)
        XCTAssertEqual(count(.sanhui), 4); XCTAssertEqual(count(.hai), 6)
        XCTAssertEqual(all.filter { $0.kind == .xing && !$0.isSelf }.count, 8, "刑八箭")
        XCTAssertEqual(all.filter { $0.kind == .xing && $0.isSelf }.map { $0.zhi[0] }, ["辰", "午", "酉", "亥"], "自刑四位")
        // among:只留成员全在其中的
        let among = T.zhiLinks(Set(T.ZhiRel.allCases), among: ["子", "午", "卯"])
        XCTAssertEqual(Set(among.map { $0.kind.rawValue + $0.zhi.joined() }), ["chong子午", "xing子卯", "xing卯子", "xing午"])

        // 几何:六冲过盘心;六合、六害各是一组平行弦
        let c = CGPoint(x: 0, y: 0)
        func dir(_ l: T.ZhiLink) -> CGVector {
            let a = zhiPoint(G.zhiIndex(l.zhi[0])!, center: c, r: 100), b = zhiPoint(G.zhiIndex(l.zhi[1])!, center: c, r: 100)
            return CGVector(dx: b.x - a.x, dy: b.y - a.y)
        }
        for l in all where l.kind == .chong {
            let a = zhiPoint(G.zhiIndex(l.zhi[0])!, center: c, r: 100), b = zhiPoint(G.zhiIndex(l.zhi[1])!, center: c, r: 100)
            XCTAssertEqual(hypot((a.x + b.x) / 2, (a.y + b.y) / 2), 0, accuracy: 0.001, "冲是直径")
        }
        for k in [T.ZhiRel.liuhe, .hai] {
            let ds = all.filter { $0.kind == k }.map(dir)
            for d in ds.dropFirst() { XCTAssertEqual(d.dx * ds[0].dy - d.dy * ds[0].dx, 0, accuracy: 0.01, "\(k.label)是平行弦") }
        }
    }

    /// 叠线错开:同一对支上的几条线,弧顶两两相差 ≥ 14 点。
    func testOverlapSeparation() {
        let ap = ZhiGeometry.apexes(T.zhiLinks(Set(T.ZhiRel.allCases)))
        var byPair: [String: [CGFloat]] = [:]
        for (l, a) in ap { byPair[l.zhi.sorted().joined(), default: []].append(a) }
        XCTAssertTrue(byPair.values.contains { $0.count >= 2 }, "确有叠线(寅巳、寅申、巳申、丑未、子卯)")
        for (k, xs) in byPair {
            for i in xs.indices { for j in xs.indices where j > i { XCTAssertGreaterThanOrEqual(abs(xs[i] - xs[j]), 14, k) } }
        }
    }

    // MARK: 颜色

    /// 五行色:深浅两色下五色两两 CIEDE2000 色差 ≥ 20(旧色土 / 金只有 15–16)。
    func testWuxingColorsDistinct() {
        for dark in [false, true] {
            let cs = G.wuxing.map { w -> (String, String) in (w, dark ? WuxingColor.hex[w]!.dark : WuxingColor.hex[w]!.light) }
            for i in cs.indices {
                for j in cs.indices where j > i {
                    let d = Self.de2000(cs[i].1, cs[j].1)
                    XCTAssertGreaterThanOrEqual(d, 20, "\(dark ? "深" : "浅")色 \(cs[i].0)\(cs[j].0) 色差 \(d)")
                }
            }
        }
        // 金是白银灰(近乎无彩)、土是赭黄(偏黄的暖色)
        let lab = Self.lab(WuxingColor.hex["金"]!.dark)
        XCTAssertLessThan(hypot(lab.1, lab.2), 8, "金近乎无彩")
        let tu = Self.lab(WuxingColor.hex["土"]!.dark)
        XCTAssertGreaterThan(tu.2, 30, "土偏黄")
    }

    static func lab(_ hex: String) -> (Double, Double, Double) {
        let c = UIColor(hex: hex)
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        c.getRed(&r, green: &g, blue: &b, alpha: &a)
        func lin(_ v: CGFloat) -> Double { let v = Double(v); return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
        let R = lin(r), Gc = lin(g), B = lin(b)
        let X = (0.4124 * R + 0.3576 * Gc + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * Gc + 0.0722 * B, Z = (0.0193 * R + 0.1192 * Gc + 0.9505 * B) / 1.08883
        func f(_ t: Double) -> Double { t > 0.008856 ? cbrt(t) : 7.787 * t + 16.0 / 116 }
        return (116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z)))
    }

    static func de2000(_ h1: String, _ h2: String) -> Double {
        let (L1, a1, b1) = lab(h1), (L2, a2, b2) = lab(h2)
        let rad = Double.pi / 180
        let C1 = hypot(a1, b1), C2 = hypot(a2, b2), Cb = (C1 + C2) / 2
        let G7 = pow(Cb, 7) / (pow(Cb, 7) + pow(25, 7)), Gf = 0.5 * (1 - sqrt(G7))
        let ap1 = (1 + Gf) * a1, ap2 = (1 + Gf) * a2
        let Cp1 = hypot(ap1, b1), Cp2 = hypot(ap2, b2)
        func hp(_ x: Double, _ y: Double) -> Double { if x == 0 && y == 0 { return 0 }; let h = atan2(y, x) / rad; return h < 0 ? h + 360 : h }
        let h1 = hp(ap1, b1), h2 = hp(ap2, b2)
        let dL = L2 - L1, dC = Cp2 - Cp1
        var dh = h2 - h1
        if Cp1 * Cp2 == 0 { dh = 0 } else if dh > 180 { dh -= 360 } else if dh < -180 { dh += 360 }
        let dH = 2 * sqrt(Cp1 * Cp2) * sin(dh / 2 * rad)
        let Lb = (L1 + L2) / 2, Cpb = (Cp1 + Cp2) / 2
        var hb = h1 + h2
        if Cp1 * Cp2 != 0 {
            if abs(h1 - h2) > 180 { hb = (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2 } else { hb = (h1 + h2) / 2 }
        }
        let T1 = 1 - 0.17 * cos((hb - 30) * rad) + 0.24 * cos(2 * hb * rad) + 0.32 * cos((3 * hb + 6) * rad) - 0.20 * cos((4 * hb - 63) * rad)
        let dTh = 30 * exp(-pow((hb - 275) / 25, 2))
        let RC = 2 * sqrt(pow(Cpb, 7) / (pow(Cpb, 7) + pow(25, 7)))
        let SL = 1 + 0.015 * pow(Lb - 50, 2) / sqrt(20 + pow(Lb - 50, 2)), SC = 1 + 0.045 * Cpb, SH = 1 + 0.015 * Cpb * T1
        let RT = -sin(2 * dTh * rad) * RC
        return sqrt(pow(dL / SL, 2) + pow(dC / SC, 2) + pow(dH / SH, 2) + RT * (dC / SC) * (dH / SH))
    }

    // MARK: 只排结构,不出判断

    /// 九件详情小卡里所有可能出现的字,一个断语字样都不许有。
    func testNoVerdictWords() {
        var texts: [KitDetailData] = []
        for w in G.wuxing {
            texts += [KitText.wuxing(w)].compactMap { $0 }
            for d in G.gan { texts += [KitText.wuxing(w, dayGan: d)].compactMap { $0 } }
        }
        for d in G.gan { for g in G.gan { texts += [KitText.shishen(day: d, gan: g)].compactMap { $0 } } }
        for z in G.zhi { texts += [KitText.zhi(z)].compactMap { $0 } }
        for g in G.gan {
            for r in T.changshengRules { for z in G.zhi { texts += [KitText.changsheng(gan: g, zhi: z, rule: r)].compactMap { $0 } } }
            texts += [KitText.ganhe(g)].compactMap { $0 }
            for i in 0..<12 { texts += [KitText.qizhu(gan: g, hour: false, index: i), KitText.qizhu(gan: g, hour: true, index: i)].compactMap { $0 } }
        }
        for r in T.lingRules { for z in G.zhi { for w in G.wuxing { texts += [KitText.wangxiang(month: z, wuxing: w, rule: r)].compactMap { $0 } } } }
        for i in 0..<60 { texts += [KitText.jiazi(i)].compactMap { $0 } }
        for t in 0..<24 { texts += [KitText.jieqiTerm(t, time: "2026-02-04 04:02")].compactMap { $0 } }
        for z in G.zhi {
            for j in 0..<3 { texts += [KitText.canggan(zhi: z, index: j, dayGan: "甲")].compactMap { $0 } }
            for s in T.SilingSource.allCases { for j in 0..<4 { texts += [KitText.siling(zhi: z, index: j, source: s, dayGan: "甲")].compactMap { $0 } } }
        }
        XCTAssertGreaterThanOrEqual(texts.count, 950, "九件各种初值都扫到")
        let all = texts.flatMap { [$0.title] + $0.lines } + [KitText.foot, MingliTables.footnote]
        for s in all {
            for w in KitText.verdictWords { XCTAssertFalse(s.contains(w), "「\(w)」出现在:\(s)") }
            XCTAssertFalse(s.contains(",") || s.contains(";"), "中文句里混进半角标点:\(s)")
        }
    }

    // MARK: 白话节气件的时刻表

    func testBaihuaJieqiTimetable() {
        func row(_ n: String, _ k: String, _ at: String, _ y: String, _ m: String) -> JSONValue {
            .object(["name": .string(n), "kind": .string(k), "at": .string(at), "y": .string(y), "m": .string(m)])
        }
        let rows: [JSONValue] = [
            row("元旦", "yuandan", "2026-01-01 00:00:00", "乙巳", "戊子"),
            row("小寒", "jie", "2026-01-05 10:23:00", "乙巳", "己丑"),
            row("立春", "lichun", "2026-02-04 04:02:00", "丙午", "庚寅"),
            row("春节", "chunjie", "2026-02-17 00:00:00", "丙午", "庚寅"),
            row("惊蛰", "jie", "2026-03-05 21:59:00", "丙午", "辛卯"),
            row("小寒", "jie", "2027-01-05 16:00:00", "丙午", "辛丑"),
            row("立春", "lichun", "2027-02-04 09:46:00", "丁未", "壬寅"),
        ]
        let v: JSONValue = .object(["kind": .string("jieqi"), "p": .object(["year": .number(2026), "rows": .array(rows)])])
        guard let w = BHWidget(v), let t = BHWidgetBlock.timetable(w) else { return XCTFail("解不出时刻表") }
        XCTAssertEqual(t.year, 2026)
        XCTAssertEqual(t.yearPillar, "丙午", "立春后的年柱")
        XCTAssertEqual(t.jieTimes[-2], "2026-01-05 10:23", "这一年立春前的小寒")
        XCTAssertEqual(t.jieTimes[0], "2026-02-04 04:02")
        XCTAssertEqual(t.jieTimes[2], "2026-03-05 21:59")
        XCTAssertEqual(t.jieTimes[22], "2027-01-05 16:00")
        XCTAssertEqual(t.jieTimes[24], "2027-02-04 09:46", "次年立春")
        XCTAssertEqual(t.civil.count, 2)
    }
}
