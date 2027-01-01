import SwiftUI

@main
struct DeskApp: App {
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            Root()
                // 系统控件(搜索框、分段选择、表单按钮、导航标题)自己跟系统字号走、不经 Fonts;
                // 与 Fonts.growMax 同一道封顶:到第一档辅助尺寸为止(见 Theme.swift「动态字体收口」)
                .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                // 同一道封顶的 UIKit 那一半:表单里的系统搜索栏读窗口特征,不读 SwiftUI 环境(见 WindowTypeCap)
                .background(WindowTypeCap().frame(width: 0, height: 0).accessibilityHidden(true))
                .tint(Ink.cinnabar)
                .environment(\.locale, Locale(identifier: "zh_CN"))
                // 「用书桌打开」(隔空投送、文件、分享菜单):书包先过一遍确认卡片
                // 深链 guanxiangdesk://wengu[/review]:打开温故(札记 / 温习)
                .onOpenURL { url in if url.isFileURL { ImportCenter.shared.open(url) } else { WenguRouter.shared.handle(url) } }
                .task {
                    // 文章里的动图静音循环播、不打断别的 App 正放的声音:音频会话的设置挪到第一次放动图时(AmbientAudio,
                    // 走查 P-3:启动时设它要占主线程约 90 毫秒)
                    _ = FontStore.shared        // 本机已下的字体先注册上(阅读页取字体前)
                    #if DEBUG
                    AXDump.schedule()
                    #endif
                    // 启动:用存着的令牌认一下账号,再拉一次
                    await AccountStore.shared.bootstrap()
                    #if DEBUG
                    if let g = ProcessInfo.processInfo.environment["DESK_GOAL"], let m = Int(g) { DeskSettings.shared.setGoal(m) }
                    if let h = ProcessInfo.processInfo.environment["DESK_GOALHIST"] { DeskSettings.shared.seedHistory(h) }
                    if let t = ProcessInfo.processInfo.environment["DESK_TEXTSIZE"], let v = Int(t) { UserDefaults.standard.set(v, forKey: TextSize.key) }
                    if let f = ProcessInfo.processInfo.environment["DESK_FONT"] {        // 调试:DESK_FONT=kai 选字体(没下的先下)
                        if let rf = ReadingFont(rawValue: f), rf.downloadable, !FontStore.shared.isReady(rf) { await FontStore.shared.download(rf) }
                        UserDefaults.standard.set(f, forKey: ReadingFont.key)
                    }
                    if let t = ProcessInfo.processInfo.environment["DESK_TURN"] { UserDefaults.standard.set(t, forKey: PageTurn.key) }
                    #endif
                    SyncEngine.shared.appActive()
                }
        }
        .onChange(of: phase) { _, p in
            switch p {
            case .active:
                // 记录文件此前一时读不出(设备锁着之类):回到前台再读一次
                HighlightStore.shared.retryHeld(); ReadDaysStore.shared.retryHeld()
                SyncEngine.shared.appActive()
                AccountStore.shared.refreshIfStale()
            case .background: SyncEngine.shared.appBackground()
            default: break
            }
        }
    }
}

/// 调试用(出样张):环境变量 DESK_DEMO=seed 自动把两本书放上书桌;=reader 直接进《道德经》第八章;=finish 直接看「学完」页。
private struct Root: View {
    #if DEBUG
    @State private var ready = false
    // DESK_OPEN=baihua 单独给时按 reader 走(进阅读器再自动打开白话深读)
    private let demo = ProcessInfo.processInfo.environment["DESK_DEMO"] ?? (ProcessInfo.processInfo.environment["DESK_OPEN"] == "baihua" ? "reader" : ProcessInfo.processInfo.environment["DESK_OPEN"] == "mindmap" ? "mindmap" : ProcessInfo.processInfo.environment["DESK_OPEN"] == "overview" ? "overview" : "")
    private func env(_ k: String, _ d: String) -> String { ProcessInfo.processInfo.environment[k] ?? d }
    var body: some View {
        Group {
            if demo.isEmpty { DeskTabs() }
            // DESK_DEMO=kit:观数组底座件库样张(DESK_KIT 等见 Reader/MingliKit/KitGallery.swift),纯规则、不等内容包
            else if demo == "kit" { KitGallery(name: ProcessInfo.processInfo.environment["DESK_KIT"]) }
            // DESK_DEMO=svgdump:白话里照原图画的图批量出 PNG、量字(Baihua/SvgArtDump.swift),数据由外面给、不等内容包
            else if demo == "svgdump" { SvgArtDump() }
            else if !ready { Ink.paper.ignoresSafeArea() }
            else if demo == "finish", let b = Library.shared.book(env("DESK_BOOK", "daodejing")) {
                // 有真实记录用真实的;没有就用示例数字(页面上标「示例」)
                let st = Stats.shared.finishStats(b)
                FinishScreen(book: b, stats: st.sec > 0 ? st : .sample)
            }
            else if demo == "tudump", let b = Library.shared.book(env("DESK_BOOK", "ditiansui")), let p = Library.shared.pack(b) { TuDump(book: b, pack: p) }
            else if demo == "figs", let b = Library.shared.book(env("DESK_BOOK", "daodejing")), let p = Library.shared.pack(b) {
                // 图解样张:十种 kind 各一张,配这本书的主题色与第 DESK_CH 章的题头图
                let ch = p.chapters[min(max((Int(env("DESK_CH", "8")) ?? 8) - 1, 0), p.chapters.count - 1)]
                BaihuaScreen(target: BaihuaTarget(book: b, chapter: ch, block: env("DESK_BLOCK", "").isEmpty ? nil : Int(env("DESK_BLOCK", "")), fixture: FigDemo.chapter))
            }
            else if demo == "mindmap", let b = Library.shared.book(env("DESK_BOOK", "daodejing")) {
                // DESK_OPEN=mindmap DESK_BOOK=g-xxx:直接进脑图(DESK_MAP_CH=n 聚焦第 n 章;DESK_MAP_LEVEL / DESK_MAP_NODE / DESK_MAP_Q / DESK_MAP_WALK 见 MindMapModel)
                MindMapScreen(book: b, focusChapter: Int(env("DESK_MAP_CH", "")))
            }
            else if demo == "gallery" {
                // 整体封面样张:清单里的书(加已导入的书包)从第 DESK_FROM 本起排一屏,看书名、署名、门类印放不放得下
                let from = Int(env("DESK_FROM", "0")) ?? 0
                ScrollView {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: Double(env("DESK_W", "104")) ?? 104), spacing: 14)], spacing: 16) {
                        ForEach(Array(Library.shared.allBooks.dropFirst(from).prefix(60))) { b in
                            Color.clear.aspectRatio(2.0 / 3.0, contentMode: .fit).overlay(BookCover(book: b))
                                .clipShape(RoundedRectangle(cornerRadius: 5))
                                .shadow(color: .black.opacity(0.25), radius: 6, y: 3)
                        }
                    }
                    .padding(20)
                }
                .background(Ink.paper.ignoresSafeArea())
            }
            else if demo == "covers" {
                // 默认封面样张:书名一到十个字,看题签放不放得下
                let titles = ["易", "论语", "道德经", "宋词三百首", "唐诗三百首", "黄帝内经·素问", "战国策（选）", "古文观止七十篇", "颜氏家训与近思录", "一部十个字的很长的书名"]
                let themes = [BookTheme(accent: "#3F6E8C", accent2: "#C7673F", paper: "#F7F5EE"), BookTheme(accent: "#7B3276", accent2: "#C7673F", paper: "#F7F5EE"),
                              BookTheme(accent: "#2E6B4F", accent2: "#B98A2E", paper: "#F7F5EE")]
                ScrollView {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 14)], spacing: 14) {
                        ForEach(Array(titles.enumerated()), id: \.offset) { i, t in
                            VStack(spacing: 6) {
                                // DESK_COVER_IMG=<一张套色木刻封面图的路径>:看 print 排法(整图满版、书名在上)在各种书名长度下的样子
                                if let f = ProcessInfo.processInfo.environment["DESK_COVER_IMG"], let img = UIImage(contentsOfFile: f) {
                                    CoverView(title: t, line: "作者名", mark: "书", image: img, theme: themes[i % 3], style: .print)
                                        .frame(width: 104, height: 156).clipShape(RoundedRectangle(cornerRadius: 10))
                                } else {
                                DefaultArt(title: t, theme: themes[i % 3], kind: .cover).frame(width: 104, height: 156).clipShape(RoundedRectangle(cornerRadius: 10))
                                }
                                Text("\(t.count) 字").font(.caption2).foregroundStyle(Ink.faint)
                            }
                        }
                    }
                    .padding(20)
                }
                .background(Ink.paper.ignoresSafeArea())
            }
            else if demo == "recite", let b = Library.shared.book(env("DESK_BOOK", "daodejing")), let p = Library.shared.pack(b) {
                // DESK_DEMO=recite(配 DESK_STUDY=读法包路径):直接进背诵;DESK_GROUP=n 直接进第 n 组(不给就先选组),DESK_CH=n 按「背这一章」进
                let ch = Int(env("DESK_CH", ""))
                ReciteScreen(target: ch.flatMap { ReciteTarget.forChapter($0, book: b, pack: p) }
                             ?? ReciteTarget(book: b, pack: p, group: Int(env("DESK_GROUP", ""))))
            }
            else if demo == "quiz", let b = Library.shared.book(env("DESK_BOOK", "lunyu")), let p = Library.shared.pack(b) {
                // DESK_DEMO=quiz DESK_BOOK=<id> DESK_QUIZ=<kind>:直接进这本书的这种自测(不给 kind 进第一种);DESK_QUIZ_SEED=<数> 出题顺序固定;
                // DESK_QUIZ_RESET=1 先清本机记录(其余见 QuizScreen.debugSetup)
                // 论语「这是对谁说的」:DESK_QUIZ=whom。命理底座(引擎出题,DESK_BOOK 给命理组的书,如 zhenquan):
                // DESK_QUIZ=mingli 进选题页(十一种)· DESK_QUIZ=mingli:shishen 直接出十神题 · DESK_QUIZ=mingli:shishen,hechong 几种混着考;
                // DESK_QUIZ_KEY=<题键>(hechong|子|午、yueling|寅|火……)把这一题排第一
                let qs = StudyStore.pack(b.id)?.quiz ?? []
                let qk = env("DESK_QUIZ", "")
                let i = qs.firstIndex { $0.kind == qk } ?? 0
                let mingli: [MingliQuiz.Kind]? = qk.hasPrefix("mingli") ? MingliQuiz.Kind.allCases : nil
                let pick: [MingliQuiz.Kind]? = qk.hasPrefix("mingli:") ? qk.dropFirst(7).split(separator: ",").compactMap { MingliQuiz.Kind(rawValue: String($0)) } : nil
                QuizScreen(target: QuizTarget(book: b, pack: p, quiz: i, seed: UInt64(env("DESK_QUIZ_SEED", "")), mingli: mingli, pick: pick)) { loc in print("[quiz] 去原文 \(loc)") }
            }
            else if demo == "home", let b = Library.shared.book(env("DESK_BOOK", "daodejing")) {
                BookHomeScreen(book: b) { _ in }
            }
            else if demo == "overview", let b = Library.shared.book(env("DESK_BOOK", "daodejing")), let p = Library.shared.pack(b) {
                // DESK_OPEN=overview DESK_BOOK=g-xxx:直接读这本书的全书总览(第 0 章;DESK_SEG=n 落到第 n 块)
                ArticleBookScreen(book: b, pack: p, start: ReadPos(ch: 0, seg: Int(env("DESK_SEG", "0")) ?? 0, at: Date()))
            }
            else if demo == "reader", let b = Library.shared.book(env("DESK_BOOK", "daodejing")), let p = Library.shared.pack(b), b.isArticleBook {
                ArticleBookScreen(book: b, pack: p, start: ReadPos(ch: Int(env("DESK_CH", "1")) ?? 1, seg: Int(env("DESK_SEG", "0")) ?? 0, at: Date()))
            }
            else if demo == "reader", let b = Library.shared.book(env("DESK_BOOK", "daodejing")), let p = Library.shared.pack(b) {
                ReaderScreen(model: ReaderModel(book: b, pack: p, start: ReadPos(ch: Int(env("DESK_CH", "8")) ?? 8, seg: Int(env("DESK_SEG", "0")) ?? 0, at: Date()), reveal: [0]))
            } else { DeskTabs() }      // seed 等:与正式版同一个根(一级导航 + 书桌首页),商店截图带底栏 / 左栏
        }
        .task {
            // DESK_IMPORT=路径,路径:启动时直接装这几个书包(模拟器读得到 Mac 上的路径);DESK_IMPORT_CARD=路径:走确认卡片
            if let p = ProcessInfo.processInfo.environment["DESK_IMPORT"] { await ImportCenter.shared.importDirect(p.components(separatedBy: ",")) }
            if let p = ProcessInfo.processInfo.environment["DESK_IMPORT_CARD"] {
                try? await Task.sleep(nanoseconds: 1_200_000_000)
                ImportCenter.shared.open(URL(fileURLWithPath: p))
            }
            if env("DESK_QUIZ_SELFTEST", "") == "1" { QuizSelfTest.run() }
            if env("DESK_PERF", "") == "1" { ReadDaysStore.shared.debugBenchWrite(); Stats.shared.debugBenchFull() }
            if env("DESK_STATS", "") == "1" { await StatsSeed.run() }
            if env("DESK_SEEDMIG", "") == "1" { seedMigration() }
            if env("DESK_WENGU_SEED", "") == "1" { await WenguSeed.run() }
            // DESK_LOGIN=邮箱 密码:没登录时用本机后端的测试账号登进去(只在调试版、且只认 localhost 的后端,绝不碰线上)
            let login = env("DESK_LOGIN", "").split(separator: " ", maxSplits: 1).map(String.init)
            // 已登着别的本机测试账号:先退掉;本机记录有别的主时选「并入」
            if login.count == 2, ["localhost", "127.0.0.1"].contains(API.base.host ?? "") {
                let acc = AccountStore.shared
                if acc.token != nil, acc.user?.email != login[0] { acc.dropSession() }
                if acc.token == nil {
                    do {
                        try await acc.login(email: login[0], password: login[1])
                        if acc.pendingSwitch != nil { await acc.resolveSwitch(.merge) }
                        NSLog("DESKLOGIN 已登录本机后端 %@", API.base.absoluteString)
                    } catch { NSLog("DESKLOGIN 失败 %@", String(describing: error)) }
                }
            }
            // DESK_ADD_N=15:把书目里前 15 本官方典籍下到本机(量内存用);DESK_PACKS_ALL=1:照改之前的统计把下过的书整本读进内存
            if let n = Int(env("DESK_ADD_N", "")) {
                await Library.shared.refresh()
                for b in (Library.shared.manifest?.books ?? []).prefix(n) { await Library.shared.add(b) }
                print("[mem] 下好 \(n) 本,内存 \(MemoryFootprint.bytes() / 1_048_576) MB")
            }
            if env("DESK_PACKS_ALL", "") == "1" { print("[mem] 整本读进 \(Library.shared.debugHoldAllPacks()) 本"); Stats.shared.recompute() }
            guard !demo.isEmpty else { return }
            await Library.shared.refresh()
            // DESK_ADD=yijing,shijing:另把这几本也添上(跨书互指「去那里」要那本书在本机)
            let extra = env("DESK_ADD", "").split(separator: ",").map(String.init)
            for id in ["daodejing", "lunyu", env("DESK_BOOK", "daodejing")] + extra { if let b = Library.shared.book(id) { await Library.shared.add(b) } }
            if env("DESK_HL", "") == "1" {
                if let b = Library.shared.book(env("DESK_BOOK", "daodejing")) { await BaihuaStore.shared.ensure(b) }
                seedHighlights()
            }
            if env("DESK_DEMO", "") == "home" || Library.shared.book(env("DESK_BOOK", ""))?.isDeskbook == true { ready = true; return }
            ready = true
        }
    }

    /// DESK_SEEDMIG=1:在 DESK_BOOK(文章书)第 1、3 章各造一条白话划线、续读落在第 3 章第 5 块、两章各记几分钟——验书包换版式时的坐标迁移用。
    private func seedMigration() {
        guard let b = Library.shared.book(env("DESK_BOOK", "")), let p = Library.shared.pack(b), b.isArticleBook else { return }
        for no in [1, 3] {
            guard let c = p.chapter(no), let bh = DeskbookStore.shared.article(b.id, no),
                  let i = bh.blocks.firstIndex(where: { if case .p = $0 { return true } else { return false } }),
                  let t = bh.blocks[i].markable, let s = t.chars(2, min(14, t.count)) else { continue }
            HighlightStore.shared.upsertDemo(Highlight(id: "mig-\(b.id)-\(no)", book: b.id, corpus: c.src.corpus, slug: c.src.slug, ch: c.src.ch, no: no,
                                                       layer: "b", seg: i, start: 2, end: 2 + s.count, text: s, color: no == 1 ? 2 : 0, note: "迁移前划在第 \(no) 章", at: Date()))
            ReadDaysStore.shared.addTime(c.src, sec: no == 1 ? 200 : 240, final: true, day: Date())
        }
        ProgressStore.shared.set(b.id, ch: 3, seg: 5)
        BaihuaPos.set(b.id, 3, 5)
        print("[seedmig] \(b.id) rev \(b.revision ?? 0): 划线 2 条 · 续读 3/5 · 时长 1:200s 3:240s")
    }

    /// DESK_HL=1:在 DESK_BOOK 第 DESK_CH 章造几条划线(四色各一、一条带批注、一条在译文上),固定 id,重复启动不累积。
    private func seedHighlights() {
        guard let b = Library.shared.book(env("DESK_BOOK", "daodejing")), let p = Library.shared.pack(b) else { return }
        let no = Int(env("DESK_CH", "8")) ?? 8
        guard p.chapters.indices.contains(no - 1) else { return }
        let c = p.chapters[no - 1]
        func make(_ k: Int, seg: Int, layer: String, _ a: Int, _ len: Int, color: Int, note: String? = nil) {
            guard let t = c.text(seg: seg, layer: layer), let s = t.chars(a, min(a + len, t.count)), !s.isEmpty else { return }
            HighlightStore.shared.upsertDemo(Highlight(id: "demo-\(b.id)-\(no)-\(k)", book: b.id, corpus: c.src.corpus, slug: c.src.slug, ch: c.src.ch, no: no,
                                                       layer: layer, seg: seg, start: a, end: a + s.count, text: s, color: color, note: note, at: Date()))
        }
        let last = c.segs.count - 1
        make(0, seg: 0, layer: "o", 5, 5, color: 0, note: "水的三样：利、不争、处下。下一句「故几于道」就落在这里。")
        make(1, seg: 0, layer: "t", 0, 8, color: 3)
        make(2, seg: last, layer: "o", 0, 3, color: 1)
        make(3, seg: last, layer: "o", 12, 3, color: 2)
        make(4, seg: last, layer: "o", 28, 4, color: 3, note: "不争，所以无过失。")
        // 白话深读里一条(第一段正文的前 12 个字,带批注)
        if let bh = BaihuaStore.shared.chapter(b, no), let i = bh.blocks.firstIndex(where: { if case .p = $0 { return true } else { return false } }),
           let t = bh.blocks[i].markable, let s = t.chars(4, min(16, t.count)) {
            HighlightStore.shared.upsertDemo(Highlight(id: "demo-\(b.id)-\(no)-b", book: b.id, corpus: c.src.corpus, slug: c.src.slug, ch: c.src.ch, no: no,
                                                       layer: "b", seg: i, start: 4, end: 4 + s.count, text: s, color: 1, note: "白话里划的一条。", at: Date()))
        }
    }
    #else
    var body: some View { DeskTabs() }
    #endif
}

#if DEBUG
/// DESK_STATS=1:造一批统计数据出图用——近 60 天的随机时长与字数(固定种子,每次一样)、几条划线、读完的孙子记学完。
/// 写进本机日聚合(设备号 de00…01,不标脏、不推云);重复启动是覆盖同一批键,不累积。
@MainActor
enum StatsSeed {
    static func run() async {
        let lib = Library.shared
        await lib.refresh()
        let ids = ["daodejing", "lunyu", "sunzi", "zhuangzi"]
        for id in ids { if let b = lib.book(id) { await lib.add(b) } }
        var rng: UInt64 = 0x9E3779B97F4A7C15
        func rand() -> Double { rng = rng &* 6364136223846793005 &+ 1442695040888963407; return Double(rng >> 11) / Double(1 << 53) }
        let dev = "de00000000000001"
        var map: [String: ReadDay] = [:]
        var ptr: [String: Int] = [:]
        var lastDay: [String: Date] = [:]
        let packs = ids.compactMap { id in lib.book(id).flatMap { b in lib.pack(b).map { (id, $0) } } }
        func add(_ id: String, _ p: BookPack, day: Date, sec: Int) {
            let no = ptr[id, default: 1]
            guard no <= p.chapters.count else { return }
            let c = p.chapters[no - 1]
            let chars = c.segs.reduce(0) { $0 + ReaderModel.charCount($1.o) }
            let k = "\(ReadDaysStore.day(day))|\(c.src.corpus)|\(c.src.slug)|\(c.src.ch)|\(dev)"
            var e = map[k] ?? ReadDay(at: day)
            e.sec += sec; e.n += 1; e.c = min(chars, e.c + Int(Double(chars) * min(1, Double(sec) / 300)))
            map[k] = e
            lastDay[id] = day
            if sec >= 180 || rand() < 0.3 { ptr[id] = no + 1 }
        }
        for back in stride(from: 59, through: 0, by: -1) {
            let day = Calendar.current.date(byAdding: .day, value: -back, to: Calendar.current.startOfDay(for: Date()))!.addingTimeInterval(20 * 3600)
            if back > 0 && rand() < 0.32 { continue }
            for (id, p) in packs {
                // 孙子在 50→12 天前读完;其余三本随手翻
                if id == "sunzi" { if back >= 12 && back <= 50 && rand() < 0.5 { add(id, p, day: day, sec: 300 + Int(rand() * 600)) } ; continue }
                if rand() < (id == "daodejing" ? 0.7 : 0.35) {
                    let n = 1 + Int(rand() * 2.5)
                    for _ in 0..<n { add(id, p, day: day, sec: rand() < 0.2 ? 60 + Int(rand() * 100) : 200 + Int(rand() * 1100)) }
                }
            }
        }
        ReadDaysStore.shared.seedDemo(map)
        for (id, p) in packs {
            let no = min(ptr[id, default: 1], p.chapters.count)
            if ProgressStore.shared.pos[id] == nil { ProgressStore.shared.set(id, ch: no, seg: 0) }
            if id == "sunzi", ptr[id, default: 1] > p.chapters.count, let d = lastDay[id] { FinishedStore.shared.seedDemo(p, at: d) }
            // 每本几条划线,散在不同的日子
            for j in 0..<(id == "daodejing" ? 5 : 2) {
                let c = p.chapters[min(j * 3, p.chapters.count - 1)]
                guard let t = c.segs.first?.o, let s = t.chars(0, min(4, t.count)) else { continue }
                let at = Date().addingTimeInterval(-Double(j * 6 + 1) * 86400)
                HighlightStore.shared.upsertDemo(Highlight(id: "seed-\(id)-\(j)", book: id, corpus: c.src.corpus, slug: c.src.slug, ch: c.src.ch, no: c.no,
                                                           layer: "o", seg: 0, start: 0, end: s.count, text: s, color: j % 4, note: j % 2 == 0 ? "种子批注" : nil, at: at))
            }
        }
        Stats.shared.recompute()
    }
}
#endif
