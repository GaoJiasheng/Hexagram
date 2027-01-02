#!/usr/bin/env node
// site-check 的后半截:Codex 的提案 → Claude 逐条审 → 落真源。
//   node scripts/desk/jobs/site-check-audit.mjs prep [组/书…]     # 只收「整本已核完、还没审过」的书;分片 → audit/in/<批>-NNN.json,打印 Workflow 参数
//   Workflow({ scriptPath: 'scripts/desk/jobs/site-check-audit-wf.js', args: { dir, batch, n } })
//   node scripts/desk/jobs/site-check-audit.mjs check             # 核每片裁决齐不齐
//   node scripts/desk/jobs/site-check-audit.mjs apply [--dry]     # accept / custom 落:译文真源 + 生成物同改,锚注,延伸;白话 quote.translation 同步
//   node scripts/desk/jobs/site-check-audit.mjs verify            # 译文真源与生成物逐段相等
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj } from './jobs-lib.mjs'
import { hexNotes } from './site-check.mjs'

const DIR = jobDir(process.env.SITE_JOB || 'site-check'), AU = path.join(DIR, 'audit')
const src = (...p) => path.join(ROOT, 'src/data', ...p)
const auth = (f) => path.join(ROOT, 'scripts/authored', f)
const PER = 36, MAXC = 26000
const ls = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort() : [])
const doneF = path.join(AU, 'books.json') // { 'ru~daxue': 批号 }

function prep(args) {
  const ins = ls(path.join(DIR, 'in')).map((f) => f.slice(0, -5)), by = {}
  for (const n of ins) { const k = n.split('~').slice(0, 2).join('~'); (by[k] ||= []).push(n) }
  const seen = fs.existsSync(doneF) ? rj(doneF) : {}
  const batch = 'b' + (Math.max(0, ...Object.values(seen).map((b) => +b.slice(1))) + 1)
  const want = args.length ? new Set(args.map((a) => a.replace('/', '~'))) : null
  const shards = []; let cur = [], size = 0, books = 0, total = 0
  const flush = () => { if (cur.length) shards.push(cur); cur = []; size = 0 }
  for (const [k, us] of Object.entries(by)) {
    if (seen[k] || (want && !want.has(k)) || us.some((u) => !fs.existsSync(path.join(DIR, 'out', u + '.json')))) continue
    seen[k] = batch; books++
    const title = rj(path.join(DIR, 'in', us[0] + '.json')).book
    for (const u of us) rj(path.join(DIR, 'out', u + '.json')).issues.map((x, i) => ({ x, i }))
      // 同一段、同一层、同一条注的排到一起(两道提案是前后拼的),二审才看得出互相冲突的
      .sort((a, b) => Number(a.x.ch) - Number(b.x.ch) || a.x.seg - b.x.seg || String(a.x.layer).localeCompare(b.x.layer) || String(a.x.term).localeCompare(b.x.term) || a.i - b.i).forEach(({ x, i }) => {
      const it = { id: `${u}#${i}`, book: title, ch: x.ch, seg: x.seg, layer: x.layer, ...(x.term ? { term: x.term } : {}), proposal: x.verdict, original: x.original, current: x.current, from: x.from, to: x.to, why: x.why }
      const last = cur.at(-1); if (last && last.original === it.original && last.current === it.current) { it.original = it.current = '(同上一条)' }
      const z = JSON.stringify(it).length
      if (cur.length >= PER || size + z > MAXC) { flush(); it.original = x.original; it.current = x.current }
      cur.push(it); size += z; total++
    })
  }
  flush()
  shards.forEach((s, i) => wj(path.join(AU, 'in', `${batch}-${String(i + 1).padStart(3, '0')}.json`), s))
  wj(doneF, seen)
  console.log(`${batch}:${books} 本 · ${total} 条 → ${shards.length} 片\nargs ${JSON.stringify({ dir: AU, batch, n: shards.length })}`)
}

/** 二审领片:mkdir 原子占位;领到的打印编号,没有了打印「没有了」 */
function claim(who) {
  fs.mkdirSync(path.join(AU, 'out'), { recursive: true }); fs.mkdirSync(path.join(AU, 'lock'), { recursive: true })
  for (const f of ls(path.join(AU, 'in'))) {
    const n = f.slice(0, -5)
    if (fs.existsSync(path.join(AU, 'out', f))) continue
    try { fs.mkdirSync(path.join(AU, 'lock', n)) } catch { continue }
    fs.writeFileSync(path.join(AU, 'lock', n, 'who'), who + ' ' + new Date().toISOString())
    return console.log(n)
  }
  console.log('没有了')
}

const HALF = /[,;:?!“”‘’]/
function verdicts() {
  const V = [], bad = []
  for (const f of ls(path.join(AU, 'in'))) {
    const inp = rj(path.join(AU, 'in', f)), of = path.join(AU, 'out', f)
    if (!fs.existsSync(of)) { bad.push(`${f} 没交`); continue }
    let out; try { out = rj(of) } catch { bad.push(`${f} 不是合法 JSON`); continue }
    const m = new Map(out.map((o) => [o.id, o]))
    for (const it of inp) {
      const o = m.get(it.id)
      if (!o || !['accept', 'reject', 'custom'].includes(o.d)) { bad.push(`${f} 缺裁决 ${it.id}`); continue }
      if (o.d === 'custom' && (typeof o.from !== 'string' || !o.from || typeof o.to !== 'string' || o.from === o.to || HALF.test(o.to))) { bad.push(`${f} ${it.id} custom 不合格`); continue }
      V.push({ it, o })
    }
  }
  return { V, bad }
}
function check() { const { V, bad } = verdicts(); const c = {}; V.forEach((v) => { c[v.o.d] = (c[v.o.d] || 0) + 1 }); console.log(JSON.stringify(c), `· 不齐 ${bad.length}`); bad.slice(0, 30).forEach((b) => console.log('  ', b)) }

// ── 落盘:照原文件缩进写回 ──
const files = new Map()
const open = (f) => { if (!files.has(f)) { const raw = fs.readFileSync(f, 'utf8'); files.set(f, { raw, obj: JSON.parse(raw), dirty: false }) } return files.get(f) }
const save = () => { for (const [f, x] of files) if (x.dirty) { const ind = /\n( +)["[{]/.exec(x.raw)?.[1].length || 0; fs.writeFileSync(f, JSON.stringify(x.obj, null, ind) + (x.raw.endsWith('\n') ? '\n' : '')) } }
const once = (s, f) => typeof s === 'string' && !!f && s.split(f).length === 2
const authFile = (c) => auth(c === 'yijing' ? 'classics-translations.json' : `${c}-translations.json`)
const hexPath = (part) => { // site-check 的 part → translations.json 里的落点
  const p = part.split('.')
  if (['judgment', 'tuan', 'daxiang'].includes(p[0]) && p.length === 1) return [p[0]]
  if (p[0] === 'lines') return p.length === 2 ? ['lines', +p[1], 'text'] : p[2] === 'xiaoxiang' ? ['lines', +p[1], 'xiaoxiang'] : null
  return null
}
function apply(dry) {
  const { V, bad } = verdicts()
  const donef = path.join(AU, 'applied.json'), done = new Set(fs.existsSync(donef) ? rj(donef).map((a) => a.id) : []), log = [], miss = []
  for (const { it, o } of V) {
    if (o.d === 'reject' || done.has(it.id)) continue
    const [u, i] = it.id.split('#'), [c, slug] = u.split('~')
    const x = rj(path.join(DIR, 'out', u + '.json')).issues[+i]
    const from = o.d === 'custom' ? o.from : x.from, to = o.d === 'custom' ? o.to : x.to
    if (o.d === 'accept' && x.verdict !== 'change') { miss.push(`${it.id} 存疑条不能直接 accept`); continue }
    const fail = (w) => miss.push(`${it.id} ${w}「${from}」`)
    const swap = (F, holder, key) => { holder[key] = holder[key].replace(from, () => to); F.dirty = true }
    if (x.layer === 'translation') {
      if (slug === 'hexagrams') {
        const G = open(src('yijing/hexagrams.json')), H = (G.obj.hexagrams || G.obj).find((h) => h.id === x.ch)
        let g = H; for (const k of x.part.split('.')) g = g?.[k]
        if (!once(g?.translation, from)) { fail('卦文找不到唯一'); continue }
        const A = open(auth('translations.json')), hp = hexPath(x.part); let holder = A.obj[String(x.ch)], key
        if (hp) { key = hp.at(-1); for (const k of hp.slice(0, -1)) holder = holder?.[k] }
        if (!hp || holder?.[key] !== g.translation) { // 文言、用九用六:在该卦真源里按全文相等找
          const hit = []; const walk = (v) => { if (v && typeof v === 'object') for (const k of Object.keys(v)) v[k] === g.translation ? hit.push([v, k]) : walk(v[k]) }
          for (const sf of ['translations.json', 'classics-translations.json']) { const S = open(auth(sf)); const n0 = hit.length; walk(sf === 'translations.json' ? S.obj[String(x.ch)] : S.obj); if (hit.length > n0) hit.at(-1).push(S) }
          if (hit.length !== 1) { fail(`真源命中 ${hit.length}`); continue }
          swap(hit[0][2], hit[0][0], hit[0][1])
        } else swap(A, holder, key)
        swap(G, g, 'translation')
      } else if (slug === 'shili') { // 筮例:真源按 id 存,落点按全文相等找
        const A = open(auth('shili.json')), G = open(src('yijing/shili.json')), p = G.obj.find((q) => q.id === x.ch)?.paragraphs[x.seg]
        if (!once(p?.translation, from)) { fail('筮例译文找不到唯一'); continue }
        const hit = []; const walk = (v) => { if (v && typeof v === 'object') for (const k of Object.keys(v)) v[k] === p.translation ? hit.push([v, k]) : walk(v[k]) }; walk(A.obj[x.ch])
        if (hit.length !== 1) { fail(`筮例真源命中 ${hit.length}`); continue }
        swap(A, hit[0][0], hit[0][1]); swap(G, p, 'translation')
      } else {
        const A = open(authFile(c)), arr = A.obj[slug]?.[String(x.ch)], G = open(src(c, 'classics', slug + '.json')), p = G.obj.chapters.find((q) => q.no === x.ch)?.paragraphs[x.seg]
        if (!once(p?.translation, from)) { fail('译文找不到唯一'); continue }
        if (arr?.[x.seg] !== p.translation) { fail('真源与生成物不等'); continue }
        swap(A, arr, x.seg); swap(G, p, 'translation')
        const bf = src(c, 'baihua', slug + '.json')
        if (fs.existsSync(bf)) { const B = open(bf); for (const [k, d] of Object.entries(B.obj)) if (k === String(x.ch) || k.startsWith(x.ch + '-')) for (const b of d.blocks || []) if (b.type === 'quote' && typeof b.translation === 'string' && b.translation.includes(from)) { b.translation = b.translation.split(from).join(to); B.dirty = true } }
      }
    } else if (x.layer === 'note') {
      const Z = open(src(c, 'zhushi-anchored', slug + '.json')), ns = ((slug === 'hexagrams' ? hexNotes(Z.obj[String(x.ch)], x.part) : Z.obj[String(x.ch)]?.[String(x.seg)]) || []).filter((n) => n.term === x.term && (once(n.note, from) || once(n.reading, from)))
      if (ns.length !== 1) { fail(`锚注命中 ${ns.length}`); continue }
      swap(Z, ns[0], once(ns[0].note, from) ? 'note' : 'reading')
      if (ns[0].note.length > 40) log.push({ id: it.id + '!', warn: `锚注 ${ns[0].note.length} 字` })
    } else if (x.layer === 'yanyi') {
      const Y = open(src(c, 'yanyi.json')), arr = Y.obj[slug]?.[String(x.ch)] || [], k = arr.findIndex((s) => once(s, from))
      if (k < 0) { fail('延伸找不到唯一'); continue }
      swap(Y, arr, k)
    }
    log.push({ id: it.id, corpus: c, slug, ch: x.ch, seg: x.seg, layer: x.layer, from, to })
  }
  if (!dry) { save(); wj(donef, [...(fs.existsSync(donef) ? rj(donef) : []), ...log.filter((l) => !l.warn)]) }
  const n = {}; log.forEach((l) => { const k = l.warn ? '锚注超长' : l.layer; n[k] = (n[k] || 0) + 1 })
  console.log(`${dry ? '(dry) ' : ''}落 ${JSON.stringify(n)} · 没落 ${miss.length} · 裁决不齐 ${bad.length}`); miss.slice(0, 40).forEach((m) => console.log('  ', m))
}
function verify() {
  let n = 0, diff = 0
  for (const f of fs.readdirSync(path.join(ROOT, 'scripts/authored')).filter((f) => f.endsWith('-translations.json'))) {
    const c = f === 'classics-translations.json' ? 'yijing' : f.replace('-translations.json', ''), A = rj(auth(f))
    for (const [slug, chs] of Object.entries(A)) { const gf = src(c, 'classics', slug + '.json'); if (!fs.existsSync(gf)) continue
      for (const ch of rj(gf).chapters) ch.paragraphs.forEach((p, i) => { n++; if ((chs[String(ch.no)]?.[i] || '') !== (p.translation || '')) { diff++; if (diff < 10) console.log(`  ≠ ${c}/${slug} ${ch.no}.${i}`) } }) }
  }
  console.log(`真源 / 生成物比对 ${n} 段 · 不等 ${diff}`)
}
const [cmd, ...rest] = process.argv.slice(2)
if (cmd === 'prep') prep(rest); else if (cmd === 'claim') claim(rest[0] || '?'); else if (cmd === 'check') check(); else if (cmd === 'apply') apply(rest.includes('--dry')); else if (cmd === 'verify') verify(); else console.log('prep / claim / check / apply / verify')
