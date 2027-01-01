import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import ClassicText from '../yijing/components/ClassicText.jsx'
import QuoteCard from './QuoteCard.jsx'
import { useSettings } from '../yijing/SettingsContext.jsx'
import { FONT_SCALE_STEPS, getCorpusMarks, toggleCorpusMark, getCorpusNotes, saveCorpusNote, saveReadPos, getReadPos, getReadPath, setReadPath } from '../yijing/storage.js'
import CommentSection from '../comments/CommentSection.jsx'
import { StarIcon, PenIcon, LinkIcon, CheckIcon, CardIcon } from './ActIcons.jsx'
import ChapterColophon from './ChapterColophon.jsx'
import ChapterSheet from './ChapterSheet.jsx'
import { useShell } from '../../shell/shell.js'
import ProsodyRow, { ProsodyLegend } from './ProsodyRow.jsx'
import { loadProsodyBooks, analyzeParagraphs, getRhymeBook } from './prosody.js'
import { useXiangzhu } from './xiangzhu.js'
import { BaseSpot, useBasePrefetch } from '../base/BaseSpot.jsx'
import ChapterNeeds from '../base/ChapterNeeds.jsx'
import { useReadLayer, planPara, pathPlan, groupForPath } from '../study/readLayer.js'
import { SectionHead, StepHead, LabelLine, GistLine, ThesisLine, StanzaCompare, PathBar, SkipRow, LinesSwitch } from '../study/ReadLayer.jsx'
import HighlightLayer from '../highlights/HighlightLayer.jsx'
import { useHighlights } from '../highlights/useHighlights.js'
import { ReadEnd, useReadSpot } from '../reading/readSpot.jsx'

// 本章注疏一览(Tier 1):遍历该章各段 anchors,折叠列出,替逐词悬停。
function ChapterNotes({ chapter, getAnchors }) {
  const notes = []
  chapter.paragraphs.forEach((p, i) => {
    const ents = getAnchors(chapter.no, i)
    if (ents) ents.forEach((e) => notes.push(e))
  })
  if (!notes.length) return null
  return (
    <details className="chapter-notes">
      <summary className="chapter-notes__summary">本章注疏 · {notes.length} 条</summary>
      <dl className="chapter-notes__list">
        {notes.map((e, k) => (
          <div key={k} className="chapter-notes__item">
            <dt className="chapter-notes__term">{e.term}</dt>
            <dd className="chapter-notes__note">
              {e.note}
              {e.qiao && <Link to={e.qiao.to} className="zhu-qiao-link"> {e.qiao.label}</Link>}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

// 单页长经按章 memo(金刚经 32 分约 1 万节点):scroll-spy 每跨一章改 activeAnchor(目录高亮、详注分片窗口),
// 此前整页 32 章跟着重渲染,一次 250–450ms 长任务。render 是闭包,deps 列出这一章渲染用到的全部值,
// 逐项 Object.is 相同即复用上次的元素(sectionDeps 漏列一项 = 那一项变了这一章不更新,加东西时照着补)。
export const sameDeps = (a, b) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
// props 的缺省函数提到模块级:写在解构缺省里每次渲染都是新函数,单页 memo 的 deps 永远不等
const NONE = () => null
const NO_CLASS = () => ''
const NO_HREF = () => '#'
const defaultAnchorId = (no) => `ch-${no}`
export const MemoBlock = memo(function MemoBlock({ render }) { return render() }, (a, b) => sameDeps(a.deps, b.deps))

// 通用经典阅读器(v14 §3)——平台级,跨站共用。
// 易经经传 / 道藏逐章 / 短经单页 三处皆以此为核,差异全由 props 注入:
//   mode 'paged'|'single';chapters;chapter(逐章当前);tocBack(目录头);
//   chapterLabel(c);chapterHref(no)(逐章路由);anchorId(no)(单页锚点);
//   getAnchors(no,i);renderYanyi(no)?;header?(单页题解)
export default function ClassicReader({
  mode = 'paged',
  chapters,
  chapter,
  tocBack,
  chapterLabel,
  chapterSub = null,       // (c) => 章题下一行小字(古文观止:出处/作者「王勃」「出自《左传》」),无则不渲染
  chapterHref,
  anchorId = defaultAnchorId,
  getAnchors = NONE,
  renderYanyi = NONE,
  renderBaihua = NONE,   // 白话模块入口条（design-v22），挂在章题之下
  renderPoemHead = NONE, // 一章多首的书(诗经):诗题段升格为诗头 + 诗级白话入口
  renderPieceHead = NONE, // 一章多条的书(传习录):无标题段可认,故在某段之前插入「条头」
  hiddenHint = '',             // paraClass 把当前屏的段全部隐藏时显示的一句话
  toolbarExtra = null,         // 工具条末尾的附加控件(观数·滴天髓的分层档位)
  paraClass = NO_CLASS,        // 段的附加类名(观数·滴天髓:按 纲领/原注/任氏 分层,供折叠与着重)
  renderParaExtra = NONE, // 段内附加件(观数:命例段下挂四柱图)。落在 .read-para__body 之内,故不受段的 paint 包含裁剪
  // 长章拆页(owner 2026-07-30):章仍是第 N 章(全站译文/注疏/白话/收藏/锚点皆按章号索引,
  // 不可动),只在「显示层」把超长章分屏。partOf(章) → [{from,to,label}] 或 null(不拆)。
  posCtx = null,               // {slug} —— 记段级续读位置;不传则不记
  partsOf = NONE,
  anchorsOf = NONE,      // (章) → [{from, label}] 章内锚点(诗题/条目);没有则 null
  part = 1,                    // 当前部分(1 起),由 ?p= 驱动
  partHref = NO_HREF,        // (章号, 部分号) → 链接
  paraLabel = NONE,
  header = null,
  sectionUnit = '章',
  verse = false,    // 诗体经按句读换行(黄庭等,#143)
  bookTitle = '',   // 金句卡署名用(#147);也用于章末牌记的引用格式
  attribution = '',  // 撰人/编者(texts.json),章末牌记自报家门用
  bookHref = '',     // 该书题解页,牌记里指往「择本要点」
  markCtx = null,   // {corpus, slug}:启用读经站段落收藏/笔记(Tier 2);null 则关闭
  commentCtx = null, // {corpus, slug}:仅 paged 模式在章末启用评论区
  // 诗词曲格律层(design-v24 §7.3):{ scheme:'pingshui'|'cilin'|'zhongyuan', tones:boolean } 或 null。
  // 非 null 时工具条出「格律」开关(settings.prosody);开启才动态载入韵书,在每个韵文段原文之下挂 ProsodyRow。
  prosody = null,
  // 详注层(docs/xiangzhu-spec.md):{corpus, slug} —— 按章取分片(不按屏),与简注合并后挂在原文上;null 则只有简注
  xiangzhu = null,
}) {
  const { settings, setSettings } = useSettings()
  const { hash, pathname, search } = useLocation()
  const navigate = useNavigate()
  const single = mode === 'single'
  const multi = chapters.length > 1

  // 段落收藏 / 笔记(仅 markCtx 存在时)
  const [marks, setMarks] = useState(() => (markCtx ? getCorpusMarks() : {}))
  const [notes, setNotes] = useState(() => (markCtx ? getCorpusNotes() : {}))
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState('')
  const [copiedSeg, setCopiedSeg] = useState(null)
  // 触屏:段落操作按钮默认收起,点段尾小点才展开(一次只开一段);鼠标端仍是 hover 出、此 state 不起作用
  const [actsOpen, setActsOpen] = useState(null)
  const [cardSeg, setCardSeg] = useState(null)   // 金句卡(#147):{original, translation, source, href}
  // 单页长经(金刚经 32 分/黄庭 36 章铺一页)scroll-spy:点亮侧栏当前章 + 回显移动端 select(#145)。
  // 当前章 = 顶部已越过工具条线(130px)的最后一章;rAF 节流,挂载即同步算一次(不依赖后台 rAF)。
  const [activeAnchor, setActiveAnchor] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  // 报给阅读时钟:停在哪一章、哪一屏;正文末尾另有 ReadEnd 记号(「我的书房」据此判读过)
  const at = markCtx || commentCtx
  const spotCh = single ? (activeAnchor || chapters[0]?.no) : chapter
  const spotCur = single ? null : chapters.find((c) => c.no === chapter)
  const spotParts = spotCur ? partsOf(spotCur) : null
  useReadSpot(at?.corpus, at?.slug, single || spotCur ? spotCh : null, {
    screen: spotParts ? Math.min(Math.max(1, part), spotParts.length) : 1, screens: spotParts?.length || 1, single,
  })
  // 详注分片:逐章模式取当前章;单页模式取当前读到的章及前后各一(随滚动补,不一次取全书)
  const xzNos = (() => {
    if (!xiangzhu) return []
    if (!single) return [chapter]
    const at = Math.max(0, chapters.findIndex((c) => c.no === activeAnchor))
    return chapters.slice(Math.max(0, at - 1), at + 2).map((c) => c.no)
  })()
  const xz = useXiangzhu(xiangzhu?.corpus, xiangzhu?.slug, xzNos)
  // 组包(概念卡 / 典故):注释气泡里的「概念 ›」「典故 ›」——坐标沿用详注的 {corpus, slug}
  useBasePrefetch(xiangzhu?.corpus, xiangzhu?.slug)
  // 读法层(docs/desk-reading-spec.md §7.2):本书有读法包、设置开着才取当前章所在那一片;坐标同详注的 {corpus, slug}
  const rlOpt = { says: settings.readSpeakers !== false, sections: settings.readSections !== false, gist: settings.readGist === true,
    paths: settings.readPaths !== false, lines: settings.readLines === true }
  const rl = useReadLayer(xiangzhu?.corpus, xiangzhu?.slug, single ? chapters.map((c) => c.no) : [chapter],
    rlOpt.says || rlOpt.sections || rlOpt.gist || rlOpt.paths || rlOpt.lines)
  const showNeeds = !!xiangzhu && settings.readNeeds !== false
  // 筛读(读法包 paths):选的路径按书记在本机;路径不在这本书的包里(包改过)就当通读
  const bookKey = xiangzhu ? `${xiangzhu.corpus}/${xiangzhu.slug}` : ''
  const [pathKey, setPathKey] = useState(() => (bookKey ? getReadPath(bookKey) : ''))
  const [skipOpen, setSkipOpen] = useState(() => new Set())
  useEffect(() => { setPathKey(bookKey ? getReadPath(bookKey) : '') }, [bookKey])
  useEffect(() => { setSkipOpen(new Set()) }, [chapter, part, pathKey])
  const bookPaths = rlOpt.paths ? rl?.paths || null : null
  const activePath = bookPaths?.some((p) => p.k === pathKey) ? pathKey : ''
  const choosePath = (k) => { if (bookKey) setReadPath(bookKey, k); setPathKey(k) }
  // 带锚 / ?seg= 进来的那一段(搜索结果、互指、收藏):不在路径上也照出,免得落地落空
  const forcedSegs = (() => {
    const set = new Set()
    const m1 = /^#p(\d+)$/.exec(hash || '')
    if (m1 && !single) set.add(`${chapter}:${Number(m1[1]) - 1}`)
    const m2 = /^#seg-(\d+)-(\d+)$/.exec(hash || '')
    if (m2) set.add(`${m2[1]}:${m2[2]}`)
    const sg = new URLSearchParams(search || '').get('seg')
    if (sg != null && /^\d+$/.test(sg) && !single) set.add(`${chapter}:${sg}`)
    return set
  })()
  const linesOn = (no) => rlOpt.lines && !!rl?.at(no)?.C.pl
  // 分行读的开关:适合分行的章才出(章题下与筛读同一行;关着时设置浮层里也能开)
  const linesSwitch = (on) => <LinesSwitch on={on} onChange={(v) => setSettings({ readLines: v })} />
  // 章题下:论点一行(论证骨架)+ 筛读 / 分行 + 前置条(组包)
  const chapterTop = (no) => {
    const L = rl?.at(no) || null
    const pl = rlOpt.paths && !!L?.C.pl
    return (
      <>
        {rlOpt.sections && L?.C.th && <ThesisLine text={L.C.th} href={L.p ? `${L.p}#dufa-skeleton` : ''} />}
        {!single && bookPaths?.length > 0 && (
          <PathBar paths={bookPaths} value={activePath} onChange={choosePath} plan={activePath ? pathPlan(L, activePath, no) : null}
            chapterHref={chapterHref} unit={sectionUnit}
            label={(n) => { const c = chapters.find((x) => x.no === n); return c ? chapterLabel(c) : `第 ${n} ${sectionUnit}` }}
            extra={pl ? linesSwitch(rlOpt.lines) : null} />
        )}
        {(single || !bookPaths?.length) && pl && <div className="read-path read-path--lines"><div className="read-path__bar">{linesSwitch(rlOpt.lines)}</div></div>}
        {showNeeds && <ChapterNeeds corpus={xiangzhu.corpus} slug={xiangzhu.slug} ch={no} />}
      </>
    )
  }
  // 一屏的段:有筛读路径时路径外的连着几段收成「略 N 段」(点开就地展开);不在路径上的章整屏收起
  const renderParas = (no, list) => {
    const plan = activePath ? pathPlan(rl?.at(no), activePath, no) : null
    if (!plan || plan.whole) return list.map(([p, i], k) => Para(no, p, i, k === 0))
    const show = (i) => !!plan.segs?.has(i) || forcedSegs.has(`${no}:${i}`)
    const open = new Set([...skipOpen].filter((x) => x.startsWith(`${no}:`)).map((x) => Number(x.split(':')[1])))
    return groupForPath(list, show, open).map((g, k) => (g.type === 'skip'
      ? <SkipRow key={`sk${no}-${g.from}`} n={g.n} onOpen={() => setSkipOpen((st) => new Set([...st, `${no}:${g.from}`]))} />
      : Para(no, g.p, g.i, k === 0)))
  }
  // 论证骨架「摊开」表里点一项:去那一段(同屏就地滚过去,别屏连屏带锚跳),落地闪那一句(?hl=,同搜索结果)
  const jumpSeg = (no) => (seg, hl) => {
    const id = single ? `seg-${no}-${seg}` : `p${seg + 1}`
    const c = chapters.find((x) => x.no === no)
    const ps = c ? partsOf(c) : null
    const pi = ps ? ps.findIndex((x) => seg >= x.from && seg < x.to) : -1
    const base = single ? pathname : pi >= 0 ? partHref(no, pi + 1) : chapterHref(no)
    const q = hl ? `${base.includes('?') ? '&' : '?'}hl=${encodeURIComponent(hl)}` : ''
    navigate(`${base}${q}#${id}`)
  }
  // 节从段中间起(rule 层):左侧细线从 k 处的节头画起——量出节头在段里的高度,写进 --rule-top(只读位置,不动段里的字)
  useLayoutEffect(() => {
    const els = [...document.querySelectorAll('.read-para--rule-from')]
    if (!els.length) return
    const measure = () => els.forEach((el) => {
      const h = el.querySelector('.read-sec--inline')
      if (!h) return
      const top = h.getBoundingClientRect().top - el.getBoundingClientRect().top
      el.style.setProperty('--rule-top', `${Math.max(0, Math.round(top))}px`)
    })
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    els.forEach((el) => ro?.observe(el))
    return () => ro?.disconnect()
  })
  const { shell } = useShell()
  // 划线与批注(与书桌同一份,highlights 键):坐标沿用详注的 {corpus, slug};段容器带 data-hl-ch / data-hl-seg
  const pageRef = useRef(null)
  const allHighlights = useHighlights()
  const hlCtx = xiangzhu
  const bookHlCount = hlCtx ? Object.values(allHighlights).filter((h) => h.corpus === hlCtx.corpus && h.slug === hlCtx.slug).length : 0
  useEffect(() => {
    if (!single) return
    let raf = 0
    const compute = () => {
      raf = 0
      const secs = [...document.querySelectorAll('.dao-single__chapter')]
      if (!secs.length) return
      let cur = Number(secs[0].dataset.no)
      for (const s of secs) {
        if (s.getBoundingClientRect().top <= 130) cur = Number(s.dataset.no)
        else break
      }
      setActiveAnchor(cur)
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(compute) }
    compute()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf) }
  }, [single, chapters])
  // 格律层:开关开 → 载韵书 → 按首分析本屏涉及的章(逐章模式只算当前章,单页模式算全部)。
  // 结果按 章号 → 段下标 → lines 存;关掉即不渲染(已载的韵书留在模块缓存,再开不重载)。
  const prosodyOn = !!(prosody && verse && settings.prosody)
  const prosodyScheme = prosody?.scheme
  const prosodyTones = !!prosody?.tones
  const [prosodyState, setProsodyState] = useState({ status: 'idle', key: '', map: null })
  useEffect(() => {
    if (!prosodyOn) return
    let alive = true
    const key = `${prosodyScheme}|${prosodyTones}|${single ? 'all' : chapter}`
    const target = single ? chapters : chapters.filter((c) => c.no === chapter)
    const compute = () => {
      const map = {}
      for (const c of target) {
        map[c.no] = analyzeParagraphs(c.paragraphs.map((p) => p.original), { scheme: prosodyScheme, tones: prosodyTones })
      }
      setProsodyState({ status: 'ready', key, map })
    }
    // 韵书已在模块缓存(翻章、关了再开)→ 直接算,不闪「载入中」
    if (getRhymeBook(prosodyScheme) && (!prosodyTones || getRhymeBook('pingshui'))) { compute(); return }
    setProsodyState({ status: 'loading', key, map: null })
    loadProsodyBooks({ scheme: prosodyScheme, tones: prosodyTones })
      .then(() => { if (alive) compute() })
      .catch(() => { if (alive) setProsodyState({ status: 'error', key, map: null }) })
    return () => { alive = false }
  }, [prosodyOn, prosodyScheme, prosodyTones, single, chapters, chapter])
  const prosodyLines = (no, i) => (prosodyOn && prosodyState.status === 'ready' ? prosodyState.map?.[no]?.[i] || null : null)

  // 长目录(道德经/难经 81 章…)章变化时把侧栏当前章滚入视野,免手动找高亮项。
  // ref 挂在 <nav> 上(plain DOM 稳),querySelector 取 active 项;直接算容器 scrollTop
  // (避免 scrollIntoView 的窗口副作用),仅在不可见时居中。useLayoutEffect 于 DOM commit 后、
  // paint 前同步执行,布局已准且不依赖 rAF(后台标签 rAF 会被节流)。
  const tocRef = useRef(null)
  useLayoutEffect(() => {
    const toc = tocRef.current
    const el = toc && toc.querySelector('.read-toc__item--active')
    if (!toc || !el || getComputedStyle(toc).display === 'none') return
    const tr = toc.getBoundingClientRect(), er = el.getBoundingClientRect()
    if (er.top < tr.top || er.bottom > tr.bottom) {
      toc.scrollTop += (er.top - tr.top) - tr.height / 2 + er.height / 2
    }
  }, [chapter, activeAnchor])
  function copyLink(no, i) {
    const anchor = single ? `seg-${no}-${i}` : `p${i + 1}`
    const url = `${window.location.origin}${window.location.pathname}#${anchor}`
    try {
      navigator.clipboard?.writeText(url)
      setCopiedSeg(`${no}-${i}`)
      setTimeout(() => setCopiedSeg(null), 1500)
    } catch { /* clipboard 不可用 */ }
  }
  function openQuoteCard(no, i, paragraph) {
    const base = typeof chapterHref === 'function' ? chapterHref(no) : pathname
    setCardSeg({
      original: paragraph.original,
      translation: paragraph.translation,
      source: cardSource(no),
      // 分享二维码统一走章节路由 + 1-based 段锚；单页经由现成章节路由落回对应段。
      href: `${base}#p${i + 1}`,
    })
  }
  function toggleMark(no, i, snippet) {
    setMarks({ ...toggleCorpusMark(markCtx.corpus, markCtx.slug, no, i, snippet) })
  }
  function openEdit(key, text) { setEditing(key); setDraft(text) }
  function saveNote(no, i, snippet) {
    setNotes({ ...saveCorpusNote(markCtx.corpus, markCtx.slug, no, i, draft, snippet) })
    setEditing(null)
  }

  // hash 锚点定位(目录跳章 / 旧 #seg-章-段 / 分享卡 #p段 / 名句集深链)。
  // **不用 rAF**:后台标签页与 headless 里 rAF 被节流,定位会静默失效(全站踩过两次)。
  // 改成短间隔重试——目标段可能还没渲染(拆屏、异步载书),找到即停,到点即弃。
  useEffect(() => {
    if (!hash) return
    const id = decodeURIComponent(hash.slice(1))
    let timer = 0
    const deadline = Date.now() + 2000
    const tick = () => {
      const el = document.getElementById(id)
      if (el) { el.scrollIntoView({ behavior: 'auto', block: 'start' }); return }
      if (Date.now() < deadline) timer = setTimeout(tick, 60)
    }
    timer = setTimeout(tick, 0)
    return () => clearTimeout(timer)
  }, [single, hash])

  // 逐章模式 ←→ 键翻章(移植卦页交互);有浮层打开时让位
  useEffect(() => {
    if (single) return
    function onKey(e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const t = e.target
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
      if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return   // ⇧ + 方向键是在选字(划线),不翻章
      if (document.querySelector('.search-overlay, .settings-overlay, .module-portal, .tour')) return
      const idx = chapters.findIndex((c) => c.no === chapter)
      const dest = e.key === 'ArrowLeft' ? chapters[idx - 1] : chapters[idx + 1]
      if (dest) navigate(chapterHref(dest.no))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [single, chapters, chapter, navigate, chapterHref])

  // 移动端章节下拉(桌面侧栏目录 @≤768px 被隐藏时的替代入口)
  const jumpTo = (no) => {
    if (!no) return
    if (single) {
      const el = document.getElementById(anchorId(no))
      if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' })  // 同章再选也能滚
      navigate(`#${anchorId(no)}`)
    } else {
      navigate(chapterHref(no))
    }
  }

  const Toolbar = (
    <div className="read-toolbar">
      <div className="seg-control">
        {FONT_SCALE_STEPS.map(([value, label]) => (
          <button
            key={value}
            className={`seg-btn ${settings.fontScale === value ? 'seg-btn--active' : ''}`}
            onClick={() => setSettings({ fontScale: value })}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="toggle-label">
        <span>译文</span>
        <button
          type="button"
          role="switch"
          className={`switch switch--sm ${settings.showTranslation ? 'switch--on' : ''}`}
          aria-checked={!!settings.showTranslation}
          aria-label="译文"
          onClick={() => setSettings({ showTranslation: !settings.showTranslation })}
        >
          <span className="switch__knob" aria-hidden="true" />
        </button>
      </label>
      {settings.showTranslation && (
        <label className="toggle-label">
          <span>对照</span>
          <button
            className={`toggle-btn ${settings.transLayout === 'side' ? 'toggle-btn--on' : ''}`}
            onClick={() => setSettings({ transLayout: settings.transLayout === 'side' ? 'stack' : 'side' })}
            title="原文/译文 上下 ⇄ 左右对照"
          >
            {settings.transLayout === 'side' ? '左右' : '上下'}
          </button>
        </label>
      )}
      {prosody && verse && (
        <label className="toggle-label">
          <span>格律</span>
          <button
            type="button"
            role="switch"
            className={`switch switch--sm ${settings.prosody ? 'switch--on' : ''}`}
            aria-checked={!!settings.prosody}
            aria-label="格律"
            onClick={() => setSettings({ prosody: !settings.prosody })}
            title="标出韵书所记的平仄与句末韵部(不判合律与否)"
          >
            <span className="switch__knob" aria-hidden="true" />
          </button>
        </label>
      )}
      {toolbarExtra}
      {hlCtx && (
        <Link to="/zhaji" className="read-toolbar__zhaji" title="全部划线与批注(选中原文或译文即可划线)">
          札记{bookHlCount > 0 ? ` · ${bookHlCount}` : ''}
        </Link>
      )}
    </div>
  )

  // 段级续读(owner 2026-07-30):滚动时记下当前屏顶那一段,回来标出「上次读到这里」。
  // 章级续读对 400 段的章没用——那只能把你送回第 1 段。
  const [resumeSeg, setResumeSeg] = useState(null)
  useEffect(() => {
    if (!posCtx || single) return
    const saved = getReadPos()[posCtx.slug]
    setResumeSeg(saved && saved.ch === chapter ? saved.seg : null)
  }, [posCtx?.slug, chapter, single])
  useEffect(() => {
    if (!posCtx || single) return
    // 节流用时间戳,**不用 rAF**——headless/后台标签页里 rAF 被节流,记位会静默失效(踩过)
    let last = 0
    const onScroll = () => {
      const now = Date.now()
      if (now - last < 250) return
      last = now
      // 屏顶线之下的第一段即「读到这里」
      for (const el of document.querySelectorAll('.read-para')) {
        if (el.getBoundingClientRect().bottom > 120) {
          const m = /^p(\d+)$/.exec(el.id)
          if (m) saveReadPos(posCtx.slug, chapter, Number(m[1]) - 1)
          break
        }
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [posCtx?.slug, chapter, single])

  const Para = (no, p, i, first = false) => {
    const L = rl?.at(no) || null
    // 读法层:段前的节头 / 步名 / 段名 / 段旨,段内的说话人与从段中间起的节 / 步
    // 下面两处一律包一层 key 固定的 Fragment、段落 / 诗头总在同一个位置:读法层分片是异步晚到的,
    // 包不包来回换会让 React 卸掉重挂整段——重挂的段落 content-visibility 回到估高(160px),
    // 刚落地的锚点与搜索高亮被挤出屏(列子周穆王篇 #p2:落地后整页缩短 2100px,目标跑到屏外)。
    const plan = L ? planPara(L, i, p.original, first, rlOpt) : null
    const headsBlock = (key, heads, label, gist) => (heads.length || label || gist ? (
      <div key={key} className="read-layer-heads">
        {heads.map((h, k) => (h.type === 'sec'
          ? <SectionHead key={k} x={h.x} cont={!!h.cont} hideBrief={!!h.hideBrief} />
          : <StepHead key={k} n={h.n} t={h.t} g={h.g} lists={h.lists} textOf={textOfSeg(no)} jump={jumpSeg(no)} />))}
        {label && <LabelLine text={label} />}
        {gist && <GistLine text={gist} />}
      </div>
    ) : null)
    // 诗题段(诗经《关雎》一类)升格为「诗头」:不占段号、自带白话入口。返回 null 则走普通段落。
    const head = renderPoemHead(no, i, p)
    if (head) {
      const poem = <div key={i} id={`seg-${no}-${i}`} className="poem-head">{head}</div>
      // 读法层:重章的诗,诗头下一行「叠章 · 对照」
      const z = rlOpt.sections ? L?.C.z?.[i] : null
      // 落在诗题 / 篇题段上的节头排在题前,步名 / 段名 / 段旨(唐诗一首的段旨、长短经一篇的步)排在题下——此前整段被诗头替掉,这些都丢了
      const pre = plan ? headsBlock(`rlp${i}`, plan.heads.filter((h) => h.type === 'sec'), null, null) : null
      const post = plan ? headsBlock(`rl${i}`, plan.heads.filter((h) => h.type !== 'sec'), plan.label, plan.gist) : null
      const ch = z ? chapters.find((c) => c.no === no) : null
      return <Fragment key={`ph${i}`}>{pre}{poem}{post}{z && <StanzaCompare spec={z} paras={ch?.paragraphs || []} />}</Fragment>
    }
    const rlHeads = plan ? headsBlock(`rl${i}`, plan.heads, plan.label, plan.gist) : null
    // 上次读到这里(段级续读标记),与条头同处插在段前
    const resumeMark = resumeSeg === i
      ? <div key={`rm${i}`} className="read-resume"><span>上次读到这里</span></div>
      : null
    // 条头(传习录一类):原文无标题段,故在该条首段「之前」插一个头,段落本身照常渲染。
    const pieceHead = renderPieceHead(no, i)
    return (
      <Fragment key={`pc${i}`}>
        {resumeMark}
        {pieceHead && <div id={`piece-${no}-${i}`} className="piece-head">{pieceHead}</div>}
        {rlHeads}
        {ParaBody(no, p, i, plan)}
      </Fragment>
    )
  }

  const textOfSeg = (no) => (seg) => String(chapters.find((c) => c.no === no)?.paragraphs[seg]?.original || '')
  const ParaBody = (no, p, i, plan = null) => {
    const label = paraLabel(no, i)
    const pLines = prosodyLines(no, i)
    const rlInserts = plan?.inserts.length
      ? plan.inserts.map((x) => ({ at: x.at, key: x.key, node: x.type === 'sec' ? <SectionHead x={x.x} inline /> : <StepHead n={x.n} t={x.t} g={x.g} inline lists={x.lists} textOf={textOfSeg(no)} jump={jumpSeg(no)} /> }))
      : null
    const classic = (
      <ClassicText
        original={p.original}
        translation={p.translation}
        anchors={getAnchors(no, i)}
        detail={xz[no]?.[i] || null}
        verse={verse || linesOn(no)}
        pairs={linesOn(no)}
        afterOriginal={pLines ? <ProsodyRow lines={pLines} tones={prosodyTones} /> : null}
        marks={plan?.marks.length ? plan.marks : null}
        inserts={rlInserts}
      />
    )
    const rlCls = plan?.rule ? ' read-para--rule' : plan?.ruleFrom ? ' read-para--rule-from' : ''
    const text = xiangzhu
      ? <BaseSpot value={{ corpus: xiangzhu.corpus, slug: xiangzhu.slug, ch: no, seg: i }}>{classic}</BaseSpot>
      : classic
    if (!markCtx) {
      return (
        <div key={i} id={single ? `seg-${no}-${i}` : `p${i + 1}`} data-hl-ch={no} data-hl-seg={i} className={`read-para read-para--markable ${paraClass(no, p, i)}${rlCls}`}>
          {!single && <span id={`seg-${no}-${i}`} className="read-para__legacy-anchor" aria-hidden="true" />}
          {label && <span className="read-para__num">{label}</span>}
          <div className="read-para__body">{text}{renderParaExtra(no, p, i)}</div>
          <div className={`para-actions ${actsOpen === `${no}:${i}` ? 'para-actions--open' : ''}`}>
            <button
              type="button"
              className="para-dot"
              aria-label={actsOpen === `${no}:${i}` ? '收起段落操作' : '段落操作'}
              aria-expanded={actsOpen === `${no}:${i}`}
              onClick={() => setActsOpen((k) => (k === `${no}:${i}` ? null : `${no}:${i}`))}
            />
            <button
              className="para-act"
              onClick={() => openQuoteCard(no, i, p)}
              aria-label="生成金句卡"
              data-tip="生成金句卡"
            ><CardIcon /></button>
          </div>
        </div>
      )
    }
    // 读经站:每段可收藏(★)/ 笔记(✎)
    const key = `${markCtx.corpus}:${markCtx.slug}:${no}:${i}`
    const marked = !!marks[key]
    const note = notes[key]
    const isEditing = editing === key
    const copied = copiedSeg === `${no}-${i}`
    return (
      <div key={i} id={single ? `seg-${no}-${i}` : `p${i + 1}`} data-hl-ch={no} data-hl-seg={i} className={`read-para read-para--markable ${marked ? 'read-para--marked' : ''} ${paraClass(no, p, i)}${rlCls}`}>
        {!single && <span id={`seg-${no}-${i}`} className="read-para__legacy-anchor" aria-hidden="true" />}
        {label && <span className="read-para__num">{label}</span>}
        <div className="read-para__body">
          {text}
          {renderParaExtra(no, p, i)}
          {note && !isEditing && (
            <button className="para-note" onClick={() => openEdit(key, note.text)} title="点击编辑批注">
              <span className="para-note__icon" aria-hidden="true">✎</span>{note.text}
            </button>
          )}
          {isEditing && (
            <div className="para-note-editor">
              <textarea
                className="para-note-editor__input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="写点批注…"
                rows={3}
                autoFocus
              />
              <div className="para-note-editor__actions">
                <button className="btn btn--secondary" onClick={() => saveNote(no, i, p.original)}>保存</button>
                <button className="btn btn--ghost" onClick={() => setEditing(null)}>取消</button>
              </div>
            </div>
          )}
        </div>
        <div className={`para-actions ${actsOpen === key ? 'para-actions--open' : ''}`}>
          <button
            type="button"
            className="para-dot"
            aria-label={actsOpen === key ? '收起段落操作' : '段落操作'}
            aria-expanded={actsOpen === key}
            onClick={() => setActsOpen((k) => (k === key ? null : key))}
          />
          <button
            className={`para-act ${marked ? 'para-act--on' : ''}`}
            onClick={() => toggleMark(no, i, p.original)}
            aria-label={marked ? '取消收藏' : '收藏此段'}
            aria-pressed={marked}
            data-tip={marked ? '取消收藏' : '收藏此段'}
          ><StarIcon on={marked} /></button>
          <button
            className={`para-act ${note ? 'para-act--on' : ''}`}
            onClick={() => openEdit(key, note?.text || '')}
            aria-label="批注"
            data-tip={note ? '编辑批注' : '写批注'}
          ><PenIcon /></button>
          <button
            className={`para-act ${copied ? 'para-act--on' : ''}`}
            onClick={() => copyLink(no, i)}
            aria-label="复制本段链接"
            data-tip={copied ? '已复制链接' : '复制本段链接'}
          >{copied ? <CheckIcon /> : <LinkIcon />}</button>
          <button
            className="para-act"
            onClick={() => openQuoteCard(no, i, p)}
            aria-label="生成金句卡"
            data-tip="生成金句卡"
          ><CardIcon /></button>
        </div>
      </div>
    )
  }

  // 单页模式一章的渲染依赖(MemoBlock):本章的数据与读法层 / 详注 / 格律分片、各开关、
  // 以及收藏 / 批注 / 段落操作 / 复制等交互态里**属于这一章的**那部分(别章的变化不牵动这一章)
  const sectionDeps = (c) => {
    const no = c.no
    const L = rl?.at(no) || null
    const pre = markCtx ? `${markCtx.corpus}:${markCtx.slug}:${no}:` : null
    const mine = (k) => (k != null && (pre ? String(k).startsWith(pre) : String(k).startsWith(`${no}:`)) ? k : null)
    const sig = (obj, f) => (pre ? Object.keys(obj).filter((k) => k.startsWith(pre)).map(f).join('\u0001') : '')
    const editingMine = pre && editing && editing.startsWith(pre) ? editing : null
    return [
      c, L?.C, L?.sp, L?.p, L?.pt, xz[no], settings, activePath, bookPaths,
      [...skipOpen].filter((x) => x.startsWith(`${no}:`)).join(','),
      [...forcedSegs].filter((x) => x.startsWith(`${no}:`)).join(','),
      sig(marks, (k) => k), sig(notes, (k) => `${k}=${notes[k]?.text ?? ''}`),
      mine(actsOpen), copiedSeg != null && String(copiedSeg).startsWith(`${no}-`) ? copiedSeg : null,
      editingMine, editingMine ? draft : null, resumeSeg,
      prosodyOn, prosodyState.status, prosodyState.map?.[no], prosodyTones, verse,
      getAnchors, renderYanyi, renderBaihua, renderPoemHead, renderPieceHead, paraClass, renderParaExtra, paraLabel,
      chapterLabel, chapterSub, chapterHref, partsOf, partHref, anchorId, chapters, multi, single,
      pathname, navigate, bookTitle, attribution, bookHref, xiangzhu?.corpus, xiangzhu?.slug, markCtx?.corpus, markCtx?.slug, showNeeds,
    ]
  }

  // 金句卡署名:《书名》· 章名(分章书)
  const cardSource = (no) => {
    const c = chapters.find((x) => x.no === no)
    const lbl = c && multi ? ` · ${chapterLabel(c)}` : ''
    return bookTitle ? `《${bookTitle}》${lbl}` : lbl
  }

  return (
    <div ref={pageRef} className={`read-page ${single ? 'dao-single' : ''}`}>
      <nav className="read-toc" aria-label="章节目录" ref={tocRef}>
        <div className="read-toc__title">{tocBack}</div>
        {chapters.map((c) =>
          single ? (
            <a key={c.no} href={`#${anchorId(c.no)}`}
              className={`read-toc__item ${c.no === activeAnchor ? 'read-toc__item--active' : ''}`}>{chapterLabel(c)}</a>
          ) : (
            <Fragment key={c.no}>
              <Link
                to={chapterHref(c.no)}
                className={`read-toc__item ${c.no === chapter ? 'read-toc__item--active' : ''}`}
              >
                {chapterLabel(c)}
              </Link>
              {/* 当前章展开章内锚点(诗经的诗、传习录的条):TOC 原先只到篇/卷级,
                  进了章就只能滚。锚点跨屏也能点——先算它落在哪一屏,连屏带锚一起跳。 */}
              {c.no === chapter && (() => {
                const anchors = anchorsOf(c)
                if (!anchors || anchors.length < 2) return null
                const ps = partsOf(c)
                // 拆屏的章:在每屏第一首/第一条之前插一行「第 N 屏」分隔,侧栏与正文上方的屏条一一对应
                // (owner 2026-10-01:一横一纵两套索引对不上,看着像两回事)
                const curPart = ps ? Math.min(Math.max(1, part), ps.length) : 1
                return (
                  <div className="read-toc__sub">
                    {anchors.map((a) => {
                      const pi = ps ? ps.findIndex((x) => a.from >= x.from && a.from < x.to) : -1
                      const base = pi >= 0 ? partHref(c.no, pi + 1) : chapterHref(c.no)
                      const partStart = ps && pi >= 0 && a.from === ps[pi].from
                      return (
                        <Fragment key={a.from}>
                          {partStart && (
                            <Link to={partHref(c.no, pi + 1)} className={`read-toc__part ${pi + 1 === curPart ? 'read-toc__part--active' : ''}`}>
                              第 {pi + 1} 屏
                            </Link>
                          )}
                          <Link to={`${base}#${a.id}`} className="read-toc__subitem">
                            {a.label}
                          </Link>
                        </Fragment>
                      )
                    })}
                  </div>
                )
              })()}
            </Fragment>
          ),
        )}
      </nav>

      <main className="read-content">
        {header}
        {multi && (
          <div className="read-toc-mobile">
            {/* App 外壳:系统下拉框换成滑出的目录面板(ChapterSheet);网页端仍是下拉框 */}
            {shell === 'app' && (
              <button type="button" className="read-toc-mobile__open" onClick={() => setSheetOpen(true)}>
                <span className="read-toc-mobile__open-label">目录</span>
                <span className="read-toc-mobile__open-cur">{(() => { const cur = chapters.find((c) => String(c.no) === String(single ? activeAnchor : chapter)); return cur ? chapterLabel(cur) : '选择章节' })()}</span>
                <span aria-hidden="true">›</span>
              </button>
            )}
            {sheetOpen && (
              <ChapterSheet chapters={chapters} current={single ? activeAnchor : chapter} label={chapterLabel} title={bookTitle}
                onPick={(no) => jumpTo(Number(no))} onClose={() => setSheetOpen(false)} />
            )}
            <label htmlFor="read-toc-select" className="read-toc-mobile__label">{single ? '跳转章节' : '章节'}</label>
            <select
              id="read-toc-select"
              className="read-toc-mobile__select"
              value={single ? (activeAnchor || '') : chapter}
              onChange={(e) => jumpTo(Number(e.target.value))}
            >
              {single && !activeAnchor && <option value="">选择章节…</option>}
              {chapters.map((c) => (
                <option key={c.no} value={c.no}>{chapterLabel(c)}</option>
              ))}
            </select>
          </div>
        )}
        {Toolbar}
        {single && bookPaths?.length > 0 && (
          <PathBar paths={bookPaths} value={activePath} onChange={choosePath} plan={null} chapterHref={(n) => `#${anchorId(n)}`} unit={sectionUnit} ordered={false} />
        )}
        {prosodyOn && <ProsodyLegend scheme={prosodyScheme} tones={prosodyTones} status={prosodyState.status} />}

        {single ? (
          <>
          {chapters.map((c) => (
            <MemoBlock key={c.no} deps={sectionDeps(c)} render={() => (
            <section id={anchorId(c.no)} data-no={c.no} className="dao-single__chapter">
              {multi && <h2 className="read-chapter-title">{chapterLabel(c)}</h2>}
              {multi && chapterSub?.(c) && <p className="read-chapter-sub">{chapterSub(c)}</p>}
              {chapterTop(c.no)}
              {renderParas(c.no, c.paragraphs.map((p, i) => [p, i]))}
              {at && <ReadEnd corpus={at.corpus} slug={at.slug} ch={c.no} />}
              <ChapterNotes chapter={c} getAnchors={getAnchors} />
              {renderYanyi(c.no)}
              {renderBaihua(c.no)}
              <ChapterColophon
                bookTitle={bookTitle}
                chapterLabel={multi ? chapterLabel(c) : ''}
                attribution={attribution}
                bookHref={bookHref}
                path={`${pathname}${multi ? `#${anchorId(c.no)}` : ''}`}
              />
            </section>
            )} />
          ))}
          {/* 单页短经全书铺一页,故整页末尾挂**一条**讨论串(章键固定 'all'),
              不像分章书那样每章一条。此前 single 分支漏了评论区,
              心经/金刚经/大学/中庸等 16 部短经一直没有评论入口。 */}
          {commentCtx && (
            <CommentSection
              key={`${commentCtx.corpus}:${commentCtx.slug}:all`}
              corpus={commentCtx.corpus}
              slug={commentCtx.slug}
              chapter="all"
            />
          )}
          </>
        ) : (() => {
          const cur = chapters.find((c) => c.no === chapter)
          if (!cur) return (
            <div className="read-notfound">
              <p className="text-faint">没有第 {chapter} {sectionUnit}（本篇共 {chapters.length} {sectionUnit}）。</p>
              <p className="read-notfound__links">
                <Link to={chapterHref(1)} className="read-toc__back">去第一{sectionUnit}</Link>
                <span className="read-notfound__sep"> · </span>
                {tocBack}
              </p>
            </div>
          )
          const idx = chapters.findIndex((c) => c.no === chapter)
          const prev = chapters[idx - 1]
          const next = chapters[idx + 1]
          const parts = partsOf(cur)
          const curPart = parts ? Math.min(Math.max(1, part), parts.length) : 1
          const pt = parts ? parts[curPart - 1] : null
          const slice = (pt
            ? cur.paragraphs.slice(pt.from, pt.to).map((p, k) => [p, pt.from + k])
            : cur.paragraphs.map((p, k) => [p, k]))
          const lastPart = !parts || curPart === parts.length
          // 上下一屏:章内先走部分,到头再跨章
          const prevLink = parts && curPart > 1
            ? { to: partHref(cur.no, curPart - 1), label: `${parts[curPart - 2].label}` }
            : (prev ? { to: chapterHref(prev.no), label: chapterLabel(prev) } : null)
          const nextLink = parts && curPart < parts.length
            ? { to: partHref(cur.no, curPart + 1), label: `${parts[curPart].label}` }
            : (next ? { to: chapterHref(next.no), label: chapterLabel(next) } : null)
          return (
            <>
              <h2 className="read-chapter-title">{chapterLabel(cur)}</h2>
              {chapterSub?.(cur) && <p className="read-chapter-sub">{chapterSub(cur)}</p>}
              {chapterTop(cur.no)}
              {parts && (
                <div className="read-parts">
                  <span className="read-parts__label">
                    第 {cur.no} {sectionUnit}太长,分 {parts.length} 屏读;每屏按首末题名标出(侧栏目录同一顺序)
                  </span>
                  <div className="read-parts__list">
                    {parts.map((pt, i) => (
                      <Link
                        key={i}
                        to={partHref(cur.no, i + 1)}
                        className={`read-parts__item ${i + 1 === curPart ? 'read-parts__item--active' : ''}`}
                      >
                        {i + 1}. {pt.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {renderParas(cur.no, slice)}
              {at && <ReadEnd corpus={at.corpus} slug={at.slug} ch={cur.no} screen={curPart} />}
              {/* 分层档位把这一屏的段全藏了(滴天髓有两屏整屏是任氏命例、没有纲领)→ 给一句话,别留白屏 */}
              {hiddenHint && slice.length > 0 && slice.every(([p, i]) => /--hidden\b/.test(paraClass(cur.no, p, i))) && (
                <p className="read-hidden-hint">{hiddenHint}</p>
              )}
              {/* 注疏/延伸/白话只挂在最后一部分,不逐屏重复 */}
              {lastPart && <ChapterNotes chapter={cur} getAnchors={getAnchors} />}
              {lastPart && renderYanyi(cur.no)}
              {lastPart && renderBaihua(cur.no)}
              {/* 牌记与注疏不同,**不限最后一屏**:每一屏都是读者能引用、能发现错误的页面。
                  引用仍用章的规范地址(拆屏只拆显示不拆数据,章才是可引用的单位),
                  报错则带上当前这一屏的完整地址,方便定位。 */}
              <ChapterColophon
                bookTitle={bookTitle}
                chapterLabel={multi ? chapterLabel(cur) : ''}
                attribution={attribution}
                bookHref={bookHref}
                path={pathname}
                here={`${pathname}${search || ''}`}
              />
              {commentCtx && (
                <CommentSection
                  key={`${commentCtx.corpus}:${commentCtx.slug}:${cur.no}`}
                  corpus={commentCtx.corpus}
                  slug={commentCtx.slug}
                  chapter={String(cur.no)}
                />
              )}
              <div className="read-nav">
                {prevLink ? (
                  <Link to={prevLink.to} className="read-nav__prev">← {prevLink.label}</Link>
                ) : <span />}
                {nextLink && (
                  <Link to={nextLink.to} className="read-nav__next">{nextLink.label} →</Link>
                )}
              </div>
            </>
          )
        })()}
      </main>
      {cardSeg && <QuoteCard {...cardSeg} onClose={() => setCardSeg(null)} />}
      {hlCtx && <HighlightLayer rootRef={pageRef} corpus={hlCtx.corpus} slug={hlCtx.slug} chapters={chapters} all={allHighlights} />}
    </div>
  )
}
