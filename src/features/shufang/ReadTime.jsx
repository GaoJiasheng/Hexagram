import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getReadDays, getReadRecent } from '../yijing/storage.js'
import { computeStats, fmtSec, READ_STATS_NOTE, WINDOWS } from '../reading/readStats.js'
import ReadHeatmap from '../reading/ReadHeatmap.jsx'
import { accentVar } from './books.js'

// 「我的书房」里的「读了多久」(原研读统计页 /stats,2027-01-01 owner 定并进书房)。
// 全部从本机 readDays / readRecent 算(登录后 readDays 随云同步跨设备合并),不向服务端另发请求。
const RECENT = 5

function timeLabel(ms) {
  const d = new Date(ms)
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return d.toDateString() === new Date().toDateString() ? `今天 ${hm}` : `${d.getMonth() + 1}/${d.getDate()} ${hm}`
}

export default function ReadTime({ shared }) {
  const [win, setWin] = useState('d7')
  const [allRecent, setAllRecent] = useState(false)
  const stats = useMemo(() => computeStats(getReadDays(), getReadRecent()), [])
  if (!stats.windows.all.sec) return null
  const w = stats.windows[win]
  const recent = allRecent ? stats.recent.slice(0, 30) : stats.recent.slice(0, RECENT)
  return (
    <section id="shichang" className="shufang-time" aria-label="读了多久">
      <div className="shufang-time__head">
        <h2 className="shufang__h2">读了多久</h2>
        <div className="shufang-time__wins" role="group" aria-label="时间范围">
          {WINDOWS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={win === id} onClick={() => setWin(id)}>{label}</button>
          ))}
        </div>
      </div>
      {w.sec > 0 ? (
          <p className="shufang-time__sum">
            <strong>{fmtSec(w.sec)}</strong>
            <span>翻过 {w.books} 部 {w.chapters} 章，{w.n} 次，平均每次 {fmtSec(w.avg)}</span>
          </p>
      ) : <p className="shufang-time__none">这段时间没有翻书。</p>}

      <h3 className="shufang-time__sub">近一年</h3>
      <ReadHeatmap heat={stats.heat} />

      <div className="shufang-time__cols">
        {w.top.length > 0 && (
          <div>
            <h3 className="shufang-time__sub">读得多的</h3>
            <ol className="shufang-time__books">
              {w.top.map((b) => (
                <li key={`${b.corpus}/${b.slug}`} style={{ '--accent': accentVar(b.corpus), '--w': b.sec / w.top[0].sec }}>
                  {b.href ? <Link to={b.href}>{b.title}</Link> : <span>{b.title}</span>}
                  <span>{fmtSec(b.sec)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {recent.length > 0 && (
          <div>
            <h3 className="shufang-time__sub">最近看过</h3>
            <ul className="shufang-time__recent">
              {recent.map((r) => (
                <li key={r.id}>
                  <Link to={r.href || '/'}>
                    <span>{r.title}{r.ch === 'daodu' ? ' · 导读' : r.ch ? ` · 第 ${r.ch} ${r.unit}` : ''}</span>
                    <span>{timeLabel(r.t)} · {fmtSec(r.sec)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {stats.recent.length > RECENT && <button type="button" className="btn-text" onClick={() => setAllRecent(!allRecent)}>{allRecent ? '收起' : '看更早的'}</button>}
          </div>
        )}
      </div>
      <p className="shufang-time__note">{READ_STATS_NOTE}{shared === false ? '你已关掉「把我的研读时长计入账号」，这里只有本机的记录。' : '不想计入账号，可以在设置里关掉，关了只留在本机。'}</p>
    </section>
  )
}
