#!/usr/bin/env node
// 沉浸阅读 · 长段逐句配译文(ta)。沉浸阅读把 80 字以上的段按句切成几屏;原文与译文句数一样多时 App 自己逐句配,
// 对不上的段原先只能每屏挂整段译文。这里让代理把现成译文按原文的句切开(不改一个字),切点存成 ta。
//
//   node scripts/desk/zen-align.mjs prep [--chars 26000]   备料:全部书桌书里要配的段 → scripts/.desk-align/in/<NN>.json + <NN>.md,todo.json
//   node scripts/desk/zen-align.mjs check <NN>             代理自查(只核不落盘)
//   node scripts/desk/zen-align.mjs apply [--dry]          合入 scripts/authored/desk-align/<书id>.json(build-desk-packs 读它给段挂 ta)
//   node scripts/desk/zen-align.mjs stats
//
// 真源格式 { "<章>": { "<段>": { "h": 译文 sha1 前 8 位, "c": [切点…] } } }(书桌章号、段下标 0 起;切点是译文 UTF-16 下标,
// 个数 = 原文句数 - 1)。译文改了 h 对不上,构建时那一段就不挂 ta、退回整段译文,不会配错。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { ROOT, getBook } from './concepts-lib.mjs'
import { DESK_BOOKS } from './books.mjs'
import { sentences, needsAlign, validTa } from './zen-split.mjs'

const WORK = path.join(ROOT, 'scripts/.desk-align')
const AUTH = path.join(ROOT, 'scripts/authored/desk-align')
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 1) + '\n') }
const pad = (n) => String(n).padStart(2, '0')
export const hashT = (t) => crypto.createHash('sha1').update(t).digest('hex').slice(0, 8)
const strip = (s) => s.replace(/\s+/g, '')

function have(id) { const f = path.join(AUTH, `${id}.json`); return fs.existsSync(f) ? readJson(f) : {} }

export function targets() {
  const out = []
  for (const b of DESK_BOOKS) {
    let book; try { book = getBook(b.id) } catch { continue }
    if (!book?.chapters) continue
    const h = have(b.id)
    for (const c of book.chapters) (c.segs || []).forEach((s, i) => {
      if (!needsAlign(s.o, s.t)) return
      const old = h[c.no]?.[i]
      if (old && old.h === hashT(s.t)) return
      out.push({ book: b.id, ch: c.no, seg: i, s: sentences(s.o).map(([a, z]) => s.o.slice(a, z)), t: s.t })
    })
  }
  return out
}

const PROMPT = (inF, outF, tag) => `你做一件机械但要懂文意的活:把古书一段的现成白话译文,按原文的句子切开,让每一截译文对上那一句原文。用在书桌的沉浸阅读里:长段一屏只放几句原文,下面配这几句的译文。

输入文件是 JSON:items 数组,每项 { book, ch, seg, s:[原文逐句], t:整段译文 }。原文已经按句末标点(。！？；)切好,共 n 句;译文是一整段。
你要交:这段译文切成的 n 截,第 i 截是原文第 i 句的译文。

铁律:
1. **一个字都不许改**:n 截按顺序拼起来必须和 t 完全相同(标点、引号、空格都算)。只许决定在哪里切。
2. 每截都要有字;切点落在译文的标点之后(逗号、分号、句号、引号后都行),不要切在一个词中间。
3. 译文把两句原文并成一句译的,在译文里找最接近原文句界的那个逗号切开;译文语序和原文对不上、实在无法逐句对应的,这一段写 null(App 会退回整段译文)——宁可 null,不要硬切错位。
4. 原文某句只是「曰：」「何也？」这类短句的,对应的译文也可以很短,但不能为空。

输出文件是一个 JSON 对象:键是「书id.章.段」(照输入项,如 "sanming.3.12"),值是长度为 n 的字符串数组,或 null。输入的每一项都要有。

——
输入文件:${inF}
输出文件:${outF}(目录不在就建;写 JSON 时注意转义引号)

写完自查(只核不落盘):
  cd ${ROOT} && node scripts/desk/zen-align.mjs check ${tag}
它逐条列出拼不回原译文、截数不对、有空截的项。改到退出码 0(至多三轮;实在切不准的改成 null)。`

export function prep({ chars = 26000 } = {}) {
  const items = targets()
  fs.rmSync(path.join(WORK, 'in'), { recursive: true, force: true })
  const units = []; let cur = [], n = 0
  for (const it of items) {
    const w = it.s.join('').length + it.t.length
    if (cur.length && n + w > chars) { units.push(cur); cur = []; n = 0 }
    cur.push(it); n += w
  }
  if (cur.length) units.push(cur)
  const todo = units.map((u, k) => {
    const tag = pad(k + 1)
    const inF = path.join(WORK, 'in', `${tag}.json`), outF = path.join(WORK, 'out', `${tag}.json`)
    writeJson(inF, { items: u })
    fs.writeFileSync(path.join(WORK, 'in', `${tag}.md`), PROMPT(inF, outF, tag) + '\n')
    return { unit: tag, items: u.length, prompt: path.join(WORK, 'in', `${tag}.md`), out: outF }
  })
  writeJson(path.join(WORK, 'todo.json'), todo)
  console.log(`${items.length} 段 → ${units.length} 单元`)
}

/** 由 n 截求切点;对不上返回 null。 */
export function cutsOf(t, parts) {
  if (!Array.isArray(parts) || parts.some((p) => typeof p !== 'string')) return null
  if (strip(parts.join('')) !== strip(t)) return null
  // 截里的字可能少了 / 多了空白:按去空白后的长度在 t 上走
  const cuts = []; let pos = 0
  for (const p of parts.slice(0, -1)) {
    let need = strip(p).length
    while (need > 0 && pos < t.length) { if (!/\s/.test(t[pos])) need--; pos++ }
    cuts.push(pos)
  }
  return cuts
}

export function checkUnit(tag) {
  const inp = readJson(path.join(WORK, 'in', `${tag}.json`))
  const outF = path.join(WORK, 'out', `${tag}.json`)
  if (!fs.existsSync(outF)) return { fatal: '没有输出文件' }
  let out; try { out = readJson(outF) } catch (e) { return { fatal: `输出不是合法 JSON:${e.message}` } }
  const ok = {}, nul = [], bad = [], missing = []
  for (const it of inp.items) {
    const k = `${it.book}.${it.ch}.${it.seg}`
    if (!(k in out)) { missing.push(k); continue }
    const v = out[k]
    if (v === null) { nul.push(k); continue }
    if (!Array.isArray(v) || v.length !== it.s.length) { bad.push([k, `截数 ${Array.isArray(v) ? v.length : '非数组'},应为 ${it.s.length}`]); continue }
    const cuts = cutsOf(it.t, v)
    if (!cuts) { bad.push([k, '拼回去与原译文不同(改了字、漏了字或多了字)']); continue }
    const o = it.s.join('')
    if (!validTa(o, it.t, cuts)) { bad.push([k, '有空截(某一截没有字)']); continue }
    ok[k] = cuts
  }
  return { ok, nul, bad, missing, total: inp.items.length }
}

export function apply({ dry = false } = {}) {
  const dir = path.join(WORK, 'in')
  const byBook = {}
  let add = 0, nul = 0, skip = 0
  const items = new Map()
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    for (const it of readJson(path.join(dir, f)).items) items.set(`${it.book}.${it.ch}.${it.seg}`, it)
    const r = checkUnit(f.replace('.json', ''))
    if (r.fatal) { console.log(`  ${f}: ${r.fatal}`); continue }
    nul += r.nul.length; skip += r.bad.length + r.missing.length
    for (const [k, cuts] of Object.entries(r.ok)) {
      const it = items.get(k)
      ;(byBook[it.book] ??= have(it.book))
      ;(byBook[it.book][it.ch] ??= {})[it.seg] = { h: hashT(it.t), c: cuts }
      add++
    }
  }
  if (!dry) for (const [id, m] of Object.entries(byBook)) {
    const sorted = Object.fromEntries(Object.keys(m).sort((a, b) => a - b).map((ch) => [ch, Object.fromEntries(Object.keys(m[ch]).sort((a, b) => a - b).map((s) => [s, m[ch][s]]))]))
    fs.mkdirSync(AUTH, { recursive: true })
    fs.writeFileSync(path.join(AUTH, `${id}.json`), JSON.stringify(sorted) .replace(/\},"/g, '},\n"') + '\n')
  }
  console.log(`${dry ? '(dry) ' : ''}收 ${add} 段 · null ${nul} · 未收 ${skip} · ${Object.keys(byBook).length} 本`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, ...rest] = process.argv.slice(2)
  if (cmd === 'prep') { const i = rest.indexOf('--chars'); prep({ chars: i >= 0 ? Number(rest[i + 1]) : 26000 }) }
  else if (cmd === 'check') {
    const r = checkUnit(rest[0])
    if (r.fatal) { console.log('✗', r.fatal); process.exit(1) }
    r.bad.forEach(([k, w]) => console.log(`✗ ${k}:${w}`))
    if (r.missing.length) console.log(`✗ 缺 ${r.missing.length} 项:${r.missing.slice(0, 20).join(' ')}`)
    console.log(`${Object.keys(r.ok).length}/${r.total} 可收,null ${r.nul.length}`)
    process.exit(r.bad.length || r.missing.length ? 1 : 0)
  } else if (cmd === 'apply') apply({ dry: rest.includes('--dry') })
  else if (cmd === 'stats') { const d = path.join(WORK, 'out'); console.log(`输出 ${fs.existsSync(d) ? fs.readdirSync(d).length : 0} 单元`) }
  else { console.log('用法见文件头'); process.exit(2) }
}
