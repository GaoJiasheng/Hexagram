// 观象 · 书桌:《道德经》读法包的机派生部分。 node scripts/desk/study/derive-daodejing.mjs [--write]
// 规格 docs/desk-reading-spec.md §1、§3.2。
//
// 产出两样:
//   1. 重出句 → xrefs(kind: "echo")。跨章、去标点后连续六字以上相同(同章内的重复不算);
//      相隔不过两三字的几段相同处并成一条(「挫其锐,解其纷/分,和其光,同其尘」)。
//      机械结果人逐条核过:只是虚词套语的进 EXCLUDE;够不上六字而确属重出的进 EXTRA(人补)。
//   2. 概念出处 → sets["concept:<id>"].items。每处一条落点,k 取含这个词的那一小句(标点切开)。
//
// 不带参数:只打印统计与清单,供人核。--write:把结果写进 scripts/authored/desk-study/drafts/daodejing.json
// (只换 xrefs 里 kind 为 echo 的条目与 concept 类 sets 的 items,人写的字段不动)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const MANIFEST_DIR = path.join(ROOT, 'public/desk/v1')
const DRAFT = path.join(ROOT, 'scripts/authored/desk-study/drafts/daodejing.json')

// 书桌内容包(文件名带哈希,取最新的那份)
const packFile = fs.readdirSync(MANIFEST_DIR).filter((f) => /^daodejing\.[0-9a-f]+\.json$/.test(f)).sort().pop()
const pack = JSON.parse(fs.readFileSync(path.join(MANIFEST_DIR, packFile), 'utf8'))
const chapters = pack.chapters

const isHan = (c) => /\p{Script=Han}/u.test(c)
// 小句的切分符:全角半角标点、引号、空格
const BREAK = /[，。；：？！、﹕﹗﹑,.;:?!「」『』\s]/

// ——— 每章去标点后的串,带回指:第 i 个字来自哪一段、段内第几个字 ———
function strip(ch) {
  const chars = []
  const back = []
  ch.segs.forEach((s, seg) => {
    ;[...s.o].forEach((c, off) => {
      if (isHan(c)) { chars.push(c); back.push({ seg, off }) }
    })
  })
  return { text: chars.join(''), back }
}
const S = new Map(chapters.map((c) => [c.no, strip(c)]))

// 去标点串上的 [from, to) 区间 → 落点。跨段时取占字最多的那一段(并列取前),k 是那段里的那一截原文。
function landing(no, from, to) {
  const { back } = S.get(no)
  const count = new Map()
  for (let i = from; i < to; i++) count.set(back[i].seg, (count.get(back[i].seg) || 0) + 1)
  let seg = back[from].seg
  for (const [s, n] of count) if (n > count.get(seg)) seg = s
  const idx = []
  for (let i = from; i < to; i++) if (back[i].seg === seg) idx.push(back[i].off)
  // k 往两头补到小句边界(「以其不争，故天下莫能与之争」而不是「不争，故天下……」)
  const o = [...chapters.find((c) => c.no === no).segs[seg].o]
  let lo = idx[0], hi = idx[idx.length - 1]
  while (lo > 0 && !BREAK.test(o[lo - 1])) lo--
  while (hi + 1 < o.length && !BREAK.test(o[hi + 1])) hi++
  return { at: { ch: no, seg, k: o.slice(lo, hi + 1).join('') } }
}

// ——— 1. 重出句 ———
const MIN = 6
const GAP = 3 // 两段相同处之间相差不过三字,并成一条

// 人核后排除的:只是虚词套语、不算重出(去标点后的串)。机械结果逐条看过,目前没有需要排除的;
// 留着这张表,改底本或改阈值后再跑,新冒出来的套语加在这里。
const EXCLUDE = new Set([
  // '是以圣人处' 之类——够不上六字,现在机械结果里没有
])

// 人补:够不上六字、但确是成句重出的(各章原文的精确子串)。
const EXTRA = [
  { a: { ch: 12, seg: 2, k: '故去彼取此' }, b: { ch: 38, seg: 0, k: '故去彼取此' }, note: '收尾套句，全书三见：十二、三十八、七十二章' },
  { a: { ch: 38, seg: 0, k: '故去彼取此' }, b: { ch: 72, seg: 5, k: '故去彼取此' }, note: '收尾套句，全书三见：十二、三十八、七十二章' },
  { a: { ch: 56, seg: 9, k: '故为天下贵' }, b: { ch: 62, seg: 7, k: '故为天下贵' }, note: '同一句收尾' },
  { a: { ch: 16, seg: 10, k: '没身不殆' }, b: { ch: 52, seg: 1, k: '没身不殆' }, note: '「没身不殆」，十六章用来收尾' },
]

// 人核后给的说明(键:「章a-章b」),没有的用机械说明
const NOTES = {
  '2-10': '这一句全书三见：二章、十章、五十一章',
  '2-51': '这一句全书三见：二章、十章、五十一章',
  '2-77': '「为而不恃」之后，一作「弗居」一作「不处」',
  '3-64': '「不贵难得之货」',
  '4-56': '四章说道体，五十六章说「玄同」；「纷」那里作「分」',
  '10-51': '「生而不有」至「是谓玄德」整句重出',
  '16-55': '前一句一作「复命曰常」，一作「知和曰常」',
  '17-23': '整句重出',
  '22-66': '因不争，故天下莫能与之争',
  '24-31': '二十四章说自矜自伐，三十一章说兵，同一句收',
  '29-64': '「为者败之，执者失之」',
  '30-55': '「是谓」那里作「谓之」；一说兵，一说赤子',
  '32-37': '侯王守道，一作「自宾」，一作「自化」',
  '34-63': '「终不为大，故能成其大」，主语一道一圣人',
  '37-48': '「无为而无不为」',
  '52-56': '「塞其兑，闭其门」',
  '54-57': '自问自答的收句，二十一章也这样收',
  '63-73': '「是以圣人犹难之」整句重出',
  '65-75': '同说「民之难治」，归因一说智多，一说上有为',
}

// 断句处:去标点串第 i 字之前原文有标点(或换段)
const breakBefore = (no, i) => {
  const { back } = S.get(no)
  return i > 0 && (back[i].seg !== back[i - 1].seg || back[i].off !== back[i - 1].off + 1)
}
// 两头隔着标点、只有一个字的零头去掉(「之|信不足焉」「强|物壮则老」是碰巧挨着的字)。
// 两个字的零头不去:「无为|而无不为」「不争|故天下莫能与之争」是真重出;碰巧的两字(「天下|吾何以知」)
// 靠下面 landing 取「占字最多的那一段」落点避开。
function trim(g, a, b) {
  // 两边并段时空出的字数可能不同,头从 a0/b0 数、尾从 a1/b1 倒着数
  if (g.a1 - g.a0 > 1 && (breakBefore(a, g.a0 + 1) || breakBefore(b, g.b0 + 1))) { g.a0 += 1; g.b0 += 1 }
  if (g.a1 - g.a0 > 1 && (breakBefore(a, g.a1 - 1) || breakBefore(b, g.b1 - 1))) { g.a1 -= 1; g.b1 -= 1 }
}

function echoes() {
  const nos = chapters.map((c) => c.no)
  const raw = []
  for (let i = 0; i < nos.length; i++) {
    for (let j = i + 1; j < nos.length; j++) {
      const A = S.get(nos[i]).text
      const B = S.get(nos[j]).text
      // 最长公共子串的动态规划(章都短,直接算)
      const prev = new Array(B.length + 1).fill(0)
      const found = []
      for (let x = 1; x <= A.length; x++) {
        let diag = 0
        for (let y = 1; y <= B.length; y++) {
          const tmp = prev[y]
          prev[y] = A[x - 1] === B[y - 1] ? diag + 1 : 0
          diag = tmp
        }
        // 收「到此为止、不能再往后延」的极大匹配
        for (let y = 1; y <= B.length; y++) {
          const L = prev[y]
          if (L >= 3 && !(x < A.length && y < B.length && A[x] === B[y])) found.push({ a0: x - L, a1: x, b0: y - L, b1: y })
        }
      }
      if (!found.length) continue
      found.sort((p, q) => p.a0 - q.a0)
      // 相邻的并起来(两边都相隔 ≤ GAP),并后最长一截须 ≥ MIN
      const groups = []
      for (const f of found) {
        const g = groups.find((g) => f.a0 - g.a1 >= 0 && f.a0 - g.a1 <= GAP && f.b0 - g.b1 >= 0 && f.b0 - g.b1 <= GAP)
        if (g) { g.a1 = f.a1; g.b1 = f.b1; g.parts.push(f) } else groups.push({ ...f, parts: [f] })
      }
      for (const g of groups) {
        const longest = Math.max(...g.parts.map((p) => p.a1 - p.a0))
        if (longest < MIN) continue
        trim(g, nos[i], nos[j])
        const textA = A.slice(g.a0, g.a1)
        raw.push({ a: nos[i], b: nos[j], g, textA, textB: B.slice(g.b0, g.b1) })
      }
    }
  }
  return raw
}

// ——— 2. 概念出处 ———
// terms:算这个概念的词;also:同一意象的别称(另标 note);skip:不算的小句(数词、人称之类,人核后定)
export const CONCEPTS = [
  { id: 'dao', name: '道', terms: ['道'] },
  { id: 'de', name: '德', terms: ['德'] },
  { id: 'wuwei', name: '无为', terms: ['无为'] },
  { id: 'shengren', name: '圣人', terms: ['圣人'] },
  { id: 'tianxia', name: '天下', terms: ['天下'] },
  { id: 'xuan', name: '玄', terms: ['玄'] },
  { id: 'rou', name: '柔', terms: ['柔'] },
  { id: 'ziran', name: '自然', terms: ['自然'] },
  { id: 'pu', name: '朴', terms: ['朴'] },
  { id: 'shui', name: '水', terms: ['水'], also: { 江海: '江海之喻' } },
  { id: 'yinger', name: '婴儿', terms: ['婴儿'], also: { 赤子: '赤子，同一个比方', 孩之: '「孩」，当婴孩看待', 未孩: '「孩」，婴儿会笑' } },
  { id: 'buzheng', name: '不争', terms: ['不争'] },
  { id: 'fan', name: '反', terms: ['反'] },
  // 「一」:数词与「其一」不算
  { id: 'yi', name: '一', terms: ['一'], skip: ['三十辐共一毂', '而王居其一焉', '一曰慈'] },
]

function clausesOf(o) {
  // 按切分符切开,保留每一小句在原文里的位置
  const out = []
  let cur = ''
  for (const c of o) {
    if (BREAK.test(c)) { if (cur) out.push(cur); cur = '' } else cur += c
  }
  if (cur) out.push(cur)
  return out
}

function conceptItems(spec) {
  const items = []
  for (const c of chapters) {
    c.segs.forEach((s, seg) => {
      const seen = new Set()
      for (const cl of clausesOf(s.o)) {
        if (spec.skip?.includes(cl)) continue
        const hitTerm = spec.terms.find((t) => cl.includes(t))
        const hitAlso = !hitTerm && Object.keys(spec.also || {}).find((t) => cl.includes(t))
        if (!hitTerm && !hitAlso) continue
        if (seen.has(cl)) continue
        seen.add(cl)
        const it = { at: { ch: c.no, seg, k: cl } }
        if (hitAlso) it.note = spec.also[hitAlso]
        items.push(it)
      }
    })
  }
  return items
}

// ——— 跑 ———
const raw = echoes()
const kept = raw.filter((r) => !EXCLUDE.has(r.textA))
const xrefs = []
for (const r of kept) {
  const A = landing(r.a, r.g.a0, r.g.a1)
  const B = landing(r.b, r.g.b0, r.g.b1)
  const key = `${r.a}-${r.b}`
  const same = r.textA === r.textB
  const note = NOTES[key] || (same ? `「${r.textA}」` : `「${r.textA}」/「${r.textB}」`)
  xrefs.push({ from: A.at, to: B.at, kind: 'echo', note: note.length > 40 ? note.slice(0, 40) : note })
}
for (const e of EXTRA) xrefs.push({ from: e.a, to: e.b, kind: 'echo', note: e.note, manual: true })

const sets = {}
for (const spec of CONCEPTS) sets[`concept:${spec.id}`] = { name: spec.name, items: conceptItems(spec) }

console.log(`重出句:机械 ${raw.length} 条,排除 ${raw.length - kept.length} 条,人补 ${EXTRA.length} 条,共 ${xrefs.length} 条`)
for (const r of kept) console.log(`  ${r.a}–${r.b}  ${r.textA}${r.textA === r.textB ? '' : ' / ' + r.textB}`)
console.log('概念出处:')
for (const spec of CONCEPTS) console.log(`  ${spec.name} ${sets[`concept:${spec.id}`].items.length} 处`)

if (process.argv.includes('--write')) {
  const draft = JSON.parse(fs.readFileSync(DRAFT, 'utf8'))
  draft.xrefs = [...(draft.xrefs || []).filter((x) => x.kind !== 'echo'), ...xrefs.map(({ manual, ...x }) => x)]
  draft.sets = draft.sets || {}
  for (const [key, s] of Object.entries(sets)) {
    draft.sets[key] = { kind: 'concept', name: s.name, card: `c-${key.slice(8)}`, ...(draft.sets[key] || {}), items: s.items }
  }
  fs.writeFileSync(DRAFT, JSON.stringify(draft, null, 1) + '\n')
  console.log(`✓ 写入 ${path.relative(ROOT, DRAFT)}`)
}
