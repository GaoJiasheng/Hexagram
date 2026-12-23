#!/usr/bin/env node
// qc-recheck:段旨与逐句译文切点的复查(2026-12-23 抽检:段旨 926 条错 26,25 条在命理;切点 3527 句错 5,4 处在五行大义)。
// Codex 逐条对原文核,只交「要改的」;apply 过同一套闸再写真源(段旨 → desk-study marks.gist,切点 → desk-align c)。
//   node scripts/desk/jobs/qc-recheck.mjs seed <badgist.json>    # 先把抽检已坐实的几条改掉
//   node scripts/desk/jobs/qc-recheck.mjs prep [cuts.json]       # 命理段旨全部 + 可疑切点
//   node scripts/desk/jobs/qc-recheck.mjs run [--concurrency 4] [--dry-run]
//   node scripts/desk/jobs/qc-recheck.mjs apply [--dry]
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj, len, runUnits, cliOpts } from './jobs-lib.mjs'
import { getBook } from '../concepts-lib.mjs'
import { checkStudy, makeBookGetter } from '../check-desk-study.mjs'
import { validTa } from '../zen-split.mjs'
import { hashT } from '../zen-align.mjs'

const DIR = jobDir('qc-recheck')
const ML = ['zhenquan', 'ditiansui', 'qiongtong', 'sanming', 'yuanhai', 'lixuzhong', 'luoluzi', 'yuzhao', 'wuxingdayi', 'shenfeng', 'zengshan', 'meihua', 'ziwei', 'tanyuan']
const studyF = (id) => path.join(ROOT, `scripts/authored/desk-study/${id}.json`)
const alignF = (id) => path.join(ROOT, `scripts/authored/desk-align/${id}.json`)
const BAD = /^(本诗|此诗|诗中|这首|本段|此段|这一段|本章|书里|书中|经文|原文|作者|文中|这里|此处|述|言)|书桌|App|材料|导读|段号/
const RED = /主富贵|必凶|此命|注定|必死|大吉|大凶/
const whyBad = (v) => typeof v !== 'string' || !v.trim() ? '空' : len(v) > 30 ? `${len(v)} 字超 30` : /[,;:?!“”‘’]/.test(v) ? '半角标点或弯引号' : BAD.test(v) ? '套话头或指产品' : RED.test(v) ? '红线词' : null
const like = (f) => (/\n( +)"/.exec(fs.readFileSync(f, 'utf8'))?.[1] || '  ').length

function prep(cutsF) {
  fs.rmSync(path.join(DIR, 'in'), { recursive: true, force: true })
  let n = 0, g = 0
  for (const id of ML) {
    const marks = rj(studyF(id)).marks || {}, book = getBook(id)
    let cur = [], ch = 0, k = 0
    const flush = () => { if (cur.length) { wj(path.join(DIR, 'in', `g-${id}-${String(++k).padStart(3, '0')}.json`), { kind: 'gist', book: book.title || id, id, items: cur }); n++ } cur = []; ch = 0 }
    for (const c of book.chapters) {
      const rows = c.segs.map((s, i) => ({ at: `${c.no}.${i}`, chapter: c.title, o: s.o, t: s.t || '', gist: marks[c.no]?.[i]?.gist })).filter((x) => x.o)
      for (const r of rows) {
        const z = len(r.o) + len(r.t) + 40
        if (ch + z > 11000) flush()
        cur.push(r); ch += z; if (r.gist) g++
      }
    }
    flush()
  }
  let m = 0
  if (cutsF) {
    const cuts = rj(cutsF)
    for (let i = 0; i < cuts.length; i += 120) { wj(path.join(DIR, 'in', `c-${String(i / 120 + 1).padStart(3, '0')}.json`), { kind: 'cut', items: cuts.slice(i, i + 120) }); n++; m += Math.min(120, cuts.length - i) }
  }
  console.log(`→ ${n} 单元 · 段旨 ${g} 条 · 切点 ${m} 处`)
}

const inp = (u) => rj(path.join(DIR, 'in', u.name + '.json'))
const instruction = (u) => {
  const x = inp(u)
  const tail = '\n只读当前目录的 input.json,只写当前目录的 result.json。全部看完再写,逐条看、不要抽样,也不要用脚本代替阅读。最后一条消息只回「已写入」。'
  if (x.kind === 'cut') return `input.json 里 items 是古籍逐句译文的切点:s 是相邻两句原文,p 是把现成译文切开后分给这两句的两条译文。这批切点没有落在标点后,或交界处有重复短语,逐处判断切得对不对。
只有真切错才改:把一个词切成两半;属于前句的字落到后句(或反过来);重复短语处切早 / 切晚。译文把两句合译、只能就近切、又没有切开词的,不改。
改的时候 p 两条拼起来必须与原来一字不差(含标点),只挪切点。
result.json:{"checked":处数,"fixes":[{"id","i","p":["前条","后条"],"why"}]}${tail}`
  return `input.json 是古籍《${x.book}》按章按段排的材料:o 原文,t 站内译文,gist 是这一段的「段旨」(≤30 字一句概括;没有 gist 的段只作上下文)。逐条拿原文核段旨,只挑**真有问题**的:
- wrong:与原文相反、主语弄反、人名 / 数字 / 年月日时 / 干支 / 术语错、张冠李戴、把别段的内容写进来(四柱命例承上段命题的除外);
- misleading:漏掉关键条件、因果或对象,读者会得出与原文不同的意思;
- redline:直陈死亡、寿夭、淫、克配偶、官非丧祸一类断语,而没有「书称」「诗云」「旧说」「赋以……论」这类转述口吻。
只是可以写得更好的**不算**,不要改。译文若与原文冲突,以原文为准。
改法 gist:≤30 字(标点算字),全角标点,直角引号;说清这一段讲什么;不以「本段 / 此段 / 本章 / 书里 / 书中 / 原文 / 作者 / 文中 / 这里 / 述 / 言」起头;不出现「主富贵、必凶、此命、注定、必死、大吉、大凶」;保留原文人物称呼。
result.json:{"checked":有 gist 的条数,"fixes":[{"at","type":"wrong|misleading|redline","why":"原文哪几个字证明它错","gist":"改法"}]}(没有要改的就给空数组)${tail}`
}
function validate(u, r) {
  const x = inp(u)
  if (!r || !Array.isArray(r.fixes) || typeof r.checked !== 'number') return { ok: false, why: '缺 checked / fixes' }
  const fixes = [], drop = []
  if (x.kind === 'cut') {
    const m = new Map(x.items.map((c) => [c.id + '|' + c.i, c]))
    for (const f of r.fixes) {
      const c = m.get(f.id + '|' + f.i)
      if (!c || !Array.isArray(f.p) || f.p.length !== 2 || f.p.join('') !== c.p.join('') || !f.p[0] || !f.p[1]) drop.push(f); else if (f.p[0] !== c.p[0]) fixes.push({ ...f, d: f.p[0].length - c.p[0].length })
    }
  } else {
    const want = x.items.filter((i) => i.gist)
    if (r.checked < want.length * 0.95) return { ok: false, why: `只核了 ${r.checked} / ${want.length}` }
    const m = new Map(want.map((i) => [i.at, i]))
    for (const f of r.fixes) { const why = !m.has(f.at) ? '没有这一条' : whyBad(f.gist); if (why) drop.push({ ...f, drop: why }); else fixes.push({ ...f, id: x.id, was: m.get(f.at).gist }) }
  }
  if (drop.length > 2 && drop.length > r.fixes.length / 3) return { ok: false, why: `不合格的改法 ${drop.length} 条:${JSON.stringify(drop[0]).slice(0, 200)}` }
  return { ok: true, out: { checked: r.checked, fixes, drop } }
}

function writeGists(list, dry) {
  const by = {}
  for (const f of list) (by[f.id] ||= []).push(f)
  const books = makeBookGetter()
  for (const [id, fs_] of Object.entries(by)) {
    const file = studyF(id), pack = rj(file), before = new Set(checkStudy(pack, getBook(id), { books }).errors || [])
    let n = 0; const stale = []
    for (const f of fs_) { const [c, s] = f.at.split('.'); const k = pack.marks?.[c]?.[s]; if (k?.gist === f.was) { k.gist = f.gist; n++ } else stale.push(f.at) }
    const errs = (checkStudy(pack, getBook(id), { books }).errors || []).filter((e) => !before.has(e))
    if (errs.length) { console.log(`✗ ${id} 过闸不合,不写:`, errs.slice(0, 5)); continue }
    if (!dry) fs.writeFileSync(file, JSON.stringify(pack, null, like(file)) + '\n')
    console.log(`${dry ? '(dry) ' : ''}${id}: 段旨改 ${n}${stale.length ? ` · 原文案已变 ${stale.join(' ')}` : ''}`)
  }
}
function apply(dry) {
  const outs = fs.readdirSync(path.join(DIR, 'out')).filter((f) => f.endsWith('.json')).map((f) => [f, rj(path.join(DIR, 'out', f))])
  writeGists(outs.filter(([f]) => f.startsWith('g-')).flatMap(([, o]) => o.fixes), dry)
  const cuts = {}
  for (const [f, o] of outs) if (f.startsWith('c-')) for (const x of o.fixes) { const [id, c, s] = x.id.split('.'); (cuts[id] ||= []).push({ c, s, i: x.i, d: x.d }) }
  for (const [id, xs] of Object.entries(cuts)) {
    const file = alignF(id), a = rj(file), book = getBook(id); let n = 0
    const seg = {}; for (const x of xs) (seg[x.c + '.' + x.s] ||= []).push(x)
    for (const [k, ys] of Object.entries(seg)) {
      const [c, s] = k.split('.'), e = a[c]?.[s], S = book.chapters.find((q) => String(q.no) === c)?.segs[s]
      if (!e || !S || e.h !== hashT(S.t)) { console.log(`  ! ${id}.${k} 译文已变,跳过`); continue }
      const cc = [...e.c]; for (const y of ys) cc[y.i] += y.d
      if (cc.some((v, i) => i && v <= cc[i - 1] && e.c[i] > e.c[i - 1]) || !validTa(S.o, S.t, cc)) { console.log(`  ! ${id}.${k} 改后切点不合法,跳过`); continue }
      e.c = cc; n += ys.length
    }
    if (!dry) fs.writeFileSync(file, JSON.stringify(a).replace(/\},"/g, '},\n"') + '\n')   // 与 zen-align 写法一致
    console.log(`${dry ? '(dry) ' : ''}${id}: 切点改 ${n}`)
  }
}

const argv = process.argv.slice(2), o = cliOpts()
if (argv[0] === 'seed') writeGists(rj(argv[1]).map((b) => ({ id: b.book, at: b.at, was: b.gist, gist: b.fix })), argv.includes('--dry'))
else if (argv[0] === 'prep') prep(argv[1])
else if (argv[0] === 'apply') apply(argv.includes('--dry'))
else {
  const d = path.join(DIR, 'in')
  const us = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => ({ name: f.slice(0, -5) })) : []
  process.exit(await runUnits({ job: 'qc-recheck', units: us, instruction, validate, conc: o.conc, dryRun: o.dryRun, limit: o.limit, files: (u) => [[path.join(DIR, 'in', u.name + '.json'), 'input.json']], chars: (u) => fs.statSync(path.join(DIR, 'in', u.name + '.json')).size / 3, outChars: () => 1200 }))
}
