import Foundation

// 《子平真诠》取格的规则层:站内 src/features/shared/ganzhi/geju.js 的移植(格局判定流程,白话交互件 geju 用)。
// 只做书里明文写了、且只靠「日主 + 月令 + 透干」就能定的那一段:月令藏干 → 各藏干对日主的十神 → 谁作主 → 格名 → 顺用还是逆用。
// 三合会局使用神变化、格局成败救应高低——都要整个八字,这里不建模、只如实告知。**只回答这一格叫什么、书里在哪一章讲,不回答好不好。**
// 与站内逐格对拍:scripts/desk/study/derive-geju-fixtures.mjs → DeskTests/Fixtures/geju-fixtures.json(GejuTests)。

enum MingliGeju {
    private typealias G = GanzhiRules

    /// 阳刃:「禄前一位,惟五阳有之,故为阳刃」(论阳刃)。戊之刃在午。
    static let yangren: [String: String] = ["甲": "卯", "丙": "午", "戊": "午", "庚": "酉", "壬": "子"]
    private static let zaqi: Set<String> = ["辰", "戌", "丑", "未"]

    /// 格名、讲这一格的章(子平真诠站内章号,书桌同号)、顺用逆用。
    struct Ge: Equatable { let name: String; let ch: Int; let use: String }
    /// 十神 → 格。财、印不分偏正(论印绶);顺逆依《论用神》「财官印食……顺用之;煞伤劫刃……逆用之」。
    static let ge: [String: Ge] = [
        "正官": Ge(name: "正官格", ch: 32, use: "顺"),
        "七杀": Ge(name: "偏官格(七煞)", ch: 40, use: "逆"),
        "正财": Ge(name: "财格", ch: 34, use: "顺"),
        "偏财": Ge(name: "财格", ch: 34, use: "顺"),
        "正印": Ge(name: "印绶格", ch: 36, use: "顺"),
        "偏印": Ge(name: "印绶格", ch: 36, use: "顺"),
        "食神": Ge(name: "食神格", ch: 38, use: "顺"),
        "伤官": Ge(name: "伤官格", ch: 42, use: "逆"),
    ]
    static let geYangren = Ge(name: "阳刃格", ch: 44, use: "逆")
    static let geLujie = Ge(name: "建禄月劫格", ch: 46, use: "逆")

    /// 「此顺逆之大路也」一段(论用神)里各格对应的那一句,照录。
    static let shunNiQuote: [String: String] = [
        "财格": "财喜食神以相生\u{FF0C}生官以护财",
        "正官格": "官喜透财以相生\u{FF0C}生印以护官",
        "印绶格": "印喜官煞以相生\u{FF0C}劫财以护印",
        "食神格": "食喜身旺以相生\u{FF0C}生财以护食",
        "偏官格(七煞)": "七煞喜食神以制伏\u{FF0C}忌财印以资扶",
        "伤官格": "伤官喜佩印以制伏\u{FF0C}生财以化伤",
        "阳刃格": "阳刃喜官煞以制伏\u{FF0C}忌官煞之俱无",
        "建禄月劫格": "月劫喜透官以制伏\u{FF0C}利用财而透食以化劫",
    ]

    /// 一条说明:一句人话 + 原书的话 + 出处章。与站内 GEJU_NOTES 逐字一致。
    struct Note: Equatable { let key: String; let say: String; let quote: String; let ch: Int; let title: String }
    static let notes: [String: Note] = {
        let list: [Note] = [
            Note(key: "zaqi-butou", say: "辰戌丑未是「杂气」月,一个地支里藏着三样东西。原书的办法是看谁透出来;都不透,就暂按本气论,但格不算清。",
                 quote: "四墓者\u{FF0C}杂气也……透干会取其清者用之\u{FF0C}杂而不杂也。", ch: 17, title: "论杂气如何取用"),
            Note(key: "zaqi-tou", say: "杂气月,透出来的那个作主。", quote: "一透则一用\u{FF0C}兼透则兼用\u{FF0C}透而又会\u{FF0C}则透与会并用。", ch: 17, title: "论杂气如何取用"),
            Note(key: "bianhua", say: "月令本气没透、别的藏干透了——于是透出来的那个说了算。这就是原书说的「用神变化」。",
                 quote: "假使寅月为提\u{FF0C}不透甲而透丙\u{FF0C}则如知府不临郡\u{FF0C}而同知得以作主。", ch: 11, title: "论用神变化"),
            Note(key: "jiange", say: "本气透了,别的藏干也透了:格仍按本气定,另一个算兼格。", quote: "变之而不失本格者", ch: 11, title: "论用神变化"),
            Note(key: "jiantou-zaqi", say: "杂气月里不止一个透出来,就都要用上;它们之间是相成还是相背,原书分「有情」「无情」去讲。",
                 quote: "其合而有情者吉\u{FF0C}其合而无情者则不吉。", ch: 17, title: "论杂气如何取用"),
            Note(key: "lujie-lingqu", say: "月令和日主是同一种五行——自己不能拿自己当用神。原书的办法是到四柱里另找财官煞食;那需要整个八字,这个件到此为止。",
                 quote: "日与月同\u{FF0C}本身不可为用\u{FF0C}必看四柱有无财官煞食透干会支\u{FF0C}另取用神", ch: 9, title: "论用神"),
            Note(key: "wu-wu", say: "戊的本气在午是丁火(印),但原书明文把戊生午月当阳刃讲。",
                 quote: "若戊生午月\u{FF0C}干透丙火\u{FF0C}支会火局\u{FF0C}则化刃为印", ch: 44, title: "论阳刃"),
            Note(key: "lu-tu", say: "按「禄」的位置,戊禄在巳、己禄在午(火土同宫),此月也算得上建禄;但月令本气对日主是印。原书没有单独举这个例子,这里从本气,如实记下这一处。",
                 quote: "建禄者\u{FF0C}月建逢禄堂也\u{FF0C}禄即是劫。", ch: 46, title: "论建禄月劫"),
            Note(key: "yin-jie", say: "阴干遇劫财不叫「刃」,归在月劫里。", quote: "禄前一位\u{FF0C}惟五阳有之\u{FF0C}故为阳刃。", ch: 44, title: "论阳刃"),
        ]
        return Dictionary(uniqueKeysWithValues: list.map { ($0.key, $0) })
    }()

    struct Cang: Equatable { let gan: String; let role: String; let shishen: String; let tou: Bool }
    enum Reason: String { case benqiDefault = "benqi-default", benqiTou = "benqi-tou", otherTou = "other-tou" }
    enum Kind: String { case yangren, lujie, normal }

    struct Result: Equatable {
        let dayGan: String
        let monthZhi: String
        let cang: [Cang]
        let main: Cang
        let reason: Reason
        let jian: [Cang]
        let ge: Ge
        let kind: Kind
        let zaqi: Bool
        let lu: Bool
        let yangren: Bool
        let notes: [String]
    }

    /// 「没有标透干 → 按月令本气论」……(站内 REASON)
    static func reasonText(_ r: Reason) -> String {
        switch r {
        case .benqiDefault: return "没有标透干 → 按月令本气论"
        case .benqiTou: return "本气透出 → 本气作主"
        case .otherTou: return "本气未透、它透了 → 它作主"
        }
    }

    private static func isBiJie(_ s: String) -> Bool { s == "比肩" || s == "劫财" }

    /// tou:月令藏干里透到年 / 月 / 时干上的那几个(不在藏干里的忽略)。日主、月令不合法返回 nil。
    static func determine(dayGan: String, monthZhi: String, tou: [String] = []) -> Result? {
        guard G.isGan(dayGan), G.isZhi(monthZhi), let cg = G.cangGan(monthZhi) else { return nil }
        let cang: [Cang] = cg.enumerated().compactMap { i, g in
            guard let ss = G.shishen(day: dayGan, other: g) else { return nil }
            return Cang(gan: g, role: G.cangGanRoles[i], shishen: ss, tou: tou.contains(g))
        }
        guard let first = cang.first else { return nil }
        let isZaqi = zaqi.contains(monthZhi)
        let touList = cang.filter(\.tou)
        let main: Cang, reason: Reason
        if touList.isEmpty { main = first; reason = .benqiDefault }
        else if first.tou { main = first; reason = .benqiTou }
        else { main = touList[0]; reason = .otherTou }
        let jian = touList.filter { $0 != main }

        let isYangren = yangren[dayGan] == monthZhi
        let lu = G.changsheng(dayGan, monthZhi) == "临官"
        let ge: Ge, kind: Kind
        if isYangren && main == first { ge = geYangren; kind = .yangren }
        else if isBiJie(main.shishen) { ge = geLujie; kind = .lujie }
        else if let g = Self.ge[main.shishen] { ge = g; kind = .normal }
        else { return nil }

        var ns: [String] = []
        if isZaqi { ns.append(touList.isEmpty ? "zaqi-butou" : "zaqi-tou") }
        if reason == .otherTou { ns.append("bianhua") }
        if !jian.isEmpty { ns.append(isZaqi ? "jiantou-zaqi" : "jiange") }
        if kind == .lujie { ns.append("lujie-lingqu") }
        if dayGan == "戊" && monthZhi == "午" { ns.append("wu-wu") }
        if lu && !isBiJie(first.shishen) { ns.append("lu-tu") }
        if G.yinYang(dayGan) == "阴" && first.shishen == "劫财" && !isZaqi { ns.append("yin-jie") }

        return Result(dayGan: dayGan, monthZhi: monthZhi, cang: cang, main: main, reason: reason, jian: jian, ge: ge, kind: kind,
                      zaqi: isZaqi, lu: lu, yangren: isYangren, notes: ns)
    }
}
