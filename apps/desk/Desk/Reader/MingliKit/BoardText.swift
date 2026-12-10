import Foundation

// 命例盘 2.0(PillarBoard)各处的字:全由规则拼出,只说「这一格是什么、怎么推来的、与谁有什么关系」,不说好不好。
// 集中在这一处,单测(PillarRelationsTests.testBoardTextNoVerdict)把夹具里的盘逐格、逐条关系扫一遍断语字样。

enum BoardText {
    typealias G = GanzhiRules

    /// 「年支」「日干」;第 5 柱(选中的大运一步)叫「运」。
    static func place(_ c: PillarCell) -> String {
        switch c {
        case .gan(let i): return i < 4 ? G.pillarNames[i] + "干" : "运干"
        case .zhi(let i): return i < 4 ? G.pillarNames[i] + "支" : "运支"
        case .cang(let i, _): return (i < 4 ? G.pillarNames[i] : "运") + "支藏"
        }
    }

    static func char(_ c: PillarCell, chart: G.Chart, yun: String?) -> String {
        func col(_ i: Int) -> String? { i < 4 ? chart.pillars[safe: i]?.ganzhi : yun }
        switch c {
        case .gan(let i): return col(i).map { String($0.prefix(1)) } ?? ""
        case .zhi(let i): return col(i).map { String($0.suffix(1)) } ?? ""
        case .cang(let i, let j): return chart.pillars[safe: i]?.cangGan[safe: j]?.char ?? ""
        }
    }

    // MARK: 一格

    static func cell(_ c: PillarCell, chart: G.Chart, yun: String?, rels: [PillarRel]) -> KitDetailData? {
        let day = chart.dayGan
        var lines: [String] = []
        var concepts: [String] = []
        var title = ""
        switch c {
        case .gan(let i):
            let g = char(c, chart: chart, yun: yun)
            guard G.isGan(g) else { return nil }
            if i == 2 {
                title = "日主 · " + g
                lines.append(WidgetExplain.gan(g, day: day, isDay: true))
                concepts = ["日主", "十神"]
            } else {
                let ss = G.shishen(day: day, other: g) ?? ""
                title = place(c) + g + " · " + ss
                lines.append(WidgetExplain.gan(g, day: day, isDay: false))
                concepts = [ss, "十神"]
            }
        case .zhi(let i):
            let z = char(c, chart: chart, yun: yun)
            guard let cg = G.cangGan(z), let wx = G.zhiWuxing(z) else { return nil }
            title = place(c) + z + " · " + (G.yinYang(z) ?? "") + wx
            let cang: String = cg.enumerated().map { $0.element + "\u{FF08}" + G.cangGanRoles[$0.offset] + FW.comma + (G.shishen(day: day, other: $0.element) ?? "") + "\u{FF09}" }.joined(separator: FW.dun)
            lines.append(z + "里藏" + cang + "。")
            if let cs = G.changsheng(day, z) {
                var l = "日主" + day + "在" + z + "为「**" + cs + "**」\u{FF08}十二长生\u{FF09}"
                if let o = G.changsheng(day, z, rule: .tongShengTongSi), o != cs { l += FW.semi + "另一说\u{FF08}阴阳同生同死\u{FF09}为「" + o + "」" }
                lines.append(l + "。")
            }
            if i < 4 {
                let (dk, yk) = PillarRelations.kong(chart)
                if dk.contains(z) { lines.append(z + "落在日柱" + chart.pillars[2].ganzhi + "所在之旬的旬空" + "\u{FF08}" + dk.joined() + "\u{FF09}。") }
                if yk.contains(z), !dk.contains(z) { lines.append(z + "落在年柱" + chart.pillars[0].ganzhi + "所在之旬的旬空" + "\u{FF08}" + yk.joined() + "\u{FF09}\u{FF0C}按年柱论旬空的书才算它。") }
            }
            concepts = ["地支", "人元", "十二长生"]
        case .cang(let i, let j):
            guard let p = chart.pillars[safe: i], let cg = p.cangGan[safe: j], let role = G.cangGanRoles[safe: j],
                  let why = PillarCase.why(day: day, other: cg.char) else { return nil }
            title = p.zhi.char + "中藏" + cg.char + " · " + cg.shishen
            lines.append(cg.char + FW.colon + "藏在" + p.zhi.char + "里" + FW.comma + "是" + role + "。" + cg.char + "属" + cg.wuxing + FW.semi + why)
            concepts = ["人元", cg.shishen]
        }
        // 这一格牵着的关系(已画在盘上的)
        let mine = rels.filter { $0.cells.contains(c) && $0.kind != .tongen && $0.kind != .tou }
        if !mine.isEmpty { lines.append("盘上与它相关的线" + FW.colon + mine.map(\.name).joined(separator: FW.dun) + "。") }
        if case .gan = c {
            let roots = rels.filter { $0.kind == .tongen && $0.cells.first == c }
            if !roots.isEmpty {
                let zs: [String] = roots.compactMap { r in if case .cang(let j, let k) = r.cells[1] { return chart.pillars[j].zhi.char + "\u{FF08}藏" + (chart.pillars[j].cangGan[safe: k]?.char ?? "") + "\u{FF09}" }; return nil }
                lines.append("同五行的根" + FW.colon + zs.joined(separator: FW.dun) + "。")
            }
        }
        return KitDetailData(title: title, lines: lines, concepts: concepts)
    }

    // MARK: 一条关系

    static func relation(_ r: PillarRel, chart: G.Chart, yun: String?) -> KitDetailData {
        let who: [String] = r.cells.map { c in char(c, chart: chart, yun: yun) + "\u{FF08}" + place(c) + "\u{FF09}" }
        var lines: [String] = []
        var concepts: [String] = []
        switch r.kind {
        case .chong:
            lines.append(who.joined(separator: "与") + FW.colon + "六冲——十二支隔六位、方位正对。"); concepts = ["六冲"]
        case .liuhe:
            let zs = r.cells.map { char($0, chart: chart, yun: yun) }
            let h = G.liuhe.first { Set($0.pair) == Set(zs) }
            lines.append(who.joined(separator: "与") + FW.colon + "六合" + (h?.hua.map { "\u{FF0C}合化" + $0 } ?? "\u{FF08}化与不化诸书不一\u{FF09}") + "。"); concepts = ["六合"]
        case .banhe:
            let zs = r.cells.map { char($0, chart: chart, yun: yun) }
            let g = G.sanhe.first { $0.zhi.contains(zs[0]) && $0.zhi.contains(zs[safe: 1] ?? "") }
            lines.append(who.joined(separator: "与") + FW.colon + "同属" + (g.map { $0.zhi.joined() + $0.ju + "局" } ?? "一局") + "\u{FF0C}三支只见两支\u{FF08}书里叫半合、半会\u{FF09}。"); concepts = ["三合"]
        case .sanhe:
            lines.append(who.joined(separator: "、") + FW.colon + "三合" + FW.comma + "一行的长生、帝旺、墓三支聚齐成局。"); concepts = ["三合"]
        case .sanhui:
            lines.append(who.joined(separator: "、") + FW.colon + "三会" + FW.comma + "同一季的三支聚齐成方。"); concepts = ["三会"]
        case .xing:
            let zs = r.cells.map { char($0, chart: chart, yun: yun) }
            if zs.count == 2, zs[0] == zs[1] { lines.append(who.joined(separator: "与") + FW.colon + "自刑\u{FF08}辰午酉亥四位\u{FF09}。") }
            else { lines.append(who.joined(separator: " → ") + FW.colon + zs.joined(separator: "刑") + "\u{FF08}《三命通会·论三刑》的方向\u{FF09}。") }
            concepts = ["三刑"]
        case .hai:
            lines.append(who.joined(separator: "与") + FW.colon + "六害。"); concepts = ["六害"]
        case .ganhe:
            let gs = r.cells.map { char($0, chart: chart, yun: yun) }
            let h = G.ganHe.first { Set($0.pair) == Set(gs) }
            lines.append(who.joined(separator: "与") + FW.colon + "天干五合\u{FF0C}相隔五位" + (h.map { "\u{FF0C}化" + $0.hua } ?? "") + "\u{FF08}化不化书里另有条件\u{FF09}。"); concepts = ["天干五合"]
        case .tongen:
            let g = char(r.cells[0], chart: chart, yun: yun)
            if case .cang(let j, let k) = r.cells[1], let p = chart.pillars[safe: j], let cg = p.cangGan[safe: k] {
                lines.append(g + "属" + (G.ganWuxing(g) ?? "") + FW.comma + p.zhi.char + "\u{FF08}" + G.pillarNames[j] + "支\u{FF09}里藏" + cg.char + "\u{FF08}" + (G.cangGanRoles[safe: k] ?? "") + "\u{FF09}\u{FF0C}同属" + cg.wuxing + "——天干在地支里有同类\u{FF0C}书里叫通根、有根。")
            }
            concepts = ["通根"]
        case .tou:
            let g = char(r.cells[0], chart: chart, yun: yun)
            if case .cang(let j, _) = r.cells[1], let p = chart.pillars[safe: j] {
                lines.append(p.zhi.char + "\u{FF08}" + G.pillarNames[j] + "支\u{FF09}里藏的" + g + "又出在" + place(r.cells[0]) + "上——书里叫透、透干、透出。")
            }
            concepts = ["透干"]
        }
        return KitDetailData(title: r.name, lines: lines, concepts: concepts)
    }

    /// 大运一步与原局:一句总说(没有关系也照说「没有」)。
    static func yun(_ gz: String, index: Int, chart: G.Chart, rels: [PillarRel]) -> KitDetailData {
        let g = String(gz.prefix(1)), z = String(gz.suffix(1))
        var lines = ["原书所列第 \(index + 1) 步大运" + FW.colon + gz + "。天干" + g + "对日主" + chart.dayGan + "为" + (G.shishen(day: chart.dayGan, other: g) ?? "") + FW.semi + "日主在" + z + "为「" + (G.changsheng(chart.dayGan, z) ?? "") + "」。"]
        if rels.isEmpty { lines.append("这一步与原局没有冲合刑害、五合。") }
        else { lines.append("与原局" + FW.colon + rels.map(\.name).joined(separator: FW.dun) + "——盘上已画出、原局对应格微亮。") }
        lines.append("书里大运怎么看\u{FF0C}看原书接着的评语\u{FF1B}这里只排它与原局的结构关系。")
        return KitDetailData(title: "大运 · " + gz, lines: lines, concepts: ["大运"])
    }

    /// 评语里那条说法在这盘上缺字时的一句。
    static func missingNote(_ phrase: String, _ missing: [String]) -> String {
        "「" + phrase + "」里的" + missing.joined(separator: "、") + "不在这四柱里——书里说的是运、岁\u{FF0C}或另举的命。"
    }
}
