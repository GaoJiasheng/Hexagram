import SwiftUI
import UIKit

// 观数组第 5 批:《增删卜易》的卦例盘、装卦分步、八宫六十四卦盘(规格 docs/desk-mingli-interactive-design.md §5 增删一行;数据 §6.12 读法包 guali)。
// 规矩(研习不断卦):件只摆卦——宫、纳甲、六亲、世应、动变、六神、旬空、月破、月日对各爻的生克冲合;不出吉凶、不出「此卦主……」。
// 书里的断语只在「书里的话」里照原文引。不给读者自己起卦的入口:只摆书里给的卦与日子。
// 规则在 Model/LiuyaoRules.swift(与站内 bagong / najia 对拍、与全书 439 张装卦表逐项复现);文字集中在 GuaText(单测扫断语字样)。

// MARK: 文字

enum GuaText {
    typealias L = LiuyaoRules
    static let foot = "只摆卦\u{FF0C}不断卦\u{FF1B}书中断语见「书里的话」。"

    static func posName(_ p: Int) -> String { GuaRules.placeName(p) }
    /// 「巽之涣」「姤」
    static func title(ben: String, bian: String?) -> String { (L.name(ben) ?? "") + (bian.flatMap(L.name).map { "之" + $0 } ?? "") }
    static func full(_ b: String) -> String { L.fullName(b) ?? L.name(b) ?? "" }

    /// 宫:「巽为风是巽宫本宫卦,世在上爻、应在三爻。」
    static func palace(_ b: String) -> String? {
        guard let p = L.palace(b) else { return nil }
        return full(b) + "是" + p.name + p.generationName + "卦" + FW.comma + "世在" + posName(p.shi) + "、应在" + posName(p.ying) + FW.period
    }

    /// 点一爻的详情。
    static func line(_ l: L.Line, board: L.Board, month: String?, day: String?, book: L.Item?) -> KitDetailData {
        let b = board.ben, p = board.palace
        var out: [String] = []
        let inner = l.pos <= 3
        let tri = (inner ? L.lower(b) : L.upper(b)) ?? ""
        let zs = (L.najiaZhi[tri] ?? [])
        let three = inner ? Array(zs.prefix(3)) : Array(zs.suffix(3))
        out.append("**纳甲**\u{FF1A}" + posName(l.pos) + "在" + (inner ? "下卦（内卦）" : "上卦（外卦）") + FW.comma + "是" + tri + FW.period
                   + tri + "在" + (inner ? "内" : "外") + "卦纳" + l.najia.gan + FW.comma + "自下而上配" + three.map { $0 + (GanzhiRules.zhiWuxing($0) ?? "") }.joined(separator: "、")
                   + FW.comma + "这一爻是第" + ["一", "二", "三"][(l.pos - 1) % 3] + "位\u{FF1A}**" + l.najia.zhi + l.najia.wuxing + "**。")
        out.append("**六亲**\u{FF1A}" + p.name + "属" + p.wuxing + FW.comma + l.najia.wuxing + "对" + p.wuxing + "是" + L.liuqinWhy(l.liuqin) + FW.comma + "为**" + l.liuqin + "**。")
        if let m = l.mark {
            out.append("**" + m + "**\u{FF1A}" + full(b) + "是" + p.name + p.generationName + FW.comma + "世在" + posName(p.shi) + "\u{FF1B}应与世隔两位\u{FF0C}在" + posName(p.ying) + FW.period)
        }
        if let s = l.shen { out.append("**六神**\u{FF1A}" + s + "——按日干照《六神章》的表自初爻往上排。") }
        if l.moving, let bn = l.bian, let blq = l.bianLiuqin {
            let y = l.yang ? "○ 老阳\u{FF0C}阳动变阴" : "ㄨ 老阴\u{FF0C}阴动变阳"
            var s = "**动变**\u{FF1A}" + y + FW.comma + "变出" + bn.zhi + bn.wuxing + "\u{FF08}六亲照本卦之宫\u{FF0C}为" + blq + "\u{FF09}"
            if let h = L.huitou(from: l.najia.wuxing, to: bn.wuxing) { s += FW.comma + "变爻对动爻是「" + h + "」" }
            out.append(s + FW.period)
        }
        if let m = month, let t = L.touch(l.najia.zhi, by: m) { out.append("**月建 " + m + "**\u{FF1A}" + touchLine(m, l.najia.zhi, t, isMonth: true)) }
        if let d = day, let dz = L.dayZhi(d), let t = L.touch(l.najia.zhi, by: dz) { out.append("**日辰 " + d + "**\u{FF1A}" + touchLine(dz, l.najia.zhi, t, isMonth: false)) }
        if let d = day, let k = L.xunKong(day: d), k.contains(l.najia.zhi) { out.append("**旬空**\u{FF1A}" + d + "日在" + (GanzhiRules.xun(d) ?? "") + "旬\u{FF0C}旬中无" + k.joined() + FW.comma + l.najia.zhi + "在空亡里。") }
        if let bk = book {
            let written = (bk.liuqin ?? "") + bk.zhi + bk.wuxing
            let eng = l.liuqin + l.najia.zhi + l.najia.wuxing
            if bk.liuqin == nil || written == eng { out.append("原文这一爻写作「" + written + (bk.moving ? (bk.yang ? "○" : "ㄨ") : (bk.yang ? "⚊" : "⚋")) + (bk.mark ?? "") + "」。") }
            else { out.append("原文这一爻写作「" + written + "」\u{FF0C}与这里排的「" + eng + "」不同。") }
            if let f = bk.fu { out.append("**伏神**\u{FF1A}原文在这一爻下注「伏" + f + "」——卦中不现的六亲\u{FF0C}取本宫首卦同位那一爻。") }
        }
        return KitDetailData(title: posName(l.pos) + " · " + l.liuqin + l.najia.zhi + l.najia.wuxing + (l.mark.map { " · " + $0 } ?? ""), lines: out)
    }

    /// 月 / 日对一爻:只说关系。
    static func touchLine(_ by: String, _ zhi: String, _ t: L.Touch, isMonth: Bool) -> String {
        let a = by + (GanzhiRules.zhiWuxing(by) ?? ""), b = zhi + (GanzhiRules.zhiWuxing(zhi) ?? "")
        var s: String
        if t.same { s = "与这一爻同是" + by }
        else {
            switch t.rel {
            case .同: s = a + "与" + b + "同五行"
            case .生: s = a + "生" + b
            case .克: s = a + "克" + b
            case .被生: s = b + "生" + a
            case .被克: s = b + "克" + a
            }
        }
        if t.chong { s += FW.comma + by + zhi + "相冲" + (isMonth ? "\u{FF08}月建冲爻\u{FF0C}即月破\u{FF09}" : "") }
        if t.he { s += FW.comma + by + zhi + "相合" }
        return s + FW.period
    }

    /// 月 / 日格里的一个字:生 克 扶(同五行)合 冲(月为「破」);爻生、爻克月日不标。
    static func mark(_ t: L.Touch?, isMonth: Bool) -> String? {
        guard let t else { return nil }
        if t.chong { return isMonth ? "破" : "冲" }
        if t.he { return "合" }
        if t.same { return "临" }
        switch t.rel {
        case .生: return "生"
        case .克: return "克"
        case .同: return "扶"
        default: return nil
        }
    }

    static let legend = "月 / 日两格：生、克 = 月建 / 日辰生、克这一爻；扶 = 同五行；临 = 同一支；合 = 六合；破 = 月建冲爻（月破）；冲 = 日辰冲爻。空 = 旬空。"

    /// 装卦分步各步的一句。
    static func step(_ s: ZhuangguaSteps.Step, board: L.Board, dayGan: String?) -> String {
        let b = board.ben, p = board.palace
        switch s {
        case .gong:
            let lo = L.lower(b) ?? "", up = L.upper(b) ?? ""
            return "先认卦：下卦" + lo + "、上卦" + up + "，是" + full(b) + "。再看它在八宫哪一宫：" + p.name + "八卦从本宫卦" + full(p.sequence[0]) + "起，一世至五世自初爻往上逐爻变，游魂退回四爻，归魂复下卦——" + full(b) + "是第 " + String(p.generation + 1) + " 卦「" + p.generationName + "」。宫属" + p.wuxing + "。"
        case .najia:
            let lo = L.lower(b) ?? "", up = L.upper(b) ?? ""
            return "纳甲（浑天甲子）：下卦" + lo + "在内，纳" + (L.najiaGan[lo]?.inner ?? "") + "，配" + (L.najiaZhi[lo]?.prefix(3).joined(separator: "、") ?? "") + "；上卦" + up + "在外，纳" + (L.najiaGan[up]?.outer ?? "") + "，配" + (L.najiaZhi[up]?.suffix(3).joined(separator: "、") ?? "") + "。自初爻往上，一爻一支。"
        case .shiying:
            return "安世应：" + p.generationName + "卦世在" + posName(p.shi) + "；应与世隔两位，在" + posName(p.ying) + "。"
        case .liuqin:
            return "装六亲：以宫五行" + p.wuxing + "为「我」——生我者父母，我生者子孙，我克者妻财，克我者官鬼，比和者兄弟。"
        case .liushen:
            return "起六神：" + (dayGan ?? "") + "日，照《六神章》的表，自初爻起" + (dayGan.flatMap { L.liushen(dayGan: $0)?.first } ?? "") + "，往上依次青龙、朱雀、勾陈、螣蛇、白虎、玄武轮转。"
        case .bian:
            let mv = board.lines.filter(\.moving).map { posName($0.pos) }.joined(separator: "、")
            return "动变：" + mv + "动，○ 阳变阴、ㄨ 阴变阳，成" + (board.bian.map(full) ?? "") + "。变出之爻照它自己的纳甲，六亲仍照本卦之宫装（《动变章》）。"
        }
    }

    /// 八宫盘点一卦。
    static func gong(_ b: String, count: Int) -> KitDetailData? {
        guard let p = L.palace(b), let nm = L.name(b) else { return nil }
        var lines = [palace(b) ?? ""]
        lines.append(count > 0 ? "书里以它为本卦的卦例 **\(count)** 张\u{FF08}下列\u{FF09}。" : "书里没有以它为本卦的卦例。")
        return KitDetailData(title: nm + " · " + p.name + p.generationName, lines: lines)
    }
}

// MARK: 一爻的画

/// 一爻:阳一横、阴断开;动爻另在右边画 ○(老阳)或 ×(老阴)。
struct YaoBar: View {
    let yang: Bool
    var moving = false
    var color: Color = Ink.text
    var mark: Color? = nil
    var width: CGFloat = 40
    /// 右边给动爻记号留的位(变卦那一栏不动,不留)。
    var markSlot = true
    var body: some View {
        HStack(spacing: markSlot ? 4 : 0) {
            Canvas { ctx, size in
                let h = size.height
                if yang { ctx.fill(Path(roundedRect: CGRect(x: 0, y: 0, width: size.width, height: h), cornerRadius: h * 0.3), with: .color(color)) }
                else {
                    let w = size.width * 0.42
                    ctx.fill(Path(roundedRect: CGRect(x: 0, y: 0, width: w, height: h), cornerRadius: h * 0.3), with: .color(color))
                    ctx.fill(Path(roundedRect: CGRect(x: size.width - w, y: 0, width: w, height: h), cornerRadius: h * 0.3), with: .color(color))
                }
            }
            .frame(width: width, height: max(5, width * 0.15))
            Group {
                if moving {
                    if yang { Circle().stroke(mark ?? color, lineWidth: 1.6) }
                    else { Image(systemName: "xmark").font(.system(size: 9, weight: .heavy)).foregroundStyle(mark ?? color) }
                } else { Color.clear }
            }
            .frame(width: markSlot ? 10 : 0, height: 10)
        }
        .accessibilityHidden(true)
    }
}

/// 卦画小图(六爻,自下而上)。没有动爻的画成模板图(紧凑,格子里用);有动爻的逐爻画,右边标 ○ ×。
struct YaoStack: View {
    let binary: String
    var color: Color = Ink.text
    var moving: Set<Int> = []
    var width: CGFloat = 30
    var body: some View {
        Group {
            if moving.isEmpty {
                Image(uiImage: Hexagram.image(binary: binary, size: CGSize(width: width, height: width * 1.05), color: .black).withRenderingMode(.alwaysTemplate))
                    .resizable().foregroundStyle(color).frame(width: width, height: width * 1.05)
            } else {
                VStack(spacing: width * 0.12) {
                    ForEach((0..<6).reversed(), id: \.self) { i in
                        let c = Array(binary)
                        YaoBar(yang: c.indices.contains(i) && c[i] == "1", moving: moving.contains(i + 1), color: color, width: width)
                    }
                }
            }
        }
        .accessibilityHidden(true)
    }
}

// MARK: 卦格(卦例盘与装卦分步共用)

/// 一张卦:自上爻至初爻六行,每行 六神 · 六亲 · 爻 · 支五行 · 世应 | 变出之爻 | 月 · 日。vis 控制哪几栏显出几爻(分步用)。
struct GuaGrid: View {
    let board: LiuyaoRules.Board
    var vis = Vis()
    var month: String? = nil
    var day: String? = nil
    var selected: Int? = nil
    var accent: Color
    var tap: ((Int) -> Void)? = nil
    /// iPad 上各栏放大些,不在宽表单里只占半边(表单里的尺寸类是紧凑,只能看设备)
    private var k: CGFloat { UIDevice.current.userInterfaceIdiom == .pad ? 1.3 : 1 }

    struct Vis: Equatable {
        var najia = 6, shiying = true, liuqin = 6, shen = 6, bian = 6
        var date = true
        var focus: String? = nil        // 分步时这一栏加重:najia / liuqin / shen / bian / shiying
        static let none = Vis(najia: 0, shiying: false, liuqin: 0, shen: 0, bian: 0, date: false)
    }

    private var kong: [String] { day.flatMap(LiuyaoRules.xunKong(day:)) ?? [] }
    private var hasShen: Bool { board.lines.contains { $0.shen != nil } }
    private var hasBian: Bool { board.bian != nil }
    private var hasDate: Bool { vis.date && (month != nil || day != nil) }

    var body: some View {
        VStack(spacing: 0) {
            header
            ForEach((0..<6).reversed(), id: \.self) { i in row(board.lines[i]) }
        }
    }

    private var header: some View {
        HStack(spacing: 0) {
            if hasShen { cellLabel("六神", w: 34 * k).opacity(vis.shen > 0 ? 1 : 0) }
            cellLabel("本卦 · " + (LiuyaoRules.name(board.ben) ?? ""), w: 146 * k, align: .leading)
            if hasBian { cellLabel("变卦 · " + (board.bian.flatMap(LiuyaoRules.name) ?? ""), w: 109 * k, align: .leading).opacity(vis.bian > 0 ? 1 : 0) }
            if month != nil && vis.date { cellLabel("月", w: 24 * k) }
            if day != nil && vis.date { cellLabel("日", w: 24 * k) }
        }
        .padding(.bottom, 4)
    }
    private func cellLabel(_ t: String, w: CGFloat, align: Alignment = .center) -> some View {
        Text(t).font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineLimit(1).minimumScaleFactor(0.7)
            .frame(width: w, alignment: align).accessibilityHidden(true)
    }

    private func revealed(_ n: Int, _ pos: Int) -> Bool { pos <= n }

    private func rowLabel(_ l: LiuyaoRules.Line) -> String {
        let bl = board.bianLines?[l.pos - 1]
        let parts: [String?] = [l.shen, l.liuqin, l.najia.zhi + l.najia.wuxing, l.yang ? "阳爻" : "阴爻", l.moving ? "动" : nil, l.mark]
        var s = GuaText.posName(l.pos) + FW.comma + parts.compactMap { $0 }.joined(separator: FW.comma)
        if l.moving, let bl { s += FW.comma + "变出" + bl.liuqin + bl.najia.zhi + bl.najia.wuxing }
        return s
    }

    private func shenCell(_ l: LiuyaoRules.Line) -> some View {
        Text(l.shen ?? "").font(Fonts.sys(12.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(vis.focus == "shen" ? accent : Ink.soft)
            .frame(width: 34 * k).opacity(revealed(vis.shen, l.pos) ? 1 : 0)
    }
    private func benCell(_ l: LiuyaoRules.Line) -> some View {
        let lqColor: Color = vis.focus == "liuqin" ? accent : Ink.text
        let barColor: Color = l.moving && vis.bian > 0 ? accent : Ink.text
        let kongHere: Bool = kong.contains(l.najia.zhi) && hasDate
        return HStack(spacing: 4) {
            Text(l.liuqin).font(Fonts.sys(13.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(lqColor)
                .frame(width: 32 * k, alignment: .leading).opacity(revealed(vis.liuqin, l.pos) ? 1 : 0)
            YaoBar(yang: l.yang, moving: l.moving && vis.bian > 0, color: barColor, mark: accent, width: 28 * k)
            zhiText(l.najia.zhi, l.najia.wuxing, kong: kongHere).frame(width: 44 * k, alignment: .leading).opacity(revealed(vis.najia, l.pos) ? 1 : 0)
            Text(vis.shiying ? (l.mark ?? "") : "").font(Fonts.song(15, bold: true, grow: Fonts.growGrid)).foregroundStyle(accent).frame(width: 16 * k)
        }
        .frame(width: 146 * k, alignment: .leading)
    }
    @ViewBuilder private func bianCell(_ l: LiuyaoRules.Line) -> some View {
        let showBn = revealed(vis.bian, l.pos)
        HStack(spacing: 4) {
            Image(systemName: "arrow.right").font(.system(size: 9, weight: .bold)).foregroundStyle(accent).opacity(l.moving && showBn ? 1 : 0)
            if let bl = board.bianLines?[l.pos - 1] {
                let c: Color = l.moving ? Ink.text : Ink.faint
                Text(bl.liuqin).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(c).frame(width: 28 * k, alignment: .leading)
                zhiText(bl.najia.zhi, bl.najia.wuxing, kong: false, faint: !l.moving).frame(width: 38 * k, alignment: .leading)
                YaoBar(yang: bl.yang, color: l.moving ? Ink.text : Ink.faint.opacity(0.6), width: 22 * k, markSlot: false)
            }
        }
        .frame(width: 109 * k, alignment: .leading)
        .opacity(showBn ? 1 : 0)
    }
    private func monthCell(_ l: LiuyaoRules.Line) -> some View {
        let mo: LiuyaoRules.Touch? = month.flatMap { LiuyaoRules.touch(l.najia.zhi, by: $0) }
        return dateMark(GuaText.mark(mo, isMonth: true)).frame(width: 24 * k)
    }
    private func dayCell(_ l: LiuyaoRules.Line) -> some View {
        let dz: String? = day.flatMap(LiuyaoRules.dayZhi)
        let da: LiuyaoRules.Touch? = dz.flatMap { LiuyaoRules.touch(l.najia.zhi, by: $0) }
        return dateMark(GuaText.mark(da, isMonth: false)).frame(width: 24 * k)
    }

    @ViewBuilder private func row(_ l: LiuyaoRules.Line) -> some View {
        let on = selected == l.pos
        let content = HStack(spacing: 0) {
            if hasShen { shenCell(l) }
            benCell(l)
            if hasBian { bianCell(l) }
            if month != nil && vis.date { monthCell(l) }
            if day != nil && vis.date { dayCell(l) }
        }
        .frame(minHeight: 40)
        .background(on ? accent.opacity(0.12) : .clear, in: RoundedRectangle(cornerRadius: 8))
        .contentShape(Rectangle())
        // 没有点按的(分步里)不用 Button:禁用的 Button 会整行变灰
        if let tap {
            Button { tap(l.pos) } label: { content }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(rowLabel(l))
                .accessibilityValue(on ? "已选" : "")
                .accessibilityAddTraits(.isButton)
        } else {
            content.accessibilityElement(children: .ignore).accessibilityLabel(rowLabel(l))
        }
    }

    private func zhiText(_ z: String, _ wx: String, kong: Bool, faint: Bool = false) -> some View {
        HStack(spacing: 1) {
            Text(z).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(faint ? Ink.faint : WuxingColor.of(wx))
            Text(wx).font(Fonts.song(13, grow: Fonts.growGrid)).foregroundStyle(faint ? Ink.faint : WuxingColor.of(wx).opacity(0.85))
            if kong {
                Text("空").font(Fonts.sys(9.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .padding(.horizontal, 2).overlay(RoundedRectangle(cornerRadius: 3).stroke(Ink.faint, lineWidth: 0.7))
            }
        }
    }
    private func dateMark(_ t: String?) -> some View {
        Text(t ?? "·").font(Fonts.sys(12, weight: t == nil ? .regular : .semibold, grow: Fonts.growGrid))
            .foregroundStyle(t == nil ? Ink.faint.opacity(0.5) : (t == "破" || t == "冲" || t == "克" ? Color(UIColor.inkWarn) : Ink.text))
    }
}

// MARK: 装卦分步

/// 怎么排出来的:八宫定宫 → 纳甲 → 世应 → 六亲 →(有日干)六神 →(有动爻)动变。一步一动:这一步的那一栏自初爻往上逐爻出现;
/// 减弱动态效果时整栏淡入,不逐爻数。
struct ZhuangguaSteps: View {
    enum Step: String, CaseIterable { case gong, najia, shiying, liuqin, liushen, bian
        var title: String { ["gong": "定宫", "najia": "纳甲", "shiying": "世应", "liuqin": "六亲", "liushen": "六神", "bian": "动变"][rawValue]! }
        var rule: LiuyaoRules.Rule { LiuyaoRules.Rule(rawValue: rawValue == "liushen" ? "liushen" : rawValue)! }
    }
    let board: LiuyaoRules.Board
    var dayGan: String? = nil
    let accent: Color
    var open: ((StudyPack.Loc) -> Void)? = nil
    @State private var step: Int
    @State private var reveal = 6
    @State private var token = 0
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    init(board: LiuyaoRules.Board, dayGan: String? = nil, start: String? = nil, accent: Color, open: ((StudyPack.Loc) -> Void)? = nil) {
        self.board = board; self.dayGan = dayGan; self.accent = accent; self.open = open
        let steps = Self.steps(board: board, dayGan: dayGan)
        _step = State(initialValue: start.flatMap { s in steps.firstIndex { $0.rawValue == s } } ?? 0)
    }
    static func steps(board: LiuyaoRules.Board, dayGan: String?) -> [Step] {
        Step.allCases.filter { ($0 != .liushen || dayGan != nil) && ($0 != .bian || board.bian != nil) }
    }
    private var steps: [Step] { Self.steps(board: board, dayGan: dayGan) }
    private var cur: Step { steps[min(step, steps.count - 1)] }

    private var vis: GuaGrid.Vis {
        let idx = { (s: Step) in steps.firstIndex(of: s) ?? 99 }
        func n(_ s: Step) -> Int { step > idx(s) ? 6 : (step == idx(s) ? reveal : 0) }
        var v = GuaGrid.Vis(najia: n(.najia), shiying: step >= idx(.shiying), liuqin: n(.liuqin), shen: n(.liushen), bian: n(.bian), date: false)
        v.focus = cur == .gong ? nil : cur.rawValue
        return v
    }

    private func go(_ to: Int) {
        guard steps.indices.contains(to) else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        if reduce { withAnimation(KitMotion.fade(0.3)) { step = to; reveal = 6 } }
        else { step = to; reveal = 0; token += 1 }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // 步条
            HStack(spacing: 4) {
                ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                    Button { go(i) } label: {
                        Text(s.title).font(Fonts.sys(13, weight: i == step ? .semibold : .regular, grow: Fonts.growGrid))
                            .foregroundStyle(i == step ? Color.white : (i < step ? Ink.text : Ink.soft))
                            .frame(maxWidth: .infinity, minHeight: 36)
                            .background(i == step ? accent : (i < step ? accent.opacity(0.14) : Ink.paper.opacity(0.7)), in: RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("第 \(i + 1) 步" + FW.comma + s.title)
                    .accessibilityValue(i == step ? "当前" : "")
                }
            }
            if cur == .gong { gongRow }
            FadeScroll { GuaGrid(board: board, vis: vis, accent: accent).padding(.vertical, 4) }
            Text(GuaText.step(cur, board: board, dayGan: dayGan)).font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text)
                .fixedSize(horizontal: false, vertical: true).id(cur)
                .transition(.opacity)
            HStack(spacing: 10) {
                if let a = LiuyaoRules.anchors[cur.rule], let open {
                    Button { open(StudyPack.Loc(ch: a.ch, seg: a.seg, k: a.k)) } label: {
                        HStack(spacing: 3) {
                            Text("原书这一条").font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid))
                            Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold))
                        }.foregroundStyle(accent).frame(minHeight: 44)
                    }.buttonStyle(.plain)
                }
                Spacer()
                Button { go(step - 1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }
                    .buttonStyle(.plain).foregroundStyle(step > 0 ? accent : Ink.faint).disabled(step == 0).accessibilityLabel("上一步")
                Button { go(step + 1) } label: {
                    Text(step + 1 < steps.count ? "下一步" : "排好了").font(Fonts.sys(14, weight: .semibold, grow: Fonts.growGrid))
                        .foregroundStyle(.white).padding(.horizontal, 16).frame(minHeight: 40)
                        .background(step + 1 < steps.count ? accent : Ink.faint, in: Capsule())
                }.buttonStyle(.plain).disabled(step + 1 >= steps.count)
            }
        }
        .task(id: token) {
            guard token > 0 else { return }
            for k in 1...6 {
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(k == 1 ? 0.15 : 0.12))
                if Task.isCancelled { return }
                withAnimation(KitMotion.spring(0.28)) { reveal = k }
            }
        }
        .kitDebugAuto { v in if let i = steps.firstIndex(where: { $0.rawValue == v }) { go(i) } }
    }

    /// 定宫这一步:这一宫八卦一排,当前这一卦描框。
    private var gongRow: some View {
        FadeScroll {
            HStack(spacing: 8) {
                ForEach(0..<board.palace.sequence.count, id: \.self) { i in gongCell(i) }
            }
            .padding(.vertical, 2)
        }
    }
    private func gongCell(_ i: Int) -> some View {
        let b = board.palace.sequence[i]
        let on = b == board.ben
        let nm: String = LiuyaoRules.name(b) ?? ""
        let gen: String = LiuyaoRules.generationNames[i]
        let fill: Color = on ? accent.opacity(0.12) : .clear
        let stroke: Color = on ? accent.opacity(0.6) : Ink.line
        return VStack(spacing: 4) {
            YaoStack(binary: b, color: on ? accent : Ink.soft, width: 22)
            Text(nm).font(Fonts.song(13, bold: on, grow: Fonts.growGrid)).foregroundStyle(on ? accent : Ink.text)
            Text(gen).font(Fonts.sys(9.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
        .padding(.horizontal, 6).padding(.vertical, 6)
        .background(fill, in: RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(stroke, lineWidth: on ? 1.2 : 0.5))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(gen + FW.comma + nm + (on ? FW.comma + "就是这一卦" : ""))
    }
}

// MARK: 卦例盘(表单一层)

/// 卦例盘:例句 + 月建日辰 + 盘(本 / 变两列,点一爻看详情)/ 怎么排出来的(分步)+ 书里的话(照录)。
struct GualiPage: View {
    let book: BookInfo
    let pack: BookPack
    let g: StudyPack.Guali
    let accent: Color
    @Binding var measured: CGFloat
    var jump: (StudyPack.Loc) -> Void
    @State private var mode: Int
    @State private var pick: Int?

    init(book: BookInfo, pack: BookPack, g: StudyPack.Guali, accent: Color, measured: Binding<CGFloat>, jump: @escaping (StudyPack.Loc) -> Void, steps: Bool = false) {
        self.book = book; self.pack = pack; self.g = g; self.accent = accent; _measured = measured; self.jump = jump
        _mode = State(initialValue: steps ? 1 : 0)
        _pick = State(initialValue: nil)
    }

    private var board: LiuyaoRules.Board? { LiuyaoRules.binary(g.ben).flatMap { LiuyaoRules.board($0, moving: g.moving, dayGan: g.dayGan) } }
    private func seg(_ s: Int) -> String? { pack.chapters.first { $0.no == g.ch }?.segs[safe: s]?.o }
    private var bookItems: [LiuyaoRules.Item?] { g.rows.map { LiuyaoRules.parseItem($0.l) } }

    /// 原文表与引擎排的不同之处(全书 439 张里只 3 张,见 LiuyaoRulesTests)。
    private var diffs: [String] {
        guard let b = board else { return [] }
        var out: [String] = []
        for (i, r) in g.rows.enumerated() {
            let l = b.lines[i]
            if let it = LiuyaoRules.parseItem(r.l) {
                if it.liuqin != nil, it.liuqin != l.liuqin || it.zhi != l.najia.zhi { out.append(GuaText.posName(l.pos) + "原文作「" + r.l + "」") }
                if it.liuqin != nil, it.mark != l.mark { out.append(GuaText.posName(l.pos) + "原文" + (it.mark.map { "标「" + $0 + "」" } ?? "未标世应")) }
            }
            if let s = r.s, let e = l.shen, (LiuyaoRules.shenVariant[s] ?? s) != e { out.append(GuaText.posName(l.pos) + "六神原文作「" + s + "」\u{FF0C}按《六神章》的表是" + e) }
        }
        if g.rows.allSatisfy({ LiuyaoRules.parseItem($0.l)?.liuqin == nil }) { out.append("原文这张表只写了各爻的支与五行\u{FF08}讲纳甲用\u{FF09}\u{FF0C}六亲、世应是这里补排的") }
        return out
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                headerView
                if let b = board {
                    dateChips
                    TwoWay(names: ["卦例盘", "怎么排出来的"], selected: mode, accent: accent, spokenPrefix: "看法") { i in
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        withAnimation(KitMotion.fade(0.2)) { mode = i; pick = nil }
                    }
                    VStack(alignment: .leading, spacing: 12) {
                        if mode == 0 {
                            FadeScroll {
                                GuaGrid(board: b, month: g.date?.month, day: g.date?.day, selected: pick, accent: accent) { p in
                                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                                    withAnimation(KitMotion.fade(0.2)) { pick = pick == p ? nil : p }
                                }
                            }
                            if g.date != nil { Text(GuaText.legend).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true) }
                            KitDetail(data: pick.map { p in GuaText.line(b.lines[p - 1], board: b, month: g.date?.month, day: g.date?.day, book: bookItems[safe: p - 1] ?? nil) },
                                      hint: "点一爻\u{FF0C}看这一支从哪来、六亲怎么定、动了变出什么。", accent: accent)
                            if !diffs.isEmpty {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text("原文表与排法不同之处").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                                    ForEach(diffs, id: \.self) { Text("· " + $0).font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                                }
                            }
                        } else {
                            ZhuangguaSteps(board: b, dayGan: g.dayGan, accent: accent, open: jump)
                        }
                        KitFoot(extra: GuaText.foot)
                    }
                    .padding(.horizontal, 14).padding(.vertical, 12)
                    .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
                }
                saySection
            }
            .frame(maxWidth: 680, alignment: .leading)
            .padding(22)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        #if DEBUG
        .task {
            // 调试:DESK_GUA_LINE=<爻位> 一打开选中那一爻;DESK_GUA_MODE=1 开在分步
            let env = ProcessInfo.processInfo.environment
            if let p = env["DESK_GUA_LINE"].flatMap(Int.init), (1...6).contains(p) { pick = p }
            if env["DESK_GUA_MODE"] == "1" { mode = 1 }
            if let v = env["DESK_KIT_AUTO"] {
                try? await Task.sleep(nanoseconds: 1_500_000_000)
                NotificationCenter.default.post(name: KitDebug.auto, object: v)
            }
        }
        #endif
    }

    private var headerView: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Image(systemName: "square.stack.3d.up").font(Fonts.sys(13, weight: .semibold))
                Text("卦例盘").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5)
            }.foregroundStyle(accent).accessibilityHidden(true)
            HStack(alignment: .center, spacing: 12) {
                if let bb = LiuyaoRules.binary(g.ben) { YaoStack(binary: bb, color: accent, moving: Set(g.moving), width: 26) }
                VStack(alignment: .leading, spacing: 3) {
                    Text(g.ben + (g.bian.map { "之" + $0 } ?? "")).font(Fonts.song(24, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    if let bb = LiuyaoRules.binary(g.ben) {
                        Text(GuaText.full(bb) + (g.bian.flatMap(LiuyaoRules.binary).map { " → " + GuaText.full($0) } ?? "") + (LiuyaoRules.palace(bb).map { " · " + $0.name + $0.generationName } ?? ""))
                            .font(Fonts.sys(13.5)).foregroundStyle(Ink.soft)
                    }
                }
            }
            if let h = g.head {
                Button { jump(StudyPack.Loc(ch: g.ch, seg: h.seg, k: h.k ?? h.q)) } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text("\u{300C}" + h.q + (h.k != nil && h.q.hasSuffix(h.k!) ? "\u{201D}" : "") + "\u{300D}").font(Fonts.song(15)).foregroundStyle(Ink.soft).lineLimit(3).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(accent)
                    }
                    .padding(.horizontal, 12).padding(.vertical, 10)
                    .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("例句" + FW.colon + h.q).accessibilityHint("回到书里这一例")
            }
        }
    }

    @ViewBuilder private var dateChips: some View {
        if let d = g.date {
            ChipFlow(spacing: 8) {
                if let y = d.year { chip("年", y) }
                if let m = d.month { chip("月建", m); if let p = LiuyaoRules.yuePo(month: m) { chip("月破", p) } }
                if let day = d.day { chip("日辰", day); if let k = LiuyaoRules.xunKong(day: day) { chip("旬空", k.joined()) } }
                if d.from == "again" { Text("例句说「再占」\u{FF0C}日子取上一例").font(Fonts.sys(11.5)).foregroundStyle(Ink.faint).frame(minHeight: 30) }
            }
        }
    }
    private func chip(_ label: String, _ v: String) -> some View {
        HStack(spacing: 4) {
            Text(label).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            HStack(spacing: 0) { ForEach(Array(v.map(String.init).enumerated()), id: \.offset) { _, c in Text(c).foregroundStyle(gColor(c)) } }
                .font(Fonts.song(16, bold: true, grow: Fonts.growGrid))
        }
        .padding(.horizontal, 10).frame(minHeight: 30)
        .background(Ink.paper.opacity(0.7), in: Capsule())
        .overlay(Capsule().stroke(Ink.line, lineWidth: 0.5))
        .accessibilityElement(children: .ignore).accessibilityLabel(label + FW.comma + v)
    }

    @ViewBuilder private var saySection: some View {
        let says = g.say.compactMap { s in seg(s).map { (s, $0) } }
        if !says.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text("书里的话").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                ForEach(says, id: \.0) { s, o in
                    Button { jump(StudyPack.Loc(ch: g.ch, seg: s, k: nil)) } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text(o).font(Fonts.song(15.5)).foregroundStyle(Ink.text).lineSpacing(5).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold)).foregroundStyle(accent)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 10)
                        .background(Ink.card, in: RoundedRectangle(cornerRadius: 10))
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Ink.line, lineWidth: 0.5))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint("回到书里这一段")
                }
                Text("照录原文\u{FF0C}不加按断。").font(Fonts.sys(11.5)).foregroundStyle(Ink.faint)
            }
        }
    }
}

// MARK: 书首页的形:八宫六十四卦盘

/// 八宫各八卦(列 = 宫,行 = 本宫…归魂);格里卦画 + 卦名 + 书里以它为本卦的卦例张数。点一卦:宫、世应、这一卦的装卦,与书里的卦例(去原文)。
struct GuaGongBoard: View {
    let guali: [StudyPack.Guali]
    let pack: BookPack
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    @State private var pick: String?

    init(guali: [StudyPack.Guali], pack: BookPack, accent: Color, open: @escaping (StudyPack.Loc) -> Void) {
        self.guali = guali; self.pack = pack; self.accent = accent; self.open = open
        _pick = State(initialValue: formDebugPick.flatMap(LiuyaoRules.binary))
    }

    private var counts: [String: Int] {
        var m: [String: Int] = [:]
        for g in guali { if let b = LiuyaoRules.binary(g.ben) { m[b, default: 0] += 1 } }
        return m
    }

    var body: some View {
        let cs = counts
        VStack(alignment: .leading, spacing: 12) {
            FadeScroll {
                Grid(horizontalSpacing: 4, verticalSpacing: 4) {
                    GridRow {
                        Text("").frame(width: 30)
                        ForEach(LiuyaoRules.palaceOrder, id: \.self) { t in
                            Text(t + "宫").font(Fonts.song(13, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(LiuyaoRules.trigramWuxing[t] ?? ""))
                                .frame(width: 40)
                        }
                    }
                    ForEach(0..<8, id: \.self) { gen in
                        GridRow {
                            Text(LiuyaoRules.generationNames[gen]).font(Fonts.sys(10, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).frame(width: 30)
                            ForEach(LiuyaoRules.palaceOrder, id: \.self) { t in cell(LiuyaoRules.sequence(of: t)[gen], count: cs) }
                        }
                    }
                }
                .padding(.vertical, 2)
            }
            if let p = pick {
                let list = guali.enumerated().filter { LiuyaoRules.binary($0.element.ben) == p }
                VStack(alignment: .leading, spacing: 10) {
                    KitDetail(data: GuaText.gong(p, count: list.count), hint: "", accent: accent)
                    if let b = LiuyaoRules.board(p) { FadeScroll { GuaGrid(board: b, accent: accent) } }
                    ForEach(list.prefix(12), id: \.offset) { _, g in exampleRow(g) }
                    if list.count > 12 { Text("另 \(list.count - 12) 张\u{FF0C}在书里点卦签看。").font(Fonts.sys(12)).foregroundStyle(Ink.faint) }
                }
            } else {
                Text("点一卦\u{FF0C}看它在哪一宫、世应在哪、六爻怎么装\u{FF1B}格里的数是书里以它为本卦的卦例张数。").font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private func cell(_ b: String, count cs: [String: Int]) -> some View {
        let on = pick == b
        let n = cs[b] ?? 0
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { pick = on ? nil : b }
        } label: {
            VStack(spacing: 2) {
                YaoStack(binary: b, color: on ? accent : Ink.soft, width: 16)
                Text(LiuyaoRules.name(b) ?? "").font(Fonts.song(12, bold: on, grow: Fonts.growGrid)).foregroundStyle(on ? accent : Ink.text).lineLimit(1).minimumScaleFactor(0.6)
                Text(n > 0 ? "\(n)" : " ").font(Fonts.num(9.5, grow: Fonts.growGrid)).foregroundStyle(n > 0 ? accent : Ink.faint)
            }
            .frame(width: 40, height: 64)
            .background(on ? accent.opacity(0.14) : (n > 0 ? accent.opacity(0.04) : .clear), in: RoundedRectangle(cornerRadius: 7))
            .overlay(RoundedRectangle(cornerRadius: 7).stroke(on ? accent.opacity(0.6) : Ink.line, lineWidth: on ? 1.2 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel((LiuyaoRules.name(b) ?? "") + FW.comma + (LiuyaoRules.palace(b).map { $0.name + $0.generationName } ?? "") + (n > 0 ? FW.comma + "卦例 \(n) 张" : ""))
        .accessibilityValue(on ? "已选" : "")
        .accessibilityAddTraits(.isButton)
    }

    private func exampleRow(_ g: StudyPack.Guali) -> some View {
        let title = pack.chapters.first { $0.no == g.ch }?.title ?? ""
        return Button { open(StudyPack.Loc(ch: g.ch, seg: g.head?.seg ?? g.seg, k: g.head?.k)) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(g.ben + (g.bian.map { "之" + $0 } ?? "")).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.text)
                    Text("《" + title + "》" + (g.head.map { "\u{3000}" + $0.q } ?? "")).font(Fonts.sys(12.5)).foregroundStyle(Ink.soft).lineLimit(2)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold)).foregroundStyle(accent)
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .background(Ink.paper.opacity(0.7), in: RoundedRectangle(cornerRadius: 10))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("去书里这一例")
    }
}
