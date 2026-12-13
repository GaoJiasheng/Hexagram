#!/usr/bin/env node
// 概念层 · 本机 Codex CLI 产卡(docs/desk-reading-spec.md §6.5、§6.7)。做法照 notes-codex.mjs:
//   `codex exec` 子进程、stdin 关掉、并发、已有输出跳过、连续 3 个单元失败即停(退出码 3 = 额度 / 限流)、有零星失败退出码 1。
//
//   node scripts/desk/concepts-codex.mjs <批次> table  [--concurrency 3] [--units t001,t002] [--force] [--merge]
//   node scripts/desk/concepts-codex.mjs <批次> cards  [--concurrency 3] [--units shangguan,…] [--force] [--verify]
//   (阶段 allusions = 出典批次的 table,写起来更顺手;concepts-apply.mjs 把核过的卡并进真源)
//
// 概念批次(mingli zhongyi fo xin lixue yijing dao):
//   table :terms.json 每 120 词切一片 → table/in/tNNN.json → Codex 写 table/out/tNNN.json({candidates:[{id,name,aliases,tier,needs,why}]});
//           各片都有输出后(或 --merge)再起一次「合并」会话:merge/in.json → merge/out.json({concepts:[…]})
//           → 脚本校验(id 形态、别称不相撞、前置指得到且无环)→ 写 table.json。**到此为止,人审后才往下**。
//   cards :读审过的 table.json,每个概念一个单元:cards/in/<id>.json(条目、前置名、这一组各书里含它的原文段 〔每本 ≤ 12、合计 ≤ 40〕、
//           现有详注、站内导读原句、widget 与 calc 语法)→ Codex 写 cards/out/<id>.json(一张卡)→ 脚本同闸(check-desk-base.mjs)校验,
//           不合的字段剔掉并记数(失败原因进 cards/codex-draft-stats.json)。--verify:另起会话核一遍,就地改 out,
//           改前留作 <id>.draft.json,核后条数骤减(< 6 成)或不是合法 JSON 就还原并标出(cards/verify-state.json)。
// 出典批次(tangshi songci yuanqu guwen ru fa bing zong):
//   table :allusion-notes.json 每 80 条一片 → Codex 归并成典故(name / work / piece / phrase / 引用的注号);合并后脚本给 id(a001…)、
//           拿 work 对书桌的书名、拿 phrase 在那本书里搜原文定落点(at),搜不到标 offsite(出处在站外)→ table.json。人审。
//   cards :只给 offsite 的典故写 story(2–3 段,每段 ≤ 160 字),依据只有 in.json 里讲它的详注。
import fs from 'node:fs'
import path from 'node:path'
import { checkBase, gatherDaodu, CALC_HELP, WIDGETS, LIMITS, ID_RE, WORDS, WORDS_OF_GROUP } from './check-desk-base.mjs'
import { ROOT, workDir, batchOf, chronological, titleOf, walkSegs, getBook, runCodex, len, LIMIT_RE, sanitizeTable, redOf, COMMON } from './concepts-lib.mjs'
export { sanitizeTable }
import { DESK_BOOKS } from './books.mjs'

const argv = process.argv.slice(2)
const pos = argv.filter((a, i) => !a.startsWith('--') && !['--units', '--concurrency'].includes(argv[i - 1]))
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d }
const FORCE = argv.includes('--force'), VERIFY = argv.includes('--verify'), MERGE = argv.includes('--merge')
const CONC = Number(opt('concurrency', 3))
const UNITS = opt('units', '') ? opt('units', '').split(',') : null
const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
let key = IS_MAIN ? pos[0] : undefined
const stageArg = IS_MAIN ? pos[1] : undefined
const STAGE = stageArg === 'allusions' ? 'table' : stageArg
if (IS_MAIN && (!key || !['table', 'cards'].includes(STAGE))) { console.error('用法:node scripts/desk/concepts-codex.mjs <批次> <table|cards|allusions> [--concurrency N] [--units …] [--force] [--verify] [--merge]'); process.exit(1) }
// 批次相关的状态:直接运行时按命令行定;被 import 时由 setBatch(组) 设(concepts-claude.mjs 用)
let batch = null, WORK = '', KIND = '', SLICE = 0, bookList = [], bookNames = '', words = [], daoduCache
let RED = '', BASE_PREAMBLE = '', TABLE_TEXT = '', MERGE_TEXT = '', ATABLE_TEXT = '', AMERGE_TEXT = '', STORY_TEXT = ''
export let CARD_TEXT = '', VERIFY_TEXT = ''
let cardsDir = '', vstateFile = '', vstate = {}
const STOP_AFTER = 3
// 各组的红线(RED_OF_BATCH / redOf)抽到 concepts-lib.mjs,extras-codex.mjs 共用
export const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
export const writeJson = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n') }
// ───────────────────────── 指令 ─────────────────────────
// 通则 COMMON 抽到 concepts-lib.mjs(extras-codex.mjs 共用)
export function setBatch(k, work) {   // work:可选,改用别的工作目录(单测用)
  key = k
  batch = batchOf(key)
  WORK = work || workDir(key)
  KIND = batch.kind
  SLICE = KIND === 'concept' ? 120 : 80
  bookList = chronological(batch.books).map((id) => ({ id, title: titleOf(id) }))
  bookNames = bookList.map((b) => `${b.id}《${b.title}》`).join('、')
  words = WORDS[WORDS_OF_GROUP[batch.group]] || []
  daoduCache = undefined
  cardsDir = path.join(WORK, 'cards')
  vstateFile = path.join(cardsDir, 'verify-state.json')
  vstate = fs.existsSync(vstateFile) ? readJson(vstateFile) : {}
RED = redOf(batch)
BASE_PREAMBLE = `你在给古籍学习 App 整理《${bookList.map((b) => b.title).join('》《')}》这一组书的概念卡。读者是成年的自学者,读原文时卡在不懂的术语上。`

TABLE_TEXT = `${BASE_PREAMBLE}现在是第一步:把一批高频词并成「概念表」。

输入 in.json:terms——一批词,每个词是这组书详注里被注过的词(k),带总次数 total、各书次数 byBook、几条现有的注(samples:d 释义、x 展开)。书:${bookNames}。

任务:挑出其中真正的**概念**(这一组书里反复用到、要懂了才读得下去的术语 / 符号 / 制度 / 名相),把说同一件事的几个词并成一个概念(别称 aliases),不是概念的词(人名、地名、一般的字义、只在一处用的词)就舍弃。依据只有 in.json 里给的次数与现有注,不凭记忆添词。
out.json:{"candidates":[{"id":"…","name":"…","aliases":["…"],"tier":"basic|concept","needs":["…"],"why":"…"}]}
- id:名字的拼音,小写字母(可带数字),不带声调与空格,如 shangguan、yongshen。
- name:最通行的叫法,≤ ${LIMITS.name} 字;aliases:只能是 in.json 里 terms 的 k(同一概念的别称、异写),不要与别的概念的名字或别称相撞。
- tier:basic = 底座(不靠别的术语就能讲清、别的概念都以它为前提:如干支、五行、阴阳);concept = 要先懂别的概念才讲得清的术语。
- needs:懂它要先懂哪几个概念(填本文件里别的候选的 id;没有写 []);不许成环、不许指自己。
- why:≤ 40 字,说明为什么立这个概念(如「出现 111 次,贯穿八本」)。
${RED}${COMMON}`

MERGE_TEXT = `${BASE_PREAMBLE}现在是合并一步:in.json 里 slices 是几片分别归并出来的候选概念(格式同 candidates),各片之间可能把同一个概念立了两遍、前置只能指本片里的概念。

任务:把它们并成**一张**概念表:
- 去重:同一个概念立了几遍就并成一条(别称取并集,tier 取更合理的那个);
- 连前置:needs 指向最终表里的 id,懂它要先懂哪几个就连哪几个,不成环、不指自己;
- 定 id:名字的拼音,小写字母(可带数字),不带声调与空格;全表 id、name、aliases 互不相撞;
- 不凭记忆添概念;不要改 name / aliases 里的字(别称只能是 in.json 里出现过的);why 照旧或合并后重写(≤ 40 字)。
out.json:{"concepts":[{"id":"…","name":"…","aliases":["…"],"tier":"basic|concept","needs":["…"],"why":"…"}]}
${RED}${COMMON}`

CARD_TEXT = `${BASE_PREAMBLE}现在写一个概念的卡:in.json 里 concept 是这个概念的条目(id、name、aliases、tier、needs、why;有 also 的,那是这个总名底下的各个分名),needsNames 是它的前置的名字。

**卡是写给没学过这门学问的读者看的**:他在原文里碰到这个词、不懂,点开这张卡。所以——
- brief 与 body 第一段先用平常话把这个词讲明白:它是什么、拿什么定出来、和前置概念是什么关系。**第一段不引书,直接讲**;tier 为 basic 的卡尤其如此(比如「十神」:以日干为「我」,别的干与我同类、我生、我克、克我、生我,各分阴阳,得十个名目)。
- 第二段起再讲书里怎么用它、各书说法有什么不同。各家不一处并陈不裁断。
- 说话的对象是读者,不是材料:**不许出现「现有详注」「配套说明」「所引文字」「该段」「本段」「此段」「此处」「in.json」「依据」这类指着材料说话的词**;要指一段原文,就说书名(《渊海子平》说……)。

什么能写:
- **通则**(这门学问里人人照此推的定名与规律:五行谁生谁克、十神怎么定名、哪两支相冲相合、十二位次的名目与次序、纳音、遁干):可以直接讲,**但凡能写成 calc 的都要同时写进 calc**,由引擎核(语法见 in.json 的 calcHelp;写错闸会报)。calc 必须是讲**这个概念本身**的算例(纳音卡写 nayin(…),不要拿别的函数凑数),2–4 条,挑能让读者看懂规律的。不能由 calc 核、又不在 passages 里的通则,不写。
- **书里怎么说**:只能来自 in.json——passages(这一组各书里含它的名字、别称或分名的原文段,带 book / ch / seg / o〔原文〕/ t〔站内译文,可能有错,以原文为准〕)、notes(各书已有的注)、sentences(站内导读 / 家级导读 / 人物志里含这个词的原句)。每一条落点照抄 book、ch、seg,k 从那一段的 o 里**原样截取**(精确子串,2–20 字为宜)。不许引 in.json 之外的书、不许凭记忆写原文、不给任何话加引号除非它就在 in.json 里。
- 来历只用 sentences 里的原句(整句或其中一段,放进 origin.quotes,须是 sentences 某句的精确子串);没有就不写 origin。
${RED}不下断语、不教人套用。

out.json 是一张卡(只写下面这些键;id / name / aliases / tier / needs 由脚本从条目补,不要写):
{
  "brief": "一句话说清它是什么,≤ ${LIMITS.brief} 字",
  "body": ["展开两三段,每段 ≤ ${LIMITS.body} 字(最多 ${LIMITS.bodyParas} 段)"],
  "rules": [ {"note": "书里怎么判,≤ ${LIMITS.note} 字", "at": {"book":"…","ch":0,"seg":0,"k":"…"}} ],
  "eg": {"note": "这个例看什么,≤ ${LIMITS.note} 字", "at": {"book":"…","ch":0,"seg":0}},
  "cites": [ {"at": {"book":"…","ch":0,"seg":0,"k":"…"}, "note": "≤ ${LIMITS.note} 字"} ],
  "schools": [ {"name": "书名(不用 id)或哪一家", "note": "这一家怎么讲,≤ ${LIMITS.schoolNote} 字", "at": {"book":"…","ch":0,"seg":0,"k":"…"}} ],
  "origin": {"text": "来历,≤ ${LIMITS.origin} 字", "quotes": ["sentences 里的原句"]},
  "calc": ["shishen(甲,庚)=七杀"],
  "widget": "…"
}
- rules 1–4 条;cites 按 in.json 里书的先后(books 已按成书先后排)排,每本书至多 2 条、合计 ≤ 8;schools / eg / origin / calc / widget 没有就整个省掉(schools 只在各书确有分歧时写;widget 只有 tier 为 basic 时才可写,取值见 in.json 的 widgets;各件不要硬凑)。
- eg 的落点须是一个具体的例(命例 / 例句),指到段,k 可省。
- 每条落点的 book 用 in.json 里的书 id。${COMMON}`

VERIFY_TEXT = `${BASE_PREAMBLE}现在是核查:out.json 是别人起草的一张概念卡,in.json 是起草时的依据(条目、passages、notes、sentences)。请逐条核对,**就地改 out.json**:
- 每条落点的 book / ch / seg 是否在 passages(或 notes)里,k 是否是那一段 o 的精确子串;
- 「书里怎么说」的每个说法能否由那一段原文、notes 或 sentences 支撑——支撑不了的(凭记忆写的、说过头的、in.json 之外的书与事)改正或删掉,**不要新添 in.json 之外的内容**;
- 通则(定名与规律)讲得对不对:能写成 calc 的是否写了、calc 是否讲的是这个概念本身;你确定讲错的改正,拿不准的删掉;
- 卡是写给没学过的读者看的:brief 与 body 第一段是否用平常话把这个词讲明白了(没有就补上,只用通则与 in.json);有没有「现有详注」「配套说明」「所引文字」「该段」「本段」「此处」「in.json」「依据」这类指着材料说话的词——有就改成对读者说的话(指原文就说书名);
- origin.quotes 是否是 sentences 的原句;calc 是否确定无误;
- 有没有吉凶断语、教人套用、功效用法(见红线)、替某一家裁断的话,有就改成「书里怎么说」;
- 字数是否超限。
格式不变;只写 brief / body / rules / eg / cites / schools / origin / calc / widget 这些键。最后一句话说明改了几处。${RED}${COMMON}`

ATABLE_TEXT = `你在给古籍学习 App 整理「典故表」。读者是成年的自学者,读诗词文章时想知道一个典故是什么、出在哪里。

输入 in.json:notes——一批详注(n 是编号,book / ch / seg / k 是它在哪本书哪一处注了哪个词,d 释义,x 展开),它们的 x 里讲到了出典。书:${bookNames}。

任务:把这些注归并成典故(同一个典故被几处注到的并成一条),每条:
{"id":"x1","name":"典故名 ≤ ${LIMITS.name} 字(如 庄周梦蝶)","work":"出处的书名,不带书名号(如 庄子)","piece":"篇名,不确定就留空","phrase":"出处原文里的一句——只在注的 x 里已经原样引到时才写,抄那一句,拿不准就留空字符串,绝不凭记忆写原文","notes":[用到它的注编号 n]}
依据只有 in.json 里的注;出处书名取注里写明的;注里没讲出典出处的不要立。不要把一般的词义解释当典故。
out.json:{"allusions":[…]}${COMMON}`

AMERGE_TEXT = `你在给古籍学习 App 整理「典故表」:in.json 里 slices 是几片分别归并出来的典故(格式见各条:name / work / piece / phrase / notes〔注编号〕),各片之间可能把同一个典故立了两遍。
把它们并成一张:同一典故并成一条(notes 取并集;work、piece、phrase 取注里写明的那个,拿不准就留空,绝不凭记忆补原文);名字不相撞;不添新典故。
out.json:{"allusions":[{"id":"x1","name":"…","work":"…","piece":"…","phrase":"…","notes":[…]}]}${COMMON}`

STORY_TEXT = `你在给古籍学习 App 的一个典故写说明。读者是成年的自学者,读诗词文章时遇到这个典故,想知道它讲的是什么。

in.json:allusion(典故名 name、出处 from)、notes(书里讲到它的几条详注:book / ch / seg / k / d / x / o)。你的依据**只有这些详注**:典故讲的是什么事,只写注里已经写到的,不补细节、不凭记忆添情节、不加引号引原文。
out.json:{"story":["2–3 段,每段 ≤ ${LIMITS.story} 字:这个典故说的是什么、出自哪、后来诗文里常用它来指什么(若注里写到)"]}
不作人生启示、不作评价。${COMMON}`
}
if (IS_MAIN) setBatch(key)

// ───────────────────────── 表的校验 ─────────────────────────
/** 概念候选的整理:id / name / 别称 / 前置 / 环。返回 { list, log }。 */

// ───────────────────────── 并发调度 ─────────────────────────
const stats = { stage: STAGE, kind: KIND, ok: 0, fail: 0, skipped: 0, restored: 0, sec: 0, tokens: 0, why: {}, stopped: false, limited: false }
const addTok = (r) => { stats.sec += r.sec; if (r.tokens) stats.tokens += Number(r.tokens.replace(/,/g, '')) || 0 }
const bumpWhy = (r, n = 1) => { stats.why[r] = (stats.why[r] || 0) + n }
async function runAll(ids, fn) {
  const failed = []
  const queue = [...ids]
  let streak = 0
  await Promise.all(Array.from({ length: Math.max(1, CONC) }, async (_, wi) => {
    if (wi) await new Promise((r) => setTimeout(r, wi * 5000))   // 各路错开 5 秒起,一齐起会撞 429(2026-12-02)
    while (queue.length && !stats.stopped) {
      const id = queue.shift()
      const good = await fn(id, failed)
      streak = good ? 0 : streak + 1
      if (streak >= STOP_AFTER && !stats.stopped) { stats.stopped = true; console.log(`\n✗ 连续 ${STOP_AFTER} 个单元失败(多半是 Codex 限流或额度用完),停止派新单元;正在跑的单元跑完即退出。`) }
    }
  }))
  return failed
}
const failReason = (r, what) => { if (LIMIT_RE.test(r.log || '')) stats.limited = true; return `${what}${stats.limited ? '(日志里有限流 / 额度字样)' : ''}` }
function finish(failedFile, failed, label) {
  const ff = path.join(WORK, failedFile)
  if (failed.length) writeJson(ff, failed); else if (fs.existsSync(ff)) fs.rmSync(ff)
  writeJson(path.join(WORK, `codex-${label}-stats.json`), stats)
  console.log(`\n成功 ${stats.ok} · 失败 ${stats.fail} · 跳过 ${stats.skipped}${stats.restored ? ` · 还原待看 ${stats.restored}` : ''} · 用时 ${stats.sec}s · tokens ${stats.tokens || '?'}`)
  if (Object.keys(stats.why).length) console.log(`问题分布 ${JSON.stringify(stats.why)}`)
  if (failed.length) console.log(`失败单元已记入 ${path.relative(ROOT, ff)}`)
  process.exit(stats.stopped ? 3 : failed.length ? 1 : 0)
}
/** 起一次 Codex,读它写的 out.json;读不出重试一次。返回 { json, r } 或 { fail }。 */
async function codexJson(id, text, inFiles, check) {
  let reason = ''
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = await runCodex(id, text, inFiles)
    addTok(r)
    const f = path.join(r.tmp, 'out.json')
    let j = null
    if (!fs.existsSync(f)) reason = failReason(r, `codex exit ${r.code},无 out.json:${r.log.slice(-160).replace(/\n/g, ' ')}`)
    else { try { j = JSON.parse(fs.readFileSync(f, 'utf8')) } catch { reason = 'out.json 不是合法 JSON' } }
    if (j) { const bad = check ? check(j) : null; if (!bad) { return { json: j, r, attempt } } reason = bad }
    console.log(`… ${id} 第 ${attempt} 次失败:${reason}`)
    try { fs.rmSync(r.tmp, { recursive: true }) } catch {}
  }
  return { fail: reason }
}

// ───────────────────────── table ─────────────────────────
async function tableConcept() {
  const tf = path.join(WORK, 'terms.json')
  if (!fs.existsSync(tf)) { console.error(`✗ 没有 ${path.relative(ROOT, tf)}(先跑 concepts-prep.mjs ${key})`); process.exit(1) }
  const { terms } = readJson(tf)
  const slices = []
  for (let i = 0; i < terms.length; i += SLICE) slices.push(terms.slice(i, i + SLICE))
  const ids = slices.map((_, i) => `t${String(i + 1).padStart(3, '0')}`)
  slices.forEach((s, i) => writeJson(path.join(WORK, 'table/in', `${ids[i]}.json`), { batch: key, books: bookList, terms: s.map((t) => ({ k: t.k, total: t.total, byBook: t.byBook, samples: t.samples.slice(0, 3).map((o) => ({ book: o.book, d: o.d, x: o.x.slice(0, 120) })) })) }))
  const want = UNITS || ids
  const failed = await runAll(want.filter((u) => ids.includes(u)), async (id, failed) => {
    const outFile = path.join(WORK, 'table/out', `${id}.json`)
    if (!FORCE && fs.existsSync(outFile)) { console.log(`- ${id} 已有输出,跳过`); stats.skipped++; return true }
    const inFile = path.join(WORK, 'table/in', `${id}.json`)
    const termSet = new Set(readJson(inFile).terms.map((t) => t.k))
    let rep
    const res = await codexJson(id, TABLE_TEXT, [[inFile, 'in.json']], (j) => {
      if (!Array.isArray(j?.candidates)) return '没有 candidates 数组'
      rep = sanitizeTable(j.candidates, { termSet }); return rep.list.length ? null : '候选概念为 0'
    })
    if (res.fail) { stats.fail++; failed.push({ id, reason: res.fail }); console.log(`✗ ${id} ${res.fail}`); return false }
    writeJson(outFile, { candidates: rep.list, sanitized: rep.log })
    for (const [k, n] of Object.entries(rep.log)) bumpWhy(k, n)
    stats.ok++
    console.log(`✓ ${id} ${res.r.sec}s tokens=${res.r.tokens || '?'} 候选 ${rep.list.length}(basic ${rep.list.filter((c) => c.tier === 'basic').length})· 校验调整 ${JSON.stringify(rep.log)}`)
    try { fs.rmSync(res.r.tmp, { recursive: true }) } catch {}
    return true
  })
  // 合并
  const all = ids.every((id) => fs.existsSync(path.join(WORK, 'table/out', `${id}.json`)))
  if ((MERGE || (all && !UNITS)) && !stats.stopped && !failed.length) {
    const outAll = ids.map((id) => readJson(path.join(WORK, 'table/out', `${id}.json`)).candidates)
    if (all) await mergeStep(outAll, failed, tf)
    else console.log('· 还有片没跑完,不合并')
  } else if (!all) console.log(`· ${ids.filter((id) => !fs.existsSync(path.join(WORK, 'table/out', `${id}.json`))).length} 片还没有输出,暂不合并(跑完后再跑一次,或加 --merge)`)
  finish('codex-table-failed.json', failed, 'table')
}
async function mergeStep(slicesOut, failed, tf) {
  const termSet = new Set(readJson(tf).terms.map((t) => t.k))
  const inFile = path.join(WORK, 'merge/in.json')
  writeJson(inFile, { batch: key, books: bookList, slices: slicesOut })
  let rep
  const res = await codexJson('merge', MERGE_TEXT, [[inFile, 'in.json']], (j) => {
    if (!Array.isArray(j?.concepts)) return '没有 concepts 数组'
    rep = sanitizeTable(j.concepts, { termSet }); return rep.list.length ? null : '合并后概念为 0'
  })
  if (res.fail) { stats.fail++; failed.push({ id: 'merge', reason: res.fail }); console.log(`✗ merge ${res.fail}`); return }
  writeJson(path.join(WORK, 'merge/out.json'), { concepts: rep.list })
  writeJson(path.join(WORK, 'table.json'), { batch: key, kind: 'concept', books: batch.books, concepts: rep.list, sanitized: rep.log })
  for (const [k, n] of Object.entries(rep.log)) bumpWhy(k, n)
  const basic = rep.list.filter((c) => c.tier === 'basic').length
  stats.ok++
  console.log(`✓ merge ${res.r.sec}s tokens=${res.r.tokens || '?'} → table.json:${rep.list.length} 个概念(basic ${basic} · concept ${rep.list.length - basic})· 校验调整 ${JSON.stringify(rep.log)}\n  **到此为止:请人审 ${path.relative(ROOT, path.join(WORK, 'table.json'))},审过再跑 cards。**`)
  try { fs.rmSync(res.r.tmp, { recursive: true }) } catch {}
}

// —— 出典表 ——
const manifestBooks = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/desk/v1/manifest.json'), 'utf8')).books
const norm = (s) => String(s).replace(/[\s　，。、；：？！「」『』“”‘’（）()《》〈〉,.;:?!—-]/g, '')
function resolveAllusion(a, notesById) {
  const e = { id: a.id, name: a.name, from: `《${a.work}${a.piece ? ` · ${a.piece}` : ''}》`, work: a.work, piece: a.piece || '', phrase: a.phrase || '' }
  e.uses = [...new Set(a.notes || [])].map((n) => notesById.get(n)).filter(Boolean).map((n) => ({ book: n.book, ch: n.ch, seg: n.seg, k: n.k }))
  const work = String(a.work || '').replace(/[《》]/g, '')
  const hit = manifestBooks().filter((b) => b.title === work || (work && (b.title.startsWith(work) || work.startsWith(b.title)) && Math.abs(b.title.length - work.length) <= 2))
  e.deskBook = hit.map((b) => b.id)
  e.offsite = true
  const ph = norm(a.phrase || '')
  if (hit.length && ph.length >= 4) {
    for (const b of hit) {
      for (const s of walkSegs(b.id)) {
        const at = norm(s.o).includes(ph)
        if (at) { e.at = { book: b.id, ch: s.ch, seg: s.seg, ...(s.o.includes(a.phrase) ? { k: a.phrase } : {}) }; e.offsite = false; break }
      }
      if (e.at) break
    }
  }
  e.note = e.at ? '出处在书桌里(脚本按 phrase 搜到)' : hit.length ? '书在书桌里但没搜到那一句,按站外处理(人审时可补 phrase)' : '出处在站外'
  return e
}
async function tableAllusion() {
  const af = path.join(WORK, 'allusion-notes.json')
  if (!fs.existsSync(af)) { console.error(`✗ 没有 ${path.relative(ROOT, af)}(先跑 concepts-prep.mjs ${key})`); process.exit(1) }
  const { notes } = readJson(af)
  const numbered = notes.map((n, i) => ({ n: i + 1, ...n, bookTitle: titleOf(n.book) }))
  const byId = new Map(numbered.map((n) => [n.n, n]))
  const slices = []
  for (let i = 0; i < numbered.length; i += SLICE) slices.push(numbered.slice(i, i + SLICE))
  const ids = slices.map((_, i) => `t${String(i + 1).padStart(3, '0')}`)
  slices.forEach((s, i) => writeJson(path.join(WORK, 'table/in', `${ids[i]}.json`), { batch: key, books: bookList, notes: s }))
  const checkA = (j) => (Array.isArray(j?.allusions) && j.allusions.length ? null : '没有 allusions 数组或为空')
  const want = UNITS || ids
  const failed = await runAll(want.filter((u) => ids.includes(u)), async (id, failed) => {
    const outFile = path.join(WORK, 'table/out', `${id}.json`)
    if (!FORCE && fs.existsSync(outFile)) { console.log(`- ${id} 已有输出,跳过`); stats.skipped++; return true }
    const res = await codexJson(id, ATABLE_TEXT, [[path.join(WORK, 'table/in', `${id}.json`), 'in.json']], checkA)
    if (res.fail) { stats.fail++; failed.push({ id, reason: res.fail }); console.log(`✗ ${id} ${res.fail}`); return false }
    writeJson(outFile, res.json)
    stats.ok++
    console.log(`✓ ${id} ${res.r.sec}s tokens=${res.r.tokens || '?'} 典故 ${res.json.allusions.length}`)
    try { fs.rmSync(res.r.tmp, { recursive: true }) } catch {}
    return true
  })
  const all = ids.every((id) => fs.existsSync(path.join(WORK, 'table/out', `${id}.json`)))
  if ((MERGE || (all && !UNITS)) && all && !stats.stopped && !failed.length) {
    const inFile = path.join(WORK, 'merge/in.json')
    writeJson(inFile, { batch: key, books: bookList, slices: ids.map((id) => readJson(path.join(WORK, 'table/out', `${id}.json`)).allusions) })
    const res = await codexJson('merge', AMERGE_TEXT, [[inFile, 'in.json']], checkA)
    if (res.fail) { stats.fail++; failed.push({ id: 'merge', reason: res.fail }); console.log(`✗ merge ${res.fail}`) }
    else {
      const seenName = new Set(), list = []
      for (const a of res.json.allusions) {
        if (!a || typeof a.name !== 'string' || !a.name || len(a.name) > LIMITS.name || seenName.has(a.name)) { bumpWhy('典故名不合法或重复(弃)'); continue }
        seenName.add(a.name)
        if (typeof a.work !== 'string' || !a.work) { bumpWhy('没有 work(弃)'); continue }
        list.push(a)
      }
      list.forEach((a, i) => { a.id = `a${String(i + 1).padStart(3, '0')}` })
      const resolved = list.map((a) => resolveAllusion(a, byId))
      writeJson(path.join(WORK, 'merge/out.json'), res.json)
      writeJson(path.join(WORK, 'table.json'), { batch: key, kind: 'allusion', books: batch.books, allusions: resolved })
      stats.ok++
      console.log(`✓ merge ${res.r.sec}s → table.json:${resolved.length} 个典故(出处在书桌里 ${resolved.filter((x) => !x.offsite).length} · 站外 ${resolved.filter((x) => x.offsite).length})\n  **到此为止:请人审 ${path.relative(ROOT, path.join(WORK, 'table.json'))},审过再跑 cards。**`)
      try { fs.rmSync(res.r.tmp, { recursive: true }) } catch {}
    }
  } else if (!all) console.log('· 还有片没有输出,暂不合并(跑完后再跑一次,或加 --merge)')
  finish('codex-table-failed.json', failed, 'table')
}

// ───────────────────────── cards ─────────────────────────
export const daoduText = () => (daoduCache ??= gatherDaodu(batch.group, batch.books))
function sentencesWith(terms, max = 8) {
  const out = []
  for (const s of daoduText().split(/(?<=[。!?!?\n])/)) {
    const t = s.trim()
    if (t.length < 6 || t.length > 220) continue
    if (terms.some((w) => t.includes(w))) out.push(t)
    if (out.length >= max) break
  }
  return out
}
/** 这一组各书里含 terms 的原文段:每本 ≤ 12、合计 ≤ 40;书按成书先后;每本优先挑「有同名详注」的段,再均匀取。 */
function gatherPassages(terms, noteKs, multi = false, only = null) {
  const per = []
  for (const b of bookList) {
    // 条目带 books:只在这几本里找段(同名异义的概念,如六爻的「用神」、斗数的「太阳」,别从八字书里取段)
    if (only && !only.includes(b.id)) continue
    const hits = []
    for (const s of walkSegs(b.id)) {
      const pos = terms.map((w) => s.o.indexOf(w)).filter((i) => i >= 0).sort((a, c) => a - c)
      if (!pos.length) continue
      hits.push({ s, first: pos[0], score: pos.length, hasNote: s.n.some((n) => noteKs.has(n.k)) })
    }
    if (!hits.length) continue
    // 总名一类的概念(十神、六冲……)自己的名字很少出现,靠条目的 also 词找段:一段里命中的词越多越靠前(稳定排序,同分保持原次序)
    if (multi) hits.sort((a, c) => c.score - a.score)
    const pri = hits.filter((h) => h.hasNote), rest = hits.filter((h) => !h.hasNote)
    const pick = pri.slice(0, 12)
    if (pick.length < 12 && rest.length) {
      const need = 12 - pick.length
      const step = rest.length / Math.min(need, rest.length)
      for (let i = 0; i < Math.min(need, rest.length); i++) pick.push(rest[Math.floor(i * step)])
    }
    pick.sort((a, c) => a.s.ch - c.s.ch || a.s.seg - c.s.seg)
    per.push({ book: b.id, hits: pick, total: hits.length })
  }
  // 合计 ≤ 40:各书轮流拿
  const take = []
  for (let round = 0; take.length < 40; round++) {
    let any = false
    for (const p of per) { if (round < p.hits.length && take.length < 40) { take.push({ book: p.book, h: p.hits[round] }); any = true } }
    if (!any) break
  }
  const rank = (b) => bookList.findIndex((x) => x.id === b)
  take.sort((a, c) => rank(a.book) - rank(c.book) || a.h.s.ch - c.h.s.ch || a.h.s.seg - c.h.s.seg)
  return {
    passages: take.map(({ book, h }) => {
      let o = h.s.o, cut = false
      if (len(o) > 360) { const from = Math.max(0, h.first - 120); o = h.s.o.slice(from, from + 360); cut = true }
      return { book, ch: h.s.ch, chTitle: h.s.chTitle, seg: h.s.seg, o, ...(cut ? { cut: true } : {}), ...(h.s.t ? { t: len(h.s.t) > 300 ? h.s.t.slice(0, 300) : h.s.t } : {}) }
    }),
    perBook: Object.fromEntries(per.map((p) => [p.book, p.total])),
  }
}
function gatherNotes(terms, max = 8) {
  const ks = new Set(terms), got = []
  for (const b of bookList) for (const s of walkSegs(b.id)) for (const n of s.n) if (ks.has(n.k) && n.x) got.push({ book: b.id, ch: s.ch, seg: s.seg, k: n.k, d: n.d, x: n.x })
  // 不同书优先
  const seenBook = new Set(), a = [], rest = []
  for (const g of got) { if (!seenBook.has(g.book)) { seenBook.add(g.book); a.push(g) } else rest.push(g) }
  return [...a, ...rest.sort((p, q) => q.x.length - p.x.length)].slice(0, max)
}

/** 概念卡的整理:用闸(checkBase)跑一遍,按报错的路径把不合的字段 / 条目剔掉。返回 { card, why } 或 { fail }。 */
export function sanitizeCard(raw, entry, input, table) {
  const why = {}
  const bump = (r) => { why[r] = (why[r] || 0) + 1 }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { fail: '不是对象' }
  // 引号一律用直角引号(站内的写法);只动我方写的字,落点的 k 与 origin.quotes 是原文子串、不动
  const q = (t) => typeof t === 'string' ? t.replace(/\u201C/g, '\u300C').replace(/\u201D/g, '\u300D').replace(/\u2018/g, '\u300E').replace(/\u2019/g, '\u300F') : t
  if (typeof raw.brief === 'string') raw.brief = q(raw.brief)
  if (Array.isArray(raw.body)) raw.body = raw.body.map(q)
  for (const f of ['rules', 'cites', 'schools']) if (Array.isArray(raw[f])) for (const r of raw[f]) if (r && typeof r === 'object') { r.note = q(r.note); if (r.name) r.name = q(r.name) }
  if (raw.eg && typeof raw.eg === 'object' && !Array.isArray(raw.eg)) raw.eg.note = q(raw.eg.note)
  if (raw.origin && typeof raw.origin === 'object') raw.origin.text = q(raw.origin.text)
  const meta = /现有详注|配套说明|所引文字|所引各书|in\.json|该段|本段|此段/.exec(JSON.stringify([raw.brief, raw.body, raw.origin?.text, (raw.rules || []).map?.((r) => r?.note), (raw.schools || []).map?.((r) => r?.note), (raw.cites || []).map?.((r) => r?.note)]))
  if (meta) return { fail: `有指着材料说话的词「${meta[0]}」(卡是写给读者的,指原文请说书名)` }
  const card = { name: entry.name, ...(entry.aliases?.length ? { aliases: entry.aliases } : {}), tier: entry.tier }
  for (const k of ['brief', 'body', 'rules', 'eg', 'cites', 'schools', 'origin', 'calc', 'widget']) if (raw[k] != null) card[k] = structuredClone(raw[k])
  if (entry.needs?.length) card.needs = entry.needs
  for (const k of Object.keys(raw)) if (!['brief', 'body', 'rules', 'eg', 'cites', 'schools', 'origin', 'calc', 'widget'].includes(k)) bump(`多余的键「${k}」`)
  if (card.tier !== 'basic' && card.widget != null) { delete card.widget; bump('widget 只许 basic 带') }
  const allowed = new Set([...input.passages.map((p) => `${p.book}|${p.ch}|${p.seg}`), ...input.notes.map((n) => `${n.book}|${n.ch}|${n.seg}`)])
  const anchor0 = input.passages[0] ? { book: input.passages[0].book, ch: input.passages[0].ch, seg: input.passages[0].seg } : null
  const stubs = {}
  for (const n of entry.needs || []) { const t = table.find((c) => c.id === n); if (t && anchor0) stubs[n] = { name: `〈${t.id}〉`, tier: 'concept', brief: '-', rules: [{ note: '-', at: anchor0 }] } }
  const isAllowed = (at) => !at || allowed.has(`${at.book}|${at.ch}|${at.seg}`)
  // 不在依据里的落点先剔
  const filterList = (field) => { if (Array.isArray(card[field])) { const before = card[field].length; card[field] = card[field].filter((x) => isAllowed(x?.at)); if (card[field].length < before) { bump(`${field}:落点不在依据里`); } if (!card[field].length) delete card[field] } }
  filterList('rules'); filterList('cites'); filterList('schools')
  if (card.eg && !isAllowed(card.eg.at)) { delete card.eg; bump('eg:落点不在依据里') }
  if (card.origin?.at && !isAllowed(card.origin.at)) { delete card.origin.at; bump('origin.at:落点不在依据里') }
  const allowedSentence = (q) => typeof q === 'string' && input.sentences.some((s) => s.includes(q))
  if (card.origin) {
    if (Array.isArray(card.origin.quotes)) { const b = card.origin.quotes.length; card.origin.quotes = card.origin.quotes.filter(allowedSentence); if (card.origin.quotes.length < b) bump('origin.quotes 不是 sentences 的子串') }
    if (!card.origin.quotes?.length) { delete card.origin; bump('origin 没有可用 quotes,整个省掉') }
  }
  for (let pass = 0; pass < 5; pass++) {
    const { errors } = checkBase({ group: batch.key, v: 1, books: batch.books, concepts: { [entry.id]: card, ...stubs } }, { books: getBook, daodu: daoduText, words })
    const mine = errors.filter((e) => e.includes(`concepts.${entry.id}`))
    if (!mine.length) return { card, why }
    const drop = {}   // field → Set(idx)
    for (const e of mine) {
      const body = e.replace(/^.*? · /, '')
      const m = /^concepts\.[a-z0-9]+(?:\.(\w+)(?:\[(\d+)\])?(?:\.(\w+)(?:\[(\d+)\])?)?)?:(.*)$/.exec(body)
      if (!m) return { fail: `读不懂的闸报错:${e}` }
      const [, field, idx, sub, subIdx, msg] = m
      if (!field) {
        if (/没有任何落点/.test(msg)) return { fail: '剔完没有任何落点' }
        if (/^widget/.test(msg)) { delete card.widget; bump('widget 不合'); continue }
        return { fail: `闸报错(整卡):${msg}` }
      }
      if (['brief', 'name', 'tier'].includes(field)) return { fail: `${field} 不合:${msg}` }
      if (field === 'needs') { card.needs = entry.needs; bump('needs 不合,按条目还原'); continue }
      if (field === 'widget') { delete card.widget; bump('widget 不合'); continue }
      if (['eg'].includes(field)) { delete card.eg; bump(`eg 不合:${msg.slice(0, 20)}`); continue }
      if (field === 'origin') {
        if (sub === 'quotes' && subIdx != null && card.origin?.quotes) { (drop['origin.quotes'] ??= new Set()).add(Number(subIdx)); bump('origin.quotes 回查不合'); continue }
        if (sub === 'at') { delete card.origin?.at; bump('origin.at 不合'); continue }
        delete card.origin; bump(`origin 不合:${msg.slice(0, 20)}`); continue
      }
      if (['rules', 'cites', 'schools', 'body', 'calc'].includes(field) && idx != null) { (drop[field] ??= new Set()).add(Number(idx)); bump(`${field}:${msg.replace(/[「」].*$/, '').slice(0, 24)}`); continue }
      return { fail: `闸报错:${e}` }
    }
    for (const [f, set] of Object.entries(drop)) {
      if (f === 'origin.quotes') { card.origin.quotes = card.origin.quotes.filter((_, i) => !set.has(i)); if (!card.origin.quotes.length) delete card.origin }
      else { card[f] = card[f].filter((_, i) => !set.has(i)); if (!card[f].length) delete card[f] }
    }
  }
  return { fail: '剔了五遍闸仍不过' }
}
/** 写进 out/ 的只有 Codex 写的那些键;name / aliases / tier / needs 由 table.json 管。 */
export const slim = (c) => { const { name, aliases, tier, needs, ...rest } = c; return rest }

export function buildCardInput(entry, table) {
  const terms = [entry.name, ...(entry.aliases || [])]
  const matchTerms = terms.filter((t) => len(t) >= 2).length ? terms.filter((t) => len(t) >= 2) : terms
  const noteKs = new Set(terms)
  const also = (entry.also || []).filter((t) => len(t) >= 2)
  const only = Array.isArray(entry.books) && entry.books.length ? entry.books : null
  const { passages, perBook } = gatherPassages([...matchTerms, ...also], noteKs, also.length > 0, only)
  return {
    batch: key, books: bookList,
    concept: { id: entry.id, name: entry.name, aliases: entry.aliases || [], tier: entry.tier, needs: entry.needs || [], why: entry.why || '', ...(also.length ? { also } : {}) },
    needsNames: (entry.needs || []).map((n) => ({ id: n, name: table.find((c) => c.id === n)?.name })),
    passages, passageCounts: perBook,
    notes: gatherNotes(terms),
    sentences: sentencesWith(matchTerms),
    widgets: entry.tier === 'basic' ? WIDGETS : [],
    calcHelp: batch.group === 'mingli' ? CALC_HELP : '(这一组暂无可算规律的引擎,calc 不要写)',
    limits: LIMITS,
  }
}
const saveState = () => writeJson(vstateFile, vstate)
export const weight = (c) => ['body', 'rules', 'cites', 'schools', 'calc'].reduce((a, k) => a + (Array.isArray(c[k]) ? c[k].length : 0), 0) + (c.eg ? 1 : 0) + (c.origin ? 1 : 0)

async function cardsConcept() {
  const tf = path.join(WORK, 'table.json')
  if (!fs.existsSync(tf)) { console.error(`✗ 没有 ${path.relative(ROOT, tf)}(先跑 table 并人审)`); process.exit(1) }
  const table = readJson(tf).concepts
  const ids = UNITS || table.map((c) => c.id)
  const unknown = ids.filter((i) => !table.some((c) => c.id === i))
  if (unknown.length) { console.error(`✗ table.json 里没有:${unknown.join(' ')}`); process.exit(1) }
  const failed = await runAll(ids, async (id, failed) => {
    const entry = table.find((c) => c.id === id)
    const outFile = path.join(cardsDir, 'out', `${id}.json`)
    const inFile = path.join(cardsDir, 'in', `${id}.json`)
    if (VERIFY) return verifyCard(id, entry, table, inFile, outFile, failed)
    if (!FORCE && fs.existsSync(outFile)) { console.log(`- ${id} 已有输出,跳过`); stats.skipped++; return true }
    const input = buildCardInput(entry, table)
    writeJson(inFile, input)
    if (!input.passages.length) { stats.fail++; failed.push({ id, reason: '这一组各书里没有含它的原文段' }); console.log(`✗ ${id} 这一组各书里没有含它的原文段,没法写卡`); return false }
    let rep
    const res = await codexJson(id, CARD_TEXT, [[inFile, 'in.json']], (j) => { rep = sanitizeCard(j, entry, input, table); return rep.fail ? `校验不过:${rep.fail}` : null })
    if (res.fail) { stats.fail++; failed.push({ id, reason: res.fail }); console.log(`✗ ${id} ${res.fail}`); return false }
    writeJson(outFile, slim(rep.card))
    for (const [k, n] of Object.entries(rep.why)) bumpWhy(k, n)
    stats.ok++
    console.log(`✓ ${id} ${res.r.sec}s tokens=${res.r.tokens || '?'} 落点 ${(rep.card.rules?.length || 0) + (rep.card.cites?.length || 0) + (rep.card.eg ? 1 : 0)} · 校验剔除 ${Object.values(rep.why).reduce((a, b) => a + b, 0)} ${JSON.stringify(rep.why)}${res.attempt > 1 ? ' [重试后]' : ''}`)
    try { fs.rmSync(res.r.tmp, { recursive: true }) } catch {}
    return true
  })
  finish('codex-cards-failed.json', failed, VERIFY ? 'cards-verify' : 'cards')
}
async function verifyCard(id, entry, table, inFile, outFile, failed) {
  const draftFile = path.join(cardsDir, 'out', `${id}.draft.json`)
  if (!fs.existsSync(outFile)) { console.log(`- ${id} 还没有起草输出,跳过`); stats.skipped++; return true }
  if (!FORCE && ['ok', 'restored'].includes(vstate[id]?.status)) { console.log(`- ${id} 已核过(${vstate[id].status}),跳过`); stats.skipped++; return true }
  if (!fs.existsSync(draftFile)) fs.copyFileSync(outFile, draftFile)
  const input = readJson(inFile)
  const draft = readJson(draftFile)
  const before = weight(draft)
  const r = await runCodex(`${id}-verify`, VERIFY_TEXT, [[inFile, 'in.json'], [draftFile, 'out.json']])
  addTok(r)
  const restore = (why, status) => { fs.copyFileSync(draftFile, outFile); vstate[id] = { status, why, before, sec: r.sec, tokens: r.tokens }; saveState(); console.log(`${status === 'failed' ? '✗' : '⚠'} ${id} ${why} → 已还原成改前那份${status === 'restored' ? '(标出,待人看)' : ''}`) }
  let ok = false
  try {
    if (r.code !== 0) { restore(failReason(r, `codex exit ${r.code}`), 'failed'); failed.push({ id, reason: `codex exit ${r.code}` }); stats.fail++; return false }
    let j
    try { j = JSON.parse(fs.readFileSync(path.join(r.tmp, 'out.json'), 'utf8')) } catch { restore('核后的 out.json 读不出或不是合法 JSON', 'restored'); stats.restored++; ok = true; return true }
    const rep = sanitizeCard(j, entry, input, table)
    if (rep.fail) { restore(`核后的卡过不了闸:${rep.fail}`, 'restored'); stats.restored++; ok = true; return true }
    const after = weight(rep.card)
    if (after < before * 0.6) { restore(`核后 ${after} 项,比改前 ${before} 少了四成以上`, 'restored'); stats.restored++; ok = true; return true }
    const changed = JSON.stringify(slim(rep.card)) !== JSON.stringify(draft)
    writeJson(outFile, slim(rep.card))
    vstate[id] = { status: 'ok', before, after, changed, sec: r.sec, tokens: r.tokens }
    saveState()
    stats.ok++
    console.log(`✓ ${id} ${r.sec}s tokens=${r.tokens || '?'} 核前 ${before} → 核后 ${after} 项 · ${changed ? '有改动' : '无改动'} · 校验剔除 ${JSON.stringify(rep.why)}`)
    ok = true
    return true
  } finally { if (ok) try { fs.rmSync(r.tmp, { recursive: true }) } catch {} }
}

async function cardsAllusion() {
  const tf = path.join(WORK, 'table.json')
  if (!fs.existsSync(tf)) { console.error(`✗ 没有 ${path.relative(ROOT, tf)}(先跑 table 并人审)`); process.exit(1) }
  const table = readJson(tf).allusions.filter((a) => a.offsite)
  const noteIdx = readJson(path.join(WORK, 'allusion-notes.json')).notes
  const ids = UNITS || table.map((a) => a.id)
  const failed = await runAll(ids, async (id, failed) => {
    const a = table.find((x) => x.id === id)
    if (!a) { console.log(`- ${id} 不是「出处在站外」的典故,跳过`); stats.skipped++; return true }
    const outFile = path.join(cardsDir, 'out', `${id}.json`)
    const inFile = path.join(cardsDir, 'in', `${id}.json`)
    if (VERIFY) return verifyStory(id, a, inFile, outFile, failed)
    if (!FORCE && fs.existsSync(outFile)) { console.log(`- ${id} 已有输出,跳过`); stats.skipped++; return true }
    const notes = a.uses.map((u) => noteIdx.find((n) => n.book === u.book && n.ch === u.ch && n.seg === u.seg && n.k === u.k)).filter(Boolean).slice(0, 8)
    const input = { allusion: { id: a.id, name: a.name, from: a.from }, books: bookList, notes: notes.map((n) => ({ ...n, o: walkOne(n) })) }
    writeJson(inFile, input)
    const res = await codexJson(id, STORY_TEXT, [[inFile, 'in.json']], (j) => storyCheck(j))
    if (res.fail) { stats.fail++; failed.push({ id, reason: res.fail }); console.log(`✗ ${id} ${res.fail}`); return false }
    writeJson(outFile, { story: res.json.story })
    stats.ok++
    console.log(`✓ ${id} ${res.r.sec}s tokens=${res.r.tokens || '?'} story ${res.json.story.length} 段`)
    try { fs.rmSync(res.r.tmp, { recursive: true }) } catch {}
    return true
  })
  finish('codex-cards-failed.json', failed, VERIFY ? 'cards-verify' : 'cards')
}
const walkOne = (n) => { for (const s of walkSegs(n.book)) if (s.ch === n.ch && s.seg === n.seg) return s.o.slice(0, 300); return '' }
const storyCheck = (j) => {
  if (!Array.isArray(j?.story) || !j.story.length) return '没有 story 数组'
  const bad = j.story.find((s) => typeof s !== 'string' || !s || len(s) > LIMITS.story)
  if (bad !== undefined) return `story 里有空的或超 ${LIMITS.story} 字的段`
  // 故事是写给读者看的:不许指着材料说话(「详注指出」「详注所释的文章」「注里说」)——要说哪篇文章怎么用它,直接说篇名或「后来的诗文」
  const meta = j.story.map((s) => /详注|所引各注|注里说|注中说|in\.json/.exec(s)).find(Boolean)
  return meta ? `story 里有指着材料说话的词「${meta[0]}」:改成直接对读者说(哪篇文章就说篇名,或说「后来的诗文」)` : null
}
async function verifyStory(id, a, inFile, outFile, failed) {
  const draftFile = path.join(cardsDir, 'out', `${id}.draft.json`)
  if (!fs.existsSync(outFile)) { stats.skipped++; return true }
  if (!FORCE && ['ok', 'restored'].includes(vstate[id]?.status)) { stats.skipped++; return true }
  if (!fs.existsSync(draftFile)) fs.copyFileSync(outFile, draftFile)
  const r = await runCodex(`${id}-verify`, `你在核查一个典故的说明:out.json 是别人起草的 story,in.json 是依据(只有那几条详注)。就地改 out.json:凡是详注里没有写到的情节、细节、引文,删掉或改成注里有的说法;不新添内容;每段 ≤ ${LIMITS.story} 字;格式不变。最后一句话说明改了几处。${COMMON}`, [[inFile, 'in.json'], [draftFile, 'out.json']])
  addTok(r)
  let j = null
  try { j = JSON.parse(fs.readFileSync(path.join(r.tmp, 'out.json'), 'utf8')) } catch {}
  if (r.code !== 0 || !j || storyCheck(j)) { fs.copyFileSync(draftFile, outFile); vstate[id] = { status: r.code !== 0 ? 'failed' : 'restored', sec: r.sec }; saveState(); if (r.code !== 0) { stats.fail++; failed.push({ id, reason: `codex exit ${r.code}` }); return false } stats.restored++; return true }
  writeJson(outFile, { story: j.story }); vstate[id] = { status: 'ok', sec: r.sec, tokens: r.tokens }; saveState(); stats.ok++
  console.log(`✓ ${id} ${r.sec}s 核毕`)
  try { fs.rmSync(r.tmp, { recursive: true }) } catch {}
  return true
}

// ———— 入口(被 import 时不跑,单测用 sanitizeTable)————
if (IS_MAIN) {
  fs.mkdirSync(WORK, { recursive: true })
  if (STAGE === 'table') await (KIND === 'concept' ? tableConcept() : tableAllusion())
  else await (KIND === 'concept' ? cardsConcept() : cardsAllusion())
}
void DESK_BOOKS
