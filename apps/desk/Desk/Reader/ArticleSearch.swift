import Foundation

/// 文章书(观书、文集)的书内全文搜索:典籍的 `BookSearch` 只找原文 / 译文分段,文章书的正文在各章文章块里,此前目录的搜索框只筛得到章名。
/// 规格 docs/books-interaction-polish.md §2.6。
struct ArticleHit: Identifiable, Hashable {
    var id: String { "\(no)|\(block)|\(offset)" }
    let no: Int          // 章号(0 = 全书总览)
    let block: Int       // 文章里第几块
    let offset: Int      // 命中在这一块里的字下标
    let before: String
    let match: String
    let after: String
}

extension BHBlock {
    /// 搜索用的这一块的字(去掉 ** 等记号)。配图、视频、代码、分隔、交互件不搜。
    var searchText: String? {
        let p = BHText.plain
        switch self {
        case .lead(let x), .p(let x), .h2(let x), .h3(let x), .pull(let x): return p(x)
        case .quote(let o, let tr): return [o, tr].compactMap { $0 }.map(p).joined(separator: " ")
        case .cite(let x, let by): return p(x) + (by.map { " " + p($0) } ?? "")
        case .callout(_, let label, let items): return ([label].compactMap { $0 } + items).map(p).joined(separator: " ")
        case .steps(let i), .list(_, let i), .refs(let i): return i.map(p).joined(separator: " ")
        case .ask(let q, let a): return p(q) + " " + p(a)
        case .outline(let n):
            func w(_ n: [BHNode]) -> [String] { n.flatMap { [p($0.x)] + w($0.children) } }
            return w(n).joined(separator: " ")
        default: return nil
        }
    }
}

enum ArticleSearch {
    /// 在一组文章里找 q(不分大小写),每处带前后各 `ctx` 个字;最多 `limit` 处。纯函数,单测直接喂块。
    static func find(_ q: String, in articles: [(no: Int, blocks: [BHBlock])], ctx: Int = 14, limit: Int = 200) -> [ArticleHit] {
        let q = q.trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty else { return [] }
        var out: [ArticleHit] = []
        for (no, blocks) in articles {
            for (bi, b) in blocks.enumerated() {
                guard let text = b.searchText, !text.isEmpty else { continue }
                var from = text.startIndex
                while from < text.endIndex, let r = text.range(of: q, options: [.caseInsensitive], range: from..<text.endIndex) {
                    let lo = text.index(r.lowerBound, offsetBy: -ctx, limitedBy: text.startIndex) ?? text.startIndex
                    let hi = text.index(r.upperBound, offsetBy: ctx, limitedBy: text.endIndex) ?? text.endIndex
                    out.append(ArticleHit(no: no, block: bi, offset: text.distance(from: text.startIndex, to: r.lowerBound),
                                          before: (lo > text.startIndex ? "…" : "") + String(text[lo..<r.lowerBound]),
                                          match: String(text[r]),
                                          after: String(text[r.upperBound..<hi]) + (hi < text.endIndex ? "…" : "")))
                    if out.count >= limit { return out }
                    from = r.upperBound
                }
            }
        }
        return out
    }

    /// 一本书包的全部文章(总览在前,再按章)。读本机包里的章文件;只给书包用(官方典籍没有文章书)。
    @MainActor static func articles(_ book: BookInfo, _ pack: BookPack) -> [(no: Int, blocks: [BHBlock])] {
        let nos = (pack.overview != nil ? [0] : []) + pack.chapters.map(\.no)
        return nos.compactMap { no in DeskbookStore.shared.article(book.id, no).map { (no, $0.blocks) } }
    }
}
