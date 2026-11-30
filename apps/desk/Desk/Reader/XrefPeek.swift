import SwiftUI

/// 互指记号(.deskXref 的一项):「f3」第 3 条互指的出发处,「t3」被指处。
struct XrefRef: Hashable {
    var i: Int
    var reverse: Bool      // true = 点的是被指处,要去的是出发处(「谁说到过这里」)
    init?(_ tok: String) {
        guard let c = tok.first, c == "f" || c == "t", let n = Int(tok.dropFirst()) else { return nil }
        i = n; reverse = c == "t"
    }

    /// 这一处与对方的关系,从点的这一头看过去。
    static func kindLabel(_ kind: String, reverse: Bool) -> String {
        switch kind {
        case "quote": return reverse ? "被引于" : "引自"
        case "echo": return "又见"
        case "gloss": return reverse ? "解说见" : "所解"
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
    var go: (StudyPack.Loc) -> Void
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        if let p = peek, let study = StudyStore.pack(book.id) {
            let refs = p.tokens.compactMap(XrefRef.init).filter { study.xrefs.indices.contains($0.i) }
            if refs.indices.contains(p.index) {
                let r = refs[p.index]
                let x = study.xrefs[r.i]
                let other = r.reverse ? x.from : x.to
                let o = StudyPlace.text(pack, other)
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 8) {
                        Text(XrefRef.kindLabel(x.kind, reverse: r.reverse)).font(.system(size: 12, weight: .semibold)).kerning(1.5)
                            .foregroundStyle(accent)
                        Text(StudyPlace.name(book, pack, ch: other.ch)).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text).lineLimit(1)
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
                    Text(StudyPlace.excerpt(o, k: other.k, accent: accent, size: 17))
                        .font(Fonts.song(17)).lineSpacing(5).foregroundStyle(Ink.text).lineLimit(3)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    HStack(alignment: .bottom, spacing: 12) {
                        if let n = x.note, !n.isEmpty {
                            Text(n).font(.system(size: 13)).foregroundStyle(Ink.soft).lineLimit(2)
                        }
                        Spacer(minLength: 0)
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
                        .accessibilityLabel("去那里:" + StudyPlace.name(book, pack, ch: other.ch))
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

    private func step(_ d: Int, _ n: Int) {
        guard var p = peek, (0..<n).contains(p.index + d) else { return }
        p.index += d
        withAnimation(.easeOut(duration: 0.15)) { peek = p }
    }
    private func close() { withAnimation(.easeOut(duration: 0.2)) { peek = nil } }
}
