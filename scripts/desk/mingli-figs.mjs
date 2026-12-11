// 观象 · 书桌 —— 观数组「阅读主路径上的图」(docs/desk-mingli-interactive-design.md §4 第 1、2 条;格式 docs/desk-reading-spec.md §6.10)。
//   figs:读法包新根键(机算,真源里不许写)。一条 = 一枚图:
//     { ch, seg?, kit, s?, lit?, why, k }
//       ch  章号;seg 没有 = 章首「本章图」条上的一枚,有 = 这一段段尾的一枚「图」
//       kit 底座件名(KITS 的键,App 里 MingliKit 的件);s 初始状态(各件的参数,见 KITS);lit 高亮这几项
//       why 一句「为什么挂在这里」(≤ 12 字,只说是什么,不出断语);k 依据:章首的取自章题(或这一章原文),段尾的取自这一段原文,闸回查子串
//   规则要克制:章首只看章题(这一章确实以它为题)+ 短章(≤ 30 段)里段尾图的件;段尾只认「这一段本身就是一张表 / 一首口诀」,
//   每条都核规则(三刑口诀里的「寅刑巳」须真是三刑……),核不过的不挂。
// build-base 写 scripts/.cache/desk-base/<书>.figs.json,build-study 并进读法包的 figs 根键;闸 checkFigs 在 build-base 与 check-desk-study 两处。
import {
  GAN, ZHI, WUXING, JIAZI, SHISHEN_NAMES, CHANGSHENG, isValidGanZhi, nayin, shishen, ganWuxing,
  GAN_HE, ZHI_LIUHE, ZHI_SANHE, ZHI_SANHUI, ZHI_LIUCHONG, ZHI_XING, ZHI_LIUHAI, changsheng,
} from '../../src/features/shared/ganzhi/index.js'
import { HEX } from './mingli-gua.mjs'

const len = (s) => [...String(s)].length
const isGan = (c) => GAN.includes(c), isZhi = (c) => ZHI.includes(c), isWx = (c) => WUXING.includes(c)
const RELS = ['chong', 'liuhe', 'sanhe', 'sanhui', 'xing', 'hai']
const arrOf = (ok) => (v) => Array.isArray(v) && v.length > 0 && v.every(ok) && new Set(v).size === v.length
const bool = (v) => typeof v === 'boolean'
const rule = (v) => v === 0 || v === 1
const isGua = (v) => HEX.some((h) => h.name === v)

/** 件 → 认的参数(s 的键 → 合法与否)与 lit 里每一项合法与否。 */
export const KITS = {
  wuxing: { title: '五行环', s: { pick: isWx }, lit: isWx },
  shishen: { title: '十神盘', s: { day: isGan, pick: isGan }, lit: (x) => SHISHEN_NAMES.includes(x) || isGan(x) },
  zhi: { title: '支环', s: { show: arrOf((x) => RELS.includes(x)), among: arrOf(isZhi), pick: isZhi }, lit: isZhi },
  ganhe: { title: '天干五合', s: { pick: isGan }, lit: isGan },
  changsheng: { title: '长生轮', s: { gan: isGan, rule, compare: bool, pick: isZhi }, lit: isZhi },
  wangxiang: { title: '旺相轮', s: { month: isZhi, rule, pick: isWx }, lit: isWx },
  jiazi: { title: '甲子轮', s: { pick: isValidGanZhi, filter: isWx }, lit: isValidGanZhi },
  jieqi: { title: '节气年轮', s: { year: isValidGanZhi }, lit: () => false },
  canggan: { title: '藏干柱', s: { siling: bool, pick: isZhi }, lit: isZhi },
  qizhu: { title: '起柱演示', s: { hour: bool, gan: isGan }, lit: () => false },
  // 第 5 批:增删卜易的装卦分步(gua 本卦、bian 变卦、gan 日干起六神、step 停在哪一步)、梅花易数的起卦演算(ex 读法包 meihua 的第几例)
  zhuanggua: { title: '装卦分步', s: { gua: isGua, bian: isGua, gan: isGan, step: (v) => ZG_STEPS.includes(v) }, lit: () => false },
  qigua: { title: '起卦演算', s: { ex: (v) => Number.isInteger(v) && v >= 0 }, lit: () => false },
  // 第 5 批后半:神峰通考的病药结构(part 只看四病 / 四药,不写两样都看)、命理探原的起例演示(li 读法包 qili 的哪一种,ex 第几例)
  bingyao: { title: '病药', s: { part: (v) => v === 'bing' || v === 'yao' }, lit: () => false },
  qili: { title: '起例演示', s: { li: (v) => typeof v === 'string' && /^[a-z]+$/.test(v), ex: (v) => Number.isInteger(v) && v >= 0 }, lit: () => false },
}
/** 装卦分步的几步(App 的 ZhuangguaSteps 同名)。 */
export const ZG_STEPS = ['gong', 'najia', 'shiying', 'liuqin', 'liushen', 'bian']
export const HEAD_MAX = 3
/** 断语用字:我方写的 why 里不许有。 */
const VERDICT_RE = /[吉凶贵贱富贫寿夭祸福]|主[贵富]|必[发败]/

// ───────────────────────── 章题规则 ─────────────────────────
// 章题去掉「卷N · 」与序号(「十五、」「第十论」)再比。每条:re 命中章题 → 件 + 初始状态 + why。依据 k = 章题里命中的那几个字。
const SS_OF = { 伤官: ['伤官'], 食神: ['食神'], 正财: ['正财'], 偏财: ['偏财'], 财: ['正财', '偏财'], 正官: ['正官'], 偏官: ['七杀'], 七杀: ['七杀'],
  印绶: ['正印', '偏印'], 正印: ['正印'], 倒食: ['偏印', '食神'], 劫财: ['劫财'], 建禄月劫: ['比肩', '劫财'], 官杀: ['正官', '七杀'] }
const TITLE_RULES = [
  { re: /阴阳生死/, kit: 'changsheng', s: { compare: true }, why: '十二长生 · 两说' },
  { re: /生死所|寄生十二宫/, kit: 'changsheng', why: '十二长生' },
  { re: /旺相休囚|四时休王/, kit: 'wangxiang', why: '旺相休囚' },
  { re: /^(?:论)?月令$/, kit: 'wangxiang', why: '月令旺相' },
  { re: /人元司事/, kit: 'canggan', s: { siling: true }, why: '人元司令' },
  { re: /暗藏|藏遁/, kit: 'canggan', why: '地支藏干' },
  { re: /纳音|六十甲子/, kit: 'jiazi', why: '六十甲子 · 纳音' },
  { re: /遁月时/, kit: 'qizhu', why: '年上起月 · 日上起时' },
  { re: /四时节气/, kit: 'jieqi', why: '节气定月' },
  { re: /刑冲会合/, kit: 'zhi', s: { show: ['chong', 'xing', 'sanhe', 'liuhe'] }, why: '刑冲会合' },
  { re: /刑冲破合/, kit: 'zhi', s: { show: ['chong', 'xing', 'liuhe', 'hai'] }, why: '刑冲破合' },
  { re: /墓库刑冲/, kit: 'zhi', s: { show: ['chong', 'xing'], among: ['辰', '戌', '丑', '未'] }, why: '四库刑冲' },
  { re: /三刑|^论刑$/, kit: 'zhi', s: { show: ['xing'] }, why: '三刑' },
  { re: /六害|^论害$/, kit: 'zhi', s: { show: ['hai'] }, why: '六害' },
  { re: /冲击|冲破/, kit: 'zhi', s: { show: ['chong'] }, why: '六冲' },
  { re: /支元六合/, kit: 'zhi', s: { show: ['liuhe'] }, why: '六合' },
  { re: /支元三合/, kit: 'zhi', s: { show: ['sanhe'] }, why: '三合' },
  { re: /^方局$/, kit: 'zhi', s: { show: ['sanhe', 'sanhui'] }, why: '三合 · 三会' },
  { re: /^论合$/, kit: 'zhi', s: { show: ['liuhe', 'sanhe'] }, why: '支合' },
  { re: /^论合$|十干合|十干化气|合而不合|十干配合/, kit: 'ganhe', why: '天干五合' },
  { re: /五行生克|阴阳生克|^论相生$|^一者论相生$|^论相克$|五行生克赋/, kit: 'wuxing', why: '五行生克' },
  { re: /^五行总论$/, kit: 'wuxing', why: '五行生克' },
  { re: /^(?:论)?地支$/, kit: 'zhi', why: '十二支' },
  // 十神各论:本章那一神常亮(日主取甲,拨日主看它落到哪个干)
  { re: /^(?:论)?(伤官|食神|正财|偏财|财|正官|偏官|七杀|印绶|倒食|劫财|建禄月劫|官杀)(?:说|论|取运)?$/, kit: 'shishen', why: '十神', lit: (m) => SS_OF[m[1]] },
  // 穷通宝鉴各干章:一干逐月论,旺相轮拨月看这一行的旺衰
  { re: /^论([甲乙丙丁戊己庚辛壬癸])[木火土金水]$/, kit: 'wangxiang', why: '四时旺衰', s: (m) => ({ pick: ganWuxing(m[1]) }) },
]
// 第 5 批:两本卜筮书讲法则的章,挂各自的件(只认这两本书;依据 k 是章题里的字)。
// 增删:装卦分步停在这一章讲的那一步,例卦取这一章自己举的(浑天甲子章「天风姤」、六亲歌章「乾为天」、动变章「泽天夬变天风姤」、六神章「戊子日 剥之观」)。
// 梅花:起卦演算的示范版,用书中头一个该类的例子(年月日时 → 观梅;声音 / 物数 → 扣门;字 → 西林寺额;物卦 / 为人 → 老人;动物 → 牛)。
const BOOK_TITLE_RULES = {
  zengshan: [
    { re: /^八宫章$/, kit: 'zhuanggua', s: { gua: '乾', step: 'gong' }, why: '八宫定宫', k: '八宫' },
    { re: /^浑天甲子章$/, kit: 'zhuanggua', s: { gua: '姤', step: 'najia' }, why: '纳甲 · 浑天甲子', k: '浑天甲子' },
    { re: /^六亲歌章$/, kit: 'zhuanggua', s: { gua: '乾', step: 'liuqin' }, why: '装六亲', k: '六亲' },
    { re: /^世应章$/, kit: 'zhuanggua', s: { gua: '晋', step: 'shiying' }, why: '安世应', k: '世应' },
    { re: /^动变章$/, kit: 'zhuanggua', s: { gua: '夬', bian: '姤', step: 'bian' }, why: '动爻与变卦', k: '动变' },
    { re: /^六神章$/, kit: 'zhuanggua', s: { gua: '剥', bian: '观', gan: '戊', step: 'liushen' }, why: '按日干起六神', k: '六神' },
  ],
  meihua: [
    { re: /^(卦以八除|爻以六除|互卦起例|年月日时起例|自己占)$/, kit: 'qigua', ex: 'guanmei', why: '起卦演算 · 观梅' },
    { re: /^(物数占例|声音占例)$/, kit: 'qigua', ex: 'koumen', why: '起卦演算 · 扣门' },
    { re: /^(字占|一字占至十一字占)$/, kit: 'qigua', ex: 'xilin', why: '起卦演算 · 寺额' },
    { re: /^(为人占|物卦起例（端法后天起卦）)$/, kit: 'qigua', ex: 'laoren', why: '起卦演算 · 老人' },
    { re: /^占动物$/, kit: 'qigua', ex: 'niu', why: '起卦演算 · 牛鸣' },
  ],
  // 第 5 批后半:神峰第 9–11 篇(病药说、四病、四药)挂病药结构;探原卷二起例各篇挂各自的演示(k 取章题里的字)
  shenfeng: [
    { re: /^病药说类$/, kit: 'bingyao', why: '病药 · 四病四药', k: '病药' },
    { re: /^雕枯旺弱四病说类$/, kit: 'bingyao', s: { part: 'bing' }, why: '病药 · 四病', k: '四病' },
    { re: /^损益生长四药说类$/, kit: 'bingyao', s: { part: 'yao' }, why: '病药 · 四药', k: '四药' },
  ],
  tanyuan: [
    { re: /^推年法$/, kit: 'qili', li: 'nian' }, { re: /^推月法$/, kit: 'qili', li: 'yue' }, { re: /^推日法$/, kit: 'qili', li: 'ri' },
    { re: /^推时法$/, kit: 'qili', li: 'shi' }, { re: /^推大运法$/, kit: 'qili', li: 'dayun' }, { re: /^推命宫法$/, kit: 'qili', li: 'minggong' },
    { re: /^推小限法$/, kit: 'qili', li: 'xiaoxian' }, { re: /^推胎元法$/, kit: 'qili', li: 'taiyuan' }, { re: /^推息法$/, kit: 'qili', li: 'xi' },
    { re: /^推变法$/, kit: 'qili', li: 'bian' }, { re: /^推小运法$/, kit: 'qili', li: 'xiaoyun' },
    { re: /^补遗 · 心算命宫法$/, kit: 'qili', li: 'minggong', k: '心算命宫法' },
  ],
}

/** 章题去掉卷次与序号。 */
export const bareTitle = (t) => String(t || '').replace(/^卷[一二三四五六七八九十]+\s*·\s*/, '').replace(/^[一二三四五六七八九十]+、/, '')
  .replace(/^第[一二三四五六七八九十]+(?:者)?(?=论|释|辨|明|起)/, '').replace(/^[一二三四五六七八九十]+者/, '').trim()

// ───────────────────────── 段尾规则:这一段本身是一张表 / 一首口诀 ─────────────────────────
const NAYIN_NAMES = [...new Set(JIAZI.map(nayin))]
const JIEQI = ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒']
const uniq = (a) => [...new Set(a)]
const pairIn = (pairs, a, b) => pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
const ZR = `[${ZHI.join('')}]`, GR = `[${GAN.join('')}]`
const SEG_MAX = 600     // 一段太长就不是「一张表 / 一首口诀」了
const LEAD = 80         // 长段(> 200 字)须开头 80 字内就进了表 / 口诀:论到一半顺带列一句的不算

/** 一段 → 至多一枚段尾图(按下面的次序,先中先得)。返回 { kit, s?, lit?, why, k } 或 null。 */
export function segFig(o) {
  const f = segFig0(o)
  if (!f) return null
  const t = String(o)
  return len(t) > 200 && t.indexOf(f.k) > LEAD ? null : f
}
function segFig0(o) {
  const t = String(o || '')
  if (!t || len(t) > SEG_MAX) return null
  if (t.includes('【')) return null      // 渊海以【】括出命例四柱:那是论一个命例的段,不是表
  const all = (re) => [...t.matchAll(re)]
  // 十二长生的次第:五个两字阶段名(长生 沐浴 冠带 临官 帝旺)出现四个以上
  {
    const names = ['长生', '沐浴', '冠带', '临官', '帝旺'].filter((n) => t.includes(n)).sort((a, b) => t.indexOf(a) - t.indexOf(b))
    if (names.length >= 4) {
      const g = /([甲乙丙丁戊己庚辛壬癸])[木火土金水]?(?:长生|生)(?:在|于)?([子丑寅卯辰巳午未申酉戌亥])/.exec(t)
      const gan = g && changsheng(g[1], g[2]) === '长生' ? g[1] : null
      const lit = gan ? uniq(all(new RegExp(`(${ZR})`, 'g')).map((m) => m[1])) : []
      return { kit: 'changsheng', ...(gan ? { s: { gan } } : {}), ...(lit.length && lit.length < 12 ? { lit } : {}), why: '十二长生的次第', k: names[0] }
    }
  }
  // 地支藏干:「子宫癸水」「寅中甲丙戊」「丑藏己癸辛」——四支以上,且所举之干真在该支藏干里
  {
    const ms = all(new RegExp(`(${ZR})(?:宫|中|藏)(?:藏|有)?(${GR})`, 'g')).filter((m) => CANG(m[1]).includes(m[2]))
    const zs = uniq(ms.map((m) => m[1]))
    if (zs.length >= 4) return { kit: 'canggan', ...(zs.length < 12 ? { lit: zs } : {}), why: '地支藏干', k: ms[0][0] }
  }
  // 三刑口诀:「寅刑巳」「子刑卯」——真是三刑(同一刑里的两支);三条以上,或两条而全段不过 40 字(「卯刑子位子刑卯」)。
  // 长段里引一句「寅刑巳，巳刑申」的(论命例、论禄)不算口诀
  {
    const ms = all(new RegExp(`(${ZR})刑(${ZR})`, 'g')).filter((m) => ZHI_XING.some((x) => x.zhi.includes(m[1]) && x.zhi.includes(m[2])))
    const n = uniq(ms.map((m) => m[0])).length
    if (n >= 3 || (n >= 2 && len(t) <= 40)) return { kit: 'zhi', s: { show: ['xing'], among: uniq(ms.flatMap((m) => [m[1], m[2]])) }, why: '三刑', k: ms[0][0] }
  }
  // 六冲 / 六合 / 六害:成对的支,三对以上,且对得上规则
  for (const [kind, pairs, re, why] of [
    ['chong', ZHI_LIUCHONG, new RegExp(`(${ZR})(${ZR})(?:相)?冲`, 'g'), '六冲'],
    ['liuhe', ZHI_LIUHE.map((x) => x.pair), new RegExp(`(${ZR})(?:与)?(${ZR})(?:相)?合`, 'g'), '六合'],
    ['hai', ZHI_LIUHAI, new RegExp(`(${ZR})(${ZR})(?:相)?(?:害|穿)`, 'g'), '六害'],
  ]) {
    const ms = all(re).filter((m) => pairIn(pairs, m[1], m[2]))
    if (uniq(ms.map((m) => [m[1], m[2]].sort().join(''))).length >= 3) return { kit: 'zhi', s: { show: [kind] }, lit: uniq(ms.flatMap((m) => [m[1], m[2]])), why, k: ms[0][0] }
  }
  // 三合 / 三会:三支连写(申子辰、寅卯辰……)三组以上,且这一段在讲局 / 方本身(有「水局」「三合」「东方」「一气」这类字)——
  // 只拿三合三会当索引的神煞表(「寅午戌月丑，亥卯未月戌……」)、日时断语(「亥卯未年月，贵」)不算
  for (const [kind, groups, why, cue] of [
    ['sanhe', ZHI_SANHE, '三合局', /(?:申子辰|亥卯未|寅午戌|巳酉丑)[木火金水]?局|三合|生旺库|生旺墓/],
    ['sanhui', ZHI_SANHUI, '三会方', /三会|会方|之方|[东南西北]方|一气/],
  ]) {
    const hit = groups.map((g) => g.zhi.join('')).filter((s) => t.includes(s)).sort((a, b) => t.indexOf(a) - t.indexOf(b))
    if (hit.length >= 3 && cue.test(t)) return { kit: 'zhi', s: { show: [kind] }, why, k: hit[0] }
  }
  // 天干五合:「甲己合」「甲与己合」三对以上
  {
    const ms = all(new RegExp(`(${GR})(?:与)?(${GR})(?:之)?(?:相)?合`, 'g')).filter((m) => pairIn(GAN_HE.map((x) => x.pair), m[1], m[2]))
    if (uniq(ms.map((m) => [m[1], m[2]].sort().join(''))).length >= 3) return { kit: 'ganhe', why: '天干五合', k: ms[0][0] }
  }
  // 纳音:五个以上纳音名(纳音章里逐条讲一名、顺带提别的名的段不算)
  {
    const hit = NAYIN_NAMES.filter((n) => t.includes(n)).sort((a, b) => t.indexOf(a) - t.indexOf(b))
    if (hit.length >= 5) {
      const gz = uniq(all(new RegExp(`${GR}${ZR}`, 'g')).map((m) => m[0]).filter((g) => isValidGanZhi(g) && hit.includes(nayin(g))))
      return { kit: 'jiazi', ...(gz.length ? { lit: gz.slice(0, 24) } : {}), why: '纳音', k: hit[0] }
    }
  }
  // 十神对照:「甲见庚为七杀」三条以上,且照规则算得出
  {
    const ms = all(new RegExp(`(${GR})(?:见|遇|逢)(${GR})(?:为|是|曰)?(${SHISHEN_NAMES.join('|')}|偏官|枭神)`, 'g'))
      .filter((m) => { const want = m[3] === '偏官' ? '七杀' : m[3] === '枭神' ? '偏印' : m[3]; return shishen(m[1], m[2]) === want })
    if (ms.length >= 3) {
      const day = ms.map((m) => m[1]).sort((a, b) => ms.filter((x) => x[1] === b).length - ms.filter((x) => x[1] === a).length)[0]
      return { kit: 'shishen', s: { day }, lit: uniq(ms.map((m) => (m[3] === '偏官' ? '七杀' : m[3] === '枭神' ? '偏印' : m[3]))), why: '十神对照', k: ms[0][0] }
    }
  }
  // 旺相休囚:「木旺火相土死金囚水休」这样一串,五行四个以上、状态四种以上
  {
    const ms = all(/([木火土金水])(旺|相|休|囚|死)/g)
    if (uniq(ms.map((m) => m[1])).length >= 4 && uniq(ms.map((m) => m[2])).length >= 4) {
      const season = /[春夏秋冬]/.exec(t.slice(Math.max(0, ms[0].index - 12), ms[0].index + 4))?.[0]
      return { kit: 'wangxiang', ...(season ? { s: { month: { 春: '寅', 夏: '巳', 秋: '申', 冬: '亥' }[season] } } : {}), why: '旺相休囚', k: ms[0][0] }
    }
  }
  // 五虎遁 / 五鼠遁口诀
  {
    const m = /甲己之年丙作首|甲己之年起丙寅/.exec(t)
    if (m) return { kit: 'qizhu', s: { hour: false }, why: '五虎遁(年上起月)', k: m[0] }
    const h = /甲己还[加生]甲/.exec(t)
    if (h) return { kit: 'qizhu', s: { hour: true }, why: '五鼠遁(日上起时)', k: h[0] }
  }
  // 节气:六个以上节气名
  {
    const hit = JIEQI.filter((n) => t.includes(n)).sort((a, b) => t.indexOf(a) - t.indexOf(b))
    if (hit.length >= 6) return { kit: 'jieqi', why: '节气', k: hit[0] }
  }
  return null
}
const CANG_T = { 子: '癸', 丑: '己癸辛', 寅: '甲丙戊', 卯: '乙', 辰: '戊乙癸', 巳: '丙庚戊', 午: '丁己', 未: '己丁乙', 申: '庚壬戊', 酉: '辛', 戌: '戊辛丁', 亥: '壬甲' }
const CANG = (z) => [...(CANG_T[z] || '')]

/** 一本书的 figs。pack:书桌核心包({chapters:[{no,title,segs:[{o}]}]})。 */
export function deriveFigs(pack, extra = {}) {
  const out = []
  const exIndex = (id) => (extra.meihua || []).findIndex((e) => e.id === id)
  for (const c of pack.chapters || []) {
    const segs = c.segs || []
    const head = []
    const t = bareTitle(c.title)
    for (const r of BOOK_TITLE_RULES[pack.id] || []) {
      const m = r.re.exec(t)
      if (!m) continue
      if (r.kit === 'qigua') {
        const i = exIndex(r.ex)
        if (i >= 0) head.push({ ch: c.no, kit: 'qigua', s: { ex: i }, why: r.why, k: m[0] })
      } else if (r.kit === 'qili') {
        // 起例演示:读法包 qili 里有这一种才挂;why 用演示的题(「推大运 · 起运」),k 取章题里的字
        const d = (extra.qili?.demos || []).find((x) => x.key === r.li)
        if (d) head.push({ ch: c.no, kit: 'qili', s: { li: r.li }, why: d.title.length <= 16 ? d.title : '起例演示', k: r.k || m[0] })
      } else if (r.kit === 'bingyao') {
        if (extra.bolun?.bingyao) head.push({ ch: c.no, kit: 'bingyao', ...(r.s ? { s: r.s } : {}), why: r.why, k: r.k })
      } else head.push({ ch: c.no, kit: r.kit, s: r.s, why: r.why, k: r.k })
    }
    for (const r of TITLE_RULES) {
      const m = r.re.exec(t)
      if (!m || head.some((h) => h.kit === r.kit)) continue
      const s = typeof r.s === 'function' ? r.s(m) : r.s
      const lit = r.lit ? r.lit(m) : null
      head.push({ ch: c.no, kit: r.kit, ...(s ? { s } : {}), ...(lit ? { lit } : {}), why: r.why + (r.kit === 'shishen' && lit ? ' · ' + lit.join('、') : ''), k: m[0] })
    }
    const tail = []
    segs.forEach((sg, i) => {
      const f = segFig(sg.o)
      if (f) tail.push({ ch: c.no, seg: i, ...f })
    })
    // 短章(≤ 30 段)里段尾有图的件,章首也给一枚(依据取那一段的 k)
    if (segs.length <= 30) for (const f of tail) if (!head.some((h) => h.kit === f.kit)) { const { seg: _s, ...rest } = f; head.push({ ...rest, k: f.k }) }
    out.push(...head.slice(0, HEAD_MAX), ...tail)
  }
  return out
}

/** figs 的闸。pack:这本书的书桌核心包。核:件名、参数、lit 合法;落点在(章、段);依据 k 是章题 / 原文(段尾的是该段原文)子串;why 字数与断语;章首 ≤ HEAD_MAX、一段 ≤ 1。 */
export function checkFigs(figs, pack, extra = {}) {
  const errs = []
  if (!Array.isArray(figs)) return ['figs 须是数组']
  const head = new Map(), seg = new Set()
  figs.forEach((f, i) => {
    const w = `figs[${i}]`
    if (!f || typeof f !== 'object') { errs.push(`${w}:须是对象`); return }
    const kit = KITS[f.kit]
    if (!kit) { errs.push(`${w}:件「${f.kit}」不认识(只认 ${Object.keys(KITS).join(' / ')})`); return }
    for (const k of Object.keys(f)) if (!['ch', 'seg', 'kit', 's', 'lit', 'why', 'k'].includes(k)) errs.push(`${w}:不认识的键「${k}」`)
    if (f.s != null) {
      if (typeof f.s !== 'object' || Array.isArray(f.s)) errs.push(`${w}:s 须是对象`)
      else for (const [k, v] of Object.entries(f.s)) {
        if (!kit.s[k]) errs.push(`${w}:${f.kit} 不认参数「${k}」`)
        else if (!kit.s[k](v)) errs.push(`${w}:${f.kit}.${k} 的值 ${JSON.stringify(v)} 不合法`)
      }
    }
    if (f.kit === 'qigua' && !(extra.meihua || [])[f.s?.ex]) errs.push(`${w}:起卦演算指的第 ${f.s?.ex} 例不在读法包 meihua 里`)
    if (f.kit === 'zhuanggua' && !f.s?.gua) errs.push(`${w}:装卦分步须有 s.gua`)
    if (f.kit === 'bingyao' && !extra.bolun?.bingyao) errs.push(`${w}:病药件要读法包 bolun 的 bingyao`)
    if (f.kit === 'qili') {
      const d = (extra.qili?.demos || []).find((x) => x.key === f.s?.li)
      if (!d) errs.push(`${w}:起例演示指的「${f.s?.li}」不在读法包 qili 里`)
      else if (f.s.ex != null && !d.exs[f.s.ex]) errs.push(`${w}:起例「${f.s.li}」没有第 ${f.s.ex} 例`)
    }
    if (f.lit != null && !(Array.isArray(f.lit) && f.lit.length && f.lit.every(kit.lit))) errs.push(`${w}:lit ${JSON.stringify(f.lit)} 不合法`)
    if (typeof f.why !== 'string' || !f.why || len(f.why) > 16) errs.push(`${w}:why 须是 1–16 字`)
    else if (VERDICT_RE.test(f.why)) errs.push(`${w}:why 含断语用字`)
    const c = (pack?.chapters || []).find((x) => x.no === f.ch)
    if (!c) { errs.push(`${w}:书里没有第 ${f.ch} 章`); return }
    if (typeof f.k !== 'string' || !f.k) { errs.push(`${w}:缺依据 k`); return }
    if (f.seg != null) {
      const o = c.segs?.[f.seg]?.o
      if (!Number.isInteger(f.seg) || typeof o !== 'string') errs.push(`${w}:第 ${f.ch} 章没有第 ${f.seg} 段`)
      else if (!o.includes(f.k)) errs.push(`${w}:「${f.k}」不是第 ${f.ch} 章第 ${f.seg} 段原文的子串`)
      const key = `${f.ch}|${f.seg}`
      if (seg.has(key)) errs.push(`${w}:第 ${f.ch} 章第 ${f.seg} 段挂了不止一枚`)
      seg.add(key)
    } else {
      const text = (c.segs || []).map((s) => s.o || '').join('\n')
      if (!String(c.title || '').includes(f.k) && !text.includes(f.k)) errs.push(`${w}:「${f.k}」既不在第 ${f.ch} 章章题里,也不在这一章原文里`)
      const hs = head.get(f.ch) || []
      if (hs.includes(f.kit)) errs.push(`${w}:第 ${f.ch} 章章首同一件挂了两枚`)
      hs.push(f.kit); head.set(f.ch, hs)
      if (hs.length > HEAD_MAX) errs.push(`${w}:第 ${f.ch} 章章首超过 ${HEAD_MAX} 枚`)
    }
  })
  return errs
}

export { CHANGSHENG }
