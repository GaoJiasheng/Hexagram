import SwiftUI

/// 轻点一段、而展开的译文在本页露不出来时(段尾在页底、段跨几页):不动正文,在这一段旁边浮一张译文卡。
/// 卡可滚动;「在正文里展开」把译文排进正文并翻到它起头那页(已展开、译文在别页的,按钮是「在正文里收起」);
/// 点卡外、点 × 、翻页都收起卡,正文原样不动。
struct TransCardState: Equatable {
    var ch: Int
    var seg: Int
    var text: String
    var anchor: SegAnchor
    /// 这一段在正文里已展开(译文排在别页):卡上的按钮改成「在正文里收起」。
    var inline = false
}

/// 译文卡浮层:摆在这一段所在那一栏的上方或下方(哪边地方大摆哪边),横向对齐那一栏。
struct TransCardLayer: View {
    let card: TransCardState
    let accent: Color
    let expand: () -> Void
    let close: () -> Void

    var body: some View {
        GeometryReader { geo in
            let g = geo.frame(in: .global)
            let W = geo.size.width, H = geo.size.height
            let col = card.anchor.column.offsetBy(dx: -g.minX, dy: -g.minY)
            let seg = card.anchor.seg.offsetBy(dx: -g.minX, dy: -g.minY)
            let tapY = min(max(card.anchor.tap.y - g.minY, 0), H)
            let width = min(W - 32, 560, max(col.width + 24, 340))
            let x = min(max(col.midX - width / 2, 16), W - 16 - width)
            // 上沿让开悬浮按钮那一条,下沿让开页脚
            let top: CGFloat = 52, bottom = H - 48
            // 先看这一段的上方、下方:哪边放得下一张像样的卡放哪边,整段都露着;
            // 都放不下(这一段占满了一栏,长段最常见)就贴着点的那一行,摆在它上方或下方地方大的一边,点的那一行露着
            let roomy: CGFloat = 220
            let above = seg.minY - 10 - top, below = bottom - (seg.maxY + 10)
            let line: CGFloat = 28
            let aboveTap = tapY - line - top, belowTap = bottom - (tapY + line)
            let (regionTop, regionH, alignBottom): (CGFloat, CGFloat, Bool) =
                max(above, below) >= roomy
                    ? (below >= above ? (seg.maxY + 10, below, false) : (top, above, true))
                    : (belowTap >= aboveTap ? (tapY + line, belowTap, false) : (top, aboveTap, true))
            let maxH = min(regionH, max(H * 0.55, 260))
            ZStack(alignment: .topLeading) {
                // 点卡外、在卡外一划:都只是收起(像系统的弹出卡;翻页等收起后再划)
                Color.clear.contentShape(Rectangle())
                    .onTapGesture { close() }
                    .gesture(DragGesture(minimumDistance: 12).onChanged { _ in close() })
                    .accessibilityHidden(true)
                VStack(spacing: 0) {
                    if alignBottom { Spacer(minLength: 0) }
                    TransCardView(text: card.text, accent: accent, maxHeight: maxH, inline: card.inline, expand: expand, close: close)
                    if !alignBottom { Spacer(minLength: 0) }
                }
                .frame(width: width, height: max(regionH, 0))
                .offset(x: x, y: regionTop)
            }
        }
        .transition(.opacity)
    }
}

struct TransCardView: View {
    let text: String
    let accent: Color
    let maxHeight: CGFloat
    var inline = false
    let expand: () -> Void
    let close: () -> Void

    private var body0: some View {
        Text(text)
            .font(Fonts.sys(17))
            .lineSpacing(6)
            .foregroundStyle(Ink.text)
            .frame(maxWidth: .infinity, alignment: .leading)
            .fixedSize(horizontal: false, vertical: true)
            .textSelection(.enabled)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                RoundedRectangle(cornerRadius: 2).fill(accent).frame(width: 3, height: 14)
                Text("译文").font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                Spacer()
                Button(action: close) {
                    Image(systemName: "xmark").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                        .frame(width: 26, height: 26).background(Ink.line.opacity(0.7), in: Circle())
                        .frame(width: 44, height: 36).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("关闭译文")
            }
            .padding(.trailing, -10)
            // 译文短的按内容定高,长的在卡里滚(整张卡封顶 maxHeight,头尾两行之外的高度都给译文)
            ViewThatFits(in: .vertical) {
                body0
                ScrollView { body0.padding(.bottom, 4) }.scrollIndicators(.visible)
            }
            Rectangle().fill(Ink.line).frame(height: 1).padding(.top, 4)
            Button(action: expand) {
                Label(inline ? "在正文里收起" : "在正文里展开", systemImage: inline ? "text.badge.minus" : "text.append")
                    .font(Fonts.sys(14, weight: .semibold, grow: Fonts.growGrid))
                    .foregroundStyle(accent)
                    .padding(.vertical, 6).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(inline ? "收起正文里这一段的译文" : "把译文排进正文,翻到译文那一页")
        }
        .padding(.leading, 18).padding(.trailing, 18).padding(.top, 10).padding(.bottom, 10)
        .frame(maxHeight: maxHeight)
        .background(Ink.paper, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Ink.line, lineWidth: 1))
        .shadow(color: .black.opacity(0.16), radius: 20, y: 8)
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
        .accessibilityAction(.escape) { close() }
    }
}
