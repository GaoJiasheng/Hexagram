import { describe, it, expect } from 'vitest'
import { baguaLevels, LIANGYI, SIXIANG, DIRECTION_ANGLE } from '../baguaTree.js'
import { TRIGRAM_ORDER, trigramById } from '../../data.js'

const list = TRIGRAM_ORDER.map((id) => trigramById[id])

describe('太极生八卦', () => {
  const levels = baguaLevels(list)
  it('先天次序:老阳生乾兑、少阴生离震、少阳生巽坎、老阴生艮坤', () => {
    expect(levels).toEqual([['太极'], ['阳', '阴'], ['老阳', '少阴', '少阳', '老阴'], ['乾', '兑', '离', '震', '巽', '坎', '艮', '坤']])
  })
  it('每一卦的初画、初二两画都与所挂的两仪、四象相合', () => {
    list.forEach((t, i) => {
      expect(levels[1][i >> 2]).toBe(LIANGYI[t.binary[0]])
      expect(levels[2][i >> 1]).toBe(SIXIANG[t.binary.slice(0, 2)])
    })
  })
})

describe('先天、后天圆图方位', () => {
  for (const key of ['directionXiantian', 'directionHoutian']) {
    it(`${key}:八卦各占一方`, () => {
      const a = list.map((t) => DIRECTION_ANGLE[t[key]])
      expect(a.every(Number.isFinite)).toBe(true)
      expect(new Set(a).size).toBe(8)
    })
  }
  it('先天两两相对的卦阴阳全反(乾坤、兑艮、离坎、震巽)', () => {
    for (const t of list) {
      const opp = list.find((x) => Math.abs(DIRECTION_ANGLE[x.directionXiantian] - DIRECTION_ANGLE[t.directionXiantian]) === 180)
      expect(opp.binary).toBe([...t.binary].map((b) => (b === '1' ? '0' : '1')).join(''))
    }
  })
  it('乾南在上、坤北在下;后天离南在上、坎北在下', () => {
    expect(DIRECTION_ANGLE[trigramById.qian.directionXiantian]).toBe(-90)
    expect(DIRECTION_ANGLE[trigramById.kun.directionXiantian]).toBe(90)
    expect(DIRECTION_ANGLE[trigramById.li.directionHoutian]).toBe(-90)
    expect(DIRECTION_ANGLE[trigramById.kan.directionHoutian]).toBe(90)
  })
})
