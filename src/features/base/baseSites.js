// 组包(概念卡 / 典故 / 带读十课)回流网站:组 → 站的对应表。**唯一一处定义**,
// 构建期(scripts/build-base-assets.mjs、build-content-assets.mjs、check-links.mjs)与运行时共用。
// 组包格式见 docs/desk-reading-spec.md §6.4b;回流的做法见同文 §7。
//
// 概念组:组包里有 concepts 的组,各在一个站上出一页概念卡、一页带读(组包有 course 才有内容)。
//   site   卡页所在的站(一站可挂几个组;一本书只归一个概念组,见 §6.4b「一书多组」)
//   slug   一站挂几个组时,这一组在路径里的名字(缺省用组名)
//   title  页头题名(owner / 主会话定)   short 简称(带读页的题名「<简称>带读十课」)   seal 抽屉印章字
//   tag    阅读页气泡里那一行的小签(缺省「概念」)   sub 站首页入口那一行的小字
//   disclaimer  页顶守红线的一行声明——一律沿用站内现成措辞(出处写在旁边),不新造;页面渲染时前面加「⚠ 」(同书架)
// **次序有意义**:同一站的几个组,先列的排在前面(站首页入口、汇总页);老链接 `/<站>/cards?c=<id>` 落到汇总页时,
// 按这个次序找第一个有这张卡的组——所以先有的组(内丹、理学)排在后来的组(老庄、儒家)前面。
//
// 路径:一站只挂一个组 → 卡页 `/<站>/cards`、带读 `/<站>/course`;
//       一站挂几个组 → 各组 `/<站>/cards/<slug>`、`/<站>/course/<slug>`,`/<站>/cards` 与 `/<站>/course` 是汇总页。
// App.jsx 的路由照这个规则写成字面量(check-links 只认字面量);新增一站时 App.jsx 两处站名数组各加一项,
// 一站从一个组变成几个组时,把各组的 `/<站>/cards/<slug>`、`/<站>/course/<slug>` 补进 App.jsx。
export const CONCEPT_GROUPS = {
  mingli: {
    site: 'mingli', title: '概念卡', short: '命理', seal: '数',
    desc: '九部命书共用的底座与术语：一张卡讲清一个词，前置、判法、书证都挂回原文。',
    sub: '干支、十神、月令、格局……九部命书共用的底座与术语，一张卡讲清一个词。',
    // MingliHomePage.jsx 首页声明原句
    disclaimer: '研习不断命：本组是命理典籍的文献研读。原典中的断语照译不讳，但注疏与白话只作训诂与学说史，不为之背书，也不提供任何算命或预测。',
  },
  zhongyi: {
    site: 'zhongyi', title: '概念卡', short: '医书', seal: '和',
    desc: '六部医书反复用到的名目：一张卡讲清一个词，挂回原文出处。',
    sub: '阴阳、五脏、六腑、经络、津液……医书反复用到的名目，一张卡讲清一个词。',
    // ZhongyiHomePage.jsx 书架声明原句(书架渲染时前面加「⚠ 」)
    disclaimer: '古籍研习，非医疗建议；脉法方药不作诊疗依据，身体不适请就医。',
  },
  fo: {
    site: 'fo', title: '名相卡', short: '名相', seal: '空', tag: '名相',
    desc: '十部经里的名相：一张卡讲清一个名相，各经怎么说并陈，挂回原文。',
    sub: '菩提、自性、般若、空……一张卡讲清一个名相，各经说法并陈。',
    // AboutPage.jsx「释典(佛)」一条原句
    disclaimer: '研习不宣化,不下吉凶 / 果报断语。',
  },
  xin: {
    site: 'xin', title: '心学概念', short: '心学', seal: '心',
    desc: '《传习录》《大学问》里的核心词：一张卡讲清一个词，前置与书证挂回原文。',
    sub: '良知、格物、知行合一……一张卡讲清一个词，前置与书证挂回原文。',
  },
  lixue: {
    site: 'ru', slug: 'lixue', title: '理学概念 ·《近思录》', short: '理学', seal: '理',
    desc: '《近思录》里的理学名目：一张卡讲清一个词，前置与书证挂回原文。',
    sub: '《近思录》里的太极、理、性、诚、敬……一张卡讲清一个词。',
  },
  rujia: {
    site: 'ru', slug: 'rujia', title: '儒家概念 · 四书与《荀子》', short: '儒家', seal: '仁',
    desc: '《论语》《孟子》《大学》《中庸》《荀子》里的核心词：一张卡讲清一个词，前置与书证挂回原文。',
    sub: '仁、义、礼、性、天命、君子……四书与《荀子》的核心词，一张卡讲清一个词。',
  },
  dao: {
    site: 'dao', slug: 'neidan', title: '内丹隐语', short: '内丹隐语', seal: '道', tag: '隐语',
    desc: '《参同契》《悟真篇》《黄庭经》的隐语：一张卡讲一个隐语的字面与各书出处。',
    sub: '铅汞、龙虎、坎离……内丹三书的隐语，只讲字面与各书出处。',
    // src/data/reading-home.json dao 组内丹一路的 note 原句
    disclaimer: '借卦象与隐语讲炼养；本站只读取象，不演工法。',
  },
  laozhuang: {
    site: 'dao', slug: 'laozhuang', title: '老庄概念', short: '老庄', seal: '玄',
    desc: '《道德经》《庄子》《列子》《文子》里的核心词：一张卡讲清一个词，前置与书证挂回原文。',
    sub: '道、德、自然、无为、有无……老庄列文四书的核心词，一张卡讲清一个词。',
    // src/data/dao/school.json 家级导读「一家之来路」末节原句
    disclaimer: '本站作思想史与文献研读，不作宗教宣化，不下吉凶、福报、成仙一类断语，不演内丹工法；丹道与存思术语只作文献训读。',
  },
  yijing: {
    site: 'yijing', title: '占辞与爻位', short: '占辞', seal: '易',
    desc: '卦爻辞里反复出现的占辞套语与爻位名目：只讲字义与各家训释。',
    sub: '元亨利贞、吉凶悔吝、当位得中……占辞与爻位名目，只讲字义与各家训释。',
  },
  fajia: {
    site: 'fa', title: '法家概念', short: '法家', seal: '法',
    desc: '《韩非子》《商君书》《慎子》《尹文子》里的名目：一张卡讲清一个词，前置与书证挂回原文。',
    sub: '法、术、势、名、赏罚……四部法家书的名目，一张卡讲清一个词。',
    // AboutPage.jsx「诸子(法 / 墨 / 兵 / 纵横)」一条原句
    disclaimer: '思想史视角,如实呈现其面目,不作现代政治影射、不作权术施用教程。',
  },
  bingjia: {
    site: 'bing', title: '兵家概念', short: '兵家', seal: '兵',
    desc: '武经七书里的名目：一张卡讲清一个词，前置与书证挂回原文。',
    sub: '道、将、形、势、虚实、奇正……武经七书的名目，一张卡讲清一个词。',
    // src/data/bing/school.json 家级导读末节原句
    disclaimer: '本组守思想史与文献史视角：不作兵法实操教程，不作现代商战、职场或权术发挥，不在诸家之间评定高下。',
  },
  mojia: {
    site: 'mo', title: '墨家概念', short: '墨家', seal: '兼',
    desc: '《墨子》里的核心词：十论与墨经的名目，一张卡讲清一个词，前置与书证挂回原文。',
    sub: '义、利、兼爱、天志、尚同……《墨子》的核心词，一张卡讲清一个词。',
    // src/data/mo/school.json 家级导读原句(原文的加粗记号不录)
    disclaimer: '本站作思想史与文献研读，不作现代政治影射，不作组织术或权术的发挥。',
  },
  zongheng: {
    site: 'zong', title: '纵横概念', short: '纵横', seal: '衡',
    desc: '《鬼谷子》与《战国策》里的名目：一张卡讲清一个词，挂回原文。',
    sub: '捭阖、反听、飞箝、揣摩……纵横之书的名目，一张卡讲清一个词。',
    // ZongHomePage.jsx 书架副题原句
    disclaimer: '以思想史视角研读，不作权术教程。',
  },
  chushi: {
    site: 'moulue', title: '处世概念 ·《长短经》与清言', short: '处世清言', seal: '清',
    desc: '《长短经》与《菜根谭》《围炉夜话》《小窗幽记》里的名目：一张卡讲清一个词，挂回原文。',
    sub: '君子、名利、淡泊、心体、气节……一部《长短经》、三部清言里的名目，一张卡讲清一个词。',
    // src/data/reading-home.json moulue 组真书一区的 note 原句
    disclaimer: '一部唐人论权变的《长短经》，三部明清的处世清言；取思想史与处世研习的视角读。',
  },
  shici: {
    site: 'tangshi', title: '诗词曲名目', short: '诗词曲', seal: '诗', tag: '名目',
    desc: '《诗经》、唐诗、宋词、元曲里的体裁名目与常见语汇：一张卡讲清一个词，挂回原文。',
    sub: '小序、小令、套数、长亭、东篱……诗词曲的体裁名目与语汇，一张卡讲清一个词。',
    // src/data/tangshi/school.json 家级导读末节原句(原文的加粗记号不录)
    disclaimer: '本组守文学史视角：不作心灵鸡汤、不作励志格言、不给任何一首诗写「人生启示」；不作现实影射；本事传说与史实分开标注；不在诸家之间评定高下。',
  },
  wenti: {
    site: 'guwen', title: '古文名目', short: '古文', seal: '文', tag: '名目',
    desc: '《古文观止》与课本古文里的称谓、礼制与文体名目：一张卡讲清一个词，挂回原文。',
    sub: '寡人、足下、再拜、会盟、太史公……古文里的称谓与名目，一张卡讲清一个词。',
    // src/data/guwen/school.json 家级导读末节原句(原文的加粗记号不录)
    disclaimer: '本组守文章学与文献研习视角：不作心灵鸡汤、不作励志格言与人生启示；史传文按史事训读，不作现代政治影射；论说文（如《原道》辟老佛）如实呈现其立场，不替古人站队，也不评定各家高下。',
  },
}

// 典故组:组包里只有 allusions 的组(诗词曲、古文、儒法兵纵横,另各组的 *dg 出典批次)。
// 一书多组的规则(§6.4b 末):用处落在概念组的书上的典故,构建时整条并进那个概念组(id 加来源组前缀),
// 典故页 `/<书所在站>/<书>/diangu` 由书所归的组出;书全归了概念组的典故组只剩引用,不另出分片。
export const ALLUSION_GROUPS = {
  guwen: { site: 'guwen' }, tangshi: { site: 'tangshi' }, songci: { site: 'songci' }, yuanqu: { site: 'yuanqu' },
  ru: { site: 'ru' }, fa: { site: 'fa' }, zong: { site: 'zong' }, bing: { site: 'bing' },
  daodg: { site: 'dao' }, fodg: { site: 'fo' }, modg: { site: 'mo' }, mouluedg: { site: 'moulue' },
  xindg: { site: 'xin' }, zhongyidg: { site: 'zhongyi' }, minglidg: { site: 'mingli' },
}

/** 站 key → 站首页路径(易经首页在 /yijing,其余 /<站>)。 */
export const siteHome = (site) => `/${site}`
/** 一站挂的概念组(按 CONCEPT_GROUPS 的次序)。 */
export const conceptGroupsOfSite = (site) => Object.keys(CONCEPT_GROUPS).filter((g) => CONCEPT_GROUPS[g].site === site)
/** 挂了概念组的站(按 CONCEPT_GROUPS 的次序,去重)。 */
export const conceptSites = () => [...new Set(Object.values(CONCEPT_GROUPS).map((m) => m.site))]
const multi = (g) => conceptGroupsOfSite(CONCEPT_GROUPS[g].site).length > 1
const groupPath = (g, kind) => {
  const m = CONCEPT_GROUPS[g]
  if (!m) return null
  return multi(g) ? `${siteHome(m.site)}/${kind}/${m.slug || g}` : `${siteHome(m.site)}/${kind}`
}
/** 概念组的概念卡页路径。 */
export const cardsPath = (g) => groupPath(g, 'cards')
/** 概念组的带读页路径(组包有 course 才有内容)。 */
export const coursePath = (g) => groupPath(g, 'course')
/** 一站挂几个组时的汇总页(`/<站>/cards`、`/<站>/course` 同一页);一站一组时 null。 */
export const hubPath = (site) => (conceptGroupsOfSite(site).length > 1 ? `${siteHome(site)}/cards` : null)
/** 带读页的题名:命理沿用「命理入门十课」,其余「<简称>带读<课数>课」。 */
export function courseTitle(g, n = 10) {
  if (g === 'mingli') return '命理入门十课'
  return `${CONCEPT_GROUPS[g]?.short || ''}带读${numeral(n)}课`
}
/** 1–99 的汉字数字(十、十二、二十)。 */
export function numeral(n) {
  const d = '〇一二三四五六七八九'
  if (!Number.isInteger(n) || n < 1 || n > 99) return String(n)
  if (n < 10) return d[n]
  const t = Math.floor(n / 10), u = n % 10
  return `${t === 1 ? '' : d[t]}十${u ? d[u] : ''}`
}
/** 典故页路径(书在站内的 corpus / slug)。 */
export const dianguPath = (corpus, slug) => `/${corpus}/${slug}/diangu`
/**
 * 典故入口的下限:一本书用到的典故不足这么多条,书目录页 / 书页入口行不给「这本书用到的典故」(一两条撑不起一页);
 * 典故页本身照出、可直达(注释气泡里的「典故 ›」走卡抽屉,不靠它)。check-links 据此列出被收起入口的书。
 */
export const DIANGU_ENTRY_MIN = 3
export const dianguEntryShown = (n) => Number(n) >= DIANGU_ENTRY_MIN

// 卡按 id 分片:分片号 = FNV-1a(id) % 片数。前后端同一算法,index.json 只记片数与文件名。
export function chunkOf(id, n) {
  let h = 2166136261
  for (const ch of String(id)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) }
  return ((h >>> 0) % n)
}
