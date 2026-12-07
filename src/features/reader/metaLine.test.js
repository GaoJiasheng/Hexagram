import { describe, expect, it } from 'vitest'
import { metaLine } from './metaLine.js'

describe('metaLine 页头「别名 · 时代 · 撰人」去重', () => {
  it('撰人已在时代里(金刚经 / 心经)', () => {
    expect(metaLine('金刚般若波罗蜜经', '姚秦·鸠摩罗什译', '鸠摩罗什译')).toBe('金刚般若波罗蜜经 · 姚秦·鸠摩罗什译')
    expect(metaLine('', '唐·玄奘译', '玄奘译')).toBe('唐·玄奘译')
  })
  it('时代已在撰人里(坐忘论 / 天隐子)', () => {
    expect(metaLine('', '唐', '唐·司马承祯撰')).toBe('唐·司马承祯撰')
    expect(metaLine('', '唐', '旧题唐·司马承祯撰')).toBe('旧题唐·司马承祯撰')
  })
  it('字面碰巧相含的不动', () => {
    expect(metaLine('', '明', '洪应明')).toBe('明 · 洪应明')
    expect(metaLine('老子 · 五千言', '先秦', '老子（李耳）')).toBe('老子 · 五千言 · 先秦 · 老子（李耳）')
  })
})
