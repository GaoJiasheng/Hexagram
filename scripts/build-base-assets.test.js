import { describe, it, expect } from 'vitest'
import { resolveAt, deskChapters, spotHref, collectBase, basePages } from './build-base-assets.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chunkOf, CONCEPT_GROUPS, cardsPath, conceptSites, numeral } from '../src/features/base/baseSites.js'
import { parseAppRoutes, rankRoutes, matchRoutes } from './check-links.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// 全量 collectBase(七组组包逐条回查原文)整套并发时要十几秒;三条只读结果的测试共用一次。
let allBase
const collectAll = () => (allBase ??= collectBase())

describe('组包回流:书桌坐标 → 站内位置', () => {
  it('普通书:书桌段 = 站内 paragraphs 下标,k 回查原文', () => {
    const r = resolveAt({ book: 'zhenquan', ch: 9, seg: 3, k: '然终以月令为主，然后寻用' })
    expect(r.ok).toBe(true)
    expect(r.spot).toMatchObject({ b: 'mingli/zhenquan', ch: 9, seg: 3, t: '《子平真诠》· 论用神' })
    expect(r.spot.h.startsWith('/mingli/zhenquan/9?seg=3&hl=')).toBe(true)
    expect(r.spot.h.endsWith('#p4')).toBe(true)
    expect(r.spot.o.includes(r.spot.k)).toBe(true)
  })

  it('周易卦:书桌段按部位次序 → 部位键', () => {
    const at = (ch, seg) => resolveAt({ book: 'yijing', ch, seg }).spot.seg
    expect(at(1, 0)).toBe('judgment')
    expect(at(1, 1)).toBe('tuan')
    expect(at(1, 2)).toBe('daxiang')
    expect(at(1, 3)).toBe('l1')
    expect(at(1, 4)).toBe('x1')
    expect(at(1, 14)).toBe('x6')
    expect(at(1, 15)).toBe('use')
    expect(at(1, 16)).toBe('xuse')
    expect(at(1, 17)).toBe('w0')
    expect(at(2, 16)).toBe('xuse')
    expect(resolveAt({ book: 'yijing', ch: 1, seg: 3 }).spot.h).toBe('/hexagram/1?seg=l1#line1')
  })

  it('周易 65 章起是十翼五种', () => {
    const chs = deskChapters('yijing')
    expect(chs[64]).toMatchObject({ corpus: 'yijing', slug: 'xici-shang', ch: 1 })
    const r = resolveAt({ book: 'yijing', ch: 65, seg: 0 })
    expect(r.spot.h).toBe('/classics/xici-shang/1?seg=0#p1')
  })

  it('一本书桌书由几个 slug 拼成(庄子):章号连续编', () => {
    const chs = deskChapters('zhuangzi')
    expect(chs[0]).toMatchObject({ slug: 'zhuangzi-neipian', ch: 1 })
    expect(chs[7]).toMatchObject({ slug: 'zhuangzi-waipian', ch: 1 })
  })

  it('单页长经带章锚', () => {
    expect(spotHref('fo', 'jingangjing', 2, 0, null)).toBe('/fo/jingangjing?seg=0#seg-2-0')
    expect(spotHref('dao', 'huangting', 3, 1, null)).toBe('/dao/huangting/3?seg=1#p2')
    expect(spotHref('yijing', 'hexagrams', 2, 'xuse', null)).toBe('/hexagram/2?seg=xuse#use-xiaoxiang')
    expect(spotHref('yijing', 'hexagrams', 1, 'w3', null)).toBe('/hexagram/1?seg=w3#wenyan3')
  })

  it('汉字课数', () => {
    expect([1, 8, 10, 12, 20, 35].map(numeral)).toEqual(['一', '八', '十', '十二', '二十', '三十五'])
  })

  it('回查不中即报', () => {
    expect(resolveAt({ book: 'zhenquan', ch: 9, seg: 3, k: '这句不在原文里' }).ok).toBe(false)
    expect(resolveAt({ book: 'zhenquan', ch: 999, seg: 0 }).ok).toBe(false)
    expect(resolveAt({ book: 'zhenquan', ch: 9, seg: 9999 }).ok).toBe(false)
    expect(resolveAt({ book: 'nosuchbook', ch: 1, seg: 0 }).ok).toBe(false)
  })

  it('全部组包回查全中,分片按 chunkOf 落位', () => {
    const res = collectAll()
    expect(res.errors).toEqual([])
    for (const [g, G] of Object.entries(res.groups)) {
      for (const [tag, list] of [['c', G.c], ['a', G.a]]) {
        if (!list) continue
        list.forEach((name, i) => {
          const d = JSON.parse(res.files.find((f) => f.name === name).json)
          for (const id of Object.keys(tag === 'c' ? d.cards : d.items)) expect(chunkOf(id, list.length)).toBe(i)
        })
      }
      if (CONCEPT_GROUPS[g]) expect(G.path).toBe(cardsPath(g))
    }
    const pages = basePages(res)
    expect(pages.filter((p) => p.type === 'cards').length).toBe(Object.keys(CONCEPT_GROUPS).length)
    expect(pages.some((p) => p.href === '/ru/jinsilu/diangu')).toBe(true)
    expect(pages.some((p) => p.href === '/mingli/course' && p.title === '命理入门十课')).toBe(true)
    // 一站几组:老路径成汇总页,各组挂 /<站>/cards/<slug>
    expect(pages.filter((p) => p.type === 'hub').map((p) => p.href).sort()).toEqual(['/dao/cards', '/ru/cards'])
    expect(res.groups.dao.path).toBe('/dao/cards/neidan')
    expect(res.groups.lixue.path).toBe('/ru/cards/lixue')
    expect(res.groups.zongheng.kt).toBe('纵横带读八课')
    // 书全归了概念组的典故组不出分片(典故已并进概念组)
    expect(res.groups.guwen.a).toBeUndefined()
    expect(res.books['guwen/guwenguanzhi'].g).toBe('wenti')
  })

  it('每一页都过 App.jsx 的字面量路由(一站从一组变几组时,App.jsx 得补路由)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8')
    const ranked = rankRoutes(parseAppRoutes(src).routes)
    const pages = basePages(collectAll())
    for (const p of pages) {
      const hit = matchRoutes(ranked, p.href)[0]
      expect(hit?.path, p.href).toMatch(/\/(cards|course|diangu)(\/|$)/)
    }
    for (const site of conceptSites()) {
      const hit = matchRoutes(ranked, `/${site}/course`)[0]
      expect(hit?.path, site).toMatch(/\/course$/)
    }
  })
  it('章首前置条(§7.2):有概念组的书一本一份,站内章号 → 至多六个本组概念;庄子三篇各自一份,周易卦页不出', () => {
    const res = collectAll()
    const file = (f) => JSON.parse(res.files.find((x) => x.name === f).json)
    const lu = res.books['ru/lunyu']
    expect(lu.nd).toMatch(/^ru\.lunyu\.needs\.[0-9a-f]{10}\.json$/)
    const d = file(lu.nd)
    expect(d.g).toBe(lu.g)
    const names = new Set(file(res.groups[lu.g].names).cards.map((c) => c[0]))
    for (const [ch, ids] of Object.entries(d.ch)) {
      expect(ids.length, ch).toBeGreaterThan(0)
      expect(ids.length, ch).toBeLessThanOrEqual(6)
      for (const id of ids) expect(names.has(id), `${ch} ${id}`).toBe(true)
    }
    expect(res.books['yijing/hexagrams']?.nd).toBeUndefined()
    for (const [b, e] of Object.entries(res.books)) if (e.nd) expect(e.c, b).toBe(1)
  })
})
