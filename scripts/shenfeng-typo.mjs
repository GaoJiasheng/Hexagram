#!/usr/bin/env node
// 神峰通考录入讹字订正(2026-12-14,owner「ABC 全开」之 C9)。录文是今人点校本的输入法录入,讹字多(同音、形近);
// 第 20 篇以后没有第二见证本,只能凭内证。做法照滴天髓那一套:代理只报、独立代理复核、两边都认且有据的才改,其余留讹不改。
//
//   node scripts/shenfeng-typo.mjs prep                       分片 → scripts/.shenfeng-typo/in/<n>.json + args.json
//   node scripts/shenfeng-typo.mjs check --unit <n> --stage find|verify   代理自查(0 = 可交)
//   node scripts/shenfeng-typo.mjs report                     汇总 → scripts/.shenfeng-typo/report.json(采纳 / 存疑 / 驳回)
//
// 输入里每段带:原文、站内译文、站内注疏 / 详注里已经说过「疑为…之讹」一类的话(给代理当线索,不当定论)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const W = path.join(ROOT, 'scripts/.shenfeng-typo')
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const wr = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n') }
const FLAG = /讹|当作|疑为|误作|之误|疑有|录入|脱文|衍文|不成义|文义不明/
const SHARD_CHARS = 8000

const book = () => rd(path.join(ROOT, 'src/data/mingli/classics/shenfeng.json'))
const chText = (c) => c.paragraphs.map((p) => p.original).join('')

function prep() {
  const B = book()
  const zs = rd(path.join(ROOT, 'src/data/mingli/zhushi-anchored/shenfeng.json'))
  const xz = rd(path.join(ROOT, 'src/data/mingli/xiangzhu/shenfeng.json'))
  const shards = []
  let cur = []; let n = 0
  for (const c of B.chapters) {
    const len = chText(c).length
    if (cur.length && n + len > SHARD_CHARS) { shards.push(cur); cur = []; n = 0 }
    cur.push(c); n += len
  }
  if (cur.length) shards.push(cur)
  const units = []
  shards.forEach((chs, i) => {
    const id = String(i + 1).padStart(2, '0')
    const chapters = chs.map((c) => ({
      ch: c.no, title: c.title,
      paragraphs: c.paragraphs.map((p, pi) => {
        const flags = []
        for (const a of zs[c.no]?.[pi] || []) if (FLAG.test(a.note || '')) flags.push({ from: '注疏', term: a.term, note: a.note })
        for (const a of xz[c.no]?.[pi] || []) { const t = [a.d, a.x].filter(Boolean).join(' '); if (FLAG.test(t)) flags.push({ from: '详注', term: a.k, note: t }) }
        return { p: pi, original: p.original, translation: p.translation || '', ...(flags.length ? { flags } : {}) }
      }),
    }))
    wr(path.join(W, 'in', `${id}.json`), { book: '神峰通考', unit: id, chapters })
    units.push({ id, chapters: `${chs[0].no}–${chs.at(-1).no}`, in: path.join(W, 'in', `${id}.json`),
      find: path.join(W, 'find', `${id}.json`), verify: path.join(W, 'verify', `${id}.json`) })
  })
  wr(path.join(W, 'args.json'), { units, checker: 'node scripts/shenfeng-typo.mjs check --unit <id> --stage find|verify' })
  const flagged = units.reduce((a, u) => a + rd(u.in).chapters.reduce((b, c) => b + c.paragraphs.filter((p) => p.flags).length, 0), 0)
  console.log(`分 ${units.length} 片 · 136 章 · 带「已疑」线索的段 ${flagged} · 写 ${path.relative(ROOT, W)}/args.json`)
}

// 一条订正合法的条件:from 是该段原文子串、且在该章原文里恰一处(fetch-corpus 的 inlineFixes 同一规矩);from ≥ 2 字;to ≠ from;
// 只许换字(长度差 ≤ 1,脱 / 衍一字须另写 kind)
function checkFix(B, f) {
  const c = B.chapters.find((x) => x.no === f.ch)
  if (!c) return `第 ${f.ch} 章不存在`
  const para = c.paragraphs[f.p]
  if (!para) return `第 ${f.ch} 章没有第 ${f.p} 段`
  if (typeof f.from !== 'string' || [...f.from].length < 2) return `from 至少 2 字(带上下文)`
  if (!para.original.includes(f.from)) return `from「${f.from}」不是第 ${f.ch} 章第 ${f.p} 段原文子串`
  const hits = chText(c).split(f.from).length - 1
  if (hits !== 1) return `from「${f.from}」在第 ${f.ch} 章命中 ${hits} 处(须恰一处,多带几个字)`
  if (typeof f.to !== 'string' || !f.to || f.to === f.from) return `to 为空或与 from 相同`
  if (Math.abs([...f.to].length - [...f.from].length) > 1) return `from / to 字数差超过 1(只许换字或脱衍一字)`
  return null
}

function check(unit, stage) {
  const B = book()
  const f = path.join(W, stage, `${unit}.json`)
  if (!fs.existsSync(f)) { console.log(`✗ 没有 ${path.relative(ROOT, f)}`); process.exit(1) }
  let o; try { o = rd(f) } catch (e) { console.log(`✗ JSON 读不了:${e.message}`); process.exit(1) }
  const errs = []
  if (stage === 'find') {
    if (!Array.isArray(o.fixes)) errs.push('缺 fixes 数组')
    for (const [i, x] of (o.fixes || []).entries()) {
      const e = checkFix(B, x); if (e) errs.push(`#${i} ${e}`)
      if (!['同音', '形近', '脱字', '衍字', '其他'].includes(x.kind)) errs.push(`#${i} kind 须为 同音 / 形近 / 脱字 / 衍字 / 其他`)
      if (!['high', 'mid', 'low'].includes(x.conf)) errs.push(`#${i} conf 须为 high / mid / low`)
      if (!x.basis || x.basis.length < 6) errs.push(`#${i} basis 太短(写清内证)`)
      if (x.id !== i) errs.push(`#${i} id 须等于下标 ${i}`)
    }
  } else {
    const fd = path.join(W, 'find', `${unit}.json`)
    const nFix = fs.existsSync(fd) ? (rd(fd).fixes || []).length : 0
    if (!Array.isArray(o.verdicts)) errs.push('缺 verdicts 数组')
    const seen = new Set()
    for (const [i, v] of (o.verdicts || []).entries()) {
      if (!Number.isInteger(v.id) || v.id < 0 || v.id >= nFix) errs.push(`verdicts[${i}] id 越界`)
      seen.add(v.id)
      if (!['accept', 'doubt', 'reject'].includes(v.verdict)) errs.push(`verdicts[${i}] verdict 须为 accept / doubt / reject`)
      if (!v.reason) errs.push(`verdicts[${i}] 缺 reason`)
      if (v.verdict === 'accept' && v.to != null) {
        const fx = rd(fd).fixes[v.id]; const e = checkFix(B, { ...fx, to: v.to }); if (e) errs.push(`verdicts[${i}] 改过的 to 不合:${e}`)
      }
    }
    for (let i = 0; i < nFix; i++) if (!seen.has(i)) errs.push(`漏判 find #${i}`)
    for (const [i, x] of (o.extra || []).entries()) { const e = checkFix(B, x); if (e) errs.push(`extra#${i} ${e}`) }
  }
  if (errs.length) { console.log(`✗ ${errs.length} 处:\n- ` + errs.slice(0, 40).join('\n- ')); process.exit(1) }
  console.log(`✓ ${stage} ${unit} 可交`)
}

function report() {
  const B = book()
  const A = rd(path.join(W, 'args.json'))
  const accept = [], doubt = [], reject = []
  for (const u of A.units) {
    if (!fs.existsSync(u.find) || !fs.existsSync(u.verify)) { console.log(`- ${u.id} 没齐,跳过`); continue }
    const F = rd(u.find).fixes || [], V = rd(u.verify)
    const vby = new Map((V.verdicts || []).map((v) => [v.id, v]))
    for (const [i, f] of F.entries()) {
      const v = vby.get(i)
      const row = { unit: u.id, ch: f.ch, p: f.p, from: f.from, to: v?.to ?? f.to, kind: f.kind, conf: f.conf, basis: f.basis, verdict: v?.verdict || 'missing', reason: v?.reason || '' }
      const bad = checkFix(B, row)
      if (bad) { row.reason += `(机检不合:${bad})`; doubt.push(row); continue }
      if (v?.verdict === 'accept' && f.conf !== 'low') accept.push(row)
      else if (v?.verdict === 'reject') reject.push(row)
      else doubt.push(row)
    }
    for (const x of V.extra || []) doubt.push({ unit: u.id, ...x, verdict: 'extra', reason: '复核代理另报,未经第二人看 —— 只列不改' })
  }
  // 同一章两条 from 重叠的,只留先到的
  const taken = new Map()
  const acc = accept.filter((r) => { const k = r.ch; const t = taken.get(k) || []; const c = B.chapters.find((x) => x.no === r.ch); const txt = chText(c); const s = txt.indexOf(r.from); const e = s + r.from.length
    if (t.some(([a, b]) => s < b && a < e)) { doubt.push({ ...r, reason: r.reason + '(与同章另一条重叠)' }); return false }
    t.push([s, e]); taken.set(k, t); return true })
  wr(path.join(W, 'report.json'), { accept: acc, doubt, reject })
  console.log(`采纳 ${acc.length} · 存疑 ${doubt.length} · 驳回 ${reject.length} → ${path.relative(ROOT, W)}/report.json`)
}

const [cmd, ...rest] = process.argv.slice(2)
const arg = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : null }
if (cmd === 'prep') prep()
else if (cmd === 'check') check(arg('--unit'), arg('--stage'))
else if (cmd === 'report') report()
else { console.error('用法见文件头'); process.exit(2) }
