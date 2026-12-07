// 谋略杂纂抓取配置(v20 §1 + 扩展)——原文一律来自抓取,严禁手改。
// ⚠ 前 5 部(《天下无谋·秘卷八书》)学界基本判为现代伪托(罗织经更被揭为今人伪造),站内显著框注
//   「托名·疑现代伪作」,取文献批判与思想史视角,不作处世权术教程(见 design-v20 §0 铁律)。
// 结构(实测):罗织经=12 子页(/01..12,模板 {{Novel}}/{{ProperNoun}}/<onlyinclude> 由 preResolve 清);
//   荣枯鉴(小人经)=单页 10 卷(==圆通卷一==…);权谋(权谋术)=单页 13 篇(==智察==…);
//   韬晦术=单页无 == 标题(卷题内联,目录行已跳),作单章;止学=单页扁平格言,作单章。
// 扩展(真书,与前 5 部伪书分开框注,不设 dubious):长短经(反经)/菜根谭/围炉夜话/小窗幽记(醉古堂剑扫)。
const LUOZHI_TITLES = ['阅人卷一', '事上卷二', '治下卷三', '控权卷四', '制敌卷五', '固荣卷六', '保身卷七', '察奸卷八', '谋划卷九', '问罪卷十', '刑罚卷十一', '瓜蔓卷十二']

// 长短经(反经):64 篇一诗一页(同诗经模式),按序+9 卷归组(groupPages)。
const CHANGJING_GROUPS = [
  { title: '序', pages: ['長短經/序'] },
  { title: '文上', pages: ['長短經/大體第一', '長短經/任長第二', '長短經/品目第三', '長短經/量才第四', '長短經/知人第五', '長短經/察相第六', '長短經/論士第七', '長短經/政體第八'] },
  { title: '文中', pages: ['長短經/君德第九', '長短經/臣行第十', '長短經/德表十一', '長短經/理亂十二'] },
  { title: '文下', pages: ['長短經/反經十三', '長短經/是非十四', '長短經/適變十五', '長短經/正論十六'] },
  { title: '霸紀上', pages: ['長短經/霸圖十七'] },
  { title: '霸紀中', pages: ['長短經/七雄略十八'] },
  { title: '霸紀下', pages: ['長短經/三國權十九'] },
  { title: '權議', pages: ['長短經/懼戒二十', '長短經/時宜二一'] },
  { title: '雜說', pages: ['長短經/釣情二二', '長短經/詭信二三', '長短經/忠疑二四', '長短經/用無用二五', '長短經/恩生怨二六', '長短經/詭順二七', '長短經/難必二八', '長短經/運命二九', '長短經/大私三十', '長短經/敗功三一', '長短經/昏智三二', '長短經/卑政三三', '長短經/善亡三四', '長短經/詭俗三五', '長短經/息辯三六', '長短經/量過三七', '長短經/勢運三八', '長短經/傲禮三九', '長短經/定名四十'] },
  { title: '兵權', pages: ['長短經/出軍四一', '長短經/練士四二', '長短經/結營四三', '長短經/道德四四', '長短經/禁令四五', '長短經/教戰四六', '長短經/天時四七', '長短經/地形四八', '長短經/水火四九', '長短經/五間五十', '長短經/將體五一', '長短經/料敵五二', '長短經/勢略五三', '長短經/攻心五四', '長短經/伐交五五', '長短經/格形五六', '長短經/蛇勢五七', '長短經/先勝五八', '長短經/圍師五九', '長短經/變通六十', '長短經/利害六一', '長短經/奇兵六二', '長短經/掩發六三', '長短經/還師六四'] },
]

export const BOOKS = [
  { slug: 'luozhijing', title: '罗织经', pages: Array.from({ length: 12 }, (_, i) => `羅織經/${String(i + 1).padStart(2, '0')}`), chapterTitles: LUOZHI_TITLES, exactChapters: 12 },
  { slug: 'rongkujian', title: '小人经', pages: ['榮枯鑒'], splitHeadings: true, exactChapters: 10 },
  { slug: 'quanmou', widenPunct: '?()', title: '权谋术', pages: ['權謀'], splitHeadings: true, exactChapters: 13, stripIndentSpaces: true },
  // 权谋术 / 韬晦术 stripIndentSpaces:源页段首缩进残留在句间,只删空白。
  // 韬晦术:单页无 == 标题,8 卷题(隐晦卷一…用晦卷八)内联成行,markPattern 切 8 章。
  { slug: 'taohuishu', widenPunct: '?', title: '韬晦术', pages: ['韜晦術'], markPattern: '晦卷[一二三四五六七八]$', exactChapters: 8, stripIndentSpaces: true },
  // 止学:单页扁平格言,无卷题,作单页(singlePage)。
  { slug: 'zhixue', title: '止学', pages: ['止学'], exactChapters: 1 },
  // 长短经(反经):真书,唐赵蕤撰,groupPages 归组(序+9 卷=10 章)。
  { slug: 'changduanjing', widenPunct: '()[]', title: '长短经', groupPages: CHANGJING_GROUPS, exactChapters: 10 },
  // 菜根谭:单页含「明刻本」(前集/后集)与「清刻本」(修身/应酬/评议/闲适/概论,同内容另编)两种编排+3 篇序,
  // 取更通行的明刻本前集/后集,dropChapterRe 剔清刻本重编与各序。
  {
    slug: 'caigentan',
    title: '菜根谭',
    pages: ['菜根譚'],
    splitHeadings: true,
    dropChapterRe: '^(明刻本《菜根谭》|清刻本《菜根谭》|修身|应酬|评议|闲适|概论|序|菜根谭序[123一二三])$',
    exactChapters: 2,
  },
  // 围炉夜话:单页扁平格言(含作者自序一段+约二百余条,无卷题),作单章。
  { slug: 'weiluyehua', title: '围炉夜话', pages: ['圍爐夜話'], exactChapters: 1 },
  // 小窗幽记(醉古堂剑扫):12 卷子页,每卷一章(默认多页各一章),chapterTitles 映各卷集名。
  {
    slug: 'xiaochuangyouji', widenPunct: '.',
    title: '小窗幽记',
    pages: Array.from({ length: 12 }, (_, i) => `小窗幽記/卷${i + 1}`),
    chapterTitles: ['集醒', '集情', '集峭', '集灵', '集素', '集景', '集韵', '集奇', '集绮', '集豪', '集法', '集倩'],
    exactChapters: 12,
  },
]
