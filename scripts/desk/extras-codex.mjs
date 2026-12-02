#!/usr/bin/env node
// 组包的「小史」history 与「入门十课」course · 本机 Codex CLI 产出(docs/desk-reading-spec.md §6.4b、§6.5 第 3、5 条)。
// 做法照 concepts-codex.mjs:`codex exec` 子进程、stdin 关掉、已有输出跳过、连续 3 个单元失败即停(退出码 3 = 额度 / 限流)、
// 有零星失败退出码 1、全成 0。只认概念批次(BATCHES 里 kind=concept 的键);工作目录 scripts/.desk-concepts/<批次>/(已 gitignore)。
//
//   node scripts/desk/extras-codex.mjs <批次> history         [--force] [--prep-only] [--work DIR]
//   node scripts/desk/extras-codex.mjs <批次> history --verify [--force] [--work DIR]
//   node scripts/desk/extras-codex.mjs <批次> course-outline  [--force] [--prep-only] [--work DIR]
//   node scripts/desk/extras-codex.mjs <批次> course          [--concurrency 3] [--units 1,3] [--force] [--prep-only] [--work DIR]
//   (入库:extras-apply.mjs <批次>)
//
// history       :一次会话。history/in.json(组名、书目按成书先后、材料 = 家级导读 + 各书书级导读〔逐段〕+ 相关人物志、一节样例)
//                 → Codex 写 history/out.json({history:[…]})→ 脚本按闸 B10 / B14 逐节核,不合的节剔掉,原因记进 history/sanitized.json。
//   history --verify:另起一次会话核 in.json + out.json,就地改;改前留 history/out.draft.json;核后节数 < 改前 6 成或不合法就还原
//                 (状态记 history/verify-state.json:ok / restored / failed)。
// course-outline:一次会话。course/outline.in.json(真源里这一批的概念、各书章目、站内读法路径)→ Codex 排 8–10 课
//                 → 脚本核卡 id 与章在 → course/outline.json。**到此为止,人审后才往下**。
// course        :读审过的 course/outline.json,每课一个单元:course/in/<NN>.json(这一课的提纲、点到的卡、点到的几章原文)
//                 → Codex 写 course/out/<NN>.json({title,note,steps})→ 脚本按闸 B13 核、剔不合的步。
// --prep-only   :只装配 in.json(并报字数),不起 Codex。
import fs from 'node:fs'
import path from 'node:path'
import { checkBase, gatherDaodu, LIMITS, BASE_SRC, TOP_KEYS, WORDS, WORDS_OF_GROUP } from './check-desk-base.mjs'
import { ROOT, workDir, batchOf, chronological, titleOf, getBook as defaultGetBook, runCodex as defaultRunCodex, len, LIMIT_RE, redOf, COMMON } from './concepts-lib.mjs'
import { bookById } from './books.mjs'

export const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
export const writeJson = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n') }
const strip = (s) => String(s ?? '').replace(/\*\*/g, '')
/** in.json 的大小按字计(JSON 整体)。 */
export const sizeOf = (j) => len(JSON.stringify(j))

// ───────────────────────── 材料 ─────────────────────────
/**
 * 一篇导读(家级 school.json 或书级 daodu/<slug>.json)→ 逐段的材料条目:
 *   段落 / lead / pull → 字符串;h2 → {h2};quote → {quote, translation?};table → {table: caption, rows};figure → 只留 caption(字符串)。
 *   refs(凡例与统计口径)不给。centralIdea 作第一段。全部去掉 ** 记号——闸回查 quotes 时比的就是去 ** 后的全文,每个字符串都是它的子串。
 */
export function docParas(doc) {
  if (!doc || typeof doc !== 'object') return []
  const out = []
  if (typeof doc.centralIdea === 'string' && doc.centralIdea) out.push(strip(doc.centralIdea))
  for (const b of doc.blocks || []) {
    if (!b || typeof b !== 'object') continue
    if (['lead', 'p', 'pull'].includes(b.type) && b.text) out.push(strip(b.text))
    else if (b.type === 'h2' && b.text) out.push({ h2: strip(b.text) })
    else if (b.type === 'quote' && b.original) out.push({ quote: strip(b.original), ...(b.translation ? { translation: strip(b.translation) } : {}) })
    else if (b.type === 'table') out.push({ table: strip(b.caption || ''), rows: (b.rows || []).map((r) => (Array.isArray(r) ? r.map(strip) : [])) })
    else if (b.type === 'figure' && b.caption) out.push(strip(b.caption))
  }
  return out
}
const paraText = (p) => (typeof p === 'string' ? p : p.h2 || [p.quote, p.translation, p.table, ...(p.rows || []).flat()].filter(Boolean).join('\n'))

/** 导读文件(跟 aliasOf 走,同 daoduWhole)。 */
export function loadDaoduDoc(corpus, slug) {
  let cur = slug
  for (let hop = 0; hop < 3 && cur; hop++) {
    const fp = path.join(ROOT, `src/data/${corpus}/daodu/${cur}.json`)
    if (!fs.existsSync(fp)) return null
    const d = readJson(fp)
    if (d?.aliasOf && !Array.isArray(d.blocks)) { cur = d.aliasOf; continue }
    return d
  }
  return null
}
/** 一本书桌书在站内的 [corpus, slug] 们(周易走 buildYijing,书级导读在 yijing/zhouyi)。 */
export function siteSources(bookId) {
  const b = bookById(bookId)
  if (!b) return []
  return b.sources ? b.sources.map(([c, s]) => [c, s]) : b.build === 'yijing' ? [['yijing', 'zhouyi']] : []
}

/**
 * 人物志里与这一批书相关的人:① books 与这些书的站内 slug 有交集;② 名字(≥ 2 字)出现在这些书的书级导读里;
 * ③ 与这一组同组、又没有挂任何书的(易学诸家那种)。宁多勿漏。每人给 name / label / note / paragraphs(易学十家 paragraphs 为空,只有 note)。
 */
export function pickPeople(people, { slugs, texts = '', group }) {
  const slugSet = new Set(slugs)
  const out = []
  for (const p of people || []) {
    const books = p.books || []
    const why = books.some((s) => slugSet.has(s)) ? 'books' : (len(p.name) >= 2 && texts.includes(p.name)) ? 'named' : (p.group === group && !books.length) ? 'group' : null
    if (!why) continue
    out.push({ name: p.name, label: p.label || '', note: strip(p.note || ''), paragraphs: (p.paragraphs || []).map(strip), why })
  }
  return out
}

export const HISTORY_CAP = 120000
/**
 * 装配小史的 in.json。src = { school: 家级导读 doc | null, daodus: [{id, title, docs:[doc…]}], people: 人物志 people 数组, sample: 样例一节 | null }。
 * 超过 cap 字时依次收窄(每步之后再量):
 *   ① 家级导读只留「含本批次书名 / 撰人名」的段(小标题保留在命中段之前,保住上下文);
 *   ② 人物只留 books 对得上的;
 *   ③ 书级导读也按 ① 收窄。
 * 返回 { input, trim:[收窄步骤], size }。
 */
export function buildHistoryInput(batch, books, src, { cap = HISTORY_CAP } = {}) {
  const school = docParas(src.school)
  const daodu = src.daodus.map((d) => ({ book: d.id, title: d.title, paras: d.docs.flatMap(docParas) }))
  const bookTexts = daodu.map((d) => d.paras.map(paraText).join('\n')).join('\n')
  let people = pickPeople(src.people, { slugs: books.flatMap((b) => b.slugs || []), texts: bookTexts, group: batch.group })
  const keyNames = [...new Set([...books.map((b) => b.title), ...people.filter((p) => p.why === 'books').map((p) => p.name)])].filter((s) => len(s) >= 2)
  const filterParas = (paras) => {
    const keep = []
    let pendingH2 = null
    for (const p of paras) {
      if (typeof p === 'object' && p.h2) { pendingH2 = p; continue }
      if (keyNames.some((n) => paraText(p).includes(n))) { if (pendingH2) { keep.push(pendingH2); pendingH2 = null } keep.push(p) }
    }
    return keep
  }
  const make = (schoolParas, dd, ppl) => ({
    batch: batch.key, group: batch.group,
    books: books.map(({ id, title }) => ({ id, title })),
    material: {
      school: schoolParas,
      daodu: dd,
      people: ppl.map(({ why, ...p }) => p),
    },
    ...(src.sample ? { sample: src.sample } : {}),
    limits: { sections: '4–6', title: LIMITS.title, bodyParas: LIMITS.bodyParas, body: LIMITS.body, quotes: `1–${LIMITS.historyQuotes}` },
  })
  const trim = []
  let schoolP = school, dd = daodu
  let input = make(schoolP, dd, people)
  if (sizeOf(input) > cap) { schoolP = filterParas(school); trim.push(`家级导读只留含书名 / 撰人的段:${school.length} → ${schoolP.length} 段`); input = make(schoolP, dd, people) }
  if (sizeOf(input) > cap) { const n = people.length; people = people.filter((p) => p.why === 'books'); trim.push(`人物只留挂了这些书的:${n} → ${people.length} 人`); input = make(schoolP, dd, people) }
  if (sizeOf(input) > cap) { const n0 = dd.reduce((a, d) => a + d.paras.length, 0); dd = daodu.map((d) => ({ ...d, paras: filterParas(d.paras) })); trim.push(`书级导读也只留含书名 / 撰人的段:${n0} → ${dd.reduce((a, d) => a + d.paras.length, 0)} 段`); input = make(schoolP, dd, people) }
  return { input, trim, size: sizeOf(input), over: sizeOf(input) > cap }
}

// ───────────────────────── 小史:校验 ─────────────────────────
/** 小史里不许出现的「指着材料 / 产品说话」的词(写给读者)。 */
export const HISTORY_META_RE = /本\s*App|(?:据|上述|这些|所给|给的)材料|材料(?:里|中|说)|导读说|导读里|导读中|家级导读|书级导读|人物志|in\.json|out\.json/
const curly = (t) => (typeof t === 'string' ? t.replace(/“/g, '「').replace(/”/g, '」').replace(/‘/g, '『').replace(/’/g, '』') : t)
/**
 * 小史逐节核:键只留 title / body / quotes;引号改直角(quotes 是原文子串,不动);有指着材料说话的词整节剔;
 * 再用 check(节) → 闸报错数组(构造只带这一节 history 的临时包过 checkBase)剔不合的节。返回 { list, dropped:[{i, title, why}] }。
 */
export function sanitizeHistory(raw, check) {
  const list = [], dropped = []
  const arr = Array.isArray(raw?.history) ? raw.history : null
  if (!arr) return { list, dropped: [{ i: -1, title: '', why: '没有 history 数组' }] }
  arr.forEach((h, i) => {
    const title = typeof h?.title === 'string' ? h.title : ''
    if (!h || typeof h !== 'object' || Array.isArray(h)) { dropped.push({ i, title, why: '不是对象' }); return }
    const sec = { title: curly(h.title), body: Array.isArray(h.body) ? h.body.map(curly) : h.body, quotes: h.quotes }
    const meta = HISTORY_META_RE.exec(JSON.stringify([sec.title, sec.body]))
    if (meta) { dropped.push({ i, title, why: `有指着材料 / 产品说话的词「${meta[0]}」` }); return }
    const errs = check(sec)
    if (errs.length) { dropped.push({ i, title, why: errs.map((e) => e.replace(/^.*? · history\[0\]/, '')).slice(0, 3).join(' | ') }); return }
    list.push(sec)
  })
  return { list, dropped }
}
/** 给 sanitizeHistory 的 check:构造临时包过 checkBase,只取 history 的报错。 */
export const historyChecker = (batch, { books, daodu, words }) => (sec) =>
  checkBase({ group: batch.key, v: 1, books: batch.books, history: [sec] }, { books, daodu, words }).errors.filter((e) => e.includes('history['))

// ───────────────────────── 十课:提纲 ─────────────────────────
/** 各书章目:[{book, title, chapters:[{ch, title, segs}]}](书按成书先后)。 */
export function chapterLists(books, getBook) {
  return books.map((b) => {
    const p = getBook(b.id)
    return { book: b.id, title: b.title, chapters: (p?.chapters || []).map((c) => ({ ch: c.no, title: c.title || '', segs: (c.segs || []).length })) }
  })
}
/** 装配提纲的 in.json:concepts 取真源(id、name、tier、needs、brief),章目,读法路径(reading-home.json 里该组那一条,有才给)。 */
export function buildOutlineInput(batch, books, { concepts, getBook, readingPath }) {
  return {
    batch: batch.key, group: batch.group,
    concepts: Object.entries(concepts).map(([id, c]) => ({ id, name: c.name, tier: c.tier, needs: c.needs || [], brief: c.brief })),
    books: chapterLists(books, getBook),
    ...(readingPath ? { readingPath } : {}),
    limits: { lessons: '8–10', title: LIMITS.title, note: LIMITS.note, concepts: '2–4', chapters: '1–3' },
  }
}
/**
 * 提纲校验:每课 title(≤ 20)、note(≤ 40,可省)、concepts(须在真源,去重,2–4)、chapters(须在章目,1–3)。
 * 不合的卡 id / 章去掉;去完 concepts < 1 或 chapters < 1 的课整课剔。返回 { list, log }。
 */
export function sanitizeOutline(raw, { conceptIds, chapterSet }) {
  const log = {}
  const bump = (r) => { log[r] = (log[r] || 0) + 1 }
  const list = []
  for (const l of Array.isArray(raw?.course) ? raw.course : []) {
    if (!l || typeof l !== 'object') { bump('课不是对象(剔)'); continue }
    if (typeof l.title !== 'string' || !l.title || len(l.title) > LIMITS.title) { bump('title 缺或超 20 字(剔)'); continue }
    const note = typeof l.note === 'string' && l.note ? curly(l.note) : null
    if (note && len(note) > LIMITS.note) bump('note 超 40 字(去掉 note)')
    const cs = [...new Set((Array.isArray(l.concepts) ? l.concepts : []).filter((c) => typeof c === 'string'))]
    const csOk = cs.filter((c) => conceptIds.has(c))
    if (csOk.length < cs.length) bump('卡 id 不在真源(去掉)')
    if (csOk.length > 4) bump('卡多于 4 张(截到 4)')
    const chs = (Array.isArray(l.chapters) ? l.chapters : []).filter((c) => c && typeof c === 'object').map((c) => ({ book: c.book, ch: c.ch }))
    const chOk = chs.filter((c) => chapterSet.has(`${c.book}|${c.ch}`)).filter((c, i, a) => a.findIndex((x) => x.book === c.book && x.ch === c.ch) === i)
    if (chOk.length < chs.length) bump('章不在章目或重复(去掉)')
    if (chOk.length > 3) bump('章多于 3 处(截到 3)')
    if (!csOk.length || !chOk.length) { bump('去完没有卡或没有章(剔)'); continue }
    list.push({ title: curly(l.title), ...(note && len(note) <= LIMITS.note ? { note } : {}), concepts: csOk.slice(0, 4), chapters: chOk.slice(0, 3) })
  }
  return { list, log }
}

// ───────────────────────── 十课:每课 ─────────────────────────
export const LONG_CHAPTER = { segs: 40, chars: 6000, maxKept: 60, head: 10 }
const cut = (s, n) => (len(s) > n ? [...s].slice(0, n).join('') : s)
/**
 * 一章给哪些段:章不长(≤ 40 段且原文 ≤ 6000 字)整章给;长章只给含这几张卡名字 / 别称(取 ≥ 2 字的,没有才用单字)的段及其前后各一段,
 * 外加卡上已挂在这一章的落点段;一段也没命中就给开头 10 段;合计至多 60 段。返回 { segs:[{seg,o,t?}], trimmed }。
 */
export function chapterSegs(chapter, terms, anchorSegs = new Set(), opt = LONG_CHAPTER) {
  const segs = chapter.segs || []
  const all = segs.map((s, i) => ({ seg: i, o: s.o || '', ...(s.t ? { t: cut(s.t, 300) } : {}) }))
  const chars = segs.reduce((a, s) => a + len(s.o), 0)
  if (segs.length <= opt.segs && chars <= opt.chars) return { segs: all, trimmed: false }
  const long = terms.filter((t) => len(t) >= 2)
  const ts = long.length ? long : terms
  const keep = new Set()
  segs.forEach((s, i) => {
    if (anchorSegs.has(i) || ts.some((t) => (s.o || '').includes(t))) for (const j of [i - 1, i, i + 1]) if (j >= 0 && j < segs.length) keep.add(j)
  })
  if (!keep.size) for (let i = 0; i < Math.min(opt.head, segs.length); i++) keep.add(i)
  const idx = [...keep].sort((a, b) => a - b).slice(0, opt.maxKept)
  return { segs: idx.map((i) => all[i]), trimmed: true }
}
/** 装配一课的 in.json:提纲、点到的卡(含卡上落点与那一段原文)、点到的几章(按上面裁)。返回 { input, allowed:Set("book|ch|seg") }。 */
export function buildLessonInput(lesson, no, { concepts, getBook, titleOf: tOf = (id) => id }) {
  const segText = (at) => { const c = getBook(at.book)?.chapters?.find((x) => x.no === at.ch); return c?.segs?.[at.seg]?.o ?? null }
  const allowed = new Set()
  const cards = lesson.concepts.map((id) => {
    const c = concepts[id]
    const anchors = []
    for (const [kind, list] of [['rule', c.rules], ['cite', c.cites], ['eg', c.eg ? [c.eg] : []]]) {
      for (const r of list || []) {
        if (!r?.at || r.at.seg == null) continue
        const o = segText(r.at)
        if (o == null) continue
        anchors.push({ kind, book: r.at.book, ch: r.at.ch, seg: r.at.seg, note: r.note || '', o: cut(o, 300) })
        allowed.add(`${r.at.book}|${r.at.ch}|${r.at.seg}`)
      }
    }
    return { id, name: c.name, aliases: c.aliases || [], tier: c.tier, brief: c.brief, body: c.body || [], anchors }
  })
  const terms = lesson.concepts.flatMap((id) => [concepts[id].name, ...(concepts[id].aliases || [])])
  const chapters = lesson.chapters.map(({ book, ch }) => {
    const c = getBook(book)?.chapters?.find((x) => x.no === ch)
    const anchorSegs = new Set(cards.flatMap((cd) => cd.anchors).filter((a) => a.book === book && a.ch === ch).map((a) => a.seg))
    const { segs, trimmed } = chapterSegs(c || { segs: [] }, terms, anchorSegs)
    for (const s of segs) allowed.add(`${book}|${ch}|${s.seg}`)
    return { book, bookTitle: tOf(book), ch, title: c?.title || '', ...(trimmed ? { trimmed: true, total: c.segs.length } : {}), segs }
  })
  return { input: { lesson: { no, ...lesson }, cards, chapters, limits: { steps: `1–${LIMITS.courseSteps}`, title: LIMITS.title, note: LIMITS.note } }, allowed }
}
/**
 * 一课的输出核:每步恰为 {concept}(须是这一课的卡)或 {at:{book,ch,seg}}(须在 allowed 里);别的键去掉;连着重复的步并掉;至多 12 步;
 * 然后 check({title,note,steps}) → 闸 B13 报错(按 steps[i] 剔步;title / note 不合退回提纲的)。
 * 至少要有一张卡、一段原文。返回 { lesson, why } 或 { fail }。
 */
export function sanitizeLesson(raw, { outline, cardIds, allowed, check }) {
  const why = {}
  const bump = (r) => { why[r] = (why[r] || 0) + 1 }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.steps)) return { fail: '没有 steps 数组' }
  let title = typeof raw.title === 'string' && raw.title && len(raw.title) <= LIMITS.title ? curly(raw.title) : outline.title
  if (raw.title != null && title !== curly(raw.title)) bump('title 不合,用提纲的')
  let note = typeof raw.note === 'string' && raw.note && len(raw.note) <= LIMITS.note ? curly(raw.note) : outline.note
  if (raw.note != null && note !== curly(raw.note)) bump('note 不合,用提纲的')
  let steps = []
  for (const s of raw.steps) {
    if (!s || typeof s !== 'object') { bump('步不是对象'); continue }
    const hasC = s.concept != null, hasA = s.at != null
    if (hasC === hasA) { bump('步须恰有 concept 或 at 之一'); continue }
    if (hasC) { if (!cardIds.has(s.concept)) { bump('concept 不是这一课的卡'); continue } steps.push({ concept: s.concept }); continue }
    const at = s.at
    if (!at || typeof at !== 'object' || !allowed.has(`${at.book}|${at.ch}|${at.seg}`)) { bump('at 不在给的段里'); continue }
    steps.push({ at: { book: at.book, ch: at.ch, seg: at.seg } })
  }
  steps = steps.filter((s, i) => i === 0 || JSON.stringify(s) !== JSON.stringify(steps[i - 1]))
  if (steps.length > LIMITS.courseSteps) { bump('多于 12 步,截掉'); steps = steps.slice(0, LIMITS.courseSteps) }
  for (let pass = 0; pass < 3; pass++) {
    const lesson = { title, ...(note ? { note } : {}), steps }
    const errs = check(lesson)
    if (!errs.length) break
    const bad = new Set()
    for (const e of errs) {
      const m = /course\[0\]\.steps\[(\d+)\]/.exec(e)
      if (m) { bad.add(Number(m[1])); bump('闸:步不合'); continue }
      if (/title/.test(e)) { title = outline.title; bump('闸:title 不合,用提纲的'); continue }
      if (/note/.test(e)) { note = outline.note; bump('闸:note 不合,用提纲的'); continue }
      return { fail: `闸报错:${e}` }
    }
    steps = steps.filter((_, i) => !bad.has(i))
  }
  if (!steps.some((s) => s.concept) || !steps.some((s) => s.at)) return { fail: '剔完后没有卡或没有原文段(卡与原文要交替着走)' }
  const final = { title, ...(note ? { note } : {}), steps }
  const left = check(final)
  if (left.length) return { fail: `剔了仍不过闸:${left[0]}` }
  return { lesson: final, why }
}
/** 给 sanitizeLesson 的 check:真源概念 + 这一课,过 checkBase,只取 course 的报错。 */
export const lessonChecker = (batch, concepts, { books, daodu, words }) => (lesson) =>
  checkBase({ group: batch.key, v: 1, books: batch.books, concepts, course: [lesson] }, { books, daodu, words }).errors.filter((e) => e.includes('course['))

// ───────────────────────── 入库合并(extras-apply 用) ─────────────────────────
/** 把 history / course(给了才动,整键覆写)并进组包;键按 TOP_KEYS 排,不认的键排末尾。 */
export function mergeExtras(pack, { history, course } = {}) {
  const p = { ...pack }
  if (history) p.history = history
  if (course) p.course = course
  const out = {}
  for (const k of TOP_KEYS) if (p[k] !== undefined) out[k] = p[k]
  for (const k of Object.keys(p)) if (!(k in out)) out[k] = p[k]
  return out
}
export const lessonNo = (n) => String(n).padStart(2, '0')

// ───────────────────────── 指令 ─────────────────────────
export function texts(batch, bookList) {
  const RED = redOf(batch)
  const names = `《${bookList.map((b) => b.title).join('》《')}》`
  const HISTORY = `你在给古籍学习 App 写${names}这一组书的「小史」。读者是成年的自学者,已经在读这几本书,想知道它们之间的来路。

输入 in.json:
- books:这一组的书(id、书名),已按成书先后排;
- material:能用的全部依据——school(这一门的总述,逐段)、daodu(各书的介绍,逐段,标了书 id 与书名)、people(与这些书的撰人、注家相关的人物小传)。段落是字符串;{h2} 是小标题;{quote, translation} 是引的古书原文与译文;{table, rows} 是表;
- sample:一节现成的小史(讲的是另一组书),**只作格式与篇幅的参考,不要学它的内容,也不要照它的路数写**;
- limits:字数上限。

任务:写 4–6 节小史,讲这一组书之间的来路——谁先谁后、谁承谁、谁驳谁,各书在这条线上站在哪里。
- 每节 title ≤ ${LIMITS.title} 字;body 1–${LIMITS.bodyParas} 段,每段 ≤ ${LIMITS.body} 字;quotes 1–${LIMITS.historyQuotes} 句。
- **每节的说法只能来自 material**:人、事、年代、书名、版本、真伪,material 里没写到的一概不添,不凭记忆补;material 各处说法不一的并陈,不裁断;拿不准的不写。
- quotes:从 material 里原样截取的句子,给这一节的说法作凭据——必须是 material 里**某一个字符串的精确子串**(不跨段拼接、不改一个字、不改标点),每句 10–80 字为宜。
- 写给读者看:不要出现「本 App」「材料里」「导读说」「人物志」「in.json」这类指着材料说话的词;要指一本书就说书名(说这一组收了哪几部时,可以说「书桌里收的……」)。
- 节与节顺着时间或脉络往下走,不要每节都把几本书从头罗列一遍。
${RED}
out.json:{"history":[{"title":"…","body":["…"],"quotes":["…"]}]}${COMMON}`

  const HISTORY_VERIFY = `你在核查古籍学习 App 里${names}这一组书的「小史」。out.json 是别人起草的,in.json 是起草时的全部依据(material)。逐节核对,**就地改 out.json**:
- body 里每个说法(人、事、年代、先后、承接、真伪)能否在 material 里找到支撑;找不到的(凭记忆写的、说过头的、把各家不一说成定论的)改成 material 里的说法或删掉;**不新添 material 之外的内容**;
- quotes 每句是否是 material 里某一个字符串的精确子串(逐字逐标点);不是的换成真原句或删掉;每节至少留 1 句,一句也留不下的整节删;
- 有没有「本 App」「材料里」「导读说」「人物志」这类指着材料说话的词,有就改成对读者说的话;
- 红线(下面);字数(title ≤ ${LIMITS.title}、body 每段 ≤ ${LIMITS.body}、至多 ${LIMITS.bodyParas} 段、quotes 1–${LIMITS.historyQuotes} 句)。
格式不变。最后一句话说明改了几处。
${RED}${COMMON}`

  const OUTLINE = `你在给古籍学习 App 排${names}这一组书的「入门十课」:一个没学过的读者跟着走完,能从最底下的名目一步步走到这组书的核心说法。每一课让他看两三张概念卡,再去书里读讲它们的原文。

输入 in.json:
- concepts:这一组已写好的概念卡(id、name、tier〔basic 底座 / concept 概念〕、needs〔先懂哪几张〕、brief);
- books:各书章目(书 id、书名、chapters:[{ch 章号, title 章名, segs 段数}]),书已按成书先后排;
- readingPath:站内为这一门排的读法次第(可能没有),可作参考;
- limits:字数上限。

任务:排 8–10 课。
- 次序:先底座后概念;一张卡的 needs 应在它之前或同一课里出现;课与课一步一步往上走,最后几课落到这组书的核心说法。
- 每课:title「第一课 ……」(「第N课」加几个字点题,≤ ${LIMITS.title} 字);note ≤ ${LIMITS.note} 字,一句话说这一课要弄明白什么;concepts 2–4 张卡的 id(只能用 in.json 里的);chapters 1–3 处读原文的去处 [{"book":"书 id","ch":章号}](只能用章目里有的,挑讲这几张卡讲得最直接、篇幅不太长的章)。
- 不必用完所有卡;同一张卡最好只在一课里出现。
${RED}
out.json:{"course":[{"title":"第一课 ……","note":"…","concepts":["…"],"chapters":[{"book":"…","ch":1}]}]}${COMMON}`

  const LESSON = `你在给古籍学习 App 排${names}这一组书「入门十课」里的一课。

输入 in.json:
- lesson:这一课的提纲(no 课号、title、note、concepts、chapters);
- cards:这一课点到的概念卡(id、name、aliases、brief、body;anchors 是卡上已挂的原文落点 book / ch / seg 和那一段原文 o);
- chapters:这一课读原文的几章(book、ch、title;segs 逐段给 seg 段号、o 原文、t 站内译文〔可能有错,以原文为准〕;trimmed 为 true 的长章只给了与这几张卡相关的段);
- limits:字数上限。

任务:排这一课的 steps(1–${LIMITS.courseSteps} 步),**卡与原文交替着走**:先看一张卡,再读书里讲它的一段(或两段),再看下一张卡……
- 每步恰是 {"concept":"卡 id"} 或 {"at":{"book":"书 id","ch":章号,"seg":段号}} 之一,不带别的键;
- concept 只用 cards 里的 id;at 只能指 chapters 的 segs 或 cards 的 anchors 里给了的段(book / ch / seg 照抄),挑真讲到这张卡的段,不要挑只是碰巧出现一个字的段;
- 可以微调 title(≤ ${LIMITS.title} 字,保留「第N课」)与 note(≤ ${LIMITS.note} 字)。
${RED}
out.json:{"title":"…","note":"…","steps":[{"concept":"…"},{"at":{"book":"…","ch":1,"seg":0}}]}${COMMON}`
  return { HISTORY, HISTORY_VERIFY, OUTLINE, LESSON }
}

// ───────────────────────── 跑 ─────────────────────────
export const STOP_AFTER = 3
/**
 * 一个批次的跑法。deps 可注入(单测用):
 *   run(tag, instruction, files) → {tmp, code, sec, tokens, log}(默认 concepts-lib 的 runCodex)
 *   getBook、loadSource(批次键) → 组包真源 | null、readingHome、school(组) → doc、bookDocs(书 id) → [书级导读 doc]、people、daodu(全文字符串)、cap、
 *   bookList([{id,title,slugs}])、log、stagger(毫秒,各路错开起)
 */
export function createRunner(key, opts = {}) {
  const batch = opts.batch || batchOf(key)
  if (batch.kind !== 'concept') throw new Error(`批次 ${key} 是出典批次,不做小史与十课`)
  const WORK = opts.work || workDir(key)
  const run = opts.run || defaultRunCodex
  const getBook = opts.getBook || defaultGetBook
  const log = opts.log || console.log
  const stagger = opts.stagger ?? 5000
  const conc = Math.max(1, opts.concurrency ?? 3)
  const bookList = opts.bookList || chronological(batch.books).map((id) => ({ id, title: titleOf(id), slugs: siteSources(id).map((s) => s[1]) }))
  const loadSource = opts.loadSource || ((k) => { const f = path.join(BASE_SRC, `${k}.json`); return fs.existsSync(f) ? readJson(f) : null })
  const words = opts.words ?? (WORDS[WORDS_OF_GROUP[batch.key]] || [])
  let daoduText
  const daodu = () => (daoduText ??= (opts.daodu ?? gatherDaodu(batch.group, batch.books)))
  const T = texts(batch, bookList)
  const stats = {}
  const reset = () => Object.assign(stats, { stage: '', ok: 0, fail: 0, skipped: 0, restored: 0, sec: 0, tokens: 0, why: {}, stopped: false, limited: false })
  reset()
  const addTok = (r) => { stats.sec += r.sec || 0; if (r.tokens) stats.tokens += Number(String(r.tokens).replace(/,/g, '')) || 0 }
  const bumpWhy = (r, n = 1) => { stats.why[r] = (stats.why[r] || 0) + n }
  const rmTmp = (r) => { try { if (r?.tmp) fs.rmSync(r.tmp, { recursive: true }) } catch {} }
  const P = {
    hIn: path.join(WORK, 'history/in.json'), hOut: path.join(WORK, 'history/out.json'), hDraft: path.join(WORK, 'history/out.draft.json'),
    hSan: path.join(WORK, 'history/sanitized.json'), hState: path.join(WORK, 'history/verify-state.json'),
    oIn: path.join(WORK, 'course/outline.in.json'), oOut: path.join(WORK, 'course/outline.json'),
    cIn: (no) => path.join(WORK, 'course/in', `${lessonNo(no)}.json`), cOut: (no) => path.join(WORK, 'course/out', `${lessonNo(no)}.json`),
  }
  const done = (label, failed = []) => {
    stats.stage = label
    writeJson(path.join(WORK, `codex-${label}-stats.json`), stats)
    log(`\n成功 ${stats.ok} · 失败 ${stats.fail} · 跳过 ${stats.skipped}${stats.restored ? ` · 还原 ${stats.restored}` : ''} · 用时 ${stats.sec}s · tokens ${stats.tokens || '?'}`)
    if (Object.keys(stats.why).length) log(`问题分布 ${JSON.stringify(stats.why)}`)
    return stats.stopped || (stats.limited && stats.fail) ? 3 : failed.length || stats.fail ? 1 : 0
  }
  /** 起一次 Codex,读它写的 out.json,check(j) → null 或理由;不过重试一次。 */
  async function codexJson(id, text, inFiles, check) {
    let reason = ''
    for (let attempt = 1; attempt <= 2; attempt++) {
      const r = await run(id, text, inFiles)
      addTok(r)
      const f = path.join(r.tmp, 'out.json')
      let j = null
      if (!fs.existsSync(f)) { if (LIMIT_RE.test(r.log || '')) stats.limited = true; reason = `codex exit ${r.code},无 out.json${stats.limited ? '(日志里有限流 / 额度字样)' : ''}:${String(r.log || '').slice(-160).replace(/\n/g, ' ')}` }
      else { try { j = JSON.parse(fs.readFileSync(f, 'utf8')) } catch { reason = 'out.json 不是合法 JSON' } }
      if (j) { const bad = check(j); if (!bad) return { json: j, r, attempt }; reason = bad }
      log(`… ${id} 第 ${attempt} 次失败:${reason}`)
      rmTmp(r)
      if (stats.limited) break
    }
    return { fail: reason }
  }

  // —— 小史 ——
  function prepHistory() {
    const sample = loadSource('mingli')?.history?.[0] || null
    const src = {
      school: opts.school ? opts.school(batch.group) : (() => { const f = path.join(ROOT, `src/data/${batch.group}/school.json`); return fs.existsSync(f) ? readJson(f) : null })(),
      daodus: bookList.map((b) => ({ id: b.id, title: b.title, docs: opts.bookDocs ? opts.bookDocs(b.id) : siteSources(b.id).map(([c, s]) => loadDaoduDoc(c, s)).filter(Boolean) })),
      people: opts.people || readJson(path.join(ROOT, 'src/data/renwu.json')).people,
      sample,
    }
    const res = buildHistoryInput(batch, bookList, src, { cap: opts.cap ?? HISTORY_CAP })
    writeJson(P.hIn, res.input)
    log(`history/in.json ${res.size} 字${res.trim.length ? ` · 收窄:${res.trim.join(';')}` : ''}${res.over ? ' · ⚠ 收窄后仍超上限' : ''}`)
    return res
  }
  const hCheck = () => historyChecker(batch, { books: getBook, daodu: daodu(), words })
  async function history({ force = false, prepOnly = false } = {}) {
    reset()
    if (!force && !prepOnly && fs.existsSync(P.hOut)) { log(`- history/out.json 已有,跳过(--force 重写)`); stats.skipped++; return done('history') }
    prepHistory()
    if (prepOnly) return 0
    let rep
    const res = await codexJson(`${key}-history`, T.HISTORY, [[P.hIn, 'in.json']], (j) => { rep = sanitizeHistory(j, hCheck()); return rep.list.length ? null : `没有一节过闸:${rep.dropped.map((d) => d.why).slice(0, 2).join(' | ')}` })
    if (res.fail) { stats.fail++; log(`✗ history ${res.fail}`); return done('history', [{ id: 'history', reason: res.fail }]) }
    writeJson(P.hOut, { history: rep.list })
    writeJson(P.hSan, { dropped: rep.dropped })
    if (fs.existsSync(P.hState)) fs.rmSync(P.hState)   // 重写过,旧的核查状态作废
    if (fs.existsSync(P.hDraft)) fs.rmSync(P.hDraft)
    for (const d of rep.dropped) bumpWhy(d.why.slice(0, 30))
    stats.ok++
    log(`✓ history ${res.r.sec}s tokens=${res.r.tokens || '?'} ${rep.list.length} 节${rep.dropped.length ? ` · 剔 ${rep.dropped.length} 节(见 history/sanitized.json)` : ''}${rep.list.length < 4 ? ' · ⚠ 不足 4 节' : ''}`)
    rmTmp(res.r)
    return done('history')
  }
  async function verifyHistory({ force = false } = {}) {
    reset()
    if (!fs.existsSync(P.hOut)) { log('✗ 还没有 history/out.json(先跑 history)'); return 1 }
    const state = fs.existsSync(P.hState) ? readJson(P.hState) : {}
    if (!force && ['ok', 'restored'].includes(state.status)) { log(`- history 已核过(${state.status}),跳过`); stats.skipped++; return done('history-verify') }
    if (!fs.existsSync(P.hIn)) prepHistory()
    if (!fs.existsSync(P.hDraft)) fs.copyFileSync(P.hOut, P.hDraft)
    const draft = readJson(P.hDraft)
    const before = (draft.history || []).length
    const r = await run(`${key}-history-verify`, T.HISTORY_VERIFY, [[P.hIn, 'in.json'], [P.hDraft, 'out.json']])
    addTok(r)
    const save = (s) => writeJson(P.hState, { ...s, before, sec: r.sec, tokens: r.tokens })
    const restore = (why, status) => { fs.copyFileSync(P.hDraft, P.hOut); save({ status, why }); log(`${status === 'failed' ? '✗' : '⚠'} history ${why} → 已还原成改前那份`) }
    if (r.code !== 0 && !fs.existsSync(path.join(r.tmp, 'out.json'))) {
      if (LIMIT_RE.test(r.log || '')) stats.limited = true
      restore(`codex exit ${r.code}`, 'failed'); stats.fail++; rmTmp(r); return done('history-verify', [{ id: 'history', reason: `codex exit ${r.code}` }])
    }
    let j = null
    try { j = JSON.parse(fs.readFileSync(path.join(r.tmp, 'out.json'), 'utf8')) } catch {}
    if (!j) { restore('核后的 out.json 读不出或不是合法 JSON', 'restored'); stats.restored++; rmTmp(r); return done('history-verify') }
    const rep = sanitizeHistory(j, hCheck())
    if (rep.list.length < before * 0.6 || !rep.list.length) { restore(`核后 ${rep.list.length} 节过闸,改前 ${before} 节`, 'restored'); stats.restored++; rmTmp(r); return done('history-verify') }
    const changed = JSON.stringify(rep.list) !== JSON.stringify(draft.history)
    writeJson(P.hOut, { history: rep.list })
    writeJson(P.hSan, { dropped: rep.dropped, verify: true })
    save({ status: 'ok', after: rep.list.length, changed })
    stats.ok++
    log(`✓ history 核毕 ${r.sec}s tokens=${r.tokens || '?'} ${before} → ${rep.list.length} 节 · ${changed ? '有改动' : '无改动'}`)
    rmTmp(r)
    return done('history-verify')
  }

  // —— 十课 ——
  const needSource = () => {
    const src = loadSource(key)
    if (!src?.concepts || !Object.keys(src.concepts).length) throw new Error(`没有真源 scripts/authored/desk-base/${key}.json 或其中没有 concepts(十课要先有概念卡)`)
    return src
  }
  function prepOutline() {
    const src = needSource()
    const readingPath = opts.readingHome !== undefined ? opts.readingHome?.[batch.group] : (() => { const f = path.join(ROOT, 'src/data/reading-home.json'); return fs.existsSync(f) ? readJson(f)[batch.group] : null })()
    const input = buildOutlineInput(batch, bookList, { concepts: src.concepts, getBook, readingPath: readingPath || null })
    writeJson(P.oIn, input)
    log(`course/outline.in.json ${sizeOf(input)} 字(概念 ${input.concepts.length} · 章 ${input.books.reduce((a, b) => a + b.chapters.length, 0)}${readingPath ? ' · 带读法路径' : ''})`)
    return { input, size: sizeOf(input), src }
  }
  async function outline({ force = false, prepOnly = false } = {}) {
    reset()
    if (!force && !prepOnly && fs.existsSync(P.oOut)) { log('- course/outline.json 已有,跳过(--force 重排;注意会盖掉人审改过的提纲)'); stats.skipped++; return done('course-outline') }
    const { input, src } = prepOutline()
    if (prepOnly) return 0
    const conceptIds = new Set(Object.keys(src.concepts))
    const chapterSet = new Set(input.books.flatMap((b) => b.chapters.map((c) => `${b.book}|${c.ch}`)))
    let rep
    const res = await codexJson(`${key}-outline`, T.OUTLINE, [[P.oIn, 'in.json']], (j) => { rep = sanitizeOutline(j, { conceptIds, chapterSet }); return rep.list.length ? null : '没有一课过校验' })
    if (res.fail) { stats.fail++; log(`✗ course-outline ${res.fail}`); return done('course-outline', [{ id: 'outline', reason: res.fail }]) }
    writeJson(P.oOut, { batch: key, course: rep.list, sanitized: rep.log })
    for (const [k, n] of Object.entries(rep.log)) bumpWhy(k, n)
    stats.ok++
    log(`✓ course-outline ${res.r.sec}s tokens=${res.r.tokens || '?'} ${rep.list.length} 课${rep.list.length < 8 ? ' · ⚠ 不足 8 课' : ''} · 校验调整 ${JSON.stringify(rep.log)}\n  **到此为止:请人审 ${path.relative(ROOT, P.oOut)},审过再跑 course。**`)
    rmTmp(res.r)
    return done('course-outline')
  }
  function readOutline() {
    if (!fs.existsSync(P.oOut)) throw new Error(`没有 ${path.relative(ROOT, P.oOut)}(先跑 course-outline 并人审)`)
    return readJson(P.oOut).course
  }
  function prepLesson(no, lessons, src) {
    const l = lessons[no - 1]
    const { input, allowed } = buildLessonInput({ title: l.title, ...(l.note ? { note: l.note } : {}), concepts: l.concepts, chapters: l.chapters }, no, { concepts: src.concepts, getBook, titleOf: (id) => bookList.find((b) => b.id === id)?.title || id })
    writeJson(P.cIn(no), input)
    return { input, allowed, outline: l }
  }
  async function course({ units = null, force = false, prepOnly = false } = {}) {
    reset()
    const src = needSource()
    const lessons = readOutline()
    const bad = lessons.flatMap((l, i) => [...l.concepts.filter((c) => !src.concepts[c]).map((c) => `第 ${i + 1} 课的卡 ${c} 不在真源`)])
    if (bad.length) throw new Error(bad.join(';'))
    const all = lessons.map((_, i) => i + 1)
    const want = units ? units.map(Number).filter((n) => all.includes(n)) : all
    if (prepOnly) { for (const no of want) { const { input } = prepLesson(no, lessons, src); log(`course/in/${lessonNo(no)}.json ${sizeOf(input)} 字`) } return 0 }
    const check = lessonChecker(batch, src.concepts, { books: getBook, daodu: daodu(), words })
    const failed = []
    const queue = [...want]
    let streak = 0
    await Promise.all(Array.from({ length: conc }, async (_, wi) => {
      if (wi && stagger) await new Promise((r) => setTimeout(r, wi * stagger))
      while (queue.length && !stats.stopped) {
        const no = queue.shift()
        const good = await (async () => {
          if (!force && fs.existsSync(P.cOut(no))) { log(`- 第 ${no} 课已有输出,跳过`); stats.skipped++; return true }
          const { allowed, outline: ol } = prepLesson(no, lessons, src)
          let rep
          const res = await codexJson(`${key}-course-${lessonNo(no)}`, T.LESSON, [[P.cIn(no), 'in.json']], (j) => { rep = sanitizeLesson(j, { outline: ol, cardIds: new Set(ol.concepts), allowed, check }); return rep.fail ? `校验不过:${rep.fail}` : null })
          if (res.fail) { stats.fail++; failed.push({ id: no, reason: res.fail }); log(`✗ 第 ${no} 课 ${res.fail}`); return false }
          writeJson(P.cOut(no), rep.lesson)
          for (const [k, n] of Object.entries(rep.why)) bumpWhy(k, n)
          stats.ok++
          log(`✓ 第 ${no} 课 ${res.r.sec}s tokens=${res.r.tokens || '?'} ${rep.lesson.steps.length} 步 · 校验剔除 ${JSON.stringify(rep.why)}${res.attempt > 1 ? ' [重试后]' : ''}`)
          rmTmp(res.r)
          return true
        })()
        streak = good ? 0 : streak + 1
        if ((streak >= STOP_AFTER || stats.limited) && !stats.stopped) { stats.stopped = true; log(`\n✗ ${stats.limited ? '日志里有限流 / 额度字样' : `连续 ${STOP_AFTER} 课失败`},停止派新单元;正在跑的跑完即退出。`) }
      }
    }))
    const ff = path.join(WORK, 'course/codex-failed.json')
    if (failed.length) writeJson(ff, failed); else if (fs.existsSync(ff)) fs.rmSync(ff)
    return done('course', failed)
  }
  return { batch, WORK, paths: P, stats, bookList, prepHistory, history, verifyHistory, prepOutline, outline, course }
}

// ───────────────────────── 入口 ─────────────────────────
const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
if (IS_MAIN) {
  const argv = process.argv.slice(2)
  const VAL = ['--units', '--concurrency', '--work']
  const pos = argv.filter((a, i) => !a.startsWith('--') && !VAL.includes(argv[i - 1]))
  const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d }
  const [key, stage] = pos
  if (!key || !['history', 'course-outline', 'course'].includes(stage)) {
    console.error('用法:node scripts/desk/extras-codex.mjs <批次> <history|course-outline|course> [--verify] [--force] [--prep-only] [--units 1,3] [--concurrency 3] [--work DIR]')
    process.exit(1)
  }
  const FORCE = argv.includes('--force'), PREP = argv.includes('--prep-only')
  let code
  try {
    const R = createRunner(key, { work: opt('work') ? path.resolve(opt('work')) : undefined, concurrency: Number(opt('concurrency', 3)) })
    fs.mkdirSync(R.WORK, { recursive: true })
    if (stage === 'history') code = argv.includes('--verify') ? await R.verifyHistory({ force: FORCE }) : await R.history({ force: FORCE, prepOnly: PREP })
    else if (stage === 'course-outline') code = await R.outline({ force: FORCE, prepOnly: PREP })
    else code = await R.course({ units: opt('units') ? opt('units').split(',') : null, force: FORCE, prepOnly: PREP })
  } catch (e) { console.error(`✗ ${e.message}`); code = 1 }
  process.exit(code)
}
