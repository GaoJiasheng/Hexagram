// 观象 · 书桌:生成「读法包」v1(格式 docs/desk-reading-spec.md §1)。 node scripts/desk/build-study.mjs [id…]
//   真源:scripts/authored/desk-study/<id>.json(人写;plan.json 是分类表,跳过)
//       + scripts/authored/desk-study/derived/<id>/*.json(各书派生脚本产出、人核过的部分,可没有)
//   → 合并、过闸(check-desk-study.mjs)→ scripts/.cache/desk-study/<id>.study.json(以后发布用)
//   内置六本另写一份 apps/desk/Desk/Study/<id>.study.json(入库;App 构建时当资源带上)。
// 周易另有三步(第一期起就有,照旧):卡里引文按 eg.src 回查站内原文、文言分节校验、各卦提要(src/data/yijing/hexagrams.json)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkStudy, loadBookPack, TOP_KEYS, STUDY_CACHE } from './check-desk-study.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const AUTHORED = 'scripts/authored/desk-study'
const BUNDLED = ['daodejing', 'lunyu', 'sunzi', 'guiguzi', 'zhuangzi', 'yijing']
const SKIP = new Set(['plan.json'])

// —— 周易特有的三步 ——
function yijingExtras(src, err) {
  const Y = 'src/data/yijing'
  const hexes = read(`${Y}/hexagrams.json`)
  const classic = (slug) => read(`${Y}/classics/${slug}.json`).chapters.flatMap((c) => c.paragraphs.map((p) => (typeof p === 'string' ? p : p.original))).join('\n')
  // 出处键:十翼的 slug,或 hex:<卦序>:<部位>(judgment / tuan / daxiang / l1…l6)
  const textOf = (key) => {
    const m = /^hex:(\d+):(\w+)$/.exec(key)
    if (!m) return classic(key)
    const h = hexes.find((x) => x.id === Number(m[1]))
    if (!h) return ''
    const part = m[2]
    if (/^l[1-6]$/.test(part)) return h.lines[Number(part[1]) - 1].original
    return h[part]?.original || ''
  }

  const cards = {}
  for (const [key, c] of Object.entries(src.cards)) {
    if (c.same) { if (!src.cards[c.same]) err(`卡 ${key}:same 指向的 ${c.same} 不存在`); cards[key] = { same: c.same }; continue }
    for (const f of ['name', 'layer', 'kicker', 'brief']) if (!c[f]) err(`卡 ${key}:缺 ${f}`)
    if (!src.layers[c.layer]) err(`卡 ${key}:层 ${c.layer} 没定义`)
    if (!Array.isArray(c.body) || !c.body.length) err(`卡 ${key}:缺正文`)
    const out = { name: c.name, layer: c.layer, kicker: c.kicker, brief: c.brief, body: c.body }
    if (c.intro) out.intro = c.intro
    if (c.eg) {
      for (const s of c.eg.src || []) if (!textOf(s).includes(c.eg.q)) err(`卡 ${key}:引文「${c.eg.q}」不是 ${s} 原文的子串`)
      if (!(c.eg.src || []).length) err(`卡 ${key}:引文没标出处`)
      out.eg = { q: c.eg.q, from: c.eg.from }
    }
    cards[key] = out
  }

  const wenyan = {}
  for (const [no, w] of Object.entries(src.wenyan || {})) {
    const h = hexes.find((x) => x.id === Number(no))
    const n = h?.extra?.wenyan?.length || 0
    if (!n) { err(`文言分节:第 ${no} 卦没有文言`); continue }
    let prev = -1
    for (const [i, t] of w.groups) {
      if (!(i > prev && i < n)) err(`文言分节:第 ${no} 卦的段下标 ${i} 不对(共 ${n} 段,须递增)`)
      if (!t) err(`文言分节:第 ${no} 卦第 ${i} 段的节名空`)
      prev = i
    }
    if (w.groups[0]?.[0] !== 0) err(`文言分节:第 ${no} 卦须从第 0 段起`)
    wenyan[no] = { note: w.note, groups: w.groups.map(([i, t]) => ({ at: i, title: t })) }
  }

  const gua = {}
  for (const h of hexes) {
    if (!h.summary) err(`第 ${h.id} 卦没有提要`)
    gua[String(h.id)] = { summary: h.summary }
  }
  if (hexes.length !== 64) err(`hexagrams.json 有 ${hexes.length} 卦`)
  return { cards, wenyan, gua }
}

// —— 合并:人写的为底,派生片段补进来;同一个键两边都写了算错(免得静默覆盖人核过的字)——
const MAP_KEYS = ['layers', 'cards', 'sets', 'speakers', 'skeleton']
const LIST_KEYS = ['xrefs', 'recite', 'quiz', 'paths']
function merge(base, part, where, err) {
  for (const [k, v] of Object.entries(part)) {
    if (k === 'book' || k === 'v') continue
    if (MAP_KEYS.includes(k)) {
      base[k] ??= {}
      for (const [kk, vv] of Object.entries(v)) { if (Object.hasOwn(base[k], kk)) err(`${where}:${k}.${kk} 已有,不覆盖`); else base[k][kk] = vv }
    } else if (LIST_KEYS.includes(k)) base[k] = [...(base[k] || []), ...v]
    else if (k === 'marks') {
      base.marks ??= {}
      for (const [ch, segs] of Object.entries(v)) for (const [seg, m] of Object.entries(segs)) {
        const cur = ((base.marks[ch] ??= {})[seg] ??= {})
        for (const [f, x] of Object.entries(m)) { if (Object.hasOwn(cur, f)) err(`${where}:marks.${ch}.${seg}.${f} 已有,不覆盖`); else cur[f] = x }
      }
    } else if (k === 'outline') { if (base.outline) err(`${where}:outline 已有,不覆盖`); else base.outline = v }
    else err(`${where}:不认识的键「${k}」`)
  }
}

// 产出的键次序固定(book、v 在前),内容一样则文件一样
const ordered = (p) => Object.fromEntries(TOP_KEYS.filter((k) => p[k] !== undefined).map((k) => [k, p[k]]))

// 卡的 eg.src 只是构建期回查用的出处键,不进产出
const stripCards = (cards) => Object.fromEntries(Object.entries(cards || {}).map(([k, c]) => {
  if (!c.eg?.src) return [k, c]
  const { src: _src, ...eg } = c.eg
  return [k, { ...c, eg }]
}))

function build(id) {
  const errs = []
  const err = (m) => errs.push(`${id} · ${m}`)
  const src = read(`${AUTHORED}/${id}.json`)
  if (src.book && src.book !== id) err(`文件名是 ${id},book 写的是 ${src.book}`)
  let out
  if (id === 'yijing') {
    // 周易:输出与第一期逐字一致,只多一个 v
    const x = yijingExtras(src, err)
    out = { book: 'yijing', v: 1, layers: src.layers, cards: x.cards, wenyan: x.wenyan, gua: x.gua }
  } else {
    const { book: _b, v: _v, ...rest } = src
    out = { book: id, v: 1 }
    merge(out, { ...rest, cards: stripCards(rest.cards) }, `${id}.json`, err)
  }
  const dDir = path.join(ROOT, AUTHORED, 'derived', id)
  if (fs.existsSync(dDir)) for (const f of fs.readdirSync(dDir).filter((f) => f.endsWith('.json')).sort()) merge(out, JSON.parse(fs.readFileSync(path.join(dDir, f), 'utf8')), `derived/${id}/${f}`, err)
  out = ordered(out)

  const book = loadBookPack(id)
  let offsite = []
  if (!book) err('清单里没有这本书(public/desk/v1/manifest.json)')
  else {
    const r = checkStudy(out, book)
    errs.push(...r.errors)
    // 周易卡的引文按 eg.src 回查过站内原文,不算站外
    offsite = id === 'yijing' ? [] : r.offsite
  }
  return { out, errs, offsite }
}

const want = process.argv.slice(2)
const ids = fs.readdirSync(path.join(ROOT, AUTHORED)).filter((f) => f.endsWith('.json') && !SKIP.has(f)).map((f) => f.replace(/\.json$/, '')).sort()
const todo = want.length ? ids.filter((i) => want.includes(i)) : ids
for (const w of want) if (!ids.includes(w)) { console.error(`✗ 没有 ${AUTHORED}/${w}.json`); process.exit(1) }

let failed = false
const results = todo.map((id) => [id, build(id)])
for (const [, r] of results) if (r.errs.length) { failed = true; console.error(r.errs.map((e) => '✗ ' + e).join('\n')) }
if (failed) process.exit(1)   // 有一本不过就一本都不写

fs.mkdirSync(STUDY_CACHE, { recursive: true })
for (const [id, { out, offsite }] of results) {
  const text = JSON.stringify(out, null, 1) + '\n'
  fs.writeFileSync(path.join(STUDY_CACHE, `${id}.study.json`), text)
  const dests = [path.relative(ROOT, path.join(STUDY_CACHE, `${id}.study.json`))]
  if (BUNDLED.includes(id)) {
    const f = `apps/desk/Desk/Study/${id}.study.json`
    fs.mkdirSync(path.join(ROOT, path.dirname(f)), { recursive: true })
    fs.writeFileSync(path.join(ROOT, f), text)
    dests.push(f)
  }
  const n = (k) => Object.keys(out[k] || {}).length
  const realCards = Object.values(out.cards || {}).filter((c) => !c.same).length
  const extra = id === 'yijing' ? ` · 文言分节 ${n('wenyan')} 卦 · 提要 ${n('gua')} 卦` : ''
  console.log(`✓ ${id} · 说明卡 ${realCards} 张 · 标记 ${Object.values(out.marks || {}).reduce((a, s) => a + Object.keys(s).length, 0)} 段 · 汇读 ${n('sets')} 组${extra} → ${dests.join(' , ')}`)
  for (const o of offsite) console.log(`  · 站外引文待人核:卡 ${o.card}「${o.q}」(${o.from})`)
}
