// 纵横概念表(鬼谷子、战国策选)的审订规则(主会话 2026-12-02)。两书的详注几乎不重复注同一个词(最高频只有 8 次),Codex 初稿 35 条
// 多是官名、礼数(上将军、太傅、执珪、太牢、郊迎……),不成概念表。这一组只立一小套:《鬼谷子》各篇自己的名目——它们就是书里的术语,
// 不懂读不下去。守纵横的口径:只作乱世的思想史标本,讲清它说了什么、怎么说,看穿而不教用,不作处世信条与话术教程。执行在 ../concepts-review.mjs。
const KEEP = new Set(['阴阳', '捭阖', '圣人'])
export const DROP = new Set()
export const dropIf = (name) => !KEEP.has(name)
export const MERGE = {}
export const GROUPS = []
export const ADD = [
  { id: 'fanting', name: '反听', aliases: ['象比'], tier: 'concept', needs: ['baihe'], why: '《反应》篇:「欲闻其声反默」「以象动之」。' },
  { id: 'neijian', name: '内揵', aliases: [], tier: 'concept', needs: ['baihe'], why: '《内揵》篇名:君臣之间靠什么结得牢。' },
  { id: 'dixi', name: '抵巇', aliases: [], tier: 'concept', needs: ['shengren'], why: '《抵巇》篇名:巇是裂缝,抵是堵或击。' },
  { id: 'feiqian', name: '飞箝', aliases: ['钩箝'], tier: 'concept', needs: ['chuai'], why: '《飞箝》篇名。' },
  { id: 'wuhe', name: '忤合', aliases: [], tier: 'concept', needs: ['shengren'], why: '《忤合》篇名:背此则合彼。' },
  { id: 'chuai', name: '揣', aliases: ['揣情', '量权', '度权量能'], tier: 'concept', needs: ['baihe'], why: '《揣》篇:量天下之权、揣诸侯之情。' },
  { id: 'mo', name: '摩', aliases: [], tier: 'concept', needs: ['chuai'], why: '《摩》篇:「摩者,揣之术也」。' },
  { id: 'quan', name: '权', aliases: [], tier: 'concept', needs: ['chuai'], why: '《权》篇论言辞的种类与得失。' },
  { id: 'mou', name: '谋', aliases: ['计谋'], tier: 'concept', needs: ['quan'], why: '《谋》篇;《战国策》诸篇反复出现。' },
  { id: 'jue', name: '决', aliases: [], tier: 'concept', needs: ['mou'], why: '《决》篇:「为人凡决物,必托于疑者」。' },
  { id: 'yangzhi', name: '养志', aliases: ['实意', '分威', '散势', '转圆'], tier: 'concept', needs: ['shengren'], why: '《本经阴符七术》的名目。' },
  { id: 'lianheng', name: '连横', aliases: ['合从'], tier: 'concept', needs: [], why: '《战国策》所记说辞的两个方向;策文「合纵」作「合从」。' },
]
export const BASIC = ['阴阳', '圣人', '捭阖']
export const ALIAS_ADD = {}
export const NEEDS_SET = { 阴阳: [], 圣人: [], 捭阖: ['yinyang'] }
export const NEEDS_ADD = {}
export const ALSO = { 捭阖: ['开阖', '开闭'], 养志: ['盛神', '持枢'], 反听: ['反以知彼', '钓语'] }
export const REWIRE = {}
