// 法家概念表(韩非子、商君书、慎子、尹文子)的审订规则(主会话 2026-12-02)。Codex 初稿 115 条;毛病:官名、身份、礼数混入
// (郎中、令尹、少庶子、臧获、再拜、太子、夫人……),「法」本身反而没立(只有法度、法禁、明法),刑名、参验、二柄、农战这些本家名目漏了。
// 守法家的口径:如实呈现其严刻与驭下之说,取思想史视角——不作权术教程,不作现代政治影射,不教人套用。执行在 ../concepts-review.mjs。
export const DROP = new Set(['社稷', '君子', '小人', '郎中', '大夫', '匹夫', '万乘', '臧获', '门客', '府库', '再拜', '神', '天子', '诸侯', '太子', '夫人', '宗庙', '南面',
  '千乘', '万乘之主', '六卿', '谏', '百姓', '天下', '名号', '卿相', '令尹', '千乘之君', '王者', '三王', '五霸', '事君', '廉', '劓', '右经', '为后', '少庶子', '常官',
  '斩首', '无私', '有道之国', '朝', '法度', '明法', '法禁', '圣人'])
export const MERGE = {
  人情: ['好恶'],
  势: ['威势', '威'],
  术: ['无术'],
  爵禄: ['官爵', '官职'],
  近习: ['左右'],
  劫: ['弑'],
  忠: ['忠臣'],
  文学: ['学者', '诗书'],
  仁义: ['义', '慈惠'],
  贤不肖: ['贤者'],
  奸: ['奸邪'],
  末作: ['商贾'],
  私门: ['私家', '私行'],
  外权: ['外事', '外交'],
  度量: ['权衡', '规矩'],
  霸王: ['王业'],
  以难攻: ['以易攻'],
}
export const GROUPS = []
export const ADD = [
  { id: 'fa', name: '法', aliases: ['法度', '明法', '法禁'], tier: 'basic', needs: [], why: '四书的总题;初稿只立了法度、法禁、明法,没有「法」。' },
  { id: 'xingming', name: '刑名', aliases: ['形名'], tier: 'concept', needs: ['ming', 'shu'], why: '《韩非子》「审合刑名」,《尹文子》言形名。' },
  { id: 'canyan', name: '参验', aliases: [], tier: 'concept', needs: ['shu'], why: '《韩非子》「参验而审言辞」。' },
  { id: 'erbing', name: '二柄', aliases: [], tier: 'concept', needs: ['shangfa', 'junzhu'], why: '《韩非子 · 二柄》:刑、德。' },
  { id: 'nongzhan', name: '农战', aliases: ['耕战'], tier: 'concept', needs: ['li', 'shangfa'], why: '《商君书》的国策,《韩非子》作耕战。' },
  { id: 'wuwei', name: '无为', aliases: [], tier: 'concept', needs: ['dao', 'shu'], why: '《韩非子 · 主道》《扬权》借道家语讲君道。' },
  { id: 'yin', name: '因', aliases: [], tier: 'concept', needs: ['renqing'], why: '《慎子 · 因循》「因人之情」;《韩非子》亦言因。' },
  { id: 'ziwei', name: '自为', aliases: [], tier: 'concept', needs: ['renqing'], why: '《慎子》「人莫不自为也」。' },
  { id: 'zhongren', name: '重人', aliases: ['当涂'], tier: 'concept', needs: ['chenxia', 'shi'], why: '《韩非子 · 孤愤》「当涂之人」。' },
  { id: 'fashuzhishi', name: '法术之士', aliases: ['智术之士'], tier: 'concept', needs: ['fashu', 'zhongren'], why: '《孤愤》与重人相对的一方。' },
  { id: 'bianfa', name: '变法', aliases: [], tier: 'concept', needs: ['fa'], why: '《商君书 · 更法》之辩;《韩非子》「不期修古」。' },
  { id: 'liushi', name: '六虱', aliases: [], tier: 'concept', needs: ['nongzhan'], why: '《商君书》五见。' },
  { id: 'mingfen', name: '名分', aliases: ['定分', '正名'], tier: 'concept', needs: ['ming', 'fa'], why: '《商君书 · 定分》《慎子》《尹文子》皆言。' },
  { id: 'gongsi', name: '公私', aliases: [], tier: 'concept', needs: ['fa'], why: '《韩非子》「自环者谓之私,背私谓之公」。' },
  { id: 'yifaweijiao', name: '以法为教', aliases: ['以吏为师'], tier: 'concept', needs: ['fa', 'wenxue'], why: '《韩非子 · 五蠹》。' },
]
export const BASIC = ['法', '术', '势', '道', '理', '名', '利', '人情', '赏罚', '君主', '臣下']
export const ALIAS_ADD = {}
export const NEEDS_SET = {
  法: [], 术: [], 势: [], 道: [], 理: ['dao'], 名: [], 利: [], 人情: ['li'], 赏罚: ['renqing'], 君主: [], 臣下: ['junzhu'],
  法术: ['fa', 'shu'], 明君: ['fa', 'shu', 'shi'], 私门: ['gongsi', 'pengdang'], 以刑去刑: ['yanxing'], 作壹: ['nongzhan'],
}
export const NEEDS_ADD = {}
export const ALSO = {
  势: ['势治', '势位', '抱法处势'], 刑名: ['审合刑名', '循名'], 二柄: ['刑德'], 无为: ['虚静'], 因: ['因人之情', '因循'], 严刑: ['重刑'], 作壹: ['壹'],
  公私: ['背私'], 壅: ['壅蔽', '壅塞'],
}
export const REWIRE = { fadu: 'fa', fajin: 'fa' }
