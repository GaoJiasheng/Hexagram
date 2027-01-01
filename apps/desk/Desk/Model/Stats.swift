import Foundation
import Observation

/// 一段时间里的统计:时长(秒)、读过的字数、学习天数、划线数、批注数,另按书拆开。
struct WindowStats: Equatable {
    var sec = 0
    var chars = 0
    var days = 0
    var marks = 0
    var notes = 0
    var books: [BookRow] = []
    var isEmpty: Bool { sec == 0 && chars == 0 && marks == 0 }

    struct BookRow: Equatable, Identifiable {
        var id: String          // 书 id;不在书桌书目里的篇目(网站上读的别的书)合成一行 "_other"
        var sec: Int
        var chars: Int
        var marks: Int
    }
}

enum StatsWindow: String, CaseIterable, Identifiable {
    case today, week, month, all
    var id: String { rawValue }
    var label: String {
        switch self { case .today: "今天"; case .week: "近 7 天"; case .month: "近 30 天"; case .all: "全部" }
    }
}

/// 学完一本书的账单。
struct FinishStats: Equatable {
    var days: Int
    var sec: Int
    var chars: Int
    var marks: Int
    var notes: Int
    var from: Date?
    var to: Date?
    var sample = false
    static let sample = FinishStats(days: 23, sec: 412 * 60, chars: 6446, marks: 37, notes: 9,
                                    from: Calendar.current.date(byAdding: .day, value: -40, to: Date()), to: Date(), sample: true)
}

/// 日聚合按章、按天、按书按天的合计。整体算(full)与逐笔增量(add)结果逐字相同(DeskTests 对拍):合计为零的条目一律不留。
struct DayTotals: Equatable {
    var bySrc: [Src: Int] = [:]
    var perDay: [String: Stats.Agg] = [:]
    var perBookDay: [String: [String: Stats.Agg]] = [:]
    /// 带章末记号的那部分(老记录不进)。
    var tally: [Src: ReadTally] = [:]

    /// 键 `YYYY-MM-DD|corpus|slug|ch|dev` → (日, 章)。
    static func parse(_ k: String) -> (day: String, src: Src)? {
        let parts = k.split(separator: "|", omittingEmptySubsequences: false)
        guard parts.count >= 4, let ch = Int(parts[3]) else { return nil }
        return (String(parts[0]), Src(corpus: String(parts[1]), slug: String(parts[2]), ch: ch))
    }

    /// 一条记录计入(sign = 1)或撤出(sign = -1)。bookOf:章 → 书桌的书(归不上的进 "_other")。
    mutating func add(_ k: String, _ e: ReadDay, sign: Int, bookOf: [Src: String]) {
        let parts = k.split(separator: "|", omittingEmptySubsequences: false)
        guard parts.count >= 4, !parts[2].isEmpty else { return }
        // 网站上读的导读、细粒度白话(章号不是一个数):时长照算在这本书上,不归哪一章(与网站的合计对得上)
        let no = Int(parts[3])
        let d = String(parts[0]), src = Src(corpus: String(parts[1]), slug: String(parts[2]), ch: no ?? 1)
        let sec = sign * e.sec, chars = sign * e.c
        if no != nil, sec != 0 {
            let v = bySrc[src, default: 0] + sec
            bySrc[src] = v == 0 ? nil : v
        }
        if no != nil, let x = e.e {
            var t = tally[src] ?? ReadTally()
            t.add(sec: sec, end: sign * x, p: e.p, sign: sign)
            tally[src] = t.isZero ? nil : t
        }
        func bump(_ a: inout Stats.Agg?) {
            var x = a ?? Stats.Agg()
            x.sec += sec; x.chars += chars
            a = (x.sec == 0 && x.chars == 0) ? nil : x
        }
        bump(&perDay[d])
        let b = bookOf[src] ?? "_other"
        var inner = perBookDay[b] ?? [:]
        bump(&inner[d])
        perBookDay[b] = inner.isEmpty ? nil : inner
    }

    /// archive:时长归档里裁掉的老日子(键 4 段,各设备已合并;走查 U-7 后半)。与 days 的日子不重叠(早于水位的 days 里没有)。
    static func full(_ days: [String: ReadDay], archive: [String: ReadDay] = [:], bookOf: [Src: String]) -> DayTotals {
        var t = DayTotals()
        for (k, e) in archive { t.add(k, e, sign: 1, bookOf: bookOf) }
        for (k, e) in days { t.add(k, e, sign: 1, bookOf: bookOf) }
        return t
    }

    /// 按改动流水增量更新。
    mutating func apply(_ changes: [ReadDaysStore.Change], bookOf: [Src: String]) {
        for c in changes {
            if let o = c.old { add(c.key, o, sign: -1, bookOf: bookOf) }
            if let n = c.new { add(c.key, n, sign: 1, bookOf: bookOf) }
        }
    }
}

/// 统计的计算层。数据源:日聚合(ReadDaysStore)、划线(HighlightStore)、学完(FinishedStore)、书目与内容包(Library)。
/// 源数据一变(自动观察)就在下一拍更新、存成快照;界面只读快照,不在 body 里扫原始数据。
/// 走查 P-7:分三路——书目变了整体重算;划线变了只重扫划线;时长变了按 ReadDaysStore 的改动流水增量加减(此前每看满一页都整体重算,
/// 2500 条时长约 40 ms)。
/// 口径:
/// - 学过(网站叫「读过」,同一条规则,见 StudyProgress.swift 与 src/features/shufang/progress.js):
///   手动标过的听手动的;否则停够了按字数算的时间、并且读到过章末。老记录没记章末,只看时长。
///   够了条件就落一条记号(StudyMarks),随账号走,以后不再重算。书包的章照旧满 3 分钟。
/// - 书:日聚合的 corpus/slug/ch 用本机已下载内容包里各章的 `Chapter.src` 归到书桌的书与章;归不上的(网站上读的别的书)只进总数和「其他」一行。
/// - 周:周一起。连续周数:从上周往回数连续达标的周,本周已达标再加一。过去的周按那一周生效的目标判(本机留目标改动史)。
@MainActor
@Observable
final class Stats {
    static let shared = Stats()
    /// 书包的章、字数算不出的章:一律满 3 分钟算学过。站内典籍按 StudyRules(字数定时长 + 读到章末,与网站同一条)。
    nonisolated static let learnedCap = 180

    struct Agg: Equatable { var sec = 0; var chars = 0 }
    private struct BookIndex { var srcNo: [Src: Int]; var chapterChars: [Int] }

    @ObservationIgnored private var totals = DayTotals()
    @ObservationIgnored private var bookOf: [Src: String] = [:]
    /// 每章累计秒数(全部天、全部设备)。
    var secBySrc: [Src: Int] { _ = rev; return totals.bySrc }
    /// 每天合计。键 YYYY-MM-DD。
    var perDay: [String: Agg] { _ = rev; return totals.perDay }
    /// 每本书每天。书 id → 日 → 合计;"_other" 是归不上书的。
    var perBookDay: [String: [String: Agg]] { _ = rev; return totals.perBookDay }
    /// 划线:(日, 书, 有无批注)。只算活的。
    @ObservationIgnored private var marks: [(day: String, book: String, note: Bool)] = []
    @ObservationIgnored private var books: [String: BookIndex] = [:]
    @ObservationIgnored private var windowCache: [StatsWindow: WindowStats] = [:]
    @ObservationIgnored private var recentCache: (rev: Int, rows: [StudyShelf.Read])?
    @ObservationIgnored private var pending = false
    @ObservationIgnored private var need: Set<Need> = []
    private enum Need { case all, marks, days, touch }
    /// 每更新一次加一。
    private(set) var rev = 0

    init() {
        recompute()
        track(.all) {
            _ = Library.shared.manifest
            _ = Library.shared.shelf
            _ = DeskbookStore.shared.version
            _ = ShelfStore.shared.adminID
        }
        track(.marks) { _ = HighlightStore.shared.version }
        track(.days) { _ = ReadDaysStore.shared.rev }
        track(.touch) {
            _ = FinishedStore.shared.recs
            _ = RecStore.marks.recs
            _ = DeskSettings.shared.deskGoal
        }
    }

    private func track(_ what: Need, _ read: @escaping @MainActor () -> Void) {
        withObservationTracking { read() } onChange: { [weak self] in
            Task { @MainActor in
                guard let self else { return }
                self.track(what, read)
                self.schedule(what)
            }
        }
    }

    private func schedule(_ what: Need) {
        need.insert(what)
        guard !pending else { return }
        pending = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
            guard let self else { return }
            self.pending = false
            let n = self.need
            self.need = []
            if n.contains(.all) { self.recompute(); return }
            #if DEBUG
            let t0 = Date()
            #endif
            if n.contains(.days) {
                if let j = ReadDaysStore.shared.drainJournal() {
                    self.totals.apply(j, bookOf: self.bookOf)
                    // 累计卷(走查 U-7):只把这一轮动过的几章的当前合计报过去
                    ReadTotalsStore.shared.observe(self.totals.bySrc, only: Set(j.compactMap { DayTotals.parse($0.key)?.src }))
                } else {
                    self.totals = .full(ReadDaysStore.shared.days, archive: ReadDaysStore.shared.archive?.asDays ?? [:], bookOf: self.bookOf)
                    ReadTotalsStore.shared.observe(self.totals.bySrc)
                }
            }
            if n.contains(.days) { self.settleMarks() }
            if n.contains(.marks) { self.rebuildMarks() }
            self.windowCache = [:]
            self.rev += 1
            #if DEBUG
            if Self.perf { NSLog("DESKPERF stats 增量 %.2f ms (%@)", Date().timeIntervalSince(t0) * 1000, String(describing: n)) }
            #endif
        }
    }

    #if DEBUG
    static let perf = ProcessInfo.processInfo.environment["DESK_PERF"] == "1"
    /// 调试(DESK_PERF=1):整体重算 7 次取中位数——改前每看满一页都要走这一遍。
    func debugBenchFull() {
        var ts: [Double] = []
        for _ in 0..<7 { let t0 = Date(); recompute(); ts.append(Date().timeIntervalSince(t0) * 1000) }
        NSLog("DESKPERF bench 统计整体重算 中位 %.2f ms(%d 条时长、%d 条划线)", ts.sorted()[3], ReadDaysStore.shared.days.count, HighlightStore.shared.items.count)
        var tf: [Double] = []
        for _ in 0..<5 { let t0 = Date(); for _ in 0..<10 { _ = finishedBooks() }; tf.append(Date().timeIntervalSince(t0) * 100) }
        NSLog("DESKPERF bench finishedBooks 每次 中位 %.3f ms", tf.sorted()[2])
        let t1 = Date(); for i in 0..<2000 { _ = Fonts.song(CGFloat(12 + i % 12), bold: i % 2 == 0) }
        NSLog("DESKPERF bench Fonts.song 2000 次 %.2f ms", Date().timeIntervalSince(t1) * 1000)
    }
    #endif

    // MARK: 重算

    func recompute() {
        #if DEBUG
        let t0 = Date()
        #endif
        // 书的索引:本机已下载的内容包
        var idx: [String: BookIndex] = [:]
        var bookOf: [Src: String] = [:]
        // 只读各书的轻量摘要(PackSummaries,按版本存盘),不把内容包整本读进内存
        for b in Library.shared.allBooks {
            guard let p = PackSummaries.shared.of(b) else { continue }
            var m: [Src: Int] = [:]
            for (i, src) in p.srcs.enumerated() {
                m[src] = i + 1
                bookOf[src] = b.id
            }
            // 全书总览(第 0 章)的时长归这本书,但不进「学过几章」
            if let o = p.overview { bookOf[o] = b.id }
            idx[b.id] = BookIndex(srcNo: m, chapterChars: p.chars)
        }
        // 没下载的书:照随 App 带的逐章字数表认书,网站上读的时长才归得到它名下
        for (id, keys) in StudySizes.shared.books where idx[id] == nil {
            for k in keys {
                let p = k.split(separator: ":", maxSplits: 1).map(String.init)
                for ch in 0..<(StudySizes.shared.sizes[k]?.c.count ?? 0) { bookOf[Src(corpus: p[0], slug: p[1], ch: ch + 1)] = id }
            }
        }
        books = idx
        self.bookOf = bookOf
        _ = ReadDaysStore.shared.drainJournal()           // 整体算,此前的流水作废
        totals = .full(ReadDaysStore.shared.days, archive: ReadDaysStore.shared.archive?.asDays ?? [:], bookOf: bookOf)
        // 累计卷(走查 U-7):整张报一遍——老用户第一次升到新版、盘上还没有这一卷时,这一遍就是从现有 days 现算的那一份
        ReadTotalsStore.shared.observe(totals.bySrc)
        seedMarks()
        settleMarks()
        rebuildMarks()
        windowCache = [:]
        rev += 1
        #if DEBUG
        if Self.perf { NSLog("DESKPERF stats 整体重算 %.2f ms (%d 条时长)", Date().timeIntervalSince(t0) * 1000, ReadDaysStore.shared.days.count) }
        #endif
    }

    private func rebuildMarks() {
        marks = HighlightStore.shared.items.filter { !$0.deleted }.map { (ReadDaysStore.day($0.at), $0.book, $0.hasNote) }
    }

    // MARK: 日期

    static func dayString(_ d: Date) -> String { ReadDaysStore.day(d) }
    static var cal: Calendar { var c = Calendar(identifier: .gregorian); c.firstWeekday = 2; c.timeZone = .current; return c }
    static func monday(of d: Date) -> Date {
        let c = cal
        let start = c.startOfDay(for: d)
        let wd = c.component(.weekday, from: start)        // 1 = 周日
        return c.date(byAdding: .day, value: -((wd + 5) % 7), to: start)!
    }
    static func add(_ days: Int, to d: Date) -> Date { cal.date(byAdding: .day, value: days, to: d)! }
    /// 把 YYYY-MM-DD 读回日期(本地零点)。
    static func date(_ s: String) -> Date? {
        let p = s.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        return cal.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }

    private func range(_ w: StatsWindow, now: Date = Date()) -> (String, String) {
        let today = Self.dayString(now)
        switch w {
        case .today: return (today, today)
        case .week: return (Self.dayString(Self.add(-6, to: now)), today)   // 与网站同;每周目标另按周一算
        case .month: return (Self.dayString(Self.add(-29, to: now)), today)
        case .all: return ("0000", "9999")
        }
    }

    // MARK: 查询

    func window(_ w: StatsWindow) -> WindowStats {
        if let c = windowCache[w] { return c }
        let (lo, hi) = range(w)
        var s = WindowStats()
        for (d, a) in perDay where d >= lo && d <= hi {
            s.sec += a.sec; s.chars += a.chars
            if a.sec > 0 { s.days += 1 }
        }
        var bookMarks: [String: Int] = [:]
        for m in marks where m.day >= lo && m.day <= hi {
            s.marks += 1
            if m.note { s.notes += 1 }
            bookMarks[books[m.book] == nil && StudySizes.shared.books[m.book] == nil ? "_other" : m.book, default: 0] += 1
        }
        var rows: [String: WindowStats.BookRow] = [:]
        for (b, days) in perBookDay {
            var r = WindowStats.BookRow(id: b, sec: 0, chars: 0, marks: 0)
            for (d, a) in days where d >= lo && d <= hi { r.sec += a.sec; r.chars += a.chars }
            if r.sec > 0 || r.chars > 0 { rows[b] = r }
        }
        for (b, n) in bookMarks { rows[b, default: .init(id: b, sec: 0, chars: 0, marks: 0)].marks = n }
        s.books = rows.values.sorted { ($0.id == "_other" ? 1 : 0, -$0.sec, $0.id) < ($1.id == "_other" ? 1 : 0, -$1.sec, $1.id) }
        windowCache[w] = s
        return s
    }

    /// 某一章累计秒数:当前日聚合的合计与本机累计卷取较大(走查 U-7)。
    func sec(_ src: Src) -> Int { ReadTotalsStore.shared.total(src, now: secBySrc[src] ?? 0) }
    func learned(_ src: Src) -> Bool { fraction(src) >= 1 }

    /// 这一章读了几成(0–1;只有网站分屏的长章会出中间数)。
    func fraction(_ src: Src) -> Double {
        _ = rev
        guard let chars = StudySizes.shared.chars(src) else { return sec(src) >= Self.learnedCap ? 1 : 0 }
        if let m = RecStore.marks.recs[StudyRules.chapterKey(src)] { return m.done == true ? 1 : 0 }
        return measured(src, chars: chars)
    }

    private func measured(_ src: Src, chars: Int) -> Double {
        var t = totals.tally[src] ?? ReadTally(), all = totals.bySrc[src] ?? 0
        // 只有一章的单页书,网站的老记录不带章号(键里那一格是空的),统计归不到这一章:不补,手动可标
        if all < t.sec { all = t.sec }
        t.legacy = all - t.sec
        return StudyRules.measured(chars: chars, screens: StudySizes.shared.screens(src), t)
    }

    /// 够条件、还没有记号的章:落一条(随账号走)。
    private func settleMarks() {
        let marks = RecStore.marks
        var ripe: [Src] = []
        for src in Set(totals.bySrc.keys).union(totals.tally.keys) where marks.recs[StudyRules.chapterKey(src)] == nil {
            if let c = StudySizes.shared.chars(src), measured(src, chars: c) >= 1 { ripe.append(src) }
        }
        markRead(ripe)
    }

    /// 升到这一版的头一次:此前满 3 分钟已经盖了印的章,一条条记下来(规则换了,印不能没了)。
    private func seedMarks() {
        let flag = "desk.marks.seeded"
        guard !UserDefaults.standard.bool(forKey: flag), !ReadDaysStore.shared.held, !ReadTotalsStore.shared.held else { return }
        UserDefaults.standard.set(true, forKey: flag)
        markRead(totals.bySrc.keys.filter { StudySizes.shared.chars($0) != nil && sec($0) >= Self.learnedCap && RecStore.marks.recs[StudyRules.chapterKey($0)] == nil })
    }

    private func markRead(_ srcs: [Src]) {
        guard !srcs.isEmpty else { return }
        let at = ReadDaysStore.shared.lastAt()
        RecStore.marks.put(srcs.map { (StudyRules.chapterKey($0), .init(at: at[$0] ?? Date(), done: true)) })
    }

    /// 这一章算「学过」要读多久(秒):站内典籍按字数,书包的章 3 分钟。
    func learnedSec(_ src: Src) -> Int { StudySizes.shared.chars(src).map(StudyRules.needSec) ?? Self.learnedCap }

    /// 这一章的原文字数(摘要里的);归不到本机任何一本书时 nil。
    func chapterChars(_ src: Src) -> Int? {
        guard let b = bookOf[src], let idx = books[b], let no = idx.srcNo[src] else { return nil }
        return idx.chapterChars[safe: no - 1]
    }

    /// 站内坐标 → 书桌的书与书内章号(归不上本机任何一本书的 nil)。
    func place(_ src: Src) -> (book: String, no: Int)? {
        guard let b = bookOf[src], let no = books[b]?.srcNo[src] else { return nil }
        return (b, no)
    }

    /// 最近读过的章,新的在前(哪台设备上读的都算,见 StudyShelf.recentReads)。
    var recentReads: [StudyShelf.Read] {
        _ = rev
        if let c = recentCache, c.rev == rev { return c.rows }
        let rows = StudyShelf.recentReads(ReadDaysStore.shared.days)
        recentCache = (rev, rows)
        return rows
    }

    /// 本周(周一起)读过、且已学过的章(温故 · 温习二期的「本周学过的章」)。
    func learnedThisWeek(now: Date = Date()) -> [Elsewhere.Chapter] {
        _ = rev
        return Elsewhere.chapters(days: ReadDaysStore.shared.days, since: Self.dayString(Self.monday(of: now)),
                                  where: { self.place($0) }, learned: { self.learned($0) })
    }

    /// 一本书的章数(摘要里的;没下的书为 nil)。
    func chapterCount(_ book: String) -> Int? { books[book]?.chapterChars.count }

    /// 一本书学过了几章。
    func learnedCount(_ book: String) -> Int {
        guard let b = books[book] else { return 0 }
        return b.srcNo.keys.reduce(0) { $0 + (learned($1) ? 1 : 0) }
    }

    /// 某章原文字数(书内序号 1 起)。
    func chapterChars(_ book: String, _ no: Int) -> Int { books[book]?.chapterChars[safe: no - 1] ?? 0 }

    /// 这本书最近一次读的日子(日聚合里)。
    func lastDay(_ book: String) -> String? { perBookDay[book]?.filter { $0.value.sec > 0 }.keys.max() }

    // MARK: 每周

    var goalSec: Int { DeskSettings.shared.deskGoal * 60 }

    func weekSec(monday: Date) -> Int {
        (0..<7).reduce(0) { $0 + (perDay[Self.dayString(Self.add($1, to: monday))]?.sec ?? 0) }
    }

    var thisWeekSec: Int { weekSec(monday: Self.monday(of: Date())) }

    /// 本周周一到周日哪几天学过(下标 0 = 周一)。
    var thisWeekDays: [Bool] {
        let m = Self.monday(of: Date())
        return (0..<7).map { (perDay[Self.dayString(Self.add($0, to: m))]?.sec ?? 0) > 0 }
    }

    /// 某一周(周一)要达到的秒数:按那一周生效的目标(DeskSettings 的本机改动史),不按现在的目标。
    func goalSec(monday: Date) -> Int { DeskSettings.shared.goal(weekEnding: Self.dayString(Self.add(6, to: monday))) * 60 }

    /// 连续达成的周数:从上周往回数,连续达标(每周按当周的目标判);本周已达标也算上。
    var streakWeeks: Int {
        guard goalSec > 0 else { return 0 }
        let first = perDay.keys.min().flatMap(Self.date) ?? Date()
        var m = Self.add(-7, to: Self.monday(of: Date()))
        var n = 0
        while m >= Self.monday(of: first), weekSec(monday: m) >= max(goalSec(monday: m), 60) { n += 1; m = Self.add(-7, to: m) }
        if thisWeekSec >= goalSec { n += 1 }
        return n
    }

    /// 总学习天数(有时长的天)。
    var totalDays: Int { perDay.values.filter { $0.sec > 0 }.count }

    // MARK: 热力图

    /// 近一年:从 52 周前那个周一到本周日,一列一周(周一在上)。值是当天秒数,未来的日子为 -1。
    func heat(now: Date = Date()) -> [[Int]] {
        let today = Self.dayString(now)
        let start = Self.add(-52 * 7, to: Self.monday(of: now))
        return (0..<53).map { w in
            (0..<7).map { d in
                let s = Self.dayString(Self.add(w * 7 + d, to: start))
                return s > today ? -1 : (perDay[s]?.sec ?? 0)
            }
        }
    }
    func heatStart(now: Date = Date()) -> Date { Self.add(-52 * 7, to: Self.monday(of: now)) }

    // MARK: 学完

    /// 学完的书(书桌书目里的)与日期,新的在前。
    func finishedBooks() -> [(book: BookInfo, at: Date)] {
        let fin = FinishedStore.shared
        return Library.shared.allBooks.compactMap { b -> (BookInfo, Date)? in
            guard let p = PackSummaries.shared.of(b), !p.keys.isEmpty, p.keys.allSatisfy({ fin.recs[$0].map { !$0.deleted } ?? false }) else { return nil }
            let at = p.keys.compactMap { fin.recs[$0]?.at }.max() ?? Date()
            return (b, at)
        }
        .sorted { $0.1 > $1.1 }
    }

    func finishStats(_ b: BookInfo) -> FinishStats {
        let days = perBookDay[b.id] ?? [:]
        let lived = days.filter { $0.value.sec > 0 }
        let ms = marks.filter { $0.book == b.id }
        var to: Date? = nil
        if let p = PackSummaries.shared.of(b) { to = p.keys.compactMap { FinishedStore.shared.recs[$0]?.at }.max() }
        return FinishStats(days: lived.count, sec: days.values.reduce(0) { $0 + $1.sec }, chars: days.values.reduce(0) { $0 + $1.chars },
                           marks: ms.count, notes: ms.filter(\.note).count,
                           from: lived.keys.min().flatMap(Self.date), to: to ?? lived.keys.max().flatMap(Self.date))
    }
}

/// 时长与字数的写法。
enum Fmt {
    /// 不足 1 小时「42 分」,以上「3 小时 20 分」(整点「3 小时」)。不足 1 分钟按 1 分(有时长时)。
    static func dur(_ sec: Int) -> String {
        let m = sec <= 0 ? 0 : max(1, Int((Double(sec) / 60).rounded()))
        if m < 60 { return "\(m) 分" }
        let h = m / 60, r = m % 60
        return r == 0 ? "\(h) 小时" : "\(h) 小时 \(r) 分"
    }
    /// 数字与单位分开(大数字排版用):("3", "小时", "20", "分")。
    static func durParts(_ sec: Int) -> [(String, String)] {
        let m = sec <= 0 ? 0 : max(1, Int((Double(sec) / 60).rounded()))
        if m < 60 { return [("\(m)", "分")] }
        let h = m / 60, r = m % 60
        return r == 0 ? [("\(h)", "小时")] : [("\(h)", "小时"), ("\(r)", "分")]
    }
    /// 过万写「1.2 万」。
    static func chars(_ n: Int) -> (String, String) {
        if n >= 10000 {
            let v = Double(n) / 10000
            let s = v >= 100 ? String(Int(v.rounded())) : String(format: "%.1f", v).replacingOccurrences(of: ".0", with: "")
            return (s, "万字")
        }
        return ("\(n)", "字")
    }
    static func charsText(_ n: Int) -> String { let p = chars(n); return p.0 + " " + p.1 }
    static func md(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return "\(c.month ?? 0) 月 \(c.day ?? 0) 日"
    }
    static func ymd(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return "\(c.year ?? 0) 年 \(c.month ?? 0) 月 \(c.day ?? 0) 日"
    }
}
