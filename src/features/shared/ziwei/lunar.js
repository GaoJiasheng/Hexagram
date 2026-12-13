// 公历 → 安星所需的农历输入。lunar-javascript 只在本模块内懒加载,引擎(anxing.js)不依赖它。
//
// 年以农历正月初一换年(不是立春):lunar.getYearGan/Zhi 即按正月初一。
// 子时跨日:夜里 23 点后出生,日算当天还是次日,体系内部本无定说——由调用方传 lateZiNextDay,不替用户拍板。

import { ZHI } from './anxing.js'

let _lib = null
async function lib() {
  if (!_lib) _lib = await import('lunar-javascript')
  return _lib
}

/** 钟点(0–23)→ 时辰地支:23–0 点子,1–2 点丑 … */
export const hourToZhi = (h) => ZHI[Math.floor((h + 1) / 2) % 12]

/**
 * @param {{year:number, month:number, day:number, hour:number, minute?:number}} t 公历钟表时间
 * @param {{lateZiNextDay?:boolean}} [opts] 23 点后是否算次日(默认算次日)
 * @returns {Promise<{yearGan, yearZhi, month, leap, day, hour, text}>}
 */
export async function solarToZiweiInput(t, opts = {}) {
  const { Solar } = await lib()
  let solar = Solar.fromYmdHms(t.year, t.month, t.day, t.hour, t.minute ?? 0, 0)
  const nextDay = t.hour === 23 && opts.lateZiNextDay !== false
  if (nextDay) solar = solar.next(1)
  const lunar = solar.getLunar()
  const m = lunar.getMonth()
  const hour = hourToZhi(t.hour)
  return {
    yearGan: lunar.getYearGan(),
    yearZhi: lunar.getYearZhi(),
    month: Math.abs(m),
    leap: m < 0,
    day: lunar.getDay(),
    hour,
    text: `农历${lunar.getYearInGanZhi()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()} ${hour}时${nextDay ? '(23 点后按次日)' : ''}`,
  }
}
