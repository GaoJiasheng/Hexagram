import Foundation

/// 《命理探原》起例门(卷上)的规则(观数第 5 批后半;规格 docs/desk-mingli-interactive-design.md §5 探原一行、docs/desk-reading-spec.md §6.13)。
/// 纯函数,照书里的话:推年(立春为界、掌上捷法)· 推月(五虎遁)· 推日(历书顺数)· 推时(五鼠遁)· 推大运(顺逆、三日一岁)·
/// 推命宫(手掌法、心算法)· 推小限(手掌法、心算法)· 推胎元(俞曲园、三命两说)· 推息 · 推变 · 推小运。
/// 只用书里给的数(书桌没有历法层,不接生辰);与 scripts/desk/mingli-qili.mjs 同一口径,DeskTests/QiliRulesTests 拿书中 31 例、
/// 站内 monthGan / hourGan 全表、lunar-javascript 的胎元 / 胎息 / 命宫对拍(夹具 scripts/desk/study/derive-qili-fixtures.mjs)。
enum QiliRules {
    private static let gan = GanzhiRules.gan, zhi = GanzhiRules.zhi
    static func mod(_ n: Int, _ d: Int) -> Int { ((n % d) + d) % d }
    static func zi(_ z: String) -> Int { GanzhiRules.zhiIndex(z) ?? 0 }
    static func gi(_ g: String) -> Int { GanzhiRules.ganIndex(g) ?? 0 }
    static func shift(_ gz: String, _ n: Int) -> String {
        guard let i = GanzhiRules.jiaziIndex(gz) else { return gz }
        return GanzhiRules.jiazi[mod(i + n, 60)]
    }
    static func g(_ gz: String) -> String { String(gz.prefix(1)) }
    static func z(_ gz: String) -> String { String(gz.suffix(1)) }

    /// 正月 = 寅 …… 十二月 = 丑。
    static func monthZhi(_ m: Int) -> String { zhi[mod(m + 1, 12)] }
    /// 《心算命宫法》的数:寅一、卯二……丑十二。
    static func xinNum(_ z: String) -> Int { mod(zi(z) - 2, 12) + 1 }
    static func fromXin(_ n: Int) -> String { zhi[mod(n + 1, 12)] }
    static let monthNames = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"]
    static func monthName(_ m: Int) -> String { monthNames[mod(m - 1, 12)] }

    // MARK: 推年
    /// 掌上捷法:今年干支、岁数 → 生年(一岁即今年;十岁一跳,余下的逆行几位)。
    static func yearByAge(now: String, age: Int) -> String { shift(now, -(age - 1)) }
    /// 掌上捷法逐十岁那几步:[(岁, 干支)],从一岁起到不超过 age 的那一个十岁整。
    static func decadeSteps(now: String, age: Int) -> [(Int, String)] {
        stride(from: 1, through: age, by: 10).map { ($0, shift(now, -($0 - 1))) }
    }
    struct Moment: Hashable { var m: Int; var d: Int; var h: String }
    /// 生在立春之后(同一时辰算已交)。
    static func isAfter(_ birth: Moment, _ lichun: Moment) -> Bool {
        (birth.m, birth.d, zi(birth.h)) >= (lichun.m, lichun.d, zi(lichun.h))
    }
    /// 立春为界:正月立春而生在其前 → 上一年;十二月立春而生在其后 → 下一年;其余本年。
    static func yearByLichun(year: String, birth: Moment, lichun: Moment) -> String {
        let after = isAfter(birth, lichun)
        if lichun.m == 1 && !after { return shift(year, -1) }
        if lichun.m == 12 && after { return shift(year, 1) }
        return year
    }

    // MARK: 推月 · 推日 · 推时
    /// 年干遁月(五虎遁):月数 m(已按节、已按立春定好年)。
    static func monthPillar(yearGan: String, m: Int) -> String {
        (GanzhiRules.monthGan(yearGan: yearGan, monthZhi: monthZhi(m)) ?? "") + monthZhi(m)
    }
    /// 正月起逐月遁到第 m 月:[正月干支 …… m 月干支]。
    static func monthRun(yearGan: String, to m: Int) -> [String] { (1...max(1, m)).map { monthPillar(yearGan: yearGan, m: $0) } }
    /// 历书载某日干支,顺数到生日。
    static func dayByCount(base: String, from: Int, to: Int) -> String { shift(base, to - from) }
    /// 日干遁时(五鼠遁)。
    static func hourPillar(dayGan: String, h: String) -> String { (GanzhiRules.hourGan(dayGan: dayGan, hourZhi: h) ?? "") + h }
    static func hourRun(dayGan: String, to h: String) -> [String] { (0...zi(h)).map { hourPillar(dayGan: dayGan, h: zhi[$0]) } }

    // MARK: 推大运
    /// 阳男阴女顺、阴男阳女逆。
    static func isYang(_ g: String) -> Bool { gi(g) % 2 == 0 }
    static func dayunForward(yearGan: String, male: Bool) -> Bool { isYang(yearGan) == male }
    static func dayunList(month: String, forward: Bool, n: Int = 8) -> [String] { (1...n).map { shift(month, forward ? $0 : -$0) } }
    struct Qiyun: Hashable { var years: Int; var rem: Int; var text: String }
    /// 起运岁:实历几天几时(时可负 = 欠)。三日为一岁 → 一日一百二十天、一时十天;取最近的整岁、至少一岁,零为多、借为欠(原书四例都这么写)。
    static func qiyun(days: Int, shi: Int) -> Qiyun {
        let t = days * 12 + shi
        let years = max(1, Int((Double(t) / 36).rounded()))
        let rem = (t - years * 36) * 10
        return Qiyun(years: years, rem: rem, text: zhNum(years) + "岁" + (rem == 0 ? "" : (rem < 0 ? "欠" : "多") + zhNum(abs(rem)) + "天"))
    }
    /// 大运各步起岁的写法:起运十岁 →「初十 二十 ……」,一岁 →「初一 十一 廿一 卅一 四一……」(照原书列式)。
    static func dayunAges(start: Int, n: Int = 8) -> [String] {
        (0..<n).map { i in
            let a = start + i * 10
            if a < 10 { return "初" + zhNum(a) }
            if a == 10 { return "初十" }
            if a % 10 == 0 { return zhNum(a) }
            let t = a / 10, u = a % 10
            let head = t == 1 ? "十" : t == 2 ? "廿" : t == 3 ? "卅" : zhNum(t)
            return head + zhNum(u)
        }
    }

    // MARK: 推命宫 · 推小限
    /// 手掌上第 m 月落在哪一支:子位起正月,向亥逆数。
    static func palmMonthPos(_ m: Int) -> String { zhi[mod(1 - m, 12)] }
    /// 手掌法:生时加临生月所在之位,顺数到卯,卯所临之位即命宫(支)。
    static func minggongPalm(m: Int, h: String) -> String { zhi[mod(zi(palmMonthPos(m)) + (3 - zi(h)), 12)] }
    /// 心算法:月数 + 时数,不满十四补到十四、满十四补到二十六,所补之数即宫。返回 (和, 所补, 宫)。
    static func minggongXin(m: Int, h: String) -> (sum: Int, add: Int, zhi: String) {
        let s = m + xinNum(h)
        let a = s < 14 ? 14 - s : 26 - s
        return (s, a, fromXin(a))
    }
    /// 宫(限)的干:以年(流年)干遁之(五虎遁)。
    static func palaceGZ(yearGan: String, zhi z: String) -> String { (GanzhiRules.monthGan(yearGan: yearGan, monthZhi: z) ?? "") + z }
    /// 手掌法:生年支加于命宫,逆数到流年支,流年支所临之位即小限(支)。
    static func xiaoxianPalm(mg: String, yz: String, lz: String) -> String { zhi[mod(zi(mg) - (zi(lz) - zi(yz)), 12)] }
    /// 心算法:命宫数 + 生年数 − 流年数,不足加十二、过十二减十二。返回 (算式结果, 限)。
    static func xiaoxianXin(mg: String, yz: String, lz: String) -> (n: Int, zhi: String) {
        var n = xinNum(mg) + xinNum(yz) - xinNum(lz)
        while n < 1 { n += 12 }
        while n > 12 { n -= 12 }
        return (n, fromXin(n))
    }

    // MARK: 胎元 · 息 · 变 · 小运
    /// 俞曲园:月干前一位、月支前三位。
    static func taiyuan(month: String) -> String { gan[mod(gi(g(month)) + 1, 10)] + zhi[mod(zi(z(month)) + 3, 12)] }
    /// 《三命通会》:当生前三百日(五个六十日)为受胎之日,干支即生日干支。
    static func taiyuanSanming(day: String) -> String { day }
    static func heGan(_ x: String) -> String { GanzhiRules.ganHe.first { $0.pair.contains(x) }?.pair.first { $0 != x } ?? "" }
    static func heZhi(_ x: String) -> String { GanzhiRules.liuhe.first { $0.pair.contains(x) }?.pair.first { $0 != x } ?? "" }
    /// 推息(日)、推变(时):干所合、支所合。
    static func heOf(_ gz: String) -> String { heGan(g(gz)) + heZhi(z(gz)) }
    /// 推小运:由生时起,一岁一位。
    static func xiaoyunList(hour: String, forward: Bool, n: Int = 3) -> [String] { (1...n).map { shift(hour, forward ? $0 : -$0) } }

    // MARK: 汉字数
    private static let digits = ["〇", "一", "二", "三", "四", "五", "六", "七", "八", "九"]
    /// 十、三十、三百一十(< 1000)。
    static func zhNum(_ n: Int) -> String {
        if n < 10 { return digits[n] }
        if n < 20 { return "十" + (n % 10 == 0 ? "" : digits[n % 10]) }
        if n < 100 { return digits[n / 10] + "十" + (n % 10 == 0 ? "" : digits[n % 10]) }
        let h = n / 100, r = n % 100
        return digits[h] + "百" + (r == 0 ? "" : r < 10 ? "〇" + digits[r] : (r < 20 ? "一" : "") + zhNum(r))
    }

    // MARK: 一例照规则重算(与书里写的比)
    /// 书里写的结果的形:一个干支、几个干支、大运的 { 起运岁, 八步 }。
    static func compute(_ key: String, _ e: StudyPack.Qili.Ex) -> StudyPack.Qili.Out? {
        let x = e.input
        switch key {
        case "nian":
            if let now = x.now, let age = x.age { return .one(yearByAge(now: now, age: age)) }
            guard let y = x.year, let b = x.birth, let l = x.lichun else { return nil }
            return .one(yearByLichun(year: y, birth: Moment(m: b.m, d: b.d, h: b.h), lichun: Moment(m: l.m, d: l.d, h: l.h)))
        case "yue": return x.yearGan.flatMap { yg in x.m.map { .one(monthPillar(yearGan: yg, m: $0)) } }
        case "ri": guard let b = x.base, let f = x.from, let t = x.to else { return nil }; return .one(dayByCount(base: b, from: f, to: t))
        case "shi": guard let dg = x.dayGan, let h = x.h else { return nil }; return .one(hourPillar(dayGan: dg, h: h))
        case "dayun":
            guard let yg = x.yearGan, let male = x.male, let mo = x.month, let d = x.days, let s = x.shi else { return nil }
            return .dayun(qi: qiyun(days: d, shi: s).text, yun: dayunList(month: mo, forward: dayunForward(yearGan: yg, male: male)))
        case "minggong": guard let yg = x.yearGan, let m = x.m, let h = x.h else { return nil }; return .one(palaceGZ(yearGan: yg, zhi: minggongPalm(m: m, h: h)))
        case "xiaoxian":
            guard let mg = x.mg, let yz = x.yz, let lz = x.lz, let lg = x.lnGan else { return nil }
            return .one(palaceGZ(yearGan: lg, zhi: xiaoxianPalm(mg: mg, yz: yz, lz: lz)))
        case "taiyuan": return e.rule == 1 ? x.day.map { .one(taiyuanSanming(day: $0)) } : x.month.map { .one(taiyuan(month: $0)) }
        case "xi": return x.day.map { .one(heOf($0)) }
        case "bian": return x.hour.map { .one(heOf($0)) }
        case "xiaoyun": guard let h = x.hour, let f = x.forward else { return nil }; return .list(xiaoyunList(hour: h, forward: f))
        default: return nil
        }
    }
}
