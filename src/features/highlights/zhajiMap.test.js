// 对照表(scripts/build-zhaji-map.mjs)与书桌内容包(public/desk/v1/<书>.<哈希>.json,本地构建产物、不入库)逐章一致:
// 网站新建的划线填的 book / no 必须与书桌打开同一章时的章号对得上,否则书桌那边找不到这条划线。
// 包不在(CI、没跑过 build-desk-packs)就跳过逐章核对,只核表自身。
import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { buildZhajiMap } from '../../../scripts/build-zhaji-map.mjs'
import { indexZhajiMap, deskCoord, spotOf, hexAnchor } from './zhajiMap.js'
import { addHighlights, deleteHighlight, getHighlights, updateHighlight } from '../yijing/storage.js'

const ROOT = path.resolve(__dirname, '../../..')
const DESK = path.join(ROOT, 'public/desk/v1')
let cached = null
const idx = () => (cached ||= indexZhajiMap(buildZhajiMap()))

describe('书桌坐标对照表', () => {
  it('每本书桌书的章号从 1 起连续、站内书各归一本', () => {
    const { map, bySrc } = idx()
    expect(map.books.length).toBeGreaterThan(50)
    for (const b of map.books) {
      let next = 1
      for (const s of b.src) {
        expect(s.f).toBe(next)
        expect(s.ts).toHaveLength(s.n)
        next += s.n
      }
    }
    expect(bySrc.get('ru/lunyu').book.id).toBe('lunyu')
    expect(deskCoord(idx(), 'dao', 'zhuangzi-waipian', 1)).toEqual({ book: 'zhuangzi', no: 8 })
    expect(deskCoord(idx(), 'yijing', 'hexagrams', 64)).toEqual({ book: 'yijing', no: 64 })
    expect(deskCoord(idx(), 'yijing', 'xici-shang', 1)).toEqual({ book: 'yijing', no: 65 })
    expect(deskCoord(idx(), 'ru', 'lunyu', 999)).toBeNull()
    expect(deskCoord(idx(), 'nope', 'nope', 1)).toBeNull()
  })

  const manifest = path.join(DESK, 'manifest.json')
  it.skipIf(!fs.existsSync(manifest))('与书桌内容包逐章一致(src {corpus, slug, ch} → {book, no})', () => {
    const m = JSON.parse(fs.readFileSync(manifest, 'utf8'))
    let checked = 0
    for (const b of m.books) {
      const f = path.join(DESK, b.file)
      if (!fs.existsSync(f)) continue
      const pack = JSON.parse(fs.readFileSync(f, 'utf8'))
      const mine = idx().byBook.get(b.id)
      expect(mine, `对照表缺书桌书 ${b.id}`).toBeTruthy()
      expect(mine.src.reduce((n, s) => n + s.n, 0), `${b.id} 章数`).toBe(pack.chapters.length)
      for (const c of pack.chapters) {
        expect(deskCoord(idx(), c.src.corpus, c.src.slug, c.src.ch), `${b.id} 第 ${c.no} 章`).toEqual({ book: b.id, no: c.no })
        // 周易的卦:书桌段下标 ↔ 卦页部位,段数一致
        if (c.src.slug === 'hexagrams') expect(idx().hex[String(c.src.ch)], `卦 ${c.src.ch}`).toHaveLength(c.segs.length)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(1000)
  })

  it('札记页的书名、章名、链接', () => {
    const lunyu = spotOf(idx(), { corpus: 'ru', slug: 'lunyu', ch: 1, seg: 0, layer: 'o', text: '学而时习之' })
    expect(lunyu.bookTitle).toBe('论语')
    expect(lunyu.chTitle).toBe('学而第一')
    expect(lunyu.href).toBe(`/ru/lunyu/1?seg=0&hl=${encodeURIComponent('学而时习之')}#p1`)
    const gua = spotOf(idx(), { corpus: 'yijing', slug: 'hexagrams', ch: 1, seg: 3, layer: 'o', text: '潜龙' })
    expect(gua.href.startsWith('/hexagram/1?hl=')).toBe(true)
    expect(gua.href.endsWith(`#${hexAnchor(idx().hex['1'][3])}`)).toBe(true)
    const xs = spotOf(idx(), { corpus: 'fo', slug: 'xinjing', ch: 1, seg: 2, layer: 't', text: '' })
    if (idx().bySrc.get('fo/xinjing')?.src.one) expect(xs.href).toBe('/fo/xinjing?seg=2#seg-1-2')
    const stray = spotOf(idx(), { corpus: 'x', slug: 'y', ch: 3, seg: 0, layer: 'o', text: '字', book: 'abc' })
    expect(stray).toMatchObject({ bookId: 'abc', href: '', chTitle: '第 3 章' })
  })
})

describe('highlights 键的读写(与书桌同形)', () => {
  beforeEach(() => {
    const data = new Map()
    Object.defineProperty(globalThis, 'localStorage', {
      value: { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', { value: { CustomEvent: class extends Event { constructor(t, i) { super(t); this.detail = i?.detail } }, dispatchEvent: () => true }, configurable: true })
  })

  it('存的记录不带 id(id 是键);改批注、删(墓碑)只动那一条,别的层原样留着', () => {
    const baihua = { book: 'lunyu', corpus: 'ru', slug: 'lunyu', ch: 1, no: 1, layer: 'b:1-2', seg: 3, start: 0, end: 2, text: '白话', color: 1, at: '2026-12-01T00:00:00.000Z' }
    localStorage.setItem('guanxiang.v1.highlights', JSON.stringify({ 'B-1': baihua, 'GONE': { deleted: true, at: '2026-12-01T00:00:00.000Z' } }))
    const rec = { id: 'A-1', book: 'lunyu', corpus: 'ru', slug: 'lunyu', ch: 1, no: 1, layer: 'o', seg: 0, start: 0, end: 2, text: '子曰', color: 0, at: '2026-12-02T00:00:00.000Z' }
    addHighlights([rec])
    let raw = JSON.parse(localStorage.getItem('guanxiang.v1.highlights'))
    expect(raw['A-1'].id).toBeUndefined()
    expect(raw['B-1']).toEqual(baihua)
    expect(Object.keys(getHighlights()).sort()).toEqual(['A-1', 'B-1'])

    updateHighlight('A-1', { note: '  有感 ', color: 2 })
    raw = JSON.parse(localStorage.getItem('guanxiang.v1.highlights'))
    expect(raw['A-1']).toMatchObject({ note: '有感', color: 2 })
    expect(raw['A-1'].at > rec.at).toBe(true)
    updateHighlight('A-1', { note: '' })
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.highlights'))['A-1'].note).toBeUndefined()

    deleteHighlight('A-1')
    raw = JSON.parse(localStorage.getItem('guanxiang.v1.highlights'))
    expect(Object.keys(raw['A-1']).sort()).toEqual(['at', 'deleted'])
    expect(raw['B-1']).toEqual(baihua)
    expect(raw.GONE.deleted).toBe(true)
    expect(Object.keys(getHighlights())).toEqual(['B-1'])
    updateHighlight('A-1', { color: 1 })   // 删了的不复活
    expect(getHighlights()['A-1']).toBeUndefined()
  })
})
