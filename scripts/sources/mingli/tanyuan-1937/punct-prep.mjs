// 命理探原 1937 本补新式标点 · 备料:migrate-report.json 的 needPunct → scratch/punct/in/uNN.json(每单元约 4000 字)
//   node scripts/sources/mingli/tanyuan-1937/punct-prep.mjs <scratch 目录>
import fs from 'node:fs'
import path from 'node:path'
const ROOT = new URL('../../../../', import.meta.url).pathname
const out = process.argv[2]
const rep = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/sources/mingli/tanyuan-1937/migrate-report.json'), 'utf8'))
const book = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/mingli/classics/tanyuan.json'), 'utf8'))
const units = []; let cur = [], n = 0
const flush = () => { if (cur.length) { units.push(cur); cur = []; n = 0 } }
for (const [ch, v] of Object.entries(rep.needPunct).sort((a, b) => a[0] - b[0])) {
  const c = book.chapters.find((x) => x.no === Number(ch))
  for (const i of v.paras) {
    const t = c.paragraphs[i].original
    cur.push({ ch: Number(ch), title: c.title, seg: i, text: t, prev: c.paragraphs[i - 1]?.original?.slice(-80) || '' })
    n += [...t].length
    if (n >= 4000) flush()
  }
}
flush()
fs.mkdirSync(path.join(out, 'in'), { recursive: true }); fs.mkdirSync(path.join(out, 'out'), { recursive: true })
units.forEach((u, k) => fs.writeFileSync(path.join(out, 'in', `u${String(k + 1).padStart(2, '0')}.json`), JSON.stringify(u, null, 1)))
console.log(units.length, '单元', units.reduce((s, u) => s + u.length, 0), '段')
