// 紫微斗数「十二宫安星」(/mingli/ziwei/anxing)的校验闸。
//   · 规则表 src/data/mingli/ziwei-anxing.json:id 唯一、step 自 1 连续;source 只许「本书」「通行法」;
//     「本书」的 kw 与 quotes[*].kw 须为所指章第 p 段原文精确子串;「通行法」的 kw 必须为 null(书里没有就不许挂原文冒充)
//   · what ≤ 40 字;规则表里不许出现断语字样(铁律:只排结构,不作断语)
//   · 引擎 src/features/shared/ziwei/anxing.js 走全部 60 年干支 × 若干月日时 × 男女:每步的 ruleId 都在表里、
//     qk 都能在该条 quotes 里找到(按局安紫微例外:歌诀只举了头几日,查不到就退回规则本身)
//   · 异文读法 variants(目前只魁钺一条,引擎只认 kuiyue):id / label 齐、what ≤ 40 字无断语;lines 的键须是该条 quotes 的键、
//     他本那句与本书那句等长而不同;place 按年干、先魁后钺两个地支,且 place 覆盖的年干恰是 lines 那几句所管的年干;
//     魁钺歌诀的生肖逐句对落宫——本书各句对引擎默认结果、他本各句对传入该读法后的结果(用到的那一步须记 step.variant);
//     defaultOn(页面开关默认开)至多一组、只许布尔——引擎默认仍照本书,夹具的默认结果不随它变
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const VERDICT_RE = /(吉|凶|祸|贵乡|贵方|主贵|富贵|夭|寿|灾|科甲|主科)/
// 魁钺歌诀里的生肖 → 地支(「免」是底本讹字,当作「兔」)
const ANIMAL = { 鼠: '子', 牛: '丑', 虎: '寅', 兔: '卯', 免: '卯', 龙: '辰', 蛇: '巳', 马: '午', 羊: '未', 猴: '申', 鸡: '酉', 狗: '戌', 猪: '亥' }
const animals = (s) => [...s].filter((c) => ANIMAL[c]).map((c) => ANIMAL[c]).join('')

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
    const vids = new Set()
    if ((r.variants || []).filter((v) => v.defaultOn).length > 1) err(`${who}: defaultOn 至多一组(页面开关只有一个)`)
    for (const v of r.variants || []) {
      const vw = `${who} variants.${v.id}`
      if (r.id !== 'kuiyue') err(`${vw}: 引擎只认魁钺的异文读法,别的规则加 variants 先改引擎`)
      if (!v.id || vids.has(v.id)) err(`${vw}: id 缺或重复`)
      vids.add(v.id)
      if (!v.label) err(`${vw}: 缺 label`)
      if (v.defaultOn !== undefined && typeof v.defaultOn !== 'boolean') err(`${vw}: defaultOn 只许 true / false`)
      if (!v.what || v.what.length > 40) err(`${vw}: what 缺或超过 40 字`)
      for (const f of [v.what, v.label, ...Object.values(v.lines || {})]) if (f && VERDICT_RE.test(f)) err(`${vw}: 有断语字样「${f.match(VERDICT_RE)[0]}」`)
      if (!v.lines || !Object.keys(v.lines).length) err(`${vw}: 缺 lines(他本那几句)`)
      for (const [k, line] of Object.entries(v.lines || {})) {
        const book = r.quotes?.[k]?.kw
        if (!book) err(`${vw}.lines.${k}: 该条 quotes 里没有这个键`)
        else if (line === book || line.length !== book.length) err(`${vw}.lines.${k}: 他本「${line}」须与本书「${book}」等长而不同`)
      }
      for (const [g, zs] of Object.entries(v.place || {})) {
        if (!'甲乙丙丁戊己庚辛壬癸'.includes(g) || g.length !== 1) err(`${vw}.place: 「${g}」不是天干`)
        if (!Array.isArray(zs) || zs.length !== 2 || zs.some((z) => z.length !== 1 || !'子丑寅卯辰巳午未申酉戌亥'.includes(z))) err(`${vw}.place.${g}: 须为先魁后钺两个地支`)
      }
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

  // 魁钺:歌诀生肖逐句对落宫(本书 × 默认;他本 × 传入读法)
  const ky = byId.get('kuiyue')
  let nVar = 0
  const kyOf = (res) => {
    const at = (name) => res.palaces.find((p) => p.stars.some((s) => s.name === name))?.zhi
    return { got: at('天魁') + at('天钺'), step: res.steps.find((s) => s.ruleId === 'kuiyue') }
  }
  for (let i = 0; i < 10; i++) {
    const inp = { yearGan: GAN[i], yearZhi: ZHI[i], month: 1, day: 1, hour: 0, gender: '男' }
    const d = kyOf(anxing(inp))
    const bookLine = ky.quotes?.[d.step.qk]?.kw || ''
    if (animals(bookLine).slice(-2) !== d.got) err(`${tag} kuiyue: ${GAN[i]}年本书「${bookLine}」与默认落宫 ${d.got} 不合`)
    if (d.step.variant) err(`${tag} kuiyue: 不传读法时 ${GAN[i]}年的步骤不该带 variant`)
    for (const v of ky.variants || []) {
      const x = kyOf(anxing(inp, { variants: { kuiyue: v } }))
      const line = v.lines?.[x.step.qk]
      const over = v.place?.[GAN[i]]
      if (!!line !== !!over) err(`${tag} kuiyue ${v.id}: ${GAN[i]}年 lines 与 place 不同管(一个有一个没有)`)
      const want = line ? animals(line).slice(-2) : d.got
      if (x.got !== want) err(`${tag} kuiyue ${v.id}: ${GAN[i]}年${line ? `他本「${line}」` : '(同本书)'}应落 ${want},引擎得 ${x.got}`)
      if (!!x.step.variant !== !!over || (over && x.step.variant !== v.id)) err(`${tag} kuiyue ${v.id}: ${GAN[i]}年步骤的 variant 标记不对`)
      if (over) nVar++
    }
  }
  for (const id of ids) if (!seen.has(id)) err(`${tag}: 规则 ${id} 引擎从未用到`)
  const tx = D.rules.filter((r) => r.source === '通行法').map((r) => r.name)
  const nv = D.rules.reduce((a, r) => a + (r.variants?.length || 0), 0)
  info(`${tag}: ${D.rules.length} 条规则(通行法 ${tx.length}:${tx.join('、')})· ${nQuote} 句分句原文 · 异文读法 ${nv} 组(${nVar} 个年干另落)· 引擎 ${n} 盘逐步对表`)
}
