import { describe, it, expect } from 'vitest'
import { packChapters } from './pack-chapters.mjs'

describe('相邻的章合成小包', () => {
  const entries = [['10', { t: 'j' }], ['2', { t: 'b' }], ['1', { t: 'a' }], ['2-10', { t: 'd' }], ['2-9', { t: 'c' }]]
  it('按章序排,一章不丢、内容不变', () => {
    const packs = packChapters(entries, 1e6)
    expect(packs).toHaveLength(1)
    expect(packs[0].keys).toEqual(['1', '2', '2-9', '2-10', '10'])
    expect(JSON.parse(packs[0].json)).toEqual(Object.fromEntries(entries))
  })
  it('到了上限就另起一包,超大的一章自成一包', () => {
    const packs = packChapters([['1', 'a'], ['2', 'x'.repeat(50)], ['3', 'b'], ['4', 'c']], 20)
    expect(packs.map((p) => p.keys)).toEqual([['1'], ['2'], ['3', '4']])
  })
  it('内容不变名字不变,变了就换名', () => {
    const h = (v) => packChapters([['1', v]])[0].hash
    expect(h('a')).toBe(h('a'))
    expect(h('a')).not.toBe(h('b'))
  })
})
