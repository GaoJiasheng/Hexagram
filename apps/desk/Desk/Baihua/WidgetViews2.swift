import SwiftUI
import UIKit

// 白话交互件(续):起柱演示、节气时间表、可点矩阵、取格流程。外框与共用件见 WidgetViews.swift。

// MARK: 起柱演示(qizhu)

struct QizhuBoard: View {
    let accent: Color
    @State private var hour: Bool
    @State private var gan: String
    @State private var pick: Int?

    /// 口诀取《三命通会·论遁月时》原文(站内 QizhuDemo 同)。
    static let wuhu = ["甲己之年丙作首", "乙庚之岁戊为头", "丙辛之岁寻庚上", "丁壬壬位顺行流", "更有戊癸何处起\u{FF0C}甲寅之上好追求"]
    static let wushu = ["甲己还加甲", "乙庚丙作初", "丙辛从戊起", "丁壬庚子居", "戊癸何方发\u{FF0C}壬子是直途"]
    static let monthNames = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"]
    static let hourRange = ["23–1", "1–3", "3–5", "5–7", "7–9", "9–11", "11–13", "13–15", "15–17", "17–19", "19–21", "21–23"]

    init(w: BHWidget, accent: Color) {
        self.accent = accent
        _hour = State(initialValue: w.str("which") == "hour")
        _gan = State(initialValue: w.str("gan").flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲")
        _pick = State(initialValue: BHWidgetDebug.demo ? 0 : nil)
    }

    private var order: [String] { hour ? GanzhiRules.zhi : MingliTables.monthOrder }
    private func label(_ i: Int) -> String { hour ? GanzhiRules.zhi[i] + "时 " + Self.hourRange[i] : Self.monthNames[i] }
    private func gz(_ i: Int) -> String {
        let z = order[i]
        let g = hour ? GanzhiRules.hourGan(dayGan: gan, hourZhi: z) : GanzhiRules.monthGan(yearGan: gan, monthZhi: z)
        return (g ?? "") + z
    }

    var body: some View {
        let verses = hour ? Self.wushu : Self.wuhu
        let heIdx = (GanzhiRules.ganIndex(gan) ?? 0) % 5
        VStack(alignment: .leading, spacing: 12) {
            TwoWay(names: ["年上起月 · 五虎遁", "日上起时 · 五鼠遁"], selected: hour ? 1 : 0, accent: accent, spokenPrefix: "起柱方式") { i in
                withAnimation(.easeOut(duration: 0.15)) { hour = i == 1; pick = nil }
            }
            rowLabel(hour ? "日干" : "年干")
            EvenRows {
                ForEach(GanzhiRules.gan, id: \.self) { g in
                    PickCell(text: g, color: gColor(g), selected: g == gan, accent: accent, spoken: (hour ? "日干" : "年干") + FW.comma + g) {
                        withAnimation(.easeOut(duration: 0.15)) { gan = g; pick = nil }
                    }
                }
            }
            EvenRows(spacing: 6, minItem: 74, minHeight: 56) {
                ForEach(0..<12, id: \.self) { i in cell(i) }
            }
            ResultLine(text: pick.map(explain) ?? "点一格\u{FF0C}看这个干支是怎么顺数出来的。", accent: accent)
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(verses.enumerated()), id: \.offset) { i, line in
                    Text(line).font(Fonts.song(15.5, bold: i == heIdx, grow: Fonts.growGrid)).foregroundStyle(i == heIdx ? accent : Ink.soft)
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .background(i == heIdx ? accent.opacity(0.08) : .clear, in: RoundedRectangle(cornerRadius: 6))
                        .accessibilityLabel(line + (i == heIdx ? FW.comma + "当前这一句" : ""))
                }
            }
            Text(BHAttr.text("人话\u{FF1A}起头的干定了\u{FF0C}后面只是顺着天干一格一格往下排\u{FF1B}**甲与己、乙与庚、丙与辛、丁与壬、戊与癸**——这五对「天干五合」起的是同一个头\u{FF0C}所以口诀只有五句\u{FF0C}不是十句。", accent: accent, boldColor: Ink.text))
                .font(Fonts.sys(13.5, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
    }

    private func cell(_ i: Int) -> some View {
        let on = pick == i
        let s = gz(i)
        let g = String(s.prefix(1)), z = String(s.suffix(1))
        return Button { withAnimation(.easeOut(duration: 0.15)) { pick = on ? nil : i } } label: {
            VStack(spacing: 1) {
                HStack(spacing: 0) {
                    Text(g).foregroundStyle(gColor(g))
                    Text(z).foregroundStyle(gColor(z))
                }
                .font(Fonts.song(19, bold: true, grow: Fonts.growGrid))
                Text(label(i)).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.7)
            }
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(on ? accent.opacity(0.16) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(on ? accent.opacity(0.6) : (i == 0 ? accent.opacity(0.4) : Ink.line), lineWidth: on ? 1.2 : (i == 0 ? 1 : 0.5)))
            .overlay(alignment: .topLeading) {
                if i == 0 { Text("起").font(Fonts.sys(9.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent).padding(4) }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label(i) + FW.comma + s + (i == 0 ? FW.comma + "口诀起头" : ""))
        .accessibilityValue(on ? "已选" : "")
        .accessibilityAddTraits(.isButton)
    }

    private func explain(_ i: Int) -> String {
        let s = gz(i)
        if i == 0 { return "口诀给的起头就是这一格\u{FF1A}" + s + "——后面十一格\u{FF0C}都从它顺着天干往下数。" }
        return "距起头已过 \(i) 位" + (hour ? "时" : "月") + FW.comma + "天干从起头顺数 \(i) 步 → " + s + "。"
    }
}

// MARK: 节气时间表(jieqi)

struct JieqiBoard: View {
    let accent: Color
    let year: Int
    let start: (y: String, m: String)
    let rows: [Row]
    @State private var pick: Int?

    struct Row: Equatable { let name: String; let kind: String; let at: String; let y: String; let m: String }

    init(w: BHWidget, accent: Color) {
        self.accent = accent
        year = Int(w.str("year") ?? "") ?? 0
        start = (w.p["start"]?["y"]?.string ?? "", w.p["start"]?["m"]?.string ?? "")
        rows = (w.p["rows"]?.array ?? []).compactMap { v in
            guard let n = v["name"]?.string, let k = v["kind"]?.string, let at = v["at"]?.string,
                  let y = v["y"]?.string, let m = v["m"]?.string else { return nil }
            return Row(name: n, kind: k, at: at, y: y, m: m)
        }
        _pick = State(initialValue: BHWidgetDebug.demo ? rows.firstIndex { $0.kind == "lichun" } : nil)
    }

    private func prev(_ i: Int) -> (y: String, m: String) { i == 0 ? start : (rows[i - 1].y, rows[i - 1].m) }

    var body: some View {
        if rows.isEmpty {
            Text("这一年的节气表没有带上。").font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        } else {
            VStack(alignment: .leading, spacing: 10) {
                Text(verbatim: String(year) + " 年元旦起\u{FF0C}到次年立春\u{FF1B}交节时刻按北京时间。")
                    .font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                VStack(spacing: 0) {
                    HStack(spacing: 6) {
                        head("时刻", w: nil); head("", w: 52); head("年柱", w: 44); head("月柱", w: 44)
                    }
                    .padding(.horizontal, 8).padding(.bottom, 4)
                    .accessibilityHidden(true)
                    ForEach(Array(rows.enumerated()), id: \.offset) { i, r in row(i, r) }
                }
                let d = detail
                WidgetDetail(head: d?.head, text: d?.body, hint: "点一行\u{FF0C}看这一刻年柱、月柱换没换。", accent: accent)
            }
        }
    }

    private func head(_ t: String, w: CGFloat?) -> some View {
        Text(t).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            .frame(maxWidth: w == nil ? .infinity : w, alignment: .leading)
            .frame(width: w)
    }

    private func row(_ i: Int, _ r: Row) -> some View {
        let p = prev(i)
        let yChanged = p.y != r.y, mChanged = p.m != r.m
        let on = pick == i
        let strong = r.kind == "lichun"
        let civil = r.kind == "yuandan" || r.kind == "chunjie"
        return Button { withAnimation(.easeOut(duration: 0.15)) { pick = on ? nil : i } } label: {
            HStack(spacing: 6) {
                Text(String(r.at.dropFirst(r.at.hasPrefix(String(year)) ? 5 : 0))).font(Fonts.num(13, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .lineLimit(1).minimumScaleFactor(0.7)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text(r.name).font(Fonts.song(15.5, bold: strong, grow: Fonts.growGrid)).foregroundStyle(strong ? accent : civil ? Ink.faint : Ink.text)
                    .frame(width: 52, alignment: .leading)
                pillar(r.y, changed: yChanged)
                pillar(r.m, changed: mChanged)
            }
            .padding(.horizontal, 8)
            .frame(minHeight: 44)
            .background(on ? accent.opacity(0.14) : (civil ? Ink.paper.opacity(0.5) : .clear), in: RoundedRectangle(cornerRadius: 8))
            .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken(i, r))
        .accessibilityValue(on ? "已选" : "")
        .accessibilityAddTraits(.isButton)
    }

    private func pillar(_ gz: String, changed: Bool) -> some View {
        let g = String(gz.prefix(1)), z = String(gz.suffix(1))
        return HStack(spacing: 0) {
            Text(g).foregroundStyle(gColor(g))
            Text(z).foregroundStyle(gColor(z))
        }
        .font(Fonts.song(15.5, bold: changed, grow: Fonts.growGrid))
        .frame(width: 44, height: 30)
        .background(changed ? accent.opacity(0.14) : .clear, in: RoundedRectangle(cornerRadius: 6))
    }

    private func spoken(_ i: Int, _ r: Row) -> String {
        let a: String = r.at + FW.comma + r.name
        return a + FW.comma + "此后年柱" + r.y + FW.comma + "月柱" + r.m
    }

    private var detail: (head: String, body: String)? {
        guard let i = pick, let r = rows[safe: i] else { return nil }
        let p = prev(i)
        let head: String = r.name + " · " + r.at
        switch r.kind {
        case "lichun":
            return (head, "立春交节\u{FF1A}年柱由" + p.y + "换为**" + r.y + "**\u{FF0C}月柱由" + p.m + "换为**" + r.m + "**——八字的年从这一刻换。")
        case "yuandan":
            return (head, "公历新年。年柱仍是" + r.y + FW.comma + "月柱仍是" + r.m + "——八字的年不从元旦换。")
        case "chunjie":
            return (head, "农历正月初一。年柱" + r.y + "、月柱" + r.m + "都不动——八字的年、月都不从春节换。")
        default:
            return (head, r.name + "交节\u{FF1A}月柱由" + p.m + "换为**" + r.m + "**" + FW.semi + "年柱" + r.y + "不动。月只在「节」交的那一刻换\u{FF0C}跟农历初一无关。")
        }
    }
}

// MARK: 可点矩阵(matrix)

struct MatrixBoard: View {
    let accent: Color
    let rows: [String]
    let cols: [String]
    let cells: [String: Cell]
    let rowLabel: String?
    let colLabel: String?
    let colorGan: Bool
    @State private var pick: String?

    struct Cell: Equatable {
        let text: String
        var sub: String?, note: String?, quote: String?, caveat: String?, see: String?, seeNo: Int?
        var explains: Bool { note != nil || quote != nil }
    }

    init(w: BHWidget, accent: Color) {
        self.accent = accent
        rows = w.strs("rows")
        cols = w.strs("cols")
        var cs: [String: Cell] = [:]
        if case .object(let o)? = w.p["cells"] {
            for (k, v) in o {
                guard let t = v["text"]?.string else { continue }
                let s: (String) -> String? = { v[$0]?.string.flatMap { $0.isEmpty ? nil : $0 } }
                cs[k] = Cell(text: t, sub: s("sub"), note: s("note"), quote: s("quote"), caveat: s("caveat"), see: s("see"), seeNo: s("seeNo").flatMap(Int.init))
            }
        }
        cells = cs
        rowLabel = w.str("rowLabel")
        colLabel = w.str("colLabel")
        colorGan = w.p["colorGan"]?.bool ?? false
        var first: String? = nil
        if BHWidgetDebug.demo { outer: for r in w.strs("rows") { for c in w.strs("cols") where cs[r + "|" + c]?.explains == true { first = r + "|" + c; break outer } } }
        _pick = State(initialValue: first)
    }

    private static let gap: CGFloat = 4
    private func key(_ r: String, _ c: String) -> String { r + "|" + c }
    /// 系统字号放大时每字宽、行高跟着放(默认档为 1)
    private var k: CGFloat { Fonts.gridFactor() }
    private var headW: CGFloat {
        let n = rows.map(\.count).max() ?? 2
        return min(max(CGFloat(n <= 4 ? n : (n + 1) / 2) * 15 * k + 14, 40), 120 * k)
    }
    /// 一列的宽:列名与格里写的字取长者(长句折行)。
    private func colW(_ c: String) -> CGFloat {
        let n = max(rows.compactMap { cells[key($0, c)].map { max($0.text.count, ($0.sub?.count ?? 0) * 3 / 4) } }.max() ?? 0, c.count)
        return n > 9 ? min(CGFloat((n + 1) / 2) * 14 * k + 20, 170 * k) : min(max(CGFloat(n) * 14 * k + 20, 58), 170 * k)
    }
    /// 行高:这一行里最长的格折几行。
    private func rowH(_ r: String) -> CGFloat {
        var lines = 1, sub = false
        for c in cols {
            guard let x = cells[key(r, c)] else { continue }
            let per = max(Int((colW(c) - 14) / (14 * k)), 1)
            lines = max(lines, min((x.text.count + per - 1) / per, 4))
            if x.sub != nil { sub = true }
        }
        return max(44, CGFloat(lines) * 19 * k + (sub ? 16 * k : 0) + 14)
    }

    var body: some View {
        let g = Self.gap
        VStack(alignment: .leading, spacing: 10) {
            if rowLabel != nil || colLabel != nil {
                HStack(spacing: 14) {
                    if let r = rowLabel { Text("↓ " + r) }
                    if let c = colLabel { Text("→ " + c) }
                }
                .font(Fonts.sys(12, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            }
            HStack(alignment: .top, spacing: g) {
                VStack(alignment: .leading, spacing: g) {
                    Color.clear.frame(width: headW, height: 32 * k)
                    ForEach(rows, id: \.self) { r in
                        Text(r).font(Fonts.song(15, bold: true, grow: Fonts.growGrid)).foregroundStyle(GanzhiRules.isGan(r) ? gColor(r) : Ink.text)
                            .lineLimit(2).minimumScaleFactor(0.7).multilineTextAlignment(.leading)
                            .frame(width: headW, height: rowH(r), alignment: .leading)
                            .accessibilityAddTraits(.isHeader)
                    }
                }
                ScrollView(.horizontal) {
                    VStack(alignment: .leading, spacing: g) {
                        HStack(spacing: g) {
                            ForEach(cols, id: \.self) { c in
                                Text(c).font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                                    .lineLimit(2).minimumScaleFactor(0.7).multilineTextAlignment(.center)
                                    .frame(width: colW(c), height: 32 * k)
                                    .background(accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                                    .accessibilityAddTraits(.isHeader)
                            }
                        }
                        ForEach(rows, id: \.self) { r in
                            HStack(spacing: g) { ForEach(cols, id: \.self) { c in cellView(r, c) } }
                        }
                    }
                }
                .scrollIndicators(.visible)
            }
            if cells.values.contains(where: \.explains) {
                detailView
            }
        }
    }

    /// 格里的字:colorGan 时天干按五行着色。
    private func cellText(_ t: String) -> AttributedString {
        var out = AttributedString()
        for ch in t {
            var a = AttributedString(String(ch))
            if colorGan, GanzhiRules.isGan(String(ch)) { a.foregroundColor = gColor(String(ch)); a.font = Fonts.song(15, bold: true, grow: Fonts.growGrid) }
            out += a
        }
        return out
    }

    @ViewBuilder private func cellView(_ r: String, _ c: String) -> some View {
        let k = key(r, c)
        let w = colW(c), h = rowH(r)
        if let x = cells[k] {
            let on = pick == k
            let content = VStack(alignment: .leading, spacing: 2) {
                Text(cellText(x.text)).font(Fonts.song(14.5, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                    .lineLimit(4).minimumScaleFactor(0.8).multilineTextAlignment(.leading)
                if let s = x.sub { Text(s).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(2).minimumScaleFactor(0.8) }
            }
            .padding(.horizontal, 7).padding(.vertical, 5)
            .frame(width: w, height: h, alignment: .leading)
            .background(on ? accent.opacity(0.16) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(on ? accent.opacity(0.6) : Ink.line, lineWidth: on ? 1.2 : 0.5))
            .overlay(alignment: .topTrailing) {
                if x.caveat != nil { Circle().fill(accent.opacity(0.7)).frame(width: 5, height: 5).padding(5).accessibilityHidden(true) }
            }
            let spoken: String = r + " · " + c + FW.colon + x.text + (x.sub.map { FW.comma + $0 } ?? "")
            if x.explains {
                Button { withAnimation(.easeOut(duration: 0.15)) { pick = on ? nil : k } } label: { content.contentShape(Rectangle()) }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(spoken + (x.caveat != nil ? FW.comma + "原书此处有出入" : ""))
                    .accessibilityValue(on ? "已选" : "")
                    .accessibilityHint("看这一格的原文与说明")
                    .accessibilityAddTraits(.isButton)
            } else {
                content.accessibilityElement(children: .ignore).accessibilityLabel(spoken)
            }
        } else {
            RoundedRectangle(cornerRadius: 8).stroke(Ink.line, style: StrokeStyle(lineWidth: 0.8, dash: [3, 3]))
                .frame(width: w, height: h)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(r + " · " + c + FW.colon + "无")
        }
    }

    @ViewBuilder private var detailView: some View {
        if let k = pick, let x = cells[k] {
            let parts = k.split(separator: "|").map(String.init)
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text((parts.first ?? "") + " × " + (parts.last ?? "")).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent)
                    if let s = x.sub { Text(s).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft) }
                }
                if let q = x.quote {
                    HStack(alignment: .top, spacing: 10) {
                        RoundedRectangle(cornerRadius: 1.5).fill(accent.opacity(0.7)).frame(width: 3)
                        Text(q).font(Fonts.song(16, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                    }
                    .fixedSize(horizontal: false, vertical: true)
                }
                if let n = x.note {
                    Text(BHAttr.text(n, accent: accent, boldColor: Ink.text)).font(Fonts.sys(15, grow: Fonts.growGrid)).lineSpacing(5).foregroundStyle(Ink.text)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let c = x.caveat {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("原书此处有出入").font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                        Text(c).font(Fonts.sys(13.5, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                    }
                }
                if let s = Self.seeLine(x) {
                    BHOriginLine(text: s, ch: x.seeNo, accent: accent)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
            .accessibilityElement(children: .combine)
            .onAppear { announce(x) }
            .onChange(of: k) { _, _ in announce(x) }
        } else {
            Text("点有内容的格\u{FF0C}看具体解释。").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
    }

    /// 「原文见本书第三十六章《论印绶》」(格里原有站内链接的)。
    static func seeLine(_ x: Cell) -> String? {
        guard let s = x.see else { return nil }
        let no: String = x.seeNo.map { (n: Int) -> String in "第" + Numerals.chinese(n) + "章" } ?? ""
        return "原文见本书" + no + "《" + s + "》"
    }

    private func announce(_ x: Cell) {
        guard UIAccessibility.isVoiceOverRunning else { return }
        let parts: [String] = [x.quote, x.note.map(BHText.plain)].compactMap { $0 }
        UIAccessibility.post(notification: .announcement, argument: parts.joined(separator: FW.semi))
    }
}

// MARK: 取格流程(geju)

struct GejuBoard: View {
    let accent: Color
    @State private var day: String
    @State private var month: String
    @State private var tou: [String]

    init(w: BHWidget, accent: Color) {
        self.accent = accent
        let d = w.str("dayGan").flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲"
        let m = w.str("monthZhi").flatMap { GanzhiRules.isZhi($0) ? $0 : nil } ?? "辰"
        _day = State(initialValue: d)
        _month = State(initialValue: m)
        _tou = State(initialValue: w.strs("tou").filter { (GanzhiRules.cangGan(m) ?? []).contains($0) })
    }

    var body: some View {
        if let r = MingliGeju.determine(dayGan: day, monthZhi: month, tou: tou) {
            VStack(alignment: .leading, spacing: 14) {
                step("一", "日主是谁", aside: nil) {
                    EvenRows {
                        ForEach(GanzhiRules.gan, id: \.self) { g in
                            PickCell(text: g, color: gColor(g), selected: g == day, accent: accent, spoken: "日主" + FW.comma + g) {
                                withAnimation(.easeOut(duration: 0.15)) { day = g; tou = [] }
                            }
                        }
                    }
                }
                step("二", "生在哪个月", aside: "月支就是「月令」") {
                    EvenRows(minItem: 50) {
                        ForEach(MingliTables.monthOrder, id: \.self) { z in
                            PickCell(text: z, sub: MingliTables.monthName(z), color: gColor(z), selected: z == month, accent: accent,
                                     spoken: "月令" + FW.comma + z + FW.comma + (MingliTables.monthName(z) ?? ""), size: 19) {
                                withAnimation(.easeOut(duration: 0.15)) { month = z; tou = [] }
                            }
                        }
                    }
                }
                step("三", month + "里藏着谁", aside: "点一下 = 它透到了年、月、时干上") {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) { ForEach(r.cang, id: \.gan) { c in cangButton(c, isMain: c == r.main) } }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text(BHAttr.text(reasonLine(r), accent: accent, boldColor: Ink.text)).font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                result(r)
                if !r.notes.isEmpty { notes(r) }
            }
        }
    }

    private func step<C: View>(_ no: String, _ title: String, aside: String?, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(no).font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                    .frame(width: 22, height: 22).background(accent, in: Circle())
                Text(title).font(Fonts.sys(14.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                if let aside { Text(aside).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineLimit(2) }
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            content()
        }
    }

    private func cangButton(_ c: MingliGeju.Cang, isMain: Bool) -> some View {
        Button {
            withAnimation(.easeOut(duration: 0.15)) { if tou.contains(c.gan) { tou.removeAll { $0 == c.gan } } else { tou.append(c.gan) } }
        } label: {
            VStack(spacing: 2) {
                Text(c.role).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                Text(c.gan).font(Fonts.song(22, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(c.gan))
                Text(c.shishen).font(Fonts.sys(12, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                Text(c.tou ? "已透" : "未透").font(Fonts.sys(10.5, weight: c.tou ? .bold : .regular, grow: Fonts.growGrid)).foregroundStyle(c.tou ? accent : Ink.faint)
            }
            .frame(maxWidth: 160, minHeight: 88)      // 宽屏上只一个藏干(子午卯酉)时不铺满整行
            .background(c.tou ? accent.opacity(0.14) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(isMain ? accent.opacity(0.7) : Ink.line, lineWidth: isMain ? 1.5 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(c.role + c.gan + FW.comma + c.shishen + (isMain ? FW.comma + "作主" : ""))
        .accessibilityValue(c.tou ? "已透" : "未透")
        .accessibilityHint("点一下切换透与不透")
        .accessibilityAddTraits(.isButton)
    }

    private func reasonLine(_ r: MingliGeju.Result) -> String {
        var s: String = MingliGeju.reasonText(r.reason) + FW.colon + "**" + r.main.gan + "**" + FW.comma + "对日主" + r.dayGan + "是**" + r.main.shishen + "**。"
        if r.kind == .yangren {
            s += "而" + r.monthZhi + "正是" + r.dayGan + "的「禄前一位」——阳干到了这个位置\u{FF0C}原书不叫劫、叫**刃**。"
        }
        return s
    }

    /// 取格流程讲的是《子平真诠》的格局(MingliGeju 的章号是这本书的)。
    static let book = "zhenquan"

    private func chapterTitle(_ ch: Int) -> String {
        let t = CrossBook.pack(Self.book)?.chapter(ch)?.title
        return "第" + Numerals.chinese(ch) + "章" + (t.map { "《" + $0 + "》" } ?? "")
    }

    private func result(_ r: MingliGeju.Result) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("四").font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                    .frame(width: 22, height: 22).background(accent, in: Circle())
                Text("所以这一格叫").font(Fonts.sys(14.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(r.ge.name).font(Fonts.song(24, bold: true, grow: Fonts.growGrid)).foregroundStyle(accent)
                Text(r.ge.use + "用").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .padding(.horizontal, 8).padding(.vertical, 2)
                    .overlay(Capsule().stroke(Ink.line, lineWidth: 1))
            }
            .accessibilityElement(children: .combine)
            if !r.jian.isEmpty {
                Text("兼" + FW.colon + r.jian.map { $0.gan + "\u{FF08}" + $0.shishen + "\u{FF09}" }.joined(separator: FW.dun))
                    .font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            }
            if let q = MingliGeju.shunNiQuote[r.ge.name] {
                VStack(alignment: .leading, spacing: 4) {
                    Text(q).font(Fonts.song(16, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                    Text("《论用神》· 原书语\u{FF0C}照录").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                }
                .padding(.leading, 10)
                .overlay(alignment: .leading) { RoundedRectangle(cornerRadius: 1.5).fill(accent.opacity(0.6)).frame(width: 3) }
                .accessibilityElement(children: .combine)
            }
            BHOriginLine(text: "讲这一格的是本书" + chapterTitle(r.ge.ch), book: Self.book, ch: r.ge.ch, accent: accent)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
        .onChange(of: r.ge.name) { _, n in UIAccessibility.post(notification: .announcement, argument: "格名" + FW.colon + n) }
    }

    private func notes(_ r: MingliGeju.Result) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(r.notes, id: \.self) { k in
                if let n = MingliGeju.notes[k] {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(FW.zh(n.say)).font(Fonts.sys(14, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                        Text("「" + n.quote + "」" + chapterTitle(n.ch)).font(Fonts.song(13.5, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.soft)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.leading, 10)
                    .overlay(alignment: .leading) { Rectangle().fill(Ink.line).frame(width: 2) }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}
