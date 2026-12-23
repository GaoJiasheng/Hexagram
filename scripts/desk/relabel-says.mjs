#!/usr/bin/env node
// 存量读法包的「问 / 答 / 言」小标按 say-note.mjs 重算一遍。--write 才落盘。
import fs from 'node:fs'
import path from 'node:path'
import { sayNotes } from '../lib/say-note.mjs'
const ROOT = path.resolve(import.meta.dirname, '../..'), write = process.argv.includes('--write')
const man = JSON.parse(fs.readFileSync(ROOT + '/public/desk/v1/manifest.json', 'utf8')).books
const dir = ROOT + '/scripts/authored/desk-study', n = {}, ex = {}
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  const raw = fs.readFileSync(path.join(dir, f), 'utf8'), d = JSON.parse(raw), b = man.find((x) => x.id === f.slice(0, -5))
  if (!b || !d.sets || !d.marks) continue
  const chs = new Map(JSON.parse(fs.readFileSync(ROOT + '/public/desk/v1/' + b.file, 'utf8')).chapters.map((c) => [c.no, c.segs.map((s) => s.o)]))
  let hit = 0
  for (const [key, set] of Object.entries(d.sets)) {
    if (!key.startsWith('person:')) continue
    for (const it of set.items || []) {
      if (!['问', '答', '言'].includes(it.note) || !it.at) continue
      const says = d.marks[it.at.ch]?.[it.at.seg]?.says
      const i = says?.findIndex((s) => s.k === it.at.k && 'person:' + s.who === key) ?? -1
      if (i < 0) continue
      const to = sayNotes(says, chs.get(it.at.ch)[it.at.seg])[i]
      if (to !== it.note) { const t = it.note + '→' + to; n[t] = (n[t] || 0) + 1; (ex[t] ||= []).push(`${f.slice(0, -5)} ${it.at.ch}.${it.at.seg} ${it.at.k} | ${chs.get(it.at.ch)[it.at.seg].slice(0, 90)}`); it.note = to; hit++ }
    }
  }
  if (write && hit) fs.writeFileSync(path.join(dir, f), JSON.stringify(d, null, raw.match(/^\{\n( +)/)?.[1].length ?? 0) + (raw.endsWith('\n') ? '\n' : ''))
}
console.log(write ? '已改' : '(dry)', n)
for (const [t, l] of Object.entries(ex)) { console.log(t); for (let i = 0; i < 7; i++) console.log('  ' + l[Math.floor(i * l.length / 7)]) }
