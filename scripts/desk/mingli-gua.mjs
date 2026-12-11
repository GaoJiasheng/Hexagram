// 观象 · 书桌 —— 观数组第 5 批:《增删卜易》卦例盘(docs/desk-mingli-interactive-design.md §5 增删一行;格式 docs/desk-reading-spec.md §6.12)。
//   guali:读法包新根键(机算,真源里不许写)。周易那本的 gua(各卦提要)已占了 gua 这个名字,这里叫 guali(卦例)。
//     [{ ch, seg, ben, bian?, moving, rows, head?, date?, say? }]
//       ch / seg  装卦表那一段(六行并一段,见 scripts/sources/mingli/SOURCES.md「增删」)
//       ben / bian  本卦 / 变卦卦名(短名,「姤」「小畜」);moving 动爻(1…6,自下而上),表上 ○ ㄨ 所在
//       rows    原文表逐爻照录(自初爻至上爻,下标 0 = 初爻):{ l: 左栏那一项「兄弟卯木⚊世」, r?: 右栏(变卦那一爻), s?: 六神, f?: 伏神 }
//       head    例句:{ seg, k: 卦名那几个字(「巽之涣」,原文子串), q: 例句(从日子起到卦名,原文子串) }
//       date    例句里的月建 / 日辰:{ month?: 支, day?: 干支或支, year?: 支, seg, k: 原文里写日子的那几个字 }
//               「再占」的例句本身没写日子的,取同一章上一例的日子(seg 指那一段,from: 'again')
//       say     书里的话:表后紧接的几段(段号),到下一例的例句或下一张表为止,至多 3 段
//   全部可算的(宫、世应、纳甲、六亲、六神、旬空、月破)App 里由引擎现算,不进数据;这里只搬原文,并核对:
//     卦名与表的阴阳一致、动爻与变卦一致、例句日子是干支、落点回查。
//   另出 reproduce():拿站内引擎(bagong / najia)从卦名 + 动爻排表,与原文表逐项比对(书桌那边 LiuyaoRules 用同一批夹具再比一遍)。
import { buildHexagramIndex } from '../lib/hexagram-table.mjs'
import { GAN, ZHI, WUXING, zhiWuxing, isValidGanZhi } from '../../src/features/shared/ganzhi/index.js'

export const HEX = buildHexagramIndex()
const BY_NAME = new Map()
for (const h of HEX) { BY_NAME.set(h.name, h); BY_NAME.set(h.fullName, h) }
/** 底本异写 → 通行写法(只收这本书里真出现的)。 */
const VARIANT = { 暌: '睽', 遯: '遁', 旡妄: '无妄' }
export const nameOf = (b) => HEX.find((h) => h.binary === b)?.name ?? null
export const binaryOf = (name) => {
  if (!name) return null
  let n = String(name).replace(/卦$/, '')
  for (const [a, b] of Object.entries(VARIANT)) n = n.replace(a, b)
  return BY_NAME.get(n)?.binary ?? null
}

const SHEN = '青龙|朱雀|勾陈|螣蛇|腾蛇|滕蛇|媵蛇|白虎|玄武|元武'
const LIUQIN = ['父母', '兄弟', '官鬼', '妻财', '子孙']
const ITEM_RE = new RegExp(`^(${LIUQIN.join('|')})?([子丑寅卯辰巳午未申酉戌亥])([金木水火土])([⚊⚋○ㄨ])(世|应)?(伏(?:${LIUQIN.join('|')})[子丑寅卯辰巳午未申酉戌亥][金木水火土])?$`)
/** 六神的异写(「元武」避讳、「滕 / 媵蛇」录入讹)→ 通行写法。 */
export const SHEN_NORM = { 元武: '玄武', 滕蛇: '螣蛇', 媵蛇: '螣蛇', 腾蛇: '螣蛇' }

/** 一项「兄弟卯木⚊世」→ { lq, zhi, wx, yao, yang, moving, mark, fu }。认不出返回 null。 */
export function parseItem(t) {
  const m = ITEM_RE.exec(t)
  if (!m) return null
  const yao = m[4]
  return { lq: m[1] || null, zhi: m[2], wx: m[3], yao, yang: yao === '⚊' || yao === '○', moving: yao === '○' || yao === 'ㄨ', mark: m[5] || null, fu: m[6] ? m[6].slice(1) : null }
}

/** 一段是不是装卦表:六行(半角空格分),每行一项或左右两项(全角空格分),左前可带六神。是则返回 { rows: [{ l, r?, s? }](自上爻至初爻,照原文次序) }。 */
export function parseTable(o) {
  const lines = String(o || '').split(' ')
  if (lines.length !== 6) return null
  const rows = []
  for (const line of lines) {
    const parts = line.split(/　+/).filter(Boolean)
    let s = null
    if (parts.length && new RegExp(`^(?:${SHEN})$`).test(parts[0])) s = parts.shift()
    if (parts.length < 1 || parts.length > 2) return null
    if (!parts.every((p) => parseItem(p))) return null
    rows.push({ l: parts[0], ...(parts[1] ? { r: parts[1] } : {}), ...(s ? { s } : {}) })
  }
  const two = rows.filter((r) => r.r).length
  if (two !== 0 && two !== 6) return null
  return { rows }
}

const binOfRows = (items) => items.map((x) => (x.yang ? '1' : '0')).join('')

// ───────────────────────── 例句 ─────────────────────────
const GZ = `[${GAN.join('')}]?[${ZHI.join('')}]`
const DATE_RE = new RegExp(`(?:([${ZHI.join('')}])年)?(?:([${ZHI.join('')}])月)?(${GZ})日|([${ZHI.join('')}])月`, 'g')
// 卦名表达式:「X之Y」「X变Y」「X卦」「乾为天」……;引号内外都认
const NAME_CHARS = '[既乾坤屯蒙需讼师比小畜履泰否同人大有谦豫随蛊临观噬嗑贲剥复无妄旡畜颐过坎离咸恒遁遯壮晋明夷家睽暌蹇解损益夬姤萃升困井革鼎震艮渐归妹丰旅巽兑涣节中孚济未天地风雷水火山泽为]'
const EXPR_RE = new RegExp(`${NAME_CHARS}{1,5}(?:[之变]${NAME_CHARS}{1,5})?`, 'g')

/** 卦名表达式 → { ben, bian? }(都是短名);认不出 null。 */
export function parseExpr(e) {
  const s = String(e).replace(/卦$/, '')
  const m = /^(.+?)[之变](.+)$/.exec(s)
  const a = m ? m[1] : s, b = m ? m[2] : null
  const ba = binaryOf(a), bb = b ? binaryOf(b) : null
  if (!ba || (b && !bb)) return null
  return { ben: nameOf(ba), ...(bb ? { bian: nameOf(bb) } : {}) }
}

/** 一段例句里最后提到的卦名(与表对得上的优先)。返回 { k, at, ben, bian? }。 */
export function findName(text, want) {
  const t = String(text || '')
  const found = []
  // 先找引号里的
  for (const m of t.matchAll(/[“"]([^”"]{1,12})[”"]/g)) {
    const inner = m[1].replace(/卦$/, '')
    for (const x of inner.matchAll(EXPR_RE)) {
      const p = parseExpr(x[0])
      if (p) found.push({ k: x[0], at: m.index + 1 + x.index, ...p })
    }
  }
  // 再找「得X之Y」「如：X变Y」;不带之 / 变的只认全名(「得水地比」「占得雷山小过卦」)
  for (const m of t.matchAll(new RegExp(`(?:得|如[：:]?|曰)(${NAME_CHARS}{1,5}[之变]${NAME_CHARS}{1,5})`, 'g'))) {
    const p = parseExpr(m[1])
    if (p) found.push({ k: m[1], at: m.index + m[0].length - m[1].length, ...p })
  }
  for (const m of t.matchAll(new RegExp(`得(${NAME_CHARS}{3,5}?)(?=卦|$|[，。：:；])`, 'g'))) {
    const h = HEX.find((x) => x.fullName === m[1])
    if (h && !found.some((f) => f.at <= m.index + 1 && f.at + f.k.length > m.index + 1)) found.push({ k: m[1], at: m.index + 1, ben: h.name })
  }
  if (!found.length) return null
  found.sort((a, b) => a.at - b.at)
  const ok = want ? found.filter((f) => f.ben === want.ben && (want.bian == null || f.bian == null || f.bian === want.bian)) : found
  return (ok.length ? ok : found).at(-1)
}

/** 例句里卦名之前最近的日子。返回 { year?, month?, day?, k, at }。 */
export function findDate(text, before = Infinity) {
  let last = null
  for (const m of String(text || '').matchAll(DATE_RE)) {
    if (m.index >= before) break
    const d = m[4] ? { month: m[4] } : { ...(m[1] ? { year: m[1] } : {}), ...(m[2] ? { month: m[2] } : {}), day: m[3] }
    last = { ...d, k: m[0], at: m.index }
  }
  return last
}

// ───────────────────────── 全书 ─────────────────────────
/** 一本书(增删卜易)的 guali。pack:书桌核心包 { chapters: [{ no, title, segs: [{ o }] }] }。notes 收认不出的情形。 */
export function deriveGuali(pack, notes = []) {
  const out = []
  for (const c of pack.chapters || []) {
    const segs = c.segs || []
    const tables = segs.map((s) => parseTable(s.o))
    let lastDate = null
    segs.forEach((sg, i) => {
      const t = tables[i]
      if (!t) return
      // 自上爻至初爻 → 下标 0 = 初爻
      const rows = [...t.rows].reverse()
      const L = rows.map((r) => parseItem(r.l)), R = rows.every((r) => r.r) ? rows.map((r) => parseItem(r.r)) : null
      const benB = binOfRows(L)
      const moving = L.map((x, k) => (x.moving ? k + 1 : 0)).filter(Boolean)
      const ben = nameOf(benB)
      let bian = null
      if (moving.length) {
        const b = [...benB].map((x, k) => (moving.includes(k + 1) ? (x === '1' ? '0' : '1') : x)).join('')
        bian = nameOf(b)
        if (R && binOfRows(R) !== b) notes.push(`第 ${c.no} 章第 ${i} 段:右栏变卦的阴阳与左栏动爻翻出来的不一致`)
      } else if (R) notes.push(`第 ${c.no} 章第 ${i} 段:有右栏却没有动爻`)
      const e = { ch: c.no, seg: i, ben, ...(bian ? { bian } : {}), moving, rows: rows.map((r) => ({ l: r.l, ...(r.r ? { r: r.r } : {}), ...(r.s ? { s: r.s } : {}) })) }
      // 例句:往前至多两段(碰到别的表就停)。紧前一段只写了日子(「如未月庚寅日占官运。」)或只说「又占，得：」的,就是它,不再往前找
      for (let j = i - 1; j >= Math.max(0, i - 2); j--) {
        if (tables[j]) break
        const o = segs[j].o
        const nm = findName(o, { ben, bian })
        if (!nm) {
          if (j !== i - 1) continue
          const d = findDate(o)
          if (d && [...o].length <= 40) {
            e.head = { seg: j, q: o.slice(d.at).replace(/[。？：:，]+$/, '') }
            e.date = { ...(d.year ? { year: d.year } : {}), ...(d.month ? { month: d.month } : {}), ...(d.day ? { day: d.day } : {}), seg: j, k: d.k }
            break
          }
          if (/再占|又占/.test(o) && [...o].length <= 60) {
            const q = (o.split(/[。]/).filter(Boolean).at(-1) || o).replace(/[。？：:，]+$/, '')
            e.head = { seg: j, q }
            if (lastDate) e.date = { ...lastDate, from: 'again' }
            break
          }
          continue
        }
        const d = findDate(o, nm.at)
        const q0 = d && d.at < nm.at ? d.at : Math.max(0, o.lastIndexOf('。', nm.at) + 1, o.lastIndexOf('？', nm.at) + 1)
        e.head = { seg: j, k: nm.k, q: o.slice(q0, nm.at + nm.k.length) }
        if (nm.ben !== ben || (nm.bian && bian && nm.bian !== bian) || (nm.bian && !bian)) e.head.differs = true
        if (d) e.date = { ...(d.year ? { year: d.year } : {}), ...(d.month ? { month: d.month } : {}), ...(d.day ? { day: d.day } : {}), seg: j, k: d.k }
        else if (/再占|又占/.test(o) && lastDate) e.date = { ...lastDate, from: 'again' }
        break
      }
      if (e.date && !e.date.from) lastDate = { ...e.date }
      if (!e.head) notes.push(`第 ${c.no} 章第 ${i} 段:前两段里找不到例句`)
      // 书里的话:表后紧接的段,到下一例(下一张表的例句)或下一张表为止
      const say = []
      for (let j = i + 1; j < segs.length && say.length < 3; j++) {
        if (tables[j] || tables[j + 1]) break
        say.push(j)
      }
      if (say.length) e.say = say
      out.push(e)
    })
  }
  return out
}

// ───────────────────────── 全量复现(站内引擎) ─────────────────────────
/**
 * 拿站内引擎从卦名 + 动爻排表,逐爻比对原文表。engine = { getPalace, getNajia }(src/features/yijing/engine)。
 * 返回 [{ ch, seg, ben, bian, diffs: [{ pos, side: 'l'|'r', field, book, engine }] }](只列有差的);另核六神(按日干照《六神章》表)。
 */
export function reproduce(list, engine) {
  const bad = []
  for (const e of list) {
    const benB = binaryOf(e.ben)
    const pal = engine.getPalace(benB)
    const nj = engine.getNajia(benB)
    const diffs = []
    const cmp = (pos, side, field, book, eng) => { if (book !== eng) diffs.push({ pos, side, field, book, engine: eng }) }
    const bianB = e.bian ? binaryOf(e.bian) : null
    const njB = bianB ? engine.getNajia(bianB) : null
    e.rows.forEach((r, k) => {
      const pos = k + 1
      const it = parseItem(r.l)
      cmp(pos, 'l', '地支', it.zhi, nj[k].zhi)
      cmp(pos, 'l', '五行', it.wx, nj[k].element)
      if (it.lq) cmp(pos, 'l', '六亲', it.lq, nj[k].liuqin)
      const mk = pos === pal.shi ? '世' : pos === pal.ying ? '应' : null
      cmp(pos, 'l', '世应', it.mark, mk)
      if (r.r && njB) {
        const rt = parseItem(r.r)
        cmp(pos, 'r', '地支', rt.zhi, njB[k].zhi)
        cmp(pos, 'r', '五行', rt.wx, njB[k].element)
        // 变卦的六亲照本卦之宫(《动变章》:「六亲须照前卦之生克而安」)
        if (rt.lq) cmp(pos, 'r', '六亲', rt.lq, liuqinOf(njB[k].element, pal.element))
        if (rt.mark) cmp(pos, 'r', '世应', rt.mark, null)
      }
      if (r.s && e.date?.day) {
        const g = e.date.day.length === 2 ? e.date.day[0] : null
        if (g) cmp(pos, 'l', '六神', SHEN_NORM[r.s] || r.s, liushen(g)[k])
      }
    })
    if (diffs.length) bad.push({ ch: e.ch, seg: e.seg, ben: e.ben, bian: e.bian || null, diffs })
  }
  return bad
}
export function liuqinOf(yaoWx, gongWx) {
  const i = WUXING.indexOf(yaoWx), g = WUXING.indexOf(gongWx)
  const d = (i - g + 5) % 5
  return ['兄弟', '子孙', '妻财', '官鬼', '父母'][d]
}
/** 《六神章》表:日干 → 自初爻至上爻的六神。表在第 20 章第 0–6 段(首行日干、以下自上爻至初爻)。 */
const SHEN_ORDER = ['青龙', '朱雀', '勾陈', '螣蛇', '白虎', '玄武']
const SHEN_START = { 甲: 0, 乙: 0, 丙: 1, 丁: 1, 戊: 2, 己: 3, 庚: 4, 辛: 4, 壬: 5, 癸: 5 }
export function liushen(gan) { const s = SHEN_START[gan]; return s == null ? null : Array.from({ length: 6 }, (_, k) => SHEN_ORDER[(s + k) % 6]) }
/** 从书里的六神表读出 日干 → 自初爻至上爻(核 liushen 与原文表一致用)。 */
export function readShenTable(segs) {
  const head = String(segs[0]?.o || '').split(/\s+/)
  const rows = segs.slice(1, 7).map((s) => String(s.o || '').split(/\s+/))
  const out = {}
  head.forEach((h, col) => {
    const col6 = rows.map((r) => r[col]).reverse()      // 表自上爻至初爻
    const gans = [...h].filter((c) => GAN.includes(c))
    for (const g of gans) out[g] = col6
  })
  return out
}

// ───────────────────────── 闸 ─────────────────────────
const segText = (pack, ch, seg) => (pack?.chapters || []).find((c) => c.no === ch)?.segs?.[seg]?.o ?? null

export function checkGuali(list, pack) {
  const errs = []
  if (!Array.isArray(list)) return ['guali 须是数组']
  const seen = new Set()
  list.forEach((e, i) => {
    const w = `guali[${i}](第 ${e?.ch} 章第 ${e?.seg} 段)`
    if (!e || typeof e !== 'object') { errs.push(`guali[${i}]:须是对象`); return }
    for (const k of Object.keys(e)) if (!['ch', 'seg', 'ben', 'bian', 'moving', 'rows', 'head', 'date', 'say'].includes(k)) errs.push(`${w}:不认识的键「${k}」`)
    const o = segText(pack, e.ch, e.seg)
    if (o == null) { errs.push(`${w}:段不在`); return }
    if (seen.has(`${e.ch}|${e.seg}`)) errs.push(`${w}:同一段收了两次`)
    seen.add(`${e.ch}|${e.seg}`)
    const t = parseTable(o)
    if (!t) { errs.push(`${w}:这一段不是装卦表`); return }
    // rows 与原文逐项相同(照录)
    const rows = [...t.rows].reverse()
    if (!Array.isArray(e.rows) || e.rows.length !== 6 || e.rows.some((r, k) => r.l !== rows[k].l || (r.r ?? null) !== (rows[k].r ?? null) || (r.s ?? null) !== (rows[k].s ?? null))) errs.push(`${w}:rows 与原文表不一致`)
    const L = rows.map((r) => parseItem(r.l))
    const benB = binaryOf(e.ben)
    if (!benB) errs.push(`${w}:本卦「${e.ben}」不是六十四卦名`)
    else if (benB !== binOfRows(L)) errs.push(`${w}:本卦「${e.ben}」与表的阴阳不一致`)
    const mv = L.map((x, k) => (x.moving ? k + 1 : 0)).filter(Boolean)
    if (JSON.stringify(e.moving) !== JSON.stringify(mv)) errs.push(`${w}:moving ${JSON.stringify(e.moving)} 与表上的 ○ ㄨ 不一致`)
    if (mv.length) {
      const b = [...benB || ''].map((x, k) => (mv.includes(k + 1) ? (x === '1' ? '0' : '1') : x)).join('')
      if (binaryOf(e.bian) !== b) errs.push(`${w}:变卦「${e.bian}」与动爻翻出来的不一致`)
    } else if (e.bian != null) errs.push(`${w}:没有动爻却有变卦`)
    if (e.head != null) {
      const h = segText(pack, e.ch, e.head.seg)
      if (h == null) errs.push(`${w}:例句那一段不在`)
      else {
        if (!e.head.q || !h.includes(e.head.q)) errs.push(`${w}:例句「${e.head.q}」须是第 ${e.head.seg} 段原文的子串`)
        if (e.head.k != null && (!h.includes(e.head.k) || !e.head.q?.endsWith(e.head.k))) errs.push(`${w}:例句卦名「${e.head.k}」须是原文子串、且是例句的收尾`)
        const p = e.head.k == null ? null : parseExpr(e.head.k) || (HEX.find((x) => x.fullName === e.head.k) ? { ben: HEX.find((x) => x.fullName === e.head.k).name } : null)
        if (e.head.k == null) { if (!e.date || (e.date.from !== 'again' && !e.head.q.includes(e.date.k))) errs.push(`${w}:例句不写卦名的,须写着日子`) }
        else if (!p) errs.push(`${w}:例句卦名「${e.head.k}」认不出`)
        else if (!e.head.differs && (p.ben !== e.ben || (p.bian && p.bian !== e.bian))) errs.push(`${w}:例句卦名「${e.head.k}」与表(${e.ben}${e.bian ? '之' + e.bian : ''})不一致却没标 differs`)
        if (e.head.seg >= e.seg || e.seg - e.head.seg > 2) errs.push(`${w}:例句须在表前两段内`)
      }
    }
    if (e.date != null) {
      const d = e.date
      const h = segText(pack, e.ch, d.seg)
      if (h == null || !d.k || !h.includes(d.k)) errs.push(`${w}:日子「${d.k}」不是第 ${d.seg} 段原文的子串`)
      if (d.month != null && !ZHI.includes(d.month)) errs.push(`${w}:月建「${d.month}」不是地支`)
      if (d.year != null && !ZHI.includes(d.year)) errs.push(`${w}:年「${d.year}」不是地支`)
      if (d.day != null && !(isValidGanZhi(d.day) || (d.day.length === 1 && ZHI.includes(d.day)))) errs.push(`${w}:日辰「${d.day}」不是干支`)
      // 解析对:k 里依次写着这几个字
      const want = `${d.year ? d.year + '年' : ''}${d.month ? d.month + '月' : ''}${d.day ? d.day + '日' : ''}`
      if (d.k && d.k !== want) errs.push(`${w}:日子「${d.k}」解析成「${want}」,对不上`)
      if (d.from != null && d.from !== 'again') errs.push(`${w}:date.from 只认 again`)
      if (d.from === 'again' && !/再占|又占/.test(segText(pack, e.ch, e.head?.seg) || '')) errs.push(`${w}:借上一例日子的,例句须是「再占」`)
    }
    for (const s of e.say || []) if (!Number.isInteger(s) || s <= e.seg || segText(pack, e.ch, s) == null) errs.push(`${w}:say 里的第 ${s} 段不在表后`)
  })
  return errs
}

export { zhiWuxing }
