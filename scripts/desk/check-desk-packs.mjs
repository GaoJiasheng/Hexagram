#!/usr/bin/env node
// 观象 · 书桌 —— 内容包的闸:清单里每本书的文件都在、id 不重、随 App 带的正好是首发六本;
// 可选 `--baseline <hashes.txt>`(`shasum *.json` 的输出):逐个核那几个文件字节不变(改打包脚本前先记一份,改完对一遍)。
//   node scripts/build-desk-packs.mjs && node scripts/desk/check-desk-packs.mjs [--baseline <hashes.txt>]
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DESK_BOOKS } from './books.mjs'
import { checkStudy, makeBookGetter } from './check-desk-study.mjs'
import { artKeyFor } from './base-art.mjs'
import { checkTables } from './base-tables.mjs'
import { checkTiaohou } from './mingli-extras.mjs'
import { checkDraw } from './svg-art.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const OUT = path.join(ROOT, 'public/desk/v1')
export const FIRST_SIX = ['daodejing', 'lunyu', 'sunzi', 'guiguzi', 'zhuangzi', 'yijing']

// 清单里带 study 的:文件在、字节数对、文件名里的哈希对、内容过读法包的闸(落点对着该书核心包回查)
export function checkStudyEntry(b, dir = OUT, books = makeBookGetter(dir)) {
  const bad = []
  const f = path.join(dir, b.study.file)
  if (!fs.existsSync(f)) return [`${b.id}:缺读法包 ${b.study.file}`]
  const buf = fs.readFileSync(f)
  if (buf.length !== b.study.bytes) bad.push(`${b.id}:读法包字节数 ${buf.length} 与清单 ${b.study.bytes} 不符`)
  const m = /^([a-z0-9-]+)\.study\.([0-9a-f]{10})\.json$/.exec(b.study.file)
  if (!m || m[1] !== b.id) bad.push(`${b.id}:读法包文件名「${b.study.file}」形态不对`)
  else if (crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10) !== m[2]) bad.push(`${b.id}:读法包文件名里的哈希与内容不符`)
  let pack
  try { pack = JSON.parse(buf.toString('utf8')) } catch { return [...bad, `${b.id}:读法包不是合法 JSON`] }
  if (pack.book !== b.id) bad.push(`${b.id}:读法包的 book 是「${pack.book}」`)
  // 读法包里的 base:对着清单里这本书挂的那份组包核(不看 scripts/.cache,发布出去的才算数)
  const bases = (g) => { const bf = b.base?.group === g ? path.join(dir, b.base.file) : null; return bf && fs.existsSync(bf) ? JSON.parse(fs.readFileSync(bf, 'utf8')) : null }
  const core = path.join(dir, b.file)
  if (fs.existsSync(core)) bad.push(...checkStudy(pack, JSON.parse(fs.readFileSync(core, 'utf8')), { books, bases }).errors)
  return bad
}

// 清单里带 base 的:文件在、字节数对、文件名 <组>.base.<哈希>.json 的哈希对、组名对得上、本书在组包 books 里;
// 与本书读法包的 base 键互相对得上(读法包写了 base 清单就得有,反之亦然)
export function checkBaseEntry(b, dir = OUT) {
  const bad = []
  const e = b.base
  if (!e || typeof e.group !== 'string' || typeof e.file !== 'string') return [`${b.id}:base 条目缺 group / file`]
  const f = path.join(dir, e.file)
  if (!fs.existsSync(f)) return [`${b.id}:缺组包 ${e.file}`]
  const buf = fs.readFileSync(f)
  if (buf.length !== e.bytes) bad.push(`${b.id}:组包字节数 ${buf.length} 与清单 ${e.bytes} 不符`)
  const m = /^([a-z][a-z0-9]*)\.base\.([0-9a-f]{10})\.json$/.exec(e.file)
  if (!m || m[1] !== e.group) bad.push(`${b.id}:组包文件名「${e.file}」形态不对(应为 ${e.group}.base.<哈希>.json)`)
  else if (crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10) !== m[2]) bad.push(`${b.id}:组包文件名里的哈希与内容不符`)
  let g = null
  try {
    g = JSON.parse(buf.toString('utf8'))
    if (g.group !== e.group) bad.push(`${b.id}:组包里的 group 是「${g.group}」,清单写「${e.group}」`)
    if (!(g.books || []).includes(b.id)) bad.push(`${b.id}:本书不在组包「${e.group}」的 books 里`)
  } catch { bad.push(`${b.id}:组包不是合法 JSON`) }
  if (e.art !== undefined) bad.push(...checkBaseArt(b.id, e, g, dir))
  // 机算小表(build-base 出的 tables):落点对着刚出的核心包再回查一遍;同一个组包文件只查一次
  if (g?.tables && !tablesChecked.has(e.file)) {
    tablesChecked.add(e.file)
    bad.push(...checkTables(g.tables, { books: makeBookGetter(dir), concepts: g.concepts || {} }).map((x) => `${e.group}:${x}`))
  }
  // 观数调候矩阵(build-base 出的 tiaohou):落点对着发布出去的核心包再回查一遍
  if (g?.tiaohou && !tablesChecked.has(e.file + '#tiaohou')) {
    tablesChecked.add(e.file + '#tiaohou')
    bad.push(...checkTiaohou(g.tiaohou, { books: makeBookGetter(dir) }).map((x) => `${e.group}:${x}`))
  }
  return bad
}
const tablesChecked = new Set()

// 组包条目上的 art(来路页题图):文件在、字节数对、文件名 base-art.<图>.<哈希>.jpg 的哈希对、是 JPEG、图与组对得上(scripts/desk/base-art.mjs 的对应表)
export function checkBaseArt(id, e, pack, dir = OUT) {
  const a = e.art
  if (!a || typeof a.file !== 'string') return [`${id}:base.art 缺 file`]
  const f = path.join(dir, a.file)
  if (!fs.existsSync(f)) return [`${id}:缺来路题图 ${a.file}`]
  const bad = []
  const buf = fs.readFileSync(f)
  if (buf.length !== a.bytes) bad.push(`${id}:来路题图字节数 ${buf.length} 与清单 ${a.bytes} 不符`)
  if (!(buf[0] === 0xff && buf[1] === 0xd8)) bad.push(`${id}:来路题图 ${a.file} 不是 JPEG`)
  const m = /^base-art\.([a-z]+)\.([0-9a-f]{10})\.jpg$/.exec(a.file)
  if (!m) bad.push(`${id}:来路题图文件名「${a.file}」形态不对(应为 base-art.<图>.<哈希>.jpg)`)
  else {
    if (crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10) !== m[2]) bad.push(`${id}:来路题图文件名里的哈希与内容不符`)
    const want = artKeyFor(e.group, pack)
    if (want !== m[1]) bad.push(`${id}:组「${e.group}」该用的题图是「${want ?? '无'}」,清单挂的是「${m[1]}」`)
  }
  return bad
}

// 读法包里的 base 键与清单的 base 条目互相对得上
function checkBaseLink(b, dir) {
  if (!b.study) return b.base ? [`${b.id}:清单有 base 却没有读法包(study)`] : []
  const f = path.join(dir, b.study.file)
  if (!fs.existsSync(f)) return []     // 缺文件另有一条报
  let g
  try { g = JSON.parse(fs.readFileSync(f, 'utf8')).base } catch { return [] }
  if (g == null && b.base) return [`${b.id}:清单有 base,读法包里没有 base 键`]
  if (g != null && !b.base) return [`${b.id}:读法包写了 base「${g}」,清单里没有 base 条目`]
  if (g != null && g !== b.base.group) return [`${b.id}:读法包的 base「${g}」与清单的组「${b.base.group}」不一致`]
  return []
}

// 白话的图:每张要么有 fig(图解数据)要么有 draw(绘图指令);指令读得通;张数与清单对得上
export function checkFigBlocks(id, info, pack) {
  const bad = []
  let figs = 0, done = 0, drawn = 0
  // 一章一篇,或一章底下分几篇(subs)
  const essays = Object.entries(pack.chapters).flatMap(([n, c]) => [[n, c], ...(c.subs || []).map((x) => [x.key, x])]).filter(([, c]) => c.blocks)
  for (const [ch, c] of essays) for (const [i, b] of c.blocks.entries()) {
    if (b.t !== 'fig') continue
    figs++
    if (b.fig) done++
    if (b.draw) {
      drawn++
      if (b.fig) bad.push(`${id} 第 ${ch} 篇第 ${i} 块:fig 与 draw 只该有一个`)
      if (!(b.draw.w > 0 && b.draw.h > 0)) bad.push(`${id} 第 ${ch} 篇第 ${i} 块:画布宽高不对`)
      let why
      try { why = checkDraw(b.draw) } catch (e) { why = e.message }
      if (why) bad.push(`${id} 第 ${ch} 篇第 ${i} 块:${why}`)
    } else if (!b.fig) bad.push(`${id} 第 ${ch} 篇第 ${i} 块:只有图注,没有图`)
  }
  if (figs !== info.figs || done !== info.figsDone || drawn !== (info.figsDrawn ?? 0)) bad.push(`${id}:白话图 ${figs} 张(图解 ${done}、原图 ${drawn}),清单写 ${info.figs}/${info.figsDone}/${info.figsDrawn ?? 0}`)
  return bad
}

// 返回问题清单(空 = 过)
export function checkManifest(dir = OUT, { strictList = true } = {}) {
  const bad = []
  const mf = path.join(dir, 'manifest.json')
  if (!fs.existsSync(mf)) return [`没有 ${path.relative(ROOT, mf)}(先跑 node scripts/build-desk-packs.mjs)`]
  const m = JSON.parse(fs.readFileSync(mf, 'utf8'))
  const ids = new Set()
  const books = makeBookGetter(dir)
  for (const b of m.books) {
    if (ids.has(b.id)) bad.push(`id「${b.id}」重复`)
    ids.add(b.id)
    if (!/^[a-z0-9-]+$/.test(b.id)) bad.push(`id「${b.id}」不合形态`)
    for (const f of [b.file, b.baihua?.file].filter(Boolean)) if (!fs.existsSync(path.join(dir, f))) bad.push(`${b.id}:缺文件 ${f}`)
    const bh = b.baihua && path.join(dir, b.baihua.file)
    if (bh && fs.existsSync(bh)) bad.push(...checkFigBlocks(b.id, b.baihua, JSON.parse(fs.readFileSync(bh, 'utf8'))))
    if (b.study) bad.push(...checkStudyEntry(b, dir, books))
    if (b.base) bad.push(...checkBaseEntry(b, dir))
    bad.push(...checkBaseLink(b, dir))
    if (!b.category) bad.push(`${b.id}:没有 category`)
    else if (!m.categories?.includes(b.category)) bad.push(`${b.id}:门类「${b.category}」不在 categories 里`)
  }
  // 同一组的各书指向同一个组包文件
  const byGroup = new Map()
  for (const b of m.books) if (b.base?.group) byGroup.set(b.base.group, new Set([...(byGroup.get(b.base.group) || []), b.base.file]))
  for (const [g, files] of byGroup) if (files.size > 1) bad.push(`组「${g}」的各书指向了不同的组包文件:${[...files].join('、')}`)
  // 每本书至多一个 base:各组包文件的 books 里,同一本书不许出现在两个组的组包里(一书一组,docs/desk-reading-spec.md §6.4b)
  const groupBooks = new Map()   // 组 → 该组包文件的 books
  for (const b of m.books) {
    if (!b.base?.group || groupBooks.has(b.base.group)) continue
    try { groupBooks.set(b.base.group, JSON.parse(fs.readFileSync(path.join(dir, b.base.file), 'utf8')).books || []) } catch { /* 文件缺 / 坏另有报错 */ }
  }
  const seenIn = new Map()
  for (const [g, bs] of groupBooks) for (const id of bs) seenIn.set(id, [...(seenIn.get(id) || []), g])
  for (const [id, gs] of seenIn) if (gs.length > 1) bad.push(`书「${id}」同时在组包「${gs.join('」「')}」的 books 里(一书只能指一个组)`)
  const bundled = m.books.filter((b) => b.bundled).map((b) => b.id)
  if (bundled.join() !== FIRST_SIX.join()) bad.push(`随 App 带的应是首发六本,清单里是 ${bundled.join(' ')}`)
  const want = DESK_BOOKS.map((b) => b.id)
  if (strictList && m.books.map((b) => b.id).join() !== want.join()) bad.push('清单的书目与 scripts/desk/books.mjs 不一致(书单改了没重新打包?)')
  return bad
}

export function checkBaseline(hashesFile, dir = OUT) {
  const bad = []
  for (const line of fs.readFileSync(hashesFile, 'utf8').split('\n').filter(Boolean)) {
    const [sha, name] = line.trim().split(/\s+/)
    if (name === 'manifest.json') continue      // 清单本来就多了字段
    const f = path.join(dir, name)
    if (!fs.existsSync(f)) { bad.push(`${name}:没有了(内容变了文件名才会变)`); continue }
    const got = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex')
    if (got !== sha) bad.push(`${name}:字节变了`)
  }
  return bad
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const i = process.argv.indexOf('--baseline')
  const bad = [...checkManifest(), ...(i > 0 ? checkBaseline(process.argv[i + 1]) : [])]
  if (bad.length) { console.error(bad.join('\n')); console.error(`✗ ${bad.length} 处`); process.exit(1) }
  console.log(`✓ 书桌内容包:${DESK_BOOKS.length} 本,文件齐、id 不重、随 App 带首发六本` + (i > 0 ? ';基准文件字节不变' : ''))
}
