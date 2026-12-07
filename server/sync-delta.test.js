// 云同步增量回传(docs/sync-delta.md):纯函数 + 接口(node:sqlite 上的真 schema)。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequest } from '../functions/api/[[route]].js'
import { createTestD1, readRepoFile } from './test-d1.js'
import {
  SYNC_CURSOR_MAX_AGE_MS,
  SYNC_CURSOR_OVERLAP_MS,
  nextMeta,
  readMeta,
  readSince,
  sameJson,
  selectDelta,
  serializeMeta,
} from './sync-delta.js'

const NOW = 1_800_000_000_000

describe('readSince', () => {
  it('不带 since 是老客户端', () => {
    expect(readSince({ data: {} }, NOW)).toEqual({ delta: false, since: null })
  })
  it('null、非数、过旧、在未来:当作没有游标,整表', () => {
    for (const since of [null, 'x', 0, -1, NaN, NOW + 10 * 60 * 1000, NOW - SYNC_CURSOR_MAX_AGE_MS - 1]) {
      expect(readSince({ since }, NOW)).toEqual({ delta: true, since: null })
    }
  })
  it('合法游标原样取', () => {
    expect(readSince({ since: NOW - 1000 }, NOW)).toEqual({ delta: true, since: NOW - 1000 })
  })
})

describe('sameJson', () => {
  it('键序不计', () => {
    expect(sameJson({ a: 1, b: { c: 2, d: [1, 2] } }, { b: { d: [1, 2], c: 2 }, a: 1 })).toBe(true)
  })
  it('at 不同即不同,数组顺序要紧', () => {
    expect(sameJson({ at: 'x', v: 1 }, { at: 'y', v: 1 })).toBe(false)
    expect(sameJson([1, 2], [2, 1])).toBe(false)
  })
})

describe('readMeta / nextMeta / selectDelta', () => {
  const row = (updatedAt, meta) => ({ updated_at: updatedAt, sync_meta: meta === undefined ? null : JSON.stringify(meta) })

  it('护栏:u 对不上(旧代码写过)→ MAP 全表按 updated_at 算,SCALAR 当刚改过', () => {
    expect(readMeta('map', row(500, { u: 400, c: 400, b: 100, r: { a: 400 } }))).toMatchObject({ trusted: false, b: 500, r: {} })
    expect(readMeta('map', row(500))).toMatchObject({ trusted: false, b: 500 })
    expect(readMeta('scalar', row(500)).c).toBe(Number.POSITIVE_INFINITY)
    expect(readMeta('map', row(500, { u: 500, c: 500, b: 100, r: { a: 500 } }))).toMatchObject({ trusted: true, b: 100, r: { a: 500 } })
  })

  it('MAP 只给变了的条目盖新时刻;新行只记基线', () => {
    const a = { at: '2026-01-01T00:00:00.000Z' }
    const b = { at: '2026-01-02T00:00:00.000Z' }
    const fresh = nextMeta('map', readMeta('map', undefined), undefined, { value: { a }, at: NOW }, NOW)
    expect(fresh).toMatchObject({ b: NOW, c: NOW, r: {} })
    const cloud = { value: { a }, at: 1 }
    const merged = { value: { a, b }, at: NOW + 5 }
    const after = nextMeta('map', fresh, cloud, merged, NOW + 5)
    expect(after.r).toEqual({ b: NOW + 5 })
    expect(JSON.parse(serializeMeta('map', after, NOW + 5))).toEqual({ u: NOW + 5, c: NOW + 5, b: NOW, r: { b: NOW + 5 } })
  })

  it('挑增量:交上来且相同的不回,云端更新的回,没交的按游标', () => {
    const meta = { trusted: true, b: NOW - 10_000_000, c: NOW, r: { new: NOW, mine: NOW } }
    const merged = { value: { old: { at: 'o' }, new: { at: 'n' }, mine: { at: 'm' }, lost: { at: 'cloud' } }, at: NOW }
    const client = { value: { mine: { at: 'm' }, lost: { at: 'stale' } }, at: 1 }
    expect(selectDelta('map', merged, client, meta, NOW - 1000).value).toEqual({ new: { at: 'n' }, lost: { at: 'cloud' } })
    // since 为 null:没交的全回
    expect(Object.keys(selectDelta('map', merged, client, meta, null).value).sort()).toEqual(['lost', 'new', 'old'])
    // 回看窗口:游标比改动时刻晚一点点也照回
    expect(selectDelta('map', merged, undefined, meta, NOW + SYNC_CURSOR_OVERLAP_MS - 1).value).toHaveProperty('new')
    expect(selectDelta('map', merged, undefined, meta, NOW + SYNC_CURSOR_OVERLAP_MS)).toBe(null)
  })

  it('SCALAR:交上来的连 at 一起比;没交的看整值时刻', () => {
    const merged = { value: { theme: 'dark' }, at: 50 }
    const meta = { trusted: true, c: NOW, b: NOW, r: {} }
    expect(selectDelta('scalar', merged, { value: { theme: 'dark' }, at: 50 }, meta, null)).toBe(null)
    expect(selectDelta('scalar', merged, { value: { theme: 'dark' }, at: 40 }, meta, null)).toBe(merged)
    expect(selectDelta('scalar', merged, undefined, meta, NOW + SYNC_CURSOR_OVERLAP_MS)).toBe(null)
    expect(selectDelta('scalar', merged, undefined, meta, NOW)).toBe(merged)
  })

  it('集合键只比值(at 是服务端时刻)', () => {
    const merged = { value: [{ id: 1 }], at: NOW }
    expect(selectDelta('collection', merged, { value: [{ id: 1 }], at: 3 }, { c: 0 }, NOW)).toBe(null)
  })
})

// ── 接口 ──────────────────────────────────────────────

const ORIGIN = 'https://hexa.gavin.pub'
let db
let env
let clock

function call(path, { method = 'GET', body, headers = {} } = {}) {
  const init = { method, headers: { ...headers } }
  if (body !== undefined) {
    init.body = JSON.stringify(body)
    init.headers['Content-Type'] = 'application/json'
  }
  return onRequest({ request: new Request(`${ORIGIN}${path}`, init), env })
}
const NATIVE = { 'X-Client': 'native' }
async function register(email = 'reader@example.com') {
  const res = await call('/api/auth/register', { method: 'POST', body: { email, password: 'correct-horse', password2: 'correct-horse' }, headers: NATIVE })
  return (await res.json()).token
}
async function sync(token, body) {
  const res = await call('/api/sync', { method: 'POST', body, headers: { Authorization: `Bearer ${token}`, ...NATIVE } })
  expect(res.status).toBe(200)
  return res.json()
}
const tick = (ms) => { clock += ms; vi.setSystemTime(clock) }
const h = (at, extra = {}) => ({ book: 'lunyu', ch: 1, text: '学而', at: new Date(at).toISOString(), ...extra })

beforeEach(() => {
  clock = NOW
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(clock)
  db = createTestD1()
  env = { DB: db }
})
afterEach(() => { vi.useRealTimers() })

describe('/sync 增量回传', () => {
  it('老客户端(不带 since):回包形状不变,每个键都在、整表', async () => {
    const token = await register()
    await sync(token, { since: null, data: { highlights: { value: { a: h(1) }, at: 1 } } })
    const res = await sync(token, { data: { settings: { value: { theme: 'dark' }, at: 5 } } })
    expect(Object.keys(res).sort()).toEqual(['data', 'ok'])
    expect(Object.keys(res.data).length).toBe(16)
    expect(res.data.highlights.value).toEqual({ a: h(1) })
    expect(res.data.bookmarks).toEqual({ value: {}, at: 0 })
  })

  it('两台设备:改 → 另一端只拿到改的那条;删(墓碑)→ 另一端拿到墓碑', async () => {
    const token = await register()
    // 设备 A 首次:三条
    let a = await sync(token, { since: null, data: { highlights: { value: { x: h(1), y: h(2), z: h(3) }, at: 1 } } })
    expect(a.delta).toBe(true)
    expect(a.data.highlights).toBeUndefined()           // 全是自己交的,原样相同,不回
    expect(a.keys).toContain('reviews')
    // 设备 B 登录(无游标):整表
    tick(10 * 60_000)
    let b = await sync(token, { since: null, data: {} })
    expect(Object.keys(b.data.highlights.value).sort()).toEqual(['x', 'y', 'z'])
    const bCursor = b.cursor
    // 游标落在条目改动时刻的回看窗口内:自己交的会回一次(重叠窗口,幂等);拿到新游标后就不再回
    tick(10 * 60_000)
    a = await sync(token, { since: a.cursor, data: {} })
    expect(Object.keys(a.data.highlights.value).sort()).toEqual(['x', 'y', 'z'])
    tick(10 * 60_000)
    a = await sync(token, { since: a.cursor, data: {} })
    expect(a.data).toEqual({})
    // 隔一阵,A 改 y、删 z
    tick(10 * 60_000)
    a = await sync(token, { since: a.cursor, data: { highlights: { value: { y: h(clock, { note: '改' }), z: { deleted: true, at: new Date(clock).toISOString() } }, at: 2 } } })
    expect(a.data.highlights).toBeUndefined()
    // B 带游标拉:只拿到 y、z
    tick(10 * 60_000)
    b = await sync(token, { since: bCursor, data: {} })
    expect(Object.keys(b.data.highlights.value).sort()).toEqual(['y', 'z'])
    expect(b.data.highlights.value.z.deleted).toBe(true)
    expect(b.data.settings).toBeUndefined()
    // 再拉一次:什么都不回
    tick(10 * 60_000)
    b = await sync(token, { since: b.cursor, data: {} })
    expect(b.data).toEqual({})
  })

  it('drillRecs(背诵 / 自测记录):两台设备各记各的条,另一端按游标只拿到新改的那条', async () => {
    const token = await register()
    const rec = (sec, known = true) => ({ n: known ? 1 : 0, ...(known ? { last: sec } : { again: sec }), at: new Date(sec * 1000).toISOString() })
    const g = 'lunyu|recite|学而篇#'
    let a = await sync(token, { since: null, data: { drillRecs: { value: { [`${g}1.1`]: rec(clock / 1000), [`${g}1.2`]: rec(clock / 1000) }, at: 1 } } })
    expect(a.keys).toContain('drillRecs')
    expect(a.data.drillRecs).toBeUndefined()
    tick(10 * 60_000)
    let b = await sync(token, { since: null, data: {} })
    expect(Object.keys(b.data.drillRecs.value).sort()).toEqual([`${g}1.1`, `${g}1.2`])
    tick(10 * 60_000)
    b = await sync(token, { since: b.cursor, data: {} })
    tick(10 * 60_000)
    b = await sync(token, { since: b.cursor, data: {} })
    expect(b.data).toEqual({})
    // A 在 1.2 上点了「再来」(更晚)→ B 带游标只拿到这一条
    tick(10 * 60_000)
    const again = rec(clock / 1000, false)
    a = await sync(token, { since: a.cursor, data: { drillRecs: { value: { [`${g}1.2`]: again }, at: 2 } } })
    tick(10 * 60_000)
    b = await sync(token, { since: b.cursor, data: {} })
    expect(b.data.drillRecs.value).toEqual({ [`${g}1.2`]: again })
  })

  it('交上来的旧条目被云端更新的盖过 → 回云端那条', async () => {
    const token = await register()
    let r = await sync(token, { since: null, data: { finished: { value: { 'ru:lunyu': { at: '2026-11-05T00:00:00.000Z' } }, at: 1 } } })
    tick(10 * 60_000)
    r = await sync(token, { since: r.cursor, data: { finished: { value: { 'ru:lunyu': { deleted: true, at: '2026-11-01T00:00:00.000Z' } }, at: 2 } } })
    expect(r.data.finished.value).toEqual({ 'ru:lunyu': { at: '2026-11-05T00:00:00.000Z' } })
  })

  it('SCALAR 有变才回;网页那样整包上交且一致时什么都不回', async () => {
    const token = await register()
    const snap = { settings: { value: { theme: 'dark' }, at: 100 }, readPos: { value: { lunyu: { ch: 1, seg: 2 } }, at: 100 }, divinations: { value: [{ id: 'd1', createdAt: '2026-01-01T00:00:00Z' }], at: 100 } }
    let r = await sync(token, { since: null, data: snap })
    expect(r.data).toEqual({})
    tick(10 * 60_000)
    r = await sync(token, { since: null, data: snap })
    expect(r.data).toEqual({})
    // 另一台把 settings 改了
    tick(1000)
    await sync(token, { data: { settings: { value: { theme: 'light' }, at: 200 } } })
    tick(1000)
    r = await sync(token, { since: null, data: snap })
    expect(r.data).toEqual({ settings: { value: { theme: 'light' }, at: 200 } })
  })

  it('老客户端写的改动,新客户端按游标照样拿到', async () => {
    const tokenNew = await register()
    let r = await sync(tokenNew, { since: null, data: {} })
    tick(10 * 60_000)
    await sync(tokenNew, { data: { readDays: { value: { 'k|1': { sec: 5, at: 'a' } }, at: 1 }, reading: { value: { slug: 'x' }, at: 300 } } })
    tick(10 * 60_000)
    r = await sync(tokenNew, { since: r.cursor, data: {} })
    expect(r.data.readDays.value).toEqual({ 'k|1': { sec: 5, at: 'a' } })
    expect(r.data.reading).toEqual({ value: { slug: 'x' }, at: 300 })
  })

  it('回滚护栏:旧代码绕过 sync_meta 改了行 → 该键整表重发,随后自愈', async () => {
    const token = await register()
    let r = await sync(token, { since: null, data: { highlights: { value: { x: h(1) }, at: 1 }, settings: { value: { s: 1 }, at: 10 } } })
    const cursor = r.cursor
    tick(10 * 60_000)
    // 模拟旧代码写:只改 value、updated_at
    db.sqlite.prepare("UPDATE user_data SET value = ?, updated_at = ? WHERE key = 'highlights'").run(JSON.stringify({ x: h(1), w: h(9) }), clock)
    db.sqlite.prepare("UPDATE user_data SET value = ?, updated_at = ? WHERE key = 'settings'").run(JSON.stringify({ s: 2 }), 20)
    tick(10 * 60_000)
    r = await sync(token, { since: cursor, data: {} })
    expect(Object.keys(r.data.highlights.value).sort()).toEqual(['w', 'x'])
    expect(r.data.settings).toEqual({ value: { s: 2 }, at: 20 })
    tick(10 * 60_000)
    r = await sync(token, { since: r.cursor, data: {} })
    expect(r.data).toEqual({})
  })

  it('迁移前就有的行(sync_meta 为 NULL):新客户端整表一次,之后增量', async () => {
    const token = await register()
    await sync(token, { data: { bookmarks: { value: { '1': { at: 'x' } }, at: 1 }, notes: { value: 'n', at: 7 } } })
    db.sqlite.prepare('UPDATE user_data SET sync_meta = NULL').run()
    tick(10 * 60_000)
    let r = await sync(token, { since: null, data: {} })
    expect(r.data.bookmarks.value).toEqual({ '1': { at: 'x' } })
    expect(r.data.notes).toEqual({ value: 'n', at: 7 })
    tick(10 * 60_000)
    r = await sync(token, { since: r.cursor, data: {} })
    expect(r.data).toEqual({})
  })

  it('远端还没迁移(没有 sync_meta 列):新客户端拿到老形状的整表回包,照常写入', async () => {
    db = createTestD1(readRepoFile('schema.sql').replace(/\n\s*sync_meta TEXT,[^\n]*/, ''))
    env = { DB: db }
    const token = await register()
    const r = await sync(token, { since: null, data: { highlights: { value: { x: h(1) }, at: 1 } } })
    expect(r.delta).toBeUndefined()
    expect(r.data.highlights.value).toEqual({ x: h(1) })
    expect(Object.keys(r.data).length).toBe(16)
  })

  it('迁移 0009 在线上现有结构上能跑、旧行不丢', async () => {
    db = createTestD1(readRepoFile('schema.sql').replace(/\n\s*sync_meta TEXT,[^\n]*/, ''))
    db.sqlite.prepare("INSERT INTO users (id, display_name, avatar_seed) VALUES ('u1', 'x', 'g:1')").run()
    db.sqlite.prepare("INSERT INTO user_data (user_id, key, value, updated_at) VALUES ('u1', 'notes', '\"n\"', 5)").run()
    db.sqlite.exec(readRepoFile('migrations/0009-sync-meta.sql'))
    expect(db.sqlite.prepare("SELECT value, sync_meta FROM user_data WHERE user_id = 'u1'").get()).toEqual({ value: '"n"', sync_meta: null })
    const cols = db.sqlite.prepare('PRAGMA table_info(user_data)').all().map((c) => c.name)
    const fresh = createTestD1().sqlite.prepare('PRAGMA table_info(user_data)').all().map((c) => c.name)
    expect(cols).toEqual(fresh)
  })
})
