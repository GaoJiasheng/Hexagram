// 组包的机算小表(scripts/desk/base-tables.mjs):最长匹配、占辞、药方、隐语的取法与闸
import { describe, it, expect } from 'vitest'
import { scanWords, conceptIndex, zhanciTable, yinyuTable, yaofangTable, checkTables } from './base-tables.mjs'

const getter = (books) => (id) => books[id] || null
const ch = (no, segs, extra = {}) => ({ no, title: extra.title || `第${no}`, ...extra, segs: segs.map((s) => (typeof s === 'string' ? { o: s } : s)) })

describe('scanWords', () => {
  it('长的优先、不重叠、跳过遮住的区间', () => {
    expect(scanWords('贞吉，悔亡，无不利', ['贞', '吉', '贞吉', '悔亡', '悔', '不利', '无不利']).map((h) => h.w)).toEqual(['贞吉', '悔亡', '无不利'])
    expect(scanWords('于桂枝汤方内，加桂枝二两', ['桂枝'], [[1, 4]]).map((h) => h.i)).toEqual([8])
  })
  it('conceptIndex:名字优先于别称', () => {
    const m = conceptIndex({ a: { name: '吉凶悔吝', aliases: ['吉', '贞'] }, b: { name: '贞', aliases: [] } })
    expect(m.get('吉')).toBe('a')
    expect(m.get('贞')).toBe('b')
  })
})

describe('zhanciTable', () => {
  const books = getter({ yijing: { chapters: [ch(1, [{ o: '乾：元亨。利贞。', label: '卦辞' }, { o: '潜龙勿用。', label: '初九', line: 1 }, { o: '象曰：潜龙勿用。', label: '象', line: 1 }, { o: '或跃在渊，无咎。', label: '九四', line: 4 }], { title: '乾为天' })] } })
  it('卦辞 / 爻辞分列,小象不算;对得上卡的带 concept,没有卡的照列', () => {
    const notes = []
    const t = zhanciTable(books, { y: { name: '元亨利贞', aliases: ['元亨', '利贞'] }, j: { name: '咎与厉', aliases: ['无咎'] } }, notes)
    const p = t.parts[0]
    const row = (w) => p.rows.find((r) => r.title === w)
    expect(row('元亨').concept).toBe('y')
    expect(p.cells[`${row('无咎').key}|yao`].items[0]).toEqual({ at: { book: 'yijing', ch: 1, seg: 3, k: '无咎' }, note: '乾为天 · 九四' })
    expect(p.cells[`${row('勿用').key}|yao`].n).toBe(1)        // 小象里的「勿用」不算
    expect(row('勿用').concept).toBeUndefined()
    expect(notes.join()).toContain('勿用')
    expect(checkTables([t], { books, concepts: { y: {}, j: {} } })).toEqual([])
  })
})

describe('yinyuTable', () => {
  const books = getter({
    cantongqi: { chapters: [ch(1, ['青龙与白虎，龙虎相拘。'])] },
    wuzhenpian: { chapters: [ch(1, ['调和铅汞要成丹', '气'])] },
  })
  it('两字以上的名字与别称按字面查;单字的取卡上落点并标 from', () => {
    const C = {
      longhu: { name: '龙虎', aliases: ['青龙', '白虎'], tier: 'basic' },
      qiangong: { name: '铅汞', tier: 'basic' },
      qi: { name: '气', tier: 'basic', cites: [{ at: { book: 'wuzhenpian', ch: 1, seg: 1 } }] },
    }
    const t = yinyuTable(books, C, [])
    const p = t.parts[0]
    expect(p.cols.map((c) => c.key)).toEqual(['cantongqi', 'wuzhenpian'])
    expect(p.cells['longhu|cantongqi'].n).toBe(3)
    expect(p.rows.find((r) => r.key === 'qi').from).toBe('card')
    expect(checkTables([t], { books, concepts: C })).toEqual([])
  })
})

describe('yaofangTable', () => {
  const books = getter({
    shanghanlun: { chapters: [ch(1, ['太阳中风，桂枝汤主之。', '桂枝汤方', '桂枝三两（去皮）　芍药三两　甘草二两（炙）', '上三味，以水七升。', '于桂枝汤方内，加芍药三两。'])] },
    bencaojing: { chapters: [ch(1, ['甘草　味甘平。'], { title: '草部上品' })] },
  })
  it('方:定义段在前、条文各处;药:药味段里切名、方名里的字不算;本草同名挂上', () => {
    const t = yaofangTable(books, {}, [])
    const [fang, yao] = t.parts
    const gz = fang.rows.find((r) => r.title === '桂枝汤')
    expect(fang.cells[`${gz.key}|shanghanlun`].items.map((i) => i.at.seg)).toEqual([1, 0, 4])
    expect(yao.rows.map((r) => r.title).sort()).toEqual(['甘草', '芍药', '桂枝'].sort())
    const gc = yao.rows.find((r) => r.title === '甘草')
    expect(yao.cells[`${gc.key}|bencaojing`]).toMatchObject({ t: '草上', n: 1 })
    expect(yao.cells[`${yao.rows.find((r) => r.title === '桂枝').key}|shanghanlun`].n).toBe(1)
    expect(t.warn).toContain('非医疗建议')
    expect(checkTables([t], { books })).toEqual([])
  })
})

describe('checkTables', () => {
  const books = getter({ x: { chapters: [ch(1, ['甲乙丙'])] } })
  const base = (cell) => [{ key: 't', title: '表', parts: [{ key: 'p', title: '块', cols: [{ key: 'c', title: '列' }], rows: [{ key: 'r', title: '行' }], cells: { 'r|c': cell } }] }]
  it('k 不在原文、指不到行列、不认识的键都报', () => {
    expect(checkTables(base({ n: 1, items: [{ at: { book: 'x', ch: 1, seg: 0, k: '丁' } }] }), { books }).join()).toContain('不是')
    expect(checkTables([{ ...base({ n: 1, items: [{ at: { book: 'x', ch: 1, seg: 0 } }] })[0], extra: 1 }], { books }).join()).toContain('不认识的键')
    expect(checkTables(base({ n: 1, items: [{ at: { book: 'x', ch: 1, seg: 0, k: '乙' } }] }), { books })).toEqual([])
  })
  it('我方文字过词表', () => {
    const t = base({ n: 1, items: [{ at: { book: 'x', ch: 1 } }] })
    t[0].parts[0].note = '此方可治'
    expect(checkTables(t, { books, words: ['可治'] }).join()).toContain('可治')
  })
})
