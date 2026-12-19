// 书桌沉浸阅读的切句 / 切屏规则——与 apps/desk/Desk/Reader/Zen/ZenDeck.swift 逐条一致(改一边必须改另一边)。
// 偏移一律是 UTF-16 码元(JS 字符串下标 = NSString 下标)。
export const SPLIT_OVER = 80, MIN_CHUNK = 18, MAX_CHUNK = 120, TAIL_MERGE = 10
const ENDS = new Set(['。', '！', '？', '；'])
const CLOSERS = new Set(['」', '』', '”', '’', '）', ')', '】', '》'])
/** 只数字(汉字、字母、数字;不数标点与空白)。 */
export const han = (s) => { let n = 0; for (const c of s) if (/[\p{L}\p{N}]/u.test(c)) n++; return n }
/** 按句末切成句:[[from, to)…],首尾相接、覆盖全文;只有标点的零头并进上一句。 */
export function sentences(s) {
  const out = []; let start = 0, cut = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (cut && !CLOSERS.has(c)) { out.push([start, i]); start = i; cut = false }
    if (ENDS.has(c)) cut = true
  }
  if (start < s.length) out.push([start, s.length])
  const merged = []
  for (const r of out) {
    if (merged.length && han(s.slice(r[0], r[1])) === 0) merged[merged.length - 1] = [merged[merged.length - 1][0], r[1]]
    else merged.push(r)
  }
  return merged
}
/** 一段长文切成几屏:每屏是连着的几句(句下标闭区间 [lo, hi])。 */
export function chunks(o, ss = sentences(o)) {
  const counts = ss.map(([a, b]) => han(o.slice(a, b)))
  const out = []; let from = 0, n = 0
  counts.forEach((h, i) => {
    if (i > from && (n >= MIN_CHUNK || n + h > MAX_CHUNK)) { out.push([from, i - 1]); from = i; n = 0 }
    n += h
  })
  if (from < counts.length) {
    if (n < TAIL_MERGE && out.length) out[out.length - 1][1] = counts.length - 1
    else out.push([from, counts.length - 1])
  }
  return out
}
/** 沉浸阅读会切开、而译文句数对不上(要靠 ta 逐句配)的段。 */
export function needsAlign(o, t) {
  if (!o || !t || han(o) <= SPLIT_OVER) return false
  const ss = sentences(o)
  if (chunks(o, ss).length < 2) return false
  return sentences(t).length !== ss.length
}
/** ta(各句译文的切点,长度 = 句数 - 1)合不合用:递增、在译文内、每截有字。 */
export function validTa(o, t, ta) {
  const n = sentences(o).length
  if (!Array.isArray(ta) || ta.length !== n - 1) return false
  let prev = 0
  for (const c of [...ta, t.length]) {
    if (!Number.isInteger(c) || c <= prev || c > t.length || han(t.slice(prev, c)) === 0) return false
    prev = c
  }
  return true
}
