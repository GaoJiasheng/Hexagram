import texts from '../../../data/dao/texts.json'
import { usePageTitle } from '../../yijing/hooks/usePageTitle.js'
import RoadHome from '../../reader/RoadHome.jsx'

const nReady = texts.filter((t) => t.status !== 'pending').length   // 整理中的不算

// 道藏首页:主线两步、之后分三路(数据在 reading-home.json)
export default function DaoHomePage() {
  usePageTitle(null, '观道')
  return (
    <RoadHome corpus="dao" texts={texts} title="道藏研读" basePath="/dao"
      subtitle={`道德经、庄子、列子、参同契等 ${nReady} 部道家经典——原文、白话译注、每章延伸俱全。`} />
  )
}
