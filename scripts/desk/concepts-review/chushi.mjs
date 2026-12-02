// 谋略真书概念表(长短经、菜根谭、小窗幽记、围炉夜话)的审订规则(主会话 2026-12-02)。Codex 初稿 108 条;《长短经》的详注多是人名、
// 地名、官名(丞相、大将军、益州牧、禅位、薨……),这些是名物,不立卡。这一组收两样:一是《长短经》自己的体例与题目(议曰、反经、王霸、
// 知人、权变、势运),二是三部清言共用的那套词(尘情、性天、心体、天机、淡泊、幽人、冷眼……)。
// 守真书的口径:思想史与处世研习的视角,不作成功学、心灵鸡汤,不教权术,不作人生启示。执行在 ../concepts-review.mjs。
const KEEP = new Set(['议曰', '是曰', '非曰', '论曰', '幽人', '山人', '冷眼', '尘情', '性天', '心体', '真机', '苦海', '淡泊', '出世', '清福', '真境', '烟霞', '轩冕',
  '和气', '天机', '正气', '气节', '清虚', '渣滓', '逃名', '杀机', '冰壶', '会心', '世法', '君子', '小人', '士君子'])
export const DROP = new Set()
export const dropIf = (name) => !KEEP.has(name)
export const MERGE = {
  议曰: ['是曰', '非曰', '论曰'],
  幽人: ['山人'],
  君子: ['小人', '士君子'],
  天机: ['真机'],
  心体: ['真境'],
}
export const GROUPS = []
export const ADD = [
  { id: 'fanjing', name: '反经', aliases: [], tier: 'concept', needs: ['yiyue'], why: '《长短经》的篇名与作法:一事正说之后再从反面说;书名「长短」即此。' },
  { id: 'wangba', name: '王霸', aliases: ['王道', '霸道'], tier: 'concept', needs: [], why: '《长短经》自序称「王霸机权、正变长短之术」。' },
  { id: 'zhiren', name: '知人', aliases: [], tier: 'concept', needs: [], why: '《长短经》十七段用到,量才、品目诸篇之题。' },
  { id: 'quanbian', name: '权变', aliases: ['通变', '适变'], tier: 'concept', needs: ['fanjing'], why: '《长短经》论因时制宜;清言里亦见。' },
  { id: 'shiyun', name: '势运', aliases: [], tier: 'concept', needs: ['quanbian'], why: '《长短经》论时势与运数。' },
  { id: 'fugui', name: '富贵', aliases: [], tier: 'basic', needs: [], why: '四书五十余段;清言反复拿来与道德、闲、淡相对。' },
  { id: 'mingli', name: '名利', aliases: ['功名'], tier: 'basic', needs: [], why: '清言三书的对手词。' },
  { id: 'shiyu', name: '嗜欲', aliases: ['人欲'], tier: 'basic', needs: [], why: '四书皆见;与天理、天机相对。' },
  { id: 'chushi2', name: '处世', aliases: ['立身'], tier: 'basic', needs: [], why: '清言三书的总题。' },
  { id: 'xian', name: '闲', aliases: [], tier: 'basic', needs: [], why: '《小窗幽记》九十余段;清言的底色。' },
  { id: 'jixin', name: '机心', aliases: ['机械'], tier: 'concept', needs: ['tianji'], why: '语出《庄子》,《菜根谭》《小窗幽记》沿用。' },
  { id: 'hanyang', name: '涵养', aliases: [], tier: 'concept', needs: ['xinti'], why: '《围炉夜话》《小窗幽记》论工夫。' },
  { id: 'keqi', name: '客气', aliases: ['意气'], tier: 'concept', needs: ['zhengqi'], why: '《菜根谭》「客气」指一时浮动之气,非今义。' },
  { id: 'zhuo', name: '拙', aliases: ['巧'], tier: 'concept', needs: ['jixin'], why: '「大巧若拙」一路;四书皆以拙巧对举。' },
  { id: 'shanlin', name: '山林', aliases: ['市朝'], tier: 'concept', needs: ['youren'], why: '清言里仕与隐的两端。' },
  { id: 'qu', name: '趣', aliases: [], tier: 'concept', needs: ['xian'], why: '《小窗幽记》五十余段、《菜根谭》二十余段;晚明清言的关键词。' },
  { id: 'su', name: '俗', aliases: ['雅'], tier: 'concept', needs: ['qu'], why: '清言以雅俗论人论物。' },
  { id: 'qixiang', name: '气象', aliases: [], tier: 'concept', needs: ['hanyang'], why: '《菜根谭》七见;承宋儒语。' },
  { id: 'dushu', name: '读书', aliases: [], tier: 'concept', needs: ['chushi2'], why: '《围炉夜话》《小窗幽记》各二十段上下。' },
  { id: 'ren', name: '忍', aliases: ['耐'], tier: 'concept', needs: ['chushi2'], why: '四书皆见;《围炉夜话》言「耐」。' },
]
export const BASIC = ['君子', '富贵', '名利', '嗜欲', '处世', '闲', '淡泊', '心体', '天机']
export const ALIAS_ADD = {}
export const NEEDS_SET = {
  君子: [], 富贵: [], 名利: [], 嗜欲: [], 处世: [], 闲: [], 淡泊: [], 心体: [], 天机: [],
  议曰: [], 幽人: ['xian'], 冷眼: ['chushi2'], 尘情: ['shiyu'], 性天: ['xinti'], 苦海: ['chenqing'], 出世: ['chushi2'], 清福: ['xian', 'danbo'], 烟霞: ['youren'],
  轩冕: ['fugui'], 和气: ['xinti'], 正气: [], 气节: ['zhengqi'], 清虚: ['danbo'], 渣滓: ['xinti'], 逃名: ['mingli'], 杀机: ['tianji'], 冰壶: ['danbo'], 会心: ['qu'], 世法: ['chushi2'],
}
export const NEEDS_ADD = {}
export const ALSO = { 反经: ['长短'], 淡泊: ['淡', '浓'], 嗜欲: ['天理'], 趣: ['韵'], 王霸: ['王霸'], 心体: ['真心', '妄心'] }
export const REWIRE = {}
