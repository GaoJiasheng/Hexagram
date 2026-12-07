import { describe, it, expect } from 'vitest'
import { deskYanyi, deskYanyiPara } from './desk-wording.mjs'

describe('desk-wording · 延伸进书桌的改口', () => {
  it('指向站内争鸣的句子去掉,别的句子原样', () => {
    const t = '二说各有其脉络，不必分高下。本站佛组《坛经》及「顿与渐」一辩可以参看。'
    expect(deskYanyiPara(t)).toBe('二说各有其脉络，不必分高下。')
    expect(deskYanyiPara('转而自设一辩，末以竖刁类推。')).toBe('转而自设一辩，末以竖刁类推。')
    expect(deskYanyiPara('与《坐忘论》合看。')).toBe('与《坐忘论》合看。')
  })
  it('整段只剩空的去掉', () => {
    expect(deskYanyi(['甲。', '「顿与渐」一辩可以参看。'])).toEqual(['甲。'])
  })
})
