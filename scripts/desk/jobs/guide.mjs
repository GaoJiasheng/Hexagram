#!/usr/bin/env node
// 命例一步步拆(2026-12-28):备料 → 起草 → 复核 → 入库。规格 docs/desk-reading-spec.md §6.15。
//   node scripts/desk/jobs/guide.mjs prep            → scripts/.desk-jobs/guide/in/NNN.txt + NNN.ids.json
//   node scripts/desk/jobs/guide.mjs check NNN [out|rev|fin]
//   node scripts/desk/jobs/guide.mjs apply [--write]  rev/ → scripts/authored/desk-guide/<书>.json(按 id 覆盖)
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj } from './jobs-lib.mjs'
import { casesOf, checkGuide, guideId, guideFile, loadGuide } from '../mingli-guide.mjs'
import * as G from '../../../src/features/shared/ganzhi/index.js'

const DIR = jobDir('guide')
const BOOKS = 'ditiansui zhenquan qiongtong yuanhai sanming shenfeng luoluzi tanyuan'.split(' ')
const MIN = 55, PER = 11, MAXC = 1500
const H = (s) => (String(s || '').match(/[\u4e00-\u9fff]/g) || []).length
const PUB = path.join(ROOT, 'public/desk/v1'), man = rj(path.join(PUB, 'manifest.json'))
const info = (id) => man.books.find((b) => b.id === id)
const C = {}
const book = (id) => (C[id] ||= { pack: rj(path.join(PUB, info(id).file)), study: rj(path.join(PUB, info(id).study.file)), title: info(id).title })
const names = new Set(Object.values(rj(path.join(ROOT, 'scripts/authored/desk-base/mingli.json')).concepts).map((c) => c.name))
const [cmd, a1, a2] = process.argv.slice(2)

/** 评语:四柱之后到同段下一例;那一段没有话的取后面至多两段(遇下一例止);还没有的(穷通)取前面三段。 */
function comment(cs, p, segs) {
  const t = segs[p.seg].o, at = t.indexOf(p.raw)
  const next = cs.filter((y) => y.ch === p.ch && y.seg === p.seg && y.nth > p.nth).map((y) => t.indexOf(y.raw, at + p.raw.length)).filter((i) => i > 0)
  const own = t.slice(at + p.raw.length, next.length ? Math.min(...next) : undefined)
  const day = (p.dayun?.length || 0) * 2
  const use = [p.seg]; let n = H(own) - (H(own) >= day ? day : 0)
  if (n < 4) for (let j = p.seg + 1; j <= p.seg + 2 && segs[j] && !cs.some((y) => y.ch === p.ch && y.seg === j); j++) { use.push(j); n += H(segs[j].o) }
  return { n, use }
}
if (cmd === 'prep') {
  const old = rj(path.join(ROOT, 'src/data/mingli/cases/ditiansui.json')).cases
  const shards = []; const stat = {}
  for (const id of BOOKS) {
    const { pack, study } = book(id), cs = casesOf(study.pillars)
    let cur = null
    for (const p of cs) {
      if (id === 'sanming' && p.ch >= 269 && p.ch <= 388) continue
      const ch = pack.chapters.find((c) => c.no === p.ch), { n, use } = comment(cs, p, ch.segs)
      if (n < MIN) continue
      if (!cur || cur.items.length >= PER || cur.n + n > MAXC) shards.push(cur = { book: id, n: 0, items: [] })
      cur.n += n; stat[id] = (stat[id] || 0) + 1
      cur.items.push({ p, ch, use, old: id === 'ditiansui' ? old.find((o) => o.ch === p.ch && o.para === p.seg) : null })
    }
  }
  fs.mkdirSync(path.join(DIR, 'in'), { recursive: true })
  for (const d of ['out', 'rev', 'fin', 'tmp']) fs.mkdirSync(path.join(DIR, d), { recursive: true })
  shards.forEach((s, i) => {
    const nn = String(i + 1).padStart(3, '0'), L = [`书:${s.book}《${book(s.book).title}》`]
    let ch = null
    for (const { p, ch: c, use, old: o } of s.items) {
      if (ch !== c.no) { ch = c.no; L.push(`\n########## 第 ${c.no} 章 ${c.title}`); const a = c.segs.slice(0, 3).filter((x) => H(x.o) > 6).map((x) => x.o).join(' / '); L.push('本章开头:' + a.slice(0, 260)) }
      const day = p.pillars[2][0]
      L.push(`\n=== ${guideId(s.book, p)}   ch ${p.ch} seg ${p.seg}   raw「${p.raw}」`)
      L.push('四柱 ' + p.pillars.map((z, k) => `${'年月日时'[k]}${z}(${k === 2 ? '日主' : G.shishen(day, z[0])}·${z[1]}藏${G.cangGan(z[1]).map((g) => g + G.shishen(day, g)).join('/')})`).join(' '))
      if (p.dayun?.length) L.push('大运 ' + p.dayun.join(' '))
      for (const j of [p.seg - 1, ...use].filter((j) => c.segs[j])) {
        // 很长的段(三命、渊海一段里几十例)只给这一例前后的一截,译文不给
        const o0 = c.segs[j].o, big = o0.length > 900, at = j === p.seg ? Math.max(0, o0.indexOf(p.raw)) : 0
        L.push(`[${j}]${j < p.seg ? '(上一段,供看上下文)' : ''}${big ? '(长段节录)' : ''} ` + (j < p.seg ? o0.slice(-300) : big ? o0.slice(Math.max(0, at - 220), at + 620) : o0) + (c.segs[j].t && j >= p.seg && !big ? `\n   译:${c.segs[j].t}` : ''))
      }
      if (o) L.push('已有五步(照用这些步,次序与字句不变,只补 ask;可把 title / why 照抄):' + JSON.stringify({ title: o.title, concept: o.concept, why: o.why, steps: o.steps.map((x) => (x.kind === 'record' ? { quote: x.quote, seg: o.commentPara, record: true } : { focus: x.focus, quote: x.quote, seg: o.commentPara, say: x.say })) }))
    }
    fs.writeFileSync(path.join(DIR, 'in', nn + '.txt'), L.join('\n') + '\n')
    wj(path.join(DIR, 'in', nn + '.ids.json'), { book: s.book, items: s.items.map(({ p }) => ({ id: guideId(s.book, p), ch: p.ch, seg: p.seg, raw: p.raw })) })
  })
  fs.writeFileSync(path.join(DIR, 'CONCEPTS.txt'), [...names].join(' ') + '\n')
  console.log(shards.length, '片', shards.reduce((a, s) => a + s.items.length, 0), '例', JSON.stringify(stat), '评语', shards.reduce((a, s) => a + s.n, 0), '字')
}
function load(nn, kind) {
  const ids = rj(path.join(DIR, 'in', nn + '.ids.json')), f = path.join(DIR, kind, nn + '.json')
  if (!fs.existsSync(f)) return { ids, errs: [`没有 ${kind}/${nn}.json`] }
  let r; try { r = rj(f) } catch (e) { return { ids, errs: ['不是合法 JSON:' + e.message] } }
  const errs = [], { pack, study } = book(ids.book)
  const items = (r.items || []).map((w) => { const t = ids.items.find((x) => x.id === w.id); if (!t) errs.push(`多出 ${w.id}`); return { ...w, ...(t || {}) } })
  for (const t of ids.items) { const a = items.some((x) => x.id === t.id), b = (r.skip || []).find((x) => x.id === t.id); if (!a && !b) errs.push(`漏了 ${t.id}`); if (a && b) errs.push(`${t.id} 又拆又跳过`); if (b && H(b.why) < 6) errs.push(`${t.id} skip 理由太短`) }
  errs.push(...checkGuide(items, pack, study.pillars, names, ids.book))
  return { ids, items, skip: r.skip || [], errs }
}
if (cmd === 'check') {
  const { errs, items, skip } = load(a1, a2 || 'out')
  if (errs.length) { console.log(errs.join('\n')); console.log(`✗ ${errs.length} 处`); process.exit(1) }
  console.log(`OK ${items.length} 例 · 跳过 ${skip.length}`)
}
if (cmd === 'apply') {
  const by = {}; let bad = 0, n = 0, q = 0
  for (const f of fs.readdirSync(path.join(DIR, 'in')).filter((x) => x.endsWith('.ids.json')).sort()) {
    const nn = f.slice(0, 3), r = load(nn, fs.existsSync(path.join(DIR, 'fin', nn + '.json')) ? 'fin' : 'rev')
    if (r.errs.length) { console.log(nn, r.errs.slice(0, 4).join(' | ')); bad++; if (!r.items) continue }
    const g = (by[r.ids.book] ||= loadGuide(r.ids.book) || { book: r.ids.book, v: 1, items: [], skip: {} })
    if (r.errs.length) continue
    for (const w of r.items) { const { id, ch, seg, raw, title, concept, why, ask, steps } = w; g.items = g.items.filter((x) => x.id !== id); g.items.push({ id, ch, seg, raw, title, ...(concept ? { concept } : {}), why, ask, steps }); delete g.skip[id]; n++; q += ask.length }
    for (const s of r.skip) { g.skip[s.id] = s.why; g.items = g.items.filter((x) => x.id !== s.id) }
  }
  for (const [id, g] of Object.entries(by)) {
    const ord = casesOf(book(id).study.pillars).map((p) => guideId(id, p))
    g.items.sort((a, b) => ord.indexOf(a.id) - ord.indexOf(b.id))
    console.log(id, g.items.length, '例 · 跳过', Object.keys(g.skip).length)
    if (process.argv.includes('--write')) {
      fs.mkdirSync(path.dirname(guideFile(id)), { recursive: true })
      fs.writeFileSync(guideFile(id), `{"book":"${id}","v":1,"items":[\n${g.items.map((x) => JSON.stringify(x)).join(',\n')}\n],"skip":${JSON.stringify(g.skip, null, 0)}}\n`)
    }
  }
  console.log(`入库 ${n} 例 · ${q} 问 · 坏片 ${bad}`)
}
