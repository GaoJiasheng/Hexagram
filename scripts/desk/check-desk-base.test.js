// 组包的闸(scripts/desk/check-desk-base.mjs):内联假书、假包,每条规则一正一反。
import { describe, it, expect } from 'vitest'
import { checkBase, verifyCalc, parseCalc, wangxiang, gatherDaodu } from './check-desk-base.mjs'

const BOOKS = {
  a: { chapters: [{ no: 1, segs: [{ o: '序' }, { o: '伤官见官，为祸百端。' }] }, { no: 2, segs: [{ o: '甲木参天，脱胎要火。' }] }] },
  b: { chapters: [{ no: 1, segs: [{ o: '日主旺相' }] }] },
}
const books = (id) => BOOKS[id] ?? null
const DAODU = '徐子平始以日为主,四柱并看。**子平**之法由此立。'
const at = (extra = {}) => ({ book: 'a', ch: 1, seg: 1, k: '伤官', ...extra })
const card = (x = {}) => ({ name: '伤官', tier: 'concept', brief: '我生而异性者', rules: [{ note: '见官为祸', at: at() }], ...x })
const pack = (x = {}) => ({ group: 'mingli', v: 1, books: ['a', 'b'], concepts: { shangguan: card() }, ...x })
const run = (p, o = {}) => checkBase(p, { books, daodu: DAODU, ...o })
const has = (r, re) => r.errors.some((e) => re.test(e))

describe('组包闸 · 顶层', () => {
  it('B01 键白名单 / v / group', () => {
    expect(run(pack()).errors).toEqual([])
    expect(has(run(pack({ basics: {} })), /不认识的键「basics」/)).toBe(true)
    expect(has(run(pack({ v: 2 })), /v 应为 1/)).toBe(true)
    expect(has(run(pack({ group: '' })), /缺 group/)).toBe(true)
  })
  it('B02 books 都在清单里', () => {
    expect(has(run(pack({ books: ['a', 'zz'] })), /书「zz」不在清单/)).toBe(true)
    expect(has(run(pack({ books: [] })), /非空数组/)).toBe(true)
  })
})

describe('组包闸 · 概念卡', () => {
  it('B03 字数上限', () => {
    expect(has(run(pack({ concepts: { x: card({ brief: '字'.repeat(61) }) } })), /brief 61 字/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ body: ['字'.repeat(161)] }) } })), /body\[0\] 161 字/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ rules: [{ note: '字'.repeat(41), at: at() }] }) } })), /note 41 字/)).toBe(true)
    expect(run(pack({ concepts: { x: card({ brief: '字'.repeat(60), body: ['字'.repeat(160)] }) } })).errors).toEqual([])
    expect(has(run(pack({ concepts: { x: card({ foo: 1 }) } })), /不认识的键「foo」/)).toBe(true)
  })
  it('B04 id 形态', () => {
    expect(has(run(pack({ concepts: { 'Shang-Guan': card() } })), /须是小写拼音/)).toBe(true)
  })
  it('B05 tier / widget', () => {
    expect(has(run(pack({ concepts: { x: card({ tier: 'mid' }) } })), /tier「mid」/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ widget: 'shishen' }) } })), /widget 只许 basic 带/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ tier: 'basic', widget: 'dancing' }) } })), /widget「dancing」不在白名单/)).toBe(true)
    expect(run(pack({ concepts: { x: card({ tier: 'basic', widget: 'shishen' }) } })).errors).toEqual([])
  })
  it('B06 needs 指得到、无环', () => {
    expect(has(run(pack({ concepts: { x: card({ needs: ['nope'] }) } })), /needs「nope」不在/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ needs: ['x'] }) } })), /指向自己/)).toBe(true)
    const cyc = { x: card({ name: '甲', needs: ['y'] }), y: card({ name: '乙', needs: ['z'] }), z: card({ name: '丙', needs: ['x'] }) }
    expect(has(run(pack({ concepts: cyc })), /有环:x → y → z → x/)).toBe(true)
    const dag = { x: card({ name: '甲', needs: ['y', 'z'] }), y: card({ name: '乙', needs: ['z'] }), z: card({ name: '丙' }) }
    expect(run(pack({ concepts: dag })).errors).toEqual([])
  })
  it('B07 名字与别称不相撞', () => {
    expect(has(run(pack({ concepts: { x: card({ aliases: ['伤'] }), y: card({ name: '食神', aliases: ['伤'] }) } })), /「伤」与「x」撞了/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card(), y: card({ name: '食神', aliases: ['伤官'] }) } })), /撞了/)).toBe(true)
    expect(run(pack({ concepts: { x: card({ aliases: ['伤'] }), y: card({ name: '食神', aliases: ['食'] }) } })).errors).toEqual([])
  })
  it('B08 落点带 book、回查章段与 k', () => {
    expect(has(run(pack({ concepts: { x: card({ rules: [{ note: 'n', at: { ch: 1, seg: 1 } }] }) } })), /缺 book/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ rules: [{ note: 'n', at: at({ book: 'q' }) }] }) } })), /book「q」不在清单/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ rules: [{ note: 'n', at: at({ ch: 9 }) }] }) } })), /没有第 9 章/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ rules: [{ note: 'n', at: at({ seg: 5 }) }] }) } })), /只有 2 段/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ rules: [{ note: 'n', at: at({ k: '食神' }) }] }) } })), /k 不是该段原文的子串/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ eg: { note: 'n', at: { book: 'a', ch: 1 } } }) } })), /须指到段/)).toBe(true)
    // 跨书
    expect(run(pack({ concepts: { x: card({ cites: [{ note: '另一本', at: { book: 'b', ch: 1, seg: 0, k: '旺相' } }] }) } })).errors).toEqual([])
    expect(has(run(pack({ concepts: { x: card({ schools: [{ name: '甲', note: 'n', at: at({ k: '没有' }) }] }) } })), /schools\[0\]\.at.*k 不是/)).toBe(true)
  })
  it('B09 至少一处落点', () => {
    expect(has(run(pack({ concepts: { x: card({ rules: undefined }) } })), /没有任何落点/)).toBe(true)
  })
  it('B10 origin.quotes / history.quotes 回查导读', () => {
    expect(run(pack({ concepts: { x: card({ origin: { text: '徐子平始用日为主', quotes: ['徐子平始以日为主'] } }) } })).errors).toEqual([])
    expect(run(pack({ concepts: { x: card({ origin: { text: '子平', quotes: ['子平之法由此立'] } }) } })).errors).toEqual([])   // 去 ** 后比
    expect(has(run(pack({ concepts: { x: card({ origin: { text: '子平', quotes: ['李虚中始用年月日'] } }) } })), /不是站内导读.*子串/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ origin: { text: '子平', quotes: [] } }) } })), /quotes 须是非空数组/)).toBe(true)
    const h = (q) => pack({ history: [{ title: '小史', body: ['从年月日到四柱'], quotes: q }] })
    expect(run(h(['四柱并看'])).errors).toEqual([])
    expect(has(run(h(['编造的话'])), /history\[0\]\.quotes\[0\]/)).toBe(true)
    expect(has(run(h([])), /非空数组/)).toBe(true)
    const hh = (x) => pack({ history: [{ title: '小史', body: ['从年月日到四柱'], quotes: ['四柱并看'], ...x }] })
    expect(has(run(hh({ src: 'x' })), /history\[0\].*不认识的键「src」/)).toBe(true)
    expect(has(run(hh({ body: [] })), /body 须至少一段/)).toBe(true)
    expect(has(run(hh({ body: Array(6).fill('一段') })), /body 6 段,超过 5/)).toBe(true)
    expect(has(run(hh({ quotes: Array(4).fill('四柱并看') })), /quotes 4 句,超过 3/)).toBe(true)
    expect(has(run(hh({ title: '一二三四五六七八九十一二三四五六七八九十一' })), /title 21 字,超过 20/)).toBe(true)
  })
  it('B11 calc 过引擎', () => {
    const c = (...calc) => run(pack({ concepts: { x: card({ calc }) } }))
    expect(c('shishen(甲,庚)=七杀', 'sheng(木)=火', 'ke(木)=土', 'canggan(寅)=甲丙戊', 'nayin(甲子)=海中金', 'liuhe(子,丑)=土', 'chong(子,午)=是', 'sanhe(申,子,辰)=水').errors).toEqual([])
    expect(has(c('shishen(甲,庚)=正官'), /引擎算出「七杀」/)).toBe(true)
    expect(has(c('canggan(寅)=甲丙'), /引擎算出「甲丙戊」/)).toBe(true)
    expect(has(c('nayin(甲子)=沙中金'), /海中金/)).toBe(true)
    expect(has(c('随便写'), /读不懂/)).toBe(true)
    expect(has(c('foo(甲)=乙'), /没有「foo」/)).toBe(true)
    expect(has(c('shishen(甲,x)=七杀'), /引擎不认参数/)).toBe(true)
  })
})

describe('calc 小语法', () => {
  it('全角标点、| 备选', () => {
    expect(verifyCalc('shishen（甲，庚）＝七杀')).toBeNull()
    expect(verifyCalc('shishen(甲,庚)=正官|七杀')).toBeNull()
    expect(parseCalc('rel(木,火)=生').expect).toEqual(['生'])
  })
  it('十二长生:各家不一处用 @ 指明', () => {
    expect(verifyCalc('changsheng(甲,亥)=长生')).toBeNull()
    expect(verifyCalc('changsheng(乙,午)=长生')).toBeNull()               // 默认顺逆:乙长生在午
    expect(verifyCalc('changsheng(乙,午)=长生@顺逆')).toBeNull()
    expect(verifyCalc('changsheng(乙,亥)=长生@同生')).toBeNull()           // 同生同死:乙与甲同在亥
    expect(verifyCalc('changsheng(乙,子)=沐浴@同生')).toBeNull()
    expect(verifyCalc('changsheng(乙,亥)=长生')).toMatch(/引擎算出/)
    expect(verifyCalc('changsheng(乙,午)=长生@某说')).toMatch(/不认识/)
    expect(verifyCalc('sheng(木)=火@顺逆')).toMatch(/只有 changsheng/)
  })
  it('旺相休囚、刑、合、遁干、纳音', () => {
    expect(wangxiang('木', '寅')).toBe('旺')
    expect(wangxiang('火', '寅')).toBe('相')
    expect(wangxiang('水', '寅')).toBe('休')
    expect(wangxiang('金', '寅')).toBe('囚')
    expect(wangxiang('土', '寅')).toBe('死')
    expect(verifyCalc('wangxiang(金,申)=旺')).toBeNull()
    expect(verifyCalc('yueling(丑)=土')).toBeNull()
    expect(verifyCalc('xing(寅,巳)=无恩之刑')).toBeNull()
    expect(verifyCalc('xing(子,卯)=无礼之刑')).toBeNull()
    expect(verifyCalc('xing(午,午)=自刑')).toBeNull()
    expect(verifyCalc('xing(子,午)=否')).toBeNull()
    expect(verifyCalc('ganhe(甲,己)=土')).toBeNull()
    expect(verifyCalc('liuhe(午,未)=合')).toBeNull()
    expect(verifyCalc('hai(子,未)=是')).toBeNull()
    expect(verifyCalc('sanhui(寅,卯,辰)=木')).toBeNull()
    expect(verifyCalc('monthgan(甲,寅)=丙')).toBeNull()
    expect(verifyCalc('hourgan(甲,子)=甲')).toBeNull()
    expect(verifyCalc('jiazi(乙丑)=2')).toBeNull()
    expect(verifyCalc('nayin(乙丑)=海中金')).toBeNull()
  })
})

describe('组包闸 · 出典 / 带读 / 粗筛', () => {
  it('B12 出典', () => {
    const al = (x) => pack({ allusions: { a1: { name: '庄周梦蝶', from: '《庄子》', ...x } } })
    expect(run(al({ at: { book: 'b', ch: 1, seg: 0, k: '旺相' } })).errors).toEqual([])
    expect(run(al({ story: ['出处在站外的故事'] })).errors).toEqual([])
    expect(has(run(al({})), /须有 story/)).toBe(true)
    expect(has(run(al({ story: ['字'.repeat(161)] })), /story\[0\] 161 字/)).toBe(true)
    expect(has(run(al({ story: ['故事'], uses: [{ ch: 1, seg: 0 }] })), /uses\[0\].*缺 book/)).toBe(true)
    expect(has(run(al({ at: { book: 'b', ch: 1, seg: 0, k: '不在' } })), /k 不是/)).toBe(true)
  })
  it('B13 带读', () => {
    const cs = (steps) => pack({ course: [{ title: '第一课', steps }] })
    expect(run(cs([{ concept: 'shangguan' }, { at: { book: 'a', ch: 1, seg: 1 } }])).errors).toEqual([])
    expect(has(run(cs([{ concept: 'nope' }])), /concept「nope」不在/)).toBe(true)
    expect(has(run(cs([{ at: { book: 'a', ch: 1 } }])), /须指到段/)).toBe(true)
    expect(has(run(cs([{ concept: 'shangguan', at: { book: 'a', ch: 1, seg: 1 } }])), /恰有 concept 或 at 之一/)).toBe(true)
    const c2 = (x) => pack({ course: [{ title: '第一课', steps: [{ concept: 'shangguan' }], ...x }] })
    expect(run(c2({ note: '先弄明白伤官是怎么从日干推出来的' })).errors).toEqual([])
    expect(has(run(c2({ note: '一'.repeat(41) })), /note 41 字,超过 40/)).toBe(true)
    expect(has(run(c2({ note: '学会了此命必贵' })), /course\[0\]\.note.*粗筛词「此命」/)).toBe(true)
    expect(has(run(c2({ level: 1 })), /course\[0\].*不认识的键「level」/)).toBe(true)
    expect(has(run(c2({ steps: Array(13).fill({ concept: 'shangguan' }) })), /steps 13 步,超过 12/)).toBe(true)
    expect(has(run(c2({ steps: [{ concept: 'shangguan', why: '先看' }] })), /steps\[0\].*不认识的键「why」/)).toBe(true)
    expect(has(run(c2({ title: '一'.repeat(21) })), /title 21 字,超过 20/)).toBe(true)
  })
  it('B14 粗筛词表:我方文字筛、原文落点不筛;按组', () => {
    expect(has(run(pack({ concepts: { x: card({ body: ['此命主富贵。'] }) } })), /粗筛词「主富贵」/)).toBe(true)
    expect(has(run(pack({ concepts: { x: card({ rules: [{ note: '必凶之格', at: at() }] }) } })), /粗筛词「必凶」/)).toBe(true)
    // 原文里有「大吉」之类不筛(落点的 k)
    const B2 = { a: { chapters: [{ no: 1, segs: [{ o: '此命大吉' }] }] } }
    expect(checkBase(pack({ books: ['a'], concepts: { x: card({ rules: [{ note: '原文有断语', at: { book: 'a', ch: 1, seg: 0, k: '此命大吉' } }] }) } }), { books: (i) => B2[i] ?? null, daodu: '' }).errors).toEqual([])
    // 中医组的词表
    const zy = (t) => run(pack({ group: 'zhongyi', concepts: { x: card({ brief: t }) } }))
    expect(has(zy('此方主治头痛'), /「主治」/)).toBe(true)
    expect(zy('此字本义是水名').errors).toEqual([])
    expect(zy('此命主富贵').errors).toEqual([])      // 命理词表不管中医组
    // 内丹(dao 组)
    expect(has(run(pack({ group: 'dao', concepts: { x: card({ brief: '此处是下手处' }) } })), /「下手处」/)).toBe(true)
    // 显式给词表
    expect(has(run(pack({ concepts: { x: card({ brief: '甲乙丙' }) } }), { words: ['乙丙'] }), /「乙丙」/)).toBe(true)
    // 出典批次(*dg)用本组的词表(典故构建时并进本组)
    const dg = (x) => run({ group: 'minglidg', v: 1, books: ['a'], allusions: { a1: { name: '某典', from: '《某书》', story: ['故事'], ...x } } })
    expect(has(dg({ story: ['此命主富贵。'] }), /粗筛词「主富贵」/)).toBe(true)
    // 典故点名书里用的那几个字(用处的 k,原典照录)不算我方文字;别处再说仍筛
    const B3 = { a: { chapters: [{ no: 1, segs: [{ o: '百发百中，此其验也' }] }] } }
    const own = (story) => checkBase({ group: 'minglidg', v: 1, books: ['a'], allusions: { a1: { name: '养由基善射', from: '《战国策》', story, uses: [{ book: 'a', ch: 1, seg: 0, k: '百发百中' }] } } }, { books: (i) => B3[i] ?? null, daodu: '' })
    expect(own(['书里借百发百中形容推算灵验。']).errors).toEqual([])
    expect(has(own(['书里说此命主富贵。']), /粗筛词「主富贵」/)).toBe(true)
  })
})

describe('gatherDaodu', () => {
  it('周易没有 sources,也取到 src/data/yijing/daodu/zhouyi.json', () => {
    const t = gatherDaodu('yijing', ['yijing'])
    expect(t).toContain('周易》的前世今生')
  })
})
