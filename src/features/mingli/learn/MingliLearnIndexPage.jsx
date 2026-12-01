import { Link } from 'react-router-dom'
import { usePageTitle } from '../../yijing/hooks/usePageTitle.js'
import { LEARN_TOPICS } from './mingliLearnTopics.js'

// 观数 · 学堂总览——读进书架之前必须先会的六件事,复用 yijing 学堂的 basics-index-* 样式
// (通用样式走 var(--cinnabar),换到 [data-site="mingli"] 下自动披本组主色,无需另写 CSS)。
export default function MingliLearnIndexPage() {
  usePageTitle('学堂', '观数')
  return (
    <div className="basics-index-page">
      <div className="page-header">
        <h1 className="page-title">学堂</h1>
        <p className="page-subtitle">
          读这些书之前必须会的六件事：干支、节气、五行、排柱、十神、藏干——读完再进书架。
        </p>
      </div>
      {/* 组包回流(docs/desk-reading-spec.md §7):十课是卡与原文交替的带读,学堂讲怎么算,两边互指 */}
      <Link to="/mingli/course" className="daodu-entry">
        <span className="daodu-entry__tag">入门十课</span>
        <span className="daodu-entry__text">
          <span className="daodu-entry__title">从阴阳五行走到格局：一张卡、一段原文交替着读</span>
          <span className="daodu-entry__sub">每课几张概念卡、几段书里讲它的原文；卡点开即看，原文可跳回书里。</span>
        </span>
        <span className="daodu-entry__go" aria-hidden="true">›</span>
      </Link>
      <div className="basics-index-list">
        {LEARN_TOPICS.map((t, i) => (
          <Link key={t.key} to={`/mingli/learn/${t.key}`} className="basics-index-card">
            <span className="basics-index-card__num">{i + 1}</span>
            <div className="basics-index-card__body">
              <div className="basics-index-card__title">{t.title}</div>
              <div className="basics-index-card__desc">{t.desc}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
