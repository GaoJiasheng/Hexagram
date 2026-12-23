// 段首表分段(2026-12-23,礼记选 / 百喻经 / 抱朴子)。
//
// 有的底本录文的段界不是文义段:礼记各篇一两千字才断一次、断处是录入者随手所分;百喻经照大正藏版行,一行一段。
// 译文 / 注疏 / 白话 / 收藏都按段号索引,所以在入库之前先把段界定好:把该章各段首尾相接还原成一整篇,
// 再在「段首表」列出的每一处之前切开。**只切不改字**(拼回去与切之前逐字相等,此处自查)。
//
// 表的形状:{ [章号]: [第二段段首, 第三段段首, …] }(首段不必写)。段首是该处原文的开头几个字(含标点),
// 从上一刀之后往后找第一处;找不到即报错。章号不在表里的章不动。
export function applyParaBreaks(chapters, table, label, errors) {
  let n = 0
  for (const [no, heads] of Object.entries(table)) {
    if (no.startsWith('_')) continue
    const c = chapters.find((x) => String(x.no) === no)
    if (!c) { errors.push(`${label}: 段首表第 ${no} 章不存在`); continue }
    const whole = c.paragraphs.map((p) => p.original).join('')
    const cuts = [0]
    let bad = false
    for (const h of heads) {
      const at = whole.indexOf(h, cuts.at(-1) + 1)
      if (at < 0) { errors.push(`${label} 第 ${no} 章: 段首「${h}」找不到(或次序不对)`); bad = true; break }
      cuts.push(at)
    }
    if (bad) continue
    c.paragraphs = cuts.map((a, i) => ({ original: whole.slice(a, cuts[i + 1]).trim(), translation: null }))
    n += cuts.length
  }
  return n
}

// 过长的段按句末标点攒成 ≤N 字的几段(与 fetch-corpus 的 splitLongParas 同一做法,供 fetch-dao 用;那边另有 splitPins)。
// 按「字」计长,不按 UTF-16 码元,免得扩展区字换形时段界跟着挪。末块太短(< N/5)就并回前一块。
export function splitLong(chapters, N) {
  let n = 0
  for (const c of chapters) {
    c.paragraphs = c.paragraphs.flatMap((p) => {
      if ([...p.original].length <= N) return [p]
      const sents = p.original.match(/[^。！？]*[。！？]+[」』”’）]*|[^。！？]+$/g) || [p.original]
      const chunks = []
      let cur = ''
      for (const s of sents) {
        if (cur && [...cur].length + [...s].length > N) { chunks.push(cur); cur = '' }
        cur += s
      }
      if (cur) {
        if (chunks.length && [...cur].length < N / 5) chunks[chunks.length - 1] += cur
        else chunks.push(cur)
      }
      if (chunks.length > 1) n++
      return chunks.map((t) => ({ ...p, original: t }))
    })
  }
  return n
}
