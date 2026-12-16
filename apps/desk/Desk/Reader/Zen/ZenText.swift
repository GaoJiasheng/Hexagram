import SwiftUI
import UIKit

// 沉浸阅读的原文:大字,注的词下画线(概念词朱色细实线、普通注淡点线),已有划线铺底色;
// 点词出那一条注(解说里那一条亮起来)、点划线出划线卡、点空白处收起 / 呼出工具条;长按选字可划线、批注、拷贝。
// 显示用的字串与段原文之间的换算在 ZenText 里(韵文断行插了 U+2028、几截之间插了换行)。

extension NSAttributedString.Key {
    /// 注:「段:注下标」。
    static let zenNote = NSAttributedString.Key("desk.zen.note")
    /// 划线:划线 id。
    static let zenHL = NSAttributedString.Key("desk.zen.hl")
}

/// 一条注在这一屏的身份。
struct ZenNoteRef: Hashable {
    var seg: Int
    var idx: Int
    var key: String { "\(seg):\(idx)" }
}

/// 这一屏原文的排法:显示字串与段原文偏移的换算、各条注落在哪、各条划线落在哪。
@MainActor
struct ZenText {
    struct Span {
        var seg: Int
        /// 这一截在段原文里的范围(utf16)
        var range: NSRange
        /// 这一截在显示字串里从哪起
        var start: Int
        /// 断行插在这一截里的位置(截内 utf16,插在这个位置之前)
        var breaks: [Int]
    }
    var string: String
    var spans: [Span]
    /// 各条注在显示字串里的范围(按出现先后)
    var notes: [(ref: ZenNoteRef, range: NSRange)]

    init(unit u: ZenUnit, chapter c: Chapter, verse: Bool) {
        var s = ""
        var spans: [Span] = []
        var notes: [(ZenNoteRef, NSRange)] = []
        var prevText = ""
        for (pi, p) in u.pieces.enumerated() {
            guard let seg = c.segs[safe: p.seg] else { continue }
            let o = seg.o as NSString
            var text = o.substring(with: p.range)
            // 切开的段:句首的空白不要(切在句末之后,下一句可能以空格起头)
            var lead = 0
            while lead < (text as NSString).length, let sc = UnicodeScalar((text as NSString).character(at: lead)), CharacterSet.whitespaces.contains(sc) { lead += 1 }
            if lead > 0 { text = (text as NSString).substring(from: lead) }
            let range = NSRange(location: p.range.location + lead, length: p.range.length - lead)
            let breaks = verse ? ChapterLayout.verseBreaks(text) : []
            var shown = text
            for b in breaks.reversed() { shown = (shown as NSString).replacingCharacters(in: NSRange(location: b, length: 0), with: "\u{2028}") }
            // 截与截之间:诗一截一行;文的上一截没在句末收住(王弼本「处众人之所恶，」这种碎段)就接着排,不另起一段
            if pi > 0 { s += (verse || ZenDeck.endsSentence(prevText)) ? "\n" : "" }
            prevText = text
            let start = (s as NSString).length
            s += shown
            let span = Span(seg: p.seg, range: range, start: start, breaks: breaks)
            spans.append(span)
            // 注:落在这一截里的(注的词在段里第一次出现处,与阅读页同一口径)
            for (j, n) in (seg.n ?? []).enumerated() {
                let r = o.range(of: n.k)
                guard r.location != NSNotFound, r.location >= range.location, NSMaxRange(r) <= NSMaxRange(range) else { continue }
                notes.append((ZenNoteRef(seg: p.seg, idx: j), Self.display(span, r)))
            }
        }
        string = s
        self.spans = spans
        self.notes = notes.sorted { $0.1.location < $1.1.location }
    }

    /// 段原文的一段范围 → 显示字串里的范围(同阅读页的 shift:起点算插在它前面的断行,终点算插在它之前的)。
    static func display(_ sp: Span, _ r: NSRange) -> NSRange {
        let a = r.location - sp.range.location, b = NSMaxRange(r) - sp.range.location
        let da = a + sp.breaks.filter { $0 <= a }.count
        let db = b + sp.breaks.filter { $0 < b }.count
        return NSRange(location: sp.start + da, length: max(0, db - da))
    }

    /// 显示字串里的一段选区 → 各段里的划线片(字符数偏移,原文层)。跨截的拆开;断行符、截间换行不算字。
    func pieces(_ sel: NSRange, chapter c: Chapter) -> [HLPiece] {
        var out: [HLPiece] = []
        for sp in spans {
            let len = sp.range.length + sp.breaks.count
            let inter = NSIntersectionRange(sel, NSRange(location: sp.start, length: len))
            guard inter.length > 0, let o = c.segs[safe: sp.seg]?.o else { continue }
            // 显示偏移 → 截内原文偏移:扣掉插在它前面的断行
            func back(_ d: Int) -> Int {
                var local = d - sp.start
                for b in sp.breaks.sorted() { if local > b { local -= 1 } }
                return local
            }
            let a = sp.range.location + back(inter.location), b = sp.range.location + back(NSMaxRange(inter))
            guard b > a else { continue }
            let ca = o.charOffset(utf16: a), cb = o.charOffset(utf16: b)
            guard let t = o.chars(ca, cb), !t.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { continue }
            out.append(HLPiece(seg: sp.seg, layer: "o", start: ca, end: cb, text: t))
        }
        return out
    }

    /// 这一屏上的划线:落在各截里的部分 → 显示范围。
    func highlightRanges(_ hs: [Highlight], chapter c: Chapter) -> [(id: String, color: Int, note: Bool, range: NSRange)] {
        var out: [(String, Int, Bool, NSRange)] = []
        for h in hs where h.layer == "o" && !h.deleted {
            guard let sp = spans.first(where: { $0.seg == h.seg }), let o = c.segs[safe: h.seg]?.o else { continue }
            let r = NSRange(location: o.utf16Offset(char: h.start), length: o.utf16Offset(char: h.end) - o.utf16Offset(char: h.start))
            let inter = NSIntersectionRange(r, sp.range)
            guard inter.length > 0 else { continue }
            out.append((h.id, h.color, h.hasNote, Self.display(sp, inter)))
        }
        return out
    }
}

/// 原文的字号:在给定的框里放得下的最大一档(大字优先;放不下最小档时可滚)。
@MainActor
enum ZenFit {
    static func size(_ text: String, face: ReadingFont, in box: CGSize, range: ClosedRange<CGFloat>, verse: Bool) -> (size: CGFloat, fits: Bool) {
        guard box.width > 40, box.height > 40, !text.isEmpty else { return (range.lowerBound, true) }
        var lo = range.lowerBound, hi = range.upperBound
        if height(text, face: face, size: hi, width: box.width, verse: verse) <= box.height { return (hi, true) }
        guard height(text, face: face, size: lo, width: box.width, verse: verse) <= box.height else { return (lo, false) }
        while hi - lo > 1 {
            let mid = floor((lo + hi) / 2)
            if height(text, face: face, size: mid, width: box.width, verse: verse) <= box.height { lo = mid } else { hi = mid }
        }
        return (lo, true)
    }

    @MainActor static func height(_ text: String, face: ReadingFont, size: CGFloat, width: CGFloat, verse: Bool) -> CGFloat {
        let a = NSAttributedString(string: text, attributes: ZenTextView.baseAttributes(face: face, size: size, verse: verse, color: .label))
        return ceil(a.boundingRect(with: CGSize(width: width, height: .greatestFiniteMagnitude), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil).height)
    }
}

/// 原文的文本框。
struct ZenTextView: UIViewRepresentable {
    let text: ZenText
    let chapter: Chapter
    let face: ReadingFont
    let size: CGFloat
    let verse: Bool
    let scrolls: Bool
    let accent: UIColor
    /// 概念词(画朱色实线的注)
    let concepts: Set<ZenNoteRef>
    let focus: ZenNoteRef?
    let highlights: [Highlight]
    var onNote: (ZenNoteRef) -> Void
    var onHighlight: (String) -> Void
    var onBlank: () -> Void
    var onMark: ([HLPiece], Int) -> Void
    var onAnnotate: ([HLPiece]) -> Void
    var onTouch: () -> Void

    static func baseAttributes(face: ReadingFont, size: CGFloat, verse: Bool, color: UIColor) -> [NSAttributedString.Key: Any] {
        let ps = NSMutableParagraphStyle()
        ps.lineSpacing = size * 0.42
        ps.paragraphSpacing = size * 0.75
        ps.alignment = verse ? .center : .natural
        ps.lineBreakStrategy = .pushOut
        return [.font: face.ui(size), .foregroundColor: color, .kern: size * 0.04, .paragraphStyle: ps]
    }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> TightTextView {
        // TextKit 1 + 阅读器的排版器:划线画成每行一块贴字的圆角淡底(和阅读页一样),不用整行铺满的 backgroundColor
        let storage = NSTextStorage()
        let lm = DeskLayoutManager()
        lm.tint = accent
        storage.addLayoutManager(lm)
        let tc = NSTextContainer(size: CGSize(width: 100, height: CGFloat.greatestFiniteMagnitude))
        tc.widthTracksTextView = true
        lm.addTextContainer(tc)
        let v = TightTextView(frame: .zero, textContainer: tc)
        v.isEditable = false
        v.isSelectable = true
        v.backgroundColor = .clear
        v.textContainerInset = .zero
        v.textContainer.lineFragmentPadding = 0
        v.delegate = context.coordinator
        v.showsVerticalScrollIndicator = false
        v.tintColor = accent
        v.adjustsFontForContentSizeCategory = false
        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tapped(_:)))
        tap.delegate = context.coordinator
        v.addGestureRecognizer(tap)
        v.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        return v
    }

    func updateUIView(_ v: TightTextView, context: Context) {
        context.coordinator.parent = self
        v.isScrollEnabled = scrolls
        v.tintColor = accent
        let a = NSMutableAttributedString(string: text.string, attributes: Self.baseAttributes(face: face, size: size, verse: verse, color: .inkText))
        let all = NSRange(location: 0, length: a.length)
        var styles: [String: (color: Int, note: Bool)] = [:]
        for h in text.highlightRanges(highlights, chapter: chapter) where NSMaxRange(h.range) <= a.length {
            a.addAttributes([.deskHL: h.id, .zenHL: h.id], range: h.range)
            styles[h.id] = (h.color, h.note)
        }
        if let lm = v.layoutManager as? DeskLayoutManager { lm.hlStyle = styles; lm.tint = accent; lm.invalidateDisplay(forCharacterRange: NSRange(location: 0, length: v.textStorage.length)) }
        for n in text.notes where NSMaxRange(n.range) <= a.length {
            a.addAttribute(.zenNote, value: n.ref.key, range: n.range)
            if concepts.contains(n.ref) {
                a.addAttributes([.underlineStyle: NSUnderlineStyle.single.rawValue, .underlineColor: NoteLines.concept], range: n.range)
            } else {
                a.addAttributes([.underlineStyle: NSUnderlineStyle.single.rawValue | NSUnderlineStyle.patternDot.rawValue,
                                 .underlineColor: accent.withAlphaComponent(0.55)], range: n.range)
            }
            if n.ref == focus {
                a.addAttributes([.backgroundColor: accent.withAlphaComponent(0.16), .foregroundColor: accent], range: n.range)
            }
        }
        _ = all
        if v.attributedText != a {
            let sel = v.selectedRange
            v.attributedText = a
            if NSMaxRange(sel) <= a.length, sel.length > 0 { v.selectedRange = sel }
        }
        v.accessibilityLabel = text.string.replacingOccurrences(of: "\u{2028}", with: "")
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: TightTextView, context: Context) -> CGSize? {
        let w = proposal.width ?? 320
        guard w > 0, w.isFinite else { return nil }
        if scrolls { return CGSize(width: w, height: proposal.height ?? 400) }
        let s = uiView.sizeThatFits(CGSize(width: w, height: .greatestFiniteMagnitude))
        return CGSize(width: w, height: ceil(s.height))
    }

    final class Coordinator: NSObject, UITextViewDelegate, UIGestureRecognizerDelegate {
        var parent: ZenTextView
        init(_ p: ZenTextView) { parent = p }

        /// 点:有字的地方看是不是注 / 划线;别处算点空白。正在选字时只是取消选区。
        @objc func tapped(_ g: UITapGestureRecognizer) {
            guard let v = g.view as? UITextView else { return }
            parent.onTouch()
            if v.selectedRange.length > 0 { v.selectedTextRange = nil; return }
            let p = g.location(in: v)
            let lm = v.layoutManager, tc = v.textContainer
            let pt = CGPoint(x: p.x - v.textContainerInset.left, y: p.y - v.textContainerInset.top)
            let gi = lm.glyphIndex(for: pt, in: tc)
            let rect = lm.boundingRect(forGlyphRange: NSRange(location: gi, length: 1), in: tc).insetBy(dx: -6, dy: -8)
            let ts = v.textStorage
            guard rect.contains(pt) else { parent.onBlank(); return }
            let ci = lm.characterIndexForGlyph(at: gi)
            guard ci < ts.length else { parent.onBlank(); return }
            if let k = ts.attribute(.zenNote, at: ci, effectiveRange: nil) as? String {
                let parts = k.split(separator: ":").compactMap { Int($0) }
                if parts.count == 2 { UIImpactFeedbackGenerator(style: .light).impactOccurred(); parent.onNote(ZenNoteRef(seg: parts[0], idx: parts[1])); return }
            }
            if let id = ts.attribute(.zenHL, at: ci, effectiveRange: nil) as? String { parent.onHighlight(id); return }
            parent.onBlank()
        }
        func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

        func textView(_ textView: UITextView, editMenuForTextIn range: NSRange, suggestedActions: [UIMenuElement]) -> UIMenu? {
            parent.onTouch()
            let all = textView.textStorage.string as NSString
            guard range.length > 0, NSMaxRange(range) <= all.length else { return UIMenu(children: []) }
            let text = all.substring(with: range).replacingOccurrences(of: "\u{2028}", with: "")
            let pieces = parent.text.pieces(range, chapter: parent.chapter)
            let done = { [weak textView] in textView?.selectedTextRange = nil }
            var items: [UIMenuElement] = []
            if !pieces.isEmpty {
                let dots = (0..<4).map { c -> UIAction in
                    let x = UIAction(title: HLColor.names[c], image: HLColor.dot(c)) { [weak self] _ in self?.parent.onMark(pieces, c); done() }
                    x.accessibilityLabel = "划\(HLColor.names[c])线"
                    return x
                }
                items.append(UIMenu(title: "划线", image: UIImage(systemName: "highlighter"), options: [], preferredElementSize: .small, children: dots))
                items.append(UIAction(title: "批注") { [weak self] _ in self?.parent.onAnnotate(pieces); done() })
            }
            items.append(UIAction(title: "拷贝") { _ in UIPasteboard.general.string = text; done() })
            return UIMenu(children: items)
        }
    }
}
