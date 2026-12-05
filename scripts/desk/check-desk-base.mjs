#!/usr/bin/env node
// 观象 · 书桌 —— 组包(概念层)的闸(docs/desk-reading-spec.md §6.4b)。
//   node scripts/desk/check-desk-base.mjs [组…]     查真源 scripts/authored/desk-base/<组>.json(不给组就全查)
//   build-base.mjs 构建时也调 checkBase(),不过闸不落盘。
//   import { checkBase } → checkBase(pack, { books, daodu, words })  返回 { errors, warnings }
//     books : (书 id) → 内容包 | null          取书函数(同 check-desk-study 的 makeBookGetter)
//     daodu : string | () => string            「站内导读 + 家级导读 + 人物志」的全文(去 ** 后的),origin.quotes / history[].quotes 的子串回查用;
//                                               gatherDaodu(group, bookIds) 可以现取
//     words : string[]                         粗筛词表(不给就按 pack.group 取 WORDS_OF_GROUP)
//
// ── 规则对号(§6.4b)──
//   B01 顶层键白名单、group 必填、v === 1
//   B02 books 是非空数组,每个 id 都在清单里(opts.books 取得到)
//   B03 concepts 每条:name / brief 必填;字段白名单;类型与字数(name ≤ 12、brief ≤ 60、body 每段 ≤ 160、
//       rules / eg / cites 的 note ≤ 40、schools 的 note ≤ 60、origin.text ≤ 160;body ≤ 5 段)
//   B04 id 形态 ^[a-z][a-z0-9]*$(拼音小写)
//   B05 tier ∈ basic / concept;widget 只许 basic 带、且在 WIDGETS 白名单里
//   B06 needs 都指得到(不许指自己),全表无环
//   B07 name / aliases 全表不相撞(含自己的别称重复、别称等于自己的名字)
//   B08 落点一律带 book(rules / eg / cites / schools / origin.at / allusions[*].at、uses / course 的 at),
//       回查 ch、seg、k(k 须是该段原文 o 的精确子串);course 的 at 须到段
//   B09 每条概念至少挂一处落点(rules / cites / eg 之一)——「卡里每个说法都要能指回原文」
//   B10 origin.quotes、history[].quotes 是 daodu 全文的子串(去 ** 后比);history 每条:键只许 title / body / quotes,
//       body 非空、≤ 5 段、每段 ≤ 160,quotes 1–3 句
//   B11 calc 每条按下面的小语法解析并用站内引擎(src/features/shared/ganzhi)验
//   B12 allusions:有 at 回查,没有 at 就必须有 story(出处在站外);story 每段 ≤ 160;uses 每条是落点
//   B13 course:键只许 title / note / steps;title 必填 ≤ 20;note 可省 ≤ 40(一句话说这一课要弄明白什么);
//       steps 1–12 步,每步恰有 concept(须在 concepts 里)或 at 之一、不许别的键
//   B14 粗筛词表:只筛我方文字(brief / body / 各 note / origin.text / story / history.body / course.note / 标题),原文落点与 quotes 不筛
//
// ── calc 小语法 ──  一条:  函数名(参数,…) = 期望值[|备选值…][ @说]
//   参数、期望值里的 ( ) , = 全角半角都认;期望值可用 | 列几种都算对。
//   十神   shishen(日干,他干)=七杀          (引擎 shishen)
//   五行   ganwx(甲)=木 · zhiwx(寅)=木 · yinyang(甲)=阳
//   生克   sheng(木)=火 · ke(木)=土 · shengby(木)=水(生木者)· keby(木)=金(克木者) · rel(木,火)=生(同/生/克/被生/被克)
//   藏干   canggan(寅)=甲丙戊            (本气、中气、余气依次连写;引擎 cangGan)
//   天干五合 ganhe(甲,己)=土 · 不合时 =否 · 地支六合 liuhe(子,丑)=土(午未无化者 =合)· 合则 =是 也行
//   六冲   chong(子,午)=是 / 否 · 六害 hai(子,未)=是 / 否 · 刑 xing(寅,巳)=无恩之刑 / 否(两支同在一组才算刑)
//   三合   sanhe(申,子,辰)=水 · 三会 sanhui(寅,卯,辰)=木(三支顺序不拘,合不成局 =否)
//   纳音   nayin(甲子)=海中金
//   十二长生 changsheng(甲,亥)=长生 [@说] —— 各家不一处用 @ 指明:
//          @顺逆(默认,引擎现行:阳干顺行、阴干逆行,《子平真诠 · 论阴阳生死》等)
//          @同生(阴干与同五行阳干同宫长生、一律顺行:乙与甲同在亥长生,依此顺数)
//          不写 @ 就是 @顺逆;@ 写别的字闸报错。
//   旺相休囚 wangxiang(木,寅)=旺 —— 第二参是月支;当令五行:寅卯木、巳午火、申酉金、亥子水、辰戌丑未土;
//          与当令同者旺,当令所生者相,生当令者休,克当令者囚,当令所克者死(引擎 shengOf/keOf 推出,写在本文件)。
//   月令   yueling(寅)=木
//   遁干   monthgan(甲,寅)=丙(五虎遁:年干、月支→月干)· hourgan(甲,子)=甲(五鼠遁:日干、时支→时干)
//   六十甲子序 jiazi(甲子)=1
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  GAN, ZHI, WUXING, ganWuxing, zhiWuxing, yinYang, shengOf, keOf, shengBy, keBy, wuxingRelation,
  shishen, cangGan, GAN_HE, ZHI_LIUHE, ZHI_SANHE, ZHI_SANHUI, ZHI_XING, isChong, isHai, nayin, jiaziIndex,
  CHANGSHENG, changsheng, monthGan, hourGan, isValidGanZhi,
} from '../../src/features/shared/ganzhi/index.js'
import { indexBook, daoduWhole } from './check-desk-study.mjs'
import { bookById } from './books.mjs'
import { BATCHES } from './concepts-lib.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
// DESK_BASE_SRC:把「真源」指到别处(概念层新组的卡在人读、网站接好之前先入暂存目录 scripts/.desk-concepts/_staged,不进 authored)
export const BASE_SRC = process.env.DESK_BASE_SRC ? path.resolve(ROOT, process.env.DESK_BASE_SRC) : path.join(ROOT, 'scripts/authored/desk-base')

export const TOP_KEYS = ['group', 'v', 'books', 'concepts', 'allusions', 'history', 'course']
export const CONCEPT_KEYS = ['name', 'aliases', 'tier', 'brief', 'body', 'needs', 'rules', 'eg', 'cites', 'schools', 'origin', 'calc', 'widget']
export const ALLUSION_KEYS = ['name', 'from', 'at', 'story', 'uses']
export const TIERS = ['basic', 'concept']
// 底座卡的小表(新增一种:这里加一个名字,App 那头加一个小表)
export const WIDGETS = ['shishen', 'shengke', 'yueling', 'changsheng', 'hechong', 'nayin', 'jieqi', 'yaofang', 'liujing', 'yinyu']
export const LIMITS = { name: 12, brief: 60, body: 160, bodyParas: 5, note: 40, schoolNote: 60, origin: 160, story: 160, title: 20, historyQuotes: 3, courseSteps: 12 }
export const HISTORY_KEYS = ['title', 'body', 'quotes']
export const COURSE_KEYS = ['title', 'note', 'steps']
export const ID_RE = /^[a-z][a-z0-9]*$/
export const MERGED_ID_RE = /^[a-z][a-z0-9]*-[a-z][a-z0-9]*$/   // 构建时并进概念组的典故:<来源组>-<原 id>

// 粗筛词表(只筛我方文字;终审靠人)
export const WORDS = {
  mingli: ['主富贵', '必凶', '必贵', '大吉', '大凶', '此命', '你的命', '必发', '必败', '主贫', '主夭', '命好', '命不好', '注定', '百发百中', '一定应验'],
  zhongyi: ['可治', '主治', '服用', '剂量', '疗效', '治疗', '功效', '用量', '煎服', '对症', '祛病', '自行服', '可以治'],
  neidan: ['行功', '运气法', '下手处', '周天功法', '依此修炼', '可修炼', '修炼之法', '炼己筑基之法', '采药之法', '火候口诀'],
}
// *dg 是这几组的出典批次:典故构建时并进本组(build-base 的 resolveBases),所以用本组的词表,真源阶段就拦住
export const WORDS_OF_GROUP = { mingli: 'mingli', zhongyi: 'zhongyi', dao: 'neidan', minglidg: 'mingli', zhongyidg: 'zhongyi', daodg: 'neidan' }

const len = (s) => [...String(s ?? '')].length
const isStr = (s) => typeof s === 'string' && s.length > 0
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x)

// ───────────────────────── calc ─────────────────────────
const norm = (s) => String(s).replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ',').replace(/＝/g, '=').replace(/｜/g, '|').replace(/＠/g, '@').replace(/\s+/g, '')
const LC_SCHOOLS = ['顺逆', '同生']
// 阴阳同生同死:乙与甲同在亥长生,依此顺数(丙戊同寅、丁己同酉、庚辛同巳、壬癸同申)
const LC_START_SAME = { 甲: '亥', 乙: '亥', 丙: '寅', 丁: '寅', 戊: '寅', 己: '寅', 庚: '巳', 辛: '巳', 壬: '申', 癸: '申' }
function changshengSchool(gan, zhi, school) {
  if (school === '顺逆') return changsheng(gan, zhi)
  const step = (ZHI.indexOf(zhi) - ZHI.indexOf(LC_START_SAME[gan]) + 12) % 12
  return CHANGSHENG[step]
}
const SEASON_WX = { 寅: '木', 卯: '木', 巳: '火', 午: '火', 申: '金', 酉: '金', 亥: '水', 子: '水', 辰: '土', 戌: '土', 丑: '土', 未: '土' }
export function wangxiang(wx, zhi) {
  const ling = SEASON_WX[zhi]
  if (!ling) throw new RangeError(`不是地支: ${zhi}`)
  if (wx === ling) return '旺'
  if (shengOf(ling) === wx) return '相'
  if (shengOf(wx) === ling) return '休'
  if (keOf(wx) === ling) return '囚'
  if (keOf(ling) === wx) return '死'
  throw new RangeError(`不是五行: ${wx}`)
}
const inPair = (pairs, a, b) => pairs.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a))
const needArgs = (name, args, n) => { if (args.length !== n) throw new RangeError(`${name} 要 ${n} 个参数,给了 ${args.length} 个`) }
const FUNCS = {
  shishen: (a) => (needArgs('shishen', a, 2), shishen(a[0], a[1])),
  ganwx: (a) => (needArgs('ganwx', a, 1), ganWuxing(a[0])),
  zhiwx: (a) => (needArgs('zhiwx', a, 1), zhiWuxing(a[0])),
  yinyang: (a) => (needArgs('yinyang', a, 1), yinYang(a[0])),
  sheng: (a) => (needArgs('sheng', a, 1), shengOf(a[0])),
  ke: (a) => (needArgs('ke', a, 1), keOf(a[0])),
  shengby: (a) => (needArgs('shengby', a, 1), shengBy(a[0])),
  keby: (a) => (needArgs('keby', a, 1), keBy(a[0])),
  rel: (a) => (needArgs('rel', a, 2), wuxingRelation(a[0], a[1])),
  canggan: (a) => (needArgs('canggan', a, 1), cangGan(a[0]).join('')),
  ganhe: (a) => { needArgs('ganhe', a, 2); const h = GAN_HE.find((x) => inPair([x.pair], a[0], a[1])); return h ? h.hua : '否' },
  liuhe: (a) => { needArgs('liuhe', a, 2); const h = ZHI_LIUHE.find((x) => inPair([x.pair], a[0], a[1])); return h ? (h.hua ?? '合') : '否' },
  chong: (a) => (needArgs('chong', a, 2), isChong(a[0], a[1]) ? '是' : '否'),
  hai: (a) => (needArgs('hai', a, 2), isHai(a[0], a[1]) ? '是' : '否'),
  xing: (a) => { needArgs('xing', a, 2); const g = ZHI_XING.find((x) => (a[0] === a[1] ? x.self && x.zhi.includes(a[0]) : x.zhi.includes(a[0]) && x.zhi.includes(a[1]) && !x.self)); return g ? g.name : '否' },
  sanhe: (a) => { needArgs('sanhe', a, 3); const g = ZHI_SANHE.find((x) => [...a].sort().join() === [...x.zhi].sort().join()); return g ? g.ju : '否' },
  sanhui: (a) => { needArgs('sanhui', a, 3); const g = ZHI_SANHUI.find((x) => [...a].sort().join() === [...x.zhi].sort().join()); return g ? g.fang : '否' },
  nayin: (a) => (needArgs('nayin', a, 1), nayin(a[0])),
  yueling: (a) => (needArgs('yueling', a, 1), SEASON_WX[a[0]] ?? (() => { throw new RangeError(`不是地支: ${a[0]}`) })()),
  wangxiang: (a) => (needArgs('wangxiang', a, 2), wangxiang(a[0], a[1])),
  monthgan: (a) => (needArgs('monthgan', a, 2), monthGan(a[0], a[1])),
  hourgan: (a) => (needArgs('hourgan', a, 2), hourGan(a[0], a[1])),
  jiazi: (a) => (needArgs('jiazi', a, 1), String(jiaziIndex(a[0]) + 1)),
}

/** 解析一条 calc;返回 { fn, args, expect:[…], school } 或抛 Error(消息给人看)。 */
export function parseCalc(src) {
  const s = norm(src)
  const m = /^([a-z]+)\(([^()]*)\)=([^@]+?)(?:@(.+))?$/.exec(s)
  if (!m) throw new Error('读不懂(应为 函数(参数,…)=期望值[@说])')
  const [, fn, argStr, exp, school] = m
  if (!Object.hasOwn(FUNCS, fn) && fn !== 'changsheng') throw new Error(`没有「${fn}」这个函数`)
  if (school && fn !== 'changsheng') throw new Error('只有 changsheng 能写 @说')
  if (school && !LC_SCHOOLS.includes(school)) throw new Error(`@${school} 不认识(只认 ${LC_SCHOOLS.join(' / ')})`)
  return { fn, args: argStr.split(',').filter((x) => x !== ''), expect: exp.split('|').filter(Boolean), school: school || '顺逆' }
}
/** 逐条验一条 calc:返回 null(过)或错误信息。 */
export function verifyCalc(src) {
  let p
  try { p = parseCalc(src) } catch (e) { return e.message }
  let got
  try {
    if (p.fn === 'changsheng') {
      needArgs('changsheng', p.args, 2)
      if (!GAN.includes(p.args[0]) || !ZHI.includes(p.args[1])) throw new RangeError('changsheng(天干,地支)')
      got = changshengSchool(p.args[0], p.args[1], p.school)
    } else got = FUNCS[p.fn](p.args)
  } catch (e) { return `引擎不认参数:${e.message}` }
  return p.expect.includes(got) ? null : `引擎算出「${got}」,断言写的是「${p.expect.join('|')}」${p.fn === 'changsheng' ? `(按 @${p.school})` : ''}`
}

/** 给 Codex 看的 calc 语法说明(concepts-codex.mjs 写进每个 in.json)。 */
export const CALC_HELP = [
  '每条 calc 是一个字符串:函数名(参数,…)=期望值,闸用站内规则引擎逐条验;期望值可用 | 列几种都算对。',
  'shishen(日干,他干)=七杀 · ganwx(甲)=木 · zhiwx(寅)=木 · yinyang(甲)=阳',
  'sheng(木)=火 · ke(木)=土 · shengby(木)=水(生木者)· keby(木)=金(克木者)· rel(木,火)=生(同/生/克/被生/被克)',
  'canggan(寅)=甲丙戊(本气、中气、余气依次连写)· yueling(寅)=木(当令五行)· wangxiang(木,寅)=旺(旺相休囚死,第二参是月支)',
  'ganhe(甲,己)=土(不合 =否)· liuhe(子,丑)=土(午未无化者 =合)· chong(子,午)=是 · hai(子,未)=是 · xing(寅,巳)=无恩之刑(不刑 =否)',
  'sanhe(申,子,辰)=水 · sanhui(寅,卯,辰)=木 · nayin(甲子)=海中金 · monthgan(甲,寅)=丙(年干、月支→月干)· hourgan(甲,子)=甲(日干、时支→时干)· jiazi(乙丑)=2',
  'changsheng(甲,亥)=长生 —— 阴干顺逆各家不一,须用 @ 指明:@顺逆(默认:阳顺阴逆)· @同生(阴阳同生同死:乙与甲同在亥长生,依此顺数)。',
].join('\n')

// ───────────────────────── 导读全文 ─────────────────────────
const flatten = (x, out = []) => { if (typeof x === 'string') out.push(x); else if (Array.isArray(x)) x.forEach((y) => flatten(y, out)); else if (x && typeof x === 'object') Object.values(x).forEach((y) => flatten(y, out)); return out }
/** 这一组各书的书级导读 + 家级导读 school.json + 人物志 renwu.json 的全文(去 ** 记号,段间用换行隔开)。 */
export function gatherDaodu(group, bookIds = []) {
  const parts = []
  const seen = new Set()
  for (const id of bookIds) {
    const b = bookById(id)
    if (!b) continue
    // 周易没有 sources(走 buildYijing),它的书级导读在 src/data/yijing/daodu/zhouyi.json
    const srcs = b.sources || (b.build === 'yijing' ? [['yijing', 'zhouyi']] : [])
    for (const [corpus, slug] of srcs) {
      const key = `${corpus}/${slug}`
      if (seen.has(key)) continue
      seen.add(key)
      const t = daoduWhole(corpus, slug)
      if (t) parts.push(t)
    }
  }
  for (const f of [`src/data/${group}/school.json`, 'src/data/renwu.json']) {
    const fp = path.join(ROOT, f)
    if (fs.existsSync(fp)) parts.push(flatten(JSON.parse(fs.readFileSync(fp, 'utf8'))).join('\n').replace(/\*\*/g, ''))
  }
  return parts.join('\n')
}

// ───────────────────────── 闸 ─────────────────────────
export function checkBase(pack, opts = {}) {
  const errors = [], warnings = []
  const g = pack?.group || '?'
  const err = (where, msg) => errors.push(`${g} · ${where}:${msg}`)
  const warn = (where, msg) => warnings.push(`${g} · ${where}:${msg}`)
  const cap = (where, field, s, n) => { if (s != null && len(s) > n) err(where, `${field} ${len(s)} 字,超过 ${n}`) }
  const getBook = opts.books || (() => null)
  const idx = new Map()
  const bookIdx = (id) => { if (!idx.has(id)) { const p = getBook(id); idx.set(id, p ? indexBook(p) : null) } return idx.get(id) }
  let daoduText = null
  const daodu = () => (daoduText ??= String((typeof opts.daodu === 'function' ? opts.daodu() : opts.daodu) ?? '').replace(/\*\*/g, ''))
  const wordKind = WORDS_OF_GROUP[pack?.group]
  const words = opts.words ?? (wordKind ? WORDS[wordKind] : [])

  // 落点:返回该段原文,不成立记错返回 null
  const loc = (where, l, { needSeg = false } = {}) => {
    if (!isObj(l)) { err(where, `落点不是对象:${JSON.stringify(l)}`); return null }
    const f = `{book:${l.book},ch:${l.ch}${l.seg != null ? `,seg:${l.seg}` : ''}${l.k != null ? `,k:「${l.k}」` : ''}}`
    if (!isStr(l.book)) { err(where, `落点 ${f} 缺 book(组包的落点一律带 book)`); return null }
    if (!Number.isInteger(l.ch)) { err(where, `落点 ${f} 缺章号 ch`); return null }
    const ix = bookIdx(l.book)
    if (!ix) { err(where, `落点 ${f}:book「${l.book}」不在清单里`); return null }
    const segs = ix.get(l.ch)
    if (!segs) { err(where, `落点 ${f}:没有第 ${l.ch} 章`); return null }
    if (l.seg == null) {
      if (needSeg) { err(where, `落点 ${f}:须指到段`); return null }
      if (l.k != null) { err(where, `落点 ${f}:有 k 必须有 seg`); return null }
      return segs.join('\n')
    }
    if (!Number.isInteger(l.seg) || l.seg < 0 || l.seg >= segs.length) { err(where, `落点 ${f}:第 ${l.ch} 章只有 ${segs.length} 段`); return null }
    const text = segs[l.seg]
    if (l.k != null && (!l.k || !text.includes(l.k))) { err(where, `落点 ${f}:k 不是该段原文的子串(该段:「${text.slice(0, 40)}…」)`); return null }
    return text
  }
  // mask:典故卡点名书里用的那几个字(用处的 k,原典照录,例「百发百中」),扫之前先抹掉,不算我方文字
  const scan = (where, t, mask = []) => {
    if (typeof t !== 'string') return
    for (const m of mask) if (m) t = t.split(m).join('\u3000')
    for (const w of words) if (t.includes(w)) err(where, `我方文字里出现粗筛词「${w}」`)
  }
  const quoteIn = (where, q) => {
    if (!isStr(q)) { err(where, 'quote 须是非空字符串'); return }
    if (q.includes('**')) { err(where, 'quote 里不许带 ** 记号'); return }
    const t = daodu()
    if (!t) { err(where, '没有导读全文可回查(opts.daodu 为空)'); return }
    if (!t.includes(q)) err(where, `quote「${q.slice(0, 24)}…」不是站内导读 / 家级导读 / 人物志全文的子串`)
  }
  const strArr = (where, field, a, { each, max, mask } = {}) => {
    if (!Array.isArray(a)) { err(where, `${field} 须是数组`); return [] }
    a.forEach((s, i) => {
      if (!isStr(s)) err(where, `${field}[${i}] 须是非空字符串`)
      else { if (each) cap(where, `${field}[${i}]`, s, each); scan(`${where}.${field}[${i}]`, s, mask) }
    })
    if (max && a.length > max) err(where, `${field} ${a.length} 段,超过 ${max}`)
    return a
  }

  // —— B01 / B02 顶层 ——
  if (!isObj(pack)) { err('顶层', '不是对象'); return { errors, warnings } }
  for (const k of Object.keys(pack)) if (!TOP_KEYS.includes(k)) err('顶层', `不认识的键「${k}」`)
  if (!isStr(pack.group)) err('顶层', '缺 group')
  if (pack.v !== 1) err('顶层', `v 应为 1(现在是 ${pack.v})`)
  if (!Array.isArray(pack.books) || (!pack.books.length && !opts.allowEmptyBooks)) err('顶层', 'books 须是非空数组')
  else for (const b of pack.books) if (!isStr(b) || !getBook(b)) err('books', `书「${b}」不在清单里`)

  const concepts = pack.concepts ?? {}
  if (!isObj(concepts)) err('concepts', '须是对象')
  const ids = isObj(concepts) ? Object.keys(concepts) : []
  const has = (id) => ids.includes(id)

  // —— B07 名字与别称全表不相撞 ——
  const owner = new Map()
  const claim = (where, str, id) => {
    if (!isStr(str)) { err(where, '名字 / 别称须是非空字符串'); return }
    if (owner.has(str)) err(where, `「${str}」与「${owner.get(str)}」撞了`)
    else owner.set(str, id)
  }

  for (const id of ids) {
    const c = concepts[id]
    const w = `concepts.${id}`
    if (!ID_RE.test(id)) err(w, `id「${id}」须是小写拼音(${ID_RE})`)
    if (!isObj(c)) { err(w, '须是对象'); continue }
    for (const k of Object.keys(c)) if (!CONCEPT_KEYS.includes(k)) err(w, `不认识的键「${k}」`)
    // B03
    if (!isStr(c.name)) err(w, '缺 name'); else { cap(w, 'name', c.name, LIMITS.name); claim(`${w}.name`, c.name, id) }
    if (c.aliases != null) {
      if (!Array.isArray(c.aliases)) err(w, 'aliases 须是数组')
      else c.aliases.forEach((a, i) => claim(`${w}.aliases[${i}]`, a, id))
    }
    // B05
    if (!TIERS.includes(c.tier)) err(w, `tier「${c.tier}」不在 ${TIERS.join(' / ')} 里`)
    if (c.widget != null) {
      if (c.tier !== 'basic') err(w, 'widget 只许 basic 带')
      if (!WIDGETS.includes(c.widget)) err(w, `widget「${c.widget}」不在白名单(${WIDGETS.join(' / ')})`)
    }
    if (!isStr(c.brief)) err(w, '缺 brief'); else { cap(w, 'brief', c.brief, LIMITS.brief); scan(`${w}.brief`, c.brief) }
    if (c.body != null) strArr(w, 'body', c.body, { each: LIMITS.body, max: LIMITS.bodyParas })
    // B06 needs 指得到
    if (c.needs != null) {
      if (!Array.isArray(c.needs)) err(w, 'needs 须是数组')
      else for (const n of c.needs) { if (n === id) err(w, 'needs 指向自己'); else if (!has(n)) err(w, `needs「${n}」不在 concepts 里`) }
    }
    // 落点们 B08
    let anchors = 0
    const noted = (ww, o, limit) => { if (!isObj(o)) { err(ww, '须是对象'); return false } cap(ww, 'note', o.note, limit); scan(`${ww}.note`, o.note); return true }
    if (c.rules != null) {
      if (!Array.isArray(c.rules)) err(w, 'rules 须是数组')
      else c.rules.forEach((r, i) => { const ww = `${w}.rules[${i}]`; if (!noted(ww, r, LIMITS.note)) return; if (!isStr(r.note)) err(ww, '缺 note'); anchors++; loc(`${ww}.at`, r.at) })
    }
    if (c.eg != null) {
      const ww = `${w}.eg`
      if (noted(ww, c.eg, LIMITS.note)) { if (!isStr(c.eg.note)) err(ww, '缺 note'); anchors++; loc(`${ww}.at`, c.eg.at, { needSeg: true }) }
    }
    if (c.cites != null) {
      if (!Array.isArray(c.cites)) err(w, 'cites 须是数组')
      else c.cites.forEach((r, i) => { const ww = `${w}.cites[${i}]`; if (!noted(ww, r, LIMITS.note)) return; if (!isStr(r.note)) err(ww, '缺 note'); anchors++; loc(`${ww}.at`, r.at, { needSeg: true }) })
    }
    if (c.schools != null) {
      if (!Array.isArray(c.schools)) err(w, 'schools 须是数组')
      else c.schools.forEach((r, i) => {
        const ww = `${w}.schools[${i}]`
        if (!noted(ww, r, LIMITS.schoolNote)) return
        if (!isStr(r.name)) err(ww, '缺 name'); else scan(`${ww}.name`, r.name)
        if (!isStr(r.note)) err(ww, '缺 note')
        loc(`${ww}.at`, r.at)
      })
    }
    if (c.origin != null) {
      const ww = `${w}.origin`
      if (!isObj(c.origin)) err(ww, '须是对象')
      else {
        if (!isStr(c.origin.text)) err(ww, '缺 text'); else { cap(ww, 'text', c.origin.text, LIMITS.origin); scan(`${ww}.text`, c.origin.text) }
        if (!Array.isArray(c.origin.quotes) || !c.origin.quotes.length) err(ww, 'quotes 须是非空数组(来历只许用站内导读 / 人物志的原话;没有就别写 origin)')
        else c.origin.quotes.forEach((q, i) => quoteIn(`${ww}.quotes[${i}]`, q))
        if (c.origin.at != null) loc(`${ww}.at`, c.origin.at)
      }
    }
    // B09
    if (!anchors) err(w, '没有任何落点(rules / cites / eg 至少挂一处原文)')
    // B11 calc
    if (c.calc != null) {
      if (!Array.isArray(c.calc)) err(w, 'calc 须是数组')
      else c.calc.forEach((s, i) => { if (!isStr(s)) err(`${w}.calc[${i}]`, '须是字符串'); else { const e = verifyCalc(s); if (e) err(`${w}.calc[${i}]`, `「${s}」${e}`) } })
    }
  }
  // B06 无环(DFS 三色)
  const color = {}
  const stack = []
  const dfs = (id) => {
    color[id] = 1; stack.push(id)
    for (const n of concepts[id]?.needs || []) {
      if (!has(n)) continue
      if (color[n] === 1) { err('needs', `有环:${[...stack.slice(stack.indexOf(n)), n].join(' → ')}`); continue }
      if (!color[n]) dfs(n)
    }
    stack.pop(); color[id] = 2
  }
  for (const id of ids) if (isObj(concepts[id]) && !color[id]) dfs(id)

  // —— B12 出典 ——
  const allusions = pack.allusions ?? {}
  if (!isObj(allusions)) err('allusions', '须是对象')
  else for (const [id, a] of Object.entries(allusions)) {
    const w = `allusions.${id}`
    if (!(opts.mergedAllusions?.has(id) ? MERGED_ID_RE : ID_RE).test(id)) err(w, `id「${id}」须是小写字母加数字${opts.mergedAllusions?.has(id) ? '(并入的为 <来源组>-<原 id>)' : ''}`)
    if (!isObj(a)) { err(w, '须是对象'); continue }
    for (const k of Object.keys(a)) if (!ALLUSION_KEYS.includes(k)) err(w, `不认识的键「${k}」`)
    const own = [a.at?.k, ...(Array.isArray(a.uses) ? a.uses.map((u) => u?.k) : [])].filter(isStr)
    if (!isStr(a.name)) err(w, '缺 name'); else { cap(w, 'name', a.name, LIMITS.name); scan(`${w}.name`, a.name, own) }
    if (!isStr(a.from)) err(w, '缺 from(出处书名篇名)')
    if (a.at != null) loc(`${w}.at`, a.at)
    if (a.story != null) strArr(w, 'story', a.story, { each: LIMITS.story, mask: own })
    if (a.at == null && !(Array.isArray(a.story) && a.story.length)) err(w, '出处不在书桌里的须有 story;在的须有 at')
    if (a.uses != null) {
      if (!Array.isArray(a.uses)) err(w, 'uses 须是数组')
      else a.uses.forEach((u, i) => loc(`${w}.uses[${i}]`, u))
    }
  }

  // —— B10 小史 ——
  if (pack.history != null) {
    if (!Array.isArray(pack.history)) err('history', '须是数组')
    else pack.history.forEach((h, i) => {
      const w = `history[${i}]`
      if (!isObj(h)) { err(w, '须是对象'); return }
      for (const k of Object.keys(h)) if (!HISTORY_KEYS.includes(k)) err(w, `不认识的键「${k}」`)
      if (!isStr(h.title)) err(w, '缺 title'); else { cap(w, 'title', h.title, LIMITS.title); scan(`${w}.title`, h.title) }
      strArr(w, 'body', h.body, { each: LIMITS.body, max: LIMITS.bodyParas })
      if (Array.isArray(h.body) && !h.body.length) err(w, 'body 须至少一段')
      if (!Array.isArray(h.quotes) || !h.quotes.length) err(w, 'quotes 须是非空数组(小史只用站内导读 / 人物志里交代过的话)')
      else {
        if (h.quotes.length > LIMITS.historyQuotes) err(w, `quotes ${h.quotes.length} 句,超过 ${LIMITS.historyQuotes}`)
        h.quotes.forEach((q, j) => quoteIn(`${w}.quotes[${j}]`, q))
      }
    })
  }

  // —— B13 带读 ——
  if (pack.course != null) {
    if (!Array.isArray(pack.course)) err('course', '须是数组')
    else pack.course.forEach((cs, i) => {
      const w = `course[${i}]`
      if (!isObj(cs)) { err(w, '须是对象'); return }
      for (const k of Object.keys(cs)) if (!COURSE_KEYS.includes(k)) err(w, `不认识的键「${k}」`)
      if (!isStr(cs.title)) err(w, '缺 title'); else { cap(w, 'title', cs.title, LIMITS.title); scan(`${w}.title`, cs.title) }
      if (cs.note != null) { if (!isStr(cs.note)) err(w, 'note 须是非空字符串'); else { cap(w, 'note', cs.note, LIMITS.note); scan(`${w}.note`, cs.note) } }
      if (!Array.isArray(cs.steps) || !cs.steps.length) { err(w, 'steps 须是非空数组'); return }
      if (cs.steps.length > LIMITS.courseSteps) err(w, `steps ${cs.steps.length} 步,超过 ${LIMITS.courseSteps}`)
      cs.steps.forEach((s, j) => {
        const ww = `${w}.steps[${j}]`
        if (!isObj(s)) { err(ww, '须是对象'); return }
        for (const k of Object.keys(s)) if (k !== 'concept' && k !== 'at') err(ww, `不认识的键「${k}」`)
        const hasC = s.concept != null, hasA = s.at != null
        if (hasC === hasA) { err(ww, '须恰有 concept 或 at 之一'); return }
        if (hasC) { if (!has(s.concept)) err(ww, `concept「${s.concept}」不在 concepts 里`) }
        else loc(`${ww}.at`, s.at, { needSeg: true })
      })
    })
  }

  // 提醒(不算错):cites 须按成书先后排——闸不判年代,交给 concepts-codex 备料时排好、人审
  if (ids.length && !pack.concepts) warn('concepts', '空')
  return { errors, warnings }
}

// —— 单独跑:查真源 ——
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { makeBookGetter } = await import('./check-desk-study.mjs')
  const want = process.argv.slice(2)
  const files = fs.existsSync(BASE_SRC) ? fs.readdirSync(BASE_SRC).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')) : []
  const groups = want.length ? want : files
  if (!groups.length) { console.error(`✗ ${path.relative(ROOT, BASE_SRC)} 下没有组包真源`); process.exit(1) }
  const books = makeBookGetter()
  let bad = 0
  for (const grp of groups) {
    const f = path.join(BASE_SRC, `${grp}.json`)
    if (!fs.existsSync(f)) { console.error(`✗ ${grp}:没有 ${path.relative(ROOT, f)}`); bad++; continue }
    const pack = JSON.parse(fs.readFileSync(f, 'utf8'))
    const { errors } = checkBase(pack, { books, daodu: () => gatherDaodu(BATCHES[pack.group || grp]?.group ?? (pack.group || grp), pack.books || []) })
    for (const e of errors) console.error('✗ ' + e)
    bad += errors.length
    if (!errors.length) console.log(`✓ ${grp}(概念 ${Object.keys(pack.concepts || {}).length} · 出典 ${Object.keys(pack.allusions || {}).length})`)
  }
  process.exit(bad ? 1 : 0)
}
