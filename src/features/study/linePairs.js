// 分行读(读法包 parallel 的章一句一行)里的对句两栏:把一段切出的各行排成「单行」与「对句」两种块。
// 纯函数,渲染在 AnnotatedText / ClassicText(pairs 时)。窄处(容器窄于约 26 字)由 CSS 退回一句一行,DOM 次序即阅读次序。
// 规则(只看字数,不看词义;拿不准就不配):
//   ① 句:到句末标点(。；！？)为止的几行。相邻两句行数相同、逐行字数一样 → 两句左右对齐成两栏
//      (「道可道，非常道；」|「名可名，非常名。」,「无名，天地之始；」|「有名，万物之母。」)。一句至多 4 行,太长的不配。
//   ② 一句里头:相邻两行字数一样(≥ 2 字)→ 这两行左右并排(「知者不言，」|「言者不知。」),连着一串的两两配,落单的照常单行。
// 全角标点一律写转义(CLAUDE.md 数据规则 4)。

const MAJOR = new Set(['。', '；', '！', '？']) // 。；！？
const CLOSERS = new Set(['」', '』', '”', '’', '）', ')', '】'])
const isMark = (c) => /[\p{P}\p{S}\s]/u.test(c)
/** 一行的字数(不算标点、空白)。 */
export const lineLen = (s) => [...String(s)].filter((c) => !isMark(c)).length
const endsMajor = (s) => {
  const cs = [...String(s).trim()]
  for (let i = cs.length - 1; i >= 0; i--) if (!CLOSERS.has(cs[i])) return MAJOR.has(cs[i])
  return false
}
export const PAIR_MAX_LINES = 4

/**
 * lines:各行原文(字符串数组)。返回块数组:{ line: i } 单行,或 { pair: [[左栏行号…], [右栏行号…]] }(两栏行数相同)。
 * 行号即 lines 的下标,块按原次序排,行号连续不漏。
 */
export function pairLines(lines) {
  const n = lines.length
  const len = lines.map(lineLen)
  // 句:[起, 止)
  const units = []
  let s = 0
  for (let i = 0; i < n; i++) if (endsMajor(lines[i]) || i === n - 1) { units.push([s, i + 1]); s = i + 1 }
  const profile = ([a, b]) => len.slice(a, b).join(',')
  const out = []
  const inner = ([a, b]) => {
    let i = a
    while (i < b) {
      if (i + 1 < b && len[i] >= 2 && len[i] === len[i + 1]) { out.push({ pair: [[i], [i + 1]] }); i += 2 } else { out.push({ line: i }); i++ }
    }
  }
  for (let u = 0; u < units.length; u++) {
    const A = units[u], B = units[u + 1]
    const k = A[1] - A[0]
    if (B && k <= PAIR_MAX_LINES && k === B[1] - B[0] && profile(A) === profile(B) && len.slice(A[0], A[1]).every((x) => x >= 2)) {
      out.push({ pair: [range(A), range(B)] })
      u++
      continue
    }
    inner(A)
  }
  return out
}
const range = ([a, b]) => Array.from({ length: b - a }, (_, i) => a + i)
