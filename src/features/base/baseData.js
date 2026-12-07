// 组包回流(概念卡 / 典故 / 入门十课)的运行时装载。构建期 scripts/build-base-assets.mjs 出
//   public/content/base/index.json 与带哈希的分片(格式见那个脚本的头注;docs/desk-reading-spec.md §7)。
// 照详注(reader/xiangzhu.js)的办法:不进 bundle,用到才取、内存缓存,**一律软失败**——
// 网络错、404、SPA 回退成 HTML(JSON 解析失败)都当「没有」,绝不挡页面、不报错。
// 阅读页打开一章只取轻的(index + 本组目录 + 本书典故用处),点开卡才取那一片全文。
import { useEffect, useState, useSyncExternalStore } from 'react'
import { chunkOf, dianguEntryShown } from './baseSites.js'

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
const DIR = '/content/base/'
// index.json 文件名固定、分片带哈希。PWA 对 /content/ 是 StaleWhileRevalidate:发版后新包若先拿到缓存里上一版的 index,
// 会去取服务器上已经没有的旧分片。所以取 index 时带上本次构建号——新包的地址缓存里没有,必走网络,index 与分片同一次构建配对。
const BUILD = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : ''
const urlOf = (file) => `${BASE}${DIR}${file}${file === 'index.json' && BUILD ? `?b=${encodeURIComponent(BUILD)}` : ''}`
const getJson = (file) =>
  fetch(urlOf(file)).then((r) => (r.ok ? r.json() : null)).catch(() => null)

const promises = new Map()   // 文件名 → Promise
const data = new Map()       // 文件名 → 已到手的内容(或 null)
let version = 0
const listeners = new Set()
const bump = () => { version += 1; listeners.forEach((f) => f()) }

function load(file) {
  if (!file) return Promise.resolve(null)
  if (!promises.has(file)) {
    promises.set(file, getJson(file).then((d) => {
      const v = d && typeof d === 'object' && !Array.isArray(d) ? d : null
      data.set(file, v)
      bump()
      return v
    }))
  }
  return promises.get(file)
}
const peek = (file) => data.get(file)

export const loadIndex = () => load('index.json')
export const peekIndex = () => peek('index.json')

/** 组包数据有变(新分片到手)就重渲染。 */
export function useBaseVersion() {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, () => version, () => 0)
}

// ── 目录(名字 / 别称 → id)
const namesCache = new Map()   // 组 → { list, byWord: Map }
function namesOf(g) {
  const idx = peekIndex()
  const file = idx?.groups?.[g]?.names
  if (!file) return null
  const d = peek(file)
  if (!d) return null
  if (!namesCache.has(g)) {
    const byWord = new Map()
    const list = (d.cards || []).map(([id, name, aliases, tier, brief]) => ({ id, name, aliases: aliases || [], tier, brief }))
    for (const c of list) for (const w of [c.name, ...c.aliases]) if (w && !byWord.has(w)) byWord.set(w, c)
    namesCache.set(g, { list, byWord })
  }
  return namesCache.get(g)
}

/** 某组的概念目录 [{id,name,aliases,tier,brief}];没到手返回 null。 */
export function peekNames(g) { return namesOf(g)?.list || null }
export async function loadNames(g) {
  const idx = await loadIndex()
  const file = idx?.groups?.[g]?.names
  if (!file) return null
  await load(file)
  return peekNames(g)
}

/** 一本书的组包信息:{ g, t, c?, a?, u?, d? } 或 null。 */
export const bookInfo = (corpus, slug) => peekIndex()?.books?.[`${corpus}/${slug}`] || null

/** 打开一章时调:取 index → 本书所在组的目录(有概念才取)+ 本书典故轻索引(有才取)。 */
export async function prefetchBook(corpus, slug) {
  const idx = await loadIndex()
  const b = idx?.books?.[`${corpus}/${slug}`]
  if (!b) return
  const G = idx.groups?.[b.g]
  await Promise.all([b.c && G?.names ? load(G.names) : null, b.u ? load(b.u) : null])
}

/** 阅读页里一个注释词:是本书所在组的概念卡吗?返回 { g, id, name } 或 null(同步,只看已到手的)。 */
export function conceptFor(corpus, slug, term) {
  const b = bookInfo(corpus, slug)
  if (!b?.c || !term) return null
  const hit = namesOf(b.g)?.byWord.get(term)
  return hit ? { g: b.g, id: hit.id, name: hit.name } : null
}

/**
 * 这一处(章、段、词区间)是典故的用处吗?text = 段原文,[start,end) = 注释词在段里的区间。
 * 用处的 k 在段里的位置与注释词重叠即算。返回 [{ g, id, name, from }](一般一条)。
 */
export function allusionsAt(corpus, slug, ch, seg, text, start, end) {
  const b = bookInfo(corpus, slug)
  if (!b?.u || ch == null || seg == null) return []
  const u = peek(b.u)
  const list = u?.at?.[String(ch)]?.[String(seg)]
  if (!list?.length) return []
  const meta = new Map((u.list || []).map(([id, name, from]) => [id, { name, from }]))
  const out = []
  for (const [k, id] of list) {
    if (out.some((x) => x.id === id)) continue
    let hit = false
    if (typeof text === 'string' && k) {
      for (let at = text.indexOf(k); at !== -1 && !hit; at = text.indexOf(k, at + 1)) hit = at < end && start < at + k.length
    }
    if (hit) out.push({ g: b.g, id, ...meta.get(id) })
  }
  return out
}

/** 一本书的章首前置条 { b, g, ch:{章号:[概念 id…]} } 或 null(§7.2;有概念组的书才有)。 */
export async function loadNeeds(corpus, slug) {
  const idx = await loadIndex()
  const b = idx?.books?.[`${corpus}/${slug}`]
  if (!b?.nd) return null
  const G = idx.groups?.[b.g]
  const [d] = await Promise.all([load(b.nd), G?.names ? load(G.names) : null])
  return d
}
/** 同步:某章的前置条 [{ id, name, brief }](分片与目录都到手才有;否则 null)。 */
export function peekNeeds(corpus, slug, ch) {
  const b = bookInfo(corpus, slug)
  if (!b?.nd) return null
  const d = peek(b.nd)
  const ids = d?.ch?.[String(ch)]
  if (!ids?.length) return null
  const names = namesOf(b.g)
  if (!names) return null
  const byId = new Map(names.list.map((c) => [c.id, c]))
  const out = ids.map((id) => byId.get(id)).filter(Boolean).map((c) => ({ id: c.id, name: c.name, brief: c.brief }))
  return out.length ? { g: b.g, list: out } : null
}

/** 一本书的典故轻索引(典故页用):{ b, g, at, list } 或 null。 */
export async function loadUses(corpus, slug) {
  const idx = await loadIndex()
  const b = idx?.books?.[`${corpus}/${slug}`]
  return b?.u ? load(b.u) : null
}

// ── 卡全文(按 chunkOf 取片)
async function loadItem(g, id, tag) {
  const idx = await loadIndex()
  const files = idx?.groups?.[g]?.[tag]
  if (!files?.length) return null
  const d = await load(files[chunkOf(id, files.length)])
  return (tag === 'c' ? d?.cards : d?.items)?.[id] || null
}
export const loadConcept = (g, id) => loadItem(g, id, 'c')
export const loadAllusion = (g, id) => loadItem(g, id, 'a')
/** 同步取已到手的卡(回看不闪)。 */
export function peekItem(g, id, kind) {
  const tag = kind === 'allusion' ? 'a' : 'c'
  const files = peekIndex()?.groups?.[g]?.[tag]
  if (!files?.length) return undefined
  const d = peek(files[chunkOf(id, files.length)])
  if (d === undefined) return undefined
  return (tag === 'c' ? d?.cards : d?.items)?.[id] || null
}

/** 一组的带读十课 { g, path, title, lessons };没有返回 null。 */
export async function loadCourse(g) {
  const idx = await loadIndex()
  const file = idx?.groups?.[g]?.k
  return file ? load(file) : null
}

/** 钩子:取一样东西(loader 返回 Promise),返回 { data, done }。key 变了重取。 */
export function useBaseLoad(key, loader) {
  const [st, setSt] = useState({ key: null, data: null, done: false })
  useEffect(() => {
    if (!key) return
    let alive = true
    loader().then((d) => { if (alive) setSt({ key, data: d, done: true }) }, () => { if (alive) setSt({ key, data: null, done: true }) })
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return st.key === key ? st : { key, data: null, done: false }
}

/** 书目录页 / 组首页的入口:{ cards?:{href, n, title}, diangu?:{href, n} }(index 没到手时为空对象)。 */
export function useBaseBook(corpus, slug) {
  return baseBookEntries(useBaseLoad('index', loadIndex).data, corpus, slug)
}

/** useBaseBook 的纯函数部分(单测用):idx = base/index.json。 */
export function baseBookEntries(idx, corpus, slug) {
  const out = {}
  const b = idx?.books?.[`${corpus}/${slug}`]
  if (b?.c) {
    const G = idx.groups?.[b.g]
    if (G?.path && G.n) out.cards = { href: G.path, n: G.n, title: G.title }
  }
  // 典故太少的书不给入口(DIANGU_ENTRY_MIN;页面仍可直达)
  if (b?.d && b.a && dianguEntryShown(b.a)) out.diangu = { href: b.d, n: b.a }
  return out
}

/** 组首页的入口:该站的概念组 { href, n, title } 或 null。 */
export function useBaseSite(group) {
  const idx = useBaseLoad('index', loadIndex).data
  const G = idx?.groups?.[group]
  return G?.path && G.n ? { href: G.path, n: G.n, title: G.title } : null
}
