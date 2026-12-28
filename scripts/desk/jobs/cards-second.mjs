#!/usr/bin/env node
// 概念卡与学派源流短文的事实核(2026-12-28):只挑错,交「原句 → 改句」补丁。
//   prep · check NNN · apply [--write](改 scripts/authored/desk-base/<组>.json,之后跑 build-base 全部组)
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj } from './jobs-lib.mjs'
const DIR = jobDir('cards-second'), B = path.join(ROOT, 'scripts/authored/desk-base'), [cmd, a1] = process.argv.slice(2)
if (cmd === 'prep') {
  for (const d of ['in', 'out', 'tmp']) fs.mkdirSync(path.join(DIR, d), { recursive: true })
  const man = rj(path.join(ROOT, 'public/desk/v1/manifest.json')).books, P = {}, seg = (a) => (P[a.book] ||= rj(path.join(ROOT, 'public/desk/v1', man.find((b) => b.id === a.book).file))).chapters.find((c) => c.no === a.ch)?.segs?.[a.seg]
  const sh = []
  for (const f of fs.readdirSync(B).sort()) {
    const d = rj(path.join(B, f)); if (!d.concepts) continue
    const cs = Object.entries(d.concepts).map(([id, c]) => ({ card: id, name: c.name, brief: c.brief, body: c.body, rules: (c.rules || []).map((r) => { const s = r.at && seg(r.at); return { note: r.note, at: r.at && `${r.at.book} ${r.at.ch}.${r.at.seg}「${r.at.k || ''}」`, ...(s ? { 原文: s.o.slice(Math.max(0, s.o.indexOf(r.at.k || '') - 90), s.o.indexOf(r.at.k || '') + 160) } : {}) } }) }))
    cs.push({ card: '#history', name: '源流短文', brief: d.history.title, body: d.history.body })
    for (let i = 0; i < cs.length; i += 14) sh.push({ group: d.group, books: d.books, cards: cs.slice(i, i + 14) })
  }
  sh.forEach((s, i) => wj(path.join(DIR, 'in', String(i + 1).padStart(3, '0') + '.json'), s)); console.log(sh.length, '片', sh.reduce((a, s) => a + s.cards.length, 0), '张')
}
const data = {}, open = (g) => (data[g] ||= (() => { const f = path.join(B, g + '.json'), raw = fs.readFileSync(f, 'utf8'); return { f, raw, d: JSON.parse(raw) } })())
/** 卡里我方写的字:brief / body[] / rules[].note */
function spots(d, id) {
  const c = id === '#history' ? d.history : d.concepts[id]; if (!c) return null
  const o = []; if (c.brief) o.push([c, 'brief']); (c.body || []).forEach((_, i) => o.push([c.body, i])); (c.rules || []).forEach((r) => o.push([r, 'note'])); return o
}
function run(nn) {
  const g = rj(path.join(DIR, 'in', nn + '.json')).group, { d } = open(g), e = [], ok = [], f = path.join(DIR, 'out', nn + '.json')
  if (!fs.existsSync(f)) return { e: ['没有 out/' + nn + '.json'], ok }
  let r; try { r = rj(f) } catch (x) { return { e: ['不是合法 JSON:' + x.message], ok } }
  for (const p of r) {
    const s = spots(d, p.card); if (!s) { e.push('没有这张卡 ' + p.card); continue }
    if (!p.old || typeof p.new !== 'string' || p.old === p.new || (p.why || '').length < 6) { e.push(p.card + ' 缺字段'); continue }
    const hit = s.filter(([o, k]) => o[k].includes(p.old)); if (hit.length !== 1 || hit[0][0][hit[0][1]].split(p.old).length !== 2) { e.push(`${p.card} old 须在这张卡里正好出现一次:${p.old.slice(0, 24)}`); continue }
    if (/[,;:!?()"“”‘’]|\n|\*\*/.test(p.new)) { e.push(p.card + ' new 有半角标点、弯引号或换行'); continue }
    const [o, k] = hit[0], t = o[k].replace(p.old, () => p.new); if (!t.trim() || t.length > o[k].length + 60) { e.push(p.card + ' 改后太长或空了'); continue }
    o[k] = t; ok.push({ g, ...p })
  }
  return { e, ok }
}
if (cmd === 'check') { const { e, ok } = run(a1); console.log(e.length ? e.join('\n') + `\n✗ ${e.length} 处` : `OK ${ok.length} 处`); process.exit(e.length ? 1 : 0) }
if (cmd === 'apply') {
  const log = []; for (const f of fs.readdirSync(path.join(DIR, 'out')).filter((x) => /^\d{3}\.json$/.test(x)).sort()) { const { e, ok } = run(f.slice(0, 3)); if (e.length) console.log(f, e.slice(0, 2).join(' | ')); log.push(...ok) }
  fs.writeFileSync(path.join(DIR, 'log.txt'), log.map((p) => `${p.g} ${p.card}\n- ${p.old}\n+ ${p.new}\n  ${p.why}\n`).join('\n'))
  if (process.argv.includes('--write')) for (const x of Object.values(data)) { const ind = /\n( +)["[{]/.exec(x.raw)?.[1].length || 0, s = JSON.stringify(x.d, null, ind) + (x.raw.endsWith('\n') ? '\n' : ''); if (s !== x.raw) fs.writeFileSync(x.f, s) }
  console.log(log.length, '处')
}
