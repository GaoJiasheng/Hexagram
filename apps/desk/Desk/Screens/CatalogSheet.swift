import SwiftUI

/// 添书:典籍(官方)/ 书房(只有管理员看得到)/ 我的导入,只列有书的几栏。三栏都按门类分栏,栏可收放、标本数
/// (典籍按清单的门类次序:易、道、儒、佛……;书房与我的导入按书多的在前);
/// 顶上一个搜索框(书名、作者、门类、标签都搜)。书多了(书房一百五十本上下)也一眼清楚:List 懒加载,栏默认收着。
struct CatalogSheet: View {
    let library: Library
    /// 打开时落到哪一栏:official / shelf / imported。
    @Binding var focus: String?
    /// 点书包那一行:看这本书的首页。
    var onHome: (BookInfo) -> Void = { _ in }
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var collapsed: Set<String> = []
    @State private var seeded = false
    @State private var picking = false
    @State private var askLink = false
    @State private var link = ""
    @State private var showGuide = false
    /// 书房:按标签筛、换排法(一百五十本上下,光靠门类收放与搜索翻不动)、点一本先看简介再决定加不加
    @State private var shelfTag: String?
    @AppStorage("desk.shelf.sort") private var shelfSortRaw = ShelfSort.category.rawValue
    @State private var preview: ShelfItem?
    @State private var shelfSeeded = false
    @State private var pendingFocus: String?
    private var shelfSort: ShelfSort { ShelfSort(rawValue: shelfSortRaw) ?? .category }
    private var shelf: ShelfStore { .shared }
    private var store: DeskbookStore { .shared }

    private var q: String { query.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        NavigationStack {
            Group {
                if library.manifest == nil && store.all.isEmpty && shelf.visibleItems.isEmpty {
                    // 第一次打开、还没拉到书目:转圈;拉不到:说明 + 重试。不留空白页
                    VStack(spacing: 14) {
                        if library.refreshing || library.loadError == nil {
                            ProgressView()
                            Text("正在取书目…").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                        } else {
                            OfflineCard(message: library.loadError ?? "书目取不到", busy: false, note: library.shelf.isEmpty ? nil : "已经放上书桌的书，没网也照样能读。") { Task { await library.refresh() } }
                        }
                    }
                    .padding(24)
                    .frame(maxWidth: 460, maxHeight: .infinity)
                    .frame(maxWidth: .infinity)
                    .background(Ink.paper)
                    .task { if !library.refreshing { await library.refresh() } }
                } else { list }
            }
            .navigationTitle("添书").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Menu {
                        Button("从文件导入书包", systemImage: "folder") { picking = true }
                        Button("粘贴书包链接", systemImage: "link") {
                            let clip = UIPasteboard.general.hasURLs ? UIPasteboard.general.url?.absoluteString : nil
                            link = clip.flatMap { $0.hasPrefix("https://") ? $0 : nil } ?? ""
                            askLink = true
                        }
                        Divider()
                        Button("怎么做一本书包", systemImage: "questionmark.circle") { showGuide = true }
                    } label: { Label("导入", systemImage: "square.and.arrow.down") }
                }
                ToolbarItem(placement: .topBarTrailing) { Button("好了") { dismiss() } }
            }
            .navigationDestination(isPresented: $showGuide) { CustomImportScreen() }
            .fileImporter(isPresented: $picking, allowedContentTypes: [.deskbook]) { r in
                if case .success(let u) = r { ImportCenter.shared.open(u) }
            }
            .alert("贴一个书包的链接", isPresented: $askLink) {
                TextField("https://…/书名.deskbook", text: $link).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                Button("下载并导入") { if let u = URL(string: link.trimmingCharacters(in: .whitespacesAndNewlines)) { ImportCenter.shared.fetch(u) } }
                Button("取消", role: .cancel) {}
            } message: { Text("只认 https 开头的链接。") }
        }
        .task { await shelf.refresh() }
        .sheet(item: $preview) { it in
            ShelfBookSheet(item: it, library: library) { b in
                preview = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { onHome(b) }
            }
        }
        #if DEBUG
        // DESK_SHELF_PREVIEW=<书 id>:打开添书后直接弹这本书的简介;DESK_SHELF_TAG=<标签>:筛好;DESK_SHELF_SORT=recent|title|reading
        .task {
            let env = ProcessInfo.processInfo.environment
            if let t = env["DESK_SHELF_TAG"] { shelfTag = t }
            if let t = env["DESK_SHELF_SORT"] { shelfSortRaw = t }
            guard let id = env["DESK_SHELF_PREVIEW"] else { return }
            for _ in 0..<40 where shelf.item(id) == nil { try? await Task.sleep(nanoseconds: 250_000_000) }
            try? await Task.sleep(nanoseconds: 600_000_000)
            preview = shelf.item(id)
        }
        #endif
    }

    // MARK: 筛选与分栏

    private func hit(_ fields: [String?]) -> Bool {
        guard !q.isEmpty else { return true }
        return fields.contains { ($0 ?? "").localizedCaseInsensitiveContains(q) }
    }

    private var officialBooks: [BookInfo] {
        (library.manifest?.books ?? []).filter { hit([$0.title, $0.alias, $0.attribution, $0.brief, $0.category]) }
    }

    /// 典籍按门类分栏,次序照清单的 categories(站内门户的次序);清单里没有次序的门类排在后面。
    private var officialGroups: [(String, [BookInfo])] {
        let order = library.manifest?.categories ?? []
        let rank: (String) -> Int = { order.firstIndex(of: $0) ?? order.count }
        return Dictionary(grouping: officialBooks, by: \.shelfCategory).map { ($0.key, $0.value) }
            .sorted { (rank($0.0), $0.0) < (rank($1.0), $1.0) }
    }

    /// 书房里搜到的、又落在选中标签下的书。
    private var shelfFiltered: [ShelfItem] {
        shelf.visibleItems.filter {
            (shelfTag == nil || ($0.tags ?? []).contains(shelfTag!) || $0.categoryLabel == shelfTag!)
                && hit([$0.title, $0.subtitle, $0.category, $0.summary, ($0.authors ?? []).joined(separator: " "), ($0.tags ?? []).joined(separator: " ")])
        }
    }

    private var shelfGroups: [(String, [ShelfItem])] { group(shelfFiltered, by: \.categoryLabel) }

    /// 不按门类分栏时的一列:最近上架 / 书名 / 在读(本机读过的按上次读的先后,没读过的随后按书名)。
    private var shelfFlat: [ShelfItem] {
        ShelfSort.sorted(shelfFiltered, by: shelfSort, lastRead: { ProgressStore.shared.pos[$0]?.at })
    }

    /// 书房的标签:各标签本数,多的在前。
    private var shelfTags: [(String, Int)] { ShelfSort.tagCounts(shelf.visibleItems) }

    private var mineGroups: [(String, [BookInfo])] {
        let books = store.all.filter { $0.origin == .imported && hit([$0.title, $0.subtitle, $0.category, $0.brief, $0.attribution, ($0.tags ?? []).joined(separator: " ")]) }
        return group(books, by: \.shelfCategory)
    }

    /// 按门类分组;门类按书多的在前,「其他」垫底。
    private func group<T>(_ xs: [T], by key: (T) -> String) -> [(String, [T])] {
        Dictionary(grouping: xs, by: key).map { ($0.key, $0.value) }
            .sorted { ($0.0 == "其他" ? 1 : 0, -$0.1.count, $0.0) < ($1.0 == "其他" ? 1 : 0, -$1.1.count, $1.0) }
    }

    private func isOpen(_ k: String) -> Bool { !q.isEmpty || !collapsed.contains(k) }

    private var list: some View {
        ScrollViewReader { proxy in
            List {
                let og = officialGroups
                let off = og.flatMap(\.1)
                if og.count == 1 {
                    Section {
                        ForEach(off) { officialRow($0) }
                    } header: { bigHeader("典籍", off.count, sub: "观象的研读底本，所有人都有") }
                    .id("official")
                } else if !og.isEmpty {
                    Section { anchor("official", "观象的研读底本，所有人都有。按门类分栏，点栏头收放。") } header: { bigHeader("典籍", off.count, sub: nil) }
                    ForEach(og, id: \.0) { cat, books in
                        Section {
                            if isOpen("o|" + cat) { ForEach(books) { officialRow($0) } }
                        } header: { catHeader("o|" + cat, cat, books.count, onDesk: books.filter { library.shelf.contains($0.id) }.count) }
                    }
                }
                let sf = shelfFiltered
                if !shelf.visibleItems.isEmpty && (!sf.isEmpty || shelfTag != nil || q.isEmpty) {
                    Section {
                        anchor("shelf", shelfTag == nil && shelfSort == .category ? "只有你的管理员账号看得到。按门类分栏，点栏头收放；点一本先看简介。" : "只有你的管理员账号看得到。点一本先看简介。")
                        shelfTools
                    } header: { bigHeader("书房", shelf.visibleItems.count, sub: nil) }
                    if shelfTag == nil && shelfSort == .category {
                        ForEach(shelfGroups, id: \.0) { cat, items in
                            Section {
                                if isOpen("s|" + cat) { ForEach(items) { shelfRow($0) } }
                            } header: { catHeader("s|" + cat, cat, items.count, onDesk: items.filter { library.shelf.contains($0.id) }.count) }
                        }
                    } else {
                        Section {
                            if sf.isEmpty {
                                Text("没有这样的书").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                            }
                            ForEach(shelfFlat) { shelfRow($0) }
                        } header: {
                            Text(([shelfTag, shelfSort == .category ? nil : shelfSort.label].compactMap { $0 }).joined(separator: " · ") + " · \(sf.count) 本")
                                .font(Fonts.sys(13, weight: .semibold)).foregroundStyle(Ink.soft).textCase(nil)
                        }
                    }
                }
                let mg = mineGroups
                if !mg.isEmpty {
                    Section { anchor("imported", "只存在这台设备上，不上传。") } header: { bigHeader("我的导入", mg.reduce(0) { $0 + $1.1.count }, sub: nil) }
                    ForEach(mg, id: \.0) { cat, books in
                        Section {
                            if isOpen("m|" + cat) { ForEach(books) { mineRow($0) } }
                        } header: { catHeader("m|" + cat, cat, books.count) }
                    }
                }
                if !q.isEmpty && off.isEmpty && sf.isEmpty && mg.isEmpty {
                    Text("没有找到「\(q)」").font(Fonts.sys(15)).foregroundStyle(Ink.soft).frame(maxWidth: .infinity).padding(.vertical, 30)
                        .listRowBackground(Color.clear)
                }
            }
            .listStyle(.insetGrouped)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "书名、作者或门类")
            .onAppear {
                if !seeded {
                    seeded = true
                    // 书多时各门类先收着,只看栏头;少时全展开
                    if shelf.visibleItems.count > 24 { collapsed.formUnion(shelfGroups.map { "s|" + $0.0 }) }
                    let og = officialGroups
                    if og.reduce(0, { $0 + $1.1.count }) > 24 { collapsed.formUnion(og.map { "o|" + $0.0 }) }
                }
                if shelf.visibleItems.count > 0 { shelfSeeded = true }
                if let f = focus {
                    focus = nil
                    // 书房的书目要等书目接口回来才有:那一栏还没出来就先记着,书目到了再滚过去
                    if f == "shelf" && shelf.visibleItems.isEmpty { pendingFocus = f }
                    else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { withAnimation { proxy.scrollTo(f, anchor: .top) } } }
                }
            }
            .onChange(of: shelf.visibleItems.count) { _, n in
                guard n > 0 else { return }
                // 打开时书房还空着(第一次登录、换了设备):书目到了再按「书多就收着」收一次门类,别一下子摊开一百多本
                if !shelfSeeded {
                    shelfSeeded = true
                    if n > 24 { collapsed.formUnion(shelfGroups.map { "s|" + $0.0 }) }
                }
                if let f = pendingFocus { pendingFocus = nil; DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { withAnimation { proxy.scrollTo(f, anchor: .top) } } }
            }
        }
    }

    /// 跳栏用的落点(一行零高的空行;空的 Section 滚不过去)。
    private func anchor(_ id: String, _ text: String) -> some View {
        Text(text).font(Fonts.sys(12.5)).foregroundStyle(Ink.soft).id(id)
    }

    private func bigHeader(_ t: String, _ n: Int, sub: String?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(t).font(Fonts.song(20, bold: true)).foregroundStyle(Ink.text)
                Text("\(n) 本").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint)
            }
            if let sub { Text(sub).font(Fonts.sys(12)).foregroundStyle(Ink.soft) }
        }
        .textCase(nil)
        .padding(.top, 8)
        .accessibilityAddTraits(.isHeader)
    }

    private func catHeader(_ key: String, _ cat: String, _ n: Int, onDesk: Int = 0) -> some View {
        Button {
            withAnimation(.easeInOut(duration: 0.2)) { if collapsed.contains(key) { collapsed.remove(key) } else { collapsed.insert(key) } }
        } label: {
            HStack(spacing: 6) {
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).rotationEffect(.degrees(isOpen(key) ? 90 : 0))
                Text(cat).font(Fonts.sys(14, weight: .semibold))
                Text("\(n)").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint)
                Spacer()
                if onDesk > 0 {
                    Label("\(onDesk)", systemImage: "checkmark.circle").font(Fonts.num(11, weight: .medium)).foregroundStyle(Ink.faint)
                        .labelStyle(.titleAndIcon)
                }
            }
            .foregroundStyle(Ink.soft)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .textCase(nil)
        .disabled(!q.isEmpty)
        .accessibilityLabel("\(cat)，\(n) 本，" + (onDesk > 0 ? "\(onDesk) 本在书桌上，" : "") + (isOpen(key) ? "已展开" : "已收起"))
    }

    // MARK: 书房的筛选与排法

    /// 一行标签(横着滑)+ 排法菜单。标签与门类同一把尺子:书的门类就是它的第一个标签。
    private var shelfTools: some View {
        HStack(spacing: 10) {
            ScrollViewReader { chips in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        chip("全部", n: shelf.visibleItems.count, on: shelfTag == nil) { shelfTag = nil }
                        ForEach(shelfTags, id: \.0) { t, n in chip(t, n: n, on: shelfTag == t) { shelfTag = shelfTag == t ? nil : t }.id(t) }
                    }
                    .padding(.vertical, 2)
                }
                // 选着的标签在后头(书少的标签排在右边)时,打开就把它滑进来
                .onAppear { if let t = shelfTag { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { chips.scrollTo(t, anchor: .center) } } }
            }
            Menu {
                Picker("排法", selection: $shelfSortRaw) {
                    ForEach(ShelfSort.allCases) { s in Label(s.label, systemImage: s.icon).tag(s.rawValue) }
                }
            } label: {
                HStack(spacing: 3) {
                    Image(systemName: "arrow.up.arrow.down").font(Fonts.sys(11, weight: .bold))
                    Text(shelfSort.label).font(Fonts.sys(13, weight: .semibold)).lineLimit(1)
                }
                    .foregroundStyle(Ink.cinnabar)
                    .padding(.horizontal, 10).frame(minHeight: 34)
                    .background(Ink.cinnabar.opacity(0.08), in: Capsule())
            }
            .accessibilityLabel("排法：\(shelfSort.label)")
        }
        .listRowInsets(EdgeInsets(top: 6, leading: 12, bottom: 6, trailing: 12))
    }

    private func chip(_ t: String, n: Int, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: { withAnimation(.easeInOut(duration: 0.15)) { action() } }) {
            HStack(spacing: 3) {
                Text(t).font(Fonts.sys(13, weight: on ? .semibold : .regular))
                Text("\(n)").font(Fonts.num(11, weight: .medium)).opacity(0.7)
            }
            .foregroundStyle(on ? Color.white : Ink.soft)
            .padding(.horizontal, 11).frame(minHeight: 34)
            .background(on ? Ink.cinnabar : Ink.line.opacity(0.6), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(t)，\(n) 本")
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: 行

    /// 书目缩略图 48×72 点:按三倍屏解到 240 像素长边就够(走查 P-9)。
    static let thumbPixel: CGFloat = 240

    private func thumb(_ img: UIImage?, title: String, theme: BookTheme) -> some View {
        CoverView(title: title, image: img, theme: theme)
            .frame(width: 48, height: 72).clipShape(RoundedRectangle(cornerRadius: 4))
            .shadow(color: .black.opacity(0.12), radius: 3, y: 1.5)
    }

    private func officialRow(_ b: BookInfo) -> some View {
        HStack(spacing: 14) {
            thumb(ArtStore.shared.image(b, .cover, maxPixel: Self.thumbPixel), title: b.title, theme: b.theme)
            VStack(alignment: .leading, spacing: 4) {
                Text(b.title).font(Fonts.song(18, bold: true)).lineLimit(2)
                Text("\(b.sizeLabel) · \(b.chars >= 10000 ? Fmt.charsText(b.chars) : "\(b.chars) 字") · \(ByteCountFormatter.string(fromByteCount: Int64(b.totalBytes), countStyle: .file))")
                    .font(Fonts.sys(12)).foregroundStyle(Ink.soft)
                if !b.brief.isEmpty { Text(b.brief).font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(2) }
                if let has = layersLine(b) { Text(has).font(Fonts.sys(11)).foregroundStyle(Ink.faint).lineLimit(1) }
                if let d = b.disclaimers?.first {
                    Label(d, systemImage: "info.circle").font(Fonts.sys(11)).foregroundStyle(Ink.faint).lineLimit(1).labelStyle(.titleAndIcon)
                }
            }
            Spacer()
            if library.shelf.contains(b.id) {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(b.theme.accentColor).font(Fonts.sys(22))
                    .accessibilityLabel("已在书桌上")
            } else if let p = library.progress[b.id] {
                // 走查 U-12:百分比 + 细进度条 + 取消(此前只有一个转圈,看不出下到哪、也停不下来)
                VStack(alignment: .trailing, spacing: 5) {
                    Text("\(Int(p * 100))%").font(Fonts.num(12.5, weight: .semibold)).foregroundStyle(Ink.soft)
                    ProgressView(value: p).progressViewStyle(.linear).tint(b.theme.accentColor).frame(width: 66)
                    Button("取消") { library.cancel(b.id) }
                        .buttonStyle(.bordered).tint(Ink.soft).controlSize(.small)
                }
                .accessibilityElement(children: .contain)
                .accessibilityLabel("正在下载，\(Int(p * 100))%")
            } else if library.failed.contains(b.id) {
                VStack(alignment: .trailing, spacing: 4) {
                    Button("重试") { Task { await library.add(b) } }
                        .buttonStyle(.bordered).tint(b.theme.accentColor).controlSize(.small)
                    Text(library.failedWhy[b.id] ?? "没下下来").font(Fonts.sys(11)).foregroundStyle(Ink.cinnabar)
                }
            } else {
                Button("放上书桌") { Task { await library.add(b) } }
                    .buttonStyle(.borderedProminent).tint(b.theme.accentColor).controlSize(.small)
            }
        }
        .padding(.vertical, 6)
    }

    /// 这本书有什么:译注 / 详注 / 白话各几章(没有的不写;每章都有的只写名字)。
    private func layersLine(_ b: BookInfo) -> String? {
        var p: [String] = []
        let n = b.chapters
        let say: (String, Int) -> String = { name, k in k >= n ? name : "\(name) \(k) \(b.unit)" }
        if let l = b.layers {
            if l.trans > 0 || l.notes > 0 { p.append(say("译注", max(l.trans, l.notes))) }
            if l.xiang > 0 { p.append(say("详注", l.xiang)) }
        }
        if let bh = b.baihua {
            p.append(bh.subs.map { s in (bh.essays ?? 0) > 0 ? "白话 \(bh.essays!) \(b.unit) + \(s) 篇" : "白话 \(s) 篇" } ?? say("白话", bh.chapters))
            if (bh.figsDone ?? 0) > 0 { p.append("图解 \(bh.figsDone!)") }
        }
        return p.isEmpty ? nil : p.joined(separator: " · ")
    }

    private func meta(_ kind: String, _ chapters: Int?, _ unit: String?, _ bytes: Int?) -> String {
        var p = [kind]
        if let c = chapters { p.append("\(c) \(unit ?? "章")") }
        if let b = bytes, b > 0 { p.append(ByteCountFormatter.string(fromByteCount: Int64(b), countStyle: .file)) }
        return p.joined(separator: " · ")
    }

    private func shelfRow(_ it: ShelfItem) -> some View {
        let local = store.info(it.id)
        let accent = it.accent.accentColor
        let read = ShelfReadLine.text(it.id, library: library)
        return HStack(spacing: 14) {
            ShelfThumb(item: it, image: shelf.cover(it))
            VStack(alignment: .leading, spacing: 4) {
                Text(it.title).font(Fonts.song(17, bold: true)).lineLimit(2)
                Text(meta(it.kindLabel, it.chapters, it.unit, it.bytes)).font(Fonts.sys(12)).foregroundStyle(Ink.soft)
                if let s = it.summary ?? it.subtitle { Text(s).font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(2) }
                if let read { Text(read).font(Fonts.sys(11.5, weight: .semibold)).foregroundStyle(accent) }
                if let e = shelf.failed[it.id] { Text(e).font(Fonts.sys(11)).foregroundStyle(Ink.cinnabar).lineLimit(2) }
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isButton)
            .accessibilityHint("看这本书的简介")
            .accessibilityAction { preview = it }
            Spacer(minLength: 6)
            if let p = shelf.progress[it.id] {
                ZStack {
                    ProgressView(value: p).progressViewStyle(.circular).tint(accent)
                    if p > 0 { Text("\(Int(p * 100))").font(Fonts.num(9, weight: .bold)).foregroundStyle(Ink.soft) }
                }
                .accessibilityLabel("正在下载，\(Int(p * 100))%")
            } else if let local, shelf.updateAvailable(it.id) {
                VStack(alignment: .trailing, spacing: 3) {
                    Button("更新") { shelf.download(it) }.buttonStyle(.borderedProminent).tint(accent).controlSize(.small)
                    Text("有第 \(it.revision) 版（本机第 \(local.revision ?? 0) 版）").font(Fonts.sys(10.5)).foregroundStyle(Ink.faint)
                }
            } else if local != nil, library.shelf.contains(it.id) {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(accent).font(Fonts.sys(22)).accessibilityLabel("已在书桌上")
            } else if local != nil {
                Button("放上书桌") { library.putOnShelf(it.id) }.buttonStyle(.borderedProminent).tint(accent).controlSize(.small)
            } else {
                Button(shelf.failed[it.id] == nil ? "加到书桌" : "重试") { shelf.download(it) }
                    .buttonStyle(.borderedProminent).tint(accent).controlSize(.small)
            }
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
        .onTapGesture { preview = it }
    }

    private func mineRow(_ b: BookInfo) -> some View {
        HStack(spacing: 14) {
            thumb(ArtStore.shared.image(b, .cover, maxPixel: Self.thumbPixel), title: b.title, theme: b.theme)
            VStack(alignment: .leading, spacing: 4) {
                Text(b.title).font(Fonts.song(17, bold: true)).lineLimit(2)
                Text(meta(b.kindLabel, b.chapters, b.unit, DeskbookStore.shared.record(b.id)?.fileBytes) + " · 第 \(b.revision ?? 1) 版").font(Fonts.sys(12)).foregroundStyle(Ink.soft)
                if !b.brief.isEmpty { Text(b.brief).font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(2) }
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { onHome(b) }
            Spacer(minLength: 6)
            if library.shelf.contains(b.id) {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(b.theme.accentColor).font(Fonts.sys(22)).accessibilityLabel("已在书桌上")
            } else {
                Button("放上书桌") { library.putOnShelf(b.id) }.buttonStyle(.borderedProminent).tint(b.theme.accentColor).controlSize(.small)
            }
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
        .onTapGesture { onHome(b) }
    }
}
