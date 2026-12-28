import SwiftUI

// 汇读(E)、说明卡(B)、第二目录(C′)共用的一张表单(规格 docs/desk-reading-spec.md §2 B / E,§1 sets / indexes)。
// 同一张表单里一层层往下点(卡 → 全书还有 N 处 → 再看说明……),左上「‹」退回上一层,不关表单——
// 关了再开,读的人就丢了自己是从哪张卡点过来的。

/// 表单里的一层:说明卡 / 一组汇读 / 一张第二目录。
enum StudyRoute: Hashable, Identifiable {
    /// skeleton:这一篇怎么走(章号)· spread:某一段的列举摊开成表(章号、段下标、一打开滚到哪一步的第一组)。
    /// yao:周易爻位卡(章号即卦序、爻位 1…6)· gua:周易「卦画」表单(章号),见 GuaViews.swift。
    /// dissect:拆这一卷(伪书,章号)· flaw:一处破绽的卡(flaws 下标),见 ForgeryViews.swift。
    /// stanza:叠章对照(诗经,章号、诗题段),见 StanzaViews.swift。
    case card(StudyCardRef), set(String), index(String), skeleton(Int), spread(Int, Int, Int? = nil), yao(Int, Int), gua(Int), dissect(Int), flaw(Int), stanza(Int, Int)
    /// 逐字格律(章号、段下标;规格 §8.8 W1,见 ProsodyViews.swift)。
    case prosody(Int, Int)
    /// 概念层(组包,规格 §6.3,见 ConceptViews.swift):note 带「概念 · 伤官 ›」入口的详注 · concept 一张概念卡 ·
    /// concepts 全部概念(可筛)· history 这门学问的来路。这几层不要求这本书有读法包里的别的东西。
    /// note 的第二个值:这条注在哪(本书的章、段,k 是注的词;从阅读页点进来才有),认它是不是某条典故的用处。
    case note(Note, StudyPack.Loc?), concept(String), concepts, history
    /// 出典层(组包 allusions,规格 §6.7,见 AllusionViews.swift):allusion 一张典故卡(here:从哪一处注点进来的,「用到它的地方」标「这里」)·
    /// allusions 这本书用到的典故(可筛)。
    case allusion(String, here: StudyPack.Loc? = nil), allusions
    /// 带读(组包 course,规格 §6.2 末尾,见 CourseViews.swift):course 课表 · lesson 一课(组包 course 的下标)。
    case course, lesson(Int)
    /// 一张带小表的概念卡,小表带着初值、一打开滚到表(命例盘「在十神表里看」、调试开关 DESK_WIDGET;见 MingliWidgets.swift)。
    case conceptAt(String, WidgetSeed)
    /// 命例盘(规格 §6.3 第 2 条,见 PillarViews.swift):读法包 pillars 的第几处(全书下标);book:那处在别的书里(从概念卡「排成盘」过去),本书 nil。
    case pillar(Int, book: String? = nil)
    /// 组包的机算小表(规格 §6.7,见 BaseTableViews.swift):table 一张表(块下标、筛选字)· tableCell 一格的各处(表、块、行键、列键)。
    case table(String, part: Int = 0, q: String? = nil), tableCell(String, part: Int, row: String, col: String)
    /// 本章图 / 段尾图(观数第 3 批,见 MingliKit/FigViews.swift):读法包 figs 的第几枚。
    case fig(Int)
    /// 原文旁的图(MingliKit/Tu):第几章的哪一张,点开看大图。
    case tu(Int, String)
    /// 进阶书的形(观数第 4 批,见 MingliKit/BookForms.swift):「tiaohou:甲:寅」「gejue」……
    case form(String)
    /// 卦例盘(观数第 5 批,见 MingliKit/GuaKit.swift):读法包 guali 的第几张 · 起卦演算(MingliKit/MeihuaKit.swift):读法包 meihua 的第几例。
    case guali(Int), qigua(Int)
    /// 几本书对着看(读法包 cmp 的 id,一段里可能有几组)· 一场争鸣(CrossStore 的题 id)。见 Reader/Around。
    case cmp([String]), debate(String)
    var id: String {
        switch self {
        case .cmp(let ids): return "cmp:" + ids.joined(separator: ",")
        case .debate(let id): return "db:" + id
        case .guali(let i): return "gl:\(i)"
        case .qigua(let i): return "qg:\(i)"
        case .form(let k): return "fm:" + k
        case .fig(let i): return "fg:\(i)"
        case .tu(let c, let id): return "tu:\(c):\(id)"
        case .table(let k, let p, let q): return "t:\(k):\(p):" + (q ?? "")
        case .tableCell(let k, let p, let r, let c): return "tc:\(k):\(p):\(r):\(c)"
        case .pillar(let i, let b): return "m:\(i)" + (b.map { ":" + $0 } ?? "")
        case .note(let n, let at): return "n:" + n.id + (at.map { ":\($0.ch):\($0.seg ?? -1)" } ?? "")
        case .allusion(let a, let h): return "a:" + a + (h.map { ":\($0.ch):\($0.seg ?? -1)" } ?? "")
        case .allusions: return "as"
        case .course: return "cs"
        case .lesson(let i): return "l:\(i)"
        case .concept(let c): return "o:" + c
        case .conceptAt(let c, let w): return "o:" + c + ":" + (w.pick ?? "") + ":" + (w.other ?? "") + ":" + (w.rule.map(String.init) ?? "")
        case .concepts: return "os"
        case .history: return "h"
        case .card(let c): return "c:" + c.id
        case .set(let k): return "s:" + k
        case .index(let k): return "i:" + k
        case .skeleton(let c): return "k:\(c)"
        case .spread(let c, let g, let i): return "p:\(c):\(g)" + (i.map { ":\($0)" } ?? "")
        case .yao(let c, let p): return "y:\(c):\(p)"
        case .gua(let c): return "g:\(c)"
        case .dissect(let c): return "d:\(c)"
        case .flaw(let i): return "f:\(i)"
        case .stanza(let c, let t): return "z:\(c):\(t)"
        case .prosody(let c, let s): return "r:\(c):\(s)"
        }
    }
    /// 入口里能开成表单一层的(筛读略掉的那几段不是表单,在阅读页就地展开)。
    init?(_ e: StudyEntry) {
        switch e {
        case .skeleton(let c): self = .skeleton(c)
        case .spread(let c, let g, let i): self = .spread(c, g, i)
        case .fold: return nil
        case .dissect(let c): self = .dissect(c)
        case .flaw(let i): self = .flaw(i)
        case .stanza(let c, let t): self = .stanza(c, t)
        case .concept(let id): self = .concept(id)
        case .pillar(let i): self = .pillar(i)
        case .prosody(let c, let s): self = .prosody(c, s)
        case .fig(let i): self = .fig(i)
        case .tu(let c, let id): self = .tu(c, id)
        case .form(let k): self = .form(k)
        case .guali(let i): self = .guali(i)
        case .qigua(let i): self = .qigua(i)
        case .cmp: return nil      // 要看是哪几组:阅读页自己开
        }
    }
    /// 表单按内容高的一层(说明卡、爻位卡);别的是半屏 / 全屏两档。
    var isCard: Bool {
        switch self { case .card, .yao, .flaw, .stanza, .note, .concept, .conceptAt, .pillar, .allusion, .prosody, .fig, .tu, .guali, .qigua, .cmp: return true; default: return false }
    }
}

/// 汇读的种类名与书首页上的排列次序。
enum StudyKind {
    static let order = ["person", "topic", "concept", "motif", "pair", "line", "poet", "form", "formula"]
    static func label(_ k: String) -> String {
        ["person": "人物", "topic": "同题", "concept": "概念", "motif": "母题", "pair": "成对", "line": "一爻", "poet": "作者", "form": "词牌曲牌", "formula": "方"][k] ?? "汇读"
    }
    /// 机取的目录型汇读(规格 §8.8 W2 / W3):诗人 / 词牌曲牌宫调 / 方。书首页不另列小签(第二目录里已有),表单按首 / 按处排。
    static let catalog: Set<String> = ["poet", "form", "formula"]
    /// 一组里条目的量词:诗词曲一首一条,方是「处」。
    static func unit(_ k: String) -> String { k == "poet" || k == "form" ? "首" : "处" }
}

/// 中医的方(规格 §8.5、§8.8 W3):方名目录与「方」那一组汇读常驻的一行。
struct MedNoteLine: View {
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text("\u{26A0}").font(Fonts.sys(13, weight: .semibold))
            Text(MedNoteLine.text).font(Fonts.sys(13, weight: .medium)).lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true)
        }
        .foregroundStyle(Ink.soft)
        .padding(.horizontal, 12).padding(.vertical, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Ink.line, lineWidth: 1))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("注意，" + MedNoteLine.text)
    }
    static let text = "非医疗建议\u{FF1A}这里只列出处与原文\u{FF0C}不述功效、用法、用量\u{3002}"
}

/// 一处的叫法与原文摘句(汇读条目、互指预览条共用)。
enum StudyPlace {
    /// 章名:有序号的题(「学而第一」)、卦、十翼篇章直接用题;短章(道德经)写「第二章 · 美之为美」;其余用题。
    @MainActor static func name(_ book: BookInfo, _ pack: BookPack, ch: Int) -> String {
        guard pack.chapters.indices.contains(ch - 1) else { return "第\(Numerals.chinese(ch))\(book.unit)" }
        let c = pack.chapters[ch - 1]
        if c.title.isEmpty { return "第\(Numerals.chinese(ch))\(book.unit)" }
        if c.gua != nil || c.kind == "text" || c.title.contains("第") || book.template != "duanzhang" { return c.title }
        return "第\(Numerals.chinese(ch))\(book.unit) · \(c.title)"
    }

    /// 摘句:从 k 前面最近的句读后起(往前最多 before 个字,再远就截断、前面加「…」),k 加重。没有 k 的从段首起。
    /// 行数由调用处 lineLimit 收。
    static func excerpt(_ o: String, k: String?, also: [String] = [], accent: Color, size: CGFloat, before: Int = 16) -> AttributedString {
        let stops: Set<Character> = ["。", "；", "！", "？", "：", "」"]
        guard let k, !k.isEmpty, let r = o.range(of: k) else { return AttributedString(o) }
        var i = r.lowerBound, n = 0
        var cut = false
        while i > o.startIndex {
            let j = o.index(before: i)
            if stops.contains(o[j]) { break }
            if n >= before { cut = true; break }
            i = j; n += 1
        }
        var a = AttributedString((cut ? "…" : "") + String(o[i..<r.lowerBound]))
        var h = AttributedString(k)
        h.font = Fonts.song(size, bold: true)
        h.foregroundColor = accent
        a += h
        var rest = AttributedString(String(o[r.upperBound...]))
        // 同一段并进来的另几处(在第一处之后的)也加重
        for x in also where !x.isEmpty {
            if let rr = rest.range(of: x) { rest[rr].font = Fonts.song(size, bold: true); rest[rr].foregroundColor = accent }
        }
        a += rest
        return a
    }

    /// 一处原文(落点所在段)。
    @MainActor static func text(_ pack: BookPack?, _ l: StudyPack.Loc) -> String {
        if let id = l.book, id != pack?.id { return CrossBook.text(l) ?? "" }     // 跨书落点:那本书在本机才有原文
        guard let pack, pack.chapters.indices.contains(l.ch - 1) else { return "" }
        return pack.chapters[l.ch - 1].text(seg: l.seg ?? 0, layer: "o") ?? ""
    }
}

extension StudyPack {
    /// 一组汇读的条目,按章、段排(数据里是按「问」的先后写的,读的时候按书的次序走)。
    func orderedItems(_ key: String) -> [SetItem] {
        // 本书各处在前,跨书的(at 带 book)在后、按书聚在一起
        // 方(formula):第一条是方的定义段(note「方」),其余是用到它的条文(规格 §8.8 W3)
        let defFirst = sets[key]?.kind == "formula"
        return (sets[key]?.items ?? []).enumerated()
            .sorted { a, b in
                let ba = a.element.at.book ?? "", bb = b.element.at.book ?? ""
                if ba != bb { return ba.isEmpty || (!bb.isEmpty && ba < bb) }
                if defFirst {
                    let da = a.element.note == "方", db = b.element.note == "方"
                    if da != db { return da }
                }
                return (a.element.at.ch, a.element.at.seg ?? -1, a.offset) < (b.element.at.ch, b.element.at.seg ?? -1, b.offset)
            }
            .map(\.element)
    }

    /// 挂着这一组汇读的第二目录(词牌、诗人、方名……):表单页头的种类名取它的题名。
    func index(holding set: String) -> Index? {
        indexes.first { ix in ix.items.contains { ($0.sets ?? []).contains(set) } }
    }
    /// 这一组的种类名:人物 / 母题照旧;机取目录型的取挂它那张目录的题名(词牌、曲牌、宫调、词人、诗人),方一律叫「方」。
    func kindLabel(set key: String) -> String {
        guard let s = sets[key] else { return "汇读" }
        if s.kind == "formula" { return "方" }
        if StudyKind.catalog.contains(s.kind), let ix = index(holding: key) { return ix.title }
        return StudyKind.label(s.kind)
    }
    /// 中医的方:这张目录挂的是方(条目的汇读是 formula)。
    func isFormulaIndex(_ ix: Index) -> Bool {
        ix.items.contains { ($0.sets ?? []).contains { sets[$0]?.kind == "formula" } }
    }

    /// 一张卡底下要列的汇读:卡自己写了 set 的、汇读的 card 指向它的、故事卡所在的各组(母题、人物)。
    func relatedSets(card key: String) -> [(key: String, set: StudySet)] {
        var out: [(key: String, set: StudySet)] = []
        func add(_ k: String) { if let s = sets[k], !out.contains(where: { $0.key == k }) { out.append((k, s)) } }
        if let k = cards[key]?.set { add(k) }
        for (k, s) in sets.sorted(by: { $0.key < $1.key }) where s.card == key { add(k) }
        if key.hasPrefix("story:") { for (k, _) in sets(story: key) { add(k) } }
        return out
    }

    /// 某组汇读的「顺着读」,从第 index 条起。
    func trail(_ key: String, index: Int) -> ReaderModel.Trail? {
        guard let s = sets[key] else { return nil }
        let all = orderedItems(key).map(\.at)
        guard all.indices.contains(index) else { return nil }
        // 跨书的一处不进顺着读(点它是去那本书):给只含它自己的一条,调用处按 book 改走跨书
        if all[index].book != nil { return ReaderModel.Trail(name: s.name, locs: [all[index]], index: 0) }
        let locs = all.filter { $0.book == nil }
        return ReaderModel.Trail(name: s.name, locs: locs, index: index)
    }
}

// MARK: 表单

/// 说明卡 / 汇读 / 第二目录的表单。onJump:跳到一处(带 trail 的进入顺着读),由调用处关表单、再跳。
struct StudyBrowser: View {
    let book: BookInfo
    let pack: BookPack?
    let accent: Color
    /// 读者此刻在哪(阅读页里打开时有):「这一篇怎么走」标出当前那一步。
    var here: StudyPack.Loc?
    /// 读者此刻所在处在那一段原文里的偏移(utf16;按步分开显示的章用来判「在读」那一步,别的章不用)。
    var hereOff: Int = 0
    /// 周易「卦画」表单:当前这一页亮着的爻(阅读页里打开时有)。
    var litHere: Set<Int> = []
    var onJump: (StudyPack.Loc, ReaderModel.Trail?) -> Void
    @State private var stack: [StudyRoute]
    @State private var measured: CGFloat = 0
    @State private var detent: PresentationDetent
    /// 从「这一篇怎么走」点某一组的小签进摊开表:表先滚到那一组。
    @State private var spreadFocus: String?

    /// startDetent:手机上汇读 / 目录一打开停在哪一档(阅读页里半屏,书首页全屏)。
    init(book: BookInfo, pack: BookPack?, start: StudyRoute, accent: Color, startDetent: PresentationDetent = .large,
         here: StudyPack.Loc? = nil, hereOff: Int = 0, litHere: Set<Int> = [], onJump: @escaping (StudyPack.Loc, ReaderModel.Trail?) -> Void) {
        self.book = book; self.pack = pack; self.accent = accent; self.here = here; self.hereOff = hereOff; self.litHere = litHere; self.onJump = onJump
        // 直接开在某一课(调试开关 DESK_COURSE):底下垫一层课表,「‹」退回课表
        if case .lesson = start { _stack = State(initialValue: [.course, start]) } else { _stack = State(initialValue: [start]) }
        // 卦画表单上下两半(六爻、相连的卦)要一起看:一打开就给整张
        let gua: Bool = { if case .gua = start { return true }; return false }()
        // 拆这一卷:底下常驻的那一行要落在屏底,半档时会被截在屏外——一打开就给整张
        let dissect: Bool = { if case .dissect = start { return true }; return false }()
        // 十二宫安星(「ziwei」「ziwei:<规则 id>」):半档只露盘的头一行——手机上也一打开就给整张(别的形照旧按 startDetent)
        let ziwei: Bool = { if case .form(let k) = start { return k == "ziwei" || k.hasPrefix("ziwei:") }; return false }()
        // iPad(尤其横屏)的半档只露三四行:第二目录、汇读、小表一类在 iPad 上一律一打开就给整张;手机照旧按 startDetent
        _detent = State(initialValue: gua || dissect || ziwei || UIDevice.current.userInterfaceIdiom == .pad ? .large : startDetent)
    }

    private var study: StudyPack? { StudyStore.pack(book.id) }
    private var top: StudyRoute { stack.last! }
    /// 跳过去:伪书不进「顺着读」(规格 §5.1 M:不给筛读一类的读法),只落到那一处。
    private func jump(_ l: StudyPack.Loc, _ t: ReaderModel.Trail?) { onJump(l, study?.isForgery == true ? nil : t) }

    /// 往下一层;要去的那一层就是上一层(卡 → 汇读 → 看说明 → 又点回同一组)的,退回去,不叠成一长串。
    private func push(_ r: StudyRoute) {
        if stack.count >= 2, stack[stack.count - 2] == r { stack.removeLast(); return }
        if r != top {
            // 从卡进汇读 / 目录:表单拉高,列表要地方
            if top.isCard, !r.isCard { detent = .large }
            if case .form(let k) = r, k == "ziwei" || k.hasPrefix("ziwei:") { detent = .large }
            stack.append(r)
        }
    }
    /// 换掉最上面一层(「下一课」:退回仍是课表,不叠成一长串)。
    private func replaceTop(_ r: StudyRoute) {
        guard r != top else { return }
        stack[stack.count - 1] = r
    }

    var body: some View {
        VStack(spacing: 0) {
            if stack.count > 1 {
                HStack {
                    Button { withAnimation(.easeOut(duration: 0.2)) { _ = stack.popLast() } } label: {
                        Label(backTitle, systemImage: "chevron.left").font(Fonts.sys(15, weight: .semibold)).foregroundStyle(accent)
                            .lineLimit(1)
                            .frame(minHeight: 44).contentShape(Rectangle())      // 点按区够 44 高(读屏审计要求);上下的留白相应收掉
                    }
                    .accessibilityLabel("返回：" + backTitle)
                    Spacer()
                }
                .padding(.horizontal, 20).padding(.top, 5).padding(.bottom, -11)
            }
            if let r = conceptRoute(top) {
                r
            } else if let study {
                switch top {
                case .note, .concept, .conceptAt, .concepts, .history, .pillar, .allusion, .allusions, .course, .lesson, .table, .tableCell, .fig, .tu, .form, .guali, .qigua, .cmp, .debate: EmptyView()
                case .card(let c):
                    StudyCardPage(ref: c, study: study, accent: accent, measured: $measured, openCard: { push(.card(StudyCardRef(book: book.id, raw: $0))) },
                                  openSet: { push(.set($0)) })
                case .set(let k):
                    StudySetPage(book: book, pack: pack, study: study, key: k, accent: accent,
                                 openCard: { push(.card(StudyCardRef(book: book.id, raw: $0))) },
                                 jump: { i in if let t = study.trail(k, index: i) { jump(t.locs[t.index], t) } })
                case .index(let k):
                    StudyIndexPage(book: book, pack: pack, study: study, key: k, accent: accent,
                                   openCard: { push(.card(StudyCardRef(book: book.id, raw: $0))) }, openSet: { push(.set($0)) },
                                   jump: { jump($0, $1) })
                case .skeleton(let ch):
                    StudySkeletonPage(book: book, pack: pack, study: study, ch: ch, accent: accent,
                                      hereSeg: here?.ch == ch ? here?.seg : nil, hereOff: hereOff,
                                      openSpread: { seg, title in spreadFocus = title; push(.spread(ch, seg)) },
                                      jump: { st in onJump(StudyPack.Loc(ch: ch, seg: st.from, k: (st.k ?? "").isEmpty ? nil : st.k), nil) })
                case .spread(let ch, let seg, let step):
                    StudySpreadPage(book: book, pack: pack, study: study, ch: ch, seg: seg, accent: accent, focus: spreadFocus, focusStep: step,
                                    jump: { onJump($0, nil) })
                case .yao(let ch, let pos):
                    YaoCardPage(book: book, pack: pack, study: study, ch: ch, pos: pos, accent: accent, measured: $measured,
                                openSet: { push(.set($0)) }, openCard: { push(.card(StudyCardRef(book: book.id, raw: $0))) },
                                openConcept: { push(.concept($0)) }, openTable: { push(.table($0)) })
                case .gua(let ch):
                    GuaSheetPage(book: book, pack: pack, study: study, ch: ch, accent: accent,
                                 lit: litHere, jump: { onJump($0, nil) })
                case .dissect(let ch):
                    StudyDissectPage(book: book, pack: pack, study: study, ch: ch, accent: accent, jump: { onJump($0, nil) })
                case .flaw(let i):
                    StudyFlawPage(book: book, pack: pack, study: study, index: i, accent: accent, measured: $measured,
                                  openCard: { push(.card(StudyCardRef(book: book.id, raw: $0))) }, jump: { onJump($0, nil) })
                case .stanza(let ch, let t):
                    StudyStanzaPage(book: book, pack: pack, study: study, ch: ch, seg: t, accent: accent, measured: $measured, jump: { onJump($0, nil) })
                case .prosody(let ch, let t):
                    StudyProsodyPage(book: book, pack: pack, study: study, ch: ch, seg: t, accent: accent, measured: $measured, jump: { onJump($0, nil) })
                }
            }
        }
        .id(top)        // 换层时各页自己的滚动、筛选重新来
        .modifier(SheetEdgeFade())       // 上滚时字不从表单上下沿、圆角处漏出去(见 EdgeFadeMask)
        .background(Ink.paper)
        .modifier(StudyDetents(cardOnly: stack.allSatisfy(\.isCard), height: measured + (stack.count > 1 ? 44 : 0), detent: $detent,
                               cap: { switch top { case .yao: return 780; case .stanza: return 720; case .concept, .conceptAt, .allusion: return 700; case .pillar, .fig, .guali, .qigua, .cmp: return 760; default: return 620 } }()))
        .presentationDragIndicator(.visible)
        .modifier(PillarSizing(on: { if case .pillar = stack.first { return true }; return false }()))
    }

    /// 概念层的几页(不要求有读法包;组包不在本机时整页空着)。
    private func conceptRoute(_ r: StudyRoute) -> AnyView? {
        let base = BaseStore.shared.pack(for: book.id)
        let jumpTo: (StudyPack.Loc) -> Void = { onJump($0.normalized(book.id), nil) }
        switch r {
        case .note(let n, let at):
            // 同一处既是概念又是典故:两条都出,概念在上(规格 §6.7 出典层)
            let here = at.map { StudyPack.Loc(ch: $0.ch, seg: $0.seg, k: $0.k ?? n.k, book: book.id) }
            let allusions: [(String, String)] = here.flatMap { h in
                h.seg.map { seg in (base?.allusions(book: book.id, ch: h.ch, seg: seg, k: n.k) ?? []).compactMap { id in base?.allusions[id].map { (id, $0.name) } } }
            } ?? []
            return AnyView(NoteConceptPage(note: n, concept: base?.concept(named: n.k).flatMap { id in base?.concepts[id].map { (id, $0.name) } }, accent: accent,
                                           measured: $measured, open: { push(.concept($0)) },
                                           allusions: allusions, openAllusion: { push(.allusion($0, here: here)) }))
        case .allusion(let id, let here):
            guard let base else { return AnyView(EmptyView()) }
            return AnyView(AllusionCardPage(book: book, pack: pack, base: base, id: id, here: here, accent: accent, measured: $measured, jump: jumpTo))
        case .allusions:
            guard let base else { return AnyView(EmptyView()) }
            return AnyView(AllusionListPage(book: book, pack: pack, base: base, accent: accent, open: { push(.allusion($0)) }))
        case .concept(let id), .conceptAt(let id, _):
            guard let base else { return AnyView(EmptyView()) }
            let seed: WidgetSeed? = { if case .conceptAt(_, let w) = r { return w }; return nil }()
            return AnyView(ConceptCardPage(book: book, pack: pack, base: base, id: id, accent: accent, measured: $measured,
                                           open: { push(.concept($0)) }, jump: jumpTo,
                                           openPillar: { i, b in push(.pillar(i, book: b == book.id ? nil : b)) }, seed: seed,
                                           openTable: { k, p, q in push(.table(k, part: p, q: q)) }))
        case .table(let k, let p, let q):
            guard let base else { return AnyView(EmptyView()) }
            return AnyView(BaseTablePage(base: base, key: k, part: p, query: q, accent: accent, openConcept: { push(.concept($0)) },
                                         openCell: { p, r, c in push(.tableCell(k, part: p, row: r, col: c)) }, jump: jumpTo))
        case .tableCell(let k, let p, let r, let c):
            guard let base else { return AnyView(EmptyView()) }
            return AnyView(BaseTableCellPage(book: book, pack: pack, base: base, key: k, part: p, row: r, col: c, accent: accent,
                                             openConcept: { push(.concept($0)) }, jump: jumpTo))
        case .concepts:
            guard let base else { return AnyView(EmptyView()) }
            return AnyView(ConceptListPage(base: base, accent: accent, open: { push(.concept($0)) }))
        case .history:
            guard let base else { return AnyView(EmptyView()) }
            return AnyView(BaseHistoryPage(base: base, accent: accent))
        case .course:
            guard let base else { return AnyView(EmptyView()) }
            return AnyView(CourseListPage(base: base, accent: accent, here: book.id, jump: jumpTo, open: { push(.lesson($0)) }))
        case .lesson(let i):
            guard let base else { return AnyView(EmptyView()) }
            return AnyView(CourseLessonPage(book: book, pack: pack, base: base, lesson: i, accent: accent,
                                            openConcept: { push(.concept($0)) }, jump: jumpTo,
                                            next: { n in withAnimation(.easeOut(duration: 0.2)) { replaceTop(.lesson(n)) } }))
        case .cmp(let ids):
            let all = StudyStore.pack(book.id)?.cmp ?? []
            return AnyView(CmpPage(items: ids.compactMap { id in all.first { $0.id == id } }, here: here.map { StudyPack.Loc(ch: $0.ch, seg: nil, k: nil, book: book.id) }, accent: accent, measured: $measured, jump: jumpTo))
        case .debate(let id):
            guard let t = CrossStore.shared.topic(id) else { return AnyView(EmptyView()) }
            return AnyView(ScrollView { DebateBody(topic: t, accent: accent, jump: jumpTo).frame(maxWidth: 680).padding(.horizontal, 22).padding(.top, 26).padding(.bottom, 40).frame(maxWidth: .infinity) })
        case .form(let k):
            guard let pack else { return AnyView(EmptyView()) }
            return AnyView(MingliFormPage(book: book, pack: pack, key: k, accent: accent, jump: jumpTo))
        case .guali(let i):
            guard let st = StudyStore.pack(book.id), let g = st.guali[safe: i], let pack else { return AnyView(EmptyView()) }
            return AnyView(GualiPage(book: book, pack: pack, g: g, accent: accent, measured: $measured, jump: jumpTo))
        case .qigua(let i):
            guard let st = StudyStore.pack(book.id), st.meihua.indices.contains(i), let pack else { return AnyView(EmptyView()) }
            return AnyView(MeihuaPage(book: book, pack: pack, list: st.meihua, index: i, accent: accent, measured: $measured, jump: jumpTo))
        case .fig(let i):
            // 本章图 / 段尾图:件不要求组包(没有组包只是「看概念卡 ›」不出)
            guard let st = StudyStore.pack(book.id), let f = st.figs[safe: i], let pack else { return AnyView(EmptyView()) }
            return AnyView(FigCardPage(book: book, pack: pack, fig: f, accent: accent, measured: $measured,
                                       openConcept: { push(.concept($0)) }, jump: jumpTo))
        case .tu(let c, let id):
            guard let st = StudyStore.pack(book.id), let pack, let chap = pack.chapters.first(where: { $0.no == c }),
                  let t = TuLines.chapter(st, chap).values.flatMap({ $0 }).first(where: { $0.id == id }) else { return AnyView(EmptyView()) }
            return AnyView(TuPage(book: book, pack: pack, study: st, tu: t, accent: accent, measured: $measured, push: push, jump: jumpTo))
        case .pillar(let i, let b):
            // 命例盘不要求组包(没有组包只是「看这张卡」不出);读法包在别的书里的,那本书的内容包须在本机
            // 十神表:本书组包里带十神小表的那张卡(没有就不给「在十神表里看」)
            let table: ((String, String?) -> Void)? = base?.widgetCard(.shishen).map { id in { day, other in push(.conceptAt(id, WidgetSeed(pick: day, other: other))) } }
            return AnyView(PillarChartPage(book: book, pack: pack, owner: b ?? book.id, index: i, accent: accent, measured: $measured,
                                           open: { push(.concept($0)) }, jump: jumpTo, openTable: table))
        default: return nil
        }
    }

    private var backTitle: String {
        guard stack.count > 1 else { return "返回" }
        switch stack[stack.count - 2] {
        case .note(let n, _): return n.k
        case .concept(let id), .conceptAt(let id, _): return BaseStore.shared.pack(for: book.id)?.concepts[id]?.name ?? "概念"
        case .allusion(let id, _): return BaseStore.shared.pack(for: book.id)?.allusions[id]?.name ?? "典故"
        case .allusions: return "典故"
        case .concepts: return "全部概念"
        case .history: return "这门学问的来路"
        case .course: return CourseText.title(BaseStore.shared.pack(for: book.id)?.course.count ?? 10)
        case .lesson(let i): return BaseStore.shared.pack(for: book.id)?.course[safe: i]?.title ?? "这一课"
        case .pillar: return "命例盘"
        case .fig, .tu: return "图"
        case .guali: return "卦例盘"
        case .qigua: return "起卦演算"
        case .cmp: return "对着看"
        case .debate(let id): return CrossStore.shared.topic(id)?.title ?? "争鸣"
        case .form(let k): return MingliForm(rawValue: String(k.split(separator: ":").first ?? "")).map(\.title) ?? "返回"
        case .table(let k, _, _): return BaseStore.shared.pack(for: book.id)?.table(k)?.title ?? "表"
        case .tableCell(let k, let p, let r, _): return BaseStore.shared.pack(for: book.id)?.table(k)?.parts[safe: p]?.rows.first { $0.key == r }?.title ?? "各处"
        default: break
        }
        guard let study else { return "返回" }
        switch stack[stack.count - 2] {
        case .note, .concept, .conceptAt, .concepts, .history, .pillar, .allusion, .allusions, .course, .lesson, .table, .tableCell, .fig, .tu, .form, .guali, .qigua, .cmp, .debate: return "返回"
        case .card(let c): return study.card(c.key)?.name ?? "说明"
        case .set(let k): return study.set(k)?.name ?? "汇读"
        case .index(let k): return study.index(k)?.title ?? "目录"
        case .skeleton: return "这一篇怎么走"
        case .spread: return "摊开"
        case .yao(let c, let p): return (GuaRules.name(of: c).map { $0 + " · " } ?? "") + GuaPlace.lineTitle(pack, ch: c, pos: p)
        case .gua: return "卦画"
        case .dissect: return "拆这一卷"
        case .flaw(let i): return study.flaws[safe: i].map { "破绽 · " + $0.kindName } ?? "破绽"
        case .stanza: return "叠章对照"
        case .prosody: return "逐字格律"
        }
    }
}

/// 命例盘一打开(从正文的「盘」点进来):iPad 上给大一号的页式表单,横屏时盘与原文才排得下左右两栏;手机与 iOS 17 照旧。
private struct PillarSizing: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View {
        if on, UIDevice.current.userInterfaceIdiom == .pad, #available(iOS 18.0, *) { content.presentationSizing(.page) }
        else { content }
    }
}

/// 只有卡:表单按内容高(同原来的说明卡);有汇读 / 目录:半屏与全屏两档(手机可拉到全屏;iPad 是表单,档位不起作用)。
private struct StudyDetents: ViewModifier {
    let cardOnly: Bool
    let height: CGFloat
    @Binding var detent: PresentationDetent
    /// 爻位卡一行一项、卡底还有一爻一汇的入口:封顶放高些,一打开就看得到底。
    var cap: CGFloat = 620
    func body(content: Content) -> some View {
        if cardOnly { content.modifier(FitDetent(height: height, fallback: 420, cap: cap)) }
        // iPad 上汇读 / 目录 / 这一篇怎么走 / 拆这一卷:系统表单竖屏只有约 650 点高、长列表只露五六行,iOS 18 起改整页尺寸(同目录表单)
        else { content.presentationDetents([.medium, .large], selection: $detent).modifier(TallPadSheet(on: true)) }
    }
}

// MARK: 说明卡

/// 说明卡的内容(原 StudyCardSheet):kicker、名、爻题拆解、brief、body、例句、层的交代;
/// 再加由它来的成语、「全书还有 N 处 / 同一母题」、相关的卡(see)。
struct StudyCardPage: View {
    let ref: StudyCardRef
    let study: StudyPack
    let accent: Color
    @Binding var measured: CGFloat
    var openCard: (String) -> Void
    var openSet: (String) -> Void

    var body: some View {
        let card = study.card(ref.key)
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let k = card?.kicker { Text(k).font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent) }
                Text(card?.name ?? "").font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text)
                    .accessibilityAddTraits(.isHeader)
                if let t = ref.lineTitle, let ex = YiPart.explain(lineTitle: t) {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text(t).font(Fonts.song(19, bold: true)).foregroundStyle(accent)
                        Text(ex).font(Fonts.sys(16, weight: .medium)).lineSpacing(5).foregroundStyle(Ink.text)
                    }
                    .padding(.horizontal, 14).padding(.vertical, 12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(accent.opacity(0.09), in: RoundedRectangle(cornerRadius: 12))
                    .accessibilityElement(children: .combine)
                }
                if let b = card?.brief { Text(b).font(Fonts.sys(17, weight: .medium)).lineSpacing(5).foregroundStyle(Ink.text) }
                ForEach(card?.body ?? [], id: \.self) { p in
                    Text(p).font(Fonts.sys(16, for: p)).lineSpacing(7).foregroundStyle(Ink.soft)
                }
                if let eg = card?.eg {
                    HStack(alignment: .top, spacing: 12) {
                        RoundedRectangle(cornerRadius: 2).fill(accent.opacity(0.7)).frame(width: 3)
                        VStack(alignment: .leading, spacing: 6) {
                            Text(eg.q).font(Fonts.song(18)).lineSpacing(6).foregroundStyle(Ink.text)
                            Text("—— " + eg.from).font(Fonts.sys(13)).foregroundStyle(Ink.faint)
                        }
                    }
                    .padding(.top, 2)
                    .accessibilityElement(children: .combine)
                }
                if let cy = card?.chengyu, !cy.isEmpty { chengyu(cy) }
                // 证据卡的引文:站内导读的原话,一条一块
                if let cs = card?.cites, !cs.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        ForEach(cs, id: \.self) { c in DaoduQuote(quote: c.quote) }
                    }
                }
                let rel = study.relatedSets(card: ref.key)
                if !rel.isEmpty {
                    VStack(spacing: 8) {
                        ForEach(rel, id: \.key) { r in setLink(r.key, r.set) }
                    }
                    .padding(.top, 4)
                }
                // 相关的卡里,已经作为上面汇读的卡出现过的不再列(故事卡的 see 常指向所在母题的卡)
                let relCards = Set(rel.compactMap(\.set.card))
                let see = (card?.see ?? []).filter { study.card($0) != nil && !relCards.contains($0) }
                if !see.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("相关").font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(accent)
                        ChipFlow(spacing: 8) {
                            ForEach(see, id: \.self) { k in
                                Button { openCard(k) } label: {
                                    HStack(spacing: 4) {
                                        Text(study.card(k)?.name ?? k).font(Fonts.song(15))
                                        Image(systemName: "chevron.right").font(Fonts.sys(9, weight: .bold)).foregroundStyle(Ink.faint)
                                    }
                                    .foregroundStyle(Ink.text)
                                    .padding(.horizontal, 11).padding(.vertical, 7)
                                    .background(accent.opacity(0.08), in: Capsule())
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("相关的卡：" + (study.card(k)?.name ?? k))
                            }
                        }
                    }
                    .padding(.top, 4)
                }
                if let l = card?.layer, let layer = study.layers[l], !layer.note.isEmpty {
                    Rectangle().fill(Ink.line).frame(height: 0.5).padding(.top, 4)
                    Text(layer.note).font(Fonts.sys(14)).lineSpacing(6).foregroundStyle(Ink.faint)
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(24)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { measured = $0 + 12 }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    /// 由这一则来的成语:成语、出处那句;后人概括的(原文里没有这几个字)标出来。
    private func chengyu(_ cy: [StudyPack.Chengyu]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("由它来的成语").font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(accent)
            ForEach(cy, id: \.self) { c in
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(c.text).font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text)
                        if c.later {
                            Text("后人概括").font(Fonts.sys(11, weight: .semibold)).foregroundStyle(Ink.soft)
                                .padding(.horizontal, 6).padding(.vertical, 2).background(Ink.line, in: Capsule())
                        }
                    }
                    if !c.from.isEmpty { Text("出自「\(c.from)」").font(Fonts.song(15)).foregroundStyle(Ink.soft).lineSpacing(4) }
                    if let n = c.note { Text(n).font(Fonts.sys(13)).foregroundStyle(Ink.faint) }
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        .padding(.top, 2)
    }

    /// 「全书还有 N 处」/「同一母题」:点了换成那一组汇读。
    private func setLink(_ key: String, _ s: StudyPack.StudySet) -> some View {
        let n = s.items.count
        // 伪书的辨伪总卡:「它依附的原文 N 处 ›」(条目是跨书落点,点了走跨书那条路)
        let forgery = study.isForgery && ref.key == "forgery"
        let title: String = {
            if forgery { return "\(s.name) \(n) 处" }
            switch s.kind {
            case "motif": return "同一母题 · \(s.name)"
            case "person" where ref.key.hasPrefix("story:"): return "\(s.name)在书里的 \(n) 处"
            default: return "全书还有 \(n) 处 · \(s.name)"
            }
        }()
        let sub: String? = forgery ? nil : s.kind == "motif" ? "\(n) 则\u{FF0C}换着讲同一个意思" : "\(StudyKind.label(s.kind))汇读\u{FF0C}按篇次排"
        return Button { openSet(key) } label: {
            HStack(spacing: 12) {
                Image(systemName: "square.stack.3d.up").font(Fonts.sys(15, weight: .medium)).foregroundStyle(accent).frame(width: 22)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                    if let sub { Text(sub).font(Fonts.sys(12)).foregroundStyle(Ink.soft) }
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.horizontal, 14).padding(.vertical, 11)
            .background(accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
            .contentShape(RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 汇读

/// 一组汇读:名、种类、卡的一句话;下面按章排各处,每条是那一段原文的两三行(命中的字加重)与条目附注。
struct StudySetPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let key: String
    let accent: Color
    var openCard: (String) -> Void
    var jump: (Int) -> Void

    var body: some View {
        let items = study.orderedItems(key)
        // 按章分组;条目下标是排好序后的下标(顺着读也按它走)
        // 跨书的条目(at 带 book)排在本书各处之后,按书、章分组
        let groups: [(ch: Int, book: String?, rows: [(i: Int, item: StudyPack.SetItem)])] = items.enumerated().reduce(into: []) { acc, e in
            if let l = acc.last, l.ch == e.element.at.ch, l.book == e.element.at.book { acc[acc.count - 1].rows.append((e.offset, e.element)) }
            else { acc.append((e.element.at.ch, e.element.at.book, [(e.offset, e.element)])) }
        }
        // 机取目录型(词牌、诗人):一章一首的书(宋词、元曲),章名就是条目附注,不另起章头
        let catalog = StudyKind.catalog.contains(study.set(key)?.kind ?? "")
        let headless = catalog && study.set(key)?.kind != "formula" && groups.allSatisfy { $0.rows.count == 1 && $0.book == nil }
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                header(items.count)
                    .padding(.bottom, 10)
                ForEach(groups, id: \.rows.first?.i) { g in
                    Section {
                        ForEach(Self.merged(g.rows), id: \.i) { r in
                            if catalog && study.set(key)?.kind != "formula" { poemRow(r.i, r.item, divider: headless && r.i > 0) } else { row(r.i, r.item, place: g.ch, also: r.also) }
                        }
                    } header: {
                        if !headless {
                        HStack(spacing: 8) {
                            Text(g.book.map { CrossBook.bookTitle($0) + (CrossBook.place(StudyPack.Loc(ch: g.ch, book: $0)).map { " · " + $0 } ?? "") }
                                 ?? pack.map { StudyPlace.name(book, $0, ch: g.ch) } ?? "第 \(g.ch) \(book.unit)")
                                .font(Fonts.sys(12.5, weight: .semibold)).kerning(1).foregroundStyle(accent)
                            Rectangle().fill(Ink.line).frame(height: 0.5)
                        }
                        .padding(.top, 18).padding(.bottom, 2)
                        .accessibilityAddTraits(.isHeader)
                        }
                    }
                }
            }
            .frame(maxWidth: 640, alignment: .leading)
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 32)
            .frame(maxWidth: .infinity)
        }
    }

    @ViewBuilder private func header(_ n: Int) -> some View {
        let s = study.set(key)
        let card = s?.card.flatMap { study.card($0) }
        let kind = s?.kind ?? ""
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Text(study.kindLabel(set: key)).font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                Text("· 全书 \(n) \(StudyKind.unit(kind))").font(Fonts.sys(13)).foregroundStyle(Ink.faint)
            }
            Text(s?.name ?? key).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text)
                .accessibilityAddTraits(.isHeader)
            if let a = s?.aliases, !a.isEmpty {
                Text("又称 " + a.joined(separator: "、")).font(Fonts.sys(13)).foregroundStyle(Ink.soft)
            }
            if let b = card?.brief ?? s?.note {
                Text(b).font(Fonts.sys(16, weight: .medium)).lineSpacing(5).foregroundStyle(Ink.text)
            }
            // 机取的几种:交代一句是机器从哪取的、按什么排;方另挂常驻的「非医疗建议」
            if kind == "formula" {
                Text("第一条是方的定义处\u{FF0C}其余是用到这个方的条文\u{FF0C}按原书次序").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                MedNoteLine()
            } else if kind == "poet" || kind == "form" {
                Text("按书中次序一首一条\u{FF1B}名目是从题目里机取的\u{FF0C}只为检索").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
            }
            if let ck = s?.card, card != nil {
                Button { openCard(ck) } label: {
                    HStack(spacing: 4) {
                        Text("看说明").font(Fonts.sys(14, weight: .semibold))
                        Image(systemName: "chevron.right").font(Fonts.sys(10, weight: .bold))
                    }
                    .foregroundStyle(accent)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(accent.opacity(0.1), in: Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("看说明：" + (card?.name ?? ""))
            }
        }
    }

    /// 诗词曲的一首:题目(条目附注,机取时带的原题)一行,下面是首句。诗题段(唐诗 kind == title)取它下一段作首句。
    private func poemRow(_ i: Int, _ item: StudyPack.SetItem, divider: Bool) -> some View {
        let first: String = {
            guard item.at.book == nil, let c = pack?.chapter(item.at.ch) else { return StudyPlace.text(pack, item.at) }
            var seg = item.at.seg ?? 0
            if c.segs[safe: seg]?.kind == "title" { seg += 1 }
            return c.segs[safe: seg]?.o ?? ""
        }()
        let title = item.note ?? pack.map { StudyPlace.name(book, $0, ch: item.at.ch) } ?? ""
        return Button { jump(i) } label: {
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text("\(i + 1)").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint).frame(minWidth: 18, alignment: .trailing)
                    Text(title).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text).lineLimit(2).multilineTextAlignment(.leading)
                }
                Text(StudyPlace.excerpt(first, k: item.at.k.flatMap { first.contains($0) ? $0 : nil }, accent: accent, size: 16))
                    .font(Fonts.song(16)).lineSpacing(4).foregroundStyle(Ink.soft).lineLimit(2).multilineTextAlignment(.leading)
                    .padding(.leading, 26)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 11)
            .overlay(alignment: .top) { if divider { Rectangle().fill(Ink.line).frame(height: 0.5) } }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("第 \(i + 1) 首，" + title + "," + String(first.prefix(40)))
        .accessibilityHint("跳到这一首")
        .accessibilityAddTraits(.isButton)
    }

    static let roleNote = ["问": "发问", "答": "作答", "言": "发言"]

    /// 同一段里挂了几处(道德经第一章「道可道」「非常道」各一条)的,并成一行、几处都加重,不把同一段摘两遍;
    /// 只并没有附注的相邻条目(带 note 的各自说的不是一回事),下标取第一条的(点了从它顺着读)。
    static func merged(_ rows: [(i: Int, item: StudyPack.SetItem)]) -> [(i: Int, item: StudyPack.SetItem, also: [String])] {
        var out: [(i: Int, item: StudyPack.SetItem, also: [String])] = []
        for r in rows {
            if let l = out.last, l.item.at.book == r.item.at.book, l.item.at.ch == r.item.at.ch, let s = r.item.at.seg, l.item.at.seg == s,
               (l.item.note ?? "").isEmpty, (r.item.note ?? "").isEmpty {
                if let k = r.item.at.k, !k.isEmpty { out[out.count - 1].also.append(k) }
                continue
            }
            out.append((r.i, r.item, []))
        }
        return out
    }

    private func row(_ i: Int, _ item: StudyPack.SetItem, place ch: Int, also: [String] = []) -> some View {
        let o = StudyPlace.text(pack, item.at)
        return Button { jump(i) } label: {
            VStack(alignment: .leading, spacing: 6) {
                if !o.isEmpty {
                    Text(StudyPlace.excerpt(o, k: item.at.k, also: also, accent: accent, size: 17))
                        .font(Fonts.song(17)).lineSpacing(5).foregroundStyle(Ink.text)
                        .lineLimit(3).multilineTextAlignment(.leading)
                } else if item.at.book != nil {
                    // 跨书落点、那本书不在本机:没有原文可摘,只写出那几个字(有的话)并交代一句,不留一块空白
                    if let k = item.at.k, !k.isEmpty { Text(k).font(Fonts.song(17, bold: true)).foregroundStyle(accent).lineLimit(2) }
                    Text("那本书还没放上书桌，放上后这里摘原文").font(Fonts.sys(12.5)).foregroundStyle(Ink.faint)
                }
                // 机取的组(古文「同题 · 世说新语」)note 常就是篇名,而篇名已在这一处的抬头上,不再重复一行
                if let n = item.note, !n.isEmpty, item.at.book != nil || !(pack.map { StudyPlace.name(book, $0, ch: item.at.ch) } ?? "").contains(n) {
                    // 人物组的 note 是一个字的角色(问 / 答 / 言),单挂一个字看不懂:说成「发问」「作答」「发言」
                    Text(Self.roleNote[n] ?? n).font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 11)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([item.at.book.map { _ in CrossBook.line(item.at) } ?? pack.map { StudyPlace.name(book, $0, ch: ch) }, item.note.map { Self.roleNote[$0] ?? $0 }, o.count > 60 ? String(o.prefix(60)) : o].compactMap { $0 }.joined(separator: ","))
        .accessibilityHint("跳到这一处")
        .accessibilityAddTraits(.isButton)
    }
}

// MARK: 第二目录

/// 第二目录(孔门四科、寓言目录):条目可按标签(母题)筛;点条目——有落点的跳过去(沿筛出来的这一串顺着读),
/// 只挂了汇读的进汇读,只有卡的看说明。
/// 条目带 `group:` 标签的(诗经三百零五篇按国风 / 各什):按它分成节(节名取结构图里相应节点的题名,没有的取章题),
/// 顶上一个筛选框输字即筛题名;`group:` 标签不再列成筛选小签。重章的诗名后带「叠」字小章。
struct StudyIndexPage: View {
    let book: BookInfo
    let pack: BookPack?
    let study: StudyPack
    let key: String
    let accent: Color
    var openCard: (String) -> Void
    var openSet: (String) -> Void
    var jump: (StudyPack.Loc, ReaderModel.Trail?) -> Void
    @State private var tag: String?
    #if DEBUG
    @State private var query = ProcessInfo.processInfo.environment["DESK_INDEX_Q"] ?? ""     // 调试:DESK_INDEX_Q=字 打开就筛好
    #else
    @State private var query = ""
    #endif

    private static func isGroup(_ t: String) -> Bool { t.hasPrefix("group:") }
    /// 条目多于这么多条就出筛选框(词牌 153、方名 113、诗目 320)。
    private static let searchFrom = 24
    /// 标签多于这么多个就不排成一溜筛选小签(诗目按 77 位诗人):筛选框连标签名一起筛。
    private static let chipMax = 16
    /// 按年代目录(战国策)的凡例:数据里的 note 没说到的补上(规格 §8.8 W7)。
    static let eraLegend = "只据篇中人物在位推定\u{FF0C}存疑的放宽区间"

    /// 这一条筛不筛得中:题名、附注、标签名(诗人)。
    private func matches(_ it: StudyPack.IndexItem, _ q: String) -> Bool {
        q.isEmpty || it.title.contains(q) || (it.note ?? "").contains(q)
            || (it.tags ?? []).contains { study.set($0)?.name.contains(q) == true }
    }

    var body: some View {
        if let ix = study.index(key) {
            let grouped = ix.items.contains { ($0.tags ?? []).contains(where: Self.isGroup) }
            let allTags = ix.items.flatMap { $0.tags ?? [] }.filter { !grouped || !Self.isGroup($0) }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
            let tags = allTags.count > Self.chipMax ? [] : allTags
            let searchable = grouped || ix.items.count > Self.searchFrom
            let q = query.trimmingCharacters(in: .whitespaces)
            let shown = ix.items.filter { (tag == nil || ($0.tags ?? []).contains(tag!)) && matches($0, q) }
            let med = study.isFormulaIndex(ix)
            let legend: String? = {
                if key == "era" { return (ix.note ?? "").contains("推定") ? ix.note : [ix.note, Self.eraLegend].compactMap { $0 }.joined(separator: "\u{3002}") }
                return ix.note
            }()
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0, pinnedViews: grouped ? [.sectionHeaders] : []) {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("第二目录 · \(ix.items.count) 条").font(Fonts.sys(13, weight: .semibold)).kerning(1.5).foregroundStyle(accent)
                        Text(ix.title).font(Fonts.song(28, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
                        // 目录的 note 是凡例(题目里机取、按年代只据人物在位推定):前面标「凡例」
                        if let n = legend {
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text("凡例").font(Fonts.sys(11.5, weight: .semibold)).foregroundStyle(accent)
                                    .padding(.horizontal, 6).padding(.vertical, 2)
                                    .overlay(RoundedRectangle(cornerRadius: 4).stroke(accent.opacity(0.45), lineWidth: 0.75))
                                Text(n).font(Fonts.sys(15)).lineSpacing(5).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                            }
                            .accessibilityElement(children: .combine)
                        }
                        if med { MedNoteLine() }
                        HStack(spacing: 8) {
                            if let c = ix.card, study.card(c) != nil { pill("看说明", icon: "info.circle") { openCard(c) } }
                            if let at = ix.at { pill("出处", icon: "arrow.right") { jump(at, nil) } }
                        }
                    }
                    .padding(.bottom, 12)
                    if searchable { searchField.padding(.bottom, 8) }
                    if !tags.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                filterChip("全部", on: tag == nil) { tag = nil }
                                ForEach(tags, id: \.self) { t in filterChip(study.set(t)?.name ?? t, on: tag == t) { tag = tag == t ? nil : t } }
                            }
                            .padding(.vertical, 2)
                        }
                        .padding(.bottom, 6)
                    }
                    if !grouped, shown.isEmpty, !q.isEmpty {
                        Text("没有找到「\(q)」").font(Fonts.sys(15)).foregroundStyle(Ink.soft)
                            .frame(maxWidth: .infinity).padding(.vertical, 40)
                    }
                    if grouped {
                        ForEach(sections(shown), id: \.key) { sec in
                            Section {
                                ForEach(sec.rows, id: \.i) { r in
                                    row(r.item, trail: trailFor(shown, ix, at: r.i))
                                    Rectangle().fill(Ink.line).frame(height: 0.5)
                                }
                            } header: { sectionHeader(sec.title, kicker: sec.kicker, count: sec.rows.count) }
                        }
                        if shown.isEmpty, !q.isEmpty {
                            Text("没有找到「\(q)」").font(Fonts.sys(15)).foregroundStyle(Ink.soft)
                                .frame(maxWidth: .infinity).padding(.vertical, 40)
                        }
                    } else {
                        ForEach(Array(shown.enumerated()), id: \.offset) { i, it in
                            row(it, trail: trailFor(shown, ix, at: i))
                            Rectangle().fill(Ink.line).frame(height: 0.5)
                        }
                    }
                }
                .frame(maxWidth: 640, alignment: .leading)
                .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 32)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.immediately)
        }
    }

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").font(Fonts.sys(14, weight: .medium)).foregroundStyle(Ink.faint)
            TextField(placeholder, text: $query)
                .font(Fonts.sys(16)).submitLabel(.search).autocorrectionDisabled()
            if !query.isEmpty {
                Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Ink.faint) }
                    .accessibilityLabel("清除")
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 9)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 1))
    }

    /// 按 group: 标签分节(按条目先后):节名取结构图里恰好盖住这一章的节点(上一层节点作小字),没有的取章题(小字是盖住它的顶层节点)。
    private func sections(_ shown: [StudyPack.IndexItem]) -> [(key: String, title: String, kicker: String?, rows: [(i: Int, item: StudyPack.IndexItem)])] {
        var out: [(key: String, title: String, kicker: String?, rows: [(i: Int, item: StudyPack.IndexItem)])] = []
        for (i, it) in shown.enumerated() {
            let g = (it.tags ?? []).first(where: Self.isGroup) ?? ""
            if let j = out.firstIndex(where: { $0.key == g }) { out[j].rows.append((i, it)); continue }
            let name = groupName(g, ch: it.at?.ch)
            out.append((g, name.title, name.kicker, [(i, it)]))
        }
        return out
    }

    private func groupName(_ g: String, ch: Int?) -> (title: String, kicker: String?) {
        if let ch {
            // 深度优先找恰好只盖这一章的节点,带上它的上一层
            func find(_ ns: [StudyPack.Node], parent: String?) -> (String, String?)? {
                for n in ns {
                    if let s = n.span, s.lowerBound == ch, s.upperBound == ch { return (n.title, parent) }
                    if let s = n.span, s.contains(ch), let hit = find(n.children ?? [], parent: n.title) { return hit }
                }
                return nil
            }
            let nodes = study.outlines.first { $0.kindValue == .tree }?.nodes ?? []
            if let hit = find(nodes, parent: nil) { return hit }
            let top = nodes.first { $0.span?.contains(ch) == true }?.title
            if let c = pack?.chapters[safe: ch - 1], !c.title.isEmpty { return (c.title, top == c.title ? nil : top) }
        }
        return (study.set(g)?.name ?? (g.isEmpty ? "其他" : g), nil)
    }

    private func sectionHeader(_ title: String, kicker: String?, count: Int) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            if let k = kicker { Text(k).font(Fonts.sys(12, weight: .semibold)).kerning(1).foregroundStyle(accent) }
            Text(title).font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
            Spacer()
            Text("\(count)").font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.faint)
        }
        .padding(.top, 16).padding(.bottom, 6)
        .frame(maxWidth: .infinity)
        .background(Ink.paper)
        .overlay(alignment: .bottom) { Rectangle().fill(Ink.line).frame(height: 0.5) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel((kicker.map { $0 + "," } ?? "") + title + ",\(count) 条")
        .accessibilityAddTraits(.isHeader)
    }

    /// 从第 i 条起顺着读:只串有落点的条目(筛过的话只串筛出来的)。
    private func trailFor(_ shown: [StudyPack.IndexItem], _ ix: StudyPack.Index, at i: Int) -> ReaderModel.Trail? {
        guard let at = shown[i].at, at.book == nil else { return nil }       // 跨书的一处不进顺着读
        let withAt = shown.enumerated().filter { $0.element.at != nil && $0.element.at?.book == nil }
        guard let pos = withAt.firstIndex(where: { $0.offset == i }) else { return nil }
        let name = tag.flatMap { study.set($0)?.name }.map { ix.title + " · " + $0 } ?? ix.title
        return ReaderModel.Trail(name: name, locs: withAt.compactMap(\.element.at), index: pos)
    }

    /// 筛选框的提示:诗目「按题名或诗人筛」、方名 / 词牌「按方名筛」「按词牌筛」,别的「按题名筛」。
    private var placeholder: String {
        if allTagsNamed { return "按题名或诗人筛" }
        if let ix = study.index(key), ix.items.allSatisfy({ ($0.sets ?? []).count == 1 && StudyKind.catalog.contains(study.set($0.sets![0])?.kind ?? "") }) {
            return "按" + ix.title + "筛"
        }
        return "按题名筛"
    }
    /// 诗目这类:条目挂着诗人标签(poet: 汇读),筛选框也认诗人名。
    private var allTagsNamed: Bool {
        study.index(key)?.items.contains { ($0.tags ?? []).contains { study.set($0)?.kind == "poet" } } == true
    }

    @ViewBuilder private func row(_ it: StudyPack.IndexItem, trail: ReaderModel.Trail?) -> some View {
        let sets = (it.sets ?? []).filter { study.set($0) != nil }
        let card = it.card.flatMap { study.card($0) != nil ? $0 : nil }
        // 词牌 / 诗人 / 方名(机取目录型,一条挂一组):一行——名字、「N 首 / N 处」、›,点了进那一组(方的定义处是那一组的第一条)
        if sets.count == 1, card == nil, let s = study.set(sets[0]), StudyKind.catalog.contains(s.kind) {
            catalogRow(it, setKey: sets[0])
        } else {
            plainRow(it, sets: sets, card: card, trail: trail)
        }
    }

    private func catalogRow(_ it: StudyPack.IndexItem, setKey: String) -> some View {
        Button { openSet(setKey) } label: {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(it.title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text).lineLimit(1)
                Spacer(minLength: 8)
                if let n = it.note { Text(n).font(Fonts.sys(13)).foregroundStyle(Ink.soft) }
                Image(systemName: "chevron.right").font(Fonts.sys(11, weight: .bold)).foregroundStyle(Ink.faint)
            }
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(it.title + (it.note.map { "," + $0 } ?? ""))
        .accessibilityHint("看这一组")
        .accessibilityAddTraits(.isButton)
    }

    @ViewBuilder private func plainRow(_ it: StudyPack.IndexItem, sets: [String], card: String?, trail: ReaderModel.Trail?) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 10) {
                let head = VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(it.title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                        // 重章的诗(读法包 stanzas):诗名后同阅读页诗题旁的那枚「叠」字小章
                        if let at = it.at, at.book == nil, let seg = at.seg, study.poem(ch: at.ch, titleSeg: seg)?.repeat == true {
                            StanzaBadgeView(accent: accent).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 3 }
                        }
                    }
                    if let n = it.note { Text(n).font(Fonts.sys(13)).foregroundStyle(Ink.soft) }
                    let tagNames = (it.tags ?? []).filter { !Self.isGroup($0) }.compactMap { study.set($0)?.name }     // group: 已是节名,不在行里重写
                    if !tagNames.isEmpty { Text(tagNames.joined(separator: " · ")).font(Fonts.sys(12)).foregroundStyle(accent.opacity(0.85)) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
                if it.at != nil || sets.count == 1 || card != nil {
                    Button {
                        if let at = it.at { jump(at, trail) } else if sets.count == 1 { openSet(sets[0]) } else if let card { openCard(card) }
                    } label: { head }
                    .buttonStyle(.plain)
                    .accessibilityHint(it.at != nil ? "跳到这一处" : sets.count == 1 ? "看这一组汇读" : "看说明")
                } else {
                    // 只挂了几组汇读的条目(四科「德行」):题目只是标题,点下面的人
                    head.accessibilityAddTraits(.isHeader)
                }
                if let card, it.at != nil {
                    Button { openCard(card) } label: {
                        Image(systemName: "info.circle").font(Fonts.sys(17)).foregroundStyle(accent).frame(width: 36, height: 36)
                    }
                    .accessibilityLabel("看说明：" + it.title)
                }
            }
            // 一条下挂几组汇读(四科「德行」四个人):逐个列出,点了进那一组
            if sets.count > 1 {
                ChipFlow(spacing: 8) {
                    ForEach(sets, id: \.self) { k in
                        if let s = study.set(k) {
                            Button { openSet(k) } label: { SetChip(name: s.name, count: s.items.count, accent: accent) }
                                .buttonStyle(.plain)
                                .accessibilityLabel("\(s.name)，\(s.items.count) 处")
                        }
                    }
                }
            }
        }
        .padding(.vertical, 12)
    }

    private func pill(_ t: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(t, systemImage: icon).font(Fonts.sys(14, weight: .semibold)).foregroundStyle(accent)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(accent.opacity(0.1), in: Capsule())
        }
        .buttonStyle(.plain)
    }

    private func filterChip(_ t: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(Fonts.sys(13.5, weight: on ? .semibold : .regular))
                .foregroundStyle(on ? .white : Ink.text)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(on ? AnyShapeStyle(accent) : AnyShapeStyle(Ink.card), in: Capsule())
                .overlay(Capsule().stroke(on ? .clear : Ink.line, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// 一组汇读的小签:名 + 处数。
struct SetChip: View {
    let name: String
    let count: Int
    let accent: Color
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 5) {
            Text(name).font(Fonts.song(15)).foregroundStyle(Ink.text)
            Text("\(count)").font(Fonts.num(11, weight: .medium)).foregroundStyle(Ink.faint)
        }
        .padding(.horizontal, 11).padding(.vertical, 7)
        .background(accent.opacity(0.08), in: Capsule())
    }
}

/// 自动折行的一排小签。
struct ChipFlow: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, line: CGFloat = 0, maxX: CGFloat = 0
        for s in subviews {
            let z = s.sizeThatFits(.unspecified)
            if x > 0, x + z.width > w { y += line + spacing; x = 0; line = 0 }
            x += z.width + spacing; line = max(line, z.height); maxX = max(maxX, x - spacing)
        }
        return CGSize(width: proposal.width ?? maxX, height: y + line)
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = b.minX, y = b.minY, line: CGFloat = 0
        for s in subviews {
            let z = s.sizeThatFits(.unspecified)
            if x > b.minX, x + z.width > b.maxX { y += line + spacing; x = b.minX; line = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(z))
            x += z.width + spacing; line = max(line, z.height)
        }
    }
}

// MARK: 书首页的「汇读」一块

/// 书首页:读法包有 sets / indexes 时出。第二目录各一行;汇读按种类分组列名字与处数,点了进表单。
struct StudySetsEntry: View {
    let book: BookInfo
    var open: (StudyRoute) -> Void
    @State private var expanded: Set<String> = []
    private static let fold = 12      // 一类超过这么多组先收起

    var body: some View {
        if let s = StudyStore.pack(book.id), !(s.sets.isEmpty && s.indexes.isEmpty) {
            let accent = book.theme.accentColor
            // 词牌 / 诗人 / 方这几种机取的汇读,第二目录里一条一组都列着了,这里不再排一堆小签
            let listed = Set(s.indexes.flatMap { $0.items.flatMap { ($0.sets ?? []) + ($0.tags ?? []) } })
            // 第二目录里列着的组:词牌 / 诗人 / 方这几种机取的不再排小签;只有一处、没有卡的(古文「出处与作者」里的李斯、王勃…)
            // 排成小签也毫无「汇」可言,只让「还有 49 个」更长——都从第二目录点得进去
            let chip: (String, StudyPack.StudySet) -> Bool = { key, st in
                !listed.contains(key) || !(StudyKind.catalog.contains(st.kind) || (st.items.count < 2 && st.card == nil))
            }
            let kinds = Set(s.sets.filter { chip($0.key, $0.value) }.values.map(\.kind))
                .sorted { (StudyKind.order.firstIndex(of: $0) ?? 99, $0) < (StudyKind.order.firstIndex(of: $1) ?? 99, $1) }
            let onlyIndexes = kinds.isEmpty && !s.indexes.isEmpty
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 12) {
                    Image(systemName: onlyIndexes ? "list.bullet.rectangle" : "square.stack.3d.up").font(Fonts.sys(16, weight: .medium)).foregroundStyle(accent).frame(width: 22)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(onlyIndexes ? "第二目录" : "汇读").font(Fonts.song(17, bold: true)).foregroundStyle(Ink.text)
                        // 没有按人的组(参同契、诗词、中医……)就不说「按人」
                        Text(onlyIndexes ? "原书次序之外的几种查法" : kinds.contains("person") ? "把散在全书的话按人、按题拢到一起看" : "把散在全书的话按题拢到一起看").font(Fonts.sys(12.5)).foregroundStyle(Ink.soft)
                    }
                }
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isHeader)
                // 伪书的证据卡组、手法卡组已经排在「这本书的形」里,这里不再列
                ForEach(s.isForgery ? [] : s.indexes, id: \.key) { ix in
                    Button { open(.index(ix.key)) } label: {
                        HStack(spacing: 10) {
                            Image(systemName: "list.bullet.rectangle").font(Fonts.sys(14)).foregroundStyle(accent)
                            Text(ix.title).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
                            Text("\(ix.items.count) 条").font(Fonts.sys(12)).foregroundStyle(Ink.faint)
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(Fonts.sys(12, weight: .bold)).foregroundStyle(Ink.faint)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 10)
                        .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 10))
                        .contentShape(RoundedRectangle(cornerRadius: 10))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(ix.title)，\(ix.items.count) 条")
                }
                ForEach(kinds, id: \.self) { kind in
                    let all = ordered(s, kind).filter { chip($0.key, $0.set) }
                    let open1 = expanded.contains(kind) || all.count <= Self.fold + 2
                    VStack(alignment: .leading, spacing: 8) {
                        Text(StudyKind.label(kind)).font(Fonts.sys(12, weight: .semibold)).kerning(2).foregroundStyle(accent)
                            .accessibilityAddTraits(.isHeader)
                        ChipFlow(spacing: 8) {
                            ForEach(open1 ? all : Array(all.prefix(Self.fold)), id: \.key) { e in
                                Button { open(.set(e.key)) } label: { SetChip(name: e.set.name, count: e.set.items.count, accent: accent) }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel("\(e.set.name)，\(e.set.items.count) 处")
                            }
                            if !open1 {
                                Button { withAnimation(.easeOut(duration: 0.2)) { _ = expanded.insert(kind) } } label: {
                                    Text("还有 \(all.count - Self.fold) 个").font(Fonts.sys(13, weight: .medium)).foregroundStyle(accent)
                                        .padding(.horizontal, 11).padding(.vertical, 7)
                                        .overlay(Capsule().stroke(accent.opacity(0.35), lineWidth: 1))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Ink.card, in: RoundedRectangle(cornerRadius: 14))
        }
    }

    /// 人物按出现次数多少排(孔子、子路在前);别的按在书里第一次出现的先后。
    private func ordered(_ s: StudyPack, _ kind: String) -> [(key: String, set: StudyPack.StudySet)] {
        let first: (StudyPack.StudySet) -> (Int, Int) = { st in st.items.map { ($0.at.ch, $0.at.seg ?? 0) }.min { $0 < $1 } ?? (Int.max, 0) }
        return s.sets(kind: kind).sorted { a, b in
            if kind == "person", a.set.items.count != b.set.items.count { return a.set.items.count > b.set.items.count }
            let fa = first(a.set), fb = first(b.set)
            return fa != fb ? fa < fb : a.key < b.key
        }
    }
}


/// 表单上下沿各一小段(14 点)把滚动内容淡掉。
/// iOS 26 的表单(iPad 上的浮动表单最明显)在上下沿、两个圆角外侧约 10 点宽的一圈里,还会把贴边的滚动内容再画一遍
/// (表单视图、滚动视图都裁边,`.clipped()`、关滚动边缘效果、换不透明表单底都挡不住,像是玻璃边沿取样内容):
/// 上滚时一行字从表单上沿、圆角处露出半截,长卡的下沿也露。贴边那一小段内容先淡掉,就没有东西可漏。
/// 静止时卡顶留白(22 点)、卡底留白(20 点)都比这一段宽,看不出变化;只在滚动时字贴着上下沿淡入淡出。
/// 只在 iPad 上加(SheetEdgeFade):手机的表单不漏,而且滚动内容要铺进底部安全区,遮罩会把那一截一并遮掉。
struct EdgeFadeMask: View {
    static let fade: CGFloat = 14
    var body: some View {
        VStack(spacing: 0) {
            LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom).frame(height: Self.fade)
            Color.black
            LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom).frame(height: Self.fade)
        }
    }
}

/// 见 EdgeFadeMask:iPad 上给表单内容加上下沿淡出,手机原样。
struct SheetEdgeFade: ViewModifier {
    func body(content: Content) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad { content.mask(EdgeFadeMask()) } else { content }
    }
}
