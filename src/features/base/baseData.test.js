import { describe, expect, it } from 'vitest'
import { baseBookEntries } from './baseData.js'
import { DIANGU_ENTRY_MIN, dianguEntryShown } from './baseSites.js'

describe('书目录页的典故入口下限', () => {
  const idx = {
    groups: {},
    books: {
      'dao/zhuangzi-neipian': { d: '/dao/zhuangzi-neipian/diangu', a: 1 },
      'fa/shenzi': { d: '/fa/shenzi/diangu', a: DIANGU_ENTRY_MIN - 1 },
      'ru/lunyu': { d: '/ru/lunyu/diangu', a: DIANGU_ENTRY_MIN },
    },
  }
  it(`不足 ${DIANGU_ENTRY_MIN} 条的书不给入口,够数的照给`, () => {
    expect(baseBookEntries(idx, 'dao', 'zhuangzi-neipian').diangu).toBeUndefined()
    expect(baseBookEntries(idx, 'fa', 'shenzi').diangu).toBeUndefined()
    expect(baseBookEntries(idx, 'ru', 'lunyu').diangu).toEqual({ href: '/ru/lunyu/diangu', n: DIANGU_ENTRY_MIN })
    expect(baseBookEntries(null, 'ru', 'lunyu')).toEqual({})
  })
  it('阈值是常量,判定只看条数', () => {
    expect(DIANGU_ENTRY_MIN).toBe(3)
    expect(dianguEntryShown(2)).toBe(false)
    expect(dianguEntryShown(3)).toBe(true)
  })
})
