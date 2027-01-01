// 逐章字数表要与现有原文一致(加书、改原文后重跑 node scripts/gen-book-sizes.mjs)
import fs from 'node:fs'
import path from 'node:path'
import { computeChapterSizes, serialize, SIZES_PATH } from './chapter-sizes.mjs'

export default function check({ ROOT, err, info }) {
  const now = computeChapterSizes(ROOT)
  const f = path.join(ROOT, SIZES_PATH)
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== serialize(now)) err(`${SIZES_PATH} 与原文对不上:重跑 node scripts/gen-book-sizes.mjs`)
  for (const [k, v] of Object.entries(now)) v.c.forEach((n, i) => { if (!n) err(`${k} 第 ${i + 1} 章原文字数为 0`) })
  // 书桌随 App 带的那一份(scripts/desk/build-study-sizes.mjs)
  const desk = path.join(ROOT, 'apps/desk/Desk/Model/study-sizes.json')
  if (fs.existsSync(desk) && JSON.stringify(JSON.parse(fs.readFileSync(desk, 'utf8')).sizes) !== JSON.stringify(now)) err('书桌的 study-sizes.json 旧了:重跑 node scripts/desk/build-study-sizes.mjs')
  info(`逐章字数: ${Object.keys(now).length} 种,${Object.values(now).reduce((n, v) => n + v.c.length, 0)} 章`)
}
