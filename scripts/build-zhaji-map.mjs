#!/usr/bin/env node
// 划线与札记:站内坐标 ↔ 书桌坐标的对照表(网站新建划线时要填书桌的 book / no,札记页要书名、章名、链接)。
//   node scripts/build-zhaji-map.mjs           写 public/content/zhaji/map.json(挂在 npm run content:build 里)
//   node scripts/build-zhaji-map.mjs --check   只算不写
//
// 真源:书桌书单 scripts/desk/books.mjs 的 DESK_BOOKS(每本 sources: [[corpus, slug], …]),章号规则同
// scripts/build-desk-packs.mjs 的 buildBook / buildYijing——按 sources 顺序把各 slug 的 chapters 依次排下来的序号;
// 周易 = 六十四卦(hexagrams,卦序 1–64)后接十翼五种。逐章展开由 build-base-assets.mjs 的 deskChapters 给(同一份规则,
// 组包 / 读法回流也用它)。与书桌包逐章一致由 src/features/highlights/zhajiMap.test.js 对 public/desk/v1 的包核。
//
// 产出(固定文件名,运行时带构建号取,理由同 study/index.json):
//   { v: 1,
//     books: [{ id 书桌书 id, t 书名, src: [{ c corpus, s slug, f 这一源第一章的书桌章号, n 章数, chs? 站内章号(不是 1…n 时才给),
//                                          u 章的单位, h 链接前缀, one? 单页长经(链接不带章号), ts 各章章名 }] }],
//     hex: { "<卦序>": [部位键…] }   周易卦的书桌段下标 → 卦页部位(judgment / tuan / daxiang / l1 / x1 … / use / xuse / w0 …) }
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DESK_BOOKS } from './desk/books.mjs'
import { deskChapters } from './build-base-assets.mjs'
import { loadBook, textsOf } from './lib/xiangzhu.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const OUT = path.join(ROOT, 'public/content/zhaji')

const metaOf = (corpus, slug) => (corpus === 'yijing' ? null : textsOf(corpus).find((t) => t.slug === slug) || null)

function hrefBase(corpus, slug) {
  if (corpus === 'yijing') return slug === 'hexagrams' ? { h: '/hexagram/' } : { h: `/classics/${slug}/` }
  const meta = metaOf(corpus, slug)
  if (meta?.singlePage) return { h: `/${corpus}/${slug}`, one: 1 }
  return { h: `/${corpus}/${slug}/` }
}

function chapterTitles(corpus, slug, book) {
  if (corpus === 'yijing' && slug !== 'hexagrams') {
    // 十翼五种:同书桌「系辞上 · 第一章」;只有一章的(杂卦)只用书名
    const one = book.chapters.length === 1
    return book.chapters.map((c) => (one ? book.title : `${book.title} · ${c.title || `第 ${c.no} 章`}`))
  }
  return book.chapters.map((c) => c.title || '')
}

export function buildZhajiMap() {
  const books = []
  for (const spec of DESK_BOOKS) {
    const chs = deskChapters(spec.id)
    if (!chs || !chs.length) continue
    const src = []
    for (const dc of chs) {
      let s = src[src.length - 1]
      if (!s || s.c !== dc.corpus || s.s !== dc.slug) {
        s = { c: dc.corpus, s: dc.slug, f: dc.no, n: 0, list: [] }
        src.push(s)
      }
      s.n++
      s.list.push(dc.ch)
    }
    const out = src.map((s) => {
      const book = loadBook(s.c, s.s)
      const titles = new Map(book.chapters.map((c, i) => [c.no, chapterTitles(s.c, s.s, book)[i]]))
      const meta = metaOf(s.c, s.s)
      const contiguous = s.list.every((ch, i) => ch === i + 1)
      return {
        c: s.c, s: s.s, f: s.f, n: s.n, ...(contiguous ? {} : { chs: s.list }),
        u: s.c === 'yijing' ? (s.s === 'hexagrams' ? '卦' : '章') : meta?.sectionUnit || '章',
        ...hrefBase(s.c, s.s),
        ts: s.list.map((ch) => titles.get(ch) || ''),
      }
    })
    const first = out[0]
    const t = spec.title || (first.c === 'yijing' ? '周易' : metaOf(first.c, first.s)?.title) || loadBook(first.c, first.s)?.title || spec.id
    books.push({ id: spec.id, t, src: out })
  }
  const hex = {}
  for (const c of loadBook('yijing', 'hexagrams')?.chapters || []) hex[String(c.no)] = c.segs.map((s) => s.seg)
  return { v: 1, books, hex }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const map = buildZhajiMap()
  const json = JSON.stringify(map)
  const nCh = map.books.reduce((n, b) => n + b.src.reduce((m, s) => m + s.n, 0), 0)
  if (!process.argv.includes('--check')) {
    fs.mkdirSync(OUT, { recursive: true })
    fs.writeFileSync(path.join(OUT, 'map.json'), json)
  }
  console.log(`zhaji map: ${map.books.length} 本书桌书 · ${nCh} 章 · ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB`)
}
