// localStorage 薄封装 — JSON 解析失败时静默重置该键

const PREFIX = 'guanxiang.v1.'

// Keep this client list in sync with the independent backend allow-list in
// functions/api/[[route]].js.
export const DATA_KEYS = ['settings', 'quoteTheme', 'bookmarks', 'notes', 'divinations', 'reading', 'readPos', 'recentHexagrams', 'progress', 'corpusMarks', 'corpusNotes', 'readDays', 'highlights', 'finished', 'reviews', 'drillRecs', 'studyList', 'chapterMarks']
const DATA_KEY_SET = new Set(DATA_KEYS)
const SYNC_DEFAULTS = {
  settings: null,
  quoteTheme: null,
  bookmarks: {},
  notes: null,
  divinations: [],
  reading: null,
  readPos: {},   // 段级续读(2026-07-30 起入 DATA_KEYS 却漏了默认值:没读过段的用户会发 value=undefined → 服务端 400)
  recentHexagrams: [],
  progress: {},
  corpusMarks: {},
  corpusNotes: {},
  readDays: {},   // 阅读时长日聚合(研读统计,2026-10-01):day|corpus|slug|ch|dev → {sec, n, at}
  // 以下两键由原生 App「观象 · 书桌」写入(2026-11-22);highlights 网页阅读页 2026-12 起也读写(见 getHighlights),finished 只原样收发
  highlights: {}, // 划线与批注:记录 id(UUID) → {book, corpus, slug, ch, no, layer, seg, start, end, text, color, note?, at} 或 {deleted:true, at}
  finished: {},   // 学完的书:'corpus:slug' → {at} 或 {deleted:true, at}
  reviews: {},    // 书桌「温故 · 温习」进度(2026-12-07):划线 id → 温习卡;'log|日|设备' → 记账。网页端同样只原样收发
  drillRecs: {},  // 背诵与自测「会了 / 再来」(2026-12-07 入云):'<组>#<条>' → {n, last?, again?, at} 或 {deleted:true, at}
  // 我的书房(2027-01-01):书单 'corpus:slug' → {at} 或墓碑;逐章「读过」'corpus|slug|ch' → {done:true|false, at}(false = 手动划掉,自动判定不再动它)
  studyList: {},
  chapterMarks: {},
}
let applyingSyncResult = false

function key(k) { return PREFIX + k }

function get(k, fallback = null) {
  try {
    const raw = localStorage.getItem(key(k))
    if (raw === null) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function set(k, value) {
  try {
    localStorage.setItem(key(k), JSON.stringify(value))
    if (DATA_KEY_SET.has(k) && !applyingSyncResult) {
      const meta = get('syncMeta', {})
      const nextMeta = meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {}
      localStorage.setItem(key('syncMeta'), JSON.stringify({ ...nextMeta, [k]: Date.now() }))
      if (typeof window !== 'undefined' && typeof window.CustomEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent('gx:data-changed', { detail: { key: k } }))
      }
    }
    return true
  } catch { return false /* 配额满 / 隐私模式不可写 */ }
}

function remove(k) {
  localStorage.removeItem(key(k))
}

// ── Auth hint ─────────────────────────────────────────────
// 只提示浏览器曾登录过,让 AuthProvider 决定是否请求 /api/me。它不是用户数据,
// 不参与导出/导入/「清空本地数据」,退出登录时单独移除。
export function hasAuthHint() { return get('authHint', false) === true }
export function saveAuthHint() { return set('authHint', true) }
export function clearAuthHint() { remove('authHint') }

// ── 勘误:上次看到哪天 ─────────────────────────────────────
// 只管页脚那个小点亮不亮,记在本机,不同步、不导出。
export function getErrataSeen() { return get('errataSeen', null) }
export function setErrataSeen(date) { return set('errataSeen', date) }

// ── Settings ─────────────────────────────────────────────
const FONT_SCALE_TIER = 2
const LEGACY_FONT_SCALES = [0.9, 1, 1.15, 1.35]
export const FONT_SCALE_STEPS = [[1, '小'], [1.15, '中'], [1.35, '大'], [1.55, '特大']]

export const DEFAULT_SETTINGS = {
  theme: 'system', // 'light'(观火·宣纸) | 'paper-white'(观素·纯白) | 'dark'(观水) | 'system'
  showTranslation: true,
  fontScale: 1.15, // 1 | 1.15 | 1.35 | 1.55
  readWidth: 'normal', // 'narrow' | 'normal' | 'wide'
  transLayout: 'stack', // 'stack'(译文在下) | 'side'(原文/译文左右对照)
  // 白话/观书文章正文的字体。'serif' = 与站内其余部分同一款(Noto Serif SC,OFL-1.1 自托管);
  // 'sans' = 系统无衬线栈(苹方/冬青黑…,不打包字体文件、无分发授权问题)。默认跟站内一致。
  readFont: 'serif', // 'serif'(字体一·宋) | 'sans'(字体二·黑)
  quoteTheme: 'classic', // 'classic'(朱印经典) | 'ink'(水墨留白) | 'moon'(暗夜月白)
  // 诗词曲格律层(design-v24 §7.3):唐诗/宋词/元曲阅读页原文下标 平仄 ○●◐ 与句末韵部。默认关——开了才载韵书。
  prosody: false,
  // 研读统计(2026-10-01 owner 定默认开):登录后把阅读时长日聚合随同步计入账号,仅收阅读时长、用于网站优化;关了只留本机
  shareReading: true,
  // 字词注释(简注 + 详注)总开关:关了原文不标任何下划线。默认开
  showNotes: true,
  // 详注层(docs/xiangzhu-spec.md,每百字 12–14 条)单独可关:关了只留简注。默认开;总开关关时它不起作用
  showXiangzhu: true,
  // 读法层(docs/desk-reading-spec.md §7.2):有读法包的书,阅读页上叠一层结构标注(字都取自人审过的读法包,不另讲解)。
  // 说话人与分节 / 论证步骤默认开(是原文本身的结构);段旨默认关(一段一句,密的书近千条,开着会把正文压成一串标签);
  // 章首前置条默认开(一行,点了才出卡)
  readSpeakers: true,
  readSections: true,
  readGist: false,
  readNeeds: true,
  // 筛读条(读法包 paths)默认出;分行读(读法包 parallel 的章一句一行)默认关
  readPaths: true,
  readLines: false,
}
const VALID_THEMES = ['light', 'paper-white', 'dark', 'system']
const VALID_FONT_SCALES = FONT_SCALE_STEPS.map(([value]) => value)
const VALID_READ_WIDTHS = ['narrow', 'normal', 'wide']
const VALID_TRANS_LAYOUTS = ['stack', 'side']
const VALID_READ_FONTS = ['serif', 'sans']
const VALID_QUOTE_THEMES = ['classic', 'ink', 'moon']

// 白名单校验:旧结构/损坏值不直接进 state(防非法 fontScale 写入 --font-scale 等)
export function getSettings() {
  const saved = get('settings', null)
  let stored = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : null

  // v2 字号档位按序号迁移,不能仅靠值白名单判断(新旧 1/1.15/1.35 重叠)。
  // fontScaleTier 随 settings 持久化/同步,保证本地、导入或云端数据都只迁移一次。
  if (stored && stored.fontScaleTier !== FONT_SCALE_TIER) {
    const legacyIndex = LEGACY_FONT_SCALES.indexOf(stored.fontScale)
    const fontScale = stored.fontScale === 1.55
      ? 1.55
      : legacyIndex >= 0
        ? FONT_SCALE_STEPS[legacyIndex][0]
        : DEFAULT_SETTINGS.fontScale
    stored = { ...stored, fontScale, fontScaleTier: FONT_SCALE_TIER }
    saveSettings(stored)
  }

  const s = { ...DEFAULT_SETTINGS, ...stored }
  if (!VALID_THEMES.includes(s.theme)) s.theme = DEFAULT_SETTINGS.theme
  if (!VALID_FONT_SCALES.includes(s.fontScale)) s.fontScale = DEFAULT_SETTINGS.fontScale
  if (!VALID_READ_WIDTHS.includes(s.readWidth)) s.readWidth = DEFAULT_SETTINGS.readWidth
  if (!VALID_TRANS_LAYOUTS.includes(s.transLayout)) s.transLayout = DEFAULT_SETTINGS.transLayout
  if (!VALID_READ_FONTS.includes(s.readFont)) s.readFont = DEFAULT_SETTINGS.readFont
  s.quoteTheme = getQuoteTheme()
  s.showTranslation = !!s.showTranslation
  s.prosody = !!s.prosody
  s.showNotes = s.showNotes !== false
  s.showXiangzhu = s.showXiangzhu !== false
  s.readSpeakers = s.readSpeakers !== false
  s.readSections = s.readSections !== false
  s.readGist = s.readGist === true
  s.readNeeds = s.readNeeds !== false
  s.readPaths = s.readPaths !== false
  s.readLines = s.readLines === true
  delete s.fontScaleTier
  return s
}

export function saveSettings(s) {
  // quoteTheme 有规格指定的独立键；保存其他设置时仍以该键为准，避免旧 context 覆盖新选项。
  set('settings', { ...s, fontScaleTier: FONT_SCALE_TIER, quoteTheme: getQuoteTheme() })
}

// ── Quote card theme ──────────────────────────────────────
// 独立键 guanxiang.v1.quoteTheme，便于分享卡单独记忆、导入导出与日后扩主题。
export function getQuoteTheme() {
  const saved = get('quoteTheme', null)
  if (VALID_QUOTE_THEMES.includes(saved)) return saved
  // 兼容曾随 settings 导入的值；独立键仍是当前版本的唯一写入目标。
  const legacy = get('settings', null)?.quoteTheme
  return VALID_QUOTE_THEMES.includes(legacy) ? legacy : DEFAULT_SETTINGS.quoteTheme
}

export function saveQuoteTheme(theme) {
  const next = VALID_QUOTE_THEMES.includes(theme) ? theme : DEFAULT_SETTINGS.quoteTheme
  set('quoteTheme', next)
  saveSettings({ ...getSettings(), quoteTheme: next })
  return next
}

// ── Bookmarks ─────────────────────────────────────────────
function getBookmarksMap() {
  const saved = get('bookmarks', {})
  if (!Array.isArray(saved)) return saved && typeof saved === 'object' ? saved : {}

  const at = new Date().toISOString()
  const migrated = Object.fromEntries(saved.map(id => [id, { at }]))
  set('bookmarks', migrated)
  return migrated
}

export function getBookmarks() {
  return Object.entries(getBookmarksMap())
    .filter(([, item]) => item?.deleted !== true)
    .sort(([, a], [, b]) => (a.at || '').localeCompare(b.at || ''))
    .map(([id]) => Number(id))
}

export function toggleBookmark(id) {
  const bookmarks = getBookmarksMap()
  const current = bookmarks[id]
  const at = new Date().toISOString()
  bookmarks[id] = current && current.deleted !== true ? { deleted: true, at } : { at }
  set('bookmarks', bookmarks)
  return getBookmarks()
}

// ── Notes ──────────────────────────────────────────────────
// 整卦笔记的写入面已下线(#158,位置将改作评论);getNotes 仍保留供「我的·笔记」
// 只读展示存量笔记,不删旧数据。
export function getNotes() {
  const notes = get('notes', {})
  return notes && typeof notes === 'object' && !Array.isArray(notes) ? notes : {}
}

// ── Divinations (history) ──────────────────────────────────
const MAX_DIVINATIONS = 200
export function getDivinationsRaw() { return get('divinations', []) }
export function getDivinations() { return getDivinationsRaw().filter(d => d.deleted !== true) }
export function saveDivination(entry) {
  const list = getDivinationsRaw()
  const createdAt = new Date().toISOString()
  list.unshift({ ...entry, id: Date.now(), createdAt, at: createdAt })

  let activeCount = 0
  const capped = list.filter((d) => {
    if (d.deleted === true) return true
    activeCount += 1
    return activeCount <= MAX_DIVINATIONS
  })
  set('divinations', capped)
}
export function deleteDivination(id) {
  const at = new Date().toISOString()
  const list = getDivinationsRaw().map(d => d.id === id ? { id, deleted: true, at } : d)
  set('divinations', list)
}
export function saveDivinations(list) { set('divinations', list) }
// 验占回填(v10 §2):outcome = { verdict: 'ying'|'partial'|'bu', note, recordedAt };旧条目无此字段视同待验
export function setDivinationOutcome(id, verdict, note) {
  const list = getDivinationsRaw()
  const d = list.find(x => x.id === id && x.deleted !== true)
  if (!d) return
  const at = new Date().toISOString()
  d.outcome = verdict ? { verdict, note: note || '', recordedAt: at } : null
  d.at = verdict ? d.outcome.recordedAt : at
  set('divinations', list)
}

// ── 读经站段落收藏 / 笔记(Tier 2)──────────────────────────
// 锚 key = corpus:slug:章:段(slug 全站唯一,不跨站碰撞)。dao 站 corpus 传 'dao'。
function markKey(corpus, slug, ch, i) { return `${corpus}:${slug}:${ch}:${i}` }

function withoutDeleted(items) {
  return Object.fromEntries(Object.entries(items).filter(([, item]) => item?.deleted !== true))
}

export function getCorpusMarks() { return withoutDeleted(get('corpusMarks', {})) }
export function toggleCorpusMark(corpus, slug, ch, i, snippet) {
  const m = get('corpusMarks', {})
  const k = markKey(corpus, slug, ch, i)
  if (m[k] && m[k].deleted !== true) m[k] = { deleted: true, at: new Date().toISOString() }
  else m[k] = { corpus, slug, ch, i, snippet: (snippet || '').slice(0, 60), at: new Date().toISOString() }
  set('corpusMarks', m)
  return withoutDeleted(m)
}

export function getCorpusNotes() { return withoutDeleted(get('corpusNotes', {})) }
export function saveCorpusNote(corpus, slug, ch, i, text, snippet) {
  const n = get('corpusNotes', {})
  const k = markKey(corpus, slug, ch, i)
  if (!text.trim()) n[k] = { deleted: true, at: new Date().toISOString() }
  else n[k] = { corpus, slug, ch, i, text, snippet: (snippet || '').slice(0, 60), at: new Date().toISOString() }
  set('corpusNotes', n)
  return withoutDeleted(n)
}

// ── 划线与批注(与原生 App「观象 · 书桌」同一份,键 highlights)──────────────
// 记录 id(大写 UUID)→ {book, corpus, slug, ch, no, layer, seg, start, end, text, color, note?, at};删 = 墓碑 {deleted:true, at}。
// 云同步逐条按 at 新者胜。网页只动自己点到的那一条:别的层(白话 b / b:<篇键>)、别的书的记录原样留着。
function highlightMap() {
  const v = get('highlights', {})
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}
/** 活的划线:id → 记录(带上 id 字段,存的时候不带)。 */
export function getHighlights() {
  const out = {}
  for (const [id, r] of Object.entries(highlightMap())) {
    if (!r || typeof r !== 'object' || r.deleted === true) continue
    out[id] = { ...r, id }
  }
  return out
}
const HL_FIELDS = ['book', 'corpus', 'slug', 'ch', 'no', 'layer', 'seg', 'start', 'end', 'text', 'color', 'note', 'at']
function hlStored(r) {
  const o = {}
  for (const k of HL_FIELDS) if (r[k] !== undefined && r[k] !== null) o[k] = r[k]
  if (typeof o.note === 'string' && !o.note.trim()) delete o.note
  return o
}
/** 新加几条(跨段拆成的几条一起加,一次落盘)。recs 须带 id。 */
export function addHighlights(recs) {
  const m = highlightMap()
  for (const r of recs) if (r?.id) m[r.id] = hlStored(r)
  set('highlights', m)
  return getHighlights()
}
/** 改一条(颜色 / 批注):记新时间;批注空了就去掉 note。已删或不存在的不动。 */
export function updateHighlight(id, patch) {
  const m = highlightMap()
  const r = m[id]
  if (!r || r.deleted === true) return getHighlights()
  const next = { ...r, ...patch, at: new Date().toISOString() }
  if (Object.hasOwn(patch, 'note')) {
    const t = typeof patch.note === 'string' ? patch.note.trim() : ''
    if (t) next.note = t; else delete next.note
  }
  m[id] = hlStored(next)
  set('highlights', m)
  return getHighlights()
}
/** 删一条:写墓碑(同步时别的设备也跟着删)。 */
export function deleteHighlight(id) {
  const m = highlightMap()
  if (!m[id] || m[id].deleted === true) return getHighlights()
  m[id] = { deleted: true, at: new Date().toISOString() }
  set('highlights', m)
  return getHighlights()
}

// ── 我的书房:书单与逐章「读过」(2027-01-01)──────────────────
// 书单默认空,读者自己开;移出书单只留墓碑,阅读记录不动。规则与计算在 features/shufang/progress.js。
const objectOf = (k) => { const v = get(k, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} }
export function getStudyList() { return withoutDeleted(objectOf('studyList')) }
export function setInStudyList(bookKey, on) {
  const m = objectOf('studyList')
  if (!!on === !!(m[bookKey] && m[bookKey].deleted !== true)) return getStudyList()
  const at = new Date().toISOString()
  m[bookKey] = on ? { at } : { deleted: true, at }
  set('studyList', m)
  return getStudyList()
}
export function getChapterMarks() { return withoutDeleted(objectOf('chapterMarks')) }
/** 记几章的「读过」:entries = [[key, done, at?]]。at 不给 = 此刻(手动);自动判定给那一次阅读的时间,免得盖过别的设备上更晚的手动改动。 */
export function saveChapterMarks(entries) {
  if (!entries.length) return
  const m = objectOf('chapterMarks')
  const now = new Date().toISOString()
  for (const [k, done, at] of entries) m[k] = { done: !!done, at: at || now }
  set('chapterMarks', m)
}
/** 学完的书(书桌那边点的「学完」):'corpus:slug' → {at} */
export function getFinished() { return withoutDeleted(objectOf('finished')) }

// ── Reading progress ──────────────────────────────────────
export function getReadingProgress() {
  const reading = get('reading', {})
  return reading && typeof reading === 'object' && !Array.isArray(reading) ? reading : {}
}
export function saveReadingProgress(book, chapter) {
  const p = getReadingProgress()
  set('reading', { ...p, [book]: chapter })
}

// ── 段级续读位置(owner 2026-07-30)──────────────────────
// 旧的 reading 只记到「章」,打开 403 段的传习录卷下给你第 1 段,等于没记。
// 这里另存一个键记「书→{章,段}」,旧键不动(书架/门户足迹/续读章都还读它),零破坏。
export function getReadPos() {
  const v = get('readPos', {})
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}
export function saveReadPos(book, chapter, seg) {
  const p = getReadPos()
  set('readPos', { ...p, [book]: { ch: chapter, seg } })
}

// ── 读法:筛读路径(本机)、背诵与自测记录(入云同步)────────────────────
// readPath:{ "corpus/slug": 路径键 } —— 阅读页选了哪条筛读路径(空 = 通读)。不在 DATA_KEYS,只在本机
export function getReadPath(book) {
  const v = get('readPath', {})
  return (v && typeof v === 'object' && !Array.isArray(v) && typeof v[book] === 'string') ? v[book] : ''
}
export function setReadPath(book, key) {
  const v = get('readPath', {})
  const o = v && typeof v === 'object' && !Array.isArray(v) ? { ...v } : {}
  if (key) o[book] = key; else delete o[book]
  set('readPath', o)
}
// drillRecs(2026-12-07 起入云,MAP 类逐条 at 新者胜):平铺一层,
//   「<组>#<条>」→ { n 会了几次, last? 最近会了, again? 最近再来, at }
// 组 = reciteKey / quizKey(「书|recite|组名」「书|题型[|组名]」),条 = 记录键(「章.段」「章」…);时间是 Unix 秒(可带小数),
// 同书桌 ReciteStore.Rec 的字段与单位,书桌日后接同步可直接解码;at = max(last, again) 的 ISO,服务端按它取新者。
// 删除走墓碑 {deleted:true, at}(眼下没有删除入口,读的时候跳过)。
// 949be18e 那一版存的是两层 { 组: { 条: {n, last, again} } }、毫秒——读到即摊平、换成秒、写回一次。
export const DRILL_SEP = '#'
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const isDrillRec = (r) => isObj(r) && (r.deleted === true || typeof r.n === 'number')
export function drillAt(r) {
  const t = Math.max(Number(r?.last) || 0, Number(r?.again) || 0)
  return new Date(Math.round(t * 1000)).toISOString()
}
/** 旧两层形状 → 平铺(毫秒 → 秒)。已是平铺的原样返回(同一对象)。 */
export function flattenDrillRecs(v) {
  if (!isObj(v)) return {}
  const entries = Object.entries(v)
  if (entries.every(([, r]) => isDrillRec(r))) return v
  const out = {}
  for (const [k, r] of entries) {
    if (isDrillRec(r)) { out[k] = r; continue }
    if (!isObj(r)) continue
    for (const [item, x] of Object.entries(r)) {
      if (!isObj(x)) continue
      const rec = { n: Number(x.n) || 0 }
      if (Number(x.last) > 0) rec.last = Number(x.last) / 1000
      if (Number(x.again) > 0) rec.again = Number(x.again) / 1000
      rec.at = drillAt(rec)
      out[`${k}${DRILL_SEP}${item}`] = rec
    }
  }
  return out
}
function allDrillRecs() {
  const raw = get('drillRecs', {})
  const flat = flattenDrillRecs(raw)
  if (flat !== raw) set('drillRecs', flat)
  return flat
}
/** 一组的记录:{ 条: {n, last?, again?} }(墓碑不算)。 */
export function getDrillRecs(group) {
  const pre = `${group}${DRILL_SEP}`
  const out = {}
  for (const [k, r] of Object.entries(allDrillRecs())) {
    if (!k.startsWith(pre) || !isObj(r) || r.deleted) continue
    out[k.slice(pre.length)] = r
  }
  return out
}
/** 记一次「会了」(known)或「再来」;now 毫秒。返回这一组的记录(同 getDrillRecs)。 */
export function markDrill(group, item, known, now = Date.now()) {
  const all = { ...allDrillRecs() }
  const k = `${group}${DRILL_SEP}${item}`
  const old = isObj(all[k]) && !all[k].deleted ? all[k] : {}
  const r = { n: Number(old.n) || 0, ...(old.last ? { last: old.last } : {}), ...(old.again ? { again: old.again } : {}) }
  const t = now / 1000
  if (known) { r.n += 1; r.last = t } else r.again = t
  r.at = drillAt(r)
  all[k] = r
  set('drillRecs', all)
  return getDrillRecs(group)
}

// ── Recent hexagrams ──────────────────────────────────────
export function getRecentHexagrams() { return get('recentHexagrams', []) }
export function addRecentHexagram(id) {
  const list = getRecentHexagrams().filter(x => x !== id)
  set('recentHexagrams', [id, ...list].slice(0, 10))
}

// ── Learning progress(读/练/用,v3 §7.3)─────────────────
const EMPTY_PROGRESS = { read: {}, quiz: {}, used: {} }

export function getProgress() {
  const p = get('progress', null)
  return { ...EMPTY_PROGRESS, ...(p || {}) }
}

export function markRead(topic) {
  const p = getProgress()
  if (p.read[topic]) return p
  p.read = { ...p.read, [topic]: new Date().toISOString() }
  set('progress', p)
  return p
}

export function markQuizResult(topic, correct, total) {
  const p = getProgress()
  const prev = p.quiz[topic] || { passed: false, best: 0 }
  p.quiz = {
    ...p.quiz,
    [topic]: {
      passed: prev.passed || correct === total,  // 只升不降
      best: Math.max(prev.best, correct),
      total,
      at: new Date().toISOString(),
    },
  }
  set('progress', p)
  return p
}

export function markMethodUsed(methodKey) {
  const p = getProgress()
  p.used = { ...p.used, [methodKey]: new Date().toISOString() }
  set('progress', p)
  return p
}

// ── Export / Import ───────────────────────────────────────
function hasMeaningfulSyncValue(dataKey, value) {
  if (value === null || value === undefined) return false
  if (Array.isArray(value)) return value.length > 0
  if (typeof value !== 'object') return true
  if (dataKey === 'progress') {
    return ['read', 'quiz', 'used'].some((section) => {
      const items = value[section]
      return items && typeof items === 'object' && Object.keys(items).length > 0
    })
  }
  return Object.keys(value).length > 0
}

export function getSyncSnapshot(now = Date.now()) {
  // Finish the existing lazy bookmark-array migration before collecting raw
  // sync data, so a pre-tombstone user's bookmarks cannot be mistaken for an
  // invalid collection and disappear on first login.
  getBookmarksMap()
  // getSettings() 遇旧字号档位会就地迁移并 set('settings'),顺手把 syncMeta.settings 盖成此刻——放在收快照之前做,
  // 否则这份快照里 settings 的 at 比 syncMeta 里的早一两毫秒,syncNow 回包后复核「快照时间未变」必不过、整轮作废
  // (重负载下 sync.test 偶发失败即此,2026-12-07)。
  const shareReadingOff = getSettings()?.shareReading === false

  const savedMeta = get('syncMeta', {})
  const syncMeta = savedMeta && typeof savedMeta === 'object' && !Array.isArray(savedMeta) ? savedMeta : {}
  const nextMeta = { ...syncMeta }
  let metaChanged = false
  const snapshot = {}
  for (const dataKey of DATA_KEYS) {
    let value = get(dataKey, SYNC_DEFAULTS[dataKey])
    // 背诵记录:949be18e 存的两层形状没被页面读过(没摊平)就先摊平再交,别把「组」当成一条记录推上去
    if (dataKey === 'drillRecs') value = flattenDrillRecs(value)
    const savedAt = syncMeta[dataKey]
    const hasSavedAt = typeof savedAt === 'number' && Number.isFinite(savedAt)
    const at = hasSavedAt ? savedAt : hasMeaningfulSyncValue(dataKey, value) ? now : 0
    snapshot[dataKey] = {
      value,
      at,
    }
    if (!hasSavedAt && at > 0) {
      nextMeta[dataKey] = at
      metaChanged = true
    }
  }
  if (metaChanged) {
    try { localStorage.setItem(key('syncMeta'), JSON.stringify(nextMeta)) } catch { /* best effort */ }
  }
  // 「把我的研读时长计入账号」关着:阅读时长只留本机,不上传
  if (shareReadingOff) delete snapshot.readDays
  return snapshot
}

export function applySyncSnapshot(data, syncedAt = Date.now()) {
  const savedMeta = get('syncMeta', {})
  const nextMeta = savedMeta && typeof savedMeta === 'object' && !Array.isArray(savedMeta) ? { ...savedMeta } : {}
  let allWritten = true
  applyingSyncResult = true
  try {
    for (const dataKey of DATA_KEYS) {
      if (dataKey === 'readDays' && getSettings()?.shareReading === false) continue   // 开关关着:本机的时长记录不被云端(可能已清空)覆盖
      const entry = data?.[dataKey]
      const value = entry && Object.hasOwn(entry, 'value') ? entry.value : SYNC_DEFAULTS[dataKey]
      if (!set(dataKey, value)) {
        allWritten = false
        continue
      }
      nextMeta[dataKey] = typeof entry?.at === 'number' && Number.isFinite(entry.at) ? entry.at : 0
    }
  } finally {
    applyingSyncResult = false
  }

  try {
    localStorage.setItem(key('syncMeta'), JSON.stringify(nextMeta))
    if (allWritten) localStorage.setItem(key('lastSyncAt'), JSON.stringify(syncedAt))
  } catch {
    return false
  }
  return allWritten
}

// 增量回包(服务端回 delta:true,docs/sync-delta.md):data 里只有与本机所交不同的键;
// 逐条合并的键是「部分表」,逐条盖进本机那份;其余键整值替换;回包里没有的键本机那份就是对的,不动。
const SYNC_MAP_KEYS = new Set(['corpusMarks', 'corpusNotes', 'bookmarks', 'readDays', 'highlights', 'finished', 'reviews', 'drillRecs', 'studyList', 'chapterMarks'])
export function applySyncDelta(data, syncedAt = Date.now()) {
  const savedMeta = get('syncMeta', {})
  const nextMeta = savedMeta && typeof savedMeta === 'object' && !Array.isArray(savedMeta) ? { ...savedMeta } : {}
  let allWritten = true
  applyingSyncResult = true
  try {
    for (const dataKey of DATA_KEYS) {
      const entry = data?.[dataKey]
      if (!entry || !Object.hasOwn(entry, 'value')) continue
      if (dataKey === 'readDays' && getSettings()?.shareReading === false) continue
      let value = entry.value
      if (SYNC_MAP_KEYS.has(dataKey)) {
        const local = get(dataKey, SYNC_DEFAULTS[dataKey])
        const base = local && typeof local === 'object' && !Array.isArray(local) ? local : {}
        value = { ...base, ...(value && typeof value === 'object' && !Array.isArray(value) ? value : {}) }
      }
      if (!set(dataKey, value)) {
        allWritten = false
        continue
      }
      nextMeta[dataKey] = typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : 0
    }
  } finally {
    applyingSyncResult = false
  }

  try {
    localStorage.setItem(key('syncMeta'), JSON.stringify(nextMeta))
    if (allWritten) localStorage.setItem(key('lastSyncAt'), JSON.stringify(syncedAt))
  } catch {
    return false
  }
  return allWritten
}

export function getLastSyncAt() {
  const value = get('lastSyncAt', null)
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function exportData() {
  const data = {}
  for (const k of DATA_KEYS) data[k] = get(k)
  set('lastExportAt', new Date().toISOString())   // 记录导出时点(不入 DATA_KEYS,不参与导出/清空)
  return data
}

// 每日一辩弹窗(v21 批2)——记当日已弹日期(不入 DATA_KEYS,不导出/清空)
export function getDailyDebateSeen() { return get('dailyDebateSeen', null) }
export function markDailyDebateSeen(day) { set('dailyDebateSeen', day) }

// 研读足迹统计(#149)——收藏/批注总数 + 是否曾导出备份。供「我的」里程碑文案与备份提示。
export function getStudyStats() {
  const marks = Object.keys(getCorpusMarks()).length
  const notes = Object.keys(getCorpusNotes()).length
  return { marks, notes, total: marks + notes, exported: !!get('lastExportAt') }
}

export function importData(data) {
  for (const k of DATA_KEYS) {
    if (data[k] !== undefined) set(k, data[k])
  }
}

export function clearAllData() {
  for (const k of DATA_KEYS) remove(k)
}

// ── 阅读时长(研读统计,2026-10-01;算法在 src/features/reading/readStats.js)──────
// readDays(入同步):day|corpus|slug|ch|dev → {sec, n, at}。dev 是本浏览器随机 id,与匿名埋点的 cid 无关、永不相连;
// 键含设备,跨设备合并零冲突(newest-wins 只发生在同一设备的自增上)。本机保留 400 天。
// readRecent(不同步):最近 300 次会话,给「最近看过」。
const READ_KEEP_DAYS = 400
const READ_MAX_KEYS = 2500
export function getReadDeviceId() {
  const cur = get('readDev', null)
  if (typeof cur === 'string' && cur.length >= 8) return cur
  const id = (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 16)
  try { localStorage.setItem(key('readDev'), JSON.stringify(id)) } catch { /* best effort */ }
  return id
}
function localDayOf(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function getReadDays() { const v = get('readDays', {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} }
export function getReadRecent() { const v = get('readRecent', []); return Array.isArray(v) ? v : [] }
// 「读到章末」随时长一起记(我的书房用)。e:1 = 这一天在这一章读到过末尾,0 = 读了但没到;没有 e 的是老记录,只看时长。
// 长章分屏的另记 p:{屏号:[秒, 到没到这一屏的末尾]}。
function noteChapterEnd(e, ev) {
  if (!/^\d+$/.test(String(ev.ch || ''))) return
  const screens = ev.screens || 1
  e.e = e.e || (ev.end && (ev.screen || 1) >= screens) ? 1 : 0
  if (screens < 2 || !ev.screen) return
  const p = e.p && typeof e.p === 'object' ? e.p : {}
  const [sec, end] = Array.isArray(p[ev.screen]) ? p[ev.screen] : [0, 0]
  p[ev.screen] = [Math.round(sec + ev.sec), end || ev.end ? 1 : 0]
  e.p = p
}
export function recordReadSession(ev) {
  if (!ev || !(ev.sec >= 0)) return
  const days = getReadDays()
  const k = `${localDayOf(ev.t)}|${ev.corpus || ''}|${ev.slug || ''}|${ev.ch || ''}|${getReadDeviceId()}`
  const e = days[k] && typeof days[k] === 'object' ? days[k] : { sec: 0, n: 0 }
  e.sec = Math.round((Number(e.sec) || 0) + ev.sec)
  if (!ev.partial) e.n = (Number(e.n) || 0) + 1
  noteChapterEnd(e, ev)
  e.at = new Date().toISOString()
  days[k] = e
  const floor = localDayOf(Date.now() - READ_KEEP_DAYS * 86400000)
  for (const kk of Object.keys(days)) if (kk.slice(0, 10) < floor) delete days[kk]
  // 键数封顶(云同步单值上限 200 KB,≈3000 键):超了从最早的日子起丢
  let keys = Object.keys(days)
  if (keys.length > READ_MAX_KEYS) {
    keys.sort()
    for (const kk of keys.slice(0, keys.length - READ_MAX_KEYS)) delete days[kk]
  }
  set('readDays', days)
  const list = getReadRecent()
  const i = list.findIndex((r) => r && r.id === ev.id)
  if (i >= 0) list[i] = { ...list[i], sec: Math.round((list[i].sec || 0) + ev.sec) }
  else list.unshift({ id: ev.id, t: ev.t, corpus: ev.corpus || null, slug: ev.slug || null, ch: (ev.pathCh === undefined ? ev.ch : ev.pathCh) || null, sec: Math.round(ev.sec) })
  set('readRecent', list.slice(0, 300))
}
