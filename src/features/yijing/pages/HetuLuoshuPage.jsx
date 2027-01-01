import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import QuizCard from '../components/QuizCard.jsx'
import { markRead } from '../storage.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import LearnNextLink from '../components/LearnNextLink.jsx'
import { hetuDots, LUOSHU_GRID, luoshuLines, cellDots } from '../engine/hetuLuoshu.js'

// 点:阳白阴黑
function Dot({ cx, cy, yang, r = 5 }) {
  return (
    <circle
      cx={cx} cy={cy} r={r}
      fill={yang ? 'var(--paper)' : 'var(--ink)'}
      stroke={yang ? 'var(--ink)' : 'none'}
      strokeWidth={yang ? 1 : 0}
    />
  )
}

const HETU = hetuDots()
const COMPASS = [['南', 120, -8], ['北', 120, 256], ['东', -12, 125], ['西', 252, 125]]

function HetuSvg({ highlighted }) {
  return (
    <svg viewBox="-26 -26 292 292" width="292" height="292" className="hetu-svg" role="img" aria-label="河图：一六居北在下，二七居南在上，三八居东在左，四九居西在右，五十居中">
      <rect x={-26} y={-26} width={292} height={292} fill="var(--paper-raised)" rx={4} />
      {COMPASS.map(([t, x, y]) => (
        <text key={t} x={x} y={y} textAnchor="middle" style={{ fontSize: 13, fill: 'var(--ink-soft)', fontFamily: 'var(--font-serif)' }}>{t}</text>
      ))}
      {HETU.map(({ n, yang, dots }) => (
        <g key={n} opacity={highlighted !== null && highlighted !== n ? 0.25 : 1}>
          {dots.map(([x, y]) => <Dot key={`${x},${y}`} cx={x} cy={y} yang={yang} />)}
        </g>
      ))}
    </svg>
  )
}

function LuoshuSvg({ highlighted }) {
  const SIZE = 240
  const CELL = SIZE / 3
  const highlights = {
    rows: highlighted !== null ? LUOSHU_GRID.findIndex(r => r.includes(highlighted)) : -1,
    cols: highlighted !== null ? LUOSHU_GRID[0].findIndex((_, c) => LUOSHU_GRID.some(r => r[c] === highlighted)) : -1,
  }
  return (
    <svg viewBox="0 0 240 240" width="240" height="240" className="luoshu-svg">
      <rect x={0} y={0} width={240} height={240} fill="var(--paper-raised)" rx={4} />
      {LUOSHU_GRID.map((row, ri) =>
        row.map((n, ci) => {
          const cx = ci * CELL + CELL / 2
          const cy = ri * CELL + CELL / 2
          const isHighlighted = highlighted === n || highlights.rows === ri || highlights.cols === ci
          const yang = n % 2 !== 0
          return (
            <g key={n}>
              <rect
                x={ci * CELL + 2} y={ri * CELL + 2}
                width={CELL - 4} height={CELL - 4}
                fill={isHighlighted ? 'var(--cinnabar-bg)' : 'transparent'}
                rx={2}
              />
              {cellDots(n).map(([dx, dy]) => <Dot key={`${dx},${dy}`} cx={cx + dx} cy={cy - 8 + dy} yang={yang} />)}
              <text x={cx} y={cy + 31} textAnchor="middle" style={{ fontSize: 11, fill: 'var(--ink-soft)', fontFamily: 'var(--font-serif)' }}>{n}</text>
            </g>
          )
        })
      )}
      {/* 格线 */}
      {[1, 2].map(i => (
        <g key={i}>
          <line x1={i * CELL} y1={2} x2={i * CELL} y2={238} stroke="var(--line)" strokeWidth="1" />
          <line x1={2} y1={i * CELL} x2={238} y2={i * CELL} stroke="var(--line)" strokeWidth="1" />
        </g>
      ))}
    </svg>
  )
}

export default function HetuLuoshuPage() {
  usePageTitle('河图洛书')
  const [hetuHL, setHetuHL] = useState(null)
  const [luoshuHL, setLuoshuHL] = useState(null)

  useEffect(() => { markRead('hetu-luoshu') }, [])

  const hetuCur = HETU.find(d => d.n === hetuHL)
  const luoshuRowColSum = n => {
    return luoshuLines(n).map(l => `${l.kind} ${l.nums.join(' + ')}`).join('，') + '，都是 15'
  }

  return (
    <div className="basics-page">
      <div className="basics-breadcrumb">
        <Link to="/basics" className="basics-breadcrumb__link">← 学堂</Link>
      </div>

      <section className="basics-section">
        <h2 className="basics-section__title">河图</h2>
        <div className="basics-text">
          <p>河图以黑白圆点表示一至十数：白点为奇（阳），黑点为偶（阴）。一六居北、二七居南、三八居东、四九居西、五十居中，奇偶相配，象五方五行之生成。一至五叫「生数」，画在里圈；六至十叫「成数」，画在外圈。图依古法上南下北、左东右西。</p>
          <p>《系辞》："河出图，洛出书，圣人则之。"宋以来的图书之学，多把河图与先天八卦相配；黑白点的图式本身也是到宋代才流传开的。</p>
        </div>
        <div className="hetu-container">
          <HetuSvg highlighted={hetuHL} />
          <div className="hetu-legend">
            {HETU.map(({ n, yang }) => (
              <button
                key={n}
                className={`hetu-legend__item ${hetuHL === n ? 'hetu-legend__item--active' : ''}`}
                aria-pressed={hetuHL === n}
                onMouseEnter={() => setHetuHL(n)}
                onMouseLeave={() => setHetuHL(null)}
                onFocus={() => setHetuHL(n)}
                onClick={() => setHetuHL((h) => (h === n ? null : n))}
              >
                <span className={`hetu-dot ${yang ? 'hetu-dot--yang' : 'hetu-dot--yin'}`} />
                <span>{n} — {yang ? '阳' : '阴'}</span>
              </button>
            ))}
          </div>
        </div>
        {hetuHL !== null && (
          <p className="hetu-info text-soft">
            <strong>{hetuHL}</strong> — {hetuCur.yang ? '奇数·阳' : '偶数·阴'}，{hetuCur.side === '中' ? '居中' : `居${hetuCur.side}`}，属{hetuCur.element}
          </p>
        )}
      </section>

      <section className="basics-section">
        <h2 className="basics-section__title">洛书</h2>
        <div className="basics-text">
          <p>洛书以九宫排列一至九数：戴九履一（上九下一）、左三右七、二四为肩、六八为足、五居中央。任意一行、一列或对角线之和均为十五。</p>
          <p>宋人多以洛书与后天八卦相配。点选或悬停任意格可见行列高亮。</p>
        </div>
        <div className="luoshu-container">
          <div>
            {LUOSHU_GRID.map((row, ri) => (
              <div key={ri} className="luoshu-row-hover">
                {row.map(n => (
                  <button
                    key={n}
                    className="luoshu-cell-btn"
                    onMouseEnter={() => setLuoshuHL(n)}
                    onMouseLeave={() => setLuoshuHL(null)}
                    onFocus={() => setLuoshuHL(n)}
                    onClick={() => setLuoshuHL((h) => (h === n ? null : n))}
                    aria-label={`洛书第 ${n} 格`}
                    aria-pressed={luoshuHL === n}
                  />
                ))}
              </div>
            ))}
            <LuoshuSvg highlighted={luoshuHL} />
          </div>
        </div>
        {luoshuHL !== null && (
          <p className="hetu-info text-soft">
            <strong>{luoshuHL}</strong> — {luoshuHL % 2 !== 0 ? '奇·阳' : '偶·阴'}；{luoshuRowColSum(luoshuHL)}
          </p>
        )}
      </section>

      <QuizCard topic="hetu-luoshu" />

      <div className="basics-cta">
        <p className="text-soft">接着看数怎样成卦：梅花易数另用一套「先天卦数」，由八卦的生成次序而来。</p>
        <Link to="/basics/meihua" className="btn btn--primary">学梅花易数 →</Link>
      </div>
      <LearnNextLink id="hetu-luoshu" />
    </div>
  )
}
