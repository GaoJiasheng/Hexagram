import SwiftUI

/// 我的书房:上半是自己挑的书读到哪里、还剩多少,下半是读了多久(原统计页并进来,见 ReadTimeSection)。一级导航的第三项。
/// 版式与网站 /shufang 同一套(纸、墨、一点朱:不用卡片、不弹窗、不催、不排名),规则见 Model/StudyProgress.swift。
struct ShufangScreen: View {
    /// 打开就落到「读了多久」(首页「本周目标」卡点进来)。
    var atTime = false
    @State private var open: String?
    @State private var picking = false
    private var library: Library { .shared }

    var body: some View {
        let _ = Stats.shared.rev
        let items = StudyShelf.books().map { ($0, StudyShelf.progress($0)) }
        let f = StudyShelf.overall(items.map(\.1))
        GeometryReader { geo in
        let w = min(geo.size.width - (geo.size.width > 700 ? 80 : 48), 780)
        ScrollViewReader { proxy in
        ScrollView {
            VStack(spacing: 0) {
                VStack(spacing: 0) {
                InkRing(f: f, empty: items.isEmpty).padding(.top, 26)
                summary(items, f).padding(.top, 20)
                if !items.isEmpty {
                    LazyVStack(spacing: 0) {
                        Rectangle().fill(Ink.line).frame(height: 1)
                        ForEach(items, id: \.0.id) { b, p in row(b, p) }
                    }
                    .padding(.top, 38)
                }
                Button { picking = true } label: {
                    Text(items.isEmpty ? "挑书" : "调整书单").font(Fonts.sys(15)).kerning(1).foregroundStyle(Ink.soft)
                        .frame(minWidth: 120, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .padding(.top, 18)
                }
                ReadTimeSection(width: w).padding(.top, 30).id("time")
                foot.padding(.top, 30)
            }
            .frame(width: w)
            .padding(.bottom, 44)
            .frame(maxWidth: .infinity)
        }
        .onChange(of: DeskNav.shared.timeTick) { withAnimation { proxy.scrollTo("time", anchor: .top) } }
        .task {
            guard atTime || DeskNav.shared.takeTime() else { return }
            try? await Task.sleep(nanoseconds: 350_000_000)
            proxy.scrollTo("time", anchor: .top)
        }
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

    @ViewBuilder private func summary(_ items: [(BookInfo, StudyShelf.Progress)], _ f: Double) -> some View {
        if items.isEmpty {
            VStack(spacing: 10) {
                Text("书单还空着").font(Fonts.sys(16)).foregroundStyle(Ink.soft)
                Text("把打算读的书放进来，这里就会记下每一本读到哪里。没放进来的书不统计。")
                    .font(Fonts.sys(15)).lineSpacing(6).foregroundStyle(Ink.soft).multilineTextAlignment(.center)
                    .frame(maxWidth: 380)
            }
        } else {
            let done = items.filter(\.1.finished).count
            VStack(spacing: 4) {
                Text("书单 \(items.count) 部" + (done > 0 ? "，读完 \(done) 部" : "") + "，合计 \(StudyRules.percent(f))")
                    .font(Fonts.sys(15)).foregroundStyle(Ink.soft).multilineTextAlignment(.center)
                if let n = StudyShelf.next(items) {
                    Button { go(n.book, n.no) } label: {
                        HStack(spacing: 10) {
                            Text("接着读").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                            Text("\(n.book.title) · \(label(n.book, n.no))").font(Fonts.song(18)).foregroundStyle(Ink.text).lineLimit(1)
                            Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .medium)).foregroundStyle(Ink.faint)
                        }
                        .frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    /// 以篇、卦、回计的报题名(庄子几部分各自编号,报「第 22 篇」对不上格子),以章计的「第 N 章」。
    private func label(_ b: BookInfo, _ no: Int) -> String {
        if let h = PackSummaries.shared.titled(b)?.head(no), h.text || b.unit != "章", !h.title.isEmpty { return h.title }
        return "第 \(no) \(b.unit)"
    }

    private func row(_ b: BookInfo, _ p: StudyShelf.Progress) -> some View {
        let on = open == b.id
        return VStack(alignment: .leading, spacing: 0) {
            Button { withAnimation(.easeInOut(duration: 0.22)) { open = on ? nil : b.id } } label: {
                VStack(alignment: .leading, spacing: 11) {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text(b.title).font(Fonts.song(20)).foregroundStyle(Ink.text)
                        if p.finished {
                            Text("毕").font(Fonts.song(13, grow: Fonts.growGrid)).foregroundStyle(.white)
                                .frame(width: 21, height: 21).background(Ink.cinnabar, in: RoundedRectangle(cornerRadius: 3))
                        }
                        Spacer(minLength: 8)
                        Text("\(p.done) / \(p.cells.count) \(StudyShelf.unit(b))").font(Fonts.num(13, weight: .regular)).foregroundStyle(Ink.soft)
                    }
                    ChapterStrip(cells: p.cells.map(\.v))
                }
                .padding(.vertical, 18)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(b.title)，读过 \(p.done) \(StudyShelf.unit(b))，共 \(p.cells.count) \(StudyShelf.unit(b))" + (p.finished ? "，读毕" : ""))
            .accessibilityHint(on ? "收起" : "展开，逐\(StudyShelf.unit(b))标记")
            .accessibilityAddTraits(.isButton)
            if on { chapters(b, p).padding(.bottom, 20) }
            Rectangle().fill(Ink.line).frame(height: 1)
        }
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
                        .accessibilityLabel(label(b, c.no))
                        .accessibilityValue(read ? "读过" : "没读")
                    }
                }
            }
            Button { go(b, nil) } label: {
                Text("去这本书 ›").font(Fonts.sys(14)).foregroundStyle(Ink.soft).frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }

    private var foot: some View {
        let hs = HighlightStore.shared.items.filter { !$0.deleted }
        return VStack(spacing: 10) {
            HStack(spacing: 24) {
                Button { DeskNav.shared.openWengu(.notes) } label: { Text("划线 \(hs.count) ›") }
                Button { DeskNav.shared.openWengu(.notes) } label: { Text("批注 \(hs.filter(\.hasNote).count) ›") }
            }
            .buttonStyle(.plain)
            .font(Fonts.sys(14)).foregroundStyle(Ink.soft)
            .frame(minHeight: 44)
            Text("一章停够了时间、又读到了末尾，就算读过；算错了，点开那本书可以自己改。" + (AccountStore.shared.user == nil ? "现在只记在这台设备上，登录后跟着账号走。" : "书单和读过的章跟着账号走。"))
                .font(Fonts.sys(13)).lineSpacing(5).foregroundStyle(Ink.faint).multilineTextAlignment(.center).frame(maxWidth: 420)
        }
    }

    /// 打开书:回到书桌那一项,再走书桌自己的打开方式(没下载的先到书的首页)。
    private func go(_ b: BookInfo, _ no: Int?) {
        DeskNav.shared.open(.desk)
        ImportCenter.shared.openRequest = .init(id: b.id, ch: no, home: no == nil || !library.isDownloaded(b))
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

/// 一章一格的细条;一行放不下就折行。
struct ChapterStrip: View {
    let cells: [Double]
    var body: some View {
        Strip(count: cells.count) {
            ForEach(Array(cells.enumerated()), id: \.offset) { _, v in
                RoundedRectangle(cornerRadius: 1).fill(v >= 1 ? Ink.text.opacity(0.82) : Ink.line)
                    .overlay(alignment: .leading) {
                        if v > 0 && v < 1 { GeometryReader { g in RoundedRectangle(cornerRadius: 1).fill(Ink.soft).frame(width: g.size.width * v) } }
                    }
            }
        }
        .accessibilityHidden(true)
    }

    /// 各格等宽铺满一行,最窄 6 点。
    private struct Strip: Layout {
        let count: Int
        let gap: CGFloat = 2, rowGap: CGFloat = 3, h: CGFloat = 5
        private func columns(_ w: CGFloat) -> Int { max(1, min(max(count, 1), Int((w + gap) / (6 + gap)))) }
        func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
            let w = proposal.width ?? 300
            let rows = (count + columns(w) - 1) / columns(w)
            return CGSize(width: w, height: max(0, CGFloat(rows) * (h + rowGap) - rowGap))
        }
        func placeSubviews(in r: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
            let n = columns(r.width)
            let w = (r.width - gap * CGFloat(n - 1)) / CGFloat(n)
            for (i, s) in subviews.enumerated() {
                s.place(at: CGPoint(x: r.minX + CGFloat(i % n) * (w + gap), y: r.minY + CGFloat(i / n) * (h + rowGap)), proposal: ProposedViewSize(width: w, height: h))
            }
        }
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
                    Text((items.isEmpty ? "书单还空着" : "书单 \(items.count) 部 · 读了 \(StudyRules.percent(f))") + " · 本周 \(Fmt.dur(Stats.shared.thisWeekSec))").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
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
