#!/usr/bin/env node
// 原文层半角转全角(widenPunct,2026-12-07)→ 下游各层同步。
//
//   node scripts/punct-width-sync.mjs [--base=<git rev>]            只列清单(不落盘)
//   node scripts/punct-width-sync.mjs [--base=<git rev>] --write    落盘
//
// 生成物里原文段的标点形态一变(「何谓也?」→「何谓也？」),下游凡是引了这些段原文的字符串(白话引文、锚注 term、详注 k、
// 读法 k、组包、名句、争鸣 cite、概念 kw……)就不再是原文子串。这里按位置同步:
//   换前原文 = <base>(默认 HEAD)里的 src/data/*/classics/*.json,换后 = 工作区里的同名文件;只看两者有差的段。
//   对下游字符串里每个半角符号(含 ?→□ 这类缺字记号),取它左右在换前原文里能连续对上的最长窗口(两边合计至少 4 个汉字;
//   整串即引文的字段放宽到 2 字),窗口所在段在换后是什么样,就照那一段把窗口换掉(找不到唯一的换后窗口即列「未改」)。
// 白话 figure 的 svg 不动(书桌 desk-figs 以 svg 哈希为键);我方行文里自己写的半角(不在原文窗口里的)不动。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WRITE = process.argv.includes('--write')
const BASE = process.argv.find((a) => a.startsWith('--base='))?.slice(7) || 'HEAD'
const rel = (f) => path.join(ROOT, f)
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30 })

const HW = /[,?;:!.()[\]"－．︰]/   // 全角「－」「．」「︰」:荀子破折号「－－」、维摩诘经间隔点、竖排冒号(2026-12-07 补)
const HAN = /[㐀-鿿豈-﫿\u{20000}-\u{3134f}]/u
const hanCount = (s) => [...s].filter((c) => HAN.test(c)).length
const ANCHOR_KEYS = new Set(['original', 'term', 'k', 'q', 'quote', 'kw', 'cite', 'text'])
const SKIP_KEYS = new Set(['svg'])

// ── 换前 / 换后有差的段 ──
const changed = []   // { file, oldP, newP }
const clsFiles = fs.readdirSync(rel('src/data')).flatMap((g) => {
  const d = `src/data/${g}/classics`
  return fs.existsSync(rel(d)) ? fs.readdirSync(rel(d)).filter((f) => f.endsWith('.json')).map((f) => `${d}/${f}`) : []
})
for (const f of clsFiles) {
  let oldRaw
  try { oldRaw = git('show', `${BASE}:${f}`) } catch { continue }
  const newRaw = fs.readFileSync(rel(f), 'utf8')
  if (oldRaw === newRaw) continue
  const o = JSON.parse(oldRaw), n = JSON.parse(newRaw)
  o.chapters.forEach((c, ci) => c.paragraphs.forEach((p, pi) => {
    const q = n.chapters[ci]?.paragraphs[pi]
    if (q && q.original !== p.original) changed.push({ file: f, oldP: p.original, newP: q.original })
  }))
}
const OLD = changed.map((x) => x.oldP).join('\u0001')
// 快筛:只有换前原文里半角符号两侧的二字组才可能是同步对象(省得对每个行文逗号都在几 MB 的原文里扩窗)
const BIGRAMS = new Set()
{
  const cps = [...OLD]
  cps.forEach((c, i) => {
    if (!HW.test(c)) return
    if (i > 0) BIGRAMS.add(cps[i - 1] + c)
    if (i < cps.length - 1) BIGRAMS.add(c + cps[i + 1])
  })
}
console.log(`换前换后有差的段:${changed.length}(${[...new Set(changed.map((x) => x.file))].join('、')})`)

// 窗口 w(换前)在哪些段里 → 各段的换后窗口。换后窗口由「同一段里 w 前后的锚字」定位:取 w 在段内的起点 s,
// 换前段 [0,s) 与 [s+|w|, end) 在换后段里对应的前缀 / 后缀长度不定(吃空格、并双标点),故改用逐字对齐:
// 把换前段与换后段按「汉字序列相同」对齐(只有标点与空格会变),窗口首尾各取其第一个 / 最后一个汉字的位置投过去。
function alignHan(a, b) {
  // 返回 a 中每个汉字下标 → b 中对应汉字下标
  const ia = [], ib = []
  for (let i = 0; i < a.length; i++) if (HAN.test(a[i]) || /[\uD800-\uDBFF]/.test(a[i])) ia.push(i)
  for (let i = 0; i < b.length; i++) if (HAN.test(b[i]) || /[\uD800-\uDBFF]/.test(b[i])) ib.push(i)
  if (ia.length !== ib.length) return null
  return new Map(ia.map((x, k) => [x, ib[k]]))
}
function mapWindow(w) {
  const outs = new Set()
  for (const x of changed) {
    for (let s = x.oldP.indexOf(w); s >= 0; s = x.oldP.indexOf(w, s + 1)) {
      const m = alignHan(x.oldP, x.newP)
      if (!m) { outs.add(null); continue }
      const e = s + w.length
      // 窗口里第一个 / 最后一个汉字,投到换后段;两端露在汉字外的标点按「所在标点串」对应:
      // 该串换前换后等长(一字换一字)就取同样个数,不等长(吃空格、并双标点)则须窗口含整串,取换后整串,否则判不了。
      let h1 = s; while (h1 < e && !m.has(h1)) h1++
      let h2 = e - 1; while (h2 >= s && !m.has(h2)) h2--
      if (h1 > h2) { outs.add(null); continue }
      const n1 = m.get(h1), n2 = m.get(h2)
      const newHan = new Set(m.values())
      // 前端:换前 [p0, h1) 是 h1 前的整段非汉字串,窗口取了其中末 (h1 - s) 个
      let p0 = h1; while (p0 > 0 && !m.has(p0 - 1)) p0--
      let q0 = n1; while (q0 > 0 && !newHan.has(q0 - 1)) q0--
      const oldLead = x.oldP.slice(p0, h1), newLead = x.newP.slice(q0, n1), takeL = h1 - s
      let lead
      if (!takeL) lead = ''
      else if (oldLead.length === newLead.length) lead = newLead.slice(newLead.length - takeL)
      else if (takeL === oldLead.length) lead = newLead
      else { outs.add(null); continue }
      // 后端
      let p1 = h2 + 1; while (p1 < x.oldP.length && !m.has(p1)) p1++
      let q1 = n2 + 1; while (q1 < x.newP.length && !newHan.has(q1)) q1++
      const oldTail = x.oldP.slice(h2 + 1, p1), newTail = x.newP.slice(n2 + 1, q1), takeR = e - h2 - 1
      let tail
      if (!takeR) tail = ''
      else if (oldTail.length === newTail.length) tail = newTail.slice(0, takeR)
      else if (takeR === oldTail.length) tail = newTail
      else { outs.add(null); continue }
      outs.add(lead + x.newP.slice(n1, n2 + 1) + tail)
    }
  }
  const ok = [...outs].filter((v) => v != null)
  return ok.length === 1 ? ok : [...outs]
}

const report = { changed: [], unresolved: [] }
function syncString(s, where, key) {
  if (!HW.test(s) || !changed.length) return s
  const cps = [...s]
  const isAnchor = ANCHOR_KEYS.has(key)
  let out = s
  const done = new Set()
  for (let k = 0; k < cps.length; k++) {
    if (!HW.test(cps[k])) continue
    const win = (l, r) => cps.slice(k - l, k + r + 1).join('')
    if (!(k > 0 && BIGRAMS.has(cps[k - 1] + cps[k])) && !(k < cps.length - 1 && BIGRAMS.has(cps[k] + cps[k + 1]))) continue
    let L = 0, R = 0
    if (k > 0 && OLD.includes(win(1, 0))) L = 1
    if (k < cps.length - 1 && OLD.includes(win(L, 1))) R = 1
    if (!L && !R) continue
    let grew = true
    while (grew) {
      grew = false
      if (k - L - 1 >= 0 && OLD.includes(win(L + 1, R))) { L++; grew = true }
      if (k + R + 1 < cps.length && OLD.includes(win(L, R + 1))) { R++; grew = true }
    }
    const w = win(L, R)
    if (done.has(w)) continue
    const tot = hanCount(w)
    if (tot < (isAnchor && w === s ? 2 : 4)) continue
    const v = mapWindow(w)
    if (v.length !== 1 || v[0] == null) { report.unresolved.push({ where, w, v: v.join(' | ') }); continue }
    if (v[0] === w) continue
    if (!out.includes(w)) continue
    out = out.split(w).join(v[0])
    done.add(w)
  }
  if (out !== s) report.changed.push({ where, from: s, to: out })
  return out
}

function walk(node, where, key = '') {
  if (Array.isArray(node)) return node.map((x, i) => walk(x, `${where}[${i}]`, key))
  if (node && typeof node === 'object') {
    const o = {}
    for (const [k, v] of Object.entries(node)) o[k] = SKIP_KEYS.has(k) ? v : walk(v, `${where}.${k}`, k)
    return o
  }
  if (typeof node === 'string') return syncString(node, where, key)
  return node
}

function serialize(raw, data) {
  const indent = /^\{\n( +)"/.exec(raw)?.[1]?.length ?? (/^\[\n( +)/.exec(raw)?.[1]?.length ?? 0)
  const back = (d) => JSON.stringify(d, null, indent || undefined) + (raw.endsWith('\n') ? '\n' : '')
  if (back(JSON.parse(raw)) !== raw) return null
  return back(data)
}

// 下游:src/data 下除 classics / rhyme / bookSizes 之外的全部 json,及书桌真源、名句选目
const SKIP_DIR = /\/(classics|rhyme)\//
const files = []
const scan = (d) => {
  for (const e of fs.readdirSync(rel(d), { withFileTypes: true })) {
    const p = `${d}/${e.name}`
    if (e.isDirectory()) scan(p)
    else if (e.name.endsWith('.json') && !SKIP_DIR.test(p + '/') && !SKIP_DIR.test(p)) files.push(p)
  }
}
scan('src/data')
for (const d of ['scripts/authored/desk-study', 'scripts/authored/desk-base', 'scripts/authored/mingju-extra']) if (fs.existsSync(rel(d))) scan(d)

const plan = []
for (const f of files) {
  if (/\/classics\//.test(f) || /-translations\.json$/.test(f)) continue
  const raw = fs.readFileSync(rel(f), 'utf8')
  if (!HW.test(raw)) continue
  const before = report.changed.length
  const data = walk(JSON.parse(raw), f)
  if (report.changed.length > before) plan.push({ f, raw, data, n: report.changed.length - before })
}

for (const p of plan) console.log(`  ${String(p.n).padStart(4)} 串  ${p.f}`)
if (process.argv.includes('--samples')) for (const c of report.changed) console.log(`  ${c.where}\n    ${c.from.slice(0, 80)}\n  → ${c.to.slice(0, 80)}`)
if (report.unresolved.length) {
  console.log(`未改 ${report.unresolved.length} 处(换后窗口不唯一或对不上,人看):`)
  for (const u of report.unresolved.slice(0, 60)) console.log(`  ${u.where}: 「${u.w}」→ ${u.v}`)
}
if (WRITE) {
  for (const p of plan) {
    let out = serialize(p.raw, p.data)
    if (out == null) {
      // 不能原样往返(整数键被 JSON.parse 挪前等):改在原文上逐串替换,每串须恰命中一处 JSON 字面量
      out = p.raw
      for (const c of report.changed.filter((x) => x.where.startsWith(p.f + '.') || x.where.startsWith(p.f + '['))) {
        const a = JSON.stringify(c.from).slice(1, -1), b = JSON.stringify(c.to).slice(1, -1)
        const k = out.split(`"${a}"`).length - 1
        if (k < 1) { console.error(`${p.f}: 逐串替换未命中 ${c.where}`); process.exitCode = 1; continue }
        out = out.split(`"${a}"`).join(`"${b}"`)
      }
      console.log(`  ${p.f}: 不能原样往返,改用逐串替换`)
    }
    fs.writeFileSync(rel(p.f), out)
  }
  console.log('已落盘。接着:npm run check-data、npm run check-links、node scripts/build-study-assets.mjs、node scripts/build-base-assets.mjs')
}
