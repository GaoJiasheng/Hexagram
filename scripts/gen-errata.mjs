// 勘误的两样构建产物(随 content:build 跑):
//   public/content/kanwu.json —— 给页末「本页勘误」与页脚小点用的轻索引 { latest, n, pages: { 路径: [条数, 最近日期] } }
//   public/kanwu.xml —— 单独一路订阅;不并进「新收」的 feed.xml,订新书的人不必收改错字的动静
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ORIGIN = 'https://hexa.gavin.pub'
const { items } = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/errata.json'), 'utf8'))
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const pages = {}
for (const e of items) {
  if (e.group === 'site') continue // 全站性的改动不挂在某一页的页末
  const p = e.href.split(/[?#]/)[0]
  const cur = pages[p] || [0, e.date]
  pages[p] = [cur[0] + Math.max(1, e.fixes?.length || 0), cur[1] > e.date ? cur[1] : e.date]
}
fs.mkdirSync(path.join(ROOT, 'public/content'), { recursive: true })
fs.writeFileSync(path.join(ROOT, 'public/content/kanwu.json'), JSON.stringify({ latest: items[0]?.date || null, n: items.length, pages }))

const body = (e) => [e.finder && `勘误人:${e.finder}`, e.note, ...(e.fixes || []).map((f) => `原作:${f.was};改为:${f.now}。${f.why}`)].filter(Boolean).join(' / ')
const when = (d) => new Date(`${d}T00:00:00+08:00`).toUTCString()
fs.writeFileSync(path.join(ROOT, 'public/kanwu.xml'), `${[
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
  '<channel>',
  '<title>观象 · 勘误</title>',
  `<link>${ORIGIN}/kanwu</link>`,
  '<description>古籍学习站「观象」读者来信指出的错处:原作什么、改成什么、依据何在。</description>',
  '<language>zh-CN</language>',
  `<atom:link href="${ORIGIN}/kanwu.xml" rel="self" type="application/rss+xml" />`,
  ...items.slice(0, 50).map((e) => `<item><title>${esc(`勘误 · ${e.where}`)}</title><link>${ORIGIN}/kanwu#${e.id}</link><guid isPermaLink="false">kanwu-${e.id}</guid><pubDate>${when(e.date)}</pubDate><description>${esc(body(e))}</description></item>`),
  '</channel>',
  '</rss>',
].join('\n')}\n`)
console.log(`kanwu: ${items.length} 条 · ${Object.keys(pages).length} 页有勘误`)
