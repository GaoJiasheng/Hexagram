import UIKit

/// 格律(读法包 prosody,规格 docs/desk-reading-spec.md §8.1b、§8.8 W1):机算的平仄与韵脚,照站内韵书(src/features/reader/prosody.js)。
/// 一段一数组、一句一项 [平仄串, 韵部键, 色号]。只摆韵书所记,不判合律与否。
struct StudyProsody: Decodable, Hashable {
    /// 韵部键 → 短名(「ps:上平十一真」→「十一真」)。
    var parts: [String: String]
    /// 章号 → 这一章的格律。
    var chapters: [String: Chapter]

    struct Chapter: Decodable, Hashable {
        /// pingshui 平水韵 · cilin 词林正韵 · zhongyuan 中原音韵
        var scheme: String
        /// 标不标平仄(唐诗近体、悟真篇律绝标;词、曲、古体只标韵脚)
        var tones: Bool
        /// 段下标 → 各句
        var segs: [String: [Line]]
        init(from d: Decoder) throws {
            let c = try d.container(keyedBy: K.self)
            scheme = (try? c.decode(String.self, forKey: .scheme)) ?? "pingshui"
            tones = (try? c.decode(Bool.self, forKey: .tones)) ?? false
            // 某一段写坏了只丢那一段
            let raw = (try? c.decode([String: StudyPack.Lenient<[Line]>].self, forKey: .segs)) ?? [:]
            segs = raw.compactMapValues(\.value)
        }
        private enum K: String, CodingKey { case scheme, tones, segs }
    }

    /// 一句:平仄串(一字一符;空 = 这一章不标平仄)、句末韵部键(空 = 本首里不与别句同部,或韵书两收而无从取)、色号 0–6(同部同色,0 不着色)。
    struct Line: Decodable, Hashable {
        var tones: String
        var part: String
        var color: Int
        init(tones: String, part: String, color: Int) { self.tones = tones; self.part = part; self.color = color }
        init(from d: Decoder) throws {
            var c = try d.unkeyedContainer()
            tones = try c.decode(String.self)
            part = (try? c.decode(String.self)) ?? ""
            let n = (try? c.decode(Int.self)) ?? 0
            color = (0...6).contains(n) ? n : 0
        }
        var marks: [Tone] { tones.map { Tone(code: $0) } }
    }

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: K.self)
        parts = (try? c.decode([String: String].self, forKey: .parts)) ?? [:]
        chapters = (try? c.decode([String: StudyPack.Lenient<Chapter>].self, forKey: .chapters))?.compactMapValues(\.value) ?? [:]
    }
    private enum K: String, CodingKey { case parts, chapters }

    func chapter(_ ch: Int) -> Chapter? { chapters[String(ch)] }
    /// 某一段的各句;不在表里的段 nil。
    func lines(ch: Int, seg: Int) -> [Line]? { chapter(ch)?.segs[String(seg)].flatMap { $0.isEmpty ? nil : $0 } }
    /// 韵部短名(数据里没有的退回键本身去掉前缀)。
    func partName(_ key: String) -> String? {
        guard !key.isEmpty else { return nil }
        if let n = parts[key], !n.isEmpty { return n }
        return key.split(separator: ":", maxSplits: 1).last.map(String.init)
    }

    /// 韵书的中文名。
    static func schemeName(_ s: String) -> String {
        switch s { case "cilin": return "词林正韵"; case "zhongyuan": return "中原音韵"; default: return "平水韵" }
    }

    /// 一字的平仄。
    enum Tone: Hashable {
        case ping, ze, ru, duo, none
        init(code: Character) {
            switch code { case "p": self = .ping; case "z": self = .ze; case "r": self = .ru; case "d": self = .duo; default: self = .none }
        }
        /// 页面上的符号:○ 平 · ● 仄(入声同)· ◐ 两读 · ◌ 韵书未收(阅读页上由排版器画圆,这里给表单与读屏用)。
        var glyph: String {
            switch self { case .ping: return "○"; case .ze, .ru: return "●"; case .duo: return "◐"; case .none: return "◌" }
        }
        /// 念法 / 说明。
        var word: String {
            switch self { case .ping: return "平"; case .ze: return "仄"; case .ru: return "仄(入声)"; case .duo: return "两读"; case .none: return "韵书未收" }
        }
        /// 排版里 .deskTone 的值。
        var code: String {
            switch self { case .ping: return "p"; case .ze: return "z"; case .ru: return "r"; case .duo: return "d"; case .none: return "." }
        }
    }

    // MARK: 切句(与 prosody.js 的 analyzeLine 同一套:句读 ，。；！？： 之后断,全角空格也断;曲牌题头「【中吕】」剥掉;每句只数汉字)

    private static let stops: Set<Character> = ["\u{FF0C}", "\u{3002}", "\u{FF1B}", "\u{FF01}", "\u{FF1F}", "\u{FF1A}"]

    /// 一段原文切成的各句(每句只留汉字)。数据里一句一项,与这里一一对应(闸照 analyzeLine 重切核过)。
    static func split(_ o: String) -> [String] {
        var s = Substring(o)
        if s.hasPrefix("\u{3010}"), let e = s.firstIndex(of: "\u{3011}") { s = s[s.index(after: e)...] }
        var out: [String] = []
        var cur = ""
        for ch in s {
            if ch == "\u{3000}" { if !cur.isEmpty { out.append(cur); cur = "" }; continue }
            if isHan(ch) { cur.append(ch) }
            if stops.contains(ch), !cur.isEmpty { out.append(cur); cur = "" }
        }
        if !cur.isEmpty { out.append(cur) }
        return out
    }

    /// 汉字(Unicode 的 Han 文字:部首、〇々、各区统一汉字、兼容汉字)。
    static func isHan(_ ch: Character) -> Bool {
        guard let u = ch.unicodeScalars.first, ch.unicodeScalars.count == 1 || ch.unicodeScalars.dropFirst().allSatisfy({ $0.properties.isVariationSelector }) else { return false }
        switch u.value {
        case 0x2E80...0x2FDF, 0x3005, 0x3007, 0x3021...0x3029, 0x3038...0x303B, 0x3400...0x4DBF, 0x4E00...0x9FFF, 0xF900...0xFAFF, 0x20000...0x3134F: return true
        default: return false
        }
    }

    /// 一段的各句配上原文:每句的字与句末字;句数对不上(底本与数据不同步)返回 nil,调用处只出平仄符号、不出字。
    static func pair(_ lines: [Line], text o: String) -> [String]? {
        let s = split(o)
        guard s.count == lines.count else { return nil }
        for (l, t) in zip(lines, s) where !l.tones.isEmpty && l.tones.count != t.count { return nil }
        return s
    }

    /// 给读屏念的一句:「人,平平仄仄平,韵十一真」。
    func spoken(_ l: Line, chars: String?) -> String {
        var out: [String] = []
        if !l.tones.isEmpty {
            let cs = chars.map(Array.init)
            out.append(l.marks.enumerated().map { i, t in (cs?[safe: i].map(String.init) ?? "") + t.word }.joined(separator: " "))
        }
        if let n = partName(l.part) { out.append((chars?.last.map { "「\($0)」" } ?? "句末") + "押" + n) }
        else if let e = chars?.last { out.append("「\(e)」不与别句同部") }
        return out.joined(separator: ",")
    }
}

/// 韵部色(同部同色,色号 1–6;0 不着色)。取网站格律层同一组站内色(ProsodyRow.css 的 --rh-1…6:靛青、赭红、儒绿、赤金、心学紫、墨青),
/// 浅色压得住小字、深色各提亮一档。
enum RhymeColor {
    static let ui: [UIColor] = [
        .pair("#3D5A73", "#7E9CB5"),
        .pair("#7A4434", "#C2876F"),
        .pair("#4F6F52", "#84A888"),
        .pair("#8A6608", "#C2A355"),
        .pair("#6B5B8C", "#9B8BC0"),
        .pair("#38525C", "#84A8B3"),
    ]
    /// 色号 1–6 的颜色;0 或越界 nil。
    static func of(_ n: Int) -> UIColor? { (1...ui.count).contains(n) ? ui[n - 1] : nil }
}
