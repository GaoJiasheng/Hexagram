#!/usr/bin/env node
// 各组站内延伸(src/data/<组>/yanyi.json,人工内容)里的半角标点转全角(2026-12-07,书桌第一轮复走「交主会话」第 1 条)。
//
//   node scripts/widen-yanyi-punct.mjs           只列清单
//   node scripts/widen-yanyi-punct.mjs --write   落盘
//
// 规则见 scripts/lib/punct-width.mjs 的 widenProse(西文 / 拼音 / 梵语旁的不动、括号成对转)。另加一道护栏:
// 半角符号连同左右各 3 字若是某书原文的子串(延伸照录原文里仍留的半角,如唐诗诗题「《送别 (下马饮君酒)》」),不动。
// 逐文件核:去掉全部标点与空白后与改前逐字相等;JSON 结构(键、数组长度)不变;按原文件缩进写回。
// debates/yanyi.json 是争鸣「言与意」一辩(不是延伸),其 point / gloss 等我方行文同样转,cite 等引原文的字段不动。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { widenProse } from './lib/punct-width.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WRITE = process.argv.includes('--write')
const rel = (f) => path.join(ROOT, f)

const groups = fs.readdirSync(rel('src/data')).filter((g) => fs.existsSync(rel(`src/data/${g}/yanyi.json`)))
const files = groups.map((g) => `src/data/${g}/yanyi.json`)

// 原文池:全部 classics 的 original
const ORIG = []
for (const g of fs.readdirSync(rel('src/data'))) {
  const d = rel(`src/data/${g}/classics`)
  if (!fs.existsSync(d)) continue
  for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.json'))) {
    const j = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))
    for (const c of j.chapters || []) for (const p of c.paragraphs || []) if (/[,;:?!()]/.test(p.original)) ORIG.push(p.original)
  }
}
const POOL = ORIG.join('\u0001')
const protect = (cps, i) => POOL.includes(cps.slice(Math.max(0, i - 3), i + 4).join(''))

const SKIP_KEYS = new Set(['cite', 'quote', 'k', 'kw', 'original', 'svg'])
const strip = (s) => s.replace(/[\s\p{P}\p{S}]/gu, '')
let total = 0
const keptAll = []
for (const f of files) {
  const raw = fs.readFileSync(rel(f), 'utf8')
  const data = JSON.parse(raw)
  let n = 0
  const walk = (node, key, where) => {
    if (Array.isArray(node)) return node.map((x, i) => walk(x, key, `${where}[${i}]`))
    if (node && typeof node === 'object') {
      const o = {}
      for (const [k, v] of Object.entries(node)) o[k] = SKIP_KEYS.has(k) ? v : walk(v, k, `${where}.${k}`)
      return o
    }
    if (typeof node !== 'string' || !/[,;:?!()]/.test(node)) return node
    const r = widenProse(node, { protect })
    if (strip(r.text) !== strip(node)) throw new Error(`${f}${where}: 去标点后文字有变`)
    n += r.n
    for (const k of r.kept) keptAll.push(`${f}${where}: ${k}`)
    return r.text
  }
  const next = walk(data, '', '')
  const indent = /^\{\n( +)"/.exec(raw)?.[1]?.length ?? 2
  const back = (d) => JSON.stringify(d, null, indent) + (raw.endsWith('\n') ? '\n' : '')
  if (n && back(data) !== raw) throw new Error(`${f}: 不能原样往返`)
  const out = back(next)
  // 结构核对:键与长度不变
  const shape = (d) => JSON.stringify(d, (k, v) => (typeof v === 'string' ? strip(v) : v))
  if (shape(next) !== shape(data)) throw new Error(`${f}: 结构或文字有变`)
  console.log(`${String(n).padStart(6)}  ${f}`)
  total += n
  if (WRITE && n && out !== raw) fs.writeFileSync(rel(f), out)
}
console.log(`合计 ${total} 处${WRITE ? '(已落盘)' : '(未落盘,加 --write)'}`)
console.log(`未转 ${keptAll.length} 处(西文括号 / 落单括号 / 原文窗口):`)
for (const k of keptAll) console.log('  ' + k)
