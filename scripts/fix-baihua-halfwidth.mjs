// 白话正文半角标点 → 全角(中文语境)。只动散文字段,不动 quote.original/figure.svg/widget.props/refs 以外的结构;quote.translation 与 widget.caption 亦转。
// 规则同 b62d6f0d(译文真源那次):, ; : ? ! ( ) 与成对的直引号 "…"→「」、'…'→『』;
// 数字/拉丁字母/网址/代码旁的不动(1,000 / 3:2 / A.D. / http://)。
// 用法:node scripts/fix-baihua-halfwidth.mjs --dry [组…]   出统计与样例;不带 --dry 落盘。
// 按原文件缩进(1 空格)与键序写回(JSON.stringify(o,null,1)+'\n'),先核对 round-trip 无差异才写。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const only = args.filter((a) => !a.startsWith('--'))

const FW = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！' }
const CJK = /[㐀-鿿豈-﫿　-〿＀-￯—…‘’“”]/
const HAS_CJK = /[㐀-鿿豈-﫿]/
const LATDIG = /[A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF]/

const stats = { byRule: {}, byField: {}, uncertain: [] }
const bump = (o, k, n = 1) => (o[k] = (o[k] || 0) + n)

function sigBefore(s, i) { // 向前跳过 * 与空格
  let j = i - 1
  while (j >= 0 && (s[j] === '*' || s[j] === ' ')) j--
  return j >= 0 ? s[j] : ''
}
function sigAfter(s, i) {
  let j = i + 1
  while (j < s.length && (s[j] === '*' || s[j] === ' ')) j++
  return j < s.length ? s[j] : ''
}

function norm(s, field) {
  if (typeof s !== 'string') return s
  const orig = s
  let chars = [...s]
  // 1) 成对直引号 "
  const dq = []
  chars.forEach((c, i) => { if (c === '"') dq.push(i) })
  if (dq.length) {
    if (dq.length % 2 === 0) {
      for (let k = 0; k < dq.length; k += 2) {
        const [a, b] = [dq[k], dq[k + 1]]
        const inner = chars.slice(a + 1, b).join('')
        if (HAS_CJK.test(inner)) { chars[a] = '「'; chars[b] = '」'; bump(stats.byRule, 'dq 「」') }
        else stats.uncertain.push(['dq-nocjk', inner.slice(0, 40)])
      }
    } else stats.uncertain.push(['dq-odd', orig.slice(0, 60)])
  }
  // 2) 成对 ' (排除英文撇号:两侧皆字母)
  const sq = []
  chars.forEach((c, i) => {
    if (c !== "'") return
    const p = chars[i - 1] || '', n = chars[i + 1] || ''
    if (/[A-Za-z]/.test(p) && /[A-Za-z]/.test(n)) return
    sq.push(i)
  })
  if (sq.length) {
    if (sq.length % 2 === 0) {
      for (let k = 0; k < sq.length; k += 2) {
        const [a, b] = [sq[k], sq[k + 1]]
        const inner = chars.slice(a + 1, b).join('')
        if (HAS_CJK.test(inner)) {
          // 已在「」内→『』,否则也用『』的外层写法「」
          const nested = chars.slice(0, a).filter((c) => c === '「').length > chars.slice(0, a).filter((c) => c === '」').length
          chars[a] = nested ? '『' : '「'; chars[b] = nested ? '』' : '」'
          bump(stats.byRule, nested ? "sq 『』" : "sq 「」(外层)")
        } else stats.uncertain.push(['sq-nocjk', inner.slice(0, 40)])
      }
    } else stats.uncertain.push(['sq-odd', orig.slice(0, 60)])
  }
  // 3) 成对括号(内含汉字才转)
  const stack = []
  chars.forEach((c, i) => {
    if (c === '(') stack.push(i)
    else if (c === ')' && stack.length) {
      const a = stack.pop()
      const inner = chars.slice(a + 1, i).join('')
      const DIA = /[\u00C0-\u024F\u1E00-\u1EFF]/
      const pinyin = /^[A-Za-z\u00C0-\u024F\u1E00-\u1EFF\s]+$/.test(inner) && (DIA.test(inner) || inner === inner.toLowerCase()) && CJK.test(chars[a - 1] || '')
      const shortAlnum = /^[A-Za-z0-9.\u00C0-\u024F ]{1,12}$/.test(inner) && CJK.test(chars[a - 1] || '') && /^(?:[\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef,;:.?!]|$)/.test(chars[i + 1] || '')
      if (HAS_CJK.test(inner) || pinyin || shortAlnum) { chars[a] = '（'; chars[i] = '）'; bump(stats.byRule, '() 括号') }
    }
  })
  // 4) , ; : ? !
  s = chars.join('')
  const out = [...s]
  for (let i = 0; i < out.length; i++) {
    const c = out[i]
    if (!FW[c]) continue
    const p = sigBefore(s, i), n = sigAfter(s, i)
    if (c === ':' && n === '/' ) continue
    let rule = null
    if (p && CJK.test(p)) rule = 'CJK 后'
    else if (p && LATDIG.test(p) && n && HAS_CJK.test(n)) rule = '拉丁/数字后接汉字'
    else if (p && /[)%@]/.test(p) && n && HAS_CJK.test(n)) rule = '括号/符号后接汉字'
    if (rule) { out[i] = FW[c]; bump(stats.byRule, rule) }
  }
  const res = out.join('')
  if (res !== orig) { bump(stats.byField, field); pairs.push([orig, res]) }
  samples.push(...diffSamples(orig, res))
  return res
}
const samples = []
let pairs = []
function diffSamples(a, b) {
  const r = []
  const A = [...a], B = [...b]
  if (A.length !== B.length) return r
  for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) { r.push(a.slice(Math.max(0, i - 12), i + 12) + '  =>  ' + b.slice(Math.max(0, i - 12), i + 12)); break }
  return r
}

function walkChapter(ch, g) {
  const f = (obj, k, name) => { if (obj && obj[k] !== undefined) obj[k] = norm(obj[k], name) }
  for (const k of ['title', 'subtitle', 'centralIdea']) f(ch, k, k)
  if (ch.hero) for (const k of ['badge', 'headline', 'tagline']) f(ch.hero, k, 'hero.' + k)
  for (const b of ch.blocks || []) {
    if (b.type === 'quote') { f(b, 'translation', 'quote.translation'); continue }
    if (b.type === 'widget') { f(b, 'caption', 'widget.caption'); continue }
    if (b.type === 'figure') { f(b, 'caption', 'figure.caption'); continue }
    f(b, 'text', b.type + '.text')
    f(b, 'label', b.type + '.label')
    f(b, 'caption', b.type + '.caption')
    if (Array.isArray(b.items)) {
      b.items = b.items.map((it) => {
        if (typeof it === 'string') return norm(it, b.type + '.items')
        if (it && typeof it === 'object') { for (const k of ['title', 'text', 'badge']) f(it, k, b.type + '.items.' + k); return it }
        return it
      })
    }
    if (b.type === 'table') {
      b.head = (b.head || []).map((x) => norm(x, 'table.head'))
      b.rows = (b.rows || []).map((r) => r.map((x) => norm(x, 'table.cell')))
    }
  }
}

const perGroup = {}
let filesChanged = 0
for (const g of fs.readdirSync(path.join(ROOT, 'src/data'))) {
  if (only.length && !only.includes(g)) continue
  const d = path.join(ROOT, 'src/data', g, 'baihua')
  if (!fs.existsSync(d)) continue
  for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.json'))) {
    const p = path.join(d, f)
    const raw = fs.readFileSync(p, 'utf8')
    const o = JSON.parse(raw)
    const ind = [1, 2].find((n) => JSON.stringify(o, null, n) + '\n' === raw)
    // 键序被 JS 整数键重排的文件(如 1-1 夹在 1、2 之间):退化为「按整串替换」,不重写结构
    pairs = []
    const before = JSON.stringify(stats.byField)
    const nb = Object.values(stats.byRule).reduce((a, b) => a + b, 0)
    for (const ch of Object.values(o)) walkChapter(ch, g)
    const n = Object.values(stats.byRule).reduce((a, b) => a + b, 0) - nb
    if (n) { perGroup[g] = (perGroup[g] || 0) + n }
    let out
    if (ind) out = JSON.stringify(o, null, ind) + '\n'
    else {
      out = raw
      for (const [a, b] of pairs) out = out.split(JSON.stringify(a)).join(JSON.stringify(b))
    }
    if (out !== raw) { filesChanged++; if (!DRY) fs.writeFileSync(p, out) }
  }
}
console.log(DRY ? '[dry]' : '[写入]', '文件', filesChanged)
console.log('按组改动数', perGroup)
console.log('按规则', stats.byRule)
console.log('按字段(改动的字段数)', stats.byField)
const sh = [...samples].sort(() => Math.random() - 0.5).slice(0, 30)
console.log('--- 随机 30 样例 ---'); sh.forEach((x) => console.log(x))
console.log('--- 拿不准 ' + stats.uncertain.length + ' 条(前 15) ---')
stats.uncertain.slice(0, 15).forEach((x) => console.log(x.join(' | ')))
