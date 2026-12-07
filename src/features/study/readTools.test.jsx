import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { SettingsProvider } from '../yijing/SettingsContext.jsx'
import { planPara, pathPlan, groupForPath, fileForChapter } from './readLayer.js'
import { StepHead, PathBar, SkipRow, LinesSwitch, listLine, listRows, ListTable } from './ReadLayer.jsx'
import { collectStudy } from '../../../scripts/build-study-assets.mjs'

// 读法层第二批(docs/desk-reading-spec.md §7.2「没做的」补上):筛读、分行读、骨架摊开、节在段中起的细线。
const res = collectStudy(['daodejing', 'lunyu', 'sunzi', 'zhuangzi', 'liezi', 'xinjing'])
const chunk = (b, ch) => JSON.parse(res.readFiles.find((x) => x.name === fileForChapter(res.read[b], ch)).json)
// 同 useReadLayer().at:分片到了而这一章没标注的,有 pt 的书给空 C
const L = (b, ch) => { const d = chunk(b, ch); const C = d.ch[String(ch)]; return C ? { C, sp: d.sp || {}, p: d.p, pt: d.pt || null } : d.pt ? { C: {}, sp: {}, p: d.p, pt: d.pt } : null }
const wrap = (node) => renderToStaticMarkup(<MemoryRouter><SettingsProvider>{node}</SettingsProvider></MemoryRouter>)
const ALL = { says: true, sections: true, gist: false }

describe('筛读', () => {
  it('道德经「先读五章」:整章落在路径上的章、不在路径上的章、上一处 / 下一处', () => {
    expect(res.errors).toEqual([])
    const one = pathPlan(L('dao/daodejing', 1), 'first5', 1)
    expect(one).toMatchObject({ whole: true, none: false, next: 8, prev: null })
    const two = pathPlan(L('dao/daodejing', 2), 'first5', 2)
    expect(two).toMatchObject({ whole: false, none: true, next: 8, prev: 1 })
    expect(pathPlan(L('dao/daodejing', 81), 'first5', 81)).toMatchObject({ whole: true, next: null, prev: 40 })
    expect(pathPlan(L('dao/daodejing', 2), 'nope', 2)).toBeNull()
  })

  it('道德经「帛书的次序」:构建保留路径原序(德经在前),上一处 / 下一处按路径次序走,注「按此序」', () => {
    const paths = chunk('dao/daodejing', 1).pt
    const bs = paths.find((p) => p.k === 'boshu')
    expect(bs.o).toBe(1)
    expect(bs.c.slice(0, 2)).toEqual([38, 39])
    expect(bs.c.slice(43, 46)).toEqual([81, 1, 2])
    // 升序的路径不带 o
    expect(paths.find((p) => p.k === 'first5').o).toBeUndefined()
    expect(pathPlan(L('dao/daodejing', 38), 'boshu', 38)).toMatchObject({ prev: null, next: 39, pos: 1 })
    expect(pathPlan(L('dao/daodejing', 81), 'boshu', 81)).toMatchObject({ prev: 80, next: 1, pos: 44 })
    expect(pathPlan(L('dao/daodejing', 1), 'boshu', 1)).toMatchObject({ prev: 81, next: 2, pos: 45 })
    expect(pathPlan(L('dao/daodejing', 37), 'boshu', 37)).toMatchObject({ prev: 36, next: null, pos: 81 })
    const html = wrap(<PathBar paths={paths} value="boshu" onChange={() => {}} plan={pathPlan(L('dao/daodejing', 81), 'boshu', 81)} chapterHref={(n) => `/dao/daodejing/${n}`} />)
    expect(html).toContain('按此序')
    expect(html).toContain('第 44 / 81 处')
    expect(html).toContain('href="/dao/daodejing/1"')
    // 单页长经不换次序,不出「按此序」
    expect(wrap(<PathBar paths={paths} value="boshu" onChange={() => {}} plan={null} chapterHref={(n) => `#c${n}`} ordered={false} />)).not.toContain('按此序')
  })

  it('论语「只看孔子独白」按段筛(机算好的 items);不在路径上的连着几段收成一行', () => {
    const p = pathPlan(L('ru/lunyu', 1), 'kongzi-only', 1)
    expect(p.segs.has(0)).toBe(true)
    expect(p.segs.has(1)).toBe(false)
    const list = Array.from({ length: 6 }, (_, i) => [{ original: `段${i}` }, i])
    const g = groupForPath(list, (i) => p.segs.has(i))
    expect(g.map((x) => (x.type === 'skip' ? `略${x.n}` : x.i))).toEqual([0, '略1', 2, '略1', 4, 5])
    // 点开第 1 段那一行 → 就地展开
    expect(groupForPath(list, (i) => p.segs.has(i), new Set([1])).map((x) => (x.type === 'skip' ? 'skip' : x.i))).toEqual([0, 1, 2, 'skip', 4, 5])
  })

  it('庄子「只读内篇」(整章层)、「只读故事」(rule story,故事起止之内)', () => {
    expect(pathPlan(L('dao/zhuangzi-neipian', 3), 'nei-only', 3).whole).toBe(true)
    const st = pathPlan(L('dao/zhuangzi-neipian', 3), 'stories', 3)
    expect(st.segs.size).toBeGreaterThan(0)
    expect(res.read['dao/zhuangzi-waipian']).toBeTruthy()
    const wai = chunk('dao/zhuangzi-waipian', 1)
    expect(wai.pt.map((x) => x.k)).toEqual(['stories'])
  })

  it('筛读条:选项列表、当前章不在路径上时给「接着读」', () => {
    const paths = chunk('dao/daodejing', 1).pt
    const two = pathPlan(L('dao/daodejing', 2), 'first5', 2)
    const html = wrap(<PathBar paths={paths} value="first5" onChange={() => {}} plan={two} chapterHref={(n) => `/dao/daodejing/${n}`} />)
    expect(html).toContain('先读五章')
    expect(html).toContain('这一章不在路径上')
    expect(html).toContain('href="/dao/daodejing/8"')
    expect(wrap(<SkipRow n={3} onOpen={() => {}} />)).toContain('略 3 段')
  })
})

describe('分行读', () => {
  it('道德经排比章带 pl,开关是 .switch', () => {
    expect(chunk('dao/daodejing', 2).ch['2'].pl).toBe(1)
    const html = wrap(<LinesSwitch on={false} onChange={() => {}} />)
    expect(html).toContain('role="switch"')
    expect(html).toContain('switch--sm')
    expect(html).toContain('aria-checked="false"')
  })
})

describe('论证骨架摊开', () => {
  it('孙子始计「五事七计」一步带三组列举;摊开成表,一行一项、右栏是原文那一句', () => {
    const plan = planPara(L('bing/sunzi', 1), 1, '', true, ALL)
    const step = plan.heads.find((h) => h.type === 'step')
    expect(step.lists.map((l) => l[0])).toEqual(['五事', '将之五德', '七计'])
    const [, items] = step.lists[0]
    expect(items[0]).toEqual(['道', 1, '道者，令民与上同意，可与之死，可与之生，而不畏危也'])
    const html = wrap(<StepHead n={2} t={step.t} g={step.g} lists={step.lists} textOf={() => ''} />)
    expect(html).toContain('摊开 · 3 组列举')
  })
  it('摊开表连续同句只出一次:孙子「将之五德」五项同引一句,首行出句、其余「同上」', () => {
    const step = planPara(L('bing/sunzi', 1), 1, '', true, ALL).heads.find((h) => h.type === 'step')
    const [, wude] = step.lists.find((l) => l[0] === '将之五德')
    const rows = listRows(wude, () => '')
    expect(rows.map((r) => r.same)).toEqual([false, true, true, true, true])
    expect(rows[0].line).toBe('将者，智、信、仁、勇、严也')
    const html = wrap(<ListTable title="将之五德" items={wude} textOf={() => ''} jump={() => {}} />)
    expect(html.split('>将者，智、信、仁、勇、严也<').length - 1).toBe(1)   // 正文只首行出一次(其余四行只在 aria-label / title 里)
    expect(html.split('>同上<').length - 1).toBe(4)
    // 句子各不相同的(五事)不并
    expect(listRows(step.lists[0][1], () => '').some((r) => r.same)).toBe(false)
  })
  it('列举项右栏:引句就是名目时取那一段里含它的那一句', () => {
    const o = '主孰有道？将孰有能？天地孰得？'
    expect(listLine('将孰有能', 0, null, () => o)).toBe(o)
    const long = `${'甲'.repeat(30)}。将孰有能，${'乙'.repeat(40)}。`
    expect(listLine('将孰有能', 0, null, () => long)).toBe(`将孰有能，${'乙'.repeat(40)}。`)
    expect(listLine('道', 0, '道者，令民与上同意', () => long)).toBe('道者，令民与上同意')
  })
})

describe('节在段中起', () => {
  it('列子 · 天瑞「列子见百岁髑髅」:节头插在 k 处,左侧细线只从那里画起(ruleFrom),整段在故事里的才整段画', () => {
    const l = L('dao/liezi', 1)
    const x = l.C.x.find((s) => s.n === '列子见百岁髑髅')
    const text = '前面的议论。子列子适卫，食于道……'
    const plan = planPara(l, x.f, text, false, ALL)
    expect(plan.inserts.find((i) => i.type === 'sec').at).toBe(text.indexOf('子列子适卫'))
    expect(plan.ruleFrom).toBe(true)
    expect(plan.rule).toBe(false)
    // 故事中间的段:整段画
    const mid = l.C.x.find((s) => s.r && s.t > s.f)
    if (mid) expect(planPara(l, mid.f + 1, '……', false, ALL).rule).toBe(true)
  })
})
