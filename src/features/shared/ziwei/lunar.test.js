import { describe, it, expect } from 'vitest'
import { solarToZiweiInput, hourToZhi } from './lunar.js'
import { anxing } from './anxing.js'

describe('公历 → 农历输入', () => {
  it('钟点到时辰', () => {
    expect([0, 1, 2, 11, 12, 22, 23].map(hourToZhi)).toEqual(['子', '丑', '丑', '午', '午', '亥', '子'])
  })
  it('以正月初一换年(1984-02-02 是甲子年正月初一)', async () => {
    const x = await solarToZiweiInput({ year: 1984, month: 2, day: 2, hour: 0 })
    expect(x).toMatchObject({ yearGan: '甲', yearZhi: '子', month: 1, leap: false, day: 1, hour: '子' })
    expect(anxing({ ...x, gender: '男' }).ziwei).toBe('酉')   // 书中之例:正月初一火局在酉
    const before = await solarToZiweiInput({ year: 1984, month: 2, day: 1, hour: 12 })
    expect(before.yearGan + before.yearZhi).toBe('癸亥')
  })
  it('闰月如实标出(2023-04-01 为闰二月十一)', async () => {
    const x = await solarToZiweiInput({ year: 2023, month: 4, day: 1, hour: 10 })
    expect(x).toMatchObject({ month: 2, leap: true, day: 11, hour: '巳' })
    expect(anxing({ ...x, gender: '女' }).month).toBe(3)
  })
  it('23 点后:默认算次日,可改算当天', async () => {
    const t = { year: 2024, month: 2, day: 9, hour: 23 }
    expect(await solarToZiweiInput(t)).toMatchObject({ yearGan: '甲', yearZhi: '辰', month: 1, day: 1, hour: '子' })
    expect(await solarToZiweiInput(t, { lateZiNextDay: false })).toMatchObject({ yearGan: '癸', yearZhi: '卯', month: 12, day: 30, hour: '子' })
  })
})
