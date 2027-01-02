// 宋词抓取配置 —— fetch-corpus.mjs 读此驱动。
//
// 底本:《宋詞三百首》朱孝臧(彊村)一九二四年编,词选里流传最广的一部。
// 结构:与唐诗**完全不同** —— 维基文库上全书正文在**同一页**,
// 每首以 `=='''词牌·题'''（[[Author:作者]]）==` 起一节,共 282 首。
//
// 解析:走 splitHeadings —— **一首一章**,章题即「词牌·题」。
// 不像唐诗那样再分组:朱本按作者时代顺次编排,本身没有卷/类的分层,
// 硬造分组等于替编者做他没做的事。白话粒度因此是「章级」,章键就是序号,
// 不需要唐诗/诗经那套「组-序」细粒度键。
//
// ⚠️ 章数 282 由 scripts/gen-poetry-lists.mjs 实测得出,不是记忆里的「三百」——
// 朱本传世本子各家收词数略有出入,以本站抓取的这一版为准。

import { createRequire } from 'node:module'
const PL = createRequire(import.meta.url)('./_poetry-lists.json')

// ══ 补遗:朱本漏收的名篇(owner 2026-08-08 点《念奴娇·赤壁怀古》《钗头凤》)══
//
// **为什么另起一本,不塞进 songci300**:朱本是传世选本,texts.json 里写着
// 「选目为朱孝臧所定,非本站编纂」——往里加词等于替编者改选目,那句话就成了假话。
// 朱本重浑成、重寄托,取径偏婉约,豪放一路的名篇多有漏收(苏轼收了十首,独不收
// 《念奴娇·赤壁怀古》;陆游只收《卜算子》,不收《钗头凤》)。故另立「补遗」,
// **显著标明是本站补编、非传世选本**——与《战国策(选)》、元曲选目同例。
//
// ⚠️ 底本择本:《念奴嬌 (蘇軾)》页并列三种异文(御定詞譜 / 容齋續筆 / 詞綜),靠 section 选节,
// 取**《御定词谱》本**——它与今日传诵最广的那一版最接近(「浪淘尽」「周郎赤壁」「乱石穿空」
// 「惊涛拍岸」「多情应笑我，早生华发」全同)。
// ⚠️ 这一节是维基文库编者的录文(抓取时的页面旧版;现版已改成汇编本,没有这一节):结句录作「人間如夢」,
// 而《御定詞譜》四库本卷二十八原书作「人間如寄」(文淵閣四庫全書 1495 册 djvu 第 502 页),其余各字相同。
// 「人间如梦」是通行字样,本站照该页不改;说底本时写「维基文库所录」,不可径说「《词谱》作『人间如梦』」。
// **但要老实说:没有哪一种传世本子逐字等于今人背的那一版。** 御定词谱本作「谈笑处、樯𫇛」（𫇛是「橹」的异体，底本用字）,
// 而今人多作「谈笑间、樯橹」(《词综》本亦作此);《容斋续笔》卷八载向巨原所言黄庭坚手书本更远
// (「浪声沈」「孙吴赤壁」「乱石崩云」「惊涛掠岸」)。异文一律写进注疏并陈,不并入正文、不替读者拼一个「通行本」。
const BUYI = [
  { title: '念奴娇·赤壁怀古（苏轼）', pages: [{ page: '念奴嬌 (蘇軾)', section: '御定詞譜' }] },
  { title: '钗头凤（陆游）', pages: ['釵頭鳳 (陸游)'] },
]

export const BOOKS = [
  {
    slug: 'songci300',
    title: '宋词三百首',
    pages: ['宋詞三百首'],
    splitHeadings: true,
    exactChapters: PL.songci.poems.length,
    // 第 179 首底本是链接式标题 ==[[青玉案 (辛棄疾)]]==(正文转嵌该页),章题带半角括号;归成全书体例(2026-12-07)
    titleFixes: [{ from: '青玉案 (辛弃疾)', to: '青玉案（辛弃疾）', reason: '链接式标题半角括号归全角' }],
    // 补回小序(2026-12-07):朱本有 20 首第 0 段只作「（小序略）」。从作者词集 / 单篇页按起止标记切出原序**顶替**这一段,
    // 段号不动(其后各段译文 / 注 / 白话 / 读法 k 一概不挪)。取页与起止经代理认定 + 独立代理复核(scripts/desk/jobs/README.md songci-xu)。
    // 四庫 / 叢刊扫描页是无标点白文:原文仍是白文,断句另存 scripts/authored/songci-punct.json(punctLayer,去标点逐字核)。
    // 未补的 3 首仍作「（小序略）」——维基文库现有各本此词前都不载序:洞仙歌(李元膺,第 93)、惜黄花慢(吴文英,第 236)、曲游春(周密,第 258)。
    punctLayer: true,
    // 源页作「人閒別久」,「閒」是「間」的旧写法,简化时误成「闲」(2027-01-02)
    inlineFixes: [{ ch: 183, from: '人闲别久不成悲', to: '人间别久不成悲', reason: '「閒」通「間」,通行本作「人间」' }],
    prefaceExcerpts: [
      { no: 66, title: '洞仙歌（苏轼）', page: '洞仙歌（冰肌玉骨）', start: '仆七岁时，见眉山老尼', end: '洞仙歌令》乎？乃为足之。', replaceFirst: '（小序略）' },
      // 白石道人歌曲 (四庫全書本)/卷3(无标点白文,断句在 songci-punct.json)
      { no: 185, title: '庆宫春（姜夔）', page: 'Page:文淵閣四庫全書_1488冊.djvu/281', joinAll: true, skchar: true, start: '绍熙辛亥除夕予别石湖', end: '此行既归各得五十余解', replaceFirst: '（小序略）' },
      // 白石道人詩集 (四部叢刊本)/歌曲卷三(无标点白文,断句在 songci-punct.json)
      { no: 186, title: '齐天乐（姜夔）', page: 'Page:Sibu Congkan1288-姜夔-白石道人詩集-2-2.djvu/70', joinAll: true, start: '丙辰岁与张功父会饮', end: '镂象齿为楼观以贮之', replaceFirst: '（小序略）' },
      // 白石道人詩集 (四部叢刊本)/歌曲卷三(无标点白文,断句在 songci-punct.json)
      { no: 187, title: '琵琶仙（姜夔）', page: 'Page:Sibu Congkan1288-姜夔-白石道人詩集-2-2.djvu/79', joinAll: true, start: '呉都赋云户藏烟浦家具', end: '时父载酒南郭感遇成歌', replaceFirst: '（小序略）' },
      // 白石道人詩集 (四部叢刊本)/歌曲卷三(无标点白文,断句在 songci-punct.json)
      { no: 189, title: '念奴娇（姜夔）', pages: ['Page:Sibu Congkan1288-姜夔-白石道人詩集-2-2.djvu/74', 'Page:Sibu Congkan1288-姜夔-白石道人詩集-2-2.djvu/75'], joinAll: true, start: '予客武陵湖北宪治在焉', end: '光景竒绝故以此句写之', replaceFirst: '（小序略）' },
      { no: 190, title: '扬州慢（姜夔）', page: '揚州慢', unwrapStar: true, start: '淳熙丙申至日，予过维扬', end: '以为有《黍离》之悲也。', replaceFirst: '（小序略）' },
      // 白石道人歌曲 (四庫全書本)/卷4(无标点白文,断句在 songci-punct.json)
      { no: 191, title: '长亭怨慢（姜夔）', page: 'Page:文淵閣四庫全書_1488冊.djvu/288', joinAll: true, skchar: true, start: '予颇喜自制曲初率意', end: '人何以堪此语予深爱之', replaceFirst: '（小序略）' },
      { no: 192, title: '淡黄柳（姜夔）', page: '淡黃柳', start: '客居合肥南城赤阑桥', end: '因度此阕，以纾客怀。', replaceFirst: '（小序略）' },
      { no: 193, title: '暗香（姜夔）', page: '暗香', unwrapStar: true, start: '辛亥之冬，予载雪诣石湖', end: '乃名之暗香、疎影。', replaceFirst: '（小序略）' },
      { no: 195, title: '翠楼吟（姜夔）', page: '翠樓吟 (姜夔)', unwrapStar: true, start: '淳熙丙午冬，武昌安逺', end: '且伤今之离索也。', replaceFirst: '（小序略）' },
      // 白石道人歌曲 (四庫全書本)/卷2(无标点白文,断句在 songci-punct.json)
      { no: 196, title: '杏花天（姜夔）', page: 'Page:文淵閣四庫全書_1488冊.djvu/276', joinAll: true, skchar: true, start: '丙午之冬发沔口丁未', end: '风日清淑小舟挂席容与波上', replaceFirst: '（小序略）' },
      // 白石道人歌曲 (四庫全書本)/卷3(无标点白文,断句在 songci-punct.json)
      { no: 197, title: '一萼红（姜夔）', page: 'Page:文淵閣四庫全書_1488冊.djvu/282', joinAll: true, skchar: true, start: '丙午人日予客长沙别驾', end: '湘波容与兴尽悲来醉唫成调', replaceFirst: '（小序略）' },
      // 白石道人歌曲 (四庫全書本)/卷3(无标点白文,断句在 songci-punct.json)
      { no: 198, title: '霓裳中序第一（姜夔）', page: 'Page:文淵閣四庫全書_1488冊.djvu/280', joinAll: true, skchar: true, start: '丙午岁留长沙登祝融', end: '不自知其辞之怨抑也', replaceFirst: '（小序略）' },
      { no: 200, title: '唐多令（刘过）', page: '唐多令·蘆葉滿汀洲', start: '安远楼小集，侑觞歌板', end: '时八月五日也。', replaceFirst: '（小序略）' },
      { no: 253, title: '永遇乐（刘辰翁）', page: '永遇樂 (璧月初晴)', fromNotes: true, start: '予自乙亥上元诵李易安', end: '虽辞情不及，而悲苦过之。', replaceFirst: '（小序略）' },
      // 山中白雲詞 (四庫全書本)/卷1(无标点白文,断句在 songci-punct.json)
      { no: 265, title: '八声甘州（张炎）', page: 'Page:文淵閣四庫全書_1488冊.djvu/462', joinAll: true, skchar: true, start: '庚寅岁沈尧道同余北归', end: '又复别去赋此曲并寄赵学舟', replaceFirst: '（小序略）' },
      // 山中白雲詞 (四庫全書本)/卷2(无标点白文,断句在 songci-punct.json)
      { no: 268, title: '月下笛（张炎）', page: 'Page:文淵閣四庫全書_1488冊.djvu/471', joinAll: true, skchar: true, start: '孤游万竹山中闲门', end: '时寓甬东积翠山舍', replaceFirst: '（小序略）' },
    ],
  },
  {
    slug: 'songci-buyi',
    title: '宋词补遗',
    groupPages: BUYI,
    exactChapters: BUYI.length,
    // groupPages 会在每首前插一段《页名》作诗题(诗经那套);此处一章即一首、
    // 章题已是词牌词题,那一段是重复,剔掉。
    dropParaRe: '^《[^》]+》$',
  },
]
