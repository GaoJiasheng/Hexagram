import { useSettings } from '../SettingsContext.jsx'
import AnnotatedText, { renderPairedLines } from './AnnotatedText.jsx'

// 诗体经(verse)无注释段:按句读换行(与 AnnotatedText 的 verse 逻辑一致,但不走词典/锚定)
function plainVerse(text) {
  const out = []
  for (const [j, pc] of String(text).split(/(?<=[，。；！？])/).filter(Boolean).entries()) {
    out.push(<span key={j}>{pc}</span>)
    if (/[，。；！？]$/.test(pc)) out.push(<br key={`${j}-br`} />)
  }
  while (out.length && out[out.length - 1]?.type === 'br') out.pop()
  return out
}
// 分行读的对句两栏(无注释段):同 AnnotatedText 的 pairs
function plainPairs(text) {
  const lines = String(text).split(/(?<=[，。；！？])/).filter(Boolean).reduce((acc, pc, j) => {
    const last = acc[acc.length - 1]
    if (!last || /[，。；！？]$/.test(last.text)) acc.push({ nodes: [], text: '' })
    const l = acc[acc.length - 1]
    l.nodes.push(<span key={j}>{pc}</span>); l.text += pc
    return acc
  }, [])
  return renderPairedLines(lines)
}

// 经文区块: original(大字) + translation(灰、小、受开关控制)
// emphasis: 左侧3px朱砂竖线 + 淡底
// annotate: 原文挂词典模式字词注释(仅卦辞使用,v4 §1.3)
// anchors: 逐段锚定注疏(传文使用,v5 §3);与 annotate 互斥,anchors 优先
// detail: 该处的详注原始条目(docs/xiangzhu-spec.md),在 AnnotatedText 里与简注合并;异步到手,无则 null
// verse: 诗体经按句读换行(黄庭等,#143);pairs:分行读里对句左右两栏(study/linePairs.js,只在 verse 时起作用)
// afterOriginal: 挂在原文之下、译文之上的附加件(诗词曲格律层 ProsodyRow,design-v24 §7.3);
//   有它时原文与附加件包一层 .classic-text__orig-col,左右对照的网格仍是两列。无则 DOM 与旧版全同。
// marks / inserts:读法层(说话人着色、从段中间起的节 / 步),见 AnnotatedText 的 decorate;有它们时一律走 AnnotatedText。
export default function ClassicText({ original, translation, emphasis = false, annotate = false, anchors = null, detail = null, verse = false, pairs = false, className = '', afterOriginal = null, marks = null, inserts = null }) {
  const { settings } = useSettings()
  const side = settings.showTranslation && settings.transLayout === 'side' && !!translation
  const orig = (
    <p className={`classic-text__original ${verse ? 'classic-text__original--verse' : ''}${verse && pairs ? ' classic-text__original--pairs' : ''}`}>
      {anchors?.length || annotate || detail?.length || marks?.length || inserts?.length
        ? <AnnotatedText text={original} anchors={anchors} dict={annotate && !anchors?.length} detail={detail} verse={verse} pairs={verse && pairs} marks={marks} inserts={inserts} />
        : verse ? (pairs ? plainPairs(original) : plainVerse(original)) : original}
    </p>
  )
  return (
    <div className={`classic-text ${emphasis ? 'classic-text--emphasis' : ''} ${side ? 'classic-text--side' : ''} ${className}`}>
      {afterOriginal ? <div className="classic-text__orig-col">{orig}{afterOriginal}</div> : orig}
      {settings.showTranslation && translation && (
        <p className="classic-text__translation">{translation}</p>
      )}
    </div>
  )
}
