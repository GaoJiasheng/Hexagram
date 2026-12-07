#!/usr/bin/env node
// songci-xu:宋词三百首 20 首「（小序略）」补回小序——Codex 从候选页里认定序文、写序的译文与注(锚注 + 详注),只进暂存。
//
//   node scripts/desk/jobs/songci-xu.mjs prep                # 不调 Codex:定章 → 维基文库搜候选页(走共享缓存)→ in/<章>.json
//   node scripts/desk/jobs/songci-xu.mjs run [--concurrency 2] [--dry-run]
//   node scripts/desk/jobs/songci-xu.mjs report              # 暂存成品汇总 → scripts/.desk-jobs/songci-xu/report.md(人审用)
//
// 段号不动:朱本底本在这 20 首的第 0 段写的是「（小序略）」,序补回来就**顶替这一段**(不是前插),
// 其后各段的译文 / 注 / 详注 / 白话 / 读法 k 一概不挪。原文仍走管线(人审后在 songci.config.mjs 加
// prefaceExcerpts{page,start,end} 由 fetch-corpus 切出),Codex 交回的 preface 只用来核对起止标记切得对不对。
import fs from 'node:fs'
import path from 'node:path'
import * as OpenCCNS from 'opencc-js'
import { ROOT, jobDir, rj, wj, len, runUnits, cliOpts } from './jobs-lib.mjs'
import { apiGet, createFetcher, clean, t2s } from '../../lib/wikisource.mjs'

const JOB = 'songci-xu'
const DIR = jobDir(JOB)
const OpenCC = OpenCCNS.Converter ? OpenCCNS : OpenCCNS.default
const s2t = OpenCC.Converter({ from: 'cn', to: 't' })
const MARK = '（小序略）'
const SKIP_PAGE = /^(欽定古今圖書集成|永樂大典|御製詩|全唐文|宋詞三百首)/
// 姜夔十二首:作者词集本两种(四库本《白石道人歌曲》、四部丛刊本《白石道人诗集》所附歌曲)整卷都拿来当候选,序在这里最全
const BAISHI = ['白石道人歌曲 (四庫全書本)/卷1', '白石道人歌曲 (四庫全書本)/卷2', '白石道人歌曲 (四庫全書本)/卷3', '白石道人歌曲 (四庫全書本)/卷4', '白石道人歌曲 (四庫全書本)/別集',
  '白石道人詩集 (四部叢刊本)/歌曲卷一', '白石道人詩集 (四部叢刊本)/歌曲卷二', '白石道人詩集 (四部叢刊本)/歌曲卷三', '白石道人詩集 (四部叢刊本)/歌曲卷四', '白石道人詩集 (四部叢刊本)/歌曲別集一卷']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const book = () => rj(path.join(ROOT, 'src/data/songci/classics/songci300.json'))
const anchored = () => rj(path.join(ROOT, 'src/data/songci/zhushi-anchored/songci300.json'))
const xiangzhu = () => rj(path.join(ROOT, 'src/data/songci/xiangzhu/songci300.json'))
const targets = () => book().chapters.filter((c) => c.paragraphs[0]?.original === MARK)
const inFile = (no) => path.join(DIR, 'in', `${no}.json`)
const firstClause = (s) => s.split(/[，。、；：！？]/)[0]

/** 页面 wikitext → 逐行清洗、转简(与 fetch-corpus 同一套 clean + t2s,细节以管线为准) */
// 单篇页常把小序包在 {{*|…}} / {{-|…}} 里(管线 stripStarTemplates 会整段剔掉——并真源时 prefaceExcerpts 要加解包选项,见 README),
// 或写在 header 的 notes 里(《永遇乐·璧月初晴》):这里先解包 / 提出来,免得序在候选摘段里就没了。
function pageText(wt, joinAll = false) {
  wt = String(wt || '')
  const notes = /\|\s*notes\s*=\s*([^\n]*[，。][^\n]*)\n/.exec(wt)?.[1]
  wt = wt.replace(/\{\{[*-]\|([^{}]*)\}\}/g, '$1').replace(/<br\s*\/?>/gi, '')
  if (notes) wt = notes + '\n' + wt
  // 扫描页(四库 / 丛刊)按版面折行,一句常跨两行:整页并成一行再找
  return wt.split('\n').map((l) => { try { return t2s(clean(l)).trim() } catch { return '' } }).filter(Boolean).join(joinAll ? '' : '\n')
}

async function withRetry(fn, tag) {
  for (let n = 1; n <= 6; n++) {
    try { return await fn() } catch (e) {
      if (!/429|50\d/.test(String(e)) || n === 6) throw e
      console.log(`  … ${tag} 限流,${n * 20}s 后重试`); await sleep(n * 20000)
    }
  }
}

async function prep() {
  const { fetchPages } = createFetcher(path.join(ROOT, 'scripts/.cache/wikisource.json'))
  const an = anchored(), xz = xiangzhu()
  const list = targets()
  console.log(`定章:${list.length} 首(第 0 段为「${MARK}」)`)
  const perPoem = []
  // 搜索结果存一份,重跑 prep 不再打维基搜索(它限流很凶)
  const SEARCH = path.join(DIR, 'search.json')
  const searched = fs.existsSync(SEARCH) ? rj(SEARCH) : {}
  for (const c of list) {
    if (searched[c.no]) { const [, tune, author] = /^(.+?)（(.+)）$/.exec(c.title) || [null, c.title, '']; perPoem.push({ c, tune, author, titles: searched[c.no] }); continue }
    const [, tune, author] = /^(.+?)（(.+)）$/.exec(c.title) || [null, c.title, '']
    const l1 = c.paragraphs[1].original
    const cl = l1.split(/[，。、；：！？]/)
    const qs = [`"${s2t(cl[0])}"`, `${s2t(cl[0])} ${s2t(cl[1] || '')}`, `${s2t(tune)} ${s2t(author)}`]
    const titles = []
    for (const q of qs) {
      const d = await withRetry(() => apiGet({ action: 'query', list: 'search', srsearch: q, srlimit: '10', srnamespace: '0' }), c.title)
      for (const s of d.query.search) if (!SKIP_PAGE.test(s.title) && !titles.includes(s.title)) titles.push(s.title)
      await sleep(1500)
    }
    if (author === '姜夔') titles.push(...BAISHI.filter((t) => !titles.includes(t)))
    perPoem.push({ c, tune, author, titles })
    searched[c.no] = titles; wj(SEARCH, searched)
  }
  const all = [...new Set(perPoem.flatMap((p) => p.titles))]
  const pages = {}
  for (let i = 0; i < all.length; i += 20) {
    const batch = all.slice(i, i + 20)
    try { Object.assign(pages, await withRetry(() => fetchPages(batch), '抓页')) } catch (e) {
      // 整批里有不存在的页(固定候选名写错 / 已改名)会整批抛错:退成逐页抓,缺的跳过
      for (const t of batch) { try { Object.assign(pages, await withRetry(() => fetchPages([t]), t)) } catch { console.log(`  (页不存在,跳过:${t})`) } await sleep(800) }
    }
  }
  // 卷页多是扫描页转嵌壳({{transclude pages|X.djvu|起|止}} / <pages from= to= index=>),正文在 Page:X.djvu/n:展开抓来、按页序拼回
  const shells = {}
  // 只展开词集 / 词选的卷页(白石、词综、张炎、吴文英、周密、刘辰翁、刘过、苏轼词集),类书史志之类不展开(上千张扫描页,不值)
  const WANT_SHELL = /白石道人|詞綜|山中白雲|夢窗|蘋洲|須溪|龍洲|東坡|詞選|絕妙好詞|花庵/
  for (const t of Object.keys(pages).filter((x) => WANT_SHELL.test(x))) {
    const w = pages[t]
    let m = /\{\{transclude pages\s*\|([^|}]+?\.djvu)\s*\|\s*(\d+)\s*\|\s*(\d+)/i.exec(w)
    let idx, a, b
    if (m) [, idx, a, b] = m
    else if ((m = /<pages\s+from="(\d+)"\s+to="(\d+)"\s+index="([^"]+)"/i.exec(w))) [, a, b, idx] = m
    if (!idx || Number(b) - Number(a) > 40) continue
    shells[t] = Array.from({ length: Number(b) - Number(a) + 1 }, (_, i) => `Page:${idx.trim()}/${Number(a) + i}`)
  }
  const pageNames = [...new Set(Object.values(shells).flat())]
  if (pageNames.length) console.log(`展开转嵌壳 ${Object.keys(shells).length} 页 → Page: ${pageNames.length} 张`)
  for (let i = 0; i < pageNames.length; i += 20) {
    const batch = pageNames.slice(i, i + 20)
    try { Object.assign(pages, await withRetry(() => fetchPages(batch), 'Page 抓页')) } catch {
      for (const t of batch) { try { Object.assign(pages, await withRetry(() => fetchPages([t]), t)) } catch {} await sleep(800) }
    }
  }
  // Page: 页的页眉页脚(noinclude)不入正文
  const pageBody = (w) => String(w || '').replace(/<noinclude>[\s\S]*?<\/noinclude>/g, '')
  for (const [t, names] of Object.entries(shells)) pages[t] = names.map((n) => pageBody(pages[n])).join('\n')
  let none = 0
  for (const { c, tune, author, titles } of perPoem) {
    const fc = firstClause(c.paragraphs[1].original)
    const second = c.paragraphs[1].original.split(/[，。、；：！？]/)[1] || ''
    const candidates = []
    for (const t of titles) {
      const text = pageText(pages[t] || '', !!shells[t])
      // 首句定位:先找后面紧跟第二句的那处(词话里常零星引首句);找不到就退回首句第一次出现处(第二句可能有异文,如「塞沙 / 寒沙」)
      let at = -1, from = 0, hit = -1
      while ((at = text.indexOf(fc, from)) !== -1) {
        if (hit < 0) hit = at
        if (!second || text.slice(at, at + fc.length + second.length + 12).includes(second.slice(0, 2))) { hit = at; break }
        from = at + 1
      }
      at = hit
      if (at === -1) continue
      const s = Math.max(0, at - 700)
      candidates.push({ page: t, window: text.slice(s, at + 80), poemAt: at - s })
      if (candidates.length >= 5) break
    }
    if (!candidates.length) none++
    wj(inFile(c.no), {
      no: c.no, title: c.title, tune, author,
      poem: c.paragraphs.slice(1).map((p) => p.original),
      poemTranslation: c.paragraphs.slice(1).map((p) => p.translation || ''),
      oldSeg0: { translation: c.paragraphs[0].translation || '', anchors: an[c.no]?.[0] || [], xiangzhu: xz[c.no]?.[0] || [] },
      candidates,
    })
    console.log(`  ${c.no} ${c.title}:候选 ${candidates.length} 页${candidates.length ? '(' + candidates.map((x) => x.page).join(' | ') + ')' : ' —— 缺料'}`)
  }
  console.log(`prep 完:${list.length - none} 首有候选,${none} 首没找到 → ${path.relative(ROOT, path.join(DIR, 'in'))}/`)
}

const instruction = (u) => `你在给一部宋词选本(朱孝臧《宋词三百首》)补回被选本略去的词前小序。当前目录里的 input.json 是这首词的材料:
- title / tune / author:词牌与作者;poem:正文各段(第 1 段起;第 0 段原是选本的「（小序略）」,现要换成小序);poemTranslation:站内已有的正文译文;
- oldSeg0:第 0 段现有的译文、锚注、详注(都是在说「此本略去小序」,补回之后要整体换掉);
- candidates:从维基文库搜到的、含这首词正文的页面摘段(已转简体),每段 window 是该页这首词正文之前约 700 字 + 正文开头,poemAt 是正文在 window 里起始的位置。

要做的:
1. 认定小序:在某个候选页的 window 里找出这首词的小序(紧贴在词牌 / 词题之后、正文之前的那段散文)。优先**带标点**的单篇页或作者词集本,其次《词综》一类总集;词话、类书里转述的不取。序必须是 window 里**一字不差的连续原文**,不许改字、补字、删字、换标点。
   只有无标点的扫描白文(四库 / 丛刊卷页)可取时也可以取它,但须另交 punctuated:给这段白文加上现代标点(全角,引号用「」),**除标点外一个字都不许动**(机器会去掉标点逐字比对)。带标点的文本则 punctuated 写空串。
   用 start(序的头 8–12 个字)与 end(序的末 8–12 个字,含句末标点)标出它,start、end 在该 window 里都须唯一。几个候选页序文有出入的,在 variants 里如实列出(哪页作什么),不裁断。哪一页都没有像样的小序,pick 写 null、其余字段留空,在 doubts 里说明。
2. 译文:把小序译成平实的现代汉语,一句对一句直译,不加发挥;人名、地名、年号照录,必要时括注一两字。风格与 poemTranslation 一致。
3. 锚注 anchors:2–8 条,挂在序里读者会卡住的字词(人名、地名、年号干支、官名、乐律术语、典故)。term 必须是序原文(白文时为 punctuated)的精确子串(越短越好,一般 2–6 字),同一 term 不重复;note 不超过 40 字,讲清是什么即可。
4. 详注 xiangzhu:2–8 条,形如 {"k":"序原文精确子串","d":"一句话释义(1–40 字)","x":"展开说明(40–150 字):字词、史事、与正文的关联"}。外部事实(生卒、年代、地望、人物关系)只写你确知的;拿不准的不写,并记进 doubts。
5. 研读视角:只讲序与词「写了什么、怎么写」,不作人生感悟、不作鸡汤,不评高下。

结果写到当前目录的 result.json(合法 JSON,简体中文,中文标点一律全角,引号用「」『』):
{"no":${u.no},"pick":{"page":"候选页名","start":"…","end":"…"},"preface":"从 start 到 end 的序原文(核对用)","punctuated":"白文时的加标点本,否则空串","variants":"候选页间的出入,无则空串","translation":"…","anchors":[{"term":"…","note":"…"}],"xiangzhu":[{"k":"…","d":"…","x":"…"}],"doubts":["拿不准的地方,无则空数组"]}

通则:只读当前目录、只写 result.json;不联网;不改 input.json;不要提「材料」「候选页」「本App」之类指着工作说话的词(variants、doubts 两栏除外)。最后只说一句认定了哪一页、序多少字。`

const HALF = /[,;:?!()]/
function validate(u, r) {
  const inp = rj(inFile(u.no))
  if (!r || typeof r !== 'object') return { ok: false, why: '不是对象' }
  if (r.pick === null) return { ok: true, out: { no: u.no, pick: null, doubts: r.doubts || [] } }
  const p = r.pick
  if (!p || typeof p.page !== 'string') return { ok: false, why: '缺 pick' }
  const cand = inp.candidates.find((c) => c.page === p.page)
  if (!cand) return { ok: false, why: `pick.page「${p.page}」不在候选里` }
  const w = cand.window
  const count = (s) => (s ? w.split(s).length - 1 : 0)
  if (count(p.start) !== 1) return { ok: false, why: `start「${p.start}」在 window 里出现 ${count(p.start)} 次` }
  if (count(p.end) !== 1) return { ok: false, why: `end「${p.end}」在 window 里出现 ${count(p.end)} 次` }
  const si = w.indexOf(p.start), ei = w.indexOf(p.end) + p.end.length
  if (ei <= si) return { ok: false, why: 'end 在 start 之前' }
  const pre = w.slice(si, ei).replace(/\n/g, '')
  if (pre !== String(r.preface || '').replace(/\n/g, '')) return { ok: false, why: 'preface 与 start..end 切出的原文不一致' }
  if (si >= cand.poemAt || ei > cand.poemAt + 2) return { ok: false, why: '序必须在正文之前' }
  if (len(pre) < 8 || len(pre) > 700) return { ok: false, why: `序 ${len(pre)} 字,不像小序` }
  // 白文(无标点)取自扫描页:须交加标点本,去标点后与白文逐字相等(断句当编辑内容另存,见 README)
  const PUNCT = /[，。、；：！？「」『』《》〈〉（）·—…\s]/g
  let punctuated = ''
  if (!/[，。]/.test(pre)) {
    punctuated = String(r.punctuated || '')
    if (!/[，。]/.test(punctuated)) return { ok: false, why: '取的是无标点白文,却没交 punctuated' }
    if (punctuated.replace(PUNCT, '') !== pre.replace(PUNCT, '')) return { ok: false, why: 'punctuated 去掉标点后与白文不逐字相等' }
    if (HALF.test(punctuated)) return { ok: false, why: 'punctuated 有半角标点' }
  }
  const shown = punctuated || pre
  if (!r.translation || len(r.translation) < len(pre.replace(/[，。、；：！？「」]/g, '')) * 0.7) return { ok: false, why: '译文缺或过短' }
  const an = Array.isArray(r.anchors) ? r.anchors : [], xz = Array.isArray(r.xiangzhu) ? r.xiangzhu : []
  if (an.length < 1 || an.length > 10) return { ok: false, why: `锚注 ${an.length} 条` }
  for (const a of an) {
    if (!a.term || !shown.includes(a.term)) return { ok: false, why: `锚注 term「${a.term}」不是序原文子串` }
    if (!a.note || len(a.note) > 40) return { ok: false, why: `锚注「${a.term}」note 空或超 40 字` }
  }
  if (new Set(an.map((a) => a.term)).size !== an.length) return { ok: false, why: '锚注 term 重复' }
  for (const x of xz) {
    if (!x.k || !shown.includes(x.k)) return { ok: false, why: `详注 k「${x.k}」不是序原文子串` }
    if (!x.d || len(x.d) > 40) return { ok: false, why: `详注「${x.k}」d 空或超 40 字` }
    if (len(x.x) < 40 || len(x.x) > 150) return { ok: false, why: `详注「${x.k}」x ${len(x.x)} 字(要 40–150)` }
  }
  const prose = [r.translation, ...an.map((a) => a.note), ...xz.flatMap((x) => [x.d, x.x])].join('')
  if (HALF.test(prose)) return { ok: false, why: '译文 / 注里有半角标点' }
  if (/[“”‘’]/.test(prose)) return { ok: false, why: '有弯引号(应作「」『』)' }
  if (/材料|候选|本App|书桌/.test(prose)) return { ok: false, why: '指着工作说话' }
  return { ok: true, out: { no: u.no, title: inp.title, pick: { page: p.page, start: p.start, end: p.end }, preface: pre, punctuated, variants: r.variants || '', translation: r.translation, anchors: an, xiangzhu: xz, doubts: r.doubts || [] } }
}

function units() {
  if (!fs.existsSync(path.join(DIR, 'in'))) return []
  return targets().filter((c) => fs.existsSync(inFile(c.no)) && rj(inFile(c.no)).candidates.length).map((c) => ({ name: String(c.no), no: c.no }))
}

function report() {
  const lines = [`# 宋词三百首 · 补回小序(Codex 暂存,待人审)\n`, `人审过的再并真源:songci.config.mjs 加 prefaceExcerpts(顶替第 0 段)→ fetch-corpus songci → 译文 / 锚注 / 详注第 0 段换新 → 白话里「小序略」的说法改口 → check-data。\n`]
  let n = 0
  for (const c of targets()) {
    const f = path.join(DIR, 'out', `${c.no}.json`)
    if (!fs.existsSync(f)) { lines.push(`## ${c.no} ${c.title}\n\n(未出)\n`); continue }
    const o = rj(f); n++
    if (!o.pick) { lines.push(`## ${c.no} ${c.title}\n\n**没认出小序**:${(o.doubts || []).join(';')}\n`); continue }
    lines.push(`## ${c.no} ${c.title}\n\n- 取自:${o.pick.page}(起「${o.pick.start}」止「${o.pick.end}」)\n- 序:${o.preface}\n${o.punctuated ? `- 断句(编辑加,白文去标点逐字核过):${o.punctuated}\n` : ''}- 译:${o.translation}\n${o.variants ? `- 异文:${o.variants}\n` : ''}- 锚注:${o.anchors.map((a) => `「${a.term}」${a.note}`).join(';')}\n- 详注:${o.xiangzhu.map((x) => `「${x.k}」${x.d}——${x.x}`).join(' / ')}\n${o.doubts?.length ? `- 存疑:${o.doubts.join(';')}\n` : ''}`)
  }
  fs.writeFileSync(path.join(DIR, 'report.md'), lines.join('\n'))
  console.log(`report:${n} 首 → ${path.relative(ROOT, path.join(DIR, 'report.md'))}`)
}

const o = cliOpts()
if (o.cmd === 'prep') await prep()
else if (o.cmd === 'report') report()
else {
  const us = units()
  if (!us.length) { console.log('还没 prep(或全缺料)'); process.exit(o.dryRun ? 1 : 0) }
  const rc = await runUnits({
    job: JOB, units: us, instruction, conc: o.conc, dryRun: o.dryRun, limit: o.limit, validate,
    files: (u) => [[inFile(u.no), 'input.json']],
    chars: (u) => len(JSON.stringify(rj(inFile(u.no)))), outChars: () => 1200,
  })
  if (!o.dryRun) report()
  process.exit(rc)
}
