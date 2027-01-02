import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { getBaihuaMeta, loadBaihua } from './baihua.js'
import FontScaleControl from './FontScaleControl.jsx'
import FontFamilyControl from './FontFamilyControl.jsx'
import { useAutoHideHeader } from './useAutoHideHeader.js'
import { SITE_MAP } from '../../sites/registry.js'
import WidgetBlock from '../shared/widgets/WidgetBlock.jsx'
import { namesRed } from './figureZhu.js'
import { scopeSvg } from './scopeSvg.js'

// 内联富文本:把 **加粗** 渲染成 <strong>(React 安全的 split，不用 dangerouslySetInnerHTML)。
// 只认成对的 **…**;落单的 ** 原样保留。无 ** 时直接返回原串（零开销）。
function rich(text) {
  if (typeof text !== 'string' || !text.includes('**')) return text
  const parts = text.split(/(\*\*[^*]+?\*\*)/g)
  return parts.map((p, i) =>
    p.length > 4 && p.startsWith('**') && p.endsWith('**')
      ? <strong key={i}>{p.slice(2, -2)}</strong>
      : p,
  )
}

// 单个内容块渲染器（design-v22 §3 的块结构）
function Block({ block }) {
  switch (block.type) {
    case 'lead':
      return <p className="baihua-lead">{rich(block.text)}</p>
    case 'h2':
      return <h2 className="baihua-h2">{rich(block.text)}</h2>
    case 'p':
      return <p className="baihua-p">{rich(block.text)}</p>
    case 'quote':
      return (
        <div className="baihua-quote">
          <p className="baihua-quote__orig">{block.original}</p>
          {block.translation && <p className="baihua-quote__trans">{rich(block.translation)}</p>}
        </div>
      )
    case 'figure': {
      const { svg, scope } = scopeSvg(block.svg)
      return (
        <figure className="baihua-figure">
          {block.ftype && <span className="baihua-figure__tag">{block.ftype}</span>}
          {/* 内联 SVG：站内生成、用 CSS 变量着色，随明暗/组色自适应（§3.7） */}
          <div className={`baihua-figure__svg ${namesRed(block) ? 'baihua-figure__svg--zhu' : ''} ${scope}`} dangerouslySetInnerHTML={{ __html: svg }} />
          {block.caption && <figcaption className="baihua-figure__cap">{block.caption}</figcaption>}
        </figure>
      )
    }
    case 'refs':
      return (
        <div className="baihua-refs">
          <p className="baihua-refs__title">原文出处与参考</p>
          <ul>{(block.items || []).map((t, i) => <li key={i}>{rich(t)}</li>)}</ul>
        </div>
      )
    // ── v22.1 富文本块(参照 owner 提供的科普 PDF 排版)────────────────
    case 'list': {
      // ordered 为真出编号,否则出圆点;项内仍走 rich() 支持 **加粗**
      const Tag = block.ordered ? 'ol' : 'ul'
      return (
        <Tag className={`baihua-list ${block.ordered ? 'baihua-list--ol' : ''}`}>
          {(block.items || []).map((t, i) => <li key={i} className="baihua-li">{rich(t)}</li>)}
        </Tag>
      )
    }
    case 'callout': {
      // tone: note(青·比方/补充) | warn(赭·澄清/警示) | mute(灰·免责/旁注)
      const tone = ['note', 'warn', 'mute'].includes(block.tone) ? block.tone : 'note'
      return (
        <aside className={`baihua-callout baihua-callout--${tone}`}>
          {block.label && <span className="baihua-callout__label">{block.label}</span>}
          {(block.items || []).map((t, i) => <p key={i} className="baihua-callout__p">{rich(t)}</p>)}
        </aside>
      )
    }
    case 'table': {
      // v22.2 表格块:图画不了、散文说不清的对照(异文/版本/各家读法)用它。
      // 首行为表头;窄屏由外层容器横向滚动,不压缩列宽。
      const head = block.head || []
      const rows = block.rows || []
      return (
        <figure className="baihua-table">
          {block.caption && <figcaption className="baihua-table__cap">{rich(block.caption)}</figcaption>}
          <div className="baihua-table__scroll">
            <table>
              {head.length > 0 && (
                <thead><tr>{head.map((h, i) => <th key={i}>{rich(h)}</th>)}</tr></thead>
              )}
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <td key={j}>{rich(c)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </figure>
      )
    }
    case 'widget':
      // 「活的块」(design-v23 §5):带参数的交互件,按 kind 懒加载。与 figure 的区别 ——
      // 管线只写参数不画图,参数可被 check-data 校验;件坏了由 WidgetBlock 内部兜底,不连坐整篇。
      return <WidgetBlock block={block} />
    case 'pull':
      // 全章最要紧的一句:粗左竖条、无底色,与 callout 的「框」区分开
      return <p className="baihua-pull">{rich(block.text)}</p>
    case 'steps':
      // 带状态的次第:圆号 + 左侧竖线串联;done/now/todo 决定灰度与药丸
      return (
        <ol className="baihua-steps">
          {(block.items || []).map((s, i) => (
            <li key={i} className={`baihua-step baihua-step--${['done', 'now', 'todo'].includes(s.state) ? s.state : 'done'}`}>
              <span className="baihua-step__no" aria-hidden="true">{i + 1}</span>
              <div className="baihua-step__body">
                <p className="baihua-step__title">
                  {rich(s.title)}
                  {s.badge && <span className="baihua-step__badge">{s.badge}</span>}
                </p>
                {s.text && <p className="baihua-step__text">{rich(s.text)}</p>}
              </div>
            </li>
          ))}
        </ol>
      )
    default:
      return null
  }
}

// 文章正文（抽屉与整页研读共用）：总纲章 hero 封面 / 普通章中心思想 → 内容块 → 尾注
export function BaihuaArticle({ data }) {
  return (
    <div className="baihua-article">
      {data.hero ? (
        /* 总纲章「封面」(区别于其他章):徽标 + 大字金句 + 中心思想 + 题词 */
        <div className="baihua-hero">
          {data.hero.badge && <span className="baihua-hero__badge">{data.hero.badge}</span>}
          {data.hero.headline && <h1 className="baihua-hero__headline">{data.hero.headline}</h1>}
          <span className="baihua-hero__rule" aria-hidden="true">❖</span>
          {data.centralIdea && <p className="baihua-hero__idea">{rich(data.centralIdea)}</p>}
          {data.hero.tagline && <p className="baihua-hero__tagline">{rich(data.hero.tagline)}</p>}
        </div>
      ) : data.centralIdea && (
        <div className="baihua-idea">
          <span className="baihua-idea__tag">中心思想</span>
          <span>{rich(data.centralIdea)}</span>
        </div>
      )}
      {data.blocks.map((b, i) => <Block key={i} block={b} />)}
      {/* 尾注默认是白话那一句;别的文体(学堂篇等)可用 data.foot 换掉,false 则不出 */}
      {data.foot !== false && (
        <p className="baihua-drawer__foot">{data.foot || '— 白话研读，重在体会思想；引文出处见上。—'}</p>
      )}
    </div>
  )
}

// 白话模块：章末一个低调折叠入口条 → 点开为侧抽屉（桌面）/ 全屏浮层（移动）。
// 打开后持久（仅手动关）；⤢ 切到「整页研读」独立页（design-v22 §2）。
export default function BaihuaBlock({ corpus, slug, chapter, bookTitle, sectionUnit = '章', chapterLabel, variant = 'bar' }) {
  const [meta, setMeta] = useState(undefined)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const { hidden, onScroll, barRef, barStyle } = useAutoHideHeader()

  useEffect(() => {
    let alive = true
    setMeta(undefined)
    setData(null)
    getBaihuaMeta(corpus, slug, chapter).then((m) => { if (alive) setMeta(m) })
    return () => { alive = false }
  }, [corpus, slug, chapter])

  useEffect(() => {
    if (!open || data || !meta) return
    let alive = true
    setLoading(true)
    loadBaihua(corpus, slug, chapter).then((article) => {
      if (!alive) return
      setData(article)
      setLoading(false)
    })
    return () => { alive = false }
  }, [open, data, meta, corpus, slug, chapter])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [open])

  if (meta === undefined || meta === null) return null

  const seal = SITE_MAP[corpus]?.brand || ''
  const entryLabel = `白话${bookTitle}`
  const chapterName = chapterLabel || `第${chapter}${sectionUnit}`
  // 易经:卦走 /hexagram/:id/baihua、经传走 /classics/:book/:ch/baihua;其余 corpus 走 /<home>/<slug>/baihua/<ch>
  const fullPath = corpus === 'yijing'
    ? (slug === 'hexagrams' ? `/hexagram/${chapter}/baihua` : `/classics/${slug}/${chapter}/baihua`)
    : `${SITE_MAP[corpus]?.home || ''}/${slug}/baihua/${chapter}`
  const goFullPage = () => { setOpen(false); navigate(fullPath) }
  const display = data || meta

  return (
    <>
      {variant === 'inline' ? (
        // 诗级入口:贴在诗题右侧的药丸（诗经等一章多首的书）。无该首白话时上面已 return null,
        // 故「有深读的诗」天然被标出来,没有的就是纯诗题——不泛滥,同「桥」的分寸。
        <button className="baihua-pill" onClick={() => setOpen(true)} aria-expanded={open} aria-label={`${entryLabel} · ${chapterName}`}>
          白话<span aria-hidden="true"> ›</span>
        </button>
      ) : (
        <button className={`baihua-entry ${meta.featured ? 'baihua-entry--featured' : ''}`} onClick={() => setOpen(true)} aria-expanded={open}>
          {seal && <span className="baihua-entry__seal">{seal}</span>}
          <span className="baihua-entry__text">
            <span className="baihua-entry__title">
              {entryLabel} · {chapterName}
              {meta.featured && <span className="baihua-entry__flag">总纲</span>}
            </span>
            <span className="baihua-entry__hint">大白话 + 配图，把这一章讲给完全没读过的人 · 点开</span>
          </span>
          <span className="baihua-entry__chev" aria-hidden="true">▸</span>
        </button>
      )}

      {open && createPortal(
        <div
          className="baihua-overlay"
          data-site={corpus}
          role="dialog"
          aria-modal="true"
          aria-label={`${entryLabel} · ${chapterName}`}
        >
          <div className="baihua-overlay__backdrop" onClick={() => setOpen(false)} />
          {/* 头部条浮在正文之上(不占文档流),收起时平移出视口——布局不变，正文不跳 */}
          <aside className="baihua-drawer" style={barStyle}>
            <div ref={barRef} className={`baihua-drawer__bar${hidden ? ' baihua-drawer__bar--hidden' : ''}`}>
              <header className="baihua-drawer__head">
                <div className="baihua-drawer__titles">
                  {seal && <span className="baihua-drawer__seal">{seal}</span>}
                  <span className="baihua-drawer__titletext">
                    <span className="baihua-drawer__brand">{entryLabel}</span>
                    <span className="baihua-drawer__chap">{chapterName}{display.subtitle ? ` · ${display.subtitle}` : ''}</span>
                  </span>
                </div>
                <div className="baihua-drawer__actions">
                  <button onClick={goFullPage} aria-label="整页研读" title="整页研读（独立页 · 可收藏分享）">⤢</button>
                  <button onClick={() => setOpen(false)} aria-label="关闭" title="关闭（Esc）">✕</button>
                </div>
              </header>
              <div className="baihua-drawer__toolbar">
                <span className="baihua-drawer__toolbar-label">字体</span>
                <FontFamilyControl />
                <span className="baihua-drawer__toolbar-label">字号</span>
                <FontScaleControl />
              </div>
            </div>
            <div className="baihua-drawer__body" onScroll={onScroll}>
              {loading && <p className="text-faint">正在载入白话…</p>}
              {!loading && data && <BaihuaArticle data={data} />}
              {!loading && !data && <p className="text-faint">这一章白话暂时无法载入。</p>}
            </div>
          </aside>
        </div>,
        document.body,
      )}
    </>
  )
}
