// 河图、洛书的数与方位。图上每个点都由这里的数据推出,页面不另写坐标。
// 方位一律「上南下北、左东右西」(与八卦方位图同一张 DIRECTION_ANGLE)。
import { DIRECTION_ANGLE } from './baguaTree.js'

// 生数在内、成数在外:一六居北、二七居南、三八居东、四九居西、五十居中
export const HETU_PAIRS = [
  { side: '北', inner: 1, outer: 6, element: '水' },
  { side: '南', inner: 2, outer: 7, element: '火' },
  { side: '东', inner: 3, outer: 8, element: '木' },
  { side: '西', inner: 4, outer: 9, element: '金' },
  { side: '中', inner: 5, outer: 10, element: '土' },
]

const C = 120
const GAP = 13
const INNER_R = 66
const OUTER_R = 92
const line = (n) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * GAP)

/** 河图十数 → [{ n, yang, side, element, dots: [[x, y]] }],按 1–10 排 */
export function hetuDots() {
  const out = []
  for (const { side, inner, outer, element } of HETU_PAIRS) {
    if (side === '中') {
      // 五居正中作十字,十分作上下两个五
      out.push({ n: inner, side, element, dots: [[C, C], [C - GAP, C], [C + GAP, C], [C, C - GAP], [C, C + GAP]] })
      out.push({ n: outer, side, element, dots: [...line(5).map((d) => [C + d, C - 36]), ...line(5).map((d) => [C + d, C + 36])] })
      continue
    }
    const rad = (DIRECTION_ANGLE[side] * Math.PI) / 180
    const ux = Math.round(Math.cos(rad)); const uy = Math.round(Math.sin(rad))
    for (const [n, r] of [[inner, INNER_R], [outer, OUTER_R]]) {
      // 南北两侧横排,东西两侧竖排
      out.push({ n, side, element, dots: line(n).map((d) => (ux === 0 ? [C + d, C + uy * r] : [C + ux * r, C + d])) })
    }
  }
  return out.map((x) => ({ ...x, yang: x.n % 2 === 1 })).sort((a, b) => a.n - b.n)
}

// 洛书九宫:戴九履一、左三右七、二四为肩、六八为足、五居中(第 0 行在上 = 南)
export const LUOSHU_GRID = [
  [4, 9, 2],
  [3, 5, 7],
  [8, 1, 6],
]

/** 过某数的各条线(行、列、对角)→ [{ kind, nums }];四正之数没有对角线 */
export function luoshuLines(n) {
  const r = LUOSHU_GRID.findIndex((row) => row.includes(n))
  const c = LUOSHU_GRID[r].indexOf(n)
  const out = [{ kind: '横', nums: LUOSHU_GRID[r] }, { kind: '竖', nums: LUOSHU_GRID.map((row) => row[c]) }]
  if (r === c) out.push({ kind: '斜', nums: [0, 1, 2].map((i) => LUOSHU_GRID[i][i]) })
  if (r + c === 2) out.push({ kind: '斜', nums: [0, 1, 2].map((i) => LUOSHU_GRID[i][2 - i]) })
  return out
}

// 一格里 n 个点分几排:不出格
const ROWS = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [2, 1, 2], 6: [3, 3], 7: [3, 1, 3], 8: [3, 2, 3], 9: [3, 3, 3] }
export function cellDots(n, gap = GAP) {
  const rows = ROWS[n]
  return rows.flatMap((k, i) => Array.from({ length: k }, (_, j) => [(j - (k - 1) / 2) * gap, (i - (rows.length - 1) / 2) * gap]))
}
