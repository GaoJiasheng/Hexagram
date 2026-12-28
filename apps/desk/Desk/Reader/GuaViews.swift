import SwiftUI

// 周易第二期(规格 docs/desk-reading-spec.md §3.1):卦画是活的。
// · 页脚小卦画:当前页有哪几爻的爻辞 / 小象,那几道亮(MiniGuaButton,ReaderScreen 页脚)
// · 「卦画」表单:大卦画六爻一行一道,点一行去那一爻;下半是「相连的卦」(GuaSheetPage)
// · 爻位卡:点爻题出——阴阳、爻位、当位、得中、应、乘刚,一行一项(YaoCardPage)
// · 相连的卦:综、错、互、卦序前后,序卦 / 杂卦说这一卦的那一句(RelatedGuaView,表单下半与每卦章末页)
// 规则在 Model/GuaRules.swift(照站内 transforms.js / positions.js 移植并对拍)。我方的字只讲结构,不下吉凶断语。

enum GuaPlace {
    /// 一卦的卦画(章号即卦序;不是卦的章返回 nil)。
    static func binary(_ pack: BookPack?, ch: Int) -> String? {
        pack?.chapter(ch)?.gua?.binary ?? (pack == nil ? GuaRules.binary(of: ch) : nil)
    }
    static func lineTitle(_ pack: BookPack?, ch: Int, pos: Int) -> String {
        guard let b = binary(pack, ch: ch), let p = GuaRules.analyze(pos, b) else { return GuaRules.placeName(pos) }
        return p.title
    }
    /// 这一爻的爻辞是第几段(不是小象那一段)。
    static func yaoSeg(_ c: Chapter, pos: Int) -> Int? {
        c.segs.firstIndex { $0.line == pos && $0.label != "象" }
    }
    /// 这几段里有哪几爻的爻辞 / 小象(用九 / 用六说的是六爻全体:六道都亮)。
    static func lit(_ c: Chapter, segs: [Int]) -> Set<Int> {
        var out: Set<Int> = []
        for i in segs { guard let l = c.segs[safe: i]?.line else { continue }
            if (1...6).contains(l) { out.insert(l) } else if l == 7 { out.formUnion(1...6) }
        }
        return out
    }
    /// 爻辞的第一句(到句号 / 分号为止,带上那个标点);太短的(「包荒。」)接着取到下一处。
    static func firstSentence(_ s: String) -> String {
        var end = s.startIndex
        while let i = s[end...].firstIndex(where: { "。；".contains($0) }) {
            end = s.index(after: i)
            if s.distance(from: s.startIndex, to: end) >= 6 { break }
        }
        return end == s.startIndex ? s : String(s[..<end])
    }
    /// 序卦 / 杂卦里说这一卦的那一句:读法包 xrefs 里 to.ch = 本卦、from 落在该篇的第一条。
    static func saying(_ study: StudyPack, _ pack: BookPack?, gua n: Int, slug: String) -> StudyPack.Loc? {
        guard let pack else { return nil }
        let chs = Set(pack.chapters.filter { $0.src.slug == slug }.map(\.no))
        return study.xrefs.first { $0.to.book == nil && $0.to.ch == n && chs.contains($0.from.ch) && $0.from.k != nil }?.from
    }
}

// MARK: 卦画

/// 六爻自下而上画(上爻在顶):阳一横、阴中断。每一道的颜色由 tint(爻位 1…6)定。
struct HexFigure: View {
    let binary: String
    var width: CGFloat = 40
    var bar: CGFloat = 5
    var gap: CGFloat = 4
    var tint: (Int) -> Color

    var body: some View {
        let bits = Array(binary)
        VStack(spacing: gap) {
            ForEach((1...6).reversed(), id: \.self) { pos in
                HexBar(yang: bits.indices.contains(pos - 1) && bits[pos - 1] == "1", width: width, height: bar, color: tint(pos))
            }
        }
        .frame(width: width)
    }
}

/// 一道爻:阳一横,阴两截(与正文卦画 Hexagram.image 同一比例)。
struct HexBar: View {
    let yang: Bool
    let width: CGFloat
    let height: CGFloat
    let color: Color
    var body: some View {
        let r = height * 0.25
        if yang {
            RoundedRectangle(cornerRadius: r).fill(color).frame(width: width, height: height)
        } else {
            HStack(spacing: 0) {
                RoundedRectangle(cornerRadius: r).fill(color).frame(width: width * 0.42, height: height)
                Spacer(minLength: 0)
                RoundedRectangle(cornerRadius: r).fill(color).frame(width: width * 0.42, height: height)
            }
            .frame(width: width, height: height)
        }
    }
}

extension HexFigure {
    /// 读屏:卦名与自下而上的阴阳,亮着哪几爻。
    static func spoken(_ binary: String, name: String?, lit: Set<Int> = []) -> String {
        let yy = binary.map { $0 == "1" ? "阳" : "阴" }.joined(separator: " ")
        var s = (name.map { $0 + "\u{FF0C}" } ?? "") + "卦画自下而上\u{FF1A}" + yy
        if !lit.isEmpty {
            let ts = lit.sorted().map { GuaRules.analyze($0, binary)?.title ?? "" }
            s += lit.count == 6 ? "\u{FF0C}六爻都亮" : "\u{FF0C}亮着" + ts.joined(separator: "、")
        }
        return s
    }
}

/// 页脚左侧的小卦画:六道短横(高不过 20 点,页脚定高不变),当前页有爻辞 / 小象的那几爻用主题色。可点,出「卦画」表单。
struct MiniGuaButton: View {
    let binary: String
    let name: String
    let lit: Set<Int>
    let accent: Color
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HexFigure(binary: binary, width: 17, bar: 2.2, gap: 1.3) { lit.contains($0) ? accent : accent.opacity(0.22) }
                .frame(width: 17, height: 20)
                .padding(.vertical, 12).padding(.horizontal, 10)     // 点按区撑到 44 点高(页脚上下本有留白)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.horizontal, -10)          // 摆放仍按 17 点宽,不把章名挤开
        .frame(height: 20)
        .accessibilityLabel(HexFigure.spoken(binary, name: name, lit: lit))
        .accessibilityHint("打开卦画\u{FF1A}六爻与相连的卦")
        .accessibilityIdentifier("页脚卦画")
    }
}

// MARK: 爻位卡

/// 点爻题出的卡:这一爻阳 / 阴、居第几位、当位与否、得中与否、与哪一爻相应、乘刚与否,每项一行带一句术语解释;
/// 卡上画这一卦,当前爻加重、应爻轻标;有一爻一汇的,卡底「这一爻别处还讲到 N 处 ›」。
struct YaoCardPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let ch: Int
    let pos: Int
    let accent: Color
    @Binding var measured: CGFloat
    var openSet: (String) -> Void
    var openCard: (String) -> Void
    /// 占辞小签(组包「占辞」表,规格 §6.7):点了开那张概念卡 / 打开占辞表。组包不在本机时整节不出。
    var openConcept: (String) -> Void = { _ in }
    var openTable: (String) -> Void = { _ in }

    var body: some View {
        let c = pack?.chapter(ch)
        let b = GuaPlace.binary(pack, ch: ch)
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let b, let p = GuaRules.analyze(pos, b) {
                    content(c, b, p)
                } else {
                    Text("这一爻的位置算不出来").font(Fonts.sys(15)).foregroundStyle(Ink.soft)
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(24)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    @ViewBuilder private func content(_ c: Chapter?, _ b: String, _ p: GuaRules.Position) -> some View {
        let gname = c?.gua?.name ?? GuaRules.name(of: ch) ?? ""
        let yaoText = c.flatMap { ch in GuaPlace.yaoSeg(ch, pos: pos).flatMap { ch.segs[safe: $0]?.o } }
        HStack(alignment: .top, spacing: 18) {
            VStack(alignment: .leading, spacing: 8) {
                Text("爻位 · \(gname)卦").font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                Text(p.title).font(Fonts.song(30, bold: true)).foregroundStyle(Ink.text)
                    .accessibilityAddTraits(.isHeader)
                if let t = yaoText {
                    Text(GuaPlace.firstSentence(t)).font(Fonts.song(17)).foregroundStyle(Ink.soft).lineLimit(2)
                }
            }
            Spacer(minLength: 0)
            figure(b, p)
        }
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(rows(p).enumerated()), id: \.offset) { i, r in
                if i > 0 { Rectangle().fill(Ink.line).frame(height: 0.5) }
                row(r)
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 4)
        .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
        if let t = yaoText { zhanci(t) }
        footer(c)
    }

    /// 这一爻的占辞(K9):爻辞里的占断套语按组包「占辞」表的行名最长匹配取出,一个一枚小签,有卡的点了开卡;
    /// 后面「占辞表 ›」开整张表。只讲字义(卡里),不讲这一爻吉凶如何应验。爻辞里没有占辞的(「潜龙勿用」只有勿用)照实列。
    @ViewBuilder private func zhanci(_ text: String) -> some View {
        if let base = BaseStore.shared.pack(for: book.id), base.table("zhanci") != nil {
            let words = base.zhanci(in: text)
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline) {
                    ConceptHead(text: "这一爻的占辞", accent: accent)
                    Spacer(minLength: 0)
                    Button { openTable("zhanci") } label: {
                        HStack(spacing: 3) {
                            Text("占辞表").font(Fonts.sys(13, weight: .semibold))
                            Image(systemName: "chevron.right").font(Fonts.sys(9.5, weight: .bold))
                        }
                        .foregroundStyle(accent).frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("占辞表")
                    .accessibilityHint("卦辞、爻辞里各种占辞的各处")
                }
                if words.isEmpty {
                    Text("爻辞里没有占断的套语。").font(Fonts.sys(13.5)).foregroundStyle(Ink.soft)
                } else {
                    ChipFlow(spacing: 8) {
                        ForEach(words) { r in
                            if let cid = r.concept, let cc = base.concepts[cid] {
                                ConceptChip(name: r.title, accent: accent) { openConcept(cid) }
                                    .accessibilityLabel(r.title + "\u{FF0C}概念卡：" + cc.name)
                            } else {
                                // 还没有卡的占辞:纯文字,不描边、不带 ›,一看就不可点(此前描了边,像签却点不动);补了卡自动走上面那支
                                Text(r.title).font(Fonts.song(15)).foregroundStyle(Ink.soft)
                                    .padding(.horizontal, 4).padding(.vertical, 7)
                                    .accessibilityLabel(r.title + "\u{FF0C}还没有卡")
                            }
                        }
                    }
                }
            }
        }
    }

    /// 卦画:当前爻主题色加重(画粗),应爻主题色淡、旁标「应」,其余淡墨。
    private func figure(_ b: String, _ p: GuaRules.Position) -> some View {
        let bits = Array(b)
        return VStack(spacing: 6) {
            ForEach((1...6).reversed(), id: \.self) { i in
                HStack(spacing: 6) {
                    HexBar(yang: bits[i - 1] == "1", width: 54, height: i == pos ? 9 : 6,
                           color: i == pos ? accent : i == p.corresPos ? accent.opacity(0.42) : Ink.faint.opacity(0.55))
                        .frame(height: 9)
                    Text(i == pos ? "此" : i == p.corresPos ? "应" : " ")
                        .font(Fonts.sys(11, weight: .semibold)).foregroundStyle(i == pos ? accent : Ink.soft)
                        .frame(width: 14)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(HexFigure.spoken(b, name: nil) + "\u{FF0C}本爻\(p.title)\u{FF0C}应爻\(p.corresTitle)")
    }

    private struct Row { var term: String; var value: String; var note: String }

    private func rows(_ p: GuaRules.Position) -> [Row] {
        let yy = p.isYang ? "阳" : "阴"
        var out: [Row] = []
        out.append(Row(term: "阴阳", value: p.isYang ? "阳爻" : "阴爻", note: "爻题里的「九」指阳爻\u{FF0C}「六」指阴爻。"))
        out.append(Row(term: "爻位", value: GuaRules.placeName(p.pos) + (p.pos % 2 == 1 ? " · 奇数位" : " · 偶数位"),
                       note: "六爻自下而上数\u{FF1A}初、二、三、四、五、上。初三五为奇数位\u{FF0C}二四上为偶数位。"))
        out.append(Row(term: "当位", value: p.dangWei ? "当位\u{FF08}\(yy)居\(p.pos % 2 == 1 ? "奇" : "偶")位\u{FF09}" : "不当位\u{FF08}\(yy)居\(p.pos % 2 == 1 ? "奇" : "偶")位\u{FF09}",
                       note: "阳爻居奇数位、阴爻居偶数位\u{FF0C}叫当位\u{FF1B}反过来叫不当位\u{FF0C}也叫失位。"))
        out.append(Row(term: "得中", value: p.deZhong ? (p.zhongZheng ? "得中 · 又当位\u{FF0C}合称中正" : "得中") : "不居中",
                       note: "二是下卦之中\u{FF0C}五是上卦之中\u{FF1B}居这两位叫得中\u{FF0C}不论阴阳。"))
        out.append(Row(term: "相应", value: "与\(p.corresTitle)" + (p.xianYing ? "有应\u{FF08}一阴一阳\u{FF09}" : "无应\u{FF08}同为\(yy)\u{FF09}"),
                       note: "初与四、二与五、三与上两两相对\u{FF1B}一阴一阳叫有应\u{FF0C}同为阴或同为阳叫无应。"))
        let cheng: String = {
            if p.isYang { return "阳爻\u{FF0C}不说乘刚" }
            var s = p.chengGang ? "乘刚\u{FF08}下面一爻是阳爻\u{FF09}" : p.pos == 1 ? "不乘刚\u{FF08}在最下面\u{FF09}" : "不乘刚\u{FF08}下面一爻是阴爻\u{FF09}"
            if p.chengYang { s += " · 承阳\u{FF08}上面一爻是阳爻\u{FF09}" }
            return s
        }()
        out.append(Row(term: "乘刚", value: cheng, note: "阴爻在阳爻之上叫乘刚\u{FF1B}阴爻在阳爻之下叫承阳。只就阴爻说。"))
        return out
    }

    private func row(_ r: Row) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(r.term).font(Fonts.sys(13, weight: .semibold)).kerning(1).foregroundStyle(accent).frame(width: 34, alignment: .leading)
            VStack(alignment: .leading, spacing: 3) {
                Text(r.value).font(Fonts.song(16.5, bold: true)).foregroundStyle(Ink.text)
                Text(r.note).font(Fonts.sys(13)).lineSpacing(3).foregroundStyle(Ink.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 10)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func footer(_ c: Chapter?) -> some View {
        let key = "line:\(ch).\(pos)"
        let yseg = c.flatMap { GuaPlace.yaoSeg($0, pos: pos) }
        if let s = study.set(key) {
            let n = s.items.filter { !($0.at.ch == ch && $0.at.seg == yseg) }.count
            if n > 0 {
                Button { openSet(key) } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "square.stack.3d.up").font(Fonts.sys(15, weight: .medium)).foregroundStyle(accent).frame(width: 22)
                        Text("这一爻别处还讲到 \(n) 处").font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(Ink.faint)
                    }
                    .padding(.horizontal, 14).padding(.vertical, 12)
                    .background(accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
                    .contentShape(RoundedRectangle(cornerRadius: 12))
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("这一爻别处还讲到 \(n) 处")
                .accessibilityHint("一爻一汇\u{FF1A}爻辞、小象与传文里讲它的各段")
                .accessibilityAddTraits(.isButton)
            }
        }
        if study.card("line") != nil {
            Button { openCard("line") } label: {
                HStack(spacing: 4) {
                    Text("爻辞是什么").font(Fonts.sys(14, weight: .semibold))
                    Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold))
                }
                .foregroundStyle(accent)
                .padding(.horizontal, 12).padding(.vertical, 7)
                .background(accent.opacity(0.1), in: Capsule())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("说明卡\u{FF1A}爻辞")
        }
    }
}

// MARK: 卦画表单

/// 「卦画」表单:上半大卦画——六爻一道一行(上爻在顶),每行爻题与爻辞第一句,点一行去那一爻(带回原处);当前页亮着的爻用主题色。
/// 长按一行(第三期「按住一爻看之卦」):这一行就地展开一小块——「这一爻变(阳变阴),成某卦」+ 那一卦的小卦画与卦名,点了去那一卦;
/// 再长按或点别处收起。只摆结构,不说吉凶、不说之卦主什么。下半是相连的卦。
struct GuaSheetPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let ch: Int
    let accent: Color
    let lit: Set<Int>
    var jump: (StudyPack.Loc) -> Void
    /// 长按展开着的那一爻
    @State private var held: Int?
    /// 有「六爻走一遍」的卦:0 走一遍 · 1 卦画
    @State private var face = 0

    var body: some View {
        ScrollView {
            if let c = pack?.chapter(ch), let g = c.gua {
                VStack(alignment: .leading, spacing: 0) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("卦画 · 第\(Numerals.chinese(ch))卦").font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                        Text(g.fullName.isEmpty ? g.name : g.fullName).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text)
                            .accessibilityAddTraits(.isHeader)
                        Text(walk != nil && face == 0 ? "上卦\(g.upper) · 下卦\(g.lower) · 从最下面一爻往上读" : "上卦\(g.upper) · 下卦\(g.lower) · 点一爻去读它\u{FF0C}按住看它变成什么卦").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                    }
                    .padding(.bottom, 14)
                    if walk != nil {
                        TwoWay(names: ["六爻走一遍", "爻辞与变卦"], selected: face, accent: accent, spokenPrefix: "看法") { i in withAnimation(.easeInOut(duration: 0.2)) { face = i } }
                            .frame(maxWidth: 360).padding(.bottom, 16)
                    }
                    if let w = walk, face == 0 {
                        YaoWalkView(w: w, binary: g.binary, accent: accent, start: lit.min() ?? 1, jump: jump)
                    } else {
                        VStack(spacing: 0) {
                            ForEach((1...6).reversed(), id: \.self) { pos in lineRow(c, g.binary, pos) }
                        }
                    }
                    RelatedGuaView(book: book, pack: pack, study: study, ch: ch, accent: accent, go: jump)
                        .padding(.top, 26)
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, 22).padding(.bottom, 32)
                .frame(maxWidth: .infinity)
                .contentShape(Rectangle())
                .onTapGesture { if held != nil { withAnimation(.easeOut(duration: 0.18)) { held = nil } } }   // 点别处收起
            }
        }
        #if DEBUG
        .onAppear { if let p = ProcessInfo.processInfo.environment["DESK_GUA_HOLD"].flatMap(Int.init), (1...6).contains(p) { face = 1; held = p } }
        #endif
    }

    private var walk: StudyPack.YaoWalk? { study.yaoWalk(ch: ch) }

    private func toggle(_ pos: Int) {
        UIImpactFeedbackGenerator(style: .soft).impactOccurred()
        withAnimation(.easeOut(duration: 0.2)) { held = held == pos ? nil : pos }
        if held == pos, let z = GuaRules.zhi(of: ch, pos: pos) {
            UIAccessibility.post(notification: .announcement, argument: changeLine(pos) + "\u{FF0C}成" + (GuaRules.name(of: z) ?? "") + "卦")
        }
    }

    /// 「这一爻变(阳变阴)」
    private func changeLine(_ pos: Int) -> String {
        let yang = GuaPlace.binary(pack, ch: ch).map { Array($0)[pos - 1] == "1" } ?? true
        return "这一爻变\u{FF08}\(yang ? "阳变阴" : "阴变阳")\u{FF09}"
    }

    @ViewBuilder private func lineRow(_ c: Chapter, _ b: String, _ pos: Int) -> some View {
        let p = GuaRules.analyze(pos, b)
        let seg = GuaPlace.yaoSeg(c, pos: pos)
        let o = seg.flatMap { c.segs[safe: $0]?.o } ?? ""
        let on = lit.contains(pos)
        let open = held == pos
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 14) {
                HexBar(yang: p?.isYang ?? false, width: 72, height: 11, color: on || open ? accent : Ink.faint.opacity(0.6))
                Text(p?.title ?? "").font(Fonts.song(17, bold: true)).foregroundStyle(on || open ? accent : Ink.text).frame(width: 40, alignment: .leading)
                Text(GuaPlace.firstSentence(o)).font(Fonts.song(16)).foregroundStyle(Ink.soft).lineLimit(1)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.vertical, 10)
            .contentShape(Rectangle())
            .onTapGesture {
                if held != nil { withAnimation(.easeOut(duration: 0.18)) { held = nil }; return }   // 展开着时点哪里都先收起
                if let seg { jump(StudyPack.Loc(ch: ch, seg: seg)) }
            }
            .onLongPressGesture(minimumDuration: 0.4) { toggle(pos) }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel([p?.title, p.map { $0.isYang ? "阳爻" : "阴爻" }, on ? "这一页上" : nil, o].compactMap { $0 }.joined(separator: ","))
            .accessibilityHint(seg == nil ? "" : "去读这一爻")
            .accessibilityAddTraits(seg == nil ? [] : .isButton)
            .accessibilityAction { if let seg { jump(StudyPack.Loc(ch: ch, seg: seg)) } }
            .accessibilityAction(named: open ? "收起之卦" : "看这一爻变成什么卦") { toggle(pos) }
            if open, let z = GuaRules.zhi(of: ch, pos: pos) { zhiBlock(pos, z) }
        }
    }

    /// 之卦一小块:一句结构 + 那一卦的小卦画(变的那一爻主题色)与卦名,点了去那一卦。
    private func zhiBlock(_ pos: Int, _ z: Int) -> some View {
        let zb = GuaRules.binary(of: z) ?? ""
        let name = pack?.chapter(z)?.gua?.name ?? GuaRules.name(of: z) ?? ""
        let full = pack?.chapter(z)?.gua?.fullName ?? name
        return Button { jump(StudyPack.Loc(ch: z)) } label: {
            HStack(spacing: 14) {
                HexFigure(binary: zb, width: 30, bar: 4, gap: 3) { $0 == pos ? accent : Ink.text.opacity(0.7) }
                VStack(alignment: .leading, spacing: 4) {
                    Text(changeLine(pos) + "\u{FF0C}成").font(Fonts.sys(13.5)).foregroundStyle(Ink.soft)
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(name).font(Fonts.song(20, bold: true)).foregroundStyle(Ink.text)
                        if full != name { Text(full).font(Fonts.song(14)).foregroundStyle(Ink.soft) }
                        Text("第\(Numerals.chinese(z))卦").font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                    }
                }
                Spacer(minLength: 0)
                HStack(spacing: 3) {
                    Text("去这一卦").font(Fonts.sys(13, weight: .semibold))
                    Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold))
                }
                .foregroundStyle(accent)
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .background(accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
            .contentShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .padding(.leading, 86).padding(.bottom, 10)
        .transition(.opacity.combined(with: .move(edge: .top)))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(changeLine(pos) + "\u{FF0C}成\(name)卦\u{FF0C}\(full)\u{FF0C}第\(Numerals.chinese(z))卦")
        .accessibilityHint("去这一卦")
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 相连的卦

/// 综、错、互(算出来的)与卦序前后各一块(小卦画 + 卦名 + 关系字),点了去那一卦;自综 / 自互的写「是它自己」不列入口。
/// 下面三行极短的说明,再下面序卦、杂卦说这一卦的那一句(点了去那一处)。只摆结构。
struct RelatedGuaView: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let ch: Int
    let accent: Color
    var go: (StudyPack.Loc) -> Void

    private struct Link: Hashable { var rel: String; var spoken: String; var n: Int }

    var body: some View {
        if let l = GuaRules.links(of: ch) {
            let selfZong = l.zong == ch, selfHu = l.hu == ch
            let links: [Link] = [
                selfZong ? nil : Link(rel: "综", spoken: "综卦", n: l.zong),
                Link(rel: "错", spoken: "错卦", n: l.cuo),
                selfHu ? nil : Link(rel: "互", spoken: "互卦", n: l.hu),
                ch > 1 ? Link(rel: "前", spoken: "卦序上一卦", n: ch - 1) : nil,
                ch < 64 ? Link(rel: "后", spoken: "卦序下一卦", n: ch + 1) : nil,
            ].compactMap { $0 }
            VStack(alignment: .leading, spacing: 12) {
                Text("相连的卦").font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(accent)
                    .accessibilityAddTraits(.isHeader)
                HStack(spacing: 8) {   // 块不撑满:乾坤只有两块时也是小块
                    ForEach(links, id: \.self) { k in block(k) }
                }
                VStack(alignment: .leading, spacing: 4) {
                    note("综", selfZong ? "整卦倒过来 · 综卦是它自己" : "整卦倒过来")
                    note("错", "六爻阴阳全反")
                    note("互", "取二三四爻为下卦、三四五爻为上卦" + (selfHu ? "\u{FF0C}互卦是它自己" : ""))
                }
                .padding(.top, 2)
                let xu = GuaPlace.saying(study, pack, gua: ch, slug: "xugua")
                let za = GuaPlace.saying(study, pack, gua: ch, slug: "zagua")
                if xu != nil || za != nil {
                    VStack(alignment: .leading, spacing: 8) {
                        if let xu { saying("序卦", xu) }
                        if let za { saying("杂卦", za) }
                    }
                    .padding(.top, 6)
                }
            }
        }
    }

    private func block(_ k: Link) -> some View {
        let b = GuaRules.binary(of: k.n) ?? ""
        let name = pack?.chapter(k.n)?.gua?.name ?? GuaRules.name(of: k.n) ?? ""
        return Button { go(StudyPack.Loc(ch: k.n)) } label: {
            VStack(spacing: 6) {
                HexFigure(binary: b, width: 24, bar: 3, gap: 2.4) { _ in Ink.text.opacity(0.75) }
                Text(name).font(Fonts.song(name.count > 1 ? 14 : 16, bold: true)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.7)
                Text(k.rel).font(Fonts.sys(11, weight: .semibold)).foregroundStyle(accent)
            }
            .frame(maxWidth: 84)
            .padding(.vertical, 10)
            .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))
            .contentShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(k.spoken):\(name)")
        .accessibilityHint("去这一卦")
        .accessibilityAddTraits(.isButton)
    }

    private func note(_ k: String, _ s: String) -> some View {
        (Text(k + "\u{FF1A}").foregroundStyle(accent) + Text(s).foregroundStyle(Ink.soft))
            .font(Fonts.sys(13))
    }

    private func saying(_ title: String, _ at: StudyPack.Loc) -> some View {
        Button { go(at) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(title).font(Fonts.sys(12, weight: .semibold)).kerning(1).foregroundStyle(accent).frame(width: 30, alignment: .leading)
                Text(at.k ?? "").font(Fonts.song(16)).lineSpacing(4).foregroundStyle(Ink.text).multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(title)说\u{FF1A}\(at.k ?? "")")
        .accessibilityHint("去\(title)那一处")
        .accessibilityAddTraits(.isButton)
    }
}
