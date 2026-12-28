import SwiftUI

// 几本书对着看(规格 §6.21):同一句话、同一件事,几本书各怎么说、差别在哪。段尾「对看」小签、章末、争鸣页都开它。

/// 一组:题、差别一句话,每本书一栏(怎么说、原话、去那里)。
struct CmpCard: View {
    let c: StudyPack.Cmp
    /// 正读着的书与章(标「正在读」);从争鸣页开的没有。
    var here: StudyPack.Loc? = nil
    let accent: Color
    var jump: (StudyPack.Loc) -> Void
    @Environment(\.horizontalSizeClass) private var hsc
    private var library: Library { .shared }
    private func isHere(_ a: StudyPack.Cmp.At) -> Bool { here.map { $0.book == a.book && $0.ch == a.ch && ($0.seg == nil || $0.seg == a.seg) } ?? false }

    var body: some View {
        let _ = library.downloading.count
        let list = c.at.filter(isHere) + c.at.filter { !isHere($0) }
        VStack(alignment: .leading, spacing: 11) {
            Text(c.kindName).font(Fonts.sys(11.5, weight: .semibold)).foregroundStyle(accent)
                .padding(.horizontal, 8).padding(.vertical, 3).background(accent.opacity(0.1), in: Capsule())
            Text(c.title).font(Fonts.song(21, bold: true)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
            Text(c.note).font(Fonts.sys(15.5)).lineSpacing(4.5).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            if hsc == .regular && list.count == 2 {
                HStack(alignment: .top, spacing: 12) { ForEach(list, id: \.self) { col($0) } }
            } else { ForEach(list, id: \.self) { col($0) } }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func col(_ a: StudyPack.Cmp.At) -> some View {
        let now = isHere(a), local = CrossBook.isLocal(a.book), title = CrossBook.bookTitle(a.book)
        return VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(title).font(Fonts.song(16.5, bold: true)).foregroundStyle(Ink.text)
                if local, let p = CrossBook.place(a.loc) { Text(p).font(Fonts.sys(12)).foregroundStyle(Ink.faint).lineLimit(1) }
                Spacer(minLength: 0)
                if now { Text("正在读").font(Fonts.sys(10.5, weight: .semibold)).foregroundStyle(.white).padding(.horizontal, 6).padding(.vertical, 1.5).background(accent, in: Capsule()) }
            }
            Text(a.say).font(Fonts.sys(15)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            Text("\u{300C}" + a.k + "\u{300D}").font(Fonts.song(16)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            if !now {
                if local { LearnGo(title: "去那一处", spoken: "去" + title + "那一处", accent: accent) { jump(a.loc) } }
                else if let b = CrossBook.info(a.book) { AddBookButton(book: b, accent: accent) }
            }
        }
        .padding(13)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 13))
        .overlay(RoundedRectangle(cornerRadius: 13).stroke(now ? accent.opacity(0.5) : Ink.line, lineWidth: now ? 1 : 0.5))
        .accessibilityElement(children: .contain)
    }
}

/// 表单里的一页:这几组依次排下来。
struct CmpPage: View {
    let items: [StudyPack.Cmp]
    var here: StudyPack.Loc?
    let accent: Color
    @Binding var measured: CGFloat
    var jump: (StudyPack.Loc) -> Void
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                ForEach(items) { CmpCard(c: $0, here: here, accent: accent, jump: jump) }
            }
            .frame(maxWidth: 720, alignment: .leading)
            .padding(.horizontal, 22).padding(.top, 24).padding(.bottom, 32)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 }
            .frame(maxWidth: .infinity)
        }
    }
}

/// 一行入口:题 + 哪几本书。
struct AroundRow: View {
    let title: String
    let sub: String
    var tag: String? = nil
    let accent: Color
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline, spacing: 7) {
                        Text(title).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text).multilineTextAlignment(.leading)
                        if let tag { Text(tag).font(Fonts.sys(11, weight: .medium)).foregroundStyle(accent) }
                    }
                    Text(sub).font(Fonts.sys(13)).lineSpacing(2.5).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).lineLimit(2)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.vertical, 11).frame(minHeight: 48).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

/// 章末:这一章跟哪几本书能对着看、出现在哪几场争鸣里。都没有就不出。
struct AroundChapter: View {
    let book: BookInfo
    let ch: Int
    let accent: Color
    var open: (StudyRoute) -> Void
    @State private var store = CrossStore.shared
    @State private var all = false

    var body: some View {
        let cmps = StudyStore.pack(book.id)?.cmps(ch: ch) ?? [], topics = store.topics(book: book.id, ch: ch)
        let cap = all ? 99 : 3
        VStack(alignment: .leading, spacing: 18) {
            if !cmps.isEmpty {
                block("跟别的书对着看") {
                    ForEach(cmps.prefix(cap)) { c in
                        AroundRow(title: c.title, sub: Self.books(c, except: book.id), tag: c.kindName, accent: accent) { open(.cmp([c.id])) }
                    }
                }
            }
            if !topics.isEmpty {
                block("这一章\u{FF0C}各家争过") {
                    ForEach(topics.prefix(cap)) { t in AroundRow(title: t.title, sub: t.question, accent: accent) { open(.debate(t.id)) } }
                }
            }
            if !all, cmps.count > 3 || topics.count > 3 {
                Button { withAnimation { all = true } } label: { Text("都列出来").font(Fonts.sys(14, weight: .semibold)).foregroundStyle(accent).frame(minHeight: 44).contentShape(Rectangle()) }.buttonStyle(.plain)
            }
        }
        .task { await store.ensure() }
    }

    static func books(_ c: StudyPack.Cmp, except id: String) -> String {
        var seen: [String] = []
        for a in c.at where a.book != id && !seen.contains(a.book) { seen.append(a.book) }
        return seen.map(CrossBook.bookTitle).joined()
    }

    private func block<V: View>(_ title: String, @ViewBuilder _ rows: () -> V) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
            rows()
        }
    }
}
