import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import ClassicText from '../yijing/components/ClassicText.jsx'
import { SettingsProvider } from '../yijing/SettingsContext.jsx'
import SettingsSheet from '../SettingsSheet.jsx'
import { AuthProvider } from '../auth/AuthContext.jsx'
import { planPara, stanzaDiff, fileForChapter, nthIndex } from './readLayer.js'
import { SectionHead, StepHead, StanzaCompare, ThesisLine } from './ReadLayer.jsx'
import { collectStudy } from '../../../scripts/build-study-assets.mjs'

// 阅读页读法层(docs/desk-reading-spec.md §7.2):构建期产物直接喂给页面上的几个件,渲染出来对得上原文。
const res = collectStudy()
const chunkOf = (b, ch) => {
  const f = fileForChapter(res.read[b], ch)
  return JSON.parse(res.readFiles.find((x) => x.name === f).json)
}
const L = (b, ch) => { const d = chunkOf(b, ch); return { C: d.ch[String(ch)], sp: d.sp || {}, p: d.p } }
const paras = (corpus, slug, ch) => {
  const raw = JSON.parse(fs.readFileSync(path.resolve(`src/data/${corpus}/classics/${slug}.json`), 'utf8'))
  return (raw.chapters || raw).find((c) => c.no === ch).paragraphs.map((p) => (typeof p === 'string' ? p : p.original))
}
const ALL = { says: true, sections: true, gist: true }
const wrap = (node) => renderToStaticMarkup(<MemoryRouter><SettingsProvider>{node}</SettingsProvider></MemoryRouter>)

describe('阅读页读法层', () => {
  it('构建:index.r 指的每一片都在,一片 ≤ 400 KB;每本站内书各章按章号升序分片', () => {
    expect(res.errors).toEqual([])
    expect(Object.keys(res.read).length).toBeGreaterThanOrEqual(40)
    for (const [b, list] of Object.entries(res.read)) {
      const froms = list.map((x) => x[0])
      expect([...froms].sort((a, c) => a - c), b).toEqual(froms)
      for (const [, f] of list) {
        const file = res.readFiles.find((x) => x.name === f)
        expect(file, f).toBeTruthy()
        expect(Buffer.byteLength(file.json)).toBeLessThanOrEqual(400 * 1024)
        expect(JSON.parse(file.json).b).toBe(b)
      }
    }
  })

  it('说话人(论语):「子禽问于子贡曰」「子贡曰」第 2 次各着色,子贡点得去读法页他的汇读;孔子没有汇读只着色', () => {
    const l = L('ru/lunyu', 1)
    const text = paras('ru', 'lunyu', 1)[9]
    const plan = planPara(l, 9, text, false, ALL)
    expect(plan.marks.map((m) => text.slice(m.start, m.end))).toEqual(['子禽问于子贡曰', '子贡曰'])
    expect(plan.marks[1].start).toBe(nthIndex(text, '子贡曰', 2))
    expect(plan.marks[1].href).toBe('/ru/lunyu/dufa#set-person:zigong')
    const p0 = planPara(l, 0, paras('ru', 'lunyu', 1)[0], false, ALL)
    expect(p0.marks[0].href).toBeUndefined()
    const html = wrap(<ClassicText original={text} translation="" marks={plan.marks} />)
    expect(html).toMatch(/<a class="read-say" title="子贡 · 看这个人在全书说的话" href="\/ru\/lunyu\/dufa#set-person:zigong"[^>]*>子贡曰<\/a>/)
    // 字一个不少:去掉标签后与原文逐字相同
    expect(html.replace(/<[^>]+>/g, '')).toContain(text)
    // 开关关了,一处都不标
    expect(planPara(l, 9, text, false, { ...ALL, says: false }).marks).toEqual([])
  })

  it('引书(孟子「诗云」)着淡一档的色、不成链接', () => {
    const l = L('ru/mengzi', 1)
    const text = paras('ru', 'mengzi', 1)[3]
    const plan = planPara(l, 3, text, false, ALL)
    const cite = plan.marks.find((m) => text.slice(m.start, m.end) === '诗云')
    expect(cite.cls).toContain('read-say--cite')
    expect(cite.href).toBeUndefined()
  })

  it('节(孟子的章):起段出节头,节旨点开才出;长章拆屏后屏首接上一节;节外不出', () => {
    const l = L('ru/mengzi', 1)
    const head = planPara(l, 0, paras('ru', 'mengzi', 1)[0], true, ALL).heads
    expect(head[0]).toMatchObject({ type: 'sec', x: { n: '梁惠王上 · 一', hd: 1 } })
    const html = wrap(<SectionHead x={head[0].x} />)
    expect(html).toContain('梁惠王上 · 一')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain(head[0].x.b)          // 节旨默认收着
    // 第 7 章那一节跨 17–50 段:从 30 段起的一屏,屏首出「接上」
    const mid = planPara(l, 30, paras('ru', 'mengzi', 1)[30], true, ALL).heads
    expect(mid[0]).toMatchObject({ type: 'sec', cont: true, x: { n: '梁惠王上 · 七' } })
    expect(wrap(<SectionHead x={mid[0].x} cont />)).toContain('接上 · 梁惠王上 · 七')
    expect(planPara(l, 30, paras('ru', 'mengzi', 1)[30], false, ALL).heads).toEqual([])
    expect(planPara(l, 0, '', true, { ...ALL, sections: false }).heads).toEqual([])
    // 段旨开着、且就是节旨那一句:段旨行写出来,节头不再给「节旨」钮;段旨关着,节旨钮照常
    const g0 = planPara(l, 0, paras('ru', 'mengzi', 1)[0], true, ALL)
    expect(g0.gist).toBe(head[0].x.b)
    expect(g0.heads[0].hideBrief).toBe(true)
    expect(planPara(l, 0, paras('ru', 'mengzi', 1)[0], true, { ...ALL, gist: false }).heads[0].hideBrief).toBeUndefined()
  })

  it('故事(庄子):节头写「故事 · 庖丁解牛」,段左侧细线', () => {
    const l = L('dao/zhuangzi-neipian', 3)
    const p = planPara(l, 1, paras('dao', 'zhuangzi-neipian', 3)[1], false, ALL)
    expect(p.heads[0].x).toMatchObject({ n: '庖丁解牛', l: '故事', r: 1 })
    expect(p.rule).toBe(true)
  })

  it('节从段中间起(颜氏家训的事例):在 k 处插一行节头,原文不缺字', () => {
    const l = L('ru/yanshi', 2)
    const text = paras('ru', 'yanshi', 2)[2]
    const p = planPara(l, 2, text, false, ALL)
    // 魏夫人教子从段首起 → 段前节头;梁学士宠败从段中间起 → 插在原文里
    expect(p.heads[0].x).toMatchObject({ n: '魏夫人教子', l: '例 · 正' })
    const ins = p.inserts.find((x) => x.type === 'sec')
    expect(ins.at).toBe(text.indexOf('梁元帝时，有一学士'))
    expect(ins.x).toMatchObject({ n: '梁学士宠败', l: '例 · 反' })
    const html = wrap(<ClassicText original={text} translation="" inserts={p.inserts.map((x) => ({ at: x.at, key: x.key, node: <SectionHead x={x.x} inline /> }))} />)
    expect(html).toContain('read-sec--inline')
    expect(html.indexOf('王大司马母魏夫人')).toBeLessThan(html.indexOf('梁学士宠败'))
    expect(html.indexOf('梁学士宠败')).toBeLessThan(html.indexOf('梁元帝时'))
    // 插的那一行本身不带字时,去掉标签与原文逐字相同
    const bare = wrap(<ClassicText original={text} translation="" inserts={p.inserts.map((x) => ({ at: x.at, key: x.key, node: <b className="ins" /> }))} />)
    expect(bare).toContain('<b class="ins"></b><span>梁元帝时')
    expect(bare.replace(/<[^>]+>/g, '')).toBe(text)
  })

  it('论证骨架(韩非子):每步在起段前「第 N 步 · 步名」+ 步旨;论点在章题下;段旨与步旨同句的不重出', () => {
    const l = L('fa/hanfeizi', 1)
    const ps = paras('fa', 'hanfeizi', 1)
    const p = planPara(l, 1, ps[1], false, ALL)
    expect(p.heads.find((h) => h.type === 'step')).toMatchObject({ n: 2, t: '秦强而未霸' })
    expect(wrap(<StepHead n={2} t="秦强而未霸" g="以赏罚与兵势对比秦及诸侯，责谋臣不忠。" />)).toContain('第 2 步')
    expect(l.C.th).toBeTruthy()
    expect(wrap(<ThesisLine text={l.C.th} href={`${l.p}#dufa-skeleton`} />)).toContain('/fa/hanfeizi/dufa#dufa-skeleton')
    for (let i = 0; i < ps.length; i++) {
      const q = planPara(l, i, ps[i], false, ALL)
      const st = q.heads.find((h) => h.type === 'step')
      if (st && q.gist) expect(q.gist).not.toBe(st.g)
    }
  })

  it('一篇一段、步从段中间起(鬼谷子):步名行插在原文里各步的 k 处,依次往后', () => {
    const l = L('zong/guiguzi', 1)
    const text = paras('zong', 'guiguzi', 1)[0]
    const p = planPara(l, 0, text, false, ALL)
    const ats = p.inserts.filter((x) => x.type === 'step').map((x) => x.at)
    expect(ats.length).toBeGreaterThanOrEqual(5)
    expect([...ats].sort((a, b) => a - b)).toEqual(ats)
    expect(p.heads[0]).toMatchObject({ type: 'step', n: 1 })
  })

  it('段旨是可选的一层:开关关着不出', () => {
    const l = L('fa/hanfeizi', 2)
    const i = Number(Object.keys(l.C.g)[0])
    const t = paras('fa', 'hanfeizi', 2)[i]
    expect(planPara(l, i, t, false, { ...ALL, gist: false }).gist).toBeNull()
  })

  it('叠章对照(诗经《关雎》外的重章):各章同形逐字比,只标换了的字', () => {
    const rows = stanzaDiff([['采采芣苢，薄言采之。采采芣苢，薄言有之。'], ['采采芣苢，薄言掇之。采采芣苢，薄言捋之。']])
    const d = rows.map((r) => r.lines.flat().filter((c) => c.d).map((c) => c.c).join(''))
    expect(d).toEqual(['采有', '掇捋'])
    const l = L('ru/shijing', 1)
    const ps = JSON.parse(fs.readFileSync(path.resolve('src/data/ru/classics/shijing.json'), 'utf8'))
    const chap = (ps.chapters || ps).find((c) => c.no === 1)
    const [t, spec] = Object.entries(l.C.z)[1]
    expect(chap.paragraphs[Number(t)].original || chap.paragraphs[Number(t)]).toMatch(/^《/)
    const html = wrap(<StanzaCompare spec={spec} paras={chap.paragraphs} />)
    expect(html).toContain('叠章 · 对照')
    expect(html).toContain('aria-expanded="false"')
  })

  it('设置浮层:读法层四个滑动开关,默认 说话人 / 分节 / 前置条 开、段旨关', () => {
    const html = renderToStaticMarkup(<MemoryRouter><SettingsProvider><AuthProvider><SettingsSheet open onClose={() => {}} /></AuthProvider></SettingsProvider></MemoryRouter>)
    expect(html).toContain('读法层')
    for (const [name, on] of [['说话人', true], ['分节与论证步骤', true], ['段旨', false], ['章首前置条', true], ['筛读', true], ['分行读', false]]) {
      expect(html).toContain(`aria-checked="${on}" aria-label="${name}"`)
    }
  })

  it('没有读法层的书 / 没传进来:什么都不多出来', () => {
    expect(planPara(null, 0, '子曰', true, ALL)).toEqual({ heads: [], label: null, gist: null, rule: false, ruleFrom: false, marks: [], inserts: [] })
    expect(res.read['yijing/hexagrams']).toBeUndefined()
    const a = wrap(<ClassicText original="道可道，非常道。" translation="" />)
    const b = wrap(<ClassicText original="道可道，非常道。" translation="" marks={null} inserts={null} />)
    expect(a).toBe(b)
  })
})
