// 名句集闸:库里的 src/data/mingju.json 必须与 build-mingju 当下的生成结果逐字一致,且没有条目因不再是原文子串而被剔。
// 来由(2026-12-07):10 月古文课本替换后,约 35 条课本篇选目(scripts/authored/mingju-extra/guwen.json)已非正文子串,
// 库里的 mingju.json 却一直没重生成——页面上挂着与正文不符的「名句」、重跑 build-mingju 又会丢条。
// 修法:改选目为现正文精确子串(连同 seg)→ node scripts/build-mingju.mjs --write。
import fs from 'node:fs'
import path from 'node:path'
import { buildMingju, serializeMingju } from './mingju-build.mjs'

export default function check({ ROOT, err, info }) {
  const f = path.join(ROOT, 'src/data/mingju.json')
  const { items, bad } = buildMingju(ROOT)
  for (const e of bad) err(`名句集:${e.corpus}/${e.slug} 第 ${e.ch} 章「${e.q.slice(0, 16)}」已不是该章原文子串(改选目 / 来源,再跑 build-mingju --write)`)
  const want = serializeMingju(items)
  const got = fs.readFileSync(f, 'utf8')
  if (want !== got) {
    const cur = JSON.parse(got)
    const key = (e) => `${e.corpus}/${e.slug}/${e.ch}/${e.q}`
    const a = new Set(cur.map(key)), b = new Set(items.map(key))
    const miss = items.filter((e) => !a.has(key(e))).length, extra = cur.filter((e) => !b.has(key(e))).length
    err(`名句集:src/data/mingju.json 与 build-mingju 生成结果不一致(库 ${cur.length} 条 / 生成 ${items.length} 条;库缺 ${miss}、库多 ${extra},其余为字段或次序差)——跑 node scripts/build-mingju.mjs --write`)
    return
  }
  info(`名句集: ${items.length} 条与 build-mingju 生成结果一致`)
}
