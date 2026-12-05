#!/usr/bin/env node
// 给出处写《周易》却没有 at 的典故补落点(book:'yijing')。
//   node scripts/desk/fill-yijing-at.mjs --dry   只列结果,不写
//   node scripts/desk/fill-yijing-at.mjs         写回(只新增 at 字段,其余原样)
//   人工判定放 fill-yijing-at.manual.json:{ "组/a123": {k, ch?} },k 须在全周易(或限定的那一章)唯一命中
// 找法:用典故名与卡文里「」引的原句当候选 k,在周易各章各段里精确子串匹配;
// 出处里的卦名 / 系辞上下 / 说卦 / 序卦 / 杂卦 / 文言 / 彖 / 象等先缩小范围;缩后唯一一处才自动补。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { deskChapters, resolveAt } from '../build-base-assets.mjs'
import { loadBook } from '../lib/xiangzhu.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DIR = path.join(ROOT, 'scripts/authored/desk-base')
const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const MANUAL_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fill-yijing-at.manual.json')
const manual = fs.existsSync(MANUAL_FILE) ? JSON.parse(fs.readFileSync(MANUAL_FILE, 'utf8')) : {}

const NOISE = /[，。；：、！？「」『』“”‘’（）()\s·]/g
const strip = (s) => s.replace(NOISE, '')

// 全周易段表
const segs = []
for (const dc of deskChapters('yijing')) {
  const chap = loadBook(dc.corpus, dc.slug).chapters.find((c) => c.no === dc.ch)
  chap.segs.forEach((s, i) => segs.push({ ch: dc.no, seg: i, slug: dc.slug, hex: dc.slug === 'hexagrams' ? chap.title : null, key: s.seg, label: s.label || '', o: s.o, n: strip(s.o) }))
}
const hexNames = loadBook('yijing', 'hexagrams').chapters.map((c) => ({ ch: c.no, title: c.title }))
const hexJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/hexagrams.json'), 'utf8'))

function scopeOf(from) {
  const f = from.replace(/《|》/g, '')
  const sc = { slugs: null, hexes: null }
  if (/系辞上/.test(f)) sc.slugs = ['xici-shang']
  else if (/系辞下/.test(f)) sc.slugs = ['xici-xia']
  else if (/系辞/.test(f)) sc.slugs = ['xici-shang', 'xici-xia']
  else if (/说卦/.test(f)) sc.slugs = ['shuogua']
  else if (/序卦/.test(f)) sc.slugs = ['xugua']
  else if (/杂卦/.test(f)) sc.slugs = ['zagua']
  const hx = []
  for (const h of hexJson) {
    if (new RegExp(`(^|[^\\u4e00-\\u9fa5])${h.name}(卦|·|、|$|[^\\u4e00-\\u9fa5])`).test(f.replace(/周易|易传|易/g, (m) => m + '·'))) hx.push(h.id)
  }
  if (hx.length && !sc.slugs) sc.hexes = hx
  return sc
}

function keysOf(name, story) {
  const ks = []
  const add = (k) => { k = k.trim(); if (k.length >= 2 && !ks.includes(k)) ks.push(k) }
  add(name)
  for (const s of story || []) for (const m of s.matchAll(/「([^」]+)」/g)) add(m[1])
  return ks
}

function search(key, sc) {
  const kn = strip(key)
  const out = []
  for (const s of segs) {
    if (sc.slugs && !sc.slugs.includes(s.slug)) continue
    if (sc.hexes && !(s.slug === 'hexagrams' && sc.hexes.includes(s.ch))) continue
    if (s.o.includes(key)) { out.push({ ...s, k: key }); continue }
    if (kn.length >= 3 && s.n.includes(kn)) out.push({ ...s, k: null, kn })
  }
  return out
}

const stat = { scanned: 0, auto: 0, manual: 0, left: [] }
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json')).sort()) {
  const p = path.join(DIR, f)
  const raw = fs.readFileSync(p, 'utf8')
  const d = JSON.parse(raw)
  let changed = false
  const A = d.allusions || {}
  for (const [id, v] of Object.entries(A)) {
    if (v.at || !/周易|易传|系辞|彖|象传|文言|说卦|序卦|杂卦|《易/.test(v.from || '')) continue
    stat.scanned++
    const tag = `${f.replace('.json', '')}/${id}`
    let at = null, how = ''
    if (manual[tag]) {
      // 人工判定只给 k(及可选 ch 限定章):在全周易(或该章)里必须唯一命中,seg 由脚本算
      const m = manual[tag]
      const hits = segs.filter((x) => (m.ch == null || x.ch === m.ch) && x.o.includes(m.k) && (m.seg == null || x.seg === m.seg))
      if (hits.length !== 1) { stat.left.push(`${tag} ${v.name} 人工 k「${m.k}」命中 ${hits.length} 处`); continue }
      at = { book: 'yijing', ch: hits[0].ch, seg: hits[0].seg, k: m.k }; how = 'manual'
    }
    else {
      const sc = scopeOf(v.from)
      // 逐个候选 key,取第一个「唯一命中」的;全是多处/没有则留
      const tried = []
      for (const k of keysOf(v.name, v.story)) {
        const hits = search(k, sc)
        tried.push(`${k}→${hits.length}`)
        if (hits.length === 1 && hits[0].k) { at = { book: 'yijing', ch: hits[0].ch, seg: hits[0].seg, k: hits[0].k }; how = 'auto'; break }
      }
      if (!at) stat.left.push(`${tag} ${v.name} ${v.from} :: ${tried.join(' | ')}`)
    }
    if (!at) continue
    const r = resolveAt(at)
    if (!r.ok) { stat.left.push(`${tag} ${v.name} 回查失败 ${r.why}`); continue }
    stat[how]++
    console.log(`${how}\t${tag}\t${v.name}\t${v.from}\t-> ${r.spot.t}\t「${at.k}」`)
    // 把 at 插在 from 之后,其余键序不动
    const o = {}
    for (const [k, val] of Object.entries(v)) { o[k] = val; if (k === 'from') o.at = at }
    A[id] = o
    changed = true
  }
  if (changed && !DRY) {
    const indent = /^\{\n( +)"/.exec(raw)?.[1].length || 2
    fs.writeFileSync(p, JSON.stringify(d, null, indent) + (raw.endsWith('\n') ? '\n' : ''))
  }
}
console.log(`\n扫到 ${stat.scanned},自动 ${stat.auto},人工 ${stat.manual},未补 ${stat.left.length}`)
for (const l of stat.left) console.log('LEFT', l)
