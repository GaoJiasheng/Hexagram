// 观数第 3 批:本章图 / 段尾图(scripts/desk/mingli-figs.mjs)与背诵只收韵语(scripts/desk/mingli-recite.mjs)
import { describe, it, expect } from 'vitest'
import { deriveFigs, checkFigs, segFig, bareTitle, KITS } from './mingli-figs.mjs'
import { isRhymedVerse, reciteOk, applyMingliRecite, checkMingliRecite } from './mingli-recite.mjs'

const pack = (...chs) => ({ chapters: chs.map(([no, title, segs]) => ({ no, title, segs: segs.map((o) => ({ o })) })) })

describe('章首「本章图」:只看章题', () => {
  it('章题去卷次、序号', () => {
    expect(bareTitle('卷二 · 论三刑')).toBe('论三刑')
    expect(bareTitle('十五、月令')).toBe('月令')
    expect(bareTitle('第十一论刑')).toBe('论刑')
    expect(bareTitle('二者论生死所')).toBe('论生死所')
  })
  it('长生 / 三刑 / 十神 / 纳音 / 人元司事各挂各的件与初始状态;不相干的章不挂', () => {
    const f = deriveFigs(pack([1, '论阴阳生死', ['阳生阴死。']], [2, '卷二 · 论三刑', ['刑者。']], [3, '论伤官', ['伤官。']],
      [4, '卷一 · 总论纳音', ['纳音。']], [5, '论人元司事', ['人元。']], [6, '论性情', ['性情。']]))
    const by = (ch) => f.filter((x) => x.ch === ch && x.seg == null)
    expect(by(1)).toEqual([{ ch: 1, kit: 'changsheng', s: { compare: true }, why: '十二长生 · 两说', k: '阴阳生死' }])
    expect(by(2)[0]).toMatchObject({ kit: 'zhi', s: { show: ['xing'] } })
    expect(by(3)[0]).toMatchObject({ kit: 'shishen', lit: ['伤官'] })
    expect(by(4)[0].kit).toBe('jiazi')
    expect(by(5)[0]).toMatchObject({ kit: 'canggan', s: { siling: true } })
    expect(by(6)).toEqual([])
    expect(checkFigs(f, pack([1, '论阴阳生死', ['阳生阴死。']], [2, '卷二 · 论三刑', ['刑者。']], [3, '论伤官', ['伤官。']],
      [4, '卷一 · 总论纳音', ['纳音。']], [5, '论人元司事', ['人元。']], [6, '论性情', ['性情。']]))).toEqual([])
  })
})

describe('段尾图:这一段本身是表 / 口诀', () => {
  it('藏遁歌 → 藏干柱,亮所举各支', () => {
    const f = segFig('子宫癸水在其中，丑癸辛金己土同；寅宫甲木兼丙戊，卯宫乙木独相逢。辰藏乙戊三分癸，巳中庚金丙戊丛。')
    expect(f).toMatchObject({ kit: 'canggan', k: '子宫癸' })
    expect(f.lit).toEqual(['子', '寅', '卯', '辰', '巳'])
  })
  it('三刑口诀短句可挂;长段里顺带一句的、命例段的不挂;对不上规则的不挂', () => {
    expect(segFig('卯刑子位子刑卯，癸乙相刑贵。')).toMatchObject({ kit: 'zhi', s: { show: ['xing'], among: ['卯', '子'] } })
    expect(segFig('假如【乙丑，乙亥，壬申，乙巳】：又忌寅刑巳、巳刑申、申刑寅。')).toBeNull()
    expect(segFig('子刑午，丑刑寅，寅刑卯。')).toBeNull()       // 都不是三刑
  })
  it('三合只当索引的神煞表不挂;讲局本身的挂', () => {
    expect(segFig('有月煞：寅午戌月丑，亥卯未月戌，申子辰月未，巳酉丑月辰。')).toBeNull()
    expect(segFig('地支有三位相合而成局者，亥卯未木局，寅午戌火局，巳酉丑金局，申子辰水局。')).toMatchObject({ kit: 'zhi', s: { show: ['sanhe'] }, k: '亥卯未' })
  })
  it('十神对照照规则核过才挂', () => {
    expect(segFig('甲见庚为七杀，甲见辛为正官，甲见戊为偏财，甲见己为正财。')).toMatchObject({ kit: 'shishen', s: { day: '甲' } })
    expect(segFig('甲见庚为正官，甲见辛为七杀，甲见戊为正财。')).toBeNull()
  })
})

describe('checkFigs', () => {
  const P = pack([1, '论三刑', ['寅刑巳，巳刑申，申刑寅。', '无。']])
  it('件名、参数、lit、落点、依据、why 断语都核', () => {
    expect(checkFigs([{ ch: 1, kit: 'zhi', s: { show: ['xing'] }, why: '三刑', k: '三刑' }], P)).toEqual([])
    const e = checkFigs([
      { ch: 1, kit: 'pan', why: '盘', k: '三刑' },
      { ch: 1, kit: 'zhi', s: { show: ['xx'] }, why: '三刑', k: '三刑' },
      { ch: 1, seg: 1, kit: 'zhi', lit: ['甲'], why: '三刑', k: '寅刑巳' },
      { ch: 9, kit: 'wuxing', why: '五行', k: '五行' },
      { ch: 1, kit: 'wuxing', why: '主贵之象', k: '三刑' },
    ], P)
    expect(e.join('\n')).toMatch(/件「pan」不认识/)
    expect(e.join('\n')).toMatch(/show 的值/)
    expect(e.join('\n')).toMatch(/lit/)
    expect(e.join('\n')).toMatch(/寅刑巳」不是第 1 章第 1 段/)
    expect(e.join('\n')).toMatch(/没有第 9 章/)
    expect(e.join('\n')).toMatch(/断语/)
  })
  it('KITS 与 App 的件同名(MingliKit 的十件 + 第 5 批装卦分步、起卦演算、病药、起例演示)', () => {
    expect(Object.keys(KITS).sort()).toEqual(['bingyao', 'canggan', 'changsheng', 'ganhe', 'jiazi', 'jieqi', 'qigua', 'qili', 'qizhu', 'shishen', 'wangxiang', 'wuxing', 'zhi', 'zhuanggua'])
  })
})

describe('背诵只收韵语', () => {
  it('押韵的七言收;整齐但不押韵的散文句不收;非韵语书的断语句不收', () => {
    expect(isRhymedVerse('清明乙木十日管，后来八日癸水洋；谷雨前三戊土盛，其中土旺要消详。')).toBe(true)
    expect(isRhymedVerse('财格佩印，运喜官乡，身弱逢之，最喜印旺。')).toBe(false)
    expect(isRhymedVerse('立春念三丙火用，余日甲木旺提纲。')).toBe(false)     // 两句,看不出押韵
    const v = '咸池四位五行中，徧野桃花斗嫩红。男女遇之皆酒色，为其娇艶弄春风。'
    expect(reciteOk('sanming', v)).toBe(true)
    const verdict = '甲乙春生寅卯月，喜逢金火是荣名。莫将水土推为用，富贵荣华在此评。'
    expect(isRhymedVerse(verdict)).toBe(true)
    expect(reciteOk('sanming', verdict)).toBe(false)
    expect(reciteOk('yuanhai', verdict)).toBe(true)        // 真韵语书照录
  })
  it('applyMingliRecite:歌诀组重取,不足八条连同点名它的接下句一并去掉;闸逐条复核', () => {
    const P = pack([1, '论', ['财格佩印，运喜官乡，身弱逢之，最喜印旺。']])
    const r = applyMingliRecite('zhenquan', { recite: [{ title: '歌诀', items: [{ ch: 1, seg: 0 }] }], quiz: [{ kind: 'next-line', title: '接下句', recite: '歌诀' }] }, P)
    expect(r.recite).toEqual([])
    expect(r.quiz).toEqual([])
    expect(checkMingliRecite('zhenquan', [{ title: '歌诀', items: [{ ch: 1, seg: 0 }] }], P)[0]).toMatch(/不是押韵的韵语/)
    expect(checkMingliRecite('ditiansui', [{ title: '原文歌诀', items: [{ ch: 1, seg: 0 }] }], P)).toEqual([])
  })
})
