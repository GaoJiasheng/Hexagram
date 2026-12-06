import { describe, it, expect } from 'vitest'
import { collectStudy, collectOne, collectRead, chunkRead, studyIds, loadStudy, snippet, around, chapterRef, studyPages, compactHref, MAX_BYTES } from './build-study-assets.mjs'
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
    // 周易十翼的段级读法标记(derived/yijing/shiyi.json)进了阅读页读法层
    expect(res.read['yijing/xici-xia']?.length).toBeGreaterThan(0)
  }, 30000)   // 全量 collectStudy 单跑约 1.3 秒;整套测试并发时常过 5 秒默认上限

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
  }, 30000)   // 全量 collectStudy;79 本后单跑约 4 秒,并发时过 5 秒默认上限

  it('链接里的引句最小转义:汉字照写,URL 里有含义的字符照转;解回来与原句相同', () => {
    const k = '学而时习之，不亦说乎？a+b&c#d 50%'
    const q = new URLSearchParams({ seg: '3', hl: k })
    const h = compactHref(`/ru/lunyu/1?${q}#p4`)
    expect(h.startsWith('/ru/lunyu/1?seg=3&hl=学而时习之，不亦说乎？a%2Bb%26c%23d%2050%25#p4')).toBe(true)
    expect(new URLSearchParams(h.slice(h.indexOf('?') + 1, h.indexOf('#'))).get('hl')).toBe(k)
    expect(compactHref('/ru/lunyu/1?seg=3#p4')).toBe('/ru/lunyu/1?seg=3#p4')
    expect(compactHref('/ru/lunyu/1')).toBe('/ru/lunyu/1')
  })

  it('方的各处:片段给方名所在的那一句,句子太长取前后一截', () => {
    expect(around('太阳中风，阳浮而阴弱。鼻鸣干呕者，桂枝汤主之。', '桂枝汤')).toBe('鼻鸣干呕者，桂枝汤主之。')
    expect(around('桂枝汤方', '桂枝汤')).toBe('桂枝汤方')
    const long = `${'一'.repeat(30)}桂枝汤${'二'.repeat(40)}。`
    expect(around(long, '桂枝汤')).toBe(`……${'一'.repeat(16)}桂枝汤${'二'.repeat(24)}……`)
  })

  it('骨架的步没写 gist 的回落到起头那一段的段旨(孙子);只挂汇读的结构节点带 set(围炉夜话)', () => {
    const res = collectStudy(['sunzi', 'weiluyehua'])
    expect(res.errors).toEqual([])
    const sunzi = JSON.parse(res.files.find((f) => f.id === 'sunzi').json)
    const src = loadStudy('sunzi')
    const st = src.skeleton['1'].steps.find((x) => !x.gist && src.marks?.['1']?.[x.from]?.gist)
    expect(st).toBeTruthy()
    expect(sunzi.skeleton[0].steps.find((x) => x.title === st.title).gist).toBe(src.marks['1'][st.from].gist)
    const wl = JSON.parse(res.files.find((f) => f.id === 'weiluyehua').json)
    const walk = (ns) => (ns || []).flatMap((n) => [n, ...walk(n.children)])
    const nodes = wl.outlines.flatMap((o) => walk(o.nodes)).filter((n) => n.set)
    expect(nodes.length).toBeGreaterThan(0)
    for (const n of nodes) expect(wl.sets.some((x) => x.key === n.set), n.set).toBe(true)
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
  }, 30000)   // 全量 collectStudy;79 本后单跑约 4 秒,并发时过 5 秒默认上限
  it('阅读页读法层(§7.2):坐标换成站内章段,说话人 / 节 / 步的引句回查不中即报;节开而未关、关而未开都报', () => {
    const ok = collectRead('lunyu', {
      speakers: { kongzi: { name: '孔子' }, zigong: { name: '子贡', set: 'person:zigong' }, shi: { name: '诗', kind: 'book' } },
      marks: { 1: { 9: { says: [{ k: '子贡曰', who: 'zigong', n: 2 }], gist: '一句' } } },
    }, { setKeys: new Set(['person:zigong']), dufa: '/ru/lunyu/dufa' })
    expect(ok.errors).toEqual([])
    const B = ok.books['ru/lunyu']
    expect(B.ch[1]).toEqual({ s: { 9: [['子贡曰', 2, 'zigong']] }, g: { 9: '一句' } })
    expect(B.sp).toEqual({ zigong: { n: '子贡', h: '/ru/lunyu/dufa#set-person:zigong' } })
    const bad = collectRead('lunyu', {
      speakers: { zigong: { name: '子贡' } },
      cards: { 'story:a': { name: '甲' } },
      marks: { 1: { 0: { says: [{ k: '子贡曰', who: 'zigong', n: 3 }], open: 'story:a' }, 1: { close: 'story:b' } } },
      skeleton: { 1: { steps: [{ title: '一', from: 0, to: 0, k: '没有这句' }] } },
    })
    expect(bad.errors.join('\n')).toMatch(/说话人「子贡曰」第 3 次不在原文里/)
    expect(bad.errors.join('\n')).toMatch(/节「story:b」关而未开/)
    expect(bad.errors.join('\n')).toMatch(/节「story:a」开而未关/)
    expect(bad.errors.join('\n')).toMatch(/「没有这句」不是起段原文的子串/)
    // 分片:按章号升序,一片带它用到的说话人
    const parts = chunkRead('ru/lunyu', B)
    expect(parts).toHaveLength(1)
    expect(parts[0].name).toMatch(/^r\.ru\.lunyu\.[0-9a-f]{10}\.json$/)
    expect(JSON.parse(parts[0].json)).toMatchObject({ b: 'ru/lunyu', p: '/ru/lunyu/dufa', sp: { zigong: { n: '子贡' } } })
  })
})
