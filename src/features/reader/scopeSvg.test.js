import { describe, it, expect } from 'vitest'
import { scopeSvg } from './scopeSvg.js'

describe('scopeSvg', () => {
  it('没有 <style> 的图原样返回', () => {
    expect(scopeSvg('<svg><text>甲</text></svg>')).toEqual({ svg: '<svg><text>甲</text></svg>', scope: '' })
  })
  it('每条选择器都套上自己的类名,两张图互不相同', () => {
    const a = scopeSvg('<svg><style>.t{font-size:14px}.a,.b{fill:red}</style></svg>')
    const b = scopeSvg('<svg><style>.t{font-size:20px}</style></svg>')
    expect(a.scope).toMatch(/^bhsvg-/)
    expect(a.svg).toContain(`.${a.scope} .t{font-size:14px}.${a.scope} .a,.${a.scope} .b{fill:red}`)
    expect(a.scope).not.toBe(b.scope)
  })
  it('有 @ 规则的不动', () => {
    const s = '<svg><style>@media print{.t{fill:red}}</style></svg>'
    expect(scopeSvg(s)).toEqual({ svg: s, scope: '' })
  })
})
