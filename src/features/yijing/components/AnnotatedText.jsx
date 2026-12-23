import { Fragment, useState, useRef, useEffect, useLayoutEffect } from 'react'
import { pairLines } from '../../study/linePairs.js'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import zhushiData from '../../../data/yijing/zhushi.json'
import { useSettings } from '../SettingsContext.jsx'
import { placeAnchors, mergeSpans } from '../../reader/xiangzhu.js'
import { BaseRows, useBaseSpot } from '../../base/BaseSpot.jsx'
import HighlightPopRow from '../../highlights/HighlightPopRow.jsx'

// 按首字索引,同首字内长词优先(v4 §1.3 最长优先扫描)
const byFirstChar = new Map()
for (const z of zhushiData) {
  const c = z.term[0]
  if (!byFirstChar.has(c)) byFirstChar.set(c, [])
  byFirstChar.get(c).push(z)
}
for (const list of byFirstChar.values()) {
  list.sort((a, b) => b.term.length - a.term.length)
}

// 词典模式定位:返回 [{start,end,entry}]
function dictSpans(text) {
  const spans = []
  let i = 0
  while (i < text.length) {
    let hit = null
    const candidates = byFirstChar.get(text[i])
    if (candidates) {
      for (const z of candidates) {
        if (text.startsWith(z.term, i)) { hit = z; break }
      }
    }
    if (hit) {
      spans.push({ start: i, end: i + hit.term.length, entry: hit })
      i += hit.term.length
    } else i++
  }
  return spans
}

// 区间 → 段(纯文本 / 注释词交替)
function toSegs(text, spans) {
  const segs = []
  let pos = 0
  for (const p of spans) {
    if (p.start < pos) continue
    if (p.start > pos) segs.push({ text: text.slice(pos, p.start), at: pos })
    segs.push({ entry: p.entry, at: p.start })
    pos = p.end
  }
  if (pos < text.length) segs.push({ text: text.slice(pos), at: pos })
  return segs
}

// spot:这一段在站内的坐标(BaseSpot 套在段外,或 AnnotatedText 的 spot prop),text/at:段原文与本词起点——
// 气泡据此加「概念 ›」「典故 ›」两行(docs/desk-reading-spec.md §7);没有就什么都不加。
function ZhuTerm({ entry, quiet = false, spot = null, text = '', at = 0, sayCls = '', say = null }) {
  const [open, setOpen] = useState(false)
  // 气泡经 portal 渲染到 body——逃出 content-visibility/overflow 容器的绘制裁剪
  // (#144 在 .read-para 上加 content-visibility:auto,其隐含 paint 包含会把溢出本段的气泡裁掉,致 tooltip 不可见)。
  // pos 为 fixed 坐标 {left, top, below, maxH, site};null 时先隐藏测量、再算定位。
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  const popRef = useRef(null)
  // 真实点按(含移动端轻点)会先触发 mouseover/focus 把气泡打开,紧跟的 click 不应再切换关闭;
  // 此标记记录「本次手势由悬停/聚焦打开」,由 click 消费
  const gestureOpenedRef = useRef(false)
  // 鼠标从词移到气泡上(详注长、可能要在里面滚)不关:离开后稍等,进了气泡就取消
  const leaveTimer = useRef(0)
  const cancelLeave = () => { clearTimeout(leaveTimer.current); leaveTimer.current = 0 }
  const scheduleLeave = () => {
    cancelLeave()
    leaveTimer.current = setTimeout(() => { gestureOpenedRef.current = false; setOpen(false) }, 140)
  }
  useEffect(() => () => clearTimeout(leaveTimer.current), [])

  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    const trig = ref.current, pop = popRef.current
    if (!trig || !pop) return
    const tr = trig.getBoundingClientRect()
    const pr = pop.getBoundingClientRect()
    const vh = window.innerHeight
    const margin = 8, gap = 8
    let left = tr.left + tr.width / 2
    const halfW = pr.width / 2
    if (left - halfW < margin) left = margin + halfW
    else if (left + halfW > window.innerWidth - margin) left = window.innerWidth - margin - halfW
    // 默认浮于触发词上方;上方放不下才翻到下方;两边都放不下(长详注 + 矮屏)取空间大的一边,限高、气泡内滚
    const roomAbove = tr.top - gap - margin
    const roomBelow = vh - tr.bottom - gap - margin
    let below = false
    let maxH = null
    if (pr.height > roomAbove) {
      if (pr.height <= roomBelow || roomBelow >= roomAbove) below = true
      const room = below ? roomBelow : roomAbove
      if (pr.height > room) maxH = Math.max(120, room)
    }
    const top = below ? tr.bottom + gap : tr.top - gap
    const site = trig.closest('[data-site]')?.getAttribute('data-site') || undefined
    setPos({ left, top, below, maxH, site })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onOutside = (e) => {
      if (ref.current?.contains(e.target) || popRef.current?.contains(e.target)) return
      setOpen(false)
    }
    // fixed 气泡不随文滚动,滚动即关、避免错位;气泡自己内部的滚动(长详注)不算
    const onScroll = (e) => { if (popRef.current?.contains(e.target)) return; setOpen(false) }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('touchstart', onOutside)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('touchstart', onOutside)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open])

  // 鼠标从注释词的头一个字起往后拖选(划线)时:落点被归到前一段文字的末尾,而 Chrome 见按下处能聚焦、选区起点却在它外面,就整个不给选。
  // 按下到松开之间先摘掉 tabindex(鼠标本就靠悬停开气泡,用不着聚焦;触屏与键盘不变),松开即还原。
  const onPointerDown = (e) => {
    if (e.pointerType !== 'mouse') return
    const el = e.currentTarget
    el.removeAttribute('tabindex')
    const back = () => {
      el.setAttribute('tabindex', '0')
      window.removeEventListener('pointerup', back, true)
      window.removeEventListener('pointercancel', back, true)
    }
    window.addEventListener('pointerup', back, true)
    window.addEventListener('pointercancel', back, true)
  }

  function onKey(e) {
    if (e.key === 'Escape') setOpen(false)
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(o => !o) }
  }

  return (
    <span className="zhushi" ref={ref}>
      <span
        className={`zhushi__trigger ${quiet ? 'zhushi__trigger--xz' : ''}${sayCls ? ` ${sayCls}` : ''}`}
        tabIndex={0}
        role="button"
        aria-expanded={open}
        aria-label={`注释：${entry.term}`}
        onPointerDown={onPointerDown}
        // 按着键拖过来的是在选字(划线):不弹气泡,免得跟划线的小浮条叠在一起
        onMouseEnter={(e) => { if (e.buttons) return; cancelLeave(); gestureOpenedRef.current = !open; setOpen(true) }}
        onMouseLeave={scheduleLeave}
        onFocus={() => { gestureOpenedRef.current = !open; setOpen(true) }}
        onBlur={(e) => {
          // 焦点移进气泡(点桥链接)不关
          if (popRef.current?.contains(e.relatedTarget)) return
          gestureOpenedRef.current = false; setOpen(false)
        }}
        onClick={() => {
          if (gestureOpenedRef.current) { gestureOpenedRef.current = false; return }
          setOpen(o => !o)
        }}
        onKeyDown={onKey}
      >
        {entry.term}
      </span>
      {open && createPortal(
        <span
          ref={popRef}
          className={`zhushi__popover zhushi__popover--portal ${entry.more ? 'zhushi__popover--xz' : ''}`}
          role="tooltip"
          data-site={pos?.site}
          onMouseEnter={cancelLeave}
          onMouseLeave={scheduleLeave}
          // 在气泡里按下鼠标(滚动条、选字)不让触发词失焦——失焦即关
          onMouseDown={(e) => { if (!e.target.closest('a')) e.preventDefault() }}
          style={{
            position: 'fixed',
            left: pos ? `${pos.left}px` : '-9999px',
            top: pos ? `${pos.top}px` : '0px',
            bottom: 'auto',
            maxHeight: pos?.maxH ? `${pos.maxH}px` : undefined,
            transform: pos && pos.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
            visibility: pos ? 'visible' : 'hidden',
          }}
        >
          <span className="zhushi__term">
            {entry.term}
            {entry.reading && <span className="zhushi__reading">（{entry.reading}）</span>}
          </span>
          {entry.note && <span className="zhushi__note">{entry.note}</span>}
          {entry.more && <span className="zhushi__more">{entry.more}</span>}
          {entry.source && <span className="zhushi__source">——{entry.source}</span>}
          {entry.qiao && (
            <Link to={entry.qiao.to} className="zhushi__qiao">{entry.qiao.label}</Link>
          )}
          {spot && <BaseRows spot={spot} term={entry.term} text={text} start={at} end={at + entry.term.length} onPick={() => { gestureOpenedRef.current = false; setOpen(false) }} />}
          {/* 划线整个落在注释词上时,点字先出这个气泡:多一行「划线 ›」去开那条划线的面板 */}
          {spot && <HighlightPopRow spot={spot} text={text} start={at} end={at + entry.term.length} onPick={() => { gestureOpenedRef.current = false; setOpen(false) }} />}
          {/* 读法层:注释词正落在说话人的名字上(「有子」曰)——名字点开先出注,注里多一行去读法页看这个人的汇读 */}
          {say?.href && (
            <span className="zhushi__base">
              <Link to={say.href} className="zhushi__base-row" onClick={() => { gestureOpenedRef.current = false; setOpen(false) }}>
                <span className="zhushi__base-tag">说话人</span>
                <span className="zhushi__base-name">{say.name || entry.term}<span className="zhushi__base-from"> · 读法页里这个人说的话</span></span>
                <span className="zhushi__base-go" aria-hidden="true">›</span>
              </Link>
            </span>
          )}
        </span>,
        document.body,
      )}
    </span>
  )
}

const VERSE_PUNCT = /[，。；！？]/

/**
 * 读法层(docs/desk-reading-spec.md §7.2)的两样叠加,只在有读法包的书上传进来:
 *   marks   [{start, end, cls, href?, title?}]  —— 说话人(引出说话的那几个字)着色,能点的成链接;
 *   inserts [{at, key, node}]                   —— 从段中间起的节 / 步,在原文第 at 个字前插一行(块级 span)。
 * 只切纯文本段;落在注释词上的 mark 改给注释词加 cls(不拆词),insert 落在词中间的挪到词前。都没有时输出与旧版逐字相同。
 */
/**
 * 分行读的对句两栏(pairs,study/linePairs.js):同 verse 逢句读断行,再把对句排成 .verse-pair(两栏网格,窄处 CSS 退回一句一行)。
 * 单行照旧「字 + <br/>」;插入行(节 / 步)把前后隔开,不跨它配对。
 */
export function renderPairedLines(lines, keyBase = 'l') {
  const out = []
  const blocks = pairLines(lines.map((l) => l.text))
  blocks.forEach((b, bi) => {
    if (b.pair) {
      const rows = b.pair[0].length
      out.push(
        <span key={`${keyBase}p${bi}`} className="verse-pair" style={{ '--rows': rows }}>
          {[...b.pair[0], ...b.pair[1]].map((li) => <span key={li} className="verse-pair__line">{lines[li].nodes}</span>)}
        </span>,
      )
    } else {
      out.push(<Fragment key={`${keyBase}s${bi}`}>{lines[b.line].nodes}</Fragment>)
      if (bi < blocks.length - 1 && !blocks[bi + 1].pair) out.push(<br key={`${keyBase}b${bi}`} />)
    }
  })
  return out
}
function pairedVerse(segs, term) {
  const out = []
  let lines = []
  let cur = { nodes: [], text: '' }
  const close = () => { if (cur.nodes.length) lines.push(cur); cur = { nodes: [], text: '' } }
  const flush = (k) => { close(); if (lines.length) out.push(...renderPairedLines(lines, `g${k}-`)); lines = [] }
  segs.forEach((s, si) => {
    if (s.insert) { flush(si); out.push(<Fragment key={`i${s.insert.key}`}>{s.insert.node}</Fragment>); return }
    if (s.entry) { cur.nodes.push(term(s)); cur.text += s.entry.term; return }
    for (const [j, pc] of s.text.split(/(?<=[，。；！？])/).filter(Boolean).entries()) {
      cur.nodes.push(s.mark ? markNode(s.mark, `${s.at}-${j}`, pc) : <span key={`${s.at}-${j}`}>{pc}</span>)
      cur.text += pc
      if (VERSE_PUNCT.test(pc[pc.length - 1])) close()
    }
  })
  flush('end')
  return out
}

function decorate(segs, text, marks, inserts) {
  if (!marks?.length && !inserts?.length) return segs
  const ms = marks || []
  const ins = [...(inserts || [])].sort((a, b) => a.at - b.at)
  const used = new Set()
  const out = []
  for (const s of segs) {
    const len = s.entry ? s.entry.term.length : s.text.length
    const a0 = s.at, a1 = s.at + len
    if (s.entry) {
      for (const x of ins) if (!used.has(x) && x.at >= a0 && x.at < a1) { used.add(x); out.push({ insert: x }) }
      const m = ms.find((m) => m.start < a1 && a0 < m.end)
      out.push(m ? { ...s, sayCls: m.cls, say: m.href ? m : null } : s)
      continue
    }
    const cuts = new Set([a0, a1])
    for (const m of ms) { if (m.start > a0 && m.start < a1) cuts.add(m.start); if (m.end > a0 && m.end < a1) cuts.add(m.end) }
    for (const x of ins) if (!used.has(x) && x.at > a0 && x.at < a1) cuts.add(x.at)
    const pts = [...cuts].sort((a, b) => a - b)
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j], b = pts[j + 1]
      for (const x of ins) if (!used.has(x) && x.at >= a && x.at < b && x.at === a) { used.add(x); out.push({ insert: x }) }
      const m = ms.find((m) => m.start <= a && m.end >= b)
      out.push({ text: text.slice(a, b), at: a, ...(m ? { mark: m } : {}) })
    }
  }
  // 没落进任何一段的(at 越界)放到末尾,不丢
  for (const x of ins) if (!used.has(x)) out.push({ insert: x })
  return out
}

function markNode(m, key, children) {
  return m.href
    ? <Link key={key} to={m.href} className={m.cls} title={m.title}>{children}</Link>
    : <span key={key} className={m.cls} title={m.title}>{children}</span>
}

/** 经文字词注释。词典模式(v4 §1):对全文做最长优先匹配,用于卦辞与爻辞原文。
 *  锚定模式(v5 §3):传入 anchors 时只标注指定位置,用于传文逐段注疏。
 *  dict:无 anchors 时是否走词典模式(默认走;阅读器里「本段无简注、只有详注」的段传 false)。
 *  detail:该处的详注原始条目 [{k,d,x,r?}](docs/xiangzhu-spec.md),与简注按 mergeSpans 合并——详注优先,
 *    不重叠的简注照留,桥(qiao)必留。分片异步到手:先按简注渲染,到了原地升级(键按字位,段落不重挂)。
 *  设置「字词注释」关(settings.showNotes === false)→ 两层一概不标,只出原文。
 *  verse(#143):诗体经(黄庭等)按句读换行——在纯文本段内逢句读插 <br/>,注释词跨行不受影响。
 *  marks / inserts:读法层(见 decorate)。 */
export default function AnnotatedText({ text, anchors, detail = null, dict, verse = false, pairs = false, spot: spotProp = null, marks = null, inserts = null }) {
  const { settings } = useSettings()
  const ctxSpot = useBaseSpot()
  const spot = spotProp || ctxSpot
  if (!text) return null
  let segs
  let quiet = false   // 合了详注的段:整段下划线一律放轻(含留下来的简注),同一段里不一深一浅
  if (settings.showNotes === false) {
    segs = [{ text, at: 0 }]
  } else {
    const useDict = dict ?? !anchors?.length
    let spans = anchors?.length ? placeAnchors(text, anchors) : useDict ? dictSpans(text) : []
    if (detail?.length && settings.showXiangzhu !== false) { spans = mergeSpans(text, spans, detail); quiet = true }
    segs = toSegs(text, spans)
  }
  segs = decorate(segs, text, marks, inserts)
  const term = (s) => <ZhuTerm key={`z${s.at}`} entry={s.entry} quiet={quiet} spot={spot} text={text} at={s.at} sayCls={s.sayCls} say={s.say} />
  if (!verse) {
    return (
      <>
        {segs.map((s) =>
          s.insert ? <Fragment key={`i${s.insert.key}`}>{s.insert.node}</Fragment>
            : s.entry ? term(s)
            : s.mark ? markNode(s.mark, `t${s.at}`, s.text)
            : <span key={`t${s.at}`}>{s.text}</span>
        )}
      </>
    )
  }
  if (pairs) return <>{pairedVerse(segs, term)}</>
  const out = []
  segs.forEach((s) => {
    const i = s.at
    if (s.insert) { out.push(<Fragment key={`i${s.insert.key}`}>{s.insert.node}</Fragment>); return }
    if (s.entry) { out.push(term(s)); return }
    // 纯文本段:按句读切片,逢句末标点插换行(含段-注释边界处的标点)
    for (const [j, pc] of s.text.split(/(?<=[，。；！？])/).filter(Boolean).entries()) {
      out.push(s.mark ? markNode(s.mark, `${i}-${j}`, pc) : <span key={`${i}-${j}`}>{pc}</span>)
      if (VERSE_PUNCT.test(pc[pc.length - 1])) out.push(<br key={`${i}-${j}-br`} />)
    }
  })
  while (out.length && out[out.length - 1]?.type === 'br') out.pop()   // 去末尾多余换行
  return <>{out}</>
}
