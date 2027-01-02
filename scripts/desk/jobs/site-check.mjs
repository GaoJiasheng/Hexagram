#!/usr/bin/env node
// site-check:全站典籍译文 / 锚注 / 延伸的独立核查(Codex 只出改法提案,不碰真源)。2026-12-23 owner 放行,做法承命理探原那本(tanyuan-check)。
//
//   node scripts/desk/jobs/site-check.mjs prep [组/书 …]      # 不带参数 = 全站(命理探原已核过,跳过)→ in/<组>~<书>~NNN.json
//   CODEX_MODEL=gpt-6.2-sol CODEX_EFFORT=high node scripts/desk/jobs/site-check.mjs run --concurrency 10 [--limit N] [--dry-run]
//   node scripts/desk/jobs/site-check.mjs report              # → report/<组>~<书>.json + summary.md
//
// 单元按书内顺序切,一单元原文 ≤ MAX_CHARS;长章按段拆成几单元(延伸只跟最后一单元)。段号始终是章内段号(从 0 起)。
// 周易 64 卦是另一种结构(hexagrams.json),在这里摊成段:slug=hexagrams,ch=卦序,part 记字段(judgment/tuan/daxiang/lines.N/…)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ROOT, jobDir, rj, wj, len, runUnits, cliOpts } from './jobs-lib.mjs'

// 第二轮起用 SITE_JOB=site-check-2 另开一套 in / out,不盖上一轮
const JOB = process.env.SITE_JOB || 'site-check'
const DIR = jobDir(JOB)
const MAX_CHARS = 2600
const ROUND2 = JOB !== 'site-check'
const SKIP = new Set(ROUND2 ? [] : ['mingli/tanyuan'])
// 先核读者最多、错了最伤的;命理大书殿后
const ORDER = ['yijing', 'ru', 'dao', 'fo', 'xin', 'guwen', 'tangshi', 'songci', 'yuanqu', 'fa', 'mo', 'bing', 'zong', 'moulue', 'zhongyi', 'meng', 'shi', 'mingli']
const NAME = { yijing: '易经', ru: '儒家', dao: '道家道教', fo: '佛教', xin: '阳明心学', guwen: '古文', tangshi: '唐诗', songci: '宋词', yuanqu: '元曲', fa: '法家', mo: '墨家', bing: '兵家', zong: '纵横家', moulue: '谋略处世', zhongyi: '中医', mingli: '命理', meng: '蒙学', shi: '史部' }
const TERMS = {
  yijing: '卦爻辞、象数、爻位(当位、应、比、乘承)、十翼用语', ru: '名物、礼制、人名字号、朱注通行义', dao: '道家与丹道用语(丹道隐语按字面直译,不演工法)', fo: '佛教名相、梵汉音译、公案偈颂', xin: '良知、格物等心学术语,弟子名号',
  guwen: '官制、地名、典故、通假、活用', tangshi: '典故、地名、诗题人物', songci: '词牌、典故、本事', yuanqu: '曲牌、方言俗语', fa: '法术势、名辩', mo: '墨经名辩、守城器械', bing: '兵制、阵法、战例', zong: '战国人名、国名、年代', moulue: '史实、人名、典故',
  zhongyi: '脉证、经络、病名、方名', mingli: '十神、六亲、格局、神煞、生克、十二长生、纳音、星名',
  meng: '典故出处、人名、姓氏、称谓、名物',
  shi: '官制、爵位、地名今地、人名字号、年月与在位世系、兵制、称谓、古今异义与通假',
}
const RED = {
  yijing: '只讲经传怎么说;我方文字不下吉凶断语、不作算命口吻。', ru: '守思想史视角,不作鸡汤、成功学。', dao: '研习不宣化:不下福报、成仙断语,不演工法。', fo: '研习不宣化:不下果报断语、不劝皈信。', xin: '守思想史视角,不作鸡汤、成功学。',
  guwen: '不作励志格言,不作现代政治影射。', fa: '不作现代政治影射,不作权术教程。', mo: '不作现代政治影射。', bing: '不作兵法实操教程。', zong: '不作权术教程。', moulue: '不作权术教程;托名伪书须点明托名,不为它张目。',
  zhongyi: '研习不诊疗:原文照译,锚注与延伸不述功效用量、不下疗效断语。', mingli: '研习不断命:原典断语照译;锚注与延伸不替人下断语、不教人套用。',
  meng: '教育史与文献视角,不作鸡汤、不劝人照做;旧观念注明其时代,不美化。',
  shi: '史学与文献视角:只讲史记怎么写、与他书异同;不作现代政治影射、不作权术或成功学发挥;原文讹误处不替史公改。',
}
const src = (...p) => path.join(ROOT, 'src/data', ...p)

/** 卦注按 tuan / daxiang / xiaoxiang.<爻位 1–6 或 use> / wenyan.<序> 存;part 是本脚本摊段时的字段名。audit 也用它找落点。 */
export function hexNotes(z, part = '') {
  if (!z) return null
  const p = part.split('.')
  if (part === 'tuan' || part === 'daxiang') return z[part]
  if (p[0] === 'lines' && p[2] === 'xiaoxiang') return z.xiaoxiang?.[String(+p[1] + 1)]
  if (part === 'extra.use.xiaoxiang') return z.xiaoxiang?.use
  if (p[0] === 'extra' && p[1] === 'wenyan' && p.length === 3) return z.wenyan?.[p[2]]
  return null
}
function shiliBook() {
  const a = rj(src('yijing/shili.json'))
  return { title: '春秋筮例(《左传》《国语》)', chapters: a.map((x) => ({ no: x.id, title: `${x.title}(${x.source})`, paragraphs: x.paragraphs })), zs: {}, yy: {} }
}
function hexBook() {
  const h = rj(src('yijing/hexagrams.json')); const zs = {}
  const chapters = (h.hexagrams || h).map((x) => {
    const ps = []
    const add = (part, o) => { if (o?.original) ps.push({ original: o.original, translation: o.translation || '', part }) }
    const walk = (part, v) => { if (!v || typeof v !== 'object') return; if (typeof v.original === 'string') { add(part, v); for (const [k, w] of Object.entries(v)) if (w && typeof w === 'object') walk(`${part}.${k}`, w); return } for (const [k, w] of Array.isArray(v) ? v.entries() : Object.entries(v)) walk(`${part}.${k}`, w) }
    for (const k of ['judgment', 'tuan', 'daxiang', 'lines', 'extra']) walk(k, x[k])
    return { no: x.id, title: x.fullName || x.name, paragraphs: ps }
  })
  const hz = rj(src('yijing/zhushi-anchored/hexagrams.json'))
  for (const ch of chapters) { zs[String(ch.no)] = {}; ch.paragraphs.forEach((p, i) => { const n = hexNotes(hz[String(ch.no)], p.part); if (n) zs[String(ch.no)][String(i)] = n }) }
  return { title: '周易(64 卦经文与彖象文言)', chapters, zs, yy: {} }
}
function loadBook(c, slug) {
  if (slug === 'hexagrams') return hexBook()
  if (slug === 'shili') return shiliBook()
  const b = rj(src(c, 'classics', slug + '.json'))
  const zf = src(c, 'zhushi-anchored', slug + '.json'), yf = src(c, 'yanyi.json')
  const tf = src(c, 'texts.json'); const t = fs.existsSync(tf) ? rj(tf) : []; const list = Array.isArray(t) ? t : t.texts || Object.values(t)
  return { title: list.find((x) => x?.slug === slug)?.title || b.title || slug, chapters: b.chapters, zs: fs.existsSync(zf) ? rj(zf) : {}, yy: fs.existsSync(yf) ? rj(yf)[slug] || {} : {} }
}
function allBooks() {
  const out = []
  for (const c of ORDER) {
    if (c === 'yijing') { out.push([c, 'hexagrams']); if (ROUND2) out.push([c, 'shili']) }
    let slugs = fs.readdirSync(src(c, 'classics')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
    if (c === 'mingli') slugs = slugs.sort((a, b) => (a === 'sanming') - (b === 'sanming'))
    for (const s of slugs) if (!SKIP.has(`${c}/${s}`)) out.push([c, s])
  }
  return out
}

function prep(args) {
  const want = args.length ? args.map((a) => a.split('/')) : allBooks()
  let total = 0, chars = 0, bi = 0
  const order = []
  for (const [c, slug] of want) {
    const b = loadBook(c, slug)
    const units = []
    let cur = [], size = 0
    const flush = () => { if (cur.length) units.push(cur); cur = []; size = 0 }
    for (const ch of b.chapters) {
      const no = ch.no, notes = b.zs[String(no)] || {}, yy = b.yy[String(no)] || []
      let part = null
      const begin = () => { part = { ch: no, title: ch.title || '', paragraphs: [], yanyi: [] }; cur.push(part) }
      const whole = ch.paragraphs.reduce((s, p) => s + len(p.original), 0)
      if (size && size + whole > MAX_CHARS) flush()
      begin()
      ch.paragraphs.forEach((p, i) => {
        const n = len(p.original)
        if (size && size + n > MAX_CHARS) { if (!part.paragraphs.length) cur.pop(); flush(); begin() }
        part.paragraphs.push({ seg: i, ...(p.part ? { part: p.part } : {}), original: p.original, translation: p.translation || '', notes: (Array.isArray(notes) ? [] : notes[String(i)] || []).map((x) => ({ term: x.term, ...(x.reading ? { reading: x.reading } : {}), note: x.note })) })
        size += n
      })
      part.yanyi = Array.isArray(yy) ? yy.filter((s) => typeof s === 'string') : []
    }
    flush()
    units.forEach((chs, i) => {
      const name = `${c}~${slug}~${String(i + 1).padStart(3, '0')}`
      wj(path.join(DIR, 'in', name + '.json'), { unit: name, corpus: c, slug, book: b.title, chapters: chs })
      order.push(name); total++; chars += chs.reduce((s, x) => s + x.paragraphs.reduce((a, p) => a + len(p.original), 0), 0)
    })
    bi++
  }
  if (!args.length) wj(path.join(DIR, 'order.json'), order)
  console.log(`→ ${bi} 本 ${total} 单元 · 原文 ${(chars / 1e4).toFixed(1)} 万字(含标点)`)
}

const inOf = (u) => rj(path.join(DIR, 'in', u.name + '.json'))
const instruction = (u) => {
  const inp = inOf(u), chs = inp.chapters.map((c) => c.ch), c = inp.corpus
  return `你是${NAME[c]}典籍的审校。当前目录的 input.json 是《${inp.book}》一部分的站内研读材料。每章给了:ch 章号、title、paragraphs(seg 段号从 0 起,长章可能只给其中一截;original 原文、translation 白话译文、notes 锚注〔term 是原文里的词、reading 读音、note 释义 ≤40 字〕)、yanyi(本章延伸短文,数组一项一段,可能为空)。这些是另一个模型写的,请你独立核一遍,**只出改法提案,不改任何别的文件**。

要找的错(按轻重):
1. 译错:漏译 / 多译、字义理解错、主语或指代弄反、断句理解错、术语译错(${TERMS[c]}),数字、人名、地名抄错;一段的译文译的其实是邻段(错位)。
2. 锚注错:释义不对、读音错(注意声调与破读)、出典错(书名、篇名、人名字号、朝代)。
3. 延伸里的事实错:人物生卒、书的作者与年代、把甲书的话安到乙书、引文与原文对不上;或违反红线。
不要提:文风偏好、可译可不译的同义替换、标点小异;历来有几家说法而译文取了其中站得住的一家(不算错);原文本身的讹误与异文(原文以站内底本为准,不改);translation 为空的段(标题、图表行、曲牌、命例干支行本来就不译)。
${ROUND2 ? `这是第二轮:上一轮已由另一个模型核过并改了八千来处,剩下的多是不容易看出来的。请放慢,每一段先自己把原文读通、在心里译一遍,再去对现有译文与注,不要顺着现译往下滑。尤其留意:
- 意思说反(胜负、褒贬、否定词、比较的方向、谁对谁)、主语换人、省略的主语补错;
- 使动 / 意动 / 被动、通假、古今异义按今义译;虚词(其、焉、诸、且、虽、苟、庸、讵)误解;
- 数目、次序、方位、干支、官名、地名、人名与原文不符;并列几项漏一项或次序串了;
- 译文里多出原文没有的判断或因果;译文与同段锚注互相矛盾(改错的那一边);
- 锚注:term 在这一段里不是这个意思;把人名、书名、年代张冠李戴;读音的声调。
每条提案写完,回头对着原文再驳自己一次,驳不倒才留下。
` : ''}宁缺毋滥:只有能说清「原文哪个字、为什么现在这样是错的」才提。
红线:${RED[c] || '守文献研习视角。'}

结果写到当前目录的 result.json(合法 JSON,简体中文,中文标点全角,引号用「」『』):
{"checked":[章号…],"issues":[{"ch":章号,"seg":段号(yanyi 时写延伸的段序,从 0 起),"layer":"translation|note|yanyi","term":"layer=note 时那条注的 term,其余写空串","verdict":"change|doubt","from":"要换掉的那一小段——必须是该层文字的精确子串且只出现一次,尽量短(读音错时写 reading 的原文)","to":"换上的文字(doubt 时可空)","why":"依据 ≤120 字,说清原文哪个字、哪种读法;用到外部依据(他书、旧注、史实)时注明「(外部依据)」","sure":"high|mid|low"}]}
- checked 列出你核过的全部章号:${chs.join('、')}。整个单元都没问题就交 "issues":[]。
- change 只动有错的字句,其余一字不改;to 与上下文接得上、风格同原译(平实直译)。拿不准就判 doubt。
通则:只读当前目录、只写 result.json;不联网;最后只说一句核了几章、提了几处。`
}

const HALF = /[,;:?!]/
function validate(u, r) {
  const inp = inOf(u)
  if (!r || !Array.isArray(r.issues) || !Array.isArray(r.checked)) return { ok: false, why: '缺 checked / issues' }
  const chs = inp.chapters.map((c) => c.ch)
  const miss = chs.filter((c) => !r.checked.map(String).includes(String(c)))
  if (miss.length) return { ok: false, why: `checked 缺章 ${miss.join(' ')}` }
  const out = []
  for (const x of r.issues) {
    const c = inp.chapters.find((y) => String(y.ch) === String(x?.ch))
    const p = c?.paragraphs.find((q) => q.seg === x.seg)
    const note = p?.notes.find((n) => n.term === x.term && (!x.from || (n.note || '').includes(x.from) || (n.reading || '').includes(x.from)))
    let field = x.layer
    let text = x.layer === 'translation' ? p?.translation : x.layer === 'yanyi' ? c?.yanyi[x.seg] : note?.note
    if (x.layer === 'note' && note && x.from && !note.note.includes(x.from) && note.reading?.includes(x.from)) { text = note.reading; field = 'reading' }
    const rec = { ch: c ? c.ch : x?.ch, seg: x.seg, ...(p?.part ? { part: p.part } : {}), layer: x.layer, field, term: x.term || '', verdict: x.verdict === 'change' ? 'change' : 'doubt', from: x.from || '', to: x.to || '', why: x.why || '', sure: x.sure || '', original: x.layer === 'yanyi' ? '' : p?.original || '' }
    if (typeof text !== 'string') { rec.verdict = 'doubt'; rec.why = '[落点对不上] ' + rec.why; out.push(rec); continue }
    rec.current = text
    if (rec.verdict === 'change') {
      const n = x.from ? text.split(x.from).length - 1 : 0
      const why = n !== 1 ? `[from 出现 ${n} 次]` : typeof x.to !== 'string' || x.to === x.from ? '[to 空或未变]' : HALF.test(x.to) || /[“”‘’]/.test(x.to) ? '[to 有半角标点或弯引号]' : ''
      if (why) { rec.verdict = 'doubt'; rec.why = why + ' ' + rec.why } else rec.after = text.replace(x.from, () => x.to)
    }
    out.push(rec)
  }
  return { ok: true, out: { corpus: inp.corpus, slug: inp.slug, chapters: chs, issues: out } }
}

function units() {
  const f = path.join(DIR, 'order.json')
  return fs.existsSync(f) ? rj(f).map((name) => ({ name })) : []
}
function report() {
  const by = {}
  for (const u of units()) {
    const f = path.join(DIR, 'out', u.name + '.json'); const [c, s] = u.name.split('~'); const k = `${c}~${s}`
    const b = (by[k] ||= { units: 0, done: 0, issues: [] }); b.units++
    if (!fs.existsSync(f)) continue
    b.done++; for (const x of rj(f).issues) b.issues.push({ id: `${u.name}#${b.issues.length}`, unit: u.name, ...x })
  }
  const L = ['| 书 | 单元 | 改 | 存疑 |', '|---|---|---|---|']; let ch = 0, db = 0, dn = 0, all = 0
  for (const [k, b] of Object.entries(by)) {
    const a = b.issues.filter((x) => x.verdict === 'change').length, d = b.issues.length - a
    ch += a; db += d; dn += b.done; all += b.units
    if (b.done) wj(path.join(DIR, 'report', k + '.json'), b.issues)
    L.push(`| ${k} | ${b.done}/${b.units} | ${a} | ${d} |`)
  }
  fs.writeFileSync(path.join(DIR, 'summary.md'), L.join('\n') + '\n')
  console.log(`report:${dn}/${all} 单元 · 改 ${ch} · 存疑 ${db} → ${path.relative(ROOT, path.join(DIR, 'summary.md'))}`)
}

// ── Claude 接手(Codex 到额度线后):题目与 validate 同一套,只接 out/ 里还没有的单元 ──
//   claude-prep [N]   给每个未核单元备 .desk-jobs/site-check-claude/<单元>/{input.json,prompt.md},并生成 scripts/.site-check-claude-wf.js
//   claude-check 名   代理自查:只核不收;不带名 = 把合格的全部收进 out/
const CL = path.join(ROOT, `scripts/.desk-jobs/${JOB}-claude`)
const outF = (name) => path.join(DIR, 'out', name + '.json')
function claudePrep(limit) {
  const names = units().map((u) => u.name).filter((n) => !fs.existsSync(outF(n))).slice(0, limit || undefined)
  for (const n of names) {
    const wd = path.join(CL, n)
    fs.mkdirSync(wd, { recursive: true })
    fs.copyFileSync(path.join(DIR, 'in', n + '.json'), path.join(wd, 'input.json'))
    // 盲译用:只有原文。先自己译一遍再看现译,否则只会顺着现译点头(2027-01-02 放回旧错量过:直接核 5/17,盲译 8/17 且多提 29 处真错)
    wj(path.join(wd, 'yuanwen.json'), inOf({ name: n }).chapters.map((c) => ({ ch: c.ch, title: c.title, paragraphs: c.paragraphs.map((q) => ({ seg: q.seg, original: q.original })) })))
    const p = instruction({ name: n })
      .split('当前目录的 input.json').join(`${wd}/input.json`)
      .split('当前目录的 result.json').join(`${wd}/result.json`)
      .replace('只读当前目录、只写 result.json;不联网', `只读 ${wd}/input.json、只写 ${wd}/result.json,仓库里别的文件不看也不改;不联网`)
    if (p.includes('当前目录的')) throw new Error('prompt 里还有「当前目录」没换掉')
    fs.writeFileSync(path.join(wd, 'prompt.md'), `${p}\n写完后自查:cd ${ROOT} && SITE_JOB=${JOB} node scripts/desk/jobs/site-check.mjs claude-check '${n}'\n报「✗」或有「[from 出现…]」「[落点对不上]」一类记号的,改对再查一遍。\n`)
  }
  fs.writeFileSync(path.join(ROOT, 'scripts/.site-check-claude-wf.js'), `export const meta = { name: 'site-check-claude', description: '全站译注独立核查:接 Codex 没核完的 ${names.length} 个单元,一单元一个代理,只出提案', phases: [{ title: '核' }] }
const DIR = ${JSON.stringify(CL)}
const NAMES = ${JSON.stringify(names)}
const S = { type: 'object', properties: { ok: { type: 'boolean' }, note: { type: 'string' } }, required: ['ok', 'note'] }
phase('核')
const r = await parallel(NAMES.map((n) => () => agent(\`读 \${DIR}/\${n}/prompt.md,照它逐段核完这一单元,提案写到 \${DIR}/\${n}/result.json(已有合格的就只跑自查),再用里面的自查命令跑到没有 ✗。只写这一个文件。最后按 schema 交回:ok = 自查是否通过,note = 要主会话知道的事(没有就空串)。\`, { label: n, phase: '核', schema: S, model: 'opus' }).then((x) => x && { n, ...x })))
return { done: r.filter((x) => x && x.ok).length, of: NAMES.length, bad: NAMES.filter((n, i) => !(r[i] && r[i].ok)), notes: r.filter((x) => x && x.note).map((x) => x.n + ' ' + x.note) }
`)
  console.log(`→ 接手 ${names.length} 单元 · 工作流 scripts/.site-check-claude-wf.js`)
}
/** 第二道(换人比对)的提案并进来:同一处两人都动了的只留第一道的,另记 also 给二审参考 */
function merge2(a, b) {
  const out = a.map((x) => ({ ...x }))
  for (const y of b) {
    const hit = out.find((x) => String(x.ch) === String(y.ch) && x.seg === y.seg && x.layer === y.layer && (x.term || '') === (y.term || '') && x.from && y.from && (x.from.includes(y.from) || y.from.includes(x.from)))
    if (hit) hit.why += `〔第二道也提:${y.from} → ${y.to || ''}。${y.why || ''}〕`
    else out.push({ ...y })
  }
  return out
}
function claudeCheck(only) {
  if (!fs.existsSync(CL)) return console.log('还没 claude-prep')
  let ok = 0, bad = 0, none = 0
  for (const n of only ? [only] : fs.readdirSync(CL).filter((x) => x.includes('~')).sort()) {
    if (!only && fs.existsSync(outF(n))) continue
    const f = path.join(CL, n, 'result.json')
    if (!only && ROUND2 && !fs.existsSync(path.join(CL, n, 'result2.json'))) { none++; continue }   // 第二轮两道都交了才收
    if (!fs.existsSync(f)) { none++; if (only) console.log('✗ 还没有 result.json'); continue }
    let r, v; try { r = rj(f); const f2 = path.join(CL, n, 'result2.json'); if (fs.existsSync(f2)) r.issues = merge2(r.issues, rj(f2).issues || []); v = validate({ name: n }, r) } catch (e) { v = { ok: false, why: '不是合法 JSON:' + e.message } }
    if (!v.ok) { bad++; console.log(`✗ ${n}:${v.why}`); continue }
    ok++
    if (only) { for (const x of v.out.issues) if (/^\[/.test(x.why)) console.log(`  ${x.ch}·${x.seg} ${x.layer} ${x.why.slice(0, 80)}`); console.log(`✓ ${n} 改 ${v.out.issues.filter((x) => x.verdict === 'change').length} · 存疑 ${v.out.issues.filter((x) => x.verdict === 'doubt').length}`) }
    else wj(outF(n), { unit: n, by: 'claude', ...v.out })
  }
  if (!only) { console.log(`收 ${ok} · 不合 ${bad} · 未交 ${none}`); report() }
}

// 领活:一个代理一次领一个单元(mkdir 原子占位),领到的打印 prompt.md 的路径;都领完了打印「没有了」
function claim(who, only) {
  if (fs.existsSync(path.join(DIR, 'STOP'))) return console.log('没有了')
  for (const { name } of units()) {
    if (only && !name.startsWith(only)) continue
    const wd = path.join(CL, name)
    if (!fs.existsSync(path.join(wd, 'prompt.md')) || fs.existsSync(path.join(wd, 'result.json')) || fs.existsSync(outF(name))) continue
    try { fs.mkdirSync(path.join(wd, 'lock')) } catch { continue }
    fs.writeFileSync(path.join(wd, 'lock', 'who'), who + ' ' + new Date().toISOString())
    return console.log(path.join(wd, 'prompt.md'))
  }
  console.log('没有了')
}
/** 第二道领活:盲译已交(ziyi + result)而还没有 result2 的单元 */
function claim2(who, only) {
  if (fs.existsSync(path.join(DIR, 'STOP2'))) return console.log('没有了')
  for (const { name } of units()) {
    if (only && !only.split(',').some((q) => name.startsWith(q))) continue
    const wd = path.join(CL, name)
    if (!['ziyi.md', 'result.json'].every((f) => fs.existsSync(path.join(wd, f))) || fs.existsSync(path.join(wd, 'result2.json')) || fs.existsSync(outF(name))) continue
    try { fs.mkdirSync(path.join(wd, 'lock2')) } catch { continue }
    fs.writeFileSync(path.join(wd, 'lock2', 'who'), who + ' ' + new Date().toISOString())
    return console.log(path.join(wd, 'prompt.md'))
  }
  console.log('没有了')
}
/** 清掉占了没交的(代理中途断了):--hours 之前占的才清 */
function unlock(h = 2) { let n = 0; for (const { name } of units()) { const l = path.join(CL, name, 'lock'), w = path.join(l, 'who'); if (!fs.existsSync(w) || fs.existsSync(path.join(CL, name, 'result.json')) || Date.now() - fs.statSync(w).mtimeMs < h * 36e5) continue; fs.unlinkSync(w); fs.rmdirSync(l); n++; console.log(name) } console.log('放回', n) }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
const o = cliOpts()
if (o.cmd === 'prep') prep(process.argv.slice(3).filter((a) => a.includes('/')))
else if (o.cmd === 'report') report()
else if (o.cmd === 'claude-prep') claudePrep(Number(process.argv[3]) || 0)
else if (o.cmd === 'claude-check') claudeCheck(process.argv[3])
else if (o.cmd === 'claim') claim(process.argv[3] || '?', process.argv[4])
else if (o.cmd === 'claim2') claim2(process.argv[3] || '?', process.argv[4])
else if (o.cmd === 'unlock') unlock(Number(process.argv[3]) || 2)
else if (o.cmd === 'show') console.log(instruction({ name: process.argv[3] }))
else if (ROUND2) console.log('第二轮不走 Codex 批跑;用 claim / claim2 领活')   // 有代理误打不带参数的命令,把批跑启动了
else {
  const us = units()
  if (!us.length) { console.log('还没 prep'); process.exit(1) }
  const rc = await runUnits({
    job: JOB, units: us, instruction, conc: o.conc, dryRun: o.dryRun, limit: o.limit, validate,
    files: (u) => [[path.join(DIR, 'in', u.name + '.json'), 'input.json']],
    chars: (u) => len(JSON.stringify(inOf(u).chapters)), outChars: () => 1500,
  })
  if (!o.dryRun) report()
  process.exit(rc)
}
}
