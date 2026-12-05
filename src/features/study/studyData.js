// 读法页(书桌读法包回流,docs/desk-reading-spec.md §7.1)的运行时装载。构建期 scripts/build-study-assets.mjs 出
//   public/content/study/index.json 与每本一份带哈希的分片。照组包(base/baseData.js)的办法:不进 bundle、用到才取、
// 内存缓存,**一律软失败**——网络错、404、SPA 回退成 HTML 都当「没有」,入口行不出、页面说一句取不到,绝不报错。
import { useEffect, useState } from 'react'

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
const DIR = '/content/study/'
// index 带构建号,理由同 base/baseData.js:新包不吃 PWA 缓存里上一版的 index(它指着已不在服务器上的旧分片)
const BUILD = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : ''
const promises = new Map()
function load(file) {
  if (!file) return Promise.resolve(null)
  if (!promises.has(file)) {
    promises.set(file, fetch(`${BASE}${DIR}${file}${file === 'index.json' && BUILD ? `?b=${encodeURIComponent(BUILD)}` : ''}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d && typeof d === 'object' && !Array.isArray(d) ? d : null))
      .catch(() => null))
  }
  return promises.get(file)
}

export const loadStudyIndex = () => load('index.json')
/** 取 study/ 下一个带哈希的分片(阅读页读法层用,readLayer.js)。 */
export const loadStudyFile = (file) => load(file)

/** 按页路径(/ru/lunyu/dufa)取这本书的读法分片;没有返回 null。 */
export async function loadStudyByPath(pathname) {
  const idx = await loadStudyIndex()
  const hit = Object.values(idx?.books || {}).find((b) => b.p === pathname)
  return hit ? load(hit.f) : null
}

function useLoad(key, loader) {
  const [st, setSt] = useState({ key: null, data: null, done: false })
  useEffect(() => {
    if (!key) return
    let alive = true
    loader().then((d) => { if (alive) setSt({ key, data: d, done: true }) }, () => { if (alive) setSt({ key, data: null, done: true }) })
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return st.key === key ? st : { key, data: null, done: false }
}

/** 页面用:{ data, done }。 */
export const useStudyPage = (pathname) => useLoad(`page:${pathname}`, () => loadStudyByPath(pathname))

/** 书目录页 / 单页长经 / 易经首页的入口:站内一本书(corpus/slug)→ { href, t, forgery } 或 null。 */
export function useStudyFor(corpus, slug) {
  const idx = useLoad('index', loadStudyIndex).data
  const id = idx?.site?.[`${corpus}/${slug}`]
  const b = id && idx.books?.[id]
  return b ? { href: b.p, t: b.t, forgery: b.k === 'forgery' } : null
}
