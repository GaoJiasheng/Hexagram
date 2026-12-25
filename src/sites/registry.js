// 站点清单(v14 §1;v15:分组隔离)——分站平台的唯一注册点。
// 加一家新站:在 SITES 加一条 + CSS 加 [data-site="key"] 主色块 + 数据/内容 + 路由若干。平台代码无需改动。
// 分组(group):门户只列「当前站所属组」内的站 → 跨组零可见链接(v15 §0–§1)。
// 站间不互链,唯一切换点是门户(v4 §3);唯一例外是「桥」(v8,易道组内)。

export const SITES = [
  {
    key: 'yijing',
    group: 'yidao',        // 易+道 同组,门户互切
    brand: '观象',
    portalTitle: '易经研习',
    portalDesc: '六十四卦 · 推演工作台 · 经传 · 学堂 · 筮例',
    home: '/yijing',       // owner:网站入口 / 改为诸学门户,易经首页挪到 /yijing
    prefix: '',            // 默认站(无前缀),兜底(/yijing 及所有根级易经子路由归此)
    accent: 'cinnabar',
    switchLabel: '易',
    hasSearch: true,
    searchKind: 'yijing',  // 搜索面板种类(缺省 corpus);驱动 App 挂哪个面板,免硬编码站名集

    nav: [
      { to: '/hexagrams', label: '六十四卦' },
      { to: '/workbench', label: '推演' },
      { to: '/classics', label: '经传' },
      { to: '/basics', label: '学堂' },
    ],
    mobileNav: [
      { to: '/yijing', label: '首页', icon: '☰', exact: true },
      { to: '/hexagrams', label: '卦', icon: '☵', match: ['/hexagrams', '/hexagram/'] },
      { to: '/workbench', label: '推演', icon: '☲' },
      { to: '/classics', label: '经传', icon: '☷' },
      { to: '/me', label: '我的', icon: '☶' },
    ],
    mobileSwitch: false,
  },
  {
    key: 'dao',
    group: 'yidao',
    brand: '观道',
    portalTitle: '道藏研读',
    portalDesc: '道德经 · 庄子 · 列子 · 丹道诸经',
    home: '/dao',
    prefix: '/dao',
    accent: 'azure',
    switchLabel: '道',
    hasSearch: true,
    searchKind: 'dao',
    nav: [{ to: '/dao', label: '经典' }],
    mobileNav: [{ to: '/dao', label: '经典', icon: '☱', exact: false }],
    mobileSwitch: true,
  },
  {
    key: 'fo',
    group: 'fo',           // 佛:独立单站组,与易道·儒互不可见
    brand: '观空',
    portalTitle: '释典研读',
    portalDesc: '心经 · 金刚经 · 坛经 · 维摩诘经',
    home: '/fo',
    prefix: '/fo',
    accent: 'buddha',
    switchLabel: '佛',
    hasSearch: true,
    nav: [{ to: '/fo', label: '经典' }, { to: '/fo/concepts', label: '名相' }],   // 名相索引(二十四期 I7)
    mobileNav: [{ to: '/fo', label: '经典', icon: '☵', exact: true }, { to: '/fo/concepts', label: '名相', icon: '☱', exact: false }],
    mobileSwitch: false,   // 单站组无可切换对象
  },
  {
    key: 'ru',
    group: 'ru',           // 儒:独立单站组
    brand: '观仁',
    portalTitle: '儒典研读',
    portalDesc: '诗经 · 四书 · 孝经 · 荀子 · 近思录',
    home: '/ru',
    prefix: '/ru',
    accent: 'confucian',
    switchLabel: '儒',
    hasSearch: true,
    nav: [{ to: '/ru', label: '经典' }, { to: '/ru/lineage', label: '学脉' }],   // 儒门学脉图(二十四期 I8)
    mobileNav: [{ to: '/ru', label: '经典', icon: '☶', exact: true }, { to: '/ru/lineage', label: '学脉', icon: '☴', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'xin',
    group: 'xin',          // 心学(阳明):从儒拆出的独立单站组
    brand: '观心',
    portalTitle: '阳明心学',
    portalDesc: '传习录 · 大学问',
    home: '/xin',
    prefix: '/xin',
    accent: 'xinxue',
    switchLabel: '心',
    hasSearch: true,
    nav: [{ to: '/xin', label: '经典' }],
    mobileNav: [{ to: '/xin', label: '经典', icon: '☲', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'fa',
    group: 'fa',           // 诸子各家各为独立组(同儒/佛/心),门户列为平级卡片,与他组两两零链接
    brand: '观法',
    portalTitle: '法家研读',
    portalDesc: '韩非子 · 商君书 · 慎子 · 尹文子',
    home: '/fa',
    prefix: '/fa',
    accent: 'legalist',
    switchLabel: '法',
    hasSearch: true,
    nav: [{ to: '/fa', label: '经典' }],
    mobileNav: [{ to: '/fa', label: '经典', icon: '☰', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'mo',
    group: 'mo',
    brand: '观兼',
    portalTitle: '墨家研读',
    portalDesc: '墨子:兼爱 · 非攻 · 尚贤 · 天志',
    home: '/mo',
    prefix: '/mo',
    accent: 'mohist',
    switchLabel: '墨',
    hasSearch: true,
    nav: [{ to: '/mo', label: '经典' }],
    mobileNav: [{ to: '/mo', label: '经典', icon: '☵', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'bing',
    group: 'bing',
    brand: '观兵',
    portalTitle: '兵家研读',
    portalDesc: '武经七书：孙子 · 吴子 · 六韬 · 李卫公问对等',
    home: '/bing',
    prefix: '/bing',
    accent: 'military',
    switchLabel: '兵',
    hasSearch: true,
    nav: [{ to: '/bing', label: '经典' }],
    mobileNav: [{ to: '/bing', label: '经典', icon: '☶', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'zong',
    group: 'zong',
    brand: '观衡',
    portalTitle: '纵横研读',
    portalDesc: '鬼谷子 · 战国策选',
    home: '/zong',
    prefix: '/zong',
    accent: 'zongheng',
    switchLabel: '纵',
    hasSearch: true,
    nav: [{ to: '/zong', label: '经典' }],
    mobileNav: [{ to: '/zong', label: '经典', icon: '☴', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'zhongyi',
    group: 'zhongyi',      // 中医:独立单站组(v19)
    brand: '观和',
    portalTitle: '中医典籍',
    portalDesc: '黄帝内经 · 伤寒论 · 金匮要略 · 神农本草经 · 难经',
    home: '/zhongyi',
    prefix: '/zhongyi',
    accent: 'zhongyi',
    switchLabel: '医',
    hasSearch: true,
    nav: [{ to: '/zhongyi', label: '经典' }],
    mobileNav: [{ to: '/zhongyi', label: '经典', icon: '☳', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'moulue',
    group: 'moulue',       // 谋略杂纂:独立单站组(v20),收《天下无谋》托名伪书,显著框注
    brand: '观谋',
    portalTitle: '谋略杂纂',
    portalDesc: '长短经 · 菜根谭 · 围炉夜话等；另有托名伪书五部',
    home: '/moulue',
    prefix: '/moulue',
    accent: 'moulue',
    switchLabel: '谋',
    hasSearch: true,
    nav: [{ to: '/moulue', label: '经典' }],
    mobileNav: [{ to: '/moulue', label: '经典', icon: '☷', exact: false }],
    mobileSwitch: false,
  },
  // ── 诗词曲三组(二十四期)。十一组皆经、子,此三组属集部,故各自独立成组、互不相链。
  //    印名按朝代取(观唐/观宋/观元)——诗词曲本以时代分(一代有一代之文学),
  //    比按体裁取的「观诗」更无歧义(「观诗」易与已在儒典里的《诗经》混淆)。
  {
    key: 'tangshi',
    group: 'tangshi',
    brand: '观唐',
    portalTitle: '唐诗研读',
    portalDesc: '',            // 留空:由 MasterPortalPage 从 texts.json 派生(加书自动更新)
    home: '/tangshi',
    prefix: '/tangshi',
    accent: 'tangshi',
    switchLabel: '唐',
    hasSearch: true,
    nav: [{ to: '/tangshi', label: '经典' }],
    mobileNav: [{ to: '/tangshi', label: '经典', icon: '☷', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'songci',
    group: 'songci',
    brand: '观宋',
    portalTitle: '宋词研读',
    portalDesc: '',
    home: '/songci',
    prefix: '/songci',
    accent: 'songci',
    switchLabel: '宋',
    hasSearch: true,
    nav: [{ to: '/songci', label: '经典' }],
    mobileNav: [{ to: '/songci', label: '经典', icon: '☷', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'yuanqu',
    group: 'yuanqu',
    brand: '观元',
    portalTitle: '元曲研读',
    portalDesc: '',
    home: '/yuanqu',
    prefix: '/yuanqu',
    accent: 'yuanqu',
    switchLabel: '元',
    hasSearch: true,
    nav: [{ to: '/yuanqu', label: '经典' }],
    mobileNav: [{ to: '/yuanqu', label: '经典', icon: '☷', exact: false }],
    mobileSwitch: false,
  },
  // 古文研读(集部第四组,2026-10-01「老师首次打开」T6):一组一本书《古文观止》(吴楚材、吴调侯,1695),
  // 十二卷二百二十二篇,一篇一章。与唐诗三百首同形态(SingleBookHome 直接展开目录)。
  {
    key: 'guwen',
    group: 'guwen',
    brand: '观文',
    portalTitle: '古文研读',
    portalDesc: '',
    home: '/guwen',
    prefix: '/guwen',
    accent: 'guwen',
    switchLabel: '文',
    hasSearch: true,
    nav: [{ to: '/guwen', label: '经典' }],
    mobileNav: [{ to: '/guwen', label: '经典', icon: '☷', exact: false }],
    mobileSwitch: false,
  },
  // 蒙学(2026-12-23 立):九部童蒙读物(三字经…龙文鞭影)。红线:守教育史与文献视角,不作国学鸡汤、不劝人照做;
  // 三纲、女德、棍棒一类旧观念如实注出其时代,不美化。
  // 2026-12-24 译注延 / 白话 / 导读 / 读法 / 详注齐备,放出来(此前走 portalHidden)。要再藏,加回 `portalHidden: true` 一行即可。
  {
    key: 'meng',
    group: 'meng',
    brand: '观蒙',
    portalTitle: '蒙学研读',
    portalDesc: '',
    home: '/meng',
    prefix: '/meng',
    accent: 'meng',
    switchLabel: '蒙',
    hasSearch: true,
    nav: [{ to: '/meng', label: '经典' }],
    mobileNav: [{ to: '/meng', label: '经典', icon: '☷', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'shi',
    group: 'shi',
    brand: '观史',
    portalTitle: '史部研读',
    portalDesc: '',
    home: '/shi',
    prefix: '/shi',
    accent: 'shi',
    switchLabel: '史',
    portalHidden: true,   // 译注白话到齐前不在门户露出
    hasSearch: true,
    nav: [{ to: '/shi', label: '经典' }],
    mobileNav: [{ to: '/shi', label: '经典', icon: '☶', exact: false }],
    mobileSwitch: false,
  },
  {
    key: 'mingli',
    group: 'mingli',       // 命理学:独立单站组(二十五期骨架),收子平八字典籍(渊海子平/子平真诠/滴天髓阐微/穷通宝鉴…)
    brand: '观数',
    portalTitle: '命理研读',
    portalDesc: '渊海子平 · 子平真诠 · 滴天髓阐微 · 紫微斗数全书等（研习不断命）',
    home: '/mingli',
    prefix: '/mingli',
    accent: 'mingli',
    switchLabel: '数',
    hasSearch: true,
    // 2026-09-19 立项到 09-25 走的是 portalHidden(门户/时间轴/最近新收/RSS/sitemap/站外搜索一并不露出);
    // owner 2026-09-25 review 时问「最近新收里怎么没有命理」→ 放开。要再藏起来加回 `portalHidden: true` 即可,四处自动跟。
    nav: [
      { to: '/mingli', label: '路径' },
      { to: '/mingli/learn', label: '学堂' },
      { to: '/mingli/concepts', label: '概念' },
      { to: '/mingli/paipan', label: '排盘' },
    ],
    mobileNav: [
      { to: '/mingli', label: '路径', icon: '☰', exact: true },
      { to: '/mingli/learn', label: '学堂', icon: '☲', exact: false },
      { to: '/mingli/concepts', label: '概念', icon: '☵', exact: false },
      { to: '/mingli/paipan', label: '排盘', icon: '☷', exact: false },
    ],
    mobileSwitch: false,
  },
]

export const SITE_MAP = Object.fromEntries(SITES.map(s => [s.key, s]))

// hostname → group 映射(v15 §1):配了真实域名即生效(域名着陆+硬隔离),localhost/未列按路径分组(dev)。
export const HOST_GROUPS = {
  'tao.gavingao.cn': 'yidao',
  'con.gavingao.cn': 'ru',
  'bud.gavingao.cn': 'fo',
}

// 诸学总门户路径:左上角 logo 全站可达的公开总入口,列全部分组(域名着陆对它豁免)。可改。
export const MASTER_PORTAL_PATH = '/hexagram'

// 按 prefix 最长匹配定当前站;无前缀者为默认兜底。
// 边界判断(=prefix 或 prefix+'/'):/foo 不再误命中 /fo,404 不套别组外壳。
export function siteForPath(pathname) {
  const matched = SITES
    .filter(s => s.prefix && (pathname === s.prefix || pathname.startsWith(s.prefix + '/')))
    .sort((a, b) => b.prefix.length - a.prefix.length)
  return matched[0] || SITES[0]
}

// 当前激活分组:域名优先(HOST_GROUPS),路径兜底(当前站所属组)
export function activeGroup(pathname, hostname) {
  return HOST_GROUPS[hostname] || siteForPath(pathname).group
}

// 某组内的站(门户与切换按钮的数据源)
export function sitesInGroup(group) {
  return SITES.filter(s => s.group === group)
}

// 全部分组(去重,保 SITES 出场序)
export function allGroups() {
  return [...new Set(SITES.map(s => s.group))]
}

// 某组首页
export function groupHome(group) {
  const s = sitesInGroup(group)[0]
  return s ? s.home : '/'
}

// 三教门户的跨域入口:在配了 HOST_GROUPS 的生产域名上用绝对 URL 跨域;dev/未配置用相对路径
export function groupEntryHref(group, protocol, hostname) {
  if (HOST_GROUPS[hostname]) {
    const host = Object.keys(HOST_GROUPS).find(h => HOST_GROUPS[h] === group)
    if (host) return `${protocol}//${host}${groupHome(group)}`
  }
  return groupHome(group)
}

// 某具体站的入口(门户多站组每站各一可点入口用):同组各站共用本组域名,故拼 group 域名 + 站 home
export function siteEntryHref(site, protocol, hostname) {
  if (HOST_GROUPS[hostname]) {
    const host = Object.keys(HOST_GROUPS).find(h => HOST_GROUPS[h] === site.group)
    if (host) return `${protocol}//${host}${site.home}`
  }
  return site.home
}
