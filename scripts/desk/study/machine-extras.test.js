// 读法包的机算部分(scripts/desk/study/machine-extras.mjs):书一律内联,只有韵书与站内目录数据取真的(都入库)。
import { describe, it, expect } from 'vitest'
import { machineExtras, poemsOf, prosodyOf, prosodyPlan, formulasOf, isGejue, FORMULA_DEF } from './machine-extras.mjs'
import { checkStudy } from '../check-desk-study.mjs'

const ch = (no, title, segs) => ({ no, title, segs })
const t = (o) => ({ o, kind: 'title' })

describe('F 一首的起止', () => {
  it('唐诗按诗题段切首,诗题段即首段', () => {
    const book = { chapters: [ch(1, '五言古诗', [t('《甲》'), { o: '一一一，二二二。' }, { o: '三三三，四四四。' }, t('《乙》'), { o: '五五五，六六六。' }])] }
    expect(poemsOf('tangshi300', book)).toEqual([
      { ch: 1, from: 0, to: 2, title: '甲' },
      { ch: 1, from: 3, to: 4, title: '乙' },
    ])
  })
  it('宋词、元曲一章一首;悟真篇按体裁几段一首,末尾不足一首的并进最后一首', () => {
    const songci = { chapters: [ch(1, '宴山亭（赵佶）', [{ o: '裁翦冰绡。' }])] }
    expect(poemsOf('songci300', songci)).toEqual([{ ch: 1, from: 0, to: 0, title: '宴山亭（赵佶）' }])
    const wz = { chapters: [ch(3, '七言绝句', Array.from({ length: 5 }, (_, i) => ({ o: `第${i}句，收。` })))] }
    const got = poemsOf('wuzhenpian', wz)
    expect(got.map((p) => [p.from, p.to])).toEqual([[0, 1], [2, 4]])
  })
})

describe('F 格律(平水韵 / 词林正韵 / 中原音韵;只标韵书所记)', () => {
  it('唐诗近体标平仄与韵脚、古体只标韵脚;平仄串一字一符', () => {
    const book = { chapters: [
      ch(1, '五言古诗', [t('《古》'), { o: '城阙辅三秦，风烟望五津。' }]),
      ch(4, '五言律诗', [t('《送杜少府之任蜀州》'), { o: '城阙辅三秦，风烟望五津。' }, { o: '海内存知己，天涯若比隣。' }]),
    ] }
    expect(prosodyPlan('tangshi300', 1)).toEqual({ scheme: 'pingshui', tones: false })
    expect(prosodyPlan('tangshi300', 4)).toEqual({ scheme: 'pingshui', tones: true })
    const p = prosodyOf('tangshi300', book)
    expect(p.chapters[1].tones).toBe(false)
    expect(p.chapters[1].segs[1].every(([tone]) => tone === '')).toBe(true)
    const lines = p.chapters[4].segs[1]
    expect(lines).toHaveLength(2)
    expect([...lines[0][0]]).toHaveLength(5)
    expect(lines[0][0]).toMatch(/^[pzrd.]+$/)
    // 「秦」「津」同在上平十一真,同部同色
    expect(lines[0][1]).toBe(lines[1][1])
    expect(lines[0][2]).toBeGreaterThan(0)
    expect(p.parts[lines[0][1]]).toBeTruthy()
    // 诗题段不是韵文段,不出格律
    expect(p.chapters[4].segs[0]).toBeUndefined()
  })
  it('词、曲只标韵脚,用各自的韵书', () => {
    expect(prosodyPlan('songci300', 1).scheme).toBe('cilin')
    expect(prosodyPlan('yuanqu', 1)).toEqual({ scheme: 'zhongyuan', tones: false })
    const book = { chapters: [ch(1, '苏幕遮（范仲淹）', [{ o: '碧云天，黄叶地，秋色连波，波上寒烟翠。' }])] }
    const p = prosodyOf('songci300', book)
    expect(p.chapters[1].scheme).toBe('cilin')
    expect(p.chapters[1].segs[0]).toHaveLength(4)
  })
  it('过闸:行数或字数不合即报错', () => {
    const book = { chapters: [ch(4, '五言律诗', [{ o: '城阙辅三秦，风烟望五津。' }])] }
    const good = { book: 'tangshi300', v: 1, prosody: prosodyOf('tangshi300', book) }
    expect(checkStudy(good, book).errors).toEqual([])
    const bad = JSON.parse(JSON.stringify(good))
    bad.prosody.chapters[4].segs[0][0][0] = 'pz'
    expect(checkStudy(bad, book).errors.join()).toMatch(/平仄串 2 符/)
    const bad2 = JSON.parse(JSON.stringify(good))
    bad2.prosody.chapters[4].segs[0].pop()
    expect(checkStudy(bad2, book).errors.join()).toMatch(/行数 1 与切句 2 不合/)
    const bad3 = JSON.parse(JSON.stringify(good))
    bad3.prosody.chapters[4].segs[0][0][1] = 'ps:不存在'
    expect(checkStudy(bad3, book).errors.join()).toMatch(/不在 parts 里/)
  })
})

describe('G 方名', () => {
  it('定义段「X汤方」出方名;药味行与煎服法行不算用到它', () => {
    const book = { chapters: [ch(6, '辨太阳病脉证并治中', [
      { o: '太阳病，项背强几几，无汗恶风，葛根汤主之。' },
      { o: '葛根汤方' },
      { o: '葛根四两　麻黄三两（去节）　桂枝二两（去皮）' },
      { o: '上七味，以水一斗，先煮麻黄、葛根，减六升。' },
      { o: '太阳与阳明合病者，必自下利，葛根汤主之。' },
    ])] }
    const { defs, uses, names } = formulasOf(book)
    expect(names).toEqual(['葛根汤'])
    expect(defs.get('葛根汤')).toEqual([{ ch: 6, seg: 1 }])
    expect(uses.get('葛根汤')).toEqual([{ ch: 6, seg: 0 }, { ch: 6, seg: 4 }])
    expect(FORMULA_DEF.test('葛根汤方')).toBe(true)
    const x = machineExtras('shanghanlun', book, { cls: 'G' })
    const key = Object.keys(x.sets)[0]
    expect(x.sets[key]).toMatchObject({ kind: 'formula', name: '葛根汤' })
    expect(x.indexes[0].key).toBe('formulas')
    // 汇读里第一条是定义段(「方」),其余照书的次序(定义段在第二段,用处有在它前面的)
    expect(x.sets[key].items.map((i) => [i.at.seg, i.note || ''])).toEqual([[1, '方'], [0, ''], [4, '']])
    expect(checkStudy({ book: 'shanghanlun', v: 1, sets: x.sets, indexes: x.indexes }, book).errors).toEqual([])
  })
  it('本草:三品 × 部的矩阵与药名目录', () => {
    const book = { chapters: [
      ch(1, '玉石部上品', [{ o: '玉泉　味甘平。' }, { o: '丹砂　味甘微寒。' }]),
      ch(2, '草部上品', [{ o: '青芝　味酸平。' }]),
      ch(3, '玉石部中品', [{ o: '雄黄　味苦平。' }]),
    ] }
    const x = machineExtras('bencaojing', book, { cls: 'G' })
    expect(x.outline.kind).toBe('matrix')
    expect(Object.keys(x.outline.cells).sort()).toEqual(['上|玉石部', '上|草部', '中|玉石部'])
    expect(x.indexes[0].items.map((i) => i.title)).toEqual(['玉泉', '丹砂', '青芝', '雄黄'])
    expect(checkStudy({ book: 'bencaojing', v: 1, outline: x.outline, indexes: x.indexes }, book).errors).toEqual([])
  })
})

describe('I 古文', () => {
  it('课本篇目出筛读、整篇背诵与目录;只收书里有的章', () => {
    // 1 咏雪(七上)、18 烛之武退秦师(高中必修上)——都在 scripts/sources/guwen/textbook.json 里
    const titles = { 1: '咏雪', 18: '烛之武退秦师' }
    const book = { chapters: Array.from({ length: 18 }, (_, i) => ch(i + 1, titles[i + 1] || `第${i + 1}篇`, [{ o: `第${i + 1}篇的正文，一句。` }])) }
    const x = machineExtras('kewen', book, { cls: 'I' })
    expect(x.paths.map((p) => p.key).sort()).toEqual(['kebe-chuzhong', 'kebe-gaozhong'])
    expect(x.recite.map((r) => r.title)).toEqual(['课本 · 初中', '课本 · 高中'])
    expect(x.recite[0].items[0]).toEqual({ ch: 1, note: '七年级上册' })
    expect(x.recite[1].items).toEqual([{ ch: 18, note: '高中必修上册' }])
    expect(x.indexes.find((i) => i.key === 'kebe').items.length).toBeGreaterThan(2)
    const { notes: _n, ...pack } = x
    expect(checkStudy({ book: 'kewen', v: 1, ...pack }, book).errors).toEqual([])
    expect(pack.outline.nodes.map((n) => [n.title, n.from, n.to])).toEqual([['初中', 1, 17], ['高中', 18, 18]])
  })
})

describe('H 命理', () => {
  it('歌诀形状:句式整齐的短韵语算,带「曰」的议论不算', () => {
    expect(isGejue('立春念三丙火用，余日甲木旺提纲。')).toBe(true)
    expect(isGejue('子宫癸水在其中，丑癸辛金己土同；寅宫甲木兼丙戊，卯宫乙木独相逢。')).toBe(true)
    expect(isGejue('任氏曰：干为天元，支为地元，支中所藏为人元，人之禀命万有不齐。')).toBe(false)
    expect(isGejue('五行者，本乎天地之间而不穷者也，故谓之行。')).toBe(false)
  })
  it('滴天髓分三层:章首歌诀、原注、任氏曰;出「只读原文」与歌诀背诵', () => {
    const book = { chapters: [ch(1, '一、天道', [
      { o: '欲识三元万法宗，先观帝载与神功。' },
      { o: '原注：天有阴阳，故春木、夏火、秋金、冬水、季土，随时显其神功。' },
      { o: '任氏曰：干为天元，支为地元。' },
    ])] }
    const x = machineExtras('ditiansui', book, { cls: 'H' })
    expect(x.marks[1]).toEqual({ 0: { layer: 'jing' }, 1: { layer: 'zhu' }, 2: { layer: 'ren' } })
    expect(x.paths[0].layer).toBe('jing')
    expect(x.recite[0].items).toEqual([{ ch: 1, seg: 0 }])
    expect(checkStudy({ book: 'ditiansui', v: 1, layers: x.layers, marks: x.marks, paths: x.paths, recite: x.recite }, book).errors).toEqual([])
  })
})

describe('红线粗筛', () => {
  const book = { chapters: [ch(1, '辨脉法', [{ o: '问曰：脉有阴阳者，何谓也？' }])] }
  it('中医的我方文字出现功效用法词即报错', () => {
    const bad = { book: 'shanghanlun', v: 1, marks: { 1: { 0: { gist: '桂枝汤可治外感，服用三剂。' } } } }
    expect(checkStudy(bad, book).errors.join()).toMatch(/我方文字出现「可治」/)
  })
  it('声明红线的那一句不算', () => {
    const ok = { book: 'shanghanlun', v: 1, cards: { how: { name: '怎么读', body: ['原典所载方药与主治仅依原文阅读。'] } } }
    expect(checkStudy(ok, book).errors).toEqual([])
  })
  it('不在这三组的书不筛', () => {
    const other = { chapters: [ch(1, '图国', [{ o: '吴起儒服以兵机见魏文侯。' }])] }
    expect(checkStudy({ book: 'wuzi', v: 1, marks: { 1: { 0: { gist: '此命必凶,主治不验' } } } }, other).errors).toEqual([])
  })
})
