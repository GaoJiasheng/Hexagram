import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DATA_KEYS, getDrillRecs, getLastSyncAt, markDrill, toggleCorpusMark } from '../yijing/storage.js'
import { startSyncLoop, stopSyncLoop, syncNow } from './sync.js'

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (key) => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  }
}

class TestCustomEvent extends Event {
  constructor(type, init) {
    super(type)
    this.detail = init?.detail
  }
}

function responseData(overrides = {}) {
  const defaults = {
    settings: null,
    quoteTheme: null,
    bookmarks: {},
    notes: null,
    divinations: [],
    reading: null,
    recentHexagrams: [],
    progress: {},
    corpusMarks: {},
    corpusNotes: {},
  }
  return Object.fromEntries(DATA_KEYS.map((key, index) => [key, {
    value: Object.hasOwn(overrides, key) ? overrides[key] : defaults[key],
    at: 5000 + index,
  }]))
}

function okResponse(data = responseData()) {
  return {
    status: 200,
    ok: true,
    json: async () => ({ ok: true, data }),
  }
}

describe('sync client', () => {
  beforeEach(() => {
    stopSyncLoop()
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage(),
      configurable: true,
    })
    const target = new EventTarget()
    Object.defineProperty(globalThis, 'window', {
      value: {
        CustomEvent: TestCustomEvent,
        addEventListener: (...args) => target.addEventListener(...args),
        removeEventListener: (...args) => target.removeEventListener(...args),
        dispatchEvent: (...args) => target.dispatchEvent(...args),
        setTimeout: (...args) => setTimeout(...args),
        clearTimeout: (...args) => clearTimeout(...args),
      },
      configurable: true,
    })
  })

  afterEach(() => {
    stopSyncLoop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('posts a full snapshot and applies the full merged response', async () => {
    const cloudMark = { corpus: 'ru', slug: 'lunyu', ch: 1, i: 0, at: '2026-01-01T00:00:00.000Z' }
    const fetchMock = vi.fn(async () => okResponse(responseData({
      settings: { theme: 'dark' },
      corpusMarks: { 'ru:lunyu:1:0': cloudMark },
    })))
    vi.stubGlobal('fetch', fetchMock)

    expect(await syncNow()).toBe(true)

    const request = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(Object.keys(request.data)).toEqual(DATA_KEYS)
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.corpusMarks'))).toEqual({
      'ru:lunyu:1:0': cloudMark,
    })
    expect(getLastSyncAt()).toEqual(expect.any(Number))
  })

  it('asks for a delta (since: null) and merges a delta response record by record', async () => {
    localStorage.setItem('guanxiang.v1.corpusMarks', JSON.stringify({ 'ru:lunyu:1:0': { at: 'a' }, 'ru:lunyu:1:1': { at: 'b' } }))
    localStorage.setItem('guanxiang.v1.settings', JSON.stringify({ theme: 'light' }))
    const fetchMock = vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => ({
        ok: true,
        delta: true,
        cursor: 9000,
        data: {
          corpusMarks: { value: { 'ru:lunyu:1:1': { deleted: true, at: 'c' }, 'ru:lunyu:2:0': { at: 'd' } }, at: 9000 },
          notes: { value: '云端笔记', at: 8000 },
        },
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await syncNow()).toBe(true)
    const request = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(request.since).toBeNull()
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.corpusMarks'))).toEqual({
      'ru:lunyu:1:0': { at: 'a' },
      'ru:lunyu:1:1': { deleted: true, at: 'c' },
      'ru:lunyu:2:0': { at: 'd' },
    })
    // 回包里没有的键不动(不会被当成默认值清空)
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.settings'))).toMatchObject({ theme: 'light' })
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.notes'))).toBe('云端笔记')
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.syncMeta')).notes).toBe(8000)
    expect(getLastSyncAt()).toEqual(expect.any(Number))
  })

  it('drillRecs:本机记录随快照上交,增量回包里别的设备的条逐条并入、本机别的条不动', async () => {
    markDrill('lunyu|recite|学而篇', '1.1', true, 1_765_080_000_000)
    markDrill('lunyu|recite|学而篇', '1.2', true, 1_765_080_000_000)
    const other = { n: 1, last: 1_765_080_000, again: 1_765_099_000, at: new Date(1_765_099_000_000).toISOString() }
    const fetchMock = vi.fn(async () => ({
      status: 200,
      ok: true,
      json: async () => ({ ok: true, delta: true, cursor: 9000, data: { drillRecs: { value: { 'lunyu|recite|学而篇#1.2': other, 'lunyu|recite|学而篇#1.3': { n: 1, last: 1_765_099_000, at: new Date(1_765_099_000_000).toISOString() } }, at: 9000 } } }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await syncNow()).toBe(true)
    const request = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(Object.keys(request.data.drillRecs.value).sort()).toEqual(['lunyu|recite|学而篇#1.1', 'lunyu|recite|学而篇#1.2'])
    const recs = getDrillRecs('lunyu|recite|学而篇')
    expect(Object.keys(recs).sort()).toEqual(['1.1', '1.2', '1.3'])
    expect(recs['1.2']).toEqual(other)
    expect(recs['1.1'].last).toBe(1_765_080_000)
  })

  it('falls back to full replacement when an old server answers without the delta flag', async () => {
    localStorage.setItem('guanxiang.v1.settings', JSON.stringify({ theme: 'light' }))
    vi.stubGlobal('fetch', vi.fn(async () => okResponse(responseData({ settings: { theme: 'dark' } }))))
    expect(await syncNow()).toBe(true)
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.settings'))).toMatchObject({ theme: 'dark' })
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.corpusMarks'))).toEqual({})
  })

  it('silently ignores a 401 without recording a successful sync', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 401, ok: false })))
    await expect(syncNow()).resolves.toBe(false)
    expect(getLastSyncAt()).toBeNull()
  })

  it('does not overwrite a local edit made while the request is in flight', async () => {
    let resolveFetch
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { resolveFetch = resolve })))
    const request = syncNow()

    toggleCorpusMark('ru', 'lunyu', 1, 0, '学而时习之')
    resolveFetch(okResponse(responseData({ corpusMarks: {} })))

    await expect(request).resolves.toBe(false)
    expect(JSON.parse(localStorage.getItem('guanxiang.v1.corpusMarks'))).toHaveProperty('ru:lunyu:1:0')
    expect(getLastSyncAt()).toBeNull()
  })

  it('debounces data changes for 60 seconds and stopSyncLoop cancels the timer', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn(async () => ({ status: 401, ok: false }))
    vi.stubGlobal('fetch', fetchMock)
    startSyncLoop()

    window.dispatchEvent(new window.CustomEvent('gx:data-changed', { detail: { key: 'settings' } }))
    await vi.advanceTimersByTimeAsync(30_000)
    window.dispatchEvent(new window.CustomEvent('gx:data-changed', { detail: { key: 'settings' } }))
    await vi.advanceTimersByTimeAsync(59_999)
    expect(fetchMock).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledOnce()

    window.dispatchEvent(new window.CustomEvent('gx:data-changed', { detail: { key: 'settings' } }))
    stopSyncLoop()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('退到后台马上推没推的;回到前台离上一轮久了再取一次', async () => {
    vi.useFakeTimers()
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
    vi.stubGlobal('document', doc)
    const fetchMock = vi.fn(async () => ({ status: 401, ok: false }))
    vi.stubGlobal('fetch', fetchMock)
    startSyncLoop()
    await syncNow()
    const flip = async (state) => { doc.visibilityState = state; doc.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0) }

    await flip('hidden')
    expect(fetchMock).toHaveBeenCalledTimes(1)                 // 没有要推的,不发
    window.dispatchEvent(new window.CustomEvent('gx:data-changed', { detail: { key: 'readDays' } }))
    await flip('hidden')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await flip('visible')
    expect(fetchMock).toHaveBeenCalledTimes(2)                 // 刚推过
    await vi.advanceTimersByTimeAsync(31_000)
    await flip('visible')
    expect(fetchMock).toHaveBeenCalledTimes(3)
    stopSyncLoop()
    await vi.advanceTimersByTimeAsync(31_000)
    await flip('visible')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})
