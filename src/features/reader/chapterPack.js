// 白话与详注的小包怎么取(构建端 scripts/lib/pack-chapters.mjs):清单给出「这一章在哪一包」,一包里是相邻几章。
// 清单文件名固定、包名带哈希。/content/ 在 PWA 里先给缓存再后台更新,所以取清单带上本次构建号,新包的地址缓存里没有,必走网络;
// 页面一直开着、期间站上发了新版,旧包会取不到——这时重取一次清单再试。
const BASE = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '')
const BUILD = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : ''
export const urlFor = (p) => `${BASE}${p.startsWith('/') ? p : `/${p}`}`

/** 取一份 JSON;网络错、404、SPA 回退成 HTML 一律 null。 */
export const getJson = (p, init) => fetch(urlFor(p), init).then((r) => (r.ok ? r.json() : null)).catch(() => null)

/** 带「可重取」的清单:get() 取一次记住;renew(旧值) 越过缓存重取(同一份旧值只重取一次)。 */
export function manifestLoader(path) {
  let cur = null, renewed = null
  return {
    get() { return (cur ??= getJson(`${path}${BUILD ? `?b=${encodeURIComponent(BUILD)}` : ''}`)) },
    renew() { return (renewed ??= getJson(`${path}?t=${Date.now()}`, { cache: 'no-store' }).then((d) => { if (d) cur = Promise.resolve(d); return d })) },
  }
}

const packs = new Map()   // 包的路径 → Promise<{章键: 内容} | null>
function loadPack(path) {
  if (!packs.has(path)) packs.set(path, getJson(path).then((d) => { if (!d) packs.delete(path); return d }))
  return packs.get(path)
}

/** 取一章。find(清单) → 包的路径(没有这一章回 null)。 */
export async function loadChapter(loader, find, ch) {
  const m = await loader.get()
  const path = m && find(m)
  if (!path) return null
  const hit = await loadPack(path)
  if (hit) return hit[String(ch)] ?? null
  const m2 = await loader.renew()
  const p2 = m2 && find(m2)
  return p2 && p2 !== path ? (await loadPack(p2))?.[String(ch)] ?? null : null
}
