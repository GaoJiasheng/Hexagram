import { describe, expect, it } from 'vitest'
import { pairLines } from './linePairs.js'

describe('分行读的对句两栏', () => {
  const L = (s) => s.split(/(?<=[，。；！？])/)
  it('相邻两句行数、逐行字数一样 → 两句左右两栏', () => {
    expect(pairLines(L('道可道，非常道；名可名，非常名。'))).toEqual([{ pair: [[0, 1], [2, 3]] }])
    expect(pairLines(L('无名，天地之始；有名，万物之母。'))).toEqual([{ pair: [[0, 1], [2, 3]] }])
  })
  it('一句里相邻两行等长 → 两行并排,落单的照常单行;对不上的不配', () => {
    expect(pairLines(L('知者不言，言者不知。'))).toEqual([{ pair: [[0], [1]] }])
    expect(pairLines(L('故有无相生，难易相成，长短相形。'))).toEqual([{ line: 0 }, { pair: [[1], [2]] }])
    expect(pairLines(L('上善若水。水善利万物而不争，处众人之所恶，故几于道。'))).toEqual([{ line: 0 }, { line: 1 }, { line: 2 }, { line: 3 }])
  })
  it('一句超过四行不整句配', () => {
    const t = L('甲乙，丙丁，戊己，庚辛，壬癸；子丑，寅卯，辰巳，午未，申酉。')
    const b = pairLines(t)
    expect(b.every((x) => x.line != null || x.pair[0].length === 1)).toBe(true)
  })
})
