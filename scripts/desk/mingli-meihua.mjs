// 观象 · 书桌 —— 观数组第 5 批:《梅花易数》起卦演算(docs/desk-mingli-interactive-design.md §5 梅花一行;格式 docs/desk-reading-spec.md §6.12)。
//   meihua:读法包新根键(机算 + 策展,真源里不许写)。书中占例凡给了起卦数的,一例一条:
//     [{ id, ch, seg, title, up: [part], down: [part], add?, extra?: [part], nk: { ben, bian?, hu }, yk?, ynote?, sums?: [k], say? }]
//       part = { t: 这一项是什么(「辰年」「西字」「老人属乾」), n: 数, k: 原文子串(写着这个数,或写着地支 / 卦,数由支序 / 先天卦数来) }
//       上卦之数 = Σup;下卦之数 = add ? Σup + Σdown(年月日加时)  : Σdown;动爻之数 = Σup + Σdown + Σextra
//       上下卦各「除八取余」(余 0 作 8,先天卦数 乾一兑二离三震四巽五坎六艮七坤八),动爻「除六取余」(余 0 作 6)
//       nk   原文里写本卦 / 变卦 / 互卦的那几个字(闸核算出来的卦名在里头);yk 原文写动爻的那几个字(闸核余数在里头)
//       ynote 原文动爻的写法与余数、所记变卦对不上时,照实交代(只说结构)
//       sums 原文写出的和(「共三十四数」),闸核其数在算出来的几个和之中
//   只排数与卦:体用只标「用 X 克 / 生 体」的关系,不写吉凶(站内 meihua.js 的 calcTiYong / paramDuan 断语文字不搬)。
import { HEX, nameOf } from './mingli-gua.mjs'
import { ZHI } from '../../src/features/shared/ganzhi/index.js'

export const XIANTIAN = ['乾', '兑', '离', '震', '巽', '坎', '艮', '坤']
const TRI_BIN = { 乾: '111', 兑: '110', 离: '101', 震: '100', 巽: '011', 坎: '010', 艮: '001', 坤: '000' }
const BIN_TRI = Object.fromEntries(Object.entries(TRI_BIN).map(([k, v]) => [v, k]))
const mod = (n, d) => { const r = n % d; return r === 0 ? d : r }

/** 一例 → 算出来的各数与卦(App 的 MeihuaRules 照同一口径现算,夹具对拍)。 */
export function compute(e) {
  const sum = (a) => (a || []).reduce((x, p) => x + p.n, 0)
  const upN = sum(e.up)
  const downN = e.add ? upN + sum(e.down) : sum(e.down)
  const yaoN = upN + sum(e.down) + sum(e.extra)
  const upper = XIANTIAN[mod(upN, 8) - 1], lower = XIANTIAN[mod(downN, 8) - 1], dong = mod(yaoN, 6)
  const ben = TRI_BIN[lower] + TRI_BIN[upper]
  const bian = [...ben].map((x, k) => (k + 1 === dong ? (x === '1' ? '0' : '1') : x)).join('')
  const hu = (b) => [BIN_TRI[b.slice(2, 5)], BIN_TRI[b.slice(1, 4)]]     // [上, 下]
  // 「乾坤无互,互其变卦」(《互卦起例》)
  const pure = ben === '111111' || ben === '000000'
  return { upN, downN, yaoN, upper, lower, dong, ben: nameOf(ben), bian: nameOf(bian), hu: hu(pure ? bian : ben), huFromBian: pure,
    ti: dong <= 3 ? upper : lower, yong: dong <= 3 ? lower : upper }
}

// ───────────────────────── 书中占例(策展;次序照书) ─────────────────────────
const P = (t, n, k) => ({ t, n, k })
const HEAD3 = [P('寅年', 3, '寅年三数'), P('十二月', 12, '十二与一'), P('初一日', 1, '十二与一')]
export const EXAMPLES = [
  { id: 'guanmei', ch: 29, seg: 0, title: '观梅占', up: [P('辰年', 5, '辰年五数'), P('十二月', 12, '十二月十二数'), P('十七日', 17, '十七日十七数')],
    down: [P('申时', 9, '加申时九数')], add: true, sums: ['共三十四数', '总得四十三数'], yk: '余一为动爻', nk: { ben: '泽火革', bian: '初爻变咸', hu: '互见乾巽' }, say: [1] },
  { id: 'mudan', ch: 30, seg: 0, title: '牡丹占', up: [P('巳年', 6, '巳年六数'), P('三月', 3, '三月三数'), P('十六日', 16, '十六日十六数')],
    down: [P('卯时', 4, '卯时四数')], add: true, sums: ['总得二十五数', '共得二十九数'], yk: '得五爻动', nk: { ben: '得天风姤', bian: '变鼎卦', hu: '互见重乾' }, say: [1] },
  { id: 'koumen', ch: 31, seg: 0, title: '邻夜扣门借物占', up: [P('一声', 1, '以一声属乾为上卦')], down: [P('五声', 5, '以五声属巽为下卦')],
    extra: [P('酉时', 10, '加酉时数')], sums: ['共得十六数'], yk: '第四爻变', nk: { ben: '得天风姤', bian: '第四爻变巽卦', hu: '互见重乾' }, say: [1] },
  { id: 'dongjing', ch: 32, seg: 0, title: '今日动静如何', up: [P('今 · 平声', 1, '「今」平声，一数'), P('日 · 入声', 4, '「日」入声，四数'), P('动 · 去声', 3, '「动」去声，三数')],
    down: [P('静 · 去声', 3, '「静」去声，三数'), P('如 · 平声', 1, '「如」平声，一数'), P('何 · 平声', 1, '「何」平声，一数')],
    sums: ['共八数', '共五数', '总为十三数'], yk: '余得一数', nk: { ben: '为地风升', bian: '变泰卦', hu: '互见震、兑' }, say: [1] },
  { id: 'xilin', ch: 33, seg: 0, title: '西林寺牌额占', up: [P('「西」字', 7, '西字七画')], down: [P('「林」字', 8, '林八画')],
    sums: ['总十五画'], yk: '余数得三', nk: { ben: '是山地剥卦', bian: '变艮', hu: '互见重坤' }, say: [1] },
  { id: 'xilin2', ch: 33, seg: 2, title: '西林寺牌额 · 添两勾', up: [P('「西」字 · 艮', 7, '合上艮')], down: [P('「林」字添两勾', 10, '则十画')],
    yk: '第五爻变', nk: { ben: '是为山泽损', bian: '动为中孚卦', hu: '互卦见坤、震' } },
  { id: 'laoren', ch: 34, seg: 0, title: '老人有忧色占', up: [P('老人 · 乾', 1, '以老人属乾为上卦')], down: [P('巽方', 5, '巽方为下卦')],
    extra: [P('卯时', 4, '加卯时四数')], sums: ['总十数'], yk: '除六得四为动爻', nk: { ben: '是天风姤', hu: '互卦又见重乾' }, say: [1] },
  { id: 'shaonian', ch: 35, seg: 0, title: '少年有喜色占', up: [P('少年 · 艮', 7, '以少年属艮为上卦')], down: [P('离方', 3, '离为下卦')],
    extra: [P('午时', 7, '加午时七')], sums: ['总十七数'], yk: '余五为动爻', nk: { ben: '得山火贲', bian: '卦则贲之家人', hu: '互见震、坎' } },
  { id: 'niu', ch: 36, seg: 0, title: '牛哀鸣占', up: [P('牛 · 坤', 8, '牛属坤，为上卦')], down: [P('坎方', 6, '坎方为下卦')],
    extra: [P('午时', 7, '加午时七')], sums: ['共二十一数'], yk: '三爻动', nk: { ben: '得地水师', bian: '卦则师变升', hu: '互坤、震' }, say: [1] },
  { id: 'ji', ch: 37, seg: 0, title: '鸡悲鸣占', up: [P('鸡 · 巽', 5, '鸡属巽，为上卦')], down: [P('乾方', 1, '乾方为下卦')],
    extra: [P('卯时', 4, '加卯时四数')], sums: ['总十数'], yk: '除六得四', nk: { ben: '得风天小畜', bian: '卦则小畜之乾', hu: '互见离、兑' }, say: [1] },
  { id: 'kuzhi', ch: 38, seg: 0, title: '枯枝坠地占', up: [P('槁木 · 离', 3, '槁木为离，作上卦')], down: [P('兑方', 2, '兑方为下卦')],
    extra: [P('辰时', 5, '加辰时五数')], sums: ['总十数'], yk: '去六余四', nk: { ben: '得火泽睽', bian: '变山泽损', hu: '互见坎、离' }, say: [1] },
  { id: 'wang', ch: 96, seg: 0, title: '起卦加数 · 王姓', up: [...HEAD3, P('王姓', 4, '加王姓四画')], down: [P('午时', 7, '又加午时，七数')], add: true,
    sums: ['得二十数', '总二十七数'], yk: '余三为初爻', ynote: '原文写「余三为初爻」；余数是三，所记变卦「震」也是丰卦第三爻变出来的', nk: { ben: '得丰变震', bian: '得丰变震', hu: '互见兑、巽' } },
  { id: 'tian', ch: 96, seg: 0, title: '起卦加数 · 田姓', up: [...HEAD3, P('田姓', 6, '田字六画')], down: [P('午时', 7, '又加午时，七数')], add: true,
    nk: { ben: '得水风井', bian: '变升', hu: '互见离、兑' } },
  { id: 'han', ch: 96, seg: 0, title: '起卦加数 · 韩姓', up: [...HEAD3, P('韩姓', 21, '二十一画')], down: [P('午时', 7, '又加午时，七数')], add: true,
    nk: { ben: '得益变中孚', bian: '得益变中孚', hu: '互见艮、坤' } },
]

export function deriveMeihua(pack, notes = []) {
  const out = []
  for (const e of EXAMPLES) {
    const errs = checkMeihua([e], pack)
    if (errs.length) { notes.push(...errs); continue }
    out.push(e)
  }
  return out
}

// ───────────────────────── 闸 ─────────────────────────
const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
export function cnum(n) {
  if (n <= 10) return CN[n]
  if (n < 20) return '十' + CN[n - 10]
  return CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '')
}
/** 「重乾」「乾巽」「震、兑」里的经卦字。 */
const trisIn = (s) => [...String(s)].filter((c) => TRI_BIN[c])
const segText = (pack, ch, seg) => (pack?.chapters || []).find((c) => c.no === ch)?.segs?.[seg]?.o ?? null

/** part.n 与 k 对得上:k 里写着这个数,或写着一个地支(支序 = n,子一 … 亥十二),或一个经卦(先天卦数 = n)。 */
function partOk(p) {
  const k = String(p.k)
  if (k.includes(cnum(p.n))) return true
  if ([...k].some((c) => ZHI.indexOf(c) + 1 === p.n)) return true
  if ([...k].some((c) => XIANTIAN.indexOf(c) + 1 === p.n)) return true
  return false
}

export function checkMeihua(list, pack) {
  const errs = []
  if (!Array.isArray(list)) return ['meihua 须是数组']
  const ids = new Set()
  list.forEach((e, i) => {
    const w = `meihua[${i}](${e?.id})`
    if (!e || typeof e !== 'object') { errs.push(`meihua[${i}]:须是对象`); return }
    for (const k of Object.keys(e)) if (!['id', 'ch', 'seg', 'title', 'up', 'down', 'add', 'extra', 'nk', 'yk', 'ynote', 'sums', 'say'].includes(k)) errs.push(`${w}:不认识的键「${k}」`)
    if (!e.id || ids.has(e.id)) errs.push(`${w}:id 须有且不重`)
    ids.add(e.id)
    const o = segText(pack, e.ch, e.seg)
    if (o == null) { errs.push(`${w}:第 ${e.ch} 章第 ${e.seg} 段不在`); return }
    if (typeof e.title !== 'string' || !e.title) errs.push(`${w}:缺 title`)
    for (const key of ['up', 'down', 'extra']) {
      const a = e[key]
      if (a == null && key === 'extra') continue
      if (!Array.isArray(a) || !a.length) { errs.push(`${w}:${key} 须是非空数组`); continue }
      for (const p of a) {
        if (!Number.isInteger(p.n) || p.n < 1 || !p.t) errs.push(`${w}:${key} 的一项须有 t 与正整数 n`)
        else if (!p.k || !o.includes(p.k)) errs.push(`${w}:「${p.k}」不是原文子串`)
        else if (!partOk(p)) errs.push(`${w}:「${p.k}」里看不出 ${p.t} 是 ${p.n}`)
      }
    }
    if (errs.length) return
    const r = compute(e)
    const hasName = (k, name) => typeof k === 'string' && o.includes(k) && (k.includes(name) || HEX.some((h) => h.name === name && k.includes(h.fullName)))
    if (!e.nk || !hasName(e.nk.ben, r.ben)) errs.push(`${w}:算出本卦「${r.ben}」,原文「${e.nk?.ben}」里没有`)
    if (e.nk?.bian != null && !hasName(e.nk.bian, r.bian)) errs.push(`${w}:算出变卦「${r.bian}」,原文「${e.nk.bian}」里没有`)
    if (e.nk?.hu != null) {
      const t = trisIn(e.nk.hu)
      const want = r.hu[0] === r.hu[1] ? [r.hu[0]] : r.hu
      if (!o.includes(e.nk.hu) || !(want.every((x) => t.includes(x)) && t.every((x) => want.includes(x)))) errs.push(`${w}:算出互卦「${r.hu.join('')}」,原文「${e.nk.hu}」对不上`)
    } else errs.push(`${w}:缺 nk.hu`)
    if (e.yk != null) {
      if (!o.includes(e.yk)) errs.push(`${w}:「${e.yk}」不是原文子串`)
      else {
        // 「余一为动爻」看余数;「第四爻变」「余三为初爻」另看写的是哪一爻
        const pm = /([初二三四五六上])爻/.exec(e.yk)
        const pos = pm ? { 初: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 上: 6 }[pm[1]] : null
        if ((!e.yk.includes(cnum(r.dong)) || (pos != null && pos !== r.dong)) && !e.ynote) errs.push(`${w}:算出第 ${r.dong} 爻动,原文「${e.yk}」对不上(须写 ynote 交代)`)
      }
    }
    if (e.ynote != null && (typeof e.ynote !== 'string' || /[吉凶]/.test(e.ynote))) errs.push(`${w}:ynote 须是一句结构说明`)
    for (const s of e.sums || []) {
      const nums = [r.upN, r.downN, r.yaoN, ...['down', 'extra'].map((k) => (e[k] || []).reduce((x, p) => x + p.n, 0))]
      if (!o.includes(s)) errs.push(`${w}:「${s}」不是原文子串`)
      else if (!nums.some((n) => s.includes(cnum(n)))) errs.push(`${w}:原文「${s}」的数不在算出来的 ${nums.join(' / ')} 里`)
    }
    for (const s of e.say || []) if (segText(pack, e.ch, s) == null || s <= e.seg) errs.push(`${w}:say 第 ${s} 段不在例后`)
  })
  return errs
}
