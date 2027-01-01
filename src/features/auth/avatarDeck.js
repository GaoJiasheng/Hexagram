// 换头像时的一副牌:先洗好,一批一批往下发,发完一整副才重洗——连着点「换一批」不会老遇到同几张。
export const BATCH = 12

export function shuffle(list, rnd = Math.random) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// 从第 at 张起发一批;剩下不够一批就重洗,新的一副里把刚看过的排到后面
export function deal(deck, at, rnd) {
  if (at + BATCH <= deck.length) return { deck, at: at + BATCH, hand: deck.slice(at, at + BATCH) }
  const rest = deck.slice(at)
  const fresh = [...rest, ...shuffle(deck.slice(0, at), rnd)]
  return { deck: fresh, at: BATCH, hand: fresh.slice(0, BATCH) }
}
