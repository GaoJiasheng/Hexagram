// 背诵与自测(读法包 G)的浮层。读法页「背诵与自测」点开才懒加载本文件与题源分片(study/q.<书>.<哈希>.json)。
// 背诵:一条一屏,原文遮住(只留首字 / 留上句),点正文或「显出下一句」逐句显;「会了 / 再来一遍」记本机。
// 自测:一轮十题,四选一当场判对错、出原文与「去原文」;列举接答逐项显、自己判;一轮完了可「错题重练」。
// 键盘:空格 / 回车 显出下一句(背诵),→ 会了 ← 再来;1–4 选项;Esc 关。不打分排名、不提醒(规格 §2 G)。
// 触屏(背诵正文上):左滑显出下一句、右滑收回一句,上滑「会了」、下滑「再来」;头一回在触屏上打开给一行轻提示,滑过一次或点 × 即不再出。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { loadStudyFile } from './studyData.js'
import { getDrillRecs, markDrill } from '../yijing/storage.js'
import { clauses, maskClause, makeBank, makeRound, makeRng, reciteOrder, isKnown, recOf, reciteKey, quizKey, swipeDir, hydrateWho, MASK } from './drill.js'
import './drill.css'

/** 卦画(自下而上的 binary,画时上爻在上)。 */
function Gua({ b, size = 44 }) {
  const lines = [...b].reverse()
  const h = size * 0.12, gap = size * 0.07
  return (
    <svg className="drill-gua" width={size} height={6 * h + 5 * gap} viewBox={`0 0 ${size} ${6 * h + 5 * gap}`} aria-hidden="true">
      {lines.map((x, i) => {
        const y = i * (h + gap)
        return x === '1'
          ? <rect key={i} x="0" y={y} width={size} height={h} style={{ fill: 'currentColor' }} />
          : <g key={i}><rect x="0" y={y} width={size * 0.41} height={h} style={{ fill: 'currentColor' }} /><rect x={size * 0.59} y={y} width={size * 0.41} height={h} style={{ fill: 'currentColor' }} /></g>
      })}
    </svg>
  )
}

export default function StudyDrill({ file, book, title, start, onClose }) {
  const [D, setD] = useState(undefined)
  useEffect(() => { let alive = true; loadStudyFile(file).then((d) => { if (alive) setD(d || null) }); return () => { alive = false } }, [file])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])
  let body
  if (D === undefined) body = <p className="drill-empty">载入中…</p>
  else if (!D) body = <p className="drill-empty">暂时无法载入背诵与自测的数据。</p>
  else if (start.type === 'recite') {
    const g = D.r?.find((x) => x.t === start.g)
    body = g ? <Recite g={g} book={book} onClose={onClose} /> : <p className="drill-empty">没有这一组。</p>
  } else {
    const q = D.q?.find((x) => x.k === start.k && x.t === start.t)
    body = q ? <Quiz q={q} D={D} book={book} onClose={onClose} /> : <p className="drill-empty">没有这种题。</p>
  }
  return createPortal(
    <div className="drill-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="drill" role="dialog" aria-modal="true" aria-label={`${title} · ${start.type === 'recite' ? '背诵' : '自测'}`}>
        <div className="drill__head">
          <span className="drill__title">{title}<small>{start.type === 'recite' ? `背诵 · ${start.g}` : `自测 · ${start.t}`}</small></span>
          <button type="button" className="drill__close" onClick={onClose} aria-label="关闭">×</button>
        </div>
        {body}
      </div>
    </div>,
    document.body,
  )
}

// ── 背诵 ──
const MODE_KEY = 'guanxiang.v1.drillMode'
const readMode = () => { try { return localStorage.getItem(MODE_KEY) === 'prev' ? 'prev' : 'first' } catch { return 'first' } }

const HINT_KEY = 'guanxiang.v1.drillSwipeHint'
const coarse = () => { try { return window.matchMedia?.('(pointer: coarse)').matches === true } catch { return false } }
const hintSeen = () => { try { return localStorage.getItem(HINT_KEY) === '1' } catch { return true } }
const markHintSeen = () => { try { localStorage.setItem(HINT_KEY, '1') } catch { /* 隐私模式 */ } }
const FLASH = { left: '下一句', right: '收回一句', up: '会了', down: '再来一遍' }

/** 触屏滑动(pointer events,只认手指 / 笔;鼠标照旧点按)。滑过之后紧跟的 click 吞掉,免得又当点按显一句。 */
function useSwipe(onSwipe) {
  const start = useRef(null)
  const swallow = useRef(0)
  const cb = useRef(onSwipe)
  useEffect(() => { cb.current = onSwipe })
  return {
    onPointerDown: (e) => { if (e.pointerType !== 'mouse') start.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } },
    onPointerUp: (e) => {
      const s0 = start.current
      start.current = null
      if (!s0 || s0.id !== e.pointerId) return
      const dir = swipeDir(e.clientX - s0.x, e.clientY - s0.y, e.timeStamp - s0.t)
      if (dir) { swallow.current = Date.now(); cb.current(dir) }
    },
    onPointerCancel: () => { start.current = null },
    onClickCapture: (e) => { if (Date.now() - swallow.current < 500) { e.preventDefault(); e.stopPropagation() } },
  }
}

function Recite({ g, book, onClose }) {
  const key = reciteKey(book, g.t)
  const [recs, setRecs] = useState(() => getDrillRecs(key))
  const [queue, setQueue] = useState(() => reciteOrder(g.it, getDrillRecs(key)))
  const [idx, setIdx] = useState(0)
  const [page, setPage] = useState(0)
  const [mode, setModeState] = useState(readMode)
  const [shown, setShown] = useState(() => (readMode() === 'prev' ? 1 : 0))
  const [trans, setTrans] = useState(false)
  const card = queue[idx]
  const pages = card ? (card.pg || [[card.o, card.tr]]) : []
  const text = pages[page]?.[0] || ''
  const tr = pages[page]?.[1] || ''
  const cl = useMemo(() => clauses(text), [text])
  const initial = (m, n) => (m === 'prev' ? Math.min(1, Math.max(n - 1, 0)) : 0)
  const all = shown >= cl.length
  const known = g.it.filter((c) => isKnown(recOf(c.id, recs))).length
  const setMode = (m) => { try { localStorage.setItem(MODE_KEY, m) } catch { /* 隐私模式 */ } setModeState(m); setShown(initial(m, cl.length)) }
  const reveal = useCallback(() => {
    if (shown < cl.length) setShown((n) => n + 1)
    else if (page < pages.length - 1) { setPage((p) => p + 1); setShown(0) }
  }, [shown, cl.length, page, pages.length])
  const unreveal = useCallback(() => {
    if (shown > 0) setShown((n) => n - 1)
    else if (page > 0) { setPage((p) => p - 1); setShown(clauses(pages[page - 1]?.[0] || '').length) }
  }, [shown, page, pages])
  const next = useCallback((k) => {
    if (!card) return
    setRecs(markDrill(key, card.id, k))
    setIdx((i) => i + 1); setPage(0); setTrans(false)
    const nx = queue[idx + 1]
    const nt = nx ? (nx.pg ? nx.pg[0][0] : nx.o) : ''
    setShown(initial(mode, clauses(nt).length))
  }, [card, key, queue, idx, mode])
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('button, a, input, textarea, select')) return
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reveal() }
      else if (e.key === 'ArrowRight') next(true)
      else if (e.key === 'ArrowLeft') next(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reveal, next])

  const [hint, setHint] = useState(() => coarse() && !hintSeen())
  const [flash, setFlash] = useState(null)
  const flashT = useRef(0)
  useEffect(() => () => clearTimeout(flashT.current), [])
  const swipe = useSwipe((dir) => {
    if (hint) { setHint(false); markHintSeen() }
    setFlash({ dir, n: Date.now() })
    clearTimeout(flashT.current)
    flashT.current = setTimeout(() => setFlash(null), 700)
    if (dir === 'left') reveal()
    else if (dir === 'right') unreveal()
    else next(dir === 'up')
  })

  if (!card) {
    const left = g.it.filter((c) => !isKnown(recOf(c.id, recs)))
    return (
      <div className="drill__done">
        <p>这一轮过完了 · 会了 {known} / {g.it.length} 条</p>
        <div className="drill__acts">
          {left.length > 0 && <button type="button" className="btn btn--secondary" onClick={() => { const r = getDrillRecs(key); setQueue(reciteOrder(left, r)); setIdx(0); setPage(0); setShown(initial(mode, 1)) }}>没会的再过一遍（{left.length}）</button>}
          <button type="button" className="btn btn--ghost" onClick={() => { setQueue(reciteOrder(g.it, getDrillRecs(key))); setIdx(0); setPage(0); setShown(0) }}>全部再过一遍</button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>关闭</button>
        </div>
      </div>
    )
  }
  return (
    <div className="drill__body">
      <div className="drill__bar">
        <span className="drill__count">第 {idx + 1} / {queue.length} 条 · 会了 {known} / {g.it.length}</span>
        <span className="drill__modes seg-control" role="radiogroup" aria-label="遮法">
          {[['first', '只留首字'], ['prev', '留上句']].map(([m, l]) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={`seg-btn ${mode === m ? 'seg-btn--active' : ''}`} onClick={() => setMode(m)}>{l}</button>
          ))}
        </span>
      </div>
      <p className="drill__src">{card.t}{card.n ? ` · ${card.n}` : ''}{pages.length > 1 ? ` · 第 ${page + 1} / ${pages.length} 屏` : ''}</p>
      <button type="button" className="drill__text" onClick={reveal} aria-label={all ? '已全部显出' : '显出下一句'} {...swipe}>
        {cl.map((s, i) => (
          <span key={i} className="drill__clause">
            {i < shown ? s : maskClause(s, mode).map((x, j) => (x.hide ? <span key={j} className="drill__hide" aria-hidden="true">{x.c}</span> : <span key={j}>{x.c}</span>))}
          </span>
        ))}
        <span className="drill__sr">{all ? '' : `（还有 ${cl.length - shown} 句遮着）`}</span>
      </button>
      {flash && <span key={flash.n} className={`drill__flash drill__flash--${flash.dir}`} role="status">{FLASH[flash.dir]}</span>}
      {hint && (
        <p className="drill__hint">
          <span>{'左滑下一句 · 右滑收回 · 上滑会了 · 下滑再来'}</span>
          <button type="button" className="drill__hint-x" aria-label={'知道了\uff0c不再提示'} onClick={() => { setHint(false); markHintSeen() }}>×</button>
        </p>
      )}
      {trans && tr && <p className="drill__trans">{tr}</p>}
      <div className="drill__aids">
        {!all && <button type="button" className="drill__aid" onClick={reveal}>显出下一句</button>}
        {!all && <button type="button" className="drill__aid" onClick={() => setShown(cl.length)}>全部显出</button>}
        {all && page < pages.length - 1 && <button type="button" className="drill__aid" onClick={reveal}>下一屏 ›</button>}
        {all && <button type="button" className="drill__aid" onClick={() => setShown(initial(mode, cl.length))}>再遮上</button>}
        {pages.length > 1 && page > 0 && <button type="button" className="drill__aid" onClick={() => { setPage((p) => p - 1); setShown(initial(mode, 1)) }}>‹ 上一屏</button>}
        {tr && <button type="button" className="drill__aid" aria-pressed={trans} onClick={() => setTrans((v) => !v)}>{trans ? '收起译文' : '看译文'}</button>}
        {card.h && <Link to={card.h} className="drill__aid" onClick={onClose}>去原文 ›</Link>}
      </div>
      <div className="drill__judge">
        <button type="button" className="btn btn--ghost" onClick={() => next(false)}>再来一遍 <kbd>←</kbd></button>
        <button type="button" className="btn btn--primary" onClick={() => next(true)}>会了 <kbd>→</kbd></button>
      </div>
    </div>
  )
}

// ── 自测 ──
function Quiz({ q, D, book, onClose }) {
  const key = quizKey(book, q, D)
  const bank = useMemo(() => makeBank(q, D, makeRng()), [q, D])
  // 一轮:平常同步出;「这是谁说的」分片的(q.ix)先出桩、再取那几片补成题(hydrateWho),取的时候 round 为 null
  const [round, setRound] = useState(() => (q.ix ? null : makeRound(bank.items, getDrillRecs(key), makeRng())))
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState(null)      // 选了第几项;列举接答为 'shown'
  const [listShown, setListShown] = useState(0)
  const [results, setResults] = useState([])      // [{it, ok}]
  const [failed, setFailed] = useState(false)
  const gen = useRef(0)
  const start = useCallback((items) => {
    const r = makeRound(items, getDrillRecs(key), makeRng())
    if (!q.ix) { setRound(r); return }
    const my = ++gen.current
    setRound(null); setFailed(false)
    hydrateWho(r, q, makeRng(), loadStudyFile).then((full) => {
      if (my !== gen.current) return
      if (r.length && !full.length) setFailed(true)
      setRound(full)
    })
  }, [key, q])
  useEffect(() => { if (q.ix) start(bank.items) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const it = round?.[idx]
  const record = useCallback((ok) => { markDrill(key, it.id, ok); setResults((r) => [...r, { it, ok }]) }, [key, it])
  const pick = useCallback((i) => { if (picked != null || !it) return; setPicked(i); record(i === it.answer) }, [picked, it, record])
  const advance = () => { setIdx((i) => i + 1); setPicked(null); setListShown(0) }
  const restart = (items) => { start(items); setIdx(0); setPicked(null); setListShown(0); setResults([]) }
  useEffect(() => {
    const onKey = (e) => {
      if (!it || it.list?.length) return
      const n = Number(e.key)
      if (picked == null && n >= 1 && n <= (it.choices?.length || 0)) pick(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [it, picked, pick])

  if (!bank.items.length) return <p className="drill-empty">这种题这本书出不了：{bank.why || '题源不够'}。</p>
  if (!round) return <p className="drill-empty">载入中…</p>
  if (failed) return <p className="drill-empty">暂时无法载入这一轮的题。</p>
  if (!it) {
    const wrong = results.filter((r) => !r.ok).map((r) => r.it)
    return (
      <div className="drill__done">
        <p>这一轮 {results.length} 题 · 会的 {results.length - wrong.length} 题{wrong.length ? ` · 还不会 ${wrong.length} 题` : ''}</p>
        {wrong.length > 0 && (
          <ul className="drill__wrong">
            {wrong.map((w, i) => <li key={i}><span className="drill__wrong-h">{w.head}</span>{w.list?.length ? w.prompt : `${w.prompt ? `${w.prompt} → ` : ''}${w.choices[w.answer].text}`}{w.h && <Link to={w.h} onClick={onClose}> 去原文 ›</Link>}</li>)}
          </ul>
        )}
        <div className="drill__acts">
          {wrong.length > 0 && <button type="button" className="btn btn--primary" onClick={() => restart(wrong)}>错题重练（{wrong.length}）</button>}
          <button type="button" className="btn btn--secondary" onClick={() => restart(bank.items)}>再来一轮</button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>关闭</button>
        </div>
        {bank.why && <p className="drill__why">{bank.why}</p>}
      </div>
    )
  }
  const answered = picked != null
  const isList = !!it.list?.length
  const ok = answered && !isList && picked === it.answer
  return (
    <div className="drill__body">
      <div className="drill__bar"><span className="drill__count">第 {idx + 1} / {round.length} 题 · 共 {bank.items.length} 题</span></div>
      <p className="drill__src">{it.head}</p>
      {it.figure ? <div className="drill__figure"><Gua b={it.figure} size={64} /></div> : <p className={`drill__prompt ${it.prompt.length > 160 ? 'drill__prompt--long drill__prompt--xlong' : it.prompt.length > 40 ? 'drill__prompt--long' : ''}`}>{it.prompt.split(MASK).map((s, i, a) => <span key={i}>{s}{i < a.length - 1 && <span className="drill__mask" aria-label="某">{MASK}</span>}</span>)}</p>}
      {it.question && <p className="drill__q">{it.question}</p>}
      {isList ? (
        <>
          <ol className="drill__list">
            {it.list.map((x, i) => (
              <li key={i} className={i < listShown ? '' : 'drill__list--hidden'}>
                {i < listShown ? <><strong>{x.k}</strong><span>{x.line}</span></> : <span className="drill__hide-row">第 {i + 1} 项</span>}
              </li>
            ))}
          </ol>
          {listShown < it.list.length ? (
            <div className="drill__aids">
              <button type="button" className="drill__aid" onClick={() => setListShown((n) => n + 1)}>显出下一项</button>
              <button type="button" className="drill__aid" onClick={() => setListShown(it.list.length)}>全部显出</button>
            </div>
          ) : picked == null ? (
            <div className="drill__judge">
              <button type="button" className="btn btn--ghost" onClick={() => { setPicked('shown'); record(false) }}>还不会</button>
              <button type="button" className="btn btn--primary" onClick={() => { setPicked('shown'); record(true) }}>都说上来了</button>
            </div>
          ) : null}
        </>
      ) : (
        <ol className={`drill__choices ${it.figureChoices ? 'drill__choices--gua' : ''}`}>
          {it.choices.map((c, i) => {
            const cls = !answered ? '' : i === it.answer ? 'drill__choice--right' : i === picked ? 'drill__choice--wrong' : 'drill__choice--dim'
            return (
              <li key={i}>
                <button type="button" className={`drill__choice ${cls}`} disabled={answered} onClick={() => pick(i)}
                  aria-label={it.figureChoices ? `选项 ${i + 1}${answered ? `：${c.text}` : ''}` : undefined}>
                  <span className="drill__choice-n">{i + 1}</span>
                  {it.figureChoices ? <><Gua b={c.b} />{answered && <span className="drill__choice-t">{c.text}</span>}</> : <span className="drill__choice-t">{c.text}</span>}
                </button>
              </li>
            )
          })}
        </ol>
      )}
      {answered && (
        <div className="drill__result" role="status">
          {!isList && <p className={`drill__verdict ${ok ? 'drill__verdict--ok' : 'drill__verdict--no'}`}>{ok ? '对' : `不对，应为「${it.choices[it.answer].text}」`}</p>}
          {it.context
            ? <p className="drill__source">{it.context.split(it.contextKey).map((s, i, a) => <span key={i}>{s}{i < a.length - 1 && <strong>{it.contextKey}</strong>}</span>)}</p>
            : it.source && <p className="drill__source">{it.source}</p>}
          {it.extra && <p className="drill__extra">{it.extra}</p>}
          <div className="drill__aids">
            {it.h && <Link to={it.h} className="drill__aid" onClick={onClose}>去原文 ›</Link>}
            <button type="button" className="btn btn--primary drill__next" onClick={advance} autoFocus>{idx + 1 < round.length ? '下一题' : '看这一轮'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
