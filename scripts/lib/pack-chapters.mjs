// 把一本书的逐章内容合成若干小包(白话、详注共用;2026-12-28)。
// 起因:一章一个文件时,单这两样就占 7486 个,整站 1.7 万个,离托管平台单次部署 2 万个的上限不远。
// 一书一包又太大(三命通会 2 万 KB),所以按章序把相邻的章凑到约 PACK_BYTES 一包;单章就超过的自成一包。
// 文件名带内容哈希,由清单(manifest.json / xiangzhu/index.json)指路:内容不变名字不变,变了旧缓存自然作废。
import { createHash } from 'node:crypto'

export const PACK_BYTES = 128 * 1024   // 压缩前;gzip 后约 45 KB

/** 章键排序:「3」「10」「2-7」都按数字比。 */
export const byChapter = (a, b) => {
  const x = String(a).split('-').map(Number), y = String(b).split('-').map(Number)
  return (x[0] - y[0]) || ((x[1] ?? -1) - (y[1] ?? -1))
}

/** entries: [[章键, 内容]…] → [{ keys, json, hash }];一包的内容是 { 章键: 内容 }。 */
export function packChapters(entries, limit = PACK_BYTES) {
  const packs = []
  let cur = [], size = 0
  const flush = () => {
    if (!cur.length) return
    const json = `{${cur.map(([k, s]) => `${JSON.stringify(String(k))}:${s}`).join(',')}}`
    packs.push({ keys: cur.map(([k]) => String(k)), json, hash: createHash('sha256').update(json).digest('hex').slice(0, 10) })
    cur = []; size = 0
  }
  for (const [k, v] of [...entries].sort((a, b) => byChapter(a[0], b[0]))) {
    const s = JSON.stringify(v), n = Buffer.byteLength(s)
    if (cur.length && size + n > limit) flush()
    cur.push([k, s]); size += n
  }
  flush()
  return packs
}
