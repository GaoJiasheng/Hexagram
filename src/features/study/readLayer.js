// 阅读页的读法层(docs/desk-reading-spec.md §7.2):书桌读法包里能叠在正文上的几样——说话人、节的起止、段名、
// 论证骨架的步、段旨、叠章——按站内书、按章出的轻量分片(scripts/build-study-assets.mjs 的 collectRead / chunkRead)。
// 只在进了阅读页、本书有读法层、设置里开着时才取;取当前章所在那一片,内存缓存,**一律软失败**(取不到就什么都不叠)。
import { useEffect, useSyncExternalStore } from 'react'
import { loadStudyIndex, loadStudyFile } from './studyData.js'

// 没标注的章给的空 C / 空说话人表用同一个冻结对象:单页长经按章 memo(ClassicReader),每次给新 {} 会让那一章每回都重渲染
const EMPTY_C = Object.freeze({})
const EMPTY_SP = Object.freeze({})
let index          // undefined = 还没取;null = 取不到
const got = new Map()   // 文件 → 分片(或 null)
let version = 0
const listeners = new Set()
const bump = () => { version += 1; listeners.forEach((f) => f()) }
const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f) }

/** index.r 里一本书的片表 [[首章, 文件]…](按章升序)→ 第 ch 章在哪一片;没有返回 null。 */
export function fileForChapter(list, ch) {
  if (!list?.length) return null
  let f = null
  for (const [from, file] of list) { if (Number(ch) >= from) f = file; else break }
  return f
}

/**
 * 钩子:{corpus, slug} 这本书 nos 这几章的读法层。返回 null(没开 / 没有 / 还没到手)或
 *   { at(no) → { C 这一章的数据, sp 说话人表, p 读法页路径 } | null }
 * Hook 照常在组件顶上调(不在任何提前 return 之后);enabled 为假时不取、返回 null。
 */
export function useReadLayer(corpus, slug, nos, enabled) {
  useSyncExternalStore(subscribe, () => version, () => 0)
  const b = corpus && slug ? `${corpus}/${slug}` : null
  const key = (nos || []).join(',')
  useEffect(() => {
    if (!enabled || !b) return
    loadStudyIndex().then((idx) => {
      const first = index === undefined
      index = idx || null
      const files = [...new Set((nos || []).map((n) => fileForChapter(index?.r?.[b], n)).filter((f) => f && !got.has(f)))]
      if (!files.length) { if (first) bump(); return }
      return Promise.all(files.map((f) => loadStudyFile(f).then((d) => { got.set(f, d && typeof d === 'object' ? d : null) }))).then(bump)
    }).catch(() => {})
  }, [enabled, b, key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!enabled || !b || !index?.r?.[b]) return null
  const list = index.r[b]
  const pts = () => { for (const [, f] of list) { const d = got.get(f); if (d?.pt) return d.pt } return null }
  return {
    // 这一章的读法层;分片到了而这一章没有标注的,有筛读路径的书给一个空的 C(页面据 pt 判断这一章在不在路径上),否则 null
    at(no) {
      const d = got.get(fileForChapter(list, no))
      const C = d?.ch?.[String(no)]
      if (C) return { C, sp: d.sp || EMPTY_SP, p: d.p, pt: d.pt || null }
      return d?.pt ? { C: EMPTY_C, sp: d.sp || EMPTY_SP, p: d.p, pt: d.pt } : null
    },
    /** 书级的筛读路径 [{k, t, n?, c:[章…]}](哪一片到手就取哪一片的;都一样) */
    get paths() { return pts() },
  }
}

/** k 在 s 里第 n 次(1 起)出现的位置;没有 -1(与构建期同一条)。 */
export function nthIndex(s, k, n = 1) {
  let at = -1
  for (let i = 0; i < n; i++) { at = s.indexOf(k, at + 1); if (at < 0) return -1 }
  return at
}

/**
 * 一段的读法层怎么叠(纯函数,渲染与单测共用)。
 *   L = useReadLayer().at(no);i 段下标;text 该段原文;first = 这一段是不是这一屏的第一段(续节头只在屏首出)
 *   opt = { says, sections, gist }(三个开关)
 * 返回 { heads:[{type:'sec', x, cont?} | {type:'step', n, t, g}], label, gist, rule, marks:[…], inserts:[{at, key, type, …}] }
 */
export function planPara(L, i, text, first, opt) {
  const out = { heads: [], label: null, gist: null, rule: false, ruleFrom: false, marks: [], inserts: [] }
  if (!L) return out
  const { C, sp } = L
  const t = String(text || '')
  if (opt.sections) {
    for (const x of C.x || []) {
      const starts = x.s && x.f === i
      if (starts && x.hd) {
        const at = x.k ? t.indexOf(x.k) : 0
        if (at > 0) out.inserts.push({ at, key: `sec-${x.n}-${at}`, type: 'sec', x })
        else out.heads.push({ type: 'sec', x })
      } else if (first && x.hd && x.f <= i && i <= x.t && !starts) {
        out.heads.unshift({ type: 'sec', x, cont: true })
      }
      // 左侧细线:从段中间起的节(k 在段中)只从 k 处画起(ruleFrom,页面量出 k 处节头的位置),整段在节里的才整段画
      if (x.r && x.f <= i && i <= x.t) {
        const mid = starts && x.hd && x.k && t.indexOf(x.k) > 0
        if (mid) out.ruleFrom = true
        else out.rule = true
      }
    }
    if (out.rule) out.ruleFrom = false
    if (C.lr?.includes(i)) out.rule = true
    ;(C.st || []).forEach(([seg, title, g, k, lists], j) => {
      if (seg !== i) return
      const at = k ? t.indexOf(k) : 0
      const step = { type: 'step', n: j + 1, t: title, g: g || '', ...(lists?.length ? { lists } : {}) }
      if (at > 0) out.inserts.push({ at, key: `step-${j}`, ...step })
      else out.heads.push(step)
    })
    if (C.l?.[i]) out.label = C.l[i]
  }
  if (opt.gist && C.g?.[i]) {
    // 步旨回落自段旨的(步上没写 gist),同一句不在步名行与段旨行各出一遍
    const dup = [...out.heads, ...out.inserts].some((h) => h.type === 'step' && h.g === C.g[i])
    if (!dup) out.gist = C.g[i]
    // 节旨就是这一段的段旨(孟子各章):段旨行已经写出来了,节头不再给「节旨」钮
    if (!dup) for (const h of out.heads) if (h.type === 'sec' && !h.cont && h.x.b === C.g[i]) h.hideBrief = true
  }
  if (opt.says) {
    for (const [k, n, who] of C.s?.[i] || []) {
      const at = nthIndex(t, k, n || 1)
      if (at < 0) continue
      const s = sp[who] || {}
      const cls = `read-say${s.k === 'b' ? ' read-say--cite' : ''}`
      const title = s.k === 'b' ? `引书：${s.n || who}` : s.h ? `${s.n || who} · 看这个人在全书说的话` : s.n || undefined
      out.marks.push({ start: at, end: at + k.length, cls, ...(s.n ? { name: s.n } : {}), ...(s.h ? { href: s.h } : {}), ...(title ? { title } : {}) })
    }
  }
  return out
}

/**
 * 叠章对照(诗经):各章 → 行 → 字,标出这一章与「最像它的那一章」不同的字。stanzas = [[原文…](一章的几段)…]。
 * 候选 = 行数相同的章;一行两章字数相同的逐字比,不同的按最长公共子序列比。相同的字占不到一半的不算叠(关雎首章),整章不标。
 * 返回 [{ lines:[[{c, d:换了?}…]…], solo:没有可对照的章 }]。
 */
export function stanzaDiff(stanzas) {
  const split = (s) => s.split(/(?<=[，。；！？：、])/).map((x) => x.trim()).filter(Boolean)
  const rows = stanzas.map((paras) => paras.flatMap((p) => split(p)).map((l) => [...l]))
  const isPunct = (c) => /[，。；！？：、]/.test(c)
  const lcsKeep = (a, b) => {
    const n = a.length, m = b.length
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
    for (let x = n - 1; x >= 0; x--) for (let y = m - 1; y >= 0; y--) dp[x][y] = a[x] === b[y] ? dp[x + 1][y + 1] + 1 : Math.max(dp[x + 1][y], dp[x][y + 1])
    const keep = new Array(n).fill(false)
    let x = 0, y = 0
    while (x < n && y < m) { if (a[x] === b[y]) { keep[x] = true; x++; y++ } else if (dp[x + 1][y] >= dp[x][y + 1]) x++; else y++ }
    return keep
  }
  // 一章对另一章:每行每字「对得上吗」
  const keepVs = (a, b) => a.map((line, li) => (line.length === b[li].length ? line.map((c, ci) => c === b[li][ci]) : lcsKeep(line, b[li])))
  return rows.map((r, i) => {
    let best = null, score = 0
    const total = r.reduce((n, l) => n + l.filter((c) => !isPunct(c)).length, 0) || 1
    rows.forEach((o, j) => {
      if (j === i || o.length !== r.length) return
      const k = keepVs(r, o)
      const same = r.reduce((n, l, li) => n + l.filter((c, ci) => !isPunct(c) && k[li][ci]).length, 0) / total
      if (same > score) { score = same; best = k }
    })
    const solo = !best || score < 0.5
    return { lines: r.map((l, li) => l.map((c, ci) => ({ c, d: !solo && !isPunct(c) && !best[li][ci] }))), solo }
  })
}

/**
 * 筛读(规格 §2 H):路径 key 在第 no 章怎么落。L = useReadLayer().at(no)。
 * 返回 null(没这条路径 / 没数据)或 { path, whole 整章在路径上, segs: Set|null 路径上的段(whole 时 null), none 这一章不在路径上, next/prev 路径次序上的下一章 / 上一章, pos 当前章是路径上第几处(不在为 null) }
 */
export function pathPlan(L, key, no) {
  const path = key && L?.pt?.find((p) => p.k === key)
  if (!path) return null
  const v = L.C?.pa?.[key]
  const c = path.c || []
  // c 是路径的次序(构建期:手排的路径保留作者的次序,如帛书德经在前);当前章在路径上就按它在 c 里的位置走,
  // 不在路径上的章(无从定位)退回按章号找最近的前后一处
  const at = c.indexOf(Number(no))
  const next = at >= 0 ? c[at + 1] ?? null : c.find((x) => x > no) ?? null
  const prev = at >= 0 ? (at > 0 ? c[at - 1] : null) : [...c].reverse().find((x) => x < no) ?? null
  const pos = at >= 0 ? at + 1 : null   // 当前章是路径上的第几处(1 起)
  if (v === 1) return { path, whole: true, segs: null, none: false, next, prev, pos }
  if (Array.isArray(v) && v.length) return { path, whole: false, segs: new Set(v), none: false, next, prev, pos }
  return { path, whole: false, segs: null, none: true, next, prev, pos }
}

/**
 * 一屏的段按筛读分组:路径上的段照出,连着的路径外的段收成一行「略 N 段」。
 * list = [[段, 下标]…](本屏);show = 段在路径上吗(i → bool);open = 已点开的略行(起始下标的 Set)。
 * 返回 [{type:'para', p, i} | {type:'skip', from, n}]。
 */
export function groupForPath(list, show, open = new Set()) {
  const out = []
  let run = null
  for (const [p, i] of list) {
    if (show(i)) { run = null; out.push({ type: 'para', p, i }); continue }
    if (!run) { run = { type: 'skip', from: i, n: 0, items: [] }; out.push(run) }
    run.n++
    run.items.push([p, i])
  }
  return out.flatMap((g) => (g.type === 'skip' && open.has(g.from) ? g.items.map(([p, i]) => ({ type: 'para', p, i, opened: true })) : [g]))
}
