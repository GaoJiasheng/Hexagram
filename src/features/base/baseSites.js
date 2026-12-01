// 组包(概念卡 / 典故 / 入门十课)回流网站:组 → 站的对应表。**唯一一处定义**,
// 构建期(scripts/build-base-assets.mjs、build-content-assets.mjs、check-links.mjs)与运行时共用。
// 组包格式见 docs/desk-reading-spec.md §6.4b;回流的做法见同文 §7。
//
// 概念组:组包里有 concepts 的组,各在一个站上出一页概念卡 `/<站>/cards`。
//   title  页头题名(owner / 主会话定)   seal 抽屉印章字   tag 阅读页气泡里那一行的小签(缺省「概念」)
//   disclaimer  页顶守红线的一行声明——一律沿用站内现成措辞(出处写在旁边),不新造;页面渲染时前面加「⚠ 」(同书架)
export const CONCEPT_GROUPS = {
  mingli: {
    site: 'mingli', title: '概念卡', seal: '数',
    desc: '九部命书共用的底座与术语：一张卡讲清一个词，前置、判法、书证都挂回原文。',
    // MingliHomePage.jsx 首页声明原句
    disclaimer: '研习不断命：本组是命理典籍的文献研读。原典中的断语照译不讳，但注疏与白话只作训诂与学说史，不为之背书，也不提供任何算命或预测。',
  },
  zhongyi: {
    site: 'zhongyi', title: '概念卡', seal: '和',
    desc: '六部医书反复用到的名目：一张卡讲清一个词，挂回原文出处。',
    // ZhongyiHomePage.jsx 书架声明原句(书架渲染时前面加「⚠ 」)
    disclaimer: '古籍研习，非医疗建议;脉法方药不作诊疗依据，身体不适请就医。',
  },
  fo: {
    site: 'fo', title: '名相卡', seal: '空', tag: '名相',
    desc: '十部经里的名相：一张卡讲清一个名相，各经怎么说并陈，挂回原文。',
    // AboutPage.jsx「释典(佛)」一条原句
    disclaimer: '研习不宣化,不下吉凶 / 果报断语。',
  },
  xin: {
    site: 'xin', title: '心学概念', seal: '心',
    desc: '《传习录》《大学问》里的核心词：一张卡讲清一个词，前置与书证挂回原文。',
  },
  lixue: {
    site: 'ru', title: '理学概念 ·《近思录》', seal: '理',
    desc: '《近思录》里的理学名目：一张卡讲清一个词，前置与书证挂回原文。',
  },
  dao: {
    site: 'dao', title: '内丹隐语', seal: '道', tag: '隐语',
    desc: '《参同契》《悟真篇》《黄庭经》的隐语：一张卡讲一个隐语的字面与各书出处。',
    // src/data/reading-home.json dao 组内丹一路的 note 原句
    disclaimer: '借卦象与隐语讲炼养；本站只读取象，不演工法。',
  },
  yijing: {
    site: 'yijing', title: '占辞与爻位', seal: '易',
    desc: '卦爻辞里反复出现的占辞套语与爻位名目：只讲字义与各家训释。',
  },
}

// 典故组:组包里只有 allusions 的组(诗词曲、古文、儒法兵纵横),各书出一页「这本书用到的典故」`/<站>/<书>/diangu`。
// 近思录归理学概念组(一书多组的规则见 §6.4b 末),它的典故随理学组走,页在 /ru/jinsilu/diangu。
export const ALLUSION_GROUPS = {
  guwen: { site: 'guwen' }, tangshi: { site: 'tangshi' }, songci: { site: 'songci' }, yuanqu: { site: 'yuanqu' },
  ru: { site: 'ru' }, fa: { site: 'fa' }, zong: { site: 'zong' }, bing: { site: 'bing' },
}

/** 站 key → 站首页路径(易经首页在 /yijing,其余 /<站>)。 */
export const siteHome = (site) => `/${site}`
/** 概念组的概念卡页路径。 */
export const cardsPath = (group) => (CONCEPT_GROUPS[group] ? `${siteHome(CONCEPT_GROUPS[group].site)}/cards` : null)
/** 站 → 概念组(一站至多一个概念组)。 */
export const conceptGroupOfSite = (site) => Object.keys(CONCEPT_GROUPS).find((g) => CONCEPT_GROUPS[g].site === site) || null
export const COURSE_PATH = '/mingli/course'
/** 典故页路径(书在站内的 corpus / slug)。 */
export const dianguPath = (corpus, slug) => `/${corpus}/${slug}/diangu`

// 卡按 id 分片:分片号 = FNV-1a(id) % 片数。前后端同一算法,index.json 只记片数与文件名。
export function chunkOf(id, n) {
  let h = 2166136261
  for (const ch of String(id)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) }
  return ((h >>> 0) % n)
}
