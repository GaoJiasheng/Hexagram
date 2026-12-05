// 章首前置条(docs/desk-reading-spec.md §6.2「前置条」、§7.2):章题下一行「这一章要用到：十神 · 月令 · 通根」。
// 数据构建期算好(scripts/build-base-assets.mjs:这一章正文里出现了哪些本组概念,按前置图由浅到深取至多六个),
// 这里只取本书那一份、按章号读。点一个开概念卡抽屉(卡里「前置 · 先懂这几张」照旧可点下去),不离开阅读页。
// 没有组包的书、取不到分片、这一章没有前置条:什么都不出(软失败)。
import { useEffect } from 'react'
import { loadNeeds, peekNeeds, useBaseVersion } from './baseData.js'
import { openBase } from './baseStore.js'
import { CONCEPT_GROUPS } from './baseSites.js'
import '../study/readLayer.css'

export default function ChapterNeeds({ corpus, slug, ch }) {
  useBaseVersion()
  useEffect(() => { if (corpus && slug) loadNeeds(corpus, slug) }, [corpus, slug])
  const d = corpus && slug ? peekNeeds(corpus, slug, ch) : null
  if (!d) return null
  const here = { corpus, slug, ch }
  const tag = CONCEPT_GROUPS[d.g]?.tag || '概念'
  return (
    <p className="read-needs" aria-label="这一章要用到的概念">
      <span className="read-needs__lead">这一章要用到</span>
      <span className="read-needs__list">
        {d.list.map((c, i) => (
          <span key={c.id} className="read-needs__item">
            {i > 0 && <span className="read-needs__sep" aria-hidden="true">·</span>}
            <button type="button" className="read-needs__btn" title={c.brief || undefined}
              aria-label={`${tag}卡：${c.name}`}
              onClick={() => openBase({ kind: 'concept', g: d.g, id: c.id }, here)}>{c.name}</button>
          </span>
        ))}
      </span>
    </p>
  )
}
