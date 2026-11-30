import SwiftUI

// 出典层(规格 docs/desk-reading-spec.md §6.4b `allusions`、§6.7):典故卡、这本书用到的典故(可筛的列表)、书首页那一行。
// 照概念层的路子:都是 StudyBrowser 表单栈里的一层(详注 → 典故卡 → 去那里 / 别的用处),左上「‹」退回来。
// 正文上不加任何记号——典故只从详注顶上那一条「典故 · 某某 ›」进,或从书首页「典故 ›」进。

enum AllusionText {
    static let kicker = "典故"
    static let source = "原话"
    static let story = "说的是"
    static let uses = "用到它的地方"
    static let retold = "出处不在书桌里\u{FF0C}这里是转述。"
    static let offsite = "这个典故的出处不在书桌里。"
    static let here = "这里"
    static let notLocal = "这本书还不在书桌上\u{FF0C}添上就能看到原文。"
}

// MARK: 典故卡

/// 一张典故卡:顶上「典故」、名字、「出自《庄子 · 盗跖》」;出处在书桌里的给「原话」(那一段两三行、k 加重、去那里),
/// 不在书桌里的给「说的是」(转述,卡底一行小字),两样都没有的只一行小字;下面「用到它的地方」按书分组、按章段排,当前这一处标「这里」。
struct AllusionCardPage: View {
    let book: BookInfo
    let pack: BookPack?
    let base: BasePack
    let id: String
    /// 从哪一处注点进来的(带 book);书首页进来的 nil。
    let here: StudyPack.Loc?
    let accent: Color
    @Binding var measured: CGFloat
    var jump: (StudyPack.Loc) -> Void
    @State private var expanded = false
    /// 「用到它的地方」超过这么多处先收起。
    static let fold = 12
    private var library: Library { .shared }

    var body: some View {
        if let a = base.allusions[id] {
            // 读 library.downloading:「添到书桌」下完时这张卡换成有原文的样子
            let _ = library.downloading.count
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(AllusionText.kicker).font(.system(size: 13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                        Text(a.name).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                        if let f = a.fromLine { Text(f).font(Fonts.song(16)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                        if a.at == nil && a.story.isEmpty {
                            Text(AllusionText.offsite).font(.system(size: 13.5)).foregroundStyle(Ink.faint).padding(.top, 2)
                        }
                    }
                    if let at = a.at {
                        section(AllusionText.source) { sourceBox(Self.keyed(at.normalized(book.id), name: a.name, pack: pack)) }
                    }
                    if !a.story.isEmpty {
                        section(AllusionText.story) {
                            ForEach(Array(a.story.enumerated()), id: \.offset) { _, p in
                                Text(p).font(.system(size: 16)).lineSpacing(7).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                    usesSection(a)
                    if a.at == nil && !a.story.isEmpty {
                        Text(AllusionText.retold).font(.system(size: 12.5)).foregroundStyle(Ink.faint)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.top, 6)
                            .overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5).offset(y: -6).accessibilityHidden(true) }
                    }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, 22).padding(.bottom, 24)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    /// 出处落点没写 k(数据里有十来条)时:那一段原文里有典故名字的,拿名字当 k 加重、摘句从它前面起。
    @MainActor static func keyed(_ at: StudyPack.Loc, name: String, pack: BookPack?) -> StudyPack.Loc {
        guard (at.k ?? "").isEmpty, name.count >= 2, StudyPlace.text(pack, at).contains(name) else { return at }
        var l = at
        l.k = name
        return l
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            ConceptHead(text: title, accent: accent)
            c()
        }
    }

    /// 出处那一段:书在本机给原文与「去那里」(LocExcerpt);不在本机只写书名与一句,给「添到书桌」。
    @ViewBuilder private func sourceBox(_ at: StudyPack.Loc) -> some View {
        if !at.isForeign(to: book.id) || CrossBook.isLocal(at.book ?? "") {
            LocExcerpt(book: book, pack: pack, loc: at, accent: accent, go: jump)
        } else {
            VStack(alignment: .leading, spacing: 8) {
                Text(CrossBook.line(at)).font(.system(size: 12, weight: .medium)).foregroundStyle(Ink.soft).lineLimit(1)
                if let k = at.k, !k.isEmpty {
                    Text("「\(k)」").font(Fonts.song(17)).lineSpacing(5).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                }
                Text(AllusionText.notLocal).font(.system(size: 13.5)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                if let id = at.book, let b = CrossBook.info(id) { AddBookButton(book: b, accent: accent) }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
        }
    }

    // MARK: 用到它的地方

    @ViewBuilder private func usesSection(_ a: BasePack.Allusion) -> some View {
        let groups = base.allusionUses(id, current: book.id)
        let flat = groups.flatMap { g in g.uses.map { (g.book, $0) } }
        if !flat.isEmpty {
            // 收起时:前 fold 处,另加「这里」那一处(它若排在后面)
            let hereAt = flat.firstIndex { BasePack.isHere($0.1, here) }
            let keep: Set<Int> = expanded || flat.count <= Self.fold ? Set(flat.indices) : Set(0..<Self.fold).union(hereAt.map { [$0] } ?? [])
            section(AllusionText.uses + " · \(flat.count) 处") {
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(groups, id: \.book) { g in
                        let start = flat.firstIndex { $0.0 == g.book } ?? 0
                        let rows = g.uses.enumerated().filter { keep.contains(start + $0.offset) }
                        if !rows.isEmpty {
                            groupHead(g.book, count: g.uses.count)
                            VStack(spacing: 0) {
                                ForEach(rows, id: \.offset) { r in
                                    if r.offset != rows.first?.offset { Rectangle().fill(Ink.line).frame(height: 0.5).accessibilityHidden(true) }
                                    useRow(r.element, owner: g.book, isHere: hereAt == start + r.offset)
                                }
                            }
                        }
                    }
                    if keep.count < flat.count {
                        Button { withAnimation(.easeOut(duration: 0.2)) { expanded = true } } label: {
                            Text("还有 \(flat.count - keep.count) 处").font(.system(size: 14, weight: .semibold)).foregroundStyle(accent)
                                .padding(.horizontal, 14).frame(minHeight: 44)
                                .overlay(Capsule().stroke(accent.opacity(0.35), lineWidth: 1).padding(.vertical, 5))
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .padding(.top, 6)
                        .accessibilityLabel("还有 \(flat.count - keep.count) 处\u{FF0C}展开")
                    }
                }
            }
        }
    }

    /// 一组的头:书名、这本书里几处;书不在本机的给「添到书桌」。
    private func groupHead(_ owner: String, count: Int) -> some View {
        let isOwn = owner == book.id
        let title = isOwn ? "《\(book.title)》" : CrossBook.bookTitle(owner)
        let local = isOwn || CrossBook.isLocal(owner)
        return HStack(spacing: 8) {
            Text(title).font(.system(size: 12.5, weight: .semibold)).kerning(1).foregroundStyle(accent)
            Text("\(count) 处").font(Fonts.num(11.5, weight: .medium)).foregroundStyle(Ink.faint)
            Rectangle().fill(Ink.line).frame(height: 0.5).accessibilityHidden(true)
            if !local, let b = CrossBook.info(owner) { AddBookButton(book: b, accent: accent, compact: true) }
        }
        .padding(.top, 10).padding(.bottom, 2)
        .accessibilityElement(children: local ? .ignore : .contain)
        .accessibilityLabel("\(title),\(count) 处")
        .accessibilityAddTraits(.isHeader)
    }

    /// 一处:章题 +(这里)+ 那一处的 k 与上下文一行。本书的直接跳,别的书走跨书;书不在本机的只写章号与 k,点不了。
    @ViewBuilder private func useRow(_ u: StudyPack.Loc, owner: String, isHere: Bool) -> some View {
        let isOwn = owner == book.id
        let local = isOwn || CrossBook.isLocal(owner)
        let place: String = {
            if isOwn, let pack { return StudyPlace.name(book, pack, ch: u.ch) }
            if local, let p = CrossBook.place(u) { return p }
            return "第\(Numerals.chinese(u.ch))\(CrossBook.info(owner)?.unit ?? "章")"
        }()
        let text = local ? StudyPlace.text(isOwn ? pack : nil, isOwn ? u.local : u) : ""
        let line: AttributedString = {
            if !text.isEmpty { return StudyPlace.excerpt(text, k: u.k, accent: accent, size: 16, before: 10) }
            var a = AttributedString("「" + (u.k ?? "") + "」")
            a.font = Fonts.song(16, bold: true); a.foregroundColor = accent
            return a
        }()
        let content = VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(place).font(.system(size: 12.5, weight: .medium)).foregroundStyle(Ink.soft).lineLimit(1)
                if isHere {
                    Text(AllusionText.here).font(.system(size: 11, weight: .semibold)).foregroundStyle(.white)
                        .padding(.horizontal, 6).padding(.vertical, 1.5)
                        .background(accent, in: Capsule())
                }
                Spacer(minLength: 0)
                if local && !isHere {
                    Image(systemName: "arrow.right").font(.system(size: 11, weight: .bold)).foregroundStyle(accent.opacity(0.8)).accessibilityHidden(true)
                }
            }
            Text(line).font(Fonts.song(16)).foregroundStyle(Ink.text).lineLimit(1).truncationMode(.tail)
        }
        .padding(.vertical, 9)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .contentShape(Rectangle())
        let spoken = [place, isHere ? AllusionText.here : nil, (u.k ?? "").isEmpty ? nil : "「\(u.k!)」", text.isEmpty ? nil : String(text.prefix(40))]
            .compactMap { $0 }.joined(separator: ",")
        if local && !isHere {
            Button { jump(isOwn ? u.local : u) } label: { content }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(spoken)
                .accessibilityHint(isOwn ? "跳到这一处" : "去那本书的这一处")
                .accessibilityAddTraits(.isButton)
        } else {
            content
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(spoken)
        }
    }
}

// MARK: 添到书桌

/// 「添到书桌」:走书桌现成的加书(Library.add:下内容包、放上书桌、顺带拉白话与读法包),同互指预览条上那一颗。
struct AddBookButton: View {
    let book: BookInfo
    let accent: Color
    /// 小一号(「用到它的地方」组头上)。
    var compact = false
    private var library: Library { .shared }
    var body: some View {
        let busy = library.downloading.contains(book.id)
        let failed = library.failed.contains(book.id)
        Button { Task { await library.add(book) } } label: {
            HStack(spacing: 5) {
                if busy { ProgressView().controlSize(.small).tint(.white) } else { Image(systemName: "plus").font(.system(size: compact ? 10.5 : 12, weight: .bold)) }
                Text(busy ? "正在添" : failed ? "没下下来 · 重试" : "添到书桌").font(.system(size: compact ? 12.5 : 14, weight: .semibold))
            }
            .foregroundStyle(.white)
            .padding(.horizontal, compact ? 10 : 14).padding(.vertical, compact ? 5 : 8)
            .background(accent, in: Capsule())
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(busy)
        .accessibilityLabel(busy ? "正在添《\(book.title)》" : failed ? "《\(book.title)》没下下来,重试" : "把《\(book.title)》添到书桌")
    }
}

// MARK: 这本书用到的典故

/// 这本书用到的典故:顶上筛选框(按名字与出处筛)与排法(按出处 · 按篇章);默认按出处的书分节(论语、诗经、史记……,
/// 只一条的出处收进「其他各书」),节内按名字;每行名字 + 出处 + 这本书里用了几处,点了出典故卡。
struct AllusionListPage: View {
    let book: BookInfo
    let pack: BookPack?
    let base: BasePack
    let accent: Color
    var open: (String) -> Void
    #if DEBUG
    // 调试:DESK_ALLUSION_Q=字 打开就筛好;DESK_ALLUSION_SORT=chapter 打开就按篇章排
    @State private var query = ProcessInfo.processInfo.environment["DESK_ALLUSION_Q"] ?? ""
    @State private var sort: BasePack.AllusionSort = ProcessInfo.processInfo.environment["DESK_ALLUSION_SORT"] == "chapter" ? .chapter : .source
    #else
    @State private var query = ""
    @State private var sort: BasePack.AllusionSort = .source
    #endif

    var body: some View {
        let counts = base.allusionCounts(in: book.id)
        let q = query.trimmingCharacters(in: .whitespaces)
        let sections = base.allusionSections(book: book.id, query: q, sort: sort) { ch in
            pack.map { StudyPlace.name(book, $0, ch: ch) } ?? "第\(Numerals.chinese(ch))\(book.unit)"
        }
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: [.sectionHeaders]) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("典故 · \(counts.count) 条").font(.system(size: 13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                    Text("这本书用到的典故").font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    searchField
                    sortPicker
                }
                .padding(.bottom, 8)
                ForEach(sections, id: \.title) { sec in
                    Section {
                        ForEach(sec.ids, id: \.self) { id in
                            row(id, count: counts[id] ?? 0)
                            Rectangle().fill(Ink.line).frame(height: 0.5).accessibilityHidden(true)
                        }
                    } header: {
                        HStack(alignment: .firstTextBaseline) {
                            Text(sec.title).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text).lineLimit(1)
                            Spacer()
                            Text("\(sec.ids.count)").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint)
                        }
                        .padding(.top, 16).padding(.bottom, 6)
                        .background(Ink.paper)
                        .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("\(sec.title),\(sec.ids.count) 条")
                        .accessibilityAddTraits(.isHeader)
                    }
                }
                if sections.isEmpty {
                    Text(q.isEmpty ? "这本书还没有收典故" : "没有找到「\(q)」").font(.system(size: 15)).foregroundStyle(Ink.soft)
                        .frame(maxWidth: .infinity).padding(.vertical, 40)
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 32)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.immediately)
    }

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").font(.system(size: 14, weight: .medium)).foregroundStyle(Ink.faint).accessibilityHidden(true)
            TextField("按名字或出处筛", text: $query).font(.system(size: 16)).submitLabel(.search).autocorrectionDisabled()
            if !query.isEmpty {
                Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.faint).frame(width: 44, height: 44) }
                    .accessibilityLabel("清除")
            }
        }
        .padding(.horizontal, 12)
        .frame(minHeight: 44)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 1))
    }

    private var sortPicker: some View {
        HStack(spacing: 8) {
            ForEach(BasePack.AllusionSort.allCases, id: \.self) { s in
                let on = sort == s
                Button { withAnimation(.easeOut(duration: 0.15)) { sort = s } } label: {
                    Text(s.rawValue).font(.system(size: 13.5, weight: on ? .semibold : .regular))
                        .foregroundStyle(on ? .white : Ink.text)
                        .padding(.horizontal, 14).padding(.vertical, 6)
                        .background(on ? AnyShapeStyle(accent) : AnyShapeStyle(Ink.card), in: Capsule())
                        .overlay(Capsule().stroke(on ? .clear : Ink.line, lineWidth: 1))
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }

    private func row(_ id: String, count: Int) -> some View {
        let a = base.allusions[id]
        return Button { open(id) } label: {
            HStack(alignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(a?.name ?? id).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text).multilineTextAlignment(.leading)
                    if let f = a?.from, !f.isEmpty { Text(f).font(.system(size: 12.5)).foregroundStyle(Ink.soft).lineLimit(1) }
                }
                Spacer(minLength: 4)
                Text("\(count) 处").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint)
                Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.vertical, 11)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel((a?.name ?? id) + ((a?.from).flatMap { $0.isEmpty ? nil : "\u{FF0C}出自" + $0 } ?? "") + "\u{FF0C}这本书里 \(count) 处")
        .accessibilityHint("看这个典故")
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 书首页「典故 ›」

/// 有组包、组包里有典故用到这本书、组包没有概念卡的书:书首页「底座」那一块的位置只出这一行。
/// (有概念卡的组,这一行排进「底座」块里,见 BaseShelfSection 的 allusionCount。)
struct AllusionShelfRow: View {
    let count: Int
    let accent: Color
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: "text.quote").font(.system(size: 16, weight: .medium)).foregroundStyle(accent).frame(width: 22)
                VStack(alignment: .leading, spacing: 3) {
                    Text("典故").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                    Text("这本书用到的 \(count) 个典故\u{FF0C}出处与别处的用法").font(.system(size: 12.5)).foregroundStyle(Ink.soft)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 12, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
            .contentShape(RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("典故,这本书用到 \(count) 个")
        .accessibilityAddTraits(.isButton)
        .accessibilityIdentifier("典故")
    }
}
