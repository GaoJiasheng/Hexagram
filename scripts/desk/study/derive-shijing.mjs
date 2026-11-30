// 观象 · 书桌:《诗经》读法包的机派生部分。 node scripts/desk/study/derive-shijing.mjs
// 规格 docs/desk-reading-spec.md §1、§5.1 L(叠章对照)与 §5.2。只读内容包与站内 shijing-map.json / texts.json;
// 输出 scripts/authored/desk-study/drafts/shijing-derived.json(幂等),并把它当读法包过 checkStudy。
// 出现在五首以上的套语太泛,不进 xrefs(滤掉的九个:心之忧矣 既见君子 未见君子 万寿无疆 之子于归 彼其之子 王事靡盬 岂弟君子 以介景福)。
//
// 叠章判法(stanzas):
//   内容包里「一段」多数是一章,但不尽然(《关雎》一章被切成两个对句;秦风《无衣》一章切成两段)。
//   所以先把诗的各段按「每 g 段并成一章」试 g = 1、2、3、4(g 须整除段数、且至少两章):
//   · 相邻两章去标点(含顿号)后,句数相同或相差不超过两句才比;比的办法是字的最长公共子序列(LCS)占较长一章字数的比例,
//     > 0.5 即「这一对相同字过半」。
//   · 一首诗里可比的相邻对中,过半的对数超过一半(且至少一对可比)即算重章。
//   · 先试 g=1;g=1 不重章才依次试 g=2、3、4,取第一个重章的 g(同一首诗不会同时有两种分法都过半,实测见报告)。
//   换掉的字 swaps:每相邻一对,章长相等就逐位比,不等就用 LCS 对齐;未对上的字,先上一章的、后下一章的,
//   依序累进、去重,成单字数组。所以芣苢是「采、有、掇、捋、袺、襭」。
//   stanzas 的 from / to 是整首诗的段范围(不因 g 而变);g>1 的诗写 per: g(一章占几段)。
// 全角标点一律转义写(工具链可能把字面量全角标点静默改成半角)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkStudy, loadBookPack, makeBookGetter } from '../check-desk-study.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'scripts/authored/desk-study/drafts/shijing-derived.json')
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const book = loadBookPack('shijing')
const map = readJson('src/data/ru/shijing-map.json')
const texts = readJson('src/data/ru/texts.json')

// 标点:凡不是汉字的都抹掉;分句用的标点另列
const CLAUSE_SPLIT = /[，。；：？！、,.;:?!]/
const strip = (s) => s.replace(/[^㐀-鿿豈-﫿\u{20000}-\u{2FA1F}]/gu, '')
const clauseCount = (s) => s.split(CLAUSE_SPLIT).filter((x) => strip(x)).length
const chars = (s) => [...strip(s)]

// ——— 诗的切分 ———
const poems = []   // { id, ch, group, name(去书名号), title(段下标), from, to, segs: [原文] }
for (const c of book.chapters) {
  let cur = null
  c.segs.forEach((s, i) => {
    if (s.kind === 'title') {
      cur = { ch: c.no, group: c.title, name: s.o.replace(/[《》]/g, ''), title: i, from: i + 1, to: i, segs: [] }
      poems.push(cur)
    } else if (cur) { cur.to = i; cur.segs.push(s.o) }
  })
}
const dupNames = new Map()
for (const p of poems) dupNames.set(p.name, (dupNames.get(p.name) || 0) + 1)
// 同名诗的称呼:带上所在的组
const label = (p) => (dupNames.get(p.name) > 1 ? `${p.name}(${p.group})` : p.name)

// ——— LCS ———
function lcsMatch(a, b) {
  const n = a.length, m = b.length
  const dp = Array.from({ length: n + 1 }, () => new Int16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const ma = new Array(n).fill(false), mb = new Array(m).fill(false)
  let i = 0, j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) { ma[i] = mb[j] = true; i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  return { len: dp[0][0], ma, mb }
}
// 一对相邻章:返回 { comparable, sim, diffA, diffB }
function comparePair(x, y) {
  if (Math.abs(clauseCount(x) - clauseCount(y)) > 2) return { comparable: false }
  const a = chars(x), b = chars(y)
  if (!a.length || !b.length) return { comparable: false }
  let diffA = [], diffB = [], same
  if (a.length === b.length) {                      // 章长相等:逐位比
    same = 0
    a.forEach((ch, k) => { if (ch === b[k]) same++; else { diffA.push(ch); diffB.push(b[k]) } })
  } else {
    const { len, ma, mb } = lcsMatch(a, b)
    same = len
    diffA = a.filter((_, k) => !ma[k]); diffB = b.filter((_, k) => !mb[k])
  }
  return { comparable: true, sim: same / Math.max(a.length, b.length), diffA, diffB }
}
// 人读原文核过、自动取的 g 不对的两首:黄鸟(秦风) 12 段=3 章×4 段,有駜 6 段=3 章×2 段(自动先撞上 g=3)。只改 g,其余照算。
const FORCE_G = { '黄鸟|11': 4, '有駜|29': 2 }
function analyze(p) {
  const fg = FORCE_G[`${p.name}|${p.ch}`]
  const n = p.segs.length
  for (const g of fg ? [fg] : [1, 2, 3, 4]) {
    if (n % g || n / g < 2) continue
    const units = []
    for (let i = 0; i < n; i += g) units.push(p.segs.slice(i, i + g).join(''))
    const pairs = []
    for (let i = 0; i + 1 < units.length; i++) pairs.push(comparePair(units[i], units[i + 1]))
    const comp = pairs.filter((x) => x.comparable)
    const hit = comp.filter((x) => x.sim > 0.5)
    if (comp.length && hit.length * 2 > comp.length) {
      const swaps = []
      for (const pr of pairs) if (pr.comparable && pr.sim > 0.5) for (const ch of [...pr.diffA, ...pr.diffB]) if (!swaps.includes(ch)) swaps.push(ch)
      return { repeat: true, g, stanzas: units.length, swaps }
    }
  }
  return { repeat: false, g: 1, stanzas: n, swaps: [] }
}

const stanzas = {}
const analysis = new Map()
for (const p of poems) {
  const a = analyze(p); analysis.set(p, a)
  const st = { title: p.title, from: p.from, to: p.to, repeat: a.repeat }
  if (a.repeat && a.g > 1) st.per = a.g
  if (a.repeat && a.swaps.length) st.swaps = a.swaps
  ;(stanzas[p.ch] ||= []).push(st)
}

// ——— 组键与 sets ———
const mapId = new Map(map.regions.map((r) => [r.ch, r.id]))
const groupKey = (ch) => `group:${mapId.get(ch) || 'ch' + ch}`
const sets = {}
for (const c of book.chapters) {
  const items = poems.filter((p) => p.ch === c.no).map((p) => ({ at: { ch: p.ch, seg: p.title }, note: p.name }))
  sets[groupKey(c.no)] = { kind: 'topic', name: c.title, items }
}
// ——— indexes ———
const indexes = [{
  key: 'poems', title: '三百零五篇', note: '风雅颂、十五国风与各什,依原书次序',
  items: poems.map((p) => ({ title: label(p), at: { ch: p.ch, seg: p.title }, tags: [groupKey(p.ch)] })),
}]

// ——— outline ———
const SHORT = { // 地域一句,只取 shijing-map.json 里有的话(≤40 字)
  zhounan: '旧说周公所治之南,洛邑以南、汝水汉水之间', shaonan: '旧说召公所治之南,周南以西、江汉上游一带',
  bei: '殷都朝歌以北,后并入卫', yong: '朝歌以南,亦并入卫', wey: '朝歌以东的卫国本土,淇水流经其间',
  wang: '平王东迁后的王畿,洛邑一带', zheng: '郑国,都新郑,在王畿之东', qi: '齐国,都临淄,在诸国最东、近海',
  wei: '春秋初年的姬姓小国魏(今山西芮城一带)', tang: '即晋国,叔虞始封于唐,在汾水流域',
  qin: '秦国,起于西陲,在诸国最西', chen: '陈国,都宛丘(今河南淮阳)', kuai: '桧(郐)是郑国近旁的小国,为郑所并',
  cao: '曹国,都陶丘(今山东定陶),在卫之东南', bin: '周人先祖公刘所居,泾水流域(今陕西彬州、旬邑一带)',
}
const chTitle = new Map(book.chapters.map((c) => [c.no, c.title]))
const part = (t) => texts.find ? texts.find((x) => x.slug === 'shijing') : null
const tx = Array.isArray(texts) ? texts.find((x) => x.slug === 'shijing') : (texts.texts || Object.values(texts)).find((x) => x.slug === 'shijing')
const parts = tx.parts
const partNode = (pt) => {
  const o = { title: pt.title, note: pt.note, from: pt.from, to: pt.to }
  if (pt.title === '国风') {
    o.children = map.regions.map((r) => ({ title: chTitle.get(r.ch), note: SHORT[r.id], from: r.ch, to: r.ch }))
    o.note = '十五国风,周南至豳风'
  } else o.children = []
  return o
}
const outline = { kind: 'tree', title: '风雅颂', note: '依站内目录的分法,不是原书所分', nodes: parts.map((pt) => { const n = partNode(pt); if (!n.children.length) delete n.children; return n }) }

// ——— 套语重出 ———
const phrases = new Map() // 四字句 → [{ p, seg, }] 各诗首次出现
for (const p of poems) {
  const seen = new Set()
  p.segs.forEach((s, k) => {
    for (const cl of s.split(CLAUSE_SPLIT)) {
      if ([...cl].length !== 4 || strip(cl) !== cl) continue
      if (seen.has(cl)) continue
      seen.add(cl)
      if (!phrases.has(cl)) phrases.set(cl, [])
      phrases.get(cl).push({ p, seg: p.from + k })
    }
  })
}
const xrefs = [], wide = []
for (const [cl, occ] of [...phrases.entries()].filter(([, o]) => o.length >= 2).sort((a, b) => a[1][0].p.ch - b[1][0].p.ch || a[1][0].seg - b[1][0].seg)) {
  if (occ.length >= 5) { wide.push({ phrase: cl, n: occ.length, poems: occ.map((o) => label(o.p)) }); continue }
  for (let i = 0; i + 1 < occ.length; i++) {
    const a = occ[i], b = occ[i + 1]
    xrefs.push({ from: { ch: a.p.ch, seg: a.seg, k: cl }, to: { ch: b.p.ch, seg: b.seg, k: cl }, kind: 'echo', note: `又见《${label(b.p)}》` })
  }
}

// ——— 名篇三十首 ———
const NAMES = ['关雎', '葛覃', '卷耳', '桃夭', '芣苢', '汉广', '采蘋', '甘棠', '柏舟(邶风)', '燕燕', '击鼓', '凯风', '静女', '相鼠', '氓', '木瓜', '黍离', '君子于役', '采葛', '将仲子', '子衿', '蒹葭', '无衣(秦风)', '七月', '鹿鸣', '采薇', '鹤鸣', '蓼莪', '文王', '生民']
const reciteMiss = [], reciteAmb = []
const reciteItems = []
// 名单用字与底本不同的(采蘋→底本《采苹》),逐个列在这里并在报告里说明
const VARIANT = { 采蘋: '采苹' }
const aliasHits = []
for (const nm0 of NAMES) {
  const nm = VARIANT[nm0] ?? nm0
  if (nm !== nm0) aliasHits.push(`${nm0}→${nm}`)
  const m = nm.match(/^(.+?)(?:\((.+)\))?$/)
  let cand = poems.filter((p) => p.name === m[1] && (!m[2] || p.group === m[2]))
  if (!cand.length) { reciteMiss.push(nm); continue }
  if (cand.length > 1) { reciteAmb.push(`${nm} → ${cand.map((p) => p.group).join('/')}`); continue }
  const p = cand[0]
  for (let k = 0; k < p.segs.length; k++) reciteItems.push({ ch: p.ch, seg: p.from + k, note: `${label(p)} · ${k + 1}` })
}
const recite = [{ title: '名篇三十首', items: reciteItems }]
const quiz = [{ kind: 'next-line', title: '接下句 · 名篇', recite: '名篇三十首' }]

// ——— paths ———
const paths = [
  { key: 'first', title: '先读二南', note: '周南、召南', items: [{ ch: 1 }, { ch: 2 }] },
  { key: 'guofeng', title: '只读国风', items: Array.from({ length: 15 }, (_, i) => ({ ch: i + 1 })) },
  { key: 'ya', title: '雅', note: '小雅、大雅', items: Array.from({ length: 10 }, (_, i) => ({ ch: 16 + i })) },
  { key: 'song', title: '颂', note: '周颂、鲁颂、商颂', items: Array.from({ length: 5 }, (_, i) => ({ ch: 26 + i })) },
]

const derived = { book: 'shijing', v: 1, outline, indexes, xrefs, sets, recite, quiz, paths, stanzas }
fs.writeFileSync(OUT, JSON.stringify(derived, null, 2) + '\n')

// ——— 报告 ———
const reps = [...analysis.entries()].filter(([, a]) => a.repeat)
console.log(`诗 ${poems.length} 首(诗题段缺失:${book.chapters.length && poems.length === 305 ? '无' : '数目不是 305!'});重章 ${reps.length} 首`)
console.log('键数:', { outline: outline.nodes.length, indexes: indexes[0].items.length, sets: Object.keys(sets).length, xrefs: xrefs.length, recite: reciteItems.length, quiz: quiz.length, paths: paths.length, stanzas: Object.values(stanzas).reduce((n, l) => n + l.length, 0) })
console.log('g>1 的重章诗:', reps.filter(([, a]) => a.g > 1).map(([p, a]) => `${label(p)}(g=${a.g})`).join('、') || '无')
for (const nm of ['芣苢', '蒹葭', '硕鼠', '采葛', '桃夭', '无衣']) for (const p of poems.filter((x) => x.name === nm)) { const a = analysis.get(p); console.log(` ${label(p)}: repeat=${a.repeat} g=${a.g} 章数=${a.stanzas} swaps=${a.swaps.join('')}`) }
for (const [p, a] of reps.filter(([, a]) => a.g > 1)) {
  const units = []
  for (let i = 0; i < p.segs.length; i += a.g) units.push([...strip(p.segs.slice(i, i + a.g).join(''))].slice(0, 10).join(''))
  console.log(` 核 ${label(p)} g=${a.g} ${units.length}章:`, units.join(' / '))
}
console.log('名单异体改用底本字:', aliasHits.join('、') || '无')
console.log('名篇查不到:', reciteMiss.join('、') || '无', ' 有歧义:', reciteAmb.join('; ') || '无')
console.log(`套语 xrefs ${xrefs.length} 条;五首以上 ${wide.length} 个:`, wide.map((w) => `${w.phrase}×${w.n}`).join(' '))
console.log('同名诗:', [...dupNames].filter(([, n]) => n > 1).map(([k, n]) => `${k}×${n}`).join(' '))

// ——— 过闸 ———
const r = checkStudy(derived, book, { books: makeBookGetter() })
console.log('checkStudy:', JSON.stringify(r, null, 1).slice(0, 3000))
