import { Link } from 'react-router-dom'
import { HomeHead, Meta, RoadSteps, Row, ShelfDoors, groupRecent, homePlan, useHomeProgress } from './homeParts.jsx'

// 读经站组首页(docs/reading-home-proposal.md;2027-01-01 改路线版,道藏先出样、owner 定后推到各组)。
//   页头(来路一行、接着读一行)→ 主线画成一条真的线 → 线末分叉到各路 → 再往外读 → 门道(概念卡也在这里)。
// 不排先后的组(谋略、蒙学):数据里没有 main,只有 zones——不编号、不画线,几区并排;托名伪书那一区虚线框住、逐本带「⚠ 托名」。
// 再推一组 = reading-home.json 加一条数据,不改代码。
export default function RoadHome({ corpus, texts, title, subtitle, basePath, disclaimer }) {
  const plan = homePlan(corpus)
  const prog = useHomeProgress(corpus, texts)
  const by = (slug) => texts.find((t) => t.slug === slug)
  const rows = (slugs) => slugs.map(by).filter(Boolean).map((t) => <Row key={t.slug} t={t} basePath={basePath} p={prog[t.slug]} />)
  const recent = groupRecent(corpus)
  const forks = plan.branches?.length > 0
  const steps = (plan.main || []).map((s) => ({ ...s, t: by(s.slug) })).filter((s) => s.t).map(({ slug, why, cite, t }) => ({
    key: slug, to: `${basePath}/${slug}`, title: t.title, why, cited: !!cite, brief: t.brief, f: prog[slug].f,
    opened: recent.some((r) => r.book.slug === slug), meta: <Meta t={t} p={prog[slug]} sections />,
  }))

  return (
    <div className="dao-home road-home">
      <HomeHead corpus={corpus} title={title} subtitle={subtitle} disclaimer={disclaimer} recent={recent} />

      {steps.length > 0 && (
        <section className="road" aria-label="从哪里读起">
          <div className="road-head">
            <h2 className="road-head__title">从哪里读起</h2>
            <p className="road-head__basis">
              <span className="road-head__label">{plan.basis.label}</span>
              {plan.basis.quote
                ? <>{plan.basis.quote}<Link to={`${basePath}/${plan.basis.cite}/daodu`} className="road-head__src">见《{by(plan.basis.cite)?.title}》导读 →</Link></>
                : plan.basis.note || '这个次序是本站排的，不是古人成说；想先读哪本，直接点进去就是。'}
            </p>
          </div>
          <RoadSteps steps={steps} fork={forks} />
          {forks && (
            <>
              <h3 className="road-fork">{plan.branchesTitle || '主线之外'}</h3>
              <div className="road-branches" style={{ '--n': plan.branches.length }}>
                {plan.branches.map((b) => (
                  <div key={b.title} className="road-branch">
                    <h4 className="road-branch__title">{b.title}</h4>
                    <p className="road-branch__note">{b.note}</p>
                    <div className="road-branch__books">{rows(b.slugs)}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {plan.zones?.length > 0 && (
        <section className="road" aria-label="分区">
          <div className="road-head">
            <h2 className="road-head__title">{plan.zonesTitle || '分开读'}</h2>
            {plan.basis?.note && <p className="road-head__basis"><span className="road-head__label">{plan.basis.label}</span>{plan.basis.note}</p>}
          </div>
          <div className="road-zones" style={{ '--n': plan.zones.length }}>
            {plan.zones.map((z) => (
              <div key={z.title} className={`road-zone ${z.dubious ? 'road-zone--dubious' : ''}`}>
                <h3 className="road-branch__title">{z.title}</h3>
                <p className="road-branch__note">{z.note}</p>
                <div className="road-branch__books">{rows(z.slugs)}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {plan.more?.slugs?.length > 0 && (
        <section className="road-more" aria-label="再往外读">
          <div className="road-head">
            <h2 className="road-head__title">再往外读</h2>
            {plan.more.note && <p className="road-head__basis">{plan.more.note}</p>}
          </div>
          <div className="road-more__books">{rows(plan.more.slugs)}</div>
        </section>
      )}

      <ShelfDoors corpus={corpus} texts={texts} basePath={basePath} />
    </div>
  )
}
