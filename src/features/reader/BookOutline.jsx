import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { getReadingProgress, getReadDays } from '../yijing/storage.js'
import { getMeta, loadText } from './corpus.js'
import { chapterAnchors, chapterParts } from './chapterParts.js'
import { sizeTier } from './bookSizes.js'
import DaoduEntry from './DaoduEntry.jsx'
import BookArt from './BookArt.jsx'
import TocLens, { useLens } from './TocLens.jsx'
import './BookOutline.css'

// 一本书的「展开版」:题解 + 书级导读 + 续读 + **全部篇目**,直接摆在首页上。
// 两处共用:SingleBookHome(一组一书:唐诗 / 宋词 / 元曲 / 古文)与 ScriptureShelf 的展开模式
// (owner 2026-10-02:书少的组——墨家一本、心学两本、纵横两本——首页放一两张书架卡再点进去看目录
// 是多此一举,在大类这里就把每本书的目录展开)。目录按书的机制分支:
//   · poemTitles 书(唐诗七类):每类一段,类名下逐首列诗题,点诗题直落那一首(带 ?p= 屏号 + 锚)
//   · pieces 书(传习录三卷):每卷一段,卷名下逐条列条目题,同上(条头锚 piece-<章>-<段>)
//   · volumes(古文观止十二卷):按卷分段列篇,章对象带 source 时篇题旁小字显出处
//   · 其余:章即一篇,平铺多列
//   · singlePage 短经(大学问):没有目录可列,只给一条「读全文」
// beforeToc:插在题解之后、目录之前的自定义块(古文组用它把「课本古文补编」按学段列出)
// named:目录标题带书名「《传习录》目录 · 3 卷 34 条」——一页摊开两本书时,滚到目录处头上只剩「卷上 / 卷中」,
//   读者分不清是哪本(owner 2026-10-02);一书一首页的组不带,书名就在上面
// 与典籍目录页(BookPage)同用 texts.json 的四个可选字段(2026-11-15):`art` 题头插图、`howto` 读法、
// `lens` 透镜(只给平铺 / 按卷两支——章即一篇;按首 / 按条的书条目太多不给)、`parts` 分段(只给平铺支;
// 按卷支的分卷已由 volumes 摆出,古文观止的 parts 正是 volumes 的镜像,不重复)。没写这些字段的书渲染与原来一样。
// 平铺 / 按卷两支另标本机读过的篇(研读统计日聚合键 day|corpus|slug|ch|dev,同 BookPage)。
const NO_WORDS = []
// 观数三本书有一个同名旧字段 lens(字符串,三派镜头),不是透镜词表
const lensWords = (t) => (Array.isArray(t?.lens) && t.lens.length ? t.lens : null)

function readChapters(corpus, slug) {
  const set = new Set()
  for (const k of Object.keys(getReadDays())) {
    const [, c, s, ch] = k.split('|')
    if (c === corpus && s === slug && ch) set.add(ch)
  }
  return set
}

// hideResume:组首页顶上已经有「接着读」(落到段)指向这本书时,书头里那条章级的「继续读」就不重复出
export default function BookOutline({ corpus, slug, basePath, volumes, beforeToc = null, named = false, hideResume = false }) {
  const meta = getMeta(corpus, slug)
  const [chapters, setChapters] = useState(null)
  const [lensActive, setLensActive] = useState(NO_WORDS)
  useEffect(() => {
    let alive = true
    setLensActive(NO_WORDS)
    loadText(corpus, slug).then((b) => { if (alive) setChapters(b?.chapters || null) })
    return () => { alive = false }
  }, [corpus, slug])

  // 透镜只给「章即一篇」的两支(平铺 / 按卷);hook 须在提前 return 之前
  // 只有几篇长的才分条的书(史记选:项羽本纪四条、伯夷列传整篇一条)仍是「章即一篇」,条目缩在那一篇下面;整书分条的(传习录)才按条列
  const somePieces = !!meta?.pieces && meta.pieces.some((x) => x.ch) && new Set(meta.pieces.map((x) => x.ch)).size < meta.sections
  const flatLike = !!meta && !meta.poemTitles && (!meta.pieces || somePieces) && !meta.singlePage
  const words = flatLike ? lensWords(meta) : null
  const { activeSet } = useLens(chapters || NO_WORDS, words || NO_WORDS, lensActive)
  const read = useMemo(() => readChapters(corpus, slug), [corpus, slug])

  if (!meta) return null

  const resumeCh = (meta.sections > 1 && getReadingProgress()[slug]) || 0
  const tier = sizeTier(slug)
  const poemBook = !!meta.poemTitles
  const grouped = poemBook || (!!meta.pieces && !somePieces)          // 章内有自然边界的书:章名下逐首 / 逐条列
  const anchorUnit = poemBook ? '首' : '条'
  const single = !!meta.singlePage
  const itemClass = (c) => [
    read.has(String(c.no)) ? 'book-outline__item--read' : '',
    activeSet && !activeSet.has(c.no) ? 'book-outline__item--dim' : '',
  ].filter(Boolean).join(' ') || undefined
  const renderFlat = (c) => (
    <li key={c.no} className={itemClass(c)}>
      <Link to={`${basePath}/${slug}/${c.no}`} className={c.no === resumeCh ? 'book-toc__link--current' : ''}>
        <span className="book-toc__no">{c.no}</span>{c.title || `第 ${c.no} ${meta.sectionUnit}`}
        {c.source && <span className="book-toc__src">{c.source}</span>}
      </Link>
      {somePieces && meta.pieces.some((x) => x.ch === c.no) && (
        <span className="book-toc__subs">
          {(chapterAnchors(c, meta) || []).map((a) => {
            const cps = chapterParts(c, meta)
            const pi = cps ? cps.findIndex((x) => a.from >= x.from && a.from < x.to) : -1
            return <Link key={a.from} to={`${basePath}/${slug}/${c.no}${pi >= 0 ? `?p=${pi + 1}` : ''}#${a.id}`}>{a.label}</Link>
          })}
        </span>
      )}
    </li>
  )
  const parts = Array.isArray(meta.parts) && meta.parts.length ? meta.parts : null
  const litIn = (from, to) => (activeSet ? chapters.filter((c) => c.no >= from && c.no <= to && activeSet.has(c.no)).length : null)
  const anyRead = !!chapters && flatLike && chapters.some((c) => read.has(String(c.no)))
  const totalAnchors = chapters
    ? (grouped ? chapters.reduce((n, c) => n + (chapterAnchors(c, meta)?.length || 0), 0) : chapters.length)
    : null

  const headText = (
    <>
      <h2 className="book-home__title">
        <Link to={`${basePath}/${slug}`}>{meta.title}</Link>
      </h2>
      <p className="dao-text-meta">
        {[meta.era, meta.attribution, `${meta.sections} ${meta.sectionUnit}`, totalAnchors && grouped ? `${totalAnchors} ${anchorUnit}` : null]
          .filter(Boolean).join(' · ')}
        {tier && <span className={`book-tier book-tier--${tier.cls}`}>{tier.label}</span>}
      </p>
      <p className="dao-text-brief">{meta.brief}</p>
      {meta.howto && <p className="book-howto"><span className="book-howto__tag">读法</span>{meta.howto}</p>}
      {meta.dubious && <p className="dubious-badge">⚠ 托名·真伪存疑：学界多判为现代伪作。本站作文献批判材料研读，非处世权术教程。</p>}
      {meta.caveat && !meta.dubious && <p className="caveat-badge">⚠ {meta.caveat}——详见撰人小传，本站作文献存疑研读。</p>}
    </>
  )

  return (
    <>
      <section className="book-home__book">
        <div className={`book-home__head ${meta.art ? 'book-head' : ''}`.trim()}>
          {meta.art ? (
            <>
              <div className="book-head__text">{headText}</div>
              <div className="book-head__art">
                <BookArt src={`/book-art/${corpus}/${meta.art.file}`} alt={meta.art.alt} size={180} />
              </div>
            </>
          ) : headText}
        </div>
        <div className="dao-text-aside">
          {meta.authorNote && <p className="dao-text-authornote">{meta.authorNote}</p>}
          <DaoduEntry corpus={corpus} slug={slug} bookTitle={meta.title} />
        </div>
        {resumeCh > 0 && !hideResume && (
          <Link to={`${basePath}/${slug}/${resumeCh}`} className="dao-text-resume">
            继续读 · 第 {resumeCh} {meta.sectionUnit} →
          </Link>
        )}
        {single && (
          <Link to={`${basePath}/${slug}`} className="dao-text-resume">
            读全文 · {meta.sections} {meta.sectionUnit} →
          </Link>
        )}
      </section>

      {beforeToc}

      {!single && (
        <section className="dao-text-sections book-home__toc">
          <h2 className="dao-text-sections__title">
            {named ? `《${meta.title}》` : ''}目录{chapters ? (grouped ? ` · ${chapters.length} ${meta.sectionUnit} ${totalAnchors} ${anchorUnit}` : ` · ${chapters.length} ${meta.sectionUnit || '首'}`) : ''}
          </h2>
          {words && chapters && (
            <div className="book-lens">
              <span className="book-lens__title">透镜</span>
              <TocLens chapters={chapters} words={words} active={lensActive} onChange={setLensActive} />
            </div>
          )}
          {!chapters ? (
            <div className="dao-section-grid" aria-label="目录载入中" aria-busy="true">
              {Array.from({ length: Math.min(meta.sections || 8, 24) }, (_, i) => (
                <span key={i} className="dao-section-cell dao-section-cell--skeleton" aria-hidden="true" />
              ))}
            </div>
          ) : grouped ? (
            chapters.map((c) => {
              const anchors = chapterAnchors(c, meta) || []
              const parts = chapterParts(c, meta)
              return (
                <div key={c.no} className="book-toc__group">
                  <Link to={`${basePath}/${slug}/${c.no}`} className={`book-toc__head ${c.no === resumeCh ? 'book-toc__head--current' : ''}`}>
                    <span className="book-toc__no">{c.no}</span>
                    <span className="book-toc__name">{c.title}</span>
                    <span className="book-toc__count">{anchors.length} {anchorUnit}</span>
                  </Link>
                  <ul className="book-toc__poems">
                    {anchors.map((a) => {
                      const pi = parts ? parts.findIndex((x) => a.from >= x.from && a.from < x.to) : -1
                      const q = pi >= 0 ? `?p=${pi + 1}` : ''
                      return (
                        <li key={a.from}>
                          <Link to={`${basePath}/${slug}/${c.no}${q}#${a.id}`}>{a.label}</Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })
          ) : volumes?.length ? (
            volumes.map((v) => (
              <div key={v.no} className="book-toc__group">
                <div className="book-toc__head book-toc__head--static">
                  <span className="book-toc__name">{v.title}</span>
                  <span className="book-toc__count">{v.to - v.from + 1} {meta.sectionUnit}{activeSet ? ` · 命中 ${litIn(v.from, v.to)}` : ''}</span>
                </div>
                <ul className="book-toc__poems book-toc__poems--flat">
                  {chapters.filter((c) => c.no >= v.from && c.no <= v.to).map((c) => renderFlat(c))}
                </ul>
              </div>
            ))
          ) : parts ? (
            parts.map((p) => (
              <div key={p.title} className="toc-part book-outline__part">
                <div className="toc-part__head">
                  <span className="toc-part__name">{p.title}</span>
                  <span className="toc-part__range">{p.from}–{p.to}{activeSet ? ` · 命中 ${litIn(p.from, p.to)}` : ''}</span>
                  {p.note && <span className="toc-part__note">{p.note}</span>}
                </div>
                <ul className="book-toc__poems book-toc__poems--flat">
                  {chapters.filter((c) => c.no >= p.from && c.no <= p.to).map((c) => renderFlat(c))}
                </ul>
              </div>
            ))
          ) : (
            <ul className="book-toc__poems book-toc__poems--flat">
              {chapters.map((c) => renderFlat(c))}
            </ul>
          )}
          {(anyRead || activeSet) && (
            <p className="dao-section-note book-toc__legend text-faint">
              {[anyRead && `底色略深的是读过的${meta.sectionUnit}`, activeSet && `灰掉的是未命中透镜的${meta.sectionUnit}`].filter(Boolean).join('；')}。
            </p>
          )}
        </section>
      )}
    </>
  )
}
