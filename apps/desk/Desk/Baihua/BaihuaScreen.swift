import SwiftUI

/// 要打开的那一篇白话深读:哪本书、哪一章,可选落到第几块、闪哪一条划线。
struct BaihuaTarget: Identifiable {
    let id = UUID()
    let book: BookInfo
    let chapter: Chapter
    /// 细粒度白话(这一章里的一首 / 一条)的键;nil = 章级那一篇。
    var sub: String? = nil
    var block: Int?
    var flash: String?          // 划线 id
    /// 书 / 文集:文章就是正文(不是原文的「深读」),页末给上下章、学过与学完,顶上是全书目录。
    var bookMode = false
    #if DEBUG
    var fixture: BHChapter?     // 调试样张(DESK_DEMO=figs)
    #endif
}

private struct MapFocus: Identifiable { let id = UUID(); let ch: Int? }

#if DEBUG
/// 调试入口 DESK_BH=toc(打开就开目录)/ end(打开就滚到篇末)只在第一篇生效一次
@MainActor enum BHDebug { static var fired = false }
#endif

private enum BHSheet: Identifiable {
    case hl(String), editNote(String), toc, bookTOC, marks
    /// 交互件详情小卡里的「看概念卡 ›」(组包概念 id):同阅读页那张表单,开在概念卡这一层。
    case concept(String)
    var id: String {
        switch self {
        case .concept(let c): return "concept:" + c
        case .hl(let i): return "hl:" + i
        case .editNote(let i): return "edit:" + i
        case .toc: return "toc"
        case .bookTOC: return "bookTOC"
        case .marks: return "marks"
        }
    }
}

/// 文章书里换章:到第几章、落到第几块、闪哪条划线。
struct ArticleNav {
    var go: (_ no: Int, _ block: Int?, _ flash: String?) -> Void
}

/// 书 / 文集的阅读页:一章一篇,纵向滚动;换章就地换,不叠新页。
struct ArticleBookScreen: View {
    let book: BookInfo
    let pack: BookPack
    @State private var cur: BaihuaTarget

    /// flash:打开就闪这条划线(从「温故 · 札记」点回原处)。
    init(book: BookInfo, pack: BookPack, start: ReadPos?, flash: String? = nil) {
        self.book = book
        self.pack = pack
        // 第 0 章 = 全书总览(书包有 overview.json 时);其余夹在 1…章数
        let want = start?.ch ?? 1
        let no = want == 0 && pack.overview != nil ? 0 : min(max(want, 1), max(pack.chapters.count, 1))
        let block = (start?.seg ?? 0) > 0 ? start?.seg : nil      // 续读:落到上次读到的那一块
        _cur = State(initialValue: BaihuaTarget(book: book, chapter: pack.chapter(no) ?? pack.chapters[0], block: block, flash: flash, bookMode: true))
    }

    var body: some View {
        BaihuaScreen(target: cur, nav: ArticleNav { no, block, flash in
            guard let c = pack.chapter(no) else { return }
            withAnimation(.easeInOut(duration: 0.25)) {
                cur = BaihuaTarget(book: book, chapter: c, block: block, flash: flash, bookMode: true)
            }
        })
        .id(cur.id)
        .transition(.opacity)
    }
}

/// 典籍的白话深读(全屏盖在阅读页上):一章有几篇细粒度白话时,篇末可以就地换到上一篇 / 下一篇,不叠新页。
struct DeepScreen: View {
    @State private var cur: BaihuaTarget
    init(target: BaihuaTarget) { _cur = State(initialValue: target) }
    var body: some View {
        BaihuaScreen(target: cur, subNav: { key in
            withAnimation(.easeInOut(duration: 0.25)) {
                cur = BaihuaTarget(book: cur.book, chapter: cur.chapter, sub: key, block: nil, flash: nil)
            }
        })
        .id(cur.id)
        .transition(.opacity)
    }
}

/// 白话深读:一章一篇长文,纵向滚动。题头插画淡入纸色 → 题目 / 副题 / 「一句话」→ 正文十种块。
/// 时长计入同一章(ReadClock,口径与阅读器一致);滚到哪一块记在本机,下次打开落回去。
struct BaihuaScreen: View {
    let target: BaihuaTarget
    var nav: ArticleNav? = nil
    /// 细粒度白话换篇(DeepScreen 给;nil 就不出上一篇 / 下一篇)
    var subNav: ((String) -> Void)? = nil
    @State private var pendingLink: URL?
    @State private var showFinish = false
    @State private var finishReplay = false
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @Environment(\.colorScheme) private var scheme
    @AppStorage("desk.hlColor") private var lastColor = 0
    @AppStorage(TextSize.key) private var textSize = TextSize.standard.rawValue
    @AppStorage(ReadingFont.key) private var fontRaw = ReadingFont.song.rawValue
    @State private var top: Int?
    /// 顶上下拉收起拉到了几成(0–1)
    @State private var pull: CGFloat = 0
    @State private var sheet: BHSheet?
    @State private var clock = ReadClock()
    @State private var flashToken = 0
    @State private var flashAt: (block: Int, start: Int, end: Int)?
    @State private var restored = false
    @State private var lastTouch = Date.distantPast
    /// 打开着的脑图(聚焦哪一章;0 = 不聚焦)
    @State private var mapFocus: MapFocus?
    /// 从交互件跳去看原文(「讲这一格的是本书第三十二章」):盖在白话上的阅读页,收起就回到白话原处
    @State private var original: OtherReader?
    @Environment(\.mindMapReturn) private var mindMapReturn

    private var book: BookInfo { target.book }
    private var pack: BookPack? { Library.shared.pack(book) }
    private var bookMode: Bool { target.bookMode && nav != nil }
    private var theme: BookTheme { book.theme }
    private var no: Int { target.chapter.no }
    /// 书包的全书总览(第 0 章):不是一章,题头不排号,篇末给「看脑图」「从第一章读起」
    private var isOverview: Bool { bookMode && no == 0 }
    private var bh: BHChapter? {
        #if DEBUG
        if let f = target.fixture { return f }
        #endif
        return BaihuaStore.shared.chapter(book, no, sub: target.sub)
    }
    /// 这一章的细粒度白话(换篇、题头小字用)
    private var subs: [BHSub] { BaihuaStore.shared.subs(book, no) }
    private var subIndex: Int? { target.sub.flatMap { k in subs.firstIndex { $0.key == k } } }

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let margin: CGFloat = w > 600 ? 48 : 22
            let sideTOC = w >= 1100 && (bh?.sections.count ?? 0) > 1
            // 右边常驻小目录时,正文栏给它让出位置(目录宽 + 卡片内边距 24 + 右边距 20 + 与正文的间隔 28),
            // 在剩下的宽度里居中,两者并排不重叠(此前正文按整屏居中,伸到目录底下,iPad Air 横屏挡住右边一截)。题图照旧铺满整宽
            let tocW: CGFloat = min(240, floor(w * 0.2))
            let reserve: CGFloat = sideTOC ? tocW + 24 + 20 + 28 : 0
            let col = min(w - reserve - margin * 2, 680)
            let fs: CGFloat = (col >= 600 ? 20 : 18) * TextSize.of(textSize).scale     // 字号四档(本机设置,与阅读页同一档)
            ZStack(alignment: .top) {
                theme.paperColor.ignoresSafeArea()
                if let c = bh {
                    ScrollViewReader { proxy in
                        ScrollView {
                            LazyVStack(alignment: .leading, spacing: 0) {
                                header(c, width: w, col: col, top: geo.safeAreaInsets.top, reserve: reserve).padding(.top, -inset(geo))
                                    .pullToClose($pull) { dismiss() }      // 滚到顶再往下拉:收起(docs/desk-gestures.md)
                                    .id(-1)
                                ForEach(Array(c.blocks.enumerated()), id: \.offset) { i, b in
                                    block(b, i, c, col: col, fs: fs)
                                        .padding(.top, gapBefore(b, i, c, fs: fs))
                                        .frame(width: col, alignment: .leading)
                                        .frame(maxWidth: .infinity)
                                        .padding(.trailing, reserve)
                                        .id(i)
                                }
                                ending(c, col: col).padding(.trailing, reserve).id(-2)
                                    .onAppear { ReadDaysStore.shared.markEnd(target.chapter.src) }      // 读到篇末
                            }
                            .scrollTargetLayout()
                        }
                        .scrollPosition(id: $top, anchor: anchor(geo))
                        .ignoresSafeArea(edges: .top)
                        // 跳到某一块时让它落在状态栏与悬浮按钮之下:顶上留一段内容边距,题图用负边距顶回去照样通到屏顶
                        .contentMargins(.top, inset(geo), for: .scrollContent)
                        .onAppear { restore(proxy, c, anchor(geo)) }
                        .onChange(of: textSize) { _, _ in
                            // 换字号后各块变高变矮:落回原来最上面那一块
                            guard let t = top, t >= 0 else { return }
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { proxy.scrollTo(t, anchor: anchor(geo)) }
                        }
                        .overlay(alignment: .topTrailing) {
                            if sideTOC { sideTOCView(c, proxy, anchor(geo), width: tocW).padding(.top, 70).padding(.trailing, 20) }
                        }
                        .sheet(item: $sheet) { s in sheetView(s, c, proxy, anchor(geo)) }
                    }
                    // 滚过题图后,状态栏与悬浮按钮那一条垫一层纸色,字不从按钮底下穿过
                    // 实色要铺到悬浮按钮的下沿(安全区 + 4 + 38),再往下 26 点淡出;此前实色只到 55%,按钮那一段是半透明的,字隐约透上来
                    let band = geo.safeAreaInsets.top + 72
                    LinearGradient(stops: [.init(color: theme.paperColor, location: 0), .init(color: theme.paperColor, location: (geo.safeAreaInsets.top + 46) / band),
                                           .init(color: theme.paperColor.opacity(0), location: 1)],
                                   startPoint: .top, endPoint: .bottom)
                        .frame(height: band)
                        .offset(y: -geo.safeAreaInsets.top)
                        .allowsHitTesting(false)
                        .opacity((top ?? -1) >= 0 ? 1 : 0)
                        .animation(.easeInOut(duration: 0.2), value: (top ?? -1) >= 0)
                    progressBar(c).padding(.top, 0)
                } else {
                    VStack(spacing: 12) {
                        if !BaihuaStore.shared.offered(book) {
                            Text("这一\(book.unit)还没有\(book.deepLabel)").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                        } else if chapterHasNone {
                            // 包已在手、这一章就是没有(书包里只有部分章带文章;典籍白话没铺到的章):给空状态,不一直转圈(走查 U-6)
                            Image(systemName: "doc.text").font(Fonts.sys(28)).foregroundStyle(Ink.faint).accessibilityHidden(true)
                            Text("这一\(book.unit)没有\(book.deepLabel)").font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                            Text(target.chapter.numberedLabel(unit: book.unit)).font(Fonts.sys(14)).foregroundStyle(Ink.soft).multilineTextAlignment(.center)
                            if bookMode, let n = neighborArticle(after: true) {
                                Button("下一篇 · \(n.title)") { nav?.go(n.no, nil, nil) }
                                    .font(Fonts.sys(15, weight: .semibold)).foregroundStyle(theme.accentColor)
                                    .lineLimit(1)
                                    .padding(.horizontal, 20).padding(.vertical, 9).background(theme.accentColor.opacity(0.1), in: Capsule())
                                    .padding(.top, 4)
                            }
                            if bookMode, let p = neighborArticle(after: false) {
                                Button("上一篇 · \(p.title)") { nav?.go(p.no, nil, nil) }
                                    .font(Fonts.sys(14)).foregroundStyle(Ink.soft).lineLimit(1)
                            }
                        } else if BaihuaStore.shared.failed.contains(book.id) {
                            Image(systemName: "wifi.exclamationmark").font(Fonts.sys(28)).foregroundStyle(Ink.faint).accessibilityHidden(true)
                            Text("白话深读没取到").font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                            Text("检查一下网络，或者稍后再试。原文不受影响。").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                            Button("重试") { Task { await BaihuaStore.shared.retry(book) } }
                                .font(Fonts.sys(15, weight: .semibold)).foregroundStyle(theme.accentColor)
                                .padding(.horizontal, 20).padding(.vertical, 9).background(theme.accentColor.opacity(0.1), in: Capsule())
                                .padding(.top, 4)
                        } else {
                            ProgressView()
                            Text("白话深读正在取…").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                        }
                    }
                    .padding(.horizontal, 32)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .task { await BaihuaStore.shared.ensure(book) }
                }
            }
            .overlay(alignment: .top) { chrome(sideTOC: sideTOC) }
            .overlay(alignment: .top) { PullCloseIndicator(progress: pull).padding(.top, 52) }
            .highlightUndoBar(enabled: sheet == nil)
        }
        .onAppear {
            #if DEBUG
            if ProcessInfo.processInfo.environment["DESK_BH"] == "toc", !BHDebug.fired { BHDebug.fired = true; DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { sheet = .bookTOC } }
            #endif
            clock.start(target.chapter.src)
            if bookMode { ProgressStore.shared.set(book.id, ch: no, seg: max(0, target.block ?? BaihuaPos.get(book.id, no, sub: target.sub) ?? 0)) }
        }
        .onDisappear { clock.stop() }
        .environment(\.openURL, OpenURLAction { url in askLink(url); return .handled })
        .alert("用浏览器打开这个链接？", isPresented: Binding(get: { pendingLink != nil }, set: { if !$0 { pendingLink = nil } }), presenting: pendingLink) { u in
            Button("打开") { UIApplication.shared.open(u) }
            Button("拷贝链接") { UIPasteboard.general.string = u.absoluteString }
            Button("取消", role: .cancel) {}
        } message: { u in Text(u.absoluteString.removingPercentEncoding ?? u.absoluteString) }
        .fullScreenCover(isPresented: $showFinish) {
            FinishScreen(book: book, stats: Stats.shared.finishStats(book), replay: finishReplay,
                         onDone: finishReplay ? nil : { showFinish = false; DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { dismiss() } })
        }
        .onChange(of: phase) { _, p in if p == .active && mapFocus == nil { clock.start(target.chapter.src) } else { clock.settle() } }
        .fullScreenCover(item: $original, onDismiss: { clock.start(target.chapter.src) }) { o in ReaderScreen(model: o.model) }
        .environment(\.bhOpenOriginal, bookMode ? nil : { id, ch in openOriginal(id, ch) })
        // 交互件(底座件库各件、四柱图)详情小卡里的「看概念卡 ›」:这本书挂了组包的才给
        .environment(\.kitOpenConcept, BaseStore.shared.pack(for: book.id).map { b in
            KitConceptLinker(can: { b.concept(named: $0) != nil }, open: { n in if let id = b.concept(named: n) { sheet = .concept(id) } })
        })
        .fullScreenCover(item: $mapFocus, onDismiss: { clock.start(target.chapter.src) }) { f in
            MindMapScreen(book: book, focusChapter: f.ch) { ch in
                mapFocus = nil
                if ch != no { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { nav?.go(ch, nil, nil) } }
            }
        }
        .onChange(of: top) { _, t in
            touch()
            if restored, let t, t >= 0 {
                BaihuaPos.set(book.id, no, sub: target.sub, t)
                if bookMode { ProgressStore.shared.set(book.id, ch: no, seg: t); countChars(through: t) }
            }
        }
        .onChange(of: sheet?.id) { _, _ in touch() }
        .statusBarHidden(false)
    }

    /// 交互件里的「本书第几章」:盖一层阅读页读那一章的原文(页脚「回到白话」或左上角收起,白话还在原处)。
    /// 白话所属的这本书、或别的已下载的书(取格流程讲的是《子平真诠》)。
    private func openOriginal(_ id: String?, _ ch: Int) {
        let bid = id ?? book.id
        guard let b = bid == book.id ? book : Library.shared.book(bid), Library.shared.isDownloaded(b) || bid == book.id,
              let p = Library.shared.pack(b), p.chapters.indices.contains(ch - 1) else { return }
        clock.settle()
        let m = ReaderModel(book: b, pack: p, start: ReadPos(ch: ch, seg: 0, at: Date()))
        m.crossOrigin = CrossOrigin(book: book.id, title: book.title, custom: "回到白话")
        original = OtherReader(model: m)
    }

    /// 内容已在手、这一章确实没有文章:书包的文章在本机包里现读,读不到就是没有;典籍的白话包已载入、这一章不在里面。
    private var chapterHasNone: Bool {
        if book.isDeskbook { return true }
        return BaihuaStore.shared.file(book) != nil && BaihuaStore.shared.subs(book, no).isEmpty
    }

    /// 前后最近一篇有文章的章(书 / 文集的空章页上给「下一篇」)。
    private func neighborArticle(after: Bool) -> Chapter? {
        guard let p = pack else { return nil }
        let has = { (c: Chapter) in c.meta?.article == true && c.no > 0 }
        return after ? p.chapters.first { $0.no > no && has($0) } : p.chapters.last { $0.no < no && has($0) }
    }

    /// 链接只认 https;先问再用系统浏览器开。
    private func askLink(_ u: URL) {
        guard u.scheme?.lowercased() == "https" else { return }
        touch()
        pendingLink = u
    }

    /// 文章书:滚过的块计入当天读过的字数(同一块一天只计一次,与阅读器的「一页显示满 3 秒」同一本账)。
    private func countChars(through t: Int) {
        guard let c = bh, t > 0 else { return }
        let segs = (0..<min(t, c.blocks.count)).map { (seg: $0, chars: c.blocks[$0].charCount) }.filter { $0.chars > 0 }
        ReadDaysStore.shared.addChars(target.chapter.src, segs: segs)
    }

    private func touch() {
        // 滚动时一秒最多报一次
        let now = Date()
        guard now.timeIntervalSince(lastTouch) > 1 else { return }
        lastTouch = now
        clock.touch()
    }

    /// 「最上面那一块」的判定线 / 跳转落点:块顶对齐内容边距(状态栏和悬浮按钮之下)。
    private func anchor(_ geo: GeometryProxy) -> UnitPoint { .top }
    private func inset(_ geo: GeometryProxy) -> CGFloat { geo.safeAreaInsets.top + 60 }

    /// 打开时落位:给了块就到那一块(并闪划线),否则回到上次读到的那一块。
    private func restore(_ proxy: ScrollViewProxy, _ c: BHChapter, _ a: UnitPoint) {
        var to: Int? = target.block ?? BaihuaPos.get(book.id, no, sub: target.sub)
        if let id = target.flash, let h = HighlightStore.shared.get(id), let p = c.locate(h) {
            to = p.seg; flashAt = (p.seg, p.start, p.end)
        }
        #if DEBUG
        if ProcessInfo.processInfo.environment["DESK_BH"] == "end", !BHDebug.fired {
            BHDebug.fired = true
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { proxy.scrollTo(-2, anchor: .bottom) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { proxy.scrollTo(-2, anchor: .bottom) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.6) { proxy.scrollTo(-2, anchor: .bottom) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 3.4) { proxy.scrollTo(-2, anchor: .bottom) }
        }
        #endif
        guard let t = to, c.blocks.indices.contains(t), t > 0 else { restored = true; return }
        // 走 scrollPosition 的绑定(用 proxy.scrollTo 跳,绑定不会跟着变,进度与小目录就不知道在哪)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
            top = t
            // 懒加载的列表第一次估的高度不准,落位后再校一次
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                proxy.scrollTo(t, anchor: a)     // 绑定已是 t,这一下只校位置
                restored = true
                if flashAt != nil { flashToken += 1 }
            }
        }
    }

    // MARK: 题头

    /// reserve:右边常驻小目录让出的宽度(题图照旧整宽,题字那一栏随正文左移)。
    private func header(_ c: BHChapter, width: CGFloat, col: CGFloat, top: CGFloat, reserve: CGFloat = 0) -> some View {
        let img = ArtStore.shared.image(book, .head(no))
        let h = min(max(width * 0.52, 240), 420) + top
        return VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .bottom) {
                if let img {
                    Image(uiImage: img).resizable().scaledToFill()
                        .frame(width: width, height: h).clipped()
                        .opacity(scheme == .dark ? 0.62 : 1)
                        .accessibilityHidden(true)
                } else {
                    LinearGradient(colors: [theme.accentColor.opacity(0.55), theme.accent2Color.opacity(0.35), theme.paperColor], startPoint: .topLeading, endPoint: .bottomTrailing)
                        .frame(width: width, height: h)
                }
                // 自下而上淡进纸色
                LinearGradient(stops: [.init(color: theme.paperColor.opacity(0), location: 0), .init(color: theme.paperColor.opacity(0.35), location: 0.5), .init(color: theme.paperColor, location: 1)],
                               startPoint: .top, endPoint: .bottom)
                    .frame(height: h * 0.62)
            }
            .frame(width: width, height: h)

            VStack(alignment: .leading, spacing: 14) {
                if let hero = c.hero { heroHead(hero) }
                HStack(spacing: 8) {
                    Text(bookMode ? book.title : book.deepLabel).font(Fonts.sys(12, weight: .bold)).kerning(bookMode ? 1 : 3).foregroundStyle(theme.accentColor)
                        .lineLimit(1)
                    Rectangle().fill(theme.accentColor.opacity(0.35)).frame(width: 28, height: 1)
                    Text(headLabel).font(Fonts.sys(12, weight: .medium)).foregroundStyle(Ink.soft).lineLimit(1)
                }
                Text(c.title).font(Fonts.song(col >= 600 ? 34 : 27, bold: true)).foregroundStyle(Ink.text).lineSpacing(4)
                    .fixedSize(horizontal: false, vertical: true)
                if let s = c.subtitle, !s.isEmpty {
                    Text(s).font(Fonts.song(col >= 600 ? 19 : 17)).foregroundStyle(Ink.soft).lineSpacing(5)
                        .fixedSize(horizontal: false, vertical: true)
                }
                HStack(spacing: 14) {
                    Label("约 \(target.chapter.meta?.minutes ?? max(1, c.charCount / 450)) 分钟", systemImage: "clock")
                    if c.figCount > 0 { Label("\(c.figCount) 张图解", systemImage: "square.grid.2x2") }
                    if c.mediaCount > 0 { Label("\(c.mediaCount) 段动画", systemImage: "play.rectangle") }
                }
                .font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                if bookMode && !isOverview && !book.isCollection { mapChip }
                DisclaimerBanner(lines: book.disclaimers ?? [], compact: true)
                if let idea = c.idea, !idea.isEmpty { ideaCard(idea) }
            }
            .frame(width: col, alignment: .leading)
            .frame(maxWidth: .infinity)
            .padding(.trailing, reserve)
            .padding(.top, c.hero == nil ? -54 : -84)
        }
    }

    /// 封面级的章:徽记 + 大字题句 + 一行引子。
    private func heroHead(_ hero: BHHero) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if let b = hero.badge {
                Text(b).font(Fonts.sys(12, weight: .bold)).kerning(2).foregroundStyle(.white)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(Ink.cinnabar, in: Capsule())
                    .shadow(color: Ink.cinnabar.opacity(0.3), radius: 6, y: 2)
            }
            if let hl = hero.headline {
                Text(hl).font(Fonts.song(40, bold: true)).foregroundStyle(theme.accentColor).kerning(2)
                    .minimumScaleFactor(0.6).lineLimit(2)
                    .shadow(color: theme.paperColor, radius: 8)
            }
            if let t = hero.tagline {
                Text(t).font(Fonts.song(15)).foregroundStyle(Ink.soft).lineSpacing(4).fixedSize(horizontal: false, vertical: true)
            }
            Rectangle().fill(LinearGradient(colors: [theme.accentColor.opacity(0.6), .clear], startPoint: .leading, endPoint: .trailing)).frame(height: 1).padding(.vertical, 4)
        }
    }

    private func ideaCard(_ idea: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                Image(systemName: "quote.opening").font(Fonts.sys(11, weight: .bold)).accessibilityHidden(true)
                Text("一句话").font(Fonts.sys(12, weight: .bold)).kerning(2)
            }
            .foregroundStyle(theme.accent2Color)
            Text(idea).font(Fonts.song(16.5)).lineSpacing(7).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(theme.accent2Color.opacity(0.08), in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(theme.accent2Color.opacity(0.25), lineWidth: 1))
        .padding(.top, 8)
    }

    /// 题头小字:书是「第一章」;文集是作者 · 日期;典籍的深读是「第 N 章 · 题名」。
    private var headLabel: String {
        let c = target.chapter
        if bookMode && book.isCollection {
            let parts = [c.meta?.author, c.meta?.date].compactMap { $0 }
            return parts.isEmpty ? (book.unit) : parts.joined(separator: " · ")
        }
        if isOverview { return "总纲 · 全书总览" }
        if bookMode { return "第 \(Numerals.chinese(c.no)) \(book.unit)" }
        if let i = subIndex { return BookSearch.chapterLabel(c, unit: book.unit) + " · \(i + 1) / \(subs.count)" }
        return BookSearch.chapterLabel(c, unit: book.unit)
    }

    // MARK: 块

    private func gapBefore(_ b: BHBlock, _ i: Int, _ c: BHChapter, fs: CGFloat) -> CGFloat {
        if i == 0 { return 30 }
        switch b {
        case .h2: return fs * 2.4
        case .h3: return fs * 1.7
        case .fig, .pull, .callout, .img, .video, .outline, .code, .ask, .widget: return fs * 1.5
        case .divider: return fs * 2
        case .cite: return fs * 1.3
        case .quote: return fs * 1.2
        case .refs: return fs * 2.6
        default:
            if case .h2 = c.blocks[i - 1] { return fs * 0.9 }
            if case .h3 = c.blocks[i - 1] { return fs * 0.7 }
            return fs * 1.0
        }
    }

    /// 正文字体(阅读设置):宋体是原设计——原文、导语用宋体,白话正文用系统字;选了楷 / 仿宋 / 手写,白话正文也换成它。
    private var face: ReadingFont { ReadingFont.resolve(fontRaw) }
    private var proseFace: Bool { face.downloadable }
    private func proseUI(_ size: CGFloat, bold: Bool = false) -> UIFont {
        if proseFace { return face.ui(size) }      // 这几款没有粗体,加粗处靠主题色区分
        if face == .hei { return bold ? face.uiBold(size) : face.ui(size) }
        return .systemFont(ofSize: size, weight: bold ? .semibold : .regular)
    }
    private func prose(_ size: CGFloat) -> Font { proseFace ? face.font(size) : Fonts.sys(size, grow: Fonts.fixed) }

    @ViewBuilder
    private func block(_ b: BHBlock, _ i: Int, _ c: BHChapter, col: CGFloat, fs: CGFloat) -> some View {
        let accent = theme.accentColor
        switch b {
        case .lead(let x):
            HStack(alignment: .top, spacing: 14) {
                RoundedRectangle(cornerRadius: 2).fill(accent.opacity(0.7)).frame(width: 3)
                markable(x, i, c, font: face.ui(fs * 1.06), bold: face == .song ? Fonts.uiSong(fs * 1.06, bold: true) : face.uiBold(fs * 1.06), color: .inkText, line: fs * 0.72)
            }
            .fixedSize(horizontal: false, vertical: true)
        case .h2(let x):
            VStack(alignment: .leading, spacing: 10) {
                Text(BHAttr.text(x, accent: accent)).font(face.boldFont(fs * 1.32)).foregroundStyle(Ink.text).lineSpacing(4)
                    .fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 4) {
                    Capsule().fill(accent).frame(width: 22, height: 3)
                    Capsule().fill(theme.accent2Color.opacity(0.6)).frame(width: 6, height: 3)
                }
            }
        case .p(let x):
            markable(x, i, c, font: proseUI(fs), bold: proseUI(fs, bold: true), color: .inkText, line: fs * 0.66)
        case .quote(let o, let tr):
            if let o, !o.isEmpty {
                HStack(alignment: .top, spacing: 14) {
                    RoundedRectangle(cornerRadius: 2).fill(accent).frame(width: 3.5)
                    VStack(alignment: .leading, spacing: 10) {
                        Text(o).font(face.font(fs * 1.14)).lineSpacing(fs * 0.5).kerning(0.6).foregroundStyle(Ink.text)
                        if let tr, !tr.isEmpty {
                            Text(BHAttr.text(tr, accent: accent)).font(prose(fs * 0.86)).lineSpacing(fs * 0.36).foregroundStyle(Ink.soft)
                        }
                    }
                    .padding(.vertical, 4)
                    .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.vertical, 14).padding(.leading, 14).padding(.trailing, 16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(accent.opacity(0.055), in: RoundedRectangle(cornerRadius: 12))
                .fixedSize(horizontal: false, vertical: true)
            } else if let tr {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Image(systemName: "text.quote").font(Fonts.sys(fs * 0.7, grow: Fonts.fixed)).foregroundStyle(accent.opacity(0.7))
                    Text(BHAttr.text(tr, accent: accent)).font(prose(fs * 0.9)).lineSpacing(fs * 0.4).foregroundStyle(Ink.soft)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        case .callout(let tone, let label, let items):
            callout(tone, label, items, fs: fs)
        case .pull(let x):
            VStack(spacing: 14) {
                Rectangle().fill(accent.opacity(0.5)).frame(width: 40, height: 2)
                Text(BHAttr.text(x, accent: accent, boldColor: accent)).font(face.boldFont(fs * 1.45)).lineSpacing(fs * 0.5)
                    .foregroundStyle(accent).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                Rectangle().fill(accent.opacity(0.5)).frame(width: 40, height: 2)
            }
            .padding(.vertical, fs * 0.8).padding(.horizontal, col >= 600 ? 40 : 8)
            .frame(maxWidth: .infinity)
        case .steps(let items):
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(items.enumerated()), id: \.offset) { k, s in
                    HStack(alignment: .top, spacing: 14) {
                        ZStack(alignment: .top) {
                            if k < items.count - 1 { Rectangle().fill(accent.opacity(0.25)).frame(width: 2).padding(.top, 26) }
                            Text("\(k + 1)").font(Fonts.num(13, weight: .bold)).foregroundStyle(.white)
                                .frame(width: 26, height: 26).background(accent, in: Circle())
                        }
                        .frame(width: 26)
                        Text(BHAttr.text(s, accent: accent)).font(prose(fs * 0.95)).lineSpacing(fs * 0.55).foregroundStyle(Ink.text)
                            .padding(.top, 2).padding(.bottom, 18)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .fixedSize(horizontal: false, vertical: true)
                }
            }
        case .list(let ordered, let items):
            VStack(alignment: .leading, spacing: fs * 0.7) {
                ForEach(Array(items.enumerated()), id: \.offset) { k, s in
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        if ordered {
                            Text("\(k + 1).").font(Fonts.num(fs * 0.85, weight: .bold, grow: Fonts.fixed)).foregroundStyle(accent).frame(minWidth: 22, alignment: .trailing)
                        } else {
                            Circle().fill(accent.opacity(0.7)).frame(width: 6, height: 6).offset(y: -fs * 0.18).frame(width: 14)
                        }
                        Text(BHAttr.text(s, accent: accent)).font(prose(fs * 0.95)).lineSpacing(fs * 0.55).foregroundStyle(Ink.text)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
        case .refs(let items):
            VStack(alignment: .leading, spacing: 8) {
                Text("出处与参照").font(Fonts.sys(12, weight: .bold)).kerning(2).foregroundStyle(Ink.faint)
                ForEach(Array(items.enumerated()), id: \.offset) { _, s in
                    Text(BHAttr.text(s, accent: Ink.soft)).font(Fonts.sys(12.5)).lineSpacing(4).foregroundStyle(Ink.faint)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.top, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 1) }
        case .fig(let cap, let fig, let draw):
            FigBlockView(cap: cap, fig: fig, draw: draw, ctx: FigContext(accent: accent, accent2: theme.accent2Color, book: book, chapter: no, width: col))
        case .widget(let w):
            BHWidgetBlock(w: w, accent: accent, accent2: theme.accent2Color, width: col)
        case .h3(let x):
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                RoundedRectangle(cornerRadius: 1.5).fill(theme.accent2Color.opacity(0.8)).frame(width: 3, height: fs * 0.8)
                Text(BHAttr.text(x, accent: accent)).font(face.boldFont(fs * 1.1)).foregroundStyle(Ink.text).lineSpacing(3)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityAddTraits(.isHeader)
        case .cite(let x, let by):
            VStack(alignment: .leading, spacing: 10) {
                Image(systemName: "quote.opening").font(Fonts.sys(fs * 0.8, weight: .bold, grow: Fonts.fixed)).foregroundStyle(accent.opacity(0.45))
                Text(BHAttr.text(x, accent: accent)).font(face.font(fs * 1.06)).lineSpacing(fs * 0.45).foregroundStyle(Ink.text)
                    .fixedSize(horizontal: false, vertical: true)
                if let by {
                    Text("— " + by).font(Fonts.sys(fs * 0.78, grow: Fonts.fixed)).foregroundStyle(Ink.soft)
                        .frame(maxWidth: .infinity, alignment: .trailing).fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.vertical, 6).padding(.horizontal, col >= 600 ? 24 : 8)
        case .img(let m):
            BHImageBlock(m: m, accent: accent, width: col)
        case .video(let m):
            BHVideoBlock(m: m, accent: accent)
        case .outline(let nodes):
            BHOutlineBlock(nodes: nodes, accent: accent, accent2: theme.accent2Color, fs: fs)
        case .code(let x, let lang):
            BHCodeBlock(x: x, lang: lang, fs: fs)
        case .divider:
            BHDivider(accent: accent)
        case .ask(let q, let a):
            AskCard(book: book.id, stateID: AskState.id(no, i, q), question: q, tint: theme.accent2Color, fs: fs,
                    questionFont: face.boldFont(fs * 1.02), reveal: flashAt?.block == i, onTouch: { touch() }) {
                markable(a, i, c, font: proseUI(fs * 0.95), bold: proseUI(fs * 0.95, bold: true), color: .inkText, line: fs * 0.6)
            }
        }
    }

    /// 章首一枚安静的小签:这一章在脑图的哪一支(颜色与脑图上那一支一致),点开脑图并聚焦到这一章。
    @ViewBuilder private var mapChip: some View {
        if let t = MindMapStore.tree(book), let b = t.branch(forChapter: no), let name = t.branchLabel(b) {
            Button { openMap(focus: no) } label: {
                HStack(spacing: 7) {
                    Circle().fill(MindPalette.hueColor(theme, branches: t.branches, branch: b)).frame(width: 7, height: 7)
                    Text("脑图 · \(name)").font(Fonts.sys(12.5, weight: .medium)).lineLimit(1)
                    Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold)).opacity(0.55)
                }
                .foregroundStyle(Ink.soft)
                .padding(.horizontal, 11).padding(.vertical, 6)
                .background(MindPalette.hueColor(theme, branches: t.branches, branch: b).opacity(0.1), in: Capsule())
                .overlay(Capsule().stroke(MindPalette.hueColor(theme, branches: t.branches, branch: b).opacity(0.3), lineWidth: 0.8))
                .contentShape(Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("这一\(book.unit)在思想脑图的「\(name)」一支")
            .accessibilityHint("打开脑图并聚焦到这一\(book.unit)")
        }
    }

    private func callout(_ tone: String, _ label: String?, _ items: [String], fs: CGFloat) -> some View {
        let (tint, icon, name): (Color, String, String) = {
            switch tone {
            case "warn": return (Ink.cinnabar, "exclamationmark.triangle", "留神")
            case "tip": return (theme.accent2Color, "lightbulb", "小贴士")
            case "mute": return (Ink.soft, "book.closed", "旁注")
            default: return (theme.accentColor, "text.bubble", "")
            }
        }()
        return VStack(alignment: .leading, spacing: 10) {
            if let l = label ?? (name.isEmpty ? nil : name) {
                Label(l, systemImage: icon).font(Fonts.sys(12.5, weight: .bold)).foregroundStyle(tint)
            }
            ForEach(Array(items.enumerated()), id: \.offset) { _, s in
                Text(BHAttr.text(s, accent: tint)).font(prose(fs * 0.93)).lineSpacing(fs * 0.55)
                    .foregroundStyle(tone == "mute" ? Ink.soft : Ink.text)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 18).padding(.vertical, 16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(tint.opacity(tone == "mute" ? 0.06 : 0.08), in: RoundedRectangle(cornerRadius: 14))
        .overlay(alignment: .leading) {
            UnevenRoundedRectangle(topLeadingRadius: 14, bottomLeadingRadius: 14).fill(tint.opacity(0.7)).frame(width: 4)
        }
    }

    /// 可划线的一段:这一块上的划线画出来;长按选字出菜单;轻点划线出面板。
    private func markable(_ x: String, _ i: Int, _ c: BHChapter, font: UIFont, bold: UIFont, color: UIColor, line: CGFloat) -> some View {
        let marks = marks(c)[i] ?? []
        let fl = flashAt?.block == i ? flashAt : nil
        return BHMarkableText(raw: x, block: i, font: font, bold: bold, color: color, accent: theme.accentUI, lineSpacing: line, marks: marks,
                              flashToken: fl == nil ? 0 : flashToken, flashRange: fl.map { ($0.start, $0.end) },
                              onMenu: { a in menu(a) }, onHighlight: { id in sheet = .hl(id) }, onTouch: { clock.touch() }, onLink: { askLink($0) })
    }

    /// 本章白话划线 → 按块分好(按存下的字重新定位)。
    private func marks(_ c: BHChapter) -> [Int: [BHMarkableText.BHMark]] {
        _ = HighlightStore.shared.version
        var out: [Int: [BHMarkableText.BHMark]] = [:]
        for h in HighlightStore.shared.inChapter(book: book.id, no: no).sorted(by: { $0.at < $1.at }) where h.layer == c.layer {
            guard let p = c.locate(h) else { continue }
            out[p.seg, default: []].append(.init(id: h.id, start: p.start, end: p.end, color: h.color, note: h.hasNote))
        }
        return out
    }

    private func menu(_ a: BHMenuAction) {
        clock.touch()
        switch a {
        case .mark(var p, let c):
            p.layer = bh?.layer ?? p.layer      // 细粒度白话的划线记在 "b:<篇键>" 层
            lastColor = c
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            HighlightStore.shared.add(book: book.id, chapter: target.chapter, pieces: [p], color: c)
        case .annotate(var p):
            p.layer = bh?.layer ?? p.layer
            if let h = HighlightStore.shared.add(book: book.id, chapter: target.chapter, pieces: [p], color: lastColor).last { sheet = .editNote(h.id) }
        }
    }

    // MARK: 篇末

    @ViewBuilder private func ending(_ c: BHChapter, col: CGFloat) -> some View {
        if isOverview, let pack { overviewEnding(pack, col: col) }
        else if bookMode, let pack { bookEnding(pack, col: col) } else { deepEnding }
    }

    /// 书 / 文集的篇末:学过了没有、下一章(或学完这本书)、上一章。
    private func bookEnding(_ pack: BookPack, col: CGFloat) -> some View {
        let last = no >= pack.chapters.count
        let nextC = pack.chapters[safe: no]
        return VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 10) {
                RoundedRectangle(cornerRadius: 2).fill(theme.accentColor).frame(width: 4, height: 18)
                Text("读完这一\(book.unit)").font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text)
                Spacer()
                ChapterLearnedTag(src: target.chapter.src, color: theme.accentColor)
            }
            if last {
                FinishButton(pack: pack, finish: {
                    clock.settle()
                    FinishedStore.shared.markFinished(pack)
                    Stats.shared.recompute()
                    finishReplay = false; showFinish = true
                }, replay: { clock.settle(); finishReplay = true; showFinish = true })
            } else if let n = nextC {
                Button { nav?.go(n.no, 0, nil) } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(book.isCollection || n.kind == "text" ? "下一篇" : "下一\(book.unit) · 第 \(Numerals.chinese(n.no)) \(book.unit)").font(Fonts.sys(12)).opacity(0.85)
                            Text(n.title).font(Fonts.song(18, bold: true)).multilineTextAlignment(.leading)
                            if let s = n.meta?.subtitle ?? n.meta?.idea { Text(s).font(Fonts.sys(13)).opacity(0.85).lineLimit(2).multilineTextAlignment(.leading) }
                        }
                        Spacer()
                        Image(systemName: "arrow.right")
                    }
                    .padding(18).frame(maxWidth: .infinity, alignment: .leading)
                    .background(theme.accentColor, in: RoundedRectangle(cornerRadius: 16)).foregroundStyle(.white)
                }
                .buttonStyle(.plain)
            }
            if let t = MindMapStore.tree(book), !book.isCollection {
                let here = !t.nodes(forChapter: no).isEmpty
                endAction(here ? "回到脑图" : "看脑图", sub: here ? "这一\(book.unit)在全书骨架里的位置" : "全书的骨架一张图看完",
                          icon: "point.3.connected.trianglepath.dotted") { openMap(focus: here ? no : nil) }
            }
            HStack {
                if let p = pack.chapters[safe: no - 2] {
                    Button { nav?.go(p.no, nil, nil) } label: {
                        Label(book.isCollection ? "上一篇：\(p.title)" : "上一\(book.unit):\(p.title)", systemImage: "arrow.left").lineLimit(1)
                    }
                    .font(Fonts.sys(14, weight: .medium)).foregroundStyle(theme.accentColor)
                } else if no == 1, let o = pack.overview {
                    Button { nav?.go(0, nil, nil) } label: { Label("回到总览：\(o.title)", systemImage: "arrow.left").lineLimit(1) }
                        .font(Fonts.sys(14, weight: .medium)).foregroundStyle(theme.accentColor)
                }
                Spacer()
                Button { sheet = .bookTOC } label: { Label("目录", systemImage: "list.bullet") }
                    .font(Fonts.sys(14, weight: .medium)).foregroundStyle(Ink.soft)
            }
        }
        .padding(.top, 48).padding(.bottom, 80)
        .frame(width: col, alignment: .leading)
        .frame(maxWidth: .infinity)
    }

    /// 全书总览的篇末:读完了总览,下一步是看脑图(全书骨架)或从第一章读起。
    private func overviewEnding(_ pack: BookPack, col: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 10) {
                RoundedRectangle(cornerRadius: 2).fill(theme.accentColor).frame(width: 4, height: 18)
                Text("读完总览").font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text)
                Spacer()
            }
            Text(MindMapStore.tree(book) == nil ? "全书的来龙去脉有了，接下来一章一章读。" : "全书的来龙去脉有了。可以先在脑图上把骨架走一遍，再一章一章读。")
                .font(Fonts.sys(14)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            if let first = pack.chapters.first {
                Button { nav?.go(first.no, BaihuaPos.get(book.id, first.no) ?? 0, nil) } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("从第一\(book.unit)读起").font(Fonts.sys(12)).opacity(0.85)
                            Text(first.title).font(Fonts.song(18, bold: true)).multilineTextAlignment(.leading)
                            if let s = first.meta?.summary ?? first.meta?.subtitle ?? first.meta?.idea {
                                Text(s).font(Fonts.sys(13)).opacity(0.85).lineLimit(2).multilineTextAlignment(.leading)
                            }
                        }
                        Spacer()
                        Image(systemName: "arrow.right")
                    }
                    .padding(18).frame(maxWidth: .infinity, alignment: .leading)
                    .background(theme.accentColor, in: RoundedRectangle(cornerRadius: 16)).foregroundStyle(.white)
                }
                .buttonStyle(.plain)
            }
            if let t = MindMapStore.tree(book) {
                endAction("看脑图", sub: "\(t.branches) 条主线 · \(t.count) 个节点", icon: "point.3.connected.trianglepath.dotted") { openMap(focus: nil) }
            }
            HStack {
                Spacer()
                Button { sheet = .bookTOC } label: { Label("目录", systemImage: "list.bullet") }
                    .font(Fonts.sys(14, weight: .medium)).foregroundStyle(Ink.soft)
            }
        }
        .padding(.top, 48).padding(.bottom, 80)
        .frame(width: col, alignment: .leading)
        .frame(maxWidth: .infinity)
    }

    /// 篇末的次要一步(回到脑图 / 看脑图):浅色整行,比「下一章」轻一档。
    private func endAction(_ title: String, sub: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).font(Fonts.sys(16, weight: .semibold)).foregroundStyle(theme.accentColor).frame(width: 24)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(Fonts.sys(15.5, weight: .semibold)).foregroundStyle(Ink.text)
                    Text(sub).font(Fonts.sys(12.5)).foregroundStyle(Ink.faint).lineLimit(1)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.horizontal, 16).padding(.vertical, 13)
            .background(theme.accentColor.opacity(0.07), in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(theme.accentColor.opacity(0.18), lineWidth: 1))
            .contentShape(RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
    }

    /// 脑图:从脑图里打开的这一章 → 退回那张脑图;否则在这一章上面盖一张(读那一章 = 退回来换章)。
    private func openMap(focus: Int?) {
        touch()
        if let back = mindMapReturn, let f = focus { back(f); return }
        clock.settle()
        mapFocus = MapFocus(ch: focus)
    }

    private var deepEnding: some View {
        VStack(spacing: 14) {
            Text("— 本篇完 —").font(Fonts.song(14)).foregroundStyle(Ink.faint).kerning(2)
            // 细粒度白话:同一章里的下一篇 / 上一篇
            if let i = subIndex, let go = subNav {
                if let n = subs[safe: i + 1] {
                    Button { go(n.key) } label: {
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("下一篇 · \(i + 2) / \(subs.count)").font(Fonts.sys(12)).opacity(0.85)
                                Text(n.name).font(Fonts.song(18, bold: true)).multilineTextAlignment(.leading)
                                if let s = n.essay.subtitle, !s.isEmpty { Text(s).font(Fonts.sys(13)).opacity(0.85).lineLimit(2).multilineTextAlignment(.leading) }
                            }
                            Spacer()
                            Image(systemName: "arrow.right")
                        }
                        .padding(18).frame(maxWidth: 560, alignment: .leading)
                        .background(theme.accentColor, in: RoundedRectangle(cornerRadius: 16)).foregroundStyle(.white)
                    }
                    .buttonStyle(.plain)
                    .padding(.horizontal, 22)
                }
                if let p = subs[safe: i - 1] {
                    Button { go(p.key) } label: { Label("上一篇：\(p.name)", systemImage: "arrow.left").lineLimit(1) }
                        .font(Fonts.sys(14, weight: .medium)).foregroundStyle(theme.accentColor)
                }
            }
            Button { dismiss() } label: {
                Label("回到原文", systemImage: "arrow.uturn.backward")
                    .font(Fonts.sys(15, weight: .semibold)).foregroundStyle(theme.accentColor)
                    .padding(.horizontal, 18).padding(.vertical, 11)
                    .background(theme.accentColor.opacity(0.1), in: Capsule())
            }
        }
        .padding(.top, 48).padding(.bottom, 80)
        .frame(maxWidth: .infinity)
    }

    // MARK: 悬浮件

    private func chrome(sideTOC: Bool) -> some View {
        HStack(spacing: 10) {
            float("chevron.left", label: bookMode ? "返回书桌" : "回到原文") { dismiss() }
            Spacer()
            if bookMode { float("highlighter", label: "划线与批注") { sheet = .marks } }
            ReadingSettingsButton(paging: false, onChange: { touch() }) {
                Image(systemName: "textformat.size").font(Fonts.sys(15, weight: .semibold)).frame(width: 38, height: 38)
                    .foregroundStyle(Ink.text)
                    .background(.ultraThinMaterial, in: Circle())
                    .shadow(color: .black.opacity(0.08), radius: 4, y: 1)
            }
            if bookMode {
                float("list.bullet", label: "目录") { sheet = .bookTOC }
            } else if let c = bh, !c.sections.isEmpty, !sideTOC {
                float("list.bullet", label: "目录") { sheet = .toc }
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 4)
    }

    private func float(_ icon: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(Fonts.sys(15, weight: .semibold)).frame(width: 38, height: 38)
                .foregroundStyle(Ink.text)
                .background(.ultraThinMaterial, in: Circle())
                .shadow(color: .black.opacity(0.08), radius: 4, y: 1)
        }
        .accessibilityLabel(label)
    }

    /// 读到哪儿:顶上一道细线(按块数算)。
    private func progressBar(_ c: BHChapter) -> some View {
        let n = max(c.blocks.count - 1, 1)
        let p = min(1, max(0, Double(top ?? 0) / Double(n)))
        return GeometryReader { g in
            Capsule().fill(theme.accentColor.opacity(0.85))
                .frame(width: max(0, g.size.width * p), height: 2.5)
                .animation(.easeOut(duration: 0.25), value: p)
        }
        .frame(height: 2.5)
        .opacity((top ?? -1) >= 0 ? 1 : 0)
        .animation(.easeInOut(duration: 0.2), value: (top ?? -1) >= 0)
    }

    private func currentSection(_ c: BHChapter) -> Int? { c.sections.last { $0.index <= (top ?? -1) }?.index }

    /// iPad 横屏:右边空白处常驻一份小目录,当前小节点亮。
    private func sideTOCView(_ c: BHChapter, _ proxy: ScrollViewProxy, _ a: UnitPoint, width: CGFloat) -> some View {
        let cur = currentSection(c)
        return VStack(alignment: .leading, spacing: 4) {
            Text("本篇").font(Fonts.sys(11, weight: .bold)).kerning(2).foregroundStyle(Ink.faint).padding(.bottom, 6)
            ForEach(c.sections, id: \.index) { s in
                Button { withAnimation(.easeInOut(duration: 0.35)) { top = s.index } } label: {
                    HStack(alignment: .top, spacing: 8) {
                        Capsule().fill(s.index == cur ? theme.accentColor : Ink.line).frame(width: 2.5, height: 16).padding(.top, 1)
                        Text(s.title).font(Fonts.sys(13, weight: s.index == cur ? .semibold : .regular))
                            .foregroundStyle(s.index == cur ? theme.accentColor : Ink.soft)
                            .lineLimit(2).multilineTextAlignment(.leading)
                    }
                }
                .buttonStyle(.plain)
                .padding(.vertical, 3)
            }
        }
        .frame(width: width, alignment: .leading)
        // 还停在题图上时也显示(此前要先滚一下才出来):压在题图上,垫一层纸色卡片免得字看不清
        .padding((top ?? -1) >= 0 ? 0 : 12)
        .background { if (top ?? -1) < 0 { RoundedRectangle(cornerRadius: 14).fill(theme.paperColor.opacity(0.88)) } }
        .animation(.easeInOut(duration: 0.25), value: (top ?? -1) >= 0)
        .animation(.easeInOut(duration: 0.2), value: cur)
    }

    @ViewBuilder private func sheetView(_ s: BHSheet, _ c: BHChapter, _ proxy: ScrollViewProxy, _ a: UnitPoint) -> some View {
        switch s {
        case .hl(let id):
            HighlightPanel(id: id) { sheet = .editNote(id) }      // 表单高度由面板按内容自己定
        case .editNote(let id):
            NoteEditor(id: id).presentationDetents([.medium, .large])
        case .bookTOC:
            if let pack {
                ArticleTOCSheet(book: book, pack: pack, current: no, sections: c.sections, currentSection: currentSection(c), pinnedHub: true,
                                openMap: book.mindmapNodes == nil ? nil : {
                                    sheet = nil
                                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { openMap(focus: nil) }
                                }) { pick in
                    sheet = nil
                    switch pick {
                    case .chapter(let n): if n != no { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { nav?.go(n, BaihuaPos.get(book.id, n), nil) } }
                    case .section(let i): DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { withAnimation(.easeInOut(duration: 0.35)) { top = i } }
                    case .block(let n, let b):
                        // 正文搜索的一处:本篇就地滚过去,别的章换过去落在那一块
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                            if n == no { withAnimation(.easeInOut(duration: 0.35)) { top = b } } else { nav?.go(n, b, nil) }
                        }
                    }
                }
            }
        case .concept(let id):
            StudyBrowser(book: book, pack: pack, start: .concept(id), accent: theme.accentColor) { loc, _ in
                // 卡里的「去那里」:收起表单,盖一层阅读页读那一章的原文(同交互件的「本书第几章」)
                sheet = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { openOriginal(loc.book, loc.ch) }
            }
        case .marks:
            if let pack {
                HighlightsSheet(book: book, pack: pack) { h in
                    sheet = nil
                    if h.no == no, h.layer == c.layer, let p = c.locate(h) {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { flashAt = (p.seg, p.start, p.end); top = p.seg; flashToken += 1 }
                    } else {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { nav?.go(h.no, nil, h.id) }
                    }
                }
            }
        case .toc:
            NavigationStack {
                List {
                    ForEach(c.sections, id: \.index) { s in
                        Button {
                            sheet = nil
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { withAnimation(.easeInOut(duration: 0.35)) { top = s.index } }
                        } label: {
                            HStack {
                                Text(s.title).font(Fonts.song(16)).foregroundStyle(Ink.text)
                                Spacer()
                                if s.index == currentSection(c) { Image(systemName: "bookmark.fill").foregroundStyle(theme.accentColor).accessibilityLabel("读到这里") }
                            }
                        }
                    }
                }
                .navigationTitle(c.title).navigationBarTitleDisplayMode(.inline)
            }
            .presentationDetents([.medium, .large])
        }
    }
}

extension BHChapter {
    /// 正文字数(估读时长用)。
    var charCount: Int { blocks.reduce(0) { $0 + $1.charCount } }
    var figCount: Int { blocks.filter { if case .fig(_, let f, let d) = $0 { return f != nil || d != nil } else { return false } }.count }
    var mediaCount: Int { blocks.filter { if case .video = $0 { return true } else { return false } }.count }
}

/// 章末页的白话深读入口:一张请人往里读的卡片。白话包还没到时先空着,到了自己出现。
/// 一章有几篇细粒度白话(诗经一首一篇、传习录一条一篇)时,下面再列几篇,「全部 N 篇」开选单。
struct DeepReadCard: View {
    let book: BookInfo
    let chapter: Chapter
    let open: () -> Void
    var openSub: (String) -> Void = { _ in }
    var showAll: () -> Void = {}
    var body: some View {
        VStack(spacing: 14) {
            chapterCard
            subsCard
        }
    }

    @ViewBuilder private var subsCard: some View {
        let subs = BaihuaStore.shared.subs(book, chapter.no)
        if !subs.isEmpty {
            let theme = book.theme
            let shown = Array(subs.prefix(5))
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 6) {
                    Image(systemName: "book.pages").font(Fonts.sys(11, weight: .bold))
                    Text("往深里读 · 本\(book.unit) \(subs.count) 篇\(book.deepLabel)").font(Fonts.sys(12, weight: .bold)).kerning(1.5)
                }
                .foregroundStyle(theme.accentColor)
                .padding(.bottom, 8)
                ForEach(shown) { s in
                    Button { openSub(s.key) } label: { SubEssayRow(book: book, chapter: chapter.no, sub: s, compact: true) }
                        .buttonStyle(.plain)
                    if s.key != shown.last?.key { Divider().overlay(Ink.line) }
                }
                if subs.count > shown.count {
                    Button(action: showAll) {
                        HStack(spacing: 4) {
                            Text("全部 \(subs.count) 篇").font(Fonts.sys(14, weight: .semibold))
                            Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold))
                        }
                        .foregroundStyle(theme.accentColor)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 12)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(theme.accentColor.opacity(0.3), lineWidth: 1))
        }
    }

    @ViewBuilder private var chapterCard: some View {
        if let c = BaihuaStore.shared.chapter(book, chapter.no) {
            let theme = book.theme
            Button(action: open) {
                HStack(spacing: 0) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) {
                            Image(systemName: "book.pages").font(Fonts.sys(11, weight: .bold))
                            Text("往深里读 · \(book.deepLabel)").font(Fonts.sys(12, weight: .bold)).kerning(1.5)
                        }
                        .foregroundStyle(theme.accentColor)
                        Text(c.title).font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text).multilineTextAlignment(.leading)
                        if let s = c.subtitle, !s.isEmpty {
                            Text(s).font(Fonts.sys(14)).lineSpacing(4).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).lineLimit(3)
                        }
                        HStack(spacing: 12) {
                            Text("约 \(max(1, c.charCount / 450)) 分钟" + (c.figCount > 0 ? " · \(c.figCount) 张图解" : "")).font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                            Spacer()
                            HStack(spacing: 4) {
                                Text("读下去").font(Fonts.sys(14, weight: .semibold))
                                Image(systemName: "arrow.right").font(Fonts.sys(12, weight: .bold))
                            }
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14).padding(.vertical, 8)
                            .background(theme.accentColor, in: Capsule())
                        }
                        .padding(.top, 4)
                    }
                    .padding(18)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .background {
                    ZStack(alignment: .trailing) {
                        Ink.card
                        if let img = ArtStore.shared.image(book, .head(chapter.no)) {
                            Image(uiImage: img).resizable().scaledToFill().frame(width: 220).clipped()
                                .accessibilityHidden(true)
                                .mask(LinearGradient(colors: [.clear, .black.opacity(0.55)], startPoint: .leading, endPoint: .trailing))
                                .opacity(0.7)
                        }
                        LinearGradient(colors: [theme.accentColor.opacity(0.08), .clear], startPoint: .topLeading, endPoint: .bottomTrailing)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 18))
                .overlay(RoundedRectangle(cornerRadius: 18).stroke(theme.accentColor.opacity(0.3), lineWidth: 1))
                .shadow(color: theme.accentColor.opacity(0.12), radius: 12, y: 4)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(book.deepLabel):\(c.title)")
        }
    }
}

/// 细粒度白话的一行:原文题名(大)+ 白话题目 / 副题(小)+ 分钟;有划线标个数。
struct SubEssayRow: View {
    let book: BookInfo
    let chapter: Int
    let sub: BHSub
    var compact = false
    var current = false
    var body: some View {
        let marks = HighlightStore.shared.inChapter(book: book.id, no: chapter).filter { $0.layer == sub.essay.layer }.count
        HStack(alignment: .top, spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text(sub.name).font(Fonts.song(compact ? 16 : 17, bold: true)).foregroundStyle(current ? book.theme.accentColor : Ink.text)
                    .multilineTextAlignment(.leading).lineLimit(2)
                if let s = sub.essay.subtitle, !s.isEmpty {
                    Text(s).font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(compact ? 1 : 2).multilineTextAlignment(.leading)
                }
            }
            Spacer(minLength: 6)
            if marks > 0 {
                HStack(spacing: 2) {
                    Image(systemName: "highlighter").font(Fonts.sys(10, weight: .medium))
                    Text("\(marks)").font(Fonts.num(11, weight: .semibold))
                }
                .foregroundStyle(HLColor.markColor(0)).padding(.top, 3)
            }
            Text("\(max(1, sub.essay.charCount / 450)) 分").font(Fonts.num(11, weight: .medium)).foregroundStyle(Ink.faint).padding(.top, 3)
        }
        .padding(.vertical, compact ? 9 : 4)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// 一章的白话选单:章级那篇(有就在最上面)+ 各篇细粒度白话;正读到的那一首标出来、滚到它。
struct SubEssaySheet: View {
    let book: BookInfo
    let chapter: Chapter
    /// 正读到的段(落在哪一篇的段区间里,那一篇标「正在读」)
    var seg: Int?
    let pick: (String?) -> Void
    @State private var query = ""
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        let subs = BaihuaStore.shared.subs(book, chapter.no)
        let whole = BaihuaStore.shared.chapter(book, chapter.no)
        let q = query.trimmingCharacters(in: .whitespaces)
        let shown = q.isEmpty ? subs : subs.filter { $0.name.contains(q) || $0.essay.title.contains(q) }
        let here = seg.flatMap { s in subs.first { s >= $0.from && s < $0.to }?.key }
        NavigationStack {
            ScrollViewReader { proxy in
                List {
                    if let whole, q.isEmpty {
                        Section {
                            Button { pick(nil) } label: {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(whole.title).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                                    Text("本\(book.unit)总说 · 约 \(max(1, whole.charCount / 450)) 分钟").font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    Section {
                        ForEach(shown) { s in
                            Button { pick(s.key) } label: { SubEssayRow(book: book, chapter: chapter.no, sub: s, current: s.key == here) }
                                .buttonStyle(.plain)
                                .listRowBackground(s.key == here ? book.theme.accentColor.opacity(0.08) : nil)
                                .id(s.key)
                        }
                    } header: {
                        Text("\(subs.count) 篇").font(Fonts.sys(12, weight: .semibold)).foregroundStyle(Ink.soft).textCase(nil)
                    }
                }
                .listStyle(.insetGrouped)
                .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .automatic), prompt: "篇名")
                .onAppear { if let here { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { proxy.scrollTo(here, anchor: .center) } } }
            }
            .navigationTitle(chapter.title.isEmpty ? book.deepLabel : "\(chapter.title) · \(book.deepLabel)").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("关闭") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

extension BHBlock {
    /// 这一块的字数(估读时长、记字数用)。
    var charCount: Int {
        switch self {
        case .lead(let x), .p(let x), .h2(let x), .h3(let x), .pull(let x): return x.count
        case .quote(let o, let tr): return (o?.count ?? 0) + (tr?.count ?? 0)
        case .cite(let x, _): return x.count
        case .callout(_, _, let i), .steps(let i), .list(_, let i): return i.reduce(0) { $0 + $1.count }
        case .ask(let q, let a): return q.count + a.count
        case .outline(let n): func w(_ n: [BHNode]) -> Int { n.reduce(0) { $0 + $1.x.count + w($1.children) } }; return w(n)
        default: return 0
        }
    }
}
