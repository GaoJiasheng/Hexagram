import SwiftUI
import UIKit

// 观数组第 5 批收尾:《紫微斗数全书》十二宫安星(规格 docs/desk-mingli-interactive-design.md §5 紫微一行;引擎 Model/ZiweiRules.swift)。
// 与网站 /mingli/ziwei/anxing 同一份规则表与引擎口径:十二宫盘(4×4 外圈,中宫放输入与摘要)、一步一步安(每步亮宫 + 白话 + 原文分句,
// 通行法四步标「底本未载 · 通行安法」)、点宫看各星由哪条规则安来、公历换算(Calendar(.chinese),正月初一换年,23 点后算次日给开关)。
// 铁律「研习不断命」:盘上只有星名、宫名、干支、长生博士与限的岁数;原书紧跟歌诀的论断一概不搬上来。输入只在内存里,不存、不传。

enum ZiweiText {
    static let monthNames = QiliRules.monthNames
    static func dayName(_ d: Int) -> String {
        let n = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"]
        if d <= 10 { return "初" + n[d] }
        if d < 20 { return "十" + n[d - 10] }
        if d == 20 { return "二十" }
        if d < 30 { return "廿" + n[d - 20] }
        return "三十"
    }
    /// 时辰与钟点:「子时 23–01」
    static func hourSpan(_ i: Int) -> String {
        String(format: "%@时 %02d\u{2013}%02d", ZiweiRules.zhi[i], (i * 2 + 23) % 24, i * 2 + 1)
    }
    /// 引擎的白话用的是半角标点(与站内逐字一致,对拍要用);显示时换成全角。
    static func display(_ s: String) -> String {
        s.replacingOccurrences(of: ",", with: FW.comma).replacingOccurrences(of: ":", with: FW.colon).replacingOccurrences(of: ";", with: FW.semi)
    }
    static let note = "照卷二《安身命例》的安星诀，一步一步把星安进十二宫：先定命宫、身宫，排十二宫与宫干，由命宫纳音定五行局，按局与生日安紫微，再安紫微、天府两系，然后依时、月、日、年安诸星，末了四化、长生、博士与大小限。默认是书里自举的例子——甲年正月初一子时生。只安星，不论命。"
    static let entryLine = "书里自举之例：甲年正月初一子时生，命在寅、火局、紫微在酉。一步一句原文，安到大小限为止。"
    static let privacy = "填的日子只在这一页里，不保存、不上传。"
    static let solarNote = "年以农历正月初一换年（不是立春）；闰月照书按下一个月起。夜里 23 点到 24 点出生，日算当天还是次日，说法本不统一，这里给开关、不替你拍板。按北京时间的历日换算，未按出生地经度校正钟表时间。"
    static let tongxingHead = "底本文字里没有的四步"
    static let tongxingNote = "下面四步在底本（维基文库录文）的文字里找不到现成的话，取通行安法，回放里标「底本未载 · 通行安法」，不当作书里写的。按局安紫微、安天府两步，原书另有图（起紫微诸局图、安天府图），录文是字符画，未收。"
    static let diffHead = "照本书、与今人排法不同处"
    static let notCoveredHead = "这里不排"
    static let tail = "安好之后各星「怎么看」，书里另有几十章，请去读书——这里只到安好为止。"
    static let noQuote = "底本的文字里没有这一步的安法。"
    static let detailHint = "点一宫，看这一宫的每颗星由哪条规则安来。"
    static let introLabel = "怎么安"
    static let zaLabel = "杂星"
    static let tabenLabel = "魁钺从他本"
    /// 件里写死的字(单测扫断语字样)。
    static let fixedLines: [String] = [note, entryLine, privacy, solarNote, tongxingHead, tongxingNote, diffHead, notCoveredHead, tail, noQuote, detailHint, "十二宫安星", "一步一步安", "公历换算", "三十八步一览", introLabel, zaLabel, tabenLabel]

    /// 魁钺那一步现用哪种读法(异文开关):用了他本的年干给他本那句与本书那句;开着他本但这一年两本相同、或照本书时也各说一句。
    static func readingLine(_ s: ZiweiRules.Step, table t: ZiweiRules.Table, taben: Bool) -> String? {
        guard let r = t.rule(s.ruleId), let v = r.variants?.first else { return nil }
        let book = s.qk.flatMap { r.quotes?[$0]?.kw }
        if let id = s.variant, let vv = r.variants?.first(where: { $0.id == id }), let line = s.qk.flatMap({ vv.lines[$0] }) {
            return "现用" + vv.label + "：「" + line + "」" + (book.map { "（本书作「" + $0 + "」）" } ?? "") + FW.semi + vv.what + "。"
        }
        if taben { return "现用" + v.label + "：这一年" + v.label + "与本书同句" + (book.map { "「" + $0 + "」" } ?? "") + "。" }
        // 他本各句按本书歌诀里的先后排(与网站同序)
        let pos = { (k: String) in r.quotes?[k].flatMap { q in r.kw?.range(of: q.kw).map { r.kw!.distance(from: r.kw!.startIndex, to: $0.lowerBound) } } ?? 99 }
        let lines = v.lines.sorted { pos($0.key) < pos($1.key) }.map { "「" + $0.value + "」" }.joined()
        return "现照本书（「" + tabenLabel + "」已关）。" + v.label + "有异：" + lines + "，打开即换回。"
    }

    /// 回放还没到「按局安紫微」时外圈是空的:中宫里说一句前几步在定什么、第几步起才往宫里安星;到了就不说(nil)。
    static func emptyHint(_ t: ZiweiRules.Table, upto: Int) -> String? {
        guard let zi = t.index("ziwei"), upto < zi else { return nil }
        return "前 \(zi) 步定命身、宫名、宫干与五行局" + FW.comma + "第 \(zi + 1) 步起才往宫里安星。"
    }

    /// 盘下开关底下一句:盘现照哪种读法、另一种是什么(与网站盘下那句同义)。
    static func tabenNote(_ t: ZiweiRules.Table, on: Bool) -> String? {
        guard let r = t.rule("kuiyue"), let v = r.variants?.first else { return nil }
        let pos = { (k: String) in r.quotes?[k].flatMap { q in r.kw?.range(of: q.kw).map { r.kw!.distance(from: r.kw!.startIndex, to: $0.lowerBound) } } ?? 99 }
        let keys = v.lines.keys.sorted { pos($0) < pos($1) }
        let ta = keys.map { "「" + v.lines[$0]! + "」" }.joined()
        let book = keys.compactMap { r.quotes?[$0]?.kw }.map { "「" + $0 + "」" }.joined()
        if on { return "天魁天钺" + (v.defaultOn == true ? "默认" : "现") + "按通行的" + v.label + "歌诀" + ta + "；本书原句" + book + "照录在步卡上，关掉即照本书安。" }
        return "天魁天钺现照本书" + book + "；" + v.label + "作" + ta + "，打开即按" + v.label + "安。"
    }

    /// 一宫读屏念的:「寅宫 命宫，紫微、天府……」
    static func palaceSpoken(_ p: ZiweiRules.Palace, chart: ZiweiRules.Chart, upto: Int? = nil) -> String {
        let shown = { (id: String) in upto.map { u in (chart.step(id) ?? 99) <= u } ?? true }
        var s = p.zhi + "宫"
        if shown("gong12") { s += " " + p.name }
        if p.isShen && shown("shen") { s += "，身宫" }
        let stars = p.stars.filter { shown($0.rule) }.map { $0.name + ($0.hua.map { h in shown("sihua") ? "化" + h : "" } ?? "") }
        return s + FW.comma + (stars.isEmpty ? "尚无星" : stars.joined(separator: FW.dun))
    }
    /// 中宫摘要的一行(读屏、单测用)。
    static func summary(_ c: ZiweiRules.Chart) -> String {
        "\(c.input.yearGZ)年\(c.yinyangName)" + FW.comma + "命在\(c.mingGong)、身在\(c.shenGong)" + FW.comma + "\(c.ju.name)（\(c.ju.nayin)）" + FW.comma + "命主\(c.mingzhu)、身主\(c.shenzhu)"
    }
}

// MARK: 盘

/// 十二宫盘 + 中宫 + 回放 + 宫的来历 + 公历换算 + 说明。focus:一打开回放停在哪条规则(阅读页「安星」签带来的 ruleId)。
struct ZiweiBoard: View {
    let pack: BookPack?
    let accent: Color
    var focus: String? = nil
    /// 整页(表单里):自带滚动、题与「怎么安 ›」,手机上回放条钉在底边
    var page: Bool = false
    var open: (StudyPack.Loc) -> Void

    @State private var input = ZiweiRules.Input.bookExample
    @State private var cur: Int?
    @State private var sel: String?
    @State private var editing = false
    @State private var playing = false
    @State private var solarOpen = false
    @State private var listOpen = false
    @State private var solarDate = ZiweiBoard.defaultDate
    @State private var nextDay = true
    @State private var convText: String?
    /// 杂星一层:手机默认收(格里只出「杂 N」),iPad 默认摊开;回放到安杂星的那一步,这一步安的照样亮出来
    @State private var zaOn = UIDevice.current.userInterfaceIdiom == .pad
    /// 魁钺取他本(规则表 kuiyue.variants);默认开不开看该组 defaultOn(owner 2026-12-14 定默认开),关掉即照本书
    @State private var taben = ZiweiRules.table?.rule("kuiyue")?.variants?.first?.defaultOn ?? false
    @State private var introOpen = false
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    @Environment(\.horizontalSizeClass) private var hsc
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }
    private var table: ZiweiRules.Table? { ZiweiRules.table }

    static let defaultDate: Date = {
        var c = DateComponents(); c.year = 1984; c.month = 2; c.day = 2; c.hour = 0; c.minute = 30
        var g = Calendar(identifier: .gregorian); g.timeZone = TimeZone(identifier: "Asia/Shanghai") ?? .current
        return g.date(from: c) ?? Date()
    }()

    private var isPhone: Bool { UIDevice.current.userInterfaceIdiom == .phone }
    private var pinBar: Bool { page && isPhone }

    init(pack: BookPack?, accent: Color, focus: String? = nil, page: Bool = false, open: @escaping (StudyPack.Loc) -> Void) {
        self.pack = pack; self.accent = accent; self.focus = focus; self.page = page; self.open = open
        let start = focus.flatMap { f in ZiweiRules.table?.index(f) }
        _cur = State(initialValue: start)
        #if DEBUG
        let env = ProcessInfo.processInfo.environment
        if let s = env["DESK_ZIWEI_IN"], let i = Self.parseInput(s) { _input = State(initialValue: i) }
        if let n = env["DESK_ZIWEI_STEP"].flatMap(Int.init) { _cur = State(initialValue: n < 0 ? nil : n) }
        if let z = env["DESK_ZIWEI_SEL"], GanzhiRules.isZhi(z) { _sel = State(initialValue: z) }
        if env["DESK_ZIWEI_SOLAR"] == "1" { _solarOpen = State(initialValue: true) }
        if env["DESK_ZIWEI_EDIT"] == "1" { _editing = State(initialValue: true) }
        if env["DESK_ZIWEI_LIST"] == "1" { _listOpen = State(initialValue: true) }
        // DESK_ZIWEI_ZA=0|1 杂星一层;DESK_ZIWEI_TABEN=0|1 魁钺从他本;DESK_ZIWEI_INTRO=1 展开「怎么安」
        if let za = env["DESK_ZIWEI_ZA"] { _zaOn = State(initialValue: za == "1") }
        if let ty = env["DESK_ZIWEI_TABEN"] { _taben = State(initialValue: ty == "1") }
        if env["DESK_ZIWEI_INTRO"] == "1" { _introOpen = State(initialValue: true) }
        #endif
    }
    /// 调试:「丁丑|8|0|23|寅|女」→ 输入。
    static func parseInput(_ s: String) -> ZiweiRules.Input? {
        let p = s.split(separator: "|").map(String.init)
        guard p.count == 6, p[0].count == 2, let m = Int(p[1]), let d = Int(p[3]), let h = GanzhiRules.zhiIndex(p[4]) else { return nil }
        return ZiweiRules.Input(yearGan: String(p[0].prefix(1)), yearZhi: String(p[0].suffix(1)), month: m, leap: p[2] == "1", day: d, hour: h, gender: p[5])
    }

    private var variants: [String: ZiweiRules.Table.Variant] {
        guard taben, let v = table?.rule("kuiyue")?.variants?.first else { return [:] }
        return ["kuiyue": v]
    }
    private var chart: ZiweiRules.Chart? { ZiweiRules.anxing(input, variants: variants) }

    var body: some View {
        if let c = chart, let t = table {
            if page { pageBody(c, t) } else { content(c, t, inlineBar: true) }
        } else {
            Text("规则表没有随 App 带上。").font(Fonts.sys(14)).foregroundStyle(Ink.soft)
        }
    }

    /// 整页:题 + 「怎么安 ›」(一行,点开才是整段交代)+ 盘;手机上回放条钉在底边,盘上下滚它不动。
    private func pageBody(_ c: ZiweiRules.Chart, _ t: ZiweiRules.Table) -> some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text(MingliForm.ziwei.title).font(Fonts.song(24, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    intro
                    content(c, t, inlineBar: !pinBar)
                    KitFoot().id("formEnd")
                }
                .frame(maxWidth: 820, alignment: .leading)
                .padding(.horizontal, isPhone ? 14 : 20).padding(.top, isPhone ? 16 : 22).padding(.bottom, 22)
                .frame(maxWidth: .infinity)
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if pinBar {
                    replayBar(n: c.steps.count, pinned: true)
                        .padding(.horizontal, 14).padding(.top, 8).padding(.bottom, 4)
                        .frame(maxWidth: .infinity)
                        .background(alignment: .top) {
                            Ink.paper.overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }.ignoresSafeArea(edges: .bottom)
                        }
                }
            }
            #if DEBUG
            // 调试:DESK_FORM_AT=end 一打开滚到底(截图看说明用);=card 滚到回放那一步的卡
            .task {
                let at = ProcessInfo.processInfo.environment["DESK_FORM_AT"]
                guard at == "end" || at == "card" else { return }
                try? await Task.sleep(nanoseconds: 1_200_000_000)
                if at == "card", let i = cur { proxy.scrollTo(i, anchor: .center) } else { proxy.scrollTo("formEnd", anchor: .bottom) }
            }
            #endif
        }
    }

    private var intro: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                withAnimation(KitMotion.fade(0.2)) { introOpen.toggle() }
            } label: {
                HStack(spacing: 3) {
                    Text(ZiweiText.introLabel).font(Fonts.sys(14, weight: .semibold))
                    Image(systemName: "chevron.right").font(.system(size: 10.5, weight: .bold))
                        .rotationEffect(.degrees(introOpen ? 90 : 0)).accessibilityHidden(true)
                }
                .foregroundStyle(accent).frame(minHeight: 32).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(introOpen ? "已展开" : "已收起")
            .accessibilityHint("展开安星次第的交代")
            if introOpen {
                Text(ZiweiText.note).font(Fonts.sys(14)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
                    .transition(.opacity)
            }
        }
    }

    private func content(_ c: ZiweiRules.Chart, _ t: ZiweiRules.Table, inlineBar: Bool) -> some View {
        let n = c.steps.count
        let upto = cur ?? n - 1
        let step = cur.flatMap { c.steps[safe: $0] }
        return VStack(alignment: .leading, spacing: 16) {
            ZiweiGrid(chart: c, table: t, upto: upto, step: step, sel: sel, accent: accent, wide: hsc == .regular, reduce: reduce, zaOn: zaOn,
                      tap: { z in
                          UIImpactFeedbackGenerator(style: .light).impactOccurred()
                          withAnimation(KitMotion.fade(0.2)) { sel = sel == z ? nil : z }
                      }) {
                center(c, t, step: step, n: n)
            }
            layerRow
            if inlineBar { replayBar(n: n) }
            if let step, let i = cur { ZiweiStepCard(step: step, index: i, total: n, table: t, pack: pack, accent: accent, taben: taben, open: open).id(i).transition(.opacity) }
            if let z = sel, let p = c.palace(z) { palaceDetail(p, c, t) } else {
                Text(ZiweiText.detailHint).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            stepList(c, t)
            solarPanel
            notes(t)
        }
        .animation(KitMotion.anim(reduce, 0.35), value: cur)
        .task(id: playing) {
            guard playing else { return }
            while playing {
                try? await Task.sleep(nanoseconds: KitMotion.stepNanos(1.4))
                if Task.isCancelled || !playing { return }
                let next = (cur ?? -1) + 1
                if next >= n { playing = false; return }
                withAnimation(KitMotion.anim(reduce, 0.35)) { cur = next }
            }
        }
    }

    // MARK: 层开关

    /// 盘下一行:杂星一层、魁钺读法(照本书 / 他本)。字大放不下一行就上下两行。
    private var layerRow: some View {
        let za = KitSwitch(label: ZiweiText.zaLabel, isOn: Binding(get: { zaOn }, set: { v in
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { zaOn = v }
        }), accent: accent)
        let ty = KitSwitch(label: ZiweiText.tabenLabel, isOn: Binding(get: { taben }, set: { v in
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.25)) { taben = v }
        }), accent: accent)
        return VStack(alignment: .leading, spacing: 2) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 18) { za.fixedSize(); ty.fixedSize(); Spacer(minLength: 0) }
                VStack(alignment: .leading, spacing: 0) { za; ty }
            }
            if let t = table, let line = ZiweiText.tabenNote(t, on: taben) {
                Text(line).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineSpacing(2)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    // MARK: 中宫

    /// 中宫只占当中两行两列的地方,不撑高盘;放不下就在自己那块里滚。
    private func center(_ c: ZiweiRules.Chart, _ t: ZiweiRules.Table, step: ZiweiRules.Step?, n: Int) -> some View {
        ViewThatFits(in: .vertical) {
            centerBody(c, t, step: step, n: n)
            ScrollView(.vertical, showsIndicators: true) { centerBody(c, t, step: step, n: n) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    @ViewBuilder private func centerBody(_ c: ZiweiRules.Chart, _ t: ZiweiRules.Table, step: ZiweiRules.Step?, n: Int) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let step, let i = cur, !editing {
                miniStep(step, i: i, n: n, t: t)
            } else {
                inputs
                if cur != nil {
                    Button { withAnimation(KitMotion.fade(0.2)) { editing = false } } label: {
                        Text("改好了，接着回放").font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent).frame(minHeight: 30)
                    }.buttonStyle(.plain)
                }
            }
            summary(c, upto: cur ?? n - 1).padding(.top, 2)
            // 回放头几步外圈还没有星:中宫下半说一句为什么空着(安紫微那一步起不再出)
            if !editing, let u = cur, let line = ZiweiText.emptyHint(t, upto: u) {
                Text(line).font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineSpacing(2)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 6)
                    .overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5) }
            }
        }
        .padding(8)
        .frame(maxWidth: .infinity, alignment: .topLeading)
    }

    private func miniStep(_ s: ZiweiRules.Step, i: Int, n: Int, t: ZiweiRules.Table) -> some View {
        let r = t.rule(s.ruleId)
        let tx = r?.isTongxing == true
        return VStack(alignment: .leading, spacing: 4) {
            Text("第 \(i + 1) / \(n) 步 \u{B7} " + t.tag(for: s, brief: true)).font(Fonts.sys(10.5, weight: .semibold, grow: Fonts.growGrid))
                .foregroundStyle(tx ? Color(UIColor.inkWarn) : accent).lineLimit(2).fixedSize(horizontal: false, vertical: true)
            Text(r?.name ?? "").font(Fonts.song(16, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
            Text(ZiweiText.display(s.result)).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineSpacing(2)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 6) {
                smallButton("chevron.left", "上一步", enabled: i > 0) { go(i - 1) }
                smallButton("chevron.right", "下一步", enabled: i < n - 1, prominent: true) { go(i + 1) }
                Button { withAnimation(KitMotion.fade(0.2)) { editing = true; playing = false } } label: {
                    Text("改日子").font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent).frame(minWidth: 40, minHeight: 32)
                }.buttonStyle(.plain)
            }
        }
        .accessibilityElement(children: .contain)
    }

    private func smallButton(_ sym: String, _ label: String, enabled: Bool, prominent: Bool = false, _ act: @escaping () -> Void) -> some View {
        Button(action: act) {
            Image(systemName: sym).font(.system(size: 12, weight: .bold))
                .foregroundStyle(prominent && enabled ? Color.white : (enabled ? accent : Ink.faint))
                .frame(width: 34, height: 32)
                .background(prominent && enabled ? accent : accent.opacity(enabled ? 0.1 : 0.04), in: RoundedRectangle(cornerRadius: 8))
        }
        .buttonStyle(.plain).disabled(!enabled).accessibilityLabel(label)
    }

    private var inputs: some View {
        let cols = [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)]
        return LazyVGrid(columns: cols, alignment: .leading, spacing: 6) {
            yearMenu
            monthMenu
            dayMenu
            hourMenu
            ZiweiMiniSwitch(label: "闰月", isOn: Binding(get: { input.leap }, set: { v in set { $0.leap = v } }), accent: accent)
            genderPicker
        }
    }
    private func yearButton(_ gz: String) -> some View {
        let g = String(gz.prefix(1)), z = String(gz.suffix(1))
        return Button(gz + "年") { set { $0.yearGan = g; $0.yearZhi = z } }
    }
    private func xunName(_ x: Int) -> String { "甲" + ZiweiRules.zhi[(12 - 2 * x) % 12] + "旬" }
    private var yearMenu: some View {
        Menu {
            ForEach(0..<6, id: \.self) { x in
                Section(xunName(x)) {
                    ForEach(0..<10, id: \.self) { k in yearButton(ZiweiRules.jiazi[x * 10 + k]) }
                }
            }
        } label: { menuLabel(input.yearGZ + "年") }
        .accessibilityLabel("生年" + FW.comma + input.yearGZ)
    }
    private var monthText: String { (input.leap ? "闰" : "") + ZiweiText.monthNames[input.month - 1] }
    private var monthMenu: some View {
        Menu {
            ForEach(1...12, id: \.self) { m in Button(ZiweiText.monthNames[m - 1]) { set { $0.month = m } } }
        } label: { menuLabel(monthText) }
        .accessibilityLabel("生月" + FW.comma + monthText)
    }
    private var dayMenu: some View {
        Menu {
            ForEach(1...30, id: \.self) { d in Button(ZiweiText.dayName(d)) { set { $0.day = d } } }
        } label: { menuLabel(ZiweiText.dayName(input.day)) }
        .accessibilityLabel("生日" + FW.comma + ZiweiText.dayName(input.day))
    }
    private var hourMenu: some View {
        Menu {
            ForEach(0..<12, id: \.self) { h in Button(ZiweiText.hourSpan(h)) { set { $0.hour = h } } }
        } label: { menuLabel(ZiweiRules.zhi[input.hour] + "时") }
        .accessibilityLabel("生时" + FW.comma + ZiweiText.hourSpan(input.hour))
    }
    private func genderButton(_ g: String) -> some View {
        let on = input.gender == g
        return Button { set { $0.gender = g } } label: {
            Text(g).font(Fonts.sys(13, weight: on ? .semibold : .regular, grow: Fonts.growGrid))
                .foregroundStyle(on ? Color.white : Ink.soft)
                .frame(maxWidth: .infinity, minHeight: 30)
                .background(on ? accent : Color.clear, in: RoundedRectangle(cornerRadius: 7))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("性别" + FW.comma + g).accessibilityValue(on ? "已选" : "")
    }
    private var genderPicker: some View {
        HStack(spacing: 0) { genderButton("男"); genderButton("女") }
            .padding(2)
            .background(Ink.paper.opacity(0.8), in: RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(Ink.line, lineWidth: 0.5))
    }

    private func menuLabel(_ t: String) -> some View {
        HStack(spacing: 3) {
            Text(t).font(Fonts.song(14, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.7)
            Image(systemName: "chevron.up.chevron.down").font(.system(size: 8, weight: .bold)).foregroundStyle(accent).accessibilityHidden(true)
        }
        .padding(.horizontal, 6)
        .frame(maxWidth: .infinity, minHeight: 32)
        .background(Ink.paper.opacity(0.8), in: RoundedRectangle(cornerRadius: 9))
        .overlay(RoundedRectangle(cornerRadius: 9).stroke(Ink.line, lineWidth: 0.5))
        .contentShape(Rectangle())
    }

    private func summary(_ c: ZiweiRules.Chart, upto: Int) -> some View {
        let shown = { (id: String) in (c.step(id) ?? 99) <= upto }
        var rows: [(String, String)] = [("年", c.input.yearGZ + "年 \u{B7} " + c.yinyangName + (c.input.leap ? " \u{B7} 闰\(c.input.month)月按\(c.month)月" : ""))]
        if shown("ming") { rows.append(("命", c.mingGong + "宫" + (shown("shen") ? " \u{B7} 身在" + c.shenGong : ""))) }
        if shown("ju") { rows.append(("局", c.ju.name + "（" + c.ju.nayin + "）")) }
        if shown("mingzhu") { rows.append(("主", "命主" + c.mingzhu + (shown("shenzhu") ? " \u{B7} 身主" + c.shenzhu : ""))) }
        return VStack(alignment: .leading, spacing: 3) {
            ForEach(rows, id: \.0) { k, v in
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text(k).font(Fonts.sys(10.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                    Text(v).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(rows.map { $0.0 + FW.colon + $0.1 }.joined(separator: FW.semi))
    }

    /// 改日子:回放中改了,盘整个变了,回到第一步(看全盘则仍看全盘)。
    private func set(_ f: (inout ZiweiRules.Input) -> Void) {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        var x = input
        f(&x)
        guard ZiweiRules.anxing(x) != nil else { return }
        withAnimation(KitMotion.fade(0.25)) {
            input = x
            convText = nil
            if cur != nil { cur = 0 }
        }
    }
    private func go(_ i: Int) {
        guard let c = chart else { return }
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        playing = false
        cur = max(0, min(c.steps.count - 1, i))
    }
    private func goRule(_ id: String) {
        guard let i = chart?.step(id) else { return }
        go(i)
        editing = false
    }

    // MARK: 回放条

    /// pinned:钉在底边的那一版(手机整页)——不要「一步一步安」那行题,步数挪到滑条右边。
    private func replayBar(n: Int, pinned: Bool = false) -> some View {
        let count = Text(cur.map { "第 \($0 + 1) / \(n) 步" } ?? "全盘 \u{B7} 共 \(n) 步").font(Fonts.num(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        let slider = Slider(value: Binding(get: { Double(cur ?? n - 1) }, set: { v in playing = false; cur = Int(v.rounded()) }), in: 0...Double(n - 1), step: 1)
            .tint(accent)
            .accessibilityLabel("跳到第几步")
            .accessibilityValue("第 \((cur ?? n - 1) + 1) 步")
        return VStack(alignment: .leading, spacing: pinned ? 4 : 8) {
            if !pinned {
                HStack(spacing: 8) {
                    Text("一步一步安").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1.5).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                    Spacer()
                    count
                }
            }
            HStack(spacing: 8) {
                barButton("从头", sym: "backward.end", enabled: true) { go(0) }
                barButton("上一步", sym: "chevron.left", enabled: (cur ?? n) > 0) { go((cur ?? n) - 1) }
                Button {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    if playing { playing = false } else {
                        if cur == nil || cur == n - 1 { cur = 0 }
                        editing = false
                        playing = true
                    }
                } label: {
                    Label(playing ? "停" : "自动走", systemImage: playing ? "pause.fill" : "play.fill")
                        .font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(.white)
                        .lineLimit(1).fixedSize()
                        .padding(.horizontal, 12).frame(minHeight: 40)
                        .background(accent, in: Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(playing ? "停下自动回放" : "自动一步一步走")
                barButton("下一步", sym: "chevron.right", enabled: (cur ?? -1) < n - 1) { go((cur ?? -1) + 1) }
                Spacer(minLength: 0)
                Button {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    playing = false; cur = nil; editing = false
                } label: {
                    Text("看全盘").font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(cur == nil ? Ink.faint : accent)
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .padding(.horizontal, 10).frame(minHeight: 40)
                        .background(accent.opacity(cur == nil ? 0.04 : 0.1), in: Capsule())
                }
                .buttonStyle(.plain).disabled(cur == nil)
            }
            if pinned {
                HStack(spacing: 10) { slider; count.lineLimit(1).fixedSize() }
            } else {
                slider
            }
        }
    }

    private func barButton(_ label: String, sym: String, enabled: Bool, _ act: @escaping () -> Void) -> some View {
        Button(action: act) {
            Image(systemName: sym).font(.system(size: 14, weight: .semibold))
                .foregroundStyle(enabled ? accent : Ink.faint)
                .frame(width: 40, height: 40)
                .background(accent.opacity(enabled ? 0.1 : 0.04), in: Circle())
        }
        .buttonStyle(.plain).disabled(!enabled).accessibilityLabel(label)
    }

    // MARK: 点宫看来历

    private func palaceDetail(_ p: ZiweiRules.Palace, _ c: ZiweiRules.Chart, _ t: ZiweiRules.Table) -> some View {
        let stars = p.stars.sorted { (ZiweiRules.kindOrder.firstIndex(of: $0.kind) ?? 9) < (ZiweiRules.kindOrder.firstIndex(of: $1.kind) ?? 9) }
        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(p.gan + p.zhi + " \u{B7} " + p.name + (p.isShen ? "（身宫）" : "")).font(Fonts.song(18, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                    .accessibilityAddTraits(.isHeader)
                Spacer()
                Button { withAnimation(KitMotion.fade(0.2)) { sel = nil } } label: {
                    Image(systemName: "xmark").font(.system(size: 11, weight: .bold)).foregroundStyle(Ink.soft).frame(width: 32, height: 32)
                }.buttonStyle(.plain).accessibilityLabel("收起这一宫")
            }
            Text("这一宫的每颗星由哪条规则安来——点规则名，回放到那一步。").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
            ForEach(stars, id: \.self) { s in
                detailRow {
                    ZiweiStarTag(star: s, showHua: true, isNew: false, accent: accent, size: 14, mainSize: 15)
                } links: {
                    if s.rule == "huoling-shi" { ruleLink("huoling-qi", t) }
                    ruleLink(s.rule, t)
                    if let h = s.hua { ruleLink("sihua", t, label: (t.rule("sihua")?.name ?? "") + " \u{B7} 化" + h) }
                    if t.rule(s.rule)?.isTongxing == true { tongxingTag }
                    if let vid = c.steps.first(where: { $0.ruleId == s.rule })?.variant, let v = t.variant(s.rule, vid) { variantTag(v.label) }
                }
            }
            detailRow { kv("宫名 \u{B7} 宫干") } links: { ruleLink("gong12", t); ruleLink("gonggan", t) }
            detailRow { kv(p.changsheng + " \u{B7} " + p.boshi) } links: { ruleLink("changsheng", t); ruleLink("boshi", t) }
            detailRow { kv("大限 \(p.daxian.from)\u{2013}\(p.daxian.to) 岁 \u{B7} 小限 \(p.xiaoxian) 岁起") } links: {
                ruleLink("daxian", t); ruleLink("daxian-sui", t); ruleLink("xiaoxian", t)
            }
        }
        .padding(14)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(accent.opacity(0.3), lineWidth: 0.8))
        .transition(.opacity)
    }

    private func detailRow<A: View, B: View>(@ViewBuilder _ head: () -> A, @ViewBuilder links: () -> B) -> some View {
        ChipFlow(spacing: 6) {
            head()
            links()
        }
    }
    private func kv(_ s: String) -> some View {
        Text(s).font(Fonts.sys(13.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.text).frame(minHeight: 32)
    }
    private func variantTag(_ label: String) -> some View {
        Text(label).font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
            .padding(.horizontal, 6).frame(minHeight: 22)
            .background(accent.opacity(0.1), in: Capsule())
            .padding(.vertical, 5)
            .accessibilityLabel("这颗星照" + label + "安")
    }
    private var tongxingTag: some View {
        Text("通行法").font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Color(UIColor.inkWarn))
            .padding(.horizontal, 6).frame(minHeight: 22)
            .background(Color(UIColor.inkWarn).opacity(0.1), in: Capsule())
            .padding(.vertical, 5)
    }
    private func ruleLink(_ id: String, _ t: ZiweiRules.Table, label: String? = nil) -> some View {
        Button { goRule(id) } label: {
            HStack(spacing: 2) {
                Text(label ?? t.rule(id)?.name ?? id).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid))
                Image(systemName: "chevron.right").font(.system(size: 8.5, weight: .bold)).accessibilityHidden(true)
            }
            .foregroundStyle(accent)
            .padding(.horizontal, 9).frame(minHeight: 32)
            .background(accent.opacity(0.08), in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityHint("回放到这一步")
    }

    // MARK: 三十八步一览

    private func stepList(_ c: ZiweiRules.Chart, _ t: ZiweiRules.Table) -> some View {
        DisclosureGroup(isExpanded: $listOpen) {
            VStack(alignment: .leading, spacing: 2) {
                ForEach(Array(c.steps.enumerated()), id: \.offset) { i, s in
                    let r = t.rule(s.ruleId)
                    Button { go(i) } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text("\(i + 1)").font(Fonts.num(11.5, grow: Fonts.growGrid)).foregroundStyle(i == cur ? accent : Ink.faint).frame(width: 22, alignment: .trailing)
                            Text(r?.name ?? s.ruleId).font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                            Text(ZiweiText.display(s.result)).font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 0)
                            if r?.isTongxing == true { tongxingTag.padding(.vertical, -5) }
                        }
                        .padding(.vertical, 7).padding(.horizontal, 6)
                        .background(i == cur ? accent.opacity(0.08) : .clear, in: RoundedRectangle(cornerRadius: 8))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityValue(i == cur ? "当前" : "")
                }
            }
            .padding(.top, 6)
        } label: {
            Text("三十八步一览").font(Fonts.sys(14, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
        }
        .tint(accent)
    }

    // MARK: 公历换算

    private var solarPanel: some View {
        DisclosureGroup(isExpanded: $solarOpen) {
            VStack(alignment: .leading, spacing: 10) {
                DatePicker("公历日期与钟点", selection: $solarDate, in: Self.range, displayedComponents: [.date, .hourAndMinute])
                    .font(Fonts.sys(14, grow: Fonts.growGrid))
                    .environment(\.timeZone, TimeZone(identifier: "Asia/Shanghai") ?? .current)
                    .environment(\.locale, Locale(identifier: "zh_CN"))
                    .tint(accent)
                KitSwitch(label: "23 点后算次日", isOn: $nextDay, accent: accent)
                HStack(spacing: 10) {
                    FormGoButton(title: "换算并填入", accent: accent, prominent: true) { convert() }
                    if let convText { Text(convText).font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true) }
                }
                Text(ZiweiText.solarNote).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
                Text(ZiweiText.privacy).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            .padding(.top, 6)
        } label: {
            Text("从公历换算").font(Fonts.sys(14, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
        }
        .tint(accent)
    }
    static let range: ClosedRange<Date> = {
        var g = Calendar(identifier: .gregorian); g.timeZone = TimeZone(identifier: "Asia/Shanghai") ?? .current
        let a = g.date(from: DateComponents(year: 1901, month: 2, day: 19)) ?? .distantPast
        let b = g.date(from: DateComponents(year: 2099, month: 12, day: 31, hour: 23, minute: 59)) ?? .distantFuture
        return a...b
    }()
    private func convert() {
        var g = Calendar(identifier: .gregorian); g.timeZone = TimeZone(identifier: "Asia/Shanghai") ?? .current
        let d = g.dateComponents([.year, .month, .day, .hour], from: solarDate)
        guard let y = d.year, let m = d.month, let dd = d.day, let h = d.hour,
              let l = ZiweiRules.lunar(year: y, month: m, day: dd, clockHour: h, lateZiNextDay: nextDay) else { convText = "这一天换不出来。"; return }
        set { $0.yearGan = l.yearGan; $0.yearZhi = l.yearZhi; $0.month = l.month; $0.leap = l.leap; $0.day = l.day; $0.hour = l.hour }
        convText = "已填入：农历\(l.yearGan)\(l.yearZhi)年" + (l.leap ? "闰" : "") + ZiweiText.monthNames[l.month - 1] + ZiweiText.dayName(l.day) + " " + ZiweiRules.zhi[l.hour] + "时" + (l.nextDay ? "（23 点后按次日）" : "")
        if UIAccessibility.isVoiceOverRunning, let s = convText { UIAccessibility.post(notification: .announcement, argument: s) }
    }

    // MARK: 说明

    private func notes(_ t: ZiweiRules.Table) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            noteHead(ZiweiText.tongxingHead)
            Text(ZiweiText.tongxingNote).font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
            ForEach(t.rules.filter(\.isTongxing), id: \.id) { r in noteRow(r, text: r.what + "。" + (r.note ?? "")) }
            noteHead(ZiweiText.diffHead)
            ForEach(["kuiyue", "sihua", "changsheng", "daxian"].compactMap { t.rule($0) }, id: \.id) { r in noteRow(r, text: r.note ?? "") }
            noteHead(ZiweiText.notCoveredHead)
            ForEach(t.notCovered, id: \.name) { x in
                (Text(x.name).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                 + Text("——" + x.why).font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft))
                    .fixedSize(horizontal: false, vertical: true)
            }
            Text(ZiweiText.tail).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).fixedSize(horizontal: false, vertical: true)
            FormGoButton(title: "读卷二《安身命例》", accent: accent) { open(StudyPack.Loc(ch: ZiweiRules.chapter, seg: 0, k: nil)) }
        }
    }
    private func noteHead(_ s: String) -> some View {
        Text(s).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1.5).foregroundStyle(accent).padding(.top, 4).accessibilityAddTraits(.isHeader)
    }
    private func noteRow(_ r: ZiweiRules.Table.Rule, text: String) -> some View {
        Button { goRule(r.id) } label: {
            (Text(r.name).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
             + Text(FW.colon + text).font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft))
                .lineSpacing(3).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("回放到这一步")
    }
}

// MARK: 十二宫格

/// 4×4 外圈十二宫(巳午未申在上,寅丑子亥在下,顺时针),中宫占当中 2×2。
struct ZiweiGrid<Center: View>: View {
    let chart: ZiweiRules.Chart
    let table: ZiweiRules.Table
    let upto: Int
    let step: ZiweiRules.Step?
    let sel: String?
    let accent: Color
    let wide: Bool
    let reduce: Bool
    var zaOn: Bool = true
    var tap: (String) -> Void
    @ViewBuilder var center: () -> Center

    static var top: [String] { ["巳", "午", "未", "申"] }
    static var bottom: [String] { ["寅", "丑", "子", "亥"] }

    var body: some View {
        ZiweiBoardLayout(minCell: wide ? 128 : 108) {
            ForEach(ZiweiBoardLayout.order, id: \.self) { cell($0) }
            center()
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .background(Ink.paper.opacity(0.55))
                .overlay(Rectangle().stroke(Ink.line, lineWidth: 0.5))
        }
        .background(Ink.card)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.8))
        .frame(maxWidth: wide ? 760 : .infinity)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("十二宫盘")
    }

    @ViewBuilder private func cell(_ z: String) -> some View {
        if let p = chart.palace(z) {
            let touched = step?.touched.contains(z) == true
            let isSel = sel == z
            Button { tap(z) } label: {
                ZiweiCell(p: p, chart: chart, upto: upto, step: step, accent: accent, wide: wide, reduce: reduce, zaOn: zaOn)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .background(touched ? accent.opacity(0.13) : Color.clear)
                    .overlay(Rectangle().stroke(Ink.line, lineWidth: 0.5))
                    .overlay(RoundedRectangle(cornerRadius: 3).stroke(isSel ? accent : (touched ? accent.opacity(0.7) : .clear), lineWidth: isSel ? 2.2 : 1.4).padding(1))
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(ZiweiText.palaceSpoken(p, chart: chart, upto: upto))
            .accessibilityValue((isSel ? "已选" : "") + (touched ? (isSel ? FW.comma : "") + "这一步动到" : ""))
            .accessibilityHint("看这一宫的星由哪条规则安来")
        }
    }
}

/// 盘的摆法:宽四等分;外圈四行一样高——取十二宫里要得最高的那一宫(至少 minCell);中宫占当中两行两列,
/// 只在这块地方里摆(放不下自己滚,见 ZiweiBoard.center),不再撑高当中两行。子视图次序:十二宫照 order,末一个是中宫。
struct ZiweiBoardLayout: Layout {
    var minCell: CGFloat
    static let order = ["巳", "午", "未", "申", "辰", "酉", "卯", "戌", "寅", "丑", "子", "亥"]
    /// order 里各宫的 (行, 列)
    static let slot: [(Int, Int)] = [(0, 0), (0, 1), (0, 2), (0, 3), (1, 0), (1, 3), (2, 0), (2, 3), (3, 0), (3, 1), (3, 2), (3, 3)]

    private func rows(_ w: CGFloat, _ subviews: Subviews) -> [CGFloat] {
        var h = minCell
        for s in subviews.prefix(12) { h = max(h, ceil(s.sizeThatFits(ProposedViewSize(width: w, height: nil)).height)) }
        return [CGFloat](repeating: h, count: 4)
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 360
        let h = rows(width / 4, subviews)
        return CGSize(width: width, height: h.reduce(0, +))
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let w = b.width / 4
        let h = rows(w, subviews)
        let y = [b.minY, b.minY + h[0], b.minY + h[0] + h[1], b.minY + h[0] + h[1] + h[2]]
        for (i, s) in subviews.prefix(12).enumerated() {
            let (r, c) = Self.slot[i]
            s.place(at: CGPoint(x: b.minX + w * CGFloat(c), y: y[r]), proposal: ProposedViewSize(width: w, height: h[r]))
        }
        if subviews.count > 12 {
            subviews[12].place(at: CGPoint(x: b.minX + w, y: y[1]), proposal: ProposedViewSize(width: w * 2, height: h[1] + h[2]))
        }
    }
}

/// 一宫:星(按主星 / 辅星 / 煞 / 杂排)、长生博士、大小限、宫名与干支。
struct ZiweiCell: View {
    let p: ZiweiRules.Palace
    let chart: ZiweiRules.Chart
    let upto: Int
    let step: ZiweiRules.Step?
    let accent: Color
    let wide: Bool
    let reduce: Bool
    /// 杂星一层摊不摊开;收着时格里只出「杂 N」,回放到安杂星的那一步,这一步安的照样亮出来
    var zaOn: Bool = true

    private func shown(_ id: String) -> Bool { (chart.step(id) ?? 99) <= upto }

    var body: some View {
        let placed = p.stars.filter { shown($0.rule) }
            .sorted { (ZiweiRules.kindOrder.firstIndex(of: $0.kind) ?? 9) < (ZiweiRules.kindOrder.firstIndex(of: $1.kind) ?? 9) }
        let stars = placed.filter { $0.kind != "杂" || zaOn || step?.ruleId == $0.rule }
        let hiddenZa = placed.count - stars.count
        VStack(alignment: .leading, spacing: 3) {
            ChipFlow(spacing: wide ? 4 : 2) {
                ForEach(stars, id: \.self) { s in
                    ZiweiStarTag(star: s, showHua: shown("sihua"), isNew: step?.ruleId == s.rule || (step?.ruleId == "sihua" && s.hua != nil), accent: accent,
                                 size: wide ? 13.5 : 12, mainSize: wide ? 14.5 : 13.5)
                        .transition(reduce ? .opacity : .scale(scale: 0.5).combined(with: .opacity))
                }
                if hiddenZa > 0 {
                    Text("杂 \(hiddenZa)").font(Fonts.sys(wide ? 11 : 10.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                        .lineLimit(1).fixedSize()
                        .padding(.horizontal, 4).padding(.vertical, 0.5)
                        .background(Ink.line.opacity(0.7), in: Capsule())
                        .accessibilityHidden(true)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Spacer(minLength: 2)
            HStack(alignment: .bottom, spacing: 2) {
                VStack(alignment: .leading, spacing: 0) {
                    if shown("changsheng") { tiny(p.changsheng) }
                    if shown("boshi") { tiny(p.boshi) }
                }
                Spacer(minLength: 0)
                VStack(alignment: .trailing, spacing: 0) {
                    if shown("daxian-sui") { tiny("\(p.daxian.from)\u{2013}\(p.daxian.to)", color: Ink.soft, num: true) }
                    if shown("xiaoxian") { tiny("小\(p.xiaoxian)") }
                }
            }
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                if shown("gong12") {
                    Text(p.name).font(Fonts.sys(wide ? 12.5 : 11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(p.isMing ? accent : Ink.text).lineLimit(1).fixedSize()
                } else if p.isMing && shown("ming") {
                    Text("命").font(Fonts.sys(wide ? 12.5 : 11, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent)
                }
                if p.isShen && shown("shen") {
                    Text("身").font(Fonts.sys(wide ? 10.5 : 9.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                        .padding(.horizontal, 2.5).background(accent, in: RoundedRectangle(cornerRadius: 3))
                }
                Spacer(minLength: 0)
                Text((shown("gonggan") ? p.gan : "") + p.zhi).font(Fonts.song(wide ? 14 : 12.5, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize()
            }
        }
        .padding(.horizontal, wide ? 7 : 4).padding(.vertical, wide ? 6 : 4)
    }

    private func tiny(_ s: String, color: Color = Ink.faint, num: Bool = false) -> some View {
        Text(s).font(num ? Fonts.num(11, weight: .medium, grow: Fonts.growGrid) : Fonts.sys(10.5, grow: Fonts.growGrid))
            .foregroundStyle(color).lineLimit(1).fixedSize()
    }
}

/// 一颗星:主星宋体加粗,辅星正文色,煞淡一层,杂星更淡更小;四化一枚小签(四化同一种颜色,不分好坏);这一步新安的着主题色、底下一道。
struct ZiweiStarTag: View {
    let star: ZiweiRules.Star
    let showHua: Bool
    let isNew: Bool
    let accent: Color
    /// 辅星、煞的字号(杂星再小 1.5)
    let size: CGFloat
    /// 主星的字号(宋体加粗);不给即 size + 1
    var mainSize: CGFloat? = nil
    var body: some View {
        let main = star.kind == "主星"
        let color: Color = isNew ? accent : (main || star.kind == "辅星" ? Ink.text : (star.kind == "煞" ? Ink.soft : Ink.faint))
        HStack(spacing: 1) {
            Text(star.name)
                .font(main ? Fonts.song(mainSize ?? size + 1, bold: true, grow: Fonts.growGrid) : Fonts.sys(star.kind == "杂" ? size - 1.5 : size, weight: star.kind == "辅星" ? .medium : .regular, grow: Fonts.growGrid))
                .foregroundStyle(color)
                .lineLimit(1).fixedSize()
            if showHua, let h = star.hua {
                Text(h).font(Fonts.sys(size - 2.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                    .padding(.horizontal, 2).padding(.vertical, 0.5)
                    .background(accent.opacity(0.85), in: RoundedRectangle(cornerRadius: 3))
            }
        }
        .padding(.bottom, 1)
        .overlay(alignment: .bottom) { if isNew { Rectangle().fill(accent).frame(height: 1.5) } }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(star.name + (showHua ? star.hua.map { "化" + $0 } ?? "" : ""))
    }
}

// MARK: 一步的卡

/// 回放到的这一步:第几步 · 来历签、规则名、白话、安出了什么与怎么数来的、原文那一句(去那一段)、说明。
struct ZiweiStepCard: View {
    let step: ZiweiRules.Step
    let index: Int
    let total: Int
    let table: ZiweiRules.Table
    let pack: BookPack?
    let accent: Color
    /// 魁钺「他本」开着没有(卡上说现用哪种读法)
    var taben: Bool = false
    var open: (StudyPack.Loc) -> Void

    var body: some View {
        let r = table.rule(step.ruleId)
        let tx = r?.isTongxing == true
        let q = table.quote(for: step)
        let warn = Color(UIColor.inkWarn)
        VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 6) {
                Text("第 \(index + 1) 步").font(Fonts.num(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                Text(table.tag(for: step)).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid))
                    .foregroundStyle(tx ? warn : accent)
                    .padding(.horizontal, 7).padding(.vertical, 2)
                    .background((tx ? warn : accent).opacity(0.1), in: Capsule())
            }
            Text(r?.name ?? step.ruleId).font(Fonts.song(21, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
            if let w = r?.what { Text(w + "。").font(Fonts.sys(14.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true) }
            VStack(alignment: .leading, spacing: 3) {
                Text(ZiweiText.display(step.result)).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                Text(ZiweiText.display(step.basis)).font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.vertical, 8).padding(.horizontal, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
            if let line = ZiweiText.readingLine(step, table: table, taben: taben) {
                Text(line).font(Fonts.sys(13.5, weight: step.variant != nil ? .semibold : .regular, grow: Fonts.growGrid))
                    .foregroundStyle(step.variant != nil ? accent : Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
            }
            if let q {
                quote(q)
                FormGoButton(title: "读这一段 \u{B7} 第 \(q.p) 段", accent: accent) { open(StudyPack.Loc(ch: ZiweiRules.chapter, seg: q.p - 1, k: q.kw)) }
            } else {
                Text(ZiweiText.noQuote).font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(warn)
            }
            if let n = r?.note { Text(n).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineSpacing(3).fixedSize(horizontal: false, vertical: true) }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(tx ? warn.opacity(0.45) : Ink.line, lineWidth: tx ? 1 : 0.5))
        .onAppear {
            guard UIAccessibility.isVoiceOverRunning else { return }
            UIAccessibility.post(notification: .announcement, argument: (r?.name ?? "") + FW.comma + ZiweiText.display(step.result))
        }
    }

    @ViewBuilder private func quote(_ q: ZiweiRules.Table.Quote) -> some View {
        if let o = pack?.chapter(ZiweiRules.chapter)?.segs[safe: q.p - 1]?.o, o.contains(q.kw) {
            Text(StudyPlace.excerpt(o, k: q.kw, accent: accent, size: 15.5, before: 14)).font(Fonts.song(15.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                .lineSpacing(4).fixedSize(horizontal: false, vertical: true)
                .padding(.leading, 10)
                .overlay(alignment: .leading) { RoundedRectangle(cornerRadius: 1.5).fill(accent.opacity(0.55)).frame(width: 3) }
        } else {
            formQuote(q.kw, accent: accent, size: 15.5)
        }
    }
}

/// 一个小开关(中宫地方小,系统开关放不下):读屏当开关念。
struct ZiweiMiniSwitch: View {
    let label: String
    @Binding var isOn: Bool
    let accent: Color
    var body: some View {
        Button { isOn.toggle() } label: {
            HStack(spacing: 5) {
                Text(label).font(Fonts.sys(12.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineLimit(1).fixedSize()
                ZStack(alignment: isOn ? .trailing : .leading) {
                    Capsule().fill(isOn ? accent : Ink.line).frame(width: 30, height: 18)
                    Circle().fill(Color.white).frame(width: 14, height: 14).padding(2).shadow(color: .black.opacity(0.15), radius: 0.8, y: 0.5)
                }
                .animation(KitMotion.fade(0.18), value: isOn)
            }
            .frame(maxWidth: .infinity, minHeight: 32)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(isOn ? "开" : "关")
        .accessibilityAddTraits(.isToggle)
    }
}

// MARK: 入口

/// 书首页「这本书的形」与第 57 章章末的入口:一张小盘示意 + 一句交代,点了整页打开。
struct ZiweiEntry: View {
    let accent: Color
    var title: String? = nil
    var action: () -> Void
    var body: some View {
        Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); action() } label: {
            HStack(alignment: .center, spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    if let title { Text(title).font(Fonts.song(18, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text) }
                    Text(ZiweiText.entryLine).font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineSpacing(3)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                ZiweiMiniBoard(accent: accent).accessibilityHidden(true)
                Image(systemName: "chevron.right").font(Fonts.sys(13, weight: .bold)).foregroundStyle(accent).accessibilityHidden(true)
            }
            .padding(14)
            .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 14))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("十二宫安星" + FW.comma + ZiweiText.entryLine)
        .accessibilityHint("打开十二宫盘，一步一步安")
    }
}

/// 入口上的小盘:十二地支一圈,书中自举之例的命宫(寅)着色、紫微所在(酉)描边。
struct ZiweiMiniBoard: View {
    let accent: Color
    var body: some View {
        let eg = ZiweiRules.anxing(.bookExample)
        let side: CGFloat = 19
        VStack(spacing: 1) {
            ForEach(0..<4, id: \.self) { r in
                HStack(spacing: 1) {
                    ForEach(0..<4, id: \.self) { c in
                        let z: String? = r == 0 ? ZiweiGrid<EmptyView>.top[c] : r == 3 ? ZiweiGrid<EmptyView>.bottom[c] : c == 0 ? (r == 1 ? "辰" : "卯") : c == 3 ? (r == 1 ? "酉" : "戌") : nil
                        if let z {
                            let ming = eg?.mingGong == z, zw = eg?.ziwei == z
                            Text(z).font(Fonts.song(10, bold: true, grow: Fonts.fixed)).foregroundStyle(ming ? Color.white : Ink.soft)
                                .frame(width: side, height: side)
                                .background(ming ? accent : Ink.paper, in: RoundedRectangle(cornerRadius: 3))
                                .overlay(RoundedRectangle(cornerRadius: 3).stroke(zw ? accent : Ink.line, lineWidth: zw ? 1.4 : 0.5))
                        } else {
                            Color.clear.frame(width: side, height: side)
                        }
                    }
                }
            }
        }
    }
}
