import SwiftUI
import UIKit

// 叠章对照(规格 docs/desk-reading-spec.md §5.1 L;诗经):诗题右边一个细线的「叠」字小章,点了出这张表单。
// 表单只是对照,不加解说:顶上一行写「三章，只换六个字」,下一行按章列出换掉的字(小字章号打头、组间空开);各章并排(手机上下排、iPad 宽度够时左右成列),
// 相同的字淡、换掉的字加重(书的强调色 + 粗一档),不叠的章整章照常排、章首标「此章不叠」。章首「一章」「二章」可点,回正文落到那一章。

/// 「叠」字小章:细线圆角框里一个「叠」字。阅读页的诗题后(TextKit 附件)、诗级目录的诗名后都用这一个样子——
/// 与注释的点线、互指的实线、破绽的波浪线都不是一类东西(那三样画在字下,它是字旁一枚小章)。
enum StanzaBadge {
    /// 画成黑色的图,由调用处 withTintColor 上色(深浅外观跟着主题色走)。char:框里的字(命理书命例后的「盘」同一个样子)。
    static func image(side: CGFloat, char: String = "叠") -> UIImage {
        let size = CGSize(width: ceil(side), height: ceil(side))
        return UIGraphicsImageRenderer(size: size).image { _ in
            let lw = max(0.8, side * 0.07)
            let box = CGRect(origin: .zero, size: size).insetBy(dx: lw / 2 + 0.3, dy: lw / 2 + 0.3)
            UIColor.black.setStroke()
            let path = UIBezierPath(roundedRect: box, cornerRadius: side * 0.22)
            path.lineWidth = lw
            path.stroke()
            let font = UIFont.systemFont(ofSize: side * 0.64, weight: .medium)
            let s = NSAttributedString(string: char, attributes: [.font: font, .foregroundColor: UIColor.black])
            let ts = s.size()
            s.draw(at: CGPoint(x: (size.width - ts.width) / 2, y: (size.height - ts.height) / 2))
        }
    }

    /// 排版里用的附件(连同前面一个细空格):与小「i」同一个高低。
    static func attachment(side: CGFloat, color: UIColor, char: String = "叠") -> NSAttributedString {
        let att = NSTextAttachment()
        att.image = image(side: side, char: char).withTintColor(color, renderingMode: .alwaysOriginal)
        att.bounds = CGRect(x: 0, y: -side * 0.12, width: side, height: side)
        let m = NSMutableAttributedString(string: "\u{2009}")
        m.append(NSAttributedString(attachment: att))
        return m
    }
}

/// 诗级目录里诗名后的同一枚小章(SwiftUI)。
struct StanzaBadgeView: View {
    let accent: Color
    var side: CGFloat = 15
    var body: some View {
        Text("叠").font(.system(size: side * 0.64, weight: .medium)).foregroundStyle(accent.opacity(0.85))
            .frame(width: side, height: side)
            .overlay(RoundedRectangle(cornerRadius: side * 0.22).stroke(accent.opacity(0.75), lineWidth: max(0.8, side * 0.06)))
            .accessibilityLabel("重章")
    }
}

/// 叠章对照的表单一层(StudyRoute.stanza)。ch:章号;seg:诗题段(或诗里的任一段)。
struct StudyStanzaPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let ch: Int
    let seg: Int
    let accent: Color
    @Binding var measured: CGFloat
    var jump: (StudyPack.Loc) -> Void
    /// iPad:表单在 iPad 上是 form sheet,里面的水平尺寸类是 compact,不能拿它判——按设备判,再看宽度够不够。
    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }
    @State private var width: CGFloat = 0

    private static let size: CGFloat = 19       // 原文字号
    private static let gap: CGFloat = 26         // 列与列之间

    var body: some View {
        if let p = study.poem(ch: ch, titleSeg: seg) ?? study.poem(ch: ch, seg: seg), let c = pack?.chapters[safe: ch - 1] {
            let r = StanzaCompare.compare(p) { c.segs[safe: $0]?.o }
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    header(p, c, r)
                    if !r.swaps.isEmpty { swapRow(r) }
                    stanzas(r)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
                        .padding(.top, 6)
                }
                .frame(maxWidth: pad ? 1000 : 640, alignment: .leading)
                .padding(24)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    /// 诗名:诗题段去掉书名号。
    static func name(_ c: Chapter, _ p: StudyPack.Stanza) -> String {
        (c.segs[safe: p.title]?.o ?? "").replacingOccurrences(of: "《", with: "").replacingOccurrences(of: "》", with: "")
    }

    private func header(_ p: StudyPack.Stanza, _ c: Chapter, _ r: StanzaCompare.Result) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("叠章对照" + (c.title.isEmpty ? "" : " · " + c.title)).font(.system(size: 13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
            Text(Self.name(c, p)).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
            Text(StanzaCompare.summary(stanzas: r.stanzas.count, swaps: r.swaps.count, repeating: r.stanzas.filter(\.repeats).count))
                .font(.system(size: 16, weight: .medium)).foregroundStyle(Ink.soft)
        }
    }

    /// 换掉的字:按章分组(小字章号 + 字),组与组之间空开。
    private func swapRow(_ r: StanzaCompare.Result) -> some View {
        let groups = r.stanzas.filter { !$0.swapped.isEmpty }
        // 组与组之间只留间隔(折行时细竖线会落在行首,反倒像多一组);每组前的小字章号分得开哪章换成了哪个
        return ChipFlow(spacing: 20) {
            ForEach(groups, id: \.index) { s in
                HStack(spacing: 6) {
                    Text(Numerals.chinese(s.index + 1)).font(.system(size: 11.5, weight: .semibold)).foregroundStyle(Ink.faint)
                    Text(s.swapped.map(String.init).joined(separator: " ")).font(Fonts.song(18, bold: true)).foregroundStyle(swapColor)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("换掉的字：" + groups.map { "\(Numerals.chinese($0.index + 1))章" + $0.swapped.map(String.init).joined(separator: "、") }.joined(separator: "；"))
    }

    // MARK: 各章

    @ViewBuilder private func stanzas(_ r: StanzaCompare.Result) -> some View {
        let n = r.stanzas.count
        // 一列多宽:最长一行的字数 × 字号(宋体方块字),再留一点
        let longest = r.stanzas.flatMap(\.lines).map(\.count).max() ?? 4
        let colW = max(96, CGFloat(longest) * Self.size * 1.04 + 6)
        let fit = width > 0 ? Int((width + Self.gap) / (colW + Self.gap)) : 0
        if pad, n >= 2, fit >= 2 {
            // 宽度够:左右成列,同一行对齐(各行同一个字号、不折行,行高一样)。放不下的分几排,每排章数尽量匀
            let bands = Int(ceil(Double(n) / Double(fit)))
            let per = Int(ceil(Double(n) / Double(bands)))
            VStack(alignment: .leading, spacing: 28) {
                ForEach(Array(stride(from: 0, to: n, by: per)), id: \.self) { a in
                    HStack(alignment: .top, spacing: Self.gap) {
                        ForEach(r.stanzas[a..<min(a + per, n)], id: \.index) { s in
                            column(s, columns: true).frame(width: colW, alignment: .leading)
                        }
                    }
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 20) {
                ForEach(r.stanzas, id: \.index) { s in column(s, columns: false) }
            }
        }
    }

    private func column(_ s: StanzaCompare.Stanza, columns: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Button { jump(StudyPack.Loc(ch: ch, seg: s.segs.lowerBound)) } label: {
                HStack(spacing: 6) {
                    Text("\(Numerals.chinese(s.index + 1))章").font(.system(size: 12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                    if !s.repeats { Text("此章不叠").font(.system(size: 12)).foregroundStyle(Ink.faint) }
                    Image(systemName: "chevron.right").font(.system(size: 9, weight: .bold)).foregroundStyle(Ink.faint)
                }
                .frame(height: 20)
                .padding(.vertical, 4).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            ForEach(Array(s.lines.enumerated()), id: \.offset) { _, l in
                Text(line(l)).lineLimit(columns ? 1 : nil).minimumScaleFactor(columns ? 0.7 : 1)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: columns ? nil : .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Self.spoken(s))
        .accessibilityHint("回正文,落到这一章")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { jump(StudyPack.Loc(ch: ch, seg: s.segs.lowerBound)) }
    }

    /// 读屏:「二章：……；换了：有」;不叠的章「……；此章不叠」。
    static func spoken(_ s: StanzaCompare.Stanza) -> String {
        let head = "\(Numerals.chinese(s.index + 1))章\u{FF1A}" + s.text
        if !s.repeats { return head + "\u{FF1B}此章不叠" }
        return head + "\u{FF1B}换了\u{FF1A}" + (s.swapped.isEmpty ? "没有" : s.swapped.map(String.init).joined(separator: "\u{3001}"))
    }

    /// 换掉的字:书的强调色;深色外观再提亮一档(主题色在深色里本就提过 0.32,与淡下去的字挨着仍嫌不够分明)。
    private var swapColor: Color {
        let c = UIColor(hex: book.theme.accent)
        return Color(UIColor { $0.userInterfaceStyle == .dark ? c.lifted(0.55) : c })
    }

    /// 一行:相同的字淡、换掉的字加重,不叠的章照常,标点照常(淡一档,与字分开)。
    private func line(_ gs: [StanzaCompare.Glyph]) -> AttributedString {
        var out = AttributedString()
        for g in gs {
            var a = AttributedString(String(g.ch))
            switch g.mark {
            case .same: a.font = Fonts.song(Self.size); a.foregroundColor = Ink.faint
            case .swap: a.font = Fonts.song(Self.size, bold: true); a.foregroundColor = swapColor
            case .plain: a.font = Fonts.song(Self.size); a.foregroundColor = Ink.text
            case .punct: a.font = Fonts.song(Self.size); a.foregroundColor = Ink.soft
            }
            out += a
        }
        return out
    }
}
