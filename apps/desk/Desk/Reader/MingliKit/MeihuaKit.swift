import SwiftUI
import UIKit

// 观数组第 5 批:《梅花易数》起卦演算(规格 docs/desk-mingli-interactive-design.md §5 梅花一行;数据 §6.12 读法包 meihua)。
// 只演示书里给的数:数 → 除八取上卦 → (加时)除八取下卦 → 除六取动爻 → 本 · 互 · 变三卦并排 → 体用与生克箭头。
// 体用只标五行关系名(生体、克体、比和……),不写吉凶;站内 meihua.js 的 calcTiYong / paramDuan 断语文字不搬。不做让读者自己起卦的输入器。

enum MeihuaText {
    static let foot = "只演算书里给的数\u{FF1B}体用只标生克\u{FF0C}不作断语。"
    static func tri(_ t: String) -> String { t + (LiuyaoRules.nature[t] ?? "") + (LiuyaoRules.trigramWuxing[t].map { "\u{FF08}" + $0 + "\u{FF09}" } ?? "") }
    static func div(_ n: Int, _ d: Int, then: String) -> String {
        let (q, r) = MeihuaRules.division(n, by: d)
        if n <= d { return "\(n) 不满 \(d)\u{FF0C}就用 \(n)" + then }
        return "\(n) 除去 \(q) 个 \(d)\u{FF08}\(q * d)\u{FF09}\u{FF0C}余 \(r)" + (r == d ? "\u{FF08}除尽作 \(d)\u{FF09}" : "") + then
    }
    static func rel(_ name: String) -> String {
        ["生体": "生体", "克体": "克体", "比和": "比和", "体生": "体生之", "体克": "体克之"][name] ?? name
    }
}

/// 起卦演算(一例)。step 0…5:上卦之数 · 下卦之数 · 动爻 · 三卦 · 体用;每步这一步的数一项一项出来,减弱动态效果时整步淡入。
struct MeihuaCalc: View {
    let e: StudyPack.MeihuaCase
    let accent: Color
    var segText: String? = nil
    @State private var step: Int
    @State private var reveal = 99
    @State private var token = 0
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }
    static let stepNames = ["上卦", "下卦", "动爻", "三卦", "体用"]

    init(e: StudyPack.MeihuaCase, accent: Color, segText: String? = nil, start: Int = 0) {
        self.e = e; self.accent = accent; self.segText = segText
        _step = State(initialValue: max(0, min(start, Self.stepNames.count - 1)))
    }

    private var c: MeihuaRules.Cast { MeihuaRules.cast(e) }

    private func go(_ to: Int) {
        guard (0..<Self.stepNames.count).contains(to) else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        if reduce { withAnimation(KitMotion.fade(0.3)) { step = to; reveal = 99 } }
        else { step = to; reveal = 0; token += 1 }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 4) {
                ForEach(Array(Self.stepNames.enumerated()), id: \.offset) { i, s in
                    Button { go(i) } label: {
                        Text(s).font(Fonts.sys(13, weight: i == step ? .semibold : .regular, grow: Fonts.growGrid))
                            .foregroundStyle(i == step ? Color.white : (i < step ? Ink.text : Ink.soft))
                            .frame(maxWidth: .infinity, minHeight: 36)
                            .background(i == step ? accent : (i < step ? accent.opacity(0.14) : Ink.paper.opacity(0.7)), in: RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("第 \(i + 1) 步" + FW.comma + s).accessibilityValue(i == step ? "当前" : "")
                }
            }
            Group {
                switch step {
                case 0: numberStep(parts: e.up, prior: nil, total: c.upN, trigram: c.upper, label: "上卦")
                case 1: numberStep(parts: e.down, prior: e.add ? c.upN : nil, total: c.downN, trigram: c.lower, label: "下卦")
                case 2: yaoStep
                case 3: threeGua
                default: tiyong
                }
            }
            .id(step)
            .transition(.opacity)
            HStack(spacing: 10) {
                Spacer()
                Button { go(step - 1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }
                    .buttonStyle(.plain).foregroundStyle(step > 0 ? accent : Ink.faint).disabled(step == 0).accessibilityLabel("上一步")
                Button { go(step + 1) } label: {
                    Text(step + 1 < Self.stepNames.count ? "下一步" : "演算完了").font(Fonts.sys(14, weight: .semibold, grow: Fonts.growGrid))
                        .foregroundStyle(.white).padding(.horizontal, 16).frame(minHeight: 40)
                        .background(step + 1 < Self.stepNames.count ? accent : Ink.faint, in: Capsule())
                }.buttonStyle(.plain).disabled(step + 1 >= Self.stepNames.count)
            }
        }
        .task(id: token) {
            guard token > 0 else { return }
            for k in 1...8 {
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(k == 1 ? 0.15 : 0.22))
                if Task.isCancelled { return }
                withAnimation(KitMotion.spring(0.3)) { reveal = k }
            }
            reveal = 99
        }
        .kitDebugAuto { v in if let i = Int(v) { go(i) } }
    }

    private func shown(_ k: Int) -> Bool { reveal >= k }

    /// 原文摘句:k 加重。
    private func quote(_ k: String?) -> some View {
        Group {
            if let k, let o = segText {
                Text(StudyPlace.excerpt(o, k: k, accent: accent, size: 13.5, before: 10)).font(Fonts.song(13.5)).foregroundStyle(Ink.soft).lineLimit(2)
            } else if let k { Text("原文\u{FF1A}" + k).font(Fonts.song(13.5)).foregroundStyle(Ink.soft) }
        }
    }

    /// 几处原文摘句并在一处:第一处为准,其余一并加重。
    @ViewBuilder private func quotes(_ ks: [String]) -> some View {
        let uniq = ks.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        if let first = uniq.first, let o = segText {
            Text(StudyPlace.excerpt(o, k: first, also: Array(uniq.dropFirst()), accent: accent, size: 13.5, before: 10)).font(Fonts.song(13.5)).foregroundStyle(Ink.soft).lineLimit(3)
        }
    }

    private func numberStep(parts: [StudyPack.MeihuaCase.Part], prior: Int?, total: Int, trigram: String, label: String) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            FadeScroll {
                HStack(spacing: 6) {
                    if let prior {
                        numChip("上卦之数", prior).opacity(shown(1) ? 1 : 0)
                        Text("+").foregroundStyle(Ink.faint)
                    }
                    ForEach(Array(parts.enumerated()), id: \.offset) { i, p in
                        if i > 0 { Text("+").foregroundStyle(Ink.faint).opacity(shown(i + 1) ? 1 : 0) }
                        numChip(p.t, p.n).opacity(shown(i + 1) ? 1 : 0)
                    }
                    Text("=").foregroundStyle(Ink.faint).opacity(shown(parts.count + 1) ? 1 : 0)
                    Text("\(total)").font(Fonts.num(22, grow: Fonts.growGrid)).foregroundStyle(accent).opacity(shown(parts.count + 1) ? 1 : 0)
                }
                .font(Fonts.sys(16, weight: .semibold, grow: Fonts.growGrid))
                .padding(.vertical, 2)
            }
            HStack(spacing: 12) {
                XiantianRing(highlight: trigram, accent: accent, size: 120).opacity(shown(parts.count + 2) ? 1 : 0.35)
                VStack(alignment: .leading, spacing: 6) {
                    Text(BHAttr.text(MeihuaText.div(total, 8, then: "\u{FF0C}先天数 \(MeihuaRules.mod8(total)) 是**" + trigram + "**\u{FF0C}作" + label + "。"), accent: accent, boldColor: Ink.text))
                        .font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                    if let bb = LiuyaoRules.trigramBinary[trigram] {
                        HStack(spacing: 8) {
                            Image(uiImage: Hexagram.image(binary: bb, side: 26, color: UIColor(accent))).renderingMode(.original)
                            Text(MeihuaText.tri(trigram)).font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                        }
                    }
                }
                .opacity(shown(parts.count + 2) ? 1 : 0)
            }
            quotes(parts.map(\.k))
        }
    }

    private var yaoStep: some View {
        let parts = e.up + e.down + e.extra
        return VStack(alignment: .leading, spacing: 10) {
            FadeScroll {
                HStack(spacing: 6) {
                    ForEach(Array(parts.enumerated()), id: \.offset) { i, p in
                        if i > 0 { Text("+").foregroundStyle(Ink.faint) }
                        numChip(p.t, p.n)
                    }
                    Text("=").foregroundStyle(Ink.faint)
                    Text("\(c.yaoN)").font(Fonts.num(22, grow: Fonts.growGrid)).foregroundStyle(accent)
                }
                .font(Fonts.sys(16, weight: .semibold, grow: Fonts.growGrid))
                .opacity(shown(1) ? 1 : 0)
            }
            Text(BHAttr.text(MeihuaText.div(c.yaoN, 6, then: "\u{FF0C}**" + GuaRules.placeName(c.dong) + "动**。"), accent: accent, boldColor: Ink.text))
                .font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                .opacity(shown(2) ? 1 : 0)
            HStack(spacing: 16) {
                YaoStack(binary: c.ben, color: Ink.text, moving: [c.dong], width: 34)
                VStack(alignment: .leading, spacing: 4) {
                    ForEach((1...6).reversed(), id: \.self) { p in
                        Text(GuaRules.placeName(p)).font(Fonts.sys(11, weight: p == c.dong ? .bold : .regular, grow: Fonts.growGrid)).foregroundStyle(p == c.dong ? accent : Ink.faint)
                    }
                }
            }
            .opacity(shown(3) ? 1 : 0)
            if let yk = e.yk { quote(yk) }
            if let n = e.ynote { Text(n).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
        }
    }

    private func guaCol(_ title: String, _ b: String, moving: Set<Int> = [], bracket: Bool = false, on: Bool, names: (String, String)? = nil) -> some View {
        VStack(spacing: 6) {
            Text(title).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            YaoStack(binary: b, color: on ? Ink.text : Ink.faint, moving: moving, width: 34)
                .overlay(alignment: .leading) {
                    if bracket {
                        RoundedRectangle(cornerRadius: 3).stroke(accent.opacity(0.7), lineWidth: 1).padding(.vertical, 8).padding(.horizontal, -4).allowsHitTesting(false)
                    }
                }
            Text(names?.0 ?? LiuyaoRules.name(b) ?? "").font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(on ? Ink.text : Ink.faint)
            Text(names?.1 ?? LiuyaoRules.fullName(b) ?? "").font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        }
        .frame(maxWidth: .infinity)
    }

    private var threeGua: some View {
        let lo: String = LiuyaoRules.trigramBinary[c.hu[1]] ?? ""
        let up: String = LiuyaoRules.trigramBinary[c.hu[0]] ?? ""
        let huB: String = lo + up
        var note: String = "互卦：本卦去初、上两爻，二三四爻作下卦（" + c.hu[1] + "）、三四五爻作上卦（" + c.hu[0] + "）\u{FF0C}只看这两个经卦、不取六十四卦名"
        note += c.huFromBian ? "\u{FF1B}乾坤无互\u{FF0C}互其变卦。" : "。"
        note += "变卦：" + GuaRules.placeName(c.dong) + "阴阳翻过来。"
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 4) {
                guaCol("本卦", c.ben, moving: [c.dong], bracket: true, on: shown(1))
                // 互卦只取两个经卦,不取六十四卦名(《互卦起例》)
                guaCol("互卦", huB, on: shown(2), names: (c.hu[0] == c.hu[1] ? "重" + c.hu[0] : c.hu[0] + " · " + c.hu[1], "上" + c.hu[0] + "下" + c.hu[1])).opacity(shown(2) ? 1 : 0.2)
                guaCol("变卦", c.bian, on: shown(3)).opacity(shown(3) ? 1 : 0.2)
            }
            Text(note)
                .font(Fonts.sys(13.5, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            quotes([e.nk.ben] + [e.nk.bian, e.nk.hu].compactMap { $0 })
        }
    }

    private var tiyong: some View {
        let others: [(String, String)] = [("用", c.yong), ("互上", c.hu[0]), ("互下", c.hu[1]),
                                          ("变", (c.dong <= 3 ? LiuyaoRules.lower(c.bian) : LiuyaoRules.upper(c.bian)) ?? "")]
        return VStack(alignment: .leading, spacing: 10) {
            Text(BHAttr.text("动爻在" + (c.dong <= 3 ? "下卦" : "上卦") + "\u{FF1A}有动的那一卦为**用**\u{FF0C}不动的那一卦为**体**。", accent: accent, boldColor: Ink.text))
                .font(Fonts.sys(14, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            HStack(alignment: .center, spacing: 14) {
                VStack(spacing: 4) {
                    Text("体").font(Fonts.song(14, bold: true, grow: Fonts.growGrid)).foregroundStyle(.white).frame(width: 28, height: 28).background(accent, in: Circle())
                    if let bb = LiuyaoRules.trigramBinary[c.ti] { Image(uiImage: Hexagram.image(binary: bb, side: 30, color: UIColor(accent))) }
                    Text(MeihuaText.tri(c.ti)).font(Fonts.song(15, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                }
                .frame(width: 92)
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(Array(others.enumerated()), id: \.offset) { i, o in
                        let r = MeihuaRules.relation(o.1, toTi: c.ti) ?? ""
                        HStack(spacing: 6) {
                            Text(o.0).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).frame(width: 30, alignment: .leading)
                            Text(MeihuaText.tri(o.1)).font(Fonts.song(14.5, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(LiuyaoRules.trigramWuxing[o.1] ?? ""))
                            Image(systemName: r.hasPrefix("体") ? "arrow.left" : (r == "比和" ? "equal" : "arrow.right"))
                                .font(.system(size: 11, weight: .bold)).foregroundStyle(accent)
                            Text(r).font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                        }
                        .opacity(shown(i + 1) ? 1 : 0)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(o.0 + FW.comma + MeihuaText.tri(o.1) + FW.comma + r)
                    }
                }
            }
            Text("箭头只标五行生克的方向（→ 指向体、← 体指向它）\u{FF1B}书怎么断\u{FF0C}见原文。")
                .font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
        }
    }

    private func numChip(_ t: String, _ n: Int) -> some View {
        VStack(spacing: 1) {
            Text("\(n)").font(Fonts.num(18, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
            Text(t).font(Fonts.sys(10, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1)
        }
        .padding(.horizontal, 8).padding(.vertical, 4)
        .background(Ink.paper.opacity(0.8), in: RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Ink.line, lineWidth: 0.5))
        .accessibilityElement(children: .ignore).accessibilityLabel(t + FW.comma + "\(n)")
    }
}

/// 先天八卦数环:乾一兑二离三震四(左半自上而下)、巽五坎六艮七坤八(右半自上而下)——先天方位乾南坤北、离东坎西。
struct XiantianRing: View {
    var highlight: String? = nil
    /// 第二个亮的(描边不填色):起卦三步里上卦填色、下卦描边。
    var also: String? = nil
    var accent: Color
    var size: CGFloat = 220
    var tap: ((String) -> Void)? = nil
    /// 先天方位:0 = 正上(南),顺时针 45° 一位。乾南、巽西南、坎西、艮西北、坤北、震东北、离东、兑东南。
    static let slot: [String: Int] = ["乾": 0, "巽": 1, "坎": 2, "艮": 3, "坤": 4, "震": 5, "离": 6, "兑": 7]
    var body: some View {
        ZStack {
            Circle().stroke(Ink.line, lineWidth: 1).frame(width: size * 0.72, height: size * 0.72)
            ForEach(MeihuaRules.xiantian, id: \.self) { t in
                let on = t == highlight
                let ring = t == also && !on
                let a = Double(Self.slot[t]!) * 45
                Button { tap?(t) } label: {
                    VStack(spacing: 1) {
                        Text("\(MeihuaRules.number(of: t)!)").font(Fonts.num(size * 0.085, grow: Fonts.growGrid)).foregroundStyle(on ? Color.white : accent)
                        Text(t).font(Fonts.song(size * 0.075, bold: true, grow: Fonts.growGrid)).foregroundStyle(on ? Color.white : Ink.text)
                    }
                    .frame(width: size * 0.22, height: size * 0.22)
                    .background(on ? accent : (ring ? accent.opacity(0.12) : Ink.card), in: Circle())
                    .overlay(Circle().stroke(on || ring ? accent : Ink.line, lineWidth: ring ? 2.2 : 1))
                }
                .buttonStyle(.plain)
                .allowsHitTesting(tap != nil)
                .modifier(OnRing(angle: a, radius: size * 0.36))
                .accessibilityLabel(t + FW.comma + "先天数 \(MeihuaRules.number(of: t)!)").accessibilityValue(on ? "当前" : "")
            }
        }
        .frame(width: size, height: size)
        .animation(KitMotion.fade(0.25), value: highlight)
    }
}

// MARK: 演算页(表单一层)

struct MeihuaPage: View {
    let book: BookInfo
    let pack: BookPack
    let list: [StudyPack.MeihuaCase]
    let accent: Color
    @Binding var measured: CGFloat
    var jump: (StudyPack.Loc) -> Void
    @State private var idx: Int

    init(book: BookInfo, pack: BookPack, list: [StudyPack.MeihuaCase], index: Int, accent: Color, measured: Binding<CGFloat>, jump: @escaping (StudyPack.Loc) -> Void) {
        self.book = book; self.pack = pack; self.list = list; self.accent = accent; _measured = measured; self.jump = jump
        _idx = State(initialValue: index)
    }
    private var e: StudyPack.MeihuaCase { list[min(idx, list.count - 1)] }
    private func seg(_ ch: Int, _ s: Int) -> String? { pack.chapters.first { $0.no == ch }?.segs[safe: s]?.o }
    private var header: some View {
        let c = MeihuaRules.cast(e)
        let sub: String = (LiuyaoRules.fullName(c.ben) ?? "") + " · " + GuaRules.placeName(c.dong) + "动 → " + (LiuyaoRules.fullName(c.bian) ?? "")
        return VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Image(systemName: "function").font(Fonts.sys(13, weight: .semibold))
                Text("起卦演算").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5)
            }.foregroundStyle(accent).accessibilityHidden(true)
            Text(e.title).font(Fonts.song(24, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
            Text(sub).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft)
        }
    }
    private var siblingPicker: some View {
        let names: [String] = siblings.map { list[$0].title.components(separatedBy: " · ").last ?? list[$0].title }
        return TwoWay(names: names, selected: siblings.firstIndex(of: idx) ?? 0, accent: accent, spokenPrefix: "同一段的几例") { i in
            withAnimation(KitMotion.fade(0.2)) { idx = siblings[i] }
        }
    }
    private var calcCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            MeihuaCalc(e: e, accent: accent, segText: seg(e.ch, e.seg)).id(e.id)
            KitFoot(extra: MeihuaText.foot)
        }
        .padding(.horizontal, 14).padding(.vertical, 12)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
    }
    @ViewBuilder private var says: some View {
        let segs: [(Int, String)] = ([e.seg] + e.say).compactMap { s in seg(e.ch, s).map { (s, $0) } }
        if !segs.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text("书里的话").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                ForEach(segs, id: \.0) { s, t in sayRow(s, t) }
                Text("照录原文\u{FF0C}不加按断。").font(Fonts.sys(11.5)).foregroundStyle(Ink.faint)
            }
        }
    }
    private func sayRow(_ s: Int, _ t: String) -> some View {
        Button { jump(StudyPack.Loc(ch: e.ch, seg: s, k: nil)) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(t).font(Fonts.song(15.5)).foregroundStyle(Ink.text).lineSpacing(5).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold)).foregroundStyle(accent)
            }
            .padding(.horizontal, 12).padding(.vertical, 10)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Ink.line, lineWidth: 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("回到书里这一段")
    }
    /// 同一段里的几例(起卦加数例一段三家)。
    private var siblings: [Int] { list.indices.filter { list[$0].ch == e.ch && list[$0].seg == e.seg } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                header
                if siblings.count > 1 { siblingPicker }
                calcCard
                says
            }
            .frame(maxWidth: 680, alignment: .leading)
            .padding(22)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        #if DEBUG
        .task {
            guard let v = ProcessInfo.processInfo.environment["DESK_KIT_AUTO"] else { return }
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            NotificationCenter.default.post(name: KitDebug.auto, object: v)
        }
        #endif
    }
}

// MARK: 书首页的形:先天八卦数环 + 起卦三步

/// 先天数环 + 起卦三步示意(用书中占例的数,不收读者的数):点一例 → 环上先后亮上卦、下卦,下面三步写出算式;「演算 ›」开整步演示。
struct MeihuaForm: View {
    let list: [StudyPack.MeihuaCase]
    let pack: BookPack
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    @State private var idx = 0
    @State private var phase = 2       // 0 上卦亮、1 下卦亮、2 两卦都定
    @State private var token = 0
    @State private var tri: String?
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    var body: some View {
        let e = list[min(idx, list.count - 1)]
        let c = MeihuaRules.cast(e)
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 12) {
                XiantianRing(highlight: tri ?? (phase == 1 ? c.lower : c.upper), also: tri == nil && phase == 2 ? c.lower : nil, accent: accent, size: 220) { t in
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    tri = tri == t ? nil : t
                }
                .frame(maxWidth: .infinity)
                VStack(alignment: .leading, spacing: 8) {
                    stepLine(1, "上卦", MeihuaText.div(c.upN, 8, then: " → " + c.upper), on: phase >= 0)
                    stepLine(2, "下卦", MeihuaText.div(c.downN, 8, then: " → " + c.lower), on: phase >= 1)
                    stepLine(3, "动爻", MeihuaText.div(c.yaoN, 6, then: " → " + GuaRules.placeName(c.dong)), on: phase >= 2)
                }
            }
            if let t = tri {
                KitDetail(data: KitDetailData(title: t + " · 先天数 \(MeihuaRules.number(of: t) ?? 0)",
                                              lines: ["象" + (LiuyaoRules.nature[t] ?? "") + FW.comma + "五行属" + (LiuyaoRules.trigramWuxing[t] ?? "") + "\u{FF08}《八宫所属五行》\u{FF09}。",
                                                      "先天卦数乾一、兑二、离三、震四、巽五、坎六、艮七、坤八\u{FF08}《周易卦数》\u{FF09}\u{FF1B}数过八\u{FF0C}以八除之取余。"]), hint: "", accent: accent)
            }
            Text("书中占例").font(Fonts.sys(12, weight: .semibold)).kerning(1).foregroundStyle(Ink.faint)
            ChipFlow(spacing: 8) {
                ForEach(list.indices, id: \.self) { i in
                    Button {
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                        idx = i; tri = nil
                        if reduce { withAnimation(KitMotion.fade(0.3)) { phase = 2 } } else { phase = 0; token += 1 }
                    } label: {
                        Text(list[i].title).font(Fonts.sys(13, weight: i == idx ? .semibold : .regular)).foregroundStyle(i == idx ? accent : Ink.text)
                            .padding(.horizontal, 10).frame(minHeight: 36)
                            .background(i == idx ? accent.opacity(0.12) : Ink.paper.opacity(0.7), in: Capsule())
                            .overlay(Capsule().stroke(i == idx ? accent.opacity(0.5) : Ink.line, lineWidth: 0.5))
                    }
                    .buttonStyle(.plain)
                    .accessibilityValue(i == idx ? "已选" : "")
                }
            }
            Button { open(StudyPack.Loc(ch: e.ch, seg: e.seg, k: e.nk.ben)) } label: {
                HStack(spacing: 4) {
                    Text("读这一例（段里点「演算」看整步）").font(Fonts.sys(13.5, weight: .semibold))
                    Image(systemName: "chevron.right").font(.system(size: 10, weight: .bold))
                }.foregroundStyle(accent).frame(minHeight: 44)
            }.buttonStyle(.plain)
        }
        .task(id: token) {
            guard token > 0 else { return }
            for p in 1...2 {
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(0.7))
                if Task.isCancelled { return }
                withAnimation(KitMotion.spring(0.35)) { phase = p }
            }
        }
        .onAppear { if let v = formDebugPick, let i = list.firstIndex(where: { $0.id == v }) { idx = i } }
    }

    private func stepLine(_ n: Int, _ t: String, _ s: String, on: Bool) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text("\(n)").font(Fonts.num(12, grow: Fonts.growGrid)).foregroundStyle(.white).frame(width: 20, height: 20).background(on ? accent : Ink.faint, in: Circle())
            VStack(alignment: .leading, spacing: 1) {
                Text(t).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                Text(s).font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            }
        }
        .opacity(on ? 1 : 0.35)
    }
}
