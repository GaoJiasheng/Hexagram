import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getStudyList, setInStudyList } from '../yijing/storage.js'
import { bookOfSection } from './books.js'
import './shufang.css'

// 书的目录页、单页短经页头、易经首页上的「加入书单」。放进去以后,「我的书房」才替这本书记进度。
export default function StudyToggle({ corpus, slug, done = 0, count = 0, unit = '章' }) {
  const book = bookOfSection(corpus, slug)
  const [on, setOn] = useState(() => !!book && !!getStudyList()[book.key])
  if (!book) return null
  const flip = () => { setInStudyList(book.key, !on); setOn(!on) }
  return (
    <p className="study-toggle">
      <button type="button" className={`study-toggle__btn ${on ? 'study-toggle__btn--on' : ''}`} aria-pressed={on} onClick={flip}>
        {on ? '已在书单' : '加入书单'}
      </button>
      {on && <Link to="/shufang" className="study-toggle__more">{done > 0 && count > 1 ? `读过 ${done} / ${count} ${unit} · ` : ''}我的书房 ›</Link>}
    </p>
  )
}
