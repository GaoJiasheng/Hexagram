import Foundation

/// 原文旁的图(规格 docs/desk-reading-spec.md §6.14;真源 scripts/authored/desk-tu/<书>.json,由 scripts/desk/mingli-tu.mjs 并进读法包 `tu`)。
/// 一图只讲一件事:题(今天的话)+ 画 + 一句说明;图里标的原文字句是那一段原文的子串(出包时逐条核)。
/// 图的内容全在数据里,画法在 Reader/MingliKit/Tu/:加图只加数据。不认识的 kind 整条略过(老 App 遇到新画法不受影响)。
struct Tu: Decodable, Hashable, Identifiable {
    /// 画法。fig 用白话图解的十种结构(cols / rows / flow / tree / table / ring……);其余是命理的专用画法。
    enum Kind: String, CaseIterable {
        /// 结构:白话图解同款卡 · 字与字之间的箭头 · 一句对一句 · 左右天平
        case fig, rel, verse, ping
        /// 示意:水位 · 十二长生的坡 · 支环连线 · 月令所藏的一条 · 十二宫格 · 六爻 · 四柱亮字
        case jar, hill, zhi, bar, gong, yao, pan
        /// 图画:一景(日主是什么、旁边要什么)· 几样物象并排
        case scene, xiang
        /// 手绘插图(图片随插画下发,art 是键)
        case art
        /// 一边俗说的画、一边书里的反驳
        case vs
        /// 梅花占例的本 · 互 · 变与体用(由读法包 meihua 机算)
        case tiyong
        /// 底座件的静态小图(读法包 figs 里挂在段上的那枚,点开是可以动手的原件)
        case kit
    }
    var id: String
    var ch: Int
    var seg: Int
    /// 落在这一段的哪几个字(原文子串)。
    var k: String
    var title: String
    /// 图下一句今天的话。
    var say: String
    var kind: Kind
    var d: JSONValue
    /// 长段里图放在哪儿:它讲的那几句说完的地方(原文的 utf16 位置,出包时算好、正在句末);没有就排在段末。
    var at: Int?
    /// 图所在的那一段很长(图排在段末,离那句话远):把 k 那几个字印在图下,读者知道说的是哪一句。
    var cite = false

    init?(_ v: JSONValue, index: Int) {
        guard let ch = v["ch"]?.int, let seg = v["seg"]?.int, let kind = Kind(rawValue: v["kind"]?.string ?? "") else { return nil }
        self.ch = ch; self.seg = seg; self.kind = kind; d = v
        k = v["k"]?.string ?? ""; title = v["title"]?.string ?? ""; say = v["say"]?.string ?? ""
        at = v["at"]?.int
        id = "\(ch)-\(seg)-\(index)"
    }
    init(id: String, ch: Int, seg: Int, k: String = "", title: String, say: String = "", kind: Kind, d: JSONValue) {
        self.id = id; self.ch = ch; self.seg = seg; self.k = k; self.title = title; self.say = say; self.kind = kind; self.d = d
    }
    init(from decoder: Decoder) throws {
        let v = try JSONValue(from: decoder)
        guard let t = Tu(v, index: 0) else {
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "tu"))
        }
        self = t
    }

    /// 旁白念的话:题 + 图里的字 + 说明。
    var spoken: String {
        let skip: Set<String> = ["ch", "seg", "k", "kind", "title", "say", "icon", "x", "y", "w", "id", "a", "b", "r", "lit", "tilt", "level", "dir", "p", "fi", "ref"]
        var words: [String] = []
        if case .object(let o) = d {
            for key in ["o", "lines", "items", "nodes", "links", "jars", "pts", "l", "r", "parts", "cells", "notes", "marks", "arrows", "fig"] {
                guard let v = o[key] else { continue }
                // 按支 / 按位标字的(「午:日丽中天」):念「午 日丽中天」,照十二支的次序
                if key == "cells" || key == "notes", case .object(let m) = v {
                    let order = "子丑寅卯辰巳午未申酉戌亥"
                    let at = { (k: String) in order.firstIndex(of: Character(String(k.prefix(1)))).map { order.distance(from: order.startIndex, to: $0) } ?? 99 }
                    words += m.keys.sorted { (at($0), $0) < (at($1), $1) }.compactMap { k in
                        m[k]?.string.flatMap { $0.isEmpty ? nil : k + " " + $0.replacingOccurrences(of: "\n", with: "") }
                    }
                } else { words += Self.texts(v, skip: skip) }
            }
        }
        var seen = Set<String>()
        words = words.filter { seen.insert($0).inserted }
        return ["图", title, words.joined(separator: "\u{FF0C}"), say].filter { !$0.isEmpty }.joined(separator: "\u{3002}")
    }
    private static func texts(_ v: JSONValue, skip: Set<String>) -> [String] {
        switch v {
        case .string(let s): return s.isEmpty ? [] : [s]
        case .array(let a): return a.flatMap { texts($0, skip: skip) }
        case .object(let o):
            return ["head", "heads", "t", "n", "c", "o", "sub", "act", "say", "body", "text", "items", "lines", "cols", "rows", "steps"].flatMap { k in o[k].map { texts($0, skip: skip) } ?? [] }
        default: return []
        }
    }
}

extension JSONValue {
    var number: Double? { if case .number(let n) = self { return n } else { return nil } }
    var int: Int? { number.map { Int($0) } }
}
