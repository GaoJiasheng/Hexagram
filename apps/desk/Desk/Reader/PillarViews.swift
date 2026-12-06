import SwiftUI
import UIKit

// 命例盘(规格 docs/desk-reading-spec.md §6.2「命例盘」、§6.3 第 2 条):正文里命例后那枚「盘」字小章点开的一层表单。
// 盘只排结构——四柱、藏干、十神、五行(数据与规则在 Model/PillarChart.swift,全由引擎算);盘下照录书里的话,
// 评语里的干支、十神、位置词可点,点了盘上对得上的格亮起来。我方的字不出现吉凶、强弱、格局成败的判断。

/// 命例盘一层。owner:四柱所在的书(从概念卡跨书过来时不是本书);index:那本书读法包 pillars 的下标。
struct PillarChartPage: View {
    let book: BookInfo
    let pack: BookPack?
    let owner: String
    let index: Int
    let accent: Color
    @Binding var measured: CGFloat
    /// 进概念卡(组包的概念 id)。
    var open: (String) -> Void
    var jump: (StudyPack.Loc) -> Void
    /// 「在十神表里看 ›」:(日主, 那一格的天干;日柱那一格只带日主)→ 十神小表所在的概念卡。组包里没有十神表时 nil,不出这一项。
    var openTable: ((String, String?) -> Void)? = nil

    /// 亮着的一组:点的那个词与它对上的格。同一时刻只亮一组。
    private struct Lit: Equatable { var term: String; var cells: [PillarCell] }
    @State private var lit: Lit?
    /// 长按出说明的那一格。
    @State private var explained: PillarCell?
    @State private var width: CGFloat = 0
    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }
    /// iPad 横屏、宽度够:盘在左、原文在右;竖屏与手机一样上下排。
    private var wide: Bool {
        let b = UIScreen.main.bounds
        return pad && b.width > b.height && width >= 720
    }

    private var study: StudyPack? { StudyStore.pack(owner) }
    private var ownerPack: BookPack? { owner == book.id ? pack : CrossBook.pack(owner) }
    private var ownerTitle: String { owner == book.id ? book.title : (CrossBook.info(owner)?.title ?? owner) }
    /// 「看这张卡」用的组包:表单里的概念卡按本书的组包找。
    private var base: BasePack? { BaseStore.shared.pack(for: book.id) ?? BaseStore.shared.pack(for: owner) }

    static let footnote = "只排结构\u{FF0C}不作推断。"

    var body: some View {
        if let study, let pc = study.pillarCase(index), let c = ownerPack?.chapter(pc.spot.ch) {
            let quotes = PillarQuotes.quotes(pc.spot, spots: study.pillars, text: { c.segs[safe: $0]?.o })
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("命例盘 · 《\(ownerTitle)》" + (ownerPack.map { " " + StudyPlace.name(CrossBook.info(owner) ?? book, $0, ch: pc.spot.ch) } ?? ""))
                        .font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1.2).foregroundStyle(accent)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    if wide {
                        HStack(alignment: .top, spacing: 30) {
                            chartBlock(pc).frame(width: 400)
                            quoteBlock(pc, quotes).frame(maxWidth: .infinity, alignment: .leading)
                        }
                    } else {
                        chartBlock(pc).frame(maxWidth: 640, alignment: .leading)     // iPad 竖屏页式表单很宽:盘不拉散
                        quoteBlock(pc, quotes)
                    }
                }
                .frame(maxWidth: pad ? 1000 : 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, 22).padding(.bottom, 20)
                .background(Color.clear.contentShape(Rectangle()).onTapGesture { clear() })      // 点别处:复原
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 + 44 }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                Text(Self.footnote).font(Fonts.sys(13, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .frame(maxWidth: .infinity).padding(.vertical, 12)
                    .background(alignment: .top) {
                        Ink.paper.overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }.ignoresSafeArea(edges: .bottom)
                    }
            }
            #if DEBUG
            .onAppear { debugOpen(pc) }
            #endif
        }
    }

    #if DEBUG
    /// 截图用:DESK_PILLAR_LIT=<词> 开盘后亮这个词对应的格(同点了评语里的这个词);
    /// DESK_PILLAR_CELL=g1 / z3 / c0.1 开盘后出这一格的说明(同长按:g 天干、z 地支、c 藏干「柱.第几个」,柱 0 起);
    /// DESK_PILLAR_TABLE=1 再点说明里的「在十神表里看」。
    private func debugOpen(_ pc: PillarCase) {
        let env = ProcessInfo.processInfo.environment
        if let t = env["DESK_PILLAR_LIT"], !t.isEmpty {
            let cs = PillarLight.cells(t, in: pc.chart)
            if !cs.isEmpty { lit = Lit(term: t, cells: cs) }
        }
        if let v = env["DESK_PILLAR_CELL"], let k = v.first {
            let n = v.dropFirst().split(separator: ".").compactMap { Int($0) }
            switch (k, n.count) {
            case ("g", 1): explained = .gan(n[0])
            case ("z", 1): explained = .zhi(n[0])
            case ("c", 2): explained = .cang(n[0], n[1])
            default: break
            }
        }
        // DESK_PILLAR_TABLE=1:配 DESK_PILLAR_CELL=g<柱>,开盘后再点说明里的「在十神表里看」(截图用)
        if env["DESK_PILLAR_TABLE"] == "1", case .gan(let i) = explained, let openTable {
            let day = pc.chart.dayGan, other: String? = i == 2 ? nil : pc.chart.pillars[i].gan.char
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { openTable(day, other) }
        }
    }
    #endif

    private func clear() {
        guard lit != nil else { return }
        withAnimation(.easeOut(duration: 0.18)) { lit = nil }
    }

    // MARK: 盘

    @ViewBuilder private func chartBlock(_ pc: PillarCase) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 0) {
                ForEach(0..<4, id: \.self) { i in
                    column(pc, i)
                    if i < 3 { Rectangle().fill(Ink.line).frame(width: 0.5).padding(.vertical, 4).accessibilityHidden(true) }
                }
            }
            .padding(.vertical, 12).padding(.horizontal, 4)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
            legend
            if let e = explained, let x = pc.explain(e) {
                explainPanel(pc, e, x)
            } else {
                Text("长按一格\u{FF0C}看它是怎么来的").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                    .accessibilityHidden(true)      // 读屏走各柱的自定义动作
            }
            if !pc.dayun.isEmpty { dayunRow(pc) }
        }
    }

    private func column(_ pc: PillarCase, _ i: Int) -> some View {
        let p = pc.chart.pillars[i]
        let day = i == 2
        return VStack(spacing: 5) {
            Text(PillarCase.pillarLabels[i]).font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(Ink.faint)
            Text(p.gan.shishen).font(Fonts.sys(12, weight: day ? .semibold : .medium, grow: Fonts.growGrid))
                .foregroundStyle(day ? accent : Ink.soft).lineLimit(1).minimumScaleFactor(0.8)
                .opacity(dim(.gan(i)) ? 0.3 : 1)
            cell(pc, .gan(i)) {
                Text(p.gan.char).font(Fonts.song(32, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(p.gan.wuxing))
                    .frame(width: 50, height: 46)
            }
            cell(pc, .zhi(i)) {
                Text(p.zhi.char).font(Fonts.song(32, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(p.zhi.wuxing))
                    .frame(width: 50, height: 46)
            }
            Rectangle().fill(Ink.line).frame(width: 36, height: 0.5).padding(.vertical, 2)
            VStack(spacing: 2) {
                ForEach(Array(p.cangGan.enumerated()), id: \.offset) { j, cg in
                    cell(pc, .cang(i, j)) {
                        HStack(spacing: 2) {
                            Text(cg.char).font(Fonts.song(15, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(cg.wuxing))
                            Text("\u{00B7} " + cg.shishen).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                        }
                        .lineLimit(1).minimumScaleFactor(0.75)
                        .padding(.horizontal, 4).padding(.vertical, 2)
                    }
                }
            }
            .frame(minHeight: 78, alignment: .top)
            Text(p.nayin).font(Fonts.sys(10, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 2)
        .background(day ? accent.opacity(0.05) : .clear, in: RoundedRectangle(cornerRadius: 10))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(pc.spoken(pillar: i))
        .accessibilityActions {
            ForEach(cellsOf(p, i), id: \.self) { c in
                Button(actionName(pc, c)) { showExplain(pc, c) }
            }
        }
    }

    private func cellsOf(_ p: GanzhiRules.Chart.Pillar, _ i: Int) -> [PillarCell] {
        [.gan(i), .zhi(i)] + p.cangGan.indices.map { .cang(i, $0) }
    }

    /// 读屏的自定义动作名:「天干庚：怎么来的」「藏干丁：怎么来的」。
    private func actionName(_ pc: PillarCase, _ c: PillarCell) -> String {
        let ps = pc.chart.pillars
        switch c {
        case .gan(let i): return "天干" + ps[i].gan.char + FW.colon + "怎么来的"
        case .zhi(let i): return "地支" + ps[i].zhi.char + FW.colon + "怎么来的"
        case .cang(let i, let j): return "藏干" + (ps[i].cangGan[safe: j]?.char ?? "") + FW.colon + "怎么来的"
        }
    }

    private func showExplain(_ pc: PillarCase, _ c: PillarCell) {
        withAnimation(.easeOut(duration: 0.18)) { explained = c }
        if let x = pc.explain(c) { UIAccessibility.post(notification: .announcement, argument: x.text) }
    }

    private func dim(_ c: PillarCell) -> Bool { lit.map { !$0.cells.contains(c) } ?? false }
    private func isLit(_ c: PillarCell) -> Bool { lit?.cells.contains(c) ?? false }

    /// 一格:亮着的底色加深、描边;别的格淡下去。长按出说明,轻点复原。
    private func cell<C: View>(_ pc: PillarCase, _ c: PillarCell, @ViewBuilder _ content: () -> C) -> some View {
        content()
            .background(isLit(c) ? accent.opacity(0.16) : (explained == c ? accent.opacity(0.07) : .clear), in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(isLit(c) ? accent.opacity(0.55) : .clear, lineWidth: 1))
            .opacity(dim(c) ? 0.28 : 1)
            .contentShape(Rectangle())
            .onTapGesture { clear() }
            .onLongPressGesture(minimumDuration: 0.35) {
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                showExplain(pc, c)
            }
            .animation(.easeOut(duration: 0.18), value: lit)
    }

    /// 图例:木 火 土 金 水。
    private var legend: some View {
        HStack(spacing: 14) {
            ForEach(GanzhiRules.wuxing, id: \.self) { w in
                HStack(spacing: 4) {
                    Circle().fill(WuxingColor.of(w)).frame(width: 7, height: 7)
                    Text(w).font(Fonts.song(13, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(w))
                }
            }
            Spacer(minLength: 0)
            Text("纳音在每柱底下").font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
        // 图例只是颜色的对照,读屏用不上(各柱的读法里已经用字说了五行);留作可聚焦的元素还会被审计判成「点按区过小」
        .accessibilityHidden(true)
    }

    /// 「在十神表里看」:拆成单独一个函数——写在 explainPanel 的 ChipFlow 里,Release 编译会报「表达式类型推断超时」。
    private func tableButton(day: String, other: String?, openTable: @escaping (String, String?) -> Void) -> some View {
        let tail: String = other.map { (o: String) -> String in FW.comma + o } ?? ""
        let label: String = "在十神表里看" + FW.colon + "日主" + day + tail
        return Button { openTable(day, other) } label: {
            HStack(spacing: 4) {
                Text("在十神表里看").font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
                Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid))
            }
            .foregroundStyle(accent)
            .padding(.horizontal, 11).padding(.vertical, 6)
            .background(accent.opacity(0.1), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }

    private func explainPanel(_ pc: PillarCase, _ c: PillarCell, _ x: PillarCase.Explain) -> some View {
        let links = conceptLinks(x.terms)
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(pc.cellName(c)).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1.5).foregroundStyle(accent)
                Spacer()
                Button { withAnimation(.easeOut(duration: 0.18)) { explained = nil } } label: {
                    Image(systemName: "xmark").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).frame(width: 40, height: 40).contentShape(Rectangle())
                }
                .accessibilityLabel("收起说明")
            }
            Text(x.text).font(Fonts.sys(15.5, grow: Fonts.growGrid)).lineSpacing(5).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            // 说的是天干(十神)才接十神表;说地支、藏干的不接
            let table: (String, String?)? = { if case .gan(let i) = c { return (pc.chart.dayGan, i == 2 ? nil : pc.chart.pillars[i].gan.char) }; return nil }()
            if !links.isEmpty || (table != nil && openTable != nil) {
                ChipFlow(spacing: 8) {
                    if let (day, other) = table, let openTable {
                        tableButton(day: day, other: other, openTable: openTable)
                    }
                    ForEach(links, id: \.0) { id, name in
                        Button { open(id) } label: {
                            HStack(spacing: 4) {
                                Text("看这张卡 · " + name).font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
                                Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid))
                            }
                            .foregroundStyle(accent)
                            .padding(.horizontal, 11).padding(.vertical, 6)
                            .background(accent.opacity(0.1), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("看这张卡：" + name)
                    }
                }
            }
        }
        .padding(.leading, 14).padding(.trailing, 6).padding(.vertical, 10)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(accent.opacity(0.25), lineWidth: 0.75))
    }

    /// 说明里提到的词,组包里有这张卡的(名字或别称对得上)→ (id, 卡名),去重。
    private func conceptLinks(_ terms: [String]) -> [(String, String)] {
        guard let base else { return [] }
        var out: [(String, String)] = []
        for t in terms {
            guard let id = base.concept(named: t), let c = base.concepts[id], !out.contains(where: { $0.0 == id }) else { continue }
            out.append((id, c.name))
        }
        return out
    }

    // MARK: 大运

    private func dayunRow(_ pc: PillarCase) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("大运").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent)
                Text("原书所列\u{FF0C}照排").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(Array(pc.dayun.enumerated()), id: \.offset) { _, d in
                        let g = String(d.ganzhi.prefix(1)), z = String(d.ganzhi.suffix(1))
                        VStack(spacing: 3) {
                            Text(d.shishen).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                            HStack(spacing: 0) {
                                Text(g).foregroundStyle(WuxingColor.of(GanzhiRules.ganWuxing(g) ?? ""))
                                Text(z).foregroundStyle(WuxingColor.of(GanzhiRules.zhiWuxing(z) ?? ""))
                            }
                            .font(Fonts.song(18, bold: true, grow: Fonts.growGrid))
                        }
                        .padding(.horizontal, 9).padding(.vertical, 7)
                        .background(Ink.card, in: RoundedRectangle(cornerRadius: 9))
                        .overlay(RoundedRectangle(cornerRadius: 9).stroke(Ink.line, lineWidth: 0.5))
                    }
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("大运，原书所列\u{FF1A}" + pc.dayun.map { $0.ganzhi + FW.comma + $0.shishen }.joined(separator: FW.semi))
    }

    // MARK: 书里的话

    private func quoteBlock(_ pc: PillarCase, _ quotes: [PillarQuote]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("书里的话").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                Text("点带点线的字\u{FF0C}盘上对得上的格亮起来").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            ForEach(Array(quotes.enumerated()), id: \.offset) { qi, q in
                quoteCard(pc, qi, q)
            }
            if quotes.count == 1, let q = quotes.first, PillarQuotes.han((q.text as NSString).substring(from: min((q.text as NSString).length, q.skip.map(NSMaxRange).max() ?? 0))) < 2 {
                // 穷通宝鉴一类:原书先讲、后列四柱,四柱后面没有紧跟的话——照实说,不另找
                Text("原书在这里只列四柱\u{FF0C}后面没有紧跟的评语。").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                if let c = ownerPack?.chapter(pc.spot.ch), let h = PillarQuotes.heading(pc.spot, text: { c.segs[safe: $0]?.o }) {
                    headingRow(pc, h)
                }
            }
        }
    }

    /// 只列四柱的命例:列在哪个小标题之下,「去那里」落到那个小标题。
    private func headingRow(_ pc: PillarCase, _ h: (seg: Int, title: String)) -> some View {
        let loc = StudyPack.Loc(ch: pc.spot.ch, seg: h.seg, k: h.title, book: owner == book.id ? nil : owner)
        let line = "列在\u{300C}" + h.title + "\u{300D}之下"
        return HStack(alignment: .center, spacing: 10) {
            Text(line).font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Button { jump(loc) } label: {
                HStack(spacing: 4) {
                    Text("去那里").font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
                    Image(systemName: "arrow.right").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid))
                }
                .foregroundStyle(accent)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(accent.opacity(0.1), in: Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("去那里：" + line)
        }
    }

    private func quoteCard(_ pc: PillarCase, _ qi: Int, _ q: PillarQuote) -> some View {
        let toks = PillarLight.tokens(q.text, chart: pc.chart, skip: q.skip)
        let loc = StudyPack.Loc(ch: pc.spot.ch, seg: q.seg, k: q.k, book: owner == book.id ? nil : owner)
        return VStack(alignment: .leading, spacing: 8) {
            Text(qi == 0 ? "四柱所在的一段" : "接着的评语").font(Fonts.sys(12, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            Text(attributed(q, toks, qi))
                .font(Fonts.song(17, grow: Fonts.growGrid)).lineSpacing(6).foregroundStyle(Ink.text).tint(Ink.text)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .environment(\.openURL, OpenURLAction { url in
                    tapped(pc, url, toks)
                    return .handled
                })
            Button { jump(loc) } label: {
                HStack(spacing: 4) {
                    Text("去那里").font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
                    Image(systemName: "arrow.right").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid))
                }
                .foregroundStyle(accent)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(accent.opacity(0.1), in: Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("去那里：" + (qi == 0 ? "四柱所在的一段" : "接着的评语"))
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
    }

    /// 原文:四柱那一串加重;可点的字淡淡的点状底线(做成链接,读屏可在「链接」转子里逐个点),亮着的那个词加底色。
    private func attributed(_ q: PillarQuote, _ toks: [PillarLight.Token], _ qi: Int) -> AttributedString {
        let ns = q.text as NSString
        var out = AttributedString()
        var pos = 0
        func plain(_ a: Int, _ b: Int) {
            guard b > a else { return }
            var cur = a
            // 四柱那一串加重
            if let bold = q.bold {
                let bs = max(a, bold.location), be = min(b, NSMaxRange(bold))
                if bs < be {
                    out += AttributedString(ns.substring(with: NSRange(location: a, length: bs - a)))
                    var h = AttributedString(ns.substring(with: NSRange(location: bs, length: be - bs)))
                    h.font = Fonts.song(17, bold: true, grow: Fonts.growGrid)
                    out += h
                    cur = be
                }
            }
            if b > cur { out += AttributedString(ns.substring(with: NSRange(location: cur, length: b - cur))) }
        }
        for (ti, t) in toks.enumerated() {
            plain(pos, t.range.location)
            var a = AttributedString(ns.substring(with: t.range))
            a.link = URL(string: "desk-pillar://lit/\(qi)/\(ti)")
            a.underlineStyle = Text.LineStyle(pattern: .dot, color: accent.opacity(0.6))
            a.foregroundColor = Ink.text
            if lit?.term == t.term {
                a.font = Fonts.song(17, bold: true, grow: Fonts.growGrid)
                a.foregroundColor = accent
                a.backgroundColor = accent.opacity(0.16)
            }
            out += a
            pos = NSMaxRange(t.range)
        }
        plain(pos, ns.length)
        return out
    }

    private func tapped(_ pc: PillarCase, _ url: URL, _ toks: [PillarLight.Token]) {
        guard let ti = Int(url.lastPathComponent), let t = toks[safe: ti] else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        withAnimation(.easeOut(duration: 0.18)) {
            lit = lit?.term == t.term ? nil : Lit(term: t.term, cells: t.cells)
        }
        UIAccessibility.post(notification: .announcement, argument: lit == nil ? "复原" : pc.litAnnouncement(t.cells))
    }
}
