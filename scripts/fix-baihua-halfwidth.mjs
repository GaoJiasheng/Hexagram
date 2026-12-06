// 白话正文半角标点 → 全角(中文语境)。只动散文字段,不动 quote.original/figure.svg/widget.props/refs 以外的结构;quote.translation 与 widget.caption 亦转。
// 规则同 b62d6f0d(译文真源那次):, ; : ? ! ( ) 与成对的直引号 "…"→「」、'…'→『』;
// 数字/拉丁字母/网址/代码旁的不动(1,000 / 3:2 / A.D. / http://)。
// 12-06 二轮(9f6065cd 之后的残余):① 一律按码点处理——旧版把码点下标拿去索引 UTF-16 串,
//   串里一有扩展区字(𢜔 𡼏 𦂳)其后整串的前后文就错位;扩展区汉字也算汉字。
//   ② 拼音 / 卦符等非汉字后、紧接汉字或「『《（等开口号的 , ; : ? ! 转(「读 zhī;「鲜矣」」「坤（☷,代表地）」)。
//   ③ 括号:内无拉丁字母(卦符、数字、圈码)且外侧挨着中文的也转;一边已是全角的混搭对补齐;不成对的不动、列出。
//   ④ 直引号内无汉字但两侧都是汉字的也转(今天"WiFi"为什么);quote.translation 末尾落单的 " 是站内译文的 」被截出(核过)→ 」。
//   ⑤ 中文语境的 ... → ……(站内省略号一律 ……)。
// 用法:node scripts/fix-baihua-halfwidth.mjs --dry [组…]   出统计与样例;不带 --dry 落盘。
// 按原文件缩进(1 空格)与键序写回(JSON.stringify(o,null,1)+'\n'),先核对 round-trip 无差异才写。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const NSAMPLE = Number((args.find((a) => a.startsWith('--samples=')) || '--samples=20').split('=')[1])
const only = args.filter((a) => !a.startsWith('--'))

const FW = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！' }
const HAN_RE = /[㐀-鿿豈-﫿\u{20000}-\u{3ffff}]/u
const CJKP_RE = /[　-〿＀-￯—…‘’“”·⋯]/u
const OPEN_RE = /[「『《（〈“‘【]/u
const isHan = (c) => !!c && HAN_RE.test(c)
const isCJK = (c) => !!c && (HAN_RE.test(c) || CJKP_RE.test(c))
const hasHan = (s) => HAN_RE.test(s)

const stats = { byRule: {}, byField: {}, skipped: {}, skipList: [], original: [] }
const bump = (o, k, n = 1) => (o[k] = (o[k] || 0) + n)
let curGroup = '', curFile = ''
const skip = (kind, ctx) => { bump(stats.skipped, kind); stats.skipList.push([kind, curFile, ctx]) }

// 向前 / 向后跳过加粗记号 * 与空格,取最近的有效字符(码点数组)
function sigBefore(a, i, spaces = true) {
  let j = i - 1
  while (j >= 0 && (a[j] === '*' || (spaces && a[j] === ' '))) j--
  return j >= 0 ? a[j] : ''
}
function sigAfter(a, i, spaces = true) {
  let j = i + 1
  while (j < a.length && (a[j] === '*' || (spaces && a[j] === ' '))) j++
  return j < a.length ? a[j] : ''
}
const ctxOf = (a, i) => a.slice(Math.max(0, i - 14), i + 14).join('')

function norm(s, field) {
  if (typeof s !== 'string') return s
  const orig = s
  const chars = Array.from(s)
  const rule = (r) => bump(stats.byRule, r)
  // 0) 中文语境的 ... → ……
  for (let i = 0; i + 2 < chars.length; i++) {
    if (chars[i] === '.' && chars[i + 1] === '.' && chars[i + 2] === '.' && chars[i + 3] !== '.' && chars[i - 1] !== '.'
      && (isCJK(sigBefore(chars, i)) || isCJK(sigAfter(chars, i + 2)))) {
      chars.splice(i, 3, '…', '…'); rule('... → ……')
    }
  }
  const nestedAt = (a) => chars.slice(0, a).filter((c) => c === '「').length > chars.slice(0, a).filter((c) => c === '」').length
  // 1) 成对直引号 " / 2) 成对 '(排除英文撇号:两侧皆字母)
  for (const q of ['"', "'"]) {
    const pos = []
    chars.forEach((c, i) => {
      if (c !== q) return
      if (q === "'" && /[A-Za-z]/.test(chars[i - 1] || '') && /[A-Za-z]/.test(chars[i + 1] || '')) return
      pos.push(i)
    })
    if (!pos.length) continue
    if (pos.length % 2) {
      // quote.translation 截自站内译文,末尾落单的 " 原是 」(三处,均核过 dao-translations.json)
      if (q === '"' && field === 'quote.translation' && pos.length === 1 && pos[0] === chars.length - 1 && !chars.includes('「')) {
        chars[pos[0]] = '」'; rule('译文末尾落单 " → 」')
      } else skip(`落单的 ${q}`, orig.slice(0, 60))
      continue
    }
    for (let k = 0; k < pos.length; k += 2) {
      const [a, b] = [pos[k], pos[k + 1]]
      const inner = chars.slice(a + 1, b).join('')
      const outerCJK = isCJK(sigBefore(chars, a, false)) && isCJK(sigAfter(chars, b, false))
      if (hasHan(inner) || outerCJK) {
        const nested = nestedAt(a)
        chars[a] = nested ? '『' : '「'; chars[b] = nested ? '』' : '」'
        rule(`${q}…${q} → ${nested ? '『』' : '「」'}${hasHan(inner) ? '' : '(内无汉字、两侧中文)'}`)
      } else skip(`${q}…${q} 内外皆非中文`, inner.slice(0, 40))
    }
  }
  // 3) 括号:半角与全角同栈配对
  const stack = []
  chars.forEach((c, i) => {
    if (c === '(' || c === '（') { stack.push(i); return }
    if (c !== ')' && c !== '）') return
    if (!stack.length) { if (c === ')') skip('落单的 )', ctxOf(chars, i)); return }
    const a = stack.pop()
    const o = chars[a]
    if (o === '（' && c === '）') return
    if (o === '（' && c === ')') { chars[i] = '）'; rule('混搭（…) → （…）'); return }
    if (o === '(' && c === '）') { chars[a] = '（'; rule('混搭 (…） → （…）'); return }
    const inner = chars.slice(a + 1, i).join('')
    const before = sigBefore(chars, a), after = sigAfter(chars, i)
    const cjkSide = isCJK(before) || isCJK(after)
    const DIA = /[À-ɏḀ-ỿ]/
    const pinyin = /^[A-Za-zÀ-ɏḀ-ỿ\s]+$/.test(inner) && (DIA.test(inner) || inner === inner.toLowerCase()) && isCJK(before)
    const noLatin = inner.length > 0 && !/[A-Za-z]/.test(inner) && !/[A-Za-z]/.test(before) && cjkSide // Theology(1802) 这类西文书名后的年份不动
    const oneLetter = /^[A-Za-z]$/.test(inner) && isCJK(before) && isCJK(after)
    let r = null
    if (hasHan(inner)) r = '() 内含汉字'
    else if (pinyin) r = '() 拼音'
    else if (noLatin) r = '() 卦符/数字/圈码'
    else if (oneLetter) r = '() 单个字母'
    if (r) { chars[a] = '（'; chars[i] = '）'; rule(r) }
    else if (cjkSide) skip('() 内是代码/路径/英文', inner.slice(0, 40))
  })
  for (const a of stack) if (chars[a] === '(') skip('落单的 (', ctxOf(chars, a))
  // 4) , ; : ? !
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]
    if (!FW[c]) continue
    const p = sigBefore(chars, i), n = sigAfter(chars, i)
    if (c === ':' && n === '/') continue
    let r = null
    if (p && isCJK(p)) r = '中文后'
    else if (p && n && (isHan(n) || OPEN_RE.test(n) || CJKP_RE.test(n)) && !(/\d/.test(p) && /\d/.test(n))) r = '拼音/符号后接中文'
    if (r) { chars[i] = FW[c]; rule(r) }
    else if ((p && isCJK(p)) || (n && isCJK(n))) skip(`${c} 一侧中文、另一侧非`, ctxOf(chars, i))
  }
  const res = chars.join('')
  if (res !== orig) {
    bump(stats.byField, field); pairs.push([orig, res])
    const strip = (x) => x.replace(/[,;:?!()"'.…，；：？！（）「」『』]/g, '')
    if (strip(orig) !== strip(res)) throw new Error('去标点后文字不一致:' + orig.slice(0, 60))
    diffSamples(orig, res)
  }
  return res
}
let pairs = []
const samples = {}
function diffSamples(a, b) {
  const A = Array.from(a), B = Array.from(b)
  let i = 0
  while (i < A.length && A[i] === B[i]) i++
  ;(samples[curGroup] ||= []).push(`${curFile}  ${A.slice(Math.max(0, i - 14), i + 16).join('')}  =>  ${B.slice(Math.max(0, i - 14), i + 16).join('')}`)
}

function walkChapter(ch) {
  const f = (obj, k, name) => { if (obj && obj[k] !== undefined) obj[k] = norm(obj[k], name) }
  for (const k of ['title', 'subtitle', 'centralIdea']) f(ch, k, k)
  if (ch.hero) for (const k of ['badge', 'headline', 'tagline']) f(ch.hero, k, 'hero.' + k)
  for (const b of ch.blocks || []) {
    if (b.type === 'quote') {
      if (typeof b.original === 'string' && /[,;:?!()"']/.test(b.original)) stats.original.push([curFile, b.original.match(/.{0,12}[,;:?!()"'].{0,12}/)[0]])
      f(b, 'translation', 'quote.translation'); continue
    }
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

const perGroup = {}, filesPerGroup = {}
let filesChanged = 0
const total = () => Object.entries(stats.byRule).reduce((a, [, b]) => a + b, 0)
for (const g of fs.readdirSync(path.join(ROOT, 'src/data'))) {
  if (only.length && !only.includes(g)) continue
  const d = path.join(ROOT, 'src/data', g, 'baihua')
  if (!fs.existsSync(d)) continue
  curGroup = g
  for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.json'))) {
    curFile = `${g}/${f.replace(/\.json$/, '')}`
    const p = path.join(d, f)
    const raw = fs.readFileSync(p, 'utf8')
    const o = JSON.parse(raw)
    const ind = [1, 2].find((n) => JSON.stringify(o, null, n) + '\n' === raw)
    // 键序被 JS 整数键重排的文件(如 1-1 夹在 1、2 之间):退化为「按整串替换」,不重写结构
    pairs = []
    const nb = total()
    for (const ch of Object.values(o)) walkChapter(ch)
    const n = total() - nb
    if (n) perGroup[g] = (perGroup[g] || 0) + n
    let out
    if (ind) out = JSON.stringify(o, null, ind) + '\n'
    else {
      out = raw
      for (const [a, b] of pairs) out = out.split(JSON.stringify(a)).join(JSON.stringify(b))
    }
    if (out !== raw) { filesChanged++; bump(filesPerGroup, g); if (!DRY) fs.writeFileSync(p, out) }
  }
}
console.log(DRY ? '[dry]' : '[写入]', '文件', filesChanged || 0, filesPerGroup)
console.log('按组改动数', perGroup, '合计', total())
console.log('按规则', stats.byRule)
console.log('按字段(改动的字段数)', stats.byField)
for (const [g, xs] of Object.entries(samples)) {
  console.log(`--- ${g} 样例(${Math.min(NSAMPLE, xs.length)}/${xs.length}) ---`)
  const step = Math.max(1, Math.floor(xs.length / NSAMPLE))
  xs.filter((_, i) => i % step === 0).slice(0, NSAMPLE).forEach((x) => console.log(x))
}
console.log('--- 跳过(不改)按类 ---', stats.skipped)
stats.skipList.forEach((x) => console.log(x.join(' | ')))
console.log(`--- quote.original 里的半角(只报不改)${stats.original.length} 条 ---`)
stats.original.forEach((x) => console.log(x.join(' | ')))
