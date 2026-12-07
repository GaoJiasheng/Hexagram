import { describe, it, expect, beforeEach } from 'vitest'
import { deskSignalsFrom, summarize, markOpened, markScroll, getBookRead, DONE_AT } from './bookProgress.js'
import { neighbors } from './BookArticlePage.jsx'
import { matchBook } from './BooksIndexPage.jsx'

function memStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }
}

describe('观书足迹', () => {
  beforeEach(() => { globalThis.localStorage = memStorage() })

  it('打开记上次读到;滚到章末记读完', () => {
    markOpened('x', 3, 100)
    expect(getBookRead('x')).toMatchObject({ ch: 3, at: 100 })
    markScroll('x', 3, 0.5, 200)
    expect(getBookRead('x').done).toBeUndefined()
    markScroll('x', 3, DONE_AT, 300)
    expect(getBookRead('x').done).toEqual({ 3: 300 })
    markScroll('x', 3, 1, 400)
    expect(getBookRead('x').done).toEqual({ 3: 300 })      // 读完只记第一次
    expect(getBookRead('x').pos).toEqual({ 3: 1 })
  })

  it('书桌同步来的时长与学完:只认 deskbook / g-<slug> 的键、有时长的章', () => {
    const days = {
      '2026-12-01|deskbook|g-abc|0|de01': { sec: 120 },
      '2026-12-01|deskbook|g-abc|2|de01': { sec: 30 },
      '2026-12-02|deskbook|g-abc|5|de01': { sec: 0 },
      '2026-12-01|deskbook|g-abcd|7|de01': { sec: 99 },
      '2026-12-01|dao|daodejing|1|de01': { sec: 99 },
    }
    const s = deskSignalsFrom(days, { 'deskbook:g-abc': { at: 1 } }, 'abc')
    expect([...s.chapters].sort()).toEqual([0, 2])
    expect(s.finished).toBe(true)
    expect(deskSignalsFrom(days, { 'deskbook:g-abc': { deleted: true, at: 2 } }, 'abc').finished).toBe(false)
  })

  it('读况:读完只数网页读到章末的;读过一些并上书桌的', () => {
    const st = summarize({ ch: 2, at: 5, done: { 1: 1, 0: 1 }, pos: { 2: 0.4, 3: 0.01 } }, { chapters: new Set([4]), finished: false }, [1, 2, 3, 4])
    expect(st.last).toBe(2)
    expect(st.doneCount).toBe(1)
    expect([...st.touchedSet].sort()).toEqual([0, 1, 2, 4])
    expect(st.finished).toBe(false)
    expect(summarize({ done: { 1: 1, 2: 1 } }, null, [1, 2]).finished).toBe(true)
    expect(summarize(null, null, [1]).last).toBe(null)
  })
})

describe('文章页翻章', () => {
  const chs = [{ no: 1, title: '一' }, { no: 2, title: '二' }]
  it('总览的下一篇是第一章;第一章的上一篇是总览;末章没有下一章', () => {
    expect(neighbors(chs, true, undefined)).toMatchObject({ prev: null, next: { no: 1 } })
    expect(neighbors(chs, false, '1')).toMatchObject({ prev: { no: 0, title: '全书总览' }, next: { no: 2 } })
    expect(neighbors(chs, false, '2')).toMatchObject({ prev: { no: 1 }, next: null })
  })
})

describe('书架搜索', () => {
  it('书名、作者、一句话、标签都搜,不分大小写', () => {
    const b = { title: '第二座山', author: 'David Brooks', oneLine: '为他人而活', tags: ['人生'] }
    expect(matchBook(b, 'brooks')).toBe(true)
    expect(matchBook(b, '他人')).toBe(true)
    expect(matchBook(b, '人生')).toBe(true)
    expect(matchBook(b, '经济')).toBe(false)
    expect(matchBook(b, '')).toBe(true)
  })
})
