// 观数第 5 批后半:命理探原起例演示(scripts/desk/mingli-qili.mjs)与神峰通考驳论对照(scripts/desk/mingli-bolun.mjs)
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import lunar from 'lunar-javascript'
import { ZHI, monthGan } from '../../src/features/shared/ganzhi/index.js'
import * as Q from './mingli-qili.mjs'
import { deriveVoices, checkVoices, deriveBolun, checkBolun, SPEAKERS } from './mingli-bolun.mjs'
import { deriveFigs, checkFigs } from './mingli-figs.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const site = (slug) => {
  const b = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/mingli/classics/${slug}.json`), 'utf8'))
  return { id: slug, chapters: b.chapters.map((c, i) => ({ no: i + 1, title: c.title, segs: c.paragraphs.map((p) => ({ o: p.original })) })) }
}
const ty = site('tanyuan'), sf = site('shenfeng')
const clone = (x) => JSON.parse(JSON.stringify(x))

describe('命理探原 · 起例规则', () => {
  it('书中每一例照书里的规则重算,与书里写出的相同', () => {
    const q = Q.deriveQili(ty)
    expect(q.demos.map((d) => d.key)).toEqual(['nian', 'yue', 'ri', 'shi', 'dayun', 'minggong', 'xiaoxian', 'taiyuan', 'xi', 'bian', 'xiaoyun'])
    expect(Q.checkQili(q, ty)).toEqual([])
    expect(q.demos.reduce((a, d) => a + d.exs.length, 0)).toBe(31)
  })
  it('命宫:手掌法与心算法 144 种全同;小限:两法 1728 种全同', () => {
    for (let m = 1; m <= 12; m++) for (const h of ZHI) expect(Q.minggongPalm(m, h)).toBe(Q.minggongXin(m, h))
    for (const mg of ZHI) for (const y of ZHI) for (const l of ZHI) expect(Q.xiaoxianPalm(mg, y, l)).toBe(Q.xiaoxianXin(mg, y, l))
    expect(Q.palaceGZ('甲', Q.minggongPalm(3, '酉'))).toBe('戊辰')        // 俞曲园例:卯在辰上
    expect(Q.palaceGZ('乙', Q.xiaoxianPalm('未', '午', '卯'))).toBe('丙戌')
  })
  it('起运:三日一岁、一时十天,取最近的整岁、至少一岁', () => {
    expect(Q.qiyun(30, -3).text).toBe('十岁欠三十天')
    expect(Q.qiyun(30, -4).text).toBe('十岁欠四十天')
    expect(Q.qiyun(0, 5).text).toBe('一岁欠三百一十天')
    expect(Q.qiyun(30, 5).text).toBe('十岁多五十天')
    expect(Q.qiyun(9, 0).text).toBe('三岁')
    expect(Q.zhNum(310)).toBe('三百一十')
  })
  it('与站内同名规则对拍:五虎遁(monthGan)', () => {
    for (const g of '甲乙丙丁戊己庚辛壬癸') for (let m = 1; m <= 12; m++) expect(Q.monthPillar(g, m)).toBe(monthGan(g, Q.monthZhi(m)) + Q.monthZhi(m))
    expect(Q.monthPillar('乙', 12)).toBe('己丑')
  })
  it('与站内依赖 lunar-javascript 的胎元、胎息、命宫对拍(取样 200 个时刻)', () => {
    for (let i = 0; i < 200; i++) {
      const t = new Date(Date.UTC(2021, 0, 1) + i * 41 * 3600 * 1000)
      const ec = lunar.Solar.fromYmdHms(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), 30, 0).getLunar().getEightChar()
      expect(Q.taiyuan(ec.getMonth())).toBe(ec.getTaiYuan())
      expect(Q.heOf(ec.getDay())).toBe(ec.getTaiXi())
      const m = Q.xinNum(ec.getMonth()[1])
      expect(Q.palaceGZ(ec.getYear()[0], Q.minggongPalm(m, ec.getTime()[1]))).toBe(ec.getMingGong())
    }
  })
  it('闸:改一个数、改一个落点、结果不在原文里,都拦得住', () => {
    const q = Q.deriveQili(ty)
    const a = clone(q); a.demos[4].exs[0].in.shi = -2
    expect(Q.checkQili(a, ty).join()).toMatch(/照规则算得/)
    const b = clone(q); b.demos[0].rules[0].k = '以雨水节为纲'
    expect(Q.checkQili(b, ty).join()).toMatch(/不是第 22 章第 0 段原文的子串/)
    const c = clone(q); c.demos[7].exs[0].out = '辛酉'
    expect(Q.checkQili(c, ty).join()).toMatch(/照规则算得/)
    const d = clone(q); d.demos[4].exs[0].dk = '实历有十天欠三时'
    expect(Q.checkQili(d, ty).join()).toMatch(/须写 note/)
  })
  it('全书门目:卷上五门、卷下九门,章段连续,订正本无缺篇', () => {
    const v = Q.deriveVols(ty)
    expect(v.map((x) => x.name)).toEqual(['本原', '起例', '强弱', '宜忌', '用神', '化合冲刑', '评断', '六亲', '妇幼', '杂说', '先贤名论', '润德堂存稿', '星家十要', '星命丛谭'])
    expect(v[1]).toMatchObject({ juan: '卷上', from: 22, to: 38 })
    for (let i = 1; i < v.length; i++) expect(v[i].from).toBe(v[i - 1].to + 1)
    expect(v.every((x) => x.miss.length === 0)).toBe(true)
  })
})

describe('神峰通考 · 三种声音', () => {
  const v = deriveVoices(sf)
  it('机算的开口全过闸;前十一篇整篇张楠,其后楠曰 / 补曰 / 诗释注释 / 旧说各归其主', () => {
    expect(checkVoices(v, sf)).toEqual([])
    expect(v.marks[9][0].says[0]).toEqual({ k: '何以为之病', who: 'zhangnan' })
    expect(v.marks[12][2].says[0]).toEqual({ k: '楠曰', who: 'zhangnan' })
    expect(v.marks[12][1].says[0]).toEqual({ k: '《继善篇》云', who: 'jiushuo' })
    expect(v.marks[12][4].says).toEqual([{ k: '补曰', who: 'houren' }, { k: '古歌云', who: 'jiushuo', to: '朝臣”' }])
    expect(v.marks[115][2].says[0].who).toBe('houren')
    expect(v.stats.zhang + v.stats.old + v.stats.later).toBeGreaterThan(600)
  })
  it('拿不准的不标:「又曰」、诸格下命造后的按语、只引不收口的', () => {
    expect(v.marks[13]?.[1]).toBeUndefined()          // 又曰:弃命从杀格……
    expect(v.marks[12]?.[15]).toBeUndefined()         // 命造后的散文按语
    expect(v.marks[15]?.[7]).toBeUndefined()          // 《三车》云……何与?日经言……(引完有人接着评)
    expect(v.stats.unsure).toBeGreaterThan(200)
  })
  it('说话人:张楠是人(只看张楠),旧说 / 后人不是人、各带一种淡染', () => {
    expect(SPEAKERS.zhangnan.kind).toBeUndefined()
    expect(SPEAKERS.jiushuo).toMatchObject({ kind: 'book', tone: 'old' })
    expect(SPEAKERS.houren).toMatchObject({ kind: 'role', tone: 'later' })
  })
  it('对照表与病药结构:落点全回查;改一字即拦;我方字不带断语', () => {
    const b = deriveBolun()
    expect(checkBolun(b, sf)).toEqual([])
    expect(b.miu.length).toBeGreaterThanOrEqual(15)
    expect(b.bingyao.bing.map((x) => x.name).join('')).toBe('雕枯旺弱')
    expect(b.bingyao.yao.map((x) => x.name).join('')).toBe('损益生长')
    const x = clone(b); x.miu[0].bo.k = '如剜人肉而贴己骨'
    expect(checkBolun(x, sf).join()).toMatch(/不是第 3 章第 0 段原文的子串/)
    const y = clone(b); y.bingyao.bing[0].gist = '纯而无杂主贵'
    expect(checkBolun(y, sf).join()).toMatch(/断语/)
    const z = clone(b); z.bingyao.pairs[0].yao = '金'
    expect(checkBolun(z, sf).join()).toMatch(/须都在原文/)
  })
  it('本章图:神峰第 9–11 篇挂病药,探原起例门各篇挂各自的起例', () => {
    const extra = { bolun: deriveBolun(), qili: Q.deriveQili(ty) }
    const fs1 = deriveFigs(sf, extra).filter((f) => f.kit === 'bingyao')
    expect(fs1.map((f) => f.ch)).toEqual([9, 10, 11])
    expect(checkFigs(deriveFigs(sf, extra), sf, extra)).toEqual([])
    const fs2 = deriveFigs(ty, extra)
    expect(fs2.filter((f) => f.kit === 'qili').map((f) => f.ch)).toEqual([22, 23, 24, 25, 26, 31, 32, 34, 35, 36, 38])
    expect(checkFigs(fs2, ty, extra)).toEqual([])
    expect(checkFigs(fs2, ty, {}).join()).toMatch(/不在读法包 qili 里/)
  })
})
