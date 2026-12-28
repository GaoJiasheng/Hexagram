// 从维基文库抓取道藏六部经文,解析为站点数据文件(v6 §1.2)。
// 产出:src/data/dao/classics/{slug}.json
// 原则同易经管线:原文一律来自抓取结果,不允许手工凭记忆补写;译文来自 scripts/authored/dao-translations.json。
//
// 底本说明(以抓取时实际命中为准):
// - 道德经:「道德經 (王弼本)」(老子道德經注),==X章== 分章,王弼注文为 {{*|…}} 模板,清洗时自动剔除,只余通行本经文
// - 清静经/感应篇:正统道藏单页;清静经尾部有影印复刻({{Vtext}})与朗读外链,以 STOP_RE 截断
// - 庄子内篇:七子页,每页一章
// - 阴符经:主页是 djvu 校对页转嵌,直接抓 Page: 命名空间四页,==章题== 分三章
// - 参同契:35 个章子页(维基文库按 35 章分法,texts.json sections 以此为准)

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { t2s, clean, isJunk as isJunkBase, createFetcher } from './lib/wikisource.mjs'
import { widenPunct } from './lib/punct-width.mjs'
import { BOOK_FORMS, bookForm } from './lib/char-forms.mjs'
import { splitLong } from './lib/para-breaks.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CACHE_FILE = path.join(ROOT, 'scripts/.cache/wikisource.json') // 与易经管线共享缓存
const OUT_DIR = path.join(ROOT, 'src/data/dao/classics')

const { fetchPages } = createFetcher(CACHE_FILE)

// 道藏侧追加的垃圾行:外部链接行、未闭合的语言转换标记行、跨语言链接残文(fr:…)
const isJunk = (text) => isJunkBase(text) || /^\[http/.test(text) || /^-\{/.test(text) || /^[a-z]{2,3}:/i.test(text)

// 命中即停止解析本页(朗读/有声文献等页尾附件)
const STOP_RE = /Spoken_?Wikisource|有聲文獻|漢語普通話朗讀/

const CANTONGQI_PAGES = Array.from({ length: 35 }, (_, i) => `周易參同契/${String(i + 1).padStart(2, '0')}章`)
const YINFU_PAGES = [96, 97, 98, 99].map((n) => `Page:CADAL01045943 正統道藏(昃下).djvu/${n}`)

// 六部配置(v6 §1.2)。chapterHeaderRe:仅匹配的 == 标题 == 开新章(其余标题行忽略);
// dropPreface:丢弃首个章题之前的无题内容;mergeChapters:全页合为一章。
// errata:[[底本讹字串, 据旁证校改后的串]…] —— 底本本身的明显讹字,**须有站外见证本坐实**才可加,
// 在 t2s 之后逐段替换(不手改生成物);每条都在该书配置处注明依据。
const BOOKS = [
  {
    slug: 'daodejing',
    title: '道德经',
    pages: ['道德經 (王弼本)'],
    chapterHeaderRe: /^[一二三四五六七八九十]+章$/,
    dropPreface: true,
    exactChapters: 81,
    widenPunct: ',',   // 原文层半角转全角(2026-12-07,「百姓皆注其耳目,」),见 scripts/lib/punct-width.mjs
  },
  { slug: 'qingjingjing', title: '清静经', pages: ['太上老君說常清靜經'], mergeChapters: true, exactChapters: 1 },
  { slug: 'ganyingpian', title: '太上感应篇', pages: ['太上感應篇'], mergeChapters: true, exactChapters: 1 },
  {
    slug: 'zhuangzi-neipian',
    title: '庄子内篇',
    pages: ['莊子/逍遙遊', '莊子/齊物論', '莊子/養生主', '莊子/人間世', '莊子/德充符', '莊子/大宗師', '莊子/應帝王'],
    perPageChapter: true,
    exactChapters: 7,
  },
  // mergeParagraphs:校对页按物理行断行,句子跨行被切;每章合并为一段(阴符经各章本为连续短文)
  { slug: 'yinfujing', title: '阴符经', pages: YINFU_PAGES, dropPreface: true, exactChapters: 3, junkRe: /^黄帝阴符经$/, mergeParagraphs: true },
  {
    slug: 'cantongqi',
    title: '周易参同契',
    pages: CANTONGQI_PAGES,
    exactChapters: 35,
    // 维基文库录文的讹字(2026-12-24,逐条以注本核过)
    inlineFixes: [
      { ch: 3, from: '莫大忽日月', to: '莫大乎日月', reason: '彭晓《通真義》四庫本、朱熹《考異》四庫本、俞琰《發揮》、陳致虛《分章註》俱作「乎」' },
      { ch: 13, from: '皓若寒帷帐', to: '皓若褰帷帐', reason: '朱熹《考異》四庫本、彭晓四庫本、陰長生註本俱作「褰」' },
      { ch: 15, from: '玉阳加黄芽', to: '王阳加黄芽', reason: '彭晓、朱熹《考異》、俞琰、陳顯微、陰長生諸本俱作「王陽」;陳致虛本作「玉陽」' },
      { ch: 22, from: '弱者德之枘', to: '弱者德之柄', reason: '朱熹《考異》、彭晓、俞琰、陳顯微、陳致虛、陰長生諸本俱作「柄」' },
      { ch: 33, from: '三百六，善调均', to: '二百六，善调均', reason: '陳致虛、陳顯微、俞琰、陰長生諸本俱作「二百六」;七十、三旬、二百六合三百六十' },
    ],
  },
  // 庄子补全(拓展 Wave 1b):外篇 15 + 杂篇 11,凑全《庄子》33 篇;子页 莊子/篇名,同内篇 perPageChapter。
  {
    slug: 'zhuangzi-waipian',
    title: '庄子外篇',
    pages: ['莊子/駢拇', '莊子/馬蹄', '莊子/胠篋', '莊子/在宥', '莊子/天地', '莊子/天道', '莊子/天運', '莊子/刻意', '莊子/繕性', '莊子/秋水', '莊子/至樂', '莊子/達生', '莊子/山木', '莊子/田子方', '莊子/知北遊'],
    perPageChapter: true,
    exactChapters: 15,
    widenPunct: '()[]',   // 校勘记号「(毫)[豪]」(误字)[正字] 转全角「（毫）［豪］」,括号种类不变
    // 不是讹字订正,是去页面标记:《知北游》「故以是非相x韲x* 也」里 x…x* 是维基编者给难字挂页脚注的记号
    // (页脚说正字为上「敕」〔左旁作「朿」〕下「韭」,字库无其字,暂以形近的「韲」代)。页脚附注已随 {{footer}} 截掉,
    // 这里只去记号与其后空格,保留编者所用代字「韲」,不另拟本字(2026-12-07)。
    errata: [['相x韲x* 也', '相韲也']],
  },
  {
    slug: 'zhuangzi-zapian',
    title: '庄子杂篇',
    pages: ['莊子/庚桑楚', '莊子/徐無鬼', '莊子/則陽', '莊子/外物', '莊子/寓言', '莊子/讓王', '莊子/盜跖', '莊子/說劍', '莊子/漁父', '莊子/列禦寇', '莊子/天下'],
    perPageChapter: true,
    exactChapters: 11,
    widenPunct: '()[]',   // 校勘记号「(太)[大]」「括[撮]」转全角,同外篇
  },
  // 列子(冲虚真经)8 篇,凑道家「老·庄·列」三经;子页 列子/X篇(带「篇」,张湛注本通行)。
  {
    slug: 'liezi',
    title: '列子',
    pages: ['列子/天瑞篇', '列子/黃帝篇', '列子/周穆王篇', '列子/仲尼篇', '列子/湯問篇', '列子/力命篇', '列子/楊朱篇', '列子/說符篇'],
    perPageChapter: true,
    exactChapters: 8,
  },
  // 文子(通玄真经,Wave 6):黄老道家,12 卷子页 文子/卷一…卷十二(一卷一篇:道原/精诚/九守/符言…)。
  {
    slug: 'wenzi',
    title: '文子',
    pages: ['文子/卷一', '文子/卷二', '文子/卷三', '文子/卷四', '文子/卷五', '文子/卷六', '文子/卷七', '文子/卷八', '文子/卷九', '文子/卷十', '文子/卷十一', '文子/卷十二'],
    perPageChapter: true,
    exactChapters: 12,
    inlineFixes: [
      { ch: 12, from: '酒征而不饮', to: '酒澄而不饮', reason: '「澂」(即澄)讹「徵」:《文子》四庫本作「酒澂」,《淮南子·精神训》同文作「酒澄而不飲」' },
    ],
  },
  // 黄庭内景经(Wave 6c):上清派存思养生经,36 章。「全覽」页是 {{:子页}} 转写壳,正文在分章子页,
  // 故取 太上黃庭內景玉經/上清章第一…沐浴章第三十六 36 个分章子页(perPageChapter)。
  {
    slug: 'huangting',
    title: '黄庭内景经',
    pages: [
      '太上黃庭內景玉經/上清章第一', '太上黃庭內景玉經/上有章第二', '太上黃庭內景玉經/口為章第三', '太上黃庭內景玉經/黃庭章第四',
      '太上黃庭內景玉經/中池章第五', '太上黃庭內景玉經/天中章第六', '太上黃庭內景玉經/至道章第七', '太上黃庭內景玉經/心神章第八',
      '太上黃庭內景玉經/肺部章第九', '太上黃庭內景玉經/心部章第十', '太上黃庭內景玉經/肝部章第十一', '太上黃庭內景玉經/腎部章第十二',
      '太上黃庭內景玉經/脾部章第十三', '太上黃庭內景玉經/膽部章第十四', '太上黃庭內景玉經/脾長章第十五', '太上黃庭內景玉經/上睹章第十六',
      '太上黃庭內景玉經/靈臺章第十七', '太上黃庭內景玉經/三關章第十八', '太上黃庭內景玉經/若得章第十九', '太上黃庭內景玉經/呼吸章第二十',
      '太上黃庭內景玉經/瓊室章第二十一', '太上黃庭內景玉經/常念章第二十二', '太上黃庭內景玉經/治生章第二十三', '太上黃庭內景玉經/隱景章第二十四',
      '太上黃庭內景玉經/五行章第二十五', '太上黃庭內景玉經/高奔章第二十六', '太上黃庭內景玉經/玄元章第二十七', '太上黃庭內景玉經/僊人章第二十八',
      '太上黃庭內景玉經/紫清章第二十九', '太上黃庭內景玉經/百榖章第三十', '太上黃庭內景玉經/心典章第三十一', '太上黃庭內景玉經/經歷章第三十二',
      '太上黃庭內景玉經/肝氣章第三十三', '太上黃庭內景玉經/肺之章第三十四', '太上黃庭內景玉經/隱藏章第三十五', '太上黃庭內景玉經/沐浴章第三十六',
    ],
    perPageChapter: true,
    exactChapters: 36,
    inlineFixes: [
      { ch: 4, from: '雷鸣电激神泯泯，黄庭内人', to: '黄庭内人', reason: '录入时误带上章末句:源页全篇繁体,独此句简体;诸本只见于第 3 章末' },
      { ch: 27, from: '玉𥫽金籥常完坚', to: '玉匙金籥常完坚', reason: '源页作生僻字 𥫽(⺮氏,2026-12-28 前被模板清洗掉,误记作脱字),修真十書本作「玉匙金龠」,梁丘子註「或為匙」' },
      { ch: 28, from: '舞锦蟠', to: '舞锦幡', reason: '梁丘子註本、修真十書本、蔣慎修《黃庭內外玉景經解》俱作「錦幡」' },
    ],
  },
  // 悟真篇(Wave 7):张伯端内丹经典,与参同契/黄庭同类。单页含张伯端自序+四组诗词+翁葆光
  // 注本附的「丹房宝鉴之图」(丹炉图解+名词对照表,后人注家附件、非张伯端原文)——
  // chapterHeaderRe 只认六个 == 标题 ==,丹房宝鉴之图不在其列,连同其下诸小标题(挨排四象生真
  // 土诗等 5 首附诗)一并归入「跳过」态,只留张伯端本人所著六部分。
  {
    slug: 'wuzhenpian',
    title: '悟真篇',
    pages: ['悟真篇'],
    chapterHeaderRe: /^(悟真篇序|七言四韵|七言绝句六十四首|西江月一十二首|绝句五首|读周易参同契)$/,
    continueSubHeadingRe: /^([一二三四五六七八九十百]+|又一首)$/, // 组内逐首编号是装饰性子标题,续入所属组章
    exactChapters: 6,
    inlineFixes: [
      { ch: 1, from: '运眉问之思', to: '运眉间之思', reason: '《悟真篇註疏》四庫本、《紫陽真人悟真篇註疏》、《悟真直指》俱作「眉間」' },
    ],
    widenPunct: ',',   // 序「兆质两仪,固一开根」两处半角逗号
  },
  // ══ 修心三种(owner 2026-08-05 点)══
  // 道藏此前只有丹经一路(参同契/黄庭/悟真篇)与义理一路(老庄列文子),
  // **唐代那一支「安心」的道书一部没有** —— 它们讲的是收心、去欲、止念,
  // 与佛家禅定、儒家主敬同属心性工夫,正是站内「心与静」概念聚类缺的道家那一角。
  //
  // ⚠️ 三书均含工法与成仙语(天隐子有节食、坐向；定观经列「得道七候」直至「延数万岁」)。
  // 原典照录照译是本站规矩,**注疏与延伸守道组铁律**:不宣化、不下成仙/长生断语、
  // 不演工法(不写几时行、如何坐、如何食),只作思想史与字词训诂——同黄庭内景经的处理。
  //
  // 坐忘论:司马承祯撰,单页 7 个 === 小节 === + 无题小序。不设 dropPreface,
  // 小序自成第 1 章(title null),故 8 章。
  { slug: 'zuowanglun', title: '坐忘论', pages: ['坐忘論'], exactChapters: 8, chapterTitles: ['小序'] },
  // 天隐子:同为司马承祯撰,8 节。页首 ==序== 是 {{:天隱子序}} 转写壳,fetch-dao 不解转写、
  // clean 后为空章而被滤掉;chapterHeaderRe 只认八节,序不入(已在 authorNote 说明)。
  // errata:《易简》末句底本作「学砼反为砼所病者有矣」——「砼」是现代造字(混凝土),唐代无此字,
  // 显系录文讹字。《正统道藏》太玄部本(DZ1026)作「学炁反为炁所病者有矣」:据 Kanseki
  // Repository(github.com/kanripo/KR5d0049)涵芬楼版(HFL)与三家本(ZTDZ)两份道藏录文,皆作「炁」
  // (2026-12-07 核;未见影印原页)。旁证:南宋曾慥《道枢》卷二述此书作「故学气者,
  // 反为气所病者有矣；学仙者,反为仙所迷」；四库本《说郛》卷七五上作「学无反为无所病者有矣」
  // (「无」是「炁」脱火)。「炁」即气,照道藏本用字,不改作「气」。
  {
    slug: 'tianyinzi',
    title: '天隐子',
    pages: ['天隱子'],
    chapterHeaderRe: /^(神仙|易简|渐门|斋戒|安处|存想|坐忘|神解)$/,
    exactChapters: 8,
    errata: [['学砼反为砼所病', '学炁反为炁所病']],
  },
  // 洞玄灵宝定观经:短经,单页无小节,全篇一章(末附七言颂)。
  { slug: 'dingguanjing', title: '洞玄灵宝定观经', pages: ['洞玄靈寶定觀經'], mergeChapters: true, exactChapters: 1 },
  // 抱朴子内篇(2026-12-23):葛洪,二十卷,一卷一章。底本「抱朴子/卷01…卷20」(清孙星衍校本一系的录文,有现代标点;
  // 与《四庫全書》本全文逐字对校过,明显的录文 / 转码讹字在下面订正,两本各自成文的异文一律照底本)。
  // 源页另有「附錄」(佚文、序跋),不是内篇正文,不收。卷十七各处「（圖片，N張符文）」是符图占位,剔。
  // 本书谈丹药、符箓、辟谷:原典照录;注疏与延伸守道组铁律(不宣化、不演工法、不述服食用量、不下成仙断语),同黄庭 / 悟真。
  {
    slug: 'baopuzi',
    title: '抱朴子内篇',
    pages: Array.from({ length: 20 }, (_, i) => `抱朴子/卷${String(i + 1).padStart(2, '0')}`),
    perPageChapter: true,
    titles: ['卷一 畅玄', '卷二 论仙', '卷三 对俗', '卷四 金丹', '卷五 至理', '卷六 微旨', '卷七 塞难', '卷八 释滞', '卷九 道意', '卷十 明本', '卷十一 仙药', '卷十二 辨问', '卷十三 极言', '卷十四 勤求', '卷十五 杂应', '卷十六 黄白', '卷十七 登涉', '卷十八 地真', '卷十九 遐览', '卷二十 祛惑'],
    exactChapters: 20,
    splitLong: 300,
    junkRe: /^（图片，/,
    // 源页的拆字 / 私用区字 / 断掉的标记(「<米台>」会被清洗当成标签整段剔掉),改成本字;字形据四庫本同处
    rawFixes: [
      { page: '抱朴子/卷01', from: '紛糸柔蜲<蟲，', to: '紛糅蜲蛇，' },
      { page: '抱朴子/卷06', from: '{山罪}嵬', to: '嶵嵬' },
      { page: '抱朴子/卷07', from: '蛣<蟲屈>', to: '蛣𧌑' },
      { page: '抱朴子/卷08', from: '木玄鳥*>之', to: '木䲻之' },
      { page: '抱朴子/卷12', from: '清{{PUA|\ue67f}}哉', to: '清腸哉' },
      { page: '抱朴子/卷12', from: '履{{PUA|\ue607}}登幢', to: '履絙登幢' },
      { page: '抱朴子/卷15', from: '<米台><米甫>', to: '𥹋䊇' },
      { page: '抱朴子/卷15', from: '玉<米台>丸', to: '玉𥹋丸' },
      { page: '抱朴子/卷16', from: '釜钅曆大戟', to: '釜䥶大戟' },
      { page: '抱朴子/卷16', from: '於钅曆中', to: '於䥶中' },
      { page: '抱朴子/卷17', from: '<口父>咀', to: '㕮咀' },
      { page: '抱朴子/卷17', from: '{藟系}名山', to: '虆名山' },
      { page: '抱朴子/卷20', from: '鷦明鳥*>', to: '鷦明' },
    ],
    // 卷二十三处「項●都」即项曼都(四庫本作「㬅」,「曼」的异体)
    errata: [['●', '曼'], ['戊巳', '戊己']],   // 「戊己」误作「戊巳」三处
    inlineFixes: [
      { ch: 1, from: '藻棁。。奋', to: '藻棁。奋', reason: '底本重句号' },
      { ch: 2, from: '水蛎为蛉', to: '水蛎为蛤', reason: '据四庫本,「蛤」讹「蛉」' },
      { ch: 3, from: '狝猴寿', to: '猕猴寿', reason: '「獼」讹「獮」' },
      { ch: 4, from: '娥眉山緌山', to: '峨眉山绥山', reason: '据四庫本' },
      { ch: 10, from: '袛足速困', to: '祗足速困', reason: '据四庫本,「祗」讹「袛」' },
      { ch: 11, from: '未夬丸', to: '未央丸', reason: '据四庫本,「央」讹「夬」' },
      { ch: 13, from: '宾士而喘逆', to: '奔驰而喘逆', reason: '底本「賓士」是转码时把「奔馳」误当车名所致,据四庫本' },
      { ch: 14, from: '亻敝然', to: '徶然', reason: '底本拆字,据四庫本' },
      { ch: 19, from: '生扆血', to: '生驼血', reason: '据四庫本' },
      { ch: 20, from: '遗至当', to: '遗至富', reason: '据四庫本,「富」讹「當」' },
    ],
  },
]

// ---------- 单页解析 ----------
function parsePage(wikitext, warnings, pageName, opts = {}) {
  const chapters = []
  let current = null
  let ended = false
  for (const line of wikitext.split('\n')) {
    if (ended || STOP_RE.test(line)) break
    // {{footer}} 是页尾模板:其后只有维基编者的页脚附注,不入正文(2026-12-07,《知北游》页尾
    // 「* True character resembles 敕 over 韭…見中文大辭典」一段英文字形说明曾被当成该章末段)。
    // 模板常与末段正文同行,故只截掉模板及其后,同行正文照收。
    const footerAt = line.indexOf('{{footer}}')
    const raw = footerAt >= 0 ? line.slice(0, footerAt) : line
    if (footerAt >= 0) ended = true
    const h = raw.match(/^(=+)\s*(.+?)\s*=+\s*$/)
    if (h) {
      const title = t2s(clean(h[2]))
      if (!title) continue
      // 注释/校勘类对照章节,跳过其下内容直到下一个标题
      if (/校勘|校注|注释|考异|凡例/.test(title)) {
        current = { skip: true, paragraphs: [] }
        continue
      }
      // 限定章题样式时,不匹配的标题(篇题/跋/音注等)同样进入跳过态,
      // 防止其下的序言/附录内容混入上一章(如王弼本下篇序、卷末跋)
      if (opts.chapterHeaderRe && !opts.chapterHeaderRe.test(title)) {
        // continueSubHeadingRe:已接受章内纯装饰性的子标题(如悟真篇「七言四韵」组内逐首编号
        // 一/二/三…/又一首)匹配此正则时,不新开跳过态、内容续入当前章;按标题文本精确匹配而非
        // 层级推断——源页层级不严格(丹房宝鉴之图虽为附件却与序同处 = 层级之下的更深层),
        // 层级比较会误吞非目标内容,故改用显式白名单(悟真篇专用开关,他书不设不受影响)。
        if (opts.continueSubHeadingRe && current && !current.skip && opts.continueSubHeadingRe.test(title)) {
          continue
        }
        current = { skip: true, paragraphs: [] }
        continue
      }
      current = { no: chapters.length + 1, title, paragraphs: [] }
      chapters.push(current)
      continue
    }
    const text = clean(raw.replace(/^[*#:;]+/, ''))
    if (isJunk(text)) continue
    let simp = t2s(text)
    if (opts.junkRe?.test(simp)) continue
    for (const [from, to] of opts.errata ?? []) simp = simp.split(from).join(to)
    if (!current) {
      current = { no: 1, title: null, paragraphs: [] }
      chapters.push(current)
    }
    current.paragraphs.push({ original: simp, translation: null })
  }
  let kept = chapters.filter((c) => !c.skip && c.paragraphs.length > 0)
  if (opts.dropPreface) {
    const firstTitled = kept.findIndex((c) => c.title !== null)
    if (firstTitled > 0) kept = kept.slice(firstTitled)
  }
  if (!kept.length) warnings.push(`${pageName}: 解析后无任何章节`)
  return kept
}

// ---------- 主流程 ----------
async function main() {
  const warnings = []
  const errors = []
  const trPath = path.join(ROOT, 'scripts/authored/dao-translations.json')
  const translations = fs.existsSync(trPath) ? JSON.parse(fs.readFileSync(trPath, 'utf8')) : {}

  const allPages = BOOKS.flatMap((b) => b.pages)
  const pages = await fetchPages(allPages)

  fs.mkdirSync(OUT_DIR, { recursive: true })
  const summary = []

  for (const book of BOOKS) {
    let chapters = []
    if (book.perPageChapter) {
      for (const page of book.pages) {
        // rawFixes(抱朴子,2026-12-23):[[源页原串, 改成]…],在解析之前改源码里的拆字 / 占位标记(「<米台>」会被当成标签剔掉),每条须恰命中一处
        let src = pages[page]
        for (const fx of (book.rawFixes ?? []).filter((x) => x.page === page)) {
          if (src.split(fx.from).length !== 2) errors.push(`${page}: rawFixes「${fx.from}」命中 ${src.split(fx.from).length - 1} 处(须恰一处)`)
          else src = src.replace(fx.from, () => fx.to)
        }
        const sub = parsePage(src, warnings, page, book)
        const title = t2s(page.split('/')[1] ?? page)
        const paragraphs = sub.flatMap((c) => c.paragraphs)
        if (paragraphs.length) chapters.push({ no: chapters.length + 1, title, paragraphs })
        else warnings.push(`${page}: 无正文段落`)
      }
    } else {
      // 多页顺次解析(参同契章子页/阴符经校对页),章跨页续接
      for (const page of book.pages) {
        const sub = parsePage(pages[page], warnings, page, book)
        for (const c of sub) {
          if (c.title === null && chapters.length) {
            // 无题内容续接上一章(校对页跨页断章)
            chapters[chapters.length - 1].paragraphs.push(...c.paragraphs)
          } else {
            chapters.push(c)
          }
        }
      }
      if (book.dropPreface) {
        const firstTitled = chapters.findIndex((c) => c.title !== null)
        if (firstTitled > 0) chapters = chapters.slice(firstTitled)
      }
    }
    if (book.mergeChapters && chapters.length > 1) {
      chapters = [{ no: 1, title: null, paragraphs: chapters.flatMap((c) => c.paragraphs) }]
    }
    if (book.mergeParagraphs) {
      chapters = chapters.map((c) => ({
        ...c,
        paragraphs: [{ original: c.paragraphs.map((p) => p.original).join(''), translation: null }],
      }))
    }
    chapters = chapters.map((c, i) => ({ no: i + 1, title: c.title, paragraphs: c.paragraphs }))
    // chapterTitles:按序补/改章题(坐忘论首章是无题小序,源页给不出题名)。
    // 只补空位不覆盖已有题,越界与多余项一律忽略。
    if (book.chapterTitles) {
      chapters.forEach((c, i) => { if (!c.title && book.chapterTitles[i]) c.title = book.chapterTitles[i] })
    }

    // titles:整套章题直接给定(抱朴子:源页名只是「卷01」),与只补空位的 chapterTitles 不同
    if (book.titles) chapters.forEach((c, i) => { c.title = book.titles[i] ?? c.title })
    // inlineFixes:{ch, from, to, reason},段内勘误,每条须恰命中一处(与 fetch-corpus 同一约定);splitLong:过长的段按句末切开
    for (const fx of book.inlineFixes ?? []) {
      const hits = (chapters[fx.ch - 1]?.paragraphs ?? []).filter((p) => p.original.includes(fx.from))
      const n = hits.reduce((k, p) => k + p.original.split(fx.from).length - 1, 0)
      if (n !== 1) { errors.push(`${book.title}: inlineFixes 第 ${fx.ch} 章「${fx.from}」命中 ${n} 处(须恰一处)`); continue }
      hits[0].original = hits[0].original.replace(fx.from, () => fx.to)
    }
    if (book.splitLong) splitLong(chapters, book.splitLong)

    if (book.exactChapters && chapters.length !== book.exactChapters) {
      errors.push(`${book.title}: 应恰 ${book.exactChapters} 章,实得 ${chapters.length}`)
    }

    // widenPunct:原文层残留的半角标点 / 括号转全角(2026-12-07),与 fetch-corpus 同一规则,见 scripts/lib/punct-width.mjs
    // 按书归正的字形(2026-12-07,定观经「諠」→「喧」),与 fetch-corpus 同一张 BOOK_FORMS
    if (BOOK_FORMS[`dao/${book.slug}`]) {
      for (const c of chapters) {
        if (c.title) c.title = bookForm(`dao/${book.slug}`, c.title)
        for (const p of c.paragraphs) p.original = bookForm(`dao/${book.slug}`, p.original)
      }
    }
    if (book.widenPunct) {
      let n = 0
      for (const c of chapters) for (const p of c.paragraphs) {
        const r = widenPunct(p.original, book.widenPunct)
        p.original = r.text
        n += r.n
        for (const s of r.skipped) warnings.push(`${book.title} 第${c.no}章: 半角符号紧挨 ASCII 未转「${s}」`)
      }
      if (n) console.log(`  ${book.title} 半角转全角: ${n} 处`)
    }

    // 合并人工译文(章号 → 段序数组)
    const bookTr = translations[book.slug] ?? {}
    let trCount = 0
    for (const c of chapters) {
      const paras = bookTr[String(c.no)]
      if (!paras) continue
      c.paragraphs.forEach((p, i) => {
        if (paras[i]) {
          p.translation = paras[i]
          trCount++
        }
      })
    }

    const out = { book: book.slug, title: book.title, chapters }
    fs.writeFileSync(path.join(OUT_DIR, `${book.slug}.json`), JSON.stringify(out, null, 2) + '\n')
    const paraTotal = chapters.reduce((n, c) => n + c.paragraphs.length, 0)
    summary.push(`${book.title}: ${chapters.length} 章,${paraTotal} 段,译文 ${trCount} 段`)
  }

  for (const w of warnings) console.warn('⚠', w)
  for (const s of summary) console.log(s)
  if (errors.length) {
    for (const e of errors) console.error('✗', e)
    process.exit(1)
  }
  console.log(`已写入 ${OUT_DIR}(${BOOKS.length} 部)`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
