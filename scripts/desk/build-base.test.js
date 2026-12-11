// 组包构建里的两个机算派生(scripts/desk/build-base.mjs):命例四柱 / 章首前置条
import { describe, it, expect } from 'vitest'
import { derivePillars, deriveNeeds, depths, resolveBases, isConceptGroup, isEnumeration } from './build-base.mjs'
import { checkBase } from './check-desk-base.mjs'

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
  it('泛举的列举不当命例(第 3 批):「、」连着五个以上、日时成对、分隔夹杂且凑不成整盘', () => {
    const p = derivePillars(book(
      '化者有十日：甲申、乙酉、庚寅、辛卯、壬午、癸未、丙子、丁丑、戊午、己丑，八字虽不入格。',
      '拱禄有五日五时：癸亥癸丑、癸丑癸亥，拱子禄。',
      '又连珠刃，如庚戌、辛酉，戊午、己未，丙午、丁未，甲辰、乙卯，壬子、癸丑，皆凶象也。',
      '如周丞相命，戊戌、甲子，丁未、庚戌，戊被制不能伏煞。',            // 夹杂但恰一盘:照旧是命例
      '如癸酉、戊午、戊寅、癸丑，丙寅、庚寅、丙午、乙未，丁卯、癸卯、甲子、乙亥，三命皆无目。',   // 逗号隔开的三个命例,不是一造带大运
    ))
    const k = p.map((x) => `${x.seg}:${x.kind}${x.dayun ? '+运' : ''}`)
    expect(k.filter((x) => x.startsWith('0:')).every((x) => x === '0:generic')).toBe(true)
    expect(k.filter((x) => x.startsWith('1:'))).toEqual(['1:generic'])
    expect(k.filter((x) => x.startsWith('2:')).every((x) => x === '2:generic')).toBe(true)
    expect(k.filter((x) => x.startsWith('3:'))).toEqual(['3:case'])
    expect(k.filter((x) => x.startsWith('4:'))).toEqual(['4:case', '4:case', '4:case'])
    expect(isEnumeration('甲申、乙酉、庚寅、辛卯、壬午', 0, 11, '甲申、乙酉、庚寅、辛卯')).toBe(true)
    expect(isEnumeration('甲申 乙酉 庚寅 辛卯 壬午', 0, 11, '甲申 乙酉 庚寅 辛卯')).toBe(false)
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

// 一书多组:概念组优先,典故被带进概念组,典故组的 books 去掉它,id 加来源组前缀
describe('resolveBases · 一书多组', () => {
  const BOOKS = { jin: { chapters: [{ no: 1, segs: [{ o: '天理人欲' }, { o: '格物致知' }] }] }, xun: { chapters: [{ no: 1, segs: [{ o: '学不可以已' }] }] } }
  const books = (i) => BOOKS[i] ?? null
  const allu = (uses) => ({ name: '典', from: '《某》', story: ['故事'], uses })
  const mk = () => ({
    lixue: { group: 'lixue', v: 1, books: ['jin'], concepts: { tianli: { name: '天理', tier: 'concept', brief: '一', rules: [{ note: '见', at: { book: 'jin', ch: 1, seg: 0, k: '天理' } }] } } },
    ru: { group: 'ru', v: 1, books: ['jin', 'xun'], allusions: {
      a1: allu([{ book: 'jin', ch: 1, seg: 1, k: '格物' }, { book: 'xun', ch: 1, seg: 0 }]),
      a2: allu([{ book: 'xun', ch: 1, seg: 0 }]),
    } },
  })
  it('概念组优先:典故组 books 去掉已归概念组的书,典故组真源不被改', () => {
    const src = mk(), before = JSON.stringify(src)
    const { packs, owner } = resolveBases(src)
    expect(owner.get('jin')).toBe('lixue')
    expect(packs.ru.books).toEqual(['xun'])
    expect(packs.lixue.books).toEqual(['jin'])
    expect(packs.ru.allusions.a1.uses).toHaveLength(2)      // uses 留着
    expect(JSON.stringify(src)).toBe(before)
  })
  it('用处落在概念组的书上的典故整条并进概念组,id 加来源组前缀;没用到的不带', () => {
    const { packs, merged } = resolveBases(mk())
    expect(Object.keys(packs.lixue.allusions)).toEqual(['ru-a1'])
    expect(packs.lixue.allusions['ru-a1'].uses).toHaveLength(2)
    expect(packs.lixue.allusions['ru-a1'].story).toEqual(['故事'])
    expect(merged).toEqual({ lixue: ['ru-a1'] })
    expect(isConceptGroup(packs.ru)).toBe(false)
  })
  it('典故组的书全归了概念组:仍出包,books 为空', () => {
    const src = mk(); src.ru.books = ['jin']
    expect(resolveBases(src).packs.ru.books).toEqual([])
  })
  it('id 与概念组自己的典故不撞(前缀);撞了抛错;两个概念组争一本书抛错', () => {
    const src = mk(); src.lixue.allusions = { 'ru-a1': allu([]) }
    expect(() => resolveBases(src)).toThrow(/相撞/)
    const s2 = mk(); s2.xin = { ...s2.lixue, group: 'xin' }
    expect(() => resolveBases(s2)).toThrow(/归属不唯一/)
  })
  it('并进来的典故过同一道闸:落点与 k 回查,前缀 id 才合法', () => {
    const src = mk()
    const { packs, merged } = resolveBases(src)
    const opts = { books, daodu: '', mergedAllusions: new Set(merged.lixue) }
    expect(checkBase(packs.lixue, opts).errors).toEqual([])
    expect(checkBase(packs.lixue, { books, daodu: '' }).errors.join()).toMatch(/id「ru-a1」须是小写字母加数字/)
    src.ru.allusions.a1.uses[0].k = '不在原文'
    const r = resolveBases(src)
    expect(checkBase(r.packs.lixue, { ...opts, mergedAllusions: new Set(r.merged.lixue) }).errors.join()).toMatch(/k 不是该段原文的子串/)
    // 空 books 的典故组:显式允许才过
    const s3 = mk(); s3.ru.books = ['jin']
    const ru = resolveBases(s3).packs.ru
    expect(checkBase(ru, { books, daodu: '' }).errors.join()).toMatch(/非空数组/)
    expect(checkBase(ru, { books, daodu: '', allowEmptyBooks: true }).errors).toEqual([])
  })
})
