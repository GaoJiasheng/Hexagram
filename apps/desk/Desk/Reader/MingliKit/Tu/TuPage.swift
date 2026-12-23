import SwiftUI

/// 点开一张原文旁的图:同一张图放大,上面照引它讲的那几个字(点了回到书里那一段),下面接到能动手看的件。
struct TuPage: View {
    let book: BookInfo
    let pack: BookPack
    let study: StudyPack
    let tu: Tu
    let accent: Color
    @Binding var measured: CGFloat
    var push: (StudyRoute) -> Void
    var jump: (StudyPack.Loc) -> Void
    @State private var width: CGFloat = 0

    private var segText: String? { pack.chapters.first { $0.no == tu.ch }?.segs[safe: tu.seg]?.o }

    /// 接着能动手看的件:命例图 → 命例盘;一景 → 调候矩阵那一格;占例 → 起卦演算;数据里写了 more 的按它。
    private var more: (label: String, route: StudyRoute)? {
        switch tu.kind {
        case .pan:
            if let i = study.pillars.firstIndex(where: { $0.ch == tu.ch && $0.kind == "case" && $0.pillars == (tu.d["p"]?.strings ?? []) }) { return ("排成盘细看", .pillar(i)) }
        case .tiyong: if let i = tu.d["ex"]?.int { return ("看这一卦怎么起出来", .qigua(i)) }
        case .scene:
            if book.id == "qiongtong", let g = tu.d["main"]?.string, let z = tu.d["zhi"]?.string { return ("在调候表里看这一格", .form("tiaohou:\(g):\(z)")) }
        default: break
        }
        if let i = study.figs.firstIndex(where: { $0.ch == tu.ch && $0.seg == tu.seg }) { return ("转动着看\u{FF1A}" + (FigKit(rawValue: study.figs[i].kit)?.title ?? "图"), .fig(i)) }
        return nil
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("这一段的图").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent).accessibilityHidden(true)
                if width > 0 {
                    TuView(tu: tu, ctx: TuCtx(width: width, u: min(1.35, max(1, width / 400)), accent: accent, accent2: book.theme.accent2Color, study: study, pack: pack))
                        .accessibilityElement(children: .ignore).accessibilityLabel(tu.spoken)
                }
                if let o = segText {
                    Button { jump(StudyPack.Loc(ch: tu.ch, seg: tu.seg, k: tu.k.isEmpty ? nil : tu.k)) } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text(StudyPlace.excerpt(o, k: tu.k, accent: accent, size: 15)).font(Fonts.song(15)).foregroundStyle(Ink.soft)
                                .lineLimit(4).multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(accent)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 10)
                        .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("原文" + FW.colon + o).accessibilityHint("回到书里这一段")
                }
                if let m = more {
                    Button { push(m.route) } label: {
                        Text(m.label + " \u{203A}").font(Fonts.sys(15, weight: .semibold)).foregroundStyle(accent)
                            .padding(.vertical, 8).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                Text("图照这一段原文的意思画\u{FF0C}只讲书里怎么说\u{3002}").font(Fonts.sys(12)).foregroundStyle(Ink.faint)
            }
            .frame(maxWidth: 640, alignment: .leading)
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
            .padding(24)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
