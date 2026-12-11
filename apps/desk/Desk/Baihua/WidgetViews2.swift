import SwiftUI
import UIKit

// 白话交互件(续):可点矩阵、取格流程。外框与共用件见 WidgetViews.swift;起柱演示、节气年轮改用底座件库 MingliKit。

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

/// 白话里的取格流程:与《子平真诠》书首页的「取格四步」、概念卡「格局」是同一个视图(GejuSteps,观数第 4 批 §1 第 5 条),
/// 这里只把白话数据里的初值(dayGan / monthZhi / tou)交给它;「去原文」走白话的 bhOpenOriginal。
struct GejuBoard: View {
    let accent: Color
    let day: String
    let month: String
    let tou: [String]
    @Environment(\.bhOpenOriginal) private var openOriginal

    init(w: BHWidget, accent: Color) {
        self.accent = accent
        day = w.str("dayGan").flatMap { GanzhiRules.isGan($0) ? $0 : nil } ?? "甲"
        let m = w.str("monthZhi").flatMap { GanzhiRules.isZhi($0) ? $0 : nil } ?? "辰"
        month = m
        tou = w.strs("tou").filter { (GanzhiRules.cangGan(m) ?? []).contains($0) }
    }

    /// 取格流程讲的是《子平真诠》的格局(MingliGeju 的章号是这本书的)。
    static let book = GejuSteps.book

    var body: some View {
        GejuSteps(day: day, month: month, tou: tou, accent: accent, here: nil,
                  open: openOriginal.map { o in { loc in o(loc.book ?? Self.book, loc.ch) } })
    }
}
