// 诗体一句一行、「分行读」对句两栏时的划线:重排只动摆法,页面文字按文档序拼起来仍是原段文字,偏移照旧落在原段上。
// 对着全部适合分行的章(读法包 parallel)与整部唐诗核;分行时常同时有的注释词、说话人着色、段中插入的节头也叠上。
import fs from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { collectStudy } from '../../../scripts/build-study-assets.mjs'
import { SettingsProvider } from '../yijing/SettingsContext.jsx'
import ClassicText from '../yijing/components/ClassicText.jsx'
import { SectionHead } from '../study/ReadLayer.jsx'
import { layerEl, layerMap, rangeOf, selectionPieces } from './hlDom.js'
import { charLen, sliceChars } from './hlCore.js'
import { fromHtml } from './testDom.js'

const DATA = path.resolve(__dirname, '../../data')
const load = (corpus, slug) => { const d = JSON.parse(fs.readFileSync(path.join(DATA, corpus, 'classics', `${slug}.json`), 'utf8')); return d.chapters || d }
const page = (props) => fromHtml(renderToStaticMarkup(
  <MemoryRouter><SettingsProvider><div className="read-page"><div data-hl-ch="1" data-hl-seg="0"><ClassicText {...props} /></div></div></SettingsProvider></MemoryRouter>,
)).body.querySelector('.read-page')

function check(o, props, where) {
  const root = page({ original: o, translation: '', ...props })
  const map = layerMap(layerEl(root, 1, 0, 'o'), o)
  expect(map, where).not.toBeNull()
  const n = charLen(o)
  const a = Math.floor(n / 4), b = Math.max(a + 1, n - Math.floor(n / 4))
  const text = sliceChars(o, a, b)
  if (text !== text.trim()) return root
  expect(selectionPieces(rangeOf(map, a, b), root, () => o), where).toEqual([{ ch: 1, seg: 0, layer: 'o', start: a, end: b, text }])
  return root
}

describe('分行读与诗体的划线', () => {
  it('适合分行的章(对句两栏):每段照原文次序,选一截回到原段偏移', () => {
    const res = collectStudy()
    let paras = 0, pairs = 0
    for (const f of res.readFiles) {
      const d = JSON.parse(f.json)
      const key = Object.keys(res.read).find((k) => d.p === `/${k}/dufa`)
      if (!key || !d.ch) continue
      const lineChs = Object.entries(d.ch).filter(([, C]) => C.pl).map(([ch]) => ch)
      if (!lineChs.length) continue
      const chapters = load(...key.split('/'))
      for (const ch of lineChs) {
        chapters.find((c) => String(c.no) === ch).paragraphs.forEach((p, i) => {
          if (!p.original) return
          const root = check(p.original, { verse: true, pairs: true, annotate: true }, `${key} ${ch}:${i}`)
          pairs += root.querySelectorAll('.verse-pair').length
          check(p.original, { verse: true, pairs: true }, `${key} ${ch}:${i} 无注`)
          paras++
        })
      }
    }
    expect(paras).toBeGreaterThan(200)
    expect(pairs).toBeGreaterThan(100)
  }, 60000)

  it('两栏里横跨左右栏选:按原文次序记成一条', () => {
    const o = '故有无相生，难易相成，长短相较，高下相倾，音声相和，前后相随。'
    const root = check(o, { verse: true, pairs: true }, '二章')
    expect(root.querySelectorAll('.verse-pair').length).toBeGreaterThan(0)
    const map = layerMap(layerEl(root, 1, 0, 'o'), o)
    expect(selectionPieces(rangeOf(map, 7, 14), root, () => o)[0]).toMatchObject({ start: 7, end: 14, text: '易相成，长短相' })
  })

  it('叠上说话人着色与段中插入的节头:节头的字不计', () => {
    const o = '道可道，非常道；名可名，非常名。无名，天地之始；有名，万物之母。'
    const root = check(o, {
      verse: true, pairs: true, annotate: true, marks: [{ start: 0, end: 3, cls: 'read-say' }],
      inserts: [{ at: 16, key: 's', node: <SectionHead x={{ n: '有无', b: '节旨' }} inline /> }],
    }, '一章')
    expect(root.querySelectorAll('.read-sec').length).toBe(1)
  })

  it('唐诗三百首一句一行:逐段', () => {
    let n = 0
    for (const c of load('tangshi', 'tangshi300')) c.paragraphs.forEach((p, i) => { if (p.original) { check(p.original, { verse: true }, `唐诗 ${c.no}:${i}`); n++ } })
    expect(n).toBeGreaterThan(300)
  }, 60000)
})
