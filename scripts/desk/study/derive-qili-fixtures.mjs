// 观象 · 书桌:观数组第 5 批后半(命理探原起例演示、神峰通考驳论对照)的对拍夹具。
//   node scripts/desk/study/derive-qili-fixtures.mjs
// 写 apps/desk/DeskTests/Fixtures/qili-fixtures.json(幂等),Swift(DeskTests/QiliRulesTests)逐项比对 QiliRules:
//   · demos   《命理探原》起例门:书中每一例给的数与书里写出的结果(scripts/desk/mingli-qili.mjs 的 DEMOS,闸已照书重算过);
//   · texts   这些例与规则所在段的原文(Swift 回查 k);
//   · site    站内 src/features/shared/ganzhi/ 同名规则:monthGan(五虎遁)、hourGan(五鼠遁)十干 × 十二支全表;
//   · lunar   站内依赖 lunar-javascript 的八字(2020–2022 年逐 37 小时取样):胎元、胎息(= 推息)、命宫,
//             与书中「胎元月干前一位支前三位」「息取日干支所合」「心算命宫」三条对拍(lunar 不做中气换月,夹具只取节定的月)。
//   · voices  《神峰通考》几段带说话人的原文与机算的 says(Swift 的分声函数照它切段)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import lunar from 'lunar-javascript'
import { GAN, ZHI, monthGan, hourGan } from '../../../src/features/shared/ganzhi/index.js'
import { DEMOS } from '../mingli-qili.mjs'
import { deriveVoices } from '../mingli-bolun.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/qili-fixtures.json')
const toPack = (slug) => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/mingli/classics/${slug}.json`), 'utf8'))
  return { id: slug, chapters: d.chapters.map((c, i) => ({ no: i + 1, title: c.title, segs: c.paragraphs.map((p) => ({ o: p.original })) })) }
}
const ty = toPack('tanyuan'), sf = toPack('shenfeng')

const texts = {}
const put = (ch, seg) => { texts[`${ch}:${seg}`] = ty.chapters[ch - 1].segs[seg].o }
for (const d of DEMOS) {
  for (const r of d.rules) put(d.ch, r.seg)
  for (const e of d.exs) { put(d.ch, e.seg); if (e.yseg != null) put(d.ch, e.yseg) }
  if (d.xin) put(d.xin.ch, d.xin.seg)
}

const site = {
  monthGan: Object.fromEntries(GAN.map((g) => [g, ZHI.map((z) => monthGan(g, z))])),
  hourGan: Object.fromEntries(GAN.map((g) => [g, ZHI.map((z) => hourGan(g, z))])),
}

const lunarRows = []
const t0 = Date.UTC(2020, 0, 1, 0, 0, 0)
for (let t = t0; t < Date.UTC(2023, 0, 1); t += 37 * 3600 * 1000) {
  const d = new Date(t)
  const ec = lunar.Solar.fromYmdHms(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), 30, 0).getLunar().getEightChar()
  lunarRows.push({ year: ec.getYear(), month: ec.getMonth(), day: ec.getDay(), time: ec.getTime(), taiyuan: ec.getTaiYuan(), taixi: ec.getTaiXi(), minggong: ec.getMingGong() })
}

// 说话人:取几段有代表性的(整段张楠 / 段首旧说 / 补曰里套旧说引文 / 旧注收口在后引号 / 后人诗释)
const v = deriveVoices(sf)
const want = [[5, 0], [9, 0], [12, 1], [12, 2], [12, 4], [13, 34], [17, 8], [18, 11], [115, 2]]
const voices = want.map(([ch, seg]) => ({ ch, seg, o: sf.chapters[ch - 1].segs[seg].o, says: v.marks[ch]?.[seg]?.says || [] }))

const out = { demos: DEMOS, texts, site, lunar: lunarRows, voices }
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n')
console.log(`✓ ${path.relative(ROOT, OUT)}:起例 ${DEMOS.length} 种 ${DEMOS.reduce((a, d) => a + d.exs.length, 0)} 例 · 站内全表 2 张 · lunar 取样 ${lunarRows.length} · 说话人 ${voices.length} 段`)
