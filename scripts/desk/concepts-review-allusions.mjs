#!/usr/bin/env node
// 典故表的审订(机器能做的那一半;主会话 2026-12-01)。Codex 归并出的典故表 scripts/.desk-concepts/<组>/table.json 里,
// 出处那本书明明在书桌里、却因为 Codex 没给出原文短语(phrase)而被标成「站外」的很多(古文 365 条里一百来条)。
// 这类条目,引用处的 k 往往就是被引的原话(「孝子不匮，永锡尔类」)——拿它去出处那本书里搜(只比汉字,≥ 4 字;整句搜不到再按逗号拆开搜),
// 搜到就补上落点 at、改成站内。搜不到的照旧是站外(以后由 Codex 写典故卡)。只补落点,不改名字与归并。
//
//   node scripts/desk/concepts-review-allusions.mjs <组> [--dry]     # 头一次跑先把 table.json 另存为 table.codex.json
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, walkSegs } from './concepts-lib.mjs'

const group = process.argv.slice(2).find((a) => !a.startsWith('--'))
const DRY = process.argv.includes('--dry')
if (!group) { console.error('用法:node scripts/desk/concepts-review-allusions.mjs <组> [--dry]'); process.exit(2) }
const DIR = path.join(ROOT, 'scripts/.desk-concepts', group)
const RAW = path.join(DIR, 'table.codex.json'), OUT = path.join(DIR, 'table.json')
if (!fs.existsSync(RAW)) fs.copyFileSync(OUT, RAW)
const table = JSON.parse(fs.readFileSync(RAW, 'utf8'))
const han = (s) => [...String(s || '')].filter((c) => /\p{Script=Han}/u.test(c)).join('')

// 每本书:各段的汉字串 + 汉字下标 → 原文下标的映射(搜到后从原文切 k)
const cache = new Map()
function segsOf(book) {
  if (!cache.has(book)) {
    const out = []
    try {
      for (const s of walkSegs(book)) {
        const map = []; let h = ''
        ;[...s.o].forEach((c, i) => { if (/\p{Script=Han}/u.test(c)) { h += c; map.push(i) } })
        out.push({ ch: s.ch, seg: s.seg, o: [...s.o], h, map })
      }
    } catch { /* 这本书不在书桌的内容包里 */ }
    cache.set(book, out)
  }
  return cache.get(book)
}
function locate(book, phrase) {
  const p = han(phrase)
  if ([...p].length < 4) return null
  for (const s of segsOf(book)) {
    const i = s.h.indexOf(p)
    if (i < 0) continue
    const hs = [...s.h]            // 汉字串按码点
    const start = [...s.h.slice(0, i)].length, n = [...p].length
    const a = s.map[start], b = s.map[start + n - 1]
    if (a == null || b == null || hs.length < start + n) continue
    return { book, ch: s.ch, seg: s.seg, k: s.o.slice(a, b + 1).join('') }
  }
  return null
}

let fixed = 0, still = 0, already = 0
const samples = []
for (const a of table.allusions) {
  if (!a.offsite) { already++; continue }
  const books = a.deskBook || []
  if (!books.length) { still++; continue }
  const tries = []
  if (a.phrase) tries.push(a.phrase)
  for (const u of a.uses || []) if (u.k) { tries.push(u.k); for (const part of u.k.split(/[，。；、！？：]/)) tries.push(part) }
  let at = null
  outer: for (const t of tries) for (const b of books) { at = locate(b, t); if (at) break outer }
  if (at) {
    a.at = at; a.offsite = false; delete a.note; a.located = 'uses'
    fixed++; if (samples.length < 8) samples.push(`${a.name} → ${at.book} ${at.ch}/${at.seg}「${at.k}」`)
  } else still++
}
console.log(`${group}:典故 ${table.allusions.length} · 原已站内 ${already} · 这次补上落点 ${fixed} · 仍是站外 ${still}`)
for (const s of samples) console.log('  ', s)
if (!DRY) { fs.writeFileSync(OUT, JSON.stringify({ ...table, reviewed: '主会话审订(concepts-review-allusions.mjs:补站内落点)' }, null, 2) + '\n'); console.log('→', path.relative(ROOT, OUT)) }
