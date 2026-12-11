// 观数第 4 批:进阶书各自的形(scripts/desk/mingli-xing.mjs)——五行大义配属、李虚中甲子目录、渊海藏遁歌卡
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { derivePeishu, deriveJiaziIndex, deriveGejueCard, parseCangdun, checkXing } from './mingli-xing.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const pack = (...chs) => ({ chapters: chs.map(([no, title, segs]) => ({ no, title, segs: segs.map((o) => ({ o })) })) })
/** 站内原文(核心包逐段照搬站内 paragraphs,段下标一致)。 */
const site = (slug) => {
  const b = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/mingli/classics/${slug}.json`), 'utf8'))
  return { chapters: b.chapters.map((c) => ({ no: c.no, title: c.title, segs: c.paragraphs.map((p) => ({ o: typeof p === 'string' ? p : p.original })) })) }
}

describe('渊海子平 · 地支藏遁歌', () => {
  const text = '子宫癸水在其中，丑癸辛金己土同；寅宫甲木兼丙戊，卯宫乙木独相逢。辰藏乙戊三分癸，巳中庚金丙戊丛；午宫丁火并己土，未宫乙己丁共宗。申位庚金壬水戊，酉宫辛金独丰隆；戌宫辛金及丁戊，亥藏壬甲是真踪。'
  it('拆成十二句,各认出地支与天干(与站内 gejue.js 同口径)', () => {
    const ls = parseCangdun(text)
    expect(ls.map((l) => l.zhi).join('')).toBe('子丑寅卯辰巳午未申酉戌亥')
    expect(ls[1]).toEqual({ zhi: '丑', gans: ['癸', '辛', '己'], k: '丑癸辛金己土同' })
  })
  it('歌诀与藏干表互校:对得上过闸;改错一字闸拦', () => {
    const p = pack([1, '一', ['x']], [2, '二', ['x']], [3, '又地支藏遁歌', [text]])
    expect(checkXing(deriveGejueCard(p), p, 'yuanhai')).toEqual([])
    const bad = pack([1, '一', ['x']], [2, '二', ['x']], [3, '又地支藏遁歌', [text.replace('亥藏壬甲', '亥藏壬乙')]])
    expect(checkXing(deriveGejueCard(bad), bad, 'yuanhai').join()).toMatch(/亥.*对不上/)
  })
  it('站内原文第三章就是这首歌,十二句全过', () => {
    const p = site('yuanhai')
    const x = deriveGejueCard(p)
    expect(x.lines).toHaveLength(12)
    expect(checkXing(x, p, 'yuanhai')).toEqual([])
  })
})

describe('李虚中命书 · 卷上六十甲子', () => {
  it('六十条齐、照甲子之序、k 是那一条的头一句', () => {
    const p = site('lixuzhong')
    const x = deriveJiaziIndex(p)
    expect(Object.keys(x.items)).toHaveLength(60)
    expect(x.items['甲子']).toEqual({ seg: 0, k: '甲子天官蔵' })
    expect(x.items['癸亥'].k.startsWith('癸亥')).toBe(true)
    expect(checkXing(x, p, 'lixuzhong')).toEqual([])
  })
  it('缺一条闸拦', () => {
    const p = site('lixuzhong')
    const x = deriveJiaziIndex(p)
    delete x.items['乙丑']
    expect(checkXing(x, p, 'lixuzhong').join()).toMatch(/59 条/)
  })
})

describe('五行大义 · 五行配属', () => {
  it('每格挂原文、k 含那一格的字与五行字;五常并陈两说', () => {
    const p = site('wuxingdayi')
    const notes = []
    const x = derivePeishu(p, notes)
    expect(notes).toEqual([])
    expect(checkXing(x, p, 'wuxingdayi')).toEqual([])
    expect(x.cells['yin|火'].v).toBe('徴')                      // 字照原书
    expect(x.cells['chang|土'].alt).toMatchObject({ v: '智' })   // 郑玄以土为智
    expect(Object.keys(x.cells)).toHaveLength(x.rows.length * 5)
  })
  it('k 里没有这一格的五行字(配属不是原书明说的)闸拦', () => {
    const p = site('wuxingdayi')
    const x = derivePeishu(p)
    x.cells['zang|木'] = { v: '肝', at: { ...x.cells['zang|木'].at, k: '肝' } }
    expect(checkXing(x, p, 'wuxingdayi').join()).toMatch(/没有「木」字/)
  })
})
