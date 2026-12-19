#!/usr/bin/env node
// 段旨补齐(书桌沉浸阅读「这一段讲」)—— 只补 marks.<章>.<段>.gist,读法包里别的键一概不动。
//
//   node scripts/desk/gist-fill.mjs prep  [书id…] [--chars 9000]   备料:每书按章切单元,写 in/<NN>.json 与提示 <NN>.md,
//                                                                  汇总 todo.json(工作流按它派代理)。已有段旨的段不再列。
//   node scripts/desk/gist-fill.mjs check <书id> <NN>              代理自查一个单元(只核不落盘;退出码 0 可收)
//   node scripts/desk/gist-fill.mjs apply [书id…] [--dry]          合入 scripts/authored/desk-study/<书id>.json,整包过 checkStudy 闸才写
//   node scripts/desk/gist-fill.mjs stats                          各书进度
//
// 规矩同读法起草(study-codex.mjs):原文 ≥ 21 字的段每段一句,≤ 30 字,照原文概括、不加评价,不套话头(GIST_HEAD_BANNED),
// 不指着材料说话(META_RE),守各组红线(redFor)。诗经是「诗旨」:一首一句,写在这一首诗题后的首段上。本草经不做(FORCE_OFF)。
// 工作目录 scripts/.desk-gist/(gitignore)。**只写 authored 里各书的 marks.gist**,其余字段原样。
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, getBook } from './concepts-lib.mjs'
import { checkStudy, TOP_KEYS, makeBookGetter } from './check-desk-study.mjs'
import { bookById, DESK_BOOKS } from './books.mjs'
import { GIST_BAD_HEAD, GIST_MIN_SEG, META_RE, redFor, FORCE_OFF, CLASS_OF, CLASS_NAME } from './study-codex.mjs'

const WORK = path.join(ROOT, 'scripts/.desk-gist')
const AUTH = path.join(ROOT, 'scripts/authored/desk-study')
const LIMIT = 30
export const BOOKS = ['lunyu', 'daodejing', 'zhuangzi', 'yijing', 'shijing', 'zhenquan', 'ditiansui', 'qiongtong', 'sanming', 'yuanhai',
  'lixuzhong', 'luoluzi', 'yuzhao', 'wuxingdayi', 'shenfeng', 'zengshan', 'meihua', 'ziwei', 'tanyuan']
const len = (s) => [...String(s ?? '')].length
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const writeJson = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(x, null, 2) + '\n') }
const pad = (n) => String(n).padStart(2, '0')
const curly = (t) => t.replace(/\u201c/g, '\u300c').replace(/\u201d/g, '\u300d').replace(/\u2018/g, '\u300e').replace(/\u2019/g, '\u300f')
  .replace(/,/g, '，').replace(/;/g, '；').replace(/:/g, '：').replace(/\?/g, '？').replace(/!/g, '！').trim()

/** 书名与红线:内置几本(道德经 / 论语 / 庄子 / 周易)在书单里没写 group,按来源 corpus 找同组的书借红线。 */
function metaOf(id) {
  const m = bookById(id) || {}
  const corpus = m.sources?.[0]?.[0] || m.group || ''
  let title = m.title
  if (!title && m.sources?.[0]) {
    try { title = readJson(path.join(ROOT, 'src/data', corpus, 'texts.json')).find((t) => t.slug === m.sources[0][1])?.title } catch { /* 无 */ }
  }
  let red
  if (id === 'yijing') red = '周易只讲卦爻辞与传文本身怎么说、为什么这么说，只释卦象义理，不下吉凶断语、不作算命口吻。'
  else if (m.group) red = redFor(id)
  else red = redFor(DESK_BOOKS.find((b) => b.group && b.sources?.[0]?.[0] === corpus)?.id || id)
  return { title: title || id, red, group: m.group || corpus }
}
const authored = (id) => readJson(path.join(AUTH, `${id}.json`))
const isPoemBook = (id) => id === 'shijing'

/** 这本书要写段旨的段:[{ch, seg, chTitle, o, t, poem?}] */
export function targets(id) {
  if ((FORCE_OFF[id] || []).includes('gist')) return []
  const book = getBook(id)
  const have = authored(id).marks || {}
  const out = []
  for (const c of book.chapters) {
    const segs = c.segs || []
    if (isPoemBook(id)) {
      segs.forEach((s, i) => {
        if (s.kind !== 'title') return
        let j = i + 1; const lines = []
        while (j < segs.length && segs[j].kind !== 'title') { lines.push(segs[j].o); j++ }
        if (!lines.length || have[c.no]?.[i + 1]?.gist) return
        out.push({ ch: c.no, seg: i + 1, chTitle: c.title || '', poem: s.o, o: lines.join('\n') })
      })
      continue
    }
    segs.forEach((s, i) => {
      if (!s.o || s.kind === 'title' || len(s.o) < GIST_MIN_SEG || have[c.no]?.[i]?.gist) return
      out.push({ ch: c.no, seg: i, chTitle: c.title || '', ...(s.label ? { label: s.label } : {}), o: s.o, ...(s.t ? { t: s.t } : {}) })
    })
  }
  return out
}

function units(items, budget) {
  const out = []; let cur = []; let n = 0
  for (const it of items) {
    const w = len(it.o)
    if (cur.length && ((n + w > budget && (cur[cur.length - 1].ch !== it.ch || n > budget * 1.4)) || cur.length >= 150)) { out.push(cur); cur = []; n = 0 }
    cur.push(it); n += w
  }
  if (cur.length) out.push(cur)
  return out
}

function prompt(id, inF, outF) {
  const b = metaOf(id)
  const cls = CLASS_OF[id]
  const poem = isPoemBook(id)
  return `你给《${b.title || id}》写${poem ? '「诗旨」' : '「段旨」'}——书桌沉浸阅读里每屏顶上那一行「这一段讲」。读者一屏只看这一段，段旨帮他先抓住这段在说什么。
${cls ? `这本书在读法里归「${CLASS_NAME[cls] || cls}」一类。` : ''}

输入文件是一个 JSON：items 数组，每项是一个要写的${poem ? '诗（o 是全诗，poem 是诗题，写在 seg 这一段上）' : '段（o 原文，t 站内白话译文，可参考；label 是段名如「彖」「初九」；chTitle 章名）'}。
${poem ? `规矩：
1. 一首一句，≤ ${LIMIT} 字，说这首诗写什么（人、事、情、景），照诗本身概括。
2. 《毛诗序》的美刺之说与今人读法不一的，只写诗面本身（如「女子盼望远行的丈夫归来」），不裁断、不替哪一家站队，不写「刺某公」这类序说当定论。
3. 不套话头：不以「本诗」「此诗」「诗中」「这首」起头；不写「表达了……之情」这类作文腔，直接说事。` : `规矩：
1. 每段一句，≤ ${LIMIT} 字（标点算字），照原文概括这一段讲什么：论点、所举之事、所立之法、所设之问。不加评价、不发挥、不讲意义。
2. 段旨不是译文：不要把原文逐字翻一遍，也不要照抄译文的句子；长段抓主干，短段说它在全章里干什么（设问、举例、收束、引经作证）。
3. **不要套话头**：不以「本段」「此段」「这一段」「本章」「书里」「书中」「经文」「原文」「作者」「文中」「这里」「此处」「述」「言」起头，开头六字内不用「指出」，直接说内容，如「以水喻上善：利万物而不争。」「问用兵，答以先计后战。」
4. 一章之内各段段旨要看得出推进，不要每段都是同一个句式。人物用原文称呼（孔子、庄子、任氏、沈氏），书名号「」『』用中文直角引号。`}
${b.red}
不指着材料或产品说话：不写「书桌」「App」「材料」「导读」「原文段号」这些字。

输出文件是一个 JSON 对象：键是「章号.段号」（照输入项的 ch、seg，如 "3.12"），值是这一句${poem ? '诗旨' : '段旨'}。输入里的每一项都要写，不多不少。

——
输入文件：${inF}
输出文件：${outF}（目录不在就建）

写完自查（只核不落盘）：
  cd ${ROOT} && node scripts/desk/gist-fill.mjs check ${id} ${path.basename(outF, '.json')}
它逐条列出不合的地方与原因。改到退出码 0 为止（至多三轮）。`
}

export function prep(ids, { chars = 9000 } = {}) {
  const todo = fs.existsSync(path.join(WORK, 'todo.json')) ? readJson(path.join(WORK, 'todo.json')).filter((t) => !ids.includes(t.book)) : []
  for (const id of ids) {
    const dir = path.join(WORK, id)
    const items = targets(id)
    const us = units(items, isPoemBook(id) ? chars * 0.6 : chars)
    fs.rmSync(path.join(dir, 'in'), { recursive: true, force: true })
    us.forEach((u, k) => {
      const tag = pad(k + 1)
      const inF = path.join(dir, 'in', `${tag}.json`), outF = path.join(dir, 'out', `${tag}.json`)
      writeJson(inF, { book: id, items: u })
      fs.writeFileSync(path.join(dir, 'in', `${tag}.md`), prompt(id, inF, outF) + '\n')
      todo.push({ book: id, unit: tag, items: u.length, chars: u.reduce((a, x) => a + len(x.o), 0), prompt: path.join(dir, 'in', `${tag}.md`), out: outF })
    })
    console.log(`${id}: ${items.length} 段 → ${us.length} 单元`)
  }
  writeJson(path.join(WORK, 'todo.json'), todo)
  console.log(`todo.json:${todo.length} 单元`)
}

const RED_WORDS = { mingli: /主富贵|必凶|此命|注定|必死|大吉|大凶/, zhongyi: /可治|主治|服用|剂量|疗效|治疗|功效/ }
/** 核一个单元:返回 { ok:{key:gist}, bad:[[key, 原因]], missing:[key] } */
export function checkUnit(id, tag) {
  const dir = path.join(WORK, id)
  const inp = readJson(path.join(dir, 'in', `${tag}.json`))
  const outF = path.join(dir, 'out', `${tag}.json`)
  if (!fs.existsSync(outF)) return { fatal: '没有输出文件' }
  let out
  try { out = readJson(outF) } catch (e) { return { fatal: `输出不是合法 JSON:${e.message}` } }
  const g = metaOf(id).group
  const red = Object.entries(RED_WORDS).find(([k]) => g === k)?.[1]
  const want = new Map(inp.items.map((x) => [`${x.ch}.${x.seg}`, x]))
  const ok = {}, bad = [], missing = []
  for (const [k, v0] of Object.entries(out)) {
    const it = want.get(k)
    if (!it) { bad.push([k, '输入里没有这一项']); continue }
    if (typeof v0 !== 'string' || !v0.trim()) { bad.push([k, '空']); continue }
    const v = curly(v0)
    if (len(v) > LIMIT) bad.push([k, `${len(v)} 字,超 ${LIMIT}`])
    else if (GIST_BAD_HEAD.test(v)) bad.push([k, `套话头「${GIST_BAD_HEAD.exec(v)[0]}」`])
    else if (/^(本诗|此诗|诗中|这首)/.test(v)) bad.push([k, '套话头(诗)'])
    else if (META_RE.test(v)) bad.push([k, `有「${META_RE.exec(v)[0]}」`])
    else if (red && red.test(v)) bad.push([k, `红线词「${red.exec(v)[0]}」`])
    else if (it.t && len(v) >= 12 && it.t.includes(v.replace(/[。；，]$/, ''))) bad.push([k, '照抄了译文'])
    else ok[k] = v
  }
  for (const k of want.keys()) if (!(k in out)) missing.push(k)
  return { ok, bad, missing, total: want.size }
}

export function apply(ids, { dry = false } = {}) {
  for (const id of ids) {
    const dir = path.join(WORK, id, 'in')
    if (!fs.existsSync(dir)) { console.log(`${id}: 没备料`); continue }
    const pack = authored(id)
    const marks = pack.marks || {}
    let add = 0, skip = 0
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
      const r = checkUnit(id, f.replace('.json', ''))
      if (r.fatal) { if (r.fatal !== '没有输出文件') console.log(`  ${id} ${f}: ${r.fatal}`); continue }
      skip += r.bad.length + r.missing.length
      for (const [k, v] of Object.entries(r.ok)) {
        const [ch, seg] = k.split('.')
        marks[ch] ??= {}
        marks[ch][seg] = { ...(marks[ch][seg] || {}), gist: v }
        add++
      }
    }
    // 章、段按数字序
    const sorted = Object.fromEntries(Object.keys(marks).sort((a, b) => a - b).map((ch) => [ch,
      Object.fromEntries(Object.keys(marks[ch]).sort((a, b) => a - b).map((s) => [s, marks[ch][s]]))]))
    const merged = { ...pack, marks: sorted }
    // 原键序不动;没有 marks 的书把它插在 TOP_KEYS 里排在它后面的第一个键之前
    const keys = Object.keys(pack)
    if (!keys.includes('marks')) {
      const after = TOP_KEYS.slice(TOP_KEYS.indexOf('marks') + 1)
      const at = keys.findIndex((k) => after.includes(k))
      keys.splice(at < 0 ? keys.length : at, 0, 'marks')
    }
    const next = Object.fromEntries(keys.map((k) => [k, merged[k]]))
    // 只拦这次新带进来的错:真源本身在 build-study 之前就不全(如周易 v、背诵组)的那几条不算
    const books = makeBookGetter()
    const before = new Set(checkStudy(pack, getBook(id), { books }).errors || [])
    const errs = (checkStudy(next, getBook(id), { books }).errors || []).filter((e) => !before.has(e))
    if (errs.length) { console.log(`✗ ${id}: 整包过闸 ${errs.length} 处不合,不写`); errs.slice(0, 10).forEach((e) => console.log('   ', e)); continue }
    // 照原文件的缩进写回(各书一份是 1 格一份是 2 格),免得一处段旨带出整份文件的 diff
    const raw = fs.readFileSync(path.join(AUTH, `${id}.json`), 'utf8')
    const indent = (/\n( +)"/.exec(raw)?.[1] || '  ').length
    if (!dry) fs.writeFileSync(path.join(AUTH, `${id}.json`), JSON.stringify(next, null, indent) + '\n')
    console.log(`${dry ? '(dry) ' : ''}${id}: 段旨 +${add}${skip ? `,未收 ${skip}` : ''}`)
  }
}

function stats() {
  for (const id of BOOKS) {
    const want = targets(id).length
    const dir = path.join(WORK, id, 'out')
    const done = fs.existsSync(dir) ? fs.readdirSync(dir).length : 0
    const units = fs.existsSync(path.join(WORK, id, 'in')) ? fs.readdirSync(path.join(WORK, id, 'in')).filter((f) => f.endsWith('.json')).length : 0
    console.log(`${id.padEnd(11)} 待写 ${String(want).padStart(5)} 段 · 输出 ${done}/${units} 单元`)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, ...rest] = process.argv.slice(2)
  const flag = (n, d) => { const i = rest.indexOf(n); if (i < 0) return d; const v = rest[i + 1]; rest.splice(i, 2); return v }
  const chars = Number(flag('--chars', 9000))
  const dry = rest.includes('--dry'); const args = rest.filter((x) => x !== '--dry')
  if (cmd === 'prep') prep(args.length ? args : BOOKS, { chars })
  else if (cmd === 'check') {
    const [id, tag] = args
    const r = checkUnit(id, tag)
    if (r.fatal) { console.log('✗', r.fatal); process.exit(1) }
    r.bad.forEach(([k, why]) => console.log(`✗ ${k}:${why}`))
    if (r.missing.length) console.log(`✗ 缺 ${r.missing.length} 项:${r.missing.slice(0, 30).join(' ')}`)
    console.log(`${Object.keys(r.ok).length}/${r.total} 可收`)
    process.exit(r.bad.length || r.missing.length ? 1 : 0)
  } else if (cmd === 'apply') apply(args.length ? args : BOOKS, { dry })
  else if (cmd === 'stats') stats()
  else { console.log('用法见文件头'); process.exit(2) }
}
