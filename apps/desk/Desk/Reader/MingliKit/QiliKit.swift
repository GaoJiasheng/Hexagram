import SwiftUI
import UIKit

// 观数组第 5 批后半:《命理探原》起例演示(规格 docs/desk-mingli-interactive-design.md §5 探原一行;数据 docs/desk-reading-spec.md §6.13 读法包 qili)。
// 卷上起例门「怎么起」的十一种(推年、推月、推日、推时、大运、命宫、小限、胎元、息、变、小运),按书里的话一步一步走:
// 每一步一句人话 + 一句原文(摘句加重)+ 一个图(干支一格一格数过去、手掌十二位上逆数顺数);最后一步对照「书里写的」。
// 只用书中自己举的例(书里给的年、月、日、时与几天几时),不接读者生辰、不做输入器(书桌没有历法层);只排怎么起,不出判断。
// 书首页的形:全书门目图(1937 订正本卷上 / 卷下十四门,一格一篇)+ 起例入口,点一种在下面展开演示。

enum QiliText {
    static let foot = "只演书里举的例\u{FF0C}不接生辰、不做输入。"
    static func dayName(_ d: Int) -> String {
        if d <= 10 { return "初" + QiliRules.zhNum(d) }
        if d < 20 { return "十" + QiliRules.zhNum(d - 10) }
        if d == 20 { return "二十" }
        if d < 30 { return "廿" + QiliRules.zhNum(d - 20) }
        return "三十"
    }
    static func moment(_ m: QiliRules.Moment) -> String { QiliRules.monthName(m.m) + dayName(m.d) + m.h + "时" }
}

/// 一步:名、人话(** 加重)、原文落点(几处)、图。
struct QiliStep: Identifiable {
    let id: Int
    let name: String
    let body: String
    let quotes: [StudyPack.Loc]
    let vis: Vis
    /// 图:干支一格一格(上面一行小字标第几)、手掌十二位(各位上叠的字按 order 先后出来、hit 是落点)、两个时刻比先后。
    enum Vis {
        case none
        case chips([Chip])
        case palm(Palm)
        case moments(birth: QiliRules.Moment, lichun: QiliRules.Moment)
    }
    struct Chip: Hashable { var top: String; var text: String; var hi: Bool = false }
    struct Palm: Hashable { var labels: [String: String]; var order: [String]; var start: String?; var hit: String?; var faded: [String: String] = [:] }
}

// MARK: 每种起例的步

enum QiliSteps {
    typealias Demo = StudyPack.Qili.Demo
    typealias Ex = StudyPack.Qili.Ex
    private static let pairs = ["甲己", "乙庚", "丙辛", "丁壬", "戊癸"]
    private static func pairOf(_ g: String) -> String { pairs.first { $0.contains(g) } ?? g }

    /// 这一例的各步(最后一步都是「书里写的」)。
    static func build(_ d: Demo, _ e: Ex, segText: (Int, Int) -> String?) -> [QiliStep] {
        var out: [QiliStep] = []
        let ch = d.ch
        func L(_ seg: Int, _ k: String?) -> StudyPack.Loc { StudyPack.Loc(ch: ch, seg: seg, k: k) }
        func rule(_ i: Int) -> StudyPack.Loc { d.rules[safe: i].map { L($0.seg, $0.k) } ?? L(e.seg, e.k) }
        /// 例句里的某几个字(找得到才用,找不到退回整例的 k)。
        func exk(_ k: String) -> StudyPack.Loc { (segText(ch, e.seg)?.contains(k) ?? false) ? L(e.seg, k) : L(e.seg, e.k) }
        func add(_ name: String, _ body: String, _ q: [StudyPack.Loc], _ v: QiliStep.Vis = .none) { out.append(QiliStep(id: out.count, name: name, body: body, quotes: q, vis: v)) }
        let x = e.input
        switch d.key {
        case "nian":
            if let now = x.now, let age = x.age {
                let steps = QiliRules.decadeSteps(now: now, age: age)
                add("十岁一跳", "今年**\(now)**，一岁就是今年；每多十岁往回退十位（天干十个一轮，同干），一路数到\(QiliRules.zhNum(steps.last!.0))岁。",
                    [exk("一岁起" + now)], .chips(steps.enumerated().map { i, s in .init(top: QiliRules.zhNum(s.0) + "岁", text: s.1, hi: i == steps.count - 1) }))
                let (base, gz) = steps.last!
                let rest = age - base
                if rest > 0 {
                    let run = (0...rest).map { QiliRules.shift(gz, -$0) }
                    add("再逆行", "\(QiliRules.zhNum(base))岁是**\(gz)**，还差\(QiliRules.zhNum(rest))岁，再逆行\(QiliRules.zhNum(rest))位。",
                        [exk("再逆行" + QiliRules.zhNum(rest) + "位")], .chips(run.enumerated().map { i, g in .init(top: QiliRules.zhNum(base + i) + "岁", text: g, hi: i == rest) }))
                }
            } else if let y = x.year, let b = x.birth, let l = x.lichun {
                let bm = QiliRules.Moment(m: b.m, d: b.d, h: b.h), lm = QiliRules.Moment(m: l.m, d: l.d, h: l.h)
                let after = QiliRules.isAfter(bm, lm)
                add("比先后", "历书载明立春在**\(QiliText.moment(lm))**；生在**\(QiliText.moment(bm))**，" + (after ? (bm == lm ? "正当立春那一时辰，算已交。" : "在立春之后。") : "在立春之前。"),
                    [exk("立春")], .moments(birth: bm, lichun: lm))
                let r = QiliRules.yearByLichun(year: y, birth: bm, lichun: lm)
                let why = lm.m == 1 ? (after ? "正月立春之后生，用本年。" : "正月立春之前生，用上一年。") : (after ? "十二月立春之后生，用下一年。" : "十二月立春之前生，仍用本年。")
                add("定年", why + "**\(y)" + (r == y ? "" : " → \(r)") + "**。", [rule(e.rule ?? 0)],
                    .chips([.init(top: "本年", text: y, hi: r == y)] + (r == y ? [] : [.init(top: r == QiliRules.shift(y, -1) ? "上一年" : "下一年", text: r, hi: true)])))
            }
        case "yue":
            guard let yg = x.yearGan, let m = x.m else { break }
            let first = QiliRules.monthPillar(yearGan: yg, m: 1)
            let p = pairOf(yg)
            add("年上起正月", "**\(yg)**年属「\(p)」一组，正月起**\(first)**（五虎遁：年干相合的两年起法相同）。",
                [d.rules.count > 2 ? exkIn(ch, d.rules[2].seg, [p + "年正月起" + first, p + "之年正月起" + first], fallback: rule(2), segText) : rule(1)],
                .chips([.init(top: "正月", text: first, hi: m == 1)]))
            if m > 1 {
                let run = QiliRules.monthRun(yearGan: yg, to: m)
                add("顺数到生月", "正月\(first)起，一月一位顺数到**\(QiliRules.monthName(m))**。", [L(e.seg, e.k)],
                    .chips(run.enumerated().map { i, g in .init(top: QiliRules.monthName(i + 1), text: g, hi: i == run.count - 1) }))
            }
        case "ri":
            guard let b = x.base, let f = x.from, let t = x.to else { break }
            let run = (0...(t - f)).map { QiliRules.shift(b, $0) }
            add("历书顺数", "历书载明" + QiliText.dayName(f) + "是**\(b)**，一日一位顺数到**\(QiliText.dayName(t))**。", [rule(0)],
                .chips(run.enumerated().map { i, g in .init(top: QiliText.dayName(f + i), text: g, hi: i == run.count - 1) }))
        case "shi":
            guard let dg = x.dayGan, let h = x.h else { break }
            let first = QiliRules.hourPillar(dayGan: dg, h: "子"), p = pairOf(dg)
            add("日上起子时", "**\(dg)**日属「\(p)」一组，子时起**\(first)**（五鼠遁）。",
                [d.rules.count > 2 ? exkIn(ch, d.rules[2].seg, [p + "日起" + first + "时"], fallback: rule(2), segText) : rule(1)],
                .chips([.init(top: "子时", text: first, hi: h == "子")]))
            if h != "子" {
                let run = QiliRules.hourRun(dayGan: dg, to: h)
                add("顺数到生时", "子时\(first)起，一时一位顺数到**\(h)时**。", [L(e.seg, e.k)],
                    .chips(run.enumerated().map { i, g in .init(top: GanzhiRules.zhi[i] + "时", text: g, hi: i == run.count - 1) }))
            }
        case "dayun":
            guard let yg = x.yearGan, let male = x.male, let mo = x.month, let days = x.days, let shi = x.shi else { break }
            let fw = QiliRules.dayunForward(yearGan: yg, male: male)
            let yy = QiliRules.isYang(yg) ? "阳" : "阴", sex = male ? "男" : "女"
            add("顺还是逆", "年干**\(yg)**属\(yy)，\(sex)命——\(yy)\(sex)" + (fw ? "**顺行**，数到未来的节。" : "**逆行**，数到过去的节。"), [rule(0)],
                .chips([.init(top: "年干", text: yg), .init(top: "\(yy)\(sex)", text: fw ? "顺" : "逆", hi: true)]))
            let q = QiliRules.qiyun(days: days, shi: shi)
            var body = "从生日数到节，书里写**" + (e.dk ?? "") + "**。"
            if let n = e.note { body += "（" + n + "）" }
            add("实历几天", body, [L(e.seg, e.dk)],
                .chips([.init(top: "天", text: QiliRules.zhNum(days)), .init(top: shi < 0 ? "欠时" : "零时", text: QiliRules.zhNum(abs(shi)))]))
            let t = days * 12 + shi
            add("三日一岁", "三日为一岁，一日折四个月（一百二十天）、一时折十天。共\(QiliRules.zhNum(t))时，近**\(QiliRules.zhNum(q.years))岁**的\(QiliRules.zhNum(q.years * 36))时，"
                + (q.rem == 0 ? "正好。" : (q.rem < 0 ? "差" : "多") + QiliRules.zhNum(abs(q.rem / 10)) + "时 → **" + (q.rem < 0 ? "欠" : "多") + QiliRules.zhNum(abs(q.rem)) + "天**。") + "起运：**\(q.text)**。",
                [rule(2), L(e.seg, e.qk)], .chips([.init(top: "起运", text: q.text, hi: true)]))
            let yun = QiliRules.dayunList(month: mo, forward: fw)
            let ages = QiliRules.dayunAges(start: q.years)
            add("排大运", "从月柱**\(mo)**" + (fw ? "顺" : "逆") + "排，一步一柱、十年一易。", [rule(3), L(e.yseg ?? e.seg, e.yk)],
                .chips([.init(top: "月柱", text: mo)] + yun.enumerated().map { i, g in .init(top: ages[i], text: g, hi: false) }))
        case "minggong":
            guard let yg = x.yearGan, let m = x.m, let h = x.h else { break }
            let pos = QiliRules.palmMonthPos(m)
            var months: [String: String] = [:], order: [String] = []
            for i in 1...12 { let z = QiliRules.palmMonthPos(i); months[z] = QiliRules.monthName(i); if i <= m { order.append(z) } }
            var body = "手掌上子位起正月，向亥逆数到**\(QiliRules.monthName(m))**，落在**\(pos)**位。"
            var qs = [rule(0)]
            if let mk = e.mk { body = "这一例生在十二月、已过大寒——交过中气作次月，**作正月推**。" + body; qs = [rule(3), L(e.seg, mk), rule(0)] }
            add("逆数到生月", body, qs, .palm(.init(labels: months, order: order, start: "子", hit: pos)))
            var hours: [String: String] = [:], horder: [String] = []
            let hi = QiliRules.zi(h)
            var landing = pos
            for k in 0..<12 {
                let at = GanzhiRules.zhi[QiliRules.mod(QiliRules.zi(pos) + k, 12)], hz = GanzhiRules.zhi[(hi + k) % 12]
                hours[at] = hz + "时"; horder.append(at)
                if hz == "卯" { landing = at; break }
            }
            add("加时顺数到卯", "把生时**\(h)**加在\(pos)位上，一位一时顺数，数到卯，卯落在**\(landing)**位——命宫在**\(landing)**。", [rule(1)],
                .palm(.init(labels: hours, order: horder, start: pos, hit: landing, faded: months)))
            let gz = QiliRules.palaceGZ(yearGan: yg, zhi: landing)
            let n = QiliRules.mod(QiliRules.zi(landing) - 2, 12)
            let run = (0...n).map { QiliRules.palaceGZ(yearGan: yg, zhi: GanzhiRules.zhi[($0 + 2) % 12]) }
            add("年干遁宫干", "以年干遁之：\(yg)年正月起\(run[0])，顺数到\(landing) → **\(gz)**。", [rule(2)],
                .chips(run.enumerated().map { i, g in .init(top: GanzhiRules.zhi[(i + 2) % 12], text: g, hi: i == n) }))
            let xin = QiliRules.minggongXin(m: m, h: h)
            add("心算对照", "补遗《心算命宫法》：月数\(QiliRules.zhNum(m)) + 时数\(QiliRules.zhNum(QiliRules.xinNum(h)))（寅一……丑十二）= \(QiliRules.zhNum(xin.sum))，"
                + (xin.sum < 14 ? "不满十四，补" : "满十四，补到二十六，补") + "\(QiliRules.zhNum(xin.add))——\(QiliRules.zhNum(xin.add))即**\(xin.zhi)**，与手掌法相同。",
                d.xin.map { [StudyPack.Loc(ch: $0.ch, seg: $0.seg, k: $0.k)] } ?? [], .chips([.init(top: "月", text: QiliRules.zhNum(m)), .init(top: "时", text: QiliRules.zhNum(QiliRules.xinNum(h))), .init(top: "补", text: QiliRules.zhNum(xin.add)), .init(top: "宫", text: xin.zhi, hi: true)]))
        case "xiaoxian":
            guard let mg = x.mg, let yz = x.yz, let lz = x.lz, let lg = x.lnGan else { break }
            var labels: [String: String] = [:], order: [String] = []
            var landing = mg
            for k in 0..<12 {
                let at = GanzhiRules.zhi[QiliRules.mod(QiliRules.zi(mg) - k, 12)], z = GanzhiRules.zhi[(QiliRules.zi(yz) + k) % 12]
                labels[at] = z; order.append(at)
                if z == lz { landing = at; break }
            }
            add("年支加命宫逆数", "生年支**\(yz)**加在命宫\(mg)位上，一位一支逆数，数到流年支**\(lz)**，落在**\(landing)**位——小限在**\(landing)**。", [rule(0)],
                .palm(.init(labels: labels, order: order, start: mg, hit: landing)))
            let gz = QiliRules.palaceGZ(yearGan: lg, zhi: landing)
            let n = QiliRules.mod(QiliRules.zi(landing) - 2, 12)
            let run = (0...n).map { QiliRules.palaceGZ(yearGan: lg, zhi: GanzhiRules.zhi[($0 + 2) % 12]) }
            add("流年干遁", "以流年干遁之：\(lg)年正月起\(run[0])，顺数到\(landing) → **\(gz)**。", [rule(1)],
                .chips(run.enumerated().map { i, g in .init(top: GanzhiRules.zhi[(i + 2) % 12], text: g, hi: i == n) }))
            let xin = QiliRules.xiaoxianXin(mg: mg, yz: yz, lz: lz)
            add("心算对照", "补遗《心算命宫法》：命宫数\(QiliRules.zhNum(QiliRules.xinNum(mg))) + 生年数\(QiliRules.zhNum(QiliRules.xinNum(yz))) − 流年数\(QiliRules.zhNum(QiliRules.xinNum(lz))) = \(QiliRules.zhNum(xin.n))，即**\(xin.zhi)**，与手掌法相同。",
                d.xin.map { [StudyPack.Loc(ch: $0.ch, seg: $0.seg, k: $0.k)] } ?? [], .chips([.init(top: "限", text: xin.zhi, hi: true)]))
        case "taiyuan":
            if e.rule == 1, let day = x.day {
                add("当生前三百日", "三百日是五个六十日，干支一周六十，五周回到原处——受胎之日就是生日**\(day)**。", [rule(1), L(e.seg, e.k)],
                    .chips([.init(top: "生日", text: day), .init(top: "前三百日", text: day, hi: true)]))
            } else if let mo = x.month {
                let g0 = QiliRules.g(mo), z0 = QiliRules.z(mo)
                let g1 = QiliRules.heGanNext(g0)
                add("月干前一位", "生月**\(mo)**，月干\(g0)往前一位是**\(g1)**。", [rule(0)], .chips([.init(top: "月干", text: g0), .init(top: "前一位", text: g1, hi: true)]))
                let zs = (0...3).map { GanzhiRules.zhi[(QiliRules.zi(z0) + $0) % 12] }
                add("月支前三位", "月支\(z0)往前数三位是**\(zs[3])**。胎元**\(QiliRules.taiyuan(month: mo))**。", [rule(0)],
                    .chips(zs.enumerated().map { i, z in .init(top: i == 0 ? "月支" : "第" + QiliRules.zhNum(i) + "位", text: z, hi: i == 3) }))
            }
        case "xi", "bian":
            guard let gz = d.key == "xi" ? x.day : x.hour else { break }
            let who = d.key == "xi" ? "日" : "时"
            add("干合", "\(who)上**\(QiliRules.g(gz))**，与它相合的是**\(QiliRules.heGan(QiliRules.g(gz)))**（天干五合）。", [rule(0)],
                .chips([.init(top: who + "干", text: QiliRules.g(gz)), .init(top: "所合", text: QiliRules.heGan(QiliRules.g(gz)), hi: true)]))
            add("支合", "\(who)支**\(QiliRules.z(gz))**，与它相合的是**\(QiliRules.heZhi(QiliRules.z(gz)))**（地支六合）。" + (d.key == "xi" ? "息" : "变") + "是**\(QiliRules.heOf(gz))**。", [rule(0)],
                .chips([.init(top: who + "支", text: QiliRules.z(gz)), .init(top: "所合", text: QiliRules.heZhi(QiliRules.z(gz)), hi: true)]))
        case "xiaoyun":
            guard let h = x.hour, let f = x.forward else { break }
            add("顺还是逆", e.title.hasPrefix("阳年男") ? "阳年男命，**顺行**。" : "阳年女命，**逆行**。", [rule(0)],
                .chips([.init(top: "生时", text: h), .init(top: "方向", text: f ? "顺" : "逆", hi: true)]))
            let run = QiliRules.xiaoyunList(hour: h, forward: f)
            add("一位一岁", "从生时\(h)起，一岁一位：" + run.joined(separator: "、") + "。", [L(e.seg, e.k)],
                .chips([.init(top: "生时", text: h)] + run.enumerated().map { i, g in .init(top: QiliRules.zhNum(i + 1) + "岁", text: g, hi: i == run.count - 1) }))
        default: break
        }
        add("书里写的", "", [L(e.seg, e.k)])
        return out
    }

    /// 在某段里找头一个出现的 k(几种写法挨个试),找不到用 fallback。
    private static func exkIn(_ ch: Int, _ seg: Int, _ ks: [String], fallback: StudyPack.Loc, _ segText: (Int, Int) -> String?) -> StudyPack.Loc {
        guard let o = segText(ch, seg) else { return fallback }
        return ks.first { o.contains($0) }.map { StudyPack.Loc(ch: ch, seg: seg, k: $0) } ?? fallback
    }
}

extension QiliRules {
    /// 天干往前一位(胎元用)。
    static func heGanNext(_ g: String) -> String { GanzhiRules.gan[mod(gi(g) + 1, 10)] }
}

// MARK: 演示(一种起例)

struct QiliDemo: View {
    let demo: StudyPack.Qili.Demo
    let pack: BookPack?
    let accent: Color
    var open: ((StudyPack.Loc) -> Void)? = nil
    @State private var ex: Int
    @State private var step = 0
    @State private var reveal = 99
    @State private var token = 0
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    init(demo: StudyPack.Qili.Demo, pack: BookPack?, accent: Color, ex: Int = 0, open: ((StudyPack.Loc) -> Void)? = nil) {
        self.demo = demo; self.pack = pack; self.accent = accent; self.open = open
        _ex = State(initialValue: max(0, min(ex, demo.exs.count - 1)))
    }

    private func seg(_ ch: Int, _ s: Int) -> String? { pack?.chapter(ch)?.segs[safe: s]?.o }
    private var e: StudyPack.Qili.Ex { demo.exs[ex] }
    private var steps: [QiliStep] { QiliSteps.build(demo, e, segText: seg) }

    private func go(_ to: Int) {
        guard (0..<steps.count).contains(to) else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        if reduce { withAnimation(KitMotion.fade(0.3)) { step = to; reveal = 99 } }
        else { step = to; reveal = 0; token += 1 }
    }

    var body: some View {
        let ss = steps
        let cur = ss[min(step, ss.count - 1)]
        VStack(alignment: .leading, spacing: 12) {
            if demo.exs.count > 1 {
                FadeScroll {
                    HStack(spacing: 6) {
                        ForEach(demo.exs.indices, id: \.self) { i in
                            Button {
                                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                                withAnimation(KitMotion.fade(0.2)) { ex = i; step = 0; reveal = 99 }
                            } label: {
                                Text(demo.exs[i].title).font(Fonts.sys(12.5, weight: i == ex ? .semibold : .regular, grow: Fonts.growGrid))
                                    .foregroundStyle(i == ex ? accent : Ink.text)
                                    .padding(.horizontal, 10).frame(minHeight: 36)
                                    .background(i == ex ? accent.opacity(0.12) : Ink.paper.opacity(0.7), in: Capsule())
                                    .overlay(Capsule().stroke(i == ex ? accent.opacity(0.5) : Ink.line, lineWidth: 0.5))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("书中的例" + FW.comma + demo.exs[i].title).accessibilityValue(i == ex ? "已选" : "")
                        }
                    }
                }
            }
            stepBar(ss)
            Group {
                if cur.name == "书里写的" { finale } else { stepView(cur) }
            }
            .id("\(ex)-\(step)")
            .transition(.opacity)
            HStack(spacing: 10) {
                Spacer()
                Button { go(step - 1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }
                    .buttonStyle(.plain).foregroundStyle(step > 0 ? accent : Ink.faint).disabled(step == 0).accessibilityLabel("上一步")
                Button { go(step + 1) } label: {
                    Text(step + 1 < ss.count ? "下一步" : "演示完了").font(Fonts.sys(14, weight: .semibold, grow: Fonts.growGrid))
                        .foregroundStyle(.white).padding(.horizontal, 16).frame(minHeight: 40)
                        .background(step + 1 < ss.count ? accent : Ink.faint, in: Capsule())
                }.buttonStyle(.plain).disabled(step + 1 >= ss.count)
            }
        }
        .task(id: token) {
            guard token > 0 else { return }
            for k in 1...13 {
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(k == 1 ? 0.12 : 0.2))
                if Task.isCancelled { return }
                withAnimation(KitMotion.spring(0.3)) { reveal = k }
            }
            reveal = 99
        }
        .kitDebugAuto { v in if let i = Int(v) { go(i) } }
        #if DEBUG
        .task {
            // 调试:DESK_QILI_STEP=<步> 打开 1.2 秒后走到那一步(配 DESK_KIT_SLOW 放慢看关键帧)
            guard let v = ProcessInfo.processInfo.environment["DESK_QILI_STEP"], let i = Int(v) else { return }
            try? await Task.sleep(nanoseconds: 1_200_000_000)
            go(i)
        }
        #endif
    }

    private func stepBar(_ ss: [QiliStep]) -> some View {
        FadeScroll {
            HStack(spacing: 4) {
                ForEach(ss) { s in
                    let i = s.id
                    Button { go(i) } label: {
                        Text(s.name).font(Fonts.sys(12.5, weight: i == step ? .semibold : .regular, grow: Fonts.growGrid))
                            .foregroundStyle(i == step ? Color.white : (i < step ? Ink.text : Ink.soft))
                            .padding(.horizontal, 10).frame(minWidth: 56, minHeight: 34)
                            .background(i == step ? accent : (i < step ? accent.opacity(0.14) : Ink.paper.opacity(0.7)), in: RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("第 \(i + 1) 步" + FW.comma + s.name).accessibilityValue(i == step ? "当前" : "")
                }
            }
        }
    }

    private func stepView(_ s: QiliStep) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(BHAttr.text(s.body, accent: accent, boldColor: Ink.text)).font(Fonts.sys(15, grow: Fonts.growGrid)).lineSpacing(4)
                .foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            vis(s.vis)
            ForEach(Array(s.quotes.enumerated()), id: \.offset) { _, q in quote(q) }
        }
    }

    @ViewBuilder private func vis(_ v: QiliStep.Vis) -> some View {
        switch v {
        case .none: EmptyView()
        case .chips(let cs):
            FadeScroll {
                HStack(spacing: 5) {
                    ForEach(Array(cs.enumerated()), id: \.offset) { i, c in
                        if i > 0 { Image(systemName: "chevron.right").font(.system(size: 8, weight: .bold)).foregroundStyle(Ink.faint).opacity(reveal > i ? 1 : 0) }
                        chip(c).opacity(reveal > i ? 1 : 0.08)
                    }
                }
                .padding(.vertical, 2)
            }
        case .palm(let p): PalmGrid(palm: p, reveal: reveal, accent: accent)
        case .moments(let b, let l): moments(b, l)
        }
    }

    private func chip(_ c: QiliStep.Chip) -> some View {
        VStack(spacing: 2) {
            Text(c.top).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(c.hi ? accent : Ink.faint).lineLimit(1)
            Group {
                if c.text.count == 2, GanzhiRules.isValidGanZhi(c.text) { ganzhiText(c.text, size: 17) }
                else if c.text.count == 1, GanzhiRules.wuxingOf(c.text) != nil { Text(c.text).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(c.text)) }
                else { Text(c.text).font(Fonts.song(15, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text) }
            }
        }
        .padding(.horizontal, 7).padding(.vertical, 5)
        .frame(minWidth: 44)
        .background(c.hi ? accent.opacity(0.12) : Ink.paper.opacity(0.8), in: RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.hi ? accent.opacity(0.7) : Ink.line, lineWidth: c.hi ? 1.2 : 0.5))
        .accessibilityElement(children: .ignore).accessibilityLabel(c.top + FW.comma + c.text)
    }

    private func moments(_ b: QiliRules.Moment, _ l: QiliRules.Moment) -> some View {
        let after = QiliRules.isAfter(b, l)
        let rows: [(String, QiliRules.Moment, Bool)] = after ? [("立春", l, false), ("生", b, true)] : [("生", b, true), ("立春", l, false)]
        return VStack(alignment: .leading, spacing: 4) {
            ForEach(Array(rows.enumerated()), id: \.offset) { i, r in
                HStack(spacing: 8) {
                    Text(r.0).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(r.2 ? accent : Ink.soft).frame(width: 34, alignment: .leading)
                    Text(QiliText.moment(r.1)).font(Fonts.song(15.5, bold: r.2, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                }
                .opacity(reveal > i ? 1 : 0.1)
                if i == 0 { Image(systemName: "arrow.down").font(.system(size: 10, weight: .bold)).foregroundStyle(Ink.faint).padding(.leading, 10).accessibilityHidden(true) }
            }
        }
        .padding(10)
        .background(Ink.paper.opacity(0.7), in: RoundedRectangle(cornerRadius: 10))
        .accessibilityElement(children: .combine)
    }

    private func quote(_ q: StudyPack.Loc) -> some View {
        let o = q.seg.flatMap { seg(q.ch, $0) }
        return Button { open?(q) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Group {
                    if let o { Text(StudyPlace.excerpt(o, k: q.k, accent: accent, size: 14, before: 12)) } else { Text("\u{300C}" + (q.k ?? "") + "\u{300D}") }
                }
                .font(Fonts.song(14, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineSpacing(2).lineLimit(4)
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                if open != nil { Image(systemName: "chevron.right").font(Fonts.sys(9.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent) }
            }
            .padding(.leading, 9).padding(.vertical, 2)
            .overlay(alignment: .leading) { RoundedRectangle(cornerRadius: 1.5).fill(accent.opacity(0.5)).frame(width: 2.5) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(open == nil)
        .accessibilityLabel("原文" + FW.colon + (q.k ?? ""))
        .accessibilityHint(open == nil ? "" : "回到书里这一段")
    }

    private var finale: some View {
        let got = QiliRules.compute(demo.key, e)
        let same = got == e.out
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 10) {
                Text("照书里的规则算得").font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                result(got)
            }
            HStack(spacing: 6) {
                Image(systemName: same ? "checkmark.circle.fill" : "exclamationmark.circle").foregroundStyle(same ? accent : Color(UIColor.inkWarn))
                Text(same ? "与书里写的相同" : "与书里写的不同（见下面原文）").font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
            }
            .accessibilityElement(children: .combine)
            quote(StudyPack.Loc(ch: demo.ch, seg: e.seg, k: e.k))
            if demo.key == "taiyuan", let last = demo.rules.last { quote(StudyPack.Loc(ch: demo.ch, seg: last.seg, k: last.k)) }
        }
    }

    @ViewBuilder private func result(_ o: StudyPack.Qili.Out?) -> some View {
        switch o {
        case .one(let s): ganzhiText(s, size: 24)
        case .list(let a): HStack(spacing: 6) { ForEach(a, id: \.self) { ganzhiText($0, size: 18) } }
        case .dayun(let qi, let yun):
            VStack(alignment: .leading, spacing: 4) {
                Text(qi).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(accent)
                FadeScroll { HStack(spacing: 5) { ForEach(Array(yun.enumerated()), id: \.offset) { _, g in ganzhiText(g, size: 15) } } }
            }
        case nil: Text("—").foregroundStyle(Ink.faint)
        }
    }
}

// MARK: 手掌十二位

/// 原书手掌图的排法:上一行巳午未申,左列辰卯,右列酉戌,下一行寅丑子亥(中间空)。每位写定位支,叠一层这一步数到的字(月份、时、年支),
/// order 里的位一个一个亮出来;start 是起点、hit 是落点。
struct PalmGrid: View {
    let palm: QiliStep.Palm
    var reveal: Int = 99
    let accent: Color
    struct Pos: Hashable { var z: String; var r: Int; var c: Int }
    static let cells: [Pos] = [.init(z: "巳", r: 0, c: 0), .init(z: "午", r: 0, c: 1), .init(z: "未", r: 0, c: 2), .init(z: "申", r: 0, c: 3),
                               .init(z: "辰", r: 1, c: 0), .init(z: "酉", r: 1, c: 3), .init(z: "卯", r: 2, c: 0), .init(z: "戌", r: 2, c: 3),
                               .init(z: "寅", r: 3, c: 0), .init(z: "丑", r: 3, c: 1), .init(z: "子", r: 3, c: 2), .init(z: "亥", r: 3, c: 3)]
    var body: some View {
        GeometryReader { g in
            let w = min(g.size.width, 340), side = (w - 3 * 6) / 4
            ZStack(alignment: .topLeading) {
                ForEach(Self.cells, id: \.z) { p in
                    cell(p.z, side: side).offset(x: CGFloat(p.c) * (side + 6), y: CGFloat(p.r) * (side + 6))
                }
                Text("手掌").font(Fonts.song(15, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                    .frame(width: side * 2 + 6, height: side * 2 + 6).offset(x: side + 6, y: side + 6).accessibilityHidden(true)
            }
            .frame(width: w, height: w, alignment: .topLeading)
            .frame(maxWidth: .infinity)
        }
        .aspectRatio(1, contentMode: .fit)
        .frame(maxWidth: 340)
        .frame(maxWidth: .infinity)
    }

    private func cell(_ z: String, side: CGFloat) -> some View {
        let idx = palm.order.firstIndex(of: z)
        let shown: Bool = idx.map { reveal > $0 } ?? false
        let label: String? = palm.labels[z]
        let isHit: Bool = palm.hit == z && (idx.map { reveal > $0 } ?? true)
        let isStart: Bool = palm.start == z
        let zColor: Color = isHit ? Color.white : gColor(z)
        let labColor: Color = isHit ? Color.white : accent
        let fill: Color = isHit ? accent : (shown ? accent.opacity(0.1) : Ink.paper.opacity(0.8))
        let stroke: Color = isStart ? accent : Ink.line
        let dash: [CGFloat] = isStart && !isHit ? [4, 3] : []
        var spoken: String = z + "位"
        if shown { spoken += FW.comma + (label ?? "") }
        if isHit { spoken += FW.comma + "落点" }
        let zFont = Fonts.song(side * 0.3, bold: true, grow: Fonts.growGrid)
        let lFont = Fonts.sys(side * 0.17, weight: .semibold, grow: Fonts.growGrid)
        let fFont = Fonts.sys(side * 0.15, grow: Fonts.growGrid)
        return VStack(spacing: 2) {
            Text(z).font(zFont).foregroundStyle(zColor)
            if let label, shown { Text(label).font(lFont).foregroundStyle(labColor).lineLimit(1).minimumScaleFactor(0.6) }
            else if let f = palm.faded[z] { Text(f).font(fFont).foregroundStyle(Ink.faint).lineLimit(1).minimumScaleFactor(0.6) }
            else { Text(" ").font(lFont) }
        }
        .frame(width: side, height: side)
        .background(fill, in: RoundedRectangle(cornerRadius: 9))
        .overlay(RoundedRectangle(cornerRadius: 9).stroke(stroke, style: StrokeStyle(lineWidth: isStart ? 1.6 : 0.6, dash: dash)))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken)
    }
}

// MARK: 书首页的形:全书门目 + 起例入口

struct QiliForm: View {
    let q: StudyPack.Qili
    let pack: BookPack
    let accent: Color
    var focus: String? = nil
    var open: (StudyPack.Loc) -> Void
    @State private var sel: String?
    @State private var pick: String?      // 门目图上点的那一格:「c<章>」或「m<门>:<序>」

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 10) {
                    legend(filled: true, "一格一篇")
                    if q.vols.contains(where: { !$0.miss.isEmpty }) { legend(filled: false, "缺篇") }
                }
                ForEach(q.vols, id: \.self) { v in volRow(v) }
                appendixRow
                if let pick { pickDetail(pick) }
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("卷上 · 起例门").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                Text("书里讲「怎么起」的十一种，点一种按书里的例一步一步走：").font(Fonts.sys(13)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                ChipFlow(spacing: 8) {
                    ForEach(q.demos, id: \.key) { d in
                        let on = sel == d.key
                        Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); withAnimation(KitMotion.fade(0.2)) { sel = on ? nil : d.key } } label: {
                            Text(d.title).font(Fonts.sys(13, weight: on ? .semibold : .regular)).foregroundStyle(on ? accent : Ink.text)
                                .padding(.horizontal, 10).frame(minHeight: 38)
                                .background(on ? accent.opacity(0.12) : Ink.paper.opacity(0.7), in: Capsule())
                                .overlay(Capsule().stroke(on ? accent.opacity(0.5) : Ink.line, lineWidth: 0.5))
                        }
                        .buttonStyle(.plain)
                        .accessibilityValue(on ? "已展开" : "")
                    }
                }
                ForEach(q.skipped, id: \.title) { s in
                    Text("\u{300A}" + s.title + "\u{300B}" + s.why + "\u{3002}").font(Fonts.sys(12)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
                }
                if let k = sel, let d = q.demo(k) {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text(d.title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                            Spacer()
                            Button { open(StudyPack.Loc(ch: d.ch, seg: nil, k: nil)) } label: {
                                HStack(spacing: 3) { Text("读这一篇").font(Fonts.sys(13, weight: .semibold)); Image(systemName: "chevron.right").font(.system(size: 9.5, weight: .bold)) }
                                    .foregroundStyle(accent).frame(minHeight: 40)
                            }.buttonStyle(.plain)
                        }
                        QiliDemo(demo: d, pack: pack, accent: accent, open: open).id(d.key)
                        Text(QiliText.foot).font(Fonts.sys(11.5)).foregroundStyle(Ink.faint)
                    }
                    .padding(12)
                    .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
                    .transition(.opacity)
                }
            }
        }
        .onAppear {
            if let f = focus ?? formDebugPick.flatMap({ v in q.demo(v) != nil ? v : nil }), q.demo(f) != nil { sel = f }
        }
    }

    private func legend(filled: Bool, _ t: String) -> some View {
        HStack(spacing: 4) {
            RoundedRectangle(cornerRadius: 2).fill(filled ? accent.opacity(0.55) : Color.clear).frame(width: 10, height: 10)
                .overlay(RoundedRectangle(cornerRadius: 2).stroke(filled ? Color.clear : Ink.faint, style: StrokeStyle(lineWidth: 1, dash: [2, 1.5])))
            Text(t).font(Fonts.sys(11.5)).foregroundStyle(Ink.soft)
        }
        .accessibilityElement(children: .combine)
    }

    private func volRow(_ v: StudyPack.Qili.Vol) -> some View {
        let chs = v.from.map { f in Array(f...(v.to ?? f)) } ?? []
        let isQili = v.name == "起例"
        return HStack(alignment: .top, spacing: 8) {
            VStack(alignment: .leading, spacing: 0) {
                Text(v.juan).font(Fonts.sys(11.5, weight: .semibold)).foregroundStyle(isQili ? accent : Ink.soft)
                Text(v.name).font(Fonts.song(14, bold: true)).foregroundStyle(chs.isEmpty ? Ink.faint : Ink.text).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(width: 70, alignment: .leading)
            .accessibilityElement(children: .combine)
            .accessibilityLabel(volSpoken(v, chs.count))
            ChipFlow(spacing: 3) {
                ForEach(chs, id: \.self) { c in square(filled: true, on: pick == "c\(c)", strong: isQili) { pick = pick == "c\(c)" ? nil : "c\(c)" }
                        .accessibilityLabel(pack.chapter(c)?.title ?? "第 \(c) 篇") }
                ForEach(Array(v.miss.enumerated()), id: \.offset) { i, m in
                    let key = "m\(v.name):\(i)"
                    square(filled: false, on: pick == key, strong: false) { pick = pick == key ? nil : key }.accessibilityLabel("缺" + FW.comma + m.title)
                }
            }
            .padding(.top, 3)
            Spacer(minLength: 0)
            Text(chs.isEmpty ? "整卷缺" : "\(chs.count)" + (v.miss.isEmpty ? "" : " / 缺 \(v.miss.count)")).font(Fonts.num(11.5)).foregroundStyle(Ink.faint)
                .padding(.top, 3).accessibilityHidden(true)
        }
    }

    private func volSpoken(_ v: StudyPack.Qili.Vol, _ n: Int) -> String {
        var t: String = v.juan + v.name + "门" + FW.comma + "\(n) 篇"
        if !v.miss.isEmpty { t += FW.comma + "缺 \(v.miss.count) 篇" }
        return t
    }

    /// 门外的:卷首诸序、题辞、凡例与书末两跋。
    @ViewBuilder private var appendixRow: some View {
        let inVol = Set(q.vols.flatMap { v in v.from.map { Array($0...(v.to ?? $0)) } ?? [] })
        let rest = pack.chapters.map(\.no).filter { !inVol.contains($0) && $0 > 0 }
        if !rest.isEmpty {
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("附").font(Fonts.sys(11.5, weight: .semibold)).foregroundStyle(Ink.soft)
                    Text("序 · 跋").font(Fonts.song(12.5, bold: true)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.7)
                }
                .frame(width: 70, alignment: .leading)
                ChipFlow(spacing: 3) {
                    ForEach(rest, id: \.self) { c in square(filled: true, on: pick == "c\(c)", strong: false) { pick = pick == "c\(c)" ? nil : "c\(c)" }
                            .accessibilityLabel(pack.chapter(c)?.title ?? "第 \(c) 篇") }
                }
                .padding(.top, 3)
                Spacer(minLength: 0)
            }
        }
    }

    private func square(filled: Bool, on: Bool, strong: Bool, _ tap: @escaping () -> Void) -> some View {
        Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); withAnimation(KitMotion.fade(0.15)) { tap() } } label: {
            RoundedRectangle(cornerRadius: 3)
                .fill(filled ? accent.opacity(on ? 1 : (strong ? 0.6 : 0.38)) : (on ? accent.opacity(0.15) : Color.clear))
                .overlay(RoundedRectangle(cornerRadius: 3).stroke(filled ? Color.clear : (on ? accent : Ink.faint), style: StrokeStyle(lineWidth: 1, dash: filled ? [] : [2.5, 2])))
                .frame(width: 15, height: 15)
                .padding(3)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private func pickDetail(_ p: String) -> some View {
        if p.hasPrefix("c"), let c = Int(p.dropFirst()), let t = pack.chapter(c)?.title {
            HStack(spacing: 8) {
                Text(t).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.text)
                Spacer()
                if let d = q.demos.first(where: { $0.ch == c }) {
                    Button { withAnimation(KitMotion.fade(0.2)) { sel = d.key } } label: { Text("看演示").font(Fonts.sys(13, weight: .semibold)).foregroundStyle(accent).frame(minHeight: 40) }.buttonStyle(.plain)
                }
                Button { open(StudyPack.Loc(ch: c, seg: nil, k: nil)) } label: {
                    HStack(spacing: 3) { Text("读这一篇").font(Fonts.sys(13, weight: .semibold)); Image(systemName: "chevron.right").font(.system(size: 9.5, weight: .bold)) }
                        .foregroundStyle(accent).frame(minHeight: 40)
                }.buttonStyle(.plain)
            }
            .padding(.horizontal, 10).background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 9))
        } else if p.hasPrefix("m") {
            let parts = p.dropFirst().split(separator: ":")
            if parts.count == 2, let v = q.vols.first(where: { $0.name == String(parts[0]) }), let i = Int(parts[1]), let m = v.miss[safe: i] {
                VStack(alignment: .leading, spacing: 2) {
                    Text(v.name + " · " + m.title).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.text)
                    Text(m.why + "\u{3002}").font(Fonts.sys(12.5)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                }
                .padding(10).frame(maxWidth: .infinity, alignment: .leading)
                .background(Ink.paper.opacity(0.8), in: RoundedRectangle(cornerRadius: 9))
                .overlay(RoundedRectangle(cornerRadius: 9).stroke(Ink.line, style: StrokeStyle(lineWidth: 0.8, dash: [3, 2])))
            }
        }
    }
}
