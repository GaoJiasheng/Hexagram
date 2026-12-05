// 读法页(书桌读法包回流网站,docs/desk-reading-spec.md §7.1)的路径约定。**唯一一处定义**,
// 构建期(scripts/build-study-assets.mjs、build-content-assets.mjs、check-links.mjs)与运行时共用。
//
// 一本书桌书一张读法页,地址 /<站>/<slug>/dufa。两处例外:
//   · 周易 = 站内 64 卦 + 十翼五种,不是一个 slug;照书级导读 /yijing/zhouyi/daodu 的样子挂在 /yijing/zhouyi/dufa
//   · 庄子 = 内 / 外 / 杂三篇三个 slug;照寓言页 /dao/zhuangzi/fables 的样子挂在 /dao/zhuangzi/dufa
export const PAGE_AT = {
  yijing: ['yijing', 'zhouyi'],
  zhuangzi: ['dao', 'zhuangzi'],
}
/** 书桌书 id + 它在站内的第一本书 → 读法页路径。 */
export function dufaPath(id, corpus, slug) {
  const [c, s] = PAGE_AT[id] || [corpus, slug]
  return `/${c}/${s}/dufa`
}
/** 读法页上各节的中文名(页内导航与节标题)。 */
export const SECTION_NAMES = {
  outlines: '全书结构', indexes: '第二目录', sets: '汇读', skeleton: '论证骨架', paths: '筛读路径',
  recite: '背诵', xrefs: '书里的互指', stanzas: '叠章', evidence: '凭什么说它是伪书', tricks: '五部同一个模子',
  dissect: '拆这一卷', flaws: '破绽',
}
/** 汇读的 kind → 组名。 */
export const SET_KINDS = { person: '人物', concept: '概念', motif: '母题', topic: '话题', line: '爻', pair: '对举', poet: '作者', form: '词牌 · 曲牌', formula: '方' }
/** 互指的 kind → 组名与两头的说法。 */
export const XREF_KINDS = {
  quote: { name: '引用', from: '引', to: '所引' },
  echo: { name: '重出', from: '这一处', to: '又见' },
  gloss: { name: '解说', from: '解说', to: '所解' },
  sequel: { name: '接着讲', from: '这一处', to: '接着讲' },
  rebut: { name: '驳论', from: '驳', to: '所驳' },
}
/** 破绽的 kind → 名字(docs/desk-reading-spec.md §5.1 M)。 */
export const FLAW_KINDS = { misquote: '引文对不上', unsourced: '出处待考', staged: '做旧的痕迹', selfclash: '自相矛盾', history: '偷换史事' }
/** 书目录页「这本书的形状」里那个专页(texts.json shape)在读法页上挂在哪一节;没写的挂「全书结构」。 */
export const RELATED_AT = { lunyu: 'sets', mengzi: 'sets', zhuangzi: 'indexes', shijing: 'indexes' }
