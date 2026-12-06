// 观象 · 书桌:《周易》十翼的段级读法标记(节 / 节旨 · 论证骨架 · 段旨 · 说话人)。 node scripts/desk/study/derive-yijing-shiyi.mjs [--check]
// 规格 docs/desk-reading-spec.md §1(marks / skeleton / speakers)、§7.2(网站阅读页读法层)。
// 产出 scripts/authored/desk-study/derived/yijing/shiyi.json(幂等),build-study(书桌)与 build-study-assets(网站)都把 derived/yijing/ 并进周易的读法包。
//
// 为什么另写一份派生、不写进 yijing.json:书桌的 build-study 对周易只取 yijing.json 的 layers / cards / wenyan / quiz,
// marks 由内容包派生(yijingMarks:经传分层、爻辞与文言两种节);十翼的这几样走 derived/ 并入,两边都不用改代码。
//
// 下面几张表是人写的(节名、节旨、步名、步旨、段旨);落点用站内坐标 [篇 slug, 章, 段] 写,脚本换成书桌章号
// (十翼一章就是书桌一章,书桌段 = 非空段次序,十翼没有空段,两边下标相同——脚本逐章核对原文一致)。
// 引句 k 一律由脚本从原文切:表里写的是不带标点的几个字,脚本在原文里按「去标点后相等」找到位置,原样切出带标点的子串。
//
// 分节的依据:
//   · 系辞下:站内底本是孔颖达九章分法;朱熹《周易本义》分十二章。底本一章里含《本义》两三章的(第三、七、八章),按《本义》起节,
//     节旨首句写明「《本义》以此为下传第 N 章」。《本义》第九章跨底本第七、八两章,节也跨章。其余各章两家起止相同,不另起节。
//   · 系辞上:底本即《本义》的十二章与次序(「天一地二」已移在大衍章首),不另起《本义》节;只把第八章引爻七条、系辞下第四章(《本义》第五章)
//     引爻十一条、第二章的「制器尚象」按原文自己的起句(包牺氏 / 神农氏 / 黄帝尧舜)分节。
//   · 说卦第十一章按八卦分节(原文本是一卦一串);第五章分「八卦一周」与逐卦释文。杂卦分「两两相对」与「大过以下」(《本义》疑其错简、存疑)。
//   · 序卦不分节(一句一卦,次序即结构)。
// 口径:节旨 / 段旨 / 步旨只做结构概括,平实;不下吉凶断语;歧义取程朱。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadBookPack, LIMITS } from '../check-desk-study.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const OUT = path.join(ROOT, 'scripts/authored/desk-study/derived/yijing/shiyi.json')
const CHECK = process.argv.includes('--check')

// 我方文字里的半角标点一律换成全角(工具链有时会把全角静默转成半角)
const FW = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！' }
const fw = (s) => (s == null ? s : s.replace(/[,;:?!]/g, (c) => FW[c]))

// ═══ 节:[键, 起 [slug, 章, 段], 止 [slug, 章, 段], 节名, 节旨] ═══
const SECTIONS = [
  // 系辞上第八章:先总说象与爻、「拟议以成其变化」,再引七爻各以「子曰」申说
  ['xs8-qiyao', ['xici-shang', 8, 1], ['xici-shang', 8, 6], '七爻申说', '引七条爻辞,各以「子曰」申说,示人怎样「拟议以成其变化」。'],
  // 系辞下第二章:制器尚象十三卦,按原文三起
  ['xx2-baoxi', ['xici-xia', 2, 0], ['xici-xia', 2, 0], '包牺氏', '仰观俯察而作八卦;结绳为网罟,取诸离。'],
  ['xx2-shennong', ['xici-xia', 2, 1], ['xici-xia', 2, 1], '神农氏', '耒耜之利取诸益,日中为市取诸噬嗑。'],
  ['xx2-huangdi', ['xici-xia', 2, 2], ['xici-xia', 2, 9], '黄帝尧舜', '通其变而宜民;垂衣裳取诸乾坤,以下舟楫、宫室、书契诸器各取一卦。'],
  // 系辞下:底本一章含《本义》几章的
  ['xx-bz3', ['xici-xia', 3, 0], ['xici-xia', 3, 0], '易者象也', '《本义》以此为下传第三章:易即是象,彖言其材,爻效其动。'],
  ['xx-bz4', ['xici-xia', 3, 1], ['xici-xia', 3, 1], '阳卦阴卦', '《本义》第四章:阳卦多阴、阴卦多阳,以奇偶说君民之道。'],
  ['xx-bz5', ['xici-xia', 4, 0], ['xici-xia', 4, 8], '十一爻申说', '《本义》以此为下传第五章:引十一条爻辞,各以「子曰」申说。'],
  ['xx-bz8', ['xici-xia', 7, 0], ['xici-xia', 7, 0], '唯变所适', '《本义》第八章:易道屡迁、不可为典要,而出入有度。'],
  ['xx-bz9', ['xici-xia', 7, 1], ['xici-xia', 8, 0], '原始要终', '《本义》第九章:说六爻初上难易、中爻之用,及二四、三五同功异位。'],
  ['xx-bz10', ['xici-xia', 8, 1], ['xici-xia', 8, 1], '三材之道', '《本义》第十章:六画兼三材而两之,由此说爻、物、文之名。'],
  ['xx-bz11', ['xici-xia', 8, 2], ['xici-xia', 8, 2], '其辞危', '《本义》第十一章:推易兴于殷末周初,故其辞危、惧以终始。'],
  // 说卦第五章:先列八卦一周,再逐卦释之
  ['sg5-zhujie', ['shuogua', 5, 1], ['shuogua', 5, 8], '逐卦释文', '依震巽离坤兑乾坎艮之序,逐句解释上文,配以方位。'],
  // 说卦第十一章:八卦广象,一卦一节
  ['sg11-qian', ['shuogua', 11, 0], ['shuogua', 11, 0], '乾之象', '乾为天,又为圜、君、父、玉、金、良马、木果等。'],
  ['sg11-kun', ['shuogua', 11, 1], ['shuogua', 11, 2], '坤之象', '坤为地,又为母、布、釜、大舆、众、柄等;于地为黑。'],
  ['sg11-zhen', ['shuogua', 11, 3], ['shuogua', 11, 6], '震之象', '震为雷,又为龙、长子、大涂、苍筤竹等;下及马与稼。'],
  ['sg11-xun', ['shuogua', 11, 7], ['shuogua', 11, 9], '巽之象', '巽为木、为风,又为长女、绳直、工、进退等;下及于人。'],
  ['sg11-kan', ['shuogua', 11, 10], ['shuogua', 11, 14], '坎之象', '坎为水,又为沟渎、隐伏、弓轮等;下及人、马、舆、木。'],
  ['sg11-li', ['shuogua', 11, 15], ['shuogua', 11, 17], '离之象', '离为火、为日,又为电、中女、甲胄、戈兵等;下及人与木。'],
  ['sg11-gen', ['shuogua', 11, 18], ['shuogua', 11, 19], '艮之象', '艮为山,又为径路、小石、门阙、阍寺等;于木为坚多节。'],
  ['sg11-dui', ['shuogua', 11, 20], ['shuogua', 11, 21], '兑之象', '兑为泽,又为少女、巫、口舌、毁折等;于地为刚卤。'],
  // 杂卦
  ['zg-dui', ['zagua', 1, 0], ['zagua', 1, 26], '两两相对', '二十八对五十六卦,两卦对举其义;多是一卦颠倒成另一卦,乾坤、小过中孚、离坎则六爻相反。'],
  ['zg-dag', ['zagua', 1, 27], ['zagua', 1, 30], '大过以下', '此下八卦不再两两成对。《本义》说或疑错简,而以韵读之又似非误,存疑。'],
]

// ═══ 段旨:'slug 章.段' → 一句(≤ 30 字;原文 ≤ 20 字的段不写;有骨架的单段章、节旨已说了的单段节不重写)═══
const GISTS = {
  'xici-shang 2.0': '设卦系辞以明吉凶;君子居则玩辞,动则玩占',
  'xici-shang 3.0': '释彖、爻、吉凶、悔吝、无咎诸名,及位、卦、辞之别',
  'xici-shang 4.0': '易与天地相准,故能知幽明、死生、鬼神之故',
  'xici-shang 5.0': '一阴一阳之谓道;下及易、乾、坤、占、事、神诸义',
  'xici-shang 6.0': '易道广大;乾专直、坤翕辟,广大配天地',
  'xici-shang 7.0': '易为崇德广业之书:知崇效天,礼卑法地',
  'xici-shang 8.0': '象与爻从何而来;拟之议之以成变化',
  'xici-shang 8.1': '引中孚九二说言行为枢机,引同人九五说同心',
  'xici-shang 8.2': '引大过初六:藉用白茅,慎之至',
  'xici-shang 8.3': '引谦九三:劳而不伐,致恭以存其位',
  'xici-shang 8.4': '引乾上九:贵而无位,动而有悔',
  'xici-shang 8.5': '引节初九:君子慎密而不出',
  'xici-shang 8.6': '引解六三:负且乘,小人而乘君子之器',
  'xici-shang 9.0': '天地之数五十有五;大衍之数五十,分挂揲归',
  'xici-shang 9.1': '乾坤之策当期之日;十有八变而成卦',
  'xici-shang 10.0': '易有圣人之道四:辞、变、象、占',
  'xici-shang 10.1': '参伍错综,极数定象:天下之至变',
  'xici-shang 10.2': '无思无为,感而遂通:天下之至神',
  'xici-shang 10.3': '易所以极深研几:深通志,几成务,神而速',
  'xici-shang 12.0': '引大有上九:天之所助者顺,人之所助者信',
  'xici-shang 12.1': '书不尽言,言不尽意;圣人立象设卦以尽之',
  'xici-shang 12.2': '乾坤为易之缊;形而上谓之道,形而下谓之器',
  'xici-xia 2.2': '通变宜民;垂衣裳而天下治,取诸乾坤',
  'xici-xia 2.3': '舟楫之利,取诸涣',
  'xici-xia 2.4': '服牛乘马取诸随,重门击柝取诸豫',
  'xici-xia 2.5': '杵臼之利,取诸小过',
  'xici-xia 2.7': '易穴居以宫室,取诸大壮',
  'xici-xia 2.8': '易薪葬以棺椁,取诸大过',
  'xici-xia 2.9': '易结绳以书契,取诸夬',
  'xici-xia 4.0': '引咸九四:同归殊途,屈信相感',
  'xici-xia 4.1': '引困六三:非所困而困,名辱身危',
  'xici-xia 4.2': '引解上六:藏器于身,待时而动',
  'xici-xia 4.3': '引噬嗑初九、上九:小惩大诫,恶积不可揜',
  'xici-xia 4.4': '引否九五:安不忘危,存不忘亡',
  'xici-xia 4.5': '引鼎九四:德薄位尊,不胜其任',
  'xici-xia 4.6': '引豫六二:知几,见几而作',
  'xici-xia 4.7': '引复初九、损六三:不远而复,言致一',
  'xici-xia 4.8': '引益上九:安身、易心、定交而后动',
  'xici-xia 5.0': '乾坤为易之门;称名小而取类大,以明失得之报',
  'xici-xia 7.1': '初难知、上易知;杂物撰德,非中爻不备',
  'xici-xia 8.0': '二与四、三与五同功而异位,贵贱之等',
  'xici-xia 9.0': '乾易以知险,坤简以知阻;能说诸心、研诸虑',
  'xici-xia 9.1': '爱恶、远近、情伪相感,吉凶悔吝由此而生',
  'xici-xia 9.2': '六种人的言辞各有其样',
  'shuogua 1.0': '圣人作易:生蓍、倚数、立卦、生爻,穷理尽性至命',
  'shuogua 2.0': '天地人三道各有两端,故六画成卦、六位成章',
  'shuogua 3.0': '八卦两两相错;数往者顺,知来者逆',
  'shuogua 4.0': '八卦各司一功:动、散、润、烜、止、说、君、藏',
  'shuogua 5.0': '帝出入八卦为一周:出、齐、见、役、说、战、劳、成',
  'shuogua 6.7': '水火、雷风、山泽相成,然后能变化成万物',
  'shuogua 7.0': '八卦之性:健、顺、动、入、陷、丽、止、说',
  'shuogua 8.0': '八卦取象于禽畜',
  'shuogua 9.0': '八卦取象于人身',
  'xugua 2.0': '从天地万物推到夫妇、君臣、礼义,下经由此起',
}

// ═══ 论证骨架:'slug 章' → { thesis, steps:[[步名, 步旨, 起段, 止段, k?]] }(k 写不带标点的几个字,脚本切)═══
const SKELETON = {
  'xici-shang 1': {
    thesis: '从天地之象说到乾坤之德,归于「易简而天下之理得」',
    steps: [
      ['天地定位', '尊卑、动静、聚分、象形,吉凶变化由此而见', 0, 0],
      ['刚柔相荡', '刚柔相摩,八卦相荡;雷霆风雨,日月寒暑', 0, 0, '是故刚柔相摩'],
      ['乾坤易简', '乾以易知,坤以简能;有亲可久,有功可大', 0, 0, '乾道成男'],
      ['易简理得', '易简而天下之理得,成位乎其中', 0, 0, '易简而天下之理得矣'],
    ],
  },
  'xici-shang 11': {
    thesis: '易开物成务;由蓍卦爻之德,说到太极生两仪与圣人则象',
    steps: [
      ['开物成务', '易开物成务,冒天下之道', 0, 0],
      ['蓍卦爻之德', '蓍圆而神,卦方以知,爻易以贡;圣人以此洗心', 0, 0, '是故蓍之德圆而神'],
      ['兴神物', '明天之道,察民之故,兴神物以前民用', 0, 0, '是以明于天之道'],
      ['阖辟变通', '一阖一辟谓之变,往来不穷谓之通', 0, 0, '是故阖户谓之坤'],
      ['太极两仪', '太极生两仪,两仪生四象,四象生八卦', 0, 0, '是故易有太极'],
      ['莫大乎', '天地、四时、日月、圣人、蓍龟,各为其大', 0, 0, '是故法象莫大乎天地'],
      ['圣人则之', '神物、变化、垂象、图书,圣人则之效之', 0, 0, '是故天生神物'],
    ],
  },
  'xici-xia 1': {
    thesis: '八卦成列,象、爻、变、动俱在其中;归于守位以仁、聚人以财',
    steps: [
      ['象爻变动', '八卦成列而重之,象、爻、变、动在其中', 0, 0],
      ['吉凶贞胜', '吉凶生乎动;刚柔立本,变通趣时', 0, 0, '吉凶悔吝者'],
      ['贞夫一', '天地、日月之道贞观贞明,天下之动贞夫一', 0, 0, '天地之道'],
      ['乾坤易简', '乾示人易,坤示人简;爻效此,象像此', 0, 0, '夫乾确然示人易矣'],
      ['守位聚人', '天地之大德曰生;以仁守位,以财聚人,以义禁非', 0, 0, '天地之大德曰生'],
    ],
  },
  'xici-xia 6': {
    thesis: '作易者有忧患,故三陈九卦,说处忧患修德之道',
    steps: [
      ['作易有忧患', '易兴于中古,作易者有忧患', 0, 0],
      ['一陈 · 九卦之德', '履为德之基,谦为德之柄……巽为德之制', 1, 1],
      ['二陈 · 九卦之性', '履和而至,谦尊而光……巽称而隐', 2, 2],
      ['三陈 · 九卦之用', '履以和行,谦以制礼……巽以行权', 3, 3],
    ],
  },
}

// 说话人:系辞各章与乾文言里的「子曰」(程朱以下通读作孔子;十翼作者问题见周易读法包「传」层的交代)
const SPEAKERS = { kongzi: { name: '孔子', short: '子' } }
const SAY_K = '子曰'

// ——————————————————————————————————————————————————————————
const book = loadBookPack('yijing')
if (!book) { console.error('✗ 取不到周易内容包(public/desk/v1/manifest.json),先跑 build-desk-packs'); process.exit(1) }
const errs = []
const deskCh = new Map()   // 'slug 章' → 书桌章
for (const c of book.chapters) if (c.kind === 'text' && c.src) deskCh.set(`${c.src.slug} ${c.src.ch}`, c)
// 站内原文逐章核对(十翼没有空段,书桌段 = 站内段)
const site = {}
for (const slug of ['xici-shang', 'xici-xia', 'shuogua', 'xugua', 'zagua']) {
  site[slug] = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/yijing/classics/${slug}.json`), 'utf8'))
  for (const c of site[slug].chapters) {
    const d = deskCh.get(`${slug} ${c.no}`)
    const paras = c.paragraphs.map((p) => (typeof p === 'string' ? p : p.original)).filter((s) => s && s.trim())
    if (!d) { errs.push(`${slug} 第 ${c.no} 章:书桌内容包里没有`); continue }
    if (paras.length !== d.segs.length || paras.some((p, i) => p !== d.segs[i].o)) errs.push(`${slug} 第 ${c.no} 章:站内原文与书桌内容包不一致`)
  }
}
const loc = ([slug, ch, seg], w) => {
  const d = deskCh.get(`${slug} ${ch}`)
  if (!d || !d.segs[seg]) { errs.push(`${w}:没有 ${slug} 第 ${ch} 章第 ${seg} 段`); return null }
  return { ch: d.no, seg, o: d.segs[seg].o }
}
// 按「去标点后相等」找 phrase,原样切出原文子串(取第一次出现处)
const PUNCT = /[\p{P}\p{S}\s]/u
function sliceK(text, phrase, w) {
  const chars = [...text]
  const keep = []
  chars.forEach((c, i) => { if (!PUNCT.test(c)) keep.push(i) })
  const bare = keep.map((i) => chars[i]).join('')
  const want = [...phrase].filter((c) => !PUNCT.test(c)).join('')
  const at = bare.indexOf(want)
  if (at < 0) { errs.push(`${w}:「${phrase}」不在原文里`); return null }
  const a = keep[at], b = keep[at + [...want].length - 1]
  const k = chars.slice(a, b + 1).join('')
  if (!text.includes(k)) { errs.push(`${w}:切出的「${k}」不是原文子串`); return null }
  return k
}
const cap = (w, s, n) => { if ([...s].length > n) errs.push(`${w}:「${s}」${[...s].length} 字,超过 ${n}`) }

const marks = {}
const put = (ch, seg, o) => {
  const m = ((marks[ch] ??= {})[seg] ??= {})
  for (const [k, v] of Object.entries(o)) {
    if (k === 'open' || k === 'close') m[k] = m[k] == null ? v : [m[k], v].flat()
    else if (m[k] != null) errs.push(`marks ${ch}.${seg}.${k} 写了两次`)
    else m[k] = v
  }
}
const cards = {}

for (const [key, from, to, name, brief] of SECTIONS) {
  const sk = `jie:${key}`
  const f = loc(from, sk), t = loc(to, sk)
  if (!f || !t) continue
  if (t.ch < f.ch || (t.ch === f.ch && t.seg < f.seg)) errs.push(`${sk}:止在起之前`)
  const b = fw(brief)
  cap(`${sk} 节旨`, b, LIMITS.brief)
  put(f.ch, f.seg, { open: sk })
  put(t.ch, t.seg, { close: sk })
  cards[sk] = { name, brief: b }
}

let nGist = 0
for (const [where, g0] of Object.entries(GISTS)) {
  const [slug, cs] = where.split(' ')
  const [ch, seg] = cs.split('.').map(Number)
  const l = loc([slug, ch, seg], `段旨 ${where}`)
  if (!l) continue
  const g = fw(g0)
  cap(`段旨 ${where}`, g, LIMITS.gist)
  if ([...l.o.replace(/[\p{P}\p{S}\s]/gu, '')].length <= 20) errs.push(`段旨 ${where}:原文不足 20 字,按规矩不写段旨`)
  if (/^(本段|书里|经文|指出)/.test(g)) errs.push(`段旨 ${where}:套话头`)
  put(l.ch, l.seg, { gist: g })
  nGist++
}

const skeleton = {}
let nStep = 0
for (const [where, sk] of Object.entries(SKELETON)) {
  const [slug, ch] = where.split(' ')
  const d = deskCh.get(`${slug} ${ch}`)
  if (!d) { errs.push(`骨架 ${where}:没有这一章`); continue }
  const thesis = fw(sk.thesis)
  cap(`骨架 ${where} 论点`, thesis, LIMITS.thesis)
  const steps = []
  for (const [title, gist, from, to, kp] of sk.steps) {
    const st = { title, gist: fw(gist), from, to }
    cap(`骨架 ${where}「${title}」步旨`, st.gist, LIMITS.gist)
    if (kp) {
      const k = sliceK(d.segs[from].o, kp, `骨架 ${where}「${title}」`)
      if (k) {
        if ([...k].length > 12) errs.push(`骨架 ${where}「${title}」:k「${k}」超过 12 字`)
        st.k = k
      }
    }
    steps.push(st)
    nStep++
  }
  skeleton[String(d.no)] = { thesis, steps }
}

// 说话人:系辞各段与乾文言(书桌卦页)里的每一处「子曰」
let nSay = 0
const sayIn = (ch, seg, o) => {
  const n = o.split(SAY_K).length - 1
  if (!n) return
  put(ch, seg, { says: Array.from({ length: n }, (_, i) => (i ? { k: SAY_K, who: 'kongzi', n: i + 1 } : { k: SAY_K, who: 'kongzi' })) })
  nSay += n
}
for (const c of book.chapters) {
  if (c.kind === 'text' && /^xici-/.test(c.src?.slug || '')) c.segs.forEach((s, i) => sayIn(c.no, i, s.o))
  if (c.kind === 'gua') c.segs.forEach((s, i) => { if (s.label === '文言') sayIn(c.no, i, s.o) })
}

if (errs.length) { console.error(errs.map((e) => '✗ ' + e).join('\n')); process.exit(1) }

const sortNum = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => a[0] - b[0]))
const out = {
  book: 'yijing', v: 1,
  marks: sortNum(Object.fromEntries(Object.entries(marks).map(([ch, segs]) => [ch, sortNum(segs)]))),
  cards, skeleton: sortNum(skeleton), speakers: SPEAKERS,
}
const json = JSON.stringify(out, null, 2) + '\n'
const summary = `节 ${SECTIONS.length} · 段旨 ${nGist} · 骨架 ${Object.keys(skeleton).length} 章 ${nStep} 步 · 子曰 ${nSay} 处`
if (CHECK) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : ''
  if (cur !== json) { console.error(`✗ ${path.relative(ROOT, OUT)} 与派生结果不一致,重跑本脚本`); process.exit(1) }
  console.log(`✓ 十翼读法标记一致(${summary})`)
} else {
  fs.writeFileSync(OUT, json)
  console.log(`✓ 写 ${path.relative(ROOT, OUT)}(${summary})`)
}
