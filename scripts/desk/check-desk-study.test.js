// 读法包 v1 的闸(scripts/desk/check-desk-study.mjs):用内联的假书、假读法包逐条试规则。
import { describe, it, expect } from 'vitest'
import { checkStudy, collectBackrefs } from './check-desk-study.mjs'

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

  it('段旨 / 步旨不许「述」「言」起头', () => {
    expect(has(run(base({ marks: { 1: { 1: { gist: '述东方诸佛同说诚实言' } } } })), /段旨以「述」起头/)).toBe(true)
    expect(has(run(base({ marks: { 1: { 1: { gist: '诸佛同说诚实言' } } } })), /起头/)).toBe(false)
    expect(has(run(base({ skeleton: { 1: { thesis: '论', steps: [{ title: '步', from: 0, to: 1, gist: '言谈须有义法' }] } } })), /步旨以「言」起头/)).toBe(true)
  })

  it('段旨 / 步旨不许「本段」「原文」「书里」「作者」…或开头几字内「指出」起头', () => {
    for (const [g, head] of [['原文里说衄家不可发汗', '原文'], ['书里记玄觉号一宿觉', '书里'], ['本段讲列子居郑圃', '本段'], ['作者主张按五帝后裔定五德', '作者'], ['这里说的是测隐', '这里'], ['指出天下之害起于不相爱', '指出'], ['墨子指出教人学而执有命相悖', '墨子指出'], ['引诸家论将，指出勇非全才', '引诸家论将，指出']]) {
      expect(has(run(base({ marks: { 1: { 1: { gist: g } } } })), new RegExp(`段旨以「${head}」起头`))).toBe(true)
    }
    expect(has(run(base({ skeleton: { 1: { thesis: '论', steps: [{ title: '步', from: 0, to: 1, gist: '承上指出偏材非中庸之德' }] } } })), /步旨以「承上指出」起头/)).toBe(true)
    // 说出内容的写法不误伤:「原道」不是「原文」,「指出」落在第七字以后不算起头
    // 「原文谓 / 原文判 / 原文论」是中医治则判语必带的标注(研习不诊疗),不算套话
    for (const g of ['原文谓衄家不可发汗', '原文判为葛根汤证', '原文论自缢者救治难易', '原道一篇推本仁义','墨子以义责攻宋之失', '荀子驳孟子性善之说，指出其不察', '这一步收束全章']) {
      expect(has(run(base({ marks: { 1: { 1: { gist: g } } } })), /起头/)).toBe(false)
    }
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
    // 题名把名目列全了,出列举题等于题面自带答案(大学「定静安虑得」)
    const three = [{ k: '学', at: { ch: 1, seg: 1 } }, { k: '习', at: { ch: 1, seg: 1 } }, { k: '说', at: { ch: 1, seg: 1 } }]
    expect(has(sk({ lists: [{ title: '学习说', items: three }] }), /题面自带答案/)).toBe(true)
    expect(sk({ lists: [{ title: '开篇的三字', items: three }] }).errors).toEqual([])
  })

  it('整章的层 chapters:章存在、各层不重叠、card 有定义', () => {
    const ly = (layers) => run(base({ cards: { c: { name: '卡' } }, layers }))
    expect(ly({ a: { name: '上', chapters: { from: 1, to: 1 }, card: 'c' }, b: { name: '下', chapters: { from: 2, to: 2 } } }).errors).toEqual([])
    expect(has(ly({ a: { name: '上', chapters: { from: 1, to: 2 } }, b: { name: '下', chapters: { from: 2, to: 2 } } }), /重叠/)).toBe(true)
    expect(has(ly({ a: { name: '上', chapters: { from: 1, to: 3 } } }), /没有第 3 章/)).toBe(true)
    expect(has(ly({ a: { name: '上', card: 'nope' } }), /card「nope」没定义/)).toBe(true)
  })

  it('层的 head 只认 kicker', () => {
    const ly = (layers) => run(base({ layers }))
    expect(ly({ a: { name: '事例', style: 'rule', head: 'kicker' } }).errors).toEqual([])
    expect(has(ly({ a: { name: '事例', style: 'rule', head: 'name' } }), /head「name」只能是 kicker/)).toBe(true)
    expect(has(ly({ a: { name: '事例', style: 'rule', head: 1 } }), /head「1」只能是 kicker/)).toBe(true)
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
    const { splitLine, clauses: clausesOf } = await import('./check-desk-study.mjs')
    expect(splitLine('道可道，非常道')).toEqual({ upper: '道可道，', lower: '非常道' })
    expect(splitLine('象曰：天行健，君子以自强不息。')).toEqual({ upper: '象曰：天行健，', lower: '君子以自强不息。' })
    expect(splitLine('象曰：山上有泽，咸；君子以虚受人。')).toEqual({ upper: '象曰：山上有泽，咸；', lower: '君子以虚受人。' })
    expect(splitLine('学而时习之，不亦说乎？有朋自远方来，不亦乐乎？')).toEqual({ upper: '学而时习之，不亦说乎？', lower: '有朋自远方来，不亦乐乎？' })
    expect(splitLine('上善若水')).toBe(null)
    // 信心铭:空白隔开的四字句,四句一条从中间切;菜根谭后集:顿号当逗号,对仗两半从中间切
    expect(splitLine('至道无难  唯嫌拣择  但莫憎爱  洞然明白')).toEqual({ upper: '至道无难  唯嫌拣择', lower: '但莫憎爱  洞然明白' })
    expect(splitLine('毫厘有差  天地悬隔')).toEqual({ upper: '毫厘有差', lower: '天地悬隔' })
    expect(splitLine('听静夜之钟声、唤醒梦中之梦、观澄潭之月影、窥见身外之身。')).toEqual({ upper: '听静夜之钟声、唤醒梦中之梦、', lower: '观澄潭之月影、窥见身外之身。' })
    expect(clausesOf('先明四轻、二重、一信。')).toEqual(['先明四轻、二重、一信。'])
    expect(splitLine('宠辱不惊、闲看庭前花开花落。去留无意、漫随天外云巻云舒。')).toEqual({ upper: '宠辱不惊、闲看庭前花开花落。', lower: '去留无意、漫随天外云巻云舒。' })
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
    const card = (n) => ({ name: n, chengyu: [{ text: n.slice(0, 1) + '之言', from: '学而时习之', at: { ch: 1, seg: 0, k: '学而时习之' } }] })
    const cards4 = { a: card('甲则'), b: card('乙则'), c: card('丙则'), d: card('丁则') }
    expect(q({ cards: cards4, quiz: [{ kind: 'chengyu-source', title: '成语出自哪一则' }] }).errors).toEqual([])
    const { d: _d, ...cards3 } = cards4
    expect(bad(q({ cards: cards3, quiz: [{ kind: 'chengyu-source', title: '成语出自哪一则' }] }), /只有 3 则/)).toBe(true)
    expect(bad(q({ quiz: [{ kind: 'chengyu-source', title: '成语出自哪一则' }] }), /没有成语/)).toBe(true)
  })

  it('chengyu-source:成语与则名相同或互为子串的不算题源(题面即答案)', () => {
    const card = (n, t) => ({ name: n, chengyu: [{ text: t, from: '学而时习之', at: { ch: 1, seg: 0, k: '学而时习之' } }] })
    const give = { a: card('庖丁解牛', '庖丁解牛'), b: card('呆若木鸡', '木鸡'), c: card('木鸡', '呆若木鸡'), d: card('丁则', '丁则之言') }
    expect(bad(q({ cards: give, quiz: [{ kind: 'chengyu-source', title: '成语出自哪一则' }] }), /都与则名相同或互为子串\(4 条\)/)).toBe(true)
    const mixed = { ...give, d: card('丁则', '他山之石') }
    expect(q({ cards: mixed, quiz: [{ kind: 'chengyu-source', title: '成语出自哪一则' }] }).errors).toEqual([])
  })

  it('gua-name:书里要有带卦画的章', () => {
    expect(q({ quiz: [{ kind: 'gua-name', title: '认卦' }] }).errors).toEqual([])
    expect(bad(run(base({ quiz: [{ kind: 'gua-name', title: '认卦' }] })), /带卦画的章只有 0 个/)).toBe(true)
  })

  // whom:一章十四段「某问。子曰：答n。」,五位问者轮着问
  const WB = { chapters: [{ no: 1, segs: Array.from({ length: 14 }, (_, i) => ({ o: `${'甲乙丙丁戊'[i % 5]}问仁。子曰：答语第${i}条。` })) }] }
  const wsp = { kongzi: { name: '孔子' }, jia: { name: '甲' }, yi: { name: '乙' }, bing: { name: '丙' }, ding: { name: '丁' }, wu: { name: '戊' }, shi: { name: '诗', kind: 'book' } }
  const ids = ['jia', 'yi', 'bing', 'ding', 'wu']
  const witems = (n) => Array.from({ length: n }, (_, i) => ({ ch: 1, seg: i, k: `答语第${i}条`, who: ids[i % 5] }))
  const wq = (items, extra = {}) => checkStudy(base({ speakers: wsp, quiz: [{ kind: 'whom', title: '这是对谁说的', items }], ...extra }), WB)

  it('whom:k 回查、who 指得到、k 不重复、≥ 12 条才出得了题(正)', () => {
    expect(wq(witems(14)).errors).toEqual([])
    expect(wq(witems(12)).errors).toEqual([])
  })

  it('whom:回查不上、指不到、重复、条数不够、多余的键都报(反)', () => {
    const it0 = witems(14)
    expect(bad(wq([{ ...it0[0], k: '没有这句' }, ...it0.slice(1)]), /k「没有这句」不是该段原文的子串/)).toBe(true)
    expect(bad(wq([{ ...it0[0], who: 'nobody' }, ...it0.slice(1)]), /who「nobody」不在 speakers 里/)).toBe(true)
    expect(bad(wq([{ ...it0[0], who: 'shi' }, ...it0.slice(1)]), /是引书/)).toBe(true)
    expect(bad(wq([...it0, { ...it0[3] }]), /k「答语第3条」重复/)).toBe(true)
    expect(bad(wq([{ ...it0[0], at: 1 }, ...it0.slice(1)]), /不认识的键「at」/)).toBe(true)
    expect(bad(wq(witems(11)), /好的题源只有 11 条/)).toBe(true)
    expect(bad(wq(undefined), /items 须是数组/)).toBe(true)
    // 别的题型照旧不许带 items
    expect(bad(q({ quiz: [{ kind: 'gua-name', title: '认卦', items: [] }] }), /不认识的键「items」/)).toBe(true)
  })
})

// ————— S2 第一批的增补:跨书落点 / 引书说话人 / chain 与多图 / 辨伪 / 叠章 / 反向互指 —————
describe('读法包闸 · S2 增补', () => {
  const OTHER = { chapters: [{ no: 1, segs: [{ o: '诗三百' }, { o: '邦畿千里，维民所止。' }] }] }
  const books = (id) => (id === 'other' ? OTHER : id === 'fake' ? BOOK : null)
  const bk = (extra = {}) => ({ book: 'fake', v: 1, ...extra })
  const r = (p, o = { books }) => checkStudy(p, BOOK, o)
  const bad = (res, re) => res.errors.some((e) => re.test(e))
  const far = (k = '邦畿千里') => ({ book: 'other', ch: 1, seg: 1, k })

  it('K 跨书落点:回查别的书的章、段、k;from 不许带 book;写成本书自己算错;不传取书函数没法核', () => {
    const x = (to) => bk({ xrefs: [{ kind: 'quote', from: { ch: 1, seg: 1 }, to }] })
    expect(r(x(far())).errors).toEqual([])
    expect(bad(r(x(far('不在其中'))), /k 不是该段原文的子串/)).toBe(true)
    expect(bad(r(x({ book: 'other', ch: 2 })), /没有第 2 章/)).toBe(true)
    expect(bad(r(x({ book: 'other', ch: 1, seg: 9 })), /只有 2 段/)).toBe(true)
    expect(bad(r(x({ ...far(), book: 'ghost' })), /book「ghost」不在清单里/)).toBe(true)
    expect(bad(r(x({ ...far(), book: 'fake' })), /写 book|book 是本书自己/)).toBe(true)
    expect(bad(r(bk({ xrefs: [{ kind: 'quote', from: { book: 'other', ch: 1, seg: 1 }, to: { ch: 1 } }] })), /这里不许带 book/)).toBe(true)
    expect(bad(r(x(far()), {}), /没法核跨书落点/)).toBe(true)
    // 说明卡 eg.at、汇读条目 at 同样可以跨书
    expect(r(bk({ cards: { a: { name: '甲', eg: { q: '邦畿千里', from: '玄鸟', at: far() } } } })).errors).toEqual([])
  })

  it('F 引书说话人:kind 只认 book;book 须在清单;who-said 不把引书算作人', () => {
    const sp = (o) => bk({ speakers: { shi: { name: '诗', ...o } } })
    expect(r(sp({ kind: 'book', book: 'other' })).errors).toEqual([])
    expect(r(sp({ kind: 'book' })).errors).toEqual([])
    expect(bad(r(sp({ kind: 'person' })), /只认 "book"/)).toBe(true)
    expect(bad(r(sp({ kind: 'book', book: 'ghost' })), /不在清单里/)).toBe(true)
    expect(bad(r(sp({ book: 'other' })), /book 只给 kind/)).toBe(true)
    const marks = { 1: { 1: { says: [{ k: '子曰', who: 'shi' }] } } }
    // 全是引书说话人 → 「没有说话人」;不会因为引书凑数
    const only = bk({ speakers: { shi: { name: '诗', kind: 'book' } }, marks: { 1: { 2: { says: [{ k: '有子曰', who: 'shi' }] } } }, quiz: [{ kind: 'who-said', title: '谁说的' }] })
    expect(bad(r(only), /没有说话人/)).toBe(true)
    expect(marks).toBeTruthy()
  })

  it('F 设辞说话人 kind: "role":不进「这是谁说的」、不当问者、不挂 person 组、不出「只看一个人」、不带 book', () => {
    expect(r(bk({ speakers: { huo: { name: '或曰', kind: 'role' } } })).errors).toEqual([])
    expect(bad(r(bk({ speakers: { huo: { name: '或曰', kind: 'role', book: 'other' } } })), /book 只给 kind/)).toBe(true)
    const only = bk({ speakers: { huo: { name: '或曰', kind: 'role' } }, marks: { 1: { 2: { says: [{ k: '有子曰', who: 'huo' }] } } }, quiz: [{ kind: 'who-said', title: '谁说的' }] })
    expect(bad(r(only), /没有说话人/)).toBe(true)
    const set = bk({ speakers: { huo: { name: '有子', kind: 'role', set: 'person:huo' } }, sets: { 'person:huo': { kind: 'person', name: '有子', items: [{ at: { ch: 1, seg: 2 } }] } } })
    expect(bad(r(set), /引书 \/ 设辞.*不成按人汇读/)).toBe(true)
    const path = bk({ speakers: { huo: { name: '或曰', kind: 'role' } }, paths: [{ key: 'p', title: '只看', speaker: 'huo' }] })
    expect(bad(r(path), /设辞 \/ 泛称.*不出「只看一个人」/)).toBe(true)
  })

  it('E 按人汇读的宽限:段里没写出名字,但 k 正是本段开口标记归给这一组的说话人的那一处,也算;一组至少一条写出名字', () => {
    // 第 1 章第 1 段「子曰：……」归给有子(名字不在这一段),第 2 段「有子曰」写出了名字
    const pack = (items, extra = {}) => bk({
      speakers: { youzi: { name: '有子', set: 'person:youzi' } },
      marks: { 1: { 1: { says: [{ k: '子曰', who: 'youzi' }] }, 2: { says: [{ k: '有子曰', who: 'youzi' }] } } },
      sets: { 'person:youzi': { kind: 'person', name: '有子', items } },
      ...extra,
    })
    const named = { at: { ch: 1, seg: 2, k: '有子曰' } }
    const said = { at: { ch: 1, seg: 1, k: '子曰' } }
    expect(r(pack([named, said])).errors).toEqual([])
    // 只凭开口标记、一条名字都没有 → 整组报
    expect(bad(r(pack([said])), /都只凭开口标记/)).toBe(true)
    // k 不是开口标记的 k、或标记归给了别人 → 照旧报人名不在
    expect(bad(r(pack([named, { at: { ch: 1, seg: 1, k: '学而时习之' } }])), /人名「有子」不在该段原文里/)).toBe(true)
    const other = pack([named, said], { speakers: { youzi: { name: '有子', set: 'person:youzi' }, kongzi: { name: '孔子' } }, marks: { 1: { 1: { says: [{ k: '子曰', who: 'kongzi' }] }, 2: { says: [{ k: '有子曰', who: 'youzi' }] } } } })
    expect(bad(r(other), /人名「有子」不在该段原文里/)).toBe(true)
    // formula 不放宽
    expect(bad(r(bk({ sets: { 'formula:f': { kind: 'formula', name: '桂枝汤', items: [{ at: { ch: 1, seg: 1 } }] } } })), /名字「桂枝汤」不在该段原文里/)).toBe(true)
  })

  it('C chain 与多图:outline 可以是数组;chain 节点 title 必填、at / gloss 是落点、note ≤ 40', () => {
    const chain = { kind: 'chain', title: '链', nodes: [{ title: '格物', note: '一句', at: { ch: 1, seg: 1, k: '学而' }, gloss: far() }, { title: '致知' }] }
    expect(r(bk({ outline: chain })).errors).toEqual([])
    expect(r(bk({ outline: [{ kind: 'tree', nodes: [{ title: '全', from: 1, to: 2 }] }, chain] })).errors).toEqual([])
    expect(bad(r(bk({ outline: [chain, { kind: 'chain', nodes: [{ note: '无题' }] }] })), /outline\[1\].*缺 title/)).toBe(true)
    expect(bad(r(bk({ outline: { ...chain, nodes: [{ title: 'x', note: '字'.repeat(41) }] } })), /note 41 字/)).toBe(true)
    expect(bad(r(bk({ outline: { ...chain, nodes: [{ title: 'x', gloss: { ch: 1, seg: 9 } }] } })), /只有 3 段/)).toBe(true)
    expect(bad(r(bk({ outline: [{ kind: 'tree', nodes: [{ title: 'a', from: 1, to: 1 }, { title: 'b', from: 2, to: 2, gloss: { ch: 1, seg: 0 } }] }] })), /gloss 只给 chain/)).toBe(true)
  })

  // 伪书:假书两章,导读全文(含 ** 记号)
  const FBOOK = { chapters: [
    { no: 1, segs: [{ o: '人之情多矫。' }, { o: '子曰：巧言令色，足恭。' }], yanyi: ['此篇偷换了《论语》的原意，把告诫改成猜忌。'] },
    { no: 2, segs: [{ o: '此处缺三十六字。' }, { o: '信人莫若信己。' }] },
  ] }
  const DAODU = '本书**不见于**任何书目著录。传本来历不明，文字露馅。成书手法是拼贴。'
  const daodu = (b, d) => (b === 'fake' && d === 'luozhijing' ? DAODU : null)
  const ev = (quote) => ({ name: '证', brief: '一句', body: ['正文'], cites: [{ quote }] })
  const fg = (extra = {}) => bk({
    kind: 'forgery', source: { daodu: 'luozhijing' },
    dissect: { 1: { says: '说了什么', swap: '偷换在哪', leans: [{ note: '依附《论语》', at: far() }] }, 2: { says: '又说', swap: '又换', spot: '看缺字' } },
    cards: { 'ev:a': ev('不见于任何书目著录'), 'ev:b': ev('传本来历不明'), 'ev:c': ev('成书手法是拼贴') },
    indexes: [{ key: 'evidence', title: '凭什么', items: ['a', 'b', 'c'].map((k) => ({ title: k, card: 'ev:' + k })) }],
    ...extra,
  })
  const rf = (p, o = {}) => checkStudy(p, FBOOK, { books: (id) => (id === 'other' ? OTHER : id === 'fake' ? FBOOK : null), daodu, ...o })

  it('M 伪书:一个完整的包过闸;recite / quiz / paths 出现即错', () => {
    expect(rf(fg()).errors).toEqual([])
    for (const k of ['recite', 'quiz', 'paths']) expect(bad(rf(fg({ [k]: [] })), new RegExp(`伪书包不给 ${k}`))).toBe(true)
    expect(bad(rf(fg({ kind: 'fake' })), /只认 "forgery"/)).toBe(true)
  })

  it('M 伪书:source.daodu 必填且导读存在;每章都要有 dissect', () => {
    expect(bad(rf(fg({ source: undefined })), /须有 source\.daodu/)).toBe(true)
    expect(bad(rf(fg({ source: { daodu: 'nope' } })), /没有对应的导读/)).toBe(true)
    const p = fg(); delete p.dissect[2]
    expect(bad(rf(p), /第 2 章没有 dissect/)).toBe(true)
    expect(bad(rf(fg({ dissect: undefined })), /须有 dissect/)).toBe(true)
  })

  it('M dissect:says / swap 必填 ≤ 80,spot ≤ 60,leans.note 必填 ≤ 40,at 可跨书', () => {
    const d = (o) => fg({ dissect: { 1: { says: 's', swap: 'w', ...o }, 2: { says: 's', swap: 'w' } } })
    expect(rf(d({ leans: [] })).errors).toEqual([])
    expect(bad(rf(d({ says: undefined })), /dissect\.1.*缺 says/)).toBe(true)
    expect(bad(rf(d({ swap: '字'.repeat(81) })), /swap 81 字/)).toBe(true)
    expect(bad(rf(d({ spot: '字'.repeat(61) })), /spot 61 字/)).toBe(true)
    expect(bad(rf(d({ leans: [{ at: far() }] })), /leans\[0\].*缺 note/)).toBe(true)
    expect(bad(rf(d({ leans: [{ note: '字'.repeat(41) }] })), /note 41 字/)).toBe(true)
    expect(bad(rf(d({ leans: [{ note: 'x', at: { book: 'other', ch: 1, seg: 9 } }] })), /只有 2 段/)).toBe(true)
  })

  it('M 证据卡:至少三张 ev:、都挂在 evidence 组、有 cites、quote 是导读全文(去 ** 后)的子串', () => {
    const p = fg(); delete p.cards['ev:c']; p.indexes[0].items.pop()
    expect(bad(rf(p), /至少三张/)).toBe(true)
    const p2 = fg(); p2.indexes[0].items.pop()
    expect(bad(rf(p2), /cards\.ev:c.*没有挂在/)).toBe(true)
    const p3 = fg(); delete p3.cards['ev:a'].cites
    expect(bad(rf(p3), /cards\.ev:a.*须有 cites/)).toBe(true)
    const p4 = fg(); p4.cards['ev:a'].cites = [{ quote: '导读里没有的话' }]
    expect(bad(rf(p4), /不是导读「luozhijing」全文的子串/)).toBe(true)
    const p5 = fg(); p5.cards['ev:a'].cites = [{ quote: '本书**不见于**任何书目' }]
    expect(bad(rf(p5), /不许带 \*\*/)).toBe(true)
    const p6 = fg(); p6.indexes = []
    expect(bad(rf(p6), /缺 key 为 "evidence"/)).toBe(true)
  })

  it('M flaws:kind、at 带 k、note、trick;按 kind 核 basis', () => {
    const f = (o) => fg({ flaws: [{ at: { ch: 1, seg: 1, k: '巧言令色' }, kind: 'staged', note: '做旧', ...o }], cards: { ...fg().cards, 'trick:mix': { name: '拼贴', brief: '手法' } } })
    expect(rf(f({})).errors).toEqual([])
    expect(rf(f({ trick: 'mix' })).errors).toEqual([])
    expect(bad(rf(f({ trick: 'nope' })), /trick「nope」没有对应的卡/)).toBe(true)
    expect(bad(rf(f({ kind: 'forged' })), /不在 misquote/)).toBe(true)
    expect(bad(rf(f({ at: { ch: 1, seg: 1 } })), /at 必须带 k/)).toBe(true)
    expect(bad(rf(f({ at: { book: 'other', ch: 1, seg: 1, k: '邦畿' } })), /不许带 book/)).toBe(true)
    expect(bad(rf(f({ note: undefined })), /缺 note/)).toBe(true)
    expect(bad(rf(f({ note: '字'.repeat(61) })), /note 61 字/)).toBe(true)
    // misquote:basis.at 必填,可跨书
    expect(bad(rf(f({ kind: 'misquote' })), /misquote 须有 basis\.at/)).toBe(true)
    expect(rf(f({ kind: 'misquote', basis: { at: far() } })).errors).toEqual([])
    expect(bad(rf(f({ kind: 'misquote', basis: { at: far('不存在') } })), /k 不是该段原文的子串/)).toBe(true)
    // selfclash:本书、不带 book、不与 at 同段
    expect(rf(f({ kind: 'selfclash', basis: { at: { ch: 2, seg: 1 } } })).errors).toEqual([])
    expect(bad(rf(f({ kind: 'selfclash', basis: { at: { ch: 1, seg: 1 } } })), /同一段/)).toBe(true)
    expect(bad(rf(f({ kind: 'selfclash', basis: { at: far() } })), /不许带 book/)).toBe(true)
    expect(bad(rf(f({ kind: 'selfclash' })), /selfclash 须有 basis\.at/)).toBe(true)
    // history:basis.quote 是导读全文或本书延伸的子串
    expect(rf(f({ kind: 'history', basis: { quote: '传本来历不明' } })).errors).toEqual([])
    expect(rf(f({ kind: 'history', basis: { quote: '把告诫改成猜忌' } })).errors).toEqual([])
    expect(bad(rf(f({ kind: 'history', basis: { quote: '史书另有记载' } })), /不是导读全文或本书延伸的子串/)).toBe(true)
    expect(bad(rf(f({ kind: 'history' })), /history 须有 basis\.quote/)).toBe(true)
    // unsourced:不许说伪造 / 杜撰 / 编造
    expect(rf(f({ kind: 'unsourced', note: '出处待考' })).errors).toEqual([])
    for (const w of ['伪造', '杜撰', '编造']) expect(bad(rf(f({ kind: 'unsourced', note: `此语${w}` })), /不许出现/)).toBe(true)
  })

  it('M 粗筛:dissect / flaws.note / 卡的 brief、body 里教人施用的句式报错并指出位置', () => {
    const p = fg(); p.dissect[1].says = '学会这一招'
    expect(bad(rf(p), /dissect\.1\.says.*学会这一招/)).toBe(true)
    const p2 = fg({ flaws: [{ at: { ch: 1, seg: 1, k: '足恭' }, kind: 'staged', note: '职场可以用来' }] })
    expect(bad(rf(p2), /flaws\[0\]\.note.*(职场|可以用来)/)).toBe(true)
    const p3 = fg(); p3.cards['ev:a'].body = ['谈判技巧一则']
    expect(bad(rf(p3), /cards\.ev:a\.body\[0\].*谈判技巧/)).toBe(true)
    const p4 = fg(); p4.cards['ev:a'].brief = '为我所用'
    expect(bad(rf(p4), /cards\.ev:a\.brief.*为我所用/)).toBe(true)
  })

  it('M 非伪书的包里出现 flaws / dissect / source / ev: 卡算错', () => {
    for (const [k, v] of [['flaws', []], ['dissect', {}], ['source', { daodu: 'x' }]]) expect(bad(r(bk({ [k]: v })), new RegExp(`${k} 只有 kind: "forgery"`))).toBe(true)
    expect(bad(r(bk({ cards: { 'ev:a': { name: '证' } } })), /证据卡.*只有 kind/)).toBe(true)
  })

  // 叠章:第 1 章 7 段,诗题 0 与 4
  const SBOOK = { chapters: [{ no: 1, segs: [
    { o: '《甲》', kind: 'title' }, { o: '采采芣苢' }, { o: '采采芣苢' }, { o: '采采芣苢' },
    { o: '《乙》', kind: 'title' }, { o: '关关雎鸠' }, { o: '窈窕淑女' },
  ] }] }
  const sr = (stanzas) => checkStudy({ book: 's', v: 1, stanzas }, SBOOK)
  it('L 叠章:title 是诗题段、from ≤ to、不越过下一个诗题段、repeat 布尔、swaps 单字数组', () => {
    expect(sr({ 1: [{ title: 0, from: 1, to: 3, repeat: true, swaps: ['采', '有'] }, { title: 4, from: 5, to: 6, repeat: false }] }).errors).toEqual([])
    expect(bad(sr({ 1: [{ title: 1, from: 2, to: 3, repeat: false }] }), /不是诗题段/)).toBe(true)
    expect(bad(sr({ 1: [{ title: 0, from: 3, to: 2, repeat: false }] }), /from ≤ to/)).toBe(true)
    expect(bad(sr({ 1: [{ title: 0, from: 1, to: 9, repeat: false }] }), /不对|本章 7 段/)).toBe(true)
    expect(bad(sr({ 1: [{ title: 0, from: 1, to: 5, repeat: false }] }), /越过了下一个诗题段/)).toBe(true)
    expect(bad(sr({ 1: [{ title: 0, from: 1, to: 3 }] }), /repeat 须是/)).toBe(true)
    expect(bad(sr({ 1: [{ title: 0, from: 1, to: 3, repeat: true, swaps: ['采有'] }] }), /swaps 须是单字的数组/)).toBe(true)
    expect(bad(sr({ 1: [{ title: 0, from: 1, to: 3, repeat: true, swaps: '采' }] }), /swaps 须是单字的数组/)).toBe(true)
    expect(bad(sr({ 2: [] }), /没有第 2 章/)).toBe(true)
    expect(sr({ 1: [{ title: 0, from: 1, to: 3, repeat: true, per: 3 }] }).errors).toEqual([])
    expect(bad(sr({ 1: [{ title: 0, from: 1, to: 3, repeat: true, per: 2 }] }), /per 2 须是/)).toBe(true)
    expect(bad(sr({ 1: [{ title: 0, from: 1, to: 3, repeat: true, per: 1 }] }), /per 1 须是/)).toBe(true)
  })

  it('反向互指 backrefs:at 是本书落点,from 须带别的书;note ≤ 40;collectBackrefs 汇总', () => {
    const br = (o) => r(bk({ backrefs: [{ at: { ch: 1, seg: 1 }, from: far(), ...o }] }))
    expect(br({}).errors).toEqual([])
    expect(bad(br({ at: far() }), /不许带 book/)).toBe(true)
    expect(bad(br({ from: { ch: 1, seg: 1 } }), /from 必须带 book/)).toBe(true)
    expect(bad(br({ from: { ...far(), book: 'fake' } }), /不能是本书自己/)).toBe(true)
    expect(bad(br({ from: far('不存在') }), /k 不是该段原文的子串/)).toBe(true)
    expect(bad(br({ note: '字'.repeat(41) }), /note 41 字/)).toBe(true)
    const packs = {
      daxue: { book: 'daxue', xrefs: [{ kind: 'quote', from: { ch: 1, seg: 5, k: '邦畿' }, to: { book: 'shijing', ch: 30, seg: 12, k: '玄鸟' }, note: '引《商颂》' }, { kind: 'echo', from: { ch: 1, seg: 1 }, to: { ch: 1 } }, { kind: 'quote', from: { ch: 2, seg: 0 }, to: { book: 'ghost', ch: 1 } }] },
      shijing: { book: 'shijing' },
    }
    const { got, skipped } = collectBackrefs(packs)
    expect(got).toEqual({ shijing: [{ at: { ch: 30, seg: 12, k: '玄鸟' }, from: { book: 'daxue', ch: 1, seg: 5, k: '邦畿' }, kind: 'quote', note: '引《商颂》' }] })
    expect(skipped).toEqual(['daxue → ghost'])
  })
})

// 组包接线:base / needs / pillars(机算键)
describe('读法包闸 · 组包接线', () => {
  const GRP = { group: 'g', v: 1, books: ['fake'], concepts: { a: {}, b: {}, c: {}, d: {}, e: {}, f: {}, g: {} } }
  const bases = (g) => (g === 'g' ? GRP : null)
  const BOOK2 = { chapters: [{ no: 1, segs: [{ o: '年柱甲子、月柱乙丑。' }, { o: '命：丙寅丁卯戊辰己巳' }] }] }
  const go = (p) => checkStudy(p, BOOK2, { bases })
  const item = (o = {}) => ({ ch: 1, seg: 1, at: 2, raw: '丙寅丁卯戊辰己巳', pillars: ['丙寅', '丁卯', '戊辰', '己巳'], kind: 'case', ...o })

  it('正:三样齐全的过', () => {
    const r = go(base({ base: 'g', needs: { 1: ['a', 'b'] }, pillars: [item({ dayun: ['庚午', '辛未', '壬申'] })] }))
    expect(r.errors).toEqual([])
  })
  it('反:base 不存在 / 书不在组里 / 缺 base', () => {
    expect(has(go(base({ base: 'nope' })), /组包「nope」不存在/)).toBe(true)
    expect(has(checkStudy(base({ book: 'other', base: 'g' }), BOOK2, { bases }), /不在组包「g」的 books/)).toBe(true)
    expect(has(go(base({ needs: { 1: ['a'] } })), /没有 base/)).toBe(true)
  })
  it('反:needs 章号、概念 id、条数、重复', () => {
    expect(has(go(base({ base: 'g', needs: { 9: ['a'] } })), /没有第 9 章/)).toBe(true)
    expect(has(go(base({ base: 'g', needs: { 1: ['zz'] } })), /概念「zz」不在组包/)).toBe(true)
    expect(has(go(base({ base: 'g', needs: { 1: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] } })), /7 条,超过 6/)).toBe(true)
    expect(has(go(base({ base: 'g', needs: { 1: ['a', 'a'] } })), /重复/)).toBe(true)
  })
  it('反:pillars 落点、raw、干支、kind、dayun', () => {
    expect(has(go(base({ base: 'g', pillars: [item({ seg: 7 })] })), /只有 2 段/)).toBe(true)
    expect(has(go(base({ base: 'g', pillars: [item({ at: 3 })] })), /不是该段原文从下标 3 起的子串/)).toBe(true)
    expect(has(go(base({ base: 'g', pillars: [item({ pillars: ['丙寅', '丁卯', '戊辰'] })] })), /恰是四个合法干支/)).toBe(true)
    expect(has(go(base({ base: 'g', pillars: [item({ pillars: ['丙寅', '丁卯', '戊辰', '甲丑'] })] })), /恰是四个合法干支/)).toBe(true)
    expect(has(go(base({ base: 'g', pillars: [item({ kind: 'maybe' })] })), /kind「maybe」/)).toBe(true)
    expect(has(go(base({ base: 'g', pillars: [item({ dayun: ['庚午', '甲丑'] })] })), /dayun/)).toBe(true)
  })
})
