#!/usr/bin/env node
// 概念卡里我方文字的半角标点 → 全角(Claude 代理写文件时工具链常把全角逗号、分号、冒号写成半角;Codex 那条线没有这个毛病)。
// 只动 brief / body / 各条 note / schools.name / origin.text / story;落点的 k 与 origin.quotes 是原文子串,不动。紧挨着汉字或中文标点的才换。
//   node scripts/desk/concepts-fullwidth.mjs <组> [--dry]      # 改 scripts/.desk-concepts/<组>/cards/out/*.json(不含 .draft.)
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './concepts-lib.mjs'
const group = process.argv.slice(2).find((a) => !a.startsWith('--')), DRY = process.argv.includes('--dry')
if (!group) { console.error('用法:node scripts/desk/concepts-fullwidth.mjs <组> [--dry]'); process.exit(2) }
const MAP = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！', '(': '（', ')': '）' }
const CJK = /[\p{Script=Han}　-〿＀-￯「」『』《》]/u
export function fullwidth(t) {
  if (typeof t !== 'string') return t
  const cs = [...t]
  return cs.map((c, i) => (MAP[c] && ((i > 0 && CJK.test(cs[i - 1])) || (i + 1 < cs.length && CJK.test(cs[i + 1]))) ? MAP[c] : c)).join('')
}
const dir = path.join(ROOT, 'scripts/.desk-concepts', group, 'cards/out')
let files = 0, changed = 0
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && !x.includes('.draft.'))) {
  const p = path.join(dir, f), raw = fs.readFileSync(p, 'utf8'), c = JSON.parse(raw)
  if (c.brief) c.brief = fullwidth(c.brief)
  if (Array.isArray(c.body)) c.body = c.body.map(fullwidth)
  if (Array.isArray(c.story)) c.story = c.story.map(fullwidth)
  for (const k of ['rules', 'cites', 'schools']) if (Array.isArray(c[k])) for (const r of c[k]) if (r && typeof r === 'object') { r.note = fullwidth(r.note); if (r.name) r.name = fullwidth(r.name) }
  if (c.eg && !Array.isArray(c.eg) && typeof c.eg === 'object') c.eg.note = fullwidth(c.eg.note)
  if (c.origin && typeof c.origin === 'object') c.origin.text = fullwidth(c.origin.text)
  const out = JSON.stringify(c, null, 2) + '\n'
  files++
  if (out !== raw) { changed++; if (!DRY) fs.writeFileSync(p, out) }
}
console.log(`${group}:${files} 张,改了 ${changed} 张${DRY ? '(dry)' : ''}`)
