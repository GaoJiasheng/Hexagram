import SwiftUI

/// 互指记号(.deskXref 的一项):「f3」第 3 条互指的出发处,「t3」被指处,「b3」读法包 backrefs 第 3 条(别的书引到这里)。
struct XrefRef: Hashable {
    enum End: Character { case from = "f", to = "t", back = "b" }
    var i: Int
    var end: End
    var reverse: Bool { end != .from }     // true = 点的是被指处,要去的是出发处(「谁说到过这里」)
    init?(_ tok: String) {
        guard let c = tok.first, let e = End(rawValue: c), let n = Int(tok.dropFirst()) else { return nil }
        i = n; end = e
    }
    var token: String { String(end.rawValue) + String(i) }

    /// 从点的这一头看过去:关系、对方那一处(可能在别的书,带 book)、附注。记号对不上返回 nil。
    struct Peer: Equatable { var kind: String; var reverse: Bool; var other: StudyPack.Loc; var note: String? }
    func peer(_ s: StudyPack) -> Peer? {
        switch end {
        case .from, .to:
            guard s.xrefs.indices.contains(i) else { return nil }
            let x = s.xrefs[i]
            return Peer(kind: x.kind, reverse: reverse, other: reverse ? x.from : x.to, note: x.note)
        case .back:
            guard s.backrefs.indices.contains(i) else { return nil }
            let b = s.backrefs[i]
            return Peer(kind: b.kind ?? "quote", reverse: true, other: b.from, note: b.note)
        }
    }

    /// 这一处与对方的关系,从点的这一头看过去。
    static func kindLabel(_ kind: String, reverse: Bool) -> String {
        switch kind {
        case "quote": return reverse ? "被引于" : "引自"
        case "echo": return "又见"
        case "gloss": return reverse ? "解说见" : "所解"
        case "rebut": return reverse ? "被驳于" : "所驳"      // 荀子驳孟、墨、庄(读法包现写作 gloss,改 rebut 即用这一对)
        case "sequel": return reverse ? "上承" : "下接"
        default: return "又见"
        }
    }
}

/// 阅读页上点开的互指:这几个字上有几条(可左右切换),现在看第几条。
struct XrefPeek: Equatable {
    var tokens: [String]
    var index = 0
}

/// 互指预览条:阅读页底部浮出一张小卡——对方那一段原文两三行(对方的 k 加重)、附注、「去那里」。不是整张表单,不挡住读到的这一页的大半。
struct XrefPeekBar: View {
    let book: BookInfo
    let pack: BookPack
    let accent: Color
    @Binding var peek: XrefPeek?
    /// 去对方那一处(带 book 的是别的书,由调用处打开那本书)。
    var go: (StudyPack.Loc) -> Void
    @Environment(\.colorScheme) private var scheme
    private var library: Library { .shared }

    var body: some View {
        if let p = peek, let study = StudyStore.pack(book.id) {
            let refs = p.tokens.compactMap(XrefRef.init).compactMap { r in r.peer(study).map { (r, $0) } }
            if refs.indices.contains(p.index) {
                let x = refs[p.index].1
                let other = x.other
                let foreign = other.isForeign(to: book.id)
                // 别的书:读 library.downloading 让「添到书桌」下完时这张条跟着刷新
                let _ = library.downloading.count
                let local = !foreign || CrossBook.isLocal(other.book ?? "")
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 8) {
                        Text(XrefRef.kindLabel(x.kind, reverse: x.reverse)).font(.system(size: 12, weight: .semibold)).kerning(1.5)
                            .foregroundStyle(accent)
                        Text(foreign ? CrossBook.shortPlace(other) : StudyPlace.name(book, pack, ch: other.ch))
                            .font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text).lineLimit(1)
                        Spacer(minLength: 4)
                        if refs.count > 1 {
                            Button { step(-1, refs.count) } label: { Image(systemName: "chevron.left").frame(width: 30, height: 30) }
                                .disabled(p.index == 0).accessibilityLabel("上一条")
                            Text("\(p.index + 1) / \(refs.count)").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.soft)
                            Button { step(1, refs.count) } label: { Image(systemName: "chevron.right").frame(width: 30, height: 30) }
                                .disabled(p.index == refs.count - 1).accessibilityLabel("下一条")
                        }
                        Button { close() } label: {
                            Image(systemName: "xmark").font(.system(size: 12, weight: .bold)).foregroundStyle(Ink.soft)
                                .frame(width: 30, height: 30).background(Ink.line.opacity(0.6), in: Circle())
                        }
                        .accessibilityLabel("收起")
                    }
                    .font(.system(size: 13, weight: .semibold)).tint(accent)
                    if foreign && local && CrossBook.line(other) != CrossBook.shortPlace(other) {
                        // 跨书:原文上面一行小字写书名与章题(诗经取落点往前最近的诗题)
                        Text(CrossBook.line(other)).font(.system(size: 12, weight: .medium)).foregroundStyle(Ink.soft).lineLimit(1)
                            .padding(.bottom, -4)
                    }
                    if local {
                        Text(StudyPlace.excerpt(StudyPlace.text(pack, other), k: other.k, accent: accent, size: 17))
                            .font(Fonts.song(17)).lineSpacing(5).foregroundStyle(Ink.text).lineLimit(3)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    } else {
                        Text("这本书还不在书桌上\u{FF0C}添上就能看到原文。").font(.system(size: 14)).foregroundStyle(Ink.soft)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    HStack(alignment: .bottom, spacing: 12) {
                        if let n = x.note, !n.isEmpty {
                            Text(n).font(.system(size: 13)).foregroundStyle(Ink.soft).lineLimit(2)
                        }
                        Spacer(minLength: 0)
                        if local {
                            Button { go(other) } label: {
                                HStack(spacing: 4) {
                                    Text("去那里").font(.system(size: 14, weight: .semibold))
                                    Image(systemName: "arrow.right").font(.system(size: 12, weight: .bold))
                                }
                                .foregroundStyle(.white)
                                .padding(.horizontal, 14).padding(.vertical, 8)
                                .background(accent, in: Capsule())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("去那里:" + (foreign ? CrossBook.line(other) : StudyPlace.name(book, pack, ch: other.ch)))
                        } else if let id = other.book, let b = CrossBook.info(id) {
                            addButton(b)
                        }
                    }
                }
                .padding(16)
                .frame(maxWidth: 560)
                .background(Ink.paper, in: RoundedRectangle(cornerRadius: 18))
                .overlay(RoundedRectangle(cornerRadius: 18).stroke(accent.opacity(0.25), lineWidth: 1))
                .shadow(color: .black.opacity(scheme == .dark ? 0.4 : 0.14), radius: 18, y: 6)
                // 同一处有几条时左右轻扫切换
                .gesture(DragGesture(minimumDistance: 24).onEnded { v in
                    guard refs.count > 1, abs(v.translation.width) > abs(v.translation.height) else { return }
                    step(v.translation.width < 0 ? 1 : -1, refs.count)
                })
                .accessibilityElement(children: .contain)
                .accessibilityAction(.escape) { close() }
                .padding(.horizontal, 14)
                .padding(.bottom, 50)       // 落在页脚上方
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .id(p.tokens.joined())
            }
        }
    }

    /// 「添到书桌」:走书桌现成的加书(Library.add:下内容包、放上书桌、顺带拉白话与读法包)。下完这张条换成有原文的样子。
    @ViewBuilder private func addButton(_ b: BookInfo) -> some View {
        let busy = library.downloading.contains(b.id)
        let failed = library.failed.contains(b.id)
        Button { Task { await library.add(b) } } label: {
            HStack(spacing: 6) {
                if busy { ProgressView().controlSize(.small).tint(.white) } else { Image(systemName: "plus").font(.system(size: 12, weight: .bold)) }
                Text(busy ? "正在添" : failed ? "没下下来 · 重试" : "添到书桌").font(.system(size: 14, weight: .semibold))
            }
            .foregroundStyle(.white)
            .padding(.horizontal, 14).padding(.vertical, 8)
            .background(accent, in: Capsule())
        }
        .buttonStyle(.plain)
        .disabled(busy)
        .accessibilityLabel(busy ? "正在添《\(b.title)》" : failed ? "《\(b.title)》没下下来,重试" : "把《\(b.title)》添到书桌")
    }

    private func step(_ d: Int, _ n: Int) {
        guard var p = peek, (0..<n).contains(p.index + d) else { return }
        p.index += d
        withAnimation(.easeOut(duration: 0.15)) { peek = p }
    }
    private func close() { withAnimation(.easeOut(duration: 0.2)) { peek = nil } }
}
