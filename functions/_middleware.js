// 逐页分享卡(OG meta)。
//
// 站点是纯前端 SPA,index.html 里只有一套**站点级**的 og:* —— 分享任何一章出去,
// 卡片都长一个样。这里在边缘拦一手:**只对爬虫 UA**,把该页的标题/摘要注进 <head>。
//
// 三条自我约束(改这个文件前先读):
// 1. **普通访客一律原样放行**。判定不中、查不到、抛异常 —— 任何一种情况都直接 next(),
//    绝不因为分享卡这种锦上添花的功能影响正常访问。整段裹在 try/catch 里。
// 2. **只认 GET + 期望 HTML 的请求**。资源、API、预检一概不碰。
// 3. 索引**按整条路径哈希**分成 256 片(`/content/og/<n>.json`,构建期由
//    build-content-assets.mjs 生成),一次请求只取它需要的那一片(约 25KB)。
//    ⚠️ 哈希函数与片数必须与那个脚本里的 `ogShardKey` / `OG_SHARDS` **逐字一致**。
//
// 注:观书 `/books/*` **不在索引里**,这是有意的 —— 它是隐藏入口、不入公共搜索,
// 自然也不该被抓出分享卡。索引与搜索共用同一批 records,这条一致性是白来的。
//
// 2026-08-08 加了两件(都只对爬虫):
// · **把正文摘录写进 <body>** —— SPA 给爬虫的 body 只有一个空 <div id="root">,
//   正文要执行 JS 才出得来。Google 会渲染 JS,**百度基本不渲染**,
//   一个中文古籍站放弃百度不合算。普通访客走不到这条路径,页面观感不受任何影响。
// · **canonical** —— 同一章可能被带上 ?p=、?from= 等参数分享出去,
//   不指 canonical 会被当成多个重复页,权重分散。

// ── 观书鉴权(2026-08-13)────────────────────────────────────────────────
// owner 定:观书只给管理员看。此前它是**假隐藏** —— 书目静态打进 JS 包、
// 每篇文章都是可按 URL 直取的 chunk,光不给链接等于掩耳盗铃。
// 数据已搬到 /content/books/,这里是**真正起作用的那道闸**。
//
// 三条分寸:
// ① **回 404 不回 403** —— 403 等于告诉对方「这儿有东西,只是你没权限」;
//    404 什么都不说。隐藏书房就该像不存在。
// ② **页面与数据都要挡**:只挡 /books 页面而放行 /content/books/*,
//    等于把门锁了窗户开着。
// ③ 判据与 server/admin.js 的 isAdminUser 一致(is_owner 或 ADMIN_EMAILS)。
//    ⚠️ 那边改了这边要跟 —— 边缘中间件跑在 Worker 里,不便直接 import D1 逻辑,
//    故会话查询在此重写了一遍;字段与 SQL 必须与 API 侧保持一致。
import { ogShardKey, normPath } from '../server/og-index.js'

// 私藏书(2026-12-11,owner 定《千里命稿》加、只给管理员读):版权期内的书,
// 正文不进公开仓库(`private/` 已 gitignore)、不进搜索 / sitemap / og / App 包,
// 构建期出到 /content/private/,与观书走同一道闸。加一本 = 这里的页面表加一条路径。
const BOOKS_PATH = /^\/(books|mingli\/qianli)(\/|$)/
const BOOKS_DATA = /^\/content\/(books|private)\//
// 私藏书的数据 App 不随包带(观书随包带,私藏书不带——不能进 IPA),原生端从生产站跨源取,
// 故这一条路径要答预检、回 CORS;白名单与 API 侧 NATIVE_ORIGINS 一致,绝不反射任意 Origin。
const PRIVATE_DATA = /^\/content\/private\//
const NATIVE_ORIGINS = new Set(['capacitor://localhost', 'http://localhost'])

async function sha256Hex(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

function sessionToken(request) {
  const cookie = request.headers.get('Cookie') || ''
  const m = /(?:^|;\s*)gx_session=([^;]+)/.exec(cookie)
  if (m) return decodeURIComponent(m[1])
  const auth = request.headers.get('Authorization') || ''
  const b = /^Bearer\s+(.+)$/i.exec(auth.trim())
  return b ? b[1].trim() : null
}

async function isAdminRequest(context) {
  const raw = sessionToken(context.request)
  if (!raw) return false
  const db = context.env?.DB
  if (!db?.prepare) return false
  const row = await db.prepare(`
    SELECT s.expires_at, u.email, u.is_owner
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
  `).bind(await sha256Hex(raw)).first()
  if (!row || Number(row.expires_at) <= Date.now()) return false
  if (row.is_owner) return true
  const list = String(context.env?.ADMIN_EMAILS || '')
    .split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)
  const email = String(row.email || '').trim().toLowerCase()
  return !!email && list.includes(email)
}

// 2026-10-15 推广第一档:补上 AI 搜索 / 问答的爬虫。此前它们拿到的是空 <div id="root">,
// 有人问豆包、Kimi、ChatGPT「知其白守其黑什么意思」,回答里不可能引用本站。
// (只列「检索 / 问答时抓页」与主流搜索引擎;训练语料爬虫要不要放行另议,不在这里一并决定。)
const BOTS = /(facebookexternalhit|Twitterbot|Slackbot|Discordbot|WhatsApp|LinkedInBot|TelegramBot|Pinterest|redditbot|Applebot|bingbot|Googlebot|Google-InspectionTool|DuckDuckBot|Baiduspider|YisouSpider|Sogou|360Spider|Bytespider|PetalBot|YandexBot|SeznamBot|Yeti|OAI-SearchBot|ChatGPT-User|GPTBot|ClaudeBot|Claude-User|Claude-SearchBot|PerplexityBot|Perplexity-User|Amazonbot|MistralAI-User|embedly|quora link preview|vkShare|W3C_Validator)/i

const esc = (s) => String(s || '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// 结构化数据(schema.org JSON-LD,2026-10-15):面包屑 + 书 / 章。搜索结果里能显示「观象 › 道藏研读 › 道德经」这样的层级。
// 只写站内确有的事实(书名、所属组、URL、语言),**不写作者**——texts.json 的 attribution 里有「旧题」「托名」「辑」,
// 硬塞进 author 字段等于替伪书背书。`</` 转义防正文里的字样提前闭合 <script>。
function jsonLd(extra, title, desc, canonical, origin) {
  const abs = (u) => (u && u.startsWith('/') ? origin + u : u)
  const crumbs = [['观象', '/']]
  if (extra.g) crumbs.push(extra.g)
  if (extra.b && extra.t === 'chapter') crumbs.push(extra.b)
  crumbs.push([extra.n || title, canonical])
  const graph = [{
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(u) })),
  }]
  const base = { name: extra.n || title, headline: title, description: desc, url: canonical, inLanguage: 'zh-Hans',
    publisher: { '@type': 'Organization', name: '观象', url: origin }, ...(extra.i ? { image: origin + extra.i } : {}) }
  if (extra.t === 'book') graph.push({ '@type': 'Book', ...base })
  else if (extra.t === 'chapter') graph.push({ '@type': 'Chapter', ...base, ...(extra.b ? { isPartOf: { '@type': 'Book', name: extra.b[0], url: abs(extra.b[1]) } } : {}) })
  else if (extra.t === 'hexagram') graph.push({ '@type': 'CreativeWork', ...base, isPartOf: { '@type': 'Book', name: '周易' } })
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')
}

// 写进 #root 的那段 HTML:标题 + 面包屑(观象 › 组 › 书)+ 正文摘录 + 站内链接(extra.l,构建期算好:
// 首页 → 各组与各书,组 → 各书,书 → 各章,章 → 上一章 / 下一章 / 白话)。链接在真页面上本来就有,只是要执行 JS 才出得来。
function botBody(title, body, extra) {
  const crumbs = [['/', '观象'], extra.g && [extra.g[1], extra.g[0]], extra.b && [extra.b[1], extra.b[0]]].filter(Boolean)
  const a = ([href, label]) => `<a href="${esc(href)}">${esc(label)}</a>`
  const nav = extra.t === 'home' ? '' : `<nav>${crumbs.map(a).join(' › ')}</nav>`
  const links = extra.l?.length ? `<nav><ul>${extra.l.map((x) => `<li>${a(x)}</li>`).join('')}</ul></nav>` : ''
  return `<article><h1>${esc(title)}</h1>${nav}${body ? `<p>${esc(body)}</p>` : ''}${links}</article>`
}

// 分片规则收敛在 server/og-index.js 一处(此前这里与构建脚本各抄一份,
// 不一致的表现是**静默查不到**,没有任何报错)

export async function onRequest(context) {
  const { request, next } = context

  // ⚠️ 观书这道闸**必须在下面那个 try 之外** —— 那个 try 的 catch 是 `return next()`
  //(分享卡失败不该拖累访问,那是对的),但安全闸套进去就成了**失败即放行**。
  // 这里反过来:任何异常都 404,失败关闭。
  let gatePath = '/'
  try { gatePath = new URL(request.url).pathname } catch { return new Response('Not Found', { status: 404 }) }
  if (BOOKS_PATH.test(gatePath) || BOOKS_DATA.test(gatePath)) {
    const origin = request.headers.get('Origin')
    const cors = PRIVATE_DATA.test(gatePath) && !!origin && NATIVE_ORIGINS.has(origin)
    // 预检不带凭证,只答白名单 origin;它不透露任何内容(GET 仍要过下面的闸)
    if (request.method === 'OPTIONS') {
      if (!cors) return new Response('Not Found', { status: 404 })
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, X-Client',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        },
      })
    }
    let ok = false
    try { ok = await isAdminRequest(context) } catch { ok = false }
    if (!ok) return new Response('Not Found', { status: 404 })
    const res = await next()
    if (!PRIVATE_DATA.test(gatePath)) return res
    // 私藏书数据:不进任何共享缓存;原生端补 CORS
    const out = new Response(res.body, res)
    out.headers.set('Cache-Control', 'private, no-cache')
    if (cors) { out.headers.set('Access-Control-Allow-Origin', origin); out.headers.set('Vary', 'Origin') }
    return out
  }

  try {
    if (request.method !== 'GET') return next()

    const ua = request.headers.get('user-agent') || ''
    if (!BOTS.test(ua)) return next()

    const url = new URL(request.url)
    const p = url.pathname
    // 只处理页面路由:有扩展名的是静态资源,/api 是接口
    if (p.startsWith('/api/') || /\.[a-z0-9]+$/i.test(p)) return next()

    const key = normPath(p)
    const idx = await context.env.ASSETS.fetch(new URL(`/content/og/${ogShardKey(key)}.json`, url))
    if (!idx.ok) return next()
    const map = await idx.json()
    const hit = map[key]
    if (!hit) return next()

    const res = await next()
    const ct = res.headers.get('content-type') || ''
    if (!ct.includes('text/html')) return res

    const [title, desc, body, extra = {}] = hit
    const canonical = url.origin + key
    let html = await res.text()
    // 首页:站点级的标题 / 分享卡用 index.html 自带的那一套,只补正文与站内链接(此前对 `/` 直接放行,爬虫拿到空壳)
    if (extra.t === 'home') {
      html = html.replace('<div id="root"></div>', `<div id="root">${botBody(title, body, extra)}</div>`)
      return new Response(html, { status: res.status, headers: res.headers })
    }
    // 覆盖站点级那几条(留着会与新注入的重复,抓取方取哪条不定)
    html = html
      .replace(/\s*<meta property="og:title"[^>]*>/g, '')
      .replace(/\s*<meta property="og:description"[^>]*>/g, '')
      .replace(/\s*<meta name="twitter:title"[^>]*>/g, '')
      .replace(/\s*<meta name="twitter:description"[^>]*>/g, '')
      .replace(/\s*<meta name="description"[^>]*>/g, '')
      .replace(extra.i ? /\s*<meta (property="og:image(:width|:height)?"|name="twitter:card"|name="twitter:image")[^>]*>/g : /$^/, '')
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)

    const tags = [
      `<meta name="description" content="${esc(desc)}" />`,
      `<meta property="og:title" content="${esc(title)}" />`,
      `<meta property="og:description" content="${esc(desc)}" />`,
      `<meta property="og:url" content="${esc(url.href)}" />`,
      `<meta name="twitter:title" content="${esc(title)}" />`,
      `<meta name="twitter:description" content="${esc(desc)}" />`,
      // 同一章带 ?p=/?from= 分享出去不指 canonical 会被当成多个重复页,权重分散
      `<link rel="canonical" href="${esc(canonical)}" />`,
      // 有题图的书(及其各章)换用「题图 + 书名 + 题解」的分享卡;其余页沿用 index.html 的站点卡
      ...(extra.i ? [
        `<meta property="og:image" content="${esc(url.origin + extra.i)}" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="630" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:image" content="${esc(url.origin + extra.i)}" />`,
      ] : []),
      `<script type="application/ld+json">${jsonLd(extra, title, desc, canonical, url.origin)}</script>`,
    ].join('\n    ')
    html = html.replace('</head>', `  ${tags}\n  </head>`)

    // 正文摘录写进 #root:不执行 JS 的爬虫(百度)也能读到这一章讲什么。
    // React 挂载时会把 #root 清空重绘,而这条路径只有爬虫走得到,访客看不见。
    // 2026-11-17:另带面包屑与站内链接——此前这段 HTML 里一条 <a> 都没有,页与页之间没有链接关系可循。
    if (body || extra.l?.length) {
      html = html.replace('<div id="root"></div>', `<div id="root">${botBody(title, body, extra)}</div>`)
    }

    return new Response(html, { status: res.status, headers: res.headers })
  } catch {
    // 分享卡失败绝不能拖累正常访问
    return next()
  }
}
