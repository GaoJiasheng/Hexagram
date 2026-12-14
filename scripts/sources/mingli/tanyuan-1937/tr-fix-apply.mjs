// 合并:<scratch>/out/tNN.json = [{ch, seg, translation}] → scripts/authored/mingli-translations.json 的 tanyuan(只写 todo 段)
//   node scripts/sources/mingli/tanyuan-1937/tr-fix-apply.mjs <scratch 目录> [--write]
import fs from 'node:fs'
import path from 'node:path'
const ROOT = new URL('../../../../', import.meta.url).pathname
const [dir, flag] = process.argv.slice(2)
const F = path.join(ROOT, 'scripts/authored/mingli-translations.json')
const raw = fs.readFileSync(F, 'utf8'), T = JSON.parse(raw)
const todo = new Set()
for (const f of fs.readdirSync(path.join(dir, 'in'))) for (const c of JSON.parse(fs.readFileSync(path.join(dir, 'in', f), 'utf8'))) for (const p of c.paras) if (p.todo) todo.add(`${c.ch}|${p.seg}`)
const book = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/mingli/classics/tanyuan.json'), 'utf8'))
let ok = 0, skip = 0
for (const f of fs.readdirSync(path.join(dir, 'out')).filter((x) => x.endsWith('.json')).sort()) {
  let arr; try { arr = JSON.parse(fs.readFileSync(path.join(dir, 'out', f), 'utf8')) } catch { console.log('✗', f, '非法 JSON'); continue }
  for (const r of arr) {
    if (!todo.has(`${r.ch}|${r.seg}`)) { skip++; continue }
    const n = book.chapters.find((c) => c.no === r.ch).paragraphs.length
    const a = (T.tanyuan[r.ch] ||= [])
    while (a.length < n) a.push('')
    a[r.seg] = String(r.translation || '')
    todo.delete(`${r.ch}|${r.seg}`); ok++
  }
}
console.log(`写 ${ok} 段 · 非 todo 被忽略 ${skip} · 仍缺 ${todo.size}`, [...todo].slice(0, 20).join(' '))
if (flag === '--write') { const ind = /^\{\n( +)/.exec(raw)?.[1]?.length; fs.writeFileSync(F, JSON.stringify(T, null, ind || undefined) + (raw.endsWith('\n') ? '\n' : '')); console.log('已写') }
