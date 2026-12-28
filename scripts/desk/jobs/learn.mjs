#!/usr/bin/env node
// 命理学习体验的另外四样内容(2026-12-28;规格 docs/desk-reading-spec.md §6.16–§6.19):
//   same  几本书引了同一造:各书怎么说、差别在哪     → scripts/authored/desk-learn/same.json
//   needs 每章真正要先懂的概念(2–5 个)             → scripts/authored/desk-learn/needs.json
//   reads 学完一课能读懂哪几段 + 十四本的先后         → scripts/authored/desk-learn/reads.json
//   year  十干走一年:十二个月之间变了什么            → scripts/authored/desk-learn/year.json
// 用法:learn.mjs prep | check <kind> <NNN> [out|rev|fin] | apply <kind> [--write]
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj, len } from './jobs-lib.mjs'
import { VERDICT_RE } from '../mingli-guide.mjs'
import * as G from '../../../src/features/shared/ganzhi/index.js'

const DIR = jobDir('learn'), OUT = path.join(ROOT, 'scripts/authored/desk-learn')
const BOOKS = 'ditiansui zhenquan yuanhai qiongtong sanming shenfeng wuxingdayi lixuzhong luoluzi yuzhao tanyuan zengshan meihua ziwei'.split(' ')
const PUB = path.join(ROOT, 'public/desk/v1'), man = rj(path.join(PUB, 'manifest.json')), C = {}
const book = (id) => (C[id] ||= (() => { const b = man.books.find((x) => x.id === id); return { pack: rj(path.join(PUB, b.file)), study: rj(path.join(PUB, b.study.file)), title: b.title } })())
const seg = (id, ch, s) => book(id).pack.chapters.find((c) => c.no === ch)?.segs?.[s]
const base = rj(path.join(ROOT, 'scripts/authored/desk-base/mingli.json')), idOf = new Map(Object.entries(base.concepts).map(([id, c]) => [c.name, id]))
const H = (s) => (String(s || '').match(/[\u4e00-\u9fff]/g) || []).length
const HALF = /[,;:!?()"“”‘’]/
const nn = (i) => String(i + 1).padStart(3, '0')
const [cmd, kind, id, where = 'out'] = process.argv.slice(2)
const own = (e, tag, v, max) => { if (typeof v !== 'string' || !v) return e.push(`${tag} 缺`); if (len(v) > max) e.push(`${tag} 超 ${max} 字(现 ${len(v)})`); const m = v.match(VERDICT_RE); if (m) e.push(`${tag} 含断语用字「${m[0]}」`); if (HALF.test(v)) e.push(`${tag} 有半角标点或弯引号`) }
const sub = (e, tag, at, k, min = 4, max = 44) => { const t = seg(at.book, at.ch, at.seg)?.o; if (typeof t !== 'string') return e.push(`${tag} 落点 ${at.book} ${at.ch}.${at.seg} 不在`); if (len(k) < min || len(k) > max) e.push(`${tag} 原话须 ${min}–${max} 字(现 ${len(k)})`); if (!t.includes(k)) e.push(`${tag}「${k}」不是 ${at.book} ${at.ch}.${at.seg} 原文的子串`) }

function sameGroups() {
  const by = {}
  for (const b of BOOKS) for (const p of book(b).study.pillars || []) if (p.kind === 'case') (by[p.pillars.join(' ')] ||= []).push({ book: b, ch: p.ch, seg: p.seg, raw: p.raw })
  return Object.entries(by).filter(([, v]) => new Set(v.map((x) => x.book)).size > 1).map(([k, v]) => ({ key: k, at: v }))
}
if (cmd === 'prep') {
  for (const k of ['same', 'needs', 'reads', 'year']) for (const d of ['in', 'out', 'rev', 'fin', 'tmp']) fs.mkdirSync(path.join(DIR, k, d), { recursive: true })
  // same
  const gs = sameGroups()
  for (let i = 0; i * 9 < gs.length; i++) {
    const part = gs.slice(i * 9, i * 9 + 9), L = []
    for (const g of part) {
      const p = g.key.split(' '), day = p[2][0]
      L.push(`\n=== ${g.key}`, '机算 ' + p.map((z, k) => `${'年月日时'[k]}${z}(${k === 2 ? '日主' : G.shishen(day, z[0])}·${z[1]}藏${G.cangGan(z[1]).map((x) => x + G.shishen(day, x)).join('/')})`).join(' '))
      g.at.forEach((a, j) => {
        const c = book(a.book).pack.chapters.find((x) => x.no === a.ch), o = c.segs[a.seg].o, at = Math.max(0, o.indexOf(a.raw))
        L.push(`  〔${j}〕《${book(a.book).title}》${a.book} 第 ${a.ch} 章「${c.title}」`)
        for (let s = Math.max(0, a.seg - 1); s <= a.seg + 2 && c.segs[s]; s++) L.push(`     [${s}] ` + (s === a.seg ? o.slice(Math.max(0, at - 160), at + 320) : s < a.seg ? c.segs[s].o.slice(-160) : c.segs[s].o.slice(0, 260)))
      })
    }
    fs.writeFileSync(path.join(DIR, 'same/in', nn(i) + '.txt'), L.join('\n') + '\n'); wj(path.join(DIR, 'same/in', nn(i) + '.ids.json'), part)
  }
  // needs
  const terms = Object.values(base.concepts).map((c) => ({ n: c.name, w: [c.name, ...(c.aliases || [])].filter((w) => [...w].length >= 2) }))
  let cur = null; const sh = []
  for (const b of BOOKS) { cur = null; for (const c of book(b).pack.chapters) {
    if (b === 'sanming' && c.no >= 269 && c.no <= 388) continue
    const t = c.segs.map((s) => s.o || '').join('\n'); if (H(t) < 12) continue
    if (!cur || cur.items.length >= 34) sh.push(cur = { book: b, items: [] })
    const hit = terms.map((x) => ({ n: x.n, c: x.w.reduce((a, w) => a + t.split(w).length - 1, 0) })).filter((x) => x.c).sort((a, z) => z.c - a.c).slice(0, 22)
    const mid = t.length > 700 ? t.slice(0, 330) + '……' + t.slice(Math.floor(t.length / 2), Math.floor(t.length / 2) + 180) : t.slice(0, 520)
    cur.items.push({ ch: c.no, s: `\n== ${c.no} ${c.title}(${H(t)} 字)\n文内出现:${hit.map((x) => x.n + x.c).join(' ') || '无'}\n${mid.replace(/\n/g, ' ')}` })
  } }
  sh.forEach((s, i) => { fs.writeFileSync(path.join(DIR, 'needs/in', nn(i) + '.txt'), `书:${s.book}《${book(s.book).title}》\n` + s.items.map((x) => x.s).join('\n') + '\n'); wj(path.join(DIR, 'needs/in', nn(i) + '.ids.json'), { book: s.book, chs: s.items.map((x) => x.ch) }) })
  fs.writeFileSync(path.join(DIR, 'CONCEPTS.txt'), Object.values(base.concepts).map((c) => `${c.name}:${c.brief}`).join('\n') + '\n')
  // reads
  const L = ['十课:']
  base.course.forEach((c, i) => L.push(`${i + 1}. ${c.title} —— ${c.note || ''} 课里的卡:${c.steps.filter((s) => s.concept).map((s) => base.concepts[s.concept]?.name).join('、')};课里已读的原文:${c.steps.filter((s) => s.at).map((s) => `${s.at.book} ${s.at.ch}.${s.at.seg}`).join('、')}`))
  L.push('\n十四本与章目(书桌内容包在 public/desk/v1,见 manifest.json;章号 = no,段下标从 0):')
  for (const b of BOOKS) { const p = book(b).pack; L.push(`\n${b}《${book(b).title}》${p.chapters.length} 章:` + p.chapters.filter((c) => !(b === 'sanming' && c.no >= 269 && c.no <= 388)).map((c) => `${c.no}${c.title}`).join(' ')) }
  fs.writeFileSync(path.join(DIR, 'reads/in/001.txt'), L.join('\n') + '\n')
  // year
  const m = rj(path.join(ROOT, 'src/data/mingli/matrix/qiongtong.json')).cells
  G.GAN.forEach((g, i) => {
    const c = m.filter((x) => x.gan === g), ch = i + 2, P = book('qiongtong').pack.chapters.find((x) => x.no === ch)
    fs.writeFileSync(path.join(DIR, 'year/in', nn(i) + '.txt'), `${g}${G.ganWuxing(g)} 《穷通宝鉴》第 ${ch} 章\n\n十二格(先后取哪个字、原话、已有的一句说明):\n` + c.map((x) => `${x.month}(${x.quotePara}) 取 ${x.yong.join(' ')}「${x.quote}」${x.gist}${x.unsure ? ' ※两说:' + x.unsure : ''}`).join('\n') + '\n\n原文与译文:\n' + P.segs.filter((s) => H(s.o) > 14).map((s) => `[${P.segs.indexOf(s)}] ${s.o}\n   译:${s.t || ''}`).join('\n') + '\n')
  })
  console.log('same', gs.length, '造', Math.ceil(gs.length / 9), '片 · needs', sh.reduce((a, s) => a + s.items.length, 0), '章', sh.length, '片 · year 10 片 · reads 1 片')
}
function load(k, n, w) {
  const f = path.join(DIR, k, w, n + '.json'), e = []
  if (!fs.existsSync(f)) return { e: [`没有 ${k}/${w}/${n}.json`] }
  let r; try { r = rj(f) } catch (x) { return { e: ['不是合法 JSON:' + x.message] } }
  if (k === 'same') {
    const ids = rj(path.join(DIR, k, 'in', n + '.ids.json'))
    for (const g of ids) {
      const x = (r.items || []).find((y) => y.key === g.key); if (!x) { if (!(r.skip || []).some((s) => s.key === g.key && H(s.why) > 5)) e.push('漏了 ' + g.key); continue }
      own(e, g.key + ' note', x.note, 70); own(e, g.key + ' title', x.title, 14)
      if (!['differ', 'angle', 'copy'].includes(x.kind)) e.push(g.key + ' kind 须 differ / angle / copy')
      if (!Array.isArray(x.at) || x.at.length < 2) { e.push(g.key + ' at 不足 2'); continue }
      if (new Set(x.at.map((a) => g.at[a.i]?.book)).size < 2) e.push(g.key + ' 须至少两本书')
      for (const a of x.at) { const s = g.at[a.i]; if (!s) { e.push(`${g.key} i=${a.i} 越界`); continue } own(e, `${g.key}〔${a.i}〕say`, a.say, 46); if (a.k != null) sub(e, `${g.key}〔${a.i}〕`, { ...s, seg: a.seg ?? s.seg }, a.k) }
    }
  } else if (k === 'needs') {
    const ids = rj(path.join(DIR, k, 'in', n + '.ids.json')); r = r.items || r
    for (const c of ids.chs) { const a = r[c]; if (!Array.isArray(a)) { e.push(`漏了第 ${c} 章`); continue } if (a.length > 5) e.push(`第 ${c} 章多于 5 个`); if (new Set(a).size !== a.length) e.push(`第 ${c} 章重复`); for (const x of a) if (!idOf.has(x)) e.push(`第 ${c} 章「${x}」不是卡名`) }
    return { e, r, ids }
  } else if (k === 'reads') {
    if (r.lessons?.length !== 10) e.push('lessons 须 10 课')
    ;(r.lessons || []).forEach((l, i) => { if (!Array.isArray(l) || l.length < 3 || l.length > 5) e.push(`第 ${i + 1} 课须 3–5 段`); else l.forEach((x, j) => { own(e, `第 ${i + 1} 课 ${j} why`, x.why, 40); sub(e, `第 ${i + 1} 课 ${j}`, x, x.k, 2, 30) }); if (Array.isArray(l) && new Set(l.map((x) => x.book)).size < 2) e.push(`第 ${i + 1} 课只有一本书`) })
    const all = (r.road || []).flatMap((s) => s.books.map((b) => b.book)); if (all.length !== 14 || new Set(all).size !== 14) e.push(`road 须 14 本各一次(现 ${all.length})`)
    ;(r.road || []).forEach((s, i) => { own(e, `road[${i}].title`, s.title, 12); own(e, `road[${i}].note`, s.note, 60); if (!(s.after >= 0 && s.after <= 10)) e.push(`road[${i}].after 须 0–10`); s.books.forEach((b) => { if (!BOOKS.includes(b.book)) e.push(`road ${b.book}?`); own(e, `road ${b.book} why`, b.why, 50); if (!seg(b.book, b.ch, 0)) e.push(`road ${b.book} 从第 ${b.ch} 章起:没有`) }) })
  } else if (k === 'year') {
    const g = G.GAN[+n - 1], ch = +n + 1
    own(e, 'say', r.say, 60)
    if (!Array.isArray(r.months) || r.months.length !== 12) e.push('months 须 12 条'); else r.months.forEach((x, i) => { own(e, `months[${i}].now`, x.now, 40); if (i) own(e, `months[${i}].turn`, x.turn, 40) })
    if (!Array.isArray(r.seasons) || r.seasons.length !== 4) e.push('seasons 须 4 条'); else r.seasons.forEach((x, i) => { own(e, `seasons[${i}].title`, x.title, 12); own(e, `seasons[${i}].say`, x.say, 48); if (!/^[\x20-\x7e]{120,900}$/.test(x.scene || '')) e.push(`seasons[${i}].scene 须英文 120–900 字符`); if (!Array.isArray(x.basis) || !x.basis.length) e.push(`seasons[${i}].basis 缺`); else x.basis.forEach((b) => sub(e, `seasons[${i}].basis`, { book: 'qiongtong', ch: b.ch ?? ch, seg: b.seg }, b.k, 3, 60)) })
    r = { gan: g, ...r }
  }
  return { e, r }
}
if (cmd === 'check') { const { e } = load(kind, id, where); if (e.length) { console.log(e.join('\n')); console.log(`✗ ${e.length} 处`); process.exit(1) } console.log('OK') }
if (cmd === 'apply') {
  let out = kind === 'needs' ? rj(path.join(OUT, 'needs.json')) : /* 别的组的也在同一个文件里,只换命理的 */ kind === 'same' || kind === 'year' ? [] : null, bad = 0
  for (const f of fs.readdirSync(path.join(DIR, kind, 'in')).filter((x) => x.endsWith('.txt')).sort()) {
    const n = f.slice(0, 3), w = ['fin', 'rev', 'out'].find((d) => fs.existsSync(path.join(DIR, kind, d, n + '.json'))) || 'out', { e, r, ids } = load(kind, n, w)
    if (e.length) { bad++; console.log(n, w, e.slice(0, 3).join(' | ')); continue }
    if (w === 'out' && kind !== 'needs') console.log(n, '⚠ 只有起草稿')
    if (kind === 'needs') { const o = (out[ids.book] ||= {}); for (const c of ids.chs) o[c] = r[c].map((x) => idOf.get(x)) }
    else if (kind === 'same') { const gs = rj(path.join(DIR, 'same/in', n + '.ids.json')); for (const x of r.items) { const g = gs.find((y) => y.key === x.key); out.push({ pillars: x.key.split(' '), kind: x.kind, title: x.title, note: x.note, at: x.at.map((a) => ({ ...g.at[a.i], say: a.say, ...(a.k ? { k: a.k, kseg: a.seg ?? g.at[a.i].seg } : {}) })) }) } }
    else if (kind === 'year') { r.seasons.forEach((x) => { x.title = x.title.replace(/^[春夏秋冬]\uff1a/, '') }); out.push(r) } else out = r
  }
  console.log(kind, '坏', bad, Array.isArray(out) ? out.length : Object.keys(out || {}).length)
  if (process.argv.includes('--write') && !bad) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, kind + '.json'), Array.isArray(out) ? '[\n' + out.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n' : JSON.stringify(out, null, kind === 'needs' ? 0 : 1) + '\n'); console.log('写了', kind + '.json') }
}
