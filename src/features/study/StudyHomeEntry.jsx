import { Link } from 'react-router-dom'
import { useStudyFor } from './studyData.js'

// 易经首页那一行「另有」里的读法页入口。周易没有书目录页(经在卦总览、传在经传页),入口只好放首页;index 取不到就不出。
export default function StudyHomeEntry({ corpus, slug }) {
  const s = useStudyFor(corpus, slug)
  return s ? <Link to={s.href}>《{s.t}》的读法</Link> : null
}
