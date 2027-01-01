import StudyToggle from '../../shufang/StudyToggle.jsx'
import { Link } from 'react-router-dom'
import BookEntryRow from '../../study/BookEntryRow.jsx'
import BookArt from '../../reader/BookArt.jsx'
import { useState, useEffect } from 'react'
import { loadDaoText, getDaoMeta } from '../data.js'
import { getDaoAnchors } from '../daoAnchored.js'
import { usePageTitle } from '../../yijing/hooks/usePageTitle.js'
import ClassicReader from '../../reader/ClassicReader.jsx'
import YanyiBlock from '../components/YanyiBlock.jsx'
import BaihuaBlock from '../../reader/BaihuaBlock.jsx'
import { metaLine } from '../../reader/metaLine.js'

// 短经单页阅读器(v14 §3:薄包装,核心走通用 ClassicReader 的 single 模式)
// 题解 + 全文一页铺开 + 章末延伸 + 左侧章节锚点
export default function DaoSinglePage({ slug, text }) {
  const [book, setBook] = useState(null)
  const [loading, setLoading] = useState(true)
  const meta = getDaoMeta(slug)
  usePageTitle(text?.title, '观道')

  useEffect(() => {
    setLoading(true)
    // 单页短经整篇铺开,不写续读进度(免书架显示误导的「读至末章」)
    loadDaoText(slug)
      .then((data) => { setBook(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [slug])

  if (loading) return <div className="page-loading">加载中…</div>
  if (!book || !meta) {
    return (
      <div className="page-content">
        <p className="text-faint">没有这部经典</p>
        <Link to="/dao" className="btn btn--secondary">返回道藏</Link>
      </div>
    )
  }

  const multi = book.chapters.length > 1
  const label = (c) => c.title ?? (multi ? `第${c.no}${meta.sectionUnit}` : '全文')

  const header = (
    <div className={`dao-text-header ${text.art ? 'book-head' : ''}`}>
      <div className="book-head__text">
      <h1 className="dao-text-title">{text.title}</h1>
      <p className="dao-text-meta">{metaLine(text.alias, text.era, text.attribution)}</p>
      <p className="dao-text-brief">{text.brief}</p>
      {text.howto && <p className="book-howto"><span className="book-howto__tag">读法</span>{text.howto}</p>}
      {/* 单页长经没有目录页:概念卡 / 典故 / 读法三样入口放在页头这一行(有哪样出哪样),与书目录页同一个组件 */}
      <BookEntryRow corpus="dao" slug={slug} />
      <StudyToggle key={slug} corpus="dao" slug={slug} />
      {text.authorNote && <p className="dao-text-authornote">{text.authorNote}</p>}
      </div>
      {/* 题头插图(目录页美化,与 BookPage 同款):短经没有目录页,插图直接落在单页阅读器的题头 */}
      {text.art && (
        <div className="book-head__art">
          <BookArt src={`/book-art/dao/${text.art.file}`} alt={text.art.alt} size={160} />
        </div>
      )}
    </div>
  )

  return (
    <ClassicReader
      mode="single"
      commentCtx={{ corpus: 'dao', slug }}
      chapters={book.chapters}
      tocBack={<Link to="/dao" className="read-toc__back">← 道藏</Link>}
      chapterLabel={label}
      chapterHref={(no) => `/dao/${slug}/${no}`}
      anchorId={(no) => `dao-ch-${no}`}
      getAnchors={(no, i) => getDaoAnchors(slug, no, i)}
      renderYanyi={(no) => <YanyiBlock slug={slug} chapter={no} />}
      renderBaihua={(no) => <BaihuaBlock corpus="dao" slug={slug} chapter={no} bookTitle={meta.title} sectionUnit={meta.sectionUnit || '章'} />}
      bookTitle={meta.title}
      attribution={meta.attribution || ''}
      bookHref={`/dao/${slug}`}
      markCtx={{ corpus: 'dao', slug }}
      xiangzhu={{ corpus: 'dao', slug }}
      header={header}
    />
  )
}
