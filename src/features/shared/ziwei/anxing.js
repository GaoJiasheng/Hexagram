// 紫微斗数 · 十二宫安星 —— 纯函数引擎(无 React、无依赖、同步)。
//
// 依据:《紫微斗数全书》卷二「安身命例」(本站 ziwei 第 57 章)。规则表在
// src/data/mingli/ziwei-anxing.json,一条规则一个 id;本引擎每走一步就记一条 step,
// 带 ruleId(对规则表)与 qk(对规则表里该条 quotes 的键,指到这一步具体用到的那句原文)。
// 底本文字里没有的四步(按局安紫微、天府、火铃按时顺数、大限起岁)取通行安法,规则表标 source:"通行法"。
//
// 这是唯一真源:书桌 App 的 Swift 版照本文件与 apps/desk/DeskTests/Fixtures/ziwei-fixtures.json 对拍。
// 铁律:只排结构,不出断语——这里不产生任何吉凶文字。
//
// 约定:地支下标 0=子 … 11=亥;宫位一律以地支字记;农历年以正月初一换年。

export const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
export const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']

const m12 = (n) => ((n % 12) + 12) % 12
const Z = (i) => ZHI[m12(i)]

// 十二宫:自命宫起逆转(本书「男女俱从逆转」)
export const PALACE_NAMES = ['命宫', '兄弟', '妻妾', '子女', '财帛', '疾厄', '迁移', '奴仆', '官禄', '田宅', '福德', '父母']

// 六十花甲子纳音(名依本书纳音歌;两两一组,键为每组头一个干支的通行写法)
export const NAYIN = [
  '海中金', '炉中火', '大林木', '路旁土', '剑峰金', '山头火',
  '涧下水', '城头土', '白蜡金', '杨柳木', '泉中水', '屋上土',
  '霹雳火', '松柏木', '长流水', '沙中金', '山下火', '平地木',
  '壁上土', '金箔金', '覆灯火', '天河水', '大驿土', '钗钏金',
  '桑拓木', '大溪水', '沙中土', '天上火', '石榴木', '大海水',
]
export const JIAZI = Array.from({ length: 60 }, (_, i) => GAN[i % 10] + ZHI[i % 12])

// 五行局:水二、木三、金四、土五、火六(章末安紫微歌诀「坎水宫中二岁行」等)
export const JU = { 水: 2, 木: 3, 金: 4, 土: 5, 火: 6 }
const JU_NAME = { 水: '水二局', 木: '木三局', 金: '金四局', 土: '土五局', 火: '火六局' }

export const MAIN_STARS = ['紫微', '天机', '太阳', '武曲', '天同', '廉贞', '天府', '太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军']
const KIND = {}
for (const s of MAIN_STARS) KIND[s] = '主星'
for (const s of ['文昌', '文曲', '左辅', '右弼', '天魁', '天钺', '禄存', '天马']) KIND[s] = '辅星'
for (const s of ['擎羊', '陀罗', '火星', '铃星', '天空', '地劫']) KIND[s] = '煞'
// 其余(天刑天姚、三台八座、天哭天虚、龙池凤阁、台辅封诰、红鸾天喜、天伤天使、截路、旬空)为「杂」
export const starKind = (name) => KIND[name] || '杂'

export const CHANGSHENG = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养']
// 博士十二神:本书歌作「天耗」「宫府」,下文作「大小耗」「官府」,此取后者
export const BOSHI = ['博士', '力士', '青龙', '小耗', '将军', '奏书', '蜚廉', '喜神', '病符', '大耗', '伏兵', '官府']

// 起五行寅(五虎遁):年干 → 寅宫天干
const YIN_GAN = { 甲: '丙', 己: '丙', 乙: '戊', 庚: '戊', 丙: '庚', 辛: '庚', 丁: '壬', 壬: '壬', 戊: '甲', 癸: '甲' }
const WUHU_QK = { 甲: '甲己', 己: '甲己', 乙: '乙庚', 庚: '乙庚', 丙: '丙辛', 辛: '丙辛', 丁: '丁壬', 壬: '丁壬', 戊: '戊癸', 癸: '戊癸' }

// 年支三合四组(天马、火铃、小限按此分)
const SANHE = { 寅: '寅午戌', 午: '寅午戌', 戌: '寅午戌', 申: '申子辰', 子: '申子辰', 辰: '申子辰', 巳: '巳酉丑', 酉: '巳酉丑', 丑: '巳酉丑', 亥: '亥卯未', 卯: '亥卯未', 未: '亥卯未' }
const TIANMA = { 寅午戌: '申', 申子辰: '寅', 巳酉丑: '亥', 亥卯未: '巳' }
const HUOLING_QI = { 寅午戌: ['丑', '卯'], 申子辰: ['寅', '戌'], 巳酉丑: ['卯', '戌'], 亥卯未: ['酉', '戌'] }
const XIAOXIAN_QI = { 寅午戌: '辰', 申子辰: '戌', 巳酉丑: '未', 亥卯未: '丑' }

const LUCUN = { 甲: '寅', 乙: '卯', 丙: '巳', 戊: '巳', 丁: '午', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' }
const LUCUN_QK = { 甲: '甲', 乙: '乙', 丙: '丙戊', 戊: '丙戊', 丁: '丁己', 己: '丁己', 庚: '庚', 辛: '辛', 壬: '壬', 癸: '癸' }
// 魁钺:本书「甲戊庚牛羊,乙己鼠猴乡,六辛逢虎马,壬癸兔蛇藏,丙丁猪鸡位」(底本「免」「狗」2026-12-28 据南阳堂刊本改),先魁后钺,照书;他本「六辛逢马虎」不写死在这里——
// 在规则表 kuiyue.variants,调用方以 anxing(input, { variants: { kuiyue } }) 传入
const KUIYUE = { 甲: ['丑', '未'], 戊: ['丑', '未'], 庚: ['丑', '未'], 乙: ['子', '申'], 己: ['子', '申'], 辛: ['寅', '午'], 壬: ['卯', '巳'], 癸: ['卯', '巳'], 丙: ['亥', '酉'], 丁: ['亥', '酉'] }
const KUIYUE_QK = { 甲: '甲戊庚', 戊: '甲戊庚', 庚: '甲戊庚', 乙: '乙己', 己: '乙己', 辛: '辛', 壬: '壬癸', 癸: '壬癸', 丙: '丙丁', 丁: '丙丁' }
const JIELU = { 甲: ['申', '酉'], 己: ['申', '酉'], 乙: ['午', '未'], 庚: ['午', '未'], 丙: ['辰', '巳'], 辛: ['辰', '巳'], 丁: ['寅', '卯'], 壬: ['寅', '卯'], 戊: ['子', '丑'], 癸: ['子', '丑'] }

// 四化(禄、权、科、忌),照本书「安禄权科忌四星变化诀」
export const SIHUA = {
  甲: ['廉贞', '破军', '武曲', '太阳'],
  乙: ['天机', '天梁', '紫微', '太阴'],
  丙: ['天同', '天机', '文昌', '廉贞'],
  丁: ['太阴', '天同', '天机', '巨门'],
  戊: ['贪狼', '太阴', '右弼', '天机'],
  己: ['武曲', '贪狼', '天梁', '文曲'],
  庚: ['太阳', '武曲', '太阴', '天同'],
  辛: ['巨门', '太阳', '文曲', '文昌'],
  壬: ['天梁', '紫微', '天府', '武曲'],
  癸: ['破军', '巨门', '太阴', '贪狼'],
}
const HUA = ['禄', '权', '科', '忌']

// 长生:火局寅、木局亥、水局申、金局巳、土局申起长生
const CHANGSHENG_QI = { 火: '寅', 木: '亥', 水: '申', 金: '巳', 土: '申' }

// 命主(按命宫地支)、身主(按生年地支)
const MINGZHU = { 子: '贪狼', 丑: '巨门', 亥: '巨门', 寅: '禄存', 戌: '禄存', 卯: '文曲', 酉: '文曲', 辰: '廉贞', 申: '廉贞', 巳: '武曲', 未: '武曲', 午: '破军' }
const MINGZHU_QK = { 子: '子', 丑: '丑亥', 亥: '丑亥', 寅: '寅戌', 戌: '寅戌', 卯: '卯酉', 酉: '卯酉', 辰: '辰申', 申: '辰申', 巳: '巳未', 未: '巳未', 午: '午' }
const SHENZHU = { 子: '火星', 午: '火星', 丑: '天相', 未: '天相', 寅: '天梁', 申: '天梁', 卯: '天同', 酉: '天同', 辰: '文昌', 戌: '文昌', 巳: '天机', 亥: '天机' }
const SHENZHU_QK = { 子: '子午', 午: '子午', 丑: '丑未', 未: '丑未', 寅: '寅申', 申: '寅申', 卯: '卯酉', 酉: '卯酉', 辰: '辰戌', 戌: '辰戌', 巳: '巳亥', 亥: '巳亥' }

/** 纳音:干支 → { name, wuxing, head }(head = 该组头一个干支,作规则表 quotes 的键) */
export function nayinOf(gz) {
  const i = JIAZI.indexOf(gz)
  if (i < 0) throw new RangeError(`不是合法干支: ${gz}`)
  const k = Math.floor(i / 2)
  const name = NAYIN[k]
  return { name, wuxing: name[name.length - 1], head: JIAZI[k * 2] }
}

/**
 * 按局安紫微(通行算法):日数补到能被局数整除,商从寅起数;补的数为奇数则退、偶数则进。
 * @returns {{ pos:number, q:number, k:number }} pos = 紫微所在地支下标
 */
export function ziweiPos(n, day) {
  let k = 0
  while ((day + k) % n) k++
  const q = (day + k) / n
  const pos = m12(2 + q - 1 + (k % 2 ? -k : k))
  return { pos, q, k }
}

/** 天府:与紫微以寅申为轴对称(通行法) */
export const tianfuPos = (ziwei) => m12(4 - ziwei)

// 时辰:接受「子」或 0–11
function hourIndex(h) {
  if (typeof h === 'number' && Number.isInteger(h) && h >= 0 && h < 12) return h
  const i = ZHI.indexOf(typeof h === 'string' ? h.replace(/时$/, '') : '')
  if (i < 0) throw new RangeError(`不是时辰: ${h}`)
  return i
}

/**
 * 安十二宫诸星。
 * @param {{yearGan:string, yearZhi:string, month:number, leap?:boolean, day:number, hour:string|number, gender:'男'|'女'}} input
 *   农历年干支、农历月(1–12)、是否闰月、农历日(1–30)、时辰、性别
 * @param {{ variants?: { kuiyue?: { id:string, label:string, place:Object<string,[string,string]> } } }} [opts]
 *   异文读法:取规则表该条 variants 里的一组原样传入(如魁钺「他本」)。不传即照本书。
 *   用到异文的那一步另记 step.variant = 该组 id,basis 后缀「(他本)」;qk 仍指本书那一句。
 */
export function anxing(input, opts = {}) {
  const { yearGan, yearZhi, month, day, gender } = input || {}
  const leap = !!input?.leap
  if (!GAN.includes(yearGan)) throw new RangeError(`不是天干: ${yearGan}`)
  if (!ZHI.includes(yearZhi)) throw new RangeError(`不是地支: ${yearZhi}`)
  if (GAN.indexOf(yearGan) % 2 !== ZHI.indexOf(yearZhi) % 2) throw new RangeError(`干支阴阳不配: ${yearGan}${yearZhi}`)
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError(`月须为 1–12: ${month}`)
  if (!Number.isInteger(day) || day < 1 || day > 30) throw new RangeError(`日须为 1–30: ${day}`)
  if (gender !== '男' && gender !== '女') throw new RangeError(`性别须为「男」或「女」: ${gender}`)
  const h = hourIndex(input.hour)
  const yz = ZHI.indexOf(yearZhi)
  const yangYear = GAN.indexOf(yearGan) % 2 === 0
  const male = gender === '男'
  const shunNi = yangYear === male ? '阳男阴女' : '阴男阳女'   // 阳男、阴女同属一类
  const sanhe = SANHE[yearZhi]

  const steps = []
  const stars = Array.from({ length: 12 }, () => [])
  const step = (ruleId, result, basis, touched = [], qk) => {
    const s = { ruleId, result, basis, touched: touched.map(Z) }
    if (qk != null) s.qk = qk
    steps.push(s)
  }
  const put = (pos, name, rule) => { stars[m12(pos)].push({ name, kind: starKind(name), rule }) }

  // ── 闰月归月 ──
  const m = leap ? (month % 12) + 1 : month
  step('runyue', leap ? `闰${month}月按${m}月起` : `${month}月,非闰月`, leap ? `闰${month}月 → ${m}月` : `生月 ${month}`, [])

  // ── 命宫、身宫 ──
  const monthPos = m12(2 + m - 1)
  const ming = m12(monthPos - h)
  const shen = m12(monthPos + h)
  step('ming', `命宫在${Z(ming)}`, `自寅顺数到生月 ${m} 得${Z(monthPos)};于${Z(monthPos)}起子时,逆数到${ZHI[h]}时`, [ming])
  step('shen', `身宫在${Z(shen)}`, `于${Z(monthPos)}起子时,顺数到${ZHI[h]}时`, [shen])

  // ── 十二宫 ──
  const names = Array(12)
  for (let i = 0; i < 12; i++) names[m12(ming - i)] = PALACE_NAMES[i]
  step('gong12', `自命宫${Z(ming)}逆排十二宫`, `命宫在${Z(ming)},逆行`, Array.from({ length: 12 }, (_, i) => ming - i))

  // ── 宫干 ──
  const yinGanIdx = GAN.indexOf(YIN_GAN[yearGan])
  const gans = Array(12)
  for (let i = 0; i < 12; i++) gans[m12(2 + i)] = GAN[(yinGanIdx + i) % 10]
  step('gonggan', `寅宫起${YIN_GAN[yearGan]},顺排十二宫干`, `年干${yearGan}`, Array.from({ length: 12 }, (_, i) => 2 + i), WUHU_QK[yearGan])

  // ── 纳音、五行局 ──
  const mingGZ = gans[ming] + ZHI[ming]
  const ny = nayinOf(mingGZ)
  step('nayin', `命宫${mingGZ},纳音${ny.name}`, `命宫干支 ${mingGZ}`, [ming], ny.head)
  const n = JU[ny.wuxing]
  const ju = { name: JU_NAME[ny.wuxing], n, wuxing: ny.wuxing, nayin: ny.name }
  step('ju', `${ju.name}`, `纳音五行属${ny.wuxing}`, [], ny.wuxing)

  // ── 紫微(通行算法) ──
  const zw = ziweiPos(n, day)
  const zwQk = `${n}-${day}`
  step('ziwei', `紫微在${Z(zw.pos)}`,
    zw.k === 0
      ? `${day} 日 ÷ ${n} = ${zw.q},自寅数 ${zw.q} 位`
      : `${day} 日补 ${zw.k} 成 ${day + zw.k},÷ ${n} = ${zw.q},自寅数 ${zw.q} 位得${Z(2 + zw.q - 1)};补数 ${zw.k} 为${zw.k % 2 ? '奇,退' : '偶,进'} ${zw.k} 位`,
    [zw.pos], zwQk)
  put(zw.pos, '紫微', 'ziwei')

  // ── 紫微系(逆) ──
  const ZW_XI = [['天机', 1], ['太阳', 3], ['武曲', 4], ['天同', 5], ['廉贞', 8]]
  for (const [s, d] of ZW_XI) put(zw.pos - d, s, 'ziwei-xi')
  step('ziwei-xi', ZW_XI.map(([s, d]) => `${s}${Z(zw.pos - d)}`).join(' '), `紫微在${Z(zw.pos)},逆行`, ZW_XI.map(([, d]) => zw.pos - d))

  // ── 天府(通行:寅申为轴与紫微对称) ──
  const tf = tianfuPos(zw.pos)
  put(tf, '天府', 'tianfu')
  step('tianfu', `天府在${Z(tf)}`, `紫微在${Z(zw.pos)},寅申为轴取对称`, [tf])

  // ── 天府系(顺) ──
  const TF_XI = [['太阴', 1], ['贪狼', 2], ['巨门', 3], ['天相', 4], ['天梁', 5], ['七杀', 6], ['破军', 10]]
  for (const [s, d] of TF_XI) put(tf + d, s, 'tianfu-xi')
  step('tianfu-xi', TF_XI.map(([s, d]) => `${s}${Z(tf + d)}`).join(' '), `天府在${Z(tf)},顺行`, TF_XI.map(([, d]) => tf + d))

  // ── 时系 ──
  const chang = m12(10 - h), qu = m12(4 + h)
  put(chang, '文昌', 'changqu'); put(qu, '文曲', 'changqu')
  step('changqu', `文昌${Z(chang)} 文曲${Z(qu)}`, `${ZHI[h]}时:戌起子逆数、辰起子顺数`, [chang, qu])

  const jie = m12(11 + h), kong = m12(11 - h)
  put(kong, '天空', 'kongjie'); put(jie, '地劫', 'kongjie')
  step('kongjie', `地劫${Z(jie)} 天空${Z(kong)}`, `${ZHI[h]}时:亥起子,劫顺、空逆`, [jie, kong])

  const [huoQi, lingQi] = HUOLING_QI[sanhe]
  step('huoling-qi', `火星起${huoQi} 铃星起${lingQi}`, `生年${yearZhi},属${sanhe}`, [ZHI.indexOf(huoQi), ZHI.indexOf(lingQi)], sanhe)
  const huo = m12(ZHI.indexOf(huoQi) + h), ling = m12(ZHI.indexOf(lingQi) + h)
  put(huo, '火星', 'huoling-shi'); put(ling, '铃星', 'huoling-shi')
  step('huoling-shi', `火星${Z(huo)} 铃星${Z(ling)}`, `各于起宫起子时,顺数到${ZHI[h]}时`, [huo, ling])

  const taifu = m12(6 + h)
  put(taifu, '台辅', 'taifu')
  step('taifu', `台辅在${Z(taifu)}`, `午起子,顺数到${ZHI[h]}时`, [taifu])
  const feng = m12(2 + h)
  put(feng, '封诰', 'fenggao')
  step('fenggao', `封诰在${Z(feng)}`, `寅起子,顺数到${ZHI[h]}时`, [feng])

  // ── 月系 ──
  const fu = m12(4 + m - 1), bi = m12(10 - (m - 1))
  put(fu, '左辅', 'fubi'); put(bi, '右弼', 'fubi')
  step('fubi', `左辅${Z(fu)} 右弼${Z(bi)}`, `生月 ${m}:辰起正月顺数、戌起正月逆数`, [fu, bi])
  const xing = m12(9 + m - 1), yao = m12(1 + m - 1)
  put(xing, '天刑', 'xingyao'); put(yao, '天姚', 'xingyao')
  step('xingyao', `天刑${Z(xing)} 天姚${Z(yao)}`, `生月 ${m}:酉、丑各起正月顺数`, [xing, yao])

  // ── 日系 ──
  const tai = m12(fu + day - 1), zuo = m12(bi - (day - 1))
  put(tai, '三台', 'taizuo'); put(zuo, '八座', 'taizuo')
  step('taizuo', `三台${Z(tai)} 八座${Z(zuo)}`, `生日 ${day}:左辅宫起初一顺数、右弼宫起初一逆数`, [tai, zuo])

  // ── 年干系 ──
  const lu = ZHI.indexOf(LUCUN[yearGan])
  put(lu, '禄存', 'lucun')
  step('lucun', `禄存在${Z(lu)}`, `年干${yearGan}`, [lu], LUCUN_QK[yearGan])
  put(lu + 1, '擎羊', 'yangtuo'); put(lu - 1, '陀罗', 'yangtuo')
  step('yangtuo', `擎羊${Z(lu + 1)} 陀罗${Z(lu - 1)}`, `禄存在${Z(lu)},前一位擎羊、后一位陀罗`, [lu + 1, lu - 1])
  const kyVar = opts?.variants?.kuiyue
  const kyOver = kyVar?.place?.[yearGan]
  const [kui, yue] = (kyOver || KUIYUE[yearGan]).map((z) => ZHI.indexOf(z))
  put(kui, '天魁', 'kuiyue'); put(yue, '天钺', 'kuiyue')
  step('kuiyue', `天魁${Z(kui)} 天钺${Z(yue)}`, kyOver ? `年干${yearGan}(${kyVar.label})` : `年干${yearGan}`, [kui, yue], KUIYUE_QK[yearGan])
  if (kyOver) steps[steps.length - 1].variant = kyVar.id
  const jl = JIELU[yearGan].map((z) => ZHI.indexOf(z))
  for (const p of jl) put(p, '截路', 'jielu')
  step('jielu', `截路在${jl.map(Z).join('、')}`, `年干${yearGan}`, jl, WUHU_QK[yearGan])

  // ── 年支系 ──
  const ma = ZHI.indexOf(TIANMA[sanhe])
  put(ma, '天马', 'tianma')
  step('tianma', `天马在${Z(ma)}`, `生年${yearZhi},属${sanhe}`, [ma], sanhe)
  const ku = m12(6 - yz), xu = m12(6 + yz)
  put(ku, '天哭', 'kuxu'); put(xu, '天虚', 'kuxu')
  step('kuxu', `天哭${Z(ku)} 天虚${Z(xu)}`, `午起子年,哭逆、虚顺数到${yearZhi}`, [ku, xu])
  const long = m12(4 + yz), feng2 = m12(10 - yz)
  put(long, '龙池', 'longfeng'); put(feng2, '凤阁', 'longfeng')
  step('longfeng', `龙池${Z(long)} 凤阁${Z(feng2)}`, `辰起子年顺、戌起子年逆,数到${yearZhi}`, [long, feng2])
  const luan = m12(3 - yz), xi = m12(luan + 6)
  put(luan, '红鸾', 'luanxi'); put(xi, '天喜', 'luanxi')
  step('luanxi', `红鸾${Z(luan)} 天喜${Z(xi)}`, `卯起子年逆数到${yearZhi};天喜在对宫`, [luan, xi])

  // ── 年干支:旬中空亡 ──
  const yi = JIAZI.indexOf(yearGan + yearZhi)
  const xunHead = JIAZI[yi - (yi % 10)]
  const xk = [m12(ZHI.indexOf(xunHead[1]) + 10), m12(ZHI.indexOf(xunHead[1]) + 11)]
  for (const p of xk) put(p, '旬空', 'xunkong')
  step('xunkong', `旬空在${xk.map(Z).join('、')}`, `${yearGan}${yearZhi}属${xunHead}旬`, xk, xunHead)

  // ── 天伤天使(随命宫) ──
  const nupu = m12(ming - 7), jie2 = m12(ming - 5)
  put(nupu, '天伤', 'shangshi'); put(jie2, '天使', 'shangshi')
  step('shangshi', `天伤${Z(nupu)}(奴仆) 天使${Z(jie2)}(疾厄)`, `命宫在${Z(ming)}`, [nupu, jie2])

  // ── 四化 ──
  const hua = {}
  const huaPos = []
  SIHUA[yearGan].forEach((s, i) => {
    const p = stars.findIndex((list) => list.some((x) => x.name === s))
    const st = stars[p].find((x) => x.name === s)
    st.hua = HUA[i]
    hua[HUA[i]] = s
    huaPos.push(p)
  })
  step('sihua', SIHUA[yearGan].map((s, i) => `${s}化${HUA[i]}`).join(' '), `年干${yearGan}`, huaPos, yearGan)

  // ── 长生十二 ──
  const csStart = ZHI.indexOf(CHANGSHENG_QI[ny.wuxing])
  const csDir = male ? 1 : -1
  const changsheng = Array(12)
  for (let i = 0; i < 12; i++) changsheng[m12(csStart + csDir * i)] = CHANGSHENG[i]
  step('changsheng', `${ju.name}长生在${Z(csStart)},${male ? '顺' : '逆'}排`, `${gender}命`, [csStart], ny.wuxing)

  // ── 博士十二 ──
  const bsDir = shunNi === '阳男阴女' ? 1 : -1
  const boshi = Array(12)
  for (let i = 0; i < 12; i++) boshi[m12(lu + bsDir * i)] = BOSHI[i]
  step('boshi', `博士在${Z(lu)},${bsDir > 0 ? '顺' : '逆'}排`, `禄存在${Z(lu)};${yearGan}年${gender}命为${shunNi}`, [lu])

  // ── 大限 ──
  const dxStart = m12(ming + bsDir)
  const daxian = Array(12)
  for (let i = 0; i < 12; i++) daxian[m12(dxStart + bsDir * i)] = { from: n + 10 * i, to: n + 10 * i + 9 }
  step('daxian', `大限自${names[dxStart]}${Z(dxStart)}起,${bsDir > 0 ? '顺' : '逆'}行`, `${shunNi};命宫在${Z(ming)}`, [dxStart])
  step('daxian-sui', `头一限 ${n}–${n + 9} 岁`, `${ju.name},局数 ${n}`, [dxStart])

  // ── 小限 ──
  const xxStart = ZHI.indexOf(XIAOXIAN_QI[sanhe])
  const xxDir = male ? 1 : -1
  const xiaoxian = Array(12)
  for (let i = 0; i < 12; i++) xiaoxian[m12(xxStart + xxDir * i)] = i + 1
  step('xiaoxian', `小限一岁在${Z(xxStart)},${male ? '顺' : '逆'}行`, `生年${yearZhi},属${sanhe};${gender}命`, [xxStart], sanhe)

  // ── 命主、身主 ──
  const where = (s) => stars.findIndex((list) => list.some((x) => x.name === s))
  const mingzhu = MINGZHU[ZHI[ming]]
  step('mingzhu', `命主${mingzhu}(在${Z(where(mingzhu))})`, `命宫在${Z(ming)}`, [where(mingzhu)], MINGZHU_QK[ZHI[ming]])
  const shenzhu = SHENZHU[yearZhi]
  step('shenzhu', `身主${shenzhu}(在${Z(where(shenzhu))})`, `生年${yearZhi}`, [where(shenzhu)], SHENZHU_QK[yearZhi])

  const palaces = ZHI.map((zhi, i) => ({
    zhi, gan: gans[i], name: names[i],
    isMing: i === ming, isShen: i === shen,
    stars: stars[i], changsheng: changsheng[i], boshi: boshi[i],
    daxian: daxian[i], xiaoxian: xiaoxian[i],
  }))
  return {
    input: { yearGan, yearZhi, month, leap, day, hour: ZHI[h], gender },
    ...(kyVar ? { variants: { kuiyue: kyVar.id } } : {}),
    month: m, shunNi,
    palaces, mingGong: ZHI[ming], shenGong: ZHI[shen],
    ju, ziwei: ZHI[zw.pos], tianfu: ZHI[tf],
    sihua: hua, mingzhu, shenzhu,
    steps,
  }
}
