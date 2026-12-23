#!/usr/bin/env node
// 白话文章的站外史实核查:prep 分片 → facts-wf.js 逐片核 → apply 落回真源。
// 站内原文的引文另有机器闸逐字核,这里只管「本站没有收的书、人、年代、出处」。
//   node scripts/desk/jobs/facts.mjs prep <notes.json>
//   node scripts/desk/jobs/facts.mjs apply [--write]
import fs from 'node:fs'
import path from 'node:path'
const ROOT = path.resolve(import.meta.dirname, '../../..')
const DIR = path.join(ROOT, 'scripts/.desk-jobs', process.env.FACTS_JOB || 'facts') // 另起一批:FACTS_JOB=facts-xx
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const GROUP = { liji: 'ru', baiyujing: 'fo', xiangshan: 'xin', guanzi: 'fa', baopuzi: 'dao', sanming: 'mingli', nanjing: 'zhongyi' }
const groupOf = (slug) => GROUP[slug] || fs.readdirSync(path.join(ROOT, 'src/data')).find((g) => fs.existsSync(path.join(ROOT, 'src/data', g, 'baihua', slug + '.json')))
const fileOf = (slug) => path.join(ROOT, 'src/data', groupOf(slug), 'baihua', slug + '.json')
// 编号 = 书名-章;书名里可带连字符,章可以是「组-序」:zhuangzi-neipian-3 / chuanxilu-1-12
const split = (id) => { const m = id.match(/^(.*?[a-z](?:300)?)-(\d+(?:-\d+)?)$/); return [m[1], /-/.test(m[2]) ? m[2] : String(Number(m[2]))] }
const [cmd, arg] = process.argv.slice(2)

const chapters = (d) => d.chapters || d
if (cmd === 'prep') {
  const notes = read(path.resolve(arg))
  const byBook = {}
  for (const [id, note] of Object.entries(notes)) (byBook[split(id)[0]] ||= []).push({ id, note })
  const shards = []
  for (const list of Object.values(byBook)) for (let i = 0; i < list.length; i += 5) shards.push(list.slice(i, i + 5))
  for (const d of ['in', 'out']) fs.mkdirSync(path.join(DIR, d), { recursive: true })
  shards.forEach((s, i) => {
    const out = s.map(({ id, note }) => {
      const [slug, ch] = split(id)
      const c = chapters(read(fileOf(slug)))[ch]
      if (!c) throw new Error('没有这一章 ' + id)
      const line = (b) => b.type === 'figure' ? `[图] 图注:${b.caption || ''} 图内字:${(b.svg || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')}`
        : b.type === 'quote' ? `[站内原文引文,不用核] ${b.original}` : b.text ? `[${b.type}] ${b.text}` : `[${b.type}] ${JSON.stringify({ ...b, type: undefined })}`
      return `\n\n######## ${id} ${c.title}\n作者自注的待核处:${note}\n----\n${c.blocks.map(line).join('\n')}\n[refs] ${JSON.stringify(c.refs || c.blocks.find((b) => b.type === 'refs') || '')}`
    })
    fs.writeFileSync(path.join(DIR, 'in', String(i + 1).padStart(2, '0') + '.txt'), out.join(''))
  })
  console.log(shards.length + ' 片 · ' + Object.keys(notes).length + ' 篇')
} else if (cmd === 'apply') {
  const write = process.argv.includes('--write'), cache = {}, miss = []
  let ok = 0
  for (const f of fs.readdirSync(path.join(DIR, 'out')).filter((x) => x.endsWith('.json')).sort()) {
    for (const x of read(path.join(DIR, 'out', f))) {
      if (!x.k || x.to == null) continue
      const [slug, ch] = split(x.id)
      const d = (cache[slug] ||= read(fileOf(slug)))
      const c = chapters(d)[ch]
      const s = JSON.stringify(c), k = JSON.stringify(x.k).slice(1, -1), to = JSON.stringify(x.to).slice(1, -1)
      const hits = s.split(k).length - 1
      // 引文块的原文不许动
      const inQuote = c.blocks.some((b) => b.type === 'quote' && JSON.stringify(b.quote?.original ?? b.original ?? '').includes(k))
      if (hits !== 1 || inQuote) { miss.push(`${f} ${x.id} 命中 ${hits}${inQuote ? ' 引文' : ''}:${x.k.slice(0, 40)}`); continue }
      chapters(d)[ch] = JSON.parse(s.replace(k, () => to)); ok++
    }
  }
  if (write) for (const [slug, d] of Object.entries(cache)) {
    const raw = fs.readFileSync(fileOf(slug), 'utf8')
    fs.writeFileSync(fileOf(slug), JSON.stringify(d, null, raw.match(/^\{\n( +)/)?.[1].length ?? 0) + (raw.endsWith('\n') ? '\n' : ''))
  }
  console.log(`${write ? '已改' : '(dry) 可改'} ${ok} 处 · 落空 ${miss.length}`); miss.forEach((m) => console.log('  ' + m))
}
