import SwiftUI

// 骨架(规格 docs/desk-reading-spec.md §2 I):「这一篇怎么走」与「摊开」两种页,都是 StudyBrowser 那一摞里的一层。
// 数据:读法包 skeleton["<章>"] = {thesis, steps:[{title, from, to, gist?, lists?}]},marks[章][段].gist 每段一句段旨。
// 通用件:凡读法包里有 skeleton 的书都生效。

// MARK: 这一篇怎么走

/// 顶上章题与论点;下面一步一块:序号、步名、段旨(步自己的,没有就列它盖住的各段的),点一步跳到那一步的第一段;
/// 步里有列举的,块内列出各组的名字,点了进摊开表。读者当前所在的那一步标出来。
struct StudySkeletonPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let ch: Int
    let accent: Color
    /// 读者此刻所在的段(同一章才有)。
    let hereSeg: Int?
    /// 读者此刻所在处在那一段原文里的偏移(按步分开显示的章:同一段里有几步,按它判在哪一步)。
    var hereOff: Int = 0
    /// 段下标、那一组的名字(表滚到它)。
    var openSpread: (Int, String) -> Void
    /// 点一步:跳到这一步的起点(带 k 的落到那几个字)。
    var jump: (StudyPack.Step) -> Void

    /// 按步分开显示的章:各步起点(有一步带 k 才有)。
    private var starts: StepStarts? {
        guard let sk = study.skeleton(ch: ch), let pack, pack.chapters.indices.contains(ch - 1) else { return nil }
        let c = pack.chapters[ch - 1]
        return StepStarts(steps: sk.steps) { c.segs.indices.contains($0) ? c.segs[$0].o : nil }
    }

    var body: some View {
        if let sk = study.skeleton(ch: ch) {
            let cur = hereSeg.flatMap { seg in starts.map { $0.index(seg: seg, off: hereOff) } ?? study.stepIndex(ch: ch, seg: seg) }
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("这一篇怎么走 · \(sk.steps.count) 步").font(.system(size: 13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                            Text(pack.map { StudyPlace.name(book, $0, ch: ch) } ?? "第\(Numerals.chinese(ch))\(book.unit)")
                                .font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text)
                                .accessibilityAddTraits(.isHeader)
                            if !sk.thesis.isEmpty {
                                Text(sk.thesis).font(.system(size: 16, weight: .medium)).lineSpacing(5).foregroundStyle(Ink.text)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .padding(.bottom, 16)
                        ForEach(Array(sk.steps.enumerated()), id: \.offset) { i, st in
                            stepBlock(i, st, last: i == sk.steps.count - 1, current: i == cur).id(i)
                        }
                    }
                    .frame(maxWidth: 640, alignment: .leading)
                    .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 32)
                    .frame(maxWidth: .infinity)
                }
                .onAppear { if let cur, cur > 1 { proxy.scrollTo(cur, anchor: .center) } }
            }
        }
    }

    private func stepBlock(_ i: Int, _ st: StudyPack.Step, last: Bool, current: Bool) -> some View {
        let gists = study.stepGists(ch: ch, st)
        let lists = (st.lists ?? []).filter { !$0.items.isEmpty && StudyPack.anchorSeg($0) != nil }
        return HStack(alignment: .top, spacing: 12) {
            // 序号与往下一步的细线
            VStack(spacing: 0) {
                Text("\(i + 1)").font(Fonts.num(14, weight: .semibold))
                    .foregroundStyle(current ? Ink.paper : accent)
                    .frame(width: 28, height: 28)
                    .background(current ? AnyShapeStyle(accent) : AnyShapeStyle(accent.opacity(0.1)), in: Circle())
                if !last { Rectangle().fill(accent.opacity(0.22)).frame(width: 1.5).frame(maxHeight: .infinity).padding(.vertical, 4) }
            }
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 8) {
                Button { jump(st) } label: {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(st.title).font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text)
                            if current {
                                Text("在读").font(.system(size: 11, weight: .semibold)).foregroundStyle(accent)
                                    .padding(.horizontal, 7).padding(.vertical, 2)
                                    .background(accent.opacity(0.12), in: Capsule())
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold)).foregroundStyle(Ink.faint)
                        }
                        ForEach(Array(gists.enumerated()), id: \.offset) { _, g in
                            Text(g).font(.system(size: 15)).lineSpacing(4).foregroundStyle(Ink.soft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel((["第 \(i + 1) 步", st.title] + (current ? ["在读"] : []) + gists).joined(separator: ","))
                .accessibilityHint("跳到这一步")
                .accessibilityAddTraits(.isButton)
                if !lists.isEmpty {
                    ChipFlow(spacing: 8) {
                        ForEach(Array(lists.enumerated()), id: \.offset) { _, l in
                            Button { if let s = StudyPack.anchorSeg(l) { openSpread(s, l.title) } } label: {
                                HStack(spacing: 5) {
                                    Image(systemName: "tablecells").font(.system(size: 11, weight: .semibold)).foregroundStyle(accent)
                                    Text(l.title).font(Fonts.song(15)).foregroundStyle(Ink.text)
                                    Text("\(l.items.count)").font(Fonts.num(11, weight: .medium)).foregroundStyle(Ink.faint)
                                }
                                .padding(.horizontal, 11).padding(.vertical, 7)
                                .background(accent.opacity(0.08), in: Capsule())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("摊开成表：\(l.title)，\(l.items.count) 项")
                        }
                    }
                }
            }
            .padding(.vertical, 10).padding(.horizontal, 10)
            .background(current ? accent.opacity(0.06) : .clear, in: RoundedRectangle(cornerRadius: 12))
            .padding(.bottom, last ? 0 : 6)
        }
    }
}

// MARK: 摊开

/// 一段里的列举排成表:一行一项,左列名目,右列原文里说它的那一句(句中名目加重);几组各成一节。点一行跳到那一处。
/// 表里只有原文,不加解释。名目与那一句一字不差的(七计「主孰有道」),右列不重复,只排名目。
struct StudySpreadPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let ch: Int
    let seg: Int
    let accent: Color
    /// 一打开先滚到哪一组(从「这一篇怎么走」点小签进来的);没有就从头。
    var focus: String?
    /// 一打开先滚到哪一步的第一组(从按步分开显示的步名行下的「摊开」进来的)。
    var focusStep: Int?
    var jump: (StudyPack.Loc) -> Void

    var body: some View {
        let groups = study.spreadGroups(ch: ch)[seg] ?? []
        let lists = groups.map(\.list)
        let steps = study.skeleton(ch: ch)?.steps ?? []
        // 一打开对准的那一组:按步进来的取这一步的第一组;点小签进来的取那一组;都没有是第一组
        let target: Int? = focusStep.flatMap { s in groups.firstIndex { $0.step == s } } ?? focus.flatMap { f in lists.firstIndex { $0.title == f } }
        // 顶上的步号按对准的那一组所在的步写(同段几步的列举摊在一张表上,不能都写第一组的步);老数据(各组都在同一步)照旧
        let headStep = (target.map { groups[$0].step } ?? groups.first?.step ?? study.stepIndex(ch: ch, seg: seg)).flatMap { i in steps.indices.contains(i) ? (i, steps[i]) : nil }
        // 表上的组分属几步:每换一步在那一组上方标一行步名
        let multi = Set(groups.map(\.step)).count > 1
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 10) {
                    Text((["摊开成表"] + (headStep.map { ["第 \($0.0 + 1) 步 · \($0.1.title)"] } ?? [])).joined(separator: " · "))
                        .font(.system(size: 13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                    Text(pack.map { StudyPlace.name(book, $0, ch: ch) } ?? "第\(Numerals.chinese(ch))\(book.unit)")
                        .font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text)
                        .accessibilityAddTraits(.isHeader)
                }
                .padding(.bottom, 6)
                ForEach(Array(groups.enumerated()), id: \.offset) { j, g in
                    VStack(alignment: .leading, spacing: 0) {
                        if multi, j == 0 || groups[j - 1].step != g.step, steps.indices.contains(g.step) {
                            Text("第 \(g.step + 1) 步 · \(steps[g.step].title)")
                                .font(.system(size: 12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent.opacity(0.85))
                                .padding(.top, j == 0 ? 8 : 26)
                                .accessibilityAddTraits(.isHeader)
                        }
                        section(g.list)
                    }
                    .id(j)
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 32)
            .frame(maxWidth: .infinity)
        }
        // 第一组不必滚(顶上的章题留着)
        .onAppear { if let target, target > 0 { proxy.scrollTo(target, anchor: .top) } }
        }
    }

    private func section(_ l: StudyPack.StepList) -> some View {
        // 左列宽:按这一组最长的名目定(宋体 17 号一字约 17.5 点),不超过 9 个字宽;长的折行
        let longest = l.items.map(\.k.count).max() ?? 1
        let leftW = min(CGFloat(longest) * 17.5 + 4, 9 * 17.5)
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(l.title).font(Fonts.song(19, bold: true)).foregroundStyle(accent)
                Text("\(l.items.count) 项").font(.system(size: 12.5)).foregroundStyle(Ink.faint)
                Rectangle().fill(Ink.line).frame(height: 0.5).alignmentGuide(.firstTextBaseline) { d in d[.bottom] + 4 }
            }
            .padding(.top, 18).padding(.bottom, 4)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            ForEach(Array(l.items.enumerated()), id: \.offset) { j, it in
                row(j, it, leftW: leftW)
                if j < l.items.count - 1 { Rectangle().fill(Ink.line).frame(height: 0.5) }
            }
        }
    }

    private func row(_ j: Int, _ it: StudyPack.StepItem, leftW: CGFloat) -> some View {
        let sentence = it.at.k ?? StudyPlace.text(pack, it.at)
        let same = sentence == it.k
        return Button { jump(it.at) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text("\(j + 1)").font(Fonts.num(11, weight: .medium)).foregroundStyle(Ink.faint).frame(width: 16, alignment: .trailing)
                Text(it.k).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                    .frame(width: same ? nil : leftW, alignment: .leading)
                    .fixedSize(horizontal: same, vertical: true)
                if !same {
                    Text(Self.marked(sentence, k: it.k, accent: accent))
                        .font(Fonts.song(16)).lineSpacing(4).foregroundStyle(Ink.text)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }
            .padding(.vertical, 10)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(same ? it.k : it.k + "," + sentence)
        .accessibilityHint("跳到这一处")
        .accessibilityAddTraits(.isButton)
    }

    /// 那一句里的名目加重(第一次出现处);名目不在句中的,整句照常。
    static func marked(_ s: String, k: String, accent: Color) -> AttributedString {
        var a = AttributedString(s)
        if !k.isEmpty, let r = a.range(of: k) {
            a[r].font = Fonts.song(16, bold: true)
            a[r].foregroundColor = accent
        }
        return a
    }
}
