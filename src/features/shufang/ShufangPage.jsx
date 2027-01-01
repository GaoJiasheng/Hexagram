import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useSettings } from '../yijing/SettingsContext.jsx'
import {
  getBookmarks, getCorpusMarks, getCorpusNotes, getDivinations, getHighlights, getNotes, getProgress, getReadPos, getReadRecent, getStudyList, getStudyStats, saveChapterMarks, setInStudyList,
} from '../yijing/storage.js'
import { STUDY_BOOKS, STUDY_GROUPS, accentVar, bookOfSection, placeOf, studyBook } from './books.js'
import { bookProgress, cheng, overall, percent } from './progress.js'
import { progressContext } from './settle.js'
import ReadTime from './ReadTime.jsx'
import { LEARN_TOPICS } from '../yijing/learnTopics.js'
import './shufang.css'

// 我的书房(2027-01-01,owner:读者要看得到自己读了多少,但只统计自己挑的书;页面要雅,不打扰人)。
// 同日 owner 又定:研读统计并进来,一页看完「读到哪里」与「读了多久」(ReadTime.jsx),/stats 转到这里。
// 规则在 progress.js,书桌同一套。这一页不弹窗、不催、不排名。
const R = 62
const LEN = 2 * Math.PI * R

function Ring({ f, empty }) {
  return (
    <div className="shufang-ring" role="img" aria-label={empty ? '书单还空着' : `合计读了 ${percent(f)}`}>
      <svg viewBox="0 0 140 140" aria-hidden="true">
        <circle cx="70" cy="70" r={R} className="shufang-ring__base" />
        {f > 0 && <circle cx="70" cy="70" r={R} className="shufang-ring__ink" strokeDasharray={`${Math.max(f * LEN, 3)} ${LEN}`} transform="rotate(-90 70 70)" />}
      </svg>
      <span className="shufang-ring__text">{empty ? '' : cheng(f)}</span>
    </div>
  )
}

function Strip({ cells }) {
  return (
    <span className="shufang-strip" aria-hidden="true">
      {cells.map((c) => (
        <i key={c.key} className={c.v === 1 ? 'is-read' : undefined} style={c.v > 0 && c.v < 1 ? { '--f': `${Math.round(c.v * 100)}%` } : undefined} data-part={c.v > 0 && c.v < 1 ? '' : undefined} />
      ))}
    </span>
  )
}

// 展开一本书:逐章一格,点一下标成读过,再点划掉
function Chapters({ book, p, onMark }) {
  const all = p.cells.every((c) => c.v === 1)
  return (
    <div className="shufang-chapters">
      <div className="shufang-chapters__bar">
        <span>点一格，标成读过；再点一下划掉。</span>
        <button type="button" className="btn-text" onClick={() => onMark(p.cells, !all)}>{all ? '全部划掉' : '全部标成读过'}</button>
      </div>
      {book.sections.map((s) => (
        <div key={s.slug} className="shufang-chapters__group">
          {s.label && <span className="shufang-chapters__label">{s.label}</span>}
          <div className="shufang-chapters__grid">
            {p.cells.filter((c) => c.slug === s.slug).map((c) => (
              <button key={c.key} type="button" className={`shufang-ch ${c.v === 1 ? 'shufang-ch--read' : ''}`} aria-pressed={c.v === 1}
                aria-label={placeOf(c.corpus, c.slug, c.ch)?.label} onClick={() => onMark([c], c.v !== 1)}>{c.ch}</button>
            ))}
          </div>
        </div>
      ))}
      <Link to={book.href} className="shufang-chapters__go">去这本书 ›</Link>
    </div>
  )
}

function Picker({ list, onToggle }) {
  // 手机上一百本全摊开太长:先只展开已经挑过书的那几组(只在打开时定一次,免得关掉一本就整组收起)
  const [opened] = useState(() => new Set(STUDY_GROUPS.filter((g) => window.innerWidth > 560 || g.books.some((b) => list[b.key])).map((g) => g.key)))
  return (
    <div className="shufang-picker">
      {STUDY_GROUPS.map((g) => (
        <details key={g.key} className="shufang-picker__group" open={opened.has(g.key)}>
          <summary className="shufang-picker__title" style={{ '--accent': accentVar(g.key) }}>{g.label}<span>{g.books.length} 部</span></summary>
          <div className="shufang-picker__books">
            {g.books.map((b) => {
              const on = !!list[b.key]
              return (
                <label key={b.key} className="shufang-picker__row">
                  <span className="shufang-picker__book">{b.title}</span>
                  <button type="button" role="switch" className={`switch switch--sm ${on ? 'switch--on' : ''}`} aria-checked={on}
                    aria-label={`把《${b.title}》放进书单`} onClick={() => onToggle(b.key, !on)}>
                    <span className="switch__knob" aria-hidden="true" />
                  </button>
                </label>
              )
            })}
          </div>
        </details>
      ))}
    </div>
  )
}

// 接着读:书单里最近读的那一本。上次那一章已经读完的,往后找第一章没读的
function nextUp(books, prog) {
  const pos = getReadPos()
  for (const r of getReadRecent()) {
    const book = r?.slug && bookOfSection(r.corpus, r.slug)
    if (!book || !books.includes(book)) continue
    const p = prog.get(book.key)
    if (p.finished) continue
    const at = p.cells.findIndex((c) => c.slug === r.slug && String(c.ch) === String(r.ch))
    const c = at >= 0 && p.cells[at].v < 1 ? p.cells[at] : p.cells.slice(Math.max(0, at)).find((x) => x.v < 1) || p.cells.find((x) => x.v < 1)
    if (!c) continue
    const place = placeOf(c.corpus, c.slug, c.ch)
    const q = pos[c.slug]
    const seg = !book.index?.singlePage && c.corpus !== 'yijing' && q && Number(q.ch) === c.ch && q.seg > 0 ? `?seg=${q.seg}` : ''
    return { book, label: p.count > 1 ? place.label : '', href: `${place.href}${seg}` }
  }
  return null
}

// 收藏与批注:全站的放到一处,新的在前
function collectKept() {
  const from = (kind) => (m) => { const at = placeOf(m.corpus, m.slug, m.ch); return at && { kind, at: m.at || '', text: m.text || m.snippet, sub: m.text ? m.snippet : '', place: at } }
  const hex = getBookmarks().map((id) => ({ kind: '收藏', at: '', text: `第 ${id} 卦`, sub: '', place: placeOf('yijing', 'hexagrams', id) }))
  const marks = [...Object.values(getCorpusMarks()).map(from('收藏')).filter(Boolean), ...hex]
  // 早先写在整卦上的笔记(写入面已下线)也列进来,别让人找不到
  const guaNotes = Object.entries(getNotes()).filter(([, n]) => n?.text).map(([id, n]) => ({ kind: '笔记', at: n.updatedAt || '', text: n.text, sub: '', place: placeOf('yijing', 'hexagrams', Number(id)) })).filter((n) => n.place)
  const notes = [...Object.values(getCorpusNotes()).map(from('批注')).filter(Boolean), ...guaNotes]
  return { marks, notes, all: [...marks, ...notes].sort((a, b) => b.at.localeCompare(a.at)) }
}

const KEPT = 5
export default function ShufangPage() {
  usePageTitle('我的书房')
  // 老地址 /stats 转来的带 #shichang:直接落到「读了多久」
  useEffect(() => { if (window.location.hash === '#shichang') document.getElementById('shichang')?.scrollIntoView({ block: 'start' }) }, [])
  const { user } = useAuth()
  const { settings } = useSettings()
  const [list, setList] = useState(getStudyList)
  const [ctx, setCtx] = useState(progressContext)
  const [open, setOpen] = useState('')
  const [editing, setEditing] = useState(false)
  const [allKept, setAllKept] = useState(false)

  const books = useMemo(() => STUDY_BOOKS.filter((b) => list[b.key]).sort((a, b) => (list[a.key].at || '').localeCompare(list[b.key].at || '')), [list])
  const prog = useMemo(() => new Map(books.map((b) => [b.key, bookProgress(b, ctx)])), [books, ctx])
  const kept = useMemo(collectKept, [])
  // 易经那一组自己的两样:推演记录、学堂读到第几篇(/me)
  const yi = useMemo(() => { const r = getProgress()?.read || {}; return { div: getDivinations().length, learn: LEARN_TOPICS.filter((t) => r[t.id]).length } }, [])
  const unsaved = useMemo(() => { const s = getStudyStats(); return !s.exported && s.total >= 8 ? s.total : 0 }, [])
  const lines = useMemo(() => Object.keys(getHighlights()).length, [])
  // 读过、还没放进书单的:按读的时间多少排,挑书时先给出来
  const seen = useMemo(() => {
    const m = new Map()
    for (const [id, r] of ctx.recs) { const [c, s] = id.split('|'); const b = bookOfSection(c, s); if (b) m.set(b.key, (m.get(b.key) || 0) + r.sec) }
    return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => studyBook(k))
  }, [ctx])

  const progs = [...prog.values()]
  const f = overall(progs)
  const done = progs.filter((p) => p.finished).length
  const next = nextUp(books, prog)
  const offered = seen.filter((b) => !list[b.key]).slice(0, 6)
  const toggle = (key, on) => setList({ ...setInStudyList(key, on) })
  const mark = (cells, read) => { saveChapterMarks(cells.filter((c) => (c.v === 1) !== read).map((c) => [c.key, read])); setCtx(progressContext()) }

  return (
    <div className="page-content shufang">
      <div className="basics-breadcrumb"><Link to="/" className="basics-breadcrumb__link">← 诸学门户</Link></div>
      <h1 className="shufang__title">我的书房</h1>

      <section className="shufang-head" aria-label="合计">
        <Ring f={f} empty={!books.length} />
        {books.length ? (
          <div className="shufang-head__text">
            <p className="shufang-head__sum">书单 {books.length} 部{done > 0 ? `，读完 ${done} 部` : ''}，合计 {percent(f)}</p>
            {next && <Link to={next.href} className="shufang-head__next"><span>接着读</span>{next.book.title}{next.label ? ` · ${next.label}` : ''} ›</Link>}
          </div>
        ) : (
          <div className="shufang-head__text">
            <p className="shufang-head__sum">书单还空着</p>
            <p className="shufang-head__hint">把打算读的书放进来，这里就会记下每一本读到哪里。没放进来的书不统计。</p>
          </div>
        )}
      </section>

      {books.length > 0 && (
        <section className="shufang-list" aria-label="书单">
          {books.map((b) => {
            const p = prog.get(b.key)
            const isOpen = open === b.key
            return (
              <div key={b.key} className="shufang-book">
                <button type="button" className="shufang-book__row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : b.key)}>
                  <span className="shufang-book__line">
                    <span className="shufang-book__title">{b.title}</span>
                    {p.finished && <span className="shufang-seal">毕</span>}
                    <span className="shufang-book__n">{p.done} / {p.count} {b.unit}</span>
                  </span>
                  <Strip cells={p.cells} />
                </button>
                {isOpen && <Chapters book={b} p={p} onMark={mark} />}
              </div>
            )
          })}
        </section>
      )}

      {offered.length > 0 && (!books.length || editing) && (
        <p className="shufang-offer">
          <span>读过的书</span>
          {offered.map((b) => <button key={b.key} type="button" className="shufang-offer__btn" onClick={() => toggle(b.key, true)}>＋ {b.title}</button>)}
        </p>
      )}
      <div className="shufang-edit">
        <button type="button" className="shufang-edit__btn" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? '收起' : books.length ? '调整书单' : '挑书'}</button>
      </div>
      {editing && <Picker list={list} onToggle={toggle} />}

      <ReadTime shared={user ? settings.shareReading !== false : undefined} />

      {kept.all.length > 0 && (
        <section className="shufang-kept" aria-label="收藏与批注">
          <h2 className="shufang__h2">收藏与批注</h2>
          <ul>
            {(allKept ? kept.all : kept.all.slice(0, KEPT)).map((k, i) => (
              <li key={i}>
                <Link to={k.place.href}>
                  <span className="shufang-kept__text">{k.text}</span>
                  <span className="shufang-kept__meta">{k.kind} · {k.place.book.title}{k.text === k.place.label ? '' : ` · ${k.place.label}`}{k.sub ? ` · 「${k.sub}」` : ''}</span>
                </Link>
              </li>
            ))}
          </ul>
          {kept.all.length > KEPT && <button type="button" className="btn-text" onClick={() => setAllKept(!allKept)}>{allKept ? '收起' : `看全部 ${kept.all.length} 条`}</button>}
        </section>
      )}

      <p className="shufang-foot">
        <span>收藏 {kept.marks.length}</span><span>批注 {kept.notes.length}</span>
        <Link to="/zhaji">划线 {lines} ›</Link>
        <Link to="/me">易经推演记录 {yi.div} ›</Link>
        <Link to="/me#xuetang">学堂 {yi.learn} / {LEARN_TOPICS.length} ›</Link>
      </p>
      <p className="shufang-note">
        一章停够了时间、又读到了末尾，就算读过；算错了，点开那本书可以自己改。
        {user ? '书单和读过的章跟着账号走。' : '现在只记在这台设备上，登录后跟着账号走。'}
        {!user && unsaved > 0 && `已经攒了 ${unsaved} 处收藏与批注，可在设置的「数据管理」里导出一份备份。`}
      </p>
    </div>
  )
}

