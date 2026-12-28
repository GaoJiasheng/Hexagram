#!/usr/bin/env node
// 观象 · 书桌 —— 组包构建(docs/desk-reading-spec.md §6.4b)。
//   node scripts/desk/build-base.mjs [组…]      读真源 scripts/authored/desk-base/<组>.json → 过闸(check-desk-base.mjs)→ 写
//                                                 scripts/.cache/desk-base/<组>.base.json
//   另按组包的 books 出两样机算的东西(同目录):
//     <书id>.needs.json   { book, chapters: { "<章号>": ["概念 id", …] } }
//                          每章前置条:该章正文(segs[].o)里出现了哪些概念的 name / aliases(长度 ≥ 2 的才算,单字别称太杂不匹配),
//                          按前置图的深度(没有前置 = 0,否则 1 + 前置里最深者)从浅到深排,同深度出现多的在前,取至多六个。
//     <书id>.pillars.json { book, items: [{ ch, seg, at, raw, pillars:[年,月,日,时], kind: 'case'|'generic', dayun?: […] }] }
//                          仅命理组。四柱 = 连续四个合法干支(引擎 findPillars:至多一个分隔符、阴阳须相配)。分「命例 / 泛举」:
//                            泛举:四个干支恰是六十甲子里连着的四位(「甲子乙丑丙寅丁卯」那种排列);
//                            命例:后面紧跟大运;或(不是一长串干支里的四个,后面 4 字内没有「皆」「是也」,且满足其一:前后各 12 字内有「命 造 生 日 时」之一 /
//                            四柱单独成行(所在行去掉四柱与标点后至多 2 个字)/ 紧接在「如」「又如」后 / 后面 3 字内有「贵 富 贫 贱」);
//                            其余记为泛举。(启发式,难免有误判:见交回说明)
//                          大运:四柱后面(同段;或四柱收在段末则看下一段开头)紧跟 ≥ 3 个连着的干支(六十甲子顺数或逆数),记进 dayun,
//                          这串干支不再另算四柱。
//   一书多组:有概念组的书归概念组(典故组里用处落在这些书上的典故,构建时并进概念组的组包;典故组的 books 去掉这些书)——见 resolveBases。
//   没有真源的组(命理在概念表审完前就没有):照样出 pillars(--pillars-only 的效果),needs 与 base.json 不出。
//     <书id>.figs.json    { book, items: [{ ch, seg?, kit, s?, lit?, why, k }] } 仅命理组:章首「本章图」与段尾「图」(mingli-figs.mjs,第 3 批)。
//     <书id>.xing.json    { book, xing } 仅命理组、仅有专属形数据的书:五行大义配属 / 李虚中甲子目录 / 渊海藏遁歌(mingli-xing.mjs,第 4 批)。
//     <书id>.guali.json   { book, items } 仅增删卜易:卦例(装卦表 + 例句 + 日子 + 书里的话;mingli-gua.mjs,第 5 批)。
//     <书id>.meihua.json  { book, items } 仅梅花易数:书中给了起卦数的占例(mingli-meihua.mjs,第 5 批)。
//     <书id>.voices.json  { book, speakers, marks, stats } 仅神峰通考:三种声音的开口(mingli-bolun.mjs,第 5 批后半)。
//     <书id>.bolun.json   { book, bolun } 仅神峰通考:辟谬 → 立说对照与病药结构(同上)。
//     <书id>.qili.json    { book, qili } 仅命理探原:起例门演示与全书门目(mingli-qili.mjs,第 5 批后半;2026-12-14 换 1937 订正本后由「八卷存缺」改为十四门)。
//   这一单只出文件,不并进读法包(build-study.mjs 不动)。
//   机算小表(base-tables.mjs,§6.7「小表按组加」):中医「六经与藏象」「药方索引」、内丹「隐语表」、周易「占辞」——过完真源的闸之后
//   算出来写进 <组>.base.json 的 tables(真源里没有这个键,也不许有;网站回流只读真源,不带它),再过 checkTables(落点回查)。
import { loadLearn, curatedNeeds } from './mingli-learn.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findPillars, isValidGanZhi, jiaziIndex, GAN, ZHI, monthGan, hourGan } from '../../src/features/shared/ganzhi/index.js'
import { checkBase, gatherDaodu, BASE_SRC, TOP_KEYS, WORDS, WORDS_OF_GROUP } from './check-desk-base.mjs'
import { makeBookGetter } from './check-desk-study.mjs'
import { DESK_BOOKS } from './books.mjs'
import { BATCHES } from './concepts-lib.mjs'
import { deriveTables, checkTables } from './base-tables.mjs'
import { deriveWalk, checkWalk, deriveTiaohou, checkTiaohou } from './mingli-extras.mjs'
import { deriveFigs, checkFigs } from './mingli-figs.mjs'
import { deriveXing, checkXing } from './mingli-xing.mjs'
import { deriveGuali, checkGuali } from './mingli-gua.mjs'
import { deriveMeihua, checkMeihua } from './mingli-meihua.mjs'
import { deriveVoices, checkVoices, deriveBolun, checkBolun } from './mingli-bolun.mjs'
import { deriveQili, checkQili } from './mingli-qili.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const OUT = path.join(ROOT, 'scripts/.cache/desk-base')
const GZ = `[${GAN.join('')}][${ZHI.join('')}]`
const DAYUN_RE = new RegExp(`^[\\s　、,，。：:]{0,3}((?:${GZ}[\\s　、,，]?){3,})`)
const GZ_G = new RegExp(GZ, 'g')

const consecutive = (gzs, step) => gzs.every((g, i) => i === 0 || (jiaziIndex(gzs[i - 1]) + step + 60) % 60 === jiaziIndex(g))
/** 一串干支里取最长的、连着的开头(顺数或逆数)。 */
function runPrefix(gzs) {
  let best = []
  for (const step of [1, -1]) { let n = 1; while (n < gzs.length && consecutive(gzs.slice(0, n + 1), step)) n++; if (n > best.length) best = gzs.slice(0, n) }
  return best
}

/**
 * 泛举的列举(2026-12-11,第 3 批):四个干支只是一串「、」连着的列举里的几个,不是一造的四柱——
 *   ① 「、」连着的这一串(往前往后都数)≥ 5 个干支:「化者有十日：甲申、乙酉、庚寅、辛卯、壬午……」「九丑乃壬子、壬午、戊子……是也」;
 *   ② 成对的列举(日时对):「拱禄有五日五时：癸亥癸丑、癸丑癸亥」「庚辰辛巳、庚午辛巳……是阳死阴生」——两两紧挨、对与对之间隔开;
 *   ③ 分隔夹杂(「、」与「，」)且「、」「，」连着的一串干支不是 4 的倍数:「如庚戌、辛酉，戊午、己未，丙午、丁未，甲辰、乙卯，壬子、癸丑，皆凶象也」。
 *      恰好 4 个、8 个的照旧是命例(「如周丞相命，戊戌、甲子，丁未、庚戌」「如丙申、己亥，辛未、己亥，辛巳、丙申，壬午、壬寅……前命……后命」)。
 * 真命例四柱之间的分隔一律相同(空格、顿号或不隔),命例与命例之间用「，」「。」隔开,不受影响。
 */
export function isEnumeration(t, start, end, raw) {
  const seps = raw.replace(new RegExp(GZ, 'g'), '|').split('|').slice(1, -1)
  const isGZ = (s) => new RegExp(`^${GZ}$`).test(s)
  // 往前、往后数:用这几种分隔(空串 = 紧挨着)连着的干支一共几个
  const chain = (allowed) => {
    let n = 4
    for (let i = start, moved = true; moved; ) {
      moved = false
      for (const s of allowed) {
        const a = i - s.length - 2
        if (a >= 0 && t.slice(i - s.length, i) === s && isGZ(t.slice(a, a + 2))) { n++; i = a; moved = true; break }
      }
    }
    for (let i = end, moved = true; moved; ) {
      moved = false
      for (const s of allowed) {
        const a = i + s.length
        if (t.slice(i, a) === s && isGZ(t.slice(a, a + 2))) { n++; i = a + 2; moved = true; break }
      }
    }
    return n
  }
  if (new Set(seps).size > 1) {
    if (seps[0] === '' && seps[2] === '' && seps[1] !== '') return true
    return chain(['、', '，', '']) % 4 !== 0
  }
  if (seps[0] !== '、') return false
  return chain(['、']) >= 5
}

/** 一本书的四柱落点。 */
export function derivePillars(pack) {
  const items = []
  const skipNext = new Map()      // 大运落在下一段开头时,下一段开头这段不再另算四柱:`${章}|${段}` → 字数
  for (const c of pack.chapters || []) {
    const segs = c.segs || []
    segs.forEach((s, si) => {
      const t = typeof s.o === 'string' ? s.o : ''
      if (!t) return
      let skipUntil = skipNext.get(`${c.no}|${si}`) ?? -1
      for (const m of findPillars(t)) {
        if (m.index < skipUntil) continue
        const end = m.index + m.raw.length
        const gzs = m.pillars
        const generic = consecutive(gzs, 1) || consecutive(gzs, -1) || isEnumeration(t, m.index, end, m.raw)
        const item = { ch: c.no, seg: si, at: m.index, raw: m.raw, pillars: gzs, kind: 'generic' }
        if (!generic) {
          // 先看后面有没有紧跟一串干支:有就是命例带大运(一串连着的 ≥ 3 位,或不连但 ≥ 5 位;恰 4 位不连的当作另一组四柱)
          let rest = t.slice(end), nextSeg = false
          if (!rest.replace(/[\s　、,，。：:；;]/g, '') && si + 1 < segs.length) { rest = segs[si + 1]?.o || ''; nextSeg = true }
          const dm = DAYUN_RE.exec(rest)
          let dayun = null
          if (dm) {
            const all = [...dm[1].matchAll(GZ_G)].map((x) => x[0]).filter(isValidGanZhi)
            const run = runPrefix(all)
            // 不连着的一串(≥ 5)只在中间没有「，」时才当大运:「癸酉、戊午、戊寅、癸丑，丙寅、庚寅、丙午、乙未，丁卯……三命皆无目」
            // 是逗号隔开的另几个命例,不是这一造的大运(2026-12-11,第 3 批)
            dayun = run.length >= 3 ? run : all.length >= 5 && !/[，,]/.test(dm[1]) ? all : null
            if (dayun) item.dayunLen = dm[0].length
          }
          const near = t.slice(Math.max(0, m.index - 12), m.index) + t.slice(end, end + 12)
          const line = t.slice(t.lastIndexOf('\n', m.index - 1) + 1, (() => { const e = t.indexOf('\n', end); return e < 0 ? t.length : e })())
          const alone = line.replace(m.raw, '').replace(/[\s　、,，。：:；;（）()「」]/g, '').length <= 2
          // 举例的列:四个干支前后紧挨着(只隔空格或顿号)还有别的干支,说明它只是一长串里的四个;或后面 4 字内有「皆」「是也」——泛举
          const edge = new RegExp(`${GZ}[\\s　、]?$`).test(t.slice(Math.max(0, m.index - 3), m.index)) || new RegExp(`^[\\s　、]?${GZ}`).test(t.slice(end, end + 3))
          const eg = edge || /^.{0,4}(皆|是也)/.test(t.slice(end, end + 6))
          // 遁干自洽(主会话 2026-12-01 补):真排出来的四柱,月干必合五虎遁(年干定寅月之干)、时干必合五鼠遁(日干定子时之干);
          // 随手并举的四个干支两条都对上的机会约二十五分之一。两条都合、又不是一长串里的四个,就认作命例——
          // 《三命通会》里「如某某 乙亥、丙戌、辛丑、戊子」这类不带「命」「造」字样的例,靠它认回来。
          const dun = monthGan(gzs[0][0], gzs[1][1]) === gzs[1][0] && hourGan(gzs[2][0], gzs[3][1]) === gzs[3][0]
          // 并举的日、时(「……等日」「止有四日:……」「……乙巳时」)不是命例:后面三个字里紧跟着日 / 时 / 月,或前面刚说过「四日」「十日」「等日」
          const listy = /^[，、]?[等四十之]?[日时月]/.test(t.slice(end, end + 3)) || /(四日|十日|等日)[：:，]?$/.test(t.slice(Math.max(0, m.index - 5), m.index))
          if (dun && !edge && !dayun && !listy) item.kind = 'case'
          if (dayun) {
            item.kind = 'case'; item.dayun = dayun
            if (nextSeg) { item.dayunSeg = si + 1; skipNext.set(`${c.no}|${si + 1}`, item.dayunLen) } else skipUntil = end + item.dayunLen
            delete item.dayunLen
          } else if (!eg && !listy && (/[命造生日时]/.test(near) || alone || /(?:^|[^一-龥])如$|又如$/.test(t.slice(Math.max(0, m.index - 3), m.index)) || /^[，：、;；]?[^，。]{0,2}[贵富贫贱]/.test(t.slice(end, end + 5)))) item.kind = 'case'
        }
        items.push(item)
      }
    })
  }
  return items
}

// —— 一书多组:有概念组的书归概念组(docs/desk-reading-spec.md §6.4b 末) ——
/** 有概念表的组包 = 概念组;其余(只有 allusions 的)= 典故组。 */
export const isConceptGroup = (p) => !!p && !!p.concepts && Object.keys(p.concepts).length > 0

/** 读真源目录下全部组包真源 → { 组: 包 }。 */
export function loadSources(dir = BASE_SRC) {
  const out = {}
  if (!fs.existsSync(dir)) return out
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) out[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
  return out
}

/**
 * 构建层面的组包解析(真源不改):
 *   · 概念组的书归概念组;两个概念组争同一本书 → 抛错。
 *   · 概念组 X 构建时,扫所有典故组,凡某条典故的 uses 里有落在 X 的书上的,整条并进 X 的 allusions(id 加来源组前缀 `<组>-<原 id>`)。
 *   · 典故组的 books 去掉已归概念组的书(其 allusions 的 uses 不动);可以因此为空,仍照常出。
 * 返回 { packs: { 组: 最终的包 }, merged: { 概念组: [并进来的 id…] }, owner: Map(书 → 概念组) }。
 */
export function resolveBases(sources) {
  const owner = new Map()
  for (const [g, p] of Object.entries(sources)) {
    if (!isConceptGroup(p)) continue
    for (const b of p.books || []) {
      if (owner.has(b) && owner.get(b) !== g) throw new Error(`书「${b}」同时在两个概念组「${owner.get(b)}」「${g}」里,归属不唯一`)
      owner.set(b, g)
    }
  }
  const packs = {}, merged = {}
  for (const [g, p] of Object.entries(sources)) {
    if (isConceptGroup(p)) {
      const mine = new Set(p.books || [])
      const add = {}
      for (const [y, q] of Object.entries(sources)) {
        if (y === g || isConceptGroup(q)) continue
        for (const [id, a] of Object.entries(q.allusions || {})) {
          if (!(a.uses || []).some((u) => mine.has(u.book))) continue
          const nid = `${y}-${id}`
          if (Object.hasOwn(p.allusions || {}, nid) || Object.hasOwn(add, nid)) throw new Error(`${g}:并入的典故 id「${nid}」相撞`)
          add[nid] = JSON.parse(JSON.stringify(a))
        }
      }
      const ids = Object.keys(add)
      if (ids.length) {
        merged[g] = ids
        const withA = { ...p, allusions: { ...(p.allusions || {}), ...add } }
        packs[g] = Object.fromEntries(TOP_KEYS.filter((k) => k in withA).map((k) => [k, withA[k]]))
      } else packs[g] = p
    } else {
      const books = (p.books || []).filter((b) => !owner.has(b))
      packs[g] = books.length === (p.books || []).length ? p : { ...p, books }
    }
  }
  return { packs, merged, owner }
}

/** 概念 id → 深度(没有前置 0,否则 1 + 前置里最深者);有环的不会走到这里(闸已拦)。 */
export function depths(concepts) {
  const memo = {}
  const d = (id, seen = new Set()) => {
    if (memo[id] != null) return memo[id]
    if (seen.has(id)) return 0
    seen.add(id)
    const ns = (concepts[id]?.needs || []).filter((n) => concepts[n])
    return (memo[id] = ns.length ? 1 + Math.max(...ns.map((n) => d(n, seen))) : 0)
  }
  Object.keys(concepts).forEach((id) => d(id))
  return memo
}

/** 一本书每章的前置条。 */
export function deriveNeeds(pack, concepts, limit = 6) {
  const dep = depths(concepts)
  const terms = Object.entries(concepts).map(([id, c]) => ({ id, words: [c.name, ...(c.aliases || [])].filter((w) => [...w].length >= 2) }))
  const chapters = {}
  for (const c of pack.chapters || []) {
    const text = (c.segs || []).map((s) => s.o || '').join('\n')
    const hit = []
    for (const { id, words } of terms) {
      let n = 0
      for (const w of words) n += text.split(w).length - 1
      if (n) hit.push({ id, n })
    }
    hit.sort((a, b) => dep[a.id] - dep[b.id] || b.n - a.n || (a.id < b.id ? -1 : 1))
    chapters[c.no] = hit.slice(0, limit).map((h) => h.id)
  }
  return chapters
}

// —— 命令行 ——
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const want = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  const have = fs.existsSync(BASE_SRC) ? fs.readdirSync(BASE_SRC).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')) : []
  const sources = loadSources()
  let resolved
  try { resolved = resolveBases(sources) } catch (e) { console.error('✗ ' + e.message); process.exit(1) }
  const groups = want.length ? want : [...new Set([...have, 'mingli'])]
  const books = makeBookGetter()
  fs.mkdirSync(OUT, { recursive: true })
  let bad = 0
  for (const grp of groups) {
    const src = path.join(BASE_SRC, `${grp}.json`)
    let pack = null
    if (fs.existsSync(src)) pack = resolved.packs[grp]
    else if (grp !== 'mingli') { console.error(`✗ ${grp}:没有真源 ${path.relative(ROOT, src)}`); bad++; continue }
    else console.log(`· ${grp}:还没有真源 ${path.relative(ROOT, src)},只出 pillars`)
    const mergedIds = new Set(resolved.merged[grp] || [])
    const bookIds = pack?.books || DESK_BOOKS.filter((b) => b.group === grp).map((b) => b.id)
    if (pack) {
      const { errors } = checkBase(pack, { books, mergedAllusions: mergedIds, allowEmptyBooks: !!sources[grp]?.books?.length, daodu: () => gatherDaodu(BATCHES[pack.group || grp]?.group ?? (pack.group || grp), bookIds) })
      for (const e of errors) console.error('✗ ' + e)
      if (errors.length) { bad += errors.length; console.error(`✗ ${grp}:${errors.length} 处不合,不落盘`); continue }
      const tnotes = []
      const tables = deriveTables(grp, pack, books, tnotes)
      if (tables.length) {
        const terr = checkTables(tables, { books, concepts: pack.concepts || {}, words: WORDS[WORDS_OF_GROUP[grp]] || [] })
        for (const e of terr) console.error('✗ ' + e)
        if (terr.length) { bad += terr.length; console.error(`✗ ${grp}:小表 ${terr.length} 处不合,不落盘`); continue }
        pack = { ...pack, tables }
      }
      // 观数:调候矩阵(站内 matrix/qiongtong.json)换成书桌落点,进组包的 tiaohou(命例盘三派镜头查它)
      const tqp = path.join(ROOT, 'src/data/mingli/matrix/qiongtong.json')
      if (grp === 'mingli' && fs.existsSync(tqp)) {
        const tiaohou = deriveTiaohou(JSON.parse(fs.readFileSync(tqp, 'utf8')))
        const terr = checkTiaohou(tiaohou, { books })
        for (const e of terr) console.error('✗ ' + e)
        if (terr.length) { bad += terr.length; console.error(`✗ ${grp}:调候矩阵 ${terr.length} 处不合,不落盘`); continue }
        pack = { ...pack, tiaohou }
      }
      if (grp === 'mingli') {      // 同一个命造几本书对看 / 学完去读 / 十四本先后 / 走一年(mingli-learn.mjs)
        const lerr = [], learn = loadLearn(books, lerr)
        for (const e of lerr) console.error('✗ ' + e)
        if (lerr.length) { bad += lerr.length; console.error(`✗ ${grp}:学习内容 ${lerr.length} 处不合,不落盘`); continue }
        pack = { ...pack, ...learn }
        console.log(`  学习内容:同造 ${learn.same?.length || 0} · 去读 ${learn.reads?.flat().length || 0} · 先后 ${learn.road?.length || 0} 站 · 走一年 ${learn.year?.length || 0} 干`)
      }
      fs.writeFileSync(path.join(OUT, `${grp}.base.json`), JSON.stringify(pack) + '\n')
      console.log(`✓ ${grp}.base.json(概念 ${Object.keys(pack.concepts || {}).length} · 出典 ${Object.keys(pack.allusions || {}).length}${mergedIds.size ? `,其中并入 ${mergedIds.size}` : ''} · 书 ${pack.books.length}${tables.length ? ` · 小表 ${tables.map((t) => t.title).join('、')}` : ''})`)
      for (const n of tnotes) console.log('  · ' + n)
    }
    for (const id of bookIds) {
      const bp = books(id)
      if (!bp) { console.error(`✗ ${grp}/${id}:清单里没有这本书`); bad++; continue }
      if (pack?.concepts && Object.keys(pack.concepts).length) {
        const ch = deriveNeeds(bp, pack.concepts)
        if (grp === 'mingli') for (const no of Object.keys(ch)) ch[no] = curatedNeeds(id, no, pack.concepts) || ch[no].slice(0, 3)      // 挑过的用挑过的
        fs.writeFileSync(path.join(OUT, `${id}.needs.json`), JSON.stringify({ book: id, chapters: ch }) + '\n')
        const filled = Object.values(ch).filter((a) => a.length).length
        console.log(`  ${id}.needs.json:${Object.keys(ch).length} 章,有前置条的 ${filled} 章`)
      }
      if (grp === 'mingli') {
        const items = derivePillars(bp)
        fs.writeFileSync(path.join(OUT, `${id}.pillars.json`), JSON.stringify({ book: id, items }) + '\n')
        const cs = items.filter((x) => x.kind === 'case')
        console.log(`  ${id}.pillars.json:命例 ${cs.length} · 泛举 ${items.length - cs.length} · 带大运 ${cs.filter((x) => x.dayun).length}`)
        // 卜筮两本的专属数据(第 5 批):增删卦例、梅花占例起数。本章图里的「起卦演算」指 meihua 的下标,故先出
        const extra = {}
        for (const [key, want, derive, check] of [['guali', 'zengshan', deriveGuali, checkGuali], ['meihua', 'meihua', deriveMeihua, checkMeihua]]) {
          const f = path.join(OUT, `${id}.${key}.json`)
          if (id !== want) { if (fs.existsSync(f)) fs.rmSync(f); continue }
          const gnotes = []
          const list = derive(bp, gnotes)
          for (const n of gnotes) console.log(`  · ${id} ${key}:${n}`)
          const gerr = check(list, bp)
          for (const e of gerr) console.error(`✗ ${id} · ${e}`)
          if (gerr.length) { bad += gerr.length; continue }
          extra[key] = list
          fs.writeFileSync(f, JSON.stringify({ book: id, items: list }) + '\n')
          console.log(`  ${id}.${key}.json:${list.length} 例`)
        }
        // 神峰通考:三种声音(说话人)与辟谬 → 立说对照;命理探原:起例演示与全书门目(第 5 批后半)。本章图的病药、起例两件指它们,故先出
        for (const [key, want, derive, check, wrap] of [
          ['voices', 'shenfeng', (b) => deriveVoices(b), checkVoices, (v) => v],
          ['bolun', 'shenfeng', () => deriveBolun(), checkBolun, (v) => ({ bolun: v })],
          ['qili', 'tanyuan', (b, n) => deriveQili(b, n), checkQili, (v) => ({ qili: v })],
        ]) {
          const f = path.join(OUT, `${id}.${key}.json`)
          if (id !== want) { if (fs.existsSync(f)) fs.rmSync(f); continue }
          const vnotes = []
          const v = derive(bp, vnotes)
          for (const n of vnotes) console.log(`  · ${id} ${key}:${n}`)
          const verr = check(v, bp)
          for (const e of verr) console.error(`✗ ${id} · ${e}`)
          if (verr.length) { bad += verr.length; continue }
          extra[key] = v
          fs.writeFileSync(f, JSON.stringify({ book: id, ...wrap(v) }) + '\n')
          if (key === 'voices') {
            const st = v.stats
            console.log(`  ${id}.voices.json:标了 ${st.marked} 段(张楠 ${st.zhang} · 旧说 ${st.old} · 后人 ${st.later} · 段中引文 ${st.inner} 处)· 拿不准没标 ${st.unsure} 段 · 命造 ${st.cases} · 小标题 ${st.heads} · 附录正文 ${st.appendix}`)
          } else if (key === 'bolun') console.log(`  ${id}.bolun.json:辟谬 ${v.miu.length} 条 · 立说 ${v.li.length} 条 · 四病 ${v.bingyao.bing.length} · 四药 ${v.bingyao.yao.length} · 病药对 ${v.bingyao.pairs.length}`)
          else console.log(`  ${id}.qili.json:起例 ${v.demos.length} 种 ${v.demos.reduce((a, d) => a + d.exs.length, 0)} 例 · 门目 ${v.vols.length} 门`)
        }
        // 本章图 / 段尾图(第 3 批):章题与「本身是一张表 / 一首口诀」的段 → 底座件 + 初始状态
        const figs = deriveFigs(bp, extra)
        const ferr = checkFigs(figs, bp, extra)
        for (const e of ferr) console.error(`✗ ${id} · ${e}`)
        if (ferr.length) { bad += ferr.length; continue }
        fs.writeFileSync(path.join(OUT, `${id}.figs.json`), JSON.stringify({ book: id, items: figs }) + '\n')
        const fh = figs.filter((f) => f.seg == null)
        console.log(`  ${id}.figs.json:章首图 ${fh.length} 枚 / ${new Set(fh.map((f) => f.ch)).size} 章 · 段尾图 ${figs.length - fh.length} 枚`)
        // 进阶书各自的形(第 4 批,mingli-xing.mjs):五行大义配属总图、李虚中甲子目录、渊海藏遁歌卡
        const xnotes = []
        const xing = deriveXing(id, bp, xnotes)
        for (const n of xnotes) console.log(`  · ${id} 形:${n}`)
        if (xing) {
          const xerr = checkXing(xing, bp, id)
          for (const e of xerr) console.error(`✗ ${id} · ${e}`)
          if (xerr.length) { bad += xerr.length; continue }
          fs.writeFileSync(path.join(OUT, `${id}.xing.json`), JSON.stringify({ book: id, xing }) + '\n')
          console.log(`  ${id}.xing.json:${xing.kind}`)
        } else if (fs.existsSync(path.join(OUT, `${id}.xing.json`))) fs.rmSync(path.join(OUT, `${id}.xing.json`))
        // 命例走读(站内 src/data/mingli/cases/<书>.json 有才出;滴天髓 17 例)
        const cp = path.join(ROOT, `src/data/mingli/cases/${id}.json`)
        if (fs.existsSync(cp)) {
          const walk = deriveWalk(JSON.parse(fs.readFileSync(cp, 'utf8')), bp)
          const werr = checkWalk(walk, bp, items)
          for (const e of werr) console.error(`✗ ${id} · ${e}`)
          if (werr.length) { bad += werr.length; continue }
          fs.writeFileSync(path.join(OUT, `${id}.walk.json`), JSON.stringify({ book: id, items: walk }) + '\n')
          console.log(`  ${id}.walk.json:走读 ${walk.length} 例 · ${walk.reduce((a, w) => a + w.steps.length, 0)} 步`)
        }
      }
    }
  }
  process.exit(bad ? 1 : 0)
}
