// 私藏书:版权期内、只给管理员读的书(2026-12-11 起,第一本《千里命稿》)。
//
// ══ 三条不能破的边 ══
// 1. 正文**不进公开仓库**:真源在 `private/<组>/<slug>/`(整个 `private/` 已 gitignore),
//    本脚本只把它转成 `public/content/private/<组>/<slug>/`(public/content 也是 gitignore 的构建产物)。
//    仓库是公开的(GitHub),这一条破了等于把全书发到网上。
// 2. **只过边缘闸**:`functions/_middleware.js` 对非管理员把 `/content/private/*` 与页面路径回 404。
// 3. **不进 App 包、不进任何公共索引**:`ship-ios.sh` 打包前删 `dist/content/private`;
//    数据不在 `src/data`、书不在 texts.json,搜索 / sitemap / og / llms.txt / 书目 / 书桌包天然够不着。
//
// ══ 真源格式 ══
// private/<组>/<slug>/meta.json   { "title", "author", "era", "note", "t2s": true|false }
// private/<组>/<slug>/source.txt  UTF-8 纯文本:
//   `# 章名`  另起一章(之前若有无章名的文字,归入「卷首」)
//   `## 小标题` 章内小标题(渲染成小标题段)
//   其余非空行一行一段;空行忽略
//
// 产物:index.json = { title, author, era, note, chapters: [{ title, n }] };<章号>.json = { title, paras: [{t, h?}] }
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(ROOT, 'private')
const OUT = path.join(ROOT, 'public/content/private')

fs.rmSync(OUT, { recursive: true, force: true })
if (!fs.existsSync(SRC)) { console.log('private assets: 无私藏书(private/ 不存在)'); process.exit(0) }

let t2s = null
const SAFE = /^[a-z0-9-]+$/
let nBooks = 0
for (const group of fs.readdirSync(SRC).filter((d) => SAFE.test(d))) {
  for (const slug of fs.readdirSync(path.join(SRC, group)).filter((d) => SAFE.test(d))) {
    const dir = path.join(SRC, group, slug)
    const srcFile = path.join(dir, 'source.txt')
    if (!fs.existsSync(srcFile)) continue
    const meta = fs.existsSync(path.join(dir, 'meta.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')) : {}
    let text = fs.readFileSync(srcFile, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n')
    if (meta.t2s) {
      t2s ??= (await import('./lib/wikisource.mjs')).t2s
      text = t2s(text)
    }
    const chapters = []
    let cur = null
    for (const raw of text.split('\n')) {
      const line = raw.trim()
      if (!line) continue
      const h1 = /^#\s+(.+)$/.exec(line)
      if (h1 && !line.startsWith('##')) { cur = { title: h1[1].trim(), paras: [] }; chapters.push(cur); continue }
      if (!cur) { cur = { title: '卷首', paras: [] }; chapters.push(cur) }
      const h2 = /^##\s+(.+)$/.exec(line)
      cur.paras.push(h2 ? { t: h2[1].trim(), h: 1 } : { t: line })
    }
    const kept = chapters.filter((c) => c.paras.length)
    if (!kept.length) { console.warn(`private assets: ${group}/${slug} 没有正文,跳过`); continue }
    const out = path.join(OUT, group, slug)
    fs.mkdirSync(out, { recursive: true })
    kept.forEach((c, i) => fs.writeFileSync(path.join(out, `${i + 1}.json`), JSON.stringify(c)))
    const index = {
      title: meta.title || slug, author: meta.author || '', era: meta.era || '', note: meta.note || '',
      chapters: kept.map((c) => ({ title: c.title, n: c.paras.filter((p) => !p.h).length })),
    }
    fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index))
    nBooks++
    console.log(`private assets: ${group}/${slug} ${kept.length} 章 / ${kept.reduce((s, c) => s + c.paras.length, 0)} 段`)
  }
}
if (!nBooks) console.log('private assets: 无私藏书')
