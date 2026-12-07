import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { SettingsProvider } from '../yijing/SettingsContext.jsx'
import ClassicReader, { MemoBlock, sameDeps } from './ClassicReader.jsx'

// 单页长经按章 memo(金刚经 32 分):scroll-spy 改 activeAnchor 不该牵动各章重渲染
describe('单页长经按章 memo', () => {
  it('sameDeps 逐项 Object.is;MemoBlock 只在 deps 有变时重渲染', () => {
    const f = () => null
    const o = {}
    expect(sameDeps([1, 'a', f, o, null], [1, 'a', f, o, null])).toBe(true)
    expect(sameDeps([o], [{}])).toBe(false)          // 新对象即算变了
    expect(sameDeps([NaN], [NaN])).toBe(true)
    expect(sameDeps([1], [1, 2])).toBe(false)
    // React.memo 的比较函数:返回 true = 跳过重渲染;render 闭包本身不参与比较
    expect(MemoBlock.compare({ deps: [o, f], render: () => 1 }, { deps: [o, f], render: () => 2 })).toBe(true)
    expect(MemoBlock.compare({ deps: [o, f] }, { deps: [o, () => null] })).toBe(false)
  })

  it('单页模式照常渲染各章(section 带锚点与 data-no,段落锚 seg-章-段)', () => {
    const chapters = [1, 2, 3].map((no) => ({ no, title: `第${no}分`, paragraphs: [{ original: `第${no}分原文。`, translation: `译${no}` }] }))
    const html = renderToStaticMarkup(
      <MemoryRouter><SettingsProvider>
        <ClassicReader mode="single" chapters={chapters} chapterLabel={(c) => c.title} anchorId={(no) => `x-ch-${no}`} />
      </SettingsProvider></MemoryRouter>,
    )
    for (const no of [1, 2, 3]) {
      expect(html).toContain(`id="x-ch-${no}"`)
      expect(html).toContain(`data-no="${no}"`)
      expect(html).toContain(`id="seg-${no}-0"`)
      expect(html).toContain(`第${no}分原文`)
    }
  })
})
