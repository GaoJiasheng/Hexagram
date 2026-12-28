import SwiftUI
import UIKit

// 观数组第 5 批后半:《神峰通考》驳论对照(规格 docs/desk-mingli-interactive-design.md §5 神峰一行;数据 docs/desk-reading-spec.md §6.13)。
// 三样:① 阅读页三种声音(张楠 / 旧说 / 后人补入)的颜色,ChapterLayout 与这里共用;② 书首页的形「辟谬 → 立说」对照;
// ③ 第 9–11 篇的「病 / 药」结构小件——只按原文列出四病、四药各是什么、对应原文句,不对任何命造判病下药。

/// 几种声音的颜色(深浅两色各一):旧说偏赭、后人补入偏青灰,都与书的主题色(张楠)分得开。strong 染开口与图例,body 整段淡染。
enum VoiceTone {
    static func strong(_ tone: String) -> UIColor {
        tone == "old" ? UIColor.pair("#946A2E", "#D7A866") : UIColor.pair("#3F6A8C", "#86B4D6")
    }
    static func body(_ tone: String) -> UIColor {
        tone == "old" ? UIColor.pair("#7A6446", "#C2AA86") : UIColor.pair("#55697C", "#A6B9CA")
    }
    static func color(_ tone: String?, accent: Color) -> Color { tone.map { Color(strong($0)) } ?? accent }
}

enum BolunText {
    static let foot = "只列原文所驳、所立\u{FF1B}不替哪一说作保。"
    static let bingyaoFoot = "只列原文所举\u{FF0C}不对任何命造判病下药。"
    static let legend = "读原文时三种声音分三色：张楠只染开口，旧说与后人补入整段淡染；读法里可「只看张楠」。"
}

/// 一行图例:三种声音的色块 + 名。
struct VoiceLegend: View {
    let speakers: [String: StudyPack.Speaker]
    let accent: Color
    var body: some View {
        let order = speakers.sorted { (a, b) in (rank(a.value), a.key) < (rank(b.value), b.key) }
        ChipFlow(spacing: 10) {
            ForEach(order, id: \.key) { _, sp in
                HStack(spacing: 5) {
                    RoundedRectangle(cornerRadius: 2).fill(VoiceTone.color(sp.tone, accent: accent)).frame(width: 10, height: 10)
                    Text(sp.name).font(Fonts.sys(13, weight: .medium)).foregroundStyle(VoiceTone.color(sp.tone, accent: accent))
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
    private func rank(_ s: StudyPack.Speaker) -> Int { s.tone == nil ? 0 : s.tone == "old" ? 1 : 2 }
}

/// 原文一句摘录(k 加重):左边一道该声音颜色的竖线;可点回原文。
struct BolunQuote: View {
    let label: String
    let at: StudyPack.Loc
    let tint: Color
    let pack: BookPack?
    let accent: Color
    var open: ((StudyPack.Loc) -> Void)?
    var body: some View {
        let o = at.seg.flatMap { sg in pack?.chapter(at.ch)?.segs[safe: sg]?.o }
        Button { open?(at) } label: {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(label).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(tint)
                    Text(formChapterTitle(at.ch, pack)).font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                    Spacer(minLength: 0)
                    if open != nil { Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent) }
                }
                Group {
                    if let o { Text(StudyPlace.excerpt(o, k: at.k, accent: tint, size: 15, before: 12)) }
                    else { Text("\u{300C}" + (at.k ?? "") + "\u{300D}") }
                }
                .font(Fonts.song(15, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineSpacing(3).lineLimit(4)
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.leading, 10).padding(.vertical, 2)
            .overlay(alignment: .leading) { RoundedRectangle(cornerRadius: 1.5).fill(tint.opacity(0.7)).frame(width: 3) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(open == nil)
        .accessibilityLabel(label + FW.colon + (at.k ?? ""))
        .accessibilityHint(open == nil ? "" : "回到书里这一段")
    }
}

/// 「第三篇《五星谬说类》」:神峰一章一篇。
@MainActor func formChapterTitle(_ ch: Int, _ pack: BookPack?) -> String {
    "第" + Numerals.chinese(ch) + "篇" + (pack?.chapter(ch)?.title).map { "\u{300A}" + $0 + "\u{300B}" }.orEmpty
}
private extension Optional where Wrapped == String { var orEmpty: String { self ?? "" } }

// MARK: 书首页的形:辟谬 → 立说

/// 左列张楠驳的旧说、右列他立的说;点一条 → 下面出原文(旧说那句、他驳的那句、当场立的那句),「读这一段 ›」。
/// 病药说点开直接是病药结构小件。
struct BolunBoard: View {
    let b: StudyPack.Bolun
    let speakers: [String: StudyPack.Speaker]
    let pack: BookPack
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    @State private var pick: String?
    @Environment(\.horizontalSizeClass) private var hsc

    private var oldTint: Color { Color(VoiceTone.strong("old")) }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                VoiceLegend(speakers: speakers, accent: accent)
                Text(BolunText.legend).font(Fonts.sys(12.5)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            }
            HStack(alignment: .top, spacing: hsc == .regular ? 18 : 10) {
                column(head: "辟谬", sub: "他驳的旧说 · \(b.miu.count)", tint: oldTint) {
                    ForEach(b.miu, id: \.key) { m in miuRow(m) }
                }
                Image(systemName: "arrow.right").font(Fonts.sys(13, weight: .bold)).foregroundStyle(Ink.faint).padding(.top, 8).accessibilityHidden(true)
                column(head: "立说", sub: "他立的说 · \(b.li.count)", tint: accent) {
                    ForEach(b.li, id: \.key) { l in liRow(l) }
                }
            }
            Text("点左边一条看原文怎么说、张楠怎么驳；点右边一说看它的原话。").font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                .fixedSize(horizontal: false, vertical: true)
        }
        // 详情走半屏小页:左列十六条,件下的小卡会落到屏外(点了看不到);小页里「读这一段 ›」先收起再去原文
        .sheet(isPresented: Binding(get: { pick != nil }, set: { if !$0 { pick = nil } })) {
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    detail
                }
                .padding(20)
                .frame(maxWidth: 640, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
            .background(Ink.paper)
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        }
        .onAppear { if let v = formDebugPick, b.miu.contains(where: { $0.key == v }) || b.li.contains(where: { $0.key == v }) { pick = v } }
    }

    private func column<C: View>(head: String, sub: String, tint: Color, @ViewBuilder _ rows: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            VStack(alignment: .leading, spacing: 1) {
                Text(head).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(tint)
                Text(sub).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
            rows()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// 被选中的左条指向的右条(一于中和 → 病药说)。
    private var target: String? { b.miu.first { $0.key == pick }?.to }

    private func miuRow(_ m: StudyPack.Bolun.Miu) -> some View {
        let on = pick == m.key
        return Button { tap(m.key) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(m.title).font(Fonts.sys(13.5, weight: on ? .semibold : .regular, grow: Fonts.growGrid)).foregroundStyle(on ? oldTint : Ink.text)
                    .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                if m.to != nil { Image(systemName: "arrow.right").font(Fonts.sys(9, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent.opacity(0.7)) }
            }
            .padding(.horizontal, 8).padding(.vertical, 7)
            .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
            .background(on ? oldTint.opacity(0.12) : Ink.paper.opacity(0.7), in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(on ? oldTint.opacity(0.55) : Ink.line, lineWidth: on ? 1 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("旧说" + FW.comma + m.title + (m.to != nil ? FW.comma + "对着" + (b.li.first { $0.key == m.to }?.title ?? "") : ""))
        .accessibilityValue(on ? "已选" : "")
    }

    private func liRow(_ l: StudyPack.Bolun.Li) -> some View {
        let on = pick == l.key, aimed = target == l.key
        return Button { tap(l.key) } label: {
            VStack(alignment: .leading, spacing: 3) {
                Text(l.title).font(Fonts.song(15.5, bold: true, grow: Fonts.growGrid)).foregroundStyle(on || aimed ? accent : Ink.text)
                Text(l.gist).font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                if let parts = l.parts {
                    HStack(spacing: 4) {
                        ForEach(parts, id: \.key) { p in
                            Text(p.name).font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                                .padding(.horizontal, 6).padding(.vertical, 2).background(accent.opacity(0.1), in: Capsule())
                        }
                    }
                }
            }
            .padding(.horizontal, 9).padding(.vertical, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(on || aimed ? accent.opacity(0.1) : Ink.paper.opacity(0.7), in: RoundedRectangle(cornerRadius: 9))
            .overlay(RoundedRectangle(cornerRadius: 9).stroke(on || aimed ? accent.opacity(0.6) : Ink.line, lineWidth: on || aimed ? 1.2 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("立说" + FW.comma + l.title + FW.comma + l.gist)
        .accessibilityValue(on ? "已选" : (aimed ? "所驳之说对着这一条" : ""))
    }

    private func tap(_ k: String) {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        pick = pick == k ? nil : k
    }

    /// 小页里去原文:先收起小页,再跳。
    private func go(_ l: StudyPack.Loc) {
        pick = nil
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { open(l) }
    }

    @ViewBuilder private var detail: some View {
        let open = go
        if let m = b.miu.first(where: { $0.key == pick }) {
            card(title: m.title, kicker: "旧说") {
                BolunQuote(label: "旧说", at: m.at, tint: oldTint, pack: pack, accent: accent, open: open)
                BolunQuote(label: "张楠驳", at: m.bo, tint: accent, pack: pack, accent: accent, open: open)
                if let li = m.li { BolunQuote(label: "当场所立", at: li, tint: accent, pack: pack, accent: accent, open: open) }
                if let to = m.to, let l = b.li.first(where: { $0.key == to }) {
                    Button { tap(l.key) } label: {
                        HStack(spacing: 4) {
                            Text("对着右列 · " + l.title).font(Fonts.sys(13.5, weight: .semibold))
                            Image(systemName: "chevron.right").font(.system(size: 10, weight: .bold))
                        }.foregroundStyle(accent).frame(minHeight: 40)
                    }.buttonStyle(.plain)
                }
            }
        } else if let l = b.li.first(where: { $0.key == pick }) {
            card(title: l.title, kicker: "立说") {
                Text(l.gist).font(Fonts.sys(14, for: l.gist)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                BolunQuote(label: "张楠", at: l.at, tint: accent, pack: pack, accent: accent, open: open)
                if l.key == "bingyao", let by = b.bingyao {
                    BingyaoBoard(by: by, pack: pack, accent: accent, open: open)
                } else {
                    ForEach(l.parts ?? [], id: \.key) { p in
                        BolunQuote(label: p.name + " · " + p.gist, at: p.at, tint: accent, pack: pack, accent: accent, open: open)
                    }
                }
            }
        }
    }

    private func card<C: View>(title: String, kicker: String, @ViewBuilder _ body: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Text(kicker).font(Fonts.sys(11.5, weight: .semibold)).kerning(1).foregroundStyle(kicker == "旧说" ? oldTint : accent)
                Text(title).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
            }
            .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
            body()
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
        .transition(.opacity)
    }
}

// MARK: 病 / 药结构小件(第 9–11 篇)

/// 总纲(病、药的定义句 + 「有病方为贵」出处)· 四病 · 四药 · 书里举的三对「X 为病、Y 为药」。点一格看那一句原文。
/// part:只亮四病(bing)或四药(yao),另一行淡一些(第 10、11 篇的本章图);nil 两行都亮。
struct BingyaoBoard: View {
    let by: StudyPack.Bolun.Bingyao
    let pack: BookPack?
    let accent: Color
    var part: String? = nil
    var open: ((StudyPack.Loc) -> Void)? = nil
    @State private var pick: String?

    private struct Cell: Hashable { var key: String; var name: String; var gist: String; var at: StudyPack.Loc }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 10) {
                defCard("病", by.def.bing, tint: Color(VoiceTone.strong("old")))
                defCard("药", by.def.yao, tint: accent)
            }
            BolunQuote(label: "旧歌诀 · 书云", at: by.src, tint: Color(VoiceTone.strong("old")), pack: pack, accent: accent, open: open)
            row("四病", "雕 · 枯 · 旺 · 弱", by.bing.map { Cell(key: "b" + $0.key, name: $0.name, gist: $0.gist, at: $0.at) }, dim: part == "yao")
            row("四药", "损 · 益 · 生 · 长", by.yao.map { Cell(key: "y" + $0.key, name: $0.name, gist: $0.gist, at: $0.at) }, dim: part == "bing")
            if let c = (by.bing.map { Cell(key: "b" + $0.key, name: $0.name, gist: $0.gist, at: $0.at) } + by.yao.map { Cell(key: "y" + $0.key, name: $0.name, gist: $0.gist, at: $0.at) }).first(where: { $0.key == pick }) {
                BolunQuote(label: (c.key.hasPrefix("b") ? "病 · " : "药 · ") + c.name, at: c.at, tint: accent, pack: pack, accent: accent, open: open)
                    .transition(.opacity)
            }
            pairs
            Text(BolunText.bingyaoFoot).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
        .animation(KitMotion.fade(0.2), value: pick)
        .onAppear { if let v = formDebugPick, v.hasPrefix("b") || v.hasPrefix("y") || v.hasPrefix("p") { pick = v } }
    }

    private func defCard(_ ch: String, _ at: StudyPack.Loc, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Text(ch).font(Fonts.song(18, bold: true, grow: Fonts.growGrid)).foregroundStyle(.white).frame(width: 30, height: 30).background(tint, in: Circle())
                Text("何以为之" + ch).font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            Text("\u{300C}" + (at.k ?? "") + "\u{300D}").font(Fonts.song(14.5, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .background(tint.opacity(0.07), in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(tint.opacity(0.25), lineWidth: 0.5))
        .onTapGesture { open?(at) }
        .accessibilityElement(children: .combine).accessibilityAddTraits(.isButton).accessibilityHint("回到书里这一段")
    }

    private func row(_ head: String, _ sub: String, _ cells: [Cell], dim: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Text(head).font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent)
                Text(sub).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            .accessibilityAddTraits(.isHeader)
            HStack(spacing: 6) {
                ForEach(cells, id: \.key) { c in
                    let on = pick == c.key
                    Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); pick = on ? nil : c.key } label: {
                        VStack(spacing: 3) {
                            Text(c.name).font(Fonts.song(22, bold: true, grow: Fonts.growGrid)).foregroundStyle(on ? .white : accent)
                            Text(c.gist).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(on ? .white.opacity(0.9) : Ink.soft)
                                .multilineTextAlignment(.center).lineLimit(3).minimumScaleFactor(0.85).fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(.horizontal, 4).padding(.vertical, 8)
                        .frame(maxWidth: .infinity, minHeight: 74, maxHeight: .infinity)
                        .background(on ? accent : accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 10))
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(on ? accent : accent.opacity(0.25), lineWidth: 0.8))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(head + FW.comma + c.name + FW.comma + c.gist).accessibilityValue(on ? "已选" : "")
                }
            }
            .fixedSize(horizontal: false, vertical: true)       // 四格等高
        }
        .opacity(dim ? 0.45 : 1)
    }

    private var pairs: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                Text("书里举的").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent)
                Text("某为病 → 某为药").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            .accessibilityAddTraits(.isHeader)
            ChipFlow(spacing: 8) {
                ForEach(Array(by.pairs.enumerated()), id: \.offset) { i, p in
                    let key = "p\(i)", on = pick == key
                    Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); pick = on ? nil : key } label: {
                        HStack(spacing: 6) {
                            Text(p.bing).foregroundStyle(Color(VoiceTone.strong("old")))
                            Image(systemName: "arrow.right").font(.system(size: 10, weight: .bold)).foregroundStyle(Ink.faint)
                            Text(p.yao).foregroundStyle(accent)
                        }
                        .font(Fonts.song(15, bold: true, grow: Fonts.growGrid))
                        .padding(.horizontal, 12).frame(minHeight: 40)
                        .background(on ? accent.opacity(0.12) : Ink.paper.opacity(0.7), in: Capsule())
                        .overlay(Capsule().stroke(on ? accent.opacity(0.55) : Ink.line, lineWidth: on ? 1 : 0.5))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(p.bing + "为病" + FW.comma + p.yao + "为药").accessibilityValue(on ? "已选" : "")
                }
            }
            if let i = pick.flatMap({ $0.hasPrefix("p") ? Int($0.dropFirst()) : nil }), let p = by.pairs[safe: i] {
                BolunQuote(label: p.bing + "为病 · " + p.yao + "为药", at: p.at, tint: accent, pack: pack, accent: accent, open: open)
                    .transition(.opacity)
            }
        }
    }
}
