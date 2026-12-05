import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { SITES } from '../../sites/registry.js'
import { CONCEPT_GROUPS, cardsPath, conceptGroupsOfSite, siteHome } from './baseSites.js'
import { loadIndex, loadNames, useBaseLoad } from './baseData.js'
import './base.css'

// 一站挂几个概念组时的汇总页 `/<站>/cards`(`/<站>/course` 同一页;docs/desk-reading-spec.md §7)。
// 一组一块:题名、张数、一句说明、「概念卡 ›」「带读十课 ›」。
// 老链接 `/<站>/cards?c=<id>`(这一站原先只有一个组时的卡页深链):按 baseSites 的次序找第一个有这张卡的组,换到那一组的卡页。
export default function BaseHub({ site }) {
  const meta = SITES.find((s) => s.key === site)
  usePageTitle('概念卡', meta?.brand || '观象')
  const idx = useBaseLoad('index', loadIndex)
  const groups = conceptGroupsOfSite(site)
  const navigate = useNavigate()
  const [want] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('c') } catch { return null }
  })
  const [lost, setLost] = useState(false)
  useEffect(() => {
    if (!want) return
    let alive = true
    ;(async () => {
      for (const g of groups) {
        const names = await loadNames(g)
        if (!alive) return
        if (names?.some((c) => c.id === want)) { navigate(`${cardsPath(g)}?c=${encodeURIComponent(want)}`, { replace: true }); return }
      }
      if (alive) setLost(true)
    })()
    return () => { alive = false }
  }, [want]) // eslint-disable-line react-hooks/exhaustive-deps

  const G = idx.data?.groups || {}
  const shown = groups.filter((g) => G[g]?.n)
  return (
    <div className="base-page">
      <div className="base-page__crumbs">
        <Link to={siteHome(site)}>← {meta?.brand || ''}首页</Link>
      </div>
      <div className="page-header">
        <h1 className="page-title">概念卡</h1>
        <p className="page-subtitle">这一站的书分属几组，各有一套卡与带读：一张卡讲清一个词，挂回原文。</p>
      </div>
      {want && !lost && <p className="base-page__empty">正在找这张卡……</p>}
      {lost && <p className="base-page__empty">没有找到这张卡，下面是这一站的几组卡。</p>}
      {idx.done && !shown.length && <p className="base-page__empty">卡片暂时无法载入。</p>}
      <ul className="base-hub">
        {shown.map((g) => {
          const m = CONCEPT_GROUPS[g]
          return (
            <li key={g} className="base-hub__item" data-site={site}>
              <h2 className="base-hub__title">
                <span className="base-hub__seal" aria-hidden="true">{m.seal}</span>
                {G[g].title}
                <span className="base-page__count">{G[g].n} 张</span>
              </h2>
              <p className="base-hub__desc">{m.desc}</p>
              <p className="base-page__links">
                <Link to={G[g].path}>{m.tag ? `${m.tag}卡` : '概念卡'} ›</Link>
                {G[g].kp && <Link to={G[g].kp}>{G[g].kt} ›</Link>}
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
