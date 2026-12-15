// 概念层(docs/desk-reading-spec.md §6.5、§6.7)的共用底座:批次定义、取书、年代排序、讲出典的注、Codex 子进程。
// 用的地方:concepts-prep.mjs / concepts-codex.mjs / concepts-apply.mjs。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { DESK_BOOKS, bookById } from './books.mjs'
import { makeBookGetter } from './check-desk-study.mjs'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const WORK_ROOT = path.join(ROOT, 'scripts/.desk-concepts')
export const workDir = (batch) => path.join(WORK_ROOT, batch)
export const len = (s) => [...String(s ?? '')].length
export const getBook = makeBookGetter()

const inGroup = (g) => DESK_BOOKS.filter((b) => b.group === g).map((b) => b.id)
/**
 * 批次:key → { kind: 'concept' | 'allusion', group(闸取站内导读的那一组), books: [书桌书 id] }。
 *   kind=concept 走「概念表 → 概念卡」;kind=allusion 走「典故表 → 故事」(§6.7 出典层)。
 *   lixue(近思录)与 xin(传习录、大学问)各自一批;dao 只取内丹三本;yijing 只取周易。
 */
export const BATCHES = {
  mingli: { kind: 'concept', group: 'mingli', books: inGroup('mingli') },
  zhongyi: { kind: 'concept', group: 'zhongyi', books: inGroup('zhongyi') },
  fo: { kind: 'concept', group: 'fo', books: inGroup('fo') },
  xin: { kind: 'concept', group: 'xin', books: inGroup('xin') },
  lixue: { kind: 'concept', group: 'ru', books: ['jinsilu'] },
  yijing: { kind: 'concept', group: 'yijing', books: ['yijing'] },
  dao: { kind: 'concept', group: 'dao', books: ['cantongqi', 'wuzhenpian', 'huangting'] },
  tangshi: { kind: 'allusion', group: 'tangshi', books: inGroup('tangshi') },
  songci: { kind: 'allusion', group: 'songci', books: inGroup('songci') },
  yuanqu: { kind: 'allusion', group: 'yuanqu', books: inGroup('yuanqu') },
  guwen: { kind: 'allusion', group: 'guwen', books: inGroup('guwen') },
  ru: { kind: 'allusion', group: 'ru', books: inGroup('ru') },
  fa: { kind: 'allusion', group: 'fa', books: inGroup('fa') },
  bing: { kind: 'allusion', group: 'bing', books: inGroup('bing') },
  zong: { kind: 'allusion', group: 'zong', books: inGroup('zong') },
  // 2026-12-02 推到其余几组(owner 12-01「推」):概念批次另起键(与同站的出典批次、已有概念批次不撞),group 仍是站内那一组(取导读用)
  laozhuang: { kind: 'concept', group: 'dao', books: ['daodejing', 'zhuangzi', 'liezi', 'wenzi'] },
  rujia: { kind: 'concept', group: 'ru', books: ['lunyu', 'mengzi', 'daxue', 'zhongyong', 'xunzi'] },
  fajia: { kind: 'concept', group: 'fa', books: inGroup('fa') },
  bingjia: { kind: 'concept', group: 'bing', books: ['sunzi', ...inGroup('bing')] },
  mojia: { kind: 'concept', group: 'mo', books: inGroup('mo') },
  zongheng: { kind: 'concept', group: 'zong', books: ['guiguzi', ...inGroup('zong')] },
  chushi: { kind: 'concept', group: 'moulue', books: ['changduanjing', 'caigentan', 'weiluyehua', 'xiaochuangyouji'] },
  shici: { kind: 'concept', group: 'tangshi', books: ['shijing', ...inGroup('tangshi'), ...inGroup('songci'), ...inGroup('yuanqu')] },
  wenti: { kind: 'concept', group: 'guwen', books: inGroup('guwen') },
  // 其余几组的出典批次(键带 dg,不与概念批次相撞;用处落在概念组的书上的,构建时并进那一组——resolveBases)。谋略只取真书四部
  daodg: { kind: 'allusion', group: 'dao', books: ['daodejing', 'zhuangzi', ...inGroup('dao')] },
  fodg: { kind: 'allusion', group: 'fo', books: inGroup('fo') },
  modg: { kind: 'allusion', group: 'mo', books: inGroup('mo') },
  mouluedg: { kind: 'allusion', group: 'moulue', books: ['changduanjing', 'caigentan', 'weiluyehua', 'xiaochuangyouji'] },
  xindg: { kind: 'allusion', group: 'xin', books: inGroup('xin') },
  zhongyidg: { kind: 'allusion', group: 'zhongyi', books: inGroup('zhongyi') },
  minglidg: { kind: 'allusion', group: 'mingli', books: inGroup('mingli') },
  // 2026-12-15 观数扩书五本补典故(minglidg 那一轮在 12-03,新五本还没进书桌);产出改号后并进 minglidg.json
  minglidg2: { kind: 'allusion', group: 'mingli', books: ['shenfeng', 'tanyuan', 'zengshan', 'meihua', 'ziwei'] },
}
// 2026-12-02 推到其余几组:各组的红线(站内各组既定口径,CLAUDE.md「必守的规矩」)
export const RED_OF_BATCH = {
  laozhuang: '道家只讲思想、寓言与源流,不作信仰宣化,不下吉凶、福报、成仙断语;《列子》《文子》的真伪如实存疑。',
  rujia: '儒家取思想史视角,如实讲书里的说法,不作成功学、道德训诫与现代借用。',
  fajia: '法家如实呈现其严刻与驭下之说,取思想史视角:不作权术教程,不作现代政治影射,不教人套用。',
  bingjia: '兵书取思想史与治军治国之说的视角,不作兵法实操,不教人套用。',
  mojia: '墨家取思想史视角,如实讲书里的说法,不作现代借用。',
  zongheng: '纵横家只作乱世的思想史标本:讲清它说了什么、怎么说,看穿而不教用,不作处世信条与话术教程。',
  chushi: '取思想史与处世研习的视角:不作成功学、心灵鸡汤,不教权术,不作人生启示。',
  shici: '取文学史与文体的视角,只讲体裁、格律、名目与用法,不作鸡汤与人生启示;《毛诗序》与今人读法并陈不裁断。',
  wenti: '取文章学与文献研习的视角,只讲文体、制度与名目,不作励志格言与人生启示,不作现代政治影射。',
}
/** 各阶段指令末尾的通则(concepts-codex 与 extras-codex 共用)。 */
export const COMMON = `
通则:
- 只读当前目录下的 in.json、只写 out.json;不要联网,不要读当前目录之外的任何文件,不要改 in.json。
- 全部一次写完整,不要只写一部分就停;最后一句话只说明写了多少条。
- 简体中文、全角标点、平实;字数照各字段的上限(写完数一下)。
- 写完自查一遍(可以用一小段脚本):out.json 是否合法 JSON、各字段字数是否合规。`
/** 一个批次的红线(写进各阶段指令;concepts-codex 与 extras-codex 共用)。batch = { key, group, … }。 */
export function redOf(batch) {
  return batch.group === 'mingli'
    ? '命理只讲书里怎么说、为什么这么说,不说吉凶应验、不替命主下断语。'
    : batch.group === 'zhongyi' ? '中医只讲字义、医史与原书结构,不述功效、用法、用量,不下疗效断语。'
    : batch.key === 'dao' ? '内丹只列出处与隐语所指,不演工法。'
    : batch.group === 'fo' ? '佛名相各经分歧并陈不裁断,不劝信。'
    : (RED_OF_BATCH[batch.key] || '') + '各家不一处并陈不裁断。'
}

/** 批次键 → 批次;不认的键报错退出。 */
export function batchOf(key) {
  const b = BATCHES[key]
  if (!b) { console.error(`✗ 不认识的批次「${key}」(可选:${Object.keys(BATCHES).join(' / ')})`); process.exit(2) }
  const missing = b.books.filter((id) => !bookById(id))
  if (missing.length) { console.error(`✗ 批次 ${key} 里的书不在书目里:${missing.join(' ')}`); process.exit(2) }
  return { key, ...b }
}

// 成书先后:取站内 timeline.json 里该书(corpus + slug)的起年;查不到的排在后面,同年 / 都查不到按书目次序
let timeline = null
export function eraKey(bookId) {
  timeline ??= JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/timeline.json'), 'utf8')).items
  const b = bookById(bookId)
  const [corpus, slug] = b?.sources?.[0] || []
  const it = timeline.find((x) => x.corpus === corpus && (x.slug === slug || (corpus === 'yijing' && x.slug == null)))
  return it ? it.from : Infinity
}
export function chronological(ids) {
  return ids.map((id, i) => ({ id, i, y: eraKey(id) })).sort((a, b) => (a.y === b.y ? a.i - b.i : a.y < b.y ? -1 : 1)).map((x) => x.id)
}
// 书名:书目表里没有 title 的(多数书)退到本机内容包清单 public/desk/v1/manifest.json;再没有才用 id
let manifestTitles = null
const manifestTitle = (id) => {
  if (!manifestTitles) {
    manifestTitles = {}
    try { const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/desk/v1/manifest.json'), 'utf8')); for (const b of m.books || m) manifestTitles[b.id] = b.title } catch { /* 没建过内容包 */ }
  }
  return manifestTitles[id]
}
export const titleOf = (id) => {
  const p = getBook(id)
  return bookById(id)?.title || p?.title || manifestTitle(id) || id
}

/** 讲出典的注:x 里有这些措辞(粗筛,命中数在 prep 的输出里报)。 */
export const ALLUSION_RE = /典出|语出|出自《|出于《|出《|见《|事见|语本|本于|取自《|源出|化用|用[^，。；]{1,14}典|用[^，。；]{1,10}事|《[^》]{1,14}》(?:云|曰|有)/

/** 一本书的各段:[{ ch, seg, o, t, n }](遍历用)。 */
export function* walkSegs(bookId) {
  const p = getBook(bookId)
  if (!p) return
  for (const c of p.chapters || []) {
    const segs = c.segs || []
    for (let i = 0; i < segs.length; i++) yield { ch: c.no, chTitle: c.title, seg: i, o: segs[i].o || '', t: segs[i].t || '', n: segs[i].n || [] }
  }
}

// ———— Codex 子进程(照 notes-codex.mjs:stdin 关掉,不然 codex 会卡在等输入) ————
export const TIMEOUT = Number(process.env.CODEX_TIMEOUT_MIN || 20) * 60 * 1000
export function runCodex(tag, instruction, files, { timeout = TIMEOUT } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `desk-concepts-${tag}-`))
  for (const [from, to] of files) fs.copyFileSync(from, path.join(tmp, to))
  const t0 = Date.now()
  return new Promise((resolve) => {
    // 换模型 / 推理强度只走环境变量(CODEX_MODEL、CODEX_EFFORT),不设则用 ~/.codex/config.toml 的默认
    const extra = [...(process.env.CODEX_MODEL ? ['-m', process.env.CODEX_MODEL] : []), ...(process.env.CODEX_EFFORT ? ['-c', `model_reasoning_effort=${process.env.CODEX_EFFORT}`] : [])]
    const p = spawn('codex', ['exec', ...extra, '--skip-git-repo-check', '-C', tmp, '-s', 'workspace-write', instruction], { stdio: ['ignore', 'pipe', 'pipe'] })
    let log = ''
    p.stdout.on('data', (d) => { log += d }); p.stderr.on('data', (d) => { log += d })
    const timer = setTimeout(() => p.kill('SIGKILL'), timeout)
    p.on('error', (e) => { clearTimeout(timer); resolve({ tmp, code: -1, sec: 0, tokens: '', log: String(e) }) })
    p.on('close', (code) => {
      clearTimeout(timer)
      const sec = Math.round((Date.now() - t0) / 1000)
      const tok = /tokens used[^\d]*([\d,]+)/i.exec(log)?.[1] || ''
      resolve({ tmp, code, sec, tokens: tok, log })
    })
  })
}
/** 限流 / 额度用完的日志特征(退出码 3 的判断补充,单看 exit code 不够时用)。 */
export const LIMIT_RE = /rate.?limit|usage limit|quota|429|too many requests|exceeded/i

// 概念表的校验:id 形态、名字与别称全表不相撞、前置指得到且无环(concepts-codex 的 table 阶段与人工审订脚本共用)
const TABLE_ID_RE = /^[a-z][a-z0-9]*$/, TABLE_NAME_MAX = 12
export function sanitizeTable(cands, { termSet = null } = {}) {
  const log = {}
  const bump = (r) => { log[r] = (log[r] || 0) + 1 }
  const out = [], ids = new Set(), owner = new Map()
  for (const c of Array.isArray(cands) ? cands : []) {
    if (!c || typeof c !== 'object') { bump('不是对象'); continue }
    if (typeof c.id !== 'string' || !TABLE_ID_RE.test(c.id)) { bump('id 不合法'); continue }
    if (ids.has(c.id)) { bump('id 重复'); continue }
    if (typeof c.name !== 'string' || !c.name || len(c.name) > TABLE_NAME_MAX) { bump('name 不合法'); continue }
    if (!['basic', 'concept'].includes(c.tier)) { bump('tier 不合法'); continue }
    if (owner.has(c.name)) { bump('名字与别的概念撞了(整条弃)'); continue }
    owner.set(c.name, c.id)
    const aliases = []
    for (const a of Array.isArray(c.aliases) ? c.aliases : []) {
      if (typeof a !== 'string' || !a || a === c.name) { bump('别称为空或等于名字'); continue }
      if (owner.has(a)) { bump('别称与别的名字 / 别称相撞(弃该别称)'); continue }
      if (termSet && !termSet.has(a)) { bump('别称不在 terms 里(弃该别称)'); continue }
      owner.set(a, c.id); aliases.push(a)
    }
    ids.add(c.id)
    out.push({ id: c.id, name: c.name, aliases, tier: c.tier, needs: Array.isArray(c.needs) ? [...new Set(c.needs.filter((n) => typeof n === 'string'))] : [], why: typeof c.why === 'string' ? c.why.slice(0, 80) : '' })
  }
  for (const c of out) {
    const before = c.needs.length
    c.needs = c.needs.filter((n) => n !== c.id && ids.has(n))
    if (c.needs.length < before) log['前置指不到(或指自己),已去掉'] = (log['前置指不到(或指自己),已去掉'] || 0) + before - c.needs.length
  }
  // 成环:DFS 遇回边去掉那条边
  const byId = Object.fromEntries(out.map((c) => [c.id, c]))
  const color = {}
  const dfs = (id) => {
    color[id] = 1
    for (const n of [...byId[id].needs]) {
      if (color[n] === 1) { byId[id].needs = byId[id].needs.filter((x) => x !== n); bump('前置成环,已去掉一条边') }
      else if (!color[n]) dfs(n)
    }
    color[id] = 2
  }
  for (const c of out) if (!color[c.id]) dfs(c.id)
  return { list: out, log }
}
