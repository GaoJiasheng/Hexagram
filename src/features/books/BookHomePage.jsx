import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import MindTree from './MindTree.jsx'
import BookCover from './BookCover.jsx'
import ArticleDrawer from '../reader/ArticleDrawer.jsx'
import HomeSeal from './HomeSeal.jsx'
import { useBookAccess, useBook } from './useBooks.js'
import BooksGate from './BooksGate.jsx'
import CommentSection from '../comments/CommentSection.jsx'
import { loadArticle, loadMindmap, loadOverview } from './bookContent.js'
import { bookStatus, chapterLabel, markOpened } from './bookProgress.js'
import './books.css'

export default function BookHomePage() {
  const { slug } = useParams()
  const nav = useNavigate()
  const access = useBookAccess()
  const { book, state } = useBook(slug, access)
  // 正文按需拉取:140 本全量打包曾把单个 chunk 顶到 29.7 MiB、超 Cloudflare 25 MiB 上限
  const [mind, setMind] = useState(null)
  // 入口条要显示总览的 hero 标题,所以总览也提前取一次(它只有几十 KB,且与脑图并行)
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [drawer, setDrawer] = useState(null)
  // 抽屉关上(可能在里面读完了一章)后重算读况
  const [tick, setTick] = useState(0)
  usePageTitle(state === 'ready' && book ? `${book.title} · 观书` : null, state === 'ready' ? '观象' : '观象 · 古籍研读站')

  useEffect(() => {
    let alive = true
    setLoading(true)
    setMind(null)
    setOverview(null)
    loadMindmap(slug).then((d) => { if (alive) { setMind(d); setLoading(false) } })
    loadOverview(slug).then((d) => { if (alive) setOverview(d) })
    return () => { alive = false }
  }, [slug])

  // 门面必须放在**所有 hook 之后** —— 提前 return 会让下次渲染的 hook 数量对不上
  // (「Rendered more hooks than during the previous render」,整页白屏,站里踩过)。
  if (state !== 'ready') return <BooksGate state={state} />

  if (book && loading) {
    return <div className="book-home" data-site="portal"><div className="books-topbar books-topbar--end"><HomeSeal /></div><p className="route-loading">⋯</p></div>
  }

  if (!book || !mind) {
    return <div className="book-home" data-site="portal"><div className="books-topbar books-topbar--end"><HomeSeal /></div><p className="books-empty">没有这本书。<Link to="/books">返回书房</Link></p></div>
  }

  // 抽屉先开、内容随后填(ArticleDrawer 的 data 为空时自己显示载入态)
  const openOverview = () => {
    const base = { href: `/books/${slug}/overview`, brand: `一篇文章读懂《${book.title}》`, chap: '全书总览', data: overview }
    setDrawer(base)
    markOpened(slug, 0)
    if (!overview) loadOverview(slug).then((d) => setDrawer((cur) => (cur && cur.href === base.href ? { ...cur, data: d } : cur)))
  }
  const openChapter = (no) => {
    const c = (book.chapters || []).find((x) => String(x.no) === String(no))
    const base = { href: `/books/${slug}/${no}`, brand: book.title, chap: `第${no}章 · ${c ? c.title : ''}`, data: null }
    setDrawer(base)
    markOpened(slug, Number(no))
    loadArticle(slug, no).then((d) => setDrawer((cur) => (cur && cur.href === base.href ? { ...cur, data: d } : cur)))
  }
  // 普通左键 → 弹抽屉;⌘/Ctrl/Shift/中键 保留「新标签打开该 URL」的原生行为
  const soft = (e, fn) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); fn() }
  void tick
  const st = bookStatus(book)
  const total = (book.chapters || []).length
  const resumeHref = st.last == null ? `/books/${slug}/overview` : st.last === 0 ? `/books/${slug}/overview` : `/books/${slug}/${st.last}`

  return (
    <div className="book-home" data-site="portal">
      <div className="books-topbar">
        <Link to="/books" className="book-home__back">← Gavin 的书房</Link>
        <HomeSeal />
      </div>
      <div className="book-home__head">
        <BookCover className="book-home__cover" title={book.title} subtitle={book.subtitle} author={book.author} accent={book.accent} motif={book.cover?.motif} />
        <h1 className="book-home__title">{book.title}</h1>
        <div className="book-home__by">{book.subtitle ? `${book.subtitle} · ` : ''}{book.author}</div>
        <p className="book-home__one">{book.oneLine}</p>
        <div className="book-home__go">
          <Link to={resumeHref} className="book-home__resume">
            {st.last == null ? '从总览读起' : '接着读'}
            <span className="book-home__resume-sub">{st.last == null ? '一篇文章读懂全书，再逐章细读' : chapterLabel(book, st.last)}</span>
          </Link>
          {(st.doneCount > 0 || st.finished) && (
            <span className="book-home__tally">{st.finished ? `学完 · ${total} 章` : `读完 ${st.doneCount} / ${total} 章`}</span>
          )}
        </div>
      </div>

      <MindTree data={mind} onOpenChapter={(n) => n.ref && openChapter(n.ref.ch)} />

      <Link to={`/books/${slug}/overview`} className="book-overview-cta" onClick={(e) => soft(e, openOverview)}>
        <div className="book-overview-cta__t">一篇文章读懂《{book.title}》 ↗{st.doneSet.has(0) && <span className="book-overview-cta__done">读过</span>}</div>
        {overview?.hero?.headline && <div className="book-overview-cta__h">{overview.hero.headline}</div>}
      </Link>

      <div className="book-toc">
        <h2 className="book-toc__h">章节 · 逐章详读</h2>
        <div className="book-toc__list">
          {(book.chapters || []).map((c) => (
            <Link key={c.no} to={`/books/${slug}/${c.no}`}
              className={'book-toc__item' + (st.doneSet.has(Number(c.no)) ? ' is-done' : st.touchedSet.has(Number(c.no)) ? ' is-touched' : '') + (st.last === Number(c.no) ? ' is-last' : '')}
              onClick={(e) => soft(e, () => openChapter(c.no))}>
              <span className="book-toc__no">{c.no}</span>
              <span className="book-toc__t">{c.title}</span>
              <span className="book-toc__mark" aria-label={st.doneSet.has(Number(c.no)) ? '读完' : st.last === Number(c.no) ? '上次读到这里' : st.touchedSet.has(Number(c.no)) ? '读过一些' : undefined}>
                {st.doneSet.has(Number(c.no)) ? '✓' : st.last === Number(c.no) ? '读到这' : st.touchedSet.has(Number(c.no)) ? '◐' : ''}
              </span>
            </Link>
          ))}
        </div>
      </div>

      <CommentSection key={`books:${slug}`} corpus="books" slug={slug} chapter="home" />

      <ArticleDrawer
        open={!!drawer}
        accent={book.accent}
        brand={drawer?.brand}
        chap={drawer?.chap}
        data={drawer?.data}
        onFull={() => { const h = drawer.href; setDrawer(null); nav(h) }}
        onClose={() => { setDrawer(null); setTick((t) => t + 1) }}
      />
    </div>
  )
}
