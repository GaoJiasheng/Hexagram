// 边缘中间件(逐页 meta / 正文注入 / canonical)的行为测试。
//
// 这个文件值得有测试,因为它有两条**静默失败**的特性:
// ① 整段裹在 try/catch 里,出错就当无事发生 —— 坏了不会报错,只是分享卡和收录悄悄没了;
// ② 只对爬虫 UA 生效 —— 普通浏览器里怎么看都是对的,肉眼验不出来。
// 再加上分片哈希与 build-content-assets.mjs 是**两份独立实现**,一处改了另一处没改,
// 表现同样是「静默查不到」。所以这里用真实产物(public/content/og/*)跑一遍。

import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { onRequest } from './_middleware.js'

const ROOT = path.resolve(import.meta.dirname, '..')
const OG_DIR = path.join(ROOT, 'public/content/og')

const SHELL = `<!doctype html><html><head>
<title>观象 · 易经研习</title>
<meta name="description" content="站点级" />
<meta property="og:title" content="观象 · 个人古籍学习站" />
<meta property="og:description" content="站点级" />
<meta name="twitter:title" content="观象" />
<meta name="twitter:description" content="站点级" />
<meta property="og:image" content="/pwa-512.png" />
<meta name="twitter:card" content="summary" />
</head><body><div id="root"></div></body></html>`

const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
const CHROME = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36'

// 把 ASSETS 绑定接到磁盘上的真实产物,避免用手写的假索引验出「假的通过」
const env = {
  ASSETS: {
    fetch: async (url) => {
      const file = path.join(ROOT, 'public', new URL(url).pathname)
      if (!fs.existsSync(file)) return new Response('', { status: 404 })
      return new Response(fs.readFileSync(file, 'utf8'), { status: 200 })
    },
  },
}
const run = (pathname, ua = GOOGLEBOT, method = 'GET') =>
  onRequest({
    request: new Request(`https://hexa.gavin.pub${pathname}`, { method, headers: { 'user-agent': ua } }),
    env,
    next: async () => new Response(SHELL, { status: 200, headers: { 'content-type': 'text/html' } }),
  })

describe('边缘中间件', () => {
  beforeAll(() => {
    if (!fs.existsSync(OG_DIR)) throw new Error('先跑 npm run content:build 生成 public/content/og')
  })

  it('爬虫拿到逐页标题与摘要,不再是站点级那一套', async () => {
    const html = await (await run('/ru/lunyu/1')).text()
    expect(html).toMatch(/<title>论语[^<]*<\/title>/)
    expect(html).not.toContain('观象 · 易经研习')
    // 站点级的几条必须被换掉而不是并存 —— 留着抓取方取哪条不定
    expect(html.match(/property="og:title"/g)).toHaveLength(1)
    expect(html.match(/name="description"/g)).toHaveLength(1)
  })

  it('AI 搜索 / 问答的爬虫同样拿到正文(推广第一档,2026-10-15)', async () => {
    for (const ua of ['Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
      'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
      'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
      'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)']) {
      expect(await (await run('/ru/lunyu/1', ua)).text()).toContain('学而时习之')
    }
  })

  it('章页标题照读者的搜法写,且与前端 document.title 同一份(seoTitle.js)', async () => {
    const html = await (await run('/dao/daodejing/28')).text()
    expect(html).toMatch(/<title>道德经 [^<]*原文 · 译文 · 注释 · 道藏研读<\/title>/)
  })

  it('结构化数据:面包屑 观象 › 组 › 书 › 章,章挂在书下;合法 JSON、不写作者', async () => {
    const html = await (await run('/ru/lunyu/1')).text()
    const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)
    expect(m).toBeTruthy()
    const data = JSON.parse(m[1])
    const crumbs = data['@graph'].find((x) => x['@type'] === 'BreadcrumbList').itemListElement.map((x) => x.name)
    expect(crumbs[0]).toBe('观象')
    expect(crumbs).toContain('论语')
    const ch = data['@graph'].find((x) => x['@type'] === 'Chapter')
    expect(ch.isPartOf.name).toBe('论语')
    expect(ch.url).toBe('https://hexa.gavin.pub/ru/lunyu/1')
    expect(JSON.stringify(data)).not.toContain('"author"')
  })

  it('有分享卡的书换成大图卡,站点级 og:image 不并存', async () => {
    const card = path.join(ROOT, 'public/og/books/ru/lunyu.jpg')
    if (!fs.existsSync(card)) return   // 卡由 scripts/gen-og-cards.mjs 生成;没生成时这一条不适用
    const html = await (await run('/ru/lunyu/1')).text()
    expect(html).toContain('og/books/ru/lunyu.jpg')
    expect(html.match(/property="og:image"/g)).toHaveLength(1)
    expect(html).toContain('summary_large_image')
  })

  it('正文摘录写进 #root —— 不执行 JS 的爬虫(百度)也读得到这一章', async () => {
    const html = await (await run('/ru/lunyu/1')).text()
    expect(html).not.toContain('<div id="root"></div>')
    expect(html).toContain('学而时习之')
  })

  // 2026-11-17:收录粗查谷歌零条——此前写进 #root 的只有一个 <p>,一条站内链接都没有,首页更是空壳
  it('站内链接:章页有面包屑与上一章 / 下一章 / 白话,书页列出各章,组首页列出各书', async () => {
    const links = (html) => [...html.matchAll(/<a href="([^"]+)">/g)].map((m) => m[1])
    const ch = links(await (await run('/dao/daodejing/2')).text())
    for (const h of ['/', '/dao', '/dao/daodejing', '/dao/daodejing/1', '/dao/daodejing/3', '/dao/daodejing/baihua/2']) expect(ch).toContain(h)
    const book = links(await (await run('/dao/daodejing')).text())
    expect(book.filter((h) => /^\/dao\/daodejing\/\d+$/.test(h))).toHaveLength(81)
    expect(book).toContain('/dao/daodejing/daodu')
    const group = links(await (await run('/fo')).text())
    for (const h of ['/fo/xinjing', '/fo/tanjing', '/fo/weimojie', '/fo/school']) expect(group).toContain(h)
  })

  it('首页不再是空壳:有正文、有到各组与各书的链接;站点级的标题与分享卡原样不动', async () => {
    const html = await (await run('/')).text()
    expect(html).not.toContain('<div id="root"></div>')
    expect(html).toContain('古籍研读站')
    for (const h of ['/dao', '/ru', '/dao/daodejing', '/ru/lunyu', '/timeline']) expect(html).toContain(`<a href="${h}">`)
    expect(html).toContain('<title>观象 · 易经研习</title>')          // 外壳里的站点级标题没被改写
    expect(html.match(/property="og:title"/g)).toHaveLength(1)
    expect(html).not.toContain('<a href="/hexagram">')                 // 只是跳回首页的旧地址,不链
  })

  it('索引里每一页都至少被另一页链到(不靠 sitemap 也摸得到)', () => {
    const all = {}
    for (const f of fs.readdirSync(OG_DIR)) Object.assign(all, JSON.parse(fs.readFileSync(path.join(OG_DIR, f), 'utf8')))
    const inbound = new Set(['/'])
    for (const e of Object.values(all)) { for (const [h] of e[3].l || []) inbound.add(h); if (e[3].g) inbound.add(e[3].g[1]); if (e[3].b) inbound.add(e[3].b[1]) }
    expect(Object.keys(all).filter((k) => !inbound.has(k))).toEqual([])
    // 链出去的目标都在索引里(或是首页)
    const dead = Object.values(all).flatMap((e) => (e[3].l || []).map(([h]) => h)).filter((h) => h !== '/' && !all[h])
    expect(dead).toEqual([])
  })

  it('带上 canonical,且指向去掉查询参数的规范路径', async () => {
    const html = await (await run('/songci/songci300/6?p=2')).text()
    expect(html).toContain('<link rel="canonical" href="https://hexa.gavin.pub/songci/songci300/6" />')
  })

  it('路径末尾多一个斜杠也要命中(否则同一页出两种卡)', async () => {
    const a = await (await run('/dao/daodejing/1')).text()
    const b = await (await run('/dao/daodejing/1/')).text()
    expect(b).toContain('道德经')
    expect(b.match(/<title>[^<]*/)[0]).toBe(a.match(/<title>[^<]*/)[0])
  })

  it('普通浏览器一律原样放行 —— 页面观感不受任何影响', async () => {
    const html = await (await run('/ru/lunyu/1', CHROME)).text()
    expect(html).toBe(SHELL)
  })

  // 2026-08-13 起观书由「不给分享卡」升级为「整个 404」——
  // 此前爬虫至少还能拿到页面外壳,现在连页面本身都不存在了。
  it('观书对爬虫直接 404,连外壳都不给', async () => {
    const res = await run('/books/zhangkong-tanpan', GOOGLEBOT)
    expect(res.status).toBe(404)
    expect(await res.text()).not.toContain('observ')
  })

  it('查不到、非 GET、静态资源、接口 —— 一律安静放行,不拖累正常访问', async () => {
    for (const [p, ua, m] of [
      ['/ru/lunyu/99999', GOOGLEBOT, 'GET'],   // 不存在的章
      ['/ru/lunyu/1', GOOGLEBOT, 'POST'],      // 非 GET
      ['/assets/index-abc.js', GOOGLEBOT, 'GET'],
      ['/api/me', GOOGLEBOT, 'GET'],
    ]) {
      expect(await (await run(p, ua, m)).text()).toBe(SHELL)
    }
  })

  it('索引取不到时不抛错(边缘偶发失败不能变成 500)', async () => {
    const res = await onRequest({
      request: new Request('https://hexa.gavin.pub/ru/lunyu/1', { headers: { 'user-agent': GOOGLEBOT } }),
      env: { ASSETS: { fetch: async () => { throw new Error('boom') } } },
      next: async () => new Response(SHELL, { status: 200, headers: { 'content-type': 'text/html' } }),
    })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe(SHELL)
  })
})

// ── 观书鉴权(2026-08-13)──────────────────────────────────────────────────
// 这是安全闸,必须有测试:它的失败方向是「放行」还是「404」,肉眼看不出来,
// 而一旦写成失败即放行,私人读书笔记就静悄悄地公开了。
describe('观书只给管理员', () => {
  const SHA = 'x'.repeat(64)
  // 造一个能被 isAdminRequest 查到的会话;email/is_owner 由用例给
  const dbWith = (row) => ({ prepare: () => ({ bind: () => ({ first: async () => row }) }) })
  const future = () => Date.now() + 60_000
  const call = (pathname, { env = {}, cookie } = {}) =>
    onRequest({
      request: new Request(`https://hexa.gavin.pub${pathname}`, {
        headers: cookie ? { Cookie: `gx_session=${cookie}` } : {},
      }),
      env,
      next: async () => new Response('SECRET', { status: 200 }),
    })

  it('未登录:页面与数据都 404,且不透露存在与否', async () => {
    for (const p of ['/books', '/books/chensi-lu', '/books/chensi-lu/1', '/content/books/index.json']) {
      const res = await call(p)
      expect(res.status).toBe(404)
      expect(await res.text()).not.toContain('SECRET')
    }
  })

  it('普通登录用户同样 404(登录 ≠ 管理员)', async () => {
    const env = { DB: dbWith({ expires_at: future(), email: 'someone@example.com', is_owner: 0 }) }
    expect((await call('/books', { env, cookie: SHA })).status).toBe(404)
    expect((await call('/content/books/index.json', { env, cookie: SHA })).status).toBe(404)
  })

  it('is_owner = 1 放行', async () => {
    const env = { DB: dbWith({ expires_at: future(), email: 'a@b.c', is_owner: 1 }) }
    const res = await call('/books', { env, cookie: SHA })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('SECRET')
  })

  it('邮箱在 ADMIN_EMAILS 里放行,且大小写/空白不敏感', async () => {
    const env = {
      DB: dbWith({ expires_at: future(), email: 'Gavin@Example.COM', is_owner: 0 }),
      ADMIN_EMAILS: ' other@x.com , gavin@example.com ',
    }
    expect((await call('/books', { env, cookie: SHA })).status).toBe(200)
  })

  it('会话过期不放行', async () => {
    const env = { DB: dbWith({ expires_at: Date.now() - 1, email: 'a@b.c', is_owner: 1 }) }
    expect((await call('/books', { env, cookie: SHA })).status).toBe(404)
  })

  it('私藏书(千里命稿)页面与数据同样只给管理员', async () => {
    for (const p of ['/mingli/qianli', '/mingli/qianli/3', '/content/private/mingli/qianli/index.json']) {
      const res = await call(p)
      expect(res.status).toBe(404)
      expect(await res.text()).not.toContain('SECRET')
    }
    const plain = { DB: dbWith({ expires_at: future(), email: 'someone@example.com', is_owner: 0 }) }
    expect((await call('/content/private/mingli/qianli/1.json', { env: plain, cookie: SHA })).status).toBe(404)
    const owner = { DB: dbWith({ expires_at: future(), email: 'a@b.c', is_owner: 1 }) }
    const res = await call('/content/private/mingli/qianli/1.json', { env: owner, cookie: SHA })
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-cache')
    // 别把 /mingli/qianlixxx 一类误挡
    expect((await call('/mingli/qiongtong')).status).toBe(200)
  })

  it('私藏书数据:原生端预检只答白名单 origin,GET 仍过闸', async () => {
    const pre = (origin, p = '/content/private/mingli/qianli/index.json') => onRequest({
      request: new Request(`https://hexa.gavin.pub${p}`, { method: 'OPTIONS', headers: { Origin: origin } }),
      env: {}, next: async () => new Response('SECRET'),
    })
    const ok = await pre('capacitor://localhost')
    expect(ok.status).toBe(204)
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('capacitor://localhost')
    expect((await pre('https://evil.example')).status).toBe(404)
    expect((await pre('capacitor://localhost', '/content/books/index.json')).status).toBe(404)
    const get = await onRequest({
      request: new Request('https://hexa.gavin.pub/content/private/mingli/qianli/index.json', { headers: { Origin: 'capacitor://localhost' } }),
      env: {}, next: async () => new Response('SECRET'),
    })
    expect(get.status).toBe(404)
  })

  it('**查库抛异常也要 404** —— 安全闸必须失败关闭,不能失败放行', async () => {
    const env = { DB: { prepare: () => { throw new Error('D1 down') } } }
    expect((await call('/books', { env, cookie: SHA })).status).toBe(404)
    expect((await call('/content/books/index.json', { env, cookie: SHA })).status).toBe(404)
  })

  it('不误伤别的路径', async () => {
    for (const p of ['/booksomething', '/content/baihua/dao/daodejing.json', '/ru/lunyu/1']) {
      expect((await call(p)).status).toBe(200)
    }
  })

  // 书包标准的公开说明页(public/desk/standard/,静态目录带 index.html):不在观书闸里,访客与爬虫都原样放行到静态文件
  it('书包标准页 /desk/standard/ 公开:未登录、爬虫都放行', async () => {
    for (const p of ['/desk/standard/', '/desk/standard', '/desk/standard/index.html', '/desk/standard/samples/sample-book.deskbook']) {
      const res = await call(p)
      expect(res.status, p).toBe(200)
      expect(await res.text()).toBe('SECRET')
    }
    const bot = await run('/desk/standard/', GOOGLEBOT)
    expect(bot.status).toBe(200)
    expect(fs.existsSync(path.join(ROOT, 'public/desk/standard/index.html'))).toBe(true)
  })

  it('书房上传页 /books/shelf 同受观书闸:未登录与普通账号 404', async () => {
    expect((await call('/books/shelf')).status).toBe(404)
    const env = { DB: dbWith({ expires_at: future(), email: 'someone@example.com', is_owner: 0 }) }
    expect((await call('/books/shelf', { env, cookie: SHA })).status).toBe(404)
  })
})
