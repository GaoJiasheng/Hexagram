import SwiftUI
import UIKit

// 阅读主路径上的图(规格 docs/desk-mingli-interactive-design.md §4 第 1、2 条;数据 docs/desk-reading-spec.md §6.10 读法包 figs):
// 章首「本章图」条上的一枚、段尾的一枚「图」,点开都是这一页——对应的底座件,预置好初始状态(长生章停在该干、刑冲章支环只开刑冲……),
// 段尾的那枚亮这一段说的那几项。件本身就是 MingliKit 的件,与概念卡、命例盘、白话、自测里的是同一个视图(§1 第 5 条)。

/// 读法包 figs 里认的件(与 scripts/desk/mingli-figs.mjs 的 KITS 同名)。
enum FigKit: String, CaseIterable {
    case wuxing, shishen, zhi, ganhe, changsheng, wangxiang, jiazi, jieqi, canggan, qizhu
    /// 第 5 批:增删卜易的装卦分步、梅花易数的起卦演算(示范版)。
    case zhuanggua, qigua
    /// 第 5 批后半:神峰通考的病药结构、命理探原的起例演示。
    case bingyao, qili
    var title: String {
        switch self {
        case .wuxing: return "五行环"; case .shishen: return "十神盘"; case .zhi: return "支环"; case .ganhe: return "天干五合"
        case .changsheng: return "长生轮"; case .wangxiang: return "旺相轮"; case .jiazi: return "甲子轮"; case .jieqi: return "节气年轮"
        case .canggan: return "藏干柱"; case .qizhu: return "起柱演示"
        case .zhuanggua: return "装卦分步"; case .qigua: return "起卦演算"
        case .bingyao: return "病药"; case .qili: return "起例演示"
        }
    }
    /// 小图标(SF Symbol;本章图条上与件名并排)。
    var symbol: String {
        switch self {
        case .wuxing: return "pentagon"
        case .shishen: return "circle.dashed.inset.filled"
        case .zhi: return "circle.hexagongrid"
        case .ganhe: return "link.circle"
        case .changsheng: return "arrow.triangle.2.circlepath.circle"
        case .wangxiang: return "sun.haze"
        case .jiazi: return "circle.grid.cross"
        case .jieqi: return "calendar.circle"
        case .canggan: return "chart.bar"
        case .qizhu: return "list.number"
        case .zhuanggua: return "square.stack.3d.up"
        case .qigua: return "function"
        case .bingyao: return "cross.case"
        case .qili: return "hand.raised"
        }
    }
}

/// 一枚图对应的件,按 fig.s 预置初始状态、fig.lit 高亮。读法包、自测、带读三处共用。
struct FigKitView: View {
    let fig: StudyPack.Fig
    let accent: Color
    var accent2: Color? = nil
    /// 起卦演算要读法包里的占例(meihua);装卦分步只用规则。
    var study: StudyPack? = nil
    var open: ((StudyPack.Loc) -> Void)? = nil
    /// 病药、起例摘原文句要用这本书的内容包(没有就只出 k)。
    var pack: BookPack? = nil

    var body: some View {
        let s = fig.s, lit = Set(fig.lit)
        switch FigKit(rawValue: fig.kit) {
        case .wuxing: WuxingRing(selected: s.pick, accent: accent, highlight: lit)
        case .shishen: ShishenDial(day: s.day, picked: s.pick, accent: accent, highlight: lit)
        case .zhi:
            ZhiRing(show: s.show.map { Set($0.compactMap(MingliTables.ZhiRel.init(rawValue:))) }, focus: lit,
                    among: s.among.map(Set.init), selected: s.pick, accent: accent, accent2: accent2)
        case .ganhe: GanHeRing(selected: s.pick, accent: accent)
        case .changsheng: ChangshengWheel(gan: s.gan, rule: s.rule, compare: s.compare ?? false, selected: s.pick, accent: accent, highlight: lit)
        case .wangxiang: WangxiangWheel(month: s.month, rule: s.rule, selected: s.pick, accent: accent, highlight: lit)
        case .jiazi: JiaziWheel(selected: s.pick, filter: s.filter, accent: accent, highlight: lit)
        case .jieqi: JieqiWheel(yearPillar: s.year, accent: accent)
        case .canggan: CangganBars(siling: s.siling ?? false, selected: s.pick, accent: accent, highlight: lit)
        case .qizhu: QizhuDemo(hour: s.hour ?? false, gan: s.gan, accent: accent)
        case .zhuanggua:
            if let b = s.gua.flatMap(LiuyaoRules.binary) {
                let mv = s.bian.flatMap(LiuyaoRules.binary).map { bb in (1...6).filter { Array(b)[$0 - 1] != Array(bb)[$0 - 1] } } ?? []
                if let board = LiuyaoRules.board(b, moving: mv, dayGan: s.gan) { ZhuangguaSteps(board: board, dayGan: s.gan, start: s.step, accent: accent, open: open) }
            }
        case .qigua:
            if let e = s.ex.flatMap({ study?.meihua[safe: $0] }) { MeihuaCalc(e: e, accent: accent) }
        case .bingyao:
            if let by = study?.bolun?.bingyao { BingyaoBoard(by: by, pack: pack, accent: accent, part: s.part, open: open) }
        case .qili:
            if let d = s.li.flatMap({ study?.qili?.demo($0) }) { QiliDemo(demo: d, pack: pack, accent: accent, ex: s.ex ?? 0, open: open) }
        case nil: EmptyView()
        }
    }
}

/// 点开一枚图:题(本章图 / 这一段)+ 一句是什么 + 依据(章题或原文摘句,段尾的可「去原文 ›」)+ 件 + 卡底一行。
struct FigCardPage: View {
    let book: BookInfo
    let pack: BookPack
    let fig: StudyPack.Fig
    let accent: Color
    @Binding var measured: CGFloat
    var openConcept: (String) -> Void
    var jump: (StudyPack.Loc) -> Void

    private var kit: FigKit? { FigKit(rawValue: fig.kit) }
    private var segText: String? { fig.seg.flatMap { s in pack.chapters.first { $0.no == fig.ch }?.segs[safe: s]?.o } }

    var body: some View {
        let base = BaseStore.shared.pack(for: book.id)
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) {
                        Image(systemName: kit?.symbol ?? "circle").font(Fonts.sys(13, weight: .semibold))
                        Text(fig.seg == nil ? "本章图" : "这一段的图").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5)
                    }
                    .foregroundStyle(accent)
                    .accessibilityHidden(true)
                    Text(kit?.title ?? fig.kit).font(Fonts.song(22, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                    if !fig.why.isEmpty {
                        Text((fig.seg == nil ? "这一章讲" : "这一段是") + fig.why + FW.period)
                            .font(Fonts.sys(14.5)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                    }
                }
                basis
                VStack(alignment: .leading, spacing: 12) {
                    FigKitView(fig: fig, accent: accent, accent2: book.theme.accent2Color, study: StudyStore.pack(book.id), open: jump, pack: pack)
                    KitFoot()
                }
                .padding(.horizontal, 14).padding(.vertical, 12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Ink.line, lineWidth: 0.5))
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(24)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .environment(\.kitOpenConcept, base.map { b in KitConceptLinker(can: { b.concept(named: $0) != nil }, open: { n in if let id = b.concept(named: n) { openConcept(id) } }) })
    }

    /// 依据:段尾图摘这一段(k 加重),可去原文;章首图写「依据章题」或摘章里那句。
    @ViewBuilder private var basis: some View {
        if let o = segText, let seg = fig.seg {
            Button { jump(StudyPack.Loc(ch: fig.ch, seg: seg, k: fig.k.isEmpty ? nil : fig.k)) } label: {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(StudyPlace.excerpt(o, k: fig.k, accent: accent, size: 15)).font(Fonts.song(15)).foregroundStyle(Ink.soft)
                        .lineLimit(3).multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(accent)
                }
                .padding(.horizontal, 12).padding(.vertical, 10)
                .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("原文" + FW.colon + o)
            .accessibilityHint("回到书里这一段")
        } else {
            let title = pack.chapters.first { $0.no == fig.ch }?.title ?? ""
            let fromTitle = !fig.k.isEmpty && title.contains(fig.k)
            Text(fromTitle ? "依据章题\u{300C}\(title)\u{300D}" : "依据这一章里的\u{300C}\(fig.k)\u{300D}")
                .font(Fonts.sys(13)).foregroundStyle(Ink.faint)
        }
    }
}
