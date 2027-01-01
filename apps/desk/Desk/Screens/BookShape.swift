import SwiftUI

/// 书首页的「这本书的形」(读法包 outline;规格 docs/desk-reading-spec.md §2 C、§5.1b)。
/// 一本书可以有几张结构图(outline 是数组):第一张是主图,其余依次排在下面,各带自己的题与交代。
/// 伪书(kind == forgery)在结构图前面先排「凭什么说它是伪书」「五部同一个模子」两组(ForgeryShapeGroups)。
struct BookShapeCard: View {
    /// stack:块竖着排(iPad、宽处);carousel:手机上一块一屏、横着滑(规格「手机上是一张可横向滑的卡」)
    enum Style { case stack, carousel }
    let book: BookInfo
    let pack: BookPack
    let outlines: [StudyPack.Outline]
    var style: Style = .stack
    let open: (Int) -> Void
    /// 跳到一处(chain 的环与「解」、只写了 at 的节点);nil = 按章进(open)。
    var openAt: ((StudyPack.Loc) -> Void)? = nil
    let showCard: (String) -> Void

    private var accent: Color { book.theme.accentColor }
    private var study: StudyPack? { StudyStore.pack(book.id) }

    var body: some View {
        let shown = outlines.filter { $0.kindValue != nil }
        VStack(alignment: .leading, spacing: 14) {
            head(shown.first)
            if let s = study, s.isForgery { ForgeryShapeGroups(study: s, accent: accent, showCard: showCard).padding(.bottom, 4) }
            ForEach(Array(shown.enumerated()), id: \.offset) { i, o in
                if i > 0 || study?.isForgery == true {
                    // 第二张起(伪书的主图也是:前面隔着证据两组)各带自己的题与交代
                    Rectangle().fill(accent.opacity(0.15)).frame(height: 1).padding(.top, 6)
                    OutlineTitle(book: book, outline: o, motto: study?.isForgery == true)
                }
                OutlineBody(book: book, pack: pack, outline: o, style: style, open: open, openAt: openAt, showCard: showCard)
            }
        }
        .padding(16)
        .background(accent.opacity(0.045), in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(accent.opacity(0.13), lineWidth: 1))
    }

    // MARK: 头:这本书的形 · 题 · 一句交代

    /// 主图的题与交代排在头里(伪书的主图排在证据两组之后,头里只留「这本书的形」一行)。
    private func head(_ first: StudyPack.Outline?) -> some View {
        let n = pack.chapters.count
        let learned = Stats.shared.learnedCount(book.id)
        return VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("这本书的形").font(Fonts.sys(12, weight: .bold)).kerning(2).foregroundStyle(accent)
                Spacer(minLength: 0)
                Text("学过 \(learned) / \(n)").font(Fonts.num(12.5, weight: .semibold)).foregroundStyle(Ink.soft)
            }
            if let first, study?.isForgery != true { OutlineTitle(book: book, outline: first, motto: false, inHead: true) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

/// 一张结构图的题与一句交代。motto:伪书——交代与常驻那一句相同的不再重写一遍。
private struct OutlineTitle: View {
    let book: BookInfo
    let outline: StudyPack.Outline
    var motto: Bool
    var inHead = false
    var body: some View {
        let same = { (a: String) in a.filter { !"，,。. ".contains($0) } == ForgeryText.motto.filter { !"，,。. ".contains($0) } }
        let note = outline.note.flatMap { n in n.isEmpty || (motto && same(n)) ? nil : n }
        let v = VStack(alignment: .leading, spacing: 6) {
            Text(outline.title ?? "全书怎么组成").font(Fonts.song(21, bold: true)).foregroundStyle(Ink.text)
                .fixedSize(horizontal: false, vertical: true)
            // 「通行的一种分法,不是原书所分」这类交代必须看得见:不收、不截
            if let note {
                HStack(alignment: .top, spacing: 8) {
                    RoundedRectangle(cornerRadius: 1.5).fill(book.theme.accent2Color.opacity(0.7)).frame(width: 3)
                    Text(note).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft).lineSpacing(3)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 2)
            }
        }
        if inHead { v } else { v.accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader) }
    }
}

/// 一张结构图的身子:tree 分块的图(一块一组,块里列篇 / 章),grid 方阵(六十四卦),matrix 行 × 列的表,list 带筛选的清单,
/// chain 一条链(手机竖排、iPad 横排)。每一格都带这一章的学习小印(ChapterMark),结构图同时就是进度图。
/// 点块 / 格进章(只写了 at 的落到那一段);带 card 的长按或点「i」出说明卡。
private struct OutlineBody: View {
    typealias Style = BookShapeCard.Style
    let book: BookInfo
    let pack: BookPack
    let outline: StudyPack.Outline
    var style: Style = .stack
    let open: (Int) -> Void
    var openAt: ((StudyPack.Loc) -> Void)?
    let showCard: (String) -> Void

    /// 收起的块(默认全开)、已「展开全部」的块,都按顶层下标记
    @State private var closed: Set<Int> = []
    @State private var full: Set<Int> = []
    @State private var listGroup: Int?
    @State private var listQuery = ""

    private var accent: Color { book.theme.accentColor }
    private var nodes: [StudyPack.Node] { outline.nodes ?? [] }
    private var current: Int? { ProgressStore.shared.pos[book.id]?.ch }
    /// 子节点多于这个数才收成「前几个 + 展开全部」(道德经一部四十来章;孙子一组两三篇不收)
    private static let foldOver = 12
    private static let preview = 6

    var body: some View {
        switch outline.kindValue {
        case .tree: tree
        case .grid: grid
        case .matrix: matrix
        case .list: list
        case .chain: ChainView(book: book, pack: pack, outline: outline, horizontal: style == .stack, openAt: openAt ?? { open($0.ch) }, showCard: showCard)
        case nil: EmptyView()
        }
    }

    /// 点一个节点:只写了 at 的(大学、中庸一章到底)落到那一段;其余按章进。
    private func go(_ n: StudyPack.Node) {
        if n.from == nil, let at = n.at, let openAt { openAt(at); return }
        if let t = n.target { open(t) }
    }
    /// 一章到底的书(大学、中庸):块上的「第一篇」与一章一格的进度带都没有意思,不出。
    private var single: Bool { pack.chapters.count <= 1 }

    // MARK: tree

    @ViewBuilder private var tree: some View {
        let items = Array(nodes.enumerated())
        if style == .carousel {
            ScrollView(.horizontal) {
                LazyHStack(alignment: .top, spacing: 12) {
                    ForEach(items, id: \.offset) { i, n in
                        block(i, n).containerRelativeFrame(.horizontal) { w, _ in w * 0.86 }
                    }
                }
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.viewAligned)
            .scrollIndicators(.hidden)
        } else {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(items, id: \.offset) { i, n in block(i, n) }
            }
        }
    }

    private func block(_ i: Int, _ n: StudyPack.Node) -> some View {
        let kids = n.children ?? []
        let isOpen = !closed.contains(i) && !kids.isEmpty
        let showAll = full.contains(i) || kids.count <= Self.foldOver
        let shown = showAll ? kids : Array(kids.prefix(Self.preview))
        return VStack(alignment: .leading, spacing: 0) {
            blockHead(i, n, isOpen: isOpen)
            if isOpen {
                VStack(spacing: 0) {
                    ForEach(Array(shown.enumerated()), id: \.offset) { _, c in
                        Rectangle().fill(Ink.line).frame(height: 0.5)
                        childRow(c)
                    }
                    if kids.count > Self.foldOver {
                        Rectangle().fill(Ink.line).frame(height: 0.5)
                        Button {
                            withAnimation(.easeInOut(duration: 0.25)) { if showAll { full.remove(i) } else { full.insert(i) } }
                        } label: {
                            HStack(spacing: 6) {
                                Text(showAll ? "收起" : "展开全部 \(kids.count) \(book.unit)").font(Fonts.sys(13.5, weight: .semibold))
                                Image(systemName: showAll ? "chevron.up" : "chevron.down").font(Fonts.sys(10, weight: .bold))
                            }
                            .foregroundStyle(accent)
                            .frame(maxWidth: .infinity).padding(.vertical, 11)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(showAll ? "收起，只看前 \(Self.preview) \(book.unit)" : "展开全部 \(kids.count) \(book.unit)")
                    }
                }
                .padding(.horizontal, 14)
            }
        }
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Ink.line, lineWidth: 0.5))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    /// 块头:组名、范围、一句 note、这一组每章一格的进度带。点它收起 / 展开(没有子节点的块直接进章)。
    private func blockHead(_ i: Int, _ n: StudyPack.Node, isOpen: Bool) -> some View {
        let kids = n.children ?? []
        let span = n.span
        let chs = span.map { s in pack.chapters.filter { s.contains($0.no) } } ?? []
        let learned = chs.filter { Stats.shared.learned($0.src) }.count
        return HStack(alignment: .top, spacing: 8) {
            Button {
                if kids.isEmpty { go(n) }
                else { withAnimation(.easeInOut(duration: 0.25)) { if closed.contains(i) { closed.remove(i) } else { closed.insert(i) } } }
            } label: {
                HStack(alignment: .top, spacing: 10) {
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(n.title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                            if let span, !single { Text(rangeText(span)).font(Fonts.sys(12)).foregroundStyle(Ink.faint) }
                        }
                        if let note = n.note, !note.isEmpty {
                            Text(note).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft).lineSpacing(2)
                                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        }
                        if !chs.isEmpty, !single {
                            HStack(spacing: 8) {
                                band(chs)
                                Text("\(learned)/\(chs.count)").font(Fonts.num(11.5, weight: .semibold))
                                    .foregroundStyle(learned == chs.count ? accent : Ink.faint)
                            }
                            .padding(.top, 3)
                        }
                    }
                    Spacer(minLength: 4)
                    Image(systemName: kids.isEmpty ? "arrow.right" : isOpen ? "chevron.up" : "chevron.down")
                        .font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint).padding(.top, 5)
                }
                .padding(.leading, 14).padding(.vertical, 13).padding(.trailing, n.card == nil ? 14 : 0)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .contextMenu { cardMenu(n) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(blockSpoken(n, span: single ? nil : span, learned: learned, total: single ? 0 : chs.count))
            .accessibilityValue(kids.isEmpty ? "" : isOpen ? "已展开" : "已收起")
            .accessibilityHint(kids.isEmpty ? "进这一\(book.unit)" : isOpen ? "点一下收起" : "点一下展开")
            .accessibilityAddTraits(.isButton)
            .modifier(CardAction(card: n.card, show: showCard))
            if let card = n.card { infoButton(card, name: n.title).padding(.top, 8).padding(.trailing, 6) }
        }
        .background(accent.opacity(0.06))
    }

    /// 这一组每章一格:学过实色、读过一点半色、没读淡色;正在读的那一格描深。
    private func band(_ chs: [Chapter]) -> some View {
        // 画在 Canvas 里、宽度由外面给:一组上百章(宋词「北宋」129 首)时,一格一个 shape 的 HStack 光格间距就占去两百来点,
        // 手机横滑卡片里撑破卡宽,整块往左溢出、头一截被裁掉。格宽封顶 22 点(章少的不拉满),格多时间距随之收窄。
        let levels: [(Double, Bool)] = chs.map { c in
            (Stats.shared.learned(c.src) ? 0.9 : Stats.shared.sec(c.src) > 0 ? 0.45 : 0.14, c.no == current)
        }
        let tint = accent
        return Canvas { ctx, size in
            let n = CGFloat(levels.count)
            guard n > 0 else { return }
            let gap: CGFloat = min(levels.count > 24 ? 1.5 : 2.5, size.width / n * 0.3)
            let w = min(22, max(0.5, (size.width - gap * (n - 1)) / n))
            for (i, l) in levels.enumerated() {
                let h: CGFloat = l.1 ? 7 : 5
                let r = CGRect(x: CGFloat(i) * (w + gap), y: (size.height - h) / 2, width: w, height: h)
                ctx.fill(Path(roundedRect: r, cornerRadius: min(1.5, w / 2)), with: .color(tint.opacity(l.0)))
            }
        }
        .frame(maxWidth: CGFloat(chs.count) * 24.5, minHeight: 7, maxHeight: 7)
        .accessibilityHidden(true)
    }

    private func childRow(_ c: StudyPack.Node) -> some View {
        let no = c.target
        let ch = no.flatMap { pack.chapter($0) }
        let sec = ch.map { Stats.shared.sec($0.src) } ?? 0
        let goal = ch.map { Stats.shared.learnedSec($0.src) } ?? Stats.learnedCap
        let learned = ch.map { Stats.shared.learned($0.src) } ?? false
        let isCur = no != nil && no == current && !single      // 一章到底的书,每个节点都在第一章:不标「正在读」
        return HStack(alignment: .top, spacing: 8) {
            Button { go(c) } label: {
                HStack(alignment: .top, spacing: 10) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(c.title).font(Fonts.song(16, bold: isCur)).foregroundStyle(Ink.text)
                            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        if let note = c.note, !note.isEmpty {
                            Text(note).font(Fonts.sys(12.5)).foregroundStyle(Ink.soft).lineLimit(3)
                                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        }
                        if isCur { Text("正在读").font(Fonts.sys(11, weight: .semibold)).foregroundStyle(accent) }
                    }
                    Spacer(minLength: 4)
                    ChapterMark(sec: sec, goal: goal, learned: learned, color: accent).padding(.top, 1)
                }
                .padding(.vertical, 10)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .contextMenu { cardMenu(c) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(childSpoken(c, sec: sec, learned: learned, current: isCur))
            .accessibilityAddTraits(.isButton)
            .modifier(CardAction(card: c.card, show: showCard))
            if let card = c.card { infoButton(card, name: c.title).padding(.top, 6) }
        }
        .background(alignment: .leading) { if isCur { Rectangle().fill(accent).frame(width: 3).padding(.vertical, 8).offset(x: -14) } }
    }

    // MARK: grid(周易方阵:一格一卦;有子节点的按组分块)

    @ViewBuilder private var grid: some View {
        let groups: [(title: String?, note: String?, cells: [StudyPack.Node])] =
            nodes.contains { !($0.children ?? []).isEmpty } ? nodes.map { ($0.title, $0.note, $0.children ?? []) } : [(nil, nil, nodes)]
        VStack(alignment: .leading, spacing: 14) {
            ForEach(Array(groups.enumerated()), id: \.offset) { _, g in
                VStack(alignment: .leading, spacing: 8) {
                    if let t = g.title {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(t).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                            if let n = g.note { Text(n).font(Fonts.sys(12.5)).foregroundStyle(Ink.faint).lineLimit(2) }
                        }
                        .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
                    }
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 62, maximum: 86), spacing: 7)], spacing: 7) {
                        ForEach(Array(g.cells.enumerated()), id: \.offset) { _, n in gridCell(n) }
                    }
                }
            }
        }
    }

    private func gridCell(_ n: StudyPack.Node) -> some View {
        let no = n.target
        let ch = no.flatMap { pack.chapter($0) }
        let sec = ch.map { Stats.shared.sec($0.src) } ?? 0
        let learned = ch.map { Stats.shared.learned($0.src) } ?? false
        let isCur = no != nil && no == current
        let gua = ch?.gua
        return Button { if let no { open(no) } } label: {
            VStack(spacing: 4) {
                if let g = gua {
                    Image(uiImage: Hexagram.image(binary: g.binary, size: CGSize(width: 28, height: 24), color: .black))
                        .renderingMode(.template).foregroundStyle(isCur ? accent : Ink.text.opacity(learned ? 0.85 : 0.6))
                }
                Text(n.title).font(Fonts.song(gua == nil ? 14 : 15, bold: isCur)).foregroundStyle(Ink.text)
                    .lineLimit(2).minimumScaleFactor(0.8).multilineTextAlignment(.center)
                if let no, gua != nil { Text(Numerals.chinese(no)).font(Fonts.num(9.5, weight: .medium)).foregroundStyle(Ink.faint) }
            }
            .frame(maxWidth: .infinity, minHeight: gua == nil ? 46 : 0).padding(.vertical, 8).padding(.horizontal, 3)
            .background(isCur ? accent.opacity(0.12) : learned ? accent.opacity(0.06) : Ink.card, in: RoundedRectangle(cornerRadius: 11))
            .overlay(RoundedRectangle(cornerRadius: 11).stroke(isCur ? accent : Ink.line, lineWidth: isCur ? 1.5 : 0.5))
            .overlay(alignment: .topTrailing) {
                if learned {
                    Image(systemName: "checkmark").font(Fonts.sys(6.5, weight: .heavy)).foregroundStyle(.white)
                        .frame(width: 12, height: 12).background(accent, in: RoundedRectangle(cornerRadius: 3)).padding(4)
                } else if sec > 0 {
                    Circle().stroke(accent.opacity(0.7), lineWidth: 1.2).frame(width: 7, height: 7).padding(5)
                }
            }
        }
        .buttonStyle(.plain)
        .contextMenu { cardMenu(n) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(childSpoken(n, sec: sec, learned: learned, current: isCur, prefix: gua.map { _ in no.map { "第\(Numerals.chinese($0))卦，" } ?? "" } ?? ""))
        .accessibilityAddTraits(.isButton)
        .modifier(CardAction(card: n.card, show: showCard))
    }

    // MARK: matrix(行 × 列;行名一栏钉在左边,表身横着滑;行多的按行分屏)

    /// 格子的尺寸:小表(孝经五等之孝 5 × 3、本草三品 × 六部)每格放得下一句原文;大表(穷通 10 × 12、三命 60 × 12)格内只是两三个字的短题,
    /// 格子收小,一屏多看几列。
    private struct MatrixMetrics {
        var rowHeadW: CGFloat, cellW: CGFloat, cellH: CGFloat, colHeadH: CGFloat, gap: CGFloat, font: CGFloat
        static let roomy = MatrixMetrics(rowHeadW: 86, cellW: 124, cellH: 94, colHeadH: 30, gap: 6, font: 14.5)
        static let compact = MatrixMetrics(rowHeadW: 50, cellW: 58, cellH: 40, colHeadH: 28, gap: 4, font: 13)
        /// 系统字号放大时格子跟着字长(k = 网格件的放大倍数,默认档为 1、尺寸不变)
        func grown(_ k: CGFloat) -> MatrixMetrics {
            k == 1 ? self : MatrixMetrics(rowHeadW: rowHeadW * k, cellW: cellW * k, cellH: cellH * k, colHeadH: colHeadH * k, gap: gap, font: font)
        }
    }
    @State private var matrixPage = 0
    @State private var matrixAvail: CGFloat = 0

    @ViewBuilder private var matrix: some View {
        let rows = outline.rows ?? [], cols = outline.cols ?? []
        let big = MatrixPaging.isLarge(rows: rows.count, cols: cols.count)
        let m = (big ? MatrixMetrics.compact : .roomy).grown(Fonts.gridFactor())
        let pages = MatrixPaging.pages(rows: rows.count)
        let page = pages.indices.contains(matrixPage) ? matrixPage : 0
        let shown = pages.isEmpty ? [] : Array(rows[pages[page]])
        VStack(alignment: .leading, spacing: 10) {
            if pages.count > 1 { matrixPager(rows, pages: pages, page: page) }
            HStack(alignment: .top, spacing: m.gap) {
                // 行名一栏钉在左边(不随表身横滑);列名一行在表身顶上,与格子同滑
                VStack(alignment: .leading, spacing: m.gap) {
                    Color.clear.frame(width: m.rowHeadW, height: m.colHeadH)
                    ForEach(shown, id: \.key) { r in
                        Text(r.title).font(Fonts.song(big ? 14 : 15, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                            .lineLimit(2).minimumScaleFactor(0.7)
                            .frame(width: m.rowHeadW, height: m.cellH, alignment: .leading)
                            .accessibilityAddTraits(.isHeader)
                    }
                }
                ScrollView(.horizontal) {
                    VStack(alignment: .leading, spacing: m.gap) {
                        HStack(spacing: m.gap) {
                            ForEach(cols, id: \.key) { c in
                                Text(c.title).font(Fonts.sys(big ? 12 : 12.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                                    .lineLimit(1).minimumScaleFactor(0.7)
                                    .frame(width: m.cellW, height: m.colHeadH)
                                    .background(accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                                    .accessibilityAddTraits(.isHeader)
                            }
                        }
                        ForEach(shown, id: \.key) { r in
                            HStack(spacing: m.gap) {
                                ForEach(cols, id: \.key) { c in matrixCell(r, c, m: m, big: big) }
                            }
                        }
                    }
                }
                .scrollIndicators(.visible)
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { matrixAvail = $0 }
            }
            .id(page)
            // 小表(本草三品 × 六部)格子大,宽度放不下全部列时也提一句——不然最后一列恰好贴边,看不出右边还有三部
            let need = CGFloat(cols.count) * (m.cellW + m.gap) - m.gap
            if big || (matrixAvail > 0 && need > matrixAvail + 1) {
                Text("左右滑看其余各列 · 点一格进原文那一处").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
        }
    }

    /// 行多的表按行分屏:一排小签「甲子–癸酉」,点了换屏(三命通会六十日一屏一旬)。
    private func matrixPager(_ rows: [StudyPack.Axis], pages: [Range<Int>], page: Int) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 6) {
                ForEach(Array(pages.enumerated()), id: \.offset) { i, r in
                    let label = MatrixPaging.label(rows.map(\.title), r)
                    chip(label, on: i == page) { withAnimation(.easeOut(duration: 0.2)) { matrixPage = i } }
                        .accessibilityLabel("第 \(i + 1) 屏，\(label)")
                }
            }
        }
        .scrollIndicators(.hidden)
    }

    @ViewBuilder private func matrixCell(_ r: StudyPack.Axis, _ c: StudyPack.Axis, m: MatrixMetrics, big: Bool) -> some View {
        if let cell = outline.cell(row: r.key, col: c.key) {
            let ch = pack.chapter(cell.at.ch)
            let sec = ch.map { Stats.shared.sec($0.src) } ?? 0
            let cellLearned = ch.map { Stats.shared.learned($0.src) } ?? false
            let title = cell.title ?? ch?.title ?? ""
            Button { goCell(cell) } label: {
                VStack(alignment: big ? .center : .leading, spacing: 3) {
                    // 大表格名去掉行键后若与列名一样(三命「甲子日子时」→「子时」),格里再写一遍只是重复表头:画一个淡的去向箭头
                    let shown = big ? MatrixPaging.short(title, row: r.key) : title
                    if big && shown == c.title {
                        Image(systemName: "arrow.up.right").font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                    } else {
                        Text(shown).font(Fonts.song(m.font, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                            .lineLimit(big ? 2 : 3).minimumScaleFactor(big ? 0.75 : 1).multilineTextAlignment(big ? .center : .leading)
                    }
                    if !big { Spacer(minLength: 0) }
                    if !big {
                        HStack(spacing: 4) {
                            if let n = cell.n { Text("\(n)").font(Fonts.num(11, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.faint) }
                            Spacer(minLength: 0)
                            ChapterMark(sec: sec, goal: ch.map { Stats.shared.learnedSec($0.src) } ?? Stats.learnedCap, learned: cellLearned, color: accent).scaleEffect(0.8)
                        }
                    }
                }
                .padding(big ? 6 : 8)
                .frame(width: m.cellW, height: m.cellH, alignment: big ? .center : .topLeading)
                .background(Ink.card, in: RoundedRectangle(cornerRadius: big ? 8 : 10))
                .overlay(RoundedRectangle(cornerRadius: big ? 8 : 10).stroke(Ink.line, lineWidth: 0.5))
                // 大表格子小,学习小印放不下:读过的那一格右上角一个小点
                .overlay(alignment: .topTrailing) {
                    if big, sec > 0 { Circle().fill(accent.opacity(cellLearned ? 0.9 : 0.4)).frame(width: 5, height: 5).padding(4) }
                }
                .contentShape(RoundedRectangle(cornerRadius: 10))
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(r.title) · \(c.title):\(title)" + (cell.n.map { ",\($0)" } ?? "") + "," + status(sec, learned: cellLearned))
            .accessibilityAddTraits(.isButton)
        } else {
            // 空格(原文里没有这一格):一个淡淡的「—」,不可点
            RoundedRectangle(cornerRadius: big ? 8 : 10).stroke(Ink.line, style: StrokeStyle(lineWidth: 0.8, dash: [3, 3]))
                .frame(width: m.cellW, height: m.cellH)
                .overlay { Text("—").font(Fonts.sys(15, grow: Fonts.growGrid)).foregroundStyle(Ink.faint.opacity(0.7)) }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(r.title) · \(c.title)：空")
        }
    }

    /// 点一格:落点带段的(穷通调候、三命日时、孝经)落到那一段;只到章的进章。
    private func goCell(_ cell: StudyPack.Cell) {
        if cell.at.seg != nil, let openAt { openAt(cell.at); return }
        open(cell.at.ch)
    }

    // MARK: list(清单;顶层有子节点的按顶层分组筛,另可按字筛)

    @ViewBuilder private var list: some View {
        let grouped = nodes.contains { !($0.children ?? []).isEmpty }
        let all: [(g: Int, n: StudyPack.Node)] = grouped
            // 顶层里没有子节点的那几条(序、流通……)自成一组的一行,不然「全部」里漏掉、它的筛签是「0」点了是空的
            ? nodes.enumerated().flatMap { i, n in (n.children ?? []).isEmpty ? [(i, n)] : (n.children ?? []).map { (i, $0) } }
            : nodes.map { (0, $0) }
        let q = listQuery.trimmingCharacters(in: .whitespaces)
        let rows = all.filter { (listGroup == nil || $0.g == listGroup) && (q.isEmpty || $0.n.title.contains(q) || ($0.n.note ?? "").contains(q)) }
        VStack(alignment: .leading, spacing: 10) {
            if grouped {
                ScrollView(.horizontal) {
                    HStack(spacing: 6) {
                        chip("全部 \(all.count)", on: listGroup == nil) { listGroup = nil }
                        ForEach(Array(nodes.enumerated()), id: \.offset) { i, n in
                            chip("\(n.title) \(max(1, (n.children ?? []).count))", on: listGroup == i) { listGroup = i }
                        }
                    }
                }
                .scrollIndicators(.hidden)
            }
            if all.count > 12 {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").font(Fonts.sys(13, weight: .medium)).foregroundStyle(Ink.faint)
                    TextField("按字筛", text: $listQuery).font(Fonts.sys(15)).autocorrectionDisabled()
                }
                .padding(.horizontal, 12).padding(.vertical, 8)
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 11))
                .overlay(RoundedRectangle(cornerRadius: 11).stroke(Ink.line, lineWidth: 0.5))
            }
            VStack(spacing: 0) {
                ForEach(Array(rows.enumerated()), id: \.offset) { k, r in
                    if k > 0 { Rectangle().fill(Ink.line).frame(height: 0.5) }
                    childRow(r.n)
                }
                if rows.isEmpty {
                    Text("没有合这个条件的").font(Fonts.sys(14)).foregroundStyle(Ink.faint).frame(maxWidth: .infinity).padding(.vertical, 20)
                }
            }
            .padding(.horizontal, 14)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 16))
        }
    }

    private func chip(_ s: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(s).font(Fonts.sys(13, weight: .semibold)).foregroundStyle(on ? .white : accent)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(on ? accent : accent.opacity(0.1), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: 说明卡入口

    @ViewBuilder private func cardMenu(_ n: StudyPack.Node) -> some View {
        if let c = n.card { Button { showCard(c) } label: { Label("看「\(n.title)」的说明", systemImage: "info.circle") } }
        if n.target != nil { Button { go(n) } label: { Label("从这里读起", systemImage: "book") } }
    }

    private func infoButton(_ card: String, name: String) -> some View {
        Button { showCard(card) } label: {
            Image(systemName: "info.circle").font(Fonts.sys(16, weight: .medium)).foregroundStyle(accent)
                .frame(width: 36, height: 36).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("「\(name)」的说明卡")
    }

    // MARK: 文字

    /// 「第一至三篇」;周易一类以卦计的用卦名(「乾至离」)。
    private func rangeText(_ s: ClosedRange<Int>) -> String {
        let lo = s.lowerBound, hi = s.upperBound
        if let a = pack.chapter(lo)?.gua { return lo == hi ? a.name : "\(a.name)至\(pack.chapter(hi)?.gua?.name ?? "") · \(s.count) 卦" }
        return lo == hi ? "第\(Numerals.chinese(lo))\(book.unit)" : "第\(Numerals.chinese(lo))至\(Numerals.chinese(hi))\(book.unit)"
    }

    private func status(_ sec: Int, learned: Bool) -> String { learned ? "学过" : sec > 0 ? "读到一半" : "还没读" }

    private func blockSpoken(_ n: StudyPack.Node, span: ClosedRange<Int>?, learned: Int, total: Int) -> String {
        var s = n.title
        if let span { s += "," + rangeText(span) }
        if let note = n.note, !note.isEmpty { s += "。" + note }
        if total > 0 { s += "。学过 \(learned) / \(total)" }
        return s
    }

    private func childSpoken(_ n: StudyPack.Node, sec: Int, learned: Bool, current: Bool, prefix: String = "") -> String {
        var s = prefix + n.title
        if let note = n.note, !note.isEmpty { s += "。" + note }
        s += "。" + status(sec, learned: learned)
        if current { s += ",正在读" }
        return s
    }
}

/// 有说明卡的块 / 格:读屏多一个「说明卡」动作(长按在读屏下不顺手)。
private struct CardAction: ViewModifier {
    let card: String?
    let show: (String) -> Void
    func body(content: Content) -> some View {
        if let card { content.accessibilityAction(named: "说明卡") { show(card) } } else { content }
    }
}

// MARK: chain(一条链:大学八条目、中庸诚的梯子……)

/// 一条链:手机上竖排、iPad 横排;每环一个圆点 + 题 + 底下一句原文,环与环之间一条线。点一环跳到经文里说它的那一处,
/// 有 gloss 的环右边一个小「解」字,点了去后文解它的那一段(可跨书)。读到哪一环亮哪一环(按阅读进度,见 Outline.chainLit)。
private struct ChainView: View {
    let book: BookInfo
    let pack: BookPack
    let outline: StudyPack.Outline
    let horizontal: Bool
    let openAt: (StudyPack.Loc) -> Void
    let showCard: (String) -> Void
    private var accent: Color { book.theme.accentColor }
    private var nodes: [StudyPack.Node] { outline.nodes ?? [] }
    /// 横排时链的可见宽与整条宽:放不下(iPad 卡宽里只露四环,第五环被卡边切掉)就在下面提一句可以左右滑
    @State private var chainAvail: CGFloat = 0
    @State private var chainNeed: CGFloat = 0

    /// 读到哪一环:进度所在的章段 + 页首在段里的偏移(本机记的,见 ReadOffset)。
    private var lit: Int? {
        guard let p = ProgressStore.shared.pos[book.id] else { return nil }
        let off = ReadOffset.get(book.id, ch: p.ch, seg: p.seg)
        return outline.chainLit(ch: p.ch, seg: p.seg, off: off) { c, s in pack.chapter(c)?.text(seg: s, layer: "o") }
    }

    var body: some View {
        let lit = lit
        if horizontal {
            VStack(alignment: .leading, spacing: 6) {
                ScrollViewReader { proxy in
                    ScrollView(.horizontal) {
                        HStack(alignment: .top, spacing: 0) {
                            ForEach(Array(nodes.enumerated()), id: \.offset) { i, n in hRing(i, n, lit: i == lit).id(i) }
                        }
                        .padding(.vertical, 4)
                        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { chainNeed = $0 }
                    }
                    .scrollIndicators(.hidden)
                    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { chainAvail = $0 }
                    .onAppear { if let lit, lit > 1 { proxy.scrollTo(lit, anchor: .center) } }     // 亮着的那一环滚进来
                }
                if chainAvail > 0, chainNeed > chainAvail + 1 {
                    Text("左右滑看全部 \(nodes.count) 环").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(nodes.enumerated()), id: \.offset) { i, n in vRing(i, n, lit: i == lit) }
            }
            .padding(.vertical, 4)
        }
    }

    private func dot(_ lit: Bool) -> some View {
        Circle().fill(lit ? accent : Ink.card)
            .overlay(Circle().stroke(accent.opacity(lit ? 1 : 0.55), lineWidth: lit ? 0 : 1.6))
            .frame(width: lit ? 16 : 12, height: lit ? 16 : 12)
            .shadow(color: lit ? accent.opacity(0.35) : .clear, radius: 5)
            .frame(width: 18, height: 18)
    }

    /// 竖排的一环:左边圆点与往下一环的线,右边题、一句原文、「解」。
    private func vRing(_ i: Int, _ n: StudyPack.Node, lit: Bool) -> some View {
        let last = i == nodes.count - 1
        return HStack(alignment: .top, spacing: 12) {
            VStack(spacing: 0) {
                Rectangle().fill(i == 0 ? .clear : accent.opacity(0.3)).frame(width: 1.5, height: 12)
                dot(lit)
                Rectangle().fill(last ? .clear : accent.opacity(0.3)).frame(width: 1.5).frame(maxHeight: .infinity)
            }
            .accessibilityHidden(true)
            Button { if let at = n.at { openAt(at) } } label: {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(n.title).font(Fonts.song(18, bold: true)).foregroundStyle(lit ? accent : Ink.text)
                        if lit { Text("读到这里").font(Fonts.sys(11, weight: .semibold)).foregroundStyle(accent) }
                    }
                    if let note = n.note, !note.isEmpty {
                        Text(note).font(Fonts.song(14.5)).foregroundStyle(Ink.soft).lineSpacing(2)
                            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, 9).padding(.bottom, 12)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .modifier(RingA11y(i: i, n: n, lit: lit, openGloss: n.gloss.map { g in { openAt(g) } }, showCard: showCard))
            if let g = n.gloss { glossButton(g, title: n.title).padding(.top, 6) }
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    /// 横排的一环:上面圆点与左右的线,下面题、一句原文、「解」。
    private func hRing(_ i: Int, _ n: StudyPack.Node, lit: Bool) -> some View {
        let last = i == nodes.count - 1
        return VStack(spacing: 8) {
            HStack(spacing: 0) {
                Rectangle().fill(i == 0 ? .clear : accent.opacity(0.3)).frame(height: 1.5)
                dot(lit)
                Rectangle().fill(last ? .clear : accent.opacity(0.3)).frame(height: 1.5)
            }
            .accessibilityHidden(true)
            Button { if let at = n.at { openAt(at) } } label: {
                VStack(spacing: 4) {
                    Text(n.title).font(Fonts.song(17, bold: true)).foregroundStyle(lit ? accent : Ink.text)
                        .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                    if let note = n.note, !note.isEmpty {
                        Text(note).font(Fonts.song(13)).foregroundStyle(Ink.soft).lineSpacing(2)
                            .multilineTextAlignment(.center).lineLimit(5).fixedSize(horizontal: false, vertical: true)
                    }
                    if lit { Text("读到这里").font(Fonts.sys(11, weight: .semibold)).foregroundStyle(accent) }
                }
                .padding(.horizontal, 6)
                .frame(maxWidth: .infinity)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .modifier(RingA11y(i: i, n: n, lit: lit, openGloss: n.gloss.map { g in { openAt(g) } }, showCard: showCard))
            if let g = n.gloss { glossButton(g, title: n.title) }
            Spacer(minLength: 0)
        }
        .frame(width: 112)
    }

    private func glossButton(_ g: StudyPack.Loc, title: String) -> some View {
        Button { openAt(g) } label: {
            Text("解").font(Fonts.song(13, bold: true)).foregroundStyle(accent)
                .frame(width: 26, height: 26).background(accent.opacity(0.1), in: Circle())
                .frame(width: 40, height: 36).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("「\(title)」后文的解说" + (g.book != nil ? ",在" + CrossBook.bookTitle(g.book!) : ""))
    }
}

/// 链上一环的读屏:「第 2 环,致知。欲诚其意者,先致其知。读到这里」;有 gloss 的多一个「后文的解说」动作,有卡的多「说明卡」。
private struct RingA11y: ViewModifier {
    let i: Int
    let n: StudyPack.Node
    let lit: Bool
    let openGloss: (() -> Void)?
    let showCard: (String) -> Void
    func body(content: Content) -> some View {
        let label = "第 \(i + 1) 环，\(n.title)" + ((n.note).map { "。" + $0 } ?? "") + (lit ? "。读到这里" : "")
        let base = content
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(label)
            .accessibilityHint("跳到经文里说它的那一处")
            .accessibilityAddTraits(.isButton)
        if let g = openGloss, let c = n.card {
            base.accessibilityAction(named: "后文的解说") { g() }.accessibilityAction(named: "说明卡") { showCard(c) }
        } else if let g = openGloss {
            base.accessibilityAction(named: "后文的解说") { g() }
        } else if let c = n.card {
            base.accessibilityAction(named: "说明卡") { showCard(c) }
        } else { base }
    }
}

/// 页首在段里的偏移(本机记,不同步):结构图 chain 判「读到哪一环」时,同一段里有几环要按它分(大学八环都在首段)。
/// 只在读法包有 chain 的书上记(ReaderModel.remember)。键 desk.readOff.<书>,值「章:段:偏移」;章段与进度对不上就当 0。
enum ReadOffset {
    private static func key(_ book: String) -> String { "desk.readOff.\(book)" }
    static func set(_ book: String, ch: Int, seg: Int, off: Int) {
        UserDefaults.standard.set("\(ch):\(seg):\(off)", forKey: key(book))
    }
    static func get(_ book: String, ch: Int, seg: Int) -> Int {
        guard let v = UserDefaults.standard.string(forKey: key(book)) else { return 0 }
        let p = v.split(separator: ":").compactMap { Int($0) }
        return p.count == 3 && p[0] == ch && p[1] == seg ? p[2] : 0
    }
}

/// 大表(规格 §8.8 W4)按行分屏:行数过一屏的,每屏 10 行(三命通会六十甲子一屏一旬);小表一屏。纯函数,配单测。
enum MatrixPaging {
    static let perPage = 10
    /// 行多于这个数才分屏(穷通十干一屏放得下)。
    static let pageOver = 12
    /// 格数多或列多的算大表,格子收小。
    static func isLarge(rows: Int, cols: Int) -> Bool { cols > 6 || rows * cols > 40 }
    static func pages(rows n: Int) -> [Range<Int>] {
        guard n > 0 else { return [] }
        guard n > pageOver else { return [0..<n] }
        return stride(from: 0, to: n, by: perPage).map { $0..<min($0 + perPage, n) }
    }
    /// 大表格内的短题:题名以行键起头的(三命「甲子日子时」)去掉行键与随后的「日」,只留「子时」——行名已钉在左边。
    static func short(_ title: String, row: String) -> String {
        guard !row.isEmpty, title.hasPrefix(row) else { return title }
        var t = title.dropFirst(row.count)
        if t.first == "日" { t = t.dropFirst() }
        return t.isEmpty ? title : String(t)
    }
    /// 一屏的小签:首行与末行的名(「甲子–癸酉」)。
    static func label(_ titles: [String], _ r: Range<Int>) -> String {
        guard let a = titles[safe: r.lowerBound] else { return "" }
        guard r.count > 1, let b = titles[safe: r.upperBound - 1] else { return a }
        return a + "–" + b
    }
}
