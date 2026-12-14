// 命理探原 1937 本补标点后,把锚注 term / 详注 k / 白话引文 original 按「去标点后的位置」对回新原文(只换标点,不换字)。
//   node scripts/sources/mingli/tanyuan-1937/requote.mjs [--write]
import fs from 'node:fs'
import path from 'node:path'
import { core } from '../../../lib/punct-layer.mjs'
const ROOT = new URL('../../../../', import.meta.url).pathname
const W = process.argv.includes('--write')
const rj = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
const book = rj('src/data/mingli/classics/tanyuan.json')
const segs = (ch) => book.chapters.find((c) => c.no === Number(ch))?.paragraphs.map((p) => p.original) || []
function remap(orig, q) {
  if (orig.includes(q)) return q
  const chars = [...orig], idx = [], cs = []
  chars.forEach((c, i) => { if (core(c)) { cs.push(c); idx.push(i) } })
  const C = cs.join(''), cq = core(q)
  if (!cq) return null
  const at = C.indexOf(cq)
  if (at < 0) return null
  const s = idx[at], e = idx[at + [...cq].length - 1]
  return chars.slice(s, e + 1).join('')
}
const stat = { fixed: 0, miss: [] }
const fix = (where, orig, q, set) => {
  if (orig.includes(q)) return
  const r = remap(orig, q)
  if (r) { set(r); stat.fixed++ } else stat.miss.push(`${where}「${q.slice(0, 20)}」`)
}
// 锚注 / 详注:落在本段
const za = rj('src/data/mingli/zhushi-anchored/tanyuan.json')
for (const [ch, m] of Object.entries(za)) for (const [seg, arr] of Object.entries(m)) for (const a of arr) fix(`锚注 ${ch}/${seg}`, segs(ch)[seg] || '', a.term, (v) => { a.term = v })
const xz = rj('src/data/mingli/xiangzhu/tanyuan.json')
for (const [ch, m] of Object.entries(xz)) for (const [seg, arr] of Object.entries(m)) if (Array.isArray(arr)) for (const a of arr) fix(`详注 ${ch}/${seg}`, segs(ch)[seg] || '', a.k, (v) => { a.k = v })
// 白话:引文落在本章任一段
const bf = 'src/data/mingli/baihua/tanyuan.json'
const bh = rj(bf), chs = bh.chapters || bh
for (const [ch, c] of Object.entries(chs)) {
  const ss = segs(String(ch).split('-')[0])
  for (const b of c.blocks || []) if (b.type === 'quote' && b.original && !ss.some((s) => s.includes(b.original))) {
    let hit = null
    for (const s of ss) { hit = remap(s, b.original); if (hit) break }
    if (hit) { b.original = hit; stat.fixed++ } else stat.miss.push(`白话 #${ch}「${b.original.slice(0, 20)}」`)
  }
}
console.log('对回', stat.fixed, '· 对不上', stat.miss.length); stat.miss.forEach((m) => console.log('  ', m))
if (W) {
  const keep = (f, o) => { const raw = fs.readFileSync(path.join(ROOT, f), 'utf8'); const ind = /^\{\n( +)/.exec(raw)?.[1]?.length || 0; fs.writeFileSync(path.join(ROOT, f), JSON.stringify(o, null, ind || undefined) + (raw.endsWith('\n') ? '\n' : '')) }
  keep('src/data/mingli/zhushi-anchored/tanyuan.json', za); keep('src/data/mingli/xiangzhu/tanyuan.json', xz); keep(bf, bh)
  console.log('已写')
}
