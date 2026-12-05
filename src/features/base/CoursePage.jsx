import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { SITES } from '../../sites/registry.js'
import { CONCEPT_GROUPS, cardsPath, conceptGroupsOfSite, courseTitle, siteHome } from './baseSites.js'
import { loadCourse, useBaseLoad } from './baseData.js'
import BaseDrawer, { SpotQuote } from './BaseDrawer.jsx'
import BaseHub from './BaseHub.jsx'
import './base.css'

// 带读十课(docs/desk-reading-spec.md §7):组包有 course 的概念组各一页,路径见 baseSites.js 的 coursePath
// (命理仍是 /mingli/course「命理入门十课」)。十课一页,课首目录可跳。
// 每课:标题、一句说明、步骤——概念步显示卡的名字与 brief(点了开卡),原文步显示那一段站内原文 +「去看」。
// 课里只排次序,讲的话都在卡里;页上的字只有课题与一句说明(组包原文)。

/** group:直接指组;site:一站一组时即那一组,一站几组时出汇总页(BaseHub)。 */
export default function CoursePage({ group, site }) {
  const gs = site ? conceptGroupsOfSite(site) : []
  if (!group && gs.length > 1) return <BaseHub site={site} />
  return <Course group={group || gs[0]} />
}

const SUBTITLE = '一张卡、一段原文交替着走：先看卡把词立起来，再读书里讲它的那一段。'
const SUBTITLE_MINGLI = '一张卡、一段原文交替着走：先看卡把词立起来，再读书里讲它的那一段，从阴阳五行一路走到用神、格局与各家读法。'

function Course({ group }) {
  const meta = CONCEPT_GROUPS[group]
  const site = SITES.find((s) => s.key === meta?.site)
  const st = useBaseLoad(`course:${group}`, () => loadCourse(group))
  const lessons = st.data?.lessons || []
  const title = st.data?.title || courseTitle(group)
  usePageTitle(title, site?.brand || '观象')
  const [stack, setStack] = useState([])
  const top = stack[stack.length - 1] || null
  const close = useCallback(() => setStack([]), [])
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), [])
  const open = useCallback((item) => setStack((s) => [...s, item.id]), [])

  return (
    <div className="base-page">
      <div className="base-page__crumbs">
        <Link to={siteHome(meta?.site || '')}>← {site?.brand || ''}首页</Link>
        {group === 'mingli' && <Link to="/mingli/learn">学堂</Link>}
        <Link to={cardsPath(group)}>{meta?.title || '概念卡'}</Link>
      </div>
      <div className="page-header">
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{group === 'mingli' ? SUBTITLE_MINGLI : SUBTITLE}</p>
      </div>
      {meta?.disclaimer && <div className="shelf-disclaimer" role="note">⚠ {meta.disclaimer}</div>}
      {st.done && !lessons.length && <p className="base-page__empty">十课暂时无法载入。</p>}
      {lessons.length > 0 && (
        <ul className="base-toc" aria-label="课目录">
          {lessons.map((l, i) => <li key={i}><a href={`#lesson-${i + 1}`}>{l.title}</a></li>)}
        </ul>
      )}
      {lessons.map((l, i) => (
        <section key={i} id={`lesson-${i + 1}`} className="base-lesson">
          <h2 className="base-lesson__title">{l.title}</h2>
          {l.note && <p className="base-lesson__note">{l.note}</p>}
          <ol className="base-steps">
            {l.steps.map((s, j) => (
              <li key={j} className="base-step">
                {s.c ? (
                  <>
                    <p className="base-step__kind">看卡</p>
                    <button type="button" className={`base-item ${top === s.c ? 'base-item--on' : ''}`} onClick={() => setStack([s.c])}>
                      <span className="base-item__name">{s.name}</span>
                      <span className="base-item__brief">{s.brief}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <p className="base-step__kind">读原文</p>
                    <SpotQuote at={s.at} full />
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
      {top && <BaseDrawer item={{ kind: 'concept', g: group, id: top }} depth={stack.length} onOpen={open} onBack={back} onClose={close} />}
    </div>
  )
}
