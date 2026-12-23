// 易经卦页的划线坐标:渲染 64 卦的整页,逐段逐层取字,与「观象 · 书桌」的 yijing 包(public/desk/v1,本地构建产物、不入库)
// 逐段核——页面上标了 data-hl-seg=i 的那处文字 == 书桌第 i 段;再从页面选一截、看记出来的坐标在书桌段里取到的是同一截字。
// 包不在(CI)时改对构建脚本用的同一份分段(scripts/lib/xiangzhu.mjs 的 hexParts)核。
import fs from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { loadBook } from '../../../scripts/lib/xiangzhu.mjs'
import { buildZhajiMap } from '../../../scripts/build-zhaji-map.mjs'
import { SettingsProvider } from '../yijing/SettingsContext.jsx'
import HexagramDetailPage from '../yijing/pages/HexagramDetailPage.jsx'
import { getHexagram } from '../yijing/data.js'
import { hexSegs } from '../yijing/hexSegs.js'
import { layerEl, layerMap, rangeOf, selectionPieces } from './hlDom.js'
import { charLen, sliceChars } from './hlCore.js'
import { hexAnchor } from './zhajiMap.js'
import { fromHtml } from './testDom.js'

vi.mock('../comments/CommentSection.jsx', () => ({ default: () => null }))
vi.mock('../reader/BaihuaBlock.jsx', () => ({ default: () => null }))

const DESK = path.resolve(__dirname, '../../../public/desk/v1')
const manifest = path.join(DESK, 'manifest.json')
function deskPack() {
  if (!fs.existsSync(manifest)) return null
  const b = JSON.parse(fs.readFileSync(manifest, 'utf8')).books.find((x) => x.id === 'yijing')
  const f = b && path.join(DESK, b.file)
  return f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null
}
const pack = deskPack()
const segsOf = (n) => (pack
  ? pack.chapters.find((c) => c.src.slug === 'hexagrams' && c.src.ch === n).segs.map((s) => ({ o: s.o, t: s.t || '' }))
  : loadBook('yijing', 'hexagrams').chapters.find((c) => c.no === n).segs.map((s) => ({ o: s.o, t: s.t })))

const render = (n) => fromHtml(renderToStaticMarkup(
  <MemoryRouter initialEntries={[`/hexagram/${n}#wenyan0`]}>
    <SettingsProvider><Routes><Route path="/hexagram/:id" element={<HexagramDetailPage />} /></Routes></SettingsProvider>
  </MemoryRouter>,
))
const ALL = Array.from({ length: 64 }, (_, i) => i + 1)

describe('易经卦页的划线坐标', () => {
  it('段次与对照表(书桌段下标 → 卦页部位)一致', () => {
    const { hex } = buildZhajiMap()
    for (const n of ALL) expect(hexSegs(getHexagram(n)).map((s) => s.part), `卦 ${n}`).toEqual(hex[String(n)])
  })

  it('64 卦逐段:页面取字 == 书桌段文字(原文、译文),锚点在页面上', () => {
    const { hex } = buildZhajiMap()
    let checked = 0
    for (const n of ALL) {
      const doc = render(n)
      const root = doc.body.querySelector('.detail-page')
      const segs = segsOf(n)
      expect(hex[String(n)]).toHaveLength(segs.length)
      segs.forEach((s, i) => {
        for (const layer of ['o', 't']) {
          if (!s[layer]) continue
          const where = `卦 ${n} 段 ${i}(${hex[String(n)][i]})${layer}`
          const el = layerEl(root, n, i, layer)
          expect(el, where).toBeTruthy()
          const map = layerMap(el, s[layer])
          expect(map, where).not.toBeNull()
          expect(map.nodes.map((x) => x.node.nodeValue).join(''), where).toBe(s[layer])
          checked++
        }
        expect(doc.body.querySelector(`[id="${hexAnchor(hex[String(n)][i])}"]`), `卦 ${n} 段 ${i} 锚`).toBeTruthy()
      })
      // 页面上没有多标、标错的段
      for (const e of root.querySelectorAll('[data-hl-seg]')) {
        expect(e.dataset.hlCh).toBe(String(n))
        expect(Number(e.dataset.hlSeg)).toBeLessThan(segs.length)
      }
    }
    expect(checked).toBeGreaterThan(64 * 15)
  }, 60000)

  it('从页面选一截 → 坐标落在书桌段的同一截字上(每段取中间一截;跨爻辞、小象、译文时逐层拆开)', () => {
    for (const n of [1, 2, 3, 30, 64]) {
      const doc = render(n)
      const root = doc.body.querySelector('.detail-page')
      const segs = segsOf(n)
      const getText = (ch, seg, layer) => (ch === n && segs[seg]?.[layer]) || ''
      segs.forEach((s, i) => {
        for (const layer of ['o', 't']) {
          const map = layerMap(layerEl(root, n, i, layer), s[layer])
          const len = charLen(s[layer])
          const a = Math.min(1, len - 1), b = Math.max(a + 1, len - 1)
          const pieces = selectionPieces(rangeOf(map, a, b), root, getText)
          expect(pieces).toEqual([{ ch: n, seg: i, layer, start: a, end: b, text: sliceChars(s[layer], a, b) }])
        }
      })
      // 初九爻辞中间 → 初九小象译文中间
      const [from, to] = [3, 4]
      const r = rangeOf(layerMap(layerEl(root, n, from, 'o'), segs[from].o), 1, 2)
      const z = rangeOf(layerMap(layerEl(root, n, to, 't'), segs[to].t), 0, 2)
      r.setEnd(z.endContainer, z.endOffset)
      const got = selectionPieces(r, root, getText)
      expect(got.map((p) => `${p.seg}${p.layer}`)).toEqual(['3o', '4o', '3t', '4t'])
      for (const p of got) expect(sliceChars(segs[p.seg][p.layer], p.start, p.end)).toBe(p.text)
    }
  }, 60000)
})
