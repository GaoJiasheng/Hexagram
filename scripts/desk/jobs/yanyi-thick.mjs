#!/usr/bin/env node
// 命理延伸加厚(2026-12-27 owner 定):三命 / 神峰 / 梅花 / 探原 / 紫微 / 增删 六本里不到 200 字的章延伸重写。
//   node scripts/desk/jobs/yanyi-thick.mjs prep
//   node scripts/desk/jobs/yanyi-thick.mjs find <词> [书]        给代理查:这个词在站内哪些书哪一章,带原句(写对照、核引文用)
//   node scripts/desk/jobs/yanyi-thick.mjs check NNN [out|rev]
//   node scripts/desk/jobs/yanyi-thick.mjs apply [--write]     rev/ → src/data/mingli/yanyi.json
// 交回 { items: { "<书>.<章>": { p:["第一段","第二段"] } | { keep:"理由" } } }
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj } from './jobs-lib.mjs'

const DIR = jobDir('yanyi-thick'), src = (...p) => path.join(ROOT, 'src/data', ...p)
const BOOKS = ['shenfeng', 'sanming', 'tanyuan', 'zengshan', 'meihua', 'ziwei']
const H = (s) => (String(s || '').match(/[\u4e00-\u9fff]/g) || []).length
const MAXC = 7000, PER = 9
const Y = () => rj(src('mingli/yanyi.json'))
const [cmd, ...rest] = process.argv.slice(2)
const all = (group) => { const out = []; for (const g of group ? [group] : fs.readdirSync(src())) { const d = src(g, 'classics'); if (fs.existsSync(d)) for (const f of fs.readdirSync(d).filter((f) => f.endsWith('.json'))) out.push([g, f.slice(0, -5), rj(path.join(d, f))]) } return out }
const titles = () => { const m = {}; for (const g of fs.readdirSync(src())) { const f = src(g, 'texts.json'); if (fs.existsSync(f)) for (const t of [rj(f)].flat().flatMap((x) => x.texts || x)) if (t?.slug) m[`${g}/${t.slug}`] = t.title } return m }

if (cmd === 'prep') {
  const y = Y(), t = titles(), shards = []
  for (const b of BOOKS) {
    let cur = null
    for (const c of rj(src('mingli/classics', b + '.json')).chapters) {
      if (b === 'sanming' && c.no >= 269 && c.no <= 388) continue
      const old = [y[b]?.[c.no] || []].flat(), n = c.paragraphs.reduce((a, p) => a + H(p.original), 0)
      if (n < 100 || old.reduce((a, s) => a + H(s), 0) >= 200) continue
      if (!cur || cur.items.length >= PER || cur.n + Math.min(n, 6000) > MAXC) shards.push(cur = { book: b, title: t['mingli/' + b], n: 0, items: [] })
      cur.n += Math.min(n, 6000)
      cur.items.push({ id: `${b}.${c.no}`, chapter: c.title, chars: n, old, text: c.paragraphs.map((p, i) => `[${i}] ${p.original}${p.translation ? '\n  译:' + p.translation : ''}`).join('\n') })
    }
  }
  fs.rmSync(path.join(DIR, 'in'), { recursive: true, force: true })
  shards.forEach((s, i) => wj(path.join(DIR, 'in', String(i + 1).padStart(3, '0') + '.json'), s))
  for (const d of ['out', 'rev']) fs.mkdirSync(path.join(DIR, d), { recursive: true })
  console.log(shards.length, '片', shards.reduce((a, s) => a + s.items.length, 0), '章')
}
if (cmd === 'find') {
  const [w, b] = rest, t = titles(); let n = 0
  for (const [g, s, d] of all().sort((a, z) => (z[0] === 'mingli') - (a[0] === 'mingli'))) { if (b && s !== b) continue
    let k = 0
    for (const c of d.chapters) for (const [i, p] of c.paragraphs.entries()) { const at = (p.original || '').indexOf(w); if (at < 0 || k >= (b ? 30 : 4) || n >= 40) continue; k++; n++; console.log(`${t[`${g}/${s}`] || s}(${g}/${s}) ${c.no}《${c.title}》[${i}] …${p.original.slice(Math.max(0, at - 40), at + w.length + 60)}…`) } }
  if (!n) console.log('站内没有')
}
const norm = (s) => String(s).replace(/[^\u4e00-\u9fff]/g, '')
let POOL = null
const inSite = (q) => { POOL ||= all().map(([, , d]) => norm(d.chapters.map((c) => (c.title || '') + c.paragraphs.map((p) => (p.original || '') + (p.translation || '')).join('')).join(''))); return POOL.some((x) => x.includes(q)) }
const BAD = ['你的命', '您', '可据此判断', '我们可以看到', '值得注意的是', '综上', '总而言之', '不仅', '取径各别', '无从验证', '无从以事验证', '宜并陈', '启示']
function audit(nn, sub) {
  const inp = rj(path.join(DIR, 'in', nn + '.json')), f = path.join(DIR, sub, nn + '.json'), errs = [], ok = []
  if (!fs.existsSync(f)) return { errs: ['没有 ' + f], ok }
  let d; try { d = rj(f) } catch (e) { return { errs: ['不是合法 JSON:' + e.message], ok } }
  for (const it of inp.items) {
    const r = d.items?.[it.id], w = (m) => errs.push(`${it.id}:${m}`)
    if (!r) { w('没有交代'); continue }
    if (r.keep) { if (r.keep.length < 4) w('keep 要写明理由'); continue }
    if (!Array.isArray(r.p) || r.p.length < 1 || r.p.length > 3 || r.p.some((x) => typeof x !== 'string' || H(x) < 40)) { w('p 要 1–3 段、每段 40 字以上'); continue }
    const t = r.p.join(''), n = H(t)
    const lo = it.chars < 250 ? 140 : 200
    if (n < lo || n > 460) w(`${n} 字,要在 ${lo}–460 之间`)
    if (/[,;:!?()"“”‘’]/.test(t)) w('有半角标点或弯引号')
    if (/\n|\*\*/.test(t)) w('有换行 / 加粗')
    for (const b of BAD) if (t.includes(b)) w(`不许出现「${b}」`)
    const old = norm(it.old.join('')), here = norm(it.text)
    for (const m of t.matchAll(/「([^「」]{5,})」/g)) { const q = norm(m[1]); if (q.length >= 5 && !here.includes(q) && !inSite(q) && !old.includes(q)) w(`引文「${m[1]}」站内原文里查不到(是我们自己的话就别加引号;是站外的书就别引原句)`) }
    ok.push({ ...it, p: r.p })
  }
  return { errs, ok }
}
if (cmd === 'check') { const { errs, ok } = audit(rest[0], rest[1] || 'out'); console.log(errs.length ? errs.join('\n') : 'OK', `\n写 ${ok.length} 章 · 错 ${errs.length}`); process.exit(errs.length ? 1 : 0) }
if (cmd === 'apply') {
  const f = src('mingli/yanyi.json'), raw = fs.readFileSync(f, 'utf8'), y = JSON.parse(raw); let n = 0
  for (const x of fs.readdirSync(path.join(DIR, 'in')).sort()) { const nn = x.slice(0, 3), { errs, ok } = audit(nn, 'rev'); if (errs.length) { console.log(nn, '✗', errs.slice(0, 3).join(' | ')); continue }
    for (const it of ok) { const [b, c] = it.id.split('.'); y[b][c] = it.p; n++ } }
  const ind = /\n( +)["[{]/.exec(raw)?.[1].length || 0
  if (rest.includes('--write')) fs.writeFileSync(f, JSON.stringify(y, null, ind) + (raw.endsWith('\n') ? '\n' : ''))
  console.log(rest.includes('--write') ? '已落' : '(dry)', n, '章')
}
