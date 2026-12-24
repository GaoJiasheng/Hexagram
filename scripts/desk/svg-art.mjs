// 观象 · 书桌 —— 白话图(手写 SVG)压成绘图指令(docs/desk-baihua-spec.md §2.1)。
// 没有结构化记录(desk-figs)的图由打包脚本走这里:svgArt(svg) → { draw: {w, h, d, x}, warns } ;
// 遇到不认识的元素 / 属性 / 取值一律抛错(构建时报出来,不静默丢);出来的指令再与 fig-gate 的 svgTexts 对一遍字。
// App 端的解释器在 apps/desk/Desk/Baihua/SvgArt.swift,两边的指令表必须一致。
import { svgTexts } from './fig-gate.mjs'

// ── 解析 ──────────────────────────────────────────────────────────────
const decode = (s) => s
  .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&')

// 够用的 XML 解析(元素、属性、文字、注释)。同一个标签上属性写重了:照浏览器取第一个,记一条提醒;别的不合法一律抛错。
export function parseSvg(src, warns = []) {
  const root = { tag: '#root', at: {}, ch: [] }
  const st = [root]
  const re = /<!--[\s\S]*?-->|<\/([A-Za-z][\w:-]*)\s*>|<([A-Za-z][\w:-]*)((?:\s+[\w:-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|([^<]+)/gy
  let i = 0
  while (i < src.length) {
    re.lastIndex = i
    const m = re.exec(src)
    if (!m) throw new Error(`SVG 在第 ${i} 字处不合法:${src.slice(i, i + 60)}`)
    i = re.lastIndex
    if (m[1]) { const t = st.pop(); if (t.tag !== m[1]) throw new Error(`SVG 标签不配对:<${t.tag}> 遇到 </${m[1]}>`) }
    else if (m[2]) {
      const at = {}
      for (const a of m[3].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        if (a[1] in at) { warns.push(`<${m[2]}> 上属性 ${a[1]} 写了两遍(不是合法 XML;照浏览器取第一个)`); continue }
        at[a[1]] = decode(a[2] ?? a[3])
      }
      const e = { tag: m[2], at, ch: [] }
      st.at(-1).ch.push(e)
      if (!m[4]) st.push(e)
    } else if (m[5]) st.at(-1).ch.push(decode(m[5]))
  }
  if (st.length !== 1) throw new Error(`SVG 标签没收尾:<${st.at(-1).tag}>`)
  const els = root.ch.filter((c) => typeof c !== 'string')
  if (els.length !== 1 || els[0].tag !== 'svg') throw new Error('SVG 最外层应是一个 <svg>')
  return els[0]
}

// ── 样式 ──────────────────────────────────────────────────────────────
// 颜色只认站内的 CSS 变量,各给一个字母;App 按自己的主题色上色
export const COLORS = {
  '--ink': 'i', '--ink-soft': 's', '--ink-faint': 'f', '--cinnabar': 'c', '--cinnabar-bg': 'b', '--cinnabar-pure': 'u',
  '--line': 'l', '--paper-raised': 'r', '--paper': 'p', '--ochre': 'o', '--azure': 'a',
}
const INHERIT = {
  fill: 'i', 'fill-opacity': 1, stroke: 'n', 'stroke-opacity': 1, 'stroke-width': 1, 'stroke-linecap': 0, 'stroke-linejoin': 0, 'stroke-dasharray': '',
  'font-size': 16, 'font-weight': 0, 'letter-spacing': 0, 'text-anchor': 0, 'marker-start': null, 'marker-end': null,
}
const CAPS = { butt: 0, round: 1, square: 2 }, JOINS = { miter: 0, round: 1, bevel: 2 }, ANCHORS = { start: 0, middle: 1, end: 2 }
const pick = (map, name) => (v) => { if (!(v in map)) throw new Error(`${name} 的取值「${v}」不认识`); return map[v] }
const NUM = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i
export const num = (v, name) => {
  const s = String(v).trim().replace(/px$/, '')
  if (!NUM.test(s)) throw new Error(`${name} 的取值「${v}」不是数`)
  return Number(s)
}
const url = (v, name) => { const m = /^url\(\s*['"]?#([^'")]+)['"]?\s*\)$/.exec(v); if (!m) throw new Error(`${name} 的取值「${v}」不认识`); return m[1] }

function paint(v, name, ctx, inherited) {
  if (v === 'none' || v === 'transparent') return 'n'
  if (v.startsWith('url(')) return { ref: url(v, name) }
  const m = /^var\(\s*(--[\w-]+)\s*\)$/.exec(v)
  if (m && COLORS[m[1]]) return COLORS[m[1]]
  // 站内没有定义的单字母变量(写漏了):浏览器按「取继承来的值」处理,照办并提醒
  if (m && /^--[a-z]$/.test(m[1])) { ctx.warns.push(`${name} 用了没有定义的 ${m[1]},按继承来的颜色画`); return inherited }
  throw new Error(`${name} 的取值「${v}」不在颜色表里`)
}
const weight = (v) => { if (v === 'bold') return 1; if (v === 'normal') return 0; const n = num(v, 'font-weight'); return n >= 600 ? 1 : 0 }

const SETTERS = {
  fill: (v, c, p) => paint(v, 'fill', c, p.fill), stroke: (v, c, p) => paint(v, 'stroke', c, p.stroke),
  'fill-opacity': (v) => num(v, 'fill-opacity'), 'stroke-opacity': (v) => num(v, 'stroke-opacity'), 'stroke-width': (v) => num(v, 'stroke-width'),
  'stroke-linecap': pick(CAPS, 'stroke-linecap'), 'stroke-linejoin': pick(JOINS, 'stroke-linejoin'),
  'stroke-dasharray': (v) => {
    if (v === 'none') return ''
    let a = v.split(/[\s,]+/).filter(Boolean).map((x) => num(x, 'stroke-dasharray'))
    if (a.length % 2) a = [...a, ...a]
    return a.some((x) => x > 0) ? nums(a) : ''
  },
  'font-size': (v) => num(v, 'font-size'), 'font-weight': weight, 'letter-spacing': (v) => (v === 'normal' ? 0 : num(v, 'letter-spacing')),
  'text-anchor': pick(ANCHORS, 'text-anchor'),
  'marker-start': (v) => (v === 'none' ? null : url(v, 'marker-start')), 'marker-end': (v) => (v === 'none' ? null : url(v, 'marker-end')),
}
// 每种元素除样式之外认得的属性;ignore 里的看过、与画面无关
const GEOM = {
  svg: ['viewBox'], g: ['transform', 'clip-path'], text: ['x', 'y', 'transform'], tspan: ['x', 'y'],
  rect: ['x', 'y', 'width', 'height', 'rx', 'ry', 'transform'], line: ['x1', 'y1', 'x2', 'y2', 'transform'],
  circle: ['cx', 'cy', 'r', 'transform'], ellipse: ['cx', 'cy', 'rx', 'ry', 'transform'],
  path: ['d', 'transform'], polygon: ['points', 'transform'], polyline: ['points', 'transform'],
}
const IGNORE = { svg: ['xmlns', 'role', 'aria-label', 'width', 'height', 'font-family'] }

// 元素自己的样式:style 盖过同名属性。返回 { s: 继承之后的样式, opacity }
function styleOf(e, parent, ctx) {
  const own = {}
  for (const [k, v] of Object.entries(e.at)) {
    if (k === 'style' || k === 'id' || GEOM[e.tag].includes(k) || IGNORE[e.tag]?.includes(k)) continue
    own[k] = v.trim()
  }
  for (const d of (e.at.style || '').split(';')) {
    if (!d.trim()) continue
    const i = d.indexOf(':')
    if (i < 0) throw new Error(`<${e.tag}> 的 style 里「${d}」读不懂`)
    const k = d.slice(0, i).trim()
    if (IGNORE[e.tag]?.includes(k)) continue
    own[k] = d.slice(i + 1).trim()
  }
  // 书桌的图一律用宋体画,写明宋体等于没写;写别的字体(--font-sans 等)仍然报错
  if (own['font-family'] === 'var(--font-serif)') delete own['font-family']
  const s = { ...parent }
  let opacity = 1
  for (const [k, v] of Object.entries(own)) {
    if (k === 'opacity') opacity = num(v, 'opacity')
    else if (SETTERS[k]) s[k] = SETTERS[k](v, ctx, parent)
    else throw new Error(`<${e.tag}> 上的 ${k}="${v}" 不支持`)
  }
  return { s, opacity }
}

// ── 数与几何 ──────────────────────────────────────────────────────────
const fmt = (n) => {
  const r = Math.round(n * 100) / 100
  return String(Object.is(r, -0) ? 0 : r).replace(/^(-?)0\./, '$1.')
}
// 一串数:负号自己就是分隔,别处一个空格
export const nums = (a) => a.map(fmt).reduce((s, n) => (s && n[0] !== '-' ? `${s} ${n}` : s + n), '')

const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
export function matrixOf(t) {
  let m = [1, 0, 0, 1, 0, 0]
  const rest = t.replace(/([a-zA-Z]+)\s*\(([^)]*)\)/g, (_, f, args) => {
    const a = args.split(/[\s,]+/).filter(Boolean).map((x) => num(x, 'transform'))
    const rot = (deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0] }
    if (f === 'translate' && (a.length === 1 || a.length === 2)) m = mul(m, [1, 0, 0, 1, a[0], a[1] ?? 0])
    else if (f === 'scale' && (a.length === 1 || a.length === 2)) m = mul(m, [a[0], 0, 0, a[1] ?? a[0], 0, 0])
    else if (f === 'rotate' && a.length === 1) m = mul(m, rot(a[0]))
    else if (f === 'rotate' && a.length === 3) m = mul(mul(mul(m, [1, 0, 0, 1, a[1], a[2]]), rot(a[0])), [1, 0, 0, 1, -a[1], -a[2]])
    else if (f === 'matrix' && a.length === 6) m = mul(m, a)
    else throw new Error(`transform「${t}」不支持`)
    return ''
  })
  if (rest.replace(/[\s,]/g, '')) throw new Error(`transform「${t}」读不懂`)
  return m
}

// 一段圆弧 → 几段三次曲线(SVG 1.1 附录 F.6)
function arcTo(x1, y1, rx, ry, deg, large, sweep, x2, y2) {
  if (!rx || !ry) return [['l', x2, y2]]
  if (x1 === x2 && y1 === y2) return []
  rx = Math.abs(rx); ry = Math.abs(ry)
  const f = (deg * Math.PI) / 180, c = Math.cos(f), s = Math.sin(f)
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, xp = c * dx + s * dy, yp = -s * dx + c * dy
  const k = (xp / rx) ** 2 + (yp / ry) ** 2
  if (k > 1) { rx *= Math.sqrt(k); ry *= Math.sqrt(k) }
  const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp))) * (large === sweep ? -1 : 1)
  const cxp = (q * rx * yp) / ry, cyp = (-q * ry * xp) / rx
  const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2
  const a1 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx)
  let da = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - a1
  if (sweep && da < 0) da += 2 * Math.PI
  if (!sweep && da > 0) da -= 2 * Math.PI
  const n = Math.ceil(Math.abs(da) / (Math.PI / 2) - 1e-6), d = da / n, t = (4 / 3) * Math.tan(d / 4)
  const p = (x, y) => [c * rx * x - s * ry * y + cx, s * rx * x + c * ry * y + cy]
  const out = []
  for (let i = 0; i < n; i++) {
    const a = a1 + i * d, b = a + d
    const end = i === n - 1 ? [x2, y2] : p(Math.cos(b), Math.sin(b))
    out.push(['c', ...p(Math.cos(a) - t * Math.sin(a), Math.sin(a) + t * Math.cos(a)), ...p(Math.cos(b) + t * Math.sin(b), Math.sin(b) - t * Math.cos(b)), ...end])
  }
  return out
}

// 路径 → 绝对坐标的 m l c q z 五种
export function pathSegs(d) {
  const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }
  const out = []
  let x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, prev = '', i = 0
  const ws = () => { while (i < d.length && /[\s,]/.test(d[i])) i++ }
  const bad = () => { throw new Error(`路径在第 ${i} 字处读不懂:${d.slice(i, i + 24)}`) }
  const read = (flag) => {
    ws()
    const re = flag ? /[01]/y : /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y
    re.lastIndex = i
    const m = re.exec(d)
    if (!m) bad()
    i = re.lastIndex
    return Number(m[0])
  }
  ws()
  while (i < d.length) {
    let c = d[i]
    if (!(c.toUpperCase() in ARGS)) bad()
    if (!out.length && c.toUpperCase() !== 'M') bad()
    i++
    for (let first = true; ; first = false) {
      const C = c.toUpperCase(), rel = c !== C
      const a = Array.from({ length: ARGS[C] }, (_, k) => read(C === 'A' && (k === 3 || k === 4)))
      const X = (v) => (rel ? x + v : v), Y = (v) => (rel ? y + v : v)
      const smooth = (set) => (set.includes(prev) ? [2 * x - px, 2 * y - py] : [x, y])
      let e
      if (C === 'M') { e = ['m', X(a[0]), Y(a[1])]; sx = e[1]; sy = e[2]; c = rel ? 'l' : 'L' }
      else if (C === 'L') e = ['l', X(a[0]), Y(a[1])]
      else if (C === 'H') e = ['l', X(a[0]), y]
      else if (C === 'V') e = ['l', x, Y(a[0])]
      else if (C === 'C') e = ['c', X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), X(a[4]), Y(a[5])]
      else if (C === 'S') e = ['c', ...smooth('CS'), X(a[0]), Y(a[1]), X(a[2]), Y(a[3])]
      else if (C === 'Q') e = ['q', X(a[0]), Y(a[1]), X(a[2]), Y(a[3])]
      else if (C === 'T') e = ['q', ...smooth('QT'), X(a[0]), Y(a[1])]
      else if (C === 'A') { const ex = X(a[5]), ey = Y(a[6]); out.push(...arcTo(x, y, a[0], a[1], a[2], a[3], a[4], ex, ey)); e = null; x = ex; y = ey }
      else { e = ['z']; x = sx; y = sy }
      if (e) {
        out.push(e)
        if (e[0] === 'c' || e[0] === 'q') { px = e.at(-4); py = e.at(-3) }
        if (e.length > 1) { x = e.at(-2); y = e.at(-1) }
      }
      prev = C
      ws()
      if (C === 'Z' || i >= d.length || /[a-zA-Z]/.test(d[i])) break
      if (!first && !ARGS[C]) bad()
    }
  }
  return out
}
const mapSegs = (segs, m) => segs.map(([c, ...p]) => { const o = [c]; for (let i = 0; i < p.length; i += 2) o.push(...at(m, p[i], p[i + 1])); return o })
const segsStr = (segs) => segs.map(([c, ...p]) => c + nums(p)).join('')
const pointsOf = (v) => {
  const a = v.split(/[\s,]+/).filter(Boolean).map((x) => num(x, 'points'))
  if (a.length < 4 || a.length % 2) throw new Error(`points「${v.slice(0, 40)}」不成对`)
  return a
}
const K = 0.5522847498
const ellipseSegs = (cx, cy, rx, ry) => [['m', cx + rx, cy], ['c', cx + rx, cy + K * ry, cx + K * rx, cy + ry, cx, cy + ry], ['c', cx - K * rx, cy + ry, cx - rx, cy + K * ry, cx - rx, cy],
  ['c', cx - rx, cy - K * ry, cx - K * rx, cy - ry, cx, cy - ry], ['c', cx + K * rx, cy - ry, cx + rx, cy - K * ry, cx + rx, cy], ['z']]
const boxOf = (segs) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [, ...p] of segs) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]) }
  return [x0, y0, x1, y1]
}

// ── 转换 ──────────────────────────────────────────────────────────────
// siblings:同一篇白话里的其余各图。网页上 id 是整页共用的,有的图引用的箭头定义写在邻图里,自己没有就去那边找
export function svgArt(svg, siblings = []) {
  const warns = []
  const root = parseSvg(svg, warns)
  const ctx = { warns }
  const vb = (root.at.viewBox || '').split(/[\s,]+/).filter(Boolean).map((v) => num(v, 'viewBox'))
  if (vb.length !== 4 || vb[2] <= 0 || vb[3] <= 0) throw new Error(`viewBox「${root.at.viewBox ?? ''}」不对`)

  // 有 id 的定义:marker / clipPath / pattern(写在 defs 里外都算)
  const defs = {}
  const collect = (e) => { for (const c of e.ch) if (typeof c !== 'string') { if (['marker', 'clipPath', 'pattern'].includes(c.tag)) defs[c.at.id] ??= c; collect(c) } }
  collect(root)
  let borrowed = false
  const ref = (id, tag) => {
    if (!defs[id] && !borrowed) { borrowed = true; for (const o of siblings) if (o !== svg) { try { collect(parseSvg(o)) } catch { /* 那张图自己会报 */ } } }
    const e = defs[id]
    if (!e || e.tag !== tag) throw new Error(`引用的 #${id} 没有对应的 <${tag}>`)
    return e
  }

  const ops = [], xs = []
  // 画笔状态:只在变了的时候写。出栈(})时画笔不回退,App 端也是这么解释的
  const now = { f: 'i', F: '1', s: 'n', S: '1', w: '1', d: '', k: '0', j: '0', z: '16', b: '0', a: '0', e: '0' }
  const set = (k, v) => { const t = typeof v === 'number' ? fmt(v) : v; if (now[k] !== t) { now[k] = t; ops.push(k + t) } }
  const setFill = (c, a) => { set('f', c); set('F', a) }
  const setStroke = (s, a) => { set('s', s.stroke); set('S', s['stroke-opacity'] * a); set('w', s['stroke-width']); set('d', s['stroke-dasharray']); set('k', s['stroke-linecap']); set('j', s['stroke-linejoin']) }

  // off:只有平移的变换直接并进坐标;别的变换压一层 M…}
  const withTransform = (e, off, body) => {
    if (!e.at.transform) return body(off)
    const m = matrixOf(e.at.transform)
    if (Math.abs(m[0] - 1) < 1e-9 && Math.abs(m[3] - 1) < 1e-9 && Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9) return body([off[0] + m[4], off[1] + m[5]])
    const n = mul([1, 0, 0, 1, off[0], off[1]], m)
    ops.push('M' + n.map((v, i) => String(Number(v.toFixed(i < 4 ? 5 : 2))).replace(/^(-?)0\./, '$1.')).reduce((s, t) => (s && t[0] !== '-' ? `${s} ${t}` : s + t), ''))
    body([0, 0])
    ops.push('}')
  }
  const layer = (opacity, body) => {
    if (opacity >= 1) return body()
    ops.push('{' + fmt(opacity)); body(); ops.push('}')
  }

  // 一个形状:segs 是它的轮廓(平移已并),op 是短写。closed = 有没有里子可填
  const shape = (e, s, opacity, op, segs, fillable = true) => {
    const hasFill = fillable && s.fill !== 'n' && s['fill-opacity'] > 0, hasStroke = s.stroke !== 'n' && s['stroke-width'] > 0 && s['stroke-opacity'] > 0
    const mk = ['line', 'path', 'polyline', 'polygon'].includes(e.tag) ? { start: s['marker-start'], end: s['marker-end'] } : {}
    if (typeof s.stroke === 'object') throw new Error('stroke 用 url(#…) 不支持')
    const parts = (hasFill ? 1 : 0) + (hasStroke ? 1 : 0) + (mk.start ? 1 : 0) + (mk.end ? 1 : 0)
    if (!parts || opacity <= 0) return
    // 只有一样东西要画时,整体透明度直接乘进去;有几样叠着画的才另起一层
    const draw = (a) => {
      if (hasFill && typeof s.fill === 'object') { pattern(s.fill.ref, segs); if (hasStroke) { set('f', 'n'); setStroke(s, a); ops.push(op) } }
      else if (hasFill || hasStroke) {
        if (fillable) { if (hasFill) setFill(s.fill, s['fill-opacity'] * a); else set('f', 'n') }
        if (hasStroke) setStroke(s, a); else set('s', 'n')
        ops.push(op)
      }
      if (mk.start) marker(mk.start, segs, s['stroke-width'], true)
      if (mk.end) marker(mk.end, segs, s['stroke-width'], false)
    }
    if (parts === 1 && typeof s.fill !== 'object') draw(opacity); else layer(opacity, () => draw(1))
  }

  // 平铺的底纹:按轮廓剪一层,逐格画
  const pattern = (id, segs) => {
    const p = ref(id, 'pattern')
    for (const k of Object.keys(p.at)) if (!['id', 'x', 'y', 'width', 'height', 'patternUnits'].includes(k)) throw new Error(`<pattern> 的 ${k} 不支持`)
    if (p.at.patternUnits !== 'userSpaceOnUse') throw new Error('<pattern> 只支持 patternUnits="userSpaceOnUse"')
    const [px, py, w, h] = ['x', 'y', 'width', 'height'].map((k) => num(p.at[k] ?? 0, k))
    if (w <= 0 || h <= 0) throw new Error('<pattern> 的宽高不对')
    const [x0, y0, x1, y1] = boxOf(segs)
    ops.push('K' + segsStr(segs) + ';')
    for (let r = Math.floor((y0 - py) / h + 1e-9); py + r * h < y1 - 1e-9; r++) for (let c = Math.floor((x0 - px) / w + 1e-9); px + c * w < x1 - 1e-9; c++) {
      for (const k of p.ch) walk(k, INHERIT, [px + c * w, py + r * h], 'pattern')
    }
    ops.push('}')
  }

  // 箭头:把 <marker> 里的形状摆到线的端点上、转到线的方向,展开成实心多边形
  const marker = (id, segs, sw, start) => {
    const mk = ref(id, 'marker')
    for (const k of Object.keys(mk.at)) if (!['id', 'viewBox', 'refX', 'refY', 'markerWidth', 'markerHeight', 'orient', 'markerUnits'].includes(k)) throw new Error(`<marker> 的 ${k} 不支持`)
    const orient = mk.at.orient ?? '0'
    if (!['auto', 'auto-start-reverse'].includes(orient)) throw new Error(`<marker> 的 orient「${orient}」不支持`)
    const pts = []       // 端点与它旁边那个点(曲线取控制点)
    for (const [c, ...p] of segs) { if (c === 'z') throw new Error('带 z 的路径上挂箭头不支持'); for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]) }
    if (start) pts.reverse()
    const tip = pts.at(-1)
    const back = pts.findLast((p) => Math.hypot(p[0] - tip[0], p[1] - tip[1]) > 1e-6)
    if (!back) return
    let ang = Math.atan2(tip[1] - back[1], tip[0] - back[0])
    if (start && orient === 'auto') ang += Math.PI
    const mw = num(mk.at.markerWidth ?? 3, 'markerWidth'), mh = num(mk.at.markerHeight ?? 3, 'markerHeight')
    const v = mk.at.viewBox ? mk.at.viewBox.split(/[\s,]+/).map((x) => num(x, 'viewBox')) : [0, 0, mw, mh]
    const k = Math.min(mw / v[2], mh / v[3]) * (mk.at.markerUnits === 'userSpaceOnUse' ? 1 : sw)
    const c = Math.cos(ang) * k, s = Math.sin(ang) * k
    const m = mul([c, s, -s, c, tip[0], tip[1]], [1, 0, 0, 1, -num(mk.at.refX ?? 0, 'refX'), -num(mk.at.refY ?? 0, 'refY')])
    for (const e of mk.ch) {
      if (typeof e === 'string') { if (e.trim()) throw new Error('<marker> 里有字'); continue }
      if (e.tag !== 'path' || e.at.transform) throw new Error('<marker> 里只支持 <path>')
      const { s: st, opacity } = styleOf(e, INHERIT, ctx)
      if (st.stroke !== 'n' || typeof st.fill === 'object') throw new Error('<marker> 里的形状只支持实心填色')
      const g = pathSegs(e.at.d), b = boxOf(g)
      if (b[0] < v[0] - 1e-6 || b[1] < v[1] - 1e-6 || b[2] > v[0] + v[2] + 1e-6 || b[3] > v[1] + v[3] + 1e-6) throw new Error('<marker> 里的形状超出自己的画框,浏览器会剪掉一块,不支持')
      if (st.fill === 'n') continue
      setFill(st.fill, st['fill-opacity'] * opacity); set('s', 'n')
      const q = mapSegs(g, m)
      if (q.every(([x], i) => (i === 0 ? x === 'm' : i === q.length - 1 ? x === 'z' || x === 'l' : x === 'l'))) ops.push('G' + nums(q.flatMap(([, ...p]) => p)))
      else ops.push('P' + segsStr(q) + ';')
    }
  }

  // 一段 <text>:折空白、按绝对定位的 <tspan> 分块;块内换了样式的接着写(t)
  const text = (e, s0, opacity, off) => {
    const runs = []
    const visit = (n, s, o, pos) => {
      let p = pos
      for (const c of n.ch) {
        if (typeof c === 'string') { runs.push({ t: c, s, o, pos: p }); p = null; continue }
        if (c.tag === 'title') continue
        if (c.tag !== 'tspan') throw new Error(`<text> 里的 <${c.tag}> 不支持`)
        const st = styleOf(c, s, ctx)
        let q = p
        if (c.at.x !== undefined || c.at.y !== undefined) {
          q = { ...(p || {}), ...(c.at.x !== undefined ? { x: num(c.at.x, 'x') } : {}), ...(c.at.y !== undefined ? { y: num(c.at.y, 'y') } : {}) }
        }
        const before = runs.length
        visit(c, st.s, o * st.opacity, q)
        if (runs.length > before) p = null
      }
    }
    visit(e, s0, opacity, { x: num(e.at.x ?? 0, 'x'), y: num(e.at.y ?? 0, 'y') })
    let space = true
    for (const r of runs) { let o = ''; for (const c of r.t) { if (/[ \t\r\n]/.test(c)) { if (!space) o += ' '; space = true } else { o += c; space = false } } r.t = o }
    for (let i = runs.length - 1; i >= 0; i--) { if (runs[i].t.endsWith(' ')) runs[i].t = runs[i].t.slice(0, -1); if (runs[i].t) break }
    let carry = null, y = null
    for (const r of runs) {
      const pos = r.pos ? { ...(carry || {}), ...r.pos } : carry
      if (!r.t) { carry = pos; continue }          // 空的一截:位置留给后面的字
      carry = null
      if (r.s.stroke !== 'n') throw new Error(`字「${r.t.slice(0, 8)}」带描边,不支持`)
      if (typeof r.s.fill === 'object') throw new Error('字用 url(#…) 填色不支持')
      setFill(r.s.fill, r.s['fill-opacity'] * r.o); set('z', r.s['font-size']); set('b', r.s['font-weight']); set('e', r.s['letter-spacing'])
      if (pos) {
        if (pos.x === undefined) throw new Error('<tspan> 只写了 y 没写 x,不支持')
        y = pos.y ?? y
        set('a', r.s['text-anchor'])
        ops.push('T' + nums([pos.x + off[0], y + off[1]]))
      } else ops.push('t')
      xs.push(r.t)
    }
  }

  const walk = (e, s0, off, parent) => {
    if (typeof e === 'string') { if (e.trim()) { warns.push(`<${parent}> 里有裸字「${e.trim().slice(0, 12)}」(浏览器不显示)`) } return }
    if (['title', 'desc', 'defs', 'marker', 'clipPath', 'pattern'].includes(e.tag)) return
    if (!GEOM[e.tag] || e.tag === 'tspan' || (e.tag === 'svg' && parent)) throw new Error(`<${e.tag}> 不支持`)
    const { s, opacity } = styleOf(e, s0, ctx)
    const n = (k, d = 0) => num(e.at[k] ?? d, k)
    if (!['svg', 'g', 'text'].includes(e.tag) && e.ch.some((c) => (typeof c === 'string' ? c.trim() : c.tag !== 'title'))) throw new Error(`<${e.tag}> 里夹着别的东西`)
    if (e.tag === 'svg' || e.tag === 'g') {
      if (opacity <= 0) return
      return withTransform(e, off, (o) => {
        const kids = () => { for (const c of e.ch) walk(c, s, o, e.tag) }
        const inner = () => layer(opacity, kids)
        if (!e.at['clip-path']) return inner()
        const cp = ref(url(e.at['clip-path'], 'clip-path'), 'clipPath')
        const segs = cp.ch.flatMap((c) => { if (typeof c === 'string') return []; if (c.tag !== 'path' || Object.keys(c.at).some((k) => k !== 'd')) throw new Error('<clipPath> 里只支持不带样式的 <path>'); return pathSegs(c.at.d) })
        ops.push('K' + segsStr(mapSegs(segs, [1, 0, 0, 1, o[0], o[1]])) + ';'); inner(); ops.push('}')
      })
    }
    withTransform(e, off, (o) => {
      const [dx, dy] = o
      switch (e.tag) {
        case 'text': if (opacity > 0) text(e, s, opacity, o); break
        case 'rect': {
          const x = n('x') + dx, y = n('y') + dy, w = n('width'), h = n('height')
          if (w <= 0 || h <= 0) return
          const rx = Math.min(e.at.rx !== undefined ? n('rx') : n('ry'), w / 2), ry = Math.min(e.at.ry !== undefined ? n('ry') : n('rx'), h / 2)
          const segs = [['m', x, y], ['l', x + w, y], ['l', x + w, y + h], ['l', x, y + h], ['z']]
          const round = rx > 0 && ry > 0
          if (round && typeof s.fill === 'object') throw new Error('圆角框填底纹不支持')
          shape(e, s, opacity, 'R' + nums([x, y, w, h, ...(round ? (Math.abs(rx - ry) < 1e-9 ? [rx] : [rx, ry]) : [])]), segs); break
        }
        case 'circle': { const r = n('r'); if (r > 0) shape(e, s, opacity, 'C' + nums([n('cx') + dx, n('cy') + dy, r]), ellipseSegs(n('cx') + dx, n('cy') + dy, r, r)); break }
        case 'ellipse': { const rx = n('rx'), ry = n('ry'); if (rx > 0 && ry > 0) shape(e, s, opacity, 'E' + nums([n('cx') + dx, n('cy') + dy, rx, ry]), ellipseSegs(n('cx') + dx, n('cy') + dy, rx, ry)); break }
        case 'line': { const a = [n('x1') + dx, n('y1') + dy, n('x2') + dx, n('y2') + dy]; shape(e, s, opacity, 'L' + nums(a), [['m', a[0], a[1]], ['l', a[2], a[3]]], false); break }
        case 'polygon': case 'polyline': {
          const a = pointsOf(e.at.points || '').map((v, i) => v + (i % 2 ? dy : dx))
          const segs = []
          for (let i = 0; i < a.length; i += 2) segs.push([i ? 'l' : 'm', a[i], a[i + 1]])
          shape(e, s, opacity, (e.tag === 'polygon' ? 'G' : 'Y') + nums(a), segs); break
        }
        case 'path': {
          if (!e.at.d?.trim()) return
          const segs = mapSegs(pathSegs(e.at.d), [1, 0, 0, 1, dx, dy])
          const b = boxOf(segs)
          // 没写 fill 的开口路径:浏览器会填成黑色一块。横平竖直的线没有里子,无所谓
          if (e.at.fill === undefined && !/(^|;)\s*fill\s*:/.test(e.at.style || '') && s.fill === 'i' && s0 === INHERIT && b[2] - b[0] > 1 && b[3] - b[1] > 1) warns.push(`<path> 没写 fill,照浏览器填成墨色:${e.at.d.slice(0, 40)}`)
          shape(e, s, opacity, 'P' + segsStr(segs) + ';', segs); break
        }
      }
    })
  }
  walk(root, INHERIT, [-vb[0], -vb[1]], '')

  const draw = { w: vb[2], h: vb[3], d: ops.join(''), x: xs.join('\n') }
  if (xs.some((t) => t.includes('\n'))) throw new Error('图里的字带换行')
  const bad = checkDraw(draw, svg)
  if (bad) throw new Error(bad)
  return { draw, warns }
}

// ── 闸 ────────────────────────────────────────────────────────────────
// 指令拆成一条条:字母 + 参数(P / K 的参数到「;」为止)
export function drawOps(d) {
  const out = [], re = /([PK])([^;]*);|([fs])([a-z])|([FSwdkjzbaeMRLCEGYTt{}])([-\d. ]*)/gy
  let i = 0
  while (i < d.length) {
    re.lastIndex = i
    const m = re.exec(d)
    if (!m) throw new Error(`绘图指令在第 ${i} 字处不对:${d.slice(i, i + 20)}`)
    i = re.lastIndex
    out.push(m[1] ? [m[1], m[2]] : m[3] ? [m[3], m[4]] : [m[5], (m[6].match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number)])
  }
  return out
}
const COUNT = { F: [1], S: [1], w: [1], k: [1], j: [1], z: [1], b: [1], a: [1], e: [1], M: [6], R: [4, 5, 6], L: [4], C: [3], E: [4], T: [2], t: [0], '{': [1], '}': [0] }
// 返回问题(空串 = 过):指令读得回来、字一个不少一个不多、压栈配对
export function checkDraw(draw, svg) {
  const ops = drawOps(draw.d)
  const xs = draw.x ? draw.x.split('\n') : []
  let depth = 0, n = 0
  for (const [k, a] of ops) {
    if (COUNT[k] && !COUNT[k].includes(a.length)) return `绘图指令 ${k} 的参数个数 ${a.length} 不对`
    if ((k === 'G' || k === 'Y') && (a.length < 4 || a.length % 2)) return `绘图指令 ${k} 的坐标不成对`
    if ('MK{'.includes(k)) depth++
    if (k === '}' && --depth < 0) return '绘图指令的层不配对'
    if (k === 'T' || k === 't') n++
  }
  if (depth) return '绘图指令的层没收完'
  if (n !== xs.length) return `写字的指令 ${n} 条,字 ${xs.length} 段`
  if (svg === undefined) return ''          // 只核指令自身(内容包的闸手里没有原图)
  const flat = (s) => s.replace(/\s+/g, '')
  const want = flat(svgTexts(svg).join('')), got = flat(xs.join(''))
  if (want !== got) { let i = 0; while (want[i] === got[i]) i++; return `图里的字对不上:原图「${want.slice(i, i + 12)}」,指令里「${got.slice(i, i + 12)}」` }
  return ''
}
