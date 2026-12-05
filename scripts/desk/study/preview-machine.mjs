#!/usr/bin/env node
// 读法第二轮 · 只有机算部分的预览包(2026-12-05)——Codex 第二轮还没跑,界面单(spec §8.8 W1–W8)先拿机算的那一半开发与验收。
//   node scripts/desk/study/preview-machine.mjs [书…]   不给书 = 第二轮全部二十二本
// 出 scripts/.desk-study/_preview/<书>.json(gitignore,不是真源;真源仍须 Codex 起草 + 人审后才进 scripts/authored/desk-study/)。
// 每本过一遍 checkStudy,有错照报,并修剪到干净(pruneUntilClean)后再写。
import fs from 'node:fs'
import path from 'node:path'
import { CLASSES, CLASS_OF, assemblePack, pruneUntilClean } from '../study-codex.mjs'
import { getBook } from '../concepts-lib.mjs'
import { checkStudy, makeBookGetter } from '../check-desk-study.mjs'
const opts = { books: makeBookGetter() }

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..')
const OUT = path.join(ROOT, 'scripts/.desk-study/_preview')
const ROUND2 = ['D', 'A', 'F', 'G', 'I', 'H'].flatMap((k) => CLASSES[k]).filter((id) => id !== 'zhuangzi' && id !== 'zhouyi' && id !== 'shijing')
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ROUND2
fs.mkdirSync(OUT, { recursive: true })
const empty = { marks: {}, skeleton: {}, topics: [], recite: [], parallel: [], stories: [], thesisHint: {}, newSpeakers: {}, split: new Set() }
for (const id of ids) {
  if (!CLASS_OF[id]) { console.log(`✗ ${id}:不在读法清单里`); continue }
  const authored = path.join(ROOT, 'scripts/authored/desk-study', id + '.json')
  if (fs.existsSync(authored) && !ROUND2.includes(id)) { console.log(`· ${id}:第一轮已转正,跳过`); continue }
  const book = getBook(id)
  if (!book) { console.log(`✗ ${id}:取不到内容包`); continue }
  const { pack, notes } = assemblePack(id, { shape: {}, merged: empty, book })
  const before = checkStudy(pack, book, opts).errors.length
  const clean = pruneUntilClean(pack, book, { opts })
  const p = clean.pack || clean
  const after = checkStudy(p, book, opts).errors
  const f = path.join(OUT, id + '.json')
  fs.writeFileSync(f, JSON.stringify(p))
  const kb = Math.round(fs.statSync(f).size / 1024)
  console.log(`${after.length ? '⚠' : '✓'} ${id}(${CLASS_OF[id]})${kb} KB · 键 ${Object.keys(p).join(' ')} · 闸 ${before}→${after.length}${notes.length ? ' · notes ' + notes.length : ''}`)
  for (const e of after.slice(0, 3)) console.log('    ' + (e.msg || JSON.stringify(e)).slice(0, 160))
}
