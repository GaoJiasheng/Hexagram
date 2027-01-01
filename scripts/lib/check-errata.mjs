// 勘误(/kanwu)的校验闸。数据 src/data/errata.json 是唯一一份,页面 / 首页 / 页末提示 / 订阅源都从它来。
//   · id 唯一;日期合法、不晚于今天、新的在前;组是站内真有的(或 site = 全站)
//   · 每条至少一处改动:原作 / 改为 / 依据 三样齐,原作与改为不能一样
//   · 来源只写「读者来信 / 自查」;读者同意留名的,另写 finder(勘误人,≤20 字)。邮箱一律不登(凡出现 @ 即拒)
//   · 去处 href 必须以 / 开头;能不能打开由 check-links 逐条核
import fs from 'node:fs'
import path from 'node:path'

export const DATA_PATH = 'src/data/errata.json'
export const BY = ['读者来信', '自查']
export const KINDS = ['图', '文', '底本', '数据', '功能']

export function validateErrata(data, groups, today = new Date().toLocaleDateString('sv-SE')) {
  const errs = []
  const ids = new Set()
  let last = '9999-99-99'
  for (const e of data.items || []) {
    const at = `勘误 ${e.id || '(无 id)'}`
    if (!/^[a-z0-9-]+$/.test(e.id || '')) errs.push(`${at}: id 只用小写字母、数字、连字符`)
    if (ids.has(e.id)) errs.push(`${at}: id 重复`)
    ids.add(e.id)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '') || Number.isNaN(Date.parse(e.date))) errs.push(`${at}: 日期不合法`)
    else if (e.date > today) errs.push(`${at}: 日期晚于今天`)
    if (e.date > last) errs.push(`${at}: 新的要排在前面`)
    last = e.date
    if (e.group !== 'site' && !groups.has(e.group)) errs.push(`${at}: 没有「${e.group}」这一组`)
    if (!BY.includes(e.by)) errs.push(`${at}: 来源只能是 ${BY.join(' / ')}`)
    if (e.finder !== undefined) {
      if (e.by !== '读者来信') errs.push(`${at}: 勘误人只用在「读者来信」的条目上`)
      if (typeof e.finder !== 'string' || !e.finder.trim() || e.finder.length > 20) errs.push(`${at}: 勘误人要写 1–20 字`)
      if (/\d{6,}/.test(e.finder)) errs.push(`${at}: 勘误人像是号码,不登`)
    }
    if (!KINDS.includes(e.kind)) errs.push(`${at}: 类别只能是 ${KINDS.join(' / ')}`)
    if (!e.where) errs.push(`${at}: 缺「在哪里」`)
    if (!/^\/[^\s]*$/.test(e.href || '')) errs.push(`${at}: href 要以 / 开头`)
    if (!e.fixes?.length && !e.note) errs.push(`${at}: 没写改了什么`)
    for (const f of e.fixes || []) {
      if (!f.was || !f.now || !f.why) errs.push(`${at}: 「原作 / 改为 / 依据」要写全`)
      else if (f.was === f.now) errs.push(`${at}: 原作与改为一样`)
      for (const k of ['was', 'now', 'why']) if ((f[k] || '').length > 160) errs.push(`${at}: 「${k}」太长(${f[k].length} 字,限 160)`)
    }
    if (/[@＠]/.test(JSON.stringify(e))) errs.push(`${at}: 不登读者的邮箱(出现了 @)`)
  }
  return errs
}

export default function check({ ROOT, err, info }) {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, DATA_PATH), 'utf8'))
  const groups = new Set(fs.readdirSync(path.join(ROOT, 'src/data')).filter((d) => d === 'yijing' || fs.existsSync(path.join(ROOT, 'src/data', d, 'texts.json'))))
  validateErrata(data, groups).forEach(err)
  info(`勘误: ${data.items.length} 条,${data.items.reduce((n, e) => n + (e.fixes?.length || 0), 0)} 处改动,最近 ${data.items[0]?.date}`)
}
