import XCTest
@testable import Desk

/// 沉浸阅读(Zen)的切分:一屏一个读单元。拿随 App 带的六部书(道德经、论语、孙子、鬼谷子、庄子、周易)整本跑,
/// 核对「每段原文一个字不丢、不重、按序」「长段切开不超长」「译文配得上」「定位回得来」;再点几处 owner 定的规则。
@MainActor
final class ZenDeckTests: XCTestCase {
    private static var packs: [String: BookPack] = [:]
    private func pack(_ id: String) throws -> BookPack {
        if let p = Self.packs[id] { return p }
        let dir = try XCTUnwrap(Bundle.main.url(forResource: "BundledPacks", withExtension: nil), "App 里没有内置内容包")
        struct M: Decodable { struct B: Decodable { var id: String; var file: String }; var books: [B] }
        let m = try JSONDecoder().decode(M.self, from: Data(contentsOf: dir.appendingPathComponent("manifest.json")))
        let f = try XCTUnwrap(m.books.first { $0.id == id }?.file)
        let p = try JSONDecoder().decode(BookPack.self, from: Data(contentsOf: dir.appendingPathComponent(f)))
        Self.packs[id] = p
        return p
    }
    private let bundled = ["daodejing", "lunyu", "sunzi", "guiguzi", "zhuangzi", "yijing"]

    // MARK: 整本不变式

    func testEverySegCoveredOnceInOrder() throws {
        var units = 0, split = 0, whole = 0
        for id in bundled {
            for c in try pack(id).chapters {
                let us = ZenDeck.units(chapter: c)
                units += us.count
                var covered: [Int: [NSRange]] = [:]
                var lastSeg = -1, lastLoc = -1
                for u in us {
                    XCTAssertFalse(u.pieces.isEmpty, "\(id) 第\(c.no)章:空屏")
                    XCTAssertEqual(u.trans.count, u.pieces.count, "\(id) \(u.id):译文与截数不一")
                    if u.parts > 1 { split += 1 }
                    if u.transWhole { whole += 1; XCTAssertGreaterThan(u.parts, 1, "\(id) \(u.id):没切的段不该标整段译文") }
                    for p in u.pieces {
                        XCTAssert(p.seg > lastSeg || (p.seg == lastSeg && p.range.location > lastLoc), "\(id) \(u.id):次序倒了")
                        lastSeg = p.seg; lastLoc = p.range.location
                        covered[p.seg, default: []].append(p.range)
                    }
                }
                for (i, s) in c.segs.enumerated() where s.kind != "title" {
                    let len = (s.o as NSString).length
                    guard ZenDeck.han(s.o) > 0 else { XCTAssertNil(covered[i], "\(id) 第\(c.no)章第\(i)段:无字的段不该成屏"); continue }
                    let rs = try XCTUnwrap(covered[i], "\(id) 第\(c.no)章第\(i)段没进任何一屏")
                    // 首尾相接、覆盖整段
                    XCTAssertEqual(rs.first?.location, 0, "\(id) 第\(c.no)章第\(i)段:开头丢了")
                    for (a, b) in zip(rs, rs.dropFirst()) { XCTAssertEqual(NSMaxRange(a), b.location, "\(id) 第\(c.no)章第\(i)段:中间丢字或重字") }
                    XCTAssertEqual(rs.last.map(NSMaxRange), len, "\(id) 第\(c.no)章第\(i)段:结尾丢了")
                }
                XCTAssertNil(covered.keys.first { c.segs[$0].kind == "title" }, "\(id) 第\(c.no)章:诗题段不单占一屏")
            }
        }
        print("ZenDeck 六部:\(units) 屏,其中切开的 \(split) 屏、配整段译文的 \(whole) 屏")
        XCTAssertGreaterThan(split, 0)
    }

    func testSplitChunksStayShort() throws {
        for id in bundled {
            for c in try pack(id).chapters {
                for u in ZenDeck.units(chapter: c) where u.parts > 1 {
                    let o = c.segs[u.firstSeg].o as NSString
                    let text = o.substring(with: u.pieces[0].range)
                    let n = ZenDeck.han(text)
                    // 一屏不超 maxChunk,除非这一屏本身只是一句(单句太长不再切)
                    if n > ZenDeck.maxChunk { XCTAssertEqual(ZenDeck.sentences(text).count, 1, "\(id) \(u.id):\(n) 字还不止一句") }
                    // 切开的屏(最后一屏除外)要收在句末
                    if u.part < u.parts - 1 {
                        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
                        var tail = Substring(t)
                        while let ch = tail.last, ZenDeck.closers.contains(ch) { tail = tail.dropLast() }
                        XCTAssert(tail.last.map { ZenDeck.sentenceEnds.contains($0) } ?? false, "\(id) \(u.id):切在句中「…\(t.suffix(6))」")
                    }
                }
            }
        }
    }

    func testGroupedUnitsStayShort() throws {
        for id in bundled where id != "yijing" {
            for c in try pack(id).chapters {
                for u in ZenDeck.units(chapter: c) where u.pieces.count > 1 {
                    let n = u.segs.reduce(0) { $0 + ZenDeck.han(c.segs[$1].o) }
                    XCTAssertLessThanOrEqual(n, ZenDeck.joinCap, "\(id) \(u.id):并段并得太长")
                    // 并起来的前几段都是没收句的碎段
                    for s in u.segs.dropLast() { XCTAssertFalse(ZenDeck.endsSentence(c.segs[s].o), "\(id) \(u.id):收了句的段还往后并") }
                }
            }
        }
    }

    /// 逐句配的译文:各屏的译文接起来就是整段译文(只差空白)。
    func testAlignedTranslationsRebuildWhole() throws {
        var checked = 0
        for id in bundled {
            for c in try pack(id).chapters {
                let us = ZenDeck.units(chapter: c).filter { $0.parts > 1 && !$0.transWhole }
                for seg in Set(us.map(\.firstSeg)) {
                    guard let t = c.segs[seg].t, !t.isEmpty else { continue }
                    let joined = us.filter { $0.firstSeg == seg }.sorted { $0.part < $1.part }.compactMap { $0.trans.first ?? nil }.joined()
                    let squash: (String) -> String = { $0.filter { !$0.isWhitespace } }
                    XCTAssertEqual(squash(joined), squash(t), "\(id) 第\(c.no)章第\(seg)段:逐句配的译文接不回整段")
                    checked += 1
                }
            }
        }
        XCTAssertGreaterThan(checked, 0)
    }

    /// 从阅读页的位置(段 + 段内偏移)进沉浸页,落在含这个位置的那一屏。
    func testIndexRoundTrip() throws {
        for id in bundled {
            for c in try pack(id).chapters {
                let us = ZenDeck.units(chapter: c)
                for (i, u) in us.enumerated() {
                    for p in u.pieces {
                        XCTAssertEqual(ZenDeck.index(of: p.seg, offset: p.range.location, in: us), i, "\(id) \(u.id)")
                        XCTAssertEqual(ZenDeck.index(of: p.seg, offset: NSMaxRange(p.range) - 1, in: us), i, "\(id) \(u.id) 末字")
                    }
                }
            }
        }
    }

    // MARK: 点名的规则

    /// 周易:同一爻的爻辞与小象同屏;卦辞、彖、大象各自一屏。
    func testYijingLineWithXiaoxiang() throws {
        let c = try XCTUnwrap(try pack("yijing").chapters.first { $0.gua != nil })
        let us = ZenDeck.units(chapter: c)
        for (i, s) in c.segs.enumerated() where s.line != nil && s.label != "象" {
            let u = try XCTUnwrap(us.first { $0.segs.contains(i) })
            XCTAssertEqual(Set(u.segs.map { c.segs[$0].line }), [s.line], "\(c.title) \(s.label ?? ""):一屏只放这一爻")
            if let x = c.segs.indices.first(where: { $0 > i && c.segs[$0].line == s.line && c.segs[$0].label == "象" }) {
                XCTAssertTrue(u.segs.contains(x), "\(c.title) \(s.label ?? ""):小象该同屏")
            }
        }
        for (i, s) in c.segs.enumerated() where s.line == nil && ZenDeck.han(s.o) <= ZenDeck.splitOver {
            let u = try XCTUnwrap(us.first { $0.segs.contains(i) })
            XCTAssertEqual(u.segs, [i], "\(c.title) \(s.label ?? "") 不与别段并")
        }
    }

    /// 道德经(王弼本):逗号收尾的碎段往后并到句末;并好的屏在显示时接着排,不在逗号处另起一行。
    func testDaodejingFragmentsJoinInline() throws {
        let p = try pack("daodejing")
        var joined = 0
        for c in p.chapters {
            for u in ZenDeck.units(chapter: c) where u.pieces.count > 1 {
                joined += 1
                let z = ZenText(unit: u, chapter: c, verse: false)
                XCTAssertFalse(z.string.contains("\n"), "第\(c.no)章 \(u.id):碎段并屏后不该断行「\(z.string)」")
            }
        }
        XCTAssertGreaterThan(joined, 20, "王弼本碎段多,并屏应不少")
    }

    /// 诗经叠章:读法包给了每章几段(per),按章成屏;诗题段当眉题不成屏。
    func testVerseStanzas() {
        func seg(_ o: String, title: Bool = false) -> Seg { Seg(o: o, t: nil, n: nil, label: nil, line: nil, kind: title ? "title" : nil) }
        let c = Chapter(no: 1, title: "周南", src: Src(corpus: "ru", slug: "shijing", ch: 1), kind: nil, gua: nil,
                        segs: [seg("《关雎》", title: true), seg("关关雎鸠，在河之洲。"), seg("窈窕淑女，君子好逑。"),
                               seg("参差荇菜，左右流之。"), seg("窈窕淑女，寤寐求之。"),
                               seg("《葛覃》", title: true), seg("葛之覃兮，施于中谷，"), seg("维叶萋萋。")],
                        yanyi: nil, meta: nil, verse: true)
        let us = ZenDeck.units(chapter: c, verse: true, stanzaPer: [0: 2])
        XCTAssertEqual(us.map(\.segs), [[1, 2], [3, 4], [6, 7]], "关雎按 per 2 成章;葛覃没给 per,按字数并")
        XCTAssertEqual(us.map(\.title), [0, 0, 5])
        // 韵文每截一行
        let z = ZenText(unit: us[0], chapter: c, verse: true)
        XCTAssertTrue(z.string.contains("\n"))
    }

    /// 句数对不上的长段:有 ta(译文按原文各句切好的切点)就逐屏配译文,切点坏了退回整段。
    func testCutTransFromTa() {
        // 四句原文,每句 25 字上下 → 切成两屏;译文只有两句,句数对不上
        let o = "甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥天地人。日月星辰山川草木鸟兽虫鱼金木水火土风云雷电。春夏秋冬东南西北上下左右前后远近高低大小多少。仁义礼智信忠孝悌忍让温良恭俭让宽信敏惠勇智。"
        let t = "第一句的译文，第二句的译文。第三句的译文，第四句的译文。"
        let t1 = (t as NSString).range(of: "第二").location, t3 = (t as NSString).range(of: "第四").location
        let t2 = (t as NSString).range(of: "第三").location
        func chap(_ ta: [Int]?) -> Chapter {
            Chapter(no: 1, title: "", src: Src(corpus: "x", slug: "x", ch: 1), kind: nil, gua: nil,
                    segs: [Seg(o: o, t: t, n: nil, label: nil, line: nil, kind: nil, ta: ta)], yanyi: nil, meta: nil, verse: nil)
        }
        let good = ZenDeck.units(chapter: chap([t1, t2, t3]))
        XCTAssertGreaterThan(good.count, 1)
        XCTAssertFalse(good.contains { $0.transWhole })
        XCTAssertEqual(good.compactMap { $0.trans.first ?? nil }.joined(), t, "各屏译文拼回整段")
        let bad = ZenDeck.units(chapter: chap([t2, t1, t3]))      // 切点不递增
        XCTAssertTrue(bad.allSatisfy { $0.transWhole })
        let none = ZenDeck.units(chapter: chap(nil))
        XCTAssertTrue(none.allSatisfy { $0.transWhole })
    }

    /// 段名不同(段落标签、读法包的层、节的起头)的两段不并。
    func testBoundariesNotCrossed() {
        func seg(_ o: String, label: String? = nil) -> Seg { Seg(o: o, t: nil, n: nil, label: label, line: nil, kind: nil) }
        let c = Chapter(no: 1, title: "", src: Src(corpus: "dao", slug: "daodejing", ch: 1), kind: nil, gua: nil,
                        segs: [seg("道可道，"), seg("非常道；"), seg("名可名，", label: "注"), seg("非常名。", label: "注"),
                               seg("无名，"), seg("天地之始。")],
                        yanyi: nil, meta: nil, verse: nil)
        XCTAssertEqual(ZenDeck.units(chapter: c).map(\.segs), [[0, 1], [2, 3], [4, 5]], "段名变了就断开")
        XCTAssertEqual(ZenDeck.units(chapter: c, sectionStarts: [5]).map(\.segs), [[0, 1], [2, 3], [4], [5]], "节的起头不并过去")
        XCTAssertEqual(ZenDeck.units(chapter: c, layer: { $0 == 1 ? "任氏曰" : nil }).map(\.segs), [[0], [1], [2, 3], [4, 5]], "层变了就断开")
        XCTAssertEqual(ZenDeck.units(chapter: c, visible: [0, 1, 4, 5]).map(\.segs), [[0, 1], [4, 5]], "筛读略去的段不出现")
    }

    /// 句切:收引号归上一句;只有标点的零头并回上一句;切出的句首尾相接。
    func testSentences() {
        let s = "子曰：「学而时习之，不亦说乎？」有朋自远方来。」"
        let rs = ZenDeck.sentences(s)
        let ns = s as NSString
        XCTAssertEqual(rs.map { ns.substring(with: $0) }, ["子曰：「学而时习之，不亦说乎？」", "有朋自远方来。」"])
        XCTAssertEqual(rs.first?.location, 0)
        XCTAssertEqual(rs.last.map(NSMaxRange), ns.length)
        XCTAssertTrue(ZenDeck.endsSentence("不亦说乎？」"))
        XCTAssertFalse(ZenDeck.endsSentence("故常无欲，"))
        XCTAssertFalse(ZenDeck.endsSentence("非常道；"), "分号不算收句(碎段照并)")
    }

    /// 显示字串里选一段 → 划线片:跨截拆开、偏移按字数回到原段原文。
    func testSelectionMapsBackToSegs() throws {
        let p = try pack("daodejing")
        let c = try XCTUnwrap(p.chapters.first { c in ZenDeck.units(chapter: c).contains { $0.pieces.count > 1 } })
        let u = try XCTUnwrap(ZenDeck.units(chapter: c).first { $0.pieces.count > 1 })
        let z = ZenText(unit: u, chapter: c, verse: false)
        let all = z.pieces(NSRange(location: 0, length: (z.string as NSString).length), chapter: c)
        XCTAssertEqual(all.map(\.seg), u.segs)
        for (hp, piece) in zip(all, u.pieces) {
            let o = c.segs[piece.seg].o
            XCTAssertEqual(hp.text, o.chars(o.charOffset(utf16: piece.range.location), o.charOffset(utf16: NSMaxRange(piece.range))))
        }
        // 再从划线片回到显示范围:和选的一样
        let hs = all.map { Highlight(id: "t\($0.seg)", book: "daodejing", corpus: "dao", slug: "daodejing", ch: c.no, no: c.no, layer: "o",
                                     seg: $0.seg, start: $0.start, end: $0.end, text: $0.text, color: 0, note: nil, at: Date()) }
        let back = z.highlightRanges(hs, chapter: c).map(\.range)
        XCTAssertEqual(back.first?.location, 0)
        XCTAssertEqual(back.last.map(NSMaxRange), (z.string as NSString).length)
    }
}
