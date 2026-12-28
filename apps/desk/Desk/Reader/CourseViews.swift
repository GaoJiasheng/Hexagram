import SwiftUI

// 带读(规格 docs/desk-reading-spec.md §6.2 末尾「带读」、§6.4b `course`):入门十课。都是 StudyBrowser 表单栈里的一层——
// 书首页「底座」一块里「入门十课 ›」→ 课表 → 一课(卡与原文交替的一条竖路)→ 概念卡(现成那一层,「‹」退回还在这一课)。
// 课只排次序:这里不出任何讲义文字,讲的话都在卡里。卡底常驻那一行小字照组(BasePack.footnote)。

enum CourseText {
    static let kicker = "带读"
    /// 「入门十课」:课数按组包现数(十课就是「入门十课」)。
    static func title(_ n: Int) -> String { "入门\(Numerals.chinese(n))课" }
    /// 读屏念数:2 念「两」。
    static func spoken(_ n: Int) -> String { n == 2 ? "两" : Numerals.chinese(n) }
}

/// 落点指得到吗(带读用):那本书不在书目里的不出;那本书在本机的,章、段越界的不出;不在本机的认不了章段,照出(只写书名、给「添到书桌」)。
@MainActor
enum CourseResolve {
    static func ok(_ l: StudyPack.Loc) -> Bool {
        guard let id = l.book, CrossBook.info(id) != nil else { return false }
        guard let p = CrossBook.pack(id) else { return true }
        guard let c = p.chapter(l.ch) else { return false }
        if let s = l.seg { return c.segs.indices.contains(s) }
        return true
    }
}

/// 卡底常驻的一行(照组;没有就不出)。
private struct CourseFoot: ViewModifier {
    let text: String?
    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) {
            if let text {
                Text(text).font(Fonts.sys(13, weight: .medium)).foregroundStyle(Ink.soft)
                    .frame(maxWidth: .infinity).padding(.vertical, 12)
                    .background(alignment: .top) {
                        Ink.paper.overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }.ignoresSafeArea(edges: .bottom)
                    }
            }
        }
    }
}

// MARK: 课表

/// 课表:各课一行——课名、一句交代(有才出)、这一课几步、看过几步(全看过打勾)。点一课进这一课。
struct CourseListPage: View {
    let base: BasePack
    let accent: Color
    var open: (Int) -> Void
    /// 十四本先后(组包 road;观数):正开着的书与「去那本书」。
    var here = ""
    var jump: (StudyPack.Loc) -> Void = { _ in }
    @AppStorage private var marksRaw: String
    @AppStorage private var seenRaw: String
    private var library: Library { .shared }

    init(base: BasePack, accent: Color, here: String = "", jump: @escaping (StudyPack.Loc) -> Void = { _ in }, open: @escaping (Int) -> Void) {
        self.base = base; self.accent = accent; self.open = open; self.here = here; self.jump = jump
        _marksRaw = AppStorage(wrappedValue: "", CourseProgress.key(base.group))
        _seenRaw = AppStorage(wrappedValue: "", ConceptSeen.key(base.group))
    }

    var body: some View {
        // 读 library.downloading:那本书添到书桌后,章段越界的步才判得出来
        let _ = library.downloading.count
        let status = base.courseStatus(marks: CourseProgress.parse(marksRaw), concepts: ConceptSeen.parse(seenRaw), at: CourseResolve.ok)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(CourseText.kicker + " · " + BasePack.courseLine(status)).font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                    Text(CourseText.title(status.count)).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                }
                .padding(.bottom, 14)
                ForEach(status, id: \.lesson) { s in
                    Rectangle().fill(Ink.line).frame(height: 0.5).accessibilityHidden(true)
                    row(s)
                }
                Rectangle().fill(Ink.line).frame(height: 0.5).accessibilityHidden(true)
                if !base.road.isEmpty {
                    BookRoad(road: base.road, lessons: status.prefix { $0.seen == $0.total }.count, here: here, accent: accent, jump: jump).padding(.top, 34)
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 32)
            .frame(maxWidth: .infinity)
        }
        .modifier(CourseFoot(text: base.footnote))
    }

    private func row(_ s: (lesson: Int, seen: Int, total: Int)) -> some View {
        let l = base.course[s.lesson]
        let done = s.seen == s.total
        let spoken = "\(l.title)，\(CourseText.spoken(s.total))步，" + (done ? "都看过" : s.seen == 0 ? "还没看" : "看过\(CourseText.spoken(s.seen))步")
        return Button { open(s.lesson) } label: {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 5) {
                    Text(l.title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                    if let n = l.note {
                        Text(n).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft).lineSpacing(2).lineLimit(2).multilineTextAlignment(.leading)
                    }
                    Text("\(s.total) 步").font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                }
                Spacer(minLength: 6)
                if done {
                    Image(systemName: "checkmark.circle.fill").font(Fonts.sys(18)).foregroundStyle(accent)
                } else {
                    Text("\(s.seen) / \(s.total)").font(Fonts.num(13, weight: .medium)).foregroundStyle(s.seen > 0 ? accent : Ink.faint)
                }
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.vertical, 13)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken + (l.note.map { "。" + $0 } ?? ""))
        .accessibilityHint("进这一课")
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 一课

/// 一课:顶上课名与一句交代;下面按步的次序排成一条竖路——概念步一张小卡(名字 + 一句,点了进概念卡),
/// 原文步两三行原文(《书名》· 章题,可「去那里」;那本书不在本机只写书名、给「添到书桌」)。步与步之间一条细线连着,
/// 看过的步左侧的圆点是实心的。底下「下一课 ›」。
struct CourseLessonPage: View {
    let book: BookInfo
    let pack: BookPack?
    let base: BasePack
    let lesson: Int
    let accent: Color
    var openConcept: (String) -> Void
    var jump: (StudyPack.Loc) -> Void
    /// 下一课(下标);最后一课 nil。
    var next: ((Int) -> Void)?
    @AppStorage private var marksRaw: String
    @AppStorage private var seenRaw: String
    private var library: Library { .shared }

    init(book: BookInfo, pack: BookPack?, base: BasePack, lesson: Int, accent: Color,
         openConcept: @escaping (String) -> Void, jump: @escaping (StudyPack.Loc) -> Void, next: ((Int) -> Void)?) {
        self.book = book; self.pack = pack; self.base = base; self.lesson = lesson; self.accent = accent
        self.openConcept = openConcept; self.jump = jump; self.next = next
        _marksRaw = AppStorage(wrappedValue: "", CourseProgress.key(base.group))
        _seenRaw = AppStorage(wrappedValue: "", ConceptSeen.key(base.group))
    }

    /// 圆点那一栏的宽。
    private static let rail: CGFloat = 22

    var body: some View {
        if base.course.indices.contains(lesson) {
            // 读 library.downloading:「添到书桌」下完时原文步换成有原文的样子
            let _ = library.downloading.count
            let l = base.course[lesson]
            let steps = base.courseSteps(lesson, at: CourseResolve.ok)
            let marks = CourseProgress.parse(marksRaw), seen = ConceptSeen.parse(seenRaw)
            let status = base.courseStatus(marks: marks, concepts: seen, at: CourseResolve.ok)
            let nextIndex = status.map(\.lesson).first { $0 > lesson }
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(CourseText.kicker + " · " + CourseText.title(status.count)).font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                        Text(l.title).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                        if let n = l.note {
                            Text(n).font(Fonts.sys(15)).lineSpacing(5).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(Array(steps.enumerated()), id: \.element.index) { n, s in
                            stepRow(n: n, last: n == steps.count - 1, index: s.index, step: s.step,
                                    seen: base.isStepSeen(lesson, s.index, s.step, marks: marks, concepts: seen))
                        }
                    }
                    if case let rs = base.reads(after: lesson), !rs.isEmpty {
                        ReadsNow(reads: rs, book: book, pack: pack, done: status.first { $0.lesson == lesson }.map { $0.seen == $0.total } ?? false, accent: accent, jump: jump)
                    }
                    if let nextIndex, let next {
                        Button { next(nextIndex) } label: {
                            HStack(spacing: 6) {
                                Text("下一课").font(Fonts.sys(15, weight: .semibold))
                                Text(base.course[nextIndex].title).font(Fonts.song(15)).lineLimit(1)
                                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold))
                            }
                            .foregroundStyle(accent)
                            .padding(.horizontal, 16).frame(minHeight: 44)
                            .background(accent.opacity(0.1), in: Capsule())
                            .contentShape(Capsule())
                        }
                        .buttonStyle(.plain)
                        .frame(maxWidth: .infinity, alignment: .trailing)
                        .accessibilityLabel("下一课\u{FF0C}" + base.course[nextIndex].title)
                    }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 28)
                .frame(maxWidth: .infinity)
            }
            .modifier(CourseFoot(text: base.footnote))
            #if DEBUG
            .task { await debugOpenStep(steps) }
            #endif
        }
    }

    #if DEBUG
    @MainActor private static var debugStepDone = false
    /// 调试:DESK_COURSE_STEP=<第几步,0 起> 打开这一课时自动点那一步(概念步进卡;只一次,退回来不再点)。
    private func debugOpenStep(_ steps: [(index: Int, step: BasePack.CourseStep)]) async {
        guard !Self.debugStepDone, let n = Int(ProcessInfo.processInfo.environment["DESK_COURSE_STEP"] ?? ""), steps.indices.contains(n) else { return }
        Self.debugStepDone = true
        try? await Task.sleep(nanoseconds: 700_000_000)
        if case .concept(let id) = steps[n].step { CourseProgress.mark(base.group, lesson, steps[n].index); openConcept(id) }
    }
    #endif

    /// 一步:左栏圆点(看过实心)与连线,右栏卡或原文。
    private func stepRow(n: Int, last: Bool, index: Int, step: BasePack.CourseStep, seen: Bool) -> some View {
        HStack(alignment: .top, spacing: 12) {
            ZStack(alignment: .top) {
                if !last {
                    Rectangle().fill(accent.opacity(0.3)).frame(width: 1.2).padding(.top, 22).frame(maxHeight: .infinity)
                }
                if n > 0 {
                    Rectangle().fill(accent.opacity(0.3)).frame(width: 1.2, height: 14)
                }
                Circle()
                    .fill(seen ? accent : Ink.paper)
                    .overlay(Circle().stroke(accent.opacity(seen ? 1 : 0.6), lineWidth: 1.4))
                    .frame(width: 11, height: 11)
                    .padding(.top, 14)
            }
            .frame(width: Self.rail)
            .frame(maxHeight: .infinity, alignment: .top)
            .accessibilityHidden(true)
            Group {
                switch step {
                case .concept(let id):
                    VStack(alignment: .leading, spacing: 10) {
                        conceptStep(n: n, index: index, id: id, seen: seen)
                        // 卡挂了件的(十神盘、支环、长生轮……):件直接嵌在这一步里,不用再点进卡(观数第 3 批 §4 第 5 条);
                        // 同一课里同一件只嵌第一次
                        if let f = embedded[index] { stepKit(f) }
                    }
                case .at(let at): atStep(n: n, index: index, at: at, seen: seen)
                }
            }
            .padding(.bottom, last ? 0 : 14)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private func stepName(_ n: Int) -> String { "第\(Numerals.chinese(n + 1))步" }

    /// 这一课里各概念步嵌的件(步下标 → 图);同一件只嵌第一次出现的那一步。
    private var embedded: [Int: StudyPack.Fig] {
        var out: [Int: StudyPack.Fig] = [:], used: Set<String> = []
        for s in base.courseSteps(lesson, at: CourseResolve.ok) {
            guard case .concept(let id) = s.step, let f = base.conceptFig(id) else { continue }
            let key = f.kit + (f.s.show?.joined() ?? "")
            if used.insert(key).inserted { out[s.index] = f }
        }
        return out
    }

    private func stepKit(_ f: StudyPack.Fig) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Image(systemName: FigKit(rawValue: f.kit)?.symbol ?? "circle").font(Fonts.sys(12, weight: .semibold))
                Text("拨一拨 · " + (FigKit(rawValue: f.kit)?.title ?? "")).font(Fonts.sys(12, weight: .semibold)).kerning(1.2)
            }
            .foregroundStyle(accent)
            .accessibilityHidden(true)
            FigKitView(fig: f, accent: accent, accent2: book.theme.accent2Color)
            KitFoot()
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
        .environment(\.kitOpenConcept, KitConceptLinker(can: { base.concept(named: $0) != nil }, open: { n in if let id = base.concept(named: n) { openConcept(id) } }))
    }

    // MARK: 概念步

    private func conceptStep(n: Int, index: Int, id: String, seen: Bool) -> some View {
        let c = base.concepts[id]
        let tier: String = c?.tierName ?? "概念"
        let name: String = c?.name ?? id
        let brief: String = c?.brief ?? ""
        var spoken: String = stepName(n) + "," + tier + "," + name
        if seen { spoken += ",看过" }
        if !brief.isEmpty { spoken += "。" + brief }
        return Button {
            CourseProgress.mark(base.group, lesson, index)
            openConcept(id)
        } label: {
            HStack(alignment: .top, spacing: 10) {
                VStack(alignment: .leading, spacing: 5) {
                    Text(c?.tierName ?? "概念").font(Fonts.sys(11.5, weight: .semibold)).kerning(1.2).foregroundStyle(accent)
                    Text(c?.name ?? id).font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text)
                    if let b = c?.brief, !b.isEmpty {
                        Text(b).font(Fonts.sys(14)).lineSpacing(3).foregroundStyle(Ink.soft).multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(accent).padding(.top, 22)
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .background(accent.opacity(seen ? 0.05 : 0.09), in: RoundedRectangle(cornerRadius: 12))
            .contentShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken)
        .accessibilityHint("看这张卡")
        .accessibilityAddTraits(.isButton)
    }

    // MARK: 原文步

    @ViewBuilder private func atStep(n: Int, index: Int, at raw: StudyPack.Loc, seen: Bool) -> some View {
        let at = raw.normalized(book.id)
        let foreign = at.isForeign(to: book.id)
        let local = !foreign || CrossBook.isLocal(at.book ?? "")
        let place = foreign ? CrossBook.line(at) : (pack.map { "《\(book.title)》· " + StudyPlace.name(book, $0, ch: at.ch) } ?? "《\(book.title)》")
        let go = { CourseProgress.mark(base.group, lesson, index); jump(at) }
        if local {
            let text = StudyPlace.text(pack, at)
            VStack(alignment: .leading, spacing: 6) {
                Text("原文").font(Fonts.sys(11.5, weight: .semibold)).kerning(1.2).foregroundStyle(accent)
                Text(place).font(Fonts.sys(12, weight: .medium)).foregroundStyle(Ink.soft).lineLimit(1)
                Text(StudyPlace.excerpt(text, k: at.k, accent: accent, size: 17))
                    .font(Fonts.song(17)).lineSpacing(5).foregroundStyle(Ink.text).lineLimit(3)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button(action: go) {
                    HStack(spacing: 4) {
                        Text("去那里").font(Fonts.sys(13.5, weight: .semibold))
                        Image(systemName: "arrow.right").font(Fonts.sys(11, weight: .bold))
                    }
                    .foregroundStyle(accent)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(accent.opacity(0.1), in: Capsule())
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
            .opacity(seen ? 0.85 : 1)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(stepName(n))，原文，\(place)" + (seen ? ",看过" : "") + "。" + String(text.prefix(48)))
            .accessibilityHint("去那里")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction(.default, go)
        } else if let id = at.book, let b = CrossBook.info(id) {
            VStack(alignment: .leading, spacing: 8) {
                Text("原文").font(Fonts.sys(11.5, weight: .semibold)).kerning(1.2).foregroundStyle(accent)
                Text(CrossBook.bookTitle(id)).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                AddBookButton(book: b, accent: accent)
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(stepName(n))，原文，\(CrossBook.bookTitle(id))，这本书还不在书桌上")
            .accessibilityHint("添到书桌")
            .accessibilityAddTraits(.isButton)
            .accessibilityAction(.default) { Task { await Library.shared.add(b) } }
        }
    }
}
