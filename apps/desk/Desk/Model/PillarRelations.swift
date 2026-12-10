import Foundation

// 命例盘 2.0 的规则层(规格 docs/desk-mingli-interactive-design.md §3):柱与柱之间的合冲刑害、天干五合、通根、透干;
// 大运一步与原局的关系;评语里的关系词 → 盘上那条关系;五行计数(藏干按本中余气 3:2:1 分一支,同藏干柱)。
// 全由 GanzhiRules 的表现算,**只排结构**:说「哪两个字之间有什么关系」,不说这关系好不好。
// 评语关系词的识别与 scripts/desk/study/derive-pillar-phrase-fixtures.mjs 的独立实现逐条对拍(DeskTests/PillarRelationsTests,
// 夹具 Fixtures/pillar-phrases.json:九本书里真实出现的说法)。

/// 盘上一条关系。cells 里柱下标 0…3 是原局,4 是选中的那一步大运。
struct PillarRel: Hashable {
    enum Kind: String, CaseIterable {
        case chong, liuhe, banhe, sanhe, sanhui, xing, hai, ganhe, tongen, tou
        /// 关系线开关、线旁小字用的名。
        var label: String {
            switch self {
            case .chong: return "冲"; case .liuhe: return "合"; case .banhe: return "半合"; case .sanhe: return "三合"
            case .sanhui: return "三会"; case .xing: return "刑"; case .hai: return "害"; case .ganhe: return "五合"
            case .tongen: return "通根"; case .tou: return "透"
            }
        }
        var isGan: Bool { self == .ganhe }
    }
    let kind: Kind
    /// 按画线的次序:两支 / 两干(刑:from 在前)· 三合三会三支 · 通根与透:天干在前、藏干在后。
    let cells: [PillarCell]
    /// 「子午冲」「巳酉丑金局」「甲己合化土」「庚通根申」。
    let name: String
}

enum PillarRelations {
    typealias G = GanzhiRules

    // MARK: 原局里的关系

    /// cols:各柱的干支(原局四柱,可再加一步大运作第 5 柱)。
    static func relations(_ cols: [String], dayun: Bool = false) -> [PillarRel] {
        let gans = cols.map { String($0.prefix(1)) }, zhis = cols.map { String($0.suffix(1)) }
        var out: [PillarRel] = []
        let n = cols.count
        // 大运那一步(下标 4)只与原局比,原局之间的不重出
        let pairs: [(Int, Int)] = dayun ? (0..<4).map { ($0, 4) } : (0..<n).flatMap { i in ((i + 1)..<n).map { (i, $0) } }
        for (i, j) in pairs {
            let a = zhis[i], b = zhis[j]
            if let p = G.liuchong.first(where: { Set($0) == Set([a, b]) && a != b }) { out.append(PillarRel(kind: .chong, cells: [.zhi(i), .zhi(j)], name: p.joined() + "冲")) }
            if let h = G.liuhe.first(where: { Set($0.pair) == Set([a, b]) && a != b }) {
                out.append(PillarRel(kind: .liuhe, cells: [.zhi(i), .zhi(j)], name: h.pair.joined() + "合" + (h.hua.map { "化" + $0 } ?? "")))
            }
            if let p = G.liuhai.first(where: { Set($0) == Set([a, b]) && a != b }) { out.append(PillarRel(kind: .hai, cells: [.zhi(i), .zhi(j)], name: p.joined() + "害")) }
            if let ar = G.xingArrows.first(where: { $0.from == a && $0.to == b }) { out.append(PillarRel(kind: .xing, cells: [.zhi(i), .zhi(j)], name: ar.from + "刑" + ar.to)) }
            if let ar = G.xingArrows.first(where: { $0.from == b && $0.to == a }) { out.append(PillarRel(kind: .xing, cells: [.zhi(j), .zhi(i)], name: ar.from + "刑" + ar.to)) }
            if a == b, G.xing.first(where: { $0.isSelf })?.zhi.contains(a) == true { out.append(PillarRel(kind: .xing, cells: [.zhi(i), .zhi(j)], name: a + a + "自刑")) }
            let ga = gans[i], gb = gans[j]
            if let h = G.ganHe.first(where: { Set($0.pair) == Set([ga, gb]) && ga != gb }) {
                out.append(PillarRel(kind: .ganhe, cells: [.gan(i), .gan(j)], name: h.pair.joined() + "合化" + h.hua))
            }
        }
        // 三合、三会:三支俱全(大运那一步须是其中一支)
        func triples(_ groups: [(zhi: [String], name: String)], _ kind: PillarRel.Kind) {
            for g in groups {
                var cells: [PillarCell] = []
                for z in g.zhi {
                    guard let k = (0..<n).first(where: { zhis[$0] == z }) else { cells = []; break }
                    cells.append(.zhi(k))
                }
                guard cells.count == 3 else { continue }
                out.append(PillarRel(kind: kind, cells: cells, name: g.zhi.joined() + g.name))
            }
        }
        // 原局:各支取第一次出现处;大运:那一步的支优先算它
        if dayun {
            for g in G.sanhe where g.zhi.contains(zhis[4]) {
                let others = g.zhi.filter { $0 != zhis[4] }
                let cs = others.compactMap { z in (0..<4).first { zhis[$0] == z }.map { PillarCell.zhi($0) } }
                if cs.count == 2 { out.append(PillarRel(kind: .sanhe, cells: [.zhi(4)] + cs, name: g.zhi.joined() + g.ju + "局")) }
            }
            for g in G.sanhui where g.zhi.contains(zhis[4]) {
                let others = g.zhi.filter { $0 != zhis[4] }
                let cs = others.compactMap { z in (0..<4).first { zhis[$0] == z }.map { PillarCell.zhi($0) } }
                if cs.count == 2 { out.append(PillarRel(kind: .sanhui, cells: [.zhi(4)] + cs, name: g.zhi.joined() + g.fang + "方")) }
            }
        } else {
            triples(G.sanhe.map { ($0.zhi, $0.ju + "局") }, .sanhe)
            triples(G.sanhui.map { ($0.zhi, $0.fang + "方") }, .sanhui)
        }
        return out
    }

    /// 通根:天干在某支的藏干里有同五行之干(天干 → 那一个藏干)。原局四柱之间,日干也算。
    static func tongen(_ chart: G.Chart) -> [PillarRel] {
        var out: [PillarRel] = []
        for (i, p) in chart.pillars.enumerated() {
            for (j, q) in chart.pillars.enumerated() {
                for (k, cg) in q.cangGan.enumerated() where cg.wuxing == p.gan.wuxing {
                    out.append(PillarRel(kind: .tongen, cells: [.gan(i), .cang(j, k)], name: p.gan.char + "通根" + q.zhi.char))
                }
            }
        }
        return out
    }

    /// 透干:某支的藏干在年、月、时干上出现(日干是「我」,不算透;同《子平真诠》取格的透干)。
    static func tou(_ chart: G.Chart) -> [PillarRel] {
        var out: [PillarRel] = []
        for (j, q) in chart.pillars.enumerated() {
            for (k, cg) in q.cangGan.enumerated() {
                for (i, p) in chart.pillars.enumerated() where i != 2 && p.gan.char == cg.char {
                    out.append(PillarRel(kind: .tou, cells: [.gan(i), .cang(j, k)], name: q.zhi.char + "中" + cg.char + "透"))
                }
            }
        }
        return out
    }

    /// 原局全部可画的关系(冲合刑害、三合三会、五合、通根)。
    static func all(_ chart: G.Chart) -> [PillarRel] {
        relations(chart.pillars.map(\.ganzhi)) + tongen(chart)
    }

    /// 大运一步与原局:冲合刑害、与原局两支凑成三合三会、天干五合。
    static func withDayun(_ chart: G.Chart, _ gz: String) -> [PillarRel] {
        guard G.isValidGanZhi(gz) else { return [] }
        return relations(chart.pillars.map(\.ganzhi) + [gz], dayun: true)
    }

    // MARK: 五行计数

    /// 藏干分一支的份量:本气、中气、余气按 3 : 2 : 1(同藏干柱的段长,只示主次,不是哪一家的分数)。
    static let cangWeights: [Double] = [3, 2, 1]

    /// 五行计数:天干各 1;地支不计藏干时按本支五行各 1,计藏干时一支的 1 按 3 : 2 : 1 分给它的藏干。
    static func count(_ chart: G.Chart, cang: Bool) -> [String: Double] {
        var out = Dictionary(uniqueKeysWithValues: G.wuxing.map { ($0, 0.0) })
        for p in chart.pillars {
            out[p.gan.wuxing, default: 0] += 1
            if cang {
                let ws = p.cangGan.indices.map { cangWeights[$0] }
                let sum = ws.reduce(0, +)
                for (k, cg) in p.cangGan.enumerated() { out[cg.wuxing, default: 0] += ws[k] / sum }
            } else {
                out[p.zhi.wuxing, default: 0] += 1
            }
        }
        return out
    }

    // MARK: 旬空

    /// 日柱、年柱所在旬的旬空(两种看法都摆出来:多数书以日柱论,也有以年柱论的)。
    static func kong(_ chart: G.Chart) -> (day: [String], year: [String]) {
        (G.xunKong(chart.pillars[2].ganzhi) ?? [], G.xunKong(chart.pillars[0].ganzhi) ?? [])
    }
}

// MARK: 评语里的关系词

/// 一条关系说法(与盘无关的那一层):key 与夹具同形——sanhe:巳酉丑 · sanhui:寅卯辰 · liuhe:巳申 · banhe:巳丑 · chong:子午 ·
/// xing:寅巳(谁刑谁)· hai:寅巳 · ganhe:甲己 · tou:丙 · gen:己>丑(干>所指之支,可无;干记 ? 表示前文找不到、盘上按日干)。
struct PillarPhrase: Hashable {
    let kind: PillarRel.Kind
    /// 成员字(三支、两支、两干;透:一干;通根:干 + 所指之支)。
    let chars: [String]
    /// 通根:天干(? = 前文找不到)。
    var gan: String? = nil
    /// 在原文里的 UTF-16 范围。
    let range: NSRange
    /// 原文里这几个字。
    let text: String

    var key: String {
        switch kind {
        case .tou: return "tou:" + chars.joined()
        case .tongen: return "gen:" + (gan ?? "?") + ">" + chars.joined()
        default: return kind.rawValue + ":" + chars.joined()
        }
    }
}

enum PillarPhrases {
    typealias G = GanzhiRules
    private static func isZ(_ c: String) -> Bool { G.isZhi(c) }
    private static func isG(_ c: String) -> Bool { G.isGan(c) }
    private static func isW(_ c: String) -> Bool { G.wuxing.contains(c) }
    private static func same(_ p: [String], _ a: String, _ b: String) -> Bool { (p[0] == a && p[1] == b) || (p[0] == b && p[1] == a) }
    private static let selfXing = G.xing.first { $0.isSelf }?.zhi ?? []

    /// 一段文字里的关系说法(自左而右、不重叠;每处先认三支,再认两支 + 冲合刑害、两干合、通根、透)。skip 里的范围不扫。
    static func parse(_ text: String, skip: [NSRange] = []) -> [PillarPhrase] {
        // 按「字」走(扩展区字占两个 UTF-16),记下每个字的 UTF-16 起点
        let cs = text.map(String.init)
        var off = [Int](repeating: 0, count: cs.count + 1)
        for (i, c) in cs.enumerated() { off[i + 1] = off[i] + (c as NSString).length }
        var blocked = IndexSet()
        for r in skip where r.location != NSNotFound { blocked.insert(integersIn: r.location..<NSMaxRange(r)) }
        func at(_ k: Int) -> String { k >= 0 && k < cs.count ? cs[k] : "" }
        var out: [PillarPhrase] = []
        var i = 0
        while i < cs.count {
            if blocked.contains(off[i]) { i += 1; continue }
            var hit: (len: Int, kind: PillarRel.Kind, chars: [String], gan: String?)? = nil
            // 1. 三支成局 / 成方;前后紧挨着还有地支的是一长串列举,不算
            if isZ(at(i)), isZ(at(i + 1)), isZ(at(i + 2)), !isZ(at(i - 1)), !isZ(at(i + 3)) {
                let tri = [at(i), at(i + 1), at(i + 2)]
                if Set(tri).count == 3 {
                    let sh = G.sanhe.first { Set($0.zhi) == Set(tri) }
                    let sv = G.sanhui.first { Set($0.zhi) == Set(tri) }
                    if sh != nil || sv != nil {
                        var n = 3
                        if at(i + n) == "三", ["合", "会"].contains(at(i + n + 1)) { n += 2 }
                        else if ["会", "合", "全"].contains(at(i + n)) { n += 1 }
                        if isW(at(i + n)) { n += 1 }
                        if ["局", "方"].contains(at(i + n)) { n += 1 }
                        hit = sh.map { (n, .sanhe, $0.zhi, nil) } ?? (n, .sanhui, sv!.zhi, nil)
                    }
                }
            }
            // 2. 两支 + 冲 / 合 / 刑 / 害
            if hit == nil, isZ(at(i)) {
                let a = at(i)
                var b: String?, rel: String?, n = 0, half = false
                let relWords = ["冲", "合", "刑", "害"]
                if isZ(at(i + 1)) {
                    b = at(i + 1)
                    var k = i + 2
                    if at(k) == "半", ["合", "会"].contains(at(k + 1)) { rel = "合"; half = true; n = k + 2 - i }
                    else {
                        if at(k) == "相" { k += 1 }
                        if relWords.contains(at(k)) { rel = at(k); n = k + 1 - i }
                    }
                } else if relWords.contains(at(i + 1)), isZ(at(i + 2)) {
                    rel = at(i + 1); b = at(i + 2); n = 3
                } else if at(i + 1) == "与", isZ(at(i + 2)) {
                    b = at(i + 2)
                    var k = i + 3
                    if at(k) == "相" { k += 1 }
                    if relWords.contains(at(k)) { rel = at(k); n = k + 1 - i }
                }
                if let rel, let b {
                    switch rel {
                    case "冲": if let p = G.liuchong.first(where: { same($0, a, b) }) { hit = (n, .chong, p, nil) }
                    case "害": if let p = G.liuhai.first(where: { same($0, a, b) }) { hit = (n, .hai, p, nil) }
                    case "刑":
                        if let ar = G.xingArrows.first(where: { $0.from == a && $0.to == b }) ?? G.xingArrows.first(where: { $0.from == b && $0.to == a }) {
                            hit = (n, .xing, [ar.from, ar.to], nil)
                        } else if a == b, selfXing.contains(a) { hit = (n, .xing, [a, a], nil) }
                    default:
                        if !half, let h = G.liuhe.first(where: { same($0.pair, a, b) }) { hit = (n, .liuhe, h.pair, nil) }
                        else if a != b, let g = G.sanhe.first(where: { $0.zhi.contains(a) && $0.zhi.contains(b) }) {
                            hit = (n, .banhe, g.zhi.filter { $0 == a || $0 == b }, nil)
                        }
                    }
                }
            }
            // 3. 天干五合
            if hit == nil, isG(at(i)) {
                let a = at(i)
                var b: String?, n = 0
                if isG(at(i + 1)) {
                    var k = i + 2
                    if at(k) == "相" { k += 1 }
                    if at(k) == "合" { b = at(i + 1); n = k + 1 - i }
                } else if at(i + 1) == "合", isG(at(i + 2)) { b = at(i + 2); n = 3 }
                else if at(i + 1) == "与", isG(at(i + 2)) {
                    var k = i + 3
                    if at(k) == "相" { k += 1 }
                    if at(k) == "合" { b = at(i + 2); n = k + 1 - i }
                }
                if let b, let h = G.ganHe.first(where: { same($0.pair, a, b) }) { hit = (n, .ganhe, h.pair, nil) }
            }
            // 4. 通根(干在前)
            if hit == nil, isG(at(i)) {
                var k = i + 1
                if isW(at(k)) { k += 1 }
                if ["通根", "有根", "得根"].contains(at(k) + at(k + 1)) {
                    k += 2
                    if ["于", "在"].contains(at(k)) { k += 1 }
                    var zs: [String] = []
                    while isZ(at(k)), zs.count < 2 { zs.append(at(k)); k += 1 }
                    hit = (k - i, .tongen, zs, at(i))
                }
            }
            // 5. 透(干在前:甲透 · 丙火透 · 透出)
            if hit == nil, isG(at(i)) {
                var k = i + 1
                if isW(at(k)) { k += 1 }
                if at(k) == "透" {
                    k += 1
                    if at(k) == "出" { k += 1 }
                    hit = (k - i, .tou, [at(i)], nil)
                }
            }
            // 6. 透在前:透丙 · 透出辛
            if hit == nil, at(i) == "透" {
                var k = i + 1
                if at(k) == "出" { k += 1 }
                if isG(at(k)) { hit = (k + 1 - i, .tou, [at(k)], nil) }
            }
            // 7. 通根在前:往前 10 字内最近的一个天干(没有记 ?,盘上按日干)
            if hit == nil, at(i) + at(i + 1) == "通根" {
                var k = i + 2
                if ["于", "在"].contains(at(k)) { k += 1 }
                var zs: [String] = []
                while isZ(at(k)), zs.count < 2 { zs.append(at(k)); k += 1 }
                if !zs.isEmpty {
                    let g = stride(from: i - 1, through: max(0, i - 10), by: -1).map(at).first(where: isG) ?? "?"
                    hit = (k - i, .tongen, zs, g)
                }
            }
            if let h = hit, !blocked.intersects(integersIn: off[i]..<off[i + h.len]) {
                let r = NSRange(location: off[i], length: off[i + h.len] - off[i])
                out.append(PillarPhrase(kind: h.kind, chars: h.chars, gan: h.gan, range: r, text: cs[i..<(i + h.len)].joined()))
                i += h.len
            } else { i += 1 }
        }
        return out
    }

    /// 一条说法落到这一盘上:画哪几条关系、亮哪几格、原局缺哪几个字(说的是运、岁或别的命)。
    struct Placed: Equatable {
        var rels: [PillarRel]
        var cells: [PillarCell]
        var missing: [String]
    }

    static func place(_ p: PillarPhrase, in chart: G.Chart) -> Placed {
        let ps = chart.pillars
        let gans = ps.map(\.gan.char), zhis = ps.map(\.zhi.char)
        func zi(_ z: String) -> [Int] { zhis.indices.filter { zhis[$0] == z } }
        func gi(_ g: String) -> [Int] { gans.indices.filter { gans[$0] == g } }
        switch p.kind {
        case .tou:
            let g = p.chars[0]
            let gc = gi(g).filter { $0 != 2 }
            let cc: [PillarCell] = ps.indices.flatMap { j in ps[j].cangGan.indices.filter { ps[j].cangGan[$0].char == g }.map { PillarCell.cang(j, $0) } }
            let rels = PillarRelations.tou(chart).filter { r in gc.contains { .gan($0) == r.cells[0] } }
            return Placed(rels: rels, cells: PillarLight.order(gc.map { .gan($0) } + cc), missing: gi(g).isEmpty ? [g] : [])
        case .tongen:
            let g0 = (p.gan == nil || p.gan == "?") ? chart.dayGan : p.gan!
            let gc = gi(g0)
            var rels = PillarRelations.tongen(chart).filter { r in gc.contains { .gan($0) == r.cells[0] } }
            if !p.chars.isEmpty { rels = rels.filter { r in if case .cang(let j, _) = r.cells[1] { return p.chars.contains(zhis[j]) }; return false } }
            let miss = (gc.isEmpty ? [g0] : []) + p.chars.filter { zi($0).isEmpty }
            // 盘上这干在所指的支里没有同类(多半是前文的干没认出来、按日干兜底了):亮干与那几支,不画线
            let cells = rels.isEmpty ? gc.map { PillarCell.gan($0) } + p.chars.flatMap(zi).map { PillarCell.zhi($0) } : Array(Set(rels.flatMap(\.cells)))
            return Placed(rels: rels, cells: PillarLight.order(cells), missing: miss)
        case .ganhe:
            let a = gi(p.chars[0]), b = gi(p.chars[1])
            let rels = a.flatMap { i in b.map { j in PillarRel(kind: .ganhe, cells: [.gan(min(i, j)), .gan(max(i, j))], name: p.chars.joined() + "合") } }
            return Placed(rels: rels, cells: PillarLight.order((a + b).map { .gan($0) }), missing: p.chars.filter { gi($0).isEmpty })
        case .sanhe, .sanhui:
            let idx = p.chars.map(zi)
            let present = idx.flatMap { $0 }.map { PillarCell.zhi($0) }
            let miss = zip(p.chars, idx).filter { $0.1.isEmpty }.map(\.0)
            let rels = miss.isEmpty ? [PillarRel(kind: p.kind, cells: idx.map { .zhi($0[0]) }, name: p.text)] : []
            return Placed(rels: rels, cells: PillarLight.order(present), missing: miss)
        default:
            // 两支:冲、合、半合、刑、害
            let a = zi(p.chars[0]), b = zi(p.chars[1])
            var rels: [PillarRel] = []
            if p.chars[0] == p.chars[1] {
                if a.count >= 2 { rels = [PillarRel(kind: p.kind, cells: [.zhi(a[0]), .zhi(a[1])], name: p.text)] }
                return Placed(rels: rels, cells: a.map { .zhi($0) }, missing: a.count >= 2 ? [] : [p.chars[0]])
            }
            for i in a { for j in b { rels.append(PillarRel(kind: p.kind, cells: [.zhi(i), .zhi(j)], name: p.text)) } }
            return Placed(rels: rels, cells: PillarLight.order((a + b).map { .zhi($0) }), missing: p.chars.filter { zi($0).isEmpty })
        }
    }
}
