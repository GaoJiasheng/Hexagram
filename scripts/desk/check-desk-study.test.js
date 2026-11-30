// 读法包 v1 的闸(scripts/desk/check-desk-study.mjs):用内联的假书、假读法包逐条试规则。
import { describe, it, expect } from 'vitest'
import { checkStudy } from './check-desk-study.mjs'

// 两章的假书:第 1 章三段、第 2 章两段
const BOOK = {
  chapters: [
    { no: 1, segs: [{ o: '学而第一' }, { o: '子曰：学而时习之，不亦说乎？' }, { o: '有子曰：其为人也孝弟。' }] },
    { no: 2, segs: [{ o: '为政第二' }, { o: '子贡问君子。子曰：先行其言而后从之。' }] },
  ],
}
const base = (extra = {}) => ({ book: 'fake', v: 1, ...extra })
const run = (p) => checkStudy(p, BOOK)
const has = (r, re) => r.errors.some((e) => re.test(e))

describe('读法包闸', () => {
  it('空包只要 book 与 v 就过;老字段 wenyan / gua 认得', () => {
    expect(run(base()).errors).toEqual([])
    expect(run(base({ wenyan: {}, gua: {} })).errors).toEqual([])
    expect(has(run({ book: 'fake' }), /v 应为 1/)).toBe(true)
    expect(has(run(base({ marx: {} })), /不认识的键「marx」/)).toBe(true)
  })

  it('落点:章段须存在,k 须是该段原文子串', () => {
    const ok = run(base({ xrefs: [{ kind: 'echo', from: { ch: 1, seg: 1, k: '学而时习之' }, to: { ch: 2 } }] }))
    expect(ok.errors).toEqual([])
    expect(has(run(base({ xrefs: [{ kind: 'echo', from: { ch: 3, seg: 0 }, to: { ch: 1 } }] })), /没有第 3 章/)).toBe(true)
    expect(has(run(base({ xrefs: [{ kind: 'echo', from: { ch: 1, seg: 9 }, to: { ch: 1 } }] })), /只有 3 段/)).toBe(true)
    const r = run(base({ xrefs: [{ kind: 'echo', from: { ch: 1, seg: 1, k: '温故知新' }, to: { ch: 1 } }] }))
    expect(has(r, /fake · xrefs\[0\]\.from.*k 不是该段原文的子串/)).toBe(true)
  })

  it('marks 引用的 layer / card / speaker 须有定义', () => {
    const r = run(base({ layers: { jing: { name: '经', style: 'flush' } }, marks: { 1: { 0: { layer: 'jing', card: 'nope', speaker: 'kongzi' } } } }))
    expect(has(r, /marks\.1\.0.*card「nope」没定义/)).toBe(true)
    expect(has(r, /speaker「kongzi」没定义/)).toBe(true)
    expect(has(r, /layer/)).toBe(false)
    expect(has(run(base({ layers: { jing: { name: '经', style: 'bold' } } })), /style「bold」/)).toBe(true)
  })

  it('open / close 成对、不交叉;一段之内可以自开自关', () => {
    const mk = (marks) => run(base({ marks }))
    expect(mk({ 1: { 0: { open: 'a' }, 2: { close: 'a' } } }).errors).toEqual([])
    expect(mk({ 1: { 1: { open: 'a', close: 'a' } } }).errors).toEqual([])
    expect(mk({ 1: { 0: { open: 'a' }, 1: { open: 'b' }, 2: { close: 'b' } }, 2: { 0: { close: 'a' } } }).errors).toEqual([])
    expect(has(mk({ 1: { 0: { open: 'a' } } }), /节「a」开了没关/)).toBe(true)
    expect(has(mk({ 1: { 1: { close: 'a' } } }), /关「a」前没有开/)).toBe(true)
    expect(has(mk({ 1: { 0: { open: 'a' }, 1: { open: 'b' }, 2: { close: 'a' } }, 2: { 0: { close: 'b' } } }), /交叉/)).toBe(true)
  })

  it('outline 同级连续不重叠、子块在父块之内', () => {
    const tree = (nodes) => run(base({ outline: { kind: 'tree', nodes } }))
    expect(tree([{ title: '上', from: 1, to: 1 }, { title: '下', from: 2, to: 2 }]).errors).toEqual([])
    expect(has(tree([{ title: '上', from: 1, to: 2 }, { title: '下', from: 2, to: 2 }]), /重叠/)).toBe(true)
    expect(has(tree([{ title: '上', from: 1, to: 1, children: [{ title: '子', from: 1, to: 2 }] }]), /出了上一级/)).toBe(true)
    const gap = { chapters: [...BOOK.chapters, { no: 3, segs: [{ o: '八佾第三' }] }] }
    expect(checkStudy(base({ outline: { kind: 'tree', nodes: [{ title: 'a', from: 1, to: 1 }, { title: 'b', from: 3, to: 3 }] } }), gap).errors.some((e) => /断了/.test(e))).toBe(true)
  })

  it('sets 非空;person 的名字须在所指段里', () => {
    expect(has(run(base({ sets: { 'concept:ren': { kind: 'concept', name: '仁', items: [] } } })), /items 至少要有一条/)).toBe(true)
    const p = (at) => run(base({ sets: { 'person:zigong': { kind: 'person', name: '子贡', items: [{ at }] } } }))
    expect(p({ ch: 2, seg: 1 }).errors).toEqual([])
    expect(has(p({ ch: 1, seg: 1 }), /人名「子贡」不在该段原文里/)).toBe(true)
  })

  it('卡:eg.q 须是落点原文子串;没有落点的列为站外引文;see 须有定义', () => {
    const card = (eg, see) => run(base({ cards: { a: { name: '甲', brief: '一句', body: ['正文'], eg, see } } }))
    expect(card({ q: '学而时习之', from: '学而', at: { ch: 1, seg: 1 } }).errors).toEqual([])
    expect(has(card({ q: '温故而知新', from: '为政', at: { ch: 1, seg: 1 } }), /cards\.a\.eg.*不是落点/)).toBe(true)
    const off = card({ q: '书外一句', from: '史记' })
    expect(off.errors).toEqual([])
    expect(off.offsite).toEqual([{ book: 'fake', card: 'a', q: '书外一句', from: '史记' }])
    expect(has(card(undefined, ['b']), /see 里的「b」没定义/)).toBe(true)
  })

  it('字数上限', () => {
    const long = (n) => '字'.repeat(n)
    expect(has(run(base({ cards: { a: { name: '甲', brief: long(61) } } })), /brief 61 字,超过 60/)).toBe(true)
    expect(has(run(base({ cards: { a: { name: '甲', body: [long(161)] } } })), /body\[0\].*超过 160/)).toBe(true)
    expect(has(run(base({ marks: { 1: { 1: { gist: long(31) } } } })), /gist 31 字/)).toBe(true)
    expect(has(run(base({ paths: [{ key: 'p', title: '路', note: long(41), items: [{ ch: 1 }] }] })), /note 41 字/)).toBe(true)
  })
})
