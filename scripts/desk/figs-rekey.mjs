#!/usr/bin/env node
// 白话图里改了字,书桌的结构化记录(desk-figs,按 svg 哈希存)就对不上了。这里拿旧提交里的 svg 与现在的比,
// 把改动的字搬进记录、换上新键;desk-tu 里 ref 旧键的一并换。每张都过 checkFig,不过的列出来不写。
//   node scripts/desk/figs-rekey.mjs <旧提交> [--write] [--only=书,书](别的线手里有没提交的图时,只换自己这几本)
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { figKey, checkFig, svgTexts } from './fig-gate.mjs'
const ROOT = path.resolve(import.meta.dirname, '../..')
const [base] = process.argv.slice(2), write = process.argv.includes('--write')
if (!base) { console.error('用法:node scripts/desk/figs-rekey.mjs <旧提交> [--write]'); process.exit(2) }
const DIR = path.join(ROOT, 'scripts/authored/desk-figs')
const git = (rel) => { try { return execFileSync('git', ['show', `${base}:${rel}`], { cwd: ROOT, maxBuffer: 1 << 28 }).toString() } catch { return null } }
const figsOf = (d) => Object.entries(d.chapters || d).flatMap(([ch, c]) => (c?.blocks || []).filter((b) => b.svg).map((b, i) => [`${ch}#${i}`, b.svg]))
let ok = 0, bad = 0
const srcs = fs.readdirSync(path.join(ROOT, 'src/data')).flatMap((g) => { const d = path.join(ROOT, 'src/data', g, 'baihua'); return fs.existsSync(d) ? fs.readdirSync(d).map((f) => ({ g, slug: f.replace('.json', ''), rel: `src/data/${g}/baihua/${f}` })) : [] })
const only = process.argv.find((x) => x.startsWith('--only='))?.slice(7).split(',')
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json') && (!only || only.includes(x.slice(0, -5))))) {
  const id = f.slice(0, -5), file = path.join(DIR, f), raw = fs.readFileSync(file, 'utf8')
  const rec = JSON.parse(raw), swap = new Map()
  for (const s of srcs.filter((x) => x.slug === id || x.g === id || (id === 'zhuangzi' && x.slug.startsWith('zhuangzi-')))) {
    const now = new Map(figsOf(JSON.parse(fs.readFileSync(path.join(ROOT, s.rel), 'utf8'))))
    const was = git(s.rel); if (!was) continue
    for (const [at, old] of figsOf(JSON.parse(was))) {
      const cur = now.get(at), k0 = figKey(old)
      if (!cur || cur === old || !rec[k0]) continue
      if (rec[figKey(cur)]) continue // 新图早已有记录
      const a = svgTexts(old), b = svgTexts(cur)
      let j = structuredClone(rec[k0])
      if (a.length === b.length) for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) {
        // 只换整串或其中变了的那一截(去掉两头相同的部分)
        let l = 0, r = 0
        while (l < a[i].length && a[i][l] === b[i][l]) l++
        while (r < a[i].length - l && r < b[i].length - l && a[i].at(-1 - r) === b[i].at(-1 - r)) r++
        const from = [a[i], a[i].slice(Math.max(0, l - 2), a[i].length - Math.max(0, r - 2))], to = [b[i], b[i].slice(Math.max(0, l - 2), b[i].length - Math.max(0, r - 2))]
        let done = false
        const walk = (v) => typeof v === 'string' ? (done ? v : from.reduce((x, fr, n) => { if (!done && fr && x.includes(fr)) { done = true; return x.replace(fr, () => to[n]) } return x }, v))
          : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v
        j = walk(j)
      }
      const p = checkFig(j, cur)
      if (p.length) { bad++; console.log(`✗ ${id} ${s.slug} ${at} ${k0}:${p.join(';')}\n   旧:${a.filter((x, i) => x !== b[i]).join(' | ').slice(0, 200)}\n   新:${b.filter((x, i) => x !== a[i]).join(' | ').slice(0, 200)}`); continue }
      swap.set(k0, [figKey(cur), j]); ok++
    }
  }
  if (!swap.size || !write) continue
  const out = Object.fromEntries(Object.entries(rec).map(([k, v]) => swap.get(k) || [k, v]))
  fs.writeFileSync(file, JSON.stringify(out, null, raw.match(/^\{\n( +)/)?.[1].length ?? 1) + (raw.endsWith('\n') ? '\n' : ''))
  const tu = path.join(ROOT, 'scripts/authored/desk-tu', f)
  if (fs.existsSync(tu)) { let t = fs.readFileSync(tu, 'utf8'); for (const [k, [n]] of swap) t = t.replaceAll(`"${k}"`, `"${n}"`); fs.writeFileSync(tu, t) }
}
console.log(`${write ? '已换' : '(dry) 可换'} ${ok} 张 · 不过 ${bad} 张`)
