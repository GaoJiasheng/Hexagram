// 数据校验:独立于抓取逻辑,从磁盘读取生成的数据文件做三层校验。
// 1) 结构:64 卦齐全、字段完整、binary 与上下卦一致、爻题与卦画阴阳互证
// 2) 内容抽查:若干已知原文片段必须存在(防解析错位/繁简事故)
// 3) 卦变自检:互/错/综的推演结果必须命中已知事实(如屯互剥、屯错鼎、屯综蒙)
// 错误 → 退出码 1;译文缺失等只作为信息项报告。

import { core as punctCore } from './lib/punct-layer.mjs'
import { redlineHits } from './lib/redline.mjs'
import { paraRefs } from './lib/para-refs.mjs'
import fs from 'node:fs'
import { validateWidget } from '../src/features/shared/widgets/schema.js'
import { validateMatrixCell, MATRIX_MONTHS } from './lib/mingli-matrix.mjs'
import { validateCase } from './lib/mingli-cases.mjs'
import { scanMisalign } from './lib/align-scan.mjs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { TRIGRAMS, buildHexagramIndex, lineTitle } from './lib/hexagram-table.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// 人读复核过、确认为误报的白话章(A4,2026-09-30):key 形如 dao/daodejing#33,值 {sig, words, at, by, note, advice?}。
// sig 是命中片段的签名(scripts/lib/redline.mjs),章文一改即失效重报;advice 是中医「用药建议句」检查里已复核的命中词。
const rvPath = path.join(ROOT, 'scripts/lib/redline-reviewed.json')
const REDLINE_REVIEWED = fs.existsSync(rvPath) ? JSON.parse(fs.readFileSync(rvPath, 'utf8')) : {}
const errors = []
const infos = []
const warns = []

function err(msg) {
  errors.push(msg)
}
function warn(msg) {
  warns.push(msg)
}

// ---------- 读取 ----------
const hexagrams = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/hexagrams.json'), 'utf8'))
const trigrams = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/trigrams.json'), 'utf8'))

// ---------- 1. 结构校验 ----------
if (hexagrams.length !== 64) err(`卦数应为 64,实为 ${hexagrams.length}`)

const index = buildHexagramIndex()
const byBinary = new Map()
const byId = new Map()

for (const h of hexagrams) {
  const ref = index.find((r) => r.id === h.id)
  if (!ref) {
    err(`未知卦序: ${h.id}`)
    continue
  }
  if (byId.has(h.id)) err(`卦序重复: ${h.id}`)
  byId.set(h.id, h)
  if (byBinary.has(h.binary)) err(`binary 重复: ${h.binary}`)
  byBinary.set(h.binary, h)

  if (h.name !== ref.name) err(`#${h.id} 卦名 ${h.name} 与基准表 ${ref.name} 不符`)
  if (h.binary !== ref.binary) err(`#${h.id} ${h.name} binary ${h.binary} 与基准表 ${ref.binary} 不符`)
  if (!/^[01]{6}$/.test(h.binary)) err(`#${h.id} binary 非法: ${h.binary}`)

  const lower = TRIGRAMS[h.lowerTrigram]
  const upper = TRIGRAMS[h.upperTrigram]
  if (!lower || !upper) err(`#${h.id} 上下卦 key 非法`)
  else if (lower.binary + upper.binary !== h.binary) err(`#${h.id} binary 与上下卦组成不一致`)

  for (const field of ['fullName', 'pinyin', 'summary', 'imagery']) {
    if (!h[field]) err(`#${h.id} ${h.name} 缺 ${field}`)
  }
  for (const field of ['judgment', 'tuan', 'daxiang']) {
    if (!h[field]?.original) err(`#${h.id} ${h.name} 缺 ${field}.original`)
  }
  if (h.summary && h.summary.length > 14) err(`#${h.id} summary 超过 14 字: ${h.summary}`)

  if (!Array.isArray(h.lines) || h.lines.length !== 6) {
    err(`#${h.id} ${h.name} 爻数应为 6`)
    continue
  }
  h.lines.forEach((line, i) => {
    const expected = lineTitle(i + 1, h.binary[i] === '1')
    if (line.title !== expected) err(`#${h.id} ${h.name} 第 ${i + 1} 爻题 ${line.title},按卦画应为 ${expected}`)
    if (!line.original) err(`#${h.id} ${h.name} ${line.title} 缺爻辞`)
    if (!line.xiaoxiang?.original) err(`#${h.id} ${h.name} ${line.title} 缺小象`)
  })

  if (h.id === 1 || h.id === 2) {
    if (!h.extra?.use?.original) err(`#${h.id} ${h.name} 缺用九/用六`)
    if (!h.extra?.wenyan?.length) err(`#${h.id} ${h.name} 缺文言`)
    const expectUse = h.id === 1 ? '用九' : '用六'
    if (h.extra?.use?.title !== expectUse) err(`#${h.id} use.title 应为 ${expectUse}`)
  } else if (h.extra !== null) {
    err(`#${h.id} ${h.name} 不应有 extra`)
  }
}

// ---------- 2. 内容抽查(已知原文片段) ----------
const SPOT_CHECKS = [
  [1, 'judgment', '元亨'],
  [1, 'daxiang', '天行健'],
  [2, 'daxiang', '厚德载物'],
  [2, 'judgment', '利牝马之贞'],
  [3, 'judgment', '利建侯'],
  [15, 'daxiang', '地中有山'],
  [63, 'daxiang', '水在火上'],
]
for (const [id, field, fragment] of SPOT_CHECKS) {
  const h = byId.get(id)
  if (h && !h[field]?.original?.includes(fragment)) {
    err(`抽查失败: #${id} ${h?.name} ${field} 应含「${fragment}」,实为: ${h?.[field]?.original?.slice(0, 30)}`)
  }
}
const h3 = byId.get(3)
if (h3 && !h3.lines[0].original.includes('磐桓')) err('抽查失败: 屯初九应含「磐桓」')
// 繁简转换事故哨兵(经传文件在下方读取后并入)
let corpus = JSON.stringify(hexagrams)

// ---------- 3. 卦变自检 ----------
const flip = (b) => [...b].map((c) => (c === '1' ? '0' : '1')).join('')
const hu = (b) => b.slice(1, 4) + b.slice(2, 5) // 互卦:2,3,4 爻为下卦,3,4,5 爻为上卦
const zong = (b) => [...b].reverse().join('')
const nameOf = (b) => byBinary.get(b)?.name ?? `?${b}`

const DERIVATION_CHECKS = [
  ['互卦', hu, 3, '剥'],
  ['互卦', hu, 1, '乾'],
  ['错卦', flip, 3, '鼎'],
  ['错卦', flip, 1, '坤'],
  ['综卦', zong, 3, '蒙'],
  ['综卦', zong, 11, '否'],
  ['综卦', zong, 1, '乾'],
]
for (const [kind, fn, id, expected] of DERIVATION_CHECKS) {
  const h = byId.get(id)
  if (!h) continue
  const got = nameOf(fn(h.binary))
  if (got !== expected) err(`卦变自检失败: ${h.name} 的${kind}应为 ${expected},实得 ${got}`)
}

// ---------- 4. 经传文件 ----------
const BOOKS = [
  ['xici-shang', 12],
  ['xici-xia', 9], // 维基文库底本按孔颖达九章分;若换底本需同步调整
  ['shuogua', 11],
  ['xugua', 1],
  ['zagua', 1],
]
for (const [key, minChapters] of BOOKS) {
  const file = path.join(ROOT, `src/data/yijing/classics/${key}.json`)
  if (!fs.existsSync(file)) {
    err(`缺经传文件: ${key}.json`)
    continue
  }
  const book = JSON.parse(fs.readFileSync(file, 'utf8'))
  corpus += JSON.stringify(book)
  if (!book.chapters?.length || book.chapters.length < minChapters) {
    err(`${key} 章数 ${book.chapters?.length ?? 0},应不少于 ${minChapters}`)
  }
  for (const c of book.chapters ?? []) {
    if (!c.paragraphs?.length) err(`${key} 第 ${c.no} 章无段落`)
    for (const p of c.paragraphs ?? []) if (!p.original) err(`${key} 第 ${c.no} 章有空段落`)
  }
}

// 繁简转换事故哨兵(覆盖 64 卦 + 经传全文)
for (const bad of ['干道', '干卦', '干元', '遯', '無', '當', '見', '龍']) {
  if (corpus.includes(bad)) err(`正文残留繁体/误转字: ${bad}`)
}

// ---------- 4b. 读经类 corpus(道藏/儒/佛 共用一套;v6 §1.3;v14 §4 书目从 texts.json 派生;v16 §1 泛化) ----------
// 校验某 corpus:章数=texts.json sections、空段、繁体哨兵、译文/延伸覆盖、authorNote。
// status=pending 的书尚未录原文,跳过(不要求 classics 文件)。返回 {meta, data} 供 §7.3 锚注校验复用。
function checkReadingCorpus(label, key, yanyiUnit) {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/${key}/texts.json`), 'utf8'))
  const data = {}
  let str = ''
  for (const t of meta) {
    if (t.status === 'pending') continue
    const file = path.join(ROOT, `src/data/${key}/classics/${t.slug}.json`)
    if (!fs.existsSync(file)) { err(`缺${label}文件: ${t.slug}.json`); continue }
    const book = JSON.parse(fs.readFileSync(file, 'utf8'))
    data[t.slug] = book
    str += JSON.stringify(book)
    if ((book.chapters?.length ?? 0) !== t.sections) err(`${label} ${t.slug} 章数 ${book.chapters?.length ?? 0},应为 ${t.sections}`)
    for (const c of book.chapters ?? []) {
      if (!c.paragraphs?.length) err(`${label} ${t.slug} 第 ${c.no} ${t.sectionUnit}无段落`)
      for (const p of c.paragraphs ?? []) {
        if (!p.original) err(`${label} ${t.slug} 第 ${c.no} ${t.sectionUnit}有空段落`)
        // 管线残文哨兵:正文段不应以 wiki 标记起首(]] [[ | { } = * #,如断行 override_author 漏出的
        // 「]]及其弟子…」),也不应含页脚导航(「上一篇/回目录/下一篇」)。命中即管线漏切,修 fetch-corpus 后重抓。
        else if (/^[\]\[|{}=*#]/.test(p.original) || /回目[录錄]|^(?:上|下)一[篇章卷]/.test(p.original)) {
          err(`${label} ${t.slug} 第 ${c.no} ${t.sectionUnit}残留管线/导航残文: ${p.original.slice(0, 20)}`)
        }
      }
    }
    if (!t.authorNote) err(`${label} ${t.slug} 缺 authorNote 撰人小传`)
  }
  for (const bad of ['遯', '無', '當', '見', '龍', '萬', '隂', '干坤']) {
    if (str.includes(bad)) err(`${label}正文残留繁体/异体/误转字: ${bad}`)
  }
  // 译文覆盖仪表(断点续作依据)
  const trCover = []
  for (const t of meta) {
    const book = data[t.slug]
    if (!book) continue
    const total = book.chapters.reduce((n, c) => n + c.paragraphs.length, 0)
    const done = book.chapters.reduce((n, c) => n + c.paragraphs.filter((p) => p.translation).length, 0)
    trCover.push(`${book.title} ${done}/${total}`)
  }
  if (trCover.length) infos.push(`${label}译文(段): ${trCover.join(' · ')}`)

  // 每章/篇延伸(v13 §2:yanyi.json 人工 registry,脱锚叙述)
  const yanyiPath = path.join(ROOT, `src/data/${key}/yanyi.json`)
  if (fs.existsSync(yanyiPath)) {
    const yanyi = JSON.parse(fs.readFileSync(yanyiPath, 'utf8'))
    const yanyiCover = []
    for (const t of meta) {
      const book = data[t.slug]
      if (!book) continue
      const chapters = yanyi[t.slug] || {}
      for (const [no, paras] of Object.entries(chapters)) {
        const n = Number(no)
        if (!(n >= 1 && n <= t.sections)) err(`${label}延伸 ${t.slug} 章号越界: ${no}`)
        if (!Array.isArray(paras) || !paras.length || paras.some((p) => !p)) err(`${label}延伸 ${t.slug} 第 ${no} 章段落为空`)
      }
      yanyiCover.push(`${book.title} ${Object.keys(chapters).length}/${t.sections}`)
    }
    for (const slug of Object.keys(yanyi)) {
      if (!meta.some((t) => t.slug === slug)) err(`${label}延伸 slug 非书目: ${slug}`)
    }
    if (yanyiCover.length) infos.push(`${label}延伸(${yanyiUnit}): ${yanyiCover.join(' · ')}`)
  }
  return { meta, data }
}

const daoBooks = checkReadingCorpus('道藏', 'dao', '章')
const ruBooks = checkReadingCorpus('儒典', 'ru', '篇')
const foBooks = checkReadingCorpus('释典', 'fo', '品')
const xinBooks = checkReadingCorpus('心学', 'xin', '卷')
const faBooks = checkReadingCorpus('法家', 'fa', '篇')
const moBooks = checkReadingCorpus('墨家', 'mo', '篇')
const bingBooks = checkReadingCorpus('兵家', 'bing', '篇')
const zongBooks = checkReadingCorpus('纵横', 'zong', '篇')
const zhongyiBooks = checkReadingCorpus('中医', 'zhongyi', '篇')
const moulueBooks = checkReadingCorpus('谋略', 'moulue', '篇')
const mingliBooks = checkReadingCorpus('观数', 'mingli', '章')
const mengBooks = checkReadingCorpus('蒙学', 'meng', '节')
const shiBooks = checkReadingCorpus('史部', 'shi', '篇')

// ---------- 3z. 观数(mingli)组版权闸(2026-09-19 立项)----------
// 四部命理典籍里,子平真诠/穷通宝鉴维基文库没有,取殆知阁电子本(scripts/sources/mingli/,
// 详见该目录 SOURCES.md);两书作者均清人,理论上不该混进 20 世纪评注,但殆知阁本无版本说明、
// 来源不可考,须留一道机器闸门防将来再加殆知阁本的书时不小心把仍在版权期内的民国评注也抓了进来。
// 词表覆盖三类已知风险人物(徐乐吾——子平真诠评注者,1948 卒,评注 1936 年成;韦千里/袁树珊——
// 民国命理评注家)及时代标志词(民国纪年、总统/督军等民国政制词、"科学""西历"等现代话语标志)。
// 命中即 error(不是 warn)——这是版权红线,不留"人工复核"的余地。原文一律来自数据管线,
// 若此处报错说明源文件本身混入了不该收的内容,须回到 scripts/corpus/mingli.config.mjs 加
// dropParaRe 等剔除并重跑 fetch-corpus,而不是手改生成物。
{
  const BANNED_WORDS = ['徐乐吾', '乐吾', '徐注', '徐氏曰', '韦千里', '袁树珊', '民国', '总统', '督军', '伍廷芳', '段祺瑞', '张作霖', '黎元洪', '科学', '西历']
  const dir = path.join(ROOT, 'src/data/mingli/classics')
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const book = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
      const text = (book.chapters || []).flatMap((c) => c.paragraphs.map((p) => p.original)).join('')
      // 《子平真诠》专项:殆知阁本出自徐乐吾评注本一系,剥了标签的徐氏增益文字词表扫不出来
      // (2026-09-19 已据三种白文本逐段对校剔除,见 SOURCES.md)。这几处是那批文字的指纹,防回潮。
      if (f === 'zhenquan.json') {
        for (const w of ['约略归纳', '下列五种', '旺衰强弱四字', '滴天髓征义', '参观', '曲直仁寿格']) {
          if (text.includes(w)) err(`观数版权闸 ${f}: 原文命中评注本增益文字的指纹「${w}」——疑剔除规则失效,查 scripts/corpus/mingli.config.mjs 的 dropParaRe/stopParaRe`)
        }
      }
      // 《神峰通考》专项(2026-12-11):维基底本是今人点校本录文,点校者的说明括注(「（原文为…故改。）」「（指…）」
      // 「（本名为…）」)与校改记号(「（误字）[改字]」「［补字］」)已在 config 的 SHENFENG_EDITOR 里逐条剔除 / 还原。
      // 这几种形式是那批文字的指纹,防重抓或改配置后回潮。
      if (f === 'shenfeng.json') {
        for (const w of ['原文为', '故改', '（指', '本名为', '著有《']) {
          if (text.includes(w)) err(`观数版权闸 ${f}: 原文命中点校者括注的指纹「${w}」——疑 SHENFENG_EDITOR 剔除失效,查 scripts/corpus/mingli.config.mjs`)
        }
        const mark = text.match(/（[^（）]{1,2}）[［[]|[［[][^［］[\]]{1,2}[］\]]/)
        if (mark) err(`观数版权闸 ${f}: 原文残留点校校改 / 补字记号「${mark[0]}」——查 scripts/corpus/mingli.config.mjs 的 SHENFENG_EDITOR`)
      }
      // 《命理探原》专项:2026-12-14 起底本换成 1937 年星相研究社订正本(逐页转录,见 SOURCES.md),此前用的殆知阁节本
      // 夹着今人「肖注」(转引 1933 年才出版的《滴天髓阐微》命例与「任氏曰」,再评袁氏「袁批命也仅此而已」)与节本编者的
      // 删节占位(「--见《子平真诠》」「此处省略」「其余不录」「（以上五篇略）」「（式略）」「（图略）」、敏感词过滤留下的星号)。
      // 这几种形式是那批文字的指纹,防有人把节本接回管线。
      // 袁树珊本人是民国人,书里的「按」语、自述与诸序是原书;通用词表在本书只命中三篇序的落款年(「民国八年」「民国四年」)
      // 与自序的「科学昌明」,下面按精确上下文豁免。
      if (f === 'tanyuan.json') {
        for (const w of ['肖注', '任氏曰', '袁批命', '袁知识', '--', '此处省略', '不录', '篇略', '式略', '图略', '*']) {
          if (text.includes(w)) err(`观数版权闸 ${f}: 原文命中今人评注 / 节本编者文字的指纹「${w}」——疑节本文字回潮,查 scripts/corpus/mingli.config.mjs 的 tanyuan 条目(底本应为 scripts/sources/mingli/tanyuan-1937.txt)`)
        }
      }
      // 古义豁免:词表里有两个词在明以前的文言里本有别义,逐条核实后按**精确上下文**豁免
      // (只挖掉这几个确定的串,不放宽词表本身——同一个词换个上下文出现,照样报错)。
      //   · 「中央总统之气」(《三命通会》卷一论纳音):总统=总领统摄,非民国政制词。
      //   · 「丙子科学正闽人」(卷八命例):是「丙子科」+「学正」(明代府州县儒学官)断在一处,非现代「科学」。
      const scanText = ['中央总统之气', '科学正', ...(f === 'tanyuan.json' ? ['民国八年', '民国四年', '科学昌明'] : [])].reduce((t, ok) => t.split(ok).join(''), text)
      for (const w of BANNED_WORDS) {
        if (scanText.includes(w)) err(`观数版权闸 ${f}: 原文命中现代评注痕迹词「${w}」——疑混入 20 世纪评注(仍在版权期内),须从 scripts/corpus/mingli.config.mjs 加剔除规则、重跑 fetch-corpus,而非手改生成物`)
      }
    }
  }
}

// ---------- 4b'+. 观数 · 译文对位探测 ----------
// 装配器只核「译文条数 = 段数」,查不出**整单元错位一段**(2026-09-19 穷通第 4、7 章实测中招:
// 命例碎行把代理带偏,第 i 条译文译的是第 i-1 段)。这里用三条便宜的形状判据兜一道,报 warn 供人看:
// 长正文配空译 / 长正文配过短的译 / 短标题配长译。连着出现几条,基本就是错位。
{
  const dir = path.join(ROOT, 'src/data/mingli/classics')
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const book = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
      const sus = []
      for (const c of book.chapters || []) {
        if (!c.paragraphs.some((p) => p.translation)) continue          // 整章未译,不算
        c.paragraphs.forEach((p, i) => {
          if (p.pillars) return
          const o = [...p.original].length, t = [...(p.translation || '')].length
          if (o >= 25 && t === 0) sus.push(`${c.no}·${i} 正文无译`)
          else if (o >= 25 && t < o * 0.6) sus.push(`${c.no}·${i} 译过短`)
          else if (o <= 8 && t >= 40) sus.push(`${c.no}·${i} 标题配长译`)
        })
      }
      if (sus.length) warn(`观数译文对位 ${f}: ${sus.length} 处形状可疑(疑错位): ${sus.slice(0, 8).join(' · ')}${sus.length > 8 ? ' …' : ''}`)
      // 更强的一道(scripts/lib/align-scan.mjs):原文用字在「邻段译文」里的留存率连续 ≥3 段高于本段 → 整段错位,判 error
      for (const r of scanMisalign(book)) err(`观数译文错位 ${f}: 第 ${r.ch} 章 #${r.from}–${r.to} 译文整体${r.dir > 0 ? '后' : '前'}移一段 —— 重跑该切片(gen-zhuzi-wf --units=${r.ch}:<切片起始段>)并 --merge 装配`)
    }
  }
}

// ---------- 4b''. 观数 · 穷通宝鉴调候矩阵(design-v23 §7)----------
// 每格的取用之干必须挂着原文子串 —— 与 assemble-matrix 共用同一份校验,落盘后的文件仍受它看守。
{
  const mp = path.join(ROOT, 'src/data/mingli/matrix/qiongtong.json')
  const bp = path.join(ROOT, 'src/data/mingli/classics/qiongtong.json')
  if (fs.existsSync(mp) && fs.existsSync(bp)) {
    const matrix = JSON.parse(fs.readFileSync(mp, 'utf8'))
    const book = JSON.parse(fs.readFileSync(bp, 'utf8'))
    const seen = new Set()
    for (const c of matrix.cells || []) {
      const key = `${c.gan}|${c.month}`
      if (seen.has(key)) err(`调候矩阵 ${key}: 重复的格`)
      seen.add(key)
      for (const m of validateMatrixCell(c, book)) err(`调候矩阵 ${key}: ${m}`)
    }
    const total = 10 * MATRIX_MONTHS.length
    if (seen.size && seen.size < total) warn(`调候矩阵: 仅 ${seen.size}/${total} 格`)
    infos.push(`调候矩阵(穷通宝鉴): ${seen.size}/${total} 格 · 标 unsure ${(matrix.cells || []).filter((c) => c.unsure).length}`)
  }
}

// ---------- 4b'''. 观数 · 滴天髓命例走读(design-v23 §7)----------
{
  const cp = path.join(ROOT, 'src/data/mingli/cases/ditiansui.json')
  const bp = path.join(ROOT, 'src/data/mingli/classics/ditiansui.json')
  if (fs.existsSync(cp) && fs.existsSync(bp)) {
    const data = JSON.parse(fs.readFileSync(cp, 'utf8'))
    const book = JSON.parse(fs.readFileSync(bp, 'utf8'))
    const seen = new Set()
    for (const c of data.cases || []) {
      if (c.id !== `${c.ch}-${c.para}`) err(`命例走读 ${c.id}: id 须为「章-段」`)
      if (seen.has(c.id)) err(`命例走读 ${c.id}: 重复`)
      seen.add(c.id)
      for (const m of validateCase(c, book)) err(`命例走读 ${c.id}: ${m}`)
    }
    infos.push(`命例走读(滴天髓阐微): ${seen.size} 例 · ${(data.cases || []).reduce((a, c) => a + c.steps.length, 0)} 步`)
  }
}

// ---------- 4b''''. 观数 · 概念索引(design-v23 §7)----------
// 每个落点挂一个 kw:该章(标题+原文)里确有的字样。指章不凭记忆——kw 查不到就是指错了章。
{
  const cp = path.join(ROOT, 'src/data/mingli/concepts.json')
  if (fs.existsSync(cp)) {
    const data = JSON.parse(fs.readFileSync(cp, 'utf8'))
    const books = {}
    let nLoci = 0
    for (const cl of data.clusters || []) {
      if (!cl.term || !cl.gloss) err(`观数概念 ${cl.term || '(无名)'}: 缺 term/gloss`)
      if (/[吉凶贵贱富贫寿夭祸福]/.test(cl.gloss || '')) err(`观数概念 ${cl.term}: gloss 含断语用字`)
      for (const l of cl.loci || []) {
        nLoci++
        const bp = path.join(ROOT, `src/data/mingli/classics/${l.slug}.json`)
        if (!fs.existsSync(bp)) { err(`观数概念 ${cl.term}: 无此书 ${l.slug}`); continue }
        books[l.slug] ||= JSON.parse(fs.readFileSync(bp, 'utf8'))
        const ch = books[l.slug].chapters.find((c) => c.no === l.ch)
        if (!ch) { err(`观数概念 ${cl.term}: ${l.slug} 无第 ${l.ch} 章`); continue }
        const txt = ch.title + ch.paragraphs.map((p) => p.original).join('')
        if (!l.kw || !txt.includes(l.kw)) err(`观数概念 ${cl.term}: ${l.slug}#${l.ch} 原文中查不到「${l.kw}」`)
      }
    }
    infos.push(`观数概念索引: ${(data.clusters || []).length} 个概念 · ${nLoci} 个落点`)
  }
}

// ---------- 4b⁵. 观数 · 三命通会日时索引(design-v23 §7)----------
// 索引由 gen-sanming-rishi.mjs 生成;这里守住「每格指向的那一段,段首确是这个日柱」——底本重抓后段号若移位,这里会响。
{
  const ip = path.join(ROOT, 'src/data/mingli/matrix/sanming-rishi.json')
  const bp = path.join(ROOT, 'src/data/mingli/classics/sanming.json')
  if (fs.existsSync(ip) && fs.existsSync(bp)) {
    const idx = JSON.parse(fs.readFileSync(ip, 'utf8'))
    const book = JSON.parse(fs.readFileSync(bp, 'utf8'))
    const byNo = new Map(book.chapters.map((c) => [c.no, c]))
    let bad = 0
    for (const c of idx.cells || []) {
      const p = byNo.get(c.ch)?.paragraphs[c.para]
      const head = p ? p.original.replace(/[\s\u3000\uFF0C\u3002\u3001]/g, '').replace(/夘/g, '卯') : ''
      if (!head.startsWith(c.day + '日')) { bad++; if (bad <= 5) err(`三命通会日时索引 ${c.day}日${c.hour}时: 第 ${c.ch} 章第 ${c.para} 段段首不是「${c.day}日」—— 重跑 node scripts/gen-sanming-rishi.mjs`) }
    }
    infos.push(`三命通会日时索引: ${(idx.cells || []).length}/720 格 · 缺 ${(idx.missing || []).length} · 段首不符 ${bad}`)
  }
}

// ---------- 4c. 筮例(v9 §1) ----------
{
  const shiliPath = path.join(ROOT, 'src/data/yijing/shili.json')
  if (fs.existsSync(shiliPath)) {
    const shili = JSON.parse(fs.readFileSync(shiliPath, 'utf8'))
    if (shili.length < 19) err(`筮例应不少于 19 条,实为 ${shili.length}`)
    const ids = new Set()
    for (const s of shili) {
      if (ids.has(s.id)) err(`筮例 id 重复: ${s.id}`)
      ids.add(s.id)
      if (!s.paragraphs?.length || s.paragraphs.some((p) => !p.original)) err(`筮例 ${s.id} 原文为空`)
      if (!['shi', 'yin'].includes(s.kind)) err(`筮例 ${s.id} kind 非法: ${s.kind}`)
      for (const c of s.casts ?? []) {
        if (!(Number.isInteger(c.ben) && c.ben >= 1 && c.ben <= 64)) err(`筮例 ${s.id} 本卦卦序非法: ${c.ben}`)
        if (c.zhi !== null && !(Number.isInteger(c.zhi) && c.zhi >= 1 && c.zhi <= 64)) err(`筮例 ${s.id} 之卦卦序非法: ${c.zhi}`)
      }
      if (!s.casts?.length) err(`筮例 ${s.id} 无卦例`)
    }
    const bg = shili.filter((s) => s.background).length
    const tr = shili.filter((s) => s.paragraphs.every((p) => p.translation)).length
    const rd = shili.filter((s) => s.reading?.length).length
    infos.push(`筮例: ${shili.length} 条;背景 ${bg} · 全译 ${tr} · 解读 ${rd}`)
  }
}

// ---------- 4d. 史事与人物志(v9 §3,人工 registry) ----------
{
  const shishiPath = path.join(ROOT, 'src/data/yijing/shishi.json')
  if (fs.existsSync(shishiPath)) {
    const shishi = JSON.parse(fs.readFileSync(shishiPath, 'utf8'))
    const ids = new Set()
    let refCount = 0
    for (const s of shishi) {
      if (ids.has(s.id)) err(`史事 id 重复: ${s.id}`)
      ids.add(s.id)
      if (!s.title) err(`史事 ${s.id} 缺 title`)
      if (!s.paragraphs?.length || s.paragraphs.some((p) => !p)) err(`史事 ${s.id} 段落为空`)
      for (const r of s.hexRefs ?? []) {
        refCount++
        if (!(Number.isInteger(r.hex) && r.hex >= 1 && r.hex <= 64)) err(`史事 ${s.id} 卦序非法: ${r.hex}`)
        if (r.line !== null && !(Number.isInteger(r.line) && r.line >= 1 && r.line <= 6)) err(`史事 ${s.id} 爻位非法: ${r.line}`)
      }
    }
    infos.push(`史事: ${shishi.length} 节;卦爻回链 ${refCount} 处`)
  }

  const renwuPath = path.join(ROOT, 'src/data/yijing/renwu.json')
  if (fs.existsSync(renwuPath)) {
    const renwu = JSON.parse(fs.readFileSync(renwuPath, 'utf8'))
    if (renwu.length < 10) err(`人物志应不少于 10 家,实为 ${renwu.length}`)
    const ids = new Set()
    let linkCount = 0
    for (const p of renwu) {
      if (ids.has(p.id)) err(`人物 id 重复: ${p.id}`)
      ids.add(p.id)
      if (!p.name || !p.era) err(`人物 ${p.id} 缺 name/era`)
      if (!p.paragraphs?.length || p.paragraphs.some((t) => !t)) err(`人物 ${p.id} 小传为空`)
      for (const l of p.links ?? []) {
        linkCount++
        if (!l.to || !l.to.startsWith('/') || l.to.startsWith('/dao')) err(`人物 ${p.id} 链接非法(须站内易经侧): ${l.to}`)
        if (!l.label) err(`人物 ${p.id} 链接缺 label`)
      }
    }
    infos.push(`人物志: ${renwu.length} 家;站内互指 ${linkCount} 处`)
  }
}

// ---------- 5. glossary.json ----------
const glossaryPath = path.join(ROOT, 'src/data/yijing/glossary.json')
if (fs.existsSync(glossaryPath)) {
  const glossary = JSON.parse(fs.readFileSync(glossaryPath, 'utf8'))
  const keys = new Set()
  for (const g of glossary) {
    if (!g.key) { err('glossary 词条缺 key'); continue }
    if (keys.has(g.key)) err(`glossary key 重复: ${g.key}`)
    keys.add(g.key)
    if (!g.name) err(`glossary[${g.key}] 缺 name`)
    if (!g.brief) err(`glossary[${g.key}] 缺 brief`)
    if (g.brief && [...g.brief].length > 40) err(`glossary[${g.key}].brief 超过 40 字(${[...g.brief].length})`)
    if (!Array.isArray(g.aliases)) err(`glossary[${g.key}].aliases 应为数组`)
  }
  infos.push(`glossary: ${glossary.length} 条术语，key 全部唯一`)
} else {
  infos.push('glossary.json 不存在，跳过校验')
}

// ---------- 6. 八宫纳甲自检 ----------
{
  const enginePath = path.resolve(ROOT, 'src/features/yijing/engine')
  const { getPalace, getAllPalaces } = await import(path.join(enginePath, 'bagong.js'))
  const { getNajia } = await import(path.join(enginePath, 'najia.js'))

  const VALID_ZHI = new Set(['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'])
  const VALID_LIUQIN = new Set(['兄弟','父母','子孙','官鬼','妻财'])

  const palaces = getAllPalaces()
  if (palaces.length !== 8) err(`八宫数量应为 8，实为 ${palaces.length}`)

  const allPalaceBinaries = new Set()
  const palateCounts = {}
  for (const { name, sequence } of palaces) {
    if (sequence.length !== 8) err(`${name} 序列长度应为 8，实为 ${sequence.length}`)
    palateCounts[name] = 0
    for (const b of sequence) {
      if (allPalaceBinaries.has(b)) err(`八宫 binary 重复: ${b}`)
      allPalaceBinaries.add(b)
      palateCounts[name]++
    }
  }
  if (allPalaceBinaries.size !== 64) err(`八宫覆盖 ${allPalaceBinaries.size} 卦，应为 64`)

  // 纳甲：64 卦全量检查干支合法性
  for (const h of hexagrams) {
    const najia = getNajia(h.binary)
    if (!najia || najia.length !== 6) { err(`${h.name} 纳甲返回非 6 条`); continue }
    for (const row of najia) {
      if (!VALID_ZHI.has(row.zhi)) err(`${h.name} 第${row.pos}爻地支非法: ${row.zhi}`)
      if (!VALID_LIUQIN.has(row.liuqin)) err(`${h.name} 第${row.pos}爻六亲非法: ${row.liuqin}`)
    }
  }

  // 已知断言
  const tunPalace = getPalace('100010')
  if (tunPalace?.generation !== '二世') err(`屯卦应为二世，实为 ${tunPalace?.generation}`)
  if (tunPalace?.shi !== 2) err(`屯卦世爻应为 2，实为 ${tunPalace?.shi}`)

  infos.push(`八宫: 64 卦均分 8 宫，纳甲干支六亲全部合法`)
}

// ---------- 7. 逐段注疏锚点校验(v5 §4) ----------
{
  const anchoredDir = path.join(ROOT, 'src/data/yijing/zhushi-anchored')
  const zhushiGlobal = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/zhushi.json'), 'utf8'))
  const globalTerms = new Set()
  for (const z of zhushiGlobal) {
    if (globalTerms.has(z.term)) err(`zhushi.json 词条重复: ${z.term}`)
    globalTerms.add(z.term)
  }

  // term 第 n 次出现的下标;不足 n 次返回 -1
  const nthIndex = (text, term, n) => {
    let idx = -1
    let from = 0
    for (let k = 0; k < n; k++) {
      idx = text.indexOf(term, from)
      if (idx === -1) return -1
      from = idx + 1
    }
    return idx
  }

  let entryCount = 0
  // 校验一个单元(一段原文)的全部条目;返回是否有有效条目
  // opts.forbidRef:道藏注疏禁用 ref(v6 §5,模块不互链)
  const checkEntries = (entries, text, where, opts = {}) => {
    if (!Array.isArray(entries)) {
      err(`${where} 条目应为数组`)
      return false
    }
    const ranges = []
    for (const e of entries) {
      entryCount++
      if (!e.term) { err(`${where} 有条目缺 term`); continue }
      const label = `${where}「${e.term}」`
      const n = e.n ?? 1
      if (!text) { err(`${label} 目标原文不存在`); continue }
      const idx = nthIndex(text, e.term, n)
      if (idx === -1) { err(`${label} 锚点未命中(第 ${n} 次出现)`); continue }
      if (e.ref && opts.forbidRef) {
        err(`${label} 道藏注疏不支持 ref(模块不互链)`)
      } else if (e.ref) {
        if (!globalTerms.has(e.term)) err(`${label} ref 词条不在全局词表`)
      } else if (!e.note && !e.hex && !e.to) {
        err(`${label} 缺 note(且非 ref/桥条目)`)
      }
      // v8 桥字段:仅道藏侧可用,hex 须为合法卦序
      if (e.hex !== undefined || e.to !== undefined) {
        if (!opts.allowQiao) err(`${label} 桥字段(hex/to)仅道藏注疏可用`)
        if (e.hex !== undefined && !(Number.isInteger(e.hex) && e.hex >= 1 && e.hex <= 64)) {
          err(`${label} hex 应为 1–64 的卦序,实为 ${e.hex}`)
        }
        if (e.to !== undefined && !/^\/(hexagram|hexagrams|basics|classics)/.test(e.to)) {
          err(`${label} to 应为易经模块路由,实为 ${e.to}`)
        }
      }
      if (e.note && [...e.note].length > 40) err(`${label} note 超 40 字(${[...e.note].length})`)
      const range = [idx, idx + e.term.length]
      for (const r of ranges) {
        if (range[0] < r[1] && r[0] < range[1]) err(`${label} 锚定区间与同段其他条目重叠`)
      }
      ranges.push(range)
    }
    return entries.length > 0
  }

  // 7.1 卦系传文(hexagrams.json)
  const HEX_SECTIONS = new Set(['tuan', 'daxiang', 'xiaoxiang', 'wenyan'])
  const cover = { tuan: 0, daxiang: 0, xiaoxiang: 0, wenyan: 0 }
  const hexAnchored = JSON.parse(fs.readFileSync(path.join(anchoredDir, 'hexagrams.json'), 'utf8'))
  for (const [idStr, sections] of Object.entries(hexAnchored)) {
    const h = byId.get(Number(idStr))
    if (!h) { err(`zhushi-anchored/hexagrams: 未知卦序 ${idStr}`); continue }
    for (const [sec, val] of Object.entries(sections)) {
      if (!HEX_SECTIONS.has(sec)) { err(`zhushi-anchored ${h.name} 未知节: ${sec}`); continue }
      if (sec === 'tuan' || sec === 'daxiang') {
        if (checkEntries(val, h[sec]?.original, `${h.name}·${sec === 'tuan' ? '彖' : '大象'}`)) cover[sec]++
      } else if (sec === 'xiaoxiang') {
        for (const [k, entries] of Object.entries(val)) {
          const text = k === 'use'
            ? h.extra?.use?.xiaoxiang?.original
            : (/^[1-6]$/.test(k) ? h.lines[Number(k) - 1]?.xiaoxiang?.original : null)
          if (text == null) { err(`zhushi-anchored ${h.name}·小象 键非法: ${k}`); continue }
          if (checkEntries(entries, text, `${h.name}·小象${k === 'use' ? '(用)' : k}`)) cover.xiaoxiang++
        }
      } else {
        for (const [k, entries] of Object.entries(val)) {
          const text = h.extra?.wenyan?.[Number(k)]?.original
          if (text == null) { err(`zhushi-anchored ${h.name}·文言 段下标非法: ${k}`); continue }
          if (checkEntries(entries, text, `${h.name}·文言[${k}]`)) cover.wenyan++
        }
      }
    }
  }

  // 7.2 经传(五文件,章号→段下标)
  const classicCover = []
  for (const [key] of BOOKS) {
    const anchored = JSON.parse(fs.readFileSync(path.join(anchoredDir, `${key}.json`), 'utf8'))
    const bookData = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/yijing/classics/${key}.json`), 'utf8'))
    let covered = 0
    let total = 0
    const byChapter = new Map(bookData.chapters.map((c) => [String(c.no), c]))
    for (const c of bookData.chapters) total += c.paragraphs.length
    for (const [chNo, paras] of Object.entries(anchored)) {
      const chapter = byChapter.get(chNo)
      if (!chapter) { err(`zhushi-anchored/${key}: 章号非法 ${chNo}`); continue }
      for (const [pIdx, entries] of Object.entries(paras)) {
        const text = chapter.paragraphs[Number(pIdx)]?.original
        if (text == null) { err(`zhushi-anchored/${key} 第${chNo}章 段下标非法: ${pIdx}`); continue }
        if (checkEntries(entries, text, `${key}·${chNo}章[${pIdx}]`)) covered++
      }
    }
    classicCover.push(`${bookData.title ?? key} ${covered}/${total}`)
  }

  // 7.3 读经类 corpus 锚定注疏(v6 §5 禁 ref;v16 §1 泛化:道藏/儒/佛 共用);易经覆盖行只计易经条目
  // 桥(qiao/hex)仅道藏侧允许(allowQiao);佛/儒禁桥。
  const yiEntryCount = entryCount
  function checkCorpusAnchors(label, key, corpus, allowQiao) {
    const cover = []
    for (const t of corpus.meta) {
      const file = path.join(ROOT, `src/data/${key}/zhushi-anchored/${t.slug}.json`)
      const book = corpus.data[t.slug]
      if (!fs.existsSync(file) || !book) continue
      const entryBase = entryCount
      let covered = 0
      const anchored = JSON.parse(fs.readFileSync(file, 'utf8'))
      const byChapter = new Map(book.chapters.map((c) => [String(c.no), c]))
      const total = book.chapters.reduce((n, c) => n + c.paragraphs.length, 0)
      for (const [chNo, paras] of Object.entries(anchored)) {
        const chapter = byChapter.get(chNo)
        if (!chapter) { err(`${key}/zhushi-anchored/${t.slug}: 章号非法 ${chNo}`); continue }
        for (const [pIdx, entries] of Object.entries(paras)) {
          const text = chapter.paragraphs[Number(pIdx)]?.original
          if (text == null) { err(`${key}/${t.slug} 第${chNo}章 段下标非法: ${pIdx}`); continue }
          if (checkEntries(entries, text, `${book.title}·${chNo}章[${pIdx}]`, { forbidRef: true, allowQiao })) covered++
        }
      }
      cover.push(`${book.title} ${covered}/${total}(${entryCount - entryBase} 条)`)
    }
    if (cover.length) infos.push(`${label}注疏(段): ${cover.join(' · ')}`)
  }
  checkCorpusAnchors('道藏', 'dao', daoBooks, true)
  checkCorpusAnchors('儒典', 'ru', ruBooks, false)
  checkCorpusAnchors('释典', 'fo', foBooks, false)
  checkCorpusAnchors('心学', 'xin', xinBooks, false)
  checkCorpusAnchors('法家', 'fa', faBooks, false)
  checkCorpusAnchors('墨家', 'mo', moBooks, false)
  checkCorpusAnchors('兵家', 'bing', bingBooks, false)
  checkCorpusAnchors('纵横', 'zong', zongBooks, false)
  checkCorpusAnchors('中医', 'zhongyi', zhongyiBooks, false)
  checkCorpusAnchors('谋略', 'moulue', moulueBooks, false)
  checkCorpusAnchors('观数', 'mingli', mingliBooks, false)
  checkCorpusAnchors('蒙学', 'meng', mengBooks, false)
  checkCorpusAnchors('史部', 'shi', shiBooks, false)

  // 覆盖率报告(信息项,断点续作的进度仪表;分母为可注单元总数)
  const xiaoxiangTotal = 64 * 6 + 2
  infos.push(
    `注疏覆盖: 彖 ${cover.tuan}/64 · 大象 ${cover.daxiang}/64 · 小象 ${cover.xiaoxiang}/${xiaoxiangTotal} · 文言 ${cover.wenyan}/35 | ${classicCover.join(' · ')}(共 ${yiEntryCount} 条锚注)`
  )
}

// ---------- 8b. 《赛博:百家争鸣》(v21)校验 ----------
{
  const dir = path.join(ROOT, 'src/data/debates')
  if (fs.existsSync(dir)) {
    const BANNED = new Set(['zhongyi', 'moulue'])              // 中医/谋略不入场
    const WIN_RE = /(胜负|输赢|赢了|碾压|击败|完胜|败北|谁赢|分高下|谁对谁错)/  // 论点禁评胜负
    let nArticle = 0, nBadArtCite = 0
    const chCache = {}
    const chapterText = (corpus, slug, ch) => {
      const k = `${corpus}/${slug}`
      if (!(k in chCache)) {
        const f = path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`)
        chCache[k] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null
      }
      const book = chCache[k]
      if (!book) return null
      const c = book.chapters.find((x) => x.no === ch)
      return c ? c.paragraphs.map((p) => p.original).join('') : null
    }
    const dbIndex = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'))
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json')
    let turnTotal = 0, partyTotal = 0
    // 跨辩一致性:key 只在文件内解析,故同 key 指两家 / 同一家两 key 在单文件校验里发现不了。
    // 曾出过 `yang` 既是杨朱又是阳明、老子有 lao/laozi 两个 key,会让「按思想家检索」串味。
    const schoolKeyMap = new Map(), schoolLabelMap = new Map()
    for (const f of files) {
      const id = f.replace(/\.json$/, '')
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
      const keys = new Set(d.schools.map((s) => s.key))
      for (const s of d.schools) {
        if (BANNED.has(s.group)) err(`debate ${id}: 禁入场组「${s.group}」(${s.label})`)
        if (!s.seal) err(`debate ${id}: ${s.label} 缺 seal`)
      }
      const turns = d.rounds.flatMap((r) => r.turns)
      if (turns.length > 100) err(`debate ${id}: 轮数 ${turns.length} 超 100`)
      turnTotal += turns.length; partyTotal += d.schools.length
      for (const t of turns) {
        if (!keys.has(t.school)) err(`debate ${id}: 未知发言家 ${t.school}`)
        if (t.rebut && !keys.has(t.rebut)) err(`debate ${id}: rebut 指向未知家 ${t.rebut}`)
        if (WIN_RE.test(t.point || '')) err(`debate ${id}: 论点含评胜负字样`)
        const c = t.cite
        if (BANNED.has(c.corpus)) err(`debate ${id}: 引文出自禁入场组 ${c.corpus}`)
        const text = chapterText(c.corpus, c.slug, c.ch)
        if (text === null) err(`debate ${id}: 引文章节缺失 ${c.corpus}/${c.slug}#${c.ch}`)
        else if (!text.includes(c.quote)) err(`debate ${id}: 引文非原文子串「${c.quote.slice(0, 14)}…」(${c.corpus}/${c.slug}#${c.ch})`)
      }
      const topic = (dbIndex.topics || []).find((tp) => tp.id === id)
      if (!topic) err(`debate ${id}: index.json 未登记`)
      else if (topic.turns !== turns.length) err(`debate ${id}: index turns(${topic.turns}) ≠ 实际 ${turns.length}`)
      // 导读/逐句 gloss(均可选,老辩题不写不报错)。导读只补「真问题/词义分歧/这一驳为什么
      // 驳得到」三件事,源文交给已有白话——故限长,越界就是又写成一篇长文、喧宾夺主了。
      if (d.guide) {
        if (!Array.isArray(d.guide)) err(`debate ${id}: guide 须是数组`)
        else {
          const gl = [...d.guide.map((b) => (b.type === 'terms'
            ? (b.items || []).map((t) => `${t.t}${t.g}`).join('')
            : b.text || '')).join('')].filter((c) => /[一-鿿]/.test(c)).length
          if (gl < 500 || gl > 1500) err(`debate ${id}: 导读 ${gl} 字,应在 500–1500(目标 800–1200)`)
          for (const b of d.guide) {
            if (b.type === 'terms') {
              if (!(b.items || []).length) err(`debate ${id}: 导读 terms 块无 items`)
            } else if (!b.text) err(`debate ${id}: 导读段落缺 text`)
            if (b.ref && chapterText(b.ref.corpus, b.ref.slug, b.ref.ch) === null) {
              err(`debate ${id}: 导读 ref 指向不存在的章 ${b.ref.corpus}/${b.ref.slug}#${b.ref.ch}`)
            }
          }
        }
      }
      for (const t of turns) {
        if (!t.gloss) continue
        const n = [...t.gloss].filter((c) => /[一-鿿]/.test(c)).length
        if (n < 15 || n > 90) err(`debate ${id}: gloss ${n} 字,应在 15–90(目标 20–60)「${t.gloss.slice(0, 12)}…」`)
        if (WIN_RE.test(t.gloss)) err(`debate ${id}: gloss 含评胜负字样`)
      }
      for (const s of d.schools) {
        const prev = schoolKeyMap.get(s.key)
        if (prev && prev.group !== s.group) {
          err(`debate ${id}: 家 key「${s.key}」在 ${prev.id} 是 ${prev.group}/${prev.label},此处却是 ${s.group}/${s.label}——同 key 不可指两家`)
        } else if (!prev) schoolKeyMap.set(s.key, { id, label: s.label, group: s.group })
        const pk = schoolLabelMap.get(s.label)
        if (pk && pk.key !== s.key) {
          err(`debate ${id}: 家「${s.label}」在 ${pk.id} 用 key「${pk.key}」,此处却用「${s.key}」——同一家须同 key`)
        } else if (!pk) schoolLabelMap.set(s.label, { id, key: s.key })
      }
      // 白话讲解(owner 2026-07-29):辩论页门槛高,另出整篇文章解释「他们在辩什么」。
      // (2026-08-01 owner 改名并把入口从列表页卡片挪进辩论页,与页内折叠「导读」区分)
      // 引文校验池 = 该辩所据的那些章节(与辩本身 cite 同一个池),跨章引用即判错。
      const artPath = path.join(ROOT, `src/data/debates/articles/${id}.json`)
      if (fs.existsSync(artPath)) {
        const art = JSON.parse(fs.readFileSync(artPath, 'utf8'))
        nArticle++
        const pool = new Set()
        for (const r of d.rounds || []) for (const t of r.turns || []) {
          const c = t.cite || {}
          const txt = chapterText(c.corpus, c.slug, c.ch)
          if (txt) pool.add(txt)
        }
        const inPool = (q) => [...pool].some((t) => t.includes(q))
        const blocks = Array.isArray(art.blocks) ? art.blocks : []
        if (!art.title) err(`debate-article ${id}: 缺 title`)
        if (!art.centralIdea) err(`debate-article ${id}: 缺 centralIdea`)
        if (art.hero || art.featured) err(`debate-article ${id}: 不该有 hero/featured`)
        if (blocks.filter((b) => b.type === 'h2').length < 1) err(`debate-article ${id}: 无分节`)
        if (blocks.filter((b) => b.type === 'pull').length > 1) err(`debate-article ${id}: pull 超 1 处`)
        for (const b of blocks) {
          if (b.type === 'quote' && b.original && !inPool(b.original)) {
            err(`debate-article ${id}: 引文非该辩所据章节的子串「${b.original.slice(0, 14)}…」`); nBadArtCite++
          }
          if (b.type === 'quote' && b.text && !b.translation) err(`debate-article ${id}: quote 白话须用 translation`)
          if ((b.type === 'list' || b.type === 'callout' || b.type === 'steps') && !(b.items || []).length) err(`debate-article ${id}: ${b.type} 空块`)
        }
        // 会讲不评输赢:整篇软扫,导读尤忌替读者判高下
        if (WIN_RE.test(JSON.stringify(art))) err(`debate-article ${id}: 含评胜负字样——导读只讲「在辩什么」,不判谁对`)
      }
    }
    // 分类体系(v21.1):议题两级树(四门→类目)+ 正交的形态标签
    const DIVISIONS = new Set(['tiandao', 'xinxing', 'zhidao', 'weixue'])
    const FORMATS = new Set(['intra', 'synthesis'])
    const divCount = {}
    for (const tp of dbIndex.topics || []) {
      if (!DIVISIONS.has(tp.division)) err(`debate ${tp.id}: division 非法「${tp.division}」`)
      else divCount[tp.division] = (divCount[tp.division] || 0) + 1
      if (!tp.category) err(`debate ${tp.id}: 缺 category`)
      if (tp.format && !FORMATS.has(tp.format)) err(`debate ${tp.id}: format 非法「${tp.format}」`)
    }
    infos.push(`百家争鸣: ${files.length} 辩 · ${turnTotal} 轮 · 参辩 ${partyTotal} 家次`)
    if (nArticle) infos.push(`辩题白话讲解: ${nArticle} 篇 · ${nBadArtCite} 坏引文`)
    infos.push(`  义理四门: ${['tiandao', 'xinxing', 'zhidao', 'weixue'].map((d) => `${d} ${divCount[d] || 0}`).join(' · ')}`)
  }
}

// ---------- 7b2. 章名(chapterNames)----------
// 纯序数章名的书可在 texts.json 配 chapterNames 补显示名。铁律同引文:**必须是本章原文子串**,
// 否则就是替古人编标题——道德经 81 章取的是首句(上善若水/天地不仁…),零编造。
{
  let nName = 0, nBadName = 0
  for (const tf of fs.readdirSync(path.join(ROOT, 'src/data'), { withFileTypes: true })) {
    if (!tf.isDirectory()) continue
    const metaPath = path.join(ROOT, `src/data/${tf.name}/texts.json`)
    if (!fs.existsSync(metaPath)) continue
    for (const b of JSON.parse(fs.readFileSync(metaPath, 'utf8'))) {
      if (!b.chapterNames) continue
      const cf = path.join(ROOT, `src/data/${tf.name}/classics/${b.slug}.json`)
      if (!fs.existsSync(cf)) { err(`chapterNames ${b.slug}: 无 classics 文件`); continue }
      const book = JSON.parse(fs.readFileSync(cf, 'utf8'))
      for (const [no, name] of Object.entries(b.chapterNames)) {
        nName++
        const c = book.chapters.find((x) => String(x.no) === no)
        if (!c) { err(`chapterNames ${b.slug} 第${no}章: 无此章`); nBadName++; continue }
        const text = c.paragraphs.map((p) => p.original).join('')
        if (!text.includes(name)) { err(`chapterNames ${b.slug} 第${no}章:「${name}」非本章原文子串`); nBadName++ }
        else if (name.length > 8) err(`chapterNames ${b.slug} 第${no}章:「${name}」超 8 字,篇目格放不下`)
      }
    }
  }
  if (nName) infos.push(`章名(chapterNames): ${nName} 条 · ${nBadName} 条非原文`)
}

// ---------- 7b2. index.html 的数字须由构建期注入(T9,2026-10-01)----------
// meta description 里手写的「七十四部…十三组」从 74 部一路过期到 83 部没人改。
// 现在只许放占位符 __STATS_DESC__ / __STATS_DESC_SHORT__(vite.config statsMeta 注入),
// 出现「N 部典籍」「N 组」一类的数目字即报错。
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  if (!html.includes('__STATS_DESC__') || !html.includes('__STATS_DESC_SHORT__')) err('index.html: description 须用 __STATS_DESC__ / __STATS_DESC_SHORT__ 占位,由构建期注入')
  const m = html.match(/[一二三四五六七八九十百\d]+\s*(部典籍|组同站|组书架)/)
  if (m) err(`index.html: 手写了计数「${m[0]}」——数字一律由 stats.json 注入`)
}

// ---------- 7b3. 书级导读(前世今生)----------
// 导读引文的取章:一般书按 classics/<slug>.json;易经卦爻辞(cite.slug === 'hexagrams',ch = 卦序 1–64)
// 没有 classics 文件,取该卦全部经传原文(卦辞+彖+象+爻辞+小象+用九六+文言+序卦杂卦)作子串池——与 8c 白话同一口径。
const hexAllOriginal = (q) => {
  const parts = [q.judgment?.original, q.tuan?.original, q.daxiang?.original]
  for (const l of q.lines || []) { parts.push(l.original, l.xiaoxiang?.original) }
  if (q.extra?.use) { parts.push(q.extra.use.original, q.extra.use.xiaoxiang?.original) }
  for (const w of q.extra?.wenyan || []) parts.push(w.original)
  parts.push(q.xugua, q.zagua)
  return parts.filter(Boolean).join('')
}
let hexagramsCache = null
const guideCiteText = (corpus, slug, ch) => {
  if (corpus === 'yijing' && slug === 'hexagrams') {
    hexagramsCache ??= JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/hexagrams.json'), 'utf8'))
    const q = hexagramsCache.find((x) => x.id === Number(ch))
    return q ? hexAllOriginal(q) : null
  }
  const cf = path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`)
  const book = fs.existsSync(cf) ? JSON.parse(fs.readFileSync(cf, 'utf8')) : null
  const c = book?.chapters?.find((x) => String(x.no) === String(ch))
  return c ? c.paragraphs.map((p) => p.original).join('') : null
}
// 体裁与章级白话不同:讲其人/其时/成书/流传,义理只末尾几百字带过。
// 引文规矩:**引本书原文的 quote 必须逐字命中该章**(带 cite 即校验);
// 站外材料(《史记》、出土简帛)只许在正文里转述并标出处,不许伪装成站内引文。
{
  let nDaodu = 0, nBadQ = 0
  for (const d of fs.readdirSync(path.join(ROOT, 'src/data'), { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    const dir = path.join(ROOT, `src/data/${d.name}/daodu`)
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const slug = f.replace(/\.json$/, '')
      const a = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
      if (a.aliasOf) {   // 一书多 slug:只校验指向的那篇存在
        if (!fs.existsSync(path.join(dir, `${a.aliasOf}.json`))) err(`daodu ${slug}: aliasOf 指向不存在的 ${a.aliasOf}`)
        continue
      }
      nDaodu++
      if (!a.title) err(`daodu ${slug}: 缺 title`)
      if (!a.centralIdea) err(`daodu ${slug}: 缺 centralIdea`)
      const blocks = Array.isArray(a.blocks) ? a.blocks : []
      if (blocks.filter((b) => b.type === 'h2').length < 4) err(`daodu ${slug}: 分节少于 4(其人/其时/其书/其传至少各一)`)
      if (blocks.filter((b) => b.type === 'pull').length > 1) err(`daodu ${slug}: pull 超 1 处`)
      for (const b of blocks) {
        if (b.type !== 'quote' || !b.original) continue
        if (!b.cite) { err(`daodu ${slug}: quote 缺 cite(站外材料请在正文转述并标出处,不要作 quote 块)`); nBadQ++; continue }
        // 按 cite 自身的 corpus/slug 取章 —— 一书拆多文件时(庄子内/外/杂、内经素问/灵枢)
        // 导读会引到同书的别一部分,拿文章 slug 去查必然落空。
        const chText = guideCiteText(b.cite.corpus || d.name, b.cite.slug || slug, b.cite.ch)
        if (chText == null) { err(`daodu ${slug}: quote 指向不存在的章 ${b.cite.slug || slug}#${b.cite.ch}`); nBadQ++; continue }
        // 四库白文走断句层的书(三命通会等):导读写成时某章还是白文、引的也是白文,日后该章断了句,
        // original 里就多了标点。标点是本站另加的一层、不是底本,所以退一步按「去标点后」比,仍是逐字命中。
        if (!chText.includes(b.original) && !punctCore(chText).includes(punctCore(b.original))) {
          err(`daodu ${slug}: 引文非 ${b.cite.slug || slug}#${b.cite.ch} 原文子串「${b.original.slice(0, 14)}…」`); nBadQ++
        }
      }
      // 富文本:图/表是这个体裁的骨头(版本谱系、异文对照、各家读法,散文说不清)。
      const figs = blocks.filter((b) => b.type === 'figure')
      const tbls = blocks.filter((b) => b.type === 'table')
      // 篇幅底线(owner 2026-08-01):不得低于 4000 字。写短了不是「这本书料少」,
      // 是没把来路挖够——短经同样有版本、注家、流传、被谁怎么读。
      {
        const n = (JSON.stringify(blocks).match(/[\u4e00-\u9fff]/g) || []).length
        if (n < 4000) err(`daodu ${slug}: 仅 ${n} 字,低于 4000 字底线`)
      }
      // 图表数按篇幅缩放:1800 字的短经硬塞 4 张图是凑数,6000 字的长文只给 1 张才是不够。
      const nChar = (JSON.stringify(blocks).match(/[\u4e00-\u9fff]/g) || []).length
      const wantFig = nChar >= 5000 ? 4 : nChar >= 3000 ? 3 : 2
      if (figs.length + tbls.length < wantFig) {
        warn(`daodu ${slug}: ${nChar} 字仅 ${figs.length + tbls.length} 处图表,建议 ${wantFig} 处以上`)
      }
      for (const f of figs) {
        if (!f.svg) err(`daodu ${slug}: figure 缺 svg`)
        // 单双引号都要认 —— 有的批次写 style='fill:var(--ink)',只匹配双引号会漏(踩过)。
        else if (/(fill|stroke)\s*=\s*['"]#[0-9a-fA-F]/.test(f.svg) || /(fill|stroke)\s*:\s*#[0-9a-fA-F]/.test(f.svg)) {
          err(`daodu ${slug}: figure 写死了前景色,须用 style="fill:var(--…)"`)
        } else if (/(fill|stroke)\s*=\s*['"]var\(/.test(f.svg)) {
          // presentation 属性不认 var(),必须写进 style
          err(`daodu ${slug}: figure 用了 fill="var(…)" 属性写法,须改 style="fill:var(--…)"`)
        }
      }
      for (const t of tbls) {
        if (!(t.rows || []).length) err(`daodu ${slug}: table 无数据行`)
        const w = (t.head || []).length
        if (w && (t.rows || []).some((r) => r.length !== w)) err(`daodu ${slug}: table 有行的列数与表头不符`)
      }
      if (!blocks.some((b) => b.type === 'refs')) warn(`daodu ${slug}: 无 refs 块——站外材料的出处交代建议写在这里`)
    }
  }
  if (nDaodu) infos.push(`书级导读: ${nDaodu} 篇 · ${nBadQ} 坏引文`)
}

// ---------- 8e-2. 中医:研习不诊疗(全站最严的一条铁律,机器守住)----------
// 人工审过一轮(2026-08-03,81.6 万字五层):既有内容零违规。但这条线必须由机器接着守,
// 不然下一批产出就靠运气。两项:
//   ① 每章白话必须带研习声明 —— 读者是逐章读的,声明只写在书首等于没写;
//   ② 文章不得用**自己的口吻**给出用药/进补/自疗的祈使或建议。
// **原文与译文豁免**:方剂、主治、「久服神仙不死」都是原典的话,照译不是背书。
{
  const dir = path.join(ROOT, 'src/data/zhongyi/baihua')
  if (fs.existsSync(dir)) {
    const DISCLAIMER = /非医疗建议|不诊疗|不作诊断|请就医|咨询专业医生|不构成.{0,6}(医疗|诊断)/
    // 祈使/建议式:第二人称或劝告词 + 用药动作
    const ADVICE = /(你|读者|我们|大家|不妨|建议|应当|应该|最好|试试|照此|按此)[^。！？]{0,14}(服用|服食|煎服|外敷|抓药|进补|自疗|开方)/g
    // 同句里有否定就是在撇清(「不是要你照方吃药」),不算违规
    const NEG = /不(要|可|应|宜|得|能|是|为|在|必|敢|学)|切勿|绝不|请勿|禁止|而非|并非|未必|无须|别/
    let nCh = 0, nMissing = 0, nAdvice = 0
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const book = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
      for (const [ch, article] of Object.entries(book)) {
        nCh++
        const text = JSON.stringify(article)
        if (!DISCLAIMER.test(text)) {
          err(`中医白话 ${file.replace('.json', '')}#${ch}: 缺「研习不诊疗」声明`)
          nMissing++
        }
        let m
        ADVICE.lastIndex = 0
        while ((m = ADVICE.exec(text))) {
          const ctx = text.slice(Math.max(0, m.index - 45), m.index + 45)
          if (!NEG.test(ctx)) {
            const rv = REDLINE_REVIEWED[`zhongyi/${file.replace('.json', '')}#${ch}`]
            if ((rv?.advice || []).includes(m[0])) continue   // 人读复核过的命中词(否定/研读语境),不再刷屏
            warn(`中医白话 ${file.replace('.json', '')}#${ch}: 疑似以本文口吻给用药建议「${m[0]}」,请人工复核`)
            nAdvice++
          }
        }
      }
    }
    if (nCh) infos.push(`中医白话: ${nCh} 章 · 缺声明 ${nMissing} · 待复核建议句 ${nAdvice}`)
  }
}

// ---------- 8f. 家级导读「一家之来路」校验(docs/school-intro-standard.md)----------
// 与书级同源但更严:体裁要求散文,故**禁用 callout/list/steps**(那三种会把散文剁碎);
// 字数按 owner 定的加厚档分组;易经原不做(学堂/源流页已覆盖),owner 2026-10-01 改口要加厚版:换一根轴讲经/传、象数/义理、占/学三对张力,不重述源流页的年表。
{
  // 诗词曲三组(集部)同 C 类:讲的是「这一体怎么成的」而非流派谱系,字数同 bing/fa 档。
  const FLOOR = { yijing: 11000, ru: 11000, dao: 11000, fo: 10000, fa: 9000, bing: 9000, zhongyi: 9000, moulue: 9000, mo: 8000, zong: 8000, xin: 8000,
    tangshi: 9000, songci: 9000, yuanqu: 9000,
    guwen: 9000,   // C 类:讲「这本选本是怎么编出来的」(吴氏叔侄、康熙、与《文选》《古文辞类纂》的关系),不是流派史
    // 观数同 C 类:讲「子平这门学问怎么一步步成形、三派怎么分出来」,不是流派颂
    mingli: 9000,
    shi: 9000,   // C 类:讲「纪传体怎么成的」(左国策 → 太史公书 → 三家注与点校),不是史学颂
    meng: 9000 }   // C 类:讲「蒙学这一类书是怎么来的」(字书 → 三百千 → 塾规与对韵),不是国学颂
  // 一组分几支的另写 school-<支>.json(观数 2026-12-14 起:卜筮、紫微各一篇),同一套规矩,底线按 SUB_FLOOR
  const SUB_FLOOR = { 'mingli/bushi': 8000, 'mingli/ziwei': 8000 }
  const schoolFiles = []
  for (const c of Object.keys(FLOOR)) {
    const dir = path.join(ROOT, `src/data/${c}`)
    if (!fs.existsSync(dir)) continue
    for (const n of fs.readdirSync(dir).filter((x) => /^school(-[a-z]+)?\.json$/.test(x)).sort()) {
      const sub = n.match(/^school-([a-z]+)\.json$/)?.[1]
      const label = sub ? `${c}/${sub}` : c
      if (sub && !SUB_FLOOR[label]) { err(`school ${label}: 新的分支来路须在 SUB_FLOOR 登记字数底线`); continue }
      schoolFiles.push({ corpus: c, label, f: path.join(dir, n), floor: sub ? SUB_FLOOR[label] : FLOOR[c] })
    }
  }
  let nSchool = 0, nBad = 0
  for (const { corpus: base, label: corpus, f, floor } of schoolFiles) {
    nSchool++
    const a = JSON.parse(fs.readFileSync(f, 'utf8'))
    const blocks = Array.isArray(a.blocks) ? a.blocks : []
    if (!a.title) err(`school ${corpus}: 缺 title`)
    if (!a.centralIdea) err(`school ${corpus}: 缺 centralIdea`)
    if (blocks.filter((b) => b.type === 'h2').length < 5) err(`school ${corpus}: 分节少于 5`)
    if (blocks.filter((b) => b.type === 'pull').length > 1) err(`school ${corpus}: pull 超 1 处`)
    for (const t of ['callout', 'list', 'steps']) {
      const n = blocks.filter((b) => b.type === t).length
      if (n) err(`school ${corpus}: 用了 ${n} 个 ${t} 块 —— 家级导读是散文体,这三种块一律不用`)
    }
    const nChar = (JSON.stringify(blocks).match(/[\u4e00-\u9fff]/g) || []).length
    if (nChar < floor) err(`school ${corpus}: 仅 ${nChar} 字,低于加厚档底线 ${floor}`)
    const vis = blocks.filter((b) => b.type === 'figure' || b.type === 'table').length
    if (vis < 4) err(`school ${corpus}: 图表仅 ${vis},少于 4(谱系图 + 对照表至少各一)`)
    for (const b of blocks) {
      if (b.type !== 'quote' || !b.original) continue
      if (!b.cite) { err(`school ${corpus}: quote 缺 cite(站外材料请在正文转述并标出处)`); nBad++; continue }
      const chText = guideCiteText(b.cite.corpus || base, b.cite.slug, b.cite.ch)
      if (chText == null) { err(`school ${corpus}: quote 指向不存在的章 ${b.cite.slug}#${b.cite.ch}`); nBad++; continue }
      if (!chText.includes(b.original)) {
        err(`school ${corpus}: 引文非 ${b.cite.slug}#${b.cite.ch} 原文子串「${b.original.slice(0, 14)}…」`); nBad++
      }
    }
  }
  if (nSchool) infos.push(`家级导读: ${nSchool} 篇(${Object.keys(FLOOR).length} 组 + 分支 ${schoolFiles.filter((x) => x.label.includes('/')).length})· ${nBad} 坏引文`)
}

// ---------- 7b4. 导读里的「第 N 篇〈名〉」序号自核 ----------
// 机器校验一向只管「引文是不是原文子串」,管不了**事实性主张**。2026-08-08 人读逮到
// 《坐忘论》导读把「七条的序数」与「章号」混为一谈(底本小序占第 1 章,故章号比条序大一位),
// 同一篇里自相矛盾了六处;顺着这条线还在《定观经》导读里查出同一个错。
//
// 可机器化的正是这一小类:**序数后面紧跟着一个真实章题**时,该序数是可核的。
// 判据放宽到两种数法皆可(章号 or 不计序言的条序),**只在两种都对不上时才报**——
// 故噪声极低(全站 349 处「第 N 单位」候选,只有真错的那一处会响)。
// 单位词决定按哪种数法:章/篇/卷/首/品/分 → 章号;条/则 → 条序(不计小序)。
{
  const CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
  const num = (s) => {
    if (/^\d+$/.test(s)) return Number(s)
    if (s === '十') return 10
    if (s.length === 2 && s[0] === '十') return 10 + (CN[s[1]] || 0)
    if (s.length === 2 && s[1] === '十') return (CN[s[0]] || 0) * 10
    if (s.length === 3 && s[1] === '十') return (CN[s[0]] || 0) * 10 + (CN[s[2]] || 0)
    return CN[s]
  }
  const PRE = /^(小?序|序[言文]?|前言|自序|题解)$/
  // ⚠️ **选本要排除**:站内是从原书里挑了若干篇,站内章号与原书篇次本就不同
  // ——灵枢《本神》在原书是第八篇、在站内选目里是第 2 章,导读说「第八篇」是对的。
  const PICKED = new Set(['zhongyi/suwen', 'zhongyi/lingshu', 'zong/zhanguoce', 'yuanqu/yuanqu'])
  // corpus → [{slug, byTitle: Map<章题, {no, ord}>}];ord = 不计序言的序号
  const idx = {}
  for (const d of fs.readdirSync(path.join(ROOT, 'src/data'), { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    const dir = path.join(ROOT, `src/data/${d.name}/classics`)
    if (!fs.existsSync(dir)) continue
    idx[d.name] = []
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const bslug = f.replace(/\.json$/, '')
      if (PICKED.has(`${d.name}/${bslug}`)) continue
      const chs = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).chapters || []
      const titled = chs.filter((c) => c.title && !PRE.test(c.title))
      const byTitle = new Map()
      for (const c of chs) {
        const t = (c.title || '').trim()
        if (!t || byTitle.has(t)) continue
        const o = titled.indexOf(c)
        byTitle.set(t, { no: c.no, ord: o >= 0 ? o + 1 : null })
      }
      idx[d.name].push({ slug: bslug, byTitle })
    }
  }
  const PAT = /第([一二三四五六七八九十百\d]+)(章|篇|卷|首|条|则|品|分)[〈《「【]?([^〉》」】，。；、（()]{2,10})?/g
  let nOrd = 0
  // own:书级导读先在**本书**里找同名篇,找不到再查同组其他书——渊海子平导读「第六十五篇四言独步」
  // 说的是渊海自己的那篇,按目录序先撞上神峰通考的同名篇就误报了(2026-12-12 扩书时撞上)。
  const scan = (label, corpus, txt, own) => {
    const books = [...(idx[corpus] || [])].sort((a, b) => (b.slug === own) - (a.slug === own))
    for (const m of txt.matchAll(PAT)) {
      const n = num(m[1]); const unit = m[2]
      const name = (m[3] || '').replace(/[*〉》」】]/g, '').trim()
      if (!n || !name) continue
      for (const b of books) {
        // **取最长匹配**:《子平真诠》里「论用神」是「论用神变化」「论用神成败救应」等数篇的前缀,
        // 按插入序取第一个命中会把「第 11 篇《论用神变化》」误判成第 9 篇(2026-09-19 写导读时撞上)。
        let best = null
        for (const [t, v] of b.byTitle) {
          if (t.length < 2 || !name.startsWith(t)) continue
          if (!best || t.length > best.t.length) best = { t, ...v }
        }
        if (!best) continue
        const { t, no, ord } = best
        const want = '章篇卷首品分'.includes(unit) ? no : (ord ?? no)
        if (n !== want) {
          nOrd++
          err(`${label}: 「第${m[1]}${unit}${t}」序号对不上 —— ${b.slug}《${t}》是第 ${no} 章` +
            (ord && ord !== no ? `(不计序言则为第 ${ord})` : ''))
        }
        break
      }
    }
  }
  for (const d of fs.readdirSync(path.join(ROOT, 'src/data'), { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    const dd = path.join(ROOT, `src/data/${d.name}/daodu`)
    if (fs.existsSync(dd)) {
      for (const f of fs.readdirSync(dd).filter((x) => x.endsWith('.json'))) {
        const own = f.replace(/\.json$/, '')
        scan(`daodu ${own}`, d.name, fs.readFileSync(path.join(dd, f), 'utf8'), own)
      }
    }
    const sf = path.join(ROOT, `src/data/${d.name}/school.json`)
    if (fs.existsSync(sf)) scan(`school ${d.name}`, d.name, fs.readFileSync(sf, 'utf8'))
  }
  if (!nOrd) infos.push('导读「第 N 篇〈名〉」序号自核: 全数相符')
}

// ---------- 7b5. 全层覆盖审计:哪一部书缺哪一层 ----------
// 加书要补的层是固定的(原文/译文/注疏/延伸/白话/书级导读/篇幅档),但**漏补不会报错**
// ——数据缺了页面就少一块,静悄悄的。已经这么漏过两次:
//   ① 悟真篇的 332 条注疏因 daoAnchored 漏登记而从未渲染(2026-08-08 才发现);
//   ② 道藏修心三种装配完译文后**忘了 re-run fetch-dao**,译文躺在 authored 里没并进 classics,
//      三本书的译文开关点开是空的(同日发现)。第 ② 类正是本节要挡的。
// 缺层一律**软警告**(owner 明确不做的除外),不拦构建。
{
  const SKIP = new Set(['zhongyi/nanjing'])   // owner 定不铺白话
  const missing = []
  for (const d of fs.readdirSync(path.join(ROOT, 'src/data'), { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    const tf = path.join(ROOT, `src/data/${d.name}/texts.json`)
    if (!fs.existsSync(tf)) continue
    const yanyi = (() => {
      const p = path.join(ROOT, `src/data/${d.name}/yanyi.json`)
      return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}
    })()
    for (const b of JSON.parse(fs.readFileSync(tf, 'utf8'))) {
      const key = `${d.name}/${b.slug}`
      const cf = path.join(ROOT, `src/data/${d.name}/classics/${b.slug}.json`)
      if (!fs.existsSync(cf)) { missing.push(`${key}: 无原文`); continue }
      if (b.status !== 'done') continue        // 尚未做完的书不算缺
      const chs = JSON.parse(fs.readFileSync(cf, 'utf8')).chapters || []
      const nPara = chs.reduce((a, c) => a + c.paragraphs.length, 0)
      const nTr = chs.reduce((a, c) => a + c.paragraphs.filter((p) => p.translation).length, 0)
      const gaps = []
      // 译文比例低多半意味着「装配了但忘了 re-run fetch-dao / fetch-corpus」
      if (!nTr) gaps.push('无译文(装配后是否忘了重跑 fetch-dao / fetch-corpus?)')
      else if (nTr < nPara * 0.5) gaps.push(`译文仅 ${nTr}/${nPara}`)
      for (const [name, p] of [
        ['注疏', `src/data/${d.name}/zhushi-anchored/${b.slug}.json`],
        ['白话', `src/data/${d.name}/baihua/${b.slug}.json`],
        ['书级导读', `src/data/${d.name}/daodu/${b.slug}.json`],
      ]) {
        if (name === '白话' && SKIP.has(key)) continue
        if (!fs.existsSync(path.join(ROOT, p))) gaps.push(`无${name}`)
      }
      if (!yanyi[b.slug]) gaps.push('无延伸')
      if (gaps.length) missing.push(`${key}: ${gaps.join(' · ')}`)
    }
  }
  for (const m of missing) warn(`层缺口 ${m}`)
  infos.push(`全层覆盖: ${missing.length ? `${missing.length} 部有缺(见上方警告)` : '每部书原文/译文/注疏/延伸/白话/导读齐备'}`)
}

// ---------- 7c. 诸子拓扑图 ----------
// 图的价值全在「每根线都点得开、看得到出处」——引文一旦不是站内原文,整张图就是编的。
// 故引文逐字校验(同 debate cite),校验池收窄到该 cite 所指的那一章:跨章拼接即判错。
{
  const topoPath = path.join(ROOT, 'src/data/zhuzi-topology.json')
  if (fs.existsSync(topoPath)) {
    const T = JSON.parse(fs.readFileSync(topoPath, 'utf8'))
    const chCache = {}
    const chapterText = (corpus, slug, ch) => {
      const k = `${corpus}/${slug}`
      if (!(k in chCache)) {
        const f = path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`)
        chCache[k] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null
      }
      const book = chCache[k]
      if (!book) return null
      const c = book.chapters.find((x) => x.no === ch)
      return c ? c.paragraphs.map((p) => p.original).join('') : null
    }
    const ids = new Set(T.nodes.map((n) => n.id))
    const eras = new Set(T.eras.map((e) => e.key))
    const schools = new Set(T.schools.map((s) => s.key))
    const types = new Set(T.edgeTypes.map((t) => t.key))
    if (ids.size !== T.nodes.length) err('topology: 节点 id 有重复')
    for (const n of T.nodes) {
      if (!eras.has(n.era)) err(`topology 节点 ${n.id}: era 非法「${n.era}」`)
      if (!schools.has(n.school)) err(`topology 节点 ${n.id}: school 非法「${n.school}」`)
      if (!n.when) err(`topology 节点 ${n.id}: 缺 when(大致年代)`)
      if (!n.note) err(`topology 节点 ${n.id}: 缺 note`)
    }
    let nCite = 0, nBad = 0
    for (const e of T.edges) {
      if (!ids.has(e.from)) err(`topology 边: from「${e.from}」无此节点`)
      if (!ids.has(e.to)) err(`topology 边: to「${e.to}」无此节点`)
      if (e.from === e.to) err(`topology 边: ${e.from} 自指`)
      if (!types.has(e.type)) err(`topology 边 ${e.from}→${e.to}: type 非法「${e.type}」`)
      if (!e.gist) err(`topology 边 ${e.from}→${e.to}: 缺 gist`)
      if (!(e.cites || []).length) err(`topology 边 ${e.from}→${e.to}: 一条引文都没有——无出处的关系不许上图`)
      for (const c of e.cites || []) {
        nCite++
        const txt = chapterText(c.corpus, c.slug, c.ch)
        if (!txt) { err(`topology 边 ${e.from}→${e.to}: 章不存在 ${c.corpus}/${c.slug} ch${c.ch}`); nBad++; continue }
        if (!txt.includes(c.quote)) {
          err(`topology 边 ${e.from}→${e.to}: 引文非 ${c.label} 原文子串「${c.quote.slice(0, 16)}…」`); nBad++
        }
      }
    }
    // debateKey 指向争鸣的参辩家 key。写错就是一串死链,且页面上看不出来(只是不显示),故校验。
    const dbIdx = path.join(ROOT, 'src/data/debates/index.json')
    if (fs.existsSync(dbIdx)) {
      const keys = new Set(JSON.parse(fs.readFileSync(dbIdx, 'utf8')).topics.flatMap((t) => (t.schools || []).map((s) => s.key)))
      for (const n of T.nodes) {
        if (n.debateKey && !keys.has(n.debateKey)) err(`topology 节点 ${n.id}: debateKey「${n.debateKey}」在争鸣里无此参辩家`)
      }
    }
    // 孤立节点不是错(兵家/纵横本就不在先秦诸子的自评名单里),但须在 note 里交代清楚。
    const linked = new Set(T.edges.flatMap((e) => [e.from, e.to]))
    for (const n of T.nodes) {
      if (!linked.has(n.id) && !/孤立|没有|无(其书)?.{0,6}(记载|原文)/.test(n.note || '')) {
        warn(`topology 节点 ${n.id}(${n.label}): 图上孤立却未在 note 里交代原因`)
      }
    }
    infos.push(`诸子拓扑图: ${T.nodes.length} 人 · ${T.edges.length} 条关系 · ${nCite} 条引文 · ${nBad} 坏引文`)
  }
}

// ---------- 8c. 白话模块(design-v22)校验 ----------
{
  const corpora = ['dao', 'fo', 'ru', 'xin', 'fa', 'mo', 'bing', 'zong', 'zhongyi', 'moulue', 'yijing', 'tangshi', 'songci', 'yuanqu', 'guwen', 'mingli', 'meng', 'shi']
  const chCache = {}
  // 一卦全经传原文作引文子串池:hexAllOriginal 已提到 7b3 之前(导读引文同用)
  const pieceCache = {}
  const bookPieces = (corpus, slug) => {
    if (!(corpus in pieceCache)) {
      const f = path.join(ROOT, `src/data/${corpus}/texts.json`)
      pieceCache[corpus] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []
    }
    return pieceCache[corpus].find((b) => b.slug === slug)?.pieces
  }
  // 本章段数(白话正文里「站内第 N 段」的上界):corpus 书按整章算(诗级/条级白话引的也是章内绝对段号);易经卦不计
  const chapterParaCount = (corpus, slug, ch) => {
    if (corpus === 'yijing' && slug === 'hexagrams') return null
    const k = `${corpus}/${slug}`
    if (!(k in chCache)) {
      const f = path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`)
      chCache[k] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null
    }
    const book = chCache[k]
    if (!book) return null
    const m = /^(\d+)-(\d+)$/.exec(String(ch))
    const c = book.chapters.find((x) => x.no === Number(m ? m[1] : ch))
    return c ? c.paragraphs.length : null
  }
  // 段号引用解析在 scripts/lib/para-refs.mjs(与 check-baihua-draft 共用)
  const chapterText = (corpus, slug, ch) => {
    const k = `${corpus}/${slug}`
    if (corpus === 'yijing' && slug === 'hexagrams') {   // 64 卦;经传 slug 落下方 corpus 分支(classics/<slug>.json 通用)
      if (!(k in chCache)) {
        const f = path.join(ROOT, 'src/data/yijing/hexagrams.json')
        chCache[k] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null
      }
      const q = chCache[k]?.find((x) => x.id === Number(ch))
      return q ? hexAllOriginal(q) : null
    }
    if (!(k in chCache)) {
      const f = path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`)
      chCache[k] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null
    }
    const book = chCache[k]
    if (!book) return null
    // 诗级白话(诗经):键形如「组-序」(如 1-1 = 周南第一首《关雎》)。
    // 引文校验池收窄到那一首诗,而非整组——否则《关雎》的引文拿《桃夭》的句子也能过。
    const poem = /^(\d+)-(\d+)$/.exec(String(ch))
    if (poem) {
      const c = book.chapters.find((x) => x.no === Number(poem[1]))
      if (!c) return null
      // 传习录一类:无《诗题》可认,故由 texts.json 的 pieces 显式给出区间(人工策展)。
      const piece = bookPieces(corpus, slug)?.find((x) => x.key === String(ch))
      if (piece) return c.paragraphs.slice(piece.from, piece.to).map((p) => p.original).join('')
      const isTitle = (p) => /^《[^》]+》$/.test(p.original.trim())
      const heads = c.paragraphs.map((p, i) => (isTitle(p) ? i : -1)).filter((i) => i >= 0)
      const start = heads[Number(poem[2]) - 1]
      if (start === undefined) return null
      const end = heads[Number(poem[2])] ?? c.paragraphs.length
      return c.paragraphs.slice(start, end).map((p) => p.original).join('')
    }
    const c = book.chapters.find((x) => x.no === Number(ch))
    return c ? c.paragraphs.map((p) => p.original).join('') : null
  }
  let nArt = 0, nFig = 0, nBadCite = 0
  let nWidget = 0
  let nRedReviewed = 0
  const cover = {}
  for (const corpus of corpora) {
    const dir = path.join(ROOT, `src/data/${corpus}/baihua`)
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const slug = f.replace(/\.json$/, '')
      const book = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
      for (const ch of Object.keys(book)) {
        const a = book[ch]
        const tag = `白话 ${corpus}/${slug}#${ch}`
        nArt++
        cover[`${corpus}/${slug}`] = (cover[`${corpus}/${slug}`] || 0) + 1
        // 脊柱:中心思想/hero + 分节 + 逐句引文
        if (!a.centralIdea && !a.hero) err(`${tag}: 缺中心思想/hero`)
        const blocks = Array.isArray(a.blocks) ? a.blocks : []
        if (blocks.length < 3) err(`${tag}: blocks 过少(${blocks.length})`)
        if (blocks.filter((b) => b.type === 'h2').length < 1) err(`${tag}: 无分节(h2)`)
        const quotes = blocks.filter((b) => b.type === 'quote')
        if (quotes.length < 1) err(`${tag}: 无逐句引文(quote)`)
        // 引文逐字命中站内原文(仿 debate cite)
        const text = chapterText(corpus, slug, ch)
        if (text === null) err(`${tag}: 章节原文缺失,无法校引文`)
        else for (const q of quotes) {
          if (q.original && !text.includes(q.original)) { err(`${tag}: 引文非原文子串「${q.original.slice(0, 14)}…」`); nBadCite++ }
        }
        // 配图:有 svg、不写死前景色
        for (const b of blocks) {
          if (b.type !== 'figure') continue
          nFig++
          if (!b.svg || !b.svg.includes('<svg')) err(`${tag}: figure 缺 svg`)
          else if (/(fill|stroke)\s*=\s*['"]#[0-9a-fA-F]/.test(b.svg) || /(fill|stroke)\s*:\s*#[0-9a-fA-F]/.test(b.svg)) {
            warn(`${tag}: figure SVG 疑写死颜色(应用 var()/currentColor)`)
          }
        }
        // widget 块(design-v23 §5):参数过与浏览器同一份的 schema 校验 —— 死 SVG 画错了机器查不出,
        // 参数错了查得出,这正是用 widget 取代手画图的意义。不合法即 error。
        for (const b of blocks) {
          if (b.type !== 'widget') continue
          nWidget++
          for (const m of validateWidget(b)) err(`${tag}: widget(${b.kind}) ${m}`)
        }
        // 富文本块(v22.1):pull 每章至多一处;label 只许短签;list/callout/steps 不许空
        const pulls = blocks.filter((b) => b.type === 'pull').length
        if (pulls > 1) err(`${tag}: pull 块 ${pulls} 处(每章至多 1 处)`)
        for (const b of blocks) {
          if (b.type === 'callout' && b.label && [...b.label].length > 12) {
            err(`${tag}: callout.label 过长(${[...b.label].length} 字)「${b.label}」——标签是排版短签,正文该放 items`)
          }
          if ((b.type === 'list' || b.type === 'callout' || b.type === 'steps') && !(b.items || []).length) {
            err(`${tag}: ${b.type} 块无 items`)
          }
        }
        // 红线软扫描(整篇,scripts/lib/redline.mjs):报命中片段;人读复核过且签名未变的章不再刷屏(仍计数)
        const { hits, sig } = redlineHits(corpus, a)
        if (hits.length) {
          const key = tag.replace(/^白话 /, '')
          const rv = REDLINE_REVIEWED[key]
          if (rv && rv.sig === sig) nRedReviewed++
          else warn(`${tag}: 疑触组红线词,请人工复核${rv ? '(复核后命中已变,重看)' : ''} —— ${hits.slice(0, 3).map((h) => `…${h.ctx}…`).join(' | ')}`)
        }
        // 段号引用越界(M1,2026-10-01):只扫我方文字(不含 quote / svg / widget)
        {
          const total = chapterParaCount(corpus, slug, ch)
          if (total) {
            const own = []
            if (a.subtitle) own.push(a.subtitle)
            if (a.centralIdea) own.push(a.centralIdea)
            for (const b of blocks) {
              if (b.type === 'quote' || b.type === 'widget') continue
              if (typeof b.text === 'string') own.push(b.text)
              if (typeof b.caption === 'string') own.push(b.caption)
              if (Array.isArray(b.items)) for (const it of b.items) own.push(typeof it === 'string' ? it : (it?.text || ''))
            }
            const bad = paraRefs(own.join('\n')).filter((n) => n === 0 || n > total)
            if (bad.length) warn(`${tag}: 段号引用越界 ${[...new Set(bad)].slice(0, 5).join('/')}(本章 ${total} 段,段号按 1 起算)`)
          }
        }
      }
    }
  }
  if (nArt) {
    const parts = Object.entries(cover).sort().map(([k, n]) => `${k} ${n}`).join(' · ')
    infos.push(`白话覆盖: ${nArt} 章 · ${nFig} 图 · ${nWidget} 交互件 · ${nBadCite} 坏引文 | ${parts}` + (nRedReviewed ? ` · 红线已人读复核 ${nRedReviewed} 章` : ''))
  }
}

// ---------- 7e. 全站时间轴(src/data/timeline.json)----------
// 一书一条:slug 须真有其书、from≤to、c 合法、有年代的落在朝代带内;书目里有而时间轴漏掉的报 warning(加书提醒)。
{
  const tf = path.join(ROOT, 'src/data/timeline.json')
  if (fs.existsSync(tf)) {
    const tl = JSON.parse(fs.readFileSync(tf, 'utf8'))
    const CS = new Set(['sure', 'approx', 'disputed', 'pseudo'])
    const lo = Math.min(...tl.bands.map((b) => b.from)), hi = Math.max(...tl.bands.map((b) => b.to))
    const known = new Map()   // corpus → Set(slug)
    for (const d of fs.readdirSync(path.join(ROOT, 'src/data'), { withFileTypes: true })) {
      if (!d.isDirectory()) continue
      const f = path.join(ROOT, `src/data/${d.name}/texts.json`)
      if (!fs.existsSync(f)) continue
      const t = JSON.parse(fs.readFileSync(f, 'utf8'))
      known.set(d.name, new Set((t.texts || t).map((b) => b.slug)))
    }
    const seen = new Set()
    let nDated = 0, nPseudo = 0
    for (const it of tl.items) {
      const key = `${it.corpus}/${it.slug}`
      if (seen.has(key)) err(`timeline: ${key} 重复`)
      seen.add(key)
      if (!CS.has(it.c)) err(`timeline: ${key} 的 c「${it.c}」不合法`)
      if (it.corpus === 'yijing') { if (it.slug !== null) err('timeline: 易经总目 slug 应为 null') }
      else if (!known.get(it.corpus)?.has(it.slug)) err(`timeline: ${key} 在 texts.json 里没有这部书`)
      if (it.c === 'pseudo') { nPseudo++; continue }
      nDated++
      if (typeof it.from !== 'number' || typeof it.to !== 'number' || it.from > it.to) err(`timeline: ${key} 的 from/to 不合法(${it.from}–${it.to})`)
      else if (it.from < lo || it.from >= hi) err(`timeline: ${key} 的 from=${it.from} 落在朝代带之外`)
      if (!it.label) err(`timeline: ${key} 缺 label`)
    }
    for (const [corpus, slugs] of known) for (const slug of slugs) if (!seen.has(`${corpus}/${slug}`)) warn(`timeline: ${corpus}/${slug} 还没上时间轴(加书后补一条 src/data/timeline.json)`)
    // 人物:生卒/活动区间合法、组存在、所系之书真有其书
    const names = new Set()
    const rw = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/renwu.json'), 'utf8'))
    const yjIds = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/renwu.json'), 'utf8')).map((x) => x.id))
    const pids = new Set()
    for (const p of rw.people) {
      if (!p.id || pids.has(p.id)) err(`timeline 人物「${p.name}」id 缺失或重复`)
      pids.add(p.id)
      if (p.yijing && !yjIds.has(p.yijing)) err(`人物志「${p.name}」yijing 指向不存在的易学人物 ${p.yijing}`)
      if (!p.yijing && (!Array.isArray(p.paragraphs) || p.paragraphs.length !== 2)) warn(`人物志「${p.name}」小传未齐(应两段)`)
      for (const para of p.paragraphs || []) { const n = [...para].length; if (n < 80 || n > 300) warn(`人物志「${p.name}」一段小传 ${n} 字,宜在 120–220`) }
      const who = `timeline 人物「${p.name}」`
      if (names.has(p.name)) err(`${who} 重复`)
      names.add(p.name)
      if (!['sure', 'approx', 'disputed'].includes(p.c)) err(`${who} 的 c「${p.c}」不合法`)
      if (typeof p.from !== 'number' || typeof p.to !== 'number' || p.from > p.to) err(`${who} 的 from/to 不合法`)
      else if (p.from < lo || p.from >= hi) err(`${who} 的 from=${p.from} 落在朝代带之外`)
      if (p.group !== 'yijing' && !known.has(p.group)) err(`${who} 的 group「${p.group}」不是站内的组`)
      for (const slug of p.books || []) if (p.group !== 'yijing' && !known.get(p.group)?.has(slug)) err(`${who} 所系之书 ${p.group}/${slug} 不存在`)
      if (!p.label || !p.note) err(`${who} 缺 label 或 note`)
    }
    infos.push(`全站时间轴: ${nDated} 部有年代 · ${nPseudo} 部托名不上轴 · 人物志 ${rw.people.length} 人(${rw.people.filter((p) => p.yijing || p.paragraphs?.length === 2).length} 有小传)`)
  }
}

// ---------- 7f. 二十四期 · 交互化改造的校验闸(design-v24 §0.2) ----------
// 每件一个模块 scripts/lib/check-<name>.mjs,默认导出 check(ctx);模块不存在即跳过(代理逐件交付,主会话逐件接)。
// ctx.chapterText(corpus, slug, ch) 返回「章题 + 全部段落原文」拼接,凡指章必回查 kw / quote。
{
  const gates = [
    'check-hanfeizi-chushuo', 'check-lunyu-people', 'check-cantongqi-moon', 'check-fo-concepts',
    'check-ru-lineage', 'check-zhuangzi-fables', 'check-rhyme', 'check-shijing-map', 'check-zhanguoce-map',
    'check-zhongyi-shapes', 'check-mengzi-people', 'check-chuanxilu-people', 'check-fo-lineage', 'check-tangshi-poets',
    'check-book-page', 'check-book-versions', 'check-reading-home', 'check-xiangzhu', 'check-guwen-punct', 'check-mingju',
    'check-ziwei-anxing', 'check-errata', 'check-chapter-sizes', 'check-yijing',
  ]
  const chCache = {}
  const chapterText = (corpus, slug, ch) => {
    const k = `${corpus}/${slug}`
    if (!(k in chCache)) {
      const f = path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`)
      chCache[k] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null
    }
    const book = chCache[k]
    if (!book) return null
    const c = (book.chapters || book).find((x) => x.no === ch)
    return c ? (c.title || '') + c.paragraphs.map((p) => (typeof p === 'string' ? p : p.original)).join('') : null
  }
  const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
  for (const g of gates) {
    const f = path.join(ROOT, `scripts/lib/${g}.mjs`)
    if (!fs.existsSync(f)) continue
    try {
      const mod = await import(f)
      await mod.default({ ROOT, err, warn, info: (m) => infos.push(m), readJson, chapterText })
    } catch (e) {
      err(`${g}: 闸本身抛错——${e.message}`)
    }
  }
}

// ---------- 8. 信息项 ----------
const translated = hexagrams.filter((h) => h.judgment?.translation).length
infos.push(`译文覆盖: ${translated}/64 卦(其余待补,见 scripts/authored/translations.json)`)
if (trigrams.length !== 8) err(`经卦应为 8,实为 ${trigrams.length}`)

// ---------- 输出 ----------
for (const i of infos) console.log('ℹ', i)
for (const w of warns) console.warn('⚠', w)
if (errors.length) {
  console.error(`\n✗ 校验失败,${errors.length} 个错误:`)
  for (const e of errors) console.error('  -', e)
  process.exit(1)
}
console.log(`✓ 校验通过:64 卦结构完整，内容抽查、卦变自检、glossary、八宫纳甲全部命中`)
