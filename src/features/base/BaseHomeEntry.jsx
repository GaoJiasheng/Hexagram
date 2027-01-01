import { Link } from 'react-router-dom'
import { conceptGroupsOfSite, CONCEPT_GROUPS } from './baseSites.js'
import { loadIndex, useBaseLoad, useBaseSite } from './baseData.js'
import './base.css'

// 组首页到概念卡页的入口(docs/desk-reading-spec.md §7),给各组首页的「门道」用。
// 先列卡页在本站的组(baseSites 的次序),再列卡页在别站、但有书在本站的组(诗经在儒站,它归「诗词曲名目」,卡页在唐诗站)。
// 本站没有概念组、或 index 取不到,返回空。
export function useConceptCards(corpus) {
  const idx = useBaseLoad('index', loadIndex).data
  if (!idx?.groups) return []
  const here = conceptGroupsOfSite(corpus)
  const visiting = [...new Set(Object.entries(idx.books || {}).filter(([k, b]) => k.startsWith(`${corpus}/`) && b.c).map(([, b]) => b.g))]
  const gs = [...new Set([...here, ...visiting])].filter((g) => CONCEPT_GROUPS[g] && idx.groups[g]?.path && idx.groups[g].n)
  return gs.map((g) => {
    const m = CONCEPT_GROUPS[g]
    return { key: g, path: idx.groups[g].path, n: idx.groups[g].n, title: idx.groups[g].title, tag: m.tag ? `${m.tag}卡` : '概念卡', sub: m.sub }
  })
}

/** 旧的索引页(/mingli/concepts、/fo/concepts)页头的一行:「概念卡 207 张 ›」。 */
export function BaseCardsLink({ group }) {
  const s = useBaseSite(group)
  if (!s) return null
  return (
    <p className="base-page__links">
      <Link to={s.href}>{CONCEPT_GROUPS[group].title} {s.n} 张 ›</Link>
    </p>
  )
}
