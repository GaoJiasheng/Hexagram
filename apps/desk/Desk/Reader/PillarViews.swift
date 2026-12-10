import SwiftUI
import UIKit

// 命例盘 2.0(规格 docs/desk-mingli-interactive-design.md §3;docs/desk-reading-spec.md §6.2「命例盘」、§6.3 第 2 条):
// 正文里的「四柱签」点开的一层表单。盘面是底座件 PillarBoard(分层开关、关系线、五行计数、大运时间条);
// 右(iPad)/ 下(iPhone)是「书里的话」——评语里的干支、十神、位置词点了盘上对得上的格亮起来,
// 「巳酉丑金局」「子午冲」「透丙」「通根于亥」这类关系词点了盘上画出那条关系(规则识别,见 Model/PillarRelations.swift);
// 滴天髓 17 例另有「走读」(读法包 walk:上一步 / 下一步,每步亮几个字 + 任氏原话 + 一句人话);盘底三派镜头(PillarLens)。
// 我方的字不出现吉凶、强弱、格局成败的判断。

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
    /// 「在十神表里看 ›」:(日主, 那一格的天干)→ 十神小表所在的概念卡。现由盘的详情小卡「看概念卡 ›」接替,保留参数给调用处。
    var openTable: ((String, String?) -> Void)? = nil

    /// 书里的话里点了哪一处(第几段评语、第几个词;是关系词还是单字)。同一时刻只亮一处。
    private struct Pick: Equatable { var quote: Int; var token: Int; var phrase: Bool }
    @State private var pick: Pick?
    @State private var lit: PillarBoard.Lit?
    @State private var walking = false
    @State private var step = 0
    @State private var width: CGFloat = 0
    #if DEBUG
    @State private var debugYun: Int? = ProcessInfo.processInfo.environment["DESK_PILLAR_YUN"].flatMap(Int.init)
    @State private var debugCell: PillarCell? = PillarChartPage.debugCell()
    #endif
    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }
    /// 够宽(iPad 页式表单,竖屏也够):盘在左、评语与镜头在右;手机上下排。
    private var wide: Bool { width >= 700 }

    private var study: StudyPack? { StudyStore.pack(owner) }
    private var ownerPack: BookPack? { owner == book.id ? pack : CrossBook.pack(owner) }
    private var ownerTitle: String { owner == book.id ? book.title : (CrossBook.info(owner)?.title ?? owner) }
    /// 组包(概念卡、调候矩阵)按本书找,本书没有再按四柱所在的书找。
    private var base: BasePack? { BaseStore.shared.pack(for: book.id) ?? BaseStore.shared.pack(for: owner) }
    /// 合类(六合、三合、五合)的线用书的第二色。
    private var accent2: Color { (CrossBook.info(owner) ?? book).theme.accent2Color }

    static let footnote = "只排结构\u{FF0C}不作断语。"

    var body: some View {
        if let study, let pc = study.pillarCase(index), let c = ownerPack?.chapter(pc.spot.ch) {
            let quotes = PillarQuotes.quotes(pc.spot, spots: study.pillars, text: { c.segs[safe: $0]?.o })
            let walk = study.walk(forPillar: index)
            ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    header(pc, walk: walk)
                    if wide {
                        HStack(alignment: .top, spacing: 28) {
                            boardBlock(pc, walk: walk).frame(width: min(470, width * 0.5))
                            VStack(alignment: .leading, spacing: 18) {
                                sideBlock(pc, quotes, walk: walk).id("side")
                                PillarLens(chart: pc.chart, accent: accent, tiaohou: base?.tiaohou, current: book.id, jump: jump).id("lens")
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    } else {
                        boardBlock(pc, walk: walk)
                        sideBlock(pc, quotes, walk: walk).id("side")
                        PillarLens(chart: pc.chart, accent: accent, tiaohou: base?.tiaohou, current: book.id, jump: jump).id("lens")
                    }
                }
                .frame(maxWidth: pad ? 1080 : 640, alignment: .leading)
                .padding(.horizontal, pad ? 28 : 20).padding(.top, 22).padding(.bottom, 20)
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 + 44 }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            #if DEBUG
            // 截图:DESK_PILLAR_SCROLL=side|lens|board-bottom 开盘后滚到评语 / 走读、镜头处
            .task {
                guard let to = ProcessInfo.processInfo.environment["DESK_PILLAR_SCROLL"], !to.isEmpty else { return }
                try? await Task.sleep(nanoseconds: 1_200_000_000)
                proxy.scrollTo(to, anchor: .top)
            }
            #endif
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                Text(Self.footnote).font(Fonts.sys(13, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .frame(maxWidth: .infinity).padding(.vertical, 12)
                    .background(alignment: .top) {
                        Ink.paper.overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }.ignoresSafeArea(edges: .bottom)
                    }
            }
            // 详情小卡里「看概念卡 ›」:按卡名换到那张卡
            .environment(\.kitOpenConcept, base.map { b in KitConceptLinker(can: { b.concept(named: $0) != nil }, open: { n in if let id = b.concept(named: n) { open(id) } }) })
            #if DEBUG
            .onAppear { debugOpen(pc, quotes, walk: walk) }
            #endif
        }
    }

    private func header(_ pc: PillarCase, walk: StudyPack.Walk?) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("命例盘 · 《\(ownerTitle)》" + (ownerPack.map { " " + StudyPlace.name(CrossBook.info(owner) ?? book, $0, ch: pc.spot.ch) } ?? ""))
                .font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1.2).foregroundStyle(accent)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            if walk != nil {
                TwoWay(names: ["书里的话", "走读"], selected: walking ? 1 : 0, accent: accent, spokenPrefix: "盘下看") { i in
                    withAnimation(KitMotion.fade(0.2)) { walking = i == 1; pick = nil; lit = nil; step = 0 }
                }
                .frame(maxWidth: 360)
            }
        }
    }

    // MARK: 盘

    @ViewBuilder private func boardBlock(_ pc: PillarCase, walk: StudyPack.Walk?) -> some View {
        let focus: Set<String> = {
            guard walking, let w = walk, let s = w.steps[safe: step], s.record != true else { return [] }
            return Set(s.focus ?? [])
        }()
        #if DEBUG
        PillarBoard(chart: pc.chart, accent: accent, accent2: accent2, dayun: pc.chart.dayun, lit: walking ? nil : lit, focus: focus,
                    layers: Self.debugLayers() ?? [.shishen, .canggan, .lines], picked: debugCell, yun: debugYun)
            .id(pc.spot.raw ?? "")
        #else
        PillarBoard(chart: pc.chart, accent: accent, accent2: accent2, dayun: pc.chart.dayun, lit: walking ? nil : lit, focus: focus)
            .id(pc.spot.raw ?? "")
        #endif
    }

    // MARK: 书里的话 / 走读

    @ViewBuilder private func sideBlock(_ pc: PillarCase, _ quotes: [PillarQuote], walk: StudyPack.Walk?) -> some View {
        if walking, let w = walk { walkBlock(pc, w) } else { quoteBlock(pc, quotes) }
    }

    private func quoteBlock(_ pc: PillarCase, _ quotes: [PillarQuote]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("书里的话").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                Text("点带线的字\u{FF1A}点线的格亮起来\u{FF0C}实线的关系词在盘上画出那条关系").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                    .fixedSize(horizontal: false, vertical: true)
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
            goButton("去那里", spoken: "去那里：" + line) { jump(loc) }
        }
    }

    private func goButton(_ t: String, spoken: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Text(t).font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
                Image(systemName: "arrow.right").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid))
            }
            .foregroundStyle(accent)
            .padding(.horizontal, 12).padding(.vertical, 6)
            .background(accent.opacity(0.1), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spoken)
    }

    /// 一段评语里可点的东西:关系词(先认,优先)+ 单字 / 十神 / 位置词(与关系词重叠的不要)。
    private struct Marks { var phrases: [PillarPhrase]; var tokens: [PillarLight.Token] }
    private func marks(_ pc: PillarCase, _ q: PillarQuote) -> Marks {
        let ph = PillarPhrases.parse(q.text, skip: q.skip)
        let toks = PillarLight.tokens(q.text, chart: pc.chart, skip: q.skip).filter { t in !ph.contains { NSIntersectionRange($0.range, t.range).length > 0 } }
        return Marks(phrases: ph, tokens: toks)
    }

    private func quoteCard(_ pc: PillarCase, _ qi: Int, _ q: PillarQuote) -> some View {
        let m = marks(pc, q)
        let loc = StudyPack.Loc(ch: pc.spot.ch, seg: q.seg, k: q.k, book: owner == book.id ? nil : owner)
        return VStack(alignment: .leading, spacing: 8) {
            Text(qi == 0 ? "四柱所在的一段" : "接着的评语").font(Fonts.sys(12, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            Text(attributed(q, m, qi))
                .font(Fonts.song(17, grow: Fonts.growGrid)).lineSpacing(6).foregroundStyle(Ink.text).tint(Ink.text)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .environment(\.openURL, OpenURLAction { url in
                    tapped(pc, url, quotes: qi, m)
                    return .handled
                })
            goButton("去那里", spoken: "去那里：" + (qi == 0 ? "四柱所在的一段" : "接着的评语")) { jump(loc) }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
    }

    /// 原文:四柱那一串加重;关系词一道实线、单字与十神一道点线(都做成链接,读屏可在「链接」转子里逐个点);亮着的那一处加底色。
    private func attributed(_ q: PillarQuote, _ m: Marks, _ qi: Int) -> AttributedString {
        let ns = q.text as NSString
        var out = AttributedString()
        var pos = 0
        func plain(_ a: Int, _ b: Int) {
            guard b > a else { return }
            var cur = a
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
        // 两类合在一起按位置排
        let items: [(NSRange, Bool, Int)] = (m.phrases.enumerated().map { ($0.element.range, true, $0.offset) } + m.tokens.enumerated().map { ($0.element.range, false, $0.offset) })
            .sorted { $0.0.location < $1.0.location }
        for (r, isPhrase, k) in items {
            guard r.location >= pos else { continue }
            plain(pos, r.location)
            var a = AttributedString(ns.substring(with: r))
            a.link = URL(string: "desk-pillar://\(isPhrase ? "rel" : "lit")/\(qi)/\(k)")
            a.underlineStyle = isPhrase ? Text.LineStyle(pattern: .solid, color: accent.opacity(0.75)) : Text.LineStyle(pattern: .dot, color: accent.opacity(0.6))
            a.foregroundColor = isPhrase ? accent : Ink.text
            if pick == Pick(quote: qi, token: k, phrase: isPhrase) {
                a.font = Fonts.song(17, bold: true, grow: Fonts.growGrid)
                a.foregroundColor = accent
                a.backgroundColor = accent.opacity(0.16)
            }
            out += a
            pos = NSMaxRange(r)
        }
        plain(pos, ns.length)
        return out
    }

    private func tapped(_ pc: PillarCase, _ url: URL, quotes qi: Int, _ m: Marks) {
        guard let k = Int(url.lastPathComponent) else { return }
        let isPhrase = url.host == "rel"
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        let p = Pick(quote: qi, token: k, phrase: isPhrase)
        withAnimation(KitMotion.fade(0.2)) {
            if pick == p { pick = nil; lit = nil; return }
            pick = p
            if isPhrase, let ph = m.phrases[safe: k] {
                let placed = PillarPhrases.place(ph, in: pc.chart)
                lit = PillarBoard.Lit(rels: placed.rels, cells: placed.cells, note: placed.missing.isEmpty ? nil : BoardText.missingNote(ph.text, placed.missing))
            } else if let t = m.tokens[safe: k] {
                lit = PillarBoard.Lit(cells: t.cells)
            }
        }
        UIAccessibility.post(notification: .announcement, argument: lit.map { l in l.rels.isEmpty ? pc.litAnnouncement(l.cells) : "画出" + FW.colon + l.rels.map(\.name).joined(separator: FW.dun) } ?? "复原")
    }

    private func walkBlock(_ pc: PillarCase, _ w: StudyPack.Walk) -> some View {
        let cur = w.steps[safe: step]
        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("走读").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(2).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                if let c = w.concept { Text(c).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent).padding(.horizontal, 6).padding(.vertical, 1).overlay(Capsule().stroke(accent.opacity(0.5), lineWidth: 0.6)) }
                Text("跟着任铁樵的眼睛\u{FF0C}一步亮几个字").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            Text(w.title).font(Fonts.song(20, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
            if let why = w.why { Text(why).font(Fonts.sys(14, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(w.steps.enumerated()), id: \.offset) { i, s in stepRow(w, i, s) }
            }
            HStack(spacing: 8) {
                kitButton("上一步", icon: "backward.end.fill", disabled: step <= 0, accent: accent) { go(step - 1, w) }
                Text("第 \(step + 1) / \(w.steps.count) 步").font(Fonts.num(13, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    .frame(maxWidth: .infinity)
                    .accessibilityAddTraits(.updatesFrequently)
                kitButton("下一步", icon: "forward.end.fill", disabled: step >= w.steps.count - 1, accent: accent) { go(step + 1, w) }
            }
            if let s = cur {
                goButton("回原文读整段", spoken: "回原文读整段") { jump(StudyPack.Loc(ch: w.ch, seg: s.seg, k: s.quote, book: owner == book.id ? nil : owner)) }
            }
            Text("走读教的是怎么读懂书里的命例\u{FF0C}不是怎么给人断命\u{FF1B}任氏记下的其人生平照录\u{FF0C}本站不为之背书。")
                .font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
        }
        .padding(14)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(accent.opacity(0.25), lineWidth: 0.75))
    }

    private func go(_ i: Int, _ w: StudyPack.Walk) {
        guard w.steps.indices.contains(i) else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        withAnimation(KitMotion.fade(0.25)) { step = i }
        if let s = w.steps[safe: i] { UIAccessibility.post(notification: .announcement, argument: "第 \(i + 1) 步" + FW.comma + s.quote + FW.semi + (s.say ?? "")) }
    }

    private func stepRow(_ w: StudyPack.Walk, _ i: Int, _ s: StudyPack.Walk.Step) -> some View {
        let on = i == step
        let record = s.record == true
        return Button { go(i, w) } label: {
            HStack(alignment: .top, spacing: 10) {
                Text(record ? "记" : "\(i + 1)").font(Fonts.num(13, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(on ? Ink.card : accent)
                    .frame(width: 24, height: 24).background(on ? accent : accent.opacity(0.1), in: Circle())
                VStack(alignment: .leading, spacing: 4) {
                    Text("「" + s.quote + "」").font(Fonts.song(16, bold: on, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                    if on || wide {
                        Text(record ? "原书所记其人生平——照录\u{FF0C}非本站判断。" : (s.say ?? "")).font(Fonts.sys(14, grow: Fonts.growGrid)).lineSpacing(3)
                            .foregroundStyle(record ? Ink.faint : Ink.soft).fixedSize(horizontal: false, vertical: true)
                    }
                    if on, let f = s.focus, !f.isEmpty {
                        HStack(spacing: 4) {
                            Text("盘上亮").font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                            ForEach(f, id: \.self) { c in Text(c).font(Fonts.song(14, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(c)) }
                        }
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 8).padding(.vertical, 6)
            .background(on ? accent.opacity(0.07) : .clear, in: RoundedRectangle(cornerRadius: 10))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .opacity(on ? 1 : 0.72)
        .accessibilityLabel("第 \(i + 1) 步" + FW.comma + s.quote)
        .accessibilityValue(on ? "当前" : "")
    }

    #if DEBUG
    /// 截图用:DESK_PILLAR_LIT=<词> 开盘后亮这个词(同点了评语里的这个词;关系词如「巳酉丑金局」画出那条关系)·
    /// DESK_PILLAR_CELL=g1 / z3 / c0.1 开盘后出这一格的说明 · DESK_PILLAR_YUN=<k> 开盘即选第 k 步大运 ·
    /// DESK_PILLAR_LAYERS=shishen,canggan,changsheng,nayin,kong,lines 开哪几层 ·
    /// DESK_PILLAR_WALK=<步> 开盘即进走读并停在第几步(0 起;-1 = 末步)· DESK_PILLAR_WALK_AUTO=<秒> 走读自动逐步往下。
    private func debugOpen(_ pc: PillarCase, _ quotes: [PillarQuote], walk: StudyPack.Walk?) {
        let env = ProcessInfo.processInfo.environment
        if let t = env["DESK_PILLAR_LIT"], !t.isEmpty {
            for (qi, q) in quotes.enumerated() {
                let m = marks(pc, q)
                if let k = m.phrases.firstIndex(where: { $0.text == t || $0.text.hasPrefix(t) }) {
                    let ph = m.phrases[k], placed = PillarPhrases.place(ph, in: pc.chart)
                    pick = Pick(quote: qi, token: k, phrase: true)
                    lit = PillarBoard.Lit(rels: placed.rels, cells: placed.cells, note: placed.missing.isEmpty ? nil : BoardText.missingNote(ph.text, placed.missing))
                    break
                }
                if let k = m.tokens.firstIndex(where: { $0.term == t }) {
                    pick = Pick(quote: qi, token: k, phrase: false); lit = PillarBoard.Lit(cells: m.tokens[k].cells); break
                }
            }
        }
        if let w = walk, let v = env["DESK_PILLAR_WALK"].flatMap(Int.init) {
            walking = true
            step = v < 0 ? w.steps.count - 1 : min(v, w.steps.count - 1)
            if let sec = env["DESK_PILLAR_WALK_AUTO"].flatMap(Double.init) {
                Task { @MainActor in
                    while step < w.steps.count - 1 {
                        try? await Task.sleep(nanoseconds: UInt64(sec * 1_000_000_000))
                        go(step + 1, w)
                        print("[walk] \(w.id) 第 \(step + 1) / \(w.steps.count) 步")
                    }
                    print("[walk] \(w.id) 到底")
                }
            }
        }
    }
    static func debugCell() -> PillarCell? {
        guard let v = ProcessInfo.processInfo.environment["DESK_PILLAR_CELL"], let k = v.first else { return nil }
        let n = v.dropFirst().split(separator: ".").compactMap { Int($0) }
        switch (k, n.count) {
        case ("g", 1): return .gan(n[0])
        case ("z", 1): return .zhi(n[0])
        case ("c", 2): return .cang(n[0], n[1])
        default: return nil
        }
    }
    static func debugLayers() -> Set<PillarBoard.Layer>? {
        guard let v = ProcessInfo.processInfo.environment["DESK_PILLAR_LAYERS"], !v.isEmpty else { return nil }
        return Set(v.split(separator: ",").compactMap { PillarBoard.Layer(rawValue: String($0)) })
    }
    #endif
}
