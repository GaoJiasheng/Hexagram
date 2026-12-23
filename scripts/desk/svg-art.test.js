import { describe, it, expect } from 'vitest'
import { svgArt, parseSvg, pathSegs, matrixOf, nums, drawOps, checkDraw } from './svg-art.mjs'
import { checkFigBlocks } from './check-desk-packs.mjs'

const wrap = (s, vb = '0 0 640 300') => `<svg viewBox="${vb}" style="width:100%;height:auto;font-family:var(--font-serif)">${s}</svg>`
const d = (s, vb) => svgArt(wrap(s, vb)).draw.d
const T = '<text x="320" y="28" text-anchor="middle" style="fill:var(--ink);font-size:18px">题</text>'

describe('svg-art:SVG 压成绘图指令', () => {
  it('字:位置、锚、字号、粗细、字距;同样的画笔不重写', () => {
    const r = svgArt(wrap(`${T}<text x="320" y="60" text-anchor="middle" style="fill:var(--ink-soft);font-size:18px;font-weight:600;letter-spacing:4px">两 字</text><text x="10" y="-.5" style="fill:var(--ink-soft);font-size:18px;font-weight:500">尾</text>`))
    expect(r.draw).toEqual({ w: 640, h: 300, d: 'z18a1T320 28fsb1e4T320 60b0e0a0T10-.5', x: '题\n两 字\n尾' })
    expect(r.warns).toEqual([])
  })
  it('形状:填色与描边、虚线、透明度', () => {
    expect(d('<rect x="8" y="8.125" width="100" height="40" rx="6" style="fill:var(--paper-raised);stroke:var(--line);stroke-width:1.2"/>')).toBe('frslw1.2R8 8.13 100 40 6')
    expect(d('<line x1="0" y1="5" x2="-10" y2="5" stroke-dasharray="4 3" style="stroke:var(--cinnabar)"/>')).toBe('scd4 3L0 5-10 5')
    expect(d('<circle cx="5" cy="6" r="3" style="fill:var(--ochre);opacity:.5"/>')).toBe('foF.5C5 6 3')
    // 填色与描边叠着画的,整体透明要另起一层,不能各乘各的
    expect(d('<circle cx="5" cy="6" r="3" style="fill:var(--ochre);stroke:var(--ink);opacity:.5"/>')).toBe('{.5fosiC5 6 3}')
  })
  it('style 盖过同名属性;g 上的样式往下传', () => {
    expect(d('<g text-anchor="end" style="font-size:12px"><text x="1" y="2" text-anchor="start" style="text-anchor:middle;fill:var(--azure)">字</text></g>')).toBe('faz12a1T1 2')
  })
  it('平移并进坐标,别的变换压一层', () => {
    expect(d('<g transform="translate(10,20)"><rect x="1" y="2" width="3" height="4" style="fill:var(--line)"/></g>')).toBe('flR11 22 3 4')
    expect(d('<rect transform="rotate(90 10 10)" x="1" y="2" width="3" height="4" style="fill:var(--line)"/>')).toBe('M0 1-1 0 20 0flR1 2 3 4}')
    expect(d('<rect x="21" y="2" width="3" height="4" style="fill:var(--line)"/>', '20 0 100 50')).toBe('flR1 2 3 4')
  })
  it('变换矩阵的次序与 SVG 一致', () => {
    const m = matrixOf('translate(10 20) rotate(90) scale(2 -1)')
    expect(m.map((v) => Number(v.toFixed(6)) + 0)).toEqual([0, 2, 1, 0, 10, 20])
  })
  it('箭头展开成多边形:尖端落在 refX 上、随线转、随线宽放大;起点箭头掉头', () => {
    const defs = '<defs><marker id="a" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" style="fill:var(--ink-soft)"/></marker></defs>'
    expect(d(`${defs}<line x1="0" y1="50" x2="100" y2="50" stroke-width="2" marker-end="url(#a)" marker-start="url(#a)" style="stroke:var(--ink-soft)"/>`))
      .toBe('ssw2L0 50 100 50fssnG10 55 0 50 10 45G90 45 100 50 90 55')
    expect(() => d('<line x1="0" y1="0" x2="9" y2="9" marker-end="url(#没有)" style="stroke:var(--ink)"/>')).toThrow('没有对应的 <marker>')
    // 定义写在同一篇的邻图里(网页上 id 整页共用)
    const other = wrap(defs)
    expect(svgArt(wrap('<line x1="0" y1="0" x2="9" y2="0" marker-end="url(#a)" style="stroke:var(--ink)"/>'), [other]).draw.d).toContain('G')
  })
  it('路径:相对、横竖、平滑、圆弧都化成绝对坐标的 m l c q z', () => {
    expect(pathSegs('M10 10h5v-5l1,1zm1 1 2 2')).toEqual([['m', 10, 10], ['l', 15, 10], ['l', 15, 5], ['l', 16, 6], ['z'], ['m', 11, 11], ['l', 13, 13]])
    expect(pathSegs('M0 0Q5 5 10 0T20 0')).toEqual([['m', 0, 0], ['q', 5, 5, 10, 0], ['q', 15, -5, 20, 0]])
    expect(pathSegs('M0 0C1 2 3 4 5 5S9 9 10 5').at(-1)).toEqual(['c', 7, 6, 9, 9, 10, 5])
    const arc = pathSegs('M0 0A10 10 0 0110 10')           // 标志位可以连写
    expect(arc).toHaveLength(2)
    expect(arc[1].slice(-2)).toEqual([10, 10])
    expect(arc[1][1]).toBeCloseTo(5.523, 2)                    // 顺时针四分之一圆,圆心 (0,10)
    expect(() => pathSegs('M0 0X1 1')).toThrow('读不懂')
    expect(() => pathSegs('L1 1')).toThrow('读不懂')
  })
  it('tspan:换样式的接着写,给了坐标的另起一处', () => {
    const r = svgArt(wrap('<text x="100" y="20" text-anchor="middle" style="fill:var(--ink);font-size:16px">人<tspan style="fill:var(--cinnabar);font-weight:bold">遗</tspan>子</text>'))
    expect(r.draw.d).toBe('a1T100 20fcb1tfib0t')
    expect(r.draw.x).toBe('人\n遗\n子')
    expect(d('<text y="62" style="fill:var(--ink);font-size:16px"><tspan x="100">子</tspan><tspan x="142" y="70">丑</tspan></text>')).toBe('T100 62T142 70')
  })
  it('剪裁与底纹', () => {
    expect(d('<clipPath id="k"><path d="M0 0L9 0L9 9z"/></clipPath><g clip-path="url(#k)"><rect x="0" y="0" width="9" height="9" style="fill:var(--line)"/></g>')).toBe('Km0 0l9 0l9 9z;flR0 0 9 9}')
    const p = d('<defs><pattern id="p" x="0" y="0" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" style="fill:var(--ink)"/></pattern></defs><rect x="0" y="0" width="10" height="5" style="fill:url(#p)"/>')
    expect(p).toBe('Km0 0l10 0l10 5l0 5z;C2 2 1C7 2 1}')
  })
  it('不认识的一律报错,不静默丢', () => {
    for (const [s, m] of [['<image x="0"/>', '<image> 不支持'], ['<use href="#a"/>', '<use> 不支持'], ['<rect x="0" y="0" width="5" height="5" filter="url(#f)"/>', 'filter'],
      ['<rect x="0" y="0" width="5" height="5" style="fill:#c00"/>', '不在颜色表里'], ['<rect x="0" y="0" width="50%" height="5"/>', '不是数'], ['<g transform="skewX(3)"/>', '不支持'],
      ['<text x="1 2" y="0">字</text>', '不是数'], ['<text x="1" y="2" dominant-baseline="middle">字</text>', 'dominant-baseline'], ['<rect x="0" y="0" width="5" height="5"><animate/></rect>', '夹着别的东西']]) {
      expect(() => d(s), s).toThrow(m)
    }
    expect(() => svgArt('<svg viewBox="0 0 1 1"><g></svg>')).toThrow('不配对')
    expect(() => svgArt('<svg><g/></svg>')).toThrow('viewBox')
  })
  it('原图的小毛病照浏览器的样子画,并提醒', () => {
    const r = svgArt(wrap('<text x="1" y="2" text-anchor="middle" text-anchor="start" style="fill:var(--c);font-size:16px">字</text>,'))
    expect(r.draw.d).toBe('a1T1 2')
    expect(r.warns).toHaveLength(3)
    expect(() => parseSvg('<svg viewBox="0 0 1 1"><text x="1>字</text></svg>')).toThrow('不合法')
  })
  it('闸:字少一个、层不配对都过不了', () => {
    const svg = wrap(T)
    const { draw } = svgArt(svg)
    expect(checkDraw(draw, svg)).toBe('')
    expect(checkDraw({ ...draw, x: '提' }, svg)).toContain('对不上')
    expect(checkDraw({ ...draw, x: '题\n多' }, svg)).toContain('写字的指令')
    expect(checkDraw({ ...draw, d: draw.d + '{.5' }, svg)).toContain('没收完')
    expect(() => drawOps('X1 2')).toThrow('不对')
  })
  it('数写得短:省前导零、负号当分隔、两位小数', () => {
    expect(nums([0.5, -0.5, 10, -3, 1.005, -0.001])).toBe('.5-.5 10-3 1 0')
  })
})

describe('内容包的闸:白话的图', () => {
  const draw = svgArt(wrap(T)).draw
  const pack = (...blocks) => ({ chapters: { 3: { blocks } } })
  it('要么图解要么原图,张数与清单对得上', () => {
    const ok = pack({ t: 'p', x: '文' }, { t: 'fig', cap: '一', fig: {} }, { t: 'fig', cap: '二', draw })
    expect(checkFigBlocks('x', { figs: 2, figsDone: 1, figsDrawn: 1 }, ok)).toEqual([])
    expect(checkFigBlocks('x', { figs: 2, figsDone: 1 }, ok).join()).toContain('清单写 2/1/0')
    expect(checkFigBlocks('x', { figs: 1, figsDone: 0 }, pack({ t: 'fig', cap: '一' })).join()).toContain('只有图注')
    expect(checkFigBlocks('x', { figs: 1, figsDone: 0, figsDrawn: 1 }, pack({ t: 'fig', cap: '一', draw: { ...draw, d: 'T1 2T' } })).join()).toContain('参数个数')
  })
})
