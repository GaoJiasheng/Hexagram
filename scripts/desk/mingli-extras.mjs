// 观象 · 书桌 —— 观数组的两样机算产物(docs/desk-mingli-interactive-design.md §3 第 5、6 条;格式 docs/desk-reading-spec.md §6.9)。
//   walk:   命例走读。站内 src/data/mingli/cases/<书>.json(网站命例走读的数据,引文 check-data 已过闸)→ 书桌坐标:
//           { ch, seg(命例四柱那一段), id, title, concept, why, steps: [{ focus, quote, seg(这句原话在哪一段), say } | { quote, seg, record: true }] }
//           build-base 写 scripts/.cache/desk-base/<书>.walk.json,build-study 并进读法包的 walk 根键(机算,真源里不许写)。
//   tiaohou:调候矩阵。站内 src/data/mingli/matrix/qiongtong.json(十干 × 十二月,每格挂原文子串)→ 组包 mingli.base.json 的 tiaohou 键:
//           { book: 'qiongtong', cells: [{ gan, zhi, month, yong, quote, at: {book, ch, seg, k}, sec, gist, unsure?, shared? }] }
//           命例盘三派镜头的「调候」一格查这一格;第四批穷通矩阵重做也读它。
// 两样都只搬站内已过闸的数据、换成书桌落点;闸(checkWalk / checkTiaohou)对着书桌内容包再回查一遍。
import { GAN, ZHI, isValidGanZhi } from '../../src/features/shared/ganzhi/index.js'

const len = (s) => [...String(s)].length
const MONTHS = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
/** 正月 → 寅 …… 十二月 → 丑。 */
export const monthZhi = (m) => { const i = MONTHS.indexOf(m); return i < 0 ? null : ZHI[(i + 2) % 12] }
/** 断语用字(同站内 mingli-cases 的 VERDICT_RE):我方的「人话」里不许有。 */
const VERDICT_RE = /[吉凶贵贱富贫寿夭祸福]/
const segText = (pack, ch, seg) => {
  const c = (pack?.chapters || []).find((x) => x.no === ch)
  const s = c?.segs?.[seg]
  return typeof s?.o === 'string' ? s.o : null
}

// —— 命例走读 ——

/** 站内走读数据 → 书桌的 walk 条目。pillarsItems:这本书的四柱落点(derivePillars 的产出),用来确认命例段在。 */
export function deriveWalk(cases, pack) {
  const out = []
  for (const c of cases?.cases || []) {
    const steps = c.steps.map((s) => {
      // 原话按次序出在解说段(站内 commentPara);书桌段下标即站内段下标(核心包逐段照搬站内原文)
      const st = { quote: s.quote, seg: c.commentPara }
      if (s.kind === 'record') return { ...st, record: true }
      return { focus: s.focus, ...st, say: s.say }
    })
    out.push({ ch: c.ch, seg: c.para, id: c.id, title: c.title, concept: c.concept, why: c.why, steps })
  }
  return out
}

/**
 * walk 的闸。pack:这本书的书桌核心包;pillars:读法包里的四柱落点。
 * 核:命例段确有一处 kind=case 的四柱;每步原话是所指那一段的原文子串、同一段里次序不乱;focus 是这一盘里的干支单字;
 * 人话 ≤ 64 字、无断语用字;record 步只许在最后、不带 focus / say。
 */
export function checkWalk(walk, pack, pillars) {
  const errs = []
  if (!Array.isArray(walk)) return ['walk 须是数组']
  const ids = new Set()
  walk.forEach((w, i) => {
    const tag = `walk[${i}]${w?.id ? `(${w.id})` : ''}`
    if (!w || typeof w !== 'object') { errs.push(`${tag}:须是对象`); return }
    if (ids.has(w.id)) errs.push(`${tag}:id 重复`)
    ids.add(w.id)
    for (const [f, max] of [['title', 8], ['concept', 6], ['why', 36]]) {
      if (typeof w[f] !== 'string' || !w[f]) errs.push(`${tag}:缺 ${f}`)
      else if (len(w[f]) > max) errs.push(`${tag}:${f} 超 ${max} 字`)
      else if (VERDICT_RE.test(w[f])) errs.push(`${tag}:${f} 含断语用字`)
    }
    const p = (pillars || []).find((x) => x.ch === w.ch && x.seg === w.seg && x.kind === 'case')
    if (!p) { errs.push(`${tag}:第 ${w.ch} 章第 ${w.seg} 段没有命例四柱(读法包 pillars 里找不到 kind=case 的这一处)`); return }
    const chars = new Set(p.pillars.join(''))
    if (!Array.isArray(w.steps) || w.steps.length < 3 || w.steps.length > 6) { errs.push(`${tag}:steps 须 3–6 步`); return }
    const cursor = new Map()
    w.steps.forEach((s, j) => {
      const st = `${tag}.steps[${j}]`
      const text = segText(pack, w.ch, s.seg)
      if (text == null) { errs.push(`${st}:第 ${w.ch} 章没有第 ${s.seg} 段`); return }
      if (s.seg <= w.seg) errs.push(`${st}:原话须在命例段之后`)
      if (typeof s.quote !== 'string' || len(s.quote) < 4 || len(s.quote) > 40) errs.push(`${st}:quote 须 4–40 字`)
      else {
        const at = text.indexOf(s.quote, cursor.get(s.seg) || 0)
        if (at < 0) errs.push(`${st}:「${s.quote}」不是第 ${s.seg} 段原文的子串,或次序不对`)
        else cursor.set(s.seg, at + s.quote.length)
      }
      if (s.record) {
        if (j !== w.steps.length - 1) errs.push(`${st}:record 只许放在最后一步`)
        if (s.focus !== undefined || s.say !== undefined) errs.push(`${st}:record 步不带 focus / say`)
        return
      }
      if (!Array.isArray(s.focus) || s.focus.length < 1 || s.focus.length > 4) errs.push(`${st}:focus 须 1–4 个字`)
      else for (const c of s.focus) {
        if (!(GAN.includes(c) || ZHI.includes(c)) || len(c) !== 1) errs.push(`${st}:focus「${c}」不是干支单字`)
        else if (!chars.has(c)) errs.push(`${st}:focus「${c}」不在四柱 ${p.pillars.join(' ')} 里`)
      }
      if (typeof s.say !== 'string' || !s.say) errs.push(`${st}:缺 say`)
      else if (len(s.say) > 64) errs.push(`${st}:say 超 64 字`)
      else if (VERDICT_RE.test(s.say)) errs.push(`${st}:say 含断语用字`)
    })
    if (w.steps.filter((s) => !s.record).length < 3) errs.push(`${tag}:普通步骤不足 3 步`)
  })
  return errs
}

// —— 调候矩阵 ——

/** 站内调候矩阵 → 组包的 tiaohou。穷通宝鉴书桌章号 = 天干序 + 2(第 1 章是总论;与站内一致)。 */
export function deriveTiaohou(matrix) {
  const cells = (matrix?.cells || []).map((c) => {
    const ch = GAN.indexOf(c.gan) + 2
    const out = { gan: c.gan, zhi: monthZhi(c.month), month: c.month, yong: c.yong, quote: c.quote,
      at: { book: 'qiongtong', ch, seg: c.quotePara, k: c.quote }, sec: c.para, gist: c.gist }
    if (c.unsure) out.unsure = c.unsure
    if (c.shared) out.shared = c.shared
    return out
  })
  return { book: 'qiongtong', cells }
}

/** tiaohou 的闸:120 格齐、不重;用神是天干;原文落点与 k 回查;sec 段在;我方的 gist / unsure 无断语用字。books:取书函数。 */
export function checkTiaohou(t, { books }) {
  const errs = []
  if (!t || !Array.isArray(t.cells)) return ['tiaohou.cells 须是数组']
  const pack = books(t.book || 'qiongtong')
  if (!pack) return [`tiaohou:清单里没有《${t.book}》`]
  const seen = new Set()
  t.cells.forEach((c, i) => {
    const tag = `tiaohou.cells[${i}](${c?.gan}${c?.month})`
    const key = `${c.gan}|${c.zhi}`
    if (seen.has(key)) errs.push(`${tag}:重复`)
    seen.add(key)
    if (!GAN.includes(c.gan)) errs.push(`${tag}:gan 不是天干`)
    if (monthZhi(c.month) !== c.zhi) errs.push(`${tag}:month 与 zhi 对不上`)
    if (!Array.isArray(c.yong) || !c.yong.length || !c.yong.every((g) => GAN.includes(g))) errs.push(`${tag}:yong 须是天干数组`)
    const text = segText(pack, c.at?.ch, c.at?.seg)
    if (text == null) errs.push(`${tag}:落点 第 ${c.at?.ch} 章第 ${c.at?.seg} 段不在`)
    else if (!c.at.k || !text.includes(c.at.k) || c.at.k !== c.quote) errs.push(`${tag}:「${c.quote}」不是落点原文的子串`)
    if (segText(pack, c.at?.ch, c.sec) == null) errs.push(`${tag}:sec 段不在`)
    for (const f of ['gist', 'unsure']) if (c[f] != null && (typeof c[f] !== 'string' || /[吉凶]|主贵|主贱|必发/.test(c[f]))) errs.push(`${tag}:${f} 不是字符串或含断语用字`)
  })
  if (seen.size !== 120) errs.push(`tiaohou:${seen.size} 格,应为 120`)
  return errs
}

export { isValidGanZhi }
