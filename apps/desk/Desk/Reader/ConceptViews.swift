import SwiftUI

// 概念层(规格 docs/desk-reading-spec.md §6.3 第 1、3、4 条):详注表单顶上的概念入口、概念卡、全部概念、这门学问的来路、
// 书首页的「底座」。数据是组包(BasePack);表单都是 StudyBrowser 里的一层,卡与卡之间一路点下去、左上「‹」退回来。
// 我方写的固定文字只说「书里怎么说」:不出现吉凶、断语、教人套用的话。

/// 一节的小标题(概念卡各节、典故卡各节、书首页)。
struct ConceptHead: View {
    let text: String
    let accent: Color
    var body: some View {
        Text(text).font(Fonts.sys(12.5, weight: .semibold)).kerning(2).foregroundStyle(accent)
            .accessibilityAddTraits(.isHeader)
    }
}

/// 一个概念的小签:名字,打开过的带一个小勾(书首页)。
struct ConceptChip: View {
    let name: String
    var seen = false
    var showSeen = false
    let accent: Color
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                if showSeen && seen { Image(systemName: "checkmark").font(Fonts.sys(9.5, weight: .heavy)).foregroundStyle(accent) }
                Text(name).font(Fonts.song(15))
                if !showSeen { Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold)).foregroundStyle(Ink.faint) }
            }
            .foregroundStyle(showSeen && seen ? Ink.soft : Ink.text)
            .padding(.horizontal, 11).padding(.vertical, 7)
            .background(accent.opacity(showSeen && seen ? 0.05 : 0.09), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(name + (showSeen && seen ? ",看过" : ""))
        .accessibilityHint("看这张卡")
    }
}

// MARK: 详注表单顶上的入口

/// 注的词是一个概念、或这一处是某条典故的用处时的详注:顶上一条「概念 · 伤官 ›」/「典故 · 尾生抱柱 ›」(点了进卡),
/// 下面照旧是这条注。两样都是的两条都出,概念在上;一处是几条典故的用处(「苹、蘩」)各出一条。
struct NoteConceptPage: View {
    let note: Note
    /// (概念 id, 名字);组包不在本机时 nil,只剩注。
    let concept: (String, String)?
    let accent: Color
    @Binding var measured: CGFloat
    var open: (String) -> Void
    /// (典故 id, 名字):这一处用到的典故(出典层,规格 §6.7)。
    var allusions: [(String, String)] = []
    var openAllusion: (String) -> Void = { _ in }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if concept != nil || !allusions.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        if let (id, name) = concept {
                            entry("概念", name, hint: "看这个词本身：前置、书里怎么判、书证") { open(id) }
                        }
                        ForEach(allusions, id: \.0) { a in
                            entry("典故", a.1, hint: "看这个典故：出处、原话或故事、还有哪里用到它") { openAllusion(a.0) }
                        }
                    }
                }
                NoteContent(note: note, accent: accent)
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(24)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    /// 顶上的一条入口:「概念 · 伤官 ›」「典故 · 尾生抱柱 ›」(读屏念「概念:伤官」「典故,尾生抱柱」)。
    private func entry(_ kind: String, _ name: String, hint: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 8) {
                Text(kind).font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                Text("·").foregroundStyle(Ink.faint)
                Text(name).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(accent)
            }
            .padding(.horizontal, 14).padding(.vertical, 11)
            .frame(minHeight: 44)
            .background(accent.opacity(0.09), in: RoundedRectangle(cornerRadius: 12))
            .contentShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(kind == "概念" ? "概念：" + name : kind + "\u{FF0C}" + name)
        .accessibilityHint(hint)
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 概念卡

/// 一张概念卡:层级、名字、别称、一句、展开;先看(前置)与用到它的;算一算;书里怎么判;一个例;书证;各家;来历。
/// 没有数据的节整节不出。卡底常驻一行(只在命理、中医两组)。
struct ConceptCardPage: View {
    let book: BookInfo
    let pack: BookPack?
    let base: BasePack
    let id: String
    let accent: Color
    @Binding var measured: CGFloat
    var open: (String) -> Void
    var jump: (StudyPack.Loc) -> Void
    /// 「一个例」落在一处命例上时的「排成盘 ›」:(那本书读法包 pillars 的下标, 书 id)。
    var openPillar: ((Int, String) -> Void)? = nil
    /// 小表的初值(从命例盘「在十神表里看」过来时带上日主与那一格);有它就一打开滚到小表。
    var seed: WidgetSeed? = nil
    /// 组包的机算小表(规格 §6.7):卡带 widget 指着一张表、或这张卡是某张表的一行时,「在表里」一节给入口(表键、块下标、筛选字)。
    var openTable: ((String, Int, String?) -> Void)? = nil
    /// 「考一考这张 ›」打开的自测(只出与这张小表对应的题型)。
    @State private var quiz: QuizTarget?
    /// 用到它的:至多列这么多个。
    static let usersCap = 8

    var body: some View {
        if let c = base.concepts[id] {
            let foot = base.footnote
            let kind = c.widget.flatMap(MingliTables.Kind.init(rawValue:))
            ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(c.tierName).font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                        Text(c.name).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                        if !c.aliases.isEmpty {
                            Text("又称\u{FF1A}" + c.aliases.joined(separator: "、")).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft)
                        }
                    }
                    if !c.brief.isEmpty { para(c.brief, size: 17, weight: .medium, color: Ink.text) }
                    ForEach(c.body, id: \.self) { para($0, size: 16, color: Ink.soft) }
                    graph(c)
                    let lines = c.calc.compactMap(ConceptCalc.line)
                    if let kind {
                        // 带小表的底座卡:「拨一拨」取代「算一算」,卡上的算例收在表下一行
                        VStack(alignment: .leading, spacing: 8) {
                            ConceptHead(text: "拨一拨", accent: accent)
                            MingliWidget(kind: kind, concept: c, book: book, accent: accent, seed: widgetSeed(kind, c), jump: jump)
                            if !lines.isEmpty { CalcFold(lines: lines, accent: accent) }
                            quizLink(kind)
                        }
                        // 「一打开滚到小表」的落点不挂在这一节本身:scrollTo(.top) 会把「拨一拨」贴死在滚动区上沿,
                        // 表单的圆角又不裁滚动内容,标题就顶出弹层外。落点放在节顶往上一个卡顶留白(cardTop)处,
                        // 滚到后「拨一拨」离上沿的距离与卡顶「底座」那一行相同。零高的背景,不占版面。
                        .background(alignment: .top) {
                            Color.clear.frame(height: Self.cardTop).id(Self.widgetAnchor).padding(.top, -Self.cardTop)
                        }
                    } else if base.group == MingliQuiz.group, let extra = KitExtra.forConcept(c.name) {
                        // 没有 widget 键的底座卡(六十甲子、四柱、人元、三刑):按卡名挂底座件库的件
                        VStack(alignment: .leading, spacing: 8) {
                            ConceptHead(text: "拨一拨", accent: accent)
                            MingliWidget(extra: extra, concept: c, book: book, accent: accent, seed: seed ?? WidgetSeed(), jump: jump)
                            if !lines.isEmpty { CalcFold(lines: lines, accent: accent) }
                        }
                    } else if !lines.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            ConceptHead(text: "算一算", accent: accent)
                            ConceptCalcView(lines: lines, accent: accent)
                        }
                    }
                    tableLinks(c)
                    if !c.rules.isEmpty { section("书里怎么判") { ForEach(Array(c.rules.enumerated()), id: \.offset) { _, p in point(p.note, p.at) } } }
                    if let eg = c.eg {
                        section("一个例") {
                            point(eg.note, eg.at)
                            if let openPillar, let hit = Self.egCase(eg.at, book: book, pack: pack) { pillarLink { openPillar(hit.1, hit.0) } }
                        }
                    }
                    if !c.cites.isEmpty { section("书证") { ForEach(Array(c.cites.enumerated()), id: \.offset) { _, p in point(p.note, p.at) } } }
                    if !c.schools.isEmpty {
                        section("各家") {
                            ForEach(Array(c.schools.enumerated()), id: \.offset) { _, s in
                                VStack(alignment: .leading, spacing: 6) {
                                    Text(s.name).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                                    if !s.note.isEmpty { para(s.note, size: 15, color: Ink.soft) }
                                    if let at = s.at { excerpt(at) }
                                }
                            }
                        }
                    }
                    if let o = c.origin {
                        section("来历") {
                            if !o.text.isEmpty { para(o.text, size: 15.5, color: Ink.text) }
                            ForEach(o.quotes, id: \.self) { DaoduQuote(quote: $0, tint: accent) }
                            if let at = o.at { excerpt(at) }
                        }
                    }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, Self.cardTop).padding(.bottom, 20)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 + (foot == nil ? 0 : 44) }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .onAppear {
                guard kind != nil, focusWidget else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo(Self.widgetAnchor, anchor: .top) } }
            }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if let foot {
                    Text(foot).font(Fonts.sys(13, weight: .medium)).foregroundStyle(Ink.soft)
                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                        .background(alignment: .top) {
                            Ink.paper.overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }.ignoresSafeArea(edges: .bottom)
                        }
                }
            }
            .onAppear { ConceptSeen.mark(base.group, id) }
            // 底座件详情小卡里的「看概念卡 ›」:按卡名换到那张卡(就是这张的不出)
            .environment(\.kitOpenConcept, KitConceptLinker(
                can: { name in base.concept(named: name).map { $0 != id } ?? false },
                open: { name in if let to = base.concept(named: name) { open(to) } }))
        }
    }

    @Environment(\.deskInQuiz) private var inQuiz
    static let widgetAnchor = "concept-widget"
    /// 卡顶留白(层级名「底座」离表单上沿);滚到小表时「拨一拨」也停在这么远处。
    static let cardTop: CGFloat = 22

    static func groupRows(_ xs: [(table: BaseTable, part: Int, row: BaseTable.Row)]) -> [(offset: Int, element: (table: BaseTable, part: Int, rows: [BaseTable.Row]))] {
        var out: [(table: BaseTable, part: Int, rows: [BaseTable.Row])] = []
        for x in xs {
            if let i = out.firstIndex(where: { $0.table.key == x.table.key && $0.part == x.part }) { out[i].rows.append(x.row) } else { out.append((x.table, x.part, [x.row])) }
        }
        return Array(out.enumerated()).map { ($0.offset, $0.element) }
    }

    /// 「在表里」:卡的 widget 是一张机算小表(六经与藏象……)给整张表;卡是某张表的一行(隐语表、占辞、药方)给那一行——
    /// 小字是各列的处数(「参同契 6 · 悟真篇 23」),点了打开那张表并筛到这一行。
    @ViewBuilder private func tableLinks(_ c: BasePack.Concept) -> some View {
        let whole = c.widget.flatMap { w in MingliTables.Kind(rawValue: w) == nil ? base.table(w) : nil }
        let rows = base.tableRows(concept: id).filter { $0.table.key != whole?.key }
        if let openTable, whole != nil || !rows.isEmpty {
            section("在表里") {
                if let t = whole { BaseTableLink(title: t.title, sub: t.summary, accent: accent) { openTable(t.key, 0, nil) } }
                // 同一张表同一块里占几行的(占辞「吉凶悔吝」一卡管吉、凶、悔亡……)并成一条,小字列这几行的名字
                ForEach(Self.groupRows(rows), id: \.offset) { _, g in
                    let p = g.table.parts[g.part]
                    let title = g.table.title + (g.table.parts.count > 1 ? " · " + p.title : "")
                    if g.rows.count == 1, let r = g.rows.first {
                        let counts = p.cols.compactMap { col in p.cell(r.key, col.key).map { "\(col.title) \($0.t ?? String($0.n))" } }
                        BaseTableLink(title: title, sub: counts.joined(separator: " · "), accent: accent) { openTable(g.table.key, g.part, r.title) }
                    } else {
                        BaseTableLink(title: title, sub: g.rows.map(\.title).joined(separator: "、"), accent: accent) { openTable(g.table.key, g.part, nil) }
                    }
                }
            }
        }
    }

    /// 「考一考这张 ›」:命理组的卡、这张表有对应的题型、这本书的内容包在手边才出。
    @ViewBuilder private func quizLink(_ kind: MingliTables.Kind) -> some View {
        let ks = MingliQuiz.kinds(for: kind)
        if !inQuiz, base.group == MingliQuiz.group, !ks.isEmpty, let pack {
            Button { quiz = QuizTarget(book: book, pack: pack, quiz: 0, mingli: ks) } label: {
                HStack(spacing: 6) {
                    Image(systemName: "checklist").font(Fonts.sys(13, weight: .medium)).accessibilityHidden(true)
                    Text("考一考这张").font(Fonts.sys(14.5, weight: .semibold))
                    Text(ks.map(\.title).joined(separator: "、")).font(Fonts.sys(12)).foregroundStyle(Ink.faint).lineLimit(1)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right").font(Fonts.sys(10.5, weight: .bold)).accessibilityHidden(true)
                }
                .foregroundStyle(accent)
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("考一考这张\u{FF0C}" + ks.map(\.title).joined(separator: "、"))
            .accessibilityAddTraits(.isButton)
            .fullScreenCover(item: $quiz) { t in
                QuizScreen(target: t) { loc in
                    quiz = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { jump(loc) }
                }
            }
        }
    }

    /// 一打开就滚到小表:从命例盘带着初值过来,或调试开关 DESK_WIDGET 点名了这张卡的表。
    private var focusWidget: Bool {
        if seed != nil { return true }
        #if DEBUG
        if let w = ProcessInfo.processInfo.environment["DESK_WIDGET"], base.concepts[id]?.widget == w { return true }
        #endif
        return false
    }

    /// 小表初值:带进来的 → 调试开关 → 卡上的算例。
    private func widgetSeed(_ kind: MingliTables.Kind, _ c: BasePack.Concept) -> WidgetSeed {
        var s = seed ?? WidgetSeed()
        #if DEBUG
        s = s.or(WidgetSeed.debug(kind))
        #endif
        return s.or(WidgetSeed.from(calc: c.calc, kind: kind))
    }

    /// 先看(前置)一行、用到它的一行。
    @ViewBuilder private func graph(_ c: BasePack.Concept) -> some View {
        let needs = base.needs(of: id)
        let users = base.users(of: id)
        if !needs.isEmpty || !users.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
                if !needs.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        ConceptHead(text: "先看", accent: accent)
                        ChipFlow(spacing: 8) { ForEach(needs, id: \.self) { chip($0) } }
                    }
                }
                if !users.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        ConceptHead(text: "用到它的", accent: accent)
                        ChipFlow(spacing: 8) {
                            ForEach(users.prefix(Self.usersCap), id: \.self) { chip($0) }
                            if users.count > Self.usersCap {
                                Text("…等 \(users.count) 个").font(Fonts.sys(13)).foregroundStyle(Ink.faint).padding(.vertical, 7)
                            }
                        }
                    }
                }
            }
        }
    }

    private func chip(_ k: String) -> some View {
        ConceptChip(name: base.concepts[k]?.name ?? k, accent: accent) { open(k) }
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            ConceptHead(text: title, accent: accent)
            c()
        }
    }

    private func para(_ t: String, size: CGFloat, weight: Font.Weight = .regular, color: Color) -> some View {
        Text(t).font(Fonts.sys(size, weight: weight)).lineSpacing(6).foregroundStyle(color).fixedSize(horizontal: false, vertical: true)
    }

    /// 一处落点:一句说明 + 原文两三行(k 加重)+ 去那里。
    private func point(_ note: String, _ at: StudyPack.Loc) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if !note.isEmpty { para(note, size: 15, weight: .medium, color: Ink.text) }
            excerpt(at)
        }
    }

    /// 「一个例」的落点正好是一处命例(同一段有命例,或是只有四柱的命例段后面那一两段评语):(书 id, 那本书 pillars 的下标)。
    @MainActor static func egCase(_ at: StudyPack.Loc, book: BookInfo, pack: BookPack?) -> (String, Int)? {
        let owner = at.book ?? book.id
        guard let study = StudyStore.pack(owner), !study.pillars.isEmpty else { return nil }
        let p = owner == book.id ? pack : CrossBook.pack(owner)
        guard let c = p?.chapter(at.ch) else { return nil }
        return study.pillarCase(at: at.local, text: { c.segs[safe: $0]?.o }).flatMap { i in study.pillarCase(i) == nil ? nil : (owner, i) }
    }

    private func pillarLink(_ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Text("盘").font(Fonts.sys(10.5, weight: .medium)).foregroundStyle(accent)
                    .frame(width: 16, height: 16)
                    .overlay(RoundedRectangle(cornerRadius: 3.5).stroke(accent.opacity(0.75), lineWidth: 0.9))
                Text("排成盘").font(Fonts.sys(14, weight: .semibold)).foregroundStyle(accent)
                Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold)).foregroundStyle(accent)
            }
            .padding(.horizontal, 12).padding(.vertical, 7)
            .background(accent.opacity(0.1), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("排成盘")
        .accessibilityHint("把这个例的四柱排成命例盘")
        .accessibilityAddTraits(.isButton)
    }

    private func excerpt(_ at: StudyPack.Loc) -> some View {
        LocExcerpt(book: book, pack: pack, loc: at.normalized(book.id), accent: accent, go: jump)
    }
}

// MARK: 算一算

/// 卡上可算的断言,现算对得上的排成一行行小签(「甲 见 庚 · 七杀」)。独立成一个小视图:以后由小表取代(卡上的 widget 键)。
struct ConceptCalcView: View {
    let lines: [ConceptCalc.Line]
    let accent: Color
    var body: some View {
        ChipFlow(spacing: 8) {
            ForEach(lines, id: \.self) { l in
                VStack(alignment: .leading, spacing: 2) {
                    Text(l.text).font(Fonts.song(15.5)).foregroundStyle(Ink.text)
                    if let n = l.note { Text(n).font(Fonts.sys(10.5)).foregroundStyle(Ink.faint) }
                }
                .padding(.horizontal, 11).padding(.vertical, 7)
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 9))
                .overlay(RoundedRectangle(cornerRadius: 9).stroke(accent.opacity(0.22), lineWidth: 0.75))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(l.spoken + (l.note.map { "。" + $0 } ?? ""))
            }
        }
    }
}

// MARK: 全部概念

/// 全部概念:顶上筛选框(按名字与别称筛),底座在前、概念在后,各按名字的拼音;点了出卡。
struct ConceptListPage: View {
    let base: BasePack
    let accent: Color
    var open: (String) -> Void
    #if DEBUG
    @State private var query = ProcessInfo.processInfo.environment["DESK_CONCEPT_Q"] ?? ""     // 调试:DESK_CONCEPT_Q=字 打开就筛好
    #else
    @State private var query = ""
    #endif
    @AppStorage private var seenRaw: String

    init(base: BasePack, accent: Color, open: @escaping (String) -> Void) {
        self.base = base; self.accent = accent; self.open = open
        _seenRaw = AppStorage(wrappedValue: "", ConceptSeen.key(base.group))
    }

    var body: some View {
        let q = query.trimmingCharacters(in: .whitespaces)
        let shown = base.allIDs.filter { id in
            guard !q.isEmpty, let c = base.concepts[id] else { return true }
            return c.name.contains(q) || c.aliases.contains { $0.contains(q) }
        }
        let seen = ConceptSeen.parse(seenRaw)
        // 按前置层分组(观数第 3 批 §4 第 6 条;原先底座 / 概念两组各按拼音):第一层不靠别的卡,往下每层的前置都在上面几层。
        // 筛的时候也照层排(层号按全部卡算,不因筛掉的卡变)
        let layerOf: [String: Int] = Dictionary(uniqueKeysWithValues: base.layers(base.allIDs).enumerated().flatMap { i, ids in ids.map { ($0, i) } })
        let byLayer = Dictionary(grouping: shown) { layerOf[$0] ?? 0 }
        let groups: [(String, [String])] = byLayer.keys.sorted().map { lv in
            (lv == 0 ? "第一层 · 不靠别的卡" : "第\(Numerals.chinese(lv + 1))层", (byLayer[lv] ?? []).sorted(by: base.order))
        }
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: [.sectionHeaders]) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("概念 · \(base.concepts.count) 张").font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                    Text("全部概念").font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    searchField
                }
                .padding(.bottom, 8)
                ForEach(groups, id: \.0) { g in
                    Section {
                        ForEach(g.1, id: \.self) { id in
                            row(id, seen: seen.contains(id))
                            Rectangle().fill(Ink.line).frame(height: 0.5)
                        }
                    } header: {
                        HStack(alignment: .firstTextBaseline) {
                            Text(g.0).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                            Spacer()
                            Text("\(g.1.count)").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint)
                        }
                        .padding(.top, 16).padding(.bottom, 6)
                        .background(Ink.paper)
                        .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("\(g.0)，\(g.1.count) 张")
                        .accessibilityAddTraits(.isHeader)
                    }
                }
                if shown.isEmpty {
                    Text("没有找到「\(q)」").font(Fonts.sys(15)).foregroundStyle(Ink.soft).frame(maxWidth: .infinity).padding(.vertical, 40)
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 32)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.immediately)
    }

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").font(Fonts.sys(14, weight: .medium)).foregroundStyle(Ink.faint)
            TextField("按名字或别称筛", text: $query).font(Fonts.sys(16)).submitLabel(.search).autocorrectionDisabled()
            if !query.isEmpty {
                Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.faint).frame(width: 30, height: 30) }
                    .accessibilityLabel("清除")
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 7)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 1))
    }

    private func row(_ id: String, seen: Bool) -> some View {
        let c = base.concepts[id]
        return Button { open(id) } label: {
            HStack(alignment: .top, spacing: 10) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(c?.name ?? id).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                        if let a = c?.aliases, !a.isEmpty { Text(a.joined(separator: "、")).font(Fonts.sys(12.5)).foregroundStyle(Ink.faint).lineLimit(1) }
                    }
                    if let b = c?.brief, !b.isEmpty {
                        Text(b).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft).lineSpacing(2).lineLimit(2).multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 4)
                if seen { Image(systemName: "checkmark").font(Fonts.sys(11, weight: .heavy)).foregroundStyle(accent).padding(.top, 6) }
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint).padding(.top, 6)
            }
            .padding(.vertical, 11)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel((c?.name ?? id) + (seen ? ",看过" : "") + ((c?.brief).map { "。" + $0 } ?? ""))
        .accessibilityHint("看这张卡")
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 这门学问的来路

/// 组包的 history:页顶一张题图(组包带图、且已下到本机才有;没有不占位)、各节题、几段、站内导读的引文。
/// 题图宽度撑满表单、高约为宽的 5/12,底部向纸色淡出,标题压在图下方;深色外观下图调淡(同白话题头),不刺眼。
struct BaseHistoryPage: View {
    let base: BasePack
    let accent: Color
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let art = BaseStore.shared.art(base.group)
        ScrollView {
            VStack(spacing: 0) {
                if let art { header(art) }
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("来路").font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                        Text("这门学问的来路").font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    }
                    ForEach(Array(base.history.enumerated()), id: \.offset) { _, h in
                        VStack(alignment: .leading, spacing: 10) {
                            if !h.title.isEmpty { Text(h.title).font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader) }
                            ForEach(h.body, id: \.self) { p in
                                Text(p).font(Fonts.sys(16, for: p)).lineSpacing(7).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                            }
                            ForEach(h.quotes, id: \.self) { DaoduQuote(quote: $0, tint: accent) }
                        }
                    }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, art == nil ? 20 : 4).padding(.bottom, 32)
                .frame(maxWidth: .infinity)
            }
        }
    }

    /// 题图:12 : 5,居中裁;下半段渐进纸色。纯装饰,读屏略过。
    private func header(_ img: UIImage) -> some View {
        Color.clear
            .aspectRatio(12.0 / 5.0, contentMode: .fit)
            .frame(maxWidth: .infinity)
            .overlay {
                Image(uiImage: img).resizable().scaledToFill()
                    .opacity(scheme == .dark ? 0.62 : 1)
            }
            .overlay(alignment: .bottom) {
                LinearGradient(stops: [.init(color: Ink.paper.opacity(0), location: 0), .init(color: Ink.paper.opacity(0.4), location: 0.5), .init(color: Ink.paper, location: 1)],
                               startPoint: .top, endPoint: .bottom)
                    .frame(maxHeight: .infinity).padding(.top, 40)
            }
            .clipped()
            .background(Ink.paper)
            .accessibilityHidden(true)
    }
}

// MARK: 书首页「底座」

/// 有组包的书的首页一块:底座卡按前置深度分层(一层一行小签,层间一个向下的小箭头),打开过的打勾;
/// 下面「全部概念 · N 张」与(组包有 history 才有的)「这门学问的来路」。点了在表单里打开。
struct BaseShelfSection: View {
    let base: BasePack
    let accent: Color
    var open: (StudyRoute) -> Void
    /// 「考一考 ›」(命理组,规格 §6.3 第 6 条):进引擎出题的自测。nil 不出这一行。
    var quiz: (() -> Void)? = nil
    /// 这本书用到的典故条数(出典层,规格 §6.7);0 不出「典故 ›」那一行。
    var allusionCount = 0
    @AppStorage private var seenRaw: String
    /// 带读看过的步(「入门十课 ›」那一行的进度)
    @AppStorage private var courseRaw: String

    /// 正看的书(底座按书过滤的组用它,见 BasePack.basicByBook);nil 出全组底座。
    var book: String? = nil

    init(base: BasePack, book: String? = nil, accent: Color, open: @escaping (StudyRoute) -> Void, quiz: (() -> Void)? = nil, allusionCount: Int = 0) {
        self.base = base; self.book = book; self.accent = accent; self.open = open; self.quiz = quiz; self.allusionCount = allusionCount
        _seenRaw = AppStorage(wrappedValue: "", ConceptSeen.key(base.group))
        _courseRaw = AppStorage(wrappedValue: "", CourseProgress.key(base.group))
    }

    var body: some View {
        let layers = book.map { base.basicLayers(for: $0) } ?? base.basicLayers
        let shown = layers.flatMap { $0 }
        let seen = ConceptSeen.parse(seenRaw)
        VStack(alignment: .leading, spacing: 14) {
            // 这本书没有适用的底座卡(按书过滤的组):不出「底座」题头与分层,只留下面几行入口
            if !shown.isEmpty {
            HStack(spacing: 12) {
                Image(systemName: "square.stack.3d.down.right").font(Fonts.sys(16, weight: .medium)).foregroundStyle(accent).frame(width: 22)
                VStack(alignment: .leading, spacing: 3) {
                    Text("底座").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                    Text("读这几本书先要懂的基础\u{FF0C}箭头从前置指向后学").font(Fonts.sys(12.5)).foregroundStyle(Ink.soft)
                }
                Spacer(minLength: 0)
                Text("看过 \(shown.filter { seen.contains($0) }.count) / \(shown.count)").font(Fonts.sys(12)).foregroundStyle(Ink.faint)
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
                // 前置图(观数第 3 批 §4 第 6 条):节点 = 底座卡,箭头 = 前置(只画直接的那条),点节点开卡
                BaseGraph(base: base, layers: layers, seen: seen, accent: accent) { open(.concept($0)) }
            Rectangle().fill(Ink.line).frame(height: 0.5)
            }
            row("全部概念", sub: "\(base.concepts.count) 张\u{FF0C}按名字与别称筛", icon: "list.bullet.rectangle") { open(.concepts) }
            if !base.history.isEmpty {
                row("这门学问的来路", sub: "\(base.history.count) 节", icon: "point.topleft.down.to.point.bottomright.curvepath") { open(.history) }
            }
            if allusionCount > 0 {
                row("典故", sub: "这本书用到 \(allusionCount) 个", icon: "text.quote") { open(.allusions) }
            }
            // 带读(规格 §6.2 末尾):组包有 course 才出,排在「考一考」之前;小字是进度(「学到第三课」)
            if !base.course.isEmpty {
                let status = base.courseStatus(marks: CourseProgress.parse(courseRaw), concepts: seen, at: CourseResolve.ok)
                if !status.isEmpty {
                    row(CourseText.title(status.count), sub: BasePack.courseLine(status), icon: "signpost.right") { open(.course) }
                        .accessibilityIdentifier("入门课")
                }
            }
            // 命例一步步拆(规格 §6.15):接着上次没拆的那一例
            if let book, let st = StudyStore.pack(book), !st.guide.isEmpty {
                let done = GuideDone.all(book), n = st.guide.filter { done.contains($0.id) }.count
                if let g = GuideDone.next(st.guide, after: nil, done: done) ?? st.guide.first, let i = st.pillarIndex(of: g) {
                    row("命例\u{FF0C}一步步拆", sub: n == 0 ? "\(st.guide.count) 例" : n == st.guide.count ? "\(n) 例都拆过了" : "拆过 \(n) / \(st.guide.count)\u{FF0C}接着拆", icon: "square.grid.2x2") { open(.pillar(i)) }
                        .accessibilityIdentifier("一步步拆")
                }
            }
            // 机算小表(规格 §6.7):一张一行
            ForEach(base.tables) { t in
                row(t.title, sub: t.summary, icon: "tablecells") { open(.table(t.key)) }
                    .accessibilityIdentifier("表：" + t.title)
            }
            if let quiz {
                row("考一考", sub: "题目由规则现算\u{FF0C}只考规则", icon: "checklist", action: quiz)
                    .accessibilityIdentifier("考一考")
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
    }

    private func row(_ title: String, sub: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Image(systemName: icon).font(Fonts.sys(14)).foregroundStyle(accent).frame(width: 22)
                Text(title).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                Text(sub).font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.horizontal, 12).padding(.vertical, 10)
            .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 10))
            .contentShape(RoundedRectangle(cornerRadius: 10))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(title),\(sub)")
        .accessibilityAddTraits(.isButton)
    }
}

/// 底座的前置图:一层一行(放不下折行),层与层之间留出画箭头的空;箭头从前置卡的底边弯到后学卡的顶边,只画直接前置(传递归约)。
/// 节点就是 ConceptChip(轻点开卡,看过的打勾、变淡)。箭头画在节点底下,不挡点按。
struct BaseGraph: View {
    let base: BasePack
    let layers: [[String]]
    let seen: Set<String>
    let accent: Color
    var open: (String) -> Void
    /// 各节点在图内容里的框(图的坐标,不随横滑变)。
    @State private var frames: [String: CGRect] = [:]
    /// 横滑到哪儿、看得见的宽(屏外节点的边缘提示要用)。
    @State private var offset: CGFloat = 0
    @State private var outer: CGFloat = 0

    private struct Frames: PreferenceKey {
        static let defaultValue: [String: CGRect] = [:]
        static func reduce(value: inout [String: CGRect], nextValue: () -> [String: CGRect]) { value.merge(nextValue()) { $1 } }
    }
    private struct Offset: PreferenceKey {
        static let defaultValue: CGFloat = 0
        static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
    }

    /// 屏外节点的边缘提示(观数第 4 批收第 3 批的粗糙):iPhone 上一层放不下、横滑时,箭头指向的节点在屏外、箭头被视口截断,
    /// 看不出指向哪里。每一层屏外的节点在那一侧边缘收成一枚「六合 等 3 ›」,点了滑过去。
    struct Hint: Equatable, Identifiable {
        enum Side: Equatable { case left, right }
        let row: Int
        let side: Side
        let ids: [String]
        var id: String { "\(row)\(side == .left ? "L" : "R")" }
    }
    /// 一层里有一截落在视口(offset … offset + width)外的节点,按侧归组;都看得全就没有。纯函数(单测)。
    static func hints(rows: [[String]], frames: [String: CGRect], offset: CGFloat, width: CGFloat, margin: CGFloat = 2) -> [Hint] {
        guard width > 0 else { return [] }
        var out: [Hint] = []
        for (i, ids) in rows.enumerated() {
            let left = ids.filter { frames[$0].map { $0.minX < offset - margin } ?? false }
            let right = ids.filter { frames[$0].map { $0.maxX > offset + width + margin } ?? false }
            if !left.isEmpty { out.append(Hint(row: i, side: .left, ids: left)) }
            if !right.isEmpty { out.append(Hint(row: i, side: .right, ids: right)) }
        }
        return out
    }

    var body: some View {
        let rows = base.graphLayers(layers)
        let edges = base.prereqEdges(rows.flatMap { $0 })
        let layerOf: [String: Int] = Dictionary(uniqueKeysWithValues: rows.enumerated().flatMap { i, ids in ids.map { ($0, i) } })
        let hints = Self.hints(rows: rows, frames: frames, offset: offset, width: outer)
        // 一层一行、不折行(折了行箭头就得穿过同一层的卡);放不下就横滑,屏外的节点在边缘留一枚提示(规矩 §1 第 6 条:不许裁)
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                VStack(alignment: .leading, spacing: 30) {
                    ForEach(Array(rows.enumerated()), id: \.offset) { i, ids in
                        HStack(spacing: 10) {
                            ForEach(ids, id: \.self) { id in
                                ConceptChip(name: base.concepts[id]?.name ?? id, seen: seen.contains(id), showSeen: true, accent: accent) { open(id) }
                                    .background(Ink.card, in: Capsule())       // 实底:箭头从卡底下穿过时不透出来
                                    .background(GeometryReader { g in Color.clear.preference(key: Frames.self, value: [id: g.frame(in: .named("baseGraph"))]) })
                                    .id(id)
                                    .accessibilityHint(needsLine(id))
                            }
                        }
                        .fixedSize()
                        .accessibilityElement(children: .contain)
                        .accessibilityLabel("第 \(i + 1) 层")
                    }
                }
                .padding(.vertical, 2).padding(.horizontal, 4)
                .coordinateSpace(name: "baseGraph")
                .background(alignment: .topLeading) {
                    Canvas { ctx, _ in
                        for e in edges {
                            guard let f = frames[e.from], let t = frames[e.to] else { continue }
                            let p0 = CGPoint(x: f.midX, y: f.maxY + 1), p1 = CGPoint(x: t.midX, y: t.minY - 2)
                            guard p1.y > p0.y + 4 else { continue }
                            let dy = (p1.y - p0.y) * 0.5
                            var path = Path()
                            path.move(to: p0)
                            path.addCurve(to: p1, control1: CGPoint(x: p0.x, y: p0.y + dy), control2: CGPoint(x: p1.x, y: p1.y - dy))
                            // 隔层的长边(从卡底下穿过去)画淡一些;后学的卡已看过的也淡
                            let long = (layerOf[e.to] ?? 0) - (layerOf[e.from] ?? 0) > 1
                            let lit = !seen.contains(e.to) && !long
                            ctx.stroke(path, with: .color(accent.opacity(lit ? 0.45 : 0.2)), lineWidth: lit ? 1.2 : 1)
                            var head = Path()
                            head.move(to: p1); head.addLine(to: CGPoint(x: p1.x - 3.6, y: p1.y - 6)); head.addLine(to: CGPoint(x: p1.x + 3.6, y: p1.y - 6)); head.closeSubpath()
                            ctx.fill(head, with: .color(accent.opacity(lit ? 0.6 : 0.3)))
                        }
                    }
                    .accessibilityHidden(true)
                }
                .background(GeometryReader { g in Color.clear.preference(key: Offset.self, value: -g.frame(in: .named("baseGraphScroll")).minX) })
            }
            .coordinateSpace(name: "baseGraphScroll")
            .onPreferenceChange(Frames.self) { frames = $0 }
            .onPreferenceChange(Offset.self) { offset = $0 }
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { outer = $0 }
            .overlay(alignment: .topLeading) {
                ZStack(alignment: .topLeading) {
                    ForEach(hints) { h in
                        HStack(spacing: 0) {
                            if h.side == .right { Spacer(minLength: 0) }
                            hintChip(h)
                                .onTapGesture {
                                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                                    withAnimation(.easeOut(duration: 0.3)) { proxy.scrollTo(h.side == .right ? h.ids.last! : h.ids.first!, anchor: h.side == .right ? .trailing : .leading) }
                                }
                            if h.side == .left { Spacer(minLength: 0) }
                        }
                        .frame(width: max(outer, 1))
                        // 摆在这一层上方的空当里(层距 30):出屏的箭头正从这里穿出去,提示就落在箭头出屏处,也不压住看得见的节点
                        .offset(y: max(0, (frames[h.ids[0]]?.minY ?? 0) - 15) - 22)
                        .transition(.opacity)
                    }
                }
            }
            .animation(.easeOut(duration: 0.18), value: hints)
        }
    }

    /// 边缘那一枚:实底胶囊,写屏外第一个节点的名字(还有几个)和方向。
    private func hintChip(_ h: Hint) -> some View {
        let name = base.concepts[h.side == .right ? h.ids[0] : h.ids.last!]?.name ?? ""
        let more = h.ids.count > 1 ? " +\(h.ids.count - 1)" : ""
        return HStack(spacing: 2) {
            if h.side == .left { Image(systemName: "chevron.left").font(Fonts.sys(9, weight: .bold)) }
            Text(name + more).font(Fonts.sys(11.5, weight: .semibold)).lineLimit(1).fixedSize()
            if h.side == .right { Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold)) }
        }
        .foregroundStyle(accent)
        .padding(.horizontal, 8).frame(height: 28)
        .background(Ink.card, in: Capsule())
        .overlay(Capsule().stroke(accent.opacity(0.45), lineWidth: 1))
        .shadow(color: .black.opacity(0.08), radius: 4, x: h.side == .right ? -2 : 2)
        .frame(minWidth: 44, minHeight: 44)
        .contentShape(Rectangle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel((h.side == .right ? "右边屏外" : "左边屏外") + "还有" + h.ids.compactMap { base.concepts[$0]?.name }.joined(separator: "、"))
        .accessibilityAddTraits(.isButton)
        .accessibilityHint("滑过去")
    }

    /// 读屏:这张卡先要懂哪几张。
    private func needsLine(_ id: String) -> String {
        let ns = base.needs(of: id).compactMap { base.concepts[$0]?.name }
        return ns.isEmpty ? "看这张卡\u{FF1B}不靠别的卡" : "看这张卡\u{FF1B}先懂" + ns.joined(separator: "、")
    }
}

/// 这一层是不是从自测里打开的(是的话概念卡不出「考一考这张」)。
private struct DeskInQuizKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    var deskInQuiz: Bool {
        get { self[DeskInQuizKey.self] }
        set { self[DeskInQuizKey.self] = newValue }
    }
}
