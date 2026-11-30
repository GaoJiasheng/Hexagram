// 命理概念表的审订规则(主会话 2026-12-01)。Codex 的初稿只能从「被注得最多的 400 个词」里挑,所以有三类毛病:
// ① 把单个干支、干的并称、月份当成了概念;② 把命例里的官名、科第一个个立成概念;③ 真正的底座(地支、十神、生克、调候……)
// 因为很少被单独出注而漏了。执行在 ../concepts-review.mjs。
// ── 一、删:不是概念 ──
const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥'
export const dropIf = (s) => s.length === 2 && GAN.includes(s[0]) && ZHI.includes(s[1])
export const DROP = new Set([
  '甲乙', '丙丁', '庚辛', '壬癸',                 // 干的并称:归「天干」卡
  '四月', '五月', '六月', '十一月', '仲春',       // 月份:归「月令」「节气」卡
  '阳水',                                         // 干的阴阳:归「天干」卡
])
// ── 二、并:同一回事的几个词,并成一张卡(名字 → 并进去的词,作别称;被并的条目删掉)──
export const MERGE = {
  水局: ['申子辰'], 木局: ['亥卯未'], 火局: ['寅午戌'],
  月令: ['月建'],                                 // 月建即月支,提纲、月令同指
  人元: [],                                       // 见下:补别称「藏干」
}
// 成组的词:立一张总卡,组里的词作别称(点哪个词都到这张卡,卡里逐个讲)
export const GROUPS = [
  { id: 'changsheng', name: '十二长生', from: ['长生', '冠带', '死绝', '绝地'], extra: ['临绝'], tier: 'basic', needs: ['tiangan', 'dizhi'], why: '十干在十二支上的十二个位次;长生、冠带、死绝、绝地并在这张总卡,沐浴、临官、帝旺另有专卡。' },
  { id: 'wangxiang', name: '旺相休囚', from: ['旺相', '休囚'], extra: [], tier: 'basic', needs: ['wuxing', 'sishi'], why: '五行在四时的旺、相、休、囚、死;各书分法不一(六月土旺 / 土旺四季)。' },
  { id: 'yuejiang', name: '十二月将', from: ['功曹', '天罡', '小吉', '传送', '从魁', '大吉'], extra: ['月将'], tier: 'concept', needs: ['dizhi'], why: '以十二支配的十二个将名;书里零散出现,并成一张对照卡。' },
  { id: 'kedi', name: '科第出身', from: ['科甲', '入泮', '生员', '榜眼', '异途'], extra: [], tier: 'concept', needs: [], why: '命例里交代命主出身的用语(进学、中式、甲第、捐纳等);不是命理概念,读命例要用的背景。' },
  { id: 'guanming', name: '命例里的官名', from: ['副使', '御史', '翰林', '观察', '中丞', '方伯', '通政', '部郎', '丞相', '冢宰', '三公', '三台', '给事中', '编修', '运使'], extra: [], tier: 'concept', needs: [], why: '命例里交代命主官阶的用语;不是命理概念,读命例要用的背景。' },
]
// ── 三、补:初稿漏掉的底座与要紧概念(原文里有、但很少被单独出注)──
export const ADD = [
  { id: 'dizhi', name: '地支', aliases: ['十二支'], tier: 'basic', needs: ['yinyang', 'wuxing'], why: '与天干并列的底座;初稿只收了天干。' },
  { id: 'shengke', name: '五行生克', aliases: ['生克', '相生', '相克'], tier: 'basic', needs: ['wuxing'], why: '十神、旺相、制化都从它推出。' },
  { id: 'liushijiazi', name: '六十甲子', aliases: ['花甲'], tier: 'basic', needs: ['ganzhi'], why: '干支相配的六十个组合;纳音、六甲、空亡的底。' },
  { id: 'jieqi', name: '节气', aliases: ['节令'], tier: 'basic', needs: ['sishi'], why: '月以节为界;月令、司令、调候都要它。' },
  { id: 'shishen2', name: '十神', aliases: [], tier: 'basic', needs: ['rizhu', 'shengke'], why: '比劫、食伤、财、官杀、印的总名;初稿只收了各分名。' },
  { id: 'liuchong', name: '六冲', aliases: ['相冲'], tier: 'basic', needs: ['dizhi'], why: '地支两两相冲;初稿只有「冲破」「刑冲」。' },
  { id: 'wuhe', name: '天干五合', aliases: ['五合', '合化'], tier: 'basic', needs: ['tiangan'], why: '甲己、乙庚、丙辛、丁壬、戊癸;争合、从化的底。' },
  { id: 'shensha', name: '神煞', aliases: [], tier: 'concept', needs: ['ganzhi'], why: '贵人、驿马、华盖、空亡等的总名;各书取舍不一。' },
  { id: 'tiaohou', name: '调候', aliases: [], tier: 'concept', needs: ['sishi', 'yueling'], why: '《穷通宝鉴》一书的主线:按月令寒暖燥湿取用。' },
  { id: 'xiangshen', name: '相神', aliases: [], tier: 'concept', needs: ['yongshen'], why: '《子平真诠》的要紧概念:辅佐用神者。' },
  { id: 'tongguan', name: '通关', aliases: [], tier: 'concept', needs: ['shengke'], why: '《滴天髓》篇目:两神相战,取中间一神以通之。' },
  { id: 'yuanliu', name: '源流', aliases: [], tier: 'concept', needs: ['shengke'], why: '《滴天髓》篇目:五行顺生的起止。' },
  { id: 'zhenshen', name: '真神', aliases: ['假神'], tier: 'concept', needs: ['yueling', 'yongshen'], why: '《滴天髓》篇目「真假」:得时秉令者为真。' },
  { id: 'taiyuan', name: '胎元', aliases: [], tier: 'concept', needs: ['sizhu'], why: '古法四柱之外另推的受胎之月;命例的盘上常列。' },
  { id: 'minggong', name: '命宫', aliases: [], tier: 'concept', needs: ['sizhu'], why: '古法另推的一宫;命例的盘上常列。' },
]
// ── 四、层级:底座(basic)定为这些,其余一律 concept ──
export const BASIC = ['阴阳', '五行', '五行生克', '天干', '地支', '干支', '六十甲子', '四时', '节气', '四柱', '日主', '月令', '人元', '十神', '六亲',
  '十二长生', '旺相休囚', '纳音', '三合', '六合', '六冲', '三刑', '六害', '天干五合', '大运']
// ── 五、别称与前置的零星订正 ──
export const ALIAS_ADD = { 人元: ['藏干'], 干支: [], 日主: [], 四柱: [] }
export const NEEDS_SET = {     // 名字 → 前置的 id(整条换)
  干支: ['tiangan', 'dizhi'], 四柱: ['ganzhi', 'jieqi'], 日主: ['sizhu'], 月令: ['dizhi', 'jieqi'], 人元: ['dizhi'], 六亲: ['shishen2'],
  纳音: ['liushijiazi'], 六甲: ['liushijiazi'], 三合: ['dizhi'], 六合: ['dizhi'], 三刑: ['dizhi'], 六害: ['dizhi'], 大运: ['sizhu', 'yueling'],
  四时: ['wuxing'], 冲破: ['liuchong'], 争合: ['wuhe'], 从化: ['wuhe', 'geju'], 制化: ['shengke'], 太过: ['shengke'], 中气: ['jieqi'],
  比肩: ['shishen2'], 劫财: ['shishen2'], 食神: ['shishen2'], 伤官: ['shishen2'], 正官: ['shishen2'], 七杀: ['shishen2'], 印绶: ['shishen2'], 财星: ['shishen2'],
  沐浴: ['changsheng'], 临官: ['changsheng'], 帝旺: ['changsheng'], 入墓: ['changsheng', 'siku'], 清贵: ['guanming'],
}
export const NEEDS_ADD = { shensha: ['魁罡', '金神', '咸池', '贵人', '驿马', '华盖', '劫煞', '亡神', '孤辰', '将星', '学堂', '三奇', '空亡', '天乙贵人', '勾绞', '隔角', '悬针', '进神', '二德'] }
// 总名一类的概念,自己的名字在原文里很少出现:给 Codex 找依据时连分名一起搜(不是别称,点这些词不到这张卡)
export const ALSO = {
  十神: ['比肩', '劫财', '食神', '伤官', '正财', '偏财', '正官', '七杀', '偏官', '正印', '偏印', '印绶'],
  六十甲子: ['甲子', '六甲'],
  六冲: ['子午', '卯酉', '寅申', '巳亥', '辰戌', '丑未'],
  天干五合: ['甲己', '乙庚', '丙辛', '丁壬', '戊癸'],
  节气: ['立春', '惊蛰', '清明', '立夏', '芒种', '小暑', '立秋', '白露', '寒露', '立冬', '大雪', '小寒'],
  调候: ['寒暖', '燥湿', '气候'],
  四柱: ['年月日时'],
  五行生克: ['生我', '克我', '我生', '我克'],
}
export const REWIRE = { xiuqiu: 'wangxiang', yuejian: 'yueling', sijue: 'changsheng', juedi: 'changsheng', guandai: 'changsheng' }

