// 观数第 5 批:增删卜易卦例(scripts/desk/mingli-gua.mjs)与梅花易数占例起数(scripts/desk/mingli-meihua.mjs)
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseTable, parseItem, parseExpr, findName, findDate, deriveGuali, checkGuali, reproduce, readShenTable, liushen, binaryOf } from './mingli-gua.mjs'
import { EXAMPLES, compute, deriveMeihua, checkMeihua, cnum } from './mingli-meihua.mjs'
import { KITS, deriveFigs, checkFigs } from './mingli-figs.mjs'
import { getPalace } from '../../src/features/yijing/engine/bagong.js'
import { getNajia } from '../../src/features/yijing/engine/najia.js'
import { qiGuaByTime } from '../../src/features/yijing/engine/meihua.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const site = (slug) => {
  const b = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/mingli/classics/${slug}.json`), 'utf8'))
  return { id: slug, chapters: b.chapters.map((c, i) => ({ no: i + 1, title: c.title, segs: c.paragraphs.map((p) => ({ o: p.original })) })) }
}
const pack = (...chs) => ({ chapters: chs.map(([no, title, segs]) => ({ no, title, segs: segs.map((o) => ({ o })) })) })
const T = '兄弟卯木⚊世　兄弟卯木⚊ 子孙巳火⚊　　子孙巳火⚊ 妻财未土⚋　　妻财未土⚋ 官鬼酉金○应　子孙午火⚋ 父母亥水⚊　　妻财辰土⚊ 妻财丑土⚋　　兄弟寅木⚋'

describe('装卦表解析', () => {
  it('一项', () => {
    expect(parseItem('官鬼酉金○应')).toMatchObject({ lq: '官鬼', zhi: '酉', wx: '金', yang: true, moving: true, mark: '应' })
    expect(parseItem('官鬼寅木⚊伏父母巳火').fu).toBe('父母巳火')
    expect(parseItem('戌土⚊').lq).toBe(null)
    expect(parseItem('兄弟卯⚊')).toBe(null)
  })
  it('六行两栏、六神前缀;不是表的段返回 null', () => {
    expect(parseTable(T).rows).toHaveLength(6)
    expect(parseTable('朱雀　妻财寅木⚊　　妻财卯木⚊ 青龙　子孙子水ㄨ世　官鬼巳火⚊ 元武　父母戌土⚋　　父母未土⚋ 白虎　妻财卯木⚋　　妻财卯木⚋ 勾陈　官鬼巳火⚋应　官鬼巳火⚋ 滕蛇　父母未土⚋　　父母未土⚋').rows[1].s).toBe('青龙')
    expect(parseTable('如巳月甲寅日，占往营中贸易。')).toBe(null)
  })
  it('卦名表达式与例句日子', () => {
    expect(parseExpr('巽之涣')).toEqual({ ben: '巽', bian: '涣' })
    expect(parseExpr('乾为天卦')).toEqual({ ben: '乾' })
    expect(parseExpr('暌之损')).toEqual({ ben: '睽', bian: '损' })
    expect(binaryOf('天风姤')).toBe('011111')
    expect(findName('如曾于巳月甲寅日，占往营中贸易。得“巽之涣”卦').k).toBe('巽之涣')
    expect(findName('如巳月壬子日占乡试得水地比').ben).toBe('比')
    expect(findDate('又如辰年午月丁未日，占弟被论')).toMatchObject({ year: '辰', month: '午', day: '丁未', k: '辰年午月丁未日' })
    expect(findDate('假令子月卯日，占得')).toMatchObject({ month: '子', day: '卯' })
  })
})

describe('卦例:合成书与闸', () => {
  const p = pack([1, '用神章', ['如曾于巳月甲寅日，占往营中贸易。得“巽之涣”卦', T, '断曰：……']])
  it('一张表一条:本卦、动爻、变卦、例句、日子、书里的话', () => {
    const g = deriveGuali(p)
    expect(g).toHaveLength(1)
    expect(g[0]).toMatchObject({ ch: 1, seg: 1, ben: '巽', bian: '涣', moving: [3], head: { seg: 0, k: '巽之涣' }, date: { month: '巳', day: '甲寅', k: '巳月甲寅日' }, say: [2] })
    expect(g[0].rows[0].l).toBe('妻财丑土⚋')   // 下标 0 = 初爻
    expect(checkGuali(g, p)).toEqual([])
  })
  it('卦名、动爻、日子改错即拦', () => {
    const g = deriveGuali(p)
    expect(checkGuali([{ ...g[0], ben: '涣' }], p).join()).toMatch(/阴阳不一致/)
    expect(checkGuali([{ ...g[0], moving: [4] }], p).join()).toMatch(/moving/)
    expect(checkGuali([{ ...g[0], date: { ...g[0].date, day: '乙寅' } }], p).join()).toMatch(/不是干支|对不上/)
    expect(checkGuali([{ ...g[0], rows: g[0].rows.map((r, i) => (i ? r : { ...r, l: '妻财丑土⚊' })) }], p).join()).toMatch(/rows/)
  })
})

describe('增删卜易全书(站内原文)', () => {
  const zs = site('zengshan')
  const g = deriveGuali(zs)
  it('全部装卦表进来、过闸', () => {
    expect(g.length).toBeGreaterThanOrEqual(430)
    expect(checkGuali(g, zs)).toEqual([])
    expect(g.filter((e) => e.head).length).toBeGreaterThanOrEqual(430)
  })
  it('站内引擎全量复现:只 3 张有差(浑天甲子章不标世应、六神章两例勾陈螣蛇互换)', () => {
    const bad = reproduce(g, { getPalace, getNajia })
    expect(bad.map((b) => `${b.ch}:${b.seg}`)).toEqual(['5:2', '20:10', '20:13'])
  })
  it('六神照《六神章》的表', () => {
    const t = readShenTable(zs.chapters.find((c) => c.no === 20).segs)
    for (const [gan, col] of Object.entries(t)) expect(col).toEqual(liushen(gan))
  })
})

describe('梅花易数占例起数', () => {
  const mh = site('meihua')
  it('十四例全过闸,算出的卦与原文所记一致', () => {
    expect(checkMeihua(EXAMPLES, mh)).toEqual([])
    expect(deriveMeihua(mh)).toHaveLength(14)
    const g = compute(EXAMPLES[0])
    expect(g).toMatchObject({ upN: 34, downN: 43, yaoN: 43, upper: '兑', lower: '离', dong: 1, ben: '革', bian: '咸', hu: ['乾', '巽'], ti: '兑', yong: '离' })
  })
  it('与站内 qiGuaByTime 同口径(观梅)', () => {
    const s = qiGuaByTime({ nianZhi: 5, yue: 12, ri: 17, shiZhi: 9 })
    expect([s.upper, s.lower, s.dongYao]).toEqual(['dui', 'li', 1])
  })
  it('数改错、卦名对不上即拦;动爻的写法与余数对不上须写 ynote', () => {
    const e = EXAMPLES.find((x) => x.id === 'guanmei')
    expect(checkMeihua([{ ...e, up: [{ ...e.up[0], n: 6 }, ...e.up.slice(1)] }], mh).join()).toMatch(/看不出|对不上|没有/)
    const w = EXAMPLES.find((x) => x.id === 'wang')
    expect(checkMeihua([w], mh)).toEqual([])
    expect(checkMeihua([{ ...w, yk: '得四，震为上卦' }], mh).join()).toMatch(/ynote/)
    expect(cnum(34)).toBe('三十四')
  })
  it('本章图:起卦法诸章挂起卦演算,增删法则章挂装卦分步', () => {
    const figs = deriveFigs(mh, { meihua: EXAMPLES })
    const q = figs.filter((f) => f.kit === 'qigua')
    expect(q.length).toBeGreaterThanOrEqual(10)
    expect(checkFigs(figs, mh, { meihua: EXAMPLES })).toEqual([])
    expect(checkFigs(figs, mh, { meihua: [] }).join()).toMatch(/起卦演算/)
    const zf = deriveFigs(site('zengshan')).filter((f) => f.kit === 'zhuanggua')
    expect(zf.map((f) => f.ch)).toEqual([4, 5, 6, 7, 8, 20])
    expect(KITS.zhuanggua.s.step('najia')).toBe(true)
  })
})
