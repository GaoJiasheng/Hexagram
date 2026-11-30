#!/usr/bin/env node
// 观象 · 书桌 —— 读法包 v1 的闸(docs/desk-reading-spec.md §1 末「闸」)。
//   node scripts/desk/check-desk-study.mjs [id…]      查 scripts/.cache/desk-study/ 下已生成的读法包(不给 id 就全查)
//   build-study.mjs 生成时也逐本调 checkStudy(),不过闸不落盘。
// 落点 {ch, seg?, k?}:ch 是内容包 chapters[].no(1 起),seg 是 segs 下标(0 起),k 须是该段原文 segs[].o 的精确子串。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const PACKS = path.join(ROOT, 'public/desk/v1')
export const STUDY_CACHE = path.join(ROOT, 'scripts/.cache/desk-study')

export const TOP_KEYS = ['book', 'v', 'layers', 'marks', 'cards', 'outline', 'indexes', 'xrefs', 'sets', 'speakers', 'recite', 'quiz', 'paths', 'parallel', 'skeleton', 'wenyan', 'gua']
export const LAYER_STYLES = ['flush', 'flush-bold', 'indent', 'rule', 'quiet']
export const OUTLINE_KINDS = ['tree', 'grid', 'matrix', 'list']
export const XREF_KINDS = ['quote', 'echo', 'gloss', 'sequel']
export const SET_KINDS = ['person', 'concept', 'line', 'motif', 'topic', 'pair']
export const PATH_RULES = ['story', 'monologue', 'dialogue']
export const QUIZ_KINDS = ['next-line', 'who-said', 'list-recall', 'chengyu-source', 'gua-name']
export const QUIZ_KEYS = ['kind', 'title', 'recite']
// 字数上限(按字符数,不按字节)。§1 只给了前四条;其余几项是照同类比出来的(见交回说明)。
export const LIMITS = { gist: 30, brief: 60, body: 160, note: 40, intro: 160, layerNote: 160, toc: 60, thesis: 60, label: 12, quizTitle: 16 }

const len = (s) => [...String(s ?? '')].length

/** 内容包 → 查落点用的索引:章号 → 段原文数组。 */
export function indexBook(pack) {
  const ch = new Map()
  for (const c of pack.chapters || []) ch.set(c.no, (c.segs || []).map((s) => (typeof s.o === 'string' ? s.o : '')))
  return ch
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
export function clauses(s) {
  const out = []
  let cur = '', cut = false
  for (const ch of String(s)) {
    if (cut && !CLOSERS.has(ch)) { if (cur) out.push(cur); cur = ''; cut = false }
    cur += ch
    if (STOPS.has(ch)) cut = true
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
      if (!Object.keys(pack.speakers || {}).length) return '没有说话人(speakers)'
      const who = new Set()
      let n = 0
      for (const segs of Object.values(pack.marks || {})) for (const m of Object.values(segs || {})) {
        const ws = new Set((m.says || []).map((s) => s.who))
        if (ws.size === 1) { n++; const w = [...ws][0]; if (pack.speakers[w]?.name) who.add(pack.speakers[w].name) }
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
      for (const c of Object.values(pack.cards || {})) if ((c.chengyu || []).length && c.name) { names.add(c.name); n += c.chengyu.length }
      if (!n) return '说明卡里没有成语(cards[].chengyu)'
      return names.size >= 4 ? null : `带成语的故事只有 ${names.size} 则,凑不齐四个选项`
    }
    case 'gua-name': {
      const n = (book.chapters || []).filter((c) => /^[01]{6}$/.test(c.gua?.binary || '')).length
      return n >= 4 ? null : `书里带卦画的章只有 ${n} 个`
    }
    default: return `不认识的题型「${q.kind}」`
  }
}

/**
 * 查一份读法包。pack:读法包;book:内容包(有 chapters[].no / segs[].o)。
 * 返回 { errors: [...], offsite: [...] }——offsite 是没有落点的卡片引文,不算错,列出来给人核。
 */
export function checkStudy(pack, book) {
  const id = pack?.book || '?'
  const errors = []
  const offsite = []
  const err = (where, msg) => errors.push(`${id} · ${where}:${msg}`)
  const chs = indexBook(book)
  const fmtLoc = (l) => (l ? `{ch:${l.ch}${l.seg != null ? `,seg:${l.seg}` : ''}${l.k != null ? `,k:「${l.k}」` : ''}}` : '{}')

  // 落点:返回该段原文(只到章则返回整章拼起来),不成立返回 null 并记错
  const loc = (where, l, { needSeg = false } = {}) => {
    if (!l || typeof l !== 'object' || !Number.isInteger(l.ch)) { err(where, `落点 ${JSON.stringify(l)} 缺章号 ch`); return null }
    const segs = chs.get(l.ch)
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
  const o = pack.outline
  if (o) {
    if (!OUTLINE_KINDS.includes(o.kind)) err('outline', `kind「${o.kind}」不在 ${OUTLINE_KINDS.join(' / ')} 里`)
    cap('outline', 'note', o.note, LIMITS.note)
    for (const f of Object.keys(o)) if (!['kind', 'title', 'note', 'nodes', 'rows', 'cols', 'cells'].includes(f)) err('outline', `不认识的键「${f}」(第二目录写在顶层 indexes)`)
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
        if (n.at) loc(`${w}.at`, n.at)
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
    walk(o.nodes, 'outline.nodes', null)
    if (o.kind === 'matrix') {
      const keyOf = (x) => (typeof x === 'string' ? x : x?.key)
      const rows = new Set((o.rows || []).map(keyOf))
      const cols = new Set((o.cols || []).map(keyOf))
      if (!rows.size || !cols.size) err('outline', 'matrix 须有 rows 与 cols')
      for (const [ck, cell] of Object.entries(o.cells || {})) {
        const w = `outline.cells「${ck}」`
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
    loc(`${w}.from`, x.from, { needSeg: true })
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
    for (const [i, it] of s.items.entries()) {
      const iw = `${w}.items[${i}]`
      const t = loc(iw, it.at, { needSeg: true })
      cap(iw, 'note', it.note, LIMITS.note)
      if (it.story != null && !seen.has(it.story)) err(iw, `story「${it.story}」不是 marks 里开过的节`)
      if (t != null && s.kind === 'person' && !names.some((n) => t.includes(n))) err(iw, `人名「${names.join(' / ')}」不在该段原文里`)
    }
  }

  // —— F 说话人 ——
  for (const [k, sp] of Object.entries(speakers)) {
    const w = `speakers.${k}`
    need(w, 'name', sp.name)
    if (sp.set != null && !hasSet(sp.set)) err(w, `set「${sp.set}」没定义`)
    if (sp.card != null && !hasCard(sp.card)) err(w, `card「${sp.card}」没定义`)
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
    for (const k of Object.keys(q)) if (!QUIZ_KEYS.includes(k)) err(w, `不认识的键「${k}」(只认 ${QUIZ_KEYS.join(' / ')})`)
    need(w, 'title', q.title)
    cap(w, 'title', q.title, LIMITS.quizTitle)
    if (!QUIZ_KINDS.includes(q.kind)) { err(w, `kind「${q.kind ?? ''}」不在 ${QUIZ_KINDS.join(' / ')} 里`); continue }
    if (quizKinds.has(q.kind + '|' + (q.recite ?? ''))) err(w, '同一种题点名了两次')
    quizKinds.add(q.kind + '|' + (q.recite ?? ''))
    if (q.recite != null && q.kind !== 'next-line') err(w, 'recite 只给「接下句」(next-line)用')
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
        for (const [j, it] of ls.items.entries()) {
          const iw = `${lw}.items[${j}]`
          need(iw, 'k', it.k)
          if (!it.at) { err(iw, '缺落点 at'); continue }
          if (it.at.ch !== ch) err(iw, `落点不在本章(第 ${it.at.ch} 章)`)
          const t = loc(iw, it.at, { needSeg: true })
          if (t != null && it.k && !t.includes(it.k)) err(iw, `名目「${it.k}」不是该段原文的子串`)
        }
      }
    }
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
  for (const id of ids) {
    const f = path.join(STUDY_CACHE, `${id}.study.json`)
    if (!fs.existsSync(f)) { console.error(`✗ ${id}:没有 ${path.relative(ROOT, f)}`); bad++; continue }
    const book = loadBookPack(id)
    if (!book) { console.error(`✗ ${id}:清单里没有这本书`); bad++; continue }
    const { errors, offsite } = checkStudy(JSON.parse(fs.readFileSync(f, 'utf8')), book)
    for (const e of errors) console.error('✗ ' + e)
    bad += errors.length
    if (offsite.length) console.log(`· ${id}:站外引文 ${offsite.length} 条待人核`)
    if (!errors.length) console.log(`✓ ${id}`)
  }
  process.exit(bad ? 1 : 0)
}
