#!/usr/bin/env node
// 名句集数据生成(§四)。用法: node scripts/build-mingju.mjs [--write]
//
// **不新写一个字**。料全部取自站内**已逐字校验过的引文**:
//   ① 《赛博·百家争鸣》每一 turn 的 cite.quote —— check-data 逐条校过是该章原文的精确子串,
//      而且它们是各家「最能立住自己那一说」的句子,本就是被挑过一轮的;
//   ② `concepts.json` 五个跨派概念聚类的 loci —— 同样经原文 grep 坐实。
// 凭记忆敲名句是这个站最不该犯的错(原文一律走管线),故宁可只收已验的。
//
// 生成逻辑在 scripts/lib/mingju-build.mjs;check-data 的 check-mingju 闸核库里的 mingju.json 与之逐字一致(防再漂)。
// 落 `src/data/mingju.json`。字段:
//   q 句子 · label 出处(人可读)· corpus/slug/ch 定位(页面据此链回原文)· from 来源辩题 id
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildMingju, serializeMingju } from './lib/mingju-build.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WRITE = process.argv.includes('--write')

const { items, bad } = buildMingju(ROOT)

const byCorpus = items.reduce((m, e) => ((m[e.corpus] = (m[e.corpus] || 0) + 1), m), {})
console.log(`名句 ${items.length} 条 · 剔除非子串 ${bad.length} 条`)
console.log('  按组:', Object.entries(byCorpus).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · '))
for (const e of bad.slice(0, 5)) console.warn(`  ✗ ${e.slug}#${e.ch}「${e.q.slice(0, 16)}」`)

if (WRITE) {
  const out = path.join(ROOT, 'src/data/mingju.json')
  fs.writeFileSync(out, serializeMingju(items))
  console.log(`已写入 ${path.relative(ROOT, out)}`)
} else {
  console.log('(加 --write 才落盘)')
}
