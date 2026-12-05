import { describe, it, expect } from 'vitest'
import { collectStudy, collectOne, studyIds, loadStudy, snippet, chapterRef, studyPages, MAX_BYTES } from './build-study-assets.mjs'
import { dufaPath } from '../src/features/study/studySites.js'

describe('读法包回流:书桌读法包 → 网站分片', () => {
  it('原文片段:有 k 用 k;没有 k 的短段照录、长段取前 40 字加省略号', () => {
    expect(snippet('学而时习之，不亦说乎？', '学而时习之')).toBe('学而时习之')
    expect(snippet('短段照录。', undefined)).toBe('短段照录。')
    const long = '一'.repeat(60)
    expect(snippet(long)).toBe(`${'一'.repeat(40)}……`)
  })

  it('只到章的落点:站内章链接 + 题名(庄子三篇连编、周易卦页、单页长经)', () => {
    expect(chapterRef('lunyu', 1)).toMatchObject({ h: '/ru/lunyu/1', t: '《论语》· 学而第一' })
    expect(chapterRef('zhuangzi', 8).h).toBe('/dao/zhuangzi-waipian/1')
    expect(chapterRef('yijing', 1).h).toBe('/hexagram/1')
    expect(chapterRef('yijing', 65).h).toBe('/classics/xici-shang/1')
    expect(chapterRef('daxue', 1).h).toBe('/ru/daxue')
    expect(chapterRef('lunyu', 99)).toBeNull()
  })

  it('读法页路径:一本书桌书一页,周易、庄子两处例外', () => {
    expect(dufaPath('lunyu', 'ru', 'lunyu')).toBe('/ru/lunyu/dufa')
    expect(dufaPath('yijing', 'yijing', 'hexagrams')).toBe('/yijing/zhouyi/dufa')
    expect(dufaPath('zhuangzi', 'dao', 'zhuangzi-neipian')).toBe('/dao/zhuangzi/dufa')
  })

  it('回查不中即报:章不在、段不在、k 不是原文子串、跨书的书不在', () => {
    const bad = {
      recite: [{ title: 't', items: [{ ch: 1, seg: 0, k: '这句不在论语里' }, { ch: 99, seg: 0 }, { ch: 1, seg: 9999 }] }],
      xrefs: [{ from: { ch: 1, seg: 0 }, to: { book: 'nosuchbook', ch: 1, seg: 0 }, kind: 'quote' }],
    }
    const r = collectOne('lunyu', bad)
    expect(r.errors.length).toBe(4)
    expect(r.errors.join('\n')).toMatch(/这句不在论语里/)
    expect(r.errors.join('\n')).toMatch(/nosuchbook/)
  })

  it('真源各本(手写 19 本起,Codex 起草人审转正的陆续加入)全部回查全中;每片 ≤ 400 KB;周易并进 derived 的派生片段', () => {
    expect(studyIds().length).toBeGreaterThanOrEqual(19)
    expect(studyIds()).toEqual(expect.arrayContaining(['mengzi', 'xunzi', 'luozhijing', 'yijing']))
    expect(loadStudy('yijing').xrefs?.length).toBeGreaterThan(100)
    const res = collectStudy()
    expect(res.errors).toEqual([])
    for (const f of res.files) expect(Buffer.byteLength(f.json), f.id).toBeLessThanOrEqual(MAX_BYTES)
    // 站内书 → 书桌书:庄子三篇、周易六种都指到同一张读法页
    expect(res.site['dao/zhuangzi-zapian']).toBe('zhuangzi')
    expect(res.site['yijing/xugua']).toBe('yijing')
    expect(studyPages(res).map((p) => p.href)).toContain('/moulue/luozhijing/dufa')
  })

  it('分片里每个落点都带链接与题名;有原文片段的,片段是 k 或该段开头', () => {
    const res = collectStudy()
    const walk = (v, f) => { if (Array.isArray(v)) v.forEach((x) => walk(x, f)); else if (v && typeof v === 'object') { f(v); Object.values(v).forEach((x) => walk(x, f)) } }
    for (const file of res.files) {
      walk(JSON.parse(file.json), (o) => {
        if (typeof o.h === 'string' && o.h.startsWith('/') && !/\/(dufa|daodu)$/.test(o.h)) {
          expect(typeof o.t === 'string' || o.label || o.sec, `${file.id} ${o.h}`).toBeTruthy()
          if (o.x != null) expect(o.x.length).toBeGreaterThan(0)
        }
      })
    }
  })

  it('伪书:只出辨伪的节,不出背诵 / 筛读;证据卡带导读原话', () => {
    const res = collectStudy()
    for (const id of ['luozhijing', 'quanmou', 'rongkujian', 'taohuishu', 'zhixue']) {
      const d = JSON.parse(res.files.find((f) => f.id === id).json)
      expect(d.kind).toBe('forgery')
      expect(d.s).not.toContain('recite')
      expect(d.s).not.toContain('paths')
      const ev = d.indexes.find((x) => x.key === 'evidence')
      for (const it of ev.items) expect(d.cards[it.card].cites?.length, `${id} ${it.card}`).toBeGreaterThan(0)
      expect(d.daodu.h).toBe(`/moulue/${id}/daodu`)
    }
  })
})
