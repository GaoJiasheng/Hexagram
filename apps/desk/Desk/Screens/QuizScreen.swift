import SwiftUI
import UIKit

// 自测(读法包 G 的后半,docs/desk-reading-spec.md §2 G):一轮 10 题,先出「还不会」与没做过的。
// 四选一答完当场标对错、显示正确项与原文那一句,下面「去原文」「下一题」;列举接答逐项显、全显完自己判「会了 / 再来」。
// 一轮完了一页小结:这一轮几题、答错的几题(可「再做这几题」)、再来一轮、回书首页。不显示百分比、不显示累计正确率。
// 出题在 Model/Quiz.swift;记录同背诵(QuizStore,只在本机);做题计入学习时长(ReadClock,记在这一题所在的那一章)。

/// 打开自测:哪一本、读法包 quiz 的第几种。seed 给了就出固定的一轮(调试、截图)。
/// 命理底座的题(MingliQuiz)另走 mingli:这次可选的题型(一种就直接出题,几种先进选题页);pick 给了就跳过选题页直接出这几种(调试)。
struct QuizTarget: Identifiable {
    let id = UUID()
    var book: BookInfo
    var pack: BookPack
    var quiz: Int
    var seed: UInt64? = nil
    var mingli: [MingliQuiz.Kind]? = nil
    var pick: [MingliQuiz.Kind]? = nil
}

/// 内容不满一屏时垂直居中偏上(上下留白一比二,内容约在可用高度的三分之一处);长了照旧从顶上排、可滚。背诵与自测共用。
struct TopThirdScroll<Content: View>: View {
    /// 变成某个 id 时把那一块滚进屏(底边贴屏底)(命理题答完:对错与配图滚进来,观数第 3 批);nil 不动。
    var focus: String? = nil
    @ViewBuilder var content: Content
    @State private var h: CGFloat = 0
    var body: some View {
        GeometryReader { geo in
            ScrollViewReader { proxy in
                ScrollView {
                    content
                        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { h = $0 }
                        .padding(.top, h > 0 ? max(0, (geo.size.height - h) / 3) : 0)
                        .frame(maxWidth: .infinity)
                }
                .scrollIndicators(.hidden)
                .scrollBounceBehavior(.basedOnSize)
                .onChange(of: focus) { _, f in
                    guard let f else { return }
                    // 图的底边贴到屏底:图整个进屏,上面尽量留着对错
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { withAnimation(.easeOut(duration: 0.3)) { proxy.scrollTo(f, anchor: .bottom) } }
                }
            }
        }
    }
}

struct QuizScreen: View {
    let target: QuizTarget
    /// 「去原文」:关掉自测、跳到那一处(由打开它的地方接)。nil 不出这个钮。
    var goTo: ((StudyPack.Loc) -> Void)?
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @AppStorage(TextSize.key) private var textSize = TextSize.standard.rawValue

    @State private var bank: [QuizItem] = []
    @State private var why: String?
    @State private var round: [QuizItem] = []
    @State private var index = 0
    @State private var picked: Int?          // 四选一选了哪一项
    @State private var shown = 0             // 列举接答显出了几项
    @State private var results: [String: Bool] = [:]   // 这一轮:题键 → 会不会
    @State private var rng = QuizRNG()
    @State private var clock = ReadClock()
    /// 命理题:这一轮出哪几种(nil = 还在选题页)。
    @State private var kinds: [MingliQuiz.Kind]?
    /// 命理题答后「看这张卡 / 在表里看」:在自测上面叠开概念卡表单。
    @State private var route: StudyRoute?

    private var book: BookInfo { target.book }
    private var theme: BookTheme { book.theme }
    private var study: StudyPack? { StudyStore.pack(book.id) }
    private var quiz: StudyPack.Quiz? { study?.quiz[safe: target.quiz] }
    private var item: QuizItem? { round[safe: index] }
    private var isMingli: Bool { target.mingli != nil }
    /// 顶栏题名:读法包的 title;列举接答的 title 举的是一例(「五事是哪五事」),一轮里各题问的是不同的列举,顶栏写题型名
    private var barTitle: String {
        if isMingli {
            guard let ks = kinds else { return "考一考" }
            return ks.count == 1 ? ks[0].title : "命理底座 · 混着考"
        }
        return quiz?.kind == QuizKind.listRecall.rawValue ? "列举接答" : (quiz?.title ?? "自测")
    }
    private var finished: Bool { !round.isEmpty && index >= round.count }
    /// 这一题记在哪一份本机记录里。
    private func storeKey(_ it: QuizItem) -> String? {
        if let r = it.ref { return QuizStore.key(group: MingliQuiz.group, r.kind) }
        return quiz.map { QuizStore.key(book.id, $0) }
    }
    /// 这一轮用到的记录(命理题几种合在一起;题键带题型,不会撞)。
    private var roundRecs: [String: ReciteStore.Rec] {
        if let ks = kinds { return ks.reduce(into: [:]) { $0.merge(QuizStore.shared.recs(key: QuizStore.key(group: MingliQuiz.group, $1))) { a, _ in a } } }
        return quiz.map { QuizStore.shared.recs(book.id, $0) } ?? [:]
    }

    var body: some View {
        ZStack {
            theme.paperColor.ignoresSafeArea()
            LinearGradient(colors: [theme.accentColor.opacity(0.12), .clear], startPoint: .top, endPoint: .center)
                .ignoresSafeArea().accessibilityHidden(true)
            VStack(spacing: 0) {
                topBar
                if let it = item { question(it).id(it.id + "#\(index)").transition(.opacity) }
                else if finished { summary }
                else if isMingli, kinds == nil { mingliPicker }
                else {
                    Spacer()
                    Text(why ?? "这一种题这本书还出不了").font(Fonts.song(17)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).padding(24)
                    Spacer()
                }
            }
        }
        .onAppear { if bank.isEmpty { setup() } }
        .onChange(of: index) { _, _ in startClock() }
        .onChange(of: phase) { _, p in if p == .active { startClock() } else { clock.settle() } }
        .onDisappear { clock.stop() }
        .sheet(item: $route) { r in
            StudyBrowser(book: book, pack: target.pack, start: r, accent: theme.accentColor) { loc, _ in
                route = nil
                guard let goTo else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { clock.settle(); dismiss(); goTo(loc) }
            }
            .environment(\.deskInQuiz, true)      // 自测里打开的概念卡不再出「考一考这张」(免得自测里再开一层自测)
        }
        .task { if isMingli { await BaseStore.shared.ensure(book) } }
    }

    // MARK: 顶栏

    private var topBar: some View {
        HStack(spacing: 10) {
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(Fonts.sys(15, weight: .semibold)).frame(width: 38, height: 38)
                    .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Circle())
            }
            .accessibilityLabel("关闭自测")
            Text(barTitle).font(Fonts.sys(14, weight: .semibold)).lineLimit(1)
                .padding(.horizontal, 12).frame(height: 38)
                .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Capsule())
                .accessibilityAddTraits(.isHeader)
            Spacer()
            if item != nil {
                Text("第 \(index + 1) / \(round.count) 题").font(Fonts.num(13.5, weight: .semibold)).foregroundStyle(Ink.soft)
                    .accessibilityLabel("第 \(index + 1) 题，这一轮共 \(round.count) 题")
            }
        }
        .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 6)
    }

    // MARK: 一题

    private func question(_ it: QuizItem) -> some View {
        GeometryReader { geo in
            let auto = min(34, max(22, floor(geo.size.width / 22)))
            let font = floor(auto * 1.02 * TextSize.of(textSize).scale)
            VStack(spacing: 0) {
                // 命理题答完:配图(支环画线、十神盘、长生轮)在对错下面,滚到对错那一块,图跟着进屏
                let fig = it.ref != nil ? MingliQuiz.figure(it.id, answered: picked != nil) : nil
                TopThirdScroll(focus: picked != nil && fig != nil ? "fig:" + it.id : nil) {
                    VStack(alignment: .leading, spacing: 18) {
                        promptBlock(it, font: font)
                        if it.isChoice { options(it) } else { listSlots(it) }
                        if picked != nil, it.isChoice { feedback(it) }
                        if let fig { quizFigure(fig).id("fig:" + it.id) }
                    }
                    .padding(.vertical, 10)
                }
                bottomBar(it)
            }
            .padding(.horizontal, geo.size.width > 600 ? 48 : 22)
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
            .padding(.bottom, 8)
        }
    }

    @ViewBuilder private func promptBlock(_ it: QuizItem, font: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            // 出处答前只给接下句与列举:论语篇名多是人名(颜渊、子张)、卦序即卦、成语所在的篇近乎点出故事,答后再显
            if it.kind == .nextLine || it.kind == .listRecall || picked != nil { Text(it.head).font(Fonts.song(15)).foregroundStyle(Ink.soft) }
            if let b = it.promptBinary {
                HexFigure(binary: b, width: 120, bar: 15, gap: 11) { _ in Ink.text.opacity(0.85) }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(HexFigure.spoken(b, name: nil))
            } else {
                // 很长的引文(墨子、商君书、长短经「这是谁说的」动辄两三百字)再小一号,首屏才看得到问句与选项
                let size = it.kind == .guaName ? font * 1.6 : it.prompt.count > 180 ? font * 0.7 : it.kind == .whoSaid || it.prompt.count > 60 ? font * 0.82 : it.kind == .listRecall || it.kind == .whom ? font * 0.9 : font
                Text(it.prompt).font(Font(Fonts.uiSong(size) as CTFont)).foregroundStyle(Ink.text)
                    .lineSpacing(size * 0.5)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityLabel(it.kind == .whoSaid ? QuizMaker.spokenMasked(it.prompt) : it.prompt)
            }
            if !it.question.isEmpty {
                Text(it.question).font(Fonts.song(17, bold: true)).foregroundStyle(theme.accentColor)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    // MARK: 四选一

    private static let letters = ["A", "B", "C", "D", "E"]
    /// 新题型读屏念「选项一」。
    private static let ordinals = ["一", "二", "三", "四", "五"]

    private func options(_ it: QuizItem) -> some View {
        VStack(spacing: 10) {
            ForEach(Array(it.choices.enumerated()), id: \.offset) { i, c in
                optionRow(it, i, c)
            }
        }
    }

    private func optionRow(_ it: QuizItem, _ i: Int, _ c: QuizChoice) -> some View {
        let answered = picked != nil
        let right = i == it.answer
        let mine = picked == i
        let accent = theme.accentColor
        let tint: Color = !answered ? Ink.text : right ? accent : mine ? Ink.cinnabar : Ink.faint
        let letter = Self.letters[safe: i] ?? ""
        return Button { pick(i) } label: {
            HStack(alignment: .center, spacing: 14) {
                Text(letter).font(Fonts.num(14, weight: .bold)).foregroundStyle(answered && (right || mine) ? .white : tint)
                    .frame(width: 28, height: 28)
                    .background(answered && right ? accent : answered && mine ? Ink.cinnabar : Ink.line.opacity(0.7), in: Circle())
                if it.figureChoices, let b = c.binary {
                    HexFigure(binary: b, width: 44, bar: 5.5, gap: 4.5) { _ in tint.opacity(answered && !right && !mine ? 0.5 : 0.85) }
                        .padding(.vertical, 4)
                    if answered { Text(c.text).font(Fonts.song(16, bold: right)).foregroundStyle(tint) }
                } else {
                    Text(c.text).font(Fonts.song(17, bold: answered && right)).foregroundStyle(tint)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                if answered && (right || mine) {
                    Image(systemName: right ? "checkmark" : "xmark").font(Fonts.sys(14, weight: .bold)).foregroundStyle(right ? accent : Ink.cinnabar)
                }
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(answered && right ? accent.opacity(0.12) : answered && mine ? Ink.cinnabar.opacity(0.08) : Ink.card, in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(answered && right ? accent.opacity(0.6) : answered && mine ? Ink.cinnabar.opacity(0.5) : Ink.line, lineWidth: answered && (right || mine) ? 1.5 : 1))
            .contentShape(RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(optionSpoken(it, i, c))
        .accessibilityAddTraits(answered ? [] : .isButton)
        .accessibilityIdentifier("选项 \(letter)")
    }

    /// 读屏:「选项 A,乾」(命理、这是对谁说的念「选项一,七杀」);卦画选项读阴阳;答后接「正确答案」或「你选的,答错了」。
    private func optionSpoken(_ it: QuizItem, _ i: Int, _ c: QuizChoice) -> String {
        var s = it.plainSpoken ? "选项\(Self.ordinals[safe: i] ?? "")\u{FF0C}" : "选项 \(Self.letters[safe: i] ?? "")\u{FF0C}"
        if it.figureChoices, let b = c.binary { s += HexFigure.spoken(b, name: picked != nil ? c.text : nil) } else { s += c.text }
        if picked != nil {
            if i == it.answer { s += picked == i ? "\u{FF0C}你选的\u{FF0C}答对了" : "\u{FF0C}正确答案" }
            else if picked == i { s += "\u{FF0C}你选的\u{FF0C}答错了" }
        }
        return s
    }

    /// 答后:对错一句,原文那一句(出处),另一行说明。
    private func feedback(_ it: QuizItem) -> some View {
        let ok = picked == it.answer
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: ok ? "checkmark.circle.fill" : "xmark.circle.fill").font(Fonts.sys(17)).foregroundStyle(ok ? theme.accentColor : Ink.cinnabar)
                Text(verdict(it)).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
            }
            HStack(alignment: .top, spacing: 10) {
                RoundedRectangle(cornerRadius: 1.5).fill(theme.accent2Color.opacity(0.7)).frame(width: 3)
                VStack(alignment: .leading, spacing: 6) {
                    if let ctx = it.context {
                        // 这是对谁说的:那一段原文(问句、答句都在),答句加重
                        Text(contextText(ctx, it.contextKey)).font(Fonts.song(17)).foregroundStyle(Ink.text).lineSpacing(6).fixedSize(horizontal: false, vertical: true)
                    } else {
                        Text(it.source).font(Fonts.song(17)).foregroundStyle(Ink.text).lineSpacing(6).fixedSize(horizontal: false, vertical: true)
                    }
                    if let e = it.extra { Text(e).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                    Text(it.head).font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityElement(children: .combine)
            if let r = it.ref { mingliLinks(r) }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .accessibilityElement(children: it.ref == nil ? .combine : .contain)
    }

    /// 命理题的配图(观数第 3 批):支环答前只亮几支、答完画线;十神盘、长生轮答完才出。件变了(答前→答后)整件重建。
    private func quizFigure(_ f: StudyPack.Fig) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(picked == nil ? "在图上找这几支" : "图上看").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(theme.accentColor)
                .accessibilityHidden(true)
            // 精简摆法:收起拨参数的那几排、盘缩小,答完对错与图一屏看完(观数第 4 批收第 3 批的粗糙)
            FigKitView(fig: f, accent: theme.accentColor, accent2: theme.accent2Color)
                .environment(\.kitCompact, true)
                .frame(maxWidth: 380)
                .frame(maxWidth: .infinity)
            KitFoot()
        }
        .id(f)
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
        .transition(.opacity)
    }

    private func contextText(_ o: String, _ k: String?) -> AttributedString {
        var a = AttributedString(o)
        if let k, !k.isEmpty, let r = a.range(of: k) {
            a[r].font = Fonts.song(17, bold: true)
            a[r].foregroundColor = theme.accentColor
        }
        return a
    }

    /// 命理题答后的两个去处:「看这张卡 ›」(概念卡)、「在表里看 ›」(带着这一题的选项打开对应小表)。组包不在本机、找不到卡的不出。
    @ViewBuilder private func mingliLinks(_ r: MingliQuiz.Ref) -> some View {
        let base = BaseStore.shared.pack(for: book.id)
        let card = base.flatMap { b in r.concepts.lazy.compactMap { b.concept(named: $0) }.first ?? r.widget.flatMap { b.widgetCard($0) } }
        let table = base.flatMap { b in r.widget.flatMap { w in card.flatMap { b.concepts[$0]?.widget == w.rawValue ? $0 : nil } ?? b.widgetCard(w) } }
        if card != nil || table != nil {
            HStack(spacing: 8) {
                if let card { linkButton("看这张卡", hint: "打开「\(base?.concepts[card]?.name ?? "")」概念卡") { route = .concept(card) } }
                if let table, let w = r.widget { linkButton("在表里看", hint: "打开\(w.title)\u{FF0C}带着这一题的选项") { route = .conceptAt(table, r.seed) } }
                Spacer(minLength: 0)
            }
        }
    }

    private func linkButton(_ s: String, hint: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 3) {
                Text(s).font(Fonts.sys(14.5, weight: .semibold))
                Image(systemName: "chevron.right").font(Fonts.sys(10.5, weight: .bold))
            }
            .foregroundStyle(theme.accentColor)
            .padding(.horizontal, 12)
            .frame(minWidth: 44, minHeight: 44)
            .background(theme.accentColor.opacity(0.08), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(s)
        .accessibilityHint(hint)
    }

    private func verdict(_ it: QuizItem) -> String {
        guard let p = picked else { return "" }
        if it.plainSpoken { return p == it.answer ? "对" : "不对\u{FF0C}应为\(it.correct?.text ?? "")" }
        if p == it.answer { return "答对了" }
        let l = Self.letters[safe: it.answer] ?? ""
        return it.figureChoices ? "答错了 · 正确的是 \(l)\u{FF08}\(it.correct?.text ?? "")\u{FF09}" : "答错了 · 正确的是 \(l)"
    }

    // MARK: 列举接答

    private func listSlots(_ it: QuizItem) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(it.list.enumerated()), id: \.offset) { i, e in
                if i > 0 { Rectangle().fill(Ink.line).frame(height: 0.5) }
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    Text("\(i + 1)").font(Fonts.num(13, weight: .bold)).foregroundStyle(theme.accentColor).frame(width: 20, alignment: .leading)
                    if i < shown {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(e.k).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                            if !e.line.isEmpty, e.line != e.k {
                                Text(e.line).font(Fonts.song(14.5)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    } else {
                        RoundedRectangle(cornerRadius: 4).fill(theme.accentColor.opacity(0.1)).frame(width: 96, height: 20)
                            .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 4 }
                    }
                    Spacer(minLength: 0)
                }
                .padding(.vertical, 11)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(i < shown ? "第 \(i + 1) 项\u{FF0C}\(e.k)" + (e.line.isEmpty || e.line == e.k ? "" : "\u{FF0C}原文\u{FF1A}\(e.line)") : "第 \(i + 1) 项\u{FF0C}还没显出")
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 4)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .contentShape(Rectangle())
        .onTapGesture { revealNext(it) }
        .accessibilityAction(named: "显出下一项") { revealNext(it) }
    }

    // MARK: 底栏

    @ViewBuilder private func bottomBar(_ it: QuizItem) -> some View {
        if it.isChoice {
            if picked != nil {
                HStack(spacing: 12) {
                    if let goTo, it.ref == nil { secondary(it.kind == .whom ? "去那里" : "去原文", icon: "book") { clock.settle(); dismiss(); goTo(it.at) } }
                    primary(index + 1 < round.count ? "下一题" : "看这一轮", icon: "arrow.right") { next() }
                }
                .padding(.top, 10)
            }
        } else if shown < it.list.count {
            HStack(spacing: 12) {
                primary("显出下一项", icon: "eye") { revealNext(it) }
            }
            .padding(.top, 10)
        } else {
            VStack(spacing: 10) {
                if let goTo {
                    Button { clock.settle(); dismiss(); goTo(it.at) } label: {
                        Label("去原文", systemImage: "book").font(Fonts.sys(13.5, weight: .medium))
                            .padding(.horizontal, 12).padding(.vertical, 8).foregroundStyle(Ink.soft)
                            .background(Ink.line.opacity(0.6), in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                }
                HStack(spacing: 12) {
                    secondary("再来", icon: "arrow.counterclockwise") { judge(it, known: false) }
                        .accessibilityHint("记作还不会\u{FF0C}下一轮先出")
                    primary("会了", icon: "checkmark") { judge(it, known: true) }
                }
            }
            .padding(.top, 10)
        }
    }

    private func primary(_ s: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(s, systemImage: icon).font(Fonts.song(17, bold: true))
                .frame(maxWidth: .infinity).padding(.vertical, 14)
                .foregroundStyle(.white)
                .background(theme.accentColor, in: RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(s)
    }

    private func secondary(_ s: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(s, systemImage: icon).font(Fonts.song(17, bold: true))
                .frame(maxWidth: .infinity).padding(.vertical, 14)
                .foregroundStyle(theme.accentColor)
                .background(theme.accentColor.opacity(0.1), in: RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(s)
    }

    // MARK: 小结

    private var summary: some View {
        let wrong = round.filter { results[$0.id] == false }
        return TopThirdScroll {
            VStack(alignment: .leading, spacing: 16) {
                Image(systemName: "checkmark.seal").font(Fonts.sys(36, weight: .light)).foregroundStyle(theme.accentColor).accessibilityHidden(true)
                Text("这一轮 \(round.count) 题").font(Fonts.song(26, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                if isMingli {
                    // 命理题:只说对了几题、哪几类还生(混着考按题型,单一题型按答案)
                    Text("对了 \(round.count - wrong.count) 题。" + (rawKinds(wrong).isEmpty ? "" : "还生的\u{FF1A}" + rawKinds(wrong).joined(separator: "、") + "。"))
                        .font(Fonts.song(17)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                }
                Text(wrong.isEmpty ? "这一轮没有答错的。记录只存在这台设备上。" : "下面 \(wrong.count) 题还不会\u{FF0C}下一轮先出。记录只存在这台设备上。")
                    .font(Fonts.sys(14)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                if !wrong.isEmpty {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(Array(wrong.enumerated()), id: \.element.id) { i, it in
                            if i > 0 { Rectangle().fill(Ink.line).frame(height: 0.5) }
                            wrongRow(it)
                        }
                    }
                    .padding(.horizontal, 14).padding(.vertical, 2)
                    .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
                }
                VStack(spacing: 10) {
                    if !wrong.isEmpty { primary("再做这几题", icon: "arrow.counterclockwise") { start(wrong) } }
                    if wrong.isEmpty { primary("再来一轮", icon: "arrow.clockwise") { newRound() } }
                    else { secondary("再来一轮", icon: "arrow.clockwise") { newRound() } }
                    if isMingli, (target.mingli?.count ?? 0) > 1 {
                        Button("换一种题") { withAnimation(.easeInOut(duration: 0.2)) { round = []; index = 0; kinds = nil } }
                            .font(Fonts.sys(15, weight: .medium)).foregroundStyle(theme.accentColor).frame(maxWidth: .infinity, minHeight: 44)
                    }
                    Button(isMingli ? "关闭" : "回书首页") { dismiss() }.font(Fonts.sys(15, weight: .medium)).foregroundStyle(Ink.soft).padding(.top, 4)
                        .frame(maxWidth: .infinity)
                }
                .padding(.top, 6)
            }
            .padding(.horizontal, 22)
            .frame(maxWidth: 640)
        }
    }

    // MARK: 命理题的选题页

    /// 选题页(样式同书首页「背诵与自测」里的自测一节):几种可选时先「这几种混着来」,再各种题型一行(问什么 · 共几题 · 还不会几题)。
    private var mingliPicker: some View {
        let offered = target.mingli ?? []
        return ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("考一考").font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                Text("命理底座 · 题目由规则现算\u{FF0C}只考规则本身\u{FF0C}不涉吉凶").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                    .fixedSize(horizontal: false, vertical: true)
                VStack(alignment: .leading, spacing: 0) {
                    if offered.count > 1 {
                        pickerRow(title: "这几种混着来", sub: "每类轮着出", icon: "shuffle", count: offered.reduce(0) { $0 + MingliQuiz.keys($1).count }, wrong: nil) { begin(offered) }
                    }
                    ForEach(offered) { k in
                        if offered.count > 1 || k != offered.first { Rectangle().fill(Ink.line).frame(height: 0.5) }
                        let recs = QuizStore.shared.recs(key: QuizStore.key(group: MingliQuiz.group, k))
                        pickerRow(title: k.title, sub: k.sample, icon: k.icon, count: MingliQuiz.keys(k).count,
                                  wrong: recs.values.filter { !$0.known }.count) { begin([k]) }
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 4)
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
                Text("各家说法不一之处不出题\u{FF1A}十二长生只出阳干\u{FF0C}月令只出两说一致的月\u{FF0C}一对地支兼有两种关系的不问。记录只存在这台设备上。")
                    .font(Fonts.sys(12)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true).padding(.top, 4)
            }
            .padding(.horizontal, 22).padding(.top, 12).padding(.bottom, 30)
            .frame(maxWidth: 640).frame(maxWidth: .infinity)
        }
    }

    private func pickerRow(title: String, sub: String, icon: String, count: Int, wrong: Int?, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).font(Fonts.sys(14, weight: .medium)).foregroundStyle(theme.accentColor).frame(width: 22)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(title).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                        Spacer(minLength: 6)
                        Text("共 \(count) 题").font(Fonts.sys(12.5)).foregroundStyle(Ink.soft)
                    }
                    HStack(alignment: .firstTextBaseline) {
                        Text(sub).font(Fonts.sys(12.5)).foregroundStyle(Ink.faint).lineLimit(1)
                        Spacer(minLength: 6)
                        if let wrong, wrong > 0 { Text("还不会 \(wrong)").font(Fonts.sys(12)).foregroundStyle(Ink.cinnabar) }
                    }
                }
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint).accessibilityHidden(true)
            }
            .padding(.vertical, 12)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(title)\u{FF0C}\(sub)\u{FF0C}共 \(count) 题" + ((wrong ?? 0) > 0 ? "\u{FF0C}还不会 \(wrong!) 题" : ""))
        .accessibilityAddTraits(.isButton)
    }

    private func wrongRow(_ it: QuizItem) -> some View {
        HStack(alignment: .top, spacing: 12) {
            if let b = it.promptBinary ?? (it.figureChoices ? it.correct?.binary : nil) {
                HexFigure(binary: b, width: 22, bar: 3, gap: 2.2) { _ in Ink.text.opacity(0.7) }.padding(.top, 3)
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(wrongTitle(it)).font(Fonts.song(16)).foregroundStyle(Ink.text).lineLimit(2)
                Text(wrongAnswer(it)).font(Fonts.sys(13)).foregroundStyle(theme.accentColor).lineLimit(2)
            }
            Spacer(minLength: 0)
            Text(it.head).font(Fonts.sys(11.5)).foregroundStyle(Ink.faint).lineLimit(1)
        }
        .padding(.vertical, 11)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(it.head)\u{FF0C}" + (it.kind == .whoSaid ? QuizMaker.spokenMasked(wrongTitle(it)) : wrongTitle(it)) + "\u{FF0C}" + wrongAnswer(it))
    }

    /// 还生的几类:混着考按题型名,单一题型按正确答案(十神里的哪几个、合冲刑害里的哪几样)。
    private func rawKinds(_ wrong: [QuizItem]) -> [String] {
        let multi = (kinds?.count ?? 0) > 1
        return wrong.map { multi ? ($0.ref?.kind.title ?? $0.head) : ($0.correct?.text ?? "") }
            .reduce(into: [String]()) { if !$1.isEmpty && !$0.contains($1) { $0.append($1) } }
            .prefix(6).map { $0 }
    }

    private func wrongTitle(_ it: QuizItem) -> String {
        switch it.kind {
        case .guaName: return it.promptBinary != nil ? "这是哪一卦" : "「\(it.prompt)」的卦画"
        case .whoSaid: return String(it.prompt.prefix(26)) + (it.prompt.count > 26 ? "……" : "")
        default: return it.prompt
        }
    }
    private func wrongAnswer(_ it: QuizItem) -> String {
        switch it.kind {
        case .listRecall: return it.list.map(\.k).joined(separator: " · ")
        case .guaName: return "\(it.correct?.text ?? "") · \(it.extra ?? "")"
        default: return it.correct?.text ?? ""
        }
    }

    // MARK: 动作

    private func setup() {
        if let offered = target.mingli {
            if let seed = target.seed { rng = QuizRNG(seed: seed) }
            if let p = target.pick, !p.isEmpty { begin(p) } else if offered.count == 1 { begin(offered) }
            return
        }
        guard let s = study, let q = quiz, let pack = Optional(target.pack) else { why = "这本书没有这一种自测"; return }
        if let seed = target.seed { rng = QuizRNG(seed: seed) }
        #if DEBUG
        let env = ProcessInfo.processInfo.environment
        if env["DESK_QUIZ_RESET"] == "1" { QuizStore.shared.reset(book.id, q) }
        #endif
        let b = QuizMaker.bank(q, study: s, pack: pack, unit: book.unit, rng: &rng)
        bank = b.items
        why = b.why
        newRound()
        #if DEBUG
        debugSetup()
        #endif
    }

    /// 命理题:定下这一轮的题型、出第一轮。
    private func begin(_ ks: [MingliQuiz.Kind]) {
        #if DEBUG
        if ProcessInfo.processInfo.environment["DESK_QUIZ_RESET"] == "1" { for k in ks { QuizStore.shared.reset(key: QuizStore.key(group: MingliQuiz.group, k)) } }
        #endif
        kinds = ks
        newRound()
        #if DEBUG
        debugSetup()
        #endif
    }

    private func newRound() {
        if let ks = kinds {
            bank = MingliQuiz.bank(ks, rng: &rng)
            why = bank.isEmpty ? "出不了题" : nil
            start(MingliQuiz.round(bank, kinds: ks, recs: roundRecs, rng: &rng))
            return
        }
        guard let q = quiz else { return }
        // 每一轮重新出选项(干扰项换一批);题目先后照记录排
        if let s = study { bank = QuizMaker.bank(q, study: s, pack: target.pack, unit: book.unit, rng: &rng).items }
        start(QuizMaker.round(bank, recs: QuizStore.shared.recs(book.id, q), rng: &rng))
    }

    private func start(_ items: [QuizItem]) {
        withAnimation(.easeInOut(duration: 0.2)) {
            round = items
            index = 0
            picked = nil
            shown = 0
            results = [:]
        }
        startClock()
    }

    private func pick(_ i: Int) {
        guard picked == nil, let it = item, let key = storeKey(it) else { return }
        clock.touch()
        let ok = i == it.answer
        UIImpactFeedbackGenerator(style: ok ? .soft : .rigid).impactOccurred()
        withAnimation(.easeOut(duration: 0.18)) { picked = i }
        results[it.id] = ok
        QuizStore.shared.mark(key: key, item: it.id, known: ok)
        let l = Self.letters[safe: it.answer] ?? ""
        UIAccessibility.post(notification: .announcement, argument: it.plainSpoken ? verdictFor(it, i) : ok ? "答对了" : "答错了\u{FF0C}正确答案是 \(l)\u{FF0C}\(it.correct?.text ?? "")")
    }

    private func verdictFor(_ it: QuizItem, _ i: Int) -> String { i == it.answer ? "对" : "不对\u{FF0C}应为\(it.correct?.text ?? "")" }

    private func revealNext(_ it: QuizItem) {
        clock.touch()
        guard shown < it.list.count else { return }
        withAnimation(.easeOut(duration: 0.18)) { shown += 1 }
    }

    private func judge(_ it: QuizItem, known: Bool) {
        guard let q = quiz else { return }
        clock.touch()
        UIImpactFeedbackGenerator(style: known ? .soft : .light).impactOccurred()
        results[it.id] = known
        QuizStore.shared.mark(book.id, q, item: it.id, known: known)
        next()
    }

    private func next() {
        clock.touch()
        withAnimation(.easeInOut(duration: 0.2)) {
            index += 1
            picked = nil
            shown = 0
        }
    }

    private func startClock() {
        // 命理题不属哪一章(at.ch 为 0),不计时
        guard phase == .active, let it = item, it.at.ch > 0, let c = target.pack.chapter(it.at.ch) else { clock.settle(); return }
        clock.start(c.src)
    }

    #if DEBUG
    /// DESK_QUIZ_GUA=figure|name 认卦只出一种变体;DESK_QUIZ_PICK=right|wrong|0…3 第一题直接答;DESK_QUIZ_REVEAL=n 列举显出 n 项(-1 全显);
    /// DESK_QUIZ_SUMMARY=1 整轮自动答完(前三题答错)看小结。出样张用。
    private func debugSetup() {
        let env = ProcessInfo.processInfo.environment
        // DESK_QUIZ_KEY=<题键>(命理题,如 hechong|子|午、yueling|寅|火):这一题排第一题
        if let k = env["DESK_QUIZ_KEY"], let ks = kinds, let kd = MingliQuiz.kind(ofKey: k), ks.contains(kd) {
            var r = QuizRNG(seed: target.seed ?? 1)
            if let it = MingliQuiz.item(k, rng: &r) { round = [it] + round.filter { $0.id != k }.prefix(QuizMaker.roundSize - 1) }
        }
        if let v = env["DESK_QUIZ_GUA"] {
            round = round.map { it in
                guard it.kind == .guaName, let b = it.correct?.binary else { return it }
                var x = it
                let fig = v == "figure"
                x.promptBinary = fig ? b : nil
                x.prompt = fig ? "" : (it.correct?.text ?? "")
                x.question = fig ? "这是哪一卦\u{FF1F}" : "哪一个是「\(it.correct?.text ?? "")」的卦画\u{FF1F}"
                x.figureChoices = !fig
                return x
            }
        }
        if env["DESK_QUIZ_SUMMARY"] == "1" {
            for (i, it) in round.enumerated() { results[it.id] = i >= 3 }
            index = round.count
            return
        }
        if let r = env["DESK_QUIZ_REVEAL"].flatMap(Int.init), let it = item { shown = r < 0 ? it.list.count : min(r, it.list.count) }
        if let p = env["DESK_QUIZ_PICK"], let it = item, it.isChoice {
            let i = p == "right" ? it.answer : p == "wrong" ? (it.answer + 1) % it.choices.count : (Int(p) ?? 0)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { pick(i) }
            // DESK_QUIZ_OPEN=card|table(命理题,配 PICK):答完再打开「看这张卡」/「在表里看」
            if let o = env["DESK_QUIZ_OPEN"], let r = it.ref, let base = BaseStore.shared.pack(for: book.id) {
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
                    let card = r.concepts.lazy.compactMap { base.concept(named: $0) }.first
                    if o == "card", let card { route = .concept(card) }
                    if o == "table", let w = r.widget, let t = card.flatMap({ base.concepts[$0]?.widget == w.rawValue ? $0 : nil }) ?? base.widgetCard(w) { route = .conceptAt(t, r.seed) }
                }
            }
        }
    }
    #endif
}

/// 一种自测这本书能出多少题(书首页「共 N 题」用;固定种子出一次、记住)。
@MainActor
enum QuizCount {
    private static var cache: [String: Int] = [:]
    static func of(_ book: BookInfo, pack: BookPack, _ q: StudyPack.Quiz, study: StudyPack) -> Int {
        let k = book.id + "|" + q.kind + "|" + (q.recite ?? "")
        if let n = cache[k] { return n }
        var r = QuizRNG(seed: 1)
        let n = QuizMaker.bank(q, study: study, pack: pack, unit: book.unit, rng: &r).items.count
        cache[k] = n
        return n
    }
}

#if DEBUG
/// DESK_QUIZ_SELFTEST=1:启动时把六本随 App 带的读法包各种题出一遍,打印题数与违规(同 DeskTests/QuizTests 的几条),不进界面。
enum QuizSelfTest {
    static func run() {
        guard let dir = Bundle.main.url(forResource: "BundledPacks", withExtension: nil) else { print("[quiz-self] 没有内置内容包"); return }
        struct M: Decodable { struct B: Decodable { var id: String; var file: String }; var books: [B] }
        guard let m = try? JSONDecoder().decode(M.self, from: Data(contentsOf: dir.appendingPathComponent("manifest.json"))) else { return }
        var bad = 0
        for id in ["yijing", "daodejing", "lunyu", "sunzi", "zhuangzi", "guiguzi"] {
            guard let su = Bundle.main.url(forResource: "\(id).study", withExtension: "json"),
                  let s = try? JSONDecoder().decode(StudyPack.self, from: Data(contentsOf: su)),
                  let f = m.books.first(where: { $0.id == id })?.file,
                  let p = try? JSONDecoder().decode(BookPack.self, from: Data(contentsOf: dir.appendingPathComponent(f))) else { print("[quiz-self] \(id) 读不到"); bad += 1; continue }
            for q in s.quiz {
                var r = QuizRNG(seed: 7)
                let b = QuizMaker.bank(q, study: s, pack: p, rng: &r)
                print("[quiz-self] \(id) · \(q.kind)\(q.recite.map { "(\($0))" } ?? "") · \(b.items.count) 题" + (b.why.map { " · \($0)" } ?? ""))
                if b.items.count < 10 { bad += 1 }
                for it in b.items where it.isChoice {
                    let texts = Set(it.choices.map(\.text))
                    if it.choices.count != 4 || texts.count != 4 || it.correct == nil { bad += 1; print("[quiz-self] ✗ \(id) \(it.id) 选项", it.choices.map(\.text)) }
                    if it.kind == .whoSaid, let n = it.correct?.text, it.prompt.contains(n) { bad += 1; print("[quiz-self] ✗ \(id) \(it.id) 遮不干净") }
                }
                for seed in 1...20 {
                    var rr = QuizRNG(seed: UInt64(seed))
                    let round = QuizMaker.round(b.items, recs: [:], rng: &rr)
                    let most = Dictionary(grouping: round.compactMap(\.cap), by: { $0 }).values.map(\.count).max() ?? 0
                    if round.count != min(10, b.items.count) || most > 4 { bad += 1; print("[quiz-self] ✗ \(id) \(q.kind) 第 \(seed) 轮 \(round.count) 题、同一人 \(most) 题") }
                }
                if q.kind == "who-said" {
                    let wc = Dictionary(grouping: b.items, by: { $0.correct?.text ?? "" }).mapValues(\.count).sorted { $0.value > $1.value }.prefix(6)
                    print("[quiz-self]   说话人分布", wc.map { "\($0.key)\($0.value)" }.joined(separator: " "))
                }
                for it in b.items.prefix(2) { print("[quiz-self]   例:", it.head, "|", it.prompt.prefix(40), "|", it.choices.map(\.text), it.answer, it.list.map(\.k)) }
            }
        }
        // 命理底座(引擎出题):每种题型穷举题键、出一遍,核选项与答案(细的核对在 DeskTests/MingliQuizTests)
        var total = 0
        for k in MingliQuiz.Kind.allCases {
            let keys = MingliQuiz.keys(k)
            total += keys.count
            var made = 0
            for key in keys {
                var r = QuizRNG(seed: 1)
                guard let it = MingliQuiz.item(key, rng: &r) else { bad += 1; print("[quiz-self] ✗ \(key) 出不了"); continue }
                made += 1
                let n = Set(it.choices.map(\.text)).count
                if n != it.choices.count || it.correct == nil || !(4...5).contains(n) { bad += 1; print("[quiz-self] ✗ \(key) 选项", it.choices.map(\.text)) }
            }
            print("[quiz-self] mingli · \(k.rawValue) \(k.title) · \(made)/\(keys.count) 题")
            for seed in [3, 4] as [UInt64] { if let it = MingliQuiz.one(k, seed: seed) { print("[quiz-self]   例:", it.prompt, "|", it.question, "|", it.choices.map(\.text), it.correct?.text ?? "", "|", it.source, it.extra ?? "") } }
        }
        print("[quiz-self] mingli 合计 \(total) 题")
        print("[quiz-self] 完 · 违规 \(bad)")
    }
}
#endif
