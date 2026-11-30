#!/usr/bin/env node
// 概念层 · Claude 代理产卡(docs/desk-reading-spec.md §6.5 末)。与 concepts-codex.mjs 共用同一套备料(buildCardInput)与校验(sanitizeCard),
// 产出落在同一处(cards/out/<id>.json、verify-state.json),所以后面的 concepts-apply.mjs 不用改。
//
// 什么时候用:Codex 额度不够、owner 明确放行时。起草用 Sonnet、核查用 Opus,由 Workflow 工具跑 scripts/desk/concepts-wf.js。
//
// 三步(<组> = xin / mingli / fo / zhongyi / lixue / yijing / dao,表须已人审):
//   1. node scripts/desk/concepts-claude.mjs <组> prep [--units a,b] [--force]
//        备料:对还没核过的卡(verify-state 不是 ok / restored)写 cards/in/<id>.json(已有且无 --force 不重写),
//        并在 scripts/.desk-concepts/<组>/claude/ 下写 DRAFT.md、VERIFY.md、args.json;打印待做张数与预估 token。
//   2. Workflow({scriptPath: 'scripts/desk/concepts-wf.js', args: <claude/args.json 的内容,可加 from / to 分段>})
//        每张卡:Sonnet 起草 → cards/claude-draft/<id>.json;Opus 核查 → cards/claude-out/<id>.json。代理只读输入、只写这两处。
//        代理写完自查用:node scripts/desk/concepts-claude.mjs <组> check --unit <id> --stage draft|verify(只检查、不落库;0 = 整卡可收,1 = 不合)
//   3. node scripts/desk/concepts-claude.mjs <组> collect [--units …]
//        收卡:核查稿过 sanitizeCard 的,slim 后写 cards/out/<id>.json、起草稿拷成 <id>.draft.json、verify-state 记 {status:'ok', by:'claude'};
//        核后项数比起草稿少了四成以上(< 6 成)或核查稿过不了闸的,改用起草稿并记 restored(与 Codex 同一条规则);其余列出原因。
//      然后 node scripts/desk/concepts-apply.mjs <组> 照旧入库。
import fs from 'node:fs'
import path from 'node:path'
import {
  setBatch, buildCardInput, sanitizeCard, slim, weight, readJson, writeJson, CARD_TEXT, VERIFY_TEXT,
} from './concepts-codex.mjs'
import { ROOT, workDir } from './concepts-lib.mjs'

const DRAFT_TOK = 25000, VERIFY_TOK = 20000

const dirs = (work) => {
  const cards = path.join(work, 'cards')
  return { work, cards, claude: path.join(work, 'claude'), vstate: path.join(cards, 'verify-state.json'),
    inF: (id) => path.join(cards, 'in', `${id}.json`), draftF: (id) => path.join(cards, 'claude-draft', `${id}.json`), outF: (id) => path.join(cards, 'claude-out', `${id}.json`),
    finalF: (id) => path.join(cards, 'out', `${id}.json`), finalDraftF: (id) => path.join(cards, 'out', `${id}.draft.json`) }
}
const loadState = (d) => (fs.existsSync(d.vstate) ? readJson(d.vstate) : {})
const isVerified = (st, id) => ['ok', 'restored'].includes(st[id]?.status)
/** 选定批次并读表。work 可选(单测用)。 */
function open(group, work) {
  setBatch(group, work)
  const d = dirs(work || workDir(group))
  const tf = path.join(d.work, 'table.json')
  if (!fs.existsSync(tf)) throw new Error(`没有 ${tf}(先跑 table 并人审)`)
  const table = readJson(tf).concepts
  if (!Array.isArray(table)) throw new Error('table.json 里没有 concepts(出典批次不走这条线)')
  return { d, table }
}
const pick = (table, units) => {
  if (!units) return table
  const unknown = units.filter((u) => !table.some((c) => c.id === u))
  if (unknown.length) throw new Error(`table.json 里没有:${unknown.join(' ')}`)
  return table.filter((c) => units.includes(c.id))
}

// ───────────────────────── 指令文本 ─────────────────────────
const SELF_CMD = (group, stage) => `cd ${ROOT} && node scripts/desk/concepts-claude.mjs ${group} check --unit <id> --stage ${stage}`
/** Codex 文本里「当前目录下的 in.json / out.json」改成「任务里给的输入 / 输出文件」。 */
function adapt(text, { verify }) {
  // 「…「in.json」…」是红线词表里的字眼,别被换掉
  let t = text.replace(/「in\.json」/g, '@@BAN@@')
  t = t.replace('只读当前目录下的 in.json、只写 out.json;不要联网,不要读当前目录之外的任何文件,不要改 in.json。',
    verify ? '只读任务里给你的输入文件与起草稿、只写任务里给你的输出文件;不要联网,不要读这些文件与下面的自查命令之外的任何东西,不要改输入文件与起草稿。'
      : '只读任务里给你的那个输入文件、只写任务里给你的那个输出文件;不要联网,不要读这两个文件与下面的自查命令之外的任何东西,不要改输入文件。')
  if (verify) {
    t = t.replace('out.json 是别人起草的一张概念卡,in.json 是起草时的依据', '起草稿是别人起草的一张概念卡,输入文件是起草时的依据')
    t = t.replace('**就地改 out.json**', '**把核查后的整张卡写到任务里给你的输出文件(整张卡,不是只写改动;不要改起草稿)**')
  }
  t = t.replace(/in\.json ?/g, '输入文件').replace(/out\.json ?/g, '输出文件')
  return t.replace(/@@BAN@@/g, '「in.json」')
}
export function draftMd(group) {
  return `${adapt(CARD_TEXT, { verify: false })}

写完后自查:在终端运行(把 <id> 换成任务里给你的这张卡的 id)
  ${SELF_CMD(group, 'draft')}
它会打印这张卡过没过、哪些字段被剔掉了及原因。有被剔的就照提示改到全过,或确认确实无可改为止(至多改三轮);整卡不合(退出码 1)的必须改到合。除两个文件与这条命令,不要读写别的文件,不要委派。`
}
export function verifyMd(group) {
  return `${adapt(VERIFY_TEXT, { verify: true })}

写完后自查:在终端运行(把 <id> 换成任务里给你的这张卡的 id)
  ${SELF_CMD(group, 'verify')}
它会打印这张卡过没过、哪些字段被剔掉了及原因,并与起草稿比较条数(核后少了四成以上会警告:请确认是删了站不住的内容,而不是漏写)。有被剔的就改到全过(至多改三轮);整卡不合的必须改到合。除这些文件与这条命令,不要读写别的文件,不要委派。`
}

// ───────────────────────── prep ─────────────────────────
export function prep(group, { units = null, force = false, work = null, log = console.log } = {}) {
  const { d, table } = open(group, work)
  const st = loadState(d)
  const want = pick(table, units).filter((e) => !isVerified(st, e.id))
  const written = [], kept = [], noPassages = [], list = []
  for (const e of want) {
    const f = d.inF(e.id)
    let input
    if (!force && fs.existsSync(f)) { input = readJson(f); kept.push(e.id) } else { input = buildCardInput(e, table); writeJson(f, input); written.push(e.id) }
    if (!input.passages?.length) { noPassages.push(e.id); continue }
    list.push({ id: e.id, name: e.name, tier: e.tier, in: path.resolve(f), draft: path.resolve(d.draftF(e.id)), out: path.resolve(d.outF(e.id)) })
  }
  const draftMdF = path.join(d.claude, 'DRAFT.md'), verifyMdF = path.join(d.claude, 'VERIFY.md')
  fs.mkdirSync(d.claude, { recursive: true })
  fs.writeFileSync(draftMdF, draftMd(group) + '\n')
  fs.writeFileSync(verifyMdF, verifyMd(group) + '\n')
  const args = { group, units: list, draftMd: path.resolve(draftMdF), verifyMd: path.resolve(verifyMdF) }
  writeJson(path.join(d.claude, 'args.json'), args)
  const est = list.length * (DRAFT_TOK + VERIFY_TOK)
  log(`${group}:表 ${table.length} 张 · 已核过 ${table.filter((e) => isVerified(st, e.id)).length} · 待做 ${list.length} 张(新写输入 ${written.length} · 沿用已有 ${kept.length}${noPassages.length ? ` · 没有原文段、不做 ${noPassages.length}:${noPassages.join(' ')}` : ''})`)
  log(`预估:起草约 ${(list.length * DRAFT_TOK / 1e4).toFixed(0)} 万 + 核查约 ${(list.length * VERIFY_TOK / 1e4).toFixed(0)} 万,合计约 ${(est / 1e4).toFixed(0)} 万 token`)
  log(`已写:${path.relative(ROOT, path.join(d.claude, 'args.json'))}(及 DRAFT.md、VERIFY.md)`)
  return { args, written, kept, noPassages, est }
}

// ───────────────────────── check ─────────────────────────
const HINT = [
  [/落点不在依据里/, '落点 at 的 book / ch / seg 要照抄输入文件 passages 或 notes 里的,不要自己编'],
  [/回查|子串|不是原文/, 'k 必须是那一段 o 的精确子串(照抄字形,不带两端标点)'],
  [/quotes/, 'origin.quotes 必须是输入文件 sentences 里某一句的精确子串;没有就整个省掉 origin'],
  [/widget/, 'widget 只有 tier 为 basic 的卡才可写,且须取自输入文件的 widgets'],
  [/calc/, 'calc 照输入文件 calcHelp 的语法写,写不准就删'],
  [/needs/, 'needs 不用写(由条目补)'],
  [/多余的键/, '只写 brief / body / rules / eg / cites / schools / origin / calc / widget 这几个键'],
]
export function checkUnit(group, id, stage, { work = null } = {}) {
  const { d, table } = open(group, work)
  const entry = table.find((c) => c.id === id)
  const lines = []
  if (!entry) return { ok: false, code: 2, lines: [`✗ table.json 里没有 ${id}`] }
  if (!['draft', 'verify'].includes(stage)) return { ok: false, code: 2, lines: ['✗ --stage 只能是 draft 或 verify'] }
  if (!fs.existsSync(d.inF(id))) return { ok: false, code: 2, lines: [`✗ 没有输入文件 ${d.inF(id)}(先 prep)`] }
  const f = stage === 'draft' ? d.draftF(id) : d.outF(id)
  const head = `${id}《${entry.name}》[${stage === 'draft' ? '起草稿' : '核查稿'}]`
  if (!fs.existsSync(f)) return { ok: false, code: 1, lines: [`✗ ${head} 还没有文件:${f}`] }
  let raw
  try { raw = JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { return { ok: false, code: 1, lines: [`✗ ${head} 不是合法 JSON:${e.message}`] } }
  const rep = sanitizeCard(raw, entry, readJson(d.inF(id)), table)
  if (rep.fail) return { ok: false, code: 1, rep, lines: [`✗ ${head} 整卡不合:${rep.fail}`, '  → 照这条改;整卡不合的不会被收。'] }
  const dropped = Object.entries(rep.why)
  lines.push(dropped.length ? `✓ ${head} 整卡可收,但有 ${dropped.reduce((a, [, n]) => a + n, 0)} 处会被剔掉:` : `✓ ${head} 通过,无被剔字段(${weight(rep.card)} 项)`)
  for (const [why, n] of dropped) { const h = HINT.find(([re]) => re.test(why)); lines.push(`  - ${why} ×${n}${h ? `  → ${h[1]}` : ''}`) }
  if (stage === 'verify' && fs.existsSync(d.draftF(id))) {
    try {
      const dr = sanitizeCard(readJson(d.draftF(id)), entry, readJson(d.inF(id)), table)
      if (!dr.fail) { const b = weight(dr.card), a = weight(rep.card); lines.push(`  条数:起草稿 ${b} → 核查稿 ${a}${a < b * 0.6 ? '  ⚠ 少了四成以上,收卡时会改用起草稿' : ''}`) }
    } catch {}
  }
  return { ok: true, code: 0, rep, lines }
}

// ───────────────────────── collect ─────────────────────────
export function collect(group, { units = null, force = false, work = null, log = console.log } = {}) {
  const { d, table } = open(group, work)
  const st = loadState(d)
  const res = { collected: [], restored: [], rejected: [], skipped: [], dropped: {} }
  for (const e of pick(table, units)) {
    const id = e.id
    if (!fs.existsSync(d.outF(id))) { if (units || fs.existsSync(d.draftF(id))) res.rejected.push({ id, why: '没有核查稿(claude-out)' }); continue }
    if (!force && isVerified(st, id) && st[id].by !== 'claude') { res.skipped.push({ id, why: `已有核过的卡(${st[id].status}${st[id].by ? ' by ' + st[id].by : ''}),要覆盖加 --force` }); continue }
    if (!fs.existsSync(d.inF(id))) { res.rejected.push({ id, why: '没有输入文件' }); continue }
    const input = readJson(d.inF(id))
    const tryCard = (f) => { try { return sanitizeCard(JSON.parse(fs.readFileSync(f, 'utf8')), e, input, table) } catch (err) { return { fail: `不是合法 JSON:${err.message}` } } }
    const hasDraft = fs.existsSync(d.draftF(id))
    const dr = hasDraft ? tryCard(d.draftF(id)) : null
    const vr = tryCard(d.outF(id))
    const before = dr && !dr.fail ? weight(dr.card) : null
    let use = null, status = 'ok', why
    if (!vr.fail && (before == null || weight(vr.card) >= before * 0.6)) use = vr
    else if (dr && !dr.fail) { use = dr; status = 'restored'; why = vr.fail ? `核查稿过不了闸:${vr.fail}` : `核后 ${weight(vr.card)} 项,比起草稿 ${before} 少了四成以上` }
    else { res.rejected.push({ id, why: vr.fail ? `核查稿不合:${vr.fail}${dr?.fail ? `;起草稿也不合:${dr.fail}` : hasDraft ? '' : '(没有起草稿可退)'}` : '核后条数骤减且无可用起草稿' }); continue }
    writeJson(d.finalF(id), slim(use.card))
    if (hasDraft) fs.copyFileSync(d.draftF(id), d.finalDraftF(id))
    const after = weight(use.card)
    st[id] = { status, by: 'claude', before: before ?? after, after, changed: before == null ? null : JSON.stringify(slim(use.card)) !== JSON.stringify(slim(dr.card)), ...(why ? { why } : {}) }
    for (const [k, n] of Object.entries(use.why)) res.dropped[k] = (res.dropped[k] || 0) + n
    ;(status === 'ok' ? res.collected : res.restored).push(id)
  }
  if (res.collected.length || res.restored.length) writeJson(d.vstate, st)
  log(`收卡:ok ${res.collected.length} · restored ${res.restored.length}(改用起草稿)· 没收 ${res.rejected.length}${res.skipped.length ? ` · 跳过 ${res.skipped.length}` : ''}`)
  for (const id of res.restored) log(`  ⚠ ${id} restored:${st[id].why}`)
  for (const r of res.rejected) log(`  ✗ ${r.id}:${r.why}`)
  for (const r of res.skipped) log(`  - ${r.id}:${r.why}`)
  if (Object.keys(res.dropped).length) log(`被剔字段汇总:${JSON.stringify(res.dropped)}`)
  if (res.collected.length || res.restored.length) log(`下一步:node scripts/desk/concepts-apply.mjs ${group}`)
  return res
}

// ───────────────────────── 入口 ─────────────────────────
const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
if (IS_MAIN) {
  const argv = process.argv.slice(2)
  const opt = (n) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined }
  const pos = argv.filter((a, i) => !a.startsWith('--') && !['--units', '--unit', '--stage', '--work'].includes(argv[i - 1]))
  const [group, cmd] = pos
  const work = opt('work') ? path.resolve(opt('work')) : null   // 试跑用:换一个工作目录(里面要有 table.json)
  const units = opt('units') ? opt('units').split(',') : null
  const usage = () => { console.error('用法:node scripts/desk/concepts-claude.mjs <组> prep [--units a,b] [--force]\n      … <组> check --unit <id> --stage draft|verify\n      … <组> collect [--units a,b] [--force]'); process.exit(2) }
  if (!group || !['prep', 'check', 'collect'].includes(cmd)) usage()
  try {
    if (cmd === 'prep') prep(group, { units, force: argv.includes('--force'), work })
    else if (cmd === 'collect') collect(group, { units, force: argv.includes('--force'), work })
    else {
      if (!opt('unit')) usage()
      const r = checkUnit(group, opt('unit'), opt('stage') || 'draft', { work })
      console.log(r.lines.join('\n'))
      process.exit(r.code)
    }
  } catch (e) { console.error('✗ ' + e.message); process.exit(2) }
}
