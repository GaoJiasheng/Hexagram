// 12-23 大工程进度表(owner 要求每 10 分钟报一次):node scripts/desk/jobs/round-status.mjs
// 能数的一律从产物里数;单价:白话 / Codex 核查为 12-23 实测,其余按旧账折算(标「估」)。手工状态写在 STATE(.desk-jobs/round-state.json)。
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execSync } from 'node:child_process'
import { ROOT } from './jobs-lib.mjs'
const J = path.join(ROOT, 'scripts/.desk-jobs')
const R = (p, d = null) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return d } }
const ls = (d) => { try { return fs.readdirSync(d) } catch { return [] } }
const state = R(path.join(J, 'round-state.json'), {})   // {key:{done?:n,status?:'doing|done|todo',note?}}
const WF = path.join(os.homedir(), '.claude/projects/-Users-gavin-work-hexagram/28a9a0d6-cb56-4c13-b080-0e9cc409ebd2/subagents/workflows')
const wfDone = (id) => id ? ls(path.join(WF, id)).includes('journal.jsonl') ? fs.readFileSync(path.join(WF, id, 'journal.jsonl'), 'utf8').split('\n').filter((l) => l.startsWith('{"type":"result"')).length : 0 : 0

const bhNames = [...fs.readFileSync(path.join(ROOT, 'scripts/.baihua-opus-wf.js'), 'utf8').match(/const NAMES = (\[.*?\])/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])
const bh = bhNames.filter((n) => fs.existsSync(path.join(J, 'baihua-opus', n, 'result.json'))).length
const order = R(path.join(J, 'site-check/order.json'), [])
const outs = ls(path.join(J, 'site-check/out')).filter((f) => f.endsWith('.json'))
const collected = outs.filter((f) => R(path.join(J, 'site-check/out', f))?.by === 'claude').length
const byCodex = outs.length - collected
const byClaude = collected + ls(path.join(J, 'site-check-claude')).filter((n) => n.includes('~') && !outs.includes(n + '.json') && fs.existsSync(path.join(J, 'site-check-claude', n, 'result.json'))).length
// 近 30 分钟没有 Codex 会话时脚本输出「?」:用守卫停机时记下的数,别显示成 0
const guardAt = (() => { try { return Number(/used=([\d.]+)/.exec(fs.readFileSync(path.join(ROOT, 'scripts/.cache/codex-guard-stopped'), 'utf8'))[1]) } catch { return 0 } })()
const quota = Number(execSync('bash scripts/desk/codex-quota.sh', { cwd: ROOT, encoding: 'utf8' }).trim()) || guardAt
const codexTotal = byClaude || state.takeover ? byCodex : Math.min(order.length, Math.round(byCodex / Math.max(quota, 1) * 95))
const NEW = ['liji', 'baiyujing', 'xiangshan', 'guanzi', 'baopuzi', 'sanzijing', 'baijiaxing', 'qianziwen', 'dizigui', 'zengguang', 'shenglvqimeng', 'liwengduiyun', 'youxueqionglin', 'longwenbianying']
const find = (sub, s) => ls(path.join(ROOT, 'src/data')).some((g) => fs.existsSync(path.join(ROOT, 'src/data', g, sub, s + '.json')))
const count = (sub) => NEW.filter((s) => find(sub, s)).length
const w = (n) => n >= 10000 ? (n / 10000).toFixed(2) + ' 亿' : Math.round(n) + ' 万'
// [key, 名, 谁, 已做, 总数, 单位, 单价(万 token), 实测?]
const NEW14 = new Set(['ru--liji', 'fo--baiyujing', 'xin--xiangshan', 'fa--guanzi', 'dao--baopuzi', ...['sanzijing', 'baijiaxing', 'qianziwen', 'dizigui', 'zengguang', 'shenglvqimeng', 'liwengduiyun', 'youxueqionglin', 'longwenbianying'].map((b) => 'meng--' + b)])
const rows = [
  ['bh', '三命通会、难经白话', 'Claude', bh, bhNames.length, '篇', 16.5, true],
  ['codex', '全站译注核查 · Codex 段(到 95% 停)', 'Codex', byCodex, codexTotal, '单元', 2.9, true],
  ['mingli', '书桌命理:画图 1012 张,按复核意见改', 'Claude', state.mingli?.done || 0, 1, '项', 1000, false],
  ['tureview', '书桌命理:图意独立复核', 'Claude', state.tureview?.done || 0, 25, '份', 17.2, true],
  ['tr', '新 14 部译文、注释、延伸(含象山断句)', 'Claude', state.tr?.done ?? Math.floor((state.tr?.wfs || []).reduce((a, id) => a + wfDone(id), 0) / 2), 173, '份', 23.3, true],
  ['claude', '全站译注核查 · Claude 接手段', 'Claude', byClaude, order.length - codexTotal, '单元', 8, false],
  // 已分片的按片数;命理十三本等接手段核完再分,先按提案密度估 +170 片
  ['audit', '审核查提案并改进站', 'Claude', ls(path.join(J, 'site-check/audit/out')).filter((f) => f.endsWith('.json')).length, ls(path.join(J, 'site-check/audit/in')).filter((f) => f.endsWith('.json')).length + (state.auditMingli ? 0 : 170), '片', 7, false],
  ['newbh', '新 14 部白话', 'Claude', ['baihua-new-opus', 'baihua-meng-opus'].reduce((k, d) => k + ls(path.join(J, d)).filter((n) => fs.existsSync(path.join(J, d, n, 'result.json'))).length, 0), 317, '篇', 16.3, true],
  ['notes', '新 14 部详注', 'Claude', ls(path.join(ROOT, 'scripts/.desk-notes')).filter((d) => NEW14.has(d)).reduce((a, d) => a + ls(path.join(ROOT, 'scripts/.desk-notes', d, 'out')).filter((f) => /^u\d+\.json$/.test(f)).length, 0), 298, '单元', 14.6, false],
  ['daodu', '新 14 部导读', 'Claude', Math.floor(wfDone('wf_d1281f7f-ea6') / 2), 14, '部', 40, true],
  ['study', '新 14 部读法', 'Claude', NEW.filter((s) => fs.existsSync(path.join(ROOT, `scripts/authored/desk-study/${s}.json`)) || fs.existsSync(path.join(ROOT, `scripts/.desk-study/_staged/${s}.json`))).length, 14, '部', 145, false],
  ['facts', '新书白话的站外史实核查(262 篇)', 'Claude', ls(path.join(J, 'facts/out')).filter((f) => f.endsWith('.json')).length, 58, '片', 20, false],
  ['facts2', '三命、难经白话的站外史实核查(411 篇)', 'Claude', ls(path.join(J, 'facts-2/out')).filter((f) => f.endsWith('.json')).length, 83, '片', 20, false],
  ['facts3', '老书白话的站外史实核查(读者最多的 365 篇,加做)', 'Claude', ls(path.join(J, 'facts-3/out')).filter((f) => f.endsWith('.json')).length, 83, '片', 22, false],
  ['facts4', '古文观止白话的站外史实核查(222 篇,加做)', 'Claude', ls(path.join(J, 'facts-4/out')).filter((f) => f.endsWith('.json')).length, 45, '片', 22, false],
  ['facts5', '唐诗三百首白话的站外史实核查(320 篇,加做)', 'Claude', ls(path.join(J, 'facts-5/out')).filter((f) => f.endsWith('.json')).length, 64, '片', 22, false],
  ['facts6', '宋词、元曲白话的站外史实核查(355 篇,加做)', 'Claude', ls(path.join(J, 'facts-6/out')).filter((f) => f.endsWith('.json')).length, 72, '片', 15, false],
  ['facts7', '诗经国风白话的站外史实核查(160 篇,加做)', 'Claude', ls(path.join(J, 'facts-7/out')).filter((f) => f.endsWith('.json')).length, 32, '片', 15, false],
  ['facts8', '诗经雅颂白话的站外史实核查(145 篇,加做)', 'Claude', ls(path.join(J, 'facts-8/out')).filter((f) => f.endsWith('.json')).length, 29, '片', 15, false],
  ['facts9', '韩非子、墨子、战国策、鬼谷子白话的站外史实核查(130 篇,加做)', 'Claude', ls(path.join(J, 'facts-9/out')).filter((f) => f.endsWith('.json')).length, 27, '片', 15, false],
  ['facts10', '荀子、列子白话的站外史实核查(40 篇,加做)', 'Claude', ls(path.join(J, 'facts-10/out')).filter((f) => f.endsWith('.json')).length, 9, '片', 15, false],
  ['facts11', '商君书、慎子、尹文子与五部兵书白话的站外史实核查(71 篇,加做)', 'Claude', ls(path.join(J, 'facts-11/out')).filter((f) => f.endsWith('.json')).length, 17, '片', 17, false],
  ['facts12', '孝经、颜氏家训、近思录白话的站外史实核查(52 篇,加做)', 'Claude', ls(path.join(J, 'facts-12/out')).filter((f) => f.endsWith('.json')).length, 11, '片', 17, false],
  ['facts13', '六韬白话的站外史实核查(60 篇,加做)', 'Claude', ls(path.join(J, 'facts-13/out')).filter((f) => f.endsWith('.json')).length, 12, '片', 17, false],
  ['weiliao', '尉缭子换四库全书本、六韬 48 补一问一答(译注延、详注、读法、白话一并跟上)', 'Claude', state.weiliao?.done || 0, 1, '项', 600, false],
  ['baihuarest', '余下没写的白话:长短经 38 节、五行大义 7 章', 'Claude', ls(path.join(J, 'baihua-rest-opus')).filter((d) => fs.existsSync(path.join(J, 'baihua-rest-opus', d, 'result.json'))).length, 45, '篇', 17, false],
  ['facts14', '道书、佛经短篇与新书余下白话的史实核查(189 篇)', 'Claude', ls(path.join(J, 'facts-14/out')).filter((f) => f.endsWith('.json')).length, 52, '片', 18, false],
  ['facts15', '谋略、中医白话的史实核查(225 篇)', 'Claude', ls(path.join(J, 'facts-15/out')).filter((f) => f.endsWith('.json')).length, 51, '片', 18, false],
  ['facts16', '观数子平一系白话的史实核查(413 篇)', 'Claude', ls(path.join(J, 'facts-16/out')).filter((f) => f.endsWith('.json')).length, 86, '片', 18, false],
  ['facts17', '观数其余各部白话的史实核查(582 篇)', 'Claude', ls(path.join(J, 'facts-17/out')).filter((f) => f.endsWith('.json')).length, 120, '片', 18, false],
  ['facts18', '新写 45 篇白话的史实核查', 'Claude', ls(path.join(J, 'facts-18/out')).filter((f) => f.endsWith('.json')).length, 10, '片', 18, false],
  ['tangtail', '唐诗核查附注里的几十处手改', 'Claude', state.tangtail?.done || 0, 1, '项', 40, false],
  ['citail', '宋词、元曲核查附注里的手改', 'Claude', state.citail?.done || 0, 1, '项', 40, false],
  ['sjtail', '诗经核查附注里的手改', 'Claude', state.sjtail?.done || 0, 1, '项', 40, false],
  ['zztail', '韩非子等四部核查附注里的手改', 'Claude', state.zztail?.done || 0, 1, '项', 40, false],
  ['sbtail', '商君书与兵书核查附注里的手改', 'Claude', state.sbtail?.done || 0, 1, '项', 40, false],
  ['rutail', '孝经、颜氏家训、近思录核查附注里的手改', 'Claude', state.rutail?.done || 0, 1, '项', 40, false],
  ['lttail', '六韬核查附注里的手改', 'Claude', state.lttail?.done || 0, 1, '项', 20, false],
  ['tail14', '道书、佛经短篇核查附注里的手改', 'Claude', state.tail14?.done || 0, 1, '项', 40, false],
  ['tail15', '谋略、中医核查附注里的手改,长短经卷号统一', 'Claude', state.tail15?.done || 0, 1, '项', 50, false],
  ['tail16a', '滴天髓、穷通、真诠核查附注里的手改', 'Claude', state.tail16a?.done || 0, 1, '项', 40, false],
  ['tail16b', '三命、神峰、渊海核查附注里的手改', 'Claude', state.tail16b?.done || 0, 1, '项', 50, false],
  ['tail17a', '梅花、增删、紫微核查附注里的手改', 'Claude', state.tail17a?.done || 0, 1, '项', 40, false],
  ['tail17b', '探原、李虚中等五部核查附注里的手改', 'Claude', state.tail17b?.done || 0, 1, '项', 40, false],
  ['names', '清掉没坐实的学者归名(延伸 237 段、注与白话 135 处,加做)', 'Claude', state.names?.done ? 1 : 0, 1, '', 54, false],
  ['bingnames', '兵书延伸里没坐实的注家归名(约 135 句,加做)', 'Claude', state.bingnames?.done || 0, 1, '项', 40, false],
  ['yiwu2', '白话作者报的站内译注疑误核改', 'Claude', state.yiwu2?.done || 0, 1, '项', 100, false],
  ['svgart', '书桌 App 直接画白话原图(6959 张此前只显示图注,加做)', 'Claude', state.svgart?.done || 0, 1, '项', 400, false],
  ['reg', '新 14 部题图、上架(时间轴、人物志已做)', 'Codex 出图 / Claude', state.reg?.done || 0, 1, '项', 150, false],
  ['yiwu', '命理译文疑误与己巳误字核改', 'Claude', ls(path.join(J, 'yiwu/out')).filter((f) => f.endsWith('.json')).length, ls(path.join(J, 'yiwu/in')).length || 16, '片', 10, false],
  ['gist', '段旨补薄(6 部 1964 段)', 'Claude', ['yanshi', 'jinsilu', 'mengzi', 'weiluyehua', 'xiaochuangyouji', 'yuanqu'].reduce((n, k) => n + ls(path.join(ROOT, 'scripts/.desk-gist', k, 'out')).filter((f) => f.endsWith('.json')).length, 0), 19, '份', 12, false],
  ['ship', '总验收、发一版', 'Claude', state.ship?.done || 0, 1, '项', 200, false],
]
// 占周套餐 %:Claude 1 点 ≈ 190 万 token(12-16 实测);Codex 按本窗口「已用 % ÷ 已核单元」现算
const cxPt = byCodex && !state.takeover ? quota / byCodex : 0.12
const pct = (who, n, p) => { const v = who === 'Codex' ? n * cxPt : (n * p) / 190; return v > 0 && v < 1 ? '<1%' : Math.round(v) + '%' }
const g = { doing: [], done: [], todo: [] }
let rest = 0
for (const [k, name, who, d, t, u, p, real] of rows) {
  const st = state[k]?.status || (d >= t ? 'done' : ['bh', 'codex', 'mingli'].includes(k) || d > 0 ? 'doing' : 'todo')
  const left = Math.max(0, t - d) * p
  if (!who.startsWith('Codex') && st !== 'done') rest += left
  g[st].push(`| ${name} | ${who} | ${u === '项' ? (st === 'doing' ? '进行中' : st === 'done' ? '完成' : '未开始') : `${d} / ${t} ${u}`} | ${w(t * p)}${real ? '' : '(估)'} | ${w(st === 'done' ? 0 : left)} | ${pct(who, t, p)} | ${pct(who, st === 'done' ? 0 : Math.max(0, t - d), p)} |${state[k]?.note ? ' ' + state[k].note : ''}`)
}
const H = '| 任务 | 用谁 | 进度 | 总量 | 还要 | 总量占周套餐 | 还要占周套餐 |\n|---|---|---|---|---|---|---|'
console.log(new Date().toLocaleString('zh-CN', { hour12: false }), '· Codex 额度', quota + '%')
for (const [k, t] of [['doing', '正在做'], ['done', '已完成(本轮按表)'], ['todo', '还没做']]) console.log(`\n## ${t}\n${g[k].length ? H + '\n' + g[k].join('\n') : '(无)'}`)
console.log(`\nClaude 合计还要约 ${w(rest)} token ≈ ${Math.round(rest / 190)}% 的 Claude 周套餐`)
