import SwiftUI

/// 书首页的「这本书的形」(读法包 outline;规格 docs/desk-reading-spec.md §2 C)。
/// tree 画成分块的图(一块一组,块里列篇 / 章),grid 方阵(六十四卦),matrix 行 × 列的表,list 带筛选的清单。
/// 每一格都带这一章的学习小印(ChapterMark),结构图同时就是进度图。点块 / 格进章;带 card 的长按或点「i」出说明卡。
struct BookShapeCard: View {
    /// stack:块竖着排(iPad、宽处);carousel:手机上一块一屏、横着滑(规格「手机上是一张可横向滑的卡」)
    enum Style { case stack, carousel }
    let book: BookInfo
    let pack: BookPack
    let outline: StudyPack.Outline
    var style: Style = .stack
    let open: (Int) -> Void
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
        VStack(alignment: .leading, spacing: 14) {
            head
            switch outline.kindValue {
            case .tree: tree
            case .grid: grid
            case .matrix: matrix
            case .list: list
            case nil: EmptyView()
            }
        }
        .padding(16)
        .background(accent.opacity(0.045), in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(accent.opacity(0.13), lineWidth: 1))
    }

    // MARK: 头:这本书的形 · 题 · 一句交代

    private var head: some View {
        let n = pack.chapters.count
        let learned = Stats.shared.learnedCount(book.id)
        return VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("这本书的形").font(.system(size: 12, weight: .bold)).kerning(2).foregroundStyle(accent)
                Spacer(minLength: 0)
                Text("学过 \(learned) / \(n)").font(Fonts.num(12.5, weight: .semibold)).foregroundStyle(Ink.soft)
            }
            Text(outline.title ?? "全书怎么组成").font(Fonts.song(21, bold: true)).foregroundStyle(Ink.text)
                .fixedSize(horizontal: false, vertical: true)
            // 「通行的一种分法,不是原书所分」这类交代必须看得见:不收、不截
            if let note = outline.note, !note.isEmpty {
                HStack(alignment: .top, spacing: 8) {
                    RoundedRectangle(cornerRadius: 1.5).fill(book.theme.accent2Color.opacity(0.7)).frame(width: 3)
                    Text(note).font(.system(size: 13.5)).foregroundStyle(Ink.soft).lineSpacing(3)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 2)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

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
                                Text(showAll ? "收起" : "展开全部 \(kids.count) \(book.unit)").font(.system(size: 13.5, weight: .semibold))
                                Image(systemName: showAll ? "chevron.up" : "chevron.down").font(.system(size: 10, weight: .bold))
                            }
                            .foregroundStyle(accent)
                            .frame(maxWidth: .infinity).padding(.vertical, 11)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(showAll ? "收起,只看前 \(Self.preview) \(book.unit)" : "展开全部 \(kids.count) \(book.unit)")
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
                if kids.isEmpty { if let t = n.target { open(t) } }
                else { withAnimation(.easeInOut(duration: 0.25)) { if closed.contains(i) { closed.remove(i) } else { closed.insert(i) } } }
            } label: {
                HStack(alignment: .top, spacing: 10) {
                    VStack(alignment: .leading, spacing: 5) {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(n.title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                            if let span { Text(rangeText(span)).font(.system(size: 12)).foregroundStyle(Ink.faint) }
                        }
                        if let note = n.note, !note.isEmpty {
                            Text(note).font(.system(size: 13.5)).foregroundStyle(Ink.soft).lineSpacing(2)
                                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        }
                        if !chs.isEmpty {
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
                        .font(.system(size: 11, weight: .bold)).foregroundStyle(Ink.faint).padding(.top, 5)
                }
                .padding(.leading, 14).padding(.vertical, 13).padding(.trailing, n.card == nil ? 14 : 0)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .contextMenu { cardMenu(n) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(blockSpoken(n, span: span, learned: learned, total: chs.count))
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
        HStack(spacing: chs.count > 24 ? 1.5 : 2.5) {
            ForEach(chs) { c in
                let sec = Stats.shared.sec(c.src)
                RoundedRectangle(cornerRadius: 1.5)
                    .fill(accent.opacity(sec >= Stats.learnedSec ? 0.9 : sec > 0 ? 0.45 : 0.14))
                    .frame(height: c.no == current ? 7 : 5)
                    .frame(maxWidth: 22)
            }
        }
        .frame(height: 7)
        .accessibilityHidden(true)
    }

    private func childRow(_ c: StudyPack.Node) -> some View {
        let no = c.target
        let ch = no.flatMap { pack.chapter($0) }
        let sec = ch.map { Stats.shared.sec($0.src) } ?? 0
        let isCur = no != nil && no == current
        return HStack(alignment: .top, spacing: 8) {
            Button { if let no { open(no) } } label: {
                HStack(alignment: .top, spacing: 10) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(c.title).font(Fonts.song(16, bold: isCur)).foregroundStyle(Ink.text)
                            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        if let note = c.note, !note.isEmpty {
                            Text(note).font(.system(size: 12.5)).foregroundStyle(Ink.soft).lineLimit(3)
                                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        }
                        if isCur { Text("正在读").font(.system(size: 11, weight: .semibold)).foregroundStyle(accent) }
                    }
                    Spacer(minLength: 4)
                    ChapterMark(sec: sec, color: accent).padding(.top, 1)
                }
                .padding(.vertical, 10)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .contextMenu { cardMenu(c) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(childSpoken(c, sec: sec, current: isCur))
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
                            if let n = g.note { Text(n).font(.system(size: 12.5)).foregroundStyle(Ink.faint).lineLimit(2) }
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
        let learned = sec >= Stats.learnedSec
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
                    Image(systemName: "checkmark").font(.system(size: 6.5, weight: .heavy)).foregroundStyle(.white)
                        .frame(width: 12, height: 12).background(accent, in: RoundedRectangle(cornerRadius: 3)).padding(4)
                } else if sec > 0 {
                    Circle().stroke(accent.opacity(0.7), lineWidth: 1.2).frame(width: 7, height: 7).padding(5)
                }
            }
        }
        .buttonStyle(.plain)
        .contextMenu { cardMenu(n) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(childSpoken(n, sec: sec, current: isCur, prefix: gua.map { _ in no.map { "第\(Numerals.chinese($0))卦," } ?? "" } ?? ""))
        .accessibilityAddTraits(.isButton)
        .modifier(CardAction(card: n.card, show: showCard))
    }

    // MARK: matrix(行 × 列;行名一栏钉在左边,表身横着滑)

    private static let rowHeadW: CGFloat = 86
    private static let cellW: CGFloat = 118
    private static let cellH: CGFloat = 64
    private static let colHeadH: CGFloat = 30

    @ViewBuilder private var matrix: some View {
        let rows = outline.rows ?? [], cols = outline.cols ?? []
        HStack(alignment: .top, spacing: 6) {
            VStack(alignment: .leading, spacing: 6) {
                Color.clear.frame(width: Self.rowHeadW, height: Self.colHeadH)
                ForEach(rows, id: \.key) { r in
                    Text(r.title).font(Fonts.song(15, bold: true)).foregroundStyle(Ink.text)
                        .lineLimit(2).minimumScaleFactor(0.8)
                        .frame(width: Self.rowHeadW, height: Self.cellH, alignment: .leading)
                        .accessibilityAddTraits(.isHeader)
                }
            }
            ScrollView(.horizontal) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) {
                        ForEach(cols, id: \.key) { c in
                            Text(c.title).font(.system(size: 12.5, weight: .bold)).foregroundStyle(Ink.soft)
                                .lineLimit(1).minimumScaleFactor(0.8)
                                .frame(width: Self.cellW, height: Self.colHeadH)
                                .background(accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                                .accessibilityAddTraits(.isHeader)
                        }
                    }
                    ForEach(rows, id: \.key) { r in
                        HStack(spacing: 6) {
                            ForEach(cols, id: \.key) { c in matrixCell(r, c) }
                        }
                    }
                }
            }
            .scrollIndicators(.visible)
        }
    }

    @ViewBuilder private func matrixCell(_ r: StudyPack.Axis, _ c: StudyPack.Axis) -> some View {
        if let cell = outline.cell(row: r.key, col: c.key) {
            let ch = pack.chapter(cell.at.ch)
            let sec = ch.map { Stats.shared.sec($0.src) } ?? 0
            let title = cell.title ?? ch?.title ?? ""
            Button { open(cell.at.ch) } label: {
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(Fonts.song(14.5)).foregroundStyle(Ink.text).lineLimit(2).multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    HStack(spacing: 4) {
                        if let n = cell.n { Text("\(n) 处").font(Fonts.num(11, weight: .medium)).foregroundStyle(Ink.faint) }
                        Spacer(minLength: 0)
                        ChapterMark(sec: sec, color: accent).scaleEffect(0.8)
                    }
                }
                .padding(8)
                .frame(width: Self.cellW, height: Self.cellH, alignment: .topLeading)
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Ink.line, lineWidth: 0.5))
                .contentShape(RoundedRectangle(cornerRadius: 10))
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(r.title) · \(c.title):\(title)" + (cell.n.map { ",\($0) 处" } ?? "") + "," + status(sec))
            .accessibilityAddTraits(.isButton)
        } else {
            RoundedRectangle(cornerRadius: 10).stroke(Ink.line, style: StrokeStyle(lineWidth: 0.8, dash: [3, 3]))
                .frame(width: Self.cellW, height: Self.cellH)
                .accessibilityLabel("\(r.title) · \(c.title):空")
        }
    }

    // MARK: list(清单;顶层有子节点的按顶层分组筛,另可按字筛)

    @ViewBuilder private var list: some View {
        let grouped = nodes.contains { !($0.children ?? []).isEmpty }
        let all: [(g: Int, n: StudyPack.Node)] = grouped
            ? nodes.enumerated().flatMap { i, n in (n.children ?? []).map { (i, $0) } }
            : nodes.map { (0, $0) }
        let q = listQuery.trimmingCharacters(in: .whitespaces)
        let rows = all.filter { (listGroup == nil || $0.g == listGroup) && (q.isEmpty || $0.n.title.contains(q) || ($0.n.note ?? "").contains(q)) }
        VStack(alignment: .leading, spacing: 10) {
            if grouped {
                ScrollView(.horizontal) {
                    HStack(spacing: 6) {
                        chip("全部 \(all.count)", on: listGroup == nil) { listGroup = nil }
                        ForEach(Array(nodes.enumerated()), id: \.offset) { i, n in
                            chip("\(n.title) \((n.children ?? []).count)", on: listGroup == i) { listGroup = i }
                        }
                    }
                }
                .scrollIndicators(.hidden)
            }
            if all.count > 12 {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").font(.system(size: 13, weight: .medium)).foregroundStyle(Ink.faint)
                    TextField("按字筛", text: $listQuery).font(.system(size: 15)).autocorrectionDisabled()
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
                    Text("没有合这个条件的").font(.system(size: 14)).foregroundStyle(Ink.faint).frame(maxWidth: .infinity).padding(.vertical, 20)
                }
            }
            .padding(.horizontal, 14)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 16))
        }
    }

    private func chip(_ s: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(s).font(.system(size: 13, weight: .semibold)).foregroundStyle(on ? .white : accent)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(on ? accent : accent.opacity(0.1), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: 说明卡入口

    @ViewBuilder private func cardMenu(_ n: StudyPack.Node) -> some View {
        if let c = n.card { Button { showCard(c) } label: { Label("看「\(n.title)」的说明", systemImage: "info.circle") } }
        if let t = n.target { Button { open(t) } label: { Label("从这里读起", systemImage: "book") } }
    }

    private func infoButton(_ card: String, name: String) -> some View {
        Button { showCard(card) } label: {
            Image(systemName: "info.circle").font(.system(size: 16, weight: .medium)).foregroundStyle(accent)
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

    private func status(_ sec: Int) -> String { sec >= Stats.learnedSec ? "学过" : sec > 0 ? "读到一半" : "还没读" }

    private func blockSpoken(_ n: StudyPack.Node, span: ClosedRange<Int>?, learned: Int, total: Int) -> String {
        var s = n.title
        if let span { s += "," + rangeText(span) }
        if let note = n.note, !note.isEmpty { s += "。" + note }
        if total > 0 { s += "。学过 \(learned) / \(total)" }
        return s
    }

    private func childSpoken(_ n: StudyPack.Node, sec: Int, current: Bool, prefix: String = "") -> String {
        var s = prefix + n.title
        if let note = n.note, !note.isEmpty { s += "。" + note }
        s += "。" + status(sec)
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
