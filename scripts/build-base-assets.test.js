import { describe, it, expect } from 'vitest'
import { resolveAt, deskChapters, spotHref, collectBase, basePages } from './build-base-assets.mjs'
import { chunkOf, CONCEPT_GROUPS, cardsPath } from '../src/features/base/baseSites.js'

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

  it('回查不中即报', () => {
    expect(resolveAt({ book: 'zhenquan', ch: 9, seg: 3, k: '这句不在原文里' }).ok).toBe(false)
    expect(resolveAt({ book: 'zhenquan', ch: 999, seg: 0 }).ok).toBe(false)
    expect(resolveAt({ book: 'zhenquan', ch: 9, seg: 9999 }).ok).toBe(false)
    expect(resolveAt({ book: 'nosuchbook', ch: 1, seg: 0 }).ok).toBe(false)
  })

  it('全部组包回查全中,分片按 chunkOf 落位', () => {
    const res = collectBase()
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
    expect(pages.some((p) => p.href === '/mingli/course')).toBe(true)
  })
})
