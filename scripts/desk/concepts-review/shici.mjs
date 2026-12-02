// 诗词曲概念表(诗经、唐诗三百首、宋词三百首、宋词补遗、元曲选)的审订规则(主会话 2026-12-02)。Codex 初稿 81 条。这一组的「概念」分三样:
// 一是体裁上的名目(小序、小令、套数、宫调、曲牌、乐府旧题)——只收正文里见得到名字的,绝句、律诗、词牌这些正文不写出来的名目不立;
// 二是诗词里反复出现的意象(长亭、王孙、东篱、杜鹃、砧杵、杨柳、雁……),一张卡把几首诗里的同一个意象摆在一起;
// 三是《诗经》里成套的名物与祝语(车马、笾豆、寿考、昊天)。单纯的字面词(悠悠、萋萋、断肠、那堪)不立。出处明确的典故归典故层,这里不重复讲故事。
// 口径:文学史与文体的视角,不作鸡汤与人生启示;《毛诗序》与今人读法并陈不裁断。执行在 ../concepts-review.mjs。
const KEEP = new Set(['小令', '小序', '套数', '尾声', '幺篇', '双调', '南吕', '中吕', '仙吕', '越调', '寿阳曲', '沉醉东风', '一枝花', '四块玉', '蟾宫曲', '梁州',
  '行路难', '出塞', '君不见', '寒食', '清明', '元夕', '长亭', '南浦', '王孙', '画角', '凌波', '孤鸿', '东君', '东篱', '黄花', '三径', '杜鹃', '美人', '浮云', '孤云',
  '扁舟', '知音', '砧杵', '红尘', '西风', '鸳鸯', '秋水', '飞絮', '金屋', '君子', '威仪', '于归', '靡盬', '寿考', '万寿无疆', '纯嘏', '万年', '笾豆', '兕觥',
  '昊天', '上帝', '皇祖', '曾孙', '四牡', '六辔', '八鸾', '骖', '路车', '鞗革'])
export const DROP = new Set()
export const dropIf = (name) => !KEEP.has(name)
export const MERGE = {
  套数: ['尾声', '幺篇'],
  寒食: ['清明'],
  长亭: ['南浦'],
  东篱: ['黄花', '三径'],
  浮云: ['孤云'],
  寿考: ['万寿无疆', '纯嘏', '万年'],
  笾豆: ['兕觥'],
  昊天: ['上帝'],
  皇祖: ['曾孙'],
}
export const GROUPS = [
  { id: 'gongdiao', name: '宫调', from: ['双调', '南吕', '中吕', '仙吕', '越调'], extra: ['正宫', '黄钟', '般涉调', '商调'], tier: 'basic', needs: [], why: '元曲每首题前标的调门;全书各调都见。' },
  { id: 'qupai', name: '曲牌', from: ['寿阳曲', '沉醉东风', '一枝花', '四块玉', '蟾宫曲', '梁州'], extra: [], tier: 'concept', needs: ['gongdiao'], why: '宫调之下的曲调名;这几支是书里用得最多的。' },
  { id: 'yuefujiuti', name: '乐府旧题', from: ['行路难', '出塞', '君不见'], extra: [], tier: 'concept', needs: [], why: '唐人沿用乐府旧题写新辞;「君不见」是乐府歌行的起头套语。' },
  { id: 'chema', name: '车马', from: ['四牡', '六辔', '八鸾', '骖', '路车', '鞗革'], extra: [], tier: 'concept', needs: [], why: '《诗经》写出行、征伐、朝会时成套出现的车马名物。' },
]
export const ADD = [
  { id: 'yangliu', name: '杨柳', aliases: ['折柳', '垂杨'], tier: 'concept', needs: [], why: '诗经「杨柳依依」起,唐宋送别诗词里的常客。' },
  { id: 'yan', name: '雁', aliases: ['鸿雁', '归雁'], tier: 'concept', needs: [], why: '唐诗十九段、宋词三十七段;书信与归思的意象。' },
  { id: 'langan', name: '阑干', aliases: ['凭栏', '凭阑'], tier: 'concept', needs: [], why: '宋词十八段;登临怀远的定式。' },
  { id: 'yangguan', name: '阳关', aliases: [], tier: 'concept', needs: ['changting'], why: '自王维诗后成为送别曲的代称。' },
  { id: 'wutong', name: '梧桐', aliases: [], tier: 'concept', needs: [], why: '诗、词、曲皆见;秋声与孤寂的意象。' },
  { id: 'xieyang', name: '斜阳', aliases: ['夕阳', '落日'], tier: 'concept', needs: [], why: '宋词二十七段。' },
  { id: 'dongfeng', name: '东风', aliases: [], tier: 'concept', needs: ['dongjun'], why: '宋词三十九段;与西风相对。' },
  { id: 'guanshan', name: '关山', aliases: [], tier: 'concept', needs: [], why: '边塞与行旅诗词的定语。' },
  { id: 'caiwei', name: '采薇', aliases: [], tier: 'concept', needs: [], why: '《小雅 · 采薇》;后世诗里借指征戍或隐居。' },
  { id: 'shuli', name: '黍离', aliases: [], tier: 'concept', needs: [], why: '《王风 · 黍离》;后世以「黍离」称故国之悲。' },
]
export const BASIC = ['小序', '小令', '套数', '宫调']
export const ALIAS_ADD = { 扁舟: ['兰舟'] }
export const NEEDS_SET = {
  小序: [], 小令: [], 套数: [], 宫调: [],
  西风: [], 东君: [], 长亭: [], 寒食: [], 元夕: [], 君子: [], 威仪: ['junzi'], 于归: [], 靡盬: [], 寿考: [], 笾豆: [], 昊天: [], 皇祖: [],
  王孙: [], 画角: [], 凌波: [], 孤鸿: ['yan'], 东篱: [], 杜鹃: [], 美人: [], 浮云: [], 扁舟: [], 知音: [], 砧杵: [], 红尘: [], 鸳鸯: [], 秋水: [], 飞絮: ['yangliu'], 金屋: [],
}
export const NEEDS_ADD = {}
export const ALSO = { 套数: ['煞'], 砧杵: ['捣衣', '寒砧'], 杜鹃: ['子规'] }
export const REWIRE = {}
