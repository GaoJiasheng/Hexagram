#!/usr/bin/env node
// 概念层 · 入库(docs/desk-reading-spec.md §6.5)。
//   node scripts/desk/concepts-apply.mjs <批次> [--unverified] [--dry]
// 把 scripts/.desk-concepts/<批次>/cards/out/*.json(**只取核过的**:cards/verify-state.json 里 status 为 ok / restored 的;
// --unverified 连没核过的也取)并进真源 scripts/authored/desk-base/<批次>.json(已有的保留、同 id 的覆写;没有这份真源就新建),
// 再把整份过一遍 checkBase(前置指向还没有卡的概念时,先摘掉那条前置,卡写全后重跑 apply 按 table.json 补回):不合的卡(按报错里的 concepts.<id> / allusions.<id> 认)连同指向它的 needs 一并摘出来、列在报告里,
// 其余的写盘。--dry 只报数不写。
//   概念批次:卡 = 概念条目(table.json:id / name / aliases / tier / needs)+ out(brief / body / rules / eg / cites / schools / origin / calc / widget)。
//   出典批次:table.json 里「出处在书桌里」的典故直接入(name / from / at / uses),「出处在站外」的取 out 的 story 一并入。
import fs from 'node:fs'
import path from 'node:path'
import { checkBase, gatherDaodu, BASE_SRC } from './check-desk-base.mjs'
import { ROOT, workDir, batchOf, getBook, chronological } from './concepts-lib.mjs'

const argv = process.argv.slice(2)
const key = argv.find((a) => !a.startsWith('--'))
const DRY = argv.includes('--dry'), UNVERIFIED = argv.includes('--unverified')
if (!key) { console.error('用法: node scripts/desk/concepts-apply.mjs <批次> [--unverified] [--dry]'); process.exit(2) }
const batch = batchOf(key)
const WORK = workDir(key)
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const tf = path.join(WORK, 'table.json')
if (!fs.existsSync(tf)) { console.error(`✗ 没有 ${path.relative(ROOT, tf)}`); process.exit(2) }
const table = readJson(tf)
const vf = path.join(WORK, 'cards/verify-state.json')
const vstate = fs.existsSync(vf) ? readJson(vf) : {}
const outOf = (id) => { const f = path.join(WORK, 'cards/out', `${id}.json`); return fs.existsSync(f) ? readJson(f) : null }
const verified = (id) => UNVERIFIED || ['ok', 'restored'].includes(vstate[id]?.status)

const srcFile = path.join(BASE_SRC, `${key}.json`)
const pack = fs.existsSync(srcFile) ? readJson(srcFile) : { group: key, v: 1, books: chronological(batch.books) }
pack.group = key; pack.v = 1
if (!pack.books) pack.books = chronological(batch.books)
const rep = { added: 0, replaced: 0, skippedNoOut: 0, skippedUnverified: 0, dropped: [] }

if (table.kind === 'concept') {
  pack.concepts ??= {}
  for (const e of table.concepts) {
    const out = outOf(e.id)
    if (!out) { rep.skippedNoOut++; continue }
    if (!verified(e.id)) { rep.skippedUnverified++; continue }
    const card = { name: e.name, ...(e.aliases?.length ? { aliases: e.aliases } : {}), tier: e.tier, brief: out.brief, ...(out.body ? { body: out.body } : {}), ...(e.needs?.length ? { needs: e.needs } : {}) }
    for (const k of ['rules', 'eg', 'cites', 'schools', 'origin', 'calc', 'widget']) if (out[k] != null) card[k] = out[k]
    if (pack.concepts[e.id]) rep.replaced++; else rep.added++
    pack.concepts[e.id] = card
  }
} else {
  pack.allusions ??= {}
  for (const a of table.allusions) {
    const entry = { name: a.name, from: a.from }
    if (a.at) entry.at = a.at
    if (a.offsite) {
      const out = outOf(a.id)
      if (!out) { rep.skippedNoOut++; continue }
      if (!verified(a.id)) { rep.skippedUnverified++; continue }
      entry.story = out.story
    }
    if (a.uses?.length) entry.uses = a.uses
    if (pack.allusions[a.id]) rep.replaced++; else rep.added++
    pack.allusions[a.id] = entry
  }
}

// 前置还没有卡的(表里有、卡还没写 / 没核过):先把那一条前置摘掉再过闸,下次入库(卡写全后)会按表补回来
let pending = 0
if (pack.concepts) for (const c of Object.values(pack.concepts)) if (c.needs) {
  const keep = c.needs.filter((n) => pack.concepts[n])
  pending += c.needs.length - keep.length
  if (keep.length) c.needs = keep; else delete c.needs
}
// 整份过闸;不合的卡摘出来(最多摘 6 轮:摘一张可能让指向它的 needs 失效)
const daodu = () => gatherDaodu(batch.group, pack.books)
for (let round = 0; round < 6; round++) {
  const { errors } = checkBase(pack, { books: getBook, daodu })
  if (!errors.length) break
  const bad = new Set()
  for (const e of errors) {
    const m = /(concepts|allusions)\.([a-z0-9]+)/.exec(e)
    if (m) bad.add(`${m[1]}.${m[2]}`)
    else { console.error('✗ ' + e); console.error('✗ 不是某一张卡的问题,没法自动摘,不写盘'); process.exit(1) }
  }
  for (const b of bad) {
    const [f, id] = b.split('.')
    const why = errors.filter((e) => e.includes(`${f}.${id}`)).map((e) => e.replace(/^.*? · /, '')).slice(0, 2).join(' | ')
    rep.dropped.push(`${id}:${why}`)
    delete pack[f][id]
    if (f === 'concepts') for (const c of Object.values(pack.concepts)) if (c.needs) { c.needs = c.needs.filter((n) => n !== id); if (!c.needs.length) delete c.needs }
  }
}
const final = checkBase(pack, { books: getBook, daodu })
if (final.errors.length) { final.errors.forEach((e) => console.error('✗ ' + e)); console.error('✗ 摘了六轮仍不过,不写盘'); process.exit(1) }
const n = Object.keys(pack.concepts || pack.allusions || {}).length
if (!DRY) { fs.mkdirSync(BASE_SRC, { recursive: true }); fs.writeFileSync(srcFile, JSON.stringify(pack, null, 2) + '\n') }
console.log(`${key}:新增 ${rep.added} · 覆写 ${rep.replaced} · 没有输出 ${rep.skippedNoOut} · 没核过 ${rep.skippedUnverified} · 摘出 ${rep.dropped.length} · 前置暂缺而先摘掉的 ${pending} 条 · 真源现有 ${n} 张${DRY ? ' · [--dry 未写]' : ` → ${path.relative(ROOT, srcFile)}`}`)
for (const d of rep.dropped) console.log(`  摘出 ${d}`)
