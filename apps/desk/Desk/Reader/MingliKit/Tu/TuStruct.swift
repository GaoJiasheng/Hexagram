import SwiftUI

// 结构类与示意类的画法。数据格式见 docs/desk-reading-spec.md §6.14;每种画法一个视图,只读数据,不藏状态(不点也看得懂)。

private func trim(_ a: CGPoint, _ b: CGPoint, _ ra: CGFloat, _ rb: CGFloat) -> (CGPoint, CGPoint) {
    let dx = b.x - a.x, dy = b.y - a.y, l = max(hypot(dx, dy), 1)
    let k1 = min(ra, l * 0.4) / l, k2 = min(rb, l * 0.4) / l
    return (CGPoint(x: a.x + dx * k1, y: a.y + dy * k1), CGPoint(x: b.x - dx * k2, y: b.y - dy * k2))
}

// MARK: rel 字与字之间的箭头

/// d.nodes [{ id, t, sub?, x, y, lit?, dim?, icon?, wx? }](x、y 是格子坐标,从 0 起,可带小数)· d.links [{ a, b, r, t?, no?, bend? }]。
/// r 见 TuRelKind;t 是标在线上的原文词;no = 拦住了、成不了(线上打叉)。
struct TuRel: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        let nodes = d["nodes"]?.array ?? [], links = d["links"]?.array ?? []
        let mx = nodes.compactMap { $0["x"]?.number }.max() ?? 0
        let ys = nodes.compactMap { $0["y"]?.number }, y0 = ys.min() ?? 0, my = (ys.max() ?? 0) - y0
        let u = ctx.u, disc = 40 * u
        let hasSub = nodes.contains { $0["sub"]?.string != nil || $0["icon"] != nil }
        let rowH = (hasSub ? 94 : 76) * u
        let w = min(ctx.width, CGFloat(mx + 1) * 132 * u)
        let cw = w / CGFloat(mx + 1)
        // 弯线鼓出去的那一截:上下各留多少(往右走的线 bend 为正是往上弯,往左走的反过来)
        let X = Dictionary(nodes.map { ($0["id"]?.string ?? $0["t"]?.string ?? "", $0["x"]?.number ?? 0) }, uniquingKeysWith: { a, _ in a })
        let bows = links.map { l -> CGFloat in CGFloat((l["bend"]?.number ?? 0) * ((X[l["b"]?.string ?? ""] ?? 0) >= (X[l["a"]?.string ?? ""] ?? 0) ? 1 : -1)) * u }
        let upPad = max(0, (bows.max() ?? 0) - disc / 2 + 12 * u), downPad = max(0, -(bows.min() ?? 0) - disc / 2 - (hasSub ? 16 : 0) * u + 12 * u)
        let h = CGFloat(my) * rowH + disc + (hasSub ? (nodes.contains { $0["icon"] != nil } ? 26 : 20) : 4) * u + upPad + downPad
        let at: (JSONValue) -> CGPoint = { n in
            CGPoint(x: cw * (CGFloat(n["x"]?.number ?? 0) + 0.5), y: upPad + rowH * CGFloat((n["y"]?.number ?? 0) - y0) + disc / 2 + 1)
        }
        let pos = Dictionary(nodes.map { ($0["id"]?.string ?? $0["t"]?.string ?? "", $0) }, uniquingKeysWith: { a, _ in a })
        let half: (JSONValue) -> CGFloat = { n in
            let c = CGFloat((n["t"]?.string ?? "").count)
            return c > 2 ? (c * 14 * u + 20 * u) / 2 : disc / 2
        }
        // 每个字占的地方:圆,连同下面那行小字(线从这两块外面起笔,线上的字也不压它们)
        let boxes: (JSONValue) -> [CGRect] = { n in
            let p = at(n), hw = half(n)
            var out = [CGRect(x: p.x - hw, y: p.y - disc / 2, width: hw * 2, height: disc)]
            let under = n["icon"] != nil ? (n["t"]?.string ?? "") : (n["sub"]?.string ?? "")
            if !under.isEmpty {
                let sw = min(cw, CGFloat(under.count) * 11.5 * u)
                out.append(CGRect(x: p.x - sw / 2, y: p.y + disc / 2 + 1, width: sw, height: 17 * u))
            }
            return out
        }
        let segs = links.map { l -> (CGPoint, CGPoint)? in
            guard let a = pos[l["a"]?.string ?? ""], let b = pos[l["b"]?.string ?? ""] else { return nil }
            let pa = at(a), pb = at(b)
            if abs(pa.y - pb.y) < rowH * 0.3 { return trim(pa, pb, half(a) + 4 * u, half(b) + 4 * u) }
            return trim(pa, pb, Self.leave(pa, toward: pb, half: half(a), disc: disc, boxes: boxes(a), pad: 4 * u),
                        Self.leave(pb, toward: pa, half: half(b), disc: disc, boxes: boxes(b), pad: 4 * u))
        }
        let labels = Self.place(links, segs: segs, avoid: nodes.flatMap(boxes), size: CGSize(width: w, height: h), rowH: rowH, u: u)
        ZStack(alignment: .topLeading) {
            ForEach(Array(links.enumerated()), id: \.offset) { i, l in
                if let (p, q) = segs[i] {
                    let kind = TuRelKind(rawValue: l["r"]?.string ?? "") ?? .to
                    let flat = abs(p.y - q.y) < 1
                    TuArrow(a: p, b: q, kind: kind, bend: CGFloat(l["bend"]?.number ?? 0) * u, blocked: l["no"]?.bool ?? false, u: u)
                    if let t = l["t"]?.string {
                        // 横线上的字比两头的空还宽:字缩一点,缩不下去就算了(最小八成)
                        let room = flat ? hypot(q.x - p.x, q.y - p.y) / CGFloat(max(1, t.count)) : 99
                        Text(t).font(ctx.song(min(12.5, max(10, room / u)), bold: true)).foregroundStyle(kind.color)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 3 * u).padding(.vertical, 0.5 * u)
                            .background(Ink.card.opacity(0.9), in: RoundedRectangle(cornerRadius: 3))
                            .fixedSize()
                            .position(labels[i])
                    }
                }
            }
            ForEach(Array(nodes.enumerated()), id: \.offset) { _, n in
                let p = at(n), t = n["t"]?.string ?? "", sub = n["sub"]?.string ?? ""
                Group {
                    if let ic = n["icon"]?.string.flatMap(TuIconName.init(rawValue:)) {
                        VStack(spacing: 1) {
                            TuIcon(name: ic, size: disc, color: TuColor.wx(n["wx"]?.string) ?? TuColor.of(t))
                            Text(t).font(ctx.song(13, bold: true)).foregroundStyle(TuColor.wx(n["wx"]?.string) ?? TuColor.of(t)).fixedSize()
                        }
                        .opacity(n["dim"]?.bool == true ? 0.4 : 1)
                        .position(x: p.x, y: p.y + 9 * u)
                    } else {
                        TuDisc(t: t, sub: "", lit: n["lit"]?.bool ?? false, dim: n["dim"]?.bool ?? false, size: disc, ctx: ctx, tint: TuColor.wx(n["wx"]?.string)).position(p)
                        if !sub.isEmpty {
                            Text(sub).font(ctx.sys(11)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).lineLimit(1).minimumScaleFactor(0.7)
                                .frame(width: cw).position(x: p.x, y: p.y + disc / 2 + 10 * u)
                        }
                    }
                }
            }
        }
        .frame(width: w, height: h)
    }

    /// 从一个字出发往另一个字画线:走出圆、也走出底下那行小字,才起笔。返回要让开的长度。
    static func leave(_ p: CGPoint, toward q: CGPoint, half: CGFloat, disc: CGFloat, boxes: [CGRect], pad: CGFloat) -> CGFloat {
        let len = hypot(q.x - p.x, q.y - p.y)
        guard len > 1 else { return 0 }
        let v = CGVector(dx: (q.x - p.x) / len, dy: (q.y - p.y) / len)
        var out = disc / 2 + pad, s = out
        while s < len * 0.45 {
            let at = CGPoint(x: p.x + v.dx * s, y: p.y + v.dy * s)
            if boxes.enumerated().contains(where: { i, r in (i > 0 || half > disc / 2 + 1) && r.insetBy(dx: -pad / 2, dy: -pad / 2).contains(at) }) { out = s + pad / 2 }
            s += 1
        }
        return out
    }

    /// 线上的字放哪儿:横线写在线的上方;斜线、竖线写在线的旁边——两侧各试几处,挑不压字、不压别的线、不出边的那一处。
    static func place(_ links: [JSONValue], segs: [(CGPoint, CGPoint)?], avoid: [CGRect], size: CGSize, rowH: CGFloat, u: CGFloat) -> [CGPoint] {
        var taken = avoid, out: [CGPoint] = []
        for (i, l) in links.enumerated() {
            guard let (p, q) = segs[i], let t = l["t"]?.string else { out.append(.zero); continue }
            let bend = CGFloat(l["bend"]?.number ?? 0) * u, no = l["no"]?.bool ?? false
            let m = TuArrow.mid(p, q, bend: bend)
            let half = CGSize(width: (CGFloat(t.count) * 12.5 + 5) * u / 2, height: 9 * u)
            func box(_ c: CGPoint) -> CGRect { CGRect(x: c.x - half.width, y: c.y - half.height, width: half.width * 2, height: half.height * 2) }
            var c = CGPoint(x: m.x, y: bend == 0 ? m.y - (no ? 16 : 11) * u : m.y + (no ? 16 * u : 0))
            if bend == 0, abs(p.y - q.y) >= 1 {
                let len = max(1, hypot(q.x - p.x, q.y - p.y)), n = CGVector(dx: -(q.y - p.y) / len, dy: (q.x - p.x) / len)
                let off = abs(n.dx) * half.width + abs(n.dy) * half.height + (no ? 8 : 2) * u
                var best = CGFloat.greatestFiniteMagnitude
                for f in [0.5, 0.4, 0.6, 0.3, 0.7] as [CGFloat] {
                    for side in [1, -1] as [CGFloat] {
                        let k = CGPoint(x: p.x + (q.x - p.x) * f + n.dx * off * side, y: p.y + (q.y - p.y) * f + n.dy * off * side), r = box(k)
                        var cost = abs(f - 0.5) * 40
                        for a in taken { let x = a.intersection(r); if !x.isNull { cost += 20 + x.width * x.height } }
                        cost += max(0, -r.minX) * 60 + max(0, r.maxX - size.width) * 60 + max(0, -r.minY) * 60 + max(0, r.maxY - size.height) * 60
                        for (j, s) in segs.enumerated() where j != i {
                            guard let (a, b) = s else { continue }
                            for step in 0...20 where r.contains(CGPoint(x: a.x + (b.x - a.x) * CGFloat(step) / 20, y: a.y + (b.y - a.y) * CGFloat(step) / 20)) { cost += 25 }
                        }
                        if cost < best { best = cost; c = k }
                    }
                }
            }
            taken.append(box(c)); out.append(c)
        }
        return out
    }
}

// MARK: verse 一句对一句

/// d.lines [{ o 原文, say 今天的话, icon?, lit? }]:左边原文、右边一句白话;窄了上下排。
struct TuVerse: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        let ls = d["lines"]?.array ?? [], u = ctx.u
        let longest = ls.compactMap { $0["o"]?.string?.count }.max() ?? 4
        let hasIcon = ls.contains { $0["icon"]?.string != nil }
        let oW = CGFloat(longest) * 15.5 * u + 4
        let side = oW + (hasIcon ? 34 * u : 0) < ctx.width * 0.55
        VStack(alignment: .leading, spacing: 9 * u) {
            ForEach(Array(ls.enumerated()), id: \.offset) { i, l in
                let o = l["o"]?.string ?? "", say = l["say"]?.string ?? "", lit = l["lit"]?.bool ?? false
                let ic = l["icon"]?.string.flatMap(TuIconName.init(rawValue:))
                HStack(alignment: side ? .center : .top, spacing: 9 * u) {
                    if hasIcon {
                        if let ic { TuIcon(name: ic, size: 30 * u, color: TuColor.wx(l["wx"]?.string) ?? ctx.accent) }
                        else { Color.clear.frame(width: 30 * u, height: 1) }
                    }
                    if side {
                        Text(o).font(ctx.song(15.5, bold: lit)).foregroundStyle(lit ? ctx.accent : Ink.text).frame(width: oW, alignment: .leading)
                        Rectangle().fill(ctx.accent.opacity(0.35)).frame(width: 1).frame(minHeight: 18 * u)
                        Text(say).font(ctx.sys(13)).lineSpacing(2.5 * u).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 0)
                    } else {
                        VStack(alignment: .leading, spacing: 2 * u) {
                            Text(o).font(ctx.song(15, bold: lit)).foregroundStyle(lit ? ctx.accent : Ink.text).fixedSize(horizontal: false, vertical: true)
                            Text(say).font(ctx.sys(12.5)).lineSpacing(2.5 * u).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                        }
                        Spacer(minLength: 0)
                    }
                }
                if i < ls.count - 1 { Rectangle().fill(Ink.line).frame(height: 0.6) }
            }
        }
    }
}

// MARK: ping 天平

/// d.l / d.r { t, items [字…], sub? } · d.tilt(-1 左沉 … 1 右沉)· d.fix { side: "l"|"r", t }(往哪边添什么 / 减什么)。
struct TuPing: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        let u = ctx.u, w = min(ctx.width, 360 * u), h = 132 * u
        let tilt = CGFloat(max(-1, min(1, d["tilt"]?.number ?? 0)))
        let arm = w * 0.29, dy = tilt * 17 * u, cx = w / 2, top = 20 * u
        let L = CGPoint(x: cx - arm, y: top - dy), R = CGPoint(x: cx + arm, y: top + dy)
        ZStack(alignment: .topLeading) {
            Canvas { g, _ in
                let ink = GraphicsContext.Shading.color(Ink.soft)
                func s(_ ps: [CGPoint], _ lw: CGFloat) { var p = Path(); p.addLines(ps); g.stroke(p, with: ink, style: StrokeStyle(lineWidth: lw * u, lineCap: .round)) }
                s([CGPoint(x: cx, y: top - 7 * u), CGPoint(x: cx, y: h - 6 * u)], 3)
                s([CGPoint(x: cx - 26 * u, y: h - 5 * u), CGPoint(x: cx + 26 * u, y: h - 5 * u)], 4)
                s([L, R], 3)
                g.fill(Path(ellipseIn: CGRect(x: cx - 4 * u, y: top - 4 * u, width: 8 * u, height: 8 * u)), with: .color(ctx.accent))
                for p in [L, R] {
                    let py = p.y + 54 * u, r = 42 * u
                    s([p, CGPoint(x: p.x - r, y: py)], 1); s([p, CGPoint(x: p.x + r, y: py)], 1)
                    var a = Path(); a.move(to: CGPoint(x: p.x - r - 4 * u, y: py)); a.addQuadCurve(to: CGPoint(x: p.x + r + 4 * u, y: py), control: CGPoint(x: p.x, y: py + 22 * u)); a.closeSubpath()
                    g.fill(a, with: .color(Ink.line)); g.stroke(a, with: ink, style: StrokeStyle(lineWidth: 1.2 * u))
                }
            }
            pan(d["l"], at: L); pan(d["r"], at: R)
        }
        .frame(width: w, height: h)
    }
    private func pan(_ v: JSONValue?, at p: CGPoint) -> some View {
        let items = v?["items"]?.strings ?? [], u = ctx.u
        let size = (items.count > 4 ? 19 : 23) * u
        return ZStack {
            HStack(spacing: 2 * u) {
                ForEach(Array(items.enumerated()), id: \.offset) { _, t in
                    Text(t).font(ctx.song(items.count > 4 ? 12 : 14, bold: true)).foregroundStyle(Color(UIColor.pair("#FFFFFF", "#171513")))
                        .frame(minWidth: size, minHeight: size).padding(.horizontal, t.count > 1 ? 4 * u : 0).background(TuColor.of(t) == Ink.text ? ctx.accent : TuColor.of(t), in: RoundedRectangle(cornerRadius: 4))
                }
            }
            .fixedSize().position(x: p.x, y: p.y + 41 * u)
            Text(v?["t"]?.string ?? "").font(ctx.song(13.5, bold: true)).foregroundStyle(Ink.text).fixedSize().position(x: p.x, y: p.y + 78 * u)
        }
    }
}

// MARK: jar 水位

/// d.jars [{ head, level 0…1, act 做法, o? 原文, dir: "in"|"out"|"" , lit? }]:一缸水的多少 = 日主(或那一神)的强弱,箭头 = 添还是放。
struct TuJar: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        let js = d["jars"]?.array ?? [], u = ctx.u
        let n = max(js.count, 1)
        let cw = min((ctx.width - CGFloat(n - 1) * 6 * u) / CGFloat(n), 104 * u)
        let jw = min(cw * 0.62, 50 * u), jh = 62 * u
        let water = TuColor.wx(d["wx"]?.string) ?? WuxingColor.of("水")
        HStack(alignment: .top, spacing: 6 * u) {
            ForEach(Array(js.enumerated()), id: \.offset) { _, j in
                let lv = CGFloat(max(0, min(1.12, j["level"]?.number ?? 0.5))), dir = j["dir"]?.string ?? "", lit = j["lit"]?.bool ?? false
                VStack(spacing: 4 * u) {
                    Text(j["head"]?.string ?? "").font(ctx.song(14, bold: true)).foregroundStyle(lit ? ctx.accent : Ink.text).lineLimit(1).minimumScaleFactor(0.7)
                    ZStack(alignment: .topLeading) {
                        Canvas { g, s in
                            let x = (s.width - jw) / 2, y0 = 14 * u
                            let body = CGRect(x: x, y: y0, width: jw, height: jh)
                            let shape = Path(roundedRect: body, cornerSize: CGSize(width: 9 * u, height: 9 * u))
                            var clip = g; clip.clip(to: shape)
                            let wy = y0 + jh * (1 - min(lv, 1))
                            clip.fill(Path(CGRect(x: x, y: wy, width: jw, height: jh)), with: .color(water.opacity(0.42)))
                            clip.fill(Path(CGRect(x: x, y: wy, width: jw, height: 2 * u)), with: .color(water))
                            // 中和的那条线
                            var m = Path(); m.move(to: CGPoint(x: x + 3, y: y0 + jh / 2)); m.addLine(to: CGPoint(x: x + jw - 3, y: y0 + jh / 2))
                            g.stroke(m, with: .color(Ink.faint.opacity(0.8)), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                            g.stroke(shape, with: .color(lit ? ctx.accent : Ink.soft), style: StrokeStyle(lineWidth: 1.6 * u))
                            if lv > 1 {     // 满出来
                                for sx in [x - 4 * u, x + jw + 4 * u] { var p = Path(); p.move(to: CGPoint(x: sx, y: y0 + 2)); p.addLine(to: CGPoint(x: sx, y: y0 + 22 * u)); g.stroke(p, with: .color(water), style: StrokeStyle(lineWidth: 2.4 * u, lineCap: .round)) }
                            }
                            // 添 / 放
                            func arrow(_ a: CGPoint, _ b: CGPoint, _ c: Color) {
                                var p = Path(); p.move(to: a); p.addLine(to: b); g.stroke(p, with: .color(c), style: StrokeStyle(lineWidth: 2.2 * u, lineCap: .round))
                                let t = atan2(b.y - a.y, b.x - a.x), k = 6 * u
                                var h = Path(); h.move(to: b); h.addLine(to: CGPoint(x: b.x - k * cos(t - 0.5), y: b.y - k * sin(t - 0.5))); h.addLine(to: CGPoint(x: b.x - k * cos(t + 0.5), y: b.y - k * sin(t + 0.5))); h.closeSubpath()
                                g.fill(h, with: .color(c))
                            }
                            let cx = s.width / 2
                            if dir == "in" { arrow(CGPoint(x: cx, y: 0), CGPoint(x: cx, y: 22 * u), WuxingColor.of("木")) }
                            if dir == "out" { arrow(CGPoint(x: x + jw - 4 * u, y: y0 + jh * 0.72), CGPoint(x: x + jw + 15 * u, y: y0 + jh * 0.86), Ink.cinnabar) }
                        }
                    }
                    .frame(width: cw, height: jh + 18 * u)
                    if let a = j["act"]?.string { Text(a).font(ctx.sys(12, .semibold)).foregroundStyle(dir == "in" ? WuxingColor.of("木") : dir == "out" ? Ink.cinnabar : Ink.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true) }
                    if let o = j["o"]?.string { Text(o).font(ctx.song(12)).foregroundStyle(Ink.text).multilineTextAlignment(.center).lineSpacing(1.5).fixedSize(horizontal: false, vertical: true) }
                }
                .frame(width: cw)
            }
        }
    }
}

// MARK: hill 十二长生的坡

/// d.lit [位名…] · d.notes { 位名: 原文词 } · d.gan 天干(给了就在每位下标出这一干在哪一支,阴干逆行按《三命通会》等通行表;不给只画十二位)。
/// 另一种:d.pts [{ t 横轴上的字(四季、日子……), n 那一处的原文词, h 高低 0…1 }] —— 横轴不是十二位时用它。
struct TuHill: View {
    let d: JSONValue
    let ctx: TuCtx
    private static let height: [CGFloat] = [0.34, 0.5, 0.68, 0.88, 1, 0.8, 0.6, 0.4, 0.22, 0.06, 0.1, 0.2]
    var body: some View {
        if let pts = d["pts"]?.array, pts.count >= 2 { slope(pts) } else { stages }
    }
    private func slope(_ pts: [JSONValue]) -> some View {
        let u = ctx.u, w = min(ctx.width, 440 * u), n = CGFloat(pts.count), col = TuColor.wx(d["wx"]?.string) ?? ctx.accent
        let top = 30 * u, rise = 66 * u, base = top + rise + 14 * u
        let P = pts.enumerated().map { i, q in CGPoint(x: w * (CGFloat(i) + 0.5) / n, y: top + rise * (1 - CGFloat(q["h"]?.number ?? 0.5))) }
        return ZStack(alignment: .topLeading) {
            Canvas { g, _ in
                var p = Path(); p.move(to: P[0])
                for i in 1..<P.count { let m = (P[i - 1].x + P[i].x) / 2; p.addCurve(to: P[i], control1: CGPoint(x: m, y: P[i - 1].y), control2: CGPoint(x: m, y: P[i].y)) }
                var f = p; f.addLine(to: CGPoint(x: P[P.count - 1].x, y: base)); f.addLine(to: CGPoint(x: P[0].x, y: base)); f.closeSubpath()
                g.fill(f, with: .linearGradient(Gradient(colors: [col.opacity(0.22), col.opacity(0.03)]), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: base)))
                g.stroke(p, with: .color(col.opacity(0.8)), style: StrokeStyle(lineWidth: 2 * u, lineCap: .round))
            }
            .frame(width: w, height: base)
            ForEach(P.indices, id: \.self) { i in
                Circle().fill(col).frame(width: 11 * u, height: 11 * u).position(P[i])
                Text(pts[i]["n"]?.string ?? "").font(ctx.song(15, bold: true)).foregroundStyle(col).fixedSize().position(x: P[i].x, y: P[i].y - 17 * u)
                Text(pts[i]["t"]?.string ?? "").font(ctx.sys(12, .medium)).foregroundStyle(Ink.text).fixedSize().position(x: P[i].x, y: base + 11 * u)
            }
        }
        .frame(width: w, height: base + 22 * u)
    }
    private var stages: some View {
        let u = ctx.u, w = min(ctx.width, 520 * u), lit = Set(d["lit"]?.strings ?? [])
        let gan = d["gan"]?.string, order = gan.flatMap { GanzhiRules.changshengOrder($0) }
        let top = 34 * u, rise = 62 * u, base = top + rise + 14 * u
        let names = GanzhiRules.changshengNames
        let P: (Int) -> CGPoint = { i in CGPoint(x: w * (CGFloat(i) + 0.5) / 12, y: top + rise * (1 - Self.height[i])) }
        let col = gan.map(TuColor.of) ?? ctx.accent
        return ZStack(alignment: .topLeading) {
            Canvas { g, _ in
                var p = Path(); p.move(to: P(0))
                for i in 1..<12 { let a = P(i - 1), b = P(i), m = (a.x + b.x) / 2; p.addCurve(to: b, control1: CGPoint(x: m, y: a.y), control2: CGPoint(x: m, y: b.y)) }
                var f = p; f.addLine(to: CGPoint(x: P(11).x, y: base)); f.addLine(to: CGPoint(x: P(0).x, y: base)); f.closeSubpath()
                g.fill(f, with: .linearGradient(Gradient(colors: [col.opacity(0.22), col.opacity(0.03)]), startPoint: CGPoint(x: 0, y: top), endPoint: CGPoint(x: 0, y: base)))
                g.stroke(p, with: .color(col.opacity(0.8)), style: StrokeStyle(lineWidth: 2 * u, lineCap: .round))
            }
            .frame(width: w, height: base)
            ForEach(0..<12, id: \.self) { i in
                let on = lit.isEmpty || lit.contains(names[i]), q = P(i)
                Circle().fill(lit.contains(names[i]) ? col : Ink.card).overlay(Circle().strokeBorder(col, lineWidth: 1.4)).frame(width: (lit.contains(names[i]) ? 12 : 7) * u, height: (lit.contains(names[i]) ? 12 : 7) * u).position(q)
                if lit.contains(names[i]), let t = d["notes"]?[names[i]]?.string {
                    Text(t).font(ctx.song(12, bold: true)).foregroundStyle(col).fixedSize().position(x: min(max(q.x, CGFloat(t.count) * 6.5 * u), w - CGFloat(t.count) * 6.5 * u), y: q.y - 15 * u)
                }
                VStack(spacing: 1 * u) {
                    Text(names[i].count == 2 ? names[i].map(String.init).joined(separator: "\n") : names[i]).font(ctx.sys(10.5, lit.contains(names[i]) ? .bold : .regular)).multilineTextAlignment(.center)
                        .foregroundStyle(on ? Ink.text : Ink.faint).lineSpacing(0).frame(height: 28 * u, alignment: .top)
                    if let z = order?[safe: i] { Text(z).font(ctx.song(13, bold: true)).foregroundStyle(TuColor.of(z)).opacity(on ? 1 : 0.55) }
                }
                .fixedSize().position(x: q.x, y: base + (order == nil ? 18 : 27) * u)
            }
        }
        .frame(width: w, height: base + (order == nil ? 34 : 52) * u)
    }
}

// MARK: zhi 支环连线

/// d.links [{ a [支…], r 合冲刑害…, t?, no? 不成(虚线打叉), dim? 退淡 }] · d.lit [支…] · d.notes { 支: 小字 } · d.center。没点到的支退淡。
struct TuZhi: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        let u = ctx.u, side = min(ctx.width, 250 * u), c = side / 2, r = side / 2 - 24 * u
        let links = d["links"]?.array ?? []
        let used = Set(links.flatMap { $0["a"]?.strings ?? [] }).union(d["lit"]?.strings ?? [])
        // 子在正下、午在正上,顺时针走(与 App 里的支环同向)
        let P: (String, CGFloat) -> CGPoint = { z, rr in
            let i = CGFloat(GanzhiRules.zhiIndex(z) ?? 0), a = (.pi / 2) + i * .pi / 6
            return CGPoint(x: c + rr * cos(a), y: c + rr * sin(a))
        }
        ZStack {
            Circle().strokeBorder(Ink.line, lineWidth: 1).frame(width: r * 2, height: r * 2)
            ForEach(Array(links.enumerated()), id: \.offset) { _, l in
                let zs = l["a"]?.strings ?? [], k = TuRelKind(rawValue: l["r"]?.string ?? "") ?? .to
                let col = zs.count == 3 ? (TuColor.wx(l["wx"]?.string) ?? k.color) : k.color, no = l["no"]?.bool ?? false
                Group { if zs.count == 3 {
                    Path { p in p.addLines(zs.map { P($0, r - 15 * u) }); p.closeSubpath() }.fill(col.opacity(0.13))
                    Path { p in p.addLines(zs.map { P($0, r - 15 * u) }); p.closeSubpath() }.stroke(col, style: StrokeStyle(lineWidth: 1.8 * u, lineJoin: .round))
                } else if zs.count == 2 {
                    TuArrow(a: P(zs[0], r - 16 * u), b: P(zs[1], r - 16 * u), kind: k, blocked: no, u: u)
                } }.opacity(l["dim"]?.bool == true ? 0.35 : 1)
            }
            ForEach(GanzhiRules.zhi, id: \.self) { z in
                let on = used.contains(z), p = P(z, r)
                VStack(spacing: 0) {
                    Text(z).font(ctx.song(on ? 16 : 13, bold: true)).foregroundStyle(on ? Color(UIColor.pair("#FFFFFF", "#171513")) : TuColor.of(z).opacity(0.55))
                        .frame(width: (on ? 28 : 22) * u, height: (on ? 28 : 22) * u)
                        .background(on ? TuColor.of(z) : Ink.card, in: Circle())
                }.position(p)
                if let t = d["notes"]?[z]?.string {
                    // 小字越长,左右两侧越要往外让(按字数折半宽),上下两头不变
                    let q = P(z, r + (t.count > 1 ? 23 : 21) * u), side = (q.x - P(z, 0).x) / max(r + 21 * u, 1)
                    Text(t).font(ctx.sys(10.5)).foregroundStyle(Ink.soft).fixedSize()
                        .position(x: q.x + side * CGFloat(max(0, t.count - 1)) * 5.4 * u, y: q.y)
                }
            }
            if let t = TuText.lines(d["center"]) { Text(t).font(ctx.song(14, bold: true)).foregroundStyle(Ink.text).multilineTextAlignment(.center).frame(width: r) }
            // 线上的字最后画,压在线与牌子上面
            let spots = Self.spots(links, used: used, notes: d["notes"], r: r, u: u, center: c)
            ForEach(Array(links.enumerated()), id: \.offset) { i, l in
                if let t = l["t"]?.string, let p = spots[i] {
                    let k = TuRelKind(rawValue: l["r"]?.string ?? "") ?? .to, three = l["a"]?.strings.count == 3
                    label(t, three ? (TuColor.wx(l["wx"]?.string) ?? k.color) : k.color).position(p).opacity(l["dim"]?.bool == true ? 0.35 : 1)
                }
            }
        }
        .frame(width: side, height: side)
    }

    /// 线上的字各放哪儿:先放老位置(线的中段、三角的重心),碰上别的字、牌子、别的线就挪到最空的一处。
    static func spots(_ links: [JSONValue], used: Set<String>, notes: JSONValue? = nil, r: CGFloat, u: CGFloat, center c: CGFloat) -> [CGPoint?] {
        let P: (String, CGFloat) -> CGPoint = { z, rr in
            let a = (.pi / 2) + CGFloat(GanzhiRules.zhiIndex(z) ?? 0) * .pi / 6
            return CGPoint(x: c + rr * cos(a), y: c + rr * sin(a))
        }
        let mix: (CGPoint, CGPoint, CGFloat) -> CGPoint = { a, b, t in CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t) }
        let segs: [[(CGPoint, CGPoint)]] = links.map { l in
            let ps = (l["a"]?.strings ?? []).map { P($0, r - 15 * u) }
            return ps.count == 3 ? [(ps[0], ps[1]), (ps[1], ps[2]), (ps[2], ps[0])] : ps.count == 2 ? [(ps[0], ps[1])] : []
        }
        let discs = GanzhiRules.zhi.map { z -> CGRect in let p = P(z, r), h = (used.contains(z) ? 14 : 9) * u; return CGRect(x: p.x - h, y: p.y - h, width: h * 2, height: h * 2) }
        // 支旁的小字也要让开(位置与 body 里画小字的算法一致)
        let small = GanzhiRules.zhi.compactMap { z -> CGRect? in
            guard let t = notes?[z]?.string else { return nil }
            let q = P(z, r + (t.count > 1 ? 23 : 21) * u), side = (q.x - c) / max(r + 21 * u, 1), w = CGFloat(t.count) * 10.8 * u
            return CGRect(x: q.x + side * CGFloat(max(0, t.count - 1)) * 5.4 * u - w / 2, y: q.y - 7 * u, width: w, height: 14 * u)
        }
        var placed: [CGRect] = [], out = [CGPoint?](repeating: nil, count: links.count)
        // 三角的地方大、好挪,让两支之间的字先放
        let order = links.indices.sorted { (links[$0]["a"]?.strings.count ?? 0, $0) < (links[$1]["a"]?.strings.count ?? 0, $1) }
        for i in order {
            let l = links[i], ps = (l["a"]?.strings ?? []).map { P($0, r) }
            guard let t = l["t"]?.string, ps.count == 2 || ps.count == 3 else { continue }
            var cand: [CGPoint] = []
            let mid = CGPoint(x: c, y: c)
            if ps.count == 3 {
                let m = CGPoint(x: ps.map(\.x).reduce(0, +) / 3, y: ps.map(\.y).reduce(0, +) / 3)
                // 三支挨着的(方)三角很扁,重心压在牌子上:标签往圆心挪
                let flat = hypot(m.x - c, m.y - c) > r * 0.5
                cand = flat ? [0.44, 0.52, 0.36, 0.6, 0.7].map { mix(m, mid, $0) } : [m]
                if !flat { for f in [0.2, 0.32, 0.44, 0.55] as [CGFloat] { cand += ps.map { mix(m, $0, f) } + [(0, 1), (1, 2), (2, 0)].map { mix(m, mix(ps[$0.0], ps[$0.1], 0.5), f) } } }
            } else {
                let k = TuRelKind(rawValue: l["r"]?.string ?? "") ?? .to, no = l["no"]?.bool ?? false
                // 打叉的线,字让开正中那个叉
                let ts: [CGFloat] = k == .chong || no ? [0.32, 0.68, 0.26, 0.74] : [0.5, 0.4, 0.6, 0.32, 0.68, 0.26, 0.74]
                cand = ts.map { mix(ps[0], ps[1], $0) }
                let len = max(hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y), 1), n = CGPoint(x: -(ps[1].y - ps[0].y) / len, y: (ps[1].x - ps[0].x) / len)
                for off in [14, 22, 30] as [CGFloat] { for f in ts { for sgn in [1, -1] as [CGFloat] { let p = mix(ps[0], ps[1], f); cand.append(CGPoint(x: p.x + n.x * off * u * sgn, y: p.y + n.y * off * u * sgn)) } } }
            }
            let w = CGFloat(t.count) * 12.2 * u + 6, h = 16 * u
            let box: (CGPoint) -> CGRect = { CGRect(x: $0.x - w / 2, y: $0.y - h / 2, width: w, height: h) }
            var best: (cost: CGFloat, p: CGPoint)?
            for (j, p) in cand.enumerated() {
                let b = box(p)
                var cost = CGFloat(j) * 0.03
                for q in placed + discs + small { let x = b.intersection(q); if !x.isNull { cost += 1 + 8 * x.width * x.height / (w * h) } }
                for (s, ss) in segs.enumerated() where s != i || ps.count == 3 { for g in ss where Self.hits(g, b.insetBy(dx: 1, dy: 1)) { cost += s == i ? 0.3 : 0.6 } }
                if best == nil || cost < best!.cost { best = (cost, p) }
            }
            if let best { out[i] = best.p; placed.append(box(best.p)) }
        }
        return out
    }
    /// 一条线段碰不碰得到这一块。
    private static func hits(_ g: (CGPoint, CGPoint), _ b: CGRect) -> Bool {
        (0...24).contains { i in let t = CGFloat(i) / 24; return b.contains(CGPoint(x: g.0.x + (g.1.x - g.0.x) * t, y: g.0.y + (g.1.y - g.0.y) * t)) }
    }
    private func label(_ t: String, _ c: Color) -> some View {
        Text(t).font(ctx.song(12, bold: true)).foregroundStyle(c).padding(.horizontal, 3).background(Ink.card.opacity(0.88), in: RoundedRectangle(cornerRadius: 3)).fixedSize()
    }
}

// MARK: bar 一条分几段

/// d.parts [{ t, n 份量, sub?, lit? }]:月令里各气当值几天、一个字里谁多谁少。长度按 n。
struct TuBar: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        let ps = d["parts"]?.array ?? [], u = ctx.u, w = min(ctx.width, 480 * u)
        let sum = max(ps.compactMap { $0["n"]?.number }.reduce(0, +), 1)
        let least = 46 * u, free = max(0, w - least * CGFloat(ps.count) - 3 * CGFloat(ps.count - 1))
        HStack(alignment: .top, spacing: 3) {
            ForEach(Array(ps.enumerated()), id: \.offset) { _, p in
                let t = p["t"]?.string ?? "", c = TuColor.wx(p["wx"]?.string) ?? (TuColor.of(t) == Ink.text ? ctx.accent : TuColor.of(t)), lit = p["lit"]?.bool ?? false
                VStack(spacing: 4 * u) {
                    Text(t).font(ctx.song(16, bold: true)).foregroundStyle(lit ? Color(UIColor.pair("#FFFFFF", "#171513")) : c).lineLimit(1).minimumScaleFactor(0.6)
                        .frame(maxWidth: .infinity).frame(height: 36 * u)
                        .background(lit ? c : c.opacity(0.16), in: RoundedRectangle(cornerRadius: 5))
                    if let s = p["sub"]?.string { Text(s).font(ctx.sys(11.5)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true) }
                    if let o = p["o"]?.string { Text(o).font(ctx.song(12)).foregroundStyle(Ink.text).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true) }
                }
                .frame(width: least + free * CGFloat((p["n"]?.number ?? 1) / sum))
            }
        }
        .frame(width: w)
    }
}

// MARK: gong 十二宫格

/// d.cells { 支: 字(宫名或星名)} · d.main 支(那一宫)· d.san true = 从 main 画三方四正 · d.center 中间的字(一行一个,字符串换行或数组都行)· d.lit [支…] · d.path [支…] 依次走的箭头。
struct TuGong: View {
    let d: JSONValue
    let ctx: TuCtx
    /// 地支在 4×4 外圈上的格(巳在左上,顺时针)。
    static let spot: [String: (x: Int, y: Int)] = ["巳": (0, 0), "午": (1, 0), "未": (2, 0), "申": (3, 0), "酉": (3, 1), "戌": (3, 2), "亥": (3, 3), "子": (2, 3), "丑": (1, 3), "寅": (0, 3), "卯": (0, 2), "辰": (0, 1)]
    var body: some View {
        let u = ctx.u, w = min(ctx.width, 300 * u), cw = w / 4, ch = 50 * u
        let main = d["main"]?.string, san = d["san"]?.bool ?? false
        let grp: [String] = main.flatMap { m in GanzhiRules.zhiIndex(m).map { i in [0, 4, 8, 6].map { GanzhiRules.zhi[(i + $0) % 12] } } } ?? []
        let lit = Set(d["lit"]?.strings ?? []).union(san ? grp : [])
        let mid: (String) -> CGPoint = { z in let s = Self.spot[z] ?? (0, 0); return CGPoint(x: cw * (CGFloat(s.x) + 0.5), y: ch * (CGFloat(s.y) + 0.5)) }
        ZStack(alignment: .topLeading) {
            ForEach(GanzhiRules.zhi, id: \.self) { z in
                let isMain = z == main, on = isMain || lit.contains(z), p = mid(z)
                ZStack(alignment: .bottomTrailing) {
                    RoundedRectangle(cornerRadius: 4).fill(isMain ? ctx.accent.opacity(0.24) : on ? ctx.accent.opacity(0.1) : Ink.card)
                        .overlay(RoundedRectangle(cornerRadius: 4).strokeBorder(on ? ctx.accent.opacity(0.7) : Ink.line, lineWidth: on ? 1.3 : 0.8))
                    Text(d["cells"]?[z]?.string ?? "").font(ctx.song(13, bold: on)).foregroundStyle(on ? Ink.text : Ink.soft).multilineTextAlignment(.center).minimumScaleFactor(0.6)
                        .frame(maxWidth: .infinity, maxHeight: .infinity).padding(.leading, 2)
                        // 两行的,末行四个字以上会碰到右下角的地支:右边让出那个字的位置
                        .padding(.trailing, { let ls = (d["cells"]?[z]?.string ?? "").split(separator: "\n"); return ls.count > 1 && ls.last!.count >= 4 }() ? 13 * u : 2)
                    Text(z).font(ctx.song(10)).foregroundStyle(Ink.faint).padding(3)
                }
                .frame(width: cw - 3, height: ch - 3).position(p)
            }
            if san, let main, grp.count == 4 {
                let q: (String) -> CGPoint = { z in let m = mid(z), c = CGPoint(x: w / 2, y: ch * 2); return CGPoint(x: m.x + (c.x - m.x) * 0.42, y: m.y + (c.y - m.y) * 0.42) }
                Path { p in p.addLines([q(main), q(grp[1]), q(grp[2])]); p.closeSubpath() }.stroke(ctx.accent.opacity(0.75), style: StrokeStyle(lineWidth: 1.5 * u))
                Path { p in p.move(to: q(main)); p.addLine(to: q(grp[3])) }.stroke(Ink.cinnabar.opacity(0.75), style: StrokeStyle(lineWidth: 1.5 * u, dash: [4, 3]))
            }
            if let path = d["path"]?.strings, path.count > 1 {
                ForEach(0..<(path.count - 1), id: \.self) { i in
                    let a = mid(path[i]), b = mid(path[i + 1])
                    let gap = a.y == b.y ? cw * 0.38 : ch * 0.36   // 只画跨过格线的那一小截,不压格里的字
                    let (p, q) = trim(a, b, gap, gap)
                    TuArrow(a: p, b: q, kind: .to, u: u * 0.85)
                }
            }
            if let t = TuText.lines(d["center"]) {
                Text(t).font(ctx.song(14, bold: true)).foregroundStyle(Ink.text).multilineTextAlignment(.center).lineSpacing(3).fixedSize()
                    .padding(4).background(Ink.card.opacity(san ? 0.85 : 0), in: RoundedRectangle(cornerRadius: 4)).position(x: w / 2, y: ch * 2)
            }
        }
        .frame(width: w, height: ch * 4)
    }
}

// MARK: yao 六爻

/// d.ben 卦名(单字名)· d.bian? · d.marks [{ p 爻位 1–6, t 原文词 }] · d.day / d.month 干支或支 · d.arrows [{ a: "month"|"day"|"1"…"6", b: 爻位, r, t? }] · d.plain true = 不标六亲(梅花、易理类)。
struct TuYao: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        let u = ctx.u
        if let b = d["ben"]?.string.flatMap(LiuyaoRules.binary) {
            let bb = d["bian"]?.string.flatMap(LiuyaoRules.binary)
            let mv = d["move"]?.array?.compactMap(\.int) ?? bb.map { x in (1...6).filter { Array(b)[$0 - 1] != Array(x)[$0 - 1] } } ?? []
            if let board = LiuyaoRules.board(b, moving: mv) {
                let plain = d["plain"]?.bool ?? false
                let marks = d["marks"]?.array ?? [], arrows = d["arrows"]?.array ?? []
                let rowH = 27 * u, w = min(ctx.width, 420 * u)
                let left = plain ? 0 : 66 * u, line = 62 * u, x1 = left + line
                let sides = ["month", "day"].filter { d[$0]?.string != nil }
                let sx = w - 20 * u
                let y: (Int) -> CGFloat = { p in rowH * (CGFloat(6 - p) + 0.5) }
                let S: (String) -> CGPoint = { k in
                    if let i = sides.firstIndex(of: k) { return CGPoint(x: sx, y: rowH * 6 * (sides.count == 1 ? 0.5 : i == 0 ? 0.25 : 0.75)) }
                    return CGPoint(x: x1 + 26 * u, y: y(Int(k) ?? 1))
                }
                VStack(spacing: 6 * u) {
                    ZStack(alignment: .topLeading) {
                        ForEach(1...6, id: \.self) { p in
                            let l = board.lines[p - 1], m = marks.first { $0["p"]?.int == p }, on = m != nil || arrows.contains { $0["b"]?.string == String(p) || $0["a"]?.string == String(p) }
                            let c = on ? ctx.accent : Ink.soft
                            HStack(spacing: 6 * u) {
                                if !plain {
                                    Text(l.liuqin + l.najia.zhi + l.najia.wuxing).font(ctx.song(12, bold: on)).foregroundStyle(on ? TuColor.of(l.najia.zhi) : Ink.soft).frame(width: 60 * u, alignment: .trailing).lineLimit(1)
                                }
                                GuaGlyph(binary: String(Array(b)[p - 1]), width: line - 6 * u, lineHeight: 8 * u).foregroundStyle(c)
                                Text(mv.contains(p) ? (Array(b)[p - 1] == "1" ? "○" : "×") : "").font(ctx.sys(12, .bold)).foregroundStyle(Ink.cinnabar).frame(width: 12 * u)
                                if !plain, let sy = l.mark { Text(sy).font(ctx.sys(11, .bold)).foregroundStyle(ctx.accent).frame(width: 14 * u) }
                                if let t = m?["t"]?.string { Text(t).font(ctx.song(13, bold: true)).foregroundStyle(Ink.cinnabar).lineLimit(1).fixedSize() }
                            }
                            .frame(width: w, height: rowH, alignment: .leading).offset(y: rowH * CGFloat(6 - p))
                        }
                        ForEach(Array(arrows.enumerated()), id: \.offset) { _, a in
                            let k = TuRelKind(rawValue: a["r"]?.string ?? "") ?? .to
                            let from = S(a["a"]?.string ?? ""), to = S(a["b"]?.string ?? "")
                            let (p, q) = trim(from, CGPoint(x: to.x + (marks.contains { $0["p"]?.string == a["b"]?.string } ? 46 * u : 8 * u), y: to.y), 17 * u, 2 * u)
                            TuArrow(a: p, b: q, kind: k, u: u)
                            if let t = a["t"]?.string { Text(t).font(ctx.song(12, bold: true)).foregroundStyle(k.color).padding(.horizontal, 2).background(Ink.card.opacity(0.9)).fixedSize().position(x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - 2 * u) }
                        }
                        ForEach(sides, id: \.self) { k in
                            let t = d[k]?.string ?? "", z = t.last.map(String.init) ?? ""
                            VStack(spacing: 1) {
                                Text(z).font(ctx.song(16, bold: true)).foregroundStyle(TuColor.of(z)).frame(width: 30 * u, height: 30 * u).background(TuColor.of(z).opacity(0.14), in: Circle())
                                Text(k == "month" ? "月" : "日").font(ctx.sys(10.5)).foregroundStyle(Ink.soft)
                            }.position(S(k))
                        }
                    }
                    .frame(width: w, height: rowH * 6, alignment: .topLeading)
                    Text((LiuyaoRules.fullName(b) ?? "") + (bb.flatMap(LiuyaoRules.fullName).map { " → " + $0 } ?? "")).font(ctx.sys(12)).foregroundStyle(Ink.faint)
                }
            }
        }
    }
}
