#if DEBUG
import SwiftUI

/// 调试:把一本书的原文旁的图逐张画成 PNG(DESK_DEMO=tudump DESK_BOOK=… DESK_TUDUMP=目录 [DESK_TUW=宽] [DESK_TUFS=字号] [DESK_TUDARK=1] [DESK_CH=章]),人眼过样张用。
struct TuDump: View {
    let book: BookInfo
    let pack: BookPack
    @State private var note = "…"
    var body: some View {
        Text(note).task {
            let env = ProcessInfo.processInfo.environment
            for _ in 0..<60 where StudyStore.pack(book.id) == nil { try? await Task.sleep(for: .milliseconds(500)) }   // 头一次打开:等读法包下完
            guard let dir = env["DESK_TUDUMP"], let study = StudyStore.pack(book.id) else { note = "no study / dir"; return }
            try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
            let w = CGFloat(Double(env["DESK_TUW"] ?? "") ?? 354), fs = CGFloat(Double(env["DESK_TUFS"] ?? "") ?? 21)
            var n = 0, index: [String] = []
            for ch in pack.chapters where env["DESK_CH"] == nil || env["DESK_CH"] == String(ch.no) {
                for (seg, ts) in TuLines.chapter(study, ch).sorted(by: { $0.key < $1.key }) {
                    for t in ts {
                        let ctx = TuCtx(width: w, u: TuCtx.scale(fontSize: fs, width: w), accent: book.theme.accentColor, accent2: book.theme.accent2Color, study: study, pack: pack)
                        if t.kind == .art { for _ in 0..<60 where !TuArt.ready(t, study: study) { try? await Task.sleep(for: .milliseconds(250)) } }   // 等插图下到
                        var size = CGSize.zero
                        ImageRenderer(content: TuView(tu: t, ctx: ctx)).render { s, _ in size = s }
                        let r = ImageRenderer(content: TuView(tu: t, ctx: ctx).frame(width: ceil(size.width), height: ceil(size.height), alignment: .top).padding(6).background(Ink.paper).environment(\.colorScheme, env["DESK_TUDARK"] == "1" ? .dark : .light))
                        r.scale = 2
                        guard let d = r.uiImage?.pngData() else { continue }
                        let name = String(format: "%03d-%03d-%@-%@", ch.no, seg, t.kind.rawValue, t.id)
                        try? d.write(to: URL(fileURLWithPath: dir).appendingPathComponent(name + ".png"))
                        index.append(name + "\t" + t.title); n += 1
                        if n % 20 == 0 { note = "\(n)"; await Task.yield() }
                    }
                }
            }
            try? index.joined(separator: "\n").write(toFile: dir + "/index.txt", atomically: true, encoding: .utf8)
            note = "done \(n)"
        }
    }
}
#endif
