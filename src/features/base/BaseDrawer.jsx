import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { CONCEPT_GROUPS } from './baseSites.js'
import { loadConcept, loadAllusion, loadNames, peekIndex, peekItem, peekNames, useBaseLoad, useBaseVersion } from './baseData.js'
import './base.css'

// 概念卡 / 典故卡的抽屉(桌面右侧、手机整屏),样子照 reader/ArticleDrawer(同一套 .baihua-overlay / .baihua-drawer)。
// item = { kind:'concept'|'allusion', g, id };here = 打开时所在的阅读位置(典故卡据此列「本书还有 N 处」)。
// onOpen(item):在抽屉里点前置 / 用到它的 → 换一张卡(读页压栈、卡页改 ?c=);onBack 有值时头上出「‹」。
// 卡里的字一个不动,只排版;calc、小表(widget)网站不渲染。
export default function BaseDrawer({ item, depth = 1, here = null, onOpen, onBack, onClose }) {
  const key = item ? `${item.kind}:${item.g}:${item.id}` : null
  const cached = item ? peekItem(item.g, item.id, item.kind) : undefined
  const st = useBaseLoad(cached === undefined ? key : null, () => (item.kind === 'allusion' ? loadAllusion(item.g, item.id) : loadConcept(item.g, item.id)))
  const card = cached !== undefined ? cached : st.data
  const done = cached !== undefined || st.done
  const meta = CONCEPT_GROUPS[item?.g]
  const seal = item?.kind === 'allusion' ? '典' : meta?.seal || '观'
  const brand = card?.name || (done ? '取不到这张卡' : '…')
  const chap = item?.kind === 'allusion'
    ? (card?.from ? `典故 · 出${card.from}` : '典故')
    : `${meta?.title || '概念卡'}${card?.tier === 'basic' ? ' · 底座' : ''}`

  return (
    <DrawerShell site={meta?.site || 'portal'} seal={seal} brand={brand} chap={chap} scrollKey={key} onBack={onBack && depth > 1 ? onBack : null} onClose={onClose}>
      {!done && <p className="text-faint">载入中…</p>}
      {done && !card && <p className="text-faint">这张卡暂时无法载入。</p>}
      {card && item.kind === 'concept' && <ConceptCard card={card} g={item.g} onOpen={onOpen} onLeave={onClose} />}
      {card && item.kind === 'allusion' && <AllusionCard card={card} here={here} onLeave={onClose} />}
    </DrawerShell>
  )
}

/**
 * 抽屉的壳(遮罩、头、关闭、Esc、锁住底下的滚动),概念卡 / 典故卡与读法页的说明卡共用。
 * site:抽屉的 data-site(主题色)· seal 印章字 · brand 题名 · chap 副题 · scrollKey 变了正文回顶 · onBack 有值时头上出「‹」。
 */
export function DrawerShell({ site = 'portal', seal, brand, chap, scrollKey, onBack, onClose, children }) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])
  const bodyRef = useRef(null)
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = 0 }, [scrollKey])

  return createPortal(
    <div className="baihua-overlay base-overlay" data-site={site} role="dialog" aria-modal="true" aria-label={`${brand} · ${chap}`}>
      <div className="baihua-overlay__backdrop" onClick={onClose} />
      <aside className="baihua-drawer base-drawer">
        <header className="baihua-drawer__head base-drawer__head">
          <div className="baihua-drawer__titles">
            {onBack && (
              <button type="button" className="base-drawer__back" onClick={onBack} aria-label="回到上一张卡" title="回到上一张卡">‹</button>
            )}
            <span className="baihua-drawer__seal">{seal}</span>
            <span className="baihua-drawer__titletext">
              <span className="baihua-drawer__brand">{brand}</span>
              <span className="baihua-drawer__chap">{chap}</span>
            </span>
          </div>
          <div className="baihua-drawer__actions">
            <button onClick={onClose} aria-label="关闭" title="关闭(Esc)">✕</button>
          </div>
        </header>
        <div className="base-drawer__body" ref={bodyRef}>
          {children}
        </div>
      </aside>
    </div>,
    document.body,
  )
}

/** 一处原文引句 + 出处 + 「去看」。at = { h, t, k?, x? } */
export function SpotQuote({ at, note, onLeave, full = false }) {
  if (!at) return null
  const text = at.k || at.x || ''
  const clip = !full && !at.k && text.length > 160
  return (
    <div className="base-quote">
      {note && <p className="base-quote__note">{note}</p>}
      {text && <blockquote className="base-quote__text">{clip ? `${text.slice(0, 160)}……` : text}</blockquote>}
      <p className="base-quote__src">
        <span className="base-quote__title">{at.t}</span>
        <Link to={at.h} className="base-quote__go" onClick={onLeave}>去看 ›</Link>
      </p>
    </div>
  )
}

function Chips({ ids, g, onOpen }) {
  useBaseVersion()
  useEffect(() => { loadNames(g) }, [g])
  const names = new Map((peekNames(g) || []).map((c) => [c.id, c.name]))
  return (
    <span className="base-chips">
      {ids.map((id) => (
        <button key={id} type="button" className="base-chip" onClick={() => onOpen?.({ kind: 'concept', g, id })}>{names.get(id) || id}</button>
      ))}
    </span>
  )
}

function Sec({ title, children }) {
  return (
    <section className="base-sec">
      <h3 className="base-sec__title">{title}</h3>
      {children}
    </section>
  )
}

export function ConceptCard({ card, g, onOpen, onLeave }) {
  const G = peekIndex()?.groups?.[g]
  return (
    <article className="base-card">
      {card.aliases?.length > 0 && <p className="base-card__aliases">又称：{card.aliases.join('、')}</p>}
      <p className="base-card__brief">{card.brief}</p>
      {(card.body || []).map((p, i) => <p key={i} className="base-card__p">{p}</p>)}
      {card.needs?.length > 0 && <Sec title="前置 · 先懂这几张"><Chips ids={card.needs} g={g} onOpen={onOpen} /></Sec>}
      {card.usedBy?.length > 0 && <Sec title="用到它的"><Chips ids={card.usedBy} g={g} onOpen={onOpen} /></Sec>}
      {card.rules?.length > 0 && (
        <Sec title="书里怎么判">{card.rules.map((r, i) => <SpotQuote key={i} at={r.at} note={r.note} onLeave={onLeave} />)}</Sec>
      )}
      {card.eg && <Sec title="例"><SpotQuote at={card.eg.at} note={card.eg.note} onLeave={onLeave} /></Sec>}
      {card.cites?.length > 0 && (
        <Sec title="书证">{card.cites.map((r, i) => <SpotQuote key={i} at={r.at} note={r.note} onLeave={onLeave} />)}</Sec>
      )}
      {card.schools?.length > 0 && (
        <Sec title="各家">
          {card.schools.map((s, i) => (
            <div key={i} className="base-school">
              <p className="base-school__name">{s.name}</p>
              {s.at ? <SpotQuote at={s.at} note={s.note} onLeave={onLeave} /> : <p className="base-quote__note">{s.note}</p>}
            </div>
          ))}
        </Sec>
      )}
      {card.origin && (
        <Sec title="来历">
          <p className="base-card__p">{card.origin.text}</p>
          {(card.origin.quotes || []).map((q, i) => <blockquote key={i} className="base-quote__text base-quote__text--soft">{q}</blockquote>)}
          {card.origin.at && <SpotQuote at={card.origin.at} onLeave={onLeave} />}
        </Sec>
      )}
      {CONCEPT_GROUPS[g]?.disclaimer && <p className="base-card__disclaimer">⚠ {CONCEPT_GROUPS[g].disclaimer}</p>}
      {(g === 'mingli' || G?.kp) && (
        <p className="base-card__foot">
          {g === 'mingli' && <Link to="/mingli/learn" onClick={onLeave}>动手推：学堂 ›</Link>}
          {g === 'mingli' && G?.kp && <span className="base-card__foot-sep" aria-hidden="true">·</span>}
          {G?.kp && <Link to={G.kp} onClick={onLeave}>{G.kt} ›</Link>}
        </p>
      )}
    </article>
  )
}

export function AllusionCard({ card, here, onLeave }) {
  const book = here ? `${here.corpus}/${here.slug}` : null
  const atSpot = here?.ch != null
  const isHere = (u) => atSpot && u.b === book && String(u.c) === String(here.ch) && String(u.s) === String(here.seg)
  const inBook = book ? (card.uses || []).filter((u) => u.b === book) : []
  const others = inBook.filter((u) => !isHere(u))
  const title = !atSpot ? `本书用到 ${inBook.length} 处` : others.length ? `本书还有 ${others.length} 处用到` : '本书别处没有再用到'
  return (
    <article className="base-card">
      {card.from && <p className="base-card__aliases">出处：{card.from}</p>}
      {(card.story || []).map((p, i) => <p key={i} className="base-card__p">{p}</p>)}
      {card.at && <Sec title="原文"><SpotQuote at={card.at} onLeave={onLeave} /></Sec>}
      {book && (
        <Sec title={title}>
          {others.map((u, i) => <SpotQuote key={i} at={u} onLeave={onLeave} />)}
        </Sec>
      )}
    </article>
  )
}
