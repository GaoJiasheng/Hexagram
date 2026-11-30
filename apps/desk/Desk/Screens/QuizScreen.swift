import SwiftUI
import UIKit

// 自测(读法包 G 的后半,docs/desk-reading-spec.md §2 G):一轮 10 题,先出「还不会」与没做过的。
// 四选一答完当场标对错、显示正确项与原文那一句,下面「去原文」「下一题」;列举接答逐项显、全显完自己判「会了 / 再来」。
// 一轮完了一页小结:这一轮几题、答错的几题(可「再做这几题」)、再来一轮、回书首页。不显示百分比、不显示累计正确率。
// 出题在 Model/Quiz.swift;记录同背诵(QuizStore,只在本机);做题计入学习时长(ReadClock,记在这一题所在的那一章)。

/// 打开自测:哪一本、读法包 quiz 的第几种。seed 给了就出固定的一轮(调试、截图)。
struct QuizTarget: Identifiable {
    let id = UUID()
    var book: BookInfo
    var pack: BookPack
    var quiz: Int
    var seed: UInt64? = nil
}

/// 内容不满一屏时垂直居中偏上(上下留白一比二,内容约在可用高度的三分之一处);长了照旧从顶上排、可滚。背诵与自测共用。
struct TopThirdScroll<Content: View>: View {
    @ViewBuilder var content: Content
    @State private var h: CGFloat = 0
    var body: some View {
        GeometryReader { geo in
            ScrollView {
                content
                    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { h = $0 }
                    .padding(.top, h > 0 ? max(0, (geo.size.height - h) / 3) : 0)
                    .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.hidden)
            .scrollBounceBehavior(.basedOnSize)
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

    private var book: BookInfo { target.book }
    private var theme: BookTheme { book.theme }
    private var study: StudyPack? { StudyStore.pack(book.id) }
    private var quiz: StudyPack.Quiz? { study?.quiz[safe: target.quiz] }
    private var item: QuizItem? { round[safe: index] }
    /// 顶栏题名:读法包的 title;列举接答的 title 举的是一例(「五事是哪五事」),一轮里各题问的是不同的列举,顶栏写题型名
    private var barTitle: String { quiz?.kind == QuizKind.listRecall.rawValue ? "列举接答" : (quiz?.title ?? "自测") }
    private var finished: Bool { !round.isEmpty && index >= round.count }

    var body: some View {
        ZStack {
            theme.paperColor.ignoresSafeArea()
            LinearGradient(colors: [theme.accentColor.opacity(0.12), .clear], startPoint: .top, endPoint: .center)
                .ignoresSafeArea().accessibilityHidden(true)
            VStack(spacing: 0) {
                topBar
                if let it = item { question(it).id(it.id + "#\(index)").transition(.opacity) }
                else if finished { summary }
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
    }

    // MARK: 顶栏

    private var topBar: some View {
        HStack(spacing: 10) {
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(.system(size: 15, weight: .semibold)).frame(width: 38, height: 38)
                    .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Circle())
            }
            .accessibilityLabel("关闭自测")
            Text(barTitle).font(.system(size: 14, weight: .semibold)).lineLimit(1)
                .padding(.horizontal, 12).frame(height: 38)
                .foregroundStyle(Ink.text).background(.ultraThinMaterial, in: Capsule())
                .accessibilityAddTraits(.isHeader)
            Spacer()
            if item != nil {
                Text("第 \(index + 1) / \(round.count) 题").font(Fonts.num(13.5, weight: .semibold)).foregroundStyle(Ink.soft)
                    .accessibilityLabel("第 \(index + 1) 题,这一轮共 \(round.count) 题")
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
                TopThirdScroll {
                    VStack(alignment: .leading, spacing: 18) {
                        promptBlock(it, font: font)
                        if it.isChoice { options(it) } else { listSlots(it) }
                        if picked != nil, it.isChoice { feedback(it) }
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
                let size = it.kind == .guaName ? font * 1.6 : it.kind == .whoSaid || it.prompt.count > 60 ? font * 0.82 : it.kind == .listRecall ? font * 0.9 : font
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

    private static let letters = ["A", "B", "C", "D"]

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
                    Image(systemName: right ? "checkmark" : "xmark").font(.system(size: 14, weight: .bold)).foregroundStyle(right ? accent : Ink.cinnabar)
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

    /// 读屏:「选项 A,乾」;卦画选项读阴阳;答后接「正确答案」或「你选的,答错了」。
    private func optionSpoken(_ it: QuizItem, _ i: Int, _ c: QuizChoice) -> String {
        var s = "选项 \(Self.letters[safe: i] ?? "")\u{FF0C}"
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
                Image(systemName: ok ? "checkmark.circle.fill" : "xmark.circle.fill").font(.system(size: 17)).foregroundStyle(ok ? theme.accentColor : Ink.cinnabar)
                Text(verdict(it)).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
            }
            HStack(alignment: .top, spacing: 10) {
                RoundedRectangle(cornerRadius: 1.5).fill(theme.accent2Color.opacity(0.7)).frame(width: 3)
                VStack(alignment: .leading, spacing: 6) {
                    Text(it.source).font(Fonts.song(17)).foregroundStyle(Ink.text).lineSpacing(6).fixedSize(horizontal: false, vertical: true)
                    if let e = it.extra { Text(e).font(.system(size: 13.5)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                    Text(it.head).font(.system(size: 12)).foregroundStyle(Ink.faint)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .accessibilityElement(children: .combine)
    }

    private func verdict(_ it: QuizItem) -> String {
        guard let p = picked else { return "" }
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
                    if let goTo { secondary("去原文", icon: "book") { clock.settle(); dismiss(); goTo(it.at) } }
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
                        Label("去原文", systemImage: "book").font(.system(size: 13.5, weight: .medium))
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
                Image(systemName: "checkmark.seal").font(.system(size: 36, weight: .light)).foregroundStyle(theme.accentColor).accessibilityHidden(true)
                Text("这一轮 \(round.count) 题").font(Fonts.song(26, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                Text(wrong.isEmpty ? "这一轮没有答错的。记录只存在这台设备上。" : "下面 \(wrong.count) 题还不会\u{FF0C}下一轮先出。记录只存在这台设备上。")
                    .font(.system(size: 14)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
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
                    Button("回书首页") { dismiss() }.font(.system(size: 15, weight: .medium)).foregroundStyle(Ink.soft).padding(.top, 4)
                        .frame(maxWidth: .infinity)
                }
                .padding(.top, 6)
            }
            .padding(.horizontal, 22)
            .frame(maxWidth: 640)
        }
    }

    private func wrongRow(_ it: QuizItem) -> some View {
        HStack(alignment: .top, spacing: 12) {
            if let b = it.promptBinary ?? (it.figureChoices ? it.correct?.binary : nil) {
                HexFigure(binary: b, width: 22, bar: 3, gap: 2.2) { _ in Ink.text.opacity(0.7) }.padding(.top, 3)
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(wrongTitle(it)).font(Fonts.song(16)).foregroundStyle(Ink.text).lineLimit(2)
                Text(wrongAnswer(it)).font(.system(size: 13)).foregroundStyle(theme.accentColor).lineLimit(2)
            }
            Spacer(minLength: 0)
            Text(it.head).font(.system(size: 11.5)).foregroundStyle(Ink.faint).lineLimit(1)
        }
        .padding(.vertical, 11)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(it.head)\u{FF0C}" + (it.kind == .whoSaid ? QuizMaker.spokenMasked(wrongTitle(it)) : wrongTitle(it)) + "\u{FF0C}" + wrongAnswer(it))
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

    private func newRound() {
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
        guard picked == nil, let it = item, let q = quiz else { return }
        clock.touch()
        let ok = i == it.answer
        UIImpactFeedbackGenerator(style: ok ? .soft : .rigid).impactOccurred()
        withAnimation(.easeOut(duration: 0.18)) { picked = i }
        results[it.id] = ok
        QuizStore.shared.mark(book.id, q, item: it.id, known: ok)
        let l = Self.letters[safe: it.answer] ?? ""
        UIAccessibility.post(notification: .announcement, argument: ok ? "答对了" : "答错了\u{FF0C}正确答案是 \(l)\u{FF0C}\(it.correct?.text ?? "")")
    }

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
        guard phase == .active, let it = item, let c = target.pack.chapter(it.at.ch) else { clock.settle(); return }
        clock.start(c.src)
    }

    #if DEBUG
    /// DESK_QUIZ_GUA=figure|name 认卦只出一种变体;DESK_QUIZ_PICK=right|wrong|0…3 第一题直接答;DESK_QUIZ_REVEAL=n 列举显出 n 项(-1 全显);
    /// DESK_QUIZ_SUMMARY=1 整轮自动答完(前三题答错)看小结。出样张用。
    private func debugSetup() {
        let env = ProcessInfo.processInfo.environment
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
        print("[quiz-self] 完 · 违规 \(bad)")
    }
}
#endif
