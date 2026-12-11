import Foundation

// 命例盘的数据(规格 docs/desk-reading-spec.md §6.2「命例盘」、§6.3 第 2 条):读法包里 kind == case 的四柱排成一张盘,
// 盘下是书里紧跟着它的评语。全由干支规则引擎(GanzhiRules)算——四柱、藏干、十神、五行、纳音;
// **只排结构**:这里的固定文字只陈述规则(「金克木，同为阳，所以是七杀」),不出吉凶、强弱、格局成败的判断,不替命主下断语。
// 界面在 Reader/PillarViews.swift。

/// 盘上的一格:天干、地支,或地支里的第几个藏干。柱的下标 0 = 年 … 3 = 时。
enum PillarCell: Hashable {
    case gan(Int), zhi(Int), cang(Int, Int)
}

/// 一处命例:读法包里的落点 + 引擎排出来的盘。
struct PillarCase {
    let spot: StudyPack.PillarSpot
    let chart: GanzhiRules.Chart

    /// 只认 kind == case、四柱合法的;泛举的干支(generic)不出盘。
    init?(_ spot: StudyPack.PillarSpot) {
        guard spot.kind == "case", let c = GanzhiRules.analyze(spot.pillars, dayun: (spot.dayun ?? []).filter(GanzhiRules.isValidGanZhi)) else { return nil }
        self.spot = spot
        chart = c
    }

    static let pillarLabels = ["年柱", "月柱", "日柱", "时柱"]

    /// 大运一步:干支 + 它的天干对日主的十神。原书所列,原样照排(不推起运岁数)。
    struct DayunStep: Hashable { let ganzhi: String; let shishen: String }
    var dayun: [DayunStep] {
        chart.dayun.compactMap { gz in
            guard let g = gz.first.map(String.init), let s = GanzhiRules.shishen(day: chart.dayGan, other: g) else { return nil }
            return DayunStep(ganzhi: gz, shishen: s)
        }
    }

    // MARK: 格的名字与读法

    /// 「年干庚」「月支酉」「日支子中藏癸」(读屏报亮起的格用)。
    func cellName(_ c: PillarCell) -> String {
        let ps = chart.pillars
        switch c {
        case .gan(let i): return GanzhiRules.pillarNames[i] + "干" + ps[i].gan.char
        case .zhi(let i): return GanzhiRules.pillarNames[i] + "支" + ps[i].zhi.char
        case .cang(let i, let j): return GanzhiRules.pillarNames[i] + "支" + ps[i].zhi.char + "中藏" + (ps[i].cangGan[safe: j]?.char ?? "")
        }
    }

    /// 读屏按柱读:「年柱：庚午。天干庚，金，七杀；地支午，火，藏丁、己。纳音路旁土。」
    func spoken(pillar i: Int) -> String {
        let p = chart.pillars[i]
        return Self.pillarLabels[i] + FW.colon + p.ganzhi + "。天干" + p.gan.char + FW.comma + p.gan.wuxing + FW.comma + p.gan.shishen
            + FW.semi + "地支" + p.zhi.char + FW.comma + p.zhi.wuxing + FW.comma + "藏" + p.cangGan.map(\.char).joined(separator: FW.dun) + "。纳音" + p.nayin + "。"
    }

    /// 读屏报亮起的格:「亮起：月干乙、时干乙」。
    func litAnnouncement(_ cells: [PillarCell]) -> String {
        "亮起" + FW.colon + cells.map(cellName).joined(separator: FW.dun)
    }

    // MARK: 这一格是怎么来的(长按一格;全由引擎给,句式只陈述规则)

    struct Explain: Equatable {
        var text: String
        /// 说明里提到、可以去看概念卡的词(按先后;组包里有没有由调用处查)。
        var terms: [String]
    }

    func explain(_ c: PillarCell) -> Explain? {
        let ps = chart.pillars
        let day = chart.dayGan, dw = chart.dayWuxing
        switch c {
        case .gan(let i):
            guard let p = ps[safe: i] else { return nil }
            if i == 2 {
                return Explain(text: "\(day)\(FW.colon)\(dw)\(FW.comma)\(p.gan.yinyang)。这一柱的天干就是日主\(FW.comma)盘上别的干的十神都以它为「我」来推。", terms: ["日主", "十神"])
            }
            guard let why = Self.why(day: day, other: p.gan.char) else { return nil }
            return Explain(text: "\(p.gan.char)\(FW.colon)\(p.gan.wuxing)。" + why, terms: [p.gan.shishen, "十神"])
        case .zhi(let i):
            guard let p = ps[safe: i] else { return nil }
            return Explain(text: "\(p.zhi.char)\(FW.colon)\(p.zhi.wuxing)。" + Self.cangLine(p.zhi.char, p.cangGan.map(\.char)), terms: ["地支", "藏干"])
        case .cang(let i, let j):
            guard let p = ps[safe: i], let cg = p.cangGan[safe: j], let role = GanzhiRules.cangGanRoles[safe: j],
                  let why = Self.why(day: day, other: cg.char) else { return nil }
            return Explain(text: "\(cg.char)\(FW.colon)藏在\(p.zhi.char)里\(FW.comma)是\(role)。\(cg.char)属\(cg.wuxing)\(FW.semi)" + why, terms: ["藏干", cg.shishen, "十神"])
        }
    }

    /// 「午里藏丁、己：丁是本气，己是中气。」「子里只藏癸，是本气。」
    static func cangLine(_ z: String, _ cs: [String]) -> String {
        if cs.count == 1 { return "\(z)里只藏\(cs[0])\(FW.comma)是本气。" }
        let roles = cs.enumerated().map { "\($0.element)是\(GanzhiRules.cangGanRoles[$0.offset])" }.joined(separator: FW.comma)
        return "\(z)里藏" + cs.joined(separator: FW.dun) + FW.colon + roles + "。"
    }

    /// 某干对日干的十神是怎么推出来的:「日主甲属木，金克木，同为阳，所以是七杀。」
    static func why(day: String, other o: String) -> String? {
        guard let dw = GanzhiRules.ganWuxing(day), let ow = GanzhiRules.ganWuxing(o), let r = GanzhiRules.relation(dw, ow),
              let ss = GanzhiRules.shishen(day: day, other: o), let dy = GanzhiRules.yinYang(day), let oy = GanzhiRules.yinYang(o) else { return nil }
        let rel: String
        switch r {
        case .同: rel = "也属\(dw)\(FW.comma)同类"
        case .生: rel = "属\(dw)\(FW.comma)\(dw)生\(ow)"
        case .克: rel = "属\(dw)\(FW.comma)\(dw)克\(ow)"
        case .被生: rel = "属\(dw)\(FW.comma)\(ow)生\(dw)"
        case .被克: rel = "属\(dw)\(FW.comma)\(ow)克\(dw)"
        }
        let yy = dy == oy ? "同为\(dy)" : "一阴一阳"
        return "日主\(day)\(rel)\(FW.comma)\(yy)\(FW.comma)所以是\(ss)。"
    }
}

/// 全角标点(工具链可能把字面量里的全角逗号、冒号、分号静默转成半角,一律走转义)。
enum FW {
    static let comma = "\u{FF0C}", colon = "\u{FF1A}", semi = "\u{FF1B}", dun = "\u{3001}", period = "\u{3002}"
    /// 整句中文里的半角 , ; : ( ) 换成全角(照搬站内、为与站内逐字对拍而留半角的那几句,显示时用)。
    static func zh(_ s: String) -> String {
        var o = ""; o.reserveCapacity(s.count)
        for c in s {
            switch c {
            case ",": o += comma
            case ";": o += semi
            case ":": o += colon
            case "(": o += "\u{FF08}"
            case ")": o += "\u{FF09}"
            default: o.append(c)
            }
        }
        return o
    }
}

// MARK: 评语里的字 → 盘上亮哪几格

enum PillarLight {
    /// 十神名与别称 → 十神(站内引擎的名字)。七杀又称偏官、七煞;偏印又称枭神。
    static let shishenTerms: [String: [String]] = {
        var m: [String: [String]] = [:]
        for n in GanzhiRules.shishenNames { m[n] = [n] }
        m["偏官"] = ["七杀"]; m["七煞"] = ["七杀"]; m["枭神"] = ["偏印"]
        // 统称
        m["比劫"] = ["比肩", "劫财"]; m["食伤"] = ["食神", "伤官"]; m["财"] = ["偏财", "正财"]
        m["官杀"] = ["正官", "七杀"]; m["印"] = ["偏印", "正印"]; m["印绶"] = ["偏印", "正印"]
        return m
    }()
    /// 位置词。
    static let placeTerms: [String: PillarCell] = {
        var m: [String: PillarCell] = ["日主": .gan(2), "日元": .gan(2), "日干": .gan(2), "月令": .zhi(1), "提纲": .zhi(1)]
        for (i, n) in GanzhiRules.pillarNames.enumerated() {
            m[n + "干"] = .gan(i)
            m[n + "支"] = .zhi(i)
        }
        return m
    }()

    /// 单个干支字常在别的词里,不是干支(「自己」「未必」「君子」「时辰」……):这些词里的那个字不做成可点。
    static let notGanzhi: [String] = [
        "自己", "知己", "克己", "己身", "一己", "利己", "舍己", "异己", "律己",
        "未必", "未能", "未尝", "未有", "未免", "未然", "未见", "未可", "未足", "未曾", "未知", "未始", "未及", "未几", "未得", "未经", "未至", "未几", "未闻", "未遂", "未详", "未敢", "未为", "未是", "未当",
        "君子", "孔子", "夫子", "子孙", "妻子", "女子", "男子", "小子", "弟子", "天子", "公子", "子女", "之子", "诸子", "子息", "子弟", "孝子", "父子", "母子", "生子", "无子", "有子", "其子", "庄子", "孟子", "朱子", "子曰", "子贵",
        "时辰", "星辰", "生辰", "人丁", "丁忧", "辛苦", "辛勤", "辛酸", "科甲", "甲第", "申明", "申饬",
    ]

    /// 一个词在这张盘上亮哪几格(按柱、按天干 → 地支 → 藏干的次序)。对不上任何一格的返回空。
    static func cells(_ term: String, in chart: GanzhiRules.Chart) -> [PillarCell] {
        var out: [PillarCell] = []
        let ps = chart.pillars
        if let c = placeTerms[term] { return [c] }
        if let names = shishenTerms[term] {
            for (i, p) in ps.enumerated() where i != 2 && names.contains(p.gan.shishen) { out.append(.gan(i)) }
            for (i, p) in ps.enumerated() { for (j, cg) in p.cangGan.enumerated() where names.contains(cg.shishen) { out.append(.cang(i, j)) } }
            return order(out)
        }
        if GanzhiRules.isGan(term) {
            for (i, p) in ps.enumerated() where p.gan.char == term { out.append(.gan(i)) }
            for (i, p) in ps.enumerated() { for (j, cg) in p.cangGan.enumerated() where cg.char == term { out.append(.cang(i, j)) } }
            return order(out)
        }
        if GanzhiRules.isZhi(term) {
            for (i, p) in ps.enumerated() where p.zhi.char == term { out.append(.zhi(i)) }
        }
        return out
    }

    /// 柱序在前,同一柱里天干、地支、藏干。
    static func order(_ cs: [PillarCell]) -> [PillarCell] {
        func key(_ c: PillarCell) -> (Int, Int, Int) {
            switch c {
            case .gan(let i): return (i, 0, 0)
            case .zhi(let i): return (i, 1, 0)
            case .cang(let i, let j): return (i, 2, j)
            }
        }
        return cs.sorted { key($0) < key($1) }
    }

    /// 可点的词,长的在前(「七杀」先于「七」、「印绶」先于「印」、「日主」先于「日」)。
    private static let multi: [String] = (Array(shishenTerms.keys) + Array(placeTerms.keys)).filter { $0.count >= 2 }.sorted { $0.count > $1.count }
    private static let single: Set<String> = Set(GanzhiRules.gan + GanzhiRules.zhi + shishenTerms.keys.filter { $0.count == 1 })

    struct Token: Equatable {
        /// 在原文里的 utf16 范围。
        let range: NSRange
        let term: String
        let cells: [PillarCell]
    }

    /// 一段文字里可点的词:十神名、统称、位置词、单个干支字;对不上任何一格的不算;skip 里的范围(四柱那一串、大运)不扫。
    static func tokens(_ text: String, chart: GanzhiRules.Chart, skip: [NSRange] = []) -> [Token] {
        let ns = text as NSString
        var out: [Token] = []
        var blocked = IndexSet()
        for r in skip where r.location != NSNotFound { blocked.insert(integersIn: r.location..<NSMaxRange(r)) }
        // 「自己」「君子」里的己、子
        for w in notGanzhi {
            var from = 0
            while from < ns.length {
                let r = ns.range(of: w, options: [], range: NSRange(location: from, length: ns.length - from))
                guard r.location != NSNotFound else { break }
                for k in r.location..<NSMaxRange(r) where GanzhiRules.isGan(ns.substring(with: NSRange(location: k, length: 1))) || GanzhiRules.isZhi(ns.substring(with: NSRange(location: k, length: 1))) {
                    blocked.insert(k)
                }
                from = NSMaxRange(r)
            }
        }
        var i = 0
        while i < ns.length {
            if blocked.contains(i) { i += 1; continue }
            var hit: (String, Int)?
            for w in multi {
                let l = (w as NSString).length
                guard i + l <= ns.length, ns.substring(with: NSRange(location: i, length: l)) == w,
                      !blocked.intersects(integersIn: i..<(i + l)) else { continue }
                hit = (w, l); break
            }
            if hit == nil {
                let c = ns.substring(with: NSRange(location: i, length: 1))
                if single.contains(c) { hit = (c, 1) }
            }
            if let h = hit {
                let (w, l) = h
                let cs = cells(w, in: chart)
                if !cs.isEmpty { out.append(Token(range: NSRange(location: i, length: l), term: w, cells: cs)) }
                i += l
            } else { i += 1 }
        }
        return out
    }
}

// MARK: 盘下的原文

/// 盘下的一块原文:哪一段、给人看的字(可能截过)、四柱那一串加重的范围、不扫可点字的范围。
struct PillarQuote: Equatable {
    let seg: Int
    let text: String
    /// 四柱那一串(只在四柱所在那一段有)。
    let bold: NSRange?
    /// 四柱与紧跟的大运:不做可点的字。
    let skip: [NSRange]
    /// 「去那里」落到哪几个字(四柱那一段落到四柱;后面的评语段落段首)。
    let k: String?
}

enum PillarQuotes {
    /// 截到约这么多字。
    static let cap = 300
    /// 四柱前面往回带多少字的上文(「又如董中堂造，」),到最近的句读为止。
    static let lead = 60

    /// 四柱所在那一段 + 紧跟的评语:同一段里四柱后面的文字(到同段下一处命例为止);那一段只有四柱(滴天髓的命例段)的,
    /// 取后面紧跟的一两段(到下一处命例或章末为止,至多两段;大运另占一段的跳过那串干支)。
    /// spots:这本书的全部四柱落点(找「下一处」用);text:段下标 → 原文,章外 nil。
    static func quotes(_ s: StudyPack.PillarSpot, spots: [StudyPack.PillarSpot], text: (Int) -> String?) -> [PillarQuote] {
        guard let t = text(s.seg) else { return [] }
        let ns = t as NSString
        guard let raw = rawRange(s, ns) else { return [PillarQuote(seg: s.seg, text: clip(t), bold: nil, skip: [], k: nil)] }
        let dayEnd = dayunEnd(ns, from: NSMaxRange(raw), dayun: s.dayunSeg == nil ? (s.dayun ?? []) : [])
        let cases = spots.filter { $0.ch == s.ch && $0.kind == "case" }
        // 同段里连着并举的几处命例(「如甲寅、庚午、乙卯、戊寅，乙未、壬午、甲子、丙寅，二命比肩」):中间只隔标点的算一串,
        // 评语取这一串后面的话;别的那几处也不做成可点
        let here = cases.filter { $0.seg == s.seg }.compactMap { c in rawRange(c, ns).map { ($0, c) } }.sorted { $0.0.location < $1.0.location }
        var tail = dayEnd
        var skips = [NSRange(location: raw.location, length: dayEnd - raw.location)]
        var nextHere = here.first { $0.0.location > raw.location }?.0.location ?? ns.length
        while nextHere < ns.length, nextHere >= tail, han(ns.substring(with: NSRange(location: tail, length: nextHere - tail))) == 0,
              let (r2, c2) = here.first(where: { $0.0.location == nextHere }) {
            let d2 = dayunEnd(ns, from: NSMaxRange(r2), dayun: c2.dayunSeg == nil ? (c2.dayun ?? []) : [])
            skips.append(NSRange(location: r2.location, length: d2 - r2.location))
            tail = d2
            nextHere = here.first { $0.0.location > r2.location }?.0.location ?? ns.length
        }
        let commentEnd = max(nextHere, tail)
        let comment = ns.substring(with: NSRange(location: tail, length: commentEnd - tail))
        // 上文:往回到最近的句读(至多 lead 字)
        var start = raw.location
        while start > 0, raw.location - start < lead {
            let c = ns.substring(with: NSRange(location: start - 1, length: 1))
            if "\u{3002}\u{FF1B}\u{FF01}\u{FF1F}\n".contains(c) { break }
            start -= 1
        }
        let cut = start > 0 && !"\u{3002}\u{FF1B}\u{FF01}\u{FF1F}\n".contains(ns.substring(with: NSRange(location: start - 1, length: 1)))
        let hasComment = han(comment) >= 2
        var end = hasComment ? commentEnd : (nextHere < ns.length ? nextHere : ns.length)
        // 停在同段下一处命例前的:退回到它前面最近的句读(「……皆误收格局也。如己未……」不带上那个「如」)
        if end < ns.length {
            var j = end
            while j > tail, end - j < 12 {
                if "\u{3002}\u{FF1B}\u{FF01}\u{FF1F}".contains(ns.substring(with: NSRange(location: j - 1, length: 1))) { end = j; break }
                j -= 1
            }
        }
        var body = ns.substring(with: NSRange(location: start, length: end - start))
        var shift = 0
        if cut { body = "…" + body; shift = 1 }
        let bold = NSRange(location: raw.location - start + shift, length: raw.length)
        let skip = skips.map { NSRange(location: $0.location - start + shift, length: $0.length) }
        var out = [PillarQuote(seg: s.seg, text: clip(body, keep: skip.map(NSMaxRange).max() ?? 0), bold: bold, skip: skip, k: s.raw)]
        guard !hasComment else { return out }
        // 那一段只有四柱:往后取一两段
        var j = s.seg + 1
        while out.count < 3, let u = text(j) {
            let un = u as NSString
            var from = 0
            if j == s.dayunSeg { from = dayunEnd(un, from: 0, dayun: s.dayun ?? []) }
            let nextCase = cases.filter { $0.seg == j }.compactMap { rawRange($0, un)?.location }.filter { $0 >= from }.min()
            let stop = nextCase ?? un.length
            let piece = un.substring(with: NSRange(location: from, length: stop - from))
            let trimmed = piece.trimmingCharacters(in: .whitespacesAndNewlines)
            // 小标题(穷通宝鉴「三月丙火：」)不是评语
            let heading = trimmed.count <= 12 && (trimmed.hasSuffix("\u{FF1A}") || trimmed.hasSuffix(":"))
            if GanzhiRules.caseSeg(piece) != nil || han(piece) < 2 || heading {
                if j == s.dayunSeg && nextCase == nil { j += 1; continue }      // 只是另起一段的大运
                break
            }
            out.append(PillarQuote(seg: j, text: clip(piece.trimmingCharacters(in: .whitespacesAndNewlines)), bold: nil, skip: [], k: nil))
            if nextCase != nil { break }
            j += 1
        }
        return out
    }

    /// 没有紧跟的评语时(穷通宝鉴先论后列四柱):同一章里、四柱所在段之前最近的小标题段(以全角冒号结尾的短段,如「八月丙火：」)。
    /// 返回段下标与去掉冒号的标题;找不到 nil。text:段下标 → 原文,章外 nil。
    static func heading(_ s: StudyPack.PillarSpot, text: (Int) -> String?) -> (seg: Int, title: String)? {
        var j = s.seg - 1
        while j >= 0, let t = text(j) {
            let tr = t.trimmingCharacters(in: .whitespacesAndNewlines)
            if tr.count >= 2, tr.count <= 12, tr.hasSuffix("\u{FF1A}") {
                let title = String(tr.dropLast()).trimmingCharacters(in: .whitespaces)
                if han(title) >= 2 { return (j, title) }
            }
            j -= 1
        }
        return nil
    }

    /// 四柱在原文里的范围:先信 at,对不上再找 raw(找不到 nil)。
    static func rawRange(_ s: StudyPack.PillarSpot, _ ns: NSString) -> NSRange? {
        guard let raw = s.raw, !raw.isEmpty else { return nil }
        let l = (raw as NSString).length
        if let a = s.at, a >= 0, a + l <= ns.length, ns.substring(with: NSRange(location: a, length: l)) == raw { return NSRange(location: a, length: l) }
        let r = ns.range(of: raw)
        return r.location == NSNotFound ? nil : r
    }

    /// 从 from 起跳过紧跟的大运那一串(分隔符与原书所列的干支,按次序对上几个算几个),返回其后的位置。
    static func dayunEnd(_ ns: NSString, from: Int, dayun: [String]) -> Int {
        guard !dayun.isEmpty else { return from }
        var i = from, k = 0, last = from
        let seps = " \u{3000}\u{3001},\u{FF0C}。:\u{FF1A}\n\t"
        while i < ns.length, k < dayun.count {
            let c = ns.substring(with: NSRange(location: i, length: 1))
            if seps.contains(c) { i += 1; continue }
            guard i + 2 <= ns.length, ns.substring(with: NSRange(location: i, length: 2)) == dayun[k] else { break }
            i += 2; k += 1; last = i
        }
        return k == 0 ? from : last
    }

    /// 汉字个数(判「有没有评语」)。
    static func han(_ s: String) -> Int { s.unicodeScalars.filter { (0x4E00...0x9FFF).contains($0.value) || (0x3400...0x4DBF).contains($0.value) || $0.value >= 0x20000 }.count }

    /// 截到约 cap 字,给「…」;keep 之前的不截(四柱与大运一定留着)。
    static func clip(_ s: String, keep: Int = 0) -> String {
        guard s.count > cap else { return s }
        let ns = s as NSString
        let limit = max(cap, min(keep + 40, ns.length))
        var n = 0, i = 0
        for ch in s {
            if n >= limit { break }
            i += (String(ch) as NSString).length
            n += 1
        }
        return i < ns.length ? ns.substring(to: i) + "…" : s
    }
}

extension StudyPack {
    /// 这本书的第 i 处四柱是命例(kind case)就排成盘。
    func pillarCase(_ i: Int) -> PillarCase? { pillars[safe: i].flatMap(PillarCase.init) }
    /// 某一章里的各处命例(全书下标,按段、按位置)。
    func casePillars(ch: Int) -> [Int] {
        pillars.indices.filter { pillars[$0].ch == ch && pillars[$0].kind == "case" }
            .sorted { (pillars[$0].seg, pillars[$0].at ?? 0) < (pillars[$1].seg, pillars[$1].at ?? 0) }
    }
    /// 一处落点(概念卡的「一个例」)落在哪一处命例上:同一段有命例;或它是某个只有四柱的命例段紧跟着的评语段(盘下会排出来的那一两段)。
    func pillarCase(at l: Loc, text: (Int) -> String?) -> Int? {
        guard let seg = l.seg else { return nil }
        let here = casePillars(ch: l.ch)
        if let k = l.k, let i = here.first(where: { pillars[$0].seg == seg && (pillars[$0].raw.map { k.contains($0) || $0.contains(k) } ?? false) }) { return i }
        if let i = here.first(where: { pillars[$0].seg == seg }) { return i }
        for i in here where pillars[i].seg < seg && seg - pillars[i].seg <= 3 {
            let qs = PillarQuotes.quotes(pillars[i], spots: pillars, text: text)
            if qs.dropFirst().contains(where: { $0.seg == seg }) { return i }
        }
        return nil
    }
}
