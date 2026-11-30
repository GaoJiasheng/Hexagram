#!/usr/bin/env node
// 概念层 · 备料(docs/desk-reading-spec.md §6.5 第 1 步、§6.7)。
//   node scripts/desk/concepts-prep.mjs <批次> [--top 400]
//   批次:mingli · zhongyi · fo · xin(传习录、大学问)· lixue(近思录)· yijing · dao(参同契、悟真篇、黄庭经)
//        · 出典批次 tangshi songci yuanqu guwen ru fa bing zong(各取自己那组的书)   定义见 concepts-lib.mjs 的 BATCHES
//   数据取自书桌内容包(public/desk/v1,与站内 src/data/<组>/xiangzhu 同一份详注,章段坐标即闸认的坐标)。
// 产出 scripts/.desk-concepts/<批次>/:
//   terms.json          { batch, books, stats, terms:[{ k, total, byBook, samples:[{book,ch,seg,d,x}], first, peak }] }
//                       词 = 详注的 k;按出现次数降序取前 --top 个(默认 400)。
//                       samples 三到五条有代表性的注:先每本书各取一条(x 最长者优先、不同书优先),不够再从出现最多的书里补;
//                       first = 按成书先后(站内 timeline.json)最早出现的落点;peak = 出现最多的那本书、其中出现最多的章的第一处。
//   allusion-notes.json { batch, regex, count, notes:[{ book, ch, seg, k, d, x }] }   「讲出典的注」:x 命中 ALLUSION_RE(concepts-lib.mjs)
//   上一轮的 table / cards 输出不动(要重来先自己删目录)。
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, workDir, batchOf, chronological, walkSegs, ALLUSION_RE, getBook } from './concepts-lib.mjs'

const argv = process.argv.slice(2)
const key = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--top')
const top = Number(argv[argv.indexOf('--top') + 1]) || 400
if (!key) { console.error('用法: node scripts/desk/concepts-prep.mjs <批次> [--top 400]'); process.exit(2) }
const batch = batchOf(key)
const order = chronological(batch.books)

const byK = new Map()        // k → { total, byBook:{}, occ:[{book,ch,seg,d,x}] }
const allusions = []
const STRICT = /典出|语出|出自《|出于《|用[^，。；]{1,14}典/     // 窄口径(只数最明确的措辞),与 §6.7 表里的数字对照用
let strict = 0
let notesTotal = 0
for (const id of batch.books) {
  if (!getBook(id)) { console.error(`✗ ${id}:清单里没有这本书的内容包`); process.exit(2) }
  for (const s of walkSegs(id)) {
    for (const n of s.n) {
      if (!n || typeof n.k !== 'string') continue
      notesTotal++
      const e = byK.get(n.k) ?? { total: 0, byBook: {}, occ: [] }
      e.total++; e.byBook[id] = (e.byBook[id] || 0) + 1
      e.occ.push({ book: id, ch: s.ch, seg: s.seg, d: n.d || '', x: n.x || '' })
      byK.set(n.k, e)
      if (STRICT.test(n.x || '')) strict++
      if (ALLUSION_RE.test(n.x || '')) allusions.push({ book: id, ch: s.ch, seg: s.seg, k: n.k, d: n.d || '', x: n.x || '' })
    }
  }
}

const terms = [...byK.entries()].sort((a, b) => b[1].total - a[1].total || (a[0] < b[0] ? -1 : 1)).slice(0, top).map(([k, e]) => {
  // 样本:每本书取 x 最长的一条,按成书先后排;不足 3 条时从出现最多的书里补
  const per = order.filter((b) => e.byBook[b]).map((b) => e.occ.filter((o) => o.book === b).sort((p, q) => q.x.length - p.x.length)[0])
  const samples = per.slice(0, 5)
  if (samples.length < 3) {
    const topBook = Object.entries(e.byBook).sort((a, b) => b[1] - a[1])[0][0]
    for (const o of e.occ.filter((o) => o.book === topBook && !samples.includes(o)).sort((p, q) => q.x.length - p.x.length)) { if (samples.length >= 3) break; samples.push(o) }
  }
  const rank = (b) => order.indexOf(b)
  const firstOcc = [...e.occ].sort((a, b) => rank(a.book) - rank(b.book) || a.ch - b.ch || a.seg - b.seg)[0]
  const topBook = Object.entries(e.byBook).sort((a, b) => b[1] - a[1] || rank(a[0]) - rank(b[0]))[0]
  const inTop = e.occ.filter((o) => o.book === topBook[0])
  const chCount = {}
  for (const o of inTop) chCount[o.ch] = (chCount[o.ch] || 0) + 1
  const peakCh = Number(Object.entries(chCount).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0])
  const peakOcc = inTop.filter((o) => o.ch === peakCh).sort((a, b) => a.seg - b.seg)[0]
  return {
    k, total: e.total, byBook: e.byBook,
    samples: samples.map((o) => ({ book: o.book, ch: o.ch, seg: o.seg, d: o.d, x: o.x })),
    first: { book: firstOcc.book, ch: firstOcc.ch, seg: firstOcc.seg },
    peak: { book: topBook[0], n: topBook[1], ch: peakCh, seg: peakOcc.seg, nInCh: chCount[peakCh] },
  }
})

const dir = workDir(key)
fs.mkdirSync(dir, { recursive: true })
const stats = { notes: notesTotal, distinct: byK.size, ge20: [...byK.values()].filter((e) => e.total >= 20).length, ge30: [...byK.values()].filter((e) => e.total >= 30).length, allusionNotes: allusions.length, allusionStrict: strict, kept: terms.length }
fs.writeFileSync(path.join(dir, 'terms.json'), JSON.stringify({ batch: key, books: order, stats, terms }, null, 1) + '\n')
fs.writeFileSync(path.join(dir, 'allusion-notes.json'), JSON.stringify({ batch: key, regex: ALLUSION_RE.source, count: allusions.length, notes: allusions }, null, 1) + '\n')
console.log(`${key}(${order.length} 本:${order.join(' ')}):详注 ${stats.notes} 条 · 不同的词 ${stats.distinct} · ≥20 次 ${stats.ge20}(≥30 次 ${stats.ge30})· 讲出典的注 ${stats.allusionNotes}(窄口径 ${stats.allusionStrict})→ ${path.relative(ROOT, dir)}/terms.json(前 ${terms.length})、allusion-notes.json`)
console.log('  最高频:' + terms.slice(0, 12).map((t) => `${t.k} ${t.total}`).join(' · '))
