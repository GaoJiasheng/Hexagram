import { describe, it, expect } from 'vitest'
import { validateErrata } from '../../../../scripts/lib/check-errata.mjs'
import errata from '../../../data/errata.json'

const ok = { id: '2027-01-01-a', date: '2027-01-01', group: 'yijing', kind: '图', where: '某页', href: '/hexagrams', by: '自查', fixes: [{ was: '甲', now: '乙', why: '丙' }] }
const run = (...items) => validateErrata({ items }, new Set(['yijing']), '2027-01-02')

describe('勘误数据闸', () => {
  it('站内现有的全部合格', () => {
    expect(validateErrata(errata, new Set(errata.items.map((e) => e.group)), '2099-01-01')).toEqual([])
  })
  it('写全的一条通过', () => expect(run(ok)).toEqual([]))
  it('次序倒了、日期在将来、id 重复,都拦', () => {
    expect(run({ ...ok, date: '2026-12-01' }, { ...ok, id: 'b' }).join()).toContain('新的要排在前面')
    expect(run({ ...ok, date: '2027-02-01' }).join()).toContain('晚于今天')
    expect(run(ok, ok).join()).toContain('id 重复')
  })
  it('缺依据、原作与改为相同,都拦', () => {
    expect(run({ ...ok, fixes: [{ was: '甲', now: '乙' }] }).join()).toContain('写全')
    expect(run({ ...ok, fixes: [{ was: '甲', now: '甲', why: '丙' }] }).join()).toContain('一样')
  })
  it('勘误人:只在读者来信上,1–20 字,不像号码', () => {
    const r = { ...ok, by: '读者来信' }
    expect(run({ ...r, finder: '某君' })).toEqual([])
    expect(run({ ...ok, finder: '某君' }).join()).toContain('只用在')
    expect(run({ ...r, finder: ' ' }).join()).toContain('1–20 字')
    expect(run({ ...r, finder: '13800138000' }).join()).toContain('像是号码')
    expect(run({ ...r, finder: 'a@b.c' }).join()).toContain('邮箱')
  })
  it('不登读者邮箱', () => expect(run({ ...ok, note: 'someone@example.com 来信' }).join()).toContain('不登读者'))
})
