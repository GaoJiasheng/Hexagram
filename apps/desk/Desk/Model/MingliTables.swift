import Foundation

// 概念卡里的七张小表(规格 docs/desk-reading-spec.md §6.2「底座卡」、§6.3 第 5 条)的表数据:全由干支规则引擎(GanzhiRules)现算、
// 排成行列,一张表不写死。界面在 Reader/MingliWidgets.swift。
// **小工具都是表,不是算命**:输入只有「选一个干 / 支 / 月 / 五行」,输出是规则对应的那一格;这里的固定文字只陈述规则,
// 不出吉凶强弱的话。各家不一处(十二长生的阴干顺逆、旺相休囚里土怎么算)两说并陈,由调用方拨开关,不设「正确答案」。

enum MingliTables {
    typealias G = GanzhiRules

    /// 组包底座卡 `widget` 键认得的七种。
    enum Kind: String, CaseIterable {
        case shishen, shengke, yueling, changsheng, hechong, nayin, jieqi
        var title: String {
            switch self {
            case .shishen: return "十神表"
            case .shengke: return "五行生克环"
            case .yueling: return "月令旺相表"
            case .changsheng: return "十二长生表"
            case .hechong: return "合冲刑害表"
            case .nayin: return "六十甲子纳音表"
            case .jieqi: return "节气月令表"
            }
        }
        /// 调试开关 DESK_WIDGET 开哪张卡:组包里几张卡都带同一种表时,先挑名字是这几个的(依次)。
        var preferredNames: [String] {
            switch self {
            case .shishen: return ["十神"]
            case .shengke: return ["五行生克", "五行"]
            case .yueling: return ["旺相休囚", "月令"]
            case .changsheng: return ["十二长生"]
            case .hechong: return ["地支", "六冲"]
            case .nayin: return ["纳音"]
            case .jieqi: return ["节气"]
            }
        }
    }

    static let footnote = "表由规则算出\u{FF0C}只陈述规则。"

    // MARK: 十神表

    struct ShishenCell: Equatable, Hashable {
        let gan: String
        let wuxing: String
        let name: String
        /// 与日主阴阳相同。
        let sameYinYang: Bool
    }
    struct ShishenGroup: Equatable {
        /// 同我 / 我生 / 我克 / 克我 / 生我。
        let title: String
        let relation: G.Relation
        /// 两格:阴阳与日主相同的在前(比肩、食神、偏财、七杀、偏印),相异的在后。
        let cells: [ShishenCell]
    }
    /// 五类的次序与名字。
    static let shishenKinds: [(G.Relation, String)] = [(.同, "同我"), (.生, "我生"), (.克, "我克"), (.被克, "克我"), (.被生, "生我")]

    /// 以 day 为日主,十个天干各是什么神,按五类排(每类两格)。日主不合法返回空。
    static func shishen(day: String) -> [ShishenGroup] {
        guard let dw = G.ganWuxing(day), let dy = G.yinYang(day) else { return [] }
        return shishenKinds.map { rel, title in
            let cells: [ShishenCell] = G.gan.compactMap { g in
                guard let w = G.ganWuxing(g), G.relation(dw, w) == rel, let n = G.shishen(day: day, other: g), let y = G.yinYang(g) else { return nil }
                return ShishenCell(gan: g, wuxing: w, name: n, sameYinYang: y == dy)
            }
            return ShishenGroup(title: title, relation: rel, cells: cells.sorted { $0.sameYinYang && !$1.sameYinYang })
        }
    }

    /// 「庚：金。日主甲属木，金克木，同为阳，所以是七杀。」(与命例盘长按天干的说明同一个模板)
    static func shishenSentence(day: String, other: String) -> String? {
        guard let w = G.ganWuxing(other), let why = PillarCase.why(day: day, other: other) else { return nil }
        return other + FW.colon + w + "。" + why
    }

    // MARK: 五行生克环

    struct Edge: Equatable, Hashable {
        enum Kind: String { case sheng, ke }
        let from: String
        let to: String
        let kind: Kind
        /// 「木生火」「金克木」。
        var text: String { from + (kind == .sheng ? "生" : "克") + to }
    }
    /// 全部十条:相生五条(木→火→土→金→水→木)、相克五条(隔一)。
    static var allEdges: [Edge] {
        G.wuxing.compactMap { w in G.shengOf(w).map { Edge(from: w, to: $0, kind: .sheng) } }
            + G.wuxing.compactMap { w in G.keOf(w).map { Edge(from: w, to: $0, kind: .ke) } }
    }
    /// 选中一行时加重的四条,依次:它生谁、谁生它、它克谁、谁克它。
    static func shengkeLines(_ wx: String) -> [Edge] {
        guard let a = G.shengOf(wx), let b = G.shengBy(wx), let c = G.keOf(wx), let d = G.keBy(wx) else { return [] }
        return [Edge(from: wx, to: a, kind: .sheng), Edge(from: b, to: wx, kind: .sheng),
                Edge(from: wx, to: c, kind: .ke), Edge(from: d, to: wx, kind: .ke)]
    }

    // MARK: 月令旺相表

    /// 寅月起的十二个月(月支)。
    static let monthOrder: [String] = (0..<12).map { G.zhi[($0 + 2) % 12] }
    /// 月支的俗称:寅为正月……丑为十二月。
    static func monthName(_ zhi: String) -> String? {
        guard let i = monthOrder.firstIndex(of: zhi) else { return nil }
        return ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"][i]
    }
    /// 两说,按开关上的次序。
    static let lingRules: [G.LingRule] = [.siji, .liuyue]
    static func lingRuleName(_ r: G.LingRule) -> String { r == .siji ? "土旺四季" : "六月土旺" }
    /// 出处里找这一说的落点用的字(卡上 rules / schools / cites 的 k 含这几个字才算对得上)。
    static func lingRuleKey(_ r: G.LingRule) -> String { r == .siji ? "土旺四季" : "六月土旺" }
    /// 「六月土旺」一说只明言未月,辰戌丑三月引擎按三会方(春、秋、冬)排。
    static func lingRuleUnstated(_ zhi: String, _ r: G.LingRule) -> Bool { r == .liuyue && ["辰", "戌", "丑"].contains(zhi) }

    struct WangxiangCell: Equatable { let wuxing: String; let state: String }
    /// 某月五行各是旺相休囚死哪一个(五行按木火土金水)。
    static func wangxiang(month zhi: String, rule: G.LingRule) -> [WangxiangCell] {
        G.wuxing.compactMap { w in G.wangxiang(w, monthZhi: zhi, rule: rule).map { WangxiangCell(wuxing: w, state: $0) } }
    }

    // MARK: 十二长生表

    static let changshengRules: [G.ChangshengRule] = [.yangShunYinNi, .tongShengTongSi]
    static func changshengRuleName(_ r: G.ChangshengRule) -> String { r == .yangShunYinNi ? "阳顺阴逆" : "阴阳同生同死" }
    /// 加重的三位。
    static let changshengMarked: Set<String> = ["长生", "帝旺", "墓"]

    struct ChangshengCell: Equatable { let zhi: String; let stage: String }
    /// 这个干在十二支(子起)上各是哪一位。
    static func changsheng(_ gan: String, rule: G.ChangshengRule) -> [ChangshengCell] {
        G.zhi.compactMap { z in G.changsheng(gan, z, rule: rule).map { ChangshengCell(zhi: z, stage: $0) } }
    }
    /// 两说对这个干给出的结果是否不同(阳干相同、阴干不同)。
    static func changshengRulesDiffer(_ gan: String) -> Bool {
        changsheng(gan, rule: .yangShunYinNi) != changsheng(gan, rule: .tongShengTongSi)
    }
    /// 这个干的长生在哪一支、顺行还是逆行(开关旁那行小字用)。
    static func changshengStart(_ gan: String, rule: G.ChangshengRule) -> (zhi: String, forward: Bool)? {
        let row = changsheng(gan, rule: rule)
        guard let i = row.firstIndex(where: { $0.stage == "长生" }) else { return nil }
        let next = row[(i + 1) % 12].stage
        return (row[i].zhi, next == "沐浴")
    }

    // MARK: 合冲刑害表

    struct GanHeLine: Equatable { let partner: String; let hua: String }
    /// 天干五合:与它合的那一干与所化之行。
    static func ganHe(_ g: String) -> GanHeLine? {
        guard let h = G.ganHe.first(where: { $0.pair.contains(g) }), let p = h.pair.first(where: { $0 != g }) else { return nil }
        return GanHeLine(partner: p, hua: h.hua)
    }

    struct ZhiRelations: Equatable {
        struct Liuhe: Equatable { let partner: String; let hua: String? }
        struct Group: Equatable { let others: [String]; let name: String }
        struct Xing: Equatable { let others: [String]; let name: String; let isSelf: Bool }
        let zhi: String
        let liuhe: Liuhe?
        /// 三合局:同局另两支 + 局名(「水局」)。
        let sanhe: Group?
        /// 三会方:同方另两支 + 方名(「水方」)。
        let sanhui: Group?
        let chong: String?
        /// 相刑:同一刑里的另几支(自刑为空)+ 引擎给的名目。
        let xing: Xing?
        let hai: String?
    }
    static func zhiRelations(_ z: String) -> ZhiRelations? {
        guard G.isZhi(z) else { return nil }
        func other(_ pairs: [[String]]) -> String? { pairs.first { $0.contains(z) }?.first { $0 != z } }
        let lh = G.liuhe.first { $0.pair.contains(z) }.flatMap { h in h.pair.first { $0 != z }.map { ZhiRelations.Liuhe(partner: $0, hua: h.hua) } }
        let sh = G.sanhe.first { $0.zhi.contains(z) }.map { ZhiRelations.Group(others: $0.zhi.filter { $0 != z }, name: $0.ju + "局") }
        let sv = G.sanhui.first { $0.zhi.contains(z) }.map { ZhiRelations.Group(others: $0.zhi.filter { $0 != z }, name: $0.fang + "方") }
        let xi = G.xing.first { $0.zhi.contains(z) }.map { ZhiRelations.Xing(others: $0.isSelf ? [] : $0.zhi.filter { $0 != z }, name: $0.name, isSelf: $0.isSelf) }
        return ZhiRelations(zhi: z, liuhe: lh, sanhe: sh, sanhui: sv, chong: other(G.liuchong), xing: xi, hai: other(G.liuhai))
    }
    /// 圈下逐行的文字(读屏也读这几行):「六合：丑，化土」「三合：申、辰，成水局」……
    static func zhiLines(_ r: ZhiRelations) -> [(label: String, text: String)] {
        var out: [(String, String)] = []
        if let l = r.liuhe { out.append(("六合", l.partner + (l.hua.map { FW.comma + "化" + $0 } ?? ""))) }
        if let s = r.sanhe { out.append(("三合", s.others.joined(separator: FW.dun) + FW.comma + "成" + s.name)) }
        if let s = r.sanhui { out.append(("三会", s.others.joined(separator: FW.dun) + FW.comma + "成" + s.name)) }
        if let c = r.chong { out.append(("六冲", c)) }
        if let x = r.xing {
            out.append(("相刑", x.isSelf ? "自刑" : x.others.joined(separator: FW.dun) + FW.comma + x.name))
        }
        if let h = r.hai { out.append(("六害", h)) }
        return out
    }

    // MARK: 六十甲子纳音表

    struct NayinGroup: Equatable, Hashable {
        /// 0…29。
        let index: Int
        let pair: [String]
        let name: String
        let wuxing: String
        /// 「甲子、乙丑同纳海中金，属金。」
        var sentence: String { pair.joined(separator: FW.dun) + "同纳" + name + FW.comma + "属" + wuxing + "。" }
    }
    /// 三十组,甲子起两两一组。
    static var nayinGroups: [NayinGroup] {
        (0..<30).compactMap { i in
            let a = G.jiazi[2 * i], b = G.jiazi[2 * i + 1]
            guard let n = G.nayin(a), G.nayin(b) == n, let w = G.nayinWuxing(a) else { return nil }
            return NayinGroup(index: i, pair: [a, b], name: n, wuxing: w)
        }
    }
    /// 六旬(甲子旬、甲戌旬……),每旬五组。
    static var nayinXun: [[NayinGroup]] {
        let gs = nayinGroups
        return (0..<6).map { Array(gs[($0 * 5)..<($0 * 5 + 5)]) }
    }

    // MARK: 节气月令表

    /// 年干五组(五虎遁同一组的两干,月干相同)。
    static let yearGanGroups: [[String]] = [["甲", "己"], ["乙", "庚"], ["丙", "辛"], ["丁", "壬"], ["戊", "癸"]]

    struct JieqiRow: Equatable {
        let zhi: String
        let monthName: String
        let jie: String
        /// 选了年干才有:这一月的干支(「丙寅」)。
        let monthGanzhi: String?
    }
    /// 十二行(寅月起);yearGan 给了就补出各月的月干。
    static func jieqi(yearGan: String? = nil) -> [JieqiRow] {
        monthOrder.compactMap { z in
            guard let n = monthName(z), let j = G.jie(ofMonthZhi: z) else { return nil }
            let mg = yearGan.flatMap { G.monthGan(yearGan: $0, monthZhi: z) }.map { $0 + z }
            return JieqiRow(zhi: z, monthName: n, jie: j, monthGanzhi: mg)
        }
    }
}
