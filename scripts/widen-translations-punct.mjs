#!/usr/bin/env node
// 站内译文 / 锚注 / 白话引文译文 / 详注说明的标点归正(2026-12-24):半角 → 全角(widenProse),弯引号 → 直角引号(按嵌套定「」『』)。
//   node scripts/widen-translations-punct.mjs [--write]
// 译文改真源 scripts/authored/<组>-translations.json 与生成物 classics 两处;原文、断句层不动。
// 护栏:去掉标点与空白后逐字相等;引语跨段的(前段开、后段收)按方向直换。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { widenProse } from './lib/punct-width.mjs'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const W = process.argv.includes('--write'), D = (...p) => path.join(ROOT, 'src/data', ...p)
const core = (s) => s.replace(/[\s\p{P}\p{S}]/gu, '')
const odd = [], stat = {}
export function quotes(s) {
  if (!/[“”‘’]/.test(s)) return s
  const st = [], cs = [...s]; let o = ''
  cs.forEach((c, i) => {
    if (c === '’' && /[A-Za-z]/.test(cs[i - 1] || '')) { o += c; return }   // 西文撇号
    if ('「『“‘'.includes(c)) { const k = c === '「' || c === '『' ? c : st.length ? (st.at(-1) === '「' ? '『' : '「') : c === '“' ? '「' : '『'; st.push(k); o += k }
    else if ('」』”’'.includes(c)) { const k = st.pop(); o += k ? (k === '「' ? '」' : '』') : c === '”' ? '」' : c === '’' ? '』' : c }   // 引语跨段:这段只有收引号,按原形直换
    else o += c
  })
  return o
}
const fix = (s, tag) => {
  if (typeof s !== 'string' || !s) return s
  let t = widenProse(s).text; t = quotes(t)
  if (core(t) !== core(s)) { odd.push('!!' + tag); return s }
  if (t !== s) stat[tag.split('#')[0]] = (stat[tag.split('#')[0]] || 0) + 1
  return t
}
const save = (f, o) => { const r = fs.readFileSync(f, 'utf8'), n = JSON.stringify(o, null, r.match(/^[[{]\n( *)/)?.[1].length ?? 0) + (r.endsWith('\n') ? '\n' : ''); if (W && n !== r) fs.writeFileSync(f, n) }
const rj = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const g of fs.readdirSync(D())) {
    const af = path.join(ROOT, `scripts/authored/${g}-translations.json`), cd = D(g, 'classics')
    if (!fs.existsSync(af) || !fs.existsSync(cd)) continue
    const A = rj(af)
    for (const f of fs.readdirSync(cd)) {
      const b = f.slice(0, -5), G = rj(path.join(cd, f)); if (!A[b]) continue
      for (const c of G.chapters) c.paragraphs.forEach((p, i) => { if (!p.translation || A[b][c.no]?.[i] !== p.translation) return; p.translation = A[b][c.no][i] = fix(p.translation, `译 ${g}/${b}#${c.no}·${i}`) })
      save(path.join(cd, f), G)
    }
    save(af, A)
    for (const [dir, key] of [['zhushi-anchored', '注'], ['baihua', '白话引文']]) if (fs.existsSync(D(g, dir))) for (const f of fs.readdirSync(D(g, dir)).filter((x) => x.endsWith('.json'))) {
      const o = rj(D(g, dir, f)), t = `${key} ${g}/${f.slice(0, -5)}#`
      if (dir === 'baihua') for (const d of Object.values(o)) for (const x of d.blocks || []) { if (x.type === 'quote') x.translation = fix(x.translation, t) }
      else for (const ch of Object.values(o)) for (const ns of Object.values(ch)) for (const n of ns) n.note = fix(n.note, t)
      save(D(g, dir, f), o)
    }
  }
  // 详注(xiangzhu):只动说明 d / x,落点 k 与读音 r 不碰
  for (const g of fs.readdirSync(D())) if (fs.existsSync(D(g, 'xiangzhu'))) for (const f of fs.readdirSync(D(g, 'xiangzhu')).filter((x) => x.endsWith('.json'))) {
    const o = rj(D(g, 'xiangzhu', f)), t = `详注 ${g}/${f.slice(0, -5)}#`
    const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.k === 'string' && typeof v.d === 'string') { v.d = fix(v.d, t); v.x = fix(v.x, t) } else Object.values(v).forEach(walk) } }
    walk(o); save(D(g, 'xiangzhu', f), o)
  }
  const e = Object.entries(stat).sort((a, b) => b[1] - a[1]); console.log(W ? '已写' : '(只列)', e.reduce((a, x) => a + x[1], 0), '处 ·', e.slice(0, 24).map((x) => x.join(' ')).join(' · '))
  console.log('护栏拦下', odd.length); console.log(odd.slice(0, 14).join('\n'))
}
