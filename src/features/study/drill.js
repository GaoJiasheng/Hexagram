// 背诵与自测(读法包 G,docs/desk-reading-spec.md §2 G)的网站版:出题与排序的纯函数,界面在 StudyDrill.jsx。
// 规则照书桌 App(apps/desk/Desk/Model/Quiz.swift、Screens/ReciteScreen.swift 的 ReciteDeck / ReciteStore)逐条移过来:
// 切句、切上下句、遮说话人、四选一、一轮先出没会的。题源由构建期 scripts/build-study-assets.mjs 的 collectDrill 切好
// (study/q.<书 id>.<哈希>.json)。不打分排名、不提醒;「会了 / 再来」记在 storage 的 drillRecs(2026-12-07 起随登录云同步)。
// 全角标点一律写转义(CLAUDE.md 数据规则 4)。

// ── 随机 ──
/** 可定种子的随机数(mulberry32):单测用固定种子;页面用时间。返回 () → [0,1)。 */
export function makeRng(seed = Date.now()) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function shuffle(list, rng) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// ── 切句(同书桌 ReciteDeck.clauses)──
const STOPS = new Set(['，', '。', '；', '：', '？', '！', ',', '.', ';', ':', '?', '!', '\n'])
export const CLOSERS = new Set(['」', '』', '”', '’', '）', ')', '】'])
const MAJOR = new Set(['。', '；', '？', '！', '.', ';', '?', '!'])
const DUN = '、'
const WS = /\s/u
/** 标点、空白、符号:遮的时候照常显示,只遮字。 */
export const isMark = (c) => /[\p{P}\p{S}\s]/u.test(c)

/** 顿号当逗号用:全条没有逗号,有顿号,也有句末标点,且每个顿号两边的一截都不短于四个字。 */
export function dunAsComma(s) {
  if (s.includes('，') || s.includes(',') || !s.includes(DUN)) return false
  if (![...s].some((c) => c === '。' || c === '？' || c === '！' || c === '；')) return false
  const pieces = []
  let n = 0
  for (const c of s) {
    if (isMark(c)) { if (n > 0 || c === DUN) pieces.push({ n, dun: c === DUN }); n = 0 } else n++
  }
  if (n > 0) pieces.push({ n, dun: false })
  for (let i = 0; i < pieces.length; i++) {
    if (!pieces[i].dun) continue
    if (pieces[i].n < 4 || i + 1 >= pieces.length || pieces[i + 1].n < 4) return false
  }
  return true
}

/** 切句:句末与句中停顿(顿号不断,除非整条拿顿号当逗号);空白隔开的韵文句一段空白算一处停顿;收引号归上一句。 */
export function clauses(s) {
  const dun = dunAsComma(s)
  const out = []
  let cur = ''
  let cut = false
  for (const ch of s) {
    if (cut && !CLOSERS.has(ch) && !WS.test(ch)) { if (cur) out.push(cur); cur = ''; cut = false }
    cur += ch
    if (STOPS.has(ch) || (dun && ch === DUN) || (WS.test(ch) && /\S/u.test(cur))) cut = true
  }
  if (cur.trim()) out.push(cur)
  return out
}

const lastNonCloser = (c) => { const t = [...c.trim()]; for (let i = t.length - 1; i >= 0; i--) if (!CLOSERS.has(t[i])) return t[i]; return null }
/**
 * 一条切成上句与下文(同书桌 QuizMaker.splitLine):上句到第一个句号 / 分号 / 问号 / 叹号为止;中间没有这样的停顿、
 * 前后两半对仗(句数成双、逐句字数一样)的从中间切,否则上句只取第一句。冒号收尾的引子并进上句。切不开返回 null。
 */
export function splitLine(s) {
  const cl = clauses(String(s).trim())
  let u = 0
  while (u < cl.length - 1 && (lastNonCloser(cl[u]) === '：' || lastNonCloser(cl[u]) === ':')) u++
  const m = cl.findIndex((c, i) => i >= u && MAJOR.has(lastNonCloser(c)))
  if (m >= 0 && m < cl.length - 1) u = m
  else {
    const body = cl.slice(u)
    const n = body.length
    if (n >= 4 && n % 2 === 0) {
      const len = body.map((c) => [...c].filter((x) => !isMark(x)).length)
      if (len.slice(0, n / 2).join(',') === len.slice(n / 2).join(',')) u += n / 2 - 1
    }
  }
  if (u + 1 >= cl.length) return null
  const lower = cl.slice(u + 1).join('').trim()
  if (!lower) return null
  return { upper: cl.slice(0, u + 1).join('').trim(), lower }
}

// ── 数字 ──
const DIG = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
/** 1–99 → 汉字(十二、二十、三十五)。 */
export function cn(n) {
  if (n < 10) return DIG[n]
  const t = Math.floor(n / 10), o = n % 10
  return `${t === 1 ? '' : DIG[t]}十${o ? DIG[o] : ''}`
}
/** 「五事」五项 →「五事是哪五事?」;题名里没有这个数的 →「…是哪九项?」(同书桌 listQuestion)。 */
export function listQuestion(title, count) {
  const n = cn(count)
  const at = title.lastIndexOf(n)
  if (at >= 0) {
    const tail = title.slice(at + n.length)
    if (tail && ![...tail].some(isMark)) return `${title}是哪${n}${tail}？`
  }
  return `${title}是哪${n}项？`
}

/** 正确项 + 三个互不相同的干扰项打乱成四项;凑不满返回 null。项是 {text, b?}。 */
export function makeChoices(right, pool, rng) {
  const seen = new Set([right.text])
  const picks = []
  for (const c of pool) { if (picks.length >= 3) break; if (!seen.has(c.text)) { seen.add(c.text); picks.push(c) } }
  if (picks.length < 3) return null
  const all = shuffle([...picks, right], rng)
  return { choices: all, answer: all.indexOf(right) }
}

// ── 遮说话人(同书桌 maskSpeaker)──
export const MASK = '□'
const SAY_VERBS = new Set([...'曰问对谓言语请吿告叹喟然于'])
// k 里找不到名字时只遮动词前那一截(主语的位置)。动词以后是受话人:「说燕文侯曰」「帝谓张弘策曰」「辞于荀卿曰」——
// 此前把动词以外的字全遮,遮成了受话人(长短经,2026-12-07 第一轮复走);说话人的名字若在段里别处,下面整段照遮。
const STOP_VERBS = new Set([...SAY_VERBS, ...'说谢见遗戒呼呈辞让劝谏召命令诣喻责称'])
/** 把说话人遮掉:各处 k 里的人名(名字 / 别称 / 短称,长的优先)遮成等长方块;k 里找不到名字的遮掉第一个动词之前的字(主语);段里别处的名字与两字以上的别称一并遮。 */
export function maskSpeaker(text, says, name, short, aliases = []) {
  const cs = [...text]
  const hide = new Array(cs.length).fill(false)
  const ranges = (s, from, to) => {
    const p = [...s]
    const out = []
    if (!p.length || to - from < p.length) return out
    let i = from
    while (i + p.length <= to) {
      let ok = true
      for (let j = 0; j < p.length; j++) if (cs[i + j] !== p[j]) { ok = false; break }
      if (ok) { out.push([i, i + p.length]); i += p.length } else i++
    }
    return out
  }
  const tokens = [name, ...aliases, short].filter(Boolean).sort((a, b) => [...b].length - [...a].length)
  for (const [k, n = 1] of says) {
    const r = ranges(k, 0, cs.length)[n - 1]
    if (!r) continue
    let t = null
    for (const tk of tokens) { const hit = ranges(tk, r[0], r[1])[0]; if (hit) { t = hit; break } }
    if (t && t[1] - t[0] >= 2) for (let i = t[0]; i < t[1]; i++) hide[i] = true
    else for (let i = r[0]; i < r[1] && !STOP_VERBS.has(cs[i]); i++) if (!isMark(cs[i])) hide[i] = true
  }
  for (const tk of [name, ...aliases].filter((x) => x && [...x].length >= 2)) for (const [a, b] of ranges(tk, 0, cs.length)) for (let i = a; i < b; i++) hide[i] = true
  return cs.map((c, i) => (hide[i] ? MASK : c)).join('')
}

// ── 出题 ──
const textOf = (it) => it.o ?? (it.pg || []).map((x) => x[0]).join('')
/**
 * 一种题这本书能出的全部题目。q = 分片 q[] 的一项;D = 整个分片;返回 { items, why }。
 * 题:{ id 记录键, kind, head 出处, prompt 题面, question 问句, choices?:[{text, b?}], answer, list?:[{k, line}],
 *      source 答后原文, extra?, h 去原文, figure? 题面卦画, figureChoices? 选项画卦画, context?/contextKey?, cap? }
 */
export function makeBank(q, D, rng) {
  if (!q) return { items: [], why: '没有这种题' }
  switch (q.k) {
    case 'next-line': {
      const g = D.r?.[q.r]
      if (!g) return { items: [], why: '没有背诵组' }
      const es = []
      const seen = new Set(), lowers = new Set()
      let single = 0
      // 并成一首的诗(ss = 诗身各段)仍按段出题,键「章.段」照旧(同书桌 QuizMaker.nextLine 按落点逐条)
      for (const it of g.it.flatMap((x) => (x.ss ? x.ss.map((s) => ({ ...s, t: x.t })) : [x]))) {
        const t = textOf(it)
        const sp = splitLine(t)
        if (!sp) { single++; continue }
        if (seen.has(it.id) || lowers.has(sp.lower)) continue
        seen.add(it.id); lowers.add(sp.lower)
        es.push({ ...sp, it, full: t })
      }
      const items = []
      for (const e of es) {
        const near = shuffle(es.filter((x) => x.it.id !== e.it.id && x.upper !== e.upper), rng)
          .map((x, i) => [x, i]).sort((a, b) => Math.abs([...a[0].lower].length - [...e.lower].length) - Math.abs([...b[0].lower].length - [...e.lower].length) || a[1] - b[1])
          .slice(0, 8).map(([x]) => x)
        const ch = makeChoices({ text: e.lower }, shuffle(near, rng).map((x) => ({ text: x.lower })), rng)
        if (!ch) continue
        items.push({ id: e.it.id, kind: q.k, head: e.it.t, prompt: e.upper, question: '下一句是？', ...ch, source: e.full, h: e.it.h })
      }
      let why = null
      if (single) why = `「${g.t}」里 ${single} 条只有一句，切不出上下句，不出题`
      if (!items.length) why = `「${g.t}」里凑不出四个互不相同的下文`
      return { items, why }
    }
    case 'who-said': {
      // 分片的(q.ix + q.pf,构建期已剔掉遮不干净的段):题库先是一串「桩」{id, cap, p},一轮挑定了再取那几片、hydrateWho 补全
      if (q.ix) {
        const items = q.ix.map(([id, w, p]) => ({ id, kind: q.k, cap: w, p }))
        return { items, why: items.length ? null : '没有只有一人开口的段' }
      }
      const items = []
      let dropped = 0
      for (const it of q.it || []) {
        const x = whoItem(it, q, rng)
        if (x) items.push(x); else dropped++
      }
      return { items, why: !items.length ? '没有只有一人开口的段' : dropped ? `${dropped} 段遮不干净，不出题` : null }
    }
    case 'whom': {
      const items = []
      for (const it of q.it || []) {
        const loc = shuffle(it.loc || [], rng)
        const pool = [...loc, ...shuffle((q.as || []).filter((x) => x !== it.nm && !loc.includes(x)), rng)]
        const ch = makeChoices({ text: it.nm }, pool.map((text) => ({ text })), rng)
        if (!ch) continue
        items.push({ id: it.id, kind: q.k, head: it.t, prompt: `「${it.k}」`, question: '这句话是答谁的？', ...ch, source: it.o, context: it.o, contextKey: it.k, h: it.h, cap: it.w })
      }
      if (items.length < 12) return { items: [], why: `题源只有 ${items.length} 条，不足 12 条` }
      return { items, why: null }
    }
    case 'list-recall': {
      const items = (q.it || []).map((it) => ({ id: it.id, kind: q.k, head: it.t, prompt: listQuestion(it.n, it.li.length), question: '', list: it.li.map(([k, line]) => ({ k, line })), source: '', h: it.h }))
      return { items, why: items.length ? null : '没有 3–12 项的列举' }
    }
    case 'chengyu-source': {
      const items = []
      for (const it of q.it || []) {
        if (chengyuGivesAway(it.c, it.nm)) continue
        const ch = makeChoices({ text: it.nm }, shuffle(q.nm || [], rng).map((text) => ({ text })), rng)
        if (!ch) continue
        items.push({ id: it.id, kind: q.k, head: it.t, prompt: `「${it.c}」`, question: '出自哪一则？', ...ch, source: it.f, extra: it.e, h: it.h })
      }
      return { items, why: items.length ? null : '说明卡里没有成语' }
    }
    case 'gua-name': {
      const gs = q.it || []
      const TRI = { '111': '乾', '110': '兑', '101': '离', '100': '震', '011': '巽', '010': '坎', '001': '艮', '000': '坤' }
      const items = []
      for (const g of gs) {
        const lo = g.b.slice(0, 3), up = g.b.slice(3)
        const same = shuffle(gs.filter((x) => x.n !== g.n && (x.b.slice(3) === up || x.b.slice(0, 3) === lo)), rng)
        const rest = shuffle(gs.filter((x) => x.n !== g.n && !same.includes(x)), rng)
        const right = { text: g.nm, b: g.b }
        const ch = makeChoices(right, [...same, ...rest].map((x) => ({ text: x.nm, b: x.b })), rng)
        if (!ch) continue
        const byFigure = rng() < 0.5
        items.push({ id: String(g.n), kind: q.k, head: `第${cn(g.n)}卦`, prompt: byFigure ? '' : g.nm, figure: byFigure ? g.b : null,
          question: byFigure ? '这是哪一卦？' : `哪一个是「${g.nm}」的卦画？`, ...ch, figureChoices: !byFigure,
          source: g.f, extra: `上卦${TRI[up] || ''} · 下卦${TRI[lo] || ''}`, h: `/hexagram/${g.n}` })
      }
      return { items, why: items.length ? null : '没有卦' }
    }
    default:
      return { items: [], why: `不认识的题型「${q.k}」` }
  }
}

/**
 * 「成语出自哪一则」:成语与则名相同或互为子串(庖丁解牛 / 庖丁解牛、呆若木鸡 / 木鸡)时题面就是答案,这条不出题。
 * 构建期(scripts/build-study-assets.mjs)按同一条规则先剔,这里再兜一次;书桌 Quiz.swift 的 chengyu() 照此口径。
 */
export function chengyuGivesAway(text, name) {
  if (!text || !name) return false
  return text.includes(name) || name.includes(text)
}

/** 「这是谁说的」一条题源 → 题;遮不干净或凑不满四个选项返回 null。 */
export function whoItem(it, q, rng) {
  const masked = maskSpeaker(it.o, it.s, it.nm, it.sh, it.al || [])
  if (masked.includes(it.nm) || masked === it.o) return null
  const others = (q.top || []).filter((x) => x !== it.nm)
  const pool = [...shuffle(others.slice(0, 10), rng), ...others.slice(10)]
  const ch = makeChoices({ text: it.nm }, pool.map((text) => ({ text })), rng)
  if (!ch) return null
  return { id: it.id, kind: q.k, head: it.t, prompt: masked, question: '这是谁说的？', ...ch, source: it.o, h: it.h, cap: it.w }
}

/**
 * 分片的「这是谁说的」:一轮里还是桩的(没有 prompt)按 p 取所在分片(load(文件名) → {it:[…]}),补成题;已是题的原样留。
 * 取不到或补不成的那几道丢掉(软失败)。返回新数组,次序同 round。
 */
export async function hydrateWho(round, q, rng, load) {
  const need = [...new Set(round.filter((x) => x.prompt == null).map((x) => x.p))]
  const byId = new Map()
  await Promise.all(need.map(async (p) => {
    const d = await load(q.pf?.[p])
    for (const it of d?.it || []) byId.set(it.id, it)
  }))
  const out = []
  for (const x of round) {
    if (x.prompt != null) { out.push(x); continue }
    const raw = byId.get(x.id)
    const it = raw ? whoItem(raw, q, rng) : null
    if (it) out.push(it)
  }
  return out
}

// ── 记录与次序 ──
/** 现在算不算会:点过「会了」,且之后没再点「再来」。 */
export const isKnown = (r) => !!r && r.n > 0 && !(r.again && (!r.last || r.again > r.last))
const touched = (r) => Math.max(r?.last || 0, r?.again || 0)

/** 一轮自测:先出「还不会」的,再出没做过的,各自打乱;会了的按最久没碰的排后面。取前 size 题,同一类(cap)不超过四成。 */
export function makeRound(items, recs = {}, rng, size = 10) {
  const wrong = items.filter((x) => recs[x.id] && !isKnown(recs[x.id]))
  const fresh = items.filter((x) => !recs[x.id])
  const known = items.map((x, i) => [x, i]).filter(([x]) => isKnown(recs[x.id])).sort((a, b) => touched(recs[a[0].id]) - touched(recs[b[0].id]) || a[1] - b[1]).map(([x]) => x)
  const ordered = [...shuffle(wrong, rng), ...shuffle(fresh, rng), ...known]
  const n = Math.min(size, items.length)
  const limit = Math.max(1, Math.floor(n * 0.4))
  const used = new Map()
  const out = []
  for (const it of ordered) {
    if (out.length >= n) break
    if (it.cap) { const u = used.get(it.cap) || 0; if (u >= limit) continue; used.set(it.cap, u + 1) }
    out.push(it)
  }
  return out
}

/**
 * 并成一首的诗(背诵卡键「章.起-止」,同书桌 ReciteDeck.wholePoems)此前是一段一条:那些老键「章.起」…「章.止」。
 * 别的键(「章」「章.段」「章.段.k」)没有老键,返回 []。
 */
export function legacyKeys(id) {
  const m = /^(\d+)\.(\d+)-(\d+)$/.exec(String(id))
  if (!m) return []
  const out = []
  for (let s = Number(m[2]); s <= Number(m[3]); s++) out.push(`${m[1]}.${s}`)
  return out
}

/**
 * 一张背诵卡的记录(同书桌 ReciteStore.rec):有自己键的用它;没有的看老键——全都有、全都会了才算会(时刻取最晚那条),
 * 有一些没会或没全的算「再来」;一条老记录都没有返回 undefined(没碰过)。
 */
export function recOf(id, recs = {}) {
  if (recs[id]) return recs[id]
  const lg = legacyKeys(id)
  const olds = lg.map((k) => recs[k]).filter(Boolean)
  if (!olds.length) return undefined
  const t = Math.max(...olds.map(touched))
  if (olds.length === lg.length && olds.every(isKnown)) return { n: 1, last: t }
  return { n: 0, again: t }
}

/**
 * 读法页入口上「会了几条」。ids = 这一组各条的键(分片 drill.r 的第三项,组里有并成一首的诗才带):有就逐条按 recOf 数,
 * 与背诵浮层里的计数一致;没有(一段 / 一章一条的组)照旧数这一组里会了的记录。
 */
export function reciteKnown(recs = {}, ids = null) {
  if (!ids) return Object.values(recs).filter(isKnown).length
  return ids.filter((id) => isKnown(recOf(id, recs))).length
}

/** 背诵这一轮的次序:没会的在前(没碰过的最先,其余按最久没过的),会了的按最久没复习的排后面(同书桌 ReciteStore.order)。 */
export function reciteOrder(cards, recs = {}) {
  const r = (c) => recOf(c.id, recs)
  const byAge = (xs) => xs.map((x, i) => [x, i]).sort((a, b) => touched(r(a[0])) - touched(r(b[0])) || a[1] - b[1]).map(([x]) => x)
  const fresh = cards.filter((c) => !r(c))
  const pending = cards.filter((c) => r(c) && !isKnown(r(c)))
  const known = cards.filter((c) => isKnown(r(c)))
  return [...fresh, ...byAge(pending), ...byAge(known)]
}

/** 一句按遮法显示:mode 'first' 只留首字,'prev' 整句遮;返回 [{c, hide}](标点、空白都留着)。 */
export function maskClause(s, mode) {
  let first = true
  return [...s].map((c) => {
    if (isMark(c)) return { c, hide: false }
    if (mode === 'first' && first) { first = false; return { c, hide: false } }
    first = false
    return { c, hide: true }
  })
}

/** 记录分组键:背诵按组、自测按题型(接下句另带背诵组名),与书桌同形。 */
export const reciteKey = (book, group) => `${book}|recite|${group}`
export const quizKey = (book, q, D) => `${book}|${q.k}${q.k === 'next-line' && D?.r?.[q.r] ? `|${D.r[q.r].t}` : ''}`

// ── 触屏手势(背诵)──
// 左滑 → 显出下一句,右滑 → 收回一句;上滑 →「会了」,下滑 →「再来一遍」。按钮与键盘照旧。
export const SWIPE_MIN = 48       // 至少滑这么远(px)
export const SWIPE_RATIO = 1.5    // 主方向要比另一方向长这么多倍,斜着划的不算
export const SWIPE_MAX_MS = 900   // 按住太久再挪的不算(多半是在选字 / 犹豫)
/** 一次触摸的位移 → 'left' | 'right' | 'up' | 'down' | null(不算手势,当点按或忽略)。dx 向右为正,dy 向下为正。 */
export function swipeDir(dx, dy, ms = 0) {
  if (ms > SWIPE_MAX_MS) return null
  const ax = Math.abs(dx), ay = Math.abs(dy)
  if (ax >= SWIPE_MIN && ax >= ay * SWIPE_RATIO) return dx < 0 ? 'left' : 'right'
  if (ay >= SWIPE_MIN && ay >= ax * SWIPE_RATIO) return dy < 0 ? 'up' : 'down'
  return null
}
