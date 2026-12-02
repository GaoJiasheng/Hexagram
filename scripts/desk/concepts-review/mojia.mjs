// 墨家概念表(墨子)的审订规则(主会话 2026-12-02)。Codex 初稿 86 条;十论的名目大体都在,毛病是祭品、葬具、官名、身份各立一张
// (粢盛、酒醴、牺牲、棺椁、衣衾、皮币、泽梁、三公、卿大夫……),十论里反而缺了节用、非乐、三表,《经》《说》与《小取》的辩学名目只抓到几条。
// 只留 KEEP 里的,再补。守思想史视角,如实讲书里的说法,不作现代借用。执行在 ../concepts-review.mjs。
const KEEP = new Set(['兼爱', '交相利', '兴天下之利', '除天下之害', '仁义', '仁', '仁人', '圣王', '圣王之道', '暴王', '天鬼', '尊天事鬼', '事鬼神', '祭祀', '有命论', '执有命者',
  '厚葬久丧', '葬埋之法', '棺三寸', '刑政', '正长', '王公大人', '下比', '法仪', '天志', '尚同', '一同', '一人一义', '尚贤', '为义', '鬼神', '无鬼论', '三利', '三不利',
  '久', '止', '体', '俱一', '害之中取小', '攻伐', '谓', '悖', '辩', '不类', '不是而然', '一周而一不周', '一是而一非', '义'])
export const DROP = new Set()
export const dropIf = (name) => !KEEP.has(name)
export const MERGE = {
  兴天下之利: ['除天下之害'],
  仁义: ['仁', '仁人'],
  圣王: ['圣王之道', '暴王'],
  鬼神: ['天鬼', '无鬼论'],
  尊天事鬼: ['事鬼神', '祭祀'],
  有命论: ['执有命者'],
  厚葬久丧: ['葬埋之法', '棺三寸'],
  尚同: ['一同', '一人一义', '下比'],
  义: ['为义'],
  三利: ['三不利'],
  久: ['止'],
  体: ['俱一'],
  辩: ['不类', '不是而然', '一周而一不周', '一是而一非'],
}
export const GROUPS = []
export const ADD = [
  { id: 'li', name: '利', aliases: [], tier: 'basic', needs: [], why: '墨子以利说义(「义,利也」);全书一百三十余段用到,初稿没有单立。' },
  { id: 'sanbiao', name: '三表', aliases: ['三法'], tier: 'concept', needs: ['shengwang', 'li'], why: '《非命》立言的三条标准:本之、原之、用之;中、下篇作「三法」。' },
  { id: 'jieyong', name: '节用', aliases: ['财用'], tier: 'concept', needs: ['li'], why: '十论之一;「去无用之费」。' },
  { id: 'feiyue', name: '非乐', aliases: [], tier: 'concept', needs: ['li', 'jieyong'], why: '十论之一。' },
  { id: 'suoran', name: '所染', aliases: [], tier: 'concept', needs: [], why: '《所染》见染丝者而叹。' },
  { id: 'lei', name: '类', aliases: [], tier: 'concept', needs: ['bian'], why: '《小取》「以类取,以类予」;《大取》故、理、类三物。' },
  { id: 'pi', name: '辟', aliases: ['侔', '援', '推'], tier: 'concept', needs: ['bian', 'lei'], why: '《小取》所列的四种论式。' },
  { id: 'tongyi', name: '同异', aliases: ['坚白'], tier: 'concept', needs: ['bian'], why: '《经》《说》与名家争的两个题目。' },
  { id: 'mingshi', name: '名实', aliases: [], tier: 'concept', needs: ['wei'], why: '《小取》「以名举实」;《经说》名、实、合、为。' },
]
export const BASIC = ['义', '利', '兼爱', '交相利', '法仪', '天志', '鬼神', '圣王']
export const ALIAS_ADD = {}
export const NEEDS_SET = {
  义: [], 利: [], 兼爱: [], 交相利: ['li'], 法仪: [], 天志: ['fayi'], 鬼神: [], 圣王: [],
  兴天下之利: ['li', 'jianai'], 仁义: ['yi'], 尚贤: ['yi'], 尚同: ['yi', 'zhengzhang'], 正长: ['shangxian'], 攻伐: ['jianai', 'li'], 有命论: ['sanbiao'], 厚葬久丧: ['jieyong'],
  尊天事鬼: ['tianzhi', 'guishen'], 三利: ['tianzhi', 'guishen'], 刑政: ['shangtong'], 王公大人: [], 害之中取小: ['li'], 久: [], 体: [], 谓: [], 悖: ['bian'], 辩: ['wei'],
}
export const NEEDS_ADD = {}
export const ALSO = {
  兼爱: ['兼相爱', '兼以易别', '别'], 攻伐: ['非攻'], 有命论: ['非命', '赖其力者生'], 厚葬久丧: ['节葬'], 鬼神: ['明鬼'], 三表: ['言有三表', '先王之书'], 尚同: ['一同天下之义'],
  类: ['以类取', '以类予'], 久: ['宇'], 害之中取小: ['权'], 尚贤: ['贤良'],
}
export const REWIRE = {}
