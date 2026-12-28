import SwiftUI

// 百家争鸣(规格 §6.22):同一个问题,几家各引自己的书说话;不评输赢。内容与网站同一份,出处换成书桌里的那一段,点了就去。

/// 各家的颜色:按出场次序取,一场之内分得清就行。
enum DebateTint {
    static let all: [Color] = [Color(UIColor.pair("#A8452F", "#E08A72")), Color(UIColor.pair("#2F5D7C", "#86B4D4")), Color(UIColor.pair("#5B7340", "#A6C284")),
                               Color(UIColor.pair("#8A6420", "#D8B068")), Color(UIColor.pair("#6E4A7E", "#BE9ACE")), Color(UIColor.pair("#3F6F6A", "#8CC0BA"))]
    static func of(_ i: Int) -> Color { all[((i % all.count) + all.count) % all.count] }
}

/// 一场争鸣的内容(书首页 / 阅读页的表单与争鸣页共用;滚动由外面给)。
struct DebateBody: View {
    let topic: CrossPack.Topic
    let accent: Color
    var jump: (StudyPack.Loc) -> Void
    @State private var detail: DebateDetail?
    @State private var missing = false
    @State private var essay = false
    private var library: Library { .shared }

    private func index(_ key: String) -> Int { topic.schools.firstIndex { $0.key == key } ?? 0 }
    private func label(_ key: String) -> String { topic.schools.first { $0.key == key }?.label ?? key }

    var body: some View {
        let _ = library.downloading.count
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 8) {
                Text(topic.intra == true ? "同门之争" : "百家争鸣").font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(accent)
                Text(topic.title).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                Text(topic.question).font(Fonts.song(18)).lineSpacing(5).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            }
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(topic.schools.enumerated()), id: \.offset) { i, s in
                    HStack(alignment: .firstTextBaseline, spacing: 9) {
                        Circle().fill(DebateTint.of(i)).frame(width: 9, height: 9).accessibilityHidden(true)
                        Text(s.label).font(Fonts.song(16, bold: true)).foregroundStyle(DebateTint.of(i))
                        if let t = s.stance { Text(t).font(Fonts.sys(14.5)).foregroundStyle(Ink.soft) }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            if let d = detail { content(d) }
            else if missing {
                VStack(alignment: .leading, spacing: 10) {
                    Text("这一场没取到\u{3002}检查一下网络\u{FF0C}再试一次\u{3002}").font(Fonts.sys(15)).foregroundStyle(Ink.soft)
                    Button("重试") { missing = false; Task { await load() } }.font(Fonts.sys(15, weight: .semibold)).foregroundStyle(accent).frame(minHeight: 44)
                }
            } else { ProgressView().frame(maxWidth: .infinity, minHeight: 160) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .task(id: topic.id) { await load() }
        .fullScreenCover(isPresented: $essay) { if let e = detail?.essay { DebateEssay(essay: e, topic: topic, accent: accent) } }
        #if DEBUG
        .onChange(of: detail == nil) { _, n in if !n, ProcessInfo.processInfo.environment["DESK_ESSAY"] == "1" { essay = true } }
        #endif
    }

    private func load() async {
        guard detail == nil else { return }
        if let d = await CrossStore.shared.detail(topic) { withAnimation(.easeOut(duration: 0.2)) { detail = d }; CrossStore.shared.markSeen(topic.id) } else { missing = true }
    }

    @ViewBuilder private func content(_ d: DebateDetail) -> some View {
        if !d.terms.isEmpty {
            VStack(alignment: .leading, spacing: 11) {
                small("先弄清这几个词")
                ForEach(d.terms, id: \.self) { t in
                    VStack(alignment: .leading, spacing: 3) {
                        Text(t.t).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                        Text(t.g).font(Fonts.sys(15)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .padding(15).frame(maxWidth: .infinity, alignment: .leading)
            .background(accent.opacity(0.055), in: RoundedRectangle(cornerRadius: 14))
        }
        ForEach(Array(d.rounds.enumerated()), id: \.offset) { _, r in
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 10) {
                    Text(r.phase).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                    Rectangle().fill(Ink.line).frame(height: 1)
                }
                .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
                ForEach(Array(r.turns.enumerated()), id: \.offset) { _, u in turn(u) }
            }
        }
        if !d.coda.isEmpty {
            VStack(alignment: .leading, spacing: 7) {
                small("说到最后")
                Text(d.coda).font(Fonts.song(17)).lineSpacing(6).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            }
        }
        if !d.guide.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                small("回头再看这一场")
                ForEach(d.guide, id: \.self) { Text(BHAttr.text($0, accent: accent)).font(Fonts.sys(16)).lineSpacing(6).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true) }
            }
        }
        if let e = d.essay {
            Button { essay = true } label: {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("细讲这一场").font(Fonts.sys(12.5, weight: .semibold)).opacity(0.85)
                        Text(e.title).font(Fonts.song(18, bold: true)).multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "arrow.right").font(Fonts.sys(15, weight: .bold))
                }
                .foregroundStyle(.white).padding(17).background(accent, in: RoundedRectangle(cornerRadius: 15))
            }
            .buttonStyle(.plain)
        }
    }

    private func small(_ s: String) -> some View { Text(s).font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent).accessibilityAddTraits(.isHeader) }

    /// 一人一次发言:谁(驳谁)、说什么、引的原话(点了去那一段)、这一句在做什么。
    private func turn(_ u: DebateDetail.Turn) -> some View {
        let c = DebateTint.of(index(u.school))
        return HStack(alignment: .top, spacing: 12) {
            RoundedRectangle(cornerRadius: 2).fill(c.opacity(0.75)).frame(width: 3.5)
            VStack(alignment: .leading, spacing: 9) {
                HStack(alignment: .firstTextBaseline, spacing: 7) {
                    Text(label(u.school)).font(Fonts.song(17, bold: true)).foregroundStyle(c)
                    if let r = u.rebut { Text("驳\(label(r))").font(Fonts.sys(12, weight: .medium)).foregroundStyle(DebateTint.of(index(r))) }
                }
                Text(u.point).font(Fonts.sys(16.5)).lineSpacing(5.5).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                if let g = u.gloss { Text(g).font(Fonts.sys(14.5)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                if let q = u.quote { quote(q, u, c) }
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .contain)
    }

    @ViewBuilder private func quote(_ q: String, _ u: DebateDetail.Turn, _ c: Color) -> some View {
        let local = u.at?.book.map { CrossBook.isLocal($0) } ?? false
        VStack(alignment: .leading, spacing: 5) {
            Text("\u{300C}" + q + "\u{300D}").font(Fonts.song(16.5)).lineSpacing(5).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 4) {
                Text(u.label ?? "").font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                Spacer(minLength: 6)
                if local, let at = u.at {
                    Button { jump(at) } label: {
                        HStack(spacing: 3) { Text("去读这一段"); Image(systemName: "arrow.right").font(Fonts.sys(10, weight: .bold)) }
                            .font(Fonts.sys(13, weight: .semibold)).foregroundStyle(c).frame(minHeight: 40).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            if !local, let id = u.at?.book, let b = CrossBook.info(id) { AddBookButton(book: b, accent: c, compact: true) }
        }
        .padding(.horizontal, 13).padding(.top, 11).padding(.bottom, local ? 3 : 11)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(c.opacity(0.06), in: RoundedRectangle(cornerRadius: 11))
    }
}

/// 细讲这一场:一篇长文(块同白话深读;这里只用争鸣长文里有的那几种)。
struct DebateEssay: View {
    let essay: BHChapter
    let topic: CrossPack.Topic
    let accent: Color
    @Environment(\.dismiss) private var dismiss
    @AppStorage(TextSize.key) private var textSize = TextSize.standard.rawValue

    var body: some View {
        GeometryReader { geo in
            let col = min(geo.size.width - 44, 660), fs = (geo.size.width > 600 ? 19 : 17) * TextSize.of(textSize).scale
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("百家争鸣 · " + topic.title).font(Fonts.sys(13, weight: .semibold)).foregroundStyle(accent)
                        Text(essay.title).font(Fonts.song(fs * 1.7, bold: true)).lineSpacing(5).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                        if let s = essay.subtitle { Text(s).font(Fonts.sys(fs * 0.9)).lineSpacing(4).foregroundStyle(Ink.soft) }
                    }
                    .padding(.top, 58)
                    ForEach(Array(essay.blocks.enumerated()), id: \.offset) { i, b in block(b, fs: fs, col: col).padding(.top, gap(b, i, fs)) }
                }
                .frame(width: col, alignment: .leading).padding(.bottom, 60).frame(maxWidth: .infinity)
            }
            .overlay(alignment: .topTrailing) { CloseDot { dismiss() }.padding(.trailing, 16).padding(.top, 6) }
        }
        .background(Ink.paper.ignoresSafeArea())
    }

    private func gap(_ b: BHBlock, _ i: Int, _ fs: CGFloat) -> CGFloat {
        if i == 0 { return 28 }
        switch b { case .h2: return fs * 2.3; case .fig, .pull, .callout: return fs * 1.5; case .quote: return fs * 1.2; case .refs: return fs * 2.4; default: return fs }
    }
    private func body(_ s: String, _ size: CGFloat, _ color: Color = Ink.text) -> some View {
        Text(BHAttr.text(s, accent: accent)).font(Fonts.sys(size)).lineSpacing(size * 0.6).foregroundStyle(color).fixedSize(horizontal: false, vertical: true).textSelection(.enabled)
    }

    @ViewBuilder private func block(_ b: BHBlock, fs: CGFloat, col: CGFloat) -> some View {
        switch b {
        case .lead(let x):
            HStack(alignment: .top, spacing: 14) {
                RoundedRectangle(cornerRadius: 2).fill(accent.opacity(0.7)).frame(width: 3)
                Text(BHAttr.text(x, accent: accent)).font(Fonts.song(fs * 1.06)).lineSpacing(fs * 0.7).foregroundStyle(Ink.text)
            }
            .fixedSize(horizontal: false, vertical: true)
        case .h2(let x), .h3(let x):
            Text(BHAttr.text(x, accent: accent)).font(Fonts.song(fs * 1.32, bold: true)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
        case .p(let x): body(x, fs)
        case .quote(let o, let tr):
            VStack(alignment: .leading, spacing: 9) {
                if let o { Text(o).font(Fonts.song(fs * 1.1)).lineSpacing(fs * 0.5).foregroundStyle(Ink.text) }
                if let tr { Text(BHAttr.text(tr, accent: accent)).font(Fonts.sys(fs * 0.87)).lineSpacing(fs * 0.36).foregroundStyle(Ink.soft) }
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(15).frame(maxWidth: .infinity, alignment: .leading).background(accent.opacity(0.055), in: RoundedRectangle(cornerRadius: 12))
        case .callout(_, let label, let items):
            VStack(alignment: .leading, spacing: 9) {
                if let label { Text(label).font(Fonts.sys(12.5, weight: .bold)).foregroundStyle(accent) }
                ForEach(Array(items.enumerated()), id: \.offset) { _, s in body(s, fs * 0.93) }
            }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 14))
        case .pull(let x):
            Text(BHAttr.text(x, accent: accent, boldColor: accent)).font(Fonts.song(fs * 1.4, bold: true)).lineSpacing(fs * 0.5).foregroundStyle(accent)
                .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).padding(.vertical, fs * 0.6).frame(maxWidth: .infinity)
        case .steps(let items): list(items, true, fs)
        case .list(let ordered, let items): list(items, ordered, fs)
        case .refs(let items):
            VStack(alignment: .leading, spacing: 8) {
                Rectangle().fill(Ink.line).frame(height: 1)
                Text("出处与参照").font(Fonts.sys(12, weight: .bold)).kerning(2).foregroundStyle(Ink.faint)
                ForEach(Array(items.enumerated()), id: \.offset) { _, s in Text(BHAttr.text(s, accent: Ink.soft)).font(Fonts.sys(12.5)).lineSpacing(4).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true) }
            }
        case .fig(let cap, let fig, let draw):
            FigBlockView(cap: cap, fig: fig, draw: draw, ctx: FigContext(accent: accent, accent2: Ink.soft, book: nil, chapter: 0, width: col))
        default: EmptyView()
        }
    }

    private func list(_ items: [String], _ ordered: Bool, _ fs: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: fs * 0.7) {
            ForEach(Array(items.enumerated()), id: \.offset) { k, s in
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    if ordered { Text("\(k + 1).").font(Fonts.num(fs * 0.85, weight: .bold)).foregroundStyle(accent) }
                    else { Circle().fill(accent.opacity(0.7)).frame(width: 6, height: 6).offset(y: -fs * 0.18) }
                    body(s, fs * 0.95)
                }
            }
        }
    }
}

/// 右上角的关闭钮。
struct CloseDot: View {
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: "xmark").font(Fonts.sys(14, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                .frame(width: 36, height: 36).background(.regularMaterial, in: Circle()).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel("关闭")
    }
}

/// 争鸣与对看的总页(从书桌首页进):两种看法——百家争鸣(按四类排)、几本书对着看(按话题排)。点一条进去,出处点了盖一层阅读页。
struct AroundScreen: View {
    /// 一打开就进哪一场。
    var start: String? = nil
    @State private var store = CrossStore.shared
    @State private var path: [Item] = []
    @State private var face = 0
    @State private var unfolded: Set<String> = []
    @State private var other: OtherReader?
    @Environment(\.dismiss) private var dismiss
    @Environment(\.horizontalSizeClass) private var hsc
    enum Item: Hashable { case debate(String), cmp(String) }
    private let accent = Ink.cinnabar

    var body: some View {
        NavigationStack(path: $path) {
            list.toolbar(.hidden, for: .navigationBar)
                .navigationDestination(for: Item.self) { i in page(i) }
        }
        .task {
            await store.ensure()
            if let s = start, path.isEmpty, store.topic(s) != nil { path = [.debate(s)] }
            #if DEBUG
            if let f = ProcessInfo.processInfo.environment["DESK_AROUND"] { if f == "cmp" { face = 1; if let k = store.pack?.cmp.first?.topic, ProcessInfo.processInfo.environment["DESK_UNFOLD"] == "1" { unfolded = [k] } } else if store.topic(f) != nil { path = [.debate(f)] } else if store.pack?.cmp.contains(where: { $0.id == f }) == true { path = [.cmp(f)] } }
            #endif
        }
        .fullScreenCover(item: $other) { ReaderScreen(model: $0.model) }
    }

    private func jump(_ l: StudyPack.Loc) {
        guard let id = l.book, let b = CrossBook.info(id), Library.shared.isDownloaded(b), let p = Library.shared.pack(b), p.chapters.indices.contains(l.ch - 1) else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        let m = ReaderModel(book: b, pack: p, start: ReadPos(ch: l.ch, seg: l.seg ?? 0, at: Date()))
        m.initialSpot = m.spot(l.local)
        m.crossOrigin = CrossOrigin(book: id, title: b.title, custom: "回到刚才那一页")
        other = OtherReader(model: m)
    }

    private func page(_ i: Item) -> some View {
        ScrollView {
            Group {
                switch i {
                case .debate(let id): if let t = store.topic(id) { DebateBody(topic: t, accent: accent, jump: jump) }
                case .cmp(let id): if let c = store.pack?.cmp.first(where: { $0.id == id }) { CmpCard(c: c, accent: accent, jump: jump) }
                }
            }
            .frame(maxWidth: 680, alignment: .leading).padding(.horizontal, 22).padding(.top, 58).padding(.bottom, 50).frame(maxWidth: .infinity)
        }
        .overlay(alignment: .topLeading) {
            Button { _ = path.popLast() } label: {
                Image(systemName: "chevron.left").font(Fonts.sys(15, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .frame(width: 36, height: 36).background(.regularMaterial, in: Circle()).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityLabel("返回").padding(.leading, 14).padding(.top, 6)
        }
        .background(Ink.paper.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
    }

    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 22) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(face == 0 ? "百家争鸣" : "几本书对着看").font(Fonts.song(30, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    Text(face == 0 ? "同一个问题\u{FF0C}各家引自己的书说话\u{3002}不评输赢\u{FF0C}只看分歧在哪\u{3002}" : "同一句话\u{3001}同一件事\u{FF0C}在几本书里各是什么样\u{3002}").font(Fonts.sys(15)).lineSpacing(4).foregroundStyle(Ink.soft)
                }
                if let p = store.pack {
                    if !p.cmp.isEmpty {
                        TwoWay(names: ["争鸣 \(p.topics.count)", "对看 \(p.cmp.count)"], selected: face, accent: accent, spokenPrefix: "看法") { i in withAnimation(.easeInOut(duration: 0.2)) { face = i } }.frame(maxWidth: 360)
                    }
                    if face == 0 {
                        ForEach(p.divisions, id: \.key) { d in
                            section(d.title) { ForEach(p.topics.filter { $0.division == d.key }) { t in
                                AroundRow(title: t.title, sub: t.question + "\n" + t.names, tag: store.seen.contains(t.id) ? "看过" : nil, accent: accent) { path.append(.debate(t.id)) }
                            } }
                        }
                    } else {
                        // 几百组一列到底翻不到头:按话题收着,点开哪个看哪个
                        VStack(alignment: .leading, spacing: 0) {
                            ForEach(topics(p.cmp), id: \.self) { k in fold(k, p.cmp.filter { ($0.topic ?? "") == k }) }
                        }
                    }
                } else if store.failed {
                    OfflineCard(message: "没取到\u{3002}检查一下网络\u{FF0C}或者稍后再试\u{3002}", busy: false, note: nil) { Task { await Library.shared.refresh(); await store.ensure() } }
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
            }
            .frame(maxWidth: 760, alignment: .leading).padding(.horizontal, 22).padding(.top, 26).padding(.bottom, 50).frame(maxWidth: .infinity)
        }
        .overlay(alignment: .topTrailing) { CloseDot { dismiss() }.padding(.trailing, 14).padding(.top, 6) }
        .background(Ink.paper.ignoresSafeArea())
    }

    private func topics(_ xs: [StudyPack.Cmp]) -> [String] { var out: [String] = []; for x in xs { let k = x.topic ?? ""; if !out.contains(k) { out.append(k) } }; return out }

    private func fold(_ k: String, _ xs: [StudyPack.Cmp]) -> some View {
        let on = unfolded.contains(k)
        return VStack(alignment: .leading, spacing: 0) {
            Button { withAnimation(.easeInOut(duration: 0.2)) { if on { unfolded.remove(k) } else { unfolded.insert(k) } } } label: {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(k).font(Fonts.song(18, bold: true)).foregroundStyle(on ? accent : Ink.text).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 8)
                    Text("\(xs.count)").font(Fonts.num(14)).foregroundStyle(Ink.faint)
                    Image(systemName: "chevron.down").font(Fonts.sys(12, weight: .semibold)).foregroundStyle(Ink.faint).rotationEffect(.degrees(on ? 180 : 0))
                }
                .padding(.vertical, 13).frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityLabel("\(k)\u{FF0C}\(xs.count) 组").accessibilityValue(on ? "已展开" : "已收起")
            if on {
                ForEach(xs) { c in AroundRow(title: c.title, sub: AroundChapter.books(c, except: ""), tag: c.kindName, accent: accent) { path.append(.cmp(c.id)) } }.padding(.leading, 12)
            }
            Rectangle().fill(Ink.line).frame(height: 0.5)
        }
    }

    private func section<V: View>(_ title: String, @ViewBuilder _ rows: () -> V) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(Fonts.sys(13, weight: .semibold)).kerning(1).foregroundStyle(accent).padding(.bottom, 4).accessibilityAddTraits(.isHeader)
            rows()
        }
    }
}

/// 书桌首页的一张卡:今天这一场,旁边「全部」。
struct AroundHomeCard: View {
    let scale: CGFloat
    var open: (String?) -> Void
    @State private var store = CrossStore.shared
    var body: some View {
        if let t = store.today() {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Text("百家争鸣").font(Fonts.song(20 * scale, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    Spacer()
                    Button { open(nil) } label: { Text("全部 \(store.pack?.topics.count ?? 0) 场").font(Fonts.sys(13, weight: .semibold)).foregroundStyle(Ink.cinnabar).frame(minHeight: 44).contentShape(Rectangle()) }.buttonStyle(.plain)
                }
                Button { open(t.id) } label: {
                    VStack(alignment: .leading, spacing: 9) {
                        Text(t.title).font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text)
                        Text(t.question).font(Fonts.sys(14.5)).lineSpacing(4).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        HStack(spacing: 12) {
                            ForEach(Array(t.schools.prefix(4).enumerated()), id: \.offset) { i, s in
                                HStack(spacing: 5) { Circle().fill(DebateTint.of(i)).frame(width: 7, height: 7); Text(s.label).font(Fonts.sys(13, weight: .medium)).foregroundStyle(DebateTint.of(i)) }
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading).padding(18)
                    .background(Ink.card, in: RoundedRectangle(cornerRadius: 22)).contentShape(RoundedRectangle(cornerRadius: 22))
                }
                .buttonStyle(.plain).accessibilityElement(children: .combine).accessibilityAddTraits(.isButton)
            }
        }
    }
}
