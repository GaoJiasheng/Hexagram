#!/usr/bin/env node
// 命理概念表的审订(主会话 2026-12-01)。Codex 出的初稿 scripts/.desk-concepts/mingli/table.json 只能从「被注得最多的 400 个词」里挑,
// 所以有三类毛病:① 把单个干支、干的并称、月份当成了概念;② 把命例里的官名、科第一个个立成概念;③ 真正的底座(地支、十神、
// 生克、调候……)因为很少被单独出注而漏了。这里把审订写成可重跑的规则:删、并、补、改层级、重连前置。
// 审订只动骨架(id / 名字 / 别称 / 层级 / 前置);卡的内容仍由 Codex 写(concepts-codex.mjs mingli cards)。
//
//   node scripts/desk/concepts-review-mingli.mjs          # 读 table.codex.json(初稿,头一次跑时由 table.json 另存)→ 写 table.json
//   node scripts/desk/concepts-review-mingli.mjs --dry    # 只报告
import fs from 'node:fs'
import path from 'node:path'

import { ROOT, sanitizeTable } from './concepts-lib.mjs'

const DRY = process.argv.includes('--dry')
const DIR = path.join(ROOT, 'scripts/.desk-concepts/mingli')
const RAW = path.join(DIR, 'table.codex.json'), OUT = path.join(DIR, 'table.json')
if (!fs.existsSync(RAW)) fs.copyFileSync(OUT, RAW)
const table = JSON.parse(fs.readFileSync(RAW, 'utf8'))
let list = table.concepts.map((c) => ({ ...c, aliases: [...(c.aliases || [])], needs: [...(c.needs || [])] }))
const byName = () => new Map(list.map((c) => [c.name, c]))
const get = (name) => { const c = byName().get(name); if (!c) throw new Error('初稿里没有「' + name + '」'); return c }
const has = (name) => byName().has(name)

// ── 一、删:不是概念 ──
const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥'
const isGanzhi = (s) => s.length === 2 && GAN.includes(s[0]) && ZHI.includes(s[1])
const DROP = new Set([
  '甲乙', '丙丁', '庚辛', '壬癸',                 // 干的并称:归「天干」卡
  '四月', '五月', '六月', '十一月', '仲春',       // 月份:归「月令」「节气」卡
  '阳水',                                         // 干的阴阳:归「天干」卡
])
// ── 二、并:同一回事的几个词,并成一张卡(名字 → 并进去的词,作别称;被并的条目删掉)──
const MERGE = {
  水局: ['申子辰'], 木局: ['亥卯未'], 火局: ['寅午戌'],
  月令: ['月建'],                                 // 月建即月支,提纲、月令同指
  人元: [],                                       // 见下:补别称「藏干」
}
// 成组的词:立一张总卡,组里的词作别称(点哪个词都到这张卡,卡里逐个讲)
const GROUPS = [
  { id: 'changsheng', name: '十二长生', from: ['长生', '冠带', '死绝', '绝地'], extra: ['临绝'], tier: 'basic', needs: ['tiangan', 'dizhi'], why: '十干在十二支上的十二个位次;长生、冠带、死绝、绝地并在这张总卡,沐浴、临官、帝旺另有专卡。' },
  { id: 'wangxiang', name: '旺相休囚', from: ['旺相', '休囚'], extra: [], tier: 'basic', needs: ['wuxing', 'sishi'], why: '五行在四时的旺、相、休、囚、死;各书分法不一(六月土旺 / 土旺四季)。' },
  { id: 'yuejiang', name: '十二月将', from: ['功曹', '天罡', '小吉', '传送', '从魁', '大吉'], extra: ['月将'], tier: 'concept', needs: ['dizhi'], why: '以十二支配的十二个将名;书里零散出现,并成一张对照卡。' },
  { id: 'kedi', name: '科第出身', from: ['科甲', '入泮', '生员', '榜眼', '异途'], extra: [], tier: 'concept', needs: [], why: '命例里交代命主出身的用语(进学、中式、甲第、捐纳等);不是命理概念,读命例要用的背景。' },
  { id: 'guanming', name: '命例里的官名', from: ['副使', '御史', '翰林', '观察', '中丞', '方伯', '通政', '部郎', '丞相', '冢宰', '三公', '三台', '给事中', '编修', '运使'], extra: [], tier: 'concept', needs: [], why: '命例里交代命主官阶的用语;不是命理概念,读命例要用的背景。' },
]
// ── 三、补:初稿漏掉的底座与要紧概念(原文里有、但很少被单独出注)──
const ADD = [
  { id: 'dizhi', name: '地支', aliases: ['十二支'], tier: 'basic', needs: ['yinyang', 'wuxing'], why: '与天干并列的底座;初稿只收了天干。' },
  { id: 'shengke', name: '五行生克', aliases: ['生克', '相生', '相克'], tier: 'basic', needs: ['wuxing'], why: '十神、旺相、制化都从它推出。' },
  { id: 'liushijiazi', name: '六十甲子', aliases: ['花甲'], tier: 'basic', needs: ['ganzhi'], why: '干支相配的六十个组合;纳音、六甲、空亡的底。' },
  { id: 'jieqi', name: '节气', aliases: ['节令'], tier: 'basic', needs: ['sishi'], why: '月以节为界;月令、司令、调候都要它。' },
  { id: 'shishen2', name: '十神', aliases: [], tier: 'basic', needs: ['rizhu', 'shengke'], why: '比劫、食伤、财、官杀、印的总名;初稿只收了各分名。' },
  { id: 'liuchong', name: '六冲', aliases: ['相冲'], tier: 'basic', needs: ['dizhi'], why: '地支两两相冲;初稿只有「冲破」「刑冲」。' },
  { id: 'wuhe', name: '天干五合', aliases: ['五合', '合化'], tier: 'basic', needs: ['tiangan'], why: '甲己、乙庚、丙辛、丁壬、戊癸;争合、从化的底。' },
  { id: 'shensha', name: '神煞', aliases: [], tier: 'concept', needs: ['ganzhi'], why: '贵人、驿马、华盖、空亡等的总名;各书取舍不一。' },
  { id: 'tiaohou', name: '调候', aliases: [], tier: 'concept', needs: ['sishi', 'yueling'], why: '《穷通宝鉴》一书的主线:按月令寒暖燥湿取用。' },
  { id: 'xiangshen', name: '相神', aliases: [], tier: 'concept', needs: ['yongshen'], why: '《子平真诠》的要紧概念:辅佐用神者。' },
  { id: 'tongguan', name: '通关', aliases: [], tier: 'concept', needs: ['shengke'], why: '《滴天髓》篇目:两神相战,取中间一神以通之。' },
  { id: 'yuanliu', name: '源流', aliases: [], tier: 'concept', needs: ['shengke'], why: '《滴天髓》篇目:五行顺生的起止。' },
  { id: 'zhenshen', name: '真神', aliases: ['假神'], tier: 'concept', needs: ['yueling', 'yongshen'], why: '《滴天髓》篇目「真假」:得时秉令者为真。' },
  { id: 'taiyuan', name: '胎元', aliases: [], tier: 'concept', needs: ['sizhu'], why: '古法四柱之外另推的受胎之月;命例的盘上常列。' },
  { id: 'minggong', name: '命宫', aliases: [], tier: 'concept', needs: ['sizhu'], why: '古法另推的一宫;命例的盘上常列。' },
]
// ── 四、层级:底座(basic)定为这些,其余一律 concept ──
const BASIC = ['阴阳', '五行', '五行生克', '天干', '地支', '干支', '六十甲子', '四时', '节气', '四柱', '日主', '月令', '人元', '十神', '六亲',
  '十二长生', '旺相休囚', '纳音', '三合', '六合', '六冲', '三刑', '六害', '天干五合', '大运']
// ── 五、别称与前置的零星订正 ──
const ALIAS_ADD = { 人元: ['藏干'], 干支: [], 日主: [], 四柱: [] }
const NEEDS_SET = {     // 名字 → 前置的 id(整条换)
  干支: ['tiangan', 'dizhi'], 四柱: ['ganzhi', 'jieqi'], 日主: ['sizhu'], 月令: ['dizhi', 'jieqi'], 人元: ['dizhi'], 六亲: ['shishen2'],
  纳音: ['liushijiazi'], 六甲: ['liushijiazi'], 三合: ['dizhi'], 六合: ['dizhi'], 三刑: ['dizhi'], 六害: ['dizhi'], 大运: ['sizhu', 'yueling'],
  四时: ['wuxing'], 冲破: ['liuchong'], 争合: ['wuhe'], 从化: ['wuhe', 'geju'], 制化: ['shengke'], 太过: ['shengke'], 中气: ['jieqi'],
  比肩: ['shishen2'], 劫财: ['shishen2'], 食神: ['shishen2'], 伤官: ['shishen2'], 正官: ['shishen2'], 七杀: ['shishen2'], 印绶: ['shishen2'], 财星: ['shishen2'],
  沐浴: ['changsheng'], 临官: ['changsheng'], 帝旺: ['changsheng'], 入墓: ['changsheng', 'siku'], 清贵: ['guanming'],
}
const NEEDS_ADD = { shensha: ['魁罡', '金神', '咸池', '贵人', '驿马', '华盖', '劫煞', '亡神', '孤辰', '将星', '学堂', '三奇', '空亡', '天乙贵人', '勾绞', '隔角', '悬针', '进神', '二德'] }
// 总名一类的概念,自己的名字在原文里很少出现:给 Codex 找依据时连分名一起搜(不是别称,点这些词不到这张卡)
const ALSO = {
  十神: ['比肩', '劫财', '食神', '伤官', '正财', '偏财', '正官', '七杀', '偏官', '正印', '偏印', '印绶'],
  六十甲子: ['甲子', '六甲'],
  六冲: ['子午', '卯酉', '寅申', '巳亥', '辰戌', '丑未'],
  天干五合: ['甲己', '乙庚', '丙辛', '丁壬', '戊癸'],
  节气: ['立春', '惊蛰', '清明', '立夏', '芒种', '小暑', '立秋', '白露', '寒露', '立冬', '大雪', '小寒'],
  调候: ['寒暖', '燥湿', '气候'],
  四柱: ['年月日时'],
  五行生克: ['生我', '克我', '我生', '我克'],
}
const REWIRE = { xiuqiu: 'wangxiang', yuejian: 'yueling', sijue: 'changsheng', juedi: 'changsheng', guandai: 'changsheng' }

// ───────── 执行 ─────────
const report = { 删: [], 并: [], 组: [], 补: [], 改层级: [] }
for (const c of list) if (isGanzhi(c.name) || DROP.has(c.name)) report.删.push(c.name)
list = list.filter((c) => !(isGanzhi(c.name) || DROP.has(c.name)))

for (const [name, parts] of Object.entries(MERGE)) {
  const tgt = get(name)
  for (const p of parts) {
    if (!has(p)) continue
    const src = get(p)
    tgt.aliases.push(src.name, ...src.aliases)
    REWIRE[src.id] = tgt.id
    list = list.filter((c) => c !== src)
    report.并.push(p + ' → ' + name)
  }
}
for (const g of GROUPS) {
  const members = g.from.filter(has).map(get)
  const aliases = [...members.flatMap((m) => [m.name, ...m.aliases]), ...g.extra].filter((a, i, arr) => a !== g.name && arr.indexOf(a) === i)
  for (const m of members) if (m.id !== g.id) REWIRE[m.id] = g.id
  list = list.filter((c) => !members.includes(c))
  list.push({ id: g.id, name: g.name, aliases, tier: g.tier, needs: g.needs, why: g.why })
  report.组.push(g.name + ' ← ' + members.map((m) => m.name).join('、'))
}
for (const a of ADD) {
  if (has(a.name)) throw new Error('要补的「' + a.name + '」初稿里已有')
  if (list.some((c) => c.id === a.id)) throw new Error('id 撞了:' + a.id)
  list.push({ ...a }); report.补.push(a.name)
}
for (const [name, as] of Object.entries(ALIAS_ADD)) for (const a of as) get(name).aliases.push(a)
// 前置重连:被并 / 被删的 id 指到新去处;指不到的由 sanitizeTable 去掉
for (const c of list) c.needs = c.needs.map((n) => REWIRE[n] || n).filter((n, i, arr) => n !== c.id && arr.indexOf(n) === i)
for (const [name, needs] of Object.entries(NEEDS_SET)) if (has(name)) get(name).needs = needs
for (const [id, names] of Object.entries(NEEDS_ADD)) for (const n of names) if (has(n)) { const c = get(n); if (!c.needs.includes(id)) c.needs.unshift(id) }
for (const c of list) {
  const want = BASIC.includes(c.name) ? 'basic' : 'concept'
  if (c.tier !== want) { report.改层级.push(c.name + ' ' + c.tier + '→' + want); c.tier = want }
}
for (const n of BASIC) if (!has(n)) throw new Error('底座里的「' + n + '」不在表里')
// 底座排前(按 BASIC 的次序),其余按原次序
const order = new Map(BASIC.map((n, i) => [n, i]))
list.sort((a, b) => (order.get(a.name) ?? 999) - (order.get(b.name) ?? 999))

const { list: clean, log } = sanitizeTable(list)
// 底座不许靠非底座;每条前置至多 3 个
const tierOf = Object.fromEntries(clean.map((c) => [c.id, c.tier]))
const bad = clean.filter((c) => c.tier === 'basic' && c.needs.some((n) => tierOf[n] !== 'basic')).map((c) => c.name)
if (bad.length) throw new Error('底座卡的前置里有非底座:' + bad.join('、'))
for (const c of clean) if (c.needs.length > 3) c.needs = c.needs.slice(0, 3)
for (const c of clean) if (ALSO[c.name]) c.also = ALSO[c.name]
for (const n of Object.keys(ALSO)) if (!clean.some((c) => c.name === n)) throw new Error('ALSO 里的「' + n + '」不在表里')

for (const [k, v] of Object.entries(report)) console.log(`${k} ${v.length}:${v.join(' · ')}`)
console.log('校验调整', JSON.stringify(log))
console.log(`初稿 ${table.concepts.length} → 审订后 ${clean.length}(basic ${clean.filter((c) => c.tier === 'basic').length} · concept ${clean.filter((c) => c.tier === 'concept').length})`)
if (!DRY) {
  fs.writeFileSync(OUT, JSON.stringify({ ...table, concepts: clean, reviewed: '2026-12-01 主会话审订(scripts/desk/concepts-review-mingli.mjs)', sanitized: log }, null, 2) + '\n')
  console.log('→', path.relative(ROOT, OUT))
}
