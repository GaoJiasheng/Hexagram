// 划线与批注(与「观象 · 书桌」同一份数据)的纯函数:偏移换算、重新定位、命中、新记录。
// 偏移按「字」(字素簇)计——书桌按 Swift Character 计数,这里用 Intl.Segmenter 对齐;没有它就退回码点(Array.from)。
// DOM 一侧(文本节点 ↔ 偏移、Range)在 hlDom.js。

export const HL_COLORS = [
  { name: '黄', fill: '#F6E2A0', fillDark: '#5A4C25', mark: '#C99A1E', markDark: '#E2C060' },
  { name: '绿', fill: '#D3E8C8', fillDark: '#2F4630', mark: '#5C9650', markDark: '#8FC583' },
  { name: '蓝', fill: '#D0E1F3', fillDark: '#2B3E55', mark: '#4C7DB4', markDark: '#86B0DE' },
  { name: '红', fill: '#F3D2D0', fillDark: '#553032', mark: '#C25B5E', markDark: '#E79296' },
]
export const clampColor = (c) => (Number.isInteger(c) ? Math.min(Math.max(c, 0), 3) : 0)
/** 网页这次只做原文 / 译文两层;别的层(白话 b、b:<篇键>)只原样保留。 */
export const WEB_LAYERS = ['o', 't']

let segmenter
function seg() {
  if (segmenter === undefined) {
    try { segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null } catch { segmenter = null }
  }
  return segmenter
}
/** 测试用:强制退回码点计数(模拟没有 Intl.Segmenter 的环境)。 */
export function _setSegmenterForTest(v) { segmenter = v }

/** 一段文字的字素切分,返回每个字在 UTF-16 里的起点(末尾再加一个总长),长度 = 字数 + 1。 */
export function boundaries(s) {
  const str = String(s ?? '')
  const out = []
  const sg = seg()
  if (sg) for (const x of sg.segment(str)) out.push(x.index)
  else { let i = 0; for (const ch of str) { out.push(i); i += ch.length } }
  out.push(str.length)
  return out
}
export const charLen = (s) => boundaries(s).length - 1

/** UTF-16 偏移 → 字数(落在一个字中间的,算到这个字之前)。 */
export function cuToChar(bounds, cu) {
  let lo = 0, hi = bounds.length - 1
  if (cu <= 0) return 0
  if (cu >= bounds[hi]) return hi
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (bounds[mid] <= cu) lo = mid; else hi = mid - 1
  }
  return lo
}
/** 字数 → UTF-16 偏移。 */
export function charToCu(bounds, c) {
  const n = bounds.length - 1
  return bounds[Math.min(Math.max(c, 0), n)]
}
/** 第 a…b 个字。越界返回 null(同 Swift 的 chars)。 */
export function sliceChars(s, a, b, bounds = boundaries(s)) {
  const n = bounds.length - 1
  if (!(a >= 0) || !(b >= a) || b > n) return null
  return String(s).slice(bounds[a], bounds[b])
}

/**
 * 划线在这一段里还对不对得上:按存下的偏移核字,对不上就在该段里找离原偏移最近的一处 text;找不到返回 null(记录照留、只是不画)。
 */
export function locate(s, h) {
  const str = String(s ?? '')
  if (!str || !h || typeof h.text !== 'string' || !h.text) return null
  const b = boundaries(str)
  if (Number.isInteger(h.start) && Number.isInteger(h.end) && sliceChars(str, h.start, h.end, b) === h.text) return { start: h.start, end: h.end }
  const len = charLen(h.text)
  let best = null
  for (let at = str.indexOf(h.text); at >= 0; at = str.indexOf(h.text, at + 1)) {
    const a = cuToChar(b, at)
    if (b[a] !== at) continue                       // 落在一个字中间(拆了字素):不算
    if (b[a + len] !== at + h.text.length) continue
    const d = Math.abs(a - (Number.isInteger(h.start) ? h.start : 0))
    if (!best || d < best.d) best = { start: a, end: a + len, d }
  }
  return best ? { start: best.start, end: best.end } : null
}

/** 去掉一截首尾的空白(选区常带上换行、空格);返回新的 {start, end} 或 null(全是空白)。 */
export function trimSpan(s, start, end, bounds = boundaries(s)) {
  let a = start, b = end
  const ws = (i) => /^\s+$/u.test(String(s).slice(bounds[i], bounds[i + 1]))
  while (a < b && ws(a)) a++
  while (b > a && ws(b - 1)) b--
  return a < b ? { start: a, end: b } : null
}

/** 新划线的 id:大写 UUID(同书桌 UUID().uuidString)。 */
export function newId() {
  const c = typeof globalThis !== 'undefined' ? globalThis.crypto : null
  if (c?.randomUUID) return c.randomUUID().toUpperCase()
  const r = new Uint8Array(16)
  if (c?.getRandomValues) c.getRandomValues(r); else for (let i = 0; i < 16; i++) r[i] = Math.floor(Math.random() * 256)
  r[6] = (r[6] & 0x0f) | 0x40; r[8] = (r[8] & 0x3f) | 0x80
  const h = [...r].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`.toUpperCase()
}

/**
 * 一次选区拆成的几段 → 几条记录(同书桌 HighlightStore.add:批注只挂在最后一条上)。
 * pieces: [{ch, seg, layer, start, end, text}];coordOf(ch) → {book, no}(书桌坐标;查不到给 null,
 * 记录照存 book '' / no 0——书桌那边不显示,网页照常画)。
 */
export function makeRecords(pieces, { corpus, slug, coordOf = () => null }, color, note = null, now = new Date()) {
  const at = now.toISOString()
  const t = typeof note === 'string' ? note.trim() : ''
  return pieces.map((p, k) => {
    const d = coordOf(p.ch) || {}
    return {
      id: newId(), book: d.book || '', corpus, slug, ch: p.ch, no: d.no || 0,
      layer: p.layer, seg: p.seg, start: p.start, end: p.end, text: p.text,
      color: clampColor(color), ...(k === pieces.length - 1 && t ? { note: t } : {}), at,
    }
  })
}

/** 按「书桌章号、站内章、段、层、起点」排(札记页与书桌记录页同序)。 */
export function compareHighlights(a, b) {
  return ((a.no || 0) - (b.no || 0)) || (a.ch - b.ch) || (a.seg - b.seg) || String(a.layer).localeCompare(String(b.layer)) || (a.start - b.start)
}
export const hasNote = (h) => typeof h?.note === 'string' && h.note.trim().length > 0
