#!/usr/bin/env node
// 命理译文零碎疑误(2026-12-24):复核代理报的 256 条「站内译文疑误」+ 己/巳/已 照抄误字,逐段对原文判断后落真源。
//   node scripts/desk/jobs/yiwu.mjs prep   → .desk-jobs/yiwu/in/NNN.json
//   Workflow scripts/desk/jobs/yiwu-wf.js args {dir, n}
//   node scripts/desk/jobs/yiwu.mjs apply [--dry]
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj } from './jobs-lib.mjs'
const DIR = jobDir('yiwu'), C = path.join(ROOT, 'src/data/mingli/classics'), T = path.join(ROOT, 'scripts/authored/mingli-translations.json')
const books = fs.readdirSync(C).map((f) => f.slice(0, -5))
const cmd = process.argv[2], dry = process.argv.includes('--dry')
const load = (b) => rj(path.join(C, b + '.json'))
if (cmd === 'prep') {
  const byTitle = {}, cls = {}
  for (const t of rj(path.join(ROOT, 'src/data/mingli/texts.json')).texts || rj(path.join(ROOT, 'src/data/mingli/texts.json'))) byTitle[t.title] = t.slug
  for (const b of books) cls[b] = load(b)
  const hit = {}, add = (b, ch, i, hint) => ((hit[`${b}~${ch}~${i}`] ||= []).push(hint))
  let listed = 0, gone = 0
  for (const l of fs.readFileSync(path.join(ROOT, 'docs/baihua-review-ml1223-2026-12-23.md'), 'utf8').split('\n')) {
    const m = /^- (.+?)·(\d+) 第 (\d+) 段:「(.+?)」→「(.+?)」\((.*)\)$/.exec(l); if (!m) continue
    listed++
    const b = byTitle[m[1]] || Object.entries(byTitle).find(([t]) => t.startsWith(m[1]) || m[1].startsWith(t))?.[1]
    const ps = b && cls[b]?.chapters.find((c) => c.no === +m[2])?.paragraphs, i = +m[3] - 1
    const k = ps ? [i, i + 1, i - 1].find((j) => ps[j]?.translation?.includes(m[4])) : undefined
    if (k === undefined) { gone++; continue }
    add(b, +m[2], k, `提案:「${m[4]}」→「${m[5]}」(${m[6]})`)
  }
  const RE = /戊巳|巳土|己火|己月|(?<![寅申子午卯酉亥丑未辰戌、与和])巳(?=[丑卯未酉亥])(?!酉丑|亥)|(?<![甲乙丙丁戊庚辛壬癸])己(?=[亥](?!日|月|年|时))|(?<=[乙丁辛癸])己(?=[、，。的日时年月])|已(?=[丑卯未酉亥土])/
  let z = 0
  for (const b of books) for (const c of cls[b].chapters) c.paragraphs.forEach((p, i) => { if (p.translation && RE.test(p.translation)) { z++; add(b, c.no, i, '本段译文疑有天干「己」、地支「巳」、「已」互混的字') } })
  const items = Object.entries(hit).map(([id, hints]) => { const [b, ch, i] = id.split('~'); const p = cls[b].chapters.find((c) => c.no === +ch).paragraphs[+i]; return { id, original: p.original, translation: p.translation, hints: [...new Set(hints)] } })
  const sh = []; let cur = [], n = 0
  for (const x of items) { const s = x.original.length + x.translation.length; if (cur.length && (n + s > 22000 || cur.length >= 24)) { sh.push(cur); cur = []; n = 0 } cur.push(x); n += s }
  if (cur.length) sh.push(cur)
  sh.forEach((s, i) => wj(path.join(DIR, 'in', String(i + 1).padStart(3, '0') + '.json'), s))
  console.log(`清单 ${listed} 条(${gone} 条现行译文里已没有)· 己巳疑混 ${z} 段 → ${items.length} 段 ${sh.length} 片`)
} else {
  const A = rj(T), G = {}, BH = {}, miss = []; let n = 0, rej = 0, q = 0
  const bhF = (b) => path.join(ROOT, 'src/data/mingli/baihua', b + '.json')
  for (const f of fs.readdirSync(path.join(DIR, 'in'))) {
    const o = path.join(DIR, 'out', f); if (!fs.existsSync(o)) { miss.push(f + ' 没交'); continue }
    const ids = new Set(rj(path.join(DIR, 'in', f)).map((x) => x.id))
    for (const x of rj(o)) {
      if (!ids.has(x.id)) { miss.push(x.id + ' 不在本片'); continue }
      const [b, ch, i] = x.id.split('~'), p = (G[b] ||= load(b)).chapters.find((c) => c.no === +ch).paragraphs[+i]
      if (!(x.edits || []).length) rej++
      for (const e of x.edits || []) {
        if (p.translation.split(e.from).length !== 2 || A[b][ch][i] !== p.translation) { miss.push(`${x.id} 找不到唯一「${e.from}」`); continue }
        p.translation = A[b][ch][i] = p.translation.replace(e.from, () => e.to); n++
        // 白话引文带的站内译文同步(同章、含这段原字的 quote)
        const B = (BH[b] ||= fs.existsSync(bhF(b)) ? rj(bhF(b)) : {})
        for (const [k, d] of Object.entries(B)) if (k === ch || k.startsWith(ch + '-')) for (const x2 of d.blocks || []) if (x2.type === 'quote' && x2.translation?.includes(e.from)) { x2.translation = x2.translation.replace(e.from, () => e.to); x2._ = 1; q++ }
      }
    }
  }
  for (const B of Object.values(BH)) for (const d of Object.values(B)) { let t = 0; for (const x of d.blocks || []) if (x._) { delete x._; t = 1 } if (t) B.__d = 1 }
  if (!dry) { for (const b in BH) if (BH[b].__d) { delete BH[b].__d; const r = fs.readFileSync(bhF(b), 'utf8'); fs.writeFileSync(bhF(b), JSON.stringify(BH[b], null, r.match(/^\{\n( *)/)?.[1].length ?? 0) + (r.endsWith('\n') ? '\n' : '')) } const raw = fs.readFileSync(T, 'utf8'), ind = raw.match(/^\{\n( *)/)?.[1].length ?? 0; fs.writeFileSync(T, JSON.stringify(A, null, ind) + (raw.endsWith('\n') ? '\n' : '')); for (const b in G) { const f = path.join(C, b + '.json'), r = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, JSON.stringify(G[b], null, r.match(/^\{\n( *)/)?.[1].length ?? 0) + (r.endsWith('\n') ? '\n' : '')) } }
  console.log(`${dry ? '(dry) ' : ''}改 ${n} 处 · 白话引文同步 ${q} · 不改 ${rej} 段 · 没落 ${miss.length}\n` + miss.slice(0, 20).join('\n'))
}
