import { describe, expect, it } from 'vitest'
import { clauses, splitLine, maskSpeaker, listQuestion, makeBank, makeRound, makeRng, reciteOrder, isKnown, maskClause, cn, dunAsComma, swipeDir, hydrateWho, chengyuGivesAway, MASK } from './drill.js'
import { collectDrill, loadStudy, recitePages, sentenceChunks, splitWho, MAX_BYTES } from '../../../scripts/build-study-assets.mjs'

// 背诵与自测(规格 §2 G):规则同书桌 Quiz.swift / ReciteScreen.swift;题源由 collectDrill 构建期切好。
const D = (id) => collectDrill(id, loadStudy(id), { title: id }).out

describe('切句与切上下句(同书桌)', () => {
  it('句读切开,收引号随上一句;顿号不断(连举),整条拿顿号当逗号的才断', () => {
    expect(clauses('子曰：「学而时习之，不亦说乎？」')).toEqual(['子曰：', '「学而时习之，', '不亦说乎？」'])
    expect(clauses('居善地、心善渊，与善仁。')).toEqual(['居善地、心善渊，', '与善仁。'])
    expect(dunAsComma('谭山林之乐者、未必真得山林之趣。')).toBe(true)
    expect(clauses('至道无难  唯嫌拣择')).toEqual(['至道无难  ', '唯嫌拣择'])
  })
  it('上句到第一个句末停顿;没有句末停顿而对仗的从中间切;引子冒号并进上句;只有一句切不开', () => {
    expect(splitLine('天行健，君子以自强不息。')).toEqual({ upper: '天行健，', lower: '君子以自强不息。' })
    expect(splitLine('山上有泽，咸；君子以虚受人。')).toEqual({ upper: '山上有泽，咸；', lower: '君子以虚受人。' })
    expect(splitLine('至道无难 唯嫌拣择 但莫憎爱 洞然明白')).toEqual({ upper: '至道无难 唯嫌拣择', lower: '但莫憎爱 洞然明白' })
    expect(splitLine('象曰：天行健，君子以自强不息。').upper).toBe('象曰：天行健，')
    expect(splitLine('上善若水。')).toBeNull()
  })
  it('数字与列举问句', () => {
    expect([cn(3), cn(10), cn(12), cn(20), cn(35)]).toEqual(['三', '十', '十二', '二十', '三十五'])
    expect(listQuestion('五事', 5)).toBe('五事是哪五事？')
    expect(listQuestion('诡道十二', 12)).toBe('诡道十二是哪十二项？')
    expect(listQuestion('将之五德', 5)).toBe('将之五德是哪五德？')
    expect(listQuestion('九地', 7)).toBe('九地是哪七项？')
  })
  it('遮说话人:名字遮成等长方块,「曰」留着;遮法只留首字时标点照留', () => {
    expect(maskSpeaker('子贡曰：「贫而无谄。」', [['子贡曰']], '子贡', null, ['赐'])).toBe(`${MASK}${MASK}曰：「贫而无谄。」`)
    expect(maskSpeaker('子曰：「学而时习之。」', [['子曰']], '孔子', '子')).toBe(`${MASK}曰：「学而时习之。」`)
    // k 里没有名字:只遮动词前的主语,受话人不遮(长短经「帝谓张弘策曰」「说燕文侯曰」)
    expect(maskSpeaker('帝谓张弘策曰：「善。」', [['帝谓张弘策曰']], '萧衍')).toBe(`${MASK}谓张弘策曰：「善。」`)
    expect(maskSpeaker('苏秦说燕文侯曰：「善。」', [['说燕文侯曰']], '苏秦')).toBe(`${MASK}${MASK}说燕文侯曰：「善。」`)
    expect(maskSpeaker('夫子喟然叹曰：「吾与点也。」', [['夫子喟然叹曰']], '孔子', '子')).toBe(`${MASK}${MASK}喟然叹曰：「吾与点也。」`)
    expect(maskClause('上善若水，', 'first').map((x) => (x.hide ? '_' : x.c)).join('')).toBe('上___，')
    expect(maskClause('上善若水，', 'prev').map((x) => (x.hide ? '_' : x.c)).join('')).toBe('____，')
  })
  it('整篇一条按 120 字分屏,长段按句末均分', () => {
    const segs = [{ o: '甲'.repeat(100) + '。' }, { o: '乙'.repeat(50) + '。', t: '译' }]
    expect(recitePages(segs).map((p) => p.length)).toEqual([1, 2])
    const chunks = sentenceChunks(`${'甲'.repeat(80)}。${'乙'.repeat(80)}。`, 120)
    expect(chunks.length).toBe(2)
  })
})

describe('题源与出题(构建期 + 页面)', () => {
  it('道德经:逐章背诵是整篇分屏,名句是一句;接下句出得了题、四选一互不相同', () => {
    const d = D('daodejing')
    expect(d.r.map((g) => g.t)).toEqual(['逐章', '名句'])
    expect(d.r[0].it[0]).toMatchObject({ id: '1', t: expect.any(String) })
    expect(d.r[0].it[0].pg.length).toBeGreaterThan(0)
    expect(d.r[1].it.every((it) => it.o && !it.pg)).toBe(true)
    const q = d.q.find((x) => x.k === 'next-line')
    const bank = makeBank(q, d, makeRng(7))
    expect(bank.items.length).toBeGreaterThan(20)
    for (const it of bank.items) {
      expect(new Set(it.choices.map((c) => c.text)).size).toBe(4)
      expect(it.source.startsWith(it.prompt)).toBe(true)
      expect(it.source).toContain(it.choices[it.answer].text)
    }
  })
  it('论语:这是谁说的(题面不含答案)、这是对谁说的(≥ 12 条);一轮里一人不超过四成', () => {
    const d = D('lunyu')
    const who = makeBank(d.q.find((x) => x.k === 'who-said'), d, makeRng(3))
    expect(who.items.length).toBeGreaterThan(100)
    for (const it of who.items) expect(it.prompt).not.toContain(it.choices[it.answer].text)
    const round = makeRound(who.items, {}, makeRng(5))
    expect(round.length).toBe(10)
    const per = {}
    for (const it of round) per[it.cap] = (per[it.cap] || 0) + 1
    expect(Math.max(...Object.values(per))).toBeLessThanOrEqual(4)
    const whom = makeBank(d.q.find((x) => x.k === 'whom'), d, makeRng(3))
    expect(whom.items.length).toBeGreaterThanOrEqual(12)
    expect(whom.items[0].context).toContain(whom.items[0].contextKey)
  })
  it('孙子列举接答、庄子成语出处、周易认卦', () => {
    const sz = D('sunzi')
    const lr = makeBank(sz.q.find((x) => x.k === 'list-recall'), sz, makeRng(1))
    const wushi = lr.items.find((x) => x.prompt === '五事是哪五事？')
    expect(wushi.list.map((x) => x.k)).toEqual(['道', '天', '地', '将', '法'])
    const zz = D('zhuangzi')
    const cy = makeBank(zz.q.find((x) => x.k === 'chengyu-source'), zz, makeRng(1))
    expect(cy.items.some((x) => x.prompt === '「游刃有余」')).toBe(true)
    // 成语就是则名(庖丁解牛、呆若木鸡 / 木鸡)的不出题:题面里不得含答案,答案里也不得含题面
    for (const it of cy.items) {
      const c = it.prompt.slice(1, -1), a = it.choices[it.answer].text
      expect(c.includes(a) || a.includes(c)).toBe(false)
    }
    expect(cy.items.some((x) => x.prompt === '「庖丁解牛」' || x.prompt === '「呆若木鸡」')).toBe(false)
    expect(zz.q.find((x) => x.k === 'chengyu-source').it.some((x) => chengyuGivesAway(x.c, x.nm))).toBe(false)
    const yj = D('yijing')
    const gua = makeBank(yj.q.find((x) => x.k === 'gua-name'), yj, makeRng(2))
    expect(gua.items.length).toBe(64)
    const qian = gua.items.find((x) => x.id === '1')
    expect(qian.extra).toBe('上卦乾 · 下卦乾')
    expect(qian.choices[qian.answer].b).toBe('111111')
  })
  it('成语出处:成语与则名相同或互为子串的不出题(构建期剔,出题时再兜一次)', () => {
    expect(chengyuGivesAway('庖丁解牛', '庖丁解牛')).toBe(true)
    expect(chengyuGivesAway('呆若木鸡', '木鸡')).toBe(true)
    expect(chengyuGivesAway('木鸡', '呆若木鸡')).toBe(true)
    expect(chengyuGivesAway('游刃有余', '庖丁解牛')).toBe(false)
    expect(chengyuGivesAway('', '庖丁解牛')).toBe(false)
    const nm = ['庖丁解牛', '木鸡', '濠梁之辩', '朝三暮四', '井底之蛙']
    const q = { k: 'chengyu-source', nm, it: [
      { id: 'a', c: '庖丁解牛', nm: '庖丁解牛', f: 'x' },
      { id: 'b', c: '呆若木鸡', nm: '木鸡', f: 'x' },
      { id: 'c', c: '游刃有余', nm: '庖丁解牛', f: 'x' },
    ] }
    expect(makeBank(q, {}, makeRng(1)).items.map((x) => x.id)).toEqual(['c'])
  })
  it('一轮的次序:还不会的先出,再出没做过的,会了的最后;背诵同理', () => {
    const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
    const recs = { a: { n: 1, last: 10 }, b: { n: 0, again: 5 }, c: { n: 2, last: 3, again: 9 } }
    expect(isKnown(recs.a)).toBe(true)
    expect(isKnown(recs.c)).toBe(false)
    const r = makeRound(items, recs, makeRng(1)).map((x) => x.id)
    expect(r.slice(0, 2).sort()).toEqual(['b', 'c'])
    expect(r[2]).toBe('d')
    expect(r[3]).toBe('a')
    expect(reciteOrder(items, recs).map((x) => x.id)).toEqual(['d', 'b', 'c', 'a'])
  })
  it('没有背诵也没有自测的书不出分片', () => {
    expect(D('luozhijing')).toBeNull()
  })
})

describe('「这是谁说的」按书拆片(长段也收)', () => {
  it('传习录:长段入题,片都在上限内,索引每条都在它那一片里,一轮按需只取用到的片补成题', async () => {
    const full = D('chuanxilu')
    const w = full.q.find((x) => x.k === 'who-said')
    expect(w.it.some((x) => [...x.o].length > 160)).toBe(true)
    const { out, parts } = splitWho(full, 'chuanxilu', 60 * 1024)
    expect(parts.length).toBeGreaterThan(2)
    for (const p of parts) expect(Buffer.byteLength(p.json)).toBeLessThanOrEqual(60 * 1024)
    expect(Buffer.byteLength(JSON.stringify(out))).toBeLessThan(MAX_BYTES)
    const sw = out.q.find((x) => x.k === 'who-said')
    expect(sw.it).toBeUndefined()
    expect(sw.pf).toEqual(parts.map((p) => p.name))
    const byName = Object.fromEntries(parts.map((p) => [p.name, JSON.parse(p.json)]))
    sw.ix.forEach(([id, , pi]) => expect(byName[sw.pf[pi]].it.some((x) => x.id === id)).toBe(true))
    // 题库是桩;一轮十道,只取到用得着的片
    const bank = makeBank(sw, out, makeRng(2))
    expect(bank.items.length).toBe(sw.ix.length)
    const round = makeRound(bank.items, {}, makeRng(4))
    const loaded = []
    const full10 = await hydrateWho(round, sw, makeRng(5), async (f) => { loaded.push(f); return byName[f] })
    expect(full10.map((x) => x.id)).toEqual(round.map((x) => x.id))
    expect(new Set(loaded)).toEqual(new Set(round.map((x) => sw.pf[x.p])))
    for (const it of full10) { expect(it.choices.length).toBe(4); expect(it.prompt).not.toContain(it.choices[it.answer].text) }
    // 已是题的原样留,不再取
    loaded.length = 0
    expect(await hydrateWho(full10, sw, makeRng(5), async (f) => { loaded.push(f); return byName[f] })).toEqual(full10)
    expect(loaded).toEqual([])
    // 取不到片的那几道丢掉(软失败)
    expect(await hydrateWho(round, sw, makeRng(5), async () => null)).toEqual([])
  })
  it('没有「这是谁说的」的书原样返回', () => {
    const d = D('sunzi')
    expect(splitWho(d, 'sunzi').out).toBe(d)
  })
})

describe('背诵触屏手势', () => {
  it('左右滑逐句显 / 收,上下滑判会了 / 再来;斜划、太短、按太久的不算', () => {
    expect(swipeDir(-80, 10, 200)).toBe('left')
    expect(swipeDir(90, -20, 200)).toBe('right')
    expect(swipeDir(5, -70, 200)).toBe('up')
    expect(swipeDir(-10, 75, 200)).toBe('down')
    expect(swipeDir(60, 55, 200)).toBeNull()
    expect(swipeDir(30, 0, 200)).toBeNull()
    expect(swipeDir(-120, 0, 1500)).toBeNull()
  })
})
