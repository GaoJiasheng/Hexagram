// 私藏书阅读页(只给管理员,2026-12-11 起;第一本《千里命稿》)。
//
// 版权期内的书:正文不在仓库、不在 JS 包,构建期出到 /content/private/<组>/<slug>/(见
// scripts/build-private-assets.mjs),由边缘中间件鉴权(非管理员 404)。这一页只做「能读」:
// 目录 + 逐章原文 + 上下章,不挂注疏 / 白话 / 收藏 / 评论 / 搜索 —— 也不该挂,那些都会把正文带进公共层。
//
// 原生端:数据不随 App 包带(不能进 IPA),走 apiFetch 从生产站跨源取(Bearer 鉴权)。
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { apiFetch } from '../auth/apiClient.js'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import './private.css'

async function getJson(path) {
  try {
    const r = await apiFetch(path)
    if (!r.ok) return null
    return await r.json()
  } catch { return null }
}

export default function PrivateBookPage({ group, slug, back = '/' }) {
  const { chapter } = useParams()
  const { user, loading } = useAuth()
  const admin = !!user?.isAdmin
  const base = `/content/private/${group}/${slug}`
  const home = `/${group}/${slug}`
  const ch = chapter ? Number(chapter) : null

  const [index, setIndex] = useState(undefined)   // undefined 未取 · null 取不到 · 对象
  const [body, setBody] = useState(undefined)

  useEffect(() => {
    if (!admin) return
    let alive = true
    getJson(`${base}/index.json`).then((d) => { if (alive) setIndex(d) })
    return () => { alive = false }
  }, [admin, base])

  useEffect(() => {
    if (!admin || !ch) { setBody(undefined); return }
    let alive = true
    setBody(undefined)
    getJson(`${base}/${ch}.json`).then((d) => { if (alive) setBody(d) })
    window.scrollTo(0, 0)
    return () => { alive = false }
  }, [admin, base, ch])

  const title = index?.title
  usePageTitle(ch && body ? `${body.title} · ${title}` : title || '私藏')

  if (loading) return <div className="private-page"><p className="route-loading">⋯</p></div>
  if (!admin) {
    return (
      <div className="private-page">
        <p className="private-gate">这里需要管理员身份。</p>
        <p className="private-gate"><Link to="/">回首页</Link></p>
      </div>
    )
  }
  if (index === undefined) return <div className="private-page"><p className="route-loading">⋯</p></div>
  if (index === null) {
    return (
      <div className="private-page">
        <p className="private-gate">还没有放原文(真源在本机 private/{group}/{slug}/,构建后才有)。</p>
        <p className="private-gate"><Link to={back}>返回</Link></p>
      </div>
    )
  }

  const total = index.chapters.length
  const head = (
    <header className="private-head">
      <div className="private-crumb">
        <Link to={back}>← 返回</Link>
        {ch ? <> · <Link to={home}>{index.title}</Link></> : null}
      </div>
      <div className="private-badge">私藏 · 仅管理员可见 · 版权期内,不公开</div>
    </header>
  )

  if (!ch) {
    return (
      <div className="private-page">
        {head}
        <h1 className="private-title">{index.title}</h1>
        {(index.author || index.era) && <p className="private-meta">{[index.era, index.author].filter(Boolean).join(' · ')}</p>}
        {index.note && <p className="private-note">{index.note}</p>}
        <ol className="private-toc">
          {index.chapters.map((c, i) => (
            <li key={i}><Link to={`${home}/${i + 1}`}>{c.title}</Link></li>
          ))}
        </ol>
      </div>
    )
  }

  const nav = (
    <nav className="private-nav">
      {ch > 1 ? <Link to={`${home}/${ch - 1}`}>← {index.chapters[ch - 2]?.title}</Link> : <span />}
      {ch < total ? <Link to={`${home}/${ch + 1}`}>{index.chapters[ch]?.title} →</Link> : <span />}
    </nav>
  )
  return (
    <div className="private-page">
      {head}
      {body === undefined ? <p className="route-loading">⋯</p> : body === null ? (
        <p className="private-gate">这一章取不到。<Link to={home}>回目录</Link></p>
      ) : (
        <article className="private-article">
          <h1 className="private-title">{body.title}</h1>
          {body.paras.map((p, i) => (p.h
            ? <h2 key={i} className="private-h2">{p.t}</h2>
            : <p key={i} className="private-para">{p.t}</p>))}
        </article>
      )}
      {nav}
    </div>
  )
}
