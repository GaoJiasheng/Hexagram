// 紫微斗数「十二宫安星」(/mingli/ziwei/anxing)的校验闸。
//   · 规则表 src/data/mingli/ziwei-anxing.json:id 唯一、step 自 1 连续;source 只许「本书」「通行法」;
//     「本书」的 kw 与 quotes[*].kw 须为所指章第 p 段原文精确子串;「通行法」的 kw 必须为 null(书里没有就不许挂原文冒充)
//   · what ≤ 40 字;规则表里不许出现断语字样(铁律:只排结构,不作断语)
//   · 引擎 src/features/shared/ziwei/anxing.js 走全部 60 年干支 × 若干月日时 × 男女:每步的 ruleId 都在表里、
//     qk 都能在该条 quotes 里找到(按局安紫微例外:歌诀只举了头几日,查不到就退回规则本身)
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const VERDICT_RE = /(吉|凶|祸|贵乡|贵方|主贵|富贵|夭|寿|灾|科甲|主科)/

export default async function check({ ROOT, err, info, readJson }) {
  const tag = '紫微安星'
  const D = readJson(path.join(ROOT, 'src/data/mingli/ziwei-anxing.json'))
  const book = readJson(path.join(ROOT, `src/data/mingli/classics/${D.source.slug}.json`))
  const paraOf = (ch, p) => book.chapters.find((c) => c.no === ch)?.paragraphs[p - 1]?.original
  const ids = new Set()
  let nQuote = 0
  D.rules.forEach((r, i) => {
    const who = `${tag} ${r.id}`
    if (ids.has(r.id)) err(`${who}: id 重复`)
    ids.add(r.id)
    if (r.step !== i + 1) err(`${who}: step 应为 ${i + 1},实为 ${r.step}`)
    if (!r.name || !r.what) err(`${who}: 缺 name / what`)
    if ((r.what || '').length > 40) err(`${who}: what 超过 40 字`)
    for (const f of [r.what, r.note]) if (f && VERDICT_RE.test(f)) err(`${who}: 文字里有断语字样「${f.match(VERDICT_RE)[0]}」`)
    if (r.source === '通行法') {
      if (r.kw !== null) err(`${who}: source 为通行法,kw 必须为 null`)
    } else if (r.source === '本书') {
      const para = paraOf(r.ch, r.p)
      if (!para) err(`${who}: 第 ${r.ch} 章第 ${r.p} 段不存在`)
      else if (!r.kw || !para.includes(r.kw)) err(`${who}: kw「${r.kw}」不在第 ${r.ch} 章第 ${r.p} 段原文里`)
      if (r.kw && VERDICT_RE.test(r.kw)) err(`${who}: kw 里有断语字样`)
    } else err(`${who}: source 只许「本书」或「通行法」,实为「${r.source}」`)
    for (const [k, q] of Object.entries(r.quotes || {})) {
      const para = paraOf(q.ch || r.ch || D.source.ch, q.p)
      if (!para || !para.includes(q.kw)) err(`${who} quotes.${k}: 「${q.kw}」不在第 ${q.p} 段原文里`)
      if (VERDICT_RE.test(q.kw)) err(`${who} quotes.${k}: 有断语字样`)
      nQuote++
    }
  })
  for (const x of D.notCovered || []) if (!x.name) err(`${tag}: notCovered 缺 name`)

  // 引擎每一步都能对上规则表
  const { anxing, GAN, ZHI } = await import(pathToFileURL(path.join(ROOT, 'src/features/shared/ziwei/anxing.js')).href)
  const byId = new Map(D.rules.map((r) => [r.id, r]))
  const seen = new Set()
  const bad = new Set()
  let n = 0
  for (let y = 0; y < 60; y++) {
    for (const [month, leap, day, hour] of [[1, false, 1, 0], [5, true, 17, 7], [12, true, 30, 11], [8, false, (y % 30) + 1, y % 12]]) {
      for (const gender of ['男', '女']) {
        const res = anxing({ yearGan: GAN[y % 10], yearZhi: ZHI[y % 12], month, leap, day, hour, gender })
        n++
        for (const s of res.steps) {
          seen.add(s.ruleId)
          const r = byId.get(s.ruleId)
          if (!r) { bad.add(`步骤 ruleId「${s.ruleId}」不在规则表`); continue }
          if (s.qk != null && s.ruleId !== 'ziwei' && !r.quotes?.[s.qk]) bad.add(`${s.ruleId} 的 qk「${s.qk}」在 quotes 里找不到`)
        }
      }
    }
  }
  for (const m of bad) err(`${tag}: ${m}`)
  for (const id of ids) if (!seen.has(id)) err(`${tag}: 规则 ${id} 引擎从未用到`)
  const tx = D.rules.filter((r) => r.source === '通行法').map((r) => r.name)
  info(`${tag}: ${D.rules.length} 条规则(通行法 ${tx.length}:${tx.join('、')})· ${nQuote} 句分句原文 · 引擎 ${n} 盘逐步对表`)
}
