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
            case .shishen: return "十神盘"
            case .shengke: return "五行环"
            case .yueling: return "旺相轮"
            case .changsheng: return "长生轮"
            case .hechong: return "合冲刑害 · 支环"
            case .nayin: return "甲子轮"
            case .jieqi: return "节气年轮"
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

    // MARK: 十神盘(底座件库 MingliKit · ShishenDial)

    /// 盘上五个扇区,自正上方顺时针:同我、我生、我克、克我、生我——恰是五行相生的次第,
    /// 所以十干按木火土金水排成一圈、把日主那一行转到「同我」,十个名字就各就各位。
    static let dialSectors: [(G.Relation, String, [String])] = [
        (.同, "同我", ["比肩", "劫财"]), (.生, "我生", ["食神", "伤官"]), (.克, "我克", ["偏财", "正财"]),
        (.被克, "克我", ["七杀", "正官"]), (.被生, "生我", ["偏印", "正印"]),
    ]
    /// 以 day 为日主时,干 g 落在第几个扇区(0 = 同我 … 4 = 生我)。
    static func dialSector(day: String, gan g: String) -> Int? {
        guard let a = G.ganWuxing(day), let b = G.ganWuxing(g), let r = G.relation(a, b) else { return nil }
        return dialSectors.firstIndex { $0.0 == r }
    }
    /// 十干在盘上的角度(度,0 = 正上方、顺时针),不含整圈的转角:按五行一行一个扇区(72°),阳干在前、阴干在后。
    static func dialBaseAngle(_ g: String) -> Double? {
        guard let i = G.ganIndex(g) else { return nil }
        return Double(i / 2) * 72 + (i % 2 == 0 ? -15 : 15)
    }
    /// 日主为 day 时整圈该转到的角度(模 360):把日主那一行转进「同我」扇区。
    static func dialRotation(day: String) -> Double? { G.ganIndex(day).map { -Double($0 / 2) * 72 } }

    // MARK: 旺相轮(MingliKit · WangxiangWheel)

    /// 自当令之行起、按木火土金水顺数,五行依次是旺、相、死、囚、休(令所生者相、令所克者死、克令者囚、生令者休)。
    static let wangxiangCycle = ["旺", "相", "死", "囚", "休"]

    // MARK: 支环(MingliKit · ZhiRing)

    /// 支环的六类关系(按类开关)。
    enum ZhiRel: String, CaseIterable, Hashable {
        case chong, liuhe, sanhe, sanhui, xing, hai
        var label: String {
            switch self { case .chong: return "六冲"; case .liuhe: return "六合"; case .sanhe: return "三合"; case .sanhui: return "三会"; case .xing: return "三刑"; case .hai: return "六害" }
        }
        /// 图上的画法(读屏念)。
        var shape: String {
            switch self {
            case .chong: return "直径\u{FF0C}正对面"
            case .liuhe: return "一组平行弦"
            case .sanhe: return "三角形\u{FF0C}三支成一局"
            case .sanhui: return "扇面\u{FF0C}同一季三支"
            case .xing: return "带箭头的弧\u{FF0C}谁刑谁"
            case .hai: return "虚线弧\u{FF0C}也是一组平行弦"
            }
        }
    }
    /// 一条要画的关系:两支(冲、合、害、刑的一箭)或三支(三合、三会);自刑一支。
    struct ZhiLink: Equatable, Hashable {
        let kind: ZhiRel
        /// 刑:from 在前、to 在后(子卯互刑记两条)。
        let zhi: [String]
        var isSelf: Bool { zhi.count == 1 }
    }
    /// kinds 里各类的全部连线;among 给了就只留成员全在其中的(命例盘、自测只画这几支之间的)。
    static func zhiLinks(_ kinds: Set<ZhiRel>, among: Set<String>? = nil) -> [ZhiLink] {
        var out: [ZhiLink] = []
        for k in ZhiRel.allCases where kinds.contains(k) {
            switch k {
            case .chong: out += G.liuchong.map { ZhiLink(kind: k, zhi: $0) }
            case .liuhe: out += G.liuhe.map { ZhiLink(kind: k, zhi: $0.pair) }
            case .sanhe: out += G.sanhe.map { ZhiLink(kind: k, zhi: $0.zhi) }
            case .sanhui: out += G.sanhui.map { ZhiLink(kind: k, zhi: $0.zhi) }
            case .hai: out += G.liuhai.map { ZhiLink(kind: k, zhi: $0) }
            case .xing:
                out += G.xingArrows.map { ZhiLink(kind: k, zhi: [$0.from, $0.to]) }
                out += (G.xing.first { $0.isSelf }?.zhi ?? []).map { ZhiLink(kind: k, zhi: [$0]) }
            }
        }
        guard let among else { return out }
        return out.filter { $0.zhi.allSatisfy(among.contains) }
    }

    // MARK: 人元司令(MingliKit · CangganBars)

    /// 一个月里谁司令、几日。《三命通会·论人元司事》同篇两张表,照录不改;篇末引醉醒子之说驳其「以几日为限」。
    struct SilingSeg: Equatable {
        /// 原文的名(「艮土」「丙火」「乙」)。
        let name: String
        /// 归正后的干;艮土、坤土无干。
        let gan: String?
        let wuxing: String
        /// 原文所注:用事 / 长生 / 墓库。
        let role: String?
        let days: Int
        /// 原文精确子串。
        let kw: String
        /// 底本字讹的交代。
        let note: String?
    }
    enum SilingSource: Int, CaseIterable {
        /// 篇首一段:「如正月建寅，寅中有艮土用事五日、丙火长生五日、甲木二十日……」(各月合计三十日)。
        case qian
        /// 逐月一段:「立春雨水，已土七日，丙火五日，甲木十八日。」(酉月合计三十二、子月二十六,照录)。
        case hou
        var name: String { self == .qian ? "篇首一表" : "逐月一表" }
    }
    private static func s(_ n: String, _ g: String?, _ w: String, _ r: String?, _ d: Int, _ kw: String, _ note: String? = nil) -> SilingSeg {
        SilingSeg(name: n, gan: g, wuxing: w, role: r, days: d, kw: kw, note: note)
    }
    private static let silingQian: [String: [SilingSeg]] = [
        "寅": [s("艮土", nil, "土", "用事", 5, "艮土用事五日"), s("丙火", "丙", "火", "长生", 5, "丙火长生五日"), s("甲木", "甲", "木", nil, 20, "甲木二十日")],
        "卯": [s("甲木", "甲", "木", "用事", 7, "甲木用事七日"), s("乙木", "乙", "木", nil, 23, "乙木二十三日")],
        "辰": [s("乙木", "乙", "木", "用事", 7, "乙木用事七日"), s("壬水", "壬", "水", "墓库", 5, "壬水墓库五日"), s("戊土", "戊", "土", nil, 18, "戊土一十八日")],
        "巳": [s("戊土", "戊", "土", nil, 7, "戊土七日"), s("庚金", "庚", "金", "长生", 5, "庚金长生五日"), s("丙火", "丙", "火", nil, 18, "丙火一十八日")],
        "午": [s("丙火", "丙", "火", "用事", 7, "丙火用事七日"), s("丁火", "丁", "火", nil, 23, "丁火二十三日")],
        "未": [s("丁火", "丁", "火", "用事", 7, "丁火用事七日"), s("甲木", "甲", "木", "墓库", 5, "甲木墓库五日"), s("巳土", "己", "土", nil, 18, "巳土一十八日", "底本作「巳」")],
        "申": [s("坤土", nil, "土", "用事", 5, "坤土用事五日"), s("壬水", "壬", "水", "长生", 5, "壬水长生五日"), s("庚金", "庚", "金", nil, 20, "庚金二十日")],
        "酉": [s("庚金", "庚", "金", "用事", 7, "庚金用事七日"), s("辛金", "辛", "金", nil, 23, "辛金二十三日")],
        "戌": [s("辛金", "辛", "金", "用事", 7, "辛金用事七日"), s("丙火", "丙", "火", "墓库", 5, "丙火墓库五日"), s("戊土", "戊", "土", nil, 18, "戊土一十八日")],
        "亥": [s("戊土", "戊", "土", nil, 5, "戊土五日"), s("甲木", "甲", "木", "长生", 5, "甲木长生五日"), s("壬水", "壬", "水", "用事", 20, "壬水用事二十日")],
        "子": [s("壬水", "壬", "水", "用事", 7, "壬水用事七日"), s("癸水", "癸", "水", nil, 23, "癸水二十三日")],
        "丑": [s("癸水", "癸", "水", "用事", 7, "癸水用事七日"), s("庚金", "庚", "金", "墓库", 5, "庚金墓库五日"), s("巳土", "己", "土", nil, 18, "巳土一十八日", "底本作「巳」")],
    ]
    private static let silingHou: [String: [SilingSeg]] = [
        "寅": [s("已土", "己", "土", nil, 7, "已土七日", "底本作「已」"), s("丙火", "丙", "火", nil, 5, "丙火五日"), s("甲木", "甲", "木", nil, 18, "甲木十八日")],
        "卯": [s("乙", "乙", "木", nil, 18, "乙十八日"), s("甲", "甲", "木", nil, 9, "甲九日"), s("癸", "癸", "水", nil, 3, "癸三日")],
        "辰": [s("戊", "戊", "土", nil, 18, "戊十八日"), s("乙", "乙", "木", nil, 9, "乙九日"), s("癸", "癸", "水", nil, 3, "癸三日")],
        "巳": [s("丙", "丙", "火", nil, 18, "丙十八日"), s("戊", "戊", "土", nil, 7, "戊七日"), s("庚", "庚", "金", nil, 5, "庚五日")],
        "午": [s("丁", "丁", "火", nil, 18, "丁十八日"), s("丙", "丙", "火", nil, 9, "丙九日"), s("乙", "乙", "木", nil, 3, "乙三日")],
        "未": [s("已", "己", "土", nil, 18, "已十八日", "底本作「已」"), s("乙", "乙", "木", nil, 5, "乙五日"), s("丁", "丁", "火", nil, 7, "丁七日")],
        "申": [s("庚", "庚", "金", nil, 17, "庚十七日"), s("已", "己", "土", nil, 7, "已七日", "底本作「已」"), s("戊", "戊", "土", nil, 3, "戊三日"), s("壬", "壬", "水", nil, 3, "壬三日")],
        "酉": [s("辛", "辛", "金", nil, 20, "辛二十日"), s("庚", "庚", "金", nil, 7, "庚七日"), s("丁", "丁", "火", nil, 5, "丁五日")],
        "戌": [s("戊", "戊", "土", nil, 18, "戊十八日"), s("辛", "辛", "金", nil, 7, "辛七日"), s("丁", "丁", "火", nil, 5, "丁五日")],
        "亥": [s("壬", "壬", "水", nil, 18, "壬十八日"), s("甲", "甲", "木", nil, 5, "甲五日"), s("戊", "戊", "土", nil, 7, "戊七日")],
        "子": [s("癸", "癸", "水", nil, 18, "癸十八日"), s("壬", "壬", "水", nil, 5, "壬五日"), s("辛", "辛", "金", nil, 3, "辛三日")],
        "丑": [s("已", "己", "土", nil, 18, "已十八日", "底本作「已」"), s("癸", "癸", "水", nil, 7, "癸七日"), s("辛", "辛", "金", nil, 5, "辛五日")],
    ]
    static func siling(_ zhi: String, _ src: SilingSource) -> [SilingSeg] { (src == .qian ? silingQian : silingHou)[zhi] ?? [] }
    /// 篇末醉醒子驳语(原文子串)。
    static let silingRebuttal = "岂可以几日为限哉"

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
