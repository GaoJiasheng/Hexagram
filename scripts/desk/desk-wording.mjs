// 站内延伸(src/data/<组>/yanyi.json)搬进书桌内容包时的改口——与 build-study-assets 的 webWording(书桌 → 网站)方向相反。
// 延伸是给网站写的,个别句子指向书桌里没有的东西:「本站佛组《坛经》及「顿与渐」一辩可以参看」(天隐子;书桌没有争鸣)。
// 这类「去看站内某一辩」的句子在书桌包里整句去掉;真源与网站不动。(2026-12-07 第一轮复走)
const SITE_ONLY = /一辩|争鸣/
const POINTER = /参看|可看|对读|互参|并看/
const SENT = /[^。！？]*[。！？]?/gu

/** 一段延伸 → 书桌用的这一段(去掉指向站内争鸣的句子;整段只剩空白则返回空串)。 */
export function deskYanyiPara(t) {
  if (typeof t !== 'string' || !SITE_ONLY.test(t)) return t
  return (t.match(SENT) || []).filter((s) => s && !(SITE_ONLY.test(s) && POINTER.test(s))).join('').trim()
}

/** 一章的延伸(段数组)→ 书桌用的(空段去掉)。 */
export function deskYanyi(paras) {
  return (paras || []).map(deskYanyiPara).filter((x) => typeof x !== 'string' || x.trim())
}
