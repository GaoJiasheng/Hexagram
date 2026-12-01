import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { CONCEPT_GROUPS, cardsPath } from './baseSites.js'
import { loadCourse, useBaseLoad } from './baseData.js'
import BaseDrawer, { SpotQuote } from './BaseDrawer.jsx'
import './base.css'

// 命理入门十课 /mingli/course(docs/desk-reading-spec.md §7):十课一页,课首目录可跳。
// 每课:标题、一句说明、步骤——概念步显示卡的名字与 brief(点了开卡),原文步显示那一段站内原文 +「去看」。
export default function CoursePage() {
  usePageTitle('命理入门十课', '观数')
  const st = useBaseLoad('course', loadCourse)
  const [stack, setStack] = useState([])
  const top = stack[stack.length - 1] || null
  const close = useCallback(() => setStack([]), [])
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), [])
  const open = useCallback((item) => setStack((s) => [...s, item.id]), [])
  const lessons = st.data?.lessons || []

  return (
    <div className="base-page">
      <div className="base-page__crumbs">
        <Link to="/mingli">← 观数首页</Link>
        <Link to="/mingli/learn">学堂</Link>
        <Link to={cardsPath('mingli')}>概念卡</Link>
      </div>
      <div className="page-header">
        <h1 className="page-title">命理入门十课</h1>
        <p className="page-subtitle">一张卡、一段原文交替着走：先看卡把词立起来，再读书里讲它的那一段，从阴阳五行一路走到用神、格局与各家读法。</p>
      </div>
      <div className="shelf-disclaimer" role="note">⚠ {CONCEPT_GROUPS.mingli.disclaimer}</div>
      {st.done && !lessons.length && <p className="base-page__empty">十课暂时无法载入。</p>}
      {lessons.length > 0 && (
        <ul className="base-toc" aria-label="十课目录">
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
      {top && <BaseDrawer item={{ kind: 'concept', g: 'mingli', id: top }} depth={stack.length} onOpen={open} onBack={back} onClose={close} />}
    </div>
  )
}
