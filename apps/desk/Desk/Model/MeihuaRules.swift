// 梅花易数起卦的规则(纯函数,不依赖界面)。照站内 src/features/yijing/engine/meihua.js 的 qiGuaByTime / qiGuaByNumber 移植,
// **不搬 calcTiYong / paramDuan 里的断语文字**——体用只标两卦的五行与生克关系名,不写一个吉凶字。
// 口径同 scripts/desk/mingli-meihua.mjs 的 compute(书中占例的数怎么加、怎么除),对拍夹具 DeskTests/Fixtures/liuyao-fixtures.json。
// 规则原文:《卦以八除》《爻以六除》《互卦起例》《年月日时起例》(梅花易数卷一)。

enum MeihuaRules {
    /// 先天卦数:乾一兑二离三震四巽五坎六艮七坤八(《周易卦数》)。
    static let xiantian = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"]
    static func number(of trigram: String) -> Int? { xiantian.firstIndex(of: trigram).map { $0 + 1 } }

    /// 除八取余,余 0 作 8(「如得八数整,即坤卦,更不必除也」)。
    static func mod8(_ n: Int) -> Int { let r = n % 8; return r == 0 ? 8 : r }
    /// 除六取余,余 0 作 6。
    static func mod6(_ n: Int) -> Int { let r = n % 6; return r == 0 ? 6 : r }
    static func trigram(_ n: Int) -> String { xiantian[mod8(n) - 1] }

    struct Cast: Equatable {
        var upN: Int, downN: Int, yaoN: Int
        var upper: String, lower: String
        var dong: Int                   // 动爻 1…6
        var ben: String                 // 卦画
        var bian: String
        var hu: [String]                // [上, 下] 经卦
        var huFromBian: Bool            // 乾坤无互,互其变卦
        var ti: String, yong: String    // 动在下卦,上卦为体;动在上卦,下卦为体
    }

    /// 起卦:上卦之数、下卦之数、动爻之数。
    static func cast(up: Int, down: Int, yao: Int) -> Cast {
        let u = trigram(up), l = trigram(down), d = mod6(yao)
        let ben = LiuyaoRules.trigramBinary[l]! + LiuyaoRules.trigramBinary[u]!
        let bian = GuaRules.bian(ben, moving: [d])
        let pure = ben == "111111" || ben == "000000"
        let h = GuaRules.hu(pure ? bian : ben)
        return Cast(upN: up, downN: down, yaoN: yao, upper: u, lower: l, dong: d, ben: ben, bian: bian,
                    hu: [LiuyaoRules.trigramOf[String(h.suffix(3))]!, LiuyaoRules.trigramOf[String(h.prefix(3))]!], huFromBian: pure,
                    ti: d <= 3 ? u : l, yong: d <= 3 ? l : u)
    }
    /// 年月日时起卦(qiGuaByTime):年支序 + 月 + 日 为上卦,再加时支序为下卦,总数取爻。
    static func byTime(nianZhi: Int, yue: Int, ri: Int, shiZhi: Int) -> Cast {
        let s3 = nianZhi + yue + ri
        return cast(up: s3, down: s3 + shiZhi, yao: s3 + shiZhi)
    }
    /// 两数起卦(qiGuaByNumber):先数为上卦,后数为下卦,和取爻。
    static func byNumber(_ a: Int, _ b: Int) -> Cast { cast(up: a, down: b, yao: a + b) }

    /// 书中一例(读法包 meihua)的三个数:上卦 = Σup;下卦 = add ? Σup + Σdown : Σdown;动爻 = Σup + Σdown + Σextra。
    static func cast(_ e: StudyPack.MeihuaCase) -> Cast {
        let u = e.up.reduce(0) { $0 + $1.n }, d = e.down.reduce(0) { $0 + $1.n }, x = e.extra.reduce(0) { $0 + $1.n }
        return cast(up: u, down: e.add ? u + d : d, yao: u + d + x)
    }

    /// 体用之间(及互、变对体)的关系名:比和、生体、克体、体生、体克——只是五行关系,不出断语。
    static func relation(_ other: String, toTi ti: String) -> String? {
        guard let a = LiuyaoRules.trigramWuxing[other], let b = LiuyaoRules.trigramWuxing[ti], let r = GanzhiRules.relation(a, b) else { return nil }
        switch r {
        case .同: return "比和"
        case .生: return "生体"
        case .克: return "克体"
        case .被生: return "体生"
        case .被克: return "体克"
        }
    }
    /// 「余」的算式:n 除 d 取余(「除四八三十二,余二」)。
    static func division(_ n: Int, by d: Int) -> (times: Int, rest: Int) {
        let r = n % d
        return r == 0 ? (max(n / d - 1, 0), d) : (n / d, r)
    }
}
