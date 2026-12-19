// 划线与札记的对照表(构建期 scripts/build-zhaji-map.mjs 出 public/content/zhaji/map.json):
// 站内 {corpus, slug, ch} ↔ 书桌 {book, no},书名 / 章名 / 链接。用到才取,内存缓存;取不到一律软失败(返回 null)。

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
// 带构建号取:新包不吃 PWA 缓存里上一版的表(同 study/index.json)
const BUILD = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : ''
let promise = null

export function loadZhajiMap() {
  if (!promise) {
    promise = fetch(`${BASE}/content/zhaji/map.json${BUILD ? `?b=${encodeURIComponent(BUILD)}` : ''}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d && typeof d === 'object' && Array.isArray(d.books) ? indexZhajiMap(d) : null))
      .catch(() => null)
      .then((x) => { if (!x) promise = null; return x })   // 取不到:下次再试
  }
  return promise
}

/** 把表建成查找用的索引。 */
export function indexZhajiMap(map) {
  const bySrc = new Map()    // "corpus/slug" → {book, src}
  const byBook = new Map()   // 书桌 id → book
  for (const b of map.books || []) {
    byBook.set(b.id, b)
    for (const s of b.src || []) {
      const k = `${s.c}/${s.s}`
      if (!bySrc.has(k)) bySrc.set(k, { book: b, src: s })
    }
  }
  return { map, bySrc, byBook, hex: map.hex || {} }
}

/** 站内一章在这份表里的下标(0 起),没有 -1。 */
function chIndex(src, ch) {
  if (Array.isArray(src.chs)) return src.chs.indexOf(ch)
  return Number.isInteger(ch) && ch >= 1 && ch <= src.n ? ch - 1 : -1
}

/** 站内坐标 → 书桌坐标 {book, no};不在书桌书单里返回 null。 */
export function deskCoord(idx, corpus, slug, ch) {
  const hit = idx?.bySrc.get(`${corpus}/${slug}`)
  if (!hit) return null
  const i = chIndex(hit.src, ch)
  return i < 0 ? null : { book: hit.book.id, no: hit.src.f + i }
}

/** 一条划线(站内坐标)在札记页上的书名、章名、链接。 */
export function spotOf(idx, h) {
  const hit = idx?.bySrc.get(`${h.corpus}/${h.slug}`)
  const src = hit?.src
  const i = src ? chIndex(src, h.ch) : -1
  const unit = src?.u || '章'
  const chTitle = (i >= 0 && src.ts?.[i]) || (Number.isInteger(h.ch) ? `第 ${h.ch} ${unit}` : '')
  return {
    bookId: hit?.book.id || h.book || `${h.corpus}/${h.slug}`,
    bookTitle: hit?.book.t || h.slug || '',
    chTitle,
    href: src && i >= 0 ? spotHref(idx, src, h) : '',
  }
}

/** 站内那一处的链接:?seg= 让长章落到那一屏,?hl= 交给 searchFlash 闪被划的字,#锚 落到那一段。 */
export function spotHref(idx, src, h) {
  const q = new URLSearchParams()
  let anchor = ''
  const path0 = src.one ? src.h : `${src.h}${h.ch}`
  // 白话层(b / b:<篇键>)的段号不是原文段号:只回到那一章
  if (h.layer !== 'o' && h.layer !== 't') return path0
  if (src.c === 'yijing' && src.s === 'hexagrams') {
    anchor = hexAnchor(idx?.hex?.[String(h.ch)]?.[h.seg])
  } else {
    q.set('seg', String(h.seg))
    anchor = src.one ? `seg-${h.ch}-${h.seg}` : `p${h.seg + 1}`
  }
  if (h.text) q.set('hl', h.text)
  const qs = q.toString()
  return `${path0}${qs ? `?${qs}` : ''}${anchor ? `#${anchor}` : ''}`
}

/** 卦页部位键 → 元素 id(同 build-base-assets.mjs 的 spotAnchor)。 */
export function hexAnchor(k) {
  if (!k) return ''
  if (k === 'judgment' || k === 'tuan') return k
  if (k === 'daxiang') return 'xiang'
  if (k === 'use') return 'use'
  if (k === 'xuse') return 'use-xiaoxiang'
  let m = /^l(\d)$/.exec(k); if (m) return `line${m[1]}`
  m = /^x(\d)$/.exec(k); if (m) return `line${m[1]}-xiaoxiang`
  m = /^w(\d+)$/.exec(k); if (m) return `wenyan${m[1]}`
  return ''
}
