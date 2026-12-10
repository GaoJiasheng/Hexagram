// 观数 walk / tiaohou 的闸(scripts/desk/mingli-extras.mjs)
import { describe, it, expect } from 'vitest'
import { deriveWalk, checkWalk, deriveTiaohou, checkTiaohou, monthZhi } from './mingli-extras.mjs'

const pack = { chapters: [{ no: 4, segs: [...Array(7).fill({ o: '' }), { o: '壬辰 壬寅 甲寅 庚午' }, { o: '同邑王姓造。观其支坐两寅，乘权当令，干透两壬，年支之辰土，乃水之库，一点庚金，休囚已极，其人后来如何。' }] }] }
const pillars = [{ ch: 4, seg: 7, at: 0, raw: '壬辰 壬寅 甲寅 庚午', pillars: ['壬辰', '壬寅', '甲寅', '庚午'], kind: 'case' }]
const cases = { cases: [{ id: '4-7', ch: 4, para: 7, commentPara: 8, title: '旺极宜顺', concept: '旺衰', why: '木已经旺到极处。', steps: [
  { focus: ['寅', '壬'], quote: '观其支坐两寅', say: '先数旺的一边' },
  { focus: ['辰'], quote: '年支之辰土，乃水之库', say: '再看年支辰土' },
  { focus: ['庚'], quote: '一点庚金，休囚已极', say: '那一个庚金孤立了' },
  { kind: 'record', quote: '其人后来如何' },
] }] }

describe('walk', () => {
  it('站内走读换成书桌落点,过闸', () => {
    const w = deriveWalk(cases, pack)
    expect(w[0]).toMatchObject({ ch: 4, seg: 7, id: '4-7' })
    expect(w[0].steps[0]).toEqual({ focus: ['寅', '壬'], quote: '观其支坐两寅', seg: 8, say: '先数旺的一边' })
    expect(w[0].steps[3]).toEqual({ quote: '其人后来如何', seg: 8, record: true })
    expect(checkWalk(w, pack, pillars)).toEqual([])
  })
  it('原话不是原文子串、次序颠倒、focus 不在盘上、人话带断语、命例段没有四柱,都报', () => {
    const w = deriveWalk(cases, pack)
    const bad = JSON.parse(JSON.stringify(w))
    bad[0].steps[0].quote = '观其支坐三寅'
    bad[0].steps[1].focus = ['亥']
    bad[0].steps[2].say = '此命大吉'
    const e = checkWalk(bad, pack, pillars)
    expect(e.some((x) => x.includes('不是第 8 段原文的子串'))).toBe(true)
    expect(e.some((x) => x.includes('focus「亥」不在四柱'))).toBe(true)
    expect(e.some((x) => x.includes('say 含断语用字'))).toBe(true)
    const swapped = JSON.parse(JSON.stringify(w))
    ;[swapped[0].steps[0], swapped[0].steps[1]] = [swapped[0].steps[1], swapped[0].steps[0]]
    expect(checkWalk(swapped, pack, pillars).some((x) => x.includes('次序'))).toBe(true)
    expect(checkWalk(w, pack, [])[0]).toMatch(/没有命例四柱/)
  })
})

describe('tiaohou', () => {
  it('月名 → 月支', () => { expect(monthZhi('正月')).toBe('寅'); expect(monthZhi('十二月')).toBe('丑'); expect(monthZhi('闰月')).toBe(null) })
  it('一格换成落点;不满 120 格、引文对不上都报', () => {
    const q = { chapters: [{ no: 2, segs: [{ o: '正月甲木' }, { o: '初春尚有余寒，得丙癸逢' }] }] }
    const t = deriveTiaohou({ cells: [{ gan: '甲', month: '正月', para: 0, yong: ['丙', '癸'], quote: '初春尚有余寒', quotePara: 1, gist: '取丙火温暖' }] })
    expect(t.cells[0]).toMatchObject({ gan: '甲', zhi: '寅', at: { book: 'qiongtong', ch: 2, seg: 1, k: '初春尚有余寒' }, sec: 0 })
    const e = checkTiaohou(t, { books: () => q })
    expect(e).toEqual(['tiaohou:1 格,应为 120'])
    t.cells[0].quote = t.cells[0].at.k = '初夏'
    expect(checkTiaohou(t, { books: () => q }).some((x) => x.includes('不是落点原文的子串'))).toBe(true)
  })
})
