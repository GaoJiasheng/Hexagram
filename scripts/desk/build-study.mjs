// 观象 · 书桌:生成随 App 带的「读法包」。 node scripts/desk/build-study.mjs
// 方案 docs/desk-reading-design.md。现在只有周易一本:
//   人写的说明卡 scripts/authored/desk-study/yijing.json(只取站内书级导读、家级导读写过的话)
//   + 各卦的读音之外的一句提要(src/data/yijing/hexagrams.json 的 summary)
//   → apps/desk/Desk/Study/yijing.study.json(入库;App 构建时当资源带上)
// 闸:卡里引的原文(eg.q)必须是所标出处的精确子串;文言分节的段下标必须在该卦文言段数之内。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const errs = []
const err = (m) => errs.push(m)

const Y = 'src/data/yijing'
const src = read('scripts/authored/desk-study/yijing.json')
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

if (errs.length) { console.error(errs.map((e) => '✗ ' + e).join('\n')); process.exit(1) }
const outFile = 'apps/desk/Desk/Study/yijing.study.json'
fs.mkdirSync(path.join(ROOT, path.dirname(outFile)), { recursive: true })
fs.writeFileSync(path.join(ROOT, outFile), JSON.stringify({ book: 'yijing', layers: src.layers, cards, wenyan, gua }, null, 1) + '\n')
console.log(`✓ ${outFile} · 说明卡 ${Object.values(cards).filter((c) => !c.same).length} 张 · 文言分节 ${Object.keys(wenyan).length} 卦 · 提要 ${Object.keys(gua).length} 卦`)
