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

export const TOP_KEYS = ['book', 'v', 'layers', 'marks', 'cards', 'outline', 'xrefs', 'sets', 'speakers', 'recite', 'quiz', 'paths', 'skeleton', 'wenyan', 'gua']
export const LAYER_STYLES = ['flush', 'flush-bold', 'indent', 'rule', 'quiet']
export const OUTLINE_KINDS = ['tree', 'grid', 'matrix', 'list']
export const XREF_KINDS = ['quote', 'echo', 'gloss', 'sequel']
export const SET_KINDS = ['person', 'concept', 'line', 'motif', 'topic', 'pair']
// 字数上限(按字符数,不按字节)。§1 只给了前四条;其余几项是照同类比出来的(见交回说明)。
export const LIMITS = { gist: 30, brief: 60, body: 160, note: 40, intro: 160, layerNote: 160, toc: 60, thesis: 60, label: 12 }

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
  for (const [k, l] of Object.entries(layers)) {
    const w = `layers.${k}`
    need(w, 'name', l.name)
    if (l.style != null && !LAYER_STYLES.includes(l.style)) err(w, `style「${l.style}」不在 ${LAYER_STYLES.join(' / ')} 里`)
    cap(w, 'note', l.note, LIMITS.layerNote)
    cap(w, 'toc', l.toc, LIMITS.toc)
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
      if (m.layer != null && !hasLayer(m.layer)) err(w, `layer「${m.layer}」没定义`)
      if (m.card != null && !hasCard(m.card)) err(w, `card「${m.card}」没定义`)
      if (m.speaker != null && !hasSpeaker(m.speaker)) err(w, `speaker「${m.speaker}」没定义`)
      if (m.set != null && !hasSet(m.set)) err(w, `set「${m.set}」没定义`)
      cap(w, 'gist', m.gist, LIMITS.gist)
      cap(w, 'label', m.label, LIMITS.label)
      for (const o of [m.open ?? []].flat()) opens.push({ ch, seg, t: 0, key: o, w })
      for (const c of [m.close ?? []].flat()) opens.push({ ch, seg, t: 1, key: c, w })
    }
  }
  // 同一段里先开后关(一段成节);全书一个栈:关的必须是最近开的那个,否则就是交叉
  opens.sort((a, b) => a.ch - b.ch || a.seg - b.seg || a.t - b.t)
  const stack = []
  const seen = new Set()
  for (const e of opens) {
    if (e.t === 0) {
      if (seen.has(e.key)) err(e.w, `节「${e.key}」开了两次`)
      seen.add(e.key); stack.push(e)
    } else if (!stack.length || stack.at(-1).key !== e.key) {
      const inner = stack.at(-1)
      err(e.w, stack.some((s) => s.key === e.key) ? `关「${e.key}」时「${inner.key}」(${inner.w})还没关——交叉了` : `关「${e.key}」前没有开`)
      const i = stack.findIndex((s) => s.key === e.key)
      if (i >= 0) stack.splice(i, 1)
    } else stack.pop()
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
  }

  // —— C 结构目录 ——
  const o = pack.outline
  if (o) {
    if (!OUTLINE_KINDS.includes(o.kind)) err('outline', `kind「${o.kind}」不在 ${OUTLINE_KINDS.join(' / ')} 里`)
    const ranged = o.kind === 'tree' || o.kind === 'grid'
    const walk = (nodes, where, parent) => {
      let prev = null
      for (const [i, n] of (nodes || []).entries()) {
        const w = `${where}[${i}]${n.title ? `「${n.title}」` : ''}`
        need(w, 'title', n.title)
        cap(w, 'note', n.note, LIMITS.note)
        if (n.card != null && !hasCard(n.card)) err(w, `card「${n.card}」没定义`)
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
    for (const [j, it] of (r.items || []).entries()) loc(`${w}.items[${j}]`, it)
  }
  for (const [i, q] of (pack.quiz || []).entries()) {
    const w = `quiz[${i}]`
    need(w, 'kind', q.kind)
    if (q.set != null && !hasSet(q.set)) err(w, `set「${q.set}」没定义`)
    if (q.recite != null && !(pack.recite || []).some((r) => r.title === q.recite)) err(w, `recite「${q.recite}」没有这一组`)
    for (const [j, it] of (q.items || []).entries()) loc(`${w}.items[${j}]`, it)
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
    if (p.layer == null && p.speaker == null && p.set == null && !(p.items || []).length) err(w, '没说走哪些段(layer / speaker / set / items 至少一样)')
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
    let prevTo = -1
    for (const [i, st] of (sk.steps || []).entries()) {
      const sw = `${w}.steps[${i}]${st.title ? `「${st.title}」` : ''}`
      need(sw, 'title', st.title)
      cap(sw, 'gist', st.gist, LIMITS.gist)
      // 步的 from / to 是本章段下标:依次往后、不重叠(中间可以空出不归任何一步的段)
      if (!Number.isInteger(st.from) || !Number.isInteger(st.to) || st.from > st.to || st.from < 0 || st.to >= segs.length) err(sw, `段范围 ${st.from}–${st.to} 不对(本章 ${segs.length} 段)`)
      else if (st.from <= prevTo) err(sw, `与前一步重叠(前一步到第 ${prevTo} 段)`)
      else prevTo = st.to
      for (const [j, it] of (st.items || []).entries()) {
        const iw = `${sw}.items[${j}]`
        need(iw, 'k', it.k)
        if (it.at) { if (it.at.ch !== ch) err(iw, `落点不在本章(第 ${it.at.ch} 章)`); loc(iw, it.at, { needSeg: true }) }
        else err(iw, '缺落点 at')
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
