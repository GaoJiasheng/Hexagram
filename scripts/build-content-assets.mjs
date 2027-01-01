import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ogShardKey, normPath } from '../server/og-index.js'
import { packChapters } from './lib/pack-chapters.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC_DATA = path.join(ROOT, 'src/data')
const OUT_ROOT = path.join(ROOT, 'public/content')
const OUT_BAIHUA = path.join(OUT_ROOT, 'baihua')
const OUT_DAODU = path.join(OUT_ROOT, 'daodu')
const OUT_SCHOOL = path.join(OUT_ROOT, 'school')
const OUT_SEARCH = path.join(OUT_ROOT, 'search')
const SEARCH_SHARDS = 128
const TEXT_SHARDS = 1024  // 预览原文桶(正文 / 易经等 kind 的 preview 字段),按记录 id 哈希分桶,一桶 ≈ 6k 字
const TEXT_SOLO_MIN = 24000   // 超过这个字数的章(长短经整卷 14 万字、传习录一卷 7 万)单独成文件,不拖累同桶的短章
const PREVIEW_KINDS = new Set(['正文', '易经'])   // 只有这两类记录带 preview(原文);别的 kind 不去取桶

const CORPORA = ['dao', 'fo', 'ru', 'xin', 'fa', 'mo', 'bing', 'zong', 'zhongyi', 'moulue', 'tangshi', 'songci', 'yuanqu', 'guwen', 'mingli', 'meng', 'shi']
const YIJING_CLASSICS = [
  ['xici-shang', '系辞上传'],
  ['xici-xia', '系辞下传'],
  ['shuogua', '说卦传'],
  ['xugua', '序卦传'],
  ['zagua', '杂卦传'],
]

const { SITES } = await import(pathToFileURL(path.join(ROOT, 'src/sites/registry.js')).href)
// 页面标题与前端 document.title 共用一份(推广第一档,2026-10-15)
const { chapterSeoTitle, hexagramSeoTitle } = await import(pathToFileURL(path.join(ROOT, 'src/features/reader/seoTitle.js')).href)
const { LEARN_TOPICS } = await import(pathToFileURL(path.join(ROOT, 'src/features/yijing/learnTopics.js')).href)
// 组包回流(docs/desk-reading-spec.md §7):概念卡页 / 典故页 / 入门十课进搜索、og 索引与 sitemap。
// 分片本身由 scripts/build-base-assets.mjs 出(public/content/base/),这里只登记页面。
const { collectBase, basePages } = await import(pathToFileURL(path.join(ROOT, 'scripts/build-base-assets.mjs')).href)
// 读法包回流(docs/desk-reading-spec.md §7.1):19 本书的读法页 /<站>/<slug>/dufa 进搜索、og 索引与 sitemap。
// 分片由 scripts/build-study-assets.mjs 出(public/content/study/),这里只登记页面。
const { collectStudy, studyPages } = await import(pathToFileURL(path.join(ROOT, 'scripts/build-study-assets.mjs')).href)

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const exists = (file) => fs.existsSync(file)
const writeJson = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data))
}
const textOf = (value) => {
  if (!value) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join('\n')
  if (typeof value === 'object') {
    return Object.entries(value)
      .filter(([k]) => k !== 'svg')
      .map(([, v]) => textOf(v))
      .filter(Boolean)
      .join('\n')
  }
  return ''
}
const compact = (s) => String(s || '').replace(/\s+/g, ' ').trim()
// 段落数组只取原文字段(搜索结果预览用;textOf 会把译文一并串进来)。保持「一段一项」不滤空——
// 下标即段号,客户端靠它算出命中在第几段(跳转时带 seg=,长章据此落到对应那一屏)
const originalOf = (paras) => (Array.isArray(paras) ? paras : []).map((p) => (typeof p === 'string' ? p : p?.original || ''))
const uniqText = (...parts) => [...new Set(parts.map(compact).filter(Boolean))].join('\n')
const siteOf = (corpus) => SITES.find((s) => s.key === corpus)
// 门户暂不露出的组(registry portalHidden):og 索引 / 首页计数 / sitemap / llms.txt 都不收
const HIDDEN_SITES = new Set(SITES.filter((x) => x.portalHidden).map((x) => x.key))
const HIDDEN_PREFIXES = SITES.filter((x) => x.portalHidden && x.prefix).map((x) => x.prefix)
const isHiddenHref = (href) => HIDDEN_PREFIXES.some((pre) => href === pre || href.startsWith(pre + '/'))
const siteLabel = (corpus) => siteOf(corpus)?.portalTitle || corpus
const homeOf = (corpus) => siteOf(corpus)?.home || `/${corpus}`
const searchText = (s) => compact(s).toLowerCase().replace(/\s+/g, '')

function shardKey(token) {
  let h = 2166136261
  for (const ch of token) {
    h ^= ch.codePointAt(0)
    h = Math.imul(h, 16777619)
  }
  return (h & (SEARCH_SHARDS - 1)).toString(16).padStart(2, '0')
}

function bigrams(value) {
  const chars = [...searchText(value)]
  const out = new Set()
  for (let i = 0; i < chars.length - 1; i += 1) {
    const token = `${chars[i]}${chars[i + 1]}`
    if (token.trim().length >= 2) out.add(token)
  }
  return out
}

function cleanOutDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
}

// 白话章键有两种形态:整章纯数字,细粒度「组-序」/「卷-序」(诗经一诗一篇、传习录一条一篇、
// 长短经一篇一篇——见 CLAUDE.md「细粒度白话的两套机制」)。落盘前必须校验能安全当文件名用,
// 不能直接信任数据里写的字符串;只放行数字与连字符,别的一律炸出来让人看见而不是悄悄写坏文件。
function chapterFileKey(ch) {
  const key = String(ch)
  if (!/^[0-9]+(-[0-9]+)?$/.test(key)) {
    throw new Error(`白话章键含不安全字符,无法用作文件名: ${JSON.stringify(key)}`)
  }
  return key
}

function chapterHref(corpus, slug, ch, meta) {
  if (corpus === 'dao') return meta?.singlePage ? `/dao/${slug}#dao-ch-${ch}` : `/dao/${slug}/${ch}`
  return meta?.singlePage ? `/${corpus}/${slug}#${corpus}-ch-${ch}` : `/${corpus}/${slug}/${ch}`
}

function baihuaHref(corpus, slug, ch) {
  if (corpus === 'yijing') {
    return slug === 'hexagrams' ? `/hexagram/${ch}/baihua` : `/classics/${slug}/${ch}/baihua`
  }
  return `/${corpus}/${slug}/baihua/${ch}`
}

function addRecord(records, item) {
  const title = compact(item.title)
  const href = compact(item.href)
  if (!title || !href) return
  records.push({
    id: item.id,
    kind: item.kind,
    site: item.site,
    siteTitle: item.siteTitle || siteLabel(item.site),
    title,
    subtitle: compact(item.subtitle),
    href,
    text: compact(item.text),
    preview: Array.isArray(item.preview) ? item.preview.map(compact) : [],   // 原文预览,一段一项(只有正文 / 易经两类给)
    seo: item.seo || null,   // 只给 og 索引 / sitemap 用:{ title, type, book:[名,url], corpus, slug }(不进搜索索引)
  })
}

const fnv = (s, mask) => {
  let h = 2166136261
  for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) }
  return (h & mask) >>> 0   // >>> 0:掩码到 32 位时 & 会给负数,文件名里不能带负号
}

function buildSearchAssets(records) {
  const indexRecords = records.map((r) => ({
    id: r.id,
    kind: r.kind,
    site: r.site,
    siteTitle: r.siteTitle,
    title: r.title,
    subtitle: r.subtitle,
    href: r.href,
  }))
  // 分片文件名带版本号(记录 id 序列的哈希):分片里存的是记录在 index.json 里的**位置**,
  // 两边必须是同一次构建的产物。PWA 对 /content/ 是 StaleWhileRevalidate,发版后客户端曾拿到
  // 新 index.json + 旧分片 → 位置错位 11 条,「知其白守其黑」搜出三十九章(owner 2026-10-03)。
  // 现在 index.json 里写明分片路径,新索引只会去取新名字的分片,旧索引配旧分片,永远自洽。
  const ver = fnv(records.map((r) => r.id).join('\n'), 0xffffffff).toString(16).padStart(8, '0')
  const shards = new Map()
  for (let i = 0; i < SEARCH_SHARDS; i += 1) {
    const key = i.toString(16).padStart(2, '0')
    shards.set(key, new Map())
  }

  records.forEach((record, recordIndex) => {
    for (const token of bigrams(uniqText(record.title, record.subtitle, record.siteTitle, record.text))) {
      const bucket = shards.get(shardKey(token))
      if (!bucket.has(token)) bucket.set(token, [])
      bucket.get(token).push(recordIndex)
    }
  })

  const shardKeys = []
  for (const [key, bucket] of shards) {
    const tokens = Object.fromEntries(
      [...bucket.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([token, ids]) => [token, ids.sort((a, b) => a - b)]),
    )
    writeJson(path.join(OUT_SEARCH, 'shards', `${key}.${ver}.json`), { version: 1, tokens })
    shardKeys.push(key)
  }

  // 原文预览桶:{ 记录 id: 原文 },按 id 哈希分 256 桶,结果列表只取命中的那几桶
  const textBuckets = new Map()
  const solo = new Set()        // 单独成文件的记录 id(index.json 记录上标 pv:'s',客户端据此换路径)
  let previewChars = 0
  fs.mkdirSync(path.join(OUT_SEARCH, 'text'), { recursive: true })
  for (const r of records) {
    const len = r.preview.reduce((n, s) => n + s.length, 0)
    if (!PREVIEW_KINDS.has(r.kind) || !len) continue
    previewChars += len
    if (len > TEXT_SOLO_MIN) {
      solo.add(r.id)
      const key = fnv(r.id, 0xffffffff).toString(16).padStart(8, '0')
      fs.writeFileSync(path.join(OUT_SEARCH, 'text', `solo-${key}.${ver}.json`), JSON.stringify({ version: 1, texts: { [r.id]: r.preview } }))
      continue
    }
    const key = fnv(r.id, TEXT_SHARDS - 1).toString(16).padStart(3, '0')
    if (!textBuckets.has(key)) textBuckets.set(key, {})
    textBuckets.get(key)[r.id] = r.preview
  }
  let maxBucket = 0
  for (const [key, bucket] of textBuckets) {
    const json = JSON.stringify({ version: 1, texts: bucket })
    maxBucket = Math.max(maxBucket, json.length)
    fs.writeFileSync(path.join(OUT_SEARCH, 'text', `${key}.${ver}.json`), json)
  }
  for (const r of indexRecords) if (solo.has(r.id)) r.pv = 's'
  console.log(`search preview: ${textBuckets.size} buckets + ${solo.size} solo, ${previewChars} chars, largest bucket ${Math.round(maxBucket / 1024)} K chars`)

  writeJson(path.join(OUT_SEARCH, 'index.json'), {
    version: 3,
    ver,
    count: indexRecords.length,
    shardCount: SEARCH_SHARDS,
    shardPath: `/content/search/shards/{key}.${ver}.json`,
    textShardCount: TEXT_SHARDS,
    textPath: `/content/search/text/{key}.${ver}.json`,
    textSoloPath: `/content/search/text/solo-{key}.${ver}.json`,
    previewKinds: [...PREVIEW_KINDS],
    shards: shardKeys,
    records: indexRecords,
  })
}

function indexBaihuaArticle(records, manifest, corpus, slug, ch, article, bookTitle, pack) {
  addRecord(records, {
    id: `baihua:${corpus}:${slug}:${ch}`,
    kind: '白话',
    site: corpus,
    title: article.title || `白话${bookTitle}`,
    subtitle: article.subtitle || `${bookTitle} · 第${ch}章`,
    href: baihuaHref(corpus, slug, ch),
    text: uniqText(article.title, article.subtitle, article.centralIdea, textOf(article.blocks), textOf(article.hero)),
  })

  const meta = {
    title: article.title || '',
    subtitle: article.subtitle || '',
    featured: !!article.featured || !!article.hero,
    pack,   // 这一章在哪一包(相邻几章一包,scripts/lib/pack-chapters.mjs);旧字段名是 path(一章一文件),换名是让旧版前端当作没有、而不是把整包当成一章
  }
  manifest.baihua[corpus] ??= {}
  manifest.baihua[corpus][slug] ??= { chapters: {}, count: 0 }
  manifest.baihua[corpus][slug].chapters[String(ch)] = meta
  manifest.baihua[corpus][slug].count += 1
}

// 一本书的逐章内容写成小包,回 { 章键: 包的地址 }
function writePacks(outDir, kind, corpus, slug, entries) {
  const where = {}
  packChapters(entries).forEach((p, i) => {
    const file = `${slug}.${i}-${p.hash}.json`
    fs.mkdirSync(path.join(outDir, corpus), { recursive: true })
    fs.writeFileSync(path.join(outDir, corpus, file), p.json)
    for (const k of p.keys) where[k] = `/content/${kind}/${corpus}/${file}`
  })
  return where
}

function buildBaihuaAssets(records, manifest) {
  const dataDirs = fs.readdirSync(SRC_DATA).filter((name) => exists(path.join(SRC_DATA, name, 'baihua')))
  for (const corpus of dataDirs.sort()) {
    const dir = path.join(SRC_DATA, corpus, 'baihua')
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
      const slug = file.replace(/\.json$/, '')
      const book = readJson(path.join(dir, file))
      const bookTitle = titleForBook(corpus, slug)
      const packOf = writePacks(OUT_BAIHUA, 'baihua', corpus, slug, Object.keys(book).map((ch) => [chapterFileKey(ch), book[ch]]))
      for (const ch of Object.keys(book).sort()) indexBaihuaArticle(records, manifest, corpus, slug, ch, book[ch], bookTitle, packOf[ch])
    }
  }
}

// 书级导读(前世今生):一书一篇,与白话同走分片,免得 62 篇 × 数千字打进 JS chunk。
function buildDaoduAssets(manifest, records) {
  const dirs = fs.readdirSync(SRC_DATA).filter((n) => exists(path.join(SRC_DATA, n, 'daodu')))
  manifest.daodu ??= {}
  for (const corpus of dirs.sort()) {
    const dir = path.join(SRC_DATA, corpus, 'daodu')
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
      const slug = file.replace(/\.json$/, '')
      const art = readJson(path.join(dir, file))
      manifest.daodu[corpus] ??= {}
      // aliasOf:一书多 slug(庄子内/外/杂、内经素问/灵枢)只写一篇,别的 slug 指同一份文件
      if (art.aliasOf) {
        // 标题取自被指向的那一篇 —— alias 存根本身没有 title,不接过来入口会是空的
        const tgt = readJson(path.join(dir, `${art.aliasOf}.json`))
        manifest.daodu[corpus][slug] = {
          title: tgt?.title || '', subtitle: tgt?.subtitle || '', aliasOf: art.aliasOf,
          path: `/content/daodu/${corpus}/${art.aliasOf}.json`,
        }
        continue
      }
      manifest.daodu[corpus][slug] = {
        title: art.title || '', subtitle: art.subtitle || '',
        path: `/content/daodu/${corpus}/${slug}.json`,
      }
      writeJson(path.join(OUT_DAODU, corpus, `${slug}.json`), art)
      addRecord(records, {
        id: `daodu:${corpus}:${slug}`, kind: '导读', site: corpus,
        title: art.title, subtitle: art.subtitle,
        href: `${homeOf(corpus)}/${slug}/daodu`, text: art.centralIdea,
      })
    }
  }
}

// 家级导读(一家之来路):一组一篇。与书级同走分片。
// 分工:书级讲「这一本的前世今生」,家级讲「这些书之间、这些人之间」——
// 谁接谁 · 在哪一步转了向 · 哪一支断了 · 这几本按什么顺序读。
function buildSchoolAssets(manifest, records) {
  manifest.school ??= {}
  // 一组里分出几支、各有来路的(观数:子平之外另有卜筮、紫微两支,2026-12-14),另写 school-<支>.json,
  // 键「组/支」、页 /<组>/school/<支>;主篇 school.json 不变。
  for (const corpus of fs.readdirSync(SRC_DATA).sort()) {
    const dir = path.join(SRC_DATA, corpus)
    if (!fs.statSync(dir).isDirectory()) continue
    const files = fs.readdirSync(dir).filter((n) => /^school(-[a-z]+)?\.json$/.test(n)).sort()
    for (const name of files) {
      const subKey = name.match(/^school-([a-z]+)\.json$/)?.[1] || null
      const key = subKey ? `${corpus}/${subKey}` : corpus
      const art = readJson(path.join(dir, name))
      manifest.school[key] = {
        title: art.title || '', subtitle: art.subtitle || '',
        path: `/content/school/${subKey ? `${corpus}-${subKey}` : corpus}.json`,
      }
      writeJson(path.join(OUT_SCHOOL, `${subKey ? `${corpus}-${subKey}` : corpus}.json`), art)
      // 导读页分享出去原本是裸链接 —— 收进 og 索引,爬虫来取时能拿到题与摘要
      addRecord(records, {
        id: `school:${key}`, kind: '来路', site: corpus,
        title: art.title, subtitle: art.subtitle,
        href: `${homeOf(corpus)}/school${subKey ? `/${subKey}` : ''}`, text: art.centralIdea,
      })
    }
  }
}

function titleForBook(corpus, slug) {
  if (corpus === 'yijing') {
    if (slug === 'hexagrams') return '易经'
    return YIJING_CLASSICS.find(([k]) => k === slug)?.[1] || slug
  }
  const file = path.join(SRC_DATA, corpus, 'texts.json')
  if (!exists(file)) return slug
  return readJson(file).find((t) => t.slug === slug)?.title || slug
}

function indexPages(records) {
  addRecord(records, {
    id: 'page:portal',
    kind: '页面',
    site: 'portal',
    siteTitle: '诸学门户',
    title: '诸学门户',
    subtitle: '全站入口',
    href: '/hexagram',
    text: '观象 诸学门户 易经 道藏 儒典 释典 心学 法家 墨家 兵家 纵横 中医 谋略 百家争鸣 义理专题',
  })
  addRecord(records, {
    id: 'page:concepts',
    kind: '专题',
    site: 'portal',
    siteTitle: '义理专题',
    title: '义理专题',
    subtitle: '跨派概念',
    href: '/concepts',
    text: '义理专题 跨派概念 人性 格物 兼爱 无为 仁 四端',
  })
  addRecord(records, {
    id: 'page:timeline',
    kind: '专题',
    site: 'portal',
    siteTitle: '全站时间轴',
    title: '全站时间轴',
    subtitle: '诸书成书年代',
    href: '/timeline',
    text: '全站时间轴 成书年代 西周 春秋 战国 秦汉 魏晋 隋唐 宋 元 明 清 各书先后 同时代',
  })
  addRecord(records, {
    id: 'page:renwu',
    kind: '专题',
    site: 'portal',
    siteTitle: '人物志',
    title: '人物志',
    subtitle: '诸书背后的人',
    href: '/renwu',
    text: '人物志 撰人 译者 注家 编者 生平 小传',
  })
  // 二十四期 · 交互化改造的页面(design-v24 §11):分享出去有题有摘要,全站搜索可命中
  addRecord(records, {
    id: 'page:lunyu-renwu',
    kind: '专题',
    site: 'ru',
    siteTitle: '儒典研读',
    title: '孔门弟子出场索引',
    subtitle: '《论语》按人切开',
    href: '/ru/lunyu/renwu',
    text: '论语 孔门弟子 子贡 子路 颜渊 曾子 子夏 子张 冉有 宰我 樊迟 子游 出场 索引',
  })
  addRecord(records, {
    id: 'page:shijing-map',
    kind: '专题',
    site: 'ru',
    siteTitle: '儒典研读',
    title: '十五国风示意图',
    subtitle: '诗经采诗之地',
    href: '/ru/shijing/map',
    text: '诗经 国风 周南 召南 邶 鄘 卫 王 郑 齐 魏 唐 秦 陈 桧 曹 豳 示意图',
  })
  addRecord(records, {
    id: 'page:ru-lineage',
    kind: '专题',
    site: 'ru',
    siteTitle: '儒典研读',
    title: '儒门学脉图',
    subtitle: '孔孟荀到程朱陆王',
    href: '/ru/lineage',
    text: '儒门 学脉 孔子 曾子 子思 孟子 荀子 董仲舒 周敦颐 程颢 程颐 朱熹 陆九渊 王阳明 理学 心学',
  })
  addRecord(records, {
    id: 'page:cantongqi-moon',
    kind: '专题',
    site: 'dao',
    siteTitle: '道藏研读',
    title: '月相纳甲盘',
    subtitle: '参同契的月体纳甲',
    href: '/dao/cantongqi/moon',
    text: '参同契 月相 纳甲 震庚 兑丁 乾甲 巽辛 艮丙 坤乙 坎离 戊己 取象',
  })
  addRecord(records, {
    id: 'page:zhuangzi-fables',
    kind: '专题',
    site: 'dao',
    siteTitle: '道藏研读',
    title: '庄子寓言索引',
    subtitle: '庖丁解牛到浑沌之死',
    href: '/dao/zhuangzi/fables',
    text: '庄子 寓言 庖丁解牛 庄周梦蝶 浑沌 鲲鹏 朝三暮四 邯郸学步 涸辙之鲋 成语 索引',
  })
  addRecord(records, {
    id: 'page:fo-concepts',
    kind: '专题',
    site: 'fo',
    siteTitle: '释典研读',
    title: '佛名相索引',
    subtitle: '五蕴 十二因缘 四谛 六度',
    href: '/fo/concepts',
    text: '佛 名相 五蕴 十二处 十八界 十二因缘 四谛 八正道 六度 三法印 空 般若 涅槃 菩提 自性 不二 索引',
  })
  // 可选件三件(design-v24 §13)
  addRecord(records, {
    id: 'page:mengzi-renwu', kind: '专题', site: 'ru', siteTitle: '儒典研读',
    title: '《孟子》问答人物索引', subtitle: '国君 弟子 论敌 按人切开', href: '/ru/mengzi/renwu',
    text: '孟子 人物 索引 梁惠王 齐宣王 滕文公 公孙丑 万章 公都子 告子 许行 淳于髡 出场',
  })
  addRecord(records, {
    id: 'page:chuanxilu-renwu', kind: '专题', site: 'xin', siteTitle: '阳明心学',
    title: '《传习录》问学人物索引', subtitle: '徐爱 陆澄 薛侃 钱德洪 王畿', href: '/xin/chuanxilu/renwu',
    text: '传习录 人物 索引 徐爱 陆澄 薛侃 陈九川 黄直 钱德洪 王畿 欧阳崇一 聂文蔚 罗整庵 问学 出场',
  })
  addRecord(records, {
    id: 'page:fo-lineage', kind: '专题', site: 'fo', siteTitle: '释典研读',
    title: '禅宗传灯图', subtitle: '达摩到惠能与曹溪门下', href: '/fo/lineage',
    text: '禅宗 传灯 达摩 慧可 僧璨 道信 弘忍 惠能 神秀 神会 怀让 行思 玄觉 法海 坛经 付嘱品 南能北秀',
  })
  addRecord(records, {
    id: 'page:tangshi-matrix', kind: '专题', site: 'tangshi', siteTitle: '唐诗',
    title: '体裁 × 诗人矩阵', subtitle: '唐诗三百首七十七家', href: '/tangshi/tangshi300/matrix',
    text: '唐诗三百首 诗人 体裁 矩阵 杜甫 李白 王维 李商隐 孟浩然 五古 七古 乐府 五律 七律 五绝 七绝',
  })
  addRecord(records, {
    id: 'page:ziwei-anxing', kind: '专题', site: 'mingli', siteTitle: '观数',
    title: '十二宫安星', subtitle: '紫微斗数全书 · 安身命例', href: '/mingli/ziwei/anxing',
    text: '紫微斗数 安星 十二宫 命宫 身宫 五行局 紫微 天府 十四主星 四化 长生 博士 大限 小限 命主 身主 安身命例',
  })
  // 中医三件(design-v24 §13)
  addRecord(records, {
    id: 'page:bencao-matrix',
    kind: '专题',
    site: 'zhongyi',
    siteTitle: '中医典籍',
    title: '六部三品矩阵',
    subtitle: '神农本草经的十八类',
    href: '/zhongyi/bencaojing/matrix',
    text: '神农本草经 本草 六部 三品 玉石 草 木 果菜 米谷 虫兽 上品 中品 下品 矩阵 目录',
  })
  addRecord(records, {
    id: 'page:suwen-zangxiang',
    kind: '专题',
    site: 'zhongyi',
    siteTitle: '中医典籍',
    title: '五行藏象图',
    subtitle: '阴阳应象大论的取象体系',
    href: '/zhongyi/suwen/zangxiang',
    text: '素问 阴阳应象大论 五行 藏象 肝心脾肺肾 五味 五色 五音 五志 东方生风 取象',
  })
  addRecord(records, {
    id: 'page:shanghan-liujing',
    kind: '专题',
    site: 'zhongyi',
    siteTitle: '中医典籍',
    title: '六经目录',
    subtitle: '伤寒论二十二篇的骨架',
    href: '/zhongyi/shanghanlun/liujing',
    text: '伤寒论 六经 太阳 阳明 少阳 太阴 少阴 厥阴 伤寒例 受病 篇目 目录',
  })
  addRecord(records, {
    id: 'page:zhanguoce-map',
    kind: '专题',
    site: 'zong',
    siteTitle: '纵横研读',
    title: '七国图与合纵时间轴',
    subtitle: '战国策十八篇的国与年代',
    href: '/zong/zhanguoce/map',
    text: '战国策 七国 秦 楚 齐 燕 赵 魏 韩 合纵 连横 苏秦 张仪 示意图 时间轴',
  })
  addRecord(records, {
    id: 'page:rhyme',
    kind: '专题',
    site: 'portal',
    siteTitle: '韵书与未收字',
    title: '韵书与未收字',
    subtitle: '平水韵 · 词林正韵 · 中原音韵',
    href: '/rhyme',
    text: '韵书 平水韵 词林正韵 中原音韵 格律 平仄 韵脚 未收字 唐诗 宋词 元曲 只统计不补字',
  })
  {
    // 人物志一人一条(2026-09-25):搜「朱熹」「鸠摩罗什」能直落人物志;易学十家的小传取 yijing/renwu.json
    const rw = readJson(path.join(SRC_DATA, 'renwu.json'))
    const yj = Object.fromEntries(readJson(path.join(SRC_DATA, 'yijing/renwu.json')).map((x) => [x.id, x]))
    for (const p of rw.people) {
      const site = SITES.find((x) => x.key === p.group)
      if (site?.portalHidden) continue
      if (p.yijing) continue   // 易学十家已由上面的 renwu:<id>(易学源流页)收录,不重复建条
      const paras = p.paragraphs || []
      addRecord(records, {
        id: `people:${p.id}`,
        kind: '人物',
        site: 'portal',
        siteTitle: '人物志',
        title: p.name,
        subtitle: p.label,
        href: `/renwu#${p.id}`,
        text: uniqText(p.name, p.note, ...paras),
      })
    }
  }
  addRecord(records, {
    id: 'page:debates',
    kind: '专题',
    site: 'portal',
    siteTitle: '百家争鸣',
    title: '赛博 · 百家争鸣',
    subtitle: '跨派对辩',
    href: '/debates',
    text: '百家争鸣 对辩 诸子 儒 道 佛 法 墨 兵 纵横 心学 中医',
  })
  addRecord(records, {
    id: 'page:kanwu',
    kind: '页面',
    site: 'portal',
    siteTitle: '关于本站',
    title: '勘误',
    subtitle: '读者来信指出的错处与依据',
    href: '/kanwu',
    text: '勘误 纠错 报错 更正 改过的错处 原作 改为 依据',
  })
  addRecord(records, {
    id: 'page:about',
    kind: '页面',
    site: 'portal',
    siteTitle: '关于本站',
    title: '关于本站',
    subtitle: '研读铁律与数据说明',
    href: '/about',
    text: '关于本站 研读铁律 数据说明 非医疗建议 不宣化 不算命',
  })
  addRecord(records, {
    id: 'page:apps',
    kind: '页面',
    site: 'portal',
    siteTitle: '观象',
    title: '两个 App',
    subtitle: '观象 与 观象 · 书桌',
    href: '/apps',
    text: 'App 观象 书桌 iPhone iPad 下载 App Store 书包 deskbook skill 导入 自己做书',
  })

  for (const site of SITES) {
    addRecord(records, {
      id: `site:${site.key}`,
      kind: '页面',
      site: site.key,
      title: site.portalTitle,
      subtitle: site.portalDesc,
      href: site.home,
      text: uniqText(site.brand, site.portalTitle, site.portalDesc, ...site.nav.map((n) => n.label)),
    })
    for (const nav of site.nav) {
      addRecord(records, {
        id: `page:${site.key}:${nav.to}`,
        kind: '页面',
        site: site.key,
        title: nav.label,
        subtitle: site.portalTitle,
        href: nav.to,
        text: uniqText(nav.label, site.portalTitle, site.portalDesc),
      })
    }
  }

  for (const t of LEARN_TOPICS) {
    addRecord(records, {
      id: `learn:${t.id}`,
      kind: '页面',
      site: 'yijing',
      title: t.title,
      subtitle: `学堂 · ${t.time}`,
      href: t.to,
      text: uniqText(t.title, t.desc, t.time),
    })
  }
}

function indexBasePages(records) {
  let res
  try { res = collectBase() } catch (e) { console.warn(`组包新页未登记(解析出错):${e.message}`); return }
  if (res.errors.length) { console.warn(`组包回查 ${res.errors.length} 处不中,新页暂不登记(先跑 node scripts/build-base-assets.mjs 看是哪几条)`); return }
  const fileOf = (name) => JSON.parse(res.files.find((f) => f.name === name).json)
  let n = 0
  for (const p of basePages(res)) {
    let text = ''
    if (p.type === 'cards') text = fileOf(res.groups[p.group].names).cards.map((c) => c[1]).join(' ')
    else if (p.type === 'diangu') text = fileOf(res.books[`${p.corpus}/${p.slug}`].u).list.map((a) => a[1]).join(' ')
    else if (p.type === 'course') text = fileOf(res.groups[p.group].k).lessons.map((l) => l.title).join(' ')
    else if (p.type === 'hub') text = p.groups.map((g) => res.groups[g].title).join(' ')
    addRecord(records, {
      id: `base:${p.type}:${p.href}`,
      kind: '专题',
      site: p.site,
      title: p.title,
      subtitle: p.type === 'cards' || p.type === 'hub' ? `${p.n} 张` : p.type === 'diangu' ? `${p.n} 条` : '卡与原文交替的带读',
      href: p.href,
      text: compact(`${p.title} ${text}`).slice(0, 4000),
    })
    n++
  }
  console.log(`base pages: ${n} 页(概念卡 / 汇总 / 典故 / 十课)`)
}

function indexStudyPages(records) {
  let res
  try { res = collectStudy() } catch (e) { console.warn(`读法页未登记(解析出错):${e.message}`); return }
  if (res.errors.length) { console.warn(`读法包回查 ${res.errors.length} 处不中,读法页暂不登记(先跑 node scripts/build-study-assets.mjs 看是哪几条)`); return }
  const NAMES = { outlines: '全书结构', sets: '汇读', skeleton: '论证骨架', paths: '筛读路径', recite: '背诵', xrefs: '书里的互指', stanzas: '叠章', evidence: '辨伪', tricks: '伪书手法', dissect: '拆这一卷', flaws: '破绽' }
  let n = 0
  for (const p of studyPages(res)) {
    const d = JSON.parse(res.files.find((f) => f.id === p.id).json)
    // 正文:读法一句 + 各节名 + 第二目录与汇读的条目名(一张读法页能当什么索引用,搜索里看得出)
    const bits = [d.howto, ...(d.layers || []).map((l) => l.name), ...d.s.map((k) => NAMES[k]).filter(Boolean),
      ...(d.indexes || []).flatMap((ix) => [ix.title, ...ix.items.map((it) => it.title)]),
      ...(d.sets || []).map((s) => s.name), ...(d.skeleton || []).map((sk) => sk.thesis)]
    addRecord(records, {
      id: `study:${p.href}`,
      kind: '专题',
      site: p.site,
      title: p.title,
      subtitle: d.kind === 'forgery' ? '托名伪书 · 辨伪' : d.s.map((k) => NAMES[k] || (k === 'indexes' ? '第二目录' : '')).filter(Boolean).join(' · '),
      href: p.href,
      text: compact(`${p.title} ${bits.filter(Boolean).join(' ')}`).slice(0, 4000),
    })
    n++
  }
  console.log(`study pages: ${n} 页(读法)`)
}

function indexYijing(records) {
  const hexagrams = readJson(path.join(SRC_DATA, 'yijing/hexagrams.json'))
  for (const h of hexagrams) {
    addRecord(records, {
      id: `hex:${h.id}`,
      kind: '易经',
      site: 'yijing',
      title: `${h.fullName} 第${h.id}卦`,
      subtitle: h.summary || '',
      href: `/hexagram/${h.id}`,
      seo: { title: hexagramSeoTitle({ fullName: h.fullName, id: h.id }), type: 'hexagram', corpus: 'yijing', slug: 'hexagrams' },
      text: uniqText(
        h.name, h.fullName, h.pinyin, h.summary, h.imagery,
        textOf(h.judgment), textOf(h.tuan), textOf(h.daxiang),
        textOf(h.lines), textOf(h.extra), h.xugua, h.zagua,
      ),
      preview: [h.judgment?.original || textOf(h.judgment), ...(Array.isArray(h.lines) ? h.lines : []).map((l) => l?.original || textOf(l))],
    })
  }

  for (const [slug, fallbackTitle] of YIJING_CLASSICS) {
    const book = readJson(path.join(SRC_DATA, `yijing/classics/${slug}.json`))
    addRecord(records, {
      id: `book:yijing:${slug}`,
      kind: '经典',
      site: 'yijing',
      title: book.title || fallbackTitle,
      subtitle: '易经经传',
      href: `/classics/${slug}/1`,
      text: uniqText(book.title, fallbackTitle),
    })
    for (const ch of book.chapters) {
      addRecord(records, {
        id: `chapter:yijing:${slug}:${ch.no}`,
        kind: '正文',
        site: 'yijing',
        title: `${book.title || fallbackTitle} · 第${ch.no}章`,
        subtitle: '易经经传',
        href: `/classics/${slug}/${ch.no}`,
        seo: { title: chapterSeoTitle({ bookTitle: book.title || fallbackTitle, chapterTitle: ch.title, no: ch.no }), type: 'chapter', book: [book.title || fallbackTitle, `/classics/${slug}/1`], corpus: 'yijing', slug },
        text: uniqText(ch.title, textOf(ch.paragraphs)),
        preview: originalOf(ch.paragraphs),
      })
    }
  }

  for (const g of readJson(path.join(SRC_DATA, 'yijing/glossary.json'))) {
    addRecord(records, {
      id: `glossary:${g.key}`,
      kind: '注疏',
      site: 'yijing',
      title: g.name,
      subtitle: '易学名词',
      href: `/basics/glossary#${g.key}`,
      text: uniqText(g.name, ...(g.aliases || []), g.brief),
    })
  }
  for (const s of readJson(path.join(SRC_DATA, 'yijing/shili.json'))) {
    addRecord(records, {
      id: `shili:${s.id}`,
      kind: '专题',
      site: 'yijing',
      title: s.title,
      subtitle: `${s.era} · ${s.kind === 'shi' ? '筮占' : '引易'}`,
      href: `/shili/${s.id}`,
      text: uniqText(s.title, s.background, textOf(s.paragraphs), textOf(s.reading)),
    })
  }
  for (const s of readJson(path.join(SRC_DATA, 'yijing/shishi.json'))) {
    addRecord(records, {
      id: `shishi:${s.id}`,
      kind: '专题',
      site: 'yijing',
      title: s.title,
      subtitle: '爻辞中的商周史事',
      href: `/basics/shishi#${s.id}`,
      text: uniqText(s.title, textOf(s.paragraphs)),
    })
  }
  for (const p of readJson(path.join(SRC_DATA, 'yijing/renwu.json'))) {
    addRecord(records, {
      id: `renwu:${p.id}`,
      kind: '专题',
      site: 'yijing',
      title: p.name,
      subtitle: `${p.era} · 人物志`,
      href: `/basics/yuanliu#${p.id}`,
      text: uniqText(p.name, p.era, textOf(p.paragraphs)),
    })
  }
}

function indexCorpus(records, corpus) {
  const metaFile = path.join(SRC_DATA, corpus, 'texts.json')
  if (!exists(metaFile)) return
  const metas = readJson(metaFile).filter((t) => t.status !== 'pending')
  const yanyiFile = path.join(SRC_DATA, corpus, 'yanyi.json')
  const yanyi = exists(yanyiFile) ? readJson(yanyiFile) : {}
  const zhushiDir = path.join(SRC_DATA, corpus, 'zhushi-anchored')

  for (const m of metas) {
    addRecord(records, {
      id: `book:${corpus}:${m.slug}`,
      kind: '经典',
      site: corpus,
      title: m.title,
      subtitle: m.authorNote || siteLabel(corpus),
      href: `/${corpus}/${m.slug}`,
      text: uniqText(m.title, m.alias, m.authorNote, m.portalDesc),
      seo: { title: `${m.title} 原文 · 译文 · 注释(全书 ${m.sections}${m.sectionUnit || '章'})`, type: 'book', author: m.attribution || '', desc: m.brief || '', corpus, slug: m.slug },
    })

    const bookFile = path.join(SRC_DATA, corpus, `classics/${m.slug}.json`)
    if (!exists(bookFile)) continue
    const book = readJson(bookFile)
    const anchorsFile = path.join(zhushiDir, `${m.slug}.json`)
    const anchors = exists(anchorsFile) ? readJson(anchorsFile) : {}
    for (const ch of book.chapters) {
      const noteText = textOf(anchors[String(ch.no)])
      const yanyiText = textOf(yanyi[m.slug]?.[String(ch.no)])
      addRecord(records, {
        id: `chapter:${corpus}:${m.slug}:${ch.no}`,
        kind: '正文',
        site: corpus,
        title: `${book.title || m.title} · ${ch.title || `第${ch.no}${m.sectionUnit || '章'}`}`,
        subtitle: siteLabel(corpus),
        href: chapterHref(corpus, m.slug, ch.no, m),
        text: uniqText(ch.title, textOf(ch.paragraphs), noteText, yanyiText),
        seo: { title: chapterSeoTitle({ bookTitle: book.title || m.title, chapterTitle: ch.title, no: ch.no, unit: m.sectionUnit || '章', source: !!ch.source }), type: 'chapter', book: [m.title, `/${corpus}/${m.slug}`], author: m.attribution || '', corpus, slug: m.slug },
        preview: originalOf(ch.paragraphs),
      })
    }
  }
}

function indexConceptsAndDebates(records) {
  const concepts = readJson(path.join(SRC_DATA, 'concepts.json'))
  for (const c of concepts.clusters || []) {
    addRecord(records, {
      id: `concept:${c.term}`,
      kind: '专题',
      site: 'portal',
      siteTitle: '义理专题',
      title: c.term,
      subtitle: '义理互见',
      href: '/concepts',
      text: uniqText(c.term, c.gloss, textOf(c.loci)),
    })
  }

  const debateIndex = readJson(path.join(SRC_DATA, 'debates/index.json'))
  for (const t of debateIndex.topics || []) {
    let detail = {}
    const f = path.join(SRC_DATA, `debates/${t.id}.json`)
    if (exists(f)) detail = readJson(f)
    addRecord(records, {
      id: `debate:${t.id}`,
      kind: '专题',
      site: 'portal',
      siteTitle: '百家争鸣',
      title: t.title,
      subtitle: t.question || t.category || '百家争鸣',
      href: `/debates/${t.id}`,
      text: uniqText(t.title, t.category, t.concept, t.question, textOf(t.schools), detail.framing, textOf(detail.rounds), detail.coda),
    })
  }
}

// 逐页分享卡(OG)索引:href → [标题, 副标, 正文摘录]。
// 复用搜索索引的同一批 records —— 标题/副标/链接本来就是同一套,另建一份必然走样。
// 消费者是 functions/_middleware.js:只有爬虫 UA 才会读它,普通访客不受影响。
// 只收「分享出去有意义」的页(有 subtitle 或属内容页),纯功能页不收。
//
// 第三项「正文摘录」是给**搜索引擎收录**用的(2026-08-08 加):
// 本站是纯前端 SPA,爬虫拿到的 <body> 只有一个空 <div id="root">,正文要执行 JS 才出得来。
// Google 会渲染 JS,但**百度基本不渲染**——一个中文古籍站放弃百度不合算。
// 故中间件把这段摘录直接写进 body,让「不执行 JS 也能读到正文」。
// 长度取 `SEO_BODY_MAX`:够表达这一章讲什么,又不至于把分片撑爆(实测约 3–4 倍)。
const SEO_BODY_MAX = 1200   // 2026-11-17 由 600 加到 1200:收录粗查谷歌零条,正文给厚一点(每片约 80KB,仍远低于当初出事的 1.1MB)
// 分片方式 2026-08-08 由「按路径首段」改为「**按整条路径哈希**」。
// 原因:加了正文摘录后,按首段分的片涨到 1.1MB(ru/songci),
// 而中间件每来一个爬虫就要 parse 一整片 —— 会撞 Worker 的 CPU 限额,
// 失败后 try/catch 静默回退,**把现在好用的逐页 meta 一起弄丢**(得不偿失)。
// 哈希分成 256 片后每片约 25KB,取一条的代价与它的价值才匹配。
// 分片规则来自 server/og-index.js(唯一一份,中间件与通知邮件都用它)
function buildOgIndex(records) {
  const entries = new Map()   // href → [标题, 摘要, 正文, extra]
  const recOf = new Map()     // href → record(后面连链接用)
  let nCard = 0
  const dupHref = new Set()
  for (const r of records) {
    if (!r.href || !r.title) continue
    if (r.href.includes('#')) continue          // 段锚共用整页的卡,不单列
    if (isHiddenHref(r.href)) continue          // 没放出来的组不给爬虫正文,也免得兜底链接把它挂到首页
    const href = normPath(r.href)
    // 副标常常就是站名(章页尤其),那样的卡等于没信息 —— 退回用正文开头当预览。
    const sub = (r.subtitle || '').trim()
    const body = compact(r.text).slice(0, SEO_BODY_MAX)
    const desc = (sub && sub !== r.siteTitle ? sub : (r.text || '').trim()).slice(0, 70)
    // 站级页(时间轴 / 人物志 / 韵书…)的 siteTitle 就是自己的标题,再拼一遍会出「人物志 · 人物志」→ 这类改缀站名
    const site = r.siteTitle && r.siteTitle !== '观象' && r.siteTitle !== r.title ? ` · ${r.siteTitle}` : ' · 观象'
    // 第 4 项(2026-10-15 推广第一档):给中间件拼 JSON-LD 与分享图 —— 页面类型、站内短名、所属组、所属书、分享卡
    const seo = r.seo || {}
    const home = siteOf(r.site)?.home
    const card = seo.corpus && seo.slug ? `/og/books/${seo.corpus}/${seo.slug}.jpg` : null
    const extra = {
      t: seo.type || 'page',
      n: r.title,
      ...(home && r.siteTitle ? { g: [r.siteTitle, home] } : {}),
      ...(seo.book ? { b: seo.book } : {}),
      ...(card && exists(path.join(ROOT, 'public', card)) ? { i: card } : {}),
    }
    // 同一个地址有多条记录(义理专题各概念都落在 /concepts):先到的那条是这一页自己的,后面的只把正文续上。
    // 此前是后到的覆盖先到的 —— /concepts 的标题因此成了最后一个概念的名字(「未发之中 · 义理专题」)。
    const had = entries.get(href)
    if (had) { dupHref.add(href); had[2] = compact(`${had[2]} ${r.text || ''}`).slice(0, SEO_BODY_MAX); continue }
    if (extra.i) nCard++
    entries.set(href, [`${seo.title || r.title}${site}`, desc, body, extra])
    recOf.set(href, r)
  }
  if (dupHref.size) console.log(`og index: ${dupHref.size} 个地址有多条记录,正文已并入首条:${[...dupHref].slice(0, 8).join(' ')}`)

  // `/hexagram` 现在只是跳回首页的旧地址(App.jsx <Navigate to="/">),不该有自己的卡,更不该被链到
  entries.delete('/hexagram'); recOf.delete('/hexagram')

  // ── 站内链接(2026-11-17)──────────────────────────────────────────
  // 收录粗查:谷歌 site: 零条。爬虫拿到的 HTML 里此前**一条站内链接都没有**(正文只有一个 <p>),
  // 首页更是空壳——五千多个内容页只能靠 sitemap 被发现,页与页之间没有任何链接关系可循。
  // 这里给每页的 extra 加 l: [[href, 文字]…],中间件渲染成 <nav>:首页 → 各组 → 各书 → 各章,章页带上一章 / 下一章。
  // 这些链接在真页面上本来就有(目录、翻章、书架),只是要执行 JS 才出得来。
  const link = (href, label) => [href, label]
  const addLinks = (href, links) => {
    const e = entries.get(href)
    const ok = links.filter((x) => x && x[0] !== href && (entries.has(x[0]) || x[0] === '/'))
    if (e && ok.length) e[3].l = [...(e[3].l || []), ...ok]
  }
  const shortOf = (r) => { const t = String(r.title || ''); const i = t.indexOf(' · '); return i > 0 ? t.slice(i + 3) : t }

  // 书 → 各章;章 → 上一章 / 下一章(+ 这一章的白话)
  const bookHref = new Map()            // corpus/slug → 书页 href
  const chaptersOf = new Map()          // corpus/slug → [章页 href…](按 records 次序 = 章序)
  const hexagrams = []
  for (const [href, r] of recOf) {
    const seo = r.seo || {}
    if (seo.type === 'book') bookHref.set(`${seo.corpus}/${seo.slug}`, href)
    else if (seo.type === 'chapter') { const k = `${seo.corpus}/${seo.slug}`; if (!chaptersOf.has(k)) chaptersOf.set(k, []); chaptersOf.get(k).push(href) }
    else if (seo.type === 'hexagram') hexagrams.push(href)
  }
  const seq = (list, hubHref, hubLabel) => list.forEach((href, i) => addLinks(href, [
    i > 0 && link(list[i - 1], `上一篇：${shortOf(recOf.get(list[i - 1]))}`),
    i < list.length - 1 && link(list[i + 1], `下一篇：${shortOf(recOf.get(list[i + 1]))}`),
    hubHref && link(hubHref, hubLabel),
  ]))
  for (const [k, list] of chaptersOf) {
    const bh = bookHref.get(k)
    if (bh) addLinks(bh, list.map((h) => link(h, shortOf(recOf.get(h)))))
    seq(list)
  }
  seq(hexagrams, '/hexagrams', '六十四卦总览')
  addLinks('/hexagrams', hexagrams.map((h) => link(h, recOf.get(h).title)))

  // 白话页 ↔ 所属的书与章
  for (const href of entries.keys()) {
    const m = href.match(/^(\/[a-z]+\/[a-z0-9-]+)\/baihua\/(\d+)(?:-\d+)?$/)
    if (!m) continue
    const bh = m[1]; const ch = `${m[1]}/${m[2]}`
    addLinks(href, [entries.has(ch) && link(ch, `原文与译注：${recOf.get(ch).title}`), entries.has(bh) && link(bh, recOf.get(bh).title)])
    // 章页 → 它的白话(细粒度「章-序」键的一首一篇也挂在所属那一章下)
    addLinks(ch, [link(href, `白话深读：${shortOf(recOf.get(href)) || recOf.get(href).title}`)])
  }

  // 一类页的总览 → 各条(争鸣 / 易经经传)
  const hub = (hubHref, re, back) => {
    const kids = [...entries.keys()].filter((h) => re.test(h))
    addLinks(hubHref, kids.map((h) => link(h, recOf.get(h).title)))
    if (back) kids.forEach((h) => addLinks(h, [link(hubHref, back)]))
  }
  hub('/debates', /^\/debates\/[^/]+$/, '百家争鸣 · 全部辩题')
  hub('/classics', /^\/classics\/[^/]+\/\d+$/, null)

  // 组首页 → 本组各书;顺手把它的标题、摘要、正文换成有信息的(原先是导航栏的「经典」二字)
  const booksOfSite = new Map()
  for (const [k, href] of bookHref) { const c = k.split('/')[0]; if (!booksOfSite.has(c)) booksOfSite.set(c, []); booksOfSite.get(c).push(href) }
  const visibleSites = SITES.filter((x) => !x.portalHidden)
  for (const site of visibleSites) {
    const e = entries.get(site.home)
    if (!e) continue
    const books = booksOfSite.get(site.key) || []
    const names = books.map((h) => recOf.get(h).title)
    if (books.length) {
      const briefs = books.map((h) => { const r = recOf.get(h); return `${r.title}：${(r.seo?.desc || '').trim()}` }).join(' ')
      e[0] = `${site.portalTitle} · 观象`
      e[1] = (site.portalDesc || names.join(' · ')).slice(0, 70)
      e[2] = compact(`${site.portalTitle}，收 ${books.length} 部：${names.join('、')}。每部都有原文、白话译文、字词注疏与每章延伸。${briefs}`).slice(0, SEO_BODY_MAX)
      e[3].n = site.portalTitle
    }
    addLinks(site.home, books.map((h) => link(h, recOf.get(h).title)))
  }
  addLinks('/yijing', ['/hexagrams', '/classics', '/basics', '/shili', '/workbench'].filter((h) => entries.has(h)).map((h) => link(h, recOf.get(h).title)))

  // 首页:原先中间件对 `/` 直接放行,爬虫拿到的是空壳。这里给它一条(t: 'home' → 中间件只写正文与链接,不动站点级 meta)
  const allBooks = [...bookHref.values()]
  const hubs = ['/timeline', '/renwu', '/mingju', '/concepts', '/debates', '/hexagrams', '/classics', '/about', '/kanwu', '/apps'].filter((h) => entries.has(h))
  entries.set('/', [
    '观象 · 古籍研读站', '',
    compact(`观象是一个古籍研读站。${allBooks.length + 1} 部典籍，每部都有原文、白话译文、字词注疏、每章延伸与白话深读，分 ${visibleSites.length} 个分站：`
      + visibleSites.map((x) => `${x.portalTitle}（${(booksOfSite.get(x.key) || []).map((h) => recOf.get(h).title).join('、') || x.portalDesc}）`).join('；') + '。'),
    { t: 'home', n: '观象', l: [
      ...visibleSites.filter((x) => entries.has(x.home)).map((x) => link(x.home, x.portalTitle)),
      ...allBooks.map((h) => link(h, recOf.get(h).title)),
      ...hubs.map((h) => link(h, recOf.get(h).title)),
    ] },
  ])

  // 兜底:还没有任何页链到它的(书级导读、家级导读、各书的交互件、筮例、学堂各篇、卦的白话……),
  // 挂到路径上最近的那个上级页,并让它链回去。跑完这一步,索引里每一页都至少有一条入链。
  const inbound = () => {
    const set = new Set(['/'])
    for (const e of entries.values()) { for (const [h] of e[3].l || []) set.add(h); if (e[3].g) set.add(e[3].g[1]); if (e[3].b) set.add(e[3].b[1]) }
    return set
  }
  const linked = inbound()
  let nOrphan = 0
  for (const href of [...entries.keys()]) {
    if (linked.has(href)) continue
    let up = href
    do { up = up.slice(0, up.lastIndexOf('/')) || '/' } while (up !== '/' && !entries.has(up))
    addLinks(up, [link(href, recOf.get(href).title)])
    if (up !== '/') addLinks(href, [link(up, recOf.get(up)?.title || entries.get(up)[3].n)])
    nOrphan++
  }
  const still = [...entries.keys()].filter((h) => !inbound().has(h))
  if (still.length) throw new Error(`og 索引:仍有 ${still.length} 页没有任何入链,如 ${still.slice(0, 5).join(' ')}`)

  const shards = {}
  let nLinks = 0
  for (const [href, e] of entries) { (shards[ogShardKey(href)] ??= {})[href] = e; nLinks += e[3].l?.length || 0 }
  cleanOutDir(path.join(OUT_ROOT, 'og'))
  for (const [k, map] of Object.entries(shards)) {
    writeJson(path.join(OUT_ROOT, 'og', `${k}.json`), map)
  }
  console.log(`og index: ${entries.size} 条 / ${Object.keys(shards).length} 片 · 带分享卡 ${nCard} 条 · 站内链接 ${nLinks} 条(兜底挂上级 ${nOrphan} 页;每页都有入链)`)
}

// ── sitemap.xml + robots.txt ────────────────────────────────────────────────
// 没有 sitemap,五千个内容页只能靠爬虫从首页一层层摸链接,发现极慢、深页几乎摸不到。
// 这是本站可发现性上**最便宜也最见效**的一件,数据源仍是同一批 records(不另建一份)。
//
// ⚠️ **观书 `/books/*` 一律不收** —— 它是隐藏入口(CLAUDE.md 明写不入公共搜索),
// 收进 sitemap 等于亲手把它交给搜索引擎。og 索引本就不含它,这里再挡一道,
// 因为「哪些页该公开」这件事值得写两遍。
const SITE_ORIGIN = 'https://hexa.gavin.pub'
// 2026-10-15 推广第一档:① 按站拆成 sitemaps/<站>.xml,/sitemap.xml 改为索引(单文件五千多条,哪组收录慢一眼看不出);
// ② 每条带 <lastmod>(取该页数据文件在 git 里最后一次提交的日期 —— 搜索引擎据此决定先回访哪些页);
// ③ 书页带 <image:image> 指向分享卡(图片搜索也能进来)。git 不可用就不写 lastmod,其余照旧。
function gitLastmodMap() {
  const map = new Map()
  try {
    const out = execFileSync('git', ['log', '--format=%cI', '--name-only', '--', 'src/data'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
    let date = null
    for (const line of out.split('\n')) {
      if (/^\d{4}-\d\d-\d\dT/.test(line)) { date = line.slice(0, 10); continue }
      if (line && date && !map.has(line)) map.set(line, date)   // git log 新到旧,先见到的就是最近一次
    }
  } catch { /* 不在 git 仓库里(或 git 不可用)就不写 lastmod */ }
  return map
}

// 一条记录对应哪个数据文件(决定它的 lastmod);认不出的返回 null(不写 lastmod,不是错误)
function dataFileOf(r) {
  const [kind, corpus, slug] = String(r.id || '').split(':')
  const cand = []
  if (r.seo?.type === 'hexagram') cand.push('src/data/yijing/hexagrams.json')
  else if (r.seo?.corpus && r.seo?.slug) cand.push(`src/data/${r.seo.corpus}/classics/${r.seo.slug}.json`)
  else if (kind === 'baihua') cand.push(`src/data/${corpus}/baihua/${slug}.json`)
  else if (kind === 'daodu') cand.push(`src/data/${corpus}/daodu/${slug}.json`)
  else if (kind === 'school') cand.push(`src/data/${corpus}/school.json`)
  return cand.find((f) => exists(path.join(ROOT, f))) || null
}

function buildSitemap(records) {
  const lastmod = gitLastmodMap()
  const byUrl = new Map()
  for (const r of records) {
    if (!r.href || !r.title) continue
    if (r.href.includes('#')) continue
    if (r.href.startsWith('/books')) continue    // 隐藏书房,不进 sitemap
    if (isHiddenHref(r.href)) continue   // 门户暂不露出的组(registry portalHidden),review 通过、去掉标记后自动纳入
    if (byUrl.has(r.href)) continue
    const f = dataFileOf(r)
    const card = r.seo?.type === 'book' && r.seo.corpus && r.seo.slug ? `/og/books/${r.seo.corpus}/${r.seo.slug}.jpg` : null
    byUrl.set(r.href, {
      site: r.site && /^[a-z]+$/.test(r.site) ? r.site : 'portal',
      mod: f ? lastmod.get(f) : null,
      img: card && exists(path.join(ROOT, 'public', card)) ? card : null,
    })
  }
  const xmlEsc = (u) => u.replace(/&/g, '&amp;')
  const groups = {}
  for (const [u, v] of [...byUrl.entries()].sort((a, b) => a[0].localeCompare(b[0]))) (groups[v.site] ??= []).push([u, v])

  const outDir = path.join(ROOT, 'public/sitemaps')
  fs.rmSync(outDir, { recursive: true, force: true })
  fs.mkdirSync(outDir, { recursive: true })
  const index = []
  for (const [site, list] of Object.entries(groups).sort()) {
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      ...list.map(([u, v]) => `<url><loc>${SITE_ORIGIN}${xmlEsc(u)}</loc>${v.mod ? `<lastmod>${v.mod}</lastmod>` : ''}${v.img ? `<image:image><image:loc>${SITE_ORIGIN}${v.img}</image:loc></image:image>` : ''}</url>`),
      '</urlset>',
    ].join('\n')
    fs.writeFileSync(path.join(outDir, `${site}.xml`), `${xml}\n`)
    const newest = list.map(([, v]) => v.mod).filter(Boolean).sort().pop()
    index.push(`<sitemap><loc>${SITE_ORIGIN}/sitemaps/${site}.xml</loc>${newest ? `<lastmod>${newest}</lastmod>` : ''}</sitemap>`)
  }
  fs.writeFileSync(path.join(ROOT, 'public/sitemap.xml'), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...index,
    '</sitemapindex>',
  ].join('\n') + '\n')
  // IndexNow 推送(scripts/indexnow.mjs)要拿全量 URL 比对增量,另出一份纯文本清单
  fs.writeFileSync(path.join(ROOT, 'public/sitemaps/urls.txt'), [...byUrl.keys()].sort().map((u) => SITE_ORIGIN + u).join('\n') + '\n')

  fs.writeFileSync(path.join(ROOT, 'public/robots.txt'), [
    '# 观象 · https://hexa.gavin.pub',
    '# 生成物,勿手改 —— 改 scripts/build-content-assets.mjs 的 buildSitemap()',
    'User-agent: *',
    'Allow: /',
    '',
    '# 观书是隐藏书房(个人读书笔记),不入公共搜索',
    'Disallow: /books',
    '# 个人足迹页与推演工作台无收录价值',
    'Disallow: /me',
    '',
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
  ].join('\n') + '\n')

  const nMod = [...byUrl.values()].filter((v) => v.mod).length
  const nImg = [...byUrl.values()].filter((v) => v.img).length
  console.log(`sitemap: ${byUrl.size} 条 URL / ${index.length} 个分站文件 · lastmod ${nMod} 条 · 图片 ${nImg} 条(已排除 /books 隐藏书房)`)
}

// ── llms.txt(2026-10-15 推广第一档)────────────────────────────────────────
// 给 AI 检索 / 问答工具一份「这个站有什么、怎么引用」的纯文本目录(llmstxt.org 约定的格式)。
// 书目、题解全从 texts.json 派生,不手写 —— 加书自动纳入;托名伪书照实标出,别让 AI 把它们当真书转述。
function buildLlmsTxt() {
  const lines = [
    '# 观象 · 古籍研读站',
    '',
    `> 免费的中文古籍研读站。${SITES.filter((s) => !s.portalHidden).length} 个研读组、${countBooks()} 部典籍(易经、道德经、论语、孙子兵法、黄帝内经、古文观止、唐诗宋词……),原文逐段配白话译文、字词注释、每章延伸,多数章节另有白话长文;另有名句集、人物志、时间轴、义理专题与百家争鸣。`,
    '',
    '引用说明:原文底本多取自维基文库等公版通行本(繁转简);译文、注释、延伸、白话为本站编写,由模型起草、站主审校。引用请附该章链接(形如 https://hexa.gavin.pub/dao/daodejing/28)。站点地图:https://hexa.gavin.pub/sitemap.xml',
    '',
    '## 易经研习',
    '',
    `- [周易六十四卦](${SITE_ORIGIN}/hexagrams): 卦辞、爻辞、彖传、象传逐条原文与译文,八宫纳甲与起卦推演`,
    `- [易经经传](${SITE_ORIGIN}/classics): 系辞、说卦、序卦、杂卦等十翼`,
    '',
  ]
  for (const site of SITES) {
    if (site.portalHidden || !CORPORA.includes(site.key)) continue
    const f = path.join(SRC_DATA, site.key, 'texts.json')
    if (!exists(f)) continue
    const books = readJson(f).filter((t) => t.status !== 'pending')
    if (!books.length) continue
    lines.push(`## ${site.portalTitle || siteLabel(site.key)}`, '')
    for (const t of books) {
      const note = t.dubious ? '(托名之作,学界多判为现代伪作;本站作文献批判材料研读)' : ''
      lines.push(`- [${t.title}](${SITE_ORIGIN}/${site.key}/${t.slug}): ${compact(t.brief || '')}${note}`)
    }
    lines.push('')
  }
  lines.push('## 索引',
    '',
    `- [名句集](${SITE_ORIGIN}/mingju): 全站典籍名句,每句链回原文所在章`,
    `- [人物志](${SITE_ORIGIN}/renwu): 各书撰人与书中人物小传`,
    `- [时间轴](${SITE_ORIGIN}/timeline): 典籍与人物的成书 / 生卒年代`,
    `- [义理专题](${SITE_ORIGIN}/concepts): 同一概念在各家典籍中的落点`,
    `- [百家争鸣](${SITE_ORIGIN}/debates): 诸家就同一题目的离线对辩,每句锚原文`,
    `- [关于本站](${SITE_ORIGIN}/about): 底本凡例与编写说明`,
    `- [两个 App](${SITE_ORIGIN}/apps): 观象(iPhone / iPad 书库)与观象 · 书桌(原生精读 App);书包格式与做书用的 skill`,
    '')
  fs.writeFileSync(path.join(ROOT, 'public/llms.txt'), lines.join('\n'))
  console.log(`llms.txt: ${lines.filter((l) => l.startsWith('- [')).length} 条`)
}

// ── 观书:从 JS 包搬到 /content/books,好让它能被鉴权 ────────────────────────
// 2026-08-13 owner 定「观书只给管理员看」。此前它是**假隐藏**:
// 书目 index.json 静态 import 进 books-*.js(150KB,任何访客一进站就下载),
// 每篇文章又各是一个可按 URL 直取的 chunk —— 光拦路由等于掩耳盗铃。
//
// 搬到 public/content/books/ 之后:
//   · **Web** 走边缘,由 functions/_middleware.js 鉴权(非管理员 404)
//   · **iOS** 由 Capacitor 本地直供同一条 fetch 路径 —— 天然离线可用、天然不经鉴权
//     (owner 明确要这个:本地内容 + 登录才看 + 离线放开)
// 同一份前端代码,不必分支 —— 白话当初已经趟过这条路。
// 详注(docs/xiangzhu-spec.md §5):真源 src/data/<corpus>/xiangzhu/<slug>.json 按章拆成
//   public/content/xiangzhu/<corpus>/<slug>.<序>-<哈希>.json = { "<章号>": 真源里这一章的对象 }(相邻几章一包;易经卦 yijing/hexagrams,章号即卦序);
//   public/content/xiangzhu/index.json = { v:2, books: { "<corpus>/<slug>": { "<章号>": 包的地址 } } }(阅读页据此决定取不取、取哪一包)
function buildXiangzhuAssets() {
  const out = path.join(OUT_ROOT, 'xiangzhu')
  cleanOutDir(out)
  const index = {}
  let nCh = 0
  for (const corpus of fs.readdirSync(SRC_DATA).sort()) {
    const dir = path.join(SRC_DATA, corpus, 'xiangzhu')
    if (!exists(dir) || !fs.statSync(dir).isDirectory()) continue
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
      const slug = file.replace(/\.json$/, '')
      if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`详注文件名含不安全字符: ${corpus}/${file}`)
      const book = readJson(path.join(dir, file))
      const chs = Object.keys(book).filter((ch) => book[ch] && Object.keys(book[ch]).length).sort((a, b) => Number(a) - Number(b))
      if (!chs.length) continue
      nCh += chs.length
      index[`${corpus}/${slug}`] = writePacks(out, 'xiangzhu', corpus, slug, chs.map((ch) => [chapterFileKey(ch), book[ch]]))
    }
  }
  writeJson(path.join(out, 'index.json'), { v: 2, books: index })
  console.log(`xiangzhu assets: ${Object.keys(index).length} 本 / ${nCh} 章`)
}

function buildBooksAssets() {
  const src = path.join(SRC_DATA, 'books')
  if (!exists(src)) return
  const out = path.join(OUT_ROOT, 'books')
  cleanOutDir(out)
  let n = 0, arts = 0
  fs.cpSync(src, out, { recursive: true })
  for (const f of fs.readdirSync(out)) {
    const d = path.join(out, f)
    if (fs.statSync(d).isDirectory()) {
      n += 1
      const ad = path.join(d, 'articles')
      if (exists(ad)) arts += fs.readdirSync(ad).filter((x) => x.endsWith('.json')).length
    }
  }
  console.log(`books assets: ${n} 本 / ${arts} 篇(已移出 JS 包,受中间件鉴权)`)
}

cleanOutDir(OUT_BAIHUA)
cleanOutDir(OUT_SEARCH)

const records = []
const manifest = { version: 1, baihua: {} }
indexPages(records)
indexYijing(records)
for (const corpus of CORPORA) indexCorpus(records, corpus)
indexConceptsAndDebates(records)
indexBasePages(records)
indexStudyPages(records)
buildBaihuaAssets(records, manifest)
buildDaoduAssets(manifest, records)
buildSchoolAssets(manifest, records)

writeJson(path.join(OUT_ROOT, 'manifest.json'), manifest)
buildSearchAssets(records)
buildOgIndex(records)
buildSitemap(records)
buildLlmsTxt()
buildBooksAssets()
buildXiangzhuAssets()

// 收了几部书:按书目(texts.json)数,整理中的(pending)与没放出来的组不算;周易经传合为一部。
// 2026-12-23 前数的是 classics 目录里的文件,十翼五种各算一部,首页写成 90 部,与时间轴、商店描述的 86 对不上。
function countBooks() {
  return 1 + fs.readdirSync(SRC_DATA)
    .filter((c) => !HIDDEN_SITES.has(c))
    .map((c) => path.join(SRC_DATA, c, 'texts.json'))
    .filter(exists)
    .reduce((n, f) => n + readJson(f).filter((t) => t.status !== 'pending').length, 0)
}

// 首页要亮的那几个数(2026-08-08)。**构建期算,前端不手写** ——
// 手写的数字必然过时:门户卡片描述当年就是因为手写才长期显示错的书目数(v1.40.0 修过一次)。
// 只出计数,不出清单,几百字节。
{
  const nBooks = countBooks()
  const nBaihua = Object.values(manifest.baihua)
    .flatMap((books) => Object.values(books))
    .reduce((n, b) => n + b.count, 0)
  const debFile = path.join(SRC_DATA, 'debates/index.json')
  const mjFile = path.join(SRC_DATA, 'mingju.json')
  const cpFile = path.join(SRC_DATA, 'concepts.json')
  const mj = exists(mjFile) ? readJson(mjFile) : null
  const cp = exists(cpFile) ? readJson(cpFile) : null
  writeJson(path.join(OUT_ROOT, 'stats.json'), {
    books: nBooks,
    baihua: nBaihua,
    debates: exists(debFile) ? (readJson(debFile).topics || []).length : 0,
    mingju: Array.isArray(mj) ? mj.length : (mj?.items?.length || 0),
    concepts: Array.isArray(cp) ? cp.length : (cp?.clusters?.length || 0),
    groups: new Set(SITES.filter((s) => !s.portalHidden).map((s) => s.group)).size,
    shelves: SITES.filter((s) => !s.portalHidden).length,   // 门户书架数(首页 hero / meta description 用)
    // 首页「索引」段用(人物志 / 时间轴计数),与其余数字一样从数据读、不手写
    people: exists(path.join(SRC_DATA, 'renwu.json')) ? (readJson(path.join(SRC_DATA, 'renwu.json')).people || []).length : 0,
    timeline: exists(path.join(SRC_DATA, 'timeline.json')) ? (readJson(path.join(SRC_DATA, 'timeline.json')).items || []).filter((x) => !HIDDEN_SITES.has(x.corpus)).length : 0,
  })
}

const baihuaCount = Object.values(manifest.baihua)
  .flatMap((books) => Object.values(books))
  .reduce((n, b) => n + b.count, 0)
console.log(`content assets: baihua ${baihuaCount} chapters, search ${records.length} records`)
