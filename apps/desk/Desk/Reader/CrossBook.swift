import SwiftUI

/// 跨书落点(规格 docs/desk-reading-spec.md §5.1 K):一处指到另一本书时,那本书叫什么、在不在本机、那一段原文是什么。
/// 「在本机」= 内容包下载过、随 App 带,或是本机的书包(不必在书桌上);不在本机的只知道书名(清单里没有章题)。
@MainActor
enum CrossBook {
    static func info(_ id: String) -> BookInfo? { Library.shared.book(id) }
    /// 那本书的内容包在不在本机。
    static func isLocal(_ id: String) -> Bool { info(id).map { Library.shared.isDownloaded($0) } ?? false }
    /// 那本书的内容包(不在本机返回 nil,不联网)。
    static func pack(_ id: String) -> BookPack? {
        guard let b = info(id), Library.shared.isDownloaded(b) else { return nil }
        return Library.shared.pack(b)
    }
    /// 书名(带书名号);清单里没有的书用 id。
    static func bookTitle(_ id: String) -> String { "《" + (info(id)?.title ?? id) + "》" }

    /// 诗题:落点那一段往前最近的诗题段(kind == title,诗经、唐诗),去掉书名号;落点自己就是诗题段的取它自己。
    static func poemTitle(_ pack: BookPack, _ l: StudyPack.Loc) -> String? {
        guard let c = pack.chapter(l.ch) else { return nil }
        let seg = min(l.seg ?? 0, c.segs.count - 1)
        guard seg >= 0 else { return nil }
        for i in stride(from: seg, through: 0, by: -1) where c.segs[i].kind == "title" {
            let t = c.segs[i].o.trimmingCharacters(in: CharacterSet(charactersIn: "《》 "))
            return t.isEmpty ? nil : t
        }
        return nil
    }

    /// 章题与诗题:「商颂 · 玄鸟」「学而第一」;包不在本机返回 nil。
    static func place(_ l: StudyPack.Loc) -> String? {
        guard let id = l.book, let b = info(id), let p = pack(id) else { return nil }
        if untitledSingle(p) { return poemTitle(p, l) }      // 一篇无题的书(大学、中庸):只写书名,不出「第一篇」
        let name = StudyPlace.name(b, p, ch: l.ch)
        if let t = poemTitle(p, l), t != name { return name + " · " + t }
        return name
    }
    /// 最窄处的名字:诗题,没有就章名;包不在本机用书名。
    static func shortPlace(_ l: StudyPack.Loc) -> String {
        guard let id = l.book else { return "" }
        guard let b = info(id), let p = pack(id) else { return bookTitle(id) }
        if untitledSingle(p) { return poemTitle(p, l) ?? bookTitle(id) }
        return poemTitle(p, l) ?? StudyPlace.name(b, p, ch: l.ch)
    }
    /// 全书只一章且这章没有题(大学、中庸):章名「第一篇」说不出什么,用书名。
    static func untitledSingle(_ p: BookPack) -> Bool {
        p.chapters.count == 1 && p.chapters[0].title.trimmingCharacters(in: .whitespaces).isEmpty
    }
    /// 预览条上方那一行:「《诗经》· 商颂 · 玄鸟」;包不在本机只出书名。
    static func line(_ l: StudyPack.Loc) -> String {
        guard let id = l.book else { return "" }
        return bookTitle(id) + (place(l).map { " · " + $0 } ?? "")
    }
    /// 那一段原文(包不在本机返回 nil)。
    static func text(_ l: StudyPack.Loc) -> String? {
        guard let id = l.book, let p = pack(id), let c = p.chapter(l.ch) else { return nil }
        return c.text(seg: l.seg ?? 0, layer: "o")
    }
}

/// 从别的书跳进来的这一本:「回到《大学》」回哪本书(规格 §5.1 K「去那里」)。
/// 只记一层:从 A 去 B,B 记着 A;在 B 里再跨书去 C,C 记着 B(各自的阅读页叠在原书上面,退出即回到下面那本的原处)。
/// 翻页、跳章、顺着读都不清它;只有点了它或退出这本书才算走完。
struct CrossOrigin: Equatable {
    var book: String
    var title: String
    /// 页脚那颗钮的字另给(从白话深读跳来看原文:「回到白话」)。
    var custom: String? = nil
    var label: String { custom ?? "回到《\(title)》" }
}

extension UIColor {
    /// 与另一种颜色按比例混(t = 另一种所占的份额);深浅两种外观各自解析后再混。
    func mixed(with other: UIColor, _ t: CGFloat) -> UIColor {
        UIColor { tc in
            var r1: CGFloat = 0, g1: CGFloat = 0, b1: CGFloat = 0, a1: CGFloat = 0
            var r2: CGFloat = 0, g2: CGFloat = 0, b2: CGFloat = 0, a2: CGFloat = 0
            self.resolvedColor(with: tc).getRed(&r1, green: &g1, blue: &b1, alpha: &a1)
            other.resolvedColor(with: tc).getRed(&r2, green: &g2, blue: &b2, alpha: &a2)
            return UIColor(red: r1 + (r2 - r1) * t, green: g1 + (g2 - g1) * t, blue: b1 + (b2 - b1) * t, alpha: a1 + (a2 - a1) * t)
        }
    }
}
