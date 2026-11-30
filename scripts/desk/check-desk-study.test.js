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

  it('marks:label / card 须是字符串;open / close 可为数组;says 的 who / k / n', () => {
    const r = run(base({ cards: { a: { name: '甲' } }, marks: { 1: { 1: { label: ['甲', '乙'], card: ['a'], open: ['x', 'y'], close: ['y', 'x'] } } } }))
    expect(has(r, /label 须是字符串/)).toBe(true)
    expect(has(r, /card 须是字符串/)).toBe(true)
    expect(has(r, /交叉|开了/)).toBe(false)
    const says = (sy) => run(base({ speakers: { kongzi: { name: '孔子' } }, marks: { 1: { 1: { says: [sy] } } } }))
    expect(says({ k: '子曰', who: 'kongzi' }).errors).toEqual([])
    expect(has(says({ k: '子曰', who: 'zigong' }), /who「zigong」没定义/)).toBe(true)
    expect(has(says({ k: '有子曰', who: 'kongzi' }), /k「有子曰」不是/)).toBe(true)
    expect(has(says({ k: '子曰', who: 'kongzi', n: 2 }), /n=2 不对/)).toBe(true)
  })

  it('骨架的步可以从段中间起:写 k,同段的几步按起点先后排', () => {
    const o = BOOK.chapters[0].segs[1].o
    const a = [...o].slice(0, 2).join(''), b = [...o].slice(3, 5).join('')
    const sk = (steps) => run(base({ skeleton: { 1: { thesis: '论', steps } } }))
    expect(sk([{ title: '一', from: 0, to: 1 }, { title: '二', from: 1, to: 1, k: b }]).errors).toEqual([])
    expect(has(sk([{ title: '一', from: 0, to: 1 }, { title: '二', from: 1, to: 1 }]), /同段接着起的步要写 k/)).toBe(true)
    expect(has(sk([{ title: '一', from: 1, to: 1, k: b }, { title: '二', from: 1, to: 1, k: a }]), /起点不在前一步之后/)).toBe(true)
    expect(has(sk([{ title: '一', from: 0, to: 1 }, { title: '二', from: 1, to: 1, k: '原文里没有的字' }]), /不是第 1 段原文的子串/)).toBe(true)
  })

  it('骨架的列举 lists:落点在本章,at.k 与名目 k 都是原文子串;旧 items 报错', () => {
    const sk = (step) => run(base({ skeleton: { 1: { thesis: '论', steps: [{ title: '步', from: 0, to: 1, ...step }] } } }))
    expect(sk({ lists: [{ title: '二事', items: [{ k: '学', at: { ch: 1, seg: 1, k: '学而时习之' } }] }] }).errors).toEqual([])
    expect(has(sk({ lists: [{ title: '二事', items: [{ k: '思', at: { ch: 1, seg: 1, k: '学而时习之' } }] }] }), /名目「思」不是/)).toBe(true)
    expect(has(sk({ lists: [{ title: '二事', items: [{ k: '学', at: { ch: 2, seg: 1 } }] }] }), /落点不在本章/)).toBe(true)
    expect(has(sk({ items: [{ k: '学', at: { ch: 1, seg: 1 } }] }), /items 已取消/)).toBe(true)
  })

  it('整章的层 chapters:章存在、各层不重叠、card 有定义', () => {
    const ly = (layers) => run(base({ cards: { c: { name: '卡' } }, layers }))
    expect(ly({ a: { name: '上', chapters: { from: 1, to: 1 }, card: 'c' }, b: { name: '下', chapters: { from: 2, to: 2 } } }).errors).toEqual([])
    expect(has(ly({ a: { name: '上', chapters: { from: 1, to: 2 } }, b: { name: '下', chapters: { from: 2, to: 2 } } }), /重叠/)).toBe(true)
    expect(has(ly({ a: { name: '上', chapters: { from: 1, to: 3 } } }), /没有第 3 章/)).toBe(true)
    expect(has(ly({ a: { name: '上', card: 'nope' } }), /card「nope」没定义/)).toBe(true)
  })

  it('第二目录 indexes 与 parallel', () => {
    const sets = { 'person:zigong': { kind: 'person', name: '子贡', items: [{ at: { ch: 2, seg: 1 } }] } }
    const ix = (items, extra = {}) => run(base({ sets, indexes: [{ key: 'k', title: '目', items, ...extra }] }))
    expect(ix([{ title: '言语', sets: ['person:zigong'] }, { title: '学', at: { ch: 1, seg: 1 }, tags: ['person:zigong'] }]).errors).toEqual([])
    expect(has(ix([{ title: '言语', sets: ['person:x'] }]), /sets 里的「person:x」没定义/)).toBe(true)
    expect(has(ix([{ title: '空' }]), /去不了哪里/)).toBe(true)
    expect(has(ix([{ title: '卡', card: 'nope' }]), /card「nope」没定义/)).toBe(true)
    expect(has(ix([]), /items 至少要有一条/)).toBe(true)
    expect(has(run(base({ outline: { kind: 'list', fables: [] } })), /不认识的键「fables」/)).toBe(true)
    expect(run(base({ parallel: [1, 2] })).errors).toEqual([])
    expect(has(run(base({ parallel: [1, 3] })), /没有第 3 章/)).toBe(true)
    expect(has(run(base({ parallel: [1, 1] })), /写了两次/)).toBe(true)
  })

  it('卡的成语、汇读条目的 story、path 的 rule', () => {
    const cy = (c) => run(base({ cards: { a: { name: '甲', chengyu: [c] } } }))
    expect(cy({ text: '学而时习', from: '学而时习之', later: true, at: { ch: 1, seg: 1, k: '学而时习之' } }).errors).toEqual([])
    expect(has(cy({ text: '温故知新', from: '温故而知新', at: { ch: 1, seg: 1 } }), /from「温故而知新」不是/)).toBe(true)
    expect(has(cy({ from: '学而' }), /缺 text/)).toBe(true)
    const st = (story) => run(base({ marks: { 1: { 1: { open: 'story:a', close: 'story:a' } } }, sets: { 'motif:x': { kind: 'motif', name: '学', items: [{ at: { ch: 1, seg: 1 }, story }] } } }))
    expect(st('story:a').errors).toEqual([])
    expect(has(st('a'), /story「a」不是 marks 里开过的节/)).toBe(true)
    expect(run(base({ paths: [{ key: 's', title: '只读故事', rule: 'story' }] })).errors).toEqual([])
    expect(has(run(base({ paths: [{ key: 's', title: '只读故事', rule: '故事' }] })), /rule「故事」不在/)).toBe(true)
    expect(has(run(base({ paths: [{ key: 's', title: '空' }] })), /没说走哪些段/)).toBe(true)
  })
})

// —— 自测(quiz):题型白名单、recite 指得到、这本书出不出得来 ——
describe('读法包闸 · 自测', () => {
  // 一章十段:四条名句、四个人各开口一段、一段两人对话
  const QB = {
    chapters: [
      { no: 1, segs: [
        { o: '甲曰：学而时习之，不亦说乎？' }, { o: '乙曰：温故而知新，可以为师矣。' }, { o: '丙曰：三人行，必有我师焉。' },
        { o: '丁曰：知之为知之，不知为不知。' }, { o: '戊问。甲曰：可。' }, { o: '道，天，地，将，法。' },
      ] },
      ...Array.from({ length: 4 }, (_, i) => ({ no: i + 2, gua: { binary: ['111111', '000000', '100010', '010001'][i] }, segs: [{ o: '卦' }] })),
    ],
  }
  const ok4 = [0, 1, 2, 3].map((s) => ({ ch: 1, seg: s }))
  const sp = { jia: { name: '甲' }, yi: { name: '乙' }, bing: { name: '丙' }, ding: { name: '丁' }, wu: { name: '戊' } }
  const says = { 1: { 0: { says: [{ k: '甲曰', who: 'jia' }] }, 1: { says: [{ k: '乙曰', who: 'yi' }] }, 2: { says: [{ k: '丙曰', who: 'bing' }] }, 3: { says: [{ k: '丁曰', who: 'ding' }] }, 4: { says: [{ k: '戊问', who: 'wu' }, { k: '甲曰', who: 'jia' }] } } }
  const q = (extra) => checkStudy(base(extra), QB)
  const bad = (r, re) => r.errors.some((e) => re.test(e))

  it('splitLine:按句读切上句与下文,冒号引子并进上句;只有一句的切不开', async () => {
    const { splitLine } = await import('./check-desk-study.mjs')
    expect(splitLine('道可道，非常道')).toEqual({ upper: '道可道，', lower: '非常道' })
    expect(splitLine('象曰：天行健，君子以自强不息。')).toEqual({ upper: '象曰：天行健，', lower: '君子以自强不息。' })
    expect(splitLine('象曰：山上有泽，咸；君子以虚受人。')).toEqual({ upper: '象曰：山上有泽，咸；', lower: '君子以虚受人。' })
    expect(splitLine('学而时习之，不亦说乎？有朋自远方来，不亦乐乎？')).toEqual({ upper: '学而时习之，不亦说乎？', lower: '有朋自远方来，不亦乐乎？' })
    expect(splitLine('上善若水')).toBe(null)
    expect(splitLine('子曰：「学而时习之。」')).toBe(null)
  })

  it('kind 白名单、只认 kind / title / recite、title 必填', () => {
    expect(bad(q({ quiz: [{ kind: 'essay', title: '作文' }] }), /kind「essay」不在/)).toBe(true)
    expect(bad(q({ quiz: [{ kind: 'gua-name', title: '认卦', set: 'x' }] }), /不认识的键「set」/)).toBe(true)
    expect(bad(q({ quiz: [{ kind: 'gua-name' }] }), /缺 title/)).toBe(true)
    expect(q({ quiz: [{ kind: 'gua-name', title: '认卦' }] }).errors).toEqual([])
  })

  it('next-line:recite 指到的组须存在,且切得开的条凑得齐四个选项;recite 只给 next-line', () => {
    const recite = [{ title: '名句', items: ok4 }, { title: '三条', items: ok4.slice(0, 3) }]
    expect(q({ recite, quiz: [{ kind: 'next-line', title: '接下句', recite: '名句' }] }).errors).toEqual([])
    expect(q({ recite, quiz: [{ kind: 'next-line', title: '接下句' }] }).errors).toEqual([])   // 省了取第一组
    expect(bad(q({ recite, quiz: [{ kind: 'next-line', title: '接下句', recite: '没有' }] }), /没有背诵组「没有」/)).toBe(true)
    expect(bad(q({ recite, quiz: [{ kind: 'next-line', title: '接下句', recite: '三条' }] }), /凑不齐四个选项/)).toBe(true)
    expect(bad(q({ quiz: [{ kind: 'next-line', title: '接下句' }] }), /没有背诵组/)).toBe(true)
    expect(bad(q({ recite, quiz: [{ kind: 'gua-name', title: '认卦', recite: '名句' }] }), /recite 只给/)).toBe(true)
  })

  it('who-said:要有 speakers 与一人开口的段,开口的人凑得齐四位', () => {
    expect(q({ speakers: sp, marks: says, quiz: [{ kind: 'who-said', title: '这是谁说的' }] }).errors).toEqual([])
    expect(bad(q({ quiz: [{ kind: 'who-said', title: '这是谁说的' }] }), /没有说话人/)).toBe(true)
    const three = { 1: { 0: says[1][0], 1: says[1][1], 2: says[1][2] } }
    expect(bad(q({ speakers: sp, marks: three, quiz: [{ kind: 'who-said', title: '这是谁说的' }] }), /只有 3 位/)).toBe(true)
  })

  it('list-recall:骨架里要有 3–12 项的列举', () => {
    const items = (n) => Array.from({ length: n }, (_, i) => ({ k: '道天地将法'[i % 5], at: { ch: 1, seg: 5 } }))
    const sk = (n) => ({ 1: { thesis: '论', steps: [{ title: '五事', from: 0, to: 5, lists: [{ title: '五事', items: items(n) }] }] } })
    expect(q({ skeleton: sk(5), quiz: [{ kind: 'list-recall', title: '五事是哪五事' }] }).errors).toEqual([])
    expect(bad(q({ skeleton: sk(2), quiz: [{ kind: 'list-recall', title: '五事是哪五事' }] }), /3–12 项/)).toBe(true)
    expect(bad(q({ quiz: [{ kind: 'list-recall', title: '五事是哪五事' }] }), /3–12 项/)).toBe(true)
  })

  it('chengyu-source:带成语的故事凑得齐四则', () => {
    const card = (n) => ({ name: n, chengyu: [{ text: n + '成语', from: '学而时习之', at: { ch: 1, seg: 0, k: '学而时习之' } }] })
    const cards4 = { a: card('甲则'), b: card('乙则'), c: card('丙则'), d: card('丁则') }
    expect(q({ cards: cards4, quiz: [{ kind: 'chengyu-source', title: '成语出自哪一则' }] }).errors).toEqual([])
    const { d: _d, ...cards3 } = cards4
    expect(bad(q({ cards: cards3, quiz: [{ kind: 'chengyu-source', title: '成语出自哪一则' }] }), /只有 3 则/)).toBe(true)
    expect(bad(q({ quiz: [{ kind: 'chengyu-source', title: '成语出自哪一则' }] }), /没有成语/)).toBe(true)
  })

  it('gua-name:书里要有带卦画的章', () => {
    expect(q({ quiz: [{ kind: 'gua-name', title: '认卦' }] }).errors).toEqual([])
    expect(bad(run(base({ quiz: [{ kind: 'gua-name', title: '认卦' }] })), /带卦画的章只有 0 个/)).toBe(true)
  })
})
