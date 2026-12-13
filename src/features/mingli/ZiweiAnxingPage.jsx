import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { anxing, JIAZI, ZHI } from '../shared/ziwei/anxing.js'
import table from '../../data/mingli/ziwei-anxing.json'
import './ZiweiAnxingPage.css'

// 《紫微斗数全书》卷二「安身命例」的十二宫安星(第 57 章)。
// 引擎 shared/ziwei/anxing.js 一步记一条 step(ruleId + qk),本页逐步回放:亮出这一步动到的宫,
// 旁边是规则表(data/mingli/ziwei-anxing.json)的白话 + 那一句原文;底本文字里没有的四步标「底本未载 · 通行安法」。
//
// 铁律「研习不断命」:只排结构,不作断语——盘上只有星名、宫名、干支、长生博士与限的岁数,
// 原书紧跟歌诀的论断(「二星主科甲」之类)一概不搬上来。输入只在本页内存里,不存、不传。

const RULES = table.rules
const RULE_IX = Object.fromEntries(RULES.map((r, i) => [r.id, i]))
const BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]))
const CH = table.source.ch
const paraHref = (p) => `/mingli/${table.source.slug}/${CH}?seg=${p - 1}#p${p}`
// 魁钺异文:规则表 kuiyue.variants 的头一组(他本);开关在盘下,默认开不开看该组 defaultOn
// (owner 2026-12-14 定:盘默认按通行他本「丙丁猪鸡位」,本书原句照录、可换回)。引擎本身默认仍照本书
const KY_VAR = BY_ID.kuiyue.variants?.[0] || null
const KY_BOOK = KY_VAR ? Object.keys(KY_VAR.lines).map((k) => `「${BY_ID.kuiyue.quotes[k].kw}」`).join('') : ''
const KY_TA = KY_VAR ? Object.values(KY_VAR.lines).map((l) => `「${l}」`).join('') : ''

// 外圈十二宫在 4×4 格里的位置(巳午未申在上,寅丑子亥在下,顺时针)
const POS = { 巳: [1, 1], 午: [1, 2], 未: [1, 3], 申: [1, 4], 辰: [2, 1], 酉: [2, 4], 卯: [3, 1], 戌: [3, 4], 寅: [4, 1], 丑: [4, 2], 子: [4, 3], 亥: [4, 4] }
const MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
const DAY_CN = (d) => {
  const n = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
  if (d <= 10) return `初${n[d]}`
  if (d < 20) return `十${n[d - 10]}`
  if (d === 20) return '二十'
  if (d < 30) return `廿${n[d - 20]}`
  return '三十'
}
const HOUR_SPAN = ZHI.map((z, i) => `${z}时(${String((i * 2 + 23) % 24).padStart(2, '0')}–${String(i * 2 + 1).padStart(2, '0')})`)
const KIND_ORDER = { 主星: 0, 辅星: 1, 煞: 2, 杂: 3 }

function tagOf(rule, hasQuote, step) {
  if (rule.source === '通行法') return hasQuote ? '通行安法 · 歌诀此日相合' : '底本未载 · 通行安法'
  if (step?.variant) return `${rule.variants.find((x) => x.id === step.variant).label} · 下引本书原句`
  return '本书'
}

// 魁钺那一步现用哪种读法(异文开关开着、这一年他本另落 / 开着但两本同句 / 照本书)
function readingOf(step, taben) {
  const rule = BY_ID[step.ruleId]
  const v = rule.variants?.[0]
  if (!v) return null
  const book = step.qk != null ? rule.quotes?.[step.qk]?.kw : null
  if (step.variant) {
    const vv = rule.variants.find((x) => x.id === step.variant)
    return { on: true, text: `现用${vv.label}:「${vv.lines[step.qk]}」${book ? `(本书作「${book}」)` : ''};${vv.what}。` }
  }
  if (taben) return { on: false, text: `现用${v.label}:这一年${v.label}与本书同句${book ? `「${book}」` : ''}。` }
  return { on: false, text: `现照本书(盘下「魁钺从${v.label}」已关)。${v.label}有异:${Object.values(v.lines).map((l) => `「${l}」`).join('')},打开即换回。` }
}

function quoteOf(step) {
  const rule = BY_ID[step.ruleId]
  const q = step.qk != null ? rule.quotes?.[step.qk] : null
  if (q) return q
  return rule.kw ? { kw: rule.kw, p: rule.p } : null
}

export default function ZiweiAnxingPage() {
  usePageTitle('十二宫安星 · 紫微斗数全书', '观数')
  const [inp, setInp] = useState({ gz: '甲子', month: 1, leap: false, day: 1, hour: '子', gender: '男' })
  const [cur, setCur] = useState(null)        // null = 看全盘;数字 = 回放到第几步(0 起)
  const [sel, setSel] = useState(null)        // 点开的宫(地支)
  const [solar, setSolar] = useState({ date: '', time: '12:00', nextDay: true })
  const [editing, setEditing] = useState(false) // 回放中展开中宫的输入
  const [conv, setConv] = useState({ busy: false, err: '', text: '' })
  const [taben, setTaben] = useState(!!KY_VAR?.defaultOn) // 魁钺从他本(规则表 kuiyue.variants);默认开,关掉即照本书
  const stepRef = useRef(null)

  useEffect(() => { if (cur == null) setEditing(false) }, [cur])

  const res = useMemo(() => anxing({
    yearGan: inp.gz[0], yearZhi: inp.gz[1], month: inp.month, leap: inp.leap, day: inp.day, hour: inp.hour, gender: inp.gender,
  }, taben && KY_VAR ? { variants: { kuiyue: KY_VAR } } : {}), [inp, taben])
  const N = res.steps.length
  const upto = cur == null ? N - 1 : cur
  const shown = (ruleId) => RULE_IX[ruleId] <= upto
  const step = cur == null ? null : res.steps[cur]
  const touched = new Set(step ? step.touched : [])

  // 回放中改了日子:盘整个变了,回到第一步重新看(全盘状态则仍是全盘)
  const set = (patch) => { setInp((x) => ({ ...x, ...patch })); setConv((c) => ({ ...c, text: '' })); setCur((c) => (c == null ? null : 0)) }
  const go = (i) => setCur(Math.max(0, Math.min(N - 1, i)))
  const goRule = (ruleId) => {
    setCur(RULE_IX[ruleId])
    setTimeout(() => stepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 0)
  }
  const onKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go((cur ?? -1) + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go((cur ?? N) - 1) }
  }

  async function convert(e) {
    e.preventDefault()
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(solar.date)
    const t = /^(\d{2}):(\d{2})$/.exec(solar.time)
    if (!m || !t) return setConv({ busy: false, err: '请填完整的公历日期与时间。', text: '' })
    const year = Number(m[1])
    if (year < 1901 || year > 2099) return setConv({ busy: false, err: '年份请在 1901–2099 之间。', text: '' })
    setConv({ busy: true, err: '', text: '' })
    try {
      const { solarToZiweiInput } = await import('../shared/ziwei/lunar.js')
      const x = await solarToZiweiInput({ year, month: Number(m[2]), day: Number(m[3]), hour: Number(t[1]), minute: Number(t[2]) }, { lateZiNextDay: solar.nextDay })
      setInp((p) => ({ ...p, gz: x.yearGan + x.yearZhi, month: x.month, leap: x.leap, day: x.day, hour: x.hour }))
      setConv({ busy: false, err: '', text: x.text })
      setCur((c) => (c == null ? null : 0))
    } catch {
      setConv({ busy: false, err: '换算失败——历法库没能载入,刷新再试一次。', text: '' })
    }
  }

  const selPal = sel ? res.palaces.find((p) => p.zhi === sel) : null
  const yy = res.shunNi === '阳男阴女' ? (inp.gender === '男' ? '阳男' : '阴女') : (inp.gender === '男' ? '阴男' : '阳女')

  return (
    <div className="zw-page">
      <div className="basics-breadcrumb">
        <Link to="/mingli/ziwei" className="basics-breadcrumb__link">← 紫微斗数全书</Link>
      </div>
      <div className="page-header">
        <h1 className="page-title">十二宫安星</h1>
        <p className="page-subtitle">卷二「安身命例」:一步一句原文,把一张盘安出来。</p>
      </div>

      <div className="shelf-disclaimer">
        ⚠ 研习不断命。<strong>只排结构,不作断语</strong>:本页照书中安星诀,把星一颗一颗安进十二宫,
        不说哪颗星主什么、哪一宫好坏;原书紧跟在歌诀后面的论断一概不搬上盘。
        你填的日子只在本页内存里,不保存、不上传。
      </div>

      <p className="zw-intro">
        书里的安法分散在一章的几十首歌诀里,次序是:先定命宫、身宫,排十二宫与宫干,由命宫纳音定五行局,
        按局与生日安紫微,再安紫微、天府两系主星,然后依生时、生月、生日、生年安诸星,末了是四化、长生、博士与大小限。
        默认是书里自举的例子——甲年正月初一子时生,命在寅、火局、紫微在酉。
      </p>

      <div className="zw-board" role="group" aria-label="十二宫盘">
        {res.palaces.map((p) => {
          const [r, c] = POS[p.zhi]
          const stars = p.stars.filter((s) => shown(s.rule)).sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
          const isT = touched.has(p.zhi)
          return (
            <button key={p.zhi} type="button"
              className={`zw-cell${isT ? ' is-touched' : ''}${sel === p.zhi ? ' is-sel' : ''}${p.isMing && shown('ming') ? ' is-ming' : ''}`}
              style={{ gridRow: r, gridColumn: c }}
              aria-pressed={sel === p.zhi}
              aria-label={`${p.zhi}宫${shown('gong12') ? ' ' + p.name : ''}:${stars.map((s) => s.name).join('、') || '尚无星'}`}
              onClick={() => setSel(sel === p.zhi ? null : p.zhi)}>
              <span className="zw-cell__stars">
                {stars.map((s) => (
                  <span key={s.name + s.rule} className={`zw-star zw-star--${KIND_ORDER[s.kind]}${step && s.rule === step.ruleId ? ' is-new' : ''}`}>
                    {s.name}
                    {s.hua && shown('sihua') && <i className="zw-hua">{s.hua}</i>}
                  </span>
                ))}
              </span>
              <span className="zw-cell__foot">
                <span className="zw-cell__cs">
                  {shown('changsheng') && <span>{p.changsheng}</span>}
                  {shown('boshi') && <span>{p.boshi}</span>}
                </span>
                <span className="zw-cell__xian">
                  {shown('daxian-sui') && <span>{p.daxian.from}–{p.daxian.to}</span>}
                  {shown('xiaoxian') && <span className="zw-faint">小{p.xiaoxian}</span>}
                </span>
                <span className="zw-cell__name">
                  {shown('gong12') ? p.name : ''}
                  {p.isShen && shown('shen') && <em className="zw-shen">身</em>}
                </span>
                <span className="zw-cell__gz">{shown('gonggan') ? p.gan : ''}{p.zhi}</span>
              </span>
            </button>
          )
        })}

        <div className="zw-center" style={{ gridRow: '2 / 4', gridColumn: '2 / 4' }}>
          {step && !editing ? (
            <div className="zw-mini" onKeyDown={onKey}>
              <p className="zw-mini__tag">第 {cur + 1} / {N} 步 · {tagOf(BY_ID[step.ruleId], step.qk != null && !!BY_ID[step.ruleId].quotes?.[step.qk])}</p>
              <p className="zw-mini__name">{BY_ID[step.ruleId].name}</p>
              <p className="zw-mini__res">{step.result}</p>
              <div className="zw-mini__btns">
                <button type="button" className="btn btn--secondary" onClick={() => go(cur - 1)} disabled={cur === 0} aria-label="上一步">‹</button>
                <button type="button" className="btn btn--primary" onClick={() => go(cur + 1)} disabled={cur === N - 1} aria-label="下一步">›</button>
                <button type="button" className="btn btn--secondary" onClick={() => setCur(null)}>全盘</button>
                <button type="button" className="btn btn--secondary" onClick={() => setEditing(true)}>改日子</button>
              </div>
            </div>
          ) : (
          <div className="zw-form">
            {step && (
              <p className="zw-form__hint">
                改了日子会回到第一步。
                <button type="button" className="zw-link" onClick={() => setEditing(false)}>改好了,继续回放</button>
              </p>
            )}
            <label className="zw-f"><span>年</span>
              <select value={inp.gz} onChange={(e) => set({ gz: e.target.value })}>
                {JIAZI.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
            <label className="zw-f"><span>月</span>
              <select value={inp.month} onChange={(e) => set({ month: Number(e.target.value) })}>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
            <div className="zw-f zw-f--sw">
              <span id="zw-leap">闰月</span>
              <button type="button" role="switch" aria-checked={inp.leap} aria-labelledby="zw-leap"
                className={`switch switch--sm${inp.leap ? ' switch--on' : ''}`} onClick={() => set({ leap: !inp.leap })}>
                <span className="switch__knob" />
              </button>
            </div>
            <label className="zw-f"><span>日</span>
              <select value={inp.day} onChange={(e) => set({ day: Number(e.target.value) })}>
                {Array.from({ length: 30 }, (_, i) => <option key={i} value={i + 1}>{DAY_CN(i + 1)}</option>)}
              </select>
            </label>
            <label className="zw-f"><span>时</span>
              <select value={inp.hour} onChange={(e) => set({ hour: e.target.value })}>
                {ZHI.map((z, i) => <option key={z} value={z}>{HOUR_SPAN[i]}</option>)}
              </select>
            </label>
            <div className="zw-f">
              <span>性别</span>
              <div className="seg-control seg-control--sm" role="group" aria-label="性别">
                {['男', '女'].map((g) => (
                  <button key={g} type="button" aria-pressed={inp.gender === g}
                    className={`seg-btn${inp.gender === g ? ' seg-btn--active' : ''}`} onClick={() => set({ gender: g })}>{g}</button>
                ))}
              </div>
            </div>
          </div>
          )}
          <dl className="zw-sum">
            <div><dt>年</dt><dd>{inp.gz}年{yy}{inp.leap ? ` · 闰${inp.month}月按${res.month}月` : ''}</dd></div>
            {shown('ming') && <div><dt>命</dt><dd>{res.mingGong}宫{shown('shen') && <> · 身在{res.shenGong}</>}</dd></div>}
            {shown('ju') && <div><dt>局</dt><dd>{res.ju.name}({res.ju.nayin})</dd></div>}
            {shown('mingzhu') && <div><dt>主</dt><dd>命主{res.mingzhu}{shown('shenzhu') && <> · 身主{res.shenzhu}</>}</dd></div>}
          </dl>
        </div>
      </div>

      {KY_VAR && (
        <div className="zw-layers">
          <div className="zw-f zw-f--sw">
            <span id="zw-taben">魁钺从{KY_VAR.label}</span>
            <button type="button" role="switch" aria-checked={taben} aria-labelledby="zw-taben"
              className={`switch switch--sm${taben ? ' switch--on' : ''}`} onClick={() => setTaben(!taben)}>
              <span className="switch__knob" />
            </button>
          </div>
          <p className="zw-note">
            {taben
              ? <>天魁天钺{KY_VAR.defaultOn ? '默认' : '现'}按通行的{KY_VAR.label}歌诀{KY_TA}:{KY_VAR.what}。本书原句{KY_BOOK}照录在规则卡上,关掉开关即照本书安。</>
              : <>天魁天钺现照本书{KY_BOOK}。{KY_VAR.label}作{KY_TA},两说并存;打开开关即按{KY_VAR.label}安。</>}
          </p>
        </div>
      )}

      {selPal && (
        <section className="zw-detail" aria-live="polite">
          <h2 className="zw-h2">{selPal.gan}{selPal.zhi} · {selPal.name}{selPal.isShen ? '(身宫)' : ''}</h2>
          <p className="zw-note">这一宫的每颗星由哪条规则安来——点规则名,回放到那一步。</p>
          <ul className="zw-why">
            {[...selPal.stars].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]).map((s) => (
              <li key={s.name + s.rule}>
                <span className={`zw-star zw-star--${KIND_ORDER[s.kind]}`}>{s.name}{s.hua && <i className="zw-hua">{s.hua}</i>}</span>
                {s.rule === 'huoling-shi' && <button type="button" className="zw-link" onClick={() => goRule('huoling-qi')}>{BY_ID['huoling-qi'].name}</button>}
                <button type="button" className="zw-link" onClick={() => goRule(s.rule)}>{BY_ID[s.rule].name}</button>
                {s.hua && <button type="button" className="zw-link" onClick={() => goRule('sihua')}>生年四化 · 化{s.hua}</button>}
                {BY_ID[s.rule].source === '通行法' && <em className="zw-tx">通行法</em>}
                {res.steps.find((t) => t.ruleId === s.rule)?.variant && <em className="zw-var">{KY_VAR.label}</em>}
              </li>
            ))}
            <li><span className="zw-k">宫名 · 宫干</span>
              <button type="button" className="zw-link" onClick={() => goRule('gong12')}>{BY_ID.gong12.name}</button>
              <button type="button" className="zw-link" onClick={() => goRule('gonggan')}>{BY_ID.gonggan.name}</button></li>
            <li><span className="zw-k">{selPal.changsheng} · {selPal.boshi}</span>
              <button type="button" className="zw-link" onClick={() => goRule('changsheng')}>{BY_ID.changsheng.name}</button>
              <button type="button" className="zw-link" onClick={() => goRule('boshi')}>{BY_ID.boshi.name}</button></li>
            <li><span className="zw-k">大限 {selPal.daxian.from}–{selPal.daxian.to} 岁 · 小限 {selPal.xiaoxian} 岁起</span>
              <button type="button" className="zw-link" onClick={() => goRule('daxian')}>{BY_ID.daxian.name}</button>
              <button type="button" className="zw-link" onClick={() => goRule('daxian-sui')}>{BY_ID['daxian-sui'].name}</button>
              <button type="button" className="zw-link" onClick={() => goRule('xiaoxian')}>{BY_ID.xiaoxian.name}</button></li>
          </ul>
        </section>
      )}

      <details className="zw-solar">
        <summary>从公历换算</summary>
        <form onSubmit={convert} className="zw-solar__form">
          <label className="zw-f"><span>公历日期</span>
            <input type="date" min="1901-01-01" max="2099-12-31" value={solar.date} onChange={(e) => setSolar({ ...solar, date: e.target.value })} required />
          </label>
          <label className="zw-f"><span>时间(钟表时)</span>
            <input type="time" value={solar.time} onChange={(e) => setSolar({ ...solar, time: e.target.value })} required />
          </label>
          <div className="zw-f zw-f--sw">
            <span id="zw-nextday">23 点后算次日</span>
            <button type="button" role="switch" aria-checked={solar.nextDay} aria-labelledby="zw-nextday"
              className={`switch switch--sm${solar.nextDay ? ' switch--on' : ''}`} onClick={() => setSolar({ ...solar, nextDay: !solar.nextDay })}>
              <span className="switch__knob" />
            </button>
          </div>
          <button type="submit" className="btn btn--secondary" disabled={conv.busy}>{conv.busy ? '换算中…' : '换算并填入'}</button>
        </form>
        {conv.err && <p className="zw-err" role="alert">{conv.err}</p>}
        {conv.text && <p className="zw-note" aria-live="polite">已填入:{conv.text}</p>}
        <p className="zw-note">
          年以<strong>农历正月初一</strong>换年(不是立春);闰月照书按下一个月起。夜里 23 点到 24 点出生,日算当天还是次日,
          说法本不统一,这里给开关、不替你拍板。未按出生地经度校正钟表时间。
        </p>
      </details>

      <section className="zw-steps" aria-label="一步一步安">
        <h2 className="zw-h2">一步一步安</h2>
        <div className="zw-ctrl" role="group" aria-label="回放步骤" onKeyDown={onKey}>
          <button type="button" className="btn btn--secondary" onClick={() => go(0)}>从第一步</button>
          <button type="button" className="btn btn--secondary" onClick={() => go((cur ?? N) - 1)} disabled={cur === 0} aria-label="上一步">‹ 上一步</button>
          <button type="button" className="btn btn--primary" onClick={() => go((cur ?? -1) + 1)} disabled={cur === N - 1} aria-label="下一步">下一步 ›</button>
          <button type="button" className="btn btn--secondary" onClick={() => setCur(null)} disabled={cur == null}>看全盘</button>
          <input type="range" min="0" max={N - 1} value={upto} aria-label="跳到第几步" className="zw-range"
            onChange={(e) => setCur(Number(e.target.value))} />
          <span className="zw-count">{cur == null ? `全盘 · 共 ${N} 步` : `第 ${cur + 1} / ${N} 步`}</span>
        </div>

        {step && <StepCard step={step} taben={taben} innerRef={stepRef} />}

        <ol className="zw-list">
          {res.steps.map((s, i) => {
            const rule = BY_ID[s.ruleId]
            const tx = rule.source === '通行法'
            return (
              <li key={s.ruleId} className={`${i === cur ? 'is-cur' : ''}${tx ? ' is-tx' : ''}`}>
                <button type="button" onClick={() => { setCur(i); setTimeout(() => stepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 0) }}>
                  <b>{rule.name}</b><span>{s.result}</span>{tx && <em>通行法</em>}
                </button>
              </li>
            )
          })}
        </ol>
      </section>


      <section className="zw-notes">
        <h2 className="zw-h2">底本文字里没有的四步</h2>
        <p className="zw-note">
          下面四步在本站底本(维基文库录文)的文字里找不到现成的话,取通行安法,回放里标「底本未载 · 通行安法」,不当作书里写的。
          其中按局安紫微、安天府两步,原书另有图(起紫微诸局图、安天府图),录文是字符画,本站未收。
        </p>
        <ul className="zw-txlist">
          {RULES.filter((r) => r.source === '通行法').map((r) => (
            <li key={r.id}><button type="button" className="zw-link" onClick={() => goRule(r.id)}>{r.name}</button>:{r.what}。{r.note}</li>
          ))}
        </ul>
        <h2 className="zw-h2">照本书、与今人排法不同处</h2>
        <ul className="zw-txlist">
          {['kuiyue', 'sihua', 'changsheng', 'daxian'].map((id) => (
            <li key={id}><button type="button" className="zw-link" onClick={() => goRule(id)}>{BY_ID[id].name}</button>:{BY_ID[id].note}</li>
          ))}
        </ul>
        <h2 className="zw-h2">本页不排</h2>
        <ul className="zw-txlist">
          {table.notCovered.map((x) => <li key={x.name}><b>{x.name}</b>——{x.why}</li>)}
        </ul>
        <p className="zw-note">
          全部安法出自<Link to={`/mingli/${table.source.slug}/${CH}`}>卷二「安身命例」</Link>;安好之后各星「怎么看」,书里另有几十章,
          请去读书——本页只到安好为止。
        </p>
      </section>
    </div>
  )
}

function StepCard({ step, taben, innerRef }) {
  const rule = BY_ID[step.ruleId]
  const reading = readingOf(step, taben)
  const q = quoteOf(step)
  const hasQk = step.qk != null && !!rule.quotes?.[step.qk]
  const tx = rule.source === '通行法'
  return (
    <div className={`zw-card${tx ? ' is-tx' : ''}`} ref={innerRef} aria-live="polite">
      <p className="zw-card__tag">第 {rule.step} 步 · <span className={tx ? 'zw-tx' : step.variant ? 'zw-var' : 'zw-book'}>{tagOf(rule, hasQk, step)}</span></p>
      <h3 className="zw-card__name">{rule.name}</h3>
      <p className="zw-card__what">{rule.what}。</p>
      <p className="zw-card__res"><b>{step.result}</b><span>{step.basis}</span></p>
      {reading && <p className={`zw-card__reading${reading.on ? ' is-on' : ''}`}>{reading.text}</p>}
      {q ? (
        <blockquote className="zw-card__kw">
          「{q.kw}」
          <Link to={paraHref(q.p)} className="zw-card__src">卷二 · 安身命例 第 {q.p} 段 →</Link>
        </blockquote>
      ) : (
        <p className="zw-card__none">本站底本的文字里没有这一步的安法。</p>
      )}
      {rule.note && <p className="zw-card__note">{rule.note}</p>}
    </div>
  )
}
