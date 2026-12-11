import Foundation
import Observation

/// 书目与内容包:拉清单、按书下载、读本机缓存。订了哪些书只存本机(不跨设备同步)。
@MainActor
@Observable
final class Library {
    static let shared = Library()

    var manifest: Manifest?
    var shelf: [String] = []                 // 我订的书(按加入次序)
    /// 正在下的书 → 进度 0…1(走查 U-12:此前只有一个转圈,看不出下到哪、也停不下来)。
    /// 服务器不报长度时按清单里的字节数当分母。
    private(set) var progress: [String: Double] = [:]
    /// 正在下的书(界面照旧按它判「忙」)。
    var downloading: Set<String> { Set(progress.keys) }
    @ObservationIgnored private var tasks: [String: Task<Void, Never>] = [:]
    /// 下载失败的书(书目里那一行显示「没下下来 · 重试」)。
    var failed: Set<String> = []
    /// 失败的缘由(有就代替「没下下来」显示;「网络断了」之类)。
    private(set) var failedWhy: [String: String] = [:]
    var loadError: String?
    /// 正在拉书目(没有缓存的书目时,书目页显示转圈而不是空白)。
    var refreshing = false
    @ObservationIgnored private var packs: [String: BookPack] = [:]
    /// 包目录里的核心包变了(下好、补下、清旧包、换书目)就加一:PackSummaries 据此作废「这本书本机没有包」的记忆。
    @ObservationIgnored private(set) var packGen = 0

    #if DEBUG
    /// 调试时从本机起的静态服务取内容包:cd <仓库>/public && python3 -m http.server 8765
    // DESK_BASE 另作组包的调试顶替(「组=路径」,见 BaseStore):值里有「://」的才当地址
    nonisolated static let base = URL(string: ProcessInfo.processInfo.environment["DESK_BASE"].flatMap { $0.contains("://") ? $0 : nil } ?? "http://localhost:8765/desk/v1/")!
    #else
    nonisolated static let base = URL(string: "https://hexa.gavin.pub/desk/v1/")!
    #endif

    private let dir: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("packs", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    private var manifestFile: URL { dir.appendingPathComponent("manifest.json") }

    /// 随 App 带的内容包(构建时从 public/desk/v1 拷进来,见 project.yml 的 preBuildScripts):第一次打开没网也能读六部典籍。
    static let bundled: URL? = Bundle.main.url(forResource: "BundledPacks", withExtension: nil)

    init() {
        shelf = UserDefaults.standard.stringArray(forKey: "desk.shelf") ?? []
        let cached = (try? Data(contentsOf: manifestFile)).flatMap { try? JSONDecoder().decode(Manifest.self, from: $0) }
        let bundledM = Self.bundled.flatMap { try? Data(contentsOf: $0.appendingPathComponent("manifest.json")) }.flatMap { try? JSONDecoder().decode(Manifest.self, from: $0) }
        // 本机存着上次从网上拉的清单就用它;除非 App 更新后随包带的那份更新(打包时间晚于上次拉清单)
        let fetchedAt = UserDefaults.standard.object(forKey: "desk.manifest.at") as? Date ?? .distantPast
        if let c = cached, !(bundledM != nil && Self.bundledAt > fetchedAt) { manifest = c } else { manifest = bundledM ?? cached }
    }

    /// 随 App 带的那批内容包是什么时候打的(bundled.json 的 at,秒)。
    private static var bundledAt: Date {
        guard let u = bundled?.appendingPathComponent("bundled.json"), let d = try? Data(contentsOf: u),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let t = (o["at"] as? NSNumber)?.doubleValue else { return .distantPast }
        return Date(timeIntervalSince1970: t)
    }

    /// 官方典籍 + 本机装着的书包(书房的书只在管理员登录时算进来)。
    var allBooks: [BookInfo] { (manifest?.books ?? []) + DeskbookStore.shared.all.filter(Self.visible) }
    static func visible(_ b: BookInfo) -> Bool { b.origin != .shelf || ShelfStore.shared.isAdmin }
    func isOfficial(_ id: String) -> Bool { manifest?.books.contains { $0.id == id } ?? false || ["daodejing", "lunyu", "sunzi", "guiguzi", "zhuangzi", "yijing"].contains(id) }

    func book(_ id: String) -> BookInfo? {
        if let b = manifest?.books.first(where: { $0.id == id }) { return b }
        return DeskbookStore.shared.info(id).flatMap { Self.visible($0) ? $0 : nil }
    }
    var shelfBooks: [BookInfo] { shelf.compactMap { book($0) } }
    var otherBooks: [BookInfo] { (manifest?.books ?? []).filter { !shelf.contains($0.id) } }

    /// 拉最新清单;拉不到就用上次存下的(离线可用)。
    func refresh() async {
        refreshing = true
        defer { refreshing = false }
        do {
            let (data, resp) = try await Self.session.data(for: Self.manifestRequest)
            guard (resp as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            let m = try JSONDecoder().decode(Manifest.self, from: data)
            manifest = m
            try? data.write(to: manifestFile, options: .atomic)
            UserDefaults.standard.set(Date(), forKey: "desk.manifest.at")
            loadError = nil
            staleFor.removeAll()      // 顶着用的旧包:书目刚取到,下次要包时再试一次补下新包
            packGen += 1
            pruneAllOldPacks()
        } catch {
            if manifest == nil { loadError = "书目取不到。检查一下网络，或者稍后再试。" }
        }
    }

    /// 不带内容哈希的索引文件(书目 manifest.json、字体 fonts/index.json):每次都向服务器要,不用 URLCache 里的旧副本(2026-12-11 观数第 4 批)。
    /// 内容包、读法包、组包的文件名带内容哈希,内容变了名字就变,照常走缓存;只有这几份「指路」的文件名不变,
    /// 服务器若给了可缓存的头(本机 python http.server 只给 Last-Modified,URLCache 按启发式当新鲜),App 就一直拿旧清单、
    /// ensure 比对的也是旧文件名,新出的读法包永远下不来。线上 Cloudflare Pages 对 /desk/v1/ 没有 _headers 规则、走默认的
    /// 「max-age=0, must-revalidate」,每次都会回源核对,不受影响;这里不依赖服务器怎么配,App 自己不缓存。
    nonisolated static func freshRequest(_ url: URL) -> URLRequest {
        URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
    }
    nonisolated static var manifestRequest: URLRequest { freshRequest(base.appendingPathComponent("manifest.json")) }

    /// 取书目与内容包用:连不上时 20 秒内报错(不让转圈一直转下去),不等网络恢复。
    static let session: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 20
        c.timeoutIntervalForResource = 120
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    /// 下核心包用(走查 U-12):上面那套 20 秒 / 120 秒是为「取一小份 JSON」定的,
    /// 慢网下几 MB 的大书常在 120 秒的总时限上断掉。这里按「60 秒没动静才算断」算,总时限放到一小时;
    /// 断了由界面给「重试」,不静默失败。
    static let packSession: URLSession = {
        let c = URLSessionConfiguration.default
        c.timeoutIntervalForRequest = 60
        c.timeoutIntervalForResource = 3600
        c.waitsForConnectivity = false
        return URLSession(configuration: c)
    }()

    func isDownloaded(_ b: BookInfo) -> Bool {
        if b.isDeskbook { return DeskbookStore.shared.info(b.id) != nil }
        return FileManager.default.fileExists(atPath: dir.appendingPathComponent(b.file).path) || bundledFile(b) != nil
    }

    private func bundledFile(_ b: BookInfo) -> URL? {
        guard let u = Self.bundled?.appendingPathComponent(b.file), FileManager.default.fileExists(atPath: u.path) else { return nil }
        return u
    }

    /// 文件名是不是这本书的一版核心包:「<id>.<十六进制哈希>.json」(白话包 <id>.baihua.…、读法包 <id>.study.… 都不算)。
    nonisolated static func isCorePack(_ name: String, of id: String) -> Bool {
        let pre = "\(id).", suf = ".json"
        guard name.hasPrefix(pre), name.hasSuffix(suf), name.count > pre.count + suf.count else { return false }
        let mid = name.dropFirst(pre.count).dropLast(suf.count)
        return mid.count >= 6 && mid.allSatisfy(\.isHexDigit)
    }

    /// 这本书在某个目录里的各版核心包。
    nonisolated static func corePacks(of id: String, in d: URL) -> [URL] {
        ((try? FileManager.default.contentsOfDirectory(atPath: d.path)) ?? [])
            .filter { isCorePack($0, of: id) }
            .map { d.appendingPathComponent($0) }
    }

    /// 这本书在某个目录里的任意一版核心包(文件名「<id>.<哈希>.json」,不含白话包、读法包)。
    private func anyPack(_ b: BookInfo, in d: URL?) -> URL? {
        guard let d else { return nil }
        // 有几份就取最近写下的那份(文件名里是内容哈希,字典序和新旧无关)
        let mtime = { (u: URL) in (try? u.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast }
        return Self.corePacks(of: b.id, in: d).max { mtime($0) < mtime($1) }
    }

    /// 清掉这本书的旧版核心包(走查 U-11:此前从不删,换一次包就多留一份)。
    /// 只在清单上那份已经在本机时才删别的;那份还没下好时,留最近写下的一份「顶着用」(见 readPack),其余删掉。
    /// 只动下载目录;随 App 带的六本在 App 包里,不动。已经读进内存的包(阅读页正拿着的)不受影响。
    /// 返回删了几份。
    @discardableResult
    nonisolated static func pruneOldPacks(id: String, keep: String, in d: URL) -> Int {
        let all = corePacks(of: id, in: d)
        let want = d.appendingPathComponent(keep)
        var keepURL: URL? = nil
        if FileManager.default.fileExists(atPath: want.path) { keepURL = want }
        else {
            let mtime = { (u: URL) in (try? u.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast }
            keepURL = all.max { mtime($0) < mtime($1) }
        }
        var n = 0
        for u in all where u.lastPathComponent != keepURL?.lastPathComponent {
            if (try? FileManager.default.removeItem(at: u)) != nil { n += 1 }
        }
        // 下到一半、又换了新包的半截文件(<包名>.part):对不上现在这一版的删掉
        for name in (try? FileManager.default.contentsOfDirectory(atPath: d.path)) ?? []
        where name.hasPrefix("\(id).") && name.hasSuffix(".json.part") && name != keep + ".part" {
            if (try? FileManager.default.removeItem(at: d.appendingPathComponent(name))) != nil { n += 1 }
        }
        return n
    }

    /// 书目里各书都清一遍旧包(拉到新书目后顺手做,清掉此前积下的)。
    func pruneAllOldPacks() {
        guard let books = manifest?.books else { return }
        let d = dir
        let list = books.map { ($0.id, $0.file) }
        Task.detached(priority: .utility) {
            var n = 0
            for (id, file) in list { n += Self.pruneOldPacks(id: id, keep: file, in: d) }
            if n > 0 { NSLog("DESKPACKS 清掉旧版内容包 %d 份", n); await MainActor.run { self.packGen += 1 } }
        }
    }

    /// 内存里那份是「上一版」(书目已换新包、新包还没下好)时,记下它是替哪个版本顶着的——免得每次要包都把旧包重读一遍。
    @ObservationIgnored private var staleFor: [String: String] = [:]
    /// 正在后台补下新包的书(不进 progress:界面上不显示,也不与用户点的下载抢)。
    @ObservationIgnored private var refreshingPacks: Set<String> = []

    /// 放上书桌(已在书桌上不动)。
    func putOnShelf(_ id: String) {
        guard !shelf.contains(id) else { return }
        shelf.append(id); UserDefaults.standard.set(shelf, forKey: "desk.shelf")
    }

    /// 加到书桌:下载这本书的内容包(已有就不再下)。书包已在本机,直接放上去。
    /// 同一本书重复点不叠任务(走查 U-12);下载带进度、可取消。
    func add(_ b: BookInfo) async {
        if b.isDeskbook { putOnShelf(b.id); return }
        if let t = tasks[b.id] { await t.value; return }
        failed.remove(b.id); failedWhy[b.id] = nil
        if isDownloaded(b) { shelve(b); return }
        progress[b.id] = 0
        let t = Task { [weak self] in await self?.fetchPack(b) ?? () }
        tasks[b.id] = t
        await t.value
        guard tasks[b.id] == t else { return }       // 这期间取消过、又点了一次:那一轮的状态归那一轮管
        tasks[b.id] = nil
        progress[b.id] = nil
    }

    /// 取消正在下的这一本:任务停掉,半截文件删掉,状态清干净,界面回到「放上书桌」,
    /// 不留「没下下来」的红字、也不自己再弹什么出来(不回退走查 U-5)。
    func cancel(_ id: String) {
        tasks[id]?.cancel()
        tasks[id] = nil
        progress[id] = nil
        failed.remove(id); failedWhy[id] = nil
    }

    /// 真正去下一份核心包:写进自己的半截文件(`<包名>.part`),带进度、可取消、断了下次接着下。
    /// 分母取响应里的长度,服务器不报就用清单里的 bytes。核得开才写进书包目录(坏包不落盘)。
    private func fetchPack(_ b: BookInfo) async {
        let part = dir.appendingPathComponent(b.file + ".part")
        do {
            let dl = RangeDownloader(url: Self.base.appendingPathComponent(b.file), file: part, expected: Int64(b.bytes), timeout: 60)
            try await dl.run { p in Task { @MainActor in if self.progress[b.id] != nil { self.progress[b.id] = p } } }
            try Task.checkCancellation()
            // 核包、落盘、清旧包在后台线程做(走查 P-11:几 MB 到二十几 MB 的包,此前在主线程上整本解一遍)
            let d = dir, file = b.file, id = b.id
            try await Task.detached(priority: .userInitiated) {
                let data = try Data(contentsOf: part)
                _ = try JSONDecoder().decode(BookPack.self, from: data)   // 坏包不落盘
                try data.write(to: d.appendingPathComponent(file), options: .atomic)
                try? FileManager.default.removeItem(at: part)
                Self.pruneOldPacks(id: id, keep: file, in: d)
            }.value
            try Task.checkCancellation()
            packGen += 1
        } catch is CancellationError {
            try? FileManager.default.removeItem(at: part)      // 取消:半截文件不留
            return
        } catch {
            if (error as? URLError)?.code == .cancelled { try? FileManager.default.removeItem(at: part); return }
            // 断了 / 坏包:半截文件留着,「重试」时接着下(坏包那一份下次会被服务器整份重发)
            failed.insert(b.id)
            failedWhy[b.id] = Self.why(error)
            return
        }
        shelve(b)
    }

    /// 下载失败的一句话:断网 / 超时分开说,别的照旧「没下下来」。
    nonisolated static func why(_ error: Error) -> String {
        if let d = error as? DeskbookError { return d.errorDescription ?? "没下下来" }
        guard let e = error as? URLError else { return "没下下来" }
        switch e.code {
        case .notConnectedToInternet, .networkConnectionLost, .cannotConnectToHost, .cannotFindHost, .dnsLookupFailed: return "网络断了"
        case .timedOut: return "网慢，超时了"
        default: return "没下下来"
        }
    }

    /// 包已在本机:放上书桌,顺手把白话、读法、组包拉下来。
    private func shelve(_ b: BookInfo) {
        if !shelf.contains(b.id) { shelf.append(b.id); UserDefaults.standard.set(shelf, forKey: "desk.shelf") }
        Task { await BaihuaStore.shared.prefetch(b) }     // 白话深读包随书拉;没拉到不碍事,第一次打开时再补
        Task { await StudyStore.ensure(b) }               // 读法包同理(清单有 study 才拉)
        Task { await BaseStore.shared.ensure(b) }         // 组包同理(清单有 base 才拉;一组一份,几本书共用)
    }

    /// 从书桌收起:只是拿走,进度与内容包都留着。
    func remove(_ id: String) {
        shelf.removeAll { $0 == id }
        UserDefaults.standard.set(shelf, forKey: "desk.shelf")
    }

    /// 读一本书的内容包。最近用过的几本留在内存里(阅读页、书首页来回切不必重读),多了就放掉最早的——
    /// 此前读过的都留着,统计把书目里每本下过的书都读一遍,几十本书就几百 MB。
    func pack(_ b: BookInfo) -> BookPack? {
        if b.isDeskbook { return DeskbookStore.shared.pack(b.id) }
        if let p = packs[b.id], p.version == b.version || staleFor[b.id] == b.version { touchPack(b.id); return p }
        guard let p = readPack(b) else { return nil }
        packs[b.id] = p
        touchPack(b.id)
        return p
    }

    /// 内存缓存里已有的那份(不读盘、不动缓存次序)。
    func cachedPack(_ b: BookInfo) -> BookPack? {
        guard !b.isDeskbook, let p = packs[b.id], p.version == b.version || staleFor[b.id] == b.version else { return nil }
        return p
    }

    /// 这本书本机那份核心包的文件(同 readPack 的找法:清单上那份 → 随 App 带的 → 顶着用的上一版),不读、不起补下。
    /// 给后台一本一本读包用(查书桌上的书,走查 P-5)。
    func packFile(_ b: BookInfo) -> URL? {
        guard !b.isDeskbook else { return nil }
        let want = dir.appendingPathComponent(b.file)
        if FileManager.default.fileExists(atPath: want.path) { return want }
        return bundledFile(b) ?? anyPack(b, in: dir) ?? anyPack(b, in: Self.bundled)
    }

    @ObservationIgnored private var packOrder: [String] = []
    private func touchPack(_ id: String) {
        packOrder.removeAll { $0 == id }
        packOrder.append(id)
        while packOrder.count > Self.packCacheSize { packs[packOrder.removeFirst()] = nil }
    }
    static let packCacheSize = 6

    /// 只为算一次摘要读包:内存里有就用,没有就读来用完即弃(不进缓存)。
    func peekPack(_ b: BookInfo) -> BookPack? {
        if b.isDeskbook { return DeskbookStore.shared.peekPack(b.id) }
        if let p = packs[b.id], p.version == b.version || staleFor[b.id] == b.version { return p }
        return readPack(b)
    }

    #if DEBUG
    /// 调试(DESK_PACKS_ALL=1):照改之前的做法把书目里每本下过的书都读进内存,量「改之前」的内存。
    func debugHoldAllPacks() -> Int {
        var n = 0
        for b in allBooks { if let p = readPack(b) { debugHeld.append(p); n += 1 } }
        return n
    }
    @ObservationIgnored private var debugHeld: [BookPack] = []
    #endif

    private func readPack(_ b: BookInfo) -> BookPack? {
        // 清单上的那份:下载过的 → 随 App 带的 → 上一版(清单换了新包而新包还没下:先用旧的,后台补下)。
        // 上一版先找本机下载过的,再找随 App 带的——随 App 带的六本从没单独下载过,书目一换新包,本机没有旧文件可退,
        // 此前就读不出包、点开是一屏空白(2026-11-26 走查发现)。
        let want = dir.appendingPathComponent(b.file)
        var url: URL? = FileManager.default.fileExists(atPath: want.path) ? want : bundledFile(b)
        staleFor[b.id] = nil
        if url == nil {
            url = anyPack(b, in: dir) ?? anyPack(b, in: Self.bundled)
            if url != nil {
                staleFor[b.id] = b.version
                if tasks[b.id] == nil, !refreshingPacks.contains(b.id) { Task { await self.refreshPack(b) } }
            }
        }
        #if DEBUG
        let t0 = Date()
        #endif
        guard let url, let d = try? Data(contentsOf: url), let p = try? JSONDecoder().decode(BookPack.self, from: d) else { staleFor[b.id] = nil; return nil }
        #if DEBUG
        if Stats.perf { NSLog("DESKPERF 解包 %@ %.1f ms(%d KB)", b.id, Date().timeIntervalSince(t0) * 1000, d.count / 1024) }
        #endif
        return p
    }

    /// 后台补下清单上的新包(下好才换,换完重读)。
    private func refreshPack(_ b: BookInfo) async {
        guard tasks[b.id] == nil, !refreshingPacks.contains(b.id) else { return }
        refreshingPacks.insert(b.id)
        defer { refreshingPacks.remove(b.id) }
        guard let (data, resp) = try? await Self.packSession.data(from: Self.base.appendingPathComponent(b.file)),
              (resp as? HTTPURLResponse)?.statusCode == 200 else { return }
        // 核包、落盘、清旧包在后台线程做(走查 P-11)
        let d = dir, file = b.file, id = b.id
        let ok = await Task.detached(priority: .utility) { () -> Bool in
            guard (try? JSONDecoder().decode(BookPack.self, from: data)) != nil,
                  (try? data.write(to: d.appendingPathComponent(file), options: .atomic)) != nil else { return false }
            Self.pruneOldPacks(id: id, keep: file, in: d)
            return true
        }.value
        guard ok else { return }
        staleFor[b.id] = nil
        packs[b.id] = nil
        packGen += 1
        PackSummaries.shared.forget(b.id)      // 摘要此前是按旧包算的(见 PackSummaries.staleFor)
    }
}

/// 续读位置:书 → 章(书内序号)、段(0 起)。M0 先存本机;M3 接云同步(与网站的 readPos 同坐标)。
struct ReadPos: Codable, Equatable {
    var ch: Int
    var seg: Int
    var at: Date
}

@MainActor
@Observable
final class ProgressStore {
    static let shared = ProgressStore()
    private(set) var pos: [String: ReadPos] = [:]
    /// 本机改过、还没推上云的书(见 SyncEngine)。
    @ObservationIgnored private(set) var dirty = DirtySet()

    init() {
        if let d = UserDefaults.standard.data(forKey: "desk.readPos"), let p = try? JSONDecoder().decode([String: ReadPos].self, from: d) { pos = p }
        if let d = UserDefaults.standard.data(forKey: "desk.readPos.dirty"), let x = try? JSONDecoder().decode(DirtySet.self, from: d) { dirty = x }
    }

    func set(_ book: String, ch: Int, seg: Int) {
        let next = ReadPos(ch: ch, seg: seg, at: Date())
        if let old = pos[book], old.ch == ch, old.seg == seg { return }
        pos[book] = next
        dirty.mark(book)
        save()   // 每次翻页立即落盘
        SyncEngine.shared.localMoved(book, ch: ch, seg: seg)
        SyncEngine.shared.noteChange()
    }

    /// 云端来的位置(本机这本书还没有位置时直接用;有位置时只提示、不在这里改)。不算本机改动。
    func adoptRemote(_ book: String, ch: Int, seg: Int, at: Date) {
        pos[book] = ReadPos(ch: ch, seg: seg, at: at)
        save()
    }

    /// 删书时连记录一起删:只清本机这本书的位置(云端那条留着;书不在,同步时找不到就不管)。
    func forget(_ book: String) { pos[book] = nil; save() }

    /// 换账号时选了「不并入」:本机各书的位置清掉,登录后从云端取。
    func resetAll() { pos = [:]; dirty.removeAll(); save() }

    func markAllDirty(_ books: some Sequence<String>) { for b in books where pos[b] != nil { dirty.mark(b) }; save() }
    func clearDirty(_ snap: [String: Int]) { dirty.clear(snap); save() }

    private func save() {
        if let d = try? JSONEncoder().encode(pos) { UserDefaults.standard.set(d, forKey: "desk.readPos") }
        if let d = try? JSONEncoder().encode(dirty) { UserDefaults.standard.set(d, forKey: "desk.readPos.dirty") }
    }
}
