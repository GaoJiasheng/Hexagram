import SwiftUI

// 图画类:scene 一景(中间是日主那样东西,四周是书里说它要的几样,底下一条四季、寒暖带),xiang 几样物象并排。

/// 一景。d:main 天干 · with [天干…](按书里取用的先后)· zhi 月支(定季节的底色与那一条月令带)· tags { 干: 原文词 }。
struct TuScene: View {
    let d: JSONValue
    let ctx: TuCtx

    private static let season: [String: Int] = ["寅": 0, "卯": 0, "辰": 0, "巳": 1, "午": 1, "未": 1, "申": 2, "酉": 2, "戌": 2, "亥": 3, "子": 3, "丑": 3]
    private static let tint: [Color] = [WuxingColor.of("木"), WuxingColor.of("火"), WuxingColor.of("土"), WuxingColor.of("水")]
    private static let months = ["寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥", "子", "丑"]
    private static let monthNames = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"]
    /// 各样东西在景里站哪儿(单位格 0…1);日主居中下。天上的在上,地上的在下。
    private static let spot: [String: CGPoint] = [
        "丙": CGPoint(x: 0.84, y: 0.24), "癸": CGPoint(x: 0.17, y: 0.24), "丁": CGPoint(x: 0.85, y: 0.62), "庚": CGPoint(x: 0.13, y: 0.64), "辛": CGPoint(x: 0.13, y: 0.64),
        "壬": CGPoint(x: 0.84, y: 0.66), "甲": CGPoint(x: 0.16, y: 0.6), "乙": CGPoint(x: 0.16, y: 0.6), "戊": CGPoint(x: 0.85, y: 0.6), "己": CGPoint(x: 0.85, y: 0.66),
    ]
    private static let fallback = [CGPoint(x: 0.14, y: 0.62), CGPoint(x: 0.86, y: 0.62), CGPoint(x: 0.15, y: 0.22), CGPoint(x: 0.85, y: 0.22)]

    /// 各在各位;位子占了的往空着的四角挪。
    static func places(_ with: [String]) -> [CGPoint] {
        var used: [CGPoint] = []
        for g in with {
            var p = spot[g] ?? fallback[0]
            if used.contains(where: { abs($0.x - p.x) < 0.3 && abs($0.y - p.y) < 0.3 }) {
                p = fallback.first { f in !used.contains { abs($0.x - f.x) < 0.3 && abs($0.y - f.y) < 0.3 } } ?? p
            }
            used.append(p)
        }
        return used
    }

    var body: some View {
        let main = d["main"]?.string ?? "甲", with = d["with"]?.strings ?? [], z = d["zhi"]?.string
        let si = z.flatMap { Self.season[$0] }
        let ps = Self.places(with)
        // 同一边站了两样的,景放高些、小画缩一点,上面那样的字才不压着下面那样
        let crowd = ps.indices.contains { i in ps.indices.contains { j in i != j && abs(ps[i].x - ps[j].x) < 0.3 } }
        let w = min(ctx.width, 460 * ctx.u), h = max((crowd ? 184 : 148) * ctx.u, w * (crowd ? 0.46 : 0.4))
        let sky = si.map { Self.tint[$0] } ?? Ink.soft
        VStack(spacing: 8 * ctx.u) {
            ZStack {
                RoundedRectangle(cornerRadius: 9)
                    .fill(LinearGradient(colors: [sky.opacity(0.17), sky.opacity(0.05)], startPoint: .top, endPoint: .bottom))
                // 地
                Path { p in
                    p.move(to: CGPoint(x: 0, y: h * 0.86)); p.addQuadCurve(to: CGPoint(x: w, y: h * 0.86), control: CGPoint(x: w / 2, y: h * 0.79))
                    p.addLine(to: CGPoint(x: w, y: h)); p.addLine(to: CGPoint(x: 0, y: h)); p.closeSubpath()
                }.fill(WuxingColor.of("土").opacity(0.13))
                if si == 3 {
                    ForEach(0..<9, id: \.self) { i in
                        Circle().fill(WuxingColor.of("水").opacity(0.35)).frame(width: 3 * ctx.u)
                            .position(x: w * (0.08 + 0.105 * CGFloat(i)), y: h * [0.16, 0.38, 0.1, 0.3, 0.08, 0.34, 0.14, 0.4, 0.2][i])
                    }
                }
                figure(main, size: h * (crowd ? 0.46 : 0.55), label: 15).position(x: w / 2, y: h * 0.52)
                ForEach(Array(with.enumerated()), id: \.offset) { i, g in
                    figure(g, size: h * (crowd ? 0.25 : 0.32), label: 12, order: with.count > 1 ? i + 1 : nil)
                        .position(x: w * ps[i].x, y: h * (crowd ? (ps[i].y < 0.4 ? 0.2 : 0.68) : ps[i].y + 0.03))
                }
            }
            .frame(width: w, height: h)
            .clipShape(RoundedRectangle(cornerRadius: 9))
            if let z { strip(d["zhis"]?.strings ?? [z], width: w) }
        }
    }

    private func figure(_ g: String, size: CGFloat, label: CGFloat, order: Int? = nil) -> some View {
        let x = TuXiang.ofGan[g] ?? (.seed, "")
        let col = TuColor.of(g)
        let tag = d["tags"]?[g]?.string
        return VStack(spacing: 1 * ctx.u) {
            TuIcon(name: x.icon, size: size, color: col)
            HStack(spacing: 3 * ctx.u) {
                if let order {
                    Text("\(order)").font(ctx.sys(9.5, .bold)).foregroundStyle(Ink.card).frame(width: 13 * ctx.u, height: 13 * ctx.u).background(col, in: Circle())
                }
                Text(g).font(ctx.song(label, bold: true)).foregroundStyle(col)
                Text(tag ?? x.name).font(ctx.sys(label - 1.5)).foregroundStyle(Ink.soft)
            }
            .fixedSize()
        }
    }

    /// 十二个月一条:这一章说的是哪个月(几个月合讲的都亮)。
    private func strip(_ zs: [String], width: CGFloat) -> some View {
        HStack(spacing: 2) {
            ForEach(0..<12, id: \.self) { i in
                let on = zs.contains(Self.months[i])
                let c = Self.tint[i / 3]
                Text(on ? Self.monthNames[i] + "月" : Self.monthNames[i]).font(ctx.sys(on ? 11 : 10, on ? .bold : .regular))
                    .foregroundStyle(on ? Color(UIColor.pair("#FFFFFF", "#171513")) : c.opacity(0.9))
                    .lineLimit(1).minimumScaleFactor(0.7)
                    .frame(maxWidth: on ? (zs.count > 1 ? 30 : 40) * ctx.u : .infinity).frame(height: 18 * ctx.u)
                    .background(on ? c : c.opacity(0.13), in: RoundedRectangle(cornerRadius: 3))
            }
        }
        .frame(width: width)
    }
}

/// 几样物象并排。d.items [{ icon, t 字, o 原文, say }] ;窄了自动换行。
struct TuXiangView: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        let items = d["items"]?.array ?? []
        let most = max(1, Int(ctx.width / (92 * ctx.u)))
        // 一行放得下就一行;放不下时上下两行数目尽量匀(五样排三、二,不排四、一)
        let lines = max(1, (items.count + most - 1) / most)
        let per = max(1, (items.count + lines - 1) / lines)
        // 每行几样:余下的摊给前几行(十样排 3、3、2、2,不排 3、3、3、1)
        let starts = (0..<lines).map { i in (0..<i).reduce(0) { $0 + items.count / lines + ($1 < items.count % lines ? 1 : 0) } } + [items.count]
        let cw = (ctx.width - CGFloat(per - 1) * 8 * ctx.u) / CGFloat(per)
        VStack(spacing: 12 * ctx.u) {
            ForEach(0..<lines, id: \.self) { i in
                HStack(alignment: .top, spacing: 8 * ctx.u) {
                    ForEach(Array(items[starts[i]..<starts[i + 1]].enumerated()), id: \.offset) { _, it in cell(it).frame(width: cw) }
                }
            }
        }
    }
    private func cell(_ it: JSONValue) -> some View {
        let t = it["t"]?.string ?? ""
        let col = TuColor.wx(it["wx"]?.string) ?? TuColor.of(t)
        return VStack(spacing: 3 * ctx.u) {
            TuIcon(name: TuIconName(rawValue: it["icon"]?.string ?? "") ?? .seed, size: 46 * ctx.u, color: col)
            if !t.isEmpty { Text(t).font(ctx.song(15, bold: true)).foregroundStyle(col).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true) }
            if let o = it["o"]?.string { Text("\u{300C}" + o + "\u{300D}").font(ctx.song(12)).foregroundStyle(Ink.text).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true) }
            if let s = it["say"]?.string { Text(s).font(ctx.sys(11.5)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true) }
        }
    }
}

/// 一边是俗说的画,一边是书里不同意的话。d.l { head, items [{ icon, t, o?, wx? }] } · d.r { head, lines [{ o?, say }] };窄了上下排。
struct TuVs: View {
    let d: JSONValue
    let ctx: TuCtx
    var body: some View {
        if ctx.width >= 430 * ctx.u {
            HStack(alignment: .top, spacing: 14 * ctx.u) {
                left(ctx.width * 0.46); Rectangle().fill(Ink.line).frame(width: 0.8); right
            }
            .fixedSize(horizontal: false, vertical: true)
        } else {
            VStack(alignment: .leading, spacing: 12 * ctx.u) { left(ctx.width); Rectangle().fill(Ink.line).frame(height: 0.8); right }
        }
    }
    private func head(_ t: String, _ c: Color) -> some View { Text(t).font(ctx.sys(12.5, .semibold)).foregroundStyle(c).fixedSize(horizontal: false, vertical: true) }
    private func left(_ w: CGFloat) -> some View {
        let items = d["l"]?["items"]?.array ?? [], per = max(3, min(5, Int(w / (62 * ctx.u)))), cw = (w - CGFloat(per - 1) * 4) / CGFloat(per)
        return VStack(alignment: .leading, spacing: 9 * ctx.u) {
            head(d["l"]?["head"]?.string ?? "", Ink.soft)
            ForEach(0..<((items.count + per - 1) / per), id: \.self) { r in
                HStack(alignment: .top, spacing: 4) {
                    ForEach(r * per..<min(items.count, (r + 1) * per), id: \.self) { i in
                        let it = items[i], t = it["t"]?.string ?? "", c = TuColor.wx(it["wx"]?.string) ?? TuColor.of(t)
                        VStack(spacing: 1 * ctx.u) {
                            if let ic = TuIconName(rawValue: it["icon"]?.string ?? "") { TuIcon(name: ic, size: 32 * ctx.u, color: c) }   // 没给小画就不画,别拿种子充数
                            Text(t).font(ctx.song(13, bold: true)).foregroundStyle(c)
                            if let s = it["say"]?.string { Text(s).font(ctx.sys(11)).foregroundStyle(Ink.soft).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8) }
                        }
                        .frame(width: cw)
                    }
                }
            }
        }
        .frame(width: w, alignment: .leading)
    }
    private var right: some View {
        VStack(alignment: .leading, spacing: 9 * ctx.u) {
            head(d["r"]?["head"]?.string ?? "", Ink.cinnabar)
            ForEach(Array((d["r"]?["lines"]?.array ?? []).enumerated()), id: \.offset) { _, l in
                VStack(alignment: .leading, spacing: 2 * ctx.u) {
                    if let o = l["o"]?.string { Text("\u{300C}" + o + "\u{300D}").font(ctx.song(13, bold: true)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true) }
                    if let s = l["say"]?.string { Text(s).font(ctx.sys(12)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
