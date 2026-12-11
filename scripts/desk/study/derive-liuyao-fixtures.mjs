// 观象 · 书桌:观数组第 5 批(增删卜易卦例盘、梅花易数起卦演算)的对拍夹具。
//   node scripts/desk/study/derive-liuyao-fixtures.mjs
// 写 apps/desk/DeskTests/Fixtures/liuyao-fixtures.json(幂等),Swift(DeskTests/LiuyaoRulesTests)逐项比对 LiuyaoRules / MeihuaRules:
//   · hexagrams  站内引擎 src/features/yijing/engine 的 bagong(宫、代、世应)与 najia(纳干、纳支、五行、六亲),64 卦;
//   · tables     《增删卜易》全书装卦表(站内 classics 经 mingli-gua.mjs 解析,与读法包 guali 同一口径);Swift 从卦名 + 动爻排表逐项复现;
//   · known      站内引擎排出来与原文表不一致的各项(reproduce),每条写明原因——Swift 的不一致须与这张清单逐条相同;
//   · shenTable  从《六神章》原文的表读出的「日干 → 自初爻至上爻六神」;texts 规则落点所在段的原文(回查 kw);
//   · meihua     梅花易数书中占例按 mingli-meihua.mjs 算出的数与卦;meihuaSite 站内 meihua.js 的 qiGuaByTime / qiGuaByNumber 输出。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPalace } from '../../../src/features/yijing/engine/bagong.js'
import { getNajia } from '../../../src/features/yijing/engine/najia.js'
import { qiGuaByTime, qiGuaByNumber } from '../../../src/features/yijing/engine/meihua.js'
import { HEX, deriveGuali, reproduce, readShenTable } from '../mingli-gua.mjs'
import { EXAMPLES, compute } from '../mingli-meihua.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/liuyao-fixtures.json')
const toPack = (slug) => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/mingli/classics/${slug}.json`), 'utf8'))
  return { id: slug, chapters: d.chapters.map((c, i) => ({ no: i + 1, title: c.title, segs: c.paragraphs.map((p) => ({ o: p.original })) })) }
}
const zs = toPack('zengshan'), mh = toPack('meihua')
const TRI = { qian: '乾', dui: '兑', li: '离', zhen: '震', xun: '巽', kan: '坎', gen: '艮', kun: '坤' }

const hexagrams = HEX.map((h) => {
  const p = getPalace(h.binary)
  return { name: h.name, binary: h.binary, palace: p.palaceName, element: p.element, generation: p.generationIndex, shi: p.shi, ying: p.ying,
    najia: getNajia(h.binary).map((x) => ({ gan: x.gan, zhi: x.zhi, element: x.element, liuqin: x.liuqin })) }
})

const notes = []
const guali = deriveGuali(zs, notes)
const tables = guali.map((e) => ({ ch: e.ch, seg: e.seg, ben: e.ben, bian: e.bian ?? null, moving: e.moving, rows: e.rows, day: e.date?.day ?? null }))
const WHY = {
  '5:2': '《浑天甲子章》这张表只写各爻的支与五行(讲纳甲用),不标世应、六亲——原书写法,不是讹误',
  '20:10': '六神勾陈、螣蛇两位与本书《六神章》的表互换;这张表连六神取自维基录文(劝学网本此处是图片),属录入层与书中自定之表不合,引擎照《六神章》表',
  '20:13': '同上:六神勾陈、螣蛇两位与《六神章》表互换(维基录文)',
}
const known = reproduce(guali, { getPalace, getNajia }).flatMap((b) => {
  const why = WHY[`${b.ch}:${b.seg}`]
  if (!why) throw new Error(`第 ${b.ch} 章第 ${b.seg} 段复现不一致,没有写原因:${JSON.stringify(b.diffs)}`)
  return b.diffs.map((d) => ({ ch: b.ch, seg: b.seg, ...d, why }))
})

const c20 = zs.chapters.find((c) => c.no === 20)
const shenTable = readShenTable(c20.segs)
const texts = {}
for (const [ch, seg] of [[4, 6], [5, 0], [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [7, 0], [7, 1], [8, 3], [18, 0], [19, 1], [20, 0], [30, 0], [30, 1], [30, 2], [35, 0], [35, 1], [36, 0]]) {
  texts[`${ch}:${seg}`] = zs.chapters.find((c) => c.no === ch).segs[seg].o
}

const meihua = EXAMPLES.map((e) => {
  const r = compute(e)
  const t = (o) => (o.text ? o.text : o)
  return { id: e.id, up: e.up.map((p) => p.n), down: e.down.map((p) => p.n), add: !!e.add, extra: (e.extra || []).map((p) => p.n),
    upN: r.upN, downN: r.downN, yaoN: r.yaoN, upper: r.upper, lower: r.lower, dong: r.dong, ben: r.ben, bian: r.bian, hu: r.hu, ti: r.ti, yong: r.yong }
})
// 站内引擎:年月日时(观梅、牡丹)与两数(书里不加时的几例,另加一片网格)
const meihuaSite = [
  { kind: 'time', nianZhi: 5, yue: 12, ri: 17, shiZhi: 9 },
  { kind: 'time', nianZhi: 6, yue: 3, ri: 16, shiZhi: 4 },
  { kind: 'time', nianZhi: 1, yue: 1, ri: 6, shiZhi: 1 },
  { kind: 'time', nianZhi: 1, yue: 1, ri: 1, shiZhi: 3 },
  ...Array.from({ length: 12 }, (_, i) => ({ kind: 'time', nianZhi: (i * 5) % 12 + 1, yue: (i * 7) % 12 + 1, ri: (i * 11) % 30 + 1, shiZhi: (i * 3) % 12 + 1 })),
].map((x) => { const r = qiGuaByTime(x); return { ...x, upper: TRI[r.upper], lower: TRI[r.lower], dong: r.dongYao } })
for (let a = 1; a <= 17; a += 2) for (let b = 1; b <= 17; b += 3) {
  const r = qiGuaByNumber({ shu1: a, shu2: b })
  meihuaSite.push({ kind: 'number', a, b, upper: TRI[r.upper], lower: TRI[r.lower], dong: r.dongYao })
}

const out = { hexagrams, tables, known, shenTable, texts, meihua, meihuaSite }
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n')
console.log(`✓ ${path.relative(ROOT, OUT)}:64 卦 · 装卦表 ${tables.length} 张(不一致 ${known.length} 项,${new Set(known.map((k) => k.ch + ':' + k.seg)).size} 张)· 梅花 ${meihua.length} 例 + 站内 ${meihuaSite.length} 组`)
for (const n of notes) console.log('  · ' + n)
