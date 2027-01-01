import SwiftUI

/// 「我的书房」里的一册线装书(与网站 BookCover.jsx 同一个样子):书衣用这本书的主题色压暗,左上题签,右边订线,
/// 右下是题图(透明度染成纸色);丝带书签的长短 = 读到几成,读完的盖一枚「毕」。书衣是实物的颜色,深色外观里只再压暗。
struct ThreadCover: View {
    let book: BookInfo
    let width: CGFloat
    var f = 0.0
    var finished = false
    @Environment(\.colorScheme) private var scheme

    static let ratio: CGFloat = 4.1 / 3
    private static let paper = Color(red: 0.973, green: 0.937, blue: 0.851)
    private static let slip = Color(red: 0.969, green: 0.941, blue: 0.875)
    private static let ink = Color(red: 0.169, green: 0.149, blue: 0.125)

    /// 题签上的书名:去掉括注,间隔号换成空一格。
    private var title: [String] {
        var t = book.title
        if let i = t.firstIndex(where: { "（(".contains($0) }) { t = String(t[..<i]) }
        return t.map { "·・".contains($0) ? " " : String($0) }
    }

    var body: some View {
        let w = width, h = width * Self.ratio, dark = scheme == .dark
        let cloth = Color(UIColor(hex: book.theme.accent).lifted(dark ? 0.32 : 0).mixed(UIColor(hex: dark ? "#17140F" : "#1D1A16"), dark ? 0.48 : 0.14))
        let n = CGFloat(title.count)
        let fs = min(w * (n > 5 ? 0.125 : 0.155), h * 0.64 / (n * 1.18))
        let line = Color(red: 0.969, green: 0.941, blue: 0.875).opacity(0.6)
        ZStack(alignment: .topLeading) {
            cloth
            LinearGradient(stops: [.init(color: .white.opacity(0.1), location: 0), .init(color: .clear, location: 0.3), .init(color: .black.opacity(0.1), location: 1)], startPoint: .leading, endPoint: .trailing)
            if let art = ShufangArt.image("art-\(book.id)") {
                Image(uiImage: art).renderingMode(.template).resizable().foregroundStyle(Self.paper.opacity(0.95))
                    .frame(width: w * 1.22, height: w * 1.22)
                    .position(x: w * 1.06 - w * 0.61, y: h * 1.04 - w * 0.61)
            } else {
                gua.frame(width: w * 0.42).position(x: w * 0.59, y: h * 0.78)
            }
            // 订线:一道竖线、四针
            Rectangle().fill(line).frame(width: 1, height: h).position(x: w * 0.92, y: h / 2)
            ForEach([0.12, 0.37, 0.63, 0.88], id: \.self) { y in
                Rectangle().fill(line).frame(width: w * 0.08, height: 1).position(x: w * 0.96, y: h * y)
            }
            VStack(spacing: fs * 0.08) {
                ForEach(Array(title.enumerated()), id: \.offset) { _, c in
                    if c == " " { Color.clear.frame(width: 1, height: fs * 0.3) }
                    else { Text(c).font(Fonts.song(fs, grow: Fonts.fixed)).foregroundStyle(Self.ink).fixedSize().frame(height: fs * 1.1) }
                }
            }
            .padding(.horizontal, fs * 0.28).padding(.vertical, fs * 0.42)
            .background(Self.slip)
            .overlay(Rectangle().stroke(Color(red: 0.788, green: 0.733, blue: 0.604), lineWidth: 0.8).padding(1.5))
            .offset(x: w * 0.09, y: h * 0.07)
            if finished {
                let s = w * 0.2
                Text("毕").font(Fonts.song(s * 0.62, grow: Fonts.fixed)).foregroundStyle(Color(red: 0.984, green: 0.953, blue: 0.886))
                    .frame(width: s, height: s).background(Color(red: 0.725, green: 0.169, blue: 0.153), in: RoundedRectangle(cornerRadius: 3))
                    .overlay(RoundedRectangle(cornerRadius: 3).stroke(Self.slip, lineWidth: 1))
                    .position(x: w * 0.74, y: h * 0.07 + s / 2)
            } else if f > 0 {
                Ribbon().fill(Color(red: 0.886, green: 0.714, blue: 0.341))
                    .frame(width: max(5, w * 0.065), height: h * max(f, 0.06))
                    .shadow(color: .black.opacity(0.3), radius: 1)
                    .offset(x: w * 0.765)
            }
        }
        .frame(width: w, height: h)
        .clipShape(RoundedRectangle(cornerRadius: 2.5))
        .background {
            // 书口:三层纸边
            let a = Color(UIColor.pair("#EFE6D2", "#A99F8B")), b = Color(UIColor.pair("#CFC4AC", "#6F675A"))
            ZStack {
                ForEach([(3.0, a), (2.0, b), (1.0, a)], id: \.0) { d, c in RoundedRectangle(cornerRadius: 2.5).fill(c).offset(x: d, y: d) }
            }
            .compositingGroup()
            .shadow(color: .black.opacity(dark ? 0.5 : 0.22), radius: 5, x: 3, y: 4)
        }
        .accessibilityHidden(true)
    }

    /// 周易没有题图:画一卦既济。
    private var gua: some View {
        VStack(spacing: width * 0.045) {
            ForEach(0..<6, id: \.self) { i in
                HStack(spacing: width * 0.07) {
                    Rectangle()
                    if i % 2 == 0 { Rectangle() }
                }
                .frame(height: width * 0.045)
            }
        }
        .foregroundStyle(Self.paper.opacity(0.85))
    }

    private struct Ribbon: Shape {
        func path(in r: CGRect) -> Path {
            Path { p in
                p.move(to: .zero)
                p.addLine(to: CGPoint(x: r.maxX, y: 0))
                p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
                p.addLine(to: CGPoint(x: r.midX, y: max(0, r.maxY - 4)))
                p.addLine(to: CGPoint(x: 0, y: r.maxY))
                p.closeSubpath()
            }
        }
    }
}

extension UIColor {
    /// 往另一个颜色里掺 k(0–1)。
    func mixed(_ o: UIColor, _ k: CGFloat) -> UIColor {
        var a: (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0), b = a
        getRed(&a.0, green: &a.1, blue: &a.2, alpha: &a.3)
        o.getRed(&b.0, green: &b.1, blue: &b.2, alpha: &b.3)
        return UIColor(red: a.0 + (b.0 - a.0) * k, green: a.1 + (b.1 - a.1) * k, blue: a.2 + (b.2 - a.2) * k, alpha: 1)
    }
}
