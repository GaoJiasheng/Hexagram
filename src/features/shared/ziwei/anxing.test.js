import { describe, it, expect } from 'vitest'
import { anxing, ziweiPos, tianfuPos, nayinOf, NAYIN, JIAZI, GAN, ZHI, MAIN_STARS, SIHUA } from './anxing.js'
import { nayin as sharedNayin } from '../ganzhi/index.js'
import table from '../../../data/mingli/ziwei-anxing.json'

const base = { yearGan: '甲', yearZhi: '子', month: 1, day: 1, hour: '子', gender: '男' }
const run = (o = {}) => anxing({ ...base, ...o })
const where = (res, name) => res.palaces.find((p) => p.stars.some((s) => s.name === name))?.zhi
const all = (res, name) => res.palaces.filter((p) => p.stars.some((s) => s.name === name)).map((p) => p.zhi)
const pal = (res, zhi) => res.palaces.find((p) => p.zhi === zhi)
const Zi = (z) => ZHI.indexOf(z)

describe('书中自举之例', () => {
  it('正月生子时就在寅宫安身命;丑时命丑身卯;寅时命子身辰', () => {
    expect([run().mingGong, run().shenGong]).toEqual(['寅', '寅'])
    expect([run({ hour: '丑' }).mingGong, run({ hour: '丑' }).shenGong]).toEqual(['丑', '卯'])
    expect([run({ hour: '寅' }).mingGong, run({ hour: '寅' }).shenGong]).toEqual(['子', '辰'])
  })
  it('闰正月生者要在二月内起安身命', () => {
    const r = run({ month: 1, leap: true })
    expect(r.month).toBe(2)
    expect(r.mingGong).toBe(run({ month: 2 }).mingGong)
    expect(run({ month: 12, leap: true }).month).toBe(1)   // 闰十二月按正月起
  })
  it('甲生人安命在寅 → 丙寅丁卯炉中火 → 正月初一生者是火局,酉宫起紫微', () => {
    const r = run()
    expect(pal(r, '寅').gan).toBe('丙')
    expect(r.ju).toEqual({ name: '火六局', n: 6, wuxing: '火', nayin: '炉中火' })
    expect(r.ziwei).toBe('酉')
    expect(where(r, '紫微')).toBe('酉')
  })
  it('甲生人廉贞化禄、破军化权、武曲化科、太阳化忌', () => {
    const r = run()
    expect(r.sihua).toEqual({ 禄: '廉贞', 权: '破军', 科: '武曲', 忌: '太阳' })
    for (const [n, h] of [['廉贞', '禄'], ['破军', '权'], ['武曲', '科'], ['太阳', '忌']]) {
      const st = r.palaces.flatMap((p) => p.stars).find((s) => s.name === n)
      expect(st.hua).toBe(h)
    }
  })
  it('癸禄在子,丑宫安擎羊,亥宫安陀罗', () => {
    const r = run({ yearGan: '癸', yearZhi: '亥' })
    expect([where(r, '禄存'), where(r, '擎羊'), where(r, '陀罗')]).toEqual(['子', '丑', '亥'])
  })
  it('子时劫空俱在亥;丑时劫子空戌;午时劫空俱在巳', () => {
    expect([where(run(), '地劫'), where(run(), '天空')]).toEqual(['亥', '亥'])
    expect([where(run({ hour: '丑' }), '地劫'), where(run({ hour: '丑' }), '天空')]).toEqual(['子', '戌'])
    expect([where(run({ hour: '午' }), '地劫'), where(run({ hour: '午' }), '天空')]).toEqual(['巳', '巳'])
  })
  it('文昌子时在戌、丑时酉;文曲子时在辰、丑时巳', () => {
    expect([where(run(), '文昌'), where(run(), '文曲')]).toEqual(['戌', '辰'])
    expect([where(run({ hour: '丑' }), '文昌'), where(run({ hour: '丑' }), '文曲')]).toEqual(['酉', '巳'])
  })
  it('左辅正月辰、二月巳;右弼正月戌、二月酉', () => {
    expect([where(run(), '左辅'), where(run(), '右弼')]).toEqual(['辰', '戌'])
    expect([where(run({ month: 2 }), '左辅'), where(run({ month: 2 }), '右弼')]).toEqual(['巳', '酉'])
  })
  it('天伤安在奴仆宫,天使安在疾厄宫', () => {
    for (const hour of ZHI) {
      const r = run({ hour })
      expect(pal(r, where(r, '天伤')).name).toBe('奴仆')
      expect(pal(r, where(r, '天使')).name).toBe('疾厄')
    }
  })
})

describe('按局安紫微:通行算法与章末歌诀所举之日', () => {
  const at = (n, d) => ZHI[ziweiPos(n, d).pos]
  it('水二局初一起丑初二寅', () => { expect([at(2, 1), at(2, 2)]).toEqual(['丑', '寅']) })
  it('木三局初一起龙(辰)初二牛(丑)', () => { expect([at(3, 1), at(3, 2)]).toEqual(['辰', '丑']) })
  it('金四局初一寻猪(亥)初二龙(辰)', () => { expect([at(4, 1), at(4, 2)]).toEqual(['亥', '辰']) })
  it('土五局初一午上、初二亥宫', () => { expect([at(5, 1), at(5, 2)]).toEqual(['午', '亥']) })
  it('土五局初十:通行算法得卯,歌诀「十居辰上」作辰——不从歌诀,规则表 note 写明', () => {
    expect(at(5, 10)).toBe('卯')
    expect(table.rules.find((r) => r.id === 'ziwei').note).toContain('「十居辰上」')
  })
  it('火六局初一酉、初二骑马(午)、初四龙(辰)', () => { expect([at(6, 1), at(6, 2), at(6, 4)]).toEqual(['酉', '午', '辰']) })
  it('日数整除时商从寅数起', () => {
    expect(at(2, 2)).toBe('寅'); expect(at(5, 5)).toBe('寅'); expect(at(6, 30)).toBe('午'); expect(at(2, 24)).toBe('丑')
  })
  it('规则表 ziwei.quotes 举到的每个日子都与算法相合', () => {
    const rule = table.rules.find((r) => r.id === 'ziwei')
    const expectAt = { '2-1': '丑', '2-2': '寅', '3-1': '辰', '3-2': '丑', '4-1': '亥', '4-2': '辰', '5-1': '午', '5-2': '亥', '6-1': '酉', '6-2': '午', '6-4': '辰' }
    expect(Object.keys(rule.quotes).sort()).toEqual(Object.keys(expectAt).sort())
    for (const [k, z] of Object.entries(expectAt)) { const [n, d] = k.split('-').map(Number); expect(at(n, d)).toBe(z) }
  })
})

describe('每条规则一例', () => {
  // 甲子年男,正月初一子时(命寅、火六局、紫微酉)
  const r = run()
  it('十二宫自命宫逆排', () => {
    expect(['寅', '丑', '子', '亥', '戌', '酉', '申', '未', '午', '巳', '辰', '卯'].map((z) => pal(r, z).name))
      .toEqual(['命宫', '兄弟', '妻妾', '子女', '财帛', '疾厄', '迁移', '奴仆', '官禄', '田宅', '福德', '父母'])
  })
  it('宫干:甲己之岁起丙寅,顺排到丑', () => {
    expect(ZHI.map((z) => pal(r, z).gan).join('')).toBe('丙丁丙丁戊己庚辛壬癸甲乙')
    expect(pal(run({ yearGan: '戊', yearZhi: '辰' }), '寅').gan).toBe('甲')
    expect(pal(run({ yearGan: '丁', yearZhi: '卯' }), '寅').gan).toBe('壬')
  })
  it('紫微系:紫微酉 → 天机申 太阳午 武曲巳 天同辰 廉贞丑', () => {
    expect(['天机', '太阳', '武曲', '天同', '廉贞'].map((s) => where(r, s))).toEqual(['申', '午', '巳', '辰', '丑'])
  })
  it('天府:紫微酉 → 天府未(寅申为轴);紫微寅申则同宫', () => {
    expect(r.tianfu).toBe('未')
    expect(ZHI[tianfuPos(Zi('寅'))]).toBe('寅'); expect(ZHI[tianfuPos(Zi('申'))]).toBe('申'); expect(ZHI[tianfuPos(Zi('子'))]).toBe('辰')
  })
  it('天府系:天府未 → 太阴申 贪狼酉 巨门戌 天相亥 天梁子 七杀丑 破军巳', () => {
    expect(['太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军'].map((s) => where(r, s))).toEqual(['申', '酉', '戌', '亥', '子', '丑', '巳'])
  })
  it('火铃:寅午戌年火起丑铃起卯;申子辰年火寅铃戌;子时即在起宫,按时顺数', () => {
    expect([where(r, '火星'), where(r, '铃星')]).toEqual(['寅', '戌'])
    const w = run({ yearGan: '丙', yearZhi: '午', hour: '寅' })
    expect([where(w, '火星'), where(w, '铃星')]).toEqual(['卯', '巳'])
    const s = run({ yearGan: '乙', yearZhi: '酉', hour: '丑' })
    expect([where(s, '火星'), where(s, '铃星')]).toEqual(['辰', '亥'])
    const h = run({ yearGan: '乙', yearZhi: '亥' })
    expect([where(h, '火星'), where(h, '铃星')]).toEqual(['酉', '戌'])
  })
  it('台辅午起子时顺、封诰寅起子时顺', () => {
    expect([where(r, '台辅'), where(r, '封诰')]).toEqual(['午', '寅'])
    expect([where(run({ hour: '卯' }), '台辅'), where(run({ hour: '卯' }), '封诰')]).toEqual(['酉', '巳'])
  })
  it('天刑酉起正月、天姚丑起正月,顺数到生月', () => {
    expect([where(r, '天刑'), where(r, '天姚')]).toEqual(['酉', '丑'])
    expect([where(run({ month: 4 }), '天刑'), where(run({ month: 4 }), '天姚')]).toEqual(['子', '辰'])
  })
  it('三台左辅宫起初一顺、八座右弼宫起初一逆', () => {
    expect([where(r, '三台'), where(r, '八座')]).toEqual(['辰', '戌'])
    const d = run({ day: 3 })
    expect([where(d, '三台'), where(d, '八座')]).toEqual(['午', '申'])
  })
  it('禄存按年干', () => {
    const lu = Object.fromEntries(GAN.map((g, i) => [g, where(run({ yearGan: g, yearZhi: ZHI[i] }), '禄存')]))
    expect(lu).toEqual({ 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' })
  })
  it('魁钺按年干(照本书:辛虎马、丙丁猪狗)', () => {
    const ky = (g, i) => { const x = run({ yearGan: g, yearZhi: ZHI[i] }); return where(x, '天魁') + where(x, '天钺') }
    expect(GAN.map(ky)).toEqual(['丑未', '子申', '亥戌', '亥戌', '丑未', '子申', '丑未', '寅午', '卯巳', '卯巳'])
  })
  it('魁钺他本(规则表 variants):辛马虎、丙丁猪鸡,其余同本书;用到的那一步记 variant', () => {
    const v = table.rules.find((r) => r.id === 'kuiyue').variants.find((x) => x.id === 'taben')
    const ky = (g, i) => {
      const x = anxing({ ...base, yearGan: g, yearZhi: ZHI[i] }, { variants: { kuiyue: v } })
      const s = x.steps.find((t) => t.ruleId === 'kuiyue')
      return where(x, '天魁') + where(x, '天钺') + (s.variant ? '*' : '')
    }
    expect(GAN.map(ky)).toEqual(['丑未', '子申', '亥酉*', '亥酉*', '丑未', '子申', '丑未', '午寅*', '卯巳', '卯巳'])
    const x = anxing({ ...base, yearGan: '辛', yearZhi: '未' }, { variants: { kuiyue: v } })
    const s = x.steps.find((t) => t.ruleId === 'kuiyue')
    expect([s.result, s.basis, s.qk]).toEqual(['天魁午 天钺寅', '年干辛(他本)', '辛'])
    expect(x.variants).toEqual({ kuiyue: 'taben' })
    // 不传即照本书,结果里也不带 variants
    expect(run().variants).toBeUndefined()
  })
  it('截路按年干', () => {
    expect(all(r, '截路')).toEqual(['申', '酉'])
    expect(all(run({ yearGan: '戊', yearZhi: '辰' }), '截路')).toEqual(['子', '丑'])
  })
  it('天马按年支三合', () => {
    expect(where(r, '天马')).toBe('寅')
    expect(where(run({ yearGan: '丙', yearZhi: '寅' }), '天马')).toBe('申')
    expect(where(run({ yearGan: '乙', yearZhi: '丑' }), '天马')).toBe('亥')
    expect(where(run({ yearGan: '丁', yearZhi: '卯' }), '天马')).toBe('巳')
  })
  it('天哭天虚:午起子;丑年哭巳虚未', () => {
    expect([where(r, '天哭'), where(r, '天虚')]).toEqual(['午', '午'])
    const c = run({ yearGan: '乙', yearZhi: '丑' })
    expect([where(c, '天哭'), where(c, '天虚')]).toEqual(['巳', '未'])
  })
  it('龙池子年辰起顺、凤阁子年戌起逆', () => {
    expect([where(r, '龙池'), where(r, '凤阁')]).toEqual(['辰', '戌'])
    const c = run({ yearGan: '乙', yearZhi: '丑' })
    expect([where(c, '龙池'), where(c, '凤阁')]).toEqual(['巳', '酉'])
  })
  it('红鸾卯起子年逆数,天喜在对宫', () => {
    expect([where(r, '红鸾'), where(r, '天喜')]).toEqual(['卯', '酉'])
    const c = run({ yearGan: '乙', yearZhi: '丑' })
    expect([where(c, '红鸾'), where(c, '天喜')]).toEqual(['寅', '申'])
  })
  it('旬中空亡', () => {
    expect(all(r, '旬空')).toEqual(['戌', '亥'])
    expect(all(run({ yearGan: '癸', yearZhi: '亥' }), '旬空')).toEqual(['子', '丑'])   // 甲寅旬
    expect(all(run({ yearGan: '甲', yearZhi: '戌' }), '旬空')).toEqual(['申', '酉'])
  })
  it('四化十干都落在已安的星上,照本书(戊右弼科、庚阴科同忌、壬府科)', () => {
    for (let i = 0; i < 10; i++) {
      const x = run({ yearGan: GAN[i], yearZhi: ZHI[i] })
      expect(Object.values(x.sihua)).toEqual(SIHUA[GAN[i]])
      expect(x.palaces.flatMap((p) => p.stars).filter((s) => s.hua).length).toBe(4)
    }
    expect(run({ yearGan: '戊', yearZhi: '辰' }).sihua.科).toBe('右弼')
    expect(run({ yearGan: '庚', yearZhi: '午' }).sihua).toEqual({ 禄: '太阳', 权: '武曲', 科: '太阴', 忌: '天同' })
    expect(run({ yearGan: '壬', yearZhi: '申' }).sihua.科).toBe('天府')
  })
  it('长生:火局寅起;男顺女逆', () => {
    expect(pal(r, '寅').changsheng).toBe('长生'); expect(pal(r, '卯').changsheng).toBe('沐浴')
    const f = run({ gender: '女' })
    expect(pal(f, '寅').changsheng).toBe('长生'); expect(pal(f, '丑').changsheng).toBe('沐浴')
  })
  it('长生起宫按局:木亥、水申、金巳、土申', () => {
    const csAt = (x) => x.palaces.find((p) => p.changsheng === '长生').zhi
    const seen = {}
    for (let y = 0; y < 60 && Object.keys(seen).length < 5; y++) {
      for (let h = 0; h < 12; h++) {
        const x = run({ yearGan: GAN[y % 10], yearZhi: ZHI[y % 12], hour: h })
        seen[x.ju.wuxing] = csAt(x)
      }
    }
    expect(seen).toEqual({ 火: '寅', 木: '亥', 水: '申', 金: '巳', 土: '申' })
  })
  it('博士从禄存起:阳男阴女顺、阴男阳女逆', () => {
    expect(pal(r, '寅').boshi).toBe('博士'); expect(pal(r, '卯').boshi).toBe('力士')
    const f = run({ gender: '女' })
    expect(f.shunNi).toBe('阴男阳女'); expect(pal(f, '丑').boshi).toBe('力士')
    const yinF = run({ yearGan: '乙', yearZhi: '丑', gender: '女' })
    expect(yinF.shunNi).toBe('阳男阴女'); expect(pal(yinF, '辰').boshi).toBe('力士')
  })
  it('大限:阳男阴女从命前一宫(父母)起顺行,阴男阳女从命后一宫(兄弟)起逆行;头一限从局数岁起', () => {
    expect(pal(r, '卯').name).toBe('父母')
    expect(pal(r, '卯').daxian).toEqual({ from: 6, to: 15 })
    expect(pal(r, '辰').daxian).toEqual({ from: 16, to: 25 })
    const f = run({ gender: '女' })
    expect(pal(f, '丑').name).toBe('兄弟')
    expect(pal(f, '丑').daxian).toEqual({ from: 6, to: 15 }); expect(pal(f, '子').daxian).toEqual({ from: 16, to: 25 })
    expect(pal(r, '寅').daxian.from).toBe(116)   // 命宫是第十二限
  })
  it('小限:申子辰人自戌宫,男顺女逆', () => {
    expect(pal(r, '戌').xiaoxian).toBe(1); expect(pal(r, '亥').xiaoxian).toBe(2)
    expect(pal(run({ gender: '女' }), '酉').xiaoxian).toBe(2)
    expect(pal(run({ yearGan: '丙', yearZhi: '寅' }), '辰').xiaoxian).toBe(1)
    expect(pal(run({ yearGan: '乙', yearZhi: '丑' }), '未').xiaoxian).toBe(1)
    expect(pal(run({ yearGan: '丁', yearZhi: '卯' }), '丑').xiaoxian).toBe(1)
  })
  it('命主按命宫、身主按年支', () => {
    expect(r.mingzhu).toBe('禄存')                       // 命寅
    expect(run({ hour: '寅' }).mingzhu).toBe('贪狼')     // 命子
    expect(run({ hour: '丑' }).mingzhu).toBe('巨门')     // 命丑
    expect(run({ hour: '辰' }).mingzhu).toBe('禄存')     // 命戌(寅戌宫同为禄存)
    expect(run({ month: 5, hour: '子' }).mingzhu).toBe('破军')   // 命午
    expect(r.shenzhu).toBe('火星')
    expect(run({ yearGan: '乙', yearZhi: '丑' }).shenzhu).toBe('天相')
    expect(run({ yearGan: '丁', yearZhi: '巳' }).shenzhu).toBe('天机')
  })
})

describe('结构检查', () => {
  const sample = []
  for (let y = 0; y < 60; y++) for (const m of [1, 6, 11]) for (const d of [1, 9, 16, 23, 30]) {
    sample.push(anxing({ yearGan: GAN[y % 10], yearZhi: ZHI[y % 12], month: m, day: d, hour: (y + d) % 12, gender: d % 2 ? '男' : '女', leap: m === 6 && y % 7 === 0 }))
  }
  it('十四主星各出现一次', () => {
    for (const x of sample) {
      const names = x.palaces.flatMap((p) => p.stars.filter((s) => s.kind === '主星').map((s) => s.name))
      expect(names.sort()).toEqual([...MAIN_STARS].sort())
    }
  })
  it('紫微与天府按寅申轴对称', () => {
    for (const x of sample) expect((Zi(x.ziwei) + Zi(x.tianfu)) % 12).toBe(4)
  })
  it('十二宫名、长生、博士各十二不重;身宫只落命、妻妾、财帛、迁移、官禄、福德', () => {
    for (const x of sample) {
      for (const k of ['name', 'changsheng', 'boshi', 'xiaoxian']) expect(new Set(x.palaces.map((p) => p[k])).size).toBe(12)
      expect(new Set(x.palaces.map((p) => p.daxian.from)).size).toBe(12)
      expect(['命宫', '妻妾', '财帛', '迁移', '官禄', '福德']).toContain(x.palaces.find((p) => p.isShen).name)
    }
  })
  it('步骤按规则表次序、一条规则一步', () => {
    const order = table.rules.map((t) => t.id)
    for (const x of sample.slice(0, 20)) expect(x.steps.map((s) => s.ruleId)).toEqual(order)
  })
  it('六十甲子纳音齐全,与本书纳音歌、共享底座逐一相合(剑峰 / 桑拓 照书)', () => {
    expect(JIAZI).toHaveLength(60)
    expect(new Set(NAYIN).size).toBe(30)
    const q = table.rules.find((r) => r.id === 'nayin').quotes
    expect(Object.keys(q)).toHaveLength(30)
    for (const gz of JIAZI) {
      const n = nayinOf(gz)
      expect(q[n.head].kw.endsWith(n.name)).toBe(true)
      const norm = (s) => s.replace('剑峰', '剑锋').replace('桑拓', '桑柘')
      expect(norm(n.name)).toBe(sharedNayin(gz))
    }
  })
  it('十二宫天干与五虎遁:寅宫天干 = 年上起月', () => {
    const tab = { 甲: '丙', 乙: '戊', 丙: '庚', 丁: '壬', 戊: '甲', 己: '丙', 庚: '戊', 辛: '庚', 壬: '壬', 癸: '甲' }
    for (let i = 0; i < 10; i++) expect(pal(run({ yearGan: GAN[i], yearZhi: ZHI[i] }), '寅').gan).toBe(tab[GAN[i]])
  })
  it('输入不合法即抛错', () => {
    expect(() => run({ yearGan: '甲', yearZhi: '丑' })).toThrow()
    expect(() => run({ month: 13 })).toThrow()
    expect(() => run({ day: 31 })).toThrow()
    expect(() => run({ hour: '午时' })).not.toThrow()
    expect(() => run({ gender: 'x' })).toThrow()
  })
})
