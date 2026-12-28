import SwiftUI
import UIKit

// 观数 · 学习那几样(规格 docs/desk-reading-spec.md §6.16、§6.18、§6.19;真源 scripts/authored/desk-learn/,组包 mingli 的 same / reads / road / year):
//   同一个命造几本书怎么看(命例盘底)· 学完一课去读的几段 · 十四本的先后(课表底)· 十干走一年(调候矩阵顶)。
// 我方的字只讲书里怎么说、为什么这么说;组包里没有这几样(老包)就什么都不出。

// MARK: 数据

extension BasePack {
    /// 同一个命造被几本书引来举例。kind:differ 讲法不同 · angle 各看一面 · copy 后书抄前书。
    struct Same: Decodable, Hashable {
        var pillars: [String]
        var kind: String
        var title: String
        var note: String
        var at: [At]
        struct At: Decodable, Hashable {
            var book: String
            var ch: Int
            var seg: Int
            var say: String
            /// 那本书的一截原话与它所在的段(只列四柱、没有解说的没有)。
            var k: String?
            var kseg: Int?
            var loc: StudyPack.Loc { StudyPack.Loc(ch: ch, seg: kseg ?? seg, k: k, book: book) }
        }
        var kindName: String { kind == "differ" ? "讲法不同" : kind == "copy" ? "后书抄前书" : "各看一面" }
    }
    /// 学完一课之后读得懂的一段。
    struct Read: Decodable, Hashable {
        var book: String
        var ch: Int
        var seg: Int
        var k: String
        var why: String
        var loc: StudyPack.Loc { StudyPack.Loc(ch: ch, seg: seg, k: k, book: book) }
    }
    /// 十四本先后的一站。after:学完第几课可以走这一站(0 = 随时)。
    struct RoadStop: Decodable, Hashable {
        var title: String
        var note: String
        var after: Int
        var books: [Item]
        struct Item: Decodable, Hashable { var book: String; var ch: Int; var why: String }
    }
    /// 一个天干走一年(《穷通宝鉴》)。
    struct Year: Decodable, Hashable {
        var gan: String
        var say: String
        var months: [Month]
        var seasons: [Season]
        struct Month: Decodable, Hashable { var now: String; var turn: String? }
        struct Season: Decodable, Hashable { var title: String; var say: String; var art: String?; var basis: [StudyPack.Loc] }
    }

    /// 这四柱在别的书里也举过吗(至少两本书才算)。
    func same(_ pillars: [String]) -> Same? { same.first { $0.pillars == pillars && Set($0.at.map(\.book)).count > 1 } }
    func reads(after lesson: Int) -> [Read] { reads.indices.contains(lesson) ? reads[lesson] : [] }
    func year(_ gan: String) -> Year? { year.first { $0.gan == gan && $0.months.count == 12 && $0.seasons.count == 4 } }
}

// MARK: 同一个命造几本书对着看

/// 命例盘底的一块:每本书一栏(书名、这本书怎么看、它的一截原话、去那里),顶上一句说差别在哪。正看着的这一本标「正在看」。
struct SameChart: View {
    let s: BasePack.Same
    /// 命例所在的书与章段(正在看的那一处)。
    let owner: String
    let ch: Int
    let seg: Int
    let accent: Color
    var wide = false
    var jump: (StudyPack.Loc) -> Void
    private var library: Library { .shared }

    private func here(_ a: BasePack.Same.At) -> Bool { a.book == owner && a.ch == ch && abs(a.seg - seg) <= 1 }
    /// 正在看的排第一。
    private var order: [BasePack.Same.At] { s.at.filter(here) + s.at.filter { !here($0) } }

    var body: some View {
        let _ = library.downloading.count
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("同一个命造\u{FF0C}\(CourseText.spoken(Set(s.at.map(\.book)).count))本书都讲过").font(Fonts.sys(12.5, weight: .semibold, grow: Fonts.growGrid)).kerning(1).foregroundStyle(accent)
                Text(s.kindName).font(Fonts.sys(11, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent)
                    .padding(.horizontal, 7).padding(.vertical, 2).background(accent.opacity(0.1), in: Capsule())
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            Text(s.title).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
            Text(s.note).font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            if wide && order.count == 2 {
                HStack(alignment: .top, spacing: 12) { ForEach(order, id: \.self) { col($0) } }
            } else {
                ForEach(order, id: \.self) { col($0) }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(accent.opacity(0.05), in: RoundedRectangle(cornerRadius: 14))
    }

    private func col(_ a: BasePack.Same.At) -> some View {
        let now = here(a)
        let title = CrossBook.bookTitle(a.book)
        return VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: 6) {
                Text(title).font(Fonts.song(15.5, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                if now { Text("正在看").font(Fonts.sys(10.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(.white).padding(.horizontal, 6).padding(.vertical, 1.5).background(accent, in: Capsule()) }
            }
            Text(a.say).font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(3.5).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            if let k = a.k {
                Text("\u{300C}" + k + "\u{300D}").font(Fonts.song(15, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            }
            if !now {
                if CrossBook.isLocal(a.book) || a.book == owner { LearnGo(title: "去那本书看", spoken: "去" + title + "看", accent: accent) { jump(a.loc) } }
                else if let b = CrossBook.info(a.book) { AddBookButton(book: b, accent: accent) }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(now ? accent.opacity(0.5) : Ink.line, lineWidth: now ? 1 : 0.5))
        .accessibilityElement(children: .contain)
    }
}

/// 一枚「去那里 →」。
struct LearnGo: View {
    let title: String
    let spoken: String
    let accent: Color
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Text(title).font(Fonts.sys(13.5, weight: .semibold))
                Image(systemName: "arrow.right").font(Fonts.sys(11, weight: .bold))
            }
            .foregroundStyle(accent)
            .padding(.horizontal, 12).padding(.vertical, 6)
            .background(accent.opacity(0.1), in: Capsule())
            .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(spoken)
    }
}

// MARK: 学完这一课去读

/// 一课底下「现在读得懂的几段」:原文一截、出处、为什么读得懂;点了去那一处。课还没走完也看得见,只是题写「学完这一课」。
struct ReadsNow: View {
    let reads: [BasePack.Read]
    let book: BookInfo
    let pack: BookPack?
    let done: Bool
    let accent: Color
    var jump: (StudyPack.Loc) -> Void
    private var library: Library { .shared }

    var body: some View {
        let _ = library.downloading.count
        VStack(alignment: .leading, spacing: 10) {
            Text(done ? "这几段\u{FF0C}你现在读得懂" : "学完这一课\u{FF0C}去读这几段").font(Fonts.song(19, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader)
            ForEach(reads, id: \.self) { r in row(r) }
        }
    }

    private func row(_ r: BasePack.Read) -> some View {
        let at = r.loc.normalized(book.id)
        let own = !at.isForeign(to: book.id)
        let local = own || CrossBook.isLocal(r.book)
        let place = own ? (pack.map { "《\(book.title)》· " + StudyPlace.name(book, $0, ch: at.ch) } ?? "《\(book.title)》") : (local ? CrossBook.line(at) : CrossBook.bookTitle(r.book))
        return VStack(alignment: .leading, spacing: 6) {
            Text(place).font(Fonts.sys(12, weight: .medium)).foregroundStyle(accent).lineLimit(1)
            if local {
                Text(StudyPlace.excerpt(StudyPlace.text(pack, at), k: at.k, accent: accent, size: 17)).font(Fonts.song(17)).lineSpacing(5).foregroundStyle(Ink.text).lineLimit(2)
            } else {
                Text("\u{300C}" + r.k + "\u{300D}").font(Fonts.song(17)).lineSpacing(5).foregroundStyle(Ink.text)
            }
            Text(r.why).font(Fonts.sys(14)).lineSpacing(3).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
            if local { LearnGo(title: "去读", spoken: "去读" + place, accent: accent) { jump(at) } }
            else if let b = CrossBook.info(r.book) { AddBookButton(book: b, accent: accent) }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
    }
}

// MARK: 十四本的先后

/// 课表底下:几站,每站几本,从哪一章读起。学到了的那一站圆点实心。
struct BookRoad: View {
    let road: [BasePack.RoadStop]
    /// 学完了几课(连着学完的)。
    let lessons: Int
    let here: String
    let accent: Color
    var jump: (StudyPack.Loc) -> Void
    private var library: Library { .shared }

    var body: some View {
        let _ = library.downloading.count
        VStack(alignment: .leading, spacing: 0) {
            Text("\(Numerals.chinese(road.flatMap(\.books).count))本书\u{FF0C}先读哪本").font(Fonts.song(24, bold: true)).foregroundStyle(Ink.text).accessibilityAddTraits(.isHeader).padding(.bottom, 14)
            ForEach(Array(road.enumerated()), id: \.offset) { i, s in stop(s, last: i == road.count - 1) }
        }
    }

    private func stop(_ s: BasePack.RoadStop, last: Bool) -> some View {
        let on = lessons >= s.after
        return HStack(alignment: .top, spacing: 12) {
            ZStack(alignment: .top) {
                if !last { Rectangle().fill(accent.opacity(0.3)).frame(width: 1.2).padding(.top, 16).frame(maxHeight: .infinity) }
                Circle().fill(on ? accent : Ink.paper).overlay(Circle().stroke(accent.opacity(on ? 1 : 0.6), lineWidth: 1.4)).frame(width: 11, height: 11).padding(.top, 7)
            }
            .frame(width: 22).frame(maxHeight: .infinity, alignment: .top).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(s.title).font(Fonts.song(18, bold: true)).foregroundStyle(Ink.text)
                    if s.after > 0 { Text("学完第\(Numerals.chinese(s.after))课").font(Fonts.sys(11.5, weight: .semibold)).foregroundStyle(accent).padding(.horizontal, 7).padding(.vertical, 2).background(accent.opacity(0.1), in: Capsule()) }
                }
                .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
                Text(s.note).font(Fonts.sys(14)).lineSpacing(3.5).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                VStack(spacing: 0) {
                    ForEach(Array(s.books.enumerated()), id: \.offset) { i, b in
                        if i > 0 { Rectangle().fill(Ink.line).frame(height: 0.5) }
                        item(b)
                    }
                }
                .background(Ink.card, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Ink.line, lineWidth: 0.5))
            }
            .padding(.bottom, last ? 0 : 22)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder private func item(_ b: BasePack.RoadStop.Item) -> some View {
        let local = b.book == here || CrossBook.isLocal(b.book), title = CrossBook.bookTitle(b.book), unit = CrossBook.info(b.book)?.unit ?? "章"
        VStack(alignment: .leading, spacing: 5) {
            Text(title).font(Fonts.song(16, bold: true)).foregroundStyle(Ink.text)
            Text(b.why).font(Fonts.sys(13.5)).lineSpacing(3).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            if local { LearnGo(title: "从第\(Numerals.chinese(b.ch))\(unit)读起", spoken: title + "从第\(b.ch)\(unit)读起", accent: accent) { jump(StudyPack.Loc(ch: b.ch, seg: nil, k: nil, book: b.book == here ? nil : b.book)) } }
            else if let i = CrossBook.info(b.book) { AddBookButton(book: i, accent: accent) }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: 走一年

/// 调候那一页:「走一年」与「全表」两种看法(组包没有走一年的只有全表)。从页脚某一格点进来,走一年就停在那个干、那个月。
struct TiaohouPage: View {
    let t: BasePack.Tiaohou
    let years: [BasePack.Year]
    let accent: Color
    var focus: String? = nil
    var open: (StudyPack.Loc) -> Void
    @State private var table = false

    var body: some View {
        if years.isEmpty { TiaohouMatrix(t: t, accent: accent, focus: focus, open: open) }
        else {
            VStack(alignment: .leading, spacing: 16) {
                TwoWay(names: ["走一年", "全表"], selected: table ? 1 : 0, accent: accent, spokenPrefix: "看法") { i in withAnimation(KitMotion.fade(0.2)) { table = i == 1 } }
                    .frame(maxWidth: 360)
                if table { TiaohouMatrix(t: t, accent: accent, focus: focus, open: open) }
                else {
                    let p = (focus ?? "").replacingOccurrences(of: ":", with: "|").split(separator: "|").map(String.init)
                    YearWalk(t: t, years: years, accent: accent, gan: p.first, month: p.count > 1 ? TiaohouMatrix.months.firstIndex(of: p[1]) ?? 0 : 0, open: open)
                }
            }
            #if DEBUG
            .task { if formDebugPick?.hasPrefix("find=") == true || formDebugPick == "table" { table = true } }
            #endif
        }
    }
}

/// 选一个天干,左右拖月份:季节的画换、这个月的处境与先取的字跟着变。十二个月先取的字排在月份底下,一眼看得出哪里换了。
struct YearWalk: View {
    let t: BasePack.Tiaohou
    let years: [BasePack.Year]
    let accent: Color
    var open: (StudyPack.Loc) -> Void
    @State private var gan: String
    @State private var m: Int
    @State private var artTick = 0
    @Environment(\.colorScheme) private var scheme
    @Environment(\.horizontalSizeClass) private var hsc

    init(t: BasePack.Tiaohou, years: [BasePack.Year], accent: Color, gan: String? = nil, month: Int = 0, open: @escaping (StudyPack.Loc) -> Void) {
        self.t = t; self.years = years; self.accent = accent; self.open = open
        let g = gan.flatMap { x in years.contains { $0.gan == x } ? x : nil } ?? years.first?.gan ?? "甲"
        _gan = State(initialValue: g); _m = State(initialValue: min(11, max(0, month)))
    }

    private var y: BasePack.Year? { years.first { $0.gan == gan && $0.months.count == 12 && $0.seasons.count == 4 } }
    private func cell(_ i: Int) -> BasePack.Tiaohou.Cell? { t.cell(gan: gan, zhi: TiaohouMatrix.months[i]) }
    private func monthName(_ i: Int) -> String { MingliTables.monthName(TiaohouMatrix.months[i]) ?? TiaohouMatrix.months[i] }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            EvenRows(minItem: 24) {
                ForEach(years.map(\.gan), id: \.self) { g in
                    PickCell(text: g, color: gColor(g), selected: gan == g, accent: accent, spoken: g + "日走一年", size: 18) { withAnimation(KitMotion.fade(0.25)) { gan = g } }
                }
            }
            if let y {
                Text(y.say).font(Fonts.sys(15, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
                if hsc == .regular {
                    HStack(alignment: .top, spacing: 20) { picture(y).frame(maxWidth: 420); VStack(alignment: .leading, spacing: 14) { VStack(alignment: .leading, spacing: 6) { hint; ruler }; month(y) } }
                } else { picture(y); VStack(alignment: .leading, spacing: 6) { hint; ruler }; month(y) }
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: ArtStore.tuArrived)) { _ in artTick += 1 }
    }

    private func image(_ s: BasePack.Year.Season) -> UIImage? {
        _ = artTick
        guard let k = s.art, let b = Library.shared.book(t.book) else { return nil }
        return ArtStore.shared.image(b, .tu(k))
    }

    private func picture(_ y: BasePack.Year) -> some View {
        let i = m / 3, s = y.seasons[i], img = image(s)
        return VStack(alignment: .leading, spacing: 8) {
            if img != nil || s.art != nil {
                Color.clear.aspectRatio(1.5, contentMode: .fit)
                    .overlay {
                        ZStack {
                            Rectangle().fill(WuxingColor.of(TiaohouMatrix.seasons[i].1).opacity(0.08))
                            if let img { Image(uiImage: img).resizable().scaledToFill().opacity(scheme == .dark ? 0.78 : 1).id(s.art).transition(.opacity) }
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .animation(KitMotion.fade(0.45), value: s.art)
                    .accessibilityHidden(true)
            }
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(TiaohouMatrix.seasons[i].0).font(Fonts.song(15, bold: true, grow: Fonts.growGrid)).foregroundStyle(WuxingColor.of(TiaohouMatrix.seasons[i].1))
                Text(s.title).font(Fonts.song(15, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
            }
            Text(s.say).font(Fonts.sys(13.5, grow: Fonts.growGrid)).lineSpacing(3.5).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }

    private var hint: some View { Text("左右拖\u{FF0C}看每个月先取的字怎么换").font(Fonts.sys(12, grow: Fonts.growGrid)).foregroundStyle(Ink.faint).accessibilityHidden(true) }

    /// 十二个月的尺:上月份、下先取的字;拖着走或点一格。
    private var ruler: some View {
        GeometryReader { g in
            let w = g.size.width / 12
            HStack(spacing: 0) {
                ForEach(0..<12, id: \.self) { i in
                    let f = cell(i)?.yong.first ?? "", changed = i > 0 && cell(i - 1)?.yong.first != f
                    VStack(spacing: 3) {
                        Text(String(monthName(i).dropLast())).font(Fonts.sys(11, weight: i == m ? .bold : .regular)).lineLimit(1).fixedSize().foregroundStyle(i == m ? Ink.text : Ink.faint)
                        Text(f).font(Fonts.song(i == m ? 21 : 16, bold: true)).foregroundStyle(gColor(f)).opacity(i == m || changed || i == 0 ? 1 : 0.5)
                    }
                    .frame(width: w, height: 54)
                    .background(i == m ? accent.opacity(0.14) : WuxingColor.of(TiaohouMatrix.seasons[i / 3].1).opacity(0.07))
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 10))
            .contentShape(Rectangle())
            .onTapGesture(coordinateSpace: .local) { p in go(Int(p.x / max(1, w))) }
            .gesture(DragGesture(minimumDistance: 6).onChanged { v in go(Int(v.location.x / max(1, w))) })
        }
        .frame(height: 54)
        .accessibilityElement()
        .accessibilityLabel(gan + "日走一年")
        .accessibilityValue(monthName(m) + "\u{FF0C}先取" + (cell(m)?.yong.first ?? ""))
        .accessibilityAdjustableAction { d in go(m + (d == .increment ? 1 : -1)) }
    }

    private func go(_ i: Int) {
        let n = min(11, max(0, i))
        guard n != m else { return }
        UISelectionFeedbackGenerator().selectionChanged()
        withAnimation(KitMotion.fade(0.2)) { m = n }
    }

    @ViewBuilder private func month(_ y: BasePack.Year) -> some View {
        let x = y.months[m], c = cell(m)
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(monthName(m)).font(Fonts.song(19, bold: true, grow: Fonts.growGrid)).foregroundStyle(Ink.text)
                if let c {
                    Text("先取").font(Fonts.sys(12.5, grow: Fonts.growGrid)).foregroundStyle(Ink.soft)
                    ForEach(Array(c.yong.enumerated()), id: \.offset) { i, g in Text(g).font(Fonts.song(i == 0 ? 23 : 17, bold: true, grow: Fonts.growGrid)).foregroundStyle(gColor(g)) }
                    if c.unsure != nil { Text("两说").font(Fonts.sys(11, weight: .bold, grow: Fonts.growGrid)).foregroundStyle(.white).padding(.horizontal, 6).padding(.vertical, 1).background(Ink.cinnabar, in: Capsule()) }
                }
            }
            .accessibilityElement(children: .combine)
            Text(x.now).font(Fonts.sys(15.5, grow: Fonts.growGrid)).lineSpacing(4).foregroundStyle(Ink.text).fixedSize(horizontal: false, vertical: true)
            if let u = x.turn, m > 0 {
                HStack(alignment: .top, spacing: 8) {
                    Text("比上月").font(Fonts.sys(11.5, weight: .semibold, grow: Fonts.growGrid)).foregroundStyle(accent).padding(.top, 2)
                    Text(u).font(Fonts.sys(14.5, grow: Fonts.growGrid)).lineSpacing(3.5).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .combine)
            }
            if let c {
                formQuote(c.quote, accent: accent)
                FormGoButton(title: "读这一句", accent: accent, prominent: true) { open(c.at) }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, minHeight: 190, alignment: .topLeading)
        .background(accent.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
    }
}
