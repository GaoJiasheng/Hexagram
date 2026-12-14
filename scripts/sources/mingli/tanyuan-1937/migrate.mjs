// 命理探原换底本(2026-12-14):把挂在节本 83 篇上的各层挪到 1937 订正本(159 篇)上。一次性工具,可重跑。
//
//   node scripts/sources/mingli/tanyuan-1937/migrate.mjs <base-ref> <new-raw.json> <align.json> <report.json>
//
//   base-ref     换底本之前的提交(旧层一律从这个提交里读,脚本可反复跑)
//   new-raw.json 新底本的管线产出(未合断句层,即 fetch-corpus 在 mingli-punct.json 没有 tanyuan 时的产出)
//   align.json   align.py 的字表
//
// 挪法(凡对不上的一律不硬改,记进 report):
//   断句   节本覆盖到的段,逐字搬节本的现代标点(字同照搬、异文字按对齐位置就近),节本没有的字沿用印本圈点;
//          节本完全没覆盖的段不出断句(底本圈点照旧),列「需人工加标点」。
//   译文   新段 ← 落进它的旧段译文按序拼接;一个旧段跨两个以上新段的,整条挂在占字最多的那段,列「译文跨段」待拆;
//          旧段有字不在新本(节本独有文字)或新段有字不在节本的,列出来待核。
//   锚注 / 详注 / 白话引文 / 导读引文 / 组包与读法坐标   按字表把旧串映到新本同一位置,取新本该处原文(含新断句);
//          映出的字与旧串不同(异文、讹字已改)照新原文,列「改了字」;映不全的列「对不上」,原条不动(锚注 / 详注移进孤儿档)。
//   延伸 / 白话整章 / 书桌章级坐标   按旧篇的主落点章改键;旧篇整篇不在新本(4 篇)的,内容移进孤儿档,不上站。
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { validPunctuated, samePunctless } from '../../../lib/punct-layer.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const [REF, NEW_RAW, ALIGN, REPORT] = process.argv.slice(2)
const atRef = (p) => JSON.parse(execSync(`git show ${REF}:${p}`, { cwd: ROOT, maxBuffer: 1 << 28 }).toString())
const readCur = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const writeJson = (p, o, indent = 2) => fs.writeFileSync(path.join(ROOT, p), JSON.stringify(o, null, indent) + '\n')

const PUNCT_RE = /[\s　，。；：！？、「」『』《》〈〉（）()“”‘’·—…,.;:!?"'\-]/
const OPEN = new Set([...'「『《〈（(“‘'])
const isP = (c) => PUNCT_RE.test(c)
const FOLD = { 尅: '克', 剋: '克', 煞: '杀', 殺: '杀', 枝: '支', 於: '于', 幹: '干', 着: '著', 衝: '冲', 沖: '冲', 曰: '云', 己: '已', 巳: '已', 強: '强' }
// 只用于判断「改了字」还是「只是字形」:印本的通假 / 异体(王旺、歛敛…)不算改字
const FORM = { 王: '旺', 歛: '敛', 兎: '兔', 辨: '辩', 隄: '堤', 顚: '颠', 遊: '游', 犬: '狗' }
const CLS = { 尅: '克', 剋: '克', 煞: '杀', 殺: '杀', 枝: '支', 於: '于', 幹: '干', 着: '著', 衝: '冲', 沖: '冲', 強: '强' }
const formFold = (s) => [...s].map((c) => CLS[c] || c).map((c) => FORM[c] || c).join('')
const lcs = (a, b) => { a = [...a]; b = [...b]; const d = Array(b.length + 1).fill(0); for (const x of a) { let prev = 0; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = x === b[j - 1] ? prev + 1 : Math.max(d[j], d[j - 1]); prev = t } } return d[b.length] }
const fold = (s) => [...s].map((c) => FOLD[c] || c).join('')

const oldBook = atRef('src/data/mingli/classics/tanyuan.json')
const newRaw = JSON.parse(fs.readFileSync(NEW_RAW, 'utf8'))
const align = JSON.parse(fs.readFileSync(ALIGN, 'utf8'))
const report = {}
const rep = (k, v) => (report[k] ||= []).push(v)

// ───────────── 字表 ─────────────
// 旧段:core 字串、core 下标 → 原串下标;新段同理
function coreIdx(s) {
  const core = []; const pos = []
  ;[...s].forEach((c, i) => { if (!isP(c)) { core.push(c); pos.push(i) } })
  return { core, pos, chars: [...s] }
}
const oldP = new Map()   // `${ch}|${p}` → { s, ...coreIdx, map: [[nch,np,nk,kind]|null] }
for (const c of oldBook.chapters) c.paragraphs.forEach((p, i) => oldP.set(`${c.no}|${i}`, { s: p.original, ...coreIdx(p.original) }))
for (const o of align.old) {
  const e = oldP.get(`${o.ch}|${o.p}`)
  if (e.core.join('') !== o.core) throw new Error(`align 与旧本不符 ${o.ch}|${o.p}`)
  e.map = o.map
}
const newP = new Map()
for (const c of newRaw.chapters) c.paragraphs.forEach((p, i) => newP.set(`${c.no}|${i}`, { s: p.original, pillars: !!p.pillars, ...coreIdx(p.original), from: [] }))
for (const [key, e] of oldP) e.map.forEach((m, k) => { if (m) newP.get(`${m[0]}|${m[1]}`).from[m[2]] = { key, k, kind: m[3] } })

// ───────────── ① 断句 ─────────────
// 旧段每个字的前置标点(开引号类)与后随标点(其余)
function punctAround(e) {
  const pre = e.core.map(() => ''), post = e.core.map(() => '')
  const ch = e.chars
  let lead = ''
  for (let i = 0; i < (e.pos[0] ?? ch.length); i++) lead += ch[i]
  if (e.core.length) pre[0] = lead
  for (let k = 0; k < e.core.length; k++) {
    const a = e.pos[k] + 1, b = k + 1 < e.core.length ? e.pos[k + 1] : ch.length
    const run = ch.slice(a, b).join('')
    if (k + 1 >= e.core.length) { post[k] = run; break }
    let cut = [...run].findIndex((c) => OPEN.has(c))
    if (cut < 0) cut = [...run].length
    post[k] = [...run].slice(0, cut).join('')
    pre[k + 1] = [...run].slice(cut).join('')
  }
  return { pre, post }
}
for (const e of oldP.values()) Object.assign(e, punctAround(e))
const stripParen = (s) => s.replace(/[（）()]/g, '')
function balance(s) {
  const pairs = { '》': '《', '」': '「', '』': '『', '）': '（', '〉': '〈' }
  const opens = new Set(Object.values(pairs))
  const chars = [...s]; const stack = []; const kill = new Set()
  chars.forEach((c, i) => {
    if (opens.has(c)) stack.push(i)
    else if (pairs[c]) {
      const j = stack.length ? stack[stack.length - 1] : -1
      if (j >= 0 && chars[j] === pairs[c]) stack.pop(); else kill.add(i)
    }
  })
  stack.forEach((i) => kill.add(i))
  return chars.filter((_, i) => !kill.has(i)).join('')
}
const punct = {}   // ch → [str|null]
const newFinal = new Map()
const needPunct = {}   // ch → [段号] 节本没覆盖的段(有字)
for (const c of newRaw.chapters) {
  const arr = []
  c.paragraphs.forEach((p, i) => {
    const e = newP.get(`${c.no}|${i}`)
    const own = punctAround(e)
    const covered = e.from.filter(Boolean).length
    if (!covered || e.pillars) {
      arr.push(null); newFinal.set(`${c.no}|${i}`, p.original)
      if (!covered && !e.pillars && e.core.length) (needPunct[c.no] ||= []).push(i)
      return
    }
    if (covered < e.core.length * 0.6) {   // 节本此段与新本出入太大,搬标点会错位:不搬
      arr.push(null); newFinal.set(`${c.no}|${i}`, p.original); (needPunct[c.no] ||= []).push(i); return
    }
    // 逐个字缝取标点:缝两边的字在节本里也紧挨着 → 搬节本的;否则用印本圈点
    const n = e.core.length
    // 「~」是节本异文字(等长替换),字缝两边有一个是异文字就不搬,用印本圈点
    const sure = (k) => e.from[k]?.kind === '='
    const adj = (k) => { const a = e.from[k], b = e.from[k + 1]; return a && b && a.key === b.key && b.k === a.k + 1 && sure(k) && sure(k + 1) }
    const op = (k) => (/（/.test(own.pre[k]) ? '（' : ''), cl = (k) => (/）/.test(own.post[k]) ? '）' : '')
    let ownGaps = 0
    const gap = (k) => {   // k 与 k+1 之间
      if (adj(k)) { const o = oldP.get(e.from[k].key); return cl(k) + stripParen(o.post[e.from[k].k] + o.pre[e.from[k].k + 1]) + op(k + 1) }
      if (/[，。；：！？、]/.test(own.post[k] + own.pre[k + 1])) ownGaps++
      return own.post[k] + own.pre[k + 1]
    }
    let out
    { const f = e.from[0]; out = f && f.k === 0 ? stripParen(oldP.get(f.key).pre[0]) + op(0) : own.pre[0] }
    for (let k = 0; k < n; k++) {
      out += e.core[k]
      if (k + 1 < n) out += gap(k)
    }
    { const f = e.from[n - 1]; const o = f && oldP.get(f.key); out += f && f.k === o.core.length - 1 ? cl(n - 1) + stripParen(o.post[f.k]) : own.post[n - 1] }
    if (covered < e.core.length || ownGaps) (needPunct[c.no] ||= []).push(i)   // 半覆盖:有几处只剩圈点
    // 段尾:旧段在此处接着下文(逗号 / 无标点),新段到此为止 → 用印本段尾圈点
    out = out.replace(/[，、；：\s]+$/, '')
    if (!/[。！？」』）…]$/.test(out) && /。$/.test(p.original)) out += '。'
    out = balance(out).replace(/[ 　]+/g, (m, off, str) => (/[一-鿿]/.test(str[off - 1] || '') && /[一-鿿]/.test(str[off + m.length] || '') && p.original.includes(' ') ? ' ' : ''))
    if (!validPunctuated(out, p.original)) { if (!samePunctless(out, p.original)) rep('断句未通过逐字闸', { ch: c.no, p: i, out }); arr.push(null); newFinal.set(`${c.no}|${i}`, p.original); return }
    arr.push(out === p.original ? null : out)
    newFinal.set(`${c.no}|${i}`, out)
  })
  if (arr.some(Boolean)) punct[c.no] = arr
}

// ───────────── 新本定稿文本的下标:core k → 定稿串下标 ─────────────
const fin = new Map()
for (const [key, s] of newFinal) fin.set(key, { s, ...coreIdx(s) })
const chJoined = new Map()   // 章 → { s, offs: 段起点 }
for (const c of newRaw.chapters) {
  let s = ''; const offs = []
  c.paragraphs.forEach((_, i) => { offs.push(s.length); s += fin.get(`${c.no}|${i}`).s })
  chJoined.set(c.no, { s, offs })
}

const coreBaseMap = new Map()
for (const c of newRaw.chapters) { let acc = 0; c.paragraphs.forEach((_, i) => { coreBaseMap.set(`${c.no}|${i}`, acc); acc += fin.get(`${c.no}|${i}`).core.length }) }
const coreBase = (ch, p) => coreBaseMap.get(`${ch}|${p}`)

// ───────────── 旧串 → 新串 ─────────────
// 在旧段 old(ch|p)里找 str(第 n 次出现),映到新本。返回 { ch, p, s, changed } 或 { fail }
function nthIndexOf(text, s, n = 1) { let i = -1; for (let k = 0; k < n; k++) { i = text.indexOf(s, i + 1); if (i < 0) return -1 } return i }
function mapSpan(key, str, n = 1, opt = {}) {
  let r = opt.loose ? findFolded(key, str) : null
  if (!r) r = mapSpanAligned(key, str, n, opt)
  if (r.fail) r = findFolded(key, str) || r
  if (r.fail) return r
  // 旧串首尾带的标点(《「（ 与 。」》等),新本该处也有的,一并带上
  const sc = [...str]
  const lead = sc.slice(0, Math.max(0, sc.findIndex((c) => !isP(c)))).join('')
  const tail = sc.slice(sc.length - [...sc].reverse().findIndex((c) => !isP(c))).join('')
  if (lead || tail) {
    const para = fin.get(`${r.ch}|${r.p}`).s
    const J = r.p === r.pTo ? para : chJoined.get(r.ch).s
    const at = J.indexOf(r.s)
    if (at >= 0) {
      const cs = [...J]; let a = [...J.slice(0, at)].length, b = a + [...r.s].length
      while (lead && a > 0 && lead.includes(cs[a - 1]) && !r.s.startsWith(cs[a - 1])) a--
      while (tail && b < cs.length && tail.includes(cs[b])) b++
      r = { ...r, s: cs.slice(a, b).join('') }
    }
  }
  return r
}
// 退路:字表映不准时,拿旧串(去标点、归并异体)到旧段主落点的那几段新文里直接找,恰好一处才收
function findFolded(key, str) {
  const o = oldP.get(key)
  if (!o || !o.map) return null
  const want = fold([...str].filter((c) => !isP(c)).join(''))
  if ([...want].length < 2) return null
  const cands = [...new Set(o.map.filter(Boolean).map((m) => `${m[0]}|${m[1]}`))]
  const hits = []
  for (const nk of cands) {
    const f = fin.get(nk)
    const fc = fold(f.core.join(''))
    for (let i = fc.indexOf(want); i >= 0; i = fc.indexOf(want, i + 1)) hits.push({ nk, i })
  }
  if (hits.length !== 1) return null
  const { nk, i } = hits[0]
  const f = fin.get(nk)
  const L = [...want].length
  const sub = f.chars.slice(f.pos[i], f.pos[i + L - 1] + 1).join('')
  const [ch, p] = nk.split('|').map(Number)
  const oc = [...str].filter((c) => !isP(c)).join(''), nc = f.core.slice(i, i + L).join('')
  return { ch, p, pTo: p, s: sub, changed: oc !== nc ? 'form' : (sub !== str ? 'punct' : ''), viaFold: true }
}
function mapSpanAligned(key, str, n = 1, { cross = false, loose = false } = {}) {
  const o = oldP.get(key)
  if (!o) return { fail: '旧段不存在' }
  const at = nthIndexOf(o.s, str, n)
  if (at < 0) return { fail: '旧串不在旧段' }
  const strChars = [...str]
  const a = [...o.s.slice(0, at)].length, b = a + strChars.length   // 码点下标
  const ks = []
  o.pos.forEach((pos, k) => { if (pos >= a && pos < b) ks.push(k) })
  if (!ks.length) return { fail: '旧串无字' }
  let ms = ks.map((k) => o.map[k])
  if (loose) {
    // 引文:按「新本位置 − 引文内下标」的众数定位,离群的错配字丢掉,首尾缺字也不硬拒(引文换成新本对应的那一句)
    const offs = ms.map((m, j) => (m ? coreBase(m[0], m[1]) + m[2] - j : null))
    const cnt = {}; for (const x of offs) if (x != null) cnt[x] = (cnt[x] || 0) + 1
    const mode = Number(Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0])
    // 从众数那一簇出发,前后逐字接:新本位置须递增,且跳过的新字不比跳过的旧字多 6 个以上
    const g = ms.map((m) => (m ? coreBase(m[0], m[1]) + m[2] : null))
    const seed = offs.findIndex((x) => x === mode)
    if (seed < 0) return { fail: `只对上 0/${ks.length} 字` }
    const keep = new Set([seed])
    for (let j = seed + 1, pj = seed; j < ms.length; j++) if (g[j] != null && g[j] > g[pj] && g[j] - g[pj] <= j - pj + 6 && ms[j][0] === ms[seed][0]) { keep.add(j); pj = j }
    for (let j = seed - 1, pj = seed; j >= 0; j--) if (g[j] != null && g[j] < g[pj] && g[pj] - g[j] <= pj - j + 6 && ms[j][0] === ms[seed][0]) { keep.add(j); pj = j }
    ms = ms.map((m, j) => (keep.has(j) ? m : null))
    // 首尾没接上的几个字,新本紧挨着的字若相同(归并异体后),一并接上
    const newCore = (ch) => newRaw.chapters[ch - 1].paragraphs.flatMap((_, i) => fin.get(`${ch}|${i}`).core)
    const locOf = (ch, gi) => { const c = newRaw.chapters[ch - 1]; for (let i = c.paragraphs.length - 1; i >= 0; i--) { const b = coreBase(ch, i); if (gi >= b) return [ch, i, gi - b, '='] } }
    {
      const ch = ms[seed][0], NC = newCore(ch)
      let lj = [...keep].sort((a, b) => b - a)[0]
      for (let j = lj + 1; j < ms.length && g[lj] + (j - lj) < NC.length; j++) { const gi = g[lj] + (j - lj); if (fold(NC[gi]) === fold(o.core[ks[j]])) { ms[j] = locOf(ch, gi); } else break }
      let fj = [...keep].sort((a, b) => a - b)[0]
      for (let j = fj - 1; j >= 0 && g[fj] - (fj - j) >= 0; j--) { const gi = g[fj] - (fj - j); if (fold(NC[gi]) === fold(o.core[ks[j]])) { ms[j] = locOf(ch, gi) } else break }
    }
    const kept = ms.filter(Boolean)
    if (kept.length < ks.length * 0.6) return { fail: `只对上 ${kept.length}/${ks.length} 字` }
    const first = kept[0], last = kept[kept.length - 1]
    if (first[0] !== last[0]) return { fail: '跨章' }
    const J = chJoined.get(first[0])
    const nf = fin.get(`${first[0]}|${first[1]}`), nl = fin.get(`${last[0]}|${last[1]}`)
    const base0 = [...J.s.slice(0, J.offs[first[1]])].length, base1 = [...J.s.slice(0, J.offs[last[1]])].length
    const cs = [...J.s]
    let g0 = base0 + nf.pos[first[2]], g1 = base1 + nl.pos[last[2]] + 1
    const tailP = [...str].reverse().findIndex((c) => !isP(c))
    const tail = [...str].slice([...str].length - tailP).join('')
    while (tail && g1 < cs.length && tail.includes(cs[g1])) g1++
    const sub = cs.slice(g0, g1).join('')
    const oc = ks.map((k) => o.core[k]).join(''), nc = [...sub].filter((c) => !isP(c)).join('')
    if ([...nc].length - kept.length > ks.length * 0.4) return { fail: `新本此处多 ${[...nc].length - kept.length} 字` }
    if (lcs(formFold(oc), formFold(nc)) / Math.max([...oc].length, [...nc].length) < 0.6) return { fail: `映出「${nc}」与原串差太多` }
    const changed = formFold(oc) !== formFold(nc) ? 'text' : oc !== nc ? 'form' : (sub !== str ? 'punct' : '')
    return { ch: first[0], p: first[1], pTo: last[1], s: sub, changed }
  }
  const hit = ms.filter(Boolean)
  if (hit.length < ks.length) {
    if (hit.length < Math.max(1, ks.length * 0.5)) return { fail: `只对上 ${hit.length}/${ks.length} 字` }
  }
  if (!ms[0] || !ms[ms.length - 1]) return { fail: '首尾字在新本里没有' }   // 否则映出来的串会被截掉一头
  const first = hit[0], last = hit[hit.length - 1]
  if (first[0] !== last[0]) return { fail: '跨章' }
  if (!cross && first[1] !== last[1]) return { fail: '跨段' }
  // 新本定稿里的起止
  const nf = fin.get(`${first[0]}|${first[1]}`), nl = fin.get(`${last[0]}|${last[1]}`)
  let s0 = nf.pos[first[2]], s1 = nl.pos[last[2]] + 1
  // 首尾标点:旧串以标点起 / 止,而新本该处同有,一并带上
  const lead = strChars.slice(0, strChars.findIndex((c) => !isP(c))).join('')
  const tailN = strChars.length - 1 - [...strChars].reverse().findIndex((c) => !isP(c))
  const tail = strChars.slice(tailN + 1).join('')
  let s
  if (first[1] === last[1]) {
    const cs = nf.chars
    while (lead && s0 > 0 && lead.includes(cs[s0 - 1])) s0--
    while (tail && s1 < cs.length && tail.includes(cs[s1])) s1++
    s = cs.slice(s0, s1).join('')
  } else {
    const J = chJoined.get(first[0])
    const base0 = [...J.s.slice(0, J.offs[first[1]])].length, base1 = [...J.s.slice(0, J.offs[last[1]])].length
    const cs = [...J.s]
    let g0 = base0 + s0, g1 = base1 + s1
    while (lead && g0 > 0 && lead.includes(cs[g0 - 1])) g0--
    while (tail && g1 < cs.length && tail.includes(cs[g1])) g1++
    s = cs.slice(g0, g1).join('')
  }
  const oc = ks.map((k) => o.core[k]).join('')
  const nc = [...s].filter((c) => !isP(c)).join('')
  const changed = formFold(oc) !== formFold(nc) ? 'text' : oc !== nc ? 'form' : (s !== str ? 'punct' : '')
  if (changed === 'text' && ([...nc].length < [...oc].length - 1 || ([...nc].length < [...oc].length && [...oc].length < 3))) return { fail: `新本此处少字(映出「${nc}」)` }
  if (changed === 'text') {   // 改得太多就不是同一处了(字表在异文段里会错配)
    const L = Math.max([...oc].length, [...nc].length), same = lcs(formFold(oc), formFold(nc))
    if (!(L === 1 && [...oc].length === 1) && same / L < 0.5) return { fail: `映出「${nc}」与原串差太多` }
  }
  // 新串比旧串多出一截(中间插了新本的字)超过 3 字,不收
  if ([...nc].length - hit.length > 3) return { fail: `新本此处多 ${[...nc].length - hit.length} 字` }
  return { ch: first[0], p: first[1], pTo: last[1], s, changed, partial: hit.length < ks.length }
}

// ───────────── 章级落点 ─────────────
const chMain = {}   // 旧章 → 新章(按字数多数)
for (const c of oldBook.chapters) {
  const cnt = {}
  c.paragraphs.forEach((_, i) => oldP.get(`${c.no}|${i}`).map.forEach((m) => { if (m) cnt[m[0]] = (cnt[m[0]] || 0) + 1 }))
  const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]
  chMain[c.no] = best ? Number(best[0]) : null
}
report.chMap = chMain

// ───────────── ② 译文 ─────────────
const oldTr = atRef('scripts/authored/mingli-translations.json').tanyuan
const newTr = {}
const owner = new Map()   // 旧段 → 主落点新段 key
for (const [key, o] of oldP) {
  const cnt = {}
  o.map.forEach((m) => { if (m) { const k = `${m[0]}|${m[1]}`; cnt[k] = (cnt[k] || 0) + 1 } })
  const ents = Object.entries(cnt).sort((a, b) => b[1] - a[1])
  if (ents.length) owner.set(key, ents[0][0])
  const big = ents.filter(([, v]) => v >= Math.max(4, 0.08 * o.core.length))
  const [ch, p] = key.split('|')
  const tr = oldTr[ch]?.[+p]
  if (!tr) continue
  if (!ents.length) { rep('译文无处挂(旧段整段不在新本)', { old: key, src: o.s.slice(0, 40), tr }); continue }
  if (big.length > 1) rep('译文跨段(整条挂在主段,待拆)', { old: key, to: big.map(([k]) => k), main: ents[0][0] })
  const hit = o.map.filter(Boolean).length
  if (hit < o.core.length * 0.95 && o.core.length - hit >= 4) rep('译文含新本没有的文字', { old: key, to: ents[0][0], missChars: o.core.length - hit, src: o.s.slice(0, 40) })
}
for (const c of newRaw.chapters) {
  const arr = []
  c.paragraphs.forEach((p, i) => {
    const key = `${c.no}|${i}`
    const olds = [...oldP.keys()].filter((k) => owner.get(k) === key)
    const trs = olds.map((k) => { const [ch, pp] = k.split('|'); return oldTr[ch]?.[+pp] }).filter(Boolean)
    if (trs.length) {
      arr[i] = trs.join('')
      const e = newP.get(key)
      const cov = e.from.filter(Boolean).length
      if (e.core.length - cov >= 4 && cov < e.core.length * 0.95) rep('译文缺新增文字(新段有字不在节本)', { new: key, newChars: e.core.length - cov })
    } else arr[i] = null
  })
  while (arr.length && arr[arr.length - 1] == null) arr.pop()
  if (arr.length) newTr[c.no] = arr.map((x) => x ?? '')
}

// ───────────── ③ 锚注 / ④ 详注 ─────────────
const orphans = { note: '换底本后挂不上新本的旧层内容(原文不在 1937 订正本里,或映不准),原样留档,不上站', anchors: {}, xiangzhu: {}, yanyi: {}, baihua: {}, translations: {} }
function remapPlaceLayer(oldLayer, termKey, label) {
  const out = {}
  for (const [ch, segs] of Object.entries(oldLayer)) for (const [p, list] of Object.entries(segs)) for (const e of list) {
    const r = mapSpan(`${ch}|${p}`, e[termKey], e.n || 1)
    if (r.fail) { rep(`${label}对不上`, { old: `${ch}|${p}`, [termKey]: e[termKey], why: r.fail }); ((orphans[label === '锚注' ? 'anchors' : 'xiangzhu'][ch] ||= {})[p] ||= []).push(e); continue }
    const ne = { ...e, [termKey]: r.s }
    delete ne.n
    if (r.changed === 'text') rep(`${label}改了字`, { old: `${ch}|${p}`, from: e[termKey], to: r.s, new: `${r.ch}|${r.p}` })
    ;((out[r.ch] ||= {})[r.p] ||= []).push({ ne, at: null })
  }
  // 同段:按出现位置排序、去重、去重叠;锚注补 n
  const res = {}
  for (const [ch, segs] of Object.entries(out)) for (const [p, list] of Object.entries(segs)) {
    const text = fin.get(`${ch}|${p}`).s
    const used = []
    const seenTerm = new Map()
    const placed = []
    for (const { ne } of list) {
      const t = ne[termKey]
      // 取第一个不与已放条目重叠的出现
      let n = 0, idx = -1
      for (let i = text.indexOf(t); i >= 0; i = text.indexOf(t, i + 1)) {
        n++
        const r = [i, i + t.length]
        if (!used.some((u) => r[0] < u[1] && u[0] < r[1])) { idx = i; break }
        if (termKey === 'k') break   // 详注只认首次出现(不带 n)
      }
      if (idx < 0) { rep(`${label}合段后重叠,弃一条`, { new: `${ch}|${p}`, [termKey]: t }); ((orphans[label === '锚注' ? 'anchors' : 'xiangzhu'][`new:${ch}`] ||= {})[p] ||= []).push(ne); continue }
      if (termKey === 'k' && seenTerm.has(t)) { rep(`${label}合段后重复,弃一条`, { new: `${ch}|${p}`, k: t }); ((orphans.xiangzhu[`new:${ch}`] ||= {})[p] ||= []).push(ne); continue }
      seenTerm.set(t, true)
      used.push([idx, idx + t.length])
      if (termKey === 'term' && n > 1) ne.n = n
      placed.push({ ne, idx })
    }
    placed.sort((a, b) => a.idx - b.idx)
    if (placed.length) (res[ch] ||= {})[p] = placed.map((x) => x.ne)
  }
  // 键按数值排
  const sorted = {}
  for (const ch of Object.keys(res).sort((a, b) => a - b)) { sorted[ch] = {}; for (const p of Object.keys(res[ch]).sort((a, b) => a - b)) sorted[ch][p] = res[ch][p] }
  return sorted
}
// 详注 k 不许带 n:同段同串取首次出现,故若首次出现被别条占了就弃 —— 上面 seenTerm 已防重复
const newAnch = remapPlaceLayer(atRef('src/data/mingli/zhushi-anchored/tanyuan.json'), 'term', '锚注')
const newXz = remapPlaceLayer(atRef('src/data/mingli/xiangzhu/tanyuan.json'), 'k', '详注')

// ───────────── ⑤ 延伸(章级) ─────────────
const oldYanyi = atRef('src/data/mingli/yanyi.json').tanyuan
const newYanyi = {}
for (const [ch, arr] of Object.entries(oldYanyi)) {
  const to = chMain[ch]
  if (!to) { orphans.yanyi[ch] = arr; rep('延伸无处挂', { old: ch, title: oldBook.chapters[ch - 1].title }); continue }
  if (newYanyi[to]) rep('延伸两篇并到一章', { old: ch, new: to })
  newYanyi[to] = [...(newYanyi[to] || []), ...arr]
}

// ───────────── ⑥ 白话(章级 + 引文) ─────────────
const oldBh = atRef('src/data/mingli/baihua/tanyuan.json')
const newBh = {}
const newTitle = (no) => newRaw.chapters[no - 1].title
for (const [ch, art] of Object.entries(oldBh)) {
  const to = chMain[ch]
  if (!to) { orphans.baihua[ch] = art; rep('白话无处挂', { old: ch, title: art.title }); continue }
  if (newBh[to]) throw new Error(`白话两篇并到第 ${to} 章`)
  const a = JSON.parse(JSON.stringify(art))
  const oldT = oldBook.chapters[ch - 1].title
  if (a.title && a.title.includes(oldT)) a.title = a.title.replace(oldT, newTitle(to))
  else if (a.title) rep('白话标题未改(不含旧章题)', { old: ch, title: a.title })
  const J = chJoined.get(to).s
  for (const b of a.blocks) {
    if (b.type !== 'quote' || !b.original) continue
    // 引文可能跨旧段:在旧章拼接文本里定位,再逐段映
    const oc = oldBook.chapters[ch - 1]
    let found = null
    for (let i = 0; i < oc.paragraphs.length && !found; i++) {
      if (oc.paragraphs[i].original.includes(b.original)) found = mapSpan(`${ch}|${i}`, b.original, 1, { cross: true, loose: true })
    }
    if (!found) {
      // 跨旧段的引文:拆成两截各自映,再在新章里取首尾之间
      const joined = oc.paragraphs.map((p) => p.original).join('')
      const at = joined.indexOf(b.original)
      if (at >= 0) {
        let acc = 0, i0 = -1, i1 = -1, off0 = 0
        oc.paragraphs.forEach((p, i) => { const L = p.original.length; if (i0 < 0 && at < acc + L) { i0 = i; off0 = at - acc } if (i1 < 0 && at + b.original.length <= acc + L) i1 = i; acc += L })
        const head = oc.paragraphs[i0].original.slice(off0)
        const tailLen = at + b.original.length - oc.paragraphs.slice(0, i1).reduce((s, p) => s + p.original.length, 0)
        const tailS = oc.paragraphs[i1].original.slice(0, tailLen)
        const h = mapSpan(`${ch}|${i0}`, head, 1, { cross: true, loose: true }), t = mapSpan(`${ch}|${i1}`, tailS, 1, { cross: true, loose: true })
        if (!h.fail && !t.fail && h.ch === to && t.ch === to) {
          const a0 = J.indexOf(h.s), a1 = J.indexOf(t.s, Math.max(0, a0))
          if (a0 >= 0 && a1 >= a0) found = { ch: to, s: J.slice(a0, a1 + t.s.length), changed: (h.changed || t.changed) }
        }
      }
    }
    const drop = (why) => { rep('白话引文不在新本(块已撤下,存孤儿档)', { old: ch, new: to, quote: b.original, why }); b._drop = true }
    if (!found || found.fail) { drop(found?.fail || '旧章里找不到'); continue }
    if (found.ch !== to) { drop(`落到第 ${found.ch} 章`); continue }
    if (!J.includes(found.s)) { drop(`映后不是新章子串「${found.s}」`); continue }
    if (found.changed === 'text') rep('白话引文改了字', { new: to, from: b.original, to: found.s })
    b.original = found.s
  }
  const dropped = a.blocks.map((b, i) => (b._drop ? { at: i, block: (delete b._drop, b) } : null)).filter(Boolean)
  if (dropped.length) { orphans.baihuaQuotes ||= {}; orphans.baihuaQuotes[to] = dropped; a.blocks = a.blocks.filter((b) => !dropped.some((d) => d.block === b)) }
  newBh[to] = a
}

// ───────────── ⑦ 导读引文 ─────────────
const daodu = atRef('src/data/mingli/daodu/tanyuan.json')
for (const b of daodu.blocks) {
  if (b.type !== 'quote' || !b.cite || (b.cite.slug && b.cite.slug !== 'tanyuan')) continue
  const ch = b.cite.ch
  const oc = oldBook.chapters[ch - 1]
  let r = null
  for (let i = 0; i < oc.paragraphs.length && !r; i++) if (oc.paragraphs[i].original.includes(b.original)) r = mapSpan(`${ch}|${i}`, b.original, 1, { cross: true, loose: true })
  if (!r || r.fail) { rep('导读引文对不上', { old: ch, quote: b.original, why: r?.fail || '旧章找不到' }); continue }
  if (r.changed === 'text') rep('导读引文改了字', { from: b.original, to: r.s, new: r.ch })
  b.original = r.s; b.cite.ch = r.ch
}

// ───────────── ⑦′ 紫微学堂里引到本书的一处 ─────────────
const ziweiRaw = execSync(`git show ${REF}:src/data/mingli/school-ziwei.json`, { cwd: ROOT, maxBuffer: 1 << 26 }).toString()
const ziwei = JSON.parse(ziweiRaw)
;(function walk(o) {
  if (Array.isArray(o)) return o.forEach(walk)
  if (!o || typeof o !== 'object') return
  if (o.type === 'quote' && o.cite?.slug === 'tanyuan') {
    const ch = o.cite.ch, oc = oldBook.chapters[ch - 1]
    let r = null
    for (let i = 0; i < oc.paragraphs.length && !r; i++) if (oc.paragraphs[i].original.includes(o.original)) r = mapSpan(`${ch}|${i}`, o.original, 1, { cross: true, loose: true })
    if (!r || r.fail) rep('学堂引文对不上', { quote: o.original, why: r?.fail })
    else {
      // 节本作「中宫」,学堂译文里有一句校记说当作「申」;1937 本本作「申宫」,校记改说印本的「丁巳」
      o.translation = o.translation.replace(/（「中宫」的「中」当作「申」[^）]*）/, '（「丁巳」的「巳」印本如此，依歌诀与袁氏下文按语当作「己」。）')
      rep('学堂引文改了字', { from: o.original, to: r.s, new: r.ch }); o.original = r.s; o.cite.ch = r.ch; o.cite.label = o.cite.label.replace(/第 \d+ 篇《[^》]+》/, `第 ${r.ch} 篇《${newTitle(r.ch)}》`) }
    return
  }
  for (const k of Object.keys(o)) walk(o[k])
})(ziwei)
let ziweiOut = JSON.stringify(ziwei, null, 2) + '\n'
ziweiOut = ziweiOut.replace(/\/mingli\/tanyuan\/(\d+)/g, (m, n) => `/mingli/tanyuan/${chMain[n] ?? n}`)

// ───────────── ⑧ 组包 / 读法坐标 {book, ch, seg, k} ─────────────
function remapAt(at, where) {
  if (!at || at.book !== 'tanyuan') return
  const key = `${at.ch}|${at.seg ?? 0}`
  if (at.k) {
    let r = mapSpan(key, at.k, 1)
    if (r.fail) { const l = mapSpan(key, at.k, 1, { cross: true, loose: true }); if (!l.fail && l.p === l.pTo) r = l }
    if (r.fail) { rep('坐标对不上', { where, at: { ...at }, why: r.fail }); return }
    if (r.changed === 'text') rep('坐标 k 改了字', { where, from: at.k, to: r.s })
    at.ch = r.ch; at.seg = r.p; at.k = r.s
  } else if (at.seg != null) {
    const nk = owner.get(key)
    if (!nk) { rep('坐标对不上', { where, at: { ...at }, why: '旧段不在新本' }); return }
    const [c, p] = nk.split('|').map(Number); at.ch = c; at.seg = p
  } else {
    const to = chMain[at.ch]
    if (!to) { rep('坐标对不上', { where, at: { ...at }, why: '旧篇不在新本' }); return }
    at.ch = to
  }
}
const base = atRef('scripts/authored/desk-base/mingli.json')
;(function walk(o, p) {
  if (Array.isArray(o)) return o.forEach((x, i) => walk(x, `${p}[${i}]`))
  if (o && typeof o === 'object') { if (o.book === 'tanyuan') remapAt(o, p); else for (const k of Object.keys(o)) walk(o[k], `${p}.${k}`) }
})(base, 'desk-base')
const study = atRef('scripts/authored/desk-study/tanyuan.json')
for (const r of study.recite || []) for (const it of r.items) remapAt({ book: 'tanyuan', ...it, _: 1 }, 'recite') // 只为报告;下面真改
for (const r of study.recite || []) for (const it of r.items) { const at = { book: 'tanyuan', ch: it.ch, seg: it.seg }; remapAt(at, 'recite'); it.ch = at.ch; it.seg = at.seg }
for (const pth of study.paths || []) pth.items = pth.items.filter((it) => { const to = chMain[it.ch]; if (!to) { rep('读法路径篇不在新本(已去掉)', { path: pth.key, ch: it.ch }); return false } it.ch = to; return true })

// ───────────── 写出 ─────────────
const pu = readCur('scripts/authored/mingli-punct.json')
pu.tanyuan = punct
writeJson('scripts/authored/mingli-punct.json', pu)
const trAll = readCur('scripts/authored/mingli-translations.json')
trAll.tanyuan = newTr
writeJson('scripts/authored/mingli-translations.json', trAll)
writeJson('src/data/mingli/zhushi-anchored/tanyuan.json', newAnch)
writeJson('src/data/mingli/xiangzhu/tanyuan.json', newXz, 1)
const yan = readCur('src/data/mingli/yanyi.json')
yan.tanyuan = Object.fromEntries(Object.keys(newYanyi).sort((a, b) => a - b).map((k) => [k, newYanyi[k]]))
writeJson('src/data/mingli/yanyi.json', yan)
writeJson('src/data/mingli/baihua/tanyuan.json', Object.fromEntries(Object.keys(newBh).sort((a, b) => a - b).map((k) => [k, newBh[k]])))
fs.writeFileSync(path.join(ROOT, 'src/data/mingli/daodu/tanyuan.json'), JSON.stringify(daodu, null, 2))
writeJson('scripts/authored/desk-base/mingli.json', base)
writeJson('scripts/authored/desk-study/tanyuan.json', study)
fs.writeFileSync(path.join(ROOT, 'src/data/mingli/school-ziwei.json'), ziweiOut)
// 孤儿档:旧段整段不在新本的译文
for (const it of report['译文无处挂(旧段整段不在新本)'] || []) orphans.translations[it.old] = { original: oldP.get(it.old).s, translation: it.tr }
writeJson('scripts/sources/mingli/tanyuan-1937/orphans.json', orphans, 1)
report.needPunct = needPunct
fs.writeFileSync(REPORT, JSON.stringify(report, null, 1))
const counts = Object.fromEntries(Object.entries(report).map(([k, v]) => [k, Array.isArray(v) ? v.length : Object.keys(v).length]))
console.log(counts)
