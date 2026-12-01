import { lazy, Suspense, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useBaseStore, closeBase, popBase, pushBase } from './baseStore.js'

// 阅读页气泡里点「概念 ›」「典故 ›」开的抽屉。挂在 App 里一处;抽屉本体懒加载(没人点就不下载)。
// 换页(点了「去看」)即关。
const BaseDrawer = lazy(() => import('./BaseDrawer.jsx'))

export default function BaseDrawerHost() {
  const { stack, here } = useBaseStore()
  const { pathname, search } = useLocation()
  useEffect(() => { closeBase() }, [pathname, search])
  if (!stack.length) return null
  return (
    <Suspense fallback={null}>
      <BaseDrawer item={stack[stack.length - 1]} depth={stack.length} here={here} onOpen={pushBase} onBack={popBase} onClose={closeBase} />
    </Suspense>
  )
}
