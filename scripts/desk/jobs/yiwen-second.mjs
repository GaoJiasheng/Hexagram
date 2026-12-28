#!/usr/bin/env node
// 命理译文展开的第二遍核(2026-12-28):只挑错,交「原句 → 改句」补丁。
//   prep              两批展开过的段(译文取现行真源)→ scripts/.desk-jobs/yiwen-second/in/NNN.json
//   check NNN         代理自查 out/NNN.json
//   apply [--write]   落真源 + 生成物 + 白话引文的译文;之后跑 node scripts/desk/zen-align.mjs remap
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj } from './jobs-lib.mjs'
const DIR = jobDir('yiwen-second'), [cmd, a1] = process.argv.slice(2)
const AF = path.join(ROOT, 'scripts/authored/mingli-translations.json'), src = (d, b) => path.join(ROOT, 'src/data/mingli', d, b + '.json')
if (cmd === 'prep') {
  for (const d of ['in', 'out', 'tmp']) fs.mkdirSync(path.join(DIR, d), { recursive: true })
  const A = rj(AF), all = new Map()
  for (const j of ['yiwen-thick', 'yiwen-thick2']) for (const f of fs.readdirSync(path.join(jobDir(j), 'in')).filter((x) => /^\d{3}\.json$/.test(x)).sort()) {
    const rf = path.join(jobDir(j), 'rev', f); if (!fs.existsSync(rf)) continue
    const r = rj(rf).items
    for (const it of rj(path.join(jobDir(j), 'in', f)).items) { const x = r[it.id]; if (!x || x.keep) continue; const [b, ch, i] = it.id.split('.'); all.set(it.id, { id: it.id, chapter: it.chapter, s: it.s, t: A[b][ch][+i] }) }
  }
  const ord = [...all.values()].sort((x, y) => { const [a, b, c] = x.id.split('.'), [d, e, f] = y.id.split('.'); return a.localeCompare(d) || b - e || c - f })
  const sh = []; let cur
  for (const x of ord) { const n = x.t.length; if (!cur || cur.n + n > 5200) sh.push(cur = { n: 0, items: [] }); cur.n += n; cur.items.push(x) }
  sh.forEach((s, i) => wj(path.join(DIR, 'in', String(i + 1).padStart(3, '0') + '.json'), { items: s.items }))
  console.log(all.size, '段', sh.length, '片', ord.reduce((a, x) => a + x.t.length, 0), '字')
}
const H = (s) => (s.match(/[\u4e00-\u9fff]/g) || []).length
function load(nn) {
  const e = [], out = [], by = new Map(rj(path.join(DIR, 'in', nn + '.json')).items.map((x) => [x.id, { ...x, nt: x.t }])), f = path.join(DIR, 'out', nn + '.json')
  if (!fs.existsSync(f)) return { e: ['没有 out/' + nn + '.json'], out }
  let r; try { r = rj(f) } catch (x) { return { e: ['不是合法 JSON:' + x.message], out } }
  for (const p of r) {
    const x = by.get(p.id); if (!x) { e.push('没有这一段 ' + p.id); continue }
    if (!p.old || typeof p.new !== 'string' || p.old === p.new || H(p.why || '') < 6) { e.push(p.id + ' 缺字段或 why 太短'); continue }
    if (x.nt.split(p.old).length !== 2) { e.push(`${p.id} old 须在译文里正好出现一次:${p.old.slice(0, 24)}`); continue }
    const t = x.nt.replace(p.old, () => p.new)
    if (/[,;:!?()"“”‘’]|\n|\*\*/.test(p.new)) { e.push(p.id + ' new 有半角标点、弯引号或换行'); continue }
    if ((t.match(/「/g) || []).length !== (t.match(/」/g) || []).length || (t.match(/『/g) || []).length !== (t.match(/』/g) || []).length) { e.push(p.id + ' 改后引号不成对'); continue }
    if (H(t) > H(x.s.join('')) * 2.9) { e.push(p.id + ' 改后太长'); continue }
    x.nt = t; out.push(p)
  }
  return { e, out, items: [...by.values()].filter((x) => x.nt !== x.t) }
}
if (cmd === 'check') { const { e, out } = load(a1); console.log(e.length ? e.join('\n') + `\n✗ ${e.length} 处` : `OK ${out.length} 处`); process.exit(e.length ? 1 : 0) }
if (cmd === 'apply') {
  const files = new Map(), open = (f) => { if (!files.has(f)) { const raw = fs.readFileSync(f, 'utf8'); files.set(f, { raw, obj: JSON.parse(raw) }) } return files.get(f).obj }
  const A = open(AF), log = []; let n = 0, k = 0, q = 0
  for (const f of fs.readdirSync(path.join(DIR, 'out')).filter((x) => /^\d{3}\.json$/.test(x)).sort()) {
    const { e, out, items } = load(f.slice(0, 3)); if (e.length) { console.log(f, e.slice(0, 2).join(' | ')) } if (!items) continue
    k += out.length; for (const p of out) log.push(`${p.id}\n- ${p.old}\n+ ${p.new}\n  ${p.why}\n`)
    for (const x of items) {
      const [b, ch, i] = x.id.split('.'), p = open(src('classics', b)).chapters.find((c) => c.no === +ch).paragraphs[+i]
      if (p.translation !== x.t || A[b][ch][+i] !== x.t) { console.log('真源已变', x.id); continue }
      p.translation = A[b][ch][+i] = x.nt; n++
      const B = open(src('baihua', b)); for (const [c, d] of Object.entries(B)) if (c === ch || c.startsWith(ch + '-')) for (const z of d.blocks || []) if (z.type === 'quote' && z.translation === x.t) { z.translation = x.nt; q++ }
    }
  }
  fs.writeFileSync(path.join(DIR, 'log.txt'), log.join('\n'))
  if (process.argv.includes('--write')) for (const [f, x] of files) { const ind = /\n( +)["[{]/.exec(x.raw)?.[1].length || 0, s = JSON.stringify(x.obj, null, ind) + (x.raw.endsWith('\n') ? '\n' : ''); if (s !== x.raw) fs.writeFileSync(f, s) }
  console.log(`${k} 处 · ${n} 段 · 白话引文 ${q}`)
}
