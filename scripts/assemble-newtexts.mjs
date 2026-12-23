// 一次性装配脚本:把并发 workflow 产出(传习录/孝经/四十二章经 译注延)合并进数据文件。
// 用法: node scripts/assemble-newtexts.mjs <result.json>
// 产出:
//   - scripts/authored/<corpus>-translations.json  (合并新书 slug,章号→段译数组)
//   - src/data/<corpus>/zhushi-anchored/<slug>.json (锚定注疏,章号→局部段下标→条目)
//   - src/data/<corpus>/yanyi.json                  (合并新书 slug,章号→延伸段)
// 校验(对齐 check-data):term 须为原文子串(否则弃)、note≤40字(句读处截断)、同段锚点不重叠(重叠弃)、剔 ref。
// 区间单元(start/end):译文按 start+i 落位;zhushi 局部段下标 +start 还原全局。原文严禁改,只读取以校验 term。
import { validPunctuated } from './lib/punct-layer.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { t2s } from './lib/wikisource.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const resultPath = process.argv[2]
if (!resultPath) { console.error('用法: node scripts/assemble-newtexts.mjs <result.json>'); process.exit(1) }

const raw = JSON.parse(fs.readFileSync(resultPath, 'utf8'))
const units = Array.isArray(raw) ? raw : raw.result
if (!Array.isArray(units)) { console.error('结果文件无 result 数组'); process.exit(1) }

const SENTINEL = '。，、；：！？「」『』（）·…—'  // 句读截断点

function truncNote(note) {
  const s = t2s(String(note || '')).trim()
  const arr = [...s]
  if (arr.length <= 40) return s
  const head = arr.slice(0, 40)
  for (let i = head.length - 1; i >= 8; i--) {
    if (SENTINEL.includes(head[i])) return head.slice(0, i).join('')  // 截到句读前
  }
  return head.join('')
}

// 读 classics 取原文(校验 term)
const classicsCache = {}
function chapters(corpus, slug) {
  const k = `${corpus}/${slug}`
  if (!classicsCache[k]) classicsCache[k] = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`), 'utf8'))
  return classicsCache[k].chapters
}

// 累积容器:per corpus-slug
const trAcc = {}    // corpus -> slug -> {chNo: [seg...]}
const zhAcc = {}    // corpus -> slug -> {chNo: {globalIdx: [entry...]}}
const yyAcc = {}    // corpus -> slug -> {chNo: [para...]}
const stat = {}
const MERGE = process.argv.includes('--merge')
const touchedRanges = {}   // corpus/slug -> [{no,start,end}]:merge 时只清这些区间里的旧注疏
const _trCache = {}
const existingTr = (corpus) => (_trCache[corpus] ??= (() => { const f = path.join(ROOT, `scripts/authored/${corpus}-translations.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {} })())
const puAcc = {}    // corpus -> slug -> {chNo: {globalIdx: punctuated}}
const drop = { term: 0, note: 0, overlap: 0, punct: 0 }

for (const u of units) {
  const { corpus, book: slug, no, start = 0, data = {} } = u
  const chs = chapters(corpus, slug)
  const chapter = chs.find((c) => c.no === no)
  if (!chapter) { console.warn(`⚠ ${corpus}/${slug} 无第 ${no} 章,跳过单元`); continue }
  const paras = chapter.paragraphs
  const sk = `${corpus}/${slug}`
  stat[sk] ??= { tr: 0, zh: 0, yy: 0, chs: chapter ? chs.length : 0 }

  // 断句层(四库白文):punctuated[i] → 全局段 start+i;过「去标点后逐字相等」才收(scripts/lib/punct-layer.mjs)。
  // 收下的断句本即该段日后的 original(fetch-corpus 合并),所以下面注疏锚点要对着它匹配。
  const punctOf = {}
  if (Array.isArray(data.punctuated)) {
    puAcc[corpus] ??= {}; puAcc[corpus][slug] ??= {}
    const puArr = (puAcc[corpus][slug][no] ??= {})
    data.punctuated.forEach((pu, i) => {
      const g = start + i
      if (g >= paras.length || paras[g].pillars) return
      const t = t2s(String(pu || ''))
      if (validPunctuated(t, paras[g].original)) { puArr[g] = t; punctOf[g] = t; stat[sk].pu = (stat[sk].pu || 0) + 1 }
      else if (t) drop.punct++
    })
  }

  // 译文:tr[i] → 全局段 start+i
  trAcc[corpus] ??= {}; trAcc[corpus][slug] ??= {}
  // --merge 时从既有译文起步,只覆盖本单元 [start..end] 的段(补跑单个切片不伤同章其他切片)
  const trArr = (trAcc[corpus][slug][no] ??= (() => {
    const old = MERGE ? existingTr(corpus)?.[slug]?.[String(no)] : null
    const arr = new Array(paras.length).fill(null)
    if (Array.isArray(old)) old.forEach((t, i) => { if (i < arr.length) arr[i] = t })
    return arr
  })())
  if (MERGE) for (let g = start; g <= (u.end ?? paras.length - 1) && g < paras.length; g++) trArr[g] = null
  ;(touchedRanges[`${corpus}/${slug}`] ??= []).push({ no: String(no), start, end: u.end ?? paras.length - 1 })
  ;(data.translations || []).forEach((t, i) => {
    const g = start + i
    if (g < paras.length && t) { trArr[g] = t2s(String(t)); stat[sk].tr++ }
  })

  // 锚定注疏:局部段下标 +start;校验 term/note/overlap
  zhAcc[corpus] ??= {}; zhAcc[corpus][slug] ??= {}
  for (const [localIdx, entries] of Object.entries(data.zhushi || {})) {
    const g = start + Number(localIdx)
    const orig = punctOf[g] ?? paras[g]?.original
    if (orig == null || !Array.isArray(entries)) continue
    const ranges = []
    const kept = []
    for (const e of entries) {
      const term = t2s(String(e.term || ''))
      if (!term) { drop.term++; continue }
      const idx = orig.indexOf(term)
      if (idx < 0) { drop.term++; continue }
      const note = truncNote(e.note)
      if (!note) { drop.note++; continue }
      const range = [idx, idx + term.length]
      if (ranges.some((r) => range[0] < r[1] && r[0] < range[1])) { drop.overlap++; continue }
      ranges.push(range)
      const out = { term }
      if (e.reading && String(e.reading).trim()) out.reading = String(e.reading).trim()
      out.note = note
      kept.push(out)
    }
    if (kept.length) {
      zhAcc[corpus][slug][no] ??= {}
      zhAcc[corpus][slug][no][String(g)] = kept
      stat[sk].zh += kept.length
    }
  }

  // 延伸:per 章(仅 yanyi 单元)
  if (Array.isArray(data.yanyi) && data.yanyi.length) {
    yyAcc[corpus] ??= {}; yyAcc[corpus][slug] ??= {}
    yyAcc[corpus][slug][no] = data.yanyi.map((p) => t2s(String(p))).filter(Boolean)
    stat[sk].yy++
  }
}

// 写回(合并到既有文件)
function mergeJson(file, mutate) {
  const p = path.join(ROOT, file)
  const cur = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}
  mutate(cur)
  fs.writeFileSync(p, JSON.stringify(cur, null, 2) + '\n')
}

// 默认按 slug **整体覆写**(一本书的所有批次须合成一份 result 一次装配,见 CLAUDE.md 诗经那条教训)。
// --merge:只替换 result 里出现的那几章,其余章原样保留——补译/重译个别章时用
// (2026-09-19 穷通第 4、7 章错位重译、真诠净化后五章重出延伸)。被替换的章是整章替换,不与旧数据逐段混合。
for (const corpus of Object.keys(trAcc)) {
  mergeJson(`scripts/authored/${corpus}-translations.json`, (cur) => {
    for (const [slug, byCh] of Object.entries(trAcc[corpus])) cur[slug] = MERGE ? { ...(cur[slug] || {}), ...byCh } : byCh
  })
}
const touchedCh = {}   // corpus/slug -> Set(章号):merge 模式下,这些章的旧注疏要先清掉(新一轮可能某段不再出注)
for (const u of units) (touchedCh[`${u.corpus}/${u.book}`] ??= new Set()).add(String(u.no))
for (const corpus of Object.keys(zhAcc)) {
  for (const [slug, byCh] of Object.entries(zhAcc[corpus])) {
    const zp = path.join(ROOT, `src/data/${corpus}/zhushi-anchored/${slug}.json`)
    let out = byCh
    if (MERGE && fs.existsSync(zp)) {
      out = JSON.parse(fs.readFileSync(zp, 'utf8'))
      // 只清被重跑的那些段区间里的旧注疏,同章其他切片的注疏原样保留
      for (const r of touchedRanges[`${corpus}/${slug}`] || []) {
        const cur = out[r.no]; if (!cur) continue
        for (const k of Object.keys(cur)) if (Number(k) >= r.start && Number(k) <= r.end) delete cur[k]
      }
      for (const [no, byIdx] of Object.entries(byCh)) out[no] = { ...(out[no] || {}), ...byIdx }
    }
    fs.mkdirSync(path.dirname(zp), { recursive: true })   // 新组第一次装配时目录还没有
    fs.writeFileSync(zp, JSON.stringify(out, null, 2) + '\n')
  }
}
// 断句层恒为合并写入(按段下标填,不整章覆盖):同一章可能分片、也可能只有部分段过了不变式
for (const corpus of Object.keys(puAcc)) {
  mergeJson(`scripts/authored/${corpus}-punct.json`, (cur) => {
    for (const [slug, byCh] of Object.entries(puAcc[corpus])) {
      cur[slug] ??= {}
      for (const [no, byIdx] of Object.entries(byCh)) {
        const n = chapters(corpus, slug).find((c) => String(c.no) === String(no)).paragraphs.length
        const arr = Array.isArray(cur[slug][no]) ? cur[slug][no] : new Array(n).fill(null)
        for (const [g, t] of Object.entries(byIdx)) arr[Number(g)] = t
        cur[slug][no] = arr
      }
    }
  })
}
for (const corpus of Object.keys(yyAcc)) {
  mergeJson(`src/data/${corpus}/yanyi.json`, (cur) => {
    for (const [slug, byCh] of Object.entries(yyAcc[corpus])) cur[slug] = MERGE ? { ...(cur[slug] || {}), ...byCh } : byCh
  })
}

console.log('装配完成。各书统计(译文段/注疏条/延伸章/总章):')
for (const [sk, s] of Object.entries(stat)) console.log(`  ${sk}: 译 ${s.tr} · 注 ${s.zh} · 延 ${s.yy}/${s.chs}` + (s.pu ? ` · 断句 ${s.pu} 段` : ''))
console.log(`丢弃锚点: term未命中 ${drop.term} · note空 ${drop.note} · 区间重叠 ${drop.overlap}` + (drop.punct ? ` · 断句不过不变式 ${drop.punct} 段(保留白文)` : ''))
