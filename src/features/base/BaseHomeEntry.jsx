import { Link } from 'react-router-dom'
import { conceptGroupOfSite, CONCEPT_GROUPS } from './baseSites.js'
import { useBaseSite } from './baseData.js'
import './base.css'

// 组首页到概念卡页的入口(docs/desk-reading-spec.md §7)。样子同家级导读那一行(.daodu-entry);
// 本站没有概念组、或 index 取不到,返回 null——首页保持原样。
const SUB = {
  mingli: '干支、十神、月令、格局……九部命书共用的底座与术语，一张卡讲清一个词。',
  zhongyi: '阴阳、五脏、六腑、经络、津液……医书反复用到的名目，一张卡讲清一个词。',
  fo: '菩提、自性、般若、空……一张卡讲清一个名相，各经说法并陈。',
  xin: '良知、格物、知行合一……一张卡讲清一个词，前置与书证挂回原文。',
  lixue: '《近思录》里的太极、理、性、诚、敬……一张卡讲清一个词。',
  dao: '铅汞、龙虎、坎离……内丹三书的隐语，只讲字面与各书出处。',
  yijing: '元亨利贞、吉凶悔吝、当位得中……占辞与爻位名目，只讲字义与各家训释。',
}

export default function BaseHomeEntry({ corpus }) {
  const g = conceptGroupOfSite(corpus)
  const s = useBaseSite(g)
  if (!g || !s) return null
  return (
    <Link to={s.href} className="daodu-entry base-home-entry">
      <span className="daodu-entry__tag">{CONCEPT_GROUPS[g].tag ? `${CONCEPT_GROUPS[g].tag}卡` : '概念卡'}</span>
      <span className="daodu-entry__text">
        <span className="daodu-entry__title">{s.title} · {s.n} 张</span>
        <span className="daodu-entry__sub">{SUB[g]}</span>
      </span>
      <span className="daodu-entry__go" aria-hidden="true">›</span>
    </Link>
  )
}

/** 旧的索引页(/mingli/concepts、/fo/concepts)页头的一行:「概念卡 207 张 ›」。 */
export function BaseCardsLink({ group }) {
  const s = useBaseSite(group)
  if (!s) return null
  return (
    <p className="base-page__links">
      <Link to={s.href}>{CONCEPT_GROUPS[group].title} {s.n} 张 ›</Link>
    </p>
  )
}
