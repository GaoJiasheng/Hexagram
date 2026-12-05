// 观象 · 书桌:典籍全量工程的逐本跟踪表。 node scripts/desk/reading-tracker.mjs → docs/desk-reading-tracker.md
// 分类与读法进度取 scripts/authored/desk-study/plan.json(手工维护);字数、详注密度、白话、插画从 public/desk/v1 的内容包现算。
// 每批详注入库、每本书读法做完后重跑一次。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const plan = read('scripts/authored/desk-study/plan.json')
const man = read('public/desk/v1/manifest.json')
const byId = new Map(man.books.map((b) => [b.id, b]))
const seen = new Set()
const TARGET = 12        // 详注密度目标:每百字 12 条以上
const errs = []
let out = `# 观象 · 书桌:典籍全量工程 · 逐本跟踪表\n\n> 由 \`node scripts/desk/reading-tracker.mjs\` 生成,勿手改。分类与「读法」一栏的进度改 \`scripts/authored/desk-study/plan.json\`。\n> 方案见 \`desk-reading-design.md\`,待办见 \`todo.md\`「一 · 书桌典籍全量工程」。\n\n`
const total = { books: 0, chars: 0, xzOk: 0, xzLow: 0, xzNone: 0, study: 0, studyPending: 0 }
const rowsAll = []
for (const c of plan.classes) {
  const rows = []
  for (const id of c.books) {
    const b = byId.get(id)
    if (!b) { errs.push(`plan.json 里的 ${id} 不在书桌清单里`); continue }
    if (seen.has(id)) errs.push(`${id} 分了两类`)
    seen.add(id)
    const pack = read(`public/desk/v1/${b.file}`)
    let x = 0
    for (const ch of pack.chapters) for (const s of ch.segs) for (const n of s.n || []) if (n.x) x++
    const dens = x / b.chars * 100
    const xz = x === 0 ? '**没有**' : dens < TARGET - 2 ? `**${dens.toFixed(1)}**(待补)` : dens.toFixed(1)
    const study = plan.status[id] || '—'
    total.books++; total.chars += b.chars
    if (x === 0) total.xzNone++; else if (dens < TARGET - 2) total.xzLow++; else total.xzOk++
    // 第二轮还没起草的(status 以「第二轮待」起头)不算读法已成
    if (plan.status[id] && !/^第二轮待/.test(plan.status[id])) total.study++; else if (plan.status[id]) total.studyPending++
    rows.push(`| ${b.title}${b.bundled ? ' ◆' : ''}${id === c.sample ? ' ★' : ''} | ${b.chapters} | ${(b.chars / 10000).toFixed(1)} | ${xz} | ${b.baihua ? '有' : '**无**'} | ${b.art ? '有' : '**无**'} | ${study} |`)
    rowsAll.push(id)
  }
  out += `## ${c.key} · ${c.name}(${rows.length} 本)\n\n这类书的形:${c.shape}。要用的件:${c.devices}。\n\n| 书 | 章 | 万字 | 详注(条 / 百字) | 白话 | 插画 | 读法 |\n|---|---|---|---|---|---|---|\n${rows.join('\n')}\n\n`
}
for (const b of man.books) if (!seen.has(b.id)) errs.push(`${b.id}(${b.title})还没分类`)
if (errs.length) { console.error(errs.map((e) => '✗ ' + e).join('\n')); process.exit(1) }
out = out.replace('\n\n## A', `\n\n**合计** ${total.books} 本、${(total.chars / 10000).toFixed(1)} 万字,全部已在书桌上(原文、译文、注)。详注:${total.xzOk} 本够密、${total.xzLow} 本待补、${total.xzNone} 本没有。读法:${total.study} 本已成${total.studyPending ? `、${total.studyPending} 本待起草` : ''}。\n◆ 随 App 内置的六本 · ★ 这一类的样板书 · 详注密度目标每百字 ${TARGET} 条以上。\n\n## A`)
fs.writeFileSync(path.join(ROOT, 'docs/desk-reading-tracker.md'), out)
console.log(`✓ docs/desk-reading-tracker.md · ${total.books} 本 · 详注 够密 ${total.xzOk} / 待补 ${total.xzLow} / 没有 ${total.xzNone} · 读法已成 ${total.study} / 待起草 ${total.studyPending}`)
