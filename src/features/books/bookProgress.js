// 观书的阅读足迹(网页端,本机)。
//
// 记什么:每本书「上次读到哪一章、那一章滚到几成」,以及「读完了哪几章」(滚到章末算读完)。
// 键 guanxiang.v1.booksRead —— **不在 DATA_KEYS**:不随导出、不进云同步(私房足迹,设计稿 §4.1 的取舍:丢了无所谓)。
//
// 另读两样书桌 App 同步来的数据,让网页上也看得出在书桌上读过:
//   · readDays 里 corpus = 'deskbook'、slug = 'g-<slug>' 的键(书桌给观书书包记的时长,第 0 章 = 全书总览)
//   · finished['deskbook:g-<slug>'](书桌上点过「学完这本书」)
// 只读不写——网页这边读书不往 readDays 里记观书(研读统计与匿名埋点都不该看见私房书)。

import { getReadDays } from '../yijing/storage.js'

const KEY = 'guanxiang.v1.booksRead'
const FINISHED_KEY = 'guanxiang.v1.finished'
const MAX_BOOKS = 400

function readAll() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch { return {} }
}

function writeAll(all) {
  try {
    const slugs = Object.keys(all)
    if (slugs.length > MAX_BOOKS) {
      slugs.sort((a, b) => (all[a].at || 0) - (all[b].at || 0))
      for (const s of slugs.slice(0, slugs.length - MAX_BOOKS)) delete all[s]
    }
    localStorage.setItem(KEY, JSON.stringify(all))
    if (typeof window !== 'undefined' && typeof window.CustomEvent === 'function') window.dispatchEvent(new window.CustomEvent('gx:books-read'))
  } catch { /* 隐私模式 / 配额满:足迹不记,不影响阅读 */ }
}

/** 一本书的足迹:{ ch, pct, at, done: { [章号]: 时间 }, pos: { [章号]: 0–1 } };没读过返回 null。 */
export function getBookRead(slug) {
  const e = readAll()[slug]
  return e && typeof e === 'object' ? e : null
}

export function getAllBooksRead() { return readAll() }

/** 打开了某一章(0 = 全书总览):记成「上次读到」。 */
export function markOpened(slug, ch, now = Date.now()) {
  const all = readAll()
  const e = all[slug] && typeof all[slug] === 'object' ? all[slug] : {}
  all[slug] = { ...e, ch: Number(ch), at: now }
  writeAll(all)
}

/** 记这一章滚到几成(0–1);到了 0.92 记一次读完。 */
export function markScroll(slug, ch, pct, now = Date.now()) {
  const all = readAll()
  const e = all[slug] && typeof all[slug] === 'object' ? { ...all[slug] } : {}
  const n = String(Number(ch))
  const p = Math.max(0, Math.min(1, Math.round(pct * 100) / 100))
  e.pos = { ...(e.pos || {}), [n]: p }
  if (p >= DONE_AT && !(e.done && e.done[n])) e.done = { ...(e.done || {}), [n]: now }
  e.ch = Number(ch)
  e.at = now
  all[slug] = e
  writeAll(all)
}

export const DONE_AT = 0.92

/** 书桌同步来的:这本书在书桌上读过的章(有时长的章号集合)与学完与否。纯函数便于单测。 */
export function deskSignalsFrom(readDays, finished, slug) {
  const want = `|deskbook|g-${slug}|`
  const chs = new Set()
  for (const [k, v] of Object.entries(readDays || {})) {
    const i = k.indexOf(want)
    if (i < 0 || !(Number(v?.sec) > 0)) continue
    const rest = k.slice(i + want.length)
    const ch = Number(rest.split('|')[0])
    if (Number.isInteger(ch)) chs.add(ch)
  }
  const f = finished && finished[`deskbook:g-${slug}`]
  return { chapters: chs, finished: !!(f && !f.deleted) }
}

function readFinished() {
  try {
    const v = JSON.parse(localStorage.getItem(FINISHED_KEY) || '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch { return {} }
}

export function deskSignals(slug) {
  return deskSignalsFrom(getReadDays(), readFinished(), slug)
}

/**
 * 一本书的读况(给书架卡、书主页用):
 *   last —— 上次读到的章号(0 = 总览;null = 没读过)
 *   doneSet —— 网页上读到章末的章
 *   touchedSet —— 读过一些的章(网页上滚过的 ∪ 书桌上有时长的;书桌那边「学过」的门槛按章长算,网页不重算,只标「读过一些」)
 *   doneCount —— 读完的章里落在 1…chapters 的章数
 *   finished —— 学完(书桌上标过,或网页上每章都读到了章末)
 */
export function summarize(entry, desk, chapterNos) {
  const doneSet = new Set(Object.keys(entry?.done || {}).map(Number))
  const touchedSet = new Set([...doneSet, ...(desk?.chapters || [])])
  for (const [k, p] of Object.entries(entry?.pos || {})) if (p > 0.05) touchedSet.add(Number(k))
  const doneCount = chapterNos.filter((n) => doneSet.has(n)).length
  return {
    last: entry && Number.isInteger(entry.ch) ? entry.ch : null,
    at: entry?.at || 0,
    doneSet,
    touchedSet,
    doneCount,
    finished: !!desk?.finished || (chapterNos.length > 0 && doneCount === chapterNos.length),
  }
}

export function bookStatus(book) {
  const nos = (book.chapters || []).map((c) => Number(c.no))
  return summarize(getBookRead(book.slug), deskSignals(book.slug), nos)
}

/** 「第3章 · 标题」/「全书总览」 */
export function chapterLabel(book, ch) {
  if (ch === 0) return '全书总览'
  const c = (book.chapters || []).find((x) => Number(x.no) === Number(ch))
  return `第${ch}章${c ? ' · ' + c.title : ''}`
}
