import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { buildTu, checkTu, placeTu, saveTu, TU_KINDS, TU_ICONS } from './desk/mingli-tu.mjs'

const book = { chapters: [{ no: 1, segs: [{ o: '甲木参天，脱胎要火。' }, { o: '子午冲，火炽乘龙。' }] }] }
const base = { ch: 1, seg: 0, k: '甲木参天', title: '一棵大树', kind: 'xiang', items: [{ icon: 'tree', t: '甲', o: '甲木参天' }, { icon: 'sun', t: '丙', o: '脱胎要火' }] }
const errs = (over) => checkTu([{ ...base, ...over }], book).join('\n')

describe('原文旁的图:闸', () => {
  it('好的一条过', () => expect(checkTu([base], book)).toEqual([]))
  it('k 与 o 必须是原文子串', () => {
    expect(errs({ k: '甲木叁天' })).toContain('不在这一段原文里')
    expect(errs({ items: [{ icon: 'tree', t: '甲', o: '乙木虽柔' }, { icon: 'sun', t: '丙' }] })).toContain('原文字句「乙木虽柔」')
  })
  it('from 往前带几段', () => {
    expect(errs({ seg: 1, k: '甲木参天' })).toContain('不在')
    expect(errs({ seg: 1, from: 0 })).toBe('')
  })
  it('画法、小画、卦名、字段名写错都拦下', () => {
    expect(errs({ kind: 'hologram' })).toContain('不认识')
    expect(errs({ items: [{ icon: 'dragon', t: '辰' }, { icon: 'sun', t: '丙' }] })).toContain('没有')
    expect(errs({ kind: 'yao', items: undefined, ben: '天风姤' })).toContain('单称')
    expect(errs({ kind: 'fig', items: undefined, fig: { kind: 'cols', items: [{ head: 'a' }] } })).toContain('cols')
    expect(errs({ kind: 'fig', items: undefined, fig: { kind: 'table', head: ['a', 'b'], rows: [['a', 'b']] } })).toContain('heads')
  })
  it('我方文字不下断语;半角标点拦下', () => {
    expect(errs({ say: '你的命大富大贵' })).toContain('断语')
    expect(errs({ say: '春天,树' })).toContain('半角')
  })
  it('坡的几处与「俗说 / 书里」两栏:缺项拦下', () => {
    expect(errs({ kind: 'hill', items: undefined, pts: [{ t: '春', n: '旺', h: 1 }, { t: '夏', n: '休', h: 0.5 }] })).toBe('')
    expect(errs({ kind: 'hill', items: undefined, pts: [{ t: '春', n: '旺', h: 3 }, { t: '夏', n: '休', h: 0.5 }] })).not.toBe('')
    expect(errs({ kind: 'vs', items: undefined, l: { head: '俗说', items: [{ icon: 'tree', t: '甲' }] } })).not.toBe('')
  })
  it('手绘插图:键要在画面表里;真源写回一字不差', () => {
    expect(errs({ kind: 'art', items: undefined, art: 'meiyou' })).toContain('不在 desk-art/tu.json')
    const dir = path.join(process.cwd(), 'scripts/authored/desk-tu')
    for (const f of fs.readdirSync(dir)) { const raw = fs.readFileSync(path.join(dir, f), 'utf8'), d = JSON.parse(raw); expect(saveTu(d.book, d) === raw, f).toBe(true) }
  })
  it('我方文字的弯引号拦下,照引原文里的不拦', () => {
    expect(errs({ say: '这叫“脱胎”' })).toContain('弯引号')
    expect(errs({ say: '这叫「脱胎」' })).not.toContain('弯引号')
  })
  it('十二宫中间的字:字符串或数组,行数字数有限', () => {
    const gong = (center) => errs({ kind: 'gong', cells: { 寅: '命' }, center })
    expect(gong('一左一右')).toBe('')
    expect(gong(['男从寅起', '女从申起'])).toBe('')
    expect(gong({ t: '一' })).toContain('center')
    expect(gong(['一', '二', '三', '四', '五'])).toContain('center')
    expect(gong('这一行字实在是太长了一些')).toContain('center')
  })
  it('中间写成数组的,进包换成带换行的一串', () => {
    const cs = ['wuxingdayi', 'lixuzhong', 'ziwei'].flatMap((id) => buildTu(id)).filter((t) => t.center)
    expect(cs.length).toBeGreaterThan(0)
    for (const t of cs) expect(typeof t.center).toBe('string')
    expect(cs.some((t) => t.center.includes('\n'))).toBe(true)
  })
  it('一段至多两张', () => expect(checkTu([base, base, base], book).join()).toContain('最多两张'))
})

describe('长段里图放在哪儿', () => {
  const pad = '其余的话说了很多。'.repeat(50)
  it('紧跟着它讲的那几句,落在句末', () => {
    const t = `起头一句。甲木参天，脱胎要火。${pad}`
    expect(t.slice(0, placeTu(t, ['甲木参天']))).toBe('起头一句。甲木参天，脱胎要火。')
  })
  it('接着讲的字句一并等说完,隔得远的不等', () => {
    const t = `甲木参天。春不容金。${pad}秋不容土。${pad}`
    expect(t.slice(0, placeTu(t, ['甲木参天', '春不容金', '秋不容土']))).toBe('甲木参天。春不容金。')
  })
  it('不在引号里断开', () => {
    const t = `书云：“甲木参天。脱胎要火。”又说。${pad}`
    expect(t.slice(0, placeTu(t, ['甲木参天']))).toBe('书云：“甲木参天。脱胎要火。”')
  })
  it('短段、说完就到段末的、找不到的:排段末', () => {
    expect(placeTu('甲木参天。', ['甲木参天'])).toBe(null)
    expect(placeTu(`${pad}甲木参天。`, ['甲木参天'])).toBe(null)
    expect(placeTu(pad, ['甲木参天'])).toBe(null)
  })
  it('at 不在句末的闸拦下', () => {
    expect(errs({ at: 2 })).toContain('不在句末')
    expect(errs({ at: 99 })).toContain('不在句末')
  })
})

describe('真源:每张写明凭哪几句原文', () => {
  const dir = path.resolve(import.meta.dirname, 'authored/desk-tu')
  for (const f of fs.readdirSync(dir)) it(f, () => {
    for (const t of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).tu) expect(t.basis?.length, `${f} ${t.ch}-${t.seg} ${t.title}`).toBeGreaterThan(0)
  })
})

describe('闸与 App 认的是同一张表', () => {
  const swift = (f) => fs.readFileSync(path.resolve(import.meta.dirname, '../apps/desk/Desk', f), 'utf8')
  it('画法', () => { const s = swift('Model/Tu.swift'); for (const k of TU_KINDS) expect(s).toMatch(new RegExp(`case [^\\n]*\\b${k}\\b`)) })
  it('小画', () => { const s = swift('Reader/MingliKit/Tu/TuIcons.swift'); for (const k of TU_ICONS) expect(s).toMatch(new RegExp(`\\b${k}\\b`)) })
})
