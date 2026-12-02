// 老庄列文概念表(道德经、庄子、列子、文子)的审订规则(主会话 2026-12-02)。Codex 初稿 153 条;毛病在:从「被注得最多的词」里挑,
// 泛称、官名、度量、礼数混入(天子、诸侯、大夫、再拜、仞、凤凰、四海……),儒家的德目各立一张(仁、义、礼、乐、信),
// 而《庄子》自己的名目因为只注过一两次反而漏了(心斋、坐忘、逍遥、天籁、道枢、寓言……)。
// 守道家的口径:只讲思想、寓言与源流,不作信仰宣化,不下吉凶、成仙断语;《列子》《文子》真伪如实存疑。执行在 ../concepts-review.mjs。
export const DROP = new Set(['信', '礼', '乐', '四时', '五色', '五音', '五味', '五脏', '君主', '爵禄', '爵', '禄', '数', '聪明', '好恶', '毁誉',
  '君子', '小人', '大人', '天子', '诸侯', '大夫', '北面', '南面', '五帝', '三王', '六合', '再拜', '士', '本', '社稷', '五行', '仞', '法', '王', '规矩', '术', '金石',
  '无方', '末世', '权', '万乘之主', '九窍', '公', '六律', '凤凰', '势', '四海', '声色', '应', '廉', '覆载', '七窍', '万乘', '三代', '三皇', '举贤', '人情',
  '仪表', '众人', '利害', '制', '公道', '大丈夫', '天心', '无有'])
export const MERGE = {
  道: ['道可道'],
  德: ['上德'],
  无为: ['无事', '无不为'],
  仁义: ['仁', '义'],
  智: ['不知', '大知'],
  名: ['名可名'],
  柔弱: ['强'],
  性命: ['性命之情'],
  执一: ['执道'],
  因: ['因资'],
  圣人: ['圣'],
}
export const GROUPS = []
export const ADD = [
  { id: 'qi', name: '气', aliases: ['一气'], tier: 'basic', needs: [], why: '「通天下一气耳」;庄、列、文三书讲生成与死生都靠它,初稿漏了。' },
  { id: 'youwu', name: '有无', aliases: ['无有'], tier: 'basic', needs: [], why: '「有无相生」「有生于无」;老子立说的一对底座。' },
  { id: 'xuan', name: '玄', aliases: [], tier: 'concept', needs: ['dao'], why: '「玄之又玄」;玄同、玄德都从它来。' },
  { id: 'gushen', name: '谷神', aliases: ['玄牝'], tier: 'concept', needs: ['dao'], why: '《道德经》六章,《列子》引作黄帝书。' },
  { id: 'zhizu', name: '知足', aliases: ['知止'], tier: 'concept', needs: ['shiyu'], why: '「知足不辱,知止不殆」。' },
  { id: 'wuming', name: '无名', aliases: [], tier: 'concept', needs: ['dao', 'ming2'], why: '「道常无名」「无名天地之始」。' },
  { id: 'guigen', name: '归根', aliases: ['复命'], tier: 'concept', needs: ['fan'], why: '「归根曰静,是谓复命」。' },
  { id: 'yinger', name: '婴儿', aliases: ['赤子'], tier: 'concept', needs: ['pu'], why: '老子拿来比德之厚的形象。' },
  { id: 'xiaoyao', name: '逍遥', aliases: [], tier: 'concept', needs: ['you'], why: '《庄子》首篇之名,全书的归趣。' },
  { id: 'youdai', name: '有待', aliases: [], tier: 'concept', needs: ['you'], why: '「犹有所待者也」;与逍遥相对。' },
  { id: 'wuji', name: '无己', aliases: [], tier: 'concept', needs: ['zhiren'], why: '「至人无己,神人无功,圣人无名」。' },
  { id: 'qiwu', name: '齐物', aliases: [], tier: 'concept', needs: ['shifei', 'yi2'], why: '《齐物论》的题旨;正文作「道通为一」。' },
  { id: 'tianlai', name: '天籁', aliases: [], tier: 'concept', needs: ['ziran'], why: '《齐物论》开篇人籁、地籁、天籁之喻。' },
  { id: 'wusangwo', name: '吾丧我', aliases: ['丧我'], tier: 'concept', needs: ['wuji'], why: '《齐物论》开篇南郭子綦语。' },
  { id: 'zhenzai', name: '真宰', aliases: ['真君'], tier: 'concept', needs: ['zhen'], why: '《齐物论》问「若有真宰」。' },
  { id: 'chengxin', name: '成心', aliases: [], tier: 'concept', needs: ['shifei'], why: '「随其成心而师之」;是非之所由起。' },
  { id: 'daoshu2', name: '道枢', aliases: [], tier: 'concept', needs: ['shifei', 'dao'], why: '「彼是莫得其偶,谓之道枢」。' },
  { id: 'tianjun', name: '天钧', aliases: ['天倪'], tier: 'concept', needs: ['shifei'], why: '「休乎天钧,是之谓两行」「和之以天倪」。' },
  { id: 'xinzhai', name: '心斋', aliases: [], tier: 'concept', needs: ['qi'], why: '《人间世》孔子告颜回。' },
  { id: 'zuowang', name: '坐忘', aliases: [], tier: 'concept', needs: ['datong'], why: '《大宗师》颜回语;「同于大通」。' },
  { id: 'zhaoche', name: '朝彻', aliases: ['见独'], tier: 'concept', needs: ['dao'], why: '《大宗师》女偊讲闻道的次第。' },
  { id: 'xianjie', name: '县解', aliases: [], tier: 'concept', needs: ['ming'], why: '「安时而处顺」「古者谓是帝之县解」;县即悬。' },
  { id: 'fangwai', name: '方外', aliases: [], tier: 'concept', needs: ['you'], why: '《大宗师》「游方之外」「游方之内」。' },
  { id: 'hundun', name: '浑沌', aliases: [], tier: 'concept', needs: ['pu'], why: '《应帝王》末章七窍之喻。' },
  { id: 'jixin', name: '机心', aliases: [], tier: 'concept', needs: ['zhi'], why: '《天地》汉阴丈人语。' },
  { id: 'yuyan', name: '寓言', aliases: ['重言', '巵言'], tier: 'concept', needs: [], why: '《寓言》《天下》自述的三种说话的办法。' },
  { id: 'taiyi', name: '太易', aliases: ['太初', '太始', '太素'], tier: 'concept', needs: ['qi'], why: '《列子 · 天瑞》讲生成的四个名目。' },
]
export const BASIC = ['道', '德', '自然', '无为', '气', '阴阳', '天', '物', '一', '有无', '性', '命', '精', '神', '名', '是非', '化', '常', '朴', '真']
export const ALIAS_ADD = { 执一: ['抱一'] }
export const NEEDS_SET = {
  道: [], 德: ['dao'], 自然: [], 无为: ['ziran'], 气: [], 阴阳: ['qi'], 天: [], 物: [], 一: ['dao'], 有无: [], 性: [], 命: [], 精: ['qi'], 神: [], 名: [], 是非: [], 化: [], 常: ['dao'], 朴: [], 真: [],
  游: ['wu'], 不材: ['tiannian'], 委蛇: ['yin'],
}
export const NEEDS_ADD = {}
export const ALSO = {
  有无: ['有无相生', '有生于无'], 齐物: ['道通为一', '复通为一', '万物与我为一'], 天籁: ['地籁', '人籁'], 道枢: ['环中'], 天钧: ['两行'],
  有待: ['恶乎待'], 无己: ['至人无己'], 方外: ['方之外', '方之内'], 不材: ['无用之用', '散木'], 明: ['莫若以明', '知常曰明'], 朝彻: ['撄宁'], 玄: ['玄之又玄'],
  反: ['反者道之动'], 不仁: ['天地不仁'],
}
export const REWIRE = {}
