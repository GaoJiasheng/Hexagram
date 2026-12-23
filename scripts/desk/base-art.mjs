#!/usr/bin/env node
// 观象 · 书桌 —— 概念层各组「这门学问的来路」页的题图(规格 docs/desk-reading-spec.md §6.3 第 4 条)。
// 选图在 scripts/authored/desk-art/base.json(每图一键 base/<名>,各有 pick 下标);原图 scripts/.cache/desk-art/base/base-<名>-<pick>.png(1536×1024)。
//   node scripts/desk/base-art.mjs        # 把选定的各张导成 JPEG(长边 1536、质量 82,用 macOS 自带的 sips)→ scripts/.cache/desk-art/base-export/<名>.jpg
// build-desk-packs.mjs 再把它们按内容哈希拷进 public/desk/v1/(base-art.<名>.<10 位哈希>.jpg),清单里组包条目带 art: {file, bytes}。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const PICKS_FILE = path.join(ROOT, 'scripts/authored/desk-art/base.json')
export const SRC_DIR = path.join(ROOT, 'scripts/.cache/desk-art/base')
export const EXPORT_DIR = path.join(ROOT, 'scripts/.cache/desk-art/base-export')
/** 图的键(base/ 去掉后的名字)。 */
export const ART_KEYS = ['mingli', 'zhongyi', 'lixue', 'fo', 'yidan', 'diangu',
  'rujia', 'laozhuang', 'fajia', 'mojia', 'bingjia', 'zongheng', 'shici', 'wenti', 'chushi']
/** 组 → 图:心学借理学那张、周易与内丹(dao 组)共用一张;不在表里、只有典故的组(诗词曲、古文……)用 diangu。 */
export const GROUP_ART = { mingli: 'mingli', zhongyi: 'zhongyi', lixue: 'lixue', xin: 'lixue', fo: 'fo', yijing: 'yidan', dao: 'yidan',
  rujia: 'rujia', laozhuang: 'laozhuang', fajia: 'fajia', mojia: 'mojia', bingjia: 'bingjia', zongheng: 'zongheng', shici: 'shici', wenti: 'wenti', chushi: 'chushi' }

/** 这一组用哪张图(组包 pack 用来判「只有典故」);没有图返回 null。 */
export function artKeyFor(group, pack) {
  if (GROUP_ART[group]) return GROUP_ART[group]
  const hasAllusions = pack && pack.allusions && Object.keys(pack.allusions).length > 0
  const hasConcepts = pack && pack.concepts && Object.keys(pack.concepts).length > 0
  return hasAllusions && !hasConcepts ? 'diangu' : null
}

/** 导出后的文件(不管在不在)。 */
export const exportPath = (key) => path.join(EXPORT_DIR, `${key}.jpg`)

/** 选定的原图:{ key → png 路径 }(pick 没填的跳过)。 */
export function pickedSources(picks = JSON.parse(fs.readFileSync(PICKS_FILE, 'utf8'))) {
  const out = {}
  for (const k of ART_KEYS) {
    const p = picks[`base/${k}`]?.pick
    if (Number.isInteger(p)) out[k] = path.join(SRC_DIR, `base-${k}-${p}.png`)
  }
  return out
}

/** 导出:原图比导出物新(或导出物不在)才重导。返回 { done: [键], missing: [键] }。 */
export function exportBaseArt({ force = false } = {}) {
  fs.mkdirSync(EXPORT_DIR, { recursive: true })
  const done = [], missing = []
  for (const k of ART_KEYS) {
    const src = pickedSources()[k]
    if (!src || !fs.existsSync(src)) { missing.push(k); continue }
    const dest = exportPath(k)
    if (!force && fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs) { done.push(k); continue }
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', '1536', src, '--out', dest], { stdio: 'ignore' })
    done.push(k)
  }
  return { done, missing }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { done, missing } = exportBaseArt({ force: process.argv.includes('--force') })
  for (const k of done) console.log(`  ${k}  ${(fs.statSync(exportPath(k)).size / 1024).toFixed(0)} KB`)
  if (missing.length) { console.error(`✗ 缺原图或没选:${missing.join('、')}`); process.exit(1) }
  console.log(`✓ 来路页题图 ${done.length} 张 → ${path.relative(ROOT, EXPORT_DIR)}/`)
}
