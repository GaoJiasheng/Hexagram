// 新书译注延的弯引号 → 直角引号(站规)。用法:node scripts/normalize-new-quotes.mjs ru/liji fo/baiyujing …;改真源(authored 译文)、锚注、延伸,不动原文与断句层。
import fs from 'node:fs'
const Q = { '“': '「', '”': '」', '‘': '『', '’': '』' }
let n = 0
const fix = (v) => typeof v === 'string' ? v.replace(/[“”‘’]/g, (c) => (n++, Q[c])) : Array.isArray(v) ? v.map(fix) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'term' ? x : fix(x)])) : v
for (const a of process.argv.slice(2)) {
  const [c, s] = a.split('/')
  n = 0
  const files = [[`scripts/authored/${c}-translations.json`, true], [`src/data/${c}/zhushi-anchored/${s}.json`, false], [`src/data/${c}/yanyi.json`, true]]
  for (const [f, sub] of files) {
    if (!fs.existsSync(f)) { console.log('  缺', f); continue }
    const raw = fs.readFileSync(f, 'utf8'), d = JSON.parse(raw), before = n
    const o = sub ? { ...d, [s]: fix(d[s]) } : fix(d)
    if (n > before) fs.writeFileSync(f, JSON.stringify(o, null, raw.match(/^[[{]\n( *)/)?.[1].length ?? 0) + (raw.endsWith('\n') ? '\n' : ''))
  }
  console.log(a, '换', n)
}
