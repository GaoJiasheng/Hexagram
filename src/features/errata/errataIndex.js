import { useEffect, useState } from 'react'
import { getErrataSeen, setErrataSeen } from '../yijing/storage.js'

// 勘误的轻索引(scripts/gen-errata.mjs 产出),整站只取一次;取不到就当没有,绝不打扰。
let pending = null
function load() {
  pending ||= fetch('/content/kanwu.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (d && d.pages ? d : null))
    .catch(() => null)
  return pending
}

export function useErrataIndex() {
  const [idx, setIdx] = useState(null)
  useEffect(() => {
    let alive = true
    load().then((d) => { if (alive) setIdx(d) })
    return () => { alive = false }
  }, [])
  return idx
}

/** 有没有这位读者没看过的新勘误。头一回来的人不算(把当前日期记成已看),所以小点只对回头客亮。 */
export function useUnseenErrata() {
  const idx = useErrataIndex()
  const [seen, setSeen] = useState(() => getErrataSeen())
  useEffect(() => {
    if (idx?.latest && !getErrataSeen()) { setErrataSeen(idx.latest); setSeen(idx.latest) }
    const onSeen = () => setSeen(getErrataSeen())
    window.addEventListener('gx:errata-seen', onSeen)
    return () => window.removeEventListener('gx:errata-seen', onSeen)
  }, [idx])
  return !!(idx?.latest && seen && idx.latest > seen)
}

export function markErrataSeen(latest) {
  if (!latest) return
  setErrataSeen(latest)
  window.dispatchEvent(new Event('gx:errata-seen'))
}
