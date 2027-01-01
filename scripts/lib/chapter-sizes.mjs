// 每部书逐章的原文字数(只数字,不数标点)与分屏数 → src/data/chapterSizes.json。
// 「我的书房」按字数算完成度、按字数定「读过」要停多久;分屏数与阅读页 chapterParts 同一套规则。
// 键 = 'corpus:slug'(与云端 finished / studyList 同一写法),值 { c: [各章字数], s?: { 章号: 屏数 } }。
import fs from 'node:fs'
import path from 'node:path'
import { chapterParts } from '../../src/features/reader/chapterParts.js'

export const SIZES_PATH = 'src/data/chapterSizes.json'
const count = (s) => (String(s || '').match(/[\p{L}\p{N}]/gu) || []).length
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))

export function computeChapterSizes(root) {
  const data = path.join(root, 'src/data')
  const out = {}
  const put = (corpus, slug, chapters, meta) => {
    const c = [], s = {}
    chapters.forEach((ch, i) => {
      if (ch.no !== i + 1) throw new Error(`${corpus}/${slug} 章号不连续:第 ${i + 1} 项是 ${ch.no}`)
      c.push(ch.paragraphs.reduce((n, p) => n + count(p.original), 0))
      const parts = meta ? chapterParts(ch, meta) : null
      if (parts) s[ch.no] = parts.length
    })
    out[`${corpus}:${slug}`] = Object.keys(s).length ? { c, s } : { c }
  }
  for (const corpus of fs.readdirSync(data).sort()) {
    const texts = path.join(data, corpus, 'texts.json')
    if (corpus === 'yijing' || !fs.existsSync(texts)) continue
    for (const t of read(texts)) {
      const f = path.join(data, corpus, 'classics', `${t.slug}.json`)
      if (fs.existsSync(f)) put(corpus, t.slug, read(f).chapters, t)
    }
  }
  const hex = read(path.join(data, 'yijing/hexagrams.json'))
  const list = Array.isArray(hex) ? hex : hex.hexagrams || Object.values(hex)
  const texts = (v) => (typeof v === 'string' ? '' : !v ? '' : Array.isArray(v) ? v.map(texts).join('') : (v.original || '') + texts(v.xiaoxiang) + texts(v.use) + texts(v.wenyan))
  put('yijing', 'hexagrams', list.map((h) => ({ no: h.id, paragraphs: [{ original: [h.judgment, h.tuan, h.daxiang, h.lines, h.extra].map(texts).join('') }] })))
  for (const slug of ['xici-shang', 'xici-xia', 'shuogua', 'xugua', 'zagua']) put('yijing', slug, read(path.join(data, 'yijing/classics', `${slug}.json`)).chapters)
  return out
}

export const serialize = (o) => `{\n${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`
