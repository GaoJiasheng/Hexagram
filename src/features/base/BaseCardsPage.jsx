import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { SITES } from '../../sites/registry.js'
import { CONCEPT_GROUPS, conceptGroupsOfSite, siteHome } from './baseSites.js'
import { loadIndex, loadNames, useBaseLoad } from './baseData.js'
import BaseDrawer from './BaseDrawer.jsx'
import BaseHub from './BaseHub.jsx'
import './base.css'

// 概念卡页(docs/desk-reading-spec.md §7):一组一页,路径见 baseSites.js(一站一组 /<站>/cards,一站几组 /<站>/cards/<slug>)。
// 按 tier 分区(底座在前)· 名字 + brief · 页内按名字与别称筛 · 点开是卡(抽屉),深链 ?c=<id>,关掉回列表原位。
// 抽屉的开关只改地址栏(history.replaceState),不走路由——App 外壳在路由变化时会回顶,关掉就回不到原位了。
const OLD_INDEX = {
  mingli: { to: '/mingli/concepts', label: '概念索引 ›' },
  fo: { to: '/fo/concepts', label: '名相索引 ›' },
}

function setCParam(id) {
  try {
    const u = new URL(window.location.href)
    if (id) u.searchParams.set('c', id)
    else u.searchParams.delete('c')
    window.history.replaceState(window.history.state, '', `${u.pathname}${u.search}${u.hash}`)
  } catch { /* 地址栏改不了就只在页面里开关 */ }
}

/** group:直接指组;site:一站一组时即那一组,一站几组时出汇总页(BaseHub)。 */
export default function BaseCardsPage({ group, site }) {
  const gs = site ? conceptGroupsOfSite(site) : []
  if (!group && gs.length > 1) return <BaseHub site={site} />
  return <CardsPage group={group || gs[0]} />
}

function CardsPage({ group }) {
  const meta = CONCEPT_GROUPS[group]
  const site = SITES.find((s) => s.key === meta?.site)
  usePageTitle(meta?.title || '概念卡', site?.brand || '观象')
  const idx = useBaseLoad('index', loadIndex)
  const names = useBaseLoad(`names:${group}`, () => loadNames(group))
  const [q, setQ] = useState('')
  const [stack, setStack] = useState(() => {
    try { const c = new URLSearchParams(window.location.search).get('c'); return c ? [c] : [] } catch { return [] }
  })
  const top = stack[stack.length - 1] || null
  useEffect(() => { setCParam(top) }, [top])
  const close = useCallback(() => setStack([]), [])
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), [])
  const open = useCallback((item) => setStack((s) => [...s, item.id]), [])

  const list = names.data || []
  const shown = useMemo(() => {
    const k = q.trim()
    if (!k) return list
    return list.filter((c) => c.name.includes(k) || c.aliases.some((a) => a.includes(k)))
  }, [list, q])
  const zones = [
    { key: 'basic', title: '底座', items: shown.filter((c) => c.tier === 'basic') },
    { key: 'concept', title: '概念', items: shown.filter((c) => c.tier !== 'basic') },
  ].filter((z) => z.items.length)

  const G = idx.data?.groups?.[group]
  const home = siteHome(meta?.site || '')
  const old = OLD_INDEX[group]
  // 同一站的另几组(一站几组时)
  const siblings = conceptGroupsOfSite(meta?.site || '').filter((g) => g !== group && idx.data?.groups?.[g]?.n)
  return (
    <div className="base-page">
      <div className="base-page__crumbs">
        <Link to={home}>← {site?.brand || ''}首页</Link>
      </div>
      <div className="page-header">
        <h1 className="page-title">
          {meta?.title}
          {G?.n ? <span className="base-page__count">{G.n} 张</span> : null}
        </h1>
        <p className="page-subtitle">{meta?.desc}</p>
        {(old || G?.kp || siblings.length > 0) && (
          <p className="base-page__links">
            {G?.kp && <Link to={G.kp}>{G.kt} ›</Link>}
            {group === 'mingli' && <Link to="/mingli/learn">学堂 ›</Link>}
            {old && <Link to={old.to}>{old.label}</Link>}
            {siblings.map((g) => <Link key={g} to={idx.data.groups[g].path}>{idx.data.groups[g].title} ›</Link>)}
          </p>
        )}
      </div>
      {meta?.disclaimer && <div className="shelf-disclaimer" role="note">⚠ {meta.disclaimer}</div>}

      <input
        type="search"
        className="base-page__search"
        placeholder="按名字或别称筛……"
        aria-label="按名字或别称筛"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {names.done && !list.length && <p className="base-page__empty">卡片暂时无法载入。</p>}
      {list.length > 0 && !shown.length && <p className="base-page__empty">没有名字或别称含「{q.trim()}」的卡。</p>}
      {zones.map((z) => (
        <section key={z.key} className="base-zone">
          <h2 className="base-zone__title">{z.title}<small>{z.items.length} 张</small></h2>
          <ul className="base-list">
            {z.items.map((c) => (
              <li key={c.id}>
                <button type="button" className={`base-item ${top === c.id ? 'base-item--on' : ''}`} onClick={() => setStack([c.id])}>
                  <span className="base-item__name">{c.name}{c.aliases.length ? <small>{c.aliases.join(' · ')}</small> : null}</span>
                  <span className="base-item__brief">{c.brief}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {top && (
        <BaseDrawer item={{ kind: 'concept', g: group, id: top }} depth={stack.length} onOpen={open} onBack={back} onClose={close} />
      )}
    </div>
  )
}
