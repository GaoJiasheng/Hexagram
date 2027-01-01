import { describe, it, expect } from 'vitest'
import { makeChecker } from '../../../../../scripts/lib/yijing-claims.mjs'
import { checkFigure, badDividers, badCompass } from '../../../../../scripts/lib/yijing-figs.mjs'
import { castLine, LINE_LABELS, makeSeededRng } from '../dayan.js'
import { allHexagrams } from '../../data.js'

const run = makeChecker(allHexagrams)
// 一卦的横条图:binary 自下而上
const gua = (binary, x = 0, extra = '') => [...binary].reverse().map((b, i) => (b === '1'
  ? `<rect x="${x}" y="${20 + i * 20}" width="80" height="8"/>`
  : `<rect x="${x}" y="${20 + i * 20}" width="34" height="8"/><rect x="${x + 46}" y="${20 + i * 20}" width="34" height="8"/>`)).join('') + extra
const svg = (s) => `<svg viewBox="0 0 400 400">${s}</svg>`
const ring = (order, gap = 1) => svg([...order].map((k, i) => `<text x="${200 + 120 * Math.sin((i * Math.PI) / 4) * gap}" y="${200 - 120 * Math.cos((i * Math.PI) / 4)}" text-anchor="middle">${k}</text>`).join(''))

describe('易经自查的几道闸', () => {
  it('文字:老阴生乾兑、否为坤上乾下,算得出来就拦', () => {
    expect(run('否为坤上乾下，泰为乾上坤下。', 't').length).toBeGreaterThan(0)
    expect(run('否为乾上坤下，泰为坤上乾下。', 't')).toEqual([])
  })
  it('图:标大畜画成夬,拦;画对了放行', () => {
    const t = '<text x="40" y="160" text-anchor="middle">大畜</text>'
    expect(checkFigure(svg(gua('111110') + t), allHexagrams, null)[0].ok).toBe(false)
    expect(checkFigure(svg(gua('111001') + t), allHexagrams, null)[0].ok).toBe(true)
  })
  it('图:上下卦分界线须在三、四爻之间', () => {
    const line = (y) => `<line x1="-20" y1="${y}" x2="100" y2="${y}" style="stroke:var(--line)"/>`
    expect(badDividers(svg(gua('111001') + line(54)))).toHaveLength(1)
    expect(badDividers(svg(gua('111001') + line(74)))).toEqual([])
  })
  it('图:八卦围成一圈,须合先天或后天方位;左右画反即拦', () => {
    expect(badCompass(ring('乾巽坎艮坤震离兑'))).toEqual([])
    expect(badCompass(ring('离坤兑乾坎艮震巽'))).toEqual([])
    expect(badCompass(ring('离坤兑乾坎艮震巽', -1))).toHaveLength(1)
    expect(badCompass(ring('乾兑离震坤艮坎巽'))).toHaveLength(1)
  })
  it('大衍:挂一之后右堆仍有可揲,每爻不出 6–9', () => {
    const rng = makeSeededRng(7)
    for (let i = 0; i < 3000; i++) {
      const { value, steps } = castLine(rng)
      expect([6, 7, 8, 9]).toContain(value)
      for (const s of steps) expect(s.right - s.gui).toBeGreaterThan(0)
    }
    expect(LINE_LABELS[6].startsWith('— —')).toBe(true)
  })
})
