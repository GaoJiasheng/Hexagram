import Foundation

/// 叠章对照(规格 docs/desk-reading-spec.md §5.1 L):同一首诗相邻各章逐字对齐,相同的字淡下去、换掉的字加重。纯函数,单测在 DeskTests/StanzaCompareTests。
///
/// 判法与 scripts/desk/study/derive-shijing.mjs 同一套(那边算 stanzas 的 repeat / swaps):
/// - 只比汉字;标点(含顿号)不参与比对、照常显示。
/// - 相邻两章「叠」:两章句数相差不超过两句,且相同的字占较长一章字数过半(> 0.5)。
/// - 对齐:最长公共子序列;两章字数相等、逐位对的相同字数不比它少时,取逐位对(与派生脚本算 swaps 的取法一致,
///   「灼灼其华 / 有蕡其实」这类整齐的换位不至于被子序列对歪)。
/// 每一章对谁比:第 i 章(i ≥ 2)对第 i−1 章,第一章对第二章;与前一章不叠的,改对后一章;前后都不叠的这一章整章「不叠」,不淡不重。
enum StanzaCompare {
    /// 一个字的样子:same 与参照章相同(淡)· swap 换掉的字(加重)· plain 不叠的章里的字(正常)· punct 标点(照常)。
    enum Mark: Equatable { case same, swap, plain, punct }

    struct Glyph: Equatable { var ch: Character; var mark: Mark }

    /// 一章:第几章(0 起)、所在的段范围、按句分好的行、叠不叠、对的是哪一章、这一章换掉的字(按出现先后、去重)。
    struct Stanza: Equatable {
        var index: Int
        var segs: ClosedRange<Int>
        var lines: [[Glyph]]
        var repeats: Bool
        var reference: Int?
        var swapped: [Character]
        /// 整章原文(不分行)。
        var text: String { lines.map { String($0.map(\.ch)) }.joined() }
    }

    struct Result: Equatable {
        var stanzas: [Stanza]
        /// 换掉的字,全诗按出现先后、去重(各章 swapped 依次并起来)。
        var swaps: [Character]
    }

    // MARK: 字

    /// 汉字(与派生脚本的 strip 同一个范围:扩展 A、基本区、兼容区、扩展 B 起的各区)。
    static func isHan(_ c: Character) -> Bool {
        guard let u = c.unicodeScalars.first?.value else { return false }
        return (0x3400...0x9FFF).contains(u) || (0xF900...0xFAFF).contains(u) || (0x20000...0x2FA1F).contains(u)
    }
    static func han(_ s: String) -> [Character] { s.filter(isHan).map { $0 } }

    /// 分句的标点(派生脚本的 CLAUSE_SPLIT)。
    static let clauseStops: Set<Character> = ["\u{FF0C}", "\u{3002}", "\u{FF1B}", "\u{FF1A}", "\u{FF1F}", "\u{FF01}", "\u{3001}", ",", ".", ";", ":", "?", "!"]   // ，。；：？！、
    /// 断行时跟着上一行走的后引号、括号。
    static let closers: Set<Character> = ["\u{300D}", "\u{300F}", "\u{201D}", "\u{2019}", "\u{FF09}", "\u{300B}", "\u{3011}"]   // 」』”’）》】

    /// 句数:按分句标点切开,有汉字的才算一句。
    static func clauseCount(_ s: String) -> Int {
        s.split(whereSeparator: { clauseStops.contains($0) }).filter { $0.contains(where: isHan) }.count
    }

    /// 按原文标点断行:句读之后断,紧跟的后引号、括号随前一行;空行不要。
    static func lines(_ s: String) -> [String] {
        var out: [String] = [], cur = ""
        let cs = Array(s)
        var i = 0
        while i < cs.count {
            cur.append(cs[i])
            if clauseStops.contains(cs[i]) {
                while i + 1 < cs.count, closers.contains(cs[i + 1]) { i += 1; cur.append(cs[i]) }
                out.append(cur); cur = ""
            }
            i += 1
        }
        if !cur.isEmpty { out.append(cur) }
        return out.filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
    }

    // MARK: 对齐

    /// a 对 b 的对齐:a 里每个字对上了没有、对上的字数。
    static func match(_ a: [Character], _ b: [Character]) -> (len: Int, hitA: [Bool]) {
        let l = lcs(a, b)
        if a.count == b.count {
            let pos = zip(a, b).map { $0 == $1 }
            let n = pos.filter { $0 }.count
            if n >= l.len { return (n, pos) }
        }
        return (l.len, l.hitA)
    }

    /// 最长公共子序列(回溯取法同派生脚本:相等就对上,不等时往后缀更长的一边走,平手先走 a)。
    static func lcs(_ a: [Character], _ b: [Character]) -> (len: Int, hitA: [Bool]) {
        let n = a.count, m = b.count
        guard n > 0, m > 0 else { return (0, Array(repeating: false, count: n)) }
        var dp = Array(repeating: Array(repeating: 0, count: m + 1), count: n + 1)
        for i in stride(from: n - 1, through: 0, by: -1) {
            for j in stride(from: m - 1, through: 0, by: -1) {
                dp[i][j] = a[i] == b[j] ? dp[i + 1][j + 1] + 1 : max(dp[i + 1][j], dp[i][j + 1])
            }
        }
        var hit = Array(repeating: false, count: n)
        var i = 0, j = 0
        while i < n, j < m {
            if a[i] == b[j] { hit[i] = true; i += 1; j += 1 }
            else if dp[i + 1][j] >= dp[i][j + 1] { i += 1 }
            else { j += 1 }
        }
        return (dp[0][0], hit)
    }

    /// 相邻两章叠不叠(派生脚本 comparePair 的 sim > 0.5)。
    static func similar(_ x: String, _ y: String) -> Bool {
        guard abs(clauseCount(x) - clauseCount(y)) <= 2 else { return false }
        let a = han(x), b = han(y)
        guard !a.isEmpty, !b.isEmpty else { return false }
        return Double(match(a, b).len) / Double(max(a.count, b.count)) > 0.5
    }

    /// 一首诗各章(每章是这一章各段原文接起来)。segs:各章的段范围,与 texts 一一对应(只用来回报,不参与比)。
    static func compare(_ texts: [String], segs: [ClosedRange<Int>]? = nil) -> Result {
        let n = texts.count
        let near = (0..<max(n - 1, 0)).map { similar(texts[$0], texts[$0 + 1]) }
        var out: [Stanza] = []
        var all: [Character] = []
        for (i, t) in texts.enumerated() {
            let ref: Int? = i > 0 && near[i - 1] ? i - 1 : (i + 1 < n && near[i] ? i + 1 : nil)
            let mine = han(t)
            let hit = ref.map { match(mine, han(texts[$0])).hitA } ?? []
            var k = 0
            var swapped: [Character] = []
            let ls: [[Glyph]] = lines(t).map { line in
                line.map { c in
                    guard isHan(c) else { return Glyph(ch: c, mark: .punct) }
                    defer { k += 1 }
                    guard ref != nil else { return Glyph(ch: c, mark: .plain) }
                    if hit.indices.contains(k), hit[k] { return Glyph(ch: c, mark: .same) }
                    if !swapped.contains(c) { swapped.append(c) }
                    return Glyph(ch: c, mark: .swap)
                }
            }
            for c in swapped where !all.contains(c) { all.append(c) }
            out.append(Stanza(index: i, segs: segs?[safe: i] ?? i...i, lines: ls, repeats: ref != nil, reference: ref, swapped: swapped))
        }
        return Result(stanzas: out, swaps: all)
    }

    /// 读法包里的一首诗落到书上:各章的原文按 per 接起来再比。text(段):该段原文。
    static func compare(_ p: StudyPack.Stanza, text: (Int) -> String?) -> Result {
        let rs = p.stanzaRanges
        return compare(rs.map { r in r.compactMap(text).joined() }, segs: rs)
    }

    // MARK: 说法

    /// 说明那一行用的数:两 → 「两」,其余中文数字(「三章」「六个字」)。
    static func count(_ n: Int) -> String { n == 2 ? "两" : Numerals.chinese(n) }

    /// 「三章，只换六个字」:换的字少(≤ 8)说「只换」,多的照实说「换了」。
    /// 只有一部分章叠的(《关雎》五章里叠两章):中间加一句「其中两章叠」,免得读成通篇只换这几个字。
    static func summary(stanzas n: Int, swaps k: Int, repeating r: Int? = nil) -> String {
        let part = (r.map { $0 < n } ?? false) ? "其中\(count(r!))章叠\u{FF0C}" : ""
        return "\(count(n))章\u{FF0C}" + part + (k == 0 ? "字句全同" : k <= 8 ? "只换\(count(k))个字" : "换了\(count(k))个字")
    }
}
