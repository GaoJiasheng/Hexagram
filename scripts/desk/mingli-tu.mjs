// 原文旁的图(读法包 `tu`,规格 docs/desk-reading-spec.md §6.14):真源 scripts/authored/desk-tu/<书>.json,build-study 经这里并进读法包。
// 真源形:{ "book": "…", "tu": [ { ch, seg, k, title, say?, kind, … } ] }。图的内容全在数据里,画法在 App 的 Reader/MingliKit/Tu/。
// kind: "fig" 可以写 ref(desk-figs/<书>.json 里那张白话图解的键)不必重抄;穷通宝鉴的「一景」由组包的调候表机出(手工写了同一段的让开)。
// 闸(checkTu,由 check-desk-study 调):k 与图里一切标 o 的字句必须是那一段(或 from…seg 这几段)原文的子串;画法与参数合法;字数有上限;我方文字过断语粗筛。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { TABLE } from '../lib/hexagram-table.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const AUTHORED = path.join(ROOT, 'scripts/authored/desk-tu')
const FIGS = path.join(ROOT, 'scripts/authored/desk-figs')
/** 手绘插图(kind "art"):画面描述与落点在 desk-art/tu.json;图没导出到 public/desk/v1/art/<书>/ 的不进包(免得书里留一块空)。 */
export const artSpec = () => rd(path.join(ROOT, 'scripts/authored/desk-art/tu.json')) || {}
const artFile = (id, key) => path.join(ROOT, `public/desk/v1/art/${id}/tu-${key}.jpg`)
const rd = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null)

export const TU_KINDS = ['fig', 'rel', 'verse', 'ping', 'jar', 'hill', 'zhi', 'bar', 'gong', 'yao', 'pan', 'scene', 'xiang', 'vs', 'art']
/** 小画(同 App 的 TuIconName)。 */
export const TU_ICONS = ['tree', 'bareTree', 'vine', 'sun', 'lamp', 'hill', 'field', 'axe', 'jade', 'river', 'rain', 'furnace', 'dike', 'ice', 'boat', 'sprout', 'seed', 'stump', 'fish', 'house', 'gate', 'moon', 'spring', 'bridge', 'sword', 'bell']
/** 线(同 App 的 TuRelKind)。 */
export const TU_RELS = ['生', '克', '泄', '合', '冲', '护', '助', '根', '透', '刑', '害', '制', '化', '到']
const GUA_NAMES = new Set(Object.values(TABLE).flatMap((r) => Object.values(r).map((x) => x[1])))
const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥'
const STAGES = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养']
const FIG_KINDS = ['cols', 'rows', 'flow', 'tree', 'timeline', 'table', 'gua', 'ring', 'notes']
/** 我方文字里不许有的断语(比读法包的粗筛再严一点:图上字少,一句断语格外扎眼)。 */
export const TU_RED = ['主富贵', '必凶', '必贵', '大吉', '大凶', '此命', '你的命', '你命', '必发', '必败', '主贫', '主夭', '命好', '命不好', '注定', '百发百中', '一定应验', '会发财', '会离婚', '克夫', '克妻', '短命', '长寿']

/** 真源写回:一行一张图(与手写的排法一致,改一张只动一行)。 */
export function saveTu(id, d) {
  const list = (k) => ` ${JSON.stringify(k)}: [\n${d[k].map((x) => '  ' + JSON.stringify(x)).join(',\n')}\n ]`
  return `{\n "book": ${JSON.stringify(id)},\n${Object.keys(d).filter((k) => k !== 'book').map(list).join(',\n')}\n}\n`
}

/** 图放在长段的哪儿:它讲的那几句说完的地方(utf16 位置,正好在句末标点之后);段不长、或说完就到段末的返回 null(排段末)。
 *  words:这张图凭的字句(k 打头)。k 往后 400 字以内以最后一处为准(一条因果链要等说完);
 *  再远的,一处接一处隔不过 160 字才接着等(五行一样一样数过去),断开了就不等。 */
export function placeTu(text, words) {
  if (text.length < 160 || !words[0]) return null
  const first = text.indexOf(words[0])
  if (first < 0) return null
  let end = first + words[0].length
  const rest = words.slice(1).map((w) => [text.indexOf(w), w.length]).filter(([i]) => i >= 0).map(([i, n]) => [i, i + n]).sort((a, b) => a[0] - b[0])
  const from = end
  for (const [a, b] of rest) if (b > end && (b - from <= 400 || a - end <= 160)) end = b
  const CLOSE = '”」』’）》'
  if (!/[。！？]/.test(text[end - 1]) && !(CLOSE.includes(text[end - 1]) && /[。！？]/.test(text[end - 2] || ''))) {
    const m = /[。！？]/.exec(text.slice(end))
    if (!m) return null
    end += m.index + 1
  }
  while (CLOSE.includes(text[end] || '\0')) end++
  // 落在引号里:等引号收了再放
  const open = (q, z) => text.slice(0, end).split(q).length - text.slice(0, end).split(z).length
  for (const [q, z] of [['“', '”'], ['「', '」'], ['《', '》'], ['（', '）']]) if (open(q, z) > 0) {
    const i = text.indexOf(z, end)
    if (i >= 0 && i - end <= 120) end = i + 1
    while (/[。！？]/.test(text[end] || '')) end++
  }
  return text.length - end < 80 ? null : end
}

/** 图里照引的原文:任何四字以上、在这一段里一字不差找得到的(我方的话不会撞上)。 */
const quotes = (v, text) => (typeof v === 'string' ? (v.length >= 4 && text.includes(v) ? [v] : []) : v && typeof v === 'object' ? Object.values(v).flatMap((x) => quotes(x, text)) : [])

/** 真源 → 读法包里的 tu(ref 换成图解本体)。书没有图返回 null。base:组包(穷通的调候表);book:内容包(给了就算图在长段里的位置 at)。 */
export function buildTu(id, base, book) {
  const src = rd(path.join(AUTHORED, `${id}.json`))
  const figs = rd(path.join(FIGS, `${id}.json`)) || {}
  const hand = (src?.tu || []).filter((t) => t.kind !== 'art' || fs.existsSync(artFile(id, t.art))).map((t) => {
    if (!t.ref) return { ...t }
    const { ref, ...rest } = t
    const f = figs[ref]
    if (!f) throw new Error(`desk-tu/${id}.json ${t.ch}-${t.seg}:ref「${ref}」不在 desk-figs/${id}.json`)
    const { title, foot: _foot, ...body } = f.fig || f
    return { ...rest, kind: 'fig', title: rest.title || title || '', fig: body }
  })
  const auto = id === 'qiongtong' && base?.tiaohou ? scenes(base.tiaohou.cells, hand) : []
  // basis(复核时写下的依据原文)、fixed(改过什么)、sure 只留在真源里,不进包
  for (const t of [...hand, ...auto]) {
    const o = book?.chapters.find((c) => c.no === t.ch)?.segs?.[t.seg]?.o
    const at = o ? placeTu(o, [t.k, ...quotes(t, o), ...(t.basis || [])]) : null
    if (at) t.at = at
    delete t.basis; delete t.fixed
    // 中间几行字:真源里可以写数组,进包一律换成带换行的一串(装着旧版 App 的也画得出)
    if (Array.isArray(t.center)) t.center = t.center.join('\n')
  }
  const all = [...hand, ...auto].sort((a, b) => a.ch - b.ch || a.seg - b.seg)
  return all.length ? all : null
}

/** 穷通宝鉴:调候表一格一景(日主那样东西 + 书里说它这个月要的几样)。几个月合说一段的,一段只出头一个月、题上写全。 */
function scenes(cells, hand) {
  const taken = new Set(hand.map((t) => `${t.ch}-${t.seg}`))
  const by = new Map()
  for (const c of cells) {
    if (c.unsure) continue
    const key = `${c.at.ch}-${c.at.seg}`
    if (taken.has(key)) continue
    if (!by.has(key)) by.set(key, [])
    by.get(key).push(c)
  }
  const out = []
  for (const list of by.values()) {
    const c = list[0]
    // 几个月合讲时:说法相同的月并成一句;月份条上几个月都亮(zhis;旧版 App 只认 zhi,亮头一个月)
    const says = new Map(); for (const x of list) says.set(x.gist, [...(says.get(x.gist) || []), x.month])
    const names = (ms) => ms.join('、').replace(/月、/g, '、')
    out.push({
      ch: c.at.ch, seg: c.at.seg, k: c.at.k, kind: 'scene', auto: 1,
      title: `${names(list.map((x) => x.month))}的${c.gan}${WX[c.gan]}，要什么`,
      say: says.size > 1 ? [...says].map(([g, ms]) => `${names(ms)}：${g}`).join('；') + '。' : c.gist + '。',
      main: c.gan, with: [...new Set(list.flatMap((x) => x.yong))].slice(0, 4), zhi: c.zhi, ...(list.length > 1 ? { zhis: list.map((x) => x.zhi) } : {}),
    })
  }
  return out
}
const WX = Object.fromEntries([...GAN].map((g, i) => [g, '木木火火土土金金水水'[i]]))

/** 复核过的依据:真源每张图写 basis(同一章原文 / 原注 / 任注里的字句,逐条须是子串)。返回错误数组。 */
export function checkBasis(id, book) {
  const src = rd(path.join(AUTHORED, `${id}.json`)); const errs = []
  for (const t of src?.tu || []) {
    const where = `${id} ${t.ch}-${t.seg}「${t.title}」`
    if (!t.basis?.length) { errs.push(`${where}:没写 basis(这张图凭哪几句原文)`); continue }
    const text = (book.chapters.find((c) => c.no === t.ch)?.segs || []).map((s) => s.o || '').join('\n')
    for (const b of t.basis) if (!text.includes(b)) errs.push(`${where}:依据「${b}」不在这一章里`)
  }
  return errs
}

const strip = (s) => String(s ?? '')
/** 查一本书的 tu。book:内容包(chapters[].segs[].o)。返回错误数组。 */
export function checkTu(tu, book) {
  const errs = []
  if (!Array.isArray(tu)) return ['tu 应是数组']
  const seen = new Map()
  tu.forEach((t, i) => {
    const where = `#${i} ${t?.ch}-${t?.seg}「${t?.title || ''}」`
    const err = (m) => errs.push(`${where}:${m}`)
    const ch = book.chapters.find((c) => c.no === t.ch), seg = ch?.segs?.[t.seg]
    if (!seg?.o) return err('没有这一段')
    if (!TU_KINDS.includes(t.kind)) return err(`画法「${t.kind}」不认识`)
    const from = Number.isInteger(t.from) ? t.from : t.seg
    if (from > t.seg || t.seg - from > 12) err(`from ${t.from} 不对`)
    const text = ch.segs.slice(from, t.seg + 1).map((s) => s.o || '').join('\n')
    const inText = (s) => text.includes(s)
    if (t.at != null && !(Number.isInteger(t.at) && t.at > 0 && t.at < seg.o.length && /[。！？”」』’）》]/.test(seg.o[t.at - 1]))) err(`at ${t.at} 不在句末`)
    if (!t.k || !inText(t.k)) err(`k「${t.k}」不在这一段原文里`)
    if (!t.title || [...t.title].length > 24) err('title 缺或超过 24 字')
    if ([...strip(t.say)].length > 90) err(`say 超过 90 字(${[...t.say].length})`)
    const slot = `${t.ch}-${t.seg}${t.kind === 'art' ? '-art' : ''}`, n = (seen.get(slot) || 0) + 1   // 手绘插图另算一张
    seen.set(slot, n)
    if (n > (t.kind === 'art' ? 1 : 2)) err('一段最多两张图')
    // 原文字句:凡 o 都要在原文里;rel / pan / zhi / yao 线上的 t 也要(关系字本身与 own:1 的除外)
    let chars = 0
    const walk = (v, key, parent) => {
      if (typeof v === 'string') {
        if (key === 'o' && !inText(v)) err(`原文字句「${v}」不在这一段里`)
        if (key === 't' && parent && (parent.a != null && parent.b != null || parent.r) && !parent.own && !TU_RELS.includes(v) && !inText(v)) err(`线上的原文词「${v}」不在这一段里`)
        if (key === 'icon' && !TU_ICONS.includes(v)) err(`小画「${v}」没有`)
        if (key === 'r' && !TU_RELS.includes(v)) err(`关系「${v}」不认识`)
        if (!['kind', 'icon', 'k', 'id', 'a', 'b', 'c', 'x', 'y', 'wx', 'r', 'dir', 'ref', 'form', 'art'].includes(key)) {
          chars += [...v].length
          // 我方的话一律直角引号;弯引号只出现在照引原文里
          if (key !== 'o' && /[“”‘’]/.test(v) && !inText(v)) err(`我方文字用了弯引号,换成「」:${v}`)
          if (key !== 'o') for (const w of TU_RED) if (v.includes(w) && !inText(v)) err(`我方文字有断语用字「${w}」:${v}`)
        }
        if (/[,;:?!()]/.test(v) && /[一-鿿]/.test(v) && key !== 'o' && key !== 'k') err(`半角标点:${v}`)
      } else if (Array.isArray(v)) v.forEach((x) => walk(x, key, null))
      else if (v && typeof v === 'object') for (const [k2, x] of Object.entries(v)) walk(x, k2, v)
    }
    const { ch: _c, seg: _s, from: _f, at: _a, ...rest } = t
    walk(rest, '', null)
    if (chars > (t.kind === 'fig' ? 330 : 260)) err(`图里字太多(${chars}),一图只讲一件事`)
    const zs = (a) => Array.isArray(a) && a.length > 0 && a.every((z) => ZHI.includes(z) && z.length === 1)
    switch (t.kind) {
      case 'fig': {
        const f = t.fig
        if (!FIG_KINDS.includes(f?.kind)) { err('fig.kind 不对'); break }
        // 字段名写错时画出来是一串圆点或没有表头,这里先拦
        if (f.kind === 'cols' && !(f.cols?.length >= 2 && f.cols.every((c) => c.lines?.length || c.items?.length || c.body?.length))) err('cols 要 cols[{head,lines}]')
        if (f.kind === 'table' && !(f.heads?.length >= 2 && f.rows?.length)) err('table 要 heads 与 rows')
        if (['rows', 'flow'].includes(f.kind) && !((f.items || f.steps)?.length >= 2)) err(`${f.kind} 要 items`)
        break
      }
      case 'rel': {
        const ids = new Set((t.nodes || []).map((x) => x.id || x.t))
        if (ids.size < 2 || ids.size !== t.nodes.length) err('nodes 至少两个、id 不能重')
        for (const x of t.nodes || []) if (typeof x.x !== 'number' || typeof x.y !== 'number' || x.x > 5 || x.y > 5) err(`节点「${x.t}」坐标不对`)
        for (const l of t.links || []) if (!ids.has(l.a) || !ids.has(l.b)) err(`线 ${l.a}→${l.b} 有一头不在`)
        break
      }
      case 'verse': if (!(t.lines?.length >= 2 && t.lines.length <= 9)) err('lines 2–9 条'); else for (const l of t.lines) if (!l.o || !l.say) err('每条要 o 与 say'); break
      case 'ping': if (!t.l?.t || !t.r?.t || typeof t.tilt !== 'number') err('要 l、r、tilt'); break
      case 'jar': if (!(t.jars?.length >= 1 && t.jars.length <= 6)) err('jars 1–6 个'); break
      case 'hill': if (t.pts) { if (!(t.pts.length >= 2 && t.pts.length <= 8 && t.pts.every((x) => x.t && typeof x.h === 'number' && x.h >= 0 && x.h <= 1))) err('pts 要 [{t,n,h}] 2–8 处,h 在 0–1'); break } for (const x of [...(t.lit || []), ...Object.keys(t.notes || {})]) if (!STAGES.includes(x)) err(`「${x}」不是十二位之一`); if (t.gan && !GAN.includes(t.gan)) err('gan 不对'); break
      case 'zhi': for (const l of t.links || []) if (!zs(l.a) || l.a.length < 2 || l.a.length > 3) err('links[].a 要 2–3 个地支'); if (!t.links?.length && !t.lit?.length) err('空图'); break
      case 'bar': if (!(t.parts?.length >= 2 && t.parts.length <= 6)) err('parts 2–6 段'); break
      case 'gong':
        if (t.center != null) {
          const ls = Array.isArray(t.center) ? t.center : String(t.center).split('\n')
          if (!ls.length || ls.length > 4 || ls.some((l) => typeof l !== 'string' || !l.trim() || [...l].length > 9)) err('center 要字符串(换行分行)或字符串数组,至多四行、每行至多九个字')
        }
        for (const z of [...Object.keys(t.cells || {}), ...(t.lit || []), ...(t.path || []), ...(t.main ? [t.main] : [])]) if (!ZHI.includes(z)) err(`「${z}」不是地支`); break
      case 'yao': for (const g of [t.ben, ...(t.bian ? [t.bian] : [])]) if (!GUA_NAMES.has(g)) err(`卦名「${g}」要用单称(姤、同人……)`); for (const m of t.marks || []) if (!(m.p >= 1 && m.p <= 6)) err('marks[].p 1–6'); break
      case 'pan': {
        if (!(t.p?.length === 4 && t.p.every((p) => GAN.includes(p[0]) && ZHI.includes(p[1])))) err('p 要四柱')
        else if (!t.p.every((p) => { const z = text.replace(/夘/g, '卯'); return z.includes(p) || (z.includes(p[0]) && z.includes(p[1])) })) err('四柱不在这一段里(用 from 往前带)')
        const cell = (c) => /^[gz][0-3]$/.test(c || '')
        for (const l of t.links || []) if (!cell(l.a) || !cell(l.b)) err(`线 ${l.a}→${l.b} 的格不对`)
        for (const x of [...(t.lit || []), ...(t.notes || []).map((n2) => n2.c)]) if (!cell(x)) err(`格「${x}」不对`)
        for (const x of t.notes || []) if (!inText(x.t)) err(`注「${x.t}」不在这一段里`)
        break
      }
      case 'scene': if (!GAN.includes(t.main) || !Array.isArray(t.with) || t.with.length > 4 || t.with.some((g) => !GAN.includes(g))) err('main / with 要天干(至多四样)'); if (t.zhi && !ZHI.includes(t.zhi)) err('zhi 不对'); break
      case 'art': { const s = artSpec()[t.art]; if (!s) err(`插图键「${t.art}」不在 desk-art/tu.json`); else if (s.book !== (book.id || s.book) || s.ch !== t.ch || s.seg !== t.seg) err('插图的落点与 desk-art/tu.json 不一致'); break }
      case 'vs': if (!(t.l?.items?.length >= 2 && t.r?.lines?.length >= 1)) err('要 l{head,items} 与 r{head,lines}'); break
      case 'xiang': if (!(t.items?.length >= 2 && t.items.length <= 10)) err('items 2–10 样'); break
    }
  })
  return errs
}
