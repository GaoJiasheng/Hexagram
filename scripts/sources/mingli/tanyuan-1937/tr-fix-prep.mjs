// 命理探原 1937 本 · 旧 83 篇挪过来后的译文补修备料:跨段待拆、含新本没有的字、新段多出的字、以及非新增篇里空着的段
//   node scripts/sources/mingli/tanyuan-1937/tr-fix-prep.mjs <scratch 目录>
import fs from 'node:fs'
import path from 'node:path'
const ROOT = new URL('../../../../', import.meta.url).pathname
const rj = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
const out = process.argv[2]
const rep = rj('scripts/sources/mingli/tanyuan-1937/migrate-report.json')
const book = rj('src/data/mingli/classics/tanyuan.json')
const TR = rj('scripts/authored/mingli-translations.json').tanyuan
const NEW = new Set((Array.isArray(rep.newChapters) ? rep.newChapters : Object.keys(rep.newChapters)).map((x) => Number(typeof x === 'object' ? x.ch || x.no : x)))
const want = new Map() // ch → Map(seg → why)
const add = (key, why) => { const [ch, seg] = String(key).split('|').map(Number); if (NEW.has(ch)) return; if (!want.has(ch)) want.set(ch, new Map()); const m = want.get(ch); m.set(seg, (m.get(seg) ? m.get(seg) + ';' : '') + why) }
for (const x of rep['译文跨段(整条挂在主段,待拆)']) for (const k of x.to) add(k, '旧译跨两段整条挂在主段,须按本段原文拆译')
for (const x of rep['译文含新本没有的文字']) add(x.to, '旧译按节本译,含订正本没有的字:' + x.src.slice(0, 60))
for (const x of rep['译文缺新增文字(新段有字不在节本)']) add(x.new, `订正本本段比节本多 ${x.newChars} 字,旧译没译到`)
for (const c of book.chapters) {
  if (NEW.has(c.no)) continue
  c.paragraphs.forEach((p, i) => { const t = TR[c.no]?.[i]; if (!t && p.original.trim()) add(`${c.no}|${i}`, '空着没有译文') })
}
fs.mkdirSync(path.join(out, 'in'), { recursive: true }); fs.mkdirSync(path.join(out, 'out'), { recursive: true })
let units = [], cur = [], n = 0
for (const [ch, m] of [...want].sort((a, b) => a[0] - b[0])) {
  const c = book.chapters.find((x) => x.no === ch)
  const item = { ch, title: c.title, paras: c.paragraphs.map((p, i) => ({ seg: i, original: p.original, translation: TR[ch]?.[i] || '', todo: m.get(i) || null })) }
  cur.push(item); n += item.paras.filter((p) => p.todo).reduce((s, p) => s + [...p.original].length, 0)
  if (n > 3500) { units.push(cur); cur = []; n = 0 }
}
if (cur.length) units.push(cur)
units.forEach((u, k) => fs.writeFileSync(path.join(out, 'in', `t${String(k + 1).padStart(2, '0')}.json`), JSON.stringify(u, null, 1)))
console.log(units.length, '单元', [...want.values()].reduce((s, m) => s + m.size, 0), '段', want.size, '章')
