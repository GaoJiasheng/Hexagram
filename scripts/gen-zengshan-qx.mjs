// 《增删卜易》改底本:从劝学网评译本(qt_mingxiang/zengshanpy01–141.html)抽出原书文字,
// 写成 scripts/sources/mingli/zengshan-qx.json,由 fetch-corpus 的 chapterWitness 选项按章替换维基录文。
// 为什么换、怎么剔今人文字,见 scripts/sources/mingli/SOURCES.md「《增删卜易》改以劝学网本为底本」。
//
//   node scripts/gen-zengshan-qx.mjs [--html=scripts/.cache/quanxue/zengshan] [--wiki=<未替换前的 zengshan.json>] [--report=<path>]
//
// --wiki:维基录文本身(不套用本文件)的生成物,用来①保留维基独有的三章 ②给劝学网只有图片的卦例找回装卦表。
//   取法:`NO_CHAPTER_WITNESS=1 node scripts/fetch-corpus.mjs mingli` 后复制 src/data/mingli/classics/zengshan.json
//   (再正常重跑一遍 fetch-corpus 即复原)。
// 劝学网页面里有今人「乾按 / 居士按 / 蓝按」、校勘括注与白话议论(版权期内、非原书),**一律不收**;
// html 只放在 scripts/.cache(gitignore),入库的只有剔除后的原书文字。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildHexagramIndex } from './lib/hexagram-table.mjs'
import { getNajia } from '../src/features/yijing/engine/najia.js'
import { getPalace } from '../src/features/yijing/engine/bagong.js'
import { zhiWuxing, shengOf, keOf } from '../src/features/shared/ganzhi/index.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d
const HTML = path.resolve(ROOT, arg('html', 'scripts/.cache/quanxue/zengshan'))
const WIKI = arg('wiki', '')
const OUT = path.join(ROOT, 'scripts/sources/mingli/zengshan-qx.json')
const REPORT = arg('report', '')
if (!WIKI) { console.error('须给 --wiki=<未替换前的 zengshan.json>'); process.exit(1) }
const wiki = JSON.parse(fs.readFileSync(WIKI, 'utf8')).chapters

// ---------- html → 条目 ----------
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&')
function readPage(i) {
  const f = path.join(HTML, `zengshanpy${String(i).padStart(2, '0')}.html`)
  let s = fs.readFileSync(f, 'utf8').replace(/^﻿/, '').replace(/\r/g, '')
  s = s.slice(s.indexOf("<div id='page_global'>"))
  const title = decode(/<h1>([\s\S]*?)<\/h1>/.exec(s)[1].replace(/<[^>]+>/g, '')).trim()
  s = s.slice(s.indexOf('</h1>') + 5)
  const items = []
  for (const m of s.matchAll(/<(p|pre|table|h2|h3)\b([^>]*)>([\s\S]*?)<\/\1>|<img\b[^>]*src="([^"]*)"/g)) {
    if (m[4]) { items.push({ tag: 'img', src: m[4] }); continue }
    const [, tag, attr, inner] = m
    const cls = /class="([^"]*)"/.exec(attr)?.[1] || ''
    if (tag === 'table') {
      const rows = [...inner.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)(?=<t[hd]|<\/tr>|$)/g)]
        .map((c) => decode(c[1].replace(/<[^>]+>/g, '')).trim()).filter(Boolean))
      items.push({ tag, cls, rows, hasImg: /<img/.test(inner) })
      continue
    }
    const text = decode(inner.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
    const lines = text.split('\n').map((l) => l.replace(/^[ \t]+|[ \t]+$/g, '')).filter((l) => l.replace(/[\s　]/g, ''))
    if (lines.length) items.push({ tag, cls, lines })
  }
  return { title, items }
}

// ---------- 今人文字的判别 ----------
const MODERN_HEAD = /^[[［](乾按|居士按|蓝按|注|提要)[\]］]|^居士感悟/
// 句中今人括注:旬空补注(两种写法)、校勘说明(「原为」「某某版为」「注:」「疑为」「居士注」)、地名注「（四川）」、「五鼓（更）」
const MODERN_PAREN = [
  [/[（(]\s*旬空[：:][^）)]*[）)]/g, '旬空补注'],
  [/[（(][子丑寅卯辰巳午未申酉戌亥]{2}空[）)]/g, '旬空补注'],
  [/（(?:同盟校对版|虎易)[^）]*）/g, '校勘说明'],
  [/（注[：:][^）]*）/g, '今人注'],
  [/（疑为[^）]*）/g, '校勘说明'],
  [/（居士注[：:][^）]*）/g, '今人注'],
  [/（四川）/g, '地名注'],
  [/（更）/g, '字注'],
  [/（卯月\s*戊辰日）/g, '补注日辰'],
]
// 「原为」:评译本改了底本、括注原文。凡改动无内证者还原底本(与维基本同),有内证者从改并记下(见 SOURCES.md)。
const QX_FIXES = [
  { file: 12, from: '得“复之雷”', to: '得“复之震”', reason: '「雷」非卦名;断语「丑土化午火」正是复四爻独动成震,维基本亦作「复之震」' },
  { file: 37, from: '卯月 丙申日', to: '卯月 丙寅日', reason: '评译本改日辰并注「原为丙寅日」,无内证;维基本亦作丙寅日,还原底本' },
  { file: 37, from: '（原为“丙寅日）', to: '', reason: '校勘说明' },
  { file: 48, from: '（原为“归妹之复”）', to: '', reason: '评译本改「归妹之复」为「归妹之震」,从改:断语只言卯木一爻动化退神(寅),归妹变震恰是二爻独动;维基本作「归妹变复」' },
  { file: 48, from: '又贪生忘克（原为“绝于申日”）', to: '又绝于申日', reason: '评译本把断语「绝于申日」改写成「贪生忘克」,是改理不是校字,还原底本(维基本作「化退神绝于申日」)' },
]
const LABEL = /^例[一二三四五六七八九十]+：[^：]{1,8}：/   // 评译本加的「例一：用神无根：」小标签

const PUNCT = { ',': '，', '?': '？', '!': '！', ';': '；', ':': '：', '(': '（', ')': '）' }
function cleanProse(s, stat) {
  let t = s
  for (const [re, why] of MODERN_PAREN) t = t.replace(re, () => { stat[why] = (stat[why] || 0) + 1; return '' })
  t = t.replace(LABEL, () => { stat['例N小标签'] = (stat['例N小标签'] || 0) + 1; return '' })
  t = t.replace(/[①②③④⑤⑥⑦⑧⑨]/g, () => { stat['圈码'] = (stat['圈码'] || 0) + 1; return '' })
  t = t.replace(/\d+\.+/g, () => { stat['阿拉伯编号'] = (stat['阿拉伯编号'] || 0) + 1; return '' })
  t = t.replace(/^\d+、/, () => { stat['阿拉伯编号'] = (stat['阿拉伯编号'] || 0) + 1; return '' })
  // 评译本给卦例题头加的版式冒号:「如：」「又：如：干支：」「曾于：午月」「又有：寅月」
  t = t.replace(/干支[：:]/g, () => { stat['题头版式'] = (stat['题头版式'] || 0) + 1; return '' })
  t = t.replace(/^又[：:]如[：:]/, '又如').replace(/^(又如|如|假如|假令)[：:]/, '$1')
  t = t.replace(/([于有])[：:](?=[\s\u3000]*[子丑寅卯辰巳午未申酉戌亥][年月])/g, (_, c) => { stat['题头版式'] = (stat['题头版式'] || 0) + 1; return c })
  t = t.replace(/━━━/g, '⚊').replace(/━[\s　]━/g, '⚋').replace(/〇/g, '○').replace(/[╳×]/g, 'ㄨ')
  t = t.replace(/[\s　]+/g, '')
  t = t.replace(/[,?!;:()]/g, (c) => { stat['半角标点'] = (stat['半角标点'] || 0) + 1; return PUNCT[c] })
  t = t.replace(/．/g, '。')
  return t
}

// ---------- 卦名 ----------
const HEX = buildHexagramIndex()
const byBin = new Map(HEX.map((h) => [h.binary, h]))
const NAMES = HEX.flatMap((h) => [[h.fullName, h], [h.name, h]]).concat([['遯', HEX.find((h) => h.name === '遁')], ['天山遯', HEX.find((h) => h.name === '遁')]])
  .sort((a, b) => b[0].length - a[0].length)
function hexOfName(s) {
  const x = s.replace(/卦$/, '')
  for (const [n, h] of NAMES) if (x === n || x.endsWith(n)) return h
  return null
}
// 卦例题头里的卦名:“X之Y” / “X” / “X”变出“Y” / X变Y
function headerHexes(t) {
  const q = [...t.matchAll(/[“"]([^”"]+)[”"]/g)].map((m) => m[1])
  let names = []
  if (q.length === 1) names = q[0].split(/之|变/)
  else if (q.length >= 2) names = q.slice(0, 2)
  else {
    const m = /得([^，。？：“”]+?)卦?(?:[，。？：]|$)/.exec(t) || /如[：:]?([^，。：“”]+变[^，。：“”]+)$/.exec(t)
    if (m) names = m[1].split(/之|变/)
  }
  const hs = names.map(hexOfName)
  return hs.every(Boolean) && hs.length ? hs : null
}
// 卦例题头:带「得」且能读出卦名的短段(「如申月戊午日，自占病，得“遁之姤”」「同日，子占父病，得“泽天夬”」「命再占之，又得“艮之升”」)
// 另认「如：乾变坤」「如无妄变大壮」一类举例句(反伏章的示意卦)
const isHeader = (t) => t.length <= 90 && (/得/.test(t) || /如[：:]?[^，。]+变[^，。]+$/.test(t)) && !!headerHexes(t)

// ---------- 装卦表:劝学网 <pre> → 维基录文的一段式写法 ----------
// 维基录文(本站原来的样子):自上爻至初爻六行,行内「六亲 + 地支 + 五行 + 爻画 + 世/应」,动爻阳作 ○、阴作 ㄨ;
// 有变卦则本卦一侧以全角空格补足 7 字、接变爻「六亲 + 地支 + 五行 + 爻画」;六行以半角空格相连。
// 劝学网的表另有纳甲天干、六神、宫名与伏神栏,那是排盘软件式的今人增补(维基录文三百余卦只一处标伏神),一律不取。
const TOKEN = /(父母|兄弟|子孙|妻财|官鬼)([甲乙丙丁戊己庚辛壬癸])?([子丑寅卯辰巳午未申酉戌亥])([金木水火土])[ 　]*(━━━|━[ 　]━|▅▅▅▅▅|▅▅[ 　]▅▅)?/g
function convertTable(lines) {
  const rows = lines.filter((l) => /━|▅/.test(l))
  if (rows.length !== 6) return { error: `爻行 ${rows.length} 行` }
  const out = []
  let anyChange = false
  const parsed = rows.map((l) => {
    const toks = [...l.matchAll(TOKEN)].filter((m) => m[5])
    const rest = (m) => l.slice(m.index + m[0].length)
    return toks.map((m, k) => {
      const tail = rest(m).split(TOKEN)[0] || ''
      const yang = /━━━|▅▅▅▅▅/.test(m[5])
      const sy = /^[ 　]*(世|应)/.exec(tail)?.[1] || ''
      const mv = /([○〇×╳])\s*→/.exec(tail)?.[1] || ''
      return { name: m[1] + m[3] + m[4], yang, sy, moving: k === 0 && !!mv, mvMark: mv }
    })
  })
  for (const toks of parsed) if (toks.length < 1 || toks.length > 2) return { error: `一行 ${toks.length} 爻` }
  anyChange = parsed.some((t) => t.length === 2)
  if (anyChange && !parsed.every((t) => t.length === 2)) return { error: '变卦行数不齐' }
  for (const [b, c] of parsed) {
    if (b.moving && ((b.mvMark === '○' || b.mvMark === '〇') !== b.yang)) return { error: '动爻记号与阴阳不符' }
    if (c && (b.moving !== (b.yang !== c.yang))) return { error: '动爻与变爻阴阳不符' }
    const mark = b.moving ? (b.yang ? '○' : 'ㄨ') : (b.yang ? '⚊' : '⚋')
    let s = b.name + mark + b.sy
    if (c) s = s.padEnd(7, '　') + c.name + (c.yang ? '⚊' : '⚋')
    out.push(s)
  }
  const bin = (k) => parsed.map((t) => (t[k] ? (t[k].yang ? '1' : '0') : null)).reverse().join('')
  return { text: out.join(' '), ben: byBin.get(bin(0)), bian: anyChange ? byBin.get(bin(1)) : null }
}
// 维基段的卦象(核对用)
function wikiDiagramHexes(t) {
  const rows = t.split(' ')
  if (rows.length !== 6) return null
  const ben = [], bian = []
  for (const r of rows) {
    const marks = [...r].filter((c) => '⚊⚋○ㄨ'.includes(c))
    ben.push('⚊○'.includes(marks[0]) ? '1' : '0')
    if (marks[1]) bian.push(marks[1] === '⚊' ? '1' : '0')
  }
  return { ben: byBin.get(ben.reverse().join('')), bian: bian.length === 6 ? byBin.get(bian.reverse().join('')) : null }
}
const isDiagram = (t) => /[⚊⚋○ㄨ]/.test(t) && !/[，。；：！？]/.test(t)
// 按本卦 / 变卦以京房八宫纳甲排出同一写法的装卦表(src/features/yijing/engine 的 getNajia / getPalace,已有单测)。
// 变爻六亲按本卦宫五行取(书中《动变章》:「六亲须照前卦而安」)。用途:①核对上面两种转写与排法逐字一致
// ②劝学网只给图片、维基本又无此例的卦例,据题头卦名排出(这类段在 SOURCES.md 单列)。
function liuqin(el, gongEl) {
  if (el === gongEl) return '兄弟'
  if (shengOf(el) === gongEl) return '父母'
  if (shengOf(gongEl) === el) return '子孙'
  if (keOf(el) === gongEl) return '官鬼'
  return '妻财'
}
function renderDiagram(ben, bian) {
  const nj = getNajia(ben.binary), pal = getPalace(ben.binary), bj = bian && getNajia(bian.binary)
  const out = []
  for (let pos = 6; pos >= 1; pos--) {
    const y = nj[pos - 1], yang = ben.binary[pos - 1] === '1'
    const moving = !!bian && bian.binary[pos - 1] !== ben.binary[pos - 1]
    let s = y.liuqin + y.zhi + y.element + (moving ? (yang ? '○' : 'ㄨ') : (yang ? '⚊' : '⚋')) + (pos === pal.shi ? '世' : pos === pal.ying ? '应' : '')
    if (bian) { const b = bj[pos - 1]; s = s.padEnd(7, '\u3000') + liuqin(zhiWuxing(b.zhi), pal.element) + b.zhi + zhiWuxing(b.zhi) + (bian.binary[pos - 1] === '1' ? '⚊' : '⚋') }
    out.push(s)
  }
  return out.join(' ')
}

// ---------- 章对应(劝学网页 → 维基章题)----------
const coreW = (t) => t.replace(/[《》]/g, '').replace(/(章)?(又)?第.*$/, '').replace(/章?一百.*$/, '').replace(/[、，,（）()\s]/g, '')
const coreQ = (t) => t.replace(/^《增删卜易》(\d+章、)?/, '').replace(/[（(].*?[）)]/g, '').replace(/章$/, '').replace(/[、，,\s]/g, '')
const WIKI_OF = { 58: '增禀章第五十一', 59: '考道才章第五十二', 61: '延试章第五十四', 62: '乡试章第五十五', 63: '升选候补章又第五十五', 99: '问产妇安否章第八十八', 129: '墓葬章第一百十八', 101: '婴章否泰章第九十', 97: '取离妇跳娼妇章第八十六' }
const NO_WIKI = new Set([22, 25, 71, 96])   // 三合章、六害章、防参劾章、配仆章:维基本无此章(三合、防参劾的文字维基并在六合章、面圣章里)
function wikiChapterFor(file, qtitle) {
  if (WIKI_OF[file]) return wiki.find((c) => c.title === WIKI_OF[file])
  if (NO_WIKI.has(file)) return null
  const q = coreQ(qtitle)
  const hit = wiki.filter((c) => coreW(c.title) === q)
  return hit.length === 1 ? hit[0] : null
}

// ---------- 主流程 ----------
const stat = {}
const report = { chapters: [], droppedImages: [], tableErrors: [], hexMismatch: [], fromWiki: [], rendered: [], renderCheck: { qx: [0, 0], wiki: [0, 0], qxDiff: [], wikiDiff: [] } }
const usedWikiDiagrams = new Set()
const wikiDiagramList = []
wiki.forEach((c) => c.paragraphs.forEach((p, i) => {
  if (isDiagram(p.original) && p.original.split(' ').length === 6) wikiDiagramList.push({ ch: c.title, at: i, text: p.original, hx: wikiDiagramHexes(p.original), head: c.paragraphs[i - 1]?.original || '' })
}))
for (const d of wikiDiagramList) {
  if (!d.hx?.ben) continue
  const ok = renderDiagram(d.hx.ben, d.hx.bian) === d.text
  report.renderCheck.wiki[ok ? 0 : 1]++
  if (!ok) report.renderCheck.wikiDiff.push({ at: `${d.ch}:${d.at}`, wiki: d.text, render: renderDiagram(d.hx.ben, d.hx.bian) })
}
const dateKey = (t) => (/([子丑寅卯辰巳午未申酉戌亥]月)[，、\s　]*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]日)/.exec(t.replace(/[\s　]/g, '')) || []).slice(1).join('')

const chapters = []
const keepWiki = (title, newTitle) => {
  const c = wiki.find((x) => x.title === title)
  if (!c) throw new Error(`维基无此章:${title}`)
  chapters.push({ title: newTitle, wiki: title })
  report.chapters.push({ title: newTitle, from: `维基「${title}」`, paras: c.paragraphs.length })
}

for (let file = 1; file <= 141; file++) {
  if (file === 2) { keepWiki('八卦章第一', '八卦章'); keepWiki('卦象图第二', '卦象图'); continue }
  if (file === 3) continue   // 《占卦法章》:评译者自撰的摇钱起卦说明(「以乾隆通宝铜钱为佳」),非原书
  const { title: rawTitle, items } = readPage(file)
  const title = file === 1 ? '序' : rawTitle.replace(/^《增删卜易》\d+章、/, '').replace(/[<>\s]/g, '').replace(/\(([^)]*)\)/g, '（$1）')
  const wc = wikiChapterFor(file, rawTitle)
  const paras = []
  let lastHeader = ''
  let cursor = 0   // 本章维基装卦表的顺序指针
  const wikiInChapter = wc ? wikiDiagramList.filter((d) => d.ch === wc.title) : []
  const pushDiagramFromWiki = (header) => {
    const want = headerHexes(header)
    const dk = dateKey(header)
    const ok = (d) => !usedWikiDiagrams.has(d) && want && d.hx?.ben === want[0] && (want.length < 2 || d.hx?.bian === want[1])
    let d = wikiInChapter.slice(cursor).find(ok)
    if (!d && dk) d = wikiDiagramList.find((x) => ok(x) && dateKey(x.head) === dk)
    if (!d) {
      if (want) {
        const r = renderDiagram(want[0], want[1] || null)
        paras.push(r)
        report.rendered.push({ file, title, header, text: r })
      } else report.droppedImages.push({ file, title, header })
      return
    }
    usedWikiDiagrams.add(d)
    cursor = Math.max(cursor, wikiInChapter.indexOf(d) + 1)
    paras.push({ wikiPara: { ch: d.ch, at: d.at, head: d.text.slice(0, 6) } })
    report.fromWiki.push({ file, title, header, wiki: `${d.ch}:${d.at}` })
  }
  let modernTail = false
  for (const it of items) {
    if (modernTail) break
    if (it.tag === 'img') {
      if (file === 4 || file === 8) continue   // 八宫章、动变章的卦画插图(八宫全图另见下;动变示意图无文字可录)
      pushDiagramFromWiki(lastHeader)
      continue
    }
    if (it.tag === 'table') {
      if (file === 20) { for (const r of it.rows) paras.push(r.join(' ')); continue }   // 六神配日表
      continue   // 八宫章 64 卦全图(维基本亦未转写,不收)、动变章示意图(图片)
    }
    if (it.cls.startsWith('clr')) continue
    const first = it.lines[0]
    if (MODERN_HEAD.test(first)) { if (file === 1) modernTail = true; continue }
    if (/^（(注|断语有)[^）]*）$/.test(it.lines.join(''))) { stat['独立今人注'] = (stat['独立今人注'] || 0) + 1; continue }
    if (file === 4 && it.tag === 'h2' && /宫八卦$/.test(first)) continue
    // 行分组:装卦表行(含宫名行、━ 行)与正文行
    let buf = [], tab = []
    const flushProse = () => {
      if (!buf.length) return
      let raw = buf.join('')
      for (const fx of QX_FIXES) if (fx.file === file && raw.includes(fx.from)) { raw = raw.replace(fx.from, fx.to); fx.hit = (fx.hit || 0) + 1 }
      const t = cleanProse(raw, stat)
      if (t) { paras.push(t); if (isHeader(t)) lastHeader = t }
      buf = []
    }
    const flushTab = () => {
      if (!tab.length) return
      const r = convertTable(tab)
      if (r.error) report.tableErrors.push({ file, title, header: lastHeader, error: r.error, lines: tab })
      else {
        paras.push(r.text)
        if (r.ben) { const ok = renderDiagram(r.ben, r.bian) === r.text; report.renderCheck.qx[ok ? 0 : 1]++; if (!ok) report.renderCheck.qxDiff.push({ file, header: lastHeader, qx: r.text, render: renderDiagram(r.ben, r.bian) }) }
        const want = headerHexes(lastHeader)
        if (!want || want[0] !== r.ben || (want[1] && want[1] !== r.bian)) report.hexMismatch.push({ file, title, header: lastHeader, got: [r.ben?.name, r.bian?.name] })
      }
      tab = []
    }
    for (const l of it.lines) {
      const isTab = (/━|▅/.test(l) && !/[，。；]/.test(l)) || (/^\S{1,2}宫：/.test(l.trim()) && !/[，。]/.test(l)) || /^(青龙|朱雀|勾陈|螣蛇|白虎|玄武)$/.test(l.trim())
      if (isTab) { flushProse(); tab.push(l) } else { flushTab(); buf.push(l) }
    }
    flushProse(); flushTab()
  }
  chapters.push({ title, qx: `zengshanpy${String(file).padStart(2, '0')}`, paragraphs: paras })
  report.chapters.push({ title, from: `劝学网 ${rawTitle}`, wiki: wc?.title || null, paras: paras.length })
  if (file === 41) keepWiki('增删《黄金策千金赋》第三十四', '增删《黄金策千金赋》')   // 劝学网本无此篇
}
for (const fx of QX_FIXES) if (fx.hit !== 1) console.error(`QX_FIXES 未恰中一处:${fx.from}(${fx.hit || 0})`)

const doc = {
  _说明: '《增删卜易》底本文字(fetch-corpus chapterWitness 读)。由 scripts/gen-zengshan-qx.mjs 从劝学网评译本 html 机械抽出、剔今人文字;'
    + '{wiki} 条整章沿用维基录文,{wikiPara} 段取维基录文的装卦表(劝学网该处只有图片)。不要手改,改生成脚本后重跑。依据见 SOURCES.md。',
  source: '劝学网 quanxue.cn qt_mingxiang/zengshanpy01.html–zengshanpy141.html(2026-12-11 取;141 页 sha256 合并摘要 32750d65…)',
  rules: { 剔除: stat, QX_FIXES: QX_FIXES.map(({ file, from, to, reason }) => ({ file, from, to, reason })) },
  chapters,
}
fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n')
console.log(`写出 ${path.relative(ROOT, OUT)}:${chapters.length} 章`)
console.log('剔除统计', stat)
console.log(`排法核对:劝学网转写 ${report.renderCheck.qx.join(' 同 / 异 ')},维基录文 ${report.renderCheck.wiki.join(' 同 / 异 ')};据题头排出 ${report.rendered.length} 处`)
console.log(`装卦表:劝学网文字表转写 ${chapters.flatMap((c) => c.paragraphs || []).filter((p) => typeof p === 'string' && isDiagram(p)).length} 处,取维基 ${report.fromWiki.length} 处,图片无从对应 ${report.droppedImages.length} 处,表格解析失败 ${report.tableErrors.length} 处,题头卦名不符 ${report.hexMismatch.length} 处`)
if (REPORT) fs.writeFileSync(REPORT, JSON.stringify(report, null, 1))
