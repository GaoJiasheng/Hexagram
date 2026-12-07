import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { BaihuaArticle } from '../reader/BaihuaBlock.jsx'
import FontScaleControl from '../reader/FontScaleControl.jsx'
import FontFamilyControl from '../reader/FontFamilyControl.jsx'
import HomeSeal from './HomeSeal.jsx'
import { useBookAccess, useBook } from './useBooks.js'
import BooksGate from './BooksGate.jsx'
import { loadArticle, loadOverview } from './bookContent.js'
import { bookStatus, getBookRead, markOpened, markScroll } from './bookProgress.js'
import './books.css'

// 观书文章页(总览 / 章):左目录 + 右文章;手机上目录收成一行「目录 ▾」。
// 2026-12 打磨:章题头、读到几成的细条、滚到章末记读完、回到上次读到的位置、←/→ 翻章、总览 ↔ 第一章互通。
const FOOT = '— 观书 · 读后消化，只代表读时所得；引文出处见文中。—'

export function neighbors(chapters, isOverview, chapter) {
  const idx = isOverview ? -1 : chapters.findIndex((c) => String(c.no) === String(chapter))
  const prev = isOverview ? null : idx > 0 ? { no: chapters[idx - 1].no, title: chapters[idx - 1].title } : { no: 0, title: '全书总览' }
  const next = isOverview ? (chapters[0] ? { no: chapters[0].no, title: chapters[0].title } : null)
    : idx >= 0 && idx < chapters.length - 1 ? { no: chapters[idx + 1].no, title: chapters[idx + 1].title } : null
  return { idx, prev, next }
}

// 一篇大约几分钟(按汉字数,每分钟 450 字,与书桌同一个算法)
function minutesOf(data) {
  if (!data) return 0
  let n = 0
  const add = (s) => { if (typeof s === 'string') n += (s.match(/[㐀-鿿]/g) || []).length }
  add(data.centralIdea)
  for (const b of data.blocks || []) { add(b.text); add(b.original); for (const it of b.items || []) add(typeof it === 'string' ? it : it?.text || it?.title) }
  return Math.max(1, Math.round(n / 450))
}

export default function BookArticlePage({ kind }) {
  const { slug, chapter } = useParams()
  const nav = useNavigate()
  const access = useBookAccess()
  const { book, state } = useBook(slug, access)
  const isOverview = kind === 'overview'
  const ch = isOverview ? 0 : Number(chapter)
  // 正文按需拉取(见 bookContent.js:全量打包曾超 Cloudflare 单文件上限)。undefined = 取着;null = 没取到
  const [data, setData] = useState(undefined)
  const [retry, setRetry] = useState(0)
  const [pct, setPct] = useState(0)
  const [resumeAt, setResumeAt] = useState(null)
  const mainRef = useRef(null)
  useEffect(() => {
    let alive = true
    setData(undefined)
    const p = isOverview ? loadOverview(slug) : loadArticle(slug, chapter)
    p.then((d) => { if (alive) setData(d || null) })
    return () => { alive = false }
  }, [slug, chapter, isOverview, retry])
  const chMeta = book && !isOverview && (book.chapters || []).find((c) => String(c.no) === String(chapter))
  usePageTitle(state === 'ready' && book ? `${isOverview ? '全书总览' : (chMeta ? chMeta.title : '第' + chapter + '章')} · ${book.title}` : null, state === 'ready' ? '观象' : '观象 · 古籍研读站')

  // 打开即记「上次读到这一章」;上次在这一章读到一半(5%–90%)就给一个「回到上次读到的位置」
  useEffect(() => {
    if (state !== 'ready' || !book || !data) return
    const prevPos = getBookRead(slug)?.pos?.[String(ch)]
    setResumeAt(prevPos > 0.05 && prevPos < 0.9 ? prevPos : null)
    markOpened(slug, ch)
    setPct(0)
  }, [state, book, data, slug, ch])

  // 滚动:顶上细条跟着走;停下 600 毫秒记一次读到几成(到章末记读完)
  useEffect(() => {
    if (!data) return undefined
    let t = null
    const measure = () => {
      const el = mainRef.current
      if (!el) return 0
      const r = el.getBoundingClientRect()
      const span = r.height - window.innerHeight * 0.6
      return span <= 0 ? 1 : Math.max(0, Math.min(1, -r.top / span))
    }
    const onScroll = () => {
      const p = measure()
      setPct(p)
      if (p > 0.08) setResumeAt(null)
      clearTimeout(t)
      t = setTimeout(() => markScroll(slug, ch, p), 600)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); clearTimeout(t) }
  }, [data, slug, ch])

  const chapters = book?.chapters || []
  const { prev, next } = neighbors(chapters, isOverview, chapter)
  const hrefOf = (no) => (Number(no) === 0 ? `/books/${slug}/overview` : `/books/${slug}/${no}`)

  // ←/→ 翻章(输入框里不截获;带修饰键的留给浏览器)
  useEffect(() => {
    if (!book) return undefined
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return
      const tag = (e.target?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return
      if (e.key === 'ArrowLeft' && prev) { e.preventDefault(); nav(hrefOf(prev.no)) }
      if (e.key === 'ArrowRight' && next) { e.preventDefault(); nav(hrefOf(next.no)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }) // 每次渲染重挂:prev/next 随章变

  // 门面必须放在**所有 hook 之后** —— 提前 return 会让下次渲染的 hook 数量对不上
  // (「Rendered more hooks than during the previous render」,整页白屏,站里踩过)。
  if (state !== 'ready') return <BooksGate state={state} />

  if (!book) return <div className="book-home" data-site="portal"><div className="books-topbar books-topbar--end"><HomeSeal /></div><p className="books-empty">没有这本书。<Link to="/books">返回书房</Link></p></div>
  if (!isOverview && !chMeta) return <div className="book-home" data-site="portal"><div className="books-topbar books-topbar--end"><HomeSeal /></div><p className="books-empty">这本书没有第{chapter}章。<Link to={`/books/${slug}`}>回到《{book.title}》</Link></p></div>

  const st = bookStatus(book)
  const curLabel = isOverview ? '全书总览' : `第${chapter}章`
  const tocItem = (no, title) => {
    const n = Number(no)
    const cur = n === ch
    const cls = 'book-article__tocitem' + (cur ? ' is-cur' : '') + (st.doneSet.has(n) ? ' is-done' : '')
    return (
      <Link key={no} to={hrefOf(no)} className={cls} aria-current={cur ? 'page' : undefined}>
        {n > 0 && <span className="book-article__tocno">{no}</span>}{title}
        {st.doneSet.has(n) && !cur && <span className="book-article__tocdone" aria-label="读完">✓</span>}
      </Link>
    )
  }
  const toc = (
    <>
      {tocItem(0, '全书总览')}
      <div className="book-article__tocsep" />
      {chapters.map((c) => tocItem(c.no, c.title))}
    </>
  )

  return (
    <div className="book-article" data-site="portal" style={{ '--book-accent': book.accent }}>
      <div className="book-article__bar" aria-hidden="true"><span style={{ transform: `scaleX(${pct})` }} /></div>
      <div className="books-topbar book-article__topbar">
        <Link to={`/books/${slug}`} className="book-article__back">← {book.title}</Link>
        <div className="book-article__topbar-right">
          <FontFamilyControl />
          <FontScaleControl />
          <HomeSeal />
        </div>
      </div>

      <aside className="book-article__toc" aria-label="目录">{toc}</aside>
      <details className="book-article__toc-m">
        <summary>目录 · {curLabel}<span className="book-article__toc-m-n">{isOverview ? '' : ` / 共 ${chapters.length} 章`}</span></summary>
        <nav className="book-article__toc-m-list" onClick={(e) => { if (e.target.closest('a')) e.currentTarget.parentElement.open = false }}>{toc}</nav>
      </details>

      <article className="book-article__main baihua-page" ref={mainRef}>
        <header className="book-article__head">
          <div className="book-article__kicker">{isOverview ? `一篇文章读懂《${book.title}》` : `第${chapter}章 · 共 ${chapters.length} 章`}</div>
          <h1 className="book-article__title">{isOverview ? (data?.title || '全书总览') : chMeta.title}</h1>
          {data && <div className="book-article__meta">约 {minutesOf(data)} 分钟{st.doneSet.has(ch) ? ' · 读过' : ''}</div>}
        </header>
        {resumeAt != null && (
          <button type="button" className="book-article__resume"
            onClick={() => {
              const el = mainRef.current
              if (el) {
                const r = el.getBoundingClientRect()
                window.scrollTo({ top: window.scrollY + r.top + resumeAt * (r.height - window.innerHeight * 0.6), behavior: 'smooth' })
              }
              setResumeAt(null)
            }}>
            上次读到 {Math.round(resumeAt * 100)}% · 回到那里 ↓
          </button>
        )}
        {data === undefined ? (
          <p className="route-loading">⋯</p>
        ) : data === null ? (
          <div className="books-empty">
            <p>这一篇没取到。</p>
            <button type="button" className="books-tag" onClick={() => setRetry((r) => r + 1)}>重试</button>
          </div>
        ) : (
          <BaihuaArticle data={{ ...data, hero: isOverview ? data.hero : null, foot: FOOT }} />
        )}
        {data && (
          <nav className="book-article__nav" aria-label="翻章">
            {prev ? <Link to={hrefOf(prev.no)} className="book-article__nav-prev"><small>{prev.no === 0 ? '回到总览' : '上一章'}</small>{prev.title}</Link> : <span />}
            {next ? <Link to={hrefOf(next.no)} className="book-article__nav-next"><small>{isOverview ? '从第一章读起' : '下一章'}</small>{next.title}</Link>
              : <Link to={`/books/${slug}`} className="book-article__nav-next"><small>全书读完</small>回到书主页看脑图</Link>}
          </nav>
        )}
      </article>
    </div>
  )
}
