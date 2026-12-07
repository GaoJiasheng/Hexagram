// 换标层(2026-12-07,古文观止):维基卷页《古文观止》第 36–174 篇里 117 篇(课本篇除外)通篇以「、」代逗号——
// 一个「，」都没有,「曰、」「也、」「乎、」一律是顿号。标点是编辑内容(与 mingli 断句层同理),底本仍是管线生成物、
// 一字不改;订正后的段文另存 scripts/authored/<corpus>-punct.json(书 → 章号 → 该章全部段的订正文本)。
//
// 与 punct-layer(四库白文**加**标点)不同,这里只许**一字换一字**,三条闸,任一不中即整章报错(fetch-corpus 构建失败):
//   ① 只动底本当前是「、」的位置(其余每个字符逐位相等)
//   ② 只换成 SWAP_TO 里的标点
//   ③ 去标点后与底本逐字相等(①② 已蕴含,仍单独核一遍,防将来改闸时漏掉)
// 因为一字换一字、长度不变,下游各层(锚注 term、详注 k、读法 k、白话引文…)可按位置同步(scripts/guwen-punct-sync.mjs)。
//
// 比对按**整章拼接**做,再按底本的段界切回:管线的长段分段(splitLongParas)将来若挪了段界、字不变,订正照样落得上。
import { core } from './punct-layer.mjs'

export const SWAP_FROM = '、'
export const SWAP_TO = '，：；。？！、'

/**
 * 把订正后的整章段文落到底本段上。
 * @param {string[]} baseParas 底本该章各段原文
 * @param {string[]} fixedParas 订正层该章各段(须覆盖全章,段界可与底本不同)
 * @returns {{ paras?: string[], changed: number, errors: string[] }}
 */
export function applySwap(baseParas, fixedParas) {
  const errors = []
  if (!Array.isArray(fixedParas) || fixedParas.some((p) => typeof p !== 'string')) {
    return { changed: 0, errors: ['订正层须为整章段文数组(不许留 null)'] }
  }
  const base = baseParas.join('')
  const fixed = fixedParas.join('')
  // 下标一律按 UTF-16 码元:含 BMP 外字时与字数不同,但一字换一字仍逐码元相等,逐位比较照样成立
  if (base.length !== fixed.length) {
    errors.push(`长度不等(底本 ${base.length}、订正 ${fixed.length})`)
    return { changed: 0, errors }
  }
  let changed = 0
  for (let i = 0; i < base.length; i++) {
    if (base[i] === fixed[i]) continue
    const ctx = base.slice(Math.max(0, i - 6), i + 7)
    if (base[i] !== SWAP_FROM) { errors.push(`第 ${i} 字底本是「${base[i]}」不是「、」(…${ctx}…)`); continue }
    if (!SWAP_TO.includes(fixed[i])) { errors.push(`第 ${i} 字换成了「${fixed[i]}」,不在许可集「${SWAP_TO}」(…${ctx}…)`); continue }
    changed++
  }
  if (core(base) !== core(fixed)) errors.push('去标点后与底本不等')
  if (errors.length) return { changed: 0, errors }
  // 按底本段界切回
  const paras = []
  let at = 0
  for (const p of baseParas) { paras.push(fixed.slice(at, at + p.length)); at += p.length }
  return { paras, changed, errors }
}

/** 逐位列出两份等长文本的差异:[{i, from, to}](i 为整章拼接下标)。 */
export function swapDiff(baseText, fixedText) {
  const out = []
  for (let i = 0; i < baseText.length; i++) if (baseText[i] !== fixedText[i]) out.push({ i, from: baseText[i], to: fixedText[i] })
  return out
}
