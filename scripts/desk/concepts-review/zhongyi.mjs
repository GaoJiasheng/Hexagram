// 中医概念表的审订规则(主会话 2026-12-01)。Codex 初稿 248 条,毛病与命理不同:
// ① 一小半是药名、方名(甘草、桂枝汤……)——这些不立概念卡,归「药方索引」那张表(机算:方 → 组成,药 → 见于哪些方、本草经哪一条),
//    否则卡上免不了要讲功效;② 「主之」「又方」「可与」这类行文套语被当成了概念;③ 本草经里讲功效的套语(益气、补中、温中、下气……)
//    也不立卡——守「研习不诊疗」:我方文字不述功效、用法、用量;④ 同一类的词各立一张(各经、各脉、各种汗、各种痹),并成总卡;
//    ⑤ 阴阳、五行、经脉、表里虚实这些底座漏了。病证名(下利、谵语、结胸……)留着:卡只讲字义与各书出处。
// 执行在 ../concepts-review.mjs。

// ── 一、删 ──
const DRUGS = ['甘草', '桂枝', '干姜', '附子', '人参', '芍药', '生姜', '大枣', '茯苓', '大黄', '白术', '半夏', '黄芩', '麻黄', '黄连', '厚朴', '当归', '枳实', '牡蛎',
  '细辛', '石膏', '栀子', '天花粉', '知母', '芒硝', '桃仁', '桔梗', '泽泻', '阿胶', '吴茱萸', '柴胡', '川芎', '苦酒', '蜀漆', '赤石脂', '香豉', '龙骨']
const FORMULAS = ['桂枝汤', '四逆汤', '五苓散', '大承气汤', '小柴胡汤', '栀子豉汤', '白虎加人参汤', '调胃承气汤', '小建中汤', '小承气汤']
const FILLER = ['主之', '经言', '然', '又方', '可与', '宜', '余依前法', '中工', '味', '相搏']          // 行文套语、量词
const EFFICACY = ['益气', '补中', '温中', '下气', '结气', '利小便', '微寒']                            // 本草经讲功效、药性的套语:不立卡
export const DROP = new Set([...DRUGS, ...FORMULAS, ...FILLER, ...EFFICACY])

// ── 二、并(名字 → 并进去的词,作别称)──
export const MERGE = {
  三焦: ['上焦', '中焦', '下焦'],
  五脏: ['五脏六腑'],
  方剂: ['汤方', '散剂'],
  恶寒: ['恶风'],
  发热: ['身热'],
  寒热: ['寒热邪气'],
  汗出: ['自汗出', '无汗'],
  小便不利: ['小便自利', '小便数'],
  下利: ['吐利'],
  发汗: ['不可发汗'],
  攻下: ['不可下'],
  有毒: ['无毒'],
  太过: ['不及'],
  病在内: ['病在外'],
  寸口: ['寸脉', '关上', '尺中'],
}
// 成组的词立一张总卡(组里的词作别称,点哪个都到这张卡,卡里逐个讲)
export const GROUPS = [
  { id: 'liujing', name: '六经', from: ['太阳', '阳明', '少阳', '太阴', '少阴', '厥阴', '太阳病', '阳明病'], extra: ['三阴三阳'], tier: 'basic', needs: ['yinyang'], why: '太阳、阳明、少阳、太阴、少阴、厥阴;《伤寒论》以此分篇,《素问》《灵枢》又用作经脉之名,两种用法并陈。' },
  { id: 'maixiang', name: '脉象', from: ['浮脉', '沉脉', '弦脉', '涩脉', '濡脉', '弱脉', '数脉', '迟脉', '脉微弱'], extra: [], tier: 'basic', needs: ['cunkou'], why: '浮沉迟数弦涩濡弱等脉名;只讲各名的字义与各书出处。' },
  { id: 'kesou', name: '咳逆上气', from: ['咳逆上气', '咳逆', '咳嗽', '上气'], extra: [], tier: 'concept', needs: [], why: '咳、逆、上气几个说法在各书里互见,并成一张。' },
  { id: 'bizheng', name: '痹', from: ['湿痹', '风寒湿痹', '风痹', '周痹'], extra: [], tier: 'concept', needs: ['xieqi'], why: '风、寒、湿诸痹之名;血痹、喉痹、历节另有专卡。' },
  { id: 'qingshen', name: '轻身延年', from: ['轻身', '耐老', '不饥', '通神明'], extra: [], tier: 'concept', needs: [], why: '《本草经》药条里反复出现的套语;卡只讲这类话的来历(服食之说)与文献上的位置,不作功效的说明。' },
  { id: 'paozhi', name: '炮制', from: ['炙', '炮', '熬', '㕮咀'], extra: ['㕮咀'], tier: 'concept', needs: ['fangji'], why: '方后注里处理药材的用语(炙、炮、熬、㕮咀、去皮……);只讲字义。' },
  { id: 'duliang', name: '古方的度量单位', from: ['斤', '两', '升', '方寸匕'], extra: ['方寸匕'], tier: 'concept', needs: ['fangji'], why: '斤、两、升、合、方寸匕等;只讲这些名目是什么器、什么制度,不折算用量。' },
]
// ── 三、补 ──
export const ADD = [
  { id: 'yinyang', name: '阴阳', aliases: [], tier: 'basic', needs: [], why: '全组的底座;初稿漏了。' },
  { id: 'wuxing', name: '五行', aliases: [], tier: 'basic', needs: ['yinyang'], why: '五脏、五味、五色的配属都从它来。' },
  { id: 'sishi', name: '四时', aliases: [], tier: 'basic', needs: ['yinyang'], why: '《素问》以四时论养生与脉;初稿漏了。' },
  { id: 'jingmai', name: '经脉', aliases: ['经络'], tier: 'basic', needs: ['xueqi'], why: '十二经、奇经的总名。' },
  { id: 'xueqi', name: '血气', aliases: ['气血'], tier: 'basic', needs: ['yinyang'], why: '各书通用的底座词。' },
  { id: 'biaoli', name: '表里', aliases: [], tier: 'basic', needs: ['yinyang'], why: '《伤寒论》辨证的一对底座词。' },
  { id: 'xushi', name: '虚实', aliases: [], tier: 'basic', needs: ['xieqi'], why: '《难经》《灵枢》反复用的一对底座词。' },
  { id: 'qijing', name: '奇经八脉', aliases: [], tier: 'concept', needs: ['jingmai'], why: '《难经》二十七至二十九难专论。' },
  { id: 'mingmen', name: '命门', aliases: [], tier: 'concept', needs: ['wuzang'], why: '《难经》左肾右命门之说。' },
  { id: 'yuanqi', name: '原气', aliases: ['元气'], tier: 'concept', needs: ['sanjiao'], why: '《难经》论三焦、原穴时的要紧词。' },
  { id: 'sanbujiuhou', name: '三部九候', aliases: [], tier: 'concept', needs: ['cunkou'], why: '《难经》十八难;与《素问》遍诊法的三部九候同名异指,两说并陈。' },
  { id: 'pingren', name: '平人', aliases: [], tier: 'concept', needs: ['xueqi'], why: '无病之人;各书用作比照的基准。' },
  { id: 'zhengqi', name: '正气', aliases: ['真气'], tier: 'concept', needs: ['xieqi'], why: '与邪气相对。' },
  { id: 'shangong', name: '上工', aliases: [], tier: 'concept', needs: [], why: '医者高下之称(上工、中工、下工);初稿只收了「中工」。' },
]
// ── 四、底座 ──
export const BASIC = ['阴阳', '五行', '四时', '血气', '精气', '津液', '水谷', '五脏', '六腑', '三焦', '九窍', '腠理', '五味', '五色',
  '经脉', '营卫', '邪气', '表里', '虚实', '六经', '寸口', '脉象', '方剂']
// ── 五、零星订正 ──
export const ALIAS_ADD = {}
export const NEEDS_SET = {
  精气: ['yinyang'], 津液: ['shuigu'], 水谷: [], 五脏: ['yinyang', 'wuxing'], 六腑: ['wuzang'], 三焦: ['liufu'], 九窍: ['wuzang'], 腠理: [], 五味: ['wuxing'], 五色: ['wuxing'],
  营卫: ['xueqi', 'shuigu'], 邪气: [], 寸口: ['jingmai'], 方剂: [],
  卫气: ['yingwei'], 十二经: ['jingmai'], 手太阴: ['jingmai'], 伤寒: ['xieqi'], 中风: ['xieqi'], 血脉: ['xueqi'], 皮毛: ['couli'],
  人迎: ['cunkou'], 趺阳脉: ['cunkou'], 欲解时: ['liujing'], 结胸: [], 心下痞: [], 关格: ['maixiang'], 太过: ['sishi'],
  发汗: ['biaoli'], 攻下: ['biaoli'], 汗出: ['couli'], 病在内: ['biaoli'], 有毒: ['fangji'],
}
export const NEEDS_ADD = {}
// 总名自己很少出现:找依据时连这些词一起搜(不是别称)
export const ALSO = {
  炮制: ['去皮', '㕮咀'],
  古方的度量单位: ['方寸匕', '一斤', '二两', '一升'],
  脉象: ['脉浮', '脉沉', '脉数', '脉迟', '脉弦'],
  六经: ['太阳', '阳明', '少阳', '太阴', '少阴', '厥阴'],
  轻身延年: ['久服'],
  上工: ['中工', '下工'],
}
export const REWIRE = { wuzangliufu: 'wuzang', shierjing: 'jingmai' }
