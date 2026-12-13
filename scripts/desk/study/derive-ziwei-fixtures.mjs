// 观象 · 书桌:紫微斗数「十二宫安星」的对拍夹具,与书桌 App 随包带的规则表。
//   node scripts/desk/study/derive-ziwei-fixtures.mjs
// 直接 import 站内 src/features/shared/ziwei/anxing.js(唯一真源),按固定种子取约 600 例,写两个文件(幂等:同一份引擎跑两遍逐字相同):
//   · apps/desk/DeskTests/Fixtures/ziwei-fixtures.json  Swift(DeskTests/ZiweiRulesTests)逐项对拍的夹具——
//       每例只存输入与结构结果(宫干、宫名、各宫星与四化、局、命身宫、长生、博士、大小限、命主身主、每步 ruleId · qk · 动到的宫),
//       步骤文字只在 textCases 几例里存(对白话一字不差);另带第 57 章规则落点所在段的原文(texts,回查分句)、
//       公历 → 农历的换算例(solar,lunar-javascript 算,Swift 以 Calendar(.chinese) 对)。
//   · apps/desk/Desk/Model/ziwei-anxing.json  站内规则表 src/data/mingli/ziwei-anxing.json 的逐字拷贝(书桌不读 src/,随 App 带;
//       夹具记它的 sha256,Swift 测试核两边一致——改了站内规则表忘了重跑本脚本,测试就红)。
//
// 覆盖:60 年干支每年至少 10 例;12 月 × 12 时 × 男女 288 种组合都到;闰月(含闰十二月)约 1/12;
// 五局 × 30 日共 150 种「局-日」组合先贪心补齐,保证按局安紫微的每一格都有一例。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { anxing, GAN, ZHI, starKind, CHANGSHENG, BOSHI, PALACE_NAMES } from '../../../src/features/shared/ziwei/anxing.js'
import { solarToZiweiInput } from '../../../src/features/shared/ziwei/lunar.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/ziwei-fixtures.json')
const TABLE_SRC = path.join(ROOT, 'src/data/mingli/ziwei-anxing.json')
const TABLE_OUT = path.join(ROOT, 'apps/desk/Desk/Model/ziwei-anxing.json')
const table = JSON.parse(fs.readFileSync(TABLE_SRC, 'utf8'))

// mulberry32:固定种子,结果可复现
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = rng(20261213)
const pick = (n) => Math.floor(rand() * n)

const key = (x) => `${x.yearGan}${x.yearZhi}|${x.month}|${x.leap ? 1 : 0}|${x.day}|${x.hour}|${x.gender}`
const chosen = new Map()
const add = (x) => { if (!chosen.has(key(x))) chosen.set(key(x), x) }
const randomInput = (y) => ({
  yearGan: GAN[y % 10], yearZhi: ZHI[y % 12],
  month: pick(12) + 1, leap: rand() < 1 / 12, day: pick(30) + 1, hour: ZHI[pick(12)], gender: rand() < 0.5 ? '男' : '女',
})

// ① 局 × 日 150 格贪心补齐:随机生成候选,命中尚缺的「局-日」就收
const needJuDay = new Set()
for (const n of [2, 3, 4, 5, 6]) for (let d = 1; d <= 30; d++) needJuDay.add(`${n}-${d}`)
for (let tries = 0; needJuDay.size && tries < 200000; tries++) {
  const x = randomInput(pick(60))
  const k = `${anxing(x).ju.n}-${x.day}`
  if (needJuDay.has(k)) { needJuDay.delete(k); add(x) }
}
if (needJuDay.size) throw new Error(`局-日未补齐:${[...needJuDay].join(' ')}`)

// ② 边界:每个时辰 × 月份的头尾、闰正月 / 闰十二月、初一 / 三十
const edges = [[1, false, 1], [1, true, 30], [12, false, 30], [12, true, 1], [6, true, 15]]
for (let y = 0; y < 60; y += 5) for (const [month, leap, day] of edges) {
  add({ yearGan: GAN[y % 10], yearZhi: ZHI[y % 12], month, leap, day, hour: ZHI[(y + day) % 12], gender: y % 2 ? '女' : '男' })
}
// ③ 书中自举之例
const BOOK_EG = [
  { yearGan: '甲', yearZhi: '子', month: 1, leap: false, day: 1, hour: '子', gender: '男' },
  { yearGan: '癸', yearZhi: '亥', month: 1, leap: false, day: 1, hour: '丑', gender: '女' },
]
for (const x of BOOK_EG) add(x)

// ④ 12 月 × 12 时 × 男女 288 种组合各至少一例(年、日、闰否随机)
for (let mo = 1; mo <= 12; mo++) for (const hour of ZHI) for (const gender of ['男', '女']) {
  if ([...chosen.values()].some((x) => x.month === mo && x.hour === hour && x.gender === gender)) continue
  add({ ...randomInput(pick(60)), month: mo, hour, gender })
}

// ⑤ 每年补到 10 例
for (let y = 0; y < 60; y++) {
  const have = () => [...chosen.values()].filter((x) => x.yearGan === GAN[y % 10] && x.yearZhi === ZHI[y % 12]).length
  while (have() < 10) add(randomInput(y))
}

const inputs = [...chosen.values()].sort((a, b) => key(a).localeCompare(key(b)))

// —— 压缩写法 ——
// 规则 id 在 ruleIds 里的下标记成一位 base-62(38 条够用),每例的步骤次序写成一串
const RULE_IDS = table.rules.map((r) => r.id)
const B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
if (RULE_IDS.length > B62.length) throw new Error('规则超过 62 条,改写法')
const starRule = {}
const starKinds = {}
const compact = (r) => {
  const P = r.palaces
  for (const p of P) for (const s of p.stars) {
    if (starRule[s.name] && starRule[s.name] !== s.rule) throw new Error(`${s.name} 由两条规则安:${starRule[s.name]} / ${s.rule}`)
    starRule[s.name] = s.rule
    starKinds[s.name] = s.kind
    if (s.name.length !== 2) throw new Error(`星名不是两字:${s.name}`)
    if (s.kind !== starKind(s.name)) throw new Error(`kind 不一致:${s.name}`)
  }
  for (const p of P) if (p.daxian.to !== p.daxian.from + 9) throw new Error('大限不是十年')
  const i = r.input
  return {
    in: [i.yearGan + i.yearZhi, i.month, i.leap, i.day, i.hour, i.gender],
    m: r.month, sn: r.shunNi,
    ming: r.mingGong, shen: r.shenGong,
    ju: [r.ju.n, r.ju.nayin, r.ju.name],
    zw: r.ziwei, tf: r.tianfu,
    hua: ['禄', '权', '科', '忌'].map((h) => r.sihua[h]).join(''),
    zhu: r.mingzhu + r.shenzhu,
    // 以下各项按子丑寅…亥排
    gan: P.map((p) => p.gan).join(''),
    name: P.map((p) => PALACE_NAMES.indexOf(p.name).toString(16)).join(''),
    flag: P.map((p) => (p.isMing ? 1 : 0) + (p.isShen ? 2 : 0)).join(''),
    stars: P.map((p) => p.stars.map((s) => s.name + (s.hua || '')).join(' ')).join('|'),
    cs: P.map((p) => CHANGSHENG.indexOf(p.changsheng).toString(16)).join(''),
    bs: P.map((p) => BOSHI.indexOf(p.boshi).toString(16)).join(''),
    dx: P.map((p) => p.daxian.from),
    xx: P.map((p) => p.xiaoxian),
    // 步骤:ruleId 下标串 · 各步 qk(无则 null)· 各步动到的宫(地支连写,步与步之间「|」)
    r: r.steps.map((s) => B62[RULE_IDS.indexOf(s.ruleId)]).join(''),
    qk: r.steps.map((s) => s.qk ?? null),
    t: r.steps.map((s) => s.touched.join('')).join('|'),
  }
}
const cases = inputs.map((input) => compact(anxing(input)))

// 异文读法(规则表 variants,目前只魁钺「他本」):每个年干取头两例,传入该读法再算一遍,逐项照 cases 的写法存,
// 另记 v = 「规则 id:读法 id」与魁钺那一步的文字 kt = [result, basis]。默认读法的 cases 不受影响。
const variantCases = []
for (const r of table.rules) for (const v of r.variants || []) {
  for (const g of GAN) {
    for (const input of inputs.filter((x) => x.yearGan === g).slice(0, 2)) {
      const res = anxing(input, { variants: { [r.id]: v } })
      const st = res.steps.find((s) => s.ruleId === r.id)
      variantCases.push({ v: `${r.id}:${v.id}`, kt: [st.result, st.basis], vs: st.variant ?? null, ...compact(res) })
    }
  }
}
for (const c of cases) for (const ch of c.r) if (B62.indexOf(ch) < 0 || B62.indexOf(ch) >= RULE_IDS.length) throw new Error('ruleId 不在表里')

// 步骤文字:书中两例 + 每局一例补数为奇 / 偶 / 不补 + 闰月 + 男女各一,一字不差地对白话
const textPick = []
const wantText = (pred) => { const x = inputs.find((i) => pred(i, anxing(i)) && !textPick.includes(i)); if (x) textPick.push(x) }
for (const eg of BOOK_EG) wantText((i) => key(i) === key(eg))
for (const n of [2, 3, 4, 5, 6]) for (const par of [0, 1, 2]) {
  wantText((i, r) => r.ju.n === n && (() => { let k = 0; while ((i.day + k) % n) k++; return par === 0 ? k === 0 : k > 0 && k % 2 === par % 2 })())
}
wantText((i) => i.leap && i.month === 12)
wantText((i) => i.leap && i.gender === '女')
const textCases = textPick.map((i) => {
  const r = anxing(i)
  return { in: [i.yearGan + i.yearZhi, i.month, i.leap, i.day, i.hour, i.gender], steps: r.steps.map((s) => [s.result, s.basis]) }
})

// 规则落点所在段的原文(第 57 章,段号 p 从 1 起;书桌内容包里是 segs[p - 1])
const book = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/mingli/classics/${table.source.slug}.json`), 'utf8'))
const chap = book.chapters.find((c) => c.no === table.source.ch)
const ps = new Set()
for (const r of table.rules) {
  if (r.p != null) ps.add(r.p)
  for (const q of Object.values(r.quotes || {})) ps.add(q.p)
}
const texts = {}
for (const p of [...ps].sort((a, b) => a - b)) texts[p] = chap.paragraphs[p - 1].original

// 公历 → 农历(lunar-javascript,与站内换算同一份):边界日 + 随机日,23 点两种口径
const solarIn = [
  [1984, 2, 2, 12], [1984, 2, 1, 23], [2024, 2, 10, 0], [2024, 2, 9, 23], [2023, 3, 22, 10], [2023, 3, 21, 23],
  [2023, 4, 19, 23], [2023, 4, 20, 1], [2020, 5, 23, 8], [2020, 6, 20, 23], [2001, 1, 24, 5], [2033, 12, 22, 16],
  [2000, 1, 1, 0], [1999, 12, 31, 23], [1966, 4, 21, 6], [1955, 4, 22, 22], [2012, 1, 23, 23], [2061, 6, 20, 3],
]
const srand = rng(57)
while (solarIn.length < 80) {
  const y = 1901 + Math.floor(srand() * 199), m = 1 + Math.floor(srand() * 12), d = 1 + Math.floor(srand() * 28), h = Math.floor(srand() * 24)
  solarIn.push([y, m, d, h])
}
const solar = []
for (const [year, month, day, hour] of solarIn) {
  for (const late of hour === 23 ? [true, false] : [true]) {
    const x = await solarToZiweiInput({ year, month, day, hour }, { lateZiNextDay: late })
    solar.push({ ymdh: [year, month, day, hour], late, out: [x.yearGan + x.yearZhi, x.month, x.leap, x.day, x.hour] })
  }
}

const tableBytes = fs.readFileSync(TABLE_SRC)
fs.writeFileSync(TABLE_OUT, tableBytes)

const stat = (f) => { const m = {}; for (const c of cases) { const k = f(c); m[k] = (m[k] || 0) + 1 } return m }
const out = {
  _doc: '站内 src/features/shared/ziwei/anxing.js 的对拍夹具;由 scripts/desk/study/derive-ziwei-fixtures.mjs 生成,勿手改。规则表见 src/data/mingli/ziwei-anxing.json(书桌随包带一份逐字拷贝 Desk/Model/ziwei-anxing.json,sha256 见 tableSha256)。',
  conventions: {
    in: '[年干支, 农历月 1–12, 闰月, 日, 时辰地支, 性别]',
    m: '闰月归月后实际所用之月',
    ju: '[局数, 纳音, 局名]',
    hua: '禄权科忌四星连写',
    zhu: '命主 + 身主连写',
    palaces: 'gan / name / flag / stars / cs / bs / dx / xx 均按子丑寅…亥排列',
    name: '宫名在 palaceNames 的下标(十六进制一位)',
    flag: '1 = 命宫,2 = 身宫,3 = 命身同宫',
    stars: '一宫一段、宫与宫「|」隔开;一颗星一个词、词间空格;星名两字,后随一字四化(禄权科忌)即该星所化;按安星先后。星由哪条规则安见 starRule、类别见 starKind',
    cs: '长生十二神在 changsheng 的下标(十六进制一位)',
    bs: '博士十二神在 boshi 的下标(十六进制一位)',
    dx: '该宫大限起岁(虚岁,管十年)',
    xx: '该宫小限的第一个岁数(1–12),此后每 12 年一轮',
    r: '各步 ruleId 在 ruleIds 的下标,base-62 一位一步',
    qk: '各步原文分句键(规则表该条 quotes 的键),无则 null',
    t: '各步动到的宫(地支连写,步与步之间「|」;次序照引擎)',
    textCases: '几例的步骤文字 [result, basis],白话一字不差',
    texts: '第 57 章规则落点所在段的原文,键为段号 p(从 1 起)',
    solar: 'ymdh 公历年月日时(钟表时);late = 23 点后算次日;out = [年干支, 月, 闰, 日, 时辰]',
    variantCases: '传入异文读法(v = 规则 id:读法 id)后的结果,写法同 cases;kt = 该规则那一步的 [result, basis];vs = 该步记下的 variant(同本书的年干为 null)',
  },
  coverage: { cases: cases.length, ju: stat((c) => c.ju[2]), leap: cases.filter((c) => c.in[2]).length, gender: stat((c) => c.in[5]), textCases: textCases.length, solar: solar.length, variantCases: variantCases.length },
  tableSha256: crypto.createHash('sha256').update(tableBytes).digest('hex'),
  ruleIds: RULE_IDS,
  palaceNames: PALACE_NAMES,
  changsheng: CHANGSHENG,
  boshi: BOSHI,
  starRule: Object.fromEntries(Object.entries(starRule).sort()),
  starKind: Object.fromEntries(Object.entries(starKinds).sort()),
  texts,
  solar,
  textCases,
  cases,
  variantCases,
}
// 一例一行,diff 也好读
const { cases: cs, textCases: tc, solar: so, variantCases: vc, ...head } = out
const lines = (arr) => arr.map((c) => '  ' + JSON.stringify(c)).join(',\n')
const text = JSON.stringify(head, null, 1).replace(/\n}$/, ',\n "solar": [\n' + lines(so) + '\n ],\n "textCases": [\n' + lines(tc) + '\n ],\n "cases": [\n' + lines(cs) + '\n ],\n "variantCases": [\n' + lines(vc) + '\n ]\n}\n')
JSON.parse(text)
fs.writeFileSync(OUT, text)
console.log(`✓ ${cases.length} 例 → ${path.relative(ROOT, OUT)}(${(Buffer.byteLength(text) / 1024).toFixed(0)} KB)`, JSON.stringify(out.coverage))
console.log(`✓ 规则表拷贝 → ${path.relative(ROOT, TABLE_OUT)}`)
