import SwiftUI

/// 整体封面(宽高 2:3)。插画只画在上半,下半留着纸白——那是留给书名的。这里把书名、署名、门类印补上去,
/// 再加一圈细框和一道书脊的暗影,成一张完整的封面。封面总是纸色(不随深浅色变),像一本真的书。
/// 没有插画的书:纸底上一个淡淡的大字。很小的缩略图(宽不到 70)只留书名。
struct CoverView: View {
    let title: String
    var line: String = ""       // 署名一行:撰人 / 作者
    var mark: String = ""       // 门类印:一个字(易、道、儒……)
    let image: UIImage?
    let theme: BookTheme
    /// 排法:classic 画在上半、书名在下(典籍的淡彩水墨);print 整图满版、书名排在上三分之一的纸白处(观书的套色木刻,
    /// 书包 book.json 写了 coverStyle: "print" 才用——图是照这个排法画的,两样不能错配)。
    var style: Style = .classic
    enum Style { case classic, print }

    private static let paper = Color(red: 0.953, green: 0.902, blue: 0.816)
    private static let ink = Color(red: 0.165, green: 0.149, blue: 0.137)
    private static let soft = Color(red: 0.40, green: 0.365, blue: 0.33)
    private static let seal = Color(red: 0.78, green: 0.28, blue: 0.19)

    /// 书名分行:去掉括注;有间隔号就在那里分;七个字起对半分两行。
    private var lines: [String] {
        var t = title
        if let i = t.firstIndex(where: { "（(".contains($0) }) { t = String(t[..<i]) }
        t = t.trimmingCharacters(in: .whitespaces)
        let parts = t.split(whereSeparator: { "·・".contains($0) }).map { String($0).trimmingCharacters(in: .whitespaces) }
        if parts.count == 2, parts.allSatisfy({ !$0.isEmpty && $0.count <= 8 }) { return parts }
        let cs = Array(t)
        if cs.count <= 6 { return [t] }
        let half = (cs.count + 1) / 2
        return [String(cs[..<half]), String(cs[half...])]
    }

    /// print 排法下书名块的缩放与中心:块的自然高按字号估,可用的地方是「上边留白」到「图顶」之间;放不下就整体缩(不小于 0.6)。
    private func printFit(w: CGFloat, h: CGFloat, fs: CGFloat, lines: Int, small: Bool) -> (scale: CGFloat, centerY: CGFloat) {
        let top = w * 0.085
        let natural = CGFloat(lines) * fs * 1.2 + (small ? 0 : w * 0.04 * 2 + w * 0.01 + w * 0.092)
        let artTop = (image.map { CoverArtTop.ratio($0) } ?? 0.34) * h
        let room = max(natural * 0.6, artTop - w * 0.03 - top)
        let scale = min(1, room / natural)
        return (scale, top + natural * scale / 2)
    }

    var body: some View {
        GeometryReader { g in
            let w = g.size.width, h = g.size.height
            let small = w < 70
            let ls = lines
            let n = CGFloat(max(ls.map(\.count).max() ?? 1, 2))
            let fs = ls.count == 1 ? min(w * (style == .print ? 0.175 : 0.19), w * 0.80 / n) : min(w * (style == .print ? 0.125 : 0.145), w * 0.80 / n)
            ZStack {
                Self.paper
                if let image {
                    Image(uiImage: image).resizable().scaledToFill().frame(width: w, height: h).clipped()
                } else {
                    // 没有插画:上半一抹主题色的淡晕,当中一个大字
                    LinearGradient(colors: [theme.accentColor.opacity(0.16), theme.accentColor.opacity(0)], startPoint: .top, endPoint: .center)
                    Text(String(ls.first?.prefix(1) ?? ""))
                        .font(Fonts.song(w * 0.56, bold: true, grow: Fonts.fixed)).foregroundStyle(theme.accentColor.opacity(0.2))
                        .position(x: w / 2, y: h * 0.3)
                }
                VStack(spacing: w * 0.04) {
                    VStack(spacing: fs * 0.12) {
                        ForEach(ls, id: \.self) { l in
                            Text(l).font(Fonts.song(fs, bold: true, grow: Fonts.fixed)).kerning(ls.count == 1 && l.count <= 3 ? fs * 0.22 : fs * 0.06)
                                .lineLimit(1).minimumScaleFactor(0.5)
                        }
                    }
                    .foregroundStyle(Self.ink)
                    if !small {
                        Rectangle().fill(theme.accentColor.opacity(0.75)).frame(width: w * 0.12, height: max(1, w / 130))
                        // 门类印与署名排成一行
                        HStack(spacing: w * 0.03) {
                            if !mark.isEmpty {
                                let side = w * 0.092
                                Text(mark).font(Fonts.song(side * 0.7, bold: true, grow: Fonts.fixed)).foregroundStyle(.white)
                                    .frame(width: side, height: side)
                                    .background(Self.seal, in: RoundedRectangle(cornerRadius: side * 0.16))
                            }
                            if !line.isEmpty {
                                Text(line).font(Fonts.sys(max(7, w * 0.058), weight: .medium, grow: Fonts.fixed)).kerning(w * 0.008)
                                    .foregroundStyle(Self.soft).lineLimit(1).minimumScaleFactor(0.6)
                            }
                        }
                    }
                }
                .frame(width: w * 0.84)
                // 有的插画往下画得深:字后面垫一圈纸色的晕,压在画上也读得清(print 的上三分之一本来就是纸白,晕收小)
                .shadow(color: Self.paper, radius: w * (style == .print ? 0.012 : 0.02))
                .shadow(color: Self.paper.opacity(style == .print ? 0.6 : 0.9), radius: w * (style == .print ? 0.03 : 0.05))
                // print:书名块整体缩放到图顶之上(各张图留的纸白不一样高,量出来再排,免得作者那一行压到图上)
                .scaleEffect(style == .print ? printFit(w: w, h: h, fs: fs, lines: ls.count, small: small).scale : 1)
                .position(x: w / 2, y: style == .print ? printFit(w: w, h: h, fs: fs, lines: ls.count, small: small).centerY
                                                       : h * (small ? 0.76 : ls.count > 1 ? 0.775 : 0.795))
                if !small {
                    Rectangle().stroke(Self.ink.opacity(0.16), lineWidth: max(0.5, w / 240)).padding(w * 0.04)
                }
                // 书脊:左边一道暗影、一条亮线
                HStack(spacing: 0) {
                    LinearGradient(colors: [.black.opacity(0.16), .black.opacity(0.02), .clear], startPoint: .leading, endPoint: .trailing).frame(width: w * 0.07)
                    Spacer(minLength: 0)
                }
                Rectangle().fill(.white.opacity(0.35)).frame(width: max(0.5, w / 260)).position(x: w * 0.075, y: h / 2)
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .accessibilityHidden(true)
    }
}

/// 一本书的封面:官方典籍署撰人(太长就只写时代)、门类印取门类的头一个字;书包署作者。
struct BookCover: View {
    let book: BookInfo
    var body: some View {
        CoverView(title: book.title, line: Self.line(book), mark: String((book.category ?? "").prefix(1)),
                  image: ArtStore.shared.image(book, .cover), theme: book.theme, style: book.coverStyle == "print" ? .print : .classic)
    }
    static func line(_ b: BookInfo) -> String {
        if let a = b.authors, !a.isEmpty { return a.prefix(2).joined(separator: " ") }
        if b.origin != nil { return "" }
        return b.attribution.count <= 11 ? b.attribution : b.era
    }
}

/// 套色木刻封面的「图顶」:从上往下第一行明显不是纸色的像素在图高的几分之几(缩成 48×72 的小图量,按图对象缓存)。
/// 量不出来按 0.34(画的时候要求上三分之一留白)。结果夹在 0.2–0.45 之间。
enum CoverArtTop {
    private static let cache = NSCache<UIImage, NSNumber>()
    static func ratio(_ image: UIImage) -> CGFloat {
        if let v = cache.object(forKey: image) { return CGFloat(v.doubleValue) }
        let r = measure(image)
        cache.setObject(NSNumber(value: Double(r)), forKey: image)
        return r
    }
    private static func measure(_ image: UIImage) -> CGFloat {
        guard let cg = image.cgImage else { return 0.34 }
        let w = 48, h = 72
        var px = [UInt8](repeating: 0, count: w * h * 4)
        guard let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(),
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return 0.34 }
        ctx.interpolationQuality = .medium
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
        // 纸色取顶上两行的平均(图都是上面留白)
        var p = [Double](repeating: 0, count: 3)
        for i in 0..<(w * 2) { for c in 0..<3 { p[c] += Double(px[i * 4 + c]) } }
        for c in 0..<3 { p[c] /= Double(w * 2) }
        for y in 2..<h {
            var off = 0
            for x in 4..<(w - 4) {            // 两边各让开一点(书脊的暗影、纸边)
                let i = (y * w + x) * 4
                let d = abs(Double(px[i]) - p[0]) + abs(Double(px[i + 1]) - p[1]) + abs(Double(px[i + 2]) - p[2])
                if d > 90 { off += 1 }
            }
            if off >= 2 { return min(0.45, max(0.2, CGFloat(y) / CGFloat(h))) }
        }
        return 0.34
    }
}
