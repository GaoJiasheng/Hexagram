import { Link } from 'react-router-dom'
import { useStudyFor } from './studyData.js'

// 易经首页「两层导读」那一组里的读法页入口(样子同书级导读那一行 .daodu-entry)。
// 周易没有书目录页(经在卦总览、传在经传页),入口放在首页导读与占辞卡之间;index 取不到就不出。
export default function StudyHomeEntry({ corpus, slug, sub }) {
  const s = useStudyFor(corpus, slug)
  if (!s) return null
  return (
    <Link to={s.href} className="daodu-entry">
      <span className="daodu-entry__tag">读法</span>
      <span className="daodu-entry__text">
        <span className="daodu-entry__title">《{s.t}》的读法</span>
        {sub && <span className="daodu-entry__sub">{sub}</span>}
      </span>
      <span className="daodu-entry__go" aria-hidden="true">›</span>
    </Link>
  )
}
