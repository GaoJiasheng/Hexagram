import SwiftUI

// 命例一步步拆(规格 docs/desk-reading-spec.md §6.15;数据 StudyPack.Guide,真源 scripts/authored/desk-guide)。
// 评语讲到哪一步,盘上对应的字就亮,旁边一句大白话;走到带问句的那一步之前先问一句,读者在盘上点一个字(或在两三个说法里选一个),
// 再揭开书里的原话。不计分、不记对错;「直接看」随时可用。我方的字不出断语。

/// 走到哪儿了(纯数据,DeskTests/GuideTests 核)。shown = 已经揭开几步;有问句挡在下一步前面、还没答,就停在问。
struct GuideState: Equatable {
    var shown = 0
    /// 当前看着哪一步(点前面的步可以回看)。
    var at = 0
    /// 答过的问(下标)与怎么答的。
    var answered: [Int: Bool] = [:]      // true = 答到了;false = 直接看的
    var missed: Set<String> = []         // 这一问点错的字 / 选错的项(下标的字串)

    /// 下一步前面挡着的那一问(没有是 nil)。
    func pending(_ g: StudyPack.Guide) -> (index: Int, ask: StudyPack.Guide.Ask)? {
        guard shown < g.steps.count else { return nil }
        guard let i = g.ask.firstIndex(where: { $0.at == shown }), answered[i] == nil else { return nil }
        return (i, g.ask[i])
    }
    func done(_ g: StudyPack.Guide) -> Bool { shown >= g.steps.count }

    static func start(_ g: StudyPack.Guide) -> GuideState {
        var s = GuideState()
        if s.pending(g) == nil { s.shown = 1 }
        return s
    }
    mutating func reveal(_ g: StudyPack.Guide) {
        guard shown < g.steps.count else { return }
        shown += 1; at = shown - 1; missed = []
    }
    /// 往下一步;前面挡着问句就不动。
    mutating func next(_ g: StudyPack.Guide) { if pending(g) == nil { reveal(g) } }
    /// 点了一个字 / 选了一项。返回答到没有;不在问的时候返回 nil。
    mutating func answer(_ v: String, _ g: StudyPack.Guide) -> Bool? {
        guard let p = pending(g) else { return nil }
        let ok = p.ask.pick.map { $0.contains(v) } ?? (p.ask.ans.map { String($0) == v } ?? false)
        if ok { answered[p.index] = true; reveal(g) } else { missed.insert(v) }
        return ok
    }
    /// 不想了,直接看。
    mutating func peek(_ g: StudyPack.Guide) {
        guard let p = pending(g) else { return }
        answered[p.index] = false; reveal(g)
    }
    /// 盘上亮的字:在问的时候只留着前一步亮过的不算,全盘都不淡,好让人找。
    func focus(_ g: StudyPack.Guide) -> Set<String> {
        guard pending(g) == nil, let s = g.steps[safe: at], s.record != true else { return [] }
        return Set(s.focus ?? [])
    }
}

/// 拆过哪几例(本机;键 desk.guide.done.<书>)。
enum GuideDone {
    static func key(_ book: String) -> String { "desk.guide.done.\(book)" }
    static func all(_ book: String) -> Set<String> { ConceptSeen.parse(UserDefaults.standard.string(forKey: key(book)) ?? "") }
    static func mark(_ book: String, _ id: String) {
        var s = all(book)
        guard s.insert(id).inserted else { return }
        UserDefaults.standard.set(s.sorted().joined(separator: ","), forKey: key(book))
    }
    /// 接着拆哪一例:从 id 往后第一例没拆过的;后面都拆过就从头找;全拆过是 nil。
    static func next(_ list: [StudyPack.Guide], after id: String?, done: Set<String>) -> StudyPack.Guide? {
        let i = id.flatMap { x in list.firstIndex { $0.id == x } }.map { $0 + 1 } ?? 0
        return (list[i...] + list[..<i]).first { !done.contains($0.id) && $0.id != id }
    }
}

struct GuideBlock: View {
    let g: StudyPack.Guide
    @Binding var state: GuideState
    let accent: Color
    /// 概念卡(有这张卡才给)。
    var concept: (() -> Void)?
    var original: (StudyPack.Walk.Step) -> Void
    /// 还有没拆过的下一例(没有是 nil)。
    var nextTitle: String?
    var next: () -> Void
    /// 走步的按钮钉在表单底栏里(手机),这里就不出。
    var pinned = false
    @Environment(\.accessibilityReduceMotion) private var reduce

    var body: some View {
        let pending = state.pending(g)
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(g.title).font(Fonts.song(21, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                        .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    if let c = g.concept {
                        Button { concept?() } label: {
                            Text(c).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                                .padding(.horizontal, 9).padding(.vertical, 4).background(accent.opacity(0.09), in: Capsule())
                        }
                        .buttonStyle(.plain).disabled(concept == nil)
                        .accessibilityLabel("概念" + FW.colon + c)
                    }
                }
                if let why = g.why, state.shown <= 1 || state.done(g) {      // 走起来以后收掉,把地方让给这一步
                    Text(why).font(Fonts.sys(14.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true) }
            }
            // 盘与正在讲的这一步要同时看得见(手机上):走着的时候只摆这一步,走完了才整列连起来看
            if state.done(g) {
                VStack(alignment: .leading, spacing: 6) { ForEach(0..<g.steps.count, id: \.self) { i in row(i, g.steps[i]) } }
            } else {
                dots(asking: pending != nil)
                if pending == nil, let s = g.steps[safe: state.at] { row(state.at, s) }
            }
            if let p = pending { question(p.ask) }
            if !pinned { GuideBar(g: g, state: $state, accent: accent, original: original, nextTitle: nextTitle, next: next) }
        }
        .padding(14)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(accent.opacity(0.22), lineWidth: 0.75))
    }

    // MARK: 一步

    /// 走到第几步:点亮的能点回去看。
    private func dots(asking: Bool) -> some View {
        HStack(spacing: 4) {
            ForEach(0..<g.steps.count, id: \.self) { i in
                let seen = i < state.shown, on = asking ? i == state.shown : i == state.at
                Button { withAnimation(KitMotion.fade(0.2)) { state.at = i } } label: {
                    Capsule().fill(on ? accent : accent.opacity(seen ? 0.4 : 0.14)).frame(width: on ? 26 : 16, height: 5).frame(minHeight: 30).contentShape(Rectangle())
                }
                .buttonStyle(.plain).disabled(!seen || asking)
                .accessibilityLabel("第 \(i + 1) 步" + (seen ? "" : "\u{FF0C}还没看"))
            }
        }
    }

    private func row(_ i: Int, _ s: StudyPack.Walk.Step) -> some View {
        let record = s.record == true
        let on = i == state.at
        return Button { withAnimation(KitMotion.fade(0.2)) { state.at = i } } label: {
            HStack(alignment: .top, spacing: 10) {
                Text(record ? "记" : "\(i + 1)").font(Fonts.num(13, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(on ? Ink.card : accent)
                    .frame(width: 24, height: 24).background(on ? accent : accent.opacity(0.1), in: Circle())
                VStack(alignment: .leading, spacing: 5) {
                    Text(record ? "原书所记其人生平\u{FF0C}照录。" : (s.say ?? "")).font(Fonts.sys(16, weight: on ? .medium : .regular, grow: Fonts.growGrid)).lineSpacing(4)
                        .foregroundStyle(record ? Ink.faint : Ink.text).fixedSize(horizontal: false, vertical: true)
                    Text("「" + s.quote + "」").font(Fonts.song(15, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(on ? Ink.soft : Ink.faint).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 8).padding(.vertical, 8)
            .background(on ? accent.opacity(0.07) : .clear, in: RoundedRectangle(cornerRadius: 10))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(on ? 1 : 0.7)
        .transition(reduce ? .opacity : .opacity.combined(with: .move(edge: .bottom)))
        .accessibilityLabel("第 \(i + 1) 步" + FW.comma + (s.say ?? "原书所记其人生平") + FW.comma + "原文" + FW.colon + s.quote)
        .accessibilityValue(on ? "当前" : "")
        .accessibilityHint("回看这一步")
    }

    // MARK: 先想一下

    private func question(_ a: StudyPack.Guide.Ask) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("先想一下").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent)
            Text(a.q).font(Fonts.song(18, bold: true, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            if let opts = a.opts {
                VStack(spacing: 8) {
                    ForEach(Array(opts.enumerated()), id: \.offset) { i, o in
                        let wrong = state.missed.contains(String(i))
                        Button { choose(String(i)) } label: {
                            Text(o).font(Fonts.sys(15.5, grow: Fonts.growGrid)).foregroundStyle(wrong ? Ink.faint : Ink.text).strikethrough(wrong, color: Ink.faint)
                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).padding(.horizontal, 14)
                                .background(Ink.paper, in: RoundedRectangle(cornerRadius: 10))
                                .overlay(RoundedRectangle(cornerRadius: 10).stroke(wrong ? Ink.line : accent.opacity(0.35), lineWidth: 0.8))
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain).disabled(wrong)
                        .accessibilityValue(wrong ? "不是这个" : "")
                    }
                }
            } else {
                Label("在上面的盘里点一个字", systemImage: "hand.tap").font(Fonts.sys(14, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            }
            if !state.missed.isEmpty {
                Text("书里看的不是这个\u{FF0C}再找找").font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(accent)
            }
        }
        .padding(12)
        .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
    }
    private func choose(_ v: String) { Self.answer(v, g, $state) }

    /// 作答(盘上点字与选项共用):答到了揭开,没答到留在问句上,读屏念一声。
    @MainActor static func answer(_ v: String, _ g: StudyPack.Guide, _ state: Binding<GuideState>) {
        var s = state.wrappedValue
        guard let ok = s.answer(v, g) else { return }
        if ok { UIImpactFeedbackGenerator(style: .medium).impactOccurred() } else { UIImpactFeedbackGenerator(style: .soft).impactOccurred() }
        withAnimation(KitMotion.fade(0.25)) { state.wrappedValue = s }
        UIAccessibility.post(notification: .announcement, argument: ok ? "找到了" + FW.comma + (g.steps[safe: s.at]?.say ?? "") : "书里看的不是这个\u{FF0C}再找找")
    }
}

// MARK: 往下走

/// 走步的一排按钮:回原文、走到第几步、下一步;问着的时候是「直接看」;走完了是「再走一遍」与下一例。
/// 手机上钉在表单底栏(盘、这一步、按钮三样同时看得见,不用每走一步滚一下);iPad 上跟在卡底。
struct GuideBar: View {
    let g: StudyPack.Guide
    @Binding var state: GuideState
    let accent: Color
    var original: (StudyPack.Walk.Step) -> Void
    var nextTitle: String?
    var next: () -> Void

    var body: some View {
        let done = state.done(g), asking = state.pending(g) != nil
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                if !asking, let s = g.steps[safe: state.at] {
                    kitButton("回原文", icon: "text.book.closed", disabled: false, accent: accent) { original(s) }
                }
                Spacer(minLength: 0)
                if done {
                    kitButton("再走一遍", icon: "arrow.counterclockwise", disabled: false, accent: accent) { withAnimation(KitMotion.fade(0.25)) { state = .start(g) } }
                } else {
                    Text("\(asking ? state.shown + 1 : state.shown) / \(g.steps.count)").font(Fonts.num(13, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                        .accessibilityLabel("第 \(asking ? state.shown + 1 : state.shown) 步，共 \(g.steps.count) 步")
                    if asking {
                        kitButton("直接看", icon: "eye", disabled: false, accent: accent) { withAnimation(KitMotion.fade(0.25)) { state.peek(g) } }
                    } else {
                        Button {
                            UIImpactFeedbackGenerator(style: .light).impactOccurred()
                            withAnimation(KitMotion.fade(0.25)) { state.next(g) }
                            if state.pending(g) == nil, let s = g.steps[safe: state.at] { UIAccessibility.post(notification: .announcement, argument: s.say ?? s.quote) }
                        } label: { solid("下一步", icon: "arrow.down").padding(.horizontal, 18) .frame(minHeight: 44).background(accent, in: Capsule()).contentShape(Capsule()) }
                        .buttonStyle(.plain)
                    }
                }
            }
            if done, let t = nextTitle {
                Button(action: next) {
                    solid("下一例" + FW.colon + t, icon: "arrow.right")
                        .frame(maxWidth: .infinity, minHeight: 46).padding(.horizontal, 14).background(accent, in: RoundedRectangle(cornerRadius: 12)).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func solid(_ t: String, icon: String) -> some View {
        HStack(spacing: 6) {
            Text(t).font(Fonts.sys(15, weight: .semibold, grow: Fonts.growGrid)).lineLimit(1).minimumScaleFactor(0.8)
            Image(systemName: icon).font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).accessibilityHidden(true)
        }
        .foregroundStyle(Color.white)
    }
}
