import SwiftUI

// 物象小画:古书拿来打比方的东西(树、花、日、灯、山、田、斧、珠、江、雨……),几笔线描,按五行着色。
// 出处看每张图的依据:穷通宝鉴「丁乃灯烛之火」「癸乃天上甘霖」「壬乃江湖之水」一类,是原书自己的比方。
// 画在 100×100 的格子里,线宽按尺寸走。

enum TuIconName: String, CaseIterable {
    case tree, bareTree, vine, sun, lamp, hill, field, axe, jade, river, rain
    case furnace, dike, ice, boat, sprout, seed, stump, fish, house, gate, moon, spring, bridge, sword, bell
}

/// 十天干各自的物象(穷通宝鉴、滴天髓任注所举旧说)。
enum TuXiang {
    static let ofGan: [String: (icon: TuIconName, name: String)] = [
        "甲": (.tree, "大木"), "乙": (.vine, "花草"), "丙": (.sun, "太阳"), "丁": (.lamp, "灯烛"), "戊": (.hill, "厚土"),
        "己": (.field, "田土"), "庚": (.axe, "斧斤"), "辛": (.jade, "珠玉"), "壬": (.river, "江湖"), "癸": (.rain, "雨露"),
    ]
}

struct TuIcon: View {
    let name: TuIconName
    var size: CGFloat = 44
    var color: Color = Ink.text

    var body: some View {
        Canvas { g, sz in
            let s = sz.width / 100
            g.scaleBy(x: s, y: s)
            Self.draw(name, &g, color)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }

    private static func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }

    // swiftlint:disable function_body_length
    static func draw(_ n: TuIconName, _ g: inout GraphicsContext, _ c: Color) {
        let ink = GraphicsContext.Shading.color(c)
        let wash = GraphicsContext.Shading.color(c.opacity(0.18))
        let mid = GraphicsContext.Shading.color(c.opacity(0.45))
        func st(_ w: CGFloat = 4.5) -> StrokeStyle { StrokeStyle(lineWidth: w, lineCap: .round, lineJoin: .round) }
        func line(_ ps: [CGPoint], _ w: CGFloat = 4.5, _ sh: GraphicsContext.Shading? = nil) {
            var p = Path(); p.addLines(ps); g.stroke(p, with: sh ?? ink, style: st(w))
        }
        func curve(_ a: CGPoint, _ ctl: CGPoint, _ b: CGPoint, _ w: CGFloat = 4.5, _ sh: GraphicsContext.Shading? = nil) {
            var p = Path(); p.move(to: a); p.addQuadCurve(to: b, control: ctl); g.stroke(p, with: sh ?? ink, style: st(w))
        }
        func blob(_ x: CGFloat, _ y: CGFloat, _ rx: CGFloat, _ ry: CGFloat, _ fill: GraphicsContext.Shading, stroke: Bool = true) {
            let e = Path(ellipseIn: CGRect(x: x - rx, y: y - ry, width: rx * 2, height: ry * 2))
            g.fill(e, with: fill); if stroke { g.stroke(e, with: ink, style: st(3.6)) }
        }
        func poly(_ ps: [CGPoint], _ fill: GraphicsContext.Shading, w: CGFloat = 4) {
            var p = Path(); p.addLines(ps); p.closeSubpath(); g.fill(p, with: fill); g.stroke(p, with: ink, style: st(w))
        }
        func wave(_ y: CGFloat, _ x0: CGFloat, _ x1: CGFloat, _ amp: CGFloat = 5, _ w: CGFloat = 4, _ sh: GraphicsContext.Shading? = nil) {
            var p = Path(); p.move(to: pt(x0, y))
            var x = x0; var up = true
            while x < x1 - 0.5 { let nx = min(x + 14, x1); p.addQuadCurve(to: pt(nx, y), control: pt((x + nx) / 2, y + (up ? -amp : amp) * 1.6)); x = nx; up.toggle() }
            g.stroke(p, with: sh ?? ink, style: st(w))
        }
        func leaf(_ x: CGFloat, _ y: CGFloat, _ dx: CGFloat, _ dy: CGFloat, _ fat: CGFloat = 0.42) {
            var p = Path(); p.move(to: pt(x, y))
            p.addQuadCurve(to: pt(x + dx, y + dy), control: pt(x + dx / 2 - dy * fat, y + dy / 2 + dx * fat))
            p.addQuadCurve(to: pt(x, y), control: pt(x + dx / 2 + dy * fat, y + dy / 2 - dx * fat))
            g.fill(p, with: mid); g.stroke(p, with: ink, style: st(3))
        }
        func flame(_ x: CGFloat, _ y: CGFloat, _ h: CGFloat) {
            var p = Path(); p.move(to: pt(x, y - h))
            p.addCurve(to: pt(x, y), control1: pt(x + h * 0.62, y - h * 0.45), control2: pt(x + h * 0.42, y))
            p.addCurve(to: pt(x, y - h), control1: pt(x - h * 0.42, y), control2: pt(x - h * 0.5, y - h * 0.4))
            g.fill(p, with: mid); g.stroke(p, with: ink, style: st(3.6))
        }
        switch n {
        case .tree:
            line([pt(50, 92), pt(50, 46)], 7)
            line([pt(50, 66), pt(34, 52)]); line([pt(50, 60), pt(68, 46)])
            blob(50, 26, 22, 17, wash); blob(29, 42, 18, 14, wash); blob(71, 40, 18, 14, wash)
            line([pt(30, 92), pt(70, 92)], 4)
        case .bareTree:
            line([pt(50, 92), pt(50, 24)], 6.5)
            line([pt(50, 62), pt(28, 42)]); line([pt(28, 42), pt(22, 26)], 3); line([pt(28, 42), pt(14, 40)], 3)
            line([pt(50, 52), pt(72, 34)]); line([pt(72, 34), pt(78, 18)], 3); line([pt(72, 34), pt(88, 34)], 3)
            line([pt(50, 36), pt(40, 18)], 3); line([pt(50, 32), pt(58, 14)], 3)
            leaf(76, 62, 10, 8); line([pt(28, 92), pt(72, 92)], 4)
        case .stump:
            poly([pt(30, 90), pt(34, 52), pt(66, 52), pt(70, 90)], wash)
            blob(50, 52, 16, 6, wash); line([pt(20, 90), pt(80, 90)], 4)
            curve(pt(42, 52), pt(50, 48), pt(58, 52), 2.4); line([pt(42, 64), pt(40, 80)], 2.6); line([pt(56, 62), pt(58, 78)], 2.6)   // 断口的年轮与树皮,不画新叶:书里的「枯根朽木」不发芽
        case .vine:
            curve(pt(50, 94), pt(34, 70), pt(52, 50)); curve(pt(52, 50), pt(64, 36), pt(50, 22))
            leaf(44, 72, -24, -8); leaf(52, 58, 25, -6); leaf(55, 42, -24, -8)
            for i in 0..<5 { let a = CGFloat(i) * 72 * .pi / 180 - .pi / 2; blob(50 + cos(a) * 9, 18 + sin(a) * 9, 6.5, 6.5, wash) }
            blob(50, 18, 4, 4, ink, stroke: false)
        case .sprout:
            curve(pt(50, 88), pt(46, 66), pt(50, 48)); leaf(50, 50, -26, -18); leaf(50, 50, 26, -18)
            line([pt(20, 88), pt(80, 88)], 4)
        case .seed:
            blob(50, 66, 13, 9, mid); curve(pt(50, 58), pt(46, 46), pt(56, 38), 3.4)
            line([pt(12, 44), pt(40, 44)], 3.6); line([pt(66, 44), pt(88, 44)], 3.6)
            for x in stride(from: CGFloat(18), through: 84, by: 16) { blob(x, 86, 2, 2, ink, stroke: false) }
        case .sun:
            blob(50, 50, 20, 20, wash)
            for i in 0..<10 { let a = CGFloat(i) * 36 * .pi / 180; line([pt(50 + cos(a) * 29, 50 + sin(a) * 29), pt(50 + cos(a) * 41, 50 + sin(a) * 41)], 4) }
        case .moon:
            var p = Path(); p.addArc(center: pt(48, 50), radius: 30, startAngle: .degrees(60), endAngle: .degrees(300), clockwise: false)
            p.addQuadCurve(to: pt(63, 76), control: pt(30, 50)); g.fill(p, with: wash); g.stroke(p, with: ink, style: st(4))
        case .lamp:
            flame(50, 44, 32)
            poly([pt(30, 48), pt(70, 48), pt(62, 60), pt(38, 60)], wash)
            line([pt(50, 60), pt(50, 84)], 6); line([pt(32, 88), pt(68, 88)], 6)
        case .hill:
            poly([pt(6, 88), pt(34, 34), pt(48, 58), pt(62, 22), pt(94, 88)], wash)
            line([pt(62, 22), pt(56, 44), pt(64, 56)], 3); line([pt(34, 34), pt(31, 52)], 3)
        case .field:
            poly([pt(22, 40), pt(78, 40), pt(94, 88), pt(6, 88)], wash)
            line([pt(50, 40), pt(50, 88)], 3); line([pt(36, 40), pt(28, 88)], 3); line([pt(64, 40), pt(72, 88)], 3); line([pt(14, 63), pt(86, 63)], 3)
            leaf(36, 38, -8, -14); leaf(36, 38, 8, -14); leaf(64, 38, -8, -14); leaf(64, 38, 8, -14)
        case .axe:
            // 立着的一把斧:木柄,斧头横套在柄上,刃口外张成弧
            line([pt(34, 94), pt(34, 10)], 7)
            var p = Path(); p.move(to: pt(24, 20)); p.addLine(to: pt(44, 20)); p.addQuadCurve(to: pt(82, 8), control: pt(66, 20))
            p.addQuadCurve(to: pt(82, 64), control: pt(98, 36)); p.addQuadCurve(to: pt(44, 46), control: pt(66, 48)); p.addLine(to: pt(24, 46)); p.closeSubpath()
            g.fill(p, with: .color(Ink.card)); g.fill(p, with: mid); g.stroke(p, with: ink, style: st(4))
            curve(pt(74, 14), pt(86, 36), pt(74, 57), 2.4)
        case .sword:
            poly([pt(46, 62), pt(46, 20), pt(50, 8), pt(54, 20), pt(54, 62)], wash, w: 3.4)
            line([pt(34, 64), pt(66, 64)], 5.5); line([pt(50, 66), pt(50, 88)], 6)
        case .jade:
            blob(50, 50, 30, 30, wash); let e = Path(ellipseIn: CGRect(x: 38, y: 38, width: 24, height: 24))
            g.fill(e, with: .color(Ink.card)); g.stroke(e, with: ink, style: st(3.6))
            line([pt(80, 16), pt(80, 28)], 3); line([pt(74, 22), pt(86, 22)], 3); line([pt(18, 76), pt(18, 84)], 2.6); line([pt(14, 80), pt(22, 80)], 2.6)
        case .bell:
            var p = Path(); p.move(to: pt(38, 24)); p.addLine(to: pt(62, 24)); p.addQuadCurve(to: pt(76, 78), control: pt(66, 58)); p.addLine(to: pt(24, 78)); p.addQuadCurve(to: pt(38, 24), control: pt(34, 58))
            g.fill(p, with: wash); g.stroke(p, with: ink, style: st(4)); curve(pt(42, 24), pt(50, 8), pt(58, 24)); line([pt(32, 60), pt(68, 60)], 3)
        case .river:
            wave(36, 8, 92); wave(54, 8, 92); wave(72, 8, 92)
            wave(45, 26, 68, 4, 3, mid); wave(63, 36, 82, 4, 3, mid)
        case .rain:
            var p = Path(); p.move(to: pt(26, 46)); p.addCurve(to: pt(38, 26), control1: pt(12, 44), control2: pt(18, 24))
            p.addCurve(to: pt(66, 26), control1: pt(42, 10), control2: pt(62, 12)); p.addCurve(to: pt(76, 46), control1: pt(88, 26), control2: pt(90, 46)); p.closeSubpath()
            g.fill(p, with: wash); g.stroke(p, with: ink, style: st(4))
            for (x, y) in [(30, 60), (46, 64), (62, 60), (74, 66), (38, 80), (54, 84), (68, 80)] as [(CGFloat, CGFloat)] { line([pt(x, y), pt(x - 3, y + 9)], 3.6) }
        case .spring:
            blob(50, 78, 34, 10, wash); curve(pt(50, 74), pt(50, 40), pt(30, 44)); curve(pt(50, 74), pt(50, 40), pt(70, 44)); curve(pt(50, 74), pt(48, 44), pt(50, 26))
            for (x, y) in [(26, 54), (74, 54), (50, 16)] as [(CGFloat, CGFloat)] { blob(x, y, 3, 4, mid) }
        case .furnace:
            poly([pt(20, 90), pt(26, 44), pt(74, 44), pt(80, 90)], wash)
            line([pt(34, 44), pt(38, 28), pt(62, 28), pt(66, 44)]); flame(50, 84, 28)
            curve(pt(46, 22), pt(40, 14), pt(48, 6), 3); curve(pt(56, 22), pt(50, 14), pt(58, 6), 3)
        case .dike:
            poly([pt(52, 86), pt(62, 34), pt(80, 34), pt(94, 86)], wash)
            line([pt(58, 52), pt(86, 52)], 3); line([pt(55, 70), pt(90, 70)], 3); line([pt(70, 34), pt(70, 52)], 3); line([pt(78, 52), pt(78, 70)], 3)
            wave(46, 6, 52, 5, 4, .color(WuxingColor.of("水"))); wave(62, 6, 50, 5, 4, .color(WuxingColor.of("水"))); wave(78, 6, 46, 5, 4, .color(WuxingColor.of("水")))
        case .ice:
            for i in 0..<6 { let a = CGFloat(i) * 60 * .pi / 180
                let e = pt(50 + cos(a) * 38, 50 + sin(a) * 38), m = pt(50 + cos(a) * 24, 50 + sin(a) * 24)
                line([pt(50, 50), e], 4)
                line([m, pt(m.x + cos(a + 0.9) * 12, m.y + sin(a + 0.9) * 12)], 3); line([m, pt(m.x + cos(a - 0.9) * 12, m.y + sin(a - 0.9) * 12)], 3) }
        case .boat:
            poly([pt(16, 62), pt(84, 62), pt(70, 78), pt(30, 78)], wash); line([pt(50, 62), pt(50, 18)], 4)
            poly([pt(54, 22), pt(76, 52), pt(54, 52)], wash, w: 3.4); wave(88, 8, 92, 4, 3.6)
        case .bridge:
            curve(pt(8, 66), pt(50, 10), pt(92, 66), 5); line([pt(8, 66), pt(92, 66)], 3); line([pt(30, 46), pt(30, 66)], 3); line([pt(50, 38), pt(50, 66)], 3); line([pt(70, 46), pt(70, 66)], 3)
            wave(82, 12, 88, 4, 3.6)
        case .fish:
            blob(44, 50, 28, 15, wash); poly([pt(70, 50), pt(90, 34), pt(90, 66)], wash); blob(28, 46, 2.4, 2.4, ink, stroke: false); wave(82, 10, 90, 4, 3.4)
        case .house:
            line([pt(12, 48), pt(50, 18), pt(88, 48)], 5); poly([pt(24, 48), pt(76, 48), pt(76, 88), pt(24, 88)], wash); poly([pt(42, 62), pt(58, 62), pt(58, 88), pt(42, 88)], wash, w: 3.4)
        case .gate:
            // 城门:下面城墙开一个券洞,上面一座带翘檐的门楼
            poly([pt(8, 90), pt(13, 52), pt(87, 52), pt(92, 90)], wash)
            var d = Path(); d.move(to: pt(38, 90)); d.addLine(to: pt(38, 74)); d.addQuadCurve(to: pt(62, 74), control: pt(50, 56)); d.addLine(to: pt(62, 90)); d.closeSubpath()
            g.fill(d, with: .color(Ink.card)); g.stroke(d, with: ink, style: st(3.6))
            poly([pt(27, 34), pt(73, 34), pt(73, 52), pt(27, 52)], wash, w: 3.4); line([pt(42, 35), pt(42, 51)], 2.6); line([pt(58, 35), pt(58, 51)], 2.6)
            var r = Path(); r.move(to: pt(10, 26)); r.addQuadCurve(to: pt(32, 12), control: pt(26, 28)); r.addLine(to: pt(68, 12)); r.addQuadCurve(to: pt(90, 26), control: pt(74, 28))
            r.addQuadCurve(to: pt(76, 35), control: pt(86, 34)); r.addLine(to: pt(24, 35)); r.addQuadCurve(to: pt(10, 26), control: pt(14, 34)); r.closeSubpath()
            g.fill(r, with: mid); g.stroke(r, with: ink, style: st(3.8))
        }
    }
}
