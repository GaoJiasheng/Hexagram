#!/usr/bin/env node
// 按书归正字形的存量映射(2026-12-07,书桌第一轮复走「交主会话」第 3 条)。规则表是 scripts/lib/char-forms.mjs 的 BOOK_FORMS,
// fetch-corpus / fetch-dao 对该书原文与章题调用同一张表,重抓得同样结果(改字一类不重抓,见 CLAUDE.md「工程上踩过的坑」)。
//
//   node scripts/fix-book-forms.mjs [--book=组/slug] [--write] [--skip-dirty] [--samples]
//   node scripts/fix-book-forms.mjs --as=<仓库内相对路径> <文件>     把 <文件> 当作那个路径来改(给「另一会话正改着的文件」暂存 HEAD 版用)
//
// 改哪些串:
//   · 该书原文生成物(src/data/<组>/classics/<slug>.json)的 original 与章题:整串按表归正;
//   · 该书自己的文件(src/data/<组>/<任一子目录>/<slug>.json、src/data/<组>/<slug>-*.json、书桌读法真源 desk-study 的 <slug>.json、
//     书桌内置包 apps/desk/Desk/Study/<slug>.study.json)与别的文件里挂在键 <slug> 之下的串(延伸 yanyi、译文真源、断句层):
//       锚定字段(k / term / original / cite / kw / q / quote / text 之 original 段…见 ANCHOR)整串归正——它们本就是该书原文的子串;
//       其余行文里的该字,左右连着在该书旧原文(含章题)里能对上的窗口(连该字至少 2 个汉字)才归正——即引原文的地方;
//   · 跨书文件(组包 desk-base、争鸣、名句、概念、人物…):窗口须在该书旧原文里、且不在别的书原文里(至少 4 个汉字),才归正;两边都有的列「歧义」;
//   · 别的书自己的文件(那本书的 classics / 白话 / 详注 / 注疏 / 导读 / 读法):一律不改,窗口只见于该书的列「他书引」。
//   没归正的(「「彊」是「强」的古字」一类讲字形的话)全部列出,由人逐条改或删。白话 figure 的 svg 不动(desk-figs 以 svg 哈希为键),
//   书桌图解真源 desk-figs 也就不动——书桌闸要它的字覆盖 svg 的字(漏字即不过闸),svg 留旧字形它也得留。
// 写回:按原文件缩进与键序;不能原样往返的改在原文上逐串替换。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { BOOK_FORMS, bookForm } from './lib/char-forms.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const WRITE = args.includes('--write')
const SAMPLES = args.includes('--samples')
const SKIP_DIRTY = args.includes('--skip-dirty')
const ONLY = args.find((a) => a.startsWith('--book='))?.slice(7)
const AS = args.find((a) => a.startsWith('--as='))?.slice(5)
const rel = (p) => path.relative(ROOT, p)
const abs = (p) => path.join(ROOT, p)
const HAN = /[㐀-鿿豈-﫿\u{20000}-\u{3134f}]/u
const hanCount = (s) => [...s].filter((c) => HAN.test(c)).length
const ANCHOR = new Set(['k', 'term', 'original', 'cite', 'kw', 'q', 'quote', 'from', 'to'])

const walkFiles = (dir) => (fs.existsSync(abs(dir))
  ? fs.readdirSync(abs(dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walkFiles(`${dir}/${d.name}`) : d.name.endsWith('.json') ? [`${dir}/${d.name}`] : []))
  : [])
const EXCLUDE = [/^src\/data\/yijing\//, /^src\/data\/rhyme\//, /^scripts\/authored\/desk-study\/drafts\//]
const ALL = [...walkFiles('src/data'), ...walkFiles('scripts/authored'), ...walkFiles('apps/desk/Desk/Study')].filter((f) => !EXCLUDE.some((re) => re.test(f)))

// 全部书的旧原文(含章题)
const ORIG = {}
for (const f of ALL.filter((x) => /^src\/data\/[^/]+\/classics\/[^/]+\.json$/.test(x))) {
  const [, g, slug] = /^src\/data\/([^/]+)\/classics\/([^/]+)\.json$/.exec(f)
  const j = JSON.parse(fs.readFileSync(abs(f), 'utf8'))
  ORIG[`${g}/${slug}`] = (j.chapters || []).flatMap((c) => [c.title || '', ...(c.paragraphs || []).map((p) => p.original || '')]).join('\u0001')
}

function plan(book) {
  const spec = BOOK_FORMS[book]
  const [g, slug] = book.split('/')
  const chars = Object.keys(spec.map)
  const re = new RegExp(`[${chars.join('')}]`, 'u')
  const pool = ORIG[book]
  if (pool == null) throw new Error(`找不到 ${book} 的原文生成物`)
  const others = Object.entries(ORIG).filter(([k]) => k !== book).map(([, v]) => v).join('\u0001')
  const classics = `src/data/${g}/classics/${slug}.json`
  const owned = (f) => new RegExp(`^src/data/${g}/([^/]+/)?${slug}(-[^/]+)?\\.json$`).test(f)
    || f === `scripts/authored/desk-study/${slug}.json`
    || f === `apps/desk/Desk/Study/${slug}.study.json`
  return { spec, g, slug, chars, re, pool, others, classics, owned }
}

// 窗口:以 i 为中心在 pool 里能连续对上的最长片段
function windowAt(cps, i, pool) {
  if (!pool.includes(cps[i])) return ''
  let L = 0, R = 0
  const w = () => cps.slice(i - L, i + R + 1).join('')
  let grew = true
  while (grew) {
    grew = false
    if (i - L - 1 >= 0 && pool.includes(cps.slice(i - L - 1, i + R + 1).join(''))) { L++; grew = true }
    if (i + R + 1 < cps.length && pool.includes(cps.slice(i - L, i + R + 2).join(''))) { R++; grew = true }
  }
  return w()
}

function transformString(P, s, ctx) {
  if (!P.re.test(s)) return s
  const { file, key, keyed } = ctx
  if (file === P.classics && (key === 'original' || key === 'title')) return bookForm(`${P.g}/${P.slug}`, s)
  const mine = P.owned(file) || keyed
  if (mine && ANCHOR.has(key)) return bookForm(`${P.g}/${P.slug}`, s)
  const cps = [...s]
  const out = cps.slice()
  const keep = P.spec.keep || []
  for (let i = 0; i < cps.length; i++) {
    if (!P.chars.includes(cps[i])) continue
    if (keep.some((k) => { const j = cps.slice(Math.max(0, i - k.length + 1), i + k.length).join(''); return j.includes(k) })) continue
    const w = windowAt(cps, i, P.pool)
    const n = hanCount(w)
    const snip = cps.slice(Math.max(0, i - 10), i + 11).join('')
    // 别的书自己的文件(classics / 白话 / 详注 / 注疏 / 导读 / 书桌读法)里不改:那是在引那本书,窗口再长也可能只是两书同句
    const otherBooks = !mine && (/^src\/data\/[^/]+\/(classics|baihua|xiangzhu|zhushi-anchored|daodu)\//.test(file) || /^scripts\/authored\/desk-(study|figs)\//.test(file) || /^apps\//.test(file))
    if (otherBooks) { if (n >= 4 && !P.others.includes(w)) ctx.report.push({ kind: '他书引', where: ctx.where, snip }); continue }
    if (mine ? n >= 2 : n >= 4) {
      if (!mine && P.others.includes(w)) { ctx.report.push({ kind: '歧义', where: ctx.where, snip }); continue }
      out[i] = P.spec.map[cps[i]]
    } else if (mine || n >= 2) ctx.report.push({ kind: '未改', where: ctx.where, snip })
  }
  return out.join('')
}

function walk(P, node, ctx, where, key, keyed) {
  if (Array.isArray(node)) return node.map((x, i) => walk(P, x, ctx, `${where}[${i}]`, key, keyed))
  if (node && typeof node === 'object') {
    const o = {}
    for (const [k, v] of Object.entries(node)) o[k] = k === 'svg' ? v : walk(P, v, ctx, `${where}.${k}`, k, keyed || k === P.slug)
    return o
  }
  if (typeof node !== 'string') return node
  const t = transformString(P, node, { ...ctx, key, keyed, where })
  if (t !== node) ctx.changed.push({ where, from: node, to: t })
  return t
}

function serialize(raw, data) {
  const indent = /^\{\n( +)"/.exec(raw)?.[1]?.length ?? (/^\[\n( +)/.exec(raw)?.[1]?.length ?? 0)
  const back = (d) => JSON.stringify(d, null, indent || undefined) + (raw.endsWith('\n') ? '\n' : '')
  return back(JSON.parse(raw)) === raw ? back(data) : null
}

export function transformFile(file, raw, books) {
  let cur = raw
  const changed = [], report = []
  for (const book of books) {
    const P = plan(book)
    if (!P.re.test(cur)) continue
    const ctx = { file, changed: [], report }
    const data = walk(P, JSON.parse(cur), ctx, file, '', false)
    if (!ctx.changed.length) continue
    let out = serialize(cur, data)
    if (out == null) {
      out = cur
      for (const c of ctx.changed) {
        const a = JSON.stringify(c.from).slice(1, -1), b = JSON.stringify(c.to).slice(1, -1)
        if (!out.includes(`"${a}"`)) throw new Error(`${file}: 逐串替换未命中 ${c.where}`)
        out = out.split(`"${a}"`).join(`"${b}"`)
      }
    }
    cur = out
    changed.push(...ctx.changed)
  }
  return { out: cur, changed, report }
}

const books = Object.keys(BOOK_FORMS).filter((b) => !ONLY || b === ONLY)
if (AS) {
  const f = args.find((a) => !a.startsWith('--'))
  const raw = fs.readFileSync(f, 'utf8')
  const r = transformFile(AS, raw, books)
  fs.writeFileSync(f, r.out)
  console.log(`${AS}: 改 ${r.changed.length} 串;未改 ${r.report.length} 处`)
  for (const x of r.report) console.log(`  [${x.kind}] ${x.where}: ${x.snip}`)
  process.exit(0)
}

const dirty = new Set()
if (SKIP_DIRTY) for (const line of execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).split('\n')) if (line.trim()) dirty.add(line.slice(3))
const skipped = []
const allReport = []
for (const f of ALL) {
  const raw = fs.readFileSync(abs(f), 'utf8')
  const r = transformFile(f, raw, books)
  allReport.push(...r.report)
  if (!r.changed.length) continue
  if (dirty.has(f)) { skipped.push(f); continue }
  console.log(`${String(r.changed.length).padStart(5)} 串  ${f}`)
  if (SAMPLES) for (const c of r.changed) console.log(`    ${c.where}\n      ${c.from.slice(0, 70)}\n    → ${c.to.slice(0, 70)}`)
  if (WRITE) fs.writeFileSync(abs(f), r.out)
}
console.log(`\n未归正 ${allReport.length} 处(人看):`)
for (const x of allReport) console.log(`  [${x.kind}] ${x.where}: ${x.snip}`)
if (skipped.length) console.log(`\n跳过(工作区有未提交改动,用 --as 暂存 HEAD 版):\n  ${skipped.join('\n  ')}`)
console.log(WRITE ? '\n已落盘。' : '\n(未落盘,加 --write)')
