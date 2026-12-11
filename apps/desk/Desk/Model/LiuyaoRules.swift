// 六爻装卦的规则(纯函数,不依赖界面):八宫定宫、纳甲配支、六亲、世应、动变、六神、旬空、月破、日月生克。
// 照站内 src/features/yijing/engine/bagong.js(八宫与世应)与 najia.js(纳甲与六亲)逐条移植,不凭记忆补规则;
// 六神照《增删卜易·六神章》原文的表(第 20 章第 0–6 段),旬空照《旬空章》、月破照《月破章》。
// 对拍:DeskTests/LiuyaoRulesTests——站内引擎 64 卦的输出,与《增删卜易》全书 439 张装卦表逐项复现(夹具 scripts/desk/study/derive-liuyao-fixtures.mjs)。
// binary 一律自下而上:下标 0 = 初爻,「1」阳「0」阴(全项目约定)。只排结构,不出判断——这里没有一个字讲吉凶。

enum LiuyaoRules {
    // MARK: 经卦

    /// 京房八宫的次序(乾兑离震巽坎艮坤)。
    static let palaceOrder = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"]
    /// 经卦 → 三爻(自下而上)。
    static let trigramBinary: [String: String] = ["乾": "111", "兑": "110", "离": "101", "震": "100", "巽": "011", "坎": "010", "艮": "001", "坤": "000"]
    static let trigramOf: [String: String] = Dictionary(uniqueKeysWithValues: trigramBinary.map { ($1, $0) })
    /// 宫五行(八宫所属五行)。
    static let trigramWuxing: [String: String] = ["乾": "金", "兑": "金", "离": "火", "震": "木", "巽": "木", "坎": "水", "艮": "土", "坤": "土"]
    /// 经卦的自然之象(卦全名用:「天风姤」= 上天下风)。
    static let nature: [String: String] = ["乾": "天", "兑": "泽", "离": "火", "震": "雷", "巽": "风", "坎": "水", "艮": "山", "坤": "地"]

    static func lower(_ b: String) -> String? { b.count == 6 ? trigramOf[String(b.prefix(3))] : nil }
    static func upper(_ b: String) -> String? { b.count == 6 ? trigramOf[String(b.suffix(3))] : nil }

    /// 卦名(短名)→ 卦画;卦画 → 短名。
    static func binary(_ name: String) -> String? { GuaTable.hexagrams[name] }
    static func name(_ b: String) -> String? { GuaRules.number(of: b).flatMap(GuaRules.name(of:)) }
    /// 全名:纯卦「乾为天」,其余「上象 + 下象 + 卦名」(「天风姤」)。
    static func fullName(_ b: String) -> String? {
        guard let n = name(b), let u = upper(b), let l = lower(b), let nu = nature[u], let nl = nature[l] else { return nil }
        return u == l ? n + "为" + nu : nu + nl + n
    }

    // MARK: 八宫(bagong.js)

    static let generationNames = ["本宫", "一世", "二世", "三世", "四世", "五世", "游魂", "归魂"]
    /// 各代世爻所在(本宫世在上爻,一世至五世世在初至五爻,游魂世在四,归魂世在三)。
    static let generationShi = [6, 1, 2, 3, 4, 5, 4, 3]
    static func ying(ofShi s: Int) -> Int { s <= 3 ? s + 3 : s - 3 }

    struct Palace: Equatable {
        var trigram: String          // 宫(乾、兑……)
        var wuxing: String           // 宫五行
        var generation: Int          // 0 本宫 … 7 归魂
        var shi: Int
        var ying: Int
        var sequence: [String]       // 这一宫八卦的卦画,本宫至归魂
        var generationName: String { LiuyaoRules.generationNames[generation] }
        var name: String { trigram + "宫" }
    }

    private static func flip(_ b: String, _ i: Int) -> String {
        var c = Array(b)
        c[i] = c[i] == "1" ? "0" : "1"
        return String(c)
    }
    /// 一宫八卦:本宫卦起,一世到五世依次翻初爻至五爻;游魂在五世上翻回四爻;归魂把游魂的下卦复原为本宫下卦。
    static func sequence(of trigram: String) -> [String] {
        guard let t = trigramBinary[trigram] else { return [] }
        var cur = t + t
        var seq = [cur]
        for i in 0..<5 { cur = flip(cur, i); seq.append(cur) }
        cur = flip(cur, 3); seq.append(cur)
        cur = String(t) + String(cur.suffix(3)); seq.append(cur)
        return seq
    }
    private static let palaceMap: [String: Palace] = {
        var m: [String: Palace] = [:]
        for t in palaceOrder {
            let seq = sequence(of: t)
            for (i, b) in seq.enumerated() {
                let s = generationShi[i]
                m[b] = Palace(trigram: t, wuxing: trigramWuxing[t]!, generation: i, shi: s, ying: ying(ofShi: s), sequence: seq)
            }
        }
        return m
    }()
    static func palace(_ b: String) -> Palace? { palaceMap[b] }

    // MARK: 纳甲(najia.js;《增删卜易·浑天甲子章》)

    /// 纳干:下卦用 inner,上卦用 outer(乾内甲外壬、坤内乙外癸,其余内外同)。
    static let najiaGan: [String: (inner: String, outer: String)] = [
        "乾": ("甲", "壬"), "坤": ("乙", "癸"), "震": ("庚", "庚"), "巽": ("辛", "辛"),
        "坎": ("戊", "戊"), "离": ("己", "己"), "艮": ("丙", "丙"), "兑": ("丁", "丁"),
    ]
    /// 纳支六位(初→上):做下卦取前三位,做上卦取后三位。
    static let najiaZhi: [String: [String]] = [
        "乾": ["子", "寅", "辰", "午", "申", "戌"], "震": ["子", "寅", "辰", "午", "申", "戌"],
        "坎": ["寅", "辰", "午", "申", "戌", "子"], "艮": ["辰", "午", "申", "戌", "子", "寅"],
        "坤": ["未", "巳", "卯", "丑", "亥", "酉"], "巽": ["丑", "亥", "酉", "未", "巳", "卯"],
        "离": ["卯", "丑", "亥", "酉", "未", "巳"], "兑": ["巳", "卯", "丑", "亥", "酉", "未"],
    ]
    struct Najia: Equatable { var gan: String; var zhi: String; var wuxing: String }
    /// 六爻纳甲(下标 0 = 初爻)。
    static func najia(_ b: String) -> [Najia]? {
        guard let lo = lower(b), let up = upper(b), let gl = najiaGan[lo], let gu = najiaGan[up], let zl = najiaZhi[lo], let zu = najiaZhi[up] else { return nil }
        return (0..<6).map { i in
            let z = i < 3 ? zl[i] : zu[i]
            return Najia(gan: i < 3 ? gl.inner : gu.outer, zhi: z, wuxing: GanzhiRules.zhiWuxing(z) ?? "")
        }
    }

    // MARK: 六亲(《六亲歌章》:生我者父母,我生者子孙,我克者妻财,克我者官鬼,比和者兄弟)

    static let liuqinNames = ["父母", "兄弟", "官鬼", "妻财", "子孙"]
    /// 爻的五行对宫五行。
    static func liuqin(_ yaoWx: String, gong: String) -> String? {
        guard let r = GanzhiRules.relation(yaoWx, gong) else { return nil }
        switch r {
        case .同: return "兄弟"
        case .生: return "父母"         // 爻生宫:生我
        case .被生: return "子孙"       // 宫生爻:我生
        case .克: return "官鬼"         // 爻克宫:克我
        case .被克: return "妻财"       // 宫克爻:我克
        }
    }
    /// 这一亲「是怎么来的」一句(生我 / 我生……)。
    static func liuqinWhy(_ lq: String) -> String {
        ["父母": "生我者", "子孙": "我生者", "妻财": "我克者", "官鬼": "克我者", "兄弟": "比和者"][lq] ?? ""
    }

    // MARK: 六神(《六神章》表:甲乙起青龙,丙丁起朱雀,戊日起勾陈,己日起螣蛇,庚辛起白虎,壬癸起玄武;自初爻往上排)

    static let shenOrder = ["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"]
    private static let shenStart: [String: Int] = ["甲": 0, "乙": 0, "丙": 1, "丁": 1, "戊": 2, "己": 3, "庚": 4, "辛": 4, "壬": 5, "癸": 5]
    /// 日干 → 自初爻至上爻的六神。
    static func liushen(dayGan g: String) -> [String]? { shenStart[g].map { s in (0..<6).map { shenOrder[(s + $0) % 6] } } }
    /// 原书异写(「元武」避讳、「滕 / 媵蛇」录入讹)→ 通行写法。
    static let shenVariant: [String: String] = ["元武": "玄武", "滕蛇": "螣蛇", "媵蛇": "螣蛇", "腾蛇": "螣蛇"]

    // MARK: 月建、日辰

    /// 月破:月建所冲之支(《月破章》「月建冲之为月破」)。
    static func yuePo(month m: String) -> String? { GanzhiRules.zhiIndex(m).map { GanzhiRules.zhi[($0 + 6) % 12] } }
    /// 旬空:日辰所在一旬缺的两支(《旬空章》);日辰只写了支(「卯日」)的算不出。
    static func xunKong(day d: String) -> [String]? { d.count == 2 ? GanzhiRules.xunKong(d) : nil }
    /// 日辰的支(「甲寅」→ 寅;「卯」→ 卯)。
    static func dayZhi(_ d: String) -> String? { d.last.map(String.init).flatMap { GanzhiRules.isZhi($0) ? $0 : nil } }

    /// 一支对月建 / 日辰:同(比)、生、克、被生、被克,另标冲、合(六合)。只说关系,不论旺衰得失。
    struct Touch: Equatable {
        var rel: GanzhiRules.Relation      // 月 / 日 对这一爻:生 = 月日生爻,克 = 月日克爻,被生 = 爻生月日,被克 = 爻克月日,同 = 同五行
        var chong: Bool
        var he: Bool
        var same: Bool                     // 同一支
    }
    static func touch(_ zhi: String, by other: String) -> Touch? {
        guard let a = GanzhiRules.zhiWuxing(other), let b = GanzhiRules.zhiWuxing(zhi), let r = GanzhiRules.relation(a, b) else { return nil }
        return Touch(rel: r, chong: GanzhiRules.isChong(zhi, other), he: GanzhiRules.isLiuhe(zhi, other), same: zhi == other)
    }

    // MARK: 动变

    /// 变出之爻对本爻:回头生(变爻生动爻)、回头克(变爻克动爻)、比和,另「化泄」(动爻生变爻)、「化财」(动爻克变爻)。只是结构名。
    static func huitou(from yao: String, to bianWx: String) -> String? {
        guard let r = GanzhiRules.relation(bianWx, yao) else { return nil }
        switch r {
        case .同: return "变出同五行"
        case .生: return "回头生"
        case .克: return "回头克"
        case .被生: return "动爻生变爻"
        case .被克: return "动爻克变爻"
        }
    }

    // MARK: 一张卦例盘

    struct Line: Equatable {
        var pos: Int                // 1 初爻 … 6 上爻
        var yang: Bool
        var moving: Bool
        var najia: Najia
        var liuqin: String
        var mark: String?           // 世 / 应
        var shen: String?           // 六神(有日干才有)
        var bian: Najia?            // 动爻变出的(变卦这一爻的纳甲)
        var bianLiuqin: String?     // 变出之爻的六亲,照本卦之宫(《动变章》「六亲须照前卦之生克而安」)
        var bianYang: Bool?
        /// 原文表的写法:「兄弟卯木⚊世」
        var text: String {
            let y = moving ? (yang ? "○" : "ㄨ") : (yang ? "⚊" : "⚋")
            return liuqin + najia.zhi + najia.wuxing + y + (mark ?? "")
        }
        /// 变卦那一爻的写法(六亲 + 支 + 五行 + 爻画)
        func bianText(_ bianLine: Najia, yang: Bool, liuqin lq: String) -> String { lq + bianLine.zhi + bianLine.wuxing + (yang ? "⚊" : "⚋") }
    }
    struct Board: Equatable {
        var ben: String             // 本卦卦画
        var bian: String?           // 变卦卦画(没有动爻 nil)
        var palace: Palace
        var lines: [Line]           // 下标 0 = 初爻
        /// 变卦整卦六爻(右栏):支、五行、六亲(照本卦之宫)。
        var bianLines: [(najia: Najia, liuqin: String, yang: Bool)]?
        static func == (a: Board, b: Board) -> Bool { a.ben == b.ben && a.bian == b.bian && a.lines == b.lines }
    }
    /// 卦画 + 动爻(1…6)+ 日干(可无)→ 一张盘。卦画不合返回 nil。
    static func board(_ b: String, moving: [Int] = [], dayGan: String? = nil) -> Board? {
        guard let pal = palace(b), let nj = najia(b) else { return nil }
        let mv = Set(moving.filter { (1...6).contains($0) })
        let bb: String? = mv.isEmpty ? nil : GuaRules.bian(b, moving: mv.sorted())
        let bnj = bb.flatMap(najia)
        let shen = dayGan.flatMap { liushen(dayGan: $0) }
        let c = Array(b)
        var lines: [Line] = []
        for i in 0..<6 {
            let pos = i + 1
            let lq = liuqin(nj[i].wuxing, gong: pal.wuxing) ?? ""
            var l = Line(pos: pos, yang: c[i] == "1", moving: mv.contains(pos), najia: nj[i], liuqin: lq,
                         mark: pos == pal.shi ? "世" : pos == pal.ying ? "应" : nil, shen: shen?[i])
            if mv.contains(pos), let bn = bnj {
                l.bian = bn[i]
                l.bianLiuqin = liuqin(bn[i].wuxing, gong: pal.wuxing)
                l.bianYang = !l.yang
            }
            lines.append(l)
        }
        let bl: [(najia: Najia, liuqin: String, yang: Bool)]? = bnj.map { bn in
            let bc = Array(bb!)
            return (0..<6).map { (bn[$0], liuqin(bn[$0].wuxing, gong: pal.wuxing) ?? "", bc[$0] == "1") }
        }
        return Board(ben: b, bian: bb, palace: pal, lines: lines, bianLines: bl)
    }

    /// 伏神:卦里不现的六亲,取本宫首卦同位那一爻(《飞伏神章》「须于本宫首卦寻之」)。返回 (位, 六亲, 纳甲)。
    static func fushen(_ b: String) -> [(pos: Int, liuqin: String, najia: Najia)] {
        guard let pal = palace(b), let nj = najia(b), let head = pal.sequence.first, let hn = najia(head) else { return [] }
        let present = Set(nj.compactMap { liuqin($0.wuxing, gong: pal.wuxing) })
        var out: [(Int, String, Najia)] = []
        for (i, n) in hn.enumerated() {
            guard let lq = liuqin(n.wuxing, gong: pal.wuxing), !present.contains(lq) else { continue }
            out.append((i + 1, lq, n))
        }
        return out
    }

    // MARK: 原文表(书桌读法包 guali 的 rows)

    struct Item: Equatable {
        var liuqin: String?
        var zhi: String
        var wuxing: String
        var yang: Bool
        var moving: Bool
        var mark: String?
        var fu: String?
    }
    /// 「兄弟卯木⚊世」「官鬼寅木⚊伏父母巳火」→ Item;认不出 nil。
    static func parseItem(_ t: String) -> Item? {
        var s = Substring(t)
        var lq: String?
        if let p = liuqinNames.first(where: { s.hasPrefix($0) }) { lq = p; s = s.dropFirst(2) }
        guard s.count >= 3 else { return nil }
        let zhi = String(s.removeFirst()), wx = String(s.removeFirst()), y = String(s.removeFirst())
        guard GanzhiRules.isZhi(zhi), GanzhiRules.wuxing.contains(wx), ["⚊", "⚋", "○", "ㄨ"].contains(y) else { return nil }
        var mark: String?
        if let f = s.first, f == "世" || f == "应" { mark = String(f); s = s.dropFirst() }
        var fu: String?
        if s.hasPrefix("伏") { fu = String(s.dropFirst()); s = "" }
        guard s.isEmpty else { return nil }
        return Item(liuqin: lq, zhi: zhi, wuxing: wx, yang: y == "⚊" || y == "○", moving: y == "○" || y == "ㄨ", mark: mark, fu: fu)
    }

    // MARK: 原文落点(规则挂原书哪一句;DeskTests 回查子串)

    struct Anchor: Equatable { var ch: Int; var seg: Int; var k: String }
    enum Rule: String, CaseIterable { case gong, najia, shiying, liuqin, liushen, bian, xunkong, yuepo, yuejian, richen, fushen }
    static let anchors: [Rule: Anchor] = [
        .gong: Anchor(ch: 4, seg: 6, k: "此八宫第一卦，皆是六冲卦"),
        .najia: Anchor(ch: 5, seg: 0, k: "乾在内卦，子水、寅木、辰土；乾在外卦，午火、申金、戌土"),
        .shiying: Anchor(ch: 7, seg: 1, k: "隔世爻两位，即是应爻"),
        .liuqin: Anchor(ch: 6, seg: 0, k: "生我者为父母，我生者为子孙，我克者为妻财，克我者为官鬼，比和者为兄弟"),
        .liushen: Anchor(ch: 20, seg: 0, k: "甲乙 丙丁 戊日 己日 庚辛 壬癸"),
        .bian: Anchor(ch: 8, seg: 3, k: "六亲须照前卦之生克而安也"),
        .xunkong: Anchor(ch: 30, seg: 2, k: "如甲子至癸酉日为一旬，此十日之内，并无戌亥，所以爻逢戌亥为空亡"),
        .yuepo: Anchor(ch: 35, seg: 1, k: "月建冲之为月破"),
        .yuejian: Anchor(ch: 18, seg: 0, k: "月将即是月建，又为月令"),
        .richen: Anchor(ch: 19, seg: 1, k: "日辰为六爻之主宰"),
        .fushen: Anchor(ch: 36, seg: 0, k: "倘日月非用神，须于本宫首卦寻之"),
    ]
}
