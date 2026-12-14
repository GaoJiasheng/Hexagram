// 《命理探原》1937 订正本:把逐页定稿拼成管线源(2026-12-14)。
//
//   输入  private/mingli/tanyuan/1937/final/p-NNN.txt(逐页照录,繁体,gitignore;扫描件同样不入库)
//   输出  scripts/sources/mingli/tanyuan-1937.txt     管线源(fetch-corpus 的 localFile)
//         scripts/sources/mingli/tanyuan-1937/sections.json  分章:每章 {line, title, pages};drop:篇题 / 卷题等整行(简体,dropParaRe 用)
//         scripts/sources/mingli/tanyuan-1937/doubts.json    转录存疑清单(去掉的 [?…] 记号,按页 + 上下文)
//
// 转录格式(见 final 各页):# 开头是注行;正文一段一行;圈点「。」、顿点「、」照印本,未加任何标点;双行小注在〔〕里;
// 存疑字后跟 [?说明];认不出作 □;表格行以「|」起、格间「 | 」;图写「# 图:…」。
// 这里做的事,逐条:
//   ① 去掉 # 注行与 [?…] 记号(记号另存 doubts.json);
//   ② 跨页接段:上页「下页续」/ 本页「接上页」且两边都是正文行 → 两行并成一段(NO_JOIN 是注行写明「另起」的几处);
//   ③ 〔〕小注改作全角圆括号(与殆知阁诸本、节本的小注写法一致);
//   ④ 表格拍平(与节本、穷通宝鉴同一做法:一行一段、格间一个半角空格;命式见 flattenTable);
//   ⑤ 不入正文的整行:卷题、撰人题、门类题、篇题(记进 sections.json 的 drop,由 config 的 dropParaRe 剔);
//      两幅只能靠转录者标签描述的图(p52 推年手掌图、p181 看日定时之图)不录(图题照留)。
// 不改字、不加标点:繁转简、字形归正与断句都在管线(fetch-corpus 的 t2s / bookForm / punctLayer)里做。
// 用法: node scripts/sources/mingli/tanyuan-1937/build-source.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { t2s } from '../../../lib/wikisource.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const FINAL = path.join(ROOT, 'private/mingli/tanyuan/1937/final')
const OUT_TXT = path.join(ROOT, 'scripts/sources/mingli/tanyuan-1937.txt')
const OUT_DIR = path.join(ROOT, 'scripts/sources/mingli/tanyuan-1937')
const PAGES = [...Array(22).keys()].map((i) => i + 2).concat([...Array(288).keys()].map((i) => i + 32))   // p2–23、p32–319(目录 p24–31、版权页 p320 不收)

// ───────────── 分章(照 toc.json;神煞二十条、星家十要十条各并一章,存稿按十干分组) ─────────────
// [章题(简体), 起页, 篇题行(照录繁体;null = 不另起篇题行、以 at 指定的正文行起), 选项]
//   note:'para'  篇题行带〔〕小注(撰人 / 出处 / 音读),小注留作本章首段;不设则整行是篇题(小注是篇题的一部分)
//   at           无篇题行时,本章从该页这一行起(润德堂存稿乙木以下,以首造「为某某推」行起)
const CH = [
  ['润德堂丛书序', 2, '潤德堂叢書序'],
  ['序一', 4, '序'], ['序二', 6, '序'], ['序三', 8, '序'],
  ['自序', 10, '自序'], ['增订命理探原序', 12, '增訂命理探原序'],
  ['题辞', 14, '題辭〔謹以奉到先後爲序〕', { note: 'para' }],
  ['凡例', 20, '凡例'],
  // 卷上 · 本原
  ['卷上 · 天干地支', 32, '天幹地枝'], ['卷上 · 干支阴阳', 33, '幹枝陰陽'], ['卷上 · 地支生肖', 34, '地枝生肖'],
  ['卷上 · 干支五行及四时方位', 36, '幹枝五行及四時方位'], ['卷上 · 六十花甲子纳音五行', 38, '六十花甲子納音五行'],
  ['卷上 · 五合五行', 42, '五合五行'], ['卷上 · 六合五行', 42, '六合五行'], ['卷上 · 三合五行', 44, '三合五行'],
  ['卷上 · 六冲', 44, '六衝'], ['卷上 · 六害', 45, '六害'], ['卷上 · 三刑', 45, '三刑'], ['卷上 · 十二月建', 47, '十二月建'],
  ['卷上 · 二十四节气', 48, '二十四節氣'],
  // 卷上 · 起例
  ['卷上 · 推年法', 51, '推年法'], ['卷上 · 推月法', 54, '推月法'], ['卷上 · 推日法', 56, '推日法'], ['卷上 · 推时法', 57, '推時法'],
  ['卷上 · 推大运法', 59, '推大運法'], ['卷上 · 五行相生', 63, '五行相生'], ['卷上 · 五行相克', 64, '五行相尅'],
  ['卷上 · 支藏人元五行', 64, '枝藏人元五行'], ['卷上 · 十干生克定名', 66, '十幹生尅定名'], ['卷上 · 推命宫法', 75, '推命宮法'],
  ['卷上 · 推小限法', 77, '推小限法'], ['卷上 · 推流年法', 79, '推流年法'], ['卷上 · 推胎元法', 80, '推胎元法'],
  ['卷上 · 推息法', 81, '推息法'], ['卷上 · 推变法', 81, '推變法'], ['卷上 · 推通法', 81, '推通法'], ['卷上 · 推小运法', 82, '推小運法'],
  // 卷上 · 强弱
  ['卷上 · 天干生旺死绝', 82, '天幹生旺死絕'], ['卷上 · 五行用事', 88, '五行用事'],
  ['卷上 · 四时休王', 89, '四時休王〔王去聲讀旺〕', { note: 'para' }], ['卷上 · 神煞', 91, '神煞'],
  // 卷上 · 宜忌
  ['卷上 · 论四柱总纲', 105, '論四柱總綱'], ['卷上 · 论天干宜忌', 106, '論天幹宜忌'], ['卷上 · 论干支异同', 110, '論幹枝異同'],
  ['卷上 · 论干支覆载', 111, '論幹枝覆載〔淸初相國海昌陳之遴素菴撰〕', { note: 'para' }],
  ['卷上 · 论五行生克制化宜忌', 111, '論五行生尅制化宜忌'],
  ['卷上 · 论四时之木宜忌', 112, '論四時之木宜忌'], ['卷上 · 论四时之火宜忌', 113, '論四時之火宜忌'],
  ['卷上 · 论四时之土宜忌', 114, '論四時之土宜忌'], ['卷上 · 论四时之金宜忌', 115, '論四時之金宜忌'],
  ['卷上 · 论四时之水宜忌', 115, '論四時之水宜忌'], ['卷上 · 子平五行说', 117, '子平五行說'],
  ['卷上 · 论五行四时九州分野宜忌', 120, '論五行四時九州分野宜忌'],
  ['卷上 · 论比肩宜忌（劫财败财同）', 122, '論比肩宜忌〔劫財敗財同〕'], ['卷上 · 论食神宜忌', 123, '論食神宜忌'],
  ['卷上 · 论伤官宜忌', 123, '論傷官宜忌'], ['卷上 · 论财星宜忌', 124, '論財星宜忌'], ['卷上 · 论正官宜忌', 126, '論正官宜忌'],
  ['卷上 · 论七杀宜忌', 127, '論七殺宜忌'], ['卷上 · 论印绶宜忌', 128, '論印綬宜忌'],
  // 卷上 · 用神
  ['卷上 · 论病药', 129, '論病藥'], ['卷上 · 论衰旺', 131, '論衰旺'], ['卷上 · 论命总法一', 131, '論命總法一'],
  ['卷上 · 论命总法二', 132, '論命總法二'], ['卷上 · 论用神法', 133, '論用神法'], ['卷上 · 论生年法', 134, '論生年法'],
  ['卷上 · 论月令法一', 134, '論月令法一'], ['卷上 · 论月令法二', 135, '論月令法二'], ['卷上 · 论日主法', 136, '論日主法'],
  ['卷上 · 论生时法一', 136, '論生時法一'], ['卷上 · 论生时法二', 137, '論生時法二'],
  ['卷上 · 论四吉神能破格', 137, '論四吉神能破格'], ['卷上 · 论四凶神能成格', 138, '論四凶神能成格'],
  ['卷上 · 论用神成败救应', 138, '論用神成敗救應'], ['卷上 · 论用神因成得败因败得成', 140, '論用神因成得敗因敗得成'],
  ['卷上 · 论用神配气候得失', 141, '論用神配氣候得失'], ['卷上 · 论用神格局高低', 142, '論用神格局高低'],
  ['卷上 · 论生克先后分吉凶', 143, '論生尅先後分吉凶'],
  // 卷下 · 化合冲刑
  ['卷下 · 论十干从化', 146, '論十幹從化'], ['卷下 · 论化气五行生克之名词书', 148, '論化氣五行生尅之名詞書'],
  ['卷下 · 论十干配合性情与十干合而不合', 152, '論十幹配合性情與十幹合而不合'],
  ['卷下 · 论刑冲会合解法', 153, '論刑衝會合解法'], ['卷下 · 论合冲刑穿宜忌', 154, '論合衝刑穿宜忌'],
  // 卷下 · 评断(第一篇篇题印本误作「陰大運吉凶一」,版心作「論大運吉凶一」)
  ['卷下 · 论大运吉凶一', 155, '陰大運吉凶一'], ['卷下 · 论大运吉凶二', 156, '論大運吉凶二'], ['卷下 · 论大运吉凶三', 157, '論大運吉凶三'],
  ['卷下 · 论行运喜忌', 158, '論行運喜忌'], ['卷下 · 论行运成格变格', 160, '論行運成格變格'],
  ['卷下 · 论支中喜忌逢运透清', 161, '論枝中喜忌逢運透淸'], ['卷下 · 论流年吉凶一', 161, '論流年吉凶一'],
  ['卷下 · 论流年吉凶二', 162, '論流年吉凶二'], ['卷下 · 论太岁', 163, '論太歲'], ['卷下 · 论月煞', 163, '論月煞'],
  ['卷下 · 论运岁（宫限附）', 164, '論運歲〔宮限附〕'], ['卷下 · 论小运', 167, '論小運'], ['卷下 · 论贞元', 167, '論貞元'],
  // 卷下 · 六亲 / 妇幼
  ['卷下 · 论六亲', 168, '論六親'], ['卷下 · 论宫分用神配六亲', 170, '論宮分用神配六親'], ['卷下 · 论妻子', 171, '論妻子'],
  ['卷下 · 论女命一', 173, '論女命一'], ['卷下 · 论女命二', 174, '論女命二'], ['卷下 · 论童造', 174, '論童造'],
  // 卷下 · 杂说
  ['卷下 · 论双生', 175, '論雙生'], ['卷下 · 论平常命', 175, '論平常命'], ['卷下 · 论富贵命', 176, '論富貴命'],
  ['卷下 · 论时刻及夜子时与子时正不同', 178, '論時刻及夜子時與子時正不同'],
  ['卷下 · 定寅时法', 180, '定寅時法'], ['卷下 · 定日出日没时法', 180, '定日出日沒時法'], ['卷下 · 定月出月入时法', 181, '定月出月入時法'],
  ['卷下 · 看日定时法', 181, '看日定時法'], ['卷下 · 看月定时法', 182, '看月定時法'], ['卷下 · 论男女合婚法', 182, '論男女合婚法'],
  ['卷下 · 古今地名异同歌诀', 185, '古今地名異同歌訣'], ['卷下 · 中气解', 185, '中氣解'], ['卷下 · 地支字形辨', 186, '地枝字形辨'],
  ['卷下 · 李虚中推命实兼论八字非不用时考', 186, '李虛中推命實兼論八字非不用時考'],
  ['卷下 · 羊刃辨', 187, '羊刃辨〔清匡良杞字三吾別號南山老人撰〕', { note: 'para' }],
  ['卷下 · 论流年神煞及月建吉凶', 188, '論流年神煞及月建吉凶'],
  // 卷下 · 先贤名论(凡例称二十四篇;目录漏列《明通赋》,正文有)
  ['卷下 · 子平源流考', 189, '子平源流考〔明萬育吾撰〕', { note: 'para' }],
  ['卷下 · 珞琭子三命指迷赋', 191, '珞琭子三命指迷賦〔據讀畫齋叢書本〕', { note: 'para' }],
  ['卷下 · 明通赋', 195, '明通賦〔唐東海徐居易子平撰〕', { note: 'para' }],
  ['卷下 · 元理赋', 198, '元理賦〔宋錢塘徐大升東齋撰〕', { note: 'para' }],
  ['卷下 · 气象篇', 199, '氣象篇〔明醉醒子撰〕', { note: 'para' }],
  ['卷下 · 五行生克赋', 200, '五行生尅賦〔星平會海〕', { note: 'para' }],
  ['卷下 · 六神篇', 201, '六神篇〔神峰通考〕', { note: 'para' }],
  ['卷下 · 碧渊赋', 202, '碧淵賦〔淵海子平〕', { note: 'para' }],
  ['卷下 · 玄机赋', 203, '玄機賦〔同上〕', { note: 'para' }],
  ['卷下 · 形象论', 204, '形象論〔京圖撰　明劉基註〕', { note: 'para' }],
  ['卷下 · 方局论', 205, '方局論〔同上〕', { note: 'para' }], ['卷下 · 八格论', 206, '八格論〔同上〕', { note: 'para' }],
  ['卷下 · 体用论', 207, '體用論〔同上〕', { note: 'para' }], ['卷下 · 清浊论', 208, '清濁論〔同上〕', { note: 'para' }],
  ['卷下 · 真假论', 209, '真假論〔同上〕', { note: 'para' }], ['卷下 · 寒暖燥湿论', 211, '寒暖燥濕論〔同上〕', { note: 'para' }],
  ['卷下 · 论盖头', 212, '論蓋頭〔明張楠神峰撰〕', { note: 'para' }],
  ['卷下 · 论阴阳生克', 212, '論陰陽生尅〔清乾隆己未進士山陰沈燡燔孝瞻撰〕', { note: 'para' }],
  ['卷下 · 论十干有得时不旺失时不弱', 213, '論十幹有得時不旺失時不弱〔同上〕', { note: 'para' }],
  ['卷下 · 论外格用舍', 214, '論外格用舍〔同上〕', { note: 'para' }],
  ['卷下 · 论时说拘泥格局', 215, '論時說拘泥格局〔同上〕', { note: 'para' }],
  ['卷下 · 论杂格', 215, '論雜格〔同上〕', { note: 'para' }],
  ['卷下 · 论纳音五行', 219, '論納音五行'], ['卷下 · 论星辰无关格局', 221, '論星辰無關格局'],
  // 卷下 · 润德堂存稿(四十五造按十干归篇,篇题照目录;门题与袁氏小引归甲木一篇)
  ['卷下 · 润德堂存稿 · 甲木四则', 223, '潤德堂存稿', { keepHead: false }],
  ['卷下 · 润德堂存稿 · 乙木六则', 229, null, { at: '爲傅先生推' }],
  ['卷下 · 润德堂存稿 · 丙火四则', 237, null, { at: '爲丁壽南先生推' }],
  ['卷下 · 润德堂存稿 · 丁火三则', 242, null, { at: '爲某先生推' }],
  ['卷下 · 润德堂存稿 · 戊土六则', 246, null, { at: '爲某君推' }],
  ['卷下 · 润德堂存稿 · 己土四则', 252, null, { at: '爲張先生推' }],
  ['卷下 · 润德堂存稿 · 庚金五则', 257, null, { at: '爲某先生推' }],
  ['卷下 · 润德堂存稿 · 辛金四则', 264, null, { at: '爲某先生推' }],
  ['卷下 · 润德堂存稿 · 壬水五则', 270, null, { at: '爲李先生推' }],
  ['卷下 · 润德堂存稿 · 癸水四则', 277, null, { at: '爲某先生推' }],
  ['卷下 · 润德堂存稿 · 贱造（附）', 281, '賤造〔附〕'],
  // 卷下 · 星家十要(小引 + 十条,十条小题留作正文段)、星命丛谭
  ['卷下 · 星家十要', 284, '星家十要'],
  ['卷下 · 星命丛谭 · 议论三十一则', 289, '星命叢譚'],
  ['卷下 · 星命丛谭 · 纪事二十四则', 303, '紀事'],
  ['跋一', 318, '跋'], ['跋二', 319, '跋'],
]
// 门类题、卷题、撰人题:整行不入正文(只认这些页上的这些行)
const GATE = new Set(['增訂命理探原卷上', '增訂命理探原卷下', '江都袁　阜樹珊纂述', '潤德堂叢書之二', '命理探原',
  '本原', '起例', '強弱', '宜忌', '用神', '化合衝刑', '評斷', '六親', '婦幼', '雜說', '先賢名論', '潤德堂存稿', '星命叢譚'])
// 跨页不接段:注行写明下页首行另起新段、或上页末行是篇题(篇题后由逐章切分处理,这里只列正文接正文却不该并的)
const NO_JOIN = new Set([16, 17, 77, 96, 180])
// 只能靠转录者标签(「巳旁:」「午上引線:」「斜角落」)描述的图:不录入正文
const DROP_FIG_TABLE = new Set([52, 181])

const HEADS = new Set([...CH.map((c) => c[2]).filter(Boolean), ...GATE])
const pad = (n) => String(n).padStart(3, '0')
const doubts = []
const lines = []   // { text, page, table?: cells[] }

function stripDoubts(s, page) {
  return s.replace(/\[\?([^\]]*)\]/g, (m, note, off) => {
    doubts.push({ page, before: s.slice(Math.max(0, off - 12), off).replace(/\[\?[^\]]*\]/g, ''), note })
    return ''
  })
}

// ───────────── ① 逐页读入、② 跨页接段 ─────────────
let prevXu = false
for (const p of PAGES) {
  const raw = fs.readFileSync(path.join(FINAL, `p-${pad(p)}.txt`), 'utf8').split('\n')
  const hash = raw.filter((l) => l.startsWith('#'))
  const jie = hash.some((l) => /接上[頁页]/.test(l) && !/不接上[頁页]/.test(l))
  const xu = hash.some((l) => /下[頁页][續续]/.test(l))
  let afterFig = false
  let first = true
  for (const l of raw) {
    if (l.startsWith('#')) { if (/^#\s*[圖图][:：]/.test(l)) afterFig = true; continue }
    if (!l.trim()) continue
    const text = stripDoubts(l, p)
    const isTable = text.startsWith('|')
    if (isTable && afterFig && DROP_FIG_TABLE.has(p)) { first = false; continue }
    if (!isTable) afterFig = false
    const prev = lines[lines.length - 1]
    if (first && prev && (prevXu || jie) && !NO_JOIN.has(p) && !isTable && !prev.table && !HEADS.has(prev.text) && !HEADS.has(text.trim())) {
      prev.text += text.trim()
      prev.pages.push(p)
    } else {
      lines.push(isTable ? { text, page: p, pages: [p], table: text.replace(/^\|/, '').split('|').map((c) => c.trim()) } : { text: text.trim(), page: p, pages: [p] })
    }
    first = false
  }
  prevXu = xu
}

// ───────────── ⑤ 认篇题(先认,再拍表 —— 篇题不参与接段) ─────────────
// 接段时篇题行可能已被并进上一段:篇题都是短行,且它们所在页的上一页末行几乎都另起——仍逐章核一遍
const chStart = []
let cursor = 0
for (const [title, page, head, opt = {}] of CH) {
  let i = lines.findIndex((l, k) => k >= cursor && l.page >= page && (head
    ? (l.text === head || (opt.note === 'para' && l.text === head))
    : l.text === opt.at))
  if (i < 0) throw new Error(`找不到篇题「${head ?? opt.at}」(p${page} 起)`)
  if (Math.abs(lines[i].page - page) > 1) throw new Error(`篇题「${head ?? opt.at}」落在 p${lines[i].page},应在 p${page}`)
  chStart.push({ i, title, head, opt })
  cursor = i + 1
}
const headIdx = new Set(chStart.filter((c) => c.head).map((c) => c.i))
lines.forEach((l, k) => { if (headIdx.has(k)) l.head = true })

// ───────────── ④ 拍表 ─────────────
const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥'
const isGZ = (s) => s.length === 2 && GAN.includes(s[0]) && ZHI.includes(s[1])
const isAgeGZ = (s) => /^\S{1,3}\s+\S{2}$/.test(s) && isGZ(s.split(/\s+/)[1])
const isAge = (s) => /^[初一二三四五六七八九十廿卅歲]{1,3}$/.test(s)
const note = (s) => s.replace(/〔/g, '（').replace(/〕/g, '）')
const cellText = (c) => note(c.replace(/^\((.)(.+)\)$/, '$1〔$2〕').replace(/[()]/g, (x) => (x === '(' ? '（' : '）')))   // 化气表「(甲戊作)」:甲大字、戊作小字
const ageGZ = (c) => c.replace(/\s+/g, '')
function flattenTable(rows) {
  const n = rows.length
  // 润德堂存稿命式:每行 干支 | 安命一字 | 运 | 运
  if (rows.every((r) => r.length === 4 && isGZ(r[0]) && [...r[1]].length === 1 && isAgeGZ(r[2]) && isAgeGZ(r[3]))) {
    return [rows.map((r) => r[0]).join(' '), rows.map((r) => r[1]).join(''), rows.flatMap((r) => [ageGZ(r[2]), ageGZ(r[3])]).join(' ')]
  }
  // 起例 / 起运列式:每行 干支(或〔丙午作丁未〕) | 运 | 运
  if (rows.every((r) => r.length >= 2 && (isGZ(r[0]) || /^〔.+〕$/.test(r[0])) && r.slice(1).every(isAgeGZ))) {
    return [rows.map((r) => note(r[0])).join(' '), rows.flatMap((r) => r.slice(1).map(ageGZ)).join(' ')]
  }
  // 起例命式:每行 天干十神 | 干支 | 支藏十神 | 岁 | 岁 | 运 | 运
  if (rows.every((r) => r.length === 7 && isGZ(r[1]) && isAge(r[3]) && isAge(r[4]) && isGZ(r[5]) && isGZ(r[6]))) {
    return [...rows.map((r) => r.slice(0, 3).filter(Boolean).join(' ')), rows.flatMap((r) => [r[3] + r[5], r[4] + r[6]]).join(' ')]
  }
  // 化气命式:每行 化十神 | 干支 | 支藏化十神 | 运 | 运
  if (rows.every((r) => r.length === 5 && isGZ(r[1]) && isAgeGZ(r[3]) && isAgeGZ(r[4]))) {
    return [...rows.map((r) => r.slice(0, 3).filter(Boolean).join(' ')), rows.flatMap((r) => [ageGZ(r[3]), ageGZ(r[4])]).join(' ')]
  }
  return rows.map((r) => r.filter(Boolean).map(cellText).join(' '))
}
const flat = []   // { text, page, pages, head? }
for (let k = 0; k < lines.length; k++) {
  const l = lines[k]
  if (!l.table) { flat.push({ ...l, text: note(l.text), src: k }); continue }
  const block = [l]
  const k0 = k
  while (lines[k + 1]?.table) block.push(lines[++k])
  for (const t of flattenTable(block.map((b) => b.table))) flat.push({ text: t, page: block[0].page, pages: [...new Set(block.flatMap((b) => b.pages))], src: k0 })
}

// ───────────── 出管线源 + 分章 ─────────────
const srcToFlat = new Map()
flat.forEach((f, j) => { if (!srcToFlat.has(f.src)) srcToFlat.set(f.src, j) })
const out = []
const sections = []
const drop = new Set()
let ci = 0
for (let j = 0; j < flat.length; j++) {
  const f = flat[j]
  while (ci < chStart.length && srcToFlat.get(chStart[ci].i) === j) {
    const c = chStart[ci]
    sections.push({ line: out.length + 1, title: c.title, page: f.page })
    if (c.head) {
      // 篇题行带小注:篇题入 drop,小注留作首段
      const m = c.opt.note === 'para' ? c.head.match(/^(.+?)〔(.+)〕$/) : null
      if (m) {
        out.push(m[1]); drop.add(t2s(m[1]))
        out.push(note(`〔${m[2]}〕`))
        f.done = true
      } else {
        out.push(note(f.text)); drop.add(t2s(note(f.text))); f.done = true
      }
    }
    ci++
  }
  if (f.done) continue
  if (GATE.has(f.text)) { out.push(f.text); drop.add(t2s(f.text)); continue }
  out.push(f.text)
}
if (ci !== chStart.length) throw new Error(`只认出 ${ci}/${chStart.length} 章`)
// 每章页范围
for (let s = 0; s < sections.length; s++) {
  const next = sections[s + 1]
  sections[s].pageTo = next ? (next.page) : 319
}
// drop 里的串不许同时是某段正文(否则 dropParaRe 会误剔正文)
const dropArr = [...drop]
const headLines = new Set(sections.map((s) => s.line))
out.forEach((t, k) => {
  if (!drop.has(t2s(t))) return
  // 合法位置:章首行、GATE 行
  if (!headLines.has(k + 1) && !GATE.has(t)) throw new Error(`第 ${k + 1} 行「${t}」与篇题同文,dropParaRe 会误剔`)
})

fs.writeFileSync(OUT_TXT, out.join('\n') + '\n')
fs.writeFileSync(path.join(OUT_DIR, 'sections.json'), JSON.stringify({ note: 'build-source.mjs 生成,勿手改', drop: dropArr, sections: sections.map(({ line, title, page, pageTo }) => ({ line, title, pages: [page, pageTo] })) }, null, 1) + '\n')
fs.writeFileSync(path.join(OUT_DIR, 'doubts.json'), JSON.stringify(doubts, null, 1) + '\n')
console.log(`${out.length} 行 · ${sections.length} 章 · drop ${dropArr.length} 种 · 存疑 ${doubts.length} 处`)
