// 儒家概念表(论语、孟子、大学、中庸、荀子)的审订规则(主会话 2026-12-02)。Codex 初稿 123 条;毛病同老庄一组:
// 官名、身份、礼器、度量大量混入(天子、诸侯、三公、司寇、齐衰、黼黻、五谷……),而四书自己的名目因为只注过一两次漏了
// (诚、中庸、慎独、格物、忠恕、四端、浩然之气、性善、性恶……)。守思想史视角:卡只讲各书怎么说、孟荀等各家的出入,不作成功学与道德训诫。
// 理学对这些词的讲法在「理学概念 ·《近思录》」那一组,这一组只讲先秦五书本文。执行在 ../concepts-review.mjs。
export const DROP = new Set(['庶人', '君主', '势', '诗经', '尚书', '天子', '诸侯', '大夫', '士大夫', '三公', '谏', '社稷', '宗庙', '万乘之国', '千乘之国', '文章',
  '一天下', '恭', '好学', '天下', '百姓', '国人', '有司', '乡党', '三军', '刑戮', '五谷', '南面', '百乘之家', '有天下', '士师', '弑', '齐衰', '期', '佞', '比周', '乱世',
  '明主', '辞让', '黼黻', '三代', '三王', '几筵', '博学', '卿', '卿相', '司寇', '善人', '大本', '太庙', '好善', '好色', '宰', '德音', '成俗', '朝廷', '民之父母',
  '治人', '治辨', '法度', '王公', '臣', '衡', '诸夏'])
export const MERGE = {
  仁: ['仁人'],
  智: ['智者'],
  君子: ['小人', '士君子'],
  圣人: ['圣王'],
  王道: ['王者'],
  霸: ['五霸'],
  先王: ['先王之道', '尧舜之道'],
  孝悌: ['事亲'],
  情: ['情性'],
  檃栝: ['绳墨', '规矩'],
}
export const GROUPS = [
  { id: 'tianshidilirenhe', name: '天时地利人和', from: ['天时', '地利', '人和'], extra: [], tier: 'concept', needs: ['renzheng'], why: '《孟子》「天时不如地利,地利不如人和」;《荀子》亦三者并举。' },
]
export const ADD = [
  { id: 'tian', name: '天', aliases: [], tier: 'basic', needs: [], why: '五书共用的底座;孔、孟、荀讲法出入最大的一个词。' },
  { id: 'xin2', name: '心', aliases: [], tier: 'basic', needs: [], why: '孟子、荀子立说的枢纽,初稿漏了。' },
  { id: 'xue', name: '学', aliases: ['好学'], tier: 'basic', needs: [], why: '《论语》开卷第一字,《荀子》首篇《劝学》。' },
  { id: 'tianming', name: '天命', aliases: ['知命'], tier: 'concept', needs: ['tian', 'ming'], why: '「五十而知天命」「天命之谓性」。' },
  { id: 'jing', name: '敬', aliases: ['恭'], tier: 'concept', needs: ['li'], why: '「修己以敬」「居处恭,执事敬」。' },
  { id: 'cheng', name: '诚', aliases: ['至诚'], tier: 'concept', needs: ['tian', 'xing'], why: '《中庸》后半与《孟子》「诚者天之道」,《荀子 · 不苟》亦言诚。' },
  { id: 'zhongyong', name: '中庸', aliases: ['时中'], tier: 'concept', needs: ['de'], why: '《论语》「中庸之为德也」;《中庸》以之名篇。' },
  { id: 'zhonghe', name: '中和', aliases: [], tier: 'concept', needs: ['qing', 'zhongyong'], why: '《中庸》首章「致中和」。' },
  { id: 'shendu', name: '慎独', aliases: [], tier: 'concept', needs: ['cheng'], why: '《大学》《中庸》皆言「君子慎其独」。' },
  { id: 'mingmingde', name: '明明德', aliases: ['亲民', '止于至善'], tier: 'concept', needs: ['de'], why: '《大学》开篇三句。' },
  { id: 'gewu', name: '格物', aliases: ['致知'], tier: 'concept', needs: ['zhi'], why: '《大学》八条目之始;先秦本文只此一见,后世聚讼。' },
  { id: 'xiushen', name: '修身', aliases: [], tier: 'concept', needs: ['xin2'], why: '《大学》八条目的枢纽,孟、荀皆言。' },
  { id: 'xieju', name: '絜矩', aliases: ['絜矩之道'], tier: 'concept', needs: ['zhongshu'], why: '《大学》论平天下。' },
  { id: 'zhongshu', name: '忠恕', aliases: ['恕'], tier: 'concept', needs: ['ren', 'zhong'], why: '「夫子之道,忠恕而已矣」。' },
  { id: 'kejifuli', name: '克己复礼', aliases: [], tier: 'concept', needs: ['ren', 'li'], why: '《论语 · 颜渊》问仁。' },
  { id: 'zhengming', name: '正名', aliases: [], tier: 'concept', needs: ['li'], why: '《论语 · 子路》;《荀子》有《正名》篇。' },
  { id: 'quan', name: '权', aliases: [], tier: 'concept', needs: ['li', 'yi'], why: '「可与立,未可与权」「嫂溺援之以手者,权也」。' },
  { id: 'xingshan', name: '性善', aliases: [], tier: 'concept', needs: ['xing', 'xin2'], why: '孟子道性善。' },
  { id: 'siduan', name: '四端', aliases: ['恻隐'], tier: 'concept', needs: ['xin2', 'xingshan'], why: '《孟子 · 公孙丑上》。' },
  { id: 'liangzhi', name: '良知', aliases: ['良能'], tier: 'concept', needs: ['xin2', 'xingshan'], why: '《孟子 · 尽心上》「不虑而知者」;先秦本文的讲法,与后世王学有别。' },
  { id: 'jinxin', name: '尽心', aliases: ['存心'], tier: 'concept', needs: ['xin2', 'xing'], why: '「尽其心者知其性也」「存其心,养其性」。' },
  { id: 'haoranzhiqi', name: '浩然之气', aliases: ['不动心'], tier: 'concept', needs: ['xin2', 'yi', 'zhi2'], why: '《孟子 · 公孙丑上》知言养气章。' },
  { id: 'dazhangfu', name: '大丈夫', aliases: [], tier: 'concept', needs: ['zhi2'], why: '《孟子 · 滕文公下》。' },
  { id: 'hengchan', name: '恒产', aliases: ['恒心'], tier: 'concept', needs: ['renzheng'], why: '「无恒产而有恒心者,惟士为能」。' },
  { id: 'tuien', name: '推恩', aliases: [], tier: 'concept', needs: ['renzheng', 'qinqin'], why: '「推恩足以保四海」。' },
  { id: 'yumintongle', name: '与民同乐', aliases: [], tier: 'concept', needs: ['renzheng'], why: '《孟子 · 梁惠王》反复申说。' },
  { id: 'xinge', name: '性恶', aliases: ['伪'], tier: 'concept', needs: ['xing', 'liyi'], why: '《荀子 · 性恶》「人之性恶,其善者伪也」。' },
  { id: 'longli', name: '隆礼', aliases: [], tier: 'concept', needs: ['liyi'], why: '《荀子》十四见,「隆礼尊贤而王」。' },
  { id: 'mingfen', name: '明分', aliases: [], tier: 'concept', needs: ['liyi'], why: '《荀子》「明分使群」。' },
  { id: 'shifa', name: '师法', aliases: [], tier: 'concept', needs: ['xinge'], why: '《荀子》「必将有师法之化」。' },
  { id: 'tianrenzhifen', name: '天人之分', aliases: [], tier: 'concept', needs: ['tian'], why: '《荀子 · 天论》「明于天人之分」。' },
  { id: 'xuyierjing', name: '虚壹而静', aliases: [], tier: 'concept', needs: ['xin2'], why: '《荀子 · 解蔽》论心何以知道。' },
  { id: 'zundexing', name: '尊德性', aliases: ['道问学'], tier: 'concept', needs: ['cheng', 'xue'], why: '《中庸》「尊德性而道问学」。' },
  { id: 'dade', name: '达德', aliases: ['达道'], tier: 'concept', needs: ['zhongyong'], why: '《中庸》五达道、三达德。' },
  { id: 'jiujing', name: '九经', aliases: [], tier: 'concept', needs: ['xiushen'], why: '《中庸》「凡为天下国家有九经」。' },
]
export const BASIC = ['仁', '义', '礼', '智', '信', '道', '德', '天', '命', '性', '心', '情', '欲', '学', '君子', '圣人']
export const ALIAS_ADD = {}
export const NEEDS_SET = {
  仁: [], 义: [], 礼: [], 智: [], 信: [], 道: [], 德: ['dao'], 天: [], 命: ['tian'], 性: [], 心: [], 情: ['xing'], 欲: ['xing'], 学: [], 君子: ['de'], 圣人: ['de'],
  知天: ['tian', 'xing'], 士: ['zhi2'], 霸: ['wangdao'], 乐: ['li'],
}
export const NEEDS_ADD = {}
export const ALSO = {
  慎独: ['慎其独'], 修身: ['修其身', '正其心', '诚其意'], 诚: ['诚者', '诚之者'], 中和: ['致中和', '天下之大本'], 四端: ['不忍人之心', '羞恶之心', '是非之心'],
  浩然之气: ['养吾浩然之气', '知言'], 性恶: ['化性而起伪', '其善者伪也'], 尽心: ['求其放心', '养其性'], 权: ['执中无权', '未可与权'], 明分: ['明分使群', '人能群'],
  与民同乐: ['民为贵'], 霸: ['王霸'], 文: ['文质', '斯文'], 天人之分: ['不求知天'], 格物: ['致知在格物'],
}
export const REWIRE = {}
