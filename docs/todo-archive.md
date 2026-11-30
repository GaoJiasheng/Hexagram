# 观象 · TODO 归档

> 2026-11-16 从 `docs/todo.md` 原样搬来的已完成 / 已过时段落,**一字未改**,小节标题与编号照旧。
> 这里不再更新;当前待办只看 [`todo.md`](./todo.md)。更早的里程碑细节在 [`status-archive.md`](./status-archive.md)。

---

## 2026-11-19 重理的「当前待办」(含 11-22 至 11-26 书桌各节;2026-11-30 重理时原样搬来,留作记录)

**现状(11-26 核过)**
- web **1.35.35** 在线(11-26):详注 77 本、典籍插画、`/apps` 页。
- 观象 App:**1.35.26** 在售;**1.35.35 build 69** 11-26 提交审核(WAITING_FOR_REVIEW,过审自动上架)。
- 观象 · 书桌:**1.0.0 build 7** 11-26 下午提交审核(首次上架,WAITING_FOR_REVIEW,过审自动上架;build 5、build 6 先后撤回换包,build 7 带三处排版提速);TestFlight 内部测试同一个包。
- 每周一 9:00 有定时任务「观象 · 每周流量周报」,自动发报告给 owner;谷歌那块要等 C11 接入后才有数。
- 书桌的待办在下面 F 节;详注按 owner 的话停着(11-30 后等他发话)。

**A · 要 owner 看**
1. **白话复核结果**:`reports/baihua-review-2026-11.html`(可筛选,不入库)。改得对不对机器只保证没改坏;最需要抽的是标了「外部依据」的条目(代理凭记忆的他书原文 / 年代)。看完哪批不放心,可按批单独撤(每批一个提交)。
2. **收录**:`docs/indexing-check-2026-11-16.md` 文末三处(Search Console 的「网页」和「站点地图」、Bing 的站点地图);爬虫页面 11-17 已补站内链接,可对首页点一次「请求编入索引」。
3. **九月底 review 摘要**还没回的两节(`docs/review-2026-09-30-digest.md`):第二节四处看内容(易经两篇导读、观数三篇白话、学脉图八条虚线);第三节两处在手机上点(段尾小点、PWA 自动更新)。
4. **观数三份代理复核汇报**抽看:`docs/mingli-baihua-review-2026-10-01.md`、`-translation-review-`、`-doubt-review-`;11-17 导读订正的依据在 `docs/daodu-fixes-2026-11-17.md`。
5. **App 外壳二、三档的真机手感**(转场、返回回原位、标签记位、触感、外接键盘),iPad / iPhone 上用 1.35.24 走一遍。

**B · 要 owner 拍板**
6. ~~复核留下的两堆(存疑 1741 / 译文疑误 1056)~~ → **owner 11-19:不做**。留在 `reports/baihua-review-2026-11.html`,日后人眼通校时顺手参考。
7. ~~App 跟不跟 1.35.25~~ → **owner 11-19:跟进**。✅ 11-19 build 66 已上 TestFlight 并送审,WAITING_FOR_REVIEW,过审自动上架(发版说明 `docs/release-notes/1.35.25.md`)。
8. ~~GitHub 提交~~ → **owner 11-19:署名 Gao Jiasheng**。✅ 已提:[1c7/chinese-independent-developer#1883](https://github.com/1c7/chinese-independent-developer/issues/1883) · [ruanyf/weekly#13544](https://github.com/ruanyf/weekly/issues/13544)(去掉草稿里「纯前端静态站」「人工译注」两处不实说法,写明译注与白话主要由大模型生成、本人审校)。HelloGitHub owner 没答,未提。
9. ~~两个导航站~~ → **owner 11-19:不提**。

**C · 只有 owner 能做的外部事**
10. **百度**:在百度搜索资源平台验证站点,推送 token 写进仓库根目录 `.baidu.env`(`BAIDU_PUSH_TOKEN=…`);之后每次发版 `npm run baidu-push` 自动推。
11. **谷歌周报接入**:Google Cloud 建服务账号、启用 Search Console API,密钥存 `.search-console.json`,Search Console 里把该账号加为受限用户(步骤在 `scripts/weekly-report.mjs` 头注释)。
12. **四个平台首发帖**(V2EX / 即刻 / 豆瓣 / 知乎)由你发,隔几天一处;稿在 `docs/promotion-drafts.md`。
13. **T1** 大陆 4G 实测(含微信内置浏览器登录、验证码邮件是否进垃圾箱)。
14. **A5** 用手机在生产上走一遍注册和评论。
15. **T3** 关 Cloudflare Web Analytics(11-19 查线上首页,beacon 还在注入)。
16. **O7** 安卓 keystore:你生成并备份到本机之外,我就出 release APK(gradle 与 `.gitignore` 已备好)。
17. **O8** ICP 备案:先打电话问清护照持有人怎么做人脸核验。

**F · 新项目:观象 · 书桌(2026-11-22 立项)**
- 纯原生 iPhone / iPad 学习 App。方案 [`desk-app-plan.md`](./desk-app-plan.md),当前状态见其中「进度」一节。M0–M4 已完成(11-22),M5 白话深读在做。

- **详注主线**(owner 11-22:争取全部典籍、App 与网站都用):道德经 → 首发另五本 → 其余典籍。做法、顺序、规模与待办见 `desk-app-plan.md`「详注主线」。全站 254 万字,首发六本只占 6%;进其余典籍前先报实测消耗。
- **Codex 这一轮(11-23 18:32 – 11-24 04:43)做完的**:观书插画 153 本 1828 张、典籍插画 2034 张(79 本里只有《难经》没有)全部出齐;图解此前已全部转完。典籍插画 11-24 已入库并上线(`public/desk/v1/art/`),观书插画随书包进了书房。Codex 周额度停在 69%(owner 要留三成),11-30 22:30 重置。出图脚本这轮加了多本同开(`gen-art-guanshu.mjs --books N`、`art-run-all.sh <每本并发> <同开本数>`)、图稳定即收工、额度守卫 `scripts/desk/codex-quota.sh --guard <线>`。
- **11-22 晚已发生产 1.35.26**:迁移 0007 已在远端 D1 执行(执行前核过表结构,12 条绑定原样保留),书桌服务端接口、六本内容包与白话包、273 张插画、详注层的网站显示都已在线。书桌 App 1.0.0 (1) 已上 TestFlight 内部测试(App Store Connect 记录 id 6837960311)。**还差**:owner 配 Apple 密钥三个 secret(注销时向 Apple 撤销授权用)、真机验三种登录与同步、送审。观象 App(套壳)要带上详注需另发一版 iOS。
- **书桌进度(11-22 晚)**:M0–M4 做完并入库(阅读器、六本内容包、深色、横屏双栏、划线批注、查书、账号与云同步、时长时钟、统计、每周目标、今日一章、学过 / 学完);M3 服务端代码已入库**未部署**(见上一条);六本插画 273 张已出(只在本机,未入库);M5 白话深读在做(内容包已带白话,图解结构化管线在试跑,格式见 `desk-baihua-spec.md`)。
- **书桌总待办(2026-11-26 按现状重理;每项等 owner trigger 再动)**
  - **已到线上(11-24)**:生产 1.35.34、书桌 1.0.0 (4) 上 TestFlight、书房 153 本换成新书包。含:观书「总纲 / 分章」两层形态 · 典籍插画 78 本 2034 张(入库 `public/desk/v1/art/`,owner 定「先放仓库,再大再放对象存储」)· 观书插画 1828 张(在书包里)· 详注 77 本 · iPad 横屏长译文框少一行(根因已修,有回归测试)· 脑图节点稳定 id 与截短整句 `full`、「读这一章」点按穿透 · VoiceOver 走查与补齐 · 书房上传页在观象 App 壳里可用(前端已发,壳要等新包)· 默认封面长书名、生僻字回退字体、统计省内存(11-23 `57096227`)。
  - **A · 等 owner 的**:① 真机验 build 4(观书新形态、插画、长按划线含 iPad 右栏、三种登录与同步、导入书包、书房加书、脑图、iPad 横屏长译文、VoiceOver 开着走一遍);② Sign in with Apple 密钥三个 secret;③ 生产建送审测试账号;④ 商店文案定稿;⑤ 说「送审」(清单 `desk-appstore.md` §4);⑥ 两批样图(`docs/review/art-2026-11-23*/`,未入库)的意见;⑦ skill 要不要装到 `~/.claude/skills/deskbook`。
  - **B · 送审前我这边的三条(11-26 做完)**:① 商店文案按 79 部重写(`desk-appstore.md` §1,加了书目、导入自己的书,命理只作文献研读、中医不提供医疗建议)、截图重截(两种尺寸各 9 张,加了添书书目、书首页、导入的书);② 送审备注补了添书、试导入的样例链接、书房对审核账号不显示、命理不含排盘;③ 隐私页「观象 · 书桌」一节补「导入的书只存本机」——已随 1.35.35 发生产。
  - **C · 详注长线**:见下条(停着,等 owner 发话)。
  - **D · 观象 App(套壳)**:**1.35.35 build 69 已于 11-26 提交审核**(WAITING_FOR_REVIEW,过审自动上架;带 77 本详注、书房上传页修复、`/apps` 页;发版说明 `docs/release-notes/1.35.35.md`)。
  - **书桌送审**:**1.0.0 build 7 已于 11-26 下午提交审核**(WAITING_FOR_REVIEW,过审自动上架;build 6 于 12:27 提交过,owner 真机看过 build 7 后定换包,带上三处排版提速)。build 5 上午提交过,走查发现「内置六本在书目换新包后打不开」后 owner 定撤回换包(`4a2ac5d2` 修;发生产脚本加了闸:内置六本的核心包名变了就停——build 5 及更早的 TestFlight 包仍有这个问题)。build 6 起带白话深读划线的旁白入口。填的内容:文案(`desk-appstore.md` §1)、截图两组各 9 张、类别 图书 / 教育、年龄分级 12+、免费、销售范围 147 个地区(欧盟 27 国与中国大陆不上)、隐私问卷三项、英文送审备注(`docs/release-notes/desk-1.0.0.md`)、演示账号与观象同一个(密码 owner 自己填的)。脚本 `scripts/desk/asc/`(`first-setup` / `shots` / `submit` / `withdraw`)。**还欠**:Apple 密钥三个 secret 未配(注销时不通知 Apple 撤销授权);上架后把 `src/features/AppsPage.jsx` 的 `DESK_STORE` 填上并发生产;被拒(尤其 4.3 重复 App)时的对策见 `desk-appstore.md` §3。
  - **App 介绍页与做书指引(11-26 做完;网站已发生产 1.35.35,书桌 1.0.0 (5) 已上传 TestFlight)**:网站新页 `/apps`(两个 App 的介绍、书桌截图、「给书桌做一本自己的书」四步,含 skill 怎么装);入口在首页底部一枚小签、各页页脚「App」、关于页;已进搜索 / og / llms。书桌上架后把 `src/features/AppsPage.jsx` 里的 `DESK_STORE` 填上(App Store id 6837960311),「正在准备上架」就变下载钮。书桌 App 的「自定义导入」页加了「让 AI 助手帮你做」三步与「把这份指引发到电脑上」,「添书 → 导入」菜单加了「怎么做一本书包」。
  - **E · 书桌 App 剩下的欠账**:**走查报告 `docs/desk-audit-2026-11-26.md`(11-26;性能 15 条、体验 16 条,末尾有处理记录)是这一节的清单**——已修:内置六本读不出包(在 1.0.0 (6) 里)、每章排两遍与分页成批预备栏(大章排版快约一倍,在 build 7 里);白话深读划线的旁白入口已补(在 build 6 里)。注释词去掉系统链接属性后大章排版再快十倍(长短经第六卷模拟器上 11.5 秒 → 0.64 秒;也在 build 7 里)。没修的大头:展开全部译文时超大章仍要几秒、每翻一页写盘与统计重算、同步每轮全量拉回、学习记录上限悄悄丢早年的、划线一滑就删不确认、插画内存不回落。另:命理九本白话里的交互小件 446 处被去掉(要 owner 定做不做)· 《难经》没有白话所以没有插画 · 模拟器补验过 iPad 横屏诗体 / 默认封面深色 / iPad 横屏脑图,都正常。
  - **G · 观象网站原有待办**:仍在本文件上方 A–D 各节(收录核查、百度 token、Search Console 接入、四平台首发帖、T1 / A5 / T3 / O7 / O8 等)。
- **详注 · 长线跟踪(owner 11-23 定)**:不赶工,长期补;**每次有新书的详注入库,都要让它在网站、观象 App、书桌 App 三处上线**(网站发生产;书桌走内容包,随网站发;观象 App 是壳,要打新包送审)。
  - **11-24 现状**:已入库并上线 **77 本 218607 条**(生产 1.35.33;书桌内容包随网站已发)。11-23 夜 Codex 做了佛组八本、兵家六本与《韩非子》前半(Codex 周额度按 owner 意思留三成,到 69% 停);其后 Sonnet 起草 + Opus 全量核查做了《韩非子》后半、法家其余三本、墨子、战国策、心学两本、古文两本、诗词曲四本、中医六本、谋略九本(约 115 万字,Claude 周额度 7% → 62%,每万字约 0.5 个点)。
  - **11-24 上午 owner 叫停**(「详注太费 token」「所有详注都停一下,都留到下周吧」——Codex 与 Claude 两边都停,11-30 之后等他发话再开):**不再用 Sonnet / Opus 跑详注,除非他明确说跑。** 只剩观数九本 91.5 万字(三命通会 52.2 万、滴天髓 13.3 万、五行大义 8.0 万、渊海子平 5.6 万、穷通宝鉴 3.1 万、李虚中命书 2.6 万、子平真诠 2.4 万、珞琭子 2.4 万、玉照 1.8 万);八本(三命通会除外)已 `notes-prep` 备好料,`scripts/.desk-notes/mingli--*/in`。Codex 11-30 22:30 重置(实测详注约 4500 字 / 点,留三成则一周约做 31 万字)。
  - **还欠**:观象 App(套壳)带上这批详注要打新包——1.35.26 仍在等审核,新版本号建不了;等它出审核后打一版并提审。上线脚本 `scripts/desk/notes-release.sh`(只带详注、不带未评审的新插画)。
  - 已完成 32 部 54.1 万字:易 6、道 15、儒 9、孙子、鬼谷子。
  - 还差 54 部 201.3 万字:命理 9 部 91.5 万 · 谋略 9 部 28.3 万 · 法 4 部 16.5 万 · 古文 2 部 13.7 万 · 中医 6 部 13.4 万 · 心学 2 部 8.7 万 · 墨 7.5 万 · 佛 10 部 7.3 万 · 诗词曲 4 部 7.3 万 · 兵 6 部 5.5 万 · 战国策 1.6 万。
  - 做法与实测:Codex 起草 + Codex 核查 + Opus 抽查最省也最好(Opus 抽查改动率约 1.4%,不占 Claude 额度),但 Codex 额度要先紧着插画;Claude 的做法是 Sonnet 起草(带 `notes-check.mjs` 自查保密度)+ Opus 全量核查,每万字约 0.6 个周额度点(Sonnet 自己核不住:颜氏家训 Sonnet 核后 Opus 仍改 5.9%)。红线重的中医、佛、谋略伪书整本过 Opus;命理最大,放最后。
  - 命令:`node scripts/desk/notes-prep.mjs <corpus>/<slug>` → `Workflow scripts/desk/notes-wf.js`(`{jobs:[{dir,book,n}]}`)→ `notes-apply.mjs` → `npm run check-data`;清单 `node scripts/desk/notes-run-all.mjs --list`。
  - 鬼谷子密度偏低(7.5 条 / 百字)待补;大学、中庸是早先低密度那批(7.5 / 8.4),可重做。
- **书桌 owner 11-22 晚回的**:鬼谷子封面 / 题图重出(已重出入库);插画成品入库(已入);换账号要先问一句(M6 做);M6 直接开,上架与提交审核放最后、能做的先做。**还等 owner**:挑 App 图标(四个候选 `scripts/.cache/desk-art/icon/`)、翻插画样张、送审前清单里只有他能做的几项(见 `desk-appstore.md` §4)。
- **书桌 M6(11-22 晚开)**:App 打磨与送审准备在做(换账号询问、字号、离线状态、各尺寸 iPad、关于页、隐私清单、商店截图、`ship.sh` 只写不跑);商店文案、隐私问卷、送审备注、送审前清单在 `desk-appstore.md`;隐私页已补「观象 · 书桌」一节(未发);待做服务端加固(Apple nonce、强制 PKCE、注销时向 Apple 撤销授权)。**送审等 owner 开口。**

**D · 等数据 / 可选 / 长期(我做,不急)**
- 大陆登录与邮件体验第二批,等 T1 的结果。
- 安卓 APK,等 O7。
- O11 观数备选书目(神峰通考等五部),可选。
- 诗词曲三组(唐诗 / 宋词 / 元曲 677 章)白话复核:owner 11-19 定不做。
- §三质量债和 D1 全站人眼通校:长期,读到哪改到哪。

---

## 2026-11-17 重理的「当前待办」(2026-11-19 重理时原样搬来,留作记录)

**现状(11-17 核过)**
- web **1.35.25** 在线(11-19,白话复核五批)。
- iOS **1.35.23** 在售(READY_FOR_SALE),App Store Connect 里没有在审的提交。TestFlight build 64 版本相同。
- 网页比 App 多一个补丁版本:1.35.24 只改了导读 11 处、版本流变 18 处、观数可选项和给爬虫的页面。App 要不要跟进,等 owner 开口(`./ship-ios.sh`)。
- **我这边没有不等 owner 就能开的活。** 下面 A–C 都要 owner 看、拍板或动手;D 是等数据或长期的事。

**A · 要 owner 看(各自几分钟)**
1. **收录**:`docs/indexing-check-2026-11-16.md` 文末三处(Search Console 的「网页」和「站点地图」,Bing 的站点地图)。爬虫拿到的页面 11-17 已补上站内链接,可以在 Search Console 对首页点一次「请求编入索引」。
2. **九月底那批 review 摘要**里还没回的两节(`docs/review-2026-09-30-digest.md`):第二节四处看内容(易经两篇导读、观数三篇白话、学脉图八条虚线);第三节两处在手机上点(段尾小点、PWA 自动更新)。
3. **观数三份代理复核汇报**抽看几条:`docs/mingli-baihua-review-2026-10-01.md`、`-translation-review-`、`-doubt-review-`。11-17 的导读订正逐条依据在 `docs/daodu-fixes-2026-11-17.md`,也可顺手看。
4. **App 外壳二、三档的真机手感**:转场、返回回到原位、标签记位、触感、外接键盘。在 iPad 和 iPhone 上用 1.35.23 走一遍,哪里别扭说一声。

**B · 要 owner 拍板**
5. ~~其他组要不要照观数那样跑一轮代理复核~~ → **owner 11-18:跑**。在跑,见下「E · 在途」。
6. ~~推广第二、三档~~ → **owner 11-18:做**。我这边的部分已做完(见「E · 在途」),剩下要他动手的:⑦ 百度搜索资源平台验证站点、把推送 token 写进 `.baidu.env` · ⑧ 谷歌 Search Console 给服务账号只读权限、密钥存 `.search-console.json`(步骤在 `scripts/weekly-report.mjs` 头注释)· ⑨ 四个平台的首发帖由他发 · ⑩ 三处 GitHub 提交(1c7 独立开发者列表 Issue / 阮一峰周刊自荐 Issue / HelloGitHub)等他定署名与 HelloGitHub 提不提 · ⑪ 两个导航站都要注册账号、对口程度一般,他定提不提。
7. ~~App 要不要跟到 1.35.24~~ → **owner 11-18:跟进**。见「E · 在途」。

**C · 只有 owner 能做的外部事**
8. **T1** 大陆 4G 实测,包括微信内置浏览器登录、验证码邮件是否进垃圾箱。
9. **A5** 用手机在生产上走一遍注册和评论。
10. **T3** 关 Cloudflare Web Analytics:11-17 查线上首页,`cloudflareinsights` 的 beacon 还在注入,在 Pages 后台关掉即可。
11. **O7** 安卓 keystore:gradle 签名配置和 `.gitignore` 都已备好,你生成密钥并备份到本机之外,我就出 release APK。安卓 App Links 也等这一步。
12. **O8** ICP 备案:先打一通电话,问清护照持有人怎么做人脸核验。

**E · 在途(11-18 起)**
- **B5 白话代理复核,推到其余 15 组 2276 章**:通用脚本 `scripts/baihua-review-prep.mjs` → `scripts/baihua-review-wf.js`(每章一个 opus 代理,只读输入 / 只写输出,另报站内译文疑误、不改译文)→ `scripts/baihua-review-apply.mjs`(结构 / 图块 / 引文子串 / check-baihua-draft 逐片校验,按原文件缩进与键序写回)。红线抽成 `scripts/lib/baihua-redlines.mjs`,生成与复核共用。分批按风险排:**b1 中医 / 谋略 / 佛 / 纵横 318 章 ✅ 11-18**(308 章 2012 处修正、0 拒收、站内译文疑误 415 条;36M token ≈ 周额度 11 个点)→ **b2 法 / 兵 / 墨 / 心 279 章 ✅ 11-18**(265 章 1534 处、0 拒收、译文疑误 225 条)→ **b3 儒 425 章 ✅ 11-18**(389 章 1993 处、0 拒收、译文疑误 219 条)→ **b4 道 / 易 332 章 ✅ 11-18**(314 章 1575 处、0 拒收、译文疑误 183 条)→ **b5 古文 245 章 ✅ 11-18**(96 章 398 处、149 章无需改、0 拒收;课本篇目白话的字形 / 分段按 10-05 改依课本后的底本对齐) → ~~b6 唐诗 / 宋词 / 元曲~~(owner 11-19:不做)。**收尾(11-19)**:五批 1599 章,实际改动 5779 处(另 1741 条代理存疑未改)、站内译文疑误 1056 条未改;共用约 1.8 亿 token(周额度 22%→75%)。owner 11-19 定:诗词曲不做,已做的发生产 → **web 1.35.25 上线**(入口哈希核过、线上抽章核过、IndexNow 716 页)。全部条目的可筛选页 `reports/baihua-review-2026-11.html`(不入库)。存疑 1741 条与译文疑误 1056 条要不要处理,等 owner 看过再说。汇报 `docs/baihua-review-<批>-<日期>.md`,**改得对不对须 owner 抽看**。
- **B6 推广**:百度主动推送 `npm run baidu-push`(按层级先推首页 / 各组 / 各书,每天推到配额用完,没 token 时自动跳过)· 每周流量周报 `npm run weekly-report`(Search Console + 站内匿名研读 + 推送状态,出 `reports/`,已 gitignore),排成每周一 9:00 的定时任务「观象 · 每周流量周报」。首份周报:近 7 天读满 30 秒的真人读者 4 个;另有约 625 个美国来源的单次访问,像是会跑脚本的爬虫。
- **B7 iOS 1.35.24**:✅ 11-18 build 65 已上 TestFlight(内部测试组)并送审,WAITING_FOR_REVIEW,过审自动上架(发版说明 `docs/release-notes/1.35.24.md`)。

**D · 等数据 / 可选 / 长期(我做,不急)**
- 大陆登录与邮件体验第二批,等 T1 的结果。
- O11 观数备选书目(神峰通考等五部),可选。
- 安卓 APK,等 O7。
- §三质量债和 D1 全站人眼通校:长期,读到哪改到哪。

> owner 的 Doris 里有四条「观象:…」任务,是 11-16 记的 B–E 对照。11-16 14:56 已被归档为完成,但大部分勾没打。以本节为准。

---

## 2026-11-15 重列的「当前待办」(2026-11-17 重理时原样搬来,留作记录)

**在途**
- iOS **1.35.23 已上架**(11-17 查到 READY_FOR_SALE,过审自动发布;含外壳第二、三档 + 震动 + 七组新首页 + 版本流变 61 本 + 观数订正)。TestFlight build 64 同版。
- web **1.35.23** 在线(2026-11-16):七组新首页 + 小组首页两行 + 版本流变 61 本 + 观数 113 条订正。

**A · 我能做的** —— 11-15 两轮 + 11-16 两轮都做完了,已上生产(web 1.35.22)。
- **11-16 做的**:① 新首页推到佛 / 兵 / 法 / 中医 / 谋略(七组 60 本);书少的组与一组一书的首页(心 / 墨 / 纵横 / 古文 / 诗词曲)加「接着读」「门道」两行 ② 版本流变条从 7 本推到 **61 本**(三个 opus 代理写、主会话核,1016 引文 0 坏)③ check-links 补「数据里的链接」④ 本文瘦身,旧段落搬 `todo-archive.md` ⑤ 1.35.22 发版说明。
- **11-16 owner 回「三项都同意」→ 当天改完上线**:
  - 《滴天髓阐微》刊行者统一为「清·任铁樵增注,民国·袁树珊校订刊行」(查证 `docs/ditiansui-publisher-note.md`);68 条存疑照归类办(`docs/mingli-doubt-68-triage.md`:改弱 25 · 删 6 · 读音三处取建议项)。合 **106 条补丁 107 处、13 个文件**,清单留档 `scripts/sources/mingli/fixes-2026-11-16.json`(每条带来源)。
  - 主会话在批准范围上多做的三样(都写在清单的 src 里):①「煞即杀,读 shā」从点名的 3 章推到全组同一句话的 27 处(神煞义与只列读音的几处没动)② 两张图里的字随正文同改 ③ 穷通第 10 章没加「评注本一题《造化元钥》」那句括注(核不实)。
  - 九月底 review 摘要里三处「我拍的板」(月相盘画天象图 / 秦君灰带保留 / 朱→陆那条边保留)owner 认可,不改。摘要第二、三节(两篇易经导读、观数三篇、学脉图虚线、手机上两处)仍等他有空看。
  - 当天晚些 owner 说「留着的这几样直接做了」→ 又补 7 条(清单同一份,共 113 条):任注字数按底本分层统计统一为「三千余字 / 十一万余字」;滴天髓第 38 章校勘说明分清「据见证本」与「据书内用例」;剩下 3 处「煞」的读音按各章字义定。web 1.35.23。
- **11-17 owner 又说「A 里能做的都做了」→ 这一轮自己找活干的四样(**11-17 晚 owner「上线吧」→ 已随 web 1.35.24 上生产**,入口哈希核过、线上用爬虫身份验过〔首页 104 条 / 道德经书页 84 条站内链接〕、IndexNow 推 4683 页;同批把参同契导读「其余各组之间一律不互链」改成符合现状的说法,阴符经导读「参同契有一处桥」订正为四十五处)**:
  - **爬虫拿到的页面补站内链接**(最要紧):此前给爬虫的 HTML 里一条 `<a>` 都没有,首页是空壳——很可能是谷歌零收录的原因之一。现在首页 → 各组 → 各书 → 各章,章页带面包屑 / 上一章 / 下一章 / 白话,索引里 5241 页**每页至少一条入链**(共 1.5 万条);正文摘录 600 → 1200 字;顺手修 `/concepts` 标题被最后一个概念覆盖的旧毛病。`build-content-assets.mjs buildOgIndex` + `functions/_middleware.js botBody`,测试三条。
  - **版本流变条独立复核**:三个 opus 代理把 54 条逐节点与导读整篇对读,查出 18 处(丢限定词 6 · 年代 / 次序 6 · 引文不贴 3 · 拼接失实 2 · 无依据 1),全部改完;心经、鬼谷子两条调了节点先后。
  - **观数余下的「可选」项**:滴天髓第 8 / 40 / 55 / 63 章「道光年间」去定点、第 1 章「重新撰辑」→「校订」、穷通第 4 章两处「诸家」(清单共 123 条)。
  - **导读疑似硬伤 12 处**:复核时顺带发现的,另派代理逐条核实(自相矛盾的以导读交代更细的一处为准,其余查两处独立来源)——**改 11、不改 1**(维摩诘导读把支敏度系于西晋,有《出三藏记集》原文依据),30 条补丁,版本流变里的引文同步;逐条依据与来源见 `docs/daodu-fixes-2026-11-17.md`。**留给 owner 定的一句**:参同契导读「其余各组之间一律不互链」与现状不全合(概念互见、全站搜索、logo 都跨组),没改。
- **仍等 owner 的**:`docs/indexing-check-2026-11-16.md`(谷歌零收录,要他看 Search Console 三处)· `docs/promotion-drafts.md`(稿中【确认】处)。

> B–E 这几段 owner 11-16 让记成他自己的待办:已写进他的 Doris(四条「观象:…」任务,各带清单),这里留作对照。

**B · 推广(上线已一个月,可以看数据了)**
4. 先看 Search Console / Bing 收录与来源,再定:第二档 ⑦ 百度站长平台(owner 验证一次 + 自己填推送密钥)⑧ 每周流量周报(Search Console 只读授权一次);第三档 ⑨ 社区首发帖(V2EX / 即刻 / 豆瓣 / 知乎,我写稿 owner 发)⑩ GitHub awesome 列表 PR ⑪ 国学导航站提交。

**C · 内容质量,要 owner 看 / 拍板**
5. O1 review `docs/review-2026-09-30.md`(九月底那批)。
6. 观数三份代理复核汇报抽看:`docs/mingli-baihua-review-2026-10-01.md` · `-translation-review-` · `-doubt-review-`。
7. 拍板:《滴天髓阐微》刊行者口径(多章写徐乐吾,代理与底本框注指向袁树珊 1933 年刊行)· 跨章核后仍存疑的 68 条留不留 · 其他组要不要照观数跑一轮代理复核(费额度)。

**D · 只有 owner 能做的外部事**
8. T1 大陆 4G 实测(含微信内置浏览器登录、验证码邮件是否进垃圾箱)· T3 关 Web Analytics · A5 用手机在生产上走一遍注册 + 评论。
9. O7 安卓 keystore(生成后我出包上 Play 内测;安卓 App Links 也卡在这里)。
10. O8 ICP 备案(问清护照持有人的人脸核验)。

**E · 等数据 / 可选 / 长期**
- 大陆登录与邮件体验第二批(等 T1)· 研读统计 `reading_events` 滚存表(量起来再做)· O11 观数备选书目(可选)· D1 全站人眼通校(长期,读到哪改到哪)。

---

## 2026-10-01 N 表收口后重列(留作记录)

### 2026-11-09 iPad / App 外壳第一档 —— 2026-11-15 已合 main、上生产 web 1.35.19、iOS 1.35.19 送审
方案 `docs/ipad-app-plan.md`。已做:形态判断地基 · 平板 / 宽屏固定导航 · 一屏「书房」首页(题图压卡)· 接着读 / 索引 / 我的 · 选章面板 · 去浏览器痕迹 · 44pt。预览加 `?shell=app`。**待 owner 看**:合 main → 发生产 → 打 TestFlight;第二档(转场、回原位、标签记位、横屏分栏)、第三档(触感、键盘)未开工。真机手感(回弹、safe-area)只有 owner 能验。

### 2026-10-15 推广第一档上线(web 1.35.18)
owner 要求「不费我精力、尽量自动化」。已做:AI 检索爬虫拿正文 · JSON-LD 面包屑 / 书 / 章 · 章页卦页 SEO 标题(前后端同源)· 81 张分享卡 · sitemap 索引 + lastmod + 图片 · llms.txt · IndexNow(发版后 `npm run indexnow`)。
**待 owner 挑**:第二档 ⑦ 百度站长平台(owner 验证一次 + 自己填推送密钥)⑧ 每周流量周报(Search Console 只读授权一次);第三档 ⑨ 社区首发帖(V2EX / 即刻 / 豆瓣 / 知乎,我写稿他发)⑩ GitHub awesome 列表 PR ⑪ 国学导航站提交。建议上线两三周看收录与来源数据再定。

### 2026-10-07 现状
- web **1.35.15** 在线(10-06:邮箱验证 + 找回密码改进 · 发信走 Cloudflare Email Service〔hexa-mailer Worker,owner 实收 foxmail 验过,发件 notify@mail.gavin.pub〕· 换头像〔随机线条几何 / 流派印记,不收上传〕· 脑图鼠标修复 · 观书书架自适应)。
- iOS **1.35.11 已上架**;**1.35.15 build 58 已送审**(10-07,WAITING_FOR_REVIEW,过审自动上架;含邮箱验证 / 换头像 / 脑图修复 / 观书书架)。N11 三处定字在其后,随下一版。
- O6 已全(生产 secrets 有 GOOGLE_CLIENT_ID/SECRET、TURNSTILE_SECRET_KEY、RESEND_API_KEY)。

### ✅ 2026-10-01 批次收官(owner:「这一批次接近收官」)
**10-05**:web **1.35.12** 在线(观书书架列数自适应,只发 web;下次 `./ship-ios.sh` 取 package.json 即为 1.35.12,与 web 对齐);iOS 1.35.8 已上架,**1.35.11 build 57 已送审**(WAITING_FOR_REVIEW,过审自动上架;含古文 44 篇依课本、归去来兮辞补序、观书三连击入口)。
剩下的全部是 owner 的事或等数据:① 抽看观数三份汇报 ② O1 review 九月底那批 ③ 定《滴天髓阐微》刊行者口径(徐乐吾→袁树珊)④ 68 条「仍核不到」留不留 ⑤ 其他组要不要照观数跑代理复核 ⑥ A5 评论手机复测 / T1 大陆实测 / T3 关 Web Analytics / O6 三项凭据 / O7 keystore / O8 ICP ⑦ iOS 1.35.0 审核结果 ⑧ 续跑 ⑥ 第二批(等 T1 数据)⑨ 研读统计攒数据后看后台。O11 可选书目不强求。

### ⏸ 2026-10-01 暂停点(额度到线,owner:「没做完的整理好 todo,后面续上」)

**已上生产**:老师首次打开 T4/T7/T9 · 易经首页改版 + 两层导读 · 古文研读组(《古文观止》222 篇 + 课本古文补编 23 篇,译注延/导读全成,白话 **59/245**)· 全站索引已同步(名句 79 / 时间轴两书 + 二吴 / 义理专题两处 / 关于页凡例 / feed·搜索·og·书目·篇幅档自动)· **10-01 续:B8 邮箱统一 hexa@gavin.pub · B9 字体方案 A(阅读页按需加载)· A4 跋顶栏入口 + 手机顶栏去 ☯、底栏补「我的」· A6 二维码卡已交 · A2 研读统计全套(见续跑 ③,已落地)· **10-01 深夜:古文白话全成 245/245 · 中医三件 · 可选件三件 · O12 ① · 观数复核 329 章 · iOS v1.35.0 build 54 上 TestFlight**。

**续跑 ① 古文白话铺完 —— ✅ 10-01 全成 245/245(古文观止 222 + 补编 23),已上生产;名句补 40 条 → 119**
1. 起批前 `get_usage` 看额度:一批 12 章 ≈ 3.2M token(≈周额度 3 个点),24 章 ≈ 6.4M;5 小时窗口 ≥85% 或周 ≥97% 就别起(中途撞线会丢代理)。
2. 现成脚本 `scripts/.baihua-guwen-guwenguanzhi-wf.js`(**第 15–39 篇,24 单元**,baihua-step 已生成未起跑)→ `Workflow({scriptPath})`。
3. 每批完成:`node scripts/baihua-step.mjs <该 workflow 的 .output 文件>` → 自动装配 / check-data / 提交 / 算下一批(CAP 24)/ gen 下一个脚本并打印 `LAUNCH …` → 再 `Workflow`。打印 `DONE` 即全成。
   要小批就手动 `node scripts/gen-baihua-wf.mjs guwen guwenguanzhi <from> <to> --verify-model=opus`(gen 自动跳过已有章;补编是 `guwen kewen`)。
4. 全成后:`npm run build` → `npx --yes wrangler pages deploy dist --project-name=hexa-gavin-pub --commit-dirty=true` → 核入口哈希;再 `node scripts/harvest-mingju.mjs guwen` 看新候选名句,挑几条补进 `scripts/authored/mingju-extra/guwen.json` → `node scripts/build-mingju.mjs --write`。
5. 途中撞会话/周额度上限:等重置或 owner reset,`baihua-step.mjs` 不带参数直接续(它只看缺哪些章)。`.baihua-attempts.json` 记失败次数,≥3 次的章会被放弃并在进度行列出。

**续跑 ④ 观数白话代理复核 —— ✅ 10-01 全部跑完:329 章 324 章有修正、2382 处采纳、233 处代理存疑未改(列在汇报里),43M token;汇报 `docs/mingli-baihua-review-2026-10-01.md` 等 owner 抽看。衍生待办 → 续跑 ⑤**
1. `node scripts/mingli-review-prep.mjs` → 329 章输入分片到 `scripts/.mingli-review/in/`(已跳过 09-30 人读的玉照 9 + 三命 261 + 五行大义 44)
2. `Workflow({ scriptPath: 'scripts/.mingli-review-wf.js', args: { units: <scripts/.mingli-review/units.json 的内容> } })`(每章一个 opus 代理,只读输入 / 只写输出)
3. 完成后 `node scripts/mingli-review-apply.mjs <该 workflow 的 .output>` → 逐片校验合并、写 `docs/mingli-baihua-review-<日期>.md` → `npm run check-data` → commit → 发版
4. **代理改的对不对仍须 owner 抽看**汇报里的修正条目(机器闸只保证没改坏)

**续跑 ⑤ 观数译文层复核 + 存疑跨章核 —— ✅ 10-01 两轮都跑完:译文层 126 章核、83 章 169 段改(`docs/mingli-translation-review-2026-10-01.md`);跨章核 129 章 231 条:成立 162 · 要改 191(97 章 350 处合并)· 仍存疑 68(`docs/mingli-doubt-review-2026-10-01.md`)。两份汇报等 owner 抽看。全书口径待定:多章写「徐乐吾整理刊行《滴天髓阐微》」,代理与底本框注均指向袁树珊 1933 年刊行,见下面 owner 清单。**

**续跑 ⑤′ 原稿(已完成,留作记录)**
- 111 章的代理附注提到**站内译文**(`scripts/authored/mingli-translations.json`,随原文一起显示的那一层)有可疑译错(如滴天髓 3「中受饥寒」译作「中年饥寒」、五行大义 4「解」译作「解散」);这一层本轮没动。做法:从两份 .output 的 note / findings 里 grep「站内译文|译文真源|一并核改」抽出条目 → 逐条核 → 改真源 → `node scripts/fetch-corpus.mjs mingli`(只重抓 mingli,逐书 diff 核只有预期变化)。
- 代理拿不准没改的 233 处(汇报里标「未改(存疑)」)多数是引他章 / 他书的说法,本章原文核不了:可按书另起一轮「跨章核」,给代理整本原文而不是单章。

**续跑 ⑥ 大陆登录 / 账号 / 邮箱体验 —— 10-01 下午第一批已上线(web 1.35.4)**
- ✅ 登录浮层:邮箱为主路径,Google 放后并明示「大陆网络通常打不开」;新增「忘记密码」:邮箱 → 6 位验证码(10 分钟、错 5 次作废、60 秒不重发)→ 新密码并登录,旧会话全部作废(`POST /auth/code/send` purpose=reset、`POST /auth/password/reset`,纯函数 `server/auth-code.js`,表 auth_codes 存哈希)
- ✅ 评论:Turnstile 脚本 8 秒内加载不了 → 自动降级「发验证码到登录邮箱」,`POST /comments` 收 `emailCode` 替代 turnstileToken(同一枚码一次性)。本地 wrangler + D1 全链路验过(错码 / 重用 / 无验证 / 正码)
- 验证码邮件走 Resend 已验证的 send.gavin.pub,与评论通知同一发件域;生产只要 RESEND_API_KEY 在就能发
- 待 T1 实测数据再排:验证邮件到达率与进垃圾箱(发件人名 / 主题 / SPF 已有);微信内置浏览器里的登录态;Google 登录在大陆的真实失败形态(是超时还是报错)→ 要不要干脆按 IP 地区隐藏按钮

**续跑 ② 等 owner 定**

**续跑 ③ 研读统计 —— ✅ 2026-10-01 ①–⑤ 全部落地并上生产**(方案 `docs/reading-stats-plan.md` §7):`src/features/reading/readClock.js`(活跃时长:可见 + 60 秒内有操作才计,单次封顶 1800 秒,换章/隐藏/pagehide 结清,满 300 秒先交「部分」)· `readDays`(入同步,键 `day|corpus|slug|ch|dev`,本机 400 天 / 2500 键封顶)· `readRecent`(本机)· telemetry 只订阅 `gx:read-session` 发 beat · `readStats.js` + `/stats` 页(四窗 / 热力 / 常读 / 最近看过)· 设置浮层「研读统计」三数 + 账号「把我的研读时长计入账号」开关(关 → `DELETE /api/me/reading`)· 各组 /me 一行 · 服务端 `readDays` 入 DATA_KEYS(MAP)+ `/admin/readers(/:id)` + `/admin/stats?window=`(活跃/回访/中位数/直方图/按时长 Top)· 后台读者栏(昵称 + 头像,不显示邮箱,点开热力 + 章级明细)· 隐私页新 §五 / 关于页 / 设置 / 页尾同口径。
- **顺手修了一个两个月的生产 bug**:客户端 DATA_KEYS 自 07-30(段级续读)起就带 `readPos`,服务端白名单没加 → 每次 `/sync` 整包 400「unknown sync key: readPos」,登录用户的云同步一直静默失效;现服务端已登记(SCALAR)、客户端补默认值 `{}`。
- 剩 ⑥(可后置)`reading_events` 90 天滚存表——量起来再做。
- 「课本文言文索引」页 —— owner 10-01 定**不做**。补编《孙权劝学》—— owner 定**不去**。
- 老师清单剩余:T1 大陆实测(只有你能做)· T3 关 Web Analytics(你一键)· A5/T10 评论链路复测(注册 + 评论 + Turnstile + 微信内置浏览器,**须 owner 用手机在生产上测**,我不能在生产注册账号)。T5/T8/T11/S3 已做。


> **现状**:A / M / N 三张单全清,全部在生产 `hexa.gavin.pub`(入口哈希核过,568 测试 / check-data / check-links 全绿)。**我这边没有不等你就能开的活了**,下面全是要你看、要你拍板、要你动手的。

### O · owner 的(按顺序做,每条一句话就够)
**① 先看**
- [ ] **O1 逐条 review `docs/review-2026-09-30.md`**——交互化十件 / 顺手修复 / PWA / 首页四轮 / 时间轴缩放 / 观数收官与人读修正 / 韵书页。打勾,意见写条目下。

**② 拍板**(回复编号 + 选项即可)
- [x] **O2 我拍的三处板认不认**(owner 10-01 深夜:认):月相盘用天象图(不用三十日圆环)· 战国策时间轴保留「秦君在位」灰带(通行纪年,凡例注明)· 学脉图「朱熹指摘陆九渊」那条边用阳明转述朱子的话(note 已注明)。
- [x] **O3 中医三件做不做**(owner 10-01 深夜:做 → 见 R'):本草 6×3 矩阵 / 素问五行藏象图 / 伤寒六经目录(各 1–2 天,方案 `docs/interactive-plan.md` 第一梯队)。
- [x] **O4 渊海子平第 45 章拆不拆**(owner 10-01:不拆,就这样):「喜忌篇」实为喜忌篇 + 继善篇并成一章;拆开牵动其后全部译注 / 白话 / 概念落点 / 矩阵下标,整链同步约半天。
- [x] **O9 观数白话人读抽查续不续**(owner 10-01 深夜:续 → 见 R'):已读 17/331 篇,每轮 ~15 篇 ≈ 1M token;不续就并入 D1。
- [x] **O10 要不要加可选件**(owner 10-01 深夜:三件都加 → 见 R'):唐诗「体裁 × 诗人」矩阵 · 人物索引推广到孟子 / 传习录 · 禅宗传灯谱系。
- [~] **O11 观数备选书目收不收**(owner 10-01:记为可选,不强求):神峰通考 / 五行精纪 / 三命指迷赋 / 星命总括 / 紫微斗数。
- [x] **O12 扩展区汉字方块怎么根治**(owner 10-01 深夜:先做 ① → 见 R')(二选一或都要):① 管线保留繁体原字(149 字 461 处,所有设备可显示,代价是简体正文混几十个繁体僻字)② 自托管开源字体子集(Jigmo CC0 / Plangothic OFL,根治全部 338 字,**需你允许下载字体文件**)。底本自身的避讳缺笔字只有 ② 能解。

**②′ 新到:「老师首次打开」清单**
- [x] **O13 review `docs/teacher-first-visit-plan.md`**(owner 10-01 答:1 B · 2 不做课本筛选但古文观止与滕王阁序要做〔已成〕· 3 A · 4 统一并去掉跋里括号〔已改〕· 5 每次 bump 跋版本〔规矩入 CLAUDE.md〕· 6 文案不改、Turnstile 不可达可降级邮箱验证码 · 7 二维码不要):另一个 agent 出的 T1–T11 已逐条对线上核过(4 条与现状不符已标),我的方案与 7 个待拍板问题在文末 §4;T1(大陆 4G 实测,含评论 Turnstile、微信内打开)只有你能做。**未开工**,等你圈。

**③ 动手**(外部账号 / 设备)
- [x] **O5 iOS 发版**:v1.35.4 build 55 **10-03 已过审上架**(10-01 送审;含观数三轮修正、账号体验第一批)。1.35.0 的提交用 `scripts/asc-withdraw.mjs` 撤回后复用草稿改名,流程:`./ship-ios.sh` → 若有在审版本 `node scripts/asc-withdraw.mjs` → `node scripts/asc-release.mjs <版本> docs/release-notes/<版本>.md`。
- [x] **O6 登录 + 评论 Phase 2 三项前置**(10-07 核:三项 secrets 均在生产,Google 登录 / 评论 / 发信均已实用):Google OAuth 凭据 / Turnstile 站点密钥 / Resend 域名验证(代码八批次已完成)。
- [ ] **O7 安卓 keystore**:你生成(10 分钟,备份到本机之外)→ 我出包 → Play 内测。
- [ ] **O8 ICP 备案**:一通电话问清护照持有人怎么做人脸核验。

### R' · review 意见已改(owner 边看边提,即改即发)
- 10-05 **古文课文改依统编版课本**(owner:「课文版本按课本来,都调整下」,定:直接改古文观止 + 公开电子课本对校):国家中小学智慧教育平台 11 册统编版语文电子课本(源 PDF 需登录,改用公开页图)→ 五个代理对着页图只报差异(整篇转录被输出过滤拦)→ 五个独立代理复核(抓出 3 处漏改)→ `gen-guwen-textbook.mjs` 合成 `scripts/sources/guwen/textbook.json` → fetch-corpus `textbookOverride` 替换 **44 篇**(古文观止 23 + 补编 21;字句、标点、分段、节选范围都照课本,阅读页题下「文字依统编版语文××册」)。译注延 44 篇重跑(延伸里写明与旧底本异文);白话**不重写**(owner:「关键字改一下就好」):引文按新旧原文逐字对齐改写 424 条、课本删去的 10 条改说明段、正文关键字替换 100 组、段号重编 62 处、版本句代理修订 100 句 + 手修 7 处;补编书级导读「一字之差 / 课本删去的」两节与古文家级导读两处随之改口。**12 篇不在现行统编版**(滕王阁序、后赤壁赋、报任安书、祭十二郎文、游褒禅山记、触龙说赵太后、捕蛇者说、五柳先生传、秋声赋、读孟尝君传、河中石兽、洛神赋)照旧;滕王阁序首句补注「通行本与旧人教版作豫章故郡」。**10-05 续**:归去来兮辞的序已补——fetch-corpus 新选项 `prefaceExcerpts` 从维基文库《歸去來辭》页按起止标记切出序(与 excerpts 共用 `extractExcerpt`),再对课本页图对校(8 处)、人眼复核,译注延重跑。九下(旧版)与九上重复的三篇取九上(2022 修订版)。
- 10-03 **搜索结果点进去高亮并闪几下命中处**(owner:「要确保在屏幕上,自己滑到这个点」):结果链接带 `?hl=` + 正文 `seg=`,长章自动落到对应屏(传习录卷下第 46 段 → 第 2 屏验过),滚到屏幕正中、色块闪 4 下停约 5 秒淡出,页面仍在排版时色块跟着文字挪;卦页 / 读经页 / 白话页三类验过。另:书架卡「可阅读」改书名上方随文小标签(1.35.7 已上)。
- 10-03 **全站搜索两处**(owner 截图):① 「知其白,守其黑」搜出道德经三十九章——查的不是索引错,是 PWA 的 SWR 缓存让新 `index.json` 配上旧分片、位置错位 11 条;分片改带版本号的文件名由 index 指路,永不错配 ② 结果带原文预览:正文 / 易经两类,命中句标朱、前 18 字后 36 字,查询与原文标点不同也对得上(去标点影子串定位);预览桶 1024 个按 id 哈希 + 5 个超长章单独文件,只取显示的那几条。顺带:check-links 认 `/yijing/school` 与 `/yijing/zhouyi/daodu`(此前两条误报坏链)、正文结果的「道藏研读 · 道藏研读」去重。**首页去「全文 → 跋」**、**书架卡篇数 / 篇幅档窄屏不折行**同批。
- 10-02 **开/关类控件统一滑动开关**(owner:「开」一个字分不清是当前状态还是点击结果):新 `.switch`(拨右 + 朱砂底 = 开,开态绑 `--cinnabar-pure`,关态钮色按主题 `--switch-knob`),设置浮层三处 + 阅读页译文/格律 + 卦页显示译文 + 韵书页只看句末共七处,`role=switch`;规矩入 CLAUDE.md。web 1.35.5。
- 10-02 **书少的组首页直接展开目录**(owner:「典籍少的类别在大类这里就展开典籍内容」):抽 `reader/BookOutline.jsx`(题解 + 导读 + 续读 + 全部篇目,五分支),`ScriptureShelf` 书数 ≤2 且全可读即展开(墨 42 篇 / 心 传习录三卷 34 条 + 大学问「读全文」/ 纵横两本),目录标题带书名「《传习录》目录 · 3 卷 34 条」(owner 追问「读者知道是传习录吗」);唐诗/宋词/元曲/古文四组 DOM 不变。**手机页脚跋印被底栏压住**:底栏「搜索」是未重置的 button(默认灰框把栏撑到 77px)、页脚只留 72px → 页脚底距 96px + 按钮重置。web 1.35.6。
- 10-01 深夜 **O3 中医三件**(I1 本草六部三品矩阵 / I2 素问五行藏象图 / I3 伤寒六经目录):只排原书结构、每格挂原文、闸逐格回查,不画传变、不述功效;规格 design-v24 §13。**O10 可选件三件**:人物索引推广到孟子(53 人)/ 传习录(24 人,短称呼格、长卷 `?p=` 落屏),派生器与页面抽通用、论语零变化;禅宗传灯图 `/fo/lineage`(儒门学脉图视图抽通用,15 人 17 边 25 引文全出《坛经》,释典首页加入口);唐诗体裁 × 诗人矩阵(诗人从诗页 author 派生,77 家 320 首);规格 design-v24 §14。**O12 ①**:`t2s` 保留简体落在 BMP 外的繁体原字(155 字 492 处),存量用映射脚本改生成物 + 下游 113 文件 1360 处,check-data 全绿;整站重抓踩坑记 CLAUDE.md「工程坑」。**O2 认**。
- 10-01 **A2 研读统计**(owner 定 C:默认开、明说「仅收集阅读时长数据,用作网站优化」):一个活跃时长时钟三处消费(本机统计 / 云同步 / 匿名埋点),`/stats` 四窗 + 近一年热力 + 常读 + 最近看过,设置浮层三数 + 账号开关(关即删服务端那行),各组 /me 一行,后台加时间窗 / 活跃回访 / 中位数 / 停留分布 / 按时长 Top / 读者栏(不显示邮箱,点开热力 + 章级明细),隐私页新 §五。本地 wrangler + D1 全链路验过(注册 → 同步 → 后台看到 → 关开关行删除 → 再开补传)。**顺手抓到云同步两个月静默失效的 400(`readPos` 漏登记)并修掉。**
- 10-01 B8 联系邮箱统一 hexa@gavin.pub;B9 字体方案 A(正文衬线只在阅读页按需 import,首页/门户/组首页系统衬线);A4 桌面顶栏加「跋」、手机顶栏隐藏 ☯、底栏各站补「我的」;A6 二维码卡片(1600² PNG)已交;A3 课本索引页 owner 定不做;B7 孙权劝学不去。
- 10-01 门户外壳左上角「观象」印章改真朱砂(原随门户墨调变灰)。
- 10-01 跋:「凭什么信」改题「说明」并挪到联系方式之后(署名 → 缘起 → 联系方式 → 说明 → 协议 → 版本 → 鸣谢)。
- 10-01 「老师首次打开」清单三件(owner 圈定 T4/T7/T9,方案见 `docs/teacher-first-visit-plan.md`):**T4** 首页首屏改文案不改布局——主张改「古书原文,一句一句读明白」、四个计数下移到「索引」段、首屏加跋里「缘起」第一段 + 「全文 → 跋」(自定义事件开落款浮层)+ 三条「第一次来从这里读起」入口,大模型只在跋里说;**T7** 段落操作按钮触屏默认收起、段尾 6px 小点点开(不用长按),★ ✎ 🔗 🖼 四枚换同一套线性 SVG(`reader/ActIcons.jsx`);**T9** index.html 的 description 数字改构建期从 stats.json 注入(vite `statsMeta` 插件 + check-data 闸,stats 加 `shelves`)、名句门牌「十四组」改「各组」、跋里版本号(停在 1.34.0 的假数)改显示构建提交号。T6《古文观止》新组开工中。
- 10-01 **T6 古文研读组**(方案 A):新组 `guwen`(观文/绛紫,集部第四组,一组一本书,与唐诗同形态)+《古文观止》222 篇原文入库(管线新选项 dropSpaceLines/stripInnerSpaces/splitLongParas + chapterMeta 并出处);首页按十二卷列篇、篇题旁标出处/作者,阅读页题下小字「出自《左传》」「王勃」。译注延(46 单元 92 代理 12.1M token,0 丢弃锚点)、两篇导读、**课本古文补编 23 篇**(excerpts 摘录模式,译注延 4.0M token)均已成并上生产;白话 owner 定全铺(古文观止 222 + 补编 23,起草校对皆 opus,「有一次 reset」),课本 46 篇先行、其余由 baihua-step 自驱(CAP 24)。**全站索引已同步**(名句 79 / 时间轴两书 + 二吴 / 义理专题两处 / 关于页凡例 / feed 自动)。白话进度见 `npm run check-data` 白话覆盖行;周额度到 97% 即停等 owner 的 reset。课堂回忆那段 owner 定不写。**课本古文盘点稿 `docs/guwen-textbook-list.md`(三档 + 补编/索引页方案)等 owner 圈选。**
- 10-01 易经首页改版:去「今日一卦」与道藏入口;四个模块在首页展开(六十四卦全列分上下经 + 总览四视图 · 六法分拼卦/起卦 + 推演入门/示范/筮例 · 五部经传带进度 + 彖象文言随卦 · 八经卦表 + 学堂十二篇带已读勾)· 补两层导读:**家级「易学的来路」**(Fable 写,11000 字加厚,三对张力:经/传 · 象数/义理 · 占/学,27 条引文 0 坏)+ **书级「《周易》的前世今生」**(7300 字,作者疑案/判词簿/十翼/经传拆合/版本出土/五条去路)。基建:check-data 导读引文闸认 `hexagrams` 卦序、school FLOOR 加 yijing、DaoduPage/SchoolPage 加 `back`/`slug` prop、路由 `/yijing/school` `/yijing/zhouyi/daodu`。
- 10-01 唐诗 / 宋词 / 元曲三组首页改成「一组一本书」形态(`SingleBookHome`):不摆书架卡,直接展开该书目录——唐诗按七类分段逐首列 320 首、宋词元曲一首一章平铺,点诗题直落;宋词补遗列「另收」
- 10-01 去掉桌面右上角组内互切钮(易经 ⇄ / 道藏 ⇄)· 去掉读经站与道藏首页「今日一章」卡 · 诗词曲阅读页两套索引对齐:屏条改标「首题 – 末题」范围、侧栏按「第 N 屏」分隔、点诗题/条头直落标题(scroll-margin,不再被工具条挡)、侧栏 140→196px 且长题可换行(传习录条头同样锚到条头)

### N · 我这边(等你上面的答复后开)
| # | 事 | 依赖 |
|---|---|---|
| N5 | 按 review 意见改 | O1 |
| ~~N6~~ | ~~中医三件 I1–I3~~ ✅ 10-01 已上生产 | — |
| ~~N7~~ | ~~渊海第 45 章拆章~~(owner 10-01:不拆) | — |
| ~~N8~~ | ~~观数白话下一轮抽查~~ 10-01 改为代理复核 329 章,汇报待 owner 抽看(见当前待办 C6) | — |
| ~~N9~~ | ~~可选交互件~~ ✅ 10-01 已上生产(孟子 / 传习录人物索引、传灯图、唐诗矩阵) | — |
| ~~N10~~ | ~~扩展区字根治~~ ✅ 10-01 方案 ① 已上生产(方案 ② 字体子集未做) | — |
| N13 | **典籍目录页美化**:**批 1–4 全部上生产 web 1.35.17**(2026-10-08)——全站 80 本目录页:插图 80(Codex 两候选人挑,`scripts/.cache/book-art/` 留全部候选,`book-art.json` 记 pick)· 读法 80 · 分段 12(道经德经 · 论语上下论 · 孟子七篇 · 诗经四段 · 颜氏七卷 · 六韬六韬 · 三略 · 难经六类 · 菜根谭前后集 · 墨子五段 · 古文观止十二卷 · 补编八学段)· 透镜 15(宋词按词牌);战国策不分段、传习录无透镜、中医观数谋略兵无透镜。iOS 1.35.16 b59 / 1.35.17 b60 走 TestFlight 自测。**剩批 5**:组首页展开版(`BookOutline`,墨 / 心 / 纵横 / 古文 / 唐诗等)复用插图 + 透镜 + 分段 · 版本流变推广(论语 / 庄子 / 诗经 / 孙子,引文只取导读)· og 分享图合成插图 · 透镜限 8 词 · 80 句读法 owner 过目 | 等 owner 开口起批 5 |
| N12 | **读经站首页改版**:儒、道已上线(web 1.35.21);其余五组 11-16 做完,在预览,等 owner 开口上线 | 五组等上线 |
| ~~N11~~ | ✅ 10-07 三处私用区占位字已定字:左传「是以虽随**无**咎」(同书「棠无咎」同码位 +《左传正义》《御览》)、参同契「**昺**如水宗海」(四库三本 +《喻林》《图书集成》)、难经「掌中热而**啘**」(《图书集成》引滑寿本义四处 +《悬解》);修在 `wikisource.mjs` 的 `PUA_FIX`(重抓也对),两处译文补「昺然分明」「而干呕」,筮例底本说明改口(第一处「随元亨利贞咎」仍属真脱字) | — |

### D · 长期(不排期)
- D1 质量债人眼通校:83 部典籍 + 153 本观书 + 2371 章白话 + 交互化策展数据全由代理产出,机器闸抓不到事实错误;与「自己当读者用」合并,读到哪儿改到哪儿。两天的人读抽查(观数 17 篇 89 处、交互化四类 87 处)证明每次都能揪出讲偏与归属错。
- D2 沉淀期规矩不变:不加模块、不加内容(O 类除外),边际价值在使用与打磨。

### 本轮已清(留档,细节见 CLAUDE.md)
- 09-30:A1 PWA 自动重载 · A2 观数白话人读抽查 17 篇 89 处 · A3 观数措辞 · A4 红线白名单 · A5 暗色平板走查 · A6 文档收口 · A7 论语雍也泄漏注解段 · A9 发生产 ×2 · B5 交互化 I4–I13(`docs/design-v24.md`;9 个校验闸挂 check-data 7f;顺手修 `/debates/map` 点边、拆屏 `?p=1`)· B2/B3 记漏纠正
- 10-01:M1 段号闸 · M2 PWA 离线 content 缓存 · M3 玉照尾巴 16 处 · M4 策展数据人读通校 87 处 · M5/M6 核为已有 · M7 CLAUDE.md 瘦身(归档 `docs/status-archive.md`)· M8 韵书页 `/rhyme` · M9 check-links 扩 JSX · PWA 再补两处(FRESH_MS 15s、入口模块自愈)· og 站级页标题去重 · N1 check-links 三处盲区 · N2 字体回退(部分)· N3 文档 warn · N4 段号自查项 · 全部已上生产

## 0.1 🆕 观数(命理学)+ 全站交互化 · **全量 TODO**(2026-09-19 owner 定:列全 → 我一路做成成品 → 他统一 review)

> 全案与设计思路见 [mingli-and-interactive-plan.md](./mingli-and-interactive-plan.md)(v3)。
> **工作方式(owner 明说)**:不逐步验收。下面的检查点都是**我自己的内部把关**,不是停下来等确认。
> 给 owner review 用 **Cloudflare 预览部署**(独立 URL,不动生产、不动 App);上生产 / 发 iOS 仍等他开口。

### 已定的
组名**「观数」**(URL `/mingli`)· 方向 = 命理学**知识本体** + 让人易学的**交互/富文本** · App 随 Web 直接带上 ·
《穷通宝鉴》底本用殆知阁电子本(owner 准,前提:无版权风险)· 铁律「**研习不断命**」(原典断语照译、注疏白话不背书、真伪如实)。

### 版权(owner 要求确保无风险)—— 2026-09-19 已核
- **文本本身零风险**:拟收各书作者全部卒于清代或更早。
- **已扫描三份殆知阁底本**(穷通宝鉴 / 子平真诠 / 滴天髓阐微):无「徐乐吾 / 民国 / 时人命造(伍廷芳、段祺瑞…)」等现代评注痕迹。
  《子平真诠》那份标题虽带「评注」,通篇约 2.9 万字、应是沈孝瞻原文,未带徐乐吾 1936 年的评注(徐 1948 年卒,其评注在美国可能到 2031 年后才公版 —— **一律不收**)。
- **明确不收**:《千里命稿》(韦千里 1988 卒,版权期内)·《命理探原》等民国著作 · 任何 20 世纪评注/按语。
- **剩余的理论风险**只有一类:现代点校者的**标点**(大陆有过支持点校本受保护的判例)。这与站内现有 70 余部取自维基文库的文本**是同一类、同一量级**,不因观数而新增。
- [x] **C1** 把上面那次扫描固化成 `check-data` 的一道闸:观数组所有底本扫「现代评注痕迹」词表,命中即报错(防以后加书时混进来) —— ✅ 已做:词表闸 + 真诠专项指纹闸(见下 C2 的更正)
- [x] **C2** 「底本与凡例」如实写明:哪几部取自殆知阁电子本、原无版本说明、经与 ctext 影印本抽校(抽校记录留档) —— ✅ 已做,但结论与原计划不同:ctext 禁自动抓取,**未能对校影印本**;改以独立白文本逐段对校——穷通干净,**真诠查出夹有徐乐吾评注本一系的整篇又十二段,已剔除**(49 篇→48 篇)。详见 `scripts/sources/mingli/SOURCES.md`;首页「底本与凡例」已如实写明

---

### F · 底座(纯代码 · 做一次全站复用)
- [x] **F1** `src/features/shared/ganzhi/`:干支 / 五行生克乘侮 / 五虎遁 / 五鼠遁 / 十神 / 藏干 / 纳音 / 六合三合六冲三刑 / 十二长生 —— 纯函数 + 规则表(**每条带典籍出处**)+ 单测
- [x] **F2** oracle 交叉验证:随机上千个日期,自算四柱与 `lunar-javascript` `EightChar` 逐柱全等(历法层用库,规则层自写)
- [x] **F3** 富文本 **`widget` 块**:`BaihuaArticle` 渲染分支 + 件注册表(kind → 懒加载)+ `check-data` 参数校验 + `gen-baihua-wf` / `assemble-baihua` schema 放行 + `design-v22.md` 补规格
- [x] **F4** 通用件库(按「知识的形状」七类,全案 §3.3): —— ✅ 九件:sizhu/wuxing/jiazi/shishen/dizhi/qizhu/jieqi/matrix/geju(tree→geju 专件;stepper/lens 做成了页面级组件而非通用件)
      `wuxing` 五行联动图 · `sizhu` 四柱图 · `matrix` 可点矩阵 · `tree` 判定流程图 · `stepper` 案例步进走读 ·
      `timeline` 时间轴 · `graph` 关系图(从诸子拓扑图抽成通用件)· `lens` 视角切换 · 闪卡(扩 `QuizCard`)
- [x] **F5** 管线:`fetch-corpus` 加**本地文本源**分支(现只认维基文库)· **命例识别**(正文里的四柱串 → 自动挂 `sizhu` 件)
- 内部检查点:单测全绿 · 明/暗/移动端走查 · **旧 2031 篇白话零回归**

### ▶ 观数 · 续跑手册(2026-09-25 晚归档;**任何会话、任何模型从这里接手,不必读历史**)

> owner 原话(09-25 18:00):「观数开工吧。能外包给 Opus 和 Sonnet 的,在保证质量的情况下,你是可以外包的。确保我的周额度给我留 20%」;
> 当晚收工:「把 to-do 整理好、归档好,我准备先做一点别的,确保切换模型随时都能捞得回来」。
> **他没再开口前,不起任何代理 / workflow。** 他一说「继续观数」,就从下面第 0 步开始。
> 剩余合计约周额度 **45–50 点**(卷九 5–8 · 源头书白话 12–17 · 精选白话 14–20 · 编排与收口 4–6),周额度每周一 09:00(SGT)重置,一周装得下。

#### 0 · 接手先跑(以磁盘为准,不信文档里的数字)
```bash
cd /Users/gavin/work/hexagram && git status -sb && node scripts/mingli-status.mjs
```
它打印:逐书 章/段/译/断句/白话/导读 · 三命通会逐卷译注(译 < 段 即未做)· 精选白话甲乙档已做/未做(**直接给出 `--chapters=` 串**)· 源头书 pieces 定没定 · 滴天髓遗留 callout 数。
然后读额度:`ToolSearch select:mcp__ccd_session_mgmt__get_usage` → 调用 → 看 `Weekly · all models` 与 `5-hour limit` 的 percentUsed。

#### 规矩(owner 定,不商量)
- **额度**:每起一批前读;周 all-models **≥77% 不起新批,80% 硬线**(给他留 20%);5 小时窗口 ≥85% 不起。校准:120–190 万 subagent token ≈ 周 1 点。
- **串行**:一次只跑一个 workflow(两大 workflow 齐发必撞限流,实测丢 45% 单元);单批 ≤10 章 / 单元。译与起草用 opus、校对用 sonnet(`--models=opus,sonnet` / `--verify-model=sonnet`)。
- **铁律「研习不断命」**:原典断语照译、不删不讳、不加强不软化;我方文字(注疏/延伸/白话/导读)只讲「书里怎么说、为什么这么说」,不背书、不教套用、不下预测性断语;诸家分歧标出不拍板;真伪与底本如实(托名、辑本、讹字)。
- **数据**:原文不手改——改 `scripts/corpus/mingli.config.mjs` 的 typoFixes 后 `node scripts/fetch-corpus.mjs mingli` 重生;译文真源 `scripts/authored/mingli-translations.json`、断句真源 `scripts/authored/mingli-punct.json`;每批 `npm run check-data` 过才 commit;commit 用显式路径;push 卡住照 CLAUDE.md 踩坑节清 SSH mux 重推。
- **只 commit + push**:不部署生产、不发 iOS、**预览部署也等他开口**。
- 别用阻塞式 TaskOutput 等 workflow(完成时把几十万字倒进上下文);等完成通知,进度读 journal.jsonl 行数。

#### 每批通用工序(译注延与白话一样)
1. 生成脚本(各步命令见下)→ 打印 `scripts/.xxx-wf.js`(gitignore 临时文件,丢了就重生)。
2. `Workflow({scriptPath:'scripts/.xxx-wf.js'})` 起,记下 taskId / runId。**会话里没有 Workflow 工具时**照记忆 `baihua-no-workflow-tool-fallback`:从脚本 `DRAFT` / `VERIFY_HEAD` 取提示语,用 Agent 工具派(opus 起草、sonnet 校对),各代理写**独立分片文件**,主会话逐片校验后合并成一份 result。
3. 完成通知到 → 结果在 `/private/tmp/claude-501/-Users-gavin-work-hexagram/<会话id>/tasks/<taskId>.output`(与该会话 scratchpad 同级的 `tasks/`),`cp` 到 scratchpad 改名 `<批名>.result.json`。journal 在 `~/.claude/projects/-Users-gavin-work-hexagram/<会话id>/subagents/workflows/<runId>/journal.jsonl`。
4. **译注延**:`node scripts/scan-units.mjs <result>`(`problems` 必须为空;null / 译文过短单元 → 去该代理 scratch 文件救,或 `gen-zhuzi-wf … --units=章:起始段` 补跑)→ `node scripts/assemble-newtexts.mjs <result> --merge` → `node scripts/fetch-corpus.mjs mingli` → `npm run check-data`(报「对位…短标题配长译」先看是不是四库版式切碎,修法 CLAUDE.md 踩坑节 joinParas)。
   **白话**:`node scripts/assemble-baihua.mjs <result>`(坏引文块剔除、0 有效引文整章丢弃)→ `npm run check-data` → 缺章直接重跑 gen(自动只补缺)。
5. commit 显式路径 + push。
6. 波动:个别单元失败 → 重跑 gen 或 `Workflow({scriptPath, resumeFromRunId})`(已成单元有缓存);整批空转 → 直接重跑;服务端「temporarily limiting · not your usage limit」→ 拆更小批;会话额度打满 → 等重置后 resumeFromRunId 续,不丢活。

#### 剩余工作(按此顺序)

**1. ✅ 09-29 已做完(9.9M token,62 代理 0 错,译 1352 · 注 2674 · 延 60 · 断句 1352;全书 6250/6250,status done)——三命通会卷九译注延**(篇 329–388)
```bash
node scripts/gen-zhuzi-wf.mjs sanming --models=opus,sonnet --bundle=3200 --chapters=$(seq -s, 329 388)
```
→ `scripts/.sanming-translate-wf.js` → Workflow → 工序 3–5。commit 路径:
`scripts/authored/mingli-punct.json scripts/authored/mingli-translations.json src/data/mingli/classics/sanming.json src/data/mingli/yanyi.json src/data/mingli/zhushi-anchored/sanming.json`(message 仿卷八 commit 789d7c1)。
卷八九是断语 + 命例横表(列序已乱,代理照录并标「原表错行」,见 SOURCES.md);万氏身后人事(「明帝天启」等)注为后人增补。
**成后收尾**:`src/data/mingli/texts.json` sanming `status: "partial" → "done"`;`node scripts/gen-book-sizes.mjs`;`src/data/mingli/daodu/sanming.json` 里若有「按卷推进 / 尚未译完 / 部分卷」类措辞改掉(grep 推进、未译、部分);`npm run check-data`;更新本手册 + `docs/mingli-review.md` §五 + CLAUDE.md 观数行(「十一卷 4898/6250,只余卷九」→「全书 6250 段译注延全成」)。

**2. ✅ 09-29 已做完(commit 92aabba;62.25 那 24 字复核为见证本脱文未删,见 SOURCES.md)——滴天髓收尾,owner 2026-09-25 已定六项(「1A 2删留 3删 4留 5采 6改」)**
材料都在 `scripts/sources/mingli/ditiansui-collation/`:`ditiansui-collation.tsv`(全表,列:章/章题/段/上下文/本站/劝学/古诗文/类型/内证/来源/判定/依据/建议 typoFix)· `witness-excerpts.json`(待改各章两见证本整章段落)· `tools/`(对校与重锚脚本,`reanchor-punct.mjs` = 原文改后按 LCS 把断句层重铺到新底本(白文书用;注疏 term 按表替换即可))。
改字一律走 `scripts/corpus/mingli.config.mjs` 的 `DITIANSUI_TYPOS`(`{from,to,expect,reason}`,按序生效、`expect` 按已改过的文本计数,from 用书内唯一的上下文锚),然后 `node scripts/fetch-corpus.mjs mingli` 重生原文。**顺序:2a → 2b → 2c → 2e 一起入表、一次重生**,再做连锁同步(2f),最后 2d、2g、6。
- **2a(1A)长段脱文按见证本补入**:35.2 夫妻 / 36.2、36.4 子女 / 37.2 父母 共 10 处「脱文(长)」「异文(长)」(TSV 判定 C、类型含「长」),两本一致。每处一条:`from` = 本站现有的脱文前后锚文(8–12 字、书内唯一),`to` = 锚文 + 补文(照 witness-excerpts 该段抄,标点随本站体例);37.2 一段里 秎→伤 / 景→主 / 劫→伤 / 衍「年印月劫」与脱文交错,**整段一条**(from = 本站整段讹文,to = 见证本整段)。补完这 4 段的译文缺了补文那部分 → 一个 opus 代理按 `scripts/check-unit.mjs` 重译这几段(`gen-zhuzi-wf ditiansui --units=35:0,36:0,37:0 --models=opus,sonnet`,或直接 Agent 派),装配 `--merge`。
- **2b(2 删)重出衍文删**:20.1 原注段内「必得引用无合之神及刑冲所间之物…明见暗会岁运相逢，乃为通关也。」重出两遍,**删讹写的第一遍**(「授引」、少逗号的那句,from = 该句原样,to = 空,expect 1);62.25 涉上文衍出的 24 字「头遇甲丙，则凶。如午运子年谓这岁冲运，日主喜午要午之」删(**此条要排在 2e 的 62.25 这→之 诸条之前**,否则 from 对不上)。53.12 错简**留**(只有古诗文本移位,证据单薄,白话已标)。
- **2c(3 删)4.7–4.8「(新增)」命例删**:ch4 第 7 段(四柱 辛酉 辛丑 己酉 丙寅,已并成 pillars 段)与第 8 段(「此造与上造异曲同工之妙…（新增）」)整段剔除。管线现有 `dropParaRe` 跑在 `mergeGanzhiRuns` 之前(fetch-corpus.mjs 708 行 vs 752 行),剔不到已合并的四柱段——**仿 joinParas 加一个合并后生效的 `dropParas:[{ch:4, match:'（新增）'},{ch:4, pillars:'辛酉 辛丑 己酉 丙寅'}]`**(十几行,只剔匹配段、他书无感)。剔后 ch4 14→12 段,**下标连锁**:`scripts/authored/mingli-translations.json` ditiansui 第 4 章数组删下标 7、8;`src/data/mingli/zhushi-anchored/ditiansui.json` 第 4 章段键 ≥9 各减 2;`src/data/mingli/cases/ditiansui.json` 走读例 `4-9` 的 para 9→7、commentPara 10→8(id 可留);白话第 4 章没引这两段,不动;`concepts.json` 落点按 kw 回查,跑 check-data 看有无报。SOURCES.md 记一笔「后人增补命例,据 owner 决定删,理由:非任氏文字且对在世者作预言」。
- **2d(4 留)46.0 后人补纲领留**:原文自注已在;只在该章注疏/白话补一句「辑要本此处纲领作『从得真者只论从，从神又有吉和凶』」——不改原文。
- **2e(5 采)9 处最没把握的校改采**:TSV 里 章.段 = 9.43 / 11.0 / 17.16 / 18.2 / 29.2 / 37.0 / 39.18 / 58.16 / 62.25 的 A、B 档各条(共 22 条;29.2「竟四时之序」是 C 档不动),按「建议 typoFix」列写入 `DITIANSUI_TYPOS`(带 expect;9.43 阳乘阴位→阴乘阴位、11.0 补「兮」、17.16 己未→乙未、18.2 却→去/地→无/量→旺/遇→无、29.2 这→之、37.0 降→隆、39.18 删「贫」、58.16 当火土→全金木、62.25 进→者/运→年/关→头/这→之×3/补「干」/九→必/补「余」)。
- **2f 连锁同步(每次重生原文后必做)**:`node scripts/fetch-corpus.mjs mingli` → `npm run check-data` 会列出白话坏引文与注疏坏锚 → 白话 `quote.original` 按表替换(小脚本按 from→to 扫 `src/data/mingli/baihua/ditiansui.json`),注疏 term 同样按表替换,找不到的删并记录(reanchor-punct.mjs 只管断句层),给讹字作的「当为某之讹」注随字改而删 → 再 check-data 到 0 坏 → `npm run content:build`。
- **2g ✅ 09-29 已做完(两轮 opus 代理:60 处 callout 措辞 + 62 处正文照抄旧讹字,commit b17876a / 88c08a5)白话「底本存疑」callout 清理**(改字全部落定后再做,免得做两遍):脚本遍历各章 callout / p 块,凡提到「底本作 X / 字形如此 / 照录不改 / 疑为 Y 之讹」且 X 已在表里 → 改「底本原作 X,已据见证本校正为 Y(见 SOURCES.md 校勘记)」,整块只说这一个字的就删;C 档留讹的保留原措辞。`mingli-status.mjs` 的粗数含误报,以逐条判为准。人读抽 5 章。
- **6 ✅ 09-29 已做完(commit 92aabba)(改)渊海白话口径统一**:`src/data/mingli/baihua/yuanhai.json` 里「明代杨淙校正、唐锦池刊行」一类(grep 唐锦池、校正)改成导读口径「明竹亭杨淙增校、书坊重刊」(题署里有杨淙,可点名;唐锦池刊行未核过原刊本,不写)。这是我方文字,直接改;改完 check-data + content:build。
- commit 路径:`scripts/corpus/mingli.config.mjs scripts/fetch-corpus.mjs scripts/authored/mingli-translations.json src/data/mingli/classics/ditiansui.json src/data/mingli/baihua/ditiansui.json src/data/mingli/baihua/yuanhai.json src/data/mingli/zhushi-anchored/ditiansui.json src/data/mingli/cases/ditiansui.json scripts/sources/mingli/SOURCES.md docs/mingli-review.md`。

**3. ✅ 09-29/30 全成(五行大义 41 · 珞琭子 6 · 玉照 9 · 李虚中 13;四批+三个 workflow,≈23M token)四部源头书白话**(普通档,不在 THICK_BOOKS)
- 3a **五行大义 41 章**(段目章 2/6/12/17/28/43/46 只有一行「第 X 论就此分为 N 段」,不写):
  ```bash
  node scripts/gen-baihua-wf.mjs mingli wuxingdayi 1 12 --skip=2,6,12,17,28,43,46 --verify-model=sonnet   # 分 1–12 / 13–24 / 25–36 / 37–48 四批,每批 ≤10 章
  ```
  第 1 章(自序)自动 featured。红线:讲隋人萧吉的五行学说史,**明说它不是命书**、不把它讲成命理入门(它与命理是源头关系)。commit `src/data/mingli/baihua/wuxingdayi.json`。
- 3b ✅ 09-29 切点已定并落库(commit 6d09840:李虚中 13 / 珞琭子 6 / 玉照 9 篇)。**三部走 pieces(先定切点,再生成)**。切点怎么定——先把段首打出来读:
  ```bash
  node -e 'const b=require("./src/data/mingli/classics/lixuzhong.json");for(const c of b.chapters){console.log("== 第"+c.no+"章 "+(c.title||"")+" "+c.paragraphs.length+"段");c.paragraphs.forEach((p,i)=>console.log(i,p.original.slice(0,28)))}' > /tmp/heads.txt
  ```
  按义段定边界,写进 `src/data/mingli/texts.json` 该书条目:`"pieces":[{"key":"1-1","ch":1,"from":0,"to":40,"title":"六十甲子逐条(上)"},…]`(**from 含、to 不含、下标 0 起、可不连续;key = 章号-序,序从 1 起连续**;样例见 `src/data/xin/texts.json` 传习录)。建议篇目:
  - 李虚中命书 ≈10 篇:卷上「六十甲子逐条」按干支段落切 2 篇 + 「旧书摘录」(自「本家贵人命者」起)1 篇;卷中按赋注义段 4 篇;卷下赋注 3 篇 +「干支配对表」1 篇(讲体例即可)。
  - 珞琭子 ≈5 篇(卷上 64 段 / 卷下 90 段,赋注相间):元一气 / 干禄支命 / 岁运出入 / 神煞 / 收尾。全书第一篇自动 featured。
  - 玉照定真经 ≈5 篇(517 段单章):开篇「卦逢生气」至尊卑五位 / 六亲 / 疾病刑伤 / 干支天将 / 《正道歌》。**红线最严**(断语密、涉寿夭疾病):只讲体例、词汇、来路,不给任何可套用指引。
  写完 `npm run check-data`(pieces 区间合法性);阅读器自动出篇头(`renderPieceHead`)与药丸入口。
- 3c 生成:`node scripts/gen-baihua-wf.mjs mingli luoluzi --verify-model=sonnet`(pieces → 一篇一单元;`--chapters=1-2,1-3` 可点篇、`--chapters=2` 取整章的篇)→ Workflow → `assemble-baihua` → check-data → commit `src/data/mingli/texts.json src/data/mingli/baihua/<slug>.json`。
  **基建已就绪(09-25 加,端到端测过)**:gen 有 pieces 分支(原文按章内绝对下标内联)、`assemble-baihua` / `check-baihua-draft` 认「章-序」键(`scripts/lib/sub-chapter.mjs`,引文池收窄到那一篇)、check-data 早已认。
- 每书完成后 `npm run content:build`,浏览器看 `/mingli/<slug>/baihua/1-1` 与章内入口。

**4. ✅ 09-30 全成(8 批 workflow,甲 43 · 乙 32;≈32M token;6 条红线软警告人读均为原典「克妻」照录误报)三命通会精选白话 甲档 43 → 乙档 32**(≈26M ≈ 14–20 点;选目见下表,`mingli-status.mjs` 直接打印未做的 `--chapters=` 串)
```bash
node scripts/gen-baihua-wf.mjs mingli sanming --chapters=1,9,11,13,18,25,28,33,34,36 --verify-model=sonnet   # 每批 ≤10 章,按 status 打印的未做列表切
```
→ Workflow → `assemble-baihua` → check-data → commit `src/data/mingli/baihua/sanming.json`。
提示:第 1 章「原造化之始」全书首章自动 featured(其余不给 hero);261 论女命(1.7 万字)、391 玉井奥诀(1.9 万字)gen 按字数自动走「分段摘录」;卷六格局章点明万氏自己存疑处(「试思之」「年月日时多不足凭」);395 消息赋与站内《珞琭子》同赋,写「同一篇赋万氏怎么解」,引文各引各的(check-data 只认本章原文)。卷四、十至十二译注延已落库,乙档可直接写。

**5. Z 收口**(主会话;09-30 已做 Z1 build/test/check-links/check-data + 浏览器走查白话整页与分篇入口、Z2 抽查玉照 9 篇与三命通会红线警告、Z3 文档;Z4 已上生产 hexa.gavin.pub,09-30 两次发版)
- Z1 `npm run check-data && npm run check-links && npm test && npm run build`;明/暗/手机各走 `/mingli` 学堂 / 矩阵 / 走读 / 排盘 / 白话整页;iOS 模拟器(`npm run cap:ios`)走一遍。
- Z2 人读抽查:每本书抽 1 篇白话 + 各交互件对规则表(机器一条事实错误都抓不到)。
- Z3 文档:CLAUDE.md 观数行、本手册、`docs/mingli-review.md` §五、design-v23 验收清单逐条。
- Z4 review 包:**owner 开口后**才 `npm run build && npx wrangler pages deploy dist --project-name=hexa-gavin-pub --branch=preview-mingli`(非生产分支 = 预览 URL,以 wrangler 输出为准;发完核对线上 `assets/index-*.js` 哈希),把 URL + 一页 review 清单给他。上生产 / 发 iOS 另等开口。

**三命通会白话精选选目**(我定,共 75 章 / 414;卷八九查表页与卷六一百多个短格不铺;改选目须同改 `scripts/mingli-status.mjs` 的 `SANMING_JIA` / `SANMING_YI`):
- **甲档 · 先做(43 章,学命理绕不开的那些)**
  - 卷一(3):1 原造化之始 · 9 论纳音取象 · 11 论五行
  - 卷二(8):13 论天干阴阳生死 · 18 论人元司事 · 25 论年月日时 · 28 论大运 · 33 论十干合 · 34 论十干化气 · 36 论支元三合 · 40 论三刑
  - 卷三(4):42 论十干禄 · 46 论天乙贵人 · 54 论羊刃 · 63 总论诸神煞
  - 卷五(12):92 论古人立印食官财名义 · 93 论正官 · 94 论偏官 · 95 官煞去留 · 96 论正财 · 97 论偏财 · 99 论印绶 · 100 论倒食 · 101 论杂气 · 103 论伤官 · 104 论阳刃 · 105 论建禄
  - 卷六(5):106 井栏斜义(万氏「试思之」)· 121 日禄归时 · 184 合化成局 · 191 从象 · 255 十干十二年生大贵人例(「年月日时多不足凭」)
  - 卷七(7):256 子平说辩 · 257 论性情相貌 · 258 论疾病 · 260 论寿夭 · 261 论女命(1.7 万字,分段摘录)· 262 论小儿 · 263 论六亲
  - 卷十一(4):395 消息赋 · 397 明通赋 · 398 喜忌篇 · 399 继善篇
- **乙档 · 后做(32 章)**
  - 卷一(2):2 论五行生成 · 8 纳音之法同类娶妻隔八生子
  - 卷二(6):15 十干分配天文 · 16 十二支分配地理 · 19 论四时节气 · 26 论胎元 · 35 论支元六合 · 41 论冲击
  - 卷三(3):44 论驿马 · 48 论天月德 · 53 论劫煞亡神
  - 卷四(7):69 论十干坐支兼得月时及行运吉凶 · 70 论十二月支得日干吉凶 · 77 论甲乙 · 78 论丙丁 · 79 论戊己 · 80 论庚辛 · 81 论壬癸
  - 卷六(6):107 壬骑龙背 · 108 子遥巳禄 · 119 六阴朝阳 · 122 拱禄拱贵 · 132 魁罡 · 168 一气生成
  - 卷七(1):259 论贫贱凶恶
  - 卷十(2):389 看命口诀 · 391 玉井奥诀(1.9 万字,分段摘录)
  - 卷十一(1):392 气象篇
  - 卷十二(4):400 元理赋 · 402 金声玉振赋 · 408 人鉴论 · 414 四言独步(「年干为主 / 日干为主」异文)

#### 已做完的(09-19 → 09-25,全部已 push,没有发布)
底座 F 全部 · 学堂六篇 · 九个交互件 · 五种「书的形状」页 · 三派镜头 · 概念索引 · 排盘台 · 四部核心书四层全成(白话 196/196)+ 书级导读 ×4 + 家级导读 ·
四部源头书 原文 + 译注延 + 书级导读 · 三命通会 原文 + 日时查表 + 书级导读 + **译注延十一卷 4898/6250 段** · 滴天髓第二见证本对校(379 条讹字入 typoFixes)·
全站人物志 `/renwu`(61 人)与时间轴 `/timeline` · `portalHidden` 已放开(owner 要在「最近新收」里看到命理;要再藏加回 registry 一行)。
生产工具:`gen-zhuzi-wf --bundle=3200` 合包 · `gen-baihua-wf --chapters= / --skip= / pieces` · `scan-units.mjs` · `check-unit.mjs` / `check-baihua-draft.mjs` / `check-daodu-draft.mjs` 三把自查尺 · `fetch-corpus` 的 `joinParas` · `mingli-status.mjs`。
派工共用规格留档:`docs/mingli-daodu-brief.md`(书级导读)· `docs/renwu-production-brief.md`(人物小传)。

### S · 观数组
- [x] **S0** `docs/design-v23.md`(规格 + 规则表 + 验收清单)· CLAUDE.md 加组铁律与「如何加一个 widget」
- [x] **S1** 组骨架:7 处注册点(`registry` / `index.css` / `corpus.js` / `booksIndex` / `check-links` / `build-content-assets` / `App.jsx`)· 首页 = **学习路径图**(非书架)· `/mingli/learn/*` 路由排在 `/<组>/<slug>` 之前
- [x] **S2 学堂六篇**(每篇 = 富文本正文 + 交互件 + 小测):① 六十甲子盘 ② **节气年轮**(年从立春换、月从节气换)③ 五行生克 ④ 起柱演示(五虎遁)⑤ **十神盘**(换日主全盘重标)⑥ 十二支盘(藏干 + 合冲刑连线)
- [x] **S3《穷通宝鉴》**(~3.3 万字 · 11 章)—— 原文 ✅(命例横表已结构化,183 例出图)· 调候矩阵 ✅ 120 格 · 译注延 ✅ · 白话 ✅ 11 · 导读 ✅
      **10×12 调候矩阵导航**(约 120 格,每格的用神**逐格挂原文子串、check-data 校验**,不凭记忆填)
- [x] **S4《渊海子平》**(~5.8 万字)—— 原文 ✅ · 歌诀断行 ✅ · 歌诀卡 ✅ · 译注延 ✅ · 白话 ✅ 74 · 导读 ✅
- [x] **S5《子平真诠》**(~2.9 万字 · 48 篇)—— 原文 ✅(已净化,48 篇)· 格局判定流程 ✅ · 译注延 ✅ · 白话 ✅ 48 · 导读 ✅
- [x] **S6《滴天髓阐微》**(~14 万字 · 63 章)—— 原文 ✅(第二见证本对校 379 条讹字已改)· 三层折叠 ✅ · 命例图 ✅ 513 处 · 命例走读 ✅ 17 例 · 译注延 ✅ · 白话 ✅ 63(遗留 callout 措辞清理见手册第 2 步)· 导读 ✅
- [x] **S7 贯通件**:三派镜头对读 ✅ · 概念索引 ✅ 24 概念 68 落点 · 家级导读 ✅
- [x] **S8《三命通会》**(~46 万字 · 12 卷)—— 原文 ✅ · 日时查表 ✅ · 导读 ✅ · 译注延十二卷 ✅(6250/6250,09-29)· 白话精选 75 章 ✅(09-30)
- [x] **S9 源头诸书**:《五行大义》《李虚中命书》《珞琭子三命消息赋》《玉照定真经》—— 原文 ✅ · 译注延 ✅ · 书级导读 ✅ · 白话 ✅(69 篇,09-30;后三部走 pieces)
- [x] **S10 排盘台**(练手工具,放学堂之后):输入生辰 → 四柱 / 藏干 / 十神 / 五行分布 / 大运排列,**止于结构、不出断语**;早晚子时 / 真太阳时给开关不替用户拍板
- [x] **S11 收尾**:门户卡片 ✅ · 搜索 / og / sitemap ✅ · 「底本与凡例」✅(09-29 补对校与剔除说明)· `gen-book-sizes` ✅ · App 送审备注(等 B1 发 iOS 时写)
- 备选(本轮不做,先记着):《神峰通考》《五行精纪》《三命指迷赋》《星命总括》· 紫微斗数(《紫微斗数全书》维基文库有)· 西方占星 / 塔罗

### X · 其他典籍与流派的交互化改造
- [x] **X1 全站 · 典籍时间轴** —— ✅ 09-25 `/timeline`(书 + 人物)+ 人物志 `/renwu`
- [x] **X2 中医(I1 本草 6×3 矩阵 / I2 素问五行藏象图 / I3 伤寒六经目录)** —— owner 10-01 深夜定做,当晚上线(design-v24 §13)
- [x] **X3 儒 / 心学** —— I5 《论语》**孔门弟子出场索引**(脚本派生)· I8 **学脉图**(扩 `zhuzi-topology.json` 数据:孔→曾/子思→孟、荀、周→二程→朱/陆→王,每边一手材料回查) —— ✅ 09-30 全成,已接路由/闸/og/check-links,浏览器验过
- [x] **X4 法** —— I4 《韩非子·储说》**「经—说」联动**(六篇原文结构已确认成对编号:经条「一。…六。右经」、说段「一。二。…」;正则派生对应表,check-data 核条数相等) —— ✅ 09-30 全成,已接路由/闸/og/check-links,浏览器验过
- [x] **X5 道藏** —— I6 《参同契》**月相纳甲盘**(新件 `moon`,原文回查第四/十八章,卦名走「桥」到易经)· I9 《庄子》**寓言索引**(代理策展 + kw 回查) —— ✅ 09-30 全成,已接路由/闸/og/check-links,浏览器验过
- [x] **X6 诗词曲** —— I10 **格律层**(先定平水韵字表底本——找不到可靠公版就只做韵脚不做平仄;词谱不做)· I11 《诗经》**十五国风示意图**(手定 15 点,标「示意非考古地图」) —— ✅ 09-30 全成,已接路由/闸/og/check-links,浏览器验过
- [x] **X7 佛** —— I7 **名相索引** `/fo/concepts`(照 `mingli/concepts.json` 结构,kw 回查)+ **十二因缘环**(新件 `ring`)。守研习不宣化 —— ✅ 09-30 全成,已接路由/闸/og/check-links,浏览器验过
- [x] **X8 纵横** —— I12 《战国策》**七国示意图 + 合纵连横时间轴**(18 篇逐篇定年代与所涉国,放最后) —— ✅ 09-30 全成,已接路由/闸/og/check-links,浏览器验过
- [x] **X9 易经** —— I13 ✅ 09-30 `najia.js` 的地支五行表与生克表改由 `shared/ganzhi` 派生(手写表逐一核对一致,导出零变化;najia 15 例 / 引擎 120 例全过)。纳甲专属的内外干与六位地支序列是京房配法非通用干支事实,保留在 najia
- **做法**:规格先落 `docs/design-v24.md`(路由 / 数据形状 / widget props / check-data 闸 / 红线),再按件派 opus 代理各写各的文件(新件、新页、新数据、新校验闸),
  **共享文件(App.jsx 路由 / schema.js·WidgetBlock 登记 / check-data 接线 / index.css / check-links / og 索引)由主会话统一接**,免并发改同一文件互踩;每件浏览器走查 + 主会话人读策展数据后才 commit。
- **不做**(写明免得以后再议):兵家战例地图(数据全缺、成本过高)· 墨 / 谋略(纯论述、结构弱,硬做是花架子)

### Z · 收口与交付
- [x] **Z1** 全站回归(09-30):check-data / check-links / 506 测试 / build 全绿;明暗 / 桌面 / 手机浏览器走查;iOS 模拟器待 B1 发版时走
- [~] **Z2** **人读抽查**:交互件已按规则表验;白话 331 篇只抽了玉照 9 篇与三命通会红线警告章 → 见「当前待办」A2
- [x] **Z3** 文档:CLAUDE.md 状态节 ✅ · 本 todo ✅ · review 清单 ✅(design-v23 验收清单逐条核对并入 A6)
- [x] **Z4** review 包 ✅:`docs/mingli-review.md` + 生产直接上(owner 09-30「直接部署到线上统一 review」)
- [~] **Z5** owner review:门户/首页四轮意见已改并上生产(09-30);iOS 待 B1

### 我打算的做法与量级(不需确认,有异议再说)
- **顺序**:F → S0–S3(先拿穷通宝鉴把整条链路跑通)→ S4–S7 → X1–X5(成本低的先)→ X6–X8 → S8–S10 → S11 → Z。
  所有内容 workflow **串行**(两大 workflow 齐发必撞限流,踩过)。
- **量级(粗估,±30%)**:译注延按站内实测 ~50–55 token/原文字 —— 核心四书 ~14M · 三命通会 ~24M · 源头诸书 ~8M;
  白话约 130 章另计 ~15M。**合计 60M token 上下**,约等于此前全站内容生产的一半。代码部分不以 token 计,瓶颈在设计。
- **成品的边界**:F + S 全部 + X 全部。备选书目不进本轮。

## 0.15 ⏳ 1.34.0 **已提交审核**(2026-08-21)

build 52 · `WAITING_FOR_REVIEW` · 发布方式 **MANUAL**(过审后仍要自己点发布)。
内容:移动端目录提到第一屏 + 关掉四个「每日/今日」+ 内容按章分片与 eager glob 修复。

**安卓同步验过**(owner 要求「iOS 的所有变更安卓都落地」)——结论是**安卓不缺任何东西**:
· 左缘右滑返回:安卓走系统返回手势 → `backButton` → `navigate(-1)`,模拟器实测通过
  (诗经书页 → 左缘右滑 → 回儒典书架,滚动位置还在)。iOS 那个 `MainViewController.swift`
  是补 iOS 的短板,不是安卓缺的功能。
· 观书快捷入口:`dumpsys shortcut` 查到 `shortLabel=书房`,已注册。
· 深链/安全区/图标启动屏:两端齐备。
· **反方向倒有个缺口**:安卓有深链接管,**iOS 没配 Universal Links**
  (`open_url` 打开的是 Safari 而非 App)。既有缺口,未在本次范围。
⚠️ 安卓构建要 `export JAVA_HOME=$(brew --prefix openjdk@21)` —— brew 的 keg-only 包不进 PATH,
   直接 `./gradlew` 会报「Unable to locate a Java Runtime」。

## 0.2 ✅ 1.33.0 **已上架**(2026-08-21)—— 一次过,没被拒

**三件一起做完的**(owner 2026-08-19 指派):

1. **观书上线** —— `npm run build` + `wrangler pages deploy dist`,线上代码内容全部追平。
   **坑见 CLAUDE.md**:头一次后台跑报了 exit 0 但根本没发出去,靠比对入口 bundle 哈希才发现。
2. **iOS 左边缘右滑返回** —— `ios/App/App/MainViewController.swift` 子类化
   `CAPBridgeViewController` 打开 `allowsBackForwardNavigationGestures`。
   **走原生而非 JS**:系统先截走左缘触摸,卦页那个横滑翻页的 handler 就不会误触发。
   模拟器验过(谋略书架 → 左缘右滑 → 回门户,徽标 观谋 → 观象)。
3. **发 1.33.0** —— build 51 上传 + 进内部测试组,ASC 建版本、写更新说明、挂 build、
   补送审备注与演示账号,已 **提交审核**。

| 项 | 值 |
|---|---|
| 版本 | 1.33.0 · build 51 |
| 状态 | **`READY_FOR_SALE`** —— 08-19 提交 · 约两天过审 · 08-21 发布 · **一次过没被拒** |
| 发布方式 | **MANUAL**(与 1.32.0 一致)—— **通过后要自己去点「发布」,不会自动上架** |
| 送审备注 | 明写「这是已通过的 1.32.0 的更新,UGC 只读与举报屏蔽设计未变」+ 本次改了什么 |
| 演示账号 | `appreview@hexa.gavin.pub`(密码只在 ASC 的密码字段里,**仓库是公开的,别写进来**) |
| 录屏附件 | **没带** —— 1.32.0 那两个 mp4 已不在盘上。备注里已说明设计未变;若 Apple 再要,你补录一次 |

**本次更新内容(已写进 ASC)**:诗词曲三组 677 首 / 道藏修心三种 / 名句集 1236 句 ·
争鸣 88 辩 / 左缘右滑返回 / 卦页与 16 部短经补讨论区 / 首页改版与章末牌记;
修复金句卡在 App 内点了没反应、App 内登录与同步连不上服务器(CORS)、错误提示漏英文。

> 📌 **一次过,没被拒** —— 与 1.32.0 三交两拒的差别在于:那次是**新 App**,
> 会被重点查 UGC;这次是已上架 App 的常规更新。往后每发新包仍要过审(躲不掉),
> 但自己装走 TestFlight 内部组**不用审**,`./ship-ios.sh` 传完等 VALID 就能装。

> ⚠️ **build 50 是 08-03 打的,1.32.0 卖的是 08-03 的代码**;08-03→08-18 两周半的东西
> (整个诗词曲、修心三种、CORS 修复、金句卡修复)**全在这次 1.33.0 里**,不是只有滑动返回。
> 顺带:1.32.0 的送审备注写「74 部」,但 build 50 里其实只有 67 部 —— 那个数是 08-16 写备注
> 时按当时的站内实况填的,与两周前的包对不上。**这次的 74 部是真的**(build 51 确实含 74)。

## 0.3 ✅ 评论功能修复三连(2026-08-16)—— **它此前从来没成功过一次**

owner 报「点了发布没反应」。查下来不是「没反应」,是 **POST /api/comments 一直回 403**,
而且**自 2026-08-02 评论上线起就没有任何一条评论成功过**(数据库里一条没有)。

**病根:`TURNSTILE_SECRET_KEY` 配的不是那个 widget 的 secret。**
Cloudflare 回的是 `invalid-input-secret`。site key 与域名其实都对
(账号下只有一个 widget,`0x4AAAAAAEEfc0sGSrkQXqXQ` / `hexa.gavin.pub`),错的只有存的 secret。
已从 Turnstile API 取出真 secret、**先单独验过配对**(拿它打 siteverify 回
`invalid-input-response` 而非 `invalid-input-secret`)再写回并重新部署。

> ⚠️ **Pages 的环境变量要重新部署才生效**,改完 secret 记得 deploy 一次。

**为什么拖了两周才发现 —— 两层「界面在骗人」把它盖住了**(都已修):

1. **控件在骗人**:`turnstile.reset()` 原先只写在**成功分支**里。而 token 是一次性、
   约 5 分钟过期的 —— 一旦失败,控件仍显示绿色「成功!」,手里的 token 却已作废。
   用户每点一次都在拿同一个废 token 去撞,永远 403。已改到 `finally`,
   并补 `expired-callback` / `error-callback`。
2. **错误信息在装傻**:所有失败都回同一句「人机验证未通过,请重试」。真因是过期时,
   「请重试」是最没用的指引;真因是 key 配错时,那是站长要修的事,不该推给访客。
   现在按 Cloudflare 的 `error-codes` 分流成人话
   (`timeout-or-duplicate` / `invalid-input-secret` / 未配置 secret 各一句)。
   **能定位到病根,靠的就是这条改动。**

### 同批修的两处缺口

- **评论框缺了两类页面**:`commentCtx` 只有 3 处传入,且只在 **paged 分支**渲染。于是
  **易经卦页(64 卦,易经最主要的阅读面)**与 **16 部单页短经**(心经/金刚经/大学/中庸/
  清静经/阴符经等)都没有评论入口 —— owner 看到的「易经没有评论框」是这个。
  卦页那处还留着 `#158` 的注释「原位置留给后续的评论功能」:坑早挖好了,一直没填。
  单页书全书铺一页,故整页末尾挂**一条**讨论串(章键固定 `all`),不像分章书每章一条。
- **邮件标题改用中文**:`观象新评论 · dao/daodejing/1` → **`观象新评论:道德经 · 一章`**,
  正文首行加「位置:」。中文标题取自**构建期已有的 og 索引**(逐页标题,本来只供爬虫的
  分享卡),不必另造书名表;查不到就退回原写法 —— **绝不能因为标题不好看就不发信**。

### 邮件通知:已端到端验毕

owner 用测试账号评论 → `gaojiasheng.him@foxmail.com` **收到邮件**,Worker 日志零失败记录。
⚠️ **owner 自己的评论故意不发通知**(`comment-notification.js` 的 `author?.is_owner` 守卫),
自测时别拿 owner 账号验,会误判成「通知坏了」。

> owner 建的那个测试账号,不用了记得删。

## 0.4 ✅ 观书已改为管理员专属(2026-08-13 完成并上线)

此前是**假隐藏**:书目静态打进 `books-*.js`(150KB,任何访客一进站就下载),
每篇文章又各是可按 URL 直取的 chunk —— 光不给链接等于掩耳盗铃。

**三件一起做才算数**:数据搬到 `/content/books/`(146 本 1287 篇,已验证
正文与书目在 `dist/assets/*.js` 里**查无**,`books-*.js` 150KB → 3KB)·
`functions/_middleware.js` 边缘鉴权 · `_headers` 给该路径 `private, no-store`。

**线上实测(全过)**:
| 验的 | 结果 |
|---|---|
| 匿名 `/books` `/books/:slug` `/content/books/index.json` | 三处均 **404** |
| 已登录但非管理员(演示账号,持有效 token) | **404** —— 登录 ≠ 管理员 |
| owner 账号 | `/api/me` 的 `isAdmin: true`,`/books` 书架正常 |
| 管理员取数据时的缓存头 | **`private, no-store`** ✓ |
| 审核链路(CORS 预检 / 演示账号登录) | 204 / ok=true —— **没被碰坏** |

**几条留给日后的**:
- 判据在 `server/admin.js`:`is_owner = 1` **或**邮箱在 `ADMIN_EMAILS`(逗号分隔)。
  加人只改 secret,不必碰数据库。**中间件里那份会话查询是重写的第二实现,改判据要改两处。**
- 事后发现 owner 账号**本来就有 `is_owner = 1`** —— 当初担心的「锁在门外」并不会发生。
  但当时无从得知,先设 secret 再部署仍是对的顺序。
- 响应上的 `Access-Control-Allow-Origin: *` 是 Pages 给静态资源的默认头,**不是漏洞**:
  `*` 按规范不能与凭证共存,跨源带 cookie 来取会被浏览器拒;不带凭证来取则被闸挡成 404。
- ⚠️ **iOS 侧是观感而非安全**:内容随包本地直供(离线可用是 owner 要的),
  **关掉网络即可绕过,IPA 解包也能取到内容**。owner 知情并接受。

---

## 0.5 队列 —— **2026-08-21 重整:进入沉淀期**

> **判断依据(不是感觉,是数)**:
> · **内容零缺口** —— 74 部典籍四层全齐、白话 2031 章、观书 153 本、争鸣 88 辩、
>   书级导读 69 篇、家级导读 13 篇。唯一没白话的是难经,那是 owner 定的不做。
> · **零真实用户** —— 2026-08-21 查:全站评论共 2 条,均为 08-16 自测(test / Gavin)。
>   网站 08-13 交的 sitemap,App 08-18 上架,都还太新。
> · **今天那两条反馈**(目录被埋一屏外、每日一句干扰)**只有真用才发现得了** ——
>   埋头再产内容一条也发现不了。边际价值已经从「产出」移到「使用与打磨」。
>
> **所以:停止加内容、停止加模块。** 剩下的活分三类。

### A. 在路上,等外部(我不能推)

| 事 | 状态 |
|---|---|
| ~~iOS 1.34.0~~ | ✅ **2026-08-21 已上架**(build 52,一次过)。**此后新版改为过审自动发布** —— 见 §五 `scripts/asc-release.mjs` |
| 1.33.0 商店传播 | 已点发布,各店面铺开有延迟 |

### B. 你的(3 件,都不大)

| # | 事 | 多久 | 第一步 |
|---|---|---|---|
| 1 | **生成安卓 keystore** | 10 分钟 | 卡着安卓出正式包。**丢了不可恢复**,先备份到本机之外;`.gitignore` 已挡 `*.keystore`(仓库是 PUBLIC 的) |
| 2 | **ICP:问一句就有答案** | 一通电话 | 三道硬门槛都过了(`.pub` 在可备案名单、注册商 DNSPod 是境内、腾讯云主机现成)。**只卡在护照持有人怎么做人脸核验** —— 问腾讯云备案客服。答案不行就砍掉这条 |
| 3 | **自己当读者用一阵** | 持续 | 今天那两条反馈就是这么来的。手机上多翻几本,不舒服的地方记下来 |

### C. 沉淀期真正的活:质量债人眼通校

**这是唯一长期的一件,而且只有人能干。** 74 部典籍 + 153 本观书全部由并发 workflow 产出、
第二代理校过,但**没有人从头读过一遍**。机器闸门管得了结构、红线、引文子串,
**管不了事实** —— CLAUDE.md 里「机器校验一条事实错误都抓不到」说的就是这件事,
而且实测反复应验(兵家导读自查揪出 8 处、谋略篇反过来纠正了派工里两处凭记忆写的托名对象)。

**别把它当「读完 74 部书」那种任务** —— 那样永远不会开始。可行的做法是**与 B3 合并**:
沉淀期本来就要自己当读者用,读到哪儿错到哪儿就改哪儿。每章末尾本来就有「报错」入口。

### 发新版怎么做(2026-08-21 起有脚本了)

```bash
./ship-ios.sh                                   # 传 build + 进 TestFlight 内部组
node scripts/asc-release.mjs 1.35.0 notes.md    # 建版本 + 写说明 + 送审
```

`notes.md` 格式:更新说明 → 单独一行 `---REVIEW---` → 送审备注(英文)。

**这个脚本把三次手工发版踩的坑都固化了**:
· **`AFTER_APPROVAL`** —— owner 2026-08-21 定:过审自动上架,不再手动点(前三版都是 MANUAL,每次都卡在最后一下)
· **第一行不许是光秃秃的小标题** —— App Store 只露头两行,1.33.0 露出来的就是「新增」两个字
· **送审备注会从上一版整份继承** —— 看着填好了,notes 说的却是上一版的事,必须覆盖(存在就 PATCH,POST 会 409)
· **复用草稿版本** —— **ASC 里的版本删不掉**(Apple 只许删该平台第一个、且传过 build 的不能删),所以不能靠「删了重来」
· **`--dry-run`** —— 试脚本用它。别拿真跑试:我就这么建出过一个删不掉的 9.9.9,最后只能改名

⚠️ 演示账号密码靠继承,不进仓库(**本仓库是 PUBLIC 的**)。

### D. 已封关,别再捡回来

· ~~以 `hexa@` 身份发信~~ —— 个人邮箱早已公开在每章牌记与隐私页,配了保护不了什么
· ~~欧盟区~~ —— 2026-08-21 查实移除已生效(欧盟 12 国抽查全不在售),owner 确认维持
· ~~陆区上架 / APP 备案~~ · ~~DSA 欧盟移除复核~~ · ~~难经白话~~ · ~~观书篇幅超限~~
· ~~Google Play~~ —— 出 APK 几天,上 Play 至少两周起(12 测试员 × 14 天)

### ~~1 · 把 sitemap 交给搜索引擎~~ ✅ **2026-08-13 完成**

**做法留档**(日后换域名或重建资源时照此):

- **所有权验证走 HTML 标签,不走 DNS** —— DNS 要去 DNSPod 加记录还要等生效;
  标签是往 `index.html` 加一行、部署一次即可。那行现在在 `<meta charset>` 之后,
  **带注释标明「删掉会导致验证失效」**,别当无用 meta 清理。
  ⚠️ 加完要用 **Google 自己的验证 UA**(`Google-Site-Verification/1.0`)复验一次 ——
  本站有个只对爬虫改写 HTML 的边缘中间件,得确认它没把那行吃掉(实测没有)。
- **提交时只填 `sitemap.xml`**,不要填完整网址(GSC 自带前缀,填全会变双重前缀)。
- **Bing 从 GSC 一键导入**,站点与 sitemap 一起带过去,不必再验证域名、不必再交一遍。

**交之前先自验 sitemap**(交一份坏的比不交更糟)——本次实测:
XML 合法 · 3699 条无重复 · 240KB(上限 50MB/5万条)· 无 `/books` 无 `/me` ·
抽样 12 条全部 HTTP 200、逐页标题正确、爬虫拿到的 body 都有正文。

**别期待立竿见影**:前两周慢慢爬,一个月才收得差不多。
一个月后回来看两个数:「已编入索引」占比,以及「已抓取但未编入索引」有多少 ——
后者若很大,通常意味着被判重复或价值低,那才是要动手的信号。

- **Google Search Console** → 添加资源 `hexa.gavin.pub` → 用 DNS TXT 验证(记录加在 DNSPod)
  → 左侧「站点地图」→ 提交 `sitemap.xml`
- ~~**百度搜索资源平台**~~ —— **owner 2026-08-13 定:不做**。
  (原因不必再议:未备案的境外站点百度收录本就很差,投入产出低。
  待队列 #5 的 ICP 批下来若想重提,再说。)
  ⚠️ 「爬虫 body 正文注入」当初主因是百度,但**不算白做** ——
  Bing / Yandex / 各家 AI 爬虫(GPTBot、ClaudeBot、PerplexityBot…)同样不执行 JS,
  拿到的也是有正文的页面。**AI 搜索这条渠道对内容站可能比百度更实在。**
- **Bing 站长工具** 可从 GSC 一键导入,顺手

> 验证域名所有权要在 DNSPod 加 TXT 记录 —— 与 §1.2 的 Resend 验证是同一个地方,
> **可以一次进去把两件的 TXT 一起加了**,省一趟。

---

## 1.1 App Store 上架 · 海外区(队列 #2)

**现状(2026-08-16 查 ASC API)**:版本 **1.32.0** / build 50 —— **`REJECTED`**,
08-12 那次提交状态 **`UNRESOLVED_ISSUES`**,**当前没有活跃的审核提交**。
也就是说 **08-12 重交之后又被拒了一次,且已经躺了 4 天没人看**。
出口合规已在 `Info.plist` 声明(`ITSAppUsesNonExemptEncryption=NO`);
一键发版 `./ship-ios.sh`(bump → 构建 → 上传 → 自动加内部测试组)。

> 📋 **可粘贴的文案**(名称/副标题/关键词/描述/Review Notes)在
> [appstore-listing.md](./appstore-listing.md);**逐步操作 + 被拒应对**在
> [appstore-runbook.md](./appstore-runbook.md)。**进度只记在本文这里**,那两份不打勾。

### 阶段 A/B ✅ **已于 2026-08-03 全部完成并提交审核**

版本 **1.32.0** · 构建 **50**(当时状态「正在等待审核」;**现已两次被拒**,见下方阶段 C)。
填表要点存档:

| 项 | 值 |
|---|---|
| 名称 / 副标题 | 观象 · 国学经典研读 / 易经道藏诸子 原文白话译注 |
| 类别 | 教育 · 参考资料 |
| 截图 | iPhone 6.9″ 7 张(6.5″ 槽自动复用)· iPad 13″ 5 张 |
| 网址 | 支持 `/about` · 营销 `hexa.gavin.pub` · 隐私 `/privacy` |
| 版权 | 2026 Gao Jiasheng |
| 隐私申报 | 邮箱 / 用户内容 / 用户 ID —— 均「App 功能 · 关联身份 · **不追踪**」;阅读埋点**不申报**(iOS 构建里 telemetry 已关) |
| 年龄分级 | **13+**。UGC 答「有」;烟酒项答「偶尔」(诗经饮酒、本草经列麻蕡);医疗项答「偶尔」+ 保健主题「是」(伤寒论金匮有方剂主治、内经讲养生)——**如实从宽答,比被判不实申报或以「中医医疗」被拒划算** |
| 价格 / 范围 | 免费 · **174 地区,大陆已排除** |
| 平台 | iPhone / iPad / Mac(Apple 芯片);**Vision Pro 已取消**(未验证过) |
| 审核信息 | 备注照 listing §五 · **取消「需要登录」**(不登录能读全部,故无需演示账号) |
| 发布方式 | **手动发布** |

**这一轮踩到的三个坑,记下来**:

1. **版本号三处不一致,差点选不了构建。** `ship-ios.sh` 的 marketing version 直接取 `package.json`
   (网站版本),所以 build 50 声明的是 **1.32.0**,而 ASC 版本记录是 1.0 —— 两者不一致时
   构建挂不上版本。owner 拍板把 ASC 改成 1.32.0(iOS 版本号继续跟着网站走)。
2. **「需要登录」默认是勾上的**,用户名密码却空着。我们不登录就能读全部内容,不取消会让审核员
   等一个不存在的账号。
3. **名称与副标题在「App 信息」页改,不在版本页。** 版本页只有描述/关键词/网址那一组。

### 阶段 C · 审核(第一轮被拒,已修复重交)

**2026-08-11 被拒**,两条理由(详见 `appstore-runbook.md` 附录 B):

| 理由 | 实质 | 处理 |
|---|---|---|
| **2.1(a) App Completeness** | 审核员在 App 内注册,界面报「Load failed」 | **服务端缺 CORS** —— 已修并上线 |
| **2.1(a) Information Needed** | 要一个能验证「所有账号类型全部功能」的演示账号 | 已建 `appreview@hexa.gavin.pub` 并填入 ASC |

⚠️ **第二条是我判断失误的直接后果**:阶段 B 时我以「不登录能读全部」为由取消了「需要登录」、
不给演示账号 —— 但 Apple 要验的是**所有账号类型下的全部功能**,「能不能读」与「能不能验」是两回事。
**以后有账号体系就给演示账号,不要自作聪明省这一步。**

**2026-08-12 17:08 重新提交**(同一个 build 50 —— 客户端一行没改,问题在服务端)。
同批还更新了:审核备注改写为英文并交代两条理由、描述与推广文本从「五十余部」更正为「十三组 74 部」。

### 第二轮被拒:**Guideline 2.1 · Information Needed**(2026-08-14 14:05)

**不是功能缺陷,是新 App 首次提交的例行索要材料。** Apple 要七项:
① 真机录屏(须含注册/登录/**注销账号**、UGC 及其**举报/屏蔽**)② 测试过的机型与系统
③ 功能与目标用户 ④ 主要功能怎么进、演示账号 ⑤ 用到的外部服务 ⑥ 有无地区差异
⑦ 受监管行业 / 受保护的第三方素材的授权证明。

> 📋 **回复稿已写好:[appstore-review-reply.md](./appstore-review-reply.md)** ——
> 第 2–7 项的英文答案可直接粘贴(两处 `【待填】` 要先补:测试机型、演示账号密码),
> 外加一份十步录屏脚本。**第 ① 项必须 owner 本人用真机录**,我做不了。

**build 50 已可安装**(owner 2026-08-16 实机确认,TestFlight 里见 1.32.0 (50))。
⚠️ 我曾按 `builds/50/betaGroups` 返回空判成「装不到」,**判错了** —— 内部测试员
(ASC 账号用户)自动可见所有 build,不必显式加组,那个关系查询本来就是空的。
**判 TestFlight 可见性别只看 `betaGroups`,以设备上看到的为准。**

> 第 ⑦ 项要当心,回复稿里已正面回应:**中医典籍**按文献/思想史收录、页页带「非医疗建议」
> 声明、注疏只作训诂不涉诊疗;**易经起卦**作文化研习工具、明写不预测未来不算命。
> 这两处是这个 App 最可能被追问的地方,与其等它问,不如先说清楚。

> ⚠️ **订正**:我一度判断「上一轮审核员卡在评论 403」,**是错的** ——
> `CommentSection.jsx:361` 的 `IS_NATIVE` 分支决定了 **App 里评论只读、根本没有发表入口**
>(2026-08-02 提交 `876290c` 有意为之:不在 App 开 UGC 发布,但举报/屏蔽照常可用,
> 因为「只要 App『展示』UGC 就落进指南 1.2」)。审核员在 App 里碰不到那个 403,
> 那是网页侧的 bug。**第二次被拒纯粹是要材料,不是功能缺陷。**

- [x] **C0 ✅ 2026-08-16 完成并重交**(ASC API 核实:版本与提交均 `WAITING_FOR_REVIEW`,
      提交于 13:15 UTC / 21:15 北京,仍绑 build 50 —— **client 一行没改**)。
      交付物:真机录屏 2:45(两段合成,122 MB 压到 9.8 MB)+ 七项英文答复
      (解决中心回复 3986 字符 · App 审核信息备注 3993 字符,上限均 4000)。
      ⚠️ **别删 `/dao/daodejing/1` 那条评论和发它的测试账号** —— App 只读,
      录屏里举报/屏蔽的演示素材就是它;若 Apple 要复看或再录,删了就没了。
- [x] ✅ **C1** ~~等审核~~ —— 2026-08-18 通过。原文如下:状态流转:等待审核 → 正在审核 → **等待开发者发布**(因选了手动)。
      每次状态变化 Apple 会发邮件。⚠️ **等待期间别发新 build** —— 要发得先把版本从审核中移除。
      ⚠️ **别再默认「没消息=还在排队」** —— 这次就是这么漏了 4 天。
      查状态别靠翻邮件,直接问 ASC API(做法见 §五 最后一条)。
- [x] ~~**C2** 若被拒~~ —— 未再被拒。 —— 去「解决中心」看理由再回复,**别盲目重交**。
      三个高概率理由的应对已备好:`appstore-runbook.md` 文末附录(4.2 套壳最低功能 / 占卜内容 / 中医医疗)
- [x] ✅ **C3** ~~点发布~~ —— owner 已发布,状态 `READY_FOR_SALE`,App Store 可搜可下。
- [x] **C4 数字服务法(DSA)—— owner 定:不填,改为不在欧盟分发**(2026-08-03 拍板,2026-08-08 确认不再回看)。
      DSA 要求在欧盟分发就得声明「交易商状态」,而那是**关于本人是否以营利为业的法律声明**,
      owner 无商业注册、不愿承担误报风险 → 选择**把欧盟 27 国从销售范围移除**。
      当时我停在 Apple 的确认弹窗上没等到答复,一度**不知点没点**(owner 2026-08-08 说不查了)。
      ✅ **2026-08-21 已确认:点了,而且生效了、切得很准。** owner 同日复述「欧盟区先不上」,
      维持原决定。证据(查 iTunes lookup 的 `resultCount`):
      · **欧盟 12 国全部不在售** —— de / fr / it / es / nl / ie / be / at / pt / fi / se / pl
      · **欧洲非欧盟 4 国全部在售** —— gb(英)/ ch(瑞士)/ no(挪威)/ is(冰岛)
      切的正好是欧盟 27 国这个集合,不是"整个欧洲",与 Apple 的 DSA 地区分组一致。
      ⚠️ 若日后 Apple 因此发通知(欧盟下架/付款延迟),那是**预期内**的,不是出故障。
      ⚠️ **日后若想上欧盟**,门槛不是技术而是那份「交易商状态」法律声明 —— 决定权在 owner,别自行推进。

### ✅ 收官(2026-08-18)

**三次提交、两次被拒,历时 15 天。** 记下来是因为两次被拒的性质完全不同,
而且**第二次的教训比第一次贵**:

| 次 | 提交 | 结果 | 根因 |
|---|---|---|---|
| 1 | 08-03 | ❌ 2.1(a) App Completeness | **服务端缺 CORS** —— 原生壳是第二个 origin,预检没人应答,App 内注册报「Load failed」。而阅读走本地包,自测永远发现不了 |
| 2 | 08-12 | ❌ 2.1 Information Needed | 材料不全(新 App 首提的例行索要)。**且它被拒后躺了 4 天没人发现** —— 当时靠翻邮件判断状态 |
| 3 | 08-16 | ✅ **通过并上架** | 补真机录屏 2:45 + 七项英文答复;**client 一行未改,仍是 build 50** |

**三条留给下次的**:
1. **查审核状态别靠翻邮件** —— 直接问 ASC API(做法见 §五)。漏掉 4 天就是这么来的。
2. **有账号体系就给演示账号**,别自作聪明省这一步(第一次被拒的第二条理由)。
3. **通过 ≠ 上架** —— 手动发布要自己点那一下。

### 1.33.0 这一版又加的三条(2026-08-21)

4. **更新说明第一行别写光秃秃的小标题。** 1.33.0 写成「新增\n· 诗词曲三组…」,
   而 App Store 的「新功能」默认只露头两行、其余折进「更多」—— 露出来的第一行
   就是**「新增」两个字**,预览位白瞎了。**下次把最有份量的那条直接放第一行。**
   ⚠️ **版本一旦 `READY_FOR_SALE`,更新说明就锁死**,改不了,只能等下一版。
5. **`READY_FOR_SALE` ≠ 用户看得见。** 点完发布,ASC 立刻变 READY_FOR_SALE,
   但各店面实际 serving 的还是旧版。2026-08-21 实测:发布后 20 分钟,
   查 us/sg/hk/tw/jp/gb/au/ca/kr **九个店面全部仍是 1.32.0**。这是传播延迟,
   不是出错。**核实办法**(比翻商店页可靠):
   `curl -s 'https://itunes.apple.com/lookup?id=6782626551&country=us'` 看 `version`。
   ⚠️ 那个接口返回体**前面带空行**,解析前别直接喂给严格的 JSON parser。
6. **送审备注会继承上一版 —— 而这比"不继承"更阴险。**
   ⚠️ 2026-08-21 订正:此前这条写的是「不会自动继承」,错了。
   1.32.0 是首发,没有上一版可抄,所以 1.33.0 那次拿到的是空记录;
   到 1.34.0 就**整份继承了** —— 联系人、演示账号、notes 全带过来,
   看着是填好的,**但 notes 说的还是上一版的事**(开头赫然写着
   「This is an update to version 1.32.0」)。不覆盖就等于交了一份跑题的说明。
   **做法**:`appStoreReviewDetail` 存在就 **PATCH**,不存在才 POST
   (直接 POST 会 409 `STATE_ERROR.ALREADY_EXISTS`)。截图/描述/关键词的继承是好事,不用管。

---

## 1.2 邮件:以 `hexa@` 发信 + 评论通知(队列 #3 #4)

`hexa@gavin.pub` **收信已通**(2026-08-03,见 §4.2)。

- [x] ✅ **配 Resend,把评论通知打通**(2026-08-16 完成,**端到端验毕**:
      测试账号评论 → foxmail 收到邮件 → Worker 日志零失败)。
      **验的是子域 `send.gavin.pub` 而非根域** —— 根域 MX 归 ImprovMX 收信(`hexa@`),
      Resend 若也要根域 MX 会顶掉它;子域自带一套 MX/DKIM/SPF,两边互不干涉。
      发件地址 `观象 <notify@send.gavin.pub>`。邮件标题与正文见 §0.3。
- [x] ❌ ~~**以 `hexa@gavin.pub` 的身份回信**~~ —— **owner 2026-08-21 定:不做。**

      理由不是"懒得配",是**这件事保护的东西早就不存在了**:
      `gaojiasheng.him@foxmail.com` 已经印在
      · `src/data/colophon.json` 的 contacts → **每一章末尾的牌记**(已打进线上 JS 包,
        `dist/assets/Colophon-*.js` 里 grep 得到)
      · `src/features/PrivacyPage.jsx:90` 隐私政策页「(备用 …@foxmail.com)」
      · 关于 / 凭信页(同一份 colophon 数据)
      原来的理由是「专门弄 hexa@ 就是为了不露个人邮箱,一回复就露」——
      但**根本不用等回复,翻到任意一章底部就看得见**。花 20 分钟改根域 DNS
      (那条 MX 是 `hexa@` 收信的命根子)去换 0 隐私收益,不值。

      ⚠️ **日后若真要做,顺序是反的**:先把站内那两处地址换成 `hexa@gavin.pub`,
      **再**配 SMTP。先配 SMTP 是白配。做法(已查证)留在下面那条订正里。

> ✅ **订正一条老警告**:此前写「若要在根域发信,SPF 得合并成
> `include:spf.improvmx.com include:_spf.resend.com`」—— **实际不必**。
> Resend 把 SPF 放在**return-path 子域**上,不放根域:现有的
> `send.send.gavin.pub` 就带着 `v=spf1 include:amazonses.com ~all`,
> 而根域 SPF 至今只有 ImprovMX 一条、`notify@send.` 照样发得出去。
> DMARC 靠 **DKIM 对齐**过(From 域上有 DKIM 即可),不靠 SPF。
> 「一个域只能有一条 SPF」本身仍然对,只是这件事用不上它。
>
> ⚠️ `wrangler pages secret put` 的**第一个参数是变量名不是值**,而**变量名不加密**
> (`secret list` 明文打出来)。传错等于密钥泄露 —— 踩过一次,已轮换。
>
> ⚠️ `wrangler pages secret put` 的**第一个参数是变量名不是值**,而**变量名不加密**
> (`secret list` 明文打出来)。传错等于密钥泄露 —— 踩过一次,已轮换。

---

# 二、内容 —— **没有缺口了**

| 层 | 数 | 状态 |
|---|---|---|
| 十三组典籍 原文 + 译文 + 注疏 + 延伸 | **74 部** | 全 done(2026-08-08 加道藏修心三种 + 宋词补遗) |
| 白话 | **2031 章** | **0 坏引文**,每章有图。新 4 部已于 2026-08-08 补齐 |
| 书级导读「前世今生」 | **69 篇** | ✅ 全齐 |
| 家级导读「一家之来路」 | **13 / 13** | ✅ 全齐(易经不做,那层由学堂/源流/人物志覆盖) |
| 《赛博·百家争鸣》 | 88 辩 · 941 轮 | ✅ 白话讲解 88/88 满覆盖 |
| 观书 | **146 本** | ✅ 2026-08-08 加谈话/情绪一路六本 |
| 名句集 `/mingju` | **1236 句** | ✅ **14 组全覆盖**(2026-08-08 补齐五组) |
| 概念聚类 `concepts.json` | **8 组** | ✅ 2026-08-08 补心性一路三组 |

**细粒度白话也已满**:诗经 305/305 · 长短经 65/65 · 悟真篇 6/6;
传习录条级 34 条精选(普通档 owner 定不做);**中医·难经 81 章 owner 定不铺**。

## 2.0 三处封关(owner 2026-08-03 拍板,**别再当待办**)

| 层 | 决定 | 现状 |
|---|---|---|
| **典籍** | 封关,但**已解封三次**(诗词曲三组、道藏修心三种、宋词补遗) | **74 部** |
| **争鸣辩题** | **封关**,不再加新辩 | 88 辩 |
| **难经白话** | **不做**(中医组,81 难。原文/译注/延伸齐全,只是不铺白话) | 0/81 |

同类早先已定的:传习录条级普通档不做。

> ⚠️ **典籍封关已被 owner 主动解过两次**,别拿「封关」当挡箭牌拒绝新书:
> 2026-08-03 加诗词曲三组(§2.2)、2026-08-08 加道藏修心三种与宋词补遗(§2.3)。
> 判据是 owner 说的**「这本填的是什么空」**,不是「够不够多」。

> ⚠️ **别再把「难经 81」当缺口** —— 那是 owner 的决定。
> **万一日后解封加书,四样都要补**:白话 · 书级导读 · `reblock-auto` 富文本 · `gen-book-sizes` 篇幅档。
> **万一日后解封加辩,必须同时补 `articles/<id>.json` 白话讲解**,否则讲解层出缺口(漏过一次)。

## 2.4 把已有内容连起来 —— ✅ **两件都已完成(2026-08-08)**

### ① 名句集补五组 —— ✅ 746 → **1236 句**,14 组全覆盖

原先只有 `ru dao mo fa bing fo xin yijing zong` 九组,因为料只有两个源
(争鸣 cite + concepts loci),而**中医/谋略按设计禁止入争鸣、诗词曲三组没有辩题**。

**做法(要再补新组照此)**:开了第三源 = **白话层的 `quote` 块**
——那些引文 check-data 逐条校过是原文精确子串,与争鸣 cite 同级可信。
`scripts/harvest-mingju.mjs <corpus>` 机器拉候选(长度 6–22、逐字复核),
人只挑选与写 `label`,落 `scripts/authored/mingju-extra/<corpus>.json`,
`build-mingju.mjs` 读它作源③、照走逐字复核。**`q` 一字不许手打。**

新增:唐诗 129 · 宋词 132 · 谋略 79 · 元曲 60 · 中医 39。两条红线记住:
- **谋略只收四部真书**(长短经/菜根谭/围炉夜话/小窗幽记),**五部托名伪书一句不收**
  ——金句卡没地方挂批判框注,摘出来单独展示等于替伪书张目
- **中医只收医学观/天人哲理/医史三类**,方剂主治、脉证、预后断语一律不要;
  **神农本草经收 0 条是合格结果**(整部是药物主治,本就不该进金句卡)

另:人工选目放宽到 30 字(两个机器源仍 22);带 `seg` 的条目算出 `#seg-章-段` +
拆屏 `?p=`(**1 起**),点进去直落那一首(435 条)。

### ② 概念聚类补「心性」一路 —— ✅ 5 → **8 组**

新增 **心之本体**(坛经/孟子/近思录/传习录)· **心与静**(庄子心斋坐忘/坐忘论收心/
定观经/坛经无念/信心铭/清静经/大学/近思录主一)· **未发之中**(中庸/近思录/传习录)。
每条 locus 的 `quote` 都逐字复核过是该章原文精确子串,故一并进了名句集。

`ConceptsPage` 加了显式 `debate` 字段:概念名与辩题 `concept` 同名的自动挂链,
名字不同但确指同一题的显式指(心与静 ↔ `gongfu`、未发之中 ↔ `qingyu`)。
**改一个 JSON,义理互见 / 术语表 / 专题三处自动同步。**
⚠️ 老规矩:每个 locus **必须 grep 确认那一章确含该概念**,取最经典之篇。

## 2.3 2026-08-08 这一波新书 —— 三层已成,**只欠白话**

### 道藏 · 修心三种 ✅ 原文 + 译注延 + 书级导读

**收这三本的理由,记清楚,免得下次有人问「不是封关了吗」**:
owner 要的方向是**心性与心态**,不是炼丹。站内道藏原有 12 部里,
《清静经》只有 6 段,是纲领(「人神好清而心扰之,人心好静而欲牵之」);
《参同契》《黄庭》《悟真》三部都是丹经。**「纲领有了、次第没有」——这三本填的就是这个空。**

| 书 | 章 | 译/注/延 |
|---|---|---|
| **坐忘论**(唐·司马承祯) | 8(小序 + 信敬/断缘/收心/简事/真观/泰定/得道) | 22 / 84 / 16 |
| **天隐子**(旧题司马承祯,作者有异说) | 8(神仙/易简/渐门/斋戒/安处/存想/坐忘/神解) | 8 / 30 / 16 |
| **洞玄灵宝定观经**(托名天尊,撰人不详) | 1(单页,末附七言颂) | 13 / 34 / 2 |

**红线怎么守的(尺子记在这,下次同类照抄)**:原典照录照译不删不避,
**注疏与延伸一律压成学说陈述**——天隐子·斋戒(全书最像养生手册的一章)注疏
一条也不注在具体做法上,延伸明写「不构成任何饮食起居的指导」;存想止于
「道教修习法门之名」不写存思什么怎么存;定观经七候与坐忘论「尸解」作品位名目的训诂,
明写「其成仙长生之许属信仰表述,不可坐实」——**既不许诺,也不嘲弄**;
三处均无正念/减压一类现代心理学附会。

### 宋词补遗 ✅ 原文 + 译注延 + 书级导读

owner 2026-08-08 点名补《念奴娇·赤壁怀古》《钗头凤》。**没有塞进 songci300**——
那本写着「选目为朱孝臧所定,非本站编纂」,往里加词那句话就成了假话。
另立 `songci-buyi`,标「本站补编·非传世选本」(与《战国策(选)》、元曲选目同例)。
异文分两处并陈(九条注疏挂在异文所在的词上 + 延伸总起一次),**不代裁断**。

### 白话 ✅ 19 章已补齐(2026-08-08 当天)

坐忘论 8 · 天隐子 8 · 定观经 1 · 宋词补遗 2,共 10.4 万字 / 61 图 / 0 坏引文。
**三部道书的红线已写进 `gen-baihua-wf.mjs` 的 `BOOK_STYLE`**(下次重跑自动带上),
不靠临场发挥。产出里两处做法值得照抄:
- 天隐子·斋戒专设一节《为什么本文不把它写成一份可执行清单》——
  **把「不演工法」本身讲成内容**,比干巴巴加一句免责声明有力得多
- 定观经「得道七候」通篇冠「其说以为」,并揭其在文中的真正功能是一道**防伪条款**

**开工前必做的一件事(下次加书照办)**:⚠️ **先探维基文库有没有原文**。
元曲那波栽过——乔吉《水仙子·寻梅》、睢景臣《高祖还乡》整个维基文库都没有页面。
**名气不能当证据**,抓不到就是收不了,绝不凭记忆补经文。

**收进来要补的**(封关那条的老规矩):译注延 · 白话 · 书级导读 · `gen-book-sizes` 篇幅档。

## 2.2 诗词曲三组 —— ✅ **四层全成(2026-08-07 收官)**

**唯一作业标准:[poetry-production-standard.md](./poetry-production-standard.md)**(动手前必须读完)。
换 session 接手照那份做即可,不照那份做的产出不收。

### 现状(2026-08-07,以磁盘为准)

| 层 | 唐诗 tangshi | 宋词 songci | 元曲 yuanqu |
|---|---|---|---|
| 底本 | 《唐诗三百首》蘅塘退士 1763 | 《宋词三百首》朱孝臧 1924 | **无传世选本,本站选目** |
| 原文 | ✅ 7 类 · 320 首 · **2025 段** | ✅ 283 首 · **2025 段** | ✅ **72 首** · 590 段 |
| 译文 + 注疏 | ✅ 1704 段译 · 2206 注 | ✅ 2025 段译 · 2174 注 | ✅ 427 段译 · 900 注 |
| 每首延伸 | ✅ 7/7 卷 | ✅ 283/283 首 | ✅ 72/72 首 |
| 书级导读 | ✅ | ✅ | ✅ |
| 家级导读 | ✅ | ✅ | ✅ |
| **白话深读** | ✅ **320/320**(1157 图) | ✅ **283/283**(897 图) | ✅ **72/72**(245 图) |

**已完成的三件**(2026-08-05):
- **ⓠ 接管线** —— `gen-zhuzi-wf`(译注延)与 `gen-baihua-wf`(白话)都认了三组;
  白话侧另加**诗级粒度分支**(唐诗按《诗题》切成一首一篇、键作「组-序」,
  `check-data` 遇此键会把引文校验池收窄到单首)。`check-data` 补三组共用的鸡汤红线词。
- **⑤ 六篇导读** —— 书级 3(三部**选本**的前世今生:写编者、写编选,不是写作者)
  + 家级 3(按 SOP 的 **C 类:不是流派、是体裁**)。至此全站 **65 部书的书级导读全齐**、
  家级 **13/13**。顺带补了两处「加了新组但清单是手写的」漏洞(check-data 的 FLOOR 表、
  check-links 的 school/daodu 路由正则),改为从统一常量派生。
- **① 元曲选目 12 → 72 首** —— 做法是把 Portal 枚举的 354 个候选**整批过一遍管线**
  (缺页只记不抛、按剥模板后的汉字数判有无正文),得 344 首有正文,再挑名篇按作者时序编次。
  坐实:**乔吉《水仙子·寻梅》、张可久《卖花声·怀古》、徐再思《折桂令·九日》、睢景臣
  《高祖还乡》整个维基文库都没有** —— 这一组凑不齐常规名篇清单是材料的限制,不是选家的取舍。

### 待做

- [x] **② 译注 + ③ 每首延伸** —— ✅ **2026-08-05 全成**。三组 675 首 ·
      译文 **4156 段** · 注疏 **5280 条** · 延伸 **362 处**,三书 `status` 均已 `done`。
      (原文 4639 段,其中 483 段是唐诗诗题/元曲宫调曲牌与曲题行,按规矩留空不译。)
      **做这一层学到的**:词牌注不能套模板——《扬州慢》调名因所咏扬州而得、《思远人》调名
      恰与内容相合、《霓裳中序第一》是大曲段落名不是词牌,硬套「与内容无关」反而是错的。
      分批产出时同一调可能在相隔较远的两首里各注一条,**未去重**:每首是独立一页,
      读者从第 217 首进来看不到第 2 首的注,重复反而有用。
- [x] **④ 每首白话深读** —— ✅ **2026-08-07 全成:675/675**
      (唐诗 320 · 宋词 283 · 元曲 72)· **2299 图** · **3770 条引文** · **0 坏引文**。
      粒度:唐诗走「组-序」细粒度键(同诗经),宋词元曲走纯章号。
      体例照 owner 2026-08-05 定的:2000–4000 字、按名气浮动、3–4 图、讲六件事。

      **这一层顺手修的三处**(都不是白话本身的问题,是写的时候读出来的):
      · 元曲第 64 首套曲的**么篇结构**在延伸里说错,已订正
      · 宋词第 278 首延伸把「殿全编之末」指错,已订正;另有一处指错同批修掉
      · **24 处 `callout` 误用 `text` 字段**(规格是 `items`)+ **11 处 `label` 超长**
        —— 已归一,并给 merge 脚本补上这两道闸门,后续产出不会再犯

### 红线扫描的误报形态(别当真违规去改)

`check-data` 现有一条 `tangshi/tangshi300#5-13`(李商隐《无题·重帷深下莫愁堂》)软警告,
**是误报**:命中的词出自文章自己写的告诫标签「**别读成励志**」——
「这一联很容易被抽出来当作『坚持』的格言,那是把它读反了。」
扫描器逮到的是**反对鸡汤那句话本身**。与易经组既有的「文章明说不算命」八条同类。
**处理办法:人读一眼确认是告诫语境即可,不要为了消警告把话删掉** —— 那才是真退步。

### 生产法(这一波跑出来的,下一波照用)

- **一章一文件写进 scratchpad,写完立刻落盘**。撞额度/断连只丢正在写的那一章。
  实测:一首一落盘的 agent 70 首一首没丢;攒着不落盘的 agent 撞 API 连接中断,152 段全丢重来。
- **长卷分片**(`p4A.json` 一类,形状 `{tr:{绝对下标:译文}, zs:{…}}`),片与片下标连续、不重不漏。
- **合并再装配**:`node scripts/merge-poetry-tr.mjs <corpus> <slug> [out] [--chapter=N]`
  —— `assemble-newtexts` 是**按 slug 整体覆写**的,同一 slug 分批装配会用后一批覆盖前一批
  (诗经那次的教训)。合并时顺带校段数对齐、term 是否原文子串、还缺哪几章。
- **下标现读现取**:让 agent 先把该卷段落连同绝对下标打印出来照着填,**不许凭数数**。

> ⛔ **这一层最大的红线:不作心灵鸡汤、不作励志格言。** 给诗写「人生启示」是最坏的失败,
> 比译错一个字严重。杜甫「感时花溅泪」不是教人惜时。

### 底本缺陷:这一波修掉的七处(都在管线,不改生成物)

译注开工第一天,agent 各自报「有段落不像原文」,查下来是管线漏。**记在这里是因为下次加
新组极可能再遇同类**:

1. **竖排版式副本**(`{{VH1}}{{Vtext}}{{VtextStart}}` 一族)与 `<poem>` 正文逐字重复 —— 26 页中招。
   坑:少数页(《隋宫》)**只有竖排一份**,剔光会把整首诗剔没,故改成「有 `<poem>` 才当副本剔」。
2. **分类链接漏出排序键** —— `[[Category:唐詩三百首|李]]` 管道后是排序键,25 处单字段混进正文。
3. **编者附录** —— 页尾【注解】【韵译】【评析】连内容 10 段被当原文抓进来。
4. **一页并列几种底本** —— 《静夜思》页有三种异文并列,一首二十字小诗抓成十二句。
   新增配置项 `preferSection`,唐诗取「唐詩三百首」那一节。
5. **转写壳 `{{:页名}}`** —— 辛弃疾《青玉案·元夕》正文在独立页,合集页只写转写指令,
   那一章整首全阙、只剩「元夕」二字。已加通用转写解析。
6. **专名号模板连正文一起删**(共用的 `clean()`,最伤)—— `{{ul|蜀}}` 被当模板整体剔除,
   《蜀道难》丢了**蜀、蚕丛、鱼凫、秦、太白、峨眉、青泥、剑阁**八个专名。
7. **一诗两贴** —— 《石鼓歌》页把同一首诗贴两遍(白文分行 + 注本整段),分段形状不同故
   既有的「整倍重复」判据判不出。新判据带相似度阈值,**先拿全站 65 部书审计过、只此一处命中**才敢加。

**教训**:① 加新组后**必须扫一遍原文质量**(超短残段、重复段、附录残段、空章),
不要等译注 agent 来报;② 改共用的 `clean()` 前,先跑一遍全站审计确认影响面;
③ 带阈值的相似度规则最怕误伤,**不先审计不能上**。

# 二·五、我能自己推进的(不等 owner)

> 2026-08-17 立。**都不需要 owner 做任何事**,按价值排序。
> 安卓相关的细节在 [android-plan.md](./android-plan.md)。

- [x] ✅ **修 🖼 金句卡「下载图片」在原生壳里静默失效**(2026-08-17,已实测)——
      安卓实测点了**毫无反应**(无日志、Downloads/Pictures 无文件)。
      `QuoteCard.jsx:119` 用 `<a download>` + blob URL,**Capacitor WebView 不接**。
      **iOS 大概率同病**,但 1.32.0 在审核中,不宜为此重打包验,等这轮过了再验。
      **已修**:原生走 `@capacitor/filesystem` 写 Cache + `@capacitor/share` 系统分享,
      web 保持 `<a download>`;按钮文案随平台改(原生显「保存 / 分享」)。
      顺带把 `catch { /* 静默 */ }` 改成 console.error + 界面提示 —— **正是它让 bug 藏了这么久**。
      实测证据:文件真落盘(282 KB)、Share 收到 file:// URI、系统分享面板弹出且预览即那张卡。
      ⚠️ **iOS 同代码但这次不发**(1.32.0 审核中),下一版一起走时需真机验一次分享面板。
- [x] ~~**观书存量债**~~ ✅ **2026-08-21 清零**(`check-books` 现 153 本 · 0 错 · 29 警告):
      · **355 处 `figure.ftype` 英文 → 中文** —— 这是三类里**唯一读者真看得见**的
        (标签直接渲染在图上方,25 本书露着 diagram/compare/flow)。59 个英文值按
        站内惯例映射(示意图/对比图/流程图/时间线/金句卡…)。
        ⚠️ **走纯文本替换,别 JSON 解析后重写** —— 源文件是 1 空格缩进,重写会吐出
        两万行假 diff 把 355 行真改动埋掉。落盘前逐文件比对「除 ftype 外结构是否一致」。
      · **「写死色值」14 条全是误报**,一条真问题都没有:`url(#f1a)` 箭头 ID 引用、
        `id=` 定义本身、`var(--paper,#fff)` 的**兜底值**(兜底是正确写法)。
        改的是校验器不是数据 —— 这是**同一个教训第二次犯**(初版把 HTML 实体当色值)。
        放宽后拿八个探针回测:三类真写死仍报错、四类误报放行、混合样本报错,没修瞎。
      · **篇幅超限 —— owner 2026-08-21 定:不管了。** 全站 1369 篇中位数才 3206、
        99 分位 4851,超 5000 的只 12 篇(《呐喊》整本 9 篇均 5573、卡拉马佐夫 3 篇
        擦线,最少的超 3 个字)。读者毫无感觉,砍反伤内容。
        校验器硬闸改到 **8000**,只防生成失控(agent 把整本倒进一篇),不再管文风;
        SOP §四 的 2500–4500 仍是**写作目标**,不变。
      验收新书仍用 `node scripts/check-books.mjs <slug>`,单本零错才合并。
- [x] ✅ **iOS 左边缘右滑返回**(owner 2026-08-17 提,**2026-08-19 做完并随 1.33.0 发出**)——
      安卓早已顺带可用(系统手势触发 `backButton` → `navigate(-1)`)。
      iOS 走的是上面那两条路里的 **① 原生**:新建 `ios/App/App/MainViewController.swift`
      子类化 `CAPBridgeViewController`,`viewDidLoad` 里打开
      `webView?.allowsBackForwardNavigationGestures = true`;`Main.storyboard` 的
      `customClass` 指向它(带 `customModule="App"`),`project.pbxproj` 四处登记。
      **为什么不走 JS**:系统在边缘区就把触摸截走了,卦页那个 `dx > 0 → goPrev`
      的翻页手势根本收不到事件 —— 两个手势天然共存,不必去改 `HexagramDetailPage`。
      这正是安卓侧已验过的同一套机制。
      **模拟器实测通过**:谋略书架 → 左缘右滑 → 回门户(导航徽标 观谋 → 观象)。
      那条「快照动画可能空白」的隐患**没有出现**。
- [x] ✅ **安卓 release 构建 dry run**(2026-08-17)—— 通过,产物 `app-release-unsigned.apk` **85 MB**
      (debug 98 MB)。产物名也印证了签名配置的设计:**没有 keystore 时自动退回未签名,不会构建失败**。
- [x] ✅ **离线走查**(2026-08-17,关 wifi + 数据后冷启动)—— 全过,**零 fetch 错误**:
      读经正常 · **白话抽屉全开**(hero 封面/金句/题词/正文)· **全站搜索命中**
      (「无为」出金刚经·无为福胜分 + 文子卷一至卷四)。内容分片从本地包直供这条路是通的。
- [x] ✅ **安卓走查**(2026-08-17)—— 首页四屏 / 门户 / 书架 / 单页短经 / 段操作按钮 /
      金句卡 / 白话抽屉 / 义理互见 / 章末牌记 / **单页短经的评论区**(今天新加的)/
      全站搜索 / 深色模式,**全部正常**。中文衬线没问题(Noto Serif SC 自托管随包发)。
      **剩:横屏、真机**(真机等 owner 设备到手)。
- [x] ✅ **横屏走查**(2026-08-17)—— 排版正常(搜索面板/导航/正文均适配)。
      **顺带逮到一个真 bug**:评论区漏出原始英文 `Failed to fetch` —— 已修,见下。
- [x] ✅ **观书快捷入口的安卓版**(2026-08-17)—— 去掉 `!== 'ios'` 的写死判断,
      两端同一份配置(各自忽略对方的 icon 字段)。`dumpsys shortcut` 已确认注册成功
      (id=books · 书房 · 观书 · 私人书房)。`icon=null` 会回退用 App 图标,是预期降级。
      ⚠️ **注册验到了,点击那一跳没直接触发验证**(模拟器里没有便捷方式调起长按菜单);
      走的是与 iOS 相同的监听器代码,iOS 那条验过。
- [x] ✅ **深链 JS 侧**(2026-08-17)—— `src/native/deepLink.js` 听 `appUrlOpen` +
      冷启动查 `getLaunchUrl`,只接受本站域名(外部 URL 是不可信输入,配 3 组测试
      钉住后缀伪装/协议相对地址/非法输入)。实测冷启动落到论语·学而第一 ✅
- [ ] **安卓 App Links 自动接管**(剩下的另一半,**卡在 keystore**)——
      `autoVerify` 要生效需服务端 `/.well-known/assetlinks.json` 登记**发布签名证书的
      SHA-256**,而 keystore 还没生成。现在直接点 https 链接会被 Chrome 接走(实测如此);
      在那之前用户仍可从「打开方式」选本 App,选了能正确落章。
      **keystore 一出来就能补完这一步。**

---

# 四、零散增强

## 4.1 待做

- [ ] **大陆访问:个人 ICP 备案 + 大陆 CDN** —— 见 §1.3(队列 #5),细节写在那里,此处不重复。


*(邮件那两条见 §1.2。)*

## 4.2 已完成 · 2026-08-08(独立站四件 + 首页)

owner 定的「做成一个好的独立站」路线里的 ①②③④,当天做完并**已发线上**。

- ✅ **可发现性** —— `sitemap.xml`(3699 条)+ `robots.txt`(挡 `/books` `/me`)
  + **爬虫 body 正文注入**(SPA 给爬虫的 body 原是空 `<div id=root>`;Google 会渲染 JS、
  **百度基本不渲染**,中文古籍站放弃百度不合算)+ `canonical`。
  ⚠️ og 索引改**按路径哈希分 256 片**:加正文后按首段分的片涨到 1.1MB,
  中间件每来一个爬虫就 parse 一整片会撞 Worker CPU 限额 —— 而它 try/catch 静默回退,
  **等于把本来好用的逐页 meta 一起弄丢**。哈希原本在 builder 与 middleware **各写一份**,「改一处必改两处」——
  **2026-08-16 已收敛到 `server/og-index.js` 一处**,两边都 import 它,
  评论通知邮件的中文标题也用它(`og-index.test.js` 拿真实产物跑)。
- ✅ **RSS `/feed.xml`** —— 「观象 · 新收」。**时间取 git 首次入库那个提交**,
  不用 mtime、更不用当天日期充数(那是骗订阅者)。首页「最近新收」与它同源同序。
- ✅ **章末牌记** —— 引用格式(可复制)· 撰人与底本 · 报错邮件(预填页面地址与篇章)。
  三处分寸:`attribution` 是**撰人不是底本**(初版写反了);URL **写死正式域名**
  (iOS 壳里 origin 是 `capacitor://localhost`);牌记**不限最后一屏**(与注疏不同)。
- ✅ **四屏首页** —— `/` 从卡片墙改为「主张+数字 → 三条路径 → 书架 → 招牌·新收·凭信」;
  `/hexagram` 仍是纯书架(它是站内 logo 回跳点,职责不同)。
  **数字全部来自构建期产物**(`/content/stats.json`、`/content/recent.json`),前端不手写。
  ⚠️ **招牌样例初版三条全部翻车**(替文章下了它自己拒绝下的结论、链接还指错诗),
  教训已写进 `PortalLanding.jsx` 的注释:**改那三条前必须先打开那一页读一遍**。

---

## 4.3 已完成 · 2026-08-03

- ✅ **四个 iOS 独有缺陷**(实机走查逮到,浏览器上全都看不见;**build 50 才含这些修复**):
  1. **正文滚进状态栏被系统时钟压住** —— 窄屏导航随下滑自动收起(`#157`)后,
     WebView 顶到状态栏那一条就露出正文。加 `.app-shell::before` 纸色挡板,
     `z-index: 99` 压在正文之上、导航(100)之下:导航在时由导航自己盖,收起了才轮到挡板。
  2. **白话/观书抽屉同一个毛病** —— 抽屉 `createPortal` 到 body、够不着上面那块挡板,
     而它的头部条也是收起时平移出视口(`#156`)。`.baihua-drawer::before` 自带一块,
     底色取 `--paper-raised` 与头部条一致,两态同色不留接缝。
  3. **按钮文字在 iOS 上变成系统蓝** —— 全局 `button` 没设 `color`,取 UA 默认字色;
     桌面上是墨黑看不出,iOS WKWebView 里是系统蓝。逮到卦详情三处折叠箭头 ▲▼、
     推演工作台 16 个八卦符号 ☰☱☲☳☴☵☶☷。全局补 `color: inherit` 一次治掉。
  4. **段操作按钮小到点不中** —— ★/✎/🔗/🖼 只有 26×26px,远低于 HIG 的 44pt 下限
     (按坐标中心的合成点击都会偏)。触屏放大到 36px、间距 4→10px。
     顺带补上一处漏网:「窄屏把按钮挪到段落下方」那条规则只写了读经页的 `.read-para--markable`,
     卦详情页的 `.detail-quotable` 不在其中 —— 补上后正文拿回全宽
     (「象曰:天行健,君子以自强不息。」由两行变一行)。
     ⚠️ 只在 `(max-width: 640px)` 换行:一度挂到 `(hover: none)` 上,iPad 也吃到,
     把爻辞与紧随其后的「象曰」撑开一条空档。
- ✅ **上架三份文档按 build 48+ 的实际行为重写** —— 隐私营养标签 / 年龄分级 / 送审备注。
  原文写「Data Not Collected」「无用户生成内容」「无需登录、无需账号、不上传服务器」,
  在登录与评论上线后**全是不实陈述**,照那个提交等于向 App Review 作假。
- ✅ **`hexa@gavin.pub` 转发已通** —— 原是个已公开发布的死地址(关于页、隐私页、每条评论下),
  是 App Store 指南 1.2 要求的公开联系方式。**ImprovMX 免费版**,NS 在 DNSPod 不动,只加
  `MX @ mx1/mx2.improvmx.com`(10/20)+ `TXT @ v=spf1 include:spf.improvmx.com ~all`;
  别名 `hexa@` → foxmail。**没建 `*` 通配别名**(会把字典扫描的垃圾全灌进来)。自测已收到。
  注:foxmail 是腾讯的,对转发邮件过滤凶,收不到先翻垃圾箱。
- ✅ **隐私页 `/privacy` 全页重写** —— 以**登录与否**为分界线,如实写明登录后收邮箱、
  同步研习数据、评论与昵称公开、Turnstile 与 Google 的第三方处理;
  新增「你的权利」(导出 / 更正 / **注销账号** / 只用本地);英文摘要同步。
  **顺带补掉一个上架硬阻塞**:App Store **5.1.1(v) 要求支持注册的 App 必须能删账号**,
  光有「退出登录」不算。已加 `DELETE /api/me`(要抄一遍自己的邮箱确认)+ 设置里的低调入口;
  users 的外键全 CASCADE,一删连带清掉登录方式/会话/云端足迹/评论/举报/屏蔽,本机副本一并清空。
- ✅ **观书两批 28 本**(112 → 140),新增 309 篇章文章。
  顺带修一处存量 bug:观书走中立外壳,`[data-site="portal"]` 把 `--cinnabar` 重绑成 `--ink-soft`,
  115 本里 79 本用的裸 `--cinnabar` —— 图里的「朱色点睛」与次级文字同色、等于没有强调。
  781 文件 9335 处已修。
- ✅ **争鸣 84 → 88 辩** —— 法先王与法后王 · 时与势 · 舍生取义与全生保真 · 君子可恃否。
  顺带订正存量错误:《韩非子·难势》是三层结构,既有的《法术势》一辩把位于客难之口的
  「释贤而专任势,足以为治乎」当成了韩非本人立论。

## 4.4 已完成 · 2026-08-02

- ✅ **家级导读「一家之来路」十篇** —— 11.4 万字 · 70 图表 · 223 条引文 · 0 坏引文。
  SOP [school-intro-standard.md](./school-intro-standard.md),数据 `src/data/<corpus>/school.json`。
  基建:`school.js` 懒加载 · `SchoolEntry` · `SchoolPage` · 10 条 `/<组>/school` 路由 ·
  `public/content/school/` 分片 · check-data `school` 段(h2 ≥5 · pull ≤1 ·
  **禁 callout/list/steps** · 字数分档 · 图表 ≥4 · 引文逐字校)。
  顺带把 62 篇书级 + 10 篇家级导读接进 **og 索引与全站搜索**(原本分享是裸链接、且搜不到)。
- ✅ **登录 + 评论上生产** —— D1 迁移 0001/0002/0003 已跑、Google 登录已配并实测、
  owner 账号已设、`ADMIN_PASSPHRASE` 已删、评论治理四件套(举报/拉黑/过滤/联系方式)已上线并实测。
  Turnstile 已配完(sitekey 进代码、secret 进环境变量),**站上第一条真实评论已发出并落库**,
  过滤器实测拦下「加微信…」并返回申诉指引。
- ✅ **长短经「七雄略 / 三国权」两卷分屏** —— 整卷即一篇(卷6 四万余字)、内部无任何标记,
  人工策展 38 个 `pieces` 区间。**坑**:piece 键原用 `6-1` 与该书既有的篇级白话键撞了,
  把引文校验池缩到单条 → check-data 报「引文非原文子串」,改用 `6-s1` 避开;
  `chapterParts.boundaries()` 原是 if/else,`poemTitles` 命中就 return,
  **同一本书的 pieces 会被无声吞掉**,已改成取并集。
- ✅ **章内 TOC 跳转** —— 侧栏当前章下展开它的诗题 / 条目,跨屏也能点。
- ✅ **逐页动态 OG meta** —— `functions/_middleware.js` 只对爬虫 UA 注入该页标题与摘要。
  观书 `/books/*` **有意不收**(隐藏入口)。
- ✅ **名句集** `/mingju` 746 句 + 今日一句。

## 4.5 已废弃(**别再捡回来**)

- ❌ **书页面小传加厚** —— owner 2026-08-02 拍板废掉。
  这项是**在 62 篇书级导读做完之前**记的,那时书页上只有 137 字确实薄。现在导读齐了,
  而书页上小传与「前世今生」入口条**紧挨着**,小传写的「谁写的·什么底本·怎么流传」
  正是导读展开讲的那几节。加厚只会变成导读的又一个缩写版,读者感受是同一件事说了两遍。
  > 若日后想在书页上补点什么,**换个题目**:页面上真正没人回答的是「这本从哪篇入手」——
  > 导读末尾有「从哪儿读起」一节,但那在 4000 字文章里面,页面上看不见。
  > 可把那节的推荐篇目提成书页上的可点药丸(数据现成,只是挪到看得见的地方)。

- ⚠️ **孟子章号体例** —— **我查证后判为不做,理由如下;owner 未表态,要做请推翻我**。
  TODO 原写「纯体例小事」,实际不是:① 现在的引用已是《孟子》· 梁惠王上 + 段号,
  citation 需求九成已满足;② 传统章号需约 **260 个章界**,而**站内没有权威可依**
  (朱子章句不在库);③ 自动识别不可靠 —— 实测「孟子对曰」是**章内应答**不是章首,
  梁惠王上传统 7 章、正则却命中 10 处。只能人工逐章界定,且无校验源。
  **不凭记忆造章界**(全站原文一律走管线)。

---

