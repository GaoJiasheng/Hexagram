import SwiftUI

// 书房(管理员的私人书库,一百五十本上下)的浏览:排法、标签、行上的读况、缩略封面、点一本先看的简介。
// 规格 docs/books-interaction-polish.md §2。

/// 书房的排法。按门类是原来的分栏;其余三种不分栏、排成一列。
enum ShelfSort: String, CaseIterable, Identifiable {
    case category, recent, title, reading
    var id: String { rawValue }
    var label: String {
        switch self {
        case .category: "按门类"
        case .recent: "最近上架"
        case .title: "按书名"
        case .reading: "在读的先"
        }
    }
    var icon: String {
        switch self {
        case .category: "square.grid.2x2"
        case .recent: "clock.arrow.circlepath"
        case .title: "textformat"
        case .reading: "book"
        }
    }

    /// 排成一列(按门类时也照书名排,分栏由调用方做)。lastRead:本机上次读这本书的时间(没读过 nil)。
    static func sorted(_ xs: [ShelfItem], by s: ShelfSort, lastRead: (String) -> Date?) -> [ShelfItem] {
        let byTitle: (ShelfItem, ShelfItem) -> Bool = { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
        switch s {
        case .recent:
            return xs.sorted { a, b in
                let ua = a.updatedAt ?? "", ub = b.updatedAt ?? ""
                return ua != ub ? ua > ub : byTitle(a, b)
            }
        case .reading:
            return xs.sorted { a, b in
                switch (lastRead(a.id), lastRead(b.id)) {
                case let (x?, y?): return x != y ? x > y : byTitle(a, b)
                case (.some, nil): return true
                case (nil, .some): return false
                default: return byTitle(a, b)
                }
            }
        case .title, .category:
            return xs.sorted(by: byTitle)
        }
    }

    /// 各标签的本数(书的门类也算一个标签,「其他」不列),多的在前、同数按字序。
    static func tagCounts(_ xs: [ShelfItem]) -> [(String, Int)] {
        var n: [String: Int] = [:]
        for it in xs { for t in Set((it.tags ?? []) + [it.categoryLabel]) where t != "其他" && !t.isEmpty { n[t, default: 0] += 1 } }
        return n.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }
    }
}

/// 本机装着的这本读到哪了:学完 / 学过几章 / 读到第几章;没装或没读过不写。
@MainActor
enum ShelfReadLine {
    static func text(_ id: String, library: Library) -> String? {
        guard let b = DeskbookStore.shared.info(id) else { return nil }
        if let p = library.pack(b), FinishedStore.shared.isFinished(p) { return "学完" }
        let learned = Stats.shared.learnedCount(id)
        if learned > 0 { return "学过 \(learned) / \(b.chapters) \(b.unit)" }
        if let pos = ProgressStore.shared.pos[id] { return pos.ch == 0 ? "读到全书总览" : "读到第 \(Numerals.chinese(pos.ch)) \(b.unit)" }
        return nil
    }
}

/// 书房的缩略封面:套色木刻(print)要按「整图满版、书名在上」排,画在上半、书名在下的排法会把木刻裁掉一半、书名压在图上。
/// 排法先认书目给的,没给就认本机装着的那份(书目接口还不带 coverStyle,见规格 §2.4)。
struct ShelfThumb: View {
    let item: ShelfItem
    let image: UIImage?
    var width: CGFloat = 48
    @MainActor private var style: CoverView.Style {
        (item.coverStyle ?? DeskbookStore.shared.info(item.id)?.coverStyle) == "print" ? .print : .classic
    }
    var body: some View {
        CoverView(title: item.title, line: (item.authors ?? []).prefix(2).joined(separator: " "), mark: String((item.category ?? "").prefix(1)),
                  image: image, theme: item.accent, style: style)
            .frame(width: width, height: width * 1.5).clipShape(RoundedRectangle(cornerRadius: width > 80 ? 8 : 4))
            .shadow(color: .black.opacity(0.12), radius: width > 80 ? 8 : 3, y: width > 80 ? 4 : 1.5)
            .accessibilityHidden(true)
    }
}

/// 书房里点一本:先看简介(封面、作者、标签、一句话、几章多大、读到哪了),再决定加不加;已在本机的直接「打开这本书」。
struct ShelfBookSheet: View {
    let item: ShelfItem
    let library: Library
    var onHome: (BookInfo) -> Void
    @Environment(\.dismiss) private var dismiss
    private var shelf: ShelfStore { .shared }
    private var accent: Color { item.accent.accentColor }
    /// 列表里那条可能是打开时的快照:进度、失败从 store 现取
    private var local: BookInfo? { DeskbookStore.shared.info(item.id) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack(alignment: .top, spacing: 18) {
                        ShelfThumb(item: item, image: shelf.cover(item), width: 112)
                        VStack(alignment: .leading, spacing: 6) {
                            Text(item.title).font(Fonts.song(24, bold: true)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                            if let s = item.subtitle { Text(s).font(Fonts.song(15)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                            if let a = item.authors, !a.isEmpty { Text(a.joined(separator: "、")).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft) }
                            Text(facts).font(Fonts.sys(12)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
                            if let r = ShelfReadLine.text(item.id, library: library) {
                                Text(r).font(Fonts.sys(12.5, weight: .semibold)).foregroundStyle(accent)
                            }
                        }
                    }
                    if let tags = item.tags, !tags.isEmpty {
                        HStack(spacing: 6) {
                            ForEach(tags, id: \.self) { t in
                                Text(t).font(Fonts.sys(11.5, weight: .semibold)).foregroundStyle(accent)
                                    .padding(.horizontal, 9).padding(.vertical, 3).background(accent.opacity(0.1), in: Capsule())
                            }
                        }
                    }
                    if let s = item.summary {
                        HStack(alignment: .top, spacing: 12) {
                            RoundedRectangle(cornerRadius: 2).fill(item.accent.accent2Color.opacity(0.75)).frame(width: 3)
                            Text(s).font(Fonts.song(17)).foregroundStyle(Ink.text).lineSpacing(6).fixedSize(horizontal: false, vertical: true)
                        }
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(22)
                .frame(maxWidth: 620, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
            // 主按钮钉在底下:半高的表单(iPad 上叠在添书表单里更矮)也一眼看得到「加到书桌」,一句话长了自己滚
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: 8) {
                    action
                    if let e = shelf.failed[item.id] { Text(e).font(Fonts.sys(12.5)).foregroundStyle(Ink.cinnabar) }
                }
                .padding(.horizontal, 22).padding(.top, 10).padding(.bottom, 8)
                .frame(maxWidth: 620)
                .frame(maxWidth: .infinity)
                .background(Ink.paper.opacity(0.96))
            }
            .background(Ink.paper.ignoresSafeArea())
            .navigationTitle("书房").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("好了") { dismiss() } } }
        }
        // iPad 上它叠在添书表单里,半高只剩封面一截:直接给整高
        .presentationDetents(UIDevice.current.userInterfaceIdiom == .pad ? [.large] : [.medium, .large])
    }

    private var facts: String {
        var p = [item.kindLabel]
        if let c = item.chapters { p.append("\(c) \(item.unit ?? "章")") }
        if let n = item.chars, n > 0 { p.append(n >= 10000 ? Fmt.charsText(n) : "\(n) 字") }
        if let b = item.bytes, b > 0 { p.append(ByteCountFormatter.string(fromByteCount: Int64(b), countStyle: .file)) }
        p.append("第 \(item.revision) 版")
        return p.joined(separator: " · ")
    }

    @ViewBuilder private var action: some View {
        if let p = shelf.progress[item.id] {
            HStack(spacing: 12) {
                ProgressView(value: p).tint(accent)
                Text("\(Int(p * 100))%").font(Fonts.num(13, weight: .semibold)).foregroundStyle(Ink.soft)
            }
            .padding(.vertical, 10)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("正在下载，\(Int(p * 100))%")
        } else if let local {
            VStack(spacing: 10) {
                primary(library.shelf.contains(item.id) ? "打开这本书" : "放上书桌并打开", icon: "book") {
                    if !library.shelf.contains(item.id) { library.putOnShelf(item.id) }
                    onHome(local)
                }
                if shelf.updateAvailable(item.id) {
                    secondary("更新到第 \(item.revision) 版（本机第 \(local.revision ?? 0) 版）", icon: "arrow.down.circle") { shelf.download(item) }
                }
            }
        } else {
            primary(shelf.failed[item.id] == nil ? "加到书桌" : "重试", icon: "plus") { shelf.download(item) }
        }
    }

    private func primary(_ t: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(t, systemImage: icon).font(Fonts.song(17, bold: true))
                .frame(maxWidth: .infinity).padding(.vertical, 14)
                .background(item.accent.solidColor, in: RoundedRectangle(cornerRadius: 14)).foregroundStyle(.white)
        }
        .buttonStyle(.plain)
    }

    private func secondary(_ t: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(t, systemImage: icon).font(Fonts.sys(14, weight: .semibold))
                .frame(maxWidth: .infinity).padding(.vertical, 11)
                .background(accent.opacity(0.1), in: RoundedRectangle(cornerRadius: 12)).foregroundStyle(accent)
        }
        .buttonStyle(.plain)
    }
}
