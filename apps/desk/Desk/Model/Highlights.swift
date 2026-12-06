import Foundation
import Observation
import SwiftUI
import UIKit

/// 一条划线(批注挂在划线上)。只落在一段、一层之内;跨段或跨层的选区拆成几条。
/// 坐标两套都存:观象站内的 corpus / slug / ch(与网站同一套,日后云同步与网站显示用),书桌里的 book / no(跳转用)。
/// start / end 是在该段该层文字里的偏移,按 Swift `String` 的字符数算,不含爻题、条号等前缀;
/// text 存被划的原字——原文日后订正改了字,靠它重新定位。
struct Highlight: Codable, Identifiable, Hashable {
    var id: String
    var book: String
    var corpus: String
    var slug: String
    var ch: Int
    var no: Int
    var layer: String        // "o" 原文 · "t" 译文 · "b" 白话(白话深读以后才有)
    var seg: Int
    var start: Int
    var end: Int
    var text: String
    var color: Int           // 0…3
    var note: String?
    var at: Date
    var deleted: Bool = false   // 墓碑:删除不真删,留给云同步合并

    var hasNote: Bool { !(note ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    /// 白话里的划线:章级白话的层是 "b",细粒度白话(一首 / 一条一篇)是 "b:<篇键>"。
    var isBaihua: Bool { layer == "b" || layer.hasPrefix("b:") }
    var baihuaSub: String? { layer.hasPrefix("b:") ? String(layer.dropFirst(2)) : nil }
}

/// 划线里的一段:在第几段、哪一层、从第几个字到第几个字(字符数)、是哪几个字。
struct HLPiece: Hashable {
    var seg: Int
    var layer: String
    var start: Int
    var end: Int
    var text: String
}

/// 划线记录:Application Support/highlights.json,每次改动立即落盘。
@MainActor
@Observable
final class HighlightStore {
    static let shared = HighlightStore()
    private(set) var items: [Highlight] = []
    /// 每改一次加一;阅读页据此把划线重新画到已排好的章上。
    private(set) var version = 0

    private let file: URL
    nonisolated static var defaultFile: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d.appendingPathComponent("highlights.json")
    }

    private static let encoder: JSONEncoder = {
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; e.outputFormatting = [.sortedKeys]; return e
    }()
    private static let decoder: JSONDecoder = { let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d }()

    /// 本机改过、还没推上云的记录 id(见 SyncEngine)。
    @ObservationIgnored private(set) var dirty = DirtySet()

    /// 文件在、却一时读不出(见 RecordFile):先不写盘、不参与同步,等读得出再把这段时间的改动并进去。
    @ObservationIgnored private(set) var held = false

    init(file: URL = HighlightStore.defaultFile) {
        self.file = file
        switch RecordFile.read(file) {
        case .missing: break
        case .data(let d): adopt(d, merging: false)
        case .failed: held = true
        }
    }

    private struct FileV1: Codable { var v = 1; var items: [Highlight]; var dirty: DirtySet? }
    /// 救坏文件用:逐条解。
    private struct LooseV1: Decodable { var items: [Lossy<Highlight>]?; var dirty: DirtySet? }

    /// 吃进盘上的一份。解不开:改名留底,逐条救回能救的,马上写一份好的。
    /// merging = 内存里已有「读不出期间」记下的改动:按 id 并,同一条取 at 新的。
    private func adopt(_ d: Data, merging: Bool) {
        var disk: [Highlight] = []
        var diskDirty = DirtySet()
        var repaired = false
        if let f = try? Self.decoder.decode(FileV1.self, from: d) { disk = f.items; diskDirty = f.dirty ?? DirtySet() }
        else {
            RecordFile.quarantine(file)
            if let f = try? Self.decoder.decode(LooseV1.self, from: d) { disk = (f.items ?? []).compactMap(\.value); diskDirty = f.dirty ?? DirtySet() }
            repaired = true
        }
        if merging {
            var byId: [String: Int] = [:]
            for (i, h) in disk.enumerated() { byId[h.id] = i }
            for h in items {
                if let i = byId[h.id] { if h.at >= disk[i].at { disk[i] = h } }
                else { disk.append(h); byId[h.id] = disk.count - 1 }
            }
            for k in dirty.keys { diskDirty.mark(k) }
        }
        items = disk
        dirty = diskDirty
        if repaired || merging { write() }
    }

    /// 读不出过:再读一次,读到了就并进来。每次要写盘、要同步前调。
    func retryHeld() {
        guard held else { return }
        switch RecordFile.read(file) {
        case .failed: return
        case .missing: held = false
        case .data(let d): held = false; adopt(d, merging: true); version += 1
        }
    }

    /// 一口气改很多条(删书连记录一起删、书包换版式搬章号):中间不写盘,做完写一次(走查 P-14:此前逐条整份重写,
    /// 3000 条划线时一次约 10 毫秒,一本书几百条就是好几秒)。
    @ObservationIgnored private var batching = 0
    @ObservationIgnored private var batchIDs: [String] = []
    #if DEBUG
    /// 写盘次数(单测核「批量只写一次」用)
    @ObservationIgnored private(set) var writes = 0
    #endif
    func batch(_ body: () -> Void) {
        batching += 1
        body()
        batching -= 1
        guard batching == 0 else { return }
        let ids = batchIDs
        batchIDs = []
        if !ids.isEmpty { save(changed: ids) }
    }

    private func save(changed ids: [String] = []) {
        if batching > 0 { batchIDs += ids; return }
        version += 1
        for i in ids { dirty.mark(i) }
        write()
        if !ids.isEmpty { SyncEngine.shared.noteChange() }
    }

    private func write() {
        retryHeld()
        guard !held else { return }
        #if DEBUG
        writes += 1
        #endif
        if let d = try? Self.encoder.encode(FileV1(items: items, dirty: dirty)) { try? d.write(to: file, options: .atomic) }
    }

    // MARK: 云同步

    /// 推上去的形状(与服务端 highlights 键一致):活的记录全字段,删了的只给墓碑。
    func wire(_ id: String) -> [String: Any]? {
        guard let h = items.first(where: { $0.id == id }) else { return nil }
        if h.deleted { return ["deleted": true, "at": API.iso(h.at)] }
        var d: [String: Any] = ["book": h.book, "corpus": h.corpus, "slug": h.slug, "ch": h.ch, "no": h.no, "layer": h.layer,
                                "seg": h.seg, "start": h.start, "end": h.end, "text": h.text, "color": h.color, "at": API.iso(h.at)]
        if let n = h.note { d["note"] = n }
        return d
    }

    func markAllDirty() { for h in items { dirty.mark(h.id) }; write() }
    func clearDirty(_ snap: [String: Int]) { dirty.clear(snap); write() }

    /// 吃进云端来的整张表:逐条比 at,云端新的覆盖本机(含墓碑);本机没有的活记录加进来。改了就重绘。
    func applyRemote(_ map: [String: Any]) { applyRemote(parsed: Self.parseRemote(map)) }

    /// 云端来的一条(已解好):字段解析与日期换算放在后台做(走查 P-8:每轮同步整表回传,此前几千条都在主线程上逐条解日期)。
    struct Remote { var id: String; var at: Date; var deleted: Bool; var h: Highlight? }
    nonisolated static func parseRemote(_ map: [String: Any]) -> [Remote] {
        map.compactMap { id, raw in
            guard let r = raw as? [String: Any], let at = API.date(r["at"]) else { return nil }
            let del = r["deleted"] as? Bool == true
            return Remote(id: id, at: at, deleted: del, h: del ? nil : parse(id, r, at))
        }
    }

    func applyRemote(parsed: [Remote]) {
        retryHeld()
        guard !held else { return }       // 本机那份还没读出来:云端的先不并(下一轮同步还会带回来)
        var changed = false
        var index: [String: Int] = [:]
        for (i, h) in items.enumerated() { index[h.id] = i }
        for x in parsed {
            if let i = index[x.id] {
                guard x.at > items[i].at else { continue }
                if x.deleted {
                    items[i].deleted = true; items[i].note = nil; items[i].at = x.at
                } else if let h = x.h { items[i] = h } else { continue }
                changed = true
            } else if !x.deleted, let h = x.h {
                items.append(h); index[x.id] = items.count - 1; changed = true
            }
        }
        if changed { version += 1; write() }
    }

    nonisolated private static func parse(_ id: String, _ r: [String: Any], _ at: Date) -> Highlight? {
        func int(_ k: String) -> Int? { (r[k] as? NSNumber)?.intValue }
        guard let book = r["book"] as? String, let corpus = r["corpus"] as? String, let slug = r["slug"] as? String,
              let ch = int("ch"), let no = int("no"), let layer = r["layer"] as? String, let seg = int("seg"),
              let start = int("start"), let end = int("end"), let text = r["text"] as? String else { return nil }
        return Highlight(id: id, book: book, corpus: corpus, slug: slug, ch: ch, no: no, layer: layer, seg: seg, start: start, end: end,
                         text: text, color: int("color") ?? 0, note: r["note"] as? String, at: at)
    }

    func get(_ id: String) -> Highlight? { items.first { $0.id == id && !$0.deleted } }

    /// 这本书的(活的)划线,按章、段、层、起点排好。
    func alive(book: String) -> [Highlight] {
        items.filter { $0.book == book && !$0.deleted }
            .sorted { ($0.no, $0.seg, $0.layer, $0.start) < ($1.no, $1.seg, $1.layer, $1.start) }
    }

    func inChapter(book: String, no: Int) -> [Highlight] {
        items.filter { $0.book == book && $0.no == no && !$0.deleted }
    }

    @discardableResult
    func add(book: String, chapter: Chapter, pieces: [HLPiece], color: Int, note: String? = nil) -> [Highlight] {
        let now = Date()
        let made = pieces.enumerated().map { k, p in
            Highlight(id: UUID().uuidString, book: book, corpus: chapter.src.corpus, slug: chapter.src.slug, ch: chapter.src.ch, no: chapter.no,
                      layer: p.layer, seg: p.seg, start: p.start, end: p.end, text: p.text, color: color,
                      note: k == pieces.count - 1 ? note : nil, at: now)
        }
        items.append(contentsOf: made)
        save(changed: made.map(\.id))
        return made
    }

    func setColor(_ id: String, _ c: Int) { edit(id) { $0.color = c } }
    func setNote(_ id: String, _ n: String?) {
        let t = n?.trimmingCharacters(in: .whitespacesAndNewlines)
        edit(id) { $0.note = (t ?? "").isEmpty ? nil : t }
    }
    func delete(_ id: String) { edit(id) { $0.deleted = true; $0.note = nil } }

    /// 刚删掉、还能撤销的那一条(删之前的样子)。走查 U-4:划线连同批注一滑就删,此前不能撤销。
    private(set) var lastDeleted: Highlight?
    /// 用户手删一条(记录页左滑、划线面板的删除钮):删,并留几秒「撤销」。
    func deleteUndoably(_ id: String) {
        guard let h = get(id) else { return }
        delete(id)
        lastDeleted = h
    }
    /// 撤销刚才那次删除:原样复活(批注、颜色都回来),记新时间——同步时比墓碑新,别的设备也跟着复活。
    func undoDelete() {
        guard let h = lastDeleted else { return }
        lastDeleted = nil
        edit(h.id) { $0.deleted = false; $0.note = h.note; $0.color = h.color }
    }
    /// 撤销条到时收起(只收自己那一条,期间又删了别的不受影响)。
    func dismissUndo(_ id: String) { if lastDeleted?.id == id { lastDeleted = nil } }
    /// 书包换了版式、章号挪位:划线搬到新章号(记新时间,同步时新者胜)。
    func relocate(_ id: String, ch: Int, no: Int) { edit(id) { $0.ch = ch; $0.no = no } }

    private func edit(_ id: String, _ f: (inout Highlight) -> Void) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        f(&items[i])
        items[i].at = Date()
        save(changed: [id])
    }

    /// 换账号时选了「不并入」:本机的划线连同墓碑全部清掉(不推云,另一个账号的云端不受影响)。
    func resetAll() {
        held = false                      // 用户要清空:盘上那份不再并回来
        items = []
        dirty.removeAll()
        version += 1
        write()
    }

    #if DEBUG
    /// 调试入口用:按固定 id 写入(重复启动不累积)。
    func upsertDemo(_ h: Highlight) {
        guard !items.contains(where: { $0.id == h.id }) else { return }   // 已有(含删过的墓碑)就不再动,免得重启后盖掉别处的删除
        items.append(h)
        save(changed: [h.id])
    }
    #endif
}

/// 划线四色:浅色 / 深色各一套,柔和的底色;mark 是批注小圆点等需要显一点的地方用的实色。
enum HLColor {
    static let names = ["黄", "绿", "蓝", "红"]
    private static let fills: [(String, String)] = [("#F6E2A0", "#5A4C25"), ("#D3E8C8", "#2F4630"), ("#D0E1F3", "#2B3E55"), ("#F3D2D0", "#553032")]
    private static let marks: [(String, String)] = [("#C99A1E", "#E2C060"), ("#5C9650", "#8FC583"), ("#4C7DB4", "#86B0DE"), ("#C25B5E", "#E79296")]

    static func fill(_ i: Int) -> UIColor { let p = fills[clamp(i)]; return .pair(p.0, p.1) }
    static func mark(_ i: Int) -> UIColor { let p = marks[clamp(i)]; return .pair(p.0, p.1) }
    static func fillColor(_ i: Int) -> Color { Color(fill(i)) }
    static func markColor(_ i: Int) -> Color { Color(mark(i)) }
    private static func clamp(_ i: Int) -> Int { min(max(i, 0), 3) }

    /// 菜单里用的小色点(UIMenu 的图标要实图)。
    static func dot(_ i: Int) -> UIImage {
        let side: CGFloat = 22
        let img = UIGraphicsImageRenderer(size: CGSize(width: side, height: side)).image { _ in
            let r = CGRect(x: 2, y: 2, width: side - 4, height: side - 4)
            mark(i).resolvedColor(with: UITraitCollection.current).setFill()
            UIBezierPath(ovalIn: r).fill()
        }
        return img.withRenderingMode(.alwaysOriginal)
    }
}

extension String {
    /// UTF-16 偏移 → 字符数(划线的 start / end 按字符数存)。
    func charOffset(utf16 u: Int) -> Int {
        let i = String.Index(utf16Offset: min(max(u, 0), utf16.count), in: self)
        return distance(from: startIndex, to: i)
    }
    /// 字符数 → UTF-16 偏移。
    func utf16Offset(char c: Int) -> Int {
        (index(startIndex, offsetBy: max(c, 0), limitedBy: endIndex) ?? endIndex).utf16Offset(in: self)
    }
    /// 第 a…b 个字(字符数)。
    func chars(_ a: Int, _ b: Int) -> String? {
        guard a >= 0, b >= a, let i = index(startIndex, offsetBy: a, limitedBy: endIndex), let j = index(startIndex, offsetBy: b, limitedBy: endIndex) else { return nil }
        return String(self[i..<j])
    }
}

extension Chapter {
    /// 某段某层的文字("o" 原文 · "t" 译文)。
    func text(seg: Int, layer: String) -> String? {
        guard segs.indices.contains(seg) else { return nil }
        switch layer {
        case "o": return segs[seg].o
        case "t": return segs[seg].t
        default: return nil
        }
    }

    /// 划线在这一章里还对不对得上:先按存下的偏移核字,不对就按存下的字重新找(找第一处)。找不到返回 nil(「原文已改」)。
    func locate(_ h: Highlight) -> (start: Int, end: Int)? {
        guard let s = text(seg: h.seg, layer: h.layer) else { return nil }
        if s.chars(h.start, h.end) == h.text { return (h.start, h.end) }
        guard !h.text.isEmpty, let r = s.range(of: h.text) else { return nil }
        let a = s.distance(from: s.startIndex, to: r.lowerBound)
        return (a, a + h.text.count)
    }
}
