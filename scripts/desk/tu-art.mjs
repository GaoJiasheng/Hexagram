#!/usr/bin/env node
// 书桌命理:原文旁的手绘插图(tu 的 kind "art",规格 docs/desk-reading-spec.md §6.14)。画面描述在 scripts/authored/desk-art/tu.json,图由本机 Codex 出。
//   node scripts/desk/tu-art.mjs gen [--line 99] [--only a,b] [--concurrency 2]   没出过的逐张出;Codex 周额度读数到线即不再派新的
//   node scripts/desk/tu-art.mjs year                                            把「走一年」四十张季节图的描述并进 tu.json
//   node scripts/desk/tu-art.mjs yao                                             把六爻走一遍每卦一张的画面描述并进 tu.json(描述改过、图已出的会报出来)
//   node scripts/desk/tu-art.mjs export                                          选定的导成 JPEG(长边 1200)→ public/desk/v1/art/<书>/tu-<键>.jpg
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { saveTu } from './mingli-tu.mjs'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SPEC = path.join(ROOT, 'scripts/authored/desk-art/tu.json'), DIR = path.join(ROOT, 'scripts/.cache/desk-art/tu')
const spec = JSON.parse(fs.readFileSync(SPEC, 'utf8'))
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf(n); return i < 0 ? d : argv[i + 1] }
const png = (k) => path.join(DIR, k + '.png')
fs.mkdirSync(DIR, { recursive: true })

const pre = 'Chinese ink-wash painting with light translucent color washes (淡彩水墨): soft ink lines and wet brush gradients, tinted with pale mineral blue-green, warm ochre and a touch of cinnabar; warm off-white rice-paper ground; airy, luminous, lots of breathing space. '
const post = ' Everything belongs to ancient China. Layout: landscape 3:2; the scene fills the whole width with the main subject clearly readable at small size, and all four edges dissolve softly into blank rice paper. No text, letters, numerals, seals, signatures or frames anywhere in the picture; no human faces, and any people are small, seen from behind or far away.'
if (argv[0] === 'year') {   // 「走一年」四十张季节图(组包 year,规格 §6.19):画面描述取自 desk-learn/year.json,记进 tu.json(year: true,不进正文旁的图)
  const { seasonArt } = await import('./mingli-learn.mjs')
  let n = 0
  for (const y of JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/authored/desk-learn/year.json'), 'utf8'))) y.seasons.forEach((x, i) => {
    const b = x.basis[0], k = seasonArt(y.gan, i)
    spec[k] = { book: 'qiongtong', ch: b.ch || '甲乙丙丁戊己庚辛壬癸'.indexOf(y.gan) + 2, seg: b.seg, k: b.k, title: x.title, say: x.say, prompt: pre + x.scene.trim() + post, basis: x.basis.map((z) => z.k), year: true }; n++
  })
  fs.writeFileSync(SPEC, JSON.stringify(spec, null, 1) + '\n'); console.log('季节图', n)
}
if (argv[0] === 'yao') {    // 六爻走一遍,一卦一张(读法包 yao,规格 §6.20):画面描述取自 desk-learn/yao.json
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/authored/desk-learn/yao.json'), 'utf8')), redo = []
  for (const x of list) {
    const k = `yao-${x.ch}`, prompt = pre + x.scene.trim() + post
    if (spec[k] && spec[k].prompt !== prompt && fs.existsSync(png(k))) redo.push(k)
    spec[k] = { book: 'yijing', ch: x.ch, seg: x.steps[0].seg, k: x.steps[0].k, title: x.title, say: x.caption, prompt, yao: true }
  }
  fs.writeFileSync(SPEC, JSON.stringify(spec, null, 1) + '\n'); console.log('六爻图', list.length, redo.length ? '描述改过、要重画的 ' + redo.join(',') : '')
}
if (argv[0] === 'export') {
  for (const [k, s] of Object.entries(spec)) {
    if (!fs.existsSync(png(k)) || s.drop) continue
    const d = path.join(ROOT, 'public/desk/v1/art', s.book); fs.mkdirSync(d, { recursive: true })
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1200', png(k), '--out', path.join(d, `tu-${k}.jpg`)], { stdio: 'ignore' })
    console.log(k)
  }
}
if (argv[0] === 'gen') {
  const line = +opt('--line', 99), only = opt('--only')?.split(',')
  const quota = () => parseFloat(execFileSync('bash', [path.join(ROOT, 'scripts/desk/codex-quota.sh')]).toString())
  const jobs = Object.keys(spec).filter((k) => (only ? only.includes(k) : !fs.existsSync(png(k))))
  let stop = '', i = 0
  const one = (k) => new Promise((res) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tuart-'))
    fs.writeFileSync(path.join(tmp, 'prompt.txt'), spec[k].prompt)
    const ref = k.match(/^(nian-[a-z]+)-[234]$/)?.[1]      // 走一年:后三季照第一季那张画,同一样东西、同一处地方
    const useRef = ref && fs.existsSync(png(ref + '-1')); if (useRef) fs.copyFileSync(png(ref + '-1'), path.join(tmp, 'ref.png'))
    const ins = (useRef ? 'ref.png in the current directory is the same subject and place in early spring: pass it to the image generation tool as the reference image, and keep the same main subject, viewpoint, composition and painting style, changing only the season and condition as the prompt says. ' : '') + 'Use your image generation tool to create exactly ONE image from the prompt in prompt.txt (use it verbatim), landscape 3:2, 1536x1024, and save it in the current directory as out.png. Do not read any other files, do not search the web. When finished, print only the absolute path of out.png.'
    const p = spawn('codex', ['exec', '--skip-git-repo-check', '-C', tmp, '-s', 'workspace-write', ins], { stdio: ['ignore', 'pipe', 'pipe'] })
    let log = '', seen = '', since = 0; const out = path.join(tmp, 'out.png')
    p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d))
    const w = setInterval(() => { try { const st = fs.statSync(out); if (st.size < 1e5) return; const s = `${st.size}:${st.mtimeMs}`; if (s !== seen) { seen = s; since = Date.now() } else if (Date.now() - since > 25000) p.kill('SIGTERM') } catch {} }, 3000)
    const t = setTimeout(() => p.kill('SIGKILL'), 12 * 60e3)
    p.on('close', () => { clearInterval(w); clearTimeout(t)
      const ok = fs.existsSync(out); if (ok) fs.copyFileSync(out, png(k))
      else if (/usage limit|rate limit|quota|429/i.test(log)) stop = '额度 / 限流'
      console.log(ok ? 'OK' : 'FAIL', k, ok ? '' : log.slice(-200).replace(/\n/g, ' ')); fs.rmSync(tmp, { recursive: true, force: true }); res(ok) })
  })
  await Promise.all(Array.from({ length: +opt('--concurrency', 2) }, async () => {
    while (i < jobs.length && !stop) { const k = jobs[i++]; await one(k); const q = quota(); console.log('额度', q); if (q >= line) stop = `到 ${line}% 线` }
  }))
  console.log('停', stop || '全部出完', '已有', Object.keys(spec).filter((k) => fs.existsSync(png(k))).length, '/', Object.keys(spec).length)
}
if (argv[0] === 'merge') {   // 出好的图按落点并进 desk-tu 真源(已有的只更新题与说明)
  const books = opt('--books')?.split(',')
  for (const [k, s] of Object.entries(spec)) {
    if (!fs.existsSync(png(k)) || s.drop || s.year || (books && !books.includes(s.book))) continue
    const f = path.join(ROOT, `scripts/authored/desk-tu/${s.book}.json`), d = JSON.parse(fs.readFileSync(f, 'utf8'))
    const e = { ch: s.ch, seg: s.seg, k: s.k, title: s.title, kind: 'art', say: s.say, art: k, basis: s.basis, fixed: '新画' }
    const i = d.tu.findIndex((t) => t.art === k)
    if (i >= 0) d.tu[i] = e
    else { const j = d.tu.findIndex((t) => t.ch > s.ch || (t.ch === s.ch && t.seg >= s.seg)); d.tu.splice(j < 0 ? d.tu.length : j, 0, e) }   // 同一段里插图排在结构图前面
    fs.writeFileSync(f, saveTu(s.book, d))
    console.log(k, i >= 0 ? '更新' : '并入')
  }
}
