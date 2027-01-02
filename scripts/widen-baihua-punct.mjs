#!/usr/bin/env node
// 白话正文(src/data/<组>/baihua/*.json,我方行文)里的半角标点转全角(2027-01-02)。
//
//   node scripts/widen-baihua-punct.mjs <组> [组…]            只列清单
//   node scripts/widen-baihua-punct.mjs <组> [组…] --write    落盘
//
// 规则同延伸那支(widen-yanyi-punct.mjs → widenProse:西文 / 数字旁的不动、括号成对转),另把成对的直引号「"」配成「」/『』。
// 引文块的 original / translation、svg、小组件参数一律不动。逐段核:去掉标点后与改前逐字相等;按原文件缩进写回。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { widenProse, widenPunct } from './lib/punct-width.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const WRITE = args.includes('--write')
const groups = args.filter((a) => !a.startsWith('--'))
if (!groups.length) { console.error('用法:node scripts/widen-baihua-punct.mjs <组> [组…] [--write]'); process.exit(1) }

const SKIP = new Set(['svg', 'original', 'translation', 'cite', 'widget', 'props', 'params', 'type', 'k', 'kw', 'key', 'id', 'href'])
const strip = (s) => s.replace(/[\s\p{P}\p{S}]/gu, '')
let total = 0
const kept = []
for (const g of groups) {
  const dir = path.join(ROOT, 'src/data', g, 'baihua')
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const file = path.join(dir, f)
    const raw = fs.readFileSync(file, 'utf8')
    const data = JSON.parse(raw)
    const indent = /^\{\n( +)"/.exec(raw)?.[1]?.length ?? 0
    const back = (d) => JSON.stringify(d, null, indent) + (raw.endsWith('\n') ? '\n' : '')
    if (back(data) !== raw) throw new Error(`${g}/${f}: 按原缩进写不回原样,先查格式`)
    let n = 0
    const walk = (x, where) => {
      if (Array.isArray(x)) return x.map((y, i) => walk(y, `${where}[${i}]`))
      if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, SKIP.has(k) ? v : walk(v, `${where}.${k}`)]))
      if (typeof x !== 'string' || !/[,;:?!()"]/.test(x) || /^\s*<svg/.test(x)) return x
      const q = /[一-鿿]/.test(x) ? widenPunct(x, '"') : { text: x, n: 0, skipped: [] }
      const r = widenProse(q.text)
      if (strip(r.text) !== strip(x)) throw new Error(`${g}/${f}${where}: 去标点后文字有变`)
      n += q.n + r.n
      for (const s of [...q.skipped, ...r.kept]) kept.push(`${g}/${f}${where}: ${s}`)
      return r.text
    }
    const next = back(walk(data, ''))
    if (n) { console.log(`${g}/${f}: ${n}`); total += n; if (WRITE) fs.writeFileSync(file, next) }
  }
}
console.log(`${WRITE ? '已改' : '要改'} ${total} 处 · 留着没动 ${kept.length} 处`)
for (const k of kept.slice(0, 60)) console.log('  ' + k)
