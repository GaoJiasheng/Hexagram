import Foundation

// 沉浸阅读(Zen):一屏只读一个「读单元」——一段、一句,或几句短的并成一屏。
// 切分只看数据(原文、段名、诗的分章、读法包的层),不碰阅读页的分页排版;段号、划线、注释坐标一律照原段原文算。
//
// 规则(2026-12-17 owner 定):
// 1. 一段 ≤ 80 字(只数字):整段一屏。
// 2. 长段按句末(。！？；)切;太短的句子(不足 18 字)并进下一句,一屏也不超过 120 字;最后剩个零头(不足 10 字)并回上一屏。
// 3. 句子太碎的段(道德经王弼本「故常无欲，以观其妙，」):没收句的段往后并,直到收句(。！？)为止,并起来不超过 80 字。
// 4. 韵文:读法包有分章(诗经叠章 per)的按章;否则同一首里的短句按 44 字一屏并(五律一屏、七律两屏)。
// 5. 周易:同一爻的爻辞与小象一屏;卦辞、彖、大象各自一屏(长的照第 2 条切)。
// 6. 诗题段不单占一屏,当它后面各屏的眉题。
// 7. 不跨:诗题、段名(卦辞 / 彖 / 初九…)、读法包的层(原注 / 任氏曰)、节的起头。
//
// 译文:整段一屏的照搬这段译文;切开的段,原文与译文句数一样多时逐句配;对不上的看内容包里的 ta(译文按原文各句切好的切点,scripts/desk/zen-align.mjs),再没有才配整段译文(transWhole,页面标「整段译文」)。

/// 一屏里的一截:第几段、在那段原文里的哪几个字(utf16)。
struct ZenPiece: Hashable {
    var seg: Int
    var range: NSRange
}

/// 一屏(读单元)。
struct ZenUnit: Hashable, Identifiable {
    var ch: Int
    var pieces: [ZenPiece]
    /// 一段切成几屏时,这是第几屏(0 起)、共几屏;没切的 0 / 1。
    var part = 0
    var parts = 1
    /// 各截的译文(与 pieces 一一对应;没有译文的是 nil)。
    var trans: [String?] = []
    /// 切开的段对不上句:配的是整段译文。
    var transWhole = false
    /// 这一屏属于哪一首诗(诗题段下标);不是诗的 nil。
    var title: Int?
    /// 沉浸页上的章末一屏(「本章读完」)。
    var isEnd = false

    var id: String { isEnd ? "\(ch):end" : "\(ch):\(pieces.first?.seg ?? 0):\(part)" }
    var firstSeg: Int { pieces.first?.seg ?? 0 }
    var lastSeg: Int { pieces.last?.seg ?? 0 }
    var segs: [Int] { pieces.map(\.seg) }

    static func end(_ ch: Int) -> ZenUnit { ZenUnit(ch: ch, pieces: [], isEnd: true) }
}

enum ZenDeck {
    /// 超过这么多字的段要切(只数字)。
    static let splitOver = 80
    /// 切出来的一屏:够这么多字就另起一屏。
    static let minChunk = 18
    /// 一屏至多这么多字(单句本身更长的除外)。
    static let maxChunk = 120
    /// 切到最后剩的零头不足这么多字:并回上一屏。
    static let tailMerge = 10
    /// 没收句的碎段往后并:并起来至多这么多字。
    static let joinCap = 80
    /// 韵文没有分章信息时,同一首里按这么多字一屏并。
    static let verseBudget = 44

    /// 句末标点(全角一律转义,见 CLAUDE.md 数据规则 4):。！？；
    static let sentenceEnds: Set<Character> = ["\u{3002}", "\u{FF01}", "\u{FF1F}", "\u{FF1B}"]
    /// 收句的标点(不含分号):。！？
    static let fullStops: Set<Character> = ["\u{3002}", "\u{FF01}", "\u{FF1F}"]
    /// 句末标点后紧跟的收引号、收括号归上一句。
    static let closers: Set<Character> = ["\u{300D}", "\u{300F}", "\u{201D}", "\u{2019}", "\u{FF09}", ")", "\u{3011}", "\u{300B}"]

    /// 只数字(汉字、字母、数字;不数标点与空白)。
    static func han(_ s: Substring) -> Int { s.reduce(0) { $0 + ($1.isLetter || $1.isNumber ? 1 : 0) } }
    static func han(_ s: String) -> Int { han(Substring(s)) }

    /// 按句末切成句(utf16 范围,首尾相接、覆盖全文);只有标点的零头并进上一句。
    static func sentences(_ s: String) -> [NSRange] {
        var out: [NSRange] = []
        var start = s.startIndex
        var i = s.startIndex
        var cut = false
        while i < s.endIndex {
            let c = s[i]
            if cut && !closers.contains(c) {
                out.append(NSRange(start..<i, in: s)); start = i; cut = false
            }
            if sentenceEnds.contains(c) { cut = true }
            i = s.index(after: i)
        }
        if start < s.endIndex { out.append(NSRange(start..<s.endIndex, in: s)) }
        // 只有标点、空白的一截(「」」之类)并进上一句
        var merged: [NSRange] = []
        let ns = s as NSString
        for r in out {
            if let last = merged.last, han(ns.substring(with: r)) == 0 {
                merged[merged.count - 1] = NSRange(location: last.location, length: NSMaxRange(r) - last.location)
            } else { merged.append(r) }
        }
        return merged
    }

    /// 一段长文切成几屏:每屏是连着的几句(句的下标区间)。
    static func chunks(_ o: String, sentences ss: [NSRange]) -> [ClosedRange<Int>] {
        let ns = o as NSString
        let counts = ss.map { han(ns.substring(with: $0)) }
        var out: [ClosedRange<Int>] = []
        var from = 0, n = 0
        for (i, h) in counts.enumerated() {
            if i > from && (n >= minChunk || n + h > maxChunk) { out.append(from...(i - 1)); from = i; n = 0 }
            n += h
        }
        if from < counts.count {
            if n < tailMerge, let last = out.last { out[out.count - 1] = last.lowerBound...(counts.count - 1) }
            else { out.append(from...(counts.count - 1)) }
        }
        return out
    }

    /// 原文、译文各按句切,句数一样多才逐句配:返回各屏的译文;对不上 nil。
    static func alignedTrans(_ t: String, sentences n: Int, chunks: [ClosedRange<Int>]) -> [String]? {
        let ts = sentences(t)
        guard ts.count == n, n > 1 else { return nil }
        let nt = t as NSString
        return chunks.map { c in
            let r = NSRange(location: ts[c.lowerBound].location, length: NSMaxRange(ts[c.upperBound]) - ts[c.lowerBound].location)
            return nt.substring(with: r).trimmingCharacters(in: .whitespacesAndNewlines)
        }
    }

    /// 按 ta(各句译文切点)把译文分给各屏;切点不合用返回 nil。规则与 scripts/desk/zen-split.mjs 的 validTa 一致。
    static func cutTrans(_ t: String, cuts ta: [Int], sentences n: Int, chunks: [ClosedRange<Int>]) -> [String]? {
        let nt = t as NSString
        guard ta.count == n - 1 else { return nil }
        let bounds = [0] + ta + [nt.length]
        for k in 1..<bounds.count where bounds[k] <= bounds[k - 1] || bounds[k] > nt.length { return nil }
        return chunks.map { c in
            nt.substring(with: NSRange(location: bounds[c.lowerBound], length: bounds[c.upperBound + 1] - bounds[c.lowerBound]))
                .trimmingCharacters(in: .whitespacesAndNewlines)
        }
    }

    /// 一段的边界键:键不同的两段不并到一屏(段名、周易的爻、读法包的层)。
    private static func boundaryKey(_ s: Seg, layer: String?) -> String {
        if let l = s.line { return "line\(l)" }
        return (s.label ?? "") + "|" + (layer ?? "")
    }

    /// 一段切成几屏时,某几个字归哪一屏:看它们头一个字落在哪一截里;原文里没有这几个字的归最后一屏。
    static func holds(_ k: String, unit: ZenUnit, seg: Int, in c: Chapter) -> Bool {
        guard let o = c.segs[safe: seg]?.o as NSString? else { return false }
        let r = k.isEmpty ? NSRange(location: NSNotFound, length: 0) : o.range(of: k)
        guard r.location != NSNotFound else { return unit.part == unit.parts - 1 }
        return unit.pieces.contains { $0.seg == seg && NSLocationInRange(r.location, $0.range) }
    }

    /// 这一段收句了没有:去掉收引号后以 。！？ 结尾。
    static func endsSentence(_ o: String) -> Bool {
        var s = Substring(o.trimmingCharacters(in: .whitespacesAndNewlines))
        while let c = s.last, closers.contains(c) { s = s.dropLast() }
        guard let c = s.last else { return true }
        return fullStops.contains(c)
    }

    /// 一章排成各屏。
    /// - visible:筛读时只读这几段(nil = 整章)。
    /// - verse:这一章是韵文(书的 verse 或章的 verse)。
    /// - layer:段 → 读法包的层名(没有读法包传空)。
    /// - sectionStarts:读法包里有节从这几段起头(不并过去)。
    /// - stanzaPer:诗题段 → 每章几段(诗经叠章的 per)。
    static func units(chapter c: Chapter, visible: Set<Int>? = nil, verse: Bool = false,
                      layer: (Int) -> String? = { _ in nil }, sectionStarts: Set<Int> = [],
                      stanzaPer: [Int: Int] = [:]) -> [ZenUnit] {
        var out: [ZenUnit] = []
        var title: Int?
        var group: [Int] = []        // 正在并的几段
        var groupHan = 0

        func whole(_ i: Int) -> ZenPiece { ZenPiece(seg: i, range: NSRange(location: 0, length: (c.segs[i].o as NSString).length)) }
        func flush() {
            guard !group.isEmpty else { return }
            defer { group = []; groupHan = 0 }
            if group.count == 1 { out.append(contentsOf: split(c, seg: group[0], title: title)); return }
            out.append(ZenUnit(ch: c.no, pieces: group.map(whole), trans: group.map { c.segs[$0].t.flatMap { $0.isEmpty ? nil : $0 } }, title: title))
        }

        let gua = c.gua != nil
        var perLeft = 0              // 诗经按章:这一章还差几段
        for (i, s) in c.segs.enumerated() {
            if s.kind == "title" { flush(); title = i; perLeft = 0; continue }
            if let v = visible, !v.contains(i) { flush(); continue }
            let h = han(s.o)
            guard h > 0 else { continue }
            let key = boundaryKey(s, layer: layer(i))
            // 与正在并的那一组接得上吗
            if let last = group.last {
                let sameKey = boundaryKey(c.segs[last], layer: layer(last)) == key && last == i - 1 && !sectionStarts.contains(i)
                var join = false
                if sameKey {
                    if gua { join = s.line != nil }                                   // 同一爻:爻辞 + 小象
                    else if verse {
                        if perLeft > 0 { join = true }                                 // 诗经一章还没满
                        else if title.flatMap({ stanzaPer[$0] }) == nil { join = groupHan + h <= verseBudget }
                    } else {
                        join = !endsSentence(c.segs[last].o) && groupHan + h <= joinCap  // 没收句的碎段
                    }
                }
                if !join { flush() }
            }
            if group.isEmpty, verse, let t = title, let per = stanzaPer[t], per > 1 { perLeft = per }
            group.append(i); groupHan += h
            if perLeft > 0 { perLeft -= 1; if perLeft == 0 { flush() } }
            // 一段本身就长:不再往上并
            if group.count == 1 && h > splitOver { flush() }
        }
        flush()
        return out
    }

    /// 一段:不长就一屏,长就按句切。
    static func split(_ c: Chapter, seg i: Int, title: Int?) -> [ZenUnit] {
        let s = c.segs[i]
        let t = s.t.flatMap { $0.isEmpty ? nil : $0 }
        let len = (s.o as NSString).length
        guard han(s.o) > splitOver else {
            return [ZenUnit(ch: c.no, pieces: [ZenPiece(seg: i, range: NSRange(location: 0, length: len))], trans: [t], title: title)]
        }
        let ss = sentences(s.o)
        let cs = chunks(s.o, sentences: ss)
        guard cs.count > 1 else {
            return [ZenUnit(ch: c.no, pieces: [ZenPiece(seg: i, range: NSRange(location: 0, length: len))], trans: [t], title: title)]
        }
        let aligned = t.flatMap { t in
            alignedTrans(t, sentences: ss.count, chunks: cs) ?? s.ta.flatMap { cutTrans(t, cuts: $0, sentences: ss.count, chunks: cs) }
        }
        return cs.enumerated().map { k, r in
            let range = NSRange(location: ss[r.lowerBound].location, length: NSMaxRange(ss[r.upperBound]) - ss[r.lowerBound].location)
            return ZenUnit(ch: c.no, pieces: [ZenPiece(seg: i, range: range)], part: k, parts: cs.count,
                           trans: [aligned?[k] ?? t], transWhole: t != nil && aligned == nil, title: title)
        }
    }

    /// 某一段(及段里的 utf16 偏移)落在哪一屏。
    static func index(of seg: Int, offset: Int = 0, in units: [ZenUnit]) -> Int? {
        if let i = units.firstIndex(where: { u in u.pieces.contains { $0.seg == seg && offset >= $0.range.location && offset < NSMaxRange($0.range) } }) { return i }
        if let i = units.firstIndex(where: { $0.pieces.contains { $0.seg == seg } }) { return i }
        // 这一段不在(诗题、筛读略去):落到它后面最近的一屏
        return units.firstIndex { !$0.isEnd && $0.firstSeg > seg } ?? units.indices.last
    }
}
