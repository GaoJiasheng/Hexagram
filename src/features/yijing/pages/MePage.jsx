import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import EmptyState from '../components/EmptyState.jsx'
import { getDivinations, getDivinationsRaw, deleteDivination, saveDivinations, setDivinationOutcome, getProgress } from '../storage.js'
import { getHexagram } from '../data.js'
import { lineTitle } from '../engine/transforms.js'
import { LEARN_TOPICS, topicStatus } from '../learnTopics.js'
import { usePageTitle } from '../hooks/usePageTitle.js'

// 验占结论(v10 §2)
const VERDICTS = [
  ['ying', '应验'],
  ['partial', '部分'],
  ['bu', '未应'],
]
const VERDICT_LABEL = Object.fromEntries(VERDICTS)

// 单条占例的验占回填编辑器
function OutcomeEditor({ div, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [verdict, setVerdict] = useState(div.outcome?.verdict || '')
  const [note, setNote] = useState(div.outcome?.note || '')

  function save() {
    if (!verdict) return
    setDivinationOutcome(div.id, verdict, note.trim())
    setEditing(false)
    onSaved()
  }

  if (!editing) {
    return div.outcome ? (
      <div className="div-outcome">
        <span className={`div-outcome__badge div-outcome__badge--${div.outcome.verdict}`}>{VERDICT_LABEL[div.outcome.verdict]}</span>
        {div.outcome.note && <span className="div-outcome__note">{div.outcome.note}</span>}
        <button className="btn-text" onClick={() => setEditing(true)}>改</button>
      </div>
    ) : (
      <div className="div-outcome">
        <span className="div-outcome__badge div-outcome__badge--pending">待验</span>
        <button className="btn-text" onClick={() => setEditing(true)}>回填应验</button>
      </div>
    )
  }

  return (
    <div className="div-outcome div-outcome--editing">
      <div className="seg-control">
        {VERDICTS.map(([v, l]) => (
          <button key={v} className={`seg-btn ${verdict === v ? 'seg-btn--active' : ''}`} onClick={() => setVerdict(v)}>{l}</button>
        ))}
      </div>
      <input
        className="div-outcome__input"
        value={note}
        onChange={e => setNote(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') save() }}
        placeholder="一句复盘(可空)"
        maxLength={60}
      />
      <button className="btn-text" onClick={save} disabled={!verdict}>存</button>
      <button className="btn-text" onClick={() => setEditing(false)}>取消</button>
    </div>
  )
}

// 易经自己的两样:推演记录(含验占回填)与学堂进度。收藏、批注、笔记、读到哪里在「我的书房」,数据导出导入在设置
// (2027-01-01,owner:顶栏的「我的」与书房重复,并过去了)。
export default function MePage() {
  usePageTitle('推演与学堂')
  const [divinations, setDivinations] = useState(getDivinations)
  const [deleteUndo, setDeleteUndo] = useState(null)
  const navigate = useNavigate()
  useEffect(() => { if (window.location.hash === '#xuetang') document.getElementById('xuetang')?.scrollIntoView({ block: 'start' }) }, [])

  function refreshDivinations() { setDivinations(getDivinations()) }

  function handleDelete(id) {
    const div = divinations.find(d => d.id === id)
    deleteDivination(id)
    refreshDivinations()
    setDeleteUndo(div)
    setTimeout(() => setDeleteUndo(null), 5000)
  }

  function undoDelete() {
    if (!deleteUndo) return
    const list = getDivinationsRaw()
    const index = list.findIndex(d => d.id === deleteUndo.id)
    if (index === -1) return
    const deletedAt = Date.parse(list[index].at || '')
    const restoredAt = new Date(Math.max(Date.now(), Number.isNaN(deletedAt) ? 0 : deletedAt + 1)).toISOString()
    list[index] = { ...deleteUndo, at: restoredAt }
    saveDivinations(list)
    refreshDivinations()
    setDeleteUndo(null)
  }

  const progress = getProgress()
  const total = LEARN_TOPICS.length
  const readN = LEARN_TOPICS.filter(t => progress.read[t.id]).length
  const quizTopics = LEARN_TOPICS.filter(t => t.quiz)
  const quizN = quizTopics.filter(t => progress.quiz[t.id]?.passed).length
  const usedTopics = LEARN_TOPICS.filter(t => t.usedKeys)
  const usedN = usedTopics.filter(t => t.usedKeys.some(k => progress.used[k])).length
  const nextTopic = LEARN_TOPICS.find(t => !progress.read[t.id]) || null

  return (
    <div className="me-page">
      <div className="page-header">
        <h1 className="page-title">推演与学堂</h1>
        <p className="me-read-line text-faint">收藏、批注和读到哪里，都在<Link to="/shufang">我的书房 →</Link></p>
      </div>

      <section aria-label="推演记录">
        <h2 className="me-section">推演记录</h2>
        {deleteUndo && (
          <div className="undo-toast">
            已删除 <button className="btn-text" onClick={undoDelete}>撤销</button>
          </div>
        )}
        {divinations.length === 0
          ? <EmptyState icon="☲" text="还没有推演记录，去工作台推演一卦" action={{ label: '前往工作台', onClick: () => navigate('/workbench') }} />
          : (() => {
              const verified = divinations.filter(d => d.outcome)
              const count = v => verified.filter(d => d.outcome.verdict === v).length
              return (
                <div className="div-list">
                  <p className="div-stats text-soft">
                    {divinations.length} 例
                    {verified.length > 0 && ` · 已验 ${verified.length}(应 ${count('ying')} · 部分 ${count('partial')} · 未应 ${count('bu')})`}
                    {verified.length < divinations.length && ` · 待验 ${divinations.length - verified.length}`}
                  </p>
                  {divinations.map(d => {
                    const hex = getHexagram(d.gua)
                    const bianHex = d.bianGua ? getHexagram(d.bianGua) : null
                    const dongLabels = (d.dong || []).map(p => lineTitle(p, hex?.binary?.[p - 1] === '1')).join('·')
                    return (
                      <div key={d.id} className="div-item">
                        <div className="div-item__row">
                          <Link
                            to={`/workbench?gua=${d.gua}${d.dong?.length ? '&dong=' + d.dong.join(',') : ''}`}
                            className="div-item__main"
                          >
                            <span className="div-item__name">{hex?.name || '?'}</span>
                            {d.dong?.length > 0 && <span className="div-item__dong">·动{dongLabels}·</span>}
                            {bianHex && <span className="div-item__bian">变{bianHex.name}</span>}
                            {d.note && <span className="div-item__note">{d.note}</span>}
                            <span className="div-item__date text-faint">{d.createdAt?.slice(0, 10)}</span>
                          </Link>
                          <button className="btn-danger" onClick={() => handleDelete(d.id)} aria-label="删除">删</button>
                        </div>
                        <OutcomeEditor div={d} onSaved={refreshDivinations} />
                      </div>
                    )
                  })}
                </div>
              )
            })()
        }
      </section>

      <section id="xuetang" aria-label="学堂进度">
        <h2 className="me-section">学堂进度</h2>
        <div className="study-progress">
          <div className="study-dashboard">
            <div className="study-dashboard__stats">
              <span>读 <strong>{readN}</strong>/{total}</span>
              <span>练 <strong>{quizN}</strong>/{quizTopics.length}</span>
              <span>用 <strong>{usedN}</strong>/{usedTopics.length}</span>
            </div>
            {nextTopic && <Link to={nextTopic.to} className="study-dashboard__next">建议下一步：{nextTopic.title} →</Link>}
          </div>
          <p className="text-soft study-progress__hint">读=看完教学页 · 练=练习全对 · 用=在工作台用该法起过卦</p>
          {LEARN_TOPICS.map(t => {
            const st = topicStatus(t, progress)
            return (
              <Link key={t.id} to={t.to} className="study-progress__row">
                <span className="study-progress__title">{t.title}</span>
                <span className="topic-dots">
                  <span className={`topic-dot ${st.read ? 'topic-dot--on' : ''}`}>读</span>
                  {st.quiz !== null && <span className={`topic-dot ${st.quiz ? 'topic-dot--on' : ''}`}>练</span>}
                  {st.used !== null && <span className={`topic-dot ${st.used ? 'topic-dot--on' : ''}`}>用</span>}
                </span>
              </Link>
            )
          })}
        </div>
      </section>
    </div>
  )
}
