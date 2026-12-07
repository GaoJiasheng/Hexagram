// 观象 · 书桌:《诗经》读法包的机派生部分。 node scripts/desk/study/derive-shijing.mjs [--write]
// 规格 docs/desk-reading-spec.md §1、§5.1 L(叠章对照)与 §5.2。只读内容包与站内 shijing-map.json / texts.json;
// 输出 scripts/authored/desk-study/drafts/shijing-derived.json(幂等)。
// --write:把机算字段写进 scripts/authored/desk-study/drafts/shijing.json,只换机算的字段(outline / indexes / xrefs / sets /
//   recite / quiz / paths / stanzas,以及 cards 里 `poem:` 开头的成语卡),人写的(layers、其余 cards)原样保留。
// 过闸用「机算 + 草稿里人写的部分」合起来的包(outline 节点、汇读挂的卡是人写的)。
// 套语重出(xrefs):跨诗相同的四字句,除去 EXCLUDE 表里那些纯语助凑成的;出现在三首以上的,note 写「又见《某》《某》」(超 40 字只列两首加「等」)。
//
// 叠章判法(stanzas):
//   内容包里「一段」多数是一章,但不尽然(《关雎》一章被切成两个对句;秦风《无衣》一章切成两段)。
//   所以先把诗的各段按「每 g 段并成一章」试 g = 1、2、3、4(g 须整除段数、且至少两章):
//   · 相邻两章去标点(含顿号)后,句数相同或相差不超过两句才比;比的办法是字的最长公共子序列(LCS)占较长一章字数的比例,
//     > 0.5 即「这一对相同字过半」。
//   · 一首诗里可比的相邻对中,过半的对数超过一半(且至少一对可比)即算重章。
//   · 先试 g=1;g=1 不重章才依次试 g=2、3、4,取第一个重章的 g(同一首诗不会同时有两种分法都过半,实测见报告)。
//   换掉的字 swaps:每相邻一对,章长相等就逐位比,不等就用 LCS 对齐;未对上的字,先上一章的、后下一章的,
//   依序累进、去重,成单字数组。所以芣苢是「采、有、掇、捋、袺、襭」。
//   stanzas 的 from / to 是整首诗的段范围(不因 g 而变);g>1 的诗写 per: g(一章占几段)。
// 全角标点一律转义写(工具链可能把字面量全角标点静默改成半角)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkStudy, loadBookPack, makeBookGetter } from '../check-desk-study.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'scripts/authored/desk-study/drafts/shijing-derived.json')
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const book = loadBookPack('shijing')
const map = readJson('src/data/ru/shijing-map.json')
const texts = readJson('src/data/ru/texts.json')

// 标点:凡不是汉字的都抹掉;分句用的标点另列
const CLAUSE_SPLIT = /[，。；：？！、,.;:?!]/
const strip = (s) => s.replace(/[^㐀-鿿豈-﫿\u{20000}-\u{2FA1F}]/gu, '')
const clauseCount = (s) => s.split(CLAUSE_SPLIT).filter((x) => strip(x)).length
const chars = (s) => [...strip(s)]

// ——— 诗的切分 ———
const poems = []   // { id, ch, group, name(去书名号), title(段下标), from, to, segs: [原文] }
for (const c of book.chapters) {
  let cur = null
  c.segs.forEach((s, i) => {
    if (s.kind === 'title') {
      cur = { ch: c.no, group: c.title, name: s.o.replace(/[《》]/g, ''), title: i, from: i + 1, to: i, segs: [] }
      poems.push(cur)
    } else if (cur) { cur.to = i; cur.segs.push(s.o) }
  })
}
const dupNames = new Map()
for (const p of poems) dupNames.set(p.name, (dupNames.get(p.name) || 0) + 1)
// 同名诗的称呼:带上所在的组
// 给人看的字一律换成全角标点(表里为了好写用半角,输出前转)
const fw = (s) => s.replace(/,/g, '\uFF0C').replace(/;/g, '\uFF1B').replace(/:/g, '\uFF1A').replace(/\(/g, '\uFF08').replace(/\)/g, '\uFF09')
const label = (p) => (dupNames.get(p.name) > 1 ? fw(`${p.name}(${p.group})`) : p.name)

// 汇读一条落到诗的首句(首章到第一个句末标点;过长取到第一个逗号),免得只见诗题(2026-12-07 第一轮复走:国风各组只列诗题、没有摘句)
function firstLine(p) {
  const o = p.segs[0] || ''
  const cut = (re) => { const m = re.exec(o); return m ? o.slice(0, m.index) : o }
  let k = cut(/[\u3002\uff01\uff1f\uff1b]/u)
  if ([...k].length > 20) k = cut(/[\uff0c\u3002\uff01\uff1f\uff1b]/u)
  return k ? { ch: p.ch, seg: p.from, k } : { ch: p.ch, seg: p.title }
}

// ——— LCS ———
function lcsMatch(a, b) {
  const n = a.length, m = b.length
  const dp = Array.from({ length: n + 1 }, () => new Int16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const ma = new Array(n).fill(false), mb = new Array(m).fill(false)
  let i = 0, j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) { ma[i] = mb[j] = true; i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  return { len: dp[0][0], ma, mb }
}
// 一对相邻章:返回 { comparable, sim, diffA, diffB }
function comparePair(x, y) {
  if (Math.abs(clauseCount(x) - clauseCount(y)) > 2) return { comparable: false }
  const a = chars(x), b = chars(y)
  if (!a.length || !b.length) return { comparable: false }
  let diffA = [], diffB = [], same
  if (a.length === b.length) {                      // 章长相等:逐位比
    same = 0
    a.forEach((ch, k) => { if (ch === b[k]) same++; else { diffA.push(ch); diffB.push(b[k]) } })
  } else {
    const { len, ma, mb } = lcsMatch(a, b)
    same = len
    diffA = a.filter((_, k) => !ma[k]); diffB = b.filter((_, k) => !mb[k])
  }
  return { comparable: true, sim: same / Math.max(a.length, b.length), diffA, diffB }
}
// 人读原文核过、自动取的 g 不对的两首:黄鸟(秦风) 12 段=3 章×4 段,有駜 6 段=3 章×2 段(自动先撞上 g=3)。只改 g,其余照算。
const FORCE_G = { '黄鸟|11': 4, '有駜|29': 2 }
function analyze(p) {
  const fg = FORCE_G[`${p.name}|${p.ch}`]
  const n = p.segs.length
  for (const g of fg ? [fg] : [1, 2, 3, 4]) {
    if (n % g || n / g < 2) continue
    const units = []
    for (let i = 0; i < n; i += g) units.push(p.segs.slice(i, i + g).join(''))
    const pairs = []
    for (let i = 0; i + 1 < units.length; i++) pairs.push(comparePair(units[i], units[i + 1]))
    const comp = pairs.filter((x) => x.comparable)
    const hit = comp.filter((x) => x.sim > 0.5)
    if (comp.length && hit.length * 2 > comp.length) {
      const swaps = []
      for (const pr of pairs) if (pr.comparable && pr.sim > 0.5) for (const ch of [...pr.diffA, ...pr.diffB]) if (!swaps.includes(ch)) swaps.push(ch)
      return { repeat: true, g, stanzas: units.length, swaps }
    }
  }
  // 部分叠咏(主会话 2026-12-01 补):上面「过半的对数超过一半」只认通篇重章,像《关雎》《汉广》《子衿》《淇奥》这类只有两三章叠的就漏了。
  // 再放一档:相邻对里有相同字 ≥ 六成的——章数不超过 5 的有一对即算,章数更多的要有两对(《蓼莪》首尾各一对);
  // 长诗里孤零零一对相似的(《小明》《卷阿》《瞻卬》)不算。这一档写 partial: true,界面上不叠的章标「此章不叠」。
  for (const g of fg ? [fg] : [1, 2, 3, 4]) {
    if (n % g || n / g < 2) continue
    const units = []
    for (let i = 0; i < n; i += g) units.push(p.segs.slice(i, i + g).join(''))
    const pairs = []
    for (let i = 0; i + 1 < units.length; i++) pairs.push(comparePair(units[i], units[i + 1]))
    const strong = pairs.filter((x) => x.comparable && x.sim >= 0.6)
    if (strong.length >= 2 || (strong.length === 1 && units.length <= 5)) {
      const swaps = []
      for (const pr of strong) for (const ch of [...pr.diffA, ...pr.diffB]) if (!swaps.includes(ch)) swaps.push(ch)
      return { repeat: true, partial: true, g, stanzas: units.length, swaps }
    }
  }
  return { repeat: false, g: 1, stanzas: n, swaps: [] }
}

const stanzas = {}
const analysis = new Map()
for (const p of poems) {
  const a = analyze(p); analysis.set(p, a)
  const st = { title: p.title, from: p.from, to: p.to, repeat: a.repeat }
  if (a.repeat && a.g > 1) st.per = a.g
  if (a.partial) st.partial = true
  if (a.repeat && a.swaps.length) st.swaps = a.swaps
  ;(stanzas[p.ch] ||= []).push(st)
}

// ——— 组键与 sets ———
const mapId = new Map(map.regions.map((r) => [r.ch, r.id]))
const groupKey = (ch) => `group:${mapId.get(ch) || 'ch' + ch}`
const sets = {}
for (const c of book.chapters) {
  const items = poems.filter((p) => p.ch === c.no).map((p) => ({ at: firstLine(p), note: p.name }))
  sets[groupKey(c.no)] = { kind: 'topic', name: c.title, items }
}
// ——— indexes ———
const indexes = [{
  key: 'poems', title: '三百零五篇', note: fw('风雅颂、十五国风与各什,依原书次序'),
  items: poems.map((p) => ({ title: label(p), at: { ch: p.ch, seg: p.title }, tags: [groupKey(p.ch)] })),
}]

// ——— outline ———
const SHORT = { // 地域一句,只取 shijing-map.json 里有的话(≤40 字);那里注明出处(郑玄《诗谱》)、「旧说」「诸说不一」的照留
  zhounan: '旧说周公所治之南,约在洛邑以南、汝水汉水之间', shaonan: '旧说召公所治之南,周南以西、江汉上游一带,诸说不一',
  bei: '郑玄《诗谱》:殷都朝歌以北,后并入卫', yong: '郑玄《诗谱》:朝歌以南,亦并入卫', wey: '朝歌以东的卫国本土,淇水流经其间',
  wang: '平王东迁后的王畿,洛邑一带', zheng: '郑国,都新郑,在王畿之东', qi: '齐国,都临淄,在诸国最东、近海',
  wei: '春秋初年的姬姓小国魏(今山西芮城一带)', tang: '即晋国,叔虞始封于唐,在汾水流域',
  qin: '秦国,起于西陲,在诸国最西', chen: '陈国,都宛丘(今河南淮阳)', kuai: '桧(郐)是郑国近旁的小国,为郑所并',
  cao: '曹国,都陶丘(今山东定陶),在卫之东南', bin: '周人先祖公刘所居,泾水流域(今陕西彬州、旬邑一带)',
}
const chTitle = new Map(book.chapters.map((c) => [c.no, c.title]))
const tx = Array.isArray(texts) ? texts.find((x) => x.slug === 'shijing') : (texts.texts || Object.values(texts)).find((x) => x.slug === 'shijing')
const parts = tx.parts
const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
const cnNum = (n) => (n <= 10 ? CN[n] : n < 20 ? '十' + CN[n - 10] : CN[Math.floor(n / 10)] + '十' + CN[n % 10])
// 三体的层卡(人写,在草稿的 cards 里)
const PART_CARD = { 国风: 'l-feng', 小雅: 'l-ya', 大雅: 'l-ya', 颂: 'l-song' }
const partNode = (pt) => {
  const o = { title: pt.title, note: pt.note, from: pt.from, to: pt.to, card: PART_CARD[pt.title] }
  if (pt.title === '国风') {
    o.children = map.regions.map((r) => ({ title: chTitle.get(r.ch), note: fw(SHORT[r.id]), from: r.ch, to: r.ch }))
    o.note = fw('十五国风,周南至豳风')
  } else {
    // 雅颂各组:只写机器数得出的——几首、首篇是哪首
    o.children = []
    for (let ch = pt.from; ch <= pt.to; ch++) {
      const ps = poems.filter((p) => p.ch === ch)
      o.children.push({ title: chTitle.get(ch), note: fw(`${cnNum(ps.length)}首,首篇《${ps[0].name}》`), from: ch, to: ch })
    }
  }
  return o
}
const outline = { kind: 'tree', title: '风雅颂', note: fw('依站内目录的分法,不是原书所分'), nodes: parts.map((pt) => { const n = partNode(pt); if (!n.children.length) delete n.children; return n }) }

// ——— 套语重出 ———
const phrases = new Map() // 四字句 → [{ p, seg, }] 各诗首次出现
for (const p of poems) {
  const seen = new Set()
  p.segs.forEach((s, k) => {
    for (const cl of s.split(CLAUSE_SPLIT)) {
      if ([...cl].length !== 4 || strip(cl) !== cl) continue
      if (seen.has(cl)) continue
      seen.add(cl)
      if (!phrases.has(cl)) phrases.set(cl, [])
      phrases.get(cl).push({ p, seg: p.from + k })
    }
  })
}
// 人核过的排除表:纯语助、泛泛的称说凑成的四字,两处对看没有意思(2026-12-01 核 251 个重出句,删这 7 个)
const EXCLUDE = new Set(['云如之何', '维子之故', '维予与女', '彼君子兮', '亦孔之将', '亦孔之哀', '时靡有争'])
const excluded = []
const xrefs = [], wide = []
const seeNote = (others) => {
  const names = others.map((p) => `《${label(p)}》`)
  const full = `又见${names.join('')}`
  if (full.length <= 40) return full
  return fw(`又见${names.slice(0, 2).join('')}等,共${cnNum(others.length + 1)}首`)
}
for (const [cl, occ] of [...phrases.entries()].filter(([, o]) => o.length >= 2).sort((a, b) => a[1][0].p.ch - b[1][0].p.ch || a[1][0].seg - b[1][0].seg)) {
  if (EXCLUDE.has(cl)) { excluded.push(`${cl}(${occ.map((o) => label(o.p)).join('/')})`); continue }
  if (occ.length >= 3) wide.push({ phrase: cl, n: occ.length })
  for (let i = 0; i + 1 < occ.length; i++) {
    const a = occ[i], b = occ[i + 1]
    // 三首以上:先写下一首,再按书序写其余各首
    const others = [b.p, ...occ.filter((o, j) => j !== i && j !== i + 1).map((o) => o.p)]
    xrefs.push({ from: { ch: a.p.ch, seg: a.seg, k: cl }, to: { ch: b.p.ch, seg: b.seg, k: cl }, kind: 'echo', note: seeNote(others) })
  }
}

// ——— 名篇三十首 ———
// 2026-12-01 人核:换下葛覃、凯风,换上硕鼠、伐檀(站内导读点名的先读篇目与通行选本都有这两首)
const NAMES = ['关雎', '卷耳', '桃夭', '芣苢', '汉广', '采蘋', '甘棠', '柏舟(邶风)', '燕燕', '击鼓', '静女', '相鼠', '氓', '木瓜', '黍离', '君子于役', '采葛', '将仲子', '子衿', '伐檀', '硕鼠', '蒹葭', '无衣(秦风)', '七月', '鹿鸣', '采薇', '鹤鸣', '蓼莪', '文王', '生民']
const reciteMiss = [], reciteAmb = []
const reciteItems = []
// 名单用字与底本不同的(采蘋→底本《采苹》),逐个列在这里并在报告里说明
const VARIANT = { 采蘋: '采苹' }
const aliasHits = []
for (const nm0 of NAMES) {
  const nm = VARIANT[nm0] ?? nm0
  if (nm !== nm0) aliasHits.push(`${nm0}→${nm}`)
  const m = nm.match(/^(.+?)(?:\((.+)\))?$/)
  let cand = poems.filter((p) => p.name === m[1] && (!m[2] || p.group === m[2]))
  if (!cand.length) { reciteMiss.push(nm); continue }
  if (cand.length > 1) { reciteAmb.push(`${nm} → ${cand.map((p) => p.group).join('/')}`); continue }
  const p = cand[0]
  // 内容包里一段不一定是一章(七月、采薇、文王等一章两段),所以 note 只写「第几段 / 共几段」,不说第几章
  for (let k = 0; k < p.segs.length; k++) reciteItems.push({ ch: p.ch, seg: p.from + k, note: `${label(p)} · ${k + 1}/${p.segs.length}` })
}
// 一条是一段(多为一章,关雎这类一章切成两段的按段),App 的「会了 N / 总数」按条计;题名说「三十首」,note 交代计数单位
// (按首计要 App 认「一条 = 一首诗的几段」,Loc 现在只到段或整章——2026-12-07 第一轮复走,交书桌界面)
const recite = [{ title: '名篇三十首', note: fw(`课本与通行选本常选的三十首,共 ${reciteItems.length} 段;一首一张卡,各章都会了才算这首会了`), items: reciteItems }]

// 按名字找诗:「名(组)」消歧;名单用字与底本不同的走 VARIANT;找不到或有歧义直接报错(表是人写的,错了要改表)
function findPoem(nm0) {
  const nm = VARIANT[nm0] ?? nm0
  const m = nm.match(/^(.+?)(?:\((.+)\))?$/)
  const cand = poems.filter((p) => p.name === m[1] && (!m[2] || p.group === m[2]))
  if (cand.length !== 1) throw new Error(`诗名「${nm0}」${cand.length ? '有歧义' : '查不到'}`)
  return cand[0]
}

// ——— 由诗来的成语(cards 里 `poem:<章>.<诗题段>`,只有 name 与 chengyu;供「成语出处」自测)———
// 表是人列的候选;收不收由脚本在那首诗的原文里搜:四字连着出现 → 原文成语;四字按次序出现在同一段、跨度不超过 14 字 → later(后人概括);
// 都搜不到的不收(列在报告里)。from 是原文里的出处句(句末标点为界,太长退到逗号为界)。note 只写站内导读或延伸交代过的话。
const CHENGYU = [
  ['关雎', '窈窕淑女'], ['关雎', '寤寐求之'], ['关雎', '求之不得'], ['关雎', '辗转反侧'],
  ['桃夭', '桃之夭夭', '后人谐音戏用作「逃之夭夭」;原说桃花开得正盛(站内导读)'],
  ['兔罝', '赳赳武夫'], ['采蘩', '夙夜在公'],
  ['击鼓', '死生契阔'], ['击鼓', '执子之手'], ['击鼓', '与子偕老', '后世多引作夫妻誓词;站内延伸以为本是戍卒与同袍的生死之约'],
  ['淇奥', '如切如磋'], ['淇奥', '如琢如磨'],
  ['硕人', '肤如凝脂'], ['硕人', '螓首蛾眉'], ['硕人', '巧笑倩兮'], ['硕人', '美目盼兮'],
  ['氓', '总角之宴'], ['氓', '言笑晏晏'], ['氓', '信誓旦旦'], ['氓', '二三其德'], ['氓', '夙兴夜寐'],
  ['伯兮', '首如飞蓬'], ['采葛', '一日三秋'], ['将仲子', '人言可畏'],
  ['风雨', '风雨如晦'], ['风雨', '鸡鸣不已'], ['椒聊', '硕大无朋'],
  ['伐檀', '不稼不穑'], ['硕鼠', '适彼乐土'], ['七月', '七月流火'], ['鸱鸮', '未雨绸缪'],
  ['伐木', '出谷迁乔'], ['常棣', '兄弟阋墙'], ['采薇', '杨柳依依'], ['采薇', '雨雪霏霏'], ['鹤鸣', '他山之石'],
  ['十月之交', '高岸为谷'], ['十月之交', '深谷为陵'],
  ['小旻', '战战兢兢', '原是乱世里的真实恐惧,不是一个修辞(站内导读)'], ['小旻', '如临深渊'], ['小旻', '如履薄冰'],
  ['采菽', '优哉游哉'], ['文王', '济济多士'], ['文王', '天命靡常'], ['文王', '自求多福'],
  ['大明', '天作之合'], ['大明', '小心翼翼'], ['旱麓', '鸢飞鱼跃'], ['板', '不可救药'],
  ['荡', '靡不有初'], ['荡', '鲜克有终'], ['荡', '殷鉴不远'],
  ['抑', '白圭之玷'], ['抑', '投桃报李'], ['抑', '不愧屋漏'],
  ['云汉', '兢兢业业'], ['烝民', '明哲保身', '今多含贬义;原是赞语,说仲山甫明理通达,既能担事又能保全自身(站内导读)'],
  ['敬之', '高高在上'], ['敬之', '日就月将'],
  // 搜不到、不收的(留在表里,报告里列出):耳提面命(《抑》作「匪面命之，言提其耳」,次序不合)
  ['抑', '耳提面命'],
]
const SENT_END = /[。；？！]/, CLAUSE_END = /[，。；？！：、]/
function sourceSpan(t, s, e) {   // 把 [s,e) 扩到句末标点为界;超过 24 字退到逗号为界
  const grow = (re) => { let a = s, b = e; while (a > 0 && !re.test(t[a - 1])) a--; while (b < t.length && !re.test(t[b])) b++; return t.slice(a, b) }
  const sent = grow(SENT_END)
  return [...sent].length <= 24 ? sent : grow(CLAUSE_END)
}
function findChengyu(p, w) {
  for (let k = 0; k < p.segs.length; k++) {
    const t = p.segs[k], i = t.indexOf(w)
    if (i >= 0) return { at: { ch: p.ch, seg: p.from + k }, from: sourceSpan(t, i, i + w.length), later: false }
  }
  for (let k = 0; k < p.segs.length; k++) {
    const t = p.segs[k]
    for (let s = 0; s < t.length; s++) {
      if (t[s] !== w[0]) continue
      let j = 1, i = s + 1
      for (; i < t.length && j < w.length; i++) if (t[i] === w[j]) j++
      if (j === w.length && i - s <= 14) return { at: { ch: p.ch, seg: p.from + k }, from: sourceSpan(t, s, i), later: true }
    }
  }
  return null
}
const chengyuCards = {}, chengyuMiss = [], chengyuLater = []
for (const [nm, w, note] of CHENGYU) {
  const p = findPoem(nm)
  const hit = findChengyu(p, w)
  if (!hit) { chengyuMiss.push(`${w}(${nm})`); continue }
  const key = `poem:${p.ch}.${p.title}`
  const c = (chengyuCards[key] ||= { name: label(p), chengyu: [] })
  const cy = { text: w, from: hit.from }
  if (hit.later) { cy.later = true; chengyuLater.push(`${w}←${hit.from}`) }
  if (note) cy.note = fw(note)
  cy.at = hit.at
  c.chengyu.push(cy)
}
// 诗目里有成语卡的诗挂上卡
for (const it of indexes[0].items) { const k = `poem:${it.at.ch}.${it.at.seg}`; if (chengyuCards[k]) it.card = k }

const quiz = [{ kind: 'next-line', title: '接下句 · 名篇', recite: '名篇三十首' }, { kind: 'chengyu-source', title: '成语出自哪首' }]

// ——— 同题汇读(sets,kind topic)———
// 只收站内书级导读或各组延伸明说过题材的诗;没交代的不硬归。卡是人写的(草稿 cards 里的 t-*),这里只挂键。
const THEMES = [
  ['topic:hunjia', '婚嫁', 't-hunjia', ['桃夭', '摽有梅', '著', '绸缪', '大明']],
  ['topic:liange', '恋歌 · 今人读法', 't-liange', ['关雎', '野有死麕', '静女', '桑中', '木瓜', '将仲子', '狡童', '褰裳', '野有蔓草', '溱洧', '东方之日', '月出', '泽陂']],
  ['topic:zhengyi', '行役征戍', 't-zhengyi', ['击鼓', '君子于役', '扬之水(王风)', '陟岵', '鸨羽', '东山', '采薇', '鸿鴈', '大东']],
  ['topic:nongshi', '农事', 't-nongshi', ['七月', '甫田(甫田之什)', '大田', '臣工', '噫嘻', '丰年', '载芟', '良耜']],
  ['topic:yanxiang', '燕飨', 't-yanxiang', ['鹿鸣', '伐木', '南有嘉鱼', '南山有台', '蓼萧', '湛露', '彤弓', '菁菁者莪', '瞻彼洛矣', '裳裳者华', '桑扈', '鸳鸯', '頍弁', '鱼藻', '采菽']],
  ['topic:jisi', '祭祀', 't-jisi', ['采蘩', '采苹', '清庙', '我将', '时迈', '有瞽', '雝', '载见', '丝衣', '那']],
  ['topic:yuanci', '怨刺', 't-yuanci', ['伐檀', '硕鼠', '株林', '黄鸟(秦风)', '节南山', '正月', '十月之交', '北山', '荡']],
  ['topic:shishi', '周人自述的来历', 't-shishi', ['生民', '公刘', '緜', '皇矣', '大明']],
]
for (const [key, name, card, names] of THEMES) {
  sets[key] = { kind: 'topic', name, card, items: names.map((nm) => { const p = findPoem(nm); return { at: firstLine(p), note: label(p) } }) }
}

// ——— paths ———
const FIRST = ['关雎', '桃夭', '蒹葭', '硕鼠', '黍离', '氓', '静女', '无衣(秦风)', '七月']   // 站内书级导读「从哪儿读起」开列的
const poemSegs = (p) => Array.from({ length: p.to - p.title + 1 }, (_, i) => ({ ch: p.ch, seg: p.title + i }))
const paths = [
  { key: 'daodu', title: '先读九首', note: fw('依站内导读:关雎、桃夭、蒹葭、硕鼠等,再读七月'), items: FIRST.flatMap((nm) => poemSegs(findPoem(nm))) },
  { key: 'first', title: '先读二南', note: fw('依站内书目的读法提示:周南、召南'), items: [{ ch: 1 }, { ch: 2 }] },
  { key: 'guofeng', title: '只读国风', items: Array.from({ length: 15 }, (_, i) => ({ ch: i + 1 })) },
  { key: 'ya', title: '雅', note: '小雅、大雅', items: Array.from({ length: 10 }, (_, i) => ({ ch: 16 + i })) },
  { key: 'song', title: '颂', note: '周颂、鲁颂、商颂', items: Array.from({ length: 5 }, (_, i) => ({ ch: 26 + i })) },
]

const derived = { book: 'shijing', v: 1, outline, indexes, xrefs, sets, recite, quiz, paths, stanzas, cards: chengyuCards }
fs.writeFileSync(OUT, JSON.stringify(derived, null, 2) + '\n')

// ——— 合进草稿(--write)———
const DRAFT = path.join(ROOT, 'scripts/authored/desk-study/drafts/shijing.json')
const MACHINE = ['outline', 'indexes', 'xrefs', 'sets', 'recite', 'quiz', 'paths', 'stanzas']
const KEY_ORDER = ['book', 'v', 'layers', 'cards', 'outline', 'indexes', 'xrefs', 'sets', 'recite', 'quiz', 'paths', 'stanzas']
function merge(draft) {
  const out = { ...draft, book: 'shijing', v: 1 }
  for (const k of MACHINE) out[k] = derived[k]
  const human = Object.fromEntries(Object.entries(draft.cards || {}).filter(([k]) => !k.startsWith('poem:')))
  out.cards = { ...human, ...chengyuCards }
  return Object.fromEntries([...KEY_ORDER.filter((k) => k in out), ...Object.keys(out).filter((k) => !KEY_ORDER.includes(k))].map((k) => [k, out[k]]))
}
const draft0 = fs.existsSync(DRAFT) ? JSON.parse(fs.readFileSync(DRAFT, 'utf8')) : {}
const merged = merge(draft0)
if (process.argv.includes('--write')) { fs.writeFileSync(DRAFT, JSON.stringify(merged, null, 2) + '\n'); console.log('写入', path.relative(ROOT, DRAFT)) }

// ——— 报告 ———
const reps = [...analysis.entries()].filter(([, a]) => a.repeat)
console.log(`诗 ${poems.length} 首(诗题段缺失:${book.chapters.length && poems.length === 305 ? '无' : '数目不是 305!'});重章 ${reps.length} 首`)
console.log('键数:', { outline: outline.nodes.length, indexes: indexes[0].items.length, sets: Object.keys(sets).length, xrefs: xrefs.length, recite: reciteItems.length, quiz: quiz.length, paths: paths.length, stanzas: Object.values(stanzas).reduce((n, l) => n + l.length, 0) })
console.log('g>1 的重章诗:', reps.filter(([, a]) => a.g > 1).map(([p, a]) => `${label(p)}(g=${a.g})`).join('、') || '无')
for (const nm of ['芣苢', '蒹葭', '硕鼠', '采葛', '桃夭', '无衣']) for (const p of poems.filter((x) => x.name === nm)) { const a = analysis.get(p); console.log(` ${label(p)}: repeat=${a.repeat} g=${a.g} 章数=${a.stanzas} swaps=${a.swaps.join('')}`) }
for (const [p, a] of reps.filter(([, a]) => a.g > 1)) {
  const units = []
  for (let i = 0; i < p.segs.length; i += a.g) units.push([...strip(p.segs.slice(i, i + a.g).join(''))].slice(0, 10).join(''))
  console.log(` 核 ${label(p)} g=${a.g} ${units.length}章:`, units.join(' / '))
}
console.log('名单异体改用底本字:', aliasHits.join('、') || '无')
console.log('名篇查不到:', reciteMiss.join('、') || '无', ' 有歧义:', reciteAmb.join('; ') || '无')
const kept = new Set(xrefs.map((x) => x.from.k))
console.log(`套语 xrefs ${xrefs.length} 条,留 ${kept.size} 句;删 ${excluded.length} 句:`, excluded.join(' '))
console.log(`三首以上 ${wide.length} 句:`, wide.map((w) => `${w.phrase}×${w.n}`).join(' '))
console.log(`成语卡 ${Object.keys(chengyuCards).length} 首 ${Object.values(chengyuCards).reduce((n, c) => n + c.chengyu.length, 0)} 条;后人概括:`, chengyuLater.join(' '), ' 搜不到不收:', chengyuMiss.join(' ') || '无')
console.log('同题:', THEMES.map(([k, n, , l]) => `${n}${l.length}`).join(' '))
console.log('同名诗:', [...dupNames].filter(([, n]) => n > 1).map(([k, n]) => `${k}×${n}`).join(' '))

// ——— 过闸 ———
// 合起来过闸(outline / sets 挂的卡是人写的,草稿还没有时这几条会报「没定义」)
const r = checkStudy(merged, book, { books: makeBookGetter() })
console.log('checkStudy(机算 + 草稿人写):', JSON.stringify(r, null, 1).slice(0, 3000))
