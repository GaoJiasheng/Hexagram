// 观象 · 书桌:站内白话里的交互件(widget 块)→ 书桌白话包的 `widget` 块(docs/desk-baihua-spec.md §1.2)。
// 由 scripts/build-desk-packs.mjs 的 normBlocks 调用。
//
// · 参数照站内同一道闸(src/features/shared/widgets/schema.js 的 validateWidget)校验,不合的照旧丢、计数;
//   书桌只接九种(观数白话里实际出现的那九种),别的 kind 也丢。
// · 图注里写给网页的操作说明(「拖动时间轴」「转一转」……)按下表逐条改成书桌里做得到的说法;**只改那一句,别的字一个不动**。
//   表里每一条都必须在某处图注里命中——命不中(站内白话改了)构建报错,免得旧条目悄悄失效。
// · 两种件在构建期补数据:节气年轮(jieqi)按年份算出各「节」交接时刻与前后的年柱、月柱(书桌不带历法库);
//   矩阵(matrix)格子里的站内链接 href 换成书桌本书的章号与题名(书桌白话里不跳转,只写「见某章」)。
import { createRequire } from 'node:module'
import { validateWidget } from '../../src/features/shared/widgets/schema.js'
import { JIE_OF_MONTH } from '../../src/features/shared/ganzhi/calendar.js'

const require = createRequire(import.meta.url)

/** 书桌有原生件的九种。 */
export const DESK_WIDGETS = ['sizhu', 'wuxing', 'jiazi', 'shishen', 'dizhi', 'qizhu', 'jieqi', 'matrix', 'geju']

/**
 * 图注里的网页操作说明 → 书桌的说法。[原句片段, 改后]。
 * 书桌的件都能点(点一格出说明、点日主换日主、点关系签开关连线),所以「点……」的说明照留;
 * 只改书桌做不到的动作:拖、转、拨动。
 */
export const CAP_REWRITES = [
  // 节气年轮:书桌是一张逐行的时间表,没有可拖的时间轴
  ['拖动时间轴：', '顺着时间表一行行看：'],
  // 十二支盘不会转;点一个支看它牵动的关系
  ['转一转这个十二支盘，', '点一点这个十二支盘，'],
  // 十神盘:书桌里是点日主换日主
  ['转一转这张十神盘，', '点一点这张十神盘，'],
  // 五行生克图不会转,也没有「拨动两环」的开关;点一行看生与克
  ['以金为中心转一转生克：', '以金为中心点开生克：'],
  ['拨动生与克两环，', '点开各行的生与克两环，'],
]

/** 一处图注按 CAP_REWRITES 改写;used 记命中过哪几条(下标)。 */
export function rewriteCaption(cap, used) {
  let out = cap
  CAP_REWRITES.forEach(([from, to], i) => {
    if (out.includes(from)) { out = out.split(from).join(to); used?.add(i) }
  })
  return out
}

// ── 节气年轮:某公历年的「节」交接时刻表 ──────────────────────────────
let lunar = null
const lib = () => (lunar ||= require('lunar-javascript'))
const pad = (n) => String(n).padStart(2, '0')
const fmt = (s) => `${s.getYear()}-${pad(s.getMonth())}-${pad(s.getDay())} ${pad(s.getHour())}:${pad(s.getMinute())}`
/** 某时刻(Solar)前后一分钟的年柱、月柱。 */
function pillarsAt(solar, deltaSec) {
  const { Solar } = lib()
  // 钟表时间按 UTC 记账只为做加减(不涉时区换算),再原样拆回年月日时分秒
  const d = new Date(Date.UTC(solar.getYear(), solar.getMonth() - 1, solar.getDay(), solar.getHour(), solar.getMinute(), solar.getSecond()) + deltaSec * 1000)
  const e = Solar.fromYmdHms(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()).getLunar().getEightChar()
  return { y: e.getYear(), m: e.getMonth() }
}

/**
 * 公历 year 年元旦起、到次年立春的时间表:元旦、春节、本年小寒、立春 … 次年小寒、次年立春。
 * 每行:{ name, kind: 'yuandan'|'chunjie'|'lichun'|'jie', at: 'YYYY-MM-DD HH:mm'(北京时间), y, m }——y / m 是这一刻之后的年柱、月柱;
 * 另给 start:元旦零点的年柱、月柱(第一行之前)。时刻取 lunar-javascript(站内 calendar.js 同一个库)。
 */
export function jieqiRows(year) {
  const { Solar, Lunar } = lib()
  const table = (y) => Solar.fromYmd(y, 6, 15).getLunar().getJieQiTable()
  const t = table(year), tPrev = table(year - 1), tNext = table(year + 1)
  const marks = []
  const yd = Solar.fromYmdHms(year, 1, 1, 0, 0, 0)
  marks.push({ name: '元旦', kind: 'yuandan', solar: yd })
  marks.push({ name: '春节', kind: 'chunjie', solar: Lunar.fromYmd(year, 1, 1).getSolar() })
  marks.push({ name: '小寒', kind: 'jie', solar: tPrev.XIAO_HAN })
  for (const name of JIE_OF_MONTH) marks.push({ name, kind: name === '立春' ? 'lichun' : 'jie', solar: t[name === '小寒' ? 'XIAO_HAN' : name] })
  marks.push({ name: '立春', kind: 'lichun', solar: tNext['立春'] })
  const ms = (s) => Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond())
  marks.sort((a, b) => ms(a.solar) - ms(b.solar))
  const rows = marks.map((k) => {
    const after = pillarsAt(k.solar, 60)
    return { name: k.name, kind: k.kind, at: fmt(k.solar), y: after.y, m: after.m }
  })
  const s0 = pillarsAt(yd, 0)
  return { start: { y: s0.y, m: s0.m }, rows }
}

// ── 一个 widget 块 → 书桌的块 ────────────────────────────────────────
/**
 * @param b 站内块 { type:'widget', kind, props, caption? }
 * @param ctx { chapterOf(corpus, slug, ch) → {no, title} | null(书桌本书里那一章);capUsed:Set(CAP_REWRITES 命中) }
 * @returns { block } 或 { drop: 原因 }
 */
export function deskWidget(b, ctx = {}) {
  if (!DESK_WIDGETS.includes(b.kind)) return { drop: '书桌无此件' }
  const errs = validateWidget(b)
  if (errs.length) return { drop: '参数不合', errs }
  const p = structuredClone(b.props ?? {})
  if (b.kind === 'jieqi') {
    const year = Number.isInteger(p.year) ? p.year : new Date().getFullYear()
    p.year = year
    Object.assign(p, jieqiRows(year))
  }
  if (b.kind === 'matrix') {
    for (const c of Object.values(p.cells)) {
      if (!c.href) continue
      const m = c.href.match(/^\/([a-z]+)\/([a-z0-9-]+)\/(\d+)$/)
      const hit = m && ctx.chapterOf?.(m[1], m[2], Number(m[3]))
      delete c.href
      if (hit) { c.seeNo = hit.no; c.see = hit.title }
    }
    delete p.linkLabel
  }
  const cap = typeof b.caption === 'string' ? rewriteCaption(b.caption.trim(), ctx.capUsed) : ''
  return { block: { t: 'widget', kind: b.kind, p, ...(cap ? { cap } : {}) } }
}
