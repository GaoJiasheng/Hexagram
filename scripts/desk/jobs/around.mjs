#!/usr/bin/env node
// 命理那六样里推到别的书的几样(2026-12-28;规格 docs/desk-reading-spec.md §6.20–§6.23):
//   yao   周易一卦六爻从初走到上                       → scripts/authored/desk-learn/yao.json
//   cmp   同一句话、同一件事、同一个问题,几本书对着看   → scripts/authored/desk-learn/cmp.json
//   reads 十五套入门课:学完去读 + 这几本先读哪本       → scripts/authored/desk-learn/reads-<组>.json
//   needs 每章真正要先懂的概念                         → 并进 scripts/authored/desk-learn/needs.json
// 用法:around.mjs prep [kind] [从第几片起,0 起] | check <kind> <NNN> [out|rev|fin] | apply <kind> [--write]
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj, len } from './jobs-lib.mjs'
import { analyzePosition } from '../../../src/features/yijing/engine/positions.js'

const DIR = jobDir('around'), OUT = path.join(ROOT, 'scripts/authored/desk-learn')
const PUB = path.join(ROOT, 'public/desk/v1'), man = rj(path.join(PUB, 'manifest.json')), P = {}
export const GROUPS = 'laozhuang rujia yijing fajia bingjia mojia zongheng fo xin lixue wenti shici zhongyi chushi dao'.split(' ')
const info = (id) => man.books.find((x) => x.id === id)
const pack = (id) => (P[id] ||= rj(path.join(PUB, info(id).file)))
const chap = (id, ch) => pack(id).chapters.find((c) => c.no === ch)
const seg = (id, ch, s) => info(id) && chap(id, ch)?.segs?.[s]
const B = {}, base = (g) => (B[g] ||= rj(path.join(ROOT, `scripts/.cache/desk-base/${g}.base.json`)))
const H = (s) => (String(s || '').match(/[\u4e00-\u9fff]/g) || []).length
const HALF = /[,;:!?()"“”‘’]/
const nn = (i) => String(i + 1).padStart(3, '0')
const [cmd, kind, id, where = 'out'] = process.argv.slice(2)
const own = (e, tag, v, max) => { if (typeof v !== 'string' || !v) return e.push(`${tag} 缺`); if (len(v) > max) e.push(`${tag} 超 ${max} 字(现 ${len(v)})`); if (HALF.test(v)) e.push(`${tag} 有半角标点或弯引号`) }
const sub = (e, tag, at, k, min = 4, max = 44) => { const t = seg(at.book, at.ch, at.seg)?.o; if (typeof t !== 'string') return e.push(`${tag} 落点 ${at.book} ${at.ch}.${at.seg} 不在`); if (len(k) < min || len(k) > max) e.push(`${tag} 原话须 ${min}–${max} 字(现 ${len(k)})`); if (!t.includes(k)) e.push(`${tag}「${k}」不是 ${at.book} ${at.ch}.${at.seg} 原文的子串`) }

// —— 对着看:按话题分片,每片给几本主要的书;机器找得到的重出句列在输入里 ——
export const TOPICS = [
  ['寓言与故事:同一则故事在几本书里各怎么用', 'zhuangzi liezi hanfeizi zhanguoce shiji baiyujing mozi', 9],
  ['战国人物与说辞:同一件事,策士书与史书怎么记', 'zhanguoce shiji guwenguanzhi guiguzi hanfeizi changduanjing', 9],
  ['孔子与弟子:同一句话、同一件事在各书里的样子', 'lunyu mengzi xunzi liji shiji zhuangzi liezi', 9],
  ['引《诗》(一):同一句诗,原诗说什么、被引去说什么', 'shijing xunzi mengzi', 9],
  ['引《诗》(二):同一句诗,原诗说什么、被引去说什么', 'shijing daxue zhongyong xiaojing liji lunyu', 9],
  ['人性、教化与学习', 'mengzi xunzi chuanxilu xiangshan jinsilu yanshi sanzijing', 9],
  ['仁义、兼爱、孝与亲疏', 'lunyu mengzi mozi xiaojing liji xunzi zhuangzi', 9],
  ['礼乐与丧葬:该不该隆重', 'liji xunzi mozi lunyu zhuangzi hanfeizi', 8],
  ['法、术、势与君主', 'hanfeizi shenzi shangjunshu guanzi yinwenzi xunzi', 9],
  ['富国、农战与民:书里各要百姓做什么', 'guanzi shangjunshu mengzi mozi xunzi hanfeizi', 8],
  ['用兵(一):《孙子》的话在后来兵书里', 'sunzi wuzi simafa weiliaozi liutao weigongwendui', 9],
  ['用兵(二):将、势、奇正与打不打', 'sunzi sanlue liutao daodejing mozi changduanjing', 8],
  ['无为:老子的话被几家各自拿去', 'daodejing zhuangzi wenzi hanfeizi liezi guanzi', 9],
  ['生死、梦与齐物', 'zhuangzi liezi daodejing baopuzi xinjing jingangjing', 8],
  ['格物、致知、知行', 'daxue chuanxilu daxuewen jinsilu xiangshan zhongyong', 9],
  ['心与本心:儒释道各说的「心」', 'mengzi chuanxilu xiangshan tanjing zhuangzi xinjing weimojie', 9],
  ['空与相:佛经之间', 'xinjing jingangjing tanjing weimojie sishierzhang xinxinming zhengdaoge', 9],
  ['名与实、辩论', 'yinwenzi xunzi mozi zhuangzi hanfeizi lunyu', 7],
  ['天、命与人事', 'xunzi mozi lunyu mengzi yijing zhuangzi', 8],
  ['《周易》的话在别的书里', 'yijing xunzi liji cantongqi lunyu wenzi changduanjing', 8],
  ['处世格言:明清清言与先秦原话', 'caigentan weiluyehua xiaochuangyouji zengguang lunyu daodejing', 9],
  ['诗词曲里的同一处典故、同一个意象', 'tangshi300 songci300 songci-buyi yuanqu shijing', 9],
  ['蒙学一句话背后的那件事', 'sanzijing qianziwen youxueqionglin longwenbianying shiji zhanguoce lunyu', 9],
  ['古文名篇与它的出处、与它对话的篇', 'guwenguanzhi kewen shiji zhanguoce liji mengzi', 9],
  ['养生、气与形神:医书与道书怎么用同一个词(只比词义与说法,不谈治病)', 'suwen lingshu nanjing huangting baopuzi zhuangzi', 6],
  // —— 第二轮(2026-12-28 晚):补还没碰到、碰得少的书 ——
  ['坐忘、清静、定:几部道经怎么用同一个词', 'qingjingjing zuowanglun dingguanjing tianyinzi zhuangzi daodejing', 8],
  ['丹经怎么借《易》《老》的话(只讲文本与隐语,不讲工法)', 'cantongqi wuzhenpian huangting yinfujing yijing daodejing', 8],
  ['善恶有没有报应:各书怎么说(只讲书里的说法,不劝信)', 'ganyingpian zengguang mozi xunzi shiji yijiaojing', 8],
  ['佛教几部短经之间', 'yijiaojing badaren sishierzhang amituojing baiyujing weimojie', 8],
  ['医书之间:同一个词、同一句话(只比词义与说法,不谈治病用药)', 'shanghanlun jinkui suwen lingshu nanjing bencaojing', 8],
  ['开口说服人:鬼谷子与别家', 'guiguzi hanfeizi xunzi zhanguoce lunyu mengzi', 8],
  ['几本蒙书教同一件事', 'dizigui sanzijing qianziwen zengguang youxueqionglin xiaojing liji', 9],
  ['对韵书与故实书里的一句,原来是什么事', 'shenglvqimeng liwengduiyun longwenbianying baijiaxing tangshi300 shiji', 9],
  ['课本古文与别的书', 'kewen lunyu mengzi zhuangzi liezi shijing', 8],
  ['带兵的规矩:赏罚、军礼、选将', 'wuzi sanlue liutao simafa weiliaozi', 9],
  ['唐诗里的老话', 'tangshi300 shijing zhuangzi lunyu shiji', 9],
  ['宋词化用唐诗', 'songci300 songci-buyi tangshi300 shijing', 9],
  ['元曲翻旧案', 'yuanqu shiji zhuangzi tangshi300 songci300', 8],
  ['项羽、刘邦、韩信:史书、文章与诗词', 'shiji guwenguanzhi changduanjing tangshi300 yuanqu', 9],
  ['商鞅与吴起:功过各说', 'shiji hanfeizi shangjunshu zhanguoce guwenguanzhi', 8],
  ['屈原与贾谊', 'shiji guwenguanzhi kewen tangshi300 songci300 yuanqu', 8],
  ['《庄子》《列子》都讲的故事', 'zhuangzi liezi', 9],
  ['尧舜禅让与汤武:让出来的,打出来的', 'mengzi xunzi hanfeizi zhuangzi lunyu shiji', 9],
  ['交朋友', 'lunyu mengzi liji zhuangzi yanshi zengguang weiluyehua', 8],
  ['节俭、饮酒与吃穿', 'yanshi guwenguanzhi shijing hanfeizi mozi caigentan', 8],
  ['教孩子与一家人', 'yanshi mengzi zengguang liji jinsilu dizigui', 8],
  ['书该怎么读', 'yanshi jinsilu chuanxilu xiangshan weiluyehua xiaochuangyouji', 9],
  ['说不出来的道理:言与意', 'daodejing zhuangzi yijing tanjing weimojie liezi', 8],
  ['守中与变通', 'zhongyong mengzi lunyu chuanxilu jinsilu yijing', 8],
]
function grams(books, n = 7) {
  const m = new Map()
  for (const b of books) for (const c of pack(b).chapters) c.segs.forEach((s, i) => {
    const t = (s.o || '').replace(/[^\u4e00-\u9fff]/g, '')
    for (let j = 0; j + n <= t.length; j++) { const g = t.slice(j, j + n); let a = m.get(g); if (!a) m.set(g, a = []); if (!a.some((x) => x.b === b && x.c === c.no && x.i === i)) a.push({ b, c: c.no, i }) }
  })
  const out = new Map()
  for (const [g, a] of m) { if (new Set(a.map((x) => x.b)).size < 2 || a.length > 8) continue; const k = a.map((x) => `${x.b} ${x.c}.${x.i}`).join(' | '); const o = out.get(k); if (!o) out.set(k, { g, n: 1 }); else { o.n++; if (o.g.length < 24) o.g += g.at(-1) } }
  return [...out].sort((x, y) => y[1].n - x[1].n).slice(0, 60).map(([k, v]) => `${k}:重出约 ${v.n + n - 1} 字「${v.g}」`)
}

const study = (id) => { const f = path.join(ROOT, `scripts/.cache/desk-study/${id}.study.json`); return fs.existsSync(f) ? rj(f) : {} }
const known = (bs) => bs.flatMap((b) => (study(b).xrefs || []).filter((x) => x.to.book && x.to.book !== b && bs.includes(x.to.book)).map((x) => `${b} ${x.from.ch}.${x.from.seg ?? 0}「${x.from.k || ''}」→ ${x.to.book} ${x.to.ch}.${x.to.seg ?? 0}:${x.note || x.kind}`)).slice(0, 90)

if (cmd === 'prep') {
  for (const k of ['yao', 'cmp', 'reads', 'needs']) for (const d of ['in', 'out', 'rev', 'fin', 'tmp']) fs.mkdirSync(path.join(DIR, k, d), { recursive: true })
  const put = (k, i, txt, ids) => { if (kind && (k !== kind || i < +(id || 0))) return; fs.writeFileSync(path.join(DIR, k, 'in', nn(i) + '.txt'), txt); if (ids) wj(path.join(DIR, k, 'in', nn(i) + '.ids.json'), ids) }
  // 周易
  const gs = pack('yijing').chapters.filter((c) => c.kind === 'gua')
  for (let i = 0; i * 4 < gs.length; i++) {
    const L = []
    for (const c of gs.slice(i * 4, i * 4 + 4)) {
      L.push(`\n=== 第 ${c.no} 卦 ${c.title}(${c.gua.name},下${c.gua.lower}上${c.gua.upper},自下而上 ${c.gua.binary})`)
      for (let p = 1; p <= 6; p++) { const a = analyzePosition(p, c.gua.binary); L.push('  机算 ' + JSON.stringify(a)) }
      c.segs.forEach((s, j) => L.push(`[${j}]${s.label ? '(' + s.label + (s.line ? '·' + s.line : '') + ')' : ''} ${s.o}\n    译:${s.t || ''}`))
    }
    put('yao', i, L.join('\n') + '\n', gs.slice(i * 4, i * 4 + 4).map((c) => c.no))
  }
  // 对着看
  TOPICS.forEach(([t, bs, n], i) => { const a = bs.split(' '); put('cmp', i, `话题:${t}\n${i >= 25 ? `已经有的在 ${DIR}/cmp-existing.txt,先看,同一处同一意思的不要再写\n` : ''}要 ${n} 组左右(宁缺毋滥,够格的多就多两组)\n主要的书:${a.map((b) => `${b}《${info(b).title}》`).join('、')}(不够可以到别的书里找,命理类不收)\n书桌全部书:${man.books.filter((b) => b.base?.group !== 'mingli').map((b) => b.id + '《' + b.title + '》').join(' ')}\n\n机器找到的重出句(书 章.段;只是线索,一字不同的机器找不到,要自己翻):\n${grams(a).join('\n') || '(无)'}\n\n书桌里已有的跨书互见(也只是线索):\n${known(a).join('\n') || '(无)'}\n`, { topic: t, n }) })
  // 去读与先后
  const words = []
  GROUPS.forEach((g, i) => {
    const b = base(g), L = [`组:${g};书:${b.books.map((x) => `${x}《${info(x).title}》`).join('、')}`, `${b.course.length} 课:`]
    b.course.forEach((c, j) => L.push(`${j + 1}. ${c.title} —— ${c.note || ''} 课里的卡:${c.steps.filter((s) => s.concept).map((s) => b.concepts[s.concept]?.name).join('、')};课里已读的原文:${c.steps.filter((s) => s.at).map((s) => `${s.at.book} ${s.at.ch}.${s.at.seg}`).join('、')}`))
    for (const x of b.books) L.push(`\n${x}《${info(x).title}》${pack(x).chapters.length} 章:` + pack(x).chapters.map((c) => `${c.no}${c.title}`).join(' ').slice(0, 5000))
    put('reads', i, L.join('\n') + '\n', { g, lessons: b.course.length, books: b.books })
    fs.writeFileSync(path.join(DIR, `CONCEPTS-${g}.txt`), Object.values(b.concepts).map((c) => `${c.name}:${c.brief}`).join('\n') + '\n')
  })
  // 前置词
  const sh = []
  for (const g of GROUPS) {
    const b = base(g), terms = Object.values(b.concepts).map((c) => ({ n: c.name, w: [c.name, ...(c.aliases || [])].filter((w) => [...w].length >= 2 || c.name === w) }))
    let cur = null
    for (const x of b.books) for (const c of pack(x).chapters) {
      const t = c.segs.map((s) => s.o || '').join('\n'); if (H(t) < 12) continue
      if (!cur || cur.items.length >= 40) sh.push(cur = { g, items: [] })
      const hit = terms.map((y) => ({ n: y.n, c: y.w.reduce((a, w) => a + t.split(w).length - 1, 0) })).filter((y) => y.c).sort((a, z) => z.c - a.c).slice(0, 16)
      const mid = t.length > 600 ? t.slice(0, 280) + '……' + t.slice(Math.floor(t.length / 2), Math.floor(t.length / 2) + 140) : t.slice(0, 420)
      cur.items.push({ k: `${x}#${c.no}`, s: `\n== ${x}#${c.no} 《${info(x).title}》${c.title}(${H(t)} 字)\n文内出现:${hit.map((y) => y.n + y.c).join(' ') || '无'}\n${mid.replace(/\n/g, ' ')}` })
    }
  }
  sh.forEach((s, i) => put('needs', i, `组:${s.g}(卡名在 ${DIR}/CONCEPTS-${s.g}.txt)\n` + s.items.map((x) => x.s).join('\n') + '\n', { g: s.g, ks: s.items.map((x) => x.k) }))
  console.log('yao', Math.ceil(gs.length / 4), 'cmp', TOPICS.length, 'reads', GROUPS.length, 'needs', sh.length, '片', sh.reduce((a, s) => a + s.items.length, 0), '章')
  void words
}

function load(k, n, w) {
  const f = path.join(DIR, k, w, n + '.json'), e = [], ids = rj(path.join(DIR, k, 'in', n + '.ids.json'))
  if (!fs.existsSync(f)) return { e: [`没有 ${k}/${w}/${n}.json`] }
  let r; try { r = rj(f) } catch (x) { return { e: ['不是合法 JSON:' + x.message] } }
  if (k === 'yao') {
    for (const no of ids) {
      const x = (r.items || []).find((y) => y.ch === no), t = `第 ${no} 卦`; if (!x) { e.push('漏了 ' + t); continue }
      own(e, t + ' title', x.title, 12); own(e, t + ' say', x.say, 64)
      if (!['line', 'cases'].includes(x.shape)) e.push(t + ' shape 须 line / cases')
      const c = chap('yijing', no)
      if (!Array.isArray(x.steps) || x.steps.length !== 6) { e.push(t + ' steps 须 6 条'); continue }
      x.steps.forEach((s, i) => { own(e, `${t} ${i + 1} 爻 now`, s.now, 52); if (i) own(e, `${t} ${i + 1} 爻 turn`, s.turn, 44); const j = c.segs.findIndex((y) => y.line === i + 1 && y.label !== '象'); sub(e, `${t} ${i + 1} 爻`, { book: 'yijing', ch: no, seg: j }, s.k, 2, 24); s.seg = j })
      if (no <= 2) own(e, t + ' all', x.all, 52)
      if (!/^[\x20-\x7e]{120,900}$/.test(x.scene || '')) e.push(t + ' scene 须英文 120–900 字符')
      own(e, t + ' caption', x.caption, 44)
    }
  } else if (k === 'cmp') {
    const its = r.items || []; if (its.length < ids.n - 3) e.push(`只有 ${its.length} 组,要 ${ids.n} 组左右`)
    its.forEach((x, i) => {
      const t = `[${i}]`; own(e, t + ' title', x.title, 14); own(e, t + ' note', x.note, 90)
      if (!['differ', 'angle', 'copy', 'quote'].includes(x.kind)) e.push(t + ' kind 须 differ / angle / copy / quote')
      if (!Array.isArray(x.at) || x.at.length < 2 || x.at.length > 4) return e.push(t + ' at 须 2–4 处')
      if (new Set(x.at.map((a) => a.book)).size < 2) e.push(t + ' 须至少两本书')
      x.at.forEach((a, j) => { if (info(a.book)?.base?.group === 'mingli') e.push(t + ' 命理书不收'); own(e, `${t}〔${j}〕say`, a.say, 56); sub(e, `${t}〔${j}〕`, a, a.k) })
    })
  } else if (k === 'reads') {
    if (r.lessons?.length !== ids.lessons) e.push(`lessons 须 ${ids.lessons} 课`)
    ;(r.lessons || []).forEach((l, i) => { if (!Array.isArray(l) || l.length < 2 || l.length > 5) return e.push(`第 ${i + 1} 课须 2–5 段`); l.forEach((x, j) => { own(e, `第 ${i + 1} 课 ${j} why`, x.why, 44); if (!ids.books.includes(x.book)) e.push(`第 ${i + 1} 课 ${j} ${x.book} 不在本组`); sub(e, `第 ${i + 1} 课 ${j}`, x, x.k, 2, 30) }) })
    if (ids.books.length > 2) {
      const all = (r.road || []).flatMap((s) => s.books.map((b) => b.book)); if (all.length !== ids.books.length || new Set(all).size !== all.length || all.some((b) => !ids.books.includes(b))) e.push(`road 须本组 ${ids.books.length} 本各一次`)
      ;(r.road || []).forEach((s, i) => { own(e, `road[${i}].title`, s.title, 12); own(e, `road[${i}].note`, s.note, 60); if (!(s.after >= 0 && s.after <= ids.lessons)) e.push(`road[${i}].after 越界`); s.books.forEach((b) => { own(e, `road ${b.book} why`, b.why, 50); if (!info(b.book) || !seg(b.book, b.ch, 0)) e.push(`road ${b.book} 从第 ${b.ch} 章起:没有`) }) })
    } else if (r.road?.length) e.push('这一组只有一两本,road 给空数组')
  } else if (k === 'needs') {
    const idOf = new Map(Object.entries(base(ids.g).concepts).map(([i, c]) => [c.name, i])); r = r.items || r
    for (const c of ids.ks) { const a = r[c]; if (!Array.isArray(a)) { e.push(`漏了 ${c}`); continue } if (a.length > 5) e.push(`${c} 多于 5 个`); if (new Set(a).size !== a.length) e.push(`${c} 重复`); for (const x of a) if (!idOf.has(x)) e.push(`${c}「${x}」不是卡名`) }
    return { e, r, ids, idOf }
  }
  return { e, r, ids }
}
if (cmd === 'check') { const { e } = load(kind, id, where); if (e.length) { console.log(e.slice(0, 40).join('\n')); console.log(`✗ ${e.length} 处`); process.exit(1) } console.log('OK') }
if (cmd === 'apply') {
  const write = process.argv.includes('--write'), list = [], needs = kind === 'needs' ? rj(path.join(OUT, 'needs.json')) : null; let bad = 0, n = 0
  const lines = (a) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n'
  for (const f of fs.readdirSync(path.join(DIR, kind, 'in')).filter((x) => x.endsWith('.txt')).sort()) {
    const no = f.slice(0, 3), w = ['fin', 'rev', 'out'].find((d) => fs.existsSync(path.join(DIR, kind, d, no + '.json'))) || 'out', { e, r, ids, idOf } = load(kind, no, w)
    if (e.length) { bad++; console.log(no, w, e.slice(0, 3).join(' | ')); continue }
    if (w === 'out' && kind !== 'needs') console.log(no, '⚠ 只有起草稿')
    if (kind === 'yao' && w === 'fin') { const v = new Map(rj(path.join(DIR, kind, 'rev', no + '.json')).items.map((x) => [x.ch, x])); for (const x of r.items) { x.scene = v.get(x.ch).scene; x.caption = v.get(x.ch).caption } }      // 图已照第一遍的描述出了
    if (kind === 'needs') for (const k of ids.ks) { const [b, c] = k.split('#'); (needs[b] ||= {})[c] = r[k].map((x) => idOf.get(x)); n++ }
    else if (kind === 'reads') { n++; if (write) fs.writeFileSync(path.join(OUT, `reads-${ids.g}.json`), JSON.stringify({ lessons: r.lessons, road: r.road || [] }, null, 1) + '\n') }
    else list.push(...r.items.map((x) => (kind === 'cmp' ? { topic: ids.topic, ...x } : x)))
  }
  if (kind === 'cmp') {      // 两片撞上同一处的,留先来的
    const spots = (x) => new Set(x.at.map((a) => `${a.book}${a.ch}.${a.seg}`)), kept = []
    for (let i = 0; i < list.length;) {
      const s = spots(list[i]), hit = kept.find((o) => { const n = [...s].filter((k) => o.s.has(k)).length; return n >= 3 || n === Math.min(s.size, o.s.size) })
      if (hit) { console.log('撞上,删', list[i].title, '← 已有', hit.t); list.splice(i, 1) } else { kept.push({ s, t: list[i].title }); i++ }
    }
    list.forEach((x, i) => { x.id = 'c' + String(i + 1).padStart(3, '0') })
  }
  console.log(kind, '坏', bad, '条', list.length || n)
  if (write && !bad) { if (kind === 'needs') fs.writeFileSync(path.join(OUT, 'needs.json'), JSON.stringify(needs) + '\n'); else if (kind !== 'reads') fs.writeFileSync(path.join(OUT, kind + '.json'), lines(list)) ; console.log('写了') }
}
