import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SITE_MAP } from '../../sites/registry.js'
import { sizeTier } from './bookSizes.js'
import SchoolEntry from './SchoolEntry.jsx'
import { useConceptCards } from '../base/BaseHomeEntry.jsx'
import { agoLabel, recentBooks } from '../../shell/recent.js'
import { bookProgress } from '../shufang/progress.js'
import { progressContext } from '../shufang/settle.js'
import PLANS from '../../data/reading-home.json'
import './RoadHome.css'

// 各组首页共用的零件(2027-01-01 改版:入口卡占了主屏、先后看不出来)。规矩:
//   · 第一屏留给「从哪里读起」或目录;来路、接着读各占一行;概念卡与各种索引不做成大卡片
//   · 先后画成一条线(RoadSteps),主色只给这条线、当前一步和链接
//   · 读到哪里用「我的书房」同一套规则(shufang/progress.js),不用旧的章级足迹——两处数字才对得上
// 路径数据在 src/data/reading-home.json(闸 check-reading-home:理由凡标出处的必须是站内导读原文)。
export const homePlan = (corpus) => PLANS[corpus] || null
export const unit = (t) => t.sectionUnit || '章'

// 本组最近读过的书(最近的在前,至多四本)
export const groupRecent = (corpus) => recentBooks(40).filter((r) => r.book.corpus === corpus).slice(0, 4)

// 每本书读了几成、读过几章:{ slug: {f, done} }
export function useHomeProgress(corpus, texts) {
  return useMemo(() => {
    const ctx = progressContext()
    return Object.fromEntries(texts.map((t) => {
      const p = bookProgress({ sections: [{ corpus, slug: t.slug }] }, ctx)
      return [t.slug, { f: p.finished ? 1 : p.chars ? p.read / p.chars : 0, done: p.done }]
    }))
  }, [corpus, texts])
}

export function Meta({ t, p, sections = false, label }) {
  const tier = sizeTier(t.slug)
  return (
    <span className="road-meta">
      {label && <span className="road-meta__label">{label}</span>}
      {t.era && <span>{t.era}</span>}
      {sections && <span>{t.sections} {unit(t)}</span>}
      {tier && <span>{tier.label}</span>}
      {t.dubious && <span className="road-meta__dubious">⚠ 托名</span>}
      {t.caveat && !t.dubious && <span className="road-meta__caveat">存疑</span>}
      {p?.f < 1 && p?.done > 0 && <span className="road-meta__read">读过 {p.done} / {t.sections} {unit(t)}</span>}
    </span>
  )
}

export const Seal = () => <span className="road-seal" role="img" aria-label="读毕">毕</span>

// 一行一本书
export function Row({ t, basePath, p, label }) {
  return (
    <Link to={`${basePath}/${t.slug}`} className="road-row">
      <span className="road-row__title">{t.title}{p?.f >= 1 && <Seal />}</span>
      <Meta t={t} p={p} label={label} />
      <span className="road-row__brief">{t.brief}</span>
    </Link>
  )
}

// 「接着读」一行,落到段;没有阅读记录就不出
export function Resume({ recent }) {
  const [first, ...others] = recent
  if (!first) return null
  return (
    <p className="road-resume">
      <Link to={first.href} className="road-resume__main">
        <span className="road-resume__cap">接着读</span>
        <span className="road-resume__book">{first.book.title}</span>
        <span className="road-resume__where">第 {first.ch} {unit(first.book)}{first.t ? ` · ${agoLabel(first.t)}` : ''}</span>
        <span className="road-resume__go" aria-hidden="true">→</span>
      </Link>
      {others.length > 0 && (
        <span className="road-resume__more">
          还看过{others.slice(0, 2).map((r) => <Link key={r.book.slug} to={r.href}>{r.book.title}</Link>)}
        </span>
      )}
    </p>
  )
}

// 页头:题名、副题、来路一行、声明、接着读一行
export function HomeHead({ corpus, title, subtitle, disclaimer, recent = [] }) {
  return (
    <>
      <div className="page-header">
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
        <SchoolEntry corpus={corpus} line />
      </div>
      {disclaimer && <p className="road-disclaimer" role="note">⚠ {disclaimer}</p>}
      <Resume recent={recent} />
    </>
  )
}

const NUM = ['一', '二', '三', '四', '五', '六', '七', '八']
// 主线:大序号串在一条线上。steps = [{key, to, title, why, cited, brief, meta, f(读了几成), opened(翻开过)}]
// fork:线末要不要拐下去接分叉
export function RoadSteps({ steps, fork = false }) {
  const now = steps.findIndex((s) => !(s.f >= 1))   // 走到哪一步:第一本还没读毕的
  return (
    <ol className={`road-steps ${fork ? 'road-steps--fork' : ''}`} style={{ '--n': steps.length }}>
      {steps.map((s, i) => {
        const state = s.f >= 1 ? 'done' : i === now ? 'now' : 'todo'
        const part = s.f > 0 && s.f < 1
        return (
          <li key={s.key} className={`road-step road-step--${state}`}>
            <Link to={s.to} className="road-step__link">
              <span className="road-step__no" style={part ? { '--f': `${Math.max(4, Math.round(s.f * 100))}%` } : undefined} data-part={part ? '' : undefined}>{NUM[i]}</span>
              {state === 'now' && <span className="road-step__sign">{s.opened || part ? '正在读' : i === 0 ? '从这里开始' : '接下来读'}</span>}
              <span className="road-step__body">
                <span className="road-step__title">{s.title}{s.f >= 1 && <Seal />}</span>
                <span className={`road-step__why ${s.cited ? 'road-step__why--cited' : ''}`}>{s.cited ? `「${s.why}」` : s.why}</span>
                <span className="road-step__brief">{s.brief}</span>
                {s.meta}
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

// 「这一家的门道」:概念卡 + 本组的交互件(各书的 shape,多本书共用的只列一次)+ 分站导航里首页以外的栏目
// + 名句 / 人物志 / 时间轴三个计数。什么都没有就整段不出。
// line:一组一书的首页目录很长,放页底没人看得到——压成一行文字,摆在目录前面。
const DOOR_EXTRA = { xin: [{ to: '/ru/lineage', label: '儒门学脉图', tag: '学脉' }] }   // 别站的页、与本组直接相关
export function ShelfDoors({ corpus, texts, basePath, line = false }) {
  const cards = useConceptCards(corpus)
  // 门道行的三个计数(名句 / 人物志 / 时间轴)按需取:名句数据 260 KB,不该压在组首页的首屏上
  const [counts, setCounts] = useState(null)
  useEffect(() => {
    let alive = true
    Promise.all([import('../../data/mingju.json'), import('../../data/renwu.json'), import('../../data/timeline.json')])
      .then(([mj, rw, tl]) => {
        if (!alive) return
        const list = mj.default || mj
        setCounts({
          mingju: list.filter((m) => m.corpus === corpus).length,
          renwu: ((rw.default || rw).people || []).filter((p) => p.group === corpus).length,
          timeline: ((tl.default || tl).items || []).filter((x) => x.corpus === corpus && x.c !== 'pseudo').length,   // 托名伪作不上轴,不计
        })
      }).catch(() => {})
    return () => { alive = false }
  }, [corpus])

  // 本组的交互件:各书的 shape(同一个页面多本书共用的只列一次)+ 分站导航里首页以外的栏目
  const site = SITE_MAP[corpus]
  const doors = [...(DOOR_EXTRA[corpus] || [])]
  const seen = new Set([basePath])
  for (const n of site?.nav || []) if (!seen.has(n.to)) { seen.add(n.to); doors.push({ to: n.to, label: n.label, tag: '专题' }) }
  for (const t of texts) if (t.shape && !seen.has(t.shape.href)) { seen.add(t.shape.href); doors.push({ to: t.shape.href, label: t.shape.label, tag: t.title.replace(/[内外杂]篇$/, '') }) }
  if (!cards.length && !doors.length && counts && counts.mingju + counts.renwu + counts.timeline === 0) return null
  const n = [
    counts?.mingju > 0 && { to: `/mingju?group=${corpus}`, tag: '名句', label: `${counts.mingju} 条` },
    counts?.renwu > 0 && { to: `/renwu?g=${corpus}`, tag: '人物志', label: `${counts.renwu} 人` },
    counts?.timeline > 0 && { to: `/timeline?g=${corpus}`, tag: '时间轴', label: `${counts.timeline} 部` },
  ].filter(Boolean)
  if (line) {
    return (
      <nav className="road-doors-line" aria-label="这一家的门道">
        {doors.map((d) => <Link key={d.to} to={d.to}>{d.label}</Link>)}
        {cards.map((c) => <Link key={c.key} to={c.path}>{c.title}<small>{c.n} 张</small></Link>)}
        {n.map((d) => <Link key={d.to} to={d.to}>{d.tag}<small>{d.label}</small></Link>)}
      </nav>
    )
  }
  return (
    <section className="road-doors" aria-label="这一家的门道">
      <h2 className="road-head__title">这一家的门道</h2>
      {cards.length > 0 && (
        <div className="road-cards">
          {cards.map((c) => (
            <Link key={c.key} to={c.path} className="road-cards__item">
              <span className="road-cards__title">{c.title}<small>{c.tag} {c.n} 张</small></span>
              <span className="road-cards__sub">{c.sub}</span>
            </Link>
          ))}
        </div>
      )}
      <nav className="book-shapes">
        {[...doors, ...n].map((d) => (
          <Link key={d.to} to={d.to} className="book-shapes__item">
            <span className="book-shapes__tag">{d.tag}</span>
            <span className="book-shapes__label">{d.label}</span>
          </Link>
        ))}
      </nav>
    </section>
  )
}
