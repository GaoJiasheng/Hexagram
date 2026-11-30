// 卦与爻位的结构规则(纯函数,不依赖界面)。
// 照站内 src/features/yijing/engine/transforms.js(综、错、互、爻题)与 positions.js(当位、得中、应、乘、承)逐条移植,
// 不凭记忆补规则;对拍夹具 scripts/authored/desk-study/drafts/yijing-fixtures.json(DeskTests/GuaRulesTests)。
// binary 一律自下而上:下标 0 = 初爻,「1」阳「0」阴(全项目约定)。只讲结构,不出判断。

enum GuaRules {
    /// 六十四卦卦序(通行本《周易》上下经次序)。卦名 → 卦画查 GuaTable.hexagrams。
    static let order: [String] = [
        "乾", "坤", "屯", "蒙", "需", "讼", "师", "比", "小畜", "履",
        "泰", "否", "同人", "大有", "谦", "豫", "随", "蛊", "临", "观",
        "噬嗑", "贲", "剥", "复", "无妄", "大畜", "颐", "大过", "坎", "离",
        "咸", "恒", "遁", "大壮", "晋", "明夷", "家人", "睽", "蹇", "解",
        "损", "益", "夬", "姤", "萃", "升", "困", "井", "革", "鼎",
        "震", "艮", "渐", "归妹", "丰", "旅", "巽", "兑", "涣", "节",
        "中孚", "小过", "既济", "未济",
    ]

    /// 卦序(1…64)→ 卦画;不在表里返回 nil。
    static func binary(of n: Int) -> String? {
        guard order.indices.contains(n - 1) else { return nil }
        return GuaTable.hexagrams[order[n - 1]]
    }
    static func name(of n: Int) -> String? { order.indices.contains(n - 1) ? order[n - 1] : nil }

    private static let byBinary: [String: Int] = {
        var m: [String: Int] = [:]
        for (i, n) in order.enumerated() { if let b = GuaTable.hexagrams[n] { m[b] = i + 1 } }
        return m
    }()
    /// 卦画 → 卦序。
    static func number(of binary: String) -> Int? { byBinary[binary] }

    // MARK: transforms.js

    /// 互卦(getHuGua):二三四爻为下卦,三四五爻为上卦。
    static func hu(_ b: String) -> String {
        let c = Array(b)
        guard c.count == 6 else { return b }
        return String([c[1], c[2], c[3], c[2], c[3], c[4]])
    }
    /// 错卦(getCuoGua):逐爻阴阳互换。
    static func cuo(_ b: String) -> String { String(b.map { $0 == "1" ? "0" : "1" }) }
    /// 综卦(getZongGua):binary 倒序,即整卦上下颠倒。
    static func zong(_ b: String) -> String { String(b.reversed()) }

    /// 爻题(lineTitle):阳九阴六,初、上在前,二至五在后。pos 1…6。
    static func lineTitle(_ pos: Int, yang: Bool) -> String {
        let num = yang ? "九" : "六"
        if pos == 1 { return "初" + num }
        if pos == 6 { return "上" + num }
        return num + ["", "", "二", "三", "四", "五"][pos]
    }
    /// 爻题 → 爻位(「九二」→ 2,「上六」→ 6);认不出返回 nil。
    static func position(ofTitle t: String) -> Int? {
        let cs = Array(t)
        guard cs.count == 2 else { return nil }
        let pos: [Character: Int] = ["初": 1, "二": 2, "三": 3, "四": 4, "五": 5, "上": 6]
        let yy: Set<Character> = ["九", "六"]
        if let p = pos[cs[0]], yy.contains(cs[1]) { return p }
        if yy.contains(cs[0]), let p = pos[cs[1]] { return p }
        return nil
    }

    // MARK: positions.js

    /// 应位(CORRES):初—四、二—五、三—上。
    static let corres: [Int: Int] = [1: 4, 2: 5, 3: 6, 4: 1, 5: 2, 6: 3]

    struct Position: Equatable {
        var pos: Int
        var isYang: Bool
        var dangWei: Bool       // 当位:阳居奇位(初三五)或阴居偶位(二四上)
        var deZhong: Bool       // 得中:居二或五(内外卦之中),不论阴阳
        var zhongZheng: Bool    // 中正:当位且得中
        var corresPos: Int      // 应位
        var corresYang: Bool
        var xianYing: Bool      // 有应:与应爻阴阳相异(同性为敌应)
        var chengGang: Bool     // 乘刚:阴爻,其下一爻为阳
        var chengYang: Bool     // 承阳:阴爻,其上一爻为阳
        var title: String
        var corresTitle: String
    }

    /// analyzePosition:第 pos 爻(1…6)在这一卦里的位置关系。binary 不是六位返回 nil。
    static func analyze(_ pos: Int, _ b: String) -> Position? {
        let c = Array(b)
        guard c.count == 6, (1...6).contains(pos) else { return nil }
        let i = pos - 1
        let isYang = c[i] == "1"
        let isOddPos = pos % 2 == 1
        let dangWei = isYang == isOddPos
        let deZhong = pos == 2 || pos == 5
        let cp = corres[pos]!
        let corresYang = c[cp - 1] == "1"
        return Position(
            pos: pos, isYang: isYang, dangWei: dangWei, deZhong: deZhong, zhongZheng: dangWei && deZhong,
            corresPos: cp, corresYang: corresYang, xianYing: isYang != corresYang,
            chengGang: !isYang && pos > 1 && c[i - 1] == "1",
            chengYang: !isYang && pos < 6 && c[i + 1] == "1",
            title: lineTitle(pos, yang: isYang), corresTitle: lineTitle(cp, yang: corresYang))
    }

    /// 变卦(getBianGua):把这几爻(1…6)阴阳翻过来。只一爻动时就是「之卦」。
    static func bian(_ b: String, moving: [Int]) -> String {
        var c = Array(b)
        for pos in moving where c.indices.contains(pos - 1) { c[pos - 1] = c[pos - 1] == "1" ? "0" : "1" }
        return String(c)
    }
    /// 第 n 卦第 pos 爻变,成第几卦。
    static func zhi(of n: Int, pos: Int) -> Int? {
        guard (1...6).contains(pos), let b = binary(of: n) else { return nil }
        return number(of: bian(b, moving: [pos]))
    }

    /// 相连的卦(综、错、互回到卦序号)。
    struct Links: Equatable { var zong: Int; var cuo: Int; var hu: Int }
    static func links(of n: Int) -> Links? {
        guard let b = binary(of: n), let z = number(of: zong(b)), let c = number(of: cuo(b)), let h = number(of: hu(b)) else { return nil }
        return Links(zong: z, cuo: c, hu: h)
    }

    /// 位名(「第二爻」「初爻」「上爻」)。
    static func placeName(_ pos: Int) -> String {
        switch pos {
        case 1: return "初爻"
        case 6: return "上爻"
        default: return "第" + ["", "", "二", "三", "四", "五"][pos] + "爻"
        }
    }
}
