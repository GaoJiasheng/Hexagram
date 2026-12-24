import { describe, it, expect } from 'vitest'
import { namesRed, zhuSvg } from './figureZhu.js'

const svg = (t) => `<svg><rect style="fill:var(--cinnabar)"/><text>${t}</text></svg>`
describe('图注点了红色的图用真朱红', () => {
  it('图注或图内文字点了红色', () => {
    expect(namesRed({ caption: '朱红那一截，就是「多了这分意思」', svg: svg('甲') })).toBe(true)
    expect(namesRed({ caption: '', svg: svg('红框两处') })).toBe(true)
  })
  it('没点颜色、或只是「眼红的」之类,照旧跟站色', () => {
    expect(namesRed({ caption: '两人对照', svg: svg('眼红的是') })).toBe(false)
    expect(zhuSvg({ caption: '两人对照', svg: svg('甲') })).toContain('var(--cinnabar)')
  })
  it('只换主色', () => {
    const s = zhuSvg({ caption: '朱线', svg: '<svg><rect style="fill:var(--cinnabar-bg);stroke:var(--cinnabar)"/></svg>' })
    expect(s).toBe('<svg><rect style="fill:var(--cinnabar-bg);stroke:var(--cinnabar-pure)"/></svg>')
  })
})
