import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { siteForPath } from '../../sites/registry.js'
import { useStudyPage } from './studyData.js'
import { getDrillRecs } from '../yijing/storage.js'
import { reciteKey, isKnown } from './drill.js'
import { SECTION_NAMES, SET_KINDS, XREF_KINDS, FLAW_KINDS } from './studySites.js'
import StudyCardDrawer, { CardBody } from './StudyCard.jsx'
import '../base/base.css'
import './study.css'

// 「读法」页 /<站>/<slug>/dufa(docs/desk-reading-spec.md §7.1):书桌给这本书写的读法包,
// 把能当目录、当索引用的东西摆出来——全书结构、第二目录、汇读、论证骨架、筛读路径、背诵、互指、叠章;伪书五部换成辨伪。
// 有什么显什么,没有的节不出;每一条都能点回原文(链接带 ?seg=&hl=,落地闪那一句)。数据里的字一个不动,只排版。
// 背诵与自测(§2 G)在「背诵」一节顶上:点开懒加载 StudyDrill(题源另一份分片,点开才取);筛读与分行读在阅读页(读法层)。
// 说话人、节、论证步骤、段旨、叠章对照叠在阅读页上(读法层,§7.2;study/readLayer.js),这一页只当目录与索引。

// 背诵与自测浮层:重,点开才载
const StudyDrill = lazy(() => import('./StudyDrill.jsx'))

/** 「背诵」一节顶上的入口:各背诵组一钮(带本机「会了几条」)、各种题一钮。drill = 分片的 {f, r:[[组, 条数]], q:[[题型, 题名]]}。 */
function DrillHub({ d }) {
  const [start, setStart] = useState(null)
  const close = useCallback(() => setStart(null), [])
  const dr = d.drill
  if (!dr?.f) return null
  return (
    <div className="dufa-drill">
      {dr.r?.length > 0 && <>
        <p className="dufa-drill__h">背诵 · 原文遮住，点一下显一句</p>
        <ul className="dufa-drill__rows">
          {dr.r.map(([g, n]) => {
            const known = Object.values(getDrillRecs(reciteKey(d.id, g))).filter(isKnown).length
            return <li key={g}><button type="button" className="dufa-drill__btn" onClick={() => setStart({ type: 'recite', g })}>{g}<small>{known ? `会了 ${known} / ${n}` : `${n} 条`}</small></button></li>
          })}
        </ul>
      </>}
      {dr.q?.length > 0 && <>
        <p className="dufa-drill__h">自测 · 一轮十题，答错的下一轮先出</p>
        <ul className="dufa-drill__rows">
          {dr.q.map(([k, t]) => <li key={`${k}|${t}`}><button type="button" className="dufa-drill__btn" onClick={() => setStart({ type: 'quiz', k, t })}>{t}</button></li>)}
        </ul>
      </>}
      <p className="dufa-drill__note">记录只存在这台设备上，不打分、不排名。</p>
      {start && (
        <Suspense fallback={null}>
          <StudyDrill file={dr.f} book={d.id} title={`《${d.t}》`} start={start} onClose={close} />
        </Suspense>
      )}
    </div>
  )
}

const LONG = 24   // 一组超过这么多条,先显这么多,余下「再显示」
const INDEX_LIMIT = 60   // 第二目录(药名、诗目)先显这么多条
const MED_NOTE = '⚠ 非医疗建议：本站研习古籍，方药只列出处与原文，不述功效、用法、用量；身体不适请就医。'
/** 中医书的方:常驻一行(读法页页头、方名目录、方的汇读各一处)。 */
const MedNote = () => <p className="dufa-med" role="note">{MED_NOTE}</p>
const strip = (t) => String(t || '').replace(/^《[^》]+》·?\s*/, '')   // 题名去掉书名(同一本书里不必每条都写)

/** 原文片段 + 出处 + 去看。at = {h, t, x?, o?} */
function Spot({ at, note, self, compact = false }) {
  if (!at) return null
  return (
    <div className={`dufa-spot ${compact ? 'dufa-spot--compact' : ''}`}>
      {at.x && <Link to={at.h} className="dufa-spot__text">{at.x}</Link>}
      <p className="dufa-spot__src">
        {note && <span className="dufa-spot__note">{note}</span>}
        <span className="dufa-spot__title">{at.o ? <span className="dufa-other">他书</span> : null}{at.o || !self ? at.t : strip(at.t) || at.t}</span>
        <Link to={at.h} className="base-quote__go">去看 ›</Link>
      </p>
    </div>
  )
}

/** 按 kind 分组,组的次序照 order(order 里没有的排后面,照出现先后)。 */
function groupBy(list, keyOf, order) {
  const m = new Map()
  for (const x of list || []) { const k = keyOf(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x) }
  const rank = (k) => (order.includes(k) ? order.indexOf(k) : order.length)
  return [...m.entries()].sort((a, b) => rank(a[0]) - rank(b[0]))
}

function More({ items, render, limit = LONG }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, limit)
  return (
    <>
      {shown.map(render)}
      {items.length > limit && (
        <button type="button" className="dufa-more" onClick={() => setAll((v) => !v)}>
          {all ? '收起' : `再显示 ${items.length - limit} 条`}
        </button>
      )}
    </>
  )
}

function Sec({ id, title, note, children, wide }) {
  return (
    <section id={id} className={`dufa-sec ${wide ? 'dufa-sec--wide' : ''}`}>
      <h2 className="dufa-sec__title">{title}</h2>
      {note && <p className="dufa-sec__note">{note}</p>}
      {children}
    </section>
  )
}

/** 网站上已有而相近的专页:在相应的节里给一行链接过去(不重做)。 */
function Related({ list }) {
  if (!list?.length) return null
  return <p className="dufa-row dufa-related">{list.map((r) => <Link key={r.h} to={r.h}>另见：{r.label} ›</Link>)}</p>
}

function CardChip({ k, cards, onCard, label }) {
  if (!k || !cards[k]) return null
  return <button type="button" className="dufa-cardchip" onClick={() => onCard(k)}>{label || cards[k].name} ›</button>
}

/**
 * 滚到页内某一节。各节是 content-visibility:auto(长页省渲染),没渲染过的节高度是估的,一跳过去前面的节一渲染、
 * 目标就挪了位——所以落地后再按时间戳复核两次(不用 rAF:后台标签页里会被节流),用户一碰滚轮 / 触屏 / 键盘即停。
 */
function jumpTo(id) {
  const go = () => document.getElementById(id)?.scrollIntoView({ block: 'start' })
  go()
  let stop = false
  const halt = () => { stop = true }
  const opts = { passive: true, once: true }
  window.addEventListener('wheel', halt, opts); window.addEventListener('touchstart', halt, opts); window.addEventListener('keydown', halt, opts)
  for (const ms of [250, 700]) setTimeout(() => { if (!stop) go() }, ms)
  setTimeout(() => { window.removeEventListener('wheel', halt); window.removeEventListener('touchstart', halt); window.removeEventListener('keydown', halt) }, 800)
}

// ── 全书结构 ──
function TreeNodes({ nodes, cards, onCard, onSet, depth = 0 }) {
  return (
    <ul className={`dufa-tree dufa-tree--d${depth}`}>
      {nodes.map((n, i) => {
        const head = (
          <span className="dufa-node">
            {n.at ? <Link to={n.at.h} className="dufa-node__title">{n.title}</Link>
              : n.set && onSet ? <button type="button" className="dufa-node__title dufa-node__set" onClick={() => onSet(n.set)}>{n.title}</button>
              : <span className="dufa-node__title">{n.title}</span>}
            {n.note && <span className="dufa-node__note">{n.note}</span>}
            <CardChip k={n.card} cards={cards} onCard={onCard} label="说明" />
          </span>
        )
        return (
          <li key={i}>
            {n.children?.length ? (
              <details open={depth === 0 && n.children.length <= 24}>
                <summary>{head}<span className="dufa-node__n">{n.children.length}</span></summary>
                <TreeNodes nodes={n.children} cards={cards} onCard={onCard} onSet={onSet} depth={depth + 1} />
              </details>
            ) : head}
          </li>
        )
      })}
    </ul>
  )
}

/** 表的一格在「按行列」时的写法:格名已含列名(「甲子日子时」含「子时」)就只写列名,否则「列 · 格」。 */
const cellLabel = (c, cell) => (cell.title.includes(c.title) || cell.title.includes(c.key) ? c.title : `${c.title} · ${cell.title}`)
const MATRIX_ROWS = 12   // 大表按行分段,一段这么多行

/** 表按行列出:一行一条,行名在前,各格成一串可点的签。手机上不横向滚动;大表(三命通会六十日)按行分段、段可收起。 */
function MatrixRows({ o }) {
  const rows = o.rows.map((r) => ({ r, cells: o.cols.map((c) => [c, o.cells?.[`${r.key}|${c.key}`]]).filter(([, cell]) => cell) }))
  const one = (x) => (
    <li key={x.r.key} className="dufa-mrow">
      <span className="dufa-mrow__head">{x.r.title}</span>
      <span className="dufa-mrow__cells">
        {x.cells.length ? x.cells.map(([c, cell]) => (cell.at
          ? <Link key={c.key} to={cell.at.h} className="dufa-tag" title={cell.at.x || cell.title}>{cellLabel(c, cell)}{cell.n != null ? <small> · {cell.n}</small> : null}</Link>
          : <span key={c.key} className="dufa-tag">{cellLabel(c, cell)}{cell.n != null ? <small> · {cell.n}</small> : null}</span>))
          : <span className="text-faint">原文没有</span>}
      </span>
    </li>
  )
  if (rows.length <= MATRIX_ROWS) return <ul className="dufa-mrows">{rows.map(one)}</ul>
  const parts = []
  for (let i = 0; i < rows.length; i += MATRIX_ROWS) parts.push(rows.slice(i, i + MATRIX_ROWS))
  return (
    <div className="dufa-mparts">
      {parts.map((part, i) => (
        <details key={i} className="dufa-mpart" open={i === 0}>
          <summary><span className="dufa-mpart__range">{part[0].r.title} — {part[part.length - 1].r.title}</span><small>{part.length} 行</small></summary>
          <ul className="dufa-mrows">{part.map(one)}</ul>
        </details>
      ))}
    </div>
  )
}

function Outline({ o, cards, onCard, onSet }) {
  if (o.kind === 'chain') {
    return (
      <ol className="dufa-chain">
        {(o.nodes || []).map((n, i) => (
          <li key={i} className="dufa-chain__ring">
            <span className="dufa-chain__title">{n.card && cards[n.card] ? <button type="button" onClick={() => onCard(n.card)}>{n.title}</button> : n.title}</span>
            {n.note && <span className="dufa-chain__note">{n.note}</span>}
            <span className="dufa-chain__go">
              {n.at && <Link to={n.at.h}>原文 ›</Link>}
              {n.gloss && <Link to={n.gloss.h}>解说 ›</Link>}
            </span>
          </li>
        ))}
      </ol>
    )
  }
  if (o.kind === 'matrix') {
    // 小表(≤ 6 列、≤ 36 格)宽屏照表格排,窄屏换成按行列出;大表(穷通十干 × 十二月、三命六十日 × 十二时)一律按行列出
    const small = o.cols.length <= 6 && o.rows.length * o.cols.length <= 36
    if (!small) return <MatrixRows o={o} />
    return (
      <>
      <div className="dufa-matrix-wrap dufa-matrix--table">
        <table className="dufa-matrix">
          <thead><tr><th scope="col" aria-label="行" />{o.cols.map((c) => <th key={c.key} scope="col">{c.title}</th>)}</tr></thead>
          <tbody>
            {o.rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.title}</th>
                {o.cols.map((c) => {
                  const cell = o.cells?.[`${r.key}|${c.key}`]
                  return <td key={c.key}>{cell ? <>{cell.at ? <Link to={cell.at.h}>{cell.title}</Link> : cell.title}{cell.n != null ? <small className="dufa-matrix__n"> {cell.n}</small> : null}</> : <span className="text-faint" aria-label="原文没有">—</span>}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dufa-matrix--list"><MatrixRows o={o} /></div>
      </>
    )
  }
  if (o.kind === 'grid') {
    return (
      <div className="dufa-grid">
        {(o.nodes || []).map((g, i) => (
          <div key={i} className="dufa-grid__group">
            <p className="dufa-node">
              {g.at ? <Link to={g.at.h} className="dufa-node__title">{g.title}</Link> : <span className="dufa-node__title">{g.title}</span>}
              {g.note && <span className="dufa-node__note">{g.note}</span>}
            </p>
            {g.children?.length > 0 && (
              <div className="dufa-grid__cells">
                {g.children.map((c, j) => (c.at ? <Link key={j} to={c.at.h} className="dufa-grid__cell" title={c.note || undefined}>{c.title}</Link> : <span key={j} className="dufa-grid__cell">{c.title}</span>))}
              </div>
            )}
          </div>
        ))}
      </div>
    )
  }
  return <TreeNodes nodes={o.nodes || []} cards={cards} onCard={onCard} onSet={onSet} />
}

// ── 第二目录 ──
function Index({ ix, cards, sets, onCard, onSet }) {
  const [tag, setTag] = useState(null)
  const items = tag ? ix.items.filter((it) => it.tags?.includes(tag)) : ix.items
  const setName = new Map((sets || []).map((s) => [s.key, s.name]))
  const tagName = new Map(ix.tags || [])
  return (
    <>
      {(ix.at || ix.card) && (
        <p className="dufa-row">
          {ix.at && <Link to={ix.at.h}>出处：{strip(ix.at.t) || ix.at.t} ›</Link>}
          <CardChip k={ix.card} cards={cards} onCard={onCard} label="说明" />
        </p>
      )}
      {ix.tags?.length > 0 && (
        <div className="dufa-filter" role="group" aria-label="按标签筛">
          <button type="button" className={`base-chip ${!tag ? 'dufa-chip--on' : ''}`} aria-pressed={!tag} onClick={() => setTag(null)}>全部 {ix.items.length}</button>
          {ix.tags.map(([k, name]) => {
            const n = ix.items.filter((it) => it.tags?.includes(k)).length
            return <button key={k} type="button" className={`base-chip ${tag === k ? 'dufa-chip--on' : ''}`} aria-pressed={tag === k} onClick={() => setTag(tag === k ? null : k)}>{name} {n}</button>
          })}
        </div>
      )}
      <ul className="dufa-items">
        {/* 长目录(本草药名 358、唐诗诗目 320)先列前 60 条,其余「再显示 N 条」 */}
        <More key={tag || ''} items={items} limit={INDEX_LIMIT} render={(it, i) => (
          <li key={`${tag || ''}${i}`} className="dufa-item">
            {it.card && cards[it.card]
              ? <button type="button" className="dufa-item__title" onClick={() => onCard(it.card)}>{it.title}</button>
              : it.at ? <Link to={it.at.h} className="dufa-item__title">{it.title}</Link> : <span className="dufa-item__title">{it.title}</span>}
            {it.at && it.card && cards[it.card] && <Link to={it.at.h} className="dufa-item__go">去看 ›</Link>}
            {(it.note || it.tags?.length > 0) && (
              <span className="dufa-item__note">
                {[it.note, ...(it.tags || []).map((t) => tagName.get(t))].filter(Boolean).join(' · ')}
              </span>
            )}
            {it.sets?.length > 0 && (
              <span className="base-chips dufa-item__sets">
                {it.sets.map((s) => <button key={s} type="button" className="base-chip" onClick={() => onSet(s)}>{setName.get(s) || s}</button>)}
              </span>
            )}
          </li>
        )} />
      </ul>
    </>
  )
}

// ── 汇读 ──
function SetRow({ s, open, onToggle, cards, onCard }) {
  return (
    <details id={`set-${s.key}`} className="dufa-set" open={open} onToggle={(e) => onToggle(s.key, e.currentTarget.open)}>
      <summary>
        <span className="dufa-set__name">{s.name}</span>
        {s.aliases?.length > 0 && <span className="dufa-set__alias">{s.aliases.join('、')}</span>}
        <span className="dufa-set__n">{s.items.length} 处</span>
      </summary>
      {open && (
        <div className="dufa-set__body">
          {s.card && cards[s.card] && (
            <div className="dufa-set__card">
              {cards[s.card].brief && <p className="base-card__brief">{cards[s.card].brief}</p>}
              <CardChip k={s.card} cards={cards} onCard={onCard} label={`读「${cards[s.card].name}」这张卡`} />
            </div>
          )}
          <More items={s.items} render={(it, i) => (
            <div key={i} className="dufa-set__item">
              <Spot at={it.at} note={it.note} self compact />
              {it.card && cards[it.card] && <CardChip k={it.card} cards={cards} onCard={onCard} label={`故事 · ${cards[it.card].name}`} />}
            </div>
          )} />
        </div>
      )}
    </details>
  )
}

// ── 页 ──
export default function DufaPage() {
  const { pathname, hash } = useLocation()
  const st = useStudyPage(pathname)
  const d = st.data
  const site = siteForPath(pathname)
  usePageTitle(d ? `《${d.t}》的读法` : '读法', site?.brand || '观象')
  if (!st.done) return <div className="base-page dufa-page"><p className="text-faint">载入中…</p></div>
  if (!d) {
    return (
      <div className="base-page dufa-page">
        <div className="base-page__crumbs"><Link to={site?.home || '/'}>← {site?.portalTitle || '首页'}</Link></div>
        <p className="base-page__empty">这本书还没有读法页，或暂时无法载入。</p>
      </div>
    )
  }
  return <DufaView d={d} site={site?.key || 'portal'} hash={hash} />
}

/** 读法页的本体:d = 这本书的分片(scripts/build-study-assets.mjs 的 collectOne 产出)。拆出来是为了单测直接喂数据渲染。 */
export function DufaView({ d, site = 'portal', hash = '' }) {
  const [stack, setStack] = useState([])
  const [openSets, setOpenSets] = useState(() => new Set())
  const onCard = useCallback((k) => setStack([k]), [])
  const pushCard = useCallback((k) => setStack((s) => [...s, k]), [])
  const popCard = useCallback(() => setStack((s) => s.slice(0, -1)), [])
  const closeCard = useCallback(() => setStack([]), [])
  const toggleSet = useCallback((k, v) => setOpenSets((s) => { if (s.has(k) === v) return s; const n = new Set(s); if (v) n.add(k); else n.delete(k); return n }), [])
  const onSet = useCallback((k) => {
    setOpenSets((s) => (s.has(k) ? s : new Set([...s, k])))
    setTimeout(() => jumpTo(`set-${k}`), 30)
  }, [])

  // 带 #锚 进来(页内导航的深链):数据到手后再滚过去(时间戳之外不用 rAF)
  useEffect(() => {
    if (!hash) return
    const id = decodeURIComponent(hash.slice(1))
    if (id.startsWith('set-')) setOpenSets((s) => new Set([...s, id.slice(4)]))
    const t = setTimeout(() => jumpTo(id), 60)
    return () => clearTimeout(t)
  }, [d, hash])

  const cards = d.cards || {}
  const forgery = d.kind === 'forgery'
  const ixOf = (k) => (d.indexes || []).find((ix) => ix.key === k)
  const plainIndexes = (d.indexes || []).filter((ix) => !forgery || (ix.key !== 'evidence' && ix.key !== 'tricks'))
  const setGroups = useMemo(() => groupBy(d.sets, (s) => s.kind, Object.keys(SET_KINDS)), [d])
  const xrefGroups = useMemo(() => groupBy(d.xrefs, (x) => x.kind, Object.keys(XREF_KINDS)), [d])
  const flawGroups = useMemo(() => groupBy(d.flaws, (f) => f.kind, Object.keys(FLAW_KINDS)), [d])

  const reciteName = d.drill?.q?.length ? '背诵与自测' : SECTION_NAMES.recite
  const rel = (sec) => <Related list={(d.related || []).filter((r) => r.sec === sec)} />

  // 页内导航:只列这本书有的节(第二目录每个 index 各一节)
  const nav = []
  for (const k of d.s) {
    if (k === 'indexes') plainIndexes.forEach((ix) => nav.push([`dufa-ix-${ix.key}`, ix.title]))
    else if (k === 'evidence' || k === 'tricks') nav.push([`dufa-${k}`, ixOf(k === 'evidence' ? 'evidence' : 'tricks')?.title || SECTION_NAMES[k]])
    else nav.push([`dufa-${k}`, k === 'recite' ? reciteName : SECTION_NAMES[k]])
  }

  const sections = {
    outlines: () => (
      <Sec key="outlines" id="dufa-outlines" title={SECTION_NAMES.outlines}>
        {rel('outlines')}
        {d.outlines.map((o, i) => (
          <div key={i} className="dufa-outline">
            {(d.outlines.length > 1 || o.title) && <h3 className="dufa-sub">{o.title}</h3>}
            {o.note && <p className="dufa-sec__note">{o.note}</p>}
            <Outline o={o} cards={cards} onCard={onCard} onSet={onSet} />
          </div>
        ))}
      </Sec>
    ),
    indexes: () => plainIndexes.map((ix, i) => (
      <Sec key={`ix-${ix.key}`} id={`dufa-ix-${ix.key}`} title={ix.title}>
        {/* 目录的 note 是凡例(战国策按年代「只据篇中人物在位推定」、词牌「题目里机取」),单起一行标明 */}
        {ix.note && <p className="dufa-sec__note dufa-fanli"><span className="dufa-fanli__tag">凡例</span>{ix.note}</p>}
        {d.med && ix.items.some((it) => it.sets?.some((k) => k.startsWith('formula:'))) && <MedNote />}
        {i === 0 && rel('indexes')}
        <Index ix={ix} cards={cards} sets={d.sets} onCard={onCard} onSet={onSet} />
      </Sec>
    )),
    sets: () => (
      <Sec key="sets" id="dufa-sets" title={SECTION_NAMES.sets} note="按一个人、一个词、一个话题，把散在书里各处的话拢到一起；点开看各处原文。">
        {rel('sets')}
        {setGroups.map(([kind, list]) => (
          <div key={kind} className="dufa-group">
            <h3 className="dufa-sub">{SET_KINDS[kind] || kind}<small>{list.length}</small></h3>
            {kind === 'formula' && <MedNote />}
            {list.map((s) => <SetRow key={s.key} s={s} open={openSets.has(s.key)} onToggle={toggleSet} cards={cards} onCard={onCard} />)}
          </div>
        ))}
      </Sec>
    ),
    skeleton: () => (
      <Sec key="skeleton" id="dufa-skeleton" title={SECTION_NAMES.skeleton} note="一篇的论证怎么走：论点一句，下面几步；点步名去原文那一段。">
        {d.skeleton.map((sk) => (
          <details key={sk.ch} className="dufa-skel" open={d.skeleton.length <= 3}>
            <summary>
              <span className="dufa-skel__ch">{sk.t}</span>
              {sk.thesis && <span className="dufa-skel__thesis">{sk.thesis}</span>}
            </summary>
            {sk.steps?.length > 0 && <ol className="dufa-steps">
              {sk.steps.map((s, i) => (
                <li key={i} className="dufa-step">
                  {s.at ? <Link to={s.at.h} className="dufa-step__title">{s.title}</Link> : <span className="dufa-step__title">{s.title}</span>}
                  {s.gist && <span className="dufa-step__gist">{s.gist}</span>}
                  {(s.lists || []).map((l, li) => (
                    <p key={li} className="dufa-step__list">
                      <span className="dufa-step__lname">{l.title}</span>
                      {(l.items || []).map((x, xi) => (x.at ? <Link key={xi} to={x.at.h} className="dufa-tag" title={x.at.x}>{x.k}</Link> : <span key={xi} className="dufa-tag">{x.k}</span>))}
                    </p>
                  ))}
                </li>
              ))}
            </ol>}
            {sk.h && <p className="dufa-row"><Link to={sk.h}>读这一篇 ›</Link></p>}
          </details>
        ))}
      </Sec>
    ),
    paths: () => (
      <Sec key="paths" id="dufa-paths" title={SECTION_NAMES.paths} note="同一本书的另一条读法。">
        {d.paths.map((p) => (
          <div key={p.key} className="dufa-path">
            <p className="dufa-path__head"><span className="dufa-path__title">{p.title}</span>{p.note && <span className="dufa-path__note">{p.note}</span>}</p>
            {p.items?.length > 0 && (
              <p className="dufa-path__items">
                {p.items.map((it, i) => <Link key={i} to={it.h} className="dufa-tag">{strip(it.t) || it.t}{it.n ? <small> · {it.n} 段</small> : null}</Link>)}
              </p>
            )}
            {(p.rule || (p.layer && !p.items?.length)) && <p className="dufa-path__app">在阅读页章题下「筛读」里选这一条，只排路径上的段，别的段收成一行。</p>}
          </div>
        ))}
      </Sec>
    ),
    recite: () => (
      <Sec key="recite" id="dufa-recite" title={reciteName}>
        <DrillHub d={d} />
        {rel('recite')}
        {(d.recite || []).map((g, gi) => (
          <div key={gi} className="dufa-group">
            <h3 className="dufa-sub">{g.title}<small>{g.items.length} 条</small></h3>
            {g.note && <p className="dufa-sec__note">{g.note}</p>}
            <ol className={`dufa-recite ${g.items.every((it) => it.at && !it.at.x) ? 'dufa-recite--titles' : ''}`}>
              <More items={g.items} limit={40} render={(it, i) => it.at && (
                // 一条是一整篇(课本背诵,items 只有 ch):列篇名、点了去那一篇;一条是一句的照旧引原文
                it.at.x ? (
                  <li key={i}>
                    <Link to={it.at.h} className="dufa-recite__text">{it.at.x}</Link>
                    <span className="dufa-recite__src">{it.note || strip(it.at.t) || it.at.t}</span>
                  </li>
                ) : (
                  <li key={i} className="dufa-recite__whole">
                    <Link to={it.at.h} className="dufa-recite__title">{strip(it.at.t) || it.at.t}</Link>
                    <span className="dufa-recite__src">{it.note ? `${it.note} · 整篇` : '整篇'}</span>
                  </li>
                )
              )} />
            </ol>
          </div>
        ))}
      </Sec>
    ),
    xrefs: () => (
      <Sec key="xrefs" id="dufa-xrefs" title={SECTION_NAMES.xrefs} note="这一处说的是另一处：引用、重出、解说、接着讲、驳论。两头都可点；标「他书」的在另一本书里。">
        {xrefGroups.map(([kind, list]) => {
          const K = XREF_KINDS[kind] || { name: kind, from: '这一处', to: '那一处' }
          return (
            <details key={kind} className="dufa-xgroup" open={list.length <= 20}>
              <summary><span className="dufa-sub">{K.name}</span><small>{list.length} 条</small></summary>
              <More items={list} render={(x, i) => (
                <div key={i} className="dufa-xref">
                  {x.note && <p className="dufa-xref__note">{x.note}</p>}
                  <div className="dufa-xref__ends">
                    <div className="dufa-xref__end"><span className="dufa-xref__role">{K.from}</span><Spot at={x.from} self compact /></div>
                    <div className="dufa-xref__end"><span className="dufa-xref__role">{K.to}</span><Spot at={x.to} self compact /></div>
                  </div>
                </div>
              )} />
            </details>
          )
        })}
      </Sec>
    ),
    stanzas: () => {
      const byGroup = new Map()
      for (const s of d.stanzas) { if (!byGroup.has(s.g)) byGroup.set(s.g, []); byGroup.get(s.g).push(s) }
      return (
        <Sec key="stanzas" id="dufa-stanzas" title={SECTION_NAMES.stanzas} note={`${d.stanzas.length} 首诗章与章只换几个字。这里只当索引；读诗页上诗题下点「叠章 · 对照」，可看各章换了哪几个字。`}>
          {[...byGroup.entries()].map(([g, list]) => (
            <div key={g} className="dufa-group">
              <h3 className="dufa-sub">{g}<small>{list.length} 首</small></h3>
              <ul className="dufa-stanzas">
                {list.map((s, i) => (
                  <li key={i}>
                    <Link to={s.h} className="dufa-stanzas__t">{s.t}</Link>
                    <span className="dufa-stanzas__n">{s.n} 章{s.partial ? ' · 部分章叠' : ''}</span>
                    {s.swaps?.length > 0 && <span className="dufa-stanzas__swaps">换了：{s.swaps.join(' ')}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Sec>
      )
    },
    evidence: () => <CardGroup key="evidence" id="dufa-evidence" ix={ixOf('evidence')} cards={cards} daodu={d.daodu} />,
    tricks: () => <CardGroup key="tricks" id="dufa-tricks" ix={ixOf('tricks')} cards={cards} />,
    dissect: () => (
      <Sec key="dissect" id="dufa-dissect" title={SECTION_NAMES.dissect}>
        {d.dissect.map((x) => (
          <div key={x.ch} className="dufa-dissect">
            <h3 className="dufa-sub">{x.h ? <Link to={x.h}>{x.t || `第 ${x.ch} 卷`}</Link> : x.t}</h3>
            <dl className="dufa-dl">
              {x.says && <><dt>它说了什么</dt><dd>{x.says}</dd></>}
              {x.leans?.length > 0 && (
                <><dt>它靠的史料</dt><dd>
                  <ul className="dufa-leans">
                    {x.leans.map((l, i) => (
                      <li key={i}>{l.note}{l.at && <> <Link to={l.at.h} className="dufa-leans__go">{l.at.o ? `${l.at.t} ›` : '去看 ›'}</Link></>}</li>
                    ))}
                  </ul>
                </dd></>
              )}
              {x.swap && <><dt>它偷换了什么</dt><dd>{x.swap}</dd></>}
              {x.spot && <><dt>怎么看穿</dt><dd>{x.spot}</dd></>}
            </dl>
          </div>
        ))}
      </Sec>
    ),
    flaws: () => (
      <Sec key="flaws" id="dufa-flaws" title={SECTION_NAMES.flaws}>
        {flawGroups.map(([kind, list]) => (
          <div key={kind} className="dufa-group">
            <h3 className="dufa-sub">{FLAW_KINDS[kind] || kind}<small>{list.length} 处</small></h3>
            <More items={list} render={(f, i) => (
              <div key={i} className="dufa-flaw">
                <Spot at={f.at} self compact />
                {f.note && <p className="dufa-flaw__note">{f.note}</p>}
                {f.basis?.at && <div className="dufa-flaw__basis"><span className="dufa-xref__role">依据</span><Spot at={f.basis.at} self compact /></div>}
                {f.basis?.quote && (
                  <div className="dufa-flaw__basis">
                    <span className="dufa-xref__role">依据 · 站内导读原话</span>
                    <blockquote className="base-quote__text base-quote__text--soft">{f.basis.quote}</blockquote>
                    {d.daodu && <Link to={d.daodu.h} className="base-quote__go">读书级导读 ›</Link>}
                  </div>
                )}
                {f.trick && cards[f.trick] && <CardChip k={f.trick} cards={cards} onCard={onCard} label={`手法 · ${cards[f.trick].name}`} />}
              </div>
            )} />
          </div>
        ))}
      </Sec>
    ),
  }

  const howto = d.howtoCard && cards[d.howtoCard]
  return (
    <div className={`base-page dufa-page ${forgery ? 'dufa-page--forgery' : ''}`}>
      <div className="base-page__crumbs">
        {d.home && <Link to={d.home}>{d.id === 'yijing' ? '← 易经首页' : d.homeSingle ? `← 读《${d.t}》` : `← 《${d.t}》目录`}</Link>}
        {d.id === 'yijing' && <Link to="/hexagrams">六十四卦</Link>}
      </div>
      <header className="page-header dufa-head">
        <h1 className="page-title">《{d.t}》· 读法</h1>
        {d.howto && <p className="book-howto"><span className="book-howto__tag">读法</span>{d.howto}</p>}
        {d.med && <MedNote />}
        {(forgery || d.dub) && <p className="dubious-badge dufa-dubious">⚠ 托名·真伪存疑：学界多判为现代伪作。本站作文献批判材料研读，非处世权术教程。</p>}
        {howto && (
          <div className="dufa-howto">
            <p className="dufa-howto__name">{howto.name}</p>
            {howto.brief && <p className="dufa-howto__brief">{howto.brief}</p>}
            <CardChip k={d.howtoCard} cards={cards} onCard={onCard} label="读全文" />
          </div>
        )}
        {d.layers?.length > 0 && (
          <div className="dufa-layers">
            <p className="dufa-layers__title">这本书的文字分几层</p>
            <ul>
              {d.layers.map((l) => (
                <li key={l.key}>
                  <span className="dufa-layers__name">{l.name}</span>
                  {l.note && <span className="dufa-layers__note">{l.note}</span>}
                  {l.cards?.length > 0 && <span className="base-chips">{l.cards.map((k) => <CardChip key={k} k={k} cards={cards} onCard={onCard} />)}</span>}
                </li>
              ))}
            </ul>
            <p className="dufa-layers__app">说话人、分节、论证步骤、段旨与筛读也叠在网站的阅读页上（设置 › 读法层 可开关）；整套分层版式（缩进）在「观象 · 书桌」App 的阅读器里。<Link to="/apps">两个 App ›</Link></p>
          </div>
        )}
      </header>
      {nav.length > 1 && (
        <nav className="dufa-nav" aria-label="这一页的各节">
          <ul className="base-toc">
            {nav.map(([id, t]) => (
              <li key={id}>
                <a href={`#${id}`} onClick={(e) => {
                  e.preventDefault()
                  try { window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${id}`) } catch { /* 地址栏改不了也照样跳 */ }
                  jumpTo(id)
                }}>{t}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {d.s.map((k) => sections[k]?.())}
      {stack.length > 0 && (
        <StudyCardDrawer stack={stack} cards={cards} daodu={d.daodu} site={site} seal={forgery ? '伪' : '读'} onOpen={pushCard} onBack={popCard} onClose={closeCard} />
      )}
    </div>
  )
}

/** 伪书的证据卡 / 手法卡:整张摊开(不进抽屉),不编号、不叫「技巧」——照数据的题名与原字。 */
function CardGroup({ id, ix, cards, daodu }) {
  if (!ix) return null
  return (
    <Sec id={id} title={ix.title} note={ix.note}>
      <div className="dufa-cards">
        {ix.items.map((it, i) => {
          const c = cards[it.card]
          return (
            <div key={i} className="dufa-cards__one">
              <p className="dufa-cards__name">{c?.name || it.title}</p>
              <CardBody card={c} cards={cards} daodu={daodu} />
            </div>
          )
        })}
      </div>
    </Sec>
  )
}
