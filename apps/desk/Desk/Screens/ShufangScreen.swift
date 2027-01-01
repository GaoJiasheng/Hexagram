import SwiftUI

/// 我的书房。一级导航的第三项。与网站 /shufang(观象 App 同)是同一间:一幅按钟点换天光的书斋、头像与名字、接着读、案头一句、
/// 一架线装书、读了多久(ReadTimeSection)、收藏划线与批注的笺。不弹窗、不催、不排名。规则见 Model/StudyProgress.swift。
struct ShufangScreen: View {
    /// 打开就落到「读了多久」(首页「本周目标」卡点进来)。
    var atTime = false
    @State private var open: String?
    @State private var picking = false
    @State private var allKept = false

    var body: some View {
        let _ = Stats.shared.rev
        let items = StudyShelf.books().map { ($0, StudyShelf.progress($0)) }
        GeometryReader { geo in
        let wide = geo.size.width > 700
        let w = min(geo.size.width - (wide ? 80 : 40), 920)
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 0) {
                    SceneHead(items: items, width: w, wide: wide)
                    if let n = StudyShelf.next(items) { nextCard(n, items).padding(.top, 26) }
                    deskLine.padding(.top, 26)
                    shelf(items, w, wide).padding(.top, 34).id("shelf")
                }
                ReadTimeSection(width: w).padding(.top, 46).id("time")
                kept(w).padding(.top, 46)
                foot.frame(maxWidth: .infinity).padding(.top, 34)
            }
            .frame(width: w)
            .padding(.top, 14).padding(.bottom, 44)
            .frame(maxWidth: .infinity)
        }
        .onChange(of: DeskNav.shared.timeTick) { withAnimation { proxy.scrollTo("time", anchor: .top) } }
        .task {
            guard atTime || DeskNav.shared.takeTime() else { return }
            try? await Task.sleep(nanoseconds: 350_000_000)
            proxy.scrollTo("time", anchor: .top)
        }
        #if DEBUG
        // 调试:DESK_SHUFANG_AT=shelf|time|kept 直接落到那一段(截图用)
        .task {
            guard let a = ProcessInfo.processInfo.environment["DESK_SHUFANG_AT"] else { return }
            try? await Task.sleep(nanoseconds: 2_500_000_000)
            proxy.scrollTo(a, anchor: .top)
        }
        #endif
        }
        }
        .background(Ink.paper.ignoresSafeArea())
        .navigationTitle("我的书房").navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $picking) { ShufangPicker() }
        #if DEBUG
        .task {
            if let b = ProcessInfo.processInfo.environment["DESK_SHUFANG_OPEN"] { open = b }
            if ProcessInfo.processInfo.environment["DESK_SHUFANG_PICK"] == "1" { try? await Task.sleep(nanoseconds: 700_000_000); picking = true }
        }
        #endif
    }

    // MARK: 接着读

    private func nextCard(_ n: (book: BookInfo, no: Int), _ items: [(BookInfo, StudyShelf.Progress)]) -> some View {
        let p = items.first { $0.0.id == n.book.id }!.1
        let f = p.chars > 0 ? p.read / Double(p.chars) : 0
        let at = [p.cells.count > 1 ? Self.label(n.book, n.no) : "", f > 0 ? "已读 \(StudyRules.percent(f))" : "初展卷"].filter { !$0.isEmpty }.joined(separator: " · ")
        return Button { Self.go(n.book, n.no) } label: {
            HStack(spacing: 20) {
                ThreadCover(book: n.book, width: 74, f: f)
                VStack(alignment: .leading, spacing: 5) {
                    Text("接着读").font(Fonts.sys(13)).kerning(1.5).foregroundStyle(Ink.cinnabar)
                    Text(n.book.title).font(Fonts.song(22)).foregroundStyle(Ink.text).lineLimit(2)
                    Text(at).font(Fonts.sys(14)).foregroundStyle(Ink.soft).lineLimit(2)
                    ReadBar(f: f, color: n.book.theme.accentColor).frame(maxWidth: 420).padding(.top, 5)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(15, weight: .medium)).foregroundStyle(Ink.faint)
            }
            .padding(.vertical, 16).padding(.leading, 16).padding(.trailing, 20)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }

    // MARK: 案头一句

    @ViewBuilder private var deskLine: some View {
        if let m = StudyShelf.lineOfDay(StudyShelf.quotes, on: { RecStore.list.isOn($0) }), let at = StudyShelf.locate(m.corpus, m.slug, m.ch) {
            Button { Self.go(at.book, at.no) } label: {
                VStack(spacing: 8) {
                    Text(m.q).font(Fonts.song(19)).kerning(1).lineSpacing(8).foregroundStyle(Ink.text).multilineTextAlignment(.center)
                    Text(m.label).font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                }
                .frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .combine)
        }
    }

    // MARK: 书架

    private static let starters = ["tangshi:tangshi300", "ru:lunyu", "dao:daodejing", "yijing:hexagrams"]
    /// 书架空着时先摆几本给人挑:读过的在前,再补四本。
    private var offers: [BookInfo] {
        let seen = Stats.shared.perBookDay.mapValues { $0.values.reduce(0) { $0 + $1.sec } }.filter { $0.value > 0 }.sorted { ($0.value, $1.key) > ($1.value, $0.key) }.map(\.key)
        var out: [BookInfo] = []
        for id in seen + Self.starters.compactMap({ StudyShelf.bookOfKey[$0] }) {
            if let b = Library.shared.book(id), StudyShelf.canList(b), !out.contains(where: { $0.id == id }) { out.append(b) }
        }
        return Array(out.prefix(6))
    }

    private func shelf(_ items: [(BookInfo, StudyShelf.Progress)], _ w: CGFloat, _ wide: Bool) -> some View {
        let n = wide ? max(4, Int(w / 140)) : 3
        let cell = w / CGFloat(n), pad: CGFloat = wide ? 17 : 11
        let cover = cell - pad * 2
        let list: [(book: BookInfo, p: StudyShelf.Progress?)] = items.isEmpty ? offers.map { ($0, nil) } : items.map { ($0.0, $0.1) }
        let rows = stride(from: 0, to: list.count, by: n).map { Array(list[$0..<min($0 + n, list.count)]) }
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(items.isEmpty ? "先放几本" : "书架").font(Fonts.song(20)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                Spacer(minLength: 12)
                Button(items.isEmpty ? "自己挑书" : "调整书单") { picking = true }
                    .font(Fonts.sys(15)).foregroundStyle(Ink.soft).buttonStyle(.plain).frame(minHeight: 44)
            }
            ForEach(rows, id: \.first!.book.id) { row in
                ZStack(alignment: .topLeading) {
                    // 搁板:书立在上面
                    LinearGradient(colors: [Color(UIColor.pair("#A98158", "#5D4631")), Color(UIColor.pair("#8A6440", "#473524")), Color(UIColor.pair("#6D4C2F", "#33261A"))], startPoint: .top, endPoint: .bottom)
                        .frame(width: w, height: 9).offset(y: 18 + cover * ThreadCover.ratio + 1)
                    HStack(alignment: .top, spacing: 0) {
                        ForEach(row, id: \.book.id) { it in volume(it.book, it.p, cover).frame(width: cell) }
                    }
                }
                if let it = row.first(where: { $0.book.id == open }), let p = it.p {
                    chapters(it.book, p).padding(.horizontal, 18).padding(.vertical, 12)
                        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12)).padding(.bottom, 14)
                }
            }
        }
    }

    private func volume(_ b: BookInfo, _ p: StudyShelf.Progress?, _ cover: CGFloat) -> some View {
        let on = open == b.id
        let f = p.map { $0.chars > 0 ? $0.read / Double($0.chars) : 0 } ?? 0
        return Button {
            if p == nil { withAnimation { StudyShelf.set(b, true) } }
            else { withAnimation(.easeInOut(duration: 0.22)) { open = on ? nil : b.id } }
        } label: {
            VStack(spacing: 0) {
                ThreadCover(book: b, width: cover, f: f, finished: p?.finished ?? false)
                    .opacity(p == nil ? 0.75 : 1)
                    .offset(y: on ? -7 : 0)
                    .padding(.top, 18).padding(.bottom, 20)
                Text(b.title).font(Fonts.song(16)).foregroundStyle(on ? Ink.cinnabar : Ink.text).multilineTextAlignment(.center).lineLimit(2)
                if p != nil {
                    Text(StudyRules.percent(f)).font(Fonts.num(16, weight: .regular)).foregroundStyle(Ink.text).lineLimit(1).padding(.top, 5)
                    ReadBar(f: f, color: b.theme.accentColor).frame(width: cover).padding(.top, 6).padding(.bottom, 4)
                }
                Text(p.map { "\($0.done) / \($0.cells.count) \(StudyShelf.unit(b))" } ?? "＋ 放上架")
                    .font(Fonts.num(13, weight: .regular)).foregroundStyle(p == nil ? Ink.cinnabar : Ink.soft).lineLimit(1).padding(.top, 3)
            }
            .padding(.horizontal, 4).padding(.bottom, 18)
            .frame(maxWidth: .infinity).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(p.map { "\(b.title)，读了 \(StudyRules.percent(f))，\($0.done) \(StudyShelf.unit(b))，共 \($0.cells.count) \(StudyShelf.unit(b))" + ($0.finished ? "，读毕" : "") } ?? "把《\(b.title)》放上书架")
        .accessibilityHint(p == nil ? "" : on ? "收起" : "展开，逐\(StudyShelf.unit(b))标记")
        .accessibilityAddTraits(.isButton)
    }

    /// 以篇、卦、回计的报题名(庄子几部分各自编号,报「第 22 篇」对不上格子),以章计的「第 N 章」。
    static func label(_ b: BookInfo, _ no: Int) -> String {
        if let h = PackSummaries.shared.titled(b)?.head(no), h.text || b.unit != "章", !h.title.isEmpty { return h.title }
        return "第 \(no) \(b.unit)"
    }

    private func chapters(_ b: BookInfo, _ p: StudyShelf.Progress) -> some View {
        let all = p.cells.allSatisfy { $0.v >= 1 }
        // 几段拼成的书(庄子、周易)按书桌目录的分部分开排
        let groups: [(String, [StudyShelf.Cell])] = Set(p.cells.map(\.src.slug)).count > 1 && !b.parts.isEmpty
            ? b.parts.map { part in (part.title, p.cells.filter { $0.no >= part.from && $0.no <= part.to }) }.filter { !$0.1.isEmpty }
            : [("", p.cells)]
        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text("点一格，标成读过；再点一下划掉。").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                Spacer(minLength: 8)
                Button(all ? "全部划掉" : "全部标成读过") { StudyShelf.mark(p.cells, read: !all) }
                    .font(Fonts.sys(13, weight: .medium)).foregroundStyle(Ink.text).buttonStyle(.plain)
                    .frame(minHeight: 40)
            }
            ForEach(groups, id: \.0) { title, cells in
                if !title.isEmpty { Text(title).font(Fonts.song(15)).foregroundStyle(Ink.soft) }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 42, maximum: 64), spacing: 6)], spacing: 6) {
                    ForEach(cells) { c in
                        let read = c.v >= 1
                        Button { StudyShelf.mark([c], read: !read); UISelectionFeedbackGenerator().selectionChanged() } label: {
                            Text("\(c.src.ch)").font(Fonts.num(13, weight: .regular, grow: Fonts.growGrid))
                                .foregroundStyle(read ? Ink.paper : Ink.soft)
                                .frame(maxWidth: .infinity, minHeight: 40)
                                .background(read ? Ink.text.opacity(0.82) : .clear, in: RoundedRectangle(cornerRadius: 4))
                                .overlay { if !read { RoundedRectangle(cornerRadius: 4).stroke(Ink.line, lineWidth: 1) } }
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(Self.label(b, c.no))
                        .accessibilityValue(read ? "读过" : "没读")
                    }
                }
            }
            Button { Self.go(b, nil) } label: {
                Text("去这本书 ›").font(Fonts.sys(14)).foregroundStyle(Ink.soft).frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: 笺:收藏、划线与批注

    private struct Slip: Identifiable { var id: String; var kind: String; var at: Date; var text: String; var sub: String; var book: BookInfo; var no: Int; var seg: Int? }

    /// 书桌的划线批注,加上网站、观象 App 上的收藏与批注,新的在前。
    private func slips() -> [Slip] {
        var out: [Slip] = []
        for h in HighlightStore.shared.items where !h.deleted {
            guard let b = Library.shared.book(h.book) else { continue }
            let note = h.hasNote ? h.note! : ""
            out.append(Slip(id: h.id, kind: note.isEmpty ? "划线" : "批注", at: h.at, text: note.isEmpty ? h.text : note, sub: note.isEmpty ? "" : h.text, book: b, no: h.no, seg: h.isBaihua ? nil : h.seg))
        }
        for (id, r) in KeptStore.shared.items {
            guard let at = StudyShelf.locate(r.corpus, r.slug, r.ch) else { continue }
            let text = r.note ? r.text : r.snippet
            out.append(Slip(id: id, kind: r.note ? "批注" : "收藏", at: r.at, text: text.isEmpty ? Self.label(at.book, at.no) : text, sub: r.note ? r.snippet : "", book: at.book, no: at.no, seg: r.seg))
        }
        return out.sorted { ($0.at, $0.id) > ($1.at, $1.id) }
    }

    @ViewBuilder private func kept(_ w: CGFloat) -> some View {
        let all = slips()
        if !all.isEmpty {
            VStack(alignment: .leading, spacing: 14) {
                Text("收藏 · 划线 · 批注").font(Fonts.song(20)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 260), spacing: 12, alignment: .top)], spacing: 12) {
                    ForEach(allKept ? all : Array(all.prefix(6))) { slip($0) }
                }
                if all.count > 6 {
                    Button(allKept ? "收起" : "看全部 \(all.count) 条") { withAnimation { allKept.toggle() } }
                        .font(Fonts.sys(14)).foregroundStyle(Ink.soft).buttonStyle(.plain).frame(minHeight: 44)
                }
            }
            .id("kept")
        }
    }

    private func slip(_ s: Slip) -> some View {
        let place = Self.label(s.book, s.no)
        let meta = [s.kind, s.book.title, s.text == place ? "" : place].filter { !$0.isEmpty }.joined(separator: " · ")
        return Button { Self.go(s.book, s.no, s.seg) } label: {
            VStack(alignment: .leading, spacing: 10) {
                Text(s.text).font(Fonts.song(16)).lineSpacing(7).foregroundStyle(Ink.text).lineLimit(4)
                Spacer(minLength: 0)
                Text(meta + (s.sub.isEmpty ? "" : " · 「\(s.sub)」")).font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(2)
            }
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 18).padding(.top, 16).padding(.bottom, 13)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background(s.book.theme.accentColor.opacity(0.1), in: RoundedRectangle(cornerRadius: 6))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }

    private var foot: some View {
        let hs = HighlightStore.shared.items.filter { !$0.deleted }
        return VStack(spacing: 10) {
            Rectangle().fill(Ink.line).frame(height: 1)
            HStack(spacing: 24) {
                Button { DeskNav.shared.openWengu(.notes) } label: { Text("划线 \(hs.count) ›") }
                Button { DeskNav.shared.openWengu(.notes) } label: { Text("批注 \(hs.filter(\.hasNote).count) ›") }
            }
            .buttonStyle(.plain)
            .font(Fonts.sys(14)).foregroundStyle(Ink.soft)
            .frame(minHeight: 44)
            Text("一章停够了时间、又读到了末尾，就算读过；算错了，点开那本书可以自己改。" + (AccountStore.shared.user == nil ? "现在只记在这台设备上，登录后跟着账号走。" : "书单、读过的章和划线跟着账号走，网站与观象 App 上是同一份。"))
                .font(Fonts.sys(13)).lineSpacing(5).foregroundStyle(Ink.faint).multilineTextAlignment(.center).frame(maxWidth: 420)
        }
    }

    /// 打开书:回到书桌那一项,再走书桌自己的打开方式(没下载的先到书的首页)。没指明段、而上次正读到这一章:落回那一段。
    static func go(_ b: BookInfo, _ no: Int?, _ seg: Int? = nil) {
        DeskNav.shared.open(.desk)
        let last = ProgressStore.shared.pos[b.id]
        let s = seg ?? (last?.ch == no ? last?.seg : nil)
        ImportCenter.shared.openRequest = .init(id: b.id, ch: no, seg: s, home: no == nil || !Library.shared.isDownloaded(b))
    }
}

/// 页头:一幅书斋按钟点换天光,头像与名字压在下缘。
private struct SceneHead: View {
    let items: [(BookInfo, StudyShelf.Progress)]
    let width: CGFloat
    let wide: Bool
    @Environment(\.colorScheme) private var scheme

    private var sum: String {
        guard !items.isEmpty else { return "把打算读的书放上架，这里就会记下每一本读到哪里。没放进来的不统计。" }
        let done = items.filter(\.1.finished).count
        return "架上 \(items.count) 部" + (done > 0 ? "，读完 \(done) 部" : "")
    }

    var body: some View {
        let user = AccountStore.shared.user
        let h = width / (wide ? 2.2 : 1.6), a: CGFloat = wide ? 76 : 64
        VStack(alignment: .leading, spacing: 0) {
            TimelineView(.everyMinute) { t in
                let key = ShufangArt.scene(hour: Calendar.current.component(.hour, from: t.date), dark: scheme == .dark)
                Color.clear.overlay { if let i = ShufangArt.image("shufang-\(key)") { Image(uiImage: i).resizable().scaledToFill() } }
                    .accessibilityElement().accessibilityLabel(ShufangArt.sceneAlt[key]!).accessibilityAddTraits(.isImage)
            }
            .frame(width: width, height: h).clipShape(RoundedRectangle(cornerRadius: 12))
            HStack(alignment: .top, spacing: 16) {
                if let user {
                    AvatarView(user: user, size: a).padding(4).background(Ink.paper, in: Circle()).padding(.top, -38).accessibilityHidden(true)
                }
                VStack(alignment: .leading, spacing: 5) {
                    Text(user.map { "\($0.displayName)的书房" } ?? "我的书房").font(Fonts.song(wide ? 27 : 23)).kerning(1.5).foregroundStyle(Ink.text).lineLimit(2).accessibilityAddTraits(.isHeader)
                    Text(sum).font(Fonts.sys(15)).lineSpacing(4).foregroundStyle(Ink.soft)
                }
                .padding(.top, 16)
            }
            .padding(.horizontal, wide ? 20 : 6)
            if !items.isEmpty { total.padding(.horizontal, wide ? 20 : 6).padding(.top, 20) }
        }
    }

    /// 合计读了多少:一个大数、一道进度条。
    private var total: some View {
        let f = StudyShelf.overall(items.map(\.1))
        return HStack(spacing: 18) {
            Text(StudyRules.percent(f)).font(Fonts.num(wide ? 42 : 36, weight: .regular)).foregroundStyle(Ink.text).lineLimit(1).fixedSize()
            VStack(alignment: .leading, spacing: 8) {
                Text("合计" + (f > 0 ? "读了\(StudyRules.cheng(f))" : "还没翻开")).font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                ReadBar(f: f, color: Ink.text, height: 8)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("架上的书合计读了 \(StudyRules.percent(f))")
    }
}

/// 进度条:总的一条用墨,一本书用它自己的颜色;读了一点就看得见一点。
private struct ReadBar: View {
    let f: Double
    let color: Color
    var height: CGFloat = 4
    var body: some View {
        GeometryReader { g in
            Capsule().fill(Ink.text.opacity(0.12))
            if f > 0 { Capsule().fill(color).frame(width: max(height, g.size.width * min(1, f))) }
        }
        .frame(height: height)
        .accessibilityHidden(true)
    }
}

/// 墨线圆环,中间一句成数。
struct InkRing: View {
    let f: Double
    var empty = false
    var size: CGFloat = 164
    var body: some View {
        ZStack {
            Circle().stroke(Ink.line, lineWidth: max(1.5, size * 0.011))
            if f > 0 { Circle().trim(from: 0, to: max(0.008, min(1, f))).stroke(Ink.text, style: StrokeStyle(lineWidth: max(2, size * 0.022), lineCap: .round)).rotationEffect(.degrees(-90)) }
            if !empty, size > 80 { Text(StudyRules.cheng(f)).font(Fonts.song(27, grow: Fonts.growGrid)).kerning(3).foregroundStyle(Ink.text) }
        }
        .frame(width: size, height: size)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(empty ? "书单还空着" : "合计读了 \(StudyRules.percent(f))")
    }
}

/// 挑书:按门类列,一本一个开关。
private struct ShufangPicker: View {
    @Environment(\.dismiss) private var dismiss
    private var books: [BookInfo] { (Library.shared.manifest?.books ?? []).filter(StudyShelf.canList) }

    var body: some View {
        let groups = Dictionary(grouping: books) { $0.category ?? "其他" }
        let order = (Library.shared.manifest?.categories ?? []) + ["其他"]
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    ForEach(order.filter { groups[$0] != nil }, id: \.self) { g in
                        Text(g).font(Fonts.song(15)).foregroundStyle(Ink.soft).padding(.top, 24).padding(.bottom, 2)
                            .accessibilityAddTraits(.isHeader)
                        ForEach(groups[g]!) { b in
                            Toggle(isOn: Binding(get: { StudyShelf.isOn(b) }, set: { StudyShelf.set(b, $0) })) {
                                Text(b.title).font(Fonts.song(17)).foregroundStyle(Ink.text)
                            }
                            .tint(Ink.cinnabar)
                            .padding(.vertical, 8).frame(minHeight: 48)
                            .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 1) }
                        }
                    }
                }
                .frame(maxWidth: 560).padding(.horizontal, 24).padding(.bottom, 32).frame(maxWidth: .infinity)
            }
            .background(Ink.paper.ignoresSafeArea())
            .navigationTitle("书单").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("好了") { dismiss() } } }
        }
        .tint(Ink.cinnabar)
    }
}

/// 账号页里进「我的书房」的一行。
struct ShufangLinkRow: View {
    var body: some View {
        let _ = Stats.shared.rev
        let items = StudyShelf.books().map(StudyShelf.progress)
        let f = StudyShelf.overall(items)
        NavigationLink { ShufangScreen() } label: {
            HStack(spacing: 14) {
                InkRing(f: f, empty: items.isEmpty, size: 40)
                VStack(alignment: .leading, spacing: 3) {
                    Text("我的书房").font(Fonts.sys(16, weight: .semibold)).foregroundStyle(Ink.text)
                    Text((items.isEmpty ? "书单还空着" : "架上 \(items.count) 部 · " + (f > 0 ? "读了 \(StudyRules.percent(f))" : "还没翻开")) + " · 本周 \(Fmt.dur(Stats.shared.thisWeekSec))").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(13, weight: .semibold)).foregroundStyle(Ink.faint)
            }
            .padding(16)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
        }
        .buttonStyle(.plain)
    }
}
