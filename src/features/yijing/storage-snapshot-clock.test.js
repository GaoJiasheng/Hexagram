import { it, expect, afterEach, vi } from 'vitest'

// 回归(2026-12-07):getSettings() 迁移旧字号档位时会 set('settings'),把 syncMeta.settings 盖成「此刻」。
// 这一步若排在收快照之后,时钟只要在两次调用之间走过一毫秒,两份快照的 settings.at 就对不上——
// syncNow 的「快照时间未变」复核必不过、整轮同步作废(重负载下 sync.test 偶发失败即此)。
afterEach(() => { vi.restoreAllMocks() })

it('时钟在两次 getSyncSnapshot 之间走动,settings 的 at 仍一致(迁移先于收快照)', async () => {
  const m = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) },
    configurable: true,
  })
  let t = 1_700_000_000_000
  vi.spyOn(Date, 'now').mockImplementation(() => (t += 7))
  const { getSyncSnapshot } = await import('./storage.js')
  localStorage.setItem('guanxiang.v1.settings', JSON.stringify({ theme: 'light' }))   // 无 fontScaleTier:会触发迁移
  const a = getSyncSnapshot()
  const b = getSyncSnapshot()
  expect(a.settings.at).toBeGreaterThan(0)
  expect(b.settings.at).toBe(a.settings.at)
})
