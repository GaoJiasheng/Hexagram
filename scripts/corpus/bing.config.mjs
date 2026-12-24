// 兵家抓取配置(v18 §1)——fetch-corpus.mjs 读此驱动。原文一律来自抓取,严禁手改。
// 底本:维基文库武经七书通行本。除尉缭子(四庫全書本分卷页)外均为单页内 == 篇名 == 分篇,splitHeadings 切篇:
// - 孙子兵法:繁体页为正页(简体「孙子兵法」是重定向),13 篇带「第N」;页尾「答話」为吴问佚文附录,
//   非传世十三篇,由 HEADING_SKIP_RE 跳过。
// - 吴子 6 篇带「第N」;司马法 5 篇、三略 3 篇 上中下略,均无「第N」。
export const BOOKS = [
  { slug: 'sunzi', title: '孙子兵法', pages: ['孫子兵法'], splitHeadings: true, exactChapters: 13 },
  { slug: 'wuzi', title: '吴子', pages: ['吳子'], splitHeadings: true, exactChapters: 6 },
  { slug: 'simafa', title: '司马法', pages: ['司馬法'], splitHeadings: true, exactChapters: 5 },
  // 尉缭子(2026-12-24 换底本,owner 定):四庫全書本五卷二十四篇,篇篇有文。此前用的「尉繚子/全覽」是据《群书治要》等书参校的节录,
  // 伍制 / 分塞 / 束伍 / 经卒四令有目无文、余篇多有删节,共 4747 字,只及四库本(9219 字)的一半。
  // 四库页白文无标点、一篇一段:分段走 paraBreaks(只切不改字),标点走断句层 scripts/authored/bing-punct.json(去标点后须与底本逐字相等)。
  // 两份编辑文件由人工断句稿一次写成;改断句直接改 bing-punct.json,改段界须两份一起改,并把译文 / 注疏 / 详注 / 读法按段搬过去。
  // 讹字逐条核过第二见证本:《古今圖書集成·戎政典》卷 84 所收全书二十四篇(下称「集成」,文库 Page:Gujin Tushu Jicheng, Volume 748,20–28 页);
  // 另参《群書治要》卷三十七节录(下称「治要」)与旧底本「全覽」。两本皆通的异文(集成「莫敢」「发能中节」之类)一律照四库不改。
  { slug: 'weiliaozi', title: '尉缭子', pages: [1, 2, 3, 4, 5].map((i) => `尉繚子 (四庫全書本)/卷${i}`), splitHeadings: true, skqs: true, punctLayer: true,
    sections: [1, 2, 3, 4, 5].map(() => ({ keep: '第[一二三四五六七八九十]+$' })), exactChapters: 24,
    dropParaRe: '^尉缭子卷[一二三四五]$',   // 各卷末的尾题
    paraBreaks: 'scripts/sources/bing/weiliaozi-breaks.json',
    inlineFixes: [
      { ch: 1, from: '黄帝形德可以百胜', to: '黄帝刑德可以百胜', reason: '下文「刑以伐之德以守之」即解此二字;集成、治要、全覽皆作「刑德」' },
      { ch: 1, from: '则取之矣繇是观之', to: '则取之矣由是观之', reason: '繇同由;集成、治要、全覽皆作「由」' },
      { ch: 4, from: '故战者心本乎率身', to: '故战者必本乎率身', reason: '形近之讹;集成作「必」,治要「古为战者必本气以厉志」亦作「必」' },
      { ch: 4, from: '将必先已暑', to: '将必先己暑', reason: '己 / 已形近;集成作「己」,治要「将必从己先」' },
      { ch: 8, from: '朴𣙙葢之', to: '朴樕葢之', reason: '四库页缺字 195 表作「𣙙」,是「樕」的讹形;集成、全覽皆作「樸樕」' },
      { ch: 8, from: '此材士也起曰', to: '此材士也不可斩起曰', reason: '四库脱「不可斩」三字,谏语无着落;集成、全覽皆有' },
      { ch: 10, from: '更好易常', to: '更号易常', reason: '音近之讹,「好」字不可通;集成作「號」(全覽作「更造」)' },
      { ch: 11, from: '大上神化', to: '太上神化', reason: '大、太古通;集成作「太」,本书《兵教下》亦作「太上无过」' },
      { ch: 15, from: '逾分于地者诛之', to: '逾分干地者诛之', reason: '于 / 干形近,「干地」即侵犯他人分地;集成作「干」' },
      { ch: 16, from: '伯长得诛十长', to: '伯长得诛什长', reason: '上句「什长得诛十人」,百人之长所诛自是什长;集成作「什」' },
    ] },
  { slug: 'sanlue', title: '三略', pages: ['三略'], splitHeadings: true, exactChapters: 3 },
  // 武经七书补全(扩展):六韬单页 ==卷题==/===篇题=== 二级,parsePageChapters 丢无正文卷题→60 篇。
  { slug: 'liutao', title: '六韬', pages: ['六韜'], splitHeadings: true, dropChapterRe: '^(文韬|武韬|龙韬|虎韬|豹韬|犬韬)$', exactChapters: 60,
    // 第 48 篇:单页底本漏录武王第二问的答语与第三问(后一个「太公曰」遂直接接到前一问之下),2026-12-24 补(owner 定)。
    // 两见证本文字全同:四庫全書本《六韜》卷五(「踰于水」)、四部叢刊影宋本《六韜》卷五(「踰於水」,文库 Page:Sibu Congkan0343 第 87 页)。
    inlineFixes: [
      { ch: 48, from: '吾三军败而走。为之奈何？」太公曰：「如此者，分为冲陈',
        to: '吾三军败而走。为之奈何？」太公曰：「求途之道，金玉为主，必因敌使，精微为宝。」武王曰：「敌人知我伏兵，大军不肯济，别将分队以逾于水，吾三军大恐。为之奈何？」太公曰：「如此者，分为冲陈',
        reason: '补底本脱漏的一问一答(四库本、四部丛刊本)' },
    ] },
  // 李卫公问对(武经七书最后一部,补全):此前维基 /卷下 空缺已复核——现三卷(卷上/卷中/卷下)俱全,
  // 无 == 分篇标题,3 子页各一章(默认多页各一章)。
  { slug: 'weigongwendui', title: '李卫公问对', pages: ['唐李問對/卷上', '唐李問對/卷中', '唐李問對/卷下'], exactChapters: 3 },
]
