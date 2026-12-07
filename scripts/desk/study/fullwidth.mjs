// 读法包我方文字的半角标点 → 全角(派生脚本写盘前过一遍;2026-12-07 第一轮复走:周易 72 处、庄子 32 处)。
// 只换紧挨汉字或中文标点的 , ; : ? ! ( );落点的 k、卡引文 q、成语出处 from、证据 quote 是原文 / 导读的精确子串,不动。
const MAP = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！', '(': '（', ')': '）' }
const CJK = /[\p{Script=Han}　-〿＀-￯「」『』《》]/u
const SKIP_KEYS = new Set(['k', 'q', 'from', 'quote', 'o'])

export function fullwidth(t) {
  if (typeof t !== 'string') return t
  const cs = [...t]
  return cs.map((c, i) => (MAP[c] && ((i > 0 && CJK.test(cs[i - 1])) || (i + 1 < cs.length && CJK.test(cs[i + 1]))) ? MAP[c] : c)).join('')
}

// 深走一遍,返回新对象;SKIP_KEYS 下的字符串原样保留
export function widenNotes(v, key = '') {
  if (typeof v === 'string') return SKIP_KEYS.has(key) ? v : fullwidth(v)
  if (Array.isArray(v)) return v.map((x) => widenNotes(x, key))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, widenNotes(x, k)]))
  return v
}
