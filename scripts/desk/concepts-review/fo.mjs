// 佛组概念表的审订规则(主会话 2026-12-01)。Codex 初稿 220 条,名相大体都对,毛病在:
// ① 层级乱(合掌、甘露、莲华排进了底座,菩萨、涅槃反在概念层);② 成套的名相各立一张(四相、四果、僧俗的称呼、诸天八部、大数);
// ③ 几个算不上名相的词(体、名字、读诵、多闻……);④ 各经里要紧而初稿没收的(戒定慧、不二法门、顿渐、四谛、十二因缘……)。
// 守「研习不宣化」:卡只讲这个词在各经里怎么用、各经说法的出入,不劝信、不下果报断语。执行在 ../concepts-review.mjs。

// ── 一、删 ──
export const DROP = new Set(['体', '名字', '读诵', '多闻', '利钝', '后末世', '莲华', '菩提树', '甘露', '合掌', '稽首', '心行', '取舍', '修福', '乐小法', '得法'])

// ── 二、并 ──
export const MERGE = {
  长者: ['长者子'],
  三身: ['化身'],
  神通: ['六通', '三明', '威神'],
  三千大千世界: ['四天下'],
  持戒: ['净戒', '毁禁'],
  法身: ['佛身'],
  二相: ['一相'],
  福德: ['福田'],
  清净: ['净命'],
  天眼: ['慧眼'],
}
export const GROUPS = [
  { id: 'sixiang', name: '四相', from: ['我相', '人相', '众生相', '寿者相'], extra: [], tier: 'concept', needs: ['xiang', 'wuwo'], why: '《金刚经》的我、人、众生、寿者四相;并成一张,各经译名的出入并陈。' },
  { id: 'siguo', name: '四果', from: ['须陀洹', '斯陀含', '阿那含', '阿罗汉'], extra: [], tier: 'concept', needs: ['shengwen'], why: '声闻的四个果位;并成一张。' },
  { id: 'chenghu', name: '僧俗的称呼', from: ['沙门', '比丘', '和尚', '上座', '上人', '优婆塞', '居士', '白衣', '长者', '行者'], extra: ['比丘尼', '优婆夷'], tier: 'concept', needs: ['chujia'], why: '经里称呼出家人与在家人的各种叫法;不是名相,读经要用的背景,并成一张逐个讲。' },
  { id: 'babu', name: '诸天与八部', from: ['诸天', '天人', '天子', '阿修罗', '乾闼婆', '四天王'], extra: ['天龙'], tier: 'concept', needs: ['sanjie'], why: '经首经末常列的听众;并成一张。' },
  { id: 'dashu', name: '经里的大数', from: ['那由他', '阿僧祇', '恒河沙', '八万四千'], extra: [], tier: 'concept', needs: [], why: '形容极多的几个数目词;并成一张。' },
]
// ── 三、补 ──
export const ADD = [
  { id: 'jiedinghui', name: '戒定慧', aliases: ['定慧'], tier: 'concept', needs: ['chijie', 'chanding', 'zhihui'], why: '《坛经》的要紧词(定慧一体);初稿漏了。' },
  { id: 'buerfamen', name: '不二法门', aliases: ['入不二法门'], tier: 'concept', needs: ['famen', 'kong'], why: '《维摩诘经》一品的主题。' },
  { id: 'dunjian', name: '顿渐', aliases: [], tier: 'concept', needs: ['zixing'], why: '《坛经》论南北之别。' },
  { id: 'yixingsanmei', name: '一行三昧', aliases: [], tier: 'concept', needs: ['chanding'], why: '《坛经》的专名。' },
  { id: 'sidi', name: '四谛', aliases: ['苦集灭道'], tier: 'concept', needs: ['shengwen'], why: '《心经》「无苦集灭道」、《遗教经》「四谛」;初稿漏了。' },
  { id: 'shieryinyuan', name: '十二因缘', aliases: ['缘起'], tier: 'concept', needs: ['yinyuan', 'wuming'], why: '《心经》「无无明,亦无无明尽」所指;《维摩诘经》明文。' },
  { id: 'shibajie', name: '十八界', aliases: ['十二入'], tier: 'concept', needs: ['wuyun', 'liuchen'], why: '《心经》逐项遣除的蕴、处、界;《坛经》明文。' },
  { id: 'chanhui', name: '忏悔', aliases: [], tier: 'concept', needs: ['zixing'], why: '《坛经》有专品(无相忏悔)。' },
  { id: 'nianfo', name: '念佛', aliases: [], tier: 'concept', needs: ['jingtu'], why: '《阿弥陀经》执持名号、《坛经》论西方,两经说法不同,并陈。' },
  { id: 'jile', name: '极乐', aliases: [], tier: 'concept', needs: ['fotu'], why: '《阿弥陀经》所说的国土。' },
  { id: 'amituofo', name: '阿弥陀佛', aliases: [], tier: 'concept', needs: ['fo'], why: '《阿弥陀经》的主角;《坛经》《维摩诘经》也提到。' },
  { id: 'ye', name: '业', aliases: ['业障', '果报'], tier: 'concept', needs: ['yinyuan'], why: '各经通用;只讲词义与各经用法,不下果报断语。' },
  { id: 'shouji', name: '授记', aliases: [], tier: 'concept', needs: ['fo'], why: '《金刚经》然灯佛授记一段的关键词。' },
]
// ── 四、底座 ──
export const BASIC = ['佛', '法', '诸法', '众生', '菩萨', '因缘', '色', '空', '相', '五蕴', '六尘', '四大', '三界', '三世', '生死', '烦恼', '无明', '涅槃', '菩提',
  '智慧', '般若', '禅定', '持戒', '无常', '无我', '声闻', '大乘', '三宝', '波罗蜜', '劫']
// ── 五、零星订正 ──
export const ALIAS_ADD = { 波罗蜜: ['六波罗蜜', '六度'] }
export const NEEDS_SET = {
  佛: [], 法: [], 诸法: ['fa'], 众生: [], 菩萨: ['fo', 'zhongsheng'], 因缘: ['zhufa'], 色: [], 空: ['zhufa', 'yinyuan'], 相: ['zhufa'], 五蕴: ['se'], 六尘: ['se'], 四大: ['se'],
  三界: ['zhongsheng'], 三世: [], 生死: ['zhongsheng'], 烦恼: ['zhongsheng'], 无明: ['fannao'], 涅槃: ['shengsi', 'fannao'], 菩提: ['fo'], 智慧: ['fannao'], 般若: ['zhihui', 'kong'],
  禅定: [], 持戒: [], 无常: ['zhufa'], 无我: ['wuyun'], 声闻: ['fo'], 大乘: ['pusa'], 三宝: ['fo', 'fa'], 波罗蜜: ['pusa'], 劫: [],
  辟支佛: ['yinyuan'], 二乘: ['shengwen'], 法门: ['fa'], 善知识: [], 三毒: ['fannao', 'wuming'], 果: ['yinyuan'],
}
export const NEEDS_ADD = {}
export const ALSO = {
  四相: ['我相', '人相', '众生相', '寿者相'],
  四果: ['须陀洹', '斯陀含', '阿那含', '阿罗汉'],
  波罗蜜: ['布施', '持戒', '忍辱', '精进', '禅定', '般若波罗蜜'],
  戒定慧: ['定慧'],
  十二因缘: ['无明', '老死'],
  四谛: ['苦集灭道', '四谛'],
}
export const REWIRE = {}
