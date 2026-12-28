import SwiftUI

// 沉浸阅读一屏的解说:段旨 · 译文(默认展开,可收起,记在本机)· 注(词 · 读音 · 释义,详注点开就地展开;
// 概念、典故点了进卡)· 互见 · 破绽(伪书)。都只取这一屏里的那几段。

/// 解说区里点了要开的东西(交给沉浸页开表单 / 跳转)。
enum ZenAction {
    case study(StudyRoute)
    case jump(StudyPack.Loc)
}

/// 这一屏解说的内容(由沉浸页按这一屏算好传进来)。
struct ZenGloss {
    struct NoteItem: Identifiable {
        var ref: ZenNoteRef
        var note: Note
        var concept: (id: String, name: String)?
        var allusions: [(id: String, name: String)]
        var id: String { ref.key }
    }
    /// here:这一屏这头挂在哪几个字上;there:对面那一处的几个字(同一章里几条互见指向同一个地方时,靠这两样分得开)。
    struct Link: Identifiable { var id: String; var kind: String; var name: String; var loc: StudyPack.Loc; var here: String? = nil; var there: String? = nil }
    struct Flaw: Identifiable { var id: Int; var kind: String; var note: String? }

    var gists: [String] = []
    var trans: String?
    var transWhole = false
    /// 原文旁的图(规格 §6.14):落在这一屏的字里的几张。
    var tus: [Tu] = []
    var notes: [NoteItem] = []
    var links: [Link] = []
    var flaws: [Flaw] = []
    var disclaimers: [String] = []

    var isEmpty: Bool { gists.isEmpty && trans == nil && tus.isEmpty && notes.isEmpty && links.isEmpty && flaws.isEmpty && disclaimers.isEmpty }
}

struct ZenPanel: View {
    @State private var wholeOpen = false
    let gloss: ZenGloss
    let accent: Color
    let book: String
    let ch: Int
    /// 原文字号(解说的字号随它定一档)
    let base: CGFloat
    @Binding var showTrans: Bool
    @Binding var focus: ZenNoteRef?
    var onAction: (ZenAction) -> Void
    var onTouch: () -> Void
    @State private var open: Set<String> = []

    private var body1: CGFloat { min(21, max(16, base * 0.46)) }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 26) {
                    if !gloss.disclaimers.isEmpty { DisclaimerBanner(lines: gloss.disclaimers, compact: true) }
                    if !gloss.gists.isEmpty { gistBlock }
                    if let t = gloss.trans { transBlock(t) }
                    if !gloss.tus.isEmpty { ZenTus(tus: gloss.tus, book: book, ch: ch, accent: accent, base: body1) { onTouch(); onAction(.study(.tu(ch, $0))) } }
                    if !gloss.notes.isEmpty { notesBlock }
                    if !gloss.flaws.isEmpty { flawsBlock }
                    if !gloss.links.isEmpty { linksBlock }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .scrollIndicators(.hidden)
            .onChange(of: focus) { _, f in
                guard let f else { return }
                withAnimation(.easeInOut(duration: 0.3)) { proxy.scrollTo(f.key, anchor: .center) }
            }
        }
    }

    // MARK: 段旨

    private var gistBlock: some View {
        VStack(alignment: .leading, spacing: 6) {
            label("这一段讲")
            ForEach(Array(gloss.gists.enumerated()), id: \.offset) { _, g in
                Text(g).font(Fonts.song(body1 - 1)).lineSpacing(5).foregroundStyle(Ink.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: 译文

    private func transBlock(_ t: String) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Button {
                onTouch()
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                withAnimation(.easeInOut(duration: 0.22)) { showTrans.toggle() }
            } label: {
                HStack(spacing: 8) {
                    label(gloss.transWhole ? "整段译文" : "译文")
                    Image(systemName: "chevron.down").font(Fonts.sys(11, weight: .bold)).foregroundStyle(accent)
                        .rotationEffect(.degrees(showTrans ? 0 : -90))
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 30).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(gloss.transWhole ? "整段译文" : "译文")
            .accessibilityValue(showTrans ? "展开" : "收起")
            .accessibilityHint(showTrans ? "收起译文" : "展开译文")
            if showTrans {
                if gloss.transWhole {
                    // 整段译文:这一屏只是长段的一截,整段铺开会把注压到底下去——先露四行,要看再展开
                    Text("这一段切成了几屏，译文的句子与原文对不上，给的是整段。")
                        .font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                    Text(t).font(Fonts.song(body1 + 1)).lineSpacing(body1 * 0.5).foregroundStyle(Ink.text)
                        .lineLimit(wholeOpen ? nil : 4)
                        .textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)
                        .transition(.opacity.combined(with: .move(edge: .top)))
                    Button {
                        onTouch()
                        withAnimation(.easeInOut(duration: 0.22)) { wholeOpen.toggle() }
                    } label: {
                        HStack(spacing: 4) {
                            Text(wholeOpen ? "收起整段" : "展开整段").font(Fonts.sys(13, weight: .semibold))
                            Image(systemName: wholeOpen ? "chevron.up" : "chevron.down").font(Fonts.sys(10, weight: .bold))
                        }
                        .foregroundStyle(accent).frame(minHeight: 32).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                } else {
                    Text(t).font(Fonts.song(body1 + 1)).lineSpacing(body1 * 0.5).foregroundStyle(Ink.text)
                        .textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)
                        .transition(.opacity.combined(with: .move(edge: .top)))
                }
            }
        }
    }

    // MARK: 注

    private var notesBlock: some View {
        VStack(alignment: .leading, spacing: 4) {
            label("注 · \(gloss.notes.count)")
                .padding(.bottom, 6)
            ForEach(gloss.notes) { n in noteRow(n).id(n.ref.key) }
        }
    }

    private func noteRow(_ n: ZenGloss.NoteItem) -> some View {
        let on = focus == n.ref
        let expanded = open.contains(n.id)
        return VStack(alignment: .leading, spacing: 8) {
            Button {
                onTouch()
                withAnimation(.easeOut(duration: 0.18)) { focus = on ? nil : n.ref }
            } label: {
                VStack(alignment: .leading, spacing: 5) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(n.note.k).font(Fonts.song(body1 + 2, bold: true)).foregroundStyle(on ? accent : Ink.text)
                        if let r = n.note.r { Text(r).font(Fonts.num(13, weight: .medium)).foregroundStyle(accent) }
                        Spacer(minLength: 0)
                    }
                    Text(n.note.d).font(Fonts.sys(body1 - 1, for: n.note.d)).lineSpacing(4).foregroundStyle(Ink.text)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityElement(children: .combine)
            .accessibilityHint("在原文里标出这个词")
            if let x = n.note.x {
                if expanded {
                    HStack(alignment: .top, spacing: 12) {
                        RoundedRectangle(cornerRadius: 2).fill(accent.opacity(0.6)).frame(width: 3)
                        Text(x).font(Fonts.sys(body1 - 2, for: x)).lineSpacing(6).foregroundStyle(Ink.soft)
                            .textSelection(.enabled)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .transition(.opacity)
                }
                Button {
                    onTouch()
                    withAnimation(.easeInOut(duration: 0.2)) { if expanded { open.remove(n.id) } else { open.insert(n.id) } }
                } label: {
                    HStack(spacing: 4) {
                        Text(expanded ? "收起详注" : "详注").font(Fonts.sys(13, weight: .semibold))
                        Image(systemName: expanded ? "chevron.up" : "chevron.down").font(Fonts.sys(10, weight: .bold))
                    }
                    .foregroundStyle(accent).frame(minHeight: 28).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(expanded ? "收起\(n.note.k)的详注" : "展开\(n.note.k)的详注")
            }
            if n.concept != nil || !n.allusions.isEmpty {
                FlowChips(spacing: 8) {
                    if let c = n.concept { chip("概念", c.name) { onAction(.study(.concept(c.id))) } }
                    ForEach(n.allusions, id: \.id) { a in
                        chip("典故", a.name) { onAction(.study(.allusion(a.id, here: StudyPack.Loc(ch: ch, seg: n.ref.seg, k: n.note.k)))) }
                    }
                }
            }
        }
        .padding(.vertical, 12).padding(.horizontal, 14)
        .background(on ? accent.opacity(0.09) : .clear, in: RoundedRectangle(cornerRadius: 14))
        .overlay(alignment: .bottom) { if !on { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.horizontal, 14) } }
    }

    // MARK: 破绽 · 互见

    private var flawsBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            label("⚠ 破绽", color: .inkWarn)
            ForEach(gloss.flaws) { f in
                row(icon: "exclamationmark.triangle", title: f.kind, sub: f.note, tint: .inkWarn) { onAction(.study(.flaw(f.id))) }
            }
        }
    }

    private var linksBlock: some View {
        VStack(alignment: .leading, spacing: 8) {
            label("互见")
            ForEach(gloss.links) { l in
                row(icon: "arrow.turn.down.right", title: l.kind + " · " + l.name, sub: Self.linkSub(l), tint: accent) { onAction(.jump(l.loc)) }
            }
        }
    }

    /// 「潜龙」→「潜龙勿用，下也」:两头各取几个字;太长的截断。
    static func linkSub(_ l: ZenGloss.Link) -> String? {
        func q(_ s: String?) -> String? {
            guard let s = s?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { return nil }
            return "「" + (s.count > 18 ? String(s.prefix(17)) + "…" : s) + "」"
        }
        switch (q(l.here), q(l.there)) {
        case let (h?, t?): return h + " → " + t
        case let (h?, nil): return h
        case let (nil, t?): return "→ " + t
        default: return nil
        }
    }

    // MARK: 小件

    private func label(_ s: String, color: Color? = nil) -> some View {
        Text(s).font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(color ?? accent)
    }

    private func chip(_ kind: String, _ name: String, action: @escaping () -> Void) -> some View {
        Button { onTouch(); action() } label: {
            HStack(spacing: 5) {
                Text(kind).font(Fonts.sys(11.5, weight: .semibold)).foregroundStyle(accent)
                Text(name).font(Fonts.song(14, bold: true)).foregroundStyle(Ink.text)
                Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold)).foregroundStyle(accent)
            }
            .padding(.horizontal, 10).padding(.vertical, 6)
            .background(accent.opacity(0.1), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(kind)\u{FF0C}\(name)")
    }

    private func row(icon: String, title: String, sub: String?, tint: Color, action: @escaping () -> Void) -> some View {
        Button { onTouch(); action() } label: {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Image(systemName: icon).font(Fonts.sys(13, weight: .semibold)).foregroundStyle(tint)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text).lineLimit(2)
                    if let sub, !sub.isEmpty { Text(sub).font(Fonts.sys(13)).foregroundStyle(Ink.soft).lineLimit(3) }
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(tint)
            }
            .padding(.horizontal, 14).padding(.vertical, 11).frame(minHeight: 44)
            .background(tint.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
            .contentShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
    }
}

/// 几枚小签自动折行。
struct FlowChips: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0, maxX: CGFloat = 0
        for s in subviews {
            let z = s.sizeThatFits(.unspecified)
            if x > 0 && x + z.width > w { x = 0; y += row + spacing; row = 0 }
            x += z.width + spacing; row = max(row, z.height); maxX = max(maxX, x - spacing)
        }
        return CGSize(width: min(maxX, w), height: y + row)
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = b.minX, y = b.minY, row: CGFloat = 0
        for s in subviews {
            let z = s.sizeThatFits(.unspecified)
            if x > b.minX && x + z.width > b.maxX { x = b.minX; y += row + spacing; row = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(z))
            x += z.width + spacing; row = max(row, z.height)
        }
    }
}

// MARK: - 图

/// 解说栏里的图:与阅读页里那一张同一份画,按栏宽排;点开是大图。
private struct ZenTus: View {
    let tus: [Tu]
    let book: String
    let ch: Int
    let accent: Color
    let base: CGFloat
    var open: (String) -> Void
    @State private var width: CGFloat = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if width > 0 {
                let w = min(width, 520)
                let ctx = TuCtx(width: w, u: TuCtx.scale(fontSize: base + 4, width: w), accent: accent, accent2: accent, study: StudyStore.pack(book))
                ForEach(tus) { t in
                    Button { open(t.id) } label: { TuView(tu: t, ctx: ctx).contentShape(Rectangle()) }
                        .buttonStyle(.plain)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(t.spoken).accessibilityHint("点开看大图").accessibilityAddTraits([.isButton, .isImage])
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(GeometryReader { g in Color.clear.onAppear { width = g.size.width }.onChange(of: g.size.width) { _, w in width = w } })
    }
}
