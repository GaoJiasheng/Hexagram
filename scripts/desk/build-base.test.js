// 组包构建里的两个机算派生(scripts/desk/build-base.mjs):命例四柱 / 章首前置条
import { describe, it, expect } from 'vitest'
import { derivePillars, deriveNeeds, depths } from './build-base.mjs'

const book = (...segs) => ({ chapters: [{ no: 1, segs: segs.map((o) => ({ o })) }] })

describe('derivePillars', () => {
  it('命例:有「命」字样 / 单独成行 / 带大运;泛举:连着的甲子、长串里的四个', () => {
    const p = derivePillars(book(
      '此命庚子 辛巳 甲午 己巳，身弱。',
      '辛卯 丁酉 庚午 丙子',
      '丙申 乙未 甲午 癸巳 壬辰 辛卯',                                // 上一段是命例,下一段是大运
      '六十甲子:甲子乙丑丙寅丁卯,戊辰己巳庚午辛未。',
      '如丙寅、戊寅、丁酉、壬申、癸卯、己酉，皆长生日主。',
      '辛卯 丁酉 庚午 丙子 丙申 乙未 甲午 癸巳 壬辰',                 // 同段紧跟大运
    ))
    const k = p.map((x) => `${x.seg}:${x.kind}${x.dayun ? '+运' + x.dayun.length : ''}`)
    expect(k).toEqual(['0:case', '1:case+运6', '3:generic', '3:generic', '4:generic', '5:case+运5'])
    expect(p[1].dayunSeg).toBe(2)
  })
  it('不合法的干支不算(阴阳不配)', () => {
    expect(derivePillars(book('此命甲丑 乙丑 丙寅 丁卯'))).toEqual([])
  })
})

describe('deriveNeeds / depths', () => {
  const C = {
    shishen: { name: '十神' },
    rizhu: { name: '日主', needs: ['shishen'] },
    shangguan: { name: '伤官', aliases: ['伤'], needs: ['rizhu', 'shishen'] },
    yue: { name: '月令' },
  }
  it('深度:无前置 0,否则 1 + 前置里最深者', () => {
    expect(depths(C)).toEqual({ shishen: 0, rizhu: 1, shangguan: 2, yue: 0 })
  })
  it('章内出现的概念按深度从浅到深、同深度出现多的在前;单字别称不匹配;至多 6 个', () => {
    const b = { chapters: [{ no: 3, segs: [{ o: '伤官见官，月令月令，日主弱，伤' }, { o: '十神' }] }, { no: 4, segs: [{ o: '无' }] }] }
    expect(deriveNeeds(b, C)).toEqual({ 3: ['yue', 'shishen', 'rizhu', 'shangguan'], 4: [] })
    expect(deriveNeeds(b, C, 2)[3]).toEqual(['yue', 'shishen'])
  })
})
