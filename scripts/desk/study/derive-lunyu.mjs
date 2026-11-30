// 观象 · 书桌:《论语》读法包的机派生部分。 node scripts/desk/study/derive-lunyu.mjs [--write] [--report]
// 规格 docs/desk-reading-spec.md §1、§3.3。
//
// 派生四样:
//   1. 说话人 → marks[ch][seg].says = [{k, who, n?}]。按句式:一条里每处「顶层」引语(不在别人话里的「」『』)
//      前面那一小句就是引子(「子曰」「曾子曰」「子贡问曰」「孔子对曰」「或曰」「子谓颜渊曰」……);
//      不带引号的「问」句(「孟懿子问孝」「子路问政」)也算开口。引子里打头的人名定说话人;
//      引子里没有人名的(光一个「曰」「对曰」「问」)按对话轮换推:轮到对方,或轮到上文刚提到的那个人。
//      机械判错的、句式判不了的,用下面的 FIX 表整条覆盖(每条写理由)。
//   2. speakers:下面 PEOPLE 表里开过口的人。
//   3. 按人汇读 sets["person:<id>"]:说话的各条 + 被提到的各条(弟子的被提到取站内 src/data/ru/lunyu-people.json,
//      它与书桌内容包坐标一致,逐条以子串核过;时人按 mention 字样 grep),note 机械标「问 / 答 / 言 / 被评 / 被提到」。
//   4. paths 里「只看孔子独白」「只看问答」两条的 items(规则见 PATH_RULES)。
//
//   5. 引《诗》《书》(deriveBookQuotes):marks.*.says 里加 who: shi / shu 的引出语、speakers.shi / shu(kind: book)、
//      xrefs 里 to.book = shijing 的那些、汇读 motif:yishi(今本无的引诗)。
//   6. 「这是对谁说的」题源(deriveWhomQuiz):--write 时写成读法包 quiz 里的一条 {kind: 'whom', title, items: [{ch, seg, k, who}]}
//      (闸 check-desk-study 的 whom;起草时标过偏弱的 WHOM_DROP 剔掉);--quiz-out=<文件> 另把带问者引子的候选全文导出供人核。
//
// 不带参数:打印统计;--report 另把每条的派生结果与判定方式列出来供人核;
// --write:写进 scripts/authored/desk-study/drafts/lunyu.json(只换 speakers、marks.*.says、person 类 sets 的
// items/aliases/name、两条机算 path 的 items;人写的字段不动)。
// 全角标点一律转义写(工具链可能把字面量全角标点静默改成半角)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadBookPack } from '../check-desk-study.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const PACK_DIR = path.join(ROOT, 'public/desk/v1')
const DRAFT = path.join(ROOT, 'scripts/authored/desk-study/drafts/lunyu.json')
const PEOPLE_IDX = path.join(ROOT, 'src/data/ru/lunyu-people.json')

const packFile = fs.readdirSync(PACK_DIR).filter((f) => /^lunyu\.[0-9a-f]+\.json$/.test(f)).sort().pop()
const pack = JSON.parse(fs.readFileSync(path.join(PACK_DIR, packFile), 'utf8'))

const LQ = '「', RQ = '」', LQ2 = '『', RQ2 = '』'
const COMMA = '，', COLON = '：', DUN = '、'
const STOPS = new Set(['。', '！', '？', '；', '（', '）']) // 。！？；（）
const OPEN = new Set([LQ, LQ2])
const CLOSE = new Set([RQ, RQ2])

// ——— 人名表 ———
// id · name 全名 · short 书里最常见的称呼(给 App 着色时显示用,可省)· forms 作引子主语的字样(在一小句句首才算)
// · mention 被提到时 grep 的字样(弟子另有站内索引,不必列)· kind:kongzi / disciple / contemporary / ancient / generic
// · set:是否建按人汇读。姓名字号据《史记·仲尼弟子列传》与朱熹《论语集注》,只在人物卡里写。
export const PEOPLE = [
  { id: 'kongzi', name: '孔子', short: '子', forms: ['孔子', '夫子', '子'], kind: 'kongzi' },
  // 弟子(id 与站内 lunyu-people.json 一致)
  { id: 'yanyuan', name: '颜渊', forms: ['颜渊', '颜回'], kind: 'disciple', set: true },
  { id: 'minziqian', name: '闵子骞', forms: ['闵子骞', '闵子'], kind: 'disciple', set: true },
  { id: 'ranboniu', name: '冉伯牛', forms: ['冉伯牛', '伯牛'], kind: 'disciple', set: true },
  { id: 'zhonggong', name: '仲弓', forms: ['仲弓'], kind: 'disciple', set: true },
  { id: 'zaiwo', name: '宰我', forms: ['宰我', '宰予'], kind: 'disciple', set: true },
  { id: 'zigong', name: '子贡', forms: ['子贡'], kind: 'disciple', set: true },
  { id: 'ranyou', name: '冉有', forms: ['冉有', '冉求', '冉子'], kind: 'disciple', set: true },
  { id: 'zilu', name: '子路', forms: ['子路', '季路', '仲由'], kind: 'disciple', set: true },
  { id: 'ziyou', name: '子游', forms: ['子游', '言游'], kind: 'disciple', set: true },
  { id: 'zixia', name: '子夏', forms: ['子夏'], kind: 'disciple', set: true },
  { id: 'zengzi', name: '曾子', forms: ['曾子'], kind: 'disciple', set: true },
  { id: 'zizhang', name: '子张', forms: ['子张'], kind: 'disciple', set: true },
  { id: 'youzi', name: '有子', forms: ['有子', '有若'], kind: 'disciple', set: true },
  { id: 'fanchi', name: '樊迟', forms: ['樊迟'], kind: 'disciple', set: true },
  { id: 'gongxihua', name: '公西华', forms: ['公西华'], kind: 'disciple', set: true },
  { id: 'yuansi', name: '原宪', forms: ['原思', '宪'], kind: 'disciple', set: true },
  { id: 'zengxi', name: '曾皙', forms: ['曾皙'], kind: 'disciple', set: true },
  { id: 'simaniu', name: '司马牛', forms: ['司马牛'], kind: 'disciple', set: true },
  { id: 'ziqin', name: '子禽', forms: ['陈子禽', '子禽', '陈亢'], kind: 'disciple', set: true },
  { id: 'boyu', name: '伯鱼', forms: ['伯鱼'], kind: 'disciple', set: true },
  { id: 'nangongkuo', name: '南宫适', forms: ['南宫适'], kind: 'disciple', set: true },
  { id: 'qidiaokai', name: '漆雕开', forms: ['漆雕开'], kind: 'disciple' },
  { id: 'lao', name: '牢', forms: ['牢'], kind: 'disciple' },
  // 时人
  { id: 'jikangzi', name: '季康子', forms: ['季康子', '康子'], mention: ['季康子', '康子'], kind: 'contemporary', set: true },
  { id: 'aigong', name: '鲁哀公', short: '哀公', forms: ['哀公'], mention: ['哀公'], kind: 'contemporary', set: true },
  { id: 'dinggong', name: '鲁定公', short: '定公', forms: ['定公'], mention: ['定公'], kind: 'contemporary', set: true },
  { id: 'qijinggong', name: '齐景公', forms: ['齐景公'], mention: ['齐景公'], kind: 'contemporary', set: true },
  { id: 'shegong', name: '叶公', forms: ['叶公'], mention: ['叶公'], kind: 'contemporary', set: true },
  { id: 'weilinggong', name: '卫灵公', forms: ['衞灵公'], mention: ['灵公'], kind: 'contemporary', set: true },
  { id: 'yanghuo', name: '阳货', forms: ['阳货'], mention: ['阳货'], kind: 'contemporary', set: true },
  { id: 'mengyizi', name: '孟懿子', forms: ['孟懿子'], kind: 'contemporary' },
  { id: 'mengwubo', name: '孟武伯', forms: ['孟武伯'], kind: 'contemporary' },
  { id: 'linfang', name: '林放', forms: ['林放'], kind: 'contemporary' },
  { id: 'wangsunjia', name: '王孙贾', forms: ['王孙贾'], kind: 'contemporary' },
  { id: 'yifengren', name: '仪封人', forms: ['仪封人'], kind: 'contemporary' },
  { id: 'chensibai', name: '陈司败', forms: ['陈司败'], kind: 'contemporary' },
  { id: 'taizai', name: '大宰', forms: ['大宰'], kind: 'contemporary' },
  { id: 'dxdangren', name: '达巷党人', forms: ['达巷党人'], kind: 'contemporary' },
  { id: 'jizicheng', name: '棘子成', forms: ['棘子成'], kind: 'contemporary' },
  { id: 'jiziran', name: '季子然', forms: ['季子然'], kind: 'contemporary' },
  { id: 'gongmingjia', name: '公明贾', forms: ['公明贾'], kind: 'contemporary' },
  { id: 'shizhe', name: '蘧伯玉的使者', short: '使者', forms: [], kind: 'contemporary' },
  { id: 'zifujingbo', name: '子服景伯', forms: ['子服景伯'], kind: 'contemporary' },
  { id: 'weishengmu', name: '微生亩', forms: ['微生亩'], kind: 'contemporary' },
  { id: 'chenmen', name: '晨门', forms: ['晨门'], kind: 'contemporary' },
  { id: 'hekui', name: '荷蒉者', forms: ['有荷蒉者'], kind: 'contemporary' },
  { id: 'jieyu', name: '楚狂接舆', forms: ['楚狂接舆'], kind: 'contemporary' },
  { id: 'changju', name: '长沮', forms: ['长沮'], kind: 'contemporary' },
  { id: 'jieni', name: '桀溺', forms: ['桀溺'], kind: 'contemporary' },
  { id: 'zhangren', name: '荷蓧丈人', short: '丈人', forms: ['丈人'], kind: 'contemporary' },
  { id: 'gongsunchao', name: '卫公孙朝', forms: ['衞公孙朝'], kind: 'contemporary' },
  { id: 'shusunwushu', name: '叔孙武叔', forms: ['叔孙武叔'], kind: 'contemporary' },
  { id: 'yangfu', name: '阳肤', forms: [], kind: 'contemporary' },
  { id: 'liuxiahui', name: '柳下惠', forms: [], kind: 'ancient' },
  // 古人(书里引他们的话)
  { id: 'yao', name: '尧', forms: ['尧'], kind: 'ancient' },
  { id: 'tang', name: '商汤', short: '汤', forms: [], kind: 'ancient' },
  { id: 'wuwang', name: '周武王', short: '武王', forms: ['武王'], kind: 'ancient' },
  { id: 'zhougong', name: '周公', forms: ['周公'], kind: 'ancient' },
  // 不具名
  { id: 'huo', name: '或人', short: '或', forms: ['或'], kind: 'generic' },
  { id: 'menren', name: '门人', forms: ['门人'], kind: 'generic' },
  { id: 'congzhe', name: '从者', forms: ['从者'], kind: 'generic' },
  { id: 'ren', name: '有人', short: '人', forms: ['人'], kind: 'generic' },
]
// 被评的历史人物(不开口,只建汇读;名字须在段里出现)
export const EXTRA_SETS = [
  { id: 'guanzhong', name: '管仲', mention: ['管仲', '管氏'] },
]

// ——— 人工订正表 ———
// 键「章.段」→ 该条 says 整条覆盖:[k, who, 第几处?],第三项是数字即 k 在段里的第几处,是字串即「锚」——
// 一段含 k 的原文(k 取锚里第一次出现的位置),给光一个「曰」字这类引子定位用。why 写理由。机械结果对的不进表。
// k 与锚里的标点用 ASCII 占位(P() 换成全角):, ， : ： [ 「 ] 」 < 『 > 』 ? ？ ! ！ . 。 / 、
const PUNCT = { ',': COMMA, ':': COLON, '[': LQ, ']': RQ, '<': LQ2, '>': RQ2, '?': '？', '!': '！', '.': '。', '/': DUN }
const P = (s) => String(s).replace(/[,:[\]<>?!./]/g, (c) => PUNCT[c])
export const FIX = {
  '3.21': { says: [['子曰', 'kongzi'], ['或曰', 'huo'], ['曰', 'kongzi', '?]曰:[管氏'], ['曰', 'kongzi', '?]曰:[邦君']], why: '或人第二问「然则管仲知礼乎」没有引子,两处「曰」都是孔子答' },
  '3.23': { says: [['仪封人请见,曰', 'yifengren'], ['出曰', 'yifengren']], why: '「从者见之」是叙事,「出曰」的仍是仪封人' },
  '3.24': { says: [['子谓韶', 'kongzi'], ['谓武', 'kongzi']], why: '「谓武」承上省主语' },
  '6.2': { says: [['冉子为其母请粟', 'ranyou'], ['子曰', 'kongzi', 1], ['曰', 'kongzi', '请益,曰'], ['子曰', 'kongzi', 2], ['子曰', 'kongzi', 3]], why: '冉子「请益」不带引语,下面「与之庾」仍是孔子' },
  '7.13': { says: [['冉有曰', 'ranyou'], ['子贡曰', 'zigong'], ['入曰', 'zigong'], ['曰', 'kongzi', '?]曰:[古之'], ['曰', 'zigong', '.]曰:[怨乎'], ['曰', 'kongzi', '?]曰:[求仁'], ['出,曰', 'zigong']], why: '子贡入问孔子、出告冉有,中间一问一答' },
  '7.29': { says: [['陈司败问', 'chensibai'], ['孔子对曰', 'kongzi'], ['揖巫马期而进之,曰', 'chensibai'], ['子曰', 'kongzi']], why: '「孔子退」之后作揖、说「吾闻君子不党」的是陈司败(集注)' },
  '7.33': { says: [['子路请祷', 'zilu'], ['子曰', 'kongzi', 1], ['子路对曰', 'zilu'], ['子曰', 'kongzi', 2]], why: '底本子路答语漏了收引号,第二个「子曰」在句式上落进了引号里' },
  '9.11': { says: [['病间,曰', 'kongzi']], why: '「子路使门人为臣」是叙事,病间开口的是孔子' },
  '9.26': { says: [['子曰', 'kongzi', 1], ['子曰', 'kongzi', 2]], why: '底本第一处引语漏了收引号;「不忮不求」是孔子引诗、子路所诵,不另标' },
  '10.2': { says: [['必复命,曰', 'kongzi']], why: '乡党篇记孔子的举止,主语是孔子' },
  '10.10': { says: [['拜而受之,曰', 'kongzi']], why: '「康子馈药」是叙事,说「丘未达」的是孔子' },
  '10.14': { says: [['无所归,曰', 'kongzi']], why: '乡党篇的主语是孔子' },
  '10.17': { says: [['曰', 'kongzi']], why: '「山梁雌雉」一句从旧注作孔子语;本章文句历来难解' },
  '11.10': { says: [['季路问事鬼神', 'zilu'], ['子曰', 'kongzi'], ['曰', 'kongzi', '?]曰:[未知生']], why: '「敢问死」是子路续问,没有引子;下面的「曰」是孔子' },
  '11.26': { says: [['对曰', 'ranyou']], why: '孔子问「求，尔何如」(无引子),冉有对' },
  '11.27': { says: [['对曰', 'gongxihua']], why: '孔子问「赤，尔何如」(无引子),公西华对' },
  '11.28': { says: [['对曰', 'zengxi'], ['子曰', 'kongzi'], ['曰', 'zengxi', '也.]曰:[莫春'], ['夫子喟然叹曰', 'kongzi']], why: '孔子问「点，尔何如」(无引子),曾皙对' },
  '13.0': { says: [['子路问政', 'zilu'], ['子曰', 'kongzi'], ['曰', 'kongzi', '请益,曰']], why: '子路「请益」不带引语,「无倦」仍是孔子' },
  '13.3': { says: [['樊迟请学稼', 'fanchi'], ['子曰', 'kongzi', 1], ['曰', 'kongzi', '请学为圃,曰'], ['子曰', 'kongzi', 2]], why: '樊迟两请都不带引语,两答都是孔子' },
  '13.21': { says: [['子曰', 'kongzi', 1], ['子曰', 'kongzi', 2]], why: '底本第一处引语漏了收引号,第二个「子曰」在句式上落进了引号里' },
  '14.9': { says: [['或问子产', 'huo'], ['子曰', 'kongzi'], ['问子西', 'huo'], ['曰', 'kongzi', '.曰:[彼哉'], ['问管仲', 'huo'], ['曰', 'kongzi', '.曰:[人也']], why: '或人三问、孔子三答' },
  '14.12': { says: [['子路问成人', 'zilu'], ['子曰', 'kongzi'], ['曰', 'kongzi', '!]曰:[今之']], why: '「今之成人者」一段从集注作孔子再答(集注另引一说以为子路语)' },
  '14.16': { says: [['子路曰', 'zilu'], ['曰', 'zilu', '.]曰:[未仁'], ['子曰', 'kongzi']], why: '「未仁乎」是子路接着问' },
  '14.25': { says: [['曰', 'kongzi', '焉.曰:[夫子何'], ['对曰', 'shizhe'], ['子曰', 'kongzi']], why: '孔子问使者,使者答' },
  '14.41': { says: [['有荷蒉者而过孔氏之门者,曰', 'hekui'], ['既而曰', 'hekui'], ['子曰', 'kongzi']], why: '荷蒉者先后两说' },
  '15.1': { says: [['子曰', 'kongzi'], ['对曰', 'zigong'], ['曰', 'kongzi', '?]曰:[非也']], why: '孔子呼「赐也」,子贡对' },
  '16.13': { says: [], why: '记国君之妻的称谓,不是说话' },
  '17.0': { says: [['谓孔子曰', 'yanghuo'], ['曰', 'yanghuo', '言.]曰:[怀其宝'], ['曰', 'kongzi', '仁乎?]曰:[不可'], ['曰', 'kongzi', '知乎?]曰:[不可'], ['孔子曰', 'kongzi', '与.]孔子曰']], why: '两处「不可」从站内译文作孔子答;一说是阳货自问自答' },
  '17.5': { says: [['子张问', 'zizhang'], ['孔子曰', 'kongzi'], ['曰', 'kongzi', '?]曰:[恭']], why: '「请问之」是子张续问,没有引子' },
  '17.7': { says: [['子曰', 'kongzi'], ['对曰', 'zilu']], why: '孔子呼「由也」,子路对;「居！吾语女」以下仍是孔子,没有引子' },
  '17.23': { says: [['子贡曰', 'zigong'], ['子曰', 'kongzi'], ['曰', 'kongzi', '者.]曰:[赐也']], why: '「赐也亦有恶乎」是孔子反问(集注、站内译文);下面子贡的答语没有引子' },
  '18.1': { says: [['人曰', 'ren'], ['曰', 'liuxiahui', '?]曰:[直道']], why: '答话的是柳下惠' },
  '18.2': { says: [['齐景公待孔子,曰', 'qijinggong'], ['曰', 'qijinggong', '.]曰:[吾老']], why: '「吾老矣，不能用也」仍是齐景公' },
  '18.5': { says: [['长沮曰', 'changju'], ['子路曰', 'zilu'], ['曰', 'changju', '.]曰:[是鲁孔丘与'], ['曰', 'zilu', '?]曰:[是也'], ['曰', 'changju', '.]曰:[是知津'], ['问于桀溺', 'zilu'], ['桀溺曰', 'jieni'], ['曰', 'zilu', '?]曰:[为仲由'], ['曰', 'jieni', '.]曰:[是鲁孔丘之徒'], ['对曰', 'zilu'], ['曰', 'jieni', '.]曰:[滔滔'], ['夫子怃然曰', 'kongzi']], why: '先长沮、子路,后桀溺、子路,两轮各自轮换' },
  '18.7': { says: [['子曰', 'kongzi'], ['谓柳下惠/少连', 'kongzi'], ['谓虞仲/夷逸', 'kongzi']], why: '「谓……」承上省主语;末句「我则异于是」也是孔子语,底本引号不齐' },
  '19.2': { says: [['子夏之门人,问', 'menren'], ['子张曰', 'zizhang', 1], ['对曰', 'menren'], ['子张曰', 'zizhang', 2]], why: '问的是子夏的门人;他转述的「子夏曰」在他的引号里,不另标' },
  '19.18': { says: [['问于曾子', 'yangfu'], ['曾子曰', 'zengzi']], why: '问的是阳肤' },
  '20.0': { says: [['尧曰', 'yao'], ['曰', 'tang', '禹.曰:[予小子']], why: '「予小子履」是汤的话(履是汤名;集注引《商书·汤诰》);「周有大赉」以下无引子,不标' },
}

// 「只看孔子独白 / 只看问答」怎么算(写进 path 的 rule,App 不必算,items 已列好)
export const PATH_RULES = {
  monologue: '这一条只有孔子开口\uff0c且只开口一次\uff08一处「子曰」「孔子曰」之类\uff09\uff0c也没有不带引子的别人的话\u3002',
  dialogue: '这一条有两个以上的人开口\uff0c其中一人是孔子\u3002',
}

// ——— 派生 ———
const FORMS = PEOPLE.flatMap((p) => p.forms.map((f) => ({ f, id: p.id }))).sort((a, b) => b.f.length - a.f.length)
const byId = Object.fromEntries(PEOPLE.map((p) => [p.id, p]))
const subjectOf = (part) => {
  for (const { f, id } of FORMS) if (part.startsWith(f)) return id
  return null
}
const indexesOf = (s, k) => { const r = []; let i = s.indexOf(k); while (i >= 0) { r.push(i); i = s.indexOf(k, i + 1) } return r }

function splitParts(text, base) {
  const parts = []
  let start = 0
  for (let i = 0; i <= text.length; i++) {
    if (i === text.length || text[i] === COMMA) { parts.push({ t: text.slice(start, i), at: base + start }); start = i + 1 }
  }
  return parts.filter((p) => p.t)
}
const trimTail = (s) => s.replace(new RegExp(`[${COLON}${COMMA}${DUN}\\s]+$`), '')

/** 一条原文 → { says:[{k,who,n?,how,pos,speech}], unintroduced, unbalanced } */
export function analyze(o) {
  const says = []
  const mentions = [] // 顶层叙事里提到的人(轮换兜底用)
  let depth = 0, lastB = 0, unintroduced = 0, cur = null
  const addSay = (k, at, who, how) => { says.push({ k, pos: at, who, how, speech: '' }); cur = says.at(-1); return cur }
  const alternate = (verb) => {
    const lastWho = says.at(-1)?.who
    if (lastWho) {
      for (let j = says.length - 2; j >= 0; j--) if (says[j].who !== lastWho) return [says[j].who, 'alt']
    }
    for (let j = mentions.length - 1; j >= 0; j--) if (mentions[j] !== lastWho) return [mentions[j], 'mention']
    return [null, 'unknown']
  }
  const noteMentions = (text) => { for (const part of splitParts(text, 0)) { for (let i = 0; i < part.t.length; i++) { const id = subjectOf(part.t.slice(i)); if (id && id !== 'huo' && id !== 'ren' && (i === 0 || byId[id].forms.some((f) => f.length > 1 && part.t.slice(i).startsWith(f)))) { mentions.push(id); i += 1 } } } }
  // 一小句里不带引号的「问」:「孟懿子问孝」「问政」(主语承前)。「每事问」「不问马」「问之」「问焉」不算
  const askOf = (part, parts) => {
    const m = /^(.*?)问/.exec(part.t)
    if (!m) return null
    const subj = m[1] ? subjectOf(part.t) : null
    if (m[1] && !subj) return null
    if (/[之焉]$/.test(part.t) || /^(每|不|问人)/.test(part.t)) return null
    if (subj) return [subj, 'direct']
    let who = null
    for (const p of parts) { if (p === part) break; const s = subjectOf(p.t); if (s) who = s }
    return who ? [who, 'clause'] : alternate()
  }
  const handleClause = (raw, base, quoted) => {
    const text = trimTail(raw)
    const parts = splitParts(text, base)
    if (quoted) {
      if (!parts.length) { unintroduced++; return null }
      const last = parts.at(-1)
      const verbish = /曰$/.test(last.t) || /问/.test(last.t) || /谓/.test(last.t)
      if (!verbish) { noteMentions(text); unintroduced++; return null }
      let who = subjectOf(last.t), how = 'direct'
      if (!who) for (let j = parts.length - 2; j >= 0 && !who; j--) { who = subjectOf(parts[j].t); if (who) how = 'clause' }
      if (!who) [who, how] = alternate()
      // 同一小句前半若另有「某某问……」(「子路问事君，子曰」),说话人不同就另记一处;相同就并进引子
      let k = last.t, kAt = last.at
      for (const part of parts.slice(0, -1)) {
        const wq = askOf(part, parts)
        if (!wq) continue
        if (wq[0] === who) { k = text.slice(part.at - base); kAt = part.at; break }
        addSay(part.t, part.at, wq[0], wq[1])
      }
      noteMentions(text)
      return addSay(k, kAt, who, how)
    } else {
      for (const part of parts) {
        const wq = askOf(part, parts)
        if (wq) addSay(part.t, part.at, wq[0], wq[1])
      }
      noteMentions(text)
      return null
    }
  }
  for (let i = 0; i < o.length; i++) {
    const c = o[i]
    if (OPEN.has(c)) {
      if (depth === 0) { const said = handleClause(o.slice(lastB, i), lastB, true); if (said) said.qStart = i }
      depth++
    } else if (CLOSE.has(c)) {
      depth = Math.max(0, depth - 1)
      if (depth === 0) { if (cur && cur.qStart != null && cur.qEnd == null) { cur.qEnd = i; cur.speech = o.slice(cur.qStart + 1, i) } cur = null; lastB = i + 1 }
    } else if (depth === 0 && STOPS.has(c)) {
      handleClause(o.slice(lastB, i), lastB, false)
      lastB = i + 1
    }
  }
  if (depth === 0 && lastB < o.length) handleClause(o.slice(lastB), lastB, false)
  for (const s of says) {
    const all = indexesOf(o, s.k)
    if (all.length > 1) s.n = all.indexOf(s.pos) + 1
  }
  return { says, unintroduced, unbalanced: depth !== 0 }
}

/** 订正表里的 [k, who, n?] → 带位置的 say(n 省了即第一处) */
function fromFix(o, arr) {
  return arr.map(([k0, who, nth]) => {
    const k = P(k0)
    const all = indexesOf(o, k)
    let pos
    if (typeof nth === 'string') {
      const a = P(nth), at = o.indexOf(a)
      if (at < 0 || !a.includes(k)) throw new Error(`订正表:锚「${a}」不在原文里或不含「${k}」:${o.slice(0, 30)}`)
      pos = at + a.indexOf(k)
    } else pos = all[(nth || 1) - 1]
    if (pos == null) throw new Error(`订正表:「${k}」第 ${nth || 1} 处不在原文里:${o.slice(0, 30)}`)
    if (!byId[who]) throw new Error(`订正表:说话人「${who}」不在人名表里`)
    const out = { k, who, pos, how: 'fix', speech: '' }
    if (all.length > 1) out.n = all.indexOf(pos) + 1
    // 话的范围:引子之后第一个开引号到与之配对的收引号(没有引号的问句就是引子本身)
    let q = pos + k.length
    while (q < o.length && (o[q] === COLON || o[q] === COMMA)) q++
    if (OPEN.has(o[q])) {
      let d = 0
      for (let j = q; j < o.length; j++) { if (OPEN.has(o[j])) d++; else if (CLOSE.has(o[j])) { d--; if (!d) { out.speech = o.slice(q + 1, j); out.qStart = q; out.qEnd = j; break } } }
      if (out.qEnd == null) { out.speech = o.slice(q + 1); out.qStart = q; out.qEnd = o.length }
    }
    return out
  })
}

export function deriveAll() {
  const rows = []
  for (const c of pack.chapters) {
    c.segs.forEach((s, seg) => {
      const key = `${c.no}.${seg}`
      const a = analyze(s.o)
      const fix = FIX[key]
      const says = fix ? fromFix(s.o, fix.says) : a.says
      rows.push({ ch: c.no, seg, key, o: s.o, mech: a, says, fixed: !!fix })
    })
  }
  return rows
}

// 一段里某个位置落在谁的话里(没有落在任何人的话里返回 null)
const speakerAt = (says, pos) => says.find((s) => s.qStart != null && pos > s.qStart && pos < (s.qEnd ?? Infinity))

function personSets(rows) {
  const idx = JSON.parse(fs.readFileSync(PEOPLE_IDX, 'utf8'))
  const hitsOf = new Map(idx.people.map((p) => [p.id, p]))
  const out = {}
  const wanted = [...PEOPLE.filter((p) => p.set), ...EXTRA_SETS.map((p) => ({ ...p, forms: [], kind: 'figure' }))]
  for (const p of wanted) {
    const items = new Map() // key → item
    const site = hitsOf.get(p.id)
    const aliases = new Set([...(p.forms || []), ...(site ? site.aliases : []), ...(p.mention || [])].filter((x) => x !== p.name && x.length > 0))
    for (const r of rows) {
      const mine = r.says.filter((s) => s.who === p.id)
      if (mine.length) {
        // 问:引子带「问」,或话里有「敢问 / 请问」,或话以问号收而后面有别人接话(只以问号收的反问不算)
        const isQ = mine.some((s) => /问/.test(s.k) || /(敢问|请问)/.test(s.speech)
          || (/[？]$/.test(s.speech.trim()) && r.says.some((t) => t.pos > s.pos && t.who !== p.id)))
        const first = r.says[0]?.who === p.id
        const note = isQ ? '问' : first ? '言' : '答'
        let k = mine[0].k
        // 引子里没有本人名字(「对曰」「曰」),k 改取段里本人的名字,闸要核「名字在段里」
        const names = [p.name, ...aliases]
        if (!names.some((n) => r.o.includes(n))) k = null
        items.set(r.key, { at: k && names.some((n) => k.includes(n)) ? { ch: r.ch, seg: r.seg, k } : { ch: r.ch, seg: r.seg }, note, _k: k })
        continue
      }
      // 被提到
      let ev = null, pos = -1
      const h = site?.hits.find((x) => x.ch === r.ch && x.para === r.seg)
      if (h && r.o.includes(h.evidence)) { ev = h.evidence; pos = r.o.indexOf(h.evidence) + h.evidence.indexOf(h.term) }
      if (!ev) for (const m of p.mention || []) { const i = r.o.indexOf(m); if (i >= 0) { ev = m; pos = i; break } }
      if (!ev) continue
      const by = speakerAt(r.says, pos)
      items.set(r.key, { at: { ch: r.ch, seg: r.seg, k: ev }, note: by && by.who !== p.id ? '被评' : '被提到' })
    }
    // 落点上的 k:说话的条用引子(含本人名字时),否则用段里本人的某个称呼
    const list = [...items.values()].map((it) => {
      if (!it.at.k) {
        const o = rows.find((r) => r.ch === it.at.ch && r.seg === it.at.seg).o
        const n = [p.name, ...[...aliases].sort((a, b) => b.length - a.length)].find((x) => o.includes(x))
        if (n) it.at.k = n
      }
      delete it._k
      return it
    })
    if (!list.length) continue
    out[`person:${p.id}`] = { kind: 'person', name: p.name, aliases: [...aliases], card: `p-${p.id}`, items: list }
  }
  return out
}

function pathItems(rows) {
  const mono = [], dia = []
  for (const r of rows) {
    const who = r.says.map((s) => s.who)
    const uniq = new Set(who)
    if (who.length === 1 && who[0] === 'kongzi' && !r.mech.unintroduced) mono.push({ ch: r.ch, seg: r.seg })
    if (uniq.size >= 2 && uniq.has('kongzi')) dia.push({ ch: r.ch, seg: r.seg })
  }
  return { mono, dia }
}

// ——— 引《诗》《书》:着色 + 跨书互指 ———
// 一、引出语(「《诗》云」「诗曰」「《书》云」「书云」)后面第一个引号里的话;二、没有引出语、但自成『』的引语(「『不忮不求,何用不臧?』」),
//   在《诗经》里按「只比汉字」搜:整句连续同文,或其中一段连续的小句同文(同文的汉字 ≥ 4 且 ≥ 引语的一半);三、YISHI 表:
//   人工点名的逸诗(今本无此句)。搜到 → says(who: shi)+ xrefs(kind: quote,to 带 book: shijing,k 从诗经原文切);
//   搜不到(逸诗)→ 只着色,并入汇读 motif:yishi;引《书》(who: shu)书桌没有《尚书》,只着色。
//   「诗三百」「不学诗」这类谈论《诗》的不算——不带引出语、也不在『』里的一律不收。
const SHI_GROUP = (ch) => (ch <= 15 ? null : ch <= 22 ? '小雅' : ch <= 25 ? '大雅' : ch <= 28 ? '周颂' : null)
const isHan = (c) => /[㐀-鿿\u{20000}-\u{2FFFF}]/u.test(c)
const hanOf = (t) => [...t].filter(isHan)
let _shijing = null
function shijingIdx() {
  if (_shijing) return _shijing
  const sj = loadBookPack('shijing')
  _shijing = sj.chapters.map((c) => {
    const segs = c.segs.map((s) => (s.kind === 'title' ? '' : s.o))
    return { ch: c.no, title: c.title, segs, titles: c.segs.map((s) => (s.kind === 'title' ? s.o.replace(/[《》]/g, '') : null)), hs: segs.map(hanOf) }
  })
  return _shijing
}
function poemLabel(ch, seg) {
  const C = shijingIdx().find((x) => x.ch === ch)
  let t = ''
  for (let i = seg; i >= 0; i--) if (C.titles[i]) { t = C.titles[i]; break }
  return `《${SHI_GROUP(ch) || C.title}·${t}》`
}
const hasSeq = (hay, nd) => { outer: for (let i = 0; i + nd.length <= hay.length; i++) { for (let j = 0; j < nd.length; j++) if (hay[i + j] !== nd[j]) continue outer; return i } return -1 }
/** 汉字序列 nd 在诗经单段里出现处(一章一段的国风、雅颂;秦风《黄鸟》这类一章几段的,同样按段):返回 { ch, seg, k(从诗经原文切) } */
function findInShi(nd) {
  for (const C of shijingIdx()) for (let seg = 0; seg < C.segs.length; seg++) {
    const a = hasSeq(C.hs[seg], nd)
    if (a < 0) continue
    // 汉字下标 a..a+len-1 → 原文码元区间
    let hi = -1, s = -1, e = -1
    const t = C.segs[seg]
    for (let p = 0; p < t.length;) {
      const cp = t.codePointAt(p), ch = String.fromCodePoint(cp)
      if (isHan(ch)) { hi++; if (hi === a) s = p; if (hi === a + nd.length - 1) e = p + ch.length }
      p += ch.length
    }
    return { ch: C.ch, seg, k: t.slice(s, e) }
  }
  return null
}
/** 一句引语 → 诗经里的落点(null = 今本无)。返回 { hit, fromK, note, rest:[没连上的小句] } */
export function matchShi(q) {
  const parts = []
  const re = /[^\uFF0C\u3002\uFF1B\uFF1F\uFF01\uFF1A]+/g
  for (let m; (m = re.exec(q));) parts.push({ s: m.index, e: m.index + m[0].length, h: hanOf(m[0]) })
  const all = parts.flatMap((p) => p.h)
  if (all.length < 4) return null
  // 1) 整句连续同文
  const whole = findInShi(all)
  if (whole) return { hit: whole, fromK: q.slice(parts[0].s, parts.at(-1).e), rest: [], partial: false }
  // 2) 连续的几个小句同文(取汉字最多的一段)
  let best = null
  for (let i = 0; i < parts.length; i++) for (let j = i; j < parts.length; j++) {
    const nd = parts.slice(i, j + 1).flatMap((p) => p.h)
    if (nd.length < 4) continue
    const f = findInShi(nd)
    if (f && (!best || nd.length > best.n)) best = { n: nd.length, i, j, f }
  }
  if (!best || best.n * 2 < all.length) return { hit: null, coincide: best ? { n: best.n, f: best.f, text: q.slice(parts[best.i].s, parts[best.j].e) } : null }
  const rest = parts.filter((_, x) => x < best.i || x > best.j).map((p) => q.slice(p.s, p.e))
  return { hit: best.f, fromK: q.slice(parts[best.i].s, parts[best.j].e), rest, partial: true }
}
/** 逸诗:人工点名(章.段 → 取段首「…」)。不是《诗经》今本的诗句,只着色。 */
export const YISHI = { '9.30': '段首「…」整句,旧说逸诗(今本《诗经》无;其中「唐棣之华」四字与《召南·何彼秾矣》首句巧合,下文不同)' }
const unitAfter = (o, i) => { // 从 i 起(只许隔一个冒号或逗号)第一个引号里的话 → { s, e }(内容的起止码元)
  let j = i
  while (j < o.length && (o[j] === COLON || o[j] === COMMA)) j++
  if (!OPEN.has(o[j])) return null
  let d = 0
  for (let x = j; x < o.length; x++) { if (OPEN.has(o[x])) d++; else if (CLOSE.has(o[x])) { d--; if (!d) return { s: j + 1, e: x } } }
  return null
}
const trimEnd = (t) => t.replace(/[\uFF0C\u3002\uFF1B\uFF1A\uFF1F\uFF01\u3001\s]+$/u, '')
export function deriveBookQuotes(rows) {
  const says = {}   // 'ch.seg' → [{ k, who, pos }]
  const xrefs = [], yishi = [], log = [], doubt = []
  const add = (r, k, who, pos) => (says[r.key] ||= []).push({ k, who, pos })
  for (const r of rows) {
    const o = r.o
    const covered = []   // 已被引出语认领的引号区间
    // 一、引出语
    for (const m of o.matchAll(/(《?诗》?|《?书》?)(云|曰)/gu)) {
      const k = m[0]
      const isShi = /诗/.test(m[1])
      const u = unitAfter(o, m.index + k.length)
      if (!u) continue
      covered.push(u)
      add(r, k, isShi ? 'shi' : 'shu', m.index)
      if (!isShi) { log.push(`${r.key} 引《书》:${o.slice(u.s, u.e)}`); continue }
      const q = o.slice(u.s, u.e)
      const mt = matchShi(q)
      if (!mt?.hit) { yishi.push({ ch: r.ch, seg: r.seg, k: trimEnd(q), why: '今本无' }); continue }
      xrefs.push(mkX(r, mt))
    }
    // 二、『』里没有引出语的引语(顶层或嵌套的 『』)
    for (let i = 0; i < o.length; i++) {
      if (o[i] !== LQ2) continue
      const u = unitAfter(o, i)
      if (!u || u.s !== i + 1) continue
      if (covered.some((c) => c.s === u.s)) continue
      const q = o.slice(u.s, u.e)
      if (hanOf(q).length < 4) continue
      const mt = matchShi(q)
      if (!mt) continue
      if (!mt.hit) { if (mt.coincide) doubt.push(`${r.key} 「${trimEnd(q)}」只有「${mt.coincide.text}」${mt.coincide.n} 字与《诗经》${mt.coincide.f.ch}.${mt.coincide.f.seg} 巧合,不连`); continue }
      add(r, trimEnd(q), 'shi', u.s)
      xrefs.push(mkX(r, mt))
      if (mt.rest.length) for (const x of mt.rest) yishi.push({ ch: r.ch, seg: r.seg, k: trimEnd(x), why: '今本无' })
    }
    // 三、逸诗表
    if (YISHI[r.key]) {
      const m = /^「([^」]+)」/.exec(o)
      if (!m) throw new Error(`YISHI ${r.key}:段首没有「…」`)
      const q = trimEnd(m[1])
      const mt = matchShi(q)
      if (mt?.hit) throw new Error(`YISHI ${r.key}:其实搜得到,不该列逸诗:${q}`)
      add(r, q, 'shi', 1)
      yishi.push({ ch: r.ch, seg: r.seg, k: q, why: '今本无' })
      if (mt?.coincide) doubt.push(`${r.key} 「${q}」只有「${mt.coincide.text}」${mt.coincide.n} 字与《诗经》${poemLabel(mt.coincide.f.ch, mt.coincide.f.seg)}巧合,当逸诗不连`)
    }
  }
  function mkX(r, mt) {
    const to = { book: 'shijing', ch: mt.hit.ch, seg: mt.hit.seg, k: mt.hit.k }
    let note = `引${poemLabel(mt.hit.ch, mt.hit.seg)}`
    if (mt.partial) note += `\uFF1B「${mt.rest.map(trimEnd).join('」「')}」今本无此句`
    return { from: { ch: r.ch, seg: r.seg, k: trimEnd(mt.fromK) }, to, kind: 'quote', note }
  }
  return { says, xrefs, yishi, log, doubt }
}
// 逸诗并成的汇读
export function yishiSet(yishi) {
  return { kind: 'motif', name: '今本《诗经》无的引诗', items: yishi.map((y) => ({ at: { ch: y.ch, seg: y.seg, k: y.k }, note: '今本《诗经》无此句' })) }
}

// ——— 「这是对谁说的」:孔子的答语 → 问者 ———
// 同一段里「某问……(引语)子曰……」:问者 = 引子里带名字的人(how 为 direct / fix),引子或其引语是「问」;
// 紧接着开口的是孔子;题面 = 孔子答语的第一句(到句末标点),答案 = 问者。
// 收:题面不含问者的称呼(免得泄底)、汉字 ≥ 5、整部《论语》里只出现一次;问者须是 PEOPLE 里有名有姓的(不收「或」「门人」这类)。
// --write 时进读法包(quiz 的 whom 一条,见 whomQuizEntry);App 的题型 Desk/Model/Quiz.swift「这是对谁说的」。
export function deriveWhomQuiz(rows) {
  const hanAll = hanOf(rows.map((r) => r.o).join(''))
  const countIn = (nd) => { let n = 0; for (let i = 0; i + nd.length <= hanAll.length; i++) { let ok = true; for (let j = 0; j < nd.length; j++) if (hanAll[i + j] !== nd[j]) { ok = false; break } if (ok) n++ } return n }
  const out = [], skipped = {}
  const skip = (why) => (skipped[why] = (skipped[why] || 0) + 1)
  for (const r of rows) {
    const ss = [...r.says].sort((a, b) => a.pos - b.pos)
    for (let i = 0; i + 1 < ss.length; i++) {
      const a = ss[i], b = ss[i + 1]
      if (a.who === 'kongzi' || b.who !== 'kongzi') continue
      const p = byId[a.who]
      if (!p || p.kind === 'generic') { skip('问者不具名'); continue }
      if (!(a.how === 'direct' || a.how === 'fix')) { skip('问者靠推断'); continue }
      // 问:引子里有「问」;或问者是这一段里头一个开口的、话以问号收(「子贡曰:「君子亦有恶乎?」」)。孔子先问、别人答、孔子再说的(15.1)不收
      if (!a.k.includes('问') && !(i === 0 && /\uFF1F\s*$/.test(a.speech || ''))) { skip('引子不是问'); continue }
      if (/问.+于/.test(a.k)) { skip('转问(问某人于某人)'); continue }
      const sp = b.speech
      if (!sp) { skip('孔子无引语'); continue }
      const m = /^[^。？！；]*[。？！；]?/.exec(sp)
      const stem = m[0].trim()
      if (!stem || !r.o.includes(stem)) { skip('切不出题面'); continue }
      if (/[\u300C\u300D\u300E\u300F]/.test(stem)) { skip('题面带引号'); continue }
      const h = hanOf(stem)
      if (h.length < 5) { skip('题面太短'); continue }
      if (p.forms.concat([p.name]).some((f) => f && stem.includes(f))) { skip('题面带问者名'); continue }
      if (countIn(h) !== 1) { skip('题面不唯一'); continue }
      // 同一段里孔子答了几处、问者问了几处:一问一答才收
      if (ss.filter((x) => x.who === a.who).length !== 1) { skip('问者在段里不止一次开口'); continue }
      out.push({ at: { ch: r.ch, seg: r.seg, k: trimEnd(stem) }, ask: { k: a.k, who: a.who, name: p.name }, answer: a.who, answerName: p.name })
    }
  }
  return { items: out, skipped }
}

// 起草者人读时标为偏弱的两条,不进题源(11.12 闵子骞「夫人不言」是孔子说他的话,不像答他;14.19 康子那条题面只是一串人名)。
// 记作「章.段 问者 id」。
export const WHOM_DROP = ['11.12 minziqian', '14.19 jikangzi']
export const WHOM_TITLE = '这是对谁说的'

/** 读法包里 quiz 的那一条(题源去掉偏弱的,每条只留 {ch, seg, k, who})。 */
export function whomQuizEntry(items) {
  const drop = new Set(WHOM_DROP)
  return { kind: 'whom', title: WHOM_TITLE, items: items.filter((it) => !drop.has(`${it.at.ch}.${it.at.seg} ${it.answer}`)).map((it) => ({ ch: it.at.ch, seg: it.at.seg, k: it.at.k, who: it.answer })) }
}

function main() {
  const rows = deriveAll()
  const how = {}
  let unknown = 0, unbalanced = 0, unintro = 0, segsWithSays = 0
  for (const r of rows) {
    if (r.says.length) segsWithSays++
    if (r.mech.unbalanced) unbalanced++
    unintro += r.mech.unintroduced
    for (const s of r.says) { how[s.how] = (how[s.how] || 0) + 1; if (!s.who) unknown++ }
  }
  const fixedSegs = rows.filter((r) => r.fixed).length
  const mechSegs = rows.filter((r) => !r.fixed && r.says.length).length
  const noSay = rows.filter((r) => !r.says.length)
  console.log(`《论语》${rows.length} 条:有人开口 ${segsWithSays} 条(机械 ${mechSegs} · 订正表 ${fixedSegs});无人开口 ${noSay.length} 条`)
  console.log(`  引子 ${Object.values(how).reduce((a, b) => a + b, 0)} 处:` + Object.entries(how).map(([k, v]) => `${{ direct: '引子里有名字', clause: '名字在同句前半', alt: '对话轮换推', mention: '上文提到的人', fix: '订正表', unknown: '判不了' }[k] || k} ${v}`).join(' · '))
  console.log(`  未定说话人 ${unknown} 处 · 底本引号不齐 ${unbalanced} 条 · 没有引子的引语 ${unintro} 处`)
  for (const id of Object.keys(FIX)) if (!rows.find((r) => r.key === id)) console.log(`  ✗ 订正表的 ${id} 不存在`)
  const used = new Set(rows.flatMap((r) => r.says.map((s) => s.who)))
  for (const p of PEOPLE) if (!used.has(p.id)) console.log(`  · ${p.name} 没有开口处`)
  if (process.argv.includes('--report')) {
    for (const r of rows) {
      const tag = r.fixed ? 'F' : r.says.some((s) => s.how === 'alt' || s.how === 'mention' || s.how === 'unknown') ? '?' : r.mech.unbalanced ? '!' : ' '
      console.log(`${tag} ${r.key.padEnd(6)} ${r.says.map((s) => `${s.k}${s.n ? '#' + s.n : ''}→${s.who}${s.how === 'direct' ? '' : '(' + s.how + ')'}`).join(' | ')}   ‖ ${r.o.slice(0, 36)}`)
    }
  }
  const qo = process.argv.find((a) => a.startsWith('--quiz-out='))
  if (qo) {
    const q = deriveWhomQuiz(rows)
    fs.writeFileSync(qo.slice('--quiz-out='.length), JSON.stringify({ book: 'lunyu', kind: 'whom', items: q.items }, null, 1) + '\n')
    console.log(`✓ 「对谁说」候选 ${q.items.length} 条;略过:` + Object.entries(q.skipped).map(([k, v]) => `${k} ${v}`).join(' · '))
  }
  if (!process.argv.includes('--write')) return
  const draft = fs.existsSync(DRAFT) ? JSON.parse(fs.readFileSync(DRAFT, 'utf8')) : { book: 'lunyu', v: 1 }
  // speakers
  const sets = draft.sets || {}
  const ps = personSets(rows)
  for (const k of Object.keys(sets)) if (k.startsWith('person:') && !ps[k]) delete sets[k]
  for (const [k, v] of Object.entries(ps)) {
    const old = sets[k] || {}
    const card = (draft.cards || {})[v.card] ? v.card : undefined
    sets[k] = { ...old, kind: 'person', name: v.name, aliases: v.aliases, ...(card ? { card } : {}), items: v.items }
    if (!card) delete sets[k].card
  }
  draft.sets = sets
  draft.speakers = {}
  for (const p of PEOPLE) {
    if (!used.has(p.id)) continue
    const sp = { name: p.name }
    if (p.short) sp.short = p.short
    if (sets[`person:${p.id}`]) sp.set = `person:${p.id}`
    if ((draft.cards || {})[`p-${p.id}`]) sp.card = `p-${p.id}`
    draft.speakers[p.id] = sp
  }
  const bq = deriveBookQuotes(rows)
  if (Object.values(bq.says).some((a) => a.some((x) => x.who === 'shi'))) draft.speakers.shi = { name: '诗', kind: 'book', book: 'shijing' }
  if (Object.values(bq.says).some((a) => a.some((x) => x.who === 'shu'))) draft.speakers.shu = { name: '书', kind: 'book' }
  // marks.says
  const marks = draft.marks || {}
  for (const ch of Object.keys(marks)) for (const seg of Object.keys(marks[ch])) delete marks[ch][seg].says
  for (const r of rows) {
    if (!r.says.length) continue
    marks[r.ch] ||= {}
    marks[r.ch][r.seg] ||= {}
    marks[r.ch][r.seg].says = r.says.map((s) => (s.n ? { k: s.k, who: s.who, n: s.n } : { k: s.k, who: s.who }))
  }
  // 引书的 says:按位置插进已有的 says 里(不动已有各条的顺序与 n)
  for (const [key, adds] of Object.entries(bq.says)) {
    const [ch, seg] = key.split('.').map(Number)
    const row = rows.find((r) => r.key === key)
    marks[ch] ||= {}
    marks[ch][seg] ||= {}
    const list = marks[ch][seg].says || []
    const posOf = (x) => { const all = indexesOf(row.o, x.k); return all[(x.n || 1) - 1] }
    for (const a of adds.sort((x, y) => x.pos - y.pos)) {
      const all = indexesOf(row.o, a.k)
      const at = all.findIndex((p) => p >= a.pos)
      const nth = at < 0 ? 1 : at + 1
      const e = { k: a.k, who: a.who }
      if (all.length > 1) e.n = nth
      let ins = list.findIndex((x) => posOf(x) > (all[nth - 1] ?? a.pos))
      if (ins < 0) ins = list.length
      list.splice(ins, 0, e)
    }
    marks[ch][seg].says = list
  }
  for (const ch of Object.keys(marks)) { for (const seg of Object.keys(marks[ch])) if (!Object.keys(marks[ch][seg]).length) delete marks[ch][seg]; if (!Object.keys(marks[ch]).length) delete marks[ch] }
  draft.marks = marks
  // 两条机算 path
  const { mono, dia } = pathItems(rows)
  draft.paths ||= []
  const setPath = (key, title, note, rule, items, extra = {}) => {
    const i = draft.paths.findIndex((p) => p.key === key)
    const old = i >= 0 ? draft.paths[i] : {}
    const p = { key, title: old.title || title, note, rule: ['story', 'monologue', 'dialogue'].includes(old.rule) ? old.rule : rule, ...extra, items }
    if (i >= 0) draft.paths[i] = p; else draft.paths.push(p)
  }
  setPath('kongzi-only', '只看孔子独白', `孔子一人开口的 ${mono.length} 条`, PATH_RULES.monologue, mono, { speaker: 'kongzi' })
  setPath('dialogue', '只看问答', `孔子与人对答的 ${dia.length} 条`, PATH_RULES.dialogue, dia)
  // 引《诗》的跨书互指(只换 to.book 为 shijing 的那些;别的互指不动)
  draft.xrefs = (draft.xrefs || []).filter((x) => x.to?.book !== 'shijing').concat(bq.xrefs.sort((a, b) => a.from.ch - b.from.ch || a.from.seg - b.from.seg))
  if (!draft.xrefs.length) delete draft.xrefs
  draft.sets ||= {}
  if (bq.yishi.length) draft.sets['motif:yishi'] = yishiSet(bq.yishi); else delete draft.sets['motif:yishi']
  // 「这是对谁说的」:quiz 里 whom 那一条整条换(别的题型的点名不动、次序不动;没有就排在最后)
  const wq = whomQuizEntry(deriveWhomQuiz(rows).items)
  draft.quiz ||= []
  const wi = draft.quiz.findIndex((q) => q.kind === 'whom')
  if (wi >= 0) draft.quiz[wi] = wq; else draft.quiz.push(wq)
  for (const l of bq.log) console.log('  书', l)
  for (const l of bq.doubt) console.log('  存疑', l)
  for (const x of bq.xrefs) console.log('  诗', `${x.from.ch}.${x.from.seg}`, x.note, '←', x.from.k, '→', `${x.to.ch}.${x.to.seg}`)
  for (const y of bq.yishi) console.log('  逸诗', `${y.ch}.${y.seg}`, y.k)
  fs.writeFileSync(DRAFT, JSON.stringify(draft, null, 1) + '\n')
  console.log(`✓ 写入 ${path.relative(ROOT, DRAFT)} · 按人汇读 ${Object.keys(ps).length} 组 · 独白 ${mono.length} 条 · 问答 ${dia.length} 条`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
