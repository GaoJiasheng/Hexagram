// 观象 · 书桌 —— 观数组「一步步拆」(读法包根键 guide;规格 docs/desk-reading-spec.md §6.15)。
// 真源 scripts/authored/desk-guide/<书>.json:{ book, v:1, items:[…], skip:{ id: 为什么不拆 } }
//   item:{ ch, seg, raw, id, title, concept?, why, ask:[{ at, q, pick:[字…] } | { at, q, opts:[…], ans }], steps:[{ focus, quote, seg, say } | { quote, seg, record:true }] }
//   raw 与读法包 pillars[].raw 逐字相同(同一段里几处命例靠它分);ask.at = 答案揭在第几步(0 起),问在那一步之前。
// 旧键 walk(滴天髓 17 例)照旧产出给老版 App;新版只读 guide。一例一条,答案都落在那一步的原话里。
import fs from 'node:fs'
import path from 'node:path'
import { GAN, ZHI } from '../../src/features/shared/ganzhi/index.js'

const ROOT = path.resolve(import.meta.dirname, '../..')
const len = (s) => [...String(s ?? '')].length
/** 断语用字:我方的话里不许有(原话照录不受限)。 */
export const VERDICT_RE = /[吉凶贵贱贫寿夭祸福]|富[贵足裕]|发财|破财|克妻|克夫|短命|刑伤|好命|你的命/
const HALF_RE = /[,;:!?()"“”‘’]/
export const guideFile = (id) => path.join(ROOT, 'scripts/authored/desk-guide', `${id}.json`)
export const loadGuide = (id) => (fs.existsSync(guideFile(id)) ? JSON.parse(fs.readFileSync(guideFile(id), 'utf8')) : null)
export const guideId = (book, p) => `${book}-${p.ch}-${p.seg}` + (p.nth ? `-${p.nth}` : '')

/** 这本书的命例(kind=case),同段第几处记 nth(从 0 起)。 */
export function casesOf(pillars) {
  const n = new Map()
  return (pillars || []).filter((p) => p.kind === 'case').map((p) => {
    const k = `${p.ch}|${p.seg}`, nth = n.get(k) || 0
    n.set(k, nth + 1)
    return { ...p, nth }
  })
}

/** 闸。items:guide 条目;pack:书桌核心包;pillars:读法包四柱落点;concepts:概念卡名的 Set(不给就不核)。返回错误串数组。 */
export function checkGuide(items, pack, pillars, concepts = null, book = '') {
  const errs = []
  if (!Array.isArray(items)) return ['guide 须是数组']
  const cases = casesOf(pillars), ids = new Set()
  const text = (ch, seg) => (pack?.chapters || []).find((x) => x.no === ch)?.segs?.[seg]?.o
  for (const w of items) {
    const tag = `guide(${w?.id})`
    const e = (m) => errs.push(`${tag}:${m}`)
    if (!w || typeof w !== 'object') { errs.push('guide 条目须是对象'); continue }
    if (ids.has(w.id)) e('id 重复'); ids.add(w.id)
    const p = cases.find((x) => x.ch === w.ch && x.seg === w.seg && x.raw === w.raw)
    if (!p) { e(`第 ${w.ch} 章第 ${w.seg} 段没有这一处命例「${w.raw}」`); continue }
    if (book && cases.every((x) => guideId(book, x) !== w.id)) e('id 不是「书-章-段[-第几处]」')
    const own = (f, max, v, must = true) => {
      if (typeof v !== 'string' || !v) { if (must) e(`缺 ${f}`); return }
      if (len(v) > max) e(`${f} 超 ${max} 字(现 ${len(v)})`)
      const m = v.match(VERDICT_RE); if (m) e(`${f} 含断语用字「${m[0]}」`)
      if (HALF_RE.test(v)) e(`${f} 有半角标点或弯引号`)
    }
    own('title', 12, w.title); own('why', 44, w.why)
    if (w.concept != null && concepts && !concepts.has(w.concept)) e(`concept「${w.concept}」不是概念卡名`)
    const chars = new Set(p.pillars.join(''))
    const single = (f, arr, a, b) => {
      if (!Array.isArray(arr) || arr.length < a || arr.length > b) { e(`${f} 须 ${a}–${b} 个字`); return }
      for (const c of arr) if (len(c) !== 1 || !(GAN.includes(c) || ZHI.includes(c))) e(`${f}「${c}」不是干支单字`); else if (!chars.has(c)) e(`${f}「${c}」不在四柱 ${p.pillars.join(' ')} 里`)
    }
    if (!Array.isArray(w.steps) || w.steps.length < 2 || w.steps.length > 6) { e('steps 须 2–6 步'); continue }
    const cur = new Map()
    w.steps.forEach((s, j) => {
      const f = `steps[${j}]`, t = text(w.ch, s.seg)
      if (typeof t !== 'string') { e(`${f} 第 ${s.seg} 段不在`); return }
      if (s.seg < w.seg - 3 || s.seg > w.seg + 4) e(`${f} 原话离命例太远(第 ${s.seg} 段)`)
      if (len(s.quote) < 4 || len(s.quote) > 44) e(`${f} quote 须 4–44 字(现 ${len(s.quote)})`)
      const at = t.indexOf(s.quote, cur.get(s.seg) || 0)
      if (at < 0) e(`${f}「${s.quote}」不是第 ${s.seg} 段原文的子串,或次序不对`); else cur.set(s.seg, at + s.quote.length)
      if (s.record) { if (j !== w.steps.length - 1) e(`${f} record 只许放最后`); if (s.focus || s.say) e(`${f} record 不带 focus / say`); return }
      single(`${f}.focus`, s.focus, 1, 4); own(`${f}.say`, 70, s.say)
    })
    const plain = w.steps.filter((s) => !s.record).length
    if (plain < 2) e('普通步骤不足 2 步')
    if (!Array.isArray(w.ask) || w.ask.length < 1 || w.ask.length > 2) { e('ask 须 1–2 问'); continue }
    let prev = -1
    w.ask.forEach((a, j) => {
      const f = `ask[${j}]`, s = w.steps[a.at]
      if (!s || s.record) { e(`${f}.at 须指一个普通步骤`); return }
      if (a.at <= prev) e(`${f}.at 须递增`); prev = a.at
      own(`${f}.q`, 34, a.q)
      if (a.pick) {
        single(`${f}.pick`, a.pick, 1, 3)
        for (const c of a.pick) { if (!s.focus?.includes(c)) e(`${f}.pick「${c}」不在第 ${a.at} 步的 focus 里`); if (String(a.q).includes(c)) e(`${f}.q 把答案「${c}」写出来了`) }
      } else if (Array.isArray(a.opts)) {
        if (a.opts.length < 2 || a.opts.length > 3) e(`${f}.opts 须 2–3 项`)
        a.opts.forEach((o, k) => own(`${f}.opts[${k}]`, 16, o))
        if (new Set(a.opts).size !== a.opts.length) e(`${f}.opts 有重复`)
        if (!Number.isInteger(a.ans) || !a.opts[a.ans]) e(`${f}.ans 越界`)
      } else e(`${f} 须有 pick 或 opts`)
    })
  }
  return errs
}
