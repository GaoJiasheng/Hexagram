// 章题异体字归正(一次性订正脚本,2026-12-06)
//
// 用法:node scripts/fix-chapter-title-variants.mjs [--dry]
//
// 背景:底本(四库全书本、清刻本)的篇题常写异体 / 俗字(䨇 㸔 㽞 𤣥 蚘 䓨……),落到站内目录、
// 搜索结果、分享卡上就是生僻方块字。映射表在 scripts/lib/title-variants.mjs,管线已在「章题落盘处」
// (fetch-corpus.mjs 的 chapters.push)同步作用,重跑抓取不会被覆盖。
//
// 为什么不重抓:CLAUDE.md「工程上踩过的坑」——整站重抓会把管线后来的改动一并带进旧书(踩过两次),
// **改字一类的全局订正走映射脚本直接改生成物**。与 t2s 保留繁体原字那次同一做法。
//
// 只改 src/data/<组>/classics/<书>.json 的 chapters[].title,**正文(paragraphs)一个字不动**;
// 幂等,可重复跑。改完打印逐条前后对照与总处数。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { TITLE_VARIANTS, normalizeTitle } from './lib/title-variants.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DRY = process.argv.includes('--dry')
const CHARS = Object.keys(TITLE_VARIANTS)
const countHits = (s) => [...s].filter((c) => CHARS.includes(c)).length

const DATA = path.join(ROOT, 'src/data')
let files = 0, titles = 0, hits = 0

for (const d of fs.readdirSync(DATA, { withFileTypes: true })) {
  if (!d.isDirectory()) continue
  const dir = path.join(DATA, d.name, 'classics')
  if (!fs.existsSync(dir)) continue
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const fp = path.join(dir, f)
    const raw = fs.readFileSync(fp, 'utf8')
    const json = JSON.parse(raw)
    let changed = 0
    for (const c of json.chapters || []) {
      if (!c.title) continue
      const next = normalizeTitle(c.title)
      if (next === c.title) continue
      hits += countHits(c.title)
      titles++
      changed++
      console.log(`${d.name}/${f.replace(/\.json$/, '')} #${c.no}`)
      console.log(`  - ${c.title}`)
      console.log(`  + ${next}`)
      c.title = next
    }
    if (!changed) continue
    files++
    // 按原文件的缩进写回(各生成物缩进不一:一格 / 两格),否则一处订正带出整份文件的 diff
    const indent = /^\{\n( +)"/.exec(raw)?.[1]?.length ?? 2
    if (!DRY) fs.writeFileSync(fp, JSON.stringify(json, null, indent) + '\n')
  }
}

console.log(`\n${DRY ? '[dry] ' : ''}共 ${files} 个文件 · ${titles} 条章题 · ${hits} 处异体字`)
