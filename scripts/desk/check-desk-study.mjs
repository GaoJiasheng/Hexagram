#!/usr/bin/env node
// 观象 · 书桌 —— 读法包 v1 的闸(docs/desk-reading-spec.md §1 末「闸」)。
//   node scripts/desk/check-desk-study.mjs [id…]      查 scripts/.cache/desk-study/ 下已生成的读法包(不给 id 就全查)
//   build-study.mjs 生成时也逐本调 checkStudy(),不过闸不落盘。
// 落点 {ch, seg?, k?}:ch 是内容包 chapters[].no(1 起),seg 是 segs 下标(0 起),k 须是该段原文 segs[].o 的精确子串。
import { checkWalk } from './mingli-extras.mjs'
import { checkGuide } from './mingli-guide.mjs'
import { checkAround } from './around-learn.mjs'
import { checkFigs } from './mingli-figs.mjs'
import { checkBasis, checkTu } from './mingli-tu.mjs'
import { checkXing } from './mingli-xing.mjs'
import { checkGuali } from './mingli-gua.mjs'
import { checkMeihua } from './mingli-meihua.mjs'
import { checkBolun, TONES } from './mingli-bolun.mjs'
import { checkQili } from './mingli-qili.mjs'
import { checkMingliRecite } from './mingli-recite.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bookById } from './books.mjs'
import { isValidGanZhi } from '../../src/features/shared/ganzhi/index.js'
import { analyzeLine, isVerseText, SCHEMES as RHYME_SCHEMES } from '../../src/features/reader/prosody.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const PACKS = path.join(ROOT, 'public/desk/v1')
export const STUDY_CACHE = path.join(ROOT, 'scripts/.cache/desk-study')
export const BASE_CACHE = path.join(ROOT, 'scripts/.cache/desk-base')
export const BASE_AUTHORED = path.join(ROOT, 'scripts/authored/desk-base')
// 机算键(组包的接线,docs/desk-reading-spec.md §1 / §6.4b):由 build-study 从组包与 scripts/.cache/desk-base/ 并进来,人写的真源里不许出现
export const MACHINE_KEYS = ['base', 'needs', 'pillars', 'walk', 'figs', 'xing', 'guali', 'meihua', 'bolun', 'qili', 'tu', 'guide', 'yao', 'cmp']
export const NEEDS_MAX = 6
export const PILLAR_KINDS = ['case', 'generic']

/** 取一份组包:先看构建产物 scripts/.cache/desk-base/<组>.base.json,没有再看真源;都没有返回 null。 */
export function loadBase(group, cacheDir = BASE_CACHE, authoredDir = BASE_AUTHORED) {
  if (typeof group !== 'string' || !/^[a-z][a-z0-9]*$/.test(group)) return null
  for (const f of [path.join(cacheDir, `${group}.base.json`), path.join(authoredDir, `${group}.json`)]) if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'))
  return null
}

export const TOP_KEYS = ['book', 'v', 'kind', 'source', 'layers', 'marks', 'cards', 'outline', 'indexes', 'xrefs', 'sets', 'speakers', 'recite', 'quiz', 'paths', 'parallel', 'skeleton', 'stanzas', 'prosody', 'flaws', 'dissect', 'backrefs', 'wenyan', 'gua', 'base', 'needs', 'pillars', 'walk', 'guide', 'figs', 'xing', 'guali', 'meihua', 'bolun', 'qili', 'tu', 'yao', 'cmp']
export const LAYER_STYLES = ['flush', 'flush-bold', 'indent', 'rule', 'quiet']
export const OUTLINE_KINDS = ['tree', 'grid', 'matrix', 'list', 'chain']
export const FLAW_KINDS = ['misquote', 'unsourced', 'staged', 'selfclash', 'history']
// 伪书包里不许出现的「教人施用」句式(粗筛;终审靠人)
export const USE_WORDS = ['可以用来', '学会这一招', '活学活用', '职场', '谈判技巧', '为我所用']
export const XREF_KINDS = ['quote', 'echo', 'gloss', 'sequel', 'rebut']   // rebut 驳论:这一处在驳对方那句话(荀子驳孟、墨、庄、慎)
// poet 诗人(唐诗、宋词按人)· form 体式(词牌、曲牌)· formula 方(伤寒、金匮的方在全书各处;名字须在那一段里,同 person)——2026-12-05 加
export const SET_KINDS = ['person', 'concept', 'line', 'motif', 'topic', 'pair', 'poet', 'form', 'formula']
// 名字须出现在所指那一段原文里的汇读种类。person 另有一条宽限(2026-12-05,见 checkStudy 的 E 汇读):
// 段里没写出名字、但这一条正是本段开口标记(marks[].says)归给这个人的那一处,也算;一组里至少要有一条写出了名字
export const NAMED_SET_KINDS = ['person', 'formula']
// 说话人的 kind:book 引书(诗、书、易……;被引的法令诏书也算)· role 设辞 / 泛称 / 群体(「执无鬼者」「或曰」「问者」「大众」「良工」,不是一个人)。
// 两种都不进「这是谁说的」、不成按人汇读(不许挂 person 组)、不出「只看一个人」;开口标记照旧(可着色)
export const SPEAKER_KINDS = ['book', 'role']
const notPerson = (sp) => SPEAKER_KINDS.includes(sp?.kind)
// 我方文字的红线粗筛(按书所在的组;同 check-desk-base 的 WORDS,在这里另存一份免得两个闸互相 import)。只筛我方写的字段,原文引例不筛;终审靠人
export const RED_WORDS = {
  mingli: ['主富贵', '必凶', '必贵', '大吉', '大凶', '此命', '你的命', '必发', '必败', '主贫', '主夭', '命好', '命不好', '注定', '百发百中', '一定应验'],
  zhongyi: ['可治', '主治', '服用', '剂量', '疗效', '治疗', '功效', '用量', '煎服', '对症', '祛病', '自行服', '可以治'],
  neidan: ['行功', '运气法', '下手处', '周天功法', '依此修炼', '可修炼', '修炼之法', '炼己筑基之法', '采药之法', '火候口诀'],
}
// 一句话里有这些字样,是在声明红线本身,不筛
export const RED_DISCLAIMER = /不述|不讲|不教|不下|不演|不作|不替|仅依原文|只依原文|照原文|照录|非医疗|非为/
export const NEIDAN_BOOKS = ['cantongqi', 'wuzhenpian', 'huangting']
/** 一本书该过哪张红线词表(没有返回 null)。 */
export function redKindOf(bookId) {
  if (NEIDAN_BOOKS.includes(bookId)) return 'neidan'
  const g = bookById(bookId)?.group
  return g === 'mingli' || g === 'zhongyi' ? g : null
}
// 格律(prosody,机算):每行 [平仄串, 韵部键, 色号];平仄串一字一符 p 平 · z 仄 · r 入声(仄)· d 一字两收平仄不一 · . 韵书未收
export const PROSODY_TONE_RE = /^[pzrd.]*$/
export const PROSODY_COLORS = 6
export const PATH_RULES = ['story', 'monologue', 'dialogue']
export const QUIZ_KINDS = ['next-line', 'who-said', 'list-recall', 'chengyu-source', 'gua-name', 'whom']
export const QUIZ_KEYS = ['kind', 'title', 'recite']
// 「这是对谁说的」(whom)另带 items:[{ch, seg, k, who}],k 是孔子答语首句(该段原文子串)、who 是问者(speakers 里的人);
// 别的题型照旧不许带 items。条数 ≥ WHOM_MIN 才算出得了题。
export const WHOM_ITEM_KEYS = ['ch', 'seg', 'k', 'who']
export const WHOM_MIN = 12
// 字数上限(按字符数,不按字节)。§1 只给了前四条;其余几项是照同类比出来的(见交回说明)。
// 段旨 / 步旨不许的套话头:「本段」「书里」「经文」「原文」「作者」「这里」……、「述……」「言……」,以及开头几个字内就「指出」
// (「指出……」「墨子指出……」「承上指出……」)——直接说这段讲了什么。2026-12-07 两轮清完全部读法包
// (先「述」「言」63 条,后其余 97 条),自此全局拦;study-codex.mjs 起草新稿时 sanitize 用的是同一条(GIST_BAD_HEAD 即此)。
// 例外:「原文谓 / 原文判 / 原文论」不算套话——中医(伤寒、金匮)的治则、禁忌、判语必须用它标明是原典之说,
// 去掉就成了我方医嘱口吻(研习不诊疗铁律,12-07 一轮误删 39 条后定)。
export const GIST_HEAD_BANNED = /^(本段|此段|这一段|该段|本章|此章|书里|书中|经文|原文(?![谓判论])|作者|文中|这里|此处|述|言)|^.{0,6}指出/
/** 段旨 / 步旨若以套话起头,返回起头那几个字;否则 null。 */
export const gistBadHead = (g) => (typeof g === 'string' ? GIST_HEAD_BANNED.exec(g)?.[0] ?? null : null)
export const LIMITS = { gist: 30, brief: 60, body: 160, note: 40, intro: 160, layerNote: 160, toc: 60, thesis: 60, label: 12, quizTitle: 16 }

const len = (s) => [...String(s ?? '')].length

/** 内容包 → 查落点用的索引:章号 → 段原文数组。 */
export function indexBook(pack) {
  const ch = new Map()
  for (const c of pack.chapters || []) ch.set(c.no, (c.segs || []).map((s) => (typeof s.o === 'string' ? s.o : '')))
  return ch
}

/**
 * 取书函数:按清单(manifest.json)懒加载、缓存;不在清单里返回 null。
 * 传给 checkStudy 的第三个参数:{ books: makeBookGetter() }。
 */
export function makeBookGetter(dir = PACKS) {
  const cache = new Map()
  let manifest = null
  return (id) => {
    if (cache.has(id)) return cache.get(id)
    manifest ??= JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))
    const b = manifest.books.find((x) => x.id === id)
    const pack = b ? JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8')) : null
    cache.set(id, pack)
    return pack
  }
}

/** 一篇站内书级导读的全文:所有字符串字段连起来、去掉 ** 记号(跟 aliasOf 壳)。没有这篇返回 null。 */
export function daoduWhole(group, slug) {
  let cur = slug
  for (let hop = 0; hop < 3 && cur; hop++) {
    const fp = path.join(ROOT, `src/data/${group}/daodu/${cur}.json`)
    if (!fs.existsSync(fp)) return null
    const d = JSON.parse(fs.readFileSync(fp, 'utf8'))
    if (d?.aliasOf && !Array.isArray(d.blocks)) { cur = d.aliasOf; continue }
    const out = []
    const walk = (x) => { if (typeof x === 'string') out.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') Object.values(x).forEach(walk) }
    walk(d)
    return out.join('\n').replace(/\*\*/g, '')
  }
  return null
}
/** 默认的导读取法:书桌书目查出这本书所在的组,再取 src/data/<组>/daodu/<daodu>.json 的全文。 */
const defaultDaodu = (bookId, daodu) => { const b = bookById(bookId); return b?.group ? daoduWhole(b.group, daodu) : null }

/**
 * 反向的跨书互指:packs = { 书 id → 读法包(真源合并后) }。扫每本的 xrefs 里 to.book 指到别的书的条目,
 * 汇成 got = { 被指的书 → [{at, from, note?}] }(at = 那条的 to 去掉 book;from = 那条的 from 加上来源书 id;note 照抄);
 * 被指的书不在 packs 里(没有读法包)的记进 skipped(「来源 → 目标」)。
 */
export function collectBackrefs(packs) {
  const got = {}, skipped = new Set()
  for (const [src, pack] of Object.entries(packs)) {
    for (const x of pack.xrefs || []) {
      const tb = x.to?.book
      if (tb == null || tb === src) continue
      if (!packs[tb]) { skipped.add(`${src} → ${tb}`); continue }
      const { book: _b, ...at } = x.to
      const br = { at, from: { book: src, ...x.from } }
      if (x.kind != null) br.kind = x.kind      // 引用 / 重出……App 据此写「被引于」还是「又见」
      if (x.note != null) br.note = x.note
      ;(got[tb] ??= []).push(br)
    }
  }
  return { got, skipped: [...skipped] }
}

/** 读清单上某本书的内容包(只读)。 */
export function loadBookPack(id, dir = PACKS) {
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))
  const b = m.books.find((x) => x.id === id)
  if (!b) return null
  return JSON.parse(fs.readFileSync(path.join(dir, b.file), 'utf8'))
}

// —— 自测出题的几条硬规则(与 App 的 Desk/Model/Quiz.swift 一致)——
const STOPS = new Set(['\uFF0C', '\u3002', '\uFF1B', '\uFF1A', '\uFF1F', '\uFF01', ',', '.', ';', ':', '?', '!', '\n'])
const CLOSERS = new Set(['\u300D', '\u300F', '\u201D', '\u2019', '\uFF09', ')', '\u3011'])
/** 按句读切句(同背诵 ReciteDeck.clauses)。 */
// 另认:空白隔开的韵文句(信心铭)一段空白算一处停顿、随上一句;全条没有逗号、有句末标点时顿号当逗号(菜根谭后集)
const WS = /\s/u
// 顿号两边的一截都要不短于四个字(「先明四轻、二重、一信」这类连举不算)
const isMark = (c) => /[\p{P}\p{S}\s]/u.test(c)
const dunAsComma = (s) => {
  if (/[\uFF0C,]/.test(s) || !s.includes('\u3001') || !/[\u3002\uFF1F\uFF01\uFF1B]/.test(s)) return false
  const pieces = []
  let n = 0
  for (const c of s) {
    if (isMark(c)) { if (n > 0 || c === '\u3001') pieces.push([n, c === '\u3001']); n = 0 } else n++
  }
  if (n > 0) pieces.push([n, false])
  return pieces.every(([len, dun], i) => !dun || (len >= 4 && i + 1 < pieces.length && pieces[i + 1][0] >= 4))
}
export function clauses(s) {
  s = String(s)
  const dun = dunAsComma(s)
  const out = []
  let cur = '', cut = false
  for (const ch of s) {
    if (cut && !CLOSERS.has(ch) && !WS.test(ch)) { if (cur) out.push(cur); cur = ''; cut = false }
    cur += ch
    if (STOPS.has(ch) || (dun && ch === '\u3001') || (WS.test(ch) && /\S/u.test(cur))) cut = true
  }
  if (cur.trim()) out.push(cur)
  return out
}
/** 接下句:一条切成上句与下文。上句到第一个句号 / 分号 / 问号 / 叹号为止(不在中间的只取第一句);冒号收尾的引子(「象曰：」)并进上句。切不开返回 null。 */
const MAJOR = /[\u3002\uFF1B\uFF1F\uFF01.;?!]$/
const endOf = (c) => { let t = c.trim(); while (t && CLOSERS.has(t.at(-1))) t = t.slice(0, -1); return t }
export function splitLine(text) {
  const cl = clauses(String(text).trim())
  let u = 0
  while (u < cl.length - 1 && /[\uFF1A:]$/.test(endOf(cl[u]))) u++
  const m = cl.findIndex((c, i) => i >= u && MAJOR.test(endOf(c)))
  if (m >= 0 && m < cl.length - 1) u = m
  else {
    // 中间没有句末停顿、前后两半对仗(句数成双、逐句字数一样)的从中间切
    const n = cl.length - u
    if (n >= 4 && n % 2 === 0) {
      const len = cl.slice(u).map((c) => c.replace(/[\p{P}\p{S}\s]/gu, '').length)
      if (len.slice(0, n / 2).join() === len.slice(n / 2).join()) u += n / 2 - 1
    }
  }
  if (u + 1 >= cl.length) return null
  const lower = cl.slice(u + 1).join('').trim()
  if (!lower) return null
  return { upper: cl.slice(0, u + 1).join('').trim(), lower }
}

/** 某种题在这本书里出不出得来;出得来返回 null,出不来返回原因。 */
export function quizShortfall(q, pack, book) {
  const chs = indexBook(book)
  const textOf = (l) => {
    const segs = chs.get(l?.ch)
    if (!segs) return null
    if (l.seg == null) return segs.join('')
    const t = segs[l.seg]
    if (t == null) return null
    return l.k != null ? (t.includes(l.k) ? l.k : null) : t
  }
  switch (q.kind) {
    case 'next-line': {
      const groups = pack.recite || []
      const g = q.recite != null ? groups.find((r) => r.title === q.recite) : groups[0]
      if (!g) return q.recite != null ? `没有背诵组「${q.recite}」` : '没有背诵组(recite)'
      const locs = g.items || (g.set ? (pack.sets?.[g.set]?.items || []).map((x) => x.at) : [])
      const lowers = new Set(locs.map(textOf).filter(Boolean).map(splitLine).filter(Boolean).map((x) => x.lower))
      return lowers.size >= 4 ? null : `背诵组「${g.title}」里切得开上下句、下文互不相同的只有 ${lowers.size} 条,凑不齐四个选项`
    }
    case 'who-said': {
      const isBook = (w) => notPerson(pack.speakers?.[w])   // 引书(诗、书、易……)与设辞(或曰、问者……)不是「人」,不进「这是谁说的」
      if (!Object.entries(pack.speakers || {}).some(([, sp]) => !notPerson(sp))) return '没有说话人(speakers)'
      const who = new Set()
      let n = 0
      for (const segs of Object.values(pack.marks || {})) for (const m of Object.values(segs || {})) {
        const ws = new Set((m.says || []).map((s) => s.who))
        if (ws.size === 1 && ![...ws].some(isBook)) { n++; const w = [...ws][0]; if (pack.speakers[w]?.name) who.add(pack.speakers[w].name) }
      }
      if (!n) return '没有只有一人开口的段(marks[].says)'
      return who.size >= 4 ? null : `开口的人只有 ${who.size} 位,凑不齐四个选项`
    }
    case 'list-recall': {
      let n = 0
      for (const sk of Object.values(pack.skeleton || {})) for (const st of sk.steps || []) for (const l of st.lists || []) if ((l.items || []).length >= 3 && l.items.length <= 12) n++
      return n ? null : '骨架里没有 3–12 项的列举(skeleton[].steps[].lists)'
    }
    case 'chengyu-source': {
      const names = new Set()
      let n = 0
      // 成语与则名相同或互为子串的不出题(题面即答案;书桌 Quiz.swift chengyuGivesAway、网站 drill.js 同口径),不计;选项池仍是带成语的全部则名
      let given = 0
      for (const c of Object.values(pack.cards || {})) if ((c.chengyu || []).length && c.name) {
        names.add(c.name)
        for (const cy of c.chengyu) { if (cy?.text && (cy.text.includes(c.name) || c.name.includes(cy.text))) given++; else n++ }
      }
      if (!n) return given ? `说明卡里的成语都与则名相同或互为子串(${given} 条),出不了题` : '说明卡里没有成语(cards[].chengyu)'
      return names.size >= 4 ? null : `带成语的故事只有 ${names.size} 则,凑不齐四个选项`
    }
    case 'gua-name': {
      const n = (book.chapters || []).filter((c) => /^[01]{6}$/.test(c.gua?.binary || '')).length
      return n >= 4 ? null : `书里带卦画的章只有 ${n} 个`
    }
    case 'whom': {
      // 逐条的毛病(回查、指不到、重复)由 checkStudy 报;这里只数「好的条」够不够出题
      const ok = whomGood(q, pack, chs)
      if (ok.length < WHOM_MIN) return `好的题源只有 ${ok.length} 条(要 ≥ ${WHOM_MIN})`
      const who = new Set(ok.map((it) => pack.speakers[it.who].name))
      return who.size >= 4 ? null : `问者只有 ${who.size} 位,凑不齐四个选项`
    }
    default: return `不认识的题型「${q.kind}」`
  }
}

/** whom 题源里站得住的那些条:落点在、k 是该段原文子串、who 是 speakers 里的人(不是引书)、k 不与前面的重复。 */
export function whomGood(q, pack, chs) {
  const seen = new Set()
  const out = []
  for (const it of Array.isArray(q.items) ? q.items : []) {
    if (!it || typeof it !== 'object' || typeof it.k !== 'string' || !it.k) continue
    const t = chs.get(it.ch)?.[it.seg]
    if (typeof t !== 'string' || !t.includes(it.k)) continue
    const sp = pack.speakers?.[it.who]
    if (!sp?.name || notPerson(sp)) continue
    if (seen.has(it.k)) continue
    seen.add(it.k)
    out.push(it)
  }
  return out
}

/**
 * 查一份读法包。pack:读法包;book:内容包(有 chapters[].no / segs[].o)。
 * opts.books:取书函数 id → 内容包 | null(null = 不在清单里),落点带 book 时用它回查别的书;不传则带 book 的落点报「没法核跨书落点」。
 * opts.daodu:(书 id, source.daodu) → 导读全文 | null,默认读 src/data(测试可换成假的)。
 * 返回 { errors: [...], offsite: [...] }——offsite 是没有落点的卡片引文,不算错,列出来给人核。
 */
export function checkStudy(pack, book, opts = {}) {
  const id = pack?.book || '?'
  const errors = []
  const offsite = []
  const err = (where, msg) => errors.push(`${id} · ${where}:${msg}`)
  const chs = indexBook(book)
  const fmtLoc = (l) => (l ? `{${l.book != null ? `book:${l.book},` : ''}ch:${l.ch}${l.seg != null ? `,seg:${l.seg}` : ''}${l.k != null ? `,k:「${l.k}」` : ''}}` : '{}')
  // 别的书(跨书落点):按清单取、缓存;不在清单返回 null
  const otherIdx = new Map()
  const otherBook = (bid) => {
    if (!otherIdx.has(bid)) {
      const p = opts.books ? opts.books(bid) : null
      otherIdx.set(bid, p ? { pack: p, idx: indexBook(p) } : null)
    }
    return otherIdx.get(bid)
  }
  // 段的种类(诗题段 kind: title)
  const kindsOf = (bk, ch) => (bk.chapters || []).find((c) => c.no === ch)?.segs?.map((s) => s.kind) || []

  // 落点:返回该段原文(只到章则返回整章拼起来),不成立返回 null 并记错
  const loc = (where, l, { needSeg = false, noBook = false } = {}) => {
    if (!l || typeof l !== 'object' || !Number.isInteger(l.ch)) { err(where, `落点 ${JSON.stringify(l)} 缺章号 ch`); return null }
    let idx = chs
    if (l.book != null) {
      if (noBook) { err(where, `落点 ${fmtLoc(l)}:这里不许带 book`); return null }
      if (typeof l.book !== 'string' || l.book === id) { err(where, `落点 ${fmtLoc(l)}:book 是本书自己(或不是字符串),本书的落点不写 book`); return null }
      if (!opts.books) { err(where, `落点 ${fmtLoc(l)}:没法核跨书落点(没传取书函数)`); return null }
      const ob = otherBook(l.book)
      if (!ob) { err(where, `落点 ${fmtLoc(l)}:book「${l.book}」不在清单里`); return null }
      idx = ob.idx
    }
    const segs = idx.get(l.ch)
    if (!segs) { err(where, `落点 ${fmtLoc(l)}:没有第 ${l.ch} 章`); return null }
    if (l.seg == null) {
      if (needSeg) { err(where, `落点 ${fmtLoc(l)}:须指到段`); return null }
      if (l.k != null) { err(where, `落点 ${fmtLoc(l)}:有 k 必须有 seg`); return null }
      return segs.join('\n')
    }
    if (!Number.isInteger(l.seg) || l.seg < 0 || l.seg >= segs.length) { err(where, `落点 ${fmtLoc(l)}:第 ${l.ch} 章只有 ${segs.length} 段`); return null }
    const text = segs[l.seg]
    if (l.k != null && (!l.k || !text.includes(l.k))) { err(where, `落点 ${fmtLoc(l)}:k 不是该段原文的子串(该段:「${text.slice(0, 40)}…」)`); return null }
    return text
  }
  const cap = (where, field, s, n) => { if (s != null && len(s) > n) err(where, `${field} ${len(s)} 字,超过 ${n}`) }
  const need = (where, field, s) => { if (!s || typeof s !== 'string') err(where, `缺 ${field}`) }

  for (const k of Object.keys(pack || {})) if (!TOP_KEYS.includes(k)) err('顶层', `不认识的键「${k}」`)
  if (pack.v !== 1) err('顶层', `v 应为 1(现在是 ${pack.v})`)
  if (!pack.book) err('顶层', '缺 book')

  const layers = pack.layers || {}
  const cards = pack.cards || {}
  const sets = pack.sets || {}
  const speakers = pack.speakers || {}
  const hasLayer = (k) => Object.hasOwn(layers, k)
  const hasCard = (k) => Object.hasOwn(cards, k)
  const hasSet = (k) => Object.hasOwn(sets, k)
  const hasSpeaker = (k) => Object.hasOwn(speakers, k)

  // —— A 分层 ——
  const chapterLayers = []
  for (const [k, l] of Object.entries(layers)) {
    const w = `layers.${k}`
    need(w, 'name', l.name)
    if (l.style != null && !LAYER_STYLES.includes(l.style)) err(w, `style「${l.style}」不在 ${LAYER_STYLES.join(' / ')} 里`)
    cap(w, 'note', l.note, LIMITS.layerNote)
    cap(w, 'toc', l.toc, LIMITS.toc)
    if (l.card != null && !hasCard(l.card)) err(w, `card「${l.card}」没定义`)
    // head:节头(线头)写什么。只认 "kicker"——用节卡的 kicker 代替层名(颜氏家训「例 · 正 · 魏夫人教子」);不写就是层名
    if (l.head != null && l.head !== 'kicker') err(w, `head「${l.head}」只能是 kicker`)
    // 整章的层:chapters {from, to} 覆盖这些章;各层之间不重叠
    if (l.chapters != null) {
      const { from, to } = l.chapters
      if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) err(w, `chapters 不对(${from}–${to})`)
      else {
        for (const c of [from, to]) if (!chs.has(c)) err(w, `chapters:没有第 ${c} 章`)
        for (const [k2, r] of chapterLayers) if (from <= r.to && r.from <= to) err(w, `chapters ${from}–${to} 与层「${k2}」的 ${r.from}–${r.to} 重叠`)
        chapterLayers.push([k, { from, to }])
      }
    }
  }

  // —— 段标记 ——
  const opens = []   // 按阅读次序排的 open/close 事件
  for (const [chKey, segMarks] of Object.entries(pack.marks || {})) {
    const ch = Number(chKey)
    for (const [segKey, m] of Object.entries(segMarks || {})) {
      const seg = Number(segKey)
      const w = `marks.${chKey}.${segKey}`
      if (!Number.isInteger(ch) || !Number.isInteger(seg)) { err(w, '章、段键须是整数'); continue }
      if (loc(w, { ch, seg }) == null) continue
      for (const f of ['layer', 'label', 'card', 'gist']) if (m[f] != null && typeof m[f] !== 'string') err(w, `${f} 须是字符串(节名与节卡按节键找卡,不在段上写数组)`)
      if (typeof m.layer === 'string' && !hasLayer(m.layer)) err(w, `layer「${m.layer}」没定义`)
      if (typeof m.card === 'string' && !hasCard(m.card)) err(w, `card「${m.card}」没定义`)
      if (m.speaker != null && !hasSpeaker(m.speaker)) err(w, `speaker「${m.speaker}」没定义`)
      if (m.set != null && !hasSet(m.set)) err(w, `set「${m.set}」没定义`)
      cap(w, 'gist', m.gist, LIMITS.gist)
      if (gistBadHead(m.gist)) err(w, `段旨以「${gistBadHead(m.gist)}」起头(套话头,直接说这段讲了什么)`)
      cap(w, 'label', m.label, LIMITS.label)
      // says:谁开口;k 是引子(该段原文子串),n 指第几次出现(1 起)
      if (m.says != null) {
        if (!Array.isArray(m.says)) err(w, 'says 须是数组')
        else for (const [i, sy] of m.says.entries()) {
          const sw = `${w}.says[${i}]`
          if (!hasSpeaker(sy.who)) err(sw, `who「${sy.who}」没定义`)
          const text = chs.get(ch)[seg]
          const times = sy.k ? text.split(sy.k).length - 1 : 0
          if (!sy.k || !times) err(sw, `k「${sy.k ?? ''}」不是该段原文的子串`)
          else if (sy.n != null && (!Number.isInteger(sy.n) || sy.n < 1 || sy.n > times)) err(sw, `n=${sy.n} 不对(「${sy.k}」在段里出现 ${times} 次)`)
          // to:收口(这一声到哪几个字为止,含;神峰「书云：“……”」,2026-12-11):k 第 n 次出现之后须找得到
          else if (sy.to != null) {
            let at = -1
            for (let j = 0; j < (sy.n ?? 1); j++) at = text.indexOf(sy.k, at + 1)
            if (typeof sy.to !== 'string' || !sy.to || text.indexOf(sy.to, at + sy.k.length) < 0) err(sw, `收口 to「${sy.to ?? ''}」不在开口「${sy.k}」之后`)
          }
        }
      }
      for (const f of ['open', 'close']) if (m[f] != null && !(typeof m[f] === 'string' || (Array.isArray(m[f]) && m[f].every((x) => typeof x === 'string' && x)))) err(w, `${f} 须是字符串或字符串数组`)
      for (const o of [m.open ?? []].flat()) opens.push({ ch, seg, t: 0, key: o, w })
      for (const c of [m.close ?? []].flat()) opens.push({ ch, seg, t: 1, key: c, w })
    }
  }
  // 同一段里先开后关(一段成节);全书一个栈:一段上关的几节必须正是栈顶那几节(同段关的几节之间不论先后),否则就是交叉
  opens.sort((a, b) => a.ch - b.ch || a.seg - b.seg || a.t - b.t)
  const stack = []
  const seen = new Set()
  for (let i = 0; i < opens.length; ) {
    const e = opens[i]
    if (e.t === 0) {
      if (seen.has(e.key)) err(e.w, `节「${e.key}」开了两次`)
      seen.add(e.key); stack.push(e); i++
      continue
    }
    const group = []
    while (i < opens.length && opens[i].t === 1 && opens[i].ch === e.ch && opens[i].seg === e.seg) group.push(opens[i++])
    const keys = new Set(group.map((g) => g.key))
    for (const g of group) if (!stack.some((s) => s.key === g.key)) { err(g.w, `关「${g.key}」前没有开`); keys.delete(g.key) }
    const top = stack.slice(stack.length - keys.size)
    if (!top.every((s) => keys.has(s.key))) {
      const inner = stack.filter((s) => !keys.has(s.key)).at(-1)
      const bad = group.find((g) => keys.has(g.key))
      err(bad.w, `关「${[...keys].join('、')}」时「${inner.key}」(${inner.w})还没关——交叉了`)
    }
    for (let j = stack.length - 1; j >= 0; j--) if (keys.has(stack[j].key)) stack.splice(j, 1)
  }
  for (const s of stack) err(s.w, `节「${s.key}」开了没关`)

  // —— B 说明卡 ——
  for (const [k, c] of Object.entries(cards)) {
    const w = `cards.${k}`
    if (c.same != null) { if (!hasCard(c.same)) err(w, `same 指向的「${c.same}」不存在`); else if (cards[c.same].same) err(w, `same 指向的「${c.same}」本身也是 same`); continue }
    need(w, 'name', c.name)
    if (c.layer != null && !hasLayer(c.layer)) err(w, `layer「${c.layer}」没定义`)
    cap(w, 'brief', c.brief, LIMITS.brief)
    cap(w, 'intro', c.intro, LIMITS.intro)
    if (c.body != null && !Array.isArray(c.body)) err(w, 'body 须是数组')
    for (const [i, p] of (c.body || []).entries()) cap(`${w}.body[${i}]`, '', p, LIMITS.body)
    for (const s of c.see || []) { if (!hasCard(s)) err(w, `see 里的「${s}」没定义`); else if (s === k) err(w, 'see 指向自己') }
    if (c.set != null && !hasSet(c.set)) err(w, `set「${c.set}」没定义`)
    if (c.eg) {
      need(`${w}.eg`, 'q', c.eg.q)
      if (c.eg.at) {
        const t = loc(`${w}.eg.at`, c.eg.at, { needSeg: true })
        if (t != null && c.eg.q && !t.includes(c.eg.q)) err(`${w}.eg`, `引文「${c.eg.q}」不是落点 ${fmtLoc(c.eg.at)} 原文的子串`)
      } else offsite.push({ book: id, card: k, q: c.eg.q, from: c.eg.from || '' })
    }
    // 由它来的成语:text 成语;from 原文里的出处句,有落点时须是落点原文子串;later 是后人概括(原文里没有这四个字)
    if (c.chengyu != null && !Array.isArray(c.chengyu)) err(w, 'chengyu 须是数组')
    for (const [i, cy] of (Array.isArray(c.chengyu) ? c.chengyu : []).entries()) {
      const cw = `${w}.chengyu[${i}]`
      need(cw, 'text', cy.text)
      need(cw, 'from', cy.from)
      cap(cw, 'note', cy.note, 60)      // 成语的说明取自站内寓言索引,比别处的 note 长一点
      if (cy.later != null && typeof cy.later !== 'boolean') err(cw, 'later 须是 true / false')
      if (cy.at) {
        const t = loc(`${cw}.at`, cy.at, { needSeg: true })
        if (t != null && cy.from && !t.includes(cy.from)) err(cw, `from「${cy.from}」不是落点原文的子串`)
      }
    }
  }

  // —— C 结构目录 ——
  // outline 可以是数组(第一张是主图),单个对象照认
  if (pack.outline != null && typeof pack.outline !== 'object') err('outline', '须是对象或数组')
  const outlines = Array.isArray(pack.outline) ? pack.outline : pack.outline && typeof pack.outline === 'object' ? [pack.outline] : []
  for (const [oi, o] of outlines.entries()) {
    const O = Array.isArray(pack.outline) ? `outline[${oi}]` : 'outline'
    if (!o || typeof o !== 'object') { err(O, '须是对象'); continue }
    if (!OUTLINE_KINDS.includes(o.kind)) err(O, `kind「${o.kind}」不在 ${OUTLINE_KINDS.join(' / ')} 里`)
    cap(O, 'note', o.note, LIMITS.note)
    for (const f of Object.keys(o)) if (!['kind', 'title', 'note', 'nodes', 'rows', 'cols', 'cells'].includes(f)) err(O, `不认识的键「${f}」(第二目录写在顶层 indexes)`)
    const ranged = o.kind === 'tree' || o.kind === 'grid'
    const walk = (nodes, where, parent) => {
      let prev = null
      for (const [i, n] of (nodes || []).entries()) {
        const w = `${where}[${i}]${n.title ? `「${n.title}」` : ''}`
        need(w, 'title', n.title)
        cap(w, 'note', n.note, LIMITS.note)
        if (n.card != null && !hasCard(n.card)) err(w, `card「${n.card}」没定义`)
        if (n.layer != null && !hasLayer(n.layer)) err(w, `layer「${n.layer}」没定义`)
        if (n.set != null && !hasSet(n.set)) err(w, `set「${n.set}」没定义`)
        if (n.at) loc(`${w}.at`, n.at, o.kind === 'chain' ? { needSeg: true } : {})
        if (n.gloss != null) { if (o.kind === 'chain') loc(`${w}.gloss`, n.gloss, { needSeg: true }); else err(w, 'gloss 只给 chain 结构图用') }
        const hasRange = n.from != null || n.to != null
        if (hasRange) {
          if (!Number.isInteger(n.from) || !Number.isInteger(n.to) || n.from > n.to) err(w, `from / to 不对(${n.from}–${n.to})`)
          else {
            for (const c of [n.from, n.to]) if (!chs.has(c)) err(w, `没有第 ${c} 章`)
            if (parent && (n.from < parent.from || n.to > parent.to)) err(w, `${n.from}–${n.to} 出了上一级的 ${parent.from}–${parent.to}`)
            // 同级之间:连续、不重叠(list 只是索引,不要求)
            if (ranged && prev) {
              if (n.from <= prev.to) err(w, `与前一块(${prev.from}–${prev.to})重叠`)
              else if (n.from !== prev.to + 1) err(w, `与前一块(${prev.from}–${prev.to})之间断了(缺 ${prev.to + 1}–${n.from - 1})`)
            }
            prev = n
          }
        } else if (ranged && !n.at && !(n.children || []).length) err(w, '没有 from / to,也没有落点')
        walk(n.children, `${w}.children`, hasRange ? n : parent)
      }
    }
    walk(o.nodes, `${O}.nodes`, null)
    if (o.kind === 'matrix') {
      const keyOf = (x) => (typeof x === 'string' ? x : x?.key)
      const rows = new Set((o.rows || []).map(keyOf))
      const cols = new Set((o.cols || []).map(keyOf))
      if (!rows.size || !cols.size) err(O, 'matrix 须有 rows 与 cols')
      for (const [ck, cell] of Object.entries(o.cells || {})) {
        const w = `${O}.cells「${ck}」`
        const [r, c, extra] = ck.split('|')
        if (extra != null || !rows.has(r) || !cols.has(c)) err(w, `格键须是「行键|列键」且行、列都有定义`)
        if (cell.at) loc(`${w}.at`, cell.at)
        else err(w, '格没有落点 at')
      }
    }
  }

  // —— C′ 第二目录(论语孔门四科、庄子寓言目录……)——
  if (pack.indexes != null && !Array.isArray(pack.indexes)) err('indexes', '须是数组')
  const indexKeys = new Set()
  for (const [i, ix] of (Array.isArray(pack.indexes) ? pack.indexes : []).entries()) {
    const w = `indexes[${i}]${ix.key ? `「${ix.key}」` : ''}`
    need(w, 'key', ix.key); need(w, 'title', ix.title)
    if (indexKeys.has(ix.key)) err(w, 'key 重复')
    indexKeys.add(ix.key)
    cap(w, 'note', ix.note, LIMITS.note)
    if (ix.at) loc(`${w}.at`, ix.at)
    if (ix.card != null && !hasCard(ix.card)) err(w, `card「${ix.card}」没定义`)
    if (!Array.isArray(ix.items) || !ix.items.length) { err(w, 'items 至少要有一条'); continue }
    for (const [j, it] of ix.items.entries()) {
      const iw = `${w}.items[${j}]${it.title ? `「${it.title}」` : ''}`
      need(iw, 'title', it.title)
      cap(iw, 'note', it.note, LIMITS.note)
      if (it.at) loc(`${iw}.at`, it.at)
      if (it.card != null && !hasCard(it.card)) err(iw, `card「${it.card}」没定义`)
      for (const f of ['sets', 'tags']) {
        if (it[f] == null) continue
        if (!Array.isArray(it[f])) { err(iw, `${f} 须是数组`); continue }
        for (const s of it[f]) if (!hasSet(s)) err(iw, `${f} 里的「${s}」没定义`)
      }
      if (!it.at && !it.card && !(it.sets || []).length) err(iw, '没有落点、卡、汇读,点了去不了哪里')
    }
  }

  // —— 适合分行读的章 ——
  if (pack.parallel != null) {
    if (!Array.isArray(pack.parallel)) err('parallel', '须是章号数组')
    else {
      const seenCh = new Set()
      for (const c of pack.parallel) {
        if (!Number.isInteger(c) || !chs.has(c)) err('parallel', `没有第 ${c} 章`)
        else if (seenCh.has(c)) err('parallel', `第 ${c} 章写了两次`)
        seenCh.add(c)
      }
    }
  }

  // —— D 互指 ——
  for (const [i, x] of (pack.xrefs || []).entries()) {
    const w = `xrefs[${i}]`
    if (!XREF_KINDS.includes(x.kind)) err(w, `kind「${x.kind}」不在 ${XREF_KINDS.join(' / ')} 里`)
    loc(`${w}.from`, x.from, { needSeg: true, noBook: true })   // 互指从本书出发
    loc(`${w}.to`, x.to)
    cap(w, 'note', x.note, LIMITS.note)
  }

  // —— E 汇读 ——
  for (const [k, s] of Object.entries(sets)) {
    const w = `sets.${k}`
    if (!SET_KINDS.includes(s.kind)) err(w, `kind「${s.kind}」不在 ${SET_KINDS.join(' / ')} 里`)
    need(w, 'name', s.name)
    if (s.card != null && !hasCard(s.card)) err(w, `card「${s.card}」没定义`)
    if (!Array.isArray(s.items) || !s.items.length) { err(w, 'items 至少要有一条'); continue }
    const names = [s.name, ...(s.aliases || [])].filter(Boolean)
    // person 的宽限:这一条的 k 正是本段开口标记归给「挂着这一组的说话人」的那一处(金刚经的「「不也，世尊！」」、传习录的「又曰」)
    const saidHere = (at) => s.kind === 'person' && at && at.book == null && typeof at.k === 'string'
      && (pack.marks?.[at.ch]?.[at.seg]?.says || []).some((sy) => sy.k === at.k && speakers[sy.who]?.set === k && !notPerson(speakers[sy.who]))
    let namedN = 0
    const unnamed = []
    for (const [i, it] of s.items.entries()) {
      const iw = `${w}.items[${i}]`
      const t = loc(iw, it.at, { needSeg: true })
      cap(iw, 'note', it.note, LIMITS.note)
      if (it.story != null && !seen.has(it.story)) err(iw, `story「${it.story}」不是 marks 里开过的节`)
      if (t == null || !NAMED_SET_KINDS.includes(s.kind)) continue
      if (names.some((n) => t.includes(n))) namedN++
      else if (saidHere(it.at)) unnamed.push(iw)
      else err(iw, `${s.kind === 'person' ? '人名' : '名字'}「${names.join(' / ')}」不在该段原文里${s.kind === 'person' ? ',也不是本段开口标记归给这个人的那一处' : ''}`)
    }
    if (unnamed.length && !namedN) err(w, `${unnamed.length} 条都只凭开口标记、没有一条写出了「${names.join(' / ')}」(设辞、泛称标 kind: "role",不成按人汇读)`)
    if (s.kind === 'person' && Object.values(speakers).some((sp) => sp.set === k && notPerson(sp))) err(w, '挂这一组的说话人是引书 / 设辞(kind book / role),不成按人汇读')
  }

  // —— F 说话人 ——
  for (const [k, sp] of Object.entries(speakers)) {
    const w = `speakers.${k}`
    need(w, 'name', sp.name)
    if (sp.kind != null && !SPEAKER_KINDS.includes(sp.kind)) err(w, `kind「${sp.kind}」只认 ${SPEAKER_KINDS.map((x) => `"${x}"`).join(' / ')}(或不写)`)
    if (sp.book != null) {
      if (sp.kind !== 'book') err(w, 'book 只给 kind: "book" 的说话人用')
      else if (typeof sp.book !== 'string' || sp.book === id) err(w, `book「${sp.book}」不能是本书自己`)
      else if (!opts.books) err(w, '没法核引书说话人的 book(没传取书函数)')
      else if (!otherBook(sp.book)) err(w, `book「${sp.book}」不在清单里`)
    }
    if (sp.set != null && !hasSet(sp.set)) err(w, `set「${sp.set}」没定义`)
    if (sp.card != null && !hasCard(sp.card)) err(w, `card「${sp.card}」没定义`)
    // tone:整段淡染的一种声音(神峰旧说 old / 后人补入 later);只给不是「人」的说话人
    if (sp.tone != null && (!TONES.includes(sp.tone) || !notPerson(sp))) err(w, `tone「${sp.tone}」只认 ${TONES.join(' / ')},且只给 kind book / role 的说话人`)
  }

  // —— G 背与测 ——
  for (const [i, r] of (pack.recite || []).entries()) {
    const w = `recite[${i}]${r.title ? `「${r.title}」` : ''}`
    need(w, 'title', r.title)
    if (r.set != null) { if (!hasSet(r.set)) err(w, `set「${r.set}」没定义`) }
    else if (!(r.items || []).length) err(w, 'items 至少要有一条(或给 set)')
    for (const [j, it] of (r.items || []).entries()) { loc(`${w}.items[${j}]`, it); cap(`${w}.items[${j}]`, 'note', it?.note, LIMITS.note) }
    cap(w, 'note', r.note, LIMITS.note)
  }
  // 自测:题型由 App 内置(QUIZ_KINDS),题目全从包里已有的数据现场出;这里核「点名的题型这本书出不出得来」——
  // 至少要能出一题,四选一的还要凑得出三个干扰项(规则与 App 的 Desk/Model/Quiz.swift 同一套)
  const quizKinds = new Set()
  for (const [i, q] of (pack.quiz || []).entries()) {
    const w = `quiz[${i}]${q?.kind ? `「${q.kind}」` : ''}`
    if (!q || typeof q !== 'object') { err(w, '须是对象'); continue }
    const qKeys = q.kind === 'whom' ? [...QUIZ_KEYS, 'items'] : QUIZ_KEYS
    for (const k of Object.keys(q)) if (!qKeys.includes(k)) err(w, `不认识的键「${k}」(只认 ${qKeys.join(' / ')})`)
    need(w, 'title', q.title)
    cap(w, 'title', q.title, LIMITS.quizTitle)
    if (!QUIZ_KINDS.includes(q.kind)) { err(w, `kind「${q.kind ?? ''}」不在 ${QUIZ_KINDS.join(' / ')} 里`); continue }
    if (quizKinds.has(q.kind + '|' + (q.recite ?? ''))) err(w, '同一种题点名了两次')
    quizKinds.add(q.kind + '|' + (q.recite ?? ''))
    if (q.recite != null && q.kind !== 'next-line') err(w, 'recite 只给「接下句」(next-line)用')
    if (q.kind === 'whom') {
      if (!Array.isArray(q.items)) err(w, 'items 须是数组(每条 {ch, seg, k, who})')
      const ks = new Set()
      for (const [j, it] of (Array.isArray(q.items) ? q.items : []).entries()) {
        const wj = `${w}.items[${j}]`
        if (!it || typeof it !== 'object') { err(wj, '须是对象'); continue }
        for (const k of Object.keys(it)) if (!WHOM_ITEM_KEYS.includes(k)) err(wj, `不认识的键「${k}」(只认 ${WHOM_ITEM_KEYS.join(' / ')})`)
        if (typeof it.k !== 'string' || !it.k) err(wj, '缺 k(孔子答语的首句)')
        else {
          const t = chs.get(it.ch)?.[it.seg]
          if (typeof t !== 'string') err(wj, `第 ${it.ch} 章第 ${it.seg} 段不存在`)
          else if (!t.includes(it.k)) err(wj, `k「${it.k}」不是该段原文的子串`)
          if (ks.has(it.k)) err(wj, `k「${it.k}」重复`)
          ks.add(it.k)
        }
        const sp = speakers[it.who]
        if (!sp) err(wj, `who「${it.who ?? ''}」不在 speakers 里`)
        else if (notPerson(sp)) err(wj, `who「${it.who}」是${sp.kind === 'book' ? '引书' : '设辞 / 泛称'},不是问者`)
      }
    }
    const why = quizShortfall(q, pack, book)
    if (why) err(w, `这本书出不了这种题:${why}`)
  }
  // —— H 筛读 ——
  const pathKeys = new Set()
  for (const [i, p] of (pack.paths || []).entries()) {
    const w = `paths[${i}]${p.key ? `「${p.key}」` : ''}`
    need(w, 'key', p.key); need(w, 'title', p.title)
    if (pathKeys.has(p.key)) err(w, 'key 重复')
    pathKeys.add(p.key)
    cap(w, 'note', p.note, LIMITS.note)
    if (p.layer != null && !hasLayer(p.layer)) err(w, `layer「${p.layer}」没定义`)
    if (p.speaker != null && !hasSpeaker(p.speaker)) err(w, `speaker「${p.speaker}」没定义`)
    else if (p.speaker != null && speakers[p.speaker].kind === 'role') err(w, `speaker「${p.speaker}」是设辞 / 泛称(kind: "role"),不出「只看一个人」`)
    if (p.set != null && !hasSet(p.set)) err(w, `set「${p.set}」没定义`)
    if (p.rule != null && !PATH_RULES.includes(p.rule)) err(w, `rule「${p.rule}」不在 ${PATH_RULES.join(' / ')} 里`)
    if (p.rule == null && p.layer == null && p.speaker == null && p.set == null && !(p.items || []).length) err(w, '没说走哪些段(rule / layer / speaker / set / items 至少一样)')
    for (const [j, it] of (p.items || []).entries()) loc(`${w}.items[${j}]`, it)
  }

  // —— I 骨架 ——
  for (const [chKey, sk] of Object.entries(pack.skeleton || {})) {
    const ch = Number(chKey)
    const w = `skeleton.${chKey}`
    const segs = chs.get(ch)
    if (!segs) { err(w, `没有第 ${chKey} 章`); continue }
    need(w, 'thesis', sk.thesis)
    cap(w, 'thesis', sk.thesis, LIMITS.thesis)
    let prevTo = -1, prevPos = -1
    for (const [i, st] of (sk.steps || []).entries()) {
      const sw = `${w}.steps[${i}]${st.title ? `「${st.title}」` : ''}`
      need(sw, 'title', st.title)
      cap(sw, 'gist', st.gist, LIMITS.gist)
      if (gistBadHead(st.gist)) err(sw, `步旨以「${gistBadHead(st.gist)}」起头(套话头,直接说这一步讲了什么)`)
      // 步的 from / to 是本章段下标:依次往后、不重叠(中间可以空出不归任何一步的段)。
      // 一段太长、一步从段中间起的:写 k(from 那一段原文里这一步开头的几个字,取第一次出现处);这时可以与前一步同段(前一步的 to == 本步的 from),
      // 但起点必须在前一步的起点之后。
      if (!Number.isInteger(st.from) || !Number.isInteger(st.to) || st.from > st.to || st.from < 0 || st.to >= segs.length) err(sw, `段范围 ${st.from}–${st.to} 不对(本章 ${segs.length} 段)`)
      else {
        let off = 0
        if (st.k != null) {
          if (typeof st.k !== 'string' || [...st.k].length < 2 || [...st.k].length > 12) err(sw, 'k 须是 2–12 个字(这一步开头的几个字)')
          else { off = segs[st.from].indexOf(st.k); if (off < 0) { err(sw, `k「${st.k}」不是第 ${st.from} 段原文的子串`); off = 0 } }
        }
        const pos = st.from * 1e6 + off
        if (st.from < prevTo || (st.from === prevTo && st.k == null)) err(sw, `与前一步重叠(前一步到第 ${prevTo} 段;同段接着起的步要写 k)`)
        else if (pos <= prevPos) err(sw, '起点不在前一步之后')
        prevTo = Math.max(prevTo, st.to); prevPos = pos
      }
      if (st.items != null) err(sw, 'items 已取消,列举写成 lists: [{title, items}]')
      if (st.lists != null && !Array.isArray(st.lists)) err(sw, 'lists 须是数组')
      for (const [li, ls] of (Array.isArray(st.lists) ? st.lists : []).entries()) {
        const lw = `${sw}.lists[${li}]${ls.title ? `「${ls.title}」` : ''}`
        need(lw, 'title', ls.title)
        if (!Array.isArray(ls.items) || !ls.items.length) { err(lw, 'items 至少要有一条'); continue }
        // 列举接答的题面是「<title>是哪 N 项?」:题名把名目列全了(「定静安虑得」)等于把答案写在题面上(2026-12-07 第一轮复走)
        if (typeof ls.title === 'string' && ls.items.length >= 3 && ls.items.length <= 12) {
          const shown = ls.items.filter((it) => typeof it?.k === 'string' && it.k && ls.title.includes(it.k)).length
          if (shown >= 2 && shown * 2 >= ls.items.length) err(lw, `题名里已有 ${shown} / ${ls.items.length} 个名目,出列举题等于题面自带答案;题名改说「是什么的几项」(如「知止之后的五步」)`)
        }
        for (const [j, it] of ls.items.entries()) {
          const iw = `${lw}.items[${j}]`
          need(iw, 'k', it.k)
          if (!it.at) { err(iw, '缺落点 at'); continue }
          if (it.at.book != null) { err(iw, '骨架列举的落点只能在本书'); continue }
          if (it.at.ch !== ch) err(iw, `落点不在本章(第 ${it.at.ch} 章)`)
          const t = loc(iw, it.at, { needSeg: true })
          if (t != null && it.k && !t.includes(it.k)) err(iw, `名目「${it.k}」不是该段原文的子串`)
        }
      }
    }
  }

  // —— L 叠章(诗经;机算)——
  if (pack.stanzas != null && (typeof pack.stanzas !== 'object' || Array.isArray(pack.stanzas))) err('stanzas', '须是对象(章号 → 数组)')
  else for (const [chKey, list] of Object.entries(pack.stanzas || {})) {
    const ch = Number(chKey)
    const sw = `stanzas.${chKey}`
    const segs = chs.get(ch)
    if (!segs) { err(sw, `没有第 ${chKey} 章`); continue }
    if (!Array.isArray(list)) { err(sw, '须是数组'); continue }
    const kinds = kindsOf(book, ch)
    for (const [i, st] of list.entries()) {
      const w = `${sw}[${i}]`
      const okSeg = (n) => Number.isInteger(n) && n >= 0 && n < segs.length
      if (!okSeg(st.title)) { err(w, `title ${st.title} 不是本章的段下标(本章 ${segs.length} 段)`); continue }
      if (kinds[st.title] !== 'title') err(w, `title 指的第 ${st.title} 段不是诗题段(kind 须是 title)`)
      if (!okSeg(st.from) || !okSeg(st.to) || st.from > st.to) { err(w, `from–to ${st.from}–${st.to} 不对(本章 ${segs.length} 段,须 from ≤ to)`); continue }
      if (st.from <= st.title) err(w, `from ${st.from} 须在诗题段 ${st.title} 之后`)
      let next = segs.length
      for (let j = st.title + 1; j < segs.length; j++) if (kinds[j] === 'title') { next = j; break }
      if (st.to >= next) err(w, `to ${st.to} 越过了下一个诗题段(第 ${next} 段)`)
      if (typeof st.repeat !== 'boolean') err(w, 'repeat 须是 true / false')
      if (st.per != null && !(Number.isInteger(st.per) && st.per >= 2 && st.per <= 6 && (st.to - st.from + 1) % st.per === 0)) err(w, `per ${st.per} 须是 2–6 的整数,且能整除本诗段数(${st.to - st.from + 1} 段)`)
      if (st.swaps != null) {
        if (!Array.isArray(st.swaps) || !st.swaps.every((x) => typeof x === 'string' && [...x].length === 1)) err(w, 'swaps 须是单字的数组')
      }
    }
  }

  // —— 格律(机算;F 诗词曲:唐诗、宋词、元曲、悟真篇)——
  // prosody = { parts: {韵部键: 名}, chapters: { "<章>": { scheme, tones, segs: { "<段>": [[平仄串, 韵部键, 色号], …] } } } }
  // 一段切几行照 src/features/reader/prosody.js 的 analyzeLine(句读与全角空格断句、曲牌题头剥掉);闸重切一遍逐行对字数
  if (pack.prosody != null) {
    const P = pack.prosody
    if (typeof P !== 'object' || Array.isArray(P)) err('prosody', '须是对象 {parts, chapters}')
    else {
      for (const f of Object.keys(P)) if (!['parts', 'chapters'].includes(f)) err('prosody', `不认识的键「${f}」`)
      const parts = P.parts && typeof P.parts === 'object' ? P.parts : {}
      for (const [k, v] of Object.entries(parts)) if (typeof v !== 'string' || !v) err(`prosody.parts.${k}`, '须是韵部名字符串')
      for (const [chKey, c] of Object.entries(P.chapters || {})) {
        const cw = `prosody.chapters.${chKey}`
        const segs = chs.get(Number(chKey))
        if (!segs) { err(cw, `没有第 ${chKey} 章`); continue }
        if (!c || typeof c !== 'object') { err(cw, '须是对象'); continue }
        if (!RHYME_SCHEMES.includes(c.scheme)) err(cw, `scheme「${c.scheme}」不在 ${RHYME_SCHEMES.join(' / ')} 里`)
        if (typeof c.tones !== 'boolean') err(cw, 'tones 须是 true / false')
        for (const [segKey, lines] of Object.entries(c.segs || {})) {
          const w = `${cw}.segs.${segKey}`
          const text = segs[Number(segKey)]
          if (text == null) { err(w, `第 ${chKey} 章没有第 ${segKey} 段`); continue }
          if (!isVerseText(text)) { err(w, '该段不是韵文段(没有句读,或是诗题 / 曲牌题)'); continue }
          const want = analyzeLine(text, { scheme: c.scheme, tones: false })
          if (!Array.isArray(lines) || lines.length !== want.length) { err(w, `行数 ${Array.isArray(lines) ? lines.length : '?'} 与切句 ${want.length} 不合`); continue }
          for (const [i, ln] of lines.entries()) {
            const lw = `${w}[${i}]`
            if (!Array.isArray(ln) || ln.length !== 3) { err(lw, '每行须是 [平仄串, 韵部键, 色号]'); continue }
            const [tones, key, color] = ln
            if (typeof tones !== 'string' || !PROSODY_TONE_RE.test(tones)) err(lw, `平仄串「${tones}」只许 p z r d .`)
            else if (c.tones ? [...tones].length !== want[i].chars.length : tones !== '') err(lw, c.tones ? `平仄串 ${[...tones].length} 符,该行 ${want[i].chars.length} 字` : '这一章不标平仄,平仄串须为空')
            if (typeof key !== 'string' || (key && !Object.hasOwn(parts, key))) err(lw, `韵部键「${key}」不在 parts 里`)
            if (!Number.isInteger(color) || color < 0 || color > PROSODY_COLORS) err(lw, `色号 ${color} 须是 0–${PROSODY_COLORS}`)
          }
        }
      }
    }
  }

  // —— 红线粗筛:我方写的字(段旨、卡、论点、各处 note)不许出现所在组的禁用词(命理断语、中医功效用法、内丹工法);原文引例不筛 ——
  const redKind = opts.redWords === false ? null : redKindOf(id)
  if (redKind) {
    const words = RED_WORDS[redKind]
    // 自己声明红线的句子(「原典所载方药与主治仅依原文阅读」「不下吉凶断语」)不算
    const scan = (where, t) => {
      if (typeof t !== 'string') return
      for (const sent of t.split(/(?<=[。；！？])/)) {
        if (RED_DISCLAIMER.test(sent)) continue
        for (const wd of words) if (sent.includes(wd)) err(where, `我方文字出现「${wd}」(${redKind === 'zhongyi' ? '不述功效用法' : redKind === 'mingli' ? '不下断语' : '不演工法'})`)
      }
    }
    const notes = (where, arr) => (Array.isArray(arr) ? arr : []).forEach((x, i) => scan(`${where}[${i}].note`, x?.note))
    for (const [ch, segs] of Object.entries(pack.marks || {})) for (const [s, m] of Object.entries(segs || {})) { scan(`marks.${ch}.${s}.gist`, m?.gist); scan(`marks.${ch}.${s}.label`, m?.label) }
    for (const [k, c] of Object.entries(cards)) { for (const f of ['brief', 'kicker', 'intro']) scan(`cards.${k}.${f}`, c?.[f]); (c?.body || []).forEach((b, i) => scan(`cards.${k}.body[${i}]`, b)); notes(`cards.${k}.chengyu`, c?.chengyu) }
    for (const [k, l] of Object.entries(layers)) { scan(`layers.${k}.note`, l?.note); scan(`layers.${k}.toc`, l?.toc) }
    for (const [oi, o] of outlines.entries()) { scan(`outline[${oi}].note`, o?.note); const walkN = (ns, w) => (ns || []).forEach((n, i) => { scan(`${w}[${i}].note`, n?.note); walkN(n?.children, `${w}[${i}].children`) }); walkN(o?.nodes, `outline[${oi}].nodes`) }
    for (const [i, ix] of (Array.isArray(pack.indexes) ? pack.indexes : []).entries()) { scan(`indexes[${i}].note`, ix?.note); notes(`indexes[${i}].items`, ix?.items) }
    for (const [k, s] of Object.entries(sets)) notes(`sets.${k}.items`, s?.items)
    for (const [i, r] of (pack.recite || []).entries()) { scan(`recite[${i}].note`, r?.note); notes(`recite[${i}].items`, r?.items) }
    for (const [i, p] of (pack.paths || []).entries()) scan(`paths[${i}].note`, p?.note)
    notes('xrefs', pack.xrefs)
    for (const [ch, sk] of Object.entries(pack.skeleton || {})) { scan(`skeleton.${ch}.thesis`, sk?.thesis); (sk?.steps || []).forEach((st, i) => { scan(`skeleton.${ch}.steps[${i}].gist`, st?.gist); scan(`skeleton.${ch}.steps[${i}].title`, st?.title) }) }
  }

  // —— 反向的跨书互指(机算):别的书的 xrefs 指到本书,build-study 汇来 ——
  if (pack.backrefs != null && !Array.isArray(pack.backrefs)) err('backrefs', '须是数组')
  for (const [i, b] of (Array.isArray(pack.backrefs) ? pack.backrefs : []).entries()) {
    const w = `backrefs[${i}]`
    loc(`${w}.at`, b?.at, { noBook: true })
    if (!b?.from || b.from.book == null) err(w, 'from 必须带 book(引它的那本书)')
    else if (b.from.book === id) err(w, 'from.book 不能是本书自己')
    else loc(`${w}.from`, b.from)
    cap(w, 'note', b?.note, LIMITS.note)
  }

  // —— M 辨伪 ——
  if (pack.kind != null && pack.kind !== 'forgery') err('顶层', `kind「${pack.kind}」只认 "forgery"`)
  const forgery = pack.kind === 'forgery'
  const strip = (t) => String(t).replace(/\*\*/g, '')
  if (!forgery) {
    for (const k of ['flaws', 'dissect', 'source']) if (pack[k] !== undefined) err('顶层', `${k} 只有 kind: "forgery" 的包才有`)
    for (const [k] of Object.entries(cards)) if (k.startsWith('ev:')) err(`cards.${k}`, '证据卡(ev:)只有 kind: "forgery" 的包才有')
  } else {
    for (const k of ['recite', 'quiz', 'paths']) if (pack[k] !== undefined) err('顶层', `伪书包不给 ${k}(不背诵、不自测、不筛读)`)
    // 导读全文
    let whole = null
    const dn = pack.source?.daodu
    if (typeof dn !== 'string' || !dn) err('source', '伪书包须有 source.daodu(站内书级导读的 slug)')
    else {
      const ds = opts.daodu || defaultDaodu
      whole = ds(id, dn)
      if (whole == null) err('source', `daodu「${dn}」没有对应的导读(src/data/<组>/daodu/${dn}.json 不存在;书 ${id} 的组见书桌书目)`)
      else whole = strip(whole)
    }
    // 本书各章延伸文字(内容包 chapters[].yanyi 字符串数组)
    const yanyiText = (book.chapters || []).flatMap((c) => (Array.isArray(c.yanyi) ? c.yanyi : []).filter((x) => typeof x === 'string')).map(strip).join('\n')
    // 每一章都要有 dissect
    const dissect = pack.dissect
    if (dissect == null || typeof dissect !== 'object' || Array.isArray(dissect)) err('dissect', '伪书包须有 dissect(章号 → 拆卷三问)')
    else {
      for (const c of chs.keys()) if (!Object.hasOwn(dissect, String(c))) err('dissect', `第 ${c} 章没有 dissect`)
      for (const [chKey, d] of Object.entries(dissect)) {
        const w = `dissect.${chKey}`
        if (!chs.has(Number(chKey))) { err(w, `没有第 ${chKey} 章`); continue }
        if (!d || typeof d !== 'object') { err(w, '须是对象'); continue }
        need(w, 'says', d.says); cap(w, 'says', d.says, 80)
        need(w, 'swap', d.swap); cap(w, 'swap', d.swap, 80)
        cap(w, 'spot', d.spot, 60)
        if (d.spot != null && typeof d.spot !== 'string') err(w, 'spot 须是字符串')
        if (d.leans != null && !Array.isArray(d.leans)) err(w, 'leans 须是数组')
        for (const [i, ln] of (Array.isArray(d.leans) ? d.leans : []).entries()) {
          const lw = `${w}.leans[${i}]`
          need(lw, 'note', ln?.note); cap(lw, 'note', ln?.note, LIMITS.note)
          if (ln?.at != null) loc(`${lw}.at`, ln.at)
        }
      }
    }
    // 证据卡
    const evKeys = Object.keys(cards).filter((k) => k.startsWith('ev:'))
    if (evKeys.length < 3) err('cards', `证据卡(ev:)至少三张,现在 ${evKeys.length} 张`)
    const evidence = (Array.isArray(pack.indexes) ? pack.indexes : []).find((ix) => ix.key === 'evidence')
    if (!evidence) err('indexes', '缺 key 为 "evidence" 的那一组(凭什么说它是伪书)')
    const inEvidence = new Set((evidence?.items || []).map((it) => it.card))
    for (const k of evKeys) {
      const w = `cards.${k}`
      if (evidence && !inEvidence.has(k)) err(w, '没有挂在 indexes 的 evidence 组里')
      const cites = cards[k].cites
      if (!Array.isArray(cites) || !cites.length) { err(w, '证据卡须有 cites(至少一条导读原话)'); continue }
      for (const [i, ct] of cites.entries()) {
        const cw = `${w}.cites[${i}]`
        if (typeof ct?.quote !== 'string' || !ct.quote) { err(cw, '缺 quote'); continue }
        if (ct.quote.includes('**')) err(cw, 'quote 里不许带 ** 记号')
        else if (whole != null && !whole.includes(ct.quote)) err(cw, `quote「${ct.quote.slice(0, 24)}…」不是导读「${dn}」全文的子串`)
      }
    }
    // 破绽
    if (pack.flaws != null && !Array.isArray(pack.flaws)) err('flaws', '须是数组')
    for (const [i, f] of (Array.isArray(pack.flaws) ? pack.flaws : []).entries()) {
      const w = `flaws[${i}]${f?.kind ? `「${f.kind}」` : ''}`
      if (!f || typeof f !== 'object') { err(w, '须是对象'); continue }
      if (!FLAW_KINDS.includes(f.kind)) err(w, `kind「${f.kind}」不在 ${FLAW_KINDS.join(' / ')} 里`)
      if (f.at?.k == null) err(w, 'at 必须带 k(波浪线画在哪几个字下面)')
      loc(`${w}.at`, f.at, { needSeg: true, noBook: true })
      need(w, 'note', f.note); cap(w, 'note', f.note, 60)
      if (f.trick != null && !hasCard(`trick:${f.trick}`)) err(w, `trick「${f.trick}」没有对应的卡 cards["trick:${f.trick}"]`)
      const bas = f.basis
      if (f.kind === 'misquote') {
        if (!bas?.at) err(w, 'misquote 须有 basis.at(被引的原文)')
        else loc(`${w}.basis.at`, bas.at, { needSeg: true })
      } else if (f.kind === 'selfclash') {
        if (!bas?.at) err(w, 'selfclash 须有 basis.at(本书另一处)')
        else if (loc(`${w}.basis.at`, bas.at, { needSeg: true, noBook: true }) != null && f.at && bas.at.ch === f.at.ch && bas.at.seg === f.at.seg) err(w, 'basis.at 与 at 是同一段')
      } else if (f.kind === 'history') {
        if (typeof bas?.quote !== 'string' || !bas.quote) err(w, 'history 须有 basis.quote(导读或本书延伸里的原话)')
        else if (!((whole != null && whole.includes(bas.quote)) || yanyiText.includes(bas.quote))) err(w, `basis.quote「${bas.quote.slice(0, 24)}…」不是导读全文或本书延伸的子串`)
      } else if (f.kind === 'unsourced') {
        const m = /伪造|杜撰|编造/.exec(f.note || '')
        if (m) err(w, `unsourced 只许说「出处待考」,note 里不许出现「${m[0]}」`)
      }
    }
    // 粗筛:教人施用的句式
    const scan = (where, t) => { for (const w of USE_WORDS) if (typeof t === 'string' && t.includes(w)) err(where, `出现教人施用的句式「${w}」`) }
    const scanAll = (where, x) => {
      if (typeof x === 'string') scan(where, x)
      else if (Array.isArray(x)) x.forEach((y, i) => scanAll(`${where}[${i}]`, y))
      else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) scanAll(`${where}.${k}`, v)
    }
    scanAll('dissect', pack.dissect)
    for (const [i, f] of (Array.isArray(pack.flaws) ? pack.flaws : []).entries()) scan(`flaws[${i}].note`, f?.note)
    for (const [k, c] of Object.entries(cards)) { scan(`cards.${k}.brief`, c.brief); scanAll(`cards.${k}.body`, c.body) }
  }

  // —— N 组包接线(机算:build-study 并进来;base / needs / pillars,格式见 spec §6.4b)——
  if (pack.base != null || pack.needs != null || pack.pillars != null) {
    const wb = pack.base
    const grp = typeof wb === 'string' ? (opts.bases ? opts.bases(wb) : loadBase(wb)) : null
    if (wb == null) err('base', '有 needs / pillars 却没有 base(这本书用哪个组包)')
    else if (typeof wb !== 'string') err('base', '须是组名字符串')
    else if (!grp) err('base', `组包「${wb}」不存在(没有 scripts/.cache/desk-base/${wb}.base.json,也没有真源)`)
    else if (!(grp.books || []).includes(pack.book)) err('base', `本书不在组包「${wb}」的 books 里`)
    if (pack.needs != null) {
      if (typeof pack.needs !== 'object' || Array.isArray(pack.needs)) err('needs', '须是 {章号: [概念 id…]}')
      else for (const [chKey, ids] of Object.entries(pack.needs)) {
        const w = `needs.${chKey}`
        if (!/^\d+$/.test(chKey) || !chs.has(Number(chKey))) { err(w, `书里没有第 ${chKey} 章`); continue }
        if (!Array.isArray(ids)) { err(w, '须是概念 id 数组'); continue }
        if (ids.length > NEEDS_MAX) err(w, `${ids.length} 条,超过 ${NEEDS_MAX}`)
        if (new Set(ids).size !== ids.length) err(w, '有重复的概念 id')
        if (grp?.concepts) for (const id of ids) if (!Object.hasOwn(grp.concepts, id)) err(w, `概念「${id}」不在组包「${wb}」的 concepts 里`)
      }
    }
    if (pack.pillars != null) {
      if (!Array.isArray(pack.pillars)) err('pillars', '须是数组')
      else for (const [i, p] of pack.pillars.entries()) {
        const w = `pillars[${i}]`
        if (!p || typeof p !== 'object') { err(w, '须是对象'); continue }
        const text = loc(w, { ch: p.ch, seg: p.seg }, { needSeg: true })
        if (text != null) {
          if (!Number.isInteger(p.at) || p.at < 0) err(w, `at「${p.at}」须是非负整数(UTF-16 下标)`)
          else if (typeof p.raw !== 'string' || !p.raw || text.slice(p.at, p.at + p.raw.length) !== p.raw) err(w, `raw「${p.raw}」不是该段原文从下标 ${p.at} 起的子串`)
        }
        if (!Array.isArray(p.pillars) || p.pillars.length !== 4 || !p.pillars.every((g) => typeof g === 'string' && isValidGanZhi(g))) err(w, `pillars ${JSON.stringify(p.pillars)} 须恰是四个合法干支`)
        if (!PILLAR_KINDS.includes(p.kind)) err(w, `kind「${p.kind}」不在 ${PILLAR_KINDS.join(' / ')} 里`)
        if (p.dayun != null && !(Array.isArray(p.dayun) && p.dayun.every((g) => typeof g === 'string' && isValidGanZhi(g)))) err(w, `dayun ${JSON.stringify(p.dayun)} 的各项须是合法干支`)
        if (p.dayunSeg != null) loc(`${w}.dayunSeg`, { ch: p.ch, seg: p.dayunSeg }, { needSeg: true })
      }
    }
  }
  // —— 命例走读(机算,观数;spec §6.9):命例段确有 case 四柱、原话回查、focus 在盘上、人话无断语 ——
  if (pack.walk != null) {
    if (!Array.isArray(pack.pillars)) err('walk', '有 walk 却没有 pillars')
    else for (const e of checkWalk(pack.walk, book, pack.pillars)) err('walk', e)
  }

  // —— 命例一步步拆(真源 desk-guide,build-study 并入;spec §6.15) ——
  if (pack.guide != null) {
    if (!Array.isArray(pack.pillars)) err('guide', '有 guide 却没有 pillars')
    else for (const e of checkGuide(pack.guide, book, pack.pillars)) err('guide', e)
  }

  // —— 六爻走一遍、几本书对着看(真源 desk-learn,around-learn.mjs;spec §6.20、§6.21) ——
  for (const e of checkAround(pack, book, opts.books || (() => null))) err('around', e)

  // —— 观数组的背诵只收韵语(第 3 批;spec §6.10):每一条过韵文判定,非韵语书另不许有断语用字 ——
  if (pack.base === 'mingli') for (const e of checkMingliRecite(id, pack.recite, book)) err('recite', e)
  // —— 本章图 / 段尾图(机算,观数第 3 批;spec §6.10):件名与参数合法、落点在、依据 k 回查、why 无断语 ——
  if (pack.xing != null) {
    if (pack.base == null) err('xing', '有 xing 却没有 base(这本书用哪个组包)')
    for (const e of checkXing(pack.xing, book, pack.book)) err('xing', e)
  }
  if (pack.figs != null) {
    if (pack.base == null) err('figs', '有 figs 却没有 base(这本书用哪个组包)')
    for (const e of checkFigs(pack.figs, book, { meihua: pack.meihua, bolun: pack.bolun, qili: pack.qili })) err('figs', e)
  }
  // —— 原文旁的图(scripts/authored/desk-tu;spec §6.14):落点与照引的原文字句回查、画法合法、字数、断语粗筛;每张在真源里写明依据(basis)且真在这一章里 ——
  if (pack.tu != null) for (const e of [...checkTu(pack.tu, book), ...checkBasis(pack.book, book)]) err('tu', e)
  // —— 卜筮两本(机算,观数第 5 批;spec §6.12):增删卦例与原文表逐项相同、卦名与表一致、日子解析对;梅花占例的数在原文、算出的卦与原文所记一致 ——
  if (pack.guali != null) {
    if (pack.book !== 'zengshan') err('guali', 'guali 只给《增删卜易》用')
    for (const e of checkGuali(pack.guali, book)) err('guali', e)
  }
  if (pack.meihua != null) {
    if (pack.book !== 'meihua') err('meihua', 'meihua 只给《梅花易数》用')
    for (const e of checkMeihua(pack.meihua, book)) err('meihua', e)
  }
  // —— 神峰驳论对照、探原起例(机算,观数第 5 批后半;spec §6.13):对照表与病药结构的落点回查、无断语;起例照书里的规则重算与书里写的相同 ——
  if (pack.bolun != null) {
    if (pack.book !== 'shenfeng') err('bolun', 'bolun 只给《神峰通考》用')
    for (const e of checkBolun(pack.bolun, book)) err('bolun', e)
  }
  if (pack.qili != null) {
    if (pack.book !== 'tanyuan') err('qili', 'qili 只给《命理探原》用')
    for (const e of checkQili(pack.qili, book)) err('qili', e)
  }

  return { errors, offsite }
}

// —— 单独跑:查已生成的读法包 ——
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const want = process.argv.slice(2)
  const files = fs.existsSync(STUDY_CACHE) ? fs.readdirSync(STUDY_CACHE).filter((f) => f.endsWith('.study.json')) : []
  const ids = want.length ? want : files.map((f) => f.replace(/\.study\.json$/, ''))
  if (!ids.length) { console.error(`✗ ${path.relative(ROOT, STUDY_CACHE)} 下没有读法包(先跑 node scripts/desk/build-study.mjs)`); process.exit(1) }
  let bad = 0
  const books = makeBookGetter()
  for (const id of ids) {
    const f = path.join(STUDY_CACHE, `${id}.study.json`)
    if (!fs.existsSync(f)) { console.error(`✗ ${id}:没有 ${path.relative(ROOT, f)}`); bad++; continue }
    const book = loadBookPack(id)
    if (!book) { console.error(`✗ ${id}:清单里没有这本书`); bad++; continue }
    const { errors, offsite } = checkStudy(JSON.parse(fs.readFileSync(f, 'utf8')), book, { books })
    for (const e of errors) console.error('✗ ' + e)
    bad += errors.length
    if (offsite.length) console.log(`· ${id}:站外引文 ${offsite.length} 条待人核`)
    if (!errors.length) console.log(`✓ ${id}`)
  }
  process.exit(bad ? 1 : 0)
}
