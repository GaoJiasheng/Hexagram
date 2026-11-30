// 理学概念表(近思录)的审订规则(主会话 2026-12-01)。Codex 初稿 154 条;毛病在:层级乱、泛称与官名混入(君子、士大夫、监司、臧获……)、
// 《周易》的占辞被当成概念(元吉、无咎、贞吝、九四——这些归周易那一组)、成对成组的话各立一张。守思想史视角:卡只讲四子怎么说、
// 各人说法的出入,不作今日的伦理训导。执行在 ../concepts-review.mjs。
export const DROP = new Set(['君子', '贤者', '大人', '圣王', '乡党', '行状', '三代', '士大夫', '大贤', '太学', '监司', '臧获', '谏', '九四', '元吉', '无咎', '悔咎', '贞吝', '艮',
  '终日乾乾', '至日闭关', '专言', '所当为', '平天下', '自治', '明辨'])
export const MERGE = {
  敬: ['主于敬'],
  敬以直内: ['义以方外'],
  不迁怒: ['不贰过'],
  正其义: ['不谋其利', '不计其功'],
  止道: ['止于仁', '止于敬'],
  尽性: ['尽性至命', '穷理尽性'],
  诚: ['存诚'],
  进德: ['忠信进德', '居业'],
  宗子法: ['宗子'],
  王道: ['王者'],
  杨墨: ['为我', '兼爱'],
  性善: [],
  存心养性: ['操存'],
  未发: [],
  私心: ['利欲之心'],
}
export const GROUPS = []
export const ADD = [
  { id: 'taiji', name: '太极', aliases: ['无极'], tier: 'basic', needs: [], why: '全书首条即周敦颐《太极图说》;初稿漏了。' },
  { id: 'qizhizhixing', name: '气质之性', aliases: ['天地之性'], tier: 'concept', needs: ['xing'], why: '张载「形而后有气质之性」;与变化气质相连。' },
  { id: 'xintongxingqing', name: '心统性情', aliases: [], tier: 'concept', needs: ['xing'], why: '张载语,卷一所收。' },
  { id: 'dingxing', name: '定性', aliases: [], tier: 'concept', needs: ['xing'], why: '程颢答张载《定性书》(卷二)。' },
  { id: 'zhujing', name: '主静', aliases: [], tier: 'concept', needs: ['taiji'], why: '《太极图说》「主静,立人极」;程子以敬救其偏。' },
]
export const BASIC = ['太极', '理', '天理', '性', '命', '仁', '诚', '敬', '道体', '义理', '工夫', '圣人', '格物', '致知', '穷理', '涵养']
export const ALIAS_ADD = {}
export const NEEDS_SET = {
  太极: [], 理: [], 天理: ['li'], 性: ['li'], 命: ['li'], 仁: ['xing'], 诚: [], 敬: [], 道体: ['li'], 义理: ['li'], 工夫: [], 圣人: ['cheng'], 格物: ['li'], 致知: ['gewu'], 穷理: ['li'], 涵养: ['jing'],
}
export const NEEDS_ADD = {}
export const ALSO = { 太极: ['无极而太极', '太极动而生阳'], 定性: ['动亦定'], 心统性情: ['心统性情'] }
export const REWIRE = {}
