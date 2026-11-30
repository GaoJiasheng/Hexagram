// 观象 · 书桌:孝经 / 大学 / 中庸里「子曰」「仲尼曰」「孔子曰」引的话,在《论语》里有同文的,列成跨书重出的候选清单。
//   node scripts/desk/study/derive-lunyu-echo.mjs [--out=<文件>] [--min=6]
// 规则:引出语(子曰 / 仲尼曰 / 孔子曰 / 子云)后面第一个引号里的话,与《论语》某一段按「只比汉字」找最长的连续同文(≥ 6 个汉字),
//   同文的两端各自从原文切 k(含原文标点);一句引语里可以有几处各自的同文(贪心:找最长的、遮住、再找)。
//   论语一侧的反向记号构建时机算(backrefs),所以这里只出清单:每条 { from:{book,ch,seg,k}, to:{book:'lunyu',ch,seg,k}, note, existing? };
//   existing:true = 那本书的真源 xrefs 里已有 from 同段、to 同章同段的互指。不改任何真源。全角标点一律转义。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadBookPack } from '../check-desk-study.mjs'
import { deriveAll, PEOPLE } from './derive-lunyu.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const BOOKS = ['xiaojing', 'daxue', 'zhongyong']
const MIN = Number((process.argv.find((a) => a.startsWith('--min=')) || '--min=6').slice(6))
const isHan = (c) => /[㐀-鿿\u{20000}-\u{2FFFF}]/u.test(c)
const LQ = '「', RQ = '」', LQ2 = '『', RQ2 = '』'
const OPEN = new Set([LQ, LQ2]), CLOSE = new Set([RQ, RQ2])

/** 文本 → 汉字数组 [{c, off, len}] */
function hanMap(t) {
  const out = []
  let off = 0
  for (const c of t) { if (isHan(c)) out.push({ c, off, len: c.length }); off += c.length }
  return out
}
const lunyu = loadBookPack('lunyu')
const ROWS = new Map(deriveAll().map((r) => [r.key, r]))
const LY = []
for (const c of lunyu.chapters) c.segs.forEach((s, seg) => LY.push({ ch: c.no, seg, title: c.title.replace(/第.+$/, ''), o: s.o, m: hanMap(s.o) }))

/** 两个汉字数组的最长连续公共子串 → { len, a, b }(起点下标) */
function lcs(x, y) {
  let best = { len: 0, a: 0, b: 0 }
  let prev = new Array(y.length + 1).fill(0)
  for (let i = 1; i <= x.length; i++) {
    const cur = new Array(y.length + 1).fill(0)
    for (let j = 1; j <= y.length; j++) if (x[i - 1].c === y[j - 1].c) { cur[j] = prev[j - 1] + 1; if (cur[j] > best.len) best = { len: cur[j], a: i - cur[j], b: j - cur[j] } }
    prev = cur
  }
  return best
}
const unitAfter = (o, i) => {
  let j = i
  while (j < o.length && (o[j] === '：' || o[j] === '，')) j++
  if (!OPEN.has(o[j])) return null
  let d = 0
  for (let x = j; x < o.length; x++) { if (OPEN.has(o[x])) d++; else if (CLOSE.has(o[x])) { d--; if (!d) return { s: j + 1, e: x } } }
  return null
}

export function deriveEcho() {
  const out = [], log = []
  for (const id of BOOKS) {
    const bk = loadBookPack(id)
    const st = JSON.parse(fs.readFileSync(path.join(ROOT, `scripts/authored/desk-study/${id}.json`), 'utf8'))
    const have = (st.xrefs || []).filter((x) => x.to?.book === 'lunyu')
    for (const c of bk.chapters) c.segs.forEach((s, seg) => {
      const o = s.o
      for (const m of o.matchAll(/(子曰|仲尼曰|孔子曰|子云)/gu)) {
        const u = unitAfter(o, m.index + m[0].length)
        if (!u) continue
        const all = hanMap(o).filter((h) => h.off >= u.s && h.off < u.e)   // 这句引语里的汉字(位置是整段里的)
        const masked = new Set()
        for (let round = 0; round < 4; round++) {
          // 贪心:在没被遮的连续汉字里找最长同文
          let best = null
          for (const L of LY) {
            // 遮住已用的:拆成若干没被遮的片段分别比
            let runStart = 0
            for (let i = 0; i <= all.length; i++) {
              if (i === all.length || masked.has(i)) {
                const run = all.slice(runStart, i)
                if (run.length >= MIN) { const r = lcs(run, L.m); if (r.len >= MIN && (!best || r.len > best.len)) best = { len: r.len, a: runStart + r.a, L, b: r.b, ties: [] } }
                runStart = i + 1
              }
            }
          }
          if (!best) break
          // 同长度的并列(同一句在论语里出现几次)
          const same = []
          for (const L of LY) {
            const run = all.slice(best.a, best.a + best.len)
            const r = lcs(run, L.m)
            if (r.len === best.len) same.push({ L, b: r.b })
          }
          for (let i = best.a; i < best.a + best.len; i++) masked.add(i)
          const fa = all[best.a], fz = all[best.a + best.len - 1]
          const fromK = o.slice(fa.off, fz.off + fz.len)
          for (const t of same) {
            const ta = t.L.m[t.b], tz = t.L.m[t.b + best.len - 1]
            const toK = t.L.o.slice(ta.off, tz.off + tz.len)
            const exists = have.some((x) => x.from.ch === c.no && x.from.seg === seg && x.to.ch === t.L.ch && x.to.seg === t.L.seg)
            // 论语那一句是谁说的(不是孔子的话要注明:同文不等于同一个人说的)
            const said = ROWS.get(`${t.L.ch}.${t.L.seg}`).says.find((q) => q.qStart != null && ta.off > q.qStart && ta.off < (q.qEnd ?? Infinity))
            const who = said && said.who !== 'kongzi' ? PEOPLE.find((p) => p.id === said.who)?.name : null
            const hanFrom = all.slice(best.a, best.a + best.len).map((h) => h.c).join('')
            const hanTo = t.L.m.slice(t.b, t.b + best.len).map((h) => h.c).join('')
            out.push({
              from: { book: id, ch: c.no, seg, k: fromK },
              to: { book: 'lunyu', ch: t.L.ch, seg: t.L.seg, k: toK },
              note: `与《论语·${t.L.title}》同文${hanFrom === hanTo ? '' : '(字有出入)'}${who ? `(论语里是${who}之语)` : ''}`,
              ...(exists ? { existing: true } : {}),
              ...(same.length > 1 ? { tie: same.length } : {}),
              _len: best.len, _lead: m[0],
            })
          }
        }
      }
    })
    log.push(`${id}:${out.filter((x) => x.from.book === id).length} 条(其中已有 ${out.filter((x) => x.from.book === id && x.existing).length})`)
  }
  return { items: out, log }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { items, log } = deriveEcho()
  console.log(log.join(' · '))
  const o = process.argv.find((a) => a.startsWith('--out='))
  for (const x of items) console.log(x.existing ? 'E' : ' ', `${x.from.book} ${x.from.ch}.${x.from.seg}`, `「${x.from.k}」`, '→', `lunyu ${x.to.ch}.${x.to.seg}`, `「${x.to.k}」`, x.note, x.tie ? `(并列${x.tie})` : '')
  if (o) { fs.writeFileSync(o.slice(6), JSON.stringify(items.map(({ _len, _lead, ...r }) => r), null, 1) + '\n'); console.log('✓ 写入', o.slice(6)) }
}
