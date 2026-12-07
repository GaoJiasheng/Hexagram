// Codex 排队活(scripts/desk/jobs/<名>.mjs)的共用底座:暂存目录、额度守卫、按单元跑 Codex、跳过已有、限流退避。
//
// 每件活自己定义 units(单元清单)、instruction(给 Codex 的话)、files(拷进 Codex 工作目录的输入)、
// validate(核 Codex 交回的 result.json,过了才落 out/<单元>.json)。产物一律在 scripts/.desk-jobs/<名>/,
// **绝不写真源**;人审之后由主会话另行并入。
//
// 退出码(队列 cq.sh 的 try 按此判断):0 全成 · 1 有零星失败 · 3 限流 / 额度到线(队列等一会儿再来)。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { ROOT, runCodex, LIMIT_RE } from '../concepts-lib.mjs'

export { ROOT }
export const JOBS_ROOT = path.join(ROOT, 'scripts/.desk-jobs')
export const jobDir = (job) => path.join(JOBS_ROOT, job)
export const rj = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
export const wj = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n') }
export const len = (s) => [...String(s ?? '')].length
export const QUOTA_LINE = Number(process.env.CODEX_QUOTA_LINE || 90)
const STOP_FILE = path.join(ROOT, 'scripts/.cache/codex-guard-stopped')

/** 额度:守卫停了(stopped 文件在)或读得到的周额度 ≥ 线 → 返回说明串;否则 null。读不到(?)按没到线算,与守卫同口径。 */
export function quotaBlocked() {
  if (fs.existsSync(STOP_FILE)) return `守卫已停(${fs.readFileSync(STOP_FILE, 'utf8').trim()})`
  let u = '?'
  try { u = execFileSync('bash', [path.join(ROOT, 'scripts/desk/codex-quota.sh')], { encoding: 'utf8' }).trim() } catch {}
  if (u !== '?' && Number(u) >= QUOTA_LINE) return `Codex 周额度已用 ${u}%,到 ${QUOTA_LINE}% 线`
  return null
}

/** 粗估:汉字约 1.6 token / 字(Codex 读入 + 思考 + 写出,经验值),每个会话另有约 1.8 万 token 的底(系统话 + 工具往返)。 */
export const estimateTokens = (chars, outChars = 0) => Math.round(18000 + chars * 1.6 + outChars * 4)
export const POINT_TOKENS = 580000 // 1 个 Codex 周额度点 ≈ 50–65 万 token(docs/todo.md「做这些时的规矩」)

/**
 * 跑一件活的全部单元。
 * @param {object} o
 * @param {string} o.job            活名(= 暂存目录名)
 * @param {Array<{name:string}>} o.units
 * @param {(u)=>string} o.instruction
 * @param {(u)=>Array<[string,string]>} o.files   [[源文件, Codex 目录里的名字]]
 * @param {(u, result:any)=>({ok:true, out:any}|{ok:false, why:string})} o.validate
 * @param {number} [o.conc]
 * @param {boolean} [o.dryRun]       不调 Codex:只核输入齐不齐、打印将跑哪些单元与估价
 * @param {(u)=>number} [o.chars]    单元输入字数(估价用)
 */
export async function runUnits({ job, units, instruction, files, validate, conc = 2, dryRun = false, limit = 0, chars = () => 0, outChars = () => 0 }) {
  const dir = jobDir(job)
  const outOf = (u) => path.join(dir, 'out', u.name + '.json')
  let todo = units.filter((u) => !fs.existsSync(outOf(u)))
  const have = units.length - todo.length
  if (limit > 0) todo = todo.slice(0, limit) // 试跑:只跑前 N 个待跑单元
  const est = todo.reduce((s, u) => s + estimateTokens(chars(u), outChars(u)), 0)
  console.log(`${job}:共 ${units.length} 单元 · 已有 ${have} · 待跑 ${todo.length} · 估 ${(est / 1e4).toFixed(0)} 万 token ≈ ${(est / POINT_TOKENS).toFixed(1)} 点 · 并发 ${conc}`)
  if (dryRun) {
    let bad = 0
    for (const u of todo) for (const [from] of files(u)) if (!fs.existsSync(from)) { bad++; console.log(`  ✗ ${u.name} 缺输入 ${path.relative(ROOT, from)}`) }
    if (todo[0]) {
      const p = path.join(dir, 'sample', todo[0].name + '.prompt.md')
      fs.mkdirSync(path.dirname(p), { recursive: true })
      fs.writeFileSync(p, instruction(todo[0]) + '\n\n<!-- 拷进 Codex 工作目录的文件:' + files(todo[0]).map((f) => f[1]).join('、') + ' -->\n')
      console.log(`  样例指令 → ${path.relative(ROOT, p)}`)
    }
    // 交回格式自检:空结果必须被拒(防 validate 写漏把空稿放过)
    if (todo[0]) { const r = validate(todo[0], {}); console.log(`  validate 自检(空结果):${r.ok ? '✗ 竟然放过了' : '拒收 ✓ · ' + r.why}`); if (r.ok) bad++ }
    console.log(`dry-run ${bad ? '有问题 ' + bad + ' 处' : '走通'}(没调 Codex)`)
    return bad ? 1 : 0
  }
  const blocked = quotaBlocked()
  if (blocked) { console.log(`${job}:${blocked},不起`); return 3 }
  let idx = 0, ok = 0, fail = 0, streak = 0, stop = null, tokens = 0
  const t0 = Date.now()
  await Promise.all(Array.from({ length: Math.max(1, conc) }, async (_, w) => {
    await new Promise((r) => setTimeout(r, w * 15000))
    while (idx < todo.length && !stop) {
      if (idx % 5 === 0) { const b = quotaBlocked(); if (b) { stop = b; break } }
      const u = todo[idx++]
      let good = false, why = '', limited = false
      for (let attempt = 1; attempt <= 2 && !good; attempt++) {
        const r = await runCodex(`${job}-${u.name}`, instruction(u), files(u))
        tokens += Number(String(r.tokens).replace(/,/g, '')) || 0
        limited = LIMIT_RE.test(r.log.slice(-800))
        let res = null
        try { res = rj(path.join(r.tmp, 'result.json')) } catch { why = 'result.json 没写或不是合法 JSON' }
        if (res) {
          const v = validate(u, res)
          if (v.ok) { wj(outOf(u), { unit: u.name, tokens: r.tokens, sec: r.sec, ...v.out }); good = true } else why = v.why
        }
        if (!good) {
          const fl = path.join(dir, 'fail', u.name + '.log')
          fs.mkdirSync(path.dirname(fl), { recursive: true })
          fs.writeFileSync(fl, `exit ${r.code} · ${r.sec}s · ${why}\n\n${r.log.slice(-4000)}`)
          if (res) wj(path.join(dir, 'fail', u.name + '.result.json'), res)
        }
        fs.rmSync(r.tmp, { recursive: true, force: true })
        if (limited) break
      }
      if (good) { ok++; streak = 0; console.log(`  ✓ ${u.name}`) } else {
        fail++; streak++
        console.log(`  ✗ ${u.name}:${why}${limited ? '(限流)' : ''}`)
        if (limited || streak >= 3) stop = limited ? '限流' : '连续三单元失败'
      }
    }
  }))
  console.log(`成功 ${ok} · 失败 ${fail} · 余 ${todo.length - ok - fail} · 用时 ${Math.round((Date.now() - t0) / 1000)}s · tokens ${tokens}${stop ? ' · 停:' + stop : ''}`)
  if (stop) return 3
  return fail ? 1 : 0
}

/** 命令行小工具:--concurrency N / --limit N(试跑)/ --dry-run */
export function cliOpts(argv = process.argv.slice(2)) {
  const i = argv.indexOf('--concurrency'), k = argv.indexOf('--limit')
  return { conc: i >= 0 ? Number(argv[i + 1]) || 2 : 2, limit: k >= 0 ? Number(argv[k + 1]) || 0 : 0, dryRun: argv.includes('--dry-run'), cmd: argv.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) || 'run' }
}
