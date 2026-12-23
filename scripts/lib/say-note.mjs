// 按人汇读每条的小标:问 / 答 / 言。只凭原文用字与标点判,判不出一律「言」(2026-12-24 以前按段内先后猜,答话常被标成「问」)
//   says = [{ who, k }],text = 段原文 → 与 says 等长的小标数组
const ASK = /问|請問|请问/
const ANS = /答|对曰|应曰|应之曰|對曰/
export function sayNotes(says, text) {
  const pos = []
  let from = 0
  for (const s of says) { let p = text.indexOf(s.k, from); if (p < 0) p = text.indexOf(s.k); pos.push(p); if (p >= 0) from = p + s.k.length }
  const out = []
  says.forEach((s, i) => {
    if (ASK.test(s.k) && !ANS.test(s.k)) return out.push('问')
    const next = says.findIndex((x, j) => j > i && pos[j] > pos[i])
    const said = pos[i] < 0 ? '' : text.slice(pos[i] + s.k.length, next > 0 ? pos[next] : undefined)
    if (/^[：:，,]?[「『“]*(敢问|请问)/.test(said)) return out.push('问')
    if (ANS.test(s.k)) return out.push('答')
    // 说完停在问号上、紧接着换人说话 = 发问
    const asks = next > 0 && says[next].who !== s.who && /[？?][」』”’\s]*[^。！；？「『]{0,12}$/.test(said)
    if (asks) return out.push('问')
    out.push(i > 0 && out[i - 1] === '问' && says[i - 1].who !== s.who ? '答' : '言')
  })
  return out
}
