// 阅读页注释气泡里的「概念 ›」「典故 ›」两行(docs/desk-reading-spec.md §7)。
// 阅读器在每段外面套一层 BaseSpot(这一段在站内的坐标),AnnotatedText 的气泡打开时读它:
//   · 注的词头是本书所在组一张概念卡的名字 / 别称 → 「概念 · 伤官 ›」
//   · 这一处(章、段、词区间)是某条典故的用处     → 「典故 · 孝子不匮 · 出《诗经 · 大雅 · 既醉》 ›」
// 点了开卡抽屉(BaseDrawerHost),不离开阅读页。只挂在已有的注释气泡上,不给正文加新记号;
// 没有组包的书、分片取不到时什么都不出(软失败)。
import { createContext, useContext, useEffect } from 'react'
import { allusionsAt, conceptFor, prefetchBook, useBaseVersion } from './baseData.js'
import { openBase } from './baseStore.js'
import { CONCEPT_GROUPS } from './baseSites.js'
import './base.css'

const SpotCtx = createContext(null)

/** value: { corpus, slug, ch, seg }(seg:段下标;易经卦为部位键) */
export function BaseSpot({ value, children }) {
  return <SpotCtx.Provider value={value}>{children}</SpotCtx.Provider>
}
export const useBaseSpot = () => useContext(SpotCtx)

/** 阅读页挂载时预取本书的轻索引(index + 本组目录 + 本书典故用处),气泡一开就能出行。 */
export function useBasePrefetch(corpus, slug) {
  useEffect(() => { if (corpus && slug) prefetchBook(corpus, slug) }, [corpus, slug])
}

/** 气泡里的行。spot 来自 BaseSpot 或 AnnotatedText 的 spot prop;text/start/end 是注释词在段里的位置。 */
export function BaseRows({ spot, term, text, start, end, onPick }) {
  useBaseVersion()
  useEffect(() => { if (spot) prefetchBook(spot.corpus, spot.slug) }, [spot?.corpus, spot?.slug]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!spot) return null
  const concept = conceptFor(spot.corpus, spot.slug, term)
  const allus = allusionsAt(spot.corpus, spot.slug, spot.ch, spot.seg, text, start, end)
  if (!concept && !allus.length) return null
  const here = { corpus: spot.corpus, slug: spot.slug, ch: spot.ch, seg: spot.seg }
  const go = (item) => { onPick?.(); openBase(item, here) }
  return (
    <span className="zhushi__base">
      {concept && (
        <button type="button" className="zhushi__base-row" onClick={() => go({ kind: 'concept', g: concept.g, id: concept.id })}>
          <span className="zhushi__base-tag">{CONCEPT_GROUPS[concept.g]?.tag || '概念'}</span>
          <span className="zhushi__base-name">{concept.name}</span>
          <span className="zhushi__base-go" aria-hidden="true">›</span>
        </button>
      )}
      {allus.map((a) => (
        <button key={a.id} type="button" className="zhushi__base-row" onClick={() => go({ kind: 'allusion', g: a.g, id: a.id })}>
          <span className="zhushi__base-tag">典故</span>
          <span className="zhushi__base-name">{a.name}{a.from ? <span className="zhushi__base-from"> · 出{a.from}</span> : null}</span>
          <span className="zhushi__base-go" aria-hidden="true">›</span>
        </button>
      ))}
    </span>
  )
}
