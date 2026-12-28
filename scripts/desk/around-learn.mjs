// 六爻走一遍(读法包 yao,只周易)与几本书对着看(读法包 cmp,各书)的装配与闸。规格 docs/desk-reading-spec.md §6.20、§6.21。
// 真源 scripts/authored/desk-learn/yao.json、cmp.json(jobs/around.mjs apply 写入)。两个都是新键,老版 App 不认就略过。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const rd = (n) => { const f = path.join(ROOT, 'scripts/authored/desk-learn', n); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [] }
export const yaoArt = (ch) => `yao-${ch}`
export const CMP_KINDS = ['differ', 'angle', 'copy', 'quote']
let Y, C
/** 周易:每卦 { ch, title, say, shape, steps[{now,turn?,k,seg}], all?, art?, caption? }(图没导出的不写 art / caption)。 */
export function yaoItems() {
  Y ??= rd('yao.json').sort((a, b) => a.ch - b.ch).map(({ scene: _s, caption, ...x }) => {
    const has = fs.existsSync(path.join(ROOT, `public/desk/v1/art/yijing/tu-${yaoArt(x.ch)}.jpg`))
    return { ...x, ...(has ? { art: yaoArt(x.ch), caption } : {}) }
  })
  return Y
}
/** 碰到这本书的几组(整组带上,离线也能看)。 */
export const cmpItems = (id) => (C ??= rd('cmp.json')).filter((x) => x.at.some((a) => a.book === id)).map(({ topic: _t, ...x }) => x)

export function checkAround(pack, book, books) {
  const e = []
  if (pack.yao != null) {
    if (pack.book !== 'yijing') e.push('yao 只给周易')
    const seen = new Set()
    for (const x of pack.yao) {
      const c = book.chapters.find((y) => y.no === x.ch), w = `yao 第 ${x.ch} 卦`
      if (!c?.gua) { e.push(`${w}:不是一卦`); continue }
      if (seen.has(x.ch)) e.push(`${w} 重复`); seen.add(x.ch)
      if (!['line', 'cases'].includes(x.shape) || !x.title || !x.say) e.push(`${w}:形或题缺`)
      if (x.steps?.length !== 6) { e.push(`${w}:须六爻`); continue }
      x.steps.forEach((s, i) => { const g = c.segs[s.seg]; if (g?.line !== i + 1) e.push(`${w}:第 ${i + 1} 爻落点 ${s.seg} 不是这一爻`); if (!g?.o.includes(s.k)) e.push(`${w}:「${s.k}」不在这一爻`); if (!s.now) e.push(`${w}:第 ${i + 1} 爻没有字`) })
    }
  }
  if (pack.cmp != null) for (const x of pack.cmp) {
    const w = `cmp ${x.id}「${x.title}」`
    if (!CMP_KINDS.includes(x.kind)) e.push(`${w}:kind ${x.kind}`)
    if (new Set(x.at.map((a) => a.book)).size < 2) e.push(`${w}:须至少两本书`)
    if (!x.at.some((a) => a.book === pack.book)) e.push(`${w}:与本书无关`)
    for (const a of x.at) { const o = (a.book === pack.book ? book : books(a.book))?.chapters.find((c) => c.no === a.ch)?.segs[a.seg]?.o; if (!o?.includes(a.k)) e.push(`${w}:「${a.k}」不在 ${a.book} ${a.ch}-${a.seg}`) }
  }
  return e
}
