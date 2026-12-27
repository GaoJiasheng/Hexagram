#!/usr/bin/env node
// 命理译文展开(2026-12-27 owner「命理学这个译注是否可以再加厚一点」):几乎字对字的长段,把术语当场说清、把省掉的理由补上。
//   node scripts/desk/jobs/yiwen-thick.mjs prep              挑段切片 → scripts/.desk-jobs/yiwen-thick/in/NNN.json
//   node scripts/desk/jobs/yiwen-thick.mjs check NNN [out|rev]  代理自查
//   node scripts/desk/jobs/yiwen-thick.mjs apply [--write]   rev/ 落:译文真源 + 生成物 + 白话引文的旧译文 + 沉浸阅读切点(ts 逐句给的直接算出)
// 交回格式 { items: { "<书>.<章>.<段>": { ts:[逐句译文…] } | { t:"整段译文" } | { keep:"为什么不动" } } }
// 每项可另带 notes:{ add:[{k,d,x,r?}], fix:[{k,d,x,r?}] }——随译文补漏注、改错注(owner 12-27「注释是不是可以随着译文一起补」),落详注 xiangzhu;补后整段按入库规则(checkPlace)核
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj } from './jobs-lib.mjs'
import { sentences, needsAlign } from '../zen-split.mjs'
import { hashT } from '../zen-align.mjs'
import { checkPlace } from '../../lib/xiangzhu.mjs'

const DIR = jobDir(process.env.THICK_JOB || 'yiwen-thick') // 第二批另起目录:THICK_JOB=yiwen-thick2
const BOOKS = 'ditiansui zhenquan yuanhai qiongtong sanming shenfeng wuxingdayi lixuzhong luoluzi yuzhao tanyuan zengshan meihua ziwei'.split(' ')
const src = (...p) => path.join(ROOT, 'src/data/mingli', ...p)
const H = (s) => (String(s || '').match(/[\u4e00-\u9fff]/g) || []).length
const GZ = new Set('甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥')
const isTable = (o) => { const h = o.match(/[\u4e00-\u9fff]/g) || []; return /[⚊⚋]/.test(o) || (h.length && h.filter((c) => GZ.has(c)).length / h.length > 0.6) }
const MIN = 50, RATIO = Number(process.env.THICK_RATIO || 1.13), MAXC = 2600, PER = 16
const sent = (o) => sentences(o).map(([a, z]) => o.slice(a, z))
const [cmd, ...rest] = process.argv.slice(2)

if (cmd === 'prep') {
  const shards = [], stat = {}
  for (const b of BOOKS) {
    const c = rj(src('classics', b + '.json')).chapters, x = rj(src('xiangzhu', b + '.json'))
    let cur = null
    for (const ch of c) ch.paragraphs.forEach((p, i) => {
      const o = p.original, t = p.translation
      if (b === 'sanming' && ch.no >= 269 && ch.no <= 388) return // 日时断:一百二十章全是断语,不展开
      if (!t || isTable(o) || H(o) < MIN || H(t) / H(o) >= RATIO) return
      if (!cur || cur.items.length >= PER || cur.n + H(o) > MAXC) shards.push(cur = { book: b, n: 0, items: [] })
      cur.n += H(o)
      const before = ch.paragraphs[i - 1]
      cur.items.push({ id: `${b}.${ch.no}.${i}`, chapter: ch.title, before: before ? (before.translation || before.original).slice(-160) : '', s: sent(o), t, notes: (x[ch.no]?.[i] || []).map((n) => `${n.k}:${n.d}`) })
      ;(stat[b] ||= [0, 0])[0]++; stat[b][1] += H(o)
    })
  }
  fs.rmSync(path.join(DIR, 'in'), { recursive: true, force: true })
  shards.forEach((s, i) => wj(path.join(DIR, 'in', String(i + 1).padStart(3, '0') + '.json'), s))
  for (const d of ['out', 'rev']) fs.mkdirSync(path.join(DIR, d), { recursive: true })
  console.log(shards.length, '片', JSON.stringify(stat), '段', shards.reduce((a, s) => a + s.items.length, 0), '字', shards.reduce((a, s) => a + s.n, 0))
}

const XZ = {}
const xz = (b) => (XZ[b] ||= rj(src('xiangzhu', b + '.json')))
/** 补 / 改后的整段详注;没有改动返回 null */
function mergeNotes(id, o, r, w) {
  const add = r.notes?.add || [], fix = r.notes?.fix || []; if (!add.length && !fix.length) return null
  const [b, ch, i] = id.split('.'), list = [...(xz(b)[ch]?.[i] || [])], old = new Set(list.map((n) => n.k))
  for (const n of fix) { const at = list.findIndex((x) => x.k === n.k); if (at < 0) { w(`要改的注「${n.k}」原来没有`); continue } list[at] = { k: n.k, d: n.d, x: n.x, ...(n.r ? { r: n.r } : list[at].r ? { r: list[at].r } : {}) } }
  for (const n of add) { if (old.has(n.k)) { w(`「${n.k}」已有注:错了走 fix`); continue } list.push(n) }
  const { bad } = checkPlace(o, list, { strict: true }), mine = new Set([...add, ...fix].map((n) => n.k))
  for (const x of bad) if (mine.has(x.n?.k)) w(`注「${x.n?.k}」${x.why}(d 1–40 字,x 40–150 字,k 是原文子串、不与已有的注重叠)`)
  for (const n of [...add, ...fix]) if (/[,;:!?()"“”‘’]/.test((n.d || '') + (n.x || ''))) w(`注「${n.k}」有半角标点或弯引号`)
  return list.sort((a, z) => o.indexOf(a.k) - o.indexOf(z.k))
}
const BAD = ['你的命', '您', '建议你', '可据此判断', '由此可见你']
function audit(nn, sub) {
  const inp = rj(path.join(DIR, 'in', nn + '.json')), f = path.join(DIR, sub, nn + '.json'), errs = [], ok = []
  if (!fs.existsSync(f)) return { errs: ['没有 ' + f], ok }
  let d; try { d = rj(f) } catch (e) { return { errs: ['不是合法 JSON:' + e.message], ok } }
  for (const it of inp.items) {
    const r = d.items?.[it.id], w = (m) => errs.push(`${it.id}:${m}`)
    if (!r) { w('没有交代'); continue }
    const xzNew = mergeNotes(it.id, it.s.join(''), r, w)
    if (r.keep) { if (r.keep.length < 4) w('keep 要写明理由'); if (xzNew) ok.push({ ...it, xzNew }); continue }
    if (r.ts && (!Array.isArray(r.ts) || r.ts.length !== it.s.length || r.ts.some((x) => !x || typeof x !== 'string' || !x.trim()))) { w(`ts 要 ${it.s.length} 截、每截有字(现 ${r.ts?.length})`); continue }
    const t = r.ts ? r.ts.join('') : r.t
    if (!t) { w('没有 ts / t'); continue }
    const o = it.s.join(''), k = H(t) / H(o)
    if (t === it.t) w('和旧译文一样:不改就写 keep')
    if (k < 1.1 || k > 2.6) w(`译文是原文的 ${k.toFixed(2)} 倍,要在 1.1–2.6 之间`)
    if (/[,;:!?()"“”‘’]/.test(t)) w('有半角标点或弯引号(引号用「」『』)')
    if (/\n|\*\*|  /.test(t)) w('有换行 / 加粗 / 连空格')
    if ((t.match(/「/g) || []).length !== (t.match(/」/g) || []).length || (t.match(/『/g) || []).length !== (t.match(/』/g) || []).length) w('引号不成对')
    for (const b of BAD) if (t.includes(b)) w(`不许出现「${b}」`)
    ok.push({ ...it, o, nt: t, ts: r.ts, xzNew })
  }
  return { errs, ok }
}
if (cmd === 'check') { const { errs, ok } = audit(rest[0], rest[1] || 'out'); console.log(errs.length ? errs.join('\n') : 'OK', `\n改 ${ok.filter((x) => x.nt).length} 段 · 动注 ${ok.filter((x) => x.xzNew).length} 段 · 错 ${errs.length}`); process.exit(errs.length ? 1 : 0) }

if (cmd === 'apply') {
  const write = rest.includes('--write'), files = new Map()
  const open = (f) => { if (!files.has(f)) { const raw = fs.readFileSync(f, 'utf8'); files.set(f, { raw, obj: JSON.parse(raw) }) } return files.get(f).obj }
  const A = open(path.join(ROOT, 'scripts/authored/mingli-translations.json')), n = { 段: 0, 注段: 0, 引文: 0, 切点: 0, 引文待看: 0 }, miss = [], look = []
  for (const f of fs.readdirSync(path.join(DIR, 'in')).sort()) {
    const nn = f.slice(0, 3), { errs, ok } = audit(nn, 'rev')
    if (errs.length) { console.log(nn, '✗', errs.slice(0, 3).join(' | ')); continue }
    for (const it of ok) {
      const [b, ch, i] = it.id.split('.'), G = open(src('classics', b + '.json')), p = G.chapters.find((c) => c.no === +ch).paragraphs[+i], arr = A[b][ch]
      if (it.xzNew) { const X = open(src('xiangzhu', b + '.json')); if (JSON.stringify(X[ch]?.[i]) !== JSON.stringify(it.xzNew)) { (X[ch] ||= {})[i] = it.xzNew; n.注段++ } }
      if (!it.nt || p.translation === it.nt) continue
      if (p.translation !== it.t || arr[+i] !== it.t) { miss.push(it.id + ' 真源与备料时不同'); continue }
      p.translation = arr[+i] = it.nt; n.段++
      const B = open(src('baihua', b + '.json')), zf = path.join(ROOT, 'scripts/authored/desk-align', b + '.json')
      for (const [k, d] of Object.entries(B)) if (k === ch || k.startsWith(ch + '-')) for (const q of d.blocks || []) if (q.type === 'quote' && q.translation === it.t) { q.translation = it.nt; n.引文++ }
      if (it.ts && needsAlign(it.o, it.nt)) {
        const Z = open(zf); let at = 0; const c = it.ts.slice(0, -1).map((x) => (at += x.length)); (Z[ch] ||= {})[i] = { h: hashT(it.nt), c }; n.切点++
      }
    }
  }
  if (write) for (const [f, x] of files) { const ind = /\n( +)["[{]/.exec(x.raw)?.[1].length || 0, s = JSON.stringify(x.obj, null, ind) + (x.raw.endsWith('\n') ? '\n' : ''); if (s !== x.raw) fs.writeFileSync(f, s) }
  console.log(write ? '已落' : '(dry)', JSON.stringify(n), '没落', miss.length, miss.slice(0, 10).join(' | '))
}
