// 划线的 DOM 一侧:一段一层的文字在页面上的文本节点 ↔ 字偏移、选区拆段、画用的 Range、点到哪条。
// **不改 React 管的 DOM**:只读文本节点、造 Range(交给 CSS Custom Highlight API 去画)。
// 段在页面上有两种标法:
//   ① 段容器标 data-hl-ch / data-hl-seg(ClassicReader 的 .read-para、卦页的卦辞 / 彖 / 象 / 文言),层在容器里找:
//      原文 .classic-text__original、译文 .classic-text__translation;
//   ② 层元素自己再标 data-hl-layer="o|t"(卦页六爻:爻辞、小象、两条译文四个元素交错排,没有一段一个的容器)。
import { boundaries, charToCu, cuToChar, sliceChars, trimSpan } from './hlCore.js'

export const LAYER_SEL = { o: '.classic-text__original', t: '.classic-text__translation' }
// 层里不是正文的东西(读法层从段中间插进来的节头 / 步名):不计字、不可划
export const SKIP_SEL = '[data-hl-skip], .read-sec, .read-step'

/**
 * 一层的文本节点表。节点按文档序拼起来必须与该层文字一字不差,否则返回 null(这一段不画、不可划)。
 * 诗体一句一行、分行读的对句两栏(.verse-pair)都合这一条:DOM 次序 = 左栏各行再右栏各行 = 原文次序,并排只是网格摆法,
 * 换行是 <br> / 块级 span,不出文字(hlLines.test.jsx 对着全部适合分行的章核)。
 */
export function layerMap(el, text) {
  if (!el || typeof text !== 'string' || !text) return null
  const doc = el.ownerDocument
  const w = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */)
  const nodes = []
  let acc = ''
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const sk = n.parentElement?.closest(SKIP_SEL)
    if (sk && el.contains(sk)) continue
    const v = n.nodeValue || ''
    if (!v) continue
    nodes.push({ node: n, cu: acc.length, len: v.length })
    acc += v
  }
  if (acc !== text) return null
  return { el, text, nodes, bounds: boundaries(text) }
}

/** 字偏移 a…b → Range;越界或空返回 null。 */
export function rangeOf(map, a, b) {
  if (!map || !(b > a)) return null
  const ca = charToCu(map.bounds, a), cb = charToCu(map.bounds, b)
  let sn = null, so = 0, en = null, eo = 0
  for (const x of map.nodes) {
    if (!sn && ca < x.cu + x.len) { sn = x.node; so = ca - x.cu }
    if (cb <= x.cu + x.len) { en = x.node; eo = cb - x.cu; break }
  }
  if (!sn || !en) return null
  const r = map.el.ownerDocument.createRange()
  r.setStart(sn, so)
  r.setEnd(en, eo)
  return r
}

/** DOM 里的一点(选区端点)→ 这一层里的字偏移。end:落在一个字中间时往后取整(选区终点)。 */
export function pointToChar(map, node, offset, end = false) {
  let cu = null
  const hit = map.nodes.find((x) => x.node === node)
  if (hit) cu = hit.cu + Math.min(Math.max(offset, 0), hit.len)
  else {
    // 端点落在元素上(或落在不计字的插入物里):取它之后的第一个文本节点的起点
    const r = map.el.ownerDocument.createRange()
    try { r.setStart(node, offset) } catch { return end ? map.bounds.length - 1 : 0 }
    r.collapse(true)
    const after = map.nodes.find((x) => r.comparePoint(x.node, 0) >= 0)
    cu = after ? after.cu : map.text.length
  }
  const c = cuToChar(map.bounds, cu)
  return end && map.bounds[c] < cu ? c + 1 : c
}

/**
 * 选区 → 按段、按层拆开的几截 [{ch, seg, layer, start, end, text}](同书桌:跨段跨层拆成几条)。
 * 只认 root 里标了 data-hl-seg 的段的原文 / 译文层;段号、诗头、条头这些前缀不在层里,自然剔掉;首尾空白去掉。
 * getText(ch, seg, layer) → 该层文字(数据里的那一份,用来核对页面上的字)。
 */
export function selectionPieces(range, root, getText) {
  const out = []
  if (!range || range.collapsed || !root) return out
  for (const para of root.querySelectorAll('[data-hl-seg]')) {
    if (!range.intersectsNode(para)) continue
    const ch = Number(para.dataset.hlCh), seg = Number(para.dataset.hlSeg)
    if (!Number.isInteger(ch) || !Number.isInteger(seg)) continue
    const own = para.dataset.hlLayer
    for (const layer of own ? [own] : ['o', 't']) {
      const el = own ? para : para.querySelector(LAYER_SEL[layer])
      if (!el || !range.intersectsNode(el)) continue
      const map = layerMap(el, getText(ch, seg, layer))
      if (!map) continue
      const n = map.bounds.length - 1
      const a = el.contains(range.startContainer) ? pointToChar(map, range.startContainer, range.startOffset) : 0
      const b = el.contains(range.endContainer) ? pointToChar(map, range.endContainer, range.endOffset, true) : n
      const t = a < b ? trimSpan(map.text, a, b, map.bounds) : null
      if (!t) continue
      out.push({ ch, seg, layer, start: t.start, end: t.end, text: sliceChars(map.text, t.start, t.end, map.bounds) })
    }
  }
  return out
}

/** 选区拆出的一截在页面上的 Range(浮条定位用:整个选区的外框会把整块选中的段落按钮等也算进去)。 */
export function pieceRange(root, piece, getText) {
  const el = layerEl(root, piece.ch, piece.seg, piece.layer)
  const map = el ? layerMap(el, getText(piece.ch, piece.seg, piece.layer)) : null
  return map ? rangeOf(map, piece.start, piece.end) : null
}

/** 一点是否落在 Range 画出来的框里(点已有的划线用)。 */
export function rangeHit(range, x, y, pad = 1) {
  if (!range) return false
  for (const r of range.getClientRects()) {
    if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return true
  }
  return false
}

/** 一段一层的元素(按站内章、段、层),两种标法都认;不在页面上返回 null。 */
export function layerEl(root, ch, seg, layer) {
  const at = `[data-hl-ch="${ch}"][data-hl-seg="${seg}"]`
  const own = root?.querySelector(`${at}[data-hl-layer="${layer}"]`)
  if (own) return own
  for (const para of root?.querySelectorAll(at) || []) {
    const el = para.dataset.hlLayer ? null : para.querySelector(LAYER_SEL[layer])
    if (el) return el
  }
  return null
}

/** 浏览器支持 CSS Custom Highlight API 才画(不支持的照样能划、记录不丢,只是看不见颜色)。 */
export const canPaint = () => typeof CSS !== 'undefined' && !!CSS.highlights && typeof globalThis.Highlight === 'function'
