import SwiftUI

// 「温故 · 温习」二期(设计稿 §4.5、§七 二期 2–3):温习页下方两块——
// 「本周学过的章」(章级回顾:还记得讲了什么 → 翻开看论点与这一篇怎么走,不进间隔调度)
// 「别处还没会的」(背诵、自测 / 考一考、概念卡:点进去是它们自己的界面,数字现扫,不另存状态)。

/// 温习页下方的两块入口。
struct ElsewhereSection: View {
    @State private var recite: ReciteTarget?
    @State private var quiz: QuizTarget?
    @State private var study: ElsewhereStudy?
    @State private var reading: ChapterJump?
    private var lib: Library { .shared }

    struct ConceptRow: Identifiable { var group: String; var book: BookInfo; var seen: Int; var total: Int; var id: String { group } }

    var body: some View {
        let week = Stats.shared.learnedThisWeek()
        let items = Elsewhere.scanDefaults { kind, book in
            kind == .mingli ? mingliBook != nil : lib.book(book) != nil
        }
        let concepts = conceptRows
        VStack(alignment: .leading, spacing: 22) {
            if !week.isEmpty {
                block("本周学过的章", sub: "不进上面的间隔调度：想一想这一章讲了什么，再翻开对照论点") {
                    NavigationLink {
                        ChapterRecallList(chapters: week)
                    } label: {
                        row(icon: "book.closed", title: "章级回顾", detail: "本周学过 \(week.count) 章", count: week.count, unit: "章")
                    }
                    .buttonStyle(.plain)
                }
            }
            if !items.isEmpty || !concepts.isEmpty {
                block("别处还没会的", sub: "背诵、自测各有自己的「会了 / 再来」，点进去还是原来的样子，没会的先出") {
                    ForEach(items) { it in
                        Button { open(it) } label: {
                            row(icon: icon(it.kind), title: title(it), detail: detail(it), count: it.count, unit: it.kind == .recite ? "条" : "题")
                        }
                        .buttonStyle(.plain)
                    }
                    ForEach(concepts) { c in
                        Button { study = ElsewhereStudy(book: c.book.id) } label: {
                            row(icon: "square.stack.3d.down.right", title: "概念卡 · \(NotesMeta.group(c.book))",
                                detail: "《\(c.book.title)》一组 · 看过 \(c.seen) / \(c.total) 张", count: c.total - c.seen, unit: "张没翻过")
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .fullScreenCover(item: $recite) { t in ReciteScreen(target: t) }
        .fullScreenCover(item: $quiz) { t in
            QuizScreen(target: t) { loc in
                quiz = nil
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { reading = ChapterJump(book: t.book.id, no: loc.ch, seg: loc.seg ?? 0) }
            }
        }
        .sheet(item: $study) { s in
            if let b = lib.book(s.book) {
                StudyBrowser(book: b, pack: lib.pack(b), start: .concepts, accent: b.theme.accentColor) { loc, _ in
                    study = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { reading = ChapterJump(book: loc.book ?? b.id, no: loc.ch, seg: loc.seg ?? 0) }
                }
            }
        }
        .fullScreenCover(item: $reading) { j in ChapterJumpView(jump: j) }
    }

    // MARK: 数据

    /// 命理底座的考一考要借一本命理组的书开(题由引擎现出,哪本都一样):书桌上第一本有命理组包与内容包的。
    private var mingliBook: BookInfo? {
        lib.shelfBooks.first { BaseStore.shared.group(of: $0.id) == MingliQuiz.group && lib.isDownloaded($0) }
    }

    /// 书桌上的书所在的组(有概念卡、组包在本机、打开过至少一张的),一组一行。
    private var conceptRows: [ConceptRow] {
        var seenGroups: Set<String> = []
        var out: [ConceptRow] = []
        for b in lib.shelfBooks {
            guard let base = BaseStore.shared.pack(for: b.id), !base.concepts.isEmpty, seenGroups.insert(base.group).inserted else { continue }
            let seen = ConceptSeen.all(base.group).intersection(base.concepts.keys).count
            out.append(ConceptRow(group: base.group, book: b, seen: seen, total: base.concepts.count))
        }
        // 只列打开过卡的组(设计稿 §4.5:概念卡回看只限打开过的);一张没翻过的组不在这里催
        return out.filter { $0.seen > 0 && $0.seen < $0.total }
    }

    private func icon(_ k: Elsewhere.Kind) -> String {
        switch k { case .recite: "text.book.closed"; case .quiz: "checklist"; case .mingli: "checklist.checked" }
    }

    private func bookTitle(_ id: String) -> String { lib.book(id).map { "《\($0.title)》" } ?? id }

    private func title(_ it: Elsewhere.Item) -> String {
        switch it.kind {
        case .recite: return "背诵 · \(bookTitle(it.book))"
        case .quiz: return "自测 · \(bookTitle(it.book))"
        case .mingli: return "考一考 · 命理底座"
        }
    }

    private func detail(_ it: Elsewhere.Item) -> String {
        switch it.kind {
        case .recite: return it.part
        case .quiz:
            let kind = String(it.part.split(separator: "|").first ?? "")
            let q = StudyStore.pack(it.book)?.quiz.first { $0.kind == kind }
            return q?.title ?? (kind == QuizKind.listRecall.rawValue ? "列举接答" : "自测")
        case .mingli: return MingliQuiz.Kind(rawValue: it.part)?.title ?? it.part
        }
    }

    private func open(_ it: Elsewhere.Item) {
        switch it.kind {
        case .recite:
            guard let b = lib.book(it.book), let p = lib.pack(b) else { return }
            let g = StudyStore.pack(b.id)?.recite.firstIndex { $0.title == it.part }
            recite = ReciteTarget(book: b, pack: p, group: g)
        case .quiz:
            guard let b = lib.book(it.book), let p = lib.pack(b), let s = StudyStore.pack(b.id) else { return }
            let parts = it.part.split(separator: "|", maxSplits: 1).map(String.init)
            let i = s.quiz.firstIndex { $0.kind == parts.first && $0.recite == parts[safe: 1] } ?? 0
            quiz = QuizTarget(book: b, pack: p, quiz: i)
        case .mingli:
            guard let b = mingliBook, let p = lib.pack(b), let k = MingliQuiz.Kind(rawValue: it.part) else { return }
            quiz = QuizTarget(book: b, pack: p, quiz: 0, mingli: MingliQuiz.Kind.allCases, pick: [k])
        }
    }

    // MARK: 样子

    private func block<C: View>(_ t: String, sub: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text(t).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                Text(sub).font(Fonts.sys(12.5)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, 4)
            VStack(spacing: 0) { content() }
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
        }
    }

    private func row(icon: String, title: String, detail: String, count: Int, unit: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon).font(Fonts.sys(16, weight: .medium)).foregroundStyle(Ink.cinnabar).frame(width: 24)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Fonts.sys(15.5, weight: .semibold)).foregroundStyle(Ink.text)
                Text(detail).font(Fonts.sys(12.5)).foregroundStyle(Ink.soft).lineLimit(2)
            }
            Spacer(minLength: 8)
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                Text("\(count)").font(Fonts.num(19, weight: .bold)).foregroundStyle(Ink.cinnabar)
                Text(unit).font(Fonts.sys(12)).foregroundStyle(Ink.soft)
            }
            Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .semibold)).foregroundStyle(Ink.faint).accessibilityHidden(true)
        }
        .padding(.horizontal, 16).frame(minHeight: 60)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(title)，\(detail)，\(count) \(unit)")
    }
}

struct ElsewhereStudy: Identifiable { let id = UUID(); var book: String }

// MARK: 章级回顾

/// 本周学过的章:一章一张,先问「还记得讲了什么」,翻开看读法包里的论点与这一篇怎么走(没有读法的章只给回原文)。
/// 只看不评、不排日子——章级材料不进温习的间隔调度(设计稿 §4.5)。
struct ChapterRecallList: View {
    let chapters: [Elsewhere.Chapter]
    @State private var open: Set<String> = []
    @State private var reading: ChapterJump?
    private var lib: Library { .shared }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 14) {
                Text("本周学过 \(chapters.count) 章。先别翻，想一想这一章讲了什么、怎么一步步讲下来的，再翻开对照。")
                    .font(Fonts.sys(14)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 4)
                ForEach(chapters) { c in card(c) }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 22).padding(.vertical, 12)
            .frame(maxWidth: .infinity)
        }
        .background(Ink.paper.ignoresSafeArea())
        .navigationTitle("章级回顾").navigationBarTitleDisplayMode(.inline)
        .fullScreenCover(item: $reading) { j in ChapterJumpView(jump: j) }
    }

    private func chapterTitle(_ c: Elsewhere.Chapter) -> String {
        guard let b = lib.book(c.book) else { return "第 \(c.no) 章" }
        let h = PackSummaries.shared.titled(b)?.head(c.no)
        let head = "第\(Numerals.chinese(c.no))\(b.unit)"
        if b.isArticleBook || h?.text == true, let t = h?.title, !t.isEmpty { return t }
        if let t = h?.title, !t.isEmpty, t != head { return "\(head) · \(t)" }
        return head
    }

    private func card(_ c: Elsewhere.Chapter) -> some View {
        let b = lib.book(c.book)
        let sk = StudyStore.pack(c.book)?.skeleton(ch: c.no)
        let shown = open.contains(c.id)
        return VStack(alignment: .leading, spacing: 12) {
            Text("《\(b?.title ?? c.book)》· 本周读了 \(Fmt.dur(c.sec))").font(Fonts.sys(12.5)).foregroundStyle(Ink.soft)
            Text(chapterTitle(c)).font(Fonts.song(20, bold: true)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            if !shown {
                Text("还记得这一章讲了什么吗？").font(Fonts.sys(15)).foregroundStyle(Ink.text)
            } else if let sk {
                if !sk.thesis.isEmpty {
                    Text(sk.thesis).font(Fonts.sys(15.5, weight: .medium)).foregroundStyle(Ink.text).lineSpacing(4)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if !sk.steps.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(Array(sk.steps.enumerated()), id: \.offset) { i, s in
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text("\(i + 1)").font(Fonts.num(13, weight: .bold)).foregroundStyle(Ink.cinnabar).frame(minWidth: 16)
                                Text(s.title).font(Fonts.sys(14.5)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                }
            } else {
                Text("这一章还没有读法里的论点；回原文看一眼，对照自己想的。").font(Fonts.sys(14.5)).foregroundStyle(Ink.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            HStack(spacing: 12) {
                if !shown {
                    Button {
                        withAnimation(.easeOut(duration: 0.2)) { _ = open.insert(c.id) }
                    } label: {
                        Label("翻开对照", systemImage: "eye").font(Fonts.sys(15, weight: .semibold))
                            .padding(.horizontal, 16).frame(minHeight: 44)
                            .foregroundStyle(.white).background(Ink.cinnabar.gradient, in: Capsule())
                    }
                }
                Button { reading = ChapterJump(book: c.book, no: c.no, seg: 0) } label: {
                    Label("回原文", systemImage: "arrow.uturn.backward").font(Fonts.sys(15, weight: .medium))
                        .padding(.horizontal, 12).frame(minHeight: 44)
                }
                .foregroundStyle(Ink.cinnabar)
                Spacer(minLength: 0)
            }
            .buttonStyle(.plain)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 20))
    }
}

// MARK: 打开一章

struct ChapterJump: Identifiable { let id = UUID(); var book: String; var no: Int; var seg: Int }

/// 全屏打开一本书的某一章(从章级回顾、自测「去原文」、概念卡的落点过去)。
struct ChapterJumpView: View {
    let jump: ChapterJump
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let lib = Library.shared
        if let b = lib.book(jump.book), let pack = lib.pack(b), !pack.chapters.isEmpty {
            if b.isArticleBook {
                ArticleBookScreen(book: b, pack: pack, start: ReadPos(ch: jump.no, seg: jump.seg, at: Date()))
            } else {
                ChapterReader(book: b, pack: pack, start: ReadPos(ch: jump.no, seg: jump.seg, at: Date()))
            }
        } else if let b = lib.book(jump.book) {
            PackMissingView(book: b, library: lib) { dismiss() }
        } else {
            VStack(spacing: 16) {
                Text("这本书已不在书目里").font(Fonts.song(20, bold: true)).foregroundStyle(Ink.text)
                Button("回温故") { dismiss() }.font(Fonts.sys(16, weight: .semibold))
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity).background(Ink.paper.ignoresSafeArea())
        }
    }
}

private struct ChapterReader: View {
    @State private var model: ReaderModel
    init(book: BookInfo, pack: BookPack, start: ReadPos) { _model = State(initialValue: ReaderModel(book: book, pack: pack, start: start)) }
    var body: some View { ReaderScreen(model: model) }
}
