#!/usr/bin/env node
// 可选头像:描述在 scripts/authored/avatars.json,图由本机 Codex 出。
//   node scripts/gen-avatars.mjs gen [--only a,b] [--concurrency 6] [--line 95]   没出过的逐张出(Codex 周额度到线即停)
//   node scripts/gen-avatars.mjs sheet <out.html>                                  大图 + 22px 圆样并排,人眼挑
//   node scripts/gen-avatars.mjs export                                            落 public/avatars/<key>.webp(256²)+ src/features/auth/avatarPaintings.json
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIR = path.join(ROOT, 'scripts/.cache/avatars')
const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/authored/avatars.json'), 'utf8'))
const argv = process.argv.slice(2)
const opt = (n, d) => { const i = argv.indexOf(n); return i < 0 ? d : argv[i + 1] }
const png = (k) => path.join(DIR, `${k}.png`)
fs.mkdirSync(DIR, { recursive: true })

if (argv[0] === 'gen') {
  const only = opt('--only')?.split(','); const line = Number(opt('--line', 95))
  const quota = () => parseFloat(execFileSync('bash', [path.join(ROOT, 'scripts/desk/codex-quota.sh')]).toString())
  const jobs = spec.items.filter((x) => (only ? only.includes(x.key) : !fs.existsSync(png(x.key))))
  let i = 0; let stop = ''
  const one = (x) => new Promise((res) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-')); const out = path.join(tmp, 'out.png')
    fs.writeFileSync(path.join(tmp, 'prompt.txt'), spec._style.replace('{scene}', x.scene).replace('{bg}', spec._bg[x.bg]))
    const ins = 'Use your image generation tool to create exactly ONE image from the prompt in prompt.txt (use it verbatim), square 1024x1024, and save it in the current directory as out.png. Do not read any other files, do not search the web. When finished, print only the absolute path of out.png.'
    const p = spawn('codex', ['exec', '--skip-git-repo-check', '-C', tmp, '-s', 'workspace-write', ins], { stdio: ['ignore', 'pipe', 'pipe'] })
    let log = ''; let seen = ''; let since = 0
    p.stdout.on('data', (d) => { log += d }); p.stderr.on('data', (d) => { log += d })
    const w = setInterval(() => { try { const st = fs.statSync(out); if (st.size < 5e4) return; const s = `${st.size}:${st.mtimeMs}`; if (s !== seen) { seen = s; since = Date.now() } else if (Date.now() - since > 15000) p.kill('SIGTERM') } catch { /* 还没出 */ } }, 2000)
    const t = setTimeout(() => p.kill('SIGKILL'), 10 * 60e3)
    p.on('close', () => {
      clearInterval(w); clearTimeout(t)
      const ok = fs.existsSync(out); if (ok) fs.copyFileSync(out, png(x.key))
      else if (/usage limit|rate limit|quota|429/i.test(log)) stop = '额度 / 限流'
      console.log(ok ? 'OK' : 'FAIL', x.key, ok ? '' : log.slice(-200).replace(/\n/g, ' ')); fs.rmSync(tmp, { recursive: true, force: true }); res()
    })
  })
  await Promise.all(Array.from({ length: Number(opt('--concurrency', 6)) }, async () => {
    while (i < jobs.length && !stop) { await one(jobs[i++]); if (quota() >= line) stop = `到 ${line}% 线` }
  }))
  console.log('停', stop || '全部出完', '已有', spec.items.filter((x) => fs.existsSync(png(x.key))).length, '/', spec.items.length, '额度', quota())
}
if (argv[0] === 'sheet') {
  const only = opt('--only')?.split(',')
  const cells = spec.items.filter((x) => fs.existsSync(png(x.key)) && (!only || only.includes(x.key))).map((x) => `<figure><img class=a src="file://${png(x.key)}"><img class=b src="file://${png(x.key)}"><figcaption>${x.label} ${x.key}</figcaption></figure>`).join('')
  fs.writeFileSync(argv[1], `<meta charset=utf8><style>body{margin:12px;background:#faf7ee;display:grid;grid-template-columns:repeat(8,1fr);gap:10px;font:12px sans-serif}figure{margin:0}img{border-radius:50%}.a{width:120px}.b{width:22px;margin-left:4px}</style>${cells}`)
}
if (argv[0] === 'export') {
  const dst = path.join(ROOT, 'public/avatars'); fs.mkdirSync(dst, { recursive: true })
  const list = spec.items.filter((x) => fs.existsSync(png(x.key)))
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-'))
  for (const x of list) {
    let src = png(x.key)
    if (x.pad) {   // 主体略贴边的:外面补一圈同色底
      const w = Number(execFileSync('sips', ['-g', 'pixelWidth', src]).toString().match(/pixelWidth: (\d+)/)[1]); const n = String(Math.round(w * 1.12))
      src = path.join(tmp, `${x.key}.png`)
      execFileSync('sips', ['-p', n, n, '--padColor', x.pad, png(x.key), '--out', src], { stdio: 'ignore' })
    }
    execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '256', '256', src, '-o', path.join(dst, `${x.key}.webp`)])
  }
  fs.rmSync(tmp, { recursive: true, force: true })
  fs.writeFileSync(path.join(ROOT, 'src/features/auth/avatarPaintings.json'), `${JSON.stringify(list.map(({ key, label, off }) => (off ? { key, label, off } : { key, label })))}\n`)
  console.log('头像', list.length)
}
