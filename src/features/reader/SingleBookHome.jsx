import { Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import BookOutline from './BookOutline.jsx'
import { HomeHead, ShelfDoors, groupRecent } from './homeParts.jsx'

// 「一组就是一本书」的首页(owner 2026-10-01:唐诗只有《唐诗三百首》,不会再扩,
// 首页放一张书架卡再点进去看目录是多此一举——直接在首页把这本书的目录展开)。
// 唐诗 / 宋词 / 元曲 / 古文四组用它:标题与副题照旧,一家之来路照旧,下面不再是书架,
// 而是这本书的展开版(BookOutline:题解 + 书级导读 + 续读 + 全部篇目,各分支见那边)。
// 组里若还有别的书(宋词补遗),在末尾一行「另收」列出,不与主书争版面。
// volumes / beforeToc 原样透传给 BookOutline(古文观止按卷分段、课本补编插在目录前)。
export default function SingleBookHome({ corpus, slug, title, subtitle, basePath, brand, disclaimer, texts, volumes, beforeToc = null }) {
  usePageTitle(null, brand)
  const others = (texts || []).filter((t) => t.slug !== slug)
  // 页头各一行、门道压成一行(homeParts.jsx),让这本书的目录早点出现
  const recent = groupRecent(corpus)

  return (
    <div className="dao-home road-home book-home">
      <HomeHead corpus={corpus} title={title} subtitle={subtitle} disclaimer={disclaimer} recent={recent} />
      <ShelfDoors corpus={corpus} texts={texts || []} basePath={basePath} line />

      <BookOutline corpus={corpus} slug={slug} basePath={basePath} volumes={volumes} beforeToc={beforeToc} hideResume={recent[0]?.book.slug === slug} />

      {others.length > 0 && (
        <p className="book-home__others">
          另收：
          {others.map((t, i) => (
            <span key={t.slug}>
              {i > 0 && ' · '}
              <Link to={`${basePath}/${t.slug}`}>{t.title}</Link>
              {t.sections ? `（${t.sections} ${t.sectionUnit}）` : ''}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
