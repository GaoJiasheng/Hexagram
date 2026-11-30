// 观象 · 书桌:干支规则引擎(apps/desk/Desk/Model/GanzhiRules.swift)的对拍夹具。
//   node scripts/desk/study/derive-ganzhi-fixtures.mjs
// 规格 docs/desk-reading-spec.md §6.4「规则引擎」。直接 import 站内规则层
// src/features/shared/ganzhi/index.js(与 calendar.js 的 JIE_OF_MONTH 常量;calendar.js 的历法库只在函数里懒加载,这里不触发),
// 把每一类的全量结果算成 apps/desk/DeskTests/Fixtures/ganzhi-fixtures.json(幂等),Swift 逐项比对。
//
// 站内引擎没有的三样(旺相休囚死、阴阳同生同死的长生、纳音五行)这里**只用站内的函数拼**,不另写表,
// 拼法逐条写进 _doc,并在报告里列为「站内无对应函数」。命例取自书桌内容包(loadBookPack)里的真实段落:
//   · 子平真诠:行文内嵌四柱,用站内 findPillars 现找;
//   · 滴天髓:段即命例(管线 mergeGanzhiRuns 合并的「四柱 + 大运」),结构真源取站内 classics 的 paragraph.pillars / dayun
//     (内容包段文与站内段文逐段一致,脚本先核)。另把全书每一段「是不是命例段、四柱与大运各是什么」整份列出,供 Swift 的段解析全书对拍。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadBookPack } from '../check-desk-study.mjs'
import * as gz from '../../../src/features/shared/ganzhi/index.js'
import { JIE_OF_MONTH } from '../../../src/features/shared/ganzhi/calendar.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/ganzhi-fixtures.json')
const { GAN, ZHI, WUXING, JIAZI } = gz

// ——— 基本属性 ———
const gan = GAN.map((c) => ({ char: c, wuxing: gz.ganWuxing(c), yinyang: gz.yinYang(c) }))
const zhi = ZHI.map((c) => ({ char: c, wuxing: gz.zhiWuxing(c), yinyang: gz.yinYang(c), cangGan: gz.cangGan(c) }))
const jiazi = JIAZI.map((g, i) => {
  const ny = gz.nayin(g)
  return { index: i, ganzhi: g, nayin: ny, nayinWuxing: ny.at(-1) }
})

// ——— 五行生克 ———
const wuxing = WUXING.map((w) => ({ wx: w, sheng: gz.shengOf(w), ke: gz.keOf(w), shengBy: gz.shengBy(w), keBy: gz.keBy(w) }))
const wuxingRelation = WUXING.flatMap((a) => WUXING.map((b) => ({ a, b, rel: gz.wuxingRelation(a, b) })))

// ——— 旺相休囚死(站内无函数;用 wuxingRelation 拼)———
// 《三命通会·论五行旺相休囚死并寄生十二宫》(sanming 卷二):「如春木旺,旺则生火……故火相……故水休……故金囚……春木尅土则死」——
//   当令者旺、令所生者相、生令者休、克令者囚、令所克者死。即 wuxingRelation(当令, 某行):同→旺、生→相、被生→休、被克→囚、克→死。
// 当令按月支,两说:
//   · liuyue:同篇「春木旺……夏火旺……六月土旺……秋金旺……冬水旺」—— 只未月(六月)土当令;辰、戌、丑各随本季(用站内 ZHI_SANHUI 的三会方)。
//   · siji:《珞琭子三命消息赋》注(luoluzi 卷上):「布木火水金以为四时,各旺七十二日,土旺四季,各旺十八日」—— 辰戌丑未皆土当令;
//     即当令 = 月支本身的五行(站内 zhiWuxing)。按月支只能到这一步,「十八日」的日界不在月支里。
const STATE = { 同: '旺', 生: '相', 被生: '休', 被克: '囚', 克: '死' }
const seasonOf = (z) => gz.ZHI_SANHUI.find((x) => x.zhi.includes(z)).fang
const lingOf = { liuyue: (z) => (z === '未' ? '土' : seasonOf(z)), siji: (z) => gz.zhiWuxing(z) }
const wangxiang = Object.fromEntries(Object.entries(lingOf).map(([k, f]) => [k,
  ZHI.map((z) => ({ zhi: z, ling: f(z), states: WUXING.map((w) => ({ wx: w, state: STATE[gz.wuxingRelation(f(z), w)] })) }))]))

// ——— 十神 ———
const shishen = GAN.flatMap((d) => GAN.map((o) => ({ day: d, other: o, name: gz.shishen(d, o) })))
const shishenKind = gz.SHISHEN_NAMES.map((n) => ({ name: n, kind: gz.shishenKind(n) }))

// ——— 十二长生 ———
// tongxing:站内 changsheng(gan, zhi),阳顺阴逆(《三命通会·论天干阴阳生死》)。
// tongsheng:站内无;《滴天髓阐微》任氏主「阴阳同生同死」—— 阴干与同五行阳干同一轮,即 changsheng(同五行阳干, zhi)。
const yangOf = (g) => GAN[GAN.indexOf(g) - (GAN.indexOf(g) % 2)]
const changsheng = {
  tongxing: GAN.flatMap((g) => ZHI.map((z) => ({ gan: g, zhi: z, stage: gz.changsheng(g, z) }))),
  tongsheng: GAN.flatMap((g) => ZHI.map((z) => ({ gan: g, zhi: z, stage: gz.changsheng(yangOf(g), z) }))),
}

// ——— 遁干 / 时辰 ———
const monthGan = GAN.flatMap((y) => ZHI.map((z) => ({ yearGan: y, monthZhi: z, gan: gz.monthGan(y, z) })))
const hourGan = GAN.flatMap((d) => ZHI.map((z) => ({ dayGan: d, hourZhi: z, gan: gz.hourGan(d, z) })))
const hourToZhi = Array.from({ length: 24 }, (_, h) => ({ hour: h, zhi: gz.hourToZhi(h) }))

// ——— 合冲刑害(表照录,另给两两判定全表)———
const pairs = (arr, f) => arr.flatMap((a) => arr.map((b) => ({ a, b, hit: f(a, b) })))
const hechong = {
  ganHe: gz.GAN_HE,
  liuhe: gz.ZHI_LIUHE.map((x) => ({ pair: x.pair, hua: x.hua, note: x.note ?? null })),
  sanhe: gz.ZHI_SANHE,
  sanhui: gz.ZHI_SANHUI,
  liuchong: gz.ZHI_LIUCHONG,
  xing: gz.ZHI_XING.map((x) => ({ zhi: x.zhi, name: x.name, self: !!x.self })),
  liuhai: gz.ZHI_LIUHAI,
  isGanHe: pairs(GAN, gz.isGanHe),
  isLiuhe: pairs(ZHI, gz.isLiuhe),
  isChong: pairs(ZHI, gz.isChong),
  isHai: pairs(ZHI, gz.isHai),
}

// ——— 节气定月:JIE_OF_MONTH[i] 起 ZHI[(i+2)%12] 月(calendar.js 注:「立春起寅月,其后每节换一月」)———
const jieqi = JIE_OF_MONTH.map((jie, i) => ({ jie, monthZhi: ZHI[(i + 2) % 12] }))

// ——— 命例 ———
const site = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/mingli/classics', id + '.json'), 'utf8'))
function aligned(id) {
  const book = loadBookPack(id)
  const s = site(id)
  book.chapters.forEach((c, ci) => c.segs.forEach((g, i) => {
    if (g.o !== s.chapters[ci].paragraphs[i].original) throw new Error(`${id} ${c.no}·${i} 内容包段文与站内不一致`)
  }))
  return { book, s }
}
const spread = (arr, n) => (arr.length <= n ? arr : Array.from({ length: n }, (_, k) => arr[Math.floor((k * arr.length) / n)]))

// 子平真诠:findPillars 现找(全书每段都列,含零命中段 —— Swift 的 findPillars 逐段对拍)
const zq = aligned('zhenquan')
// 夹具只收「PILLARS_RE 有匹配」的段(含匹配了却不合法、被滤掉的)+ 均匀抽 30 段无匹配的作反例
const allZq = []
zq.book.chapters.forEach((c) => c.segs.forEach((g, i) => {
  allZq.push({ ch: c.no, seg: i, text: g.o, hits: gz.findPillars(g.o).map((h) => ({ index: h.index, raw: h.raw, pillars: h.pillars })) })
}))
const reHit = (t) => [...t.matchAll(gz.PILLARS_RE)].length > 0
const findAll = [...allZq.filter((x) => reHit(x.text)), ...spread(allZq.filter((x) => !reHit(x.text) && x.text.length <= 200), 30)]
  .sort((a, b) => a.ch - b.ch || a.seg - b.seg)
const zqCases = findAll.flatMap((x) => x.hits.map((h) => ({ book: 'zhenquan', ch: x.ch, seg: x.seg, pillars: h.pillars })))

// 滴天髓:命例段 = 站内 paragraph.pillars / dayun
const dts = aligned('ditiansui')
const segCases = []
dts.book.chapters.forEach((c, ci) => c.segs.forEach((g, i) => {
  const p = dts.s.chapters[ci].paragraphs[i]
  segCases.push({ ch: c.no, seg: i, text: g.o, pillars: p.pillars ?? null, dayun: p.pillars ? (p.dayun ?? []) : null })
}))
// 夹具只收「去分隔后全是干支字」的段(段解析可能认错的全在这里)+ 均匀抽 40 段行文作反例,免得把全书正文搬进测试包
const GZCH = new RegExp(`^[${GAN.join('')}${ZHI.join('')}\\s、，,]+$`)
const candidates = segCases.filter((x) => GZCH.test(x.text))
const prose = spread(segCases.filter((x) => !GZCH.test(x.text) && x.text.length <= 200), 40)
const caseSegs = [...candidates, ...prose].sort((a, b) => a.ch - b.ch || a.seg - b.seg)
const dtsCases = segCases.filter((x) => x.pillars).map((x) => ({ book: 'ditiansui', ch: x.ch, seg: x.seg, pillars: x.pillars, dayun: x.dayun }))

const charts = [...spread(zqCases, 30), ...spread(dtsCases, 30)].map((c) => ({ ...c, chart: gz.analyzePillars(c.pillars) }))

const fixture = {
  _doc: {
    source: 'src/features/shared/ganzhi/index.js(站内规则层)+ calendar.js 的 JIE_OF_MONTH;命例段取书桌内容包 public/desk/v1(loadBookPack)',
    'gan[]': 'GAN 序;wuxing = ganWuxing,yinyang = yinYang(下标偶数为阳)',
    'zhi[]': 'ZHI 序;wuxing = zhiWuxing,yinyang = yinYang,cangGan = cangGan(本气、中气、余气;站内只此一表,无开关)',
    'jiazi[]': 'JIAZI(i → GAN[i%10]+ZHI[i%12]);nayin = nayin(gz);nayinWuxing = 纳音名末字(站内无函数,三十名末字恰为金木水火土之一)',
    'wuxing[]': 'shengOf(所生)/ keOf(所克)/ shengBy(生我者)/ keBy(克我者)',
    'wuxingRelation[]': 'wuxingRelation(a, b):a 对 b 为 同 / 生 / 克 / 被生 / 被克',
    wangxiang: '站内无函数。state = {同:旺, 生:相, 被生:休, 被克:囚, 克:死}[wuxingRelation(当令, wx)](《三命通会·论五行旺相休囚死》)。当令两说:liuyue = 同篇「六月土旺」,未月土、余月随 ZHI_SANHUI 三会方之季;siji = 《珞琭子三命消息赋》注「土旺四季,各旺十八日」,当令 = zhiWuxing(月支)',
    'shishen[]': 'shishen(日干, 他干);shishenKind = shishenKind(名):同 / 生 / 克 / 被克 / 被生',
    changsheng: 'tongxing = changsheng(gan, zhi)(站内,阳顺阴逆、火土同宫);tongsheng = changsheng(同五行之阳干, zhi)(站内无,《滴天髓阐微》任氏「阴阳同生同死」之说)',
    'monthGan[] / hourGan[] / hourToZhi[]': 'monthGan(年干, 月支) 五虎遁;hourGan(日干, 时支) 五鼠遁;hourToZhi(0–23)',
    hechong: 'GAN_HE / ZHI_LIUHE / ZHI_SANHE / ZHI_SANHUI / ZHI_LIUCHONG / ZHI_XING / ZHI_LIUHAI 照录;isGanHe / isLiuhe / isChong / isHai 两两全表。站内无「相破」,不列',
    'jieqi[]': 'JIE_OF_MONTH[i] → ZHI[(i+2)%12](立春寅月起,每节换一月)。只到对应表,不做历法',
    'findPillars[]': 'zhenquan 中凡 PILLARS_RE 有匹配的段(全收,含匹配而干支不合法被滤掉的)+ 均匀抽 30 段 ≤200 字无匹配段作反例:hits = findPillars(seg.o)(index 为 UTF-16 下标)',
    'caseSegs[]': 'ditiansui 中凡去分隔后全是干支字的段(全收)+ 均匀抽 40 段 ≤200 字的行文段作反例:站内 classics 的 paragraph.pillars / dayun(管线 mergeGanzhiRuns 合成);非命例段两者为 null',
    'charts[]': 'analyzePillars(pillars)(站内;长生用 tongxing)。zhenquan 30 例取 findPillars 命中均匀抽,ditiansui 30 例取命例段均匀抽;dayun 为原书所列大运,原样',
  },
  gan, zhi, jiazi, wuxing, wuxingRelation, wangxiang, shishen, shishenKind, changsheng,
  monthGan, hourGan, hourToZhi, hechong, jieqi,
  findPillars: findAll, caseSegs, charts,
}
fs.writeFileSync(OUT, JSON.stringify(fixture, null, 1) + '\n')
const n = (k) => (Array.isArray(fixture[k]) ? fixture[k].length : Object.values(fixture[k]).map((v) => v.length).join('+'))
console.log(`✓ ${path.relative(ROOT, OUT)}`)
console.log(`  caseSegs 其中全干支段 ${candidates.length}、行文反例 ${prose.length}`)
for (const k of ['gan', 'zhi', 'jiazi', 'wuxing', 'wuxingRelation', 'wangxiang', 'shishen', 'shishenKind', 'changsheng', 'monthGan', 'hourGan', 'hourToZhi', 'hechong', 'jieqi', 'findPillars', 'caseSegs', 'charts'])
  console.log(`  ${k}: ${n(k)}`)
console.log(`  zhenquan findPillars 命中 ${zqCases.length};ditiansui 命例段 ${dtsCases.length}(带大运 ${dtsCases.filter((c) => c.dayun.length).length})`)
