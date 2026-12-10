// 观象 · 书桌:观数组底座件库(apps/desk/Desk/Reader/MingliKit)新补的几条规则的对拍夹具。
//   node scripts/desk/study/derive-mingli-kit-fixtures.mjs
// 规格 docs/desk-mingli-interactive-design.md §1-7、§2。写 apps/desk/DeskTests/Fixtures/mingli-kit-fixtures.json(幂等),
// Swift(DeskTests/MingliKitRulesTests)逐项比对 GanzhiRules / MingliTables 里的同名规则。
//
// 规则来源分三类,都不凭记忆:
//   · 站内规则层 src/features/shared/ganzhi/index.js 能直接算的(长生次第、旬空)——用站内函数 / 常量拼;
//   · 站内没有、书里有明文的(二十四节气的节与中气、三刑的方向、人元司令两表)——从站内 classics 的《三命通会》原文**解析**出来,
//     每条带 kw(原文精确子串),脚本先核 kw 在原段里;
//   · 旬空另核两处原文(《三命通会》「甲子旬中，戌亥为空亡」「甲辰旬以寅卯为空亡」)与推算一致。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as gz from '../../../src/features/shared/ganzhi/index.js'
import { JIE_OF_MONTH } from '../../../src/features/shared/ganzhi/calendar.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/mingli-kit-fixtures.json')
const { GAN, ZHI, JIAZI, CHANGSHENG } = gz
const sanming = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/mingli/classics/sanming.json'), 'utf8'))
const chapter = (title) => {
  const c = sanming.chapters.find((x) => x.title.includes(title))
  if (!c) throw new Error('三命通会找不到《' + title + '》')
  return c
}
const fail = (m) => { throw new Error(m) }
const MONTHS = ZHI.map((_, i) => ZHI[(i + 2) % 12]) // 寅起

// ——— 中文数字(一至三十)———
const DIGIT = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
function cnum(s) {
  if (s === '十') return 10
  const m = s.match(/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/)
  if (m) return (m[1] ? DIGIT[m[1]] : 1) * 10 + (m[2] ? DIGIT[m[2]] : 0)
  if (s.length === 1 && DIGIT[s]) return DIGIT[s]
  fail('认不得的数字:' + s)
}

// ——— 二十四节气:《三命通会·论人元司事》后表逐月以「立春雨水」「惊蛰春分」……起句 ———
const siling = chapter('论人元司事')
const silingText = siling.paragraphs.map((p) => p.original)
const PAIR_RE = /(立春雨水|惊蛰春分|清明谷雨|立夏小满|芒种夏至|小暑大暑|立秋处暑|白露秋分|寒露霜降|立冬小雪|大雪冬至|小寒大寒)，([^。]+)。/g
const pairs = []
silingText.forEach((t, pi) => { for (const m of t.matchAll(PAIR_RE)) pairs.push({ pair: m[1], body: m[2], para: pi }) })
if (pairs.length !== 12) fail('后表应有十二个月,得 ' + pairs.length)
const jieqi24 = pairs.flatMap((p, i) => {
  const jie = p.pair.slice(0, 2), qi = p.pair.slice(2)
  if (jie !== JIE_OF_MONTH[i]) fail(`第 ${i + 1} 月的节应为 ${JIE_OF_MONTH[i]},原文作 ${jie}`)
  return [
    { name: jie, kind: 'jie', monthZhi: MONTHS[i], kw: p.pair },
    { name: qi, kind: 'qi', monthZhi: MONTHS[i], kw: p.pair },
  ]
})

// ——— 人元司令两表 ———
// 底本的字讹照录在 kw 里,gan 给归正后的干,note 交代:前表「巳土」(未、丑二月,即己土)、后表「已土」「已」(即己)。
const FIX = { 巳: '己', 已: '己' }
const WX_OF = { 木: '木', 火: '火', 土: '土', 金: '金', 水: '水' }
function seg(raw, kwBase) {
  // raw:「艮土用事五日」「丙火长生五日」「巳土一十八日」「乙十八日」
  const m = raw.match(/^(.+?)(用事|长生|墓库)?([一二三四五六七八九十]+)日$/)
  if (!m) fail('认不得的司令段:' + raw)
  const name = m[1]
  let gan = null, wuxing = null, note = null
  const c0 = name[0]
  if (GAN.includes(c0)) gan = c0
  else if (FIX[c0]) { gan = FIX[c0]; note = `底本作「${c0}」` }
  if (name.length === 2) wuxing = WX_OF[name[1]] ?? fail('五行字:' + name)
  else if (gan) wuxing = gz.ganWuxing(gan)
  if (gan && wuxing !== gz.ganWuxing(gan)) fail(`${raw}:干与五行对不上`)
  if (!kwBase.includes(raw)) fail('kw 不在原文:' + raw)
  return { name, gan, wuxing, role: m[2] ?? null, days: cnum(m[3]), kw: raw, note }
}
// 前表:篇首一段「如正月建寅，寅中有艮土用事五日、丙火长生五日、甲木二十日；……」
const p0 = silingText[0]
const qian = []
for (const chunk of p0.split('；')) {
  const m = chunk.match(/建([子丑寅卯辰巳午未申酉戌亥])，\1中有?(.+)$/)
  if (!m) continue
  const body = m[2].replace(/。.*$/, '')
  qian.push({ zhi: m[1], segs: body.split('、').map((s) => seg(s, p0)) })
}
if (qian.map((x) => x.zhi).join('') !== MONTHS.join('')) fail('前表月序不对:' + qian.map((x) => x.zhi).join(''))
// 后表:「立春雨水，已土七日，丙火五日，甲木十八日。」
const hou = pairs.map((p, i) => ({ zhi: MONTHS[i], segs: p.body.split('，').map((s) => seg(s, silingText[p.para])) }))

// ——— 三刑的方向:《三命通会·论三刑》「寅刑巳」「巳刑申」「申刑寅」「丑刑戍」「戍刑未」「未刑丑」「子刑卯」「卯刑子」———
// 底本「戌」多作「戍」,kw 照录;from / to 给归正后的支。
const xingCh = chapter('论三刑')
const xingText = xingCh.paragraphs.map((p) => p.original).join('')
const XING = [['寅', '巳'], ['巳', '申'], ['申', '寅'], ['丑', '戌'], ['戌', '未'], ['未', '丑'], ['子', '卯'], ['卯', '子']]
const xing = XING.map(([a, b]) => {
  const kw = [a + '刑' + b, a.replace('戌', '戍') + '刑' + b.replace('戌', '戍')].find((k) => xingText.includes(k))
  if (!kw) fail(`论三刑里找不到「${a}刑${b}」`)
  // 与站内 ZHI_XING 的组对得上
  const grp = gz.ZHI_XING.find((x) => x.zhi.includes(a) && x.zhi.includes(b) && !x.self)
  if (!grp) fail(`${a}刑${b} 不在站内三刑表`)
  return { from: a, to: b, kw, group: grp.name }
})

// ——— 旬空:一旬十柱,地支走十位,剩下的两位即空(站内 JIAZI 推)———
const xunkong = JIAZI.map((g, i) => {
  const start = i - (i % 10)
  const z0 = ZHI.indexOf(JIAZI[start][1])
  return { ganzhi: g, xun: JIAZI[start], kong: [ZHI[(z0 + 10) % 12], ZHI[(z0 + 11) % 12]] }
})
const kong = (x) => xunkong.find((k) => k.xun === x).kong.join('')
const SAY = [['甲子', '甲子旬中，戌亥为空亡'], ['甲辰', '甲辰旬以寅卯为空亡']]
const allSan = sanming.chapters.flatMap((c) => c.paragraphs.map((p) => p.original)).join('\n')
for (const [x, s] of SAY) {
  if (!allSan.includes(s)) fail('三命通会里找不到:' + s)
  if (!s.includes(kong(x))) fail(`${x}旬推算得 ${kong(x)},与原文「${s}」不合`)
}

// ——— 十二长生的次第:每干从长生到养,依次落在哪一支(两说)———
const yangOf = (g) => GAN[GAN.indexOf(g) - (GAN.indexOf(g) % 2)]
const order = (f) => GAN.map((g) => ({ gan: g, order: CHANGSHENG.map((st) => ZHI.find((z) => f(g, z) === st)) }))
const changshengOrder = {
  tongxing: order((g, z) => gz.changsheng(g, z)),
  tongsheng: order((g, z) => gz.changsheng(yangOf(g), z)),
}

const fixture = {
  _doc: {
    jieqi24: '《三命通会·论人元司事》后表逐月起句「立春雨水」「惊蛰春分」……:前二字为节(与站内 JIE_OF_MONTH 逐一核对)、后二字为中气。',
    siling: '同篇两张司令表,照录不改:qian = 篇首一段(「寅中有艮土用事五日、丙火长生五日、甲木二十日」……),hou = 逐月一段(「立春雨水，已土七日……」)。days 为原文日数(有的月合计不是三十,照录);gan 为归正后的干(艮土、坤土无干),底本字讹记在 note。',
    xing: '《三命通会·论三刑》「寅刑巳」「巳刑申」「申刑寅」「丑刑戍(戌)」「戍刑未」「未刑丑」「子刑卯」「卯刑子」:from 刑 to。',
    xunkong: '一旬十柱(甲X 起),地支走过十位,余下两位为空(站内 JIAZI 推);甲子旬戌亥、甲辰旬寅卯另核《三命通会》原文。',
    changshengOrder: '每干从长生到养十二位依次所在之支;tongxing 用站内 changsheng(阳顺阴逆),tongsheng 用同五行阳干(阴阳同生同死)。',
  },
  jieqi24,
  siling: { qian, hou },
  xing,
  xunkong,
  changshengOrder,
}
fs.writeFileSync(OUT, JSON.stringify(fixture, null, 1) + '\n')
const sums = (t) => t.map((m) => m.zhi + m.segs.reduce((a, s) => a + s.days, 0)).join(' ')
console.log('写好 ' + path.relative(ROOT, OUT))
console.log('  节气 ' + jieqi24.length + ' · 三刑 ' + xing.length + ' · 旬空 ' + xunkong.length)
console.log('  前表合计 ' + sums(qian))
console.log('  后表合计 ' + sums(hou))
