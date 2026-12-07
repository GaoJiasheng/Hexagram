// 阅读页读法层的几个小件(docs/desk-reading-spec.md §7.2):节头、步名行、段名行、段旨行、论点行、叠章对照。
// 都只是结构标注:字取自读法包(人审过的节名 / 节旨 / 步名 / 步旨 / 段旨),不另写一句讲解。
// 全用 span(display:block 由样式给):从段中间起的节 / 步要插进原文的 <p> 里,块级元素放不进去。
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { stanzaDiff } from './readLayer.js'
import './readLayer.css'

/** 节头:细线 + 「线头 · 节名」;有节旨的带一个「节旨」钮,点开 / 键盘回车展开(不挂 hover)。cont = 这一节从上一屏接过来。 */
export function SectionHead({ x, cont = false, inline = false, hideBrief = false }) {
  const [open, setOpen] = useState(false)
  const name = [x.l, x.n].filter(Boolean).join(' · ')
  return (
    <span className={`read-sec ${cont ? 'read-sec--cont' : ''} ${inline ? 'read-sec--inline' : ''} ${x.r ? 'read-sec--rule' : ''}`} role="note">
      <span className="read-sec__line">
        <span className="read-sec__name">{cont ? `接上 · ${name}` : name}</span>
        {x.b && !cont && !hideBrief && (
          <button type="button" className="read-sec__more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? '收起' : '节旨'}
          </button>
        )}
      </span>
      {open && x.b && <span className="read-sec__brief">{x.b}</span>}
    </span>
  )
}

/**
 * 步名行:「第 N 步 · 步名」+ 步旨(小一号、淡一些)。
 * 这一步有列举(五事、七计……)的,行尾一个「摊开」钮:点开把列举排成表——一行一项,左名目、右原文里说它的那一句;
 * 点一行去那一段(jump(段))。textOf(段) 给那一段原文(列举项没写引句时取它)。
 */
export function StepHead({ n, t, g, inline = false, lists = null, textOf = () => '', jump = null }) {
  const [open, setOpen] = useState(false)
  return (
    <span className={`read-step ${inline ? 'read-step--inline' : ''}`} role="note">
      <span className="read-step__n">第 {n} 步</span>
      <span className="read-step__t">{t}</span>
      {lists?.length > 0 && (
        <button type="button" className="read-step__open" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? '收起' : `摊开${lists.length === 1 ? ` · ${lists[0][0]}` : ` · ${lists.length} 组列举`}`}
        </button>
      )}
      {g && <span className="read-step__g">{g}</span>}
      {open && lists.map(([title, items], li) => <ListTable key={li} title={title} items={items} textOf={textOf} jump={jump} />)}
    </span>
  )
}

/** 列举项右栏那一句:写了引句用引句;没写的取那一段里含名目的那一句(找不到取段首),过长截断。 */
export function listLine(name, seg, k, textOf) {
  if (k) return k
  const o = String(textOf(seg) || '')
  const cs = [...o]
  if (cs.length <= 60) return o
  const sents = o.split(/(?<=[\u3002\uff01\uff1f\uff1b])/u)
  const hit = sents.find((x) => name && x.includes(name))
  const pick = hit || sents[0] || o
  const pc = [...pick]
  return pc.length <= 60 ? pick : `${pc.slice(0, 56).join('')}……`
}

/**
 * 摊开表各行的右栏(纯函数,单测用):[{ name, seg, k, line, same }]。
 * same = 与上一行同一段同一句(孙子「将之五德」五项都引「将者，智、信、仁、勇、严也」):只首行出句,其余标「同上」。
 */
export function listRows(items, textOf) {
  let prev = null
  return items.map(([name, seg, k]) => {
    // 引句就是名目本身的(七计「主孰有道」)取那一段里含它的那一句,免得左右两栏一样
    const line = listLine(name, seg, k && k !== name ? k : null, textOf)
    const same = !!prev && prev.seg === seg && prev.line === line
    prev = { seg, line }
    return { name, seg, k, line, same }
  })
}

/** 一组列举摊成的表(全用 span:可能插在原文 <p> 里)。 */
export function ListTable({ title, items, textOf, jump }) {
  return (
    <span className="read-list" role="table" aria-label={title}>
      <span className="read-list__cap" role="caption">{title}<small>{items.length} 项</small></span>
      {listRows(items, textOf).map(({ name, seg, k, line, same }, i) => {
        const cls = `read-list__x${same ? ' read-list__x--same' : ''}`
        const body = same ? <span title={line}>同上</span> : line
        return (
          <span key={i} className="read-list__row" role="row">
            <span className="read-list__k" role="rowheader">{name}</span>
            {jump
              ? <button type="button" role="cell" className={cls} aria-label={same ? `同上：${line}` : undefined} onClick={() => jump(seg, k || name)}>{body}</button>
              : <span role="cell" className={cls}>{body}</span>}
          </span>
        )
      })}
    </span>
  )
}

/**
 * 筛读条(章题下):选一条路径,阅读页只排路径上的段(别的收成「略 N 段」可点开),不在路径上的章整章收起。
 * paths = [{k, t, n?, c, o?}];value = 选中的键(空 = 通读);plan = pathPlan() 的结果(当前章怎么落)。
 * o = 路径次序不是章号升序(帛书的次序、先上再下后中…):上一处 / 下一处按路径次序走,路径名旁注「按此序」;
 * ordered = 这一页能不能按路径次序走(单页长经只收起不在路径上的章、不换次序,传 false 不出「按此序」)。
 */
export function PathBar({ paths, value, onChange, plan, chapterHref, unit = '章', label = (no) => `第 ${no} ${unit}`, extra = null, ordered = true }) {
  const [open, setOpen] = useState(false)
  const cur = paths.find((p) => p.k === value) || null
  return (
    <div className={`read-path ${cur ? 'read-path--on' : ''}`}>
      <div className="read-path__bar">
        <span className="read-path__tag">筛读</span>
        <button type="button" className="read-path__pick" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {cur ? cur.t : '通读'}<span aria-hidden="true"> ▾</span>
        </button>
        {cur?.o && ordered && <span className="read-path__order" title={`上一处 / 下一处照「${cur.t}」的次序走，不照章号`}>按此序</span>}
        {cur && plan && (
          <span className="read-path__where">
            {plan.none ? `这一${unit}不在路径上` : plan.whole ? `整${unit}在路径上` : `本${unit}路径上 ${plan.segs.size} 段`}
            {cur.o && ordered && plan.pos != null && <span>第 {plan.pos} / {cur.c.length} 处</span>}
            {cur.o && ordered && plan.pos > 1 && <Link to={chapterHref(cur.c[0])} className="read-path__go">回到起点</Link>}
            {plan.prev != null && <Link to={chapterHref(plan.prev)} className="read-path__go">‹ 上一处</Link>}
            {plan.next != null && <Link to={chapterHref(plan.next)} className="read-path__go">下一处 ›</Link>}
          </span>
        )}
        {extra}
      </div>
      {open && (
        <ul className="read-path__menu" role="listbox" aria-label="筛读路径">
          {[{ k: '', t: '通读', n: '不筛，照原书次序读' }, ...paths].map((p) => (
            <li key={p.k || 'all'}>
              <button type="button" role="option" aria-selected={p.k === (value || '')} className="read-path__opt"
                onClick={() => { onChange(p.k); setOpen(false) }}>
                <span className="read-path__opt-t">{p.t}</span>
                {p.c && <small>{p.c.length} {unit}{p.o && ordered ? ' · 按此序' : ''}</small>}
                {p.n && <span className="read-path__opt-n">{p.n}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {cur?.n && <p className="read-path__note">{cur.n}</p>}
      {cur && plan?.none && (
        <p className="read-path__none">
          {plan.next != null
            ? <>「{cur.t}」接着读：<Link to={chapterHref(plan.next)}>{label(plan.next)} ›</Link></>
            : plan.prev != null ? <>这条路径到这里已走完；<Link to={chapterHref(cur.c[0])}>回到第一处 ›</Link></> : null}
        </p>
      )}
    </div>
  )
}

/** 收起的一行「…… 略 N 段」,点开就地展开。 */
export function SkipRow({ n, onOpen, unitLabel = '段' }) {
  return (
    <button type="button" className="read-skip" onClick={onOpen} aria-label={`展开略去的 ${n} ${unitLabel}`}>
      <span aria-hidden="true">……</span> 略 {n} {unitLabel}<span className="read-skip__go">展开</span>
    </button>
  )
}

/** 段名行(近思录「卷首提要」、清静经「经 · 附」):层名 · 段名。 */
export const LabelLine = ({ text }) => <span className="read-label" role="note">{text}</span>

/** 段旨(可选层,默认关)。 */
export const GistLine = ({ text }) => (
  <span className="read-gist" role="note"><span className="read-gist__tag">段旨</span>{text}</span>
)

/** 章题下的论点一行(有论证骨架的章)+ 去读法页看这一篇怎么走。 */
export function ThesisLine({ text, href }) {
  return (
    <p className="read-thesis">
      <span className="read-thesis__tag">这一篇</span>
      <span className="read-thesis__text">{text}</span>
      {href && <Link to={href} className="read-thesis__go">怎么走 ›</Link>}
    </p>
  )
}

/**
 * 叠章对照(诗经重章的诗):诗头下一行「对照各章」,点开把各章排成一行一章,只换了的字标主题色。
 * spec = [起段, 止段, 一章几段];paras = 本章 paragraphs。默认收着,打开才算。
 */
export function StanzaCompare({ spec, paras }) {
  const [open, setOpen] = useState(false)
  const [from, to, per = 1] = spec
  const stanzas = []
  for (let i = from; i <= to; i += per) stanzas.push(paras.slice(i, Math.min(i + per, to + 1)).map((p) => String(p?.original || '')))
  const n = stanzas.length
  return (
    <div className="read-stanza">
      <button type="button" className="read-stanza__toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? '收起叠章对照' : `叠章 · 对照 ${n} 章换了哪几个字`}
      </button>
      {open && (
        <ol className="read-stanza__rows">
          {stanzaDiff(stanzas).map((r, i) => (
            <li key={i} className={`read-stanza__row ${r.solo ? 'read-stanza__row--solo' : ''}`}>
              <span className="read-stanza__no">{i + 1}</span>
              <span className="read-stanza__text">
                {r.lines.map((line, li) => (
                  <span key={li} className="read-stanza__line">
                    {line.map((ch, ci) => (ch.d ? <mark key={ci} className="read-stanza__d">{ch.c}</mark> : <span key={ci}>{ch.c}</span>))}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ol>
      )}
      {open && <p className="read-stanza__note">标色的字：与最相近的一章相比换掉的字；字色淡的一章与别章不相叠。</p>}
    </div>
  )
}

/** 分行读的开关(.switch--sm):适合分行的章(读法包 parallel)章题下出;状态即设置 readLines。 */
export function LinesSwitch({ on, onChange }) {
  return (
    <span className="read-lines">
      <span className="read-lines__label">分行读</span>
      <button type="button" role="switch" aria-checked={on} aria-label="分行读：一句一行"
        className={`switch switch--sm ${on ? 'switch--on' : ''}`} onClick={() => onChange(!on)}>
        <span className="switch__knob" aria-hidden="true" />
      </button>
    </span>
  )
}
