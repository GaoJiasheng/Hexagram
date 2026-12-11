// 读法包的 Codex 跑法(scripts/desk/study-codex.mjs、study-apply.mjs):不调 Codex——run 换成假的,书内联。
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  CLASS_OF, planUnits, buildUnitInput, sanitizeUnit, buildShapeInput, sanitizeShape, parseErr, pruneOnce, echoCandidates, clauseWith,
  mergeUnits, assemblePack, buildBookInput, sanitizeBook, createRunner, texts, trimDeep, redFor, META_RE, keysFor,
  spreadPick, pickConcept, specFor, CLASSES, hasDataStage, unitOpts, featureOn, GIST_MIN_SEG, machineSummary, estimate, FORCE_OFF,
  speakerClashes,
} from './study-codex.mjs'
import { applyStudy, writeStaged, groupErrors } from './study-apply.mjs'
import { checkStudy, quizShortfall, TOP_KEYS } from './check-desk-study.mjs'

// —— 假书(id 借用 wuzi,类 B)——
const C1 = [
  { o: '吴起儒服以兵机见魏文侯。文侯曰：「寡人不好军旅之事。」起曰：「臣以见占隐，以往察来。」', t: '吴起穿儒服求见魏文侯。' },
  { o: '武侯问曰：「愿闻治兵之道。」起对曰：「先明四轻、二重、一信。」', t: '武侯问治兵。' },
  { o: '吴子曰：「凡兵有四机：一曰气机，二曰地机，三曰事机，四曰力机。」' },
  { o: '武侯问曰：「何以为胜？」起对曰：「以治为胜。」武侯问曰：「不在众寡？」起对曰：「若法令不明，虽有百万，何益于用。」' },
]
const C2 = [
  { o: '吴子曰：「夫鼙鼓金铎，所以威耳；旌旗麾帜，所以威目。」' },
  { o: '武侯问曰：「用兵之道何先？」起对曰：「先明四轻、二重、一信。」' },
]
const C3 = Array.from({ length: 6 }, (_, i) => ({ o: `第三章第${i}段。吴子曰：「此段讲料敌之事，凡${'料敌'.repeat(10 * (i + 1))}。」` }))
const BOOK = { chapters: [{ no: 1, title: '图国第一', segs: C1 }, { no: 2, title: '料敌第二', segs: C2 }, { no: 3, title: '治兵第三', segs: C3 }] }
const getBook = (id) => (id === 'wuzi' ? BOOK : null)
const SHAPE = {
  book: 'wuzi', cls: 'B',
  answers: { ceng: '吴起与魏君问对', gujia: '一篇若干问答', lianjie: '四轻二重一信重出', xuehui: '说得出吴起论兵的几组名目' },
  plan: { says: { use: true, how: '标问对' }, gist: { use: true, how: '段旨' }, topics: { use: true, how: '论将、论胜' }, recite: { use: true, how: '' }, skeleton: { use: true, how: '长篇' } },
  speakers: { wuqi: { name: '吴起', short: '起', aliases: ['吴子', '起'], card: 'p-wuqi' }, wuhou: { name: '武侯', aliases: [] }, wenhou: { name: '魏文侯', aliases: ['文侯'] } },
  topics: [{ key: 'shengbai', name: '论胜', hint: '', card: 't-shengbai' }, { key: 'xian', name: '何先', hint: '' }],
  concepts: [{ id: 'qing', name: '四轻', terms: ['四轻'] }],
  pack: {
    cards: { how: { name: '怎么读', brief: '先读图国' }, 'p-wuqi': { name: '吴起', brief: '战国兵家' }, 't-shengbai': { name: '论胜', brief: '以治为胜' } },
    outline: { kind: 'tree', title: '全书', nodes: [{ title: '前三篇', from: 1, to: 3 }] },
    paths: [{ key: 'first', title: '先读图国', items: [{ ch: 1 }] }],
  },
}
const UNIT = { no: 1, slices: [{ ch: 1, from: 0, to: 3 }, { ch: 2, from: 0, to: 1 }], chars: 200 }

describe('范围与指令', () => {
  it('三类书单、键表、红线', () => {
    expect(CLASS_OF.wuzi).toBe('B'); expect(CLASS_OF.yinwenzi).toBe('C'); expect(CLASS_OF.qingjingjing).toBe('E')
    expect(CLASS_OF.lunyu).toBeUndefined()
    expect(keysFor('C').some((k) => k.key.startsWith('skeleton'))).toBe(true)
    expect(keysFor('E').some((k) => k.key === 'topics')).toBe(false)
    expect(redFor('wuzi')).toMatch(/兵法实操/)
    expect(redFor('huangting')).toMatch(/不演工法/)
    expect(redFor('suwen')).toMatch(/不述功效/)
  })
  it('指令里带红线与通则,自身不指着产品说话', () => {
    const T = texts('wuzi')
    for (const t of Object.values(T)) { expect(t).toMatch(/通则/); expect(t).toMatch(/兵法实操/) }
    expect(T.SHAPE).toMatch(/只学形状/)
    expect(T.DATA).toMatch(/精确子串/)
  })
  it('trimDeep 只裁映射与数组,不裁一张卡的字段', () => {
    const p = { book: 'x', v: 1, cards: { a: { name: 1, short: 2, kicker: 3, brief: 4, body: [1, 2, 3, 4], see: [], eg: {} }, b: {}, c: {}, d: {} }, marks: { 1: { 0: {}, 1: {}, 2: {}, 3: {} }, 2: {}, 3: {}, 4: {} } }
    const t = trimDeep(p, 3)
    expect(Object.keys(t)).toEqual(['book', 'v', 'cards', 'marks'])
    expect(Object.keys(t.cards)).toEqual(['a', 'b', 'c'])
    expect(Object.keys(t.cards.a)).toHaveLength(7)
    expect(t.cards.a.body).toEqual([1, 2, 3])
    expect(Object.keys(t.marks)).toHaveLength(3)
    expect(Object.keys(t.marks[1])).toHaveLength(3)
  })
})

describe('切单元', () => {
  it('小章合包、长章按段切(一段不拆),段号是章内下标', () => {
    const us = planUnits(BOOK, { max: 240 })
    expect(us[0].slices.map((s) => s.ch)).toEqual([1, 2])
    const parts = us.filter((u) => u.slices[0].ch === 3)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts[0].slices[0].from).toBe(0)
    expect(parts.at(-1).slices[0].to).toBe(5)
    expect(parts.map((u) => u.slices[0].part[1])).toEqual(parts.map(() => parts.length))
    // 切口连续、不重叠
    for (let i = 1; i < parts.length; i++) expect(parts[i].slices[0].from).toBe(parts[i - 1].slices[0].to + 1)
    const input = buildUnitInput('wuzi', parts[1], { getBook, shape: SHAPE, samples: {} })
    expect(input.chapters[0].segs[0].seg).toBe(parts[1].slices[0].from)
    expect(input.chapters[0].whole).toBe(false)
    expect(input.shape.speakers.map((s) => s.id)).toEqual(['wuqi', 'wuhou', 'wenhou'])
  })
  it('没有 shape 时按这一类默认计划装', () => {
    const input = buildUnitInput('wuzi', UNIT, { getBook, shape: null, samples: {} })
    expect(input.shape.features).toEqual(['says', 'gist', 'topics', 'recite'])
    expect(input.chapters.map((c) => c.ch)).toEqual([1, 2])
    expect(input.chapters[0].segs[1].t).toBe('武侯问治兵。')
  })
})

describe('逐章输出的核', () => {
  const raw = {
    chapters: {
      1: {
        marks: {
          0: { gist: '吴起以兵机见文侯', says: [{ k: '文侯曰', who: 'wenhou' }, { k: '起曰', who: 'wuqi' }] },
          1: { gist: '这一段写得很长很长很长很长很长很长很长很长很长很长很长很长很长很长', says: [{ k: '武侯问曰', who: 'wuhou' }, { k: '起对曰', who: 'wuqi' }, { k: '没有这句', who: 'wuqi' }, { k: '起对曰', who: 'nobody' }] },
          3: { says: [{ k: '武侯问曰', who: 'wuhou' }, { k: '起对曰', who: 'wuqi' }, { k: '武侯问曰', who: 'wuhou' }, { k: '起对曰', who: 'wuqi' }, { k: '起对曰', who: 'wuqi' }] },
          9: { gist: '段不在本单元' },
        },
        skeleton: { thesis: '治兵在明法令', steps: [{ title: '见文侯', from: 0, to: 0 }, { title: '四机', from: 2, to: 2, lists: [{ title: '四机', items: [{ k: '气机', at: { ch: 1, seg: 2, k: '一曰气机' } }, { k: '天机', at: { ch: 1, seg: 2 } }] }] }, { title: '坏k', from: 3, to: 3, k: '没有' }] },
        topics: [{ key: 'shengbai', seg: 3, k: '何以为胜' }, { key: 'nope', seg: 3, k: '何以为胜' }],
        recite: [{ seg: 3, k: '若法令不明，虽有百万，何益于用' }, { seg: 0, k: '编的句子编的句子' }],
      },
      2: { marks: { 1: { says: [{ k: '武侯问曰', who: 'wuhou' }, { k: '起对曰', who: 'wuqi' }] } }, topics: [{ key: 'xian', seg: 1, k: '用兵之道何先' }] },
      7: { marks: { 0: { gist: '不是本单元的章' } } },
    },
    newSpeakers: { 'Bad ID': { name: 'x' } },
  }
  it('剔掉不合的条目,n 机器补,别的照收', () => {
    const r = sanitizeUnit(raw, 'wuzi', UNIT, { book: BOOK, shape: SHAPE })
    expect(r.fail).toBeUndefined()
    const m = r.chapters['1'].marks
    expect(m['0'].says).toEqual([{ k: '文侯曰', who: 'wenhou' }, { k: '起曰', who: 'wuqi' }])
    expect(m['1'].gist).toBeUndefined()
    expect(m['1'].says).toEqual([{ k: '武侯问曰', who: 'wuhou' }, { k: '起对曰', who: 'wuqi' }])
    expect(m['3'].says.map((s) => s.n)).toEqual([1, 1, 2, 2])
    expect(m['9']).toBeUndefined()
    const sk = r.chapters['1'].skeleton
    expect(sk.steps.map((s) => s.title)).toEqual(['见文侯', '四机'])
    expect(sk.steps[1].lists[0].items).toEqual([{ k: '气机', at: { ch: 1, seg: 2, k: '一曰气机' } }])
    expect(r.chapters['1'].topics).toEqual([{ key: 'shengbai', seg: 3, k: '何以为胜' }])
    expect(r.chapters['1'].recite).toHaveLength(1)
    expect(r.chapters['7']).toBeUndefined()
    expect(r.newSpeakers).toEqual({})
    const why = r.dropped.map((d) => d.why).join('\n')
    expect(why).toMatch(/不是该段原文子串/); expect(why).toMatch(/不在说话人名单/); expect(why).toMatch(/不是本单元的章/); expect(why).toMatch(/只出现 2 次/)
    // 核过的整份能过闸
    const pack = { book: 'wuzi', v: 1, speakers: { wuqi: { name: '吴起' }, wuhou: { name: '武侯' }, wenhou: { name: '魏文侯' } }, marks: { 1: m, 2: r.chapters['2'].marks }, skeleton: { 1: sk } }
    expect(checkStudy(pack, BOOK).errors).toEqual([])
  })
  it('长章的分段单元:骨架只留步,论点作 thesisHint', () => {
    const u = { no: 2, slices: [{ ch: 3, from: 2, to: 4, part: [2, 3] }], chars: 100 }
    const r = sanitizeUnit({ chapters: { 3: { skeleton: { thesis: '这一部分讲料敌', steps: [{ title: '料敌', from: 2, to: 3 }, { title: '越界', from: 4, to: 5 }] } } } }, 'wuzi', u, { book: BOOK, shape: SHAPE })
    expect(r.chapters['3'].skeleton).toEqual({ steps: [{ title: '料敌', from: 2, to: 3 }] })
    expect(r.chapters['3'].thesisHint).toBe('这一部分讲料敌')
  })
  it('计划里没开的特性不收;没有 chapters 判失败', () => {
    const shp = { ...SHAPE, plan: { ...SHAPE.plan, gist: { use: false } } }
    const r = sanitizeUnit({ chapters: { 1: { marks: { 0: { gist: '段旨' } } } } }, 'wuzi', UNIT, { book: BOOK, shape: shp })
    expect(r.chapters).toEqual({})
    expect(sanitizeUnit({}, 'wuzi', UNIT, { book: BOOK, shape: SHAPE }).fail).toBeTruthy()
  })
})

describe('shape 的核', () => {
  it('按闸剔:卡的字数、结构图断档、找不到的人与词、坏章号、指着产品说话的词', () => {
    const raw = {
      answers: { ceng: '一', gujia: '二', lianjie: '三', xuehui: '四' }, special: '问对', devices: ['说话人'],
      plan: { says: { use: true, how: '' }, bogus: { use: true } },
      cards: {
        how: { name: '怎么读', brief: '先读图国', eg: { q: '吴起儒服' } },
        long: { name: '长', brief: '长'.repeat(61), body: ['短', '长'.repeat(161)] },
        meta: { name: '书桌', brief: '书桌里收的' },
        Bad: { name: 'x' },
        seeing: { name: '看', see: ['how', 'ghost'] },
      },
      outline: { kind: 'tree', title: '全书', nodes: [{ title: '一', from: 1, to: 1 }, { title: '三', from: 3, to: 3, note: '注'.repeat(41) }], extra: 1 },
      speakers: { wuqi: { name: '吴起', aliases: ['起'], card: 'p-none' }, ghost: { name: '孙膑' } },
      topics: [{ key: 'shengbai', name: '论胜' }, { key: 'shengbai', name: '重复' }],
      concepts: [{ id: 'qing', name: '四轻', terms: ['二重'] }, { id: 'none', name: '火攻' }],
      paths: [{ key: 'p1', title: '先读', items: [{ ch: 1 }, { ch: 99 }] }, { key: 'p2', title: '坏', items: [{ ch: 99 }] }],
    }
    const { shape, dropped } = sanitizeShape(raw, 'wuzi', BOOK)
    const c = shape.pack.cards
    expect(Object.keys(c).sort()).toEqual(['how', 'long', 'seeing'])
    expect(c.how.eg).toBeUndefined()
    expect(c.long.brief).toBeUndefined()
    expect(c.long.body).toEqual(['短'])
    expect(c.seeing.see).toEqual(['how'])
    // 断档的结构图:剔节点后仍不连续,整张不收或只剩成立的节点
    if (shape.pack.outline) expect(checkStudy({ book: 'wuzi', v: 1, outline: shape.pack.outline, cards: c }, BOOK).errors).toEqual([])
    expect(Object.keys(shape.speakers)).toEqual(['wuqi'])
    expect(shape.speakers.wuqi.card).toBeUndefined()
    expect(shape.topics.map((t) => t.key)).toEqual(['shengbai'])
    expect(shape.concepts).toEqual([{ id: 'qing', name: '四轻', terms: ['四轻', '二重'] }])
    expect(shape.pack.paths).toEqual([{ key: 'p1', title: '先读', items: [{ ch: 1 }] }])
    expect(shape.plan.bogus).toBeUndefined()
    expect(shape.plan.gist.use).toBe(true)     // 没写的按默认
    const why = dropped.map((d) => `${d.where} ${d.why}`).join('\n')
    expect(why).toMatch(/书桌/); expect(why).toMatch(/不是这一类的特性/); expect(why).toMatch(/一处也没有/)
  })
  it('parseErr:「」装饰跳过、键里的冒号算键', () => {
    expect(parseErr('x · outline.nodes[1]「上篇:甲」.children[0]「乙」:与前一块之间断了')).toEqual({ path: ['outline', 'nodes', 1, 'children', 0], msg: '与前一块之间断了' })
    expect(parseErr('x · sets.person:wuqi.items[2]:人名「吴起」不在该段原文里').path).toEqual(['sets', 'person:wuqi', 'items', 2])
    expect(parseErr('x · cards.a.body[1]: 161 字,超过 160').path).toEqual(['cards', 'a', 'body', 1])
  })
  it('pruneOnce:引用指不到只去掉那个字段', () => {
    const p = { book: 'wuzi', v: 1, speakers: { a: { name: '吴起', card: 'nope' } }, marks: { 1: { 0: { gist: 'x', card: 'nope' } } } }
    const { errors } = checkStudy(p, BOOK)
    pruneOnce(p, errors)
    expect(p).toEqual({ book: 'wuzi', v: 1, speakers: { a: { name: '吴起' } }, marks: { 1: { 0: { gist: 'x' } } } })
  })
  it('buildShapeInput:章目、提示、样板(注明只学形状)、键表', () => {
    const input = buildShapeInput('wuzi', { getBook, daodu: ['导读一段'], sample: [{ id: 'lunyu', pack: { book: 'lunyu', v: 1 } }], spec: { rules: '' } })
    expect(input.chapters).toEqual([{ ch: 1, title: '图国第一', segs: 4, chars: expect.any(Number) }, { ch: 2, title: '料敌第二', segs: 2, chars: expect.any(Number) }, { ch: 3, title: '治兵第三', segs: 6, chars: expect.any(Number) }])
    expect(input.hints.speakers.map((h) => h.form)).toContain('武侯')
    expect(input.sample.note).toMatch(/只学形状/)
    expect(input.keys.every((k) => k.stage)).toBe(true)
  })
})

describe('机算与拼包', () => {
  const outs = () => {
    const r = sanitizeUnit({
      chapters: {
        1: { marks: { 0: { gist: '见文侯', says: [{ k: '文侯曰', who: 'wenhou' }, { k: '起曰', who: 'wuqi' }] }, 1: { says: [{ k: '武侯问曰', who: 'wuhou' }, { k: '起对曰', who: 'wuqi' }] }, 2: { says: [{ k: '吴子曰', who: 'wuqi' }] }, 3: { says: [{ k: '武侯问曰', who: 'wuhou' }, { k: '起对曰', who: 'wuqi' }] } },
          topics: [{ key: 'shengbai', seg: 3, k: '何以为胜' }, { key: 'shengbai', seg: 1, k: '愿闻治兵之道' }, { key: 'xian', seg: 1, k: '四轻' }],
          recite: [{ seg: 3, k: '若法令不明，虽有百万，何益于用' }] },
        2: { marks: { 0: { says: [{ k: '吴子曰', who: 'wuqi' }] }, 1: { says: [{ k: '武侯问曰', who: 'wuhou' }, { k: '起对曰', who: 'wuqi' }] } } },
      },
    }, 'wuzi', UNIT, { book: BOOK, shape: SHAPE })
    const u2 = sanitizeUnit({ chapters: { 3: { skeleton: { steps: [{ title: '料敌', from: 0, to: 1 }] } } } }, 'wuzi', { no: 2, slices: [{ ch: 3, from: 0, to: 2, part: [1, 2] }] }, { book: BOOK, shape: SHAPE })
    return [{ chapters: r.chapters, newSpeakers: r.newSpeakers }, { chapters: u2.chapters }]
  }
  it('echoCandidates / clauseWith', () => {
    const e = echoCandidates(BOOK, { min: 8 })
    expect(e[0].a.k).toContain('先明四轻、二重、一信')
    expect(BOOK.chapters[0].segs[e[0].a.seg].o.includes(e[0].a.k)).toBe(true)
    expect(e.every((x) => x.a.ch !== x.b.ch)).toBe(true)
    expect(clauseWith(C1[1].o, '四轻')).toBe('先明四轻、二重、一信')
  })
  it('assemblePack:按人 / 按题 / 按概念汇读、背诵、筛读、自测;键序照 TOP_KEYS;过闸', () => {
    const merged = mergeUnits(outs())
    expect([...merged.split]).toEqual(['3'])
    const { pack, notes } = assemblePack('wuzi', { shape: SHAPE, merged, bookOut: { xrefs: [], thesis: {} }, book: BOOK })
    expect(Object.keys(pack)).toEqual(TOP_KEYS.filter((k) => pack[k] !== undefined))
    expect(pack.sets['person:wuqi'].items.length).toBe(6)
    expect(pack.sets['person:wuhou'].items.length).toBe(3)
    expect(pack.sets['topic:shengbai'].card).toBe('t-shengbai')
    expect(pack.sets['topic:xian']).toBeUndefined()            // 只一处,不成组
    expect(pack.sets['concept:qing'].items.map((x) => x.at.ch)).toEqual([1, 2])
    expect(pack.speakers.wuqi).toEqual({ name: '吴起', short: '起', set: 'person:wuqi', card: 'p-wuqi' })
    expect(pack.cards['p-wuqi'].set).toBe('person:wuqi')
    expect(pack.recite[0].title).toBe('名句')
    expect(pack.paths.map((p) => p.key)).toContain('first')
    expect(pack.skeleton).toBeUndefined()                       // 分段起草的长章没有整章论点
    expect(notes.join('\n')).toMatch(/没有整章论点/)
    expect(pack.quiz || []).toEqual([])                          // 名句只有一条、开口的人只有三位,出不了题
    expect(checkStudy(pack, BOOK).errors).toEqual([])
    // book 步补上论点后骨架收进来
    const with3 = assemblePack('wuzi', { shape: SHAPE, merged, bookOut: { thesis: { 3: '料敌之要' } }, book: BOOK }).pack
    expect(with3.skeleton['3'].thesis).toBe('料敌之要')
    expect(checkStudy(with3, BOOK).errors).toEqual([])
  })
  it('book 步:候选、要补论点的章;输出只认候选 id 与要补的章', () => {
    const merged = mergeUnits(outs())
    const { input, echoes, need } = buildBookInput('wuzi', { book: BOOK, shape: SHAPE, merged })
    expect(need).toBe(true)
    expect(input.thesisNeeded.map((t) => t.ch)).toEqual([3])
    const r = sanitizeBook({ xrefs: [{ id: echoes[0].id, kind: 'echo', note: '两处同句' }, { id: 'zz' }], thesis: { 3: '料敌', 1: '不要的' } }, { echoes, thesisNeeded: input.thesisNeeded })
    expect(r.xrefs).toEqual([{ from: echoes[0].a, to: echoes[0].b, kind: 'echo', note: '两处同句' }])
    expect(r.thesis).toEqual({ 3: '料敌' })
    expect(r.dropped).toHaveLength(2)
  })
})

// —— 跑法:假 run 在临时目录写 out.json ——
describe('跑法与入暂存', () => {
  let work, staged, calls
  beforeEach(() => { work = fs.mkdtempSync(path.join(os.tmpdir(), 'study-codex-test-')); staged = path.join(work, '_staged'); calls = [] })
  afterEach(() => fs.rmSync(work, { recursive: true, force: true }))
  const reply = (tag) => {
    if (tag.endsWith('-shape')) return { ...SHAPE, cards: SHAPE.pack.cards, outline: SHAPE.pack.outline, paths: SHAPE.pack.paths }
    if (tag.includes('-data-')) {
      const input = JSON.parse(fs.readFileSync(calls.at(-1).files[0][0], 'utf8'))
      const chapters = {}
      for (const c of input.chapters) {
        const marks = {}
        for (const s of c.segs) { const says = []; for (const [k, who] of [['武侯问曰', 'wuhou'], ['起对曰', 'wuqi'], ['吴子曰', 'wuqi'], ['文侯曰', 'wenhou']]) if (s.o.includes(k)) says.push({ k, who }); if (says.length) marks[s.seg] = { says, gist: '段旨' } }
        chapters[c.ch] = { marks, ...(c.ch === 3 ? { skeleton: { thesis: '第三章', steps: [{ title: '一步', from: c.from, to: c.to }] } } : {}) }
      }
      return { chapters }
    }
    if (tag.endsWith('-book')) return { xrefs: [{ id: 'e1', kind: 'echo', note: '同句' }], thesis: { 3: '料敌' } }
    return {}
  }
  const fakeRun = (seq = []) => async (tag, text, files) => {
    calls.push({ tag, text, files })
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'study-codex-run-'))
    for (const [from, to] of files) fs.copyFileSync(from, path.join(tmp, to))
    const forced = seq.shift()
    if (forced === 'limit') return { tmp, code: 1, sec: 0, tokens: '', log: 'ERROR: 429 Too Many Requests' }
    fs.writeFileSync(path.join(tmp, 'out.json'), JSON.stringify(reply(tag)))
    return { tmp, code: 0, sec: 2, tokens: '1,000', log: 'tokens used 1,000' }
  }
  it('shape → data → book → apply 走通;已有输出跳过;暂存过闸才写', async () => {
    const R = createRunner('wuzi', { work, run: fakeRun(), getBook, log: () => {}, stagger: 0, unitChars: 100 })
    expect(await R.shape()).toBe(0)
    expect(fs.existsSync(R.paths.shape)).toBe(true)
    expect(await R.data({ concurrency: 1 })).toBe(0)
    const nUnits = R.units().length
    expect(calls.filter((c) => c.tag.includes('-data-'))).toHaveLength(nUnits)
    expect(await R.data()).toBe(0)                                   // 第二遍全跳过
    expect(calls.filter((c) => c.tag.includes('-data-'))).toHaveLength(nUnits)
    expect(await R.bookStage()).toBe(0)
    const bo = JSON.parse(fs.readFileSync(R.paths.bOut, 'utf8'))
    expect(bo.thesis).toEqual({ 3: '料敌' })
    const r = applyStudy('wuzi', { work, book: BOOK, books: getBook })
    expect(r.errors).toEqual([])
    expect(r.pack.skeleton['3'].thesis).toBe('料敌')
    expect(r.pack.xrefs).toHaveLength(1)
    const f = writeStaged('wuzi', r.pack, staged)
    expect(JSON.parse(fs.readFileSync(f, 'utf8')).book).toBe('wuzi')
    const stats = JSON.parse(fs.readFileSync(path.join(work, 'codex-data-stats.json'), 'utf8'))
    expect(stats.tokens).toBe(0)                                     // 第二遍只跳过
  })
  it('限流:等一会儿再试;重试用完退出码 3', async () => {
    const waits = []
    const R = createRunner('wuzi', { work, run: fakeRun(['limit']), getBook, log: () => {}, stagger: 0, sleep: async (ms) => waits.push(ms), limitWait: 7 })
    expect(await R.shape()).toBe(0)
    expect(waits).toEqual([7])
    const R2 = createRunner('wuzi', { work, run: fakeRun(['limit', 'limit', 'limit']), getBook, log: () => {}, stagger: 0, sleep: async () => {}, limitTries: 3 })
    expect(await R2.shape({ force: true })).toBe(3)
  })
  it('缺单元不拼;闸不过不写盘;暂存不许写进 scripts/authored', async () => {
    const R = createRunner('wuzi', { work, run: fakeRun(), getBook, log: () => {}, stagger: 0 })
    await R.shape()
    expect(applyStudy('wuzi', { work, book: BOOK, books: getBook }).errors[0]).toMatch(/还没有输出/)
    await R.data()
    // 人为弄坏一个单元的输出:引子不是原文子串
    const f = R.paths.dOut(1)
    const j = JSON.parse(fs.readFileSync(f, 'utf8'))
    j.chapters['1'].marks['0'].says[0].k = '不在原文里'
    fs.writeFileSync(f, JSON.stringify(j))
    const r = applyStudy('wuzi', { work, book: BOOK, books: getBook })
    expect(r.errors.length).toBeGreaterThan(0)
    expect(Object.keys(groupErrors(r.errors))).toContain('marks')
    expect(() => writeStaged('wuzi', {}, path.resolve('scripts/authored/desk-study'))).toThrow(/authored/)
  })
  it('--prep-only 只装配不起 Codex', async () => {
    const R = createRunner('wuzi', { work, run: fakeRun(), getBook, log: () => {}, stagger: 0 })
    expect(await R.data({ prepOnly: true })).toBe(0)
    expect(fs.existsSync(R.paths.dIn(1))).toBe(true)
    expect(calls).toHaveLength(0)
  })
  it('META_RE 认得指着产品说话的词', () => {
    expect(META_RE.test('书桌里收的')).toBe(true)
    expect(META_RE.test('吴起论兵')).toBe(false)
  })

  it('spreadPick:候选多于上限时按章摊开,不只取前几章', () => {
    const items = []
    for (let ch = 1; ch <= 10; ch++) for (let seg = 0; seg < 3; seg++) items.push({ ch, seg, k: `${ch}-${seg}` })
    const got = spreadPick(items, 12)
    expect(got).toHaveLength(12)
    expect(new Set(got.map((x) => x.ch)).size).toBe(10)
    expect(got.map((x) => x.ch)).toEqual([...got.map((x) => x.ch)].sort((a, b) => a - b))
    expect(spreadPick(items.slice(0, 5), 12)).toHaveLength(5)
  })

  it('pickConcept:只收段旨点到这个词的段,每章先一处,带段旨作 note', () => {
    const chs = new Map([[1, ['法者，编著之图籍。', '以法治国。', '其法甚明。']], [2, ['法不阿贵。', '术者，藏之于胸中。']], [3, ['法莫如显。']]])
    const marks = { 1: { 0: { gist: '界说法为公布的图籍。' }, 1: { gist: '以法治国。' }, 2: { gist: '说某事甚明。' } }, 2: { 0: { gist: '主张法不避权贵。' } }, 3: { 0: { gist: '法要公开。' } } }
    const got = pickConcept({ name: '法', terms: ['法'] }, chs, marks, 3)
    expect(got.map((x) => `${x.at.ch}.${x.at.seg}`)).toEqual(['1.0', '2.0', '3.0'])
    expect(pickConcept({ name: '法', terms: ['法'] }, chs, marks, 12).map((x) => `${x.at.ch}.${x.at.seg}`)).not.toContain('1.2')
    expect(got[0].note).toBe('界说法为公布的图籍。')
    expect(got[0].at.k).toContain('法')
  })

  it('assemblePack 认 shape.assemble:personMin / noSet / noPath,说话人带 kind', () => {
    const marks = { 1: { 0: { says: [{ k: '文侯曰', who: 'wenhou' }] }, 1: { says: [{ k: '文侯曰', who: 'wenhou' }] }, 2: { says: [{ k: '诗云', who: 'shi' }] } } }
    const book = { chapters: [{ no: 1, title: '一', segs: [{ o: '文侯曰：可。' }, { o: '文侯曰：善。' }, { o: '诗云：如切。' }] }] }
    const shape = { speakers: { wenhou: { name: '文侯' }, shi: { name: '诗', kind: 'book' } }, pack: {} }
    const merged = { marks, skeleton: {}, topics: [], recite: [], parallel: [], newSpeakers: {} }
    const a = assemblePack('wuzi', { shape, merged, book }).pack
    expect(a.sets['person:wenhou'].items).toHaveLength(2)
    expect(a.speakers.shi.kind).toBe('book')
    expect(a.sets['person:shi']).toBeUndefined()
    const b = assemblePack('wuzi', { shape: { ...shape, assemble: { personMin: 3 } }, merged, book }).pack
    expect(b.sets?.['person:wenhou']).toBeUndefined()
    const c = assemblePack('wuzi', { shape: { ...shape, assemble: { noSet: ['wenhou'] } }, merged, book }).pack
    expect(c.sets?.['person:wenhou']).toBeUndefined()
  })

  it('assemblePack:设辞 kind role 不成组;段里没写名字的开口凭标记收入(一组至少一条写出名字),strictNames 退回旧做法', () => {
    const marks = { 1: { 0: { says: [{ k: '文侯曰', who: 'wenhou' }] }, 1: { says: [{ k: '又曰', who: 'wenhou' }] }, 2: { says: [{ k: '或曰', who: 'huo' }] }, 3: { says: [{ k: '或曰', who: 'huo' }] } } }
    const book = { chapters: [{ no: 1, title: '一', segs: [{ o: '文侯曰：可。' }, { o: '又曰：善。' }, { o: '或曰：不然。' }, { o: '或曰：亦然。' }] }] }
    const shape = { speakers: { wenhou: { name: '文侯' }, huo: { name: '或曰', kind: 'role' } }, pack: {} }
    const merged = { marks, skeleton: {}, topics: [], recite: [], parallel: [], newSpeakers: {} }
    const r = assemblePack('wuzi', { shape, merged, book })
    expect(r.pack.sets['person:wenhou'].items.map((x) => x.at.seg)).toEqual([0, 1])
    expect(r.pack.sets['person:huo']).toBeUndefined()
    expect(r.pack.speakers.huo).toEqual({ name: '或曰', kind: 'role' })
    expect(r.notes.join(' ')).toMatch(/1 处段里没写出名字,凭开口标记收入/)
    const s = assemblePack('wuzi', { shape: { ...shape, assemble: { strictNames: true } }, merged, book }).pack
    expect(s.sets['person:wenhou'].items.map((x) => x.at.seg)).toEqual([0])
  })
})

// ───────────────────────── 第二轮:D / A / F / G / I / H(规格 §8) ─────────────────────────
const LZ1 = [
  { o: '子列子居郑圃，四十年人无识者。国君卿大夫眎之，犹众庶也。' },
  { o: '太形、王屋二山，方七百里，高万仞。北山愚公者，年且九十，面山而居。惩山北之塞，出入之迂也，聚室而谋曰：「吾与汝毕力平险。」' },
  { o: '河曲智叟笑而止之曰：「甚矣，汝之不惠！」北山愚公曰：「虽我之死，有子存焉。」操蛇之神闻之，惧其不已也，告之于帝。帝感其诚，命夸蛾氏二子负二山。' },
  { o: '短。' },
]
const LZ = { chapters: [{ no: 1, title: '天瑞篇', segs: LZ1 }] }
const LZ_SHAPE = {
  book: 'liezi', cls: 'D',
  answers: { ceng: '正文一层', gujia: '故事是单位', lianjie: '母题', xuehui: '讲得出一则故事' },
  plan: { stories: { use: true, how: '' }, gist: { use: true, how: '' }, recite: { use: true, how: '' }, says: { use: false, how: '' }, concepts: { use: false, how: '' } },
  motifs: [{ id: 'zhi', name: '愚智之辨', hint: '' }],
  speakers: {}, topics: [], concepts: [], pack: {},
}
const LZ_UNIT = { no: 1, slices: [{ ch: 1, from: 0, to: 3 }] }

describe('第二轮:分类与特性', () => {
  it('六类的书单、每类开哪些特性、命理不跑 data', () => {
    expect(Object.keys(CLASSES)).toEqual(['B', 'C', 'E', 'D', 'A', 'F', 'G', 'I', 'H'])
    expect(CLASS_OF.liezi).toBe('D'); expect(CLASS_OF.cantongqi).toBe('A'); expect(CLASS_OF.tangshi300).toBe('F')
    expect(CLASS_OF.shanghanlun).toBe('G'); expect(CLASS_OF.guwenguanzhi).toBe('I'); expect(CLASS_OF.sanming).toBe('H')
    expect(hasDataStage('zhenquan')).toBe(false)
    expect(hasDataStage('liezi')).toBe(true)
    // 本草经:段旨与名句一概不开(一段一药,段旨只能复述主治)
    expect(FORCE_OFF.bencaojing).toContain('gist')
    expect(featureOn('bencaojing', 'gist', null)).toBe(false)
    expect(featureOn('shanghanlun', 'gist', null)).toBe(true)
  })
  it('红线:中医、命理、内丹、古文、诗词各自的那一条进指令', () => {
    expect(redFor('shanghanlun')).toMatch(/不述功效/)
    expect(redFor('sanming')).toMatch(/研习不断命/)
    expect(redFor('cantongqi')).toMatch(/不演工法/)
    expect(redFor('guwenguanzhi')).toMatch(/课本/)
    expect(redFor('tangshi300')).toMatch(/格律/)
    for (const t of Object.values(texts('shanghanlun'))) expect(t).toMatch(/不述功效/)
  })
  it('规格切片:每类取到自己那张读法卡(§8)', () => {
    for (const [cls, re] of [['D', /8\.2 D 寓言史事/], ['A', /8\.3 A 经传叠层/], ['F', /8\.4 F 诗词曲/], ['G', /8\.5 G 条文与表/], ['I', /8\.6 I 古文/], ['H', /8\.7 H 命理/]]) {
      const sp = specFor(cls)
      expect(sp.cards.join('')).toMatch(re)
      expect(sp.cards.join('')).toMatch(/8\.1 第二轮总则/)
    }
  })
})

describe('第二轮:段旨与切单元的新规矩', () => {
  it('短段不写段旨、套话头剔掉', () => {
    const r = sanitizeUnit({ chapters: { 1: { marks: { 3: { gist: '愚公决意移山' }, 0: { gist: '本段讲列子居郑圃四十年' }, 1: { gist: '愚公谋划移山' } } } } }, 'liezi', LZ_UNIT, { book: LZ, shape: LZ_SHAPE })
    expect(r.chapters[1].marks[1].gist).toBe('愚公谋划移山')
    expect(r.chapters[1].marks[3]).toBeUndefined()
    expect(r.chapters[1].marks[0]).toBeUndefined()
    expect(r.dropped.map((d) => d.why).join()).toMatch(new RegExp(`不到 ${GIST_MIN_SEG} 字`))
    expect(r.dropped.map((d) => d.why).join()).toMatch(/套话头/)
  })
  it('诗词曲:诗旨只写在一首的首段;一首不拆进两个单元', () => {
    const book = { chapters: [{ no: 1, title: '五言古诗', segs: [{ o: '《甲》', kind: 'title' }, { o: '一一一一一一一一一一一一，二二二二二二二二二二二二。' }, { o: '《乙》', kind: 'title' }, { o: '三三三三三三三三三三三三，四四四四四四四四四四四四。' }] }] }
    const r = sanitizeUnit({ chapters: { 1: { marks: { 0: { gist: '写退吏之叹' }, 1: { gist: '这一句的意思' } } } } }, 'tangshi300', { no: 1, slices: [{ ch: 1, from: 0, to: 3 }] }, { book, shape: null })
    expect(r.chapters[1].marks[0].gist).toBe('写退吏之叹')
    expect(r.chapters[1].marks[1]).toBeUndefined()
    const long = { chapters: [{ no: 1, title: '七言古诗', segs: Array.from({ length: 8 }, (_, i) => (i % 2 ? { o: '句'.repeat(900) } : { o: `《第${i}首》`, kind: 'title' })) }] }
    const us = planUnits(long, { max: 1200, ...unitOpts('tangshi300', long) })
    for (const u of us) for (const sl of u.slices) expect(long.chapters[0].segs[sl.from].kind).toBe('title')
  })
})

describe('第二轮:故事(D)', () => {
  const unitOut = () => sanitizeUnit({
    chapters: { 1: {
      marks: { 1: { gist: '愚公谋划移山' } },
      stories: [
        // 则名不取「愚公移山」:成语与则名相同或互为子串的不出题(c16338e5),这里要的是一条能出题的成语
        { key: 'yugong', name: '北山愚公', short: '愚公', from: 1, to: 2, brief: '九十岁的愚公聚室而谋，要平太形、王屋二山。', chengyu: [{ text: '愚公移山', from: '吾与汝毕力平险' }], motifs: ['zhi', '不存在的'] },
        { key: 'kuae', name: '夸蛾负山', from: 2, to: 2, k: '操蛇之神', brief: '帝感其诚，命夸蛾氏二子负走两山。' },
        { key: 'bad', name: '坏的', from: 0, to: 9, brief: '段范围出界。' },
        { key: 'bad2', name: '坏梗概', from: 0, to: 0, brief: '梗' },
      ],
    } } }, 'liezi', LZ_UNIT, { book: LZ, shape: LZ_SHAPE })
  it('起止、梗概、成语(later 机器判)、母题;出界与坏条剔掉', () => {
    const r = unitOut()
    const st = r.chapters[1].stories
    expect(st.map((x) => x.key)).toEqual(['yugong', 'kuae'])
    expect(st[0].motifs).toEqual(['zhi'])
    expect(st[0].chengyu[0]).toEqual({ text: '愚公移山', from: '吾与汝毕力平险', later: true, at: { ch: 1, seg: 1 } })
    expect(st[1].k).toBe('操蛇之神')
    // 一则套在另一则里是允许的(两则都收到第 2 段)
    expect(st[0].to).toBe(2)
    expect(r.dropped.map((d) => d.where).join()).toMatch(/bad/)
  })
  it('拼包:起止标记、故事卡、寓言目录、母题汇读、只读故事、成语自测;过闸', () => {
    const merged = mergeUnits([{ chapters: unitOut().chapters }])
    const { pack } = assemblePack('liezi', { shape: LZ_SHAPE, merged, bookOut: null, book: LZ })
    expect(pack.marks['1']['1'].open).toBe('story:yugong')
    expect(pack.marks['1']['2'].open).toBe('story:kuae')
    expect(pack.marks['1']['2'].close).toEqual(['story:yugong', 'story:kuae'])
    expect(pack.cards['story:yugong']).toMatchObject({ name: '北山愚公', short: '愚公', layer: 'story' })
    expect(pack.cards['story:yugong'].eg.at).toEqual({ ch: 1, seg: 1 })
    expect(pack.layers.story.style).toBe('rule')
    expect(pack.indexes.find((ix) => ix.key === 'fables').items.map((i) => i.title)).toEqual(['北山愚公', '夸蛾负山'])
    expect(pack.sets?.['motif:zhi']).toBeUndefined()         // 只挂上一则,不成组
    expect(pack.paths.map((p) => p.key)).toContain('stories')
    // 成语自测要四则以上带成语的故事才出得来(这里只一则,照闸的规矩不出)
    expect(pack.quiz).toBeUndefined()
    expect(quizShortfall({ kind: 'chengyu-source', title: '成语' }, pack, LZ)).toMatch(/只有 1 则/)
    expect(checkStudy(pack, LZ).errors).toEqual([])
  })
})

describe('第二轮:机算并进包', () => {
  const book = { chapters: [{ no: 4, title: '五言律诗', segs: [{ o: '《送杜少府之任蜀州》', kind: 'title' }, { o: '城阙辅三秦，风烟望五津。' }, { o: '海内存知己，天涯若比隣。' }] }] }
  const shape = { book: 'tangshi300', cls: 'F', answers: {}, plan: { gist: { use: true, how: '' }, recite: { use: true, how: '' }, concepts: { use: false, how: '' } }, speakers: {}, topics: [], concepts: [], motifs: [], pack: {} }
  it('F:格律、诗目与诗人目录、体裁结构图都由机器出;shape 写的结构图被剔', () => {
    const ms = machineSummary('tangshi300', book)
    expect(ms.outline.map((o) => o.title)).toEqual(['体裁'])
    expect(ms.prosody).toMatch(/标了韵脚/)
    const { shape: sh, dropped } = sanitizeShape({ answers: { ceng: '一', gujia: '二', lianjie: '三', xuehui: '四' }, outline: { kind: 'tree', title: '我也写一张', nodes: [{ title: '甲', from: 4, to: 4 }] } }, 'tangshi300', book)
    expect(sh.pack.outline).toBeUndefined()
    expect(dropped.map((d) => d.why).join()).toMatch(/由机器出/)
    const merged = mergeUnits([{ chapters: { 4: { marks: { 0: { gist: '送别而不作儿女之态' } } } } }])
    const { pack } = assemblePack('tangshi300', { shape, merged, bookOut: null, book })
    expect(pack.prosody.chapters[4].tones).toBe(true)
    expect(pack.outline.title).toBe('体裁')
    expect(pack.indexes.map((ix) => ix.key)).toEqual(['poems', 'poets'])
    expect(checkStudy(pack, book).errors).toEqual([])
  })
  it('H:shape → data(跳过)→ book(不起 Codex)→ apply 走通,只起一次 Codex', async () => {
    // 一段论说 + 八条歌诀(押韵的韵语,机器认出来作背诵组;要八条以上才成组;观数组背诵只收韵语,mingli-recite.mjs)
    const ZQ = { chapters: [{ no: 2, title: '论十干十二支', segs: [
      { o: '天地之间，一气而已。惟有动静，遂分阴阳。有老少，遂分四象。' },
      ...Array.from({ length: 8 }, (_, i) => ({ o: `清明乙木十日管，后来八日癸水洋；谷雨前三戊土盛，其中土旺要消${'详张芳黄忙藏长香'[i]}。` })),
    ] }] }
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'study-codex-h-'))
    const calls2 = []
    const run = async (tag, text, files) => {
      calls2.push(tag)
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'study-codex-h-run-'))
      for (const [from, to] of files) fs.copyFileSync(from, path.join(tmp, to))
      fs.writeFileSync(path.join(tmp, 'out.json'), JSON.stringify({ answers: { ceng: '歌诀与论说夹排', gujia: '一套要推的规则', lianjie: '概念的前置', xuehui: '认得这套符号' }, special: '', devices: [], plan: {}, cards: { how: { name: '怎么读', brief: '先读论十干十二支' } } }))
      return { tmp, code: 0, sec: 1, tokens: '1,000', log: '' }
    }
    try {
      const R = createRunner('zhenquan', { work, run, getBook: (id) => (id === 'zhenquan' ? ZQ : null), log: () => {}, stagger: 0 })
      expect(await R.shape()).toBe(0)
      expect(await R.data()).toBe(0)
      expect(await R.bookStage()).toBe(0)
      expect(calls2).toEqual(['study-zhenquan-shape'])                 // 只起了 shape 这一次
      const r = applyStudy('zhenquan', { work, book: ZQ, books: (id) => (id === 'zhenquan' ? ZQ : null) })
      expect(r.errors).toEqual([])
      expect(r.pack.recite[0].title).toBe('歌诀')
      expect(r.pack.recite[0].items).toHaveLength(8)
      expect(r.pack.recite[0].items[0]).toEqual({ ch: 2, seg: 1 })
      expect(r.pack.cards.how.name).toBe('怎么读')
    } finally { fs.rmSync(work, { recursive: true, force: true }) }
  })
  it('H:逐章没有单元;估算把没有 data 步的书算成一次 shape', () => {
    const rows = estimate(['zhenquan'], { getBook: () => ({ chapters: [{ no: 1, title: '原序', segs: [{ o: '序。' }] }] }) })
    expect(rows[0].units).toBe(0)
    expect(rows[0].tokens).toBeLessThan(100000)
  })
})

describe('说话人 id 撞车(2026-12-07)', () => {
  it('不同单元同 id 异名、单元与 shape 同 id 异名都报;同名不报', () => {
    const outs = [
      { unit: 1, newSpeakers: { yanhui: { name: '颜回' }, guanyin: { name: '关尹' } } },
      { unit: 2, newSpeakers: { yanhui: { name: '严恢' }, guanyin: { name: '关尹' } } },
      { unit: 3, newSpeakers: { yuxiong: { name: '粥熊' } } },
    ]
    const c = speakerClashes(outs, { yuxiong: { name: '鬻熊' } })
    expect(c).toEqual(['yanhui:单元 01「颜回」/ 单元 02「严恢」', 'yuxiong:shape「鬻熊」/ 单元 03「粥熊」'])
    expect(speakerClashes([{ unit: 1, newSpeakers: { a: { name: '甲' } } }, { unit: 2, newSpeakers: { a: { name: '甲' } } }])).toEqual([])
  })
})
