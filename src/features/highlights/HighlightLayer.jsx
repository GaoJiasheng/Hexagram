// 阅读页的划线与批注层(与「观象 · 书桌」同一份数据,键 highlights,随账号云同步)。
//   画:CSS Custom Highlight API(CSS.highlights + ::highlight),不动 React 管的 DOM——与注释气泡、搜索闪烁、content-visibility 互不打架;
//       页面 DOM 一变(翻屏、详注到手、开关译文)由 MutationObserver 收到、稍等后重画。不支持的浏览器不画,记录照存。
//   划:在原文 / 译文里选字 → 选区上方(触屏在下方,让开系统的拷贝菜单)出小浮条:四色、批注、拷贝。跨段按段拆成几条。
//   点:点到已有的划线 → 小面板:批注全文、改色、写 / 改批注、删除(写墓碑,可撤销)。
// 浮层一律 portal 到 body;节流一律用 setTimeout,不用 requestAnimationFrame(后台标签页被节流)。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { addHighlights, updateHighlight, deleteHighlight } from '../yijing/storage.js'
import { HL_COLORS, clampColor, hasNote, locate, makeRecords } from './hlCore.js'
import { LAYER_SEL, layerMap, rangeOf, rangeHit, selectionPieces, pieceRange, paraEl, canPaint } from './hlDom.js'
import { loadZhajiMap, deskCoord } from './zhajiMap.js'
import ColorDot from './ColorDot.jsx'
import './highlights.css'

const NAMES = HL_COLORS.map((_, i) => [`gx-hl-${i}`, `gx-hln-${i}`])
const isCoarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
const SKIP_CLICK = 'a, button, input, textarea, select, label, [role="button"], [role="switch"], .zhushi__trigger, .zhushi'

/** 批注编辑小弹窗:textarea,保存 / 取消;Esc 关,⌘/Ctrl + Enter 存。 */
export function NoteEditor({ initial = '', quote = '', onSave, onCancel }) {
  const [text, setText] = useState(initial)
  const ref = useRef(null)
  useEffect(() => {
    const prev = document.activeElement
    ref.current?.focus()
    const len = ref.current?.value.length || 0
    try { ref.current?.setSelectionRange(len, len) } catch { /* 不支持就算了 */ }
    return () => { if (prev && typeof prev.focus === 'function' && document.contains(prev)) prev.focus() }
  }, [])
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel() }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSave(text) }
  }
  return createPortal(
    <div className="hl-editor-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <div className="hl-editor" role="dialog" aria-modal="true" aria-label="批注" onKeyDown={onKey}>
        {quote && <p className="hl-editor__quote">「{quote.length > 80 ? `${quote.slice(0, 80)}……` : quote}」</p>}
        <textarea ref={ref} className="hl-editor__input" value={text} rows={5} placeholder="写点批注…"
          onChange={(e) => setText(e.target.value)} aria-label="批注内容" />
        <div className="hl-editor__actions">
          <button type="button" className="btn btn--secondary" onClick={() => onSave(text)}>保存</button>
          <button type="button" className="btn btn--ghost" onClick={onCancel}>取消</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/**
 * 阅读页挂一个。root:阅读页根元素的 ref(段容器带 data-hl-ch / data-hl-seg);corpus / slug:站内书;
 * chapters:这本书的章(取每段原文 / 译文核对页面上的字);all:useHighlights() 的结果(阅读页已订阅,传下来免得订两份)。
 */
export default function HighlightLayer({ rootRef, corpus, slug, chapters, all }) {
  const mine = useMemo(() => Object.values(all || {}).filter((h) => h.corpus === corpus && h.slug === slug && (h.layer === 'o' || h.layer === 't')),
    [all, corpus, slug])
  const byNo = useMemo(() => new Map((chapters || []).map((c) => [c.no, c])), [chapters])
  const getText = useCallback((ch, seg, layer) => {
    const p = byNo.get(ch)?.paragraphs?.[seg]
    if (!p) return ''
    if (typeof p === 'string') return layer === 'o' ? p : ''
    return String((layer === 'o' ? p.original : p.translation) || '')
  }, [byNo])
  const getTextRef = useRef(getText)
  getTextRef.current = getText

  const [bar, setBar] = useState(null)       // {pieces, rect, below}
  const [panel, setPanel] = useState(null)   // {id, rect}
  const [editor, setEditor] = useState(null) // {id, initial, quote}
  const [toast, setToast] = useState(null)   // {text, undo?}
  const [copied, setCopied] = useState(false)
  const lastColor = useRef(0)
  const placed = useRef(new Map())           // id → Range(上一次画的)
  const barPress = useRef(0)                 // 按浮条的那一刻(触屏点按会先清掉选区,别跟着把浮条收了)

  // ── 画 ──────────────────────────────────────────────────────────
  const paintNow = useCallback(() => {
    const root = rootRef.current
    const next = new Map()
    const buckets = NAMES.map(() => [[], []])
    if (root) {
      const maps = new Map()
      for (const h of mine) {
        const k = `${h.ch}:${h.seg}:${h.layer}`
        let map = maps.get(k)
        if (map === undefined) {
          const para = paraEl(root, h.ch, h.seg)
          const el = para?.querySelector(LAYER_SEL[h.layer])
          map = el ? layerMap(el, getText(h.ch, h.seg, h.layer)) : null
          maps.set(k, map)
        }
        if (!map) continue
        const pos = locate(map.text, h)
        const r = pos ? rangeOf(map, pos.start, pos.end) : null
        if (!r) continue
        next.set(h.id, r)
        buckets[clampColor(h.color)][hasNote(h) ? 1 : 0].push(r)
      }
    }
    placed.current = next
    if (!canPaint()) return
    NAMES.forEach(([plain, noted], i) => {
      const a = new globalThis.Highlight(...buckets[i][0])
      const b = new globalThis.Highlight(...buckets[i][1])
      b.priority = 1
      CSS.highlights.set(plain, a)
      CSS.highlights.set(noted, b)
    })
  }, [rootRef, mine, getText])

  useEffect(() => {
    const root = rootRef.current
    let t = 0
    const run = () => { t = 0; paintNow() }
    run()
    if (!root || typeof MutationObserver === 'undefined') return () => clearTimeout(t)
    const mo = new MutationObserver(() => { if (!t) t = setTimeout(run, 80) })
    mo.observe(root, { childList: true, subtree: true, characterData: true })
    return () => { mo.disconnect(); clearTimeout(t) }
  }, [rootRef, paintNow])
  useEffect(() => () => { if (canPaint()) NAMES.flat().forEach((n) => CSS.highlights.delete(n)) }, [])

  // ── 选字 → 浮条 ──────────────────────────────────────────────────
  useEffect(() => {
    let t = 0
    let down = false
    const check = () => {
      t = 0
      const root = rootRef.current
      const sel = document.getSelection()
      if (!root || !sel || sel.isCollapsed || !sel.rangeCount) {
        if (Date.now() - barPress.current > 700) setBar(null)
        return
      }
      const r = sel.getRangeAt(0)
      if (!root.contains(r.commonAncestorContainer)) { setBar(null); return }
      const pieces = selectionPieces(r, root, getTextRef.current)
      if (!pieces.length) { setBar(null); return }
      // 外框取「第一截的头、最后一截的尾」(整个选区的外框会把整块选中的段号、段落按钮也算进去)
      const first = pieceRange(root, pieces[0], getTextRef.current)?.getClientRects()
      const last = pieceRange(root, pieces[pieces.length - 1], getTextRef.current)?.getClientRects()
      const a = first?.[0], z = last?.[last.length - 1]
      const box = a && z
        ? { left: Math.min(a.left, z.left), right: Math.max(a.right, z.right), top: a.top, bottom: z.bottom }
        : (() => { const x = r.getBoundingClientRect(); return { left: x.left, right: x.right, top: x.top, bottom: x.bottom } })()
      setCopied(false)
      setBar({ pieces, rect: box, below: isCoarse() })
      loadZhajiMap()   // 先取对照表,点色时就不用等
    }
    const later = (ms) => { clearTimeout(t); t = setTimeout(check, ms) }
    const onSel = () => { if (!down) later(250) }
    const onDown = (e) => { if (e.button === 0 && !e.target.closest?.('.hl-bar')) down = true }
    const onUp = () => { if (down) { down = false; later(10) } }
    const onKeyUp = (e) => { if (e.shiftKey || e.key === 'Shift') later(120) }
    const onScroll = () => { setBar((b) => (b ? { ...b, hidden: true } : b)); later(150) }
    document.addEventListener('selectionchange', onSel)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('mouseup', onUp)
    document.addEventListener('keyup', onKeyUp)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      clearTimeout(t)
      document.removeEventListener('selectionchange', onSel)
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('mouseup', onUp)
      document.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('scroll', onScroll)
    }
  }, [rootRef])

  // ── 点到已有的划线 → 面板 ─────────────────────────────────────────
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0) return
      const sel = document.getSelection()
      if (sel && !sel.isCollapsed && sel.toString().trim()) return
      if (e.target.closest?.(SKIP_CLICK)) return
      const para = e.target.closest?.('[data-hl-seg]')
      if (!para) return
      const ch = Number(para.dataset.hlCh), seg = Number(para.dataset.hlSeg)
      const hits = []
      for (const h of mine) {
        if (h.ch !== ch || h.seg !== seg) continue
        const r = placed.current.get(h.id)
        if (r && rangeHit(r, e.clientX, e.clientY)) hits.push([h, r])
      }
      if (!hits.length) return
      // 叠着的取最短的那条(点的是里面那条)
      hits.sort((a, b) => (a[0].end - a[0].start) - (b[0].end - b[0].start))
      const [h, r] = hits[0]
      const rects = [...r.getClientRects()]
      const hit = rects.find((x) => e.clientY >= x.top - 1 && e.clientY <= x.bottom + 1) || rects[0] || r.getBoundingClientRect()
      setBar(null)
      setPanel({ id: h.id, rect: { left: hit.left, right: hit.right, top: hit.top, bottom: hit.bottom }, x: e.clientX })
    }
    root.addEventListener('click', onClick)
    return () => root.removeEventListener('click', onClick)
  }, [rootRef, mine])

  // 注释气泡里点「划线 ›」(HighlightPopRow):打开那条划线的面板
  useEffect(() => {
    const onOpen = (e) => {
      const id = e.detail?.id
      const r = id ? placed.current.get(id) : null
      if (!r) return
      const x = r.getClientRects()[0] || r.getBoundingClientRect()
      setBar(null)
      setPanel({ id, rect: { left: x.left, right: x.right, top: x.top, bottom: x.bottom }, x: (x.left + x.right) / 2 })
    }
    window.addEventListener('gx:hl-open', onOpen)
    return () => window.removeEventListener('gx:hl-open', onOpen)
  }, [])

  // 面板:点外面、Esc、滚动即收
  const panelRef = useRef(null)
  useEffect(() => {
    if (!panel) return
    panelRef.current?.focus()
    const onOutside = (e) => { if (!panelRef.current?.contains(e.target)) setPanel(null) }
    const onKey = (e) => { if (e.key === 'Escape') setPanel(null) }
    const onScroll = (e) => { if (!panelRef.current?.contains(e.target)) setPanel(null) }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('touchstart', onOutside)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('touchstart', onOutside)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [panel])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), toast.undo ? 5000 : 2500)
    return () => clearTimeout(t)
  }, [toast])

  // ── 动作 ──────────────────────────────────────────────────────────
  const create = async (color, withNote = false) => {
    const pieces = bar?.pieces
    if (!pieces?.length) return
    setBar(null)
    lastColor.current = color
    const idx = await loadZhajiMap()
    const recs = makeRecords(pieces, { corpus, slug, coordOf: (ch) => deskCoord(idx, corpus, slug, ch) }, color)
    addHighlights(recs)
    document.getSelection()?.removeAllRanges()
    if (withNote) {
      const last = recs[recs.length - 1]
      setEditor({ id: last.id, initial: '', quote: recs.map((r) => r.text).join('…') })
    } else if (!canPaint()) {
      setToast({ text: '已划线。这个浏览器画不出颜色,可在「札记」里看到。' })
    }
  }
  const copy = async () => {
    const text = (bar?.pieces || []).map((p) => p.text).join('\n')
    if (!text) return
    try { await navigator.clipboard.writeText(text); setCopied(true) } catch {
      try { document.execCommand('copy'); setCopied(true) } catch { /* 拷不了就算了 */ }
    }
  }
  const current = panel ? all?.[panel.id] : null
  // 面板开着的那条被删 / 被同步掉了:收面板
  useEffect(() => { if (panel && !current) setPanel(null) }, [panel, current])
  const saveNote = (text) => {
    if (editor) updateHighlight(editor.id, { note: text })
    setEditor(null)
  }
  const remove = (h) => {
    deleteHighlight(h.id)
    setPanel(null)
    setToast({ text: '已删除这条划线', undo: () => { const { id, ...rest } = h; addHighlights([{ ...rest, id, at: new Date().toISOString() }]) } })
  }

  const keep = (e) => { e.preventDefault(); barPress.current = Date.now() }
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768
  const clampX = (x, half) => Math.min(Math.max(x, half + 8), vw - half - 8)

  let barNode = null
  if (bar && !bar.hidden) {
    const r = bar.rect
    const roomAbove = r.top > 64
    const below = bar.below || !roomAbove
    const top = below ? Math.min(r.bottom + 10, vh - 56) : r.top - 10
    barNode = createPortal(
      <div className={`hl-bar ${below ? 'hl-bar--below' : ''}`} role="toolbar" aria-label="划线"
        style={{ left: `${clampX((r.left + r.right) / 2, 140)}px`, top: `${top}px` }}
        onMouseDown={keep} onTouchStart={() => { barPress.current = Date.now() }}>
        {HL_COLORS.map((c, i) => (
          <ColorDot key={i} c={i} label={`划线 · ${c.name}`} onMouseDown={keep} onClick={() => create(i)} />
        ))}
        <span className="hl-bar__sep" aria-hidden="true" />
        <button type="button" className="hl-bar__btn" onMouseDown={keep} onClick={() => create(lastColor.current, true)}>批注</button>
        <button type="button" className="hl-bar__btn" onMouseDown={keep} onClick={copy}>{copied ? '已拷贝' : '拷贝'}</button>
      </div>,
      document.body,
    )
  }

  let panelNode = null
  if (panel && current) {
    const r = panel.rect
    const below = r.bottom + 220 < vh || r.top < 240
    const top = below ? r.bottom + 8 : r.top - 8
    const note = hasNote(current)
    panelNode = createPortal(
      <div ref={panelRef} tabIndex={-1} className={`hl-panel ${below ? '' : 'hl-panel--above'}`} role="dialog" aria-label="这条划线"
        style={{ left: `${clampX(panel.x ?? (r.left + r.right) / 2, 150)}px`, top: `${top}px` }}>
        <p className="hl-panel__quote">「{current.text.length > 60 ? `${current.text.slice(0, 60)}……` : current.text}」</p>
        {note && <p className="hl-panel__note">{current.note}</p>}
        <div className="hl-panel__row">
          <span className="hl-panel__colors" role="group" aria-label="颜色">
            {HL_COLORS.map((c, i) => (
              <ColorDot key={i} c={i} size="sm" on={clampColor(current.color) === i} label={`改成${c.name}色`}
                onClick={() => updateHighlight(current.id, { color: i })} />
            ))}
          </span>
          <button type="button" className="hl-panel__btn" onClick={() => { setPanel(null); setEditor({ id: current.id, initial: current.note || '', quote: current.text }) }}>
            {note ? '改批注' : '写批注'}
          </button>
          <button type="button" className="hl-panel__btn hl-panel__btn--danger" onClick={() => remove(current)}>删除</button>
        </div>
        <Link to="/zhaji" className="hl-panel__more" onClick={() => setPanel(null)}>全部札记 ›</Link>
      </div>,
      document.body,
    )
  }

  return (
    <>
      {barNode}
      {panelNode}
      {editor && <NoteEditor initial={editor.initial} quote={editor.quote} onSave={saveNote} onCancel={() => setEditor(null)} />}
      {toast && createPortal(
        <div className="hl-toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && <button type="button" className="hl-toast__undo" onClick={() => { toast.undo(); setToast(null) }}>撤销</button>}
        </div>,
        document.body,
      )}
    </>
  )
}
