import SwiftUI

// 组包的机算小表(规格 docs/desk-reading-spec.md §6.7、§6.8;数据见 Model/BaseTable.swift):
// · 表页 BaseTablePage:几块的换块签、凡例一句、常驻的一行(中医「⚠ 非医疗建议」、内丹「不演工法」)、行多时的筛选框、
//   行名一栏钉在左边、表身横滑(同书首页结构图的 matrix)。点行名:有概念卡的开卡,没有的去这一行本身那一处;
//   点一格:只一处的直接去,几处的进下一层「各处」。
// · 各处 BaseTableCellPage:按书分组、按书里的次序,一处一行(章题 + 条目小注 + 原文一行、命中的字加重),点了去那里。
// 我方的字只有题、凡例与「几处」;讲解一律在概念卡里。

enum BaseTableText {
    static let kicker = "表"
    static let places = "各处"
    static func capped(_ n: Int, _ shown: Int) -> String { "共 \(n) 处\u{FF0C}这里列前 \(shown) 处" }
    static let fromCard = "名字是单字\u{FF0C}不按字面查\u{FF0C}这里只列卡上引到的几处"
    static let filter = "按名字筛"
}

/// 常驻的一行(表的 warn):⚠ 开头的照中医方名那一行的样子,别的同样子不带图标。
struct BaseTableWarn: View {
    let text: String
    var body: some View {
        Text(text).font(Fonts.sys(13, weight: .medium, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.soft)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 12).padding(.vertical, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Ink.line, lineWidth: 1))
            .accessibilityLabel(text.hasPrefix("\u{26A0}") ? "注意，" + text.dropFirst().trimmingCharacters(in: .whitespaces) : text)
    }
}

// MARK: 表页

struct BaseTablePage: View {
    let base: BasePack
    let key: String
    let accent: Color
    var openConcept: (String) -> Void
    var openCell: (Int, String, String) -> Void
    var jump: (StudyPack.Loc) -> Void
    @State private var part: Int
    @State private var query: String

    init(base: BasePack, key: String, part: Int = 0, query: String? = nil, accent: Color,
         openConcept: @escaping (String) -> Void, openCell: @escaping (Int, String, String) -> Void, jump: @escaping (StudyPack.Loc) -> Void) {
        self.base = base; self.key = key; self.accent = accent; self.openConcept = openConcept; self.openCell = openCell; self.jump = jump
        _part = State(initialValue: part)
        #if DEBUG
        _query = State(initialValue: query ?? ProcessInfo.processInfo.environment["DESK_TABLE_Q"] ?? "")     // 调试:DESK_TABLE_Q=字 打开就筛好
        #else
        _query = State(initialValue: query ?? "")
        #endif
    }

    /// 行多过这么多出筛选框。
    static let filterFrom = 24

    var body: some View {
        if let t = base.table(key), let p = t.parts[safe: part] ?? t.parts.first {
            let q = query.trimmingCharacters(in: .whitespaces)
            let rows = q.isEmpty ? p.rows : p.rows.filter { $0.title.contains(q) || ($0.sub ?? "").contains(q) }
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(BaseTableText.kicker).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1.5).foregroundStyle(accent)
                        Text(t.title).font(Fonts.song(28, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                        if let n = t.note { Text(n).font(Fonts.sys(14, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                    }
                    if let w = t.warn { BaseTableWarn(text: w) }
                    if t.parts.count > 1 { partPicker(t) }
                    if let n = p.note {
                        Text(n).font(Fonts.sys(13, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
                    }
                    if p.rows.count > Self.filterFrom { searchField }
                    if rows.isEmpty {
                        Text("没有找到「\(q)」").font(Fonts.sys(15, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).frame(maxWidth: .infinity).padding(.vertical, 40)
                    } else {
                        BaseTableGrid(part: p, rows: rows, accent: accent, base: base,
                                      tapRow: { r in
                                          if let c = r.concept, base.concepts[c] != nil { openConcept(c) } else if let at = r.at { jump(at) }
                                      },
                                      tapCell: { r, c, cell in
                                          if cell.items.count == 1, Self.isLocal(cell.items[0].at) { jump(cell.items[0].at) } else { openCell(part, r.key, c.key) }
                                      })
                    }
                }
                .frame(maxWidth: 760, alignment: .leading)
                .padding(.horizontal, 20).padding(.top, 20).padding(.bottom, 32)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.immediately)
            #if DEBUG
            // 调试:DESK_TABLE_CELL=<行名>|<列键> 打开就进那一格的各处
            .task {
                guard let v = ProcessInfo.processInfo.environment["DESK_TABLE_CELL"], let bar = v.firstIndex(of: "|"),
                      let r = p.rows.first(where: { $0.title == String(v[..<bar]) }) else { return }
                try? await Task.sleep(nanoseconds: 600_000_000)
                openCell(part, r.key, String(v[v.index(after: bar)...]))
            }
            #endif
        }
    }

    @MainActor static func isLocal(_ l: StudyPack.Loc) -> Bool { l.book.map(CrossBook.isLocal) ?? true }

    private func partPicker(_ t: BaseTable) -> some View {
        HStack(spacing: 8) {
            ForEach(Array(t.parts.enumerated()), id: \.offset) { i, p in
                Button { withAnimation(.easeOut(duration: 0.15)) { part = i; query = "" } } label: {
                    Text(p.title).font(Fonts.sys(14.5, weight: .semibold, grow: Fonts.growGrid))
                        .foregroundStyle(i == part ? Color.white : accent)
                        .padding(.horizontal, 14).padding(.vertical, 7)
                        .background(i == part ? accent : accent.opacity(0.1), in: Capsule())
                        .frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(p.title + "\u{FF0C}\(p.rows.count) 行")
                .accessibilityAddTraits(i == part ? [.isButton, .isSelected] : .isButton)
            }
            Spacer(minLength: 0)
        }
    }

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").font(Fonts.sys(14, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            TextField(BaseTableText.filter, text: $query).font(Fonts.sys(16, grow: Fonts.growGrid)).submitLabel(.search).autocorrectionDisabled()
            if !query.isEmpty {
                Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.faint).frame(width: 30, height: 30) }
                    .accessibilityLabel("清除")
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 7)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 1))
    }
}

/// 表身:行名一栏钉在左边,列名一行与格子一起横滑。格宽按这一列最长的字定(数目列窄、引句列宽),行高按全块最长的定。
struct BaseTableGrid: View {
    let part: BaseTable.Part
    let rows: [BaseTable.Row]
    let accent: Color
    let base: BasePack
    var tapRow: (BaseTable.Row) -> Void
    var tapCell: (BaseTable.Row, BaseTable.Axis, BaseTable.Cell) -> Void

    private static let gap: CGFloat = 4
    private var hasSub: Bool { rows.contains { $0.sub != nil } }
    /// 这一块表身可用的宽(量出来的;没量到之前是 0,照窄屏排)。
    @State private var avail: CGFloat = 0
    /// 行名一栏的宽:三个字以内排一行,再长的折成两行(有小字的行只排一行),手机上五列的表(五行藏象)也放得下。
    /// 宽屏(iPad)上行名一栏排成一行也放得下整张表时就排一行,不把「利有攸往」「桂枝去芍药加附子汤」折成两截。
    private var headW: CGFloat {
        let narrow = part.rows.map { r -> CGFloat in
            let n = r.title.count
            return CGFloat(n <= 3 || r.sub != nil ? n : (n + 1) / 2) * 15 + 16
        }.max() ?? 56
        let w = min(max(narrow, 56), 132)
        let one = min(max((part.rows.map { CGFloat($0.title.count) }.max() ?? 2) * 16 + 18, 56), 240)
        let body = part.cols.reduce(CGFloat(0)) { $0 + colW($1) + Self.gap }
        return one > w && avail > 0 && one + Self.gap + body <= avail ? one : w
    }
    /// 一列的宽:列名与格里写的字取长者;只写处数的列窄。
    private func colW(_ c: BaseTable.Axis) -> CGFloat {
        let texts = part.rows.compactMap { part.cell($0.key, c.key)?.t }
        let n = max(texts.map(\.count).max() ?? 0, c.title.count)
        // 长句(六经受病之次那一句)折成两三行,格子不至于一格占满一屏
        return n > 12 ? min(CGFloat((n + 1) / 2) * 14 + 18, 160) : min(max(CGFloat(n) * 14 + 14, 56), 160)
    }
    /// 表身排完还空着的宽(iPad 大档上三四列的表只占表单左半):平摊给各列,整张表撑满宽度;放不下(要横滑)时为 0。
    private var stretch: CGFloat {
        guard avail > 0, !part.cols.isEmpty else { return 0 }
        let body = part.cols.reduce(CGFloat(0)) { $0 + colW($1) + Self.gap }
        let free = avail - headW - Self.gap - body
        return free > 1 ? floor((free - 1) / CGFloat(part.cols.count)) : 0
    }
    /// 一列实际排的宽(本宽 + 平摊的空余)。
    private func fitW(_ c: BaseTable.Axis) -> CGFloat { colW(c) + stretch }
    /// 行高:格里有长句(会折行)的高些,有小字的行名也高些。
    private var rowH: CGFloat {
        let long = part.cols.contains { c in part.rows.contains { (part.cell($0.key, c.key)?.t?.count ?? 0) > 12 } }
        return long ? 62 : hasSub ? 52 : 44
    }

    var body: some View {
        let g = Self.gap
        HStack(alignment: .top, spacing: g) {
            VStack(alignment: .leading, spacing: g) {
                Text(part.corner ?? "").font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                    .frame(width: headW, height: 30, alignment: .leading)
                    .accessibilityHidden(true)
                ForEach(rows) { r in rowHead(r) }
            }
            ScrollView(.horizontal) {
                VStack(alignment: .leading, spacing: g) {
                    HStack(spacing: g) {
                        ForEach(part.cols, id: \.key) { c in
                            Text(c.title).font(Fonts.sys(12.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                                .lineLimit(1).minimumScaleFactor(0.7)
                                .frame(width: fitW(c), height: 30)
                                .background(accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                                .accessibilityAddTraits(.isHeader)
                        }
                    }
                    ForEach(rows) { r in
                        HStack(spacing: g) { ForEach(part.cols, id: \.key) { c in cellView(r, c) } }
                    }
                }
            }
            .scrollIndicators(.visible)
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { avail = $0 }
    }

    @ViewBuilder private func rowHead(_ r: BaseTable.Row) -> some View {
        let card = r.concept.flatMap { base.concepts[$0] } != nil
        let tappable = card || r.at != nil
        let label = VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 3) {
                Text(r.title).font(Fonts.song(15.5, bold: true, grow: Fonts.growGrid)).foregroundStyle(card ? accent : Ink.text)
                    .lineLimit(r.sub == nil ? 2 : 1).minimumScaleFactor(0.7).fixedSize(horizontal: false, vertical: true)
                    .layoutPriority(1)
                if tappable { Image(systemName: card ? "chevron.right" : "arrow.right").font(Fonts.sys(8.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint) }
            }
            if let s = r.sub { Text(s).font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineLimit(1) }
        }
        .frame(width: headW, height: rowH, alignment: .leading)
        .contentShape(Rectangle())
        if tappable {
            Button { tapRow(r) } label: { label }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(r.title + (r.sub.map { "," + $0 } ?? ""))
                .accessibilityHint(card ? "看这张概念卡" : "去原文这一处")
                .accessibilityAddTraits(.isButton)
        } else {
            label.accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
        }
    }

    @ViewBuilder private func cellView(_ r: BaseTable.Row, _ c: BaseTable.Axis) -> some View {
        let w = fitW(c)
        if let cell = part.cell(r.key, c.key) {
            Button { tapCell(r, c, cell) } label: {
                Group {
                    if let t = cell.t {
                        Text(t).font(Fonts.song(t.count > 12 ? 14 : 15, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                            .lineLimit(t.count > 12 ? 3 : 2).minimumScaleFactor(0.8).multilineTextAlignment(.leading)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: t.count > 12 ? .topLeading : .center)
                    } else {
                        HStack(alignment: .firstTextBaseline, spacing: 2) {
                            Text("\(cell.n)").font(Fonts.num(15, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                            Text("处").font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                    }
                }
                .padding(.horizontal, 7).padding(.vertical, 5)
                .frame(width: w, height: rowH)
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 8))
                .overlay(RoundedRectangle(cornerRadius: 8).stroke(Ink.line, lineWidth: 0.5))
                .contentShape(RoundedRectangle(cornerRadius: 8))
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(r.title) · \(c.title):" + (cell.t ?? "") + (cell.t == nil || cell.n > 1 ? "\(cell.t == nil ? "" : ",")\(cell.n) 处" : ""))
            .accessibilityHint(cell.items.count == 1 ? "去原文这一处" : "列出各处")
            .accessibilityAddTraits(.isButton)
        } else {
            RoundedRectangle(cornerRadius: 8).stroke(Ink.line, style: StrokeStyle(lineWidth: 0.8, dash: [3, 3]))
                .frame(width: w, height: rowH)
                .overlay { Text("—").font(Fonts.sys(14, grow: Fonts.growGrid)).foregroundStyle(Ink.faint.opacity(0.7)) }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(r.title) · \(c.title)：无")
        }
    }
}

// MARK: 一格的各处

struct BaseTableCellPage: View {
    let book: BookInfo
    let pack: BookPack?
    let base: BasePack
    let key: String
    let part: Int
    let row: String
    let col: String
    let accent: Color
    var openConcept: (String) -> Void
    var jump: (StudyPack.Loc) -> Void
    private var library: Library { .shared }

    var body: some View {
        if let t = base.table(key), let p = t.parts[safe: part], let r = p.rows.first(where: { $0.key == row }),
           let c = p.cols.first(where: { $0.key == col }), let cell = p.cell(row, col) {
            let _ = library.downloading.count
            let groups = Self.grouped(cell.items)
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("\(t.title) · \(p.title)").font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1.5).foregroundStyle(accent)
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(r.title).font(Fonts.song(28, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                            Text(c.title).font(Fonts.song(18, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                        }
                        Text(cell.n > cell.items.count ? BaseTableText.capped(cell.n, cell.items.count) : "\(cell.n) 处")
                            .font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                        if r.fromCard { Text(BaseTableText.fromCard).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint) }
                    }
                    if let w = t.warn { BaseTableWarn(text: w) }
                    if let cid = r.concept, let cc = base.concepts[cid] {
                        Button { openConcept(cid) } label: {
                            HStack(spacing: 8) {
                                Text("概念").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1.5).foregroundStyle(accent)
                                Text("·").foregroundStyle(Ink.faint)
                                Text(cc.name).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                                Spacer(minLength: 0)
                                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent)
                            }
                            .padding(.horizontal, 14).padding(.vertical, 11).frame(minHeight: 44)
                            .background(accent.opacity(0.09), in: RoundedRectangle(cornerRadius: 12))
                            .contentShape(RoundedRectangle(cornerRadius: 12))
                        }
                        .buttonStyle(.plain)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("概念：" + cc.name)
                        .accessibilityHint("看这张卡")
                        .accessibilityAddTraits(.isButton)
                    }
                    VStack(alignment: .leading, spacing: 4) {
                        ForEach(groups, id: \.book) { g in
                            if groups.count > 1 || g.book != book.id { groupHead(g.book, count: g.items.count) }
                            VStack(spacing: 0) {
                                ForEach(Array(g.items.enumerated()), id: \.offset) { i, it in
                                    if i > 0 { Rectangle().fill(Ink.line).frame(height: 0.5).accessibilityHidden(true) }
                                    itemRow(it, owner: g.book)
                                }
                            }
                        }
                    }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 28)
                .frame(maxWidth: .infinity)      // 宽表单(iPad 大档)里居中,不贴左只占半边
            }
        }
    }

    /// 按书聚在一起(书的次序照第一次出现),书内照数据的次序(书的次序)。
    static func grouped(_ items: [BaseTable.Item]) -> [(book: String, items: [BaseTable.Item])] {
        var out: [(book: String, items: [BaseTable.Item])] = []
        for it in items {
            let b = it.at.book ?? ""
            if let i = out.firstIndex(where: { $0.book == b }) { out[i].items.append(it) } else { out.append((b, [it])) }
        }
        return out
    }

    private func groupHead(_ owner: String, count: Int) -> some View {
        let isOwn = owner == book.id
        let title = isOwn ? "《\(book.title)》" : CrossBook.bookTitle(owner)
        let local = isOwn || CrossBook.isLocal(owner)
        return HStack(spacing: 8) {
            Text(title).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent)
            Text("\(count) 处").font(Fonts.num(11.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            Rectangle().fill(Ink.line).frame(height: 0.5).accessibilityHidden(true)
            if !local, let b = CrossBook.info(owner) { AddBookButton(book: b, accent: accent, compact: true) }
        }
        .padding(.top, 10).padding(.bottom, 2)
        .accessibilityElement(children: local ? .ignore : .contain)
        .accessibilityLabel("\(title)，\(count) 处")
        .accessibilityAddTraits(.isHeader)
    }

    /// 一处:章题(+ 条目小注)、原文一两行(命中的字加重);只到章的写章题与小注。书不在本机的只写章号,点不了。
    @ViewBuilder private func itemRow(_ it: BaseTable.Item, owner: String) -> some View {
        let u = it.at
        let isOwn = owner == book.id
        let local = isOwn || CrossBook.isLocal(owner)
        let place: String = {
            if isOwn, let pack { return StudyPlace.name(book, pack, ch: u.ch) }
            if local, let p = CrossBook.place(u) { return p }
            return "第\(Numerals.chinese(u.ch))\(CrossBook.info(owner)?.unit ?? "章")"
        }()
        let text = local && u.seg != nil ? StudyPlace.text(isOwn ? pack : nil, isOwn ? u.local : u) : ""
        let note = it.note.flatMap { $0 == place ? nil : $0 }
        let content = VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(place).font(Fonts.sys(12.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1)
                if let note { Text(note).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent).lineLimit(1) }
                Spacer(minLength: 0)
                if local { Image(systemName: "arrow.right").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent.opacity(0.8)).accessibilityHidden(true) }
            }
            if !text.isEmpty {
                Text(StudyPlace.excerpt(text, k: u.k, accent: accent, size: 16, before: 10)).font(Fonts.song(16, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                    .lineLimit(2).truncationMode(.tail).fixedSize(horizontal: false, vertical: true)
            } else if let k = u.k, !k.isEmpty, !local {
                Text("「\(k)」").font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(accent)
            }
        }
        .padding(.vertical, 9)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .contentShape(Rectangle())
        let spoken = [place, note, text.isEmpty ? u.k.map { "「\($0)」" } : String(text.prefix(40))].compactMap { $0 }.joined(separator: ",")
        if local {
            Button { jump(u) } label: { content }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(spoken)
                .accessibilityHint(isOwn ? "跳到这一处" : "去那本书的这一处")
                .accessibilityAddTraits(.isButton)
        } else {
            content.accessibilityElement(children: .ignore).accessibilityLabel(spoken)
        }
    }
}

// MARK: 入口

/// 书首页「底座」里的一行、概念卡里「在表里」的一行:图标 + 题 + 小字 + ›。
struct BaseTableLink: View {
    let title: String
    let sub: String
    let accent: Color
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Image(systemName: "tablecells").font(Fonts.sys(14, grow: Fonts.growGrid)).foregroundStyle(accent).frame(width: 22)
                Text(title).font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                Text(sub).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineLimit(1)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            .padding(.horizontal, 12).padding(.vertical, 10)
            .frame(minHeight: 44)
            .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 10))
            .contentShape(RoundedRectangle(cornerRadius: 10))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(title),\(sub)")
        .accessibilityAddTraits(.isButton)
    }
}
