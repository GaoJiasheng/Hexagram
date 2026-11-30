// 心学概念表(传习录、大学问)的审订规则(主会话 2026-12-01)。Codex 初稿 129 条,名目大体都对;毛病在层级乱(辟雍、明堂、孝悌忠排进了底座,
// 心即理、知行合一、致良知反在概念层)、泛称与名物混入(君子、小人、仪节……)、成对成组的词各立一张。守思想史视角:卡只讲这个词在书里怎么用、
// 与朱子一系的分歧在哪,不作鸡汤、不作成功学的发挥。执行在 ../concepts-review.mjs。
export const DROP = new Set(['君子', '小人', '圣贤', '辟雍', '明堂', '仪节', '孝', '悌', '忠', '养生', '讲学', '知学', '习礼', '不器', '仁民', '礼乐', '闻见'])
export const MERGE = {
  精一: ['惟精', '惟一'],
  '去人欲、存天理': ['存天理', '纯乎天理'],
  明明德: ['明德', '明明德于天下'],
  至善: ['止至善'],
  博约: ['博文', '约礼'],
  亲民: ['新民'],
  佛老: ['佛氏'],
  名物度数: ['名物'],
  未发之中: ['已发'],
  戒慎恐惧: ['不睹不闻'],
  集义: ['义袭而取'],
  勿忘勿助: ['助长', '必有事焉'],
  寂然不动: ['感而遂通'],
}
export const GROUPS = []
export const ADD = [
  { id: 'sijujiao', name: '四句教', aliases: [], tier: 'concept', needs: ['liangzhi', 'benti'], why: '天泉证道的四句(无善无恶心之体……);《传习录》下卷的要紧公案,初稿漏了。' },
  { id: 'shishangmo', name: '事上磨', aliases: ['事上磨炼'], tier: 'concept', needs: ['gongfu'], why: '「人须在事上磨」;与静坐相对的工夫。' },
  { id: 'babensaiyuan', name: '拔本塞源', aliases: [], tier: 'concept', needs: ['siyu'], why: '《答顾东桥书》末的长论。' },
  { id: 'xinwaiwuwu', name: '心外无物', aliases: ['心外无理', '心外无事'], tier: 'concept', needs: ['xinjili'], why: '岩中花树一段所论。' },
]
export const BASIC = ['心即理', '良知', '致良知', '知行合一', '本心', '本体', '性', '天理', '私欲', '工夫', '格物', '致知', '诚意', '圣人']
export const ALIAS_ADD = { 未发之中: ['未发'] }
export const NEEDS_SET = {
  心即理: [], 良知: ['benxin'], 致良知: ['liangzhi', 'zhizhi'], 知行合一: ['xinjili'], 本心: [], 本体: ['benxin'], 性: [], 天理: ['xinjili'], 私欲: ['tianli'],
  工夫: [], 格物: ['xinjili'], 致知: ['gewu'], 诚意: ['zhizhi'], 圣人: ['tianli'],
}
export const NEEDS_ADD = {}
export const ALSO = { 四句教: ['无善无恶', '有善有恶', '知善知恶', '为善去恶'], 心外无物: ['心外'], 事上磨: ['事上磨'] }
export const REWIRE = {}
