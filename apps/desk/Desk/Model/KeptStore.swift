import Foundation
import Observation

/// 网站与观象 App 上的收藏(corpusMarks、卦的书签 bookmarks)与批注(corpusNotes)。书桌只看、不改、也不往上推;
/// 登录后从云端取,逐条按时刻新者胜(删除是墓碑)。划线两边本就是同一份(HighlightStore),不在这里。
@MainActor
@Observable
final class KeptStore {
    static let shared = KeptStore()
    nonisolated static let wireKeys = ["corpusMarks", "corpusNotes", "bookmarks"]

    struct Rec: Codable, Equatable {
        var at: Date
        var deleted = false
        var note = false
        var corpus = "", slug = "", ch = 0
        var seg: Int? = nil
        var text = "", snippet = ""
    }
    private(set) var recs: [String: Rec] = [:]
    /// 文件在、却一时读不出(护栏同 RecordFile):先不并云端,同步游标也不前进。
    @ObservationIgnored private(set) var held = false
    private let file: URL

    init(file: URL? = nil) {
        self.file = file ?? ReadDaysStore.defaultFile.deletingLastPathComponent().appendingPathComponent("webKept.json")
        load()
    }

    private func load() {
        switch RecordFile.read(file) {
        case .missing: held = false
        case .failed: held = true
        case .data(let d):
            held = false
            let dec = JSONDecoder(); dec.dateDecodingStrategy = .iso8601
            if let r = try? dec.decode([String: Rec].self, from: d) { recs = r } else { RecordFile.quarantine(file) }
        }
    }

    var items: [(id: String, rec: Rec)] { recs.filter { !$0.value.deleted }.map { ($0.key, $0.value) } }

    /// 一张云端的表 → 本机的键(带上是哪张表)与记录。
    nonisolated static func parseRemote(_ name: String, _ map: [String: Any]) -> [(key: String, rec: Rec)] {
        map.compactMap { k, raw in
            guard let r = raw as? [String: Any], let at = API.date(r["at"]) else { return nil }
            let key = "\(name)/\(k)"
            if r["deleted"] as? Bool == true { return (key, Rec(at: at, deleted: true)) }
            if name == "bookmarks" { return Int(k).map { (key, Rec(at: at, corpus: "yijing", slug: "hexagrams", ch: $0)) } }
            guard let c = r["corpus"] as? String, let s = r["slug"] as? String, let ch = (r["ch"] as? NSNumber)?.intValue ?? (r["ch"] as? String).flatMap({ Int($0) }) else { return nil }
            return (key, Rec(at: at, note: name == "corpusNotes", corpus: c, slug: s, ch: ch, seg: (r["i"] as? NSNumber)?.intValue,
                             text: r["text"] as? String ?? "", snippet: r["snippet"] as? String ?? ""))
        }
    }

    func applyRemote(parsed: [(key: String, rec: Rec)]) {
        if held { load() }
        guard !held else { return }
        var next = recs
        for (k, x) in parsed { if let cur = next[k], cur.at >= x.at { continue }; next[k] = x }
        if next != recs { recs = next; save() }
    }

    /// 换了账号登录:清掉,由云端那一份补上(这里没有本机自己记的东西,清了不丢)。
    func resetAll() { held = false; recs = [:]; save() }

    private func save() {
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601
        if let d = try? e.encode(recs) { try? d.write(to: file, options: .atomic) }
    }
}
