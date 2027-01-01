import { useParams, Link, useNavigate, useLocation } from 'react-router-dom'
import { hexagramSeoTitle } from '../../reader/seoTitle.js'
import { useState, useEffect, useMemo, useRef } from 'react'
import HexagramFigure from '../components/HexagramFigure.jsx'
import TrigramBadge from '../components/TrigramBadge.jsx'
import ClassicText from '../components/ClassicText.jsx'
import LineRow from '../components/LineRow.jsx'
import MarkableBlock from '../components/MarkableBlock.jsx'
import DerivationStrip from '../components/DerivationStrip.jsx'
import TermTip from '../components/TermTip.jsx'
import AnnotatedText from '../components/AnnotatedText.jsx'
import { getHexagram, hexagramByBinary } from '../data.js'
import { getBianGua, lineTitle } from '../engine/transforms.js'
import { getPalace } from '../engine/bagong.js'
import { getNajia } from '../engine/najia.js'
import {
  addRecentHexagram,
  getBookmarks,
  toggleBookmark,
  getCorpusMarks,
  toggleCorpusMark,
  getCorpusNotes,
  saveCorpusNote,
} from '../storage.js'
import { getHexAnchors } from '../zhushiAnchored.js'
import { useXiangzhu } from '../../reader/xiangzhu.js'
import { BaseSpot, useBasePrefetch } from '../../base/BaseSpot.jsx'
import shili from '../../../data/yijing/shili.json'
import shishi from '../../../data/yijing/shishi.json'
import BaihuaBlock from '../../reader/BaihuaBlock.jsx'
import QuoteCard from '../../reader/QuoteCard.jsx'
import { useSettings } from '../SettingsContext.jsx'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { hexSegs } from '../hexSegs.js'
import { ReadEnd, useReadSpot } from '../../reading/readSpot.jsx'
import HighlightLayer from '../../highlights/HighlightLayer.jsx'
import { useHighlights } from '../../highlights/useHighlights.js'
import CommentSection from '../../comments/CommentSection.jsx'

const MARK_CORPUS = 'yijing'
const MARK_SLUG = 'hexagrams'

function NajiaSection({ binary }) {
  const [open, setOpen] = useState(false)
  const palace = getPalace(binary)
  const najia = getNajia(binary)
  if (!palace || !najia) return null

  // 显示顺序：上爻在上（6→1）
  const rows = [...najia].reverse()

  return (
    <section id="najia" className="detail-section">
      <button className="detail-section__toggle" onClick={() => setOpen(o => !o)}>
        <h2 className="detail-section__title">
          纳甲
          <span className="detail-section__subtitle">——给每一爻配上天干地支，是汉代六爻占法的底盘</span>
        </h2>
        <span>{open ? '▲\uFE0E' : '▼\uFE0E'}</span>
      </button>
      {open && (
        <div className="najia-body">
          <table className="najia-table">
            <thead>
              <tr>
                <th><TermTip term="shiyao">爻位</TermTip></th>
                <th>纳干支</th>
                <th>五行</th>
                <th><TermTip term="liuqin">六亲</TermTip></th>
                <th><TermTip term="shiyao">世</TermTip><span className="najia-sep">/</span><TermTip term="yingyao">应</TermTip></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ pos, gan, zhi, element, liuqin }) => {
                const isShi = pos === palace.shi
                const isYing = pos === palace.ying
                return (
                  <tr key={pos} className={isShi ? 'najia-row--shi' : isYing ? 'najia-row--ying' : ''}>
                    <td>{lineTitle(pos, binary[pos - 1] === '1')}</td>
                    <td>{gan}{zhi}</td>
                    <td>{element}</td>
                    <td>{liuqin}</td>
                    <td>
                      {isShi && <span className="najia-shi">世</span>}
                      {isYing && <span className="najia-ying">应</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="najia-note">
            纳甲依京房八宫体系，由算法生成；六爻实占（用神、六神）不在本站范围。
          </p>
        </div>
      )}
    </section>
  )
}

export default function HexagramDetailPage() {
  const { id } = useParams()
  const hex = getHexagram(Number(id))
  usePageTitle(hex ? hexagramSeoTitle({ fullName: hex.fullName, id: hex.id }) : null)
  const navigate = useNavigate()
  const { hash } = useLocation()
  const { settings, setSettings } = useSettings()

  const [previewLine, setPreviewLine] = useState(null) // 1-indexed or null
  const [hoveredLine, setHoveredLine] = useState(null)
  const [bookmarked, setBookmarked] = useState(() => getBookmarks().includes(Number(id)))
  const [quoteContent, setQuoteContent] = useState(null) // {original, translation, source} | null
  const [marks, setMarks] = useState(() => getCorpusMarks())
  const [notes, setNotes] = useState(() => getCorpusNotes())
  const [editingKey, setEditingKey] = useState(null)
  const [draft, setDraft] = useState('')
  const [copiedKey, setCopiedKey] = useState(null)
  const copiedTimerRef = useRef(null)
  const [tuanOpen, setTuanOpen] = useState(true)
  const [xiangOpen, setXiangOpen] = useState(true)
  const [wenyangOpen, setWenyangOpen] = useState(() => hash.startsWith('#wenyan'))

  useEffect(() => {
    if (hex) {
      addRecentHexagram(hex.id)
      setPreviewLine(null)
      setQuoteContent(null)
      setBookmarked(getBookmarks().includes(hex.id))
      setEditingKey(null)
      setDraft('')
      setCopiedKey(null)
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
    }
  }, [id])

  useEffect(() => () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
  }, [])

  // hash 锚点定位(卦辞/彖/象/每条爻/文言等逐句复制链接、分享卡深链);SPA 首次渲染时目标元素
  // 可能还没挂载,浏览器原生的一次性锚点跳转会扑空,故仿 ClassicReader 用双 rAF 等布局稳定再定位。
  // 文言传默认折叠(wenyangOpen 初值 false),深链落在其中时目标元素压根不会渲染,须先展开。
  useEffect(() => {
    if (!hash) return
    if (hash.slice(1).startsWith('wenyan')) setWenyangOpen(true)
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const el = document.getElementById(decodeURIComponent(hash.slice(1)))
        if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' })
      })
    })
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2) }
  }, [hash, id])

  // 翻页(v10 §6):桌面 ←→ 键;移动端横滑(横向>60 且纵向<30,避开内部横向滚动元素)
  useEffect(() => {
    if (!hex) return
    const goPrev = () => hex.id > 1 && navigate(`/hexagram/${hex.id - 1}`)
    const goNext = () => hex.id < 64 && navigate(`/hexagram/${hex.id + 1}`)

    function onKey(e) {
      const tag = e.target.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable) return
      if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return   // ⇧ + 方向键是在选字(划线),不翻卦
      if (e.key === 'ArrowLeft') goPrev()
      if (e.key === 'ArrowRight') goNext()
    }

    let touchStart = null
    function onTouchStart(e) {
      if (e.touches.length !== 1) { touchStart = null; return }
      if (e.target.closest('.bagong-scroll, .najia-body, input, textarea')) { touchStart = null; return }
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    }
    function onTouchEnd(e) {
      if (!touchStart) return
      const dx = e.changedTouches[0].clientX - touchStart.x
      const dy = e.changedTouches[0].clientY - touchStart.y
      touchStart = null
      const sel = document.getSelection()
      if (sel && !sel.isCollapsed) return   // 正在选字(划线):横拖的是选区,不翻卦
      if (Math.abs(dx) > 60 && Math.abs(dy) < 30) (dx > 0 ? goPrev : goNext)()
    }

    window.addEventListener('keydown', onKey)
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchend', onTouchEnd)
    }
  }, [id])

  // 详注(docs/xiangzhu-spec.md):本卦一个分片,部位键 judgment/tuan/daxiang/l1–6/x1–6/use/xuse/w0…;
  // 先按简注渲染,分片到了原地升级。hook 须在提前 return 之前。
  const xzAll = useXiangzhu('yijing', 'hexagrams', hex ? [hex.id] : [])
  const xzPart = (key) => (hex && xzAll[hex.id]?.[key]) || null
  // 组包(占辞与爻位概念卡):注释气泡里的「概念 ›」;坐标 = 卦序 + 部位键(与详注同)
  useBasePrefetch('yijing', 'hexagrams')
  // 划线与批注(与书桌同一份,highlights 键):段下标 = 书桌这一卦的段次(hexSegs),标在各部位上,页末挂 HighlightLayer
  const pageRef = useRef(null)
  const allHighlights = useHighlights()
  const segs = useMemo(() => hexSegs(hex), [hex])
  const hlChapters = useMemo(() => (hex ? [{ no: hex.id, paragraphs: segs }] : []), [hex, segs])
  const segNo = (part) => segs.findIndex((s) => s.part === part)
  const hlFor = (part) => { const i = segNo(part); return i < 0 ? null : { 'data-hl-ch': hex.id, 'data-hl-seg': i } }
  const hlCount = Object.values(allHighlights).filter((h) => h.corpus === MARK_CORPUS && h.slug === MARK_SLUG).length

  useReadSpot('yijing', 'hexagrams', hex?.id)
  const sp = (seg) => (hex ? { corpus: 'yijing', slug: 'hexagrams', ch: hex.id, seg, hlSeg: segNo(seg) } : null)

  if (!hex) {
    return (
      <div className="page-content">
        <p className="text-faint">未找到第 {id} 卦</p>
        <Link to="/hexagrams" className="btn btn--secondary">返回总览</Link>
      </div>
    )
  }

  const prevHex = getHexagram(hex.id - 1)
  const nextHex = getHexagram(hex.id + 1)

  // 头部卦画: 点击爻预览变卦
  const previewBinary = previewLine != null
    ? getBianGua(hex.binary, [previewLine])
    : hex.binary
  const previewHex = previewLine != null ? hexagramByBinary.get(previewBinary) : null

  function handleLineClick(pos) {
    setPreviewLine(prev => prev === pos ? null : pos)
  }

  function handleBookmark() {
    const next = toggleBookmark(hex.id)
    setBookmarked(next.includes(hex.id))
  }

  function markKeyFor(itemId) {
    return `${MARK_CORPUS}:${MARK_SLUG}:${hex.id}:${itemId}`
  }

  function handleToggleMark(itemId, snippet) {
    setMarks({ ...toggleCorpusMark(MARK_CORPUS, MARK_SLUG, hex.id, itemId, snippet) })
  }

  function handleOpenEdit(markKey, text) {
    setEditingKey(markKey)
    setDraft(text)
  }

  function handleSaveNote(itemId, snippet) {
    setNotes({ ...saveCorpusNote(MARK_CORPUS, MARK_SLUG, hex.id, itemId, draft, snippet) })
    setEditingKey(null)
  }

  function handleCancelEdit() {
    setEditingKey(null)
  }

  function handleCopyLink(anchorId) {
    const url = `${window.location.origin}${window.location.pathname}#${anchorId}`
    try {
      navigator.clipboard?.writeText(url)
    } catch { /* clipboard 不可用 */ }
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
    setCopiedKey(anchorId)
    copiedTimerRef.current = setTimeout(() => setCopiedKey(null), 1500)
  }

  function openQuote(original, translation, part) {
    setQuoteContent({
      original,
      translation,
      source: `《易经》· ${hex.name}卦（第${hex.id}卦）${part ? ` · ${part}` : ''}`,
    })
  }

  const markProps = {
    marks,
    notes,
    editingKey,
    draft,
    copiedKey,
    onToggleMark: handleToggleMark,
    onOpenEdit: handleOpenEdit,
    onSaveNote: handleSaveNote,
    onCancelEdit: handleCancelEdit,
    onCopyLink: handleCopyLink,
    onSetDraft: setDraft,
  }

  // 判断爻的标记: 爻位置 → lineTitle
  function getMovingLabel() {
    if (previewLine == null) return null
    const lt = lineTitle(previewLine, hex.binary[previewLine - 1] === '1')
    return lt
  }

  return (
    <div className="detail-page" ref={pageRef}>
      {/* 右侧锚点目录 */}
      <nav className="detail-toc" aria-label="页面目录">
        <a href="#judgment">卦辞</a>
        <a href="#tuan">彖</a>
        <a href="#xiang">象</a>
        <a href="#lines">六爻</a>
        {hex.extra?.wenyan && <a href="#wenyan">文言</a>}
        <a href="#najia">纳甲</a>
        <a href="#related">关联</a>
      </nav>

      <div className="detail-content">
        {/* ① 头部 */}
        <header className="detail-header">
          <div className="detail-header__figure">
            <HexagramFigure
              binary={previewBinary}
              size="lg"
              interactive="toggle-moving"
              movingLines={previewLine ? [previewLine] : []}
              onLineClick={handleLineClick}
              highlightLine={hoveredLine}
              label={`${hex.fullName}卦画，点击爻预览变卦`}
            />
            {previewHex && previewLine != null && (
              <div className="detail-preview-card">
                <span className="detail-preview-card__label">{getMovingLabel()}动</span>
                <span className="detail-preview-card__arrow">→</span>
                <Link to={`/hexagram/${previewHex.id}`} className="detail-preview-card__link">
                  <strong>变为{previewHex.fullName}</strong>
                  <span>第{previewHex.id}卦 →</span>
                </Link>
                <button className="detail-preview-card__close" onClick={() => setPreviewLine(null)} aria-label="还原">✕</button>
              </div>
            )}
          </div>

          <div className="detail-header__info">
            <div className="detail-header__name-row">
              <h1 className="detail-header__name">{hex.name}</h1>
              <span className="detail-header__seal" aria-hidden="true">{hex.name}</span>
            </div>
            <p className="detail-header__pinyin">{hex.pinyin} · 第{hex.id}卦</p>
            <div className="detail-header__trigrams">
              <TrigramBadge trigramId={hex.upperTrigram} /> 上
              <span className="detail-header__sep">·</span>
              <TrigramBadge trigramId={hex.lowerTrigram} /> 下
            </div>
            <p className="detail-header__fullname">{hex.fullName}</p>
            <DerivationStrip hexagram={hex} />
            <div className="detail-header__actions">
              <button
                className={`bookmark-btn ${bookmarked ? 'bookmark-btn--active' : ''}`}
                onClick={handleBookmark}
                aria-label={bookmarked ? '取消收藏' : '收藏此卦'}
              >
                {bookmarked ? '★ 已收藏' : '☆ 收藏'}
              </button>
              <Link to={`/workbench?gua=${hex.id}`} className="btn btn--primary">
                以此卦推演 →
              </Link>
            </div>
          </div>
        </header>

        {/* 译文开关 */}
        <div className="detail-toggle-row">
          <label className="toggle-label">
            <span>显示译文</span>
            <button
              type="button"
              role="switch"
              className={`switch switch--sm ${settings.showTranslation ? 'switch--on' : ''}`}
              aria-checked={!!settings.showTranslation}
              aria-label="显示译文"
              onClick={() => setSettings({ showTranslation: !settings.showTranslation })}
            >
              <span className="switch__knob" aria-hidden="true" />
            </button>
          </label>
          <Link to="/zhaji" className="read-toolbar__zhaji" title="全部划线与批注(选中原文或译文即可划线)">
            札记{hlCount > 0 ? ` · ${hlCount}` : ''}
          </Link>
        </div>

        {/* ② 卦辞 */}
        <section id="judgment" className="detail-section">
          <h2 className="detail-section__title">卦辞</h2>
          <MarkableBlock
            {...markProps}
            markKey={markKeyFor('judgment')}
            itemId="judgment"
            hl={hlFor('judgment')}
            anchorOnParent
            original={hex.judgment.original}
            translation={hex.judgment.translation}
            sourceLabel="卦辞"
            onQuote={openQuote}
          >
            <BaseSpot value={sp('judgment')}><ClassicText original={hex.judgment.original} translation={hex.judgment.translation} annotate detail={xzPart('judgment')} /></BaseSpot>
          </MarkableBlock>
        </section>

        {/* ③ 彖传 */}
        <section id="tuan" className="detail-section">
          <button className="detail-section__toggle" onClick={() => setTuanOpen(o => !o)}>
            <h2 className="detail-section__title">彖传</h2>
            <span>{tuanOpen ? '▲\uFE0E' : '▼\uFE0E'}</span>
          </button>
          {tuanOpen && (
            <MarkableBlock
              {...markProps}
              markKey={markKeyFor('tuan')}
              itemId="tuan"
              hl={hlFor('tuan')}
              anchorOnParent
              original={hex.tuan.original}
              translation={hex.tuan.translation}
              sourceLabel="彖传"
              onQuote={openQuote}
            >
              <BaseSpot value={sp('tuan')}><ClassicText original={hex.tuan.original} translation={hex.tuan.translation} anchors={getHexAnchors(hex.id, 'tuan')} detail={xzPart('tuan')} /></BaseSpot>
            </MarkableBlock>
          )}
        </section>

        {/* ③ 大象传 */}
        <section id="xiang" className="detail-section">
          <button className="detail-section__toggle" onClick={() => setXiangOpen(o => !o)}>
            <h2 className="detail-section__title">象传</h2>
            <span>{xiangOpen ? '▲\uFE0E' : '▼\uFE0E'}</span>
          </button>
          {xiangOpen && (
            <MarkableBlock
              {...markProps}
              markKey={markKeyFor('daxiang')}
              itemId="daxiang"
              hl={hlFor('daxiang')}
              anchorId="xiang"
              anchorOnParent
              original={hex.daxiang.original}
              translation={hex.daxiang.translation}
              sourceLabel="象传"
              onQuote={openQuote}
            >
              <BaseSpot value={sp('daxiang')}><ClassicText original={hex.daxiang.original} translation={hex.daxiang.translation} anchors={getHexAnchors(hex.id, 'daxiang')} detail={xzPart('daxiang')} /></BaseSpot>
            </MarkableBlock>
          )}
        </section>

        {/* ④ 六爻 — 初爻在上方(按阅读顺序) */}
        <section id="lines" className="detail-section">
          <h2 className="detail-section__title">六爻</h2>
          <div className="lines-list">
            {hex.lines.map((line, i) => (
              <LineRow
                key={i}
                line={line}
                pos={i + 1}
                binary={hex.binary}
                onHover={setHoveredLine}
                isHighlighted={hoveredLine === i + 1}
                guazhu={hex.guazhu}
                xiaoxiangAnchors={getHexAnchors(hex.id, 'xiaoxiang', i + 1)}
                lineDetail={xzPart(`l${i + 1}`)}
                xiaoxiangDetail={xzPart(`x${i + 1}`)}
                spotFor={sp}
                hlFor={hlFor}
                onQuote={openQuote}
                markKeyFor={markKeyFor}
                markProps={markProps}
              />
            ))}
            {/* 用九/用六 */}
            {hex.extra?.use && (
              <div className="line-row line-row--use">
                <div className="line-row__header">
                  <span className="line-row__title">{hex.extra.use.title}</span>
                </div>
                <MarkableBlock
                  {...markProps}
                  markKey={markKeyFor('use')}
                  itemId="use"
                  original={hex.extra.use.original}
                  translation={hex.extra.use.translation}
                  sourceLabel={hex.extra.use.title}
                  onQuote={openQuote}
                >
                  <p className="line-row__text" {...hlFor('use')} data-hl-layer="o"><AnnotatedText text={hex.extra.use.original} detail={xzPart('use')} spot={sp('use')} /></p>
                </MarkableBlock>
                {hex.extra.use.xiaoxiang?.original && (
                  <MarkableBlock
                    {...markProps}
                    markKey={markKeyFor('use-xiaoxiang')}
                    itemId="use-xiaoxiang"
                    original={hex.extra.use.xiaoxiang.original}
                    translation={hex.extra.use.xiaoxiang.translation}
                    sourceLabel={`${hex.extra.use.title} · 小象`}
                    onQuote={openQuote}
                  >
                    <p className="line-row__xiaoxiang" {...hlFor('xuse')} data-hl-layer="o">
                      {getHexAnchors(hex.id, 'xiaoxiang', 'use') || xzPart('xuse')
                        ? <AnnotatedText text={hex.extra.use.xiaoxiang.original} anchors={getHexAnchors(hex.id, 'xiaoxiang', 'use')} dict={false} detail={xzPart('xuse')} spot={sp('xuse')} />
                        : hex.extra.use.xiaoxiang.original}
                    </p>
                  </MarkableBlock>
                )}
                {settings.showTranslation && (
                  <>
                    {hex.extra.use.translation && <p className="line-row__translation">〔译〕<span {...hlFor('use')} data-hl-layer="t">{hex.extra.use.translation}</span></p>}
                    {hex.extra.use.xiaoxiang?.translation && (
                      <p className="line-row__translation line-row__translation--xiang">〔象〕<span {...hlFor('xuse')} data-hl-layer="t">{hex.extra.use.xiaoxiang.translation}</span></p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 卦辞到六爻读完就算这一卦读到了末尾;文言、纳甲、关联是附在后面的 */}
        <ReadEnd corpus="yijing" slug="hexagrams" ch={hex.id} />

        {/* ⑤ 文言传(仅乾坤) */}
        {hex.extra?.wenyan?.length > 0 && (
          <section id="wenyan" className="detail-section">
            <button className="detail-section__toggle" onClick={() => setWenyangOpen(o => !o)}>
              <h2 className="detail-section__title">文言传</h2>
              <span>{wenyangOpen ? '▲\uFE0E' : '▼\uFE0E'}</span>
            </button>
            {wenyangOpen && (
              <div className="wenyan-body">
                {hex.extra.wenyan.map((para, i) => (
                  <MarkableBlock
                    key={i}
                    {...markProps}
                    markKey={markKeyFor(`wenyan${i}`)}
                    itemId={`wenyan${i}`}
                    hl={hlFor(`w${i}`)}
                    original={para.original}
                    translation={para.translation}
                    sourceLabel="文言传"
                    onQuote={openQuote}
                  >
                    <BaseSpot value={sp(`w${i}`)}><ClassicText original={para.original} translation={para.translation} anchors={getHexAnchors(hex.id, 'wenyan', i)} detail={xzPart(`w${i}`)} /></BaseSpot>
                  </MarkableBlock>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ⑥ 纳甲（默认折叠） */}
        <NajiaSection binary={hex.binary} />

        {/* ⑦ 关联 */}
        <section id="related" className="detail-section">
          <h2 className="detail-section__title">关联</h2>
          {hex.xugua && <p className="related-text"><span className="related-label">序卦：</span>{hex.xugua}</p>}
          {hex.zagua && <p className="related-text"><span className="related-label">杂卦：</span>{hex.zagua}</p>}
          {(() => {
            const refs = shili.filter(s => s.casts.some(c => c.ben === hex.id || c.zhi === hex.id))
            return refs.length > 0 && (
              <p className="related-text">
                <span className="related-label">筮例：</span>
                {refs.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && ' · '}
                    <Link to={`/shili/${s.id}`} className="related-shili-link">{s.title}</Link>
                  </span>
                ))}
              </p>
            )
          })()}
          {(() => {
            const refs = shishi.filter(s => s.hexRefs.some(r => r.hex === hex.id))
            return refs.length > 0 && (
              <p className="related-text">
                <span className="related-label">史事：</span>
                {refs.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && ' · '}
                    <Link to={`/basics/shishi#${s.id}`} className="related-shili-link">{s.title}</Link>
                  </span>
                ))}
              </p>
            )
          })()}
        </section>

        {/* 白话深读（design-v22:一卦一厚文 + 周边关联 + 五至八图）——有该卦白话才显示 */}
        <BaihuaBlock corpus="yijing" slug="hexagrams" chapter={hex.id} bookTitle="易经" sectionUnit="卦" chapterLabel={`${hex.name}卦（第${hex.id}卦）`} />

        {/* 评论区。锚点与上面的白话模块同一套(yijing/hexagrams/卦号)。
            #158 下线整卦笔记时就把这个位置留出来了,但一直没接上 ——
            于是 64 卦(易经最主要的阅读面)始终没有评论入口,而其他经典都有。 */}
        <CommentSection corpus="yijing" slug="hexagrams" chapter={String(hex.id)} />

        {/* prev/next */}
        <div className="detail-nav">
          {prevHex ? (
            <Link to={`/hexagram/${prevHex.id}`} className="detail-nav__prev">
              ← 第{prevHex.id}卦 {prevHex.name}
            </Link>
          ) : <span />}
          {nextHex && (
            <Link to={`/hexagram/${nextHex.id}`} className="detail-nav__next">
              第{nextHex.id}卦 {nextHex.name} →
            </Link>
          )}
        </div>
        {quoteContent && (
          <QuoteCard
            original={quoteContent.original}
            translation={quoteContent.translation}
            source={quoteContent.source}
            href={`/hexagram/${hex.id}`}
            onClose={() => setQuoteContent(null)}
          />
        )}
      </div>
      <HighlightLayer rootRef={pageRef} corpus={MARK_CORPUS} slug={MARK_SLUG} chapters={hlChapters} all={allHighlights} />
    </div>
  )
}
