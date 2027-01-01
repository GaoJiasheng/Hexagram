import { Link, useLocation } from 'react-router-dom'
import { useErrataIndex, useUnseenErrata } from './errataIndex.js'

/** 页末一行「本页有勘误」:只在改过的页面出现,全站一处挂(App.jsx),各页不用接。 */
export function ErrataNote() {
  const { pathname } = useLocation()
  const idx = useErrataIndex()
  const hit = idx?.pages[pathname.replace(/(.)\/$/, '$1')]
  if (!hit) return null
  return (
    <p className="errata-note">
      <Link to={`/kanwu?p=${encodeURIComponent(pathname)}`}>本页改过 {hit[0]} 处错误，最近一次 {hit[1]} · 看勘误 →</Link>
    </p>
  )
}

/** 「勘误」链接:有没看过的新条目时旁边多一个小点,不弹窗、不推送。 */
export function ErrataLink({ className, children = '勘误' }) {
  const unseen = useUnseenErrata()
  return (
    <Link to="/kanwu" className={className} title={unseen ? '有新的勘误' : undefined}>
      {children}{unseen && <span className="errata-dot" role="img" aria-label="有新的勘误" />}
    </Link>
  )
}
