// concepts-claude.mjs:prep → check → collect 走一遍(临时工作目录 + 一张假表;不调任何模型)。
// 原文取心学组真书里的一段(落点回查要认真书);书数据不在时整组跳过。
import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { walkSegs } from './concepts-lib.mjs'
import { prep, checkUnit, collect, draftMd, verifyMd } from './concepts-claude.mjs'

let seg = null, word = null
for (const s of walkSegs('chuanxilu')) {
  const m = /[一-鿿]{6,}/.exec(s.o)
  if (m) { seg = s; word = m[0].slice(1, 3); break }
}
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const write = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(j)) }

describe.skipIf(!seg)('concepts-claude', () => {
  let work, cards
  beforeAll(() => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'concepts-claude-'))
    cards = path.join(work, 'cards')
    write(path.join(work, 'table.json'), { concepts: [{ id: 'ceshi', name: word, aliases: [], tier: 'concept', needs: [], why: '测试' }, { id: 'ceshi2', name: word, aliases: [], tier: 'concept', needs: [], why: '测试二' }] })
  })
  const quiet = { log: () => {} }
  const good = (at) => ({ brief: '一句平常话讲明白。', body: ['第一段先用平常话讲这个词。', '第二段讲书里怎么用。'], rules: [{ note: '书里这样用它', at }], cites: [{ at, note: '一处书证' }] })

  it('prep 写输入文件、DRAFT / VERIFY / args.json', () => {
    const r = prep('xin', { work, ...quiet })
    expect(r.args.units.map((u) => u.id)).toEqual(['ceshi', 'ceshi2'])
    expect(fs.existsSync(path.join(cards, 'in', 'ceshi.json'))).toBe(true)
    const u = r.args.units[0]
    expect(path.isAbsolute(u.in) && path.isAbsolute(u.draft) && path.isAbsolute(u.out)).toBe(true)
    expect(u.draft).toContain('claude-draft') && expect(u.out).toContain('claude-out')
    const d = fs.readFileSync(r.args.draftMd, 'utf8'), v = fs.readFileSync(r.args.verifyMd, 'utf8')
    expect(d).toContain('--stage draft') && expect(v).toContain('--stage verify')
    expect(d).not.toMatch(/当前目录下的|就地改 out\.json/)
    expect(draftMd('xin')).toBe(d.trimEnd()) && expect(verifyMd('xin')).toBe(v.trimEnd())
    // 已有的输入不重写
    expect(prep('xin', { work, ...quiet }).kept.sort()).toEqual(['ceshi', 'ceshi2'])
    expect(prep('xin', { work, units: ['ceshi'], ...quiet }).args.units.length).toBe(1)
  })

  it('check:合格 / 被剔字段 / 整卡不合', () => {
    const inp = read(path.join(cards, 'in', 'ceshi.json'))
    const p = inp.passages[0]
    const at = { book: p.book, ch: p.ch, seg: p.seg, k: word }
    expect(checkUnit('xin', 'ceshi', 'draft', { work }).code).toBe(1)   // 还没有文件
    write(path.join(cards, 'claude-draft', 'ceshi.json'), good(at))
    const ok = checkUnit('xin', 'ceshi', 'draft', { work })
    expect(ok.code).toBe(0); expect(ok.lines[0]).toContain('通过')
    // 一条书证落点不在依据里:整卡可收,但被剔
    write(path.join(cards, 'claude-draft', 'ceshi.json'), { ...good(at), cites: [{ at: { ...at, ch: 9999 }, note: '假落点' }] })
    const dropped = checkUnit('xin', 'ceshi', 'draft', { work })
    expect(dropped.code).toBe(0); expect(dropped.lines.join('\n')).toContain('被剔')
    // 指着材料说话:整卡不合
    write(path.join(cards, 'claude-draft', 'ceshi.json'), { ...good(at), brief: '本段讲的是它。' })
    expect(checkUnit('xin', 'ceshi', 'draft', { work }).code).toBe(1)
    write(path.join(cards, 'claude-draft', 'ceshi.json'), good(at))
  })

  it('collect:核查稿收进 out + verify-state;骤减改用起草稿;缺核查稿不收', () => {
    const at = (id) => { const p = read(path.join(cards, 'in', `${id}.json`)).passages[0]; return { book: p.book, ch: p.ch, seg: p.seg, k: word } }
    // ceshi:核查稿比起草稿只多不少 → ok
    write(path.join(cards, 'claude-out', 'ceshi.json'), { ...good(at('ceshi')), body: ['第一段先用平常话讲这个词。', '第二段讲书里怎么用。', '第三段补一句。'] })
    // ceshi2:起草稿 4 项、核查稿只剩 1 项 → restored
    write(path.join(cards, 'claude-draft', 'ceshi2.json'), good(at('ceshi2')))
    write(path.join(cards, 'claude-out', 'ceshi2.json'), { brief: '一句。', body: ['只剩一段。'] })
    const r = collect('xin', { work, ...quiet })
    expect(r.collected).toEqual(['ceshi']); expect(r.restored).toEqual(['ceshi2'])
    const st = read(path.join(cards, 'verify-state.json'))
    expect(st.ceshi).toMatchObject({ status: 'ok', by: 'claude' }); expect(st.ceshi2).toMatchObject({ status: 'restored', by: 'claude' })
    const outCard = read(path.join(cards, 'out', 'ceshi.json'))
    expect(outCard.body).toHaveLength(3); expect(outCard.name).toBeUndefined()   // slim:不带条目键
    expect(fs.existsSync(path.join(cards, 'out', 'ceshi.draft.json'))).toBe(true)
    expect(read(path.join(cards, 'out', 'ceshi2.json')).rules).toHaveLength(1)    // 用的是起草稿
    // 核过的卡 prep 不再列
    expect(prep('xin', { work, ...quiet }).args.units).toEqual([])
  })

  it('collect:核查稿整卡不合且无起草稿可退 → 不收', () => {
    write(path.join(work, 'table.json'), { concepts: [{ id: 'ceshi3', name: word, aliases: [], tier: 'concept', needs: [], why: '' }] })
    prep('xin', { work, ...quiet })
    write(path.join(cards, 'claude-out', 'ceshi3.json'), { brief: '本段说它。', body: ['x'] })
    const r = collect('xin', { work, ...quiet })
    expect(r.collected).toEqual([]); expect(r.rejected.map((x) => x.id)).toEqual(['ceshi3'])
    expect(fs.existsSync(path.join(cards, 'out', 'ceshi3.json'))).toBe(false)
  })
})
