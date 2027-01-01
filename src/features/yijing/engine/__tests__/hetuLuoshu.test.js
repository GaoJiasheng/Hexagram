import { describe, it, expect } from 'vitest'
import { HETU_PAIRS, hetuDots, LUOSHU_GRID, luoshuLines, cellDots } from '../hetuLuoshu.js'
import { XIAOXI_SEQUENCE, xiaoxiAngle } from '../xiaoxi.js'

const C = 120
const mid = (dots) => [0, 1].map((k) => dots.reduce((s, d) => s + d[k], 0) / dots.length)
const dist = (dots) => Math.hypot(...mid(dots).map((v) => v - C))

describe('河图', () => {
  const all = hetuDots()
  const of = (n) => all.find((x) => x.n === n)
  it('一至十各有其数的点,奇白偶黑,天地之数五十五', () => {
    expect(all.map((x) => x.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    for (const x of all) { expect(x.dots).toHaveLength(x.n); expect(x.yang).toBe(x.n % 2 === 1) }
    expect(all.reduce((s, x) => s + x.dots.length, 0)).toBe(55)
  })
  it('上南下北、左东右西:一六在下、二七在上、三八在左、四九在右', () => {
    for (const n of [1, 6]) expect(mid(of(n).dots)[1]).toBeGreaterThan(C)
    for (const n of [2, 7]) expect(mid(of(n).dots)[1]).toBeLessThan(C)
    for (const n of [3, 8]) expect(mid(of(n).dots)[0]).toBeLessThan(C)
    for (const n of [4, 9]) expect(mid(of(n).dots)[0]).toBeGreaterThan(C)
  })
  it('生数在内、成数在外,相差五', () => {
    for (const p of HETU_PAIRS) {
      expect(p.outer - p.inner).toBe(5)
      if (p.side !== '中') expect(dist(of(p.outer).dots)).toBeGreaterThan(dist(of(p.inner).dots))
    }
  })
  it('点不相叠、不出框', () => {
    const d = all.flatMap((x) => x.dots)
    for (const [x, y] of d) { expect(Math.min(x, y)).toBeGreaterThan(5); expect(Math.max(x, y)).toBeLessThan(235) }
    d.forEach((a, i) => d.slice(i + 1).forEach((b) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(10.5)))
  })
})

describe('洛书', () => {
  it('戴九履一、左三右七,各线和十五', () => {
    expect([LUOSHU_GRID[0][1], LUOSHU_GRID[2][1], LUOSHU_GRID[1][0], LUOSHU_GRID[1][2], LUOSHU_GRID[1][1]]).toEqual([9, 1, 3, 7, 5])
    for (let n = 1; n <= 9; n++) for (const l of luoshuLines(n)) expect(l.nums.reduce((a, b) => a + b, 0)).toBe(15)
  })
  it('四正两条线、四隅三条、中五四条', () => {
    expect([1, 3, 7, 9].map((n) => luoshuLines(n).length)).toEqual([2, 2, 2, 2])
    expect([2, 4, 6, 8].map((n) => luoshuLines(n).length)).toEqual([3, 3, 3, 3])
    expect(luoshuLines(5)).toHaveLength(4)
  })
  it('点不出格', () => {
    for (let n = 1; n <= 9; n++) { const d = cellDots(n); expect(d).toHaveLength(n); for (const [x, y] of d) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(20) }
  })
})

describe('十二消息卦环', () => {
  it('子下午上、卯左酉右(北南东西),顺时针行', () => {
    const at = (z) => xiaoxiAngle(XIAOXI_SEQUENCE.findIndex((x) => x.zhi === z))
    expect([at('午'), at('酉'), at('子'), at('卯')]).toEqual([0, 90, 180, 270])
  })
})
