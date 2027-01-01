// 读者此刻停在哪一章、哪一屏,读没读到末尾。阅读页报,阅读时钟(readClock.js)收。
// 路由只认得到「章」:长章分屏的第几屏、单页短经滚到了哪一章,路由里都没有,要靠页面自己报。
import { useEffect, useRef } from 'react'

let current = null          // { corpus, slug, ch, screen, screens, single, end }
const listeners = new Set()

export const currentSpot = () => current
export const spotKey = (s) => (s ? `${s.corpus}|${s.slug}|${s.ch}|${s.screen}` : '')
export const onSpot = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
const tell = () => listeners.forEach((f) => f(current))

export function setSpot(s) {
  if (s && spotKey(s) === spotKey(current)) return
  current = s ? { ...s, end: false } : null
  tell()
}
/** 读到末尾了。k = 报的时候那一处的键:已经翻走的不算。 */
export function reachEnd(k) {
  if (!current || current.end || spotKey(current) !== k) return
  current = { ...current, end: true }
  tell()
}

/** 阅读页:报当前这一处;离开时撤掉。ch 为空不报。single = 整本铺在一页上、章随滚动变的短经。 */
export function useReadSpot(corpus, slug, ch, { screen = 1, screens = 1, single = false } = {}) {
  useEffect(() => {
    if (!corpus || !slug || !ch) return undefined
    const s = { corpus, slug, ch: String(ch), screen, screens, single }
    setSpot(s)
    return () => { if (spotKey(current) === spotKey(s)) setSpot(null) }
  }, [corpus, slug, ch, screen, screens, single])
}

/** 放在正文最后一段后面的记号:它进了视野就算读到末尾。不占地方、读屏不念。 */
export function ReadEnd({ corpus, slug, ch, screen = 1 }) {
  const ref = useRef(null)
  const k = spotKey({ corpus, slug, ch: String(ch), screen })
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined
    let seen = false
    const io = new IntersectionObserver((es) => { seen = es.some((e) => e.isIntersecting); if (seen) reachEnd(k) })
    io.observe(el)
    // 单页短经一屏能同时看见几章的末尾:滚到这一章时,它的末尾可能早就在视野里了
    const off = onSpot((s) => { if (seen && s && !s.end && spotKey(s) === k) reachEnd(k) })
    return () => { io.disconnect(); off() }
  }, [k])
  return <span ref={ref} className="read-end" aria-hidden="true" />
}
