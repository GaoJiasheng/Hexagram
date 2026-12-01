import { Link } from 'react-router-dom'
import { useBaseBook } from '../base/baseData.js'
import { useStudyFor } from './studyData.js'
import '../base/base.css'

// 一本书的三样入口:「概念卡 N 张 ›」「这本书用到的典故 N 条 ›」「这本书的读法 ›」——有哪样出哪样,都没有返回 null。
// 用在书目录页(BookPage,读法一行紧挨 howto;概念卡 / 典故那里早已在「这本书的形状」里,show 只给 dufa)
// 与单页长经的页头(心经、大学、中庸……没有目录页,三样都在这一行)。
// show:要出哪几样(默认三样);index 没到手时什么都不出,到手后再出(不挡页面)。
export default function BookEntryRow({ corpus, slug, show = ['cards', 'diangu', 'dufa'] }) {
  const base = useBaseBook(corpus, slug)
  const study = useStudyFor(corpus, slug)
  const items = [
    show.includes('cards') && base.cards && { href: base.cards.href, label: `${base.cards.title.split(' ')[0]} ${base.cards.n} 张 ›` },
    show.includes('diangu') && base.diangu && { href: base.diangu.href, label: `这本书用到的典故 ${base.diangu.n} 条 ›` },
    show.includes('dufa') && study && { href: study.href, label: '这本书的读法 ›' },
  ].filter(Boolean)
  if (!items.length) return null
  return (
    <p className="base-entry-row">
      {items.map((x) => <Link key={x.href} to={x.href}>{x.label}</Link>)}
    </p>
  )
}
