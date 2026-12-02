// 小史 / 入门十课的跑法(scripts/desk/extras-codex.mjs、extras-apply.mjs):不调 Codex——run 换成假的,书、导读、人物、真源都内联。
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  docParas, pickPeople, buildHistoryInput, sanitizeHistory, historyChecker, chapterSegs, buildOutlineInput, sanitizeOutline,
  buildLessonInput, sanitizeLesson, lessonChecker, mergeExtras, createRunner, texts, sizeOf,
} from './extras-codex.mjs'
import { collectExtras, describeErrors } from './extras-apply.mjs'
import { checkBase, TOP_KEYS } from './check-desk-base.mjs'
import { redOf, COMMON } from './concepts-lib.mjs'

// —— 假书 ——
const long = Array.from({ length: 50 }, (_, i) => ({ o: i === 20 ? '伤官见官，为祸百端。' : i === 33 ? '论伤官之格。' : `闲话第${i}段。` }))
const BOOKS = {
  a: { chapters: [{ no: 1, title: '论十神', segs: [{ o: '十神者，以日干为主。', t: '十神以日干为主。' }, { o: '伤官见官，为祸百端。' }] }, { no: 2, title: '长章', segs: long }] },
  b: { chapters: [{ no: 1, title: '日主', segs: [{ o: '日主旺相，乃可任财。' }, { o: '日主弱者，喜印绶。' }] }] },
}
const getBook = (id) => BOOKS[id] ?? null
const BATCH = { key: 'mingli', kind: 'concept', group: 'mingli', books: ['a', 'b'] }
const BOOKLIST = [{ id: 'a', title: '甲书', slugs: ['a'] }, { id: 'b', title: '乙书', slugs: ['b'] }]
const SCHOOL = {
  title: '题', centralIdea: '这一门有**两部书**,甲书在前,乙书在后。',
  blocks: [
    { type: 'lead', text: '甲书先出,乙书承之。' },
    { type: 'h2', text: '先说甲书' },
    { type: 'p', text: '甲书的撰人是张三,他以日为主。' },
    { type: 'quote', original: '以日为主', translation: '把日干当主' },
    { type: 'h2', text: '旁话' },
    { type: 'p', text: '这一段与两部书都无关。'.repeat(40) },
    { type: 'table', caption: '表', head: ['x'], rows: [['甲', '乙']] },
    { type: 'figure', caption: '图说', svg: '<svg/>' },
    { type: 'refs', items: ['凡例不给'] },
  ],
}
const DOCS = { a: [{ blocks: [{ type: 'p', text: '甲书旧题李四撰,实为张三所作。' }] }], b: [{ blocks: [{ type: 'p', text: '乙书是王五的书,驳甲书之说。' }] }] }
const PEOPLE = [
  { name: '张三', label: '宋', note: '甲书撰人。', books: ['a'], paragraphs: ['张三生平。'] },
  { name: '王五', label: '清', note: '一个人。', books: [], group: 'other', paragraphs: ['王五生平。'] },
  { name: '赵六', label: '?', note: '同组无书之人。', books: [], group: 'mingli', paragraphs: [] },
  { name: '钱七', label: '?', note: '无关之人。', books: ['zz'], group: 'other', paragraphs: ['钱七。'] },
]
// 闸回查 quotes 的全文(同 gatherDaodu 的取法:各字符串去 ** 后用换行拼)
const flat = (x, o = []) => { if (typeof x === 'string') o.push(x); else if (Array.isArray(x)) x.forEach((y) => flat(y, o)); else if (x && typeof x === 'object') Object.values(x).forEach((y) => flat(y, o)); return o }
const DAODU = [flat(DOCS.a), flat(DOCS.b), flat(SCHOOL), flat({ people: PEOPLE })].flat().join('\n').replace(/\*\*/g, '')
const CONCEPTS = {
  shishen: { name: '十神', tier: 'basic', brief: '以日干为我定出的十个名目', rules: [{ note: '以日干为主', at: { book: 'a', ch: 1, seg: 0, k: '十神' } }] },
  shangguan: { name: '伤官', tier: 'concept', brief: '我生而异性者', needs: ['shishen'], rules: [{ note: '见官为祸', at: { book: 'a', ch: 1, seg: 1, k: '伤官' } }], cites: [{ note: '论格', at: { book: 'a', ch: 2, seg: 33, k: '伤官' } }] },
  rizhu: { name: '日主', tier: 'basic', brief: '日柱天干', rules: [{ note: '旺相任财', at: { book: 'b', ch: 1, seg: 0, k: '日主' } }] },
}
const SOURCE = { group: 'mingli', v: 1, books: ['a', 'b'], concepts: CONCEPTS, history: [{ title: '旧', body: ['旧的一节'], quotes: ['甲书先出'] }] }
const SECTION = (x = {}) => ({ title: '甲书在前', body: ['甲书先出,乙书承之而驳。'], quotes: ['甲书先出,乙书承之。'], ...x })

describe('材料装配', () => {
  it('docParas:段 / 小标题 / 引文 / 表 / 图说,去 **,不给凡例', () => {
    const ps = docParas(SCHOOL)
    expect(ps[0]).toBe('这一门有两部书,甲书在前,乙书在后。')
    expect(ps).toContainEqual({ h2: '先说甲书' })
    expect(ps).toContainEqual({ quote: '以日为主', translation: '把日干当主' })
    expect(ps).toContainEqual({ table: '表', rows: [['甲', '乙']] })
    expect(ps).toContain('图说')
    expect(JSON.stringify(ps)).not.toContain('凡例不给')
    // 每个字符串都是闸回查全文的子串
    for (const s of flat(ps)) expect(DAODU.includes(s)).toBe(true)
  })
  it('pickPeople:挂书的、导读里点名的、同组无书的;无关的不给', () => {
    const got = pickPeople(PEOPLE, { slugs: ['a', 'b'], texts: '乙书是王五的书', group: 'mingli' })
    expect(got.map((p) => [p.name, p.why])).toEqual([['张三', 'books'], ['王五', 'named'], ['赵六', 'group']])
  })
  it('buildHistoryInput:不超上限原样给;超了依次收窄(家级导读 → 人物 → 书级导读)', () => {
    const src = { school: SCHOOL, daodus: BOOKLIST.map((b) => ({ id: b.id, title: b.title, docs: DOCS[b.id] })), people: PEOPLE, sample: SOURCE.history[0] }
    const full = buildHistoryInput(BATCH, BOOKLIST, src)
    expect(full.trim).toEqual([])
    expect(full.input.books).toEqual([{ id: 'a', title: '甲书' }, { id: 'b', title: '乙书' }])
    expect(full.input.material.school.some((p) => typeof p === 'string' && p.startsWith('这一段与两部书都无关'))).toBe(true)
    expect(full.input.material.people.map((p) => p.name)).toEqual(['张三', '王五', '赵六'])
    expect(full.input.sample.title).toBe('旧')
    const cap = sizeOf(full.input) - 200
    const t1 = buildHistoryInput(BATCH, BOOKLIST, src, { cap })
    expect(t1.trim).toHaveLength(1)
    expect(t1.input.material.school.some((p) => typeof p === 'string' && p.startsWith('这一段与两部书都无关'))).toBe(false)
    expect(t1.input.material.school).toContainEqual({ h2: '先说甲书' })     // 命中段前的小标题留着
    expect(t1.input.material.school).not.toContainEqual({ h2: '旁话' })
    const t3 = buildHistoryInput(BATCH, BOOKLIST, src, { cap: 10 })
    expect(t3.trim).toHaveLength(3)
    expect(t3.over).toBe(true)
    expect(t3.input.material.people.map((p) => p.name)).toEqual(['张三'])
  })
})

describe('小史校验', () => {
  const check = historyChecker(BATCH, { books: getBook, daodu: DAODU, words: ['大吉'] })
  it('合闸的节留下;quote 不是原句 / 指着材料说话 / 超字数 / 粗筛词的节剔掉并记原因', () => {
    const raw = { history: [
      SECTION(),
      SECTION({ title: '编的', quotes: ['材料里没有这句话'] }),
      SECTION({ title: '说材料', body: ['据书级导读说,甲书在前。'] }),
      SECTION({ title: '字'.repeat(21) }),
      SECTION({ title: '断语', body: ['此书大吉。'] }),
      SECTION({ title: '多键', extra: 1 }),
      SECTION({ title: '“引号”' }),
    ] }
    const { list, dropped } = sanitizeHistory(raw, check)
    expect(list.map((s) => s.title)).toEqual(['甲书在前', '多键', '「引号」'])
    expect(list[1]).not.toHaveProperty('extra')
    expect(dropped.map((d) => d.i)).toEqual([1, 2, 3, 4])
    expect(dropped[0].why).toMatch(/不是站内导读/)
    expect(dropped[1].why).toMatch(/指着材料/)
    expect(dropped[2].why).toMatch(/title 21 字/)
    expect(dropped[3].why).toMatch(/粗筛词「大吉」/)
  })
  it('没有 history 数组', () => {
    expect(sanitizeHistory({}, check).list).toEqual([])
  })
})

describe('十课 · 提纲', () => {
  it('章目与提纲 in.json', () => {
    const inp = buildOutlineInput(BATCH, BOOKLIST, { concepts: CONCEPTS, getBook, readingPath: { main: [] } })
    expect(inp.concepts.map((c) => c.id)).toEqual(['shishen', 'shangguan', 'rizhu'])
    expect(inp.concepts[1]).toEqual({ id: 'shangguan', name: '伤官', tier: 'concept', needs: ['shishen'], brief: '我生而异性者' })
    expect(inp.books[0].chapters).toEqual([{ ch: 1, title: '论十神', segs: 2 }, { ch: 2, title: '长章', segs: 50 }])
    expect(inp.readingPath).toEqual({ main: [] })
    expect(buildOutlineInput(BATCH, BOOKLIST, { concepts: CONCEPTS, getBook, readingPath: null })).not.toHaveProperty('readingPath')
  })
  it('卡 id、章不在的去掉;去空了整课剔', () => {
    const conceptIds = new Set(Object.keys(CONCEPTS)), chapterSet = new Set(['a|1', 'a|2', 'b|1'])
    const { list, log } = sanitizeOutline({ course: [
      { title: '第一课 十神', note: '认十神', concepts: ['shishen', 'nope', 'shishen'], chapters: [{ book: 'a', ch: 1 }, { book: 'a', ch: 9 }] },
      { title: '第二课 空', concepts: ['nope'], chapters: [{ book: 'a', ch: 1 }] },
      { title: '第三课', note: '字'.repeat(41), concepts: ['rizhu'], chapters: [{ book: 'b', ch: 1 }] },
    ] }, { conceptIds, chapterSet })
    expect(list).toEqual([
      { title: '第一课 十神', note: '认十神', concepts: ['shishen'], chapters: [{ book: 'a', ch: 1 }] },
      { title: '第三课', concepts: ['rizhu'], chapters: [{ book: 'b', ch: 1 }] },
    ])
    expect(log['去完没有卡或没有章(剔)']).toBe(1)
    expect(log['note 超 40 字(去掉 note)']).toBe(1)
  })
})

describe('十课 · 每课', () => {
  it('chapterSegs:短章整给;长章只给命中段 ±1 与落点段;一处不中给开头', () => {
    expect(chapterSegs(BOOKS.a.chapters[0], ['伤官']).trimmed).toBe(false)
    const r = chapterSegs(BOOKS.a.chapters[1], ['伤官', '伤'], new Set([5]))
    expect(r.trimmed).toBe(true)
    expect(r.segs.map((s) => s.seg)).toEqual([4, 5, 6, 19, 20, 21, 32, 33, 34])   // 单字「伤」不用(有 ≥ 2 字的词)
    expect(chapterSegs(BOOKS.a.chapters[1], ['财星']).segs.map((s) => s.seg)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })
  it('buildLessonInput:卡带落点原文;允许的段 = 章里给的段 + 卡的落点段', () => {
    const lesson = { title: '第二课 伤官', note: '伤官', concepts: ['shangguan', 'rizhu'], chapters: [{ book: 'a', ch: 2 }] }
    const { input, allowed } = buildLessonInput(lesson, 2, { concepts: CONCEPTS, getBook })
    expect(input.lesson.no).toBe(2)
    expect(input.cards[0].anchors.map((a) => [a.kind, a.seg, a.o])).toEqual([['rule', 1, '伤官见官，为祸百端。'], ['cite', 33, '论伤官之格。']])
    expect(input.chapters[0].trimmed).toBe(true)
    expect(input.chapters[0].total).toBe(50)
    expect(allowed.has('a|1|1')).toBe(true)        // 卡的落点(别的章)
    expect(allowed.has('a|2|20')).toBe(true)       // 章里命中
    expect(allowed.has('a|2|10')).toBe(false)
  })
  it('sanitizeLesson:剔多键 / 不是本课的卡 / 没给的段 / 连着重复;闸核过', () => {
    const outline = { title: '第二课 伤官', note: '伤官', concepts: ['shangguan'], chapters: [{ book: 'a', ch: 2 }] }
    const allowed = new Set(['a|2|20', 'a|1|1'])
    const check = lessonChecker(BATCH, CONCEPTS, { books: getBook, daodu: DAODU })
    const rep = sanitizeLesson({ title: '第二课 伤官见官', steps: [
      { concept: 'shangguan' }, { concept: 'shangguan' }, { concept: 'rizhu' }, { concept: 'shishen', at: { book: 'a', ch: 1, seg: 0 } },
      { at: { book: 'a', ch: 2, seg: 20, k: '伤官' } }, { at: { book: 'a', ch: 2, seg: 10 } }, { at: { book: 'a', ch: 1, seg: 1 } },
    ] }, { outline, cardIds: new Set(outline.concepts), allowed, check })
    expect(rep.fail).toBeUndefined()
    expect(rep.lesson).toEqual({ title: '第二课 伤官见官', note: '伤官', steps: [{ concept: 'shangguan' }, { at: { book: 'a', ch: 2, seg: 20 } }, { at: { book: 'a', ch: 1, seg: 1 } }] })
    expect(checkBase({ ...SOURCE, course: [rep.lesson] }, { books: getBook, daodu: DAODU }).errors).toEqual([])
    // title 超长退回提纲的;只有卡没有原文 → 失败
    expect(sanitizeLesson({ title: '字'.repeat(21), steps: [{ concept: 'shangguan' }, { at: { book: 'a', ch: 2, seg: 20 } }] }, { outline, cardIds: new Set(outline.concepts), allowed, check }).lesson.title).toBe('第二课 伤官')
    expect(sanitizeLesson({ steps: [{ concept: 'shangguan' }] }, { outline, cardIds: new Set(outline.concepts), allowed, check }).fail).toMatch(/没有卡或没有原文段/)
    expect(sanitizeLesson({}, { outline, cardIds: new Set(), allowed, check }).fail).toMatch(/没有 steps/)
  })
})

describe('入库合并', () => {
  it('mergeExtras:整键覆写、别的键不动、键序照 TOP_KEYS', () => {
    const pack = { course: [1], concepts: CONCEPTS, v: 1, group: 'mingli', books: ['a'], history: ['old'] }
    const m = mergeExtras(pack, { history: [SECTION()] })
    expect(Object.keys(m)).toEqual(TOP_KEYS.filter((k) => k in m))
    expect(m.history).toEqual([SECTION()])
    expect(m.course).toEqual([1])
    expect(m.concepts).toBe(CONCEPTS)
    expect(mergeExtras(pack, {}).history).toEqual(['old'])
  })
  it('describeErrors 把闸报错落到第几节 / 第几课', () => {
    const pack = { history: [SECTION()], course: [{ title: '第一课' }] }
    expect(describeErrors(['mingli · history[0]:x', 'mingli · course[0].steps[1]:y', 'other'], pack)).toEqual([
      '小史第 1 节「甲书在前」:mingli · history[0]:x', '十课第 1 课「第一课」:mingli · course[0].steps[1]:y', 'other',
    ])
  })
})

describe('红线与指令', () => {
  it('redOf 与原 concepts-codex 的取法一致', () => {
    expect(redOf({ key: 'mingli', group: 'mingli' })).toMatch(/^命理只讲/)
    expect(redOf({ key: 'dao', group: 'dao' })).toMatch(/^内丹/)
    expect(redOf({ key: 'laozhuang', group: 'dao' })).toMatch(/^道家只讲.*各家不一处并陈不裁断。$/)
    expect(redOf({ key: 'lixue', group: 'ru' })).toBe('各家不一处并陈不裁断。')
  })
  it('四段指令都带红线与通则', () => {
    const T = texts(BATCH, BOOKLIST)
    for (const t of Object.values(T)) { expect(t).toContain(redOf(BATCH)); expect(t.endsWith(COMMON)).toBe(true); expect(t).toContain('《甲书》《乙书》') }
    expect(T.HISTORY).toContain('不要学它的内容')
  })
})

// —— 整条跑法:假 Codex ——
describe('createRunner(假 Codex)', () => {
  let work, calls
  beforeEach(() => { work = fs.mkdtempSync(path.join(os.tmpdir(), 'extras-test-')); calls = [] })
  afterEach(() => fs.rmSync(work, { recursive: true, force: true }))
  /** 假 run:把文件拷进临时目录,按 tag 交给 produce(in, out草稿) 决定写什么 out.json(返回 undefined 不写)。 */
  const fakeRun = (produce) => async (tag, instruction, files) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'extras-fake-'))
    for (const [from, to] of files) fs.copyFileSync(from, path.join(tmp, to))
    calls.push(tag)
    const read = (n) => (fs.existsSync(path.join(tmp, n)) ? JSON.parse(fs.readFileSync(path.join(tmp, n), 'utf8')) : null)
    const out = produce(tag, read('in.json'), read('out.json'))
    if (out !== undefined) fs.writeFileSync(path.join(tmp, 'out.json'), typeof out === 'string' ? out : JSON.stringify(out))
    return { tmp, code: 0, sec: 2, tokens: '1,000', log: '' }
  }
  const runner = (produce, extra = {}) => createRunner('mingli', {
    batch: BATCH, work, run: fakeRun(produce), getBook, bookList: BOOKLIST, loadSource: () => SOURCE, school: () => SCHOOL,
    bookDocs: (id) => DOCS[id], people: PEOPLE, daodu: DAODU, readingHome: { mingli: { main: ['x'] } }, stagger: 0, log: () => {}, ...extra,
  })
  const read = (f) => JSON.parse(fs.readFileSync(path.join(work, f), 'utf8'))

  it('history:写 out.json、剔坏节;已有输出跳过;--verify 节数骤减还原', async () => {
    const R = runner(() => ({ history: [SECTION(), SECTION({ title: '二' }), SECTION({ title: '坏', quotes: ['没有的话'] })] }))
    expect(await R.history()).toBe(0)
    expect(read('history/in.json').material.people.map((p) => p.name)).toEqual(['张三', '王五', '赵六'])
    expect(read('history/out.json').history.map((s) => s.title)).toEqual(['甲书在前', '二'])
    expect(read('history/sanitized.json').dropped[0].title).toBe('坏')
    expect(read('codex-history-stats.json')).toMatchObject({ ok: 1, tokens: 1000 })
    expect(await runner(() => { throw new Error('不该跑') }).history()).toBe(0)
    // 核查:只剩一节 → 还原
    const V = runner((tag, inp, draft) => ({ history: draft.history.slice(0, 1) }))
    expect(await V.verifyHistory()).toBe(0)
    expect(read('history/verify-state.json')).toMatchObject({ status: 'restored' })
    expect(read('history/out.json').history).toHaveLength(2)
    expect(fs.existsSync(path.join(work, 'history/out.draft.json'))).toBe(true)
    // 核查:改一处 → ok(--force 重核)
    const V2 = runner((tag, inp, draft) => ({ history: [draft.history[0], { ...draft.history[1], body: ['乙书承之而驳。'] }] }))
    expect(await V2.verifyHistory({ force: true })).toBe(0)
    expect(read('history/verify-state.json')).toMatchObject({ status: 'ok', changed: true })
    expect(read('history/out.json').history[1].body).toEqual(['乙书承之而驳。'])
  })
  it('history:两次都没有 out.json → 退出码 1;日志有限流 → 3', async () => {
    expect(await runner(() => undefined).history()).toBe(1)
    const R = createRunner('mingli', { batch: BATCH, work, getBook, bookList: BOOKLIST, loadSource: () => SOURCE, school: () => SCHOOL, bookDocs: (id) => DOCS[id], people: PEOPLE, daodu: DAODU, log: () => {},
      run: async () => ({ tmp: fs.mkdtempSync(path.join(os.tmpdir(), 'extras-fake-')), code: 1, sec: 0, tokens: '', log: 'ERROR: rate limit reached' }) })
    expect(await R.history({ force: true })).toBe(3)
  })
  it('--prep-only 只装配不跑', async () => {
    const R = runner(() => { throw new Error('不该跑') })
    expect(await R.history({ prepOnly: true })).toBe(0)
    expect(await R.outline({ prepOnly: true })).toBe(0)
    expect(read('course/outline.in.json').readingPath).toEqual({ main: ['x'] })
    expect(calls).toEqual([])
  })
  it('course-outline → course → collectExtras + mergeExtras 过闸', async () => {
    const produce = (tag, inp) => {
      if (tag.endsWith('-outline')) return { course: [
        { title: '第一课 十神与日主', note: '先认日主', concepts: ['shishen', 'rizhu'], chapters: [{ book: 'a', ch: 1 }, { book: 'b', ch: 1 }] },
        { title: '第二课 伤官', note: '伤官', concepts: ['shangguan', 'ghost'], chapters: [{ book: 'a', ch: 2 }] },
      ] }
      if (tag.endsWith('-01')) return { title: inp.lesson.title, steps: [{ concept: 'shishen' }, { at: { book: 'a', ch: 1, seg: 0 } }, { concept: 'rizhu' }, { at: { book: 'b', ch: 1, seg: 0 } }] }
      if (tag.endsWith('-02')) return { steps: [{ concept: 'shangguan' }, { at: { book: 'a', ch: 2, seg: 20 } }, { at: { book: 'a', ch: 2, seg: 10 } }] }
    }
    const R = runner(produce)
    expect(await R.outline()).toBe(0)
    const ol = read('course/outline.json')
    expect(ol.course[1].concepts).toEqual(['shangguan'])
    expect(await R.course({ units: ['2'] })).toBe(0)
    expect(read('course/out/02.json')).toEqual({ title: '第二课 伤官', note: '伤官', steps: [{ concept: 'shangguan' }, { at: { book: 'a', ch: 2, seg: 20 } }] })
    expect(read('course/in/02.json').chapters[0].trimmed).toBe(true)
    // 缺第 1 课 → collect 不动 course
    expect(collectExtras(work).notes.join()).toMatch(/缺第 1 课/)
    expect(await R.course()).toBe(0)            // 第 2 课已有,跳过;第 1 课跑
    expect(calls.filter((c) => c.endsWith('-02'))).toHaveLength(1)
    expect(read('codex-course-stats.json')).toMatchObject({ ok: 1, skipped: 1 })
    // 入库:history 没核过不入,--unverified 才入
    fs.mkdirSync(path.join(work, 'history'), { recursive: true })
    fs.writeFileSync(path.join(work, 'history/out.json'), JSON.stringify({ history: [SECTION()] }))
    const got0 = collectExtras(work)
    expect(got0.history).toBeUndefined()
    expect(got0.course).toHaveLength(2)
    const got = collectExtras(work, { unverified: true })
    const pack = mergeExtras(SOURCE, got)
    expect(pack.history).toEqual([SECTION()])
    expect(pack.course.map((l) => l.title)).toEqual(['第一课 十神与日主', '第二课 伤官'])
    expect(checkBase(pack, { books: getBook, daodu: DAODU }).errors).toEqual([])
  })
  it('course:连续失败即停,退出码 3', async () => {
    fs.mkdirSync(path.join(work, 'course'), { recursive: true })
    const lessons = Array.from({ length: 5 }, (_, i) => ({ title: `第${i + 1}课`, concepts: ['shishen'], chapters: [{ book: 'a', ch: 1 }] }))
    fs.writeFileSync(path.join(work, 'course/outline.json'), JSON.stringify({ course: lessons }))
    const R = runner(() => ({ steps: [] }), { concurrency: 1 })
    expect(await R.course()).toBe(3)
    expect(calls).toHaveLength(6)               // 3 课 × 2 次
    expect(read('course/codex-failed.json')).toHaveLength(3)
  })
  it('没有真源概念 → 十课报错', () => {
    const R = runner(() => {}, { loadSource: () => null })
    expect(() => R.prepOutline()).toThrow(/没有真源/)
  })
})
