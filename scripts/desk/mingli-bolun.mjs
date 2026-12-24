// 观象 · 书桌 —— 观数组第 5 批后半:《神峰通考》驳论对照(docs/desk-mingli-interactive-design.md §5 神峰一行;格式 docs/desk-reading-spec.md §6.13)。
// 两样都是机算(对照表另有少量策展的条目,每条落点闸回查),真源里不许写:
//
// 一、说话人(读法包既有键 speakers / marks[].says,build-study 的 attachBase 并进来):全书三种声音——
//   zhangnan 张楠(人)        :前十一篇(叙 + 十说)整篇是他的立说;其后诸格「楠曰」「楠断曰」开头的段
//   jiushuo  旧说(kind book) :被引来、被驳的旧书旧歌——段首「《继善篇》云」「古歌云」「又歌曰」「旧注云」「书云」……;
//                              段中带引号的「书云：“……”」(收口在后引号,写进 says[].to)
//   houren   后人补入(role)  :「补曰」「又补曰」「诗释」「注释」开头的段;「希文」自述(「予修净土人也」)
// 机算只认这些开口标记,拿不准的不标:「又曰」(书里没交代是谁又曰)、「解曰」「诗曰」「或曰」、诸格下命造后的散文按语、
// 后半附录的歌赋正文(篇题即出处)都不标;段中没有引号的「书云……」(收口不明)也不标。
// 三种声音另带 tone(App 着色:张楠用主题色只染开口,旧说 / 后人整段淡染两种色,规格 §6.13)。
//
// 二、bolun(读法包新根键):书首页「辟谬 → 立说」对照——
//   { miu: [{ key, title, at, bo, li?, to? }], li: [{ key, title, gist, at, parts? }], bingyao: { def, src, bing, yao, pairs } }
//   miu  左列:张楠驳的旧说一条一条(at 旧说那几个字、bo 他驳的那句、li 他当场立的那句、to 指右列哪一说)
//   li   右列:他立的说(动静、盖头、六亲、病药;病药下挂四病四药)
//   bingyao 病药结构:病 / 药的定义句、「有病方为贵」出处、四病(雕枯旺弱)四药(损益生长)各一句原文、书里举的三对「X 为病、Y 为药」——
//           只列原文,不对任何命造判病下药。
// 闸 checkVoices / checkBolun(build-base 与 check-desk-study 两处)。
import { GAN, ZHI } from '../../src/features/shared/ganzhi/index.js'

const len = (s) => [...String(s)].length
/** 断语用字:我方写的 title / gist 里不许有(与 mingli-figs 同一把尺子,另加「验」)。 */
const VERDICT_RE = /[吉凶贵贱富贫寿夭祸福验]|主[贵富]|必[发败]/

export const SPEAKERS = {
  zhangnan: { name: '张楠', short: '楠' },
  jiushuo: { name: '旧说', short: '旧', kind: 'book', tone: 'old' },
  houren: { name: '后人补入', short: '补', kind: 'role', tone: 'later' },
}
export const TONES = ['old', 'later']
/** 张楠整篇立说的章(叙 + 五星正说、谬说、合婚、子平谬说、动静、盖头、六亲、病药、四病、四药)。 */
export const ZHANG_CHAPTERS = { from: 1, to: 11 }

// 段首的开口标记
const ZHANG_HEAD = /^(楠断曰|楠曰)[：:；]/
const LATER_HEAD = /^(又补曰|补曰|诗释|注释)[：:]/
// 旧说:书名号里的书(可带「歌」「注」「引诗」)、或这些泛称,接「云 / 曰」
const OLD_HEAD = /^((?:又)?《[^》]{1,14}》(?:歌|注|引诗)?|一行师《命书》|旧《[^》]{1,8}》注解|古歌|又歌|古赋|旧赋|旧注解|旧注|歌|赋|经|书|司马季主)\s*(云|曰)[：:]?/
// 整段归旧说而段里又有这些字的(引完接着有人评、或另引一书),收口拿不准,不标
const OLD_SUSPECT = /(?:云|曰|谓)[：:]|可从|牵强|谬|非也|此说|何与|本注|格解|愚|吾|予|楠|补曰|按/
// 段中引的旧说,须带引号:「X云：“……”」
const INNER_OLD = /(《[^》]{1,14}》|子平书|古歌|旧注|旧书|书|经)(云|曰)[：:]?“/g
const PUNCT = /[，。；：！？、“”‘’（）\s]/

/** 段首几个字当「开口」(张楠整篇立说的段没有「楠曰」):到第一个标点为止,2–8 字。 */
function openingWords(o) {
  let i = 0
  while (i < o.length && !PUNCT.test(o[i])) i++
  const w = o.slice(0, Math.min(i, 8))
  return len(w) >= 2 ? w : null
}

/** 段里第 n 次出现 k 的下标(n 从 1 起)。 */
function nthIndex(o, k, n) {
  let at = -1
  for (let i = 0; i < n; i++) { at = o.indexOf(k, at + 1); if (at < 0) return -1 }
  return at
}

/** 段中带引号的旧说:[{ k, n, to, at }]。at 是 k 起点;to 是收口那几个字(后引号连前两三字),在 k 之后第一次出现即收口处。 */
function innerQuotes(o) {
  const out = []
  INNER_OLD.lastIndex = 0
  let m
  while ((m = INNER_OLD.exec(o))) {
    const open = m.index + m[0].length - 1          // “ 的下标
    const close = o.indexOf('”', open + 1)
    if (close < 0) continue
    if (o.slice(open + 1, close).includes('“')) continue      // 引号里又套引号:收口拿不准
    const k = m[1] + m[2]
    const n = o.slice(0, m.index).split(k).length
    // 收口:后引号连它前面两字(须在 k 之后第一次出现就是这一处)
    let to = null
    for (let w = 3; w <= 8 && close - w + 1 > open; w++) {
      const cand = o.slice(close - w + 1, close + 1)
      if (o.indexOf(cand, m.index + k.length) === close - w + 1) { to = cand; break }
    }
    if (!to) continue
    out.push({ k, n, to, at: m.index })
    INNER_OLD.lastIndex = close + 1
  }
  return out
}

/** 一段的分类:'zhang' | 'old' | 'later' | 'case'(命造行)| 'head'(小标题行)| 'tail'(附录歌赋正文)| null(拿不准)。 */
const GZ = `[${GAN.join('')}][${ZHI.join('')}]`
const CASE_RE = new RegExp(`${GZ}\\s*,?\\s*${GZ}\\s+${GZ}\\s+${GZ}`)

/** 全书说话人:{ speakers, marks, stats }。pack:书桌核心包。 */
export function deriveVoices(pack) {
  const marks = {}
  const stats = { segs: 0, marked: 0, zhang: 0, old: 0, later: 0, inner: 0, cases: 0, heads: 0, appendix: 0, unsure: 0, unsureKinds: {} }
  const put = (ch, seg, say) => {
    marks[ch] ??= {}
    marks[ch][seg] ??= { says: [] }
    marks[ch][seg].says.push(say)
  }
  // 后半附录(前人歌赋)从哪一篇起:第十一篇末「以后各格，楠所未及者，附陈于后」之后,「楠曰」止于第四十九篇;
  // 第五十九篇《神峰八法》起是起例、口诀、前人歌赋(书级导读「一部书里的三副笔墨」)
  const APPENDIX_FROM = 59
  for (const c of pack.chapters || []) {
    c.segs.forEach((sg, i) => {
      const o = sg.o || ''
      stats.segs++
      const before = marks[c.no]?.[i]?.says?.length || 0
      let whole = null
      if (c.no >= ZHANG_CHAPTERS.from && c.no <= ZHANG_CHAPTERS.to) {
        const k = o.startsWith('神峰子曰') ? '神峰子曰' : openingWords(o)
        if (k) whole = { k, who: 'zhangnan' }
      } else {
        let m
        if ((m = ZHANG_HEAD.exec(o))) whole = { k: m[1], who: 'zhangnan' }
        else if ((m = LATER_HEAD.exec(o))) whole = { k: m[1], who: 'houren' }
        else if ((m = OLD_HEAD.exec(o) || /^(旧注)()[：:]/.exec(o))) {
          const k = (m[1] + m[2]).replace(/\s+/g, '')
          if (o.startsWith(k)) {
            // 旧说若是「X云：“……”」而引号后还有话,收口在后引号,后面的话不归它(拿不准是谁的按语)
            const q = /^[^“]{1,24}?[：:]“/.exec(o)
            if (q) {
              const iq = innerQuotes(o)[0]
              if (iq && iq.at === 0) whole = { k: iq.k, who: 'jiushuo', to: iq.to }
            } else if (!OLD_SUSPECT.test(o.slice(k.length))) whole = { k, who: 'jiushuo' }
          }
        } else if (/^予修净土人也/.test(o)) whole = { k: '予修净土人也', who: 'houren' }   // 希文自述(编书的后人,书级导读)
      }
      if (whole) put(c.no, i, whole)
      // 段中带引号的旧说(整段已归旧说、且就是这一处的,不重复)
      for (const q of innerQuotes(o)) {
        if (whole && whole.who === 'jiushuo' && whole.k === q.k && q.at === 0) continue
        put(c.no, i, { k: q.k, who: 'jiushuo', ...(q.n > 1 ? { n: q.n } : {}), to: q.to })
        stats.inner++
      }
      const says = marks[c.no]?.[i]?.says || []
      if (says.length > before) {
        stats.marked++
        const w = whole?.who
        if (w === 'zhangnan') stats.zhang++
        else if (w === 'jiushuo') stats.old++
        else if (w === 'houren') stats.later++
        if (!whole) stats.unsureKinds['只标了段中引文'] = (stats.unsureKinds['只标了段中引文'] || 0) + 1
        return
      }
      // 没标的:分得清是不是「话」的,不算拿不准
      if (CASE_RE.test(o) && len(o) <= 60) { stats.cases++; return }
      if (len(o) <= 16 && !/[，。；！？]/.test(o)) { stats.heads++; return }
      if (c.no >= APPENDIX_FROM && !/^(又曰|解曰|诗曰|或曰)/.test(o)) { stats.appendix++; return }
      stats.unsure++
      const kind = (/^(又曰|解曰|诗曰|或曰|楠|旧)/.exec(o) || [])[1] || (c.no >= 12 ? '诸格下无开口的段' : '其他')
      stats.unsureKinds[kind] = (stats.unsureKinds[kind] || 0) + 1
    })
  }
  // 只留有说话的段、键排成数字序
  return { speakers: SPEAKERS, marks, stats }
}

/** 说话人的闸(与 check-desk-study 的 marks 通用闸互补:这里多核收口、三种声音的写法)。 */
export function checkVoices(v, pack) {
  const errs = []
  for (const [k, sp] of Object.entries(v.speakers || {})) {
    if (!SPEAKERS[k]) errs.push(`speakers.${k}:不认识的说话人`)
    if (sp.tone != null && !TONES.includes(sp.tone)) errs.push(`speakers.${k}:tone「${sp.tone}」只认 ${TONES.join(' / ')}`)
  }
  for (const [ch, segs] of Object.entries(v.marks || {})) {
    const c = (pack.chapters || []).find((x) => x.no === Number(ch))
    if (!c) { errs.push(`marks.${ch}:没有这一章`); continue }
    for (const [seg, m] of Object.entries(segs)) {
      const o = c.segs?.[Number(seg)]?.o
      if (typeof o !== 'string') { errs.push(`marks.${ch}.${seg}:没有这一段`); continue }
      let wholeN = 0
      for (const [i, s] of (m.says || []).entries()) {
        const w = `marks.${ch}.${seg}.says[${i}]`
        if (!SPEAKERS[s.who]) errs.push(`${w}:who「${s.who}」不认识`)
        const at = nthIndex(o, s.k, s.n ?? 1)
        if (at < 0) { errs.push(`${w}:「${s.k}」第 ${s.n ?? 1} 次不在段里`); continue }
        if (s.to == null) { wholeN++; if (at !== 0) errs.push(`${w}:不带收口的开口须在段首`) }
        else {
          const end = o.indexOf(s.to, at + s.k.length)
          if (end < 0) errs.push(`${w}:收口「${s.to}」不在开口之后`)
          else if (!s.to.endsWith('”') && s.who === 'jiushuo') errs.push(`${w}:旧说的收口须止于后引号`)
        }
      }
      if (wholeN > 1) errs.push(`marks.${ch}.${seg}:一段只许一个整段的开口`)
    }
  }
  return errs
}

// ───────────────────────── 对照表(策展;每条落点闸回查) ─────────────────────────
const A = (ch, seg, k) => ({ ch, seg, k })
/** 左列:张楠驳的旧说(前十一篇里点了名的)。bo:驳它的那句;li:当场立的那句;to:指右列哪一说。 */
export const MIU = [
  { key: 'shengxiao', title: '以生肖论命', at: A(3, 0, '又以人之生年、十二支生肖所属，论人吉凶'), bo: A(3, 0, '如剜人肉而贴己肉，血气实不相通') },
  { key: 'nayin', title: '纳音「海中炉中」立门户', at: A(3, 0, '妄以海中炉中无理之说，立为门户'), bo: A(3, 0, '夫何谬也') },
  { key: 'guansha', title: '小儿关煞', at: A(3, 0, '及小儿雷公金锁断桥休庵百日'), bo: A(3, 0, '此只把一字以定生死，此实谬说也') },
  { key: 'gusui', title: '骨髓破、铁扫帚诸煞', at: A(3, 2, '骨髓破、铁扫帚、六害'), bo: A(3, 2, '必须焚其版，火其书，而后可耶') },
  { key: 'tuicai', title: '进财退财、妨夫妨妻', at: A(3, 3, '进财退财，望门守寡'), bo: A(3, 3, '只论年月，丢下日时不论') },
  { key: 'baibai', title: '八败、桃花杀', at: A(3, 4, '八败则以猪羊犬吠春三月'), bo: A(3, 4, '八败之说，其谬甚矣'), li: A(3, 5, '但以夫星为主，子星次之') },
  { key: 'hehun', title: '吕才合婚三等', at: A(4, 0, '妄立天医福德为上婚，游魂归魂为中婚，五鬼绝命为下婚'), bo: A(4, 0, '吕才说之谬，不足信也明矣'), li: A(4, 0, '此系合婚之正理') },
  { key: 'caiguan', title: '《珞琭子》专以财官', at: A(5, 0, '专以财官为主'), bo: A(5, 0, '不看日主旺弱，岂不甚谬乎'), li: A(5, 0, '当以财官、日主二字参看') },
  { key: 'rigui', title: '日贵、六乙鼠贵', at: A(5, 1, '日贵格，如甲戊庚牛羊'), bo: A(5, 1, '谬说无疑也') },
  { key: 'ride', title: '日德格', at: A(5, 2, '日德格有五'), bo: A(5, 2, '岂不是子平中之谬说乎') },
  { key: 'kuigang', title: '魁罡格', at: A(5, 3, '魁罡格，取壬辰'), bo: A(5, 3, '此亦子平书之大谬也') },
  { key: 'quyin', title: '六壬趋艮', at: A(5, 4, '六壬趋艮'), bo: A(5, 4, '俱是无中生有之说，吾恐谬也') },
  { key: 'quqian', title: '六甲趋乾', at: A(5, 5, '六甲趋乾'), bo: A(5, 5, '此说是子平之谬也') },
  { key: 'gouchen', title: '勾陈得位、玄武当权', at: A(5, 6, '勾陈得位，以戊己为勾陈'), bo: A(5, 6, '若以勾陈得位为美') },
  { key: 'congge', title: '从革、润下', at: A(5, 7, '从革格，谓庚辛日干'), bo: A(5, 7, '但当以别理推之') },
  { key: 'zhonghe', title: '一于中和', at: A(9, 0, '屡以中和而究人之造化'), bo: A(9, 0, '若一于中和，则安得探其消息'), to: 'bingyao' },
]
/** 右列:他立的说。 */
export const LI = [
  { key: 'dongjing', title: '动静说', gist: '天干为动、地支为静，动攻动、静攻静', at: A(6, 0, '为之动也'), parts: [
    { key: 'dong', name: '动', gist: '天干透露于上', at: A(6, 0, '故以人之八字天干透露于上者，为之动也') },
    { key: 'jing', name: '静', gist: '地支隐藏于下', at: A(6, 1, '故以人之八字地支隐藏于下者，为之静也') },
  ] },
  { key: 'gaitou', title: '盖头说', gist: '上四字是头，运上天干盖在地支头上', at: A(7, 0, '八字中上四个字是头也'), parts: [
    { key: 'tou', name: '头', gist: '天干四字', at: A(7, 0, '八字中上四个字是头也') },
    { key: 'gai', name: '盖', gist: '运干盖住运支', at: A(7, 0, '是壬癸水盖了头') },
  ] },
  { key: 'liuqin', title: '六亲说', gist: '年月为祖宗、兄弟之宫，以十神定六亲', at: A(8, 0, '年上财官，主祖宗之荣显') },
  { key: 'bingyao', title: '病药说', gist: '所害之神为病，去之之字为药', at: A(9, 0, '何以为之病'), parts: [
    { key: 'sibing', name: '四病', gist: '雕、枯、旺、弱', at: A(10, 0, '何以为之雕也') },
    { key: 'siyao', name: '四药', gist: '损、益、生、长', at: A(11, 0, '何以谓之损') },
  ] },
]
/** 病药结构(第 9–11 篇):定义、出处、四病四药、书里举的三对。gist 是本站的一句提要,只说原文讲了什么。 */
export const BINGYAO = {
  def: { bing: A(9, 0, '原八字中原有所害之神也'), yao: A(9, 0, '如八字原有所害之字，而得一字以去之之谓也') },
  src: A(9, 0, '有病方为贵，无伤不是奇；格中如去病，财禄两相随'),
  bing: [
    { key: 'diao', name: '雕', gist: '纯而无杂，未经雕琢', at: A(10, 0, '若此纯然无杂，不犹未琢之玉，未炼之金乎') },
    { key: 'ku', name: '枯', gist: '有根而枯，根在苗先', at: A(10, 1, '但贵其有根而枯也，不贵其有苗而枯也') },
    { key: 'wang', name: '旺', gist: '一行独旺，各全其质', at: A(10, 2, '是以各全其质，各具其形') },
    { key: 'ruo', name: '弱', gist: '弱而有根', at: A(10, 3, '弱而有根，则官星虽弱而可致其旺') },
  ],
  yao: [
    { key: 'sun', name: '损', gist: '损其有余', at: A(11, 0, '损者，损其有余也') },
    { key: 'yi', name: '益', gist: '益其不及', at: A(11, 1, '益者，益其不及也') },
    { key: 'sheng', name: '生', gist: '生地之气尚嫩', at: A(11, 2, '凡气之不足，故贵济之有生之药也') },
    { key: 'zhang', name: '长', gist: '长养之地，气方敷', at: A(11, 3, '是以生者长之初，长者生之继也') },
  ],
  // 书里举的「X 为病、Y 为药」:只列原文
  pairs: [
    { bing: '土', yao: '木', at: A(9, 0, '是则土为诸格之病，俱喜木为医药') },
    { bing: '比肩', yao: '官杀', at: A(9, 0, '如用财见比肩为病，喜见官杀为药也') },
    { bing: '印', yao: '财', at: A(9, 0, '如用食神伤官，以印为病，喜财为药也') },
  ],
}

export function deriveBolun() {
  return { miu: MIU, li: LI, bingyao: BINGYAO }
}

/** 对照表的闸:每个落点回查子串;键不重;to 指得到;title ≤ 12 字、gist ≤ 20 字、都不带断语用字。 */
export function checkBolun(b, pack) {
  const errs = []
  if (!b || typeof b !== 'object') return ['bolun 须是对象']
  const seg = (at) => (pack.chapters || []).find((x) => x.no === at?.ch)?.segs?.[at?.seg]?.o
  const loc = (w, at) => {
    if (!at || !Number.isInteger(at.ch) || !Number.isInteger(at.seg) || typeof at.k !== 'string' || !at.k) { errs.push(`${w}:落点须是 {ch, seg, k}`); return }
    const o = seg(at)
    if (typeof o !== 'string') errs.push(`${w}:没有第 ${at.ch} 章第 ${at.seg} 段`)
    else if (!o.includes(at.k)) errs.push(`${w}:「${at.k}」不是第 ${at.ch} 章第 ${at.seg} 段原文的子串`)
  }
  // 我方的字不带断语用字;旧说条目的名字(「日贵」「六乙鼠贵」是格名)只要那几个字原文里有就放过
  const words = (w, f, v, max, ctx) => {
    if (typeof v !== 'string' || !v || len(v) > max) errs.push(`${w}:${f} 须是 1–${max} 字`)
    else if (v.split(/[、，]/).some((p) => VERDICT_RE.test(p) && !(ctx && ctx.includes(p)))) errs.push(`${w}:${f}「${v}」含断语用字`)
  }
  const keys = new Set()
  const liKeys = new Set((b.li || []).map((x) => x.key))
  for (const [i, m] of (b.miu || []).entries()) {
    const w = `bolun.miu[${i}]`
    if (!m.key || keys.has(m.key)) errs.push(`${w}:key 缺或重复`); keys.add(m.key)
    words(w, 'title', m.title, 12, seg(m.at))
    loc(`${w}.at`, m.at); loc(`${w}.bo`, m.bo)
    if (m.li != null) loc(`${w}.li`, m.li)
    if (m.to != null && !liKeys.has(m.to)) errs.push(`${w}:to「${m.to}」不在右列`)
    if (m.at && (m.at.ch < ZHANG_CHAPTERS.from || m.at.ch > ZHANG_CHAPTERS.to)) errs.push(`${w}:左列只收前十一篇(张楠自己的立论)里点了名的`)
  }
  if ((b.miu || []).length < 8) errs.push('bolun.miu 不足 8 条')
  for (const [i, l] of (b.li || []).entries()) {
    const w = `bolun.li[${i}]`
    if (!l.key || keys.has(l.key)) errs.push(`${w}:key 缺或重复`); keys.add(l.key)
    words(w, 'title', l.title, 12); words(w, 'gist', l.gist, 20)
    loc(`${w}.at`, l.at)
    for (const [j, p] of (l.parts || []).entries()) { words(`${w}.parts[${j}]`, 'name', p.name, 4); words(`${w}.parts[${j}]`, 'gist', p.gist, 20); loc(`${w}.parts[${j}].at`, p.at) }
  }
  const by = b.bingyao
  if (!by) errs.push('bolun.bingyao 缺')
  else {
    loc('bingyao.def.bing', by.def?.bing); loc('bingyao.def.yao', by.def?.yao); loc('bingyao.src', by.src)
    for (const part of ['bing', 'yao']) {
      if ((by[part] || []).length !== 4) errs.push(`bingyao.${part} 须是四条`)
      for (const [j, p] of (by[part] || []).entries()) { words(`bingyao.${part}[${j}]`, 'name', p.name, 2); words(`bingyao.${part}[${j}]`, 'gist', p.gist, 20); loc(`bingyao.${part}[${j}].at`, p.at) }
    }
    for (const [j, p] of (by.pairs || []).entries()) {
      const w = `bingyao.pairs[${j}]`
      loc(w, p.at)
      // 病、药两个名目须都写在那句原文里
      if (p.at && !(p.at.k.includes(p.bing) && p.at.k.includes(p.yao))) errs.push(`${w}:「${p.bing}」「${p.yao}」须都在原文「${p.at.k}」里`)
    }
  }
  return errs
}
