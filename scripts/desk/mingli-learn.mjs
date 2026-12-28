// 观数 · 学习那几样(规格 docs/desk-reading-spec.md §6.16–§6.19):真源在 scripts/authored/desk-learn/,由 scripts/desk/jobs/learn.mjs apply 写入。
//   same.json   同一个命造几本书各怎么说 → 组包 same
//   reads.json  每课之后能读懂的几段、十四本的先后 → 组包 reads / road;别的组是 reads-<组>.json(由 jobs/around.mjs apply 写入)
//   year.json   十干走一年(每月处境、四季画面)→ 组包 year(四季图的键 art:书桌插图 tu-<键>.jpg,图没导出的不写键)
//   needs.json  每章真正要先懂的概念 → <书>.needs.json(网站的章首前置条也用它)
// 都是组包里的新键:老版 App 不认就略过。这里只回查落点与形,讲得对不对在 learn-wf.js 里另有人复核。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DIR = path.join(ROOT, 'scripts/authored/desk-learn')
const rd = (n) => { const f = path.join(DIR, n + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null }
export const GAN_PY = { 甲: 'jia', 乙: 'yi', 丙: 'bing', 丁: 'ding', 戊: 'wu', 己: 'ji', 庚: 'geng', 辛: 'xin', 壬: 'ren', 癸: 'gui' }
export const seasonArt = (gan, i) => `nian-${GAN_PY[gan]}-${i + 1}`
const BAD = /凶|贫贱|夭折|克夫|克妻|大富大贵/

let needs
/** 这本书这一章策展过的前置词(概念 id);没策展过的返回 null(照旧机算)。 */
export function curatedNeeds(book, ch, concepts) {
  needs ??= rd('needs') || {}
  const a = needs[book]?.[ch]
  return a ? a.filter((id) => concepts[id]) : null
}

/** → { same?, reads?, road?, year? };errs 收回查不过的。books:取书函数(与 build-base 同)。 */
export function loadLearn(books, errs, grp = 'mingli') {
  const out = {}, seg = (b, c, s) => books(b)?.chapters?.find((x) => x.no === c)?.segs?.[s]?.o
  const at = (w, b, c, s, k) => { const o = seg(b, c, s); if (o == null) errs.push(`${w}:${b} ${c}-${s} 没有这一段`); else if (k && !o.includes(k)) errs.push(`${w}:「${k}」不在 ${b} ${c}-${s}`) }
  const own = (w, t) => { if (!t) errs.push(w + ' 空'); else if (grp === 'mingli' && BAD.test(t.replace(/「[^」]*」/g, ''))) errs.push(`${w} 有断语用字:${t}`) }
  const reads = rd(grp === 'mingli' ? 'reads' : `reads-${grp}`)
  if (reads) {
    reads.lessons.forEach((l, i) => l.forEach((x) => { own(`reads ${i + 1}`, x.why); at(`reads ${i + 1}`, x.book, x.ch, x.seg, x.k) }))
    for (const s of reads.road) { own('road ' + s.title, s.note); for (const b of s.books) { own('road ' + b.book, b.why); at('road', b.book, b.ch, 0) } }
    out.reads = reads.lessons; if (reads.road.length) out.road = reads.road
  }
  if (grp !== 'mingli') return out
  const same = rd('same')
  if (same) {
    for (const x of same) { const w = 'same ' + x.pillars.join(''); own(w, x.note); for (const a of x.at) { own(w, a.say); at(w, a.book, a.ch, a.seg, a.raw); if (a.k) at(w, a.book, a.ch, a.kseg ?? a.seg, a.k) } }
    out.same = same
  }
  const year = rd('year')
  if (year) out.year = year.map((y) => ({ gan: y.gan, say: y.say, months: y.months, seasons: y.seasons.map((s, i) => {
    const ch = '甲乙丙丁戊己庚辛壬癸'.indexOf(y.gan) + 2, art = seasonArt(y.gan, i)
    own(`year ${y.gan}${i}`, s.say)
    const basis = (s.basis || []).map((b) => { at(`year ${y.gan}`, 'qiongtong', b.ch || ch, b.seg, b.k); return { book: 'qiongtong', ch: b.ch || ch, seg: b.seg, k: b.k } })
    return { title: s.title, say: s.say, basis, ...(fs.existsSync(path.join(ROOT, `public/desk/v1/art/qiongtong/tu-${art}.jpg`)) ? { art } : {}) }
  }) }))
  return out
}
