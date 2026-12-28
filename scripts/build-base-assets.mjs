#!/usr/bin/env node
// 组包(概念卡 / 典故 / 入门十课)→ 网站分片(docs/desk-reading-spec.md §7)。
//   node scripts/build-base-assets.mjs           读真源、解坐标、逐条回查,写 public/content/base/
//   node scripts/build-base-assets.mjs --check   只解析与回查,不落盘
//
// 真源 scripts/authored/desk-base/<组>.json,经 scripts/desk/build-base.mjs 的同一套合并(loadSources + resolveBases:
// 一书多组时典故并进概念组,id 加来源组前缀)。组包里的落点是书桌坐标 {book, ch, seg, k}:
//   · book = 书桌书 id(scripts/desk/books.mjs),ch = 书桌章号(一本书桌书可由几个站内 slug 拼成,如庄子;周易 = 64 卦 + 十翼五种)
//   · seg = 书桌段下标:周易的卦按 hexParts 的部位次序(→ 部位键 judgment / tuan / daxiang / l1… / x1… / use / xuse / w0…),
//     十翼五种按非空段次序;其余书 = 站内 paragraphs 下标(书桌不滤空段)
// 解成站内 {corpus, slug, ch, seg},**逐条回查**:章在、段在、k 是该段原文精确子串;不中即失败并列出是哪一条。
// 卡里的字一个不动,只换坐标、补 href / 题名,无 k 的落点(命例、十课的原文步)附上站内这一段原文。
//
// 产出(文件名带内容哈希,由 index.json 指路;PWA 对 /content/ 是 StaleWhileRevalidate,固定文件名会新旧错配):
//   base/index.json                    { v, groups:{组:{kind, site, path?, title?, n, na, names?, c:[文件], a:[文件], k?, kp?, kt?, kn?}},
//                                         books:{"corpus/slug":{g, t, c?, a?, u?, d?, nd?}} }
//                                       k / kp / kt / kn:这一组的带读(组包有 course 才有):文件、页路径、题名、课数
//   base/<组>.names.<哈希>.json         概念卡目录 { g, cards:[[id, name, aliases, tier, brief]] }(卡页列表 + 阅读页认词)
//   base/<组>.c<片>.<哈希>.json         概念卡全文 { g, cards:{id: 卡} }(按 chunkOf(id, 片数) 分片)
//   base/<组>.a<片>.<哈希>.json         典故卡全文 { g, items:{id: 典故} }(同上)
//   base/<corpus>.<slug>.uses.<哈希>.json  一本书的典故用处轻索引 { b, g, at:{章:{段:[[k, id]]}}, list:[[id, name, from, n]] }
//   base/<组>.course.<哈希>.json         一组的带读 { g, path, title, lessons }
//   base/<corpus>.<slug>.needs.<哈希>.json 一本书的章首前置条 { b, g, ch:{站内章号:[概念 id…]} }(§7.2;只出有前置条的章)
// 一书多组:典故组的书若全归了概念组(books 为空),它的典故已整条并进概念组,这里只回查、不另出分片(没有页会取它)。
// 一站几个概念组时,各组名字 / 别称在同站的重名列进 res.collisions(只报不拦:气泡只认书所归的那一组,卡页各组各筛)。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { loadSources, resolveBases, deriveNeeds } from './desk/build-base.mjs'
import { curatedNeeds } from './desk/mingli-learn.mjs'
import { DESK_BOOKS } from './desk/books.mjs'
import { loadBook, textsOf, YIJING_TEXTS } from './lib/xiangzhu.mjs'
import { CONCEPT_GROUPS, ALLUSION_GROUPS, cardsPath, coursePath, courseTitle, hubPath, conceptSites, conceptGroupsOfSite, dianguPath, chunkOf } from '../src/features/base/baseSites.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const OUT = path.join(ROOT, 'public/content/base')
const CHUNK_BYTES = 90 * 1024

// ── 书桌书 → 各章的站内坐标 ─────────────────────────────────────────
const deskCache = new Map()
/** 书桌书 id → [{ no(书桌章号), corpus, slug, ch }](与 build-desk-packs.mjs 的章序一致)。没有这本书返回 null。 */
export function deskChapters(id) {
  if (deskCache.has(id)) return deskCache.get(id)
  const spec = DESK_BOOKS.find((b) => b.id === id)
  let out = null
  if (spec) {
    out = []
    const sources = spec.build === 'yijing'
      ? [['yijing', 'hexagrams'], ...YIJING_TEXTS.map((s) => ['yijing', s])]
      : spec.sources
    for (const [corpus, slug] of sources) {
      const b = loadBook(corpus, slug)
      if (!b) continue
      for (const c of b.chapters) out.push({ no: out.length + 1, corpus, slug, ch: c.no })
    }
  }
  deskCache.set(id, out)
  return out
}

const metaCache = new Map()
const metaOf = (corpus, slug) => {
  const key = `${corpus}/${slug}`
  if (!metaCache.has(key)) metaCache.set(key, corpus === 'yijing' ? null : (textsOf(corpus).find((t) => t.slug === slug) || null))
  return metaCache.get(key)
}

/** 站内书名(题名里用)。 */
export function bookTitle(corpus, slug) {
  if (corpus === 'yijing') return slug === 'hexagrams' ? '周易' : loadBook(corpus, slug)?.title || slug
  return metaOf(corpus, slug)?.title || loadBook(corpus, slug)?.title || slug
}

/** 站内一章的地址(不带查询):与 build-content-assets 的 chapterHref 同规则。 */
export function chapterPath(corpus, slug, ch) {
  if (corpus === 'yijing') return slug === 'hexagrams' ? `/hexagram/${ch}` : `/classics/${slug}/${ch}`
  const meta = metaOf(corpus, slug)
  if (meta?.singlePage) return `/${corpus}/${slug}`
  return `/${corpus}/${slug}/${ch}`
}

/** 一处在页面上的锚(元素 id):读经页 #p<段号>(单页长经 #seg-<章>-<段>),卦页按部位(MarkableBlock 的 id)。 */
export function spotAnchor(corpus, slug, ch, seg) {
  if (corpus === 'yijing' && slug === 'hexagrams') {
    const k = String(seg)
    if (k === 'judgment' || k === 'tuan') return k
    if (k === 'daxiang') return 'xiang'
    if (k === 'use') return 'use'
    if (k === 'xuse') return 'use-xiaoxiang'
    let m = /^l(\d)$/.exec(k); if (m) return `line${m[1]}`
    m = /^x(\d)$/.exec(k); if (m) return `line${m[1]}-xiaoxiang`
    m = /^w(\d+)$/.exec(k); if (m) return `wenyan${m[1]}`
    return ''
  }
  const meta = corpus === 'yijing' ? null : metaOf(corpus, slug)
  return meta?.singlePage ? `seg-${ch}-${seg}` : `p${Number(seg) + 1}`
}

/** 站内一处的链接:?seg= 让长章落到那一屏,?hl= 交给 searchFlash 在 #锚 那一段里找到引句并闪。 */
export function spotHref(corpus, slug, ch, seg, k) {
  const q = new URLSearchParams()
  q.set('seg', String(seg))
  if (k) q.set('hl', k)
  const a = spotAnchor(corpus, slug, ch, seg)
  return `${chapterPath(corpus, slug, ch)}?${q.toString()}${a ? `#${a}` : ''}`
}

/**
 * 书桌落点 → 站内位置。返回 { ok, spot?, why? }:
 *   spot = { b:"corpus/slug", corpus, slug, ch, seg, k?, h(href), t(题名), o(该段原文) }
 */
export function resolveAt(at) {
  if (!at || typeof at !== 'object') return { ok: false, why: '落点不是对象' }
  const chs = deskChapters(at.book)
  if (!chs) return { ok: false, why: `书桌没有书「${at.book}」` }
  const dc = chs[at.ch - 1]
  if (!Number.isInteger(at.ch) || !dc) return { ok: false, why: `《${at.book}》没有第 ${at.ch} 章(共 ${chs.length} 章)` }
  const { corpus, slug, ch } = dc
  const book = loadBook(corpus, slug)
  const chap = book.chapters.find((c) => c.no === ch)
  if (!chap) return { ok: false, why: `${corpus}/${slug} 没有第 ${ch} 章` }
  if (!Number.isInteger(at.seg) || at.seg < 0) return { ok: false, why: `段号「${at.seg}」不合法` }
  // 周易(卦 + 十翼):书桌段 = 非空段的次序;其余书:书桌段 = 站内段下标
  const s = at.book === 'yijing' ? chap.segs[at.seg] : chap.segs.find((x) => x.seg === at.seg)
  if (!s) return { ok: false, why: `${corpus}/${slug} 第 ${ch} 章没有第 ${at.seg} 段(书桌坐标)` }
  if (at.k != null && (typeof at.k !== 'string' || !at.k || !s.o.includes(at.k))) return { ok: false, why: `「${at.k}」不是 ${corpus}/${slug} 第 ${ch} 章 ${s.seg} 段原文的子串` }
  const chapTitle = chap.title || ''
  let t = `《${bookTitle(corpus, slug)}》`
  if (slug === 'hexagrams') t += `· ${chapTitle}${s.label ? ` · ${s.label}` : ''}`
  else if (book.chapters.length > 1 && chapTitle) t += `· ${chapTitle}`
  else if (book.chapters.length > 1) t += `· 第 ${ch} 章`
  // 一章多首 / 多条的书:再带上这一首的诗题(诗经《既醉》)或这一条的条名(传习录 pieces)
  const sub = subTitleOf(corpus, slug, ch, chap, s.seg)
  if (sub) t += ` · ${sub}`
  // 诗题段(poemTitles 的书里独立成段的《X》)在读经页上升格成「诗头」,没有 #p<段号> 那个锚,只有 #seg-<章>-<段>
  let h = spotHref(corpus, slug, ch, s.seg, at.k)
  const meta = corpus === 'yijing' ? null : metaOf(corpus, slug)
  if (meta?.poemTitles && /^《[^》]+》$/.test(String(s.o).trim())) h = h.replace(/#p\d+$/, `#seg-${ch}-${s.seg}`)
  return {
    ok: true,
    spot: { b: `${corpus}/${slug}`, corpus, slug, ch, seg: s.seg, ...(at.k ? { k: at.k } : {}), h, t, o: s.o },
  }
}

/** 诗题(texts.json poemTitles:独立成段的《X》)或条名(pieces 区间)。 */
function subTitleOf(corpus, slug, ch, chap, seg) {
  const meta = corpus === 'yijing' ? null : metaOf(corpus, slug)
  if (!meta) return ''
  if (meta.poemTitles && typeof seg === 'number') {
    for (let i = seg; i >= 0; i--) {
      const x = chap.segs.find((y) => y.seg === i)
      const m = x && /^《([^》]+)》$/.exec(x.o.trim())
      if (m) return i === seg ? '' : m[1]
    }
  }
  const pc = (meta.pieces || []).find((p) => p.ch === ch && seg >= p.from && seg < p.to)
  return pc?.title || ''
}

// ── 组装 ───────────────────────────────────────────────────────────
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10)

/** 落点 → 卡里存的样子:{h, t, k?} 或(无 k 时){h, t, x: 原文} */
function refOf(spot, withText) {
  const r = { h: spot.h, t: spot.t }
  if (spot.k) r.k = spot.k
  if (withText || !spot.k) r.x = spot.o
  return r
}

/**
 * 读真源、解坐标、回查,组出全部分片的内容(不落盘)。
 * 返回 { errors, groups, books, files:[{name, json}], stats, collisions:[{site, word, groups:[组…]}] }。
 */
export function collectBase() {
  const errors = []
  const sources = loadSources()
  const { packs, owner } = resolveBases(sources)
  const R = (where, at) => {
    const r = resolveAt(at)
    if (!r.ok) { errors.push(`${where}:${r.why} —— ${JSON.stringify(at)}`); return null }
    return r.spot
  }
  const files = []
  const emit = (name, data) => { const json = JSON.stringify(data); const file = name.replace('{h}', hash(json)); files.push({ name: file, json }); return file }
  const groups = {}
  const books = {}
  const stats = { concepts: 0, allusions: 0, refs: 0, uses: 0, usesOutside: 0, needs: 0 }
  const bookEntry = (b, g) => {
    if (!books[b]) { const [corpus, slug] = b.split('/'); books[b] = { g, t: bookTitle(corpus, slug) } }
    return books[b]
  }
  // 书桌书 → 站内书(组包 books 指的是书桌书;周易一本 = 站内六个 slug)
  const siteBooksOf = (deskId) => [...new Set((deskChapters(deskId) || []).map((c) => `${c.corpus}/${c.slug}`))]

  for (const [g, pack] of Object.entries(packs)) {
    const isConcept = !!CONCEPT_GROUPS[g]
    if (!isConcept && !ALLUSION_GROUPS[g]) { errors.push(`组「${g}」不在 src/features/base/baseSites.js 的组 → 站表里`); continue }
    if (isConcept !== !!Object.keys(pack.concepts || {}).length) { errors.push(`组「${g}」在 baseSites.js 里是${isConcept ? '概念组' : '典故组'},真源${isConcept ? '却没有' : '却有'} concepts`); continue }
    const site = isConcept ? CONCEPT_GROUPS[g].site : ALLUSION_GROUPS[g].site
    const G = { kind: isConcept ? 'concept' : 'allusion', site, n: 0, na: 0 }
    if (isConcept) { G.path = cardsPath(g); G.title = CONCEPT_GROUPS[g].title }
    groups[g] = G
    const myDesk = new Set(pack.books || [])
    const mySite = new Set([...myDesk].flatMap(siteBooksOf))
    for (const b of mySite) { const e = bookEntry(b, g); if (isConcept) e.c = 1 }

    // —— 概念卡
    const concepts = pack.concepts || {}
    const ids = Object.keys(concepts)
    if (ids.length) {
      const usedBy = {}
      for (const id of ids) for (const n of concepts[id].needs || []) (usedBy[n] ||= []).push(id)
      const cards = {}
      for (const id of ids) {
        const c = concepts[id]
        const w = `${g} 概念「${c.name}」(${id})`
        const card = { id, name: c.name, tier: c.tier }
        if (c.aliases?.length) card.aliases = c.aliases
        card.brief = c.brief
        if (c.body?.length) card.body = c.body
        const needs = (c.needs || []).filter((n) => { if (!concepts[n]) errors.push(`${w}:前置「${n}」不在本组`); return concepts[n] })
        if (needs.length) card.needs = needs
        if (usedBy[id]?.length) card.usedBy = usedBy[id]
        const rules = (c.rules || []).map((r, i) => { const s = R(`${w} rules[${i}]`, r.at); stats.refs++; return s && { note: r.note, at: refOf(s) } }).filter(Boolean)
        if (rules.length) card.rules = rules
        if (c.eg) { const s = R(`${w} eg`, c.eg.at); stats.refs++; if (s) card.eg = { note: c.eg.note, at: refOf(s) } }
        const cites = (c.cites || []).map((r, i) => { const s = R(`${w} cites[${i}]`, r.at); stats.refs++; return s && { note: r.note, at: refOf(s) } }).filter(Boolean)
        if (cites.length) card.cites = cites
        const schools = (c.schools || []).map((r, i) => {
          const o = { name: r.name, note: r.note }
          if (r.at) { const s = R(`${w} schools[${i}]`, r.at); stats.refs++; if (!s) return null; o.at = refOf(s) }
          return o
        }).filter(Boolean)
        if (schools.length) card.schools = schools
        if (c.origin) {
          const o = { text: c.origin.text }
          if (c.origin.quotes?.length) o.quotes = c.origin.quotes
          if (c.origin.at) { const s = R(`${w} origin`, c.origin.at); stats.refs++; if (s) o.at = refOf(s) }
          card.origin = o
        }
        cards[id] = card
      }
      // 目录:底座在前,其余照真源次序
      const order = [...ids.filter((id) => concepts[id].tier === 'basic'), ...ids.filter((id) => concepts[id].tier !== 'basic')]
      G.names = emit(`${g}.names.{h}.json`, { g, cards: order.map((id) => [id, concepts[id].name, concepts[id].aliases || [], concepts[id].tier, concepts[id].brief]) })
      G.c = chunked(g, 'c', cards, emit, (part) => ({ g, cards: part }))
      G.n = ids.length
      stats.concepts += ids.length

      // —— 章首前置条(§7.2):这一章正文里出现了哪些概念(名字 / 别称两字以上),按前置图由浅到深取至多六个。
      //    同书桌 build-base 的 deriveNeeds 一套算法,只是书桌章号换成站内章号;周易卦页不走通用阅读器,不出。
      for (const deskId of myDesk) {
        const dcs = deskChapters(deskId)
        if (!dcs) continue
        const chapters = dcs.map((dc) => ({ no: dc.no, segs: loadBook(dc.corpus, dc.slug)?.chapters.find((c) => c.no === dc.ch)?.segs || [] }))
        const per = deriveNeeds({ chapters }, concepts)
        const bySite = {}
        for (const dc of dcs) {
          if (dc.corpus === 'yijing' && dc.slug === 'hexagrams') continue
          const list = g === 'mingli' ? curatedNeeds(deskId, dc.no, concepts) || (per[dc.no] || []).slice(0, 3) : per[dc.no] || []
          if (list.length) (bySite[`${dc.corpus}/${dc.slug}`] ||= {})[dc.ch] = list
        }
        for (const [b, ch] of Object.entries(bySite)) {
          const [corpus, slug] = b.split('/')
          bookEntry(b, g).nd = emit(`${corpus}.${slug}.needs.{h}.json`, { b, g, ch })
          stats.needs += Object.keys(ch).length
        }
      }
    }

    // —— 典故
    const allusions = pack.allusions || {}
    const aids = Object.keys(allusions)
    if (aids.length) {
      const items = {}
      const perBook = {}   // 站内书 → { at:{章:{段:[[k,id]]}}, count:{id:n} }
      for (const id of aids) {
        const a = allusions[id]
        const w = `${g} 典故「${a.name}」(${id})`
        const item = { id, name: a.name, from: a.from }
        if (a.at) { const s = R(`${w} at`, a.at); stats.refs++; if (s) item.at = refOf(s) }
        if (a.story?.length) item.story = a.story
        const uses = []
        for (const [i, u] of (a.uses || []).entries()) {
          const s = R(`${w} uses[${i}]`, u)
          stats.uses++
          if (!s) continue
          uses.push({ b: s.b, c: s.ch, s: s.seg, h: s.h, t: s.t, k: s.k })
          // 轻索引只收落在本组书上的用处(别组的书由别组管;近思录归理学组)
          if (!mySite.has(s.b)) { stats.usesOutside++; continue }
          const P = (perBook[s.b] ||= { at: {}, count: {} })
          const segs = (P.at[s.ch] ||= {})
          ;(segs[s.seg] ||= []).push([s.k, id])
          P.count[id] = (P.count[id] || 0) + 1
        }
        item.uses = uses
        items[id] = item
      }
      // 书全归了概念组的典故组:典故已整条并进概念组(resolveBases),这份没有页会取,只回查不出分片
      if (mySite.size) {
        G.a = chunked(g, 'a', items, emit, (part) => ({ g, items: part }))
        G.na = aids.length
      }
      stats.allusions += aids.length
      for (const [b, P] of Object.entries(perBook)) {
        const [corpus, slug] = b.split('/')
        const list = Object.keys(P.count).map((id) => [id, allusions[id].name, allusions[id].from, P.count[id]])
        const e = bookEntry(b, g)
        e.a = list.length
        e.u = emit(`${corpus}.${slug}.uses.{h}.json`, { b, g, at: P.at, list })
        e.d = dianguPath(corpus, slug)
      }
    }
  }
  // 一书多组的归属与 build-base 一致(owner 里的书归概念组);核一遍站内书的 g 没有被典故组覆盖
  for (const [deskId, g] of owner) for (const b of siteBooksOf(deskId)) if (books[b] && books[b].g !== g) errors.push(`书 ${b}:归属应为概念组「${g}」,实为「${books[b].g}」`)

  // —— 带读十课(组包有 course 的概念组各一份)
  for (const [g, pack] of Object.entries(packs)) {
    if (!CONCEPT_GROUPS[g] || !groups[g] || !pack.course?.length) continue
    const lessons = pack.course.map((l, li) => ({
      title: l.title,
      ...(l.note ? { note: l.note } : {}),
      steps: l.steps.map((st, si) => {
        if (st.concept) {
          const c = pack.concepts?.[st.concept]
          if (!c) { errors.push(`${g} 十课 第 ${li + 1} 课第 ${si + 1} 步:概念「${st.concept}」不在本组`); return null }
          return { c: st.concept, name: c.name, brief: c.brief }
        }
        const s = R(`${g} 十课 第 ${li + 1} 课第 ${si + 1} 步`, st.at)
        return s && { at: refOf(s, true) }
      }).filter(Boolean),
    }))
    const G = groups[g]
    G.kp = coursePath(g)
    G.kt = courseTitle(g, lessons.length)
    G.kn = lessons.length
    G.k = emit(`${g}.course.{h}.json`, { g, path: G.kp, title: G.kt, lessons })
  }

  // —— 同站几个概念组:名字 / 别称、卡 id 的重名(只报不拦,取舍见文件头)
  const collisions = []
  const groupsOnSite = new Map()   // 站 → 概念组(卡页所在的站,加上书在这一站的组)
  for (const g of Object.keys(groups)) if (groups[g].kind === 'concept') {
    const sites = new Set([groups[g].site, ...Object.entries(books).filter(([, e]) => e.g === g).map(([b]) => b.split('/')[0])])
    for (const s of sites) groupsOnSite.set(s, [...(groupsOnSite.get(s) || []), g])
  }
  for (const [site, gs] of groupsOnSite) {
    if (gs.length < 2) continue
    const owners = new Map()
    for (const g of gs) for (const [id, c] of Object.entries(packs[g].concepts || {})) {
      for (const w of new Set([c.name, ...(c.aliases || [])])) owners.set(w, [...(owners.get(w) || []), g])
      owners.set(`#${id}`, [...(owners.get(`#${id}`) || []), g])
    }
    for (const [word, gg] of owners) if (new Set(gg).size > 1) collisions.push({ site, word, groups: [...new Set(gg)] })
  }
  return { errors, groups, books, files, stats, collisions }

  function chunked(g, tag, all, emitFn, wrap) {
    const total = Buffer.byteLength(JSON.stringify(all))
    const n = Math.max(1, Math.ceil(total / CHUNK_BYTES))
    const parts = Array.from({ length: n }, () => ({}))
    for (const [id, v] of Object.entries(all)) parts[chunkOf(id, n)][id] = v
    return parts.map((p, i) => emitFn(`${g}.${tag}${i}.{h}.json`, wrap(p)))
  }
}

/** 给 build-content-assets(og 索引 / sitemap)与 check-links 用:新页清单。 */
export function basePages(res = collectBase()) {
  const pages = []
  for (const [g, G] of Object.entries(res.groups)) {
    if (G.kind === 'concept' && G.n) pages.push({ type: 'cards', group: g, site: G.site, href: G.path, title: G.title, n: G.n })
  }
  for (const [b, e] of Object.entries(res.books)) {
    if (!e.d) continue
    const [corpus, slug] = b.split('/')
    pages.push({ type: 'diangu', group: e.g, site: corpus, corpus, slug, href: e.d, title: `《${e.t}》用到的典故`, n: e.a })
  }
  for (const [g, G] of Object.entries(res.groups)) {
    if (G.k) pages.push({ type: 'course', group: g, site: G.site, href: G.kp, title: G.kt, n: G.kn })
  }
  // 一站几个概念组的汇总页(`/<站>/cards`;`/<站>/course` 同一页,不另登记)
  for (const site of conceptSites()) {
    const href = hubPath(site)
    const gs = conceptGroupsOfSite(site).filter((g) => res.groups[g]?.n)
    if (href && gs.length) pages.push({ type: 'hub', site, href, title: '概念卡', groups: gs, n: gs.reduce((s, g) => s + res.groups[g].n, 0) })
  }
  return pages
}

export function writeBase(res) {
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  for (const f of res.files) fs.writeFileSync(path.join(OUT, f.name), f.json)
  const index = { v: 1, groups: res.groups, books: res.books }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index))
  return index
}

// —— 命令行 ——
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = collectBase()
  if (res.errors.length) {
    for (const e of res.errors) console.error('✗ ' + e)
    console.error(`✗ 组包回查 ${res.errors.length} 处不中,不落盘`)
    process.exit(1)
  }
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`
  if (!process.argv.includes('--check')) {
    const index = writeBase(res)
    const sizeOf = (f) => Buffer.byteLength(res.files.find((x) => x.name === f).json)
    console.log(`base assets: index.json ${kb(Buffer.byteLength(JSON.stringify(index)))}`)
    for (const [g, G] of Object.entries(res.groups)) {
      const bits = []
      if (G.names) bits.push(`目录 ${kb(sizeOf(G.names))}`)
      if (G.c) bits.push(`概念 ${G.n} 张 / ${G.c.length} 片 ${G.c.map((f) => kb(sizeOf(f))).join(' ')}`)
      if (G.a) bits.push(`典故 ${G.na} 条 / ${G.a.length} 片 ${G.a.map((f) => kb(sizeOf(f))).join(' ')}`)
      if (G.k) bits.push(`${G.kt} ${G.kp} ${kb(sizeOf(G.k))}`)
      if (!bits.length) bits.push('书都归了概念组,典故已并进去,不出分片')
      console.log(`  ${g} → ${G.site}${G.path ? ` ${G.path}` : ''}:${bits.join(' · ')}`)
    }
    const uses = Object.entries(res.books).filter(([, e]) => e.u).map(([b, e]) => [b, sizeOf(e.u)]).sort((a, b) => b[1] - a[1])
    console.log(`  典故轻索引 ${uses.length} 本:最大 ${uses.slice(0, 4).map(([b, n]) => `${b} ${kb(n)}`).join(' · ')}`)
  }
  if (res.collisions.length) {
    const bySite = {}
    for (const c of res.collisions) (bySite[c.site] ||= []).push(c)
    console.log(`  同站几个概念组的重名 ${res.collisions.length} 处(气泡只认书所归的组、卡页各组各筛,不相干;汇总页的老链接 ?c= 按 baseSites 次序取第一组):`)
    for (const [site, cs] of Object.entries(bySite)) console.log(`    ${site}:${cs.length} 处,如 ${cs.slice(0, 8).map((c) => `${c.word}(${c.groups.join('/')})`).join(' ')}`)
  }
  const s = res.stats
  console.log(`✓ 组包回查全中:概念 ${s.concepts} 张、典故 ${s.allusions} 条、前置条 ${s.needs} 章;落点 ${s.refs} 处 + 用处 ${s.uses} 处(其中落在别组书上的 ${s.usesOutside} 处只留在典故卡里)`)
}
