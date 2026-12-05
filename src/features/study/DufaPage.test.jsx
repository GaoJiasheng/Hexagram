import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DufaView } from './DufaPage.jsx'
import fs from 'node:fs'
import { collectStudy, PREVIEW } from '../../../scripts/build-study-assets.mjs'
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
  it('孙子:骨架的步没写步旨的显段旨;围炉夜话:只挂汇读的结构节点是按钮', () => {
    const out = html(shard('sunzi'))
    const d = shard('sunzi')
    const g = d.skeleton[0].steps[0].gist
    expect(g).toBeTruthy()
    expect(out).toContain(`<span class="dufa-step__gist">${g}</span>`)
    expect(html(shard('weiluyehua'))).toMatch(/<button type="button" class="dufa-node__title dufa-node__set">/)
  })

  it('中医的书:页头常驻「⚠ 非医疗建议」', () => {
    for (const id of ['suwen', 'lingshu', 'nanjing']) expect(html(shard(id)), id).toContain('⚠ 非医疗建议')
    expect(html(shard('lunyu'))).not.toContain('非医疗建议')
  })
})

// 第二轮的机算预览(scripts/.desk-study/_preview,gitignore,本地才有):只在测试里渲染,不进产物
const hasPreview = fs.existsSync(PREVIEW) && fs.readdirSync(PREVIEW).some((f) => f.endsWith('.json'))
describe.skipIf(!hasPreview)('读法页 · 第二轮机算预览(本地)', () => {
  const pv = collectStudy([], { preview: true })
  const ps = (id) => JSON.parse(pv.files.find((f) => f.id === id).json)
  it('预览包全部回查全中、每片 ≤ 400 KB', () => {
    expect(pv.errors).toEqual([])
    expect(pv.files.length).toBeGreaterThanOrEqual(20)
  })
  it('伤寒 / 金匮:方名目录与「方」那组汇读各挂「⚠ 非医疗建议」;不出格律', () => {
    for (const id of ['shanghanlun', 'jinkui']) {
      const out = html(ps(id))
      expect(out.match(/⚠ 非医疗建议/g)?.length, id).toBeGreaterThanOrEqual(3)
      expect(out, id).toContain('>方<small>')
    }
    expect(html(ps('tangshi300'))).not.toMatch(/prosody|格律/)
  })
  it('大表按行列、不出 table;小表(本草 3 × 6)表格与按行两样都在(窄屏换)', () => {
    for (const id of ['qiongtong', 'sanming']) {
      const out = html(ps(id))
      expect(out, id).not.toContain('<table')
      expect(out, id).toContain('class="dufa-mrow"')
    }
    const sm = html(ps('sanming'))
    expect(sm.match(/class="dufa-mpart"/g)?.length).toBe(5)
    expect(sm).toContain('>子时</a>')
    const bc = html(ps('bencaojing'))
    expect(bc).toContain('<table')
    expect(bc).toContain('dufa-matrix--list')
  })
  it('古文观止:整篇背诵列篇名;战国策:按年代的凡例;参同契:卦名落到卦页', () => {
    const gw = html(ps('guwenguanzhi'))
    expect(gw).toContain('dufa-recite--titles')
    expect(gw).toMatch(/class="dufa-recite__title"[^>]*>曹刿论战</)
    expect(html(ps('zhanguoce'))).toMatch(/凡例<\/span>只据篇中人物在位推定/)
    const ct = html(ps('cantongqi'))
    expect(ct).toContain('href="/hexagram/3"')
    expect(ct).toContain('他书')
  })
  it('长的第二目录先列 60 条,余下「再显示 N 条」(唐诗诗目 320、本草药名)', () => {
    const d = ps('tangshi300')
    const poems = d.indexes.find((x) => x.key === 'poems')
    const out = html(d)
    const sec = out.slice(out.indexOf('id="dufa-ix-poems"'), out.indexOf('</section>', out.indexOf('id="dufa-ix-poems"')))
    expect(sec.match(/class="dufa-item"/g)?.length).toBe(60)
    expect(sec).toContain(`再显示 ${poems.items.length - 60} 条`)
    const bc = ps('bencaojing')
    for (const ix of bc.indexes.filter((x) => x.items.length > 60)) expect(html(bc)).toContain(`再显示 ${ix.items.length - 60} 条`)
  })
})
