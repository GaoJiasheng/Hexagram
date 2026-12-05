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

/** 步名行:「第 N 步 · 步名」+ 步旨(小一号、淡一些)。 */
export function StepHead({ n, t, g, inline = false }) {
  return (
    <span className={`read-step ${inline ? 'read-step--inline' : ''}`} role="note">
      <span className="read-step__n">第 {n} 步</span>
      <span className="read-step__t">{t}</span>
      {g && <span className="read-step__g">{g}</span>}
    </span>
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
