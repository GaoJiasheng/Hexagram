#!/usr/bin/env node
// 组包的小史 / 入门十课 · 入库(docs/desk-reading-spec.md §6.4b)。
//   node scripts/desk/extras-apply.mjs <批次> [--unverified] [--dry] [--work DIR]
// 读 scripts/.desk-concepts/<批次>/ 下:
//   history/out.json —— 只取核过的(history/verify-state.json 的 status 为 ok / restored);--unverified 连没核过的也取;没有 out.json 就不动 history;
//   course/outline.json + course/out/<NN>.json —— 提纲里每一课都要有输出才动 course(按课号排);缺课就不动 course 并列出缺哪几课。
// 并进真源 scripts/authored/desk-base/<批次>.json:history / course 整键覆写,别的键不动,键序照 TOP_KEYS;没有真源就新建(只能入 history)。
// 整份过 checkBase(daodu 同 concepts-apply:gatherDaodu(批次的站内组, 包的 books));不过闸不写盘,报哪一节 / 哪一课。--dry 只报不写。
import fs from 'node:fs'
import path from 'node:path'
import { checkBase, gatherDaodu, BASE_SRC } from './check-desk-base.mjs'
import { ROOT, workDir, batchOf, getBook, chronological } from './concepts-lib.mjs'
import { mergeExtras, lessonNo, readJson } from './extras-codex.mjs'

/** 从工作目录收 history / course。返回 { history?, course?, notes:[…] }。 */
export function collectExtras(work, { unverified = false } = {}) {
  const notes = []
  const res = { notes }
  const hOut = path.join(work, 'history/out.json')
  if (fs.existsSync(hOut)) {
    const st = fs.existsSync(path.join(work, 'history/verify-state.json')) ? readJson(path.join(work, 'history/verify-state.json')) : {}
    if (unverified || ['ok', 'restored'].includes(st.status)) {
      res.history = readJson(hOut).history
      notes.push(`history ${res.history.length} 节(${st.status ? `核查状态 ${st.status}` : '未核'})`)
    } else notes.push(`history 没核过(${st.status || '无核查状态'}),不入;先跑 extras-codex.mjs <批次> history --verify,或加 --unverified`)
  } else notes.push('history 没有输出,不动')
  const oFile = path.join(work, 'course/outline.json')
  if (fs.existsSync(oFile)) {
    const lessons = readJson(oFile).course || []
    const missing = [], course = []
    lessons.forEach((_, i) => {
      const f = path.join(work, 'course/out', `${lessonNo(i + 1)}.json`)
      if (fs.existsSync(f)) course.push(readJson(f)); else missing.push(i + 1)
    })
    if (!lessons.length) notes.push('course 提纲是空的,不动')
    else if (missing.length) notes.push(`course 缺第 ${missing.join('、')} 课的输出,不动 course`)
    else { res.course = course; notes.push(`course ${course.length} 课`) }
  } else notes.push('course 没有提纲,不动')
  return res
}
/** 闸报错 → 人看得懂的位置(第几节「题」/ 第几课「题」)。 */
export function describeErrors(errors, pack) {
  return errors.map((e) => {
    const m = /(history|course)\[(\d+)\]/.exec(e)
    if (!m) return e
    const it = pack[m[1]]?.[Number(m[2])]
    return `${m[1] === 'history' ? '小史' : '十课'}第 ${Number(m[2]) + 1} ${m[1] === 'history' ? '节' : '课'}「${it?.title ?? '?'}」:${e}`
  })
}

const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
if (IS_MAIN) {
  const argv = process.argv.slice(2)
  const key = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--work')
  const DRY = argv.includes('--dry'), UNVERIFIED = argv.includes('--unverified')
  const wi = argv.indexOf('--work')
  if (!key) { console.error('用法: node scripts/desk/extras-apply.mjs <批次> [--unverified] [--dry] [--work DIR]'); process.exit(2) }
  const batch = batchOf(key)
  if (batch.kind !== 'concept') { console.error(`✗ ${key} 是出典批次,不做小史与十课`); process.exit(2) }
  const WORK = wi >= 0 ? path.resolve(argv[wi + 1]) : workDir(key)
  const got = collectExtras(WORK, { unverified: UNVERIFIED })
  got.notes.forEach((n) => console.log('· ' + n))
  if (!got.history && !got.course) { console.log('没有可入的,不写盘'); process.exit(got.notes.some((n) => /缺第|没核过/.test(n)) ? 1 : 0) }
  const srcFile = path.join(BASE_SRC, `${key}.json`)
  const base = fs.existsSync(srcFile) ? readJson(srcFile) : { group: key, v: 1, books: chronological(batch.books) }
  if (got.course && !base.concepts) { console.error('✗ 真源里没有 concepts,十课无卡可指,不写盘'); process.exit(1) }
  const pack = mergeExtras(base, { history: got.history, course: got.course })
  const { errors } = checkBase(pack, { books: getBook, daodu: () => gatherDaodu(batch.group, pack.books) })
  if (errors.length) {
    describeErrors(errors, pack).forEach((e) => console.error('✗ ' + e))
    console.error(`✗ 过闸不过(${errors.length} 处),不写盘`)
    process.exit(1)
  }
  if (!DRY) fs.writeFileSync(srcFile, JSON.stringify(pack, null, 2) + '\n')
  console.log(`${key}:小史 ${pack.history?.length ?? 0} 节 · 十课 ${pack.course?.length ?? 0} 课${DRY ? ' · [--dry 未写]' : ` → ${path.relative(ROOT, srcFile)}`}`)
}
