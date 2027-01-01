// 把配图 svg 里画的卦还原成 binary,核「画的」与「写的」是不是同一卦。
// 认法:横条(宽≥2×高的 rect / 水平粗 line)按 y 分行,同一摞里一条 = 阳、左右两条 = 阴;等距六行为六画卦、三行为三画卦。
// 图里的文字(卦名或卦符)提不到画出来的这一卦即报;认不出成摞的不报。
function attrs(tag) { const o = {}; for (const m of tag.matchAll(/([a-zA-Z0-9-]+)=(?:"([^"]*)"|'([^']*)')/g)) o[m[1]] = m[2] ?? m[3]; return o }

// 阴爻中间的断口:不超过半截的六成,小图放宽到 8 个单位——再宽就是并排的两个卦了
const near = (gap, b) => gap <= Math.max(8, (b.x1 - b.x0) * 0.56)

export function stacks(svg) {
  const bars = []
  const gaps = [] // 纸色小块盖在实线中间,也是画阴爻的一种办法
  const st = [[0, 0]]
  for (const m of svg.matchAll(/<(\/?)(g|rect|line)\b([^>]*)>/g)) {
    const a = attrs(m[3]); const [dx, dy] = st[st.length - 1]
    if (m[2] === 'g') {
      if (m[1]) { if (st.length > 1) st.pop(); continue }
      const t = /translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/.exec(a.transform || ''); st.push([dx + (t ? +t[1] : 0), dy + (t ? +(t[2] || 0) : 0)])
      if (/\/$/.test(m[3])) st.pop()
      continue
    }
    if (m[1]) continue
    if (m[2] === 'rect') { const w = +a.width, h = +a.height; const ink = `${a.fill || ''};${a.style || ''}`; const isPaper = /fill:\s*(var\(--(paper|paper-raised|cinnabar-bg)\)|none|transparent)|^(var\(--paper|none|transparent)/.test(ink); if (isPaper && w >= 4 && h <= 34) gaps.push({ x0: dx + (+a.x || 0), x1: dx + (+a.x || 0) + w, y: dy + (+a.y || 0) + h / 2 }); else if (!isPaper && w >= 8 && h >= 2 && h <= 30 && w >= h * 1.15) bars.push({ x0: dx + (+a.x || 0), x1: dx + (+a.x || 0) + w, y: dy + (+a.y || 0) + h / 2, h }) }
    else { const sw = +(a['stroke-width'] || /stroke-width:\s*([\d.]+)/.exec(a.style || '')?.[1] || 1); if (a.y1 === a.y2 && sw >= 3) bars.push({ x0: dx + Math.min(+a.x1, +a.x2), x1: dx + Math.max(+a.x1, +a.x2), y: dy + +a.y1, h: sw }) }
  }
  // 同一 y 上、间隙小于自身宽度的两条并成一爻
  const rows = []
  const used = new Set()
  bars.forEach((b, i) => {
    if (used.has(i)) return
    const j = bars.findIndex((c, k) => k !== i && !used.has(k) && Math.abs(c.y - b.y) < 1.5 && Math.abs((c.x1 - c.x0) - (b.x1 - b.x0)) < 3 && ((c.x0 > b.x1 && near(c.x0 - b.x1, b)) || (b.x0 > c.x1 && near(b.x0 - c.x1, b))))
    used.add(i)
    if (j >= 0) { used.add(j); const c = bars[j]; rows.push({ x0: Math.min(b.x0, c.x0), x1: Math.max(b.x1, c.x1), y: b.y, v: '0' }) } else rows.push({ x0: b.x0, x1: b.x1, y: b.y, v: gaps.some((g) => Math.abs(g.y - b.y) < 3 && g.x0 > b.x0 + 3 && g.x1 < b.x1 - 3) ? '0' : '1' })
  })
  const groups = []
  for (const r of rows) { const g = groups.find((q) => Math.abs(q[0].x0 - r.x0) < 3 && Math.abs(q[0].x1 - r.x1) < 3); g ? g.push(r) : groups.push([r]) }
  const out = []
  for (const g of groups) {
    g.sort((p, q) => q.y - p.y) // 自下而上
    if (g.length !== 6 && g.length !== 3) continue
    const d = g.slice(1).map((r, i) => g[i].y - r.y)
    if (Math.max(...d) > Math.min(...d) * 2.2) continue // 上下卦之间许留一道空
    out.push({ n: g.length, x: (g[0].x0 + g[0].x1) / 2, y0: g[g.length - 1].y, y1: g[0].y, ys: g.map((r) => r.y), binary: g.map((r) => r.v).join('') })
  }
  return out
}

const TRI_CHARS = [...'乾兑离震巽坎艮坤']
const TRI = { 111: ['乾', '☰'], 110: ['兑', '☱'], 101: ['离', '☲'], 100: ['震', '☳'], '011': ['巽', '☴'], '010': ['坎', '☵'], '001': ['艮', '☶'], '000': ['坤', '☷'] }

// 六画卦里只画了一条横分界线的:分的必是上下卦,该在第三、四爻之间。返回画错的 [{ y, above }](above = 线上面有几爻)
export function badDividers(svg) {
  const lines = []
  const st = [[0, 0]]
  for (const m of svg.matchAll(/<(\/?)(g|line)\b([^>]*)>/g)) {
    const a = attrs(m[3]); const [dx, dy] = st[st.length - 1]
    if (m[2] === 'g') {
      if (m[1]) { if (st.length > 1) st.pop(); continue }
      const t = /translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/.exec(a.transform || ''); st.push([dx + (t ? +t[1] : 0), dy + (t ? +(t[2] || 0) : 0)])
      continue
    }
    if (!m[1] && a.y1 === a.y2 && +(a['stroke-width'] || 1) < 3) lines.push({ x0: dx + Math.min(+a.x1, +a.x2), x1: dx + Math.max(+a.x1, +a.x2), y: dy + +a.y1 })
  }
  return stacks(svg).filter((s) => s.n === 6).flatMap((s) => {
    const inside = lines.filter((l) => l.y > s.y0 - 30 && l.y < s.y1 && l.x0 < s.x && l.x1 > s.x)
    if (inside.length !== 1) return []
    const above = s.ys.filter((y) => y < inside[0].y).length
    return above === 3 ? [] : [{ y: inside[0].y, above }]
  })
}

// 图里的文字块:{ x, y, t }(x 取文字中心的估值)
function labels(svg) {
  const out = []
  const st = [[0, 0]]
  for (const m of svg.replace(/<title[\s\S]*?<\/title>/g, '').matchAll(/<(\/?)g\b([^>]*)>|<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const [dx, dy] = st[st.length - 1]
    if (m[3] === undefined) {
      if (m[1]) { if (st.length > 1) st.pop(); continue }
      const t = /translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/.exec(m[2]); st.push([dx + (t ? +t[1] : 0), dy + (t ? +(t[2] || 0) : 0)])
      continue
    }
    const a = attrs(m[3]); const t = m[4].replace(/<[^>]+>/g, '').trim(); const size = +(a['font-size'] || 14)
    const w = t.length * size * 0.9; const anchor = a['text-anchor'] || (/text-anchor:\s*(\w+)/.exec(a.style || '') || [])[1]
    out.push({ x: dx + +(a.x || 0) + (anchor === 'middle' ? 0 : anchor === 'end' ? -w / 2 : w / 2), y: dy + +(a.y || 0), t })
  }
  return out
}

/**
 * 图里每一摞横条 → { n, binary, name, ok, near }。home = 本章的卦(六画是本卦即算对)。
 *   · 图上从头到尾没提画出来的这一卦 → 错(图文不符)
 *   · 一张图画了两摞以上:各找正上、正下最近的一条标签,标签点了别的卦名而没点这一卦 → 错(两个画对调、画错其一)
 */
export function checkFigure(svg, hexagrams, home) {
  const byBin = new Map(hexagrams.map((h) => [h.binary, h]))
  const text = svg.replace(/<title[\s\S]*?<\/title>/g, '').replace(/<[^>]+>/g, ' ')
  const ls = labels(svg)
  const all = stacks(svg)
  const names6 = (t) => hexagrams.filter((h) => t.includes(String.fromCodePoint(0x4dc0 + h.id - 1)) || (TRI_CHARS.includes(h.name) ? new RegExp(`${h.name}(为|卦第| ?第)|本卦[ ·]*${h.name}`).test(t) : h.name.length > 1 ? t.includes(h.name) : new RegExp(`(^|[ ·:：「》→])${h.name}($|[ 卦·(（」䷀-䷿0-9])`).test(t)))
  const names3 = (t) => Object.entries(TRI).filter(([, v]) => v.some((c) => t.includes(c))).map(([b]) => b)
  return all.map((s) => {
    const h = s.n === 6 ? byBin.get(s.binary) : null
    const name = h ? h.name : TRI[s.binary][0]
    const said = (t) => (h ? t.includes(String.fromCodePoint(0x4dc0 + h.id - 1)) || t.includes(h.name) || (h.name === '遯' && t.includes('遁')) : TRI[s.binary].some((c) => t.includes(c)))
    let ok = h === home && h ? true : said(text)
    let near = null
    const peers = all.filter((o) => o.n === s.n)
    if (ok) {
      // 只认横向对齐、且离这一摞比离别的摞近的标签
      const gap = (l, o) => (l.y < o.y0 ? o.y0 - l.y : l.y > o.y1 ? l.y - o.y1 : 0) + Math.abs(l.x - o.x)
      const mine = ls.filter((l) => Math.abs(l.x - s.x) < 60 && (l.y < s.y0 || l.y > s.y1) && gap(l, s) < 110 && peers.every((o) => o === s || gap(l, s) <= gap(l, o)))
      const named = mine.filter((l) => (h ? names6(l.t) : names3(l.t)).length === 1)
      if (named.length && !mine.some((l) => said(l.t))) { ok = false; near = named[0].t }
    }
    return { ...s, name, ok, near }
  })
}

// ── 八卦方位图 ─────────────────────────────────────────────
// 上南下北、左东右西:从正上方起顺时针数八方
const XIANTIAN = '乾巽坎艮坤震离兑'
const HOUTIAN = '离坤兑乾坎艮震巽'
const GLYPHS = '☰☱☲☳☴☵☶☷'
const GLYPH_NAME = '乾兑离震巽坎艮坤'

/** 图里若有八卦围成一圈,八个位置必须正合先天或后天方位。返回画错的圈 [按顺时针读出的八卦]。 */
export function badCompass(svg) {
  const pts = labels(svg).flatMap((l) => {
    const names = new Set([...l.t].map((c) => (GLYPHS.includes(c) ? GLYPH_NAME[GLYPHS.indexOf(c)] : GLYPH_NAME.includes(c) ? c : '')).filter(Boolean))
    return names.size === 1 ? [{ ...l, k: [...names][0] }] : []
  })
  // 左右并排两盘:各半边分别看;一盘:整张看
  const xs = pts.map((p) => p.x); const mid = (Math.min(...xs) + Math.max(...xs)) / 2
  const bad = []
  for (const part of [pts, pts.filter((p) => p.x < mid), pts.filter((p) => p.x >= mid)]) {
    // 同一卦写了几处(名、符各一)的,位置取平均;散得太开的不是方位图
    const at = new Map()
    for (const p of part) at.set(p.k, [...(at.get(p.k) || []), p])
    if (at.size !== 8 || [...at.values()].some((v) => Math.max(...v.map((p) => Math.hypot(p.x - v[0].x, p.y - v[0].y))) > 45)) continue
    const c = [...at].map(([k, v]) => ({ k, x: v.reduce((a, p) => a + p.x, 0) / v.length, y: v.reduce((a, p) => a + p.y, 0) / v.length }))
    const cx = (Math.min(...c.map((p) => p.x)) + Math.max(...c.map((p) => p.x))) / 2; const cy = (Math.min(...c.map((p) => p.y)) + Math.max(...c.map((p) => p.y))) / 2
    const slot = c.map((p) => ({ k: p.k, a: ((Math.atan2(p.x - cx, cy - p.y) * 180) / Math.PI + 360) % 360, r: Math.hypot(p.x - cx, p.y - cy) }))
    const ring = Array(8).fill('')
    for (const s of slot) ring[Math.round(s.a / 45) % 8] += s.k
    if (slot.some((s) => s.r < 30) || ring.some((v) => v.length !== 1)) continue // 不成圈(横排、树形)
    const got = ring.join('')
    if (got !== XIANTIAN && got !== HOUTIAN) bad.push(got)
  }
  return bad
}
