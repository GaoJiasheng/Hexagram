#!/usr/bin/env node
// 百家争鸣核查的补丁:check <片名> 查一份 · apply [--write] 全部合并进 src/data/debates/(网站与书桌同一份)。
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './jobs-lib.mjs'
const DIR = path.join(ROOT, 'scripts/.desk-jobs/around/zm'), SRC = path.join(ROOT, 'src/data/debates')
const [cmd, one] = process.argv.slice(2), esc = (s) => JSON.stringify(s).slice(1, -1)
const quotes = (v, o = []) => { if (Array.isArray(v)) v.forEach((x) => quotes(x, o)); else if (v && typeof v === 'object') { if (v.cite?.quote) o.push(v.cite.quote); if (v.t === 'quote' && v.o) o.push(v.o); Object.values(v).forEach((x) => quotes(x, o)) } return o }
const texts = {}, text = (f) => (texts[f] ??= fs.readFileSync(path.join(SRC, f), 'utf8'))
function test(p, t) {
  if (!/^(articles\/)?[a-z0-9-]+\.json$/.test(p.file || '') || !fs.existsSync(path.join(SRC, p.file))) return '文件不对 ' + p.file
  if (!p.old || !p.new || p.old === p.new || !p.why) return '缺字段'
  const n = t.split(esc(p.old)).length - 1; if (n !== 1) return `原句出现 ${n} 次:${p.old.slice(0, 30)}`
  if (quotes(JSON.parse(t)).length !== quotes(JSON.parse(t.replace(esc(p.old), () => esc(p.new)))).length || quotes(JSON.parse(t)).join() !== quotes(JSON.parse(t.replace(esc(p.old), () => esc(p.new)))).join()) return '动了引文:' + p.old.slice(0, 30)
  if ((p.new.split('**').length - 1) % 2 !== (p.old.split('**').length - 1) % 2) return '加粗记号不成对'
}
const files = cmd === 'check' ? [one + '.json'] : fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()
let ok = 0, bad = 0; const log = []
// 复验:zm-veto/<片名>.json = [{ i: 第几条, new?: 改用这句, why }];没有 new 就是整条否掉
const VD = path.join(DIR, '../zm-veto'), veto = (f) => { const v = path.join(VD, f); return new Map(fs.existsSync(v) ? JSON.parse(fs.readFileSync(v, 'utf8')).map((x) => [x.i, x]) : []) }
let cut = 0, alt = 0
for (const f of files) { const V = veto(f); for (const [i, p0] of JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')).entries()) {
  const v = V.get(i); if (v && !v.new) { cut++; continue } if (v) alt++; const p = v ? { ...p0, new: v.new } : p0
  let e; try { e = test(p, p.file && fs.existsSync(path.join(SRC, p.file)) ? text(p.file) : '{}') } catch (x) { e = x.message }
  if (e) { bad++; console.log('✗', f, e) } else { ok++; texts[p.file] = text(p.file).replace(esc(p.old), () => esc(p.new)); log.push(p) }
} }
if (cmd === 'apply') { fs.writeFileSync(path.join(DIR, 'log.txt'), log.map((p) => `${p.file}\n- ${p.old}\n+ ${p.new}\n  ${p.why}\n`).join('\n')); if (process.argv.includes('--write')) for (const [f, t] of Object.entries(texts)) fs.writeFileSync(path.join(SRC, f), t) }
console.log(bad ? `✗ ${bad} 条不行,${ok} 条可用` : `OK ${ok} 条`, `否 ${cut} 另改 ${alt}`); if (cmd === 'check' && bad) process.exit(1)
