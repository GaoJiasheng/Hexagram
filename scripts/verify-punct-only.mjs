// 标点转换的护栏:比对 git 某版本与工作区的白话文件,去掉标点(半角 / 全角 / 引号括号省略号)后须逐字一致。
// 用法:node scripts/verify-punct-only.mjs [基准版本,默认 HEAD]   只查相对基准有改动的 src/data/*/baihua/*.json
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const base = process.argv[2] || 'HEAD'
const files = execFileSync('git', ['diff', '--name-only', base, '--', 'src/data/*/baihua/*.json'], { encoding: 'utf8' }).split('\n').filter(Boolean)
const P = /[,;:?!()"'.…，；：？！（）「」『』\\]/gu
let bad = 0, changed = 0
for (const f of files) {
  const a = execFileSync('git', ['show', `${base}:${f}`], { encoding: 'utf8', maxBuffer: 1 << 30 })
  const b = fs.readFileSync(f, 'utf8')
  if (a.replace(P, '') !== b.replace(P, '')) { bad++; console.log('✗ 去标点后不一致', f); continue }
  const A = Array.from(a), B = Array.from(b)
  if (A.length === B.length) for (let i = 0; i < A.length; i++) changed += A[i] !== B[i]
  else changed += NaN // 长度有变(... → ……)时只做去标点比对
}
console.log(`${files.length} 个文件,去标点后不一致 ${bad} 个;改动字符位 ${Number.isNaN(changed) ? '(含长度变化,未逐位计)' : changed}`)
process.exit(bad ? 1 : 0)
