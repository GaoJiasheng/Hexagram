// 白话模块按需加载。
// 构建前由 scripts/build-content-assets.mjs 把 src/data/*/baihua/*.json 按章序合成小包:
//   public/content/baihua/<corpus>/<slug>.<序>-<哈希>.json = { "<章键>": article … }(相邻几章,约 128 KB 一包)
// 前端先取轻量 manifest(章级标题 / featured / pack),打开抽屉或整页时再取这一章所在的包。
// 沿革:一书一文件(最大 7 MB+,太重)→ 2026-08 一章一文件(文件数涨到四千多)→ 2026-12-28 相邻几章一包。
import { manifestLoader, loadChapter } from './chapterPack.js'

const manifest = manifestLoader('/content/manifest.json')
const metaIn = (m, corpus, slug, chapter) => m?.baihua?.[corpus]?.[slug]?.chapters?.[String(chapter)] || null

export const loadBaihuaManifest = () => manifest.get()

export async function getBaihuaMeta(corpus, slug, chapter) {
  return metaIn(await manifest.get(), corpus, slug, chapter)
}

export const loadBaihua = (corpus, slug, chapter) =>
  loadChapter(manifest, (m) => metaIn(m, corpus, slug, chapter)?.pack || null, chapter)

export async function hasBaihua(corpus, slug, chapter) {
  return !!(await getBaihuaMeta(corpus, slug, chapter))
}
