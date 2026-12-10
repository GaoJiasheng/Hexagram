// 干支规则(纯函数,不依赖界面与读法包)。命理书里的命例、底座卡、小工具都踩在这一层上。
// 照站内规则层 src/features/shared/ganzhi/index.js 逐条移植(规格 docs/design-v23.md §2–§4),不凭记忆补规则;
// 节气定月只取 calendar.js 的 JIE_OF_MONTH 对应表,不做历法换算(书桌不排生辰);命例段解析照管线
// scripts/fetch-corpus.mjs 的 splitGanzhiChunks / mergeGanzhiRuns。
// 对拍夹具 DeskTests/Fixtures/ganzhi-fixtures.json(scripts/desk/study/derive-ganzhi-fixtures.mjs 从站内函数算出;DeskTests/GanzhiRulesTests)。
//
// 约定:天干下标 0=甲 … 9=癸;地支下标 0=子 … 11=亥;下标偶数为阳。字一律用单字 String。
// **只排结构、只回答「按书里的规则这一格是什么」**,不出任何判断。各家不一处给开关(ChangshengRule / LingRule),
// 注释里写明各自出处,不替读者选。

enum GanzhiRules {
    static let gan = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"]
    static let zhi = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"]
    static let wuxing = ["木", "火", "土", "金", "水"]

    private static let ganWx = ["木", "木", "火", "火", "土", "土", "金", "金", "水", "水"]
    private static let zhiWx = ["水", "土", "木", "木", "土", "火", "火", "土", "金", "金", "土", "水"]

    static func ganIndex(_ g: String) -> Int? { gan.firstIndex(of: g) }
    static func zhiIndex(_ z: String) -> Int? { zhi.firstIndex(of: z) }
    static func isGan(_ c: String) -> Bool { ganIndex(c) != nil }
    static func isZhi(_ c: String) -> Bool { zhiIndex(c) != nil }

    // MARK: 基本属性

    static func ganWuxing(_ g: String) -> String? { ganIndex(g).map { ganWx[$0] } }
    static func zhiWuxing(_ z: String) -> String? { zhiIndex(z).map { zhiWx[$0] } }
    /// 干或支的五行(wuxingOf)。
    static func wuxingOf(_ c: String) -> String? { ganWuxing(c) ?? zhiWuxing(c) }
    /// 阴阳(yinYang):下标偶数为阳(甲丙戊庚壬 / 子寅辰午申戌)。返回「阳」「阴」。
    static func yinYang(_ c: String) -> String? {
        guard let i = ganIndex(c) ?? zhiIndex(c) else { return nil }
        return i % 2 == 0 ? "阳" : "阴"
    }

    // MARK: 五行生克

    private static func wxStep(_ wx: String, _ k: Int) -> String? {
        guard let i = wuxing.firstIndex(of: wx) else { return nil }
        return wuxing[(i + k) % 5]
    }
    /// wx 所生(shengOf):木→火→土→金→水→木,相邻。
    static func shengOf(_ wx: String) -> String? { wxStep(wx, 1) }
    /// wx 所克(keOf):隔一。
    static func keOf(_ wx: String) -> String? { wxStep(wx, 2) }
    /// 生 wx 者(shengBy)。
    static func shengBy(_ wx: String) -> String? { wxStep(wx, 4) }
    /// 克 wx 者(keBy)。
    static func keBy(_ wx: String) -> String? { wxStep(wx, 3) }

    /// a 对 b 的关系(wuxingRelation)。
    enum Relation: String, CaseIterable { case 同, 生, 克, 被生, 被克 }
    static func relation(_ a: String, _ b: String) -> Relation? {
        guard wuxing.contains(a), wuxing.contains(b) else { return nil }
        if a == b { return .同 }
        if shengOf(a) == b { return .生 }
        if keOf(a) == b { return .克 }
        if shengOf(b) == a { return .被生 }
        return .被克
    }

    // MARK: 旺相休囚死(站内引擎无此函数;以站内 wuxingRelation 拼成,规则照原书)

    /// 当令之行怎么按月支定 —— 两说并存,调用方必须挑一个(不设默认)。
    enum LingRule: String, CaseIterable {
        /// 《三命通会·论五行旺相休囚死并寄生十二宫》:「春木旺……夏火旺……六月土旺……秋金旺……冬水旺」——
        /// 只未月(六月)土当令;辰、戌、丑随本季(寅卯辰木、巳午火、申酉戌金、亥子丑水,即三会方)。
        case liuyue
        /// 《珞琭子三命消息赋》注:「布木火水金以为四时,各旺七十二日,土旺四季,各旺十八日」——
        /// 辰戌丑未皆土当令,当令 = 月支本身的五行。按月支只能到这一步:「十八日」是日界,不在月支里。
        case siji
    }
    /// 该月当令之行。
    static func lingWuxing(monthZhi z: String, rule: LingRule) -> String? {
        guard isZhi(z) else { return nil }
        switch rule {
        case .siji: return zhiWuxing(z)
        case .liuyue: return z == "未" ? "土" : sanhui.first { $0.zhi.contains(z) }?.fang
        }
    }
    static let wangxiangNames = ["旺", "相", "休", "囚", "死"]
    /// 某行在某月的旺相休囚死:当令者旺、令所生者相、生令者休、克令者囚、令所克者死
    /// (《三命通会》同篇:「如春木旺,旺则生火……故火相……故水休……故金囚……春木尅土则死」)。
    static func wangxiang(_ wx: String, monthZhi z: String, rule: LingRule) -> String? {
        guard let ling = lingWuxing(monthZhi: z, rule: rule), let r = relation(ling, wx) else { return nil }
        switch r {
        case .同: return "旺"
        case .生: return "相"
        case .被生: return "休"
        case .被克: return "囚"
        case .克: return "死"
        }
    }

    // MARK: 六十甲子与纳音

    /// 六十甲子(JIAZI):i → 干[i%10] + 支[i%12]。干支同奇偶才相配,故 60 不是 120。
    static let jiazi: [String] = (0..<60).map { gan[$0 % 10] + zhi[$0 % 12] }
    static func jiaziIndex(_ gz: String) -> Int? { jiazi.firstIndex(of: gz) }
    static func isValidGanZhi(_ gz: String) -> Bool { gz.count == 2 && jiaziIndex(gz) != nil }

    private static let nayin30 = [
        "海中金", "炉中火", "大林木", "路旁土", "剑锋金", "山头火",
        "涧下水", "城头土", "白蜡金", "杨柳木", "泉中水", "屋上土",
        "霹雳火", "松柏木", "长流水", "沙中金", "山下火", "平地木",
        "壁上土", "金箔金", "覆灯火", "天河水", "大驿土", "钗钏金",
        "桑柘木", "大溪水", "沙中土", "天上火", "石榴木", "大海水",
    ]
    /// 纳音(nayin):六十甲子两两一组,三十名(《三命通会》「总论纳音」)。
    static func nayin(_ gz: String) -> String? { jiaziIndex(gz).map { nayin30[$0 / 2] } }
    /// 纳音五行 = 纳音名末字(站内无单独函数;三十名末字恰为金木水火土之一)。
    static func nayinWuxing(_ gz: String) -> String? { nayin(gz).map { String($0.last!) } }

    // MARK: 遁干(年上起月、日上起时)

    /// 月干(monthGan,五虎遁,《三命通会·论遁月时》):寅月之干 = (年干序 mod 5) × 2 + 2,其后逐月顺推。
    static func monthGan(yearGan: String, monthZhi: String) -> String? {
        guard let y = ganIndex(yearGan), let m = zhiIndex(monthZhi) else { return nil }
        return gan[((y % 5) * 2 + 2 + (m - 2 + 12) % 12) % 10]
    }
    /// 时干(hourGan,五鼠遁,同篇):子时之干 = (日干序 mod 5) × 2,其后逐时顺推。
    static func hourGan(dayGan: String, hourZhi: String) -> String? {
        guard let d = ganIndex(dayGan), let h = zhiIndex(hourZhi) else { return nil }
        return gan[((d % 5) * 2 + h) % 10]
    }
    /// 钟点(0–23)→ 时支(hourToZhi):23 点起为子时。
    static func hourToZhi(_ hour: Int) -> String? {
        guard (0..<24).contains(hour) else { return nil }
        return zhi[((hour + 1) % 24) / 2]
    }

    // MARK: 十神

    /// 十神名(SHISHEN_NAMES),站内名称;规则一律用这一套。
    static let shishenNames = ["比肩", "劫财", "食神", "伤官", "偏财", "正财", "七杀", "正官", "偏印", "正印"]
    /// 别称:只收站内 concepts.json 明文写了的(「七杀」条:「克我而阴阳相同者,又称偏官、七煞」)。
    /// 书里另有印绶、枭神、倒食等叫法,站内没有对照表,不在此凭记忆补。
    static let shishenAliases: [String: [String]] = ["七杀": ["偏官", "七煞"]]
    private static let shishenTable: [Relation: (String, String)] = [
        .同: ("比肩", "劫财"), .生: ("食神", "伤官"), .克: ("偏财", "正财"),
        .被克: ("七杀", "正官"), .被生: ("偏印", "正印"),
    ]
    /// 十神(shishen):以日干为我,五种关系 × 阴阳同异;阴阳相同为前者(偏)、相异为后者(正)。
    static func shishen(day: String, other: String) -> String? {
        guard let a = ganWuxing(day), let b = ganWuxing(other), let r = relation(a, b),
              let pair = shishenTable[r], let ya = yinYang(day), let yb = yinYang(other) else { return nil }
        return ya == yb ? pair.0 : pair.1
    }
    /// 十神所属的那一类关系(shishenKind)。
    static func shishenKind(_ name: String) -> Relation? {
        shishenTable.first { $0.value.0 == name || $0.value.1 == name }?.key
    }

    // MARK: 地支藏干

    /// 藏干三位之名。站内只此一表(《渊海子平》藏干歌),无开关。
    static let cangGanRoles = ["本气", "中气", "余气"]
    private static let cangGanTable: [String: [String]] = [
        "子": ["癸"], "丑": ["己", "癸", "辛"], "寅": ["甲", "丙", "戊"], "卯": ["乙"],
        "辰": ["戊", "乙", "癸"], "巳": ["丙", "庚", "戊"], "午": ["丁", "己"], "未": ["己", "丁", "乙"],
        "申": ["庚", "壬", "戊"], "酉": ["辛"], "戌": ["戊", "辛", "丁"], "亥": ["壬", "甲"],
    ]
    /// 藏干(cangGan):顺序为本气、中气、余气。
    static func cangGan(_ z: String) -> [String]? { cangGanTable[z] }

    // MARK: 合冲刑害(站内有的全数照录;站内无「相破」,不移植)

    struct GanHe { let pair: [String]; let hua: String }
    struct LiuHe { let pair: [String]; let hua: String?; let note: String? }
    struct SanHe { let zhi: [String]; let ju: String }
    struct SanHui { let zhi: [String]; let fang: String }
    struct Xing { let zhi: [String]; let name: String; let isSelf: Bool }

    /// 天干五合(GAN_HE,《三命通会·论十干合》)。
    static let ganHe = [
        GanHe(pair: ["甲", "己"], hua: "土"), GanHe(pair: ["乙", "庚"], hua: "金"), GanHe(pair: ["丙", "辛"], hua: "水"),
        GanHe(pair: ["丁", "壬"], hua: "木"), GanHe(pair: ["戊", "癸"], hua: "火"),
    ]
    /// 地支六合(ZHI_LIUHE,《三命通会·论支元六合》)。午未之合诸书或云化土、或不言化,故 hua 为 nil、另存 note。
    static let liuhe = [
        LiuHe(pair: ["子", "丑"], hua: "土", note: nil), LiuHe(pair: ["寅", "亥"], hua: "木", note: nil),
        LiuHe(pair: ["卯", "戌"], hua: "火", note: nil), LiuHe(pair: ["辰", "酉"], hua: "金", note: nil),
        LiuHe(pair: ["巳", "申"], hua: "水", note: nil),
        LiuHe(pair: ["午", "未"], hua: nil, note: "午为太阳、未为太阴,诸书或云合而化土,或不言化"),
    ]
    /// 三合局(ZHI_SANHE,《三命通会·论支元三合》):一行之长生、帝旺、墓。
    static let sanhe = [
        SanHe(zhi: ["申", "子", "辰"], ju: "水"), SanHe(zhi: ["亥", "卯", "未"], ju: "木"),
        SanHe(zhi: ["寅", "午", "戌"], ju: "火"), SanHe(zhi: ["巳", "酉", "丑"], ju: "金"),
    ]
    /// 三会方(ZHI_SANHUI):同一方位(一季)三支。
    static let sanhui = [
        SanHui(zhi: ["寅", "卯", "辰"], fang: "木"), SanHui(zhi: ["巳", "午", "未"], fang: "火"),
        SanHui(zhi: ["申", "酉", "戌"], fang: "金"), SanHui(zhi: ["亥", "子", "丑"], fang: "水"),
    ]
    /// 六冲(ZHI_LIUCHONG,《三命通会·论冲击》):相隔六位、方位正对。
    static let liuchong = [["子", "午"], ["丑", "未"], ["寅", "申"], ["卯", "酉"], ["辰", "戌"], ["巳", "亥"]]
    /// 三刑(ZHI_XING,《三命通会·论三刑》)。
    static let xing = [
        Xing(zhi: ["寅", "巳", "申"], name: "无恩之刑", isSelf: false), Xing(zhi: ["丑", "戌", "未"], name: "恃势之刑", isSelf: false),
        Xing(zhi: ["子", "卯"], name: "无礼之刑", isSelf: false), Xing(zhi: ["辰", "午", "酉", "亥"], name: "自刑", isSelf: true),
    ]
    /// 六害(ZHI_LIUHAI,《三命通会·论六害》)。
    static let liuhai = [["子", "未"], ["丑", "午"], ["寅", "巳"], ["卯", "辰"], ["申", "亥"], ["酉", "戌"]]

    private static func pairHit(_ pairs: [[String]], _ a: String, _ b: String) -> Bool {
        pairs.contains { ($0[0] == a && $0[1] == b) || ($0[0] == b && $0[1] == a) }
    }
    static func isChong(_ a: String, _ b: String) -> Bool { pairHit(liuchong, a, b) }
    static func isHai(_ a: String, _ b: String) -> Bool { pairHit(liuhai, a, b) }
    static func isLiuhe(_ a: String, _ b: String) -> Bool { pairHit(liuhe.map(\.pair), a, b) }
    static func isGanHe(_ a: String, _ b: String) -> Bool { pairHit(ganHe.map(\.pair), a, b) }

    // MARK: 十二长生

    static let changshengNames = ["长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养"]
    private static let changshengStart: [String: String] = [
        "甲": "亥", "丙": "寅", "戊": "寅", "庚": "巳", "壬": "申",
        "乙": "午", "丁": "酉", "己": "酉", "辛": "子", "癸": "卯",
    ]
    /// 阴干的长生怎么排 —— 两说并存(design-v23 §4「阴干长生顺逆」)。
    enum ChangshengRule: String, CaseIterable {
        /// 阳干顺行、阴干逆行,火土同宫(丙戊同起寅、丁己同起酉)。《三命通会·论天干阴阳生死》「甲木生亥……」;
        /// 《子平真诠·论阴阳生死》主之。站内 changsheng 即此法(与 lunar-javascript 一致),站内排盘默认用它。
        case yangShunYinNi
        /// 阴阳同生同死:阴干不另立一轮,与同五行之阳干同生同死(乙同甲、丁同丙、己同戊、辛同庚、癸同壬)。
        /// 《滴天髓阐微》任氏驳「阳生阴死,阴生阳死」之说而主之。站内引擎无此开关(只在学堂 / 导读里交代),此处照其说补上。
        case tongShengTongSi
    }
    /// 某天干在某地支上的十二长生状态(changsheng)。
    static func changsheng(_ g: String, _ z: String, rule: ChangshengRule = .yangShunYinNi) -> String? {
        guard let gi = ganIndex(g), let zi = zhiIndex(z) else { return nil }
        let g0 = rule == .tongShengTongSi ? gan[gi - gi % 2] : g
        guard let s = changshengStart[g0].flatMap(zhiIndex) else { return nil }
        let forward = rule == .tongShengTongSi || gi % 2 == 0
        return changshengNames[forward ? (zi - s + 12) % 12 : (s - zi + 12) % 12]
    }

    // MARK: 节气定月(只到对应表,不做历法)

    /// 十二「节」(JIE_OF_MONTH,非中气):立春起寅月,其后每节换一月(《三命通会·论四时节气》)。
    static let jieOfMonth = ["立春", "惊蛰", "清明", "立夏", "芒种", "小暑", "立秋", "白露", "寒露", "立冬", "大雪", "小寒"]
    /// 某节起的月支。
    static func monthZhi(ofJie jie: String) -> String? { jieOfMonth.firstIndex(of: jie).map { zhi[($0 + 2) % 12] } }
    /// 某月支从哪个节起。
    static func jie(ofMonthZhi z: String) -> String? { zhiIndex(z).map { jieOfMonth[($0 - 2 + 12) % 12] } }

    // MARK: 二十四节气(节与中气)

    /// 一节一气。节换月(jieOfMonth),中气不换月。
    struct Term: Equatable {
        let name: String
        let isJie: Bool
        /// 这一节 / 气所在的月(月支)。
        let monthZhi: String
    }
    /// 十二中气,与 jieOfMonth 一一相配:《三命通会·论人元司事》逐月起句「立春雨水」「惊蛰春分」……「小寒大寒」,
    /// 前二字为节、后二字为中气(夹具 mingli-kit-fixtures.json 的 jieqi24 由脚本从这一篇原文解析、并与 JIE_OF_MONTH 逐一核对)。
    static let zhongqiOfMonth = ["雨水", "春分", "谷雨", "小满", "夏至", "大暑", "处暑", "秋分", "霜降", "小雪", "冬至", "大寒"]
    /// 二十四节气,立春起(下标 0 = 立春,偶数为节、奇数为中气)。
    static let jieqi24: [Term] = (0..<24).map { i in
        let m = i / 2
        return Term(name: i % 2 == 0 ? jieOfMonth[m] : zhongqiOfMonth[m], isJie: i % 2 == 0, monthZhi: zhi[(m + 2) % 12])
    }
    /// 原文里这一对节气的写法(「立春雨水」),出处回查用。
    static func jieqiPair(monthZhi z: String) -> String? {
        guard let i = zhiIndex(z) else { return nil }
        let m = (i - 2 + 12) % 12
        return jieOfMonth[m] + zhongqiOfMonth[m]
    }

    // MARK: 旬与旬空

    /// 这一柱所在的旬(旬首「甲子」「甲戌」……):六十甲子十柱一旬。
    static func xun(_ gz: String) -> String? { jiaziIndex(gz).map { jiazi[$0 - $0 % 10] } }
    /// 旬空:一旬十柱,地支只走过十位,余下两位为空(《三命通会》「甲子旬中，戌亥为空亡」「甲辰旬以寅卯为空亡」)。
    static func xunKong(_ gz: String) -> [String]? {
        guard let x = xun(gz), let z0 = zhiIndex(String(x.last!)) else { return nil }
        return [zhi[(z0 + 10) % 12], zhi[(z0 + 11) % 12]]
    }

    // MARK: 三刑的方向

    /// 「谁刑谁」:《三命通会·论三刑》「寅刑巳」「巳刑申」「申刑寅」「丑刑戍(戌)」「戍刑未」「未刑丑」「子刑卯」「卯刑子」。
    /// kw 为原文写法(底本「戌」多作「戍」,照录)。自刑(辰午酉亥)不在此列。
    struct XingArrow: Equatable { let from: String; let to: String; let kw: String }
    static let xingArrows = [
        XingArrow(from: "寅", to: "巳", kw: "寅刑巳"), XingArrow(from: "巳", to: "申", kw: "巳刑申"), XingArrow(from: "申", to: "寅", kw: "申刑寅"),
        XingArrow(from: "丑", to: "戌", kw: "丑刑戌"), XingArrow(from: "戌", to: "未", kw: "戍刑未"), XingArrow(from: "未", to: "丑", kw: "未刑丑"),
        XingArrow(from: "子", to: "卯", kw: "子刑卯"), XingArrow(from: "卯", to: "子", kw: "卯刑子"),
    ]

    // MARK: 十二长生的次第

    /// 这个干从长生到养,十二位依次落在哪一支。
    static func changshengOrder(_ g: String, rule: ChangshengRule = .yangShunYinNi) -> [String]? {
        guard isGan(g) else { return nil }
        let out = changshengNames.compactMap { st in zhi.first { changsheng(g, $0, rule: rule) == st } }
        return out.count == 12 ? out : nil
    }
    /// 这个干的十二长生是顺行(子→丑→寅)还是逆行。
    static func changshengForward(_ g: String, rule: ChangshengRule = .yangShunYinNi) -> Bool? {
        guard let gi = ganIndex(g) else { return nil }
        return rule == .tongShengTongSi || gi % 2 == 0
    }

    // MARK: 四柱

    static let pillarNames = ["年", "月", "日", "时"]

    /// 四个干支(数组,或以空白 / 逗号 / 顿号分隔的串)→ 四柱;不合法返回 nil(parsePillars)。
    static func parsePillars(_ s: String) -> [String]? {
        let seps: Set<Character> = [",", "，", "、", "　"]
        let parts = s.split { $0.isWhitespace || seps.contains($0) }.map(String.init)
        return parsePillars(parts)
    }
    static func parsePillars(_ arr: [String]) -> [String]? {
        arr.count == 4 && arr.allSatisfy(isValidGanZhi) ? arr : nil
    }

    struct Chart: Equatable {
        struct GanCell: Equatable { let char: String; let wuxing: String; let yinyang: String; let shishen: String }
        struct ZhiCell: Equatable { let char: String; let wuxing: String; let yinyang: String }
        struct Cang: Equatable { let char: String; let wuxing: String; let shishen: String }
        struct Pillar: Equatable {
            let name: String          // 年 / 月 / 日 / 时
            let ganzhi: String
            let gan: GanCell          // 日柱天干的 shishen 为「日主」
            let zhi: ZhiCell
            let cangGan: [Cang]       // 本气、中气、余气,各带对日干的十神
            let nayin: String
            let changsheng: String    // 日干在此支的十二长生
        }
        let dayGan: String
        let dayWuxing: String
        let pillars: [Pillar]
        /// 五行计数:天干四 + 地支四(按支本身五行),藏干不计。键为五行,五个键俱全。
        let wuxingCount: [String: Int]
        /// 原书紧跟四柱所列的大运,原样照列(不推算)。
        let dayun: [String]
    }

    /// 四柱 → 排盘结构(analyzePillars)。**只到结构为止,不含任何断语。**
    static func analyze(_ input: [String], dayun: [String] = [], changshengRule: ChangshengRule = .yangShunYinNi) -> Chart? {
        guard let gzs = parsePillars(input) else { return nil }
        let dayGan = String(gzs[2].first!)
        var count = Dictionary(uniqueKeysWithValues: wuxing.map { ($0, 0) })
        var out: [Chart.Pillar] = []
        for (i, gz) in gzs.enumerated() {
            let g = String(gz.first!), z = String(gz.last!)
            guard let gw = ganWuxing(g), let gy = yinYang(g), let zw = zhiWuxing(z), let zy = yinYang(z),
                  let ss = i == 2 ? "日主" : shishen(day: dayGan, other: g),
                  let cg = cangGan(z), let ny = nayin(gz), let cs = changsheng(dayGan, z, rule: changshengRule) else { return nil }
            let cang = cg.map { Chart.Cang(char: $0, wuxing: ganWuxing($0)!, shishen: shishen(day: dayGan, other: $0)!) }
            out.append(Chart.Pillar(name: pillarNames[i], ganzhi: gz,
                                    gan: .init(char: g, wuxing: gw, yinyang: gy, shishen: ss),
                                    zhi: .init(char: z, wuxing: zw, yinyang: zy),
                                    cangGan: cang, nayin: ny, changsheng: cs))
            count[gw, default: 0] += 1
            count[zw, default: 0] += 1
        }
        return Chart(dayGan: dayGan, dayWuxing: ganWuxing(dayGan)!, pillars: out, wuxingCount: count, dayun: dayun)
    }

    // MARK: 正文里的四柱

    struct Hit: Equatable {
        let index: Int        // UTF-16 下标(与站内 JS 的 match.index 同)
        let raw: String
        let pillars: [String]
    }
    // JS 正则 \s 认的空白 + 全角空格 / 顿号 / 逗号(PILLARS_RE 的 SEP)
    private static func isSep(_ u: Unicode.Scalar) -> Bool {
        switch u.value {
        case 0x09...0x0D, 0x20, 0xA0, 0x1680, 0x2000...0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0xFEFF: return true
        default: return "、,，".unicodeScalars.contains(u)
        }
    }
    private static let ganScalars = Set(gan.map { $0.unicodeScalars.first! })
    private static let zhiScalars = Set(zhi.map { $0.unicodeScalars.first! })

    /// 从一段文字里找出所有合法四柱(findPillars):四个「干支」之间各至多一个分隔符;
    /// 照站内 PILLARS_RE 全局匹配的走法(自左而右、不重叠,匹配上但阴阳不相配的整段跳过、不另算)。
    static func findPillars(_ text: String) -> [Hit] {
        let u = Array(text.unicodeScalars)
        var off = [Int](repeating: 0, count: u.count + 1)
        for (i, s) in u.enumerated() { off[i + 1] = off[i] + (s.value > 0xFFFF ? 2 : 1) }
        func gzAt(_ p: Int) -> Bool { p + 1 < u.count && ganScalars.contains(u[p]) && zhiScalars.contains(u[p + 1]) }
        var out: [Hit] = []
        var p = 0
        while p < u.count {
            guard gzAt(p) else { p += 1; continue }
            var starts = [p], q = p + 2, ok = true
            for _ in 0..<3 {
                if q < u.count, isSep(u[q]), gzAt(q + 1) { q += 1 }
                guard gzAt(q) else { ok = false; break }
                starts.append(q); q += 2
            }
            guard ok else { p += 1; continue }
            let gzs = starts.map { String(String.UnicodeScalarView(u[$0..<$0 + 2])) }
            if gzs.allSatisfy(isValidGanZhi) {
                out.append(Hit(index: off[p], raw: String(String.UnicodeScalarView(u[p..<q])), pillars: gzs))
            }
            p = q
        }
        return out
    }

    /// 一段是否纯干支(splitGanzhiChunks):去空白 / 顿号 / 逗号后两字一组,每组都是合法干支才返回各组,否则 nil。
    static func ganzhiChunks(_ text: String) -> [String]? {
        let drop: Set<Character> = ["、", "，", ","]
        let compact = Array(text.filter { !$0.isWhitespace && !drop.contains($0) })
        guard !compact.isEmpty, compact.count % 2 == 0 else { return nil }
        var out: [String] = []
        for i in stride(from: 0, to: compact.count, by: 2) {
            let gz = String(compact[i...i + 1])
            guard isValidGanZhi(gz) else { return nil }
            out.append(gz)
        }
        return out
    }

    /// 命例段(《滴天髓阐微》竖排命例,管线 mergeGanzhiRuns 合成的一段):整段纯干支、至少四个 → 前四为年月日时,
    /// 其余为原书所列大运(原样,可能为空)。不是命例段返回 nil。
    static func caseSeg(_ text: String) -> (pillars: [String], dayun: [String])? {
        guard let c = ganzhiChunks(text), c.count >= 4 else { return nil }
        return (Array(c[0..<4]), Array(c[4...]))
    }
}
