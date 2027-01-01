// 书桌「我的书房」用的逐章字数:src/data/chapterSizes.json(网站同一份)+ 书桌的书 → 站内坐标键,随 App 带。
// 没下载的书也要能算进度,所以不从内容包里取。加书、改原文后重跑;闸在 scripts/lib/check-chapter-sizes.mjs。
//   node scripts/desk/build-study-sizes.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
export const DESK_SIZES = 'apps/desk/Desk/Model/study-sizes.json'

const sizes = read('src/data/chapterSizes.json')
const books = {}
for (const b of read('public/desk/v1/manifest.json').books) {
  const keys = []
  for (const { src } of read(`public/desk/v1/${b.file}`).chapters) { const k = `${src.corpus}:${src.slug}`; if (!keys.includes(k)) keys.push(k) }
  for (const k of keys) if (!sizes[k]) throw new Error(`${b.id}: chapterSizes.json 里没有 ${k}`)
  books[b.id] = keys
}
fs.writeFileSync(path.join(ROOT, DESK_SIZES), `{"books":{\n${Object.entries(books).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n},"sizes":{\n${Object.entries(sizes).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}}\n`)
console.log(`→ ${DESK_SIZES}:${Object.keys(books).length} 本 · ${Object.keys(sizes).length} 种`)
