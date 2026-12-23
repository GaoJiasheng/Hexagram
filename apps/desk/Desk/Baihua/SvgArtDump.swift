#if DEBUG
import SwiftUI

/// 调试:把一批照原图画的图画成 PNG、量出每处字的位置(DESK_DEMO=svgdump DESK_SVGDUMP=目录),与浏览器对照用。
/// 目录里先放 in.json:[{ name, w, h, d, x, accent, paper, png }](scripts/desk/svg-art-compare.mjs 生成);
/// 出 <name>-<宽>-<light|dark>.png(png 为真的出三张:手机宽、iPad 宽浅、深;为 "one" 的只出 iPad 宽浅色)与 out.json:{ name: { ok, texts: [[左, 基线, 宽]] } }。
struct SvgArtDump: View {
    @State private var note = "…"
    var body: some View {
        Text(note).task {
            guard let dir = ProcessInfo.processInfo.environment["DESK_SVGDUMP"],
                  let data = FileManager.default.contents(atPath: dir + "/in.json"),
                  let items = (try? JSONDecoder().decode(JSONValue.self, from: data))?.array else { note = "no in.json"; return }
            var out: [String: Any] = [:]
            for (i, it) in items.enumerated() {
                guard let name = it["name"]?.string else { continue }
                guard let d = SvgDraw(it) else { out[name] = ["ok": false]; continue }
                let p = SvgProgram(d)
                let texts: [[Double]] = p.steps.compactMap { if case .text(let c) = $0 { return [Double(c.left), Double(c.y), Double(c.width)] } else { return nil } }
                out[name] = ["ok": p.complete, "texts": texts]
                let one = it["png"]?.string == "one"
                if one || it["png"]?.bool == true {
                    let th = BookTheme(accent: it["accent"]?.string ?? "#3F6E8C", accent2: "#C7673F", paper: it["paper"]?.string ?? "#F7F5EE")
                    // 与正文里同一个视图、同样的宽:手机 360、iPad 680
                    for (w, dark) in one ? [(680.0, false)] : [(360.0, false), (680.0, false), (680.0, true)] {
                        let r = ImageRenderer(content: SvgArtCanvas(draw: d, accent: th.accentColor, paper: th.paperColor).frame(width: w, height: (w * d.h / d.w).rounded())
                            .background(th.paperColor).environment(\.colorScheme, dark ? .dark : .light))
                        r.scale = w < 500 ? 3 : 2
                        try? r.uiImage?.pngData()?.write(to: URL(fileURLWithPath: "\(dir)/\(name)-\(Int(w))-\(dark ? "dark" : "light").png"))
                    }
                }
                if i % 100 == 0 { note = "\(i)"; await Task.yield() }
            }
            try? JSONSerialization.data(withJSONObject: out).write(to: URL(fileURLWithPath: dir + "/out.json"))
            note = "done \(items.count)"
        }
    }
}
#endif
