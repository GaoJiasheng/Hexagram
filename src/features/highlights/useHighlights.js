// 划线记录的订阅:本机改了(gx:data-changed)、云同步回来了(gx:sync-complete)、别的标签页改了(storage)都重读。
import { useEffect, useState } from 'react'
import { getHighlights } from '../yijing/storage.js'

/** 全部活的划线:id → 记录。 */
export function useHighlights() {
  const [all, setAll] = useState(() => getHighlights())
  useEffect(() => {
    const reload = () => setAll(getHighlights())
    const onData = (e) => { if (!e?.detail?.key || e.detail.key === 'highlights') reload() }
    const onStorage = (e) => { if (!e.key || e.key.endsWith('highlights')) reload() }
    window.addEventListener('gx:data-changed', onData)
    window.addEventListener('gx:sync-complete', reload)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('gx:data-changed', onData)
      window.removeEventListener('gx:sync-complete', reload)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return all
}
