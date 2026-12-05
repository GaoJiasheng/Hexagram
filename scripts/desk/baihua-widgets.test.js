import { describe, it, expect } from 'vitest'
import { deskWidget, rewriteCaption, CAP_REWRITES, jieqiRows, DESK_WIDGETS } from './baihua-widgets.mjs'

describe('书桌白话交互件', () => {
  it('合法参数落地成 widget 块,参数原样带上', () => {
    const r = deskWidget({ type: 'widget', kind: 'sizhu', props: { pillars: ['甲子', '丙寅', '戊辰', '庚午'], focus: ['甲'] }, caption: '点任一个字看它的十神。' })
    expect(r.block).toEqual({ t: 'widget', kind: 'sizhu', p: { pillars: ['甲子', '丙寅', '戊辰', '庚午'], focus: ['甲'] }, cap: '点任一个字看它的十神。' })
  })

  it('参数不合、或书桌没有的件:丢弃并说明原因', () => {
    expect(deskWidget({ type: 'widget', kind: 'sizhu', props: { pillars: ['甲丑', '丙寅', '戊辰', '庚午'] } }).drop).toBe('参数不合')
    expect(deskWidget({ type: 'widget', kind: 'moon', props: {} }).drop).toBe('书桌无此件')
    expect(DESK_WIDGETS).toHaveLength(9)
  })

  it('图注只改网页操作说明那一句,别的字不动', () => {
    const used = new Set()
    const cap = '拖动时间轴：月柱只在「节」交的那一刻跳，跟农历初一无关。'
    expect(rewriteCaption(cap, used)).toBe('顺着时间表一行行看：月柱只在「节」交的那一刻跳，跟农历初一无关。')
    expect(used.has(0)).toBe(true)
    expect(rewriteCaption('点任一行，看它生谁。')).toBe('点任一行，看它生谁。')
    for (const [, to] of CAP_REWRITES) expect(to).not.toMatch(/拖|悬停|鼠标|转一转|拨动/)
  })

  it('节气年轮:按年份补出交节时刻与前后年柱、月柱', () => {
    const { start, rows } = jieqiRows(2026)
    expect(start).toEqual({ y: '乙巳', m: '戊子' })
    const lichun = rows.find((r) => r.kind === 'lichun')
    expect(lichun).toMatchObject({ at: '2026-02-04 04:02', y: '丙午', m: '庚寅' })
    expect(rows.find((r) => r.kind === 'chunjie').at).toBe('2026-02-17 00:00')
    expect(rows.map((r) => r.at)).toEqual([...rows.map((r) => r.at)].sort())
    expect(rows.at(-1)).toMatchObject({ name: '立春', y: '丁未', m: '壬寅' })
    const b = deskWidget({ type: 'widget', kind: 'jieqi', props: { year: 2026 } }).block
    expect(b.p.rows).toHaveLength(16)
  })

  it('矩阵格里的站内链接换成书桌本书的章', () => {
    const props = { rows: ['甲'], cols: ['乙'], cells: { '甲|乙': { text: 'x', note: 'n', href: '/mingli/zhenquan/36' } }, linkLabel: '读那一篇' }
    const r = deskWidget({ type: 'widget', kind: 'matrix', props }, { chapterOf: (c, s, ch) => (s === 'zhenquan' && ch === 36 ? { no: 36, title: '论印绶' } : null) })
    expect(r.block.p.cells['甲|乙']).toEqual({ text: 'x', note: 'n', seeNo: 36, see: '论印绶' })
    expect(r.block.p.linkLabel).toBeUndefined()
    expect(props.cells['甲|乙'].href).toBe('/mingli/zhenquan/36')    // 不改站内数据
  })
})
