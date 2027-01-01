import { Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { corpusTexts } from '../reader/corpus.js'
import SchoolEntry from '../reader/SchoolEntry.jsx'
import { HomeHead, Row, ShelfDoors, groupRecent, useHomeProgress } from '../reader/homeParts.jsx'
import { useAuth } from '../auth/AuthContext.jsx'

// 观数(命理研习)组首页:这几部书不是平行的,通行的进阶次序就是这一页的骨架——
//   学堂(前置知识)→《渊海子平》入门 → 三条不同的路(格局 / 旺衰 / 调候)→ 自己排一个 →《三命通会》→ 源头诸书
// 2026-12 扩书:主线之外的八字书(诸家辨析)与另两套体系(卜筮 / 紫微)按 texts.json 的 `system` 另列,不进主线。
// 2027-01-01 改版:原来是居中的大卡片一层层往下摞(3500 多像素高),现在一条竖线串六站,书一行一本。
const ADVANCED_ORDER = ['zhenquan', 'ditiansui', 'qiongtong']
const TEXTS = corpusTexts('mingli')

function Stage({ no, title, note, now = false, children }) {
  return (
    <li className={`road-stage ${now ? 'road-stage--now' : ''}`}>
      <span className="road-step__no" aria-hidden="true">{no}</span>
      <div className="road-stage__body">
        {now && <span className="road-step__sign">从这里开始</span>}
        <h3 className="road-stage__title">{title}</h3>
        {note && <p className="road-branch__note">{note}</p>}
        {children}
      </div>
    </li>
  )
}

export default function MingliHomePage() {
  usePageTitle(null, '观数')
  const prog = useHomeProgress('mingli', TEXTS)
  const recent = groupRecent('mingli')
  const inPath = (t) => t.tier || ADVANCED_ORDER.includes(t.slug)
  const pick = (fn) => TEXTS.filter(fn)
  const books = (list) => (
    <div className="road-stage__books">
      {list.map((t) => <Row key={t.slug} t={t} basePath="/mingli" p={prog[t.slug]} label={typeof t.lens === 'string' ? `${t.lens}一路` : undefined} />)}
    </div>
  )
  const sides = [
    { title: '诸家辨析', note: '子平法成形之后，后人怎样挑旧说的毛病、又怎样重新整理它。读完主线再来看。', list: pick((t) => (t.system || 'bazi') === 'bazi' && !inPath(t)) },
    { title: '卜筮', sub: 'bushi', note: '同属术数，但不看生辰，看起出来的卦。卦例与断语照录照译，本站不替人起卦断事。', list: pick((t) => t.system === 'bushi') },
    { title: '紫微斗数', sub: 'ziwei', note: '另一套体系：把诸星排进十二宫看。书中断语照录照译，不为之背书。', list: pick((t) => t.system === 'ziwei') },
  ].filter((x) => x.list.length)
  // 私藏书(版权期内,只给管理员读;正文不在仓库、边缘鉴权)——非管理员不渲染、也不留任何痕迹
  const { user } = useAuth()

  return (
    <div className="dao-home road-home">
      <HomeHead
        corpus="mingli"
        title="命理研读"
        subtitle="子平八字的典籍与门径——不是算命工具，是一条把《渊海子平》《子平真诠》《滴天髓》《穷通宝鉴》这些书真正读进去的路；主线之外，也收卜筮与紫微斗数的几部书。"
        disclaimer="研习不断命：本组是命理典籍的文献研读。原典中的断语照译不讳，但注疏与白话只作训诂与学说史，不为之背书，也不提供任何算命或预测。"
        recent={recent}
      />

      <section className="road" aria-label="从哪里读起">
        <div className="road-head">
          <h2 className="road-head__title">从哪里读起</h2>
          <p className="road-head__basis"><span className="road-head__label">本站建议</span>先懂几个名词，再读入门书，然后三条路各看一遍；类书和源头放在最后。</p>
        </div>
        <ol className="road-stages">
          <Stage no="一" now={!recent.length} title={<Link to="/mingli/learn">学堂六篇 →</Link>} note="前置知识：干支、藏干、十神、月令这些词，书里不会停下来解释，先在这里认一遍。" />
          <Stage no="二" title="入门">{books(pick((t) => t.tier === '入门'))}</Stage>
          <Stage no="三" title="三条不同的路" note="同一个八字，《子平真诠》先问月令成什么格，《滴天髓》先问日主强弱与气势，《穷通宝鉴》先问生在几月、是寒是暖。">
            {books(ADVANCED_ORDER.map((slug) => TEXTS.find((t) => t.slug === slug)).filter(Boolean))}
          </Stage>
          <Stage no="四" title={<Link to="/mingli/paipan">排盘台 →</Link>} note="读到这里，自己排一个。只排结构，不作断语。" />
          <Stage no="五" title="集大成" note="明代万民英把此前各路说法汇成一部类书。当百科查，不必通读。">{books(pick((t) => t.tier === '集成'))}</Stage>
          <Stage no="六" title="回头看源头" note="五行干支之说的渊薮，和「以年为主」的早期禄命术——子平法就是从它们那里转出来的。">{books(pick((t) => t.tier === '源头'))}</Stage>
        </ol>
      </section>

      <section className="road-more" aria-label="主线之外">
        <div className="road-head"><h2 className="road-head__title">主线之外</h2></div>
        <div className="road-zones" style={{ '--n': sides.length }}>
          {sides.map((x) => (
            <div key={x.title} className="road-zone">
              <h3 className="road-branch__title">{x.title}</h3>
              <div className="road-branch__note">{x.note}{x.sub && <SchoolEntry corpus="mingli" sub={x.sub} tag="这一支的来路" line />}</div>
              <div className="road-branch__books">{x.list.map((t) => <Row key={t.slug} t={t} basePath="/mingli" p={prog[t.slug]} />)}</div>
            </div>
          ))}
        </div>
      </section>

      <ShelfDoors corpus="mingli" texts={TEXTS} basePath="/mingli" />

      {user?.isAdmin && (
        <p className="mingli-private" role="note">
          私藏 · 仅管理员可见:<Link to="/mingli/qianli">《千里命稿》</Link>(民国·韦千里,版权期内,只供本人研读,不公开)
        </p>
      )}

      {/* 底本与凡例(C2)。放在组内而不进全站 /about:这一组的取舍(只收清及以前、殆知阁本未经对校)
          与别组不同,读者应当在进门的地方就看到。 */}
      <details className="mingli-fanli">
        <summary>底本与凡例</summary>
        <ul>
          <li><strong>只收清代及以前的文字。</strong>民国以后诸家(徐乐吾、韦千里、袁树珊等)的评注一律不收——既为版权,也为让读者先看到原书本来的样子。数据校验里设有一道闸,检出即拦。</li>
          <li><strong>《渊海子平》《滴天髓阐微》</strong>取维基文库录入本。后者录入讹字甚多,已拿两种独立的电子本(劝学网、古诗文网,均出民国海宁陈氏抄本一系)逐段对校:两本同证或形近而文义唯一的四百余处已据改(含《六亲论》夫妻、子女、父母三章的长段脱文),逐条记在校勘记里;疑讹而无确证的一律<strong>留讹不改</strong>。第四章底本一则标「（新增）」的命造系后人增补、非任氏文字,已剔除。</li>
          <li><strong>《子平真诠》《穷通宝鉴》</strong>维基文库无,取殆知阁电子本,原无版本说明,<strong>未及与影印本对校</strong>,但都拿独立的白文本逐段对过:《穷通宝鉴》全部段落见于余春台本,干净;《子平真诠》则查出这个电子本出自民国徐乐吾《评注》一系,夹着徐氏增益的文字——最有名的就是「取用之法约略归纳为五种:扶抑、病药、调候、专旺、通关」那一段,以及书末整篇「附论杂格取运」。凡只见于评注本、不见于白文本的,<strong>一律不收</strong>(共一篇又十二段);其中一段评注本标作原文而白文本皆无,存疑,也不收。所存乾隆四十一年胡焜倬序为原序。</li>
          <li><strong>原典里的断语照录照译</strong>,不删不讳;但注疏、白话、学堂与各个交互件都只讲「书里怎么说、为什么这么说」,不替原书背书,也不教人拿去套用。排盘台只排结构,不出任何判断。</li>
          <li><strong>各家说法不一之处如实并陈</strong>:阴阳生死(《真诠》主之、任铁樵驳之)、子时换日、真太阳时,都只给开关不拍板;《穷通宝鉴》自身前后说法有出入的十一格,在调候矩阵上逐格标出。</li>
          <li>交互件里的规则(五虎遁、五鼠遁、藏干、十神、格局判定)都有单测,且以<strong>原书自己举的例子</strong>为验;引用原文之处一律由程序从底本切片,校验逐字命中。</li>
        </ul>
      </details>
    </div>
  )
}
