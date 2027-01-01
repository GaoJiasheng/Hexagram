import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { useSettings } from '../yijing/SettingsContext.jsx'
import {
  getBookmarkRecs, getCorpusMarks, getCorpusNotes, getDivinations, getHighlights, getNotes, getProgress, getReadDays, getReadPos, getStudyList, getStudyStats, saveChapterMarks, setInStudyList,
} from '../yijing/storage.js'
import { STUDY_BOOKS, STUDY_GROUPS, accentVar, bookOfSection, placeOf, studyBook } from './books.js'
import { bookProgress, cheng, overall, percent } from './progress.js'
import { SCENE_ALT, lineOfDay, sceneOf } from './scene.js'
import BookCover from './BookCover.jsx'
import SchoolAvatar from '../auth/SchoolAvatar.jsx'
import { progressContext } from './settle.js'
import ReadTime from './ReadTime.jsx'
import { recentReads } from '../reading/readStats.js'
import { LEARN_TOPICS } from '../yijing/learnTopics.js'
import './shufang.css'

// 我的书房(2027-01-01,owner:读者要看得到自己读了多少,但只统计自己挑的书;页面要雅,不打扰人)。
// 同日 owner 又定:研读统计并进来,一页看完「读到哪里」与「读了多久」(ReadTime.jsx),/stats 转到这里。
// 规则在 progress.js,书桌同一套。这一页不弹窗、不催、不排名。

// 2027-01-01 晚 owner 嫌素,重画:页头一幅按钟点换天光的书斋(scene.js),书单摆成一架线装书(BookCover.jsx)。
const MINGJU = () => import('../../data/mingju.json')
// 还什么都没读过的人,先摆四本在架上给他挑
const STARTERS = ['tangshi:tangshi300', 'ru:lunyu', 'dao:daodejing', 'yijing:hexagrams']

function useDark(theme) {
  const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null
  const [sys, setSys] = useState(!!mq?.matches)
  useEffect(() => {
    if (!mq) return undefined
    const on = (e) => setSys(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [mq])
  return theme === 'dark' || ((!theme || theme === 'system') && sys)
}

function Scene({ dark }) {
  const key = sceneOf(new Date().getHours(), dark)
  return <img className="shufang-scene" src={`/scene/shufang-${key}.webp`} width="1440" height="712" alt={SCENE_ALT[key]} />
}

// 案头一句:书单里的书,一天一句
function DeskLine({ books }) {
  const [all, setAll] = useState(null)
  useEffect(() => { let on = true; MINGJU().then((m) => on && setAll(m.default)).catch(() => {}); return () => { on = false } }, [])
  const keys = useMemo(() => new Set(books.map((b) => b.key)), [books])
  const d = new Date()
  const m = all && lineOfDay(all, keys, Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5))
  const at = m && placeOf(m.corpus, m.slug, m.ch)
  if (!at) return null
  return <Link to={at.href} className="shufang-line"><q>{m.q}</q><span>{m.label}</span></Link>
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

// 接着读:书单里最近读的那一本,哪台设备上读的都算。上次那一章已经读完的,往后找第一章没读的
function nextUp(books, prog) {
  const pos = getReadPos()
  for (const r of recentReads(getReadDays())) {
    const book = bookOfSection(r.corpus, r.slug)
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

// 进度条:总的一条用墨,一本书用它自己的颜色;读了一点就看得见一点
function Bar({ f, color }) {
  return <span className="shufang-bar" aria-hidden="true" style={color ? { '--bar': color } : undefined}><i style={{ width: f > 0 ? `max(4px, ${Math.min(1, f) * 100}%)` : 0 }} /></span>
}

// 收藏、划线与批注:全站的放到一处,新的在前。划线与书桌是同一份,那边划的也在
function collectKept() {
  const from = (kind) => (m) => { const at = placeOf(m.corpus, m.slug, m.ch); return at && { kind, at: m.at || '', text: m.text || m.snippet, sub: m.text ? m.snippet : '', place: at } }
  const hex = getBookmarkRecs().map(({ id, at }) => ({ kind: '收藏', at, text: `第 ${id} 卦`, sub: '', place: placeOf('yijing', 'hexagrams', id) }))
  const marks = [...Object.values(getCorpusMarks()).map(from('收藏')).filter(Boolean), ...hex]
  // 早先写在整卦上的笔记(写入面已下线)也列进来,别让人找不到
  const guaNotes = Object.entries(getNotes()).filter(([, n]) => n?.text).map(([id, n]) => ({ kind: '笔记', at: n.updatedAt || '', text: n.text, sub: '', place: placeOf('yijing', 'hexagrams', Number(id)) })).filter((n) => n.place)
  const notes = [...Object.values(getCorpusNotes()).map(from('批注')).filter(Boolean), ...guaNotes]
  const lines = Object.values(getHighlights()).map((h) => {
    const at = placeOf(h.corpus, h.slug, h.ch)
    return at && { kind: h.note ? '批注' : '划线', at: h.at || '', text: h.note || h.text, sub: h.note ? h.text : '', place: at }
  }).filter(Boolean)
  return { marks, notes: [...notes, ...lines.filter((l) => l.kind === '批注')], lines: lines.length, all: [...marks, ...notes, ...lines].sort((a, b) => b.at.localeCompare(a.at)) }
}

const KEPT = 6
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
  // 同步回来(别的设备、书桌上读的与划的):整页按新数据重算
  const [rev, setRev] = useState(0)
  useEffect(() => {
    const on = () => { setList(getStudyList()); setCtx(progressContext()); setRev((n) => n + 1) }
    window.addEventListener('gx:sync-complete', on)
    return () => window.removeEventListener('gx:sync-complete', on)
  }, [])

  const books = useMemo(() => STUDY_BOOKS.filter((b) => list[b.key]).sort((a, b) => (list[a.key].at || '').localeCompare(list[b.key].at || '')), [list])
  const prog = useMemo(() => new Map(books.map((b) => [b.key, bookProgress(b, ctx)])), [books, ctx])
  const kept = useMemo(collectKept, [rev])
  // 易经那一组自己的两样:推演记录、学堂读到第几篇(/me)
  const yi = useMemo(() => { const r = getProgress()?.read || {}; return { div: getDivinations().length, learn: LEARN_TOPICS.filter((t) => r[t.id]).length } }, [])
  const unsaved = useMemo(() => { const s = getStudyStats(); return !s.exported && s.total >= 8 ? s.total : 0 }, [])
  // 读过、还没放进书单的:按读的时间多少排,挑书时先给出来
  const seen = useMemo(() => {
    const m = new Map()
    for (const [id, r] of ctx.recs) { const [c, s] = id.split('|'); const b = bookOfSection(c, s); if (b) m.set(b.key, (m.get(b.key) || 0) + r.sec) }
    return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => studyBook(k))
  }, [ctx])

  const dark = useDark(settings.theme)
  const fOf = (b) => { const p = prog.get(b.key); return p?.chars ? p.read / p.chars : 0 }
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
      <header className="shufang-top">
        <Scene dark={dark} />
        <div className="shufang-plaque">
          {user && <span className="shufang-plaque__avatar"><SchoolAvatar seed={user.avatarSeed} size={76} /></span>}
          <div className="shufang-plaque__text">
            <h1 className="shufang__title">{user?.displayName ? `${user.displayName}的书房` : '我的书房'}</h1>
            {books.length > 0
              ? <p className="shufang-plaque__sum">架上 {books.length} 部{done > 0 ? `，读完 ${done} 部` : ''}</p>
              : <p className="shufang-plaque__sum">把打算读的书放上架，这里就会记下每一本读到哪里。没放进来的不统计。</p>}
          </div>
        </div>
        {books.length > 0 && (
          <div className="shufang-total" role="img" aria-label={`架上的书合计读了 ${percent(f)}`}>
            <span className="shufang-total__n">{percent(f)}</span>
            <span className="shufang-total__side">
              <span className="shufang-total__label">合计{f > 0 ? `读了${cheng(f)}` : '还没翻开'}</span>
              <Bar f={f} />
            </span>
          </div>
        )}
      </header>

      {next && (
        <Link to={next.href} className="shufang-next">
          <BookCover book={next.book} f={fOf(next.book)} small />
          <span className="shufang-next__text">
            <span className="shufang-next__tag">接着读</span>
            <span className="shufang-next__title">{next.book.title}</span>
            <span className="shufang-next__at">{[next.label, fOf(next.book) > 0 ? `已读 ${percent(fOf(next.book))}` : '初展卷'].filter(Boolean).join(' · ')}</span>
            <Bar f={fOf(next.book)} color={accentVar(next.book.corpus)} />
          </span>
          <span className="shufang-next__go" aria-hidden="true">›</span>
        </Link>
      )}
      {books.length > 0 && <DeskLine books={books} />}

      <section className="shufang-list" aria-label="书单">
        <div className="shufang-list__head">
          <h2 className="shufang__h2">{books.length ? '书架' : '先放几本'}</h2>
          <button type="button" className="shufang-edit__btn" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? '收起' : books.length ? '调整书单' : '自己挑书'}</button>
        </div>
        {editing && <Picker list={list} onToggle={toggle} />}
        <div className="shufang-shelf">
          {books.map((b) => {
            const p = prog.get(b.key)
            const isOpen = open === b.key
            return (
              <Fragment key={b.key}>
                <button type="button" className={`shufang-vol ${isOpen ? 'is-open' : ''}`} aria-expanded={isOpen} aria-label={`${b.title}，读了 ${percent(fOf(b))}，${p.done} ${b.unit}，共 ${p.count} ${b.unit}`} onClick={() => setOpen(isOpen ? '' : b.key)}>
                  <span className="shufang-vol__stand"><BookCover book={b} f={fOf(b)} finished={p.finished} /></span>
                  <span className="shufang-vol__title">{b.title}</span>
                  <span className="shufang-vol__pct">{percent(fOf(b))}</span>
                  <Bar f={fOf(b)} color={accentVar(b.corpus)} />
                  <span className="shufang-vol__n">{p.done} / {p.count} {b.unit}</span>
                </button>
                {isOpen && <Chapters book={b} p={p} onMark={mark} />}
              </Fragment>
            )
          })}
          {(books.length ? [] : [...new Set([...seen, ...STARTERS.map(studyBook).filter(Boolean)])].slice(0, 6)).map((b) => (
            <button key={b.key} type="button" className="shufang-vol shufang-vol--offer" aria-label={`把《${b.title}》放上书架`} onClick={() => toggle(b.key, true)}>
              <span className="shufang-vol__stand"><BookCover book={b} /></span>
              <span className="shufang-vol__title">{b.title}</span>
              <span className="shufang-vol__n">＋ 放上架</span>
            </button>
          ))}
          <span className="shufang-shelf__rest" aria-hidden="true" />
        </div>
      </section>

      {offered.length > 0 && editing && (
        <p className="shufang-offer">
          <span>读过的书</span>
          {offered.map((b) => <button key={b.key} type="button" className="shufang-offer__btn" onClick={() => toggle(b.key, true)}>＋ {b.title}</button>)}
        </p>
      )}
      <ReadTime rev={rev} shared={user ? settings.shareReading !== false : undefined} />

      {kept.all.length > 0 && (
        <section className="shufang-kept" aria-label="收藏、划线与批注">
          <h2 className="shufang__h2">收藏、划线与批注</h2>
          <ul>
            {(allKept ? kept.all : kept.all.slice(0, KEPT)).map((k, i) => (
              <li key={i} style={{ '--accent': accentVar(k.place.book.corpus) }}>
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
        <span>收藏 <b>{kept.marks.length}</b></span><span>批注 <b>{kept.notes.length}</b></span>
        <Link to="/zhaji">划线 <b>{kept.lines}</b> ›</Link>
        <Link to="/me">易经推演记录 <b>{yi.div}</b> ›</Link>
        <Link to="/me#xuetang">学堂 <b>{yi.learn} / {LEARN_TOPICS.length}</b> ›</Link>
      </p>
      <p className="shufang-note">
        一章停够了时间、又读到了末尾，就算读过；算错了，点开那本书可以自己改。
        {user ? '书单和读过的章跟着账号走。' : '现在只记在这台设备上，登录后跟着账号走。'}
        {!user && unsaved > 0 && `已经攒了 ${unsaved} 处收藏与批注，可在设置的「数据管理」里导出一份备份。`}
      </p>
    </div>
  )
}

