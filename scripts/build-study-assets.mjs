#!/usr/bin/env node
// 读法包(书桌给 19 本书写的结构 / 第二目录 / 汇读 / 骨架 / 筛读 / 背诵 / 互指 / 叠章 / 辨伪)→ 网站分片(docs/desk-reading-spec.md §7.1)。
//   node scripts/build-study-assets.mjs           读真源、解坐标、逐条回查,写 public/content/study/
//   node scripts/build-study-assets.mjs --check   只解析与回查,不落盘
//
// 真源 scripts/authored/desk-study/<id>.json(人写)+ derived/<id>/*.json(派生、人核过;今只有周易),合并法同
// scripts/desk/build-study.mjs 的 merge(这里只读、不过书桌的闸——那道闸在 build-study 里)。机算的 base / needs / pillars、
// backrefs 这一单不用;parallel、quiz、marks、speakers 网站不显示。**数据里的字一个不动**,只换坐标、排版。
//
// 坐标:读法包的落点 {book?, ch, seg, k?} 是书桌坐标,book 省了就是本书;解法与回查全用单 A 的 resolveAt(build-base-assets.mjs):
// 章在、段在、k 是该段原文的精确子串,不中即失败并列出是哪一条,不落盘。
// 页面要显示原文片段的地方,构建时从站内原文切好放进分片:有 k 用 k;没有 k 取该段原文(≤ 48 字照录,长的取前 40 字加「……」)。
//
// 产出(文件名带内容哈希,由 index.json 指路;PWA 对 /content/ 是 StaleWhileRevalidate,固定文件名会新旧错配):
//   study/index.json              { v, books:{<书桌 id>:{p 页路径, t 书名, f 分片, s:[有的节], dub?}}, site:{"corpus/slug": 书桌 id},
//                                   r:{"corpus/slug":[[首章, 文件]…]} 阅读页读法层(§7.2,见 collectRead) }
//   study/<书桌 id>.<哈希>.json    这本书的读法页全部内容(格式见 collectOne 的 out)
//   study/r.<corpus>.<slug>.<哈希>.json  阅读页读法层,一本站内书按章分成几片(格式见 collectRead 上的注)
// 落点在分片里存成 {h 链接, t 题名, x? 原文片段, o? 1 = 别的书};只到章的 {h, t}。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolveAt, deskChapters, chapterPath, bookTitle } from './build-base-assets.mjs'
import { loadBook, textsOf } from './lib/xiangzhu.mjs'
import { unreleasedIds } from './desk/books.mjs'
import { dufaPath, RELATED_AT } from '../src/features/study/studySites.js'
import { whoItem, makeRng, chengyuGivesAway } from '../src/features/study/drill.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const OUT = path.join(ROOT, 'public/content/study')
const AUTHORED = path.join(ROOT, 'scripts/authored/desk-study')
const SKIP = new Set(['plan.json'])
export const MAX_BYTES = 400 * 1024
// 过了这条线构建照出,只提醒一句(韩非子 2026-12-05 量过 395 KB,压缩链接里的引句后约 320 KB)
export const WARN_BYTES = 360 * 1024
// 第二轮书的机算预览包(scripts/desk/study/preview-machine.mjs 出,gitignore)。**只给本地看页面用**:`--preview` 才读,
// 产物与正式分片同目录,下一次不带 --preview 的 content:build(npm run build / dev 都会先跑)整目录重写、预览随之清掉。
export const PREVIEW = path.join(ROOT, 'scripts/.desk-study/_preview')

// ── 真源 ───────────────────────────────────────────────────────────
const MAP_KEYS = ['layers', 'cards', 'sets', 'speakers', 'skeleton', 'stanzas', 'dissect']
const LIST_KEYS = ['xrefs', 'recite', 'quiz', 'paths', 'indexes', 'parallel', 'flaws']
/** 真源里有读法包的书(书桌 id,按字母序)。 */
export function studyIds(dir = AUTHORED) {
  if (!fs.existsSync(dir)) return []
  // 还没放出来的书(蒙学组、译注未齐的)读法包可以先入库,产物里跳过;放出后自动跟上
  const wait = process.env.DESK_INCLUDE_HIDDEN ? new Set() : unreleasedIds()
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !SKIP.has(f)).map((f) => f.replace(/\.json$/, '')).filter((id) => !wait.has(id)).sort()
}
/** 人写的真源 + derived/<id>/ 的派生片段,合并成一份(只读;同键两边都写的,人写的为准——书桌的闸会报,这里不重报)。 */
export function loadStudy(id, dir = AUTHORED) {
  const src = JSON.parse(fs.readFileSync(path.join(dir, `${id}.json`), 'utf8'))
  const out = { ...src }
  const dDir = path.join(dir, 'derived', id)
  if (fs.existsSync(dDir)) {
    for (const f of fs.readdirSync(dDir).filter((f) => f.endsWith('.json')).sort()) {
      const part = JSON.parse(fs.readFileSync(path.join(dDir, f), 'utf8'))
      for (const [k, v] of Object.entries(part)) {
        if (k === 'book' || k === 'v') continue
        if (MAP_KEYS.includes(k)) out[k] = { ...v, ...(out[k] || {}) }
        else if (LIST_KEYS.includes(k)) out[k] = [...(out[k] || []), ...v]
        else if (out[k] === undefined) out[k] = v
      }
    }
  }
  return out
}

// ── 工具 ───────────────────────────────────────────────────────────
const forgeryOf = (o) => o?.kind === 'forgery'
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10)
const chars = (s) => [...String(s ?? '')]
/** 原文片段:有 k 用 k;没有 k 取该段原文(≤ 48 字照录,长的取前 40 字加省略号)。 */
export function snippet(o, k) {
  if (k) return k
  const c = chars(o)
  return c.length <= 48 ? c.join('') : `${c.slice(0, 40).join('')}……`
}
/**
 * 带上下文的原文片段:k 所在的那一句(按 。！？；切;≤ 48 字照录),句子太长取 k 前后各一截加省略号。
 * 方的汇读(伤寒「桂枝汤」三十七处)k 只是方名,光列方名看不出各处说的是什么,这里给出它所在的那句原文。
 */
export function around(o, k) {
  const c = chars(o)
  const t = c.join('')
  const at = k ? t.indexOf(k) : -1
  if (at < 0) return snippet(o, k)
  const i0 = chars(t.slice(0, at)).length, kl = chars(k).length
  const stop = /[\u3002\uff01\uff1f\uff1b]/u
  let a = i0, b = i0 + kl
  while (a > 0 && !stop.test(c[a - 1])) a--
  while (b < c.length && !stop.test(c[b - 1] ?? '')) b++
  if (b - a <= 48) return c.slice(a, b).join('')
  const L = Math.max(a, i0 - 16), R = Math.min(b, i0 + kl + 24)
  return `${L > a ? '……' : ''}${c.slice(L, R).join('')}${R < b ? '……' : ''}`
}

/**
 * 链接里 ?hl= 的引句改成最小转义:汉字与全角标点照写,只转 URL 里有含义的字符(% & # + = ? 空白 引号 尖括号……)。
 * URLSearchParams 的写法一个汉字九个字节,分片里落点上千处(韩非子 1391 处)光这一项就上百 KB;浏览器取 search 时照样解得回来
 * (searchFlash 用 URLSearchParams 读),落地闪的还是那一句。只动 hl,路径、seg、#锚不动。
 */
export function compactHref(h) {
  const m = /^([^?#]*)\?([^#]*)(#.*)?$/.exec(h)
  if (!m) return h
  const hl = new URLSearchParams(m[2]).get('hl')
  if (hl == null) return h
  const soft = hl.replace(/[\s%&#+=?"'<>\\^`{|}\u0000-\u001f\u007f\u2028\u2029]/gu, (c) => encodeURIComponent(c))
  const q = m[2].split('&').map((p) => (p.startsWith('hl=') ? `hl=${soft}` : p)).join('&')
  return `${m[1]}?${q}${m[3] || ''}`
}
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length)))

/** 书桌书的一章 → { h 章链接, t 题名 }(不带段)。没有这一章返回 null。 */
export function chapterRef(bookId, ch) {
  const dc = (deskChapters(bookId) || [])[ch - 1]
  if (!dc) return null
  const b = loadBook(dc.corpus, dc.slug)
  const chap = b?.chapters.find((c) => c.no === dc.ch)
  if (!chap) return null
  let t = `《${bookTitle(dc.corpus, dc.slug)}》`
  if (b.chapters.length > 1 || dc.slug === 'hexagrams') t += chap.title ? `· ${chap.title}` : `· 第 ${dc.ch} 章`
  return { h: chapterPath(dc.corpus, dc.slug, dc.ch), t, ct: chap.title || '' }
}

/** 一本书的诗题段(texts.json poemTitles):seg → 这一首的题(诗经)。 */
function poemTitleAt(corpus, slug, ch, seg) {
  const b = loadBook(corpus, slug)
  const chap = b?.chapters.find((c) => c.no === ch)
  if (!chap) return null
  for (let i = seg; i >= 0; i--) {
    const x = chap.segs.find((y) => y.seg === i)
    const m = x && /^《([^》]+)》$/.exec(x.o.trim())
    if (m) return { i, title: m[1] }
  }
  return null
}

/**
 * 诗题段(诗经《关雎》那一段)在读经页上升格成「诗头」、不占段号,没有 #p<段号> 那个锚,只有 #seg-<章>-<段>;
 * 指到诗题的链接换成后者(读法页的诗题目录、叠章索引、筛读路径都指诗题)。别的段照 spotHref 原样。
 */
export function titleAnchor(spot) {
  const meta = spot.corpus === 'yijing' ? null : textsOf(spot.corpus).find((t) => t.slug === spot.slug)
  if (!meta?.poemTitles || !/^《[^》]+》$/.test(String(spot.o).trim())) return spot.h
  return spot.h.replace(/#p\d+$/, `#seg-${spot.ch}-${spot.seg}`)
}

// ── 一本书 ─────────────────────────────────────────────────────────
/**
 * 一本书的读法包 → 网站分片内容。返回 { out, errors, stats }。
 * opts.howto / dubious / title 由 collectStudy 从 texts.json 补(书目元数据,不在读法包里)。
 */
/** 成语的落点只写到段、而 from 正是该段原文的精确子串:落到那一句(「去看」闪的是它,不是段首)。对不上照旧落到段。 */
export function atPhrase(id, y) {
  if (!y.at || y.at.k || y.at.seg == null || !y.from) return y.at
  const at = { ...y.at, k: y.from }
  return resolveAt({ ...at, book: at.book || id }).ok ? at : y.at
}

export function collectOne(id, pack, opts = {}) {
  const errors = []
  const stats = { refs: 0 }
  const chs = deskChapters(id)
  if (!chs) return { out: null, errors: [`${id}:书桌书单里没有这本书`], stats }
  const R = (where, at, extra = {}, { ctx = false } = {}) => {
    if (!at || typeof at !== 'object') { errors.push(`${id} ${where}:落点不是对象 —— ${JSON.stringify(at)}`); return null }
    const full = { ...at, ...extra, book: at.book || id }
    if (full.seg == null) {
      // 只到章的落点(筛读路径的章、结构图的章)
      const c = chapterRef(full.book, full.ch)
      stats.refs++
      if (!c) { errors.push(`${id} ${where}:《${full.book}》没有第 ${full.ch} 章 —— ${JSON.stringify(at)}`); return null }
      return { h: c.h, t: c.t, ...(full.book !== id ? { o: 1 } : {}) }
    }
    const r = resolveAt(full)
    stats.refs++
    if (!r.ok) { errors.push(`${id} ${where}:${r.why} —— ${JSON.stringify(at)}`); return null }
    const s = r.spot
    return { h: compactHref(titleAnchor(s)), t: s.t, x: ctx ? around(s.o, s.k) : snippet(s.o, s.k), ...(full.book !== id ? { o: 1 } : {}) }
  }
  const CH = (where, ch) => {
    const c = chapterRef(id, ch)
    stats.refs++
    if (!c) { errors.push(`${id} ${where}:没有第 ${ch} 章`); return null }
    return c
  }

  const cardsSrc = pack.cards || {}
  const wantCards = new Set()
  const want = (k) => { if (typeof k === 'string' && k) wantCards.add(k) }
  const setsSrc = pack.sets || {}
  const forgery = pack.kind === 'forgery'
  const out = { id, t: opts.title || bookTitle(chs[0].corpus, chs[0].slug), p: dufaPath(id, chs[0].corpus, chs[0].slug) }
  if (opts.home) out.home = opts.home
  if (opts.homeSingle) out.homeSingle = 1
  if (opts.howto) out.howto = opts.howto
  if (opts.related?.length) out.related = opts.related
  // 中医组的书:读法页常驻「⚠ 非医疗建议」(研习不诊疗;方名目录与方的各处只列出处与原文)
  if (chs[0].corpus === 'zhongyi') out.med = 1
  if (forgery) {
    out.kind = 'forgery'
    if (pack.source?.daodu) out.daodu = { h: `/${chs[0].corpus}/${pack.source.daodu}/daodu` }
  } else if (opts.dubious) out.dub = 1

  // —— 页头:分几层
  const layers = Object.entries(pack.layers || {}).map(([key, l]) => {
    const own = l.card && cardsSrc[l.card] ? [l.card] : []
    // 一层底下的说明卡(周易:卦辞、爻辞、彖传、大象……):卡的 layer 是这一层、键里没有「:」(不是故事、事例这类节卡)、不超过 12 张
    const more = Object.entries(cardsSrc).filter(([k, c]) => c.layer === key && !k.includes(':') && !own.includes(k)).map(([k]) => k)
    const cards = [...own, ...(more.length <= 12 ? more : [])]
    cards.forEach(want)
    return strip({ key, name: l.name, note: l.note || l.toc, cards })
  })
  if (layers.length) out.layers = layers
  if (cardsSrc.howto) { want('howto'); out.howtoCard = 'howto' }

  // —— 全书结构
  const outlines = (Array.isArray(pack.outline) ? pack.outline : pack.outline ? [pack.outline] : []).map((o, oi) => {
    const W = `outline[${oi}]`
    const node = (n, path) => {
      want(n.card)
      const x = { title: n.title }
      if (n.note) x.note = n.note
      if (n.card) x.card = n.card
      if (n.at) x.at = R(`${W} 节点「${n.title}」at`, n.at)
      else if (Number.isInteger(n.from)) {
        const c = CH(`${W} 节点「${n.title}」`, n.from)
        if (c) x.at = { h: c.h, t: c.t }
        if (Number.isInteger(n.to) && n.to !== n.from) x.range = [n.from, n.to]
      }
      if (n.gloss) x.gloss = R(`${W} 节点「${n.title}」gloss`, n.gloss)
      // 只挂汇读的节点(围炉夜话的类目):页面上点了开那一组汇读,同第二目录条目的 sets
      if (n.set) { if (setsSrc[n.set]) x.set = n.set; else errors.push(`${id} ${W} 节点「${n.title}」:汇读「${n.set}」没定义`) }
      if (n.children?.length) x.children = n.children.map((c, i) => node(c, `${path}.${i}`))
      return strip(x)
    }
    const r = { kind: o.kind, title: o.title, note: o.note }
    if (o.nodes?.length) r.nodes = o.nodes.map((n, i) => node(n, String(i)))
    if (o.kind === 'matrix') {
      r.rows = o.rows.map((x) => ({ key: x.key, title: x.title }))
      r.cols = o.cols.map((x) => ({ key: x.key, title: x.title }))
      r.cells = Object.fromEntries(Object.entries(o.cells || {}).map(([k, c]) => [k, strip({ title: c.title, at: c.at ? R(`${W} 格 ${k}`, c.at) : undefined, n: c.n })]))
    }
    return strip(r)
  })
  if (outlines.length) out.outlines = outlines

  const atKey = (a) => `${a.book || id}|${a.ch}|${a.seg}`
  // —— 第二目录(伪书的证据卡 / 手法卡也装在这里)
  const tagSets = new Set()
  const indexes = (pack.indexes || []).map((ix) => {
    want(ix.card)
    // 一段里起了两则以上的(史记项羽学万人敌 / 观秦始皇同在第 1 段):都摘段首就一模一样,改用各自卡上那一句引文
    const seen = new Map()
    for (const it of ix.items) if (it.at && !it.at.k) seen.set(atKey(it.at), (seen.get(atKey(it.at)) || 0) + 1)
    const own = (it) => {
      const eg = it.card && cardsSrc[it.card]?.eg
      return eg?.at && !it.at.k && seen.get(atKey(it.at)) > 1 && atKey(eg.at) === atKey(it.at) ? { k: eg.at.k || eg.q } : {}
    }
    const items = ix.items.map((it, i) => {
      want(it.card)
      for (const t of it.tags || []) tagSets.add(t)
      return strip({
        title: it.title, note: it.note, card: it.card,
        at: it.at ? R(`indexes.${ix.key}[${i}]「${it.title}」`, it.at, own(it)) : undefined,
        sets: (it.sets || []).filter((s) => { if (!setsSrc[s]) errors.push(`${id} indexes.${ix.key}[${i}]:汇读「${s}」没定义`); return setsSrc[s] }),
        tags: it.tags,
      })
    })
    const tags = [...new Set(ix.items.flatMap((it) => it.tags || []))].map((t) => {
      if (!setsSrc[t]) { errors.push(`${id} indexes.${ix.key}:标签「${t}」没有同名汇读`); return null }
      return [t, setsSrc[t].name]
    }).filter(Boolean)
    return strip({ key: ix.key, title: ix.title, note: ix.note, card: ix.card, at: ix.at ? R(`indexes.${ix.key} at`, ix.at) : undefined, tags, items })
  })
  if (indexes.length) out.indexes = indexes

  // —— 汇读。只当某个第二目录的筛选标签用、且各处都已列在那个目录里的(颜氏家训正 / 反 / 自述、诗经各国风)不重出,
  //    筛选钮就是它;别处也用到的(条目的 sets、庄子的母题)照出。
  const indexedAts = new Map()   // 标签 → 带这个标签的目录条目的落点键
  for (const ix of pack.indexes || []) for (const it of ix.items) for (const t of it.tags || []) if (it.at) (indexedAts.get(t) || indexedAts.set(t, new Set()).get(t)).add(atKey(it.at))
  const usedSets = new Set((pack.indexes || []).flatMap((ix) => ix.items.flatMap((it) => it.sets || [])))
  const nodeSets = (ns) => (ns || []).flatMap((n) => [...(n.set ? [n.set] : []), ...nodeSets(n.children)])
  for (const o of [pack.outline ?? []].flat()) for (const k of nodeSets(o.nodes)) usedSets.add(k)
  const setsOut = []
  const skippedSets = []
  for (const [key, s] of Object.entries(setsSrc)) {
    const covered = tagSets.has(key) && !usedSets.has(key) && !s.card && s.items.every((it) => indexedAts.get(key)?.has(atKey(it.at)))
    if (covered) { skippedSets.push(key); continue }
    want(s.card)
    const items = s.items.map((it, i) => {
      const story = it.story && cardsSrc[it.story] ? it.story : undefined
      want(story)
      // 方的各处:片段给方名所在的那一句(只列出处与原文)
      return strip({ at: R(`sets.${key}[${i}]`, it.at, {}, { ctx: s.kind === 'formula' }), note: it.note, card: story })
    })
    setsOut.push(strip({ key, kind: s.kind, name: s.name, aliases: s.aliases, card: s.card, items }))
  }
  if (setsOut.length) out.sets = setsOut
  stats.skippedSets = skippedSets

  // —— 论证骨架
  const onlyHref = (a) => (a ? { h: a.h, t: a.t } : a)
  const skel =Object.entries(pack.skeleton || {}).sort((a, b) => a[0] - b[0]).map(([ch, sk]) => {
    const c = CH(`skeleton.${ch}`, Number(ch))
    return strip({
      ch: Number(ch), t: c?.ct || c?.t, h: c?.h, thesis: sk.thesis,
      steps: (sk.steps || []).map((st, i) => strip({
        // 步上没写 gist 的(孙子五十来步):回落到它起头那一段的段旨(marks[章][段].gist);两样都没有就不出
        title: st.title, gist: st.gist || pack.marks?.[ch]?.[st.from]?.gist,
        // 读法页步名只用 at.h 成链接(DufaPage skeleton),原文片段 x 不显示:不带 x(古文观止 187 章 903 步,带上 x 分片 441 KB 过线)
        at: onlyHref(R(`skeleton.${ch}.steps[${i}]「${st.title}」`, { ch: Number(ch), seg: st.from, ...(st.k ? { k: st.k } : {}) })),
        lists: (st.lists || []).map((l, li) => ({
          title: l.title,
          items: l.items.map((x, xi) => strip({ k: x.k, at: x.at ? R(`skeleton.${ch}.steps[${i}].lists[${li}][${xi}]「${x.k}」`, x.at) : undefined })),
        })),
      })),
    })
  })
  if (skel.length) out.skeleton = skel

  // —— 筛读路径:有 items 的按章(诗经按首)归拢,列出经过的章与段数
  const paths = (pack.paths || []).map((p) => {
    const r = { key: p.key, title: p.title, note: p.note }
    if (p.rule) r.rule = p.rule
    if (p.layer) r.layer = p.layer
    if (p.items?.length) {
      const groups = []
      const byKey = new Map()
      p.items.forEach((it, i) => {
        const dc = chs[it.ch - 1]
        let gk = `${it.ch}`, sub = null
        if (it.seg != null && dc) {
          const meta = dc.corpus === 'yijing' ? null : textsOf(dc.corpus).find((t) => t.slug === dc.slug)
          if (meta?.poemTitles) { const pt = poemTitleAt(dc.corpus, dc.slug, dc.ch, it.seg); if (pt) { gk += `|${pt.i}`; sub = pt } }
        }
        if (!byKey.has(gk)) {
          // 一组的链接指它的第一处(诗经指诗题那一段);题名到章(诗经到首)为止
          const at = R(`paths.${p.key}[${i}]`, it.seg == null ? { ch: it.ch } : sub ? { ch: it.ch, seg: sub.i } : it)
          const ct = chapterRef(id, it.ch)?.t
          const g = { at: at && { h: at.h, t: sub ? `${ct} · ${sub.title}` : ct || at.t }, n: 0 }
          byKey.set(gk, g); groups.push(g)
        } else if (it.seg != null) {
          // 同一章 / 同一首后面的段:也回查(不中照报),只计数
          R(`paths.${p.key}[${i}]`, it)
        }
        if (it.seg != null) byKey.get(gk).n++
      })
      r.items = groups.filter((g) => g.at).map((g) => strip({ h: g.at.h, t: g.at.t, n: g.n || undefined }))
    }
    return strip(r)
  })
  if (paths.length) out.paths = paths

  // —— 背诵
  const recite = (pack.recite || []).map((g, gi) => strip({
    title: g.title, note: g.note,
    items: g.items.map((it, i) => strip({ at: R(`recite[${gi}][${i}]`, it), note: it.note })),
  }))
  if (recite.length) out.recite = recite

  // —— 互指
  const xrefs = (pack.xrefs || []).map((x, i) => strip({
    kind: x.kind, note: x.note,
    from: R(`xrefs[${i}] from`, x.from),
    to: R(`xrefs[${i}] to`, x.to),
  }))
  if (xrefs.length) out.xrefs = xrefs

  // —— 叠章(诗经):只列重章的诗
  const stanzas = []
  for (const [ch, poems] of Object.entries(pack.stanzas || {}).sort((a, b) => a[0] - b[0])) {
    for (const p of poems) {
      if (!p.repeat) continue
      const at = R(`stanzas.${ch} 诗题段 ${p.title}`, { ch: Number(ch), seg: p.title })
      const per = p.per || 1
      stanzas.push(strip({ t: at?.x?.replace(/^《|》$/g, ''), g: chapterRef(id, Number(ch))?.ct, h: at?.h, n: Math.round((p.to - p.from + 1) / per), partial: p.partial ? 1 : undefined, swaps: p.swaps }))
    }
  }
  if (stanzas.length) out.stanzas = stanzas

  // —— 辨伪(伪书五部)
  if (pack.dissect) {
    out.dissect = Object.entries(pack.dissect).sort((a, b) => a[0] - b[0]).map(([ch, d]) => {
      const c = CH(`dissect.${ch}`, Number(ch))
      return strip({
        ch: Number(ch), t: c?.ct, h: c?.h, says: d.says,
        leans: (d.leans || []).map((l, i) => strip({ note: l.note, at: l.at ? R(`dissect.${ch}.leans[${i}]`, l.at) : undefined })),
        swap: d.swap, spot: d.spot,
      })
    })
  }
  if (pack.flaws?.length) {
    out.flaws = pack.flaws.map((f, i) => {
      want(f.trick ? `trick:${f.trick}` : null)
      return strip({
        kind: f.kind, note: f.note, trick: f.trick && cardsSrc[`trick:${f.trick}`] ? `trick:${f.trick}` : undefined,
        at: R(`flaws[${i}]`, f.at),
        basis: f.basis ? strip({ at: f.basis.at ? R(`flaws[${i}] basis`, f.basis.at) : undefined, quote: f.basis.quote }) : undefined,
      })
    })
  }

  // —— 说明卡:上面用到的,连同它们 see 到的(一路追下去)
  // 引句与成语的出处页面写的是 q / from,落点只用来出题名与链接:不带原文片段 x
  const noText = (a) => { if (!a) return a; const { x: _x, ...rest } = a; return rest }
  const queue = [...wantCards]
  const cards = {}
  while (queue.length) {
    const k = queue.shift()
    if (cards[k]) continue
    let c = cardsSrc[k]
    if (!c) { errors.push(`${id}:说明卡「${k}」没定义`); continue }
    if (c.same) { const s = c.same; c = cardsSrc[s]; if (!c) { errors.push(`${id}:说明卡「${k}」same 指向的「${s}」没定义`); continue } }
    const W = `卡「${k}」`
    const card = { name: c.name }
    for (const f of ['short', 'kicker', 'brief', 'body', 'intro']) if (c[f] != null) card[f] = c[f]
    if (c.eg) {
      card.eg = strip({ q: c.eg.q, from: c.eg.from })
      // 引句是所标那一段原文的子串:链接带上它,落地时闪的就是这一句
      if (c.eg.at) card.eg.at = noText(R(`${W} eg`, c.eg.at, c.eg.at.k ? {} : { k: c.eg.q }))
    }
    if (c.chengyu?.length) card.chengyu = c.chengyu.map((y, i) => strip({ text: y.text, from: y.from, later: y.later ? 1 : undefined, note: y.note, at: y.at ? noText(R(`${W} chengyu[${i}]`, atPhrase(id, y))) : undefined }))
    if (c.cites?.length) card.cites = c.cites.map((x) => x.quote)
    const see = (c.see || []).filter((s) => cardsSrc[s])
    if (see.length) { card.see = see; queue.push(...see) }
    cards[k] = card
  }
  out.cards = cards

  // 有的节(页内导航用;次序即页面次序,伪书另排)
  const has = (k) => (Array.isArray(out[k]) ? out[k].length > 0 : !!out[k])
  const order = forgery
    ? ['evidence', 'tricks', 'dissect', 'flaws', 'outlines', 'indexes', 'sets', 'xrefs']
    : ['outlines', 'indexes', 'sets', 'skeleton', 'paths', 'recite', 'xrefs', 'stanzas']
  out.s = order.filter((k) => {
    if (k === 'evidence') return (out.indexes || []).some((ix) => ix.key === 'evidence')
    if (k === 'tricks') return (out.indexes || []).some((ix) => ix.key === 'tricks')
    if (k === 'indexes' && forgery) return (out.indexes || []).some((ix) => ix.key !== 'evidence' && ix.key !== 'tricks')
    return has(k)
  })
  return { out, errors, stats }
}

// ── 阅读页的读法层(docs/desk-reading-spec.md §7.2)───────────────────
// 读法包里能叠在正文上的几样,按**站内书、按章**出轻量分片,阅读页只取当前章所在的那一片:
//   说话人(marks[].says)· 节的起止(marks open / close 配对,节名取节卡)· 段名(marks[].label)· 论证骨架的步 · 段旨(gist)· 叠章(诗经 stanzas)。
// 坐标一律换成站内的章号 / 段下标(周易十翼:书桌段 = 非空段次序);引句(says / 步 / 节的 k)逐条回查是该段原文子串,不中即失败。
// 字一个不动(节名、节旨、步名、段旨都是包里人审过的),只换坐标;我方文字同读法页一样把「书桌」改口「本站」。
// 分片格式(r.<corpus>.<slug>.<哈希>.json):
//   { b:"corpus/slug", p:读法页路径, sp:{说话人键:{n 名, k?:'b' 引书 | 'r' 设辞, h? 读法页上这人的汇读}},
//     ch:{ 站内章号:{ s?:{段:[[k, 第几次, 说话人键]]}, g?:{段:段旨}, l?:{段:段名行}, lr?:[段…](rule 层而不在节里的段),
//                    x?:[{n 节名, l? 线头, b? 节旨, k? 节从段中间起处, f 起段, t 止段, s? 1=起在本章, r? 1=左侧细线, hd? 1=起节头}],
//                    th? 论点, st?:[[起段, 步名, 步旨?, k?, 列举?:[[列举名, [[名目, 段, 引句?]…]]…]]], z?:{诗题段:[起段, 止段, 一章几段]},
//                    pl? 1 = 适合分行读的章, pa?:{路径键: 1 整章 | [段…]} } },
//     pt?:[{k 路径键, t 题, n? 说明, c:[经过的站内章…]}](筛读路径,书级;有它时第一片从第 1 章管起) }
// index.json 的 r:{"corpus/slug":[[这一片第一章, 文件名]…]}(按章号升序;取章 = 首章 ≤ 它的最后一片)。
export const READ_CHUNK = 48 * 1024
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v])
/** k 在 s 里第 n 次(1 起)出现的位置;没有返回 -1。 */
export function nthIndex(s, k, n = 1) {
  let at = -1
  for (let i = 0; i < n; i++) { at = s.indexOf(k, at + 1); if (at < 0) return -1 }
  return at
}

/**
 * 一本书的读法包 → 阅读页读法层(按站内书分好,未分片)。返回 { books:{"corpus/slug":{p, sp, ch}}, errors, stats }。
 * opts.setKeys:读法页上出了的汇读键(说话人能点去哪一组);opts.dufa:读法页路径。
 */
export function collectRead(id, pack, { setKeys = new Set(), dufa = '' } = {}) {
  const errors = []
  const stats = { says: 0, gists: 0, secs: 0, steps: 0, labels: 0, stanzas: 0, lists: 0, paths: 0, parallel: 0 }
  const chs = deskChapters(id)
  if (!chs) return { books: {}, errors: [`${id}:书桌书单里没有这本书`], stats }
  const marks = pack.marks || {}
  const cards = pack.cards || {}
  const layers = pack.layers || {}
  const speakers = pack.speakers || {}
  const W = (t) => webWording(t)

  // 书桌坐标 → 站内:{ b, corpus, slug, ch, seg, o };周易卦页(hexagrams)不走通用阅读器,不出
  const segCache = new Map()
  const at = (dch, dseg) => {
    const dc = chs[Number(dch) - 1]
    if (!dc || (dc.corpus === 'yijing' && dc.slug === 'hexagrams')) return null
    const key = `${dch}|${dseg}`
    if (segCache.has(key)) return segCache.get(key)
    const chap = loadBook(dc.corpus, dc.slug)?.chapters.find((c) => c.no === dc.ch)
    const s = !chap ? null : id === 'yijing' ? chap.segs[Number(dseg)] : chap.segs.find((x) => x.seg === Number(dseg))
    const r = s ? { b: `${dc.corpus}/${dc.slug}`, ch: dc.ch, seg: s.seg, o: s.o } : null
    segCache.set(key, r)
    return r
  }
  const skipCh = (dch) => { const dc = chs[Number(dch) - 1]; return !dc || (dc.corpus === 'yijing' && dc.slug === 'hexagrams') }
  const books = {}
  const chOut = (b, ch) => { const B = (books[b] ||= { p: dufa, sp: {}, ch: {} }); return (B.ch[ch] ||= {}) }
  const num = (o) => Object.keys(o).map(Number).sort((a, x) => a - x)

  // —— 节:open / close 按阅读次序配对(同一段先开后关);节的卡与节键同名,找不到再去掉末尾「:…」
  const cardKey = (k) => (cards[k] ? k : k.includes(':') && cards[k.slice(0, k.lastIndexOf(':'))] ? k.slice(0, k.lastIndexOf(':')) : null)
  const opened = new Map()
  const secs = []
  for (const ch of num(marks)) for (const seg of num(marks[ch])) {
    const m = marks[ch][seg]
    for (const k of arr(m.open)) opened.set(k, { ch, seg })
    for (const k of arr(m.close)) {
      if (!opened.has(k)) { errors.push(`${id} marks ${ch}.${seg}:节「${k}」关而未开`); continue }
      secs.push({ key: k, from: opened.get(k), to: { ch, seg } })
      opened.delete(k)
    }
  }
  for (const [k, f] of opened) errors.push(`${id} marks ${f.ch}.${f.seg}:节「${k}」开而未关`)
  const before = (a, b) => a.ch < b.ch || (a.ch === b.ch && a.seg <= b.seg)
  secs.sort((a, b) => a.from.ch - b.from.ch || a.from.seg - b.from.seg)
  const secsAt = (ch, seg) => secs.filter((s) => before(s.from, { ch, seg }) && before({ ch, seg }, s.to))
  const layerOf = (ch, seg) => {
    const own = marks[ch]?.[seg]?.layer
    if (own) return own
    for (const s of secsAt(ch, seg).reverse()) {
      const l = marks[s.from.ch]?.[s.from.seg]?.layer
      if (l) return l
      const ck = cardKey(s.key)
      if (ck && cards[ck].layer && layers[cards[ck].layer]) return cards[ck].layer
    }
    return null
  }
  const headed = (s) => { const ck = cardKey(s.key); const m = marks[s.from.ch]?.[s.from.seg]; return !!ck && !(m?.label && m?.card === ck) }

  for (const s of secs) {
    const ck = cardKey(s.key)
    const c = ck ? cards[ck] : null
    const lk = layerOf(s.from.ch, s.from.seg)
    const L = lk ? layers[lk] : null
    const rule = L?.style === 'rule'
    const hd = headed(s)
    if (!hd && !rule) continue
    const name = c?.name || marks[s.from.ch]?.[s.from.seg]?.label
    let lead = L?.head === 'kicker' && c?.kicker ? c.kicker : L?.name
    if (lead === name) lead = undefined
    // 节从段中间起(节卡 eg.at 落在开节那一段、带 k):阅读页在 k 处另起节头
    const eg = c?.eg?.at
    const k = eg && !eg.book && eg.ch === s.from.ch && eg.seg === s.from.seg && eg.k ? eg.k : undefined
    // 一节可以跨章(少见):在它经过的每一章各记一段,f / t 截到本章
    for (let dch = s.from.ch; dch <= s.to.ch; dch++) {
      if (skipCh(dch)) continue
      const dc = chs[dch - 1]
      const chap = loadBook(dc.corpus, dc.slug)?.chapters.find((x) => x.no === dc.ch)
      if (!chap?.segs.length) continue
      const f0 = dch === s.from.ch ? at(dch, s.from.seg) : { seg: chap.segs[0].seg }
      const t0 = dch === s.to.ch ? at(dch, s.to.seg) : { seg: chap.segs[chap.segs.length - 1].seg }
      if (!f0 || !t0) { errors.push(`${id} 节「${s.key}」:第 ${dch} 章的段不在站内原文里`); continue }
      if (k && dch === s.from.ch && !f0.o.includes(k)) { errors.push(`${id} 节「${s.key}」:「${k}」不是起段原文的子串`); continue }
      const x = { n: W(name || s.key), f: f0.seg, t: t0.seg }
      if (lead) x.l = W(lead)
      if (c?.brief) x.b = W(c.brief)
      if (k && dch === s.from.ch) x.k = k
      if (dch === s.from.ch) x.s = 1
      if (rule) x.r = 1
      if (hd) x.hd = 1
      ;(chOut(`${dc.corpus}/${dc.slug}`, dc.ch).x ||= []).push(x)
      stats.secs++
    }
  }

  // —— 逐段:说话人、段旨、段名、rule 层而不在节里的段
  for (const ch of num(marks)) {
    if (skipCh(ch)) continue
    for (const seg of num(marks[ch])) {
      const m = marks[ch][seg]
      const s = at(ch, seg)
      if (!s) { errors.push(`${id} marks ${ch}.${seg}:站内没有这一段`); continue }
      const C = chOut(s.b, s.ch)
      if (m.says?.length) {
        const list = []
        for (const say of m.says) {
          const n = say.n || 1
          if (nthIndex(s.o, say.k, n) < 0) { errors.push(`${id} marks ${ch}.${seg}:说话人「${say.k}」第 ${n} 次不在原文里`); continue }
          if (!speakers[say.who]) { errors.push(`${id} marks ${ch}.${seg}:说话人「${say.who}」没定义`); continue }
          list.push(n > 1 ? [say.k, n, say.who] : [say.k, 1, say.who])
          stats.says++
        }
        if (list.length) (C.s ||= {})[s.seg] = list
      }
      if (m.gist) { (C.g ||= {})[s.seg] = W(m.gist); stats.gists++ }
      if (m.label) {
        const L = m.layer ? layers[m.layer] : layers[layerOf(ch, seg)]
        const inHeaded = secsAt(ch, seg).some(headed)
        const text = inHeaded ? m.label : [L?.name && L.name !== m.label ? L.name : null, m.label].filter(Boolean).join(' · ')
        ;(C.l ||= {})[s.seg] = W(text)
        stats.labels++
      }
      const lk = m.layer
      if (lk && layers[lk]?.style === 'rule' && !secsAt(ch, seg).length) (C.lr ||= []).push(s.seg)
    }
  }

  // —— 论证骨架:论点 + 各步(步旨没写的回落到起头那一段的段旨,同读法页)
  for (const [ch, sk] of Object.entries(pack.skeleton || {})) {
    if (skipCh(ch)) continue
    const steps = []
    let b = null, sch = null
    for (const [i, st] of (sk.steps || []).entries()) {
      const s = at(ch, st.from)
      if (!s) { errors.push(`${id} skeleton.${ch}.steps[${i}]:站内没有第 ${st.from} 段`); continue }
      if (st.k && !s.o.includes(st.k)) { errors.push(`${id} skeleton.${ch}.steps[${i}]:「${st.k}」不是起段原文的子串`); continue }
      b = s.b; sch = s.ch
      const gist = st.gist || marks[ch]?.[st.from]?.gist
      const row = [s.seg, W(st.title), gist ? W(gist) : '']
      // 列举(五事、七计……):「摊开」成表用。一项 [名目, 段, 引句?];引句是那一段原文子串(构建时回查),没有就由页面取整段
      const lists = []
      for (const [li, l] of (st.lists || []).entries()) {
        const items = []
        for (const [xi, x] of (l.items || []).entries()) {
          const a = x.at ? at(x.at.ch, x.at.seg) : null
          if (!a || a.b !== s.b || a.ch !== s.ch) { errors.push(`${id} skeleton.${ch}.steps[${i}].lists[${li}][${xi}]:落点不在本章`); continue }
          if (x.at.k && !a.o.includes(x.at.k)) { errors.push(`${id} skeleton.${ch}.steps[${i}].lists[${li}][${xi}]:「${x.at.k}」不是原文子串`); continue }
          items.push(x.at.k ? [x.k, a.seg, x.at.k] : [x.k, a.seg])
        }
        if (items.length) lists.push([W(l.title), items])
      }
      if (st.k || lists.length) row.push(st.k || '')
      if (lists.length) { row.push(lists); stats.lists++ }
      steps.push(row)
      stats.steps++
    }
    if (!b) continue
    const C = chOut(b, sch)
    if (sk.thesis) C.th = W(sk.thesis)
    if (steps.length) C.st = steps
  }

  // —— 叠章(诗经):重章的诗,诗题段 → [起段, 止段, 一章几段]
  for (const [ch, poems] of Object.entries(pack.stanzas || {})) {
    if (skipCh(ch)) continue
    for (const p of poems) {
      if (!p.repeat) continue
      const t = at(ch, p.title), f = at(ch, p.from), e = at(ch, p.to)
      if (!t || !f || !e) { errors.push(`${id} stanzas.${ch} 诗题段 ${p.title}:段不在站内原文里`); continue }
      ;(chOut(t.b, t.ch).z ||= {})[t.seg] = [f.seg, e.seg, p.per || 1]
      stats.stanzas++
    }
  }

  // —— 分行读(道德经一类排比、对句多的章):章上记一笔,页面开了「分行读」就一句一行(沿用韵文断行)
  for (const dch of pack.parallel || []) {
    if (skipCh(dch)) continue
    const dc = chs[Number(dch) - 1]
    chOut(`${dc.corpus}/${dc.slug}`, dc.ch).pl = 1
    stats.parallel++
  }

  // —— 筛读路径(规格 §2 H;取法同书桌 StudyPack.plan):items(章 / 段)· rule story(故事起止之内)·
  //    layer(标了这一层的段 + 整章层)· speaker(这人开口的段)· set(汇读各处)。monologue / dialogue 的 items 是机算好的。
  //    书级 pt:[{k, t, n?, c:[站内章…]}];章上 pa:{路径键: 1 整章 | [段…]}。
  const deskSegs = (dch) => {
    const dc = chs[Number(dch) - 1]
    const chap = dc && loadBook(dc.corpus, dc.slug)?.chapters.find((x) => x.no === dc.ch)
    return chap ? chap.segs.map((x, j) => (id === 'yijing' ? j : x.seg)) : []
  }
  for (const p of pack.paths || []) {
    const plan = new Map()   // 书桌章 → true(整章)| Set(书桌段)
    const add = (dch, dseg) => {
      dch = Number(dch)
      if (!chs[dch - 1] || skipCh(dch)) return
      if (dseg == null) { plan.set(dch, true); return }
      if (plan.get(dch) === true) return
      ;(plan.get(dch) || plan.set(dch, new Set()).get(dch)).add(Number(dseg))
    }
    if (p.items?.length) for (const it of p.items) { if (!it.book) add(it.ch, it.seg) }
    else if (p.rule === 'story') {
      for (const sc of secs) {
        if (!sc.key.startsWith('story:')) continue
        for (let dch = sc.from.ch; dch <= sc.to.ch; dch++) for (const dseg of deskSegs(dch)) {
          if (before(sc.from, { ch: dch, seg: dseg }) && before({ ch: dch, seg: dseg }, sc.to)) add(dch, dseg)
        }
      }
    } else if (p.layer) {
      const r = layers[p.layer]?.chapters
      if (r) for (let dch = r.from; dch <= Math.max(r.from, r.to); dch++) add(dch, null)
      for (const dch of num(marks)) for (const dseg of deskSegs(dch)) if (layerOf(dch, dseg) === p.layer) add(dch, dseg)
    } else if (p.speaker) {
      for (const dch of num(marks)) for (const dseg of num(marks[dch])) if ((marks[dch][dseg].says || []).some((x) => x.who === p.speaker)) add(dch, dseg)
    } else if (p.set && pack.sets?.[p.set]) {
      for (const it of pack.sets[p.set].items) if (!it.at.book) add(it.at.ch, it.at.seg)
    }
    if (!plan.size) continue
    // 手排的路径(items)保留作者给的次序(帛书的次序:德经在前);规则路径(故事 / 层 / 说话人 / 组)按章号
    const ordered = !!p.items?.length
    const perBook = new Map()
    for (const [dch, v] of ordered ? [...plan] : [...plan].sort((a, b) => a[0] - b[0])) {
      const dc = chs[dch - 1]
      const b = `${dc.corpus}/${dc.slug}`
      let val = 1
      if (v !== true) {
        val = []
        for (const dseg of [...v].sort((a, x) => a - x)) {
          const a = at(dch, dseg)
          if (!a) { errors.push(`${id} paths.${p.key}:第 ${dch} 章第 ${dseg} 段不在站内原文里`); continue }
          val.push(a.seg)
        }
        if (!val.length) continue
      }
      ;(chOut(b, dc.ch).pa ||= {})[p.key] = val
      ;(perBook.get(b) || perBook.set(b, []).get(b)).push(dc.ch)
    }
    for (const [b, list] of perBook) {
      const B = books[b]
      const c = [...new Set(list)]
      if (!ordered) c.sort((a, x) => a - x)
      // o:1 = 次序不是章号升序(页面上一处 / 下一处按此序走,路径名旁注「按此序」)
      const o = c.some((x, j) => j > 0 && x < c[j - 1]) ? 1 : undefined
      ;(B.pt ||= []).push(strip({ k: p.key, t: W(p.title), n: p.note ? W(p.note) : undefined, c, o }))
      stats.paths++
    }
  }

  // —— 说话人表:各书只带用到的人;能点的(有读法页上出了的那一组汇读)给链接
  for (const [b, B] of Object.entries(books)) {
    const mine = new Set()
    for (const C of Object.values(B.ch)) for (const list of Object.values(C.s || {})) for (const x of list) mine.add(x[2])
    for (const who of mine) {
      const sp = speakers[who]
      const o = { n: W(sp.name) }
      if (sp.kind === 'book') o.k = 'b'
      else if (sp.kind === 'role') o.k = 'r'
      else if (sp.set && setKeys.has(sp.set) && dufa) o.h = `${dufa}#set-${sp.set}`
      B.sp[who] = o
    }
    if (!Object.keys(B.sp).length) delete B.sp
    // 一章什么都没有的不出
    for (const [ch, C] of Object.entries(B.ch)) if (!Object.keys(C).length) delete B.ch[ch]
    if (!Object.keys(B.ch).length) delete books[b]
  }
  return { books, errors, stats }
}

/** 一本站内书的读法层 → 分片(按章号升序,一片约 READ_CHUNK 字节)。返回 [{ from 首章, name, json }]。 */
export function chunkRead(b, R) {
  const [corpus, slug] = b.split('/')
  const nos = Object.keys(R.ch).map(Number).sort((a, x) => a - x)
  const parts = []
  let cur = null
  const flush = () => { if (cur) parts.push(cur); cur = null }
  for (const no of nos) {
    const C = R.ch[no]
    const size = Buffer.byteLength(JSON.stringify(C))
    if (cur && cur.size + size > READ_CHUNK) flush()
    if (!cur) cur = { from: no, ch: {}, size: 0 }
    cur.ch[no] = C
    cur.size += size
  }
  flush()
  // 有筛读路径的书:不在路径上的章也要取到书级的 pt(页面据此把整章收起),故第一片从第 1 章管起
  if (R.pt?.length && parts.length) parts[0].from = Math.min(parts[0].from, 1)
  return parts.map((pt) => {
    const who = new Set()
    for (const C of Object.values(pt.ch)) for (const list of Object.values(C.s || {})) for (const x of list) who.add(x[2])
    const sp = Object.fromEntries([...who].filter((w) => R.sp?.[w]).map((w) => [w, R.sp[w]]))
    const json = JSON.stringify({ b, p: R.p, ...(Object.keys(sp).length ? { sp } : {}), ...(R.pt?.length ? { pt: R.pt } : {}), ch: pt.ch })
    return { from: pt.from, name: `r.${corpus}.${slug}.${hash(json)}.json`, json }
  })
}

// ── 背诵与自测(规格 §2 G;书桌 ReciteScreen / Quiz.swift 的网站版)───────────────
// 读法页上的「背诵与自测」用的数据,一本一份 study/q.<书桌 id>.<哈希>.json,**点开了才取**(不进读法页分片)。
// 题由页面现场出(src/features/study/drill.js,与书桌 Quiz.swift 同一套规则);这里只把题源从原文里切好、坐标换成站内链接:
//   { id, t 书名, r:[{t 组名, n? 说明, it:[{id 记录键, t 出处, h 链接, o? 原文(一句 / 一段), tr? 译文, pg?:[[原文, 译文?]…] 整篇分屏, n? 附注}]}],
//     q:[{k 题型, t 题名, r? 背诵组下标(接下句), it?, top?, as?, nm?}] }
// 记录键与书桌同一套(「章.段[.k]」「章」),只由数据定。
// 「这是谁说的」题源最大(长短经、传习录一段动辄四五百字,书桌全收):按书另拆几片 qw.<书>.<i>.<哈希>.json(每片 ≤ WHO_PART_BYTES),
// 主分片里只留一张索引 ix:[[记录键, 说话人, 第几片]] 与片名 pf;页面一轮挑定了题才取那几片(splitWho / drill.js hydrateWho)。
export const DRILL_PAGE = 120
export const WHO_PART_BYTES = 120 * 1024
const QUIZ_TITLES = { 'next-line': '接下句', 'who-said': '这是谁说的', 'list-recall': '列举接答', 'chengyu-source': '成语出处', 'gua-name': '认卦', whom: '这是对谁说的' }
const HEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/hexagrams.json'), 'utf8'))
/** 一段长文按句末标点切成几块(块数 = 字数 ÷ limit 向上取整,各块大致等长;不在句中切)。同书桌 ReciteDeck.sentenceChunks。 */
export function sentenceChunks(o, limit) {
  const ends = new Set(['。', '！', '？', '；'])
  const closers = new Set(['」', '』', '”', '’', '）', ')', '】'])
  const cs = [...o]
  const n = Math.max(1, Math.ceil(cs.length / limit))
  const target = Math.max(1, Math.floor(cs.length / n))
  const out = []
  let cur = '', cut = false
  for (const ch of cs) {
    if (cut && !closers.has(ch)) { if ([...cur].length >= target) { out.push(cur); cur = '' } cut = false }
    cur += ch
    if (ends.has(ch)) cut = true
  }
  if (cur) { if (out.length && [...cur].length < limit / 3) out[out.length - 1] += cur; else out.push(cur) }
  return out
}
/** 整章(整篇)一条的各屏:段按 DRILL_PAGE 字成组,单独一段超过一屏半的按句末另起;译文跟着段走。同书桌 ReciteDeck.pages。 */
export function recitePages(segs, verse = false) {
  const out = []
  let buf = [], tbuf = [], n = 0
  const flush = () => { if (buf.length) out.push(tbuf.length ? [buf.join(verse ? '\n' : ''), tbuf.join('')] : [buf.join(verse ? '\n' : '')]); buf = []; tbuf = []; n = 0 }
  for (const sg of segs) {
    const len = [...sg.o].length
    if (len > DRILL_PAGE * 4 / 3) {
      flush()
      const parts = sentenceChunks(sg.o, DRILL_PAGE)
      parts.forEach((pt, k) => out.push(k === parts.length - 1 && sg.t ? [pt, sg.t] : [pt]))
      continue
    }
    if (n > 0 && n + len > DRILL_PAGE) flush()
    buf.push(sg.o); if (sg.t) tbuf.push(sg.t); n += len
  }
  flush()
  return out
}

/**
 * 背诵组里「整首都在」的诗(同书桌 ReciteDeck.wholePoems):诗题段(texts.json poemTitles 的书里独立成段的《X》)到下一诗题或章末之前是诗身,
 * 只有诗身每一段都以整段(不带 k)列在组里才算;只挑了几句的照旧一段一条。返回 Map 章 → [{ title 诗题段, from, to 诗身段区间, name, segs }]。
 */
export function wholePoems(id, locs) {
  const out = new Map()
  const chs = deskChapters(id)
  if (!chs || id === 'yijing') return out
  const have = new Map()
  for (const l of locs) if (!l.book && !l.k && l.seg != null) { const ch = Number(l.ch); if (!have.has(ch)) have.set(ch, new Set()); have.get(ch).add(Number(l.seg)) }
  for (const [ch, segSet] of have) {
    const dc = chs[ch - 1]
    if (!dc || !textsOf(dc.corpus).find((t) => t.slug === dc.slug)?.poemTitles) continue
    const c = loadBook(dc.corpus, dc.slug)?.chapters.find((x) => x.no === dc.ch)
    if (!c?.segs.length) continue
    const name = (o) => /^《([^》]+)》$/.exec(String(o).trim())?.[1]
    const titles = c.segs.filter((s) => name(s.o))
    const last = c.segs[c.segs.length - 1].seg
    titles.forEach((t, i) => {
      const to = (i + 1 < titles.length ? titles[i + 1].seg : last + 1) - 1
      if (to <= t.seg) return
      for (let s = t.seg + 1; s <= to; s++) if (!segSet.has(s)) return
      const segs = c.segs.filter((s) => s.seg > t.seg && s.seg <= to)
      if (!out.has(ch)) out.set(ch, [])
      out.get(ch).push({ title: t.seg, from: t.seg + 1, to, name: name(t.o), segs })
    })
  }
  return out
}

export function collectDrill(id, pack, { title = '', dufa = '' } = {}) {
  const errors = []
  const chs = deskChapters(id)
  if (!chs) return { out: null, errors }
  const W = (t) => webWording(t)
  const chapOf = (dch) => {
    const dc = chs[Number(dch) - 1]
    return dc ? loadBook(dc.corpus, dc.slug)?.chapters.find((x) => x.no === dc.ch) || null : null
  }
  const segOf = (dch, dseg) => {
    const c = chapOf(dch)
    return !c ? null : id === 'yijing' ? c.segs[Number(dseg)] : c.segs.find((x) => x.seg === Number(dseg))
  }
  const head = (dch) => { const c = chapterRef(id, Number(dch)); return c ? (c.ct || `第 ${chs[dch - 1].ch} 章`) : '' }
  const link = (dch, dseg, k) => {
    if (dseg == null) return chapterRef(id, Number(dch))?.h || ''
    const r = resolveAt({ book: id, ch: Number(dch), seg: Number(dseg), ...(k ? { k } : {}) })
    return r.ok ? compactHref(titleAnchor(r.spot)) : ''
  }
  const isPerson = (who) => { const sp = pack.speakers?.[who]; return !!sp && sp.kind !== 'book' && sp.kind !== 'role' }
  const marks = pack.marks || {}
  const out = { id, t: title, ...(dufa ? { p: dufa } : {}) }

  // —— 背诵
  const groups = (pack.recite || []).map((g, gi) => {
    const locs = g.items || (g.set && pack.sets?.[g.set]?.items.map((x) => x.at)) || []
    const it = []
    const seen = new Set()
    const whole = wholePoems(id, locs)
    locs.forEach((l, li) => {
      if (l.book) return
      const c = chapOf(l.ch)
      if (!c) { errors.push(`${id} recite[${gi}][${li}]:没有第 ${l.ch} 章`); return }
      const note = g.items?.[li]?.note
      const poem = l.seg != null && !l.k ? whole.get(Number(l.ch))?.find((p) => p.from <= l.seg && l.seg <= p.to) : null
      if (poem) {
        // 一首诗的诗身各段都在这一组里(诗经「名篇三十首」按段列了 169 条):并成一条,键「章.起-止」(同书桌 ReciteDeck.wholePoems);
        // 老的一段一条记录由页面照键推出(drill.js legacyKeys)。接下句仍按段出题,各段放在 ss 里(键「章.段」不变)
        const key = `${l.ch}.${poem.from}-${poem.to}`
        if (seen.has(key)) return
        seen.add(key)
        const ct = chapterRef(id, Number(l.ch))?.ct || ''
        const body = poem.segs
        it.push(strip({ id: key, t: ct ? `${ct} · ${poem.name}` : poem.name, h: link(l.ch, poem.title), pg: recitePages(body, true),
          ss: body.map((sg) => ({ id: `${l.ch}.${sg.seg}`, o: sg.o, h: link(l.ch, sg.seg) })) }))
        return
      }
      if (l.seg != null) {
        const sg = segOf(l.ch, l.seg)
        if (!sg) { errors.push(`${id} recite[${gi}][${li}]:没有这一段`); return }
        if (l.k && !sg.o.includes(l.k)) { errors.push(`${id} recite[${gi}][${li}]:「${l.k}」不是原文子串`); return }
        const key = `${l.ch}.${l.seg}${l.k ? `.${l.k}` : ''}`
        if (seen.has(key)) return
        seen.add(key)
        it.push(strip({ id: key, t: head(l.ch), h: link(l.ch, l.seg, l.k), o: l.k || sg.o, tr: (!l.k && sg.t) || undefined, n: note ? W(note) : undefined }))
      } else {
        const key = `${l.ch}`
        if (seen.has(key)) return
        seen.add(key)
        const dc = chs[l.ch - 1]
        const verse = dc.corpus !== 'yijing' && !!textsOf(dc.corpus).find((t) => t.slug === dc.slug)?.verse
        it.push(strip({ id: key, t: head(l.ch), h: link(l.ch), pg: recitePages(c.segs, verse), n: note ? W(note) : undefined }))
      }
    })
    return strip({ t: W(g.title), n: g.note ? W(g.note) : undefined, it })
  }).filter((g) => g.it?.length)
  if (groups.length) out.r = groups

  // —— 自测:题源
  const quiz = []
  let whoSaid = null
  for (const q of pack.quiz || []) {
    const t = W(q.title || QUIZ_TITLES[q.kind] || q.kind)
    if (q.kind === 'next-line') {
      const gi = q.recite ? groups.findIndex((g) => g.t === W(q.recite)) : 0
      if (gi >= 0 && groups[gi]) quiz.push({ k: q.kind, t: q.recite && !t.includes(W(q.recite)) ? `${t} · ${W(q.recite)}` : t, r: gi })
    } else if (q.kind === 'who-said') {
      if (whoSaid) continue
      const count = new Map()
      for (const ch of Object.keys(marks)) for (const m of Object.values(marks[ch])) for (const x of m.says || []) if (isPerson(x.who)) count.set(x.who, (count.get(x.who) || 0) + 1)
      const top = [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([w]) => W(pack.speakers[w].name))
      const it = []
      for (const ch of Object.keys(marks).map(Number).sort((a, b) => a - b)) {
        for (const seg of Object.keys(marks[ch]).map(Number).sort((a, b) => a - b)) {
          const says = (marks[ch][seg].says || []).filter((x) => isPerson(x.who))
          const ws = new Set(says.map((x) => x.who))
          if (ws.size !== 1) continue
          const who = [...ws][0]
          const sg = segOf(ch, seg)
          // 长段也收(同书桌);分片重由 splitWho 按书拆片解决
          if (!sg) continue
          const sp = pack.speakers[who]
          const al = (sp.set && pack.sets?.[sp.set]?.aliases) || []
          it.push(strip({ id: `${ch}.${seg}`, t: head(ch), h: link(ch, seg), o: sg.o, s: says.map((x) => (x.n > 1 ? [x.k, x.n] : [x.k])), nm: W(sp.name), sh: sp.short, al: al.length ? al : undefined, w: who }))
        }
      }
      if (it.length) { whoSaid = { k: q.kind, t, top, it }; quiz.push(whoSaid) }
    } else if (q.kind === 'whom') {
      const name = (w) => (isPerson(w) ? W(pack.speakers[w].name) : null)
      const as = [...new Set((q.items || []).map((r) => name(r.who)).filter(Boolean))]
      const it = []
      for (const r of q.items || []) {
        const sg = segOf(r.ch, r.seg)
        const nm = name(r.who)
        if (!sg || !r.k || !sg.o.includes(r.k) || !nm) continue
        const loc = [...new Set(Object.values(marks[r.ch] || {}).flatMap((m) => (m.says || []).map((x) => x.who)).filter((w) => w !== 'kongzi' && w !== r.who).map(name).filter((x) => x && x !== nm))]
        it.push(strip({ id: `${r.ch}.${r.seg}`, t: head(r.ch), h: link(r.ch, r.seg, r.k), k: r.k, o: sg.o, nm, loc, w: r.who }))
      }
      if (it.length) quiz.push({ k: q.kind, t, as, it })
    } else if (q.kind === 'list-recall') {
      const it = []
      const seen = new Set()
      for (const ch of Object.keys(pack.skeleton || {}).map(Number).sort((a, b) => a - b)) {
        for (const st of pack.skeleton[ch].steps || []) for (const l of st.lists || []) {
          if (l.items.length < 3 || l.items.length > 12) continue
          const key = `${ch}.${l.title}`
          if (seen.has(key)) continue
          seen.add(key)
          const li = l.items.map((x) => [x.k, x.at.k || segOf(x.at.ch, x.at.seg)?.o || ''])
          const f = l.items[0].at
          it.push({ id: key, t: head(ch), h: link(f.ch, f.seg), n: W(l.title), li })
        }
      }
      if (it.length) quiz.push({ k: q.kind, t, it })
    } else if (q.kind === 'chengyu-source') {
      const homes = {}
      for (const ch of Object.keys(marks).map(Number).sort((a, b) => a - b)) for (const seg of Object.keys(marks[ch]).map(Number).sort((a, b) => a - b)) {
        for (const k of arr(marks[ch][seg].open)) if (!homes[k]) homes[k] = { ch, seg }
      }
      const cards = Object.entries(pack.cards || {}).filter(([, c]) => c.chengyu?.length && c.name).sort((a, b) => (a[0] < b[0] ? -1 : 1))
      const nm = [...new Set(cards.map(([, c]) => W(c.name)))]
      const it = []
      const seen = new Set()
      for (const [key, c] of cards) for (const cy of c.chengyu) {
        const a = cy.at || homes[key]
        if (!a || seen.has(cy.text)) continue
        if (chengyuGivesAway(cy.text, c.name)) continue // 成语就是则名(或互为子串):题面即答案,不出
        seen.add(cy.text)
        const extra = cy.note ? W(cy.note) : cy.later ? `「${cy.text}」是后人概括，原文里没有这几个字` : undefined
        it.push(strip({ id: `${key}.${cy.text}`, c: cy.text, f: cy.from, e: extra, nm: W(c.name), t: head(a.ch), h: link(a.ch, a.seg) }))
      }
      if (it.length) quiz.push({ k: q.kind, t, nm, it })
    } else if (q.kind === 'gua-name') {
      const it = [...HEX].sort((a, b) => a.id - b.id).map((h) => ({ n: h.id, nm: h.name, f: h.fullName || h.name, b: h.binary }))
      quiz.push({ k: q.kind, t, it })
    }
  }
  if (quiz.length) out.q = quiz
  if (!out.r && !out.q) return { out: null, errors }
  return { out, errors }
}

// 网站上已有而相近的专页(不重做,读法页相应的节里给一个链接过去):
//   · texts.json 的 shape(论语弟子索引、孟子人物索引、诗经十五国风图、庄子寓言索引)→ 挂在 RELATED_AT 指的那一节
//   · 名句集里这本书的条目(同书目录页「名句」那一项的链接)→ 挂在「背诵」
const MINGJU = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/mingju.json'), 'utf8'))
function relatedOf(id, siteBooks) {
  const out = []
  const seen = new Set()
  for (const b of siteBooks) {
    const [corpus, slug] = b.split('/')
    if (corpus === 'yijing') continue
    const meta = textsOf(corpus).find((t) => t.slug === slug)
    if (meta?.shape?.href && !seen.has(meta.shape.href)) {
      seen.add(meta.shape.href)
      out.push({ sec: RELATED_AT[id] || 'outlines', h: meta.shape.href, label: meta.shape.label })
    }
  }
  // 周易各条的 label 是篇名(乾、系辞上……),拼不出一个按书筛的链接,不挂
  const mine = MINGJU.filter((m) => siteBooks.includes(`${m.corpus}/${m.slug}`))
  if (mine.length && id !== 'yijing') {
    const [corpus] = siteBooks[0].split('/')
    out.push({ sec: 'recite', h: `/mingju?group=${corpus}&q=${encodeURIComponent(mine[0].label.split('·')[0])}`, label: `名句集里这本书的 ${mine.length} 条` })
  }
  return out
}

/**
 * 「这是谁说的」拆片:collectDrill 的 out(who-said 带全量 it)→ { out 主分片(who-said 换成 ix + pf), parts:[{name, json}] }。
 * 遮不干净 / 凑不满四个选项的段在这里就剔掉(与页面 whoItem 同一判法),索引里的每条页面都出得了题。
 * 片按原文次序装、每片 ≤ budget 字节;片名带内容哈希,主分片的哈希随之变。
 */
export function splitWho(out, id, budget = WHO_PART_BYTES) {
  const at = out?.q?.findIndex((x) => x.k === 'who-said' && x.it)
  if (at == null || at < 0) return { out, parts: [] }
  const w = out.q[at]
  const rng = makeRng(1)
  const keep = w.it.filter((it) => whoItem(it, w, rng))
  const groups = []
  let cur = [], n = 0
  for (const it of keep) {
    const b = Buffer.byteLength(JSON.stringify(it)) + 1
    if (cur.length && n + b > budget - 16) { groups.push(cur); cur = []; n = 0 }
    cur.push(it); n += b
  }
  if (cur.length) groups.push(cur)
  const parts = groups.map((g, i) => { const json = JSON.stringify({ it: g }); return { name: `qw.${id}.${i}.${hash(json)}.json`, json } })
  const ix = []
  groups.forEach((g, i) => { for (const it of g) ix.push([it.id, it.w, i]) })
  const { it: _drop, ...head } = w
  const q = [...out.q]
  q[at] = { ...head, ix, pf: parts.map((p) => p.name) }
  return { out: { ...out, q }, parts }
}

/**
 * 全部读法包 → { errors, books, site, files:[{name, json, id}], stats, warnings } (不落盘)。
 * opts.preview:再读 PREVIEW 目录里真源还没有的书(第二轮机算预览,本地看页面用;见 PREVIEW 的注)。
 */
export function collectStudy(ids = studyIds(), { preview = false } = {}) {
  const dirOf = new Map(ids.map((id) => [id, AUTHORED]))
  if (preview) for (const id of studyIds(PREVIEW)) if (!dirOf.has(id)) { dirOf.set(id, PREVIEW); ids = [...ids, id] }
  const warnings = []
  const errors = []
  const files = []
  const readFiles = []   // 阅读页读法层的分片(§7.2;与读法页分片分开,别的脚本只认 files)
  const drillFiles = []  // 背诵与自测的分片(读法页点开了才取)
  const books = {}
  const site = {}
  const read = {}
  const stats = {}
  for (const id of ids) {
    const pack = loadStudy(id, dirOf.get(id) || AUTHORED)
    const chs = deskChapters(id)
    const siteBooks = [...new Set((chs || []).map((c) => `${c.corpus}/${c.slug}`))]
    const [corpus, slug] = (siteBooks[0] || '/').split('/')
    const meta = chs && corpus !== 'yijing' ? textsOf(corpus).find((t) => t.slug === slug) : null
    const title = id === 'zhuangzi' ? '庄子' : id === 'yijing' ? '周易' : meta?.title
    // 「← 目录」回到哪:周易回易经首页(入口在那里),其余回这本书的目录页(单页长经就是它的阅读页;庄子回内篇)
    const home = id === 'yijing' ? '/yijing' : chs ? `/${corpus}/${slug}` : null
    const r = collectOne(id, pack, { title, howto: meta?.howto, dubious: !!meta?.dubious, home, related: relatedOf(id, siteBooks), homeSingle: !!meta?.singlePage })
    errors.push(...r.errors)
    stats[id] = r.stats
    if (!r.out) continue
    // 背诵与自测(点开了才取的另一份):有就在读法页分片里记下文件名,「背诵」一节照出(只有自测、没有背诵组的书也出)
    const dr0 = collectDrill(id, pack, { title: r.out.t, dufa: r.out.p })
    errors.push(...dr0.errors)
    const sw = dr0.out ? splitWho(dr0.out, id) : { out: null, parts: [] }
    const dr = { out: sw.out }
    for (const pt of sw.parts) {
      drillFiles.push({ name: pt.name, json: pt.json, id, part: true })
      const n = Buffer.byteLength(pt.json)
      if (n > MAX_BYTES) errors.push(`${id}:「这是谁说的」分片 ${pt.name} ${(n / 1024).toFixed(0)} KB,超过上限`)
    }
    if (dr.out) {
      const dj = JSON.stringify(dr.out)
      const dn = `q.${id}.${hash(dj)}.json`
      drillFiles.push({ name: dn, json: dj, id })
      // 读法页上的入口只需组名、条数、题型;题源在 q.* 里,点开了才取。
      // 组里有并成一首的诗(键「章.起-止」)另带全组各条的键:入口上「会了几条」按条(首)算,老的一段一条记录照诗认(drill.js reciteKnown)
      r.out.drill = { f: dn, ...(dr.out.r ? { r: dr.out.r.map((g) => (g.it.some((x) => x.ss) ? [g.t, g.it.length, g.it.map((x) => x.id)] : [g.t, g.it.length])) } : {}), ...(dr.out.q ? { q: dr.out.q.map((x) => [x.k, x.t]) } : {}) }
      if (!r.out.s.includes('recite') && !forgeryOf(r.out)) {
        const at = r.out.s.findIndex((k) => k === 'xrefs' || k === 'stanzas')
        r.out.s.splice(at < 0 ? r.out.s.length : at, 0, 'recite')
      }
      const n = Buffer.byteLength(dj)
      if (n > MAX_BYTES) errors.push(`${id}:背诵与自测分片 ${(n / 1024).toFixed(0)} KB,超过上限`)
    }
    const json = JSON.stringify(webWording(r.out))
    const name = `${id}.${hash(json)}.json`
    files.push({ name, json, id })
    books[id] = { p: r.out.p, t: r.out.t, f: name, s: r.out.s, ...(r.out.kind ? { k: r.out.kind } : {}) }
    for (const b of siteBooks) site[b] = id
    const bytes = Buffer.byteLength(json)
    if (bytes > MAX_BYTES) errors.push(`${id}:分片 ${(bytes / 1024).toFixed(0)} KB,超过上限 ${MAX_BYTES / 1024} KB(网站读法页一本一片;砍目录 / 汇读的条数或拆片,别砍原文回查)`)
    else if (bytes > WARN_BYTES) warnings.push(`${id}:分片 ${(bytes / 1024).toFixed(0)} KB,离上限 ${MAX_BYTES / 1024} KB 不远了`)
    // 阅读页的读法层(§7.2):按站内书、按章分片
    const rd = collectRead(id, pack, { setKeys: new Set((r.out.sets || []).map((s) => s.key)), dufa: r.out.p })
    errors.push(...rd.errors)
    stats[id].read = rd.stats
    for (const [b, R] of Object.entries(rd.books)) {
      const parts = chunkRead(b, R)
      read[b] = parts.map((pt) => [pt.from, pt.name])
      for (const pt of parts) {
        readFiles.push({ name: pt.name, json: pt.json, id, read: b })
        const n = Buffer.byteLength(pt.json)
        if (n > MAX_BYTES) errors.push(`${b}:读法层分片 ${(n / 1024).toFixed(0)} KB,超过上限`)
      }
    }
  }
  return { errors, books, site, read, files, readFiles, drillFiles, stats, warnings }
}

/**
 * 读法包是给书桌 App 写的,我方文字里自称「书桌」(「书桌未收」「书桌不裁断」「本书桌照此呈现」五十来处)。
 * 搬到网站上改口成「本站」——两边是同一份底本、同一套口径,说法照样成立。只改我方文字:
 * 原文片段(x)、引句(q / k)、链接(h / p / home)一概不碰;真源不动,只改网站这份产物。
 */
const KEEP_KEYS = new Set(['x', 'q', 'k', 'h', 'p', 'home', 'id', 'f'])
const reword = (t) => t.replace(/本书桌/g, '本站').replace(/书桌(上|里)/g, '本站').replace(/书桌/g, '本站')
export function webWording(v, key = '') {
  if (typeof v === 'string') return KEEP_KEYS.has(key) ? v : reword(v)
  if (Array.isArray(v)) return v.map((x) => webWording(x, key))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, webWording(x, k)]))
  return v
}

/** 给 build-content-assets(og 索引 / sitemap / 搜索)与 check-links 用:新页清单。 */
export function studyPages(res = collectStudy()) {
  return Object.entries(res.books).map(([id, b]) => {
    const [corpus] = Object.entries(res.site).find(([, v]) => v === id)[0].split('/')
    return { type: 'dufa', id, site: corpus, href: b.p, title: `《${b.t}》的读法`, sections: b.s }
  })
}

export function writeStudy(res) {
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  for (const f of [...res.files, ...(res.readFiles || []), ...(res.drillFiles || [])]) fs.writeFileSync(path.join(OUT, f.name), f.json)
  const index = { v: 1, books: res.books, site: res.site, ...(res.read && Object.keys(res.read).length ? { r: res.read } : {}) }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index))
  return index
}

// —— 命令行 ——
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const preview = process.argv.includes('--preview')
  const res = collectStudy(studyIds(), { preview })
  for (const w of res.warnings) console.warn('⚠ ' + w)
  if (res.errors.length) {
    for (const e of res.errors) console.error('✗ ' + e)
    console.error(`✗ 读法包回查 ${res.errors.length} 处不中,不落盘`)
    process.exit(1)
  }
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`
  if (!process.argv.includes('--check')) {
    const index = writeStudy(res)
    console.log(`study assets: index.json ${kb(Buffer.byteLength(JSON.stringify(index)))}`)
    const readFiles = res.readFiles || []
    if (readFiles.length) {
      const big = [...readFiles].sort((a, b) => Buffer.byteLength(b.json) - Buffer.byteLength(a.json))
      const total = readFiles.reduce((s, f) => s + Buffer.byteLength(f.json), 0)
      console.log(`  阅读页读法层:${Object.keys(res.read).length} 本站内书 · ${readFiles.length} 片 · 共 ${kb(total)} · 最大 ${big.slice(0, 4).map((f) => `${f.read} ${kb(Buffer.byteLength(f.json))}`).join(' · ')}`)
    }
    const dfs = (res.drillFiles || []).filter((f) => !f.part)
    const dps = (res.drillFiles || []).filter((f) => f.part)
    if (dfs.length) {
      const big = [...dfs].sort((a, b) => Buffer.byteLength(b.json) - Buffer.byteLength(a.json))
      console.log(`  背诵与自测:${dfs.length} 本 · 共 ${kb(dfs.reduce((s, f) => s + Buffer.byteLength(f.json), 0))} · 最大 ${big.slice(0, 4).map((f) => `${f.id} ${kb(Buffer.byteLength(f.json))}`).join(' · ')}`)
    }
    if (dps.length) {
      const big = [...dps].sort((a, b) => Buffer.byteLength(b.json) - Buffer.byteLength(a.json))
      const per = {}
      for (const f of dps) per[f.id] = (per[f.id] || 0) + 1
      console.log(`  「这是谁说的」另拆:${Object.keys(per).length} 本 · ${dps.length} 片 · 共 ${kb(dps.reduce((s, f) => s + Buffer.byteLength(f.json), 0))} · 最大 ${big.slice(0, 3).map((f) => `${f.name.split('.').slice(1, 3).join('#')} ${kb(Buffer.byteLength(f.json))}`).join(' · ')} · 片数最多 ${Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join(' · ')}`)
    }
    for (const f of [...res.files].sort((a, b) => Buffer.byteLength(b.json) - Buffer.byteLength(a.json))) {
      const st = res.stats[f.id]
      console.log(`  ${f.id.padEnd(11)} ${kb(Buffer.byteLength(f.json)).padStart(9)} · 落点 ${st.refs} · ${res.books[f.id].s.join(' ')}${st.skippedSets?.length ? ` · 只作筛选钮的汇读 ${st.skippedSets.length} 组` : ''}`)
    }
  }
  const n = Object.values(res.stats).reduce((a, s) => a + s.refs, 0)
  console.log(`✓ 读法包回查全中:${res.files.length} 本,落点 ${n} 处`)
  if (preview) console.warn('⚠ --preview:public/content/study/ 里混着第二轮的机算预览,只供本地看页面;用完跑 node scripts/build-study-assets.mjs(或 npm run content:build)复原,千万别拿这份发布')
}
