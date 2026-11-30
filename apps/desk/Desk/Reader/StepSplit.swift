import Foundation

// 骨架按步分开显示(规格 docs/desk-reading-spec.md §2 I 末「按步分开显示」,§1 skeleton 的 steps[].k)。
// 一步可以从段中间起:步上写 k(from 那一段原文里这一步开头的几个字,取该段内第一次出现处)。
// 一章里只要有一步带 k,这一章每一步开头标一行「第 N 步 · 步名」,从段中间起的步在那里另起一段。
// 原文数据、章段坐标一概不动:插进去的换段与步名行在排版里从偏移中扣掉(InsertMap),同韵文断行那一套。

/// 一章里各步的起点:(段, 段内偏移)。偏移是该段原文的 utf16 下标(没有 k 的步为 0)。
struct StepStarts: Equatable {
    struct Start: Equatable {
        var step: Int     // 第几步(0 起)
        var seg: Int
        var off: Int
    }
    let starts: [Start]

    /// 一章的骨架 → 各步起点。没有一步带 k 的返回 nil(这一章排法不变)。
    /// text(seg) 给该段原文;k 找不到(数据写坏了)的那一步当从段首起。
    init?(steps: [StudyPack.Step], text: (Int) -> String?) {
        guard steps.contains(where: { !($0.k ?? "").isEmpty }) else { return nil }
        starts = steps.enumerated().map { i, s in
            var off = 0
            if let k = s.k, !k.isEmpty, let o = text(s.from) {
                let r = (o as NSString).range(of: k)
                if r.location != NSNotFound { off = r.location }
            }
            return Start(step: i, seg: s.from, off: off)
        }
    }

    init(starts: [Start]) { self.starts = starts }

    /// (段, 偏移) 落在第几步:起点不晚于它的最后一步;在第一步之前的不算。
    func index(seg: Int, off: Int) -> Int? {
        starts.lastIndex { ($0.seg, $0.off) <= (seg, off) }.map { starts[$0].step }
    }

    /// 从这一段段首起的步(步名行排在这一段前头)。
    func heads(seg: Int) -> [Start] { starts.filter { $0.seg == seg && $0.off == 0 } }
    /// 从这一段中间起的步(在这里断开、另起一段),按偏移先后。
    func breaks(seg: Int) -> [Start] { starts.filter { $0.seg == seg && $0.off > 0 }.sorted { $0.off < $1.off } }
    /// 这一段有没有被断开。
    func isSplit(seg: Int) -> Bool { starts.contains { $0.seg == seg && $0.off > 0 } }
}

/// 一层正文在排版里的范围(storage 里的一截)与其中插进去的字:韵文断行符(U+2028,一字)、
/// 按步断开处的换段 + 步名行 + 摊开行(一串)。正文坐标(该层原文的 utf16 下标)与范围内相对坐标互相换算。
struct InsertMap: Equatable {
    struct Insert: Equatable {
        var at: Int       // 插在正文第 at 个 utf16 位置之前
        var len: Int      // 插了几个(utf16)
    }
    /// 按 at 升序;同一位置的几处并成一处也行。
    var inserts: [Insert] = []

    var isEmpty: Bool { inserts.isEmpty }

    /// 正文第 u 个位置 → 范围内相对位置。end:区间的末端(插在 u 处的东西不算进前一截)。
    func local(_ u: Int, end: Bool) -> Int {
        var shift = 0
        for i in inserts {
            if end ? i.at < u : i.at <= u { shift += i.len } else { break }
        }
        return u + shift
    }

    /// 范围内相对位置 → 正文位置(扣掉之前插进去的)。落在插进去的那一截里的,算作它插的位置。
    func text(_ loc: Int) -> Int {
        var removed = 0
        for i in inserts {
            let start = i.at + removed          // 这一截在范围里的起点
            if loc <= start { break }
            if loc < start + i.len { return i.at }
            removed += i.len
        }
        return loc - removed
    }

    /// 从排版结果里认出插进去的字:runs 是这一层正文各截在范围里的相对区间(升序、不重叠,第一截从 0 起),
    /// 截与截之间的空当是插进去的;isSep(相对位置) 判断截内的某个字是不是插进去的断行符。
    static func from(runs: [NSRange], isSep: (Int) -> Bool) -> InsertMap {
        var out: [Insert] = []
        var removed = 0
        var prevEnd = runs.first?.location ?? 0
        for r in runs {
            if r.location > prevEnd {
                let gap = r.location - prevEnd
                out.append(Insert(at: prevEnd - removed, len: gap))
                removed += gap
            }
            var i = r.location
            while i < NSMaxRange(r) {
                if isSep(i) { out.append(Insert(at: i - removed, len: 1)); removed += 1 }
                i += 1
            }
            prevEnd = NSMaxRange(r)
        }
        return InsertMap(inserts: out)
    }
}

extension StudyPack {
    /// 一章里各组列举:锚在哪一段(条目落点里最靠前的那一段)→ 那一段上的各组与它们所在的步(按骨架先后)。
    func spreadGroups(ch: Int) -> [Int: [(step: Int, list: StepList)]] {
        var out: [Int: [(step: Int, list: StepList)]] = [:]
        for (i, s) in (skeleton(ch: ch)?.steps ?? []).enumerated() {
            for l in s.lists ?? [] where !l.items.isEmpty {
                guard let seg = Self.anchorSeg(l) else { continue }
                out[seg, default: []].append((i, l))
            }
        }
        return out
    }
}
