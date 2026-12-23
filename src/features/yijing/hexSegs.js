// 一卦在「观象 · 书桌」里的分段:第 i 项 = 书桌段下标 i(划线记录的 seg)。
// 次序同 scripts/build-desk-packs.mjs 的 buildYijing 与 scripts/lib/xiangzhu.mjs 的 hexParts:
//   卦辞 → 彖 → 大象 → 六爻(爻辞、小象相间)→ 用九 / 用六 + 小象(乾坤)→ 文言逐段。原文缺的部位不列。
// 部位键同详注(judgment / tuan / daxiang / l1 / x1 … / use / xuse / w0 …)。
// 书桌那边段文字就是该部位的 original,爻题(「初九」)是另放的签、不拼进段里,故页面取字与书桌段文字偏移一致;
// hexHighlights.test.jsx 渲染 64 卦的整页,对着 public/desk/v1 的包逐段核。
export function hexSegs(hex) {
  const out = []
  const add = (part, node) => {
    if (typeof node?.original === 'string' && node.original) out.push({ part, original: node.original, translation: node.translation || '' })
  }
  if (!hex) return out
  add('judgment', hex.judgment)
  add('tuan', hex.tuan)
  add('daxiang', hex.daxiang)
  ;(hex.lines || []).forEach((ln, i) => { add(`l${i + 1}`, ln); add(`x${i + 1}`, ln.xiaoxiang) })
  add('use', hex.extra?.use)
  add('xuse', hex.extra?.use?.xiaoxiang)
  ;(hex.extra?.wenyan || []).forEach((p, i) => add(`w${i}`, p))
  return out
}
