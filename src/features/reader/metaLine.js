// 书页 / 单页长经页头那一行「别名 · 时代 · 撰人」。texts.json 里时代与撰人有时写重了:
//   金刚经「姚秦·鸠摩罗什译」+「鸠摩罗什译」、心经「唐·玄奘译」+「玄奘译」→ 撰人已在时代里,不再出一遍;
//   坐忘论「唐」+「唐·司马承祯撰」、天隐子「唐」+「旧题唐·司马承祯撰」→ 时代已在撰人里,不再出一遍。
// 只去这两种明摆着的重复(菜根谭「明」+「洪应明」之类字面碰巧相含的不动)。
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function metaLine(alias, era, attribution) {
  let e = String(era || '').trim()
  let a = String(attribution || '').trim()
  if (e && a && e.endsWith(a)) a = ''
  else if (e && a && new RegExp(`^(旧题|传|托名)?${esc(e)}\\s*·`).test(a)) e = ''
  return [alias, e, a].filter(Boolean).join(' · ')
}
