import SwiftUI

/// 原文旁的手绘插图(tu 的 kind「art」):图片随插画按需下载,没到之前留出同样大小的一块,到了再画上(尺寸不变,页不重排)。
struct TuArt: View {
    let d: JSONValue
    let ctx: TuCtx
    @Environment(\.colorScheme) private var scheme

    @MainActor static func image(_ key: String?, study: StudyPack?) -> UIImage? {
        guard let key, let id = study?.book, let book = Library.shared.book(id) else { return nil }
        return ArtStore.shared.image(book, .tu(key))
    }
    @MainActor static func ready(_ tu: Tu, study: StudyPack?) -> Bool { image(tu.d["art"]?.string, study: study) != nil }

    var body: some View {
        let w = ctx.width, h = (w * 2 / 3).rounded()
        ZStack {
            if let img = Self.image(d["art"]?.string, study: ctx.study) {
                Image(uiImage: img).resizable().scaledToFill().frame(width: w, height: h).clipped()
                    .opacity(scheme == .dark ? 0.78 : 1)      // 纸色的画在深色页上压暗一些
            } else {
                Rectangle().fill(ctx.accent.opacity(0.06))
                Text("插图联网后显示").font(ctx.sys(12)).foregroundStyle(Ink.faint)
            }
        }
        .frame(width: w, height: h)
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }
}
