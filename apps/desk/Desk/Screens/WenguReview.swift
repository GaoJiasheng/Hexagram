import SwiftUI

// 「温故 · 温习」:今日队列 → 一张一张温 → 温完。规则见 Model/Review.swift 与设计稿 §四。

/// 一轮温习:这一轮的卡、走到第几张、忘了的回炉(本轮末尾再看一眼,只看不评)。
private struct ReviewRun: Equatable {
    var ids: [String]
    var index = 0
    var revealed = false
    /// 第二遍看的(忘了的回炉),与它在 ids 里的位置无关:按「这一张是不是回炉」记。
    var again: Set<Int> = []
    var ahead = false
    var tally: [ReviewGrade: Int] = [:]
    var done: Bool { index >= ids.count }
}

struct ReviewFace: View {
    let open: (Highlight) -> Void
    @State private var run: ReviewRun?
    /// 第一次翻开卡时的一行轻提示
    @State private var swipeTip: String?
    #if DEBUG
    @State private var debugStarted = false
    #endif
    private var store: HighlightStore { .shared }
    private var review: ReviewStore { .shared }

    var body: some View {
        Group {
            if let r = run {
                if r.done { doneView(r) } else { session }
            } else {
                overview
            }
        }
        .animation(.easeInOut(duration: 0.2), value: run)
        #if DEBUG
        .onAppear {
            // DESK_OPEN=review DESK_REVIEW_REVEAL=1:直接开始一轮并翻开第一张(出样张用)
            let env = ProcessInfo.processInfo.environment
            if env["DESK_REVIEW_GO"] == "1", !debugStarted {
                debugStarted = true
                start(ahead: false)
                if env["DESK_REVIEW_REVEAL"] == "1" { run?.revealed = true }
            }
        }
        #endif
    }

    private var alive: [Highlight] { store.items.filter { !$0.deleted } }

    private func start(ahead: Bool) {
        let ids = ahead ? ReviewRule.ahead(alive, cards: review.cards, today: ReviewDay.today) : review.queue(alive)
        guard !ids.isEmpty else { return }
        run = ReviewRun(ids: ids, ahead: ahead)
    }

    // MARK: 总览

    private var overview: some View {
        let hs = alive
        let eligible = hs.filter(ReviewRule.eligible)
        let queue = review.queue(hs)
        let today = ReviewDay.today
        let tomorrow = ReviewDay.add(1, to: today)
        let tomorrowN = ReviewRule.queue(hs, cards: review.cards, today: tomorrow, remaining: review.daily, newLeft: ReviewRule.newCap(daily: review.daily)).count
        let aheadN = ReviewRule.ahead(hs, cards: review.cards, today: today).count
        let sp = review.spread(hs)
        return ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if eligible.isEmpty {
                    VStack(spacing: 14) {
                        Image(systemName: "leaf").font(Fonts.sys(34, weight: .light)).foregroundStyle(Ink.faint).accessibilityHidden(true)
                        Text("还没有可温的句子").font(Fonts.song(21, bold: true)).foregroundStyle(Ink.text)
                        Text("读的时候长按正文划线；划下的句子从第二天起会回到这里，\n按 1、3、7、14、30 天的间隔一次次再见。")
                            .font(Fonts.sys(15)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).lineSpacing(4)
                    }
                    .frame(maxWidth: .infinity).padding(.top, 60).padding(.bottom, 20)
                } else {
                    numbers(sp)
                    todayCard(queue.count, tomorrow: tomorrowN, ahead: aheadN)
                    spreadBar(sp)
                    rules
                }
                // 二期(设计稿 §4.5、§七 二期 2–3):本周学过的章、别处还没会的——只读来源,点进去是各自的界面
                ElsewhereSection()
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 22).padding(.vertical, 12)
            .frame(maxWidth: .infinity)
        }
    }

    private func numbers(_ sp: (new: Int, learning: Int, mastered: Int)) -> some View {
        HStack(spacing: 12) {
            fact("\(review.doneToday())", "今日已温")
            fact("\(review.streak())", "连续温习（天）")
            fact("\(sp.mastered)", "已熟")
        }
    }

    private func fact(_ v: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(v).font(Fonts.num(24)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.7)
            Text(label).font(Fonts.sys(12)).foregroundStyle(Ink.soft).lineLimit(2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14).background(Ink.card, in: RoundedRectangle(cornerRadius: 16))
        .accessibilityElement(children: .combine)
    }

    private func todayCard(_ n: Int, tomorrow: Int, ahead: Int) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                if n > 0 {
                    Text("今日待温").font(Fonts.song(22, bold: true)).foregroundStyle(Ink.text)
                    Text("\(n)").font(Fonts.num(30, weight: .bold)).foregroundStyle(Ink.cinnabar)
                    Text("条").font(Fonts.sys(15)).foregroundStyle(Ink.soft)
                } else {
                    Text("今天的温完了").font(Fonts.song(22, bold: true)).foregroundStyle(Ink.text)
                }
                Spacer()
                dailyMenu
            }
            Text(n > 0 ? "一条一条过：想一想，再翻开对照，按记得的程度点一下，下次见面的日子就排好了。"
                       : (tomorrow > 0 ? "明天待温 \(tomorrow) 条。" : "明天没有到期的。") + (ahead > 0 ? "想多温，可以提前温一周内到期的几条。" : ""))
                .font(Fonts.sys(14)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            if n > 0 {
                primary("开始温习", icon: "play.fill") { start(ahead: false) }
            } else if ahead > 0 {
                primary("再温几条", icon: "forward.fill", filled: false) { start(ahead: true) }
            }
        }
        .padding(20)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 22))
    }

    private var dailyMenu: some View {
        Menu {
            Picker("每天温几条", selection: Binding(get: { review.daily }, set: { review.setDaily($0) })) {
                ForEach(ReviewRule.dailyChoices, id: \.self) { Text("每天 \($0) 条").tag($0) }
            }
        } label: {
            Label("每天 \(review.daily) 条", systemImage: "slider.horizontal.3")
                .font(Fonts.sys(13, weight: .medium)).foregroundStyle(Ink.soft)
                .padding(.horizontal, 10).frame(minHeight: 32)
                .background(Ink.paper, in: Capsule())
        }
        .accessibilityLabel("每天温 \(review.daily) 条，点按更改")
    }

    private func primary(_ t: String, icon: String, filled: Bool = true, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(t, systemImage: icon).font(Fonts.sys(17, weight: .semibold))
                .frame(maxWidth: .infinity).frame(minHeight: 50)
                .foregroundStyle(filled ? .white : Ink.cinnabar)
                .background(filled ? AnyShapeStyle(Ink.cinnabar.gradient) : AnyShapeStyle(Ink.cinnabar.opacity(0.1)), in: RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
    }

    private func spreadBar(_ sp: (new: Int, learning: Int, mastered: Int)) -> some View {
        let total = max(sp.new + sp.learning + sp.mastered, 1)
        let parts: [(String, Int, Color)] = [("新", sp.new, Ink.faint.opacity(0.5)), ("学习中", sp.learning, Color(UIColor.pair("#B7791F", "#E0A84E"))), ("已熟", sp.mastered, Color(UIColor.pair("#3F7A4E", "#78B487")))]
        return VStack(alignment: .leading, spacing: 10) {
            Text("全部可温的 \(sp.new + sp.learning + sp.mastered) 条").font(Fonts.sys(13, weight: .semibold)).foregroundStyle(Ink.soft)
            GeometryReader { g in
                HStack(spacing: 2) {
                    ForEach(parts, id: \.0) { p in
                        if p.1 > 0 { RoundedRectangle(cornerRadius: 3).fill(p.2).frame(width: max(4, (g.size.width - 4) * CGFloat(p.1) / CGFloat(total))) }
                    }
                }
            }
            .frame(height: 10)
            .accessibilityHidden(true)
            HStack(spacing: 16) {
                ForEach(parts, id: \.0) { p in
                    HStack(spacing: 5) {
                        Circle().fill(p.2).frame(width: 8, height: 8)
                        Text("\(p.0) \(p.1)").font(Fonts.sys(12)).foregroundStyle(Ink.soft)
                    }
                }
            }
        }
        .padding(18).background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
    }

    /// 规则说在明处:用户看得懂下次为什么是那天。
    private var rules: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("怎么排的").font(Fonts.sys(13, weight: .semibold)).foregroundStyle(Ink.soft)
            Text("每条划线按 1 → 3 → 7 → 14 → 30 → 60 → 120 天的间隔回来。点「记得」往后挪一级，「模糊」退一级，「忘了」明天再见。间隔到 60 天的算「已熟」。每天新进来的不超过 \(ReviewRule.newCap(daily: review.daily)) 条，免得一下子太多。")
                .font(Fonts.sys(13)).foregroundStyle(Ink.faint).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 4)
    }

    // MARK: 一轮

    @ViewBuilder private var session: some View {
        if let r = run, let h = store.get(r.ids[r.index]) {
            let isAgain = r.again.contains(r.index)
            let card = review.card(h.id)
            let mode = isAgain ? .reread : ReviewRule.mode(h, reps: card?.reps ?? 0)
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    progress(r)
                    let shown = r.revealed || mode == .reread
                    ReviewCardView(h: h, mode: mode, revealed: shown, again: isAgain)
                        // 没翻开时点卡就翻开;翻开后右滑记得、左滑忘了(回炉的那张两边都是「看过了」),模糊仍点钮
                        .contentShape(Rectangle())
                        .onTapGesture { if !shown { withAnimation(.easeOut(duration: 0.2)) { run?.revealed = true } } }
                        .modifier(SwipeJudge(enabled: shown,
                                             left: (isAgain ? "看过了" : ReviewGrade.forgot.label, isAgain ? Ink.soft : Self.tint(.forgot)),
                                             right: (isAgain ? "看过了" : ReviewGrade.remembered.label, isAgain ? Ink.soft : Self.tint(.remembered))) { side in
                            if isAgain { advance(nil) } else { advance(side == .right ? .remembered : .forgot) }
                        })
                        .accessibilityAction(named: isAgain ? "看过了" : shown ? "记得" : "翻开对照") {
                            if !shown { run?.revealed = true } else if isAgain { advance(nil) } else { advance(.remembered) }
                        }
                        .accessibilityAction(named: "忘了") { if shown && !isAgain { advance(.forgot) } }
                        .onChange(of: shown) { _, on in if on && !isAgain { showSwipeTip() } }
                    if let t = swipeTip {
                        GestureTip(text: t, icon: "hand.draw") { withAnimation(.easeOut(duration: 0.2)) { swipeTip = nil } }
                            .frame(maxWidth: .infinity)
                    }
                    if r.revealed || mode == .reread {
                        if isAgain {
                            primary("看过了", icon: "checkmark") { advance(nil) }
                        } else {
                            gradeButtons(card)
                        }
                    } else {
                        primary(mode == .cloze ? "看挖去的字" : "翻开对照", icon: "eye") {
                            withAnimation(.easeOut(duration: 0.2)) { run?.revealed = true }
                        }
                    }
                    HStack(spacing: 18) {
                        Button { open(h) } label: { Label("回原文", systemImage: "arrow.uturn.backward").font(Fonts.sys(14, weight: .medium)) }
                        Spacer()
                        if !isAgain {
                            Button {
                                review.setOff(h.id, true)
                                advance(nil, skip: true)
                            } label: { Label("不温习这条", systemImage: "moon.zzz").font(Fonts.sys(14)) }
                            .foregroundStyle(Ink.soft)
                        }
                    }
                    .buttonStyle(.plain).foregroundStyle(Ink.cinnabar)
                    .frame(minHeight: 44)
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 22).padding(.vertical, 12)
                .frame(maxWidth: .infinity)
            }
            .id(r.index)
            .transition(.asymmetric(insertion: .move(edge: .trailing).combined(with: .opacity), removal: .opacity))
        } else {
            // 这一张的划线刚被删了:跳过
            Color.clear.onAppear { advance(nil, skip: true) }
        }
    }

    private func progress(_ r: ReviewRun) -> some View {
        HStack(spacing: 12) {
            Text("\(min(r.index + 1, r.ids.count)) / \(r.ids.count)").font(Fonts.num(14, weight: .semibold)).foregroundStyle(Ink.soft)
            ProgressView(value: Double(r.index), total: Double(max(r.ids.count, 1))).tint(Ink.cinnabar)
            Button("结束") { withAnimation { run?.index = run?.ids.count ?? 0 } }
                .font(Fonts.sys(14, weight: .semibold)).foregroundStyle(Ink.cinnabar).frame(minHeight: 44)
        }
    }

    private func gradeButtons(_ card: ReviewCard?) -> some View {
        let grades: [ReviewGrade] = [.forgot, .fuzzy, .remembered]
        let row = HStack(spacing: 10) { ForEach(grades) { g in gradeButton(g, card) } }
        let col = VStack(spacing: 10) { ForEach(grades.reversed()) { g in gradeButton(g, card) } }
        return ViewThatFits(in: .horizontal) { row; col }
    }

    static func tint(_ g: ReviewGrade) -> Color {
        switch g {
        case .forgot: Ink.cinnabar
        case .fuzzy: Color(UIColor.pair("#B7791F", "#E0A84E"))
        case .remembered: Color(UIColor.pair("#3F7A4E", "#78B487"))
        }
    }

    /// 第一次翻开一张卡:卡下一行「右滑记得 · 左滑忘了」(只出这一次;开关关了不出)。
    private func showSwipeTip() {
        guard DeskGesture.cardSwipe.isOn, !GestureTips.seen(GestureTips.review) else { return }
        GestureTips.markSeen(GestureTips.review)
        withAnimation(.spring(duration: 0.35)) { swipeTip = "翻开后：右滑记得 · 左滑忘了" }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { withAnimation(.easeOut(duration: 0.25)) { swipeTip = nil } }
    }

    private func gradeButton(_ g: ReviewGrade, _ card: ReviewCard?) -> some View {
        let tint = Self.tint(g)
        let next = ReviewRule.nextLabel(card, g)
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            advance(g)
        } label: {
            VStack(spacing: 3) {
                Text(g.label).font(Fonts.sys(17, weight: .semibold))
                Text(next).font(Fonts.sys(12)).opacity(0.85)
            }
            .foregroundStyle(tint)
            .frame(maxWidth: .infinity).frame(minHeight: 58)
            .padding(.horizontal, 8)
            .background(tint.opacity(0.1), in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(tint.opacity(0.35), lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(g.label)，下次\(next)")
    }

    /// 评分(或回炉看过、跳过)后往下走。忘了的:本轮末尾再看一眼(只看不评)。
    private func advance(_ g: ReviewGrade?, skip: Bool = false) {
        guard var r = run else { return }
        if let g, !r.done {
            let id = r.ids[r.index]
            review.answer(id, g, ahead: r.ahead)
            r.tally[g, default: 0] += 1
            if g == .forgot { r.ids.append(id); r.again.insert(r.ids.count - 1) }
        }
        r.index += 1
        r.revealed = false
        withAnimation(.easeInOut(duration: 0.25)) { run = r }
    }

    // MARK: 温完

    private func doneView(_ r: ReviewRun) -> some View {
        let hs = alive
        let today = ReviewDay.today
        let left = review.queue(hs).count
        let tomorrow = ReviewRule.queue(hs, cards: review.cards, today: ReviewDay.add(1, to: today), remaining: review.daily, newLeft: ReviewRule.newCap(daily: review.daily)).count
        let total = r.tally.values.reduce(0, +)
        return ScrollView {
            VStack(spacing: 18) {
                Seal(text: "温").frame(width: 64, height: 64).rotationEffect(.degrees(-8)).padding(.top, 30).accessibilityHidden(true)
                Text(total > 0 ? "这一轮温了 \(total) 条" : "这一轮结束了").font(Fonts.song(24, bold: true)).foregroundStyle(Ink.text)
                if total > 0 {
                    Text(ReviewGrade.allCases.reversed().compactMap { g in r.tally[g].map { "\(g.label) \($0)" } }.joined(separator: " · "))
                        .font(Fonts.sys(15)).foregroundStyle(Ink.soft)
                }
                let streak = review.streak()
                if streak > 0 {
                    Label("连续温习 \(streak) 天", systemImage: "flame.fill").font(Fonts.sys(14, weight: .semibold))
                        .foregroundStyle(Color(UIColor.pair("#B7791F", "#E0A84E")))
                }
                Text(left > 0 ? "今天还有 \(left) 条待温。" : (tomorrow > 0 ? "明天待温 \(tomorrow) 条。" : "明天没有到期的。"))
                    .font(Fonts.sys(15)).foregroundStyle(Ink.soft)
                if left > 0 {
                    primary("接着温", icon: "play.fill") { start(ahead: false) }
                }
                primary("回温习", icon: "chevron.backward", filled: false) { run = nil }
            }
            .frame(maxWidth: 520)
            .padding(.horizontal, 22)
            .frame(maxWidth: .infinity)
        }
    }
}

/// 一张温习卡:出处一行 + 按样式出的正面;revealed 后对照原句。
struct ReviewCardView: View {
    let h: Highlight
    let mode: ReviewMode
    let revealed: Bool
    var again = false

    var body: some View {
        let meta = NotesMeta.meta(h.book)
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 8) {
                Circle().fill(HLColor.markColor(h.color)).frame(width: 8, height: 8).accessibilityHidden(true)
                Text("《\(meta?.title ?? h.book)》· \(NotesMeta.chapter(h)) · \(NotesMeta.spot(h))")
                    .font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(2)
            }
            Text(again ? "再看一眼" : prompt).font(Fonts.sys(13, weight: .semibold)).kerning(1).foregroundStyle(Ink.faint)
            front
            if revealed, mode != .reread, mode != .cloze {
                Divider().overlay(Ink.line)
                quote
            }
            if revealed, h.hasNote, mode != .note, mode != .reread, let n = h.note { noteView(n) }
        }
        .padding(22)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(Ink.line, lineWidth: 1))
        .accessibilityElement(children: .combine)
    }

    private var prompt: String {
        switch mode {
        case .cloze: return "补出挖去的字"
        case .cue: return "接下来划过的是哪句？"
        case .note: return "这条批注写给哪句？"
        case .reread: return "再读一遍，想想当时为什么划它"
        }
    }

    private var font: Font { h.layer == "o" ? Fonts.song(24) : Fonts.sys(19) }

    @ViewBuilder private var front: some View {
        switch mode {
        case .cloze:
            let pieces = ReviewRule.cloze(h.text, turn: (ReviewStore.shared.card(h.id)?.reps ?? 0) / max(ReviewRule.modes(h).count, 1))
            pieces.reduce(Text("")) { t, p in
                if !p.hidden { return t + Text(p.text).foregroundStyle(Ink.text) }
                return t + (revealed ? Text(p.text).foregroundStyle(Ink.cinnabar).underline()
                                     : Text(String(repeating: "□", count: p.text.count)).foregroundStyle(Ink.faint))
            }
            .font(font).lineSpacing(8).fixedSize(horizontal: false, vertical: true)
            .accessibilityLabel(revealed ? h.text : pieces.map { $0.hidden ? "空\($0.text.count)字" : $0.text }.joined())
        case .cue:
            let ctx = cueContext
            VStack(alignment: .leading, spacing: 10) {
                if !ctx.isEmpty {
                    Text(ctx).font(font).foregroundStyle(Ink.soft).lineSpacing(8).fixedSize(horizontal: false, vertical: true)
                } else {
                    Text("这句在这一段的开头。").font(Fonts.sys(15)).foregroundStyle(Ink.faint)
                }
                if !revealed {
                    Text(String(repeating: "□", count: min(h.text.count, 16))).font(font).foregroundStyle(Ink.faint.opacity(0.6)).accessibilityHidden(true)
                }
            }
        case .note:
            if let n = h.note { noteView(n) }
        case .reread:
            quote
            if h.hasNote, let n = h.note { noteView(n) }
        }
    }

    private var quote: some View {
        Text(h.text).font(font).foregroundStyle(Ink.text).lineSpacing(8)
            .padding(.horizontal, 8).padding(.vertical, 4)
            .background(HLColor.fillColor(h.color), in: RoundedRectangle(cornerRadius: 6))
            .fixedSize(horizontal: false, vertical: true)
    }

    private func noteView(_ n: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            RoundedRectangle(cornerRadius: 2).fill(HLColor.markColor(h.color)).frame(width: 3)
            Text(n).font(Fonts.sys(16)).lineSpacing(5).foregroundStyle(Ink.soft)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    /// 由出处想原文的上文:同段里句前的字,句子在段首时取上一段末尾。内容包不在本机就空着。
    private var cueContext: String {
        guard let b = Library.shared.book(h.book), Library.shared.isDownloaded(b), let p = Library.shared.pack(b), let c = p.chapter(h.no),
              let seg = c.text(seg: h.seg, layer: "o") else { return "" }
        let start = c.locate(h)?.start ?? h.start
        let prev = h.seg > 0 ? c.text(seg: h.seg - 1, layer: "o") : nil
        return ReviewRule.cueContext(seg: seg, start: start, previous: prev)
    }
}
