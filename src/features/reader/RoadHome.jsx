import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { sizeTier } from './bookSizes.js'
import SchoolEntry from './SchoolEntry.jsx'
import { ShelfDoors, groupRecent } from './ShelfHome.jsx'
import { useConceptCards } from '../base/BaseHomeEntry.jsx'
import { agoLabel } from '../../shell/recent.js'
import { bookProgress } from '../shufang/progress.js'
import { progressContext } from '../shufang/settle.js'
import './RoadHome.css'

// 读经站组首页 · 路线版(2027-01-01 owner:入口卡占了主屏、顺序看不出来;先出道藏一页)。
// 与 ShelfHome 同一份数据(reading-home.json),换的是画法:
//   来路一行、接着读一行 → 主线画成一条真的线(大序号串在线上,当前那一步用本组主色)→ 线末分叉到各路 → 再往外读 → 门道(概念卡也在这里)。
// 读到哪里用「我的书房」同一套规则(shufang/progress.js),不用旧的章级足迹——两处数字才对得上。
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八']
const unit = (t) => t.sectionUnit || '章'

// 每本书读了几成、读过几章
function useProgress(corpus, texts) {
  return useMemo(() => {
    const ctx = progressContext()
    return Object.fromEntries(texts.map((t) => {
      const p = bookProgress({ sections: [{ corpus, slug: t.slug }] }, ctx)
      return [t.slug, { f: p.finished ? 1 : p.chars ? p.read / p.chars : 0, done: p.done }]
    }))
  }, [corpus, texts])
}

function Meta({ t, p, sections = false }) {
  const tier = sizeTier(t.slug)
  return (
    <span className="road-meta">
      {t.era && <span>{t.era}</span>}
      {sections && <span>{t.sections} {unit(t)}</span>}
      {tier && <span>{tier.label}</span>}
      {t.dubious && <span className="road-meta__dubious">⚠ 托名</span>}
      {t.caveat && !t.dubious && <span className="road-meta__caveat">存疑</span>}
      {p?.f < 1 && p?.done > 0 && <span className="road-meta__read">读过 {p.done} / {t.sections} {unit(t)}</span>}
    </span>
  )
}

const Seal = () => <span className="road-seal" role="img" aria-label="读毕">毕</span>

function Row({ t, basePath, p }) {
  return (
    <Link to={`${basePath}/${t.slug}`} className="road-row">
      <span className="road-row__title">{t.title}{p?.f >= 1 && <Seal />}</span>
      <Meta t={t} p={p} />
      <span className="road-row__brief">{t.brief}</span>
    </Link>
  )
}

function Resume({ recent }) {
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

export default function RoadHome({ plan, corpus, texts, title, subtitle, basePath, disclaimer }) {
  const prog = useProgress(corpus, texts)
  const cards = useConceptCards(corpus)
  const by = (slug) => texts.find((t) => t.slug === slug)
  const main = plan.main.map((s) => ({ ...s, t: by(s.slug) })).filter((s) => s.t)
  const now = main.findIndex((s) => !(prog[s.slug].f >= 1))   // 走到哪一步:第一本还没读毕的
  const recent = groupRecent(corpus)
  const opened = (slug) => prog[slug].f > 0 || recent.some((r) => r.book.slug === slug)   // 翻开过就算在读,不必读满一章
  const sign = (i) => (i !== now ? null : opened(main[i].slug) ? '正在读' : i === 0 ? '从这里开始' : '接下来读这本')

  return (
    <div className="dao-home road-home">
      <div className="page-header">
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
        <SchoolEntry corpus={corpus} line />
      </div>

      {disclaimer && <div className="shelf-disclaimer" role="note">⚠ {disclaimer}</div>}
      <Resume recent={recent} />

      <section className={`road ${plan.branches?.length ? 'road--forks' : ''}`} aria-label="从哪里读起">
        <div className="road-head">
          <h2 className="road-head__title">从哪里读起</h2>
          <p className="road-head__basis">
            <span className="shelf-basis__label">{plan.basis.label}</span>
            {plan.basis.quote
              ? <>{plan.basis.quote}<Link to={`${basePath}/${plan.basis.cite}/daodu`} className="shelf-basis__src">见《{by(plan.basis.cite)?.title}》导读 →</Link></>
              : plan.basis.note || '这个次序是本站排的，不是古人成说；想先读哪本，直接点进去就是。'}
          </p>
        </div>

        <ol className="road-steps" style={{ '--n': main.length }}>
          {main.map(({ slug, why, cite, t }, i) => {
            const p = prog[slug]
            const state = p.f >= 1 ? 'done' : i === now ? 'now' : 'todo'
            return (
              <li key={slug} className={`road-step road-step--${state}`}>
                <Link to={`${basePath}/${slug}`} className="road-step__link">
                  <span className="road-step__no" style={p.f > 0 && p.f < 1 ? { '--f': `${Math.max(4, Math.round(p.f * 100))}%` } : undefined} data-part={p.f > 0 && p.f < 1 ? '' : undefined}>{NUM[i]}</span>
                  {sign(i) && <span className="road-step__sign">{sign(i)}</span>}
                  <span className="road-step__body">
                    <span className="road-step__title">{t.title}{p.f >= 1 && <Seal />}</span>
                    <span className={`road-step__why ${cite ? 'road-step__why--cited' : ''}`}>{cite ? `「${why}」` : why}</span>
                    <span className="road-step__brief">{t.brief}</span>
                    <Meta t={t} p={p} sections />
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>

        {plan.branches?.length > 0 && (
          <>
            <h3 className="road-fork">{plan.branchesTitle || '主线之外'}</h3>
            <div className="road-branches" style={{ '--n': plan.branches.length }}>
              {plan.branches.map((b) => (
                <div key={b.title} className="road-branch">
                  <h4 className="road-branch__title">{b.title}</h4>
                  <p className="road-branch__note">{b.note}</p>
                  <div className="road-branch__books">
                    {b.slugs.map(by).filter(Boolean).map((t) => <Row key={t.slug} t={t} basePath={basePath} p={prog[t.slug]} />)}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {plan.more?.slugs?.length > 0 && (
        <section className="road-more" aria-label="再往外读">
          <div className="road-head">
            <h2 className="road-head__title">再往外读</h2>
            {plan.more.note && <p className="road-head__basis">{plan.more.note}</p>}
          </div>
          <div className="road-more__books">
            {plan.more.slugs.map(by).filter(Boolean).map((t) => <Row key={t.slug} t={t} basePath={basePath} p={prog[t.slug]} />)}
          </div>
        </section>
      )}

      <ShelfDoors corpus={corpus} texts={texts} basePath={basePath} cards={cards} />
    </div>
  )
}
