#!/usr/bin/env node
// 神峰通考录入讹字订正 · 落库与下游同步(2026-12-14;找 / 复核见 scripts/shenfeng-typo.mjs)。
//
//   node scripts/shenfeng-typo-apply.mjs fixes  [--from scripts/.shenfeng-typo/accepted.json]
//       把采纳清单写成 scripts/corpus/shenfeng-typos.json(fetch-corpus 的 inlineFixes,每条须在该章恰命中一处),
//       之后跑 node scripts/fetch-corpus.mjs mingli 重出原文,逐书 git diff 只许神峰变。
//   node scripts/shenfeng-typo-apply.mjs sync [--old <改前 classics/shenfeng.json>] [--write]
//       用「改前原文 → 改后原文」同步下游:注疏 term / 详注 k(按章段定位,只换落在改动处的那几个字);
//       白话 / 导读 / 读法 / 组包里引神峰原文的串(含 from 整串的换成 to);
//       注里说「疑为『X』之讹」的,改成「录文原作『旧』,据文义改」并列出来人看。不带 --write 只报。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const abs = (p) => path.join(ROOT, p)
const FIXES = 'scripts/corpus/shenfeng-typos.json'
const argv = process.argv.slice(2)
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null }
const WRITE = argv.includes('--write')

// 原文件缩进照旧写回
const indentOf = (txt) => (txt.match(/^\{\n( +)"/) || [])[1]?.length || 2
const save = (f, o, orig) => fs.writeFileSync(abs(f), JSON.stringify(o, null, indentOf(orig)) + (orig.endsWith('\n') ? '\n' : ''))

if (argv[0] === 'fixes') {
  const src = opt('--from') || 'scripts/.shenfeng-typo/accepted.json'
  const rows = rd(abs(src))
  const out = rows.map((r) => ({ ch: r.ch, from: r.from, to: r.to, reason: `${r.kind}:${r.basis}`.slice(0, 160) }))
    .sort((a, b) => a.ch - b.ch)
  fs.writeFileSync(abs(FIXES), JSON.stringify(out, null, 2) + '\n')
  console.log(`写 ${FIXES}:${out.length} 条`)
  process.exit(0)
}

if (argv[0] !== 'sync') { console.error('用法见文件头'); process.exit(2) }

// ── 改前 / 改后原文与改动处 ──
const oldBook = opt('--old') ? rd(path.resolve(opt('--old'))) : JSON.parse(execFileSync('git', ['show', 'HEAD:src/data/mingli/classics/shenfeng.json'], { cwd: ROOT, maxBuffer: 1 << 28 }).toString())
const newBook = rd(abs('src/data/mingli/classics/shenfeng.json'))
// 只取这次改前→改后真有变化的条目(该章 from 出现次数减少):拿上一轮落库后的快照当 --old 时,已落过的条目自动跳过(可分轮重跑)
const countIn = (book, f) => (book.chapters.find((x) => x.no === f.ch)?.paragraphs.map((p) => p.original).join('\n') || '').split(f.from).length - 1
const fixes = rd(abs(FIXES)).filter((f) => countIn(oldBook, f) > countIn(newBook, f))
// 每条 fix 的最小改动:from / to 去掉公共前后缀
const minimal = (f) => {
  const a = [...f.from], b = [...f.to]
  let pre = 0; while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++
  let suf = 0; while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++
  return { pre, oldMin: a.slice(pre, a.length - suf).join(''), newMin: b.slice(pre, b.length - suf).join('') }
}
const byChPara = new Map()   // `${ch}|${p}` → [{s,e,newMin,oldMin,from,to}](s/e:旧段内最小改动的码元位置)
for (const f of fixes) {
  const c = oldBook.chapters.find((x) => x.no === f.ch)
  const p = c.paragraphs.findIndex((x) => x.original.includes(f.from))
  const m = minimal(f)
  const at = c.paragraphs[p].original.indexOf(f.from)
  const s = at + [...f.from].slice(0, m.pre).join('').length
  const key = `${f.ch}|${p}`
  if (!byChPara.has(key)) byChPara.set(key, [])
  byChPara.get(key).push({ s, e: s + m.oldMin.length, ...m, from: f.from, to: f.to })
  const np = newBook.chapters.find((x) => x.no === f.ch).paragraphs[p].original
  if (!np.includes(f.to)) console.log(`⚠ 第 ${f.ch} 章第 ${p} 段:改后原文里没有「${f.to}」——先跑 fetch-corpus`)
}
// 旧段内 [a,b) 的串 → 新串(只换落在里头的最小改动)
const remap = (oldPara, sub) => {
  const fx = byChPara.get(oldPara.key) || []
  const a = oldPara.text.indexOf(sub)
  if (a < 0) return null
  const b = a + sub.length
  let out = sub, shift = 0
  for (const x of [...fx].sort((u, v) => u.s - v.s)) {
    if (x.e <= a || x.s >= b) continue
    if (x.s < a || x.e > b) return { partial: true }
    const i = x.s - a + shift
    out = out.slice(0, i) + x.newMin + out.slice(i + x.oldMin.length)
    shift += x.newMin.length - x.oldMin.length
  }
  return out === sub ? null : { out }
}
const oldPara = (ch, p) => ({ key: `${ch}|${p}`, text: oldBook.chapters.find((x) => x.no === Number(ch))?.paragraphs[p]?.original || '' })

const log = { changed: [], notes: [], partial: [] }
const NOTE_RE = /(疑为|疑是|当作|当为|应作|应为)「?([^」，。；,;]{1,8})」?之?(讹|误)[，。；,;]?/

// ── 注疏 / 详注:按章段定位 ──
for (const [file, keyField, noteFields] of [['src/data/mingli/zhushi-anchored/shenfeng.json', 'term', ['note']], ['src/data/mingli/xiangzhu/shenfeng.json', 'k', ['d', 'x']]]) {
  const orig = fs.readFileSync(abs(file), 'utf8'); const o = JSON.parse(orig); let n = 0
  for (const [ch, paras] of Object.entries(o)) for (const [p, arr] of Object.entries(paras)) {
    if (!byChPara.has(`${ch}|${p}`)) continue
    const op = oldPara(ch, Number(p))
    for (const a of arr) {
      const r = remap(op, a[keyField])
      if (r?.partial) { log.partial.push(`${file} ${ch}:${p}「${a[keyField]}」与改动处部分重叠`); continue }
      if (!r?.out) continue
      const oldTerm = a[keyField]
      log.changed.push(`${file} ${ch}:${p} ${keyField}「${oldTerm}」→「${r.out}」`); a[keyField] = r.out; n++
      // 这条注本是在说「此处疑讹」的:改成交代录文原作什么(只动讹字那一句,其余照留)
      for (const nf of noteFields) {
        if (typeof a[nf] !== 'string') continue
        const before = a[nf]
        let s2 = before.replace(/「([^」]{1,12})」(?:疑为|疑是|当作|当为|应作|应为)「([^」]{1,12})」之?(?:讹|误)[，。；,;]?/, (m0, x, y) => `录文「${y}」原作「${x}」，据文义改。`)
        if (s2 === before) s2 = before.replace(/(?:此处)?(?:疑为|疑是|当作|当为|应作|应为)「([^」]{1,12})」之?(?:讹|误)[，。；,;]?/, () => `录文原作「${oldTerm}」，据文义改。`)
        if (s2 === before) continue
        a[nf] = s2.replace(/。[，。；,;]/g, '。')
        log.notes.push(`${file} ${ch}:${p}「${a[keyField]}」:${before} ⇒ ${a[nf]}`); n++
      }
    }
  }
  if (WRITE && n) save(file, o, orig)
}

// ── 引原文的串:含 from 整串的换成 to(按章收窄)──
const chOfKey = (k) => Number(String(k).split('-')[0])
// 只动「引原文」的字段:行文(text / caption / translation …)里提到讹字的多半正在讲它(「底本作 X,疑为 Y 之讹」),
// 整串替换会写出「Y 疑为 Y 之讹」——那类句子另列,人来改
const QUOTE_KEYS = new Set(['original', 'quote', 'k', 'kw', 'q', 'term', 'cite', 'from'])
const replaceIn = (node, chFix, where) => {
  if (Array.isArray(node)) return node.forEach((x) => replaceIn(x, chFix, where))
  if (!node || typeof node !== 'object') return
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === 'string' && !QUOTE_KEYS.has(k)) {
      if (chFix.some((f) => v.includes(f.from))) log.prose = [...(log.prose || []), `${where} ${k}:${v.slice(0, 160)}`]
      continue
    }
    if (typeof v === 'string') {
      let s = v
      for (const f of chFix) if (s.includes(f.from)) s = s.split(f.from).join(f.to)
      if (s !== v) { node[k] = s; log.changed.push(`${where} ${k}`) }
    } else replaceIn(v, chFix, where)
  }
}
const fixesOfCh = (ch) => fixes.filter((f) => f.ch === ch)
// 神峰自己的白话(章键)、书级导读(quote 带 cite.ch)、读法真源(带 ch 的对象)
for (const file of ['src/data/mingli/baihua/shenfeng.json', 'src/data/mingli/daodu/shenfeng.json', 'scripts/authored/desk-study/shenfeng.json']) {
  if (!fs.existsSync(abs(file))) continue
  const orig = fs.readFileSync(abs(file), 'utf8'); const o = JSON.parse(orig); const before = log.changed.length
  if (file.includes('/baihua/')) for (const [k, art] of Object.entries(o)) replaceIn(art, fixesOfCh(chOfKey(k)), `${file} #${k}`)
  else replaceIn(o, fixes, file)   // 导读与读法跨章引,from 在全书恰一处的才算(见下)
  if (WRITE && log.changed.length > before) save(file, o, orig)
}
// 跨书文件:只动标着 book / slug = shenfeng 的对象
const scoped = (node, where) => {
  if (Array.isArray(node)) return node.forEach((x) => scoped(x, where))
  if (!node || typeof node !== 'object') return
  if (node.book === 'shenfeng' || node.slug === 'shenfeng') { replaceIn(node, Number.isInteger(node.ch) ? fixesOfCh(node.ch) : fixes, where); return }
  for (const v of Object.values(node)) scoped(v, where)
}
for (const file of ['scripts/authored/desk-base/mingli.json', 'src/data/mingli/concepts.json', 'src/data/concepts.json']) {
  if (!fs.existsSync(abs(file))) continue
  const orig = fs.readFileSync(abs(file), 'utf8'); const o = JSON.parse(orig); const before = log.changed.length
  scoped(o, file)
  if (WRITE && log.changed.length > before) save(file, o, orig)
}
// 全书只出现一次的 from 才可不按章收窄(导读 / 读法里的引文)
const whole = oldBook.chapters.map((c) => c.paragraphs.map((p) => p.original).join('')).join('\n')
for (const f of fixes) if (whole.split(f.from).length - 1 > 1) console.log(`ℹ「${f.from}」全书出现不止一处:导读 / 读法若引到别处同串会被一起换,核 diff`)

const out = 'scripts/.shenfeng-typo/sync-log.json'
fs.mkdirSync(path.dirname(abs(out)), { recursive: true })
fs.writeFileSync(abs(out), JSON.stringify(log, null, 2) + '\n')
console.log(`${WRITE ? '已写' : '(只报)'}:改串 ${log.changed.length} · 改「之讹」注 ${log.notes.length} · 部分重叠须人看 ${log.partial.length} → ${out}`)
