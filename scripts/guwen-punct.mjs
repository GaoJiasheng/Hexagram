#!/usr/bin/env node
// 古文观止换标层 · 起草 / 复核 / 收(2026-12-07)。底座与闸见 scripts/lib/punct-swap.mjs;同步下游见 scripts/guwen-punct-sync.mjs。
//
// 每篇一个单元,两个互不相见的代理:起草代理逐个判「、」该换成什么,复核代理只看原文与起草结果、列出不同意之处。
// 代理**只报位置与新标点**(不转录全文,免被输出过滤拦),整篇文本由脚本拼。
//
//   node scripts/guwen-punct.mjs prep <批名> <章号,章号…|all-rest>
//        备料:scripts/.guwen-punct/<批名>/in/<章>.txt(该篇各段原文,每个「、」后标 [n])、in/<章>.json(底本快照)、
//        RULES.md(判读规则)、draft.md / review.md(两类代理的提示,写明各单元的输入输出路径与自查命令)、todo.json
//   node scripts/guwen-punct.mjs check-draft <批名> <章>     起草代理自查:每个 [n] 都给了、只用许可标点;打印换后全文供重读
//   node scripts/guwen-punct.mjs render <批名> <章>          复核代理读:按起草结果换好、仍带 [n] 的全文
//   node scripts/guwen-punct.mjs check-review <批名> <章>    复核代理自查:异议只指存在的 [n]、只用许可标点、与起草确有不同
//   node scripts/guwen-punct.mjs collect <批名> [--write]   收:两者一致的直接采纳;复核有异议的进 disputes.md,
//        须由人在 decide.json 里判({"<章>": {"<n>": "，", …}},判不了的写 "、?" = 维持「、」并记入 unresolved);
//        --write 才把订正整章写进 scripts/authored/guwen-punct.json(之后跑 guwen-punct-sync.mjs --write 落到各层)
//   node scripts/guwen-punct.mjs targets                     列 117 篇目标与已入层的篇
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { SWAP_TO } from './lib/punct-swap.mjs'
import { core } from './lib/punct-layer.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CLASSICS = path.join(ROOT, 'src/data/guwen/classics/guwenguanzhi.json')
const LAYER = path.join(ROOT, 'scripts/authored/guwen-punct.json')
const WORK = path.join(ROOT, 'scripts/.guwen-punct')
const SLUG = 'guwenguanzhi'

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const writeJson = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n') }
const book = () => readJson(CLASSICS)
const layer = () => (fs.existsSync(LAYER) ? readJson(LAYER) : {})

/** 目标篇:全篇无「，」而有「、」(课本篇已被课本文本替换,自然不在内)。已入层的篇也算(它们现在有「，」了)。 */
export function targets() {
  const L = layer()[SLUG] || {}
  return book().chapters.filter((c) => {
    if (L[String(c.no)]) return true
    const t = c.paragraphs.map((p) => p.original).join('')
    return !t.includes('，') && t.includes('、')
  })
}

/** 章内「、」的位置表:[{n, para, off}](n 从 1 起,跨段连续编号)。 */
export function positions(paras) {
  const out = []
  paras.forEach((p, pi) => { for (let i = 0; i < p.length; i++) if (p[i] === '、') out.push({ n: out.length + 1, para: pi, off: i }) })
  return out
}

/** 把判定落回各段;marks: {n: 标点},mark 下标为 [n] 的「、」。withTags 时每处后附 [n]。 */
export function renderParas(paras, marks = {}, withTags = false) {
  let n = 0
  return paras.map((p) => p.replace(/、/g, () => { n++; const m = marks[String(n)] || '、'; return withTags ? `${m}[${n}]` : m }))
}

const dirOf = (batch) => path.join(WORK, batch)
const inTxt = (batch, ch) => path.join(dirOf(batch), 'in', `${ch}.txt`)
const inJson = (batch, ch) => path.join(dirOf(batch), 'in', `${ch}.json`)
const draftF = (batch, ch) => path.join(dirOf(batch), 'draft', `${ch}.json`)
const reviewF = (batch, ch) => path.join(dirOf(batch), 'review', `${ch}.json`)

const RULES = `# 古文观止「、」订正 · 判读规则

底本(维基文库《古文观止》卷页)这一篇把逗号一律排成了「、」:一个「，」都没有,「曰、」「也、」「乎、」全是顿号。
现在要逐个判定每个「、」本该是什么标点。**只能换这些「、」,一个字都不能加减改,「。」与别的符号一律不动,也不能加引号。**

每个「、」后面标了 [n]。可选的标点只有这七个:

| 标点 | 用于 |
|---|---|
| ，| 句中停顿——**绝大多数位置是它**。分句之间、主语后的停顿、状语后、「也、」「矣、」「者、」后接下句等 |
| 、| 真并列:并列的**词或短语**之间(「朱家、田仲、王公」「仁、义、礼」「春、夏、秋、冬」);并列的若是分句,用「，」或「；」 |
| ：| 提示下文:「曰、」「云、」「对曰、」「告曰、」「书曰、」「诗云、」「言、」等后面紧跟所说、所引的话;总说之后分述 |
| ；| 分句之间的并列 / 对举 / 排比,且层次上高于逗号(如两组各带逗号的对句之间)。**拿不准就用「，」** |
| ？| 问句到此为止(「…乎、」「…哉、」「…邪、」「何…也、」「奈何、」后另起一句) |
| ！| 感叹到此为止(「嗟乎、」「呜呼、」「…哉、」作感叹,「善哉、」) |
| 。| 一句话到此已完、下文另起话头,底本却排成「、」 |

依据:按今通行标点本(中华书局、上海古籍等《古文观止》整理本)的读法,不自造新断读;读不通的地方照常理断。
**宁弱勿强**:「，」与「；」「。」之间拿不准时取「，」;「：」只在确实引出说话 / 引文 / 分述时用;「、」只给词语并列。
「其辞曰、」「谓之曰、」后接所说的文辞同样用「：」;称引典籍的「诗曰、」「传曰、」「语曰、」也用「：」。
「曰」后的下文若不是所说、所引的话(少见),按停顿用「，」。
`

const DRAFT_PROMPT = (units) => `你是古籍标点整理者。读 ${path.join(WORK, '<批名>', 'RULES.md').replace('<批名>', units[0].batch)} 的规则,然后逐篇处理下面这些单元。

对每个单元:
1. 读输入文件(该篇各段原文;每个「、」后标 [n])。
2. 逐个判定每个 [n] 应是七个标点里的哪一个。**每一个 [n] 都要给**(保持「、」的也写出来)。
3. 把结果写成输出文件(合法 JSON):{"ch": <章号>, "marks": {"1": "，", "2": "：", …}, "notes": {"<n>": "一句理由"}}
   notes 可选,只给「，」以外的、或拿不准的位置写,一句话即可。不要在任何地方转录原文全文。
4. 自查:运行自查命令。它核每个 [n] 都给了、只用许可标点,并打印换好后的全文——**从头到尾重读一遍**,读着别扭的位置改掉再自查,直到退出码 0、读来通顺。

只读给你的输入文件与 RULES.md、只写给你的输出文件;不读仓库里别的文件,不联网。
最后回复只要一行:每个单元的章号与「，」以外的标点各几处(不要贴全文)。

${units.map((u) => `- 第 ${u.ch} 篇《${u.title}》(${u.count} 处):输入 ${u.inTxt} · 输出 ${u.draft} · 自查 \`node ${path.join(ROOT, "scripts/guwen-punct.mjs")} check-draft ${u.batch} ${u.ch}\``).join('\n')}
`

const REVIEW_PROMPT = (units) => `你是古籍标点的复核者。另一位整理者已把下面这些篇里底本误排的「、」逐个改判成了标点;你独立复核。
先读 ${path.join(WORK, units[0].batch, 'RULES.md')} 的规则。

对每个单元:
1. 运行「看稿」命令:它打印按起草结果换好的全文,每个改判位置后仍带 [n](保持「、」的也带)。需要时对照输入文件(原文)。
2. 逐个过每个 [n]。同意的不用写;不同意的写进 objections:{"<n>": {"before": "<[n] 前紧挨着的 3–6 个字,照原文抄>", "to": "<你认为应是的标点>", "why": "一句理由"}}。
   before 用来核对编号没有错位(自查会核它;编号数错是最常见的失误,写之前在看稿输出里找准那个 [n])。
   to 只能是 ${[...SWAP_TO].map((c) => `「${c}」`).join('')} 之一,且须与起草的不同。认为该维持「、」就写 "to": "、"。
   两可的(如「，」与「；」都说得通)不提;但起草明显读错的——该「：」引话的作了「，」、问句 / 感叹到头了没给「？」「！」、
   真并列的词语没给「、」或反之、句子断错了地方——一定提。
3. 写输出文件(合法 JSON):{"ch": <章号>, "objections": {…}}(全同意就写空对象)。不要转录原文全文。
4. 自查:运行自查命令,改到退出码 0。

只读给你的文件与 RULES.md、只写给你的输出文件;不读仓库里别的文件,不联网。
最后回复只要一行:每个单元的章号与异议几处。

${units.map((u) => `- 第 ${u.ch} 篇《${u.title}》(${u.count} 处):原文 ${u.inTxt} · 看稿 \`node ${path.join(ROOT, "scripts/guwen-punct.mjs")} render ${u.batch} ${u.ch}\` · 输出 ${u.review} · 自查 \`node ${path.join(ROOT, "scripts/guwen-punct.mjs")} check-review ${u.batch} ${u.ch}\``).join('\n')}
`

function prep(batch, spec) {
  const T = targets()
  const L = layer()[SLUG] || {}
  const want = spec === 'all-rest' ? T.filter((c) => !L[String(c.no)]).map((c) => c.no) : spec.split(',').map(Number)
  const units = []
  for (const no of want) {
    const c = T.find((x) => x.no === no)
    if (!c) { console.error(`第 ${no} 篇不在目标里`); process.exit(1) }
    if (L[String(no)]) { console.error(`第 ${no} 篇已入层,跳过`); continue }
    const paras = c.paragraphs.map((p) => p.original)
    const pos = positions(paras)
    const tagged = renderParas(paras, {}, true)
    const src = typeof c.source === 'string' ? c.source : (c.source?.label || '')
    const txt = `第 ${no} 篇《${c.title}》${src ? `(${src})` : ''} · 共 ${paras.length} 段、${pos.length} 处「、」\n\n` +
      tagged.map((p, i) => `【段 ${i + 1}】${p}`).join('\n\n') + '\n'
    fs.mkdirSync(path.dirname(inTxt(batch, no)), { recursive: true })
    fs.writeFileSync(inTxt(batch, no), txt)
    writeJson(inJson(batch, no), { ch: no, title: c.title, paras })
    units.push({ batch, ch: no, title: c.title, count: pos.length, chars: paras.join('').length, inTxt: inTxt(batch, no), draft: draftF(batch, no), review: reviewF(batch, no) })
  }
  fs.writeFileSync(path.join(dirOf(batch), 'RULES.md'), RULES)
  writeJson(path.join(dirOf(batch), 'todo.json'), units)
  console.log(`备料 ${units.length} 篇,${units.reduce((a, u) => a + u.count, 0)} 处「、」,${units.reduce((a, u) => a + u.chars, 0)} 字 → ${dirOf(batch)}`)
  for (const u of units) console.log(`  ${u.ch}\t${u.title}\t${u.count} 处\t${u.chars} 字`)
}

/** 给一组单元出提示(主会话派代理用):node scripts/guwen-punct.mjs prompt <批名> draft|review <章,章…> */
function prompt(batch, kind, list) {
  const todo = readJson(path.join(dirOf(batch), 'todo.json'))
  const chs = list.split(',').map(Number)
  const units = todo.filter((u) => chs.includes(u.ch))
  process.stdout.write(kind === 'draft' ? DRAFT_PROMPT(units) : REVIEW_PROMPT(units))
}

const snap = (batch, ch) => readJson(inJson(batch, ch))

function validDraft(batch, ch) {
  const { paras } = snap(batch, ch)
  const N = positions(paras).length
  const probs = []
  if (!fs.existsSync(draftF(batch, ch))) return { probs: ['输出文件不存在'] }
  let d
  try { d = readJson(draftF(batch, ch)) } catch (e) { return { probs: [`不是合法 JSON:${e.message}`] } }
  const marks = d.marks || {}
  if (Number(d.ch) !== Number(ch)) probs.push(`ch 应为 ${ch}`)
  for (let n = 1; n <= N; n++) {
    const m = marks[String(n)]
    if (m == null) probs.push(`[${n}] 没给`)
    else if (m.length !== 1 || !SWAP_TO.includes(m)) probs.push(`[${n}] 给了「${m}」,不在许可集「${SWAP_TO}」`)
  }
  for (const k of Object.keys(marks)) if (!(Number(k) >= 1 && Number(k) <= N)) probs.push(`[${k}] 不存在(本篇 1–${N})`)
  return { probs, marks, N, paras, d }
}

function checkDraft(batch, ch) {
  const r = validDraft(batch, ch)
  if (r.paras) {
    const tally = {}
    for (const m of Object.values(r.marks || {})) tally[m] = (tally[m] || 0) + 1
    console.log(`第 ${ch} 篇 ${r.N} 处:${Object.entries(tally).map(([k, v]) => `${k}${v}`).join(' ')}\n`)
    renderParas(r.paras, r.marks || {}, true).forEach((p, i) => console.log(`【段 ${i + 1}】${p}\n`))
  }
  if (r.probs.length) { console.log(`不合 ${r.probs.length} 处:\n  ` + r.probs.slice(0, 40).join('\n  ')); process.exit(1) }
  console.log('合格')
}

function render(batch, ch) {
  const r = validDraft(batch, ch)
  if (r.probs.length) { console.log(`起草结果不合格:${r.probs.slice(0, 5).join(';')}`); process.exit(1) }
  console.log(`第 ${ch} 篇《${r.d.title || snap(batch, ch).title}》按起草结果换好(每处后带 [n]):\n`)
  renderParas(r.paras, r.marks, true).forEach((p, i) => console.log(`【段 ${i + 1}】${p}\n`))
}

function validReview(batch, ch) {
  const dr = validDraft(batch, ch)
  const probs = []
  if (dr.probs.length) return { probs: ['起草结果本身不合格'] }
  if (!fs.existsSync(reviewF(batch, ch))) return { probs: ['输出文件不存在'] }
  let r
  try { r = readJson(reviewF(batch, ch)) } catch (e) { return { probs: [`不是合法 JSON:${e.message}`] } }
  if (Number(r.ch) !== Number(ch)) probs.push(`ch 应为 ${ch}`)
  const ob = r.objections || {}
  for (const [k, v] of Object.entries(ob)) {
    if (!(Number(k) >= 1 && Number(k) <= dr.N)) { probs.push(`[${k}] 不存在`); continue }
    const to = v && v.to
    if (!to || to.length !== 1 || !SWAP_TO.includes(to)) probs.push(`[${k}] to「${to}」不在许可集`)
    else if (to === dr.marks[k]) probs.push(`[${k}] to 与起草相同(「${to}」),不算异议,删掉`)
    else if (!v.before) probs.push(`[${k}] 缺 before(前紧挨的 3–6 字)`)
    else {
      const pos = positions(dr.paras)[Number(k) - 1]
      const prefix = core(dr.paras[pos.para].slice(0, pos.off))
      if (!core(v.before) || !prefix.endsWith(core(v.before))) probs.push(`[${k}] before「${v.before}」与原文 [${k}] 之前「…${prefix.slice(-6)}」对不上——编号错位了?`)
    }
  }
  return { probs, ob, dr }
}

function checkReview(batch, ch) {
  const r = validReview(batch, ch)
  if (r.probs.length) { console.log(`不合 ${r.probs.length} 处:\n  ` + r.probs.join('\n  ')); process.exit(1) }
  console.log(`合格:异议 ${Object.keys(r.ob).length} 处`)
}

/** 某位置前后的上下文(换好后的文本),供人判。 */
function ctxOf(paras, marks, n, span = 18) {
  const pos = positions(paras)[n - 1]
  const shown = renderParas(paras, marks)
  const p = shown[pos.para]
  return `${p.slice(Math.max(0, pos.off - span), pos.off)}〔${n}〕${p.slice(pos.off + 1, pos.off + 1 + span)}`
}

function collect(batch, write) {
  const todo = readJson(path.join(dirOf(batch), 'todo.json'))
  const decideF = path.join(dirOf(batch), 'decide.json')
  const decide = fs.existsSync(decideF) ? readJson(decideF) : {}
  const cls = book()
  const out = layer()
  out[SLUG] ||= {}
  const md = [`# ${batch} 分歧清单\n`, '格式:〔n〕起草 → 复核(理由);上下文按起草结果显示。判定写进 decide.json。\n']
  const unresolved = []
  let ok = 0, pending = 0, nAdopt = 0, nDisp = 0
  for (const u of todo) {
    const rv = validReview(batch, u.ch)
    if (rv.probs.length) { console.log(`第 ${u.ch} 篇:${rv.probs.join(';')}`); pending++; continue }
    const { dr, ob } = rv
    // 快照与现行底本须一致(防备料后底本被动过)
    const cur = cls.chapters.find((c) => c.no === u.ch).paragraphs.map((p) => p.original)
    if (cur.join('') !== dr.paras.join('')) { console.log(`第 ${u.ch} 篇:底本自备料后变了,重备料`); pending++; continue }
    const final = { ...dr.marks }
    const dec = decide[String(u.ch)] || {}
    let missing = 0
    const keys = Object.keys(ob).sort((a, b) => a - b)
    // 人判也可改两者都没提的位置(如复核编号错位、真正有问题的是邻位)
    for (const [k, v] of Object.entries(dec)) {
      if (k in ob) continue
      if (v.length === 1 && SWAP_TO.includes(v) && Number(k) >= 1 && Number(k) <= dr.N) final[k] = v
      else { console.log(`第 ${u.ch} 篇 decide[${k}]「${v}」不合`); missing++ }
    }
    if (keys.length) md.push(`## 第 ${u.ch} 篇《${u.title}》(${keys.length} 处)\n`)
    for (const k of keys) {
      nDisp++
      md.push(`- 〔${k}〕「${dr.marks[k]}」→「${ob[k].to}」(${ob[k].why || ''})${dr.d.notes?.[k] ? ` 〔起草:${dr.d.notes[k]}〕` : ''}\n  ${ctxOf(dr.paras, dr.marks, Number(k))}${dec[k] ? `\n  判:${dec[k]}` : ''}`)
      const v = dec[k]
      if (v == null) { missing++; continue }
      if (v === '、?') { final[k] = '、'; unresolved.push({ ch: u.ch, n: Number(k), draft: dr.marks[k], review: ob[k].to, ctx: ctxOf(dr.paras, dr.marks, Number(k)) }); continue }
      if (!SWAP_TO.includes(v) || v.length !== 1) { console.log(`第 ${u.ch} 篇 decide[${k}]「${v}」不合`); missing++; continue }
      final[k] = v
    }
    nAdopt += dr.N - keys.length
    if (missing) { pending++; continue }
    out[SLUG][String(u.ch)] = renderParas(dr.paras, final)
    ok++
  }
  fs.writeFileSync(path.join(dirOf(batch), 'disputes.md'), md.join('\n') + '\n')
  writeJson(path.join(dirOf(batch), 'unresolved.json'), unresolved)
  console.log(`可收 ${ok} 篇,待定 ${pending} 篇;两者一致直接采纳 ${nAdopt} 处,分歧 ${nDisp} 处(清单 ${path.join(dirOf(batch), 'disputes.md')}),维持「、」记清单 ${unresolved.length} 处`)
  if (write) {
    // 按章号排序写回
    const sorted = {}
    for (const k of Object.keys(out[SLUG]).sort((a, b) => a - b)) sorted[k] = out[SLUG][k]
    out[SLUG] = sorted
    writeJson(LAYER, out)
    console.log(`已写 ${path.relative(ROOT, LAYER)}(共 ${Object.keys(sorted).length} 篇)——接着跑 node scripts/guwen-punct-sync.mjs --write`)
  }
}

const [cmd, a, b] = process.argv.slice(2)
if (cmd === 'prep') prep(a, b)
else if (cmd === 'prompt') prompt(a, b, process.argv[5])
else if (cmd === 'check-draft') checkDraft(a, Number(b))
else if (cmd === 'render') render(a, Number(b))
else if (cmd === 'check-review') checkReview(a, Number(b))
else if (cmd === 'collect') collect(a, process.argv.includes('--write'))
else if (cmd === 'targets') {
  const L = layer()[SLUG] || {}
  const T = targets()
  console.log(`目标 ${T.length} 篇,已入层 ${T.filter((c) => L[String(c.no)]).length} 篇`)
  console.log(T.map((c) => `${c.no}${L[String(c.no)] ? '✓' : ''}`).join(' '))
} else if (cmd) { console.error(`未知子命令 ${cmd}`); process.exit(1) }
