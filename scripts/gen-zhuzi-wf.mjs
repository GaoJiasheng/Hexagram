// 生成诸子译注延并发 workflow 脚本(一次性)。读 9 部 classics 取章/段数,>55 段的章切 ≤45 段区间。
// 产出: scripts/.zhuzi-translate-wf.js  (再用 Workflow({scriptPath}) 跑)。输出单元 shape 与 assemble-newtexts.mjs 一致。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const BOOKS = [
  ['fa', 'hanfeizi'], ['fa', 'shangjunshu'], ['fa', 'shenzi'], ['fa', 'yinwenzi'], ['mo', 'mozi'],
  ['bing', 'sunzi'], ['bing', 'wuzi'], ['bing', 'simafa'], ['bing', 'weiliaozi'], ['bing', 'sanlue'], ['bing', 'liutao'],
  ['zong', 'guiguzi'], ['zong', 'zhanguoce'],
  ['zhongyi', 'suwen'], ['zhongyi', 'lingshu'], ['zhongyi', 'shanghanlun'], ['zhongyi', 'bencaojing'], ['zhongyi', 'jinkui'], ['zhongyi', 'nanjing'],
  ['moulue', 'luozhijing'], ['moulue', 'rongkujian'], ['moulue', 'quanmou'], ['moulue', 'taohuishu'], ['moulue', 'zhixue'],
  ['moulue', 'changduanjing'], ['moulue', 'caigentan'], ['moulue', 'weiluyehua'], ['moulue', 'xiaochuangyouji'],
  ['bing', 'weigongwendui'],
  ['dao', 'zhuangzi-waipian'], ['dao', 'zhuangzi-zapian'], ['dao', 'liezi'], ['dao', 'wenzi'], ['dao', 'huangting'],
  ['fo', 'yijiaojing'], ['fo', 'badaren'], ['fo', 'amituojing'], ['fo', 'xinxinming'], ['fo', 'zhengdaoge'], ['fo', 'weimojie'],
  ['xin', 'daxuewen'],
  ['ru', 'xunzi'], ['ru', 'yanshi'], ['ru', 'jinsilu'], ['ru', 'shijing'],
  ['dao', 'wuzhenpian'],
  // 诗词曲三组(二十四期)。唐诗按七类分章、章内以《诗题》段分首(同诗经/长短经);
  // 宋词元曲一首即一章。作业标准见 docs/poetry-production-standard.md。
  ['tangshi', 'tangshi300'], ['songci', 'songci300'], ['yuanqu', 'yuanqu'],
  // 古文研读(集部第四组,2026-10-01 T6):《古文观止》一篇一章,散文/骈文/史传,文章学视角。
  ['guwen', 'guwenguanzhi'], ['guwen', 'kewen'],
  // 观数(命理学,2026-09-19 立项)。四部底本见 scripts/corpus/mingli.config.mjs;守【研习不断命】铁律。
  ['mingli', 'yuanhai'], ['mingli', 'zhenquan'], ['mingli', 'ditiansui'], ['mingli', 'qiongtong'],
  ['mingli', 'sanming'], ['mingli', 'wuxingdayi'], ['mingli', 'lixuzhong'], ['mingli', 'luoluzi'], ['mingli', 'yuzhao'],
  // 2026-12 扩书(docs/mingli-expansion-2026-12.md):八字两本 + 卜筮两本 + 紫微一本
  // 新书五部(2026-12-23):底本已接,译完才上架;象山是白文,连断句一起做
  ['ru', 'liji'], ['fo', 'baiyujing'], ['xin', 'xiangshan'], ['fa', 'guanzi'], ['dao', 'baopuzi'],
  // 蒙学(观蒙,2026-12-23 立):九部童蒙读物,红线见 TIELU_MENG
  ['meng', 'sanzijing'], ['meng', 'baijiaxing'], ['meng', 'qianziwen'], ['meng', 'dizigui'], ['meng', 'zengguang'],
  ['meng', 'shenglvqimeng'], ['meng', 'liwengduiyun'], ['meng', 'youxueqionglin'], ['meng', 'longwenbianying'],
  // 史部(观史,2026-12-25 立):史记选 24 篇,红线见 TIELU_SHIBU
  ['shi', 'shiji'],
  ['mingli', 'shenfeng'], ['mingli', 'tanyuan'], ['mingli', 'zengshan'], ['mingli', 'meihua'], ['mingli', 'ziwei'],
]
const ONLY = process.argv[2]          // 可选:只为某 slug 或某 corpus 生成(逗号可多选,如 liutao,jinkui)
// 可选:--models=<译>,<校>(如 --models=opus,sonnet)。不给则两段都继承主会话模型(原行为)。
// owner 2026-09-19:大批量内容生产时分摊用量——翻译要质量用 opus,校对是核对型的活用 sonnet。
const MODELS_ARG = (process.argv.find((a) => a.startsWith('--models=')) || '').slice('--models='.length)
const [MODEL_T, MODEL_V] = MODELS_ARG ? MODELS_ARG.split(',') : []
const ONLY_SET = ONLY ? new Set(ONLY.split(',')) : null
const SEL = ONLY_SET ? BOOKS.filter(([c, s]) => ONLY_SET.has(s) || ONLY_SET.has(c)) : BOOKS
// 四库白文(无标点)的书:译注代理须先断句,产出 punctuated(见 scripts/lib/punct-layer.mjs 的硬不变式)
const PUNCT_BOOKS = new Set(['sanming', 'lixuzhong', 'yuzhao', 'xiangshan'])
const SPLIT = 50 // 单元最大段;>55 段的章按此切片
// 可选:--chapters=4,7 只为这几章生成(补译/重译用;须与单个 slug 连用)
const CH_ARG = (process.argv.find((a) => a.startsWith('--chapters=')) || '').slice('--chapters='.length)
const CH_SET = CH_ARG ? new Set(CH_ARG.split(',').map(Number)) : null
// 可选:--units=57:50,57:300,58:50 只生成这几个切片(章号:起始段;补跑错位切片用,装配须带 --merge)
const UN_ARG = (process.argv.find((a) => a.startsWith('--units=')) || '').slice('--units='.length)
const UN_SET = UN_ARG ? new Set(UN_ARG.split(',')) : null
// 可选:--bundle=3200 小篇合包(2026-09-21):相邻的短章(单章 ≤55 段)攒到约 N 字/≤50 段/≤12 篇交给**一个**代理,
// 产出后在 workflow 里按篇拆回普通单元,装配器无感。为三命通会卷六(150 篇、每篇两百来字)而设——
// 一篇一个代理时,每个代理的固定开销(系统提示 + CLAUDE.md)远大于正文,合包省掉约八成。
const BUNDLE = Number((process.argv.find((a) => a.startsWith('--bundle=')) || '').slice('--bundle='.length)) || 0
// 可选:--maxchars=3500 按字数切片(2026-12-23):礼记、抱朴子一篇动辄七八千字而不足 55 段,整篇压给一个代理译文会越写越粗
const MAXC = Number((process.argv.find((a) => a.startsWith('--maxchars=')) || '').slice('--maxchars='.length)) || 0
const slicesOf = (c) => {
  const out = []
  let s = 0, size = 0
  const total = c.paragraphs.reduce((a, p) => a + p.original.length, 0)
  const cap = MAXC && total > MAXC ? total / Math.ceil(total / MAXC) : Infinity   // 均分,免得末片只剩一两段
  c.paragraphs.forEach((p, i) => {
    if (i > s && (i - s >= SPLIT || size + p.original.length / 2 > cap)) { out.push([s, i]); s = i; size = 0 }
    size += p.original.length
  })
  out.push([s, c.paragraphs.length])
  // 碎尾巴并回前一片
  const last = out[out.length - 1]
  if (out.length > 1 && size < 800 && last[1] - out[out.length - 2][0] <= SPLIT + 15) { out[out.length - 2][1] = last[1]; out.pop() }
  return out
}
const units = []
// 切片首末段的开头几个字:写进提示语当**锚**。只说「下标 50 到 99」时,个别代理按 1 起理解,整片译文错一段
// (2026-09-19 渊海第 57/58 篇、穷通第 7 章共 4 个切片中招);给了锚就没有歧义。
const headOf = (c, i) => [...(c.paragraphs[i]?.original || '')].slice(0, 12).join('')
// 本片段的原文直接排进提示语(2026-09-19):此前让代理自己 Read 整本 classics json(三命通会 1.8MB),
// 每个代理光翻文件就要十几万 token。内嵌后拿到的就是要译的这几十段。
const parasOf = (c, from, to) => c.paragraphs.slice(from, to + 1).map((p, k) =>
  `[${from + k}] ${p.original}` + (p.pillars ? '〔命例段:四柱 ' + p.pillars.join(' ') + ',留空不译〕' : '')).join('\n')
for (const [corpus, slug] of SEL) {
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`), 'utf8'))
  for (const c of book.chapters) {
    if (CH_SET && !CH_SET.has(c.no)) continue
    const n = c.paragraphs.length
    const title = c.title || `第${c.no}章`
    const over = MAXC && c.paragraphs.reduce((a, p) => a + p.original.length, 0) > MAXC
    if (over) {
      for (const [s, e] of slicesOf(c)) units.push({ corpus, book: slug, no: c.no, title, start: s, end: e - 1, yanyi: s === 0, punct: PUNCT_BOOKS.has(slug), head: headOf(c, s), tail: headOf(c, e - 1), paras: parasOf(c, s, e - 1) })
    } else if (n <= 55) {
      units.push({ corpus, book: slug, no: c.no, title, start: 0, end: n - 1, yanyi: true, punct: PUNCT_BOOKS.has(slug), head: headOf(c, 0), tail: headOf(c, n - 1), paras: parasOf(c, 0, n - 1), _c: c })
    } else {
      for (let s = 0; s < n; s += SPLIT) {
        units.push({ corpus, book: slug, no: c.no, title, start: s, end: Math.min(s + SPLIT, n) - 1, yanyi: s === 0, punct: PUNCT_BOOKS.has(slug), head: headOf(c, s), tail: headOf(c, Math.min(s + SPLIT, n) - 1), paras: parasOf(c, s, Math.min(s + SPLIT, n) - 1) })
      }
    }
  }
}

// 小篇合包:把相邻的整章单元(带 _c)并成一个 bundle 单元。段下标在包内连续编号,〔篇〕标记行只是分界、不是原文。
if (BUNDLE) {
  const out = []
  let cur = null
  const flush = () => {
    if (!cur) return
    if (cur.parts.length === 1) { out.push(cur.parts[0].u) } else {
      let o = 0
      const lines = []
      for (const p of cur.parts) {
        lines.push('〔第 ' + (lines.filter((l) => l.startsWith('〔第')).length + 1) + ' 篇:《' + p.u.title + '》,共 ' + p.n + ' 段〕')
        p.u._c.paragraphs.forEach((para, k) => lines.push(`[${o + k}] ${para.original}` + (para.pillars ? '〔命例段:四柱 ' + para.pillars.join(' ') + ',留空不译〕' : '')))
        o += p.n
      }
      const first = cur.parts[0].u, last = cur.parts[cur.parts.length - 1].u
      out.push({ corpus: first.corpus, book: first.book, no: first.no, title: first.title + ' 等 ' + cur.parts.length + ' 篇', start: 0, end: o - 1, yanyi: true, punct: first.punct,
        head: first.head, tail: last.tail, paras: lines.join('\n'), parts: cur.parts.map((p) => ({ no: p.u.no, title: p.u.title, n: p.n })) })
    }
    cur = null
  }
  for (const u of units) {
    if (!u._c) { flush(); out.push(u); continue }
    const n = u.end + 1
    const chars = u._c.paragraphs.reduce((a, p) => a + p.original.length, 0)
    if (cur && (cur.book !== u.book || cur.chars + chars > BUNDLE || cur.paras + n > 50 || cur.parts.length >= 12)) flush()
    if (chars > BUNDLE) { flush(); out.push(u); continue }
    cur ??= { book: u.book, chars: 0, paras: 0, parts: [] }
    cur.parts.push({ u, n }); cur.chars += chars; cur.paras += n
  }
  flush()
  units.length = 0; units.push(...out)
}
for (const u of units) delete u._c

if (UN_SET) { for (let i = units.length - 1; i >= 0; i--) if (!UN_SET.has(`${units[i].no}:${units[i].start}`)) units.splice(i, 1) }

const script = `export const meta = {
  name: 'zhuzi-translate',
  description: '诸子九书(法/墨/兵/纵横)译注延 并发翻译+校验',
  phases: [
    { title: 'Translate', detail: '逐章/片 译文+注疏+延伸' },
    { title: 'Verify', detail: '忠实性+格式+思想史铁律校正' },
  ],
}

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['translations', 'zhushi', 'yanyi'],
  properties: {
    translations: { type: 'array', items: { type: 'string' } },
    punctuated: { type: 'array', items: { type: 'string' } },   // 仅四库白文:断句本,与 translations 同长同序
    zhushi: { type: 'object', additionalProperties: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['term', 'note'],
      properties: { term: { type: 'string' }, reading: { type: 'string' }, note: { type: 'string' } } } } },
    yanyi: { type: 'array', items: { type: 'string' } },
  },
}

const UNITS = ${JSON.stringify(units, null, 0)}

const CN = { hanfeizi: '韩非子', shangjunshu: '商君书', shenzi: '慎子', yinwenzi: '尹文子', wenzi: '文子', mozi: '墨子', sunzi: '孙子兵法', wuzi: '吴子', simafa: '司马法', weiliaozi: '尉缭子', sanlue: '三略', guiguzi: '鬼谷子', zhanguoce: '战国策', suwen: '黄帝内经·素问', lingshu: '黄帝内经·灵枢', shanghanlun: '伤寒论', bencaojing: '神农本草经', luozhijing: '罗织经', rongkujian: '小人经', quanmou: '权谋术', taohuishu: '韬晦术', zhixue: '止学', liutao: '六韬', jinkui: '金匮要略', nanjing: '难经', 'zhuangzi-waipian': '庄子外篇', 'zhuangzi-zapian': '庄子杂篇', liezi: '列子', yijiaojing: '佛遗教经', badaren: '八大人觉经', amituojing: '阿弥陀经', xinxinming: '信心铭', zhengdaoge: '永嘉证道歌', daxuewen: '大学问', xunzi: '荀子', yanshi: '颜氏家训', jinsilu: '近思录', weimojie: '维摩诘经', huangting: '黄庭内景经', shijing: '诗经', wuzhenpian: '悟真篇',
  changduanjing: '长短经', caigentan: '菜根谭', weiluyehua: '围炉夜话', xiaochuangyouji: '小窗幽记', weigongwendui: '李卫公问对',
  tangshi300: '唐诗三百首', songci300: '宋词三百首', yuanqu: '元曲选', guwenguanzhi: '古文观止', kewen: '课本古文补编',
  yuanhai: '渊海子平', zhenquan: '子平真诠', ditiansui: '滴天髓阐微', qiongtong: '穷通宝鉴',
  sanming: '三命通会', wuxingdayi: '五行大义', lixuzhong: '李虚中命书', luoluzi: '珞琭子三命消息赋', yuzhao: '玉照定真经',
  shenfeng: '神峰通考', tanyuan: '命理探原', zengshan: '增删卜易', meihua: '梅花易数', ziwei: '紫微斗数全书',
  liji: '礼记', baiyujing: '百喻经', xiangshan: '象山语录', guanzi: '管子', baopuzi: '抱朴子内篇',
  sanzijing: '三字经', baijiaxing: '百家姓', qianziwen: '千字文', dizigui: '弟子规', zengguang: '增广贤文', shenglvqimeng: '声律启蒙', liwengduiyun: '笠翁对韵', youxueqionglin: '幼学琼林', longwenbianying: '龙文鞭影',
  shiji: '史记' }
const REF = {
  shi: '裴骃《集解》、司马贞《索隐》、张守节《正义》三家注,梁玉绳《史记志疑》,泷川资言《史记会注考证》;可与《左传》《战国策》《汉书》互证',
  fa: '陈奇猷《韩非子集释》、王先慎《韩非子集解》、蒋礼鸿《商君书锥指》',
  mo: '孙诒让《墨子间诂》、吴毓江《墨子校注》',
  bing: '曹操等十一家注《孙子》、施子美《武经七书讲义》',
  zong: '许富宏《鬼谷子集校集注》、俞棪《鬼谷子新注》',
  zhongyi: '王冰次注《素问》、张介宾《类经》、张志聪《黄帝内经集注》;成无己《注解伤寒论》;孙星衍辑《神农本草经》',
  moulue: '伪书 5 部真伪考辨(百度百科/维基/腾讯短史记等,无可靠古注);真书 4 部:《四库全书总目》(长短经)、通行注本与作者生平考(菜根谭/围炉夜话/小窗幽记)',
  dao: '郭象《庄子注》、成玄英《庄子疏》、王先谦《庄子集解》、郭庆藩《庄子集释》;张湛《列子注》',
  fo: '鸠摩罗什译本;天亲《佛遗教经论》、智旭《阿弥陀经要解》、丁福保《佛学大辞典》;禅宗灯录',
  xin: '陈荣捷《王阳明传习录详注集评》、邓艾民《传习录注疏》;《王文成公全书》',
  ru: '王先谦《荀子集解》、梁启雄《荀子简释》;王利器《颜氏家训集解》;江永/茅星来《近思录集注》、叶采《近思录集解》',
  tangshi: '清·蘅塘退士原选;喻守真《唐诗三百首详析》、金性尧《唐诗三百首新注》、《全唐诗》',
  songci: '朱孝臧原选;唐圭璋《宋词三百首笺注》、龙榆生《唐宋词格律》、《全宋词》',
  yuanqu: '隋树森《全元散曲》、王季思《元散曲选注》、《太平乐府》《阳春白雪》',
  guwen: '吴楚材、吴调侯原评(本站底本已剔,可参其意);杜预《左传》注、韦昭《国语》注、裴骃/司马贞/张守节《史记》三家注、李善《文选》注、各家文集通行注本',
  // 命理三家(旺衰/格局/调候)原注家;不得引用徐乐吾、韦千里、袁树珊等民国以后人的评注(版权与站规双重考量)。
  mingli: '任铁樵(《滴天髓阐微》)、沈孝瞻(《子平真诠》)、余春台(《穷通宝鉴》整理);不得引用徐乐吾、韦千里、袁树珊等民国以后人的评注',
  meng: '王相《三字经训诂》《百家姓考略》、汪啸尹、孙谦益《千字文释义》;《论语》(弟子规所本);典故各查其出处(正史、《世说新语》《蒙求》《太平御览》等)',
}
const TIELU = '【铁律·思想史视角】诸子取思想史与文献研习视角:译文平实直译字面义,如实呈现其说(法家之严刻、纵横之机变照译不讳),但不作现代政治影射、不作厚黑/权术/帝王术教程式发挥、不借古讽今、不下现实政治褒贬;注疏作字词名物训诂,延伸讲思想/人物/源流。'
const TIELU_YI = '【铁律·研习不诊疗】中医典籍取医学史与文献研习视角:译文平实直译经文字面义(含本草经/伤寒论原文里的主治、方剂,属原典照译,非医嘱);但注疏与延伸一律不作诊疗、不述方药功效用法用量宜忌、不下病症/疗效断语、不教自我诊断施治或养生导引;注疏作字词名物术语训诂,延伸讲医学史、人物(扁鹊/仓公/华佗/张仲景/皇甫谧/孙思邈/李时珍等)、学派源流、概念思想史(阴阳五行入医、藏象、运气)。内容为古籍研习、非医疗建议。'
const TIELU_FO = '【铁律·研习不宣化】释典取义理与文献研习视角:译文平实直译经文字面义(含极乐庄严、念佛往生、戒律因果等,属原典照译);但注疏与延伸一律不作信仰劝化、不下吉凶/果报/往生承诺断语、不劝人皈信修持奉诵;注疏作名相(般若/涅槃/陀罗尼/四谛/五阴/三十二相等)、人名、典故训诂(0–4 条/段、≤40 字、无 ref),延伸讲经典译史、宗派源流、义理思想(禅宗顿悟、净土、戒学)。内容为佛典研习、非宗教宣化。'
const TIELU_DAO = '【铁律·道家研习】道藏典籍取思想史与文献研习视角:译文平实直译字面义,寓言人名/地名/物名(鲲鹏/河伯/北海若/庖丁/愚公/夸父/纪昌等)保留,注疏释之;但不作宗教信仰宣化、不下吉凶/福报/成仙断语、不演绎内丹工法或养生导引术;注疏作字词名物训诂(0–4 条/段、≤40 字、无 ref,模块不互链),延伸讲义理/寓言/思想源流/学派流变,如实呈现(列子今本经魏晋缀辑、真伪存疑须如实点出)。'
const TIELU_MOU = '【铁律·伪书批判】本组为《天下无谋》托名谋略书,学界多判为后世托名或现代伪作(罗织经更被揭为今人伪造)。译文平实直译其字面义,如实呈现其权术、构陷、厚黑之说以见其面目;但**注疏作字词训诂、延伸取文献批判与思想史视角**(讲此书何时出现、为何托名古人、映照何种世态人心、与真史/真人著作不合之处),**绝不作处世权术/厚黑/构陷之教程、不教人施用、不为其术张目、不下「高明」之褒**;延伸须点出真伪存疑。内容为伪书现象与文献研究,非处世指南。'
// 谋略组扩书(真书,与上面 5 部伪书性质不同,不作「伪书批判」框注):长短经(反经)取思想史/治国用人视角,
// 菜根谭/围炉夜话/小窗幽记(清言三书)取处世智慧文献研习视角。二者均不作现代权术施用教程。
const TIELU_MOU_ZHEN_CHANGDUAN = '【铁律·真书·思想史研习】《长短经》(反经)为唐赵蕤真实著作(非托名伪书),《四库全书总目》详载源流,与本组其余 5 部伪书性质不同,不作「托名伪书」框注。译文平实直译其识人用人、治乱兴亡、兵权奇正之说;注疏作字词名物训诂,延伸取思想史与文献源流视角(讲赵蕤生平、此篇论旨、与《战国策》纵横家渊源、后世评价),**不作现代政治/职场权术施用教程、不借古讽今、不下现实政治褒贬**。'
const TIELU_MOU_ZHEN_QINGYAN = '【铁律·真书·处世智慧研习】本书为真实古籍(非托名伪书),与本组其余 5 部伪书性质不同,不作「托名伪书」框注。译文平实直译其处世格言;注疏作字词训诂,延伸取思想史与文献研习视角(讲作者生平、格言旨趣、儒释道思想渊源),**不作成功学/心灵鸡汤式过度引申、不作处世权术教程,存其温厚劝世本色**。'
// 观数(命理学,2026-09-19 立项)。铁律文本原样使用(owner 派工原文,常量名 TIELU_MINGLI)。
const TIELU_MINGLI = '【铁律·研习不断命】本组是命理典籍的文献研读,不是算命。①译文:原典里的断语(此造必贵、主刑克、寿夭贫富等)一律照译,不删不讳、不加强也不软化;②注疏:只作字词训诂与术语解释(十神、格局、用神、通根、透干等术语释义),不评判命例中人的吉凶,不补充原文没有的断语;③延伸:讲这一章在命理学说史上的位置、与他书(渊海子平/子平真诠/滴天髓/穷通宝鉴/三命通会)的异同、术语源流,可如实指出此说无从验证或诸家分歧;绝不教读者拿去给自己或他人断命,不出现「你可据此判断自己……」式的套用指引,不下任何预测性断语;④真伪与底本如实交代(《滴天髓》原文托名京图、刘基,实际作者不可考;《栏江网》撰人不详;《梅花易数》旧题邵雍、一般认为明人编;《紫微斗数全书》旧题陈希夷、明清间成书);⑤卜筮书(《增删卜易》六爻纳甲、《梅花易数》)与紫微斗数同守此律(研习不断卦):原典的卦例、占验、断语照录照译;我方文字只讲书里怎么起卦/安星、怎么断、依据什么,可指出诸家分歧与无从验证之处,书中占验故事如实标为「书中所载」、不作灵验背书;绝不替读者起卦断事、不教趋避、不出「遇事可如此一占」式的套用指引。'
// 诗词曲三组(集部)。与经子诸组最大的不同:它们不讲道理,不能照「义理—训诂」那套写。
// 作业标准 docs/poetry-production-standard.md,红线第一条是**不作心灵鸡汤、不作励志格言**。
const TIELU_SHI = '【铁律·诗词曲研习】唐诗/宋词/元曲取文学与文献研习视角。'
  + '译文:**一句对一句**,不重组、不合并、不添意(原文四句译文四句);**保留意象,不作解释**'
  + '——「感时花溅泪」译作「感伤时局,看花也落泪」即止,绝不续写「表达了诗人深沉的爱国情怀」那半截(那是延伸层的事);'
  + '典故照直译出、考释放注疏(「庄生晓梦迷蝴蝶」译「庄周清晨梦中梦见自己化为蝴蝶」,不在译文里塞「用《庄子·齐物论》典」);'
  + '歧解取通行说、分歧写进注疏,不在译文里骑墙。'
  + '注疏:只注**读不懂的**(僻字、通假、专名、典故、名物、格律术语),**不注情感、不注主旨**;每条 ≤40 字、term 须原文精确子串、无 ref。'
  + '延伸:讲创作本事(须分清史实与传说,相传者标「相传」)、意象源流(「杨柳」何以关送别)、声律安排、后世化用、同题异作对读。'
  + '**⛔ 全程不作心灵鸡汤、不作励志格言、不作人生启示与处世哲理发挥**(给诗写「人生启示」比译错一个字更糟);'
  + '不把作者生平当诗意的唯一解;不作现实影射(边塞诗不读成当代国际关系);不把传说当史实。'
// 古文(集部,2026-10-01 T6)。与诗词曲同属文学研习,但它是散文:讲清楚这篇说了什么事、怎么说的(章法/句法/对仗/用典),
// 史传文按史事训读,不作现代政治影射;论说文如实呈现其主张(韩愈《原道》辟佛老、苏洵《六国论》等),不替古人站队。
const TIELU_WEN = '【铁律·古文研习】古文取文章学与文献研习视角。'
  + '译文:**一段对一段,句意对句意**,不缩写、不合并、不臆补;骈文(滕王阁序/北山移文/阿房宫赋)的对仗句译文也两两对着译,保留意象与铺陈,不把四六句压成一句大白话;'
  + '典故直译出字面、考释放注疏(「冯唐易老,李广难封」译「冯唐容易老去,李广难得封侯」,不在译文里塞「用《汉书》典」);'
  + '「之乎者也」语气词照语气译出;称谓、官名、地名、年号照直译,注疏释之;歧解取通行说、分歧写进注疏。'
  + '注疏:只注**读不懂的**(僻字、通假、专名、典故、名物、职官、地理、文体术语),**不注情感、不注主旨**;每条 ≤40 字、term 须原文精确子串、无 ref。'
  + '延伸:讲作者与写作本事(须分清史实与传说,相传者标「相传」)、文体(记/序/书/表/说/论/铭/赋/祭文各自的体例)、章法与名句、后世评价与流传(哪几句成了成语);'
  + '史传类(左传/国语/战国策/史记)延伸讲史事背景与叙事笔法,**不作现代政治影射**;论说类如实呈现其立场,不替古人站队、不作今日是非评判。'
  + '**⛔ 全程不作心灵鸡汤、不作励志格言、不作人生启示与处世哲理发挥**(给《岳阳楼记》写「职场启示」比译错一个字更糟);不把作者生平当文意的唯一解;不把传说当史实。'
// 蒙学(2026-12-23):教育史与文献视角。最容易犯的两样错——写成国学鸡汤,或替旧规矩辩护。
const TIELU_SHIBU = '【铁律·史部】取史学与文献研习视角。译文按史事直译:补出省略的主语与人名所指,但不添情节、不替人物加心理;官名爵名、地名、人名照原字,译文里不加括注。**古今异义、通假(倍=背、蚤=早、信=伸、见=现、乡=向)照文义译准。** 注疏注官制、今地(只写有把握的省市县)、人物关系、年月(可括注公元)、名物、通假;有异说写「一说」。延伸 1–2 段讲这一篇的写法、史料来源(与《左传》《战国策》《汉书》的异同)、史公的态度与后世争议。**不作现代政治影射、不作权术教程、不作成功学与励志发挥**;史公的判断归史公,原文与他书年月不合处照原文译、注疏点出。'
const TIELU_MENG = '【铁律·蒙学研习】蒙学取教育史与文献研习视角:讲这部书教学童什么、怎么教、典故出自哪里,**不作国学鸡汤、不作励志格言、不劝读者或今天的孩子照做**。'
  + '译文:一段对一段、一句对一句,平实直译;韵文不必译成韵文;对偶句两两对着译;典故照直译出、出处与人事放注疏。'
  + '三纲、夫为妻纲、女德、体罚(「挞无怨」)、宿命与轻贱妇女的俗谚一律照译,不删不讳、不软化;延伸如实说明那是什么时代的什么规矩,**不美化、不辩护,也不拿今天的话去骂**。'
  + '注疏:只注读不懂的(僻字、专名、典故、名物、称谓、职官),每条 ≤40 字、term 须原文精确子串、无 ref;典故须写出是谁的什么事,拿不准出处的写「出处待考」,不凭记忆编。'
  + '延伸:讲成书与撰人(有异说的如实说)、在塾中的用法、所涉典故与制度、后来进了俗语的句子;传说标「相传」。'
// 新书五部(2026-12-23)的分书规矩:参考注本按书给(组里的 REF 是给旧书写的,不对口)
const NEW5 = {
  liji: ' 参郑玄注、孔颖达《礼记正义》、孙希旦《礼记集解》、朱彬《礼记训纂》。礼制思想史与文献视角:器物、服制、丧祭仪节、职官照译,注疏点明是何物何制;郑、孔与后人说法不一处译文取主流一解、注疏写「一说」;男女、尊卑、丧服等差照译照注,不美化不辩护、不作现代礼仪或育儿教程;延伸讲该篇成篇年代的诸说、与《仪礼》《荀子》等书的关系。',
  baiyujing: ' 参大正藏本与通行校注。一则两段(故事、寓意):故事照实译,保留其笑话味而不添枝节;寓意段照译佛家说法,注疏释名相(外道、无常、布施、持戒等)与音译词;延伸讲这则譬喻讲的是哪一种糊涂、譬喻文学的体例或后来的流传,**不作劝善鸡汤、不宣化、不下果报断语**。中古汉语口语词(如「便」「即」「都」「何以」类虚词,「将无」「正尔」)按当时用法译。',
  xiangshan: ' 参《象山先生全集》与《宋元学案·象山学案》。宋代讲学口语照译成今天的话,不改成文言腔也不添议论;师弟子问答分清谁问谁答;所引《论语》《孟子》《易》《书》等语注疏点明出处;人名字号(晦翁、元晦、伯敏、敏求等)注明是谁;朱陆异同如实讲,不替哪一边判输赢;心学思想史视角,不作鸡汤。断句时语录里的「先生云」「某」「曰」与引文起讫要分清。',
  guanzi: ' 参旧题房玄龄(或以为尹知章)注、戴望《管子校正》、郭沫若等《管子集校》、黎翔凤《管子校注》。成书非一人一时,延伸如实说明该篇的年代与学派归属诸说;轻重、国蓄、准、权、三本四固、心术、精气等术语注疏释之;校勘有异说处译文从站内底本字面、注疏写「一说」;经济与治术条目只讲书里怎么说,不比附现代经济政策、不作政治影射、不作权术教程。',
  baopuzi: ' 参王明《抱朴子内篇校释》、《四库全书》本。**方术史与思想史文献视角:丹方、服食、辟谷、行炁、房中、符箓、禁咒照原典字面译,不补步骤、不换算剂量、不说明可行与否的操作细节;注疏只释名物(矿物、草木、器具、人名、书名)与出典,凡涉铅、汞、砷(丹砂、水银、雄黄、曾青、矾石等)的,注明其为有毒矿物;延伸讲道教史、科技史与书目史,不下成仙长生断语、不作养生指导、不劝信。** 葛洪的论辩要译出问难与答辩的层次;神仙传说照译,人物注明见于何书。',
}
const FILE = (c, b) => '/Users/gavin/work/hexagram/src/data/' + c + '/classics/' + b + '.json'

function styleRule(u) {
  if (u.corpus === 'shi') {
    return TIELU_SHIBU + ' 参' + REF.shi + '。 底本为《史记》点校本的维基文库录文,一篇一章,篇末司马贞「索隐述赞」已剔除、不是漏抄;《滑稽列传》「褚先生曰」以下是西汉褚少孙所补,《陈涉世家》末段的《过秦论》由谁引入有异说,延伸里点明。《太史公自序》各篇小序多四字韵语、语极简,译文须补出说的是哪一篇、哪个人的事。对话、书信、奏疏、歌辞照译不省。'
  }
  if (u.corpus === 'meng') {
    const MENG_NOTE = {
      sanzijing: '底本是接续到民国、并收部分章太炎增句的本子,六节为本站所分;讲史事的句子延伸里分清宋人旧文与后人续增。',
      baijiaxing: '只列姓氏、没有文义:**translations 每段只写「以上姓氏:」加逐个姓名的顿号分列(复姓不拆)**,不编句意;注疏只注读音特别的姓(如「万俟」「令狐」),读音写在 reading;延伸讲成书与姓氏书的源流,不讲姓氏吉凶、不编祖先故事。',
      qianziwen: '次韵千字、典故密;正文取通行字(「鸣凤在竹」「岳宗泰岱」),异文写在延伸。',
      dizigui: '以《论语·学而》「弟子入则孝」章为纲,是清人的塾规,不当作先秦儒典讲。',
      zengguang: '俗谚汇编,一段一条、互不相属,彼此矛盾处不调和;世故与宿命之语照译。',
      shenglvqimeng: '属对教本,一句一对:译文把两边都译出即可,不硬连成故事;注疏重在典故、名物与多音字的本韵读法。',
      liwengduiyun: '属对教本,一句一对:译文把两边都译出即可,不硬连成故事;注疏重在典故、名物与多音字的本韵读法;撰人是否李渔有异说。',
      youxueqionglin: '分类骈语,多为「某曰某」的称谓与典故;译文把代称译明,典故出处入注疏;夫妇、妇女、讼狱等类的旧观念注出其时代。',
      longwenbianying: '四字一句一典:译文须补出是谁的什么事(四字本身不成句意),只补典故本文所有的,出处入注疏。底本四支、十二文两韵有脱文,不要自行补句。',
    }
    return TIELU_MENG + ' 参' + REF.meng + '。 ' + MENG_NOTE[u.book]
  }
  if (NEW5[u.book]) {
    const iron = { fo: TIELU_FO, dao: TIELU_DAO }[u.corpus] || TIELU
    return iron + NEW5[u.book]
  }
  if (u.corpus === 'guwen') {
    if (u.book === 'kewen') {
      return TIELU_WEN + ' 参各书通行注本。'
        + ' 《课本古文补编》是本站为对照中学语文课本编的选目(非传世选本),一篇一章;底本取维基文库通行本、照原文全录不依课本删节(核舟记末段、记承天寺夜游末句「黄州团练副使苏某书」等课本所无者亦在)。'
        + ' 延伸(每篇 1–2 段)第一段讲作者、本事与文体,第二段讲章法名句与流传;篇中若有课本常见的异文或删节处如实指出(如与朱元思书底本作「宋元思」、穿井得一人底本作「求能之若此」),分清底本与课本。'
        + ' 《与妻书》为 1911 年林觉民广州起义前夕遗书,按原文直译,史事如实,不作现代政治发挥。'
    }
    return TIELU_WEN + ' 参' + REF.guwen + '。'
      + ' 《古文观止》一篇一章,章题即篇题(个别带作者名,如「李斯谏逐客书」);底本已剔去二吴的夹注与篇末总评,只存原文,长篇按句末分段。'
      + ' 延伸(每篇 1–2 段)第一段讲这篇的作者、本事与文体,第二段讲章法名句与流传;篇中出处(左传某公某年/史记某篇)如实标出。'
  }
  if (u.corpus === 'tangshi' || u.corpus === 'songci' || u.corpus === 'yuanqu') {
    const base = TIELU_SHI + ' 参' + REF[u.corpus] + '。'
    if (u.corpus === 'tangshi') {
      return base + ' 唐诗三百首按七类分卷,**卷内以独立成段的「《诗题》」标记一首之界——该标记段的'
        + ' translations 对应位置留空字符串""(不译、不注),真正译文从下一段诗句开始**;一段即一句(或一联),逐段直译。'
        + ' 格律术语(五古/七律/乐府旧题/平仄/对仗/拗救)、地名官名、典故出处入注疏。'
        + ' 延伸(每卷 1–2 段)讲该类体裁之成立与代表作,不逐首铺陈(逐首是白话层的事)。'
    }
    if (u.corpus === 'songci') {
      return base + ' 宋词一首即一章,章题即「词牌·词题(作者)」。**词牌是格律调名、与内容无关**'
        + '——《木兰花》不写木兰花、《点绛唇》不写点唇,凡首见其调,注疏须点明「词牌名,与内容无关」,'
        + '这是初学者最常见的误解、漏注等于放任误读;有本事者(如《宴山亭》为赵佶北行途中作)延伸里标明,分清史实与传说。'
        + ' 上下片(阕)的过片、领字、押韵与句读作格律训诂。'
    }
    return base + ' 元散曲一首即一章,章题为「宫调·曲牌·题目」。'
      + ' **章内常把「【中吕】喜春来」这样的宫调曲牌行、以及「春宴」这样的曲题行单独列成段**(全书 130 行宫调曲牌 + 63 行曲题);这类段的 translations 对应位置**留空字符串""**(不译),改在注疏里点明「【中吕】是宫调、喜春来是曲牌名、春宴才是题目」——真正的译文从曲文那段开始。'
      + ' **曲牌同样是格律调名、与内容无关**'
      + '(《天净沙》不写沙、《山坡羊》不写羊),首见须注明;宫调(正宫/南吕/双调等)、衬字、务头、小令与套数之别作格律训诂。'
      + ' 曲语近口语、多方言俚词与叠字,直译存其本色,不雅化、不改写成诗的腔调。'
      + ' **本编为本站选目、非传世选本**,延伸涉及选目处须如实点明。'
  }
  if (u.corpus === 'moulue') {
    if (u.book === 'changduanjing') {
      return TIELU_MOU_ZHEN_CHANGDUAN + ' **组内以独立成段的「《篇名》」标记篇界(如诗经体例)——该标记段的 translations 对应位置留空字符串""(不译、不注),真正译文从下一段开始。**'
    }
    if (u.book === 'caigentan' || u.book === 'weiluyehua' || u.book === 'xiaochuangyouji') {
      return TIELU_MOU_ZHEN_QINGYAN + (u.book === 'caigentan' ? ' 《菜根谭》条目独立成段,逐条直译。' : u.book === 'weiluyehua' ? ' 《围炉夜话》条目独立成段,逐条直译,首段为作者自序、按序文风格译。' : ' 《小窗幽记》(醉古堂剑扫)条目独立成段,逐条直译,句式讲究骈俪对仗,译文尽量存其对仗神韵。')
    }
    return TIELU_MOU + ' 本书《' + CN[u.book] + '》旧题托名、真伪存疑;直译其辞,延伸批判性指出托名与世态,不教施用、不褒其术。'
  }
  if (u.corpus === 'zhongyi') {
    const base = TIELU_YI + ' 参' + REF.zhongyi + '。'
    if (u.book === 'bencaojing') return base + ' 本草经经文逐药含「主治…」,属原典须照译;但注疏只释药名/别名/产地/类属源流,绝不展开功效、用法、剂量、宜忌,延伸只讲本草学史不荐用。'
    if (u.book === 'shanghanlun' || u.book === 'jinkui') return base + ' 伤寒论/金匮方剂只随经文录方名与组成,注疏/延伸不述主治、用法、用量;辨证、脉证作文献训诂,不导向「对照自诊」。'
    if (u.book === 'nanjing') return base + ' 难经为八十一问答(难)发明内经奥义,脉学(独取寸口)、经络、藏象、俞穴、针法作文献训诂,不述诊疗、不导向自查自疗。'
    return base + ' 内经问答体(黄帝问、岐伯对)逐段直译,人名(黄帝/岐伯/雷公等)保留;藏象、经络、脉证、运气等作文献训诂,不导向自查自疗。'
  }
  if (u.corpus === 'ru') {
    const base = '【研习·儒家】儒典取义理与思想史视角:译文平实直译,仁义礼智、性命理气等概念注疏释之(0–4 条/段、≤40 字、无 ref),延伸讲义理/学派源流/与孔孟程朱异同,如实呈现不作现代借用。参' + REF.ru + '。'
    if (u.book === 'yanshi') return base + '颜氏家训为家训体,平实直译;家庭教化/治学/处世/南北朝史事名物注疏释之,延伸讲家训源流与颜之推身世,不作现代育儿/成功学发挥。'
    if (u.book === 'jinsilu') return base + '近思录为朱熹、吕祖谦辑周敦颐张载二程语录,直译其理学语录(卷首「此卷论…」为注本提要照译);理/气/性/命/敬/格物致知等概念注疏释之,延伸讲程朱理学源流与编纂体例。'
    if (u.book === 'shijing') return '【研习·诗经】诗经为最早诗歌总集,四言为主,多用赋比兴,多草木鸟兽虫鱼名物、方言古语、通假异文。译文平实直译字面意象与情境,不预设「美刺讽谏」说教式解读(可在延伸里提汉儒经学传统,但主译取诗本身情境与今人训诂);名物字词、通假、地名邦国、礼制习俗注疏释之(0–4 条/段、≤40 字、无 ref)。**每组含数首诗,组内以独立成段的「《诗题》」标记诗界——该标记段的 translations 对应位置留空字符串""(不译、不注),真正译文从下一段诗句开始。**延伸(每组 1–2 段)讲该组代表诗篇的主题、艺术手法(赋比兴)与经学阐释源流(如汉儒美刺说与今人从抒情角度读的分歧),如实呈现分歧、不强行统一解读、不作现代恋爱/成功学式过度引申。参程俊英《诗经译注》、余冠英《诗经选》、陈子展《诗经直解》、《毛诗正义》。'
    return base + '荀子多长篇论说,直译不缩写不臆补,如实呈现性恶/隆礼重法之说;《成相》弹词、《赋》隐语存其体例。'
  }
  if (u.corpus === 'xin') {
    return '【研习·心学】阳明心学取义理与思想史视角:译文平实直译,致良知/知行合一/心即理/万物一体/格物诚意等名相注疏释之(0–4 条/段、≤40 字、无 ref),延伸讲心学源流(象山—阳明)、与朱子学异同、王门后学,不作现代成功学/心灵鸡汤式发挥。参' + REF.xin + '。《大学问》为问答体,「大人者以天地万物为一体」诸句直译;末「德洪曰」一段为钱德洪后记,如实译并注其为录者跋语。'
  }
  if (u.corpus === 'fo') {
    const base = TIELU_FO + ' 参' + REF.fo + '。'
    if (u.book === 'amituojing') return base + ' 阿弥陀经述极乐依正庄严、持名,照译原文;注疏释名相(舍利弗/阿耨多罗三藐三菩提/极乐等),延伸讲净土思想源流,绝不作往生劝信。'
    if (u.book === 'weimojie') return base + ' 维摩诘经为大乘居士说法,演不二法门、烦恼即菩提、不舍世间而行佛道;译文照译,名相(维摩诘/文殊/声闻/不二法门/芥子须弥等)、人名注疏释之,延伸讲居士佛教与僧肇等注疏源流,守研习不宣化、不下果报断语。'
    if (u.book === 'xinxinming' || u.book === 'zhengdaoge') return base + ' 禅宗偈颂(信心铭四言/证道歌七言长短句)直译其禅理,「至道无难」「绝学无为」等取主流解;延伸讲禅宗源流、一宿觉等典故,不作宗门玄谈、不劝修。'
    return base + ' 遗教经/八大人觉经为佛临终教诫与修学纲目,直译经文;持戒、四大、五阴、少欲等名相注疏释之,延伸讲遗教三经源流。'
  }
  if (u.corpus === 'mingli') {
    const base = TIELU_MINGLI + ' 参' + REF.mingli + '。'
    if (u.book === 'yuanhai') return base + ' 渊海子平多歌诀赋体(四言/七言韵语夹杂散论),译文求**达意**、不为凑韵而硬译或增字删字;十神(比肩/劫财/食神/伤官/偏财/正财/偏官/正官/偏印/正印)、十二长生(长生/沐浴/冠带/临官/帝旺/衰/病/死/墓/绝/胎/养)等术语注疏释之。'
    if (u.book === 'zhenquan') return base + ' **底本说明:本站真诠已据三种白文本逐段对校,剔除了民国徐乐吾《评注》一系增益的文字——包括著名的「取用之法约略归纳为五种:扶抑、病药、调候、专旺、通关」一段、「旺衰强弱四字……党众为强,助寡为弱」一段与书末「附论杂格取运」整篇。这些都不是沈孝瞻的话:注疏与延伸里不得把它们当作沈氏原文来引述或据以立论;如需提及,只能如实说「此为后世评注本所增,不见于白文本」。** 子平真诠为论说体(设问自答、层层递进),译文取议论文笔调、逻辑连词(何谓/盖/然/是故)照译不省;格局/用神/相神/月令等术语前后统一译法,不同章节不得改换译语。全书数十篇命造实例(如「甲午、乙酉、丙戌、丁亥」+ 具体人物或宦称)属沈孝瞻原文举证,照译;不得引入徐乐吾等后人评注例证。'
    if (u.book === 'ditiansui') return base + ' 滴天髓阐微逐章分四类段落:①原文纲领(简短韵语,如「欲识三元万法宗」)②原注(旧题刘基注,以「原注：」开头)③任氏曰(任铁樵阐发,以「任氏曰：」开头)④命例——命例已由管线结构化合并为单独一段(kind:"mingli",original 为四柱与大运干支以空格相连、pillars/dayun 为结构化字段),**该类段的 translations 对应位置留空字符串""(不译、不注)**,真正需要译注延的是命例段之后紧跟的那段分析文字(任氏就该命例的议论)。十干十二支、十神、通根、清浊、真假、中和等术语注疏释之。'
    if (u.book === 'sanming') return base + ' 《三命通会》为明万民英所辑类书,十二卷,体例驳杂:卷一至卷三论五行干支纳音与神煞,卷四至卷六论十干十二月与格局,卷七论女命六亲等,卷八卷九为「六十日 × 十二时」逐条断语(每段以「某某日某某时」起首,断语照译,不加评判),卷十至卷十二收录歌赋(消息赋、玉井奥诀等,韵语求达意)。万氏多引旧说而后下按语,译文须分清「引旧说」与「万氏自己的话」。延伸讲这一篇在全书中的位置、所采旧说的来历、与站内他书(渊海子平/子平真诠/滴天髓阐微/穷通宝鉴)的异同;本书是类书,**延伸每篇 1 段即可(80–140 字)**,短篇可更短。'
    if (u.book === 'wuxingdayi') return base + ' 《五行大义》隋萧吉撰,汇集先秦两汉五行说,广引经传纬书(许多所引之书今已亡佚),是五行干支学说的渊薮而**非命书**——不谈个人禄命。译文须分清萧吉自己的话与他引的书;所引佚书只据上下文作解,不臆补。延伸讲该篇所论在五行学说史上的位置及其与后世命书术语的渊源。'
    if (u.book === 'lixuzhong') return base + ' 《李虚中命书》旧题鬼谷子撰、唐李虚中注,四库馆臣已疑其依托,今多认为出宋人之手。体例为正文(简古韵语)与注文相间。其法以年为主、重纳音与禄马贵人,与子平法以日为主不同——注疏与延伸须点明这一区别,不要用子平术语硬套。'
    if (u.book === 'luoluzi') return base + ' 《珞琭子三命消息赋》撰人不详,本站取宋徐子平注本:赋文一行、注文一行相间。赋为骈俪韵语,译文求达意;注文照译。此赋是早期禄命术的纲领性文献,以年为主,延伸可讲其与后世子平法的承转。'
    if (u.book === 'yuzhao') return base + ' 《玉照定真经》旧题晋郭璞撰、张颙注,依托之书,经注疑出一手。经文为极简的断语式短句,其下为注;多以卦象、神煞、纳音立说。断语照译不评;延伸讲其术语来历与在禄命术史上的位置,真伪如实交代。'
    if (u.book === 'qiongtong') return base + ' 穷通宝鉴以「五行总论」开篇,其后十干各章内有「三春甲木总论」「三春甲木」等小节题行(原书自身的小标题,不是维基文库或本站另加的)——**这类小节题行段的 translations 对应位置留空字符串""(不译、不注)**,真正的译文从其后的正文句开始;书中命例已由管线结构化为单独一段(original 形如「丙午 庚寅 丙午 庚寅」四个干支以空格相连,即年月日时四柱),**命例段同样留空字符串""**,其后紧跟的短案语(如「两间不杂，按察」「庚运夺魁」)是原书对该命例的评语,须照译;**译文数组必须与原文段一一对位——交稿前逐段核对:第 i 条译文译的必须是第 i 段原文,留空的位置不得被后文顶上**;调候用神的「先用某,次用某」表述须严格按原文次序译准(先取谁调候、次取谁辅佐,顺序不可颠倒或省略),十干喜某忌某的判断照译不改写为判断句之外的语气。'
    if (u.book === 'shenfeng') return base + ' 《神峰通考》(又名《命理正宗》)明张楠撰,以「辟谬」为宗旨:先驳五星、旧子平诸说之谬,再立动静、盖头、六亲、病药诸说,后逐格评断、末附前人歌赋。译文须分清张楠引述的旧说与他自己的驳论和主张(「旧书云」「俗以为」之类是被驳的对象);「病药」说是本书最著名的立论,注疏释其义(命中之病与去病之药),延伸可讲它与《子平真诠》相神、《滴天髓》中和之说的异同。底本是今人点校录文,点校者括注已剔除;**录入讹字多,遇明显讹字照底本译其可通之义,不臆改原文**(如「师大找」当为「大挠」之讹,可在注疏点明「疑为某之讹」)。命例四柱照录。'
    if (u.book === 'tanyuan') return base + ' 《命理探原》民国袁树珊撰(1916 年初刊),汇辑前人命书之说(多引《渊海子平》《三命通会》《子平真诠》等,间引星家旧籍)而以「按：」附己见——**本书即袁树珊原书,上面「不得引用袁树珊」那条不适用于本书正文;但仍不得引用徐乐吾、韦千里等他人评注**。译文须分清「所引古书」与「袁氏按语」。底本是 1937 年星相研究社订正本(卷上、卷下,以门统篇,全书俱在),称篇位用「卷上 / 卷下」与门名,不要用节本时代的「卷一」至「卷八」;卷首诸序、题辞与两跋是他人与袁氏的序跋文字,照译;袁氏书中所举时人命造照译,不评。'
    if (u.book === 'zengshan') return base + ' 《增删卜易》清野鹤老人著、李文辉(觉子)增删,讲六爻纳甲筮法:八卦、八宫、装卦(纳甲)、六亲、世应、用神元神忌神、旺衰、动变、旬空月破、六冲六合、三合、墓绝,以及身命、功名、求财、婚姻、疾病、家宅、坟墓诸占,**每章多附「例：某月某日占某事得某卦变某卦」的卦例**。卦例的装卦表已由管线并成一段(original 形如「父母未土⚋世　父母戌土⚋ 兄弟酉金○ …」,一爻一项、本卦在左变卦在右、自上爻至初爻;⚊ 阳爻 ⚋ 阴爻 ○ 老阳动 ㄨ 老阴动),**该类段的 translations 对应位置留空字符串""(不译、不注)**;其前的「例：…」起句与其后的「断曰」「予曰」照译。野鹤常以「予」「余」自称并驳《黄金策》《易冒》《卜筮正宗》等旧说,译文须分清旧说与野鹤之论。六亲(父母/兄弟/子孙/妻财/官鬼)、世应、用神元神忌神仇神、旬空、月破、日辰、动变、进神退神、回头生克等术语前后统一译法,注疏释之。断语与占验照译,不评其灵否;延伸讲六爻纳甲之法的源流与本书的辨正,不教读者起卦。'
    if (u.book === 'meihua') return base + ' 《梅花易数》旧题宋邵雍撰,一般认为明人编集,托名之事如实交代(黄宗羲序所述邵雍击鼠枕破之类是书中所载传说,不当史实)。内容为以数起卦之法:先天八卦数(乾一兑二离三震四巽五坎六艮七坤八)、以年月日时 / 声音 / 字画 / 尺寸等起数取上下卦与动爻,分体卦用卦,以五行生克与互卦变卦断吉凶,另有八卦万物类象与诸占例。译文平实;卦名、体用、互卦、变卦、先天数、后天方位等术语注疏释之;万物类象条目照译,不加发挥。占例与断语照译,不评其灵否;延伸讲梅花易数与邵雍先天易学的关系(实为托名)、与六爻纳甲之法的不同,不教读者起卦。章节多为短条,延伸从简(每篇 60–120 字即可)。'
    if (u.book === 'ziwei') return base + ' 《紫微斗数全书》旧题宋陈抟(希夷)撰,实为明清间成书,托名如实交代。这是与子平八字不同的另一套体系:依生年干支与月日时安命宫、身宫,定五行局,安紫微、天府两系主星及辅曜煞曜,论十二宫(命宫、兄弟、夫妻、子女、财帛、疾厄、迁移、奴仆、官禄、田宅、福德、父母)诸星的庙旺利陷与格局。卷一多赋论(太微赋、形性赋、星垣论等骈韵,译文求达意)与「诸星问答」;卷二起安星诸诀与十二宫论;卷三杂论与行限。星名(紫微、天机、太阳、武曲、天同、廉贞、天府、太阴、贪狼、巨门、天相、天梁、七杀、破军、文昌、文曲、左辅、右弼、擎羊、陀罗、火星、铃星、化禄化权化科化忌等)前后统一,注疏释之。断语照译不评;延伸讲本篇在全书中的位置、与子平法的不同,不教读者排盘论命。'
    return base
  }
  if (u.corpus === 'dao') {
    const base = TIELU_DAO + ' 参' + REF.dao + '。'
    if (u.book === 'liezi') return base + ' 列子今本经晋张湛辑注、杂魏晋玄佛语,延伸宜如实标真伪存疑;寓言(愚公移山/杞人忧天/纪昌学射/薛谭学讴等)译文存名、注疏点其旨。'
    if (u.book === 'wenzi') return base + ' 文子(通玄真经)为黄老道家,多「老子曰」演申道德之旨,直译其说;道/德/无为/精诚等概念注疏释之,延伸讲黄老源流、与《老子》《淮南子》之关系,今本真伪(旧疑伪托、1973 定州汉简证有古本而今本多异)如实点出。'
    if (u.book === 'huangting') return base + ' 黄庭内景经为上清派七言韵语存思养生经,丹道隐语(黄庭/三宫/三部八景/泥丸/丹田/脏神名)平实直译取字面义;注疏释名物术语,延伸讲存思养生学说与上清派源流,不演工法、不下成仙断语。'
    if (u.book === 'wuzhenpian') return base + ' 悟真篇以七律/绝句/词寓性命双修之理于丹道隐语意象(龙虎/铅汞/婴儿姹女/黄婆/坎离/刀圭等,实喻身中阴阳精气,非实指外物或炼丹操作物质);译文平实直译字面意象,不展开破译其「真实所指」、不代为演绎内丹步骤;隐语术语注疏释其字面义与丹道语境泛称、不详解修炼法;第一章(悟真篇序)、末章(读周易参同契)为散文/长篇韵文,直译;中间四组诗词各首独立,延伸讲张伯端生平、丹经源流(与参同契并称丹经之祖)、南宗内丹学影响,不演内丹工法、不下成仙断语。参翁葆光《悟真篇注疏》、《悟真篇集释》、陈致虚《悟真篇三注》。'
    return base + ' 庄子外杂篇以寓言、论辩为主,直译不缩写不臆补,以郭象注、成玄英疏为主流参照;论辩段(秋水/天下等)存其思理结构,《天下》评诸家如实直译。'
  }
  const base = TIELU + ' 参' + REF[u.corpus] + '。'
  if (u.corpus === 'fa') return base + ' 法/术/势、刑名、耕战等术语注疏释之;寓言(守株待兔、自相矛盾等)译文存名、注疏点出处。'
  if (u.corpus === 'mo') return base + ' 兼爱/非攻/尚贤/天志取主流解;《经》《经说》《大取》《小取》近名辩,直译保其论证结构,不臆补;墨家科技(光学/力学/几何)条目注疏点明不演绎。'
  if (u.corpus === 'bing') return base + ' 形/势/虚实/奇正等兵学概念注疏释之,不演绎现代战例、不作权谋鸡汤。'
  return base + ' 捭阖/反应/内揵等术语译文取主流一解、注疏可「一说」备异。'
}

// 自查命令(scripts/check-unit.mjs):卷六实跑每个代理 9–16 轮工具调用,大半在摸数据结构、自写比对脚本,
// 而每一轮都要重读十几万 token 上下文。给现成的尺子,把轮数压下来。
function specOf(u) { return u.parts ? u.parts.map((p) => p.no + ':0-' + (p.n - 1)).join(',') : (u.no + ':' + u.start + '-' + u.end) }
function selfCheck(u) {
  return '**自查只用这一条命令——别去摸数据文件的结构、别读装配脚本、别另写比对脚本(那些都是白花轮数):** 把你的完整结果(与 schema 同形的一个 json)存到你的 scratchpad 目录下(文件名带上章号 ' + u.no + ' 以免与别的代理撞车),然后跑\\n' +
    '\`cd /Users/gavin/work/hexagram && node scripts/check-unit.mjs ' + u.corpus + ' ' + u.book + ' ' + specOf(u) + ' <你的文件>\`\\n' +
    '它核:条数、' + (u.punct ? '断句本去标点后与底本逐字相等(不等会报出第几个字起不同、两边各是什么)、' : '') + 'zhushi 的 term 是否为该段精确子串 / note 是否超 40 字 / 是否重叠、延伸条数。照它报的改,报「✓ 全过」就提交;**整段直接写、写完用它核,不要逐字拼装**。\\n**存文件只是为了自查:最后仍必须把完整结果按 schema 原样交回——不能只交一段「已完成、见某文件」的说明,装配器不会去读你的文件。**\\n\\n'
}

function translatePrompt(u) {
  const len = u.end - u.start + 1
  const rangeDesc = u.parts
    ? ('**这是一个合包:下面连排了 ' + u.parts.length + ' 篇短文,以「〔第 k 篇:《篇名》,共 n 段〕」分界(分界行不是原文、不占下标)。** 合计 ' + len + ' 段全译,方括号里是包内连续下标:translations[i] 对应下标 i 的那一段,跨篇照排、不要因为换篇而重新从 0 数。')
    : u.start === 0 && len > 0
    ? ('本章共 ' + len + ' 段全译:translations[i] 对应原文第 i 段。')
    : ('本片段只译 paragraphs 数组里**从 0 数起**下标 ' + u.start + ' 到 ' + u.end + ' 的段(共 ' + len + ' 段):translations[0] 对应 paragraphs[' + u.start + '],依次类推。**对位锚:paragraphs[' + u.start + '] 以「' + u.head + '」开头,paragraphs[' + u.end + '] 以「' + u.tail + '」开头——动笔前先核对这两段,translations 的第一条译的必须是前者、最后一条译的必须是后者。**')
  return '你在为古籍研习站做《' + CN[u.book] + '·' + u.title + '》的白话译注。' + styleRule(u) + '\\n\\n' +
    '**要译的原文已为你取好,见下(方括号里是它在本章 paragraphs 数组中的 0 起下标);不必去读数据文件——那个文件很大,读它是浪费。**' + rangeDesc + '\\n<原文>\\n' + u.paras + '\\n</原文>\\n(方括号下标与〔命例段…〕标记不是原文,term/punctuated 里不要带上。)\\n\\n' +
    (u.punct ? ('**本书底本是四库白文,一个标点都没有。** 先断句:\\n0) punctuated:数组,长度恰为 ' + len + ',与 translations 同序。把每段 original **只加标点、不增不删不改任何一个字**(繁简异体照旧,「□」缺字符照旧,原有的全角空格可去掉);用全角标点(，。；：？！、「」《》)。程序会逐段核对「去标点后与底本逐字相等」,不等的段整段作废——所以**务必逐字照抄,宁可少断不可错字**;很长的段尤其要当心漏字。kind 为 mingli 的命例段与纯干支行原样照抄即可。译文与注疏都据你的断句本来作;**zhushi 的 term 须是你 punctuated 对应段的精确连续子串**(尽量取不跨标点的词)。\\n') : '') +
    '按 schema 产出:\\n' +
    '1) translations:数组,长度必须恰为 ' + len + ',与本片段各段下标对应。平实直译、一段对一段;不增义、不删、不合并、不臆解;禁鸡汤/拔高/现代政治影射/权术发挥口吻。\\n' +
    '2) zhushi:对象,key 为**本片段内的相对下标字符串**("0".."' + (len - 1) + '",即 translations 的下标,不是原文绝对下标)。每段挑 0–4 个值得注的词(生僻字、人名地名、典故、名物制度、术语、通假;长词专名优先),{term, reading?, note}。**term 必须是对应段 original 的精确连续子串**;note≤40 汉字,训诂体;不加 ref/链接字段。无可注的段不出 key。\\n' +
    '3) yanyi:' + (u.parts ? ('**数组长度恰为 ' + u.parts.length + ',第 k 条对应第 k 篇**(按上面〔篇〕分界的次序,一篇一段,不可合并、不可漏篇)。每条讲该篇在全书中的位置、所采旧说的来历或与站内他书的异同(参' + (NEW5[u.book] ? '上列注本' : REF[u.corpus]) + ');60–140 字,极短的篇可更短;守铁律,不空泛说教。') : u.yanyi ? ('1–2 段本章/篇级延伸,讲此篇义理要点、著名文句、相关人物与源流(参' + REF[u.corpus] + ');脱锚分级,守思想史铁律不作现实政治影射/权术发挥,不空泛说教。每段 80–160 字。') : '本片段不出延伸,返回空数组 []。') + '\\n\\n' +
    selfCheck(u) +
    '只返回结构化结果。'
}

const MOULUE_FAKE_BOOKS = new Set(['luozhijing', 'rongkujian', 'quanmou', 'taohuishu', 'zhixue'])

function verifyPrompt(u, draft) {
  const len = u.end - u.start + 1
  const isFakeMoulue = u.corpus === 'moulue' && MOULUE_FAKE_BOOKS.has(u.book)
  const isRealMoulue = u.corpus === 'moulue' && !MOULUE_FAKE_BOOKS.has(u.book)
  const isShi = u.corpus === 'tangshi' || u.corpus === 'songci' || u.corpus === 'yuanqu' || u.corpus === 'guwen'   // 古文同诗:不鸡汤、不注主旨
  const fixT = isShi
    ? '译文里凡属解读(点明情怀、主旨、寓意、艺术效果)的半截一律删去,只留字面直译;典故解释从译文移入注疏;注疏里凡注情感/主旨者删;词牌曲牌首见而未注明「调名,与内容无关」者补注'
    : u.book === 'baopuzi' ? '注疏/延伸中删去服食修炼的步骤、剂量、功效说明与成仙长生断语,漏注有毒的矿物补注'
    : u.corpus === 'zhongyi' ? '注疏/延伸中删去诊疗指导、方药功效用法用量、病症/疗效断语、养生医嘱'
      : u.corpus === 'shi' ? '注疏/延伸中删去成功学、权术、现实影射与无出处的史事;官制、今地、年月、人物关系逐条复核,拿不准的删或改「一说」;译文漏译、错认主语、误解通假处改正'
      : u.corpus === 'meng' ? '注疏/延伸中删去劝人照做、国学鸡汤、为旧规矩辩护或拔高的措辞;译文把旧观念软化或讳去的,改回照译'
      : u.corpus === 'mingli' ? '注疏/延伸中删去对命例中人的吉凶评判、任何「你可据此判断自己……」式套用指引、预测性断语(原典自身的断语如「此造必贵」属照译范围,不删)'
        : isFakeMoulue ? '注疏/延伸中删去处世权术教程式发挥、为伪书张目或褒扬其术的措辞,延伸须存真伪批判'
          : isRealMoulue ? '注疏/延伸中删去处世权术施用教程或成功学鸡汤式过度引申的措辞'
            : '删去鸡汤、拔高、现代政治影射、权术/厚黑发挥'
  const fixY = isShi ? '心灵鸡汤/励志格言/人生启示/处世哲理发挥、把生平当诗意唯一解、把传说当史实(相传者须标「相传」)'
    : u.book === 'baopuzi' ? '养生指导/丹方可行性/成仙断语'
    : u.corpus === 'zhongyi' ? '诊疗医嘱/功效宣称'
      : u.corpus === 'shi' ? '成功学/权术/现实影射、没有出处的史事与年代'
      : u.corpus === 'meng' ? '劝人照做、国学鸡汤、美化三纲女德体罚的措辞、没有出处的典故'
      : u.corpus === 'mingli' ? '教读者拿去断命的套用指引、预测性断语'
        : isFakeMoulue ? '处世权术教程或为伪书张目之辞'
          : isRealMoulue ? '权术施用教程或成功学鸡汤式发挥'
            : '现实政治影射'
  return '校对修正《' + CN[u.book] + '·' + u.title + '》(原文第 ' + u.start + '–' + u.end + ' 段)译注草稿,返回修正后完整结构。' + styleRule(u) + '\\n\\n' +
    '原文如下(已取好,**不必去读数据文件**;方括号里是 0 起下标):\\n<原文>\\n' + u.paras + '\\n</原文>\\n\\n草稿:\\n' + JSON.stringify(draft) + '\\n\\n' +
    '**先核对位**:translations[0] 译的必须是 paragraphs[' + u.start + '](以「' + u.head + '」开头),最后一条译的必须是 paragraphs[' + u.end + '](以「' + u.tail + '」开头);若草稿整体错开了一段,先整体挪回来、补上缺的那一段,再做其余校对。\\n' +
    '逐项改正后按 schema 返回:\\n' +
    (u.punct ? ('- punctuated:长度恰为 ' + len + ';逐段核对**去掉标点与空白后与 original 逐字相等**(用下面的自查命令核,不必自己写脚本),有增删改字的改回;断句有误(破句、误属上下)的改正;term 须是 punctuated 对应段的精确子串。\\n') : '') +
    '- translations 长度必须恰为 ' + len + ',与第 ' + u.start + '.. 段逐一对齐;漏译/臆增/错解/把注混入译文者改正;' + fixT + ';口吻平实。\\n' +
    '- zhushi:key 为片段内相对下标("0".."' + (len - 1) + '");每条 term 必须是对应段 original 的精确子串,否则删或改;note≤40;删 ref/链接;每段≤4 条。\\n' +
    (u.parts ? ('- **这是合包(' + u.parts.length + ' 篇连排,〔第 k 篇…〕分界行不是原文)**:下标在包内连续编号;逐篇核对译文没有因换篇而错位——每篇首段的译文必须对得上该篇首段。\\n') : '') +
    '- yanyi:' + (u.parts ? ('数组长度恰为 ' + u.parts.length + ',第 k 条对应第 k 篇,缺的补、多的删、错配的挪回;删空泛说教与' + fixY + '。') : u.yanyi ? ('保持 1–2 段,删空泛说教与' + fixY + ',确保实质、出处可靠。') : '空数组 []。') + '\\n\\n' +
    selfCheck(u) +
    '只返回修正后的结构化结果。'
}

// 校对稿条数不对(卷六实跑有一包校对返回了空 translations)而草稿条数对时,译文退回草稿,其余字段仍取校对稿。
function pick(v, draft, u) {
  const len = u.end - u.start + 1
  const okT = (d) => d && Array.isArray(d.translations) && d.translations.length === len
  if (okT(v) || !okT(draft)) return v || draft
  if (!v) return draft
  return { ...v, translations: draft.translations, punctuated: Array.isArray(v.punctuated) && v.punctuated.length === len ? v.punctuated : draft.punctuated }
}

phase('Translate')
const results = await pipeline(
  UNITS,
  (u) => agent(translatePrompt(u), { label: '译:' + CN[u.book] + '·' + u.title + '#' + u.start, phase: 'Translate', schema: SCHEMA${MODEL_T ? `, model: '${MODEL_T}'` : ''} }),
  (draft, u) => {
    if (!draft) return { ...u, data: null }
    return agent(verifyPrompt(u, draft), { label: '校:' + CN[u.book] + '·' + u.title + '#' + u.start, phase: 'Verify', schema: SCHEMA${MODEL_V ? `, model: '${MODEL_V}'` : ''} })
      .then((v) => ({ ...u, data: pick(v, draft, u) }))
  },
)
const ok = results.filter(Boolean)
log('完成 ' + ok.filter((r) => r.data).length + '/' + UNITS.length + ' 单元')
// 合包拆回逐篇单元(装配器只认普通单元);译文条数对不上的包整包作废(data:null),之后按篇单跑补齐。
const flat = []
for (const r of ok) {
  if (!r.parts) { flat.push(r); continue }
  const d = r.data
  const good = d && Array.isArray(d.translations) && d.translations.length === r.end + 1
    && (!d.punctuated || d.punctuated.length === r.end + 1)
  if (!good) log('合包作废(条数不符):' + r.title)
  let o = 0
  r.parts.forEach((p, k) => {
    const base = { corpus: r.corpus, book: r.book, no: p.no, title: p.title, start: 0, end: p.n - 1, yanyi: true, punct: r.punct }
    if (!good) { flat.push({ ...base, data: null }); o += p.n; return }
    const z = {}
    for (const [key, arr] of Object.entries(d.zhushi || {})) { const i = Number(key); if (i >= o && i < o + p.n) z[String(i - o)] = arr }
    const data = { translations: d.translations.slice(o, o + p.n), zhushi: z,
      yanyi: Array.isArray(d.yanyi) && d.yanyi.length === r.parts.length && d.yanyi[k] ? [d.yanyi[k]] : [] }
    if (d.punctuated) data.punctuated = d.punctuated.slice(o, o + p.n)
    flat.push({ ...base, data })
    o += p.n
  })
}
return flat
`

const outName = `scripts/.${ONLY && ONLY.length > 40 ? 'multi' : ONLY || 'zhuzi'}-translate-wf.js`
fs.writeFileSync(path.join(ROOT, outName), script)
console.log(`生成 ${units.length} 单元 → ${outName}`)
const byCorpus = {}
for (const u of units) byCorpus[u.corpus] = (byCorpus[u.corpus] || 0) + 1
console.log('单元分布:', JSON.stringify(byCorpus))
