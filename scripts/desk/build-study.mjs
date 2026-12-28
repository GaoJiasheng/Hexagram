// 观象 · 书桌:生成「读法包」v1(格式 docs/desk-reading-spec.md §1)。 node scripts/desk/build-study.mjs [id…]
//   真源:scripts/authored/desk-study/<id>.json(人写;plan.json 是分类表,跳过)
//       + scripts/authored/desk-study/derived/<id>/*.json(各书派生脚本产出、人核过的部分,可没有)
//   → 合并、过闸(check-desk-study.mjs)→ scripts/.cache/desk-study/<id>.study.json(以后发布用)
//   内置六本另写一份 apps/desk/Desk/Study/<id>.study.json(入库;App 构建时当资源带上)。
//   drafts/ 子目录是各书代理的草稿,不扫;转正式用 scripts/desk/study/normalize-draft.mjs <id>。
//   组包接线(docs/desk-reading-spec.md §1 / §6.4b):书若属某个组包(scripts/authored/desk-base/<组>.json 的 books),把
//     scripts/.cache/desk-base/<书>.needs.json / .pillars.json(build-base 的机算产物)并进读法包的 needs / pillars,另写 base: "<组>"。
//     这三个键(观数另有 walk:<书>.walk.json,命例走读;figs:<书>.figs.json,本章图与段尾图;xing:<书>.xing.json,进阶书的形)不由人写——真源里出现算错。属于组包但没有人写真源的书(命理九本),出一份只含机算键的读法包 {book, v:1, base, needs, pillars}
//     (空的键省掉,三样全空就不出包);不带参数时这些书一并出,带书 id 时只出点名的。
//     先决条件:要出的书所在的组,若 scripts/.cache/desk-base/<组>.base.json 不在、比真源旧、或书的 needs.json 缺,
//     这里自动先调 `build-base.mjs <组>`(过不了闸就整体报错退出);发版脚本里也显式先跑一遍 build-base,两处并不冲突。
//   合并后展开整章的层:layers[键].chapters 带 card 的,给这些章的第 0 段补 card(expandLayerCards)。
// 周易另有四步:卡里引文按 eg.src 回查站内原文、文言分节校验、各卦提要(src/data/yijing/hexagrams.json)——第一期起就有;
//   外加 marks 由内容包派生(yijingMarks:每段属经属传、段名与卡、爻辞与文言两种节、十翼各篇的卡),App 排版只读它,不再按段名猜。
import { buildTu } from './mingli-tu.mjs'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSources, resolveBases, isConceptGroup } from './build-base.mjs'
import { loadGuide } from './mingli-guide.mjs'
import { yaoItems, cmpItems } from './around-learn.mjs'
import { checkStudy, collectBackrefs, loadBookPack, makeBookGetter, TOP_KEYS, STUDY_CACHE, BASE_CACHE, BASE_AUTHORED, MACHINE_KEYS } from './check-desk-study.mjs'
import { applyMingliRecite, deriveGejue } from './mingli-recite.mjs'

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
    if (c.short) out.short = c.short
    if (c.intro) out.intro = c.intro
    if (c.eg) {
      for (const s of c.eg.src || []) if (!textOf(s).includes(c.eg.q)) err(`卡 ${key}:引文「${c.eg.q}」不是 ${s} 原文的子串`)
      if (!(c.eg.src || []).length) err(`卡 ${key}:引文没标出处`)
      out.eg = { q: c.eg.q, from: c.eg.from, ...(c.eg.at ? { at: c.eg.at } : {}) }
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

// —— 周易的 marks:从内容包每段的 label / line 派生 ——
// 卦章(kind gua):
//   每段写 layer(经:卦辞、爻辞、用九用六;传:彖、大象、小象、文言);每种文字第一次出现处写 label + card(小象从第一爻起,用九用六后那条不算)。
//   两种节:「爻辞」line:<章>——从初爻到最后一条小象,开节那段自己的段名就是节头(label 的 card 与节同卡),不另写节名,页脚因此统称「爻辞」;
//          「文言」wenyan:<章>——文言各段,另起节头「传 · 文言传」;节内的分节小标(解卦辞、六爻第一遍……)写成段的 label、不带层名。
//   节键带章号是因为闸要求节键全书唯一;App 找节的卡先找同名卡、再去掉「:章号」找(line、wenyan)。
// 十翼各篇(kind text):章首段写 card(该篇的卡,不写 label、不写 layer——它不压在经下,不低一格):App 在章题上方标「传 · 系辞传」,该卡第一次出现的那章题下排篇首说明。
function yijingMarks(book, wenyanSrc, cards, err) {
  const marks = {}
  for (const c of book.chapters) {
    const m = {}
    const put = (i, o) => { m[i] = { ...(m[i] || {}), ...o } }
    if (c.kind === 'text') {
      const slug = c.src?.slug
      if (!cards[slug]) err(`第 ${c.no} 章(${c.title}):十翼 ${slug} 没有卡`)
      else put(0, { card: slug })
    } else if (c.kind === 'gua') {
      const seen = new Set()
      let firstLine = -1, lastLine = -1, firstWen = -1, lastWen = -1
      c.segs.forEach((s, i) => {
        let part
        if (s.label === '卦辞') part = 'judgment'
        else if (s.label === '彖') part = 'tuan'
        else if (s.label === '文言') part = 'wenyan'
        else if (s.label === '象') part = s.line == null ? 'daxiang' : 'xiaoxiang'
        else if (s.line != null) part = s.line === 7 ? 'use' : 'line'
        if (!part) { err(`第 ${c.no} 章第 ${i} 段:认不出是哪一种文字(label ${s.label})`); return }
        const jing = part === 'judgment' || part === 'line' || part === 'use'
        put(i, { layer: jing ? 'jing' : 'zhuan' })
        if (s.line != null) { if (firstLine < 0) firstLine = i; lastLine = i }
        if (part === 'wenyan') { if (firstWen < 0) firstWen = i; lastWen = i; return }
        if (seen.has(part) || (part === 'xiaoxiang' && s.line === 7)) return
        seen.add(part)
        const label = { judgment: '卦辞', tuan: '彖传', daxiang: '大象', line: '爻辞', xiaoxiang: '小象', use: s.label }[part]
        put(i, { label, card: part })
      })
      if (firstLine >= 0) { put(firstLine, { open: `line:${c.no}` }); put(lastLine, { close: `line:${c.no}` }) }
      if (firstWen >= 0) {
        put(firstWen, { open: `wenyan:${c.no}` }); put(lastWen, { close: `wenyan:${c.no}` })
        const w = wenyanSrc[String(c.src.ch)]
        if (!w) err(`第 ${c.no} 章有文言,没有分节`)
        for (const g of w?.groups || []) {
          const i = firstWen + g.at
          if (i > lastWen) { err(`第 ${c.no} 章文言分节「${g.title}」超出文言段`); continue }
          put(i, { label: g.title })
        }
      }
    }
    if (Object.keys(m).length) marks[String(c.no)] = Object.fromEntries(Object.entries(m).sort((a, b) => a[0] - b[0]).map(([k, v]) => [String(k), v]))
  }
  return marks
}

// —— 合并:人写的为底,派生片段补进来;同一个键两边都写了算错(免得静默覆盖人核过的字)——
const MAP_KEYS = ['layers', 'cards', 'sets', 'speakers', 'skeleton', 'stanzas', 'dissect']
const SCALAR_KEYS = ['kind', 'source', 'prosody']   // 整份照搬(不拆不拼);prosody 是第二轮诗词曲的机算格律(study-apply 拼进暂存,§8.1b)
const LIST_KEYS = ['xrefs', 'recite', 'quiz', 'paths', 'indexes', 'parallel', 'flaws']
function merge(base, part, where, err) {
  for (const [k, v] of Object.entries(part)) {
    if (k === 'book' || k === 'v') continue
    if (MACHINE_KEYS.includes(k)) { err(`${where}:${k} 是机算的(build-study 从组包 scripts/authored/desk-base/ 与 scripts/.cache/desk-base/ 并进来),真源里不许写`); continue }
    if (k === 'backrefs') { err(`${where}:backrefs 是机算的(build-study 从别的书的 xrefs 汇来),真源里不许写`); continue }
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
    } else if (k === 'outline') { if (base.outline) err(`${where}:outline 已有,不覆盖`); else base.outline = v }   // 对象或数组,整份照搬
    else if (SCALAR_KEYS.includes(k)) { if (Object.hasOwn(base, k)) err(`${where}:${k} 已有,不覆盖`); else base[k] = v }
    else err(`${where}:不认识的键「${k}」`)
  }
}

// 整章的层(layers[键].chapters {from, to},庄子内 / 外 / 杂篇)带 card 的:这些章的第 0 段没有 card 就补上这层的卡
// (App 把「第 0 段只有 card、没有 label 与 layer」当作这一章的卡,排在章题上方)。真源里只写一次,不逐章抄。
function expandLayerCards(out) {
  for (const l of Object.values(out.layers || {})) {
    const r = l.chapters
    if (!l.card || !r || !Number.isInteger(r.from) || !Number.isInteger(r.to)) continue
    for (let ch = r.from; ch <= r.to; ch++) {
      const m = ((out.marks ??= {})[String(ch)] ??= {})
      const s0 = (m['0'] ??= {})
      if (s0.card == null) s0.card = l.card
    }
  }
  // 章、段按数序排(新补的第 0 段、新补的章落在该在的位置)
  if (out.marks) out.marks = Object.fromEntries(Object.entries(out.marks).sort((a, b) => a[0] - b[0]).map(([ch, segs]) => [ch, Object.fromEntries(Object.entries(segs).sort((a, b) => a[0] - b[0]))]))
}

// 产出的键次序固定(book、v 在前),内容一样则文件一样
const ordered = (p) => Object.fromEntries(TOP_KEYS.filter((k) => p[k] !== undefined).map((k) => [k, p[k]]))

// 卡的 eg.src 只是构建期回查用的出处键,不进产出
const stripCards = (cards) => Object.fromEntries(Object.entries(cards || {}).map(([k, c]) => {
  if (!c.eg?.src) return [k, c]
  const { src: _src, ...eg } = c.eg
  return [k, { ...c, eg }]
}))

// 六爻走一遍(周易)与几本书对着看(碰到这本书的几组)
function attachAround(out) {
  const yao = out.book === 'yijing' ? yaoItems() : [], cmp = cmpItems(out.book)
  return { ...out, ...(yao.length ? { yao } : {}), ...(cmp.length ? { cmp } : {}) }
}

// 第一步:合并真源(不过闸;跨书的 backrefs 要等所有书合并完才算得出,过闸放在第二步)
function assemble(id) {
  const errs = []
  const err = (m) => errs.push(`${id} · ${m}`)
  const src = read(`${AUTHORED}/${id}.json`)
  if (src.book && src.book !== id) err(`文件名是 ${id},book 写的是 ${src.book}`)
  let out
  if (id === 'yijing') {
    // 周易:第一期的各键照旧(wenyan 的分节也留着,老版 App 还读它),另加由内容包派生的 marks
    const x = yijingExtras(src, err)
    const yb = loadBookPack('yijing')
    const marks = yb ? yijingMarks(yb, x.wenyan, x.cards, err) : {}
    out = { book: 'yijing', v: 1, layers: src.layers, marks, cards: x.cards, wenyan: x.wenyan, gua: x.gua }
    // 自测的点名(quiz)人写在 yijing.json;各题由 App 从包里现成的数据出
    if (src.quiz) out.quiz = src.quiz
  } else {
    const { book: _b, v: _v, ...rest } = src
    out = { book: id, v: 1 }
    merge(out, { ...rest, cards: stripCards(rest.cards) }, `${id}.json`, err)
  }
  const dDir = path.join(ROOT, AUTHORED, 'derived', id)
  if (fs.existsSync(dDir)) for (const f of fs.readdirSync(dDir).filter((f) => f.endsWith('.json')).sort()) merge(out, JSON.parse(fs.readFileSync(path.join(dDir, f), 'utf8')), `derived/${id}/${f}`, err)
  if (id === 'yijing' && src.backrefs !== undefined) err(`${id}.json:backrefs 是机算的(build-study 从别的书的 xrefs 汇来),真源里不许写`)
  expandLayerCards(out)
  out = ordered(attachAround(attachBase(out)))
  // 观数组的背诵只收韵语(第 3 批,mingli-recite.mjs):「歌诀」组全书逐段机筛重取,别的组逐条筛;点名了被去掉的组的「接下句」一并去掉
  if (out.base === 'mingli' && (out.recite || out.quiz)) {
    const bp = loadBookPack(id)
    if (bp) {
      const r = applyMingliRecite(id, out, bp)
      for (const n of r.notes) console.log(`  · ${id} 背诵:${n}`)
      out = ordered({ ...out, recite: r.recite.length ? r.recite : undefined, quiz: r.quiz.length ? r.quiz : undefined })
    }
  }
  return { out, errs }
}

// —— 组包接线 ——
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const jsonNames = (dir, re) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => re.test(f)).map((f) => f.replace(re, '')).sort() : [])
// 书 id → 组:按构建层面的解析(resolveBases:有概念组的书归概念组、典故组的 books 已去掉这些书);无真源的组看产物。
// 一书出现在两个组里 = 报错退出,不静默取一个。
const SOURCES = loadSources()
let RESOLVED
try { RESOLVED = resolveBases(SOURCES) } catch (e) { console.error('✗ ' + e.message); process.exit(1) }
const BOOK_GROUP = new Map()
const claim = (b, g) => {
  if (BOOK_GROUP.has(b) && BOOK_GROUP.get(b) !== g) { console.error(`✗ 书「${b}」同时属于组包「${BOOK_GROUP.get(b)}」与「${g}」(一书只能指一个组,见 docs/desk-reading-spec.md §6.4b)`); process.exit(1) }
  BOOK_GROUP.set(b, g)
}
for (const [g, p] of Object.entries(RESOLVED.packs)) for (const b of p.books || []) claim(b, g)
for (const g of jsonNames(BASE_CACHE, /\.base\.json$/)) if (!SOURCES[g]) for (const b of readJson(path.join(BASE_CACHE, `${g}.base.json`)).books || []) claim(b, g)

// 先决条件:这些书所在的组,产物缺 / 旧了就先跑 build-base
function ensureBase(bookIds) {
  const groups = new Set(bookIds.map((b) => BOOK_GROUP.get(b)).filter((g) => g && fs.existsSync(path.join(BASE_AUTHORED, `${g}.json`))))
  for (const g of groups) {
    const src = path.join(BASE_AUTHORED, `${g}.json`)
    const out = path.join(BASE_CACHE, `${g}.base.json`)
    const books = RESOLVED.packs[g]?.books || []
    // 概念组的组包还吃别的组(典故组)的真源,任一真源比产物新都要重建
    const newest = Math.max(...Object.keys(SOURCES).map((x) => fs.statSync(path.join(BASE_AUTHORED, `${x}.json`)).mtimeMs))
    const stale = !fs.existsSync(out) || fs.statSync(out).mtimeMs < (SOURCES[g] && RESOLVED.packs[g] !== SOURCES[g] ? newest : fs.statSync(src).mtimeMs) || books.some((b) => !fs.existsSync(path.join(BASE_CACHE, `${b}.needs.json`)) && isConceptGroup(SOURCES[g]))
    if (!stale) continue
    console.log(`· 组包「${g}」的产物缺或比真源旧,先跑 build-base.mjs ${g}`)
    try { execFileSync(process.execPath, [path.join(ROOT, 'scripts/desk/build-base.mjs'), g], { stdio: 'inherit' }) } catch { console.error(`✗ build-base ${g} 没过,先把组包真源修好`); process.exit(1) }
  }
}

// 把组包的机算键并进一本书的读法包(没有组包的书原样返回;空的键省掉)
function attachBase(out0) {
  let out = out0
  const g = BOOK_GROUP.get(out.book)
  if (!g || !fs.existsSync(path.join(BASE_CACHE, `${g}.base.json`))) return out
  const rd = (f) => (fs.existsSync(path.join(BASE_CACHE, f)) ? readJson(path.join(BASE_CACHE, f)) : null)
  const needs = Object.fromEntries(Object.entries(rd(`${out.book}.needs.json`)?.chapters || {}).filter(([, a]) => a.length))
  const pillars = rd(`${out.book}.pillars.json`)?.items || []
  // 命例走读(观数:站内 cases/<书>.json 有才有,build-base 换成书桌落点并过了闸)
  const walk = pillars.length ? rd(`${out.book}.walk.json`)?.items || [] : []
  // 命例一步步拆(观数;真源 scripts/authored/desk-guide/<书>.json,mingli-guide.mjs)
  const guide = pillars.length ? loadGuide(out.book)?.items || [] : []
  // 本章图 / 段尾图(观数第 3 批,mingli-figs.mjs)
  const figs = rd(`${out.book}.figs.json`)?.items || []
  // 进阶书各自的形(观数第 4 批,mingli-xing.mjs)
  // 原文旁的图(scripts/authored/desk-tu,mingli-tu.mjs)
  const tu = buildTu(out.book, rd(`${g}.base.json`), loadBookPack(out.book))
  const xing = rd(`${out.book}.xing.json`)?.xing || null
  // 卜筮两本的专属数据(观数第 5 批):增删卦例 guali、梅花占例起数 meihua
  const guali = rd(`${out.book}.guali.json`)?.items || []
  const meihua = rd(`${out.book}.meihua.json`)?.items || []
  // 神峰通考的三种声音(既有键 speakers / marks[].says,机算)与辟谬 → 立说对照 bolun;命理探原的起例 qili(观数第 5 批后半)
  const voices = rd(`${out.book}.voices.json`)
  const bolun = rd(`${out.book}.bolun.json`)?.bolun || null
  const qili = rd(`${out.book}.qili.json`)?.qili || null
  if (voices) {
    // 人写的真源若也有说话人,以真源为准:同名说话人不覆盖,同一段已有 says 的不并机算的
    out = { ...out, speakers: { ...voices.speakers, ...(out.speakers || {}) } }
    const marks = { ...(out.marks || {}) }
    for (const [ch, segs] of Object.entries(voices.marks)) {
      marks[ch] = { ...(marks[ch] || {}) }
      for (const [seg, m] of Object.entries(segs)) if (!marks[ch][seg]?.says) marks[ch][seg] = { ...(marks[ch][seg] || {}), says: m.says }
    }
    out.marks = marks
  }
  // 没有前置条、没有四柱的书也要挂上组包(只有典故的组:古文、诗词曲、儒、法、纵横——不挂的话 App 里这本书的典故永远出不来)
  return { ...out, base: g, ...(Object.keys(needs).length ? { needs } : {}), ...(pillars.length ? { pillars } : {}), ...(walk.length ? { walk } : {}), ...(guide.length ? { guide } : {}), ...(figs.length ? { figs } : {}), ...(tu ? { tu } : {}), ...(xing ? { xing } : {}), ...(guali.length ? { guali } : {}), ...(meihua.length ? { meihua } : {}), ...(bolun ? { bolun } : {}), ...(qili ? { qili } : {}) }
}
// 属于组包、没有人写真源的书:只含机算键的读法包;全空返回 null
// 观数组没有人写真源的书(第 4 批并进来的新五本):背诵照观数组那把尺子(mingli-recite.mjs)机取「歌诀」组,够 8 条才出,连同「接下句」自测。
function assembleBaseOnly(id) {
  let out = attachBase({ book: id, v: 1 })
  if (!out.base) return null
  if (out.base === 'mingli') {
    const bp = loadBookPack(id)
    const { group, n } = bp ? deriveGejue(id, bp) : { group: null, n: 0 }
    if (group) { out = { ...out, recite: [group], quiz: [{ kind: 'next-line', title: '接下句 · 歌诀', recite: '歌诀' }] }; console.log(`  · ${id} 背诵:机取歌诀 ${group.items.length} 条(全书押韵的 ${n} 条)`) }
    else console.log(`  · ${id} 背诵:全书押韵的只有 ${n} 条,不出背诵组`)
  }
  return { out: ordered(attachAround(out)), errs: [] }
}

// 第二步:过闸(跨书落点按清单取别的书的内容包回查)
function verify(id, out, errs, books) {
  const book = books(id)
  let offsite = []
  if (!book) errs.push(`${id} · 清单里没有这本书(public/desk/v1/manifest.json)`)
  else {
    const r = checkStudy(out, book, { books })
    errs.push(...r.errors)
    // 周易卡的引文按 eg.src 回查过站内原文,不算站外
    offsite = id === 'yijing' ? [] : r.offsite
  }
  return { out, errs, offsite }
}

// 反向的跨书互指(算法在 check-desk-study.mjs 的 collectBackrefs):给被指的那本追加 backrefs;被指的书没有读法包就跳过、打印一行
function addBackrefs(assembled) {
  const { got, skipped } = collectBackrefs(Object.fromEntries(Object.entries(assembled).map(([id, r]) => [id, r.out])))
  for (const [tb, list] of Object.entries(got)) { assembled[tb].out.backrefs = list; assembled[tb].out = ordered(assembled[tb].out) }
  for (const s of skipped) console.log(`  · 跨书互指 ${s}:被指的书没有读法包,不汇反向互指`)
}

const want = process.argv.slice(2)
const authoredIds = fs.readdirSync(path.join(ROOT, AUTHORED)).filter((f) => f.endsWith('.json') && !SKIP.has(f)).map((f) => f.replace(/\.json$/, '')).sort()
const baseOnlyIds = [...BOOK_GROUP.keys()].filter((b) => !authoredIds.includes(b)).sort()
const ids = [...authoredIds, ...baseOnlyIds].sort()
for (const w of want) if (!ids.includes(w)) { console.error(`✗ 没有 ${AUTHORED}/${w}.json,也不属于任何组包`); process.exit(1) }
const todo0 = want.length ? ids.filter((i) => want.includes(i)) : ids
ensureBase(todo0)
// 全部真源都合并一遍(只重建几本时也一样),才算得出每本的 backrefs,结果与全量构建一致;但只对 todo 里的书过闸、落盘
const assembled = {}
for (const id of ids) {
  const a = authoredIds.includes(id) ? assemble(id) : assembleBaseOnly(id)
  if (a) assembled[id] = a
}
const todo = todo0.filter((i) => assembled[i])
for (const i of todo0) if (!assembled[i]) console.log(`· ${i}:属于组包但机算键全空,不出读法包`)
addBackrefs(assembled)
const getBook = makeBookGetter()
let failed = false
const results = todo.map((id) => [id, verify(id, assembled[id].out, [...assembled[id].errs], getBook)])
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
