import SwiftUI
import UIKit

/// 目录里点了什么:一章(0 = 全书总览)、本篇的一个小节(块下标),或正文搜索的一处(章号, 块下标)。
enum TOCPick { case chapter(Int), section(Int), block(Int, Int) }

extension BookInfo {
    /// 观书式的书:有全书总览或思想脑图的现代书——首页分「总纲 / 分章」两层,目录把总纲单列在顶上。
    @MainActor func isHub(_ pack: BookPack?) -> Bool {
        isArticleBook && !isCollection && (pack?.overview != nil || mindmapNodes != nil)
    }
}

/// 每一章挂在脑图哪一支的颜色(与脑图上那一支同色);脑图没提到的章没有。
@MainActor
enum ChapterBranch {
    static func colors(_ book: BookInfo, _ pack: BookPack) -> [Int: Color] {
        guard let t = MindMapStore.tree(book) else { return [:] }
        var out: [Int: Color] = [:]
        for c in pack.chapters { if let b = t.branch(forChapter: c.no) { out[c.no] = MindPalette.hueColor(book.theme, branches: t.branches, branch: b) } }
        return out
    }
}

/// 全书总览读到哪了:滚到第几块 / 共几块、时长;读过 = 满三分钟或读到了末尾。
@MainActor
struct OverviewProgress {
    var fraction: Double
    var started: Bool
    var done: Bool
    var minutes: Int
    init(_ book: BookInfo, _ o: Chapter) {
        let art = DeskbookStore.shared.article(book.id, 0)
        let n = art?.blocks.count ?? 1
        let at = BaihuaPos.get(book.id, 0) ?? 0
        let sec = Stats.shared.sec(o.src)
        fraction = min(1, Double(at) / Double(max(n - 1, 1)))
        started = sec > 0 || at > 0
        done = Stats.shared.learned(o.src) || fraction >= 0.9
        minutes = o.meta?.minutes ?? max(1, (art?.charCount ?? o.meta?.chars ?? 0) / 450)      // 与文章题头同一个算法
    }
}

/// 书包一章的一行:目录与书的首页共用。书按章号排;文集不排号,列作者、日期、分钟与一句话。
/// rich(观书式的书):号前一道分支色、概要一行、分钟。
struct DeskbookChapterRow: View {
    let book: BookInfo
    let c: Chapter
    var current = false
    var marks = 0
    var branch: Color? = nil
    var rich = false
    private var accent: Color { book.theme.accentColor }
    private var minutes: Int { c.meta?.minutes ?? max(1, (c.meta?.chars ?? 0) / 450) }

    /// 章号一栏的宽:按这本书最长的章号(「二十一」「四百一十四」)定,一本书里各行对齐,三个字以上的章号不折成两行。
    @MainActor private static var numWCache: [Int: CGFloat] = [:]
    @MainActor static func numW(_ count: Int) -> CGFloat {
        if let w = numWCache[count] { return w }
        let n = (1...max(count, 1)).map { Numerals.chinese($0).count }.max() ?? 2
        let w = max(38, CGFloat(n) * 13.5 + 4)
        numWCache[count] = w
        return w
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            if !book.isCollection {
                HStack(alignment: .top, spacing: 7) {
                    if rich {
                        Capsule().fill(branch ?? Ink.line).frame(width: 3.5, height: 18).padding(.top, 1)
                            .accessibilityHidden(true)
                    }
                    Text(Numerals.chinese(c.no)).font(Fonts.num(13, weight: current ? .bold : .medium))
                        .foregroundStyle(current ? accent : Ink.faint)
                        .lineLimit(1)
                        .padding(.top, 2)
                }
                .frame(width: (rich ? 2 : 0) + Self.numW(book.chapters), alignment: .leading)
            }
            VStack(alignment: .leading, spacing: 4) {
                // 一章成书的经(心经、阿弥陀经……)章题是空的:目录里只剩一个「一」,补「全文」
                Text(c.title.isEmpty ? (book.chapters == 1 ? "全文" : "第\(Numerals.chinese(c.no))\(book.unit)") : c.title)
                    .font(Fonts.song(17, bold: current || book.isCollection)).foregroundStyle(Ink.text)
                    .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                if book.isCollection {
                    Text(([c.meta?.author, c.meta?.date].compactMap { $0 } + ["\(minutes) 分钟"]).joined(separator: " · "))
                        .font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                }
                if let line = (rich ? c.meta?.summary : nil) ?? c.meta?.subtitle ?? c.meta?.idea, !line.isEmpty {
                    Text(line).font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(2).multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if rich {
                    HStack(spacing: 8) {
                        Text("\(minutes) 分钟").font(Fonts.sys(11.5)).foregroundStyle(Ink.faint)
                        if current { Text("正在读").font(Fonts.sys(11, weight: .semibold)).foregroundStyle(accent) }
                    }
                } else if current { Text("正在读").font(Fonts.sys(11, weight: .semibold)).foregroundStyle(accent) }
            }
            Spacer(minLength: 6)
            if marks > 0 {
                HStack(spacing: 2) {
                    Image(systemName: "highlighter").font(Fonts.sys(11, weight: .medium))
                    Text("\(marks)").font(Fonts.num(11, weight: .semibold))
                }
                .foregroundStyle(HLColor.markColor(0)).padding(.top, 3)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(marks) 条划线")
            }
            ChapterMark(sec: Stats.shared.sec(c.src), goal: Stats.shared.learnedSec(c.src), learned: Stats.shared.learned(c.src), color: accent).padding(.top, 1)
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// 总纲的一张卡片(目录顶上的总览 / 脑图):图标与类名、题名、一行小字;正在读的那张描边加深。
private struct HubTile: View {
    let icon: String
    let kicker: String
    let title: String
    let foot: String
    var current = false
    var done = false
    let accent: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Image(systemName: icon).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).frame(width: 18, height: 18)
                Text(kicker).font(Fonts.sys(12, weight: .bold)).kerning(1)
                Spacer(minLength: 0)
                if done {
                    Image(systemName: "checkmark").font(Fonts.sys(9, weight: .heavy)).foregroundStyle(.white)
                        .frame(width: 18, height: 18).background(accent, in: RoundedRectangle(cornerRadius: 5))
                }
            }
            .frame(height: 18)
            .foregroundStyle(accent)
            Text(title).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text).lineLimit(2).multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 2)
            Text(foot).font(Fonts.sys(12, weight: current ? .semibold : .regular)).foregroundStyle(current ? accent : Ink.faint).lineLimit(1).minimumScaleFactor(0.8)
        }
        .padding(14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(accent.opacity(current ? 0.14 : 0.07), in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(accent.opacity(current ? 0.55 : 0.2), lineWidth: current ? 1.5 : 1))
        .contentShape(RoundedRectangle(cornerRadius: 16))
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

/// 书 / 文集的目录:书头(进度、声明)→ 全书各章(按分部)。
/// 观书式的书:顶上「总纲」两张卡片(总览、脑图),正读这一篇的小节收成一行「本篇小节」,下面「分章」。
/// 别的书 / 文集:正读这一篇的小节另起「本篇」一组。
struct ArticleTOCSheet: View {
    let book: BookInfo
    let pack: BookPack
    let current: Int
    var sections: [(index: Int, title: String)] = []
    var currentSection: Int?
    /// 阅读页里的目录:观书式的书把总纲(总览 / 脑图)钉在最上面,与章分开
    var pinnedHub = false
    /// 有思想脑图的书:目录最上面一行打开它
    var openMap: (() -> Void)? = nil
    let pick: (TOCPick) -> Void
    @State private var query = ""
    @State private var sectionsOpen = false
    @State private var hits: [ArticleHit] = []
    @State private var searching = false
    @State private var articles: [(no: Int, blocks: [BHBlock])]?
    /// 书包的文章书可以搜正文(官方典籍的正文搜索在阅读页的「查」里)
    private var fullText: Bool { book.isDeskbook && book.isArticleBook }

    private func hitRow(_ h: ArticleHit) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(h.no == 0 ? "全书总览" : (pack.chapter(h.no).map { book.isCollection ? $0.title : $0.numberedLabel(unit: book.unit) } ?? "第 \(h.no) \(book.unit)"))
                .font(Fonts.sys(12, weight: .semibold)).foregroundStyle(h.no == current ? accent : Ink.faint).lineLimit(1)
            (Text(h.before).foregroundStyle(Ink.soft) + Text(h.match).foregroundStyle(accent).bold() + Text(h.after).foregroundStyle(Ink.soft))
                .font(Fonts.song(15)).lineLimit(3)
        }
        .padding(.vertical, 3)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
    @Environment(\.dismiss) private var dismiss
    private var accent: Color { book.theme.accentColor }
    private var hub: Bool { pinnedHub && book.isHub(pack) }

    private var sectionRows: some View {
        ForEach(sections, id: \.index) { s in
            Button { pick(.section(s.index)) } label: {
                HStack {
                    Text(s.title).font(Fonts.song(16)).foregroundStyle(Ink.text).multilineTextAlignment(.leading)
                    Spacer()
                    if s.index == currentSection { Image(systemName: "bookmark.fill").foregroundStyle(accent).accessibilityLabel("读到这里") }
                }
            }
        }
    }

    private var parts: [BookPart] {
        book.parts.isEmpty ? [BookPart(title: "", from: 1, to: pack.chapters.count, note: nil)] : book.parts
    }

    var body: some View {
        let marks = Dictionary(grouping: HighlightStore.shared.alive(book: book.id), by: \.no).mapValues(\.count)
        let q = query.trimmingCharacters(in: .whitespaces)
        let colors = hub ? ChapterBranch.colors(book, pack) : [:]
        NavigationStack {
            ScrollViewReader { proxy in
            List {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(book.title).font(Fonts.song(22, bold: true)).foregroundStyle(Ink.text)
                        let learned = Stats.shared.learnedCount(book.id)
                        Text("学过 \(learned) / \(pack.chapters.count) \(book.unit)").font(Fonts.num(13, weight: .semibold)).foregroundStyle(Ink.soft)
                        DisclaimerBanner(lines: book.disclaimers ?? [], compact: true)
                    }
                    .padding(.vertical, 4)
                }
                if hub, q.isEmpty {
                    // 总纲:总览与脑图各一张卡片并排,形状与下面的章行不同——全书这一层与各章不混在一个列表里
                    Section {
                        HStack(alignment: .top, spacing: 12) {
                            if let o = pack.overview {
                                let st = OverviewProgress(book, o)
                                Button { pick(.chapter(0)) } label: {
                                    HubTile(icon: "text.book.closed", kicker: "全书总览", title: o.title,
                                            foot: current == 0 ? "正在读" : st.done ? "读过" : st.started ? "读到 \(Int(st.fraction * 100))%" : "约 \(st.minutes) 分钟",
                                            current: current == 0, done: st.done && current != 0, accent: accent)
                                }
                                .buttonStyle(.plain)
                            }
                            if let openMap, let t = MindMapStore.tree(book) {
                                Button(action: openMap) {
                                    HubTile(icon: "point.3.connected.trianglepath.dotted", kicker: "思想脑图", title: "全书骨架一张图",
                                            foot: "\(t.branches) 条主线 · \(t.count) 个节点", accent: accent)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .fixedSize(horizontal: false, vertical: true)
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Color.clear)
                        .id("c0")
                    } header: {
                        TOCHeader(title: "总纲", note: "全书这一层，不是哪一\(book.unit)")
                    }
                } else if q.isEmpty, let openMap, let t = MindMapStore.tree(book) {
                    Section {
                        Button(action: openMap) {
                            HStack(spacing: 12) {
                                Image(systemName: "point.3.connected.trianglepath.dotted").font(Fonts.sys(16, weight: .semibold)).foregroundStyle(accent).frame(width: 38, alignment: .leading)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("思想脑图").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                                    Text("\(t.branches) 条主线 · \(t.count) 个节点").font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(Ink.faint)
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
                // 正读这一篇的小节。观书式的书也给(总览近万字、一章五千字,手机竖屏没有右边的小目录,此前在篇内只能一路滑):
                // 收成一行「本篇小节」,点开再列,免得把下面的分章挤下去
                if q.isEmpty, sections.count > 1 {
                    Section {
                        if hub {
                            DisclosureGroup(isExpanded: $sectionsOpen) {
                                sectionRows
                            } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("本篇小节 · \(sections.count) 处").font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                                    if let c = currentSection, let t = sections.first(where: { $0.index == c })?.title {
                                        Text("读到「\(t)」").font(Fonts.sys(12)).foregroundStyle(Ink.faint).lineLimit(1)
                                    }
                                }
                            }
                            .tint(accent)
                        } else {
                            sectionRows
                        }
                    } header: {
                        if !hub { Text("本篇") }
                    }
                }
                ForEach(Array(parts.enumerated()), id: \.element) { k, p in
                    let chs = pack.chapters.filter { $0.no >= p.from && $0.no <= p.to && (q.isEmpty || $0.title.contains(q) || ($0.meta?.author ?? "").contains(q) || ($0.meta?.summary ?? "").contains(q) || Int(q) == $0.no) }
                    if !chs.isEmpty {
                        Section {
                            ForEach(chs) { c in
                                Button { pick(.chapter(c.no)) } label: {
                                    DeskbookChapterRow(book: book, c: c, current: c.no == current, marks: marks[c.no] ?? 0, branch: colors[c.no], rich: hub)
                                }
                                .buttonStyle(.plain)
                                .listRowBackground(c.no == current ? accent.opacity(0.08) : nil)
                                .id("c\(c.no)")
                            }
                        } header: {
                            if hub && k == 0 && q.isEmpty {
                                TOCHeader(title: "分章" + (p.title.isEmpty ? "" : " · \(p.title)"), note: "\(pack.chapters.count) \(book.unit)")
                            } else if !p.title.isEmpty {
                                Text(p.title).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.soft).textCase(nil)
                            }
                        }
                    }
                }
                // 文章书:正文里的命中(章名筛过之后再列;点一处落到那一块)
                if fullText, !q.isEmpty {
                    Section {
                        if hits.isEmpty {
                            Text(searching ? "正文里找着…" : "正文里没有「\(q)」").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
                        }
                        ForEach(hits) { h in
                            Button { pick(.block(h.no, h.block)) } label: { hitRow(h) }
                                .buttonStyle(.plain)
                        }
                    } header: {
                        TOCHeader(title: "正文里", note: hits.isEmpty ? nil : (hits.count >= 200 ? "前 200 处" : "\(hits.count) 处"))
                    }
                }
            }
            .listStyle(.insetGrouped)
            .onAppear { if hub && current > 2 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { proxy.scrollTo("c\(current)", anchor: .center) } } }
            }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .automatic),
                        prompt: fullText ? (book.isCollection ? "篇名、作者或正文里的字" : "章名或正文里的字") : (book.isCollection ? "篇名或作者" : "章号或篇名"))
            #if DEBUG
            // DESK_TOC_Q=字:目录一打开就搜好(验正文搜索);DESK_TOC_SECTIONS=1:本篇小节展开
            .onAppear {
                let env = ProcessInfo.processInfo.environment
                if let s = env["DESK_TOC_Q"], query.isEmpty { query = s }
                if env["DESK_TOC_SECTIONS"] == "1" { sectionsOpen = true }
            }
            #endif
            .task(id: query) {
                guard fullText else { return }
                let q = query.trimmingCharacters(in: .whitespaces)
                guard !q.isEmpty else { hits = []; return }
                searching = true
                try? await Task.sleep(nanoseconds: 250_000_000)      // 停字再找
                guard !Task.isCancelled else { return }
                if articles == nil { articles = ArticleSearch.articles(book, pack) }
                hits = ArticleSearch.find(q, in: articles ?? [])
                searching = false
            }
            .navigationTitle("目录").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("关闭") { dismiss() } } }
        }
        .presentationDetents([.large])
    }
}

/// 目录分组的抬头:宋体题名 + 一句小字。
private struct TOCHeader: View {
    let title: String
    let note: String?
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text(title).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.text)
            if let note { Text(note).font(Fonts.sys(12)).foregroundStyle(Ink.faint) }
        }
        .textCase(nil)
    }
}

private struct HomeMapOpen: Identifiable { let id = UUID(); let walk: Bool }

/// 书包的首页:封面、书名、作者、门类;声明;一段介绍与来源;开始读 / 接着读;全部章;分享、导出、删除。
/// 书房的与自己导入的书都走这里(第一次打开、书目里点一下、书桌上长按「这本书」)。
/// 观书式的书(有全书总览 / 思想脑图)分两层:「总纲」——一句话、总览、脑图,是读这本书的地图;「分章」——真正的目录。
/// 旁边是这本书的划线、用时、学完。宽屏(≥ 1000 点)左右两栏:左总纲,右分章。
struct BookHomeScreen: View {
    let book: BookInfo
    /// 读:给章号就从那一章读起,nil = 接着上次(没有就从第一章)。
    var onRead: (Int?) -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @State private var askRemove = false
    /// 打开着的脑图(walk = 一打开就从根走读)
    @State private var mapOpen: HomeMapOpen?
    /// iPad 全屏时顶上下拉收起拉到了几成
    @State private var pull: CGFloat = 0
    /// 题图已滚出顶栏:顶上垫一条纸色底衬,正文不再压在「关闭」钮与状态栏底下(走查:iPad 书首页上滑后字压到钮下)。
    @State private var pastHero = false
    @State private var showMarks = false
    @State private var recite: ReciteTarget?
    @State private var quiz: QuizTarget?
    /// 宽屏两栏时目录收成一行(结构图是 tree / grid 时与目录重复),点开照旧
    @State private var tocOpen = false
    /// 结构图上点开的说明卡、「汇读」一块点开的汇读 / 第二目录(同一张表单)
    @State private var studyRoute: StudyRoute?
    /// 从汇读表单跳进去读(就在书首页上叠开阅读页,读完回到这里)
    @State private var reading: OtherReader?
    @State private var library = Library.shared
    @Environment(\.horizontalSizeClass) private var hSize
    private var accent: Color { book.theme.accentColor }
    private var pack: BookPack? { library.pack(book) }
    private var rec: DeskbookStore.Installed? { DeskbookStore.shared.record(book.id) }
    /// 读法包里的结构目录(典籍才有;书包没有读法包)
    private var outline: StudyPack.Outline? {
        guard let o = StudyStore.pack(book.id)?.outline, o.kindValue != nil else { return nil }
        return o
    }
    /// 手机上结构图一块一屏横着滑;iPad 竖着排
    private var shapeStyle: BookShapeCard.Style {
        #if DEBUG
        if let s = ProcessInfo.processInfo.environment["DESK_SHAPE"] { return s == "carousel" ? .carousel : .stack }   // 在 iPad 上看手机的排法
        #endif
        return hSize == .compact ? .carousel : .stack
    }
    /// 调试:给了 DESK_SHAPE 就不走宽屏两栏,在 iPad 上看单栏(手机)的排法
    private var debugNarrow: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.environment["DESK_SHAPE"] != nil
        #else
        return false
        #endif
    }
    /// 目录的分部:读法包有 tree 结构目录就按它的顶层分,否则用书自己的分部
    private func homeParts(_ pack: BookPack) -> [BookPart] {
        if let p = outline?.tocParts { return p }
        return book.parts.isEmpty ? [BookPart(title: "", from: 1, to: pack.chapters.count, note: nil)] : book.parts
    }

    /// 背诵(与自测)那一块:点背诵组直接进那一组,点自测进那一种题。伪书不出(规格 §5.1 M)。
    @ViewBuilder private func reciteEntry(_ pack: BookPack) -> some View {
        if StudyStore.pack(book.id)?.isForgery != true { reciteCard(pack) }
    }
    private func reciteCard(_ pack: BookPack) -> some View {
        ReciteEntry(book: book, pack: pack, open: { g in recite = ReciteTarget(book: book, pack: pack, group: g) },
                    quiz: { i in quiz = QuizTarget(book: book, pack: pack, quiz: i) })
    }

    private func shapeCard(_ pack: BookPack, _ o: StudyPack.Outline, style: BookShapeCard.Style) -> some View {
        // 几张结构图依次排(第一张是主图);chain 的环、只写了 at 的节点落到那一段(叠开阅读页,收起即回书首页)
        BookShapeCard(book: book, pack: pack, outlines: StudyStore.pack(book.id)?.outlines ?? [o], style: style,
                      open: { onRead($0) }, openAt: { read($0, trail: nil) },
                      showCard: { studyRoute = .card(StudyCardRef(book: book.id, raw: $0)) })
    }

    /// 进阶书各自的形(观数第 4 批,BookForms.swift):真诠取格四步、穷通调候矩阵、三命日时表、五行大义配属、李虚中甲子目录、渊海歌诀卡。
    private var form: MingliForm? { MingliForm.of(book.id) }
    /// 结构图让给了形(真诠、穷通、三命):书首页不再排原来那张。
    private var outlineShown: Bool { !(form?.replacesOutline ?? false) }
    private func formCard(_ pack: BookPack, _ f: MingliForm) -> some View {
        MingliFormCard(book: book, pack: pack, form: f, accent: accent, open: { read($0, trail: nil) }, more: { studyRoute = .form($0) })
    }

    /// 调试:DESK_HOME_FORM=1 把「这本书的形」挪到简介下面(手机上截图用)。
    private var debugFormFirst: Bool {
        #if DEBUG
        ProcessInfo.processInfo.environment["DESK_HOME_FORM"] == "1"
        #else
        false
        #endif
    }

    /// 调试:DESK_HOME_BASE=1 把「底座」一块挪到简介下面(截前置图用;手机上底座在很下面)。
    private var debugBaseFirst: Bool {
        #if DEBUG
        ProcessInfo.processInfo.environment["DESK_HOME_BASE"] == "1"
        #else
        false
        #endif
    }

    /// 有组包的书(规格 §6.3 第 4 条):「底座」一块,排在「这本书的形」之后。
    @ViewBuilder private var baseSection: some View {
        let store = BaseStore.shared
        if let base = store.pack(for: book.id) {
            // 出典层(规格 §6.7):组包里有典故用到这本书的,出「典故 ›」一行(带这本书用到的条数)
            let allusions = base.hasAllusions ? base.allusionCounts(in: book.id).count : 0
            if !base.concepts.isEmpty {
                // 命理组的书(读法包 base == mingli、组包在本机):底座下「考一考 ›」进引擎出题的自测(规格 §6.3 第 6 条)
                let mingli = base.group == MingliQuiz.group && StudyStore.pack(book.id)?.base == MingliQuiz.group
                BaseShelfSection(base: base, book: book.id, accent: accent, open: { studyRoute = $0 },
                                 quiz: mingli ? pack.map { p in { quiz = QuizTarget(book: book, pack: p, quiz: 0, mingli: MingliQuiz.Kind.allCases) } } : nil,
                                 allusionCount: allusions)
            } else if allusions > 0 {
                // 没有概念卡的组(古文、诗词曲……)不出「底座」,只出这一行
                AllusionShelfRow(count: allusions, accent: accent) { studyRoute = .allusions }
            }
        }
    }

    /// 典籍有结构目录时的宽屏(≥ 1000 点,iPad 竖横都是):左栏介绍、读、目录;右栏「这本书的形」常驻在读的按钮旁边。
    private func classicWide(_ pack: BookPack, _ o: StudyPack.Outline) -> some View {
        HStack(alignment: .top, spacing: 28) {
            VStack(alignment: .leading, spacing: 18) {
                DisclaimerBanner(lines: book.disclaimers ?? [])
                if !book.brief.isEmpty { Text(book.brief).font(Fonts.song(17)).foregroundStyle(Ink.text).lineSpacing(5).fixedSize(horizontal: false, vertical: true) }
                if let a = book.about { Text(a).font(Fonts.sys(15)).foregroundStyle(Ink.soft).lineSpacing(5).fixedSize(horizontal: false, vertical: true) }
                readButtons
                reciteEntry(pack)
                StudySetsEntry(book: book) { studyRoute = $0 }
                facts
                if let t = MindMapStore.tree(book) { MindMapCard(book: book, tree: t) { mapOpen = HomeMapOpen(walk: false) } }
                // 结构图是 tree / grid 的,右栏已经是一份目录:左栏的目录收成一行(list / matrix 不重复,照旧)
                if outlineShown && (o.kindValue == .tree || o.kindValue == .grid) { foldedChapters(pack) } else { chapters(pack) }
                actions
            }
            .frame(maxWidth: .infinity)
            VStack(alignment: .leading, spacing: 18) {
                if let f = form { formCard(pack, f) }
                if outlineShown { shapeCard(pack, o, style: .stack) }
                baseSection
            }
            .frame(width: 500)
        }
        .padding(.horizontal, 32)
    }

    var body: some View {
        NavigationStack {
            GeometryReader { geo in
                let hub = book.isHub(pack)
                let shape = hub ? nil : outline
                // 典籍两栏只在横着放时出:iPad 13 寸竖屏也有 1000 点宽,可左右两栏高矮相差太多(右栏结构图长、左栏目录已收成一行),
                // 下滑后左栏整屏空着(走查:罗织经、商君书、荀子、庄子、止学)。竖屏改单栏,结构图排在读的按钮下面。观书中枢照旧。
                let wide = (hub || shape != nil) && geo.size.width >= 1000 && !debugNarrow && (hub || geo.size.width > geo.size.height)
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        hero
                            .onGeometryChange(for: Bool.self) { $0.frame(in: .global).maxY < 110 } action: { v in
                                if v != pastHero { withAnimation(.easeOut(duration: 0.18)) { pastHero = v } }
                            }
                        if hub, let pack {
                            hubBody(pack, wide: wide)
                        } else if wide, let pack, let shape {
                            classicWide(pack, shape)
                        } else {
                            VStack(alignment: .leading, spacing: 18) {
                                DisclaimerBanner(lines: book.disclaimers ?? [])
                                if !book.brief.isEmpty { Text(book.brief).font(Fonts.song(17)).foregroundStyle(Ink.text).lineSpacing(5).fixedSize(horizontal: false, vertical: true) }
                                if let a = book.about { Text(a).font(Fonts.sys(15)).foregroundStyle(Ink.soft).lineSpacing(5).fixedSize(horizontal: false, vertical: true) }
                                if debugBaseFirst { baseSection }
                                if debugFormFirst, let pack, let f = form { formCard(pack, f) }
                                readButtons
                                if let pack { reciteEntry(pack) }
                                if !debugFormFirst, let pack, let f = form { formCard(pack, f) }
                                if let pack, let shape, outlineShown { shapeCard(pack, shape, style: shapeStyle) }
                                if !debugBaseFirst { baseSection }
                                StudySetsEntry(book: book) { studyRoute = $0 }
                                facts
                                if let t = MindMapStore.tree(book) { MindMapCard(book: book, tree: t) { mapOpen = HomeMapOpen(walk: false) } }
                                if let pack { chapters(pack) }
                                actions
                            }
                            .padding(.horizontal, 22)
                        }
                    }
                    .frame(maxWidth: wide ? 1120 : 720)
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, 40)
                    // iPad 上书首页铺满全屏(手机上是页卡,本来就能往下拉收起):滚到顶再往下拉也收起
                    .modifier(PadPullClose(pull: $pull) { dismiss() })
                }
                .background(book.theme.paperColor.ignoresSafeArea())
                .ignoresSafeArea(edges: .top)
            }
            .ignoresSafeArea(edges: .top)
            // 题图滚出去以后:顶上一条纸色底衬(状态栏 + 顶栏那一截实底,再往下淡出),正文从它底下滑过,不和「关闭」钮叠字
            .overlay(alignment: .top) {
                if pastHero {
                    VStack(spacing: 0) {
                        book.theme.paperColor.frame(height: 50).ignoresSafeArea(edges: .top)
                        LinearGradient(colors: [book.theme.paperColor, book.theme.paperColor.opacity(0)], startPoint: .top, endPoint: .bottom).frame(height: 18)
                    }
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                    .transition(.opacity)
                }
            }
            .overlay(alignment: .top) { PullCloseIndicator(progress: pull).padding(.top, 4) }
            // 深色下题图浅处在顶栏底下时,系统「关闭」钮(iOS 26 玻璃)透出浅底、钮字发淡:顶上垫一层由深到透的底衬,
            // 玻璃取到的底色压暗;钮本身照旧是系统样式。浅色下不垫(浅底上钮字本来就清楚)。
            .overlay(alignment: .top) {
                if scheme == .dark {
                    LinearGradient(colors: [.black.opacity(0.55), .black.opacity(0.28), .clear], startPoint: .top, endPoint: .bottom)
                        .frame(height: 150)
                        .ignoresSafeArea(edges: .top)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            // 深色下钮字用白(系统玻璃钮在深色下的本色),不用主题色:主题色的红 / 绿在灰玻璃上对比不到 2:1
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("关闭") { dismiss() }.tint(scheme == .dark ? Color.white : nil) } }
            .toolbarBackground(.hidden, for: .navigationBar)
            .fullScreenCover(item: $mapOpen) { m in MindMapScreen(book: book, walk: m.walk) }
            .fullScreenCover(item: $recite) { t in ReciteScreen(target: t) }
            .fullScreenCover(item: $quiz) { t in
                QuizScreen(target: t) { loc in
                    quiz = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { read(loc, trail: nil) }
                }
            }
            .sheet(item: $studyRoute) { r in
                StudyBrowser(book: book, pack: pack, start: r, accent: accent) { loc, trail in
                    studyRoute = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { read(loc, trail: trail) }
                }
            }
            .fullScreenCover(item: $reading) { o in ReaderScreen(model: o.model) }
            .task { await BaseStore.shared.ensure(book) }
            .sheet(isPresented: $showMarks) {
                if let pack { HighlightsSheet(book: book, pack: pack) { h in showMarks = false; DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { onRead(h.no) } } }
            }
            #if DEBUG
            .task { if ProcessInfo.processInfo.environment["DESK_OPEN"] == "homemap" { try? await Task.sleep(nanoseconds: 900_000_000); mapOpen = HomeMapOpen(walk: false) } }
            .task { if ProcessInfo.processInfo.environment["DESK_OPEN"] == "homewalk" { try? await Task.sleep(nanoseconds: 900_000_000); mapOpen = HomeMapOpen(walk: true) } }
            // DESK_OPEN=shapecard:打开结构图上第一张带说明卡的块(验说明卡入口)
            .task {
                guard ProcessInfo.processInfo.environment["DESK_OPEN"] == "shapecard", let k = outline?.nodes?.compactMap(\.card).first else { return }
                try? await Task.sleep(nanoseconds: 900_000_000); studyRoute = .card(StudyCardRef(book: book.id, raw: k))
            }
            // DESK_SET=<汇读键> / DESK_INDEX=<第二目录键>:直接打开汇读表单 / 第二目录
            // DESK_OPEN=concepts:打开「全部概念」(配 DESK_CONCEPT_Q=字 筛好)· DESK_OPEN=history:这门学问的来路 · DESK_CONCEPT=<id>:一张概念卡 · DESK_WIDGET=<表名>:带这张小表的卡(滚到表)
            // DESK_OPEN=allusions:这本书用到的典故(配 DESK_ALLUSION_Q=字 筛好、DESK_ALLUSION_SORT=chapter 按篇章排)· DESK_ALLUSION=<典故 id>:一张典故卡
            // DESK_OPEN=course:带读的课表 · DESK_COURSE=<课下标,0 起>:直接开那一课(底下垫着课表;配 DESK_COURSE_STEP=<步,0 起> 自动点那一步进卡)
            .task {
                let env = ProcessInfo.processInfo.environment
                let widgetCard: String? = env["DESK_WIDGET"].flatMap(MingliTables.Kind.init(rawValue:)).flatMap { BaseStore.shared.pack(for: book.id)?.widgetCard($0) }
                let opened: [String: StudyRoute] = ["concepts": .concepts, "history": .history, "allusions": .allusions, "course": .course]
                var r: StudyRoute? = env["DESK_SET"].map { .set($0) } ?? env["DESK_INDEX"].map { .index($0) }
                if r == nil { r = env["DESK_OPEN"].flatMap { opened[$0] } }
                if r == nil, let i = env["DESK_COURSE"].flatMap(Int.init) { r = .lesson(i) }
                if r == nil { r = env["DESK_CONCEPT"].map { .concept($0) } }
                // DESK_TABLE=<表键>:组包的机算小表(配 DESK_TABLE_PART=块下标、DESK_TABLE_Q=字)
                if r == nil, let t = env["DESK_TABLE"] { r = .table(t, part: env["DESK_TABLE_PART"].flatMap(Int.init) ?? 0) }
                if r == nil, let a = env["DESK_ALLUSION"] { r = .allusion(a) }
                // DESK_FORM=<键>:进阶书的形整页(「tiaohou:甲:寅」「gejue」……)
                if r == nil, let f = env["DESK_FORM"] { r = .form(f) }
                if r == nil, let widgetCard { r = .concept(widgetCard) }
                guard let r else { return }
                try? await Task.sleep(nanoseconds: 900_000_000); studyRoute = r
            }
            #endif
            .confirmationDialog("从这台设备上删掉《\(book.title)》？", isPresented: $askRemove, titleVisibility: .visible) {
                Button("删掉书，留着阅读记录") { DeskbookStore.shared.remove(book.id, records: false); dismiss() }
                Button("连阅读记录一起删", role: .destructive) { DeskbookStore.shared.remove(book.id, records: true); dismiss() }
                Button("取消", role: .cancel) {}
            } message: {
                Text(book.origin == .shelf
                     ? "书的文件从这台设备上删掉，书房里那份不动，随时可以再加。阅读记录（进度、时长、划线与批注）可以留着，再加回来时接上。"
                     : "书的文件从这台设备上删掉，要再读得重新导入。阅读记录（进度、时长、划线与批注）可以留着，再导入同一本时接上；连记录一起删的，划线会同时从账号里删掉。")
            }
        }
    }

    /// 从汇读表单点了一处:叠开阅读页落到那里(带顺着读)。
    private func read(_ loc: StudyPack.Loc, trail: ReaderModel.Trail?) {
        // 跨书落点:叠开那本书的阅读页(页脚「回到《本书》」收起即回这里);那本书不在本机就不动
        if loc.isForeign(to: book.id), let pack, let m = ReaderModel(book: book, pack: pack, start: nil).crossModel(to: loc) {
            reading = OtherReader(model: m); return
        }
        let loc = loc.local
        guard let pack, pack.chapters.indices.contains(loc.ch - 1) else { return }
        let m = ReaderModel(book: book, pack: pack, start: ReadPos(ch: loc.ch, seg: loc.seg ?? 0, at: Date()))
        m.initialSpot = m.spot(loc)
        m.trail = trail
        reading = OtherReader(model: m)
    }

    private var hero: some View {
        ZStack(alignment: .bottomLeading) {
            BookArt(book: book, kind: .banner)
                .frame(height: hSize == .regular ? 340 : 290).frame(minWidth: 0, maxWidth: .infinity).clipped()     // minWidth 0:铺满的宽图不把整页撑出屏宽
                .overlay(LinearGradient(stops: [.init(color: book.theme.paperColor.opacity(0), location: 0.25), .init(color: book.theme.paperColor.opacity(0.8), location: 0.72),
                                                .init(color: book.theme.paperColor, location: 1)], startPoint: .top, endPoint: .bottom))
                .accessibilityHidden(true)
            HStack(alignment: .bottom, spacing: 16) {
                if book.cover != nil {
                    BookCover(book: book).frame(width: 86, height: 129).clipShape(RoundedRectangle(cornerRadius: 6))
                        .shadow(color: .black.opacity(0.18), radius: 10, y: 5)
                        .accessibilityHidden(true)
                }
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) {
                        tag(book.kindLabel)
                        if let c = book.category { tag(c) }
                        if let o = book.origin { tag(o == .shelf ? "书房" : "自己导入", faint: true) }
                    }
                    Text(book.title).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                    if let s = book.subtitle { Text(s).font(Fonts.song(16)).foregroundStyle(Ink.soft) }
                    if !book.attribution.isEmpty { Text(book.attribution).font(Fonts.sys(13)).foregroundStyle(Ink.soft) }
                }
            }
            .padding(.horizontal, 22).padding(.bottom, 2)
        }
    }

    private func tag(_ s: String, faint: Bool = false) -> some View {
        Text(s).font(Fonts.sys(11, weight: .semibold)).foregroundStyle(faint ? Ink.soft : accent)
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background((faint ? Ink.line : accent.opacity(0.12)), in: Capsule())
    }

    @ViewBuilder private var readButtons: some View {
        let pos = ProgressStore.shared.pos[book.id]
        let on = library.shelf.contains(book.id)
        // 观书式的书第一次读:从全书总览读起
        let fromOverview = pos == nil && pack?.overview != nil
        HStack(spacing: 12) {
            Button { onRead(fromOverview ? 0 : nil) } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(pos == nil ? (fromOverview ? "从总览读起" : "开始读") : "接着读").font(Fonts.song(17, bold: true))
                    if let p = pos, let c = pack?.chapter(p.ch) {
                        Text(book.isCollection || p.ch == 0 ? c.title : c.numberedLabel(unit: book.unit)).font(Fonts.sys(12)).opacity(0.85).lineLimit(1)
                    } else if fromOverview, let o = pack?.overview {
                        Text(o.title).font(Fonts.sys(12)).opacity(0.85).lineLimit(1)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 18).padding(.vertical, 13)
                .background(book.theme.solidColor, in: RoundedRectangle(cornerRadius: 14)).foregroundStyle(.white)     // 深色外观压深一档,白字看得清
            }
            .buttonStyle(.plain)
            // 已在书桌上:点一下先出菜单,再点「从书桌收起」才收(走查 U-15:此前一点就收,误触就没了)
            if on {
                Menu {
                    Button("从书桌收起", systemImage: "tray.and.arrow.up", role: .destructive) { library.remove(book.id) }
                } label: { shelfLabel(on: true) }
                .accessibilityHint("打开菜单，可从书桌收起")
            } else {
                Button { library.putOnShelf(book.id) } label: { shelfLabel(on: false) }
                    .buttonStyle(.plain)
            }
        }
        if StudyShelf.canList(book) { listRow }
    }

    /// 放进书单:「我的书房」才替这本书记进度。
    private var listRow: some View {
        let on = StudyShelf.isOn(book)
        return HStack(spacing: 10) {
            Button { StudyShelf.set(book, !on) } label: {
                Text(on ? "已在书单" : "加入书单").font(Fonts.sys(14)).foregroundStyle(on ? Ink.soft : Ink.text)
                    .padding(.horizontal, 14).frame(minHeight: 44)
                    .overlay { RoundedRectangle(cornerRadius: 4).stroke(Ink.line, lineWidth: 1).padding(.vertical, 4) }
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(on ? .isSelected : [])
            if on {
                let p = StudyShelf.progress(book)
                Text("读过 \(p.done) / \(p.cells.count) \(StudyShelf.unit(book))").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
            }
            Spacer(minLength: 0)
        }
    }

    private func shelfLabel(on: Bool) -> some View {
        Label(on ? "在书桌上" : "放上书桌", systemImage: on ? "checkmark" : "plus")
            .font(Fonts.sys(15, weight: .semibold))
            .padding(.horizontal, 16).padding(.vertical, 15)
            .background(accent.opacity(0.1), in: RoundedRectangle(cornerRadius: 14)).foregroundStyle(accent)
    }

    // MARK: 观书式的书:总纲 / 分章

    @ViewBuilder private func hubBody(_ pack: BookPack, wide: Bool) -> some View {
        let tree = MindMapStore.tree(book)
        let colors = ChapterBranch.colors(book, pack)
        if wide {
            HStack(alignment: .top, spacing: 28) {
                VStack(alignment: .leading, spacing: 18) {
                    DisclaimerBanner(lines: book.disclaimers ?? [])
                    readButtons
                    reciteEntry(pack)
                    zonggang(pack, tree: tree)
                    studyStrip(pack)
                    aboutBlock
                    actions
                }
                .frame(width: 470)
                fenzhang(pack, colors: colors)
                    .frame(maxWidth: .infinity)
            }
            .padding(.horizontal, 32)
        } else {
            VStack(alignment: .leading, spacing: 18) {
                DisclaimerBanner(lines: book.disclaimers ?? [])
                readButtons
                reciteEntry(pack)
                zonggang(pack, tree: tree)
                fenzhang(pack, colors: colors)
                studyStrip(pack)
                aboutBlock
                actions
            }
            .padding(.horizontal, 22)
        }
    }

    private func layerHead(_ title: String, note: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text(title).font(Fonts.song(21, bold: true)).foregroundStyle(Ink.text)
            Text(note).font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
            Spacer(minLength: 0)
        }
    }

    /// 总纲:一句话 → 全书总览 → 思想脑图,一层书级的东西放在一块底色里。
    private func zonggang(_ pack: BookPack, tree: MindTree?) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            layerHead("总纲", note: "整本书这一层")
            pathHint(pack, tree: tree)
            if !book.brief.isEmpty {
                HStack(alignment: .top, spacing: 12) {
                    RoundedRectangle(cornerRadius: 2).fill(book.theme.accent2Color.opacity(0.75)).frame(width: 3)
                    Text(book.brief).font(Fonts.song(17)).foregroundStyle(Ink.text).lineSpacing(6)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .fixedSize(horizontal: false, vertical: true)
                .padding(.vertical, 2)
                .accessibilityLabel("一句话：\(book.brief)")
            }
            if let o = pack.overview { overviewCard(o) }
            if let tree {
                MindMapCard(book: book, tree: tree, open: { mapOpen = HomeMapOpen(walk: false) }, walk: { mapOpen = HomeMapOpen(walk: true) })
            }
        }
        .padding(16)
        .background(accent.opacity(0.045), in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(accent.opacity(0.13), lineWidth: 1))
    }

    /// 读法:总览 → 脑图 → 分章,走过的一步打勾(不催,只标出来)。
    private func pathHint(_ pack: BookPack, tree: MindTree?) -> some View {
        let learned = Stats.shared.learnedCount(book.id)
        var steps: [(String, Bool)] = []
        if let o = pack.overview { steps.append(("总览", OverviewProgress(book, o).done)) }
        if tree != nil { steps.append(("脑图", MindMapUIState.load(book.id) != nil)) }
        steps.append(("分章 \(learned)/\(pack.chapters.count)", learned >= pack.chapters.count && !pack.chapters.isEmpty))
        return HStack(spacing: 6) {
            ForEach(Array(steps.enumerated()), id: \.offset) { i, st in
                if i > 0 { Image(systemName: "arrow.right").font(Fonts.sys(9, weight: .bold)).foregroundStyle(Ink.faint) }
                HStack(spacing: 5) {
                    ZStack {
                        Circle().stroke(accent.opacity(st.1 ? 0 : 0.45), lineWidth: 1.2)
                        if st.1 { Circle().fill(accent); Image(systemName: "checkmark").font(Fonts.sys(7, weight: .heavy)).foregroundStyle(.white) }
                        else { Text("\(i + 1)").font(Fonts.num(9, weight: .bold)).foregroundStyle(accent) }
                    }
                    .frame(width: 15, height: 15)
                    Text(st.0).font(Fonts.sys(12.5, weight: .medium)).foregroundStyle(st.1 ? Ink.soft : Ink.text)
                }
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("读法：" + steps.map { $0.0 + ($0.1 ? ",已读" : "") }.joined(separator: ",然后"))
    }

    /// 全书总览一张卡:题名、一句话、分钟、读到哪了。
    private func overviewCard(_ o: Chapter) -> some View {
        let st = OverviewProgress(book, o)
        return Button { onRead(0) } label: {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(spacing: 6) {
                            Image(systemName: "text.book.closed").font(Fonts.sys(12, weight: .bold))
                            Text("全书总览").font(Fonts.sys(12.5, weight: .bold)).kerning(2)
                        }
                        .foregroundStyle(accent)
                        Text(o.title).font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text).multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                        if let s = o.meta?.idea ?? o.meta?.subtitle, !s.isEmpty {
                            Text(s).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft).lineSpacing(3).lineLimit(3).multilineTextAlignment(.leading)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    Spacer(minLength: 6)
                    if let img = ArtStore.shared.image(book, .head(0)) {
                        Image(uiImage: img).resizable().scaledToFill().frame(width: 64, height: 64)
                            .clipShape(RoundedRectangle(cornerRadius: 12)).accessibilityHidden(true)
                    }
                }
                HStack(spacing: 10) {
                    Text("约 \(st.minutes) 分钟").font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                    if st.done {
                        Label("读过", systemImage: "checkmark").font(Fonts.sys(12.5, weight: .semibold)).foregroundStyle(accent)
                    } else if st.started {
                        Text("读到 \(Int(st.fraction * 100))%").font(Fonts.sys(12.5, weight: .semibold)).foregroundStyle(accent)
                    }
                    Spacer(minLength: 0)
                    HStack(spacing: 4) {
                        Text(st.done ? "再读一遍" : st.started ? "接着读" : "先读这篇").font(Fonts.sys(14, weight: .semibold))
                        Image(systemName: "arrow.right").font(Fonts.sys(11, weight: .bold))
                    }
                    .foregroundStyle(st.done ? accent : .white)
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .background(st.done ? accent.opacity(0.1) : accent, in: Capsule())
                }
                if st.started && !st.done {
                    GeometryReader { g in
                        ZStack(alignment: .leading) {
                            Capsule().fill(accent.opacity(0.12))
                            Capsule().fill(accent.opacity(0.85)).frame(width: max(4, g.size.width * st.fraction))
                        }
                    }
                    .frame(height: 3)
                    .accessibilityHidden(true)
                }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(accent.opacity(0.28), lineWidth: 1))
            .shadow(color: accent.opacity(0.1), radius: 10, y: 4)
        }
        .buttonStyle(.plain)
        .accessibilityHint("打开全书总览")
    }

    /// 分章:真正的目录。抬头带学过几章与一条章带(每章一格,脑图分支色,学过的实、没学的淡);接着读;各章一行。
    private func fenzhang(_ pack: BookPack, colors: [Int: Color]) -> some View {
        let marks = Dictionary(grouping: HighlightStore.shared.alive(book: book.id), by: \.no).mapValues(\.count)
        let pos = ProgressStore.shared.pos[book.id]
        let cur = pos?.ch
        let learned = Stats.shared.learnedCount(book.id)
        let parts = book.parts.isEmpty ? [BookPart(title: "", from: 1, to: pack.chapters.count, note: nil)] : book.parts
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("分章").font(Fonts.song(21, bold: true)).foregroundStyle(Ink.text)
                Text("\(pack.chapters.count) \(book.unit)").font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                Spacer(minLength: 0)
                Text("学过 \(learned) / \(pack.chapters.count)").font(Fonts.num(13, weight: .semibold)).foregroundStyle(Ink.soft)
            }
            chapterBand(pack, colors: colors, current: cur).padding(.top, 12)
            if let p = pos, p.ch >= 1, let c = pack.chapter(p.ch) {
                Button { onRead(p.ch) } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "bookmark.fill").font(Fonts.sys(13)).foregroundStyle(accent)
                        Text("接着读 · " + c.numberedLabel(unit: book.unit)).font(Fonts.sys(14, weight: .semibold)).foregroundStyle(Ink.text).lineLimit(1)
                        Spacer(minLength: 4)
                        Image(systemName: "arrow.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(accent)
                    }
                    .padding(.horizontal, 12).padding(.vertical, 10)
                    .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))
                    .contentShape(RoundedRectangle(cornerRadius: 12))
                }
                .buttonStyle(.plain)
                .padding(.top, 12)
            }
            ForEach(parts, id: \.self) { p in
                if !p.title.isEmpty {
                    Text(p.title).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.soft).padding(.top, 14).padding(.bottom, 4)
                }
                ForEach(pack.chapters.filter { $0.no >= p.from && $0.no <= p.to }) { c in
                    Button { onRead(c.no) } label: {
                        DeskbookChapterRow(book: book, c: c, current: c.no == cur, marks: marks[c.no] ?? 0, branch: colors[c.no], rich: true).padding(.vertical, 11)
                    }
                    .buttonStyle(.plain)
                    .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
                }
            }
            .padding(.top, 6)
        }
        .padding(16)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
    }

    /// 章带:一章一格,颜色是它在脑图上的那一支;学过实色、读过一点半色、没读淡色;正在读的那一格下面一个点。
    private func chapterBand(_ pack: BookPack, colors: [Int: Color], current: Int?) -> some View {
        HStack(spacing: pack.chapters.count > 20 ? 2 : 3) {
            ForEach(pack.chapters) { c in
                let sec = Stats.shared.sec(c.src)
                let col = colors[c.no] ?? accent
                VStack(spacing: 3) {
                    RoundedRectangle(cornerRadius: 2).fill(col.opacity(Stats.shared.learned(c.src) ? 0.95 : sec > 0 ? 0.5 : 0.18)).frame(height: 7)
                    Circle().fill(c.no == current ? Ink.text.opacity(0.7) : .clear).frame(width: 4, height: 4)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("学过 \(Stats.shared.learnedCount(book.id)) \(book.unit)，共 \(pack.chapters.count) \(book.unit)")
    }

    /// 这本书的账:划线与批注(点开看全部)、用时、学完。
    private func studyStrip(_ pack: BookPack) -> some View {
        let hs = HighlightStore.shared.alive(book: book.id)
        let notes = hs.filter(\.hasNote).count
        let fs = Stats.shared.finishStats(book)
        let finished = FinishedStore.shared.isFinished(pack)
        let learned = Stats.shared.learnedCount(book.id)
        return HStack(alignment: .top, spacing: 10) {
            Button { if !hs.isEmpty { showMarks = true } } label: {
                statTile("划线", icon: "highlighter", value: "\(hs.count)", unit: "条",
                         sub: hs.isEmpty ? "长按正文划线" : notes > 0 ? "\(notes) 条批注 · 看全部" : "看全部", tappable: !hs.isEmpty)
            }
            .buttonStyle(.plain)
            .disabled(hs.isEmpty)
            let d = Fmt.durParts(fs.sec)
            statTile("用时", icon: "clock", value: d.map(\.0).joined(separator: " "), unit: d.last?.1 ?? "分",
                     sub: fs.days > 0 ? "\(fs.days) 天读过" : "还没开始", tappable: false, units: d)
            statTile("学完", icon: "checkmark.seal", value: finished ? "已" : "\(learned)", unit: finished ? "学完" : "/ \(pack.chapters.count)",
                     sub: finished ? (fs.to.map { Fmt.md($0) } ?? "") : "\(book.unit)学过", tappable: false, tint: finished ? Ink.cinnabar : nil)
        }
    }

    private func statTile(_ label: String, icon: String, value: String, unit: String, sub: String, tappable: Bool,
                          units: [(String, String)]? = nil, tint: Color? = nil) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 4) {
                Image(systemName: icon).font(Fonts.sys(10.5, weight: .bold))
                Text(label).font(Fonts.sys(11.5, weight: .semibold))
                if tappable { Spacer(minLength: 0); Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold)) }
            }
            .foregroundStyle(Ink.faint)
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                if let units {
                    ForEach(Array(units.enumerated()), id: \.offset) { _, u in
                        Text(u.0).font(Fonts.num(21, weight: .bold)).foregroundStyle(Ink.text)
                        Text(u.1).font(Fonts.sys(11.5, weight: .medium)).foregroundStyle(Ink.soft)
                    }
                } else {
                    Text(value).font(Fonts.num(21, weight: .bold)).foregroundStyle(tint ?? Ink.text)
                    Text(unit).font(Fonts.sys(11.5, weight: .medium)).foregroundStyle(tint ?? Ink.soft)
                }
            }
            .lineLimit(1).minimumScaleFactor(0.7)
            Text(sub).font(Fonts.sys(11.5)).foregroundStyle(Ink.faint).lineLimit(1).minimumScaleFactor(0.85)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .contentShape(RoundedRectangle(cornerRadius: 14))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(statSpoken(label, value: value, unit: unit, sub: sub, units: units))
    }

    private func statSpoken(_ label: String, value: String, unit: String, sub: String, units: [(String, String)]?) -> String {
        let amount: String
        if let units { amount = units.map { "\($0.0) \($0.1)" }.joined(separator: " ") } else { amount = "\(value) \(unit)" }
        return "\(label):\(amount),\(sub)"
    }

    @ViewBuilder private var aboutBlock: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let a = book.about {
                Text("关于这本书").font(Fonts.sys(12.5, weight: .bold)).kerning(1.5).foregroundStyle(Ink.faint)
                Text(a).font(Fonts.sys(15)).foregroundStyle(Ink.soft).lineSpacing(5).fixedSize(horizontal: false, vertical: true)
            }
            facts
        }
    }

    private var facts: some View {
        VStack(alignment: .leading, spacing: 6) {
            let chars = book.chars
            Text("\(book.chapters) \(book.unit) · \(chars >= 10000 ? Fmt.charsText(chars) : "\(chars) 字")" + (rec.map { " · \(ByteCountFormatter.string(fromByteCount: Int64($0.fileBytes), countStyle: .file))" } ?? ""))
            if let s = book.sourceLine { Text("来源：\(s)") }
            if let r = book.revision { Text("第 \(r) 版" + (rec.map { " · \(Fmt.ymd($0.installedAt))加入" } ?? "")) }
            if book.origin == .imported { Label("自己导入：只存在这台设备上，不上传", systemImage: "lock.iphone").labelStyle(.titleAndIcon) }
        }
        .font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
    }

    /// 宽屏两栏的目录收成一行「全部篇目 · N 章」,点开展开成平常的目录。
    @ViewBuilder private func foldedChapters(_ pack: BookPack) -> some View {
        if tocOpen {
            VStack(alignment: .trailing, spacing: 6) {
                Button { withAnimation(.easeOut(duration: 0.2)) { tocOpen = false } } label: {
                    Label("收起目录", systemImage: "chevron.up").font(Fonts.sys(13, weight: .medium)).foregroundStyle(Ink.soft)
                }
                .buttonStyle(.plain)
                chapters(pack)
            }
        } else {
            Button { withAnimation(.easeOut(duration: 0.2)) { tocOpen = true } } label: {
                HStack(spacing: 12) {
                    Image(systemName: "list.bullet").font(Fonts.sys(15, weight: .medium)).foregroundStyle(accent).frame(width: 22)
                    Text("全部篇目 · \(pack.chapters.count) \(book.unit)").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.down").font(Fonts.sys(12, weight: .bold)).foregroundStyle(Ink.faint)
                }
                .padding(.horizontal, 16).padding(.vertical, 14)
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
                .contentShape(RoundedRectangle(cornerRadius: 14))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("全部篇目，\(pack.chapters.count) \(book.unit)，已收起")
            .accessibilityHint("展开目录")
        }
    }

    private func chapters(_ pack: BookPack) -> some View {
        let marks = Dictionary(grouping: HighlightStore.shared.alive(book: book.id), by: \.no).mapValues(\.count)
        let cur = ProgressStore.shared.pos[book.id]?.ch
        let parts = homeParts(pack)
        return VStack(alignment: .leading, spacing: 0) {
            Text(book.isCollection ? "文章" : "目录").font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text).padding(.bottom, 8)
            ForEach(parts, id: \.self) { p in
                if !p.title.isEmpty {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.title).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.soft)
                        if let n = p.note, outline?.tocParts != nil { Text(n).font(Fonts.sys(12)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true) }
                    }
                    .padding(.top, 14).padding(.bottom, 4)
                    .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
                }
                ForEach(pack.chapters.filter { $0.no >= p.from && $0.no <= p.to }) { c in
                    Button { onRead(c.no) } label: { DeskbookChapterRow(book: book, c: c, current: c.no == cur, marks: marks[c.no] ?? 0).padding(.vertical, 11) }
                        .buttonStyle(.plain)
                        .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
                }
            }
        }
        .padding(16)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
    }

    private var actions: some View {
        VStack(spacing: 0) {
            if DeskbookStore.shared.packageURL(book.id) != nil {
                actionRow("分享书包", "原样的 .deskbook，别人导进自己的书桌", icon: "square.and.arrow.up") { Share.package(book) }
                Divider().overlay(Ink.line)
            }
            actionRow("导出划线与批注", "Markdown，原文、译文、文章三层都在", icon: "doc.plaintext") { Share.markdown(book) }
            // 删书只对书包(书房的、自己导入的):官方典籍走 DeskbookStore.remove 是空操作,收起走「在书桌上」的菜单
            if book.isDeskbook {
                Divider().overlay(Ink.line)
                actionRow("从这台设备上删掉", book.origin == .shelf ? "书房里那份不动" : "要再读得重新导入", icon: "trash", tint: Ink.cinnabar) { askRemove = true }
            }
        }
        .padding(.horizontal, 16)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
    }

    private func actionRow(_ title: String, _ sub: String, icon: String, tint: Color = Ink.text, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).font(Fonts.sys(16, weight: .medium)).foregroundStyle(tint == Ink.text ? Ink.soft : tint).frame(width: 22)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(Fonts.sys(15, weight: .medium)).foregroundStyle(tint)
                    Text(sub).font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                }
                Spacer(minLength: 0)
            }
            .padding(.vertical, 13)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

// MARK: 分享 · 导出

enum Share {
    /// 用系统的分享菜单(iPad 上从屏幕中间弹出)。
    @MainActor static func present(_ items: [Any]) {
        guard let top = UIApplication.topViewController() else { return }
        let vc = UIActivityViewController(activityItems: items, applicationActivities: nil)
        if let pop = vc.popoverPresentationController {
            pop.sourceView = top.view
            pop.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 1, height: 1)
            pop.permittedArrowDirections = []
        }
        top.present(vc, animated: true)
    }

    static func safeName(_ s: String) -> String {
        String(s.map { "/\\:?*\"<>|".contains($0) ? "-" : $0 }.prefix(80))
    }

    /// 临时目录里的一个导出文件。
    static func tmp(_ name: String) -> URL {
        let d = FileManager.default.temporaryDirectory.appendingPathComponent("export-\(UUID().uuidString.prefix(8))", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d.appendingPathComponent(name)
    }

    /// 原样的书包(用书名做文件名;同一卷上先试硬链接,不白占一份空间)。
    @MainActor static func package(_ b: BookInfo) {
        guard let src = DeskbookStore.shared.packageURL(b.id) else { return }
        let to = tmp(safeName(b.title) + ".deskbook")
        if (try? FileManager.default.linkItem(at: src, to: to)) == nil { try? FileManager.default.copyItem(at: src, to: to) }
        present([to])
    }

    @MainActor static func markdown(_ b: BookInfo) {
        let to = tmp(safeName(b.title) + " · 划线与批注.md")
        try? MarkdownExport.make(b).write(to: to, atomically: true, encoding: .utf8)
        present([to])
    }
}

/// 一本书的划线与批注 → Markdown:按章,章内原文、译文、文章(白话 / 深读)三层分开,批注跟在划线下面。
enum MarkdownExport {
    @MainActor static func make(_ b: BookInfo) -> String {
        let pack = Library.shared.pack(b)
        let hs = HighlightStore.shared.alive(book: b.id)
        var out = "# 《\(b.title)》划线与批注\n\n"
        out += "\(Fmt.ymd(Date()))导出 · \(hs.count) 条划线 · \(hs.filter(\.hasNote).count) 条批注\n\n"
        if hs.isEmpty { out += "这本书还没有划线。\n"; return out }
        let layers: [(String, String)] = [("o", "原文"), ("t", "译文"), ("b", b.isArticleBook ? "正文" : b.deepLabel)]
        for (no, rows) in Dictionary(grouping: hs, by: \.no).sorted(by: { $0.key < $1.key }) {
            let c = pack?.chapter(no)
            let head = c.map { b.isCollection ? $0.title : BookSearch.chapterLabel($0, unit: b.unit) } ?? "第 \(no) \(b.unit)"
            out += "## \(head)\n\n"
            for (k, name) in layers {
                let r = rows.filter { k == "b" ? $0.isBaihua : $0.layer == k }.sorted { ($0.seg, $0.start) < ($1.seg, $1.start) }
                guard !r.isEmpty else { continue }
                if !b.isArticleBook { out += "### \(name)\n\n" }
                for h in r {
                    out += h.text.split(separator: "\n", omittingEmptySubsequences: false).map { "> " + $0 }.joined(separator: "\n") + "\n\n"
                    if let n = h.note, h.hasNote { out += n + "\n\n" }
                }
            }
        }
        return out
    }
}

extension UIApplication {
    /// 最上面那一层正在显示的控制器(从哪儿都能弹出导入卡片、分享菜单)。
    static func topViewController() -> UIViewController? {
        let scene = shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive } ?? shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        var vc = scene?.windows.first { $0.isKeyWindow }?.rootViewController ?? scene?.windows.first?.rootViewController
        while let p = vc?.presentedViewController, !p.isBeingDismissed { vc = p }
        return vc
    }
}

// MARK: 书首页的弹出方式

extension View {
    /// 书的首页:手机上是页卡(sheet);iPad 上铺满全屏——页卡在 iPad 上只有七百来点宽,
    /// 观书类书的两栏中枢(左总纲、右分章,≥ 1000 点才出)在页卡里永远出不来。
    func bookHome<C: View>(item: Binding<BookInfo?>, @ViewBuilder content: @escaping (BookInfo) -> C) -> some View {
        modifier(BookHomePresenter(item: item, page: content))
    }
}

private struct BookHomePresenter<C: View>: ViewModifier {
    @Binding var item: BookInfo?
    let page: (BookInfo) -> C
    func body(content: Content) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            content.fullScreenCover(item: $item, content: page)
        } else {
            content.sheet(item: $item, content: page)
        }
    }
}

/// iPad 上书首页是全屏,没有页卡那一下往下拉:补上「滚到顶下拉收起」。手机上是页卡,不挂(免得与页卡自己的下拉打架)。
private struct PadPullClose: ViewModifier {
    @Binding var pull: CGFloat
    let close: () -> Void
    func body(content: Content) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad { content.pullToClose($pull, onClose: close) } else { content }
    }
}
