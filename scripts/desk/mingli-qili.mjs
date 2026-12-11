// 观象 · 书桌 —— 观数组第 5 批后半:《命理探原》起例演示(docs/desk-mingli-interactive-design.md §5 探原一行;格式 docs/desk-reading-spec.md §6.13)。
//   qili:读法包新根键(机算 + 策展,真源里不许写)。{ demos: [...], vols: [...] }
//     demos  书中「怎么起」的篇,一篇一条:{ key, title, ch, rules: [{ seg, k, who? }], exs: [{ seg, k, in, out, rule?, note?, ... }] }
//              in 是书里这一例给的数(干支、月数、时支、几天几时……),out 是书里写出的结果;闸用下面的规则函数照书里的话重算,须与 out 相同,
//              且 out 写在 k 那句原文里。不接读者的生辰、不做输入器(书桌没有历法层);日数、时数一律用书里写出的。
//     vols   全书八卷存缺:{ juan, name, from?, to?, miss: [{ title, why }] }——章由章题「卷X · 」派生;缺篇照 scripts/sources/mingli/SOURCES.md
//            「节本缺了哪些篇」照录(节本只留篇名或整卷删去的)。
//   规则一律照书里的话(卷二起例),每一条挂原文;App 的 Model/QiliRules.swift 用同一口径现算、单测对拍(夹具 derive-qili-fixtures.mjs),
//   与站内 src/features/shared/ganzhi/ 同名的规则(monthGan 五虎遁、hourGan 五鼠遁)另行对拍。只排怎么起,不出判断。
import { GAN, ZHI, JIAZI, monthGan, hourGan, GAN_HE, ZHI_LIUHE } from '../../src/features/shared/ganzhi/index.js'

const zi = (z) => ZHI.indexOf(z), gi = (g) => GAN.indexOf(g)
const mod = (n, d) => ((n % d) + d) % d
export const shiftGZ = (gz, n) => JIAZI[mod(JIAZI.indexOf(gz) + n, 60)]
/** 正月 = 寅(1)…… 十二月 = 丑(12)。 */
export const monthZhi = (m) => ZHI[mod(m + 1, 12)]
/** 寅一、卯二……丑十二(《心算命宫法》的数)。 */
export const xinNum = (z) => mod(zi(z) - 2, 12) + 1
export const fromXin = (n) => ZHI[mod(n + 1, 12)]

const ZH = '〇一二三四五六七八九'
/** 汉字数(< 1000):十、三十、三百一十。 */
export function zhNum(n) {
  if (n < 10) return ZH[n]
  if (n < 20) return '十' + (n % 10 ? ZH[n % 10] : '')
  if (n < 100) return ZH[Math.floor(n / 10)] + '十' + (n % 10 ? ZH[n % 10] : '')
  const h = Math.floor(n / 100), r = n % 100
  return ZH[h] + '百' + (r === 0 ? '' : r < 10 ? '〇' + ZH[r] : (r < 20 ? '一' : '') + zhNum(r))
}

// ───────────────────────── 规则(照卷二起例) ─────────────────────────
/** 推年 · 掌上捷法:今年干支、岁数 → 生年(一岁即今年,十年一跳)。 */
export const yearByAge = (now, age) => shiftGZ(now, -(age - 1))
/** 推年 · 立春为界:{m, d, h} 比先后(同一时辰算已交)。正月立春而生在其前 → 上一年;十二月立春而生在其后 → 下一年。 */
export function yearByLichun(year, birth, lichun) {
  const key = (x) => x.m * 10000 + x.d * 100 + zi(x.h)
  const after = key(birth) >= key(lichun)
  if (lichun.m === 1 && !after) return shiftGZ(year, -1)
  if (lichun.m === 12 && after) return shiftGZ(year, 1)
  return year
}
/** 推月:年干遁月(五虎遁),m 为月数(已按节定好、已按立春定好年)。 */
export const monthPillar = (yearGan, m) => monthGan(yearGan, monthZhi(m)) + monthZhi(m)
/** 推日:历书载某日干支,顺数到生日。 */
export const dayByCount = (base, from, to) => shiftGZ(base, to - from)
/** 推时:日干遁时(五鼠遁)。 */
export const hourPillar = (dayGan, hz) => hourGan(dayGan, hz) + hz
/** 推大运:阳男阴女顺、阴男阳女逆;从月柱起一步一柱。 */
export const dayunForward = (yearGan, male) => (gi(yearGan) % 2 === 0) === male
export const dayunList = (month, forward, n = 8) => Array.from({ length: n }, (_, i) => shiftGZ(month, forward ? i + 1 : -(i + 1)))
/** 起运岁:实历几天几时(时可负 = 欠),三日为一岁、一日 = 四月 = 一百二十天、一时 = 十天;
 *  取最近的整岁(至少一岁),零为多、借为欠(原书四例都这么写)。→ { years, rem(天,负 = 欠), text } */
export function qiyun(days, shi) {
  const t = days * 12 + shi                // 合成「时」:一岁 = 三日 = 三十六时
  const years = Math.max(1, Math.round(t / 36))
  const rem = (t - years * 36) * 10
  return { years, rem, text: zhNum(years) + '岁' + (rem === 0 ? '' : (rem < 0 ? '欠' : '多') + zhNum(Math.abs(rem)) + '天') }
}
/** 推命宫 · 手掌法:子位起正月逆数到生月,以生时加临其上顺数到卯,卯所临之位即命宫;干以年干遁(五虎遁)。 */
export const palmMonthPos = (m) => ZHI[mod(1 - m, 12)]          // 正月在子,二月在亥……
export function minggongPalm(m, hz) {
  const pos = zi(palmMonthPos(m))
  return ZHI[mod(pos + (zi('卯') - zi(hz)), 12)]
}
/** 推命宫 · 心算法:月数 + 时数(寅一……丑十二),不满十四补到十四、满十四补到二十六,所补之数即宫。 */
export function minggongXin(m, hz) {
  const s = m + xinNum(hz)
  return fromXin(s < 14 ? 14 - s : 26 - s)
}
export const palaceGZ = (yearGan, z) => monthGan(yearGan, z) + z
/** 推小限 · 手掌法:生年支加于命宫,逆数到流年支,流年支所临之位即小限;干以流年干遁。 */
export function xiaoxianPalm(mg, yz, lz) { return ZHI[mod(zi(mg) - (zi(lz) - zi(yz)), 12)] }
/** 推小限 · 心算法:命宫数 + 生年数 − 流年数,不足加十二、过十二减十二。 */
export function xiaoxianXin(mg, yz, lz) {
  let n = xinNum(mg) + xinNum(yz) - xinNum(lz)
  while (n < 1) n += 12
  while (n > 12) n -= 12
  return fromXin(n)
}
/** 推胎元:月干前一位,月支前三位(俞曲园《游艺录》);《三命通会》说以当生前三百日(五个六十日)为受胎之日,即生日干支。 */
export const taiyuan = (month) => GAN[mod(gi(month[0]) + 1, 10)] + ZHI[mod(zi(month[1]) + 3, 12)]
export const taiyuanSanming = (day) => day
const heGan = (g) => GAN_HE.find((h) => h.pair.includes(g)).pair.find((x) => x !== g)
const heZhi = (z) => ZHI_LIUHE.find((h) => h.pair.includes(z)).pair.find((x) => x !== z)
/** 推息:日干所合、日支所合。推变:时干所合、时支所合。 */
export const heOf = (gz) => heGan(gz[0]) + heZhi(gz[1])
/** 推小运:由生时起,一岁一位,阳男阴女顺、阴男阳女逆。 */
export const xiaoyunList = (hour, forward, n = 3) => Array.from({ length: n }, (_, i) => shiftGZ(hour, forward ? i + 1 : -(i + 1)))

/** 一例照规则重算。demo:所在那一条的 key;返回与 out 同形的结果。 */
export function compute(key, e) {
  const x = e.in
  switch (key) {
    case 'nian': return x.age != null ? yearByAge(x.now, x.age) : yearByLichun(x.year, x.birth, x.lichun)
    case 'yue': return monthPillar(x.yearGan, x.m)
    case 'ri': return dayByCount(x.base, x.from, x.to)
    case 'shi': return hourPillar(x.dayGan, x.h)
    case 'dayun': {
      const fw = dayunForward(x.yearGan, x.male)
      return { qi: qiyun(x.days, x.shi).text, yun: dayunList(x.month, fw) }
    }
    case 'minggong': {
      const z = minggongPalm(x.m, x.h)
      return palaceGZ(x.yearGan, z)
    }
    case 'xiaoxian': return palaceGZ(x.lnGan, xiaoxianPalm(x.mg, x.yz, x.lz))
    case 'taiyuan': return e.rule === 1 ? taiyuanSanming(x.day) : taiyuan(x.month)
    case 'xi': return heOf(x.day)
    case 'bian': return heOf(x.hour)
    case 'xiaoyun': return xiaoyunList(x.hour, x.forward)
    default: return null
  }
}

// ───────────────────────── 书中的例(策展;每个 k 闸回查) ─────────────────────────
const R = (seg, k, who) => ({ seg, k, ...(who ? { who } : {}) })
export const DEMOS = [
  { key: 'nian', title: '推年 · 立春为界', ch: 14,
    rules: [R(0, '以立春节为纲'), R(0, '在本年正月立春前生者，皆以上一年干支为主'), R(0, '在本年十二月立春后生者，皆以下一年干支为主'), R(2, '须用掌上捷法推之')],
    exs: [
      { seg: 2, k: '即知四十九岁为丁卯年也', in: { now: '乙卯', age: 49 }, out: '丁卯', rule: 3, title: '乙卯年 · 四十九岁' },
      { seg: 3, k: '即知七十一岁又为丙午年也', in: { now: '丙辰', age: 71 }, out: '丙午', rule: 3, title: '丙辰年 · 七十一岁' },
      { seg: 4, k: '当作乙巳年推', in: { year: '丙午', birth: { m: 1, d: 9, h: '巳' }, lichun: { m: 1, d: 9, h: '午' } }, out: '乙巳', rule: 1, title: '正月初九巳时' },
      { seg: 5, k: '即作丙午年推', in: { year: '丙午', birth: { m: 1, d: 9, h: '午' }, lichun: { m: 1, d: 9, h: '午' } }, out: '丙午', rule: 0, title: '正月初九午时' },
      { seg: 6, k: '作丁未年推', in: { year: '丙午', birth: { m: 12, d: 19, h: '戌' }, lichun: { m: 12, d: 19, h: '酉' } }, out: '丁未', rule: 2, title: '十二月十九戌时' },
      { seg: 7, k: '仍作为丙午年推', in: { year: '丙午', birth: { m: 12, d: 19, h: '申' }, lichun: { m: 12, d: 19, h: '酉' } }, out: '丙午', rule: 0, title: '十二月十九申时' },
    ] },
  { key: 'yue', title: '推月 · 年上起月', ch: 15,
    rules: [R(0, '由人生年遁月之干支为主，以节令为纲'), R(1, '甲己之年丙作首'), R(4, '甲己年正月起丙寅，乙庚之年正月起戊寅，丙辛之年正月起庚寅，丁壬之年正月起壬寅，戊癸之年正月起甲寅')],
    exs: [
      { seg: 6, k: '是丁年正月遁得壬寅也', in: { yearGan: '丁', m: 1 }, out: '壬寅', title: '丁卯年 · 正月' },
      { seg: 7, k: '以次顺数至十二月得己丑也', in: { yearGan: '乙', m: 12 }, out: '己丑', title: '作乙巳年 · 十二月' },
      { seg: 8, k: '是丙年正月遁得庚寅也', in: { yearGan: '丙', m: 1 }, out: '庚寅', title: '丙午年 · 正月' },
      { seg: 9, k: '是丁年正月遁得壬寅也', in: { yearGan: '丁', m: 1 }, out: '壬寅', title: '作丁未年 · 正月' },
      { seg: 10, k: '以次顺数至十二月遁得辛丑也', in: { yearGan: '丙', m: 12 }, out: '辛丑', title: '丙午年 · 十二月' },
    ] },
  { key: 'ri', title: '推日 · 历书顺数', ch: 16,
    rules: [R(0, '视历书所载某月初一某干支，十一某干支，二十一某干支')],
    exs: [
      { seg: 1, k: '历书载明正月初一丙辰，即知为丙辰矣', in: { base: '丙辰', from: 1, to: 1 }, out: '丙辰', title: '正月初一' },
      { seg: 2, k: '以次顺数至初九日，即知为乙丑矣', in: { base: '丁巳', from: 1, to: 9 }, out: '乙丑', title: '正月初九' },
      { seg: 3, k: '以次顺数至十九日，即知为庚午矣', in: { base: '壬戌', from: 11, to: 19 }, out: '庚午', title: '十二月十九' },
    ] },
  { key: 'shi', title: '推时 · 日上起时', ch: 17,
    rules: [R(0, '由人生日遁得生时之干支为主'), R(1, '甲己还生甲'), R(4, '甲己日起甲子时，乙庚日起丙子时，丙辛日起戊子时，丁壬日起庚子时，戊癸日起壬子时')],
    exs: [
      { seg: 5, k: '是丙日子时遁得戊子也', in: { dayGan: '丙', h: '子' }, out: '戊子', title: '丙辰日 · 子时' },
      { seg: 6, k: '以次顺数至午，遁得壬午也', in: { dayGan: '乙', h: '午' }, out: '壬午', title: '乙丑日 · 午时' },
      { seg: 7, k: '以次顺数至戌，遁得丙戌也', in: { dayGan: '庚', h: '戌' }, out: '丙戌', title: '庚午日 · 戌时' },
    ] },
  { key: 'dayun', title: '推大运 · 起运', ch: 18,
    rules: [R(0, '阳男阴女顺行，数之未来节，阴男阳女逆行，数之过去节，皆遇节而止'), R(0, '三日为一岁'), R(1, '以三日为一岁，六日为二岁，九日为三岁，三十日为十岁，有余为零，零即多也。不足当借，借即欠也'), R(0, '十年一易也')],
    exs: [
      { seg: 4, k: '始行辛卯', dk: '实历有十天欠三时', qk: '是为十岁欠三十天', yk: '初十辛卯 二十壬辰 三十癸巳 四十甲午 五十乙未 六十丙申 七十丁酉 八十戊戌',
        in: { yearGan: '丙', male: true, month: '庚寅', days: 30, shi: -3 }, out: { qi: '十岁欠三十天', yun: ['辛卯', '壬辰', '癸巳', '甲午', '乙未', '丙申', '丁酉', '戊戌'] },
        note: '原文作「实历有十天欠三时」;正月初九午时到二月初九卯时是三十天欠三时,折出的「十岁欠三十天」也是三十天的数,录文当脱一「三」字。', title: '阳男 · 丙午年' },
      { seg: 6, k: '始行癸卯', dk: '实历有三十天欠四时', qk: '是为十岁欠四十天', yk: '初十癸卯 二十甲辰 三十乙巳 四十丙午 五十丁未 六十戊申 七十己酉 八十庚戌',
        in: { yearGan: '丁', male: false, month: '壬寅', days: 30, shi: -4 }, out: { qi: '十岁欠四十天', yun: ['癸卯', '甲辰', '乙巳', '丙午', '丁未', '戊申', '己酉', '庚戌'] }, title: '阴女 · 作丁未年' },
      { seg: 9, k: '始行辛丑', dk: '实历有五时', qk: '是为一岁欠三百一十天', yk: '初一辛丑 十一庚子 廿一己亥 卅一戊戌 四一丁酉 五一丙申 六一乙未 七一甲午',
        in: { yearGan: '丁', male: true, month: '壬寅', days: 0, shi: 5 }, out: { qi: '一岁欠三百一十天', yun: ['辛丑', '庚子', '己亥', '戊戌', '丁酉', '丙申', '乙未', '甲午'] }, title: '阴男 · 丁卯年' },
      { seg: 11, k: '始行庚子', dk: '实历有三十天零五时', qk: '是为十岁多五十天', yk: '初十庚子 二十己亥 三十戊戌 四十丁酉 五十丙申 六十乙未 七十甲午 八十癸巳',
        in: { yearGan: '丙', male: false, month: '辛丑', days: 30, shi: 5 }, out: { qi: '十岁多五十天', yun: ['庚子', '己亥', '戊戌', '丁酉', '丙申', '乙未', '甲午', '癸巳'] }, title: '阳女 · 丙午年' },
    ] },
  { key: 'minggong', title: '推命宫 · 手掌与心算', ch: 23,
    rules: [R(0, '先由手掌之子位起正月，向亥逆数，至所生之月为止'), R(0, '再以所生之时，加临生月所临支位，以次顺数，至卯位为止，即以卯字所临手掌定位之支为某宫'), R(0, '欲知某宫之干，再以年干遁之'), R(11, '然古人谓交过中气，即作次月推')],
    xin: { ch: 82, seg: 0, k: '须以生月，（如过中气，作次月之数推。）生时之数合算，（寅一、卯二、辰三……丑十二）得十四为本位' },
    exs: [
      { seg: 10, k: '即以戊辰为宫', in: { yearGan: '甲', m: 3, h: '酉' }, out: '戊辰', title: '甲子年 · 三月酉时（俞曲园）' },
      { seg: 12, k: '即知为乙未宫也', mk: '推命宫须作正月', in: { yearGan: '丙', m: 1, h: '申' }, out: '乙未', title: '丙午年 · 十二月过大寒申时' },
    ] },
  { key: 'xiaoxian', title: '推小限', ch: 24,
    rules: [R(0, '以生年之支，加于命宫之上，以次逆数，至本流年岁支为止'), R(0, '欲知某限之干，再以本流年之干遁之')],
    xin: { ch: 82, seg: 0, k: '若推小限，须以命宫之数，与生年之数合算，再减本流年之数，即以所余之数为某限' },
    exs: [
      { seg: 1, k: '即知为丙戌限也', in: { mg: '未', yz: '午', lz: '卯', lnGan: '乙' }, out: '丙戌', title: '丙午命 · 乙未宫 · 乙卯年' },
    ] },
  { key: 'taiyuan', title: '推胎元 · 两说', ch: 26,
    rules: [R(0, '生月干前一位，支前三位即是', '俞曲园《游艺录》'), R(2, '以当生前三百日，为十月之气，乃是受胎之正', '《三命通会》'), R(4, '此二说俱有理由，合并录之')],
    exs: [
      { seg: 1, k: '如己巳月生，则胎元在庚申', in: { month: '己巳' }, out: '庚申', rule: 0, title: '己巳月' },
      { seg: 1, k: '壬午月生，则胎元在癸酉', in: { month: '壬午' }, out: '癸酉', rule: 0, title: '壬午月' },
      { seg: 3, k: '如甲子日生，即以甲子为受胎之日', in: { day: '甲子' }, out: '甲子', rule: 1, title: '甲子日（三命之说）' },
    ] },
  { key: 'xi', title: '推息', ch: 27,
    rules: [R(0, '取日主天干合处，地支合处即是', '《渊海子平》')],
    exs: [{ seg: 1, k: '即己丑是息', in: { day: '甲子' }, out: '己丑', title: '甲子日' }] },
  { key: 'bian', title: '推变', ch: 28,
    rules: [R(0, '取时上天干合处，时下地支合处即是', '《渊海子平》')],
    exs: [{ seg: 1, k: '即辛亥是变', in: { hour: '丙寅' }, out: '辛亥', title: '丙寅时' }] },
  { key: 'xiaoyun', title: '推小运', ch: 30,
    rules: [R(0, '小运之法本由时，阳男阴女顺相宜。阴男阳女随逆转，一位一岁不差移', '《星平会海》')],
    exs: [
      { seg: 1, k: '一岁即行乙丑，二岁丙寅，三岁丁卯', in: { hour: '甲子', forward: true }, out: ['乙丑', '丙寅', '丁卯'], title: '阳年男命 · 甲子时' },
      { seg: 1, k: '一岁即行癸亥，二岁壬戌，三岁辛酉', in: { hour: '甲子', forward: false }, out: ['癸亥', '壬戌', '辛酉'], title: '阳年女命 · 甲子时' },
    ] },
]
/** 没做成演示的起例(原文口径不明),书首页照实交代。 */
export const SKIPPED = [
  { title: '推通法', ch: 29, k: '假如甲子月寅时生，卯上安通，取甲己之年丙作首，即丁卯是通', why: '原文一例拿月干当年干遁，口径不明，不演示' },
]

// ───────────────────────── 全书八卷存缺 ─────────────────────────
/** 卷名(SOURCES.md 版本表:本原 / 起例 / 强弱 / 宜忌 / 化合刑冲 / 先贤名论 / 润德堂藏稿 / 星家十要);缺篇照 SOURCES.md「节本缺了哪些篇」。 */
const VOL_NAMES = ['本原', '起例', '强弱', '宜忌', '化合刑冲', '先贤名论', '润德堂藏稿', '星家十要']
const JUAN = ['卷一', '卷二', '卷三', '卷四', '卷五', '卷六', '卷七', '卷八']
const MISS = {
  卷五: [
    ...['论十干配合性情与十干合而不合', '论刑冲会合解法', '论合冲刑穿宜忌', '论行运喜忌', '论行运成格变格', '论支中喜忌逢运透清', '论宫分用神配六亲', '论女命']
      .map((title) => ({ title, why: '节本只留篇名' })),
    ...['定寅时法', '定日出日没时法', '定月出月入法', '看日定时法', '看月定时法'].map((title) => ({ title, why: '节本注「略」' })),
  ],
  卷六: ['子平源流考', '明通赋', '元理赋', '气象篇', '五行生克赋', '六神篇', '碧渊赋', '玄机赋', '形象论', '方局论', '八格论', '体用论', '清浊论',
    '真假论', '寒暖燥湿论', '论盖头', '论阴阳生克', '论十干有得时不旺失时不弱', '论外格取舍', '论时说拘泥格局', '论杂格', '论星辰无关格局']
    .map((title) => ({ title, why: '整卷删去' })),
  卷七: [{ title: '其余三十二造', why: '原有三十三造，只留一造' }],
  卷八: ['常变', '言语', '敦品', '廉洁', '勤勉', '警历', '治生', '济贫', '节义'].map((title) => ({ title, why: '星家十要只留「学问」' })),
}

export function deriveVols(pack) {
  return JUAN.map((juan, i) => {
    const chs = (pack.chapters || []).filter((c) => String(c.title || '').startsWith(juan + ' · ')).map((c) => c.no)
    return { juan, name: VOL_NAMES[i], ...(chs.length ? { from: Math.min(...chs), to: Math.max(...chs) } : {}), miss: MISS[juan] || [] }
  })
}

export function deriveQili(pack, notes = []) {
  const demos = []
  for (const d of DEMOS) {
    const errs = checkDemo(d, pack)
    if (errs.length) { notes.push(...errs); continue }
    demos.push(d)
  }
  return { demos, vols: deriveVols(pack), skipped: SKIPPED }
}

// ───────────────────────── 闸 ─────────────────────────
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const flat = (out) => (typeof out === 'string' ? [out] : Array.isArray(out) ? out : [out.qi, ...out.yun])
function checkDemo(d, pack) {
  const errs = []
  const w = `qili「${d.key}」`
  const c = (pack.chapters || []).find((x) => x.no === d.ch)
  if (!c) return [`${w}:没有第 ${d.ch} 章`]
  const seg = (s) => c.segs?.[s]?.o
  const has = (s, k, ww) => {
    const o = seg(s)
    if (typeof o !== 'string') errs.push(`${ww}:第 ${d.ch} 章没有第 ${s} 段`)
    else if (typeof k !== 'string' || !k || !o.includes(k)) errs.push(`${ww}:「${k}」不是第 ${d.ch} 章第 ${s} 段原文的子串`)
  }
  if (!d.title || [...d.title].length > 16) errs.push(`${w}:title 须是 1–16 字`)
  if (!(d.rules || []).length) errs.push(`${w}:至少一条规则原文`)
  d.rules.forEach((r, i) => has(r.seg, r.k, `${w}.rules[${i}]`))
  if (d.xin) {
    const o = (pack.chapters || []).find((x) => x.no === d.xin.ch)?.segs?.[d.xin.seg]?.o
    if (typeof o !== 'string' || !o.includes(d.xin.k)) errs.push(`${w}.xin:「${d.xin.k}」不在第 ${d.xin.ch} 章第 ${d.xin.seg} 段`)
  }
  if (!(d.exs || []).length) errs.push(`${w}:至少一例`)
  d.exs.forEach((e, i) => {
    const ww = `${w}.exs[${i}]`
    has(e.seg, e.k, ww)
    for (const f of ['dk', 'qk', 'yk', 'mk']) if (e[f] != null) has(e.seg, e[f], `${ww}.${f}`)
    if (e.rule != null && !d.rules[e.rule]) errs.push(`${ww}:rule ${e.rule} 不在规则里`)
    const got = compute(d.key, e)
    if (!same(got, e.out)) errs.push(`${ww}:照规则算得 ${JSON.stringify(got)},书里写 ${JSON.stringify(e.out)}`)
    // 书里写出的结果须在原文里:单值在 k 里;大运的起运岁在 qk、八步在 yk 里
    if (d.key === 'dayun') {
      if (!e.qk?.includes(e.out.qi)) errs.push(`${ww}:起运岁「${e.out.qi}」不在「${e.qk}」里`)
      if (e.out.yun.some((g) => !e.yk?.includes(g))) errs.push(`${ww}:大运八步不全在「${e.yk}」里`)
      // 日时:dk 里写的天数与时数(录文脱字的须写 note)
      const m = /(?:(\S+?)天)?(欠|零)?(\S+?)时/.exec(e.dk || '')
      if (!m) errs.push(`${ww}:dk「${e.dk}」认不出几天几时`)
      else {
        const zhn = (s) => [...Array(1000).keys()].find((n) => zhNum(n) === s.replace(/^实历有/, ''))
        const dd = m[1] ? zhn(m[1]) : 0, ss = zhn(m[3]) * (m[2] === '欠' ? -1 : 1)
        if (ss !== e.in.shi) errs.push(`${ww}:dk 的时数 ${ss} 与 in.shi ${e.in.shi} 不合`)
        if (dd !== e.in.days && !e.note) errs.push(`${ww}:dk 的天数 ${dd} 与 in.days ${e.in.days} 不合,须写 note 交代`)
      }
    } else for (const v of flat(e.out)) if (!e.k.includes(v)) errs.push(`${ww}:结果「${v}」不在「${e.k}」里`)
    if (e.note != null && (typeof e.note !== 'string' || [...e.note].length > 120)) errs.push(`${ww}:note 须是 ≤ 120 字`)
  })
  return errs
}

/** qili 的闸:每条演示照规则重算与书里写的相同、原文回查;存缺图的卷连续、章题对得上卷。 */
export function checkQili(q, pack) {
  const errs = []
  if (!q || typeof q !== 'object') return ['qili 须是对象']
  const keys = new Set()
  for (const d of q.demos || []) {
    if (keys.has(d.key)) errs.push(`qili:key「${d.key}」重复`)
    keys.add(d.key)
    if (!DEMOS.some((x) => x.key === d.key)) errs.push(`qili:不认识的演示「${d.key}」`)
    errs.push(...checkDemo(d, pack))
  }
  if ((q.demos || []).length < 6) errs.push('qili.demos 不足 6 条')
  if ((q.vols || []).length !== 8) errs.push('qili.vols 须是八卷')
  for (const [i, v] of (q.vols || []).entries()) {
    if (v.from != null) {
      for (let n = v.from; n <= v.to; n++) {
        const t = (pack.chapters || []).find((c) => c.no === n)?.title || ''
        if (!t.startsWith(v.juan + ' · ')) errs.push(`qili.vols[${i}]:第 ${n} 章「${t}」不属${v.juan}`)
      }
    }
    for (const m of v.miss || []) if (!m.title || [...m.title].length > 16 || !m.why || [...m.why].length > 16) errs.push(`qili.vols[${i}]:缺篇条目须有 title / why(各 ≤ 16 字)`)
  }
  for (const s of q.skipped || []) {
    const o = (pack.chapters || []).find((c) => c.no === s.ch)?.segs?.map((x) => x.o).join('\n') || ''
    if (!o.includes(s.k)) errs.push(`qili.skipped「${s.title}」:「${s.k}」不在第 ${s.ch} 章`)
  }
  return errs
}
