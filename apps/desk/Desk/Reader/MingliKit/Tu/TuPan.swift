import SwiftUI

// 命例亮字图:评语说的是四柱里哪几个字、它们之间怎么牵着。只画评语点到的线、只亮评语点到的字,线上编号,下面照引评语原词。
// 数据可以手工写(desk-tu 的 pan),也可以由 TuAuto 从评语里认出来(PillarPhrases,与命例盘「点词亮字」同一套规则)。

/// d.p [四柱] · d.lit [格…] · d.links [{ a 格, b 格, r, t 原文词, no? }] · d.notes [{ c 格, t }]。格:g0–g3 年月日时干,z0–z3 支。
struct TuPan: View {
    let d: JSONValue
    let ctx: TuCtx

    struct Link { var a: String, b: String, r: TuRelKind, t: String, no: Bool, n: Int }

    static func links(_ d: JSONValue) -> [Link] {
        var out: [Link] = []; var num: [String: Int] = [:]
        for l in d["links"]?.array ?? [] {
            guard let a = l["a"]?.string, let b = l["b"]?.string else { continue }
            let t = l["t"]?.string ?? ""
            let n = num[t] ?? num.count + 1
            num[t] = n
            out.append(Link(a: a, b: b, r: TuRelKind(rawValue: l["r"]?.string ?? "") ?? .to, t: t, no: l["no"]?.bool ?? false, n: n))
        }
        return out
    }

    var body: some View {
        let ps = (d["p"]?.strings ?? []).map { $0.map(String.init) }
        let u = ctx.u, links = Self.links(d)
        let notes = d["notes"]?.array ?? []
        let lit = Set(d["lit"]?.strings ?? []).union(links.flatMap { [$0.a, $0.b] }).union(notes.compactMap { $0["c"]?.string })
        let w = min(ctx.width, 330 * u), cw = w / 4, tile = 40 * u
        let gg = links.filter { $0.a.hasPrefix("g") && $0.b.hasPrefix("g") }, zz = links.filter { $0.a.hasPrefix("z") && $0.b.hasPrefix("z") }
        let depth: ([Link]) -> CGFloat = { ls in ls.isEmpty ? 0 : (12 + 11 * CGFloat(ls.map { abs(Self.col($0.a) - Self.col($0.b)) }.max() ?? 1)) * u }
        let head = 18 * u, topArc = depth(gg), botArc = depth(zz), gap = 26 * u
        let gy = head + topArc + tile / 2, zy = gy + tile + gap
        let h = zy + tile / 2 + botArc + 3 * u
        let P: (String) -> CGPoint = { c in CGPoint(x: cw * (CGFloat(Self.col(c)) + 0.5), y: c.hasPrefix("g") ? gy : zy) }
        VStack(spacing: 10 * u) {
            ZStack(alignment: .topLeading) {
                ForEach(0..<4, id: \.self) { i in
                    Text(["年", "月", "日", "时"][i]).font(ctx.sys(11)).foregroundStyle(i == 2 ? ctx.accent : Ink.faint).position(x: cw * (CGFloat(i) + 0.5), y: 7 * u)
                    if let p = ps[safe: i], p.count == 2 {
                        cell(p[0], on: lit.contains("g\(i)"), me: i == 2, size: tile).position(P("g\(i)"))
                        cell(p[1], on: lit.contains("z\(i)"), me: false, size: tile).position(P("z\(i)"))
                    }
                }
                ForEach(Array(links.enumerated()), id: \.offset) { _, l in line(l, P, tile: tile) }
            }
            .frame(width: w, height: h)
            legend(links, notes: notes, ps: ps)
        }
    }

    private static func col(_ c: String) -> Int { Int(String(c.last ?? "0")) ?? 0 }

    private func cell(_ t: String, on: Bool, me: Bool, size: CGFloat) -> some View {
        let c = TuColor.of(t)
        return Text(t).font(ctx.song(21, bold: on)).foregroundStyle(c)
            .frame(width: size, height: size)
            .background(on ? c.opacity(0.17) : .clear, in: RoundedRectangle(cornerRadius: 7))
            .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(on ? c : Ink.line, lineWidth: on ? 1.6 : 0.8))
            .overlay(alignment: .topLeading) { if me { Text("我").font(ctx.sys(9, .bold)).foregroundStyle(Ink.card).padding(2).background(ctx.accent, in: RoundedRectangle(cornerRadius: 3)).offset(x: -5, y: -5) } }
            .opacity(on ? 1 : 0.42)
    }

    @ViewBuilder private func line(_ l: Link, _ P: (String) -> CGPoint, tile: CGFloat) -> some View {
        let u = ctx.u, a = P(l.a), b = P(l.b), half = tile / 2
        let span = CGFloat(abs(Self.col(l.a) - Self.col(l.b)))
        if l.a.first == l.b.first {
            let up = l.a.hasPrefix("g"), s: CGFloat = up ? -1 : 1
            let off = (b.x > a.x ? 7 : -7) * u
            let p = CGPoint(x: a.x + off, y: a.y + s * (half + 2 * u)), q = CGPoint(x: b.x - off, y: b.y + s * (half + 2 * u))
            let bend = (b.x > a.x ? 1 : -1) * (up ? 1 : -1) * (6 + 11 * span) * u * 0.92
            TuArrow(a: p, b: q, kind: l.r, bend: bend, blocked: l.no, u: u * 0.9)
            badge(l).position(TuArrow.point(p, q, bend: bend, at: l.no ? 0.26 : 0.5))
        } else {
            let v: CGFloat = b.y > a.y ? 1 : -1
            let dx = b.x - a.x, sx = dx == 0 ? 0 : (dx > 0 ? 1 : -1) * 9 * u
            let p = CGPoint(x: a.x + sx, y: a.y + v * (half + 2 * u)), q = CGPoint(x: b.x - sx, y: b.y - v * (half + 2 * u))
            TuArrow(a: p, b: q, kind: l.r, blocked: l.no, u: u * 0.9)
            badge(l).position(x: (p.x + q.x) / 2 + (dx == 0 || l.no ? 13 * u : 0), y: (p.y + q.y) / 2)
        }
    }
    private func badge(_ l: Link) -> some View {
        Text("\(l.n)").font(ctx.sys(9.5, .bold)).foregroundStyle(Ink.card).frame(width: 14 * ctx.u, height: 14 * ctx.u).background(l.r.color, in: Circle())
    }

    private func legend(_ links: [Link], notes: [JSONValue], ps: [[String]]) -> some View {
        var seen = Set<Int>()
        let first = links.filter { seen.insert($0.n).inserted }
        let ch: (String) -> String = { c in ps[safe: Self.col(c)]?[safe: c.hasPrefix("g") ? 0 : 1] ?? "" }
        return VStack(alignment: .leading, spacing: 5 * ctx.u) {
            ForEach(first, id: \.n) { l in
                HStack(alignment: .firstTextBaseline, spacing: 6 * ctx.u) {
                    badge(l).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 3 * ctx.u }
                    Text(l.t.isEmpty ? ch(l.a) + l.r.rawValue + ch(l.b) : l.t).font(ctx.song(13.5)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                }
            }
            ForEach(Array(notes.enumerated()), id: \.offset) { _, n in
                let c = ch(n["c"]?.string ?? "")
                HStack(alignment: .firstTextBaseline, spacing: 6 * ctx.u) {
                    Text(c).font(ctx.song(13, bold: true)).foregroundStyle(TuColor.of(c)).frame(width: 14 * ctx.u)
                    Text(n["t"]?.string ?? "").font(ctx.song(13.5)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .frame(maxWidth: 330 * ctx.u, alignment: .leading)
    }
}

/// 梅花占例:本卦(上下两半标体、用)→ 互 → 变,各写与体的生克。只排结构。
struct TuTiyong: View {
    let e: StudyPack.MeihuaCase
    let ctx: TuCtx
    var body: some View {
        let c = MeihuaRules.cast(e), u = ctx.u
        let lowerTi = c.dong > 3
        HStack(alignment: .top, spacing: 8 * u) {
            col("本卦", c.ben, up: (c.upper, lowerTi ? "用" : "体"), down: (c.lower, lowerTi ? "体" : "用"), ti: c.ti, dong: c.dong)
            arrow
            col("互卦", (LiuyaoRules.trigramBinary[c.hu[1]] ?? "") + (LiuyaoRules.trigramBinary[c.hu[0]] ?? ""), up: (c.hu[0], ""), down: (c.hu[1], ""), ti: c.ti, dong: nil)
            arrow
            col("变卦", c.bian, up: (LiuyaoRules.upper(c.bian) ?? "", lowerTi ? "" : "体"), down: (LiuyaoRules.lower(c.bian) ?? "", lowerTi ? "体" : ""), ti: c.ti, dong: nil)
        }
    }
    private var arrow: some View { Image(systemName: "chevron.right").font(ctx.sys(11, .semibold)).foregroundStyle(Ink.faint).padding(.top, 52 * ctx.u) }
    private func col(_ name: String, _ bits: String, up: (String, String), down: (String, String), ti: String, dong: Int?) -> some View {
        let u = ctx.u, n = LiuyaoRules.name(bits) ?? ""
        return VStack(spacing: 5 * u) {
            Text(name).font(ctx.sys(11)).foregroundStyle(Ink.faint)
            VStack(spacing: 6 * u) { half(up, bits.suffix(3), ti, dong.map { $0 > 3 } ?? false); half(down, bits.prefix(3), ti, dong.map { $0 <= 3 } ?? false) }
            Text(n).font(ctx.song(14, bold: true)).foregroundStyle(Ink.text)
        }
        .frame(maxWidth: 104 * u)
    }
    private func half(_ t: (String, String), _ bits: Substring, _ ti: String, _ moves: Bool) -> some View {
        let u = ctx.u, wx = LiuyaoRules.trigramWuxing[t.0] ?? "", c = WuxingColor.of(wx), isTi = t.1 == "体"
        return HStack(spacing: 6 * u) {
            GuaGlyph(binary: String(bits), width: 34 * u, lineHeight: 5 * u).foregroundStyle(c)
            VStack(alignment: .leading, spacing: 0) {
                Text(t.0 + wx).font(ctx.song(12.5, bold: true)).foregroundStyle(c)
                Text(isTi ? "体" : (t.1.isEmpty ? "" : t.1 + " ") + (MeihuaRules.relation(t.0, toTi: ti) ?? "") + (moves ? " 动" : "")).font(ctx.sys(10.5)).foregroundStyle(isTi ? ctx.accent : Ink.soft)
            }
            .fixedSize()
        }
        .padding(5 * u).frame(maxWidth: .infinity)
        .background(isTi ? ctx.accent.opacity(0.12) : .clear, in: RoundedRectangle(cornerRadius: 6))
    }
}
