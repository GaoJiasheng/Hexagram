#!/usr/bin/env node
// 读法包(docs/desk-reading-spec.md §1–§5、§8)· Claude 代理起草 —— 与 study-codex.mjs 共用同一套备料、指令、核法与落盘,
// 只把「起一个 codex exec」换成「读 Claude 代理写好的输出文件」。产物照旧落在 scripts/.desk-study/<书id>/(shape.json、
// data/out/<NN>.json、book/out.json),后面的 study-apply.mjs 不用改。**绝不写 scripts/authored/**。
//
// 每一步三拍(<步> = shape | data | book;data 可加 --units 1,3):
//   1. node scripts/desk/study-claude.mjs <书id> <步> prep [--units …]
//        备料:照 study-codex 的 --prep-only 写 in.json(shape/in.json、data/in/<NN>.json、book/in.json),另在
//        scripts/.desk-study/<书id>/claude/ 下给每个待写单元写一份提示 <tag>.md(原来喂给 Codex 的那份指令,「in.json / out.json」
//        换成这一单元的绝对路径,末尾加自查命令),并写 todo.json(待写清单:tag、in、out、prompt)。已核过的单元不列。
//   2. Claude 代理读 <tag>.md 与它指的输入文件,把输出写到 claude/out/<tag>.json;写完自查:
//        node scripts/desk/study-claude.mjs <书id> <步> check [--unit N]
//      (只核不落盘:打印会被剔掉的每一处与原因;退出码 0 = 可收,1 = 整单元不合)
//   3. node scripts/desk/study-claude.mjs <书id> <步> collect [--units …] [--force]
//        收:把 claude/out/<tag>.json 交给 study-codex 的同一条路(codexJson → sanitize → 写 shape.json / data/out / book/out.json,
//        raw 也存一份,日后可 --resanitize)。只收比已落盘成品新的输出(或 --force);shape.json 已有且比 Claude 输出新的不覆盖。
//   然后 node scripts/desk/study-apply.mjs <书id> 照旧拼包入暂存。
//
// 次序:shape 收了才能 prep data(data 的提示里要带 shape 定下的说话人、题目、计划);data 全收了才能 prep book。
// book 步若没有要通观全书才写得出的(没有重出句候选、没有分段长章),prep 直接落空的 book/out.json,不用代理。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRunner, texts, sanitizeShape, sanitizeUnit, sanitizeBook, mergeUnits, buildBookInput, unitNo, CLASS_OF } from './study-codex.mjs'
import { getBook as defaultGetBook, ROOT } from './concepts-lib.mjs'
import { readJson, writeJson } from './extras-codex.mjs'

const STAGES = ['shape', 'data', 'book']
const tagOf = (stage, n) => (stage === 'data' ? `data-${unitNo(n)}` : stage)

/** Codex 指令里「当前目录下的 in.json / out.json」换成这一单元的输入 / 输出文件(红线词表里的「in.json」字样不动)。 */
export function adaptPrompt(text, { inF, outF, selfCmd }) {
  let t = text.replace(/「in\.json」/g, '@@BAN1@@').replace(/「in\.json」这类/g, '@@BAN2@@')
  t = t.replace('只读当前目录下的 in.json、只写 out.json;不要联网,不要读当前目录之外的任何文件,不要改 in.json。',
    '只读下面给的输入文件、只写下面给的输出文件;不要联网,不要读仓库里别的文件,不要改输入文件。')
  t = t.replace(/输入 in\.json:/g, '输入文件(路径见末尾):').replace(/out\.json:\{/g, '输出文件的格式:{')
  t = t.replace(/in\.json ?/g, '输入文件').replace(/out\.json ?/g, '输出文件')
  t = t.replace(/@@BAN1@@/g, '「in.json」').replace(/@@BAN2@@/g, '「in.json」这类')
  return `${t}

——
输入文件:${inF}
输出文件:${outF}(一个合法 JSON 对象;目录不在就建)

写完自查(只核不落盘):
  ${selfCmd}
它逐条列出会被剔掉的地方与原因(坐标、原文子串、字数、套话头、红线词、闸)。照原因改到没有可改为止(至多三轮);退出码 1 的(整单元不合)必须改到 0。
k、引文一律从输入文件的原文里复制,不凭记忆打字。`
}

function ctx(id, opts = {}) {
  const getBook = opts.getBook || defaultGetBook
  const quiet = opts.quiet ? () => {} : (opts.log || console.log)
  const R = createRunner(id, { getBook, log: quiet, work: opts.work, stagger: 0 })
  const C = path.join(R.WORK, 'claude')
  const outF = (tag) => path.join(C, 'out', `${tag}.json`)
  const promptF = (tag) => path.join(C, `${tag}.md`)
  return { R, C, outF, promptF, book: R.content, T: texts(id), getBook }
}
const newer = (a, b) => fs.existsSync(a) && (!fs.existsSync(b) || fs.statSync(a).mtimeMs > fs.statSync(b).mtimeMs)
const rel = (f) => path.relative(ROOT, f)

// ───────────────────────── prep ─────────────────────────
export async function prep(id, stage, { units = null, force = false, log = console.log, ...o } = {}) {
  const { R, C, outF, promptF, T } = ctx(id, { ...o, log })
  const P = R.paths
  const self = (extra = '') => `cd ${ROOT} && node scripts/desk/study-claude.mjs ${id} ${stage} check${extra}${o.work ? ` --work ${o.work}` : ''}`
  const todo = []
  const add = (tag, inF, instr, extra = '') => {
    const out = outF(tag)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(promptF(tag), adaptPrompt(instr, { inF, outF: out, selfCmd: self(extra) }) + '\n')
    todo.push({ tag, in: inF, out, prompt: promptF(tag), ...(fs.existsSync(out) ? { drafted: true } : {}) })
  }
  if (stage === 'shape') {
    if (fs.existsSync(P.shape) && !force) log('· shape.json 已有(要重写加 --force;注意会盖掉人改过的 shape)')
    else { await R.shape({ prepOnly: true }); add('shape', P.sIn, T.SHAPE) }
  } else if (stage === 'data') {
    if (!R.readShape()) throw new Error('还没有 shape.json(先 shape prep → 写 → collect)')
    await R.data({ prepOnly: true, units: units })
    const all = R.units()
    if (!fs.existsSync(P.units) && all.length) writeJson(P.units, all)
    for (const u of all) {
      if (units && !units.map(Number).includes(u.no)) continue
      if (!force && fs.existsSync(P.dOut(u.no)) && !newer(outF(tagOf('data', u.no)), P.dOut(u.no))) continue
      add(tagOf('data', u.no), P.dIn(u.no), T.DATA, ` --unit ${u.no}`)
    }
  } else {
    const r = R.readUnitOuts()
    if (r.missing.length) throw new Error(`单元 ${r.missing.join('、')} 还没有收(先 data collect)`)
    const merged = mergeUnits(r.outs)
    const { input, need } = buildBookInput(id, { book: R.content, shape: R.readShape(), merged })
    writeJson(P.bIn, input)
    if (!need) { await R.bookStage({ force: true, noCodex: true }); log('· book 步没有要通观全书才写得出的东西,已落空的 book/out.json,不用代理') }
    else if (fs.existsSync(P.bOut) && !force) log('· book/out.json 已有(要重写加 --force)')
    else { add('book', P.bIn, T.BOOK); log(`book/in.json · 重出句候选 ${input.echoes.length} · 要补论点的长章 ${input.thesisNeeded.length}`) }
  }
  writeJson(path.join(C, `todo-${stage}.json`), { book: id, stage, todo })
  log(`${id} ${stage}:待写 ${todo.length} 个${todo.length ? `(${todo.map((t) => t.tag).join(' ')})` : ''} → ${rel(path.join(C, `todo-${stage}.json`))}`)
  return todo
}

// ───────────────────────── check ─────────────────────────
/** 只核不落盘。返回 { code, lines }。 */
export function check(id, stage, { unit = null, ...o } = {}) {
  const { R, outF, book } = ctx(id, { ...o, quiet: true })
  const P = R.paths
  const tags = stage === 'data' ? (unit ? [Number(unit)] : R.units().map((u) => u.no)).map((n) => tagOf('data', n)) : [stage]
  const lines = []
  let code = 0
  for (const tag of tags) {
    const f = outF(tag)
    if (!fs.existsSync(f)) { if (unit || stage !== 'data') { lines.push(`✗ ${tag} 还没有输出:${f}`); code = 1 } continue }
    let raw
    try { raw = JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { lines.push(`✗ ${tag} 不是合法 JSON:${e.message}`); code = 1; continue }
    let rep
    if (stage === 'shape') {
      rep = sanitizeShape(raw, id, book)
      const a = Object.keys(rep.shape.answers).length
      if (a < 3) { rep.fail = `四问只答出 ${a} 问` }
    } else if (stage === 'data') {
      const n = Number(tag.slice(5))
      const u = R.units().find((x) => x.no === n)
      rep = sanitizeUnit(raw, id, u, { book, shape: R.readShape() })
    } else {
      const input = readJson(P.bIn)
      rep = sanitizeBook(raw, { echoes: input.echoes, thesisNeeded: input.thesisNeeded })
    }
    if (rep.fail) { lines.push(`✗ ${tag} 整单元不合:${rep.fail}`); code = 1; continue }
    const d = rep.dropped || []
    lines.push(d.length ? `✓ ${tag} 可收,但有 ${d.length} 处会被剔 / 改:` : `✓ ${tag} 通过,无剔改`)
    for (const x of d) lines.push(`  - ${x.where}:${x.why}`)
  }
  return { code, lines }
}

// ───────────────────────── collect ─────────────────────────
/** Codex 的替身:把 Claude 写好的输出拷进一个临时目录当 out.json,其余照 study-codex 的 codexJson 走。 */
export function claudeRun(outF) {
  return async (tag) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `desk-study-claude-`))
    const short = /-(shape|book|data-\d+)$/.exec(tag)?.[1] || tag
    const f = outF(short)
    if (fs.existsSync(f)) fs.copyFileSync(f, path.join(tmp, 'out.json'))
    return { tmp, code: fs.existsSync(f) ? 0 : 1, sec: 0, tokens: '', log: fs.existsSync(f) ? '' : `Claude 还没写 ${f}` }
  }
}
export async function collect(id, stage, { units = null, force = false, log = console.log, ...o } = {}) {
  const getBook = o.getBook || defaultGetBook
  const base = ctx(id, { ...o, quiet: true })
  const { outF } = base
  const P = base.R.paths
  const R = createRunner(id, { getBook, log, work: o.work, stagger: 0, limitTries: 1, limitWait: 0, run: claudeRun(outF) })
  if (stage === 'shape') {
    if (!fs.existsSync(outF('shape'))) { log(`✗ 还没有 ${rel(outF('shape'))}`); return 1 }
    if (fs.existsSync(P.shape) && !force && !newer(outF('shape'), P.shape)) { log('- shape.json 比 Claude 输出新(人改过?),不覆盖;要覆盖加 --force'); return 0 }
    return R.shape({ force: true })
  }
  if (stage === 'data') {
    const all = R.units()
    const pick = all.filter((u) => (!units || units.map(Number).includes(u.no)) && fs.existsSync(outF(tagOf('data', u.no))) && (force || newer(outF(tagOf('data', u.no)), P.dOut(u.no))))
    const waiting = all.filter((u) => !fs.existsSync(outF(tagOf('data', u.no))) && !fs.existsSync(P.dOut(u.no))).map((u) => u.no)
    if (waiting.length) log(`· 还没写的单元:${waiting.join('、')}`)
    if (!pick.length) { log('- 没有新的单元输出要收'); return waiting.length ? 1 : 0 }
    return R.data({ units: pick.map((u) => u.no), force: true })
  }
  if (!fs.existsSync(outF('book'))) { if (fs.existsSync(P.bOut)) { log('- book/out.json 已有(没起代理)'); return 0 } log(`✗ 还没有 ${rel(outF('book'))}`); return 1 }
  if (fs.existsSync(P.bOut) && !force && !newer(outF('book'), P.bOut)) { log('- book/out.json 比 Claude 输出新,不覆盖;要覆盖加 --force'); return 0 }
  return R.bookStage({ force: true })
}

// ───────────────────────── 入口 ─────────────────────────
const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
if (IS_MAIN) {
  const argv = process.argv.slice(2)
  const VAL = ['--units', '--unit', '--work']
  const pos = argv.filter((a, i) => !a.startsWith('--') && !VAL.includes(argv[i - 1]))
  const opt = (n) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined }
  const [id, stage, cmd] = pos
  if (!id || !STAGES.includes(stage) || !['prep', 'check', 'collect'].includes(cmd) || !CLASS_OF[id]) {
    console.error('用法:node scripts/desk/study-claude.mjs <书id> <shape|data|book> prep [--units 1,3] [--force]\n      … <书id> <步> check [--unit N]\n      … <书id> <步> collect [--units 1,3] [--force]')
    process.exit(2)
  }
  const o = { work: opt('work') ? path.resolve(opt('work')) : undefined, units: opt('units') ? opt('units').split(',') : null, force: argv.includes('--force') }
  let code = 0
  try {
    if (cmd === 'prep') await prep(id, stage, o)
    else if (cmd === 'collect') code = await collect(id, stage, o)
    else { const r = check(id, stage, { unit: opt('unit'), work: o.work }); console.log(r.lines.join('\n')); code = r.code }
  } catch (e) { console.error(`✗ ${e.message}`); code = 2 }
  process.exit(code)
}
