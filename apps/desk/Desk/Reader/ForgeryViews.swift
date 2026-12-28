import SwiftUI

// M 辨伪(规格 docs/desk-reading-spec.md §5.1 M、§5.1b):托名伪书的读法包(kind == "forgery")才用到这些件。
// 阅读页上的常驻标与破绽波浪线在 ChapterLayout;这里是点开以后的几张:拆这一卷、破绽卡、证据卡的引文块、书首页的证据 / 手法两组。
// 界面上我方写的固定文字只有规格列的那几句(见 ForgeryText),不加任何评价伪书「有用」「可取」的字样。

enum ForgeryText {
    static let badge = "⚠ 托名 · 疑现代伪作"
    static let motto = "伪书的标本\u{FF0C}读来辨伪\u{FF0C}不读来用。"
    static let dissect = "拆这一卷"
    static let says = "它说了什么"
    static let leans = "它依附什么"
    static let swap = "偷换在哪"
    static let spot = "怎么识破"
    static let evidence = "凭什么说它是伪书"
    static let tricks = "五部同一个模子"
    static let daodu = "站内导读"
}

extension Color {
    /// 辨伪的警示色(暗赭红;深色外观提亮一档),同 UIColor.inkWarn。
    static let inkWarn = Color(UIColor.inkWarn)
}

/// 一段站内导读的原话:左边一道警示色细线,引文下注「站内导读」。证据卡的 cites、破绽卡 basis.quote 共用。
struct DaoduQuote: View {
    let quote: String
    /// 左边那道线的颜色:辨伪用警示色;概念卡的来历用书的主题色。
    var tint: Color = .inkWarn
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            RoundedRectangle(cornerRadius: 2).fill(tint.opacity(0.6)).frame(width: 3)
            VStack(alignment: .leading, spacing: 6) {
                Text(quote).font(Fonts.song(17)).lineSpacing(6).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                Text("—— " + ForgeryText.daodu).font(Fonts.sys(13)).foregroundStyle(Ink.faint)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(quote + "。出自" + ForgeryText.daodu)
    }
}

/// 一处落点的原文两三行(依据、依附;概念卡的判法、书证):跨书的上面一行写书名与章题;那本书不在本机只写书名。可点的给「去那里」。
struct LocExcerpt: View {
    let book: BookInfo
    let pack: BookPack?
    let loc: StudyPack.Loc
    let accent: Color
    var go: ((StudyPack.Loc) -> Void)?

    var body: some View {
        let foreign = loc.isForeign(to: book.id)
        let local = !foreign || CrossBook.isLocal(loc.book ?? "")
        let place = foreign ? CrossBook.line(loc) : (pack.map { "《\(book.title)》· " + StudyPlace.name(book, $0, ch: loc.ch) } ?? "")
        VStack(alignment: .leading, spacing: 6) {
            Text(place).font(Fonts.sys(12, weight: .medium)).foregroundStyle(Ink.soft).lineLimit(1)
            if local {
                Text(StudyPlace.excerpt(StudyPlace.text(pack, loc), k: loc.k, accent: accent, size: 17))
                    .font(Fonts.song(17)).lineSpacing(5).foregroundStyle(Ink.text).lineLimit(3)
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                // 那本书不在本机:卡里只剩一个书名太空,写出落点那几个字并交代一句
                if let k = loc.k, !k.isEmpty { Text(k).font(Fonts.song(17, bold: true)).foregroundStyle(accent).lineLimit(2) }
                Text("那本书还没放上书桌，放上后这里摘原文、可去那里").font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
            }
            if local, let go {
                Button { go(loc) } label: {
                    HStack(spacing: 4) {
                        Text("去那里").font(Fonts.sys(13.5, weight: .semibold))
                        Image(systemName: "arrow.right").font(Fonts.sys(11, weight: .bold))
                    }
                    .foregroundStyle(accent)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(accent.opacity(0.1), in: Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("去那里：" + place)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
    }
}

/// 一行小标题(拆这一卷的三问、破绽卡的「依据」)。
private struct ForgeryHead: View {
    let text: String
    var body: some View {
        Text(text).font(Fonts.sys(12.5, weight: .semibold)).kerning(2).foregroundStyle(Color.inkWarn)
            .accessibilityAddTraits(.isHeader)
    }
}

// MARK: 拆这一卷

/// 「拆这一卷」:它说了什么 · 它依附什么(带落点的可点去看,跨书的走跨书)· 偷换在哪 · 怎么识破(有才出)。
/// 顶上小字「拆这一卷 · 辨伪」,底下一行常驻「伪书的标本,读来辨伪,不读来用。」
struct StudyDissectPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let ch: Int
    let accent: Color
    var jump: (StudyPack.Loc) -> Void

    var body: some View {
        if let d = study.dissect(ch: ch) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(ForgeryText.dissect + " · 辨伪").font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(Color.inkWarn)
                        Text(pack.map { StudyPlace.name(book, $0, ch: ch) } ?? "第\(Numerals.chinese(ch))\(book.unit)")
                            .font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text)
                            .accessibilityAddTraits(.isHeader)
                    }
                    section(ForgeryText.says) { para(d.says) }
                    if !d.leans.isEmpty {
                        section(ForgeryText.leans) {
                            VStack(alignment: .leading, spacing: 10) {
                                ForEach(Array(d.leans.enumerated()), id: \.offset) { _, l in lean(l) }
                            }
                        }
                    }
                    section(ForgeryText.swap) { para(d.swap) }
                    if let s = d.spot, !s.isEmpty { section(ForgeryText.spot) { para(s) } }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 24)
                .frame(maxWidth: .infinity)
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                Text(ForgeryText.motto).font(Fonts.sys(13, weight: .medium)).foregroundStyle(Color.inkWarn)
                    .frame(maxWidth: .infinity).padding(.vertical, 12)
                    .background(alignment: .top) {
                        // 底色铺到屏底(home 条那一截):滚动的正文不从这一行下面露出来
                        Ink.paper.overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }.ignoresSafeArea(edges: .bottom)
                    }
            }
        }
    }

    private func section<C: View>(_ title: String, @ViewBuilder _ c: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForgeryHead(text: title)
            c()
        }
    }

    private func para(_ t: String) -> some View {
        Text(t).font(Fonts.sys(16.5)).lineSpacing(6).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder private func lean(_ l: StudyPack.Dissect.Lean) -> some View {
        if let at = l.at {
            VStack(alignment: .leading, spacing: 6) {
                Text(l.note).font(Fonts.sys(15, weight: .medium)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                LocExcerpt(book: book, pack: pack, loc: at, accent: accent, go: jump)
            }
        } else {
            // 站内没有原文的(《汉书》《旧唐书》书桌未收):只写它说的那一句,不引原话
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Circle().fill(Ink.faint).frame(width: 5, height: 5)
                Text(l.note).font(Fonts.sys(15)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
        }
    }
}

// MARK: 破绽卡

/// 一处破绽:类型名、被标的那几个字、说明;依据——basis.at 给对方原文两三行(可去那里),basis.quote 排成引文注「站内导读」;
/// 挂了手法的给一个小签,点了在同一张表单里看那张手法卡。用说明卡的表单(按内容高):手法卡要能接着点、点了能退回来。
struct StudyFlawPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let index: Int
    let accent: Color
    @Binding var measured: CGFloat
    var openCard: (String) -> Void
    var jump: (StudyPack.Loc) -> Void

    var body: some View {
        if let f = study.flaws[safe: index] {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("破绽").font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(Color.inkWarn)
                    Text(f.kindName).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    if let k = f.at.k, !k.isEmpty {
                        Text("「\(k)」").font(Fonts.song(17)).foregroundStyle(Ink.soft).lineSpacing(5).fixedSize(horizontal: false, vertical: true)
                            .accessibilityLabel("标在「\(k)」")
                    }
                    if let n = f.note, !n.isEmpty {
                        Text(n).font(Fonts.sys(17, weight: .medium)).lineSpacing(5).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                    }
                    if let b = f.basis, b.at != nil || !(b.quote ?? "").isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            ForgeryHead(text: "依据")
                            if let at = b.at { LocExcerpt(book: book, pack: pack, loc: at, accent: accent, go: jump) }
                            if let q = b.quote, !q.isEmpty { DaoduQuote(quote: q) }
                        }
                        .padding(.top, 2)
                    }
                    // 这句里的字词:破绽排在注释之前(PagedReader.tapped),句里的注就列在这里,免得点不到
                    let words = Self.notes(pack, f.at)
                    if !words.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            ForgeryHead(text: "这句里的字词")
                            ForEach(words, id: \.k) { n in
                                (Text(n.k).font(Fonts.song(15, bold: true)).foregroundColor(Ink.text)
                                 + Text((n.r.map { "(\($0))" } ?? "") + "  " + n.d).font(Fonts.sys(14.5, for: n.d)).foregroundColor(Ink.soft))
                                    .lineSpacing(4).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .padding(.top, 2)
                    }
                    if let tk = f.trickCard, let c = study.card(tk) {
                        Button { openCard(tk) } label: {
                            HStack(spacing: 6) {
                                Text("手法").font(Fonts.sys(12, weight: .semibold)).foregroundStyle(Color.inkWarn)
                                Text(c.name ?? tk).font(Fonts.song(15)).foregroundStyle(Ink.text)
                                Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold)).foregroundStyle(Ink.faint)
                            }
                            .padding(.horizontal, 12).padding(.vertical, 7)
                            .background(Color.inkWarn.opacity(0.09), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("手法：" + (c.name ?? tk))
                        .padding(.top, 2)
                    }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(24)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

extension StudyFlawPage {
    /// 被标的那几个字里的注(该段的注里,词落在 at.k 之内的;不带 k 的破绽不列)。按在句中出现的先后排,至多六条。
    static func notes(_ pack: BookPack?, _ at: StudyPack.Loc) -> [Note] {
        guard let k = at.k, !k.isEmpty, let seg = at.seg, let ns = pack?.chapter(at.ch)?.segs[safe: seg]?.n else { return [] }
        var seen = Set<String>()
        let hit = ns.compactMap { n -> (Int, Note)? in
            guard !n.k.isEmpty, seen.insert(n.k).inserted, let r = k.range(of: n.k) else { return nil }
            return (k.distance(from: k.startIndex, to: r.lowerBound), n)
        }
        return hit.sorted { $0.0 < $1.0 }.prefix(6).map(\.1)
    }
}

// MARK: 书首页:凭什么说它是伪书 · 五部同一个模子

/// 「这本书的形」里排在结构图前面的两组(读法包 indexes 的 evidence 与 tricks):每张卡一行,名字 + brief,点了出卡。
/// 顶上常驻一句「伪书的标本,读来辨伪,不读来用。」
struct ForgeryShapeGroups: View {
    let study: StudyPack
    let accent: Color
    let showCard: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .top, spacing: 8) {
                Image(systemName: "exclamationmark.triangle").font(Fonts.sys(12.5, weight: .semibold)).foregroundStyle(Color.inkWarn)
                Text(ForgeryText.motto).font(Fonts.sys(14, weight: .medium)).foregroundStyle(Color.inkWarn)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
            if let ev = study.index("evidence") { group(ForgeryText.evidence, ev) }
            if let tk = study.index("tricks") { group(ForgeryText.tricks, tk) }
        }
    }

    private func group(_ title: String, _ ix: StudyPack.Index) -> some View {
        let rows = ix.items.filter { $0.card.flatMap { study.card($0) } != nil }
        return VStack(alignment: .leading, spacing: 8) {
            Text(title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
            VStack(spacing: 0) {
                ForEach(Array(rows.enumerated()), id: \.offset) { i, it in
                    if i > 0 { Rectangle().fill(Ink.line).frame(height: 0.5) }
                    row(it)
                }
            }
            .padding(.horizontal, 14)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Ink.line, lineWidth: 0.5))
        }
    }

    private func row(_ it: StudyPack.IndexItem) -> some View {
        let key = it.card ?? ""
        let c = study.card(key)
        let name = c?.name ?? it.title
        return Button { showCard(key) } label: {
            HStack(alignment: .top, spacing: 10) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(name).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    if let b = c?.brief, !b.isEmpty {
                        Text(b).font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineSpacing(2)
                            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint).padding(.top, 5)
            }
            .padding(.vertical, 11)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(name + ((c?.brief).map { "。" + $0 } ?? ""))
        .accessibilityHint("看这张卡")
        .accessibilityAddTraits(.isButton)
    }
}
