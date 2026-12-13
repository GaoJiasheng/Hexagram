#!/usr/bin/env node
// 家级导读草稿自查(给起草代理用;与 check-data 8f 同一套规矩):
//   node scripts/check-school-draft.mjs <草稿.json> [--floor 8000]
// 查:title / centralIdea / hero;h2 ≥ 5;pull ≤ 1;callout / list / steps 一律不用;汉字数 ≥ floor;
// figure + table ≥ 4;每条 quote 带 cite 且 original 是该章原文精确子串;figure svg 不用 fill="var(" 一类属性着色。
import fs from 'node:fs'
import path from 'node:path'
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const file = process.argv[2]
const fi = process.argv.indexOf('--floor')
const FLOOR = fi > 0 ? Number(process.argv[fi + 1]) : 8000
if (!file) { console.error('用法:node scripts/check-school-draft.mjs <草稿.json> [--floor 8000]'); process.exit(2) }
const errs = []
let a
try { a = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { console.error('✗ JSON 读不了:' + e.message); process.exit(1) }
const hexCache = {}
const chText = (corpus, slug, ch) => {
  if (corpus === 'yijing' && slug === 'hexagrams') {
    hexCache.h ??= JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/hexagrams.json'), 'utf8'))
    const q = hexCache.h.find((x) => x.id === Number(ch)); if (!q) return null
    return JSON.stringify(q)   // 卦页:宽松,只作子串粗查(check-data 有精确版)
  }
  const cf = path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`)
  if (!fs.existsSync(cf)) return null
  const book = JSON.parse(fs.readFileSync(cf, 'utf8'))
  const c = book?.chapters?.find((x) => String(x.no) === String(ch))
  return c ? c.paragraphs.map((p) => p.original).join('') : null
}
const blocks = Array.isArray(a.blocks) ? a.blocks : []
for (const k of ['title', 'subtitle', 'centralIdea']) if (!a[k]) errs.push(`缺 ${k}`)
if (!a.hero?.badge || !a.hero?.headline) errs.push('缺 hero.badge / hero.headline')
const cnt = (t) => blocks.filter((b) => b.type === t).length
if (cnt('h2') < 5) errs.push(`h2 只有 ${cnt('h2')} 个,至少 5`)
if (cnt('pull') > 1) errs.push(`pull ${cnt('pull')} 处,至多 1`)
for (const t of ['callout', 'list', 'steps']) if (cnt(t)) errs.push(`用了 ${cnt(t)} 个 ${t} 块(家级导读一律不用)`)
const nChar = (JSON.stringify(blocks).match(/[一-鿿]/g) || []).length
if (nChar < FLOOR) errs.push(`汉字 ${nChar},低于 ${FLOOR}`)
const vis = cnt('figure') + cnt('table')
if (vis < 4) errs.push(`figure + table 只有 ${vis},至少 4`)
let nq = 0
for (const [i, b] of blocks.entries()) {
  if (b.type === 'figure' && typeof b.svg === 'string' && /(fill|stroke)="var\(/.test(b.svg)) errs.push(`第 ${i} 块 figure:svg 用了 fill/stroke="var(…)" 属性,须改 style="fill:var(--x)"`)
  if (b.type !== 'quote' || !b.original) continue
  nq++
  if (!b.cite) { errs.push(`第 ${i} 块 quote 缺 cite`); continue }
  const t = chText(b.cite.corpus, b.cite.slug, b.cite.ch)
  if (t == null) { errs.push(`第 ${i} 块 quote 指向不存在的章 ${b.cite.corpus}/${b.cite.slug}#${b.cite.ch}`); continue }
  if (!t.includes(b.original)) errs.push(`第 ${i} 块 quote 不是 ${b.cite.slug}#${b.cite.ch} 原文子串:「${b.original.slice(0, 20)}…」`)
}
if (errs.length) { console.log(`✗ ${errs.length} 处不合(汉字 ${nChar} · 图表 ${vis} · 引文 ${nq}):\n- ` + errs.join('\n- ')); process.exit(1) }
console.log(`✓ 合规:汉字 ${nChar} · h2 ${cnt('h2')} · 图表 ${vis} · 引文 ${nq}`)
