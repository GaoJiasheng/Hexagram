import SwiftUI

/// 阅读页上弹出的各种面板(同一时刻只有一个)。
enum ReaderSheet: Identifiable {
    /// note:注与它在哪(章、段;阅读页点出来的都有)——认它是不是某条典故的用处。
    case note(Note, StudyPack.Loc?), toc, marks, find(String), hl(String), editNote(String), subs(Int), card(StudyCardRef), study(StudyRoute), paths
    var id: String {
        switch self {
        case .paths: return "paths"
        case .study(let r): return "study:" + r.id
        case .subs(let n): return "subs:\(n)"
        case .note(let n, let at): return "note:" + n.id + (at.map { ":\($0.ch):\($0.seg ?? -1)" } ?? "")
        case .card(let c): return "card:" + c.id
        case .toc: return "toc"
        case .marks: return "marks"
        case .find(let q): return "find:" + q
        case .hl(let i): return "hl:" + i
        case .editNote(let i): return "edit:" + i
        }
    }
}

/// 从查本书结果打开另一本书。
struct OtherReader: Identifiable {
    let id = UUID()
    let model: ReaderModel
}

struct ReaderScreen: View {
    @State var model: ReaderModel
    @Environment(\.dismiss) private var dismiss
    @State private var sheet: ReaderSheet?
    @State private var other: OtherReader?
    @State private var showFinish = false
    /// 已学完的书再看账单:不再盖一次印的那套全程,直接落定。
    @State private var finishReplay = false
    @AppStorage("desk.hlColor") private var lastColor = 0
    @AppStorage("desk.showArt") private var showArt = true
    @AppStorage(TextSize.key) private var textSize = TextSize.standard.rawValue
    @AppStorage(ReadingFont.key) private var fontRaw = ReadingFont.song.rawValue
    @AppStorage(PageTurn.key) private var turnRaw = PageTurn.standard.rawValue
    @Environment(\.colorScheme) private var scheme
    @Environment(\.scenePhase) private var phase
    @Environment(\.horizontalSizeClass) private var hSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// iPad 上轻点划线:不用整张表单,在页面下方浮一张合身的小卡片。
    @State private var hlCard: String?
    /// iPad 横屏:目录做成右侧侧栏,不用表单。
    @State private var tocPanel = false
    /// 仿真翻页:纸、正文区、页脚、声明条在阅读页上的位置(见 pagedReader)
    @State private var curlFrames = CurlFrames.Measured()
    @State private var wide = false
    /// 正开着的白话深读(全屏盖在阅读页上)。
    @State private var deep: BaihuaTarget?
    /// 正开着的背诵(「背这一章」,全屏)。
    @State private var recite: ReciteTarget?
    /// 正开着的沉浸阅读(「静」,全屏;见 Reader/Zen)。
    @State private var zen: ZenTarget?
    /// 点开的互指预览条(页面底部浮出)。
    @State private var peek: XrefPeek?
    /// 轻点一段、展开的译文在本页露不出来时浮出的译文卡(见 TransCard.swift)。
    @State private var transCard: TransCardState?
    // 手势(docs/desk-gestures.md)
    /// 上滑合书:整页往上挪了多少(≤ 0);过了线 liftArmed
    @State private var lift: CGFloat = 0
    @State private var liftArmed = false
    @State private var screenH: CGFloat = 800
    /// 双指捏合时预览的字号档(松手才真换、才重排)
    @State private var pinchLevel: Int?
    /// 点页面中间:右上的悬浮按钮收起(旁白开着时不收)
    @State private var chromeHidden = false
    /// 首次的轻提示
    @State private var tip: String?
    /// iPad 划线小卡下拉、目录侧栏右推时跟手挪的距离
    @State private var cardDrag: CGFloat = 0
    @AppStorage(DeskGesture.tapChrome.key) private var tapChromeOn = true
    @AppStorage(NoteLines.conceptOnlyKey) private var conceptOnly = false
    @AppStorage(TuLines.key) private var showTu = true
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
    private var sync: SyncEngine { .shared }

    var theme: BookTheme { model.book.theme }

    /// 仿真翻页:整屏这张纸一起翻(四边留白、页脚、底子都在纸上;微信读书那样)。减弱动态效果时按滑动。
    private var curlMode: Bool { turnRaw == PageTurn.curl.rawValue && !reduceMotion }
    /// 仿真翻页的纸铺满整屏,正文、页脚、声明条仍在原来的位置:三处的位置在这个坐标系里量(见 CurlFrames)
    private static let pageSpace = "desk.reader.page"

    var body: some View {
        let p = GestureRules.exitProgress(dy: lift, height: screenH)
        return ZStack(alignment: .bottom) {
            // 上滑合书时页面底下露出的一行(底下是书桌:阅读页的弹出底色是透明的)
            if lift < 0 { liftHint(p) }
            page
                // 平时不裁(放大到盖住安全区:纸与插画是铺进安全区的,照框裁会在屏底露出一条书桌);上滑时才裁成圆角卡
                .clipShape(RoundedRectangle(cornerRadius: lift < 0 ? 28 * min(1, p * 2) : 0, style: .continuous).inset(by: lift < 0 ? 0 : -400))
                .shadow(color: .black.opacity(lift < 0 ? 0.25 * Double(min(1, p * 2)) : 0), radius: 24, y: 8)
                .scaleEffect(1 - 0.06 * p, anchor: .bottom)
                .offset(y: lift)
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { screenH = $0 }
        .presentationBackground(.clear)
        .overlay(alignment: .top) { if let l = pinchLevel { pinchHUD(l) } }
        .overlay(alignment: .bottom) {
            if let t = tip {
                GestureTip(text: t) { closeTip() }
                    .padding(.horizontal, 20).padding(.bottom, 66)
            }
        }
        .accessibilityAction(.escape) { dismiss() }      // 旁白两指划 Z:同上滑合书 / 左上返回
        .onAppear { showTipOnce() }
    }

    private var page: some View {
        // 仿真翻页、排版已完:翻页控件铺满整屏(下面 ZStack 的最上一层),版面这一栏只用来量位置——
        // 正文区的大小(pageSize)照旧由这一栏的 GeometryReader 定,分页一个字不变
        let paperTurn = curlMode && model.building == nil
        return ZStack {
            backdrop.accessibilityHidden(true)      // 底子与插画只是装饰
            VStack(spacing: 0) {
                Color.clear.frame(height: 46)     // 给左上、右上的悬浮按钮让出一条,不设整栏
                // 伪书(读法包 kind == forgery):章题上方常驻的「⚠ 托名 · 疑现代伪作」已说了同一件事、且点得开辨伪总卡,不再叠这条灰条;
                // 读法包还没下到时照旧出(书首页的声明不受影响)
                if let d = disclaimerLines {
                    // 书包的声明:每章第一页顶上一条;别的页留着同样的高度(页面大小不变,不触发重排)
                    // 仿真翻页时这一条画在每页纸上(第一页才有),这里只占位、量位置
                    disclaimerBanner(d)
                        .opacity(paperTurn ? 0 : model.current.page == 0 ? 1 : 0)
                        .animation(.easeInOut(duration: 0.2), value: model.current.page == 0)
                        .accessibilityHidden(paperTurn)
                        .onGeometryChange(for: CGRect.self) { $0.frame(in: .named(Self.pageSpace)) } action: { curlFrames.banner = $0 }
                }
                GeometryReader { geo in
                    // 字号跟着屏宽走:手机 22 上下,各尺寸 iPad 30–34;一行约二十来个字,不拉成长条。
                    // iPad 横屏(正文区宽 ≥ 900 且宽 > 高)摊成左右两栏:每栏约 18–20 字,中缝 56,字号封顶 30。
                    let margin: CGFloat = geo.size.width > 600 ? 64 : 26
                    let avail = geo.size.width - margin * 2
                    let cols = avail >= 900 && geo.size.width > geo.size.height ? 2 : 1
                    let gutter: CGFloat = 56
                    let colAvail = (avail - gutter) / 2
                    let auto = cols == 2 ? min(30, max(22, floor(colAvail / 18))) : min(34, max(22, floor(geo.size.width / 22)))
                    let font = floor(auto * TextSize.of(textSize).scale)        // 字号四档(本机设置)
                    let w = cols == 2 ? floor(min(colAvail, font * 20)) * 2 + gutter : min(avail, font * 24)
                    let size = CGSize(width: floor(w), height: floor(geo.size.height - 8))
                    let face = ReadingFont.resolve(fontRaw)
                    // 超大章分片排版时(走查 P-1 的尾巴):正文的位置先让给进度,排好再换回来。
                    // 排版没完不碰 model.layout(…) —— 碰一下就会在主线程上整章排一遍,正是要治的那件事
                    ZStack {
                        if let p = model.building {
                            // 头 0.25 秒先不出进度条(短章一晃就排完了,不必闪一下)
                            if model.buildVisible {
                                LayoutProgressView(progress: p, accent: theme.accentColor, cancel: model.canCancelBuild ? { model.cancelBuild() } : nil)
                            } else {
                                Color.clear
                            }
                        } else if !curlMode {
                            pagedReader(curl: false)
                        } else {
                            Color.clear      // 仿真翻页:纸在上面一层,这里只量位置
                        }
                    }
                        .onAppear { model.relayout(size: size, fontSize: font, columns: cols, face: face) }
                        .onChange(of: size) { _, s in model.relayout(size: s, fontSize: font, columns: cols, face: face) }
                        .onChange(of: font) { _, f in model.relayout(size: size, fontSize: f, columns: cols, face: face) }   // 换字号:重排,落回同一段
                        .onChange(of: face) { _, f in model.relayout(size: size, fontSize: font, columns: cols, face: f) }   // 换字体:同上
                        .onChange(of: showTu) { _, v in model.setShowTu(v) }
                        .onChange(of: conceptOnly) { _, v in model.setConceptOnly(v) }   // 只显概念词:注的线在排版里,重排
                }
                .onGeometryChange(for: CGRect.self) { $0.frame(in: .named(Self.pageSpace)) } action: { curlFrames.text = $0 }
                // 仿真翻页时页脚画在每页纸上(页码本来就随页变),这一份只占位、量位置
                footer(model.current)
                    .opacity(paperTurn ? 0 : 1)
                    .allowsHitTesting(!paperTurn)
                    .accessibilityHidden(paperTurn)
                    .onGeometryChange(for: CGRect.self) { $0.frame(in: .named(Self.pageSpace)) } action: { curlFrames.footer = $0 }
            }
            if paperTurn {
                pagedReader(curl: true)
                    .ignoresSafeArea()
                    // 量到的框是安全区里那一块(铺进安全区不算在内),纸的真位置再往四边各让出安全区
                    .onGeometryChange(for: CGRect.self) { g in
                        let f = g.frame(in: .named(Self.pageSpace)), i = g.safeAreaInsets
                        return CGRect(x: f.minX - i.leading, y: f.minY - i.top, width: f.width + i.leading + i.trailing, height: f.height + i.top + i.bottom)
                    } action: { curlFrames.paper = $0 }
            }
        }
        .coordinateSpace(.named(Self.pageSpace))
        .overlay(alignment: .top) {
            // 点纸中间收起时整条拿掉(不只是透明:语音控制、切换控制也不该点到看不见的钮);旁白开着时从不收
            if !chromeHidden || voiceOver { chrome.transition(.opacity) }
        }
        .overlay(alignment: .bottom) { remoteBanner }
        .overlay(alignment: .bottomLeading) { backButton }
        .overlay(alignment: .bottom) {
            XrefPeekBar(book: model.book, pack: model.pack, accent: theme.accentColor, peek: $peek) { loc in
                withAnimation(.easeOut(duration: 0.2)) { peek = nil }
                goTo(loc)
            }
        }
        .overlay {
            if let c = transCard {
                TransCardLayer(card: c, accent: theme.accentColor, expand: {
                    closeTransCard()
                    model.touch()
                    if c.inline { model.toggle(seg: c.seg, inChapter: c.ch, pulse: true) } else { model.expandInline(seg: c.seg, inChapter: c.ch) }
                }, close: { closeTransCard() })
            }
        }
        .overlay { highlightCard }
        .highlightUndoBar(enabled: sheet == nil)
        .overlay { tocSidePanel }
        .onGeometryChange(for: Bool.self) { $0.size.width > $0.size.height && $0.size.width >= 900 } action: { wide = $0; if !$0 { tocPanel = false } }
        .sheet(item: $sheet) { s in sheetView(s) }
        .fullScreenCover(isPresented: $showFinish) { FinishScreen(book: model.book, stats: Stats.shared.finishStats(model.book), replay: finishReplay,
                                                                     onDone: finishReplay ? nil : { showFinish = false; DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { dismiss() } }) }
        .background { Color.clear.fullScreenCover(item: $other) { o in ReaderScreen(model: o.model) } }
        .background { Color.clear.fullScreenCover(item: $deep) { t in DeepScreen(target: t) } }
        .background { Color.clear.fullScreenCover(item: $recite) { t in ReciteScreen(target: t) } }
        .background {
            // 沉浸阅读:计时、续读照旧记在这本书上(model.zenLand),所以阅读页不暂停;收起时落回最后读到的那一段
            Color.clear.fullScreenCover(item: $zen, onDismiss: { model.zenExit() }) { t in
                ZenScreen(model: model, target: t) { loc in
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { goTo(loc) }
                }
            }
        }
        .task { await BaihuaStore.shared.ensure(model.book) }
        .task { await StudyStore.ensure(model.book) }      // 清单上的读法包换了新版就补下(下不到照旧用本机 / 随 App 带的)
        .task { await BaseStore.shared.ensure(model.book) }      // 组包同理(只有挂了概念层的书有)
        .onChange(of: HighlightStore.shared.version) { _, _ in model.syncHighlights() }
        .onChange(of: StudyStore.Signal.shared.version) { _, _ in model.reloadStudy() }      // 读法包刚下好(加书后立即开读):按新包重排
        .onChange(of: BaseStore.shared.packVersion) { _, _ in model.reloadStudy() }         // 组包刚下好同理(章首前置条在排版里)
        .onAppear { model.resume() }
        .onDisappear { model.pause(leaving: true) }
        .onChange(of: phase) { _, p in if p == .active { if other == nil && deep == nil { model.resume() } } else { model.pause() } }
        .onChange(of: other == nil) { _, none in if none { model.resume() } else { model.pause() } }   // 叠开的另一本书自己计时
        .onChange(of: deep == nil) { _, none in if none { model.resume() } else { model.pause() } }    // 白话深读自己计时(记在同一章)
        .onChange(of: recite == nil) { _, none in if none { model.resume() } else { model.pause() } }  // 背诵自己计时
        .onChange(of: sheet?.id) { _, _ in model.touch(); markTerm() }
        .onReceive(NotificationCenter.default.publisher(for: ArtStore.tuArrived)) { _ in model.redrawArt() }     // 原文旁的插图下到了
        .onChange(of: sheet == nil) { _, closed in if closed { model.redrawChips() } }     // 读过一张概念卡回来:章首前置条上那一签变淡
        .onChange(of: model.current) { _, _ in if peek != nil { withAnimation(.easeOut(duration: 0.2)) { peek = nil } } }   // 翻走了就收起预览条
        .onChange(of: model.layoutVersion) { _, _ in closeTransCard() }      // 翻页、重排(转屏、换字号、全部展开):译文卡的位置作废
        .onChange(of: showFinish) { _, on in if !on { model.resume() } }
        #if DEBUG
        .onAppear { debugOpen() }
        #endif
    }

    /// 这本书的声明(每章第一页顶上那一条);伪书已有常驻的托名标记,不再叠。
    private var disclaimerLines: [String]? {
        guard let d = model.book.disclaimers, !d.isEmpty, StudyStore.pack(model.book.id)?.isForgery != true else { return nil }
        return d
    }

    /// 声明条(定高):阅读页那一份与仿真翻页每页纸上那一份同一个样子。
    private func disclaimerBanner(_ d: [String]) -> some View {
        // 定高随系统字号按比例放(默认档仍是 每行 18 + 16);字放大后一行放不下的缩一点,不折行顶出灰条
        let h = CGFloat(d.count) * Fonts.scaled(18, .caption1, grow: Fonts.growGrid) + 16
        return DisclaimerBanner(lines: d, compact: true, oneLine: TextScale.shared.isLarge)
            .frame(maxWidth: 640)
            .padding(.horizontal, 24)
            .frame(height: h)
    }

    /// 翻页控件。仿真时铺满整屏(纸连同四边、页脚、底子一起翻),每页的正文、页脚、声明条放回版面上原来的位置。
    private func pagedReader(curl: Bool) -> some View {
        PagedReader(model: model, version: model.layoutVersion, curl: curl, backdrop: curl ? { r in pageBackdrop(r) } : nil,
                    frames: curl ? curlFrames.relative : nil,
                    pageFooter: curl ? { r in AnyView(footer(r)) } : nil,
                    pageBanner: curl ? { r in
                        guard r.page == 0, let d = disclaimerLines else { return nil }
                        return AnyView(disclaimerBanner(d))
                    } : nil,
                    onNote: { n, at in if closePeek() { return }; model.touch(); sheet = .note(n, at) },
                    onCard: { k in
                        if closePeek() { return }
                        model.touch()
                        if let e = StudyEntry(k) {
                            // 筛读略掉的那一行:就地展开这一处
                            if case .fold(let c, let a, let b) = e { UIImpactFeedbackGenerator(style: .light).impactOccurred(); model.unfold(ch: c, from: a, to: b); return }
                            if case .cmp(let c, let s) = e { sheet = .study(.cmp((StudyStore.pack(model.book.id)?.cmps(ch: c, seg: s) ?? []).map(\.id))); return }
                            sheet = StudyRoute(e).map { .study($0) }
                        } else { openCard(k) }
                    },
                    onSeg: { r, seg, anchor in
                        if closePeek() { return }       // 预览条开着时,点正文别处只是收起它
                        model.touch()
                        // 旁白的「看译文」动作(没有位置):照旧就地展开 / 收起
                        guard let anchor else { model.toggle(seg: seg, inChapter: r.ch, pulse: true); return }
                        // 露得出就就地展开(停在本页、新露出的译文轻亮一下);露不出就不动正文,在这一段旁边出译文卡
                        switch model.tapSeg(seg, inChapter: r.ch) {
                        case .none: return
                        case .toggled: UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        case .card(let t, let inline):
                            UIImpactFeedbackGenerator(style: .light).impactOccurred()
                            model.tintSeg(seg, inChapter: r.ch)
                            withAnimation(.easeOut(duration: 0.18)) { transCard = TransCardState(ch: r.ch, seg: seg, text: t, anchor: anchor, inline: inline) }
                        }
                    },
                    endPage: { r in AnyView(endPage(r)) },
                    onHighlight: { id in
                        if closePeek() { return }
                        model.touch()
                        if hSize == .regular { withAnimation(.spring(duration: 0.3)) { hlCard = id } } else { sheet = .hl(id) }
                    },
                    onMenu: { r, a in model.touch(); menu(r, a) },
                    onXref: { t in
                        model.touch()
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        withAnimation(.spring(duration: 0.3)) { peek = XrefPeek(tokens: t) }
                    },
                    onSpeaker: { w in if closePeek() { return }; model.touch(); openSpeaker(w) },
                    onCite: { t in
                        // 引书的「诗云」:同一处的跨书互指,同点那几个字
                        model.touch()
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        withAnimation(.spring(duration: 0.3)) { peek = XrefPeek(tokens: [t]) }
                    },
                    onPaper: { z in paperTap(z) },
                    onLift: { ph in liftChanged(ph) },
                    onPinch: { ph in pinchChanged(ph) })
            .id(curl)       // 换翻页方式:重建翻页控制器,停在同一页
    }

    /// 观数各书:点开看过注的词记一笔,回来那道线就收了。
    private func markTerm() {
        if case .note(let n, _) = sheet, StudyStore.pack(model.book.id)?.base == TermSeen.group { TermSeen.mark(n.k) }
    }

    @ViewBuilder private func sheetView(_ s: ReaderSheet) -> some View {
        switch s {
        case .note(let n, let at):
            // 注的词是组包里的一个概念(名字或别称):走表单栈,顶上多一条「概念 · 伤官 ›」,点了进概念卡、能退回这条注(规格 §6.3);
            // 这一处是组包里某条典故的用处(同书同章同段、k 相合):同样走表单栈,顶上一条「典故 · 尾生抱柱 ›」(规格 §6.7)
            if noteHasBase(n, at) { studyBrowser(.note(n, at)) }
            else {
                // 注的词同时是一条互指的一头(系辞下「盖取诸离」:注与互指落在同几个字上,轻点先出注,互指点不到):
                // 注底下给一行「所解 · 离」,点了收起注、出互指预览条
                let xt = noteXrefs(n, at)
                NoteSheet(note: n, accent: theme.accentColor, xref: xt.isEmpty ? nil : xrefLine(xt)) {
                    sheet = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { withAnimation(.spring(duration: 0.3)) { peek = XrefPeek(tokens: xt) } }
                }
            }     // 表单高度按内容定(此前写死 200 / 380,短注下面空一大块)
        case .card(let c):
            studyBrowser(.card(c))
        case .paths:
            PathSheet(book: model.book, pack: model.pack, current: model.pathKey, currentChapter: model.current.ch, pick: { k in
                withAnimation(.easeOut(duration: 0.2)) { model.setPath(k) }
            }, restart: { model.goToPathStart() })
        case .study(let r):
            studyBrowser(r)
        case .toc:
            TOCSheet(model: model, pick: { ch in sheet = nil; model.jumpFromTOC(toChapter: ch) },
                     openIndex: { k in sheet = .study(.index(k)) })
        case .marks:
            HighlightsSheet(book: model.book, pack: model.pack) { h in
                sheet = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                    if h.isBaihua { openDeep(h.no, sub: h.baihuaSub, flash: h.id) } else { model.go(to: h) }
                }
            }
        case .find(let q):
            FindSheet(query: q, book: model.book, pack: model.pack) { hit in
                sheet = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { open(hit) }
            }
        case .hl(let id):
            HighlightPanel(id: id) { sheet = .editNote(id) }      // 表单高度由面板按内容自己定
        case .editNote(let id):
            NoteEditor(id: id).presentationDetents([.medium, .large])
        case .subs(let no):
            SubEssaySheet(book: model.book, chapter: model.chapter(no), seg: no == model.current.ch ? model.currentSeg : nil) { key in
                sheet = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                    deep = BaihuaTarget(book: model.book, chapter: model.chapter(no), sub: key, block: nil, flash: nil)
                }
            }
        }
    }

    /// 说明卡 / 汇读 / 第二目录的表单;点了一处:关表单、跳过去(记「回到原处」),从汇读来的进入顺着读。
    private func studyBrowser(_ r: StudyRoute) -> some View {
        // 按步分开显示的章:「在读」那一步按页首的 (段, 偏移) 判;别的章照旧按页首段
        let head = !model.isLaidOut || model.isEndPageSafe ? nil : model.layout(model.current.ch).stepStarts.flatMap { _ in model.layout(model.current.ch).firstPos(page: model.current.page) }
        return StudyBrowser(book: model.book, pack: model.pack, start: r, accent: theme.accentColor, startDetent: .medium,
                     here: model.isEndPageSafe ? nil : StudyPack.Loc(ch: model.current.ch, seg: head?.seg ?? model.currentSeg), hereOff: head?.off ?? 0,
                     litHere: litLines) { loc, trail in
            sheet = nil
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { goTo(loc, trail: trail) }
        }
    }

    /// 跳到一处:本书的就地跳(记「回到原处」,带 trail 的顺着读);别的书的(跨书落点)打开那本书的阅读页,页脚「回到《本书》」。
    private func goTo(_ loc: StudyPack.Loc, trail: ReaderModel.Trail? = nil) {
        if loc.isForeign(to: model.book.id) {
            guard let m = model.crossModel(to: loc) else { return }
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            other = OtherReader(model: m)
            return
        }
        model.follow(loc.local, trail: trail)
    }

    /// 与这条注落在同几个字上的互指(读法包 xrefs 的出发处 / 被指处、backrefs),记号同排版里的 .deskXref。
    private func noteXrefs(_ n: Note, _ at: StudyPack.Loc?) -> [String] {
        guard let at, let seg = at.seg, let study = StudyStore.pack(model.book.id) else { return [] }
        let hit: (StudyPack.Loc) -> Bool = { l in
            guard l.book == nil || l.book == model.book.id, l.ch == at.ch, l.seg == seg, let k = l.k, !k.isEmpty else { return false }
            return k.contains(n.k) || n.k.contains(k)
        }
        var out: [String] = []
        for (i, x) in study.xrefs.enumerated() {
            if hit(x.from) { out.append("f\(i)") }
            if hit(x.to) { out.append("t\(i)") }
        }
        for (i, b) in study.backrefs.enumerated() where hit(b.at) { out.append("b\(i)") }
        return out
    }

    /// 注底下那一行的字:「所解 · 离为火」(几条的只说第一条,另注「等 N 处」)。
    private func xrefLine(_ toks: [String]) -> String {
        guard let study = StudyStore.pack(model.book.id), let p = toks.first.flatMap(XrefRef.init)?.peer(study) else { return "互指" }
        let place = p.other.isForeign(to: model.book.id) ? CrossBook.line(p.other) : StudyPlace.name(model.book, model.pack, ch: p.other.ch)
        return XrefRef.kindLabel(p.kind, reverse: p.reverse) + " · " + place + (toks.count > 1 ? " 等 \(toks.count) 处" : "")
    }

    /// 这条注要不要走表单栈:注的词是组包里的概念,或这一处是组包里某条典故的用处。没有组包、组包里两样都没有的书照旧出注释气泡。
    private func noteHasBase(_ n: Note, _ at: StudyPack.Loc?) -> Bool {
        guard let base = BaseStore.shared.pack(for: model.book.id) else { return false }
        if base.concept(named: n.k) != nil { return true }
        guard base.hasAllusions, let at, let seg = at.seg else { return false }
        return !base.allusions(book: model.book.id, ch: at.ch, seg: seg, k: n.k).isEmpty
    }

    /// 点了一张卡(排版里 .deskCard 的值)。周易卦里的爻题(「line|九二」)出爻位卡;其余照旧是说明卡。
    private func openCard(_ k: String) {
        let ref = StudyCardRef(book: model.book.id, raw: k)
        let ch = model.current.ch
        if ref.key == "line", let t = ref.lineTitle, model.chapter(ch).gua != nil, let pos = GuaRules.position(ofTitle: t) {
            sheet = .study(.yao(ch, pos)); return
        }
        sheet = .card(ref)
    }

    /// 周易:当前这一页上有哪几爻的爻辞 / 小象(页脚小卦画与卦画表单亮这几道)。章末页、卦辞 / 彖 / 大象 / 文言页是空集。
    private var litLines: Set<Int> { litLines(model.current) }
    private func litLines(_ r: PageRef) -> Set<Int> {
        guard model.isLaidOut, !model.isEndPage(r) else { return [] }
        let c = model.chapter(r.ch)
        guard c.gua != nil else { return [] }
        return GuaPlace.lit(c, segs: model.layout(r.ch).segs(onPage: r.page))
    }

    /// 页脚左侧的小卦画(六十四卦各章;十翼不出)。筛读条、顺着读条占着页脚时不出(调用处只在通常的页脚里放它)。
    @ViewBuilder private func footerGua(_ r: PageRef) -> some View {
        if model.isLaidOut, let g = model.chapter(r.ch).gua, g.binary.count == 6 {
            MiniGuaButton(binary: g.binary, name: g.name, lit: litLines(r), accent: theme.accentColor) {
                model.touch(); sheet = .study(.gua(r.ch))
            }
        }
    }

    /// 穷通宝鉴(观数第 4 批):这一页落在调候矩阵哪一格(「丙日 · 正月」),点了打开矩阵、停在那一格。读到哪一节跟到哪一节。
    @ViewBuilder private func footerTiaohou(_ r: PageRef) -> some View {
        if model.book.id == "qiongtong", model.isLaidOut, !model.isEndPage(r),
           let t = BaseStore.shared.pack(for: model.book.id)?.tiaohou,
           let first = model.layout(r.ch).segs(onPage: r.page).min(),
           let cap = TiaohouMatrix.caption(t, ch: r.ch, firstSeg: first) {
            Button { model.touch(); UIImpactFeedbackGenerator(style: .light).impactOccurred(); sheet = .study(.form(cap.key)) } label: {
                HStack(spacing: 4) {
                    Image(systemName: "square.grid.3x3").font(Fonts.sys(10.5, weight: .semibold, grow: Fonts.growGrid))
                    Text(cap.label).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).lineLimit(1).fixedSize()
                }
                .foregroundStyle(theme.accentColor)
                .padding(.horizontal, 9).padding(.vertical, 3)
                .background(theme.accentColor.opacity(0.1), in: Capsule())
                .padding(.vertical, 10).contentShape(Rectangle())     // 页脚只有 20 点高:点按区往上下多放
            }
            .buttonStyle(.plain)
            .accessibilityLabel("调候矩阵" + FW.comma + cap.label)
            .accessibilityHint("打开调候矩阵\u{FF0C}停在这一格")
        }
    }

    /// 点了着色的说话人:有汇读开他的汇读(表单顶上有人物卡入口),没有汇读、有人物卡的开人物卡(孔子)。
    private func openSpeaker(_ who: String) {
        guard let sp = StudyStore.pack(model.book.id)?.speaker(who) else { return }
        if let k = sp.set { sheet = .study(.set(k)) }
        else if let c = sp.card { sheet = .card(StudyCardRef(book: model.book.id, raw: c)) }
    }

    /// 收起译文卡(撤掉那一段的淡底色)。
    private func closeTransCard() {
        guard let c = transCard else { return }
        model.tintSeg(nil, inChapter: c.ch)
        withAnimation(.easeOut(duration: 0.15)) { transCard = nil }
    }

    /// 预览条开着就收起它,返回 true(这一次轻点到此为止)。
    private func closePeek() -> Bool {
        guard peek != nil else { return false }
        withAnimation(.easeOut(duration: 0.2)) { peek = nil }
        return true
    }

    /// 长按选字后的菜单。
    private func menu(_ r: PageRef, _ a: ReaderMenuAction) {
        switch a {
        case .mark(let pieces, let c):
            lastColor = c
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            model.addHighlights(pieces, inChapter: r.ch, color: c)
        case .annotate(let pieces):
            if let h = model.addHighlights(pieces, inChapter: r.ch, color: lastColor).last { sheet = .editNote(h.id) }
        case .find(let q):
            sheet = .find(String(q.prefix(40)))
        }
    }

    /// 查本书的结果:本书就地跳、留「回到原处」;别的书打开那本的阅读器到相应位置。
    private func open(_ hit: FindHit) {
        if hit.book == model.book.id { model.go(to: hit.spot, keepReturn: true); return }
        guard let b = Library.shared.book(hit.book), let p = Library.shared.pack(b) else { return }
        let m = ReaderModel(book: b, pack: p, start: ReadPos(ch: hit.ch, seg: hit.seg, at: Date()))
        m.initialSpot = hit.spot
        other = OtherReader(model: m)
    }

    /// 另一台设备读到了别处:页脚上方一条不打断的小提示。选过的位置不再问。
    @ViewBuilder private var remoteBanner: some View {
        if let p = sync.pending[model.book.id], model.pack.chapters.indices.contains(p.ch - 1) {
            HStack(spacing: 10) {
                Image(systemName: "ipad.and.iphone").font(Fonts.sys(13, weight: .semibold)).foregroundStyle(theme.accentColor)
                Text("另一台设备读到\(remoteLabel(p))").font(Fonts.sys(14, weight: .medium)).foregroundStyle(Ink.text)
                    .lineLimit(1).minimumScaleFactor(0.75)
                Button("跳过去") {
                    sync.resolve(model.book.id)
                    withAnimation { model.jump(toChapter: p.ch, seg: p.seg) }
                }
                .font(Fonts.sys(14, weight: .semibold)).foregroundStyle(theme.accentColor)
                Text("·").foregroundStyle(Ink.faint)
                Button("留在这里") { withAnimation { sync.resolve(model.book.id) } }
                    .font(Fonts.sys(14)).foregroundStyle(Ink.soft)
            }
            .padding(.horizontal, 16).padding(.vertical, 10)
            .background(.regularMaterial, in: Capsule())
            .overlay(Capsule().stroke(theme.accentColor.opacity(0.25), lineWidth: 1))
            .shadow(color: .black.opacity(0.08), radius: 10, y: 4)
            .padding(.horizontal, 16)
            .padding(.bottom, model.returnPoint != nil ? 104 : 52)      // 落在页脚上方,不压章题;有「回到原处」时让到它上面
            .transition(.move(edge: .bottom).combined(with: .opacity))
        }
    }

    private func remoteLabel(_ p: ReadPos) -> String {
        let c = model.chapter(p.ch)
        if c.kind == "text" { return "「\(c.title)」" }
        if c.gua != nil { return "第 \(Numerals.chinese(p.ch)) \(model.book.unit) · \(c.title)" }
        return "第 \(Numerals.chinese(p.ch)) \(model.book.unit)"
    }

    /// iPad 的划线小卡片:点卡片外收起。
    @ViewBuilder private var highlightCard: some View {
        if let id = hlCard {
            ZStack(alignment: .bottom) {
                Color.black.opacity(scheme == .dark ? 0.25 : 0.08).ignoresSafeArea()
                    .onTapGesture { withAnimation(.easeOut(duration: 0.2)) { hlCard = nil } }
                    .accessibilityHidden(true)
                HighlightPanel(id: id, editNote: { hlCard = nil; sheet = .editNote(id) }, close: { withAnimation(.easeOut(duration: 0.2)) { hlCard = nil } })
                    .accessibilityAddTraits(.isModal)
                    .accessibilityAction(.escape) { withAnimation(.easeOut(duration: 0.2)) { hlCard = nil } }
                    .frame(width: 500)
                    .background(Ink.paper, in: RoundedRectangle(cornerRadius: 22))
                    .overlay(RoundedRectangle(cornerRadius: 22).stroke(Ink.line, lineWidth: 1))
                    .shadow(color: .black.opacity(0.16), radius: 24, y: 10)
                    .padding(.bottom, 64)
                    .offset(y: max(0, cardDrag))
                    // 往下一拉收起(同系统表单)
                    .simultaneousGesture(DragGesture(minimumDistance: 12)
                        .onChanged { v in if v.translation.height > abs(v.translation.width) { cardDrag = v.translation.height } }
                        .onEnded { v in
                            if v.translation.height > 80 || v.velocity.height > 600 { withAnimation(.easeOut(duration: 0.2)) { hlCard = nil } }
                            withAnimation(.spring(duration: 0.3)) { cardDrag = 0 }
                        })
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
    }

    /// iPad 横屏的目录侧栏:从右边滑出,点外面收起。
    @ViewBuilder private var tocSidePanel: some View {
        if tocPanel {
            ZStack(alignment: .trailing) {
                Color.black.opacity(scheme == .dark ? 0.3 : 0.12).ignoresSafeArea()
                    .onTapGesture { withAnimation(.easeOut(duration: 0.25)) { tocPanel = false } }
                    .accessibilityHidden(true)
                    .transition(.opacity)
                TOCSheet(model: model, panel: true, pick: { ch in
                    withAnimation(.easeOut(duration: 0.25)) { tocPanel = false }
                    model.jumpFromTOC(toChapter: ch)
                }, close: { withAnimation(.easeOut(duration: 0.25)) { tocPanel = false } },
                openIndex: { k in
                    withAnimation(.easeOut(duration: 0.25)) { tocPanel = false }
                    sheet = .study(.index(k))
                })
                .accessibilityAddTraits(.isModal)
                .accessibilityAction(.escape) { withAnimation(.easeOut(duration: 0.25)) { tocPanel = false } }
                .frame(width: 440)
                .clipShape(RoundedRectangle(cornerRadius: 24))
                .overlay(RoundedRectangle(cornerRadius: 24).stroke(Ink.line, lineWidth: 1))
                .shadow(color: .black.opacity(0.18), radius: 28, x: -6)
                .padding(.vertical, 12).padding(.trailing, 12)
                .offset(x: max(0, cardDrag))
                // 往右一推收起(侧栏从右边来,回右边去);竖着的交给目录自己滚
                .simultaneousGesture(DragGesture(minimumDistance: 16)
                    .onChanged { v in if GestureRules.isHorizontal(v.translation), v.translation.width > 0 { cardDrag = v.translation.width } }
                    .onEnded { v in
                        if cardDrag > 0, v.translation.width > 100 || v.velocity.width > 700 { withAnimation(.easeOut(duration: 0.25)) { tocPanel = false } }
                        withAnimation(.spring(duration: 0.3)) { cardDrag = 0 }
                    })
                .transition(.move(edge: .trailing))
            }
        }
    }

    @ViewBuilder private var backButton: some View {
        if model.returnPoint != nil {
            Button { withAnimation { model.goBack() } } label: {
                Label("回到原处", systemImage: "arrow.uturn.backward")
                    .font(Fonts.sys(14, weight: .semibold))
                    .padding(.horizontal, 14).padding(.vertical, 9)
                    .foregroundStyle(theme.accentColor)
                    .background(.ultraThinMaterial, in: Capsule())
                    .overlay(Capsule().stroke(theme.accentColor.opacity(0.3), lineWidth: 1))
            }
            .padding(.leading, 20).padding(.bottom, 52)
            .transition(.opacity.combined(with: .move(edge: .bottom)))
        }
    }

    /// 打开某一章的白话深读(可落到某一块、闪某一条划线)。
    private func openDeep(_ no: Int, sub: String? = nil, block: Int? = nil, flash: String? = nil) {
        guard model.pack.chapters.indices.contains(no - 1) else { return }
        // 只有细粒度白话的章(诗经的一组、唐诗的一类):没指定哪一篇就先问
        if sub == nil, BaihuaStore.shared.chapter(model.book, no) == nil, !BaihuaStore.shared.subs(model.book, no).isEmpty {
            sheet = .subs(no); return
        }
        deep = BaihuaTarget(book: model.book, chapter: model.chapter(no), sub: sub, block: block, flash: flash)
    }

    #if DEBUG
    /// 调试入口:DESK_OPEN=baihua 直接打开这一章的白话深读(DESK_BLOCK=n 落到第 n 块);DESK_FIND=水 启动后直接打开查本书;DESK_MARKS=1 直接打开划线与批注;DESK_HLTAP=1 打开第一条划线的面板。
    /// 当前章里第一处这样的注(连带它在哪一段)。
    private func firstNote(where ok: (Note) -> Bool) -> (Note, StudyPack.Loc)? { firstNote(seg: { $0.first(where: ok) }) }
    private func firstNote(seg pick: ([Note]) -> Note?) -> (Note, StudyPack.Loc)? {
        let ch = model.current.ch
        for (i, sg) in model.chapter(ch).segs.enumerated() { if let ns = sg.n, let n = pick(ns) { return (n, StudyPack.Loc(ch: ch, seg: i, k: n.k)) } }
        return nil
    }

    private func debugOpen() {
        guard !ReaderScreen.debugDone else { return }
        ReaderScreen.debugDone = true
        let env = ProcessInfo.processInfo.environment
        TypesetDump.run(chapters: model.pack.chapters, unit: model.book.unit, style: model.style)
        // DESK_PATH=<路径键> 启动即生效(speaker:<who> 只看一个人;空串 = 通读);DESK_OPEN=paths 打开读法表单
        if let k = env["DESK_PATH"] { model.setPath(k.isEmpty ? nil : k) }
        // DESK_PROSODY=1 / 0:启动即开 / 关格律(记到本机,同点工具条「律」)
        if let v = env["DESK_PROSODY"], (v == "1") != model.showProsody { model.toggleProsody() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
            // 手势样张:DESK_LIFT=-150 页面停在上滑 150 点处(看底下露出的书桌与提示);DESK_HUD=3 字号条停在第 3 档;DESK_CHROME=0 收起右上的按钮
            if let d = env["DESK_LIFT"].flatMap(Double.init) { lift = GestureRules.exitLift(dy: d, height: screenH) }
            if let l = env["DESK_HUD"].flatMap(Int.init) { pinchLevel = l }
            if env["DESK_CHROME"] == "0" { chromeHidden = true }
            if env["DESK_OPEN"] == "baihua" {
                // DESK_SUB=1-2 打开这一章的那一篇细粒度白话;DESK_BLOCK=-1 落到最后一块(看篇末)
                let sub = env["DESK_SUB"], b = env["DESK_BLOCK"].flatMap(Int.init)
                let last = BaihuaStore.shared.chapter(model.book, model.current.ch, sub: sub).map { $0.blocks.count - 1 }
                openDeep(model.current.ch, sub: sub, block: b == -1 ? last : b)
            }
            else if let q = env["DESK_FIND"], !q.isEmpty { sheet = .find(q) }
            else if env["DESK_MARKS"] == "1" { sheet = .marks }
            else if env["DESK_OPEN"] == "paths" { sheet = .paths }
            else if let w = env["DESK_SPEAKER"], !w.isEmpty { openSpeaker(w) }      // 等于点了这个人的名字
            else if let f = env["DESK_UNFOLD"].flatMap(Int.init) {                    // 展开当前章第 f 段所在的那一处略去段
                if let vis = model.plan?.visible(model.current.ch), !vis.contains(f) {
                    var a = f, b = f
                    while a > 0, !vis.contains(a - 1) { a -= 1 }
                    while b + 1 < model.chapter(model.current.ch).segs.count, !vis.contains(b + 1) { b += 1 }
                    model.unfold(ch: model.current.ch, from: a, to: b)
                }
            }
            else if env["DESK_OPEN"] == "zen" { openZen() }       // 沉浸阅读(DESK_ZEN_STEP / DESK_ZEN_NOTE / DESK_ZEN_CHROME 见 ZenScreen)
            else if env["DESK_OPEN"] == "toc" { if wide { tocPanel = true } else { sheet = .toc } }
            else if env["DESK_OPEN"] == "end" { model.jumpToEnd() }
            else if env["DESK_RESIZEBURST"] == "1" { model.debugResizeBurst() }
            else if env["DESK_OPEN"] == "trans" {
                model.toggleTranslation()
                // DESK_TRANSFLIP=1:之后每 4 秒再切一次「译」(收回、再展开),量来回切
                if env["DESK_TRANSFLIP"] == "1" {
                    for k in 1...2 { DispatchQueue.main.asyncAfter(deadline: .now() + 4.0 * Double(k)) { NSLog("DESKFLIP %d", k); model.toggleTranslation() } }
                }
            }
            else if let k = env["DESK_CARD"], !k.isEmpty { openCard(k) }      // 周易「line|九二」在卦里出爻位卡
            else if env["DESK_OPEN"] == "gua" { sheet = .study(.gua(model.current.ch)) }      // 卦画 / 六爻走一遍(DESK_YAO=<爻位>)
            else if let n = env["DESK_CMP"].flatMap(Int.init) { sheet = .study(.cmp((StudyStore.pack(model.book.id)?.cmps(ch: model.current.ch, seg: n < 0 ? nil : n) ?? []).map(\.id))) }
            // 小表:DESK_WIDGET=<shishen|shengke|yueling|changsheng|hechong|nayin|jieqi> 开带这张表的卡并滚到表
            // (另认 DESK_WIDGET_PICK、DESK_WIDGET_RULE,见 WidgetSeed.debug)
            else if let w = env["DESK_WIDGET"].flatMap(MingliTables.Kind.init(rawValue:)),
                    let id = BaseStore.shared.pack(for: model.book.id)?.widgetCard(w) { sheet = .study(.concept(id)) }
            else if let c = env["DESK_CONCEPT"], !c.isEmpty { sheet = .study(.concept(c)) }      // 概念卡(组包的概念 id,如 shishen2)
            // 本章图 / 段尾图(观数第 3 批):DESK_FIG=n 开当前章第 n 枚(先章首、后段尾,0 起)
            else if let n = env["DESK_FIG"].flatMap(Int.init), let st = StudyStore.pack(model.book.id),
                    let i = (st.headFigs(ch: model.current.ch).map(\.0) + st.segFigs(ch: model.current.ch).sorted { $0.key < $1.key }.map(\.value))[safe: n] { sheet = .study(.fig(i)) }
            // 组包的机算小表:DESK_TABLE=<表键 liujing|yaofang|yinyu|zhanci>(配 DESK_TABLE_PART=块下标、DESK_TABLE_Q=字)
            else if let t = env["DESK_TABLE"], !t.isEmpty { sheet = .study(.table(t, part: env["DESK_TABLE_PART"].flatMap(Int.init) ?? 0)) }
            // 命例盘:DESK_PILLAR=n 开当前章第 n 处命例(0 起,只数 kind case 的)的盘(配 DESK_BOOK、DESK_CH;
            // 盘里另认 DESK_PILLAR_LIT=<词> 开盘即亮、DESK_PILLAR_CELL=g1 开盘即出这一格的说明,见 PillarChartPage.debugOpen)
            else if let n = env["DESK_PILLAR"].flatMap(Int.init), let i = StudyStore.pack(model.book.id)?.casePillars(ch: model.current.ch)[safe: n] { sheet = .study(.pillar(i)) }
            // 卦例盘 / 起卦演算(观数第 5 批):DESK_GUA=n 开当前章第 n 张装卦表的卦例盘(盘里另认 DESK_GUA_LINE=<爻位>、DESK_GUA_MODE=1);
            // DESK_QIGUA=n 开当前章第 n 例的演算(配 DESK_KIT_AUTO=<步> 看关键帧)
            else if let n = env["DESK_GUA"].flatMap(Int.init), let st = StudyStore.pack(model.book.id),
                    let i = st.guali.indices.filter({ st.guali[$0].ch == model.current.ch })[safe: n] { sheet = .study(.guali(i)) }
            else if let n = env["DESK_QIGUA"].flatMap(Int.init), let st = StudyStore.pack(model.book.id),
                    let i = st.meihua.indices.filter({ st.meihua[$0].ch == model.current.ch })[safe: n] { sheet = .study(.qigua(i)) }
            // 十二宫安星(紫微斗数全书):DESK_ZIWEI=<规则 id> 开十二宫盘、回放停在这一步;DESK_ZIWEI=all 看全盘
            // (盘里另认 DESK_ZIWEI_IN=「丁丑|8|0|23|寅|女」、DESK_ZIWEI_STEP、DESK_ZIWEI_SEL、DESK_ZIWEI_SOLAR、DESK_ZIWEI_EDIT、DESK_ZIWEI_LIST,见 ZiweiBoard.init)
            else if let z = env["DESK_ZIWEI"], model.book.id == ZiweiRules.book { sheet = .study(.form(z.isEmpty || z == "all" ? "ziwei" : "ziwei:" + z)) }
            // DESK_PILLAR_SEG=s:开当前章第 s 段那一处命例(走读截图按段找)
            else if let sg = env["DESK_PILLAR_SEG"].flatMap(Int.init), let st = StudyStore.pack(model.book.id),
                    let i = st.casePillars(ch: model.current.ch).first(where: { st.pillars[$0].seg == sg }) { sheet = .study(.pillar(i)) }
            else if let k = env["DESK_NOTE"], !k.isEmpty,       // 点了当前章里第一处注这个词的注(DESK_NOTE=伤官;看详注表单顶上的概念入口)
                    let hit = firstNote(where: { $0.k == k }) { sheet = .note(hit.0, hit.1) }
            // 典故卡:DESK_ALLUSION=<典故 id>(组包 allusions 的键,如 a001);这一条在当前章有用处的,「用到它的地方」标出第一处为「这里」
            else if let a = env["DESK_ALLUSION"], !a.isEmpty {
                let ch = model.current.ch
                let al = BaseStore.shared.pack(for: model.book.id)?.allusions[a]
                let u = al?.uses.first { $0.book == model.book.id && $0.ch == ch }
                // DESK_ALLUSION_GO=1:不开卡,等于在卡上点了「原话」的「去那里」(跨书的叠开那本书,页脚「回到《本书》」)
                if env["DESK_ALLUSION_GO"] == "1", let at = al?.at {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { goTo(at.normalized(model.book.id)) }
                } else { sheet = .study(.allusion(a, here: u)) }
            }
            else if env["DESK_OPEN"] == "gua" { sheet = .study(.gua(model.current.ch)) }      // 周易:卦画表单(当前卦)
            else if let k = env["DESK_SET"], !k.isEmpty { sheet = .study(.set(k)) }      // 直接打开一组汇读
            else if let k = env["DESK_INDEX"], !k.isEmpty { sheet = .study(.index(k)) }  // 直接打开第二目录
            else if env["DESK_OPEN"] == "dissect" { sheet = .study(.dissect(model.current.ch)) }      // 拆这一卷(伪书,当前章)
            else if let f = env["DESK_FLAW"].flatMap(Int.init) { sheet = .study(.flaw(f)) }      // 伪书第 f 条破绽的卡(flaws 下标)
            else if env["DESK_OPEN"] == "skeleton" { sheet = .study(.skeleton(model.current.ch)) }      // 这一篇怎么走(当前章)
            else if let t = env["DESK_PROSODY_SEG"].flatMap(Int.init) { sheet = .study(.prosody(model.current.ch, t)) }      // 逐字格律(当前章第 t 段)
            else if let t = env["DESK_STANZA"].flatMap(Int.init) { sheet = .study(.stanza(model.current.ch, t)) }      // 叠章对照(诗经:DESK_BOOK=shijing DESK_CH=章 DESK_STANZA=诗题段下标)
            else if let s = env["DESK_SPREAD"].flatMap(Int.init) { sheet = .study(.spread(model.current.ch, s, env["DESK_SPREAD_STEP"].flatMap(Int.init))) }   // 当前章第 s 段的摊开表(DESK_SPREAD_STEP=i 滚到第 i 步的第一组,同步名行下的摊开)
            else if let i = env["DESK_STEP"].flatMap(Int.init), let st = StudyStore.pack(model.book.id)?.skeleton(ch: model.current.ch)?.steps[safe: i] {
                // 等于在「这一篇怎么走」里点第 i 步(0 起):跳到这一步的起点,带 k 的落到那几个字并闪
                model.follow(StudyPack.Loc(ch: model.current.ch, seg: st.from, k: (st.k ?? "").isEmpty ? nil : st.k))
            }
            else if let xv = env["DESK_XREF"], !xv.isEmpty, let study = StudyStore.pack(model.book.id) {
                // DESK_XREF=1:弹出当前章第一条互指的预览条(先找出发处,再找被指处,再找别的书引到这里的);
                // DESK_XREF=f3 / t3 / b3:直接弹这一条(f 出发处 · t 被指处 · b 读法包 backrefs);DESK_XREF_GO=1 再点「去那里」
                let ch = model.current.ch
                let f = xv != "1" ? xv : study.xrefs.firstIndex { $0.from.ch == ch && $0.from.seg != nil }.map { "f\($0)" }
                    ?? study.xrefs.firstIndex { $0.to.book == nil && $0.to.ch == ch && $0.to.seg != nil }.map { "t\($0)" }
                    ?? study.backrefs.firstIndex { $0.at.ch == ch && $0.at.seg != nil }.map { "b\($0)" }
                if let f { peek = XrefPeek(tokens: f.split(separator: ",").map(String.init)) }      // DESK_XREF=f15,f16:同一处几条,预览条可左右切
                if env["DESK_XREF_GO"] == "1", let f, let o = XrefRef(String(f.split(separator: ",")[0]))?.peer(study)?.other {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { peek = nil; goTo(o) }
                }
            }
            else if env["DESK_OPEN"] == "note", let hit = firstNote(seg: { ns in ns.first(where: { $0.x != nil }) ?? ns.first }) { sheet = .note(hit.0, hit.1) }
            else if env["DESK_HLTAP"] == "1", let h = HighlightStore.shared.inChapter(book: model.book.id, no: model.current.ch).first(where: \.hasNote) { sheet = .hl(h.id) }
            else if let j = env["DESK_GOHL"], let k = Int(j) {      // 跳到本书第 k 条划线(测跳转与闪动)
                let all = HighlightStore.shared.alive(book: model.book.id)
                if all.indices.contains(k) { model.go(to: all[k]) }
            }
        }
    }
    @MainActor static var debugDone = false
    #endif

    /// 仿真翻页时一页的底子(与下面 backdrop 同一套画法,见 PageBackdropView)。
    private func pageBackdrop(_ r: PageRef) -> PageBackdropSpec {
        let art = showArt ? ArtStore.shared.image(model.book, .head(r.ch)) : nil
        let paper = UIColor.pair(theme.paper, "#171513")
        let a2 = UIColor(hex: theme.accent2)
        return PageBackdropSpec(paper: paper, accent: theme.accentUI,
                                accent2: UIColor { $0.userInterfaceStyle == .dark ? a2.lifted(0.25) : a2 },
                                art: art, artOpacity: r.page == 0 ? 0.62 : 0.26, watermark: model.watermark(r.ch))
    }

    /// 页面底子:纸色 + 顶上一抹主题色 + 这一章的插画铺在页面底部、自下而上淡出(可关)。
    /// 插画只做背景:短章下半页本来空着,正好落在那里;正文长的页再调淡。没有插画时右下角放章号水印。
    private var backdrop: some View {
        let art = showArt ? ArtStore.shared.image(model.book, .head(model.current.ch)) : nil
        return ZStack {
            theme.paperColor
            GeometryReader { geo in
                LinearGradient(colors: [theme.accentColor.opacity(0.14), theme.accent2Color.opacity(0.05), .clear], startPoint: .top, endPoint: .center)
                    .frame(height: geo.size.height * 0.5)
                if let img = art {
                    Image(uiImage: img).resizable().scaledToFill()
                        .frame(width: geo.size.width, height: min(geo.size.height * 0.52, geo.size.width * 0.8), alignment: .bottom)
                        .clipped()
                        .opacity((model.current.page == 0 ? 0.62 : 0.26) * (scheme == .dark ? 0.55 : 1))
                        .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black.opacity(0.8), location: 0.5), .init(color: .black, location: 1)],
                                             startPoint: .top, endPoint: .bottom))
                        .frame(maxHeight: .infinity, alignment: .bottom)
                        .accessibilityHidden(true)
                        .id(model.current.ch)
                        .transition(.opacity)
                } else {
                    Text(model.watermark(model.current.ch))
                        .font(Fonts.song(min(geo.size.width * 0.42, 340), bold: true, grow: Fonts.fixed))
                        .foregroundStyle(theme.accentColor.opacity(0.05))
                        .lineLimit(1).minimumScaleFactor(0.3)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                        .padding(.trailing, geo.size.width * 0.04).padding(.bottom, geo.size.height * 0.05)
                        .id("n\(model.current.ch)")
                        .transition(.opacity)
                }
            }
        }
        .ignoresSafeArea()
        .animation(.easeInOut(duration: 0.45), value: model.current)
        .animation(.easeInOut(duration: 0.3), value: showArt)
        .onChange(of: model.current.ch, initial: true) { _, ch in
            ArtStore.shared.prefetch(model.book, chapters: [ch + 1, ch + 2])   // 翻到这一章时先把后两章的题头图拉下来
            let near = (StudyStore.pack(model.book.id)?.tu ?? []).filter { $0.kind == .art && (ch...ch + 2).contains($0.ch) }
            ArtStore.shared.prefetchTu(model.book, keys: near.compactMap { $0.d["art"]?.string })
        }
    }

    /// 悬浮按钮:左上返回,右上几个工具。没有整条顶栏。
    /// 手机(compact 宽度):返回 · 译 · 大小 · 目录 · 更多——其余(白话深读、插画、背这一章、读法、划线批注)收进「更多」,每项带字;
    /// 筛读生效时「更多」上一个小圆点。iPad(regular 宽度)照旧全摆出来,多一个「读法」。
    private var chrome: some View {
        let reciteT = ReciteTarget.forChapter(model.current.ch, book: model.book, pack: model.pack)
        let hasDeep = BaihuaStore.shared.has(model.book, model.current.ch)
        let hasArt = ArtStore.shared.has(model.book, .head(model.current.ch))
        let hasPaths = !(StudyStore.pack(model.book.id)?.paths.isEmpty ?? true)
        return HStack(spacing: ReaderChrome.gap) {
            // 跨书进来的:返回键也是回原书原处(这一页叠在原书上面,收起即回)
            float("chevron.left", label: model.crossOrigin?.label ?? "返回书桌") { dismiss() }
            Spacer()
            if hSize == .regular {
                if hasDeep { float("book.pages", label: model.book.deepLabel) { openDeepHere() } }
                if hasArt { float(showArt ? "photo.fill" : "photo", label: showArt ? "隐藏插画" : "显示插画", on: showArt) { showArt.toggle() } }
                if model.hasProsody { prosodyButton }
                zenButton
                translateButton
                settingsButton
                if let t = reciteT { float("text.quote", label: "背这一章") { model.touch(); recite = t } }
                if hasPaths { float("line.3.horizontal.decrease", label: model.pathKey != nil ? "读法，已生效" : "读法", on: model.pathKey != nil) { model.touch(); sheet = .paths } }
                float("highlighter", label: "划线与批注") { sheet = .marks }
                tocButton
            } else {
                if model.hasProsody { prosodyButton }
                zenButton
                translateButton
                settingsButton
                tocButton
                Menu {
                    if hasDeep { Button { openDeepHere() } label: { Label(model.book.deepLabel, systemImage: "book.pages") } }
                    if hasArt { Button { showArt.toggle() } label: { Label(showArt ? "隐藏插画" : "显示插画", systemImage: showArt ? "photo.fill" : "photo") } }
                    if let t = reciteT { Button { model.touch(); recite = t } label: { Label("背这一章", systemImage: "text.quote") } }
                    if hasPaths {
                        Button { model.touch(); sheet = .paths } label: {
                            Label(model.pathKey != nil ? "读法 · \(model.plan?.title ?? "")" : "读法", systemImage: "line.3.horizontal.decrease")
                        }
                    }
                    Button { sheet = .marks } label: { Label("划线与批注", systemImage: "highlighter") }
                } label: {
                    Image(systemName: "ellipsis").font(Fonts.sys(15, weight: .semibold)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                        .foregroundStyle(Ink.text)
                        .background(.ultraThinMaterial, in: Circle())
                        .overlay(alignment: .topTrailing) {
                            if model.pathKey != nil {
                                Circle().fill(theme.accentColor).frame(width: 9, height: 9)
                                    .overlay(Circle().stroke(Ink.paper, lineWidth: 1.5)).offset(x: -1, y: 1)
                            }
                        }
                        .floatHit()
                }
                .accessibilityLabel("更多")
                .accessibilityValue(model.pathKey != nil ? "读法已生效" : "")
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 4)
    }

    /// 「静」:进沉浸阅读(一屏一段,字放大,译注摊在同一屏),从当前页首那一处起。样子同「译」。
    private var zenButton: some View {
        Button { openZen() } label: {
            Text("静").font(Fonts.song(15, bold: true)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                .foregroundStyle(Ink.text)
                .background(.ultraThinMaterial, in: Circle())
                .floatHit()
        }
        .accessibilityLabel("沉浸阅读")
        .accessibilityHint("一屏读一段，字放大，译文与注释摊在同一屏")
    }

    private func openZen() {
        model.touch()
        guard model.building == nil else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        let r = model.current
        if model.isLaidOut, !model.isEndPage(r), let fp = model.layout(r.ch).firstPos(page: r.page) {
            zen = ZenTarget(ch: r.ch, seg: fp.seg, offset: fp.off)
        } else {
            zen = ZenTarget(ch: r.ch, seg: model.isEndPageSafe ? max(model.chapter(r.ch).segs.count - 1, 0) : model.currentSeg)
        }
    }

    private var translateButton: some View {
        Button { model.toggleTranslation() } label: {
            Text("译").font(Fonts.song(15, bold: true)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                .foregroundStyle(model.showTranslation ? .white : Ink.text)
                .background(model.showTranslation ? AnyShapeStyle(theme.accentColor) : AnyShapeStyle(.ultraThinMaterial), in: Circle())
                .floatHit()
        }
        .accessibilityLabel(model.showTranslation ? "收起全部译文" : "展开全部译文")
    }

    /// 「格律」开关(规格 §8.8 W1;只在读法包有 prosody 的书上出):开着时韵文段下排平仄与韵脚,样子同「译」。
    private var prosodyButton: some View {
        Button { model.touch(); UIImpactFeedbackGenerator(style: .light).impactOccurred(); model.toggleProsody() } label: {
            Text("律").font(Fonts.song(15, bold: true)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                .foregroundStyle(model.showProsody ? .white : Ink.text)
                .background(model.showProsody ? AnyShapeStyle(theme.accentColor) : AnyShapeStyle(.ultraThinMaterial), in: Circle())
                .floatHit()
        }
        .accessibilityLabel("格律")
        .accessibilityValue(model.showProsody ? "已显示平仄与韵脚" : "未显示")
        .accessibilityHint(model.showProsody ? "收起平仄与韵脚" : "在韵文段下排出平仄与韵脚；依韵书所记，不判合律与否")
        .accessibilityAddTraits(model.showProsody ? .isSelected : [])
    }

    private var settingsButton: some View {
        ReadingSettingsButton(conceptLines: model.hasConceptLines, fades: model.fadesTerms, hasTu: model.hasTu, onChange: { model.touch(); model.redrawChips() }) {
            Image(systemName: "textformat.size").font(Fonts.sys(15, weight: .semibold)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                .foregroundStyle(Ink.text)
                .background(.ultraThinMaterial, in: Circle())
                .floatHit()
        }
    }

    private var tocButton: some View {
        float("list.bullet", label: "目录") {
            if wide { withAnimation(.spring(duration: 0.35)) { tocPanel = true } } else { sheet = .toc }
        }
    }

    // MARK: 手势(docs/desk-gestures.md)

    /// 点在字外的纸上:左右两边翻页,中间收起 / 呼出右上的按钮。预览条开着时只是收起它。
    private func paperTap(_ z: PaperZone) {
        if closePeek() { return }
        switch z {
        case .chrome:
            guard tapChromeOn, !voiceOver else { return }
            withAnimation(.easeOut(duration: 0.2)) { chromeHidden.toggle() }
        case .next, .previous:
            guard model.isLaidOut, let to = z == .next ? model.after(model.current) : model.before(model.current) else { return }
            model.touch()
            model.landed(on: to)       // 翻页控件见 current 变了就翻过去(仿真时自动折一页)
        }
    }

    /// 上滑合书:页面跟着手往上走(过了线越推越沉),过线轻震;松手过线就合上(页面接着飞出顶上,再无动画地收起),否则弹回。
    private func liftChanged(_ ph: ReaderGesturePhase) {
        switch ph {
        case .changed(let dy):
            lift = GestureRules.exitLift(dy: dy, height: screenH)
            let armed = GestureRules.exitProgress(dy: dy, height: screenH) >= 1
            if armed != liftArmed { liftArmed = armed; if armed { GestureHaptics.armed() } }
        case .ended(let dy, let vy):
            liftArmed = false
            if GestureRules.exitCommits(dy: dy, vy: vy, height: screenH) { closeByLift() }
            else { withAnimation(.spring(duration: 0.35, bounce: 0.2)) { lift = 0 } }
        case .cancelled:
            liftArmed = false
            withAnimation(.spring(duration: 0.35, bounce: 0.2)) { lift = 0 }
        }
    }

    private func closeByLift() {
        GestureHaptics.commit()
        withAnimation(.easeIn(duration: 0.2)) { lift = -screenH * 1.1 }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
            // 页面已经飞出去了:收起时不再走系统那一下往下滑
            var t = Transaction(); t.disablesAnimations = true
            withTransaction(t) { dismiss() }
        }
    }

    /// 上滑时页面底下那一行:「上滑合上书」→ 过线「松手合上书」(跨书进来的:「松手回到《大学》」)。
    private func liftHint(_ p: CGFloat) -> some View {
        let done = model.crossOrigin.map { "松手" + $0.label } ?? "松手合上书"
        return VStack(spacing: 6) {
            Image(systemName: p >= 1 ? "book.closed.fill" : "chevron.up").font(Fonts.sys(18, weight: .semibold))
            Text(p >= 1 ? done : model.crossOrigin == nil ? "上滑合上书" : "上滑返回")
                .font(Fonts.sys(14, weight: .semibold))
        }
        .foregroundStyle(p >= 1 ? theme.accentColor : Ink.soft)
        .padding(.horizontal, 18).padding(.vertical, 10)
        .background(.regularMaterial, in: Capsule())
        .opacity(Double(min(1, p * 1.6)))
        .padding(.bottom, 40)
        .animation(.easeOut(duration: 0.15), value: p >= 1)
        .accessibilityHidden(true)
    }

    /// 双指捏合:每过一档轻震一下、顶上显出「字号 · 大」;松手才换(换了就重排,落回同一段)。
    private func pinchChanged(_ ph: ReaderGesturePhase) {
        switch ph {
        case .changed(let s):
            let l = GestureRules.pinchLevel(base: textSize, scale: s)
            if l != pinchLevel {
                if pinchLevel != nil || l != textSize { GestureHaptics.tick() }
                withAnimation(.easeOut(duration: 0.12)) { pinchLevel = l }
            }
        case .ended(let s, _):
            let l = GestureRules.pinchLevel(base: textSize, scale: s)
            if l != textSize { model.touch(); textSize = l }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { withAnimation(.easeOut(duration: 0.25)) { pinchLevel = nil } }
        case .cancelled:
            withAnimation(.easeOut(duration: 0.2)) { pinchLevel = nil }
        }
    }

    private func pinchHUD(_ l: Int) -> some View {
        HStack(spacing: 10) {
            Text("A").font(Fonts.song(13, bold: true)).foregroundStyle(l == 0 ? Ink.faint : Ink.soft)
            HStack(spacing: 5) {
                ForEach(TextSize.allCases) { t in
                    Capsule().fill(t.rawValue == l ? theme.accentColor : theme.accentColor.opacity(0.22))
                        .frame(width: t.rawValue == l ? 18 : 7, height: 7)
                }
            }
            Text("字号 · " + TextSize.of(l).label).font(Fonts.sys(14, weight: .semibold)).foregroundStyle(Ink.text).monospacedDigit()
            Text("A").font(Fonts.song(19, bold: true)).foregroundStyle(l == TextSize.allCases.count - 1 ? Ink.faint : Ink.soft)
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
        .background(.regularMaterial, in: Capsule())
        .overlay(Capsule().stroke(Ink.line, lineWidth: 1))
        .padding(.top, 56)
        .transition(.opacity.combined(with: .scale(scale: 0.9)))
        .accessibilityHidden(true)
    }

    /// 第一次打开阅读页:页脚上方浮一行「点页边翻页 · 上滑合上书 · 双指调字号」,5 秒后自己收(只出这一次)。
    private func showTipOnce() {
        guard !GestureTips.seen(GestureTips.reader) else { return }
        #if DEBUG
        let env = ProcessInfo.processInfo.environment      // 出样张、调试入口时不出(DESK_TIP=1 硬出)
        if env["DESK_TIP"] != "1", env.keys.contains(where: { ["DESK_DEMO", "DESK_OPEN", "DESK_NOTIP"].contains($0) }) { return }
        #endif
        guard let t = GestureRules.readerHint(Set(DeskGesture.allCases.filter(\.isOn))) else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
            withAnimation(.spring(duration: 0.4)) { tip = t }
            GestureTips.markSeen(GestureTips.reader)
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { closeTip() }
        }
    }

    private func closeTip() { withAnimation(.easeOut(duration: 0.25)) { tip = nil } }

    /// 白话深读:有细粒度白话的章先给选单(正读到的那一首标出来)。
    private func openDeepHere() {
        model.touch()
        if !BaihuaStore.shared.subs(model.book, model.current.ch).isEmpty { sheet = .subs(model.current.ch) } else { openDeep(model.current.ch) }
    }

    private func float(_ icon: String, label: String, on: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(Fonts.sys(15, weight: .semibold)).frame(width: ReaderChrome.dot, height: ReaderChrome.dot)
                .foregroundStyle(on ? theme.accentColor : Ink.text)
                .background(.ultraThinMaterial, in: Circle())
                .floatHit()
        }
        .accessibilityLabel(label)
    }

    /// 这一页从哪一层 / 哪一节开始(周易:卦辞 / 彖传 / 爻辞 / 文言 · 六爻第二遍……;庄子:哪一则故事),接在页脚的章名后面——
    /// 文言有二十多段、一则故事跨几页,翻到中间时页面上没有别的东西说明自己在哪。读法包的 marks 决定(StudyPack.caption)。
    private func partCaption(_ r: PageRef) -> String? {
        guard r.page > 0, model.isLaidOut, !model.isEndPage(r), let study = StudyStore.pack(model.book.id) else { return nil }
        let first = model.layout(r.ch).firstSeg
        guard first.indices.contains(r.page) else { return nil }
        // 节名以章名起头的(孟子「梁惠王上一」接在章名「梁惠王上」后面):去掉重复的章名,页脚成「梁惠王上 · 一」
        let title = model.chapter(r.ch).title
        let cap = study.caption(ch: r.ch, seg: first[r.page]).map { c -> String in
            guard !title.isEmpty, c.hasPrefix(title), c.count > title.count else { return c }
            return String(c.dropFirst(title.count)).trimmingCharacters(in: CharacterSet(charactersIn: " ·\u{00B7}"))
        }.flatMap { $0.isEmpty ? nil : $0 }
        // 步名已带着节名的(孟子「二 · 然友问丧」),节名不再另写一遍(不然成「二 · 第 1 步 · 二 · 然友问丧」)
        let step = stepCaption(r)
        let s = [step.flatMap { st in cap.map { st.contains("步 · " + $0 + " · ") } } == true ? nil : cap, step].compactMap { $0 }.joined(separator: " · ")
        return s.isEmpty ? nil : s
    }

    /// 诗经(读法包有 stanzas,规格 §5.1 L):这一页读到哪首诗——页首那一段所在的那首(诗题段也算)。没有 stanzas 的书是 nil。
    private func poemCaption(_ r: PageRef) -> String? {
        guard model.isLaidOut, !model.isEndPage(r), let study = StudyStore.pack(model.book.id) else { return nil }
        let poems = study.poems(ch: r.ch)
        guard !poems.isEmpty else { return nil }
        let first = model.layout(r.ch).firstSeg
        guard first.indices.contains(r.page) else { return nil }
        let seg = first[r.page]
        guard let p = study.poem(ch: r.ch, seg: seg) ?? poems.first(where: { $0.title >= seg }) else { return nil }
        let name = StudyStanzaPage.name(model.chapter(r.ch), p)
        return name.isEmpty ? nil : name
    }

    /// 论证类的书(读法包有 skeleton):这一页从骨架的第几步开始(「第 2 步 · 五事七计」),接在页脚上(规格 §2 I)。
    private func stepCaption(_ r: PageRef) -> String? {
        guard r.page > 0, model.isLaidOut, !model.isEndPage(r), let study = StudyStore.pack(model.book.id),
              let steps = study.skeleton(ch: r.ch)?.steps else { return nil }
        let l = model.layout(r.ch)
        // 按步分开显示的章:按页首的 (段, 偏移) 判(同一段里有几步);别的章照旧按页首段
        if l.stepStarts != nil {
            guard let i = l.stepIndex(page: r.page), steps.indices.contains(i) else { return nil }
            return "第 \(i + 1) 步 · " + steps[i].title
        }
        let first = l.firstSeg
        guard first.indices.contains(r.page), let i = study.stepIndex(ch: r.ch, seg: first[r.page]) else { return nil }
        return "第 \(i + 1) 步 · " + steps[i].title
    }

    /// 页脚(章名、页点……)。r 是哪一页的:滑动时只有一份、跟着 model.current;仿真翻页时每页各一份(随纸一起翻)。
    private func footer(_ r: PageRef) -> some View {
        let n = model.isLaidOut ? model.pageCount(r.ch) : 1
        return HStack(spacing: 10) {
            // 跨书进来的:「↩ 回到《大学》」一直在页脚最前面,直到点了它或退出这本书
            if let o = model.crossOrigin { crossBack(o) }
            // 顺着读与筛读的小条同一时间只留一条:进了顺着读先收起筛读条(筛读本身不退)
            if let t = model.trail {
                trailBar(t)
            } else if model.pathKey != nil, let p = model.plan {
                pathBar(p, r)
            } else {
                HStack(spacing: 10) {
                    footerGua(r)
                    footerTiaohou(r)
                    footerCaption(r)
                }
            }
            // 翻页点:这一章有几页、现在在第几页。超过 12 页改写「12 / 37」(走查 U-3:此前点只有 12 个,第 12 页往后高亮停在最后一点)
            if n > Self.maxDots {
                pageCounter(page: r.page, of: n)
            } else {
                HStack(spacing: 5) {
                    ForEach(0..<n, id: \.self) { i in
                        Capsule().fill(i == r.page ? theme.accentColor : theme.accentColor.opacity(0.22))
                            .frame(width: i == r.page ? 16 : 6, height: 6)
                    }
                }
                .animation(.spring(duration: 0.3), value: r.page)
            }
        }
        .animation(.spring(duration: 0.45, bounce: 0.4), value: model.learnedFlash)
        .frame(height: 20)      // 定高:「轻点一段看译文」只在首页出现,页脚高度一变正文区就变,会触发重排把页面弹回去
        .padding(.horizontal, 28)
        .padding(.vertical, 12)
    }

    static let maxDots = 12

    /// 长章的页码:细进度条 + 「12 / 37」。
    private func pageCounter(page: Int, of n: Int) -> some View {
        let p = min(max(page, 0), n - 1)
        return HStack(spacing: 7) {
            Capsule().fill(theme.accentColor.opacity(0.22)).frame(width: 44, height: 4)
                .overlay(alignment: .leading) {
                    Capsule().fill(theme.accentColor).frame(width: max(6, 44 * CGFloat(p + 1) / CGFloat(n)), height: 4)
                }
            Text("\(p + 1) / \(n)")
                .font(Fonts.sys(12, weight: .medium, grow: Fonts.growGrid).monospacedDigit())
                .foregroundStyle(theme.accentColor)
                .lineLimit(1).fixedSize()
        }
        // 旁白审计要可点区域 ≥ 44(走查 U-13):页脚自己是定高 20,这一层只把元素的框撑开,
        // 不画东西、不接触摸,版面与分页都不受影响
        .frame(height: ReaderChrome.hit)
        .contentShape(.accessibility, Rectangle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("第 \(p + 1) 页，共 \(n) 页")
        .animation(.easeOut(duration: 0.2), value: page)
    }

    /// 「↩ 回到《大学》」:收起这本书,回到原书原处(原书那一页一直叠在下面,没动过)。
    private func crossBack(_ o: CrossOrigin) -> some View {
        Button { model.touch(); dismiss() } label: {
            HStack(spacing: 4) {
                Image(systemName: "arrow.uturn.backward").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid))
                Text(o.label).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).lineLimit(1).fixedSize()
            }
            .foregroundStyle(theme.accentColor)
            .padding(.horizontal, 10).padding(.vertical, 4)
            .background(theme.accentColor.opacity(0.12), in: Capsule())
            .overlay(Capsule().stroke(theme.accentColor.opacity(0.3), lineWidth: 0.5))
            .padding(.vertical, 8).contentShape(Rectangle())     // 页脚只有 20 点高:点按区往上下多放
        }
        .buttonStyle(.plain)
        .accessibilityLabel(o.label)
        .accessibilityHint("回到原书读到的那一页")
        .transition(.opacity)
    }

    /// 顺着读:「问仁 · 3 / 7　上一处　下一处　×」。放在页脚这一行里(换下章名),页脚定高、在正文区之外,不挡字,也不触发重排。
    private func trailBar(_ t: ReaderModel.Trail) -> some View {
        let first = t.index == 0, last = t.index == t.locs.count - 1
        return HStack(spacing: 4) {
            Image(systemName: "square.stack.3d.up").font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(theme.accentColor)
            Text("\(t.name) · \(t.index + 1) / \(t.locs.count)").font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(theme.accentColor)
                .lineLimit(1).minimumScaleFactor(0.8)
                .accessibilityLabel("顺着读，\(t.name)，第 \(t.index + 1) 处，共 \(t.locs.count) 处")
            Spacer(minLength: 6)
            trailButton("上一处", enabled: !first) { model.trailStep(-1) }
            trailButton("下一处", enabled: !last) { model.trailStep(1) }
            Button { withAnimation(.easeOut(duration: 0.2)) { model.trail = nil } } label: {
                Image(systemName: "xmark").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .frame(width: 22, height: 22).background(Ink.line.opacity(0.7), in: Circle())
                    .padding(.vertical, 11).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("不顺着读了")
        }
        .transition(.opacity)
    }

    /// 筛读生效时的小条:「读法 · 只看孔子独白」,点 × 退出(回到通读,停在同一段)。样式照顺着读那条。
    private func pathBar(_ p: PathPlan, _ r: PageRef) -> some View {
        HStack(spacing: 4) {
            // 整条可点:回到读法表单(换一条或退出);点按区撑到 44 点高
            Button { model.touch(); sheet = .paths } label: {
                HStack(spacing: 4) {
                    Image(systemName: "line.3.horizontal.decrease").font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(theme.accentColor)
                    // 手排次序的路径(帛书的次序……):注「第 N / M 处」,放不下先省章名、再省处数
                    let where_: String? = p.isOrdered ? p.position(r.ch).map { "第 \($0) / \(p.order.count) 处" } : nil
                    ViewThatFits(in: .horizontal) {
                        if let w = where_ {
                            Text("读法 · \(p.title)  ").foregroundStyle(theme.accentColor) + Text(w + "  ").foregroundStyle(Ink.soft) + Text(model.chapter(r.ch).title).foregroundStyle(Ink.faint)
                            Text("读法 · \(p.title)  ").foregroundStyle(theme.accentColor) + Text(w).foregroundStyle(Ink.soft)
                        } else {
                            Text("读法 · \(p.title)  ").foregroundStyle(theme.accentColor) + Text(model.chapter(r.ch).title).foregroundStyle(Ink.faint)
                        }
                        Text("读法 · \(p.title)").foregroundStyle(theme.accentColor)
                    }
                    .font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).lineLimit(1)
                }
                .padding(.vertical, 15).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("读法生效中，\(p.title)" + (p.isOrdered ? p.position(r.ch).map { "，按此序第 \($0) 处，共 \(p.order.count) 处" } ?? "" : ""))
            .accessibilityHint("换一条读法或退出")
            Spacer(minLength: 6)
            Button { withAnimation(.easeOut(duration: 0.2)) { model.setPath(nil) } } label: {
                Image(systemName: "xmark").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .frame(width: 22, height: 22).background(Ink.line.opacity(0.7), in: Circle())
                    .padding(.vertical, 11).padding(.horizontal, 11).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("退出读法，通读全书")
        }
        .transition(.opacity)
    }

    private func trailButton(_ title: String, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid))
                .foregroundStyle(enabled ? theme.accentColor : Ink.faint)
                .padding(.horizontal, 9).padding(.vertical, 4)
                .background(theme.accentColor.opacity(enabled ? 0.1 : 0.04), in: Capsule())
                .padding(.vertical, 8).contentShape(Rectangle())     // 页脚只有 20 点高:点按区往上下多放
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
    }

    /// 页脚左边:章名(接这一页在哪一层 / 哪一节)、刚学过的小印、首页的「轻点一段看译文」。
    @ViewBuilder private func footerCaption(_ r: PageRef) -> some View {
        // 章题空的(一章成书的大学、中庸、清静经……)拿「第一篇」顶上,不然页脚以「· 第 3 步」起头
        let head: String = { let c = model.chapter(r.ch); return c.title.isEmpty ? c.numberedLabel(unit: model.book.unit, spaced: false) : c.title }()
        HStack(spacing: 10) {
            // 放不下(手机上章名 + 节名 + 步名)时只留后半截,不截成「计篇 · 第 2…」
            ViewThatFits(in: .horizontal) {
                // 诗经(读法包有 stanzas):「周南 · 关雎」,读到哪首算哪首;没有 stanzas 的书照旧
                if let pn = poemCaption(r) {
                    Text(head + " · " + pn).lineLimit(1)
                    Text(pn).lineLimit(1)       // 两段放不下:保后一段(诗名)
                } else {
                    // 放不下时先省书名(只留章名「第二十三篇 · 性恶篇」),再不够只留篇名、截断
                    if let p = partCaption(r) {
                        Text(head + " · " + p).lineLimit(1)
                        Text(p).lineLimit(1)
                    } else {
                        let c = model.chapter(r.ch)
                        let warn = StudyStore.pack(model.book.id)?.isForgery == true ? "⚠ " : ""      // 伪书的「⚠」省书名时也留着
                        let label = c.numberedLabel(unit: model.book.unit, spaced: false)
                        Text(model.caption(r.ch)).lineLimit(1)
                        Text(warn + label).lineLimit(1)
                        Text(warn + (c.title.isEmpty ? label : c.title)).lineLimit(1)
                    }
                }
            }
            .font(Fonts.sys(12, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(theme.accentColor)
            if model.learnedFlash == r.ch {
                LearnedStamp(color: theme.accentColor)
                    .transition(reduceMotion ? .opacity : .asymmetric(insertion: .scale(scale: 2.2).combined(with: .opacity), removal: .opacity))   // 减弱动态效果:不盖印,只淡入
            }
            Spacer()
            if !model.showTranslation && r.page == 0 && !(model.isLaidOut && model.isEndPage(r)) && model.learnedFlash != r.ch && model.crossOrigin == nil {   // 跨书进来的页脚让给「回到《…》」
                Group {
                    if TextScale.shared.isLarge {
                        // 系统字号大时页脚放不下整句(截成「轻点…」):依次退到短句、只留图标
                        ViewThatFits(in: .horizontal) {
                            Label("轻点一段看译文", systemImage: "hand.tap").lineLimit(1)
                            Label("看译文", systemImage: "hand.tap").lineLimit(1)
                            Image(systemName: "hand.tap").accessibilityLabel("轻点一段看译文")
                        }
                    } else {
                        Label("轻点一段看译文", systemImage: "hand.tap")
                    }
                }
                .font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                Spacer()
            }
        }
    }

    /// 章末页:这一章的「延伸」、下一章;全书最后一章才有「学完」。
    private func endPage(_ r: PageRef) -> some View {
        let ch = model.chapter(r.ch)
        let last = r.ch == model.pack.chapters.count
        let next = model.nextChapter(after: r.ch)       // 筛读时是路径上的下一章
        return ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 10) {
                    RoundedRectangle(cornerRadius: 2).fill(theme.accentColor).frame(width: 4, height: 18)
                    Text("读完这一\(model.book.unit)").font(Fonts.song(19, bold: true))
                    Spacer()
                    ChapterLearnedTag(src: ch.src, color: theme.accentColor)
                }
                DeepReadCard(book: model.book, chapter: ch, open: { model.touch(); openDeep(r.ch) },
                             openSub: { k in model.touch(); openDeep(r.ch, sub: k) },
                             showAll: { model.touch(); sheet = .subs(r.ch) })
                if let g = ch.gua, let w = StudyStore.pack(model.book.id)?.yaoWalk(ch: r.ch) {
                    YaoWalkEntry(w: w, binary: g.binary, accent: theme.accentColor) { model.touch(); sheet = .study(.gua(r.ch)) }.padding(.top, 4)
                }
                if let y = ch.yanyi, !y.isEmpty {
                    Text("延伸").font(Fonts.sys(12, weight: .semibold)).foregroundStyle(theme.accentColor).kerning(2)
                    ForEach(y, id: \.self) { p in
                        Text(p).font(Fonts.sys(15)).lineSpacing(7).foregroundStyle(Ink.soft)
                    }
                }
                AroundChapter(book: model.book, ch: r.ch, accent: theme.accentColor) { route in model.touch(); sheet = .study(route) }
                // 周易每卦:相连的卦(综、错、互、卦序前后,序卦 / 杂卦说它的那一句)
                if ch.gua != nil, let study = StudyStore.pack(model.book.id) {
                    RelatedGuaView(book: model.book, pack: model.pack, study: study, ch: r.ch, accent: theme.accentColor) { loc in
                        model.touch(); model.follow(loc)
                    }
                    .padding(.top, 4)
                }
                // 紫微斗数全书卷二《安身命例》:章末一个「十二宫安星」入口(规则表随 App 带)
                if model.book.id == ZiweiRules.book, r.ch == ZiweiRules.chapter, ZiweiRules.table != nil {
                    ZiweiEntry(accent: theme.accentColor, title: "十二宫安星") { model.touch(); sheet = .study(.form("ziwei")) }
                        .padding(.top, 4)
                }
                if last && next == nil {      // 手排次序的路径走到全书末章时还有下一处(帛书的次序:八十一章之后是第一章),先接着走
                    FinishButton(pack: model.pack, finish: {
                        model.pause()            // 先结清这一段,账单里有它
                        FinishedStore.shared.markFinished(model.pack)
                        Stats.shared.recompute()
                        finishReplay = false; showFinish = true
                    }, replay: { model.pause(); finishReplay = true; showFinish = true })
                    .padding(.top, 8)
                } else if let next {
                    Button { model.jump(toChapter: next) } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(model.plan != nil ? "读法 · 下一\(model.book.unit)" : "下一\(model.book.unit)").font(Fonts.sys(12)).opacity(0.85)
                                Text(model.chapter(next).title).font(Fonts.song(18, bold: true))
                            }
                            Spacer()
                            Image(systemName: "arrow.right")
                        }
                        .padding(18).background(theme.accentColor, in: RoundedRectangle(cornerRadius: 16)).foregroundStyle(.white)
                    }
                    .padding(.top, 8)
                } else if let p = model.plan {
                    // 读法走到头了(不是全书最后一章)
                    VStack(alignment: .leading, spacing: 10) {
                        Text("「\(p.title)」到这里读完了").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                        Button { withAnimation { model.setPath(nil) } } label: {
                            Label("通读全书", systemImage: "book").font(Fonts.sys(15, weight: .semibold)).foregroundStyle(theme.accentColor)
                                .padding(.horizontal, 14).padding(.vertical, 8).background(theme.accentColor.opacity(0.1), in: Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.top, 8)
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 28).padding(.vertical, 24)
            .frame(maxWidth: .infinity)
        }
    }
}

extension Note: Identifiable { var id: String { k + d } }

/// 注释气泡:上面一句话释义,下面(详注才有)一段展开。
struct NoteSheet: View {
    let note: Note
    let accent: Color
    /// 这几个字另有互指时底下那一行的字(nil 不出)与点了做什么。
    var xref: String? = nil
    var openXref: () -> Void = {}
    @State private var measured: CGFloat = 0
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                NoteContent(note: note, accent: accent)
                if let xref {
                    Button(action: openXref) {
                        HStack(spacing: 8) {
                            Text("互指").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                            Text(xref).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text).lineLimit(1)
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(accent)
                        }
                        .padding(.horizontal, 14).padding(.vertical, 11).frame(minHeight: 44)
                        .background(accent.opacity(0.09), in: RoundedRectangle(cornerRadius: 12))
                        .contentShape(RoundedRectangle(cornerRadius: 12))
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 4)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("互指\u{FF0C}" + xref)
                    .accessibilityHint("收起注\u{FF0C}看另一处的原文")
                    .accessibilityAddTraits(.isButton)
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(24)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .modifier(SheetEdgeFade())       // 上滚时字不从表单上下沿漏出去(见 EdgeFadeMask)
        .background(Ink.paper)
        .modifier(FitDetent(height: measured, fallback: note.x == nil ? 200 : 380, cap: 560))
    }
}

/// 一条注的内容:词、读音、释义、展开的一段(注释气泡与带概念入口的详注表单共用)。
struct NoteContent: View {
    let note: Note
    let accent: Color
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text(note.k).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text)
            if let r = note.r { Text(r).font(Fonts.num(15, weight: .medium)).foregroundStyle(accent) }
        }
        Text(note.d).font(Fonts.sys(17, weight: .medium, for: note.d)).lineSpacing(5).foregroundStyle(Ink.text)
        if let x = note.x {
            HStack(alignment: .top, spacing: 12) {
                RoundedRectangle(cornerRadius: 2).fill(accent.opacity(0.7)).frame(width: 3)
                Text(x).font(Fonts.sys(16, for: x)).lineSpacing(7).foregroundStyle(Ink.soft)
            }
            .padding(.top, 2)
        }
    }
}

/// 说明卡的表单见 SetSheet.swift(StudyBrowser / StudyCardPage):卡、汇读、第二目录同一张表单里一层层点。

/// 目录里一章的状态:学过(满这一章的读完时长)一枚小印;读到一半(有时长、不满)空心圈;没读不标。
/// learned 由统计那边判(时间够 + 读到章末,或手动标过);goal 只用来画圈走到哪了。
struct ChapterMark: View {
    let sec: Int
    var goal: Int = Stats.learnedCap
    let learned: Bool
    let color: Color
    var body: some View {
        Group {
            if learned {
                Image(systemName: "checkmark").font(Fonts.sys(10, weight: .heavy)).foregroundStyle(.white)
                    .frame(width: 20, height: 20)
                    .background(color, in: RoundedRectangle(cornerRadius: 5))
                    .rotationEffect(.degrees(-6))
                    .accessibilityLabel("学过")
            } else if sec > 0 {
                Circle().stroke(color.opacity(0.6), lineWidth: 1.6).frame(width: 16, height: 16)
                    .overlay(Circle().trim(from: 0, to: min(1, Double(sec) / Double(max(goal, 1)))).stroke(color, style: StrokeStyle(lineWidth: 1.6, lineCap: .round)).rotationEffect(.degrees(-90)))
                    .frame(width: 20, height: 20)
                    .accessibilityLabel("读到一半")
            } else {
                Color.clear.frame(width: 20, height: 20)
            }
        }
        // 对勾图标在旁白里会带出「已选」特征:整个标记只读一个词
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(learned ? "学过" : sec > 0 ? "读到一半" : "")
        .accessibilityHidden(!learned && sec <= 0)
    }
}

/// 全书最后一章章末页的按钮:没学完是「学完这本书」,学完了是「已学完 · 再看一遍账单」。
/// 单独成一个 View:章末页是预先建好的 UIHostingController,在这里读 FinishedStore 才会随它刷新。
struct FinishButton: View {
    let pack: BookPack
    let finish: () -> Void
    let replay: () -> Void
    var body: some View {
        if FinishedStore.shared.isFinished(pack) {
            Button(action: replay) {
                Label("已学完 · 再看一遍账单", systemImage: "checkmark.seal")
                    .font(Fonts.song(18, bold: true)).frame(maxWidth: .infinity).padding(.vertical, 16)
                    .background(Ink.cinnabar.opacity(0.1), in: RoundedRectangle(cornerRadius: 16)).foregroundStyle(Ink.cinnabar)
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Ink.cinnabar.opacity(0.35), lineWidth: 1))
            }
        } else {
            Button(action: finish) {
                Label("学完这本书", systemImage: "checkmark.seal.fill")
                    .font(Fonts.song(18, bold: true)).frame(maxWidth: .infinity).padding(.vertical, 16)
                    .background(Ink.cinnabar, in: RoundedRectangle(cornerRadius: 16)).foregroundStyle(.white)
            }
        }
    }
}

/// 章末页右上:这一章学过了没有(学过 / 已读 N 分钟 · 再读 N 分就算学过)。单独成 View,随统计刷新。
/// 门槛按这一章的长短算(走查 U-16),所以这里报的是「还差多少」,不再写死「满 3 分钟」。
struct ChapterLearnedTag: View {
    let src: Src
    let color: Color
    var body: some View {
        let sec = Stats.shared.sec(src)
        let goal = Stats.shared.learnedSec(src)
        if Stats.shared.learned(src) {
            LearnedStamp(color: color)
        } else if sec > 0, sec < goal {
            Text((sec < 60 ? "已读不到 1 分钟" : "已读 \(sec / 60) 分钟") + " · " + Self.toGo(goal - sec)).font(Fonts.sys(12)).foregroundStyle(Ink.faint)
        }
    }

    /// 「再读 2 分钟就算学过」/「再读 40 秒就算学过」(不足 1 分钟按秒说,不写「0 分钟」)。
    static func toGo(_ left: Int) -> String {
        let n = max(left, 1)
        return n >= 60 ? "再读 \(Int((Double(n) / 60).rounded(.up))) 分钟就算学过" : "再读 \(n) 秒就算学过"
    }
}

/// 一章刚学过时,页脚章名旁落下的小印。
struct LearnedStamp: View {
    let color: Color
    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: "checkmark").font(Fonts.sys(8, weight: .heavy, grow: Fonts.growGrid))
            Text("学过").font(Fonts.song(10, bold: true, grow: Fonts.growGrid))
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 6).padding(.vertical, 2.5)
        .background(color, in: RoundedRectangle(cornerRadius: 4))
        .rotationEffect(.degrees(-6))
        .accessibilityLabel("这一章学过了")
    }
}

/// 阅读页悬浮工具钮的尺寸(走查 U-13:可点区域 ≥ 44×44 点)。
/// 圆面照旧 38 点(视觉不变),外面垫一圈透明热区到 44;并排时间距收到 4——
/// 一个钮占 44 + 4,与此前 38 + 10 同宽,小屏上七个钮并排不至于挤坏或折行。
enum ReaderChrome {
    static let dot: CGFloat = 38
    static let hit: CGFloat = 44
    static let gap: CGFloat = 4
}

extension View {
    /// 把一个工具钮的可点区域垫到 44×44(视觉大小不变)。
    func floatHit() -> some View {
        frame(width: ReaderChrome.hit, height: ReaderChrome.hit).contentShape(Rectangle())
    }
}


/// 超大章分片排版时,正文位置上的占位:进度 + 一句交代 +(有退路时)取消。
/// 此前这几秒里主线程被占着,界面像卡死(走查 P-1 的尾巴)。
struct LayoutProgressView: View {
    let progress: Double
    let accent: Color
    var cancel: (() -> Void)?
    var body: some View {
        VStack(spacing: 14) {
            Text("正在排版 \(Int(progress * 100))%").font(Fonts.song(17)).foregroundStyle(Ink.soft)
            ProgressView(value: progress).progressViewStyle(.linear).tint(accent).frame(maxWidth: 220)
            Text("这一章很长，排好就能翻页").font(Fonts.sys(13)).foregroundStyle(Ink.faint)
            if let cancel {
                Button(action: cancel) {
                    Text("取消").font(Fonts.sys(15, weight: .medium)).foregroundStyle(Ink.text)
                        .padding(.horizontal, 22).frame(height: 44)
                        .background(Ink.card, in: Capsule())
                        .overlay(Capsule().stroke(Ink.line, lineWidth: 0.5))
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("正在排版，\(Int(progress * 100))%")
    }
}
