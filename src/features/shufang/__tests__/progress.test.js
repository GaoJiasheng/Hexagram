import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import sizes from '../../../data/chapterSizes.json'
import { bookProgress, cheng, collect, measured, needSec, overall, percent, sectionStates, settleable } from '../progress.js'
import { STUDY_BOOKS, YIJING_KEY, bookOfSection, placeOf, studyBook } from '../books.js'
import { progressContext, readSet } from '../settle.js'
import { getChapterMarks, getStudyList, recordReadSession, saveChapterMarks, setInStudyList } from '../../yijing/storage.js'
import { moveTo, newSession, takeDelta } from '../../reading/readClock.js'

const T = Date.parse('2027-01-01T04:00:00Z')
const day = (ch, e, c = 'dao', s = 'daodejing') => [`2027-01-01|${c}|${s}|${ch}|aa`, { n: 1, at: '2027-01-01T04:00:00.000Z', ...e }]
const recsOf = (...rows) => collect(Object.fromEntries(rows))

describe('读过的规则', () => {
  it('停留时间按字数:最短 15 秒、最长 3 分钟,六千字以上的长章往上加;与书桌 Stats.learnedSec 同', () => {
    expect([20, 100, 600, 3000, 6000, 27671].map(needSec)).toEqual([15, 30, 180, 180, 180, 830])
  })
  it('停够了还要读到末尾;老记录没记末尾,只看时长', () => {
    expect(measured(100, 1, { sec: 40, fresh: 40, end: false, p: {} })).toBe(0)
    expect(measured(100, 1, { sec: 40, fresh: 40, end: true, p: {} })).toBe(1)
    expect(measured(100, 1, { sec: 40, fresh: 0, end: false, p: {} })).toBe(1)
    expect(measured(100, 1, { sec: 20, fresh: 20, end: true, p: {} })).toBe(0)
    // 老的 20 秒 + 新的 20 秒没到末尾:老的单独不够,不算
    expect(measured(100, 1, { sec: 40, fresh: 20, end: false, p: {} })).toBe(0)
  })
  it('长章一屏一屏算', () => {
    expect(measured(1200, 4, { sec: 100, fresh: 100, end: false, p: { 1: [95, 1], 2: [5, 1] } })).toBe(0.25)
  })
  it('导读、白话的「组-序」键不归哪一章;几台设备合计', () => {
    const r = recsOf(day('daodu', { sec: 99 }), day('1-6', { sec: 99 }), day('3', { sec: 10, e: 0 }), ['2026-12-31|dao|daodejing|3|bb', { sec: 30, e: 1, at: 'x' }])
    expect([...r.keys()]).toEqual(['dao|daodejing|3'])
    expect(r.get('dao|daodejing|3')).toMatchObject({ sec: 40, fresh: 40, end: true })
  })
  it('手动标的说了算', () => {
    const recs = recsOf(day('1', { sec: 200 }))
    const marks = { 'dao|daodejing|1': { done: false }, 'dao|daodejing|2': { done: true } }
    expect(sectionStates('dao', 'daodejing', { sizes, recs, marks }).slice(0, 3)).toEqual([0, 1, 0])
    expect(settleable(sizes, recs, marks)).toEqual([])
    expect(settleable(sizes, recs, {})).toEqual([['dao|daodejing|1', true, '2027-01-01T04:00:00.000Z']])
  })
  it('只有一章的单页书,老记录没有章号,也认', () => {
    const [b] = STUDY_BOOKS.filter((x) => x.index?.singlePage && sizes[x.key].c.length === 1)
    const recs = recsOf(day('', { sec: 900 }, b.corpus, b.sections[0].slug))
    expect(bookProgress(b, { sizes, recs, marks: {} }).finished).toBe(true)
  })
})

describe('合计', () => {
  const ddj = studyBook('dao:daodejing')
  it('按字数加权;在书桌点过「学完」的算读毕', () => {
    const marks = { 'dao|daodejing|1': { done: true } }
    const p = bookProgress(ddj, { sizes, recs: new Map(), marks })
    expect([p.done, p.count, p.finished]).toEqual([1, 81, false])
    expect(p.read).toBe(sizes['dao:daodejing'].c[0])
    const q = bookProgress(ddj, { sizes, recs: new Map(), marks, finished: { 'dao:daodejing': { at: 'x' } } })
    expect([q.finished, q.read]).toEqual([true, q.chars])
    expect(overall([p, q])).toBeCloseTo((p.read + q.chars) / (2 * q.chars))
    expect(overall([])).toBe(0)
  })
  it('成数的写法', () => {
    expect([0, 0.004, 0.07, 0.1, 0.4, 0.479, 0.999, 1].map(cheng)).toEqual(['未读', '初展卷', '百之七', '一成', '四成', '四成七', '九成九', '读毕'])
    expect([0, 0.004, 0.479, 0.999, 1].map(percent)).toEqual(['0%', '不到 1%', '47%', '99%', '100%'])
  })
})

describe('书目', () => {
  it('每部书的每一段都有逐章字数,章数与书目一致', () => {
    expect(STUDY_BOOKS.length).toBeGreaterThanOrEqual(100)
    for (const b of STUDY_BOOKS) {
      for (const s of b.sections) expect(sizes[`${s.corpus}:${s.slug}`]?.c.length, b.title).toBeGreaterThan(0)
      if (b.index) expect(sizes[b.key].c.length, b.title).toBe(b.index.sections)
    }
  })
  it('易经合作一部', () => {
    expect(bookOfSection('yijing', 'shuogua').key).toBe(YIJING_KEY)
    expect(bookProgress(studyBook(YIJING_KEY), { sizes, recs: new Map(), marks: {} }).count).toBe(99)
    expect(placeOf('yijing', 'hexagrams', 3)).toMatchObject({ href: '/hexagram/3', label: '第 3 卦' })
    expect(placeOf('yijing', 'xici-shang', 2).href).toBe('/classics/xici-shang/2')
  })
})

describe('存取与时钟', () => {
  beforeEach(() => {
    const m = new Map()
    vi.stubGlobal('localStorage', { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) })
  })
  afterAll(() => vi.unstubAllGlobals())
  it('书单:放进、移出留墓碑', () => {
    setInStudyList('dao:daodejing', true)
    expect(Object.keys(getStudyList())).toEqual(['dao:daodejing'])
    setInStudyList('dao:daodejing', false)
    expect(getStudyList()).toEqual({})
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.studyList'))['dao:daodejing'].deleted).toBe(true)
  })
  it('一次阅读 → 读过 → 手动划掉以后不再自动标回', async () => {
    recordReadSession({ id: 'a', t: T, corpus: 'dao', slug: 'daodejing', ch: '2', sec: 60, screen: 1, screens: 1, end: true })
    expect(readSet('dao', 'daodejing')).toEqual(new Set(['2']))
    await Promise.resolve()
    expect(getChapterMarks()['dao|daodejing|2'].done).toBe(true)
    saveChapterMarks([['dao|daodejing|2', false]])
    progressContext(); await Promise.resolve()
    expect(readSet('dao', 'daodejing').size).toBe(0)
  })
  it('长章换屏:此前的时间结给上一屏,读到末尾只记在那一屏', () => {
    const s = newSession({ path: '/ru/shijing/3', corpus: 'ru', slug: 'shijing', chapter: '3' }, 0)
    const at = (screen, end = false) => ({ corpus: 'ru', slug: 'shijing', ch: '3', screen, screens: 3, end })
    expect(moveTo(s, at(1), 0)).toBe(null)
    moveTo(s, at(1, true), 20_000)
    const ev = moveTo(s, at(2), 30_000)
    expect(ev).toMatchObject({ sec: 30, screen: 1, end: true, split: true })
    const last = (s.sec = 40, takeDelta(s, false))
    expect(last).toMatchObject({ sec: 10, screen: 2, end: false, split: false })
    recordReadSession({ ...ev, t: T }); recordReadSession({ ...last, t: T })
    const [e] = Object.values(JSON.parse(localStorage.getItem('guanxiang.v1.readDays')))
    expect(e).toMatchObject({ sec: 40, n: 1, e: 0, p: { 1: [30, 1], 2: [10, 0] } })
  })
  it('单页短经:章号以滚到的那一章为准;不是这一页报的不理', () => {
    const s = newSession({ path: '/fo/jingangjing', corpus: 'fo', slug: 'jingangjing', chapter: '3' }, 0)
    moveTo(s, { corpus: 'fo', slug: 'jingangjing', ch: '5', screen: 1, screens: 1, single: true }, 0)
    expect([s.ch, s.pathCh]).toEqual(['5', '3'])
    expect(moveTo(s, { corpus: 'dao', slug: 'daodejing', ch: '1', screen: 1, screens: 1 }, 9000)).toBe(null)
    expect(s.ch).toBe('5')
  })
})
