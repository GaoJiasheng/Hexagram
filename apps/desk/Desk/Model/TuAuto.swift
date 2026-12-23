import Foundation

/// 机算出来的图:命例亮字图(从评语里认关系)、梅花占例的体用图、段上挂着的底座件(读法包 figs)。
/// 手工画的(desk-tu)优先:同一段已有手工图的,机算的让开。
enum TuAuto {
    /// 一章的全部图:段下标 → 图(按出现次序)。
    static func chapter(_ pack: StudyPack, ch: Int, text: @escaping (Int) -> String?, segCount: Int) -> [Int: [Tu]] {
        var out: [Int: [Tu]] = [:]
        for var t in pack.tu where t.ch == ch && t.seg < segCount {
            t.cite = !t.k.isEmpty && (text(t.seg)?.count ?? 0) > 300
            out[t.seg, default: []].append(t)
        }
        for (i, f) in pack.figs.enumerated() {
            guard f.ch == ch, let s = f.seg, s < segCount, out[s] == nil, Self.staticKits.contains(f.kit) else { continue }
            out[s] = [Tu(id: "f\(i)", ch: ch, seg: s, k: f.k, title: "这一段说的" + (FigKit(rawValue: f.kit)?.title ?? "图"), kind: .kit, d: .object(["fi": .number(Double(i))]))]
        }
        for (i, e) in pack.meihua.enumerated() where e.ch == ch && e.seg < segCount && out[e.seg] == nil {
            out[e.seg] = [Tu(id: "m\(i)", ch: ch, seg: e.seg, title: "\u{300C}\(e.title)\u{300D}的卦\u{FF1A}本 · 互 · 变", say: "动爻所在的那一半是用\u{FF0C}不动的那一半是体\u{FF1B}其余各卦都拿来与体论生克\u{3002}", kind: .tiyong, d: .object(["ex": .number(Double(i))]))]
        }
        for (i, s) in pack.pillars.enumerated() where s.ch == ch && s.kind == "case" {
            guard let (seg, t) = pan(s, index: i, spots: pack.pillars, text: text), out[seg] == nil else { continue }
            out[seg] = [t]
        }
        return out
    }
    /// 段上的件画成静态小图也看得明白的几种(要分步、要拖的不画:起柱、装卦、起例)。
    static let staticKits: Set<String> = []

    /// 一处命例的亮字图:评语里认得出、且都落在原局上的关系 ≥ 2 条才画;图放在评语那一段下面。
    static func pan(_ s: StudyPack.PillarSpot, index: Int, spots: [StudyPack.PillarSpot], text: (Int) -> String?) -> (seg: Int, tu: Tu)? {
        guard let chart = GanzhiRules.analyze(s.pillars) else { return nil }
        var links: [JSONValue] = [], seen = Set<String>(), words = Set<String>()
        var lastSeg: Int?
        for q in PillarQuotes.quotes(s, spots: spots, text: text) {
            for p in PillarPhrases.parse(q.text, skip: q.skip) {
                let pl = PillarPhrases.place(p, in: chart)
                guard pl.missing.isEmpty, !pl.rels.isEmpty, pl.rels.count <= 3, seen.insert(p.tokenKey).inserted else { continue }
                var made = 0
                for r in pl.rels { for l in cells(r) { links.append(.object(["a": .string(l.0), "b": .string(l.1), "r": .string(l.2), "t": .string(p.text)])); made += 1 } }
                if made > 0 { words.insert(p.text); lastSeg = max(lastSeg ?? q.seg, q.seg) }
            }
        }
        guard words.count >= 2, words.count <= 6, let seg = lastSeg else { return nil }
        let day = chart.dayGan
        return (seg, Tu(id: "p\(index)", ch: s.ch, seg: seg, k: s.raw ?? "", title: "这一例\u{FF0C}评语说的是哪几个字",
                        say: "", kind: .pan, d: .object(["p": .array(s.pillars.map { .string($0) }), "links": .array(links), "day": .string(day)])))
    }

    /// 命例盘的一条关系 → 亮字图上的线(藏干一律落到它所在的支上)。
    private static func cells(_ r: PillarRel) -> [(String, String, String)] {
        func at(_ c: PillarCell) -> String? {
            switch c {
            case .gan(let i): return i < 4 ? "g\(i)" : nil
            case .zhi(let i): return i < 4 ? "z\(i)" : nil
            case .cang(let i, _): return i < 4 ? "z\(i)" : nil
            default: return nil
            }
        }
        let cs = r.cells.compactMap(at)
        guard cs.count == r.cells.count, cs.count >= 2 else { return [] }
        let k: String
        switch r.kind {
        case .chong: k = "冲"; case .xing: k = "刑"; case .hai: k = "害"; case .tongen: k = "根"; case .tou: k = "透"
        default: k = "合"
        }
        if cs.count == 2 { return cs[0] == cs[1] ? [] : [r.kind == .tongen || r.kind == .tou ? (cs[1], cs[0], k) : (cs[0], cs[1], k)] }
        let o = cs.sorted()
        return (0..<(o.count - 1)).map { (o[$0], o[$0 + 1], k) }
    }
}

private extension PillarPhrase {
    var tokenKey: String { kind.rawValue + ":" + chars.sorted().joined() + ":" + (gan ?? "") }
}
