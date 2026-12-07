// 古文观止换标层(scripts/authored/guwen-punct.json,见 scripts/lib/punct-swap.mjs)的数据闸:
//   · 层里每章的订正文本(整章拼接)必须与生成物 classics 该章逐字相等——防有人重抓 / 改生成物后订正丢了或错位
//   (「只动『、』、只换许可标点、去标点逐字相等」三条闸要对着换标前的底本核,在 fetch-corpus 与 guwen-punct-sync 里)
import path from 'node:path'
import fs from 'node:fs'
import { core } from './punct-layer.mjs'

export default function check({ ROOT, err, info, readJson }) {
  const f = path.join(ROOT, 'scripts/authored/guwen-punct.json')
  if (!fs.existsSync(f)) return
  const layer = readJson(f)
  let nCh = 0
  for (const [slug, chs] of Object.entries(layer)) {
    const book = readJson(path.join(ROOT, `src/data/guwen/classics/${slug}.json`))
    for (const [no, paras] of Object.entries(chs)) {
      const c = book.chapters.find((x) => String(x.no) === no)
      if (!c) { err(`换标层 ${slug} 第 ${no} 章:底本无此章`); continue }
      const want = paras.join('')
      const got = c.paragraphs.map((p) => p.original).join('')
      if (want !== got) {
        let i = 0
        while (i < want.length && want[i] === got[i]) i++
        err(`换标层 ${slug} 第 ${no} 章:与生成物不一致(${core(want) === core(got) ? '标点' : '文字'}不同,首处 …${got.slice(Math.max(0, i - 6), i + 6)}…);改层后须跑 node scripts/guwen-punct-sync.mjs --write`)
        continue
      }
      nCh++
    }
  }
  info(`古文换标层: ${nCh} 章与生成物一致`)
}
