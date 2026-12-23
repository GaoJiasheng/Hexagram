import UIKit

/// 旁白读正文:一栏的文本框里装着扩到整段的上下文(上下栏的字是透明的),系统默认的文本元素会把看不见的字也读出来,
/// 也没有「看译文」「划线」这些只靠轻点 / 长按才有的功能。这里把一栏按段落切成元素(只取本栏看得见的字),
/// 每个元素带自定义动作:看译文、划线、批注、出注、看划线、上一页 / 下一页;三指轻扫也能翻页。
final class SegAXElement: UIAccessibilityElement {
    weak var textView: ColumnTextView?
    /// 本栏 storage 里的下标(本地)。
    var localRange = NSRange()
    var onScroll: ((UIAccessibilityScrollDirection) -> Bool)?
    /// 动作按需现算(划线是建好文本框之后才抄上去的,点开译文也会变)。
    var makeActions: (() -> [UIAccessibilityCustomAction])?

    override var accessibilityCustomActions: [UIAccessibilityCustomAction]? {
        get { makeActions?() }
        set {}
    }

    override var accessibilityFrameInContainerSpace: CGRect {
        get {
            guard let tv = textView, let clip = tv.superview else { return .zero }
            let lm = tv.layoutManager
            let g = lm.glyphRange(forCharacterRange: localRange, actualCharacterRange: nil)
            let r = lm.boundingRect(forGlyphRange: g, in: tv.textContainer)
            return tv.convert(r, to: clip).intersection(clip.bounds)
        }
        set {}
    }

    override func accessibilityScroll(_ direction: UIAccessibilityScrollDirection) -> Bool {
        onScroll?(direction) ?? false
    }
}

extension TextPageController {
    /// 三指轻扫的方向 → 往后翻(true)/ 往前翻(false);上下轻扫不算(可能是想滚动别的)。
    static func isForward(_ d: UIAccessibilityScrollDirection) -> Bool? {
        switch d {
        case .left, .next: return true
        case .right, .previous: return false
        default: return nil
        }
    }

    /// 给一栏造旁白元素,装进它的裁切框。
    func installAccessibility(column tv: ColumnTextView, clip: ColumnClipView, layout: ChapterLayout) {
        tv.isAccessibilityElement = false
        tv.accessibilityElementsHidden = true
        clip.isAccessibilityElement = false
        let ns = tv.textStorage.string as NSString
        let st = tv.textStorage
        var els: [SegAXElement] = []
        let scroll: (UIAccessibilityScrollDirection) -> Bool = { [weak self] d in
            guard let f = Self.isForward(d) else { return false }
            return self?.onTurn?(f) ?? false
        }
        // 段名、节名这类不属于正文的短行(「传 · 彖传」「六爻 · 第一遍」):不单独成元素(太矮,点不中),并进紧跟着的那一段——
        // 念的时候先念段名,「这是什么」的动作也挂在那一段上
        var pendingText: [String] = [], pendingStart: Int?, pendingCards: [String] = []
        let make: (String, NSRange, NSRange, Int, Bool, [String]) -> Void = { [weak self] label, frame, r, seg, header, cardKeys in
            let e = SegAXElement(accessibilityContainer: clip)
            e.textView = tv
            e.localRange = frame
            e.onScroll = scroll
            e.accessibilityLabel = label
            e.accessibilityTraits = header ? [.header, .staticText] : .staticText
            e.makeActions = { [weak self, weak tv] in
                guard let self, let tv else { return [] }
                var acts: [UIAccessibilityCustomAction] = []
                // 说明卡:「这是什么」;骨架的两个入口(StudyEntry):「这一篇怎么走」「摊开成表」
                for k in cardKeys { acts.append(UIAccessibilityCustomAction(name: StudyEntry(k)?.actionName ?? "这是什么") { [weak self] _ in self?.onCard?(k); return true }) }
                return acts + self.actions(seg: seg, local: r, tv: tv, layout: layout)
            }
            els.append(e)
        }
        ns.enumerateSubstrings(in: tv.visible, options: [.byParagraphs]) { sub, r, _, _ in
            guard let sub, r.length > 0 else { return }
            // 章首前置条(规格 §6.3):单独一个元素,念「这一章要用到:十神、月令……」,每个概念一个动作「概念:十神」
            if let say = st.attribute(.deskNeeds, at: r.location, effectiveRange: nil) as? String {
                var chips: [(key: String, name: String)] = []
                st.enumerateAttribute(.deskCard, in: r) { v, cr, _ in
                    guard let k = v as? String, let e = StudyEntry(k) else { return }
                    let name = ns.substring(with: cr).replacingOccurrences(of: "\u{2060}", with: "").replacingOccurrences(of: "\u{2005}", with: "")
                        .replacingOccurrences(of: "\u{2006}", with: "").replacingOccurrences(of: "\u{FFFC}", with: "")
                    // 前置条的概念小签念「概念：十神」;本章图条的签念「图：长生轮」
                    switch e {
                    case .concept: chips.append((k, "概念\u{FF1A}" + name))
                    case .fig: chips.append((k, "图\u{FF1A}" + name))
                    default: return
                    }
                }
                let e = SegAXElement(accessibilityContainer: clip)
                e.textView = tv
                e.localRange = r
                e.onScroll = scroll
                e.accessibilityLabel = say
                e.accessibilityTraits = .staticText
                e.makeActions = { [weak self] in
                    chips.map { c in UIAccessibilityCustomAction(name: c.name) { [weak self] _ in self?.onCard?(c.key); return true } }
                    + [UIAccessibilityCustomAction(name: "下一页") { [weak self] _ in self?.onTurn?(true) ?? false },
                       UIAccessibilityCustomAction(name: "上一页") { [weak self] _ in self?.onTurn?(false) ?? false }]
                }
                els.append(e)
                return
            }
            // 原文旁的图:一张图一个元素,念图题、图里的字与说明,动作「看大图」
            if let say = st.attribute(.deskTu, at: r.location, effectiveRange: nil) as? String {
                let seg = st.attribute(.deskSeg, at: r.location, effectiveRange: nil) as? Int ?? -1
                let card = st.attribute(.deskCard, at: r.location, effectiveRange: nil) as? String
                make(say, r, r, seg, false, card.map { [$0] } ?? [])
                return
            }
            // 格律(规格 §8.8 W1):凡例与各段下的格律行单独一个元素,念 .deskProsody 给的话(占位的空白与小签念不出意思);
            // 段下的那一行带「逐字格律」动作。不并进前后的段
            if let say = st.attribute(.deskProsody, at: r.location, effectiveRange: nil) as? String {
                let seg = st.attribute(.deskSeg, at: r.location, effectiveRange: nil) as? Int ?? -1
                let card = st.attribute(.deskCard, at: r.location, effectiveRange: nil) as? String
                make(say, r, r, seg, false, card.map { [$0] } ?? [])
                return
            }
            var text = sub.replacingOccurrences(of: "\u{2028}", with: "").replacingOccurrences(of: "\u{FFFC}", with: "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty else { return }
            // 按步分开显示的步名行「第 2 步 · 六可」念作「第 2 步,六可」(并进后面那一段一起念)
            if st.attribute(.deskStep, at: r.location, effectiveRange: nil) != nil, case .skeleton? = (st.attribute(.deskCard, at: r.location, effectiveRange: nil) as? String).flatMap(StudyEntry.init),
               let dot = text.range(of: " · ") {
                text.replaceSubrange(dot, with: ",")
            }
            let seg = st.attribute(.deskSeg, at: r.location, effectiveRange: nil) as? Int ?? -1
            let isTrans = st.attribute(.deskTrans, at: r.location, effectiveRange: nil) != nil
            var hasLayer = false, cardHere: String?
            st.enumerateAttribute(.deskLayer, in: r) { v, _, stop in if v != nil { hasLayer = true; stop.pointee = true } }
            st.enumerateAttribute(.deskCard, in: r) { v, _, stop in if let k = v as? String { cardHere = k; stop.pointee = true } }
            if !hasLayer, !isTrans, seg >= 0 || (cardHere != nil && r.length < 24) {
                pendingText.append(text)
                pendingStart = pendingStart ?? r.location
                // 并进来的几行各有入口的:说明卡只取第一张(同原来),骨架入口(摊开)另加
                if let c = cardHere, !pendingCards.contains(c), StudyEntry(c) != nil || !pendingCards.contains(where: { StudyEntry($0) == nil }) { pendingCards.append(c) }
                return
            }
            let frame = pendingStart.map { NSRange(location: $0, length: NSMaxRange(r) - $0) } ?? r
            let label = (pendingText + [isTrans ? "译文，\(text)" : text]).joined(separator: "。")
            // 正文段里的爻题也带说明卡;篇首那段说明(不属于任何段)不另给动作,动作在章题上
            // 章题下骨架那两行(论点 + 这一篇怎么走)不属于任何段,也给动作
            let entryHere = cardHere.flatMap(StudyEntry.init) != nil
            // 正文段里命例后的「盘」字小章:动作由 actions(seg:) 逐处给(一段里可能有几处),这里不重复
            let own = cardHere.flatMap { k -> String? in
                if hasLayer, case .pillar? = StudyEntry(k) { return nil }
                return hasLayer || entryHere ? k : nil
            }
            make(label, frame, r, seg, seg < 0 && !entryHere, pendingCards.isEmpty ? (own.map { [$0] } ?? []) : pendingCards)
            pendingText = []; pendingStart = nil; pendingCards = []
        }
        // 段名落在栏底、正文在下一栏(少见):照旧单独念出来
        if let start = pendingStart {
            let r = NSRange(location: start, length: max(NSMaxRange(tv.visible) - start, 1))
            make(pendingText.joined(separator: "。"), r, r, -1, true, pendingCards)      // 筛读略掉的一行落在栏底时,展开的动作仍在
        }
        clip.accessibilityElements = els
    }

    private func actions(seg: Int, local: NSRange, tv: ColumnTextView, layout: ChapterLayout) -> [UIAccessibilityCustomAction] {
        // 章题、篇题:只读不操作(翻页仍可三指轻扫)
        guard seg >= 0 else { return [] }
        var out: [UIAccessibilityCustomAction] = []
        var whole = NSRange(location: local.location + tv.offset, length: local.length)
        var scan = local
        // 按步分开显示把一段断成几截(各截各是一个元素、各念各的):划线、批注与这一段里的注释、互指等动作仍作用在整段上(本栏看得见的各截)
        if layout.stepStarts?.isSplit(seg: seg) == true, let o = layout.originalRange(seg: seg), NSIntersectionRange(o, whole).length > 0 {
            let w = NSIntersectionRange(o, NSRange(location: tv.visible.location + tv.offset, length: tv.visible.length))
            if w.length > 0 { whole = w; scan = NSRange(location: w.location - tv.offset, length: w.length) }
        }
        if seg >= 0 {
            let segs = layout.chapter.segs
            if !(translationAll?() ?? false), segs.indices.contains(seg), !(segs[seg].t ?? "").isEmpty {
                out.append(UIAccessibilityCustomAction(name: layout.translationShown(seg: seg) ? "收起译文" : "看译文") { [weak self] _ in
                    self?.onSeg?(seg, nil); return true
                })
            }
            let pieces = layout.pieces(in: whole)
            if !pieces.isEmpty {
                out.append(UIAccessibilityCustomAction(name: "划线") { [weak self] _ in self?.onMenu?(.mark(pieces, color: 0)); return true })
                out.append(UIAccessibilityCustomAction(name: "批注") { [weak self] _ in self?.onMenu?(.annotate(pieces)); return true })
            }
            // 这一段里的注释词、划线、互指:各给一个动作
            var seenNotes = Set<String>(), seenHL = Set<String>(), seenX = Set<String>(), seenWho = Set<String>()
            let study = StudyStore.pack(layout.bookID)
            // 命例后的「盘」字小章(命理书):一处一个动作「命例盘」;一段里有几处的带上四柱,分得开
            var pillarKeys: [String] = []
            tv.textStorage.enumerateAttribute(.deskCard, in: scan) { v, _, _ in
                if let k = v as? String, case .pillar? = StudyEntry(k), !pillarKeys.contains(k) { pillarKeys.append(k) }
            }
            for k in pillarKeys {
                guard case .pillar(let i)? = StudyEntry(k) else { continue }
                let raw = study?.pillars[safe: i]?.raw ?? ""
                out.append(UIAccessibilityCustomAction(name: pillarKeys.count > 1 && !raw.isEmpty ? "命例盘：" + raw : "命例盘") { [weak self] _ in self?.onCard?(k); return true })
            }
            tv.textStorage.enumerateAttributes(in: scan) { attrs, r, _ in
                if let k = attrs[.deskNote] as? String, !seenNotes.contains(k), let n = layout.note(atCharacter: r.location + tv.offset) {
                    seenNotes.insert(k)
                    out.append(UIAccessibilityCustomAction(name: "注：\(n.k)") { [weak self] _ in self?.onNote?(n, Int(k.split(separator: ":").first ?? "")); return true })
                }
                // 破绽(伪书):「破绽:引文对不上」
                if let v = attrs[.deskFlaw] as? String {
                    for f in v.split(separator: ",").compactMap({ Int($0) }) where !seenX.contains("flaw:\(f)") {
                        seenX.insert("flaw:\(f)")
                        guard let fl = study?.flaws[safe: f] else { continue }
                        out.append(UIAccessibilityCustomAction(name: "破绽：" + fl.kindName) { [weak self] _ in self?.onCard?(StudyEntry.flaw(f).raw); return true })
                    }
                }
                if let v = attrs[.deskXref] as? String {
                    for x in v.split(separator: ",").map(String.init) where !seenX.contains(x) {
                        seenX.insert(x)
                        guard let name = xrefName?(x) else { continue }
                        out.append(UIAccessibilityCustomAction(name: "又见：\(name)") { [weak self] _ in self?.onXref?([x]); return true })
                    }
                }
                // 引书:有同一处跨书互指的「引《诗》:看出处」,没有的不给动作
                if let v = attrs[.deskCite] as? String, let c = layout.cite(atCharacter: r.location + tv.offset), let t = c.token, !seenX.contains("cite:" + v) {
                    seenX.insert("cite:" + v)
                    let name = study?.speaker(c.who)?.name ?? c.who
                    out.append(UIAccessibilityCustomAction(name: "引《\(name)》：看出处") { [weak self] _ in self?.onCite?(t); return true })
                }
                // 说话人:有汇读的「某某的话:汇读」,只有人物卡的「某某:人物卡」(同 P7 入口的命名)
                if let w = attrs[.deskSpeaker] as? String, !seenWho.contains(w), let sp = study?.speaker(w) {
                    seenWho.insert(w)
                    out.append(UIAccessibilityCustomAction(name: sp.set != nil ? "\(sp.name)的话：汇读" : "\(sp.name)：人物卡") { [weak self] _ in self?.onSpeaker?(w); return true })
                }
                if let id = attrs[.deskHL] as? String, !seenHL.contains(id) {
                    seenHL.insert(id)
                    let t = (tv.textStorage.string as NSString).substring(with: r)
                    out.append(UIAccessibilityCustomAction(name: "看划线：\(t.prefix(12))") { [weak self] _ in self?.onHighlight?(id); return true })
                }
            }
        }
        out.append(UIAccessibilityCustomAction(name: "下一页") { [weak self] _ in self?.onTurn?(true) ?? false })
        out.append(UIAccessibilityCustomAction(name: "上一页") { [weak self] _ in self?.onTurn?(false) ?? false })
        return out
    }
}

extension ChapterLayout {
    /// 这一段的译文此刻展开着没有(排版里有没有它的译文框)。
    func translationShown(seg: Int) -> Bool {
        var found = false
        storage.enumerateAttribute(.deskTrans, in: NSRange(location: 0, length: storage.length)) { v, r, stop in
            if v != nil, storage.attribute(.deskSeg, at: r.location, effectiveRange: nil) as? Int == seg { found = true; stop.pointee = true }
        }
        return found
    }
}
