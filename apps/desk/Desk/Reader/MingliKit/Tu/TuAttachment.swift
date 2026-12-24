import SwiftUI
import UIKit

/// 排进正文的图:一枚文字附件,尺寸在排版时量好,画到屏上那一刻才出图(深浅两色各画一张、画过的留着)。
/// 不占正文层(.deskLayer),划线、注释、书签的坐标一字不动。
final class TuAttachment: NSTextAttachment {
    let tu: Tu
    private let ctx: TuCtx
    private let key: String

    @MainActor init(tu: Tu, ctx: TuCtx, book: String) {
        self.tu = tu; self.ctx = ctx
        key = "\(book)|\(tu.id)|\(tu.hashValue)|\(Int(ctx.width))|\(Int(ctx.u * 100))"
        super.init(data: nil, ofType: nil)
        let size = Self.measure(tu, ctx, key: key)
        bounds = CGRect(origin: .zero, size: size)
    }
    required init?(coder: NSCoder) { nil }

    @MainActor private static var sizes: [String: CGSize] = [:]
    @MainActor private static let images: NSCache<NSString, UIImage> = { let c = NSCache<NSString, UIImage>(); c.totalCostLimit = 48 << 20; return c }()

    @MainActor private static func measure(_ tu: Tu, _ ctx: TuCtx, key: String) -> CGSize {
        if let s = sizes[key] { return s }
        let r = ImageRenderer(content: TuView(tu: tu, ctx: ctx))
        var out = CGSize(width: ctx.width, height: 1)
        r.render { s, _ in out = s }
        out = CGSize(width: ceil(out.width), height: ceil(out.height))
        sizes[key] = out
        return out
    }
    @MainActor static func image(_ tu: Tu, _ ctx: TuCtx, key: String, dark: Bool) -> UIImage? {
        let k = (key + (dark ? "|d" : "|l")) as NSString
        if let i = images.object(forKey: k) { return i }
        // 画布取整点(与 measure 同一个数):高有零头时底边会渲出半行像素,排版里还会被略略拉长
        let size = measure(tu, ctx, key: key)
        let r = ImageRenderer(content: TuView(tu: tu, ctx: ctx).frame(width: size.width, height: size.height, alignment: .top).environment(\.colorScheme, dark ? .dark : .light))
        r.scale = UITraitCollection.current.displayScale > 0 ? UITraitCollection.current.displayScale : 2
        guard let i = r.uiImage else { return nil }
        // 插图还没下到本机:画的是占位,不留着,等图到了重画
        if tu.kind == .art, !TuArt.ready(tu, study: ctx.study) { return i }
        images.setObject(i, forKey: k, cost: Int(i.size.width * i.size.height * i.scale * i.scale * 4))
        return i
    }

    override func image(forBounds imageBounds: CGRect, textContainer: NSTextContainer?, characterIndex charIndex: Int) -> UIImage? {
        let dark = UITraitCollection.current.userInterfaceStyle == .dark
        return MainActor.assumeIsolated { Self.image(tu, ctx, key: key, dark: dark) }
    }
}

/// 原文旁的图:开关与一章的取图。
enum TuLines {
    static let key = "desk.tu.show"

    /// 一章各段的图(没有图的书是空表,排法一个字节不变)。
    @MainActor static func chapter(_ study: StudyPack?, _ ch: Chapter) -> [Int: [Tu]] {
        guard let study, !(study.tu.isEmpty && study.meihua.isEmpty) else { return [:] }
        return TuAuto.chapter(study, ch: ch.no, text: { ch.segs[safe: $0]?.o }, segCount: ch.segs.count)
    }

    /// 图段:一枚附件占一段,带 .deskSeg(归这一段)与 .deskCard(点开大图),不带 .deskLayer。
    @MainActor static func block(_ tu: Tu, seg: Int, study: StudyPack?, style: ReaderStyle, spacing: CGFloat) -> NSAttributedString {
        // 横屏双栏、大屏竖栏都不让图撑满太宽:超过 560 点的居中留白
        let w = min(style.pageWidth, 560)
        var ctx = TuCtx(width: w, u: TuCtx.scale(fontSize: style.fontSize, width: w), accent: Color(style.accent), accent2: Color(style.accent2 ?? style.accent), study: study)
        var att = TuAttachment(tu: tu, ctx: ctx, book: style.bookID)
        // 比一页还高的(小屏大字号):缩小倍数再量,直到放得进一页
        let limit = style.pageHeight > 0 ? style.pageHeight * 0.9 : .greatestFiniteMagnitude
        var tries = 0
        while att.bounds.height > limit, ctx.u > 0.62, tries < 6 {
            ctx.u *= 0.9; tries += 1
            att = TuAttachment(tu: tu, ctx: ctx, book: style.bookID)
        }
        let ps = NSMutableParagraphStyle()
        ps.alignment = .center
        ps.paragraphSpacingBefore = style.fontSize * 0.2
        ps.paragraphSpacing = spacing
        let out = NSMutableAttributedString(attachment: att)
        out.addAttribute(.deskCard, value: StudyEntry.tu(ch: tu.ch, tu.id).raw, range: NSRange(location: 0, length: out.length))
        out.addAttribute(.deskTu, value: tu.spoken, range: NSRange(location: 0, length: out.length))
        out.append(NSAttributedString(string: "\n"))
        out.addAttributes([.font: UIFont.systemFont(ofSize: 4), .paragraphStyle: ps, .deskSeg: seg], range: NSRange(location: 0, length: out.length))
        return out
    }
}
