import SwiftUI

// 周易 · 六爻走一遍(规格 docs/desk-reading-spec.md §6.20;真源 desk-learn/yao.json,读法包 yao):
// 左边一卦六爻自下而上,点一爻(或「往上一爻」)看这一爻是什么处境、比下面那一爻变了什么。六爻本不是一条线的,题上写明「六种处境」。

struct YaoWalkView: View {
    let w: StudyPack.YaoWalk
    let binary: String
    let accent: Color
    var start: Int = 1
    var jump: (StudyPack.Loc) -> Void
    @State private var pos = 1
    @State private var artTick = 0
    @Environment(\.colorScheme) private var scheme
    @Environment(\.horizontalSizeClass) private var hsc

    private var step: StudyPack.YaoWalk.Step { w.steps[pos - 1] }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if hsc == .regular, w.art != nil {
                HStack(alignment: .top, spacing: 22) { picture.frame(maxWidth: 340); head }
            } else { picture; head }
            walk
        }
        .onAppear {
            pos = min(6, max(1, start))
            #if DEBUG
            if let p = ProcessInfo.processInfo.environment["DESK_YAO"].flatMap(Int.init), (1...6).contains(p) { pos = p }
            #endif
        }
        .onReceive(NotificationCenter.default.publisher(for: ArtStore.tuArrived)) { _ in artTick += 1 }
    }

    private var image: UIImage? {
        _ = artTick
        guard let k = w.art, let b = Library.shared.book("yijing") else { return nil }
        return ArtStore.shared.image(b, .tu(k))
    }

    @ViewBuilder private var picture: some View {
        if w.art != nil {
            VStack(alignment: .leading, spacing: 6) {
                Color.clear.aspectRatio(1.5, contentMode: .fit)
                    .overlay {
                        ZStack {
                            Rectangle().fill(accent.opacity(0.06))
                            if let img = image { Image(uiImage: img).resizable().scaledToFill().opacity(scheme == .dark ? 0.78 : 1) }
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                if let c = w.caption { Text(c).font(Fonts.sys(12.5, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("插图" + (w.caption.map { "\u{FF1A}" + $0 } ?? ""))
        }
    }

    private var head: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text(w.isLine ? "一步一步往上走" : "六种处境\u{FF0C}并排看").font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                .padding(.horizontal, 8).padding(.vertical, 3).background(accent.opacity(0.1), in: Capsule())
            Text(w.title).font(Fonts.song(21, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            Text(w.say).font(Fonts.sys(15, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    private var walk: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 14) {
                VStack(spacing: 0) { ForEach((1...6).reversed(), id: \.self) { bar($0) } }
                VStack(alignment: .leading, spacing: 9) {
                    Text(GuaRules.analyze(pos, binary)?.title ?? "").font(Fonts.song(20, bold: true, grow: Fonts.growGrid)).foregroundStyle(accent)
                    formQuote(step.k, accent: accent, size: 17)
                    Text(step.now).font(Fonts.sys(16, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                    if pos > 1, let t = step.turn {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("比下面那一爻").font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                            Text(t).font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(3.5).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    if pos == 6, let a = w.all {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(binary == "111111" ? "用九" : "用六").font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                            Text(a).font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(3.5).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                .id(pos)
                .transition(.opacity)
                .frame(maxWidth: .infinity, alignment: .topLeading)
            }
            HStack(spacing: 10) {
                Button { go(pos == 6 ? 1 : pos + 1) } label: {
                    Label(pos == 6 ? "从头再走" : "往上一爻", systemImage: pos == 6 ? "arrow.counterclockwise" : "arrow.up")
                        .font(Fonts.sys(15.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 46).background(accent, in: RoundedRectangle(cornerRadius: 13))
                }
                .buttonStyle(.plain)
                Button { jump(StudyPack.Loc(ch: w.ch, seg: step.seg, k: step.k)) } label: {
                    Text("读这一爻").font(Fonts.sys(15, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                        .padding(.horizontal, 16).frame(minHeight: 46).background(accent.opacity(0.1), in: RoundedRectangle(cornerRadius: 13))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(14)
        .background(accent.opacity(0.05), in: RoundedRectangle(cornerRadius: 16))
    }

    /// 一爻:走到了的染色;没走到的淡(六种处境并排的不分走没走到)。
    private func bar(_ p: Int) -> some View {
        let on = p == pos, passed = w.isLine && p < pos
        return Button { go(p) } label: {
            HexBar(yang: GuaRules.analyze(p, binary)?.isYang ?? false, width: 72, height: on ? 13 : 9, color: on ? accent : passed ? accent.opacity(0.45) : Ink.faint.opacity(0.45))
                .frame(width: 84, height: 44)
                .background { if on { RoundedRectangle(cornerRadius: 9).fill(accent.opacity(0.1)) } }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(GuaRules.analyze(p, binary)?.title ?? "")
        .accessibilityValue(w.steps[p - 1].now)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func go(_ p: Int) {
        guard p != pos else { return }
        UISelectionFeedbackGenerator().selectionChanged()
        withAnimation(KitMotion.fade(0.22)) { pos = p }
    }
}

/// 一卦章末的入口:「六爻走一遍 · 一只雁从水边飞到山上」。
struct YaoWalkEntry: View {
    let w: StudyPack.YaoWalk
    let binary: String
    let accent: Color
    let open: () -> Void
    var body: some View {
        Button(action: open) {
            HStack(spacing: 14) {
                HexFigure(binary: binary, width: 34, bar: 4, gap: 3) { accent.opacity(0.25 + 0.125 * Double($0)) }
                VStack(alignment: .leading, spacing: 3) {
                    Text("六爻走一遍").font(Fonts.sys(12.5, weight: .semibold)).foregroundStyle(accent)
                    Text(w.title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(accent)
            }
            .padding(14).background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 14)).contentShape(RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}
