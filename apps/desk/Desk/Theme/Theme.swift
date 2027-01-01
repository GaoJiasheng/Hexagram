import SwiftUI
import UIKit

/// 全局观感:暖白纸底、墨色字、每本书一个主色。不沿用观象的墨灰。
/// 每个颜色都是「浅色 / 深色」一对:深色不是反色,是暖黑的夜读纸。
enum Ink {
    static let paper = Color(UIColor.pair("#FBF8F1", "#171513"))
    static let card = Color(UIColor.pair("#FFFFFF", "#24211E"))
    static let text = Color(UIColor.inkText)
    static let soft = Color(UIColor.inkSoft)
    /// 淡字(声明、提示、注脚)。走查 U-10:原来浅色 #A79F94 在纸色上只有 2.5:1;现取在全部书的纸色上都 ≥ 4.5:1 的一档
    /// (浅色最差 #F4EEE9 上 4.6:1;深色在纸 / 卡片上 5.5 / 4.8:1)。
    static let faint = Color(UIColor.inkFaint)
    static let line = Color(UIColor.pair("#E9E2D6", "#34302B"))
    static let cinnabar = Color(UIColor.pair("#C8472F", "#E0654A"))
    /// 竹青:书房里「读了多久」的热力图(网站 --confucian)。
    static let bamboo = Color(UIColor.pair("#4F6F52", "#84A888"))
}

/// 五行五色(全 App 的干支着色都走这里,规格 §6.2;观数组交互设计 §1-6 重定):木青绿、火朱、土赭黄、金白银灰、水靛蓝。
/// 旧色土(赭褐)与金(暗金)深浅两色下都几乎是一色(深色 #CF9A68 / #E0BD4E,CIEDE2000 色差只有 16);
/// 现在金改成不带色相的银灰、土改成偏黄的赭,深浅两色下五色两两色差都 ≥ 20(闸见 DeskTests/MingliKitRulesTests.testWuxingColorsDistinct)。
/// 浅色在暖白纸上压得住小字(对比约 4.5:1),深色各提亮一档。
enum WuxingColor {
    static let hex: [String: (light: String, dark: String)] = [
        "木": ("#3B7A48", "#7CBE89"),
        "火": ("#C0412C", "#EE7A63"),
        "土": ("#8F6511", "#DDAA3F"),
        "金": ("#6B6966", "#C4C1BB"),
        "水": ("#2D5E9E", "#7AA9E6"),
    ]
    static let ui: [String: UIColor] = hex.mapValues { UIColor.pair($0.light, $0.dark) }
    static func of(_ wx: String) -> Color { ui[wx].map { Color($0) } ?? Ink.text }
}

extension UIColor {
    static func pair(_ light: String, _ dark: String) -> UIColor {
        UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) }
    }
    static let inkText = pair("#2A2623", "#EAE3D7")
    /// 次级字。走查 U-10 的后续:淡字提到 ≥ 4.5:1 之后,这两档在浅色下只差 0.2 个台阶、层级没了;
    /// 淡字不许退回,所以把次级字往深里压一档(浅色 #6F675E → #5A5349,深色 #A9A195 → #B8B0A3)。
    /// 三档在全部书的纸色与卡片色上都隔开 ≥ 1.5 个台阶(正文墨色 ~13 · 次级 ~6.6 · 淡字 ~4.6),
    /// 闸见 DeskTests/ThemeContrastTests。
    static let inkSoft = pair("#5A5349", "#B8B0A3")
    static let inkFaint = pair("#736A5F", "#948C80")

    /// 相对亮度(WCAG)。
    var luminance: CGFloat {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        let f: (CGFloat) -> CGFloat = { $0 <= 0.03928 ? $0 / 12.92 : pow(($0 + 0.055) / 1.055, 2.4) }
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    /// 往黑里压,直到与白字的对比度不低于 ratio(本来就够的原样返回)。
    func darkened(toContrastWithWhite ratio: CGFloat) -> UIColor {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        var t: CGFloat = 0
        while t < 0.9 {
            let c = UIColor(red: r * (1 - t), green: g * (1 - t), blue: b * (1 - t), alpha: a)
            if 1.05 / (c.luminance + 0.05) >= ratio { return c }
            t += 0.04
        }
        return UIColor(red: r * 0.1, green: g * 0.1, blue: b * 0.1, alpha: a)
    }

    /// 往白里调亮一些(深色模式下的主题色用,免得沉在黑底里)。
    func lifted(_ t: CGFloat) -> UIColor {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        getRed(&r, green: &g, blue: &b, alpha: &a)
        return UIColor(red: r + (1 - r) * t, green: g + (1 - g) * t, blue: b + (1 - b) * t, alpha: a)
    }
}

/// 系统「文字大小」的当前档位。字体工厂(Fonts.song / num / sys)读它 —— 它是 @Observable 的,
/// 哪个视图的 body 里取过字体,系统字号一改那个视图就自己重画,不必整棵树重建。
@Observable
final class TextScale {
    static let shared = TextScale()
    private(set) var category: UIContentSizeCategory
    /// 与 category 配对的特征集合(UIFontMetrics 换算用),不参与观察
    @ObservationIgnored private(set) var traits: UITraitCollection
    @ObservationIgnored private var token: NSObjectProtocol?
    /// 系统字号调到「较大」(xxLarge)及以上:几处横排放不下的(统计格、目标卡、划线面板)改成上下排。
    /// 默认档与小一档仍照原样横排,版面一点不动。
    var isLarge: Bool { category >= .extraExtraLarge }

    private init() {
        let c: UIContentSizeCategory = Thread.isMainThread ? MainActor.assumeIsolated { UIApplication.shared.preferredContentSizeCategory } : .large
        let cat: UIContentSizeCategory = c == .unspecified ? .large : c
        category = cat
        traits = UITraitCollection(preferredContentSizeCategory: cat)
        token = NotificationCenter.default.addObserver(forName: UIContentSizeCategory.didChangeNotification, object: nil, queue: .main) { [weak self] n in
            guard let self, let c = n.userInfo?[UIContentSizeCategory.newValueUserInfoKey] as? UIContentSizeCategory, c != .unspecified, c != self.category else { return }
            self.traits = UITraitCollection(preferredContentSizeCategory: c)
            self.category = c
        }
    }
}

/// 系统控件的字号封顶,UIKit 那一半(走查 U-9 补):根视图的 `.dynamicTypeSize(...accessibility1)` 只改 SwiftUI 环境,
/// 表单里 `.searchable` 出的 UISearchBar 这类 UIKit 控件读的是视图控制器的特征集合,管不到——AX5 下目录弹层的搜索框照样按 AX5 放大。
/// 这里在窗口上覆写 preferredContentSizeCategory:系统档位超过 AX1 才覆写成 AX1,否则不覆写(默认档原样、一点不动)。
/// 窗口的特征一路传给根控制器和它呈现的每一张表单,所以所有弹层与主界面一起停在 AX1。
/// Fonts 的换算读的是 `UIApplication.preferredContentSizeCategory`(系统真实档位,不受这里的覆写影响),growMax 那道封顶照旧。
struct WindowTypeCap: UIViewRepresentable {
    static let cap: UIContentSizeCategory = .accessibilityMedium      // = DynamicTypeSize.accessibility1
    func makeUIView(context: Context) -> CapView { CapView() }
    func updateUIView(_ v: CapView, context: Context) {}

    final class CapView: UIView {
        private var token: NSObjectProtocol?
        override func didMoveToWindow() {
            super.didMoveToWindow()
            isUserInteractionEnabled = false
            apply()
            if token == nil {
                token = NotificationCenter.default.addObserver(forName: UIContentSizeCategory.didChangeNotification, object: nil, queue: .main) { [weak self] _ in
                    MainActor.assumeIsolated { self?.apply() }
                }
            }
        }
        deinit { if let token { NotificationCenter.default.removeObserver(token) } }
        private func apply() {
            guard let w = window else { return }
            let sys = UIApplication.shared.preferredContentSizeCategory
            // 没覆写过时不能读 traitOverrides 里的值(UIKit 直接断言崩),先问 contains
            let has = w.traitOverrides.contains(UITraitPreferredContentSizeCategory.self)
            if sys > WindowTypeCap.cap {
                if !has || w.traitOverrides.preferredContentSizeCategory != WindowTypeCap.cap {
                    w.traitOverrides.preferredContentSizeCategory = WindowTypeCap.cap
                }
            } else if has {
                w.traitOverrides.remove(UITraitPreferredContentSizeCategory.self)
            }
        }
    }
}

enum Fonts {
    // MARK: 动态字体收口(走查 U-9)
    //
    // 界面上的字号都写成「默认系统字号(.large)下的点数」,经这里按系统「文字大小」换算后再出字体:
    // Fonts.song / Fonts.num / Fonts.sys 三个工厂都走 scaled(_:_:grow:),全 App 只此一处换算。
    // · 默认档(.large)原样返回传进来的点数,一点不差——阅读页的分页、版式回归测试都按默认档跑,不受影响。
    // · 每个字号按 UIKit 的文本样式换算(textStyle(for:):11 → .caption2、13 → .footnote、17 → .body、20 → .title3……
    //   按各样式的默认点数就近取),小字与标题各按 Apple 给它们的那条曲线放大,不一律按 .body。
    // · 封顶 growMax = 1.6 倍:约等于正文在第一档辅助尺寸(AX1,17 → 28 点)的倍率。书桌版面密(目录行、书桌卡片、
    //   命例盘、小表、矩阵都是网格),再往上放(AX5 下正文是 3.1 倍)一行只剩两三个字、网格直接挤烂;
    //   超过封顶的部分不再放大,但不退回不放大——AX5 下界面字一律是默认档的 1.6 倍。
    // · 网格 / 盘面类的件(格子尺寸写死或按屏宽等分的)用 growGrid = 1.3 倍,格子里的字再大就要溢出格子;
    //   按画布几何算出来的字号(封面题签、进度圈里的数字、题图的大字)用 fixed,不跟系统字号。
    // · 阅读页正文 / 译文 / 白话正文的字号由 App 里的「字号」设置决定(TextSize),UIKit 排版那一路(ChapterLayout)
    //   不经这里,系统字号不改分页。

    /// 全局封顶倍率(见上)。
    static let growMax: CGFloat = 1.6
    /// 网格、盘面类件内的封顶倍率。
    static let growGrid: CGFloat = 1.3
    /// 不随系统字号(按几何算出的字号)。
    static let fixed: CGFloat = 1

    /// 按字号就近取一个语义对得上的文本样式(各样式在默认档下的点数:caption2 11 · caption 12 · footnote 13 ·
    /// subheadline 15 · callout 16 · body 17 · title3 20 · title2 22 · title 28 · largeTitle 34)。
    static func textStyle(for size: CGFloat) -> UIFont.TextStyle {
        switch size {
        case ..<11.5: .caption2
        case ..<12.5: .caption1
        case ..<14: .footnote
        case ..<15.5: .subheadline
        case ..<16.5: .callout
        case ..<18.5: .body
        case ..<21: .title3
        case ..<25: .title2
        case ..<31: .title1
        default: .largeTitle
        }
    }
    private static let metrics: [UIFont.TextStyle: UIFontMetrics] = Dictionary(uniqueKeysWithValues:
        ([.caption2, .caption1, .footnote, .subheadline, .callout, .body, .headline, .title3, .title2, .title1, .largeTitle] as [UIFont.TextStyle])
            .map { ($0, UIFontMetrics(forTextStyle: $0)) })

    /// 默认档下 size 点的字,在当前系统字号下该是几点。grow 为放大的封顶倍率(fixed = 不随系统字号)。
    static func scaled(_ size: CGFloat, _ style: UIFont.TextStyle? = nil, grow: CGFloat = growMax) -> CGFloat {
        let ts = TextScale.shared
        return scaled(size, style, grow: grow, in: ts.category, traits: ts.traits)
    }
    /// 同上,档位由调用处给(单测用)。
    static func scaled(_ size: CGFloat, _ style: UIFont.TextStyle? = nil, grow: CGFloat, in c: UIContentSizeCategory, traits: UITraitCollection? = nil) -> CGFloat {
        if c == .large || grow <= 1 || size <= 0 { return size }
        let st = style ?? textStyle(for: size)
        let t = traits ?? UITraitCollection(preferredContentSizeCategory: c)
        let v = (metrics[st] ?? UIFontMetrics(forTextStyle: st)).scaledValue(for: size, compatibleWith: t)
        return min(v, size * grow)
    }

    /// 网格件里 size 点的字放大了几倍(默认档为 1)。格子宽高、每字宽度这类按字号写死的尺寸乘它,容器跟着字长。
    static func gridFactor(_ size: CGFloat = 14) -> CGFloat { scaled(size, grow: growGrid) / size }

    /// 原文与标题用思源宋体(随 App 带的子集,scripts/desk/subset-fonts.py);界面数字用圆体,轻一点。
    /// size 是默认系统字号下的点数,按系统「文字大小」换算(见上);relativeTo 不给就按字号就近取样式。
    static func song(_ size: CGFloat, bold: Bool = false, relativeTo style: UIFont.TextStyle? = nil, grow: CGFloat = growMax) -> Font {
        // 跟随「动态字体」放大的写法(.custom)接不上回落链;题名、正文都可能出现扩展区的字,这里换成带回落链的那一款,
        // 字号自己按动态字体换算
        Font(uiSong(scaled(size, style, grow: grow), bold: bold) as CTFont)
    }
    /// 无衬线(系统字体):代替 `.system(size:weight:design:)`,参数同它,字号按系统「文字大小」换算。
    static func sys(_ size: CGFloat, weight: Font.Weight? = nil, design: Font.Design? = nil, relativeTo style: UIFont.TextStyle? = nil, grow: CGFloat = growMax) -> Font {
        .system(size: scaled(size, style, grow: grow), weight: weight, design: design)
    }
    /// 给内容文字用的无衬线:文字里有扩展 B 区以后的字(系统字体没有,会成方框)时接上生僻字回落,没有就与 sys 完全相同。
    static func sys(_ size: CGFloat, weight: Font.Weight? = nil, relativeTo style: UIFont.TextStyle? = nil, grow: CGFloat = growMax, for text: String) -> Font {
        hasRare(text) ? sysExt(scaled(size, style, grow: grow), weight ?? .regular) : sys(size, weight: weight, relativeTo: style, grow: grow)
    }
    static func hasRare(_ s: String) -> Bool { s.unicodeScalars.contains { (0x20000...0x3FFFF).contains($0.value) } }
    static func sysExt(_ size: CGFloat, _ weight: Font.Weight) -> Font {
        let w: UIFont.Weight = switch weight { case .medium: .medium; case .semibold: .semibold; case .bold: .bold; case .heavy: .heavy; case .light: .light; default: .regular }
        return Font(withExt(.systemFont(ofSize: size, weight: w)) as CTFont)
    }
    static func uiSong(_ size: CGFloat, bold: Bool = false) -> UIFont {
        // 同一字号的宋体(带生僻字回落链)建一次就留着(走查 P-15:此前每次现建,界面上一屏几百处)。UIFont 不可变,可跨线程共用
        let key = SongKey(size: size, bold: bold)
        songLock.lock(); defer { songLock.unlock() }
        if let f = songCache[key] { return f }
        guard let f = UIFont(name: bold ? "NotoSerifSC-Bold" : "NotoSerifSC-Regular", size: size) else { return .systemFont(ofSize: size, weight: bold ? .bold : .regular) }
        let out = withExt(f)
        if songCache.count > 512 { songCache.removeAll() }      // 字号种类有限;封个顶防万一
        songCache[key] = out
        return out
    }
    private struct SongKey: Hashable { var size: CGFloat; var bold: Bool }
    nonisolated(unsafe) private static var songCache: [SongKey: UIFont] = [:]
    private static let songLock = NSLock()
    /// 随带的生僻字回落(字咪子集,只有宋体子集里没有的那一两百个扩展区汉字,scripts/desk/subset-fonts.py ③)。
    static let extName = "GuanxiangDeskExt-Regular"
    /// 给一款字体接上生僻字回落:自己缺的字先找它,再交系统(系统没有扩展 B 区以后的字,不接就是豆腐块)。
    static func withExt(_ f: UIFont, also: [String] = []) -> UIFont {
        let list = (also + [extName]).map { UIFontDescriptor(name: $0, size: f.pointSize) }
        return UIFont(descriptor: f.fontDescriptor.addingAttributes([.cascadeList: list]), size: f.pointSize)
    }
    static func num(_ size: CGFloat, weight: Font.Weight = .semibold, relativeTo style: UIFont.TextStyle? = nil, grow: CGFloat = growMax) -> Font {
        .system(size: scaled(size, style, grow: grow), weight: weight, design: .rounded)
    }
}

extension Color {
    init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(.sRGB, red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255, opacity: 1)
    }
}

extension UIColor {
    convenience init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255, alpha: 1)
    }
}

/// 一本书的主题:主色 / 辅色 / 纸色。随内容包清单下发。
struct BookTheme: Codable, Hashable {
    var accent: String
    var accent2: String
    var paper: String
    var accentUI: UIColor { let c = UIColor(hex: accent); return UIColor { $0.userInterfaceStyle == .dark ? c.lifted(0.32) : c } }
    var accentColor: Color { Color(accentUI) }
    /// 白字压在上面的实底(书首页「接着读」):浅色外观就是主题色;深色外观的主题色往白里提过、配白字看不清,
    /// 改用原色往黑里压到与白字对比 ≥ 4.5(WCAG AA),各书按自己的主题色算。
    var solidUI: UIColor { let c = UIColor(hex: accent); return UIColor { $0.userInterfaceStyle == .dark ? c.darkened(toContrastWithWhite: 4.5) : c } }
    var solidColor: Color { Color(solidUI) }
    var accent2Color: Color { let c = UIColor(hex: accent2); return Color(UIColor { $0.userInterfaceStyle == .dark ? c.lifted(0.25) : c }) }
    /// 纸色:浅色用这本书自己的纸色,深色统一用暖黑
    var paperColor: Color { Color(UIColor.pair(paper, "#171513")) }
}

/// 题图:内容包里的插画还没接入时(M0),先用随 App 带的样张;没有样张的书用主题色渐变。
/// 书的题图:kind 取 .banner(横版,书桌大卡片 / 学完页)或 .cover(竖版,书目 / 「我的书」小卡)。
/// 图从 ArtStore 取(按需下载),取不到时用主题色渐变;下完 ArtStore.version 变,这里自动重画。
struct BookArt: View {
    let book: BookInfo
    var kind: ArtKind = .banner
    private var theme: BookTheme { book.theme }
    var body: some View {
        if let img = ArtStore.shared.image(book, kind) {
            Image(uiImage: img).resizable().scaledToFill()
        } else {
            DefaultArt(title: book.title, theme: theme, kind: kind)
        }
    }
}

/// 没有插画的书:主题色的底子 + 宋体书名。
/// 封面仿线装书:左上一条纸色题签,书名竖排;横版题图(上面另有书名叠字)只铺底子与一个淡淡的大字(书名首字),不重复书名。
struct DefaultArt: View {
    let title: String
    let theme: BookTheme
    var kind: ArtKind = .banner
    /// 题签上的书名:去掉括注(「战国策(选)」→ 战国策)、间隔号(「黄帝内经·素问」照竖排),最多十个字(七字起分两行)
    private var label: String {
        var t = title
        if let i = t.firstIndex(where: { "（(".contains($0) }) { t = String(t[..<i]) }
        return String(t.replacingOccurrences(of: "·", with: "・").prefix(10))
    }
    var body: some View {
        GeometryReader { g in
            let w = g.size.width, h = g.size.height
            ZStack(alignment: .topLeading) {
                LinearGradient(colors: [theme.accentColor, theme.accentColor.opacity(0.78), theme.accent2Color.opacity(0.55)],
                               startPoint: .topLeading, endPoint: .bottomTrailing)
                // 纸纹:几道极淡的横线,免得一块平涂
                VStack(spacing: max(h / 9, 6)) {
                    ForEach(0..<10, id: \.self) { _ in Rectangle().fill(.white.opacity(0.035)).frame(height: 1) }
                }
                .frame(width: w, height: h, alignment: .top)
                if case .cover = kind {
                    // 每个字放进固定高的格子(宋体的行高比字号高出三成,此前按字号排,五个字就顶出题签);
                    // 七个字以上分两行竖排(右行先读),格子里的字放不下再缩
                    // 有间隔号的(「黄帝内经・素问」)就在间隔号处分行,否则对半分
                    let parts = label.split(separator: "・").map { Array($0) }
                    let chars = Array(label)
                    let columns: [[Character]] = {
                        if parts.count == 2, parts.allSatisfy({ !$0.isEmpty && $0.count <= 6 }) { return parts }
                        let n = max(chars.count, 1), cols = n > 6 ? 2 : 1
                        let per = Int((Double(n) / Double(cols)).rounded(.up))
                        return (0..<cols).map { k in Array(chars.dropFirst(k * per).prefix(per)) }
                    }()
                    let cols = columns.count
                    let rows = CGFloat(max(columns.map(\.count).max() ?? 1, 3))
                    let fs = min(w * (cols == 1 ? 0.13 : 0.105), h * 0.7 / (rows * 1.12 + 1.0))
                    let cell = fs * 1.12
                    HStack(alignment: .top, spacing: fs * 0.18) {
                        ForEach(Array(columns.enumerated().reversed()), id: \.offset) { _, col in
                            VStack(spacing: 0) {
                                ForEach(Array(col.enumerated()), id: \.offset) { _, c in
                                    Text(String(c)).font(Fonts.song(fs, bold: true, grow: Fonts.fixed)).foregroundStyle(theme.accentColor)
                                        .lineLimit(1).minimumScaleFactor(0.5)
                                        .frame(width: fs * 1.2, height: cell)
                                }
                            }
                        }
                    }
                    .padding(.vertical, fs * 0.5)
                    .padding(.horizontal, fs * 0.28)
                    .frame(height: rows * cell + fs, alignment: .top)
                    .background(theme.paperColor.opacity(0.96))
                    .overlay(Rectangle().stroke(theme.accentColor.opacity(0.35), lineWidth: max(w / 160, 0.6)).padding(max(w / 70, 2)))
                    .shadow(color: .black.opacity(0.12), radius: 3, y: 1)
                    .offset(x: w * 0.12, y: h * 0.1)
                } else {
                    Text(String(label.prefix(1)))
                        .font(Fonts.song(min(h * 0.9, w * 0.5), bold: true, grow: Fonts.fixed))
                        .foregroundStyle(.white.opacity(0.12))
                        .frame(width: w * 0.92, height: h, alignment: .trailing)
                }
            }
            .frame(width: w, height: h)
            .clipped()
        }
        .accessibilityHidden(true)
    }
}

/// 阅读字号:四档,阅读页与白话深读共用。只存本机(不进同步的 settings——那个键与网站共用、整值新者胜)。
/// 「标准」就是按屏宽自适应算出来的那个字号,其余三档在它上面乘一个系数。
enum TextSize: Int, CaseIterable, Identifiable {
    case small, standard, large, xlarge
    static let key = "desk.textSize"
    var id: Int { rawValue }
    var scale: CGFloat { [0.88, 1, 1.14, 1.3][rawValue] }
    var label: String { ["小", "标准", "大", "特大"][rawValue] }
    static func of(_ raw: Int) -> TextSize { TextSize(rawValue: raw) ?? .standard }
}

/// 工具栏上的「字号」按钮:点开四档单选。
struct TextSizeMenu<Label: View>: View {
    @AppStorage(TextSize.key) private var raw = TextSize.standard.rawValue
    var onChange: () -> Void = {}
    @ViewBuilder let label: () -> Label
    var body: some View {
        Menu {
            Picker("字号", selection: Binding(get: { raw }, set: { raw = $0; onChange() })) {
                ForEach(TextSize.allCases) { t in Text(t.label).tag(t.rawValue) }
            }
            .pickerStyle(.inline)
        } label: { label() }
        .accessibilityLabel("字号：\(TextSize.of(raw).label)")
    }
}
