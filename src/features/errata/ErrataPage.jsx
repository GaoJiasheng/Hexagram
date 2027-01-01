import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import errata from '../../data/errata.json'
import { SITE_MAP } from '../../sites/registry.js'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { useHashScroll } from '../RenwuPage.jsx'
import { getErrataSeen } from '../yijing/storage.js'
import { markErrataSeen } from './errataIndex.js'

// 勘误(2027-01-01,owner:「网站上正式加一个勘误的模块……通知不要做那种侵入式的,有人关注能看到就可以了」)。
// 数据只有 src/data/errata.json 一份;改一处错就在那里补一条(规矩见 CLAUDE.md)。
const MAIL = 'hexa@gavin.pub'
const MAILTO = `mailto:${MAIL}?subject=${encodeURIComponent('【观象·报错】')}&body=${encodeURIComponent('页面地址:\n\n哪里不对:\n\n应当是什么、依据何在:\n\n愿意在勘误页留的名字(可不填):\n')}`
const labelOf = (g) => (g === 'site' ? '全站' : SITE_MAP[g]?.portalTitle.replace(/(研读|研习|典籍)$/, '') || g)
const accentOf = (g) => { const a = SITE_MAP[g]?.accent; return !a || a === 'cinnabar' ? 'var(--cinnabar-pure)' : `var(--${a})` }

// 一天改得多的,条目先收着,只露「在哪里、几处」;点标题那行展开。地址带 #id 进来的那条直接打开
function Entry({ e, fresh, folded }) {
  const accent = accentOf(e.group)
  const { hash } = useLocation()
  return (
    <details id={e.id} className="errata-entry" open={!folded || hash === `#${e.id}`}>
      <summary className="errata-entry__head">
        <span className="tl-item__group" style={{ color: accent, borderColor: accent }}>{labelOf(e.group)}</span>
        <span className="errata-entry__where">{e.where}</span>
        {fresh && <span className="errata-entry__new">新</span>}
        <span className="errata-entry__by">{e.fixes?.length ? `${e.fixes.length} 处 · ` : ''}{e.finder ? <>勘误人 <b>{e.finder}</b></> : e.by}</span>
      </summary>
      {e.note && <p className="errata-entry__note">{e.note}</p>}
      {(e.fixes || []).map((f, i) => (
        <dl key={i} className="errata-fix">
          <div><dt>原作</dt><dd className="errata-fix__was">{f.was}</dd></div>
          <div><dt>改为</dt><dd>{f.now}</dd></div>
          <div><dt>依据</dt><dd className="errata-fix__why">{f.why}</dd></div>
        </dl>
      ))}
      <p className="errata-entry__go"><Link to={e.href}>去这一页看 →</Link></p>
    </details>
  )
}

export default function ErrataPage() {
  usePageTitle('勘误')
  const [params, setParams] = useSearchParams()
  const group = params.get('g') || ''
  const page = (params.get('p') || '').replace(/(.)\/$/, '$1')
  // 进门时记下「上次看到哪天」,新的标一个「新」字;随后即算看过,页脚的小点就灭了
  const [lastSeen] = useState(() => getErrataSeen())
  useEffect(() => { markErrataSeen(errata.items[0]?.date) }, [])
  useHashScroll()

  const groups = useMemo(() => {
    const m = new Map()
    for (const e of errata.items) m.set(e.group, (m.get(e.group) || 0) + 1)
    return [...m]
  }, [])
  const shown = errata.items.filter((e) => (!group || e.group === group) && (!page || e.href.split(/[?#]/)[0] === page))
  const days = []
  for (const e of shown) { const d = days[days.length - 1]; if (d?.date === e.date) d.items.push(e); else days.push({ date: e.date, items: [e] }) }
  const total = errata.items.reduce((n, e) => n + (e.fixes?.length || 0), 0)
  const go = (next) => setParams(next, { replace: true })

  return (
    <div className="page-content errata-page">
      <div className="basics-breadcrumb"><Link to="/" className="basics-breadcrumb__link">← 诸学门户</Link></div>
      <div className="page-header">
        <h1 className="page-title">勘误</h1>
        <p className="page-subtitle text-soft">站里改过的错处：原来怎么写的、改成了什么、依据在哪。共 {errata.items.length} 条，逐处列出的有 {total} 处。</p>
      </div>
      <p className="errata-lead">
        看到不对的地方，请写信到 <a href={MAILTO}>{MAIL}</a>。核实以后会改正，并记在这一页；愿意留名的，请在信里写上想用的名字，会标作这一条的勘误人。想跟着看，可以订阅 <a href="/kanwu.xml">勘误 RSS</a>。
      </p>

      {page ? (
        <p className="errata-lead">只看一页的勘误：<Link to={page}>{shown[0]?.where || page}</Link>　<button type="button" className="btn-text" onClick={() => go({})}>看全部</button></p>
      ) : groups.length > 1 && (
        <div className="debates-facet__chips errata-groups">
          <button type="button" className={`debates-chip ${!group ? 'debates-chip--on' : ''}`} aria-pressed={!group} onClick={() => go({})}>全部</button>
          {groups.map(([g, n]) => (
            <button key={g} type="button" className={`debates-chip ${group === g ? 'debates-chip--on' : ''}`} aria-pressed={group === g} onClick={() => go({ g })}>
              <span className="debates-chip__dot" style={{ background: accentOf(g) }} />{labelOf(g)}<span className="debates-chip__n">{n}</span>
            </button>
          ))}
        </div>
      )}

      {days.map((d) => (
        <section key={d.date} className="errata-day">
          <h2 className="errata-day__date"><time dateTime={d.date}>{d.date}</time></h2>
          {d.items.map((e) => <Entry key={`${e.id}${page}`} e={e} fresh={!!lastSeen && e.date > lastSeen} folded={!page && d.items.length > 6} />)}
        </section>
      ))}
      {!shown.length && <p className="text-faint">这里还没有勘误。</p>}
    </div>
  )
}
