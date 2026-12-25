#!/usr/bin/env node
// 读法包(docs/desk-reading-spec.md §1–§5)· 本机 Codex CLI 起草 —— 只进暂存,人审之后才进真源。
// 范围:B 语录对话、C 论证篇章、E 短章诵读(2026-12 第一轮 38 本),D 寓言史事、A 经传叠层、F 诗词曲、G 条文与表、I 古文、H 命理(第二轮,
// 规格 §8;机算部分在 study/machine-extras.mjs,F/G/I/H 的新界面件另有界面单)。
// 做法照 extras-codex.mjs:`codex exec` 子进程(concepts-lib 的 runCodex)、stdin 关掉、已有输出跳过、连续 3 个单元失败即停、
// 日志里有限流字样先等 3 分钟再试(至多 3 次)、退出码 0 全成 / 1 有零星失败 / 3 额度或限流停下。
// 工作目录 scripts/.desk-study/<书id>/;暂存成品 scripts/.desk-study/_staged/<书id>.json(由 study-apply.mjs 写)。**绝不写 scripts/authored/**。**
//
//   node scripts/desk/study-codex.mjs <书id> shape  [--force] [--prep-only] [--work DIR]
//   node scripts/desk/study-codex.mjs <书id> data   [--units 1,3] [--concurrency 1] [--force] [--prep-only] [--resanitize] [--work DIR]
//     --resanitize:不起 Codex,用存下的 data/out/<NN>.raw.json 按现在的核法重核
//   node scripts/desk/study-codex.mjs <书id> book   [--force] [--prep-only] [--no-codex] [--work DIR]
//   node scripts/desk/study-codex.mjs --estimate [书id…]           只按章目算单元数与 in.json 大小,不起 Codex、不写盘
//   (拼包入暂存:study-apply.mjs <书id>)
//
// shape :一本书一次会话。shape/in.json(章目、书级导读逐段、引子统计、规格条文、这一类能用的键、裁过的样板包)
//         → Codex 写 shape/out.json(四问 answers、plan、special/devices、cards / outline / layers / paths / speakers / topics / concepts)
//         → 脚本逐项核(构造临时包过 check-desk-study 的闸,不合的剔掉,原因记进 shape/sanitized.json)→ shape.json。
// data  :按章成单元(小章合包、长章按段切,一段不拆),并发。data/in/<NN>.json(这几章原文逐段 {seg,o,t}、shape 里与逐章有关的计划、
//         各键的格式与样例)→ Codex 写 data/out/<NN>.raw.json → 脚本核(坐标、原文子串、字数,与闸同一套)→ data/out/<NN>.json,剔除记进 data/sanitized/。
// book  :机算(按人 / 按题 / 按概念汇读、背诵、自测、筛读、重出句候选)不交 Codex;要通观全书的两样——重出句的取舍与说明、
//         长章拆单元后整章的论点(thesis)——才起一次 Codex。book/in.json → book/out.json。没有这两样就不起。
import { sayNotes } from '../lib/say-note.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { checkStudy, quizShortfall, clauses, TOP_KEYS, LIMITS, XREF_KINDS, OUTLINE_KINDS, LAYER_STYLES, SPEAKER_KINDS, GIST_HEAD_BANNED } from './check-desk-study.mjs'
import { ROOT, getBook as defaultGetBook, titleOf, runCodex as defaultRunCodex, len, LIMIT_RE, redOf, RED_OF_BATCH, COMMON } from './concepts-lib.mjs'
import { docParas, loadDaoduDoc, siteSources, readJson, writeJson, sizeOf } from './extras-codex.mjs'
import { bookById } from './books.mjs'
import { machineExtras, poemsOf } from './study/machine-extras.mjs'

export const WORK_ROOT = path.join(ROOT, 'scripts/.desk-study')
export const STAGED = path.join(WORK_ROOT, '_staged')
export const workDir = (id) => path.join(WORK_ROOT, id)

// ───────────────────────── 范围与分类 ─────────────────────────
// 照委托时给的三份书单;与 plan.json(跟踪表)分类不同的几本另记在 CLASS_NOTE,prep 时打印。
const B = ['chuanxilu', 'daxuewen', 'tanjing', 'jingangjing', 'weimojie', 'suwen', 'lingshu', 'nanjing', 'wuzi', 'liutao', 'weigongwendui', 'wenzi', 'xiangshan']
const C = ['hanfeizi', 'shangjunshu', 'shenzi', 'yinwenzi', 'simafa', 'weiliaozi', 'sanlue', 'mozi', 'changduanjing', 'zuowanglun', 'tianyinzi', 'liji', 'guanzi', 'baopuzi']
const E = ['xinjing', 'sishierzhang', 'yijiaojing', 'badaren', 'amituojing', 'xinxinming', 'zhengdaoge', 'huangting',
  'qingjingjing', 'ganyingpian', 'yinfujing', 'dingguanjing', 'caigentan', 'weiluyehua', 'xiaochuangyouji',
  // 第三轮(2026-12-24):蒙学九部
  'sanzijing', 'baijiaxing', 'qianziwen', 'dizigui', 'zengguang', 'shenglvqimeng', 'liwengduiyun', 'youxueqionglin', 'longwenbianying']
// 第二轮(2026-12-05 定,规格 §8):与 plan.json 的分类一致
const D = ['zhanguoce', 'liezi', 'baiyujing', 'shiji']
const A = ['cantongqi']
const F = ['tangshi300', 'songci300', 'songci-buyi', 'yuanqu', 'wuzhenpian']
const G = ['shanghanlun', 'jinkui', 'bencaojing']
const I = ['kewen', 'guwenguanzhi']
const H = ['zhenquan', 'qiongtong', 'ditiansui', 'yuanhai', 'sanming', 'wuxingdayi', 'lixuzhong', 'luoluzi', 'yuzhao', 'shenfeng', 'tanyuan', 'zengshan', 'meihua', 'ziwei']
export const CLASSES = { B, C, E, D, A, F, G, I, H }
export const CLASS_OF = Object.fromEntries(Object.entries(CLASSES).flatMap(([k, ids]) => ids.map((b) => [b, k])))
export const CLASS_NAME = { B: '语录对话', C: '论证篇章', E: '短章诵读', D: '寓言史事', A: '经传叠层', F: '诗词曲', G: '条文与表', I: '古文', H: '命理' }
/** 与 plan.json 不一致之处(以委托书单为准跑,差异留给人定)。 */
export function classNote(id, planFile = path.join(ROOT, 'scripts/authored/desk-study/plan.json')) {
  try {
    const plan = readJson(planFile)
    const k = plan.classes.find((c) => c.books.includes(id))?.key
    return k && k !== CLASS_OF[id] ? `plan.json 归 ${k} 类,这里按 ${CLASS_OF[id]} 类跑` : ''
  } catch { return '' }
}
// 各类的样板包(只学形状):主样板 + 补一份看某个件的写法
export const SAMPLE_OF = { B: ['lunyu', 'mengzi'], C: ['sunzi', 'guiguzi'], E: ['daodejing', 'xiaojing'], D: ['zhuangzi'], A: ['daodejing', 'zhongyong'],
  F: ['shijing'], G: ['suwen', 'nanjing'], I: ['xunzi', 'sunzi'], H: ['xiaojing'] }
// 各类的可选特性(shape 的 plan 逐个定 use;data 只做 use 为 true 的)
export const FEATURES = {
  B: ['says', 'gist', 'topics', 'recite', 'skeleton'],
  C: ['skeleton', 'gist', 'says', 'recite', 'concepts'],
  E: ['gist', 'recite', 'parallel', 'concepts', 'says'],
  D: ['stories', 'says', 'gist', 'recite', 'concepts'],
  A: ['gist', 'recite', 'concepts', 'skeleton'],
  F: ['gist', 'recite', 'concepts'],          // F 的 gist 是「诗旨」:一首一句,挂在这一首的首段(唐诗是诗题段)
  G: ['gist', 'recite', 'concepts'],
  I: ['skeleton', 'recite', 'gist'],
  H: [],                                        // 命理只跑 shape(书级卡与结构);逐章的件全是机算或组包已有
}
// 逐章(data 步)要写的特性;concepts 只在 shape 定词、出处由机器找
export const DATA_FEATURES = ['says', 'gist', 'topics', 'recite', 'skeleton', 'parallel', 'stories']
export const DEFAULT_ON = { B: ['says', 'gist', 'topics', 'recite'], C: ['skeleton', 'gist', 'recite', 'concepts'], E: ['gist', 'recite', 'parallel', 'concepts'],
  D: ['stories', 'gist', 'recite'], A: ['gist', 'recite', 'concepts'], F: ['gist', 'recite'], G: ['gist', 'recite'], I: ['skeleton', 'recite'], H: [] }
// 某本书无论 shape 怎么定都不开的特性(本草经:一段一药,段旨只能复述主治;名句无从谈起)
// 百家姓一段一串姓氏,没有可概括的话;两部对韵逐段是对子,段旨只能抄一遍物名
export const FORCE_OFF = { bencaojing: ['gist', 'recite', 'concepts'], baijiaxing: ['gist', 'recite', 'concepts', 'says'], shenglvqimeng: ['gist', 'says'], liwengduiyun: ['gist', 'says'] }
// 通观全书时找重出句候选的类(诗词曲、条文与表、命理的「重出」多是套语、方药行与歌诀,另有机算的目录,不找)
export const ECHO_CLASSES = ['B', 'C', 'E', 'D', 'A', 'I']
// 第二轮的书汇读默认收紧(第一轮人审时逐本加的 shape.assemble,这里一开始就带上)
export const ASSEMBLE_DEFAULT = { D: { personMin: 3, conceptMax: 12 }, A: { conceptMax: 12 }, F: { conceptMax: 12 }, G: { conceptMax: 12 }, I: { personMin: 3 } }
/** 一本书这一特性开不开:FORCE_OFF 优先,其次 shape.plan,再其次这一类的默认。 */
export const featureOn = (id, f, plan) => !(FORCE_OFF[id] || []).includes(f) && (FEATURES[CLASS_OF[id]] || []).includes(f) && (plan?.[f]?.use ?? DEFAULT_ON[CLASS_OF[id]].includes(f))

/** 这一类能用的键(给 Codex 看,也是报告里那张表的来源)。stage:shape 本步写 · data 逐章写 · machine 脚本算 · book 通观全书时写。 */
export const KEYS = [
  { key: 'cards', cls: 'BCEDAFGIH', stage: 'shape', what: '说明卡。书级读法卡(键 how / chengshu 一类)、人物卡 p-<说话人 id>、题卡 t-<题键>、概念卡 c-<概念 id>、层卡 l-<层键>', fmt: '{"<卡键>":{"name":"卡名","short":"窄处用的短名(可省)","kicker":"读法 · 成书(小标,可省)","brief":"≤ 60 字","body":["每段 ≤ 160 字,1–4 段"],"see":["相关的卡键"],"layer":"层键(可省)"}};卡键只用小写字母、数字、连字符;本步不写 eg(原文引例由机器挂)' },
  { key: 'outline', cls: 'BCEDAFGIH', stage: 'shape', what: '这本书的形(书首页的结构图)。tree:章分组(from/to 是章号,同级连续、不重叠、不断档,子块在父块范围内);list:清单(每条 at 指到章或段);chain:一条链(每环 at 必须指到段,title 一个词)', fmt: '{"kind":"tree","title":"全书怎么组成","note":"≤ 40 字,如「这是通行的一种分法,不是原书所分」","nodes":[{"title":"…","note":"≤ 40 字","from":1,"to":3,"card":"卡键(可省)","children":[{"title":"…","note":"…","from":1,"to":1}]}]};只有一章的书用 list 或 chain,节点写 at:{"ch":1,"seg":段号}' },
  { key: 'layers', cls: 'BCEDAFGIH', stage: 'shape', what: '书里确有几层文字或几部分时才写(经 / 说、前集 / 后集、本经 / 附篇)。chapters 是整章的层(各层不重叠)', fmt: '{"<层键>":{"name":"层名","style":"flush / flush-bold / indent / rule / quiet","note":"≤ 160 字","toc":"目录里一句 ≤ 60 字","chapters":{"from":1,"to":12},"card":"卡键(可省)"}}' },
  { key: 'paths', cls: 'BCEDAFGIH', stage: 'shape', what: '筛读路径:先读几章(按章)。按人的路径由机器从说话人汇读算', fmt: '[{"key":"first3","title":"先读三篇","note":"≤ 40 字","items":[{"ch":1},{"ch":3}]}]' },
  { key: 'speakers', cls: 'B(C、E、D 书里有对话才写)', stage: 'shape', what: '说话人名单。id 小写拼音;name 全名;short 窄处用的短名;aliases 原文里称呼他的别的字样(机器靠它把「某曰」归到这个人,也用来核汇读:人名须在那一段原文里出现);card 人物卡键', fmt: '{"wuqi":{"name":"吴起","short":"吴子","aliases":["吴子","起"],"card":"p-wuqi"}}' },
  { key: 'topics', cls: 'B', stage: 'shape', what: '同题并看的题目(问政、问将、问兵……):下一步逐章把属于这个题的段标出来,机器汇成 sets["topic:<键>"]', fmt: '[{"key":"wenjiang","name":"论将","hint":"哪些段算这个题(≤ 60 字)","card":"t-wenjiang"}]' },
  { key: 'concepts', cls: 'CEDAFG', stage: 'shape', what: '这本书反复讲的核心词(3–10 个;内丹书是隐语,只列出处、不演工法):机器在全书原文里找出处,汇成 sets["concept:<id>"](每处取含这个词的那一小句)', fmt: '[{"id":"jing","name":"静","terms":["静","清静"],"card":"c-jing"}]' },
  { key: 'marks.<章>.<段>.says', feature: 'says', cls: 'B(C、E、D 可选)', stage: 'data', what: '这一段里谁开口:k 是引出他说话的那几个字(该段原文精确子串,如「文侯曰」「起对曰」),who 是说话人 id;同一个 k 在段里出现几次的按出现先后各写一条(机器补 n)', fmt: '"says":[{"k":"武侯问曰","who":"wuhou"},{"k":"起对曰","who":"wuqi"}]' },
  { key: 'marks.<章>.<段>.gist', feature: 'gist', cls: 'BCEDAFGI', stage: 'data', what: '段旨:一句话说这一段讲什么(≤ 30 字),照原文概括、不加评价;原文 ≤ 20 字的段不写。F 诗词曲是「诗旨」:一首一句,只写在 poems 给的每首首段 from 上(唐诗是诗题段)', fmt: '"gist":"…"' },
  { key: 'skeleton.<章>', feature: 'skeleton', cls: 'C(B 长篇可选)、A、I(一篇文章怎么起承转合)', stage: 'data', what: '这一篇怎么走:thesis 论点(≤ 60 字),steps 几步(title 步名 ≤ 12 字、gist ≤ 30 字、from/to 是本章段号,依次往后、不重叠;一段太长、一步从段中间起的写 k:那一段里这一步开头的 2–12 个字,可与前一步同段);列举段(五事七计那种)写 lists:[{title, items:[{k 名目, at:{ch,seg,k 原文里说它的那一句}}]}]', fmt: '{"thesis":"…","steps":[{"title":"…","gist":"…","from":0,"to":1,"lists":[{"title":"五事","items":[{"k":"道","at":{"ch":1,"seg":1,"k":"道者，令民与上同意"}}]}]}]}' },
  { key: 'topics(逐章标)', feature: 'topics', cls: 'B', stage: 'data', what: '这一段属于 shape 定下的哪个题', fmt: '"topics":[{"key":"wenjiang","seg":3,"k":"原文里点题的几个字","note":"≤ 40 字(可省)"}]' },
  { key: 'recite(候选)', feature: 'recite', cls: 'BCEDAFGI', stage: 'data', what: '每章挑 0–3 句值得背的名句(原文精确子串,一句或两三句,8–60 字)', fmt: '"recite":[{"seg":2,"k":"…"}]' },
  { key: 'parallel(候选)', feature: 'parallel', cls: 'E', stage: 'data', what: '这一章对句、排比多,适合分行读', fmt: '"parallel":true' },
  { key: 'motifs', cls: 'D', stage: 'shape', what: '母题(3–10 个,同一个意思换着故事讲的那几样):下一步逐个故事挂上,机器汇成 sets["motif:<id>"] 并作寓言目录的筛选标签', fmt: '[{"id":"ji","name":"技进乎道","hint":"哪些故事算(≤ 60 字)"}]' },
  { key: 'stories', feature: 'stories', cls: 'D', stage: 'data', what: '故事(寓言、史事、说辞里的譬喻):一则一条。from/to 是本章段号(一段里起的写 k:那一段里故事开头的 2–12 个字);brief 梗概 ≤ 60 字照原文说、不评;chengyu 由它来的成语(from 是原文出处句,原文没有这几个字的写 later:true);motifs 挂 shape 的母题。故事之间不交叉(可以一则套在另一则里)', fmt: '"stories":[{"key":"yugong","name":"愚公移山","short":"愚公","from":3,"to":3,"k":"太形、王屋二山","brief":"…","chengyu":[{"text":"愚公移山","from":"…原文…","later":true}],"motifs":["zhi"]}]' },
  { key: 'sets', cls: 'BCEDAFGI', stage: 'machine', what: 'person:<id>(从 says 归并,人名须在那段原文里)· topic:<键>(逐章标的题)· concept:<id>(全书 grep 概念词)' },
  { key: 'speakers(包里的)', cls: 'BCED', stage: 'machine', what: '开过口的人,连上 set 与 card' },
  { key: 'recite', cls: 'BCEDAFGIH', stage: 'machine', what: '「名句」一组(逐章候选汇总);E 类另加「逐章」(多章且章短)或「全文」(单章且 ≤ 3500 字)' },
  { key: 'quiz', cls: 'BCEDAFGIH', stage: 'machine', what: '只点名题型:next-line(接下句)/ who-said(这是谁说的)/ list-recall(列举接答);逐个用闸的 quizShortfall 判出不出得来' },
  { key: 'paths(按人)', cls: 'B', stage: 'machine', what: '「只看某人」:汇读 ≥ 5 条、又不占全书一半以上的说话人' },
  { key: 'parallel', cls: 'E', stage: 'machine', what: '逐章候选里标了 true 的章' },
  { key: 'F 机算', cls: 'F', stage: 'machine', what: '每首的起止(poems)、格律 prosody(平仄与韵脚,韵书所记)、诗目 / 诗人 / 词牌 / 曲牌 / 宫调目录、体裁结构图——都不用写' },
  { key: 'G 机算', cls: 'G', stage: 'machine', what: '方名目录与「这个方在全书各处」(伤寒、金匮)、六经与篇次结构图(伤寒)、三品 × 部的表与药名目录(本草)——都不用写' },
  { key: 'I 机算', cls: 'I', stage: 'machine', what: '卷目或学段结构图、课本筛读(初中 / 高中)、课本整篇背诵、课本篇目 / 出处与作者 / 按题目末字的目录——都不用写' },
  { key: 'H 机算', cls: 'H', stage: 'machine', what: '歌诀背诵、调候表与六十日时表当目录、滴天髓原文 / 原注 / 任氏三层;概念卡、命例盘、前置条在组包里——都不用写' },
  { key: 'D 机算', cls: 'D', stage: 'machine', what: '故事的起止标记、故事卡、寓言目录(按母题筛)、母题汇读、「只读故事」筛读、成语自测;战国策另有按年代的目录' },
  { key: 'A 机算', cls: 'A', stage: 'machine', what: '参同契里的卦名到《周易》那一卦的跨书互指(站内四十五处桥点)' },
  { key: 'xrefs', cls: 'BCEDAI', stage: 'book', what: '书内重出句:机器找跨段 ≥ 8 个汉字相同的候选,通观全书时挑真有意义的并写 note(≤ 40 字)' },
  { key: 'skeleton.<章>.thesis(长章)', cls: 'CAI', stage: 'book', what: '长章拆成几个单元起草的,整章的论点在 book 步对着各步补写' },
]
export const keysFor = (cls) => KEYS.filter((k) => k.cls.includes(cls))

// ───────────────────────── 红线与用词 ─────────────────────────
const NEIDAN = new Set(['cantongqi', 'wuzhenpian', 'huangting'])
/** 一本书的红线(站内各组口径;concepts-lib 的 redOf / RED_OF_BATCH 为底)。 */
export function redFor(bookId) {
  const g = bookById(bookId)?.group
  const byKey = { ru: 'rujia', fa: 'fajia', bing: 'bingjia', mo: 'mojia', zong: 'zongheng', moulue: 'chushi', dao: 'laozhuang', tangshi: 'shici', songci: 'shici', yuanqu: 'shici', guwen: 'wenti' }
  let red = ''
  if (g === 'mingli' || g === 'zhongyi' || g === 'fo') red = redOf({ key: g, group: g })
  else if (g === 'xin') red = '心学取思想史视角,如实讲书里的说法,不作成功学、心灵鸡汤与现代借用。各家不一处并陈不裁断。'
  else if (byKey[g]) red = redOf({ key: byKey[g], group: g })
  if (g === 'zhongyi') red += '研习不诊疗:原典的方药与主治照原文,我方文字不述功效、用法、用量,不教自疗;不写「可治」「主治」「服用」「剂量」「疗效」「治疗」「功效」这类字眼(机器粗筛会剔)。'
  if (g === 'mingli') red += '研习不断命:原典断语照录,我方文字只讲书里怎么说、为什么这么说,不为之背书,不教人套用;不写「主富贵」「必凶」「此命」「注定」这类字眼(机器粗筛会剔)。各家说法不一处并陈不裁断。'
  if (g === 'meng') red = '蒙学取教育史与文献视角:讲这本书教什么、怎么编、典出哪里,不作国学鸡汤,不劝人照做,不引申成今天的育儿建议。三纲、女德、体罚、宿命一类旧观念照原文讲、点明是旧时的观念,不美化也不辩护;撰人有异说的如实并陈,不裁断。'
  if (g === 'shi') red = '史部取史学与文献视角:讲这一篇怎么写、事情的前因后果、与他书的异同;年代、地名、人物关系以原文为准,拿不准的写「一说」。史公的褒贬是他的,如实转述,不替他加码;不作现代政治影射、权术教程、成功学发挥;传说与史实分清,褚少孙所补处点明。'
  if (g === 'guwen') red += '凡统编版课本收录的篇目,正文依课本;底本异文不在这里讨论。史传文不作现代政治影射,论说文不替古人站队。'
  if (NEIDAN.has(bookId)) red = redOf({ key: 'dao', group: 'dao' }) + RED_OF_BATCH.laozhuang + '隐语只说各书怎么用这个词、指向哪一组象,不写「行功」「下手处」「修炼之法」「火候口诀」这类字眼(机器粗筛会剔)。'
  if (g === 'dao' && !NEIDAN.has(bookId)) red += '道经、善书只讲书里说了什么、怎么说,不劝人修持,不下福报、果报、成仙断语。'
  return red || '取思想史视角,如实讲书里的说法,不作现代借用。各家不一处并陈不裁断。'
}
/** 我方文字里不许出现的「指着产品 / 材料说话」的词。 */
export const META_RE = /书桌|本\s*App|App|材料|导读说|导读里|导读中|in\.json|out\.json|原文段号/
const curly = (t) => (typeof t === 'string' ? t.replace(/\u201c/g, '\u300c').replace(/\u201d/g, '\u300d').replace(/\u2018/g, '\u300e').replace(/\u2019/g, '\u300f') : t)
const isStr = (s) => typeof s === 'string' && s.length > 0
const ID_RE = /^[a-z][a-z0-9-]*$/

// ───────────────────────── 书与规格 ─────────────────────────
let manifestCache = null
export function manifestEntry(id) {
  if (!manifestCache) { try { manifestCache = readJson(path.join(ROOT, 'public/desk/v1/manifest.json')) } catch { manifestCache = { books: [] } } }
  return manifestCache.books.find((b) => b.id === id) || null
}
export const chapterChars = (c) => (c.segs || []).reduce((a, s) => a + len(s.o || ''), 0)

/** 规格里与这一类有关的条文(按标题切 docs/desk-reading-spec.md)。 */
export function specFor(cls, md = fs.readFileSync(path.join(ROOT, 'docs/desk-reading-spec.md'), 'utf8')) {
  const lines = md.split('\n')
  const grab = (startRe, stopRe) => {
    const i = lines.findIndex((l) => startRe.test(l))
    if (i < 0) return ''
    let j = i + 1
    while (j < lines.length && !stopRe.test(lines[j])) j++
    return lines.slice(i, j).join('\n').trim()
  }
  const device = (letter) => grab(new RegExp(`^\\*\\*${letter} `), /^\*\*[A-Z] |^## /)
  const card = { B: ['### 3.3'], C: ['### 3.4', '### 3.5'], E: ['### 3.2'], D: ['### 8.1', '### 3.6', '### 8.2'], A: ['### 8.1', '### 8.3'], F: ['### 8.1', '### 8.4'],
    G: ['### 8.1', '### 8.5'], I: ['### 8.1', '### 8.6'], H: ['### 8.1', '### 8.7'] }[cls]
  const devs = { B: ['B', 'C', 'E', 'F', 'G', 'H'], C: ['B', 'C', 'E', 'G', 'H', 'I'], E: ['A', 'B', 'C', 'D', 'E', 'G', 'H'], D: ['A', 'B', 'C', 'E', 'F', 'G', 'H'],
    A: ['A', 'B', 'C', 'D', 'E', 'G', 'H'], F: ['B', 'C', 'E', 'G', 'H'], G: ['B', 'C', 'E', 'G', 'H'], I: ['B', 'C', 'E', 'G', 'H', 'I'], H: ['A', 'B', 'C', 'G', 'H'] }[cls]
  return {
    rules: grab(/^## 0 /, /^## 1 /),
    limits: lines.filter((l) => /^- 字数:/.test(l)).join('\n'),
    devices: devs.map(device).filter(Boolean),
    cards: card.map((h) => grab(new RegExp('^' + h.replace(/\./g, '\\.') + ' '), /^### |^## /)).filter(Boolean),
  }
}

/**
 * 裁样板:数组留前 n 条;映射(键是章号、段号、卡键、汇读键……的那种对象)留前 n 个键;别的对象(一张卡、一个节点)字段不动。递归;字符串不动。
 * 读法包里哪些是映射:顶层的 MAP_KEYS,以及 marks 的两层(章 → 段)、skeleton 的一层(章)。
 */
const MAP_KEYS = new Set(['marks', 'cards', 'sets', 'speakers', 'skeleton', 'layers', 'dissect', 'stanzas'])
export function trimDeep(x, n = 3, mapDepth = 0) {
  if (Array.isArray(x)) return x.slice(0, n).map((y) => trimDeep(y, n))
  if (x && typeof x === 'object') {
    const ents = mapDepth > 0 ? Object.entries(x).slice(0, n) : Object.entries(x)
    return Object.fromEntries(ents.map(([k, v]) => [k, trimDeep(v, n, mapDepth > 1 ? mapDepth - 1 : MAP_KEYS.has(k) ? (k === 'marks' ? 2 : 1) : 0)]))
  }
  return x
}
const SAMPLE_DIR = path.join(ROOT, 'scripts/authored/desk-study')
export function loadSample(id, dir = SAMPLE_DIR) { const f = path.join(dir, `${id}.json`); return fs.existsSync(f) ? readJson(f) : null }

/** 原文里「X曰 / X问」一类引子的统计(给 shape 当提示,机器粗筛)。 */
export function speakerHints(book, top = 40) {
  const cnt = new Map()
  const BREAK = /[\uff0c\u3002\uff1b\uff1a\uff1f\uff01\u3001\u300c\u300d\u300e\u300f\uff08\uff09\s,.;:?!]/
  for (const c of book.chapters || []) for (const s of c.segs || []) {
    const o = s.o || ''
    for (let i = o.indexOf('曰'); i >= 0; i = o.indexOf('曰', i + 1)) {
      let j = i
      while (j > 0 && i - j < 6 && !BREAK.test(o[j - 1])) j--
      let f = o.slice(j, i).replace(/^(故|今|且|昔者|于是|乃|遂)/, '').replace(/(对|问|复|又|乃|因|谓|笑|叹)+$/, '')
      if (len(f) < 1 || len(f) > 5) continue
      cnt.set(f, (cnt.get(f) || 0) + 1)
    }
  }
  return [...cnt.entries()].filter(([f, n]) => n >= 2 && !/^[一二三四五六七八九十]+$/.test(f)).sort((a, b) => b[1] - a[1]).slice(0, top).map(([form, n]) => ({ form, n }))
}

// ───────────────────────── 闸驱动的剔除 ─────────────────────────
/** 闸报错 `书 · where:msg` → { path:[…], msg }。「」里的装饰跳过;汇读键、节卡键里的「:」(person:wuqi、story:x)算键的一部分。 */
const KEY_PREFIX = /^(person|topic|concept|motif|line|pair|story|zhang|trick|ev|piyu|p|t|c|l)$/
export function parseErr(e) {
  const i = e.indexOf(' · ')
  const s = i >= 0 ? e.slice(i + 3) : e
  const out = []
  let cur = '', j = 0
  while (j < s.length) {
    const c = s[j]
    if (c === '「') { let d = 1; j++; while (j < s.length && d) { if (s[j] === '「') d++; else if (s[j] === '」') d--; j++ } continue }
    if (c === ':' && !(KEY_PREFIX.test(cur) && /[a-z0-9]/.test(s[j + 1] || ''))) break
    if (c === '.') { if (cur) out.push(cur); cur = ''; j++; continue }
    if (c === '[') { if (cur) out.push(cur); cur = ''; const k = s.indexOf(']', j); out.push(Number(s.slice(j + 1, k))); j = k + 1; continue }
    cur += c; j++
  }
  if (cur) out.push(cur)
  return { path: out, msg: s.slice(j + 1) }
}
const DROP = Symbol('drop')
const compact = (x) => {
  if (Array.isArray(x)) { for (let i = x.length - 1; i >= 0; i--) if (x[i] === DROP) x.splice(i, 1); else compact(x[i]) }
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (v === DROP) delete x[k]; else compact(v) }
}
const refField = (msg) => /^(card|layer|set|speaker)「/.exec(msg)?.[1]
const fieldOfMsg = (msg) => /^(gist|note|toc|brief|intro|label|thesis|title) /.exec(msg)?.[1]
/**
 * 按闸的报错就地剔最小的那一块(一条说话人、一个字段、一步、一张卡……);返回 { removed:[{where,msg}], unresolved:[错] }。
 * 只认读法包里有坐标可寻的那些键;顶层错(v、book)不处理。
 */
export function pruneOnce(pack, errors) {
  const removed = [], unresolved = []
  for (const e of errors) {
    const { path: p, msg } = parseErr(e)
    const done = () => removed.push({ where: p.join('.'), msg })
    const [root] = p
    const ref = refField(msg), field = fieldOfMsg(msg)
    if (root === 'cards' && pack.cards?.[p[1]] && pack.cards[p[1]] !== DROP) {
      const c = pack.cards[p[1]]
      if (p[2] === 'body' && typeof p[3] === 'number') { if (Array.isArray(c.body)) c.body[p[3]] = DROP }
      else if (p[2] === 'eg') delete c.eg
      else if (p[2] === 'chengyu' && typeof p[3] === 'number') c.chengyu[p[3]] = DROP
      else if (/^see 里的「/.test(msg)) { const s = /^see 里的「(.+?)」/.exec(msg)[1]; c.see = (c.see || []).filter((x) => x !== s) }
      else if (/^see 指向自己/.test(msg)) c.see = (c.see || []).filter((x) => x !== p[1])
      else if (ref) delete c[ref]
      else if (field && field !== 'title') delete c[field]
      else pack.cards[p[1]] = DROP
      done(); continue
    }
    if (root === 'layers' && pack.layers?.[p[1]]) {
      const l = pack.layers[p[1]]
      if (ref) delete l[ref]; else if (field) delete l[field]; else pack.layers[p[1]] = DROP
      done(); continue
    }
    if (root === 'speakers' && pack.speakers?.[p[1]]) { if (ref) delete pack.speakers[p[1]][ref]; else pack.speakers[p[1]] = DROP; done(); continue }
    if (root === 'outline' && pack.outline) {
      let o = pack.outline, q = p.slice(1), holder = pack, hk = 'outline'
      if (Array.isArray(o) && typeof q[0] === 'number') { holder = o; hk = q[0]; o = o[q[0]]; q = q.slice(1) }
      if (!o || o === DROP) { done(); continue }
      // 沿 nodes[i].children[j]… 走到节点
      let node = null, parent = null, idx = -1
      let list = null
      for (let t = 0; t < q.length; t++) {
        if ((q[t] === 'nodes' || q[t] === 'children') && typeof q[t + 1] === 'number') {
          list = q[t] === 'nodes' ? o.nodes : node?.children
          parent = list; idx = q[t + 1]; node = list?.[idx]; t++
        } else break
      }
      if (!node) { if (field === 'note' || field === 'title') delete o.note; else holder[hk] = DROP; done(); continue }
      if (node === DROP) { done(); continue }
      const tail = q.filter((x) => typeof x === 'string' && !['nodes', 'children'].includes(x))
      if (tail.includes('at')) delete node.at
      else if (tail.includes('gloss')) delete node.gloss
      else if (ref) delete node[ref]
      else if (field === 'note') delete node.note
      else parent[idx] = DROP
      done(); continue
    }
    if (root === 'marks') {
      const m = pack.marks?.[p[1]]?.[p[2]]
      if (!m || m === DROP) { done(); continue }
      if (p[3] === 'says' && typeof p[4] === 'number') { if (/^n=/.test(msg)) delete m.says[p[4]].n; else m.says[p[4]] = DROP }
      else if (ref) delete m[ref]
      else if (field) delete m[field]
      else pack.marks[p[1]][p[2]] = DROP
      done(); continue
    }
    if (root === 'skeleton') {
      const sk = pack.skeleton?.[p[1]]
      if (!sk || sk === DROP) { done(); continue }
      if (p[2] !== 'steps' || typeof p[3] !== 'number') { pack.skeleton[p[1]] = DROP; done(); continue }
      const st = sk.steps[p[3]]
      if (!st || st === DROP) { done(); continue }
      if (p[4] === 'lists' && typeof p[5] === 'number') {
        const ls = st.lists?.[p[5]]
        if (ls && ls !== DROP) { if (p[6] === 'items' && typeof p[7] === 'number') ls.items[p[7]] = DROP; else st.lists[p[5]] = DROP }
      } else if (field === 'gist') delete st.gist
      else sk.steps[p[3]] = DROP
      done(); continue
    }
    if (['recite', 'indexes', 'xrefs', 'quiz', 'paths'].includes(root) && Array.isArray(pack[root]) && typeof p[1] === 'number') {
      const el = pack[root][p[1]]
      if (el && el !== DROP && p[2] === 'items' && typeof p[3] === 'number' && Array.isArray(el.items)) el.items[p[3]] = DROP
      else pack[root][p[1]] = DROP
      done(); continue
    }
    if (root === 'sets' && pack.sets?.[p[1]]) {
      const s = pack.sets[p[1]]
      if (p[2] === 'items' && typeof p[3] === 'number') s.items[p[3]] = DROP; else pack.sets[p[1]] = DROP
      done(); continue
    }
    if (root === 'parallel') { delete pack.parallel; done(); continue }
    unresolved.push(e)
  }
  compact(pack)
  // 剔完留空的:列举、步、段标记
  for (const sk of Object.values(pack.skeleton || {})) for (const st of sk.steps || []) if (st.lists) { st.lists = st.lists.filter((l) => l.items?.length); if (!st.lists.length) delete st.lists }
  for (const [ch, segs] of Object.entries(pack.marks || {})) {
    for (const [s, m] of Object.entries(segs)) { if (m.says && !m.says.length) delete m.says; if (!Object.keys(m).length) delete segs[s] }
    if (!Object.keys(segs).length) delete pack.marks[ch]
  }
  for (const [k, s] of Object.entries(pack.skeleton || {})) if (!s.steps?.length) delete pack.skeleton[k]
  return { removed, unresolved }
}
/** 过闸 → 剔 → 再过,至多 passes 遍。返回 { pack, removed, errors(剩下的) }。 */
export function pruneUntilClean(pack, book, { passes = 6, opts = {} } = {}) {
  const removed = []
  let errors = []
  for (let i = 0; i < passes; i++) {
    errors = checkStudy(pack, book, opts).errors
    if (!errors.length) break
    const r = pruneOnce(pack, errors)
    removed.push(...r.removed)
    if (!r.removed.length) break
  }
  return { pack, removed, errors }
}

/** 扫我方文字里指着产品 / 材料说话的词,返回命中的那个词或 null。 */
const metaHit = (x) => { const m = META_RE.exec(JSON.stringify(x ?? '')); return m ? m[0] : null }

// ───────────────────────── shape:装配与核 ─────────────────────────
/** 机算件的概要(给 shape 看:这些不用它写,结构图机器出了就不要再写)。 */
export function machineSummary(id, book) {
  const cls = CLASS_OF[id]
  const { notes, ...x } = machineExtras(id, book, { cls, spread: spreadPick })
  const outlines = x.outline ? [x.outline].flat().map((o) => ({ kind: o.kind, title: o.title })) : []
  return {
    outline: outlines,
    indexes: (x.indexes || []).map((ix) => ({ key: ix.key, title: ix.title, n: ix.items.length })),
    recite: (x.recite || []).map((r) => ({ title: r.title, n: (r.items || []).length })),
    paths: (x.paths || []).map((p) => ({ key: p.key, title: p.title })),
    layers: Object.entries(x.layers || {}).map(([k, l]) => ({ key: k, name: l.name })),
    ...(x.prosody ? { prosody: `${Object.keys(x.prosody.chapters).length} 章标了韵脚${Object.values(x.prosody.chapters).some((c) => c.tones) ? '与平仄' : ''}` } : {}),
    ...(x.xrefs ? { xrefs: x.xrefs.length } : {}),
    ...(cls === 'F' ? { poems: poemsOf(id, book).length } : {}),
    notes,
  }
}

export function buildShapeInput(id, { getBook = defaultGetBook, daodu = null, sample = null, spec = null } = {}) {
  const cls = CLASS_OF[id]
  if (!cls) throw new Error(`《${id}》不在这条跑法的范围里(见 study-codex.mjs 的 CLASSES)`)
  const book = getBook(id)
  if (!book) throw new Error(`清单里没有 ${id} 的内容包(public/desk/v1/manifest.json)`)
  const me = manifestEntry(id) || {}
  const src = siteSources(id)
  const doc = daodu !== null ? daodu : src.map(([c, s]) => loadDaoduDoc(c, s)).filter(Boolean).flatMap(docParas)
  const samples = sample || SAMPLE_OF[cls].map((sid) => ({ id: sid, pack: loadSample(sid) })).filter((x) => x.pack)
  return {
    book: { id, title: titleOf(id), cls, className: CLASS_NAME[cls], era: me.era || '', attribution: me.attribution || '', brief: me.brief || '', howto: me.howto || '', unit: me.unit || '章' },
    chapters: (book.chapters || []).map((c) => ({ ch: c.no, title: c.title || '', segs: (c.segs || []).length, chars: chapterChars(c) })),
    daodu: doc,
    hints: { speakers: ['B', 'C', 'D'].includes(cls) ? speakerHints(book) : [] },
    machine: machineSummary(id, book),
    spec: spec || specFor(cls),
    features: FEATURES[cls].filter((f) => !(FORCE_OFF[id] || []).includes(f)),
    keys: keysFor(cls).map(({ key, stage, what, fmt }) => ({ key, stage, what, ...(fmt ? { fmt } : {}) })),
    sample: { note: '只学形状,不学内容;它有的件这本书未必用得上,不要照搬它的键与说法', books: samples.map((s) => ({ id: s.id, pack: trimDeep(s.pack, 3) })) },
    limits: { answer: 120, special: 60, how: 60, brief: LIMITS.brief, body: LIMITS.body, note: LIMITS.note, layerNote: LIMITS.layerNote, toc: LIMITS.toc, label: LIMITS.label },
  }
}
const allText = (book) => (book.chapters || []).flatMap((c) => (c.segs || []).map((s) => s.o || '')).join('\n')
/**
 * shape 的输出核。先按格式清一遍(只留认得的字段、id 形态、字数、指着产品说话的词),再把进包的几样(layers / cards / outline / paths / speakers)
 * 拼成临时包过闸、按报错剔。返回 { shape, dropped:[…] }。
 */
export function sanitizeShape(raw, id, book) {
  const cls = CLASS_OF[id]
  const dropped = []
  const drop = (where, why) => dropped.push({ where, why })
  const r = raw && typeof raw === 'object' ? raw : {}
  const chs = new Set((book.chapters || []).map((c) => c.no))
  const text = allText(book)
  const out = { book: id, cls }
  // 四问与读法卡(只进 shape.json 给人看)
  out.answers = {}
  for (const k of ['ceng', 'gujia', 'lianjie', 'xuehui']) {
    const v = curly(r.answers?.[k])
    if (isStr(v) && len(v) <= 160) out.answers[k] = v; else drop(`answers.${k}`, v ? '超 160 字' : '缺')
  }
  out.special = isStr(r.special) ? curly(r.special) : ''
  out.devices = Array.isArray(r.devices) ? r.devices.filter(isStr).slice(0, 12) : []
  // plan
  out.plan = {}
  for (const f of FEATURES[cls]) {
    const p = r.plan?.[f]
    if ((FORCE_OFF[id] || []).includes(f)) { out.plan[f] = { use: false, how: '' }; continue }
    const use = typeof p?.use === 'boolean' ? p.use : DEFAULT_ON[cls].includes(f)
    if (typeof p?.use !== 'boolean') drop(`plan.${f}`, `没写 use,按默认 ${use}`)
    out.plan[f] = { use, how: isStr(p?.how) ? curly(p.how).slice(0, 120) : '' }
  }
  if (ASSEMBLE_DEFAULT[cls]) out.assemble = { ...ASSEMBLE_DEFAULT[cls] }
  for (const k of Object.keys(r.plan || {})) if (!FEATURES[cls].includes(k)) drop(`plan.${k}`, '不是这一类的特性(剔)')
  // 卡
  const CARD_FIELDS = ['name', 'short', 'kicker', 'brief', 'body', 'see', 'layer']
  const cards = {}
  for (const [k, c] of Object.entries(r.cards || {})) {
    if (!ID_RE.test(k)) { drop(`cards.${k}`, '卡键须是小写字母、数字、连字符'); continue }
    if (!c || typeof c !== 'object') { drop(`cards.${k}`, '不是对象'); continue }
    const extra = Object.keys(c).filter((f) => !CARD_FIELDS.includes(f))
    if (extra.length) drop(`cards.${k}`, `去掉不收的字段 ${extra.join(' / ')}`)
    const cc = {}
    for (const f of CARD_FIELDS) if (c[f] != null) cc[f] = Array.isArray(c[f]) ? c[f].map(curly) : curly(c[f])
    const hit = metaHit(cc)
    if (hit) { drop(`cards.${k}`, `有指着产品 / 材料说话的词「${hit}」`); continue }
    cards[k] = cc
  }
  // 说话人名单(进包的只有 name / short / card;aliases 留在 shape.json 给汇读用)
  const speakers = {}
  for (const [k, s] of Object.entries(r.speakers || {})) {
    if (!ID_RE.test(k) || !isStr(s?.name) || len(s.name) > 10) { drop(`speakers.${k}`, 'id 或 name 不合'); continue }
    const aliases = (Array.isArray(s.aliases) ? s.aliases : []).filter((a) => isStr(a) && len(a) <= 8 && a !== s.name)
    const found = [s.name, ...aliases].some((n) => text.includes(n))
    if (!found) { drop(`speakers.${k}`, `名字与别称在原文里一处也没有`); continue }
    // kind:book 引书(诗、书……)· role 设辞 / 泛称(「执无鬼者」「或曰」「问者」,不是一个人);都不成按人汇读、不进「这是谁说的」
    speakers[k] = { name: s.name, ...(isStr(s.short) ? { short: s.short } : {}), aliases, ...(SPEAKER_KINDS.includes(s.kind) ? { kind: s.kind } : {}), ...(isStr(s.card) ? { card: s.card } : {}) }
  }
  // 题(B)、概念(C、E)
  out.topics = []
  for (const t of Array.isArray(r.topics) ? r.topics : []) {
    if (!ID_RE.test(t?.key || '') || !isStr(t.name) || len(t.name) > 12) { drop(`topics.${t?.key}`, 'key 或 name 不合'); continue }
    if (out.topics.some((x) => x.key === t.key)) { drop(`topics.${t.key}`, 'key 重复'); continue }
    out.topics.push({ key: t.key, name: t.name, hint: isStr(t.hint) ? curly(t.hint).slice(0, 80) : '', ...(isStr(t.card) ? { card: t.card } : {}) })
  }
  // 母题(D)
  out.motifs = []
  if (cls === 'D') for (const t of Array.isArray(r.motifs) ? r.motifs : []) {
    if (!ID_RE.test(t?.id || '') || !isStr(t.name) || len(t.name) > 12) { drop(`motifs.${t?.id}`, 'id 或 name 不合'); continue }
    if (out.motifs.some((x) => x.id === t.id)) { drop(`motifs.${t.id}`, 'id 重复'); continue }
    out.motifs.push({ id: t.id, name: curly(t.name), hint: isStr(t.hint) ? curly(t.hint).slice(0, 80) : '' })
  }
  out.concepts = []
  for (const c of Array.isArray(r.concepts) ? r.concepts : []) {
    if (!ID_RE.test(c?.id || '') || !isStr(c.name) || len(c.name) > 12) { drop(`concepts.${c?.id}`, 'id 或 name 不合'); continue }
    if (out.concepts.some((x) => x.id === c.id)) { drop(`concepts.${c.id}`, 'id 重复'); continue }
    const terms = [...new Set([c.name, ...(Array.isArray(c.terms) ? c.terms : [])].filter((t) => isStr(t) && len(t) <= 8))].filter((t) => text.includes(t))
    if (!terms.length) { drop(`concepts.${c.id}`, '概念词在原文里一处也没有'); continue }
    out.concepts.push({ id: c.id, name: c.name, terms, ...(isStr(c.card) ? { card: c.card } : {}) })
  }
  // 筛读路径(只收按章的)
  const paths = []
  for (const p of Array.isArray(r.paths) ? r.paths : []) {
    if (!ID_RE.test(p?.key || '') || !isStr(p.title)) { drop(`paths.${p?.key}`, 'key 或 title 不合'); continue }
    const items = (Array.isArray(p.items) ? p.items : []).filter((it) => Number.isInteger(it?.ch) && chs.has(it.ch)).map((it) => ({ ch: it.ch }))
    if (!items.length) { drop(`paths.${p.key}`, '没有一个章号成立'); continue }
    paths.push({ key: p.key, title: curly(p.title), ...(isStr(p.note) ? { note: curly(p.note) } : {}), items })
  }
  // 进包的几样拼临时包过闸
  const tmp = { book: id, v: 1 }
  if (r.layers && typeof r.layers === 'object' && !Array.isArray(r.layers) && Object.keys(r.layers).length) tmp.layers = JSON.parse(JSON.stringify(r.layers))
  if (Object.keys(cards).length) tmp.cards = cards
  const machineOutline = !!machineExtras(id, book, { cls, spread: spreadPick }).outline
  if (r.outline && typeof r.outline === 'object' && machineOutline && (!Array.isArray(r.outline) || r.outline.length)) drop('outline', '这本书的结构图由机器出(见 in.json 的 machine),剔')
  else if (r.outline && typeof r.outline === 'object') {
    const o = JSON.parse(JSON.stringify(r.outline))
    const one = (x) => { if (x && typeof x === 'object') for (const f of Object.keys(x)) if (!['kind', 'title', 'note', 'nodes', 'rows', 'cols', 'cells'].includes(f)) { delete x[f]; drop('outline', `去掉不认的键 ${f}`) } }
    ;(Array.isArray(o) ? o : [o]).forEach(one)
    const kinds = (Array.isArray(o) ? o : [o]).map((x) => x?.kind)
    if (kinds.some((k) => k === 'matrix' || k === 'grid')) drop('outline', 'matrix / grid 这条跑法不收(剔)')
    else if (kinds.every((k) => OUTLINE_KINDS.includes(k))) tmp.outline = o
    else drop('outline', `kind 不认(${kinds.join(' / ')})`)
  }
  if (paths.length) tmp.paths = paths
  if (Object.keys(speakers).length) tmp.speakers = Object.fromEntries(Object.entries(speakers).map(([k, s]) => [k, { name: s.name, ...(s.short ? { short: s.short } : {}), ...(s.card ? { card: s.card } : {}) }]))
  for (const [k, l] of Object.entries(tmp.layers || {})) { if (l.style != null && !LAYER_STYLES.includes(l.style)) { delete l.style; drop(`layers.${k}`, 'style 不认,去掉') } const h = metaHit(l); if (h) { delete tmp.layers[k]; drop(`layers.${k}`, `有「${h}」`) } }
  if (tmp.outline && metaHit(tmp.outline)) { drop('outline', `有「${metaHit(tmp.outline)}」`); delete tmp.outline }
  const { removed, errors } = pruneUntilClean(tmp, book)
  for (const x of removed) drop(x.where, `闸:${x.msg}`)
  if (errors.length) for (const e of errors) drop('(剩下的闸错)', e)
  // 说话人 / 题 / 概念上挂的卡,剔过以后指不到的去掉
  const hasCard = (k) => !!tmp.cards?.[k]
  for (const s of Object.values(speakers)) if (s.card && !hasCard(s.card)) delete s.card
  for (const s of Object.keys(speakers)) if (tmp.speakers && !tmp.speakers[s]) delete speakers[s]
  for (const t of out.topics) if (t.card && !hasCard(t.card)) delete t.card
  for (const c of out.concepts) if (c.card && !hasCard(c.card)) delete c.card
  out.speakers = speakers
  out.pack = { ...(tmp.layers ? { layers: tmp.layers } : {}), ...(tmp.cards ? { cards: tmp.cards } : {}), ...(tmp.outline ? { outline: tmp.outline } : {}), ...(tmp.paths ? { paths: tmp.paths } : {}) }
  out.unresolved = errors
  return { shape: out, dropped }
}

// ───────────────────────── data:切单元、装配、核 ─────────────────────────
export const UNIT_CHARS = 3500
/** 按章成单元:小章合包到 ≤ max 字;长章按段切成大致等长的几份(一段不拆,一段超 max 的单成一个单元)。单元 = { no, slices:[{ch, from, to, part?:[i,n]}], chars }。 */
export function planUnits(book, { max = UNIT_CHARS, canCut = () => true } = {}) {
  const units = []
  let cur = null
  const flush = () => { if (cur && cur.slices.length) units.push(cur); cur = null }
  for (const c of book.chapters || []) {
    const n = (c.segs || []).length
    if (!n) continue
    const chars = chapterChars(c)
    if (chars <= max) {
      if (cur && cur.chars + chars > max) flush()
      cur ??= { slices: [], chars: 0 }
      cur.slices.push({ ch: c.no, from: 0, to: n - 1 }); cur.chars += chars
      continue
    }
    flush()
    // 切成大致等长的几份:份数 = ⌈字数 / max⌉,每份到均长即收口(仍不超 max)
    const parts = []
    const target = chars / Math.ceil(chars / max)
    let p = { from: 0, to: -1, chars: 0 }
    c.segs.forEach((s, i) => {
      const l = len(s.o || '')
      if (p.to >= p.from && (p.chars + l > max || p.chars >= target) && canCut(c.no, i)) { parts.push(p); p = { from: i, to: i - 1, chars: 0 } }
      p.to = i; p.chars += l
    })
    parts.push(p)
    parts.forEach((q, i) => units.push({ slices: [{ ch: c.no, from: q.from, to: q.to, ...(parts.length > 1 ? { part: [i + 1, parts.length] } : {}) }], chars: q.chars }))
  }
  flush()
  return units.map((u, i) => ({ no: i + 1, ...u }))
}
export const unitNo = (n) => String(n).padStart(2, '0')
/** 这本书切单元的规矩:诗词曲只在一首的开头切(一首不拆进两个单元)。 */
export function unitOpts(id, book) {
  if (CLASS_OF[id] !== 'F') return {}
  const starts = new Set(poemsOf(id, book).map((p) => `${p.ch}|${p.from}`))
  return { canCut: (ch, i) => starts.has(`${ch}|${i}`) }
}

/** 逐章各键的格式与样例(从样板包里现取;取不到的给手写的一条)。 */
export function formatSamples(cls, load = loadSample) {
  const out = {}
  const lunyu = load('lunyu'), mengzi = load('mengzi'), sunzi = load('sunzi'), guiguzi = load('guiguzi'), xiaojing = load('xiaojing'), ddj = load('daodejing')
  if (lunyu?.marks?.['1']) out.says = { '9': lunyu.marks['1']['9'], '14': lunyu.marks['1']['14'] }
  const gistOf = (p) => { for (const segs of Object.values(p?.marks || {})) for (const [s, m] of Object.entries(segs)) if (m.gist) return { [s]: { gist: m.gist } }; return null }
  out.gist = gistOf(cls === 'C' ? sunzi : cls === 'B' ? mengzi : xiaojing) || { '0': { gist: '一句话说这一段讲什么' } }
  if (sunzi?.skeleton?.['1']) out.skeleton = trimDeep(sunzi.skeleton['1'], 4)
  const kStep = Object.values(guiguzi?.skeleton || {}).find((s) => (s.steps || []).some((st) => st.k))
  if (kStep) out.skeletonWithK = { note: '一段太长、一步从段中间起时写 k(只学写法)', steps: kStep.steps.slice(0, 3).map(({ lists: _l, ...st }) => st) }
  out.topics = [{ key: 'wenxiao', seg: 4, k: '孟懿子问孝', note: '孟懿子问' }, { key: 'wenxiao', seg: 6, k: '子游问孝', note: '子游问' }]
  // 故事:取庄子那本已成的两则(卡与起止合成一条,只学写法)
  const zz = load('zhuangzi')
  if (zz?.marks?.['1'] && zz.cards) {
    // 从庄子第一篇的起止标记与故事卡合成两条(只学写法)
    const open = [], close = {}
    for (const [seg, m] of Object.entries(zz.marks['1'])) {
      for (const k of [m.open ?? []].flat()) open.push({ key: k, from: Number(seg) })
      for (const k of [m.close ?? []].flat()) close[k] = Number(seg)
    }
    out.stories = open.slice(0, 2).map(({ key, from }) => {
      const c = zz.cards[key] || {}
      return { key: key.replace(/^story:/, ''), name: c.name, ...(c.short ? { short: c.short } : {}), from, to: close[key] ?? from, brief: c.brief,
        ...(c.chengyu ? { chengyu: c.chengyu.slice(0, 2).map(({ text, from: f, later }) => ({ text, from: f, ...(later ? { later: true } : {}) })) } : {}) }
    }).filter((x) => x.name && x.brief)
    if (!out.stories.length) delete out.stories
  }
  const rc = (ddj || lunyu)?.recite?.find((r) => r.title === '名句')
  if (rc) out.recite = rc.items.slice(0, 2).map(({ seg, k }) => ({ seg, k }))
  out.note = '样例取自别的书,只学写法,不学内容'
  return out
}

/** 装配一个单元的 in.json。shape 没有时按这一类的默认计划装(prep-only 用)。 */
export function buildUnitInput(id, unit, { getBook = defaultGetBook, shape = null, samples = null } = {}) {
  const cls = CLASS_OF[id]
  const book = getBook(id)
  const plan = shape?.plan || Object.fromEntries(FEATURES[cls].map((f) => [f, { use: DEFAULT_ON[cls].includes(f), how: '' }]))
  const on = FEATURES[cls].filter((f) => DATA_FEATURES.includes(f) && featureOn(id, f, plan))
  const inUnit = (ch, seg) => unit.slices.some((sl) => sl.ch === ch && seg >= sl.from && seg <= sl.to)
  const chapters = unit.slices.map((sl) => {
    const c = book.chapters.find((x) => x.no === sl.ch)
    const whole = sl.from === 0 && sl.to === c.segs.length - 1
    return {
      ch: sl.ch, title: c.title || '', from: sl.from, to: sl.to, total: c.segs.length,
      ...(sl.part ? { part: `${sl.part[0]}/${sl.part[1]}` } : {}), whole,
      segs: c.segs.slice(sl.from, sl.to + 1).map((s, i) => ({ seg: sl.from + i, o: s.o || '', ...(s.t ? { t: s.t } : {}) })),
    }
  })
  const fs_ = samples || formatSamples(cls)
  const keys = keysFor(cls).filter((k) => k.stage === 'data' && on.includes(k.feature))
  return {
    book: { id, title: titleOf(id), cls, className: CLASS_NAME[cls] },
    unit: unit.no,
    chapters,
    shape: {
      ...(shape?.answers ? { answers: shape.answers } : {}),
      features: on,
      plan: Object.fromEntries(on.map((f) => [f, plan[f]?.how || ''])),
      ...(on.includes('says') ? { speakers: Object.entries(shape?.speakers || {}).map(([sid, s]) => ({ id: sid, name: s.name, aliases: s.aliases || [] })) } : {}),
      ...(on.includes('topics') ? { topics: (shape?.topics || []).map(({ key, name, hint }) => ({ key, name, hint })) } : {}),
      ...(on.includes('stories') ? { motifs: (shape?.motifs || []).map(({ id: mid, name, hint }) => ({ id: mid, name, hint })) } : {}),
      ...(cls === 'F' ? { poems: poemsOf(id, book).filter((p) => inUnit(p.ch, p.from)).map(({ ch, from, to, title }) => ({ ch, from, to, title })) } : {}),
    },
    format: { keys: keys.map(({ key, what, fmt }) => ({ key, what, fmt })), samples: Object.fromEntries(Object.entries(fs_).filter(([k]) => k === 'note' || on.includes(k) || (k === 'skeletonWithK' && on.includes('skeleton')) || (k === 'says' && on.includes('says')))) },
    limits: { gist: LIMITS.gist, gistMinSeg: GIST_MIN_SEG, thesis: LIMITS.thesis, stepTitle: LIMITS.label, note: LIMITS.note, brief: LIMITS.brief, reciteMin: 8, reciteMax: 60, recitePerChapter: cls === 'F' || cls === 'I' ? 6 : 3 },
  }
}
/** 这本书 data 步要不要起 Codex(命理只跑 shape,逐章的件全是机算)。 */
export const hasDataStage = (id, plan = null) => FEATURES[CLASS_OF[id]].some((f) => DATA_FEATURES.includes(f) && featureOn(id, f, plan))

// 原文不到这么多字的段不写段旨(段旨等于把原文译一遍;第一轮人审的通则)
export const GIST_MIN_SEG = 21
// 故事梗概的下限(短于此等于没说)
export const STORY_BRIEF_MIN = 10
// 段旨不许的套话头(「本段」「书里」「经文」「指出」「述」「言」……):直接说内容。
// 与全局闸 check-desk-study 的 GIST_HEAD_BANNED 是同一条(2026-12-07 全部读法包清完后并入全局闸);这里起草时先剔,免得整包过不了闸
export const GIST_BAD_HEAD = GIST_HEAD_BANNED

/**
 * 一个单元的输出核。逐章逐键清(章段在本单元、k 是原文精确子串、who 在名单里、字数、指着产品说话的词),
 * 再拼临时包过闸剔余下的错。长章的分段单元:skeleton 只留 steps(thesis 留作 thesisHint,整章论点 book 步写)。
 * 返回 { chapters:{ch:{marks?,skeleton?,topics?,recite?,parallel?,thesisHint?}}, newSpeakers, dropped:[…] } 或 { fail }。
 */
export function sanitizeUnit(raw, id, unit, { book, shape = null }) {
  const cls = CLASS_OF[id]
  const dropped = []
  const drop = (where, why) => dropped.push({ where, why })
  if (!raw || typeof raw !== 'object' || !raw.chapters || typeof raw.chapters !== 'object') return { fail: '没有 chapters 对象' }
  for (const k of Object.keys(raw)) if (k !== 'chapters' && k !== 'newSpeakers') drop(k, '顶层只认 chapters 与 newSpeakers(stories 等写在各章之下),这一键整个不收')
  const on = new Set(FEATURES[cls].filter((f) => featureOn(id, f, shape?.plan)))
  const heads = cls === 'F' ? new Set(poemsOf(id, book).map((p) => `${p.ch}|${p.from}`)) : null
  const motifIds = new Set((shape?.motifs || []).map((m) => m.id))
  const roster = { ...(shape?.speakers || {}) }
  const newSpeakers = {}
  for (const [k, s] of Object.entries(raw.newSpeakers || {})) {
    if (roster[k]) continue
    if (!ID_RE.test(k) || !isStr(s?.name) || len(s.name) > 10) { drop(`newSpeakers.${k}`, 'id 或 name 不合'); continue }
    newSpeakers[k] = { name: s.name, ...(SPEAKER_KINDS.includes(s?.kind) ? { kind: s.kind } : {}) }
  }
  const who = (w) => !!(roster[w] || newSpeakers[w])
  const topicKeys = new Set((shape?.topics || []).map((t) => t.key))
  const slices = new Map(unit.slices.map((s) => [s.ch, s]))
  const out = {}
  for (const [chKey, c] of Object.entries(raw.chapters)) {
    const ch = Number(chKey)
    const sl = slices.get(ch)
    if (!sl) { drop(`chapters.${chKey}`, '不是本单元的章'); continue }
    const segs = book.chapters.find((x) => x.no === ch).segs.map((s) => s.o || '')
    const inRange = (s) => Number.isInteger(s) && s >= sl.from && s <= sl.to
    const r = {}
    // 段标记
    const marks = {}
    for (const [sKey, m] of Object.entries(c?.marks || {})) {
      const seg = Number(sKey)
      if (!inRange(seg)) { drop(`${ch}.marks.${sKey}`, '段不在本单元'); continue }
      const mm = {}
      if (m?.gist != null) {
        const g = curly(m.gist)
        if (!on.has('gist')) drop(`${ch}.marks.${seg}.gist`, '计划里没开 gist')
        else if (!isStr(g) || len(g) > LIMITS.gist) drop(`${ch}.marks.${seg}.gist`, `超 ${LIMITS.gist} 字或空`)
        else if (heads ? !heads.has(`${ch}|${seg}`) : len(segs[seg]) < GIST_MIN_SEG) drop(`${ch}.marks.${seg}.gist`, heads ? '诗旨只写在一首的首段' : `原文不到 ${GIST_MIN_SEG} 字的段不写段旨`)
        else if (GIST_BAD_HEAD.test(g)) drop(`${ch}.marks.${seg}.gist`, `套话头「${GIST_BAD_HEAD.exec(g)[0]}」`)
        else if (metaHit(g)) drop(`${ch}.marks.${seg}.gist`, `有「${metaHit(g)}」`)
        else mm.gist = g
      }
      if (Array.isArray(m?.says) && m.says.length) {
        if (!on.has('says')) drop(`${ch}.marks.${seg}.says`, '计划里没开 says')
        else {
          // n 按位置定:每条引子从上一条引子之后找起(光一个「曰」时,不会指到前面「起进曰」里的那个曰);Codex 给的 n 不用
          const says = []
          const o = segs[seg]
          let cursor = 0
          for (const sy of m.says) {
            if (!isStr(sy?.k) || !o.includes(sy.k)) { drop(`${ch}.marks.${seg}.says`, `k「${sy?.k ?? ''}」不是该段原文子串`); continue }
            if (!who(sy.who)) { drop(`${ch}.marks.${seg}.says`, `who「${sy.who}」不在说话人名单里`); continue }
            const times = o.split(sy.k).length - 1
            const at = o.indexOf(sy.k, cursor)
            if (at < 0) { drop(`${ch}.marks.${seg}.says`, `「${sy.k}」在段里只出现 ${times} 次,前一条之后再没有`); continue }
            const nth = o.slice(0, at).split(sy.k).length
            cursor = at + sy.k.length
            says.push({ k: sy.k, who: sy.who, ...(times > 1 ? { n: nth } : {}) })
          }
          if (says.length) mm.says = says
        }
      }
      if (Object.keys(mm).length) marks[String(seg)] = mm
    }
    if (Object.keys(marks).length) r.marks = marks
    // 骨架
    if (c?.skeleton != null) {
      if (!on.has('skeleton')) drop(`${ch}.skeleton`, '计划里没开 skeleton')
      else if (!Array.isArray(c.skeleton.steps) || !c.skeleton.steps.length) drop(`${ch}.skeleton`, '没有 steps')
      else {
        const steps = []
        for (const st of c.skeleton.steps) {
          if (!isStr(st?.title) || len(st.title) > LIMITS.label) { drop(`${ch}.skeleton.step`, `步名缺或超 ${LIMITS.label} 字`); continue }
          if (!inRange(st.from) || !inRange(st.to) || st.from > st.to) { drop(`${ch}.skeleton.${st.title}`, `段范围 ${st.from}–${st.to} 不在本单元`); continue }
          const s2 = { title: curly(st.title), from: st.from, to: st.to }
          if (st.k != null) { if (isStr(st.k) && segs[st.from].includes(st.k) && len(st.k) >= 2 && len(st.k) <= 12) s2.k = st.k; else { drop(`${ch}.skeleton.${st.title}`, `k「${st.k}」不合,整步弃`); continue } }
          if (st.gist != null) { const g = curly(st.gist); if (isStr(g) && len(g) <= LIMITS.gist && !metaHit(g) && !GIST_BAD_HEAD.test(g)) s2.gist = g; else drop(`${ch}.skeleton.${st.title}.gist`, GIST_BAD_HEAD.test(g || '') ? `套话头「${GIST_BAD_HEAD.exec(g)[0]}」` : '超字数或有指着产品的词') }
          const lists = []
          for (const ls of Array.isArray(st.lists) ? st.lists : []) {
            if (!isStr(ls?.title)) { drop(`${ch}.skeleton.${st.title}.lists`, '列举缺 title'); continue }
            const items = []
            for (const it of Array.isArray(ls.items) ? ls.items : []) {
              const a = it?.at
              const okAt = a && a.ch === ch && inRange(a.seg) && (a.k == null || (isStr(a.k) && segs[a.seg].includes(a.k)))
              if (!isStr(it?.k) || !okAt || !segs[a.seg].includes(it.k)) { drop(`${ch}.skeleton.${st.title}.${ls.title}`, `名目「${it?.k ?? ''}」或落点不合`); continue }
              items.push({ k: it.k, at: { ch, seg: a.seg, ...(a.k != null ? { k: a.k } : {}) } })
            }
            if (items.length) lists.push({ title: curly(ls.title), items })
          }
          if (lists.length) s2.lists = lists
          steps.push(s2)
        }
        const thesis = curly(c.skeleton.thesis)
        if (steps.length) {
          if (sl.part) { r.skeleton = { steps }; if (isStr(thesis)) r.thesisHint = thesis }
          else if (!isStr(thesis) || len(thesis) > LIMITS.thesis || metaHit(thesis)) drop(`${ch}.skeleton.thesis`, `论点缺、超 ${LIMITS.thesis} 字或有指着产品的词,整章骨架弃`)
          else r.skeleton = { thesis, steps }
        }
      }
    }
    // 题
    if (Array.isArray(c?.topics) && c.topics.length) {
      if (!on.has('topics')) drop(`${ch}.topics`, '计划里没开 topics')
      else {
        const ts = []
        for (const t of c.topics) {
          if (!topicKeys.has(t?.key)) { drop(`${ch}.topics`, `题键「${t?.key}」不在 shape 的题目里`); continue }
          if (!inRange(t.seg) || !isStr(t.k) || !segs[t.seg].includes(t.k)) { drop(`${ch}.topics.${t.key}`, `段或 k「${t.k}」不合`); continue }
          const note = curly(t.note)
          ts.push({ key: t.key, seg: t.seg, k: t.k, ...(isStr(note) && len(note) <= LIMITS.note && !metaHit(note) ? { note } : {}) })
        }
        if (ts.length) r.topics = ts
      }
    }
    // 名句候选
    if (Array.isArray(c?.recite) && c.recite.length) {
      if (!on.has('recite')) drop(`${ch}.recite`, '计划里没开 recite')
      else {
        const rs = []
        for (const x of c.recite) {
          if (!inRange(x?.seg) || !isStr(x.k) || !segs[x.seg].includes(x.k) || len(x.k) < 4 || len(x.k) > 80) { drop(`${ch}.recite`, `「${x?.k ?? ''}」不是该段原文子串或长短不合`); continue }
          rs.push({ seg: x.seg, k: x.k })
        }
        const per = cls === 'F' || cls === 'I' ? 6 : 3
        if (rs.length > per) drop(`${ch}.recite`, `多于 ${per} 句,留前 ${per}`)
        if (rs.length) r.recite = rs.slice(0, per)
      }
    }
    if (c?.parallel === true) { if (on.has('parallel') && !sl.part) r.parallel = true; else drop(`${ch}.parallel`, '计划里没开或是分段单元') }
    // 故事(D)
    if (Array.isArray(c?.stories) && c.stories.length) {
      if (!on.has('stories')) drop(`${ch}.stories`, '计划里没开 stories')
      else {
        const st = []
        for (const x of c.stories) {
          const w = `${ch}.stories.${x?.key ?? '?'}`
          if (!ID_RE.test(x?.key || '') || !isStr(x.name) || len(x.name) > 12) { drop(w, 'key 或 name 不合'); continue }
          if (!inRange(x.from) || !inRange(x.to) || x.from > x.to) { drop(w, `段范围 ${x.from}–${x.to} 不在本单元`); continue }
          if (x.k != null && !(isStr(x.k) && len(x.k) >= 2 && len(x.k) <= 12 && segs[x.from].includes(x.k))) { drop(w, `k「${x.k}」不是起段原文子串或长短不合`); continue }
          const brief = curly(x.brief)
          if (!isStr(brief) || len(brief) < STORY_BRIEF_MIN || len(brief) > LIMITS.brief || metaHit(brief)) { drop(w, `梗概缺、不到 ${STORY_BRIEF_MIN} 字、超 ${LIMITS.brief} 字或有指着产品的词`); continue }
          const one = { key: x.key, name: curly(x.name), from: x.from, to: x.to, brief, ...(x.k ? { k: x.k } : {}), ...(isStr(x.short) && len(x.short) <= 6 ? { short: curly(x.short) } : {}) }
          const cy = []
          for (const y of Array.isArray(x.chengyu) ? x.chengyu : []) {
            const text = curly(y?.text), from = y?.from
            if (!isStr(text) || len(text) > 8 || !isStr(from)) { drop(`${w}.chengyu`, '成语缺 text / from'); continue }
            const seg = [...Array(x.to - x.from + 1).keys()].map((d) => x.from + d).find((s0) => segs[s0].includes(from))
            if (seg == null) { drop(`${w}.chengyu`, `出处句「${from}」不在故事的原文里`); continue }
            const later = y.later === true || ![...segs.slice(x.from, x.to + 1)].some((o) => o.includes(text))
            cy.push({ text, from, ...(later ? { later: true } : {}), at: { ch, seg } })
          }
          if (cy.length) one.chengyu = cy
          const ms = (Array.isArray(x.motifs) ? x.motifs : []).filter((m) => motifIds.has(m))
          if (ms.length) one.motifs = ms
          st.push(one)
        }
        // 不交叉:按起点排,与前一则交叉(不是套在里面)的弃
        st.sort((a, b) => a.from - b.from || b.to - a.to)
        const kept = []
        for (const x of st) {
          let cross = kept.find((y) => x.from <= y.to && x.to > y.to && x.from > y.from)
          // 前一则止在下一则起的那一段(下一则从段中间起):前一则收到上一段为止,两则都留
          if (cross && x.from === cross.to && cross.to > cross.from) { cross.to -= 1; drop(`${ch}.stories.${cross.key}`, `与「${x.name}」同段相接,止段提前一段`); cross = null }
          const same = kept.find((y) => y.key === x.key)
          if (cross) drop(`${ch}.stories.${x.key}`, `与「${cross.name}」交叉`); else if (same) drop(`${ch}.stories.${x.key}`, 'key 重复'); else kept.push(x)
        }
        if (kept.length) r.stories = kept
      }
    }
    if (Object.keys(r).length) out[String(ch)] = r
  }
  // 拼临时包过闸(说话人名单 + 本单元的段标记与骨架)
  const sp = Object.fromEntries(Object.entries({ ...roster, ...newSpeakers }).map(([k, s]) => [k, { name: s.name, ...(SPEAKER_KINDS.includes(s.kind) ? { kind: s.kind } : {}) }]))
  const tmp = { book: id, v: 1, ...(Object.keys(sp).length ? { speakers: sp } : {}), marks: {}, skeleton: {} }
  for (const [ch, r] of Object.entries(out)) {
    if (r.marks) tmp.marks[ch] = r.marks
    if (r.skeleton) tmp.skeleton[ch] = { thesis: r.skeleton.thesis ?? '(分段)', steps: r.skeleton.steps }
  }
  const { removed, errors } = pruneUntilClean(tmp, book)
  for (const x of removed) drop(x.where, `闸:${x.msg}`)
  for (const [ch, r] of Object.entries(out)) {
    if (r.marks) { if (tmp.marks[ch]) r.marks = tmp.marks[ch]; else delete r.marks }
    if (r.skeleton) { if (tmp.skeleton[ch]) r.skeleton = r.skeleton.thesis ? tmp.skeleton[ch] : { steps: tmp.skeleton[ch].steps }; else delete r.skeleton }
    if (!Object.keys(r).length) delete out[ch]
  }
  if (errors.length) return { fail: `剔了仍不过闸:${errors[0]}` }
  return { chapters: out, newSpeakers, dropped }
}

// ───────────────────────── 机算(book 步出候选、apply 拼包都用这一份) ─────────────────────────
const isHan = (c) => /[㐀-鿿豈-﫿\u{20000}-\u{2fa1f}]/u.test(c)
/** 段原文 → 汉字表 [{c, off, l}](off 为 UTF-16 下标)。 */
export function hanMap(o) { const out = []; let off = 0; for (const c of o) { if (isHan(c)) out.push({ c, off, l: c.length }); off += c.length } return out }
/**
 * 书内重出句候选:不同段之间(多章的书只取不同章)连续 ≥ min 个汉字相同;一个片段出现超过 6 处的(套语)不收。
 * 返回 [{id, a:{ch,seg,k}, b:{ch,seg,k}, n}](k 是两段各自原文的精确子串,含中间标点),按长度降序,至多 cap 条,同一对段只留最长一条。
 */
export function echoCandidates(book, { min = 8, cap = 60 } = {}) {
  const S = []
  for (const c of book.chapters || []) (c.segs || []).forEach((s, i) => S.push({ ch: c.no, seg: i, o: s.o || '', h: hanMap(s.o || '') }))
  const multi = (book.chapters || []).length > 1
  const grams = new Map()
  S.forEach((s, si) => { for (let p = 0; p + min <= s.h.length; p++) { const g = s.h.slice(p, p + min).map((x) => x.c).join(''); let a = grams.get(g); if (!a) grams.set(g, (a = [])); if (a.length <= 7) a.push([si, p]) } })
  const best = new Map()
  for (const occ of grams.values()) {
    if (occ.length < 2 || occ.length > 6) continue
    for (let x = 0; x < occ.length; x++) for (let y = x + 1; y < occ.length; y++) {
      const [si, pi] = occ[x], [sj, pj] = occ[y]
      if (si === sj || (multi && S[si].ch === S[sj].ch)) continue
      const A = S[si].h, Bh = S[sj].h
      let s0 = pi, t0 = pj
      while (s0 > 0 && t0 > 0 && A[s0 - 1].c === Bh[t0 - 1].c) { s0--; t0-- }
      let L = 0
      while (s0 + L < A.length && t0 + L < Bh.length && A[s0 + L].c === Bh[t0 + L].c) L++
      const key = `${si}|${sj}`
      if ((best.get(key)?.L || 0) >= L) continue
      best.set(key, { si, sj, s0, t0, L })
    }
  }
  const slice = (s, p, L) => s.o.slice(s.h[p].off, s.h[p + L - 1].off + s.h[p + L - 1].l)
  return [...best.values()].sort((a, b) => b.L - a.L).slice(0, cap).map((m, i) => ({
    id: `e${i + 1}`, n: m.L,
    a: { ch: S[m.si].ch, seg: S[m.si].seg, k: slice(S[m.si], m.s0, m.L) },
    b: { ch: S[m.sj].ch, seg: S[m.sj].seg, k: slice(S[m.sj], m.t0, m.L) },
  }))
}
/** 含某个词的那一小句(按句读切)。 */
// 空白隔开的韵文句(信心铭)切出来带着句后的空白,一并去掉(2026-12-07)
export function clauseWith(o, term) {
  let acc = 0
  const pos = o.indexOf(term)
  for (const c of clauses(o)) { if (pos >= acc && pos < acc + c.length) { const t = c.replace(/[\uff0c\u3002\uff1b\uff1a\uff1f\uff01\u3001,.;:?!\u300d\u300f\uff09\s]+$/u, '').replace(/^[\u300c\u300e\uff08\s]+/u, ''); return t.includes(term) ? t : term } acc += c.length }
  return term
}
/**
 * 说话人 id 撞车(2026-12-07,列子漏过的那一类):mergeUnits 对 newSpeakers 是「先到为准」,
 * 不同单元给同一个 id 起了不同的 name(严恢被并进颜回、申子被并进慎子),后到的那人就静默挂到了先到的名下;
 * shape.speakers 又压过单元(assemblePack 里 shape 在后),单元补的同 id 异名也一样被吞。
 * 返回 ['<id>:单元 02「甲」/ 单元 07「乙」', …];同一人的异称也算(要么换 id,要么把 name 写成一样)。
 */
export function speakerClashes(outs, shapeSpeakers = {}) {
  const first = new Map(), clash = []
  for (const [i, u] of outs.entries()) {
    const tag = `单元 ${u.unit != null ? unitNo(u.unit) : i + 1}`
    for (const [k, s] of Object.entries(u.newSpeakers || {})) {
      const sh = shapeSpeakers?.[k]
      if (sh && sh.name !== s.name) clash.push(`${k}:shape「${sh.name}」/ ${tag}「${s.name}」`)
      const prev = first.get(k)
      if (!prev) first.set(k, { name: s.name, tag })
      else if (prev.name !== s.name) clash.push(`${k}:${prev.tag}「${prev.name}」/ ${tag}「${s.name}」`)
    }
  }
  return clash
}

/** 汇各单元的输出:{ marks, skeleton, topics:[{key,ch,seg,k,note}], recite:[{ch,seg,k}], parallel:[ch], thesisHint:{ch:[…]}, newSpeakers }。 */
export function mergeUnits(outs) {
  const res = { marks: {}, skeleton: {}, topics: [], recite: [], parallel: [], stories: [], thesisHint: {}, newSpeakers: {}, split: new Set() }
  for (const u of outs) {
    Object.assign(res.newSpeakers, Object.fromEntries(Object.entries(u.newSpeakers || {}).filter(([k]) => !res.newSpeakers[k])))
    for (const [ch, r] of Object.entries(u.chapters || {})) {
      if (r.marks) Object.assign((res.marks[ch] ??= {}), r.marks)
      if (r.skeleton) {
        if (!r.skeleton.thesis) res.split.add(ch)
        const cur = (res.skeleton[ch] ??= { steps: [] })
        if (r.skeleton.thesis) cur.thesis = r.skeleton.thesis
        cur.steps.push(...r.skeleton.steps)
      }
      if (r.thesisHint) (res.thesisHint[ch] ??= []).push(r.thesisHint)
      for (const t of r.topics || []) res.topics.push({ ...t, ch: Number(ch) })
      for (const x of r.recite || []) res.recite.push({ ch: Number(ch), ...x })
      if (r.parallel) res.parallel.push(Number(ch))
      for (const x of r.stories || []) {
        // 各单元各自起的 key 可能撞:撞了加章号
        let key = x.key
        if (res.stories.some((y) => y.key === key)) key = `${x.key}-${ch}`
        if (res.stories.some((y) => y.key === key)) continue
        res.stories.push({ ...x, key, ch: Number(ch) })
      }
    }
  }
  res.stories.sort((a, b) => a.ch - b.ch || a.from - b.from)
  for (const sk of Object.values(res.skeleton)) sk.steps.sort((a, b) => a.from - b.from || (a.k ? 1 : 0) - (b.k ? 1 : 0))
  res.marks = Object.fromEntries(Object.entries(res.marks).sort((a, b) => a[0] - b[0]).map(([ch, s]) => [ch, Object.fromEntries(Object.entries(s).sort((a, b) => a[0] - b[0]))]))
  res.recite.sort((a, b) => a.ch - b.ch || a.seg - b.seg)
  res.parallel.sort((a, b) => a - b)
  return res
}

/** 候选多于 max 时按章摊开挑(各章按候选数分得名额、至少一条,章内等距取),免得只取到前几章;不多于 max 原样返回。items 须按章段排好。 */
export function spreadPick(items, max) {
  if (items.length <= max) return items
  const byCh = new Map()
  for (const x of items) { if (!byCh.has(x.ch)) byCh.set(x.ch, []); byCh.get(x.ch).push(x) }
  const quota = new Map([...byCh].map(([ch, a]) => [ch, Math.max(1, Math.floor((max * a.length) / items.length))]))
  let total = [...quota.values()].reduce((a, b) => a + b, 0)
  // 名额多了从候选最多的章减,少了往候选最多、还有余的章加
  const bySize = [...byCh.keys()].sort((a, b) => byCh.get(b).length - byCh.get(a).length || a - b)
  for (let i = 0; total > max && i < bySize.length * 4; i++) { const ch = bySize[i % bySize.length]; if (quota.get(ch) > 1) { quota.set(ch, quota.get(ch) - 1); total-- } }
  for (let i = 0; total < max && i < bySize.length * 4; i++) { const ch = bySize[i % bySize.length]; if (quota.get(ch) < byCh.get(ch).length) { quota.set(ch, quota.get(ch) + 1); total++ } }
  const out = []
  for (const [ch, a] of byCh) { const q = quota.get(ch); for (let j = 0; j < q; j++) out.push(a[Math.floor((j * a.length) / q)]) }
  return out.slice(0, max).sort((a, b) => a.ch - b.ch || a.seg - b.seg)
}

/**
 * 概念汇读挑点(人审时在 shape.assemble 里加 conceptMax 才用;不加仍是全书 grep 前 80 处)。
 * 只收段旨点到这个概念(词名拆开的字样或 terms)的段——讲到它的段,而不是碰巧带这个字的段;段旨点到的不足 3 处才退回全部命中段。
 * 每章至多先取一处(命中次数多的优先),章数多于 max 时取得分高的那几章,有余再轮第二处;按章段排序,条目带段旨作 note。
 */
export function pickConcept(c, chs, marks, max) {
  const names = [...new Set([...c.name.split(/[与和及、\/\s]+/).filter((x) => x.length > 0), ...c.terms])]
  const cand = []
  for (const [ch, segs] of chs) segs.forEach((o, seg) => {
    const hits = c.terms.reduce((a, t) => a + (o.split(t).length - 1), 0)
    if (!hits) return
    const gist = marks?.[ch]?.[seg]?.gist || ''
    cand.push({ ch, seg, o, hits, gist, named: names.some((t) => gist.includes(t)) ? 1 : 0 })
  })
  let pool = cand.filter((x) => x.named)
  if (pool.length < 3) pool = cand
  const byCh = new Map()
  for (const x of [...pool].sort((a, b) => b.named - a.named || b.hits - a.hits || a.ch - b.ch || a.seg - b.seg)) { if (!byCh.has(x.ch)) byCh.set(x.ch, []); byCh.get(x.ch).push(x) }
  const order = [...byCh.keys()].sort((a, b) => byCh.get(b)[0].hits - byCh.get(a)[0].hits || a - b)
  const out = []
  for (let r = 0; out.length < max; r++) {
    const row = order.map((ch) => byCh.get(ch)[r]).filter(Boolean)
    if (!row.length) break
    out.push(...row.slice(0, max - out.length))
  }
  return out.sort((a, b) => a.ch - b.ch || a.seg - b.seg).map((x) => {
    const t = [...c.terms].sort((a, b) => b.length - a.length).find((y) => x.o.includes(y))
    return { at: { ch: x.ch, seg: x.seg, k: clauseWith(x.o, t) }, ...(x.gist ? { note: x.gist } : {}) }
  })
}

/**
 * 拼整包(不含 base / needs / pillars / backrefs 这几样机算接线——那是 build-study 的事)。
 * shape:shape.json;merged:mergeUnits 的结果;bookOut:book/out.json(可无)。返回 { pack, notes:[…] }。
 */
export function assemblePack(id, { shape, merged, bookOut = null, book }) {
  const cls = CLASS_OF[id]
  const notes = []
  const chs = new Map((book.chapters || []).map((c) => [c.no, (c.segs || []).map((s) => s.o || '')]))
  const p = { book: id, v: 1 }
  const sp = shape.pack || {}
  // 机算部分(study/machine-extras.mjs):F 格律与诗目、G 方名与表、I 课本与卷目、H 歌诀与表、D 年代、A 桥
  const { notes: mxNotes = [], ...mx } = machineExtras(id, book, { cls, spread: spreadPick })
  notes.push(...mxNotes)
  const marks = JSON.parse(JSON.stringify(merged.marks))
  for (const [ch, segs] of Object.entries(mx.marks || {})) for (const [seg, m] of Object.entries(segs)) Object.assign(((marks[ch] ??= {})[seg] ??= {}), m)
  if (sp.layers || mx.layers) p.layers = { ...(mx.layers || {}), ...(sp.layers || {}) }
  p.cards = JSON.parse(JSON.stringify(sp.cards || {}))
  // 故事(D):起止标记、故事卡、寓言目录、母题汇读、只读故事
  const stories = merged.stories || []
  if (stories.length) {
    p.layers = { ...(p.layers || {}), story: { name: '故事', style: 'rule', note: (id === 'shiji' ? '一篇里一则一则的史事。' : '书里的寓言、史事与说辞里的譬喻。') + '一则有起有止，左侧一道细线标出范围，线头写故事名。', toc: `${stories.length} 则` } }
    for (const x of stories) {
      const key = `story:${x.key}`
      const m0 = ((marks[x.ch] ??= {})[x.from] ??= {}), m1 = ((marks[x.ch] ??= {})[x.to] ??= {})
      m0.open = [m0.open ?? []].flat().concat(key); if (m0.open.length === 1) m0.open = m0.open[0]
      m1.close = [m1.close ?? []].flat().concat(key); if (m1.close.length === 1) m1.close = m1.close[0]
      const o = chs.get(x.ch)[x.from]
      const q = x.k || clauses(o)[0].replace(/[\uff0c\u3002\uff1b\uff1a\uff1f\uff01\u3001]+$/u, '')
      const chT = book.chapters.find((c) => c.no === x.ch)?.title || ''
      p.cards[key] = { name: x.name, ...(x.short ? { short: x.short } : {}), layer: 'story', kicker: `故事 · ${chT}`, brief: x.brief,
        eg: { q, from: chT, at: { ch: x.ch, seg: x.from, ...(x.k ? { k: x.k } : {}) } }, ...(x.chengyu ? { chengyu: x.chengyu } : {}) }
    }
  }
  if (Object.keys(marks).length) p.marks = Object.fromEntries(Object.entries(marks).sort((a, b) => a[0] - b[0]).map(([ch, s0]) => [ch, Object.fromEntries(Object.entries(s0).sort((a, b) => a[0] - b[0]))]))
  // 结构图:机器出的在前(主图),shape 写的接在后面
  const outs = [...[mx.outline ?? []].flat(), ...[sp.outline ?? []].flat()]
  if (outs.length) p.outline = outs.length === 1 ? outs[0] : outs
  // 汇读
  const sets = {}
  const roster = { ...merged.newSpeakers, ...(shape.speakers || {}) }
  const spoke = new Map()
  for (const [ch, segs] of Object.entries(merged.marks)) for (const [seg, m] of Object.entries(segs)) for (const [i, sy] of (m.says || []).entries()) {
    const arr = spoke.get(sy.who) || []
    const notes = sayNotes(m.says, chs.get(Number(ch))?.[Number(seg)] || '')
    if (!arr.some((x) => x.ch === Number(ch) && x.seg === Number(seg))) arr.push({ ch: Number(ch), seg: Number(seg), k: sy.k, note: notes[i] })
    spoke.set(sy.who, arr)
  }
  let droppedName = 0, bySays = 0
  const marked = Object.values(merged.marks).reduce((a, s) => a + Object.values(s).filter((m) => m.says?.length).length, 0)
  // shape.assemble(人审时加,可无):personMin 按人汇读至少几条才成组(默认 1)· noPath 不出「只看某人」的说话人 id(引来的古人等)
  // · noSet 不成按人汇读的说话人 id(设辞里的「执无鬼者」、泛称「儒者」这类不是一个人的;新跑的书直接标 kind:"role")
  // · strictNames 按人汇读只收段里写出名字 / 别称的(2026-12-05 以前的做法)
  // 收条的规矩(闸 check-desk-study 同一条):段里写出了这人的名字或别称;或者没写出,但这一条就是本段开口标记里归给他的那一处
  // (k 与 says 的 k 相同)——金刚经「「不也，世尊！」」的须菩提、传习录「又曰」的先生,名字在上文。后一种要这一组里至少有一条
  // 是写出了名字的(名字一处都对不上的「说话人」多是设辞、泛称,照旧不成组)
  const asm = shape.assemble || {}
  for (const [w, arr] of spoke) {
    const s = roster[w]
    if (!s || SPEAKER_KINDS.includes(s.kind) || (asm.noSet || []).includes(w)) continue
    const names = [s.name, ...(s.aliases || [])]
    const named = arr.map((x) => names.some((n) => chs.get(x.ch)[x.seg].includes(n)))
    const relax = !asm.strictNames && named.some(Boolean)
    const items = arr.filter((x, i) => {
      if (named[i]) return true
      if (relax) { bySays++; return true }
      droppedName++
      return false
    }).map((x) => ({ at: { ch: x.ch, seg: x.seg, k: x.k }, note: x.note }))
    if (!items.length || items.length < (asm.personMin || 1)) continue
    sets[`person:${w}`] = { kind: 'person', name: s.name, ...((s.aliases || []).length ? { aliases: s.aliases } : {}), ...(s.card && p.cards[s.card] ? { card: s.card } : {}), items }
  }
  if (bySays) notes.push(`按人汇读:${bySays} 处段里没写出名字,凭开口标记收入(名字在上文;闸核 k 是本段归给他的那一处)`)
  if (droppedName) notes.push(`按人汇读:${droppedName} 处开口的段里找不到这人的名字或别称,没进汇读(人名与别称补全 shape 的 aliases 可收回)`)
  for (const t of shape.topics || []) {
    const items = merged.topics.filter((x) => x.key === t.key).filter((x, i, a) => a.findIndex((y) => y.ch === x.ch && y.seg === x.seg && y.k === x.k) === i).map((x) => ({ at: { ch: x.ch, seg: x.seg, k: x.k }, ...(x.note ? { note: x.note } : {}) }))
    if (items.length < 2) { notes.push(`题「${t.name}」只标出 ${items.length} 处,不成组`); continue }
    sets[`topic:${t.key}`] = { kind: 'topic', name: t.name, ...(t.card && p.cards[t.card] ? { card: t.card } : {}), items }
  }
  for (const c of shape.concepts || []) {
    const items = asm.conceptMax ? pickConcept(c, chs, merged.marks, asm.conceptMax) : []
    if (!asm.conceptMax) for (const [ch, segs] of chs) segs.forEach((o, seg) => { const t = c.terms.find((x) => o.includes(x)); if (t && items.length < 80) items.push({ at: { ch, seg, k: clauseWith(o, t) } }) })
    if (!items.length) continue
    sets[`concept:${c.id}`] = { kind: 'concept', name: c.name, ...(c.card && p.cards[c.card] ? { card: c.card } : {}), items }
    const card = c.card && p.cards[c.card]
    if (card && !card.eg) card.eg = { q: items[0].at.k, from: book.chapters.find((x) => x.no === items[0].at.ch)?.title || '', at: { ch: items[0].at.ch, seg: items[0].at.seg } }
  }
  // 母题汇读(D)与机算的汇读(诗人、词牌、方名、出处……)
  for (const mt of shape.motifs || []) {
    const items = stories.filter((x) => (x.motifs || []).includes(mt.id)).map((x) => ({ at: { ch: x.ch, seg: x.from }, story: `story:${x.key}`, note: x.name }))
    if (items.length >= 2) sets[`motif:${mt.id}`] = { kind: 'motif', name: mt.name, items }
    else notes.push(`母题「${mt.name}」只挂上 ${items.length} 则,不成组`)
  }
  Object.assign(sets, mx.sets || {})
  // 卡连汇读(「全书还有 N 处」)
  for (const [k, s] of Object.entries(sets)) if (s.card && p.cards[s.card] && !p.cards[s.card].set) p.cards[s.card].set = k
  if (!Object.keys(p.cards).length) delete p.cards
  // 互指(book 步挑过的重出句)
  if (bookOut?.xrefs?.length) p.xrefs = bookOut.xrefs
  if (mx.xrefs?.length) p.xrefs = [...(p.xrefs || []), ...mx.xrefs]
  if (Object.keys(sets).length) p.sets = sets
  // 第二目录:机算的在前;故事有了就出寓言目录
  const indexes = [...(mx.indexes || [])]
  if (stories.length) indexes.push({ key: 'fables', title: id === 'zhanguoce' ? '故事与譬喻' : id === 'shiji' ? '故事目录' : '寓言目录', note: `${stories.length} 则，按篇次排`, items: stories.map((x) => ({ title: x.name, at: { ch: x.ch, seg: x.from }, card: `story:${x.key}`, ...((x.motifs || []).filter((m) => sets[`motif:${m}`]).length ? { tags: x.motifs.filter((m) => sets[`motif:${m}`]).map((m) => `motif:${m}`) } : {}) })) })
  if (indexes.length) p.indexes = indexes
  // 说话人(开过口的)
  const speakers = {}
  for (const w of spoke.keys()) {
    const s = roster[w]
    if (!s) continue
    speakers[w] = { name: s.name, ...(s.short ? { short: s.short } : {}), ...(s.kind ? { kind: s.kind } : {}), ...(s.book ? { book: s.book } : {}), ...(sets[`person:${w}`] ? { set: `person:${w}` } : {}), ...(s.card && p.cards?.[s.card] ? { card: s.card } : {}) }
  }
  if (Object.keys(speakers).length) p.speakers = speakers
  // 背诵
  const recite = []
  const famous = spreadPick(merged.recite.filter((x, i, a) => a.findIndex((y) => y.k === x.k) === i), cls === 'F' || cls === 'I' ? 120 : 60)
  if (famous.length) recite.push({ title: '名句', items: famous.map(({ ch, seg, k }) => ({ ch, seg, k })) })
  recite.push(...(mx.recite || []))
  if (cls === 'E') {
    const n = book.chapters.length, total = book.chapters.reduce((a, c) => a + chapterChars(c), 0)
    if (n > 1 && total / n <= 800) recite.push({ title: '逐章', items: book.chapters.map((c) => ({ ch: c.no })) })
    else if (n === 1 && total <= 3500) recite.push({ title: '全文', items: book.chapters[0].segs.map((_, seg) => ({ ch: book.chapters[0].no, seg })) })
  }
  if (recite.length) p.recite = recite
  // 自测:点名的题型逐个判出不出得来
  const quiz = []
  const tryQ = (q) => { if (!quizShortfall(q, p, book)) quiz.push(q) }
  if (famous.length) tryQ({ kind: 'next-line', title: '接下句 · 名句', recite: '名句' })
  for (const g of mx.recite || []) if (g.items.some((it) => it.seg != null)) tryQ({ kind: 'next-line', title: `接下句 · ${g.title}`.slice(0, 16), recite: g.title })
  if (p.speakers) tryQ({ kind: 'who-said', title: '这是谁说的' })
  if (stories.some((x) => x.chengyu?.length)) tryQ({ kind: 'chengyu-source', title: '成语出自哪一则' })
  if (cls === 'C' || Object.keys(merged.skeleton).length) {
    const sk0 = p.skeleton
    p.skeleton = merged.skeleton
    tryQ({ kind: 'list-recall', title: '列举接答' })
    p.skeleton = sk0
  }
  // 筛读
  const paths = [...(mx.paths || []), ...(sp.paths || [])]
  if (stories.length) paths.push({ key: 'stories', title: '只读故事', note: '只排故事起止之内的段，议论收起', rule: 'story' })
  if (cls === 'B') {
    for (const [w, arr] of [...spoke].sort((a, b) => b[1].length - a[1].length)) {
      if (paths.length >= 8) break
      if (!sets[`person:${w}`] || sets[`person:${w}`].items.length < 5 || arr.length > marked / 2 || (asm.noPath || []).includes(w)) continue
      paths.push({ key: `p-${w}`, title: `只看${roster[w].name}`, note: `${roster[w].name}开口的各条`, set: `person:${w}` })
    }
  }
  if (paths.length) p.paths = paths
  if (merged.parallel.length) p.parallel = merged.parallel
  if (mx.prosody) p.prosody = mx.prosody
  // 骨架:分段起草的长章,论点由 book 步补;补不上的整章不收
  const skeleton = {}
  for (const [ch, sk] of Object.entries(merged.skeleton)) {
    const thesis = sk.thesis || bookOut?.thesis?.[ch]
    if (!thesis) { notes.push(`第 ${ch} 章是分段起草的,还没有整章论点(跑 book 步),骨架不收`); continue }
    skeleton[ch] = { thesis, steps: sk.steps }
  }
  if (Object.keys(skeleton).length) p.skeleton = skeleton
  if (quiz.length) p.quiz = quiz
  const ordered = Object.fromEntries(TOP_KEYS.filter((k) => p[k] !== undefined).map((k) => [k, p[k]]))
  return { pack: ordered, notes }
}

// ───────────────────────── book:装配与核 ─────────────────────────
export function buildBookInput(id, { book, shape, merged }) {
  const echoes = ECHO_CLASSES.includes(CLASS_OF[id]) ? echoCandidates(book) : []
  const ctx = (l) => { const o = book.chapters.find((c) => c.no === l.ch).segs[l.seg].o; const i = o.indexOf(l.k); return o.slice(Math.max(0, i - 30), i + l.k.length + 30) }
  const thesisNeeded = [...merged.split].map((ch) => ({ ch: Number(ch), title: book.chapters.find((c) => c.no === Number(ch))?.title || '', hints: merged.thesisHint[ch] || [], steps: merged.skeleton[ch].steps.map(({ title, gist, from, to }) => ({ title, gist, from, to })) }))
  const firstGists = (ch) => Object.values(merged.marks[ch] || {}).map((m) => m.gist).filter(Boolean).slice(0, 4)
  return {
    input: {
      book: { id, title: titleOf(id), cls: CLASS_OF[id] },
      answers: shape.answers || {},
      chapters: book.chapters.map((c) => ({ ch: c.no, title: c.title || '', ...(merged.skeleton[c.no]?.thesis ? { thesis: merged.skeleton[c.no].thesis } : {}), gists: firstGists(String(c.no)) })),
      echoes: echoes.map((e) => ({ ...e, ctxA: ctx(e.a), ctxB: ctx(e.b), titleA: book.chapters.find((c) => c.no === e.a.ch)?.title, titleB: book.chapters.find((c) => c.no === e.b.ch)?.title })),
      thesisNeeded,
      limits: { note: LIMITS.note, thesis: LIMITS.thesis },
    },
    echoes,
    need: echoes.length > 0 || thesisNeeded.length > 0,
  }
}
/** book 步的输出核:xrefs 只认候选里的 id、kind 在闸的几种里、note ≤ 40;thesis 只认要补的章、≤ 60。 */
export function sanitizeBook(raw, { echoes, thesisNeeded }) {
  const dropped = []
  const byId = new Map(echoes.map((e) => [e.id, e]))
  const xrefs = []
  for (const x of Array.isArray(raw?.xrefs) ? raw.xrefs : []) {
    const e = byId.get(x?.id)
    if (!e) { dropped.push({ where: `xrefs.${x?.id}`, why: '不是候选里的 id' }); continue }
    const kind = XREF_KINDS.includes(x.kind) ? x.kind : 'echo'
    const note = curly(x.note)
    if (note != null && (!isStr(note) || len(note) > LIMITS.note || metaHit(note))) dropped.push({ where: `xrefs.${x.id}.note`, why: '超 40 字或有指着产品的词,去掉 note' })
    xrefs.push({ from: e.a, to: e.b, kind, ...(isStr(note) && len(note) <= LIMITS.note && !metaHit(note) ? { note } : {}) })
    byId.delete(x.id)
  }
  const want = new Set(thesisNeeded.map((t) => String(t.ch)))
  const thesis = {}
  for (const [ch, t] of Object.entries(raw?.thesis || {})) {
    const v = curly(t)
    if (!want.has(ch)) { dropped.push({ where: `thesis.${ch}`, why: '不是要补论点的章' }); continue }
    if (!isStr(v) || len(v) > LIMITS.thesis || metaHit(v)) { dropped.push({ where: `thesis.${ch}`, why: `超 ${LIMITS.thesis} 字或有指着产品的词` }); continue }
    thesis[ch] = v
  }
  return { xrefs, thesis, dropped }
}

// ───────────────────────── 指令 ─────────────────────────
export function texts(id) {
  const cls = CLASS_OF[id]
  const RED = redFor(id)
  const T = `《${titleOf(id)}》`
  const NOMETA = '写给读者看:不要出现「书桌」「本 App」「材料」「导读说」「in.json」这类指着产品或材料说话的词;要指这本书就说书名或「书里」。'
  const SHAPE = `你在为${T}设计「读法」:读者在阅读页上读这本书时,手边能点的那些东西(说话人着色、按人 / 按题汇读、段旨、论证骨架、列举摊开、背诵、筛读……)。这一步只定这本书的形与书级的几样,不逐段写。

输入 in.json:
- book:书名、类别(${cls} ${CLASS_NAME[cls]})、时代、撰人、一句介绍、站内的读法一句;
- chapters:章目(ch 章号、title 章名、segs 段数、chars 字数);
- daodu:这本书的一篇介绍文章,逐段({h2} 是小标题,{quote, translation} 是引文);
- hints.speakers:原文里「某某曰」一类引子的粗统计(机器扫的,可能有错,只作参考);
- machine:**机器已经算好的件**(结构图、第二目录、背诵组、筛读、分层、格律、跨书桥……)。这些**不要再写**:machine.outline 里已有结构图的,你就不写 outline;已有的背诵组与筛读也不必重复;
- spec:规格里与这一类有关的条文(总则、各件做什么、同类书的读法卡怎么写、字数规矩);
- features:这一类可选的逐章特性(says 说话人、gist 段旨、topics 同题、skeleton 骨架、recite 名句、parallel 分行、concepts 概念);一问一答的书骨架只在长篇论说的章开——短问短答的章一段一步,与段旨重复,不要开;
- keys:这一类能用的键,每个键做什么、格式、由谁来产(stage:shape 本步写 · data 下一步逐章写 · machine 脚本算 · book 通观全书时写);
- sample:同类一两本已做好的读法包(裁过)。**只学形状,不学内容**;它有的件这本书未必用得上,不要照搬它的键、卡名与说法;
- limits:字数上限。

任务:
1. 先按规格的「四问」想清这本书的形,写进 answers:ceng(层:有哪几层文字、谁在说)、gujia(骨架:最小单位是什么、怎么组织)、lianjie(连接:书里什么与什么相连)、xuehui(学会:读完应当会什么),每问 ≤ 120 字。再写 special(这本书特有的那一件,≤ 60 字)与 devices(用到的件,几个短词)。
2. plan:features 里每一项逐个定 {"use": true/false, "how": "打算怎么做,≤ 60 字"}。这本书用不上的就写 false,不要硬用(例如通篇没有对话就不开 says;一章只是几句韵文就不开 skeleton)。
3. 写本步产的几样(keys 里 stage 为 shape 的),格式照 keys 的 fmt:
   - cards:书级的读法卡 1–3 张(这本书怎么成书、怎么读、与同类书的关系;只写 daodu 里写到的与书里明摆着的),另按需要写人物卡(p-<说话人 id>)、题卡(t-<题键>)、概念卡(c-<概念 id>)、层卡;**卡不写 eg**;
   - outline:这本书的形(tree / list / chain 三选一,规则见 keys;分组是今人的读法就在 note 里说明)。**machine.outline 里已有的就不写**;
   - speakers:开了 says 才写;id 用小写拼音,aliases 收原文里称呼他的别的字样(如「吴子」「起」「文侯」),下一步靠它认人;
     引来的书(诗、书、传……)写 "kind":"book";设辞与泛称(「执无鬼者」「或曰」「问者」「儒者」这类不是一个人的)写 "kind":"role";
   - topics:开了 topics 才写(4–10 个题,每题给 hint 说明哪些段算);
   - concepts:开了 concepts 才写(3–10 个反复出现、意思要讲清的词;terms 是原文里的写法);
   - motifs:开了 stories 才写(3–10 个母题:同一个意思换着故事讲的那几样,如「技进乎道」「无用之用」;下一步每则故事挂上去);
   - paths:「先读几章」一类,按章号;
   - layers:书里确有几层文字或几部分时才写,否则不写。
4. **不许发明 keys 里没有的键**,也不许给键加 keys 里没有的字段。
5. 拿不准的外部事实(年代、作者、版本、人物生平)不写;daodu 里各说不一的并陈,不裁断。
6. ${NOMETA}
${RED}
out.json:{"answers":{"ceng":"…","gujia":"…","lianjie":"…","xuehui":"…"},"special":"…","devices":["…"],"plan":{"<特性>":{"use":true,"how":"…"}},"cards":{},"outline":{},"speakers":{},"topics":[],"concepts":[],"paths":[],"layers":{}}(用不上的键写空或省掉)${COMMON}`

  const DATA = `你在为${T}逐章写「读法」数据。这本书的形已经定好(in.json 的 shape),这一步只做 shape.features 里列出的几样,别的不做。

输入 in.json:
- book:书名与类别(${cls} ${CLASS_NAME[cls]});
- chapters:这一单元的几章(ch 章号、title、from–to 是这一单元给的段号范围、total 全章段数、part 若有表示这是长章的第几部分、segs 逐段 {seg 段号, o 原文, t 站内译文〔可能有错,以原文为准〕});
- shape:这本书的四问、要做的 features、每项打算怎么做(plan)、说话人名单 speakers(id、name、aliases)、题目 topics(key、name、hint)、母题 motifs(id、name、hint)、
  诗词曲另有 poems(这一单元里每首的 ch / from(首段,诗旨写在这里)/ to / title);
- format:各键的格式(keys)与样例(samples,取自别的书,**只学写法,不学内容**);
- limits:字数上限。

规则:
1. 坐标:ch 用章号,seg 用 segs 里给的段号(章内下标,不是从本单元起数);只许指 segs 里给了的段。
2. 凡是 k(引子、名目、落点、名句),必须是那一段 o 的**精确子串**——一个字、一个标点都不改,不跨段拼接;写完逐条在原文里查一遍。
3. says:每处有人开口都标,k 取引出说话的那几个字(「文侯曰」「起对曰」「武侯问曰」),who 用 shape.speakers 的 id;名单里没有的人,在 newSpeakers 里补 {"<id>":{"name":"…"}} 再用(设辞、泛称的「或曰」「问者」补 {"<id>":{"name":"…","kind":"role"}})。只有「曰」而没有人名的,按对话轮换判断是谁;判不了就不标。同一个 k 在段里出现几次,按出现先后各写一条。
4. gist:原文 ${GIST_MIN_SEG} 字以上的段每段一句(短段不写——段旨会变成把原文译一遍),≤ ${LIMITS.gist} 字,照原文概括这一段讲什么,不加评价、不发挥;
   **不要套话头**(不写「本段……」「书里……」「经文……」「作者指出……」「述……」「言……」),直接说内容;骨架步的 gist 同此。诗词曲(F)写的是「诗旨」:一首一句,只写在 shape.poems 给的那一首的 from 段上(其余段不写)。
5. skeleton:每章一份(这一单元若只是长章的一部分,只写这一部分的 steps,thesis 写一句这一部分在证什么,整章论点以后另补);steps 依次往后、段范围不重叠;步名 ≤ ${LIMITS.label} 字;列举段(几事几计、一曰二曰)写 lists,名目 k 与落点 at.k 都是原文子串、at.ch 是本章。
5b. 纯讲操作次第的章(丹道工法、方剂煎服、术数推步的操作步骤)不开论证骨架——这一章不写 skeleton(它没有论证可分步,硬分就成了一份操作流程);段旨只写一句抽象概括(这一段讲的是哪一类事),不复述步骤、次序、火候、剂量。
6. topics:段讲的正是某个题时才标,k 取原文里点题的几个字。
7. recite:每章挑 0–3 句真值得背的(8–60 字,原文子串),没有就不挑。
8. parallel:这一章对句、排比多,一句一行读更清楚时写 true。
8b. stories(寓言、史事、譬喻):一则一条,照 format 的 fmt。一则故事要有起有止、有人物、有一个要证的意思;议论不算故事。
   from / to 是本章段号;一段里起的(一段里有几则)写 k——那一段里这一则开头的 2–12 个字。梗概 ≤ ${LIMITS.brief} 字,照原文说、不评价、不发挥。
   由它来的成语写 chengyu(from 是原文里的出处句;原文里没有这几个字的是后人概括,写 later: true)。motifs 挂 shape 里的母题 id。故事之间不许交叉。
9. 不写输入里没有的键。拿不准的不写;段旨只说书里说了什么。
10. ${NOMETA}
${RED}
out.json:{"chapters":{"<章号>":{"marks":{"<段号>":{"gist":"…","says":[{"k":"…","who":"…"}]}},"skeleton":{"thesis":"…","steps":[]},"topics":[],"recite":[],"parallel":false,"stories":[]}},"newSpeakers":{}}(没做的键省掉;stories 也写在各章之下,不放顶层)${COMMON}`

  const BOOK = `你在为${T}通观全书,补读法里要看过全书才写得出的两样。

输入 in.json:
- book、answers:书名与这本书的四问;
- chapters:各章的章名、已有的论点(thesis)与前几段段旨(gists);
- echoes:机器找出的书内重出句候选(a、b 两处各自的章段与原文 k,ctxA / ctxB 是前后文,n 是相同的汉字数);
- thesisNeeded:分段起草的长章,给了各步的步名与段旨、各部分的论点草稿(hints),要补整章论点;
- limits:字数上限。

任务:
1. xrefs:从 echoes 里挑真有意义的重出(同一句话在两处出现、一处引另一处、一处接着另一处讲)——只是虚词套语或碰巧相同的不挑。每条写 {"id":"候选 id","kind":"echo / quote / sequel / gloss","note":"≤ ${LIMITS.note} 字,说两处的关系"};不挑的不写。不许写候选之外的 id。
2. thesis:thesisNeeded 里每一章写一句整章论点(≤ ${LIMITS.thesis} 字),照各步概括,不加评价。
3. ${NOMETA}
${RED}
out.json:{"xrefs":[{"id":"e1","kind":"echo","note":"…"}],"thesis":{"<章号>":"…"}}${COMMON}`
  return { SHAPE, DATA, BOOK }
}

// ───────────────────────── 跑 ─────────────────────────
export const STOP_AFTER = 3
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
/**
 * 一本书的跑法。deps 可注入(单测用):run(tag, instruction, files) → {tmp, code, sec, tokens, log}、getBook、log、
 * stagger(毫秒,各路错开起)、concurrency、limitWait(毫秒,限流后等多久再试,默认 3 分钟)、limitTries(默认 3)、sleep、unitChars。
 */
export function createRunner(id, opts = {}) {
  const cls = CLASS_OF[id]
  if (!cls) throw new Error(`《${id}》不在这条跑法的范围里(B / C / E 三类的书单;见 study-codex.mjs 的 CLASS_OF)`)
  const WORK = opts.work || workDir(id)
  const run = opts.run || defaultRunCodex
  const getBook = opts.getBook || defaultGetBook
  const log = opts.log || console.log
  const stagger = opts.stagger ?? 5000
  const conc = Math.max(1, opts.concurrency ?? 1)
  const limitWait = opts.limitWait ?? 180000
  const limitTries = opts.limitTries ?? 3
  const wait = opts.sleep || sleep
  const book = getBook(id)
  if (!book) throw new Error(`清单里没有 ${id} 的内容包`)
  const T = texts(id)
  const P = {
    sIn: path.join(WORK, 'shape/in.json'), sRaw: path.join(WORK, 'shape/out.raw.json'), sSan: path.join(WORK, 'shape/sanitized.json'), shape: path.join(WORK, 'shape.json'),
    dIn: (n) => path.join(WORK, 'data/in', `${unitNo(n)}.json`), dRaw: (n) => path.join(WORK, 'data/out', `${unitNo(n)}.raw.json`),
    dOut: (n) => path.join(WORK, 'data/out', `${unitNo(n)}.json`), dSan: (n) => path.join(WORK, 'data/sanitized', `${unitNo(n)}.json`),
    units: path.join(WORK, 'data/units.json'),
    bIn: path.join(WORK, 'book/in.json'), bRaw: path.join(WORK, 'book/out.raw.json'), bOut: path.join(WORK, 'book/out.json'),
  }
  const stats = {}
  const reset = () => Object.assign(stats, { stage: '', ok: 0, fail: 0, skipped: 0, sec: 0, tokens: 0, why: {}, stopped: false, limited: false, units: {} })
  reset()
  const addTok = (r) => { stats.sec += r.sec || 0; if (r.tokens) stats.tokens += Number(String(r.tokens).replace(/,/g, '')) || 0 }
  const bumpWhy = (r, n = 1) => { stats.why[r] = (stats.why[r] || 0) + n }
  const rmTmp = (r) => { try { if (r?.tmp) fs.rmSync(r.tmp, { recursive: true }) } catch {} }
  const done = (label, failed = []) => {
    stats.stage = label
    writeJson(path.join(WORK, `codex-${label}-stats.json`), stats)
    log(`\n成功 ${stats.ok} · 失败 ${stats.fail} · 跳过 ${stats.skipped} · 用时 ${stats.sec}s · tokens ${stats.tokens || '?'}`)
    if (Object.keys(stats.why).length) log(`剔除分布 ${JSON.stringify(stats.why)}`)
    return stats.stopped || (stats.limited && stats.fail) ? 3 : failed.length || stats.fail ? 1 : 0
  }
  const readShape = () => (fs.existsSync(P.shape) ? readJson(P.shape) : null)
  // 切法一经落盘(data/units.json)就固定下来,各单元的输出按它对位;要重切先删掉 data/ 目录
  const units = () => (fs.existsSync(P.units) ? readJson(P.units) : hasDataStage(id, readShapePlan()) ? planUnits(book, { max: opts.unitChars ?? UNIT_CHARS, ...unitOpts(id, book) }) : [])
  const readShapePlan = () => { try { return readJson(P.shape).plan } catch { return null } }

  /** 起一次 Codex,读它写的 out.json,check(j) → null 或理由;不过重试一次;日志里有限流字样就等 limitWait 再试,至多 limitTries 次。 */
  async function codexJson(tag, text, inFiles, check, rawFile) {
    let reason = '', limitedTries = 0
    for (let attempt = 1; attempt <= 2 + limitTries; attempt++) {
      const r = await run(tag, text, inFiles)
      addTok(r)
      const f = path.join(r.tmp, 'out.json')
      let j = null
      if (!fs.existsSync(f)) {
        try { fs.mkdirSync(path.join(WORK, 'logs'), { recursive: true }); fs.writeFileSync(path.join(WORK, 'logs', `${tag}-${attempt}.log`), String(r.log || '')) } catch {}
        const lim = LIMIT_RE.test(String(r.log || '').slice(-4000))
        reason = `codex exit ${r.code},无 out.json${lim ? '(日志里有限流 / 额度字样)' : ''}:${String(r.log || '').slice(-160).replace(/\n/g, ' ')}`
        if (lim) {
          rmTmp(r)
          if (++limitedTries >= limitTries) { stats.limited = true; log(`… ${tag} 限流 ${limitedTries} 次,停`); break }
          log(`… ${tag} 限流,等 ${Math.round(limitWait / 1000)} 秒再试(第 ${limitedTries} 次)`)
          await wait(limitWait)
          continue
        }
      } else { try { j = JSON.parse(fs.readFileSync(f, 'utf8')) } catch { reason = 'out.json 不是合法 JSON' } }
      if (j) { if (rawFile) writeJson(rawFile, j); const bad = check(j); if (!bad) return { json: j, r, attempt }; reason = bad }
      log(`… ${tag} 第 ${attempt} 次失败:${reason}`)
      rmTmp(r)
      if (attempt - limitedTries >= 2) break
    }
    return { fail: reason }
  }

  // —— shape ——
  function prepShape() {
    const input = buildShapeInput(id, { getBook })
    writeJson(P.sIn, input)
    const note = classNote(id)
    log(`shape/in.json ${sizeOf(input)} 字(章 ${input.chapters.length} · 导读 ${input.daodu.length} 段 · 引子提示 ${input.hints.speakers.length} 种)${note ? ` · ${note}` : ''}`)
    return input
  }
  async function shape({ force = false, prepOnly = false } = {}) {
    reset()
    if (!force && !prepOnly && fs.existsSync(P.shape)) { log('- shape.json 已有,跳过(--force 重写;注意会盖掉人改过的 shape)'); stats.skipped++; return done('shape') }
    prepShape()
    if (prepOnly) return 0
    let rep
    const res = await codexJson(`study-${id}-shape`, T.SHAPE, [[P.sIn, 'in.json']], (j) => { rep = sanitizeShape(j, id, book); return Object.keys(rep.shape.answers).length >= 3 ? null : '四问没答全' }, P.sRaw)
    if (res.fail) { stats.fail++; log(`✗ shape ${res.fail}`); return done('shape', [{ id: 'shape', reason: res.fail }]) }
    writeJson(P.shape, rep.shape)
    writeJson(P.sSan, { dropped: rep.dropped })
    for (const d of rep.dropped) bumpWhy(d.why.slice(0, 24))
    stats.ok++
    stats.units.shape = { sec: res.r.sec, tokens: res.r.tokens }
    const sp = rep.shape
    log(`✓ shape ${res.r.sec}s tokens=${res.r.tokens || '?'} · 卡 ${Object.keys(sp.pack.cards || {}).length} · 说话人 ${Object.keys(sp.speakers).length} · 题 ${sp.topics.length} · 概念 ${sp.concepts.length} · 路径 ${(sp.pack.paths || []).length} · 结构图 ${sp.pack.outline ? '有' : '无'} · 开的特性 ${Object.entries(sp.plan).filter(([, v]) => v.use).map(([k]) => k).join(' ')}${rep.dropped.length ? ` · 剔 / 改 ${rep.dropped.length} 处(见 shape/sanitized.json)` : ''}`)
    rmTmp(res.r)
    return done('shape')
  }

  // —— data ——
  function prepUnit(u, shp) {
    const input = buildUnitInput(id, u, { getBook, shape: shp })
    writeJson(P.dIn(u.no), input)
    return input
  }
  async function data({ units: want = null, force = false, prepOnly = false, resanitize = false } = {}) {
    reset()
    const shp = readShape()
    if (!shp && !prepOnly) { log('✗ 还没有 shape.json(先跑 shape)'); return 1 }
    if (!shp) log('· 还没有 shape.json:按这一类的默认计划装配(说话人名单、题目为空),只供看 in.json 的样子')
    const all = units()
    if (!all.length) { log(`· 这本书逐章没有要 Codex 写的件(${CLASS_NAME[cls]}:都是机算),data 步跳过`); if (!fs.existsSync(P.units)) writeJson(P.units, []); return done('data') }
    if (!fs.existsSync(P.units)) writeJson(P.units, all)
    const pick = want ? all.filter((u) => want.map(Number).includes(u.no)) : all
    if (resanitize) {
      // 不起 Codex:用存下的 data/out/<NN>.raw.json 按现在的核法重核一遍(核法改过以后用)
      for (const u of pick) {
        if (!fs.existsSync(P.dRaw(u.no))) { log(`- 单元 ${u.no} 没有 raw 输出,跳过`); stats.skipped++; continue }
        const rep = sanitizeUnit(readJson(P.dRaw(u.no)), id, u, { book, shape: shp })
        if (rep.fail) { stats.fail++; log(`✗ 单元 ${u.no} ${rep.fail}`); continue }
        writeJson(P.dOut(u.no), { unit: u.no, slices: u.slices, chapters: rep.chapters, newSpeakers: rep.newSpeakers })
        writeJson(P.dSan(u.no), { dropped: rep.dropped })
        stats.ok++
        log(`✓ 单元 ${u.no} 重核 · 剔 ${rep.dropped.length} 处`)
      }
      return done('data-resanitize')
    }
    if (prepOnly) { for (const u of pick) { const input = prepUnit(u, shp); log(`data/in/${unitNo(u.no)}.json ${sizeOf(input)} 字 · ${u.slices.map((s) => `第 ${s.ch} 章${s.part ? `(${s.part[0]}/${s.part[1]})` : ''} 段 ${s.from}–${s.to}`).join(';')} · 原文 ${u.chars} 字`) } return 0 }
    const failed = []
    const queue = [...pick]
    let streak = 0
    await Promise.all(Array.from({ length: conc }, async (_, wi) => {
      if (wi && stagger) await wait(wi * stagger)
      while (queue.length && !stats.stopped) {
        const u = queue.shift()
        const good = await (async () => {
          if (!force && fs.existsSync(P.dOut(u.no))) { log(`- 单元 ${u.no} 已有输出,跳过`); stats.skipped++; return true }
          prepUnit(u, shp)
          let rep
          const res = await codexJson(`study-${id}-data-${unitNo(u.no)}`, T.DATA, [[P.dIn(u.no), 'in.json']], (j) => { rep = sanitizeUnit(j, id, u, { book, shape: shp }); return rep.fail ? `校验不过:${rep.fail}` : null }, P.dRaw(u.no))
          if (res.fail) { stats.fail++; failed.push({ id: u.no, reason: res.fail }); log(`✗ 单元 ${u.no} ${res.fail}`); return false }
          writeJson(P.dOut(u.no), { unit: u.no, slices: u.slices, chapters: rep.chapters, newSpeakers: rep.newSpeakers })
          writeJson(P.dSan(u.no), { dropped: rep.dropped })
          for (const d of rep.dropped) bumpWhy(d.why.replace(/「.*」/g, '「…」').slice(0, 24))
          stats.ok++
          stats.units[u.no] = { sec: res.r.sec, tokens: res.r.tokens, chars: u.chars }
          const n = (k) => Object.values(rep.chapters).reduce((a, r) => a + (k === 'marks' ? Object.keys(r.marks || {}).length : k === 'steps' ? (r.skeleton?.steps || []).length : (r[k] || []).length), 0)
          log(`✓ 单元 ${u.no} ${res.r.sec}s tokens=${res.r.tokens || '?'} · 标记 ${n('marks')} 段 · 骨架步 ${n('steps')} · 题 ${n('topics')} · 名句 ${n('recite')}${rep.dropped.length ? ` · 剔 ${rep.dropped.length} 处` : ''}${res.attempt > 1 ? ' [重试后]' : ''}`)
          rmTmp(res.r)
          return true
        })()
        streak = good ? 0 : streak + 1
        if ((streak >= STOP_AFTER || stats.limited) && !stats.stopped) { stats.stopped = true; log(`\n✗ ${stats.limited ? '限流重试用完' : `连续 ${STOP_AFTER} 个单元失败`},停止派新单元;正在跑的跑完即退出。`) }
      }
    }))
    const ff = path.join(WORK, 'data/codex-failed.json')
    if (failed.length) writeJson(ff, failed); else if (fs.existsSync(ff)) fs.rmSync(ff)
    return done('data', failed)
  }
  function readUnitOuts() {
    const all = units()
    const missing = all.filter((u) => !fs.existsSync(P.dOut(u.no))).map((u) => u.no)
    return { outs: all.filter((u) => fs.existsSync(P.dOut(u.no))).map((u) => readJson(P.dOut(u.no))), missing, total: all.length }
  }

  // —— book ——
  async function bookStage({ force = false, prepOnly = false, noCodex = false } = {}) {
    reset()
    const shp = readShape()
    if (!shp) { log('✗ 还没有 shape.json(先跑 shape)'); return 1 }
    const { outs, missing } = readUnitOuts()
    if (missing.length) { log(`✗ 单元 ${missing.join('、')} 还没有输出(先跑 data)`); return 1 }
    if (!force && !prepOnly && fs.existsSync(P.bOut)) { log('- book/out.json 已有,跳过(--force 重写)'); stats.skipped++; return done('book') }
    const merged = mergeUnits(outs)
    const { input, echoes, need } = buildBookInput(id, { book, shape: shp, merged })
    writeJson(P.bIn, input)
    log(`book/in.json ${sizeOf(input)} 字 · 重出句候选 ${echoes.length} · 要补论点的长章 ${input.thesisNeeded.length}`)
    if (prepOnly) return 0
    if (!need || noCodex) { writeJson(P.bOut, { xrefs: [], thesis: {}, codex: false }); log(need ? '· --no-codex:只出机算部分' : '· 没有要通观全书才写得出的东西,不起 Codex'); stats.ok++; return done('book') }
    let rep
    const res = await codexJson(`study-${id}-book`, T.BOOK, [[P.bIn, 'in.json']], (j) => { rep = sanitizeBook(j, { echoes, thesisNeeded: input.thesisNeeded }); return null }, P.bRaw)
    if (res.fail) { stats.fail++; log(`✗ book ${res.fail}`); return done('book', [{ id: 'book', reason: res.fail }]) }
    writeJson(P.bOut, { xrefs: rep.xrefs, thesis: rep.thesis, codex: true, dropped: rep.dropped })
    stats.ok++
    stats.units.book = { sec: res.r.sec, tokens: res.r.tokens }
    log(`✓ book ${res.r.sec}s tokens=${res.r.tokens || '?'} · 互指 ${rep.xrefs.length}/${echoes.length} · 补论点 ${Object.keys(rep.thesis).length}/${input.thesisNeeded.length}${rep.dropped.length ? ` · 剔 ${rep.dropped.length}` : ''}`)
    rmTmp(res.r)
    return done('book')
  }
  return { id, cls, WORK, paths: P, stats, content: book, units, prepShape, shape, data, bookStage, readShape, readUnitOuts }
}

// 估算用的经验数(第一轮 38 本实测)
export const TOKENS_PER_UNIT = 34000
export const TOKENS_SHAPE_ONLY = 40000
/** 估算:每本书的单元数与 token(不起 Codex、不写盘)。 */
export function estimate(ids = Object.keys(CLASS_OF), { getBook = defaultGetBook } = {}) {
  return ids.map((id) => {
    const book = getBook(id)
    if (!book) return { id, missing: true }
    const us = hasDataStage(id) ? planUnits(book, unitOpts(id, book)) : []
    const chars = book.chapters.reduce((a, c) => a + chapterChars(c), 0)
    const tChars = book.chapters.reduce((a, c) => a + c.segs.reduce((x, s) => x + len(s.t || ''), 0), 0)
    // 实测(第一轮 38 本,10.49M token / 288 单元):单元平均 3.4 万 token(shape 与 book 两步含在内,按单元摊)。
    // 没有 data 步的书(命理)只跑 shape ≈ 4 万。
    const tokens = us.length ? Math.round(us.length * TOKENS_PER_UNIT) : TOKENS_SHAPE_ONLY
    return { id, title: titleOf(id), cls: CLASS_OF[id], chapters: book.chapters.length, chars, tChars, units: us.length, split: us.filter((s0) => s0.slices.some((x) => x.part)).length, tokens }
  })
}

// ───────────────────────── 入口 ─────────────────────────
const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
if (IS_MAIN) {
  const argv = process.argv.slice(2)
  const VAL = ['--units', '--concurrency', '--work']
  const pos = argv.filter((a, i) => !a.startsWith('--') && !VAL.includes(argv[i - 1]))
  const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d }
  if (argv.includes('--estimate')) {
    const rows = estimate(pos.length ? pos : undefined)
    for (const r of rows) console.log(r.missing ? `${r.id}\t(清单里没有)` : `${r.cls}\t${r.id}\t${r.title}\t章 ${r.chapters}\t原文 ${r.chars}\t译文 ${r.tChars}\t单元 ${r.units}${r.split ? `(长章分段 ${r.split})` : ''}\t估 ${(r.tokens / 1e4).toFixed(0)} 万`)
    const tot = rows.filter((r) => !r.missing).reduce((a, r) => a + r.tokens, 0)
    console.log(`合计\t${rows.filter((r) => !r.missing).length} 本\t单元 ${rows.reduce((a, r) => a + (r.units || 0), 0)}\t估 ${(tot / 1e4).toFixed(0)} 万 token ≈ ${(tot / 6e5).toFixed(1)}–${(tot / 5e5).toFixed(1)} 个周额度点`)
    process.exit(0)
  }
  const [id, stage] = pos
  if (!id || !['shape', 'data', 'book'].includes(stage)) {
    console.error('用法:node scripts/desk/study-codex.mjs <书id> <shape|data|book> [--force] [--prep-only] [--units 1,3] [--concurrency 1] [--resanitize] [--no-codex] [--work DIR]\n      node scripts/desk/study-codex.mjs --estimate [书id…]')
    process.exit(1)
  }
  const FORCE = argv.includes('--force'), PREP = argv.includes('--prep-only')
  let code
  try {
    const R = createRunner(id, { work: opt('work') ? path.resolve(opt('work')) : undefined, concurrency: Number(opt('concurrency', 1)) })
    fs.mkdirSync(R.WORK, { recursive: true })
    if (stage === 'shape') code = await R.shape({ force: FORCE, prepOnly: PREP })
    else if (stage === 'data') code = await R.data({ units: opt('units') ? opt('units').split(',') : null, force: FORCE, prepOnly: PREP, resanitize: argv.includes('--resanitize') })
    else code = await R.bookStage({ force: FORCE, prepOnly: PREP, noCodex: argv.includes('--no-codex') })
  } catch (e) { console.error(`✗ ${e.message}`); code = 1 }
  process.exit(code)
}
