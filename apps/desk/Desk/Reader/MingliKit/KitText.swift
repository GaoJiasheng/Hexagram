import Foundation

// 底座件库各件详情小卡里的字:全部由规则拼出,只陈述「按书里的规则,这一格是什么、怎么推来的」。
// 集中在这一处,单测(MingliKitRulesTests.testNoVerdictWords)把每件所有可能出现的字扫一遍,不许出吉凶断语字样。

enum KitText {
    typealias G = GanzhiRules
    typealias T = MingliTables

    static let foot = "只排结构\u{FF0C}不作断语。"
    /// 断语字样:件里任何一行都不许出现。
    static let verdictWords = ["吉", "凶", "主贵", "主贱", "必", "大利", "不利", "福", "祸"]

    // MARK: 五行环

    static func wuxing(_ w: String, dayGan: String? = nil) -> KitDetailData? {
        guard let a = G.shengOf(w), let b = G.shengBy(w), let c = G.keOf(w), let d = G.keBy(w) else { return nil }
        var lines = [
            "**" + w + "生" + a + "**、" + b + "生" + w + "——相生是圈上相邻的两行。",
            "**" + w + "克" + c + "**、" + d + "克" + w + "——相克是隔一行。",
        ]
        if let day = dayGan, let me = G.ganWuxing(day), let r = G.relation(me, w),
           let sec = T.dialSectors.first(where: { $0.0 == r }) {
            lines.append("对日主" + day + "\u{FF08}" + me + "\u{FF09}" + FW.comma + w + "是「" + sec.1 + "」" + FW.comma + "十神里的" + sec.2.joined(separator: "、") + "。")
        }
        return KitDetailData(title: w + " · 生克四向", lines: lines, concepts: ["五行生克"])
    }

    // MARK: 十神盘

    static func shishen(day: String, gan g: String) -> KitDetailData? {
        guard G.isGan(day), G.isGan(g) else { return nil }
        if g == day {
            return KitDetailData(title: "日主 · " + day, lines: [WidgetExplain.gan(day, day: day, isDay: true)], concepts: ["日主"])
        }
        guard let n = G.shishen(day: day, other: g) else { return nil }
        return KitDetailData(title: g + " · " + n, lines: [WidgetExplain.gan(g, day: day, isDay: false)], concepts: [n, "十神"])
    }

    // MARK: 支环

    static func zhi(_ z: String) -> KitDetailData? {
        guard let cg = G.cangGan(z) else { return nil }
        let wx = G.zhiWuxing(z) ?? "", yy = G.yinYang(z) ?? ""
        let cang: String = cg.enumerated().map { $0.element + "\u{FF08}" + G.cangGanRoles[$0.offset] + "\u{FF09}" }.joined(separator: FW.dun)
        let others: ([String]) -> String = { xs in xs.filter { $0 != z }.joined(separator: FW.dun) }
        var lines: [String] = []
        var concepts: [String] = ["地支"]
        if let m = T.monthName(z) { lines.append(z + "为" + m + "之建" + FW.semi + "藏" + cang + "。") }
        if let h = G.liuhe.first(where: { $0.pair.contains(z) }) {
            lines.append("**六合**" + FW.colon + "与" + others(h.pair) + "相合" + (h.hua.map { "\u{FF08}合化" + $0 + "\u{FF09}" } ?? "\u{FF08}化与不化诸书不一\u{FF09}") + "。")
            concepts.append("六合")
        }
        if let p = G.liuchong.first(where: { $0.contains(z) }) { lines.append("**六冲**" + FW.colon + "与" + others(p) + "隔六位、正对面。"); concepts.append("六冲") }
        if let s = G.sanhe.first(where: { $0.zhi.contains(z) }) { lines.append("**三合**" + FW.colon + "与" + others(s.zhi) + "成" + s.ju + "局。"); concepts.append("三合") }
        if let s = G.sanhui.first(where: { $0.zhi.contains(z) }) { lines.append("**三会**" + FW.colon + "与" + others(s.zhi) + "同属一季" + FW.comma + "会" + s.fang + "方。") }
        if let x = G.xing.first(where: { $0.zhi.contains(z) }) {
            if x.isSelf {
                lines.append("**三刑**" + FW.colon + "自刑——辰午酉亥四位无别物相加。")
            } else {
                let outs = G.xingArrows.filter { $0.from == z }.map { "刑" + $0.to }
                let ins = G.xingArrows.filter { $0.to == z }.map { "被" + $0.from + "所刑" }
                lines.append("**三刑**" + FW.colon + (outs + ins).joined(separator: FW.dun) + "\u{FF08}" + x.name + "\u{FF09}。")
            }
            concepts.append("三刑")
        }
        if let p = G.liuhai.first(where: { $0.contains(z) }) { lines.append("**六害**" + FW.colon + "与" + others(p) + "相害。"); concepts.append("六害") }
        return KitDetailData(title: z + " · " + yy + wx, lines: lines, concepts: concepts)
    }

    // MARK: 长生轮

    static func changshengRuleSay(_ g: String, _ rule: G.ChangshengRule) -> String {
        guard let order = G.changshengOrder(g, rule: rule), let fw = G.changshengForward(g, rule: rule) else { return "" }
        return g + "长生在" + order[0] + FW.comma + (fw ? "顺行" : "逆行")
    }

    static func changsheng(gan g: String, zhi z: String, rule: G.ChangshengRule) -> KitDetailData? {
        guard let order = G.changshengOrder(g, rule: rule), let k = order.firstIndex(of: z) else { return nil }
        let stage = G.changshengNames[k]
        let walk: String = (0...k).map { order[$0] + G.changshengNames[$0] }.joined(separator: "、")
        var lines = [changshengRuleSay(g, rule) + FW.colon + walk + "——数到" + z + "是「**" + stage + "**」。"]
        if T.changshengRulesDiffer(g), let other = T.changshengRules.first(where: { $0 != rule }), let o2 = G.changsheng(g, z, rule: other) {
            lines.append("另一说\u{FF08}" + T.changshengRuleName(other) + "\u{FF09}" + FW.colon + g + "在" + z + "为「" + o2 + "」。")
        }
        return KitDetailData(title: g + "在" + z + " · " + stage, lines: lines, concepts: ["十二长生"])
    }

    static func changshengStage(gan g: String, stage k: Int, rule: G.ChangshengRule) -> KitDetailData? {
        guard let order = G.changshengOrder(g, rule: rule), (0..<12).contains(k) else { return nil }
        return changsheng(gan: g, zhi: order[k], rule: rule)
    }

    // MARK: 旺相轮

    static func wangxiang(month z: String, wuxing w: String, rule: G.LingRule) -> KitDetailData? {
        guard let ling = G.lingWuxing(monthZhi: z, rule: rule), let st = G.wangxiang(w, monthZhi: z, rule: rule),
              let r = G.relation(ling, w) else { return nil }
        let why: String
        switch r {
        case .同: why = w + "即当令之行——当令者旺"
        case .生: why = ling + "生" + w + "——令所生者相"
        case .克: why = ling + "克" + w + "——令所克者死"
        case .被克: why = w + "克" + ling + "——克令者囚"
        case .被生: why = w + "生" + ling + "——生令者休"
        }
        var lines = [z + "月\u{FF08}" + (T.monthName(z) ?? "") + "\u{FF09}依「" + T.lingRuleName(rule) + "」" + FW.comma + ling + "当令。",
                     why + FW.comma + "所以" + w + "为「**" + st + "**」。"]
        if T.lingRuleUnstated(z, rule) { lines.append("此说于辰戌丑三月未明言\u{FF0C}这里按春、秋、冬三季排。") }
        if let other = T.lingRules.first(where: { $0 != rule }), let o2 = G.wangxiang(w, monthZhi: z, rule: other), o2 != st {
            lines.append("另一说\u{FF08}" + T.lingRuleName(other) + "\u{FF09}" + FW.colon + w + "为「" + o2 + "」。")
        }
        return KitDetailData(title: z + "月 · " + w + st, lines: lines, concepts: ["旺相休囚", "月令"])
    }

    // MARK: 甲子轮

    static func jiazi(_ i: Int) -> KitDetailData? {
        guard (0..<60).contains(i) else { return nil }
        let gz = G.jiazi[i]
        guard let ny = G.nayin(gz), let nw = G.nayinWuxing(gz), let x = G.xun(gz), let k = G.xunKong(gz) else { return nil }
        let pair = G.jiazi[i - i % 2] + "、" + G.jiazi[i - i % 2 + 1]
        let g = String(gz.first!), z = String(gz.last!)
        return KitDetailData(title: "第 \(i + 1) 位 · " + gz, lines: [
            g + (G.yinYang(g) ?? "") + "、" + z + (G.yinYang(z) ?? "") + FW.comma + "阴阳相配。干走十、支走十二\u{FF0C}六十步才同回起点。",
            "纳音" + FW.colon + pair + "同纳**" + ny + "**" + FW.comma + "属" + nw + "。",
            "在" + x + "旬" + FW.comma + "旬中地支走过十位" + FW.comma + "余下" + k.joined(separator: "、") + "为空\u{FF08}旬空\u{FF09}。",
        ], concepts: ["六十甲子", "纳音"])
    }

    /// 甲子轮展开一旬、还没点柱时:这一旬怎么来、旬空是哪两支。
    static func jiaziXun(_ k: Int) -> KitDetailData? {
        guard (0..<6).contains(k) else { return nil }
        let head = G.jiazi[k * 10]
        guard let kong = G.xunKong(head) else { return nil }
        let zs = (0..<10).map { String(G.jiazi[k * 10 + $0].last!) }
        return KitDetailData(title: head + "旬 · " + kong.joined() + "空", lines: [
            "十干从甲走到癸\u{FF0C}配上" + zs.first! + "到" + zs.last! + "这十支\u{FF0C}一旬就走完了。",
            "十二支里没轮到的" + kong.joined(separator: "、") + "两位\u{FF0C}就是这一旬的**旬空**\u{FF08}《三命通会》「甲子旬中\u{FF0C}戌亥为空亡」\u{FF09}。",
        ], concepts: ["六十甲子", "旬空"])
    }

    // MARK: 节气年轮

    static func jieqiTerm(_ t: Int, time: String? = nil) -> KitDetailData? {
        guard let term = G.jieqi24[safe: t] else { return nil }
        let mn = T.monthName(term.monthZhi) ?? ""
        var lines: [String]
        if term.isJie {
            lines = ["**节**" + FW.colon + term.monthZhi + "月\u{FF08}" + mn + "\u{FF09}从这一刻起——月柱换在这里。"]
            if t == 0 { lines.append("立春又是年柱换的那一刻\u{FF1A}八字的年从立春起\u{FF0C}不从元旦、也不从农历初一起。") }
        } else {
            lines = ["**中气**" + FW.colon + "在" + term.monthZhi + "月\u{FF08}" + mn + "\u{FF09}之中\u{FF0C}月柱不换。"]
        }
        if let p = G.jieqiPair(monthZhi: term.monthZhi) { lines.append("《三命通会·论人元司事》逐月起句作「" + p + "」\u{FF1A}前为节、后为中气。") }
        if let time { lines.append("这一年交于 " + time + "\u{FF08}北京时间\u{FF09}。") }
        return KitDetailData(title: term.name + " · " + (term.isJie ? "节" : "中气"), lines: lines, concepts: ["节气"])
    }

    // MARK: 藏干柱

    static func canggan(zhi z: String, index j: Int, dayGan: String? = nil) -> KitDetailData? {
        guard let cg = G.cangGan(z), let g = cg[safe: j], let w = G.ganWuxing(g) else { return nil }
        var lines = [z + "藏" + cg.joined(separator: "、") + "\u{FF08}《渊海子平》藏干歌\u{FF09}" + FW.semi + g + w + "是**" + G.cangGanRoles[j] + "**。"]
        if let d = dayGan, let ss = G.shishen(day: d, other: g) { lines.append("对日主" + d + FW.comma + g + "是" + ss + "。") }
        lines.append("柱上段长只示本气、中气、余气的主次\u{FF0C}不是天数。")
        return KitDetailData(title: z + "中藏" + g + " · " + G.cangGanRoles[j], lines: lines, concepts: ["人元"])
    }

    static func siling(zhi z: String, index j: Int, source: T.SilingSource, dayGan: String? = nil) -> KitDetailData? {
        let segs = T.siling(z, source)
        guard let s = segs[safe: j] else { return nil }
        let total = segs.reduce(0) { $0 + $1.days }
        var lines = ["《三命通会·论人元司事》" + source.name + FW.colon + "「" + s.kw + "」。"]
        if let n = s.note { lines.append(n + FW.comma + "即" + (s.gan ?? "") + "。") }
        if let g = s.gan, let cg = G.cangGan(z), !cg.contains(g) { lines.append("藏干歌" + z + "只藏" + cg.joined(separator: "、") + FW.comma + g + "不在其列——两处说法不同\u{FF0C}照录。") }
        if s.gan == nil { lines.append(s.name + "是卦位之土\u{FF0C}不是天干。") }
        if total != 30 { lines.append("这一月各段合计 \(total) 日\u{FF08}照录原文\u{FF09}。") }
        if let d = dayGan, let g = s.gan, let ss = G.shishen(day: d, other: g) { lines.append("对日主" + d + FW.comma + g + "是" + ss + "。") }
        return KitDetailData(title: z + "月 · " + s.name + " \(s.days) 日", lines: lines, concepts: ["人元"])
    }

    // MARK: 起柱演示

    static func qizhu(gan: String, hour: Bool, index i: Int) -> KitDetailData? {
        let order = hour ? G.zhi : T.monthOrder
        guard let z = order[safe: i] else { return nil }
        guard let g = hour ? G.hourGan(dayGan: gan, hourZhi: z) : G.monthGan(yearGan: gan, monthZhi: z) else { return nil }
        let gz = g + z
        let unit = hour ? "时" : "月"
        let head = hour ? z + "时" : (T.monthName(z) ?? "") + z + "月"
        let line: String = i == 0
            ? "口诀给的起头就是这一格" + FW.colon + "**" + gz + "**——后面十一格都从它顺着天干往下数。"
            : "距起头过了 \(i) " + unit + FW.comma + "天干顺数 \(i) 步 → **" + gz + "**。"
        return KitDetailData(title: head + " · " + gz, lines: [line], concepts: [hour ? "四柱" : "天干五合"])
    }

    // MARK: 天干五合

    static func ganhe(_ g: String) -> KitDetailData? {
        guard let h = T.ganHe(g) else { return nil }
        let i = G.ganIndex(g) ?? 0, j = G.ganIndex(h.partner) ?? 0
        return KitDetailData(title: g + h.partner + "合 · 化" + h.hua, lines: [
            g + "与" + h.partner + "相隔五位\u{FF08}第 \(min(i, j) + 1) 与第 \(max(i, j) + 1) 干\u{FF09}" + FW.comma + "五合" + FW.comma + "化" + h.hua + "。",
        ], concepts: ["天干五合"])
    }
}
