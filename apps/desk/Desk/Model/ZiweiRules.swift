import Foundation

/// 《紫微斗数全书》卷二「安身命例」(ziwei 第 57 章)的十二宫安星(观数第 5 批收尾;规格 docs/desk-mingli-interactive-design.md §5 紫微一行)。
/// 纯函数,逐条照站内 src/features/shared/ziwei/anxing.js(唯一真源)移植:每走一步记一条 Step,带 ruleId(对规则表)与 qk
/// (对规则表里该条 quotes 的键,指到这一步具体用到的那句原文)。底本文字里没有的四步(按局安紫微、天府、火铃按时顺数、大限起岁)
/// 取通行安法,规则表标 source「通行法」。照本书的写法:闰月按下月、魁钺「六辛逢虎马」「丙丁猪狗位」、四化(戊右弼科、庚阴科同忌、
/// 壬府科)、长生只分男女、大限从父母 / 兄弟宫起。
/// 规则表是站内 src/data/mingli/ziwei-anxing.json 的逐字拷贝,随 App 带(Desk/Model/ziwei-anxing.json,由
/// scripts/desk/study/derive-ziwei-fixtures.mjs 写出);DeskTests/ZiweiRulesTests 拿同一脚本出的 606 例逐项对拍、回查原文分句。
/// 铁律:只排结构,不出断语——这里不产生任何吉凶文字。约定:地支下标 0 = 子 … 11 = 亥;宫位一律以地支字记。
enum ZiweiRules {
    static let gan = GanzhiRules.gan, zhi = GanzhiRules.zhi
    static func m12(_ n: Int) -> Int { ((n % 12) + 12) % 12 }
    static func z(_ i: Int) -> String { zhi[m12(i)] }
    private static func zi(_ s: String) -> Int { GanzhiRules.zhiIndex(s) ?? 0 }

    /// 书 id 与安星所在的章(卷二「安身命例」)。
    static let book = "ziwei"
    static let chapter = 57

    /// 十二宫:自命宫起逆转(本书「男女俱从逆转」)。
    static let palaceNames = ["命宫", "兄弟", "妻妾", "子女", "财帛", "疾厄", "迁移", "奴仆", "官禄", "田宅", "福德", "父母"]
    /// 六十花甲子纳音(名依本书纳音歌:剑峰、桑拓,与 GanzhiRules 的三命写法不同;两两一组)。
    static let nayinNames = [
        "海中金", "炉中火", "大林木", "路旁土", "剑峰金", "山头火",
        "涧下水", "城头土", "白蜡金", "杨柳木", "泉中水", "屋上土",
        "霹雳火", "松柏木", "长流水", "沙中金", "山下火", "平地木",
        "壁上土", "金箔金", "覆灯火", "天河水", "大驿土", "钗钏金",
        "桑拓木", "大溪水", "沙中土", "天上火", "石榴木", "大海水",
    ]
    static let jiazi = GanzhiRules.jiazi
    /// 五行局:水二、木三、金四、土五、火六。
    static let juNum: [String: Int] = ["水": 2, "木": 3, "金": 4, "土": 5, "火": 6]
    static let juName: [String: String] = ["水": "水二局", "木": "木三局", "金": "金四局", "土": "土五局", "火": "火六局"]

    static let mainStars = ["紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府", "太阴", "贪狼", "巨门", "天相", "天梁", "七杀", "破军"]
    static let auxStars = ["文昌", "文曲", "左辅", "右弼", "天魁", "天钺", "禄存", "天马"]
    static let shaStars = ["擎羊", "陀罗", "火星", "铃星", "天空", "地劫"]
    /// 主星 / 辅星 / 煞 / 杂(其余:天刑天姚、三台八座、天哭天虚、龙池凤阁、台辅封诰、红鸾天喜、天伤天使、截路、旬空)。
    static func starKind(_ name: String) -> String {
        if mainStars.contains(name) { return "主星" }
        if auxStars.contains(name) { return "辅星" }
        if shaStars.contains(name) { return "煞" }
        return "杂"
    }
    static let kindOrder = ["主星", "辅星", "煞", "杂"]

    static let changshengNames = ["长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养"]
    /// 博士十二神:本书歌作「天耗」「宫府」,下文作「大小耗」「官府」,此取后者。
    static let boshiNames = ["博士", "力士", "青龙", "小耗", "将军", "奏书", "蜚廉", "喜神", "病符", "大耗", "伏兵", "官府"]

    // 起五行寅(五虎遁):年干 → 寅宫天干
    private static let yinGan: [String: String] = ["甲": "丙", "己": "丙", "乙": "戊", "庚": "戊", "丙": "庚", "辛": "庚", "丁": "壬", "壬": "壬", "戊": "甲", "癸": "甲"]
    private static let wuhuQk: [String: String] = ["甲": "甲己", "己": "甲己", "乙": "乙庚", "庚": "乙庚", "丙": "丙辛", "辛": "丙辛", "丁": "丁壬", "壬": "丁壬", "戊": "戊癸", "癸": "戊癸"]
    // 年支三合四组(天马、火铃、小限按此分)
    private static let sanheOf: [String: String] = ["寅": "寅午戌", "午": "寅午戌", "戌": "寅午戌", "申": "申子辰", "子": "申子辰", "辰": "申子辰",
                                                     "巳": "巳酉丑", "酉": "巳酉丑", "丑": "巳酉丑", "亥": "亥卯未", "卯": "亥卯未", "未": "亥卯未"]
    private static let tianma: [String: String] = ["寅午戌": "申", "申子辰": "寅", "巳酉丑": "亥", "亥卯未": "巳"]
    private static let huolingQi: [String: (String, String)] = ["寅午戌": ("丑", "卯"), "申子辰": ("寅", "戌"), "巳酉丑": ("卯", "戌"), "亥卯未": ("酉", "戌")]
    private static let xiaoxianQi: [String: String] = ["寅午戌": "辰", "申子辰": "戌", "巳酉丑": "未", "亥卯未": "丑"]
    private static let lucun: [String: String] = ["甲": "寅", "乙": "卯", "丙": "巳", "戊": "巳", "丁": "午", "己": "午", "庚": "申", "辛": "酉", "壬": "亥", "癸": "子"]
    private static let lucunQk: [String: String] = ["甲": "甲", "乙": "乙", "丙": "丙戊", "戊": "丙戊", "丁": "丁己", "己": "丁己", "庚": "庚", "辛": "辛", "壬": "壬", "癸": "癸"]
    /// 魁钺:本书「甲戊庚牛羊,乙己鼠猴乡,六辛逢虎马,壬癸免(兔)蛇藏,丙丁猪狗位」,先魁后钺,照书。
    private static let kuiyue: [String: (String, String)] = ["甲": ("丑", "未"), "戊": ("丑", "未"), "庚": ("丑", "未"), "乙": ("子", "申"), "己": ("子", "申"),
                                                             "辛": ("寅", "午"), "壬": ("卯", "巳"), "癸": ("卯", "巳"), "丙": ("亥", "戌"), "丁": ("亥", "戌")]
    private static let kuiyueQk: [String: String] = ["甲": "甲戊庚", "戊": "甲戊庚", "庚": "甲戊庚", "乙": "乙己", "己": "乙己", "辛": "辛", "壬": "壬癸", "癸": "壬癸", "丙": "丙丁", "丁": "丙丁"]
    private static let jielu: [String: (String, String)] = ["甲": ("申", "酉"), "己": ("申", "酉"), "乙": ("午", "未"), "庚": ("午", "未"), "丙": ("辰", "巳"),
                                                            "辛": ("辰", "巳"), "丁": ("寅", "卯"), "壬": ("寅", "卯"), "戊": ("子", "丑"), "癸": ("子", "丑")]
    /// 四化(禄、权、科、忌),照本书「安禄权科忌四星变化诀」。
    static let sihua: [String: [String]] = [
        "甲": ["廉贞", "破军", "武曲", "太阳"],
        "乙": ["天机", "天梁", "紫微", "太阴"],
        "丙": ["天同", "天机", "文昌", "廉贞"],
        "丁": ["太阴", "天同", "天机", "巨门"],
        "戊": ["贪狼", "太阴", "右弼", "天机"],
        "己": ["武曲", "贪狼", "天梁", "文曲"],
        "庚": ["太阳", "武曲", "太阴", "天同"],
        "辛": ["巨门", "太阳", "文曲", "文昌"],
        "壬": ["天梁", "紫微", "天府", "武曲"],
        "癸": ["破军", "巨门", "太阴", "贪狼"],
    ]
    static let hua = ["禄", "权", "科", "忌"]
    /// 长生:火局寅、木局亥、水局申、金局巳、土局申起长生。
    private static let changshengQi: [String: String] = ["火": "寅", "木": "亥", "水": "申", "金": "巳", "土": "申"]
    // 命主(按命宫地支)、身主(按生年地支)
    private static let mingzhu: [String: String] = ["子": "贪狼", "丑": "巨门", "亥": "巨门", "寅": "禄存", "戌": "禄存", "卯": "文曲", "酉": "文曲", "辰": "廉贞", "申": "廉贞", "巳": "武曲", "未": "武曲", "午": "破军"]
    private static let mingzhuQk: [String: String] = ["子": "子", "丑": "丑亥", "亥": "丑亥", "寅": "寅戌", "戌": "寅戌", "卯": "卯酉", "酉": "卯酉", "辰": "辰申", "申": "辰申", "巳": "巳未", "未": "巳未", "午": "午"]
    private static let shenzhu: [String: String] = ["子": "火星", "午": "火星", "丑": "天相", "未": "天相", "寅": "天梁", "申": "天梁", "卯": "天同", "酉": "天同", "辰": "文昌", "戌": "文昌", "巳": "天机", "亥": "天机"]
    private static let shenzhuQk: [String: String] = ["子": "子午", "午": "子午", "丑": "丑未", "未": "丑未", "寅": "寅申", "申": "寅申", "卯": "卯酉", "酉": "卯酉", "辰": "辰戌", "戌": "辰戌", "巳": "巳亥", "亥": "巳亥"]

    /// 纳音:干支 → (名, 五行, 该组头一个干支——规则表 quotes 的键)。
    static func nayin(_ gz: String) -> (name: String, wuxing: String, head: String)? {
        guard let i = jiazi.firstIndex(of: gz) else { return nil }
        let k = i / 2, name = nayinNames[k]
        return (name, String(name.last!), jiazi[k * 2])
    }

    /// 按局安紫微(通行算法):日数补到能被局数整除,商从寅起数;补的数为奇数则退、偶数则进。pos = 紫微所在地支下标。
    static func ziweiPos(_ n: Int, day: Int) -> (pos: Int, q: Int, k: Int) {
        var k = 0
        while (day + k) % n != 0 { k += 1 }
        let q = (day + k) / n
        return (m12(2 + q - 1 + (k % 2 == 1 ? -k : k)), q, k)
    }
    /// 天府:与紫微以寅申为轴对称(通行法)。
    static func tianfuPos(_ ziwei: Int) -> Int { m12(4 - ziwei) }

    // MARK: 输入与结果

    struct Input: Equatable, Hashable {
        var yearGan: String
        var yearZhi: String
        /// 农历月 1–12(闰月另以 leap 标)
        var month: Int
        var leap: Bool = false
        /// 农历日 1–30
        var day: Int
        /// 时辰地支下标 0 = 子 … 11 = 亥
        var hour: Int
        /// 「男」或「女」
        var gender: String
        var yearGZ: String { yearGan + yearZhi }
        /// 书中自举之例:甲年正月初一子时生(命在寅、火局、紫微在酉)。
        static let bookExample = Input(yearGan: "甲", yearZhi: "子", month: 1, day: 1, hour: 0, gender: "男")
    }
    struct Star: Equatable, Hashable {
        var name: String
        var kind: String
        /// 安这颗星的规则 id
        var rule: String
        /// 生年四化:禄权科忌之一
        var hua: String? = nil
    }
    struct Palace: Equatable {
        var zhi: String
        var gan: String
        var name: String
        var isMing: Bool
        var isShen: Bool
        var stars: [Star]
        var changsheng: String
        var boshi: String
        /// 大限(虚岁,管十年)
        var daxian: (from: Int, to: Int)
        /// 该宫小限的第一个岁数(1–12),此后每 12 年一轮
        var xiaoxian: Int
        static func == (a: Palace, b: Palace) -> Bool {
            a.zhi == b.zhi && a.gan == b.gan && a.name == b.name && a.isMing == b.isMing && a.isShen == b.isShen && a.stars == b.stars
                && a.changsheng == b.changsheng && a.boshi == b.boshi && a.daxian == b.daxian && a.xiaoxian == b.xiaoxian
        }
    }
    struct Step: Equatable {
        var ruleId: String
        /// 这一步安出了什么(白话一句)
        var result: String
        /// 怎么数来的
        var basis: String
        /// 这一步动到的宫(地支)
        var touched: [String]
        /// 规则表该条 quotes 的键(这一步具体用到的那句原文),无则 nil
        var qk: String?
        /// 这一步用了异文读法(规则表 variants 的 id,如魁钺「taben」);照本书为 nil
        var variant: String? = nil
    }
    struct Ju: Equatable { var name: String; var n: Int; var wuxing: String; var nayin: String }
    struct Chart {
        var input: Input
        /// 闰月归月后实际所用之月
        var month: Int
        /// 「阳男阴女」或「阴男阳女」
        var shunNi: String
        /// 按子丑寅…亥排
        var palaces: [Palace]
        var mingGong: String
        var shenGong: String
        var ju: Ju
        var ziwei: String
        var tianfu: String
        /// 禄 / 权 / 科 / 忌 → 星名
        var sihua: [String: String]
        var mingzhu: String
        var shenzhu: String
        var steps: [Step]
        /// 传入的异文读法:规则 id → 读法 id(照本书为空)
        var variants: [String: String] = [:]
        /// 阳男 / 阴女 / 阴男 / 阳女
        var yinyangName: String {
            let yang = (GanzhiRules.ganIndex(input.yearGan) ?? 0) % 2 == 0
            return (yang ? "阳" : "阴") + input.gender
        }
        func palace(_ z: String) -> Palace? { palaces.first { $0.zhi == z } }
        func step(_ ruleId: String) -> Int? { steps.firstIndex { $0.ruleId == ruleId } }
        /// 某颗星在哪一宫。
        func whereIs(_ star: String) -> String? { palaces.first { $0.stars.contains { $0.name == star } }?.zhi }
    }

    // MARK: 安星

    /// 安十二宫诸星。不合法的输入(干支阴阳不配、月日越界、性别不是男女)给 nil。
    /// variants:异文读法,规则 id → 规则表该条 variants 里的一组(目前只认「kuiyue」);不给即照本书。
    /// 用到异文的那一步记 variant = 该组 id、basis 后缀「(他本)」,qk 仍指本书那一句(与站内 anxing(input, { variants }) 同)。
    static func anxing(_ input: Input, variants: [String: Table.Variant] = [:]) -> Chart? {
        let yearGan = input.yearGan, yearZhi = input.yearZhi, month = input.month, day = input.day, gender = input.gender, leap = input.leap
        guard let gi = GanzhiRules.ganIndex(yearGan), let yz = GanzhiRules.zhiIndex(yearZhi), gi % 2 == yz % 2,
              (1...12).contains(month), (1...30).contains(day), gender == "男" || gender == "女", (0..<12).contains(input.hour),
              let sanhe = sanheOf[yearZhi] else { return nil }
        let h = input.hour
        let yangYear = gi % 2 == 0
        let male = gender == "男"
        let shunNi = yangYear == male ? "阳男阴女" : "阴男阳女"     // 阳男、阴女同属一类

        var steps: [Step] = []
        var stars: [[Star]] = Array(repeating: [], count: 12)
        func step(_ ruleId: String, _ result: String, _ basis: String, _ touched: [Int] = [], _ qk: String? = nil) {
            steps.append(Step(ruleId: ruleId, result: result, basis: basis, touched: touched.map(z), qk: qk))
        }
        func put(_ pos: Int, _ name: String, _ rule: String) { stars[m12(pos)].append(Star(name: name, kind: starKind(name), rule: rule)) }
        let H = zhi[h]

        // ── 闰月归月 ──
        let m = leap ? (month % 12) + 1 : month
        step("runyue", leap ? "闰\(month)月按\(m)月起" : "\(month)月,非闰月", leap ? "闰\(month)月 → \(m)月" : "生月 \(month)")

        // ── 命宫、身宫 ──
        let monthPos = m12(2 + m - 1)
        let ming = m12(monthPos - h), shen = m12(monthPos + h)
        step("ming", "命宫在" + z(ming), "自寅顺数到生月 \(m) 得" + z(monthPos) + ";于" + z(monthPos) + "起子时,逆数到" + H + "时", [ming])
        step("shen", "身宫在" + z(shen), "于" + z(monthPos) + "起子时,顺数到" + H + "时", [shen])

        // ── 十二宫 ──
        var names = Array(repeating: "", count: 12)
        for i in 0..<12 { names[m12(ming - i)] = palaceNames[i] }
        step("gong12", "自命宫" + z(ming) + "逆排十二宫", "命宫在" + z(ming) + ",逆行", (0..<12).map { ming - $0 })

        // ── 宫干 ──
        let yg = yinGan[yearGan]!
        let yinGanIdx = GanzhiRules.ganIndex(yg)!
        var gans = Array(repeating: "", count: 12)
        for i in 0..<12 { gans[m12(2 + i)] = gan[(yinGanIdx + i) % 10] }
        step("gonggan", "寅宫起" + yg + ",顺排十二宫干", "年干" + yearGan, (0..<12).map { 2 + $0 }, wuhuQk[yearGan])

        // ── 纳音、五行局 ──
        let mingGZ = gans[ming] + zhi[ming]
        guard let ny = nayin(mingGZ), let n = juNum[ny.wuxing], let jn = juName[ny.wuxing] else { return nil }
        step("nayin", "命宫" + mingGZ + ",纳音" + ny.name, "命宫干支 " + mingGZ, [ming], ny.head)
        let ju = Ju(name: jn, n: n, wuxing: ny.wuxing, nayin: ny.name)
        step("ju", ju.name, "纳音五行属" + ny.wuxing, [], ny.wuxing)

        // ── 紫微(通行算法) ──
        let zw = ziweiPos(n, day: day)
        step("ziwei", "紫微在" + z(zw.pos),
             zw.k == 0
                ? "\(day) 日 \u{F7} \(n) = \(zw.q),自寅数 \(zw.q) 位"
                : "\(day) 日补 \(zw.k) 成 \(day + zw.k),\u{F7} \(n) = \(zw.q),自寅数 \(zw.q) 位得" + z(2 + zw.q - 1) + ";补数 \(zw.k) 为" + (zw.k % 2 == 1 ? "奇,退" : "偶,进") + " \(zw.k) 位",
             [zw.pos], "\(n)-\(day)")
        put(zw.pos, "紫微", "ziwei")

        // ── 紫微系(逆) ──
        let zwXi: [(String, Int)] = [("天机", 1), ("太阳", 3), ("武曲", 4), ("天同", 5), ("廉贞", 8)]
        for (s, d) in zwXi { put(zw.pos - d, s, "ziwei-xi") }
        step("ziwei-xi", zwXi.map { $0.0 + z(zw.pos - $0.1) }.joined(separator: " "), "紫微在" + z(zw.pos) + ",逆行", zwXi.map { zw.pos - $0.1 })

        // ── 天府(通行:寅申为轴与紫微对称) ──
        let tf = tianfuPos(zw.pos)
        put(tf, "天府", "tianfu")
        step("tianfu", "天府在" + z(tf), "紫微在" + z(zw.pos) + ",寅申为轴取对称", [tf])

        // ── 天府系(顺) ──
        let tfXi: [(String, Int)] = [("太阴", 1), ("贪狼", 2), ("巨门", 3), ("天相", 4), ("天梁", 5), ("七杀", 6), ("破军", 10)]
        for (s, d) in tfXi { put(tf + d, s, "tianfu-xi") }
        step("tianfu-xi", tfXi.map { $0.0 + z(tf + $0.1) }.joined(separator: " "), "天府在" + z(tf) + ",顺行", tfXi.map { tf + $0.1 })

        // ── 时系 ──
        let chang = m12(10 - h), qu = m12(4 + h)
        put(chang, "文昌", "changqu"); put(qu, "文曲", "changqu")
        step("changqu", "文昌" + z(chang) + " 文曲" + z(qu), H + "时:戌起子逆数\u{3001}辰起子顺数", [chang, qu])

        let jie = m12(11 + h), kong = m12(11 - h)
        put(kong, "天空", "kongjie"); put(jie, "地劫", "kongjie")
        step("kongjie", "地劫" + z(jie) + " 天空" + z(kong), H + "时:亥起子,劫顺\u{3001}空逆", [jie, kong])

        let (huoQi, lingQi) = huolingQi[sanhe]!
        step("huoling-qi", "火星起" + huoQi + " 铃星起" + lingQi, "生年" + yearZhi + ",属" + sanhe, [zi(huoQi), zi(lingQi)], sanhe)
        let huo = m12(zi(huoQi) + h), ling = m12(zi(lingQi) + h)
        put(huo, "火星", "huoling-shi"); put(ling, "铃星", "huoling-shi")
        step("huoling-shi", "火星" + z(huo) + " 铃星" + z(ling), "各于起宫起子时,顺数到" + H + "时", [huo, ling])

        let taifu = m12(6 + h)
        put(taifu, "台辅", "taifu")
        step("taifu", "台辅在" + z(taifu), "午起子,顺数到" + H + "时", [taifu])
        let feng = m12(2 + h)
        put(feng, "封诰", "fenggao")
        step("fenggao", "封诰在" + z(feng), "寅起子,顺数到" + H + "时", [feng])

        // ── 月系 ──
        let fu = m12(4 + m - 1), bi = m12(10 - (m - 1))
        put(fu, "左辅", "fubi"); put(bi, "右弼", "fubi")
        step("fubi", "左辅" + z(fu) + " 右弼" + z(bi), "生月 \(m):辰起正月顺数\u{3001}戌起正月逆数", [fu, bi])
        let xing = m12(9 + m - 1), yao = m12(1 + m - 1)
        put(xing, "天刑", "xingyao"); put(yao, "天姚", "xingyao")
        step("xingyao", "天刑" + z(xing) + " 天姚" + z(yao), "生月 \(m):酉\u{3001}丑各起正月顺数", [xing, yao])

        // ── 日系 ──
        let tai = m12(fu + day - 1), zuo = m12(bi - (day - 1))
        put(tai, "三台", "taizuo"); put(zuo, "八座", "taizuo")
        step("taizuo", "三台" + z(tai) + " 八座" + z(zuo), "生日 \(day):左辅宫起初一顺数\u{3001}右弼宫起初一逆数", [tai, zuo])

        // ── 年干系 ──
        let lu = zi(lucun[yearGan]!)
        put(lu, "禄存", "lucun")
        step("lucun", "禄存在" + z(lu), "年干" + yearGan, [lu], lucunQk[yearGan])
        put(lu + 1, "擎羊", "yangtuo"); put(lu - 1, "陀罗", "yangtuo")
        step("yangtuo", "擎羊" + z(lu + 1) + " 陀罗" + z(lu - 1), "禄存在" + z(lu) + ",前一位擎羊\u{3001}后一位陀罗", [lu + 1, lu - 1])
        let kyVar = variants["kuiyue"]
        let kyOver = kyVar?.place[yearGan].flatMap { $0.count == 2 ? ($0[0], $0[1]) : nil }
        let (kuiZ, yueZ) = kyOver ?? kuiyue[yearGan]!
        let kui = zi(kuiZ), yue = zi(yueZ)
        put(kui, "天魁", "kuiyue"); put(yue, "天钺", "kuiyue")
        step("kuiyue", "天魁" + z(kui) + " 天钺" + z(yue), "年干" + yearGan + (kyOver != nil ? "(" + (kyVar?.label ?? "") + ")" : ""), [kui, yue], kuiyueQk[yearGan])
        if kyOver != nil { steps[steps.count - 1].variant = kyVar?.id }
        let jl = [zi(jielu[yearGan]!.0), zi(jielu[yearGan]!.1)]
        for p in jl { put(p, "截路", "jielu") }
        step("jielu", "截路在" + jl.map(z).joined(separator: "\u{3001}"), "年干" + yearGan, jl, wuhuQk[yearGan])

        // ── 年支系 ──
        let ma = zi(tianma[sanhe]!)
        put(ma, "天马", "tianma")
        step("tianma", "天马在" + z(ma), "生年" + yearZhi + ",属" + sanhe, [ma], sanhe)
        let ku = m12(6 - yz), xu = m12(6 + yz)
        put(ku, "天哭", "kuxu"); put(xu, "天虚", "kuxu")
        step("kuxu", "天哭" + z(ku) + " 天虚" + z(xu), "午起子年,哭逆\u{3001}虚顺数到" + yearZhi, [ku, xu])
        let long = m12(4 + yz), feng2 = m12(10 - yz)
        put(long, "龙池", "longfeng"); put(feng2, "凤阁", "longfeng")
        step("longfeng", "龙池" + z(long) + " 凤阁" + z(feng2), "辰起子年顺\u{3001}戌起子年逆,数到" + yearZhi, [long, feng2])
        let luan = m12(3 - yz), xi = m12(luan + 6)
        put(luan, "红鸾", "luanxi"); put(xi, "天喜", "luanxi")
        step("luanxi", "红鸾" + z(luan) + " 天喜" + z(xi), "卯起子年逆数到" + yearZhi + ";天喜在对宫", [luan, xi])

        // ── 年干支:旬中空亡 ──
        let yi = jiazi.firstIndex(of: yearGan + yearZhi)!
        let xunHead = jiazi[yi - yi % 10]
        let xunZ = zi(String(xunHead.suffix(1)))
        let xk = [m12(xunZ + 10), m12(xunZ + 11)]
        for p in xk { put(p, "旬空", "xunkong") }
        step("xunkong", "旬空在" + xk.map(z).joined(separator: "\u{3001}"), yearGan + yearZhi + "属" + xunHead + "旬", xk, xunHead)

        // ── 天伤天使(随命宫) ──
        let nupu = m12(ming - 7), jie2 = m12(ming - 5)
        put(nupu, "天伤", "shangshi"); put(jie2, "天使", "shangshi")
        step("shangshi", "天伤" + z(nupu) + "(奴仆) 天使" + z(jie2) + "(疾厄)", "命宫在" + z(ming), [nupu, jie2])

        // ── 四化 ──
        var huaMap: [String: String] = [:]
        var huaPos: [Int] = []
        let four = sihua[yearGan]!
        for (i, s) in four.enumerated() {
            guard let p = stars.firstIndex(where: { $0.contains { $0.name == s } }), let j = stars[p].firstIndex(where: { $0.name == s }) else { return nil }
            stars[p][j].hua = hua[i]
            huaMap[hua[i]] = s
            huaPos.append(p)
        }
        step("sihua", four.enumerated().map { $0.element + "化" + hua[$0.offset] }.joined(separator: " "), "年干" + yearGan, huaPos, yearGan)

        // ── 长生十二 ──
        let csStart = zi(changshengQi[ny.wuxing]!)
        let csDir = male ? 1 : -1
        var cs = Array(repeating: "", count: 12)
        for i in 0..<12 { cs[m12(csStart + csDir * i)] = changshengNames[i] }
        step("changsheng", ju.name + "长生在" + z(csStart) + "," + (male ? "顺" : "逆") + "排", gender + "命", [csStart], ny.wuxing)

        // ── 博士十二 ──
        let bsDir = shunNi == "阳男阴女" ? 1 : -1
        var bs = Array(repeating: "", count: 12)
        for i in 0..<12 { bs[m12(lu + bsDir * i)] = boshiNames[i] }
        step("boshi", "博士在" + z(lu) + "," + (bsDir > 0 ? "顺" : "逆") + "排", "禄存在" + z(lu) + ";" + yearGan + "年" + gender + "命为" + shunNi, [lu])

        // ── 大限 ──
        let dxStart = m12(ming + bsDir)
        var dx = Array(repeating: (from: 0, to: 0), count: 12)
        for i in 0..<12 { dx[m12(dxStart + bsDir * i)] = (n + 10 * i, n + 10 * i + 9) }
        step("daxian", "大限自" + names[dxStart] + z(dxStart) + "起," + (bsDir > 0 ? "顺" : "逆") + "行", shunNi + ";命宫在" + z(ming), [dxStart])
        step("daxian-sui", "头一限 \(n)\u{2013}\(n + 9) 岁", ju.name + ",局数 \(n)", [dxStart])

        // ── 小限 ──
        let xxStart = zi(xiaoxianQi[sanhe]!)
        let xxDir = male ? 1 : -1
        var xx = Array(repeating: 0, count: 12)
        for i in 0..<12 { xx[m12(xxStart + xxDir * i)] = i + 1 }
        step("xiaoxian", "小限一岁在" + z(xxStart) + "," + (male ? "顺" : "逆") + "行", "生年" + yearZhi + ",属" + sanhe + ";" + gender + "命", [xxStart], sanhe)

        // ── 命主、身主 ──
        func whereIs(_ s: String) -> Int { stars.firstIndex { $0.contains { $0.name == s } } ?? -1 }
        let mz = mingzhu[zhi[ming]]!
        step("mingzhu", "命主" + mz + "(在" + z(whereIs(mz)) + ")", "命宫在" + z(ming), [whereIs(mz)], mingzhuQk[zhi[ming]])
        let sz = shenzhu[yearZhi]!
        step("shenzhu", "身主" + sz + "(在" + z(whereIs(sz)) + ")", "生年" + yearZhi, [whereIs(sz)], shenzhuQk[yearZhi])

        let palaces = (0..<12).map { i in
            Palace(zhi: zhi[i], gan: gans[i], name: names[i], isMing: i == ming, isShen: i == shen, stars: stars[i],
                   changsheng: cs[i], boshi: bs[i], daxian: dx[i], xiaoxian: xx[i])
        }
        return Chart(input: input, month: m, shunNi: shunNi, palaces: palaces, mingGong: zhi[ming], shenGong: zhi[shen], ju: ju,
                     ziwei: zhi[zw.pos], tianfu: zhi[tf], sihua: huaMap, mingzhu: mz, shenzhu: sz, steps: steps,
                     variants: variants.mapValues(\.id))
    }

    // MARK: 公历 → 农历(与站内 lunar.js 同口径)

    /// 钟点(0–23)→ 时辰地支下标:23–0 点子,1–2 点丑……
    static func hourIndex(clock h: Int) -> Int { ((h + 1) / 2) % 12 }

    struct Lunar: Equatable {
        var yearGan: String
        var yearZhi: String
        var month: Int
        var leap: Bool
        var day: Int
        /// 时辰地支下标
        var hour: Int
        /// 23 点后按次日算了
        var nextDay: Bool
    }
    /// 公历钟表时间 → 安星所需的农历输入。年以农历正月初一换年(不是立春);夜里 23 点后出生,lateZiNextDay 为真则日算次日
    /// (体系内部本无定说,由调用方给开关,不替用户拍板)。按北京时间的历日算,不按出生地经度校正。
    static func lunar(year: Int, month: Int, day: Int, clockHour: Int, lateZiNextDay: Bool = true) -> Lunar? {
        guard (0..<24).contains(clockHour), let tz = TimeZone(identifier: "Asia/Shanghai") else { return nil }
        var greg = Calendar(identifier: .gregorian)
        greg.timeZone = tz
        var dc = DateComponents()
        dc.year = year; dc.month = month; dc.day = day; dc.hour = 12
        guard var date = greg.date(from: dc) else { return nil }
        // 日期越界(2 月 30 日之类):Calendar 会进位,拒掉
        let back = greg.dateComponents([.year, .month, .day], from: date)
        guard back.year == year, back.month == month, back.day == day else { return nil }
        let next = clockHour == 23 && lateZiNextDay
        if next { date = greg.date(byAdding: .day, value: 1, to: date) ?? date }
        var cn = Calendar(identifier: .chinese)
        cn.timeZone = tz
        let c = cn.dateComponents([.year, .month, .day, .isLeapMonth], from: date)
        guard let y = c.year, let mo = c.month, let d = c.day else { return nil }
        let i = (y - 1) % 60
        return Lunar(yearGan: gan[i % 10], yearZhi: zhi[i % 12], month: mo, leap: c.isLeapMonth ?? false, day: d,
                     hour: hourIndex(clock: clockHour), nextDay: next)
    }

    // MARK: 规则表(随 App 带的 ziwei-anxing.json)

    struct Table: Decodable {
        struct Source: Decodable { var slug: String; var ch: Int; var title: String }
        struct Quote: Decodable, Equatable { var kw: String; var p: Int }
        struct Rule: Decodable {
            var id: String
            var step: Int
            var name: String
            var ch: Int
            /// 第 ch 章第 p 段(从 1 起;书桌内容包里是 segs[p - 1]);通行法为 nil
            var p: Int?
            /// 「本书」或「通行法」
            var source: String
            var what: String
            var kw: String?
            var note: String?
            var quotes: [String: Quote]?
            /// 书中异文另给的读法(目前只魁钺「他本」);引擎默认照本书,defaultOn 的那组页面开关默认开
            var variants: [Variant]?
            var isTongxing: Bool { source == "通行法" }
        }
        /// 一组异文读法:lines 对 quotes 的键(他本那一句),place 按年干的落宫(先魁后钺)。
        struct Variant: Decodable, Equatable {
            var id: String
            var label: String
            var what: String
            var lines: [String: String]
            var place: [String: [String]]
            /// 页面开关默认开(魁钺他本,owner 2026-12-14 定:盘默认按通行歌诀,本书原句照录、可换回)
            var defaultOn: Bool?
        }
        struct NotCovered: Decodable { var name: String; var why: String }
        var source: Source
        var rules: [Rule]
        var notCovered: [NotCovered]
        func rule(_ id: String) -> Rule? { rules.first { $0.id == id } }
        func index(_ id: String) -> Int? { rules.firstIndex { $0.id == id } }
        func variant(_ rule: String, _ id: String) -> Variant? { self.rule(rule)?.variants?.first { $0.id == id } }

        /// 这一步挂哪句原文:有 qk 且该条 quotes 里有就用它,否则用规则本身的 kw;通行法查不到就 nil。
        func quote(for s: Step) -> Quote? {
            guard let r = rule(s.ruleId) else { return nil }
            if let k = s.qk, let q = r.quotes?[k] { return q }
            if let kw = r.kw, let p = r.p { return Quote(kw: kw, p: p) }
            return nil
        }
        /// 这一步的来历签:本书 / 底本未载 · 通行安法 / 通行安法 · 歌诀此日相合(按局安紫微,歌诀举到的那几日)。
        /// brief:中宫小卡上不引原文,他本只出读法名
        func tag(for s: Step, brief: Bool = false) -> String {
            guard let r = rule(s.ruleId) else { return "" }
            if let id = s.variant, let v = r.variants?.first(where: { $0.id == id }) { return brief ? v.label : v.label + " \u{B7} 下引本书原句" }
            if !r.isTongxing { return "本书" }
            return s.qk.flatMap { r.quotes?[$0] } != nil ? "通行安法 \u{B7} 歌诀此日相合" : "底本未载 \u{B7} 通行安法"
        }
        /// 第 ch 章里挂了规则的段 → 该段头一条规则(阅读页段首签用;只取规则本身的 kw 所在段,quotes 不算)。
        var segRules: [Int: String] {
            var out: [Int: String] = [:]
            for r in rules where !r.isTongxing { if let p = r.p, out[p - 1] == nil { out[p - 1] = r.id } }
            return out
        }
    }

    static let table: Table? = {
        let bundles = [Bundle.main, Bundle(for: TableToken.self)]
        for b in bundles {
            if let u = b.url(forResource: "ziwei-anxing", withExtension: "json"), let d = try? Data(contentsOf: u),
               let t = try? JSONDecoder().decode(Table.self, from: d) { return t }
        }
        return nil
    }()
    private final class TableToken {}
}
