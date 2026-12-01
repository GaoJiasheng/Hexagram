import { useCallback, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { usePageTitle } from '../yijing/hooks/usePageTitle.js'
import { SITES } from '../../sites/registry.js'
import { loadIndex, loadUses, useBaseLoad } from './baseData.js'
import BaseDrawer from './BaseDrawer.jsx'
import './base.css'

// 「这本书用到的典故」/<站>/<书>/diangu(docs/desk-reading-spec.md §7)。
// 按出处的书分节(出《诗经》n 条……),每条:名字 + 出处 + 本书用到几处;点开是典故卡(抽屉)。
const srcBook = (from) => (String(from || '').match(/^《([^》·]+?)\s*(?:·|》)/) || [])[1] || '其他'

export default function DianguPage({ corpus }) {
  const { slug } = useParams()
  const site = SITES.find((s) => s.key === corpus)
  const idx = useBaseLoad('index', loadIndex)
  const book = idx.data?.books?.[`${corpus}/${slug}`]
  const uses = useBaseLoad(book?.u ? `uses:${corpus}/${slug}` : null, () => loadUses(corpus, slug))
  usePageTitle(book ? `《${book.t}》用到的典故` : '典故', site?.brand || '观象')
  const [openId, setOpenId] = useState(null)
  const close = useCallback(() => setOpenId(null), [])

  const sections = useMemo(() => {
    const m = new Map()
    for (const [id, name, from, n] of uses.data?.list || []) {
      const k = srcBook(from)
      if (!m.has(k)) m.set(k, [])
      m.get(k).push({ id, name, from, n })
    }
    // 只有一条的出处并进末尾「其他出处」,目录才不至于拉成几十个
    const big = [...m.entries()].filter(([k, v]) => k !== '其他' && v.length > 1).sort((a, b) => b[1].length - a[1].length)
    const rest = [...m.entries()].filter(([k, v]) => k === '其他' || v.length <= 1).flatMap(([, v]) => v)
    return rest.length ? [...big, ['其他', rest]] : big
  }, [uses.data])
  const total = uses.data?.list?.length || 0

  return (
    <div className="base-page">
      <div className="base-page__crumbs">
        <Link to={`/${corpus}/${slug}`}>← {book ? `《${book.t}》` : '这本书'}目录</Link>
      </div>
      <div className="page-header">
        <h1 className="page-title">
          {book ? `《${book.t}》用到的典故` : '用到的典故'}
          {total ? <span className="base-page__count">{total} 条</span> : null}
        </h1>
        <p className="page-subtitle">从本书详注里讲出典的注归并而成：同一个典故在书里用了几处，归成一条；出处在站内的可以直接去看原文。</p>
      </div>
      {idx.done && !book?.u && <p className="base-page__empty">这本书还没有典故表。</p>}
      {book?.u && uses.done && !total && <p className="base-page__empty">典故表暂时无法载入。</p>}
      {sections.length > 1 && (
        <ul className="base-toc" aria-label="按出处跳">
          {sections.map(([k, items]) => <li key={k}><a href={`#from-${k}`}>{k === '其他' ? '其他' : `《${k}》`} {items.length}</a></li>)}
        </ul>
      )}
      {sections.map(([k, items]) => (
        <section key={k} id={`from-${k}`} className="base-zone">
          <h2 className="base-zone__title">{k === '其他' ? '其他出处' : `出《${k}》`}<small>{items.length} 条</small></h2>
          <ul className="base-list">
            {items.map((a) => (
              <li key={a.id}>
                <button type="button" className={`base-item ${openId === a.id ? 'base-item--on' : ''}`} onClick={() => setOpenId(a.id)}>
                  <span className="base-item__name">{a.name}</span>
                  <span className="base-item__brief">{a.from} · 本书用到 {a.n} 处</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {openId && book && (
        <BaseDrawer item={{ kind: 'allusion', g: book.g, id: openId }} here={{ corpus, slug }} onClose={close} />
      )}
    </div>
  )
}
