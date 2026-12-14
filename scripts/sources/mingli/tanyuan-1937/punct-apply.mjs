// 命理探原 1937 本补新式标点 · 合并:scratch/punct/out/uNN.json([{ch, seg, punctuated}])→ scripts/authored/mingli-punct.json 的 tanyuan
//   只收「去标点后与底本逐字相等」的段(punct-layer 同一不变式);不等的列出、不收。
//   node scripts/sources/mingli/tanyuan-1937/punct-apply.mjs <scratch 目录> [--write]
import fs from 'node:fs'
import path from 'node:path'
import { samePunctless } from '../../../lib/punct-layer.mjs'
const ROOT = new URL('../../../../', import.meta.url).pathname
const [dir, flag] = process.argv.slice(2)
const PF = path.join(ROOT, 'scripts/authored/mingli-punct.json')
const P = JSON.parse(fs.readFileSync(PF, 'utf8'))
const book = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/mingli/classics/tanyuan.json'), 'utf8'))
const t = (P.tanyuan ||= {})
let ok = 0, bad = 0, half = 0
for (const f of fs.readdirSync(path.join(dir, 'out')).filter((x) => x.endsWith('.json')).sort()) {
  let arr
  try { arr = JSON.parse(fs.readFileSync(path.join(dir, 'out', f), 'utf8')) } catch { console.log('✗', f, '不是合法 JSON'); continue }
  for (const r of arr) {
    const c = book.chapters.find((x) => x.no === r.ch)
    const orig = c?.paragraphs[r.seg]?.original
    if (!orig || !r.punctuated || !samePunctless(r.punctuated, orig)) { bad++; console.log('✗ 字不等', f, r.ch, r.seg); continue }
    if (/[,;:?!()"']/.test(r.punctuated)) { half++; console.log('✗ 半角', f, r.ch, r.seg); continue }
    const n = c.paragraphs.length
    t[r.ch] ||= Array(n).fill(null)
    while (t[r.ch].length < n) t[r.ch].push(null)
    t[r.ch][r.seg] = r.punctuated
    ok++
  }
}
console.log(`收 ${ok} 段 · 字不等 ${bad} · 半角 ${half}`)
if (flag === '--write') { fs.writeFileSync(PF, JSON.stringify(P, null, 2) + '\n'); console.log('已写', path.relative(ROOT, PF)) }
