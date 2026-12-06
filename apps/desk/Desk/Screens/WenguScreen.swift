import SwiftUI

// 「温故」:札记(全部划线与批注)+ 温习(间隔复习)。规格 docs/desk-notes-review-design.md。
// 入口:书桌首页「温故」卡、首页顶栏温故钮、深链 guanxiangdesk://wengu[/review]。

enum WenguFace: String, CaseIterable, Identifiable {
    case notes, review
    var id: String { rawValue }
    var title: String { self == .notes ? "札记" : "温习" }
}

/// 深链与首页之间的传话:onOpenURL 记下要去哪一面,书桌首页看到就打开。
@MainActor
@Observable
final class WenguRouter {
    static let shared = WenguRouter()
    var request: WenguFace?

    /// guanxiangdesk://wengu → 札记;guanxiangdesk://wengu/review → 温习。别的链接不认(返回 false)。
    @discardableResult
    func handle(_ url: URL) -> Bool {
        guard url.scheme == "guanxiangdesk", url.host == "wengu" else { return false }
        request = url.path.hasPrefix("/review") ? .review : .notes
        return true
    }
}

/// 札记里要用到的书名、组名、章名、段的说法。
@MainActor
enum NotesMeta {
    static func meta(_ id: String) -> NoteBookMeta? {
        guard let b = Library.shared.book(id) else { return nil }
        return NoteBookMeta(title: b.title, group: group(b))
    }

    /// 组:官方典籍取书目门类(儒、道、佛……);书包按来处。
    static func group(_ b: BookInfo) -> String {
        if let o = b.origin { return o == .shelf ? "书房" : "我的导入" }
        let c = (b.category ?? "").trimmingCharacters(in: .whitespaces)
        return c.isEmpty ? "其他" : c
    }

    /// 「第八章 · 上善若水」;文章书与周易十翼只写题名。章题取摘要(不为一行字解整本书)。
    static func chapter(_ h: Highlight) -> String {
        guard let b = Library.shared.book(h.book) else { return "第 \(h.no) 章" }
        let c = PackSummaries.shared.titled(b)?.head(h.no)
        if c?.text == true || h.no == 0 || b.isArticleBook, let t = c?.title, !t.isEmpty { return t }
        let head = "第\(Numerals.chinese(h.no))\(b.unit)"
        if let t = c?.title, !t.isEmpty, t != head { return "\(head) · \(t)" }
        return head
    }

    /// 「原文 · 第 1 段」「译文 · 第 3 段」「白话深读」「正文」。
    static func spot(_ h: Highlight) -> String {
        let b = Library.shared.book(h.book)
        if h.isBaihua { return b?.isArticleBook == true ? "正文" : (b?.deepLabel ?? "白话深读") }
        return (h.layer == "t" ? "译文" : "原文") + " · 第 \(h.seg + 1) 段"
    }

    static var labels: NotesExport.Labels {
        NotesExport.Labels(book: { meta($0)?.title ?? $0 }, chapter: chapter, spot: spot)
    }
}

/// 从札记 / 温习点回原处:全屏打开那本书,落到那一章那一页,那几个字闪两下。
struct NoteJump: Identifiable {
    let id = UUID()
    let h: Highlight
}

struct NoteJumpView: View {
    let h: Highlight
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let lib = Library.shared
        if let b = lib.book(h.book), let pack = lib.pack(b), !pack.chapters.isEmpty {
            if b.isArticleBook {
                ArticleBookScreen(book: b, pack: pack, start: ReadPos(ch: h.no, seg: h.seg, at: Date()), flash: h.id)
            } else if h.isBaihua, let c = pack.chapter(h.no) {
                DeepScreen(target: BaihuaTarget(book: b, chapter: c, sub: h.baihuaSub, block: nil, flash: h.id))
            } else {
                NoteReader(book: b, pack: pack, h: h)
            }
        } else if let b = lib.book(h.book) {
            PackMissingView(book: b, library: lib) { dismiss() }
        } else {
            VStack(spacing: 16) {
                Text("这本书已不在书目里").font(Fonts.song(20, bold: true)).foregroundStyle(Ink.text)
                Button("回温故") { dismiss() }.font(Fonts.sys(16, weight: .semibold))
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity).background(Ink.paper.ignoresSafeArea())
        }
    }
}

/// 阅读器:建好模型就告诉它要去哪一处——还没排版,`go(to:)` 记成 initialSpot,排好版后跳过去并闪(阅读器原有的路)。
private struct NoteReader: View {
    @State private var model: ReaderModel
    init(book: BookInfo, pack: BookPack, h: Highlight) {
        let m = ReaderModel(book: book, pack: pack, start: ReadPos(ch: h.no, seg: h.seg, at: Date()))
        m.go(to: h)
        _model = State(initialValue: m)
    }
    var body: some View { ReaderScreen(model: model) }
}

// MARK: 模块外壳

struct WenguScreen: View {
    @State var face: WenguFace
    @State private var filter = NotesFilter()
    @State private var jump: NoteJump?
    @State private var editing: EditID?
    private struct EditID: Identifiable { let id: String }
    private var store: HighlightStore { .shared }

    var body: some View {
        VStack(spacing: 0) {
            facePicker.padding(.horizontal, 20).padding(.top, 6).padding(.bottom, 10)
            switch face {
            case .notes:
                NotesFace(filter: $filter, open: { jump = NoteJump(h: $0) }, edit: { editing = EditID(id: $0) })
            case .review:
                ReviewFace(open: { jump = NoteJump(h: $0) })
            }
        }
        .background(Ink.paper.ignoresSafeArea())
        .navigationTitle("温故").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if face == .notes {
                ToolbarItem(placement: .primaryAction) { exportMenu }
            }
        }
        .fullScreenCover(item: $jump) { j in NoteJumpView(h: j.h) }
        .sheet(item: $editing) { e in NoteEditor(id: e.id) }
        .highlightUndoBar(enabled: editing == nil)
        .onAppear {
            // 划线已不在(连墓碑都没有)、30 天没动过的温习卡清掉
            ReviewStore.shared.prune(known: Set(store.items.map(\.id)))
        }
        .onChange(of: WenguRouter.shared.request) { _, r in
            if let r { face = r; WenguRouter.shared.request = nil }
        }
        .onAppear {
            // 一级导航里第一次切到温故时,深链的请求可能早于这一页出现
            if let r = WenguRouter.shared.request { face = r; WenguRouter.shared.request = nil }
        }
    }

    private var facePicker: some View {
        HStack(spacing: 4) {
            ForEach(WenguFace.allCases) { f in
                Button {
                    withAnimation(.spring(duration: 0.3)) { face = f }
                    UISelectionFeedbackGenerator().selectionChanged()
                } label: {
                    HStack(spacing: 6) {
                        Text(f.title).font(Fonts.sys(15, weight: face == f ? .semibold : .medium))
                        if f == .review {
                            let n = ReviewStore.shared.queue(store.items).count
                            if n > 0 {
                                Text("\(n)").font(Fonts.num(11, weight: .bold))
                                    .padding(.horizontal, 6).padding(.vertical, 1)
                                    .background(face == f ? Color.white.opacity(0.25) : Ink.cinnabar.opacity(0.14), in: Capsule())
                            }
                        }
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 9)
                    .foregroundStyle(face == f ? .white : Ink.soft)
                    .background { if face == f { Capsule().fill(Ink.cinnabar.gradient).matchedGeometryEffect(id: "face", in: ns) } }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(face == f ? .isSelected : [])
            }
        }
        .padding(4)
        .background(Ink.card, in: Capsule())
        .overlay(Capsule().stroke(Ink.line, lineWidth: 1))
        .frame(maxWidth: 360)
    }
    @Namespace private var ns

    private var shown: [Highlight] { NotesQuery.filter(store.items, filter, meta: NotesMeta.meta) }

    private var exportMenu: some View {
        Menu {
            Section(filter.isActive ? "导出当前筛选的 \(shown.count) 条" : "导出全部 \(shown.count) 条") {
                Button { export(markdown: true) } label: { Label("Markdown 文件", systemImage: "doc.plaintext") }
                Button { export(markdown: false) } label: { Label("纯文本", systemImage: "text.alignleft") }
            }
        } label: {
            Label("导出", systemImage: "square.and.arrow.up")
        }
        .disabled(shown.isEmpty)
    }

    private func export(markdown: Bool) {
        let hs = shown
        let labels = NotesMeta.labels
        if markdown {
            let scope = filter.isActive ? "筛选结果" : "全部"
            let to = Share.tmp("温故 · 札记.md")
            try? NotesExport.markdown(hs, labels: labels, scope: scope, date: Fmt.ymd(Date())).write(to: to, atomically: true, encoding: .utf8)
            Share.present([to])
        } else {
            Share.present([NotesExport.plain(hs, labels: labels)])
        }
    }
}

// MARK: 札记

private struct NotesFace: View {
    @Binding var filter: NotesFilter
    let open: (Highlight) -> Void
    let edit: (String) -> Void
    private var store: HighlightStore { .shared }
    private var review: ReviewStore { .shared }

    var body: some View {
        let all = store.items.filter { !$0.deleted }
        let metas = Dictionary(uniqueKeysWithValues: Set(all.map(\.book)).map { ($0, NotesMeta.meta($0)) })
        let meta: (String) -> NoteBookMeta? = { metas[$0] ?? nil }
        let shown = NotesQuery.filter(all, filter, meta: meta)
        let sections = NotesQuery.sections(shown, sort: filter.sort, meta: meta)
        GeometryReader { geo in
            let wide = geo.size.width >= 900
            HStack(alignment: .top, spacing: 0) {
                if wide {
                    sidebar(all, metas: metas).frame(width: 290)
                    Divider().overlay(Ink.line)
                }
                VStack(spacing: 0) {
                    searchField.padding(.horizontal, 16).padding(.bottom, 8)
                    if !wide { chips(all, metas: metas).padding(.bottom, 4) }
                    if !all.isEmpty { summaryLine(total: all, shown: shown).padding(.horizontal, 24).padding(.vertical, 6) }
                    if all.isEmpty { emptyAll } else { list(sections, total: all, shown: shown) }
                }
                .frame(maxWidth: wide ? 820 : .infinity)
                .frame(maxWidth: .infinity)
            }
        }
    }

    // MARK: 搜索与筛选

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").foregroundStyle(Ink.faint).accessibilityHidden(true)
            TextField("搜原文、批注、书名", text: $filter.query)
                .font(Fonts.sys(16)).foregroundStyle(Ink.text)
                .submitLabel(.search).autocorrectionDisabled()
            if !filter.query.isEmpty {
                Button { filter.query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.faint) }
                    .buttonStyle(.plain).accessibilityLabel("清除搜索")
            }
        }
        .padding(.horizontal, 12).frame(minHeight: 40)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 1))
    }

    private func chip(_ title: String, on: Bool, icon: String? = nil, action: @escaping () -> Void) -> some View {
        Button(action: action) { chipLabel(title, on: on, icon: icon) }
            .buttonStyle(.plain)
            .accessibilityAddTraits(on ? .isSelected : [])
    }
    private func chipLabel(_ title: String, on: Bool, icon: String? = nil) -> some View {
        HStack(spacing: 4) {
            if let icon { Image(systemName: icon).font(Fonts.sys(12, weight: .semibold)) }
            Text(title).font(Fonts.sys(14, weight: on ? .semibold : .regular)).lineLimit(1)
        }
        .padding(.horizontal, 12).frame(minHeight: 34)
        .foregroundStyle(on ? Ink.cinnabar : Ink.soft)
        .background(on ? Ink.cinnabar.opacity(0.12) : Ink.card, in: Capsule())
        .overlay(Capsule().stroke(on ? Ink.cinnabar.opacity(0.5) : Ink.line, lineWidth: 1))
        .contentShape(Capsule())
    }

    private func colorDots(size: CGFloat) -> some View {
        HStack(spacing: 2) {
            ForEach(0..<4, id: \.self) { c in
                let on = filter.colors.contains(c)
                Button {
                    if on { filter.colors.remove(c) } else { filter.colors.insert(c) }
                } label: {
                    Circle().fill(HLColor.markColor(c)).frame(width: size, height: size)
                        .overlay(Circle().stroke(Ink.text.opacity(on ? 0.75 : 0), lineWidth: 2).padding(-4))
                        .frame(width: 38, height: 38).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("只看\(HLColor.names[c])色")
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }

    private func books(_ all: [Highlight], metas: [String: NoteBookMeta?]) -> [(id: String, title: String, group: String, n: Int)] {
        Dictionary(grouping: all, by: \.book).map { id, rows in
            let m = metas[id] ?? nil
            return (id, m?.title ?? id, m?.group ?? "其他", rows.count)
        }
        .sorted { $0.n != $1.n ? $0.n > $1.n : $0.title < $1.title }
    }

    private let layers: [(String, String)] = [("o", "原文"), ("t", "译文"), ("b", "白话")]

    /// 手机与 iPad 窄屏:横滑的一行筛选签。
    private func chips(_ all: [Highlight], metas: [String: NoteBookMeta?]) -> some View {
        let bs = books(all, metas: metas)
        let groups = Array(Set(bs.map(\.group))).sorted()
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                Menu {
                    Picker("排序", selection: $filter.sort) {
                        Text("按时间").tag(NotesFilter.Sort.recent)
                        Text("按书").tag(NotesFilter.Sort.book)
                    }
                } label: { chipLabel(filter.sort == .recent ? "按时间" : "按书", on: false, icon: "arrow.up.arrow.down") }
                chip("有批注", on: filter.onlyNotes, icon: "text.bubble") { filter.onlyNotes.toggle() }
                colorDots(size: 20)
                Menu {
                    Button("全部书") { filter.book = nil }
                    ForEach(bs, id: \.id) { b in Button("《\(b.title)》 \(b.n)") { filter.book = b.id; filter.group = nil } }
                } label: { chipLabel(filter.book.flatMap { id in bs.first { $0.id == id }.map { "《\($0.title)》" } } ?? "书", on: filter.book != nil, icon: "book.closed") }
                if groups.count > 1 {
                    Menu {
                        Button("全部组") { filter.group = nil }
                        ForEach(groups, id: \.self) { g in Button(g) { filter.group = g; filter.book = nil } }
                    } label: { chipLabel(filter.group ?? "组", on: filter.group != nil, icon: "square.grid.2x2") }
                }
                Menu {
                    Button("各层") { filter.layer = nil }
                    ForEach(layers, id: \.0) { l in Button(l.1) { filter.layer = l.0 } }
                } label: { chipLabel(layers.first { $0.0 == filter.layer }?.1 ?? "层", on: filter.layer != nil, icon: "square.3.layers.3d") }
                if filter.isActive {
                    Button("清除") { filter.clear() }.font(Fonts.sys(14, weight: .semibold)).foregroundStyle(Ink.cinnabar).padding(.horizontal, 6)
                }
            }
            .padding(.horizontal, 16)
        }
    }

    /// iPad 宽屏:左栏筛选。
    private func sidebar(_ all: [Highlight], metas: [String: NoteBookMeta?]) -> some View {
        let bs = books(all, metas: metas)
        let groups = Dictionary(grouping: bs, by: \.group).sorted { $0.value.reduce(0) { $0 + $1.n } > $1.value.reduce(0) { $0 + $1.n } }
        return ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                sideTitle("排序")
                Picker("排序", selection: $filter.sort) {
                    Text("按时间").tag(NotesFilter.Sort.recent)
                    Text("按书").tag(NotesFilter.Sort.book)
                }
                .pickerStyle(.segmented)
                sideTitle("颜色")
                colorDots(size: 22)
                HStack(spacing: 8) {
                    chip("有批注", on: filter.onlyNotes, icon: "text.bubble") { filter.onlyNotes.toggle() }
                }
                sideTitle("层")
                HStack(spacing: 6) {
                    chip("各层", on: filter.layer == nil) { filter.layer = nil }
                    ForEach(layers, id: \.0) { l in chip(l.1, on: filter.layer == l.0) { filter.layer = filter.layer == l.0 ? nil : l.0 } }
                }
                sideTitle("书")
                VStack(alignment: .leading, spacing: 2) {
                    sideRow("全部", n: all.count, on: filter.book == nil && filter.group == nil) { filter.book = nil; filter.group = nil }
                    ForEach(groups, id: \.key) { g, rows in
                        sideRow(g, n: rows.reduce(0) { $0 + $1.n }, on: filter.group == g && filter.book == nil, bold: true) { filter.group = g; filter.book = nil }
                        ForEach(rows, id: \.id) { b in
                            sideRow("《\(b.title)》", n: b.n, on: filter.book == b.id, indent: true) { filter.book = b.id; filter.group = nil }
                        }
                    }
                }
                if filter.isActive {
                    Button("清除筛选") { filter.clear() }.font(Fonts.sys(15, weight: .semibold)).foregroundStyle(Ink.cinnabar)
                }
            }
            .padding(20)
        }
    }

    private func sideTitle(_ s: String) -> some View {
        Text(s).font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(Ink.faint)
    }

    private func sideRow(_ t: String, n: Int, on: Bool, bold: Bool = false, indent: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack {
                Text(t).font(bold ? Fonts.song(16, bold: true) : Fonts.sys(15)).lineLimit(1)
                Spacer(minLength: 6)
                Text("\(n)").font(Fonts.num(13, weight: .medium)).foregroundStyle(Ink.faint)
            }
            .foregroundStyle(on ? Ink.cinnabar : Ink.text)
            .padding(.leading, indent ? 14 : 10).padding(.trailing, 10).frame(minHeight: 40)
            .background(on ? Ink.cinnabar.opacity(0.1) : .clear, in: RoundedRectangle(cornerRadius: 10))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: 列表

    private func summaryLine(total: [Highlight], shown: [Highlight]) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(filter.isActive ? "筛出 \(shown.count) 条 · 共 \(total.count) 条" : "\(total.count) 条划线 · \(total.filter(\.hasNote).count) 条批注")
                .font(Fonts.sys(13)).foregroundStyle(Ink.soft)
            Spacer()
            if filter.isActive {
                Button("清除筛选") { filter.clear() }.font(Fonts.sys(13, weight: .semibold)).foregroundStyle(Ink.cinnabar).buttonStyle(.plain)
            }
        }
    }

    private func list(_ sections: [NotesQuery.Section], total: [Highlight], shown: [Highlight]) -> some View {
        List {
            if shown.isEmpty {
                Section {
                    VStack(spacing: 10) {
                        Text("没有符合条件的札记").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                        Button("清除筛选") { filter.clear() }.font(Fonts.sys(15, weight: .semibold)).foregroundStyle(Ink.cinnabar).buttonStyle(.plain)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 24)
                    .listRowBackground(Color.clear)
                }
            }
            ForEach(sections) { s in
                Section {
                    ForEach(s.items) { h in
                        Button { open(h) } label: { NoteRow(h: h, showBook: filter.sort == .recent, status: review.status(h)) }
                            .buttonStyle(.plain)
                            .listRowBackground(Ink.card)
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button(role: .destructive) { store.deleteUndoably(h.id) } label: { Label("删除", systemImage: "trash") }
                            }
                            .swipeActions(edge: .leading) {
                                Button { edit(h.id) } label: { Label(h.hasNote ? "改批注" : "批注", systemImage: "square.and.pencil") }.tint(Ink.cinnabar)
                            }
                            .contextMenu { menu(h) }
                            .accessibilityAction(named: h.hasNote ? "改批注" : "写批注") { edit(h.id) }
                            .accessibilityAction(named: "删除") { store.deleteUndoably(h.id) }
                    }
                } header: {
                    Text(s.title).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.soft).textCase(nil)
                }
            }
            // 筛选或记录一变就整组重建(同 HighlightsSheet:增量更新时偶有空节残留)
            .id("\(filter.sort)|\(store.version)|\(review.version)")
        }
        .listStyle(.insetGrouped)
        .listSectionSpacing(.compact)
        .contentMargins(.top, 0, for: .scrollContent)
        .scrollContentBackground(.hidden)
        .scrollDismissesKeyboard(.immediately)
    }

    @ViewBuilder private func menu(_ h: Highlight) -> some View {
        Button { open(h) } label: { Label("回原文", systemImage: "arrow.uturn.backward") }
        Button { edit(h.id) } label: { Label(h.hasNote ? "改批注" : "写批注", systemImage: "square.and.pencil") }
        Menu {
            ForEach(0..<4, id: \.self) { c in
                Button { store.setColor(h.id, c) } label: {
                    Label { Text(HLColor.names[c] + "色" + (c == h.color ? "（当前）" : "")) } icon: { Image(uiImage: HLColor.dot(c)) }
                }
            }
        } label: { Label("颜色", systemImage: "paintpalette") }
        if ReviewRule.eligible(h) {
            if review.card(h.id)?.off == true {
                Button { review.setOff(h.id, false) } label: { Label("恢复温习", systemImage: "arrow.clockwise") }
            } else {
                Button { review.setOff(h.id, true) } label: { Label("不温习这条", systemImage: "moon.zzz") }
            }
        }
        Button {
            UIPasteboard.general.string = "「\(h.text)」\n——《\(NotesMeta.meta(h.book)?.title ?? h.book)》\(NotesMeta.chapter(h))"
        } label: { Label("复制原文", systemImage: "doc.on.doc") }
        Divider()
        Button(role: .destructive) { store.deleteUndoably(h.id) } label: { Label("删除", systemImage: "trash") }
    }

    private var emptyAll: some View {
        VStack(spacing: 14) {
            Spacer(minLength: 40)
            Image(systemName: "text.book.closed").font(Fonts.sys(36, weight: .light)).foregroundStyle(Ink.faint).accessibilityHidden(true)
            Text("还没有札记").font(Fonts.song(21, bold: true)).foregroundStyle(Ink.text)
            Text("读的时候长按正文选字，点「划线」或「批注」。\n划过的句子都收在这里，隔几天拿出来温一温。")
                .font(Fonts.sys(15)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).lineSpacing(4)
            Spacer()
        }
        .padding(32).frame(maxWidth: .infinity)
    }
}

/// 札记的一条:色条 · 被划的字 · 批注 · 出处 · 温习小签。
struct NoteRow: View {
    let h: Highlight
    var showBook = true
    var status: String?

    var body: some View {
        let meta = NotesMeta.meta(h.book)
        HStack(alignment: .top, spacing: 12) {
            RoundedRectangle(cornerRadius: 2).fill(HLColor.markColor(h.color)).frame(width: 4).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 8) {
                Text(h.text)
                    .font(h.layer == "o" ? Fonts.song(18) : Fonts.sys(16))
                    .foregroundStyle(Ink.text).lineSpacing(3)
                    .padding(.horizontal, 6).padding(.vertical, 2)
                    .background(HLColor.fillColor(h.color), in: RoundedRectangle(cornerRadius: 4))
                    .multilineTextAlignment(.leading)
                    .lineLimit(6)
                if h.hasNote, let n = h.note {
                    Text(n).font(Fonts.sys(15)).lineSpacing(4).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).lineLimit(6)
                }
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text((showBook ? "《\(meta?.title ?? h.book)》· " : "") + NotesMeta.chapter(h) + " · " + NotesMeta.spot(h))
                        .lineLimit(2)
                    Spacer(minLength: 4)
                    if let status {
                        Text(status).font(Fonts.sys(11, weight: .semibold))
                            .foregroundStyle(status == "今天温" ? Ink.cinnabar : Ink.soft)
                            .padding(.horizontal, 7).padding(.vertical, 2)
                            .background((status == "今天温" ? Ink.cinnabar : Ink.soft).opacity(0.1), in: Capsule())
                            .fixedSize()
                    }
                }
                .font(Fonts.sys(12)).foregroundStyle(Ink.faint)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 6)
        .fixedSize(horizontal: false, vertical: true)
        .contentShape(Rectangle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([h.text, h.hasNote ? "批注\u{FF1A}" + (h.note ?? "") : nil, "《\(meta?.title ?? h.book)》\(NotesMeta.chapter(h))，\(NotesMeta.spot(h))", status.map { "温习\u{FF1A}" + $0 }]
            .compactMap { $0 }.joined(separator: "，"))
        .accessibilityHint("轻点回到原文")
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 书桌首页的入口

/// 书桌首页的「温故」卡:今日待温 · 札记几条 · 连续温习;点卡身进札记,点钮开始温习。
struct WenguHomeCard: View {
    let open: (WenguFace) -> Void
    private var store: HighlightStore { .shared }
    private var review: ReviewStore { .shared }

    var body: some View {
        let alive = store.items.filter { !$0.deleted }
        let due = review.queue(alive).count
        let notes = alive.filter(\.hasNote).count
        let streak = review.streak()
        let info = VStack(alignment: .leading, spacing: 6) {
            Text("温故").font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(Ink.soft)
            if alive.isEmpty {
                Text("划下的句子收在这里").font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text)
                Text("读的时候长按正文选字，划线或写批注；隔几天拿出来温一温。").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                    .fixedSize(horizontal: false, vertical: true)
            } else {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text(due > 0 ? "今日待温" : "今天的温完了").font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text)
                    if due > 0 { Text("\(due)").font(Fonts.num(24, weight: .bold)).foregroundStyle(Ink.cinnabar); Text("条").font(Fonts.sys(14)).foregroundStyle(Ink.soft) }
                }
                .lineLimit(1).fixedSize()
                Text(["札记 \(alive.count)", notes > 0 ? "批注 \(notes)" : nil, streak > 0 ? "连温 \(streak) 天" : nil].compactMap { $0 }.joined(separator: " · "))
                    .font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(TextScale.shared.isLarge ? 2 : 1).minimumScaleFactor(0.85)
            }
        }
        let seal = Seal(text: "温").frame(width: 48, height: 48).accessibilityHidden(true)
        Button { open(.notes) } label: {
            // 放得下:印 · 字 · 钮一行;放不下(iPad 右栏、系统字号大):钮挪到下一行、撑满
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: 16) {
                    seal
                    info.fixedSize(horizontal: true, vertical: false)
                    Spacer(minLength: 4)
                    if !alive.isEmpty { action(due: due) }
                    else { Image(systemName: "chevron.right").font(Fonts.sys(13, weight: .semibold)).foregroundStyle(Ink.faint) }
                }
                VStack(alignment: .leading, spacing: 14) {
                    HStack(alignment: .center, spacing: 16) { seal; info; Spacer(minLength: 0) }
                    if !alive.isEmpty { action(due: due, wide: true) }
                }
            }
            .padding(18)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 22))
            .overlay(RoundedRectangle(cornerRadius: 22).stroke(Ink.cinnabar.opacity(due > 0 ? 0.35 : 0), lineWidth: 1))
            .contentShape(RoundedRectangle(cornerRadius: 22))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(alive.isEmpty ? "温故，还没有札记" : "温故，今日待温 \(due) 条，札记 \(alive.count) 条")
        .accessibilityHint("打开札记")
        .accessibilityAction(named: "开始温习") { open(.review) }
    }

    private func action(due: Int, wide: Bool = false) -> some View {
        Button { open(due > 0 ? .review : .notes) } label: {
            Text(due > 0 ? "开始温习" : "看札记")
                .font(Fonts.sys(15, weight: .semibold))
                .foregroundStyle(due > 0 ? .white : Ink.cinnabar)
                .padding(.horizontal, 16).frame(maxWidth: wide ? .infinity : nil).frame(minHeight: 44)
                .background(due > 0 ? AnyShapeStyle(Ink.cinnabar.gradient) : AnyShapeStyle(Ink.cinnabar.opacity(0.1)), in: Capsule())
                .fixedSize(horizontal: !wide, vertical: false)
        }
        .buttonStyle(.plain)
    }
}

/// 书桌首页顶栏的温故钮(待温数作角标)。
struct WenguButton: View {
    var scale: CGFloat = 1
    let action: () -> Void
    var body: some View {
        let due = ReviewStore.shared.queue(HighlightStore.shared.items).count
        Button(action: action) {
            Image(systemName: "text.book.closed")
                .font(Fonts.sys(17 * scale, weight: .medium)).foregroundStyle(Ink.text)
                .frame(width: 38 * scale, height: 38 * scale)
                .background(Ink.card, in: Circle())
                .overlay(Circle().stroke(Ink.line, lineWidth: 1))
                .overlay(alignment: .topTrailing) {
                    if due > 0 {
                        Text(due > 99 ? "99+" : "\(due)").font(Fonts.num(10, weight: .bold, grow: Fonts.fixed)).foregroundStyle(.white)
                            .padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18)
                            .background(Ink.cinnabar, in: Capsule())
                            .offset(x: 6, y: -4)
                    }
                }
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(due > 0 ? "温故，今日待温 \(due) 条" : "温故")
    }
}

#if DEBUG
/// DESK_WENGU_SEED=1:在几本书里造一批划线(散在不同日子、四色、几条带批注)与几张温习卡(到期、逾期、已熟、不温),固定 id,
/// 重复启动不累积、不盖掉手动改过的(温习卡已有就不动)。出样张、走一遍温故用。
@MainActor
enum WenguSeed {
    static func run() async {
        let lib = Library.shared
        await lib.refresh()
        let plan: [(book: String, rows: [(no: Int, seg: Int, a: Int, len: Int, color: Int, back: Int, note: String?)])] = [
            ("daodejing", [(1, 0, 0, 16, 0, 0, "开篇两句：可说出的道，就不是那恒常的道。"), (8, 0, 0, 8, 1, 1, nil), (8, 0, 5, 5, 2, 3, "利万物而不争。"),
                           (33, 0, 0, 10, 3, 9, nil), (64, 0, 0, 12, 0, 40, "千里之行，始于足下。")]),
            ("lunyu", [(1, 0, 0, 12, 1, 0, "学而时习之——温习本身就是乐事。"), (2, 10, 0, 10, 0, 2, nil), (2, 11, 0, 8, 2, 20, nil)]),
            ("sunzi", [(1, 0, 0, 12, 3, 5, nil), (3, 0, 0, 10, 0, 60, "不战而屈人之兵。")]),
        ]
        var made: [Highlight] = []
        for (id, rows) in plan {
            guard let b = lib.book(id) else { continue }
            await lib.add(b)
            guard let p = lib.pack(b) else { continue }
            for (k, r) in rows.enumerated() {
                guard let c = p.chapter(r.no), let t = c.text(seg: min(r.seg, c.segs.count - 1), layer: "o"),
                      let s = t.chars(r.a, min(r.a + r.len, t.count)), !s.isEmpty else { continue }
                let seg = min(r.seg, c.segs.count - 1)
                let h = Highlight(id: "wg-\(id)-\(k)", book: id, corpus: c.src.corpus, slug: c.src.slug, ch: c.src.ch, no: r.no,
                                  layer: "o", seg: seg, start: r.a, end: r.a + s.count, text: s, color: r.color, note: r.note,
                                  at: Date().addingTimeInterval(-Double(r.back) * 86400 - Double(k) * 600))
                HighlightStore.shared.upsertDemo(h)
                made.append(h)
            }
        }
        // 温习卡:前几条给不同状态,其余留作新卡
        let today = ReviewDay.today
        let states: [(String, ReviewCard)] = [
            ("wg-daodejing-4", ReviewCard(level: 2, due: today, reps: 3, lapses: 0, last: ReviewDay.add(-7, to: today), intro: ReviewDay.add(-20, to: today))),
            ("wg-lunyu-2", ReviewCard(level: 1, due: ReviewDay.add(-2, to: today), reps: 2, lapses: 1, last: ReviewDay.add(-5, to: today), intro: ReviewDay.add(-19, to: today))),
            ("wg-sunzi-1", ReviewCard(level: 5, due: ReviewDay.add(40, to: today), reps: 6, lapses: 0, last: ReviewDay.add(-20, to: today), intro: ReviewDay.add(-59, to: today))),
            ("wg-daodejing-3", ReviewCard(level: 3, due: ReviewDay.add(5, to: today), reps: 4, lapses: 0, last: ReviewDay.add(-9, to: today), intro: ReviewDay.add(-9, to: today))),
            ("wg-sunzi-0", ReviewCard(level: 0, due: today, reps: 0, lapses: 0, last: nil, intro: today, off: true)),
        ]
        for (id, c) in states where ReviewStore.shared.card(id) == nil && made.contains(where: { $0.id == id }) { ReviewStore.shared.seedDemo(id, c) }
        // 二期样张:本周读过几章(各 4 分钟,算学过);论语背诵与自测各留几条「还没会」
        let dev = ReadDaysStore.shared.dev
        var days: [String: ReadDay] = [:]
        let todayKey = ReadDaysStore.day(Date())
        for (id, no) in [("daodejing", 8), ("daodejing", 1), ("lunyu", 2), ("sunzi", 3)] {
            guard let b = lib.book(id), let c = lib.pack(b)?.chapter(no) else { continue }
            days["\(todayKey)|\(c.src.corpus)|\(c.src.slug)|\(c.src.ch)|\(dev)"] = ReadDay(sec: 240, n: 1, at: Date(), c: 0)
        }
        ReadDaysStore.shared.seedDemo(days)
        if let s = StudyStore.pack("lunyu") {
            if let g = s.recite.first {
                for k in ["wg1", "wg2", "wg3"] { ReciteStore.shared.mark("lunyu", g.title, card: k, known: false) }
            }
            if let q = s.quiz.first { for k in ["wq1", "wq2"] { QuizStore.shared.mark("lunyu", q, item: k, known: false) } }
        }
        print("[wengu] 划线 \(made.count) 条,温习卡 \(ReviewStore.shared.cards.count) 张,今日待温 \(ReviewStore.shared.queue(HighlightStore.shared.items).count)")
    }
}
#endif
