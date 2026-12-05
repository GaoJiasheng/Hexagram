// 观象 · 书桌:取格规则层(apps/desk/Desk/Model/MingliGeju.swift)的对拍夹具。
//   node scripts/desk/study/derive-geju-fixtures.mjs
// 直接 import 站内 src/features/shared/ganzhi/geju.js,十干 × 十二月令 × 月令藏干的全部透干组合逐一算出,
// 连同格名表、顺逆引文、说明表写进 apps/desk/DeskTests/Fixtures/geju-fixtures.json(幂等),Swift 逐项比对(GejuTests)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GAN, ZHI, cangGan } from '../../../src/features/shared/ganzhi/index.js'
import { determineGeju, SHUN_NI_QUOTE, GEJU_NOTES } from '../../../src/features/shared/ganzhi/geju.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/geju-fixtures.json')

const subsets = (xs) => xs.reduce((acc, x) => acc.concat(acc.map((s) => [...s, x])), [[]])
const cases = []
for (const d of GAN) for (const z of ZHI) for (const tou of subsets(cangGan(z))) {
  const r = determineGeju(d, z, tou)
  cases.push({
    dayGan: d, monthZhi: z, tou,
    cang: r.cang.map((c) => ({ gan: c.gan, role: c.role, shishen: c.shishen, tou: c.tou })),
    main: r.main.gan, reason: r.reason, jian: r.jian.map((c) => c.gan),
    ge: { name: r.geju.name, ch: r.geju.ch, use: r.geju.use }, kind: r.kind, zaqi: r.zaqi, lu: r.lu, yangren: r.yangren, notes: r.notes,
  })
}
const notes = Object.fromEntries(Object.entries(GEJU_NOTES).map(([k, n]) => [k, { say: n.say, quote: n.quote, ch: n.ch, title: n.title }]))
const out = { _doc: '站内 geju.js 全量结果;由 scripts/desk/study/derive-geju-fixtures.mjs 生成,勿手改', cases, shunNiQuote: SHUN_NI_QUOTE, notes }
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n')
console.log(`✓ ${cases.length} 例 → ${path.relative(ROOT, OUT)}`)
