import XCTest
import UIKit
import SwiftUI
@testable import Desk

/// 原文旁的图(规格 docs/desk-reading-spec.md §6.14):真源条条解得开、画得出;排进正文不动原文坐标;旁白念得全。
@MainActor
final class TuTests: XCTestCase {
    private struct Source: Decodable { var book: String; var tu: [JSONValue] }

    private func sources() throws -> [Source] {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().appendingPathComponent("scripts/authored/desk-tu")
        let fs = try FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil).filter { $0.pathExtension == "json" }
        return try fs.map { try JSONDecoder().decode(Source.self, from: Data(contentsOf: $0)) }.sorted { $0.book < $1.book }
    }
    private func pack(_ json: String) throws -> StudyPack { try JSONDecoder().decode(StudyPack.self, from: Data(json.utf8)) }

    // MARK: 真源

    /// 真源里每一条都解得开(画法认得),旁白有话可念;小画、关系、支、十二位都是 App 认得的。
    func testEveryEntryDecodes() throws {
        let all = try sources()
        XCTAssertGreaterThanOrEqual(all.count, 9, "九本书都有图")
        for s in all {
            for (i, v) in s.tu.enumerated() {
                let tag = "\(s.book) #\(i) \(v["title"]?.string ?? "")"
                let t = try XCTUnwrap(Tu(v, index: i), tag)
                XCTAssertFalse(t.title.isEmpty, tag)
                XCTAssertGreaterThan(t.spoken.count, t.title.count, "旁白只剩一个题:\(tag)")
                for it in (v["items"]?.array ?? []) + (v["lines"]?.array ?? []) + (v["nodes"]?.array ?? []) {
                    if let ic = it["icon"]?.string { XCTAssertNotNil(TuIconName(rawValue: ic), "小画「\(ic)」App 里没有:\(tag)") }
                }
                for l in v["links"]?.array ?? [] {
                    if let r = l["r"]?.string { XCTAssertNotNil(TuRelKind(rawValue: r), "关系「\(r)」App 里没有:\(tag)") }
                }
                if t.kind == .yao { XCTAssertNotNil(LiuyaoRules.binary(v["ben"]?.string ?? ""), "卦名画不出:\(tag)") }
            }
        }
    }

    /// 每一张在窄屏(320 点)大字下都量得出尺寸:不宽过给的宽,也不是只剩一个题的空卡。
    func testEveryEntryRendersNarrow() throws {
        for s in try sources() {
            for (i, v) in s.tu.enumerated() where v["ref"] == nil {
                let t = try XCTUnwrap(Tu(v, index: i))
                let ctx = TuCtx(width: 320, u: TuCtx.scale(fontSize: 30, width: 320), accent: .indigo, accent2: .orange)
                var size = CGSize.zero
                ImageRenderer(content: TuView(tu: t, ctx: ctx)).render { s, _ in size = s }
                let tag = "\(s.book) \(t.ch)-\(t.seg) \(t.title)"
                XCTAssertLessThanOrEqual(size.width, 321, tag)
                XCTAssertGreaterThan(size.height, 74, "只有题,没有画:\(tag)")
            }
        }
    }

    /// 十二支圆盘:一张图上几处线上的字互不相叠(两个三角套着的、线从三角里穿过的都有)。
    func testZhiLabelsDoNotCollide() throws {
        var n = 0
        for s in try sources() {
            for v in s.tu where v["kind"]?.string == "zhi" {
                let links = v["links"]?.array ?? []
                let used = Set(links.flatMap { $0["a"]?.strings ?? [] }).union(v["lit"]?.strings ?? [])
                let ps = TuZhi.spots(links, used: used, notes: v["notes"], r: 101, u: 1, center: 125)
                let boxes = links.indices.compactMap { i -> CGRect? in
                    guard let p = ps[i], let t = links[i]["t"]?.string else { return nil }
                    let w = CGFloat(t.count) * 12.2 + 6
                    return CGRect(x: p.x - w / 2, y: p.y - 8, width: w, height: 16)
                }
                for i in boxes.indices { for j in boxes.indices where j > i { n += 1; XCTAssertFalse(boxes[i].insetBy(dx: 1, dy: 1).intersects(boxes[j]), "\(s.book) \(v["ch"]?.int ?? 0)-\(v["seg"]?.int ?? 0) \(v["title"]?.string ?? "")") } }
            }
        }
        XCTAssertGreaterThan(n, 10)
    }

    // MARK: 手绘插图

    /// 插图没下到本机时画占位,尺寸与有图时一样(3 比 2),排好的页不因图到了而挪动;清单里的键认得。
    func testArtKeepsItsPlace() throws {
        let t = try XCTUnwrap(Tu(.object(["ch": .number(7), "seg": .number(6), "k": .string("甲木参天"), "title": .string("一棵大树"), "say": .string("说明"), "kind": .string("art"), "art": .string("ditiansui-7-6")]), index: 0))
        XCTAssertEqual(t.kind, .art)
        XCTAssertTrue(t.spoken.contains("一棵大树"))
        XCTAssertFalse(t.spoken.contains("ditiansui"), "旁白不念键名")
        var size = CGSize.zero
        ImageRenderer(content: TuArt(d: t.d, ctx: TuCtx(width: 300, accent: .indigo, accent2: .orange))).render { s, _ in size = s }
        XCTAssertEqual(size, CGSize(width: 300, height: 200))
        let art = try JSONDecoder().decode(ArtInfo.self, from: Data(#"{"cover":true,"banner":false,"heads":[1],"v":"x","tu":["a-1"]}"#.utf8))
        XCTAssertEqual(art.tu, ["a-1"])
        XCTAssertNil(try JSONDecoder().decode(ArtInfo.self, from: Data(#"{"cover":true,"banner":false,"heads":[1],"v":"x"}"#.utf8)).tu, "老清单没有这一项")
        XCTAssertEqual(ArtKind.tu("a-1").fileName, "tu-a-1.jpg")
    }

    // MARK: 解码的宽松

    /// 不认识的画法整条略过,别的照出;老包没有 tu 键是空表。
    func testUnknownKindSkipped() throws {
        let p = try pack(#"{"book":"t","tu":[{"ch":1,"seg":0,"kind":"hologram","title":"x"},{"ch":1,"seg":2,"kind":"xiang","title":"树","k":"木","items":[{"icon":"tree","t":"木"},{"icon":"sun","t":"火"}]}]}"#)
        XCTAssertEqual(p.tu.map(\.title), ["树"])
        XCTAssertTrue(try pack(#"{"book":"t"}"#).tu.isEmpty)
    }

    /// 点开大图的入口:写进属性、读回来是同一张。
    func testEntryRoundTrip() {
        guard case .tu(let ch, let id)? = StudyEntry(StudyEntry.tu(ch: 7, "7-6-3").raw) else { return XCTFail("读不回来") }
        XCTAssertEqual(ch, 7); XCTAssertEqual(id, "7-6-3")
    }

    // MARK: 一章里的图

    /// 真源里的图按段落位;长段的图带出那一句;落点出了这一章的段数就不画。
    func testChapterPrefersAuthoredAndCitesLongSegments() throws {
        let p = try pack(#"{"book":"t","tu":[{"ch":1,"seg":0,"k":"子午冲","kind":"zhi","title":"冲","links":[{"a":["子","午"],"r":"冲"}]},{"ch":1,"seg":1,"k":"短","kind":"zhi","title":"冲","links":[{"a":["子","午"],"r":"冲"}]}]}"#)
        let long = String(repeating: "子午冲", count: 120)
        let m = TuAuto.chapter(p, ch: 1, text: { [long, "短"][$0] }, segCount: 2)
        XCTAssertEqual(m[0]?.first?.cite, true); XCTAssertEqual(m[1]?.first?.cite, false)
        let q = try pack(#"{"book":"t","tu":[{"ch":1,"seg":0,"k":"子午冲","at":3,"kind":"zhi","title":"冲","links":[{"a":["子","午"],"r":"冲"}]}]}"#)
        XCTAssertEqual(TuAuto.chapter(q, ch: 1, text: { _ in long }, segCount: 1)[0]?.first?.cite, false, "图就跟在那句后面,不必再印一遍")
        XCTAssertNil(TuAuto.chapter(p, ch: 2, text: { _ in nil }, segCount: 2)[0])
        XCTAssertNil(TuAuto.chapter(p, ch: 1, text: { _ in long }, segCount: 1)[1], "落点出了这一章的段数,不画")
    }

    /// 命例只画真源里手工画了的:书里排了四柱、真源没画的,不机算——机算只会抓评语里先说到的字,常漏掉主线。
    func testCaseWithoutAuthoredFigureDrawsNothing() throws {
        let p = try pack(#"{"book":"t","pillars":[{"ch":1,"seg":0,"kind":"case","pillars":["己亥","丙寅","甲寅","辛未"],"raw":"己亥 丙寅 甲寅 辛未","note":1}]}"#)
        let text = ["己亥 丙寅 甲寅 辛未", "甲与己合，寅与亥合。"]
        XCTAssertTrue(TuAuto.chapter(p, ch: 1, text: { text.indices.contains($0) ? text[$0] : nil }, segCount: 2).isEmpty)
    }

    // MARK: 旁白

    /// 按支标字的图(十二宫格、支环)也要把格子里的字念出来,照十二支的次序;坡与「俗说 / 书里」两样同理。
    func testSpokenReadsCellsAndPoints() throws {
        func spoken(_ j: String) throws -> String { try XCTUnwrap(Tu(try JSONDecoder().decode(JSONValue.self, from: Data(j.utf8)), index: 0)).spoken }
        let gong = try spoken(#"{"ch":1,"seg":0,"kind":"gong","title":"太阳","cells":{"酉":"西没","午":"日丽\n中天"}}"#)
        XCTAssertTrue(gong.contains("午 日丽中天")); XCTAssertLessThan(try XCTUnwrap(gong.range(of: "午 ")).lowerBound, try XCTUnwrap(gong.range(of: "酉 ")).lowerBound)
        XCTAssertTrue(try spoken(#"{"ch":1,"seg":0,"kind":"hill","title":"木","pts":[{"t":"春","n":"旺","h":1}]}"#).contains("旺"))
        let vs = try spoken(#"{"ch":1,"seg":0,"kind":"vs","title":"俗说","l":{"head":"俗说","items":[{"icon":"tree","t":"大树"}]},"r":{"head":"书里","lines":[{"o":"不必论"}]}}"#)
        XCTAssertTrue(vs.contains("大树")); XCTAssertTrue(vs.contains("不必论"))
    }

    // MARK: 排进正文

    /// 开图、关图:原文的字、段坐标一字不差;图各占一枚附件,归在它那一段名下,点得开、念得出。
    func testLayoutKeepsOriginalOffsets() throws {
        let ch = ColumnLayoutTests.chapter(seed: 5, segs: 12)
        let json = #"{"book":"tutest","tu":[{"ch":\#(ch.no),"seg":2,"k":"","kind":"zhi","title":"子午相冲","links":[{"a":["子","午"],"r":"冲"}]},{"ch":\#(ch.no),"seg":7,"k":"","kind":"xiang","title":"两样东西","items":[{"icon":"tree","t":"树"},{"icon":"sun","t":"太阳"}]}]}"#
        let f = FileManager.default.temporaryDirectory.appendingPathComponent("tutest.study.json")
        try Data(json.utf8).write(to: f)
        let old = ProcessInfo.processInfo.environment["DESK_STUDY"]
        setenv("DESK_STUDY", f.path, 1)
        defer { if let old { setenv("DESK_STUDY", old, 1) } else { unsetenv("DESK_STUDY") } }
        XCTAssertEqual(StudyStore.pack("tutest")?.tu.count, 2)

        var st = ReaderStyle(); st.bookID = "tutest"; st.fontSize = 22
        let size = CGSize(width: 360, height: 700)
        let off = ChapterLayout(chapter: ch, unit: "章", pageSize: size, style: st)
        st.tu = true
        let on = ChapterLayout(chapter: ch, unit: "章", pageSize: size, style: st)
        for s in ch.segs.indices {
            let a = off.originalRange(seg: s), b = on.originalRange(seg: s)
            XCTAssertEqual(a?.length, b?.length)
            if let a, let b { XCTAssertEqual(off.storage.attributedSubstring(from: a).string, on.storage.attributedSubstring(from: b).string, "第 \(s) 段") }
        }
        var at: [Int] = []
        on.storage.enumerateAttribute(.attachment, in: NSRange(location: 0, length: on.storage.length)) { v, r, _ in
            guard let t = v as? TuAttachment else { return }
            at.append(on.seg(atCharacter: r.location) ?? -1)
            XCTAssertNotNil(on.storage.attribute(.deskCard, at: r.location, effectiveRange: nil), "点不开")
            XCTAssertFalse((on.storage.attribute(.deskTu, at: r.location, effectiveRange: nil) as? String ?? "").isEmpty, "旁白念不出")
            XCTAssertNil(on.storage.attribute(.deskLayer, at: r.location, effectiveRange: nil), "图不占正文层")
            XCTAssertLessThanOrEqual(t.bounds.height, size.height, "比一页还高")
        }
        XCTAssertEqual(at, [2, 7])
    }

    /// 长段里图插在讲到的那一句后面:前后两截都是原文,划线坐标来回换算一字不差。
    func testMidSegmentFigureKeepsHighlightOffsets() throws {
        let ch = ColumnLayoutTests.chapter(seed: 5, segs: 12)
        let seg = try XCTUnwrap(ch.segs.indices.max { ch.segs[$0].o.count < ch.segs[$1].o.count })
        let o = ch.segs[seg].o as NSString
        let cut = o.length / 2
        let json = #"{"book":"tumid","tu":[{"ch":\#(ch.no),"seg":\#(seg),"at":\#(cut),"k":"","kind":"zhi","title":"子午相冲","links":[{"a":["子","午"],"r":"冲"}]}]}"#
        let f = FileManager.default.temporaryDirectory.appendingPathComponent("tumid.study.json")
        try Data(json.utf8).write(to: f)
        let old = ProcessInfo.processInfo.environment["DESK_STUDY"]
        setenv("DESK_STUDY", f.path, 1)
        defer { if let old { setenv("DESK_STUDY", old, 1) } else { unsetenv("DESK_STUDY") } }
        var st = ReaderStyle(); st.bookID = "tumid"; st.fontSize = 22; st.tu = true
        let l = ChapterLayout(chapter: ch, unit: "章", pageSize: CGSize(width: 360, height: 700), style: st)
        let whole = try XCTUnwrap(l.range(seg: seg, layer: "o", start: 0, end: ch.segs[seg].o.count))
        var fig: Int?
        l.storage.enumerateAttribute(.attachment, in: whole) { v, r, _ in if v is TuAttachment { fig = r.location } }
        let at = try XCTUnwrap(fig, "图没有插在段中")
        let n = ch.segs[seg].o.count
        // 逐字来回:第 i 个字在图之前还是之后都换算得回去
        for i in 0..<n {
            let r = try XCTUnwrap(l.range(seg: seg, layer: "o", start: i, end: i + 1))
            let p = l.pieces(in: r)
            if let x = p.first { XCTAssertEqual(x.start, i); XCTAssertEqual(x.end, i + 1) }
        }
        let head = try XCTUnwrap(l.range(seg: seg, layer: "o", start: 0, end: cut)), tail = try XCTUnwrap(l.range(seg: seg, layer: "o", start: cut, end: n))
        XCTAssertLessThan(NSMaxRange(head), at); XCTAssertGreaterThan(tail.location, at)
        // 跨着图划的一条,仍是一条、字一字不差
        let across = l.pieces(in: whole)
        XCTAssertEqual(across.count, 1); XCTAssertEqual(across.first?.text, ch.segs[seg].o)
        if ch.segs.indices.contains(seg + 1) { XCTAssertNotNil(l.originalRange(seg: seg + 1)) }
    }

    // MARK: 沉浸阅读

    /// 一段切成几屏时,图跟着它说的那几个字走;字不在原文里的放在最后一屏。
    func testZenHolds() {
        let ch = ColumnLayoutTests.chapter(seed: 9, segs: 3)
        let o = ch.segs[0].o as NSString
        let half = o.length / 2
        let tail = o.substring(with: NSRange(location: half, length: o.length - half))
        func unit(_ part: Int) -> ZenUnit {
            let r = part == 0 ? NSRange(location: 0, length: half) : NSRange(location: half, length: o.length - half)
            return ZenUnit(ch: ch.no, pieces: [ZenPiece(seg: 0, range: r)], part: part, parts: 2)
        }
        let first = o.range(of: tail).location
        XCTAssertEqual(ZenDeck.holds(tail, unit: unit(0), seg: 0, in: ch), first < half)
        XCTAssertEqual(ZenDeck.holds(tail, unit: unit(1), seg: 0, in: ch), first >= half)
        XCTAssertFalse(ZenDeck.holds("原文里没有的字句", unit: unit(0), seg: 0, in: ch))
        XCTAssertTrue(ZenDeck.holds("原文里没有的字句", unit: unit(1), seg: 0, in: ch))
    }

    // MARK: 中间几行字、上色、线上的点

    func testTextLinesAcceptsStringOrArray() throws {
        func v(_ s: String) throws -> JSONValue { try JSONDecoder().decode(JSONValue.self, from: Data(s.utf8)) }
        XCTAssertEqual(TuText.lines(try v("\"甲\\n乙\"")), "甲\n乙")
        XCTAssertEqual(TuText.lines(try v("[\"男从寅起\",\"女从申起\"]")), "男从寅起\n女从申起")
        XCTAssertNil(TuText.lines(try v("[]"))); XCTAssertNil(TuText.lines(try v("\"\""))); XCTAssertNil(TuText.lines(nil))
    }

    /// 真源里凡中间写了字的十二宫图、支环图,那几个字都取得出来。
    func testEveryCenterReads() throws {
        var n = 0
        for s in try sources() { for v in s.tu where v["center"] != nil {
            n += 1; XCTAssertNotNil(TuText.lines(v["center"]), "\(s.book) \(v["title"]?.string ?? "")")
        } }
        XCTAssertGreaterThan(n, 0)
    }

    /// 「子孙」的子不是子水。
    func testColorSkipsKinNames() {
        XCTAssertEqual(TuColor.of("子孙"), Ink.text)
        XCTAssertNotEqual(TuColor.of("子水"), Ink.text)
    }

    func testArrowPoint() {
        let a = CGPoint(x: 0, y: 0), b = CGPoint(x: 100, y: 0)
        let m = TuArrow.point(a, b, bend: 20, at: 0.5), n = TuArrow.mid(a, b, bend: 20)
        XCTAssertEqual(m.x, n.x, accuracy: 0.01); XCTAssertEqual(m.y, n.y, accuracy: 0.01)
        XCTAssertEqual(TuArrow.point(a, b, bend: 20, at: 0), a)
        XCTAssertLessThan(TuArrow.point(a, b, bend: 20, at: 0.26).x, m.x - 10)
    }

    /// 四柱图的号码:两条弧起点相同、一条打叉时,号码从前叠在一起;现在要隔开。
    func testBadgesKeepApart() {
        let p = CGPoint(x: 0, y: 0), short = TuPan.Course(p: p, q: CGPoint(x: 66, y: 0), bend: 16, no: false, aside: 0)
        let long = TuPan.Course(p: p, q: CGPoint(x: 148, y: 0), bend: 26, no: true, aside: 0)
        for order in [[short, long], [long, short], [short, short, long]] {
            let s = TuPan.badgeSpots(order, u: 1)
            for i in s.indices { for j in s.indices where j > i { XCTAssertGreaterThanOrEqual(hypot(s[i].x - s[j].x, s[i].y - s[j].y), 13) } }
        }
    }
}
