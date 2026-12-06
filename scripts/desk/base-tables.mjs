// 观象 · 书桌 —— 组包的机算小表(docs/desk-reading-spec.md §6.7「小表按组加」、§6.8)。
//   deriveTables(group, pack, books) → [表…]     build-base.mjs 过完真源的闸之后调,写进 <组>.base.json 的 `tables`
//   checkTables(tables, { books, concepts })      回查每个落点(章、段在,k 是该段原文精确子串)、键与字数;build-base 与 check-desk-packs 都调
//
// 只有机算,不写一个字的讲解:表里的字是原文(格名、句子)、站内现成数据里的名目,或界面上的固定说明(题、凡例一句)。
// 讲解归概念卡(Codex 写);一行能对上某张概念卡的,带 concept,App 给「卡 ›」。
//
// 表的形(App 的 BaseTable 照此解):
//   { key, title, note?, warn?, parts: [ { key, title, note?, corner?, cols: [{key, title}],
//       rows: [{ key, title, sub?, concept?, at?, from? }],                // from:'card' = 这一行的各处取自概念卡上的落点(名字单字,不按字面查)
//       cells: { "<行键>|<列键>": { t?, n, items: [{ at, note? }] } } } ] }   // t:格里写的字(没有就写 n);items 至多 CAP 条,n 是实数
//   落点一律带 book(组包不属于某一本书);k 可缺(指整段 / 整章)。
//
// 各组:
//   zhongyi  liujing 六经与藏象(素问《阴阳应象大论》五行藏象 15 × 5;伤寒《伤寒例》六经受病之次与各篇——站内 suwen-zangxiang.json /
//                    shanghan-liujing.json,check-zhongyi-shapes 已逐格回查站内段;这里再按书桌段回查一遍)
//            yaofang 药方索引(方:伤寒 / 金匮两书的方名与各处;药:两书方中药名与各方,对得上的挂《本草经》那一条)——只列出处与原文
//   dao      yinyu 隐语表(组包里每张卡的名字与别称,在参同契、黄庭内景经、悟真篇里按字面查出的各处)
//   yijing   zhanci 占辞(经文卦辞、爻辞里的占断套语,各挂到组包里讲它的那张卡;爻位卡按它标「这一爻的占辞」)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { FORMULA_DEF } from './study/machine-extras.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
const len = (s) => [...String(s ?? '')].length
const cut = (s, n) => (len(s) <= n ? s : [...s].slice(0, n - 1).join('') + '…')

/** 一格最多带几处(n 照实数)。 */
export const CAP = 60
export const TABLE_KEYS = ['key', 'title', 'note', 'warn', 'parts']
export const PART_KEYS = ['key', 'title', 'note', 'corner', 'cols', 'rows', 'cells']
export const ROW_KEYS = ['key', 'title', 'sub', 'concept', 'at', 'from']
export const MED_WARN = '⚠ 非医疗建议：这里只列出处与原文，不述功效、用法、用量。'
export const NEIDAN_WARN = '只列各书出处与原文，不演工法，不下成仙断语。'

const segOf = (books, l) => books(l.book)?.chapters?.find((c) => c.no === l.ch)?.segs?.[l.seg]
const chapterOf = (books, id, no) => books(id)?.chapters?.find((c) => c.no === no)

/** 名字与别称 → 概念 id(名字优先;同 App 的 BasePack.makeIndex)。 */
export function conceptIndex(concepts = {}) {
  const out = new Map()
  const ids = Object.keys(concepts).sort()
  for (const id of ids) for (const a of concepts[id].aliases || []) if (!out.has(a)) out.set(a, id)
  for (const id of [...ids].reverse()) out.set(concepts[id].name, id)
  return out
}

/** 在 text 里按 words 做最长匹配、不重叠;mask 里的区间跳过。返回 [{w, i}]。 */
export function scanWords(text, words, mask = []) {
  const byLen = [...new Set(words)].filter(Boolean).sort((a, b) => len(b) - len(a) || (a < b ? -1 : 1))
  const out = []
  const s = String(text)
  for (let i = 0; i < s.length;) {
    if (mask.some(([a, b]) => i >= a && i < b)) { i++; continue }
    const w = byLen.find((x) => s.startsWith(x, i) && !mask.some(([a, b]) => i < b && a < i + x.length))
    if (w) { out.push({ w, i }); i += w.length } else i++
  }
  return out
}

const cell = (items, t) => ({ ...(t ? { t } : {}), n: items.length, items: items.slice(0, CAP) })

// ═════════════════════════ 中医 ═════════════════════════

/** 六经与藏象:素问五行藏象(15 行 × 木火土金水)、伤寒六经(受病之次 + 各篇)。站内段下标与书桌对不上的,在该章里按 kw 找。 */
export function liujingTable(books, concepts, notes) {
  const parts = []
  const zx = readJson('src/data/zhongyi/suwen-zangxiang.json')
  const suwenCh = (books('suwen')?.chapters || []).find((c) => c.src?.slug === zx.source.slug && c.src?.ch === zx.source.ch)?.no
  if (suwenCh) {
    const segs = chapterOf(books, 'suwen', suwenCh).segs
    const find = (para, kw) => (segs[para]?.o?.includes(kw) ? para : segs.findIndex((s) => (s.o || '').includes(kw)))
    const cols = zx.cols.map((c) => ({ key: c.wx, title: c.wx }))   // 方位已在「五方」一行
    const cells = {}
    let bad = 0
    for (const r of zx.rows) r.cells.forEach((t, i) => {
      const seg = find(zx.cols[i].para, r.kw[i])
      if (seg < 0) { bad++; return }
      cells[`${r.key}|${zx.cols[i].wx}`] = cell([{ at: { book: 'suwen', ch: suwenCh, seg, k: r.kw[i] } }], t)
    })
    if (bad) notes.push(`五行藏象 ${bad} 格的原文在书桌段落里找不到,没收`)
    // 行名「在味」一类按字面查不到卡:只把对得上的五行挂上卡(12-06 增补)。五志、五体、五声在全组 0 处(后世名目)、
    // 五音 3 处、五方 1 处且是方剂义,不挂;列(木火土金水)不带 concept,由「在地」一行挂五行
    const ZX_ROW_CARD = { di: '五行', wei: '五味', zang: '五脏', qiao: '九窍', se: '五色' }
    const zci = conceptIndex(concepts)
    parts.push({
      key: 'zangxiang', title: '五行藏象', corner: '五行',
      note: `《素问 · ${zx.source.title}》五段排比，一格一句原文。这是书里的取象体系，不是诊断。`,
      cols, cells,
      rows: zx.rows.map((r) => {
        const cid = ZX_ROW_CARD[r.key] && zci.get(ZX_ROW_CARD[r.key])
        return cid ? { key: r.key, title: r.label, concept: cid } : { key: r.key, title: r.label }
      }),
    })
  } else notes.push('素问《阴阳应象大论》在书桌里找不到,五行藏象不出')

  const lj = readJson('src/data/zhongyi/shanghan-liujing.json')
  const sh = books('shanghanlun')
  if (sh) {
    const shCh = (slugCh) => sh.chapters.find((c) => c.src?.ch === slugCh)?.no
    const liCh = shCh(lj.source.ch)
    const liSegs = chapterOf(books, 'shanghanlun', liCh)?.segs || []
    const quoteAt = (para, q) => {
      const seg = liSegs[para]?.o?.includes(q) ? para : liSegs.findIndex((s) => (s.o || '').includes(q))
      return seg < 0 ? null : { book: 'shanghanlun', ch: liCh, seg, k: q }
    }
    const chapterItems = (chs) => chs.map((n) => shCh(n)).filter(Boolean).map((no) => ({ at: { book: 'shanghanlun', ch: no }, note: cut(chapterOf(books, 'shanghanlun', no).title, 40) }))
    const CN = (n) => (n <= 10 ? '' : n < 20 ? '十' : '二十') + (n % 10 ? '一二三四五六七八九'[n % 10 - 1] : n === 10 ? '十' : '')   // 篇号 1–29
    const span = (chs) => { const a = chs.map((n) => shCh(n)).filter(Boolean); return a.length === 1 ? `第${CN(a[0])}篇` : `第${CN(Math.min(...a))}至${CN(Math.max(...a))}篇` }
    const rows = [], cells = {}
    const ci = conceptIndex(concepts)
    const add = (key, title, chs, quote, sub) => {
      const row = { key, title }
      if (sub) row.sub = cut(sub, 60)
      if (quote) { const at = quoteAt(quote.para, quote.quote); if (at) row.at = at; else notes.push(`六经「${title}」的引句在书桌里找不到`) }
      const cid = ci.get(title)
      if (cid) row.concept = cid
      rows.push(row)
      cells[`${key}|pian`] = cell(chapterItems(chs), span(chs))
      if (quote && row.at) cells[`${key}|ci`] = cell([{ at: row.at }], cut(quote.quote, 18))
    }
    const g = (k) => lj.groups.find((x) => x.key === k)
    add(g('qian').key, g('qian').label, g('qian').chapters, null, g('qian').note)
    for (const c of lj.channels) add(c.key, c.label, c.chapters, c)
    add(g('hou').key, g('hou').label, g('hou').chapters, null, g('hou').note)
    add(g('zhifa').key, g('zhifa').label, g('zhifa').chapters, null, g('zhifa').note)
    parts.push({
      key: 'liujing', title: '伤寒六经', corner: '篇次',
      note: '二十二篇照原书篇次分组，六经各挂其篇；受病之次引《伤寒例》原句。只是目录，不画传变。',
      cols: [{ key: 'pian', title: '篇' }, { key: 'ci', title: '受病之次' }], rows, cells,
    })
  } else notes.push('书桌里没有伤寒论,六经不出')
  return { key: 'liujing', title: '六经与藏象', note: '原书自己的编排：一格一处原文，点了去读。', warn: MED_WARN, parts }
}

const NUM = '一二三四五六七八九十百千半各'
const NAME_RE = new RegExp(`^((?:半夏|五味子|百合)?[^${NUM}]*?)(?=[${NUM}]|$)`, 'u')
const NOT_DRUG = /[汤散丸方内加依余服以取煎煮如等熬炮炙切擘分右末和度法者]|^[上去]/u
/** 方的定义段(「X汤方」,≤ 40 字)后面的药味段:紧跟的一两段,遇「上 / 右 X 味」或下一个方即止。 */
function recipeSegs(segs, i) {
  const out = []
  for (let j = i + 1; j <= i + 2 && j < segs.length; j++) {
    const t = segs[j].o || ''
    if (/^[上右][一二三四五六七八九十百]+味/.test(t) || FORMULA_DEF.test(t)) break
    if (j > i + 1 && !/　/.test(t)) break
    out.push(j)
  }
  return out
}
const isDef = (o) => FORMULA_DEF.test(o) && len(o) <= 40

/** 药方索引:方(两书方名与各处)、药(两书方中药名与各方,挂《本草经》同名条)。 */
export function yaofangTable(books, concepts, notes) {
  const BOOKS = [['shanghanlun', '伤寒论'], ['jinkui', '金匮要略']].filter(([id]) => books(id))
  if (!BOOKS.length) { notes.push('书桌里没有伤寒、金匮,药方索引不出'); return null }
  // —— 方:定义段 → 名字;两书的名字并起来,在两书正文里按最长匹配找各处(药味段、煎服法段不算) ——
  const defs = new Map()   // name → [{book, ch, seg}]
  for (const [id] of BOOKS) for (const c of books(id).chapters) c.segs.forEach((s, i) => {
    const m = FORMULA_DEF.exec(s.o || '')
    if (m && isDef(s.o)) { if (!defs.has(m[1])) defs.set(m[1], []); defs.get(m[1]).push({ book: id, ch: c.no, seg: i }) }
  })
  const names = [...defs.keys()]
  const recipe = new Set()   // `${book}|${ch}|${seg}`:药味段
  for (const [id] of BOOKS) for (const c of books(id).chapters) c.segs.forEach((s, i) => { if (isDef(s.o || '')) for (const j of recipeSegs(c.segs, i)) recipe.add(`${id}|${c.no}|${j}`) })
  const uses = new Map()   // name → book → [{at}]
  const fmask = new Map()  // `${book}|${ch}|${seg}` → [[a,b]…] 方名所占(药名不在这里算)
  for (const [id] of BOOKS) for (const c of books(id).chapters) c.segs.forEach((s, i) => {
    const o = s.o || ''
    const hits = scanWords(o, names)
    if (hits.length) fmask.set(`${id}|${c.no}|${i}`, hits.map((h) => [h.i, h.i + h.w.length]))
    if (isDef(o) || recipe.has(`${id}|${c.no}|${i}`) || /^[上右][一二三四五六七八九十百]+味/.test(o)) return
    for (const h of hits) {
      const byBook = uses.get(h.w) || new Map()
      const arr = byBook.get(id) || []
      if (!arr.some((u) => u.at.ch === c.no && u.at.seg === i)) arr.push({ at: { book: id, ch: c.no, seg: i, k: h.w } })
      byBook.set(id, arr); uses.set(h.w, byBook)
    }
  })
  const fRows = [], fCells = {}
  const order = (a, b) => (a.book === b.book ? 0 : a.book === BOOKS[0][0] ? -1 : 1) || a.ch - b.ch || a.seg - b.seg
  const fkey = new Map()
  for (const n of [...names].sort((a, b) => order(defs.get(a)[0], defs.get(b)[0]))) {
    const key = `f${fRows.length + 1}`
    fkey.set(n, key)
    const d0 = defs.get(n).slice().sort(order)[0]
    fRows.push({ key, title: n, at: { ...d0, k: n } })
    for (const [id] of BOOKS) {
      const ds = defs.get(n).filter((d) => d.book === id).map((d) => ({ at: { ...d, k: n }, note: '方' }))
      const us = uses.get(n)?.get(id) || []
      if (ds.length || us.length) fCells[`${key}|${id}`] = cell([...ds, ...us])
    }
  }
  // —— 药:药味段里切出的药名(规整的「名 + 份量」才收进词表),再按最长匹配在各药味段里找(方名所占的字不算) ——
  const lex = new Set()
  const recipeList = []    // {book, ch, seg, formula}
  for (const [id] of BOOKS) for (const c of books(id).chapters) c.segs.forEach((s, i) => {
    const m = FORMULA_DEF.exec(s.o || '')
    if (!m || !isDef(s.o)) return
    for (const j of recipeSegs(c.segs, i)) {
      recipeList.push({ book: id, ch: c.no, seg: j, formula: m[1] })
      const t = c.segs[j].o || ''
      for (const tok of t.split(/[　\s，、；：。]+|(?<=）)(?=\p{Script=Han})/u).filter(Boolean)) {
        const bare = tok.replace(/（[^）]*）/g, '')
        let name = NAME_RE.exec(bare)?.[1] || ''
        name = name.replace(/(去皮|去心|去节|熬|炮|炙|切)$/u, '')
        if (len(name) >= 2 && len(name) <= 5 && /^\p{Script=Han}+$/u.test(name) && !NOT_DRUG.test(name) && bare.length > name.length) lex.add(name)
      }
    }
  })
  // 两个词连成的(「泽泻阿胶」)、带修饰的(「肥栀子」「大附子」)不当一味:词表里能由别的词拼出 / 包着别的词又只多一两个修饰字的去掉
  const words = [...lex]
  for (const w of words) {
    const others = words.filter((x) => x !== w && w.includes(x))
    if (!others.length) continue
    if (others.some((a) => others.some((b) => a + b === w))) lex.delete(w)
    else if (others.some((x) => /^(肥|大|小|生|熬|株)/u.test(w.slice(0, w.indexOf(x))) && w.endsWith(x) && w.indexOf(x) === 1)) lex.delete(w)
  }
  const herbs = new Map()   // 本草经条目名 → 落点
  for (const c of books('bencaojing')?.chapters || []) c.segs.forEach((s, i) => {
    const name = /^([^　\s，。]{1,8})　/.exec(s.o || '')?.[1]
    if (name && !herbs.has(name)) herbs.set(name, { at: { book: 'bencaojing', ch: c.no, seg: i, k: name }, part: c.title })
  })
  const drug = new Map()    // 药 → book → [{at, note}]
  for (const r of recipeList) {
    const o = segOf(books, r).o || ''
    for (const h of scanWords(o, [...lex], fmask.get(`${r.book}|${r.ch}|${r.seg}`) || [])) {
      const byBook = drug.get(h.w) || new Map()
      const arr = byBook.get(r.book) || []
      if (!arr.some((u) => u.at.ch === r.ch && u.at.seg === r.seg)) arr.push({ at: { book: r.book, ch: r.ch, seg: r.seg, k: h.w }, note: r.formula })
      byBook.set(r.book, arr); drug.set(h.w, byBook)
    }
  }
  const total = (w) => [...(drug.get(w)?.values() || [])].reduce((a, x) => a + x.length, 0)
  const dRows = [], dCells = {}
  const ci = conceptIndex(concepts)
  for (const w of [...drug.keys()].sort((a, b) => total(b) - total(a) || (a < b ? -1 : 1))) {
    const key = `d${dRows.length + 1}`
    const row = { key, title: w }
    if (ci.get(w)) row.concept = ci.get(w)
    dRows.push(row)
    for (const [id] of BOOKS) { const it = drug.get(w).get(id); if (it?.length) dCells[`${key}|${id}`] = cell(it) }
    const h = herbs.get(w)
    if (h) dCells[`${key}|bencaojing`] = cell([{ at: h.at }], h.part.replace(/部/, '').replace(/品$/, ''))
  }
  notes.push(`药方索引:方 ${fRows.length}、药 ${dRows.length}(挂上《本草经》同名条的 ${dRows.filter((r) => dCells[`${r.key}|bencaojing`]).length})`)
  const bookCols = BOOKS.map(([id, t]) => ({ key: id, title: t }))
  return {
    key: 'yaofang', title: '药方索引', note: '机器从原文里取的方名与药名，一格是几处，点了列出各处原文。', warn: MED_WARN,
    parts: [
      { key: 'fang', title: '方', corner: '方名', note: '定义段「X汤方」机取；各处是条文里提到它的地方，第一条是方本身。', cols: bookCols, rows: fRows, cells: fCells },
      { key: 'yao', title: '药', corner: '药名', note: '方后药味里机取，按用到它的方数排；本草经一栏是同名那一条所在的篇。同名未必同物。',
        cols: [...bookCols, ...(books('bencaojing') ? [{ key: 'bencaojing', title: '本草经' }] : [])], rows: dRows, cells: dCells },
    ],
  }
}

// ═════════════════════════ 内丹 ═════════════════════════

/** 隐语表:组包里每张卡的名字与别称(两字以上),在三本书里按字面最长匹配;名字是单字的,取卡上自己的落点。 */
export function yinyuTable(books, concepts, notes) {
  const COLS = [['cantongqi', '参同契'], ['huangting', '黄庭内景经'], ['wuzhenpian', '悟真篇']].filter(([id]) => books(id))
  if (!COLS.length) return null
  const owner = new Map()
  for (const [id, c] of Object.entries(concepts)) for (const w of [c.name, ...(c.aliases || [])]) if (len(w) >= 2 && !owner.has(w)) owner.set(w, id)
  const hits = new Map()   // concept → book → [{at}]
  const words = [...owner.keys()]
  for (const [bid] of COLS) for (const c of books(bid).chapters) c.segs.forEach((s, i) => {
    for (const h of scanWords(s.o || '', words)) {
      const id = owner.get(h.w)
      const byBook = hits.get(id) || new Map()
      const arr = byBook.get(bid) || []
      if (!arr.some((u) => u.at.ch === c.no && u.at.seg === i && u.at.k === h.w)) arr.push({ at: { book: bid, ch: c.no, seg: i, k: h.w } })
      byBook.set(bid, arr); hits.set(id, byBook)
    }
  })
  const rows = [], cells = {}
  const total = (id) => [...(hits.get(id)?.values() || [])].reduce((a, x) => a + x.length, 0)
  const ids = Object.keys(concepts).sort((a, b) => {
    const ta = concepts[a].tier === 'basic' ? 0 : 1, tb = concepts[b].tier === 'basic' ? 0 : 1
    return ta - tb || total(b) - total(a) || (a < b ? -1 : 1)
  })
  let fromCard = 0
  for (const id of ids) {
    const c = concepts[id]
    const row = { key: id, title: c.name, concept: id }
    const al = (c.aliases || []).filter((a) => a !== c.name)
    if (al.length) row.sub = cut(al.join(' · '), 40)
    if (!hits.has(id)) {
      // 名字只有一个字(气、坎……)按字面查太杂:用卡上自己引到的几处
      const pts = [...(c.rules || []), ...(c.eg ? [c.eg] : []), ...(c.cites || [])].filter((p) => p?.at && COLS.some(([b]) => b === p.at.book))
      if (!pts.length) continue
      row.from = 'card'; fromCard++
      for (const [bid] of COLS) {
        const it = pts.filter((p) => p.at.book === bid).map((p) => ({ at: p.at }))
        if (it.length) cells[`${id}|${bid}`] = cell(it)
      }
    } else for (const [bid] of COLS) { const it = hits.get(id).get(bid); if (it?.length) cells[`${id}|${bid}`] = cell(it) }
    rows.push(row)
  }
  notes.push(`隐语表:${rows.length} 行(按字面查 ${rows.length - fromCard},取卡上落点 ${fromCard})`)
  return {
    key: 'yinyu', title: '隐语表', note: '组包里每个词与别称在三本书里出现的各处，机器按字面查；同一个字未必同一个意思，所指看各张卡。', warn: NEIDAN_WARN,
    parts: [{ key: 'yinyu', title: '隐语', corner: '词', cols: COLS.map(([key, title]) => ({ key, title })), rows, cells }],
  }
}

// ═════════════════════════ 周易 ═════════════════════════

/** 占辞的套语(机器词表,长的在前;只认这几种字样)。哪一张卡讲它,按组包卡的名字与别称对。 */
export const ZHANCI = [
  '元亨', '利贞', '亨', '利有攸往', '无攸利', '利涉大川', '利见大人', '无不利', '不利', '元吉', '大吉', '终吉', '吉', '凶',
  '悔亡', '无悔', '有悔', '悔', '吝', '无咎', '无大咎', '咎', '厉', '有孚', '孚', '征吉', '征凶',
  '贞吉', '贞凶', '贞厉', '贞吝', '永贞', '可贞', '艰贞', '安贞', '居贞', '女贞', '君子贞', '元永贞', '贞', '勿用',
]
export function zhanciTable(books, concepts, notes) {
  const y = books('yijing')
  if (!y) return null
  const ci = conceptIndex(concepts)
  const res = new Map()   // 词 → col → [{at, note}]
  const lineName = (c, s) => `${c.title.replace(/\s.*$/, '')} · ${s.label}`
  for (const c of y.chapters.filter((x) => x.no <= 64)) c.segs.forEach((s, i) => {
    const col = s.label === '卦辞' ? 'gua' : s.line != null && s.label !== '象' ? 'yao' : null
    if (!col) return
    for (const h of scanWords(s.o || '', ZHANCI)) {
      const m = res.get(h.w) || new Map()
      const arr = m.get(col) || []
      if (!arr.some((u) => u.at.ch === c.no && u.at.seg === i)) arr.push({ at: { book: 'yijing', ch: c.no, seg: i, k: h.w }, note: col === 'gua' ? `${c.title.replace(/\s.*$/, '')} · 卦辞` : lineName(c, s) })
      m.set(col, arr); res.set(h.w, m)
    }
  })
  const rows = [], cells = {}
  const missing = []
  for (const w of ZHANCI) {
    if (!res.has(w)) continue
    const key = `z${rows.length + 1}`
    const row = { key, title: w }
    if (ci.get(w)) row.concept = ci.get(w); else missing.push(w)
    rows.push(row)
    for (const col of ['gua', 'yao']) { const it = res.get(w).get(col); if (it?.length) cells[`${key}|${col}`] = { n: it.length, items: it } }
  }
  if (missing.length) notes.push(`占辞没有对应概念卡的:${missing.join('、')}`)
  return {
    key: 'zhanci', title: '占辞', note: '卦辞、爻辞里的占断套语，机器按字样取（长的优先）。字义与各家训释看各张卡；这里不讲吉凶应验。',
    parts: [{ key: 'zhanci', title: '占辞', corner: '套语', cols: [{ key: 'gua', title: '卦辞' }, { key: 'yao', title: '爻辞' }], rows, cells }],
  }
}

// ═════════════════════════ 汇总与闸 ═════════════════════════

export function deriveTables(group, pack, books, notes = []) {
  const concepts = pack?.concepts || {}
  const out = []
  if (group === 'zhongyi') out.push(liujingTable(books, concepts, notes), yaofangTable(books, concepts, notes))
  if (group === 'dao') out.push(yinyuTable(books, concepts, notes))
  if (group === 'yijing') out.push(zhanciTable(books, concepts, notes))
  return out.filter((t) => t && t.parts?.length)
}

/** 闸:键只认上面那几样;行、列键不重复;格指得到行列;落点的书在组包 books 里(或是那几本表本来就引的书)、章段在、k 是原文子串。 */
export function checkTables(tables, { books, concepts = {}, words = [] } = {}) {
  const errors = []
  const err = (where, msg) => errors.push(`tables · ${where}:${msg}`)
  if (!Array.isArray(tables)) return ['tables 不是数组']
  const keys = new Set()
  const loc = (where, at) => {
    if (!at || typeof at.book !== 'string' || !Number.isInteger(at.ch)) return err(where, `落点缺 book / ch:${JSON.stringify(at)}`)
    const bk = books(at.book)
    if (!bk) return err(where, `书「${at.book}」不在书桌清单里`)
    const c = bk.chapters.find((x) => x.no === at.ch)
    if (!c) return err(where, `${at.book} 没有第 ${at.ch} 章`)
    if (at.seg == null) { if (at.k != null) err(where, '只到章的落点不许带 k'); return }
    const s = c.segs[at.seg]
    if (!s) return err(where, `${at.book} 第 ${at.ch} 章没有第 ${at.seg} 段`)
    if (at.k != null && !(s.o || '').includes(at.k)) err(where, `「${at.k}」不是 ${at.book} ${at.ch}.${at.seg} 原文的子串`)
  }
  const ui = (where, s) => { for (const w of words) if (String(s).includes(w)) err(where, `我方文字里有「${w}」`) }
  for (const [ti, t] of tables.entries()) {
    const tw = `第 ${ti + 1} 张`
    for (const k of Object.keys(t)) if (!TABLE_KEYS.includes(k)) err(tw, `不认识的键「${k}」`)
    if (!t.key || keys.has(t.key)) err(tw, `key 缺或重复:${t.key}`)
    keys.add(t.key)
    if (!t.title || len(t.title) > 12) err(tw, 'title 缺或超 12 字')
    for (const f of ['note', 'warn']) if (t[f] != null) { if (len(t[f]) > 80) err(tw, `${f} 超 80 字`); ui(tw, t[f].replace(/不述[^。]*。?/g, '')) }
    if (!Array.isArray(t.parts) || !t.parts.length) { err(tw, 'parts 空'); continue }
    for (const p of t.parts) {
      const pw = `${t.key}/${p.key}`
      for (const k of Object.keys(p)) if (!PART_KEYS.includes(k)) err(pw, `不认识的键「${k}」`)
      if (!p.title || !Array.isArray(p.cols) || !p.cols.length || !Array.isArray(p.rows)) { err(pw, 'title / cols / rows 缺'); continue }
      if (p.note != null) { if (len(p.note) > 80) err(pw, 'note 超 80 字'); ui(pw, p.note) }
      const ck = new Set(p.cols.map((c) => c.key)), rk = new Set()
      if (ck.size !== p.cols.length) err(pw, '列键重复')
      for (const r of p.rows) {
        for (const k of Object.keys(r)) if (!ROW_KEYS.includes(k)) err(pw, `行「${r.key}」不认识的键「${k}」`)
        if (!r.key || rk.has(r.key)) err(pw, `行键缺或重复:${r.key}`)
        rk.add(r.key)
        if (!r.title) err(pw, `行「${r.key}」没有 title`)
        if (r.concept != null && !concepts[r.concept]) err(pw, `行「${r.title}」的 concept「${r.concept}」不在组包里`)
        if (r.from != null && r.from !== 'card') err(pw, `行「${r.title}」的 from 只认 card`)
        if (r.at) loc(`${pw}/${r.title}`, r.at)
      }
      for (const [ckey, c] of Object.entries(p.cells || {})) {
        const [r, col] = ckey.split('|')
        if (!rk.has(r) || !ck.has(col)) err(pw, `格「${ckey}」指不到行或列`)
        if (!Number.isInteger(c.n) || c.n < 1 || !Array.isArray(c.items) || !c.items.length || c.items.length > Math.max(CAP, c.n)) err(pw, `格「${ckey}」的 n / items 不对`)
        if (c.t != null && (typeof c.t !== 'string' || len(c.t) > 20)) err(pw, `格「${ckey}」的 t 超 20 字`)
        for (const it of c.items || []) { loc(`${pw}/${ckey}`, it.at); if (it.note != null && len(it.note) > 40) err(pw, `格「${ckey}」条目 note 超 40 字`) }
      }
    }
  }
  return errors
}
