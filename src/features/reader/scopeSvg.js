// 内联 svg 里的 <style> 对整页生效:同一篇里两张图都写了 .t,后一张会改掉前一张的字号与颜色。
// 渲染时给规则套上这张图自己的类名,内容文件不动。只认简单规则(不含 @ 规则),认不出就原样返回。
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) }

/** @returns {{ svg: string, scope: string }} scope 是要加在外层容器上的类名;没有 <style> 时为空串 */
export function scopeSvg(svg) {
  if (typeof svg !== 'string' || !/<style[\s>]/.test(svg)) return { svg, scope: '' }
  const scope = `bhsvg-${hash(svg)}`
  let simple = true
  const out = svg.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, a, css, z) => {
    if (css.includes('@')) { simple = false; return m }
    return a + css.replace(/([^{}]+)(\{[^}]*\})/g, (_, sel, body) => sel.split(',').map((s) => `.${scope} ${s.trim()}`).join(',') + body) + z
  })
  return simple ? { svg: out, scope } : { svg, scope: '' }
}
