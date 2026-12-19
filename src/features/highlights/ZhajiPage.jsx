// 札记页 /zhaji:全部划线与批注(与「观象 · 书桌」同一份;不登录只存本机,登录后随账号同步)。
// 按书分组(书桌的书:庄子内外杂三篇、周易六十四卦 + 十翼各合成一本),书内按章、段排;点一条回到那一章、落到那一段并闪被划的字
// (链接带 ?seg= / ?hl= / #锚,同搜索结果,searchFlash 负责闪)。中立外壳(isNeutralPath 含 /zhaji)。
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { updateHighlight, deleteHighlight, addHighlights } from '../yijing/storage.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useHighlights } from './useHighlights.js'
import { loadZhajiMap, spotOf } from './zhajiMap.js'
import { compareHighlights, hasNote, clampColor, HL_COLORS } from './hlCore.js'
import { NoteEditor } from './HighlightLayer.jsx'
import ColorDot from './ColorDot.jsx'
import './highlights.css'
import './zhaji.css'

const LAYER_NAME = { o: '原文', t: '译文' }
const layerName = (l) => LAYER_NAME[l] || (String(l).startsWith('b') ? '白话' : '')

export default function ZhajiPage() {
  usePageTitle('划线与札记')
  const { user } = useAuth() || {}
  const all = useHighlights()
  const [idx, setIdx] = useState(undefined)   // undefined 取表中 · null 取不到
  const [onlyNotes, setOnlyNotes] = useState(false)
  const [color, setColor] = useState(-1)
  const [editor, setEditor] = useState(null)
  const [undo, setUndo] = useState(null)
  useEffect(() => {
    let live = true
    loadZhajiMap().then((x) => { if (live) setIdx(x) })
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 5000)
    return () => clearTimeout(t)
  }, [undo])

  const list = useMemo(() => Object.values(all), [all])
  const total = list.length
  const noted = list.filter(hasNote).length
  const groups = useMemo(() => {
    const shown = list.filter((h) => (!onlyNotes || hasNote(h)) && (color < 0 || clampColor(h.color) === color))
    const byBook = new Map()
    for (const h of shown) {
      const sp = spotOf(idx || null, h)
      const k = sp.bookId
      if (!byBook.has(k)) byBook.set(k, { id: k, title: sp.bookTitle, items: [] })
      byBook.get(k).items.push({ h, sp })
    }
    const order = new Map((idx?.map.books || []).map((b, i) => [b.id, i]))
    const out = [...byBook.values()]
    for (const g of out) g.items.sort((a, b) => compareHighlights(a.h, b.h))
    out.sort((a, b) => (order.get(a.id) ?? 1e6) - (order.get(b.id) ?? 1e6) || a.title.localeCompare(b.title))
    return out
  }, [list, idx, onlyNotes, color])

  const remove = (h) => {
    deleteHighlight(h.id)
    setUndo({ h })
  }

  return (
    <div className="page-content zhaji">
      <div className="basics-breadcrumb">
        <Link to="/" className="basics-breadcrumb__link">← 诸学门户</Link>
      </div>
      <div className="page-header">
        <h1 className="page-title">划线与札记</h1>
        <p className="page-subtitle text-soft">
          读经时在原文或译文里选中几个字,点色点即可划线、写批注。与「观象 · 书桌」App 是同一份{user ? ',已随账号同步。' : ';现在只存在这个浏览器里,登录后随账号同步。'}
        </p>
      </div>

      {total > 0 && (
        <div className="zhaji__bar">
          <span className="zhaji__count">共 {total} 条划线{noted ? ` · ${noted} 条有批注` : ''}</span>
          <span className="zhaji__colors" role="group" aria-label="按颜色筛">
            {HL_COLORS.map((c, i) => (
              <ColorDot key={i} c={i} size="sm" on={color === i} label={color === i ? `不再只看${c.name}色` : `只看${c.name}色`}
                onClick={() => setColor((v) => (v === i ? -1 : i))} />
            ))}
          </span>
          <label className="toggle-label">
            <span>只看有批注的</span>
            <button type="button" role="switch" className={`switch switch--sm ${onlyNotes ? 'switch--on' : ''}`}
              aria-checked={onlyNotes} aria-label="只看有批注的" onClick={() => setOnlyNotes((v) => !v)}>
              <span className="switch__knob" aria-hidden="true" />
            </button>
          </label>
        </div>
      )}

      {total === 0 && (
        <p className="zhaji__empty text-faint">还没有划线。打开任意一部经典,在原文或译文里选中几个字,点一个色点就划上了;点「批注」可以顺手写几句。</p>
      )}
      {total > 0 && idx === undefined && <p className="text-faint">整理中…</p>}
      {total > 0 && idx !== undefined && groups.length === 0 && <p className="zhaji__empty text-faint">没有符合筛选的条目。</p>}

      {idx !== undefined && groups.map((g) => (
        <section key={g.id} className="zhaji__book">
          <h2 className="zhaji__book-title">《{g.title}》<span className="zhaji__book-n">{g.items.length}</span></h2>
          <ul className="zhaji__list">
            {g.items.map(({ h, sp }) => {
              const body = (
                <>
                  <span className="zhaji__quote"><ColorDot c={h.color} size="xs" />{h.text}</span>
                  {hasNote(h) && <span className="zhaji__note">{h.note}</span>}
                  <span className="zhaji__meta">{sp.chTitle}{layerName(h.layer) ? ` · ${layerName(h.layer)}` : ''}</span>
                </>
              )
              return (
                <li key={h.id} className="zhaji__item">
                  {sp.href ? <Link to={sp.href} className="zhaji__main">{body}</Link> : <div className="zhaji__main">{body}</div>}
                  <span className="zhaji__acts">
                    <button type="button" className="hl-panel__btn" onClick={() => setEditor({ id: h.id, initial: h.note || '', quote: h.text })}>
                      {hasNote(h) ? '改批注' : '写批注'}
                    </button>
                    <button type="button" className="hl-panel__btn hl-panel__btn--danger" onClick={() => remove(h)} aria-label={`删除划线「${h.text.slice(0, 12)}」`}>删除</button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {editor && (
        <NoteEditor initial={editor.initial} quote={editor.quote}
          onSave={(t) => { updateHighlight(editor.id, { note: t }); setEditor(null) }} onCancel={() => setEditor(null)} />
      )}
      {undo && createPortal(
        <div className="hl-toast" role="status">
          <span>已删除这条划线</span>
          <button type="button" className="hl-toast__undo" onClick={() => { const { h } = undo; addHighlights([{ ...h, at: new Date().toISOString() }]); setUndo(null) }}>撤销</button>
        </div>,
        document.body,
      )}
    </div>
  )
}
