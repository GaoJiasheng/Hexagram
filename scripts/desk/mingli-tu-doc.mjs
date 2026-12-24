// 从图的真源(scripts/authored/desk-tu/*.json)生成总表,写进 docs/desk-mingli-depth-2026-12.md 的两个记号之间。
// 用法:node scripts/desk/mingli-tu-doc.mjs(要先有 public/desk/v1 的内容包,章题与段长从那里取)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DOC = path.join(ROOT, 'docs/desk-mingli-depth-2026-12.md')
const V1 = path.join(ROOT, 'public/desk/v1')
const BOOKS = ['ditiansui', 'zhenquan', 'qiongtong', 'yuanhai', 'sanming', 'wuxingdayi', 'lixuzhong', 'luoluzi', 'yuzhao', 'shenfeng', 'tanyuan', 'zengshan', 'meihua', 'ziwei']
const KIND = { rel: '关系', verse: '逐句', ping: '天平', jar: '水位', hill: '坡', zhi: '支环', bar: '长条', gong: '十二格', yao: '六爻', pan: '四柱', scene: '一景', xiang: '物象', vs: '对驳', art: '插图', cols: '分栏', rows: '分行', flow: '步骤', tree: '树', timeline: '时间', table: '表', gua: '卦', ring: '环', notes: '注' }
const esc = (s) => String(s ?? '').replace(/\|/g, '｜').replace(/\s+/g, ' ')
const cut = (s, n) => ([...s].length > n ? [...s].slice(0, n).join('') + '……' : s)

const man = JSON.parse(fs.readFileSync(path.join(V1, 'manifest.json'), 'utf8'))
const out = [], sum = []
let total = 0
for (const id of BOOKS) {
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, `scripts/authored/desk-tu/${id}.json`), 'utf8'))
  const row = man.books.find((b) => b.id === id)
  const book = JSON.parse(fs.readFileSync(path.join(V1, row.file), 'utf8'))
  const by = new Map()
  for (const t of src.tu) by.set(t.ch, [...(by.get(t.ch) || []), t])
  const empty = book.chapters.filter((c) => !by.has(c.no))
  const isNew = (t) => t.fixed === '新画'
  const changed = src.tu.filter((t) => t.fixed && !isNew(t) && !/移用$/.test(t.fixed)).length
  const moved = src.tu.filter((t) => /移用$/.test(t.fixed || '')).length
  total += src.tu.length
  sum.push(`| ${row.title} | ${src.tu.length} | ${by.size} / ${book.chapters.length} | ${changed} | ${moved} | ${(src.dropped || []).length} |`)
  out.push(`### ${row.title}`, '', '| | 章 · 段 | 画法 | 图题 | 依据的原文 | 复核 |', '|---|---|---|---|---|---|')
  for (const c of book.chapters) for (const t of (by.get(c.no) || []).sort((a, b) => a.seg - b.seg)) {
    const kind = KIND[t.kind === 'fig' ? t.fig?.kind : t.kind] || (t.ref ? '白话图解移用' : t.kind)
    const b = t.basis.slice(0, 3).map((x) => cut(x, 26)).join(' / ') + (t.basis.length > 3 ? ` 等 ${t.basis.length} 处` : '')
    out.push(`| ✓ | ${c.no}-${t.seg} ${esc(cut(c.title || '', 14))} | ${kind} | ${esc(t.title)} | ${esc(b)} | ${esc(isNew(t) ? '画时对过' : t.fixed ? '改:' + t.fixed : '对得上')} |`)
  }
  for (const d of src.dropped || []) out.push(`| 删 | ${d.ch}-${d.seg} | | ${esc(d.title)} | | ${esc(d.why)} |`)
  out.push('')
  if (empty.length) out.push(`**还没有图的章(${empty.length})**:${empty.map((c) => `☐ ${c.no} ${esc(cut(c.title || '', 12))}`).join(' · ')}`, '')
}
const body = [`共 ${total} 张手工图。段号是书桌的段下标(从 0 起)。`, '', '| 书 | 图 | 有图的章 / 全书 | 复核改过 | 同文移用 | 删掉 |', '|---|---|---|---|---|---|', ...sum, '', ...out].join('\n')
const doc = fs.readFileSync(DOC, 'utf8')
const [A, B] = ['<!-- tu:begin -->', '<!-- tu:end -->']
if (!doc.includes(A) || !doc.includes(B)) throw new Error('文档里没有总表的记号')
fs.writeFileSync(DOC, doc.slice(0, doc.indexOf(A) + A.length) + '\n' + body + '\n' + doc.slice(doc.indexOf(B)))
console.log(`总表 ${total} 张 → docs/desk-mingli-depth-2026-12.md`)
