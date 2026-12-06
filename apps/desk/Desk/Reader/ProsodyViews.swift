import SwiftUI

// 逐字格律(规格 docs/desk-reading-spec.md §8.8 W1):点阅读页韵文段下的格律行出这一张——一句一行,字下一枚平仄符号,
// 入声字符号下注「入」(仍是仄,今普通话已派入四声),句末韵部小签同色为同部。只摆韵书所记,不判合律与否。

struct StudyProsodyPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let ch: Int
    let seg: Int
    let accent: Color
    @Binding var measured: CGFloat
    var jump: (StudyPack.Loc) -> Void

    private static let size: CGFloat = 21

    var body: some View {
        if let pr = study.prosody, let cfg = pr.chapter(ch), let lines = pr.lines(ch: ch, seg: seg), let c = pack?.chapter(ch), let s = c.segs[safe: seg] {
            let chars = StudyProsody.pair(lines, text: s.o)
            let marks = lines.flatMap(\.marks)
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("逐字格律 · " + StudyProsody.schemeName(cfg.scheme)).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1.5).foregroundStyle(accent)
                        Text(Self.poemName(c, seg: seg)).font(Fonts.song(26, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityAddTraits(.isHeader)
                    }
                    VStack(alignment: .leading, spacing: cfg.tones ? 14 : 10) {
                        ForEach(Array(lines.enumerated()), id: \.offset) { j, l in
                            row(l, chars: chars?[j], prosody: pr, tones: cfg.tones)
                        }
                    }
                    notes(cfg.tones, marks: marks)
                    Button { jump(StudyPack.Loc(ch: ch, seg: seg)) } label: {
                        Label("回正文这一段", systemImage: "arrow.uturn.backward").font(Fonts.sys(14, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                            .frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                .padding(24)
                .frame(maxWidth: 640, alignment: .leading)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    /// 诗名:这一段往前最近的诗题段(唐诗《静夜思》);没有诗题段的书(宋词、元曲一章一首)用章题。
    static func poemName(_ c: Chapter, seg: Int) -> String {
        if let t = (0...min(seg, c.segs.count - 1)).reversed().first(where: { c.segs[$0].kind == "title" }) {
            return c.segs[t].o.replacingOccurrences(of: "《", with: "").replacingOccurrences(of: "》", with: "")
        }
        return c.title
    }

    /// 一句:字(下面一枚符号,入声字再注一个小「入」)+ 句末韵部签。只标韵脚的章:整句一行,句末字加重,后接签。
    @ViewBuilder private func row(_ l: StudyProsody.Line, chars: String?, prosody pr: StudyProsody, tones: Bool) -> some View {
        let color = RhymeColor.of(l.color).map(Color.init)
        let part = pr.partName(l.part)
        HStack(alignment: .center, spacing: 10) {
            if tones && !l.tones.isEmpty {
                let cs = chars.map { Array($0) }
                HStack(alignment: .top, spacing: 4) {
                    ForEach(Array(l.marks.enumerated()), id: \.offset) { i, t in
                        VStack(spacing: 5) {
                            Text(cs?[safe: i].map(String.init) ?? " ").font(Fonts.song(Self.size, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                            ToneDot(tone: t, color: i == l.marks.count - 1 && color != nil ? color! : Ink.soft).frame(width: 12, height: 12)
                            Text(t == .ru ? "入" : " ").font(Fonts.sys(10, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                        }
                        .frame(width: Self.size + 4)
                    }
                }
            } else if let cs = chars {
                (Text(String(cs.dropLast())).foregroundStyle(Ink.text) + Text(cs.last.map(String.init) ?? "").foregroundStyle(color ?? Ink.text).bold())
                    .font(Fonts.song(Self.size - 2, grow: Fonts.growGrid))
            }
            if let part {
                Text(part).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(color ?? Ink.soft)
                    .padding(.horizontal, 7).padding(.vertical, 2)
                    .background((color ?? .clear).opacity(0.12), in: RoundedRectangle(cornerRadius: 4))
                    .overlay(RoundedRectangle(cornerRadius: 4).stroke((color ?? Ink.faint).opacity(0.55), lineWidth: 0.8))
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(pr.spoken(l, chars: chars))
    }

    /// 底下几条交代:只说出现了的符号。
    private func notes(_ tones: Bool, marks: [StudyProsody.Tone]) -> some View {
        var ls: [String] = []
        if tones {
            ls.append("○ 平 · ● 仄 · ◐ 韵书平仄两收 · ◌ 韵书未收。")
            if marks.contains(.ru) { ls.append("下注「入」的是入声字\u{FF1A}韵书作仄\u{FF0C}今普通话已派入四声\u{FF0C}读来或是平声。") }
        }
        ls.append("句末韵部同色为同部\u{FF08}本首之内\u{FF09}\u{FF1B}只出现一次、不与别句同部的不着色。")
        ls.append("依韵书所记\u{FF0C}不判合律与否。")
        return VStack(alignment: .leading, spacing: 5) {
            ForEach(ls, id: \.self) { Text($0).font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
        }
        .padding(.top, 4)
        .accessibilityElement(children: .combine)
    }
}

/// 一枚平仄符号(SwiftUI 版;阅读页上的同样子由 DeskLayoutManager.toneMark 画)。
struct ToneDot: View {
    let tone: StudyProsody.Tone
    let color: Color
    var body: some View {
        switch tone {
        case .ze, .ru: Circle().fill(color)
        case .ping: Circle().strokeBorder(color, lineWidth: 1.6)
        case .duo:
            ZStack {
                Circle().strokeBorder(color, lineWidth: 1.6)
                Circle().fill(color).mask(HStack(spacing: 0) { Rectangle(); Color.clear })
            }
        case .none: Circle().strokeBorder(Ink.faint, style: StrokeStyle(lineWidth: 1.4, dash: [2, 2]))
        }
    }
}
