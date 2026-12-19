import { afterEach, describe, expect, it } from 'vitest'
import { boundaries, charLen, cuToChar, charToCu, sliceChars, locate, trimSpan, makeRecords, compareHighlights, _setSegmenterForTest } from './hlCore.js'
import { layerMap, rangeOf, pointToChar, selectionPieces } from './hlDom.js'
import { makeDoc } from './testDom.js'

describe('字素计数(与书桌 Swift Character 对齐)', () => {
  afterEach(() => _setSegmenterForTest(undefined))

  it('扩展区汉字(代理对)算一个字', () => {
    const s = '易之以元𫇭，蔿'
    expect(charLen(s)).toBe(7)
    const b = boundaries(s)
    expect(sliceChars(s, 4, 5, b)).toBe('𫇭')
    expect(charToCu(b, 5)).toBe(6)          // 第 5 个字之前是 6 个 UTF-16 码元
    expect(cuToChar(b, 6)).toBe(5)
    expect(cuToChar(b, 5)).toBe(4)          // 落在代理对中间:算到这个字之前
  })

  it('组合字符 / 表情 ZWJ 序列按一个字素计(Intl.Segmenter)', () => {
    if (typeof Intl.Segmenter !== 'function') return
    expect(charLen('e\u0301字')).toBe(2)        // e + 组合重音
    expect(charLen('👨‍👩‍👧书')).toBe(2)
  })

  it('没有 Intl.Segmenter 时退回码点计数', () => {
    _setSegmenterForTest(null)
    expect(charLen('𫇭字')).toBe(2)
    expect(charLen('e\u0301')).toBe(2)          // 码点:e 与组合符各一
  })

  it('越界取字返回 null(同 Swift chars)', () => {
    expect(sliceChars('道可道', 1, 4)).toBeNull()
    expect(sliceChars('道可道', 2, 1)).toBeNull()
    expect(sliceChars('道可道', 1, 3)).toBe('可道')
  })
})

describe('重新定位', () => {
  const s = '道可道，非常道；名可名，非常名。'
  it('偏移处的字对得上就照旧', () => {
    expect(locate(s, { start: 4, end: 7, text: '非常道' })).toEqual({ start: 4, end: 7 })
  })
  it('原文改过、偏移挪了位:在该段里找离原偏移最近的一处', () => {
    const changed = `前缀${s}`
    expect(locate(changed, { start: 4, end: 7, text: '非常道' })).toEqual({ start: 6, end: 9 })
    // 「非常」出现两处,取离原偏移近的
    expect(locate(s, { start: 13, end: 15, text: '非常' })).toEqual({ start: 12, end: 14 })
    expect(locate(s, { start: 0, end: 2, text: '非常' })).toEqual({ start: 4, end: 6 })
  })
  it('找不到就不画(返回 null)', () => {
    expect(locate(s, { start: 0, end: 2, text: '玄之' })).toBeNull()
    expect(locate('', { start: 0, end: 1, text: '道' })).toBeNull()
  })
  it('偏移按字素算:前面有扩展区字时也对得上', () => {
    const t = '𫇭𫇭非常道'
    expect(locate(t, { start: 2, end: 5, text: '非常道' })).toEqual({ start: 2, end: 5 })
    expect(locate(t, { start: 0, end: 3, text: '非常道' })).toEqual({ start: 2, end: 5 })
  })
})

describe('新记录', () => {
  it('跨段拆成几条,批注只挂最后一条;id 是大写 UUID;书桌坐标按章查', () => {
    const pieces = [
      { ch: 3, seg: 1, layer: 'o', start: 2, end: 5, text: '非常道' },
      { ch: 3, seg: 2, layer: 't', start: 0, end: 2, text: '名字' },
    ]
    const recs = makeRecords(pieces, { corpus: 'dao', slug: 'daodejing', coordOf: (ch) => ({ book: 'daodejing', no: ch }) }, 2, '  一条批注 ', new Date('2026-12-20T01:02:03.456Z'))
    expect(recs).toHaveLength(2)
    expect(recs[0].id).toMatch(/^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/)
    expect(recs[0].id).not.toBe(recs[1].id)
    expect(recs[0]).toMatchObject({ book: 'daodejing', corpus: 'dao', slug: 'daodejing', ch: 3, no: 3, layer: 'o', seg: 1, start: 2, end: 5, text: '非常道', color: 2, at: '2026-12-20T01:02:03.456Z' })
    expect(recs[0].note).toBeUndefined()
    expect(recs[1].note).toBe('一条批注')
  })
  it('查不到书桌坐标:book 空串、no 0(书桌不显示,记录照存);颜色夹到 0–3', () => {
    const [r] = makeRecords([{ ch: 1, seg: 0, layer: 'o', start: 0, end: 1, text: '道' }], { corpus: 'x', slug: 'y' }, 9)
    expect(r.book).toBe('')
    expect(r.no).toBe(0)
    expect(r.color).toBe(3)
  })
  it('排序:书桌章号、站内章、段、层、起点', () => {
    const a = { no: 2, ch: 2, seg: 0, layer: 'o', start: 5 }
    const b = { no: 2, ch: 2, seg: 0, layer: 'o', start: 1 }
    const c = { no: 1, ch: 1, seg: 9, layer: 't', start: 0 }
    expect([a, b, c].sort(compareHighlights)).toEqual([c, b, a])
  })
  it('去首尾空白', () => {
    expect(trimSpan(' \n道可 ', 0, 5)).toEqual({ start: 2, end: 4 })
    expect(trimSpan('  ', 0, 2)).toBeNull()
  })
})

// 一段原文:注释词(zhushi)把字切成几个文本节点,读法层从段中间插进一个节头(不计字);段号在层外。
function page() {
  const d = makeDoc()
  const o1 = '子曰：学而时习之，不亦说乎？'
  const t1 = '孔子说：学了又按时温习。'
  const o2 = '有朋𫇭远方来。'
  const para1 = d.el('div', { class: 'read-para', 'data-hl-ch': '1', 'data-hl-seg': '0' },
    d.el('span', { class: 'read-para__num' }, '1'),
    d.el('div', { class: 'read-para__body' },
      d.el('div', { class: 'classic-text' },
        d.el('p', { class: 'classic-text__original' },
          d.el('span', {}, '子曰：'),
          d.el('span', { class: 'zhushi' }, d.el('span', { class: 'zhushi__trigger' }, '学而')),
          d.el('span', { class: 'read-sec read-sec--inline' }, '【节头】'),
          d.el('span', {}, '时习之，不亦说乎？'),
        ),
        d.el('p', { class: 'classic-text__translation' }, t1),
      ),
    ),
  )
  const para2 = d.el('div', { class: 'read-para', 'data-hl-ch': '1', 'data-hl-seg': '1' },
    d.el('span', { class: 'read-para__num' }, '2'),
    d.el('div', { class: 'read-para__body' }, d.el('div', { class: 'classic-text' }, d.el('p', { class: 'classic-text__original' }, o2))),
  )
  const root = d.el('div', { class: 'read-page' }, para1, para2)
  d.body.append(root)
  const texts = { '1:0:o': o1, '1:0:t': t1, '1:1:o': o2 }
  return { d, root, para1, para2, getText: (ch, seg, l) => texts[`${ch}:${seg}:${l}`] || '' }
}

describe('偏移 ↔ DOM Range', () => {
  it('文本节点拼起来等于该层文字才建表;插进来的节头不计字', () => {
    const { para1, getText } = page()
    const el = para1.querySelector('.classic-text__original')
    const map = layerMap(el, getText(1, 0, 'o'))
    expect(map).not.toBeNull()
    expect(map.nodes.map((x) => x.node.nodeValue)).toEqual(['子曰：', '学而', '时习之，不亦说乎？'])
    expect(layerMap(el, '对不上的字')).toBeNull()
  })

  it('字偏移 → Range:跨注释词、跨节头取到正确的字', () => {
    const { para1, getText } = page()
    const map = layerMap(para1.querySelector('.classic-text__original'), getText(1, 0, 'o'))
    expect(rangeOf(map, 3, 7).toString().replace('【节头】', '')).toBe('学而时习')
    expect(rangeOf(map, 0, 2).toString()).toBe('子曰')
    expect(rangeOf(map, 5, 5)).toBeNull()
  })

  it('DOM 点 → 字偏移(文本节点里、元素边界上;扩展区字算一个)', () => {
    const { para1, para2, getText } = page()
    const map = layerMap(para1.querySelector('.classic-text__original'), getText(1, 0, 'o'))
    const third = map.nodes[2].node
    expect(pointToChar(map, third, 2)).toBe(7)
    const p = para1.querySelector('.classic-text__original')
    expect(pointToChar(map, p, 1)).toBe(3)              // 第 2 个子元素(注释词)之前
    const sec = p.querySelector('.read-sec').childNodes[0]
    expect(pointToChar(map, sec, 1)).toBe(5)            // 落在节头里:算到它后面第一个字
    const map2 = layerMap(para2.querySelector('.classic-text__original'), getText(1, 1, 'o'))
    const t = map2.nodes[0].node
    expect(pointToChar(map2, t, 4)).toBe(3)             // '有朋𫇭' 之后 = 第 3 字
    expect(pointToChar(map2, t, 3, true)).toBe(3)       // 终点落在代理对中间:往后取整
    expect(pointToChar(map2, t, 3)).toBe(2)
  })
})

describe('选区拆段', () => {
  it('跨段、跨层拆成几条;段号前缀剔掉;首尾空白去掉', () => {
    const { d, root, para1, para2, getText } = page()
    const r = d.createRange()
    const o1 = para1.querySelector('.classic-text__original')
    const third = o1.childNodes[3].childNodes[0]                  // '时习之，不亦说乎？'
    r.setStart(third, 4)                                          // 「不」之前
    const o2text = para2.querySelector('.classic-text__original').childNodes[0]
    r.setEnd(o2text, 2)                                           // 「有朋」之后
    const pieces = selectionPieces(r, root, getText)
    expect(pieces).toEqual([
      { ch: 1, seg: 0, layer: 'o', start: 9, end: 14, text: '不亦说乎？' },
      { ch: 1, seg: 0, layer: 't', start: 0, end: 12, text: '孔子说：学了又按时温习。' },
      { ch: 1, seg: 1, layer: 'o', start: 0, end: 2, text: '有朋' },
    ])
  })

  it('只选到段号(层外)不出条目', () => {
    const { d, root, para2, getText } = page()
    const num = para2.querySelector('.read-para__num').childNodes[0]
    const r = d.createRange()
    r.setStart(num, 0)
    r.setEnd(num, 1)
    expect(selectionPieces(r, root, getText)).toEqual([])
  })
})
