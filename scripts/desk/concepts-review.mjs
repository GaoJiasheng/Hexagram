#!/usr/bin/env node
// 概念表的审订(各组通用的执行;规则一组一份,在 concepts-review/<组>.mjs,由主会话读过 Codex 的初稿后写)。
// Codex 出的初稿 scripts/.desk-concepts/<组>/table.json 只能从「被注得最多的 400 个词」里挑,必有该删的、该并的、漏掉的底座;
// 审订写成可重跑的规则:删(DROP / dropIf)、并(MERGE)、成组立总卡(GROUPS)、补(ADD)、定层级(BASIC)、重连前置(NEEDS_SET / NEEDS_ADD / REWIRE)、
// 找依据时连分名一起搜(ALSO)。只动骨架(id / 名字 / 别称 / 层级 / 前置);卡的内容仍由 Codex 写(concepts-codex.mjs <组> cards)。
//
//   node scripts/desk/concepts-review.mjs <组>          # 读 table.codex.json(初稿,头一次跑时由 table.json 另存)→ 写 table.json
//   node scripts/desk/concepts-review.mjs <组> --dry    # 只报告
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, sanitizeTable } from './concepts-lib.mjs'

const group = process.argv.slice(2).find((a) => !a.startsWith('--'))
if (!group) { console.error('用法:node scripts/desk/concepts-review.mjs <组> [--dry]'); process.exit(2) }
const R = await import(`./concepts-review/${group}.mjs`)
const DROP = R.DROP || new Set(), dropIf = R.dropIf || null, MERGE = R.MERGE || {}, GROUPS = R.GROUPS || [], ADD = R.ADD || [], BASIC = R.BASIC || []
const ALIAS_ADD = R.ALIAS_ADD || {}, NEEDS_SET = R.NEEDS_SET || {}, NEEDS_ADD = R.NEEDS_ADD || {}, ALSO = R.ALSO || {}, REWIRE = { ...(R.REWIRE || {}) }
const DRY = process.argv.includes('--dry')
const DIR = path.join(ROOT, 'scripts/.desk-concepts', group)
const RAW = path.join(DIR, 'table.codex.json'), OUT = path.join(DIR, 'table.json')
if (!fs.existsSync(RAW)) fs.copyFileSync(OUT, RAW)
const table = JSON.parse(fs.readFileSync(RAW, 'utf8'))
let list = table.concepts.map((c) => ({ ...c, aliases: [...(c.aliases || [])], needs: [...(c.needs || [])] }))
const byName = () => new Map(list.map((c) => [c.name, c]))
const get = (name) => { const c = byName().get(name); if (!c) throw new Error('初稿里没有「' + name + '」'); return c }
const has = (name) => byName().has(name)

// ───────── 执行 ─────────
const report = { 删: [], 并: [], 组: [], 补: [], 改层级: [] }
for (const c of list) if ((dropIf && dropIf(c.name)) || DROP.has(c.name)) report.删.push(c.name)
list = list.filter((c) => !((dropIf && dropIf(c.name)) || DROP.has(c.name)))

for (const [name, parts] of Object.entries(MERGE)) {
  const tgt = get(name)
  for (const p of parts) {
    if (!has(p)) continue
    const src = get(p)
    tgt.aliases.push(src.name, ...src.aliases)
    REWIRE[src.id] = tgt.id
    list = list.filter((c) => c !== src)
    report.并.push(p + ' → ' + name)
  }
}
for (const g of GROUPS) {
  const members = g.from.filter(has).map(get)
  const aliases = [...members.flatMap((m) => [m.name, ...m.aliases]), ...g.extra].filter((a, i, arr) => a !== g.name && arr.indexOf(a) === i)
  for (const m of members) if (m.id !== g.id) REWIRE[m.id] = g.id
  list = list.filter((c) => !members.includes(c))
  list.push({ id: g.id, name: g.name, aliases, tier: g.tier, needs: g.needs, why: g.why })
  report.组.push(g.name + ' ← ' + members.map((m) => m.name).join('、'))
}
for (const a of ADD) {
  if (has(a.name)) throw new Error('要补的「' + a.name + '」初稿里已有')
  if (list.some((c) => c.id === a.id)) throw new Error('id 撞了:' + a.id)
  list.push({ ...a }); report.补.push(a.name)
}
for (const [name, as] of Object.entries(ALIAS_ADD)) for (const a of as) get(name).aliases.push(a)
// 前置重连:被并 / 被删的 id 指到新去处;指不到的由 sanitizeTable 去掉
for (const c of list) c.needs = c.needs.map((n) => REWIRE[n] || n).filter((n, i, arr) => n !== c.id && arr.indexOf(n) === i)
for (const [name, needs] of Object.entries(NEEDS_SET)) if (has(name)) get(name).needs = needs
for (const [id, names] of Object.entries(NEEDS_ADD)) for (const n of names) if (has(n)) { const c = get(n); if (!c.needs.includes(id)) c.needs.unshift(id) }
for (const c of list) {
  const want = BASIC.includes(c.name) ? 'basic' : 'concept'
  if (c.tier !== want) { report.改层级.push(c.name + ' ' + c.tier + '→' + want); c.tier = want }
}
for (const n of BASIC) if (!has(n)) throw new Error('底座里的「' + n + '」不在表里')
// 底座排前(按 BASIC 的次序),其余按原次序
const order = new Map(BASIC.map((n, i) => [n, i]))
list.sort((a, b) => (order.get(a.name) ?? 999) - (order.get(b.name) ?? 999))

const { list: clean, log } = sanitizeTable(list)
// 底座不许靠非底座;每条前置至多 3 个
const tierOf = Object.fromEntries(clean.map((c) => [c.id, c.tier]))
const bad = clean.filter((c) => c.tier === 'basic' && c.needs.some((n) => tierOf[n] !== 'basic')).map((c) => c.name)
if (bad.length) throw new Error('底座卡的前置里有非底座:' + bad.join('、'))
for (const c of clean) if (c.needs.length > 3) c.needs = c.needs.slice(0, 3)
for (const c of clean) if (ALSO[c.name]) c.also = ALSO[c.name]
for (const n of Object.keys(ALSO)) if (!clean.some((c) => c.name === n)) throw new Error('ALSO 里的「' + n + '」不在表里')

for (const [k, v] of Object.entries(report)) console.log(`${k} ${v.length}:${v.join(' · ')}`)
console.log('校验调整', JSON.stringify(log))
console.log(`初稿 ${table.concepts.length} → 审订后 ${clean.length}(basic ${clean.filter((c) => c.tier === 'basic').length} · concept ${clean.filter((c) => c.tier === 'concept').length})`)
if (!DRY) {
  fs.writeFileSync(OUT, JSON.stringify({ ...table, concepts: clean, reviewed: `主会话审订(scripts/desk/concepts-review/${group}.mjs)`, sanitized: log }, null, 2) + '\n')
  console.log('→', path.relative(ROOT, OUT))
}
