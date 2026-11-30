// 观象 · 书桌:《孟子》读法包的机派生部分。 node scripts/desk/study/derive-mengzi.mjs [--write] [--report]
// 规格 docs/desk-reading-spec.md §5.1 / §5.1b / §5.2「孟子」。
//
// 派生五样:
//   1. 章界 → marks[ch][seg].open / close = "zhang:<篇序>.<章序>"。机初定(规则见 machineStarts),
//      再对着朱熹《孟子集注》的通行分章(ZHU)逐篇核章数;规则判错的用 FIX 表改(每篇写理由),核不上直接报错退出。
//   2. 说话人 → marks[ch][seg].says = [{k, who, n?}]。顶层引语(不在别人话里的「」)前那一小句是引子;
//      引子里的人名定说话人(最后一小句有人名取它,否则取最先出现的;「王」「公」按本章的君主);
//      只有「曰 / 对曰 / 问曰」或段首直接是「」的,按本章对话的两方轮换推(某问 / 谓 / 告 / 见某,另一方是被问的人,没写默认孟子)。
//      别人话里的引语只收两类:引孔子(「孔子曰」「仲尼曰」)与引书(《诗》《书》《礼》《志》、传、谚……)。
//      判不了的引子不标(--report 列出来),判错的用 TURN_FIX 逐段指定(每条写理由;全书约四十处)。
//   3. speakers:开过口的人 + 引书(kind: "book";诗带 book: "shijing")。
//   4. 跨书互指 xrefs:引《诗》→ 诗经内容包(只比汉字,逐字相同的带 k,k 从诗经原文切,跨段的取起头那段并注「连引下文」;
//      字有出入的不带 k,note 注明);引孔子的话 → 论语同文做 echo:机器探(连续 ≥ 6 个汉字相同),两边 k 由 ECHO 表定、脚本核子串。
//   5. 按人汇读 sets["person:<id>"] 的 items:取站内 src/data/ru/mengzi-people.json(与书桌内容包坐标一致,逐条以子串核过),
//      每条 note 写所在章的指认名(「梁惠王上 · 七」)。
//
// --write:写进 scripts/authored/desk-study/drafts/mengzi.json,只换机算的字段
//   (marks 里的 open / close / says、speakers 的名字、引诗与论语同文的 xrefs、person 类 sets 的 items、
//   节卡 zhang:* 的 name / short),人写的字段(gist、节卡的 brief、别的卡、骨架、汇读……)不动。幂等。
// 人写的部分不在这里:直接写在草稿里(起草时用的生成脚本留在会话 scratchpad,不入库)。
// 全角标点一律用转义或从原文切,不写字面量判断。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadBookPack } from '../check-desk-study.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const DRAFT = path.join(ROOT, 'scripts/authored/desk-study/drafts/mengzi.json')
const PEOPLE_IDX = path.join(ROOT, 'src/data/ru/mengzi-people.json')

const book = loadBookPack('mengzi')
const shijing = loadBookPack('shijing')
const lunyu = loadBookPack('lunyu')
const segsOf = (bk, ch) => bk.chapters.find((c) => c.no === ch).segs.map((s) => s.o)

const LQ = '「', RQ = '」', LQ2 = '『', RQ2 = '』'
const STOP = new Set(['。', '！', '？', '；'])   // 。！？；
const COMMA = '，', COLON = '：'

// —— 章界 ——
// 朱熹《孟子集注》各篇章数(梁惠王上 7 … 尽心下 38,共 260)
export const ZHU = [7, 16, 9, 14, 5, 10, 28, 33, 9, 9, 20, 16, 46, 38]
export const PIAN = book.chapters.map((c) => c.title)
const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
export const cnNum = (n) => (n <= 10 ? CN[n] : n < 20 ? '十' + CN[n - 10] : CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : ''))
export const zhangName = (p, n) => `${PIAN[p - 1]} · ${cnNum(n)}`

// 段首是这些的,接着上一段(同一场对话)
const CONT = /^(曰|「|对曰|对。|然|他日|王曰|王说|王笑|王顾|王勃|王色|公曰|孟子对)/
// 曰 「 对曰 对。 然 他日 王曰 王说 王笑 王顾 王勃 王色 公曰 孟子对
const MENG = '孟子'   // 孟子
/**
 * 机初定:第 0 段起一章;段首是「孟子…」(孟子曰 / 见 / 谓 / 之 / 去……,不含「孟子对」)起新章——
 * 但上一段若是别人单独一段的话头(自成一章的头、内有「曰:「」),「孟子曰」是作答,不另起;
 * 段首不是「曰 / 「 / 对曰 / 然 / 他日 / 王曰……」这类接话的(某问曰、某曰、叙事句)起新章。
 */
export function machineStarts(segs) {
  const out = []
  for (let i = 0; i < segs.length; i++) {
    const t = segs[i]
    if (i === 0) { out.push(i); continue }
    if (t.startsWith(MENG) && !t.startsWith(MENG + '对')) {
      const prev = segs[i - 1]
      const prevIsLoneAsk = out.at(-1) === i - 1 && !prev.startsWith(MENG) && prev.includes('曰' + COLON + LQ)
      if (!prevIsLoneAsk) out.push(i)
      continue
    }
    if (!CONT.test(t)) out.push(i)
  }
  return out
}
// 规则判错处:add 补上的章首、drop 去掉的章首(段下标);skip 不归任何一章的段。每篇的理由写在 why。
export const FIX = {
  2: { drop: [3, 63, 68], why: '「王变乎色」是庄暴章里的接话;乐正子入见、乐正子见孟子两段都属鲁平公将出章(集注同章)' },
  4: { add: [61], drop: [0, 4, 6, 7, 8, 10, 23, 24, 25, 28, 34, 37, 40, 49, 52, 53, 55, 58, 60], skip: [0],
       why: '第 0 段只「公孙丑」三字,是篇题残留,不入章;将朝王章(明日出吊 / 问疾 / 宿景丑氏 / 景子两问)、蚔蛙章、出吊于滕章、沈同章(或问)、燕人畔章(陈贾)、致为臣而归章、宿于昼章、尹士章都是叙事与对话交替,规则在叙事句处多切;「孟子去齐,充虞路问」因上段「尹士闻之,曰」自成一头被误并,补回' },
  5: { drop: [1, 4, 6, 8, 10, 11, 13, 14, 15, 16, 17, 20, 21, 22, 50, 51, 52, 53, 54],
       why: '本篇五章都是长篇叙事加往返转述(世子自楚反、然友往返问丧、为国与毕战问井地、许行与陈相、徐辟转告夷之),规则在每个叙事句处都切了' },
  7: { drop: [30], why: '「乐正子见孟子」接上段「从于子敖之齐」,集注同章' },
  8: { add: [2, 32], drop: [27, 37],
       why: '「孟子告齐宣王」「孟子曰:君子所以异于人」两章,上一段(子产、公行子)各自成头,规则误当作发问而并入;公明仪之问属逢蒙章,子思居卫与曾子居武城及其后「孟子曰」集注合为一章' },
  9: { drop: [2, 6, 8, 14, 20], why: '万章、咸丘蒙问后孟子另段作答,接着的追问(「万章曰」「咸丘蒙曰」)仍是同一章' },
  10: { drop: [4, 15, 28, 42, 48], why: '「伯夷,圣之清者也」与上四段集注同章;「万章曰」的追问(御人、馈粟、庶人往役、君命召)仍是同一章' },
  11: { drop: [23, 24, 25, 26], why: '孟季子问公都子章:公都子不能答、孟子教以答语、季子再难、公都子再答,集注合为一章' },
  12: { drop: [5, 6, 25, 35, 46], why: '任人问屋庐子章(屋庐子以告、孟子教答)、孟子居邹章(屋庐子问)、鲁欲使慎子章(慎子不悦)、乐正子为政章(公孙丑问)都是一事连写' },
  13: { drop: [48, 53], why: '「孟子自范之齐」与「王子宫室」、「齐宣王欲短丧」与「王子有其母死者」,集注各合为一章' },
  14: { drop: [1, 39, 40, 43, 53, 63], why: '公孙丑问「何谓也」接上段;盆成括章、馆于上宫章、羊枣章、乡原章都是一事里叙事与问答连写' },
}
/** 各篇章首(段下标)与不入章的段 */
export function zhangStarts() {
  const res = {}
  for (const c of book.chapters) {
    const segs = c.segs.map((s) => s.o)
    const m = machineStarts(segs)
    const f = FIX[c.no] || {}
    const set = new Set(m)
    for (const d of f.drop || []) set.delete(d)
    for (const a of f.add || []) set.add(a)
    const starts = [...set].sort((a, b) => a - b)
    res[c.no] = { machine: m, starts, skip: f.skip || [], segs: segs.length }
  }
  return res
}
/** 章 → [{p, n, from, to}] */
export function zhangList() {
  const zs = zhangStarts()
  const out = []
  for (const c of book.chapters) {
    const { starts, segs } = zs[c.no]
    starts.forEach((s, i) => {
      let to = (i + 1 < starts.length ? starts[i + 1] : segs) - 1
      out.push({ p: c.no, n: i + 1, from: s, to, key: `zhang:${c.no}.${i + 1}`, name: zhangName(c.no, i + 1) })
    })
  }
  return out
}

// —— 说话人 ——
// id · name · forms 作引子主语时的字样 · set 是否建按人汇读(由人写的那份 sets 决定,这里只登记)
export const PEOPLE = [
  { id: 'mengzi', name: '孟子', short: '孟', forms: ['孟子', '轲'] },   // 孟子 / 轲(「轲也请无问其详」不作引子,不会命中)
  { id: 'lianghuiwang', name: '梁惠王', forms: ['梁惠王'] },
  { id: 'liangxiangwang', name: '梁襄王', forms: ['梁襄王'] },
  { id: 'qixuanwang', name: '齐宣王', forms: ['齐宣王', '宣王'] },
  { id: 'qiwang', name: '齐王', note: '书中只称「王」、未出名号的齐王' },
  { id: 'tengwengong', name: '滕文公', forms: ['滕文公', '世子'] },  // 世子
  { id: 'zoumugong', name: '邹穆公', forms: ['穆公'] },
  { id: 'lupinggong', name: '鲁平公', forms: ['鲁平公'] },
  { id: 'zangcang', name: '臧仓', forms: ['臧仓'] },
  { id: 'zhuangbao', name: '庄暴', forms: ['庄暴'] },
  { id: 'gongsunchou', name: '公孙丑', forms: ['公孙丑'] },
  { id: 'wanzhang', name: '万章', forms: ['万章'] },
  { id: 'gongduzi', name: '公都子', forms: ['公都子'] },
  { id: 'yuezhengzi', name: '乐正子', forms: ['乐正子'] },
  { id: 'chongyu', name: '充虞', forms: ['充虞'] },
  { id: 'chenzhen', name: '陈臻', forms: ['陈臻', '陈子'] },
  { id: 'xupi', name: '徐辟', forms: ['徐子', '徐辟'] },
  { id: 'wuluzi', name: '屋庐子', forms: ['屋庐子'] },
  { id: 'xianqiumeng', name: '咸丘蒙', forms: ['咸丘蒙'] },
  { id: 'taoying', name: '桃应', forms: ['桃应'] },
  { id: 'gaozi', name: '告子', forms: ['告子'] },
  { id: 'gaozi2', name: '高子', forms: ['高子'] },
  { id: 'chunyukun', name: '淳于髡', forms: ['淳于髡'] },
  { id: 'chenxiang', name: '陈相', forms: ['陈相'] },
  { id: 'yizhi', name: '夷之', forms: ['夷子', '夷之'] },
  { id: 'jingzi', name: '景丑', forms: ['景子'] },
  { id: 'chendai', name: '陈代', forms: ['陈代'] },
  { id: 'jingchun', name: '景春', forms: ['景春'] },
  { id: 'zhouxiao', name: '周霄', forms: ['周霄'] },
  { id: 'pengeng', name: '彭更', forms: ['彭更'] },
  { id: 'daibusheng', name: '戴不胜', forms: ['戴不胜'] },
  { id: 'daiyingzhi', name: '戴盈之', forms: ['戴盈之'] },
  { id: 'kuangzhang', name: '匡章', forms: ['匡章'] },
  { id: 'shentong', name: '沈同', forms: ['沈同'] },
  { id: 'chenjia', name: '陈贾', forms: ['陈贾'] },
  { id: 'kongjuxin', name: '孔距心', note: '平陆大夫' },
  { id: 'yinshi', name: '尹士', forms: ['尹士'] },
  { id: 'mengzhongzi', name: '孟仲子', forms: ['孟仲子'] },
  { id: 'mengjizi', name: '孟季子', forms: ['孟季子', '季子'] },
  { id: 'caojiao', name: '曹交', forms: ['曹交'] },
  { id: 'songkeng', name: '宋牼', forms: ['宋牼'] },
  { id: 'renren', name: '任人', forms: ['任人'], note: '任国人' },
  { id: 'shenzi', name: '慎子', forms: ['慎子'] },
  { id: 'baigui', name: '白圭', forms: ['白圭'] },
  { id: 'beigongqi', name: '北宫锜', forms: ['北京锜'] },   // 底本作「北京锜」(北宫锜)
  { id: 'wangzidian', name: '王子垫', forms: ['王子垫'] },
  { id: 'songgoujian', name: '宋句践', forms: ['宋句践'] },
  { id: 'moji', name: '貉稽', forms: ['貉稽'] },
  { id: 'haoshengbuhai', name: '浩生不害', forms: ['浩生不害'] },
  { id: 'gongmingyi', name: '公明仪', forms: ['公明仪'] },
  { id: 'chuzi', name: '储子', forms: ['储子'] },
  { id: 'menren', name: '门人', forms: ['门人'] },
  { id: 'huo', name: '或人', forms: ['或'] },
  { id: 'wanghuan', name: '王驩', forms: ['右师', '王驩'] },
  { id: 'zengzi', name: '曾子', forms: ['曾子'] },
  { id: 'zisi', name: '子思', forms: ['子思'] },
  { id: 'zuoyou', name: '左右', note: '曾子身边的人' },
  { id: 'shenyouxing', name: '沈犹行', forms: ['沈犹行'] },
  { id: 'xuxing', name: '许行', forms: ['许行'] },
  { id: 'fuxiong', name: '父兄百官', note: '滕国的宗亲与群臣' },
  { id: 'qiren', name: '齐人', note: '议论孟子的齐国人' },
  { id: 'ke', name: '客', note: '欲为齐王留孟子的人' },
  { id: 'kongzi', name: '孔子', forms: ['孔子', '仲尼'] },
]
// 引书:k 是引出这句的那几个字(别人话里的引语)
export const BOOKS = [
  { id: 'shi', name: '诗', book: 'shijing', ks: ['《诗》云', '《诗》曰', '诗云', '诗曰', '鲁颂曰', '《云汉》之诗曰'] },
  { id: 'shu', name: '书', ks: ['《书》曰', '书曰', '《汤誓》曰', '《太甲》曰', '《康诰》曰', '《太誓》曰', '《泰誓》曰', '《尧典》曰', '《伊训》曰'] },
  { id: 'li', name: '礼', ks: ['《礼》曰'] },
  { id: 'zhi', name: '志', ks: ['《志》曰'] },
  { id: 'zhuan', name: '传', ks: ['传曰'] },
  { id: 'yan', name: '谚', ks: ['夏谚曰', '齐人有言曰', '语云'] },
]
const KONGZI_NESTED = ['孔子曰', '仲尼曰']   // 孔子曰 仲尼曰
const KING_OF = [['梁惠王', 'lianghuiwang'], ['梁襄王', 'liangxiangwang'], ['齐宣王', 'qixuanwang'], ['宣王', 'qixuanwang'], ['滕文公', 'tengwengong'], ['穆公', 'zoumugong'], ['鲁平公', 'lupinggong']]
const QI_PIAN = new Set([2, 4, 8, 10])   // 这些篇里没写名号的「王」是齐王

/** 一段里的顶层引语与它前面的引子:[{intro, pos}] */
function topQuotes(t) {
  const res = []
  let depth = 0, last = 0
  const chars = [...t]
  let off = 0
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]
    if (ch === LQ || (ch === LQ2 && depth > 0)) {
      if (depth === 0 && ch === LQ) {
        const intro = chars.slice(last, i).join('')
        res.push({ intro, posChar: i, off })
      }
      depth++
    } else if (ch === RQ || ch === RQ2) {
      depth = Math.max(0, depth - 1)
      if (depth === 0) last = i + 1
    } else if (depth === 0 && STOP.has(ch)) last = i + 1
    off += ch.length
  }
  return res
}
function trimIntro(s) {
  let x = s.replace(/^[\s，、]+/, '').replace(/[\s：，:]+$/, '')
  return x
}
function personIn(s) {
  let best = null
  for (const p of PEOPLE) for (const f of p.forms || []) {
    const i = s.indexOf(f)
    if (i >= 0 && (!best || i < best.i || (i === best.i && f.length > best.f.length))) best = { i, f, id: p.id }
  }
  return best
}
const ALT_ONLY = /^(曰|对曰|问曰|对|又曰|且曰)$/   // 曰 对曰 问曰 对 又曰 且曰
const KING_WORD = /^(王|公)/   // 王 公

// 机械判不了 / 判错的:键「篇.段」→ 这一段各处顶层引语依次是谁说的(id;null = 不标),k 仍从原文切
export const TURN_FIX = {
  '1.16': ['mengzi'],                     // 孟子见梁襄王。出,语人曰
  '2.0': ['zhuangbao', 'zhuangbao'],      // 庄暴见孟子……曰:「好乐何如?」仍是庄暴问
  '2.2': ['mengzi'],                      // 他日见于王,曰
  '2.61': ['zangcang'],                   // 臧仓劝阻,孟子不在场
  '2.64': ['lupinggong'], '2.65': ['yuezhengzi'], '2.66': ['lupinggong'], '2.67': ['yuezhengzi'],   // 乐正子与鲁平公对答
  '3.1': ['mengzi', 'mengzi'],            // 孟子述曾西之言后「曰:管仲,曾西之所不为也」仍是孟子
  '4.6': ['mengzhongzi', null],           // 「使数人要于路曰」是孟仲子派人传话,不标
  '4.15': ['kongjuxin'],                  // 平陆大夫孔距心
  '4.20': ['mengzi'],                     // 他日,见于王曰
  '4.24': ['qiren'],
  '4.36': ['qiwang'],                     // 燕人畔,王曰
  '4.39': ['chenjia'], '4.40': ['chenjia'],   // 陈贾对王、见孟子问
  '4.49': ['qiwang'], '4.51': ['qiwang'], // 王就见孟子曰;他日王谓时子曰
  '4.55': ['ke'],
  '5.5': ['fuxiong', 'fuxiong'],          // 父兄百官……曰:「吾有所受之也」仍是父兄百官
  '5.6': ['tengwengong'],                 // (世子)谓然友曰
  '5.20': ['chenxiang'],                  // 陈相与其弟辛……曰
  '5.22': ['chenxiang'],                  // 陈相见孟子,道许行之言曰(说话的是陈相)
  '5.42': ['mengzi'], '5.43': ['mengzi'], '5.44': ['mengzi'], '5.45': ['mengzi'],   // 孟子驳许行,连说四段
  '6.25': ['daibusheng'],
  '8.36': ['huo', 'zengzi', 'zengzi', 'zuoyou', 'shenyouxing'],   // 曾子居武城:或曰 / 曾子两答 / 左右 / 沈犹行
  '8.41': [null, null],
  '11.17': ['gongduzi'],                  // 孟季子问公都子,答的是公都子
  '12.1': ['wuluzi'], '12.3': ['wuluzi'], '12.4': ['renren'],   // 任人问屋庐子:「礼重」两答是屋庐子(引子「任人有问屋庐子」里「有问」规则认不出被问者)
  '12.19': ['mengzi'], '12.20': ['songkeng'],   // 孟子遇宋牼于石丘
  '12.25': ['wuluzi'], '12.26': ['mengzi', 'wuluzi'],   // 屋庐子问、孟子答、屋庐子答或人                   // 齐人妻妾的话在孟子讲的故事里,不标
}

export function deriveSays(zhangs) {
  const marks = {}
  const log = []
  for (const z of zhangs) {
    const segs = segsOf(book, z.p)
    const zText = segs.slice(z.from, z.to + 1).join('')
    let king = null
    for (const [w, id] of KING_OF) if (zText.includes(w)) { king = id; break }
    if (!king && QI_PIAN.has(z.p)) king = 'qiwang'
    let last = null, other = null, prev = null
    for (let s = z.from; s <= z.to; s++) {
      const t = segs[s]
      const says = []
      // 顶层
      const key = `${z.p}.${s}`
      const fixed = TURN_FIX[key]
      const turns = topQuotes(t)
      // 没有引语的叙事段:段首是某人(「公都子以告」「徐子以告夷子」)的,算他刚开过口,下一个「曰」轮到对方
      if (!turns.length) {
        const p0 = personIn(t)
        const setLast = (id) => { prev = id !== 'mengzi' ? 'mengzi' : last; last = id; if (id !== 'mengzi') other = id }   // 「公都子以告」:接着是孟子开口
        if (p0 && p0.i === 0) setLast(p0.id)
        else if (KING_WORD.test(t) && king) setLast(king)   // 「王笑而不言」
      }
      turns.forEach((q, qi) => {
        let intro = trimIntro(q.intro)
        // 轮换:对话的两方是最近开口的两个人;只知道一方的,另一方默认孟子(孟子开口的,另一方是本章的君主)
        const alt = () => (prev && prev !== last ? prev : last === 'mengzi' ? other || king : last ? 'mengzi' : null)
        let who = null, how = '', pairWith = null
        if (fixed && fixed[qi] !== undefined) { who = fixed[qi]; how = 'fix' }
        else if (!intro) { who = alt(); how = 'bare' }
        else {
          // 引子里最后一小句若有人名(「鲁平公将出,嬖人臧仓者请曰」),取它;否则取引子里最先出现的人名(「孟子谓齐宣王,曰」)
          const lastClause = intro.includes(COMMA) ? intro.slice(intro.lastIndexOf(COMMA) + 1) : null
          const pl = lastClause && personIn(lastClause)
          const p = pl || personIn(intro)
          if (p) {
            who = p.id; how = 'name'; if (pl) intro = lastClause
            // 「某问 / 谓 / 告某曰」:被问的那一方是对话的另一方
            const rest = intro.slice(intro.indexOf(p.f) + p.f.length)
            const q2 = /^(\u95EE|\u8C13|\u544A|\u89C1|\u95EE\u4E8E)/.test(rest) && personIn(rest)   // 问 谓 告 见
            pairWith = q2 && q2.id !== who ? q2.id : null
          }
          else if (KING_WORD.test(intro) && king) { who = king; how = 'king' }
          else if (ALT_ONLY.test(intro)) { who = alt(); how = 'alt' }
        }
        if (!who) { if (intro) log.push({ at: key, intro, why: 'unresolved' }); return }
        if (who !== 'mengzi') other = who
        // 对话的另一方:点了名的开口(含覆盖表),另一方是他问 / 谓 / 告 / 见的那个人,没写就默认孟子;轮换推出来的,另一方是上一个开口的
        if (how === 'name' || how === 'fix') prev = pairWith || (who !== 'mengzi' ? 'mengzi' : last !== 'mengzi' ? last : prev)
        else if (who !== last) prev = last
        if (pairWith && pairWith !== 'mengzi') other = pairWith
        last = who
        if (!intro) return                       // 没有引子的接话:只用来推轮换,不标
        // k:引子太长的,取最后一小句
        let k = intro
        if ([...k].length > 12 && k.includes(COMMA)) k = k.slice(k.lastIndexOf(COMMA) + 1)
        says.push({ k, who, how, pos: q.off })
      })
      // 别人话里的引孔子、引书
      for (const kz of KONGZI_NESTED) scanNested(t, kz, 'kongzi', says)
      for (const b of BOOKS) for (const kk of b.ks) scanNested(t, kk, b.id, says)
      let final = dedupe(t, says)
      if (final.length) {
        ;(marks[z.p] ??= {})[s] = { says: final.map(({ k, who, n }) => (n ? { k, who, n } : { k, who })) }
        for (const x of says) if (x.how !== 'name' && x.how !== 'nested') log.push({ at: key, intro: x.k, who: x.who, why: x.how })
      }
    }
  }
  return { marks, log }
}
function scanNested(t, kk, who, says) {
  let from = 0
  for (;;) {
    const i = t.indexOf(kk, from)
    if (i < 0) break
    // 后面紧跟 :『 或 :「 才算引语
    const after = t.slice(i + kk.length, i + kk.length + 2)
    if (t[i - 1] === '其' && kk.startsWith('诗')) { from = i + kk.length; continue }   // 「其诗曰」(徵招角招)不是《诗》
    if (after.startsWith(COLON) || after.startsWith(LQ2) || after.startsWith(LQ) || after.startsWith(COMMA + LQ2)) {
      // 已作顶层引子的不重复
      if (!says.some((x) => x.pos != null && t.slice(0, x.pos).endsWith(kk + COLON) )) says.push({ k: kk, who, how: 'nested', pos2: i })
    }
    from = i + kk.length
  }
}
/** 同一个 k 在段里出现多次的,按出现先后给 n;次序按在段里的位置排 */
function dedupe(t, says) {
  // 位置:顶层用引子在段里的末位,嵌套用 pos2
  const withPos = says.map((x) => {
    let p = x.pos2
    if (p == null) {
      // 顶层:在 pos(引号位置)之前最后一次出现的 k
      p = t.lastIndexOf(x.k, x.pos)
    }
    return { ...x, p }
  }).filter((x) => x.p >= 0)
  withPos.sort((a, b) => a.p - b.p)
  // 同一位置去重(短的 k 是长的一部分时留长的)
  const out = []
  for (const x of withPos) {
    const dup = out.find((y) => (x.p >= y.p && x.p < y.p + y.k.length) || (y.p >= x.p && y.p < x.p + x.k.length))
    if (dup) { if (x.k.length > dup.k.length) Object.assign(dup, x); continue }
    out.push(x)
  }
  for (const x of out) {
    const total = t.split(x.k).length - 1
    if (total > 1) {
      let n = 0, i = -1
      do { i = t.indexOf(x.k, i + 1); n++ } while (i >= 0 && i < x.p)
      x.n = n
    }
  }
  return out
}

// —— 引《诗》→ 诗经 ——
// 比对只看汉字(两边标点常不同:「自西自东,自南自北」/「自西自东。自南自北」),比中了再把位置映回各自的原文切 k。
const SHI_GROUP = (ch) => (ch <= 15 ? null : ch <= 22 ? '小雅' : ch <= 25 ? '大雅' : ch <= 28 ? '周颂' : null)
const isHan = (c) => /[㐀-鿿\u{20000}-\u{2FFFF}]/u.test(c)
/** 一串段落 → 只留汉字的长串,与每个字回到哪一段、段里第几个码元 */
function hanIndex(segs) {
  let str = ''
  const map = []
  segs.forEach((t, seg) => {
    let off = 0
    for (const c of t) { if (isHan(c)) { str += c; map.push({ seg, off, len: c.length }) } off += c.length }
  })
  return { str: [...str], map }
}
const hanOf = (t) => [...t].filter(isHan)
function findSeq(hay, needle, from = 0) {
  outer: for (let i = from; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer
    return i
  }
  return -1
}
/** 汉字串里 [a, b) 一段,在原文里切出来(限在起点那一段之内) */
function cut(segs, map, a, b) {
  const s0 = map[a].seg
  let e = a
  while (e + 1 < b && map[e + 1].seg === s0) e++
  const t = segs[s0]
  return { seg: s0, k: t.slice(map[a].off, map[e].off + map[e].len), whole: e === b - 1 }
}
function poemTitle(ch, seg) {
  const c = shijing.chapters.find((x) => x.no === ch)
  for (let i = seg; i >= 0; i--) if (c.segs[i].kind === 'title') return c.segs[i].o.replace(/[《》]/g, '')
  return ''
}
function shiLabel(ch, seg) {
  const g = SHI_GROUP(ch) || shijing.chapters.find((x) => x.no === ch).title
  return `《${g}·${poemTitle(ch, seg)}》`
}
/** 段 t 里从 i 起的引子后面那句引语(『』或「」内) */
function quoteAfter(t, i, kk) {
  let j = i + kk.length
  while (j < t.length && t[j] !== LQ2 && t[j] !== LQ) j++
  const open = t[j], close = open === LQ2 ? RQ2 : RQ
  const e = t.indexOf(close, j + 1)
  return e > j ? t.slice(j + 1, e) : null
}
const trimPunct = (x) => x.replace(/^[，。；：？！、\s]+|[，。；：？！、\s]+$/g, '')
const SHI_IDX = shijing.chapters.map((c) => ({ ch: c.no, segs: c.segs.map((s) => (s.kind === 'title' ? '' : s.o)), ...hanIndex(c.segs.map((s) => (s.kind === 'title' ? '' : s.o))) }))
export function deriveShiXrefs(marks) {
  const xrefs = [], log = []
  for (const [p, segMarks] of Object.entries(marks)) for (const [s, m] of Object.entries(segMarks)) {
    const t = segsOf(book, Number(p))[Number(s)]
    for (const sy of m.says || []) {
      if (sy.who !== 'shi') continue
      let i = -1
      for (let c = 0; c < (sy.n || 1); c++) i = t.indexOf(sy.k, i + 1)
      const q = quoteAfter(t, i, sy.k)
      if (!q) { log.push(`${p}.${s} 找不到引语`); continue }
      const qh = hanOf(q)
      const fromK = trimPunct(q)
      let hit = null, note = ''
      // 1) 汉字逐字相同(标点可以不同)
      for (const C of SHI_IDX) {
        const a = findSeq(C.str, qh)
        if (a >= 0) { const c = cut(C.segs, C.map, a, a + qh.length); hit = { ch: C.ch, seg: c.seg, k: trimPunct(c.k) }; if (!c.whole) note = '连引下文'; break }
      }
      // 2) 字有出入:取命中小句最多的那一段,不带 k
      if (!hit) {
        const clauses = q.split(/[，。；？！：]/).map(hanOf).filter((x) => x.length >= 3)
        // 一句里有连续三字相同即算命中;窗口取这一段与其后两段(一句诗可能跨段);命中句数多的优先,同数取起头早的
        const hits3 = (h, cl) => { for (let a = 0; a + 3 <= cl.length; a++) if (findSeq(h, cl.slice(a, a + 3)) >= 0) return true; return false }
        let best = null
        for (const C of SHI_IDX) C.segs.forEach((st, seg) => {
          if (!st || !clauses.length) return
          const first = clauses.findIndex((cl) => hits3(hanOf(st), cl))   // 这一段命中的第一句(越靠前越像引文的起头)
          if (first < 0) return
          const h = hanOf(C.segs.slice(seg, seg + 3).join(''))
          const n = clauses.filter((cl) => hits3(h, cl)).length
          const score = n * 10 - first
          if (!best || score > best.score) best = { n, score, ch: C.ch, seg }
        })
        if (best && best.n * 2 >= clauses.length) { hit = { ch: best.ch, seg: best.seg }; note = '字有出入' }
      }
      if (!hit) { log.push(`${p}.${s} 诗经里没找到:${q.slice(0, 20)}`); continue }
      const to = { book: 'shijing', ch: hit.ch, seg: hit.seg }
      if (hit.k) to.k = hit.k
      xrefs.push({ from: { ch: Number(p), seg: Number(s), k: fromK }, to, kind: 'quote', note: `引${shiLabel(hit.ch, hit.seg)}${note ? '，' + note : ''}`, _q: q })
    }
  }
  return { xrefs, log }
}
// —— 引孔子 → 论语同文 ——
// 机器只当探子:「孔子曰」「仲尼曰」引的话与论语有连续 ≥ 6 个汉字相同的,--report 列出来;
// 两边的 k 由下表定(标点、虚字各依各的底本,切成整句),脚本核两边都是原文子串。不带「曰」的引孔子(14.56、10.48)也在表里。
export const ECHO = [
  { at: '3.38', k: '里仁为美。择不处仁，焉得智', ly: '4.0', lk: '里仁为美。择不处仁，焉得知', note: '《论语·里仁》作「焉得知」' },
  { at: '5.8', k: '君子之德，风也；小人之德，草也。草上之风必偃', ly: '12.18', lk: '君子之德，风；小人之德，草；草上之风，必偃', note: '《论语·颜渊》季康子问政章，文小异' },
  { at: '5.44', k: '大哉，尧之为君', ly: '8.18', lk: '大哉，尧之为君', note: '《论语·泰伯》，文小异' },
  { at: '7.13', k: '小子鸣鼓而攻之，可也', ly: '11.15', lk: '小子鸣鼓而攻之，可也', note: '《论语·先进》求为季氏聚敛章' },
  { at: '10.48', k: '君命召，不俟驾而行', ly: '10.12', lk: '君命召，不俟驾行矣', note: '《论语·乡党》记孔子之行，文小异' },
  { at: '14.56', k: '不得中道而与之，必也狂狷乎！狂者进取；狷者有所不为也', ly: '13.20', lk: '不得中行而与之，必也狂狷乎：狂者进取，狷者有所不为也', note: '《论语·子路》作「中行」，此作「中道」' },
  { at: '14.60', k: '乡原，德之贼也', ly: '17.12', lk: '乡原，德之贼也', note: '《论语·阳货》' },
]
const LY_IDX = lunyu.chapters.map((c) => ({ ch: c.no, segs: c.segs.map((x) => x.o), ...hanIndex(c.segs.map((x) => x.o)) }))
/** 探子:q 与论语最长的连续相同汉字(≥ 6,限一段之内) */
function lunyuProbe(q) {
  const qh = hanOf(q)
  let best = null
  for (const C of LY_IDX) for (let a = 0; a < qh.length; a++) {
    const lo = Math.max(6, best ? best.len + 1 : 6)
    if (a + lo > qh.length) break
    let at = findSeq(C.str, qh.slice(a, a + lo))
    if (at < 0) continue
    let len = lo
    while (a + len < qh.length) { const at2 = findSeq(C.str, qh.slice(a, a + len + 1)); if (at2 < 0) break; at = at2; len++ }
    if (C.map[at].seg !== C.map[at + len - 1].seg) continue
    best = { len, ch: C.ch, seg: C.map[at].seg, han: qh.slice(a, a + len).join('') }
  }
  return best
}
export function deriveLunyuEcho(marks) {
  const xrefs = [], log = []
  const listed = new Set(ECHO.map((e) => e.at))
  for (const [p, segMarks] of Object.entries(marks)) for (const [s, m] of Object.entries(segMarks)) {
    const t = segsOf(book, Number(p))[Number(s)]
    for (const sy of m.says || []) {
      if (sy.who !== 'kongzi' || !KONGZI_NESTED.includes(sy.k)) continue
      let i = -1
      for (let c = 0; c < (sy.n || 1); c++) i = t.indexOf(sy.k, i + 1)
      const q = quoteAfter(t, i, sy.k)
      if (!q) continue
      const b = lunyuProbe(q)
      if (b && !listed.has(`${p}.${s}`)) log.push(`${p}.${s} 探到论语 ${b.ch}.${b.seg} 同文「${b.han}」,表里没有`)
      if (!b) log.push(`${p}.${s} 论语无同文:${q.slice(0, 16)}`)
    }
  }
  for (const e of ECHO) {
    const [p, s] = e.at.split('.').map(Number)
    const [lc, ls] = e.ly.split('.').map(Number)
    if (!segsOf(book, p)[s].includes(e.k)) throw new Error(`ECHO ${e.at}:「${e.k}」不是孟子原文子串`)
    if (!segsOf(lunyu, lc)[ls].includes(e.lk)) throw new Error(`ECHO ${e.at}:「${e.lk}」不是论语 ${e.ly} 原文子串`)
    xrefs.push({ from: { ch: p, seg: s, k: e.k }, to: { book: 'lunyu', ch: lc, seg: ls, k: e.lk }, kind: 'echo', note: e.note, _q: e.k })
  }
  return { xrefs, log }
}

// —— 按人汇读:站内人名表 ——
export function personItems(zhangs) {
  const idx = JSON.parse(fs.readFileSync(PEOPLE_IDX, 'utf8'))
  const zOf = (ch, seg) => zhangs.find((z) => z.p === ch && seg >= z.from && seg <= z.to)
  const out = {}
  for (const per of idx.people) {
    const seen = new Set()
    const items = []
    for (const h of per.hits) {
      const t = segsOf(book, h.ch)[h.para]
      if (!t || !t.includes(h.evidence)) throw new Error(`人名表坐标不合:${per.id} ${h.ch}.${h.para}`)
      const key = `${h.ch}.${h.para}`
      if (seen.has(key)) continue
      seen.add(key)
      const k = t.includes(h.term) ? h.term : null
      const z = zOf(h.ch, h.para)
      const at = { ch: h.ch, seg: h.para }
      if (k && t.split(k).length === 2) at.k = k
      items.push({ at, note: z ? z.name : PIAN[h.ch - 1] })
    }
    out[per.id] = { name: per.name, aliases: per.aliases || [], items }
  }
  return out
}

// —— 汇总 ——
export function derive() {
  const zs = zhangStarts()
  const zhangs = zhangList()
  // 核章数
  const bad = []
  for (const c of book.chapters) if (zs[c.no].starts.length !== ZHU[c.no - 1]) bad.push(`${c.no} ${c.title}:${zs[c.no].starts.length} 章,集注 ${ZHU[c.no - 1]}`)
  const { marks: saysMarks, log: saysLog } = deriveSays(zhangs)
  const shi = deriveShiXrefs(saysMarks)
  const ly = deriveLunyuEcho(saysMarks)
  // marks:open / close
  const marks = {}
  for (const z of zhangs) {
    const m = ((marks[z.p] ??= {})[z.from] ??= {})
    m.open = z.key
    const m2 = ((marks[z.p] ??= {})[z.to] ??= {})
    if (m2.close) m2.close = [m2.close, z.key].flat(); else m2.close = z.key
  }
  for (const [p, segMarks] of Object.entries(saysMarks)) for (const [s, m] of Object.entries(segMarks)) Object.assign(((marks[p] ??= {})[s] ??= {}), m)
  // speakers
  const used = new Set()
  for (const segMarks of Object.values(marks)) for (const m of Object.values(segMarks)) for (const sy of m.says || []) used.add(sy.who)
  const speakers = {}
  for (const p of PEOPLE) if (used.has(p.id)) speakers[p.id] = { name: p.name, ...(p.short ? { short: p.short } : {}) }
  for (const b of BOOKS) if (used.has(b.id)) speakers[b.id] = { name: b.name, kind: 'book', ...(b.book ? { book: b.book } : {}) }
  return { zs, zhangs, bad, marks, speakers, saysLog, shi, ly, persons: personItems(zhangs) }
}

// —— 写草稿 ——
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = derive()
  const args = process.argv.slice(2)
  for (const c of book.chapters) console.log(`${c.no} ${c.title}:机初定 ${r.zs[c.no].machine.length} → 定 ${r.zs[c.no].starts.length}(集注 ${ZHU[c.no - 1]})`)
  if (r.bad.length) { console.error('✗ 章数对不上:\n' + r.bad.join('\n')); process.exit(1) }
  console.log(`章 ${r.zhangs.length};说话人 ${Object.keys(r.speakers).length};引诗互指 ${r.shi.xrefs.length};论语同文 ${r.ly.xrefs.length}`)
  if (args.includes('--report')) {
    for (const l of r.saysLog) console.log('  says', l.at, l.why, l.intro, l.who || '')
    for (const l of r.shi.log) console.log('  shi', l)
    for (const x of r.shi.xrefs) console.log('  shi', `${x.from.ch}.${x.from.seg}`, x.note, '←', x._q.slice(0, 30), x.to.k ? `k=${x.to.k.slice(0, 12)}` : '(无 k)', `${x.to.ch}.${x.to.seg}`)
    for (const l of r.ly.log) console.log('  ly', l)
    for (const x of r.ly.xrefs) console.log('  ly', `${x.from.ch}.${x.from.seg}`, x.note, x.from.k)
  }
  if (args.includes('--write')) {
    const draft = fs.existsSync(DRAFT) ? JSON.parse(fs.readFileSync(DRAFT, 'utf8')) : { book: 'mengzi', v: 1 }
    // marks:保留人写的 gist,换 open / close / says
    const old = draft.marks || {}
    const nm = {}
    for (const [p, segMarks] of Object.entries(r.marks)) for (const [s, m] of Object.entries(segMarks)) (nm[p] ??= {})[s] = { ...m }
    for (const [p, segMarks] of Object.entries(old)) for (const [s, m] of Object.entries(segMarks)) {
      const { open: _o, close: _c, says: _s, ...human } = m
      if (Object.keys(human).length) Object.assign(((nm[p] ??= {})[s] ??= {}), human)
    }
    const sortObj = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => Number(a[0]) - Number(b[0])))
    draft.marks = sortObj(Object.fromEntries(Object.entries(nm).map(([p, v]) => [p, sortObj(v)])))
    // speakers:机算的名字,人写的 set / card 保留
    const sp = {}
    for (const [id, s] of Object.entries(r.speakers)) sp[id] = { ...s, ...(draft.speakers?.[id]?.set ? { set: draft.speakers[id].set } : {}), ...(draft.speakers?.[id]?.card ? { card: draft.speakers[id].card } : {}) }
    draft.speakers = sp
    // xrefs:机算的引诗 / 论语同文替换;人写的(没有 _m 记号的)保留
    const human = (draft.xrefs || []).filter((x) => !(x.to?.book === 'shijing' && x.kind === 'quote') && !(x.to?.book === 'lunyu' && x.kind === 'echo'))
    draft.xrefs = [...r.shi.xrefs, ...r.ly.xrefs].map(({ _q, ...x }) => x).concat(human)
    // person 类 sets:items 用人名表(人写的 name / card / aliases 保留;只写人写那份里已有的键)
    for (const [k, s] of Object.entries(draft.sets || {})) {
      if (s.kind !== 'person') continue
      const id = k.slice('person:'.length)
      const p = r.persons[id]
      if (!p) continue
      s.items = p.items
      if (p.aliases.length && !s.aliases) s.aliases = p.aliases
    }
    // 节卡:每章一张(人写的 brief 保留)
    draft.cards ??= {}
    for (const z of r.zhangs) {
      const c = draft.cards[z.key] ?? {}
      draft.cards[z.key] = { name: z.name, short: `${PIAN[z.p - 1]}${cnNum(z.n)}`, ...c, ...{ name: z.name } }
    }
    fs.writeFileSync(DRAFT, JSON.stringify(draft, null, 2) + '\n')
    console.log('写入', path.relative(ROOT, DRAFT))
  }
}
