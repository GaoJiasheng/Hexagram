// 注释气泡里的一行「划线 ›」:划线整个落在注释词上时,点字先出注释气泡(注释优先),
// 气泡里多这一行,点了收气泡、打开这条划线的面板(HighlightLayer 收 gx:hl-open)。只认原文层。
import { useMemo } from 'react'
import { useHighlights } from './useHighlights.js'
import { boundaries, cuToChar, hasNote, locate } from './hlCore.js'
import ColorDot from './ColorDot.jsx'

/** spot: {corpus, slug, ch, seg, hlSeg?}(BaseSpot;卦页的 seg 是部位键,划线用的段下标另放 hlSeg);text:该段原文;start / end:注释词在原文里的 UTF-16 起止。 */
export default function HighlightPopRow({ spot, text, start, end, onPick }) {
  const all = useHighlights()
  const hit = useMemo(() => {
    if (!spot || !text) return null
    const seg = spot.hlSeg ?? spot.seg
    const b = boundaries(text)
    const a = cuToChar(b, start), z = cuToChar(b, end)
    for (const h of Object.values(all)) {
      if (h.layer !== 'o' || h.corpus !== spot.corpus || h.slug !== spot.slug || h.ch !== spot.ch || h.seg !== seg) continue
      const p = locate(text, h)
      if (p && p.start < z && a < p.end) return h
    }
    return null
  }, [all, spot, text, start, end])
  if (!hit) return null
  const open = () => {
    onPick?.()
    window.dispatchEvent(new CustomEvent('gx:hl-open', { detail: { id: hit.id } }))
  }
  return (
    <span className="zhushi__base">
      <button type="button" className="zhushi__base-row hl-poprow" onClick={open}>
        <span className="zhushi__base-tag">划线</span>
        <span className="zhushi__base-name"><ColorDot c={hit.color} size="xs" /> {hasNote(hit) ? hit.note.slice(0, 24) : '改色、写批注、删除'}</span>
        <span className="zhushi__base-go" aria-hidden="true">›</span>
      </button>
    </span>
  )
}
