// 原文层半角标点 → 全角(2026-12-07)。fetch-corpus / fetch-dao 的书配置 `widenPunct` 共用。
//
// 维基文库各页的录入者偶尔混用半角:「何谓也?」「法曰太过; 减者」、长短经夹注「(议曰：…)」与「（…）」混排、
// 庄子校勘记号「(毫)[豪]」、颜氏家训组字「(土发)」……这些都是标点 / 括号的**形态**,不是字:只改半角为全角、一字换一字,
// 不增删任何汉字。各书只开自己确实有的那几个符号(配置里列出),免得误伤书里本该半角的东西(拼音注「(jian)」之类)。
//
// spec:
//   字符串 —— 要转的半角符号集合,按 STD 换成对应全角,如 '?()'
//   对象   —— 自定义映射 {半角串: 全角串},键可多字(「:;」→「；」这类录入残留的双标点),长键优先
// 护栏:符号紧挨 ASCII 字母数字(前一字或后一字)的不动——那是英文 / 拼音 / 编号,不是中文标点;
// 转换后若紧跟一个半角空格、空格后又是中文,空格一并去掉(「太过; 减者」→「太过；减者」)。
export const STD = { ',': '，', '?': '？', ';': '；', ':': '：', '!': '！', '.': '。', '(': '（', ')': '）', '[': '［', ']': '］' }
const ASCII_AN = /[A-Za-z0-9]/
const ASCII = /[\x00-\x7f]/

export function specMap(spec) {
  if (typeof spec === 'string') {
    const m = {}
    for (const c of spec) {
      if (!STD[c]) throw new Error(`widenPunct: 不认识的半角符号「${c}」`)
      m[c] = STD[c]
    }
    return m
  }
  return spec
}

// 半角双引号「"」不能逐字换:段内按出现次序两两配成「」(所在处已在「」之内则配『』,书里引号本就用直角引号);
// 段内个数为奇数的整段不动、记入 skipped。spec 里写 '"' 即开启。
function pairQuotes(text, skipped) {
  const k = text.split('"').length - 1
  if (!k) return { text, n: 0 }
  if (k % 2) { skipped.push(text.slice(0, 24) + '…(半角引号个数为奇数)'); return { text, n: 0 } }
  let out = '', depth = 0, open = false, inner = false
  for (const c of text) {
    if (c === '"') {
      if (!open) { inner = depth > 0; out += inner ? '『' : '「'; open = true } else { out += inner ? '』' : '」'; open = false }
      continue
    }
    if (c === '「') depth++
    else if (c === '」' && depth > 0) depth--
    out += c
  }
  return { text: out, n: k }
}

/** @returns {{ text: string, n: number, skipped: string[] }} */
export function widenPunct(text, spec) {
  if (typeof spec === 'string' && spec.includes('"')) {
    const skipped = []
    const q = pairQuotes(text, skipped)
    const rest = spec.replaceAll('"', '')
    const r = rest ? widenPunct(q.text, rest) : { text: q.text, n: 0, skipped: [] }
    return { text: r.text, n: q.n + r.n, skipped: [...skipped, ...r.skipped] }
  }
  const map = specMap(spec)
  const keys = Object.keys(map).sort((a, b) => b.length - a.length)
  let out = ''
  let n = 0
  const skipped = []
  for (let i = 0; i < text.length;) {
    const k = keys.find((x) => text.startsWith(x, i))
    if (k) {
      const j = i + k.length
      const eatSpace = text[j] === ' ' && j + 1 < text.length && !ASCII.test(text[j + 1])
      const prev = text[i - 1] ?? ''
      const next = eatSpace ? text[j + 1] : (text[j] ?? '')
      if (!ASCII_AN.test(prev) && !ASCII_AN.test(next)) {
        out += map[k]
        n++
        i = j + (eatSpace ? 1 : 0)
        continue
      }
      skipped.push(text.slice(Math.max(0, i - 6), j + 6))
    }
    out += text[i]
    i++
  }
  return { text: out, n, skipped }
}
