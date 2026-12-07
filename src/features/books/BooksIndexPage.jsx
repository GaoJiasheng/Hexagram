import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import BookCover from './BookCover.jsx'
import HomeSeal from './HomeSeal.jsx'
import { useBookAccess, useBooksIndex } from './useBooks.js'
import BooksGate from './BooksGate.jsx'
import { bookStatus, chapterLabel } from './bookProgress.js'
import './books.css'

// 私人书房索引:all-in-one 一个总索引 + 搜索 / 标签 / 排序(2026-12 打磨:一百五十多本以后只靠标签翻不动了)。隐藏入口 /books。
// 筛选状态记在地址栏(?q= &tag= &sort=),点进一本书再返回,筛到哪还是哪。
const TAGS = ['哲学', '人生', '管理', '心理', '经济', '政治', '健康', '历史', '运营', '科学', '文学', '环境', '社会']
const SORTS = [['', '默认'], ['recent', '最近读'], ['title', '书名']]

function useBooksReadTick() {
  // 别的标签页 / 本页读完一章后回到书架:足迹变了就重算
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    window.addEventListener('gx:books-read', bump)
    window.addEventListener('storage', bump)
    window.addEventListener('focus', bump)
    return () => { window.removeEventListener('gx:books-read', bump); window.removeEventListener('storage', bump); window.removeEventListener('focus', bump) }
  }, [])
  return tick
}

export function matchBook(b, q) {
  if (!q) return true
  const s = q.toLowerCase()
  return [b.title, b.subtitle, b.author, b.oneLine, ...(b.tags || [])].some((x) => (x || '').toLowerCase().includes(s))
}

export default function BooksIndexPage() {
  // 未获准时标题也不多嘴:既不显示书名,也不摆出「Gavin 的书房」
  usePageTitle(null, '观象 · 古籍研读站')
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') || '').trim()
  const tag = params.get('tag') || null
  const sort = params.get('sort') || ''
  const [draft, setDraft] = useState(params.get('q') || '')
  const access = useBookAccess()
  const { books, state } = useBooksIndex(access)
  const tick = useBooksReadTick()

  const status = useMemo(() => {
    const m = new Map()
    for (const b of books || []) m.set(b.slug, bookStatus(b))
    return m
  }, [books, tick])

  const counts = useMemo(() => {
    const c = {}
    for (const b of books || []) for (const t of b.tags || []) c[t] = (c[t] || 0) + 1
    return c
  }, [books])

  const list = useMemo(() => {
    let xs = (books || []).filter((b) => (!tag || (b.tags || []).includes(tag)) && matchBook(b, q))
    if (sort === 'title') xs = [...xs].sort((a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN'))
    else if (sort === 'recent') xs = [...xs].sort((a, b) => (status.get(b.slug)?.at || 0) - (status.get(a.slug)?.at || 0))
    return xs
  }, [books, tag, q, sort, status])

  const recent = useMemo(() => (books || [])
    .filter((b) => status.get(b.slug)?.last != null && !status.get(b.slug)?.finished)
    .sort((a, b) => status.get(b.slug).at - status.get(a.slug).at)
    .slice(0, 4), [books, status])

  // 输入停 250 毫秒再写进地址栏(每个字都 push 一条历史太吵;用 replace)
  useEffect(() => {
    const t = setTimeout(() => {
      if (draft.trim() === q) return
      const p = new URLSearchParams(params)
      if (draft.trim()) p.set('q', draft.trim()); else p.delete('q')
      setParams(p, { replace: true })
    }, 250)
    return () => clearTimeout(t)
  }, [draft]) // eslint-disable-line react-hooks/exhaustive-deps

  // 放在所有 hook 之后(提前 return 会让 hook 数量对不上,整页白屏 —— 站里踩过)
  if (state !== 'ready') return <BooksGate state={state} />

  const setParam = (k, v) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v); else p.delete(k)
    setParams(p, { replace: true })
  }
  const clearAll = () => { setDraft(''); setParams(new URLSearchParams(), { replace: true }) }
  const filtering = !!(q || tag)

  return (
    <div className="books-page" data-site="portal">
      <div className="books-topbar books-topbar--end">
        <HomeSeal />
      </div>
      <div className="books-head">
        <h1 className="books-title">观书 · Gavin 的书房</h1>
        <p className="books-sub">读过的书，整理成一篇文章 + 一张脑图，随时回来复习</p>
        <p className="books-shelf-link"><Link to="/books/shelf">书房 · 书包</Link></p>
      </div>

      {!filtering && recent.length > 0 && (
        <section className="books-recent" aria-label="接着读">
          <h2 className="books-recent__h">接着读</h2>
          <div className="books-recent__row">
            {recent.map((b) => {
              const st = status.get(b.slug)
              const href = st.last === 0 ? `/books/${b.slug}/overview` : `/books/${b.slug}/${st.last}`
              return (
                <Link key={b.slug} to={href} className="books-recent__item" style={{ '--card-accent': b.accent }}>
                  <span className="books-recent__t">{b.title}</span>
                  <span className="books-recent__c">{chapterLabel(b, st.last)}</span>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      <div className="books-tools">
        <input
          className="books-search"
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="搜书名、作者、一句话"
          aria-label="搜书名、作者、一句话"
          enterKeyHint="search"
        />
        <div className="books-sort" role="group" aria-label="排序">
          {SORTS.map(([k, label]) => (
            <button key={k || 'default'} type="button" className={'books-sort__btn' + (sort === k ? ' is-on' : '')} aria-pressed={sort === k} onClick={() => setParam('sort', k)}>{label}</button>
          ))}
        </div>
      </div>

      <div className="books-tags">
        <button className={'books-tag' + (!tag ? ' books-tag--on' : '')} onClick={() => setParam('tag', null)}>全部 <span className="books-tag__n">{books.length}</span></button>
        {TAGS.filter((t) => counts[t]).map((t) => (
          <button key={t} className={'books-tag' + (tag === t ? ' books-tag--on' : '')} aria-pressed={tag === t} onClick={() => setParam('tag', tag === t ? null : t)}>
            {t} <span className="books-tag__n">{counts[t]}</span>
          </button>
        ))}
      </div>

      {filtering && <p className="books-count">{list.length ? `筛出 ${list.length} 本` : ''}{list.length ? <button type="button" className="books-count__clear" onClick={clearAll}>清除筛选</button> : null}</p>}

      {list.length === 0 ? (
        <div className="books-empty">
          <p>没有匹配的书。</p>
          <button type="button" className="books-tag" onClick={clearAll}>清除筛选</button>
        </div>
      ) : (
        <div className="books-grid">
          {list.map((b) => {
            const st = status.get(b.slug)
            const total = (b.chapters || []).length
            return (
              <Link key={b.slug} to={`/books/${b.slug}`} className="book-card" style={{ '--card-accent': b.accent }}>
                <BookCover className="book-card__cover" title={b.title} subtitle={b.subtitle} author={b.author} accent={b.accent} motif={b.cover?.motif} />
                <div className="book-card__body">
                  <h2 className="book-card__title">{b.title}</h2>
                  <div className="book-card__meta">{b.author}{b.finishedAt ? ` · 读毕 ${b.finishedAt}` : ''}</div>
                  <div className="book-card__one">{b.oneLine}</div>
                  {st?.finished ? (
                    <div className="book-card__read book-card__read--done">学完 · {total} 章</div>
                  ) : st?.last != null ? (
                    <div className="book-card__read">读到{st.last === 0 ? '全书总览' : `第${st.last}章`}{st.doneCount ? ` · 读完 ${st.doneCount}/${total}` : ''}</div>
                  ) : null}
                  <div className="book-card__tags">{(b.tags || []).map((t) => <span key={t} className="book-card__tag">{t}</span>)}</div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
