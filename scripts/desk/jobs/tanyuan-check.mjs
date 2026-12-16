#!/usr/bin/env node
// tanyuan-check:命理探原换 1937 订正本之后(12-14,1b),整本 159 篇的译文 / 锚注 / 延伸由 Claude 起草校对(新增 81 篇 122bc257、
// 旧篇补修 283 段 60c09203)。这件活让 Codex 独立再核一遍,**只出改法提案**(写暂存),Claude 审后再改真源。
//
//   node scripts/desk/jobs/tanyuan-check.mjs prep                  # 不调 Codex:按章打包 → in/<单元>.json(原文 + 译文 + 锚注 + 延伸)
//   node scripts/desk/jobs/tanyuan-check.mjs run [--concurrency 3] [--limit N] [--dry-run]
//   node scripts/desk/jobs/tanyuan-check.mjs report                # → scripts/.desk-jobs/tanyuan-check/report.md + proposals.json
//
// 采纳后改哪里:译文 → scripts/authored/mingli-translations.json(再 fetch-corpus mingli,逐书 diff 只许 tanyuan 的 translation 变);
// 锚注 → src/data/mingli/zhushi-anchored/tanyuan.json;延伸 → src/data/mingli/yanyi.json 的 tanyuan;改完 check-data。
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj, len, runUnits, cliOpts } from './jobs-lib.mjs'

const JOB = 'tanyuan-check'
const DIR = jobDir(JOB)
const MAX_CHARS = 1800 // 单元内原文字数上限(同一章不拆)

function prep() {
  const book = rj(path.join(ROOT, 'src/data/mingli/classics/tanyuan.json'))
  const zs = rj(path.join(ROOT, 'src/data/mingli/zhushi-anchored/tanyuan.json'))
  const yy = rj(path.join(ROOT, 'src/data/mingli/yanyi.json')).tanyuan || {}
  fs.rmSync(path.join(DIR, 'in'), { recursive: true, force: true })
  let cur = [], size = 0, n = 0
  const flush = () => {
    if (!cur.length) return
    n++
    const name = `u${String(n).padStart(3, '0')}`
    wj(path.join(DIR, 'in', name + '.json'), { unit: name, chapters: cur })
    cur = []; size = 0
  }
  for (const c of book.chapters) {
    const chars = c.paragraphs.reduce((s, p) => s + len(p.original), 0)
    if (size && size + chars > MAX_CHARS) flush()
    const notes = zs[String(c.no)] || {}
    cur.push({
      ch: c.no, title: c.title,
      paragraphs: c.paragraphs.map((p, i) => ({ seg: i, original: p.original, translation: p.translation || '', notes: (notes[String(i)] || []).map((x) => ({ term: x.term, ...(x.reading ? { reading: x.reading } : {}), note: x.note })) })),
      yanyi: yy[String(c.no)] || [],
    })
    size += chars
  }
  flush()
  console.log(`→ ${n} 个单元(${book.chapters.length} 篇)`)
}

const instruction = (u) => {
  const inp = rj(path.join(DIR, 'in', u.name + '.json'))
  const chs = inp.chapters.map((c) => c.ch)
  return `你是命理古籍的审校。当前目录的 input.json 是民国袁树珊《命理探原》(1937 订正本)第 ${chs.join('、')} 篇的站内研读材料。每篇给了:paragraphs(seg 段号从 0 起;original 原文、translation 白话译文、notes 锚注〔term 是原文里的词、reading 读音、note 释义 ≤40 字〕)、yanyi(本篇延伸短文,数组一项一段)。这些是另一个模型写的,请你独立核一遍,**只出改法提案,不改任何文件**。

要找的错(按轻重):
1. 译错:漏译 / 多译、字义理解错、主语或指代弄反、术语译错(十神、六亲、格局、神煞、干支五行、生克、十二长生、纳音等),数字干支抄错;一段的译文译的其实是邻段(错位)。
2. 锚注错:释义不对、读音错、出典错(书名、篇名、人名字号、朝代)。
3. 延伸里的事实错:人物生卒、书的作者与年代、把甲书的话安到乙书、引文与原文对不上;或违反下面的红线。
不要提:文风偏好、可译可不译的同义替换、标点小异、各家说法不一的地方(那里宁可不提或判 doubt);原文本身的讹误不在本活范围(原文以扫描本为准,不改)。

红线:命理只讲书里怎么说、为什么这么说;原书断语照录照译,我方文字(译文以外的锚注、延伸)不说吉凶应验、不替人下断语、不教人套用。若延伸写成了替人断命、劝人信命,算错(layer=yanyi,给改法)。

结果写到当前目录的 result.json(合法 JSON,简体中文,中文标点全角,引号用「」『』):
{"checked":[篇号…],"issues":[{"ch":篇号,"seg":段号(yanyi 时写延伸的段序,从 0 起),"layer":"translation|note|yanyi","term":"layer=note 时那条注的 term,其余写空串","verdict":"change|doubt","from":"要换掉的那一小段——必须是该层文字的精确子串且只出现一次,尽量短","to":"换上的文字(doubt 时可空)","why":"依据 ≤120 字,说清原文哪个字、哪种读法;用到外部依据(他书、旧注、史实)时注明「(外部依据)」","sure":"high|mid|low"}]}
- checked 列出你核过的全部篇号:${chs.join('、')}。没发现问题的篇不必出 issue;整个单元都没问题就交 "issues":[]。
- change 只动有错的字句,其余一字不改;to 与上下文接得上、风格同原文(平实直译)。拿不准就判 doubt,不要硬改。
通则:只读当前目录、只写 result.json;不联网;最后只说一句核了几篇、提了几处。`
}

const HALF = /[,;:?!]/
function targetText(c, x) {
  if (x.layer === 'translation') return c.paragraphs[x.seg]?.translation
  if (x.layer === 'note') return c.paragraphs[x.seg]?.notes.find((n) => n.term === x.term)?.note
  if (x.layer === 'yanyi') return c.yanyi[x.seg]
  return undefined
}
function validate(u, r) {
  const inp = rj(path.join(DIR, 'in', u.name + '.json'))
  if (!r || !Array.isArray(r.issues) || !Array.isArray(r.checked)) return { ok: false, why: '缺 checked / issues' }
  const chs = inp.chapters.map((c) => c.ch)
  const miss = chs.filter((c) => !r.checked.includes(c))
  if (miss.length) return { ok: false, why: `checked 缺篇 ${miss.join(' ')}` }
  const out = []
  for (const x of r.issues) {
    const c = inp.chapters.find((y) => y.ch === x?.ch)
    if (!c) return { ok: false, why: `issue 篇号 ${x?.ch} 不在本单元` }
    if (!['change', 'doubt'].includes(x.verdict)) return { ok: false, why: `${x.ch}.${x.seg} verdict 不合法` }
    const text = targetText(c, x)
    const rec = { ch: x.ch, seg: x.seg, layer: x.layer, term: x.term || '', verdict: x.verdict, from: x.from || '', to: x.to || '', why: x.why || '', sure: x.sure || '', original: c.paragraphs[x.layer === 'yanyi' ? -1 : x.seg]?.original || '' }
    if (typeof text !== 'string') { rec.verdict = 'doubt'; rec.why = '[落点对不上:段号 / 层 / term 找不到] ' + rec.why; out.push(rec); continue }
    rec.current = text
    if (x.verdict === 'change') {
      const n = x.from ? text.split(x.from).length - 1 : 0
      if (n !== 1) { rec.verdict = 'doubt'; rec.why = `[from 在该层出现 ${n} 次,降为存疑] ` + rec.why }
      else if (!x.to || x.to === x.from) { rec.verdict = 'doubt'; rec.why = '[to 空或与 from 相同,降为存疑] ' + rec.why }
      else if (HALF.test(x.to) || /[“”‘’]/.test(x.to)) { rec.verdict = 'doubt'; rec.why = '[to 有半角标点或弯引号,降为存疑] ' + rec.why }
      else rec.after = text.replace(x.from, x.to)
    }
    out.push(rec)
  }
  return { ok: true, out: { chapters: chs, issues: out } }
}

function units() {
  const d = path.join(DIR, 'in')
  if (!fs.existsSync(d)) return []
  return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => ({ name: f.slice(0, -5) }))
}

function report() {
  const d = path.join(DIR, 'out')
  const all = [], lines = []
  const tally = { change: 0, doubt: 0 }, byLayer = {}
  let units = 0
  for (const f of fs.existsSync(d) ? fs.readdirSync(d).filter((x) => x.endsWith('.json')).sort() : []) {
    const o = rj(path.join(d, f)); units++
    for (const x of o.issues) {
      tally[x.verdict]++; byLayer[x.layer] = (byLayer[x.layer] || 0) + 1
      all.push({ unit: o.unit, ...x })
      lines.push(`- **${x.verdict === 'change' ? '改' : '存疑'}** 第 ${x.ch} 篇第 ${x.seg} 段 · ${x.layer}${x.term ? '「' + x.term + '」' : ''}(${x.sure}):${x.verdict === 'change' ? `「${x.from}」→「${x.to}」` : ''} ${x.why}`)
    }
  }
  wj(path.join(DIR, 'proposals.json'), all)
  fs.writeFileSync(path.join(DIR, 'report.md'), `# 命理探原 · Codex 独立核查提案(只报不改,待人审)\n\n已核 ${units} 单元 · 改 ${tally.change} · 存疑 ${tally.doubt} · 分层 ${JSON.stringify(byLayer)}\n\n${lines.join('\n')}\n`)
  console.log(`report:${units} 单元 · 改 ${tally.change} · 存疑 ${tally.doubt} · ${JSON.stringify(byLayer)} → ${path.relative(ROOT, path.join(DIR, 'report.md'))}`)
}


// apply(12-16):按 decisions.json 采纳 → 改真源;译文改动记 applied.json 供白话 quote.translation 同步(syncBaihua)。
const EXTRA_T = { // 三处整段漏译(#84–86),主会话补
  '30.45': '大运：十岁行辛卯运，二十岁壬辰，三十岁癸巳，四十岁甲午，五十岁乙未，六十岁丙申，七十岁丁酉，八十岁戊戌。',
  '30.53': '大运：一岁行戊辰运，十一岁己巳，二十一岁庚午，三十一岁辛未，四十一岁壬申，五十一岁癸酉，六十一岁甲戌，七十一岁乙亥。',
  '30.61': '大运：三岁行甲午运，十三岁乙未，二十三岁丙申，三十三岁丁酉，四十三岁戊戌，五十三岁己亥，六十三岁庚子，七十三岁辛丑。',
}
function writeLike(file, obj) { const raw = fs.readFileSync(file, 'utf8'); const ind = /^\{\n( +)"/.exec(raw)?.[1].length || 2; fs.writeFileSync(file, JSON.stringify(obj, null, ind) + (raw.endsWith('\n') ? '\n' : '')) }
function apply() {
  const props = rj(path.join(DIR, 'proposals.json')), dec = rj(path.join(DIR, 'decisions.json'))
  const TF = path.join(ROOT, 'scripts/authored/mingli-translations.json'), ZF = path.join(ROOT, 'src/data/mingli/zhushi-anchored/tanyuan.json'), YF = path.join(ROOT, 'src/data/mingli/yanyi.json')
  const T = rj(TF), Z = rj(ZF), Y = rj(YF)
  const rej = new Set(dec.reject.map(Number)), applied = [], bad = []
  const once = (s, f) => typeof s === 'string' && f && s.indexOf(f) >= 0 && s.indexOf(f) === s.lastIndexOf(f)
  props.forEach((x, i) => {
    if (rej.has(i)) return
    const custom = Object.prototype.hasOwnProperty.call(dec.custom, String(i))
    if (x.verdict !== 'change' && !custom) return
    const to = custom ? dec.custom[String(i)] : x.to
    if (!x.from) { bad.push(`#${i} 无 from`); return }
    if (x.layer === 'translation') {
      const arr = T.tanyuan[String(x.ch)], old = arr?.[x.seg]
      if (!once(old, x.from)) { bad.push(`#${i} 译文 ${x.ch}.${x.seg} 找不到唯一「${x.from}」`); return }
      arr[x.seg] = old.replace(x.from, to); applied.push({ i, ch: x.ch, seg: x.seg, from: x.from, to })
    } else if (x.layer === 'note') {
      const hits = (Z[String(x.ch)]?.[String(x.seg)] || []).filter((n) => n.term === x.term && (once(n.note, x.from) || once(n.reading, x.from)))
      if (hits.length !== 1) { bad.push(`#${i} 锚注 ${x.ch}.${x.seg}「${x.term}」命中 ${hits.length}`); return }
      const f = once(hits[0].note, x.from) ? 'note' : 'reading'; hits[0][f] = hits[0][f].replace(x.from, to)
    } else if (x.layer === 'yanyi') {
      const arr = Y.tanyuan[String(x.ch)] || [], k = arr.findIndex((s) => once(s, x.from))
      if (k < 0) { bad.push(`#${i} 延伸 ${x.ch} 找不到唯一「${x.from}」`); return }
      arr[k] = arr[k].replace(x.from, to)
    }
  })
  for (const [k, v] of Object.entries(EXTRA_T)) { const [ch, seg] = k.split('.'); const arr = T.tanyuan[ch]; if (arr[seg]) { bad.push(`${k} 已有译文`); continue } arr[seg] = v; applied.push({ i: k, ch: +ch, seg: +seg, from: null, to: v }) }
  writeLike(TF, T); writeLike(ZF, Z); writeLike(YF, Y)
  wj(path.join(DIR, 'applied.json'), applied)
  console.log(`译文改 ${applied.length} 处;未落:${bad.length}\n${bad.join('\n')}`)
}
// 白话里 quote.translation 跟着译文改(只动 applied 里的 from→to,按章)
function syncBaihua() {
  const BF = path.join(ROOT, 'src/data/mingli/baihua/tanyuan.json'), B = rj(BF)
  let n = 0
  for (const a of rj(path.join(DIR, 'applied.json'))) {
    if (!a.from) continue
    for (const b of B[String(a.ch)]?.blocks || []) if (b.type === 'quote' && typeof b.translation === 'string' && b.translation.includes(a.from)) { b.translation = b.translation.split(a.from).join(a.to); n++ }
  }
  writeLike(BF, B); console.log(`白话 quote.translation 同步 ${n} 处`)
}

const o = cliOpts()
if (o.cmd === 'prep') prep()
else if (o.cmd === 'report') report()
else if (o.cmd === 'apply') apply()
else if (o.cmd === 'sync-baihua') syncBaihua()
else if (o.cmd === 'revalidate') { // 用 fail/ 里 Codex 已交回的 result 重新校验(校验放宽后不必重跑)
  for (const f of fs.readdirSync(path.join(DIR, 'fail')).filter((x) => x.endsWith('.result.json'))) {
    const name = f.replace('.result.json', ''), outF = path.join(DIR, 'out', name + '.json')
    if (fs.existsSync(outF)) continue
    const v = validate({ name }, rj(path.join(DIR, 'fail', f)))
    console.log(name, v.ok ? '✓' : '✗ ' + v.why)
    if (v.ok) wj(outF, { unit: name, revalidated: true, ...v.out })
  }
  report()
}
else {
  const us = units()
  if (!us.length) { console.log('还没 prep'); process.exit(o.dryRun ? 1 : 0) }
  const rc = await runUnits({
    job: JOB, units: us, instruction, conc: o.conc, dryRun: o.dryRun, limit: o.limit, validate,
    files: (u) => [[path.join(DIR, 'in', u.name + '.json'), 'input.json']],
    chars: (u) => len(JSON.stringify(rj(path.join(DIR, 'in', u.name + '.json')).chapters)),
    outChars: () => 1500,
  })
  if (!o.dryRun) report()
  process.exit(rc)
}
