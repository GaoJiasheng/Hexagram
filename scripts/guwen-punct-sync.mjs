#!/usr/bin/env node
// 古文观止换标层 → 生成物与下游各层的同步(2026-12-07)。
//
//   node scripts/guwen-punct-sync.mjs            只列清单与计数(不落盘)
//   node scripts/guwen-punct-sync.mjs --write    落盘
//
// 做两件事:
//   ① 把 scripts/authored/guwen-punct.json 落到生成物 src/data/guwen/classics/guwenguanzhi.json(过 punct-swap 三条闸;
//      不重抓——重抓会把管线后来的改动一并带进旧书,见 CLAUDE.md「工程上踩过的坑」)。fetch-corpus 的 punctSwap 走同一套闸,
//      日后重抓也落得上。
//   ② 换标是一字换一字、长度不变,下游凡是引了这些篇原文、且跨着被换的「、」的字符串,按位置同步改:
//      对字符串里每个「、」,取它左右在原文里能连续对上的最长窗口(两边各至少 1 字、合计至少 4 字),在全组原文里找出处;
//      所有出处换后都是同一个标点 → 改;出处之间换法不一 → 先按所在章(路径里的章号 / 同级 ch 字段)收窄,仍不一则列「歧义」不改。
//      覆盖的层见 FILES;白话 figure 的 svg 不动(书桌那边的 desk-figs 以 svg 的哈希为键,动了会脱钩)。
// 名句集 src/data/mingju.json 虽是 build-mingju 的产物,这里直接同步其中 corpus=guwen 的条目、不重跑 build-mingju:
// 重跑会顺带丢掉课本篇那些早已不是底本子串的旧条目(课本替换后的老账,另案)、也会卷进别的代理在改的组。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { applySwap } from './lib/punct-swap.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WRITE = process.argv.includes('--write')
const rel = (f) => path.join(ROOT, f)
const readJson = (f) => JSON.parse(fs.readFileSync(rel(f), 'utf8'))

const LAYER = 'scripts/authored/guwen-punct.json'
const CLASSICS = { guwenguanzhi: 'src/data/guwen/classics/guwenguanzhi.json', kewen: 'src/data/guwen/classics/kewen.json' }

// 下游各层(只收古文组自己的文件;别组书里碰巧有同样字句的,不归这里管)
export const FILES = [
  ['src/data/guwen/baihua/guwenguanzhi.json', '白话(引文块与正文)'],
  ['src/data/guwen/zhushi-anchored/guwenguanzhi.json', '锚注 term'],
  ['src/data/guwen/xiangzhu/guwenguanzhi.json', '详注 k'],
  ['src/data/guwen/yanyi.json', '延伸'],
  ['src/data/guwen/daodu/guwenguanzhi.json', '书级导读'],
  ['src/data/guwen/school.json', '家级导读'],
  ['src/data/guwen/guwenguanzhi-versions.json', '版本流变'],
  ['scripts/authored/desk-study/guwenguanzhi.json', '读法真源'],
  ['scripts/authored/desk-base/wenti.json', '组包 wenti'],
  ['scripts/authored/desk-base/guwen.json', '组包 guwen'],
  ['scripts/authored/mingju-extra/guwen.json', '名句集选目'],
  ['src/data/mingju.json', '名句集'],
]
const SKIP_KEYS = new Set(['svg'])
// 整串就是原文引文的字段:整串同步。其余字段是我方行文(注释说明、白话正文、导读叙述…)——只同步「」『』里引的原文,
// 行文里自己用的顿号(「黄金千斤、车百乘」这类今人列举)不动;整串恰是原文子串的(导读表格里「本书原文」一栏)也同步。
const ANCHOR_KEYS = new Set(['original', 'term', 'k', 'q', 'quote', 'kw'])

const HAN = /[㐀-鿿豈-﫿\u{20000}-\u{3134f}]/u
const hanCount = (s) => [...s].filter((c) => HAN.test(c)).length

// ── ① 换标落到生成物 ──
// 换前底本快照 BASE(scripts/sources/guwen/punct-base.json,书 → 章 → 段):生成物换过之后就看不到原来的「、」在哪了,
// 下游同步(含日后补跑、复跑)要对着换前的文本找出处,所以第一次落某章时把它换前的段文存下,之后一律以快照为底本过闸。
const layer = fs.existsSync(rel(LAYER)) ? readJson(LAYER) : {}
const BASE_F = 'scripts/sources/guwen/punct-base.json'
const base = fs.existsSync(rel(BASE_F)) ? readJson(BASE_F) : {}
const books = Object.fromEntries(Object.entries(CLASSICS).map(([k, f]) => [k, readJson(f)]))
const fatal = []
let nSwapCh = 0, nSwap = 0, nNewBase = 0
const newParas = {}   // slug → no → 换后段文
const oldParas = {}   // slug → no → 换前段文
for (const [slug, chs] of Object.entries(layer)) {
  const b = books[slug]
  if (!b) { fatal.push(`换标层书 ${slug} 不认识`); continue }
  for (const [no, fixed] of Object.entries(chs)) {
    const c = b.chapters.find((x) => String(x.no) === no)
    if (!c) { fatal.push(`${slug} 第 ${no} 章不存在`); continue }
    const cur = c.paragraphs.map((p) => p.original)
    let before = base[slug]?.[no]
    if (!before) { before = cur; (base[slug] ||= {})[no] = cur; nNewBase++ }
    if (before.length !== cur.length) { fatal.push(`${slug} 第 ${no} 章:快照段数 ${before.length} 与生成物 ${cur.length} 不同(重抓挪了段界?)`); continue }
    const r = applySwap(before, fixed)
    if (r.errors.length) { fatal.push(`${slug} 第 ${no} 章:${r.errors.slice(0, 3).join(';')}`); continue }
    const curJ = cur.join(''), newJ = r.paras.join('')
    if (curJ !== newJ && curJ !== before.join('')) { fatal.push(`${slug} 第 ${no} 章:生成物既不是换前快照也不是换后文本(被别处改过?)`); continue }
    if (curJ !== newJ) { nSwapCh++; nSwap += r.changed }
    ;(newParas[slug] ||= {})[no] = r.paras
    ;(oldParas[slug] ||= {})[no] = before
  }
}
if (fatal.length) { console.error('换标层不合,未做任何改动:\n  ' + fatal.join('\n  ')); process.exit(1) }

// 全组原文(换前 / 换后)逐位对齐的大串,章与章之间用 \u0001 隔开;记每章的起点
let OLD = '', NEW = ''
const spans = []   // {slug, no, from, to}
for (const [slug, b] of Object.entries(books)) {
  for (const c of b.chapters) {
    const o = oldParas[slug]?.[String(c.no)] || c.paragraphs.map((p) => p.original)
    const n = newParas[slug]?.[String(c.no)] || o
    const from = OLD.length
    OLD += o.join('\n') + '\u0001'
    NEW += n.join('\n') + '\u0001'
    spans.push({ slug, no: c.no, from, to: OLD.length })
  }
}
if (OLD.length !== NEW.length) { console.error('内部错误:换前换后长度不等'); process.exit(1) }
const chapterAt = (i) => spans.find((s) => i >= s.from && i < s.to)

function occurrences(w) {
  const out = []
  for (let i = OLD.indexOf(w); i >= 0; i = OLD.indexOf(w, i + 1)) out.push(i)
  return out
}

const report = { changed: {}, ambiguous: [], short: [] }

/** 同步一个字符串;chHints:路径与同级 ch 字段给出的章号集合。 */
function syncString(s, chHints, where, key) {
  if (!s.includes('、')) return s
  const whole = ANCHOR_KEYS.has(key) || (hanCount(s) >= 4 && OLD.includes(s))
  // 每个码点是否落在「」『』之内
  const inQuote = []
  { let d = 0; for (const c of s) { if (c === '「' || c === '『') d++; inQuote.push(d > 0); if ((c === '」' || c === '』') && d > 0) d-- } }
  const out = [...s]   // 按码点(BMP 外字占两个码元)
  const cps = [...s]
  let changed = false
  for (let k = 0; k < cps.length; k++) {
    if (cps[k] !== '、') continue
    if (!whole && !inQuote[k]) continue
    // 以码点为单位扩窗。串首 / 串尾的「、」(引文截在顿号处)只往一边扩
    let L = 0, R = 0
    const win = (l, r) => cps.slice(k - l, k + r + 1).join('')
    if (k > 0 && OLD.includes(win(1, 0))) L = 1
    if (k < cps.length - 1 && OLD.includes(win(L, 1))) R = 1
    if (!L && !R) continue
    if ((!L && k > 0) || (!R && k < cps.length - 1)) {
      // 不在串首尾却有一边对不上原文:只有在整串是引文字段时才按单边认
      if (!ANCHOR_KEYS.has(key)) continue
    }
    let grew = true
    while (grew) {
      grew = false
      if (L && k - L - 1 >= 0 && OLD.includes(win(L + 1, R))) { L++; grew = true }
      if (R && k + R + 1 < cps.length && OLD.includes(win(L, R + 1))) { R++; grew = true }
    }
    const w = win(L, R)
    const left = cps.slice(k - L, k).join(''), right = cps.slice(k + 1, k + R + 1).join('')
    const offInW = left.length   // 「、」在窗口里的码元下标
    let occ = occurrences(w)
    const verdict = (list) => [...new Set(list.map((i) => NEW[i + offInW]))]
    let v = verdict(occ)
    if (v.length > 1 && chHints.size) {
      const narrowed = occ.filter((i) => chHints.has(String(chapterAt(i).no)))
      if (narrowed.length) { occ = narrowed; v = verdict(occ) }
    }
    if (v.length === 1 && v[0] === '、') continue
    // 窗口门槛:两边合计至少 4 字;整串就是引文字段、且窗口即整串时放宽到 2 字(「商、伤也」这类短词头)
    const tot = hanCount(left) + hanCount(right)
    const exact = ANCHOR_KEYS.has(key) && w === s
    if (exact ? tot < 2 : (tot < 4 || (!hanCount(left) && k > 0) || (!hanCount(right) && k < cps.length - 1))) {
      if (v.some((x) => x !== '、')) report.short.push({ where, w, v: v.join('') })
      continue
    }
    if (v.length > 1) { report.ambiguous.push({ where, w, v: v.join(''), chs: [...new Set(occ.map((i) => chapterAt(i).no))].join(',') }); continue }
    out[k] = v[0]
    changed = true
  }
  return changed ? out.join('') : s
}

function walk(node, chHints, where, counter, key = '') {
  if (Array.isArray(node)) return node.map((x, i) => walk(x, chHints, `${where}[${i}]`, counter, key))
  if (node && typeof node === 'object') {
    if (typeof node.corpus === 'string' && node.corpus !== 'guwen') return node   // 跨组文件里别组的条目不碰
    const hints = new Set(chHints)
    if (node.ch != null) hints.add(String(node.ch))
    if (node.at?.ch != null) hints.add(String(node.at.ch))
    const o = {}
    for (const [k, v] of Object.entries(node)) {
      if (SKIP_KEYS.has(k)) { o[k] = v; continue }
      const h = /^\d+$/.test(k) ? new Set([...hints, k]) : hints
      o[k] = walk(v, h, `${where}.${k}`, counter, k)
    }
    return o
  }
  if (typeof node === 'string') {
    const t = syncString(node, chHints, where, key)
    if (t !== node) { counter.n++; counter.chars += [...node].filter((c, i) => c !== [...t][i]).length; counter.samples.push([node, t]) }
    return t
  }
  return node
}

/** 照原文件的缩进写回;JSON.parse 会把整数键挪到前面,写回前核对能原样往返,否则报错不写。 */
function serialize(f, raw, data) {
  const indent = /^\{\n( +)"/.exec(raw)?.[1]?.length ?? (/^\[\n( +)/.exec(raw)?.[1]?.length ?? 0)
  const back = (d) => JSON.stringify(d, null, indent || undefined) + (raw.endsWith('\n') ? '\n' : '')
  if (back(JSON.parse(raw)) !== raw) return null
  return back(data)
}

const plan = []
for (const [f, label] of FILES) {
  if (!fs.existsSync(rel(f))) continue
  const raw = fs.readFileSync(rel(f), 'utf8')
  const counter = { n: 0, chars: 0, samples: [] }
  const data = walk(JSON.parse(raw), new Set(), f, counter)
  plan.push({ f, label, raw, data, counter })
}

// 生成物本身
const clsPlan = []
for (const [slug, chs] of Object.entries(newParas)) {
  const f = CLASSICS[slug]
  const raw = fs.readFileSync(rel(f), 'utf8')
  const b = JSON.parse(raw)
  let n = 0
  for (const [no, paras] of Object.entries(chs)) {
    const c = b.chapters.find((x) => String(x.no) === no)
    c.paragraphs.forEach((p, i) => { if (p.original !== paras[i]) { p.original = paras[i]; n++ } })
  }
  clsPlan.push({ f, raw, data: b, n })
}

console.log(`换标层:${Object.values(layer).reduce((a, x) => a + Object.keys(x).length, 0)} 篇;本次生成物待改 ${nSwapCh} 篇 ${nSwap} 处`)
for (const p of clsPlan) console.log(`  ${p.f}: ${p.n} 段`)
console.log('下游各层(字符串数 / 换字数):')
for (const p of plan) console.log(`  ${p.label.padEnd(10, '　')} ${String(p.counter.n).padStart(5)} 串 ${String(p.counter.chars).padStart(6)} 处  ${p.f}`)
if (report.ambiguous.length) {
  console.log(`歧义未改 ${report.ambiguous.length} 处(同一句在不同篇换法不一):`)
  for (const a of report.ambiguous.slice(0, 40)) console.log(`  ${a.where}: 「${a.w}」→ ${a.v}(章 ${a.chs})`)
}
if (report.short.length) {
  console.log(`窗口过短未改 ${report.short.length} 处(左右合计不足 4 字,人看):`)
  for (const a of report.short.slice(0, 40)) console.log(`  ${a.where}: 「${a.w}」→ ${a.v}`)
}
if (process.argv.includes('--samples')) for (const p of plan) for (const [a, b] of p.counter.samples.slice(0, 3)) console.log(`  [${p.label}] ${a.slice(0, 60)}\n      → ${b.slice(0, 60)}`)

if (WRITE) {
  if (nNewBase) { fs.writeFileSync(rel(BASE_F), JSON.stringify(base, null, 2) + '\n'); console.log(`换前快照新存 ${nNewBase} 篇 → ${BASE_F}`) }
  for (const p of [...clsPlan, ...plan]) {
    const out = serialize(p.f, p.raw, p.data)
    if (out == null) { console.error(`${p.f}: 不能原样往返(键序或格式),未写——需改用逐串替换`); process.exitCode = 1; continue }
    if (out !== p.raw) fs.writeFileSync(rel(p.f), out)
  }
  console.log('已落盘。接着:npm run check-data、npm run check-links、node scripts/build-study-assets.mjs、node scripts/build-base-assets.mjs')
}
