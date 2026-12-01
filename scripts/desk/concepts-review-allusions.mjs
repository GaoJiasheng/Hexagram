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

// —— 另三条机器订正(出典层界面那一单走查数据后补,2026-12-01)——
// ① 出处书名归一:同一部书的几种叫法并成一种,列表里才不会分成两节
const WORK = { '易': '周易', '易传': '周易', '易经': '周易', '诗': '诗经', '书': '尚书', '老子': '道德经' }
// ② 用处的 k 太泛的剔掉:单个字、只是书名号里的一个书名(「《诗》」「《风》」)——否则一条很普通的注也会挂上典故
const tooGeneric = (k) => { const h = han(k); return [...h].length < 2 || /^《[^》]{1,3}》$/.test(String(k).trim()) }
let renamed = 0, dropUses = 0, dropAll = 0, kFilled = 0
for (const a of table.allusions) {
  if (WORK[a.work]) { a.from = String(a.from || '').replace('《' + a.work, '《' + WORK[a.work]); a.work = WORK[a.work]; renamed++ }
  const before = (a.uses || []).length
  a.uses = (a.uses || []).filter((u) => !tooGeneric(u.k))
  dropUses += before - a.uses.length
  // ③ 落点有了却没带 k:phrase 在那一段里找得到就补上(界面靠它加重那几个字)
  if (a.at && !a.at.k && a.phrase) { const got = locate(a.at.book, a.phrase); if (got && got.ch === a.at.ch && got.seg === a.at.seg) { a.at.k = got.k; kFilled++ } }
}
const kept = table.allusions.filter((a) => (a.uses || []).length > 0)
dropAll = table.allusions.length - kept.length
table.allusions = kept
console.log(`${group}:书名归一 ${renamed} · 剔掉太泛的用处 ${dropUses} 处(因此整条去掉 ${dropAll} 条)· 补落点的 k ${kFilled}`)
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
