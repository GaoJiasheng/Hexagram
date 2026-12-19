// 划线颜色小圆点(浮条、面板、注释气泡、札记页共用)。样式在 highlights.css。
import { HL_COLORS, clampColor } from './hlCore.js'
import './highlights.css'

export default function ColorDot({ c, on = false, size = 'md', label, onClick, onMouseDown }) {
  const cls = `hl-dot hl-dot--${clampColor(c)} hl-dot--${size}${on ? ' hl-dot--on' : ''}`
  if (!onClick) return <span className={cls} aria-hidden="true" />
  return (
    <button type="button" className={cls} aria-label={label || `${HL_COLORS[clampColor(c)].name}色`} aria-pressed={on}
      onClick={onClick} onMouseDown={onMouseDown} />
  )
}
