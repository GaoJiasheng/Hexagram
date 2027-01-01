import SwiftUI

/// 「我的书房」里的「读了多久」(原统计页,2027-01-01 owner 定并进书房):今天 / 本周 / 30 天 / 全部。
/// 一排数字 → 这一年(热力图,竹青)→ 读得多的 · 最近看过(跟着账号走,哪台设备上读的都在)→ 每周目标 → 连续与学完的书。
struct ReadTimeSection: View {
    let width: CGFloat
    @State private var win: StatsWindow = .week
    @State private var showGoal = false
    @State private var allRecent = false
    private var stats: Stats { .shared }
    private var library: Library { .shared }

    var body: some View {
        let empty = stats.window(.all).isEmpty
        VStack(alignment: .leading, spacing: 34) {
            if !empty {
                VStack(alignment: .leading, spacing: 16) {
                    ViewThatFits(in: .horizontal) {
                        HStack(alignment: .firstTextBaseline) { title("读了多久"); Spacer(minLength: 16); windowPicker.padding(.trailing, -12) }
                        VStack(alignment: .leading, spacing: 4) { title("读了多久"); windowPicker.padding(.leading, -12) }
                    }
                    numbers(stats.window(win))
                }
                heat
                lists(stats.window(win))
                if !SyncEngine.shared.readingShared {
                    Text("你在网站上关掉了「把我的研读时长计入账号」，这里只有本机的记录。").font(Fonts.sys(13)).foregroundStyle(Ink.faint)
                }
            }
            goalRow
            if !empty { streak }
            #if DEBUG
            memoryNote
            #endif
        }
        .frame(width: width, alignment: .leading)
        .sheet(isPresented: $showGoal) { GoalSheet() }
        #if DEBUG
        .onAppear { if let w = ProcessInfo.processInfo.environment["DESK_WIN"], let x = StatsWindow(rawValue: w) { win = x } }
        #endif
    }

    #if DEBUG
    /// 调试:本进程内存与本机下过几本书(量统计的内存开销用;DESK_PACKS_ALL=1 时照改之前的做法把每本书整本读进内存)。
    private var memoryNote: some View {
        let downloaded = library.allBooks.filter { PackSummaries.shared.of($0) != nil }.count
        return Text("调试 · 内存 \(MemoryFootprint.bytes() / 1_048_576) MB · 本机内容包 \(downloaded) 本" + (ProcessInfo.processInfo.environment["DESK_PACKS_ALL"] == "1" ? " · 整本全读（改之前的做法）" : " · 只读摘要"))
            .font(Fonts.sys(12, design: .monospaced)).foregroundStyle(Ink.faint)
    }
    #endif

    // MARK: 时间窗

    private var windowPicker: some View {
        HStack(spacing: 0) {
            ForEach(StatsWindow.allCases) { x in
                let on = win == x
                Button {
                    withAnimation(.easeInOut(duration: 0.2)) { win = x }
                    UISelectionFeedbackGenerator().selectionChanged()
                } label: {
                    Text(x.label).font(Fonts.sys(14, weight: on ? .medium : .regular)).foregroundStyle(on ? Ink.text : Ink.soft)
                        .lineLimit(1).fixedSize()
                        .padding(.vertical, 6)
                        .overlay(alignment: .bottom) { if on { Rectangle().fill(Ink.cinnabar).frame(height: 2) } }
                        .padding(.horizontal, 12).frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }

    // MARK: 数字

    @ViewBuilder private func numbers(_ s: WindowStats) -> some View {
        if s.isEmpty {
            Text(emptyTitle).font(Fonts.song(17)).foregroundStyle(Ink.soft).padding(.vertical, 8)
        } else {
            let cells: [(String, [(String, String)], String)] = [
                ("时长", Fmt.durParts(s.sec), ""),
                ("读过", [Fmt.chars(s.chars)], ""),
                ("学习", [("\(s.days)", "天")], ""),
                ("划线", [("\(s.marks)", "处")], s.notes > 0 ? "\(s.notes) 条带批注" : ""),
            ]
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 16, alignment: .topLeading), count: width >= 560 ? 4 : 2), alignment: .leading, spacing: 18) {
                ForEach(cells, id: \.0) { c in
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(alignment: .firstTextBaseline, spacing: 2) {
                            ForEach(Array(c.1.enumerated()), id: \.offset) { _, p in
                                Text(p.0).font(Fonts.num(28, weight: .regular)).foregroundStyle(Ink.text).contentTransition(.numericText())
                                Text(p.1).font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                            }
                        }
                        .lineLimit(1).minimumScaleFactor(0.55)
                        Text(c.0 + (c.2.isEmpty ? "" : " · \(c.2)")).font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                    }
                    // 旁白一格读一句:「时长 38 分」「划线 14 处,9 条带批注」
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(Self.tileLabel(c.0, c.1, c.2))
                }
            }
            .animation(.easeInOut(duration: 0.25), value: win)
        }
    }

    private static func tileLabel(_ name: String, _ parts: [(String, String)], _ note: String) -> String {
        let v: String = parts.map { $0.0 + $0.1 }.joined()
        return note.isEmpty ? "\(name) \(v)" : "\(name) \(v),\(note)"
    }

    private var emptyTitle: String {
        switch win {
        case .today: "今天还没翻开书"
        case .week: "这几天还没开始"
        case .month: "近 30 天没有记录"
        case .all: "还没有记录"
        }
    }

    // MARK: 读得多的 · 最近看过

    /// 宽处两栏,手机上下排(与网站同)。
    @ViewBuilder private func lists(_ s: WindowStats) -> some View {
        let two = width >= 640
        let w = two ? (width - 44) / 2 : width
        let recent = stats.recentReads.filter { $0.corpus != "deskbook" }.prefix(allRecent ? 30 : 5)
        let books = s.books.filter { $0.sec > 0 || $0.marks > 0 }.prefix(8)
        let layout = two ? AnyLayout(HStackLayout(alignment: .top, spacing: 44)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 30))
        layout {
            if !books.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    sub("读得多的")
                    ForEach(books) { bookRow($0, top: books.map(\.sec).max() ?? 1) }
                }
                .frame(width: w, alignment: .leading)
            }
            if !recent.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    sub("最近看过")
                    ForEach(recent) { recentRow($0) }
                    if stats.recentReads.count > 5 {
                        Button(allRecent ? "收起" : "看更早的") { withAnimation { allRecent.toggle() } }
                            .font(Fonts.sys(14)).foregroundStyle(Ink.soft).buttonStyle(.plain).frame(minHeight: 44)
                    }
                }
                .frame(width: w, alignment: .leading)
            }
        }
    }

    /// 书名、时长,底下一道长短条(长短 = 与读得最多的那本比,颜色是这本书的)。
    private func bookRow(_ r: WindowStats.BookRow, top: Int) -> some View {
        let b = library.book(r.id)
        return VStack(spacing: 7) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(b?.title ?? "网站上读的其他篇目").font(Fonts.song(17)).foregroundStyle(b == nil ? Ink.soft : Ink.text).lineLimit(1)
                Spacer(minLength: 8)
                if r.marks > 0 { Text("\(r.marks) 处划线").font(Fonts.num(12, weight: .regular)).foregroundStyle(Ink.faint).lineLimit(1) }
                Text(r.sec > 0 ? Fmt.dur(r.sec) : "—").font(Fonts.num(14, weight: .regular)).foregroundStyle(Ink.soft).lineLimit(1)
            }
            GeometryReader { g in
                Capsule().fill(Ink.line.opacity(0.6))
                Capsule().fill(b?.theme.accentColor ?? Ink.faint).frame(width: g.size.width * CGFloat(r.sec) / CGFloat(max(top, 1)))
            }
            .frame(height: 4)
        }
        .frame(minHeight: 48)
        .accessibilityElement(children: .combine)
    }

    private func recentRow(_ r: StudyShelf.Read) -> some View {
        let at = Int(r.ch).flatMap { StudyShelf.locate(r.corpus, r.slug, $0) }
        let b = at?.book ?? StudyShelf.bookOfKey["\(r.corpus):\(r.slug)"].flatMap { library.book($0) }
        let where_ = at.map { ShufangScreen.label($0.book, $0.no) } ?? (r.ch == "daodu" ? "导读" : "")
        return Button { if let b { ShufangScreen.go(b, at?.no) } } label: {
            VStack(spacing: 0) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text((b?.title ?? "网站上读的篇目") + (where_.isEmpty ? "" : " · \(where_)")).font(Fonts.song(16)).foregroundStyle(Ink.text).lineLimit(1)
                    Spacer(minLength: 8)
                    Text("\(Self.when(r.at)) · \(Fmt.dur(r.sec))").font(Fonts.num(13, weight: .regular)).foregroundStyle(Ink.soft).lineLimit(1).layoutPriority(1)
                }
                .frame(minHeight: 48)
                Rectangle().fill(Ink.line).frame(height: 1)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(b == nil)
    }

    private static func when(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.month, .day, .hour, .minute], from: d)
        let hm = String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0)
        return Calendar.current.isDateInToday(d) ? "今天 \(hm)" : "\(c.month ?? 0)/\(c.day ?? 0) \(hm)"
    }

    private func sub(_ s: String) -> some View {
        Text(s).font(Fonts.song(15)).foregroundStyle(Ink.soft).accessibilityAddTraits(.isHeader)
    }

    // MARK: 这一年

    private var heat: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                title("这一年")
                Spacer()
                Text("共 \(stats.totalDays) 天").font(Fonts.num(13, weight: .regular)).foregroundStyle(Ink.soft)
            }
            HeatMap(width: width)
        }
    }

    // MARK: 目标

    private var goalRow: some View {
        let goal = DeskSettings.shared.deskGoal
        let done = stats.thisWeekSec
        let ring = InkRing(f: Double(done) / Double(max(goal * 60, 1)), size: 44).accessibilityHidden(true)
        let texts = VStack(alignment: .leading, spacing: 4) {
            Text("每周 \(Fmt.dur(goal * 60))").font(Fonts.song(17)).foregroundStyle(Ink.text)
            Text(done >= goal * 60 ? "本周已达成" : "本周还差 \(Fmt.dur(goal * 60 - done))").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
        }
        return VStack(alignment: .leading, spacing: 14) {
            title("每周目标")
            HStack(spacing: 16) {
                ring; texts
                Spacer(minLength: 0)
                Button("调整") { showGoal = true }
                    .font(Fonts.sys(15)).foregroundStyle(Ink.soft).buttonStyle(.plain)
                    .frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
            }
        }
    }

    // MARK: 连续

    private var streak: some View {
        let fin = stats.finishedBooks()
        let n = stats.streakWeeks
        return VStack(alignment: .leading, spacing: 14) {
            title("连续")
            HStack(alignment: .top, spacing: 16) {
                big("\(n)", "周", n > 0 ? "连续达成每周目标" : "本周达成就从 1 起算")
                big("\(stats.totalDays)", "天", "总学习天数")
            }
            if !fin.isEmpty {
                VStack(spacing: 0) {
                    Rectangle().fill(Ink.line).frame(height: 1)
                    ForEach(fin, id: \.book.id) { f in
                        HStack(spacing: 12) {
                            Text(f.book.title).font(Fonts.song(17)).foregroundStyle(Ink.text).lineLimit(1)
                            Spacer(minLength: 8)
                            Text("\(Fmt.ymd(f.at)) 学完").font(Fonts.num(13, weight: .regular)).foregroundStyle(Ink.soft)
                        }
                        .frame(minHeight: 48)
                        .accessibilityElement(children: .combine)
                        Rectangle().fill(Ink.line).frame(height: 1)
                    }
                }
            }
        }
    }

    private func big(_ v: String, _ unit: String, _ note: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(v).font(Fonts.num(28, weight: .regular)).foregroundStyle(Ink.text)
                Text(unit).font(Fonts.sys(13)).foregroundStyle(Ink.soft)
            }
            Text(note).font(Fonts.sys(13)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(note) \(v) \(unit)")
    }

    private func title(_ s: String) -> some View {
        Text(s).font(Fonts.song(20)).foregroundStyle(Ink.text).lineLimit(1).fixedSize().accessibilityAddTraits(.isHeader)
    }
}

/// 一年热力图:一列一周、周一在上,颜色深浅 = 当天时长(四档)。放得下就铺满,放不下横向滚动、默认停在最近这一头。
struct HeatMap: View {
    let width: CGFloat
    @State private var picked: String?
    private var stats: Stats { .shared }

    static func level(_ sec: Int) -> Int {
        switch sec {
        case ..<1: 0
        case ..<(10 * 60): 1
        case ..<(30 * 60): 2
        case ..<(60 * 60): 3
        default: 4
        }
    }
    /// 竹青四档(与网站书房同)。
    static let ramp: [Color] = [
        Color(UIColor.pair("#EBE5DA", "#2C2A26")),
        Ink.bamboo.opacity(0.3), Ink.bamboo.opacity(0.52), Ink.bamboo.opacity(0.76), Ink.bamboo,
    ]

    var body: some View {
        let cols = stats.heat()
        let start = stats.heatStart()
        let labelW: CGFloat = 18
        let gap: CGFloat = 3
        let fit = floor((width - labelW) / 53) - gap
        let cell = min(16, max(11, fit))
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 4) {
                VStack(spacing: gap) {
                    Color.clear.frame(width: labelW - 4, height: 14)
                    ForEach(0..<7, id: \.self) { d in
                        Text(d % 2 == 0 ? ["一", "", "三", "", "五", "", "日"][d] : "").font(Fonts.sys(9)).foregroundStyle(Ink.faint)
                            .frame(width: labelW - 4, height: cell)
                    }
                }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: gap) {
                        ForEach(0..<cols.count, id: \.self) { w in
                            VStack(spacing: gap) {
                                Text(monthLabel(w, start)).font(Fonts.sys(9, weight: .medium)).foregroundStyle(Ink.faint)
                                    .fixedSize().frame(width: cell, height: 14, alignment: .leading)
                                ForEach(0..<7, id: \.self) { d in
                                    let v = cols[w][d]
                                    let key = Stats.dayString(Stats.add(w * 7 + d, to: start))
                                    RoundedRectangle(cornerRadius: cell * 0.25)
                                        .fill(v < 0 ? Color.clear : Self.ramp[Self.level(v)])
                                        .overlay { if picked == key { RoundedRectangle(cornerRadius: cell * 0.25).stroke(Ink.text, lineWidth: 1.5) } }
                                        .frame(width: cell, height: cell)
                                        .onTapGesture { if v >= 0 { picked = picked == key ? nil : key } }
                                }
                            }
                        }
                    }
                    .padding(.trailing, 10)     // 最后一列的「1月」比格子宽,留出来免得切字
                }
                .defaultScrollAnchor(.trailing)
            }
            HStack(spacing: 6) {
                if let p = picked, let d = Stats.date(p) {
                    Text("\(Fmt.md(d)) · \(stats.perDay[p].map { $0.sec > 0 ? Fmt.dur($0.sec) : "没有读" } ?? "没有读")")
                        .font(Fonts.num(12, weight: .medium)).foregroundStyle(Ink.text)
                } else {
                    Text("点一格看那一天").font(Fonts.sys(11)).foregroundStyle(Ink.faint)
                }
                Spacer()
                Text("少").font(Fonts.sys(10)).foregroundStyle(Ink.faint)
                ForEach(0..<5, id: \.self) { i in RoundedRectangle(cornerRadius: 2.5).fill(Self.ramp[i]).frame(width: 11, height: 11) }
                Text("多").font(Fonts.sys(10)).foregroundStyle(Ink.faint)
            }
        }
        // 旁白:整张图一个元素;上下轻扫在有学习记录的日子之间挪,读出那一天的时长(代替点格子)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("这一年的学习热力图，共 \(stats.totalDays) 天有学习记录")
        .accessibilityValue(picked.flatMap { p in Stats.date(p).map { "\(Fmt.md($0))，\(stats.perDay[p].map { $0.sec > 0 ? Fmt.dur($0.sec) : "没有读" } ?? "没有读")" } } ?? "")
        .accessibilityHint("上下轻扫，逐日查看有学习记录的日子")
        .accessibilityAdjustableAction { dir in
            let from = Stats.dayString(start)
            let days = stats.perDay.filter { $0.key >= from && $0.value.sec > 0 }.map(\.key).sorted()
            guard !days.isEmpty else { return }
            guard let p = picked, let i = days.firstIndex(of: p) else { picked = days.last; return }
            switch dir {
            case .increment: picked = days[min(i + 1, days.count - 1)]
            case .decrement: picked = days[max(i - 1, 0)]
            @unknown default: break
            }
        }
    }

    /// 一列的头上:这一周里有某月 1 号就写「N月」(第一列也写)。
    private func monthLabel(_ w: Int, _ start: Date) -> String {
        let c = Calendar.current
        for d in 0..<7 {
            let x = Stats.add(w * 7 + d, to: start)
            if c.component(.day, from: x) == 1 || (w == 0 && d == 0) {
                if w == 0 && c.component(.day, from: x) > 20 { return "" }   // 第一列落在月底:让给下一列写
                return "\(c.component(.month, from: x))月"
            }
        }
        return ""
    }
}

/// 进度环:主色描边,满了换金色一圈。出现时从 0 长到位。
struct WeekRing: View {
    let progress: Double
    var size: CGFloat = 78
    var line: CGFloat = 9
    var showPercent = false
    @State private var shown = 0.0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        let p = min(max(progress, 0), 1)
        ZStack {
            Circle().stroke(Ink.line, lineWidth: line)
            Circle().trim(from: 0, to: shown)
                .stroke(AngularGradient(colors: [Ink.cinnabar.opacity(0.75), Ink.cinnabar, p >= 1 ? Color(hex: "#D9A441") : Ink.cinnabar], center: .center, startAngle: .degrees(0), endAngle: .degrees(360 * max(shown, 0.01))),
                        style: StrokeStyle(lineWidth: line, lineCap: .round))
                .rotationEffect(.degrees(-90))
            if showPercent {
                if p >= 1 {
                    Image(systemName: "checkmark").font(Fonts.sys(size * 0.26, weight: .heavy, grow: Fonts.fixed)).foregroundStyle(Ink.cinnabar)
                } else {
                    HStack(alignment: .firstTextBaseline, spacing: 0) {
                        Text("\(Int((p * 100).rounded(.down)))").font(Fonts.num(size * 0.24, grow: Fonts.fixed))
                        Text("%").font(Fonts.num(size * 0.13, weight: .medium, grow: Fonts.fixed)).foregroundStyle(Ink.soft)
                    }
                    .foregroundStyle(Ink.text)
                }
            }
        }
        .frame(width: size, height: size)
        .onAppear { if reduceMotion { shown = p } else { withAnimation(.spring(duration: 1.0, bounce: 0.15).delay(0.15)) { shown = p } } }
        .onChange(of: p) { _, v in if reduceMotion { shown = v } else { withAnimation(.spring(duration: 0.7)) { shown = v } } }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("本周目标完成 \(Int((p * 100).rounded(.down)))%")
    }
}

/// 设每周目标:30 分钟一档,30 分钟到 20 小时。改了立即存、推同步。
struct GoalSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var m = DeskSettings.shared.deskGoal
    private let presets = [60, 120, 180, 300, 420, 600]
    var body: some View {
        NavigationStack {
            VStack(spacing: 24) {
                Text("按时长算，周一到周日累计。不设每日目标，也不提醒。")
                    .font(Fonts.sys(14)).foregroundStyle(Ink.soft).multilineTextAlignment(.center)
                HStack(spacing: 22) {
                    step("minus", enabled: m > 30) { m = max(30, m - 30) }
                    VStack(spacing: 2) {
                        Text(Fmt.dur(m * 60)).font(Fonts.num(34)).foregroundStyle(Ink.text).contentTransition(.numericText()).lineLimit(1).minimumScaleFactor(0.7)
                        Text("每周").font(Fonts.sys(13)).foregroundStyle(Ink.soft)
                    }
                    .frame(minWidth: 170)
                    step("plus", enabled: m < 1200) { m = min(1200, m + 30) }
                }
                HStack(spacing: 8) {
                    ForEach(presets, id: \.self) { p in
                        Button { withAnimation { m = p } } label: {
                            Text(p < 60 ? "\(p)分" : "\(p / 60)时").font(Fonts.sys(14, weight: .medium))
                                .padding(.horizontal, 12).padding(.vertical, 7)
                                .background(m == p ? Ink.cinnabar : Ink.card, in: Capsule())
                                .foregroundStyle(m == p ? .white : Ink.soft)
                                .overlay(Capsule().stroke(Ink.line, lineWidth: m == p ? 0 : 1))
                        }
                        .buttonStyle(.plain)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(24)
            .frame(maxWidth: .infinity)
            .background(Ink.paper.ignoresSafeArea())
            .navigationTitle("每周目标").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("好了") { DeskSettings.shared.setGoal(m); dismiss() }.fontWeight(.semibold) } }
            .onDisappear { DeskSettings.shared.setGoal(m) }
        }
        .presentationDetents([.height(330)])
    }

    private func step(_ icon: String, enabled: Bool, _ f: @escaping () -> Void) -> some View {
        Button {
            withAnimation(.snappy) { f() }
            UISelectionFeedbackGenerator().selectionChanged()
        } label: {
            Image(systemName: icon).font(Fonts.sys(20, weight: .bold)).frame(width: 52, height: 52)
                .background(Ink.cinnabar.opacity(enabled ? 0.12 : 0.05), in: Circle())
                .foregroundStyle(enabled ? Ink.cinnabar : Ink.faint)
        }
        .disabled(!enabled)
        .buttonRepeatBehavior(.enabled)
        .accessibilityLabel(icon == "minus" ? "减少 30 分钟" : "增加 30 分钟")
    }
}
