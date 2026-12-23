import SwiftUI
import UIKit

/// 白话里照原图画的一张图:图铺满正文栏,图注在下;点一下全屏放大。旁白把图注与图里的字一起读。
struct SvgArtBlock: View {
    let cap: String
    let draw: SvgDraw
    let ctx: FigContext
    @State private var zoom = false

    private var paper: Color { ctx.book?.theme.paperColor ?? Ink.paper }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            SvgArtCanvas(draw: draw, accent: ctx.accent, paper: paper)
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(cap).font(Fonts.sys(13)).lineSpacing(4).foregroundStyle(Ink.faint)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Image(systemName: "arrow.up.left.and.arrow.down.right").font(Fonts.sys(11, weight: .semibold)).foregroundStyle(ctx.accent.opacity(0.7))
            }
            .padding(.horizontal, 6)
        }
        .contentShape(Rectangle())
        .onTapGesture { zoom = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(cap.isEmpty ? "图解" : cap)
        .accessibilityValue(SvgArtSpeech.value(draw))
        .accessibilityAddTraits([.isImage, .isButton])
        .accessibilityHint("点开放大")
        .accessibilityAction { zoom = true }
        .fullScreenCover(isPresented: $zoom) { SvgArtZoom(cap: cap, draw: draw, accent: ctx.accent, paper: paper) }
    }
}

enum SvgArtSpeech {
    /// 旁白念的「图内文字」:按画的先后,一处一停。
    static func value(_ d: SvgDraw) -> String {
        let t = SvgProgram.of(d).texts.filter { !$0.isEmpty }
        return t.isEmpty ? "" : "图内文字\u{FF1A}" + t.joined(separator: "\u{FF0C}")
    }
}

/// 画布:宽随容器、高按比例。
struct SvgArtCanvas: View {
    let draw: SvgDraw
    let accent: Color
    let paper: Color
    @Environment(\.self) private var env

    var body: some View {
        let program = SvgProgram.of(draw), palette = SvgPalette(accent: accent, paper: paper, env: env)
        Canvas { gc, size in
            gc.withCGContext { program.draw(in: $0, rect: CGRect(origin: .zero, size: size), palette: palette) }
        }
        .aspectRatio(draw.w / draw.h, contentMode: .fit)
        .frame(maxWidth: .infinity)
    }
}

/// 全屏放大:纸色底;放多大都按当下的倍数重画,字不糊。
struct SvgArtZoom: View {
    let cap: String
    let draw: SvgDraw
    let accent: Color
    let paper: Color
    @Environment(\.self) private var env

    var body: some View {
        let program = SvgProgram.of(draw), palette = SvgPalette(accent: accent, paper: paper, env: env)
        ZoomChrome(cap: nil, dark: false, ground: paper) {
            ZoomView(natural: draw.size, maxZoom: 6, open: { Self.openZoom(fitted: $0, minFont: program.minFont) }) { SvgTileView(program: program, palette: palette) }
                .id(env.colorScheme)
                .ignoresSafeArea()
                .accessibilityElement()
                .accessibilityLabel(cap.isEmpty ? "图解" : cap)
                .accessibilityValue(SvgArtSpeech.value(draw))
                .accessibilityAddTraits(.isImage)
        }
    }

    /// 打开就放到最小的字也有 15 点;本来就够大的(iPad)不放。最多 2.4 倍。
    static func openZoom(fitted k: CGFloat, minFont: CGFloat?) -> CGFloat {
        guard let f = minFont, f > 0, k > 0 else { return 1 }
        return min(2.4, max(1, 15 / (f * k)))
    }
}

/// 分块画的视图(CATiledLayer):放大后只画看得见的几块,按放大后的分辨率画,内存不随倍数涨。
/// 画在后台线程上进行,所以画法只碰不可变的 program / palette。
final class SvgTileView: UIView {
    private final class Tiles: CATiledLayer {
        var program: SvgProgram?
        var palette: SvgPalette?
        override class func fadeDuration() -> CFTimeInterval { 0 }
        override func draw(in ctx: CGContext) {
            guard let program, let palette else { return }
            program.draw(in: ctx, rect: bounds, palette: palette)
        }
    }
    override class var layerClass: AnyClass { Tiles.self }

    init(program: SvgProgram, palette: SvgPalette) {
        super.init(frame: .zero)
        isOpaque = false
        backgroundColor = .clear
        let t = layer as! Tiles
        t.program = program
        t.palette = palette
        t.levelsOfDetail = 1
        t.levelsOfDetailBias = 3          // 放到 8 倍都有对应的清晰一档
        t.tileSize = CGSize(width: 1024, height: 1024)
        t.contentsScale = UIScreen.main.scale
        t.setNeedsDisplay()
    }
    required init?(coder: NSCoder) { fatalError() }
}
