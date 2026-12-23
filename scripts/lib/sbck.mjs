// 「四部叢刊本」扫描校对页(Page:Sibu Congkan….djvu/n)→ 段落(2026-12-23,象山语录)。
//
// 这类页是按版面录的:一栏一行、行间空一行,每满行恰 20 字;一条语录写完另起一栏,或在同一栏里用「○」隔开下一条。
// 故段界两条:①「○」;② 不满 20 字的栏即一条之末。恰好写满 20 字收尾的条目版面上看不出段界,会与下一条连成一段
// (象山语录拿四庫本的分条逐条对过,没有漏切的)。只切段,不增删一字。
// 模板:{{SKchar|编号}} 查 Module:SKchar 还原(与 fetch-corpus 的 skqsTransform 同表,由调用方传 resolve);
// {{雙行註文|甲|乙}} 多是刻工为挤进一栏把行末几字排成双行小字(「非微{{…|乎|也}}」),也有真夹注,一律照录甲乙连读。

export const sbckPages = (spec) => {
  const out = []
  for (let i = spec.from; i <= spec.to; i++) out.push(`Page:${spec.index}/${i}`)
  return out
}

const FULL = 20

/** @returns {string[]} 每项一段(未繁转简) */
export function parseSbck(wikitexts, { resolve, dropLineRe }) {
  const lines = wikitexts.flatMap((w) => w
    .replace(/<noinclude>[\s\S]*?<\/noinclude>/g, '\n')
    .replace(/\{\{SKchar\|(\d+)[^{}]*\}\}/g, (_, id) => resolve(id))
    .split('\n').map((l) => l.trimEnd()).filter((l) => l.trim()))
  const paras = []
  let cur = ''
  const flush = () => { if (cur) paras.push(cur); cur = '' }
  for (const raw of lines) {
    const width = [...raw.replace(/\{\{雙行註文\|([^{}|]*)\|?([^{}|]*)\}\}/g, (_, a, b) => ([...a].length >= [...b].length ? a : b))].length
    const line = raw.replace(/\{\{雙行註文\|([^{}|]*)\|?([^{}|]*)\}\}/g, '$1$2')
    if (/^\s/.test(line)) flush()                              // 缩进行(卷题、「右门人某某所录」)自成一段
    const text = line.trim()
    if (dropLineRe && dropLineRe.test(text)) { flush(); continue }
    const parts = text.split('○')
    parts.forEach((p, i) => { if (i) flush(); cur += p })
    if (width < FULL || /^\s/.test(line)) flush()
  }
  flush()
  return paras
}
