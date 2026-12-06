import Foundation
import Observation

// 「温故」的温习(规格 docs/desk-notes-review-design.md §四、§六):
// 划线自动进温习,按阶梯 1/3/7/14/30/60/120 天排;反馈三档「记得 / 模糊 / 忘了」。
// 规则(ReviewRule、ReviewDay)是纯函数,单测直接核;状态(ReviewStore)存本机 review.json,
// 并随云同步 `reviews` 键逐条合并(2026-12-07,设计稿 §九 3):卡按划线 id、`at` 新者胜;日志按「log|日|设备」各记各的、显示时相加。
// 服务端没有 `reviews` 键的老版本会把整包 400——所以只在上一轮同步的回包里见到 `reviews` 时才推(SyncEngine)。

/// 温习的反馈三档。rawValue 是日志里的字段名。
enum ReviewGrade: String, Codable, CaseIterable, Identifiable {
    case forgot = "f", fuzzy = "m", remembered = "r"
    var id: String { rawValue }
    var label: String {
        switch self {
        case .forgot: return "忘了"
        case .fuzzy: return "模糊"
        case .remembered: return "记得"
        }
    }
}

/// 一条划线的温习状态。键是划线 id(随划线同步,各设备一致),将来入云不必换坐标;at 供「逐条新者胜」合并。
struct ReviewCard: Codable, Equatable {
    var level: Int = 0          // 阶梯的级(0…6)
    var due: String             // 下次温习的日子 YYYY-MM-DD(本地日)
    var reps: Int = 0           // 评过几次
    var lapses: Int = 0         // 「忘了」几次
    var last: String?           // 最近一次评分的日子
    var intro: String           // 第一次进温习的日子
    var off: Bool = false       // 用户点了「不温习这条」
    var at: Date = Date()       // 最后改动时刻
}

/// 一天的温习记账。r 记得 · m 模糊 · f 忘了 · n 当天新引入几条。
struct ReviewDayLog: Codable, Equatable {
    var r = 0
    var m = 0
    var f = 0
    var n = 0
    var total: Int { r + m + f }
}

/// 卡的样式(§4.4):挖空、由出处想原文、由批注想原文、再读一遍。
enum ReviewMode: String, Equatable {
    case cloze, cue, note, reread
}

/// 挖空卡里的一截:hidden = 挖去的字。
struct ClozePiece: Equatable {
    var text: String
    var hidden: Bool
}

/// 「YYYY-MM-DD」日子的加减。日子本身按本地时区取(与 readDays 同一口径),加减按公历在 UTC 里算,不受夏令时影响。
enum ReviewDay {
    private static let utc: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "UTC")!
        return c
    }()

    /// 今天(本地日)。调试版可用 DESK_TODAY_OFFSET=n 把「今天」往后挪 n 天(验调度推后用)。
    static var today: String {
        #if DEBUG
        if let o = ProcessInfo.processInfo.environment["DESK_TODAY_OFFSET"], let n = Int(o) { return add(n, to: local(Date())) }
        #endif
        return local(Date())
    }

    /// 某一刻的本地日(与 ReadDaysStore.day 同一算法)。
    static func local(_ d: Date, calendar: Calendar = .current) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    static func date(_ s: String) -> Date? {
        let p = s.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        return utc.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }

    private static func string(_ d: Date) -> String {
        let c = utc.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    /// 某日往后(负数往前)n 天。
    static func add(_ n: Int, to day: String) -> String {
        guard let d = date(day), let x = utc.date(byAdding: .day, value: n, to: d) else { return day }
        return string(x)
    }

    /// b 比 a 晚几天(早则为负)。
    static func between(_ a: String, _ b: String) -> Int {
        guard let x = date(a), let y = date(b) else { return 0 }
        return utc.dateComponents([.day], from: x, to: y).day ?? 0
    }
}

/// 温习的规则(纯函数)。
enum ReviewRule {
    /// 阶梯:第 n 级的间隔(天)。
    static let ladder = [1, 3, 7, 14, 30, 60, 120]
    static var topLevel: Int { ladder.count - 1 }
    /// 到这一级(间隔 60 天以上)显示为「已熟」。
    static let masteredLevel = 5
    /// 每日上限的可选值与默认。
    static let dailyChoices = [10, 20, 30, 50]
    static let defaultDaily = 20
    /// 每天最多引入几条新卡:每日上限的四分之一,至少 3 条。
    static func newCap(daily: Int) -> Int { max(3, daily / 4) }

    /// 评分后的新级:记得 +1(封顶)· 模糊 −1(不低于 0)· 忘了回 0。
    static func nextLevel(_ level: Int, _ g: ReviewGrade) -> Int {
        switch g {
        case .remembered: return min(level + 1, topLevel)
        case .fuzzy: return max(level - 1, 0)
        case .forgot: return 0
        }
    }

    /// 评分后过几天再温:忘了一律明天,其余取新级的间隔。
    static func interval(from level: Int, _ g: ReviewGrade) -> Int {
        g == .forgot ? 1 : ladder[nextLevel(level, g)]
    }

    /// 评一次分:没有卡的(新卡)按 0 级算。
    static func answer(_ card: ReviewCard?, _ g: ReviewGrade, today: String, now: Date = Date()) -> ReviewCard {
        var c = card ?? ReviewCard(due: today, intro: today)
        let lv = c.level
        c.level = nextLevel(lv, g)
        c.due = ReviewDay.add(interval(from: lv, g), to: today)
        c.reps += 1
        if g == .forgot { c.lapses += 1 }
        c.last = today
        c.at = now
        return c
    }

    /// 反馈钮上那句「下次是哪天」。
    static func nextLabel(_ card: ReviewCard?, _ g: ReviewGrade) -> String {
        dayLabel(interval(from: card?.level ?? 0, g))
    }

    static func dayLabel(_ days: Int) -> String {
        switch days {
        case ..<1: return "今天"
        case 1: return "明天"
        case 2: return "后天"
        case 30: return "一个月后"
        case 60: return "两个月后"
        case 120: return "四个月后"
        default: return "\(days) 天后"
        }
    }

    /// 有意思的字数:去掉空白与标点。
    static func meaningfulCount(_ s: String) -> Int {
        s.unicodeScalars.filter { !isBreak($0) }.count
    }

    /// 断句的地方:空白、标点、符号。
    static func isBreak(_ u: Unicode.Scalar) -> Bool {
        CharacterSet.whitespacesAndNewlines.contains(u) || CharacterSet.punctuationCharacters.contains(u) || CharacterSet.symbols.contains(u)
    }

    /// 进不进温习:活的、去掉标点后至少 2 个字。
    static func eligible(_ h: Highlight) -> Bool { !h.deleted && meaningfulCount(h.text) >= 2 }

    /// 今天的队列(划线 id):到期的旧卡(逾期最久的先,同日低级在先)→ 可引入的新卡。
    /// 新卡:今天以前划的(当天划的第二天起才来),新划的先(趁热);每天限量,积压的旧划线慢慢补进来。
    /// remaining = 今天还能温几条;newLeft = 今天还能引入几条新卡。
    static func queue(_ hs: [Highlight], cards: [String: ReviewCard], today: String, remaining: Int, newLeft: Int) -> [String] {
        guard remaining > 0 else { return [] }
        var due: [(Highlight, ReviewCard)] = []
        var fresh: [Highlight] = []
        for h in hs where eligible(h) {
            if let c = cards[h.id] {
                if !c.off && c.due <= today { due.append((h, c)) }
            } else if ReviewDay.local(h.at) < today {
                fresh.append(h)
            }
        }
        due.sort { a, b in
            if a.1.due != b.1.due { return a.1.due < b.1.due }
            if a.1.level != b.1.level { return a.1.level < b.1.level }
            return a.0.id < b.0.id
        }
        fresh.sort { $0.at != $1.at ? $0.at > $1.at : $0.id < $1.id }
        let ids = due.map(\.0.id) + fresh.prefix(max(0, newLeft)).map(\.id)
        return Array(ids.prefix(remaining))
    }

    /// 提前温(「再温几条」):往后 days 天内到期的旧卡,先到期的先;不含新卡。
    static func ahead(_ hs: [Highlight], cards: [String: ReviewCard], today: String, days: Int = 7, limit: Int = 10) -> [String] {
        let until = ReviewDay.add(days, to: today)
        let xs = hs.compactMap { h -> (String, ReviewCard)? in
            guard eligible(h), let c = cards[h.id], !c.off, c.due > today, c.due <= until else { return nil }
            return (h.id, c)
        }
        return xs.sorted { $0.1.due != $1.1.due ? $0.1.due < $1.1.due : $0.0 < $1.0 }.prefix(limit).map(\.0)
    }

    /// 连续温习天数:截至今天(今天没温就截至昨天)连续有评分的天数。
    static func streak(_ log: [String: ReviewDayLog], today: String) -> Int {
        var d = (log[today]?.total ?? 0) > 0 ? today : ReviewDay.add(-1, to: today)
        var n = 0
        while (log[d]?.total ?? 0) > 0 { n += 1; d = ReviewDay.add(-1, to: d) }
        return n
    }

    // MARK: 卡的样式

    /// 这一条可用的样式:原文 ≥ 4 字有挖空与由出处想;有批注有由批注想;都没有就再读一遍。
    static func modes(_ h: Highlight) -> [ReviewMode] {
        var m: [ReviewMode] = []
        if h.layer == "o" && meaningfulCount(h.text) >= 4 { m += [.cloze, .cue] }
        if h.hasNote { m.append(.note) }
        return m.isEmpty ? [.reread] : m
    }

    /// 第几次温用哪种:在可用样式里轮着来。
    static func mode(_ h: Highlight, reps: Int) -> ReviewMode {
        let m = modes(h)
        return m[max(reps, 0) % m.count]
    }

    /// 挖空:按标点分句。两句以上挖掉一句(首句不挖、留作提示,第 turn 次挖第 1 + turn % (句数 − 1) 句);
    /// 只有一句的留前三分之一、挖后面。标点、空白照原样留着。
    static func cloze(_ s: String, turn: Int) -> [ClozePiece] {
        let chars = Array(s)
        func brk(_ c: Character) -> Bool { c.unicodeScalars.allSatisfy(isBreak) }
        var runs: [Range<Int>] = []
        var i = 0
        while i < chars.count {
            if brk(chars[i]) { i += 1; continue }
            var j = i
            while j < chars.count && !brk(chars[j]) { j += 1 }
            runs.append(i..<j)
            i = j
        }
        var hide: Range<Int>?
        if runs.count >= 2 {
            hide = runs[1 + max(turn, 0) % (runs.count - 1)]
        } else if let r = runs.first, r.count >= 2 {
            let keep = max(1, Int((Double(r.count) / 3).rounded(.up)))
            hide = (r.lowerBound + keep)..<r.upperBound
        }
        guard let h = hide else { return [ClozePiece(text: s, hidden: false)] }
        var out: [ClozePiece] = []
        if h.lowerBound > 0 { out.append(ClozePiece(text: String(chars[0..<h.lowerBound]), hidden: false)) }
        out.append(ClozePiece(text: String(chars[h]), hidden: true))
        if h.upperBound < chars.count { out.append(ClozePiece(text: String(chars[h.upperBound...]), hidden: false)) }
        return out
    }

    /// 由出处想原文的上文:同段里句前最多 limit 个字;句子在段首时取上一段的末尾。截断处加「……」。
    static func cueContext(seg: String, start: Int, previous: String?, limit: Int = 24) -> String {
        let before = seg.chars(0, min(max(start, 0), seg.count)) ?? ""
        let src = before.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? (previous ?? "") : before
        let t = src.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return "" }
        return t.count > limit ? "……" + String(t.suffix(limit)) : t
    }
}

/// 温习状态:Application Support/review.json,改了就写;云同步见文件头。
@MainActor
@Observable
final class ReviewStore {
    static let shared = ReviewStore()

    private(set) var cards: [String: ReviewCard] = [:]
    private(set) var log: [String: ReviewDayLog] = [:]
    /// 每改一次加一。
    private(set) var version = 0
    /// 每天温几条(UserDefaults desk.review.daily)。
    private(set) var daily: Int

    private let file: URL
    private let defaults: UserDefaults
    static let dailyKey = "desk.review.daily"
    /// 日志只留这么多天(同时长)。
    static let keepDays = 400
    /// 文件在、一时读不出:先不写盘,等读得出再并(同 HighlightStore)。
    @ObservationIgnored private(set) var held = false

    nonisolated static var defaultFile: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d.appendingPathComponent("review.json")
    }

    private struct FileV1: Codable {
        var v = 1
        var cards: [String: ReviewCard]
        var log: [String: ReviewDayLog]
        /// 别的设备的日志(「日|设备」),云同步带回来的;老文件没有。
        var others: [String: ReviewDayLog]? = nil
        /// 待推上云的键(卡 id、`log|日|设备`);老文件没有。
        var dirty: DirtySet? = nil
    }
    private struct LooseV1: Decodable {
        var cards: [String: Lossy<ReviewCard>]?
        var log: [String: Lossy<ReviewDayLog>]?
    }
    private static let encoder: JSONEncoder = {
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; e.outputFormatting = [.sortedKeys]; return e
    }()
    private static let decoder: JSONDecoder = { let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d }()

    /// 别的设备的日志:键「日|设备」。只读,显示今日已温、连续天数时与本机的相加。
    private(set) var others: [String: ReviewDayLog] = [:]
    @ObservationIgnored private(set) var dirty = DirtySet()
    /// 本机设备号(与时长记录同一个 desk.dev);单测给定。
    @ObservationIgnored private let fixedDev: String?
    var dev: String { fixedDev ?? defaults.string(forKey: "desk.dev") ?? "local" }

    init(file: URL = ReviewStore.defaultFile, defaults: UserDefaults = .standard, dev: String? = nil) {
        self.file = file
        self.defaults = defaults
        self.fixedDev = dev
        let d = defaults.integer(forKey: Self.dailyKey)
        daily = d > 0 ? d : ReviewRule.defaultDaily
        switch RecordFile.read(file) {
        case .missing: break
        case .data(let x): adopt(x, merging: false)
        case .failed: held = true
        }
    }

    private func adopt(_ d: Data, merging: Bool) {
        var c: [String: ReviewCard] = [:]
        var l: [String: ReviewDayLog] = [:]
        var repaired = false
        var o: [String: ReviewDayLog] = [:]
        var dd = DirtySet()
        if let f = try? Self.decoder.decode(FileV1.self, from: d) { c = f.cards; l = f.log; o = f.others ?? [:]; dd = f.dirty ?? DirtySet() }
        else {
            RecordFile.quarantine(file)
            if let f = try? Self.decoder.decode(LooseV1.self, from: d) {
                c = (f.cards ?? [:]).compactMapValues(\.value); l = (f.log ?? [:]).compactMapValues(\.value)
            }
            repaired = true
        }
        if merging {
            // 读不出期间内存里记下的:卡按 at 取新,日志逐日相加
            for (k, v) in cards where (c[k]?.at ?? .distantPast) <= v.at { c[k] = v }
            for (k, v) in log {
                var e = l[k] ?? ReviewDayLog()
                e.r += v.r; e.m += v.m; e.f += v.f; e.n += v.n
                l[k] = e
            }
        }
        if merging {
            for (k, v) in others { o[k] = v }
            for k in dirty.keys { dd.mark(k) }
        }
        cards = c; log = l; others = o; dirty = dd
        if repaired || merging { write() }
    }

    func retryHeld() {
        guard held else { return }
        switch RecordFile.read(file) {
        case .failed: return
        case .missing: held = false
        case .data(let d): held = false; adopt(d, merging: true); version += 1
        }
    }

    private func write() {
        retryHeld()
        guard !held else { return }
        if let d = try? Self.encoder.encode(FileV1(cards: cards, log: log, others: others, dirty: dirty)) { try? d.write(to: file, options: .atomic) }
    }

    private func save() {
        version += 1
        write()
    }

    // MARK: 读

    func card(_ id: String) -> ReviewCard? { cards[id] }
    func doneToday(_ today: String = ReviewDay.today) -> Int { allLog[today]?.total ?? 0 }
    func newToday(_ today: String = ReviewDay.today) -> Int { allLog[today]?.n ?? 0 }
    func streak(_ today: String = ReviewDay.today) -> Int { ReviewRule.streak(allLog, today: today) }

    /// 本机与别的设备的日志逐日相加(今日已温、新引入扣额度、连续天数都按它:手机上温了 20 条,iPad 上今天就不再排)。
    var allLog: [String: ReviewDayLog] {
        guard !others.isEmpty else { return log }
        var m = log
        for (k, v) in others {
            let day = String(k.prefix(10))
            var e = m[day] ?? ReviewDayLog()
            e.r += v.r; e.m += v.m; e.f += v.f; e.n += v.n
            m[day] = e
        }
        return m
    }

    /// 今天的队列(扣掉今天已温的、已引入的新卡)。
    func queue(_ hs: [Highlight], today: String = ReviewDay.today) -> [String] {
        ReviewRule.queue(hs, cards: cards, today: today, remaining: daily - doneToday(today),
                         newLeft: ReviewRule.newCap(daily: daily) - newToday(today))
    }

    /// 札记里那颗小签:新 / 今天温 / 明天温 / N 天后 / 已熟 / 不温;太短不进温习的返回 nil。
    func status(_ h: Highlight, today: String = ReviewDay.today) -> String? {
        guard ReviewRule.eligible(h) else { return nil }
        guard let c = cards[h.id] else { return "待温" }
        if c.off { return "不温" }
        let d = ReviewDay.between(today, c.due)
        if d <= 0 { return "今天温" }
        if c.level >= ReviewRule.masteredLevel { return "已熟" }
        return d == 1 ? "明天温" : "\(d) 天后"
    }

    /// 新 · 学习中 · 已熟(不温的不计)。
    func spread(_ hs: [Highlight]) -> (new: Int, learning: Int, mastered: Int) {
        var n = 0, l = 0, m = 0
        for h in hs where ReviewRule.eligible(h) {
            guard let c = cards[h.id] else { n += 1; continue }
            if c.off { continue }
            if c.level >= ReviewRule.masteredLevel { m += 1 } else { l += 1 }
        }
        return (n, l, m)
    }

    // MARK: 改

    /// 评一次分。ahead = 提前温(「再温几条」):照样推后,但不占今天的额度。
    func answer(_ id: String, _ g: ReviewGrade, today: String = ReviewDay.today, now: Date = Date(), ahead: Bool = false) {
        let old = cards[id]
        cards[id] = ReviewRule.answer(old, g, today: today, now: now)
        if !ahead {
            var e = log[today] ?? ReviewDayLog()
            switch g {
            case .remembered: e.r += 1
            case .fuzzy: e.m += 1
            case .forgot: e.f += 1
            }
            if old == nil || old?.reps == 0 { e.n += 1 }
            log[today] = e
            dirty.mark(Self.logKey(today, dev))
        }
        dirty.mark(id)
        pruneLog(today)
        save()
        SyncEngine.shared.noteChange()
    }

    /// 不温习这条 / 恢复。恢复的从今天起算到期。
    func setOff(_ id: String, _ off: Bool, today: String = ReviewDay.today, now: Date = Date()) {
        var c = cards[id] ?? ReviewCard(due: today, intro: today)
        guard c.off != off || cards[id] == nil else { return }
        c.off = off
        if !off && c.due < today { c.due = today }
        c.at = now
        cards[id] = c
        dirty.mark(id)
        save()
        SyncEngine.shared.noteChange()
    }

    func setDaily(_ n: Int) {
        daily = max(1, n)
        defaults.set(daily, forKey: Self.dailyKey)
        version += 1
    }

    /// 划线已不在(连墓碑都没有)、且 30 天没动过的卡清掉;划线还有墓碑的留着(撤销删除时接回原级)。
    func prune(known ids: Set<String>, now: Date = Date()) {
        let cutoff = now.addingTimeInterval(-30 * 86400)
        let drop = cards.filter { !ids.contains($0.key) && $0.value.at < cutoff }.map(\.key)
        guard !drop.isEmpty else { return }
        for k in drop { cards[k] = nil }
        save()
    }

    private func pruneLog(_ today: String) {
        let floor = ReviewDay.add(-Self.keepDays, to: today)
        for k in log.keys where k < floor { log[k] = nil }
        for k in others.keys where k.prefix(10) < floor { others[k] = nil }
    }

    // MARK: 云同步(键 reviews,逐条 at 新者胜)

    static func logKey(_ day: String, _ dev: String) -> String { "log|\(day)|\(dev)" }

    /// 一条推上云的样子:卡 → 卡的各字段 + at;本机某天的日志 → r/m/f/n + at(推的时刻;只有本机写自己的日志键)。
    func wire(_ k: String) -> [String: Any]? {
        if k.hasPrefix("log|") {
            let p = k.split(separator: "|", omittingEmptySubsequences: false)
            guard p.count == 3, let e = log[String(p[1])] else { return nil }
            return ["r": e.r, "m": e.m, "f": e.f, "n": e.n, "at": API.iso(Date())]
        }
        guard let c = cards[k] else { return nil }
        var w: [String: Any] = ["level": c.level, "due": c.due, "reps": c.reps, "lapses": c.lapses, "intro": c.intro, "off": c.off, "at": API.iso(c.at)]
        if let l = c.last { w["last"] = l }
        return w
    }

    /// 登录那一刻:本机的卡与本机的日志全部推一遍。
    func markAllDirty() {
        for k in cards.keys { dirty.mark(k) }
        for d in log.keys { dirty.mark(Self.logKey(d, dev)) }
        write()
    }
    func clearDirty(_ snap: [String: Int]) { dirty.clear(snap); write() }

    /// 云端来的一条(后台线程上解好)。
    enum Remote: Equatable { case card(String, ReviewCard), log(day: String, dev: String, ReviewDayLog) }

    nonisolated static func parseRemote(_ map: [String: Any]) -> [Remote] {
        map.compactMap { k, raw in
            guard let r = raw as? [String: Any], r["deleted"] as? Bool != true, let at = API.date(r["at"]) else { return nil }
            func int(_ f: String) -> Int { (r[f] as? NSNumber)?.intValue ?? 0 }
            if k.hasPrefix("log|") {
                let p = k.split(separator: "|", omittingEmptySubsequences: false)
                guard p.count == 3, p[1].count == 10, !p[2].isEmpty else { return nil }
                return .log(day: String(p[1]), dev: String(p[2]), ReviewDayLog(r: int("r"), m: int("m"), f: int("f"), n: int("n")))
            }
            guard let due = r["due"] as? String, let intro = r["intro"] as? String else { return nil }
            return .card(k, ReviewCard(level: min(max(int("level"), 0), ReviewRule.ladder.count - 1), due: due, reps: int("reps"), lapses: int("lapses"),
                                       last: r["last"] as? String, intro: intro, off: r["off"] as? Bool == true, at: at))
        }
    }

    /// 并入云端:卡比本机新才收;本机已没有那条划线、又 30 天没动过的卡不收(与 prune 同一口径,免得清掉又被拉回来);
    /// 别的设备的日志照收,本机自己的日志以本机为准。
    func applyRemote(parsed: [Remote], known ids: Set<String>, now: Date = Date()) {
        retryHeld()
        guard !held else { return }
        let cutoff = now.addingTimeInterval(-30 * 86400)
        var changed = false
        for r in parsed {
            switch r {
            case .card(let k, let c):
                if let cur = cards[k], cur.at >= c.at { continue }
                if !ids.contains(k), c.at < cutoff { continue }
                cards[k] = c; changed = true
            case .log(let day, let d, let e):
                guard d != dev else { continue }
                let k = "\(day)|\(d)"
                if others[k] != e { others[k] = e; changed = true }
            }
        }
        if changed { pruneLog(ReviewDay.today); save() }
    }

    /// 换账号时选了「不并入」:温习状态清空(日志、别的设备的日志一起)。
    func resetAll() {
        held = false
        cards = [:]; log = [:]; others = [:]; dirty.removeAll()
        save()
    }

    #if DEBUG
    /// 调试入口用:直接写一张卡(出样张、验调度)。
    func seedDemo(_ id: String, _ c: ReviewCard) { cards[id] = c; save() }
    #endif
}
