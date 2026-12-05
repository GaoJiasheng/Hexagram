import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DufaView } from './DufaPage.jsx'
import { collectStudy } from '../../../scripts/build-study-assets.mjs'
import { SECTION_NAMES } from './studySites.js'

// 读法页:全部读法包的分片逐本渲染一遍(构建期产出直接喂给页面本体),各节都出得来、不抛错;伪书守住框注与「不教施用」的排版。
const res = collectStudy()
const shard = (id) => JSON.parse(res.files.find((f) => f.id === id).json)
const html = (d) => renderToStaticMarkup(<MemoryRouter initialEntries={[d.p]}><DufaView d={d} site="ru" /></MemoryRouter>)

describe('读法页', () => {
  it('全部读法包逐本渲染:页头、页内导航只列有的节、每节都在', () => {
    expect(res.errors).toEqual([])
    expect(res.files.length).toBeGreaterThanOrEqual(19)
    for (const f of res.files) {
      const d = JSON.parse(f.json)
      const out = html(d)
      expect(out, f.id).toContain(`《${d.t}》· 读法`)
      for (const k of d.s) {
        if (k === 'indexes') for (const ix of d.indexes.filter((x) => d.kind !== 'forgery' || (x.key !== 'evidence' && x.key !== 'tricks'))) expect(out, `${f.id} ${ix.key}`).toContain(`id="dufa-ix-${ix.key}"`)
        else expect(out, `${f.id} ${k}`).toContain(`id="dufa-${k}"`)
      }
      // 没有的节不出
      for (const k of Object.keys(SECTION_NAMES)) if (!d.s.includes(k) && k !== 'indexes') expect(out, `${f.id} 不该有 ${k}`).not.toContain(`id="dufa-${k}"`)
      // 不做的件:自测(页面上没有「自测」节)
      expect(out).not.toContain('id="dufa-quiz"')
    }
  })

  it('论语:孔门四科的条目挂汇读,汇读里有颜渊;另见弟子索引与名句集', () => {
    const out = html(shard('lunyu'))
    expect(out).toContain('孔门四科')
    expect(out).toContain('id="set-person:yanyuan"')
    expect(out).toContain('href="/ru/lunyu/renwu"')
    expect(out).toMatch(/href="\/mingju\?group=ru&amp;q=/)
  })

  it('颜氏家训:事例按正 / 反 / 自述出筛选钮', () => {
    const out = html(shard('yanshi'))
    for (const t of ['正例', '反例', '自述']) expect(out).toMatch(new RegExp(`aria-pressed="false"[^>]*>${t} \\d+`))
  })

  it('诗经:叠章只当索引,列换掉的字;诗题链接落 #seg-章-段', () => {
    const d = shard('shijing')
    const out = html(d)
    expect(out).toContain('id="dufa-stanzas"')
    expect(out).toContain('换了：采 有 掇 捋 袺 襭')
    expect(d.stanzas.every((s) => /#seg-\d+-\d+$/.test(s.h))).toBe(true)
  })

  it('荀子:驳论两头都可点,对方书名标「他书」', () => {
    const d = shard('xunzi')
    const out = html(d)
    expect(out).toContain('驳论')
    expect(d.xrefs.filter((x) => x.kind === 'rebut').every((x) => x.from.h && x.to.h && x.to.o === 1)).toBe(true)
    expect(out).toContain('他书')
  })

  it('伪书五部:框注在页头;证据卡、手法卡、拆这一卷在前;手法不编号、不叫技巧', () => {
    for (const id of ['luozhijing', 'quanmou', 'rongkujian', 'taohuishu', 'zhixue']) {
      const d = shard(id)
      const out = html(d)
      expect(d.kind, id).toBe('forgery')
      expect(out, id).toContain('⚠ 托名·真伪存疑')
      expect(d.s.slice(0, 3), id).toEqual(['evidence', 'tricks', 'dissect'])
      const tricks = out.slice(out.indexOf('id="dufa-tricks"'), out.indexOf('id="dufa-dissect"'))
      expect(tricks, id).not.toMatch(/<ol/)
      // 节标题照数据(「五部同一个模子」),页面不另起「技巧」「招数」一类的标题
      expect(tricks.match(/<h2[^>]*>([^<]*)</)?.[1], id).toBe(d.indexes.find((x) => x.key === 'tricks').title)
      expect([...tricks.matchAll(/<h[23][^>]*>([^<]*)</g)].map((m) => m[1]).join(' '), id).not.toMatch(/技巧|招/)
      // 伪书不给背诵 / 筛读
      expect(out, id).not.toContain('id="dufa-recite"')
      expect(out, id).not.toContain('id="dufa-paths"')
    }
  })

  it('周易:方阵每卦一格,点了进卦页;经 / 传两层的说明卡', () => {
    const out = html(shard('yijing'))
    expect(out.match(/class="dufa-grid__cell"/g)?.length).toBeGreaterThanOrEqual(64)
    expect(out).toContain('href="/hexagram/64"')
    expect(out).toContain('卦辞 ›')
  })
})
