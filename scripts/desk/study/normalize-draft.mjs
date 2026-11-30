#!/usr/bin/env node
// 观象 · 书桌:把各书代理起草的读法包草稿转成正式格式(docs/desk-reading-spec.md §1)。
//   node scripts/desk/study/normalize-draft.mjs <id> [--dry]
//   读 scripts/authored/desk-study/drafts/<id>.json → 写 scripts/authored/desk-study/<id>.json(--dry 不写),再过一遍闸。
//   幂等:正式格式的输入原样过。草稿文件本身不动。
//
// 转换(旧写法 → 正式):
//   · skeleton 步的 items(单组列举)→ lists: [{title: 步名, items}];已是 lists 的不动。步的 note → gist(没有 gist 时)。
//   · marks:节的起点段上与 open 一一对应的 card / label(写成字符串或数组都算)去掉——节卡按节键找,节名取卡的 name。
//     对应的卡键若与节键不同(庄子 s-paoding ↔ story:paoding),卡改名为节键,全包引用跟着改;
//     段名与卡名不一致的列出来(以卡名为准)。
//   · outline.groups(论语孔门四科)、outline.fables(庄子寓言目录)→ 顶层 indexes。
//     寓言条目只留 title / at / card / tags(母题);part、pian(由章号可知)、end(故事节的 close 已有)、id 丢掉。
//   · paths[].rule 写成一句说明文字的:按字面判成 story / monologue / dialogue,说明文字丢掉(列出来)。
//   · 汇读条目的 story 只写故事 id 的(paoding)补成节键(story:paoding)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkStudy, loadBookPack, TOP_KEYS, PATH_RULES } from '../check-desk-study.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const DIR = path.join(ROOT, 'scripts/authored/desk-study')

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const id = args.find((a) => !a.startsWith('--'))
if (!id) { console.error('用法:node scripts/desk/study/normalize-draft.mjs <id> [--dry]'); process.exit(2) }
const src = path.join(DIR, 'drafts', `${id}.json`)
if (!fs.existsSync(src)) { console.error(`✗ 没有 ${path.relative(ROOT, src)}`); process.exit(2) }

const draft = JSON.parse(fs.readFileSync(src, 'utf8'))
const notes = []          // 做了取舍、须人看的
const did = []            // 机械做了什么
const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x])
const one = (a) => (a.length === 1 ? a[0] : a)

const out = structuredClone(draft)

// —— 1 骨架 ——
let nItems = 0, nNote = 0
for (const sk of Object.values(out.skeleton || {})) for (const st of sk.steps || []) {
  if (st.items && !st.lists) { st.lists = [{ title: st.title, items: st.items }]; nItems++ }
  if (st.items) delete st.items
  if (st.note != null && st.gist == null) { st.gist = st.note; nNote++ }
  if (st.note != null && st.gist === st.note) delete st.note
  else if (st.note != null) notes.push(`skeleton 步「${st.title}」既有 gist 又有 note,note 留着(闸不认,须人定)`)
}
if (nItems) did.push(`骨架:${nItems} 步的 items 改成 lists(组名取步名)`)
if (nNote) did.push(`骨架:${nNote} 步的 note 改名 gist(闸限 30 字)`)

// —— 2 节的起点段:去掉与 open 对应的 card / label,卡键统一成节键 ——
const rename = new Map()   // 旧卡键 → 节键
let nStrip = 0
for (const [ch, segs] of Object.entries(out.marks || {})) for (const [seg, m] of Object.entries(segs)) {
  const opens = arr(m.open)
  if (!opens.length || m.card == null) continue
  const cards = arr(m.card), labels = arr(m.label)
  if (cards.length !== opens.length) {
    notes.push(`marks.${ch}.${seg}:open ${opens.length} 个、card ${cards.length} 个,对不上,没动`)
    continue
  }
  for (const [i, ck] of cards.entries()) {
    const sk = opens[i]
    const c = out.cards?.[ck] ?? out.cards?.[sk]
    if (ck !== sk) {
      if (rename.has(ck) && rename.get(ck) !== sk) notes.push(`卡 ${ck} 同时是节 ${rename.get(ck)} 与 ${sk} 的卡,只改名为前一个`)
      else rename.set(ck, sk)
    }
    if (labels[i] != null && c && labels[i] !== c.name) notes.push(`marks.${ch}.${seg}:段名「${labels[i]}」与卡名「${c.name}」不一致,以卡名为准`)
    if (!c) notes.push(`marks.${ch}.${seg}:节 ${sk} 的卡 ${ck} 没定义`)
  }
  delete m.card
  if (labels.length === opens.length || labels.length === 0) delete m.label
  else { m.label = one(labels); notes.push(`marks.${ch}.${seg}:段名 ${labels.length} 个与节 ${opens.length} 个对不上,段名留着`) }
  m.open = one(opens)
  if (m.close != null) m.close = one(arr(m.close))
  nStrip++
}
if (nStrip) did.push(`marks:${nStrip} 个节起点段去掉同段的 card / label(节卡按节键找、节名取卡名)`)

// 卡改名,全包引用跟着改
if (rename.size) {
  const r = (k) => (typeof k === 'string' && rename.has(k) ? rename.get(k) : k)
  const cards = {}
  for (const [k, c] of Object.entries(out.cards || {})) {
    const nk = r(k)
    if (nk !== k && Object.hasOwn(out.cards, nk)) { notes.push(`卡 ${k} 要改名为 ${nk},但 ${nk} 已有,没改`); cards[k] = c; rename.delete(k); continue }
    cards[nk] = c
  }
  out.cards = cards
  for (const c of Object.values(out.cards)) { if (c.see) c.see = c.see.map(r); if (c.same) c.same = r(c.same) }
  for (const l of Object.values(out.layers || {})) if (l.card) l.card = r(l.card)
  for (const s of Object.values(out.sets || {})) if (s.card) s.card = r(s.card)
  for (const s of Object.values(out.speakers || {})) if (s.card) s.card = r(s.card)
  for (const segs of Object.values(out.marks || {})) for (const m of Object.values(segs)) if (typeof m.card === 'string') m.card = r(m.card)
  const walk = (ns) => { for (const n of ns || []) { if (n.card) n.card = r(n.card); walk(n.children) } }
  walk(out.outline?.nodes)
  for (const g of out.outline?.groups || []) if (g.card) g.card = r(g.card)
  for (const f of out.outline?.fables || []) if (f.card) f.card = r(f.card)
  for (const ix of out.indexes || []) { if (ix.card) ix.card = r(ix.card); for (const it of ix.items || []) if (it.card) it.card = r(it.card) }
  const eg = [...rename].slice(0, 2).map(([a, b]) => `${a} → ${b}`).join('、')
  did.push(`卡改名 ${rename.size} 张(${eg}…),各处引用跟着改`)
}

// —— 3 第二目录 ——
const indexes = [...(out.indexes || [])]
const ixKeys = new Set(indexes.map((x) => x.key))
const addIndex = (ix) => {
  let k = ix.key, n = 2
  while (ixKeys.has(k)) k = `${ix.key}${n++}`
  ixKeys.add(k)
  indexes.push({ ...ix, key: k })
}
if (out.outline?.groups) {
  for (const [i, g] of out.outline.groups.entries()) {
    const { title, note, at, card, items, key, ...rest } = g
    if (Object.keys(rest).length) notes.push(`outline.groups[${i}] 的 ${Object.keys(rest).join('、')} 丢掉了`)
    addIndex({ key: key || card || `group${i + 1}`, title, ...(note != null && { note }), ...(at && { at }), ...(card && { card }), items: (items || []).map((it) => ({ ...it })) })
  }
  did.push(`outline.groups ${out.outline.groups.length} 组 → indexes(key 取卡键)`)
  delete out.outline.groups
}
if (out.outline?.fables) {
  const fs_ = out.outline.fables
  const sections = new Set(Object.values(out.marks || {}).flatMap((s) => Object.values(s).flatMap((m) => arr(m.open))))
  const items = fs_.map((f) => {
    const card = f.card ?? (out.cards?.[`story:${f.id}`] ? `story:${f.id}` : undefined)
    if (f.id && !sections.has(`story:${f.id}`)) notes.push(`寓言「${f.title}」(${f.id}):marks 里没有节 story:${f.id}`)
    return { title: f.title, ...(f.at && { at: f.at }), ...(card && { card }), ...(f.motifs?.length && { tags: f.motifs }) }
  })
  addIndex({ key: 'fables', title: '寓言目录', note: `${fs_.length} 则，按篇次排；点一则跳到故事起处`, items })
  did.push(`outline.fables ${fs_.length} 则 → indexes「fables」(title / at / card / tags;part、pian、end、id 丢掉,目录名与 note 是本脚本写的)`)
  delete out.outline.fables
}
if (indexes.length) out.indexes = indexes

// —— 4 path 的 rule ——
for (const p of out.paths || []) {
  if (p.rule == null || PATH_RULES.includes(p.rule)) continue
  const t = p.rule
  const k = /故事|寓言/.test(t) ? 'story' : /两个以上|对答|问答/.test(t) ? 'dialogue' : /只有.*开口|独白|一人/.test(t) ? 'monologue' : null
  if (!k) { notes.push(`paths「${p.key}」的 rule「${t}」判不出是哪一种,留着(闸会报)`); continue }
  p.rule = k
  notes.push(`paths「${p.key}」rule 原是一句说明「${t}」→ 判为 ${k},原句丢掉`)
}

// —— 5 汇读条目的 story ——
let nStory = 0
for (const s of Object.values(out.sets || {})) for (const it of s.items || []) {
  if (typeof it.story === 'string' && !it.story.includes(':')) { it.story = `story:${it.story}`; nStory++ }
}
if (nStory) did.push(`汇读条目 story ${nStory} 处补成节键 story:<id>`)

// —— 顶层键排序;不认识的留着让闸报 ——
const unknown = Object.keys(out).filter((k) => !TOP_KEYS.includes(k))
for (const k of unknown) notes.push(`顶层键「${k}」不认识,留着(闸会报)`)
const final = Object.fromEntries([...TOP_KEYS.filter((k) => out[k] !== undefined), ...unknown].map((k) => [k, out[k]]))

// —— 过闸(用 build-study 同一套:层卡展开后的样子)——
const probe = structuredClone(final)
for (const l of Object.values(probe.layers || {})) {
  if (!l.card || !l.chapters) continue
  for (let ch = l.chapters.from; ch <= l.chapters.to; ch++) { const s0 = (((probe.marks ??= {})[ch] ??= {})[0] ??= {}); s0.card ??= l.card }
}
const book = loadBookPack(id)
const { errors, offsite } = book ? checkStudy(probe, book) : { errors: [`${id} · 清单里没有这本书`], offsite: [] }

console.log(`== ${id}${dry ? '(--dry,不写)' : ''}`)
for (const d of did) console.log('  · ' + d)
for (const n of notes) console.log('  ? ' + n)
if (offsite.length) console.log(`  · 站外引文 ${offsite.length} 条待人核`)
if (errors.length) {
  console.log(`  ✗ 过不了闸 ${errors.length} 条:`)
  for (const e of errors.slice(0, 400)) console.log('    ' + e)
  if (errors.length > 400) console.log(`    …另 ${errors.length - 400} 条`)
} else console.log('  ✓ 过闸')

if (!dry) {
  const dest = path.join(DIR, `${id}.json`)
  fs.writeFileSync(dest, JSON.stringify(final, null, 1) + '\n')
  console.log(`  → ${path.relative(ROOT, dest)}`)
}
process.exit(errors.length ? 1 : 0)
