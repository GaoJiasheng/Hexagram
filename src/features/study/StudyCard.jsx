import { Link } from 'react-router-dom'
import { DrawerShell } from '../base/BaseDrawer.jsx'

// 读法包的说明卡(书桌 cards):抽屉里看一张,底下 see 到的卡可以接着点(压栈,「‹」退回)。
// 卡里的字一个不动,只排版。eg 是一句原文引句 + 出处(在站内的带「去看」);chengyu 是由它来的成语;cites 是伪书证据卡引的站内导读原话。
export function CardBody({ card, cards, daodu, onOpen, onLeave }) {
  if (!card) return <p className="text-faint">这张卡暂时无法载入。</p>
  return (
    <article className="base-card dufa-card">
      {card.kicker && <p className="base-card__aliases">{card.kicker}</p>}
      {card.brief && <p className="base-card__brief">{card.brief}</p>}
      {card.intro && <p className="base-card__p">{card.intro}</p>}
      {(card.body || []).map((p, i) => <p key={i} className="base-card__p">{p}</p>)}
      {card.eg && <EgQuote eg={card.eg} onLeave={onLeave} />}
      {card.cites?.length > 0 && (
        <section className="base-sec">
          <h3 className="base-sec__title">站内导读原话</h3>
          {card.cites.map((q, i) => <blockquote key={i} className="base-quote__text base-quote__text--soft">{q}</blockquote>)}
          {daodu && <p className="base-quote__src"><span /><Link to={daodu.h} className="base-quote__go" onClick={onLeave}>读书级导读 ›</Link></p>}
        </section>
      )}
      {card.chengyu?.length > 0 && (
        <section className="base-sec">
          <h3 className="base-sec__title">由它来的成语</h3>
          {card.chengyu.map((y, i) => (
            <div key={i} className="base-quote">
              <p className="dufa-chengyu"><span className="dufa-chengyu__text">{y.text}</span>{y.later && <span className="dufa-chengyu__later">后人概括</span>}</p>
              {y.note && <p className="base-quote__note">{y.note}</p>}
              <blockquote className="base-quote__text">{y.from}</blockquote>
              {y.at && (
                <p className="base-quote__src">
                  <span className="base-quote__title">{y.at.t}</span>
                  <Link to={y.at.h} className="base-quote__go" onClick={onLeave}>去看 ›</Link>
                </p>
              )}
            </div>
          ))}
        </section>
      )}
      {card.see?.length > 0 && onOpen && (
        <section className="base-sec">
          <h3 className="base-sec__title">相关的卡</h3>
          <span className="base-chips">
            {card.see.map((k) => <button key={k} type="button" className="base-chip" onClick={() => onOpen(k)}>{cards[k]?.name || k}</button>)}
          </span>
        </section>
      )}
    </article>
  )
}

/** 说明卡的引句:原文一句 + 出处;在站内的「去看」(链接带着这一句,落地即闪)。 */
export function EgQuote({ eg, onLeave }) {
  // 卡上的 from 与站内题名重了的部分不再写一遍(「梁惠王上 · 三」接在「《孟子》· 梁惠王上」后只补「三」)
  let extra = eg.at && eg.from ? eg.from : ''
  if (extra) {
    if (eg.at.t.includes(extra)) extra = ''
    else {
      const last = eg.at.t.split('·').pop().trim()
      if (last && extra.startsWith(last)) extra = extra.slice(last.length).replace(/^[\s·]+/, '')
    }
  }
  return (
    <div className="base-quote dufa-eg">
      <blockquote className="base-quote__text">{eg.q}</blockquote>
      <p className="base-quote__src">
        {/* 出处:站内的写站内题名;卡上写的 from 若比题名多说了什么(「第一章（帛书作「非恒道」）」)再跟在后面 */}
        <span className="base-quote__title">{eg.at ? eg.at.t : eg.from}{extra ? ` · ${extra}` : ''}</span>
        {eg.at && <Link to={eg.at.h} className="base-quote__go" onClick={onLeave}>去看 ›</Link>}
      </p>
    </div>
  )
}

/** 抽屉:stack 是卡键的栈(最后一张在上)。 */
export default function StudyCardDrawer({ stack, cards, daodu, site, seal = '读', onOpen, onBack, onClose }) {
  const key = stack[stack.length - 1]
  const card = cards[key]
  return (
    <DrawerShell
      site={site}
      seal={seal}
      brand={card?.name || '取不到这张卡'}
      chap={card?.kicker || '说明卡'}
      scrollKey={key}
      onBack={stack.length > 1 ? onBack : null}
      onClose={onClose}
    >
      <CardBody card={card ? { ...card, kicker: undefined } : null} cards={cards} daodu={daodu} onOpen={onOpen} onLeave={onClose} />
    </DrawerShell>
  )
}
