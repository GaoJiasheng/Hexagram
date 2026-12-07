import SwiftUI

// 筛读(规格 docs/desk-reading-spec.md §2 H):工具条「读法」打开的表单。顶上「通读全书」退出筛读;
// 下面列这本书读法包里的 paths(标题、一句说明、几章 / 几段);有说话人的书(论语)另有一节「只看一个人」,
// 按开口次数排,选了就是一条动态路径(这个人开口的段)。当前生效的那条打勾。

struct PathSheet: View {
    let book: BookInfo
    let pack: BookPack
    /// 当前生效的路径键(nil = 通读)。
    let current: String?
    /// 阅读页现在在第几章:手排次序的路径(帛书的次序……)走到中途时,表单里出「回到起点」。
    var currentChapter: Int = 1
    var pick: (String?) -> Void
    /// 回到当前读法的起点(路径次序上的第一处);nil = 不出这一钮。
    var restart: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    @State private var showAllSpeakers = false
    private static let speakerFold = 16

    private var accent: Color { book.theme.accentColor }
    private var study: StudyPack? { StudyStore.pack(book.id) }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("读法").font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                    Text("同一本书的另一条读法").font(Fonts.song(26, bold: true)).foregroundStyle(Ink.text)
                        .accessibilityAddTraits(.isHeader)
                    Text("选了以后，阅读页只排这条路径上的章与段；别的段收成一行，可以点开。进度仍记在原处。")
                        .font(Fonts.sys(14)).lineSpacing(4).foregroundStyle(Ink.soft)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.bottom, 14)
                row(title: "通读全书", note: "按原书次序从头读", count: "\(pack.chapters.count) \(book.unit)", on: current == nil, key: nil)
                if let s = study {
                    if !s.paths.isEmpty {
                        sectionHead("这本书的读法")
                        ForEach(s.paths, id: \.key) { p in row(p, study: s) }
                    }
                    // 上面「这本书的读法」已有「只看某人」(汇读 person:某人)的,这里不再列一遍(素问的黄帝、岐伯,坛经的韦璩……)
                    let covered = Set(s.paths.compactMap { $0.set }.filter { $0.hasPrefix("person:") }.map { String($0.dropFirst(7)) })
                    let ranking = s.speakerRanking().filter { !covered.contains($0.key) }
                    if !ranking.isEmpty {
                        sectionHead("只看一个人")
                        let shown = showAllSpeakers || ranking.count <= Self.speakerFold + 2 ? ranking : Array(ranking.prefix(Self.speakerFold))
                        ForEach(shown, id: \.key) { r in
                            row(title: "只看" + r.speaker.name, note: nil, count: "开口 \(r.says) 处 · \(r.segs) 段",
                                on: current == "speaker:" + r.key, key: "speaker:" + r.key)
                        }
                        if shown.count < ranking.count {
                            Button { withAnimation(.easeOut(duration: 0.2)) { showAllSpeakers = true } } label: {
                                Text("还有 \(ranking.count - shown.count) 人").font(Fonts.sys(14, weight: .medium)).foregroundStyle(accent)
                                    .padding(.horizontal, 14).padding(.vertical, 8)
                                    .overlay(Capsule().stroke(accent.opacity(0.35), lineWidth: 1))
                            }
                            .buttonStyle(.plain)
                            .padding(.top, 12)
                        }
                    }
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 24).padding(.bottom, 32)
            .frame(maxWidth: .infinity)
        }
        .background(Ink.paper)
        .presentationDetents(UIDevice.current.userInterfaceIdiom == .pad ? [.large] : [.medium, .large])      // iPad 的表单半档太矮
        .modifier(TallPadSheet(on: true))      // iPad 竖屏表单本身只有约 650 点高,读法多的书(坛经、论语)只露几条
        .presentationDragIndicator(.visible)
    }

    private func sectionHead(_ t: String) -> some View {
        HStack(spacing: 8) {
            Text(t).font(Fonts.sys(12.5, weight: .semibold)).kerning(1).foregroundStyle(accent)
            Rectangle().fill(Ink.line).frame(height: 0.5)
        }
        .padding(.top, 20).padding(.bottom, 2)
        .accessibilityAddTraits(.isHeader)
    }

    private func row(_ p: StudyPack.ReadPath, study s: StudyPack) -> some View {
        let chs = pack.chapters
        let plan = s.plan(p, chapters: chs.count) { ch in chs.indices.contains(ch - 1) ? chs[ch - 1].segs.count : 0 }
        let count: String = plan.isChapterLevel ? "\(plan.chapterCount) \(book.unit)"
            : "\(plan.chapterCount) \(book.unit) · \(plan.segCount { ch in chs.indices.contains(ch - 1) ? chs[ch - 1].segs.count : 0 }) 段"
        // 按整章(整篇)点名的读法(课本篇目、先读几篇):篇名排在说明下面,一眼看得到是哪几篇(规格 §8.8 W5)
        // 篇名按路径的次序排(手排的「先读四篇」是 7、8、2、4,不按章号重排)
        let named = plan.isChapterLevel && !(p.items ?? []).isEmpty && plan.chapterCount <= 30
        let detail: String? = named ? plan.order.compactMap { chs[safe: $0 - 1]?.title }.filter { !$0.isEmpty }.joined(separator: " · ") : nil
        let on = current == p.key
        // 次序不是章号升序的:注「按此序」(上一处 / 下一处照它走);正生效、且已走到第二处往后的,另出「回到起点」
        let ordered = plan.isOrdered
        let pos = on && ordered ? plan.position(currentChapter) : nil
        let tail = ordered ? " · 按此序" : ""
        return VStack(alignment: .leading, spacing: 0) {
            row(title: p.title, note: p.note, count: plan.chapters.isEmpty ? "暂无" : count + tail, on: on, key: p.key, enabled: !plan.chapters.isEmpty,
                detail: detail.flatMap { $0.isEmpty ? nil : $0 })
            if let pos, pos > 1, let restart, let first = plan.order.first {
                Button { restart(); dismiss() } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "arrow.uturn.backward").font(Fonts.sys(12, weight: .semibold))
                        Text("回到起点").font(Fonts.sys(14, weight: .semibold))
                        Text("现在第 \(pos) / \(plan.order.count) 处 · 起点是\(chs[safe: first - 1]?.numberedLabel(unit: book.unit, spaced: false) ?? "第 \(first) \(book.unit)")")
                            .font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                    }
                    .foregroundStyle(accent)
                    .padding(.vertical, 10).padding(.leading, 30).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
                .accessibilityLabel("回到「\(p.title)」的起点，现在第 \(pos) 处，共 \(plan.order.count) 处")
            }
        }
    }

    private func row(title: String, note: String?, count: String, on: Bool, key: String?, enabled: Bool = true, detail: String? = nil) -> some View {
        Button { pick(key); dismiss() } label: {
            HStack(alignment: .center, spacing: 12) {
                Image(systemName: "checkmark").font(Fonts.sys(14, weight: .bold)).foregroundStyle(accent)
                    .opacity(on ? 1 : 0).frame(width: 18)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(Fonts.song(17, bold: on)).foregroundStyle(Ink.text)
                    if let note, !note.isEmpty {
                        Text(note).font(Fonts.sys(13)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                    }
                    if let detail {
                        Text(detail).font(Fonts.song(13)).foregroundStyle(Ink.faint).lineSpacing(2).lineLimit(on ? nil : 2)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                Spacer(minLength: 8)
                Text(count).font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint).multilineTextAlignment(.trailing)
            }
            .padding(.vertical, 12)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.45)
        .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([title, note, count].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ","))
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
    }
}
