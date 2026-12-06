#!/usr/bin/env node
// 读法包 · Codex 起草稿拼包入暂存(docs/desk-reading-spec.md §1–§5)。
//   node scripts/desk/study-apply.mjs <书id> [--dry] [--allow-missing] [--work DIR]
// 读 scripts/.desk-study/<书id>/ 下:shape.json(必有)、data/out/<NN>.json(每个单元都要有;缺单元默认不拼,--allow-missing 才拼)、
// book/out.json(可无:没有就不收互指,长章分段起草的骨架因缺整章论点不收)。
// 机算部分(按人 / 按题 / 按概念汇读、背诵、自测、筛读)在这里现算(study-codex.mjs 的 assemblePack),键序照 TOP_KEYS。
// 整份过 check-desk-study 的闸(直接调 checkStudy),过了才写 scripts/.desk-study/_staged/<书id>.json;不过就报哪一键哪一条,不写盘。
// **绝不写 scripts/authored/**。** 进真源是人审之后的事(人审改好的暂存稿拷进 scripts/authored/desk-study/<书id>.json,再跑 build-study)。
import fs from 'node:fs'
import path from 'node:path'
import { checkStudy, makeBookGetter } from './check-desk-study.mjs'
import { ROOT } from './concepts-lib.mjs'
import { readJson, writeJson } from './extras-codex.mjs'
import { CLASS_OF, STAGED, workDir, planUnits, unitNo, unitOpts, hasDataStage, mergeUnits, assemblePack, speakerClashes } from './study-codex.mjs'

const AUTHORED = path.join(ROOT, 'scripts/authored')

/**
 * 说话人 id 撞车闸(speakerClashes):不同单元(或单元与 shape)同一 id 而 name 不同即报错。
 * 第一轮六本(长短经 / 韩非子 / 传习录 / 墨子 / 坛经 / 维摩诘经)原先列在这里只提示,2026-12-07 已逐处核原文清完:
 * 同一人的异称统一 name(刘邦 / 汉高帝、曹操 / 魏武帝、或曰者 / 难者……),person 组补别称;
 * 真撞车拆 id——长短经 唐且 / 唐睢(tangsui,配卡存疑)、赵咨 / 昭子(zhaozichu)、李熊 / 李雄(lixiongcheng)、邾君 / 朱隽(zhujunhan),
 * 申子单元稿跟真源归 shenbuhai;韩非子 卫人之夫 / 卫国人(weiguoren);坛经 五祖门人 / 六祖门人(liuzumenren)。现名单为空,闸对全部书生效。
 */
export const SPEAKER_CLASH_GRANDFATHERED = new Set()

/** 从工作目录收三步的产出。返回 { shape, outs, bookOut, missing:[单元号], notes:[…] } 或 { fail }。 */
export function collectStudy(work, book) {
  const notes = []
  const sf = path.join(work, 'shape.json')
  if (!fs.existsSync(sf)) return { fail: `没有 ${path.relative(ROOT, sf)}(先跑 study-codex.mjs <书id> shape)` }
  const shape = readJson(sf)
  // 单元以 data 步落下的 data/units.json 为准(切法若改过,以当时跑的那份为准);没有才现切
  const uf = path.join(work, 'data/units.json')
  const units = fs.existsSync(uf) ? readJson(uf) : hasDataStage(shape.book || book.id, shape.plan) ? planUnits(book, unitOpts(shape.book || book.id, book)) : []
  const outs = [], missing = []
  for (const u of units) {
    const f = path.join(work, 'data/out', `${unitNo(u.no)}.json`)
    if (fs.existsSync(f)) outs.push(readJson(f)); else missing.push(u.no)
  }
  notes.push(units.length ? `逐章数据 ${outs.length}/${units.length} 个单元${missing.length ? `(缺 ${missing.join('、')})` : ''}` : '逐章数据:这一类没有要 Codex 写的件(全是机算)')
  const bf = path.join(work, 'book/out.json')
  const bookOut = fs.existsSync(bf) ? readJson(bf) : null
  notes.push(bookOut ? `通观全书:互指 ${(bookOut.xrefs || []).length} 条、补论点 ${Object.keys(bookOut.thesis || {}).length} 章${bookOut.codex === false ? '(没起 Codex)' : ''}` : '通观全书:还没跑 book 步(不收互指)')
  return { shape, outs, bookOut, missing, notes }
}

/** 闸报错 → 按顶层键归组,便于看「哪一键哪一条」。 */
export function groupErrors(errors) {
  const g = {}
  for (const e of errors) {
    const w = e.slice(e.indexOf(' · ') + 3)
    const key = /^[a-z]+/i.exec(w)?.[0] || '其他'
    ;(g[key] ??= []).push(w)
  }
  return g
}

/** 拼包 + 过闸。返回 { pack, errors, offsite, notes }。 */
export function applyStudy(id, { work = workDir(id), book, books = makeBookGetter(), allowMissing = false } = {}) {
  if (!CLASS_OF[id]) return { errors: [`《${id}》不在这条跑法的范围里`], notes: [] }
  const got = collectStudy(work, book)
  if (got.fail) return { errors: [got.fail], notes: [] }
  if (got.missing.length && !allowMissing) return { errors: [`单元 ${got.missing.join('、')} 还没有输出(先跑 data;或加 --allow-missing 先拼已有的)`], notes: got.notes }
  const clashes = speakerClashes(got.outs, got.shape.speakers)
  const clashErr = SPEAKER_CLASH_GRANDFATHERED.has(id) ? [] : clashes.map((c) => `${id} · speakers.${c} —— 同一 id 名字不同(换 id,或同一人就把 name 写成一样)`)
  if (clashes.length && !clashErr.length) got.notes.push(`说话人 id 同名异称 ${clashes.length} 处(第一轮旧稿,只提示不拦)`)
  const merged = mergeUnits(got.outs)
  const { pack, notes } = assemblePack(id, { shape: got.shape, merged, bookOut: got.bookOut, book })
  const { errors, offsite } = checkStudy(pack, book, { books })
  return { pack, errors: [...clashErr, ...errors], offsite, notes: [...got.notes, ...notes] }
}

/** 写暂存;目标若落在 scripts/authored/ 下直接拒(防手误传 --out)。 */
export function writeStaged(id, pack, dir = STAGED) {
  const f = path.resolve(dir, `${id}.json`)
  if (f.startsWith(AUTHORED + path.sep)) throw new Error('暂存不许写进 scripts/authored/')
  writeJson(f, pack)
  return f
}

/** 一份包的件数概览。 */
export function summarize(pack) {
  const n = (k) => (Array.isArray(pack[k]) ? pack[k].length : Object.keys(pack[k] || {}).length)
  const says = Object.values(pack.marks || {}).reduce((a, s) => a + Object.values(s).reduce((x, m) => x + (m.says || []).length, 0), 0)
  const stories = Object.values(pack.marks || {}).reduce((a, s) => a + Object.values(s).reduce((x, m) => x + [m.open ?? []].flat().length, 0), 0)
  const gists = Object.values(pack.marks || {}).reduce((a, s) => a + Object.values(s).filter((m) => m.gist).length, 0)
  const steps = Object.values(pack.skeleton || {}).reduce((a, s) => a + s.steps.length, 0)
  const lists = Object.values(pack.skeleton || {}).reduce((a, s) => a + s.steps.reduce((x, st) => x + (st.lists || []).length, 0), 0)
  return `卡 ${n('cards')} · 说话人 ${n('speakers')}(开口 ${says} 处)· 段旨 ${gists} · 骨架 ${n('skeleton')} 章 ${steps} 步 ${lists} 组列举 · 汇读 ${n('sets')} 组 · 互指 ${n('xrefs')} · 背诵 ${n('recite')} 组 · 自测 ${n('quiz')} · 筛读 ${n('paths')} · 分行 ${n('parallel')} · 结构图 ${pack.outline ? (Array.isArray(pack.outline) ? pack.outline.length + ' 张' : '有') : '无'} · 层 ${n('layers')} · 第二目录 ${n('indexes')}${stories ? ` · 节 ${stories}` : ''}${pack.prosody ? ` · 格律 ${Object.keys(pack.prosody.chapters).length} 章` : ''}`
}

const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
if (IS_MAIN) {
  const argv = process.argv.slice(2)
  const id = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--work')
  const DRY = argv.includes('--dry')
  const wi = argv.indexOf('--work')
  if (!id) { console.error('用法: node scripts/desk/study-apply.mjs <书id> [--dry] [--allow-missing] [--work DIR]'); process.exit(2) }
  const books = makeBookGetter()
  const book = books(id)
  if (!book) { console.error(`✗ 清单里没有 ${id}`); process.exit(2) }
  const r = applyStudy(id, { work: wi >= 0 ? path.resolve(argv[wi + 1]) : workDir(id), book, books, allowMissing: argv.includes('--allow-missing') })
  for (const n of r.notes || []) console.log('· ' + n)
  if (r.errors.length) {
    for (const [k, list] of Object.entries(groupErrors(r.errors))) { console.error(`✗ ${k}(${list.length} 处)`); for (const e of list.slice(0, 20)) console.error('   ' + e); if (list.length > 20) console.error(`   ……另 ${list.length - 20} 处`) }
    console.error(`✗ 过闸不过(${r.errors.length} 处),不写盘`)
    process.exit(1)
  }
  console.log(`✓ ${id} 过闸 · ${summarize(r.pack)}`)
  for (const o of r.offsite || []) console.log(`  · 站外引文待人核:卡 ${o.card}「${o.q}」`)
  if (DRY) console.log('[--dry 未写]')
  else console.log(`→ ${path.relative(ROOT, writeStaged(id, r.pack))}`)
}
