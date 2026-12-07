#!/usr/bin/env node
// yiwen-fix:站内译文层疑误——白话代理复核(2026-11-18 批 b1–b5)顺手报出、「本轮未改」的站内译文问题,
// Codex 逐条对原文核,出改法**提案**(只报不改,写暂存);Claude 审后再改真源 scripts/authored/*-translations.json。
//
// 来源:docs/baihua-review-b{1..5}-2026-11-18.md 末节「## 站内译文疑误(本轮未改)」(条目形如
// 「- 韩非子·2 第 8 段:「现译」→「建议」(理由)」,段号 1 起、章内绝对下标,与 baihua-review-prep 同口径)。
// (观数那 111 章是另一回事:10-01 已核 126 章、改 83 章 169 段,e81e5ce3,这里不再收。)
//
//   node scripts/desk/jobs/yiwen-fix.mjs prep                  # 不调 Codex:解析五份汇报 → 对上站内原文与现译 → in/<单元>.json
//   node scripts/desk/jobs/yiwen-fix.mjs run [--concurrency 3] [--dry-run]
//   node scripts/desk/jobs/yiwen-fix.mjs report                # 提案汇总 → scripts/.desk-jobs/yiwen-fix/report.md + proposals.json
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, jobDir, rj, wj, len, runUnits, cliOpts } from './jobs-lib.mjs'

const JOB = 'yiwen-fix'
const DIR = jobDir(JOB)
const SRC = [1, 2, 3, 4, 5].map((i) => `docs/baihua-review-b${i}-2026-11-18.md`)
const PER_UNIT = 12
const RED = {
  zhongyi: '中医守「研习不诊疗」:译文照原典直译,不添功效用法、不下疗效断语。',
  moulue: '谋略:伪书照译其权术面目,不润色成处世格言;真书取思想史视角。',
  fa: '法家照译其严刻面目,不作现代政治影射。', zong: '纵横照译其机变,不作权术教程。', bing: '兵书取思想史视角,不作实操发挥。',
  fo: '佛典研习不宣化,不下果报断语。', dao: '道藏不作宗教宣化,不下吉凶断语;隐语直译不演工法。',
  ru: '儒典以朱熹集注一系为主流读法,歧解并陈。', xin: '心学思想史视角,不作鸡汤。', guwen: '古文:文章学视角,不作励志发挥。', yijing: '易传:程朱主流注解,禁算命口吻。', mo: '墨家思想史视角。',
}
const classicsPath = (g, s) => path.join(ROOT, `src/data/${g}/classics/${s}.json`)
const cache = new Map()
const bookOf = (g, s) => { const k = g + '/' + s; if (!cache.has(k)) cache.set(k, fs.existsSync(classicsPath(g, s)) ? rj(classicsPath(g, s)) : null); return cache.get(k) }

function parseItems() {
  const items = []
  for (const rel of SRC) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n')
    const s = lines.findIndex((l) => l.startsWith('## 站内译文疑误'))
    if (s < 0) continue
    let gs = null
    for (let i = s + 1; i < lines.length; i++) {
      const l = lines[i]
      if (l.startsWith('## ')) break
      const h = /^### (\w+)\/([\w-]+)/.exec(l)
      if (h) { gs = [h[1], h[2]]; continue }
      const m = /^- (.+)·([\w-]+) 第 ?(\d+) ?段[:：](.*)$/.exec(l)
      if (!m || !gs) { if (l.startsWith('- ')) items.push({ src: rel, line: i + 1, raw: l, status: 'unparsed' }); continue }
      const [, , chKey, seg, rest] = m
      const cur = /^「([^」]{2,})」\s*→/.exec(rest.trim())?.[1] || null
      items.push({ src: rel, line: i + 1, group: gs[0], slug: gs[1], chKey, ch: Number(chKey.split('-')[0]), seg: Number(seg), cur, raw: rest.trim() })
    }
  }
  return items
}

function prep() {
  const items = parseItems()
  const stat = {}
  const bump = (k) => { stat[k] = (stat[k] || 0) + 1 }
  const keep = [], manual = []
  for (const it of items) {
    if (it.status === 'unparsed') { bump('解析不了(人读)'); manual.push(it); continue }
    const b = bookOf(it.group, it.slug)
    const c = b?.chapters?.find((x) => x.no === it.ch)
    const p = c?.paragraphs?.[it.seg - 1]
    if (!p) { bump(b ? '章段对不上(人读)' : '书不在 classics(人读,如易经卦页)'); manual.push(it); continue }
    const tr = p.translation || ''
    // 汇报里引的「现译」不在现译里:核过 11-18 以来译文真源只动过零星几章,这类多是审稿人转述而非原样摘引,照样送核(标出来)
    const quoteMismatch = !!(it.cur && !tr.includes(it.cur))
    bump(quoteMismatch ? '待核(所引现译片段与现译不完全一致)' : it.cur ? '待核' : '待核(汇报未引现译片段)')
    it.reviewerSaid = quoteMismatch ? `[注意:所引「现译」与现在的译文字面不全一致,以 translation 为准] ${it.raw}` : it.raw
    keep.push({ ...it, original: p.original, translation: tr, prev: c.paragraphs[it.seg - 2]?.original?.slice(-120) || '', next: c.paragraphs[it.seg]?.original?.slice(0, 120) || '', chTitle: c.title })
  }
  // 单元:同一本书的条目按章序打包,每单元约 12 条,同一章不拆开
  const byBook = new Map()
  for (const it of keep) { const k = it.group + '/' + it.slug; if (!byBook.has(k)) byBook.set(k, []); byBook.get(k).push(it) }
  fs.rmSync(path.join(DIR, 'in'), { recursive: true, force: true })
  let nUnits = 0
  for (const [k, list] of byBook) {
    list.sort((a, b) => a.ch - b.ch || a.seg - b.seg)
    let cur = [], n = 0
    const flush = () => { if (!cur.length) return; n++; nUnits++; const name = `${k.replace('/', '--')}-${String(n).padStart(2, '0')}`; wj(path.join(DIR, 'in', name + '.json'), { unit: name, group: list[0].group, slug: list[0].slug, items: cur.map((it, i) => ({ id: `${it.ch}.${it.seg}.${i + 1}`, ch: it.ch, chKey: it.chKey, chTitle: it.chTitle, seg: it.seg, prevOriginal: it.prev, original: it.original, nextOriginal: it.next, translation: it.translation, reviewerSaid: it.reviewerSaid })) }); cur = [] }
    for (let i = 0; i < list.length; i++) {
      cur.push(list[i])
      const nextSameCh = list[i + 1] && list[i + 1].ch === list[i].ch
      if (cur.length >= PER_UNIT && !nextSameCh) flush()
    }
    flush()
  }
  wj(path.join(DIR, 'manual.json'), manual)
  console.log(`解析 ${items.length} 条:${Object.entries(stat).map(([k, v]) => `${k} ${v}`).join(' · ')}`)
  console.log(`→ ${keep.length} 条进 ${nUnits} 个单元(${byBook.size} 本书)· 人读 / 跳过的 ${manual.length} 条记在 ${path.relative(ROOT, path.join(DIR, 'manual.json'))}`)
}

const instruction = (u) => {
  const inp = rj(path.join(DIR, 'in', u.name + '.json'))
  return `你是古籍译文的审校。当前目录的 input.json 是《${inp.slug}》(${inp.group} 组)站内译文里被别的审稿人疑为译错的 ${inp.items.length} 处。每条给了:original(该段原文)、prevOriginal / nextOriginal(前后段原文片段,供上下文)、translation(该段现在的译文)、reviewerSaid(审稿人的原话:「现译片段」→「建议」(理由))。审稿人只是顺手提出,未必对。

逐条对着原文核,**只出提案,不改任何文件**:
- verdict 取 change(现译确有错,要改)/ keep(现译不错或可两读,不改)/ doubt(拿不准,留给人判)。审稿人的建议不对或过度,写 keep 或给你自己的改法。
- change 时给 from(现译里要换掉的那一小段,必须是 translation 的**精确子串且只出现一次**,尽量短,一般一个分句)与 to(换上的文字,与上下文接得上,风格同原译:平实直译、一段对一段)。只动有错的字句,其余一字不改。
- why:依据(≤120 字),说清原文哪个字、哪种读法;用到外部依据(他书异文、旧注、史实)时注明「(外部依据)」,拿不准就判 doubt。各家说法不一的地方不擅自裁断,宁可 keep 或 doubt。
- sure:high / mid / low。
- ${RED[inp.group] || '守研读视角,不作发挥。'}

结果写到当前目录的 result.json(合法 JSON,简体中文,中文标点全角,引号用「」『』):
{"items":[{"id":"条目 id","verdict":"change|keep|doubt","from":"…","to":"…","why":"…","sure":"high|mid|low"}]}
- 每个 id 都要有一项:${inp.items.map((x) => x.id).join('、')}。keep / doubt 时 from、to 写空串。
通则:只读当前目录、只写 result.json;不联网;最后只说一句核了几条、提了几处改法。`
}

const HALF = /[,;:?!]/
function validate(u, r) {
  const inp = rj(path.join(DIR, 'in', u.name + '.json'))
  if (!r || !Array.isArray(r.items)) return { ok: false, why: '缺 items' }
  const byId = new Map(inp.items.map((x) => [x.id, x]))
  const got = r.items.filter((x) => byId.has(x?.id))
  if (got.length < Math.ceil(inp.items.length * 0.8)) return { ok: false, why: `只交回 ${got.length}/${inp.items.length} 条` }
  const out = []
  for (const x of got) {
    const it = byId.get(x.id)
    const rec = { id: x.id, ch: it.ch, seg: it.seg, verdict: x.verdict, from: x.from || '', to: x.to || '', why: x.why || '', sure: x.sure || '', reviewerSaid: it.reviewerSaid }
    if (!['change', 'keep', 'doubt'].includes(x.verdict)) return { ok: false, why: `${x.id} verdict 不合法` }
    if (x.verdict === 'change') {
      const n = x.from ? it.translation.split(x.from).length - 1 : 0
      if (n !== 1) { rec.verdict = 'doubt'; rec.why = `[from 在现译里出现 ${n} 次,降为存疑] ` + rec.why }
      else if (!x.to || x.to === x.from) return { ok: false, why: `${x.id} to 空或与 from 相同` }
      else if (HALF.test(x.to) || /[“”‘’]/.test(x.to)) return { ok: false, why: `${x.id} to 有半角标点或弯引号` }
      else rec.after = it.translation.replace(x.from, x.to)
    }
    out.push(rec)
  }
  return { ok: true, out: { group: inp.group, slug: inp.slug, items: out, missing: inp.items.filter((x) => !got.some((g) => g.id === x.id)).map((x) => x.id) } }
}

function units() {
  const d = path.join(DIR, 'in')
  if (!fs.existsSync(d)) return []
  return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => ({ name: f.slice(0, -5) }))
}

function report() {
  const d = path.join(DIR, 'out')
  const all = [], lines = []
  const tally = { change: 0, keep: 0, doubt: 0 }
  for (const f of fs.existsSync(d) ? fs.readdirSync(d).filter((x) => x.endsWith('.json')).sort() : []) {
    const o = rj(path.join(d, f))
    lines.push(`## ${o.group}/${o.slug} · ${o.unit}\n`)
    for (const x of o.items) {
      tally[x.verdict] = (tally[x.verdict] || 0) + 1
      all.push({ group: o.group, slug: o.slug, ...x })
      if (x.verdict === 'keep') continue
      lines.push(`- **${x.verdict === 'change' ? '改' : '存疑'}** 第 ${x.ch} 章第 ${x.seg} 段(${x.sure}):${x.verdict === 'change' ? `「${x.from}」→「${x.to}」` : ''} ${x.why}\n  - 审稿人原话:${x.reviewerSaid}`)
    }
    lines.push('')
  }
  wj(path.join(DIR, 'proposals.json'), all)
  fs.writeFileSync(path.join(DIR, 'report.md'), `# 站内译文疑误 · Codex 提案(只报不改,待人审)\n\n改 ${tally.change} · 不改 ${tally.keep} · 存疑 ${tally.doubt}。人审采纳的,改真源 scripts/authored/<组>-translations.json(道藏 / 易经各走自己的真源)→ fetch-corpus 该组(逐书 diff 只许 translation 变)→ check-data。\n\n${lines.join('\n')}\n`)
  console.log(`report:改 ${tally.change} · 不改 ${tally.keep} · 存疑 ${tally.doubt} → ${path.relative(ROOT, path.join(DIR, 'report.md'))}`)
}

const o = cliOpts()
if (o.cmd === 'prep') prep()
else if (o.cmd === 'report') report()
else {
  const us = units()
  if (!us.length) { console.log('还没 prep'); process.exit(o.dryRun ? 1 : 0) }
  const rc = await runUnits({
    job: JOB, units: us, instruction, conc: o.conc, dryRun: o.dryRun, limit: o.limit, validate,
    files: (u) => [[path.join(DIR, 'in', u.name + '.json'), 'input.json']],
    chars: (u) => len(JSON.stringify(rj(path.join(DIR, 'in', u.name + '.json')).items)),
    outChars: (u) => rj(path.join(DIR, 'in', u.name + '.json')).items.length * 120,
  })
  if (!o.dryRun) report()
  process.exit(rc)
}
