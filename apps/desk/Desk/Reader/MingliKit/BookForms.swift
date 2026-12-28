import SwiftUI
import UIKit

// 进阶书各自的「形」(规格 docs/desk-mingli-interactive-design.md §5,第 4 批;数据 docs/desk-reading-spec.md §6.11):
//   子平真诠 · 取格四步(MingliGeju)      穷通宝鉴 · 调候矩阵(组包 tiaohou)      三命通会 · 日时表(读法包 outline matrix + 五鼠遁)
//   五行大义 · 五行配属总图(读法包 xing peishu)      李虚中命书 · 甲子轮当目录(xing jiazi)      渊海子平 · 歌诀卡(xing gejue)
// 书首页上是一块「这本书的形」,读原文时(穷通页脚「丙日 · 正月」)与概念卡「格局」开的是同一个视图(§1 第 5 条);
// 规矩照底座件库:轻点 = 详情(件下一张小卡 + 「读这一段 ›」),拨 / 选 = 换参数;只排原书的结构,不出判断。

/// 一本书的形是哪一种。
enum MingliForm: String, CaseIterable {
    case geju, tiaohou, rishi, peishu, jiazi, gejue
    /// 第 5 批:增删卜易的八宫六十四卦盘、梅花易数的先天数环与起卦三步。
    case guagong, qigua
    /// 第 5 批后半:神峰通考的辟谬 → 立说对照、命理探原的全书门目与起例入口。
    case bolun, qili
    /// 第 5 批收尾:紫微斗数全书的十二宫安星(ZiweiKit.swift;规则表随 App 带)。
    case ziwei

    /// 这本书有哪一种形(数据不在就 nil,书首页照旧排结构图)。
    @MainActor static func of(_ book: String) -> MingliForm? {
        let st = StudyStore.pack(book)
        switch book {
        case "zhenquan": return .geju
        case "qiongtong": return BaseStore.shared.pack(for: book)?.tiaohou == nil ? nil : .tiaohou
        case "sanming": return st.flatMap(RishiTable.outline) == nil ? nil : .rishi
        case "wuxingdayi": return st?.xing?.kind == "peishu" ? .peishu : nil
        case "lixuzhong": return st?.xing?.kind == "jiazi" ? .jiazi : nil
        case "yuanhai": return st?.xing?.kind == "gejue" ? .gejue : nil
        case "zengshan": return st?.guali.isEmpty == false ? .guagong : nil
        case "meihua": return st?.meihua.isEmpty == false ? .qigua : nil
        case "shenfeng": return st?.bolun == nil ? nil : .bolun
        case "tanyuan": return st?.qili == nil ? nil : .qili
        case ZiweiRules.book: return ZiweiRules.table == nil ? nil : .ziwei
        default: return nil
        }
    }
    var title: String {
        switch self {
        case .geju: return "取格四步"
        case .tiaohou: return "调候矩阵"
        case .rishi: return "日时表"
        case .peishu: return "五行配属"
        case .jiazi: return "六十甲子 · 卷上目录"
        case .gejue: return "歌诀卡 · 地支藏遁歌"
        case .guagong: return "八宫六十四卦"
        case .qigua: return "先天数 · 起卦三步"
        case .bolun: return "辟谬 → 立说"
        case .qili: return "全书门目 · 起例"
        case .ziwei: return "十二宫安星"
        }
    }
    var note: String {
        switch self {
        case .geju: return "全书从月令下手：日主、月令、藏干谁透，到格名为止；每一步落到讲它的那一章。不论成败高低。"
        case .tiaohou: return "全书是一张十干 × 十二月的表：此干生于此月，原书先取什么、次取什么。格里只排原书，不断命。"
        case .rishi: return "卷八、卷九「某日某时」七百二十条：先选日干，再在六日 × 十二时里点一格；格里是时柱（五鼠遁排出）。"
        case .peishu: return "原书讲配属的几段排成一张表：每格是原书的字，点格看原文；点五行看它一列。"
        case .jiazi: return "卷上逐条论六十甲子：点一旬展开，点一柱看它的纳音，再「读这一条」。"
        case .gejue: return "「子宫癸水在其中」十二句，一句一支：对着藏干柱读，或遮住背一背。"
        case .guagong: return "装卦先认宫：八宫各八卦，本宫起、一世到五世、游魂、归魂。点一卦看它的宫与世应、六爻怎么装，与书里以它为本卦的卦例。只摆卦，不断卦。"
        case .qigua: return "书中占例给的数：先除八得上卦，加时再除八得下卦，总数除六得动爻。点一例看数落到环上哪一卦；段里的「演算」走完全程。只演算，不断卦。"
        case .bolun: return "这部书以辟谬立身：前十一篇先驳五星、合婚、子平旧格，再立动静、盖头、六亲、病药诸说。左列他驳的，右列他立的，点一条看原文。"
        case .qili: return "1937 年订正本：分卷上、卷下，以门统篇，卷首诸序与书末两跋另列。起例门讲年月日时、大运、命宫小限诸般怎么起，点一种照书中的例走一遍。"
        case .ziwei: return ZiweiText.note
        }
    }
    /// 换掉书首页原来的结构图(真诠、穷通、三命);别的排在结构图前面,结构图照旧。
    var replacesOutline: Bool { self == .geju || self == .tiaohou || self == .rishi }
    /// 书首页上只放入口(点开整页):歌诀卡。
    var isEntry: Bool { self == .gejue || self == .ziwei }
}

// MARK: 书首页那一块

/// 书首页「这本书的形」:题 + 一句交代 + 件。open:去书里某处(跨书的 Loc 带 book);more:整页打开(表单一层 .form)。
struct MingliFormCard: View {
    let book: BookInfo
    let pack: BookPack
    let form: MingliForm
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    var more: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                Text("这本书的形").font(Fonts.sys(12.5, weight: .semibold)).kerning(1.5).foregroundStyle(accent).accessibilityHidden(true)
                Text(form.title).font(Fonts.song(21, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                Text(form.note).font(Fonts.sys(13.5)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
            }
            if form == .ziwei {
                ZiweiEntry(accent: accent) { more("ziwei") }
            } else if form.isEntry {
                GejueEntry(book: book, accent: accent) { more("gejue") }
            } else {
                MingliFormBody(book: book, pack: pack, form: form, focus: nil, accent: accent, open: open)
                KitFoot()
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Ink.line, lineWidth: 0.5))
    }
}

/// 形的件本身(书首页那一块与表单整页共用)。focus:表单里一打开就停在哪一格(「甲:寅」)。
struct MingliFormBody: View {
    let book: BookInfo
    let pack: BookPack
    let form: MingliForm
    var focus: String?
    let accent: Color
    var open: (StudyPack.Loc) -> Void

    var body: some View {
        let st = StudyStore.pack(book.id)
        switch form {
        case .geju: GejuSteps(accent: accent, here: book.id, open: open)
        case .tiaohou:
            if let b = BaseStore.shared.pack(for: book.id), let t = b.tiaohou { TiaohouPage(t: t, years: b.year, accent: accent, focus: focus, open: open) }
        case .rishi:
            if let o = st.flatMap(RishiTable.outline) { RishiTable(outline: o, accent: accent, open: open) }
        case .peishu:
            if let x = st?.xing { PeishuChart(x: x, pack: pack, accent: accent, open: open) }
        case .jiazi:
            if let x = st?.xing, let ch = x.ch, let items = x.items {
                JiaziWheel(selected: formDebugPick.flatMap { GanzhiRules.isValidGanZhi($0) ? $0 : nil }, accent: accent, entry: { gz in
                    guard let it = items[gz] else { return nil }
                    let o = pack.chapter(ch)?.segs[safe: it.seg]?.o ?? it.k
                    return JiaziWheel.Entry(head: it.k, text: o) { open(StudyPack.Loc(ch: ch, seg: it.seg, k: it.k)) }
                })
            }
        case .gejue:
            if let x = st?.xing { GejueCard(x: x, accent: accent, open: open) }
        case .guagong:
            if let g = st?.guali, !g.isEmpty { GuaGongBoard(guali: g, pack: pack, accent: accent, open: open) }
        case .qigua:
            if let m = st?.meihua, !m.isEmpty { MeihuaForm(list: m, pack: pack, accent: accent, open: open) }
        case .bolun:
            if let b = st?.bolun { BolunBoard(b: b, speakers: st?.speakers ?? [:], pack: pack, accent: accent, open: open) }
        case .qili:
            if let q = st?.qili { QiliForm(q: q, pack: pack, accent: accent, focus: focus, open: open) }
        case .ziwei:
            ZiweiBoard(pack: pack, accent: accent, focus: focus, open: open)
        }
    }
}

/// 表单整页(从阅读页、书首页的入口开):题、交代、件。
struct MingliFormPage: View {
    let book: BookInfo
    let pack: BookPack
    let key: String
    let accent: Color
    var jump: (StudyPack.Loc) -> Void

    var body: some View {
        let parts = key.split(separator: ":", maxSplits: 1).map(String.init)
        if MingliForm(rawValue: parts.first ?? "") == .ziwei {
            // 十二宫安星自带整页:题下只一行「怎么安 ›」,盘紧跟在题下;手机上回放条钉在底边(ZiweiBoard.pageBody)
            ZiweiBoard(pack: pack, accent: accent, focus: parts.count > 1 ? parts[1] : nil, page: true, open: jump)
        } else if let form = MingliForm(rawValue: parts.first ?? "") {
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        Text(form.title).font(Fonts.song(24, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                        Text(form.note).font(Fonts.sys(14)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
                        MingliFormBody(book: book, pack: pack, form: form, focus: parts.count > 1 ? parts[1] : nil, accent: accent, open: jump)
                        KitFoot().id("formEnd")
                    }
                    .frame(maxWidth: 820, alignment: .leading)
                    .padding(.horizontal, 20).padding(.vertical, 22)
                    .frame(maxWidth: .infinity)
                }
                #if DEBUG
                // 调试:DESK_FORM_AT=end 一打开滚到底(截图看格名 / 详情用)
                .task {
                    guard ProcessInfo.processInfo.environment["DESK_FORM_AT"] == "end" else { return }
                    try? await Task.sleep(nanoseconds: 1_200_000_000)
                    proxy.scrollTo("formEnd", anchor: .bottom)
                }
                #endif
            }
        }
    }
}

// MARK: 共用的小件

/// 调试:DESK_FORM_PICK=<值> 一打开就把形拨到某个状态(截图用;各件自己认值的写法,见各件的 .task)。正式版恒为 nil。
var formDebugPick: String? {
    #if DEBUG
    ProcessInfo.processInfo.environment["DESK_FORM_PICK"]
    #else
    nil
    #endif
}

/// 「读这一段 ›」一类的去原文钮。
struct FormGoButton: View {
    let title: String
    let accent: Color
    var prominent = false
    var action: () -> Void
    var body: some View {
        Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); action() } label: {
            HStack(spacing: 4) {
                Text(title).font(Fonts.sys(13.5, weight: .semibold, grow: Fonts.growGrid))
                Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold, grow: Fonts.growGrid)).accessibilityHidden(true)
            }
            .foregroundStyle(prominent ? .white : accent)
            .padding(.horizontal, 12).frame(minHeight: 40)
            .background(prominent ? accent : accent.opacity(0.1), in: Capsule())
            .padding(.vertical, 2)
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }
}

/// 原文一句(宋体、左边一道竖线)。
func formQuote(_ q: String, accent: Color, size: CGFloat = 16) -> some View {
    Text("\u{300C}" + q + "\u{300D}").font(Fonts.song(size, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineSpacing(3)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.leading, 10)
        .overlay(alignment: .leading) { RoundedRectangle(cornerRadius: 1.5).fill(accent.opacity(0.55)).frame(width: 3) }
}

/// 某本书第几章的叫法:「第九章《论用神》」(那本书在本机才有题)。
@MainActor func formChapterName(_ book: String, _ ch: Int) -> String {
    let t = CrossBook.pack(book)?.chapter(ch)?.title
    return "第" + Numerals.chinese(ch) + "章" + (t.map { "\u{300A}" + $0 + "\u{300B}" } ?? "")
}

// MARK: 子平真诠 · 取格四步

/// 取格四步:日主 → 月令 → 藏干谁透 → 格名;每一步一行「原书：……第几章 ›」。下面一排八格,当前这一格亮,点了进讲它的章。
/// here:宿主这本书(真诠自己的书首页不带 book,别处的概念卡带 book: zhenquan 跨书去)。
struct GejuSteps: View {
    let accent: Color
    var here: String? = nil
    var open: ((StudyPack.Loc) -> Void)?
    @State private var day: String
    @State private var month: String
    @State private var tou: [String]
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    static let book = "zhenquan"
    /// 八格(加杂格)讲在哪一章:目录式的一排。
    static let ges: [(String, Int)] = [("正官", 32), ("财", 34), ("印绶", 36), ("食神", 38), ("偏官", 40), ("伤官", 42), ("阳刃", 44), ("建禄月劫", 46), ("杂格", 48)]

    init(day: String = "甲", month: String = "寅", tou: [String] = [], accent: Color, here: String? = nil, open: ((StudyPack.Loc) -> Void)?) {
        self.accent = accent
        self.here = here
        self.open = open
        let d = GanzhiRules.isGan(day) ? day : "甲", m = GanzhiRules.isZhi(month) ? month : "寅"
        _day = State(initialValue: d)
        _month = State(initialValue: m)
        _tou = State(initialValue: tou.filter { (GanzhiRules.cangGan(m) ?? []).contains($0) })
    }

    private func loc(_ ch: Int, seg: Int? = nil, k: String? = nil) -> StudyPack.Loc {
        StudyPack.Loc(ch: ch, seg: seg, k: k, book: here == Self.book ? nil : Self.book)
    }

    var body: some View {
        if let r = MingliGeju.determine(dayGan: day, monthZhi: month, tou: tou) {
            VStack(alignment: .leading, spacing: 0) {
                step(1, "日主是谁", src: ("以日干配月令地支", 9, 0)) {
                    EvenRows {
                        ForEach(GanzhiRules.gan, id: \.self) { g in
                            PickCell(text: g, color: gColor(g), selected: g == day, accent: accent, spoken: "日主" + FW.comma + g) {
                                withAnimation(KitMotion.anim(reduce, 0.3)) { day = g; tou = [] }
                            }
                        }
                    }
                }
                step(2, "生在哪个月", aside: "月支即「月令」", src: ("八字用神，专求月令", 9, 0)) {
                    EvenRows(minItem: 50) {
                        ForEach(MingliTables.monthOrder, id: \.self) { z in
                            PickCell(text: z, sub: MingliTables.monthName(z), color: gColor(z), selected: z == month, accent: accent,
                                     spoken: "月令" + FW.comma + z + FW.comma + (MingliTables.monthName(z) ?? ""), size: 19) {
                                withAnimation(KitMotion.anim(reduce, 0.3)) { month = z; tou = [] }
                            }
                        }
                    }
                }
                step(3, month + "里藏着谁、谁透出来", aside: "点一下 = 它透到了年、月、时干上",
                     src: r.zaqi ? ("透干会取其清者用之", 17, 0) : ("月令所藏不一，而用神遂有变化", 11, 0)) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) { ForEach(r.cang, id: \.gan) { c in cangButton(c, isMain: c == r.main) } }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text(BHAttr.text(reasonLine(r), accent: accent, boldColor: Ink.text)).font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                GejuResultCard(r: r, accent: accent, here: here, open: open)
                GejuGeRow(ge: r.ge.ch, accent: accent, here: here, open: open)
                if !r.notes.isEmpty { GejuNotes(keys: r.notes) }
            }
            .task {
                // DESK_FORM_PICK=丙:申:壬(日主:月令:透干)
                guard let v = formDebugPick?.split(separator: ":").map(String.init), v.count >= 2, GanzhiRules.isGan(v[0]), GanzhiRules.isZhi(v[1]) else { return }
                day = v[0]; month = v[1]; tou = v.count > 2 ? v[2].map(String.init) : []
            }
        }
    }

    /// 一步:拆成自己的视图(GejuStepRow),这里只交参数——整段写在 body 里调试版栈会撑满(见 GejuResultCard)。
    private func step<C: View>(_ n: Int, _ title: String, aside: String? = nil, src: (String, Int, Int), @ViewBuilder _ content: () -> C) -> GejuStepRow<C> {
        GejuStepRow(n: n, title: title, aside: aside, k: src.0, ch: src.1, seg: src.2, accent: accent, to: open.map { o in { o(loc(src.1, seg: src.2, k: src.0)) } }, content: content())
    }

    private func cangButton(_ c: MingliGeju.Cang, isMain: Bool) -> some View {
        Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.anim(reduce, 0.3)) { if tou.contains(c.gan) { tou.removeAll { $0 == c.gan } } else { tou.append(c.gan) } }
        } label: {
            VStack(spacing: 2) {
                Text(c.role).font(Fonts.sys(10.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                Text(c.gan).font(Fonts.song(22, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(c.gan))
                Text(c.shishen).font(Fonts.sys(12, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                Text(c.tou ? "已透" : "未透").font(Fonts.sys(10.5, weight: c.tou ? .bold : .regular, grow: Fonts.growGrid)).foregroundStyle(c.tou ? accent : Ink.faint)
            }
            .frame(maxWidth: 150, minHeight: 88)
            .background(c.tou ? accent.opacity(0.14) : Ink.paper.opacity(0.6), in: RoundedRectangle(cornerRadius: 10))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(isMain ? accent.opacity(0.75) : Ink.line, lineWidth: isMain ? 1.6 : 0.5))
            .overlay(alignment: .top) {
                if isMain {
                    Text("作主").font(Fonts.sys(9.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                        .padding(.horizontal, 6).padding(.vertical, 1).background(accent, in: Capsule()).offset(y: -8)
                        .transition(.opacity)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(c.role + c.gan + FW.comma + c.shishen + (isMain ? FW.comma + "作主" : ""))
        .accessibilityValue(c.tou ? "已透" : "未透")
        .accessibilityHint("点一下切换透与不透")
        .accessibilityAddTraits(.isButton)
    }

    private func reasonLine(_ r: MingliGeju.Result) -> String {
        var s: String = MingliGeju.reasonText(r.reason) + FW.colon + "**" + r.main.gan + "**" + FW.comma + "对日主" + r.dayGan + "是**" + r.main.shishen + "**" + FW.period
        if r.kind == .yangren { s += "而" + r.monthZhi + "正是" + r.dayGan + "的「禄前一位」——阳干到了这个位置\u{FF0C}原书不叫劫、叫**刃**。" }
        return s
    }

}

/// 取格四步的一步:左边序号与一道竖线串起四步,右边题、件、出处(「原书：「八字用神，专求月令」第九章《论用神》›」)。
struct GejuStepRow<C: View>: View {
    let n: Int
    let title: String
    var aside: String?
    let k: String
    let ch: Int
    let seg: Int
    let accent: Color
    var to: (() -> Void)?
    let content: C

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            VStack(spacing: 0) {
                Text(Numerals.chinese(n)).font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                    .frame(width: 24, height: 24).background(accent.opacity(0.8), in: Circle())
                Rectangle().fill(accent.opacity(0.25)).frame(width: 2).frame(maxHeight: .infinity)
            }
            .frame(width: 24)
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(title).font(Fonts.sys(15, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                    if let aside { Text(aside).font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).lineLimit(2) }
                }
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isHeader)
                content
                GejuSrcLine(k: k, ch: ch, accent: accent, to: to)
            }
            .padding(.bottom, 16)
        }
    }
}

/// 「原书：「……」第几章《……》›」
struct GejuSrcLine: View {
    let k: String
    let ch: Int
    let accent: Color
    var to: (() -> Void)?
    var body: some View {
        let label: String = "原书" + FW.colon + "\u{300C}" + k + "\u{300D}" + formChapterName(GejuSteps.book, ch)
        if let to {
            Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); to() } label: {
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(label).font(Fonts.sys(12.5, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(accent)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent).accessibilityHidden(true)
                }
                .frame(minHeight: 32, alignment: .leading).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("去读原书这一段")
        } else {
            Text(label).font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
        }
    }
}

/// 取格四步的第四步:格名、顺逆、兼格、《论用神》那一句、去讲它的那一章。拆成自己的视图:真诠书首页这一页嵌得深,
/// 整段写在一个 body 里,调试版的栈会在这里撑满(2026-12-11 走查踩到)。
struct GejuResultCard: View {
    let r: MingliGeju.Result
    let accent: Color
    var here: String?
    var open: ((StudyPack.Loc) -> Void)?

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Text(Numerals.chinese(4)).font(Fonts.sys(12, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                .frame(width: 24, height: 24).background(accent, in: Circle()).frame(width: 24)
            VStack(alignment: .leading, spacing: 8) {
                Text("所以这一格叫").font(Fonts.sys(15, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(r.ge.name).font(Fonts.song(26, bold: true, grow: Fonts.growGrid)).foregroundStyle(accent)
                        .id(r.ge.name).transition(.opacity)
                    Text(r.ge.use + "用").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                        .padding(.horizontal, 8).padding(.vertical, 2).overlay(Capsule().stroke(Ink.line, lineWidth: 1))
                }
                .accessibilityElement(children: .combine)
                if !r.jian.isEmpty { Text(jianLine).font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft) }
                if let q = MingliGeju.shunNiQuote[r.ge.name] {
                    VStack(alignment: .leading, spacing: 3) {
                        formQuote(q, accent: accent, size: 15.5)
                        Text("\u{300A}论用神\u{300B}· 原书语\u{FF0C}照录").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).padding(.leading, 13)
                    }
                    .accessibilityElement(children: .combine)
                }
                if let open {
                    let to = StudyPack.Loc(ch: r.ge.ch, seg: nil, k: nil, book: here == GejuSteps.book ? nil : GejuSteps.book)
                    FormGoButton(title: "读" + formChapterName(GejuSteps.book, r.ge.ch), accent: accent, prominent: true) { open(to) }
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
        }
        .onChange(of: r.ge.name) { _, n in UIAccessibility.post(notification: .announcement, argument: "格名" + FW.colon + n) }
    }
    private var jianLine: String {
        let parts: [String] = r.jian.map { $0.gan + "\u{FF08}" + $0.shishen + "\u{FF09}" }
        return "兼" + FW.colon + parts.joined(separator: FW.dun)
    }
}

/// 原书论格的九章一排:当前这一格亮,点了进讲它的章。
struct GejuGeRow: View {
    let ge: Int
    let accent: Color
    var here: String?
    var open: ((StudyPack.Loc) -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("原书论格的九章").font(Fonts.sys(12, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(Ink.faint).accessibilityHidden(true)
            ChipFlow(spacing: 6) {
                ForEach(GejuSteps.ges, id: \.1) { item in chip(item.0, item.1) }
            }
        }
        .padding(.top, 12).padding(.leading, 34)
    }
    private func chip(_ name: String, _ ch: Int) -> some View {
        let on: Bool = ch == ge
        let to = StudyPack.Loc(ch: ch, seg: nil, k: nil, book: here == GejuSteps.book ? nil : GejuSteps.book)
        let spoken: String = name + "格" + FW.comma + formChapterName(GejuSteps.book, ch)
        return Button { if let open { UIImpactFeedbackGenerator(style: .light).impactOccurred(); open(to) } } label: {
            Text(name).font(Fonts.sys(13, weight: on ? .bold : .medium, grow: Fonts.growGrid))
                .foregroundStyle(on ? Color.white : Ink.soft)
                .padding(.horizontal, 10).frame(minHeight: 34)
                .background(on ? accent : Ink.paper.opacity(0.7), in: Capsule())
                .overlay(Capsule().stroke(on ? accent : Ink.line, lineWidth: 0.5))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .disabled(open == nil)
        .accessibilityLabel(spoken)
        .accessibilityValue(on ? "就是这一格" : "")
    }
}

/// 这一格的说明(MingliGeju.notes,与站内 GEJU_NOTES 逐字一致)。
struct GejuNotes: View {
    let keys: [String]
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(keys, id: \.self) { k in
                if let n = MingliGeju.notes[k] { note(n) }
            }
        }
        .padding(.top, 12).padding(.leading, 34)
    }
    private func note(_ n: MingliGeju.Note) -> some View {
        let src: String = "「" + n.quote + "」" + formChapterName(GejuSteps.book, n.ch)
        return VStack(alignment: .leading, spacing: 4) {
            Text(FW.zh(n.say)).font(Fonts.sys(14, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            Text(src).font(Fonts.song(13.5, grow: Fonts.growGrid)).lineSpacing(3).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.leading, 10)
        .overlay(alignment: .leading) { Rectangle().fill(Ink.line).frame(width: 2) }
        .accessibilityElement(children: .combine)
    }
}

// MARK: 穷通宝鉴 · 调候矩阵

/// 十干 × 十二月:格里大字是首选、小字是次选,各着五行色;右上角三角 = 「两说」(原书前后说法不一,13 格);
/// 点格 → 十字高亮 + 详情(原文那一句、两说的交代、读这一句 / 从这一节读起);上方按天干反查(「哪些格取丙」,其余淡出)、
/// 季节色带。iPhone 上十二列放不下:行头钉住、格子横滑,右缘渐隐提示(不裁)。
struct TiaohouMatrix: View {
    let t: BasePack.Tiaohou
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    @State private var sel: String?          // 「甲|寅」
    @State private var find: String?
    @Environment(\.horizontalSizeClass) private var hsc

    init(t: BasePack.Tiaohou, accent: Color, focus: String? = nil, open: @escaping (StudyPack.Loc) -> Void) {
        self.t = t; self.accent = accent; self.open = open
        let f = focus.map { $0.replacingOccurrences(of: ":", with: "|") }
        _sel = State(initialValue: f.flatMap { k in t.cells.contains { "\($0.gan)|\($0.zhi)" == k } ? k : nil })
    }

    static let months = MingliTables.monthOrder          // 寅 … 丑
    static let seasons: [(String, String)] = [("春", "木"), ("夏", "火"), ("秋", "金"), ("冬", "水")]
    private var cellW: CGFloat { hsc == .regular ? 54 : 44 }
    private let cellH: CGFloat = 52
    private let headW: CGFloat = 46

    private func cell(_ g: String, _ z: String) -> BasePack.Tiaohou.Cell? { t.cell(gan: g, zhi: z) }
    private var selCell: BasePack.Tiaohou.Cell? {
        guard let s = sel else { return nil }
        let p = s.split(separator: "|").map(String.init)
        return p.count == 2 ? cell(p[0], p[1]) : nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            finder
            ScrollViewReader { proxy in
                HStack(alignment: .top, spacing: 0) {
                    rowHeads
                    FadeScroll { grid }
                }
                .onAppear {
                    guard let s = selCell else { return }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { withAnimation { proxy.scrollTo("col:" + s.zhi, anchor: .center) } }
                }
            }
            legend
            detail
        }
        .task { if let v = formDebugPick, v.hasPrefix("find="), GanzhiRules.isGan(String(v.dropFirst(5))) { find = String(v.dropFirst(5)) } }
    }

    // —— 反查 ——
    private var finder: some View {
        VStack(alignment: .leading, spacing: 6) {
            kitLabel("按天干反查\u{FF1A}哪些格取它")
            EvenRows(minItem: 24) {
                ForEach(GanzhiRules.gan, id: \.self) { g in
                    PickCell(text: g, color: gColor(g), selected: find == g, accent: accent, spoken: "反查" + FW.comma + "取" + g + "的格", size: 18) {
                        withAnimation(KitMotion.fade(0.22)) { find = find == g ? nil : g }
                    }
                }
            }
            if let f = find {
                let hit = t.cells.filter { $0.yong.contains(f) }
                let first = hit.filter { $0.yong.first == f }.count
                let by = Self.seasons.enumerated().map { i, s in s.0 + " \(hit.filter { (Self.months.firstIndex(of: $0.zhi) ?? 0) / 3 == i }.count)" }
                Text("取" + f + "的 \(hit.count) 格\u{FF08}其中首选 \(first) 格\u{FF09}" + FW.colon + by.joined(separator: " · "))
                    .font(Fonts.sys(13, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                    .fixedSize(horizontal: false, vertical: true)
                    .transition(.opacity)
            }
        }
    }

    // —— 行头(钉住,点了进那一干的章)——
    private var rowHeads: some View {
        VStack(spacing: 0) {
            Color.clear.frame(width: headW, height: 18 + 36)
            ForEach(0..<10, id: \.self) { i in rowHead(i) }
        }
    }

    private func rowHead(_ i: Int) -> some View {
        let g: String = GanzhiRules.gan[i]
        let wx: String = GanzhiRules.ganWuxing(g) ?? ""
        let on: Bool = sel?.hasPrefix(g + "|") == true
        let to = StudyPack.Loc(ch: i + 2, seg: nil, k: nil, book: t.book)
        let spoken: String = g + "日" + FW.comma + "去读\u{300A}论" + g + wx + "\u{300B}"
        return Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); open(to) } label: {
            VStack(spacing: 0) {
                Text(g).font(Fonts.song(20, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(g))
                Text(wx).font(Fonts.sys(9.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            .frame(width: headW, height: cellH)
            .background(on ? accent.opacity(0.1) : Color.clear)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spoken)
    }

    // —— 格子 ——
    private var grid: some View {
        VStack(spacing: 0) {
            // 季节色带
            HStack(spacing: 0) {
                ForEach(Self.seasons, id: \.0) { s in
                    Text(s.0).font(Fonts.sys(10.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(s.1))
                        .frame(width: cellW * 3, height: 16)
                        .background(WuxingColor.of(s.1).opacity(0.14), in: RoundedRectangle(cornerRadius: 4))
                        .padding(.horizontal, 1)
                }
            }
            .frame(height: 18)
            .accessibilityHidden(true)
            HStack(spacing: 0) {
                ForEach(Self.months, id: \.self) { z in
                    let on = sel?.hasSuffix("|" + z) == true
                    VStack(spacing: 0) {
                        Text(MingliTables.monthName(z) ?? z).font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineLimit(1).minimumScaleFactor(0.7)
                        Text(z).font(Fonts.song(12, grow: Fonts.growGrid)).foregroundStyle(gColor(z))
                    }
                    .frame(width: cellW, height: 36)
                    .background(on ? accent.opacity(0.1) : .clear)
                    .id("col:" + z)
                    .accessibilityHidden(true)
                }
            }
            ForEach(GanzhiRules.gan, id: \.self) { g in
                HStack(spacing: 0) { ForEach(Self.months, id: \.self) { z in cellView(g, z) } }
            }
        }
    }

    @ViewBuilder private func cellView(_ g: String, _ z: String) -> some View {
        let key = g + "|" + z
        let c = cell(g, z)
        let isSel = sel == key
        let cross = !isSel && (sel?.hasPrefix(g + "|") == true || sel?.hasSuffix("|" + z) == true)
        let dim = find.map { f in !(c?.yong.contains(f) ?? false) } ?? false
        let ring = find.map { f in c?.yong.first == f } ?? false
        Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.18)) { sel = isSel ? nil : key }
        } label: {
            ZStack(alignment: .topTrailing) {
                VStack(spacing: 1) {
                    if let c, let f = c.yong.first {
                        Text(f).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(f))
                        HStack(spacing: 1) {
                            ForEach(Array(c.yong.dropFirst().enumerated()), id: \.offset) { _, y in
                                Text(y).font(Fonts.song(11.5, grow: Fonts.growGrid)).foregroundStyle(gColor(y).opacity(0.8))
                            }
                        }
                        .frame(height: 13)
                    }
                }
                .frame(width: cellW, height: cellH)
                if c?.unsure != nil {
                    Path { p in p.move(to: CGPoint(x: 0, y: 0)); p.addLine(to: CGPoint(x: 10, y: 0)); p.addLine(to: CGPoint(x: 10, y: 10)); p.closeSubpath() }
                        .fill(Ink.cinnabar)
                        .frame(width: 10, height: 10)
                        .padding(3)
                }
            }
            .background(isSel ? accent.opacity(0.2) : cross ? accent.opacity(0.07) : .clear)
            .overlay(Rectangle().stroke(isSel ? accent.opacity(0.8) : ring ? gColor(find ?? "").opacity(0.8) : Ink.line.opacity(0.6), lineWidth: isSel || ring ? 1.4 : 0.5))
            .opacity(dim ? 0.22 : 1)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spoken(g, z, c))
        .accessibilityValue(isSel ? "已选" : "")
    }

    private func spoken(_ g: String, _ z: String, _ c: BasePack.Tiaohou.Cell?) -> String {
        guard let c else { return g + "日" + (MingliTables.monthName(z) ?? z) + FW.comma + "无" }
        var s = g + "日" + c.month + FW.comma + "首选" + (c.yong.first ?? "")
        if c.yong.count > 1 { s += FW.comma + "次选" + c.yong.dropFirst().joined(separator: FW.dun) }
        if c.unsure != nil { s += FW.comma + "两说" }
        return s
    }

    private var legend: some View {
        HStack(spacing: 14) {
            Text("大字首选 · 小字次选").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            HStack(spacing: 4) {
                Path { p in p.move(to: .zero); p.addLine(to: CGPoint(x: 9, y: 0)); p.addLine(to: CGPoint(x: 9, y: 9)); p.closeSubpath() }
                    .fill(Ink.cinnabar).frame(width: 9, height: 9)
                Text("两说\u{FF08}\(t.cells.filter { $0.unsure != nil }.count) 格\u{FF09}").font(Fonts.sys(11.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
        }
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var detail: some View {
        if let c = selCell {
            VStack(alignment: .leading, spacing: 8) {
                Text(c.gan + "日 · " + c.month + "\u{FF08}" + c.zhi + "月\u{FF09}").font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent)
                    .accessibilityAddTraits(.isHeader)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("首选").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    Text(c.yong.first ?? "").font(Fonts.song(22, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(c.yong.first ?? ""))
                    if c.yong.count > 1 {
                        Text("次选").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).padding(.leading, 6)
                        ForEach(Array(c.yong.dropFirst().enumerated()), id: \.offset) { _, y in
                            Text(y).font(Fonts.song(17, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(y))
                        }
                    }
                }
                .accessibilityElement(children: .combine)
                formQuote(c.quote, accent: accent)
                if let g = c.gist { Text(g + FW.period).font(Fonts.sys(14, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
                if let s = c.shared { Text("原书把「" + s + "」合在一处论。").font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft) }
                if let u = c.unsure {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text("两说").font(Fonts.sys(11.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                            .padding(.horizontal, 6).padding(.vertical, 1).background(Ink.cinnabar, in: Capsule())
                        Text(FW.zh(u)).font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
                    }
                    .accessibilityElement(children: .combine)
                }
                HStack(spacing: 8) {
                    FormGoButton(title: "读这一句", accent: accent, prominent: true) { open(c.at) }
                    if let sec = c.sec, sec != c.at.seg { FormGoButton(title: "从这一节读起", accent: accent) { open(StudyPack.Loc(ch: c.at.ch, seg: sec, k: nil, book: c.at.book)) } }
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
            .transition(.opacity)
            .onAppear { UIAccessibility.post(notification: .announcement, argument: spoken(c.gan, c.zhi, c)) }
        } else {
            Text("点一格\u{FF0C}看原书怎么说\u{FF1B}点左边的干\u{FF0C}去读论这一干的那一章。").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
        }
    }

    /// 阅读页页脚:这一页落在哪一格(取这一页第一段之前最近的一节起头;同一节合论几个月的一并写)。没有就 nil。
    static func caption(_ t: BasePack.Tiaohou, ch: Int, firstSeg: Int) -> (label: String, key: String)? {
        let mine = t.cells.filter { $0.at.ch == ch }.compactMap { c in c.sec.map { (c, $0) } }
        guard let best = mine.filter({ $0.1 <= firstSeg }).map(\.1).max() else { return nil }
        let at = mine.filter { $0.1 == best }.map(\.0).sorted { (months.firstIndex(of: $0.zhi) ?? 0) < (months.firstIndex(of: $1.zhi) ?? 0) }
        guard let c = at.first else { return nil }
        let m = at.count > 1 ? at.map { $0.month.replacingOccurrences(of: "月", with: "") }.joined() + "月" : c.month
        return (c.gan + "日 · " + m, "tiaohou:" + c.gan + ":" + c.zhi)
    }
}

// MARK: 三命通会 · 日时表

/// 先选日干 → 六日 × 十二时;格里是时柱(五鼠遁由日干排出),点格 → 详情 + 读这一条。底本缺的格写「缺」。
struct RishiTable: View {
    let outline: StudyPack.Outline
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    @State private var gan = "甲"
    @State private var sel: String?          // 「甲子|子」
    @Environment(\.horizontalSizeClass) private var hsc
    @Environment(\.accessibilityReduceMotion) private var sysReduce
    private var reduce: Bool { sysReduce || KitMotion.forceReduce }

    /// 读法包里的六十日 × 十二时那张(60 行 12 列的 matrix)。
    static func outline(_ st: StudyPack) -> StudyPack.Outline? {
        st.outlines.first { $0.kindValue == .matrix && ($0.rows?.count ?? 0) == 60 && ($0.cols?.count ?? 0) == 12 }
    }

    private var cellW: CGFloat { hsc == .regular ? 54 : 46 }
    private let cellH: CGFloat = 50
    private let headW: CGFloat = 58
    private var days: [String] { GanzhiRules.jiazi.filter { $0.hasPrefix(gan) } }
    private var startLine: String {
        let h0: String = GanzhiRules.hourGan(dayGan: gan, hourZhi: "子") ?? ""
        return gan + "日起" + h0 + "子时\u{FF08}五鼠遁「" + wushuLine + "」\u{FF09}\u{FF0C}往后一时进一干。"
    }
    private func howLine(_ z: String, _ hp: String) -> String {
        let h0: String = GanzhiRules.hourGan(dayGan: gan, hourZhi: "子") ?? ""
        let g: String = String(hp.prefix(1))
        return "时干由日干推\u{FF1A}" + gan + "日子时起" + h0 + "\u{FF0C}数到" + z + "得" + g + "。这一条原书只就日、时立说\u{FF0C}书里自己也说还要看年月。"
    }
    private var wushuLine: String {
        let i = (GanzhiRules.ganIndex(gan) ?? 0) % 5
        return QizhuDemo.wushu[i]
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            kitLabel("先选日干")
            EvenRows(minItem: 24) {
                ForEach(GanzhiRules.gan, id: \.self) { g in
                    PickCell(text: g, color: gColor(g), selected: gan == g, accent: accent, spoken: "日干" + FW.comma + g, size: 18) {
                        withAnimation(KitMotion.anim(reduce, 0.3)) { gan = g; sel = nil }
                    }
                }
            }
            Text(startLine)
                .font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            HStack(alignment: .top, spacing: 0) {
                VStack(spacing: 0) {
                    Color.clear.frame(width: headW, height: 34)
                    ForEach(days, id: \.self) { d in
                        ganzhiText(d, size: 17).frame(width: headW, height: cellH)
                            .overlay(alignment: .trailing) { Text("日").font(Fonts.sys(10, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).offset(x: -2, y: 8) }
                            .background(sel?.hasPrefix(d + "|") == true ? accent.opacity(0.1) : .clear)
                            .accessibilityHidden(true)
                    }
                }
                ScrollViewReader { proxy in
                FadeScroll {
                    VStack(spacing: 0) {
                        HStack(spacing: 0) {
                            ForEach(GanzhiRules.zhi, id: \.self) { z in
                                VStack(spacing: 0) {
                                    Text(z + "时").font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                                    Text(QizhuDemo.hourRange[GanzhiRules.zhiIndex(z) ?? 0]).font(Fonts.num(8.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                                }
                                .frame(width: cellW, height: 34)
                                .background(sel?.hasSuffix("|" + z) == true ? accent.opacity(0.1) : .clear)
                                .id("hour:" + z)
                                .accessibilityHidden(true)
                            }
                        }
                        ForEach(days, id: \.self) { d in
                            HStack(spacing: 0) { ForEach(GanzhiRules.zhi, id: \.self) { z in cellView(d, z) } }
                        }
                    }
                    .id(gan)
                    .transition(.opacity)
                }
                .onChange(of: sel) { _, v in
                    guard let z = v?.split(separator: "|").last.map(String.init) else { return }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { withAnimation { proxy.scrollTo("hour:" + z, anchor: .center) } }
                }
                }
            }
            detail
        }
        .task {
            // DESK_FORM_PICK=丙:丙子|午(日干:格)
            guard let v = formDebugPick?.split(separator: ":").map(String.init), v.count >= 1, GanzhiRules.isGan(v[0]) else { return }
            gan = v[0]; sel = v.count > 1 ? v[1] : nil
        }
    }

    private func cellView(_ d: String, _ z: String) -> some View {
        let key = d + "|" + z
        let c = outline.cell(row: d, col: z)
        let hp = (GanzhiRules.hourGan(dayGan: gan, hourZhi: z) ?? "") + z
        let isSel = sel == key
        let cross = !isSel && (sel?.hasPrefix(d + "|") == true || sel?.hasSuffix("|" + z) == true)
        return Button {
            guard c != nil else { return }
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.18)) { sel = isSel ? nil : key }
        } label: {
            Group {
                if c != nil { ganzhiText(hp, size: 15.5, bold: isSel) } else { Text("缺").font(Fonts.sys(11, grow: Fonts.growGrid)).foregroundStyle(Ink.faint) }
            }
            .frame(width: cellW, height: cellH)
            .background(isSel ? accent.opacity(0.2) : cross ? accent.opacity(0.07) : .clear)
            .overlay(Rectangle().stroke(isSel ? accent.opacity(0.8) : Ink.line.opacity(0.6), lineWidth: isSel ? 1.4 : 0.5))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(d + "日" + z + "时" + FW.comma + (c == nil ? "底本缺" : "时柱" + hp))
        .accessibilityValue(isSel ? "已选" : "")
    }

    @ViewBuilder private var detail: some View {
        if let s = sel, let (d, z) = Optional(s.split(separator: "|").map(String.init)).flatMap({ $0.count == 2 ? ($0[0], $0[1]) : nil }),
           let c = outline.cell(row: d, col: z) {
            let hp = (GanzhiRules.hourGan(dayGan: gan, hourZhi: z) ?? "") + z
            VStack(alignment: .leading, spacing: 8) {
                Text(d + "日 · " + z + "时").font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent).accessibilityAddTraits(.isHeader)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("四柱里写作").font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    ganzhiText(d, size: 20)
                    Text("日").font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    ganzhiText(hp, size: 20)
                    Text("时").font(Fonts.sys(13, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                }
                .accessibilityElement(children: .combine)
                Text(howLine(z, hp))
                    .font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
                FormGoButton(title: "读这一条", accent: accent, prominent: true) { open(c.at) }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
            .transition(.opacity)
        } else {
            Text("点一格\u{FF0C}看这一日这一时是哪一柱\u{FF0C}再去读原书那一条\u{FF08}这里不复述断语\u{FF09}。").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

// MARK: 五行大义 · 配属总图

/// 一类一行(方位、四时、干支、五色、五音……)× 木火土金水五列;格里是原书的字(五行着色)。
/// 点五行列头 → 那一列亮(其余淡);点格 → 原文那一句与「读这一段」;点行名 → 读讲这一类的那一章。原书并陈两说的格右上一点。
struct PeishuChart: View {
    let x: StudyPack.Xing
    let pack: BookPack
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    @State private var col: String?
    @State private var sel: String?          // 「行键|五行」
    @Environment(\.horizontalSizeClass) private var hsc

    private var cols: [String] { x.cols ?? GanzhiRules.wuxing }
    private var rows: [StudyPack.Xing.Row] { x.rows ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            GeometryReader { g in
                let headW: CGFloat = hsc == .regular ? 92 : 62
                let w = max(44, (g.size.width - headW) / CGFloat(max(cols.count, 1)))
                VStack(spacing: 0) {
                    HStack(spacing: 0) {
                        Color.clear.frame(width: headW, height: 44)
                        ForEach(cols, id: \.self) { wx in colHead(wx).frame(width: w, height: 44) }
                    }
                    ForEach(rows, id: \.key) { r in
                        HStack(spacing: 0) {
                            rowHead(r).frame(width: headW, height: 46)
                            ForEach(cols, id: \.self) { wx in cellView(r, wx).frame(width: w, height: 46) }
                        }
                    }
                }
            }
            .frame(height: 44 + 46 * CGFloat(rows.count))
            detail
        }
        .task {
            // DESK_FORM_PICK=chang|土(一格)或 col=木(一列)
            guard let v = formDebugPick else { return }
            if v.hasPrefix("col=") { col = String(v.dropFirst(4)) } else if v.contains("|") { sel = v }
        }
    }

    private func colHead(_ wx: String) -> some View {
        let on = col == wx
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.22)) { col = on ? nil : wx }
        } label: {
            Text(wx).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(on ? .white : WuxingColor.of(wx))
                .frame(width: 34, height: 34)
                .background(on ? WuxingColor.of(wx) : WuxingColor.of(wx).opacity(0.12), in: Circle())
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(wx + "一列")
        .accessibilityValue(on ? "已亮" : "")
    }

    private func rowHead(_ r: StudyPack.Xing.Row) -> some View {
        Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); open(StudyPack.Loc(ch: r.ch, seg: nil, k: nil)) } label: {
            HStack(spacing: 2) {
                Text(r.title).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text).lineLimit(1).minimumScaleFactor(0.75)
                Image(systemName: "chevron.right").font(Fonts.sys(8.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(accent.opacity(0.7)).accessibilityHidden(true)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(r.title + FW.comma + "去读" + (pack.chapter(r.ch)?.title ?? "那一章"))
    }

    private func cellView(_ r: StudyPack.Xing.Row, _ wx: String) -> some View {
        let key = r.key + "|" + wx
        let c = x.cell(r.key, wx)
        let isSel = sel == key
        let dim = col.map { $0 != wx } ?? false
        let n = (c?.v.count ?? 0)
        return Button {
            guard c != nil else { return }
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.18)) { sel = isSel ? nil : key }
        } label: {
            ZStack(alignment: .topTrailing) {
                Text(c?.v ?? "").font(Fonts.song(n >= 4 ? 13 : n == 3 ? 15 : 18, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(wx))
                    .lineLimit(2).multilineTextAlignment(.center).minimumScaleFactor(0.7)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                if c?.alt != nil { Circle().fill(Ink.cinnabar).frame(width: 6, height: 6).padding(4) }
            }
            .background(isSel ? WuxingColor.of(wx).opacity(0.2) : (col == wx ? WuxingColor.of(wx).opacity(0.08) : .clear))
            .overlay(Rectangle().stroke(isSel ? WuxingColor.of(wx).opacity(0.8) : Ink.line.opacity(0.6), lineWidth: isSel ? 1.4 : 0.5))
            .opacity(dim ? 0.25 : 1)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(wx + FW.comma + r.title + FW.comma + (c?.v ?? "") + (c?.alt != nil ? FW.comma + "原书并陈两说" : ""))
        .accessibilityValue(isSel ? "已选" : "")
    }

    static func altLine(_ a: StudyPack.Xing.Alt, wx: String, v: String) -> String {
        let head: String = a.who + "以" + wx + "为" + a.v
        return head + "\u{FF1B}原书取" + v + "\u{FF0C}两说并陈。"
    }

    @ViewBuilder private var detail: some View {
        if let s = sel, let i = s.firstIndex(of: "|"), let r = rows.first(where: { $0.key == String(s[..<i]) }), let c = x.cell(r.key, String(s[s.index(after: i)...])) {
            let wx = String(s[s.index(after: i)...])
            VStack(alignment: .leading, spacing: 8) {
                Text(wx + " · " + r.title + FW.colon + c.v).font(Fonts.sys(13, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(WuxingColor.of(wx))
                    .accessibilityAddTraits(.isHeader)
                formQuote(c.at.k ?? "", accent: WuxingColor.of(wx))
                Text(pack.chapter(r.ch)?.title ?? "").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                FormGoButton(title: "读这一段", accent: accent, prominent: true) { open(c.at) }
                if let a = c.alt {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text("两说").font(Fonts.sys(11.5, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white)
                                .padding(.horizontal, 6).padding(.vertical, 1).background(Ink.cinnabar, in: Capsule())
                            Text(Self.altLine(a, wx: wx, v: c.v)).font(Fonts.sys(13.5, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        formQuote(a.at.k ?? "", accent: Ink.faint, size: 15)
                        FormGoButton(title: "读另一说", accent: accent) { open(a.at) }
                    }
                    .padding(.top, 4)
                }
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(WuxingColor.of(wx).opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
            .transition(.opacity)
        } else {
            Text("点一格看原书那一句\u{FF1B}点上面的五行看它一列\u{FF1B}点左边的类名去读那一章。").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

// MARK: 渊海子平 · 歌诀卡(地支藏遁歌)

/// 书首页的入口:头一句预览 + 「十二句 · 一句一支」,点了整页打开。
struct GejueEntry: View {
    let book: BookInfo
    let accent: Color
    var action: () -> Void
    var body: some View {
        let lines = StudyStore.pack(book.id)?.xing?.lines ?? []
        Button { UIImpactFeedbackGenerator(style: .light).impactOccurred(); action() } label: {
            HStack(alignment: .center, spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(lines.prefix(2).map(\.k).joined(separator: FW.comma) + "……").font(Fonts.song(17, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                        .lineLimit(2).multilineTextAlignment(.leading)
                    Text("\(lines.count) 句 · 一句一支 · 对着藏干柱读，或遮住背一背").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                }
                Spacer(minLength: 0)
                HStack(spacing: 2) {
                    ForEach(["子", "丑", "寅"], id: \.self) { z in
                        VStack(spacing: 1) {
                            ForEach(Array((GanzhiRules.cangGan(z) ?? []).enumerated()), id: \.offset) { j, g in
                                RoundedRectangle(cornerRadius: 2).fill(gColor(g)).frame(width: 9, height: [16, 10, 6][j])
                            }
                        }
                    }
                }
                .accessibilityHidden(true)
                Image(systemName: "chevron.right").font(Fonts.sys(13, weight: .bold)).foregroundStyle(accent).accessibilityHidden(true)
            }
            .padding(14)
            .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 14))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("歌诀卡，地支藏遁歌，\(lines.count) 句")
        .accessibilityHint("打开，对着藏干柱读，或背一背")
    }
}

/// 歌诀卡:「对着读」十二句一句一支,点一句藏干柱亮那一支;「背一背」遮住天干、一张一张选,对完亮出那一句与藏干柱。
/// 答案取引擎藏干表(与歌诀互校过,见 mingli-xing.mjs 的闸),不从句子里现拼——与网站 YuanhaiGejuePage 同一口径。
struct GejueCard: View {
    let x: StudyPack.Xing
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    @State private var mode = 0
    @State private var zhi: String?
    // 背一背
    @State private var deck: [String] = []
    @State private var pos = 0
    @State private var picked: Set<String> = []
    @State private var revealed = false
    @State private var results: [String: Bool] = [:]

    private var lines: [StudyPack.Xing.Line] { x.lines ?? [] }
    private func line(_ z: String) -> StudyPack.Xing.Line? { lines.first { $0.zhi == z } }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            TwoWay(names: ["对着读", "背一背"], selected: mode, accent: accent, spokenPrefix: "歌诀卡") { m in
                withAnimation(KitMotion.fade(0.22)) { mode = m; if m == 1 && deck.isEmpty { newRound(lines.map(\.zhi)) } }
            }
            if mode == 0 { readMode } else { drillMode }
            if let at = x.at { FormGoButton(title: "读原文这一章", accent: accent) { open(StudyPack.Loc(ch: at.ch, seg: at.seg, k: nil)) } }
        }
        .task {
            // DESK_FORM_PICK=丑(对着读亮一支)· drill(背一背)· drill:丑:癸辛(背一背、这一张选了几干并对答案)
            guard let v = formDebugPick?.split(separator: ":").map(String.init), let h = v.first else { return }
            if h == "drill" {
                mode = 1; newRound(lines.map(\.zhi))
                if v.count > 1, let i = deck.firstIndex(of: v[1]) { deck.swapAt(0, i) }
                if v.count > 2 { picked = Set(v[2].map(String.init)); revealed = true; results[deck[0]] = Set(GanzhiRules.cangGan(deck[0]) ?? []) == picked }
            } else if GanzhiRules.isZhi(h) { zhi = h }
        }
    }

    // —— 对着读 ——
    private var readMode: some View {
        let hl: Set<String> = zhi.map { Set([$0]) } ?? []
        return VStack(alignment: .leading, spacing: 12) {
            // 手机上十二根柱一排放不下(寅起丑止,横滑):点了哪一句,就把那一支滚进屏
            ScrollViewReader { proxy in
                CangganBars(selected: zhi, accent: accent, highlight: hl).id(zhi ?? "")
                    .onAppear { if let z = zhi { DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { withAnimation { proxy.scrollTo("cg:" + z, anchor: .center) } } } }
            }
            VStack(alignment: .leading, spacing: 4) {
                ForEach(lines, id: \.zhi) { l in lineRow(l) }
            }
        }
    }

    private func lineRow(_ l: StudyPack.Xing.Line) -> some View {
        let on: Bool = zhi == l.zhi
        let cang: [String] = GanzhiRules.cangGan(l.zhi) ?? []
        let spoken: String = l.k + FW.comma + l.zhi + "藏" + cang.joined(separator: FW.dun)
        return Button {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            withAnimation(KitMotion.fade(0.2)) { zhi = on ? nil : l.zhi }
        } label: {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(l.zhi).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(l.zhi)).frame(width: 26)
                lineText(l.k, mark: true)
                Spacer(minLength: 0)
                Text(cang.joined()).font(Fonts.song(14, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
            }
            .padding(.horizontal, 10).frame(minHeight: 44)
            .background(on ? accent.opacity(0.12) : Color.clear, in: RoundedRectangle(cornerRadius: 9))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spoken)
        .accessibilityValue(on ? "藏干柱上已亮" : "")
    }

    /// 一句歌诀,句里的天干按五行着色(mark)。
    private func lineText(_ k: String, mark: Bool) -> Text {
        var t = Text("")
        for ch in k {
            let c = String(ch)
            let color: Color = mark && GanzhiRules.isGan(c) ? gColor(c) : Ink.text
            t = t + Text(c).foregroundColor(color)
        }
        return t.font(Fonts.song(17, grow: Fonts.growGrid))
    }

    // —— 背一背 ——
    private func newRound(_ zs: [String]) {
        var g = SystemRandomNumberGenerator()
        deck = zs.shuffled(using: &g); pos = 0; picked = []; revealed = false; results = [:]
    }

    @ViewBuilder private var drillMode: some View {
        if pos < deck.count {
            let z = deck[pos]
            let ans = GanzhiRules.cangGan(z) ?? []
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .firstTextBaseline) {
                    Text("第 \(pos + 1) / \(deck.count) 张").font(Fonts.num(12.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    Spacer()
                    Text("对 \(results.values.filter { $0 }.count)").font(Fonts.num(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.faint)
                }
                HStack(alignment: .center, spacing: 14) {
                    Text(z).font(Fonts.song(52, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(z))
                    Text("宫里藏的是哪几个天干\u{FF1F}").font(Fonts.sys(15, weight: .medium, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                }
                EvenRows(minItem: 24) {
                    ForEach(GanzhiRules.gan, id: \.self) { g in
                        let st = state(g, ans)
                        Button {
                            guard !revealed else { return }
                            UIImpactFeedbackGenerator(style: .light).impactOccurred()
                            if picked.contains(g) { picked.remove(g) } else { picked.insert(g) }
                        } label: {
                            Text(g).font(Fonts.song(20, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(g))
                                .frame(maxWidth: .infinity, minHeight: 44)
                                .background(st.fill, in: RoundedRectangle(cornerRadius: 9))
                                .overlay(RoundedRectangle(cornerRadius: 9).stroke(st.stroke, lineWidth: st.width))
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(g)
                        .accessibilityValue(st.spoken)
                    }
                }
                if revealed {
                    let ok = Set(ans) == picked
                    VStack(alignment: .leading, spacing: 8) {
                        Text(ok ? "全对。" : verdict(ans)).font(Fonts.sys(15, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(ok ? accent : Ink.cinnabar)
                        if let l = line(z) { lineText(l.k, mark: true) }
                        ScrollViewReader { proxy in
                            CangganBars(selected: z, accent: accent, highlight: [z]).id("drill" + z)
                                .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { withAnimation { proxy.scrollTo("cg:" + z, anchor: .center) } } }
                        }
                    }
                    .transition(.opacity)
                    .onAppear { UIAccessibility.post(notification: .announcement, argument: (ok ? "全对" : verdict(ans)) + FW.comma + (line(z)?.k ?? "")) }
                }
                HStack(spacing: 10) {
                    if !revealed {
                        FormGoButton(title: "对答案", accent: accent, prominent: true) {
                            withAnimation(KitMotion.fade(0.22)) { revealed = true; results[z] = Set(ans) == picked }
                        }
                    } else {
                        FormGoButton(title: pos + 1 < deck.count ? "下一张" : "看这一轮", accent: accent, prominent: true) {
                            withAnimation(KitMotion.fade(0.22)) { pos += 1; picked = []; revealed = false }
                        }
                    }
                }
            }
        } else {
            let wrong = deck.filter { results[$0] == false }
            VStack(alignment: .leading, spacing: 10) {
                Text(wrong.isEmpty ? "这一轮 \(deck.count) 张全对。" : "这一轮对了 \(deck.count - wrong.count) / \(deck.count) 张。")
                    .font(Fonts.sys(16, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                HStack(spacing: 10) {
                    if !wrong.isEmpty { FormGoButton(title: "错的 \(wrong.count) 张再来", accent: accent, prominent: true) { withAnimation { newRound(wrong) } } }
                    FormGoButton(title: "再来一轮", accent: accent) { withAnimation { newRound(lines.map(\.zhi)) } }
                }
            }
        }
    }

    private func verdict(_ ans: [String]) -> String {
        let missed = ans.filter { !picked.contains($0) }, extra = picked.filter { !ans.contains($0) }.sorted()
        var p: [String] = []
        if !missed.isEmpty { p.append("漏了" + missed.joined(separator: FW.dun)) }
        if !extra.isEmpty { p.append("多选了" + extra.joined(separator: FW.dun)) }
        return p.joined(separator: FW.comma) + FW.period
    }

    private func state(_ g: String, _ ans: [String]) -> (fill: Color, stroke: Color, width: CGFloat, spoken: String) {
        let inA = ans.contains(g), pk = picked.contains(g)
        if !revealed { return (pk ? accent.opacity(0.16) : Ink.paper.opacity(0.6), pk ? accent.opacity(0.7) : Ink.line, pk ? 1.4 : 0.5, pk ? "已选" : "") }
        if inA && pk { return (accent.opacity(0.18), accent, 1.6, "选对了") }
        if inA { return (Ink.paper.opacity(0.6), accent, 1.6, "漏选") }
        if pk { return (Ink.cinnabar.opacity(0.12), Ink.cinnabar, 1.4, "多选") }
        return (Ink.paper.opacity(0.4), Ink.line, 0.5, "")
    }
}
