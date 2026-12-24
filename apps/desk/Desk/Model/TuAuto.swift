import Foundation

/// 机算出来的图:梅花占例的体用图、段上挂着的底座件(读法包 figs)。
/// 命例的亮字图一律手工写(desk-tu 的 pan):从评语里自动认关系只认得出「谁合谁冲」,抓不住这一例真正要说的(2026-12-23 验收撤掉自动的)。
/// 手工画的(desk-tu)优先:同一段已有手工图的,机算的让开。
enum TuAuto {
    /// 一章的全部图:段下标 → 图(按出现次序)。
    static func chapter(_ pack: StudyPack, ch: Int, text: @escaping (Int) -> String?, segCount: Int) -> [Int: [Tu]] {
        var out: [Int: [Tu]] = [:]
        for var t in pack.tu where t.ch == ch && t.seg < segCount {
            // 图紧跟着它讲的那几句时不必再印一遍;离得远(没处可插、排在长段段末)才带出那一句
            if let o = text(t.seg) as NSString?, !t.k.isEmpty, o.length > 300 {
                let r = o.range(of: t.k)
                t.cite = r.location != NSNotFound && min(t.at ?? o.length, o.length) - NSMaxRange(r) > 160
            }
            out[t.seg, default: []].append(t)
        }
        for (i, f) in pack.figs.enumerated() {
            guard f.ch == ch, let s = f.seg, s < segCount, out[s] == nil, Self.staticKits.contains(f.kit) else { continue }
            out[s] = [Tu(id: "f\(i)", ch: ch, seg: s, k: f.k, title: "这一段说的" + (FigKit(rawValue: f.kit)?.title ?? "图"), kind: .kit, d: .object(["fi": .number(Double(i))]))]
        }
        for (i, e) in pack.meihua.enumerated() where e.ch == ch && e.seg < segCount && out[e.seg, default: []].allSatisfy({ $0.kind == .art }) {
            out[e.seg, default: []].append(Tu(id: "m\(i)", ch: ch, seg: e.seg, title: "\u{300C}\(e.title)\u{300D}的卦\u{FF1A}本 · 互 · 变", say: "动爻所在的那一半是用\u{FF0C}不动的那一半是体\u{FF1B}其余各卦都拿来与体论生克\u{3002}", kind: .tiyong, d: .object(["ex": .number(Double(i))])))
        }
        return out
    }
    /// 段上的件画成静态小图也看得明白的几种(要分步、要拖的不画:起柱、装卦、起例)。
    static let staticKits: Set<String> = []
}
