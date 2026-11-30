// 观象 · 书桌:《荀子》读法包的机派生部分。 node scripts/desk/study/derive-xunzi.mjs [--report]
// 规格 docs/desk-reading-spec.md §1、§5.1(K 跨书、F 引书说话人)与 §5.2「荀子」。只读内容包(荀子、诗经、周易)。
//
// 派生两样(人写的部分在读法包草稿里,这里只出可以机算的):
//   1. 说话人 says:每段里每处「X曰：」「X云：」「X曰「」的引子。引子 = 「曰 / 云」前面那一小句(到上一个标点为止),
//      去掉打头的「故 / 今 / 且 / 昔者」。引子打头的名字定说话人(下面 PEOPLE 表,长名优先);「X问于Y曰」是 X,「Y对曰」是 Y。
//      引书(诗、书、传、易、语、道经……)是 kind: "book" 的说话人。光一个「曰」(自问自答)、「故曰」(引成说)、
//      「所闻曰」不标;正论、性恶两篇里论敌与荀子的来回(「曰」「应之曰」)按 FIX 表逐条标(每条写理由)。
//      同一引子在段里出现几次的,带 n(第几次,1 起)。
//   2. 引《诗》的跨书互指 xrefs:取引子后引号里的诗句,在诗经内容包里找:诗句逐句去标点,先找第一句所在的段;
//      整段引文逐句都在这首诗里(去标点后是诗的子串)= 字句相合,to 带 k(落在第一段里的那几句,照诗经原文切);
//      否则不带 k,note 标「字有出入」;一句也找不到的不连(列进报告)。引《易》的同法连到周易。
// 全角标点一律转义写(工具链可能把字面量全角标点静默改成半角)。
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadBookPack } from '../check-desk-study.mjs'

const C = { COMMA: '，', STOP: '。', SEMI: '；', COLON: '：', Q: '？', EX: '！', DUN: '、',
  LQ: '「', RQ: '」', LQ2: '『', RQ2: '』', LDQ: '“', RDQ: '”', LSQ: '‘', RSQ: '’', LB: '《', RB: '》' }
const OPENQ = new Set([C.LQ, C.LQ2, C.LDQ, C.LSQ])
const CLOSEQ = { [C.LQ]: C.RQ, [C.LQ2]: C.RQ2, [C.LDQ]: C.RDQ, [C.LSQ]: C.RSQ }
// 引子往前找到这些字为止
const DELIM = new Set([C.COMMA, C.STOP, C.SEMI, C.COLON, C.Q, C.EX, C.LQ, C.RQ, C.LQ2, C.RQ2, C.LDQ, C.RDQ, C.LSQ, C.RSQ, C.DUN, '－', '—', '（', '）', ' '])
const hanOnly = (s) => s.replace(/[^㐀-鿿豈-﫿\u{20000}-\u{2FA1F}]/gu, '')

// ——— 说话人 ———
// id · name · short · forms(引子打头的字样,长的在前)· kind(book 为引书)· book(书桌里有那本书的)
export const SPEAKERS = [
  { id: 'xunzi', name: '荀子', short: '孙卿子', forms: ['孙卿子', '荀卿子', '孙卿', '应之'] },
  { id: 'kongzi', name: '孔子', short: '孔子', forms: ['孔子', '仲尼', '子'] },
  { id: 'aigong', name: '鲁哀公', short: '哀公', forms: ['鲁哀公', '哀公'] },
  { id: 'dinggong', name: '鲁定公', short: '定公', forms: ['定公'] },
  { id: 'zigong', name: '子贡', forms: ['子贡'] },
  { id: 'zilu', name: '子路', forms: ['子路'] },
  { id: 'yanyuan', name: '颜渊', forms: ['颜渊'] },
  { id: 'zengzi', name: '曾子', forms: ['曾子'] },
  { id: 'zengyuan', name: '曾元', forms: ['曾元'] },
  { id: 'mengzi', name: '孟子', forms: ['孟子'] },
  { id: 'songzi', name: '宋子', short: '子宋子', forms: ['子宋子'] },
  { id: 'shisu', name: '世俗之说', forms: ['世俗之为说者'] },
  { id: 'wenzhe', name: '问者', forms: ['问者'] },
  { id: 'zhaowang', name: '秦昭王', short: '昭王', forms: ['秦昭王', '昭王'] },
  { id: 'linwujun', name: '临武君', forms: ['临武君'] },
  { id: 'xiaocheng', name: '赵孝成王', short: '孝成王', forms: ['孝成王'] },
  { id: 'chenxiao', name: '陈嚣', forms: ['陈嚣'] },
  { id: 'lisi', name: '李斯', forms: ['李斯'] },
  { id: 'yinghou', name: '应侯', forms: ['应侯'] },
  { id: 'gongsunzi', name: '公孙子', forms: ['公孙子'] },
  { id: 'zifa', name: '子发', forms: ['子发'] },
  { id: 'yao', name: '尧', forms: ['尧'] },
  { id: 'shun', name: '舜', forms: ['舜'] },
  { id: 'zhougong', name: '周公', forms: ['周公'] },
  { id: 'huoshu', name: '霍叔', forms: ['霍叔'] },
  { id: 'wuhou', name: '魏武侯', short: '武侯', forms: ['魏武侯', '武侯'] },
  { id: 'wuqi', name: '吴起', forms: ['吴起'] },
  { id: 'jisun', name: '季孙', forms: ['季孙'] },
  { id: 'menren', name: '门人', forms: ['门人'] },
  { id: 'shoumiao', name: '守庙者', forms: ['守庙者'] },
  { id: 'nanguo', name: '南郭惠子', forms: ['南郭惠子'] },
  { id: 'mozi', name: '墨子', forms: ['墨子'] },
  { id: 'tang', name: '汤', forms: ['汤'] },
  { id: 'ke', name: '客', forms: ['客'] },
  { id: 'wangren', name: '妄人', forms: ['妄人'] },
  { id: 'boqinfu', name: '伯禽之傅', forms: [] },
  // 引书
  { id: 'shi', name: '诗', kind: 'book', book: 'shijing', forms: [C.LB + '诗' + C.RB, '诗'] },
  { id: 'shu', name: '书', kind: 'book', forms: [C.LB + '书' + C.RB, '书', '康诰', '泰誓'] },
  { id: 'zhuan', name: '传', kind: 'book', forms: [C.LB + '传' + C.RB, '传'] },
  { id: 'yi', name: '易', kind: 'book', book: 'yijing', forms: [C.LB + '易' + C.RB, '易'] },
  { id: 'yu', name: '语', kind: 'book', forms: ['民语', '语'] },
  { id: 'daojing', name: '道经', kind: 'book', forms: ['道经'] },
  { id: 'pinli', name: '聘礼志', kind: 'book', forms: ['聘礼志'] },
]
const FORMS = SPEAKERS.flatMap((s) => s.forms.map((f) => [f, s.id])).sort((a, b) => b[0].length - a[0].length)

// 逐条覆盖:键「章.段」→ 该段 says 整个换成这里的(给论敌来回、引子判不出的段)。k 都是原文子串,n 由脚本按出现次序算。
// 只写那些自动判不了或判错的段;理由写在 why。
const FIX = {
  // 正论:世俗之说「曰」与荀子「是不然 / 应之曰」来回
  '18.11': { why: '世俗之说设问自答:「是何也」「楚越不受制」都是论敌口吻', says: [{ k: '世俗之为说者曰', who: 'shisu' }] },
  '18.17': { why: '「曰：死而擅之」接上段擅让之说,仍是论敌', says: [{ k: '曰', who: 'shisu' }] },
  '18.19': { why: '同上', says: [{ k: '曰', who: 'shisu' }] },
  '18.21': { why: '同上', says: [{ k: '曰', who: 'shisu' }] },
  '18.24': { why: '世俗之说自设问答', says: [{ k: '世俗之为说者曰', who: 'shisu' }] },
  '18.31': { why: '应之曰 = 荀子', says: [{ k: '应之曰', who: 'xunzi' }] },
  '18.32': { why: '宋子答「恶而不辱」', says: [{ k: '曰', who: 'songzi' }] },
  '18.33': { why: '荀子再驳「若是,则必不得所求焉」', says: [{ k: '曰', who: 'xunzi' }] },
  '18.35': { why: '应之曰 = 荀子;「所闻曰」是荀子引成说,不标', says: [{ k: '应之曰', who: 'xunzi' }] },
  '18.40': { why: '应之曰 = 荀子', says: [{ k: '应之曰', who: 'xunzi' }] },
  '18.41': { why: '宋子答「人之情,欲是已」', says: [{ k: '曰', who: 'songzi' }] },
  '18.42': { why: '荀子再驳「若是,则说必不行矣」', says: [{ k: '曰', who: 'xunzi' }] },
  // 性恶:「孟子曰」之后「曰：是不然 / 曰：若是」是荀子
  '23.0': { why: '两处孟子曰,各接荀子「曰」', says: [{ k: '孟子曰', who: 'mengzi' }, { k: '曰' + C.COLON + '是不然', who: 'xunzi' }, { k: '孟子曰', who: 'mengzi' }, { k: '曰' + C.COLON + '若是', who: 'xunzi' }] },
  '23.1': { why: '问者与荀子(应之曰)', says: [{ k: '问者曰', who: 'wenzhe' }, { k: '应之曰', who: 'xunzi' }] },
  '23.2': { why: '孟子曰与荀子「曰：是不然」;段中「今孟子曰「人之性善」」是荀子复述,不另标', says: [{ k: '孟子曰', who: 'mengzi' }, { k: '曰' + C.COLON + '是不然', who: 'xunzi' }] },
  '23.3': { why: '问者与荀子(应之曰)', says: [{ k: '问者曰', who: 'wenzhe' }, { k: '应之曰', who: 'xunzi' }] },
  '23.4': { why: '尧问舜、舜对;传曰。段首「涂之人可以为禹」与「曰：圣可积」是荀子设问自答,不标', says: [{ k: '尧问于舜曰', who: 'yao' }, { k: '舜对曰', who: 'shun' }, { k: '传曰', who: 'zhuan' }] },
  // 议兵:赵孝成王「王曰」
  '15.0': { why: '「王曰」是赵孝成王', says: [{ k: '王曰', who: 'xiaocheng' }] },
  // 儒效:秦昭王问孙卿子,「王曰」=昭王
  '8.1': { why: '「王曰」是秦昭王;段中《诗》曰在孙卿子话里,照标引书', says: [{ k: '秦昭王问孙卿子曰', who: 'zhaowang' }, { k: '孙卿子曰', who: 'xunzi' }, { k: '王曰', who: 'zhaowang' }, { k: '孙卿曰', who: 'xunzi' }, { k: C.LB + '诗' + C.RB + '曰', who: 'shi' }, { k: '昭王曰', who: 'zhaowang' }] },
}
// 自动判不出说话人、要补上的引子(按「章.段」;与自动判出的合并,按在段里的先后排):
const ADD = {
  '16.2': [{ k: '归致命曰', who: 'zifa', why: '子发伐蔡归来复命' }],
  '28.8': [{ k: '出而问于孔子曰', who: 'zigong', why: '承段首「子贡观于鲁庙之北堂」' }],
  '29.1': [{ k: '以语子贡曰', who: 'kongzi', why: '承上句「孔子趋出」' }],
  '29.3': [{ k: '谓子贡曰', who: 'zilu', why: '「子路出,谓子贡曰」' }, { k: '谓子路曰', who: 'zigong', why: '「子贡出,谓子路曰」' }],
  '31.5': [{ k: '入谓左右曰', who: 'dinggong', why: '「定公不悦,入谓左右曰」' }],
  '32.0': [{ k: '对曰', who: 'shun', why: '尧问于舜,对者是舜' }],
  '32.2': [{ k: '对曰', who: 'boqinfu', why: '周公问伯禽之傅,对者是傅' }],
  '32.6': [{ k: '为说者曰', who: 'shisu', why: '「孙卿不及孔子」之说,下文「是不然」驳之' }],
}
// 引《诗》按异文连得上、但不该连的(机器判的「近似」靠不住):
const NO_LINK = {
  '13.1': '「国有大命，不可以告人」与唐风《扬之水》「不敢以告人」只是一句相近,今本《诗》无此诗,不连',
}
// 机器挑错了诗的(同分取了先出现的那首),人定:
const TO_FIX = {
  '19.18': { ch: 24, why: '「恺悌君子，民之父母」即大雅《泂酌》「岂弟君子，民之父母」(恺悌、岂弟字异);小雅《南山有台》作「乐只君子」' },
}
// 自动判出、但不该标的引子(按「章.段|引子」):
const SKIP = new Set([
  '4.5|莫不延颈举踵而愿曰', // 小人自言,不是对话
  '4.5|则瞲然视之曰',
  '18.35|所闻曰',
  '28.2|语予曰',   // 季孙转述孔子对他说的话,不是引「语」
  '29.3|夫子曰',   // 子路转述孔子的话,在子路话里
  '31.5|吾子曰',   // 定公转述颜渊的话
])

const clauseBefore = (s, end) => {
  let i = end
  while (i > 0 && !DELIM.has(s[i - 1])) i--
  return { start: i, text: s.slice(i, end) }
}
const stripLead = (t) => t.replace(/^(故|今|且|昔者|是以|然则|夫)/, '')

function whoOf(intro) {
  // 「X问于Y曰」「X问Y曰」「X谓Y曰」「X语Y曰」→ X;「Y对曰」→ Y;其余取打头的名字
  for (const [f, id] of FORMS) if (intro.startsWith(f)) return id
  return null
}

/** 一段里的说话人;返回 { says, unknown: [引子] } */
function saysOf(ch, seg, s) {
  const key = `${ch}.${seg}`
  if (FIX[key]) {
    // 按表里的先后在段里依次找;n 由位置算(同一引子在段里出现不止一次才写 n)
    let from = 0
    const says = FIX[key].says.map(({ k, who }) => {
      const p = s.indexOf(k, from)
      if (p < 0) throw new Error(`FIX ${key}:「${k}」在段里找不到(从第 ${from} 字起)`)
      from = p + k.length
      let n = 0, idx = -1
      do { idx = s.indexOf(k, idx + 1); if (idx >= 0) n++ } while (idx >= 0 && idx < p)
      const total = s.split(k).length - 1
      return total > 1 ? { k, who, n } : { k, who }
    })
    return { says, unknown: [] }
  }
  const out = [], unknown = []
  const re = /(曰|云)(?=[：「“『‘])/g
  let m
  while ((m = re.exec(s))) {
    const end = m.index + 1
    const { start, text } = clauseBefore(s, end)
    let k = stripLead(text)
    if (!k || k === '曰' || k === '故曰' || k === '云') continue
    if (SKIP.has(`${key}|${k}`)) continue
    const who = whoOf(k)
    if (!who) { unknown.push(k); continue }
    // k 在段里第几次出现(按位置)
    const kStart = end - k.length
    let n = 0, idx = -1
    do { idx = s.indexOf(k, idx + 1); if (idx >= 0) n++ } while (idx >= 0 && idx < kStart)
    const total = s.split(k).length - 1
    const item = { k, who }
    if (total > 1) item.n = n
    out.push(item)
    void start
  }
  for (const a of ADD[key] || []) {
    const total = s.split(a.k).length - 1
    if (!total) throw new Error(`ADD ${key}:「${a.k}」不在段里`)
    const item = { k: a.k, who: a.who }
    if (total > 1) item.n = 1
    out.push(item)
    const i = unknown.indexOf(a.k)
    if (i >= 0) unknown.splice(i, 1)
  }
  const posOf = (x) => { let p = -1; for (let t = 0; t < (x.n || 1); t++) p = s.indexOf(x.k, p + 1); return p }
  out.sort((a, b) => posOf(a) - posOf(b))
  return { says: out, unknown }
}

// 引语正文:从引子之后的引号里取
function quoteAfter(s, from) {
  let i = from
  while (i < s.length && !OPENQ.has(s[i])) { if (i - from > 2) return null; i++ }
  if (!OPENQ.has(s[i])) return null
  const close = CLOSEQ[s[i]]
  const j = s.indexOf(close, i + 1)
  if (j < 0) return null
  return s.slice(i + 1, j)
}

const SHI_GROUP = (no, title) => (no <= 15 ? title : no <= 22 ? '小雅' : no <= 25 ? '大雅' : no <= 28 ? '周颂' : title)

/** 诗经里的诗:{ ch, group, name, from, to } */
function poemsOf(shijing) {
  const poems = []
  for (const c of shijing.chapters) {
    let cur = null
    c.segs.forEach((s, i) => {
      if (s.kind === 'title') { cur = { ch: c.no, group: SHI_GROUP(c.no, c.title), name: s.o.replace(/[《》]/g, ''), from: i + 1, to: i }; poems.push(cur) }
      else if (cur) cur.to = i
    })
  }
  return poems
}

const clausesOf = (q) => q.split(/[，。；？！、：,.;?!]/).map((x) => x.trim()).filter((x) => hanOnly(x).length >= 2)

/** 一段引《诗》在诗经里落到哪:返回 { to, exact, poem } 或 null。
 *  先找「逐句都在同一首诗里」的(字句相合,带 k);再找「有一句(≥3 字)原样在诗里」的(字有出入);
 *  再找「有一句与诗里某句等长、同位的字有四分之三相同」的(异文,字有出入)。 */
function locateShi(quote, shijing, poems) {
  const segsOf = (ch) => shijing.chapters.find((c) => c.no === ch).segs
  const cls = clausesOf(quote)
  const H = cls.map(hanOnly)
  const wholeOf = (p) => hanOnly(segsOf(p.ch).slice(p.from, p.to + 1).map((x) => x.o).join(''))
  const segWith = (p, h) => { const segs = segsOf(p.ch); for (let i = p.from; i <= p.to; i++) if (hanOnly(segs[i].o).includes(h)) return i; return -1 }
  // 1 字句相合
  for (const p of poems) {
    const whole = wholeOf(p)
    if (!H.every((h) => whole.includes(h))) continue
    const i = segWith(p, H[0])
    if (i < 0) continue
    const segText = segsOf(p.ch)[i].o
    const hs = hanOnly(segText)
    let taken = ''
    for (const h of H) { if (hs.includes(taken + h)) taken += h; else break }
    const k = cutOriginal(segText, taken)
    return { to: { book: 'shijing', ch: p.ch, seg: i, ...(k ? { k } : {}) }, exact: true, poem: p }
  }
  // 2、3 打分:每句原样在诗里记 1,与诗里某句等长、同位的字有四分之三相同记 0.75;取得分最高的那首(同分取先出现的)
  const near = (a, b) => { if (a.length !== b.length || a.length < 4) return false; let n = 0; for (let t = 0; t < a.length; t++) if (a[t] === b[t]) n++; return n / a.length >= 0.75 }
  let best = null
  for (const p of poems) {
    const segs = segsOf(p.ch)
    const whole = wholeOf(p)
    const pcls = segs.slice(p.from, p.to + 1).flatMap((x, j) => clausesOf(x.o).map((c) => [hanOnly(c), p.from + j]))
    let score = 0, firstSeg = -1, variant = false
    for (const h of H) {
      if (h.length >= 3 && whole.includes(h)) { score += 1; if (firstSeg < 0) firstSeg = segWith(p, h); continue }
      const hit = pcls.find(([c]) => near(c, h))
      if (hit) { score += 0.75; variant = true; if (firstSeg < 0) firstSeg = hit[1] }
    }
    if (score > 0 && firstSeg >= 0 && (!best || score > best.score)) best = { score, p, seg: firstSeg, variant: variant && !H.some((h) => h.length >= 3 && whole.includes(h)) }
  }
  if (best) return { to: { book: 'shijing', ch: best.p.ch, seg: best.seg }, exact: false, poem: best.p, variant: best.variant, score: best.score }
  return null
}
/** 原文里与去标点字串 han 对应的那一截(含中间标点,首尾不带标点) */
function cutOriginal(text, han) {
  if (!han) return null
  const chars = [...text]
  const isHan = (c) => hanOnly(c) === c
  const hs = chars.map((c, i) => [c, i]).filter(([c]) => isHan(c))
  const flat = hs.map(([c]) => c).join('')
  const at = flat.indexOf(han)
  if (at < 0) return null
  const from = hs[at][1], to = hs[at + [...han].length - 1][1]
  return chars.slice(from, to + 1).join('')
}

/** 跑一遍:返回 { speakers, says: {ch:{seg:[…]}}, xrefs, report } */
export function derive() {
  const book = loadBookPack('xunzi')
  const shijing = loadBookPack('shijing')
  const yijing = loadBookPack('yijing')
  const poems = poemsOf(shijing)
  const says = {}, unknownAll = [], used = new Set()
  const xrefs = [], shiReport = { total: 0, exact: 0, loose: 0, miss: [] }, yiReport = []
  for (const c of book.chapters) {
    c.segs.forEach((sg, i) => {
      const s = sg.o
      const { says: sy, unknown } = saysOf(c.no, i, s)
      for (const u of unknown) unknownAll.push(`${c.no}.${i} ${c.title}:${u}`)
      if (sy.length) { (says[c.no] ??= {})[i] = sy; sy.forEach((x) => used.add(x.who)) }
      // 引《诗》《易》
      for (const x of sy) {
        if (x.who !== 'shi' && x.who !== 'yi') continue
        // 第 n 次出现的引子位置
        let pos = -1
        for (let t = 0; t < (x.n || 1); t++) pos = s.indexOf(x.k, pos + 1)
        const q = quoteAfter(s, pos + x.k.length + 1)
        if (!q) continue
        if (x.who === 'shi') {
          shiReport.total++
          const where = `${c.no}.${i} ${c.title}`
          if (NO_LINK[`${c.no}.${i}`]) { shiReport.miss.push(`${where}:${q}(${NO_LINK[`${c.no}.${i}`]})`); continue }
          const fixTo = TO_FIX[`${c.no}.${i}`]
          const hit = locateShi(q, shijing, fixTo ? poems.filter((p) => p.ch === fixTo.ch) : poems)
          if (!hit) { shiReport.miss.push(`${where}:${q}`); continue }
          const nm = `${hit.poem.group}·${hit.poem.name}`
          if (hit.variant) shiReport.variant = (shiReport.variant || []).concat(`${where}:${q} → ${nm}`)
          if (hit.exact) shiReport.exact++
          else shiReport.loose++
          xrefs.push({ from: { ch: c.no, seg: i, k: q }, to: hit.to, kind: 'quote', note: `引${C.LB}${nm}${C.RB}${hit.exact ? '' : C.COMMA + '字有出入'}`, _exact: hit.exact })
        } else {
          // 易:在周易内容包里找第一句
          const cls = clausesOf(q)
          let found = null
          for (const ych of yijing.chapters) {
            ych.segs.forEach((ys, yi) => { if (!found && ys.o.includes(cls[0]) && !/^(象曰|彖曰)/.test(ys.o)) found = { ch: ych.no, seg: yi, title: ych.title } })
            if (found) break
          }
          if (found) {
            const exact = cls.every((cl) => yijing.chapters.find((y) => y.no === found.ch).segs[found.seg].o.includes(cl))
            xrefs.push({ from: { ch: c.no, seg: i, k: q }, to: { book: 'yijing', ch: found.ch, seg: found.seg, ...(exact ? { k: cls.join(C.COMMA) } : {}) }, kind: 'quote', note: `引${C.LB}易${C.RB}${found.title}${exact ? '' : C.COMMA + '字有出入'}` })
            yiReport.push(`${c.no}.${i}:${q} → 周易 ${found.title} 第 ${found.seg} 段${exact ? '' : '(字有出入)'}`)
          } else yiReport.push(`${c.no}.${i}:${q} → 没找到`)
        }
      }
    })
  }
  const speakers = {}
  for (const sp of SPEAKERS) {
    if (!used.has(sp.id)) continue
    const o = { name: sp.name }
    if (sp.short) o.short = sp.short
    if (sp.kind) o.kind = sp.kind
    if (sp.book) o.book = sp.book
    speakers[sp.id] = o
  }
  return { speakers, says, xrefs, report: { unknown: unknownAll, shi: shiReport, yi: yiReport } }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { speakers, says, xrefs, report } = derive()
  const nSays = Object.values(says).reduce((a, o) => a + Object.values(o).reduce((b, l) => b + l.length, 0), 0)
  console.log(`说话人 ${Object.keys(speakers).length} 位;标了 says 的段 ${Object.values(says).reduce((a, o) => a + Object.keys(o).length, 0)} 段、${nSays} 处`)
  console.log(`引《诗》${report.shi.total} 处:字句相合 ${report.shi.exact}、字有出入 ${report.shi.loose}、找不到 ${report.shi.miss.length}`)
  if (process.argv.includes('--report')) {
    console.log('\n—— 判不出说话人的引子(未标)——'); report.unknown.forEach((u) => console.log('  ' + u))
    console.log('\n—— 引《诗》找不到 ——'); report.shi.miss.forEach((u) => console.log('  ' + u))
    console.log('\n—— 引《诗》按异文连上的(人核)——'); (report.shi.variant || []).forEach((u) => console.log('  ' + u))
    console.log('\n—— 引《易》——'); report.yi.forEach((u) => console.log('  ' + u))
    console.log('\n—— 引《诗》字有出入 ——'); xrefs.filter((x) => x._exact === false).forEach((x) => console.log(`  ${x.from.ch}.${x.from.seg} ${x.from.k} → ${x.note}`))
    console.log('\n—— 说话人用到 ——'); console.log(Object.entries(speakers).map(([k, v]) => `${k}:${v.name}`).join(' '))
  }
}
