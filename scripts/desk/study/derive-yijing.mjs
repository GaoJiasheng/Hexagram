// 观象 · 书桌:《周易》读法包第二期的机派生部分。 node scripts/desk/study/derive-yijing.mjs [--check-only]
// 规格 docs/desk-reading-spec.md §1、§3.1。只读内容包与站内数据;产出两份草稿(幂等):
//   scripts/authored/desk-study/derived/yijing/phase2.json   { xrefs, sets, outline }(build-study 并进正式包)
//   scripts/authored/desk-study/drafts/yijing-fixtures.json  对拍夹具(不进读法包):综 / 错 / 互与 384 爻的位性
// 并把人写的 yijing.json 与派生结果在内存里照 build-study 的办法合并,过 checkStudy,打印闸的输出。
//
// 互指三类:
//   系辞引爻   quote  系辞里「易曰」「子曰」引到的爻辞(人拟了一张引文表,脚本回查:k 是系辞该段子串、去标点后须是该爻爻辞的子串)
//   文言归爻   gloss  乾坤文言各段 → 所讲的那一爻。机器只认两种凭据:① 段里「」引的话(≥4 字)去标点后是某一爻爻辞的子串且只此一爻;
//                      ② 段首「九三」「六二」这类爻题;③ 「用九」「用六」字样。认不出的单列,不猜。
//   序卦杂卦   gloss  序卦「受之以X」那一句、杂卦里说 X 的那半句 → 第 X 卦整章。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkStudy, loadBookPack, PACKS } from '../check-desk-study.mjs'
import { widenNotes } from './fullwidth.mjs'
import { getCuoGua, getHuGua, getZongGua, lineTitle } from '../../../src/features/yijing/engine/transforms.js'
import { analyzeAllPositions } from '../../../src/features/yijing/engine/positions.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT_DIR = path.join(ROOT, 'scripts/authored/desk-study/drafts')
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))

// ——— 内容包:清单可能正被别的构建改写,取不到就按文件名取最新一份 ———
function loadPack() {
  for (let i = 0; i < 5; i++) {
    try { const b = loadBookPack('yijing'); if (b) return b } catch { /* 重试 */ }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400)
  }
  const f = fs.readdirSync(PACKS).filter((x) => /^yijing\.[0-9a-f]+\.json$/.test(x)).sort().pop()
  return JSON.parse(fs.readFileSync(path.join(PACKS, f), 'utf8'))
}
const book = loadPack()
const hexes = readJson('src/data/yijing/hexagrams.json')
const byNo = new Map(book.chapters.map((c) => [c.no, c]))
const nameOf = (id) => hexes.find((h) => h.id === id).name
const PUNCT = /[，。；：？！、「」『』\s]/g
const clean = (s) => s.replace(PUNCT, '')
// 比对时抹平的异体(系辞与爻辞用字不同处,逐一列在报告里)
const VARIANT = { 蔾: '藜', 祇: '祗', 咷: '啕', 祐: '佑', 履: '屦', 袛: '祗' }
const norm = (s) => clean(s).replace(/[蔾祇咷祐履袛]/g, (c) => VARIANT[c])

// ——— 每卦的爻辞段、小象段、用九用六 ———
const lineSeg = {}   // `${卦}.${位}` → { jing, xiang }
for (const c of book.chapters.slice(0, 64)) {
  c.segs.forEach((s, i) => {
    if (s.line == null) return
    const e = (lineSeg[`${c.no}.${s.line}`] ??= {})
    if (s.label === '象') e.xiang = i; else e.jing = i
  })
}
const jingText = (h, l) => byNo.get(h).segs[lineSeg[`${h}.${l}`].jing].o
const lineName = (h, l) => {
  if (l === 7) return `${nameOf(h)} · ${h === 1 ? '用九' : '用六'}`
  return `${nameOf(h)} · ${lineTitle(l, hexes.find((x) => x.id === h).binary[l - 1] === '1')}`
}

const unresolved = []   // 机器定不了的,留给人核
const notes = []        // 其余值得提一句的

// ═══ 1a 系辞引爻 ═══
// [章号, 段, k(系辞原文,含标点), 卦, 爻位, 备注?]
const XICI = [
  [72, 1, '鸣鹤在阴，其子和之。我有好爵，吾与尔靡之', 61, 2],
  [72, 1, '同人，先号咷而后笑', 13, 5],
  [72, 2, '藉用白茅，无咎', 28, 1],
  [72, 3, '劳谦，君子有终，吉', 15, 3],
  [72, 4, '亢龙有悔', 1, 6],
  [72, 5, '不出户庭，无咎', 60, 1],
  [72, 6, '负且乘，致寇至', 40, 3, '两处皆引'],
  [66, 0, '自天祐之，吉无不利', 14, 6, '未冠「易曰」,与第十二章同句'],
  [76, 0, '自天祐之，吉无不利', 14, 6],
  [78, 2, '自天祐之，吉无不利', 14, 6, '未冠「易曰」,与第十二章同句'],
  [80, 0, '憧憧往来，朋从尔思', 31, 4],
  [80, 1, '困于石，据于蒺蔾，入于其宫，不见其妻，凶', 47, 3],
  [80, 2, '公用射隼于高墉之上，获之，无不利', 40, 6],
  [80, 3, '屦校灭趾，无咎', 21, 1],
  [80, 3, '何校灭耳，凶', 21, 6],
  [80, 4, '其亡其亡，系于苞桑', 12, 5],
  [80, 5, '鼎折足，覆公餗，其形渥，凶', 50, 4],
  [80, 6, '介于石，不终日，贞吉', 16, 2],
  [80, 7, '不远复，无祇悔，元吉', 24, 1],
  [80, 7, '三人行，则损一人；一人行，则得其友', 41, 3],
  [80, 8, '莫益之，或击之。立心勿恒，凶', 42, 6],
]
const xrefs = []
const xiciHits = []   // 给下面的一爻一汇用
for (const [ch, seg, k, h, l, nt] of XICI) {
  const text = byNo.get(ch).segs[seg].o
  if (!text.includes(k)) throw new Error(`系辞 ${ch}.${seg} 不含「${k}」`)
  const sameChars = (a, b) => [...a].sort().join('') === [...b].sort().join('')
  const jn = norm(jingText(h, l)), kn = norm(k)
  const reordered = !jn.includes(kn) && h === 24 && l === 1 && jn.startsWith('不') && sameChars(kn.slice(0, 3), jn.slice(0, 3)) && jn.slice(3) === kn.slice(3)
  if (reordered) notes.push('系辞下第五章(80.7)引复初九作「不远复」,爻辞段作「不复远」(语序不同,疑内容包字序有误或底本异文)')
  if (!jn.includes(kn) && !reordered) throw new Error(`「${k}」不是 ${nameOf(h)} 第 ${l} 爻爻辞的子串(爻辞:${jingText(h, l)})`)
  const vs = (reordered ? '爻辞作「不复远」' : '') + [...k].filter((c) => VARIANT[c] && !jingText(h, l).includes(c)).map((c) => `「${c}」爻辞作「${VARIANT[c]}」`).join('')
  const chTitle = byNo.get(ch).title.replace(' · ', '')
  const note = `${chTitle}引${lineName(h, l).replace(' · ', '')}${[nt, vs].filter(Boolean).length ? `(${[nt, vs].filter(Boolean).join(';')})` : ''}`
  xrefs.push({ from: { ch, seg, k }, to: { ch: h, seg: lineSeg[`${h}.${l}`].jing }, kind: 'quote', note })
  xiciHits.push({ ch, seg, k, h, l, title: byNo.get(ch).title })
}
// 反向扫一遍:爻辞里 ≥5 字的整句(去标点)在系辞里出现而上表没收的,列出来给人看
{
  const covered = new Set(XICI.map((x) => `${x[3]}.${x[4]}`))
  for (let h = 1; h <= 64; h++) for (let l = 1; l <= 7; l++) {
    if (!lineSeg[`${h}.${l}`] || covered.has(`${h}.${l}`)) continue
    for (const clause of jingText(h, l).split(/[，。；：？！、]/).filter((s) => [...s].length >= 4 && !/^(吉无不利|无不利)$/.test(s))) {
      for (let c = 65; c <= 85; c++) byNo.get(c).segs.forEach((s, i) => { if (norm(s.o).includes(norm(clause))) notes.push(`系辞反扫:${byNo.get(c).title} 第 ${i} 段含 ${nameOf(h)} 第 ${l} 爻的「${clause}」,表里没有`) })
    }
  }
}

// ═══ 1b 文言归爻 ═══
const lineQuotes = (h) => [1, 2, 3, 4, 5, 6].map((l) => [l, norm(jingText(h, l))])
const wenyanHits = {}   // `${卦}.${位}` → [{seg, k, pass}]
const PASS = { 1: [[18, 23, '文言 · 第一遍'], [24, 30, '文言 · 第二遍'], [31, 37, '文言 · 第三遍'], [39, 44, '文言 · 第四遍']], 2: [[18, 23, '文言']] }
// 「卦.段」→ [爻位, k]:乾文言第四遍的初九(「潜之为言也」)、九五(「夫大人者」)、上九(「亢之为言也」);
// 坤文言的六三(对「含章可贞,或从王事」)、六五(对「黄裳」)、上六(对「龙战于野,其血玄黄」)
const WENYAN_FIXED = {
  '1.39': [1, '潜之为言也'], '1.43': [5, '夫大人者'], '1.44': [6, '亢之为言也'],
  '2.20': [3, '以从王事'], '2.22': [5, '黄中通理'], '2.23': [6, '阴疑于阳必战'],
}
for (const h of [1, 2]) {
  const c = byNo.get(h)
  const nonLine = []   // 不指向某一爻的段(总说 / 解卦辞),只记一笔
  c.segs.forEach((s, seg) => {
    if (s.label !== '文言') return
    const t = s.o
    const quotes = [...t.matchAll(/「([^」]+)」/g)].map((m) => m[1])
    const cand = new Map()   // 爻位 → k
    // ① 引文
    for (const q of quotes) {
      const qn = norm(q)
      if (/用[九六]/.test(q)) { cand.set(7, q); continue }
      if ([...qn].length < 4) continue
      const hit = lineQuotes(h).filter(([, jt]) => jt.includes(qn))
      if (hit.length === 1) cand.set(hit[0][0], q)
    }
    // ② 段首爻题(「九三,重刚而不中…」「初九曰」)
    const lead = /^(初九|九二|九三|九四|九五|上九|初六|六二|六三|六四|六五|上六)/.exec(t)
    if (lead) {
      const hit = [1, 2, 3, 4, 5, 6].find((l) => lineTitle(l, h === 1) === lead[1])
      if (hit && !cand.has(hit)) cand.set(hit, lead[1])
    }
    // ③ 人定(主会话 2026-11-30):没引爻辞原字、机器认不出的六段。依据是文言逐爻的次序与段中用字,历来各家归属无异说
    const fixed = WENYAN_FIXED[`${h}.${seg}`]
    if (!cand.size && fixed) { if (!t.includes(fixed[1])) throw new Error(`文言人定 ${h}.${seg}:「${fixed[1]}」不在该段原文里`); cand.set(fixed[0], fixed[1]) }
    if (cand.size === 1) {
      const [l, k] = [...cand][0]
      ;(wenyanHits[`${h}.${l}`] ??= []).push({ seg, k: k.replace(/[。，；\s]+$/, ''), pass: PASS[h].find(([a, b]) => seg >= a && seg <= b)?.[2] ?? '文言' })
    } else if (cand.size > 1) unresolved.push({ kind: '文言 · 一段多爻', ch: h, seg, text: t.slice(0, 60), cand: [...cand.keys()] })
    else nonLine.push(seg)
  })
  for (const seg of nonLine) unresolved.push({ kind: '文言 · 机器认不出归哪一爻(或是解卦辞 / 总说)', ch: h, seg, text: c.segs[seg].o.slice(0, 70) })
}
for (const [key, arr] of Object.entries(wenyanHits)) {
  const [h, l] = key.split('.').map(Number)
  for (const w of arr) xrefs.push({ from: { ch: h, seg: w.seg, k: w.k }, to: { ch: h, seg: lineSeg[key].jing }, kind: 'gloss', note: `${w.pass}讲${lineName(h, l).replace(' · ', '')}` })
}

// ═══ 1c 序卦、杂卦 → 整章 ═══
const names = hexes.map((h) => h.name)
const byLen = [...names].sort((a, b) => b.length - a.length)
const xugua = [97, 98].flatMap((ch) => byNo.get(ch).segs.map((s, seg) => ({ ch, seg, o: s.o })))
const zaguaSegs = byNo.get(99).segs.map((s, seg) => ({ ch: 99, seg, o: s.o }))
const gloss = []   // { from, id, note }
for (const h of hexes) {
  // 序卦:站内数据 xugua 字段是权威(它也把乾坤指向首句、咸指向下篇首句);再与「受之以X」自查
  const seg = xugua.find((s) => s.o.includes(h.xugua))
  if (!seg) { unresolved.push({ kind: '序卦 · 找不到', id: h.id, name: h.name, text: h.xugua }); continue }
  let k
  const m = new RegExp(`受之(?:以)?${h.name}`).exec(seg.o)
  if (m) {
    k = seg.o.slice(m.index).replace(/[。；\s]+$/, '').replace(/；终焉$/, '；终焉')
    // 受之以 X 若 X 是别的卦名的前缀(小畜 / 大畜 …)须核:同段只能是这一卦
    const nextName = byLen.find((n) => seg.o.startsWith(n, m.index + (m[0].length - h.name.length)))
    if (nextName !== h.name) throw new Error(`序卦 ${seg.ch}.${seg.seg}:「${m[0]}」认成了 ${nextName}`)
    gloss.push({ from: { ch: seg.ch, seg: seg.seg, k }, id: h.id, note: h.id === 1 ? '' : `序卦:接在「${nameOf(h.id - 1)}」之后` })
  } else {
    // 乾、坤(首句总说天地)、咸(下篇首句,不点卦名)
    k = seg.o.replace(/[。\s]+$/, '')
    if (h.id === 1 || h.id === 2) k = '有天地，然后万物生焉'
    gloss.push({ from: { ch: seg.ch, seg: seg.seg, k }, id: h.id, note: h.id <= 2 ? '序卦首句,「天地」指乾坤' : '序卦下篇首句,未点卦名' })
    notes.push(`序卦:第 ${h.id} 卦「${h.name}」没有「受之以」句,归 ${seg.ch}.${seg.seg}(${h.id <= 2 ? '「有天地」' : '下篇首句'}),k 取${h.id <= 2 ? '该句' : '整段'}`)
  }
}
// 杂卦:段内按卦名切片
const zaguaFound = new Map()
for (const s of zaguaSegs) {
  const hits = []
  for (let i = 0; i < s.o.length;) {
    const n = byLen.find((nm) => s.o.startsWith(nm, i))
    if (n && !(n === '离' && s.o[i - 1] === '涣')) { hits.push({ n, i }); i += n.length } else i++
  }
  hits.forEach((hh, j) => {
    let end = j + 1 < hits.length ? hits[j + 1].i : s.o.length
    let piece = s.o.slice(hh.i, end)
    const dot = piece.indexOf('。'); if (dot >= 0) piece = piece.slice(0, dot)
    hh.raw = piece.replace(/[，；。而\s]+$/, '')
    hh.piece = hh.raw.replace(/、$/, '')
  })
  // 只有卦名加顿号(「临、观之义」「损、益,…」「否、泰,…」):并入下一片
  hits.forEach((hh, j) => { if (hh.raw.endsWith('、') && hits[j + 1]) hh.piece = hh.raw + hits[j + 1].raw })
  // 人定的两处:「亲寡旅也」的「亲」是旅的训,不属丰
  if (s.seg === 23) { hits[0].piece = '丰多故也'; hits[1].piece = '亲寡旅也' }
  for (const hh of hits) {
    const id = hexes.find((x) => x.name === hh.n).id
    if (zaguaFound.has(id)) throw new Error(`杂卦:${hh.n} 出现两次`)
    zaguaFound.set(id, true)
    if (!s.o.includes(hh.piece)) throw new Error(`杂卦 k 不是子串:${hh.piece}`)
    gloss.push({ from: { ch: 99, seg: s.seg, k: hh.piece }, id, note: '杂卦里说这一卦的一句' })
  }
}
if (zaguaFound.size !== 64) throw new Error(`杂卦只认出 ${zaguaFound.size} 卦`)
// 杂卦 xugua 字段对照:站内 zagua 字段(整句)应包含上面每卦的 k 所在段
for (const h of hexes) {
  const g = gloss.find((x) => x.from.ch === 99 && x.id === h.id)
  if (!byNo.get(99).segs[g.from.seg].o.includes(h.zagua.replace(/[。]$/, '').slice(0, 4))) notes.push(`杂卦:第 ${h.id} 卦 ${h.name} 的站内 zagua「${h.zagua}」与归段 ${g.from.seg} 对不上`)
}
// ═══ 1d 系辞下第二章「盖取诸 X」、「三陈九卦」那一章(本底本九章分法的第六章)→ 整章(2026-12-06 补:传文里点名的卦都可点)═══
// 只认这两章里明点卦名的句式;说卦讲的是八经卦(三画),不连到六十四卦;系辞上「乾坤其易之缊邪」一类泛说也不连。
{
  const chOf = (t) => book.chapters.find((c) => c.title === t)?.no
  const c2 = chOf('系辞下 · 第二章')
  const c7 = book.chapters.find((c) => c.title.startsWith('系辞下') && c.segs.some((s) => s.o.includes('履，德之基也')))?.no
  if (!c2 || !c7) throw new Error('系辞下第二章 / 「三陈九卦」那一章找不到')
  const t7 = byNo.get(c7).title.replace(' · ', '')
  let n2 = 0, n7 = 0
  byNo.get(c2).segs.forEach((s, seg) => {
    for (const m of s.o.matchAll(/盖取诸([^。，；]+)/g)) {
      // 「乾坤」两卦并说:拆开各连一条(同一个 k)
      const ids = []
      for (let i = 0; i < m[1].length;) {
        const n = byLen.find((nm) => m[1].startsWith(nm, i))
        if (!n) throw new Error(`系辞下第二章「${m[0]}」认不出卦名`)
        ids.push(hexes.find((x) => x.name === n).id); i += n.length
      }
      for (const id of ids) { gloss.push({ from: { ch: c2, seg, k: m[0] }, id, note: `系辞下第二章「${m[0]}」` }); n2++ }
    }
  })
  byNo.get(c7).segs.forEach((s, seg) => {
    for (const sent of s.o.split('。')) {
      const n = byLen.find((nm) => sent.startsWith(nm + '，'))
      if (!n) continue
      if (!s.o.includes(sent)) throw new Error(`${t7} k 不是子串:${sent}`)
      gloss.push({ from: { ch: c7, seg, k: sent }, id: hexes.find((x) => x.name === n).id, note: `${t7}说「${n}」` }); n7++
    }
  })
  if (n2 !== 13 || n7 !== 27) throw new Error(`系辞下:第二章应 13 处、${t7}应 27 处,实得 ${n2} / ${n7}`)
}
for (const g of gloss) xrefs.push({ from: g.from, to: { ch: g.id }, kind: 'gloss', note: g.note || '序卦首句,「天地」指乾坤' })
{
  // 卦名与正文用字不一的(杂卦「亲寡旅」「离上而坎下」等非卦名处)——人眼核一遍的清单
  const odd = ['涣离也(「离」是训,非离卦)', '离上,而坎下也(讲离卦在上、坎卦在下,指卦位)', '丰多故也,亲寡旅也(「亲」是旅之训)', '渐女归待男行也(「归」非归妹)']
  odd.forEach((o) => notes.push(`杂卦用字:${o}`))
}

// ═══ 2 一爻一汇 ═══
const sets = {}
const lineKeys = new Set([...Object.keys(wenyanHits)])
for (let l = 1; l <= 6; l++) { lineKeys.add(`1.${l}`); lineKeys.add(`2.${l}`) }
lineKeys.add('1.7')
for (const x of xiciHits) lineKeys.add(`${x.h}.${x.l}`)
const sortedKeys = [...lineKeys].sort((a, b) => { const [h1, l1] = a.split('.').map(Number), [h2, l2] = b.split('.').map(Number); return h1 - h2 || l1 - l2 })
for (const key of sortedKeys) {
  const [h, l] = key.split('.').map(Number)
  const seg = lineSeg[key]
  const items = [{ at: { ch: h, seg: seg.jing }, note: '爻辞' }]
  if (seg.xiang != null) items.push({ at: { ch: h, seg: seg.xiang }, note: '小象' })
  for (const w of wenyanHits[key] || []) items.push({ at: { ch: h, seg: w.seg, k: w.k }, note: w.pass })
  for (const x of xiciHits.filter((y) => y.h === h && y.l === l)) items.push({ at: { ch: x.ch, seg: x.seg, k: x.k }, note: x.title.replace(' · ', ' · ') })
  sets[`line:${key}`] = { kind: 'line', name: lineName(h, l), items }
}

// ═══ 3 结构目录 ═══
const shiyi = [
  ['系辞上', 65, 76, '十二章', 'xici-shang'],
  ['系辞下', 77, 85, '九章', 'xici-xia'],
  ['说卦', 86, 96, '十一章', 'shuogua'],
  ['序卦', 97, 98, '上、下篇', 'xugua'],
  ['杂卦', 99, 99, '一篇', 'zagua'],
]
const gua = (a, b) => hexes.filter((h) => h.id >= a && h.id <= b).map((h) => ({ title: h.name, from: h.id, to: h.id }))
const outline = {
  kind: 'grid',
  title: '六十四卦与十翼',
  note: '上下经之分与「十翼」之名是后世的称法',
  nodes: [
    { title: '上经', note: '乾至离，三十卦', from: 1, to: 30, children: gua(1, 30) },
    { title: '下经', note: '咸至未济，三十四卦', from: 31, to: 64, children: gua(31, 64) },
    { title: '十翼', note: '彖、象、文言散在各卦之下；这里只列单独成篇的五种', from: 65, to: 99,
      children: shiyi.map(([title, from, to, note, card]) => ({ title, from, to, note, card })) },
  ],
}

// ═══ 4 夹具 ═══
const idOfBin = new Map(hexes.map((h) => [h.binary, h.id]))
const fx = {
  _doc: {
    binary: '6 位字符串,自下而上,下标 0 = 初爻,「1」阳「0」阴(hexagrams.json 的 binary)',
    zong: 'getZongGua(binary)(transforms.js):binary 倒序,即上下颠倒;结果换回卦序号',
    cuo: 'getCuoGua(binary):逐爻阴阳互换;结果换回卦序号',
    hu: 'getHuGua(binary):二三四爻为下卦、三四五爻为上卦;结果换回卦序号',
    'lines[].yang': 'binary[pos-1] === "1"(analyzePosition.isYang)',
    'lines[].dangWei': 'analyzePosition.dangWei:阳居奇位(初三五)或阴居偶位(二四上)',
    'lines[].deZhong': 'analyzePosition.deZhong:pos 为 2 或 5(居内外卦之中,不论阴阳)',
    'lines[].zhongZheng': 'analyzePosition.zhongZheng:dangWei 且 deZhong',
    'lines[].yingPos': 'analyzePosition.corresPos:初—四、二—五、三—上',
    'lines[].xianYing': 'analyzePosition.xianYing:本爻与应爻阴阳相异即「有应」(站内叫相应;同性为敌应)',
    'lines[].chengGang': 'analyzePosition.chengGang:阴爻且其下一爻为阳(阴乘刚)',
    'lines[].chengYang': 'analyzePosition.chengYang:阴爻且其上一爻为阳(阴承阳)',
    'lines[].title': 'lineTitle(pos, yang):初九、六二……',
  },
  hexagrams: hexes.map((h) => ({
    id: h.id, name: h.name, binary: h.binary,
    zong: idOfBin.get(getZongGua(h.binary)), cuo: idOfBin.get(getCuoGua(h.binary)), hu: idOfBin.get(getHuGua(h.binary)),
  })),
  lines: hexes.flatMap((h) => analyzeAllPositions(h.binary).map((a) => ({
    hex: h.id, pos: a.pos, yang: a.isYang, dangWei: a.dangWei, deZhong: a.deZhong, zhongZheng: a.zhongZheng,
    yingPos: a.corresPos, xianYing: a.xianYing, chengGang: a.chengGang, chengYang: a.chengYang, title: a.title,
  }))),
}
if (fx.hexagrams.some((x) => !x.zong || !x.cuo || !x.hu)) throw new Error('夹具:有卦的综 / 错 / 互找不到卦序号')

// ═══ 5 第三期:读法与背诵(机算)═══
// 每卦的彖传段、大象段:label 为「彖」的那段;label 为「象」而不属某一爻的那段
const tuanSeg = (c) => c.segs.findIndex((x) => x.label === '彖')
const daxiangSeg = (c) => c.segs.findIndex((x) => x.label === '象' && x.line == null)
const gua64 = book.chapters.slice(0, 64)
for (const c of gua64) if (tuanSeg(c) < 0 || daxiangSeg(c) < 0) throw new Error(`第 ${c.no} 卦找不到彖或大象段`)
const paths = [
  { key: 'jing-only', title: '只读经文', note: '只排卦辞与爻辞，传文收起；第一遍可以这么读', layer: 'jing' },
  { key: 'daxiang', title: '通读大象', note: '六十四卦各一条，多作「君子以……」', items: gua64.map((c) => ({ ch: c.no, seg: daxiangSeg(c) })) },
  { key: 'tuan', title: '通读彖传', note: '一卦一段，解卦名与卦辞', items: gua64.map((c) => ({ ch: c.no, seg: tuanSeg(c) })) },
]
const recite = [
  { title: '大象六十四条', note: '一卦一条，上句说卦象，下句多是「君子以……」', items: gua64.map((c) => ({ ch: c.no, seg: daxiangSeg(c), note: nameOf(c.no) })) },
]

// ═══ 输出 ═══
// 我方文字(note 等)的半角标点写盘前归全角;k 是原文子串不动
const derived = widenNotes({ xrefs, sets, outline, paths, recite })
fs.mkdirSync(OUT_DIR, { recursive: true })
const w = (f, o) => fs.writeFileSync(path.join(OUT_DIR, f), JSON.stringify(o, null, 1) + '\n')
// 人核过了(主会话 2026-11-30):直接写进 derived/yijing/,build-study 会并进正式包
fs.mkdirSync(path.join(ROOT, 'scripts/authored/desk-study/derived/yijing'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'scripts/authored/desk-study/derived/yijing/phase2.json'), JSON.stringify(derived, null, 1) + '\n')
w('yijing-fixtures.json', fx)

// ═══ 过闸:人写的 yijing.json + 派生,在内存里合并(只做 build-study 里与这几个键有关的那几步)═══
const src = readJson('scripts/authored/desk-study/yijing.json')
const cards = Object.fromEntries(Object.entries(src.cards).map(([k, c]) => {
  if (!c.eg?.src) return [k, c]
  const { src: _s, ...eg } = c.eg
  return [k, { ...c, eg }]
}))
const pack = { book: 'yijing', v: 1, layers: src.layers, marks: {}, cards, ...derived }
const r = checkStudy(pack, book)

// ═══ 报告 ═══
console.log(`互指 ${xrefs.length} 条:系辞引爻 ${xrefs.filter((x) => x.kind === "quote").length}、文言归爻 ${xrefs.filter((x) => x.from.ch <= 2).length}、序卦 ${xrefs.filter((x) => x.from.ch === 97 || x.from.ch === 98).length}、杂卦 ${xrefs.filter((x) => x.from.ch === 99).length}、系辞下点卦名 ${xrefs.filter((x) => x.kind === "gloss" && x.from.ch >= 77 && x.from.ch <= 85).length}`)
console.log(`一爻一汇 ${Object.keys(sets).length} 组 · 结构目录 3 块 · 夹具 ${fx.hexagrams.length} 卦 ${fx.lines.length} 爻`)
console.log('\n—— 系辞引爻 ——'); for (const x of xrefs.filter((y) => y.kind === 'quote')) console.log(`  ${byNo.get(x.from.ch).title} 第${x.from.seg}段「${x.from.k}」 → ${byNo.get(x.to.ch).title} 爻辞段 ${x.to.seg}`)
console.log('\n—— 文言归爻 ——'); for (const x of xrefs.filter((y) => y.from.ch <= 2)) console.log(`  ${byNo.get(x.from.ch).title}文言 第${x.from.seg}段「${x.from.k}」 → ${byNo.get(x.to.ch).title} 爻辞段 ${x.to.seg}(${x.note})`)
console.log('\n—— 机器定不了(留人核)——'); for (const u of unresolved) console.log('  ' + JSON.stringify(u))
console.log('\n—— 提示 ——'); for (const n of notes) console.log('  ' + n)
console.log('\n—— 过闸 ——')
if (r.errors.length) { console.log(`✗ ${r.errors.length} 条:`); r.errors.forEach((e) => console.log('  ✗ ' + e)) } else console.log('✓ checkStudy 无错误')
if (r.offsite.length) console.log(`  站外引文待人核 ${r.offsite.length} 处`)
process.exit(r.errors.length ? 1 : 0)
