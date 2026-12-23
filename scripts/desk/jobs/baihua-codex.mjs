#!/usr/bin/env node
// baihua-codex:观数缺的白话(紫微斗数全书、命理探原)交给 Codex 写(owner 2026-12-16:紫微第 38 章试写两稿后拍板「让 CodeX 写起来」)。
// 写法照第 38 章第二稿(加厚版):在 gen-baihua-wf.mjs 原提示语上加四条改法(说人话 / 免责集中说 / 放回全书讲透 / 只用「」),
// 图 5–8 张,全书原文拷进 Codex 工作目录让它自己找互见材料。产物只进暂存,Claude 抽读后再装配。
//
//   node scripts/gen-baihua-wf.mjs mingli ziwei && node scripts/gen-baihua-wf.mjs mingli tanyuan   # 先生成提示语(只含缺章)
//   node scripts/desk/jobs/baihua-codex.mjs prep
//   CODEX_MODEL=gpt-6-astra CODEX_EFFORT=xhigh CODEX_TIMEOUT_MIN=45 CODEX_QUOTA_LINE=97 \
//     node scripts/desk/jobs/baihua-codex.mjs run [--concurrency 2] [--limit N] [--dry-run]
//   node scripts/desk/jobs/baihua-codex.mjs stats                  # 每章字数 / 图数 / 免责句数 / 比喻提示
//   node scripts/desk/jobs/baihua-codex.mjs collect [书] [--from N --to M]  # → result-*.json,交 assemble-baihua.mjs
//
// 账号可用模型(2026-12-15 实测):gpt-6-astra、gpt-6.1-sol;6.2-sol / 6.2-astra / 6.3-astra 服务端拒(ChatGPT 账号不开放)。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { ROOT, jobDir, rj, wj, len, runUnits, cliOpts } from './jobs-lib.mjs'

const JOB = 'baihua-codex'
const DIR = jobDir(JOB)
const BOOKS = ['ziwei', 'tanyuan', 'nanjing', 'sanming']   // 次序即跑的次序
const CORPUS = { nanjing: 'zhongyi' }
const corpusOf = (b) => CORPUS[b] || 'mingli'
const TITLE = { ziwei: '紫微斗数全书', tanyuan: '命理探原', nanjing: '难经', sanming: '三命通会' }

const pubOf = (book) => { const f = path.join(ROOT, `src/data/${corpusOf(book)}/baihua/${book}.json`); return fs.existsSync(f) ? rj(f) : {} }
function parseWf(book) {
  const s = fs.readFileSync(path.join(ROOT, `scripts/.baihua-${corpusOf(book)}-${book}-wf.js`), 'utf8')
  const grab = (k) => JSON.parse(new RegExp(`const ${k} = (.*)\\n`).exec(s)[1])
  const schemaLit = /const SCHEMA = (\{[\s\S]*?\n\})\n/.exec(s)[1].replace(/\/\/[^\n]*/g, '')
  const schema = new Function(`return ${schemaLit}`)()
  return { units: grab('UNITS'), text: grab('TEXT'), draft: grab('DRAFT'), schema }
}

function prep() {
  fs.rmSync(path.join(DIR, 'in'), { recursive: true, force: true })
  let n = 0
  for (const book of BOOKS) {
    if (!fs.existsSync(path.join(ROOT, `scripts/.baihua-${corpusOf(book)}-${book}-wf.js`))) continue
    const wf = parseWf(book)
    const have = new Set(Object.keys(pubOf(book)))
    const cls = rj(path.join(ROOT, `src/data/${corpusOf(book)}/classics/${book}.json`))
    // 全书原文 + 站内译文(瘦身版),供 Codex 自己检索互见材料
    wj(path.join(DIR, 'book', `${book}.json`), { title: cls.title, chapters: cls.chapters.map((c) => ({ no: c.no, title: c.title, paragraphs: c.paragraphs.map((p) => ({ original: p.original, translation: p.translation || '' })) })) })
    for (const u of wf.units) {
      if (have.has(String(u.no))) continue
      const name = `${book}-${String(u.no).padStart(3, '0')}`
      const draft = wf.draft[u.no].split('__CHTEXT__').join(wf.text[u.no] || '')
      wj(path.join(DIR, 'in', name + '.json'), { name, book, no: u.no, title: u.title, chars: u.chars, draft, schema: wf.schema })
      n++
    }
  }
  console.log(`→ ${n} 个单元`)
}

// 三命卷六有几十条一两句话的格局(最短 16 字),照 6000 字写只会注水:另设两档短的
const band = (c, book) => book === 'sanming' && c < 60 ? { words: '约 2200–3200 字(原文只有一两句:讲清这个格怎么成立、为什么取这个名、与邻近哪几格同类或相对即可,宁短勿注水)', min: 1700, figs: '2–3 张', minFig: 2 }
  : book === 'sanming' && c < 150 ? { words: '约 3500–5000 字(原文很短,宁短勿注水)', min: 2700, figs: '3–4 张', minFig: 3 }
  : c < 150 ? { words: '约 6000–8500 字', min: 4500, figs: '5–7 张', minFig: 4 }
  : c < 1500 ? { words: '约 8000–11000 字', min: 6000, figs: '6–8 张', minFig: 5 }
  : { words: '约 9000–12000 字(长章:分几段,每段挑关键句深读,次要句并讲带过,不必逐句翻全篇)', min: 6500, figs: '6–8 张', minFig: 5 }

// 第 38 章第二稿用过的四段语气样本(Claude 写的《问陀罗》,已上线)
const STYLE = `> 玩过角色扮演游戏的人都见过角色卡。最上面一栏是基础属性：「力量高，防御低，行动迟缓」；下面一栏写着「与某某同队时触发某效果」；再往下是「在山地加成，在水域减益」；最后还有一行小字：「职业为战士时额外加成，职业为法师时持续掉血」。同一个角色，放进不同队伍、不同地图、配上不同职业，打法和结局就全不一样。没有哪个老玩家会因为卡上写着「防御低」就断定这个角色没用，因为大家都知道，卡上的每一行都是带条件的。

> 细看会发现，这四句彼此打架：又刚又猛，却又暗地里常流泪；又威猛，做事却又进退不定。照现代人的直觉，一个人要么硬，要么软，怎么能硬软同时出现？可书的脑回路恰恰在这里。它写的不是一种单纯的「凶」，而是一种拧巴的质地：外面硬，里头拧；力气不小，却总有什么东西拽着，冲不出去，也收不回来。

> 「横」是「横财」「横祸」的那个横，意思是不按常理、突然而来。前一句讲性情，这一句讲轨迹。书里的推理是一条直线：性子刚，敢冲，所以能「横成」；做事进退不定，守不住，所以又「横破」；起落都快，人就落不了地，于是「飘荡不定」。`

const DOMAIN = {
  nanjing: '难经这一层要讲透:这一难问的是什么、答案怎样推出来(脉、藏府、经络、荣卫、五输、补泻哪一层),与《素问》《灵枢》相关说法的同异(他书只可概述,不要编造他书原句),在八十一难的分组里居什么位置、与前后哪几难相接。守「研习不诊疗」:只讲古人的说理与医学史,不述疗效、不教诊脉用针、不作养生建议。',
  sanming: '三命这一层要讲透:本篇的术语 / 格局 / 神煞在八字体系里属哪一层(干支五行、纳音、十神、格局、神煞、古法禄命),万民英引了哪些前人歌诀与说法、怎样取舍,书里自举的例造怎样印证(只照书里说的讲,不替例主下断语),与本书别篇相同或相对的格。底本有异体与误字,释义以站内译文为准。',
  ziwei: '斗数这一层要讲透:星曜在体系里的归类(北斗 / 南斗、主星 / 助星 / 煞星)、与谁成对、被谁制化、庙旺与会照怎样改写本章的断语;赋论里的格局名若本书没有,只能说「后世常称」。',
  tanyuan: '子平这一层要讲透:本篇讲的术语在八字体系里的位置(干支五行、十神、格局、用神、神煞、纳音等哪一层),袁树珊引了谁、按语怎样取舍前人,与本书别篇及《渊海子平》《三命通会》《子平真诠》《滴天髓》的异同(他书只可概述,不要编造他书原句)。',
}

const BASICS = {
  nanjing: '寸口脉与寸关尺、三焦命门之争、《难经》旧题秦越人与问答体例、五行配五藏的基础表、与《内经》的关系——',
  sanming: '万民英其人与本书的汇辑体例、四库本的来历、干支五行与纳音入门、十神总表、古法以年为主与子平以日为主之别——',
  ziwei: '三方四正(本宫 + 两三合宫 + 对宫)、十二宫是什么、庙旺利陷是什么、斗数与子平八字的区别、南斗 / 北斗与主星 / 助星 / 煞星的分类、旧题陈抟实为明清间成书——',
  tanyuan: '袁树珊其人与本书的汇辑体例、1937 订正本、干支五行与生克的入门、十神的总表、子平与斗数之别——',
}
function siblings(inp) {
  const rows = []
  const add = (no, d) => d?.subtitle && no !== inp.no && rows.push(`- 第 ${no} 篇:${d.subtitle}`)
  const pub = pubOf(inp.book)
  for (const [no, d] of Object.entries(pub)) add(Number(no), d)
  const od = path.join(DIR, 'out')
  if (fs.existsSync(od)) for (const f of fs.readdirSync(od).filter((x) => x.startsWith(inp.book + '-'))) { const o = rj(path.join(od, f)); if (!pub[String(o.no)]) add(o.no, o.data) }
  return rows.sort((a, b) => Number(/第 (\d+)/.exec(a)[1]) - Number(/第 (\d+)/.exec(b)[1])).join('\n')
}

const instruction = (u) => {
  const inp = rj(path.join(DIR, 'in', u.name + '.json'))
  const b = band(inp.chars, inp.book)
  const bookTitle = TITLE[inp.book]
  let p = inp.draft
  p = p.replace(/配图\(每章 2–4 张,/, `配图(**本篇为加厚版:${b.figs}**,`)
  p = p.replace(/篇幅:[^\n]*/, `篇幅:**加厚版,${b.words}**。`)
  p = p.replace(/存到你的 scratchpad 目录下\(文件名带上「[^」]*」以免与别的代理撞车\)/, '存到当前工作目录的 result.json(命令里写它的绝对路径)')
  p = p.replace(/\*\*存文件只是为了自查[\s\S]*$/, '').replace(/\n只返回结构化结果。\s*$/, '')
  return `${p}

━━━━━━━━━━━━━━━━━━━━
【加厚版写法——同组已上线的一篇试写稿被人工审读挑出四个毛病,本篇一开始就避开】

一 · 要「白话」,别写成研究笔记。不要「观念结构」「形象资源」「文本内部的技术尺度」这类论文腔。每个抽象处落一个具体比喻或生活场景(各管一处,别一个比喻贯到底,也别堆砌);多写「书的脑回路是这样的:……所以……于是……」式的推理链;句子短,少用「其」「之」「此」与长定语。下面是本站已上线同类篇的几段,**学语气与讲法,不抄内容**:

${STYLE}

二 · 免责话、防御句集中说一次,正文别「护着自己写」。红线照守,但开头立骨架处用一个 callout(tone 取 mute 或 warn)交代「本站照录原书、不背书、不教排盘论命」,落地处再收一次,其余段落正常讲书。对女命、僧道、贵贱等旧时偏见的批判保留,讲一次讲透即可。
同组上一篇自动稿的毛病是满篇防御句:「不能」18 处、「并不」10 处,而本站同类好稿全篇只有 2–5 处。下面这类句子**一句都不要写**:
  ✗「不能据此把这些话都坐实为陈抟亲授。」  ✗「这里并没有细说……因而也不必替它编出一段性格成长史。」
  ✗「不过,比方到这一步就该停:……」  ✗「把接不上的地方留在眼前。」  ✗「相邻篇章能补充词义,也要各守自己的说话范围。」
  ✗「不能径直换成现代医学上的疾病名」「并不是把人说成别的物种」(读者本来就不会这么想,不必预先辩解)
要讲分歧就正面讲「这里有两种读法:一是……二是……,原文没交代哪种对」,一处说清,不要每段都退半步。
**硬指标:正文(quote 与 figure 以外)里「不能 / 不宜 / 不该 / 不必 / 并不 / 并非 / 不等于 / 不代表 / 不意味 / 不证明」合计 ≤ 10 处;交稿前自己数一遍**(例:\`node -e 'const t=JSON.stringify(require("./result.json").blocks.filter(b=>b.type!=="quote"&&b.type!=="figure"));console.log((t.match(/不能|不宜|不该|不必|并不|并非|不等于|不代表|不意味|不证明/g)||[]).length)'\`),超了就把句子改成正面陈述。
比喻要真用起来:全篇至少 5 处具体比喻或生活场景(「像……」「好比……」「打个比方」),每个比喻展开两三句讲到位,别一提就收。

三 · 放回全书讲透。${DOMAIN[inp.book]}当前目录的 book.json 是《${bookTitle}》全书原文与站内译文(chapters[].no / title / paragraphs[].original / translation),**自己检索**与本章相关的别篇(同一星曜 / 术语 / 格局 / 人物),挑 6–15 句原话作互见材料。引别篇时:只能在 p 段里用「」行内引述并注明篇名(如「本书《某某》说……」),**不标段号**;quote 块只引本章原文;「站内第 N 段」只指本章。书里没有的具体规则(庙旺宫位、安星细节、格局成立条件)不要自己补,宁可多用书里的原话。

四 · 引号一律用直角「」,引号里再套用『』,全文不出现 “ ” ‘ ’。

五 · 别和同书别章撞车。读者会一章接一章往下读,同一套开场、同一张基础图连看几十遍就成了套路。
${BASICS[inp.book]}这些基础前面各章已经讲过:正文一两句带过即可(可说「本书前面几篇已讲过」),**不要再为它们画图、不要再单开一节讲**。
每张图都要画**本章独有**的东西(本章的条目、句式、星曜 / 宫位 / 人物、本章自己的分组与对照)——把章名换掉还成立的图不算数。
开头的共情场景与全篇框架也要换新:下面是本书已写好各章的副题,**别再用相近的立意与比喻**(尤其「转弯」「截图」「名片」「角色卡」这几个已经用滥了):
${siblings(inp)}

另外:图要「能直观看到的东西」——${b.figs},类型散开(关系图、对照表、流程 / 条件分支、分组表、时间或次序示意等,金句卡必出 1 张),每张有实际信息量;SVG 文字不重叠不出框,连线别被方框盖住,颜色只用 CSS 变量。refs 与正文里不要出现任何写作过程的说法(「题供」「quote 块」「本稿」「提示」「book.json」之类),读者只看得到文章。
━━━━━━━━━━━━━━━━━━━━

交付方式:完整文章(与下面 schema 同形的一个 JSON 对象 {title, subtitle, centralIdea, blocks})写入当前工作目录的 result.json,用上面的自查命令跑到「✓ 硬项全过」为止;只读当前目录与自查命令,不要改仓库里任何文件。最后一条消息只回一句「已写入」。

schema:
${JSON.stringify(inp.schema)}`
}

const JARGON = /题供|quote ?块|本稿|第[一二]稿|提示语|book\.json|result\.json|schema/
const CURLY = /[“”‘’]/
const NEG = /不能|不宜|不该|不必|并不|并非|不等于|不代表|不意味|不证明/g
const textOf = (d) => JSON.stringify(d.blocks.filter((x) => x.type !== 'figure').map((x) => [x.text, x.items, x.original, x.translation, x.caption, x.steps]))

function validate(u, r) {
  const inp = rj(path.join(DIR, 'in', u.name + '.json'))
  if (!r || !Array.isArray(r.blocks) || !r.title) return { ok: false, why: '缺 title / blocks' }
  const tmp = path.join(DIR, 'tmp', u.name + '.json')
  wj(tmp, r)
  let out = ''
  try { out = execFileSync('node', ['scripts/check-baihua-draft.mjs', corpusOf(inp.book), inp.book, String(inp.no), tmp], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) { out = String(e.stdout || '') + String(e.stderr || '') }
  if (!/✓ 硬项全过/.test(out)) return { ok: false, why: '自查未过:' + out.trim().split('\n').slice(-3).join(' / ').slice(0, 300) }
  const words = Number(/正文约 (\d+) 字/.exec(out)?.[1] || 0), figs = Number(/(\d+) 图/.exec(out)?.[1] || 0), wid = Number(/(\d+) 件/.exec(out)?.[1] || 0)
  const all = JSON.stringify(r)
  if (CURLY.test(all)) return { ok: false, why: '有弯引号' }
  const jg = JARGON.exec(textOf(r)); if (jg) return { ok: false, why: `漏出写作过程用语「${jg[0]}」` }
  const b = band(inp.chars, inp.book)
  if (words < b.min) return { ok: false, why: `正文 ${words} 字,不足 ${b.min}` }
  if (figs + wid < b.minFig) return { ok: false, why: `图 ${figs}+件 ${wid},不足 ${b.minFig}` }
  if (r.featured || r.hero) { delete r.featured; delete r.hero }
  const body = JSON.stringify(r.blocks.filter((x) => x.type !== 'figure' && x.type !== 'quote'))
  const neg = (body.match(NEG) || []).length
  if (neg > 14) return { ok: false, why: `防御句 ${neg} 处(限 10,宽容到 14)` }
  return { ok: true, out: { book: inp.book, no: inp.no, words, figs, widgets: wid, neg, data: r } }
}

function units() {
  const d = path.join(DIR, 'in')
  if (!fs.existsSync(d)) return []
  const order = (f) => BOOKS.indexOf(f.split('-')[0]) * 1000 + Number(f.split('-')[1].slice(0, 3))
  return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort((a, b) => order(a) - order(b)).map((f) => ({ name: f.slice(0, -5) }))
}

function stats() {
  const d = path.join(DIR, 'out')
  const rows = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort() : []
  for (const f of rows) {
    const o = rj(path.join(d, f))
    console.log(`${o.unit.padEnd(12)} ${String(o.words).padStart(6)} 字 · ${o.figs} 图 ${o.widgets} 件 · 免责 ${o.neg} · ${o.tokens} token · ${o.sec}s${o.assembled ? ' · 已装' : ''}`)
  }
  console.log(`共 ${rows.length} 章`)
}

function collect(argv) {
  const book = argv.find((a) => BOOKS.includes(a))
  const num = (k) => { const i = argv.indexOf(k); return i >= 0 ? Number(argv[i + 1]) : null }
  const from = num('--from'), to = num('--to')
  const d = path.join(DIR, 'out')
  const pick = fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => rj(path.join(d, f)))
    .filter((o) => !o.assembled && (!book || o.book === book) && (from == null || o.no >= from) && (to == null || o.no <= to))
  const res = pick.map((o) => ({ corpus: corpusOf(o.book), book: o.book, no: o.no, featured: false, data: o.data }))
  const f = path.join(DIR, `result-${book || 'all'}-${pick.map((o) => o.no).join('_').slice(0, 60)}.json`)
  wj(f, res)
  console.log(`→ ${res.length} 章 → ${path.relative(ROOT, f)}\n装:node scripts/assemble-baihua.mjs ${path.relative(ROOT, f)} && node scripts/desk/jobs/baihua-codex.mjs mark ${path.relative(ROOT, f)}`)
}
function mark(f) { // 装配后把这些章在 out 里标为已装,collect 不再取
  for (const r of rj(path.resolve(ROOT, f))) {
    const p = path.join(DIR, 'out', `${r.book}-${String(r.no).padStart(3, '0')}.json`)
    const o = rj(p); o.assembled = true; wj(p, o)
  }
}


// ── Opus 版(owner 2026-12-16:「用 Opus 把剩下的白话都写掉」,Claude 周额度 60% 为线)──
// 同一份提示语,改成写到固定工作目录;一个 Claude 代理一章,读 prompt.md 照做、写 result.json、自查;
// opus-check 用同一套 validate 收进 out/(格式与 Codex 产物一致,collect / mark 照用)。
const OPUS = path.join(ROOT, 'scripts/.desk-jobs/baihua-opus')
function opusPrep() {
  const done = new Set(fs.existsSync(path.join(DIR, 'out')) ? fs.readdirSync(path.join(DIR, 'out')).map((f) => f.slice(0, -5)) : [])
  const names = []
  for (const u of units()) {
    if (done.has(u.name)) continue
    const wd = path.join(OPUS, u.name)
    fs.mkdirSync(wd, { recursive: true })
    fs.copyFileSync(path.join(DIR, 'book', u.name.split('-')[0] + '.json'), path.join(wd, 'book.json'))
    let p = instruction(u)
      .replace('只读当前目录与自查命令,不要改仓库里任何文件。', `只写 ${wd}/result.json 这一个文件,仓库里别的文件一概不改。`)
      .split('require("./result.json")').join(`require("${wd}/result.json")`)
      .split('当前工作目录的 result.json').join(`${wd}/result.json`)
      .split('当前目录的 book.json').join(`${wd}/book.json`)
      .split('当前工作目录').join(wd)
    fs.writeFileSync(path.join(wd, 'prompt.md'), p)
    names.push(u.name)
  }
  wj(path.join(OPUS, 'names.json'), names)
  console.log(`→ ${names.length} 章:${names.join(' ')}`)
}
function opusCheck() {
  if (!fs.existsSync(OPUS)) return
  let ok = 0
  for (const name of fs.readdirSync(OPUS).filter((x) => /^\w+-\d{3}$/.test(x)).sort()) {
    const outp = path.join(DIR, 'out', name + '.json')
    if (fs.existsSync(outp)) continue
    const rp = path.join(OPUS, name, 'result.json')
    if (!fs.existsSync(rp)) continue
    let r; try { r = rj(rp) } catch (e) { console.log(`✗ ${name} result.json 解析失败`); continue }
    const v = validate({ name }, r)
    if (!v.ok) { console.log(`✗ ${name} ${v.why}`); continue }
    wj(outp, { unit: name, ...v.out, tokens: 0, sec: 0, by: 'opus' })
    ok++; console.log(`✓ ${name} ${v.out.words} 字 · ${v.out.figs} 图 · 免责 ${v.out.neg}`)
  }
  console.log(`收进 ${ok} 章`)
}

const o = cliOpts()
const argv = process.argv.slice(2)
if (o.cmd === 'prep') prep()
else if (o.cmd === 'stats') stats()
else if (o.cmd === 'collect') collect(argv)
else if (o.cmd === 'mark') mark(argv[1])
else if (o.cmd === 'opus-prep') opusPrep()
else if (o.cmd === 'opus-check') opusCheck()
else {
  const us = units()
  if (!us.length) { console.log('还没 prep'); process.exit(o.dryRun ? 1 : 0) }
  const rc = await runUnits({
    job: JOB, units: us, instruction, conc: o.conc, dryRun: o.dryRun, limit: o.limit, validate,
    files: (u) => { const b = u.name.split('-')[0]; return [[path.join(DIR, 'book', b + '.json'), 'book.json']] },
    chars: (u) => rj(path.join(DIR, 'in', u.name + '.json')).chars * 40,
    outChars: (u) => 12000,
  })
  process.exit(rc)
}
