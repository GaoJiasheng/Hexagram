// 读法包 · 机算部分(docs/desk-reading-spec.md §8,2026-12-05)—— F 诗词曲、G 条文与表、I 古文、H 命理、D 战国策、A 参同契这几类里,
// 凡是能从原文与站内现成数据算出来的,一律在这里算,不交 Codex:
//   F:每首的起止(poemsOf)、格律 prosody(平水韵 / 词林正韵 / 中原音韵,src/features/reader/prosody.js 同一套)、诗目 / 诗人 / 词牌 / 曲牌目录
//   G:方名与方在全书各处(伤寒、金匮)、六经目录(伤寒,src/data/zhongyi/shanghan-liujing.json)、三品 × 部的表与药名目录(本草)
//   I:卷目(古文观止)、课本筛读与课本背诵(scripts/sources/guwen/textbook.json)、出处 / 作者与文体目录
//   H:滴天髓原文 / 原注 / 任氏三层、穷通宝鉴调候表、三命通会六十日时表、歌诀背诵
//   D:战国策按年代(src/data/zong/zhanguoce-map.json)· A:参同契卦名桥到周易(src/data/dao/zhushi-anchored/cantongqi.json 的 hex)
// machineExtras(id, book) → { layers?, marks?, outline?, indexes?, sets?, recite?, paths?, xrefs?, prosody?, notes:[…] };assemblePack 并进包。
// 一切落点都由 check-desk-study 的闸逐条回查;站内数据的段下标与书桌段下标对不上的,丢掉那一条并记 notes,不硬凑。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyzeParagraphs, isVerseText } from '../../../src/features/reader/prosody.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
const tryJson = (f) => { try { return readJson(f) } catch { return null } }
const len = (s) => [...String(s ?? '')].length
const cut = (s, n) => (len(s) <= n ? s : [...s].slice(0, n - 1).join('') + '…')
const HAN = /\p{Script=Han}/u
const segsOf = (book, ch) => (book.chapters.find((c) => c.no === ch)?.segs || [])

// ───────────────────────── 分类 ─────────────────────────
export const POEM_BOOKS = ['tangshi300', 'songci300', 'songci-buyi', 'yuanqu', 'wuzhenpian']
export const MINGLI_BOOKS = ['zhenquan', 'qiongtong', 'ditiansui', 'yuanhai', 'sanming', 'wuxingdayi', 'lixuzhong', 'luoluzi', 'yuzhao']

// ───────────────────────── F 一首的起止 ─────────────────────────
/**
 * 一首诗 / 一阕词 / 一支曲在内容包里的起止:[{ch, from, to, title}](from 是这一首的「首段」——唐诗是诗题段,段旨挂在这里)。
 * 唐诗:诗题段(kind: title)起;宋词、元曲:一章一首;悟真篇:七言四韵四段一首、绝句与西江月两段一首,序与《读周易参同契》各一篇。
 */
export function poemsOf(id, book) {
  const out = []
  for (const c of book.chapters || []) {
    const n = (c.segs || []).length
    if (!n) continue
    if (id === 'tangshi300') {
      let cur = null
      c.segs.forEach((s, i) => {
        if (s.kind === 'title') { if (cur) out.push(cur); cur = { ch: c.no, from: i, to: i, title: s.o.replace(/^《|》$/g, '') } }
        else if (cur) cur.to = i
      })
      if (cur) out.push(cur)
    } else if (id === 'wuzhenpian') {
      const per = { 2: 4, 3: 2, 4: 2, 5: 2 }[c.no]
      if (!per) { out.push({ ch: c.no, from: 0, to: n - 1, title: c.title }); continue }
      const starts = []
      for (let i = 0; i < n; i += per) starts.push(i)
      if (starts.length > 1 && n - starts.at(-1) < per) starts.pop()   // 末尾不足一首的并进最后一首
      starts.forEach((st, k) => out.push({ ch: c.no, from: st, to: (starts[k + 1] ?? n) - 1, title: `${c.title} · 其${k + 1}` }))
    } else out.push({ ch: c.no, from: 0, to: n - 1, title: c.title })
  }
  return out
}

// ───────────────────────── F 格律 ─────────────────────────
const rhymeBooks = {}
const rhymeBook = (scheme) => (rhymeBooks[scheme] ??= readJson(`src/data/rhyme/${scheme}.json`))
const TONE_CODE = (x) => (x.tone === '平' ? 'p' : x.tone === '仄' ? (x.ru ? 'r' : 'z') : x.tone === '多' ? 'd' : '.')
/** 各书各章用哪部韵书、标不标平仄(同站内格律层 CorpusReadPage 的 prosodyFor;悟真篇按诗体分)。 */
export function prosodyPlan(id, ch) {
  if (id === 'tangshi300') return { scheme: 'pingshui', tones: ch >= 4 }
  if (id === 'songci300' || id === 'songci-buyi') return { scheme: 'cilin', tones: false }
  if (id === 'yuanqu') return { scheme: 'zhongyuan', tones: false }
  if (id === 'wuzhenpian') return ch === 1 ? null : ch === 4 ? { scheme: 'cilin', tones: false } : { scheme: 'pingshui', tones: ch !== 6 }
  return null
}
/** prosody 键:{ parts:{韵部键: 名}, chapters:{章:{scheme, tones, segs:{段:[[平仄串, 韵部键, 色号]…]}}} }。 */
export function prosodyOf(id, book) {
  const parts = {}
  const chapters = {}
  for (const c of book.chapters || []) {
    const plan = prosodyPlan(id, c.no)
    if (!plan) continue
    const books = { pingshui: rhymeBook('pingshui'), [plan.scheme]: rhymeBook(plan.scheme) }
    const res = analyzeParagraphs(c.segs.map((s) => s.o || ''), { scheme: plan.scheme, tones: plan.tones, books })
    const segs = {}
    res.forEach((lines, i) => {
      if (!lines) return
      segs[i] = lines.map((ln) => {
        const key = ln.pick?.key || ''
        if (key) parts[key] = ln.pick.label
        return [plan.tones ? ln.chars.map(TONE_CODE).join('') : '', key, ln.color || 0]
      })
    })
    if (Object.keys(segs).length) chapters[c.no] = { scheme: plan.scheme, tones: plan.tones, segs }
  }
  return Object.keys(chapters).length ? { parts, chapters } : null
}

// ───────────────────────── 小工具 ─────────────────────────
/** 名字 → 汇读键里用的短 id(拼音太重,用序号;名字放在 name 里)。 */
const keyer = (prefix) => { const m = new Map(); return (name) => { if (!m.has(name)) m.set(name, `${prefix}:${prefix[0]}${m.size + 1}`); return m.get(name) } }
/** 按名字归组成汇读 + 一张目录。groups: Map(name → [{at, note}])。 */
function groupIndex({ key, title, note, kind, prefix, groups, min = 1 }) {
  const id = keyer(prefix)
  const sets = {}, items = []
  for (const [name, arr] of groups) {
    if (arr.length < min) continue
    const k = id(name)
    sets[k] = { kind, name, items: arr }
    items.push({ title: name, sets: [k], note: `${arr.length} ${kind === 'formula' ? '处' : '首'}` })
  }
  return items.length ? { sets, index: { key, title, ...(note ? { note } : {}), items } } : { sets: {}, index: null }
}
const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v) }

// ───────────────────────── F ─────────────────────────
function extrasF(id, book, notes) {
  const x = { indexes: [], sets: {} }
  const poems = poemsOf(id, book)
  if (id === 'tangshi300') {
    // 诗人:站内 tangshi-poets.json(para = 诗题段下标)
    const tp = tryJson('src/data/tangshi/tangshi-poets.json')
    const poetOf = new Map()
    let miss = 0
    for (const p of tp?.poets || []) for (const q of p.poems || []) {
      const s = segsOf(book, q.ch)[q.para]
      if (s?.kind === 'title') poetOf.set(`${q.ch}|${q.para}`, p.name); else miss++
    }
    if (miss) notes.push(`唐诗诗人表有 ${miss} 首的诗题段对不上,没收`)
    const groups = new Map()
    for (const p of poems) { const n = poetOf.get(`${p.ch}|${p.from}`); if (n) push(groups, n, { at: { ch: p.ch, seg: p.from }, note: cut(p.title, 40) }) }
    const g = groupIndex({ key: 'poets', title: '诗人', note: '按入选首数排', kind: 'poet', prefix: 'poet', groups: new Map([...groups].sort((a, b) => b[1].length - a[1].length)) })
    Object.assign(x.sets, g.sets)
    const setOf = Object.fromEntries(Object.entries(g.sets).map(([k, s]) => [s.name, k]))
    x.indexes.push({ key: 'poems', title: '诗目', note: '三百二十首，按体裁', items: poems.map((p) => ({ title: cut(p.title, 40), at: { ch: p.ch, seg: p.from }, ...(setOf[poetOf.get(`${p.ch}|${p.from}`)] ? { tags: [setOf[poetOf.get(`${p.ch}|${p.from}`)]] } : {}) })) })
    if (g.index) x.indexes.push(g.index)
    const n = (ch) => poems.filter((p) => p.ch === ch).length
    const node = (c) => ({ title: c.title, note: `${n(c.no)} 首`, from: c.no, to: c.no })
    // 前三章是古体(五古、七古、乐府),其余是近体(律诗、绝句);块的首尾照实有的章取
    const block = (title, note, cs) => (cs.length ? [{ title, note, from: cs[0].no, to: cs.at(-1).no, children: cs.map(node) }] : [])
    const nodes = [...block('古体', '五古、七古、乐府', book.chapters.filter((c) => c.no <= 3)), ...block('近体', '律诗、绝句', book.chapters.filter((c) => c.no >= 4))]
    if (nodes.length) x.outline = { kind: 'tree', title: '体裁', note: '照蘅塘退士原编的分体', nodes }
  }
  if (id === 'songci300' || id === 'yuanqu') {
    const forms = new Map(), poets = new Map(), modes = new Map()
    for (const c of book.chapters) {
      const t = c.title || ''
      const author = /[（(]([^）)]+)[）)]$/.exec(t)?.[1]?.replace(/·.*$/, '')
      const form = t.replace(/[（(][^）)]*[）)]$/, '').split(/[·.\s]/)[0].trim()
      const at = { ch: c.no, seg: 0 }
      if (form) push(forms, form, { at, note: cut(t, 40) })
      if (id === 'songci300' && author) push(poets, author, { at, note: cut(t, 40) })
      if (id === 'yuanqu') for (const [i, s] of c.segs.entries()) { const m = /^【([^】]+)】/.exec(s.o || ''); if (m) { push(modes, m[1], { at: { ch: c.no, seg: i, k: m[0] }, note: cut(t, 40) }); break } }
    }
    const byN = (m) => new Map([...m].sort((a, b) => b[1].length - a[1].length))
    const f = groupIndex({ key: id === 'yuanqu' ? 'qupai' : 'cipai', title: id === 'yuanqu' ? '曲牌' : '词牌', note: '题目里机取，按首数排', kind: 'form', prefix: 'form', groups: byN(forms) })
    Object.assign(x.sets, f.sets); if (f.index) x.indexes.push(f.index)
    if (id === 'songci300') { const p = groupIndex({ key: 'poets', title: '词人', note: '题目括注里机取', kind: 'poet', prefix: 'poet', groups: byN(poets) }); Object.assign(x.sets, p.sets); if (p.index) x.indexes.push(p.index) }
    if (id === 'yuanqu') {
      // 宫调:每支曲第一个【…】(只收在宫调名单里的,套数里的【幺】【煞】不算)
      const GONG = /^(黄钟|正宫|大石调|小石调|仙吕|中吕|南吕|双调|越调|商调|商角调|般涉调|高平调|歇指调|宫调|角调|道宫)$/
      const m2 = new Map([...modes].filter(([k]) => GONG.test(k)))
      const g = groupIndex({ key: 'gongdiao', title: '宫调', kind: 'form', prefix: 'mode', groups: byN(m2) })
      Object.assign(x.sets, g.sets); if (g.index) x.indexes.push(g.index)
    }
  }
  const pr = prosodyOf(id, book)
  if (pr) x.prosody = pr
  return x
}

// ───────────────────────── G ─────────────────────────
export const FORMULA_DEF = /^([^，。；：\s（(]{2,14}?(?:汤|散|丸|饮|膏|煎|酒|丹|浆))方(?:[：:（(].*)?$/
const RECIPE_LINE = /^上[一二三四五六七八九十百]+味|　/   // 药味行与煎服法行(全角空格分隔的药味、「上七味」起头)
/** 伤寒、金匮:方名(定义段「X汤方」)与它在全书各处(「X汤主之」……),最长匹配、不跨方名。 */
export function formulasOf(book) {
  const defs = new Map()
  for (const c of book.chapters) c.segs.forEach((s, i) => { const o = s.o || ''; const m = FORMULA_DEF.exec(o); if (m && len(o) <= 40) push(defs, m[1], { ch: c.no, seg: i }) })
  const names = [...defs.keys()].sort((a, b) => b.length - a.length)
  const uses = new Map()
  for (const c of book.chapters) c.segs.forEach((s, i) => {
    const o = s.o || ''
    if (FORMULA_DEF.test(o) || RECIPE_LINE.test(o)) return
    const taken = []
    for (const n of names) {
      for (let p = o.indexOf(n); p >= 0; p = o.indexOf(n, p + 1)) {
        if (taken.some(([a, b]) => p < b && a < p + n.length)) continue
        taken.push([p, p + n.length])
        const arr = uses.get(n) || []
        if (!arr.some((u) => u.ch === c.no && u.seg === i)) push(uses, n, { ch: c.no, seg: i })
      }
    }
  })
  return { defs, uses, names: [...defs.keys()] }
}
function extrasG(id, book, notes) {
  const x = { indexes: [], sets: {} }
  if (id === 'shanghanlun' || id === 'jinkui') {
    const { defs, uses, names } = formulasOf(book)
    const groups = new Map()
    for (const n of names) {
      // 第一条是方的定义段(note「方」;规格 §8.8 W3),其余是用到它的条文,按书的次序
      const byAt = (a, b) => a.at.ch - b.at.ch || a.at.seg - b.at.seg
      const def = defs.get(n).map((d) => ({ at: { ...d, k: n }, note: '方' })).sort(byAt)
      const use = (uses.get(n) || []).map((u) => ({ at: { ...u, k: n } })).sort(byAt)
      groups.set(n, [...def, ...use].slice(0, 60))
    }
    const g = groupIndex({ key: 'formulas', title: '方名', note: '按方首见先后；只列出处与原文', kind: 'formula', prefix: 'formula', groups })
    Object.assign(x.sets, g.sets)
    if (g.index) { for (const it of g.index.items) { const d = defs.get(it.title)[0]; it.at = { ...d, k: it.title } } x.indexes.push(g.index) }
    notes.push(`方名 ${names.length} 个(定义段「X汤方」机取)`)
  }
  if (id === 'shanghanlun') {
    const lj = tryJson('src/data/zhongyi/shanghan-liujing.json')
    if (lj) {
      const span = (chs) => ({ from: Math.min(...chs), to: Math.max(...chs) })
      const chT = (n) => book.chapters.find((c) => c.no === n)?.title || ''
      const grp = (k) => lj.groups.find((g) => g.key === k)
      const six = lj.channels.map((c) => ({ title: c.label, note: cut(c.quote, 40), ...span(c.chapters) }))
      const kids = (chs) => chs.map((n) => ({ title: chT(n), from: n, to: n }))
      x.outline = { kind: 'tree', title: '六经与篇次', note: '篇次照原书；归经照站内六经目录', nodes: [
        { title: grp('qian').label, ...span(grp('qian').chapters), children: kids(grp('qian').chapters) },
        { title: '六经', note: '受病次第见《伤寒例》', ...span(lj.channels.flatMap((c) => c.chapters)), children: six },
        { title: grp('hou').label, ...span(grp('hou').chapters), children: kids(grp('hou').chapters) },
        { title: grp('zhifa').label, note: '原书按法另排的一套目录', ...span(grp('zhifa').chapters), children: kids(grp('zhifa').chapters) },
      ] }
    }
  }
  if (id === 'bencaojing') {
    const rows = [], cols = [], cells = {}
    for (const c of book.chapters) {
      const m = /^(.+部)(上|中|下)品$/.exec(c.title || '')
      if (!m) continue
      if (!rows.includes(m[2])) rows.push(m[2])
      if (!cols.includes(m[1])) cols.push(m[1])
      cells[`${m[2]}|${m[1]}`] = { title: c.title, at: { ch: c.no }, n: c.segs.length }
    }
    x.outline = { kind: 'matrix', title: '三品 × 六部', note: '照本站底本篇目排；格内是这一篇收的药数', rows: rows.map((r) => ({ key: r, title: `${r}品` })), cols: cols.map((c) => ({ key: c, title: c })), cells }
    const items = []
    for (const c of book.chapters) c.segs.forEach((s, i) => { const name = /^([^　\s，。]{1,8})　/.exec(s.o || '')?.[1]; if (name) items.push({ title: name, at: { ch: c.no, seg: i, k: name }, note: c.title }) })
    x.indexes.push({ key: 'herbs', title: '药名', note: '按本站底本次序；只列出处', items })
  }
  return x
}

// ───────────────────────── I ─────────────────────────
const GRADE = { '7a': '七年级上册', '7b': '七年级下册', '8a': '八年级上册', '8b': '八年级下册', '9a': '九年级上册', '9b': '九年级下册', h1a: '高中必修上册', h1b: '高中必修下册', h2a: '选择性必修上册', h2m: '选择性必修中册', h2b: '选择性必修下册' }
const isJunior = (v) => /^[789]/.test(v)
const GENRES = [['表', /表$/], ['书', /书$/], ['序', /序$/], ['记', /记$/], ['论', /论$|^论/], ['说', /说$/], ['赋', /赋$/], ['传', /传$/], ['铭', /铭$/], ['辞', /辞$|辞并序$/], ['疏', /疏$/], ['文', /文$/]]
function extrasI(id, book, notes) {
  const x = { indexes: [], sets: {}, paths: [], recite: [] }
  const tb = tryJson('scripts/sources/guwen/textbook.json')?.[id] || {}
  const inBook = Object.entries(tb).map(([ch, v]) => ({ ch: Number(ch), v })).filter((e) => book.chapters.some((c) => c.no === e.ch)).sort((a, b) => a.ch - b.ch)
  const jr = inBook.filter((e) => isJunior(e.v.volume)), sr = inBook.filter((e) => !isJunior(e.v.volume))
  const pathOf = (key, title, arr) => (arr.length ? { key, title, note: `统编版${title.slice(2)}所收，${arr.length} 篇`, items: arr.map((e) => ({ ch: e.ch })) } : null)
  for (const p of [pathOf('kebe-chuzhong', '课本初中', jr), pathOf('kebe-gaozhong', '课本高中', sr)]) if (p) x.paths.push(p)
  for (const [t, arr] of [['课本 · 初中', jr], ['课本 · 高中', sr]]) if (arr.length) x.recite.push({ title: t, note: '整篇背诵；正文依课本', items: arr.map((e) => ({ ch: e.ch, note: GRADE[e.v.volume] || e.v.volume })) })
  if (inBook.length) x.indexes.push({ key: 'kebe', title: '课本篇目', note: '统编版初高中语文课本', items: inBook.map((e) => ({ title: book.chapters.find((c) => c.no === e.ch).title, at: { ch: e.ch }, note: GRADE[e.v.volume] || e.v.volume })) })
  // 出处 / 作者:古文观止取站内 meta 的 source;课本补编取课本出处注里的第一个书名
  const src = new Map()
  if (id === 'guwenguanzhi') {
    const meta = tryJson('src/data/guwen/guwenguanzhi-meta.json')
    for (const p of meta?.pieces || []) if (book.chapters.some((c) => c.no === p.no)) push(src, p.source, { at: { ch: p.no, seg: 0 }, note: cut(p.title, 40) })
    x.outline = { kind: 'tree', title: '十二卷', note: '照吴楚材、吴调侯原编的卷次', nodes: (meta?.volumes || []).map((v) => ({ title: v.title, note: `${v.to - v.from + 1} 篇`, from: v.from, to: v.to })) }
  } else {
    for (const c of book.chapters) { const n = /《([^》]+)》/.exec(tb[c.no]?.sourceNote || '')?.[1]; if (n) push(src, n.replace(/笺疏|校注|集解|译注|选注/g, ''), { at: { ch: c.no, seg: 0 }, note: cut(c.title, 40) }) }
    // 课本补编按学段:七年级至高中,一段一块(章序本来就按学段排;排不成连续的块就不出结构图)
    // 课本没收的(与妻书、洛神赋)随前一篇归块,块注里写明;块的首尾照章次连起来(中间不留空档)
    const runs = []
    for (const c of book.chapters) {
      const v = tb[c.no]?.volume
      const last = runs.at(-1)
      const label = v ? (isJunior(v) ? '初中' : '高中') : last?.title || '初中'
      if (last && last.title === label) { last.chs.push(c.no); if (!v) last.extra++ } else runs.push({ title: label, chs: [c.no], extra: v ? 0 : 1 })
    }
    const nos = book.chapters.map((c) => c.no)
    const blocks = runs.map((r, i) => ({ title: r.title, from: r.chs[0], to: i === runs.length - 1 ? nos.at(-1) : runs[i + 1].chs[0] - 1, n: r.chs.length, extra: r.extra }))
    if (new Set(blocks.map((b) => b.title)).size === blocks.length) x.outline = { kind: 'tree', title: '学段', note: '照统编版课本的学段', nodes: blocks.map(({ extra, n, ...b }) => ({ ...b, note: `${n} 篇${extra ? `（含课本之外 ${extra} 篇）` : ''}` })) }
    else notes.push('课本补编的学段排不成连续的块,不出结构图')
  }
  const s = groupIndex({ key: 'source', title: '出处与作者', kind: 'topic', prefix: 'topic', groups: new Map([...src].sort((a, b) => b[1].length - a[1].length)) })
  // groupIndex 的计数写「首」,文章改成「篇」
  if (s.index) for (const it of s.index.items) it.note = it.note.replace('首', '篇')
  Object.assign(x.sets, s.sets); if (s.index) x.indexes.push(s.index)
  // 文体:题目末字机取(取不到的不归);只是检索方便,不是文体学的分类
  const gen = new Map()
  for (const c of book.chapters) { const g = GENRES.find(([, re]) => re.test(c.title || ''))?.[0]; if (g) push(gen, g, { at: { ch: c.no, seg: 0 }, note: cut(c.title, 40) }) }
  const g = groupIndex({ key: 'genre', title: '按题目末字', note: '表、书、序、记……从题目机取，只为检索', kind: 'topic', prefix: 'genre', groups: new Map([...gen].sort((a, b) => b[1].length - a[1].length)), min: 2 })
  if (g.index) for (const it of g.index.items) it.note = it.note.replace('首', '篇')
  Object.assign(x.sets, g.sets); if (g.index) x.indexes.push(g.index)
  return x
}

// ───────────────────────── H ─────────────────────────
/** 歌诀形状的段:2–8 小句、每句 4–7 个汉字、全段 ≤ 64 字、句式整齐(句长只有一两种)。 */
export function isGejue(o) {
  const t = String(o || '').trim()
  if (!t || /[曰云「」“”]/.test(t) || len(t) > 64) return false
  const cl = t.split(/[，。；！？、]/).map((x) => [...x].filter((c) => HAN.test(c)).length).filter((n) => n > 0)
  return cl.length >= 2 && cl.length <= 8 && cl.every((n) => n >= 4 && n <= 7) && new Set(cl).size <= 2
}
/**
 * 玉照定真经:四库页经文与张注(`{{SK notes}}` 小字)逐句相间,管线把注落成独立段,故全卷偶数段是经、奇数段是注
 * (2026-12-07 对四库页 264 处小字注逐段核过;「注云：」起首的只是其中 7 条)。版式核不过(偶数段出现长段或「注云」)就不出层。
 */
export function yuzhaoLayers(book) {
  const marks = {}
  for (const c of book.chapters || []) {
    for (const [i, s] of (c.segs || []).entries()) {
      const o = s.o || ''
      if (i % 2 === 0 && (len(o) > 30 || /^注云/.test(o))) return null
      ;(marks[c.no] ??= {})[i] = { layer: i % 2 ? 'zhu' : 'jing' }
    }
  }
  return Object.keys(marks).length ? { marks } : null
}

/** 穷通宝鉴各干章里的小题段(「三春乙木总论」「三春乙木」「春月之土」「论壬水」「五行总论」):段短、无句读,标成小题层。 */
export const QIONGTONG_HEAD = /^(?:三[春夏秋冬][甲乙丙丁戊己庚辛壬癸][木火土金水](?:总论)?|[春夏秋冬]月之[木火土金水]|论[甲乙丙丁戊己庚辛壬癸]?[木火土金水]|五行总论)$/
export function qiongtongHeads(book) {
  const marks = {}
  for (const c of book.chapters || []) {
    for (const [i, s] of (c.segs || []).entries()) if (QIONGTONG_HEAD.test((s.o || '').trim())) (marks[c.no] ??= {})[i] = { layer: 'ti' }
  }
  if (!Object.keys(marks).length) return null
  return { layers: { ti: { name: '小题', style: 'flush-bold', note: '原书各干章内按季、按月分节的小题', toc: '各干章内的分节小题' } }, marks }
}

function extrasH(id, book, notes, spread) {
  const x = { recite: [], paths: [] }
  if (id === 'ditiansui') {
    // 原文(歌诀)· 原注 · 任氏曰(连同其后的续段与命例):原文段 = 章首段,或下一段以「原注」起
    x.layers = { jing: { name: '原文', style: 'flush-bold', note: '旧题京图撰的歌诀本文', toc: '歌诀本文' }, zhu: { name: '原注', style: 'indent', note: '旧题刘基所注', toc: '旧注' }, ren: { name: '任氏曰', style: 'flush', toc: '任铁樵的阐微与命例' } }
    x.marks = {}
    const jing = []
    for (const c of book.chapters) c.segs.forEach((s, i) => {
      const o = s.o || ''
      const layer = /^原注/.test(o) ? 'zhu' : (i === 0 || /^原注/.test(c.segs[i + 1]?.o || '')) && !/^任氏/.test(o) ? 'jing' : 'ren'
      ;(x.marks[c.no] ??= {})[i] = { layer }
      if (layer === 'jing') jing.push({ ch: c.no, seg: i })
    })
    x.paths.push({ key: 'jing-only', title: '只读原文', note: '先把歌诀通读一遍', layer: 'jing' })
    x.recite.push({ title: '原文歌诀', note: `${jing.length} 条`, items: jing })
  } else {
    const cand = []
    for (const c of book.chapters) c.segs.forEach((s, i) => { if (isGejue(s.o)) cand.push({ ch: c.no, seg: i }) })
    const pick = spread(cand, 60)
    if (pick.length >= 8) x.recite.push({ title: '歌诀', note: `句式整齐的韵语，全书 ${cand.length} 条里摊开取`, items: pick })
    else notes.push(`歌诀形状的段只有 ${cand.length} 条,不出背诵组`)
  }
  if (id === 'yuzhao') {
    const ly = yuzhaoLayers(book)
    if (ly) {
      x.layers = { jing: { name: '经', style: 'flush-bold', note: '旧题郭璞撰的经文，四言六言相间，卷末七言《正道歌》', toc: '经文断语' }, zhu: { name: '注', style: 'indent', note: '旧题张顒注，逐句随经', toc: '随句之注' } }
      x.marks = ly.marks
      x.paths.push({ key: 'jing-only', title: '只读经文', note: '先把经文通读一遍', layer: 'jing' })
    } else notes.push('玉照定真经经注相间的版式对不上(偶数段过长或「注云」落在偶数段),不出经 / 注两层')
  }
  if (id === 'qiongtong') {
    const ly = qiongtongHeads(book)
    if (ly) { x.layers = ly.layers; x.marks = ly.marks }
    const m = tryJson('src/data/mingli/matrix/qiongtong.json')
    const GAN = [...'甲乙丙丁戊己庚辛壬癸']
    const chOf = Object.fromEntries(GAN.map((g) => [g, book.chapters.find((c) => (c.title || '').includes(`论${g}`))?.no]))
    const months = [...new Set((m?.cells || []).map((c) => c.month))]
    const cells = {}
    let bad = 0
    for (const c of m?.cells || []) {
      const ch = chOf[c.gan]
      const o = ch && segsOf(book, ch)[c.quotePara ?? c.para]?.o
      if (!o || !o.includes(c.quote)) { bad++; continue }
      cells[`${c.gan}|${c.month}`] = { title: (c.yong || []).join(''), at: { ch, seg: c.quotePara ?? c.para, k: c.quote } }
    }
    if (bad) notes.push(`调候表 ${bad} 格的引文在书桌段落里对不上,没收`)
    if (Object.keys(cells).length) x.outline = { kind: 'matrix', title: '调候 · 十干 × 十二月', note: '格内是书里所取之神；只排原书，不断命', rows: GAN.filter((g) => chOf[g]).map((g) => ({ key: g, title: `${g}日` })), cols: months.map((mm) => ({ key: mm, title: mm })), cells }
  }
  if (id === 'sanming') {
    const m = tryJson('src/data/mingli/matrix/sanming-rishi.json')
    const cells = {}
    let bad = 0
    for (const c of m?.cells || []) { if (segsOf(book, c.ch)[c.para] == null) { bad++; continue } cells[`${c.day}|${c.hour}`] = { title: `${c.day}日${c.hour}时`, at: { ch: c.ch, seg: c.para } } }
    if (bad) notes.push(`六十日时表 ${bad} 格对不上段,没收`)
    const days = [...new Set((m?.cells || []).map((c) => c.day))], hours = [...new Set((m?.cells || []).map((c) => c.hour))]
    if (Object.keys(cells).length) x.outline = { kind: 'matrix', title: '六十日 × 十二时', note: '卷八、卷九的日时断语当目录用；只排原书', rows: days.map((d) => ({ key: d, title: d })), cols: hours.map((h) => ({ key: h, title: `${h}时` })), cells }
  }
  return x
}

// ───────────────────────── D / A ─────────────────────────
function extrasD(id, book, notes) {
  const x = { indexes: [] }
  if (id === 'zhanguoce') {
    const m = tryJson('src/data/zong/zhanguoce-map.json')
    const ps = (m?.pieces || []).filter((p) => book.chapters.some((c) => c.no === p.ch)).sort((a, b) => a.from - b.from || a.ch - b.ch)
    if (ps.length) x.indexes.push({ key: 'era', title: '按年代', note: '只据篇中人物在位推定；存疑的放宽区间', items: ps.map((p) => ({ title: p.title, at: { ch: p.ch }, note: cut(p.label, 40) })) })
    else notes.push('战国策年代表取不到')
  }
  return x
}
function extrasA(id, book, notes) {
  const x = { xrefs: [] }
  // 参同契借卦象、不是引《周易》的原话:记作 echo(预览条写「又见」),不用 quote(「引自」会让人以为是引文)
  if (id === 'cantongqi') {
    const z = tryJson('src/data/dao/zhushi-anchored/cantongqi.json') || {}
    const gua = tryJson('src/data/yijing/hexagrams.json')
    const nameOf = (n) => (Array.isArray(gua) ? gua : gua?.hexagrams || []).find((h) => h.number === n || h.no === n || h.id === n)?.name
    let bad = 0
    for (const [ch, segs] of Object.entries(z)) for (const [seg, list] of Object.entries(segs)) for (const a of list) {
      if (a.hex == null) continue
      const o = segsOf(book, Number(ch))[Number(seg)]?.o
      if (!o || !o.includes(a.term)) { bad++; continue }
      const nm = nameOf(a.hex)
      x.xrefs.push({ from: { ch: Number(ch), seg: Number(seg), k: a.term }, to: { book: 'yijing', ch: a.hex }, kind: 'echo', note: nm ? `借${nm}卦之象` : '借卦象' })
    }
    if (bad) notes.push(`参同契桥点 ${bad} 处在书桌段落里对不上,没收`)
  }
  return x
}

/**
 * 一本书的机算部分。spread:按章摊开取的函数(study-codex 的 spreadPick,注入免循环依赖)。
 * 返回只含有内容的键,外加 notes。
 */
export function machineExtras(id, book, { cls, spread = (a, n) => a.slice(0, n) } = {}) {
  const notes = []
  const x = cls === 'F' ? extrasF(id, book, notes) : cls === 'G' ? extrasG(id, book, notes) : cls === 'I' ? extrasI(id, book, notes)
    : cls === 'H' ? extrasH(id, book, notes, spread) : cls === 'D' ? extrasD(id, book, notes) : cls === 'A' ? extrasA(id, book, notes) : {}
  const out = {}
  for (const [k, v] of Object.entries(x)) if (v != null && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) out[k] = v
  return { ...out, notes }
}
export { isVerseText }
