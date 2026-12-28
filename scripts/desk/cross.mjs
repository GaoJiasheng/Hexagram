// 「百家争鸣」进书桌 + 几本书对着看(规格 docs/desk-reading-spec.md §6.21)。由 build-desk-packs.mjs 在书包都写好之后调用。
//   cross.<hash>.json       清单 manifest.cross 指它:{ v, divisions, topics(题、各家、碰到哪几本书的哪几章、单场文件名), cmp(对着看) }
//   zm/<id>.<hash>.json     一场:轮次、各家的话与出处(书桌坐标)、读法、长文(块同白话)
// 真源:src/data/debates/(网站同一份,不另存)、scripts/authored/desk-learn/cmp.json。站内坐标靠各书包每章的 src 换成书桌坐标;
// 引文一律回查是那一段原文的子串,对不上报错。站内行文的半角标点在这里换成全角(真源不动)。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { widenProse } from '../lib/punct-width.mjs'

export const DIVISIONS = [['xinxing', '心与性'], ['zhidao', '人与人、国与民'], ['weixue', '怎么学、怎么说'], ['tiandao', '天与人、有与无']]
// 网站的说法 → 书桌的说法
const WORDS = [[/本站会讲/g, '这里的一场'], [/这一站上|本站|这个站/g, '这里'], [/站内/g, '书桌']]
const essayWide = (v, k) => (typeof v === 'string' ? (['o', 't', 'tone', 'draw'].includes(k) ? v : wide(v)) : Array.isArray(v) ? v.map((x) => essayWide(x, k)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, a === 'draw' ? JSON.parse(WORDS.reduce((x, [p, q]) => x.replace(p, q), JSON.stringify(b))) : essayWide(b, a)])) : v)
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10)
const wide = (t) => { if (typeof t !== 'string') return t; const r = widenProse(t); return WORDS.reduce((x, [a, b]) => x.replace(a, b), r.text ?? r) }

/** @param {{root:string,out:string,books:Array,essay:(src:object,where:string)=>object,err:(m:string)=>void}} o */
export function buildCross({ root, out, books, essay, err }) {
  const rd = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'))
  const packs = new Map(), site = new Map()
  for (const b of books) { const p = JSON.parse(fs.readFileSync(path.join(out, b.file), 'utf8')); packs.set(b.id, p); for (const c of p.chapters) if (c.src) site.set(`${c.src.corpus}/${c.src.slug}#${c.src.ch}`, { book: b.id, c }) }
  const norm = (s) => s.replace(/[^\u3400-\u9fff\u{20000}-\u{3ffff}]/gu, '')
  // 引文落在哪一段:先整句,跨段的取最长的那一截(按标点切开后逐截找)
  const locate = (hit, quote) => {
    const segs = hit.c.segs
    let i = segs.findIndex((s) => (s.o || '').includes(quote)); if (i >= 0) return { seg: i, k: quote }
    const parts = quote.split(/(?<=[。！？；，、：])/).filter((x) => norm(x).length > 2).sort((a, b) => b.length - a.length)
    for (const p of parts) { const k = p.replace(/[。！？；，、：]$/, ''); i = segs.findIndex((s) => (s.o || '').includes(k)); if (i >= 0) return { seg: i, k } }
    // 引文没带标点、或在底本里跨了段:忽略标点,取落在同一段里最长的那一截
    const q = [...norm(quote)]
    for (let n = q.length; n >= 4; n--) for (let a = 0; a + n <= q.length; a++) {
      const re = new RegExp(q.slice(a, a + n).join('[^\\u3400-\\u9fff]{0,3}'), 'u')
      for (i = 0; i < segs.length; i++) { const m = (segs[i].o || '').match(re); if (m) return { seg: i, k: m[0] } }
    }
    return null
  }
  const dir = path.join(out, 'zm'); fs.mkdirSync(dir, { recursive: true })
  const keep = new Set(), topics = []
  for (const t of rd('src/data/debates/index.json').topics.filter((x) => x.status === 'done')) {
    const d = rd(`src/data/debates/${t.id}.json`), at = new Map(), w = `争鸣 ${t.id}`
    const rounds = d.rounds.map((r) => ({ phase: r.phase, turns: r.turns.map((u) => {
      const c = u.cite, hit = c && site.get(`${c.corpus}/${c.slug}#${c.ch}`), l = hit && locate(hit, c.quote)
      if (c && !l) err(`${w}:${c.corpus}/${c.slug} 第 ${c.ch} 章没有「${c.quote}」`)
      if (l) at.set(`${hit.book}#${hit.c.no}`, [hit.book, hit.c.no])
      return { school: u.school, ...(u.rebut ? { rebut: u.rebut } : {}), point: wide(u.point), ...(u.gloss ? { gloss: wide(u.gloss) } : {}), ...(l ? { quote: c.quote, label: wide(c.label), at: { book: hit.book, ch: hit.c.no, ...l } } : {}) }
    }) }))
    const g = d.guide || [], file0 = `src/data/debates/articles/${t.id}.json`
    const body = JSON.stringify({
      v: 1, id: t.id, framing: wide(d.framing), rounds, coda: wide(d.coda),
      terms: g.filter((x) => x.type === 'terms').flatMap((x) => x.items.map((y) => ({ t: y.t, g: wide(y.g) }))),
      guide: g.filter((x) => x.type === 'p').map((x) => wide(x.text)),
      ...(fs.existsSync(path.join(root, file0)) ? { essay: essayWide(essay(rd(file0), w)) } : {}),
    })
    const file = `zm/${t.id}.${hash(body)}.json`; fs.writeFileSync(path.join(out, file), body); keep.add(path.basename(file))
    topics.push({ id: t.id, title: t.title, division: t.division, question: wide(t.question), intra: t.format === 'intra', turns: t.turns, schools: t.schools.map((s) => ({ key: s.key, label: s.label, stance: wide(s.stance) })), at: [...at.values()], file, bytes: Buffer.byteLength(body) })
  }
  for (const [k] of DIVISIONS) if (!topics.some((t) => t.division === k)) err(`争鸣:门类 ${k} 一场也没有`)
  for (const t of topics) if (!DIVISIONS.some(([k]) => k === t.division)) err(`争鸣 ${t.id}:门类 ${t.division} 没有名字`)
  const cf = 'scripts/authored/desk-learn/cmp.json', cmp = fs.existsSync(path.join(root, cf)) ? rd(cf) : []
  for (const x of cmp) for (const a of x.at) {
    const o = packs.get(a.book)?.chapters.find((c) => c.no === a.ch)?.segs[a.seg]?.o
    if (!o?.includes(a.k)) err(`对着看 ${x.id}「${x.title}」:「${a.k}」不在 ${a.book} ${a.ch}-${a.seg}`)
  }
  // 话题给起草看的写得长(「引《诗》(一):同一句诗……」),界面上只用冒号前那几个字,(一)(二)并成一类
  // 话题名是派活时写的,太长的换个短的给读者看
  const NAME = { '仁义、兼爱、孝与亲疏': '仁义、兼爱与孝', '诗词曲里的同一处典故、同一个意象': '诗词曲里的同一个典故', '蒙学一句话背后的那件事': '蒙学一句话背后的事', '古文名篇与它的出处、与它对话的篇': '古文名篇和它的出处', '对韵书与故实书里的一句，原来是什么事': '对韵书里的典故', '丹经怎么借《易》《老》的话': '丹经借《易》《老》的话', '几本蒙书教同一件事': '蒙书教同一件事' }
  const short = (t) => { const x = short0(t); return NAME[x] || x }
  const short0 = (t) => t.split(/[:：]/)[0].replace(/[(（][^)）]*[)）]/g, '').replace(/,/g, '，')
  const json = JSON.stringify({ v: 1, divisions: DIVISIONS.map(([key, title]) => ({ key, title })), topics, cmp: cmp.map((x) => ({ ...x, topic: short(x.topic) })) })
  const file = `cross.${hash(json)}.json`; fs.writeFileSync(path.join(out, file), json)
  return { info: { file, bytes: Buffer.byteLength(json), topics: topics.length, cmp: cmp.length },
    /** 换过清单之后再清旧的单场文件 */
    prune() { for (const f of fs.readdirSync(dir)) if (!keep.has(f)) fs.rmSync(path.join(dir, f)) } }
}
