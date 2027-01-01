import { apiFetch } from './apiClient.js'
import {
  DATA_KEYS,
  applySyncDelta,
  applySyncSnapshot,
  getSyncSnapshot,
} from '../yijing/storage.js'

const SYNC_DEBOUNCE_MS = 60_000
// 回到前台:离上一轮超过这么久才再取一次(书桌、别的设备上读的,切回来就看得到)
const RESUME_GAP_MS = 30_000

let listening = false
let debounceTimer = null
let lifecycleGeneration = 0
let requestSerial = 0
let lastRunAt = 0

function sameSnapshotTimes(left, right) {
  return DATA_KEYS.every((key) => left[key]?.at === right[key]?.at)
}

export async function syncNow() {
  const generation = lifecycleGeneration
  const serial = ++requestSerial
  lastRunAt = Date.now()
  const snapshot = getSyncSnapshot()

  try {
    const response = await apiFetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // since: null —— 网页每轮交的是整份快照,服务端据此只回「与这份不同」的部分(docs/sync-delta.md),
      // 不需要记游标;老服务端不认 since、照旧整表回传(回包没有 delta 标记)
      body: JSON.stringify({ data: snapshot, since: null }),
    })
    if (response.status === 401) return false
    if (!response.ok) return false
    const payload = await response.json().catch(() => null)
    if (!payload?.ok || !payload.data) return false

    // A logout/account switch, a newer sync request, or a local edit made
    // while this request was in flight makes this response stale. Skipping
    // the local apply preserves that edit; its data-changed debounce will
    // naturally send a fresh snapshot.
    if (generation !== lifecycleGeneration || serial !== requestSerial) return false
    if (!sameSnapshotTimes(snapshot, getSyncSnapshot())) return false
    const syncedAt = Date.now()
    const applied = payload.delta === true
      ? applySyncDelta(payload.data, syncedAt)
      : applySyncSnapshot(payload.data, syncedAt)
    if (applied && typeof window !== 'undefined' && typeof window.CustomEvent === 'function') {
      window.dispatchEvent(new window.CustomEvent('gx:sync-complete', { detail: { at: syncedAt } }))
    }
    return applied
  } catch {
    return false
  }
}

function onDataChanged() {
  if (debounceTimer !== null) window.clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null
    void syncNow()
  }, SYNC_DEBOUNCE_MS)
}

// 退到后台:有没推的马上推(App 被系统收走以后,那一分钟的延时就等不到了)。推到下一拍:阅读时钟也在这个事件里结最后一笔
function onVisibility() {
  if (document.visibilityState === 'hidden') {
    window.setTimeout(() => {
      if (!listening || debounceTimer === null) return
      window.clearTimeout(debounceTimer)
      debounceTimer = null
      void syncNow()
    }, 0)
  } else if (Date.now() - lastRunAt > RESUME_GAP_MS) void syncNow()
}

export function startSyncLoop() {
  if (listening || typeof window === 'undefined') return
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('gx:data-changed', onDataChanged)
  listening = true
}

export function stopSyncLoop() {
  lifecycleGeneration += 1
  requestSerial += 1
  if (typeof window !== 'undefined') {
    if (listening) window.removeEventListener('gx:data-changed', onDataChanged)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    if (debounceTimer !== null) window.clearTimeout(debounceTimer)
  }
  listening = false
  debounceTimer = null
}
