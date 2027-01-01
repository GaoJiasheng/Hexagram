// 我的书房:一章怎样算读过、一本书读了多少(2027-01-01;规格 docs/reading-stats-plan.md §9)。
// 书桌(apps/desk Model/Stats.swift 的 learned)是同一条规则,改一边要改另一边。
//
//   读过 = 手动标过就听手动的;否则:在这一章停够 needSec(字数) 秒,并且读到过章末。
//   老记录(没有 e 这一项)没记章末,只看时长。
//   长章分屏的,每一屏单独算,读完几屏算几分之几。

/** 这么多字要停多久(秒):约每分钟 200 字,最短 15 秒、最长 3 分钟;六千字以上的长章按每六千字 3 分钟往上加。 */
export function needSec(chars) {
  if (chars > 6000) return Math.round(chars * 0.03)
  return Math.min(180, Math.max(15, Math.round(chars * 0.3)))
}

export const chapterKey = (corpus, slug, ch) => `${corpus}|${slug}|${ch}`

/** 日聚合 → 每章的凭据 Map(chapterKey → {sec, fresh, end, at, p})。fresh = 带章末记号的那部分秒数。 */
export function collect(days) {
  const out = new Map()
  for (const [k, e] of Object.entries(days || {})) {
    if (!e || typeof e !== 'object') continue
    const [, corpus, slug, ch] = k.split('|')
    if (!corpus || !slug) continue
    const id = chapterKey(corpus, slug, /^\d+$/.test(ch || '') ? ch : ch ? null : '')
    if (id.endsWith('|null')) continue            // 导读、白话的「组-序」键:不归哪一章
    const r = out.get(id) || { sec: 0, fresh: 0, end: false, at: '', p: {} }
    const sec = Number(e.sec) || 0
    r.sec += sec
    if (e.e !== undefined) { r.fresh += sec; if (e.e) r.end = true }
    if ((e.at || '') > r.at) r.at = e.at
    for (const [s, v] of Object.entries(e.p || {})) {
      if (!Array.isArray(v)) continue
      const q = r.p[s] || [0, 0]
      r.p[s] = [q[0] + (Number(v[0]) || 0), q[1] || v[1] ? 1 : 0]
    }
    out.set(id, r)
  }
  return out
}

/** 单凭阅读记录,这一章读了几成(0–1)。 */
export function measured(chars, screens, r) {
  if (!r) return 0
  const need = needSec(chars)
  if (r.sec >= need && (r.end || r.sec - r.fresh >= need)) return 1
  if (screens > 1) {
    const each = needSec(chars / screens)
    let n = 0
    for (let s = 1; s <= screens; s++) { const q = r.p[s]; if (q && q[1] && q[0] >= each) n++ }
    return n / screens
  }
  return 0
}

const sizeOf = (sizes, corpus, slug) => sizes[`${corpus}:${slug}`] || { c: [] }

/** 一段(同一 corpus/slug)逐章的成数。marks = getChapterMarks()。只有一章的单页书,老记录不带章号,归到第 1 章。 */
export function sectionStates(corpus, slug, { sizes, recs, marks }) {
  const { c, s } = sizeOf(sizes, corpus, slug)
  return c.map((chars, i) => {
    const ch = i + 1
    const m = marks[chapterKey(corpus, slug, ch)]
    if (m) return m.done ? 1 : 0
    const r = recs.get(chapterKey(corpus, slug, ch)) || (c.length === 1 ? recs.get(chapterKey(corpus, slug, '')) : null)
    return measured(chars, s?.[ch] || 1, r)
  })
}

/** 该自动记成「读过」的章(已经够条件、还没有记号的):[[key, true, at]]。 */
export function settleable(sizes, recs, marks) {
  const out = []
  for (const [id, r] of recs) {
    let [corpus, slug, ch] = id.split('|')
    const { c, s } = sizeOf(sizes, corpus, slug)
    if (!ch) { if (c.length !== 1) continue; ch = '1' }
    const chars = c[ch - 1]
    const key = chapterKey(corpus, slug, ch)
    if (chars && !marks[key] && measured(chars, s?.[ch] || 1, r) === 1) out.push([key, true, r.at || undefined])
  }
  return out
}

/** 一本书(由几段拼成)的进度。fraction 按原文字数加权。 */
export function bookProgress(book, ctx) {
  const cells = []
  let total = 0, got = 0, done = 0
  for (const sec of book.sections) {
    const states = sectionStates(sec.corpus, sec.slug, ctx)
    const { c } = sizeOf(ctx.sizes, sec.corpus, sec.slug)
    states.forEach((v, i) => {
      cells.push({ key: chapterKey(sec.corpus, sec.slug, i + 1), corpus: sec.corpus, slug: sec.slug, ch: i + 1, v })
      total += c[i]; got += c[i] * v
      if (v === 1) done++
    })
  }
  const finished = book.sections.every((x) => ctx.finished?.[`${x.corpus}:${x.slug}`])
  return { cells, chars: total, read: finished ? total : got, done, count: cells.length, finished: finished || (cells.length > 0 && done === cells.length) }
}

/** 几本书合起来读了几成(按字数)。 */
export function overall(list) {
  const total = list.reduce((n, p) => n + p.chars, 0)
  return total ? list.reduce((n, p) => n + p.read, 0) / total : 0
}

const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
/** 成数的写法:未读 / 初展卷 / 百之七 / 四成七 / 读毕。没读完不写「读毕」,读了一点不写「未读」。 */
export function cheng(f) {
  if (!(f > 0)) return '未读'
  if (f >= 1) return '读毕'
  const n = Math.min(99, Math.floor(f * 100))
  if (n < 1) return '初展卷'
  if (n < 10) return `百之${CN[n]}`
  return `${CN[Math.floor(n / 10)]}成${CN[n % 10]}`
}
/** 百分数:同一条规矩(不到头不写 100%,读了一点不写 0%)。 */
export const percent = (f) => (f >= 1 ? '100%' : f > 0 && f < 0.01 ? '不到 1%' : `${Math.floor(f * 100)}%`)
