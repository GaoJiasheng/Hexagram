// 观象 · 书桌:紫微斗数「十二宫安星」的对拍夹具。
//   node scripts/desk/study/derive-ziwei-fixtures.mjs
// 直接 import 站内 src/features/shared/ziwei/anxing.js(唯一真源),按固定种子取约 600 例,
// 每例存输入与完整输出(宫位、宫干、星与四化、局、长生、博士、大小限、命主身主、步骤),
// 写进 apps/desk/DeskTests/Fixtures/ziwei-fixtures.json(幂等:同一份引擎跑两遍逐字相同)。
//
// 覆盖:60 年干支每年至少 10 例;12 月 × 12 时 × 男女 288 种组合都到;闰月(含闰十二月)约 1/12;
// 五局 × 30 日共 150 种「局-日」组合先贪心补齐,保证按局安紫微的每一格都有一例。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { anxing, GAN, ZHI } from '../../../src/features/shared/ziwei/anxing.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/ziwei-fixtures.json')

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
add({ yearGan: '甲', yearZhi: '子', month: 1, leap: false, day: 1, hour: '子', gender: '男' })
add({ yearGan: '癸', yearZhi: '亥', month: 1, leap: false, day: 1, hour: '丑', gender: '女' })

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
const cases = inputs.map((input) => {
  const r = anxing(input)
  return {
    input: r.input,
    month: r.month, shunNi: r.shunNi,
    mingGong: r.mingGong, shenGong: r.shenGong,
    ju: r.ju, ziwei: r.ziwei, tianfu: r.tianfu,
    sihua: r.sihua, mingzhu: r.mingzhu, shenzhu: r.shenzhu,
    palaces: r.palaces,
    steps: r.steps,
  }
})

const stat = (f) => { const m = {}; for (const c of cases) { const k = f(c); m[k] = (m[k] || 0) + 1 } return m }
const out = {
  _doc: '站内 src/features/shared/ziwei/anxing.js 的对拍夹具;由 scripts/desk/study/derive-ziwei-fixtures.mjs 生成,勿手改。规则表见 src/data/mingli/ziwei-anxing.json(step.ruleId / qk 对表)。',
  conventions: {
    zhi: '宫位一律以地支字记;palaces 按子丑寅…亥排列',
    hour: '输入时辰为地支字',
    month: 'input.month 为农历月(1–12),leap 为闰月;month(顶层)为闰月归月后实际所用之月',
    stars: '每宫 stars 按安星先后;kind ∈ 主星/辅星/煞/杂;hua ∈ 禄权科忌;rule 为安该星的规则 id',
    daxian: '{from,to} 虚岁',
    xiaoxian: '该宫小限的第一个岁数(1–12),此后每 12 年一轮',
  },
  coverage: { cases: cases.length, ju: stat((c) => c.ju.name), leap: cases.filter((c) => c.input.leap).length, gender: stat((c) => c.input.gender) },
  cases,
}
// 一例一行,文件小一半、diff 也好读
const { cases: cs, ...head } = out
const text = JSON.stringify(head, null, 1).replace(/\n}$/, ',\n "cases": [\n' + cs.map((c) => '  ' + JSON.stringify(c)).join(',\n') + '\n ]\n}\n')
JSON.parse(text)
fs.writeFileSync(OUT, text)
console.log(`✓ ${cases.length} 例 → ${path.relative(ROOT, OUT)}`, JSON.stringify(out.coverage))
