# 观数扩书 · 2026-12(owner 12-11 定:列出的几本全加,网站 / 观象 App / 书桌都做好)

> 工作方式照老规矩:列全量 → 一路做成成品 → owner 统一 review。发版仍等 owner 开口。
> 分工(owner 定):**图一律 Codex**;其余 Claude 自己安排模型,也可派给 Codex;**Codex 周额度留 10% 余量(到 90% 停)**。

## 〇 · 书单与归属

| 书 | slug | 子体系 `system` | 底本 | 备注 |
|---|---|---|---|---|
| 《神峰通考》(命理正宗)明·张楠 | `shenfeng` | `bazi` | 维基文库「神峰通考」单页(今人点校录文,夹点校者括注,须逐条剔) | 病药说;批《渊海》《三命》——接三派镜头 |
| 《命理探原》民国·袁树珊(1916 初版;袁 1968 卒,版权已过) | `tanyuan` | `bazi` | 维基文库无,另寻;先定版本(初版 vs 增订版) | 观数凡例「民国以后一律不收」与现代评注闸要改口:本书单列豁免 |
| 《增删卜易》清·野鹤老人著、李文辉增删 | `zengshan` | `bushi`(卜筮) | 维基文库 32 子页(校对 25%、未排版,有现代「录入者言」须剔) | 六爻纳甲;复用易经站八宫纳甲引擎 |
| 《梅花易数》旧题宋·邵雍(明人编) | `meihua` | `bushi` | 维基文库 3 卷 | 复用易经站梅花引擎;真伪如实(托名) |
| 《紫微斗数全书》旧题陈希夷(明清间成书) | `ziwei` | `ziwei` | 维基文库 3 卷 + 全览 | 另一套体系(星曜);排盘引擎另议 |
| 《千里命稿》民国·韦千里 | `qianli` | `bazi` | owner 提供文件 | **私藏**:只给管理员读,正文不入仓库(已建通道,979c0c59);不做译注 |
| 《子平真诠》《渊海子平》 | — | — | — | 已有,全套已成,不动 |

铁律延伸:「研习不断命」→ 卜筮同守「研习不断卦」(原典断语、卦例照录照译;我方文字只讲书里怎么断、为什么这么断,不替人起卦断事),紫微同守。

## 一 · 每本书要做的层(网站 → App 自动带上 → 书桌)

1. **原文**:`scripts/corpus/mingli.config.mjs` 加书 → `fetch-corpus mingli` → 逐书 `git diff` 只许新增;第二见证本对校(非维基或今人录文的都要);现代评注 / 点校者文字剔净,观数「现代评注痕迹」闸加指纹
2. **书目**:`texts.json`(system / tier / era / attribution / caveat / brief / authorNote / sections / sectionUnit / art / howto / parts / lens)
3. **译注延**:`gen-zhuzi-wf.mjs` → workflow → `assemble-newtexts.mjs` → check-data(TIELU_MINGLI 扩卜筮 / 紫微)
4. **导读**:书级导读(SOP `docs/school-intro-standard.md` / `daodu-production-standard.md`);家级导读补两个子体系的来路
5. **白话**:`gen-baihua-wf.mjs` → assemble → check-data(长书精选、短书全铺,按观数先例)
6. **全站索引**:timeline / renwu(张楠、袁树珊、野鹤老人、李文辉;邵雍、陈抟已有或补)· `gen-book-sizes` · `gen-og-cards` · 版本流变(有站得住的流传线才做)· 概念索引 / concepts
7. **首页与交互**:观数首页按子体系分区(八字路径不动,加「卜筮」「紫微」两段);卜筮书挂易经站纳甲 / 梅花引擎做的 widget;紫微先做文本,命盘引擎另议
8. **App(观象)**:随网站内容走,发版时 `./ship-ios.sh`
9. **书桌**:核心包自动出;读法包(desk-study,Claude)· 概念卡 / 典故(desk-base)· 封面与插画(Codex)· 详注(Codex)
10. **图(Codex)**:目录页题头插图 `book-art`、书桌封面、白话 / 读法里需要的插画

## 一b · 书桌命理交互深度打磨(owner 12-11 追加)

> owner:「命理学这里很多东西其实可以用图形来表示,比如互动的、动画的效果,或者点一下能看到详情的那种……所以命理学所有典籍在书桌 App 里的打磨,你帮我深度优化」。范围 = 观数组**全部**典籍(现有九本 + 新五本),认真仔细打磨。

1. 审计 ✅:模拟器逐本走查 + 现有命理原生件盘点 + 对照网站观数交互件 → `docs/review/desk-mingli-audit-2026-12-11/`
2. 设计:`docs/desk-mingli-interactive-design.md` ✅(七条规矩、九件底座、命例盘 2.0、本章图、每本书的形、五批)
3. 实现分批:底座件(五行 / 干支盘 / 十二长生 / 合冲刑害 / 藏干十神 / 纳音 / 节气)→ 九本各自的件 → 新五本(六爻装卦、梅花体用、紫微十二宫)
4. 每批:DeskTests 执行数 = `func test` 数、模拟器截图走查、规则引擎与站内同一批夹具对拍

## 二 · 估算(粗,字数按维基页面大小估)

原文合计约 40 万字(神峰 ~13 万、探原 ~10 万、增删 ~10 万、梅花 ~4 万、紫微 ~5 万)。
译注延 ≈ 55 token/字 → 约 2200 万;白话(精选)约 1500–2500 万;导读 / 读法 / 概念约 500 万。合计约 4000–5500 万 token(Claude)。Codex:插画 + 封面 + 详注,按 1 点 ≈ 50–65 万 token 控在 90% 线内。

## 三 · 进度(12-11 晚)

- [x] 原文:神峰 136 / 增删 142(改劝学网本为底本,维基录文系录入者拼凑)/ 梅花 122 / 紫微 90 / 探原 83(殆知阁节本)
- [x] texts.json + 首页分区(诸家辨析 / 卜筮 / 紫微)+ 目录页字段(art / howto / parts)
- [x] 译注延:神峰 2745 段 · 增删 1992 段(装卦表 439 段不译)· 梅花 700 · 紫微 2026 · 探原 578;注疏 1.2 万余条
- [x] 书级导读五篇(SVG 实测通过)
- [x] 白话精选 137 章(神峰 30 / 增删 36 / 梅花 21 / 紫微 25 / 探原 25),538 图,0 坏引文
- [x] 时间轴(加「民国」带)/ 人物志(张楠、野鹤老人、袁树珊)/ 篇幅档 / 分享卡 / 题头图
- [x] check-data 导读序号闸改为先查本书再查同组(owner 12-12 点头);内容整批提交 27229345 并推送
- [x] 书桌(本地提交、未推):1 件库 aafa180d · 2 命例盘 2.0 b1048b7f · 3 本章图 / 段尾图 / 点线分层 / 背诵 / 自测 / 底座图 12991c49 · 4 各书的形 + 新五本并入组包 93654429 · 5a 增删卦例盘(439 表 99.3% 复现)+ 梅花起卦 08c22d64 · 5b 神峰驳论对照 + 探原起例 a0eefda3;DeskTests 287
- [ ] 书桌待做:紫微十二宫安星(从零立规则,12-14 重置后)· 各批「还粗糙」清单见各批汇报
- [x] 书桌插画(Codex):五本 583 张已导出 public/desk/v1/art/(梅花第 13、14 题头 12-12 由 Codex 重画为荷叶意象,8a14996e);Codex 87%
- [x] 详注(Codex,12-13):神峰 / 增删 / 梅花 / 紫微四本 52245 条已入库 de8bd37f(梅花 u007 核查撞模型满载、留起草版)
- [x] 命理探原详注(12-13 晚 owner 定由 Claude 补完):Codex 起草 47 + Sonnet 补起草 2,Opus 全量核查 49 单元,6483 条入库,核查改 144 处(2.2%,多为删拿不准的读音、改阴阳 / 生克说反处、去无据出处);梅花 u007 同批 Opus 补核
- [x] **12-13 晚上生产**(owner「补完上线」,放行 ALLOW_BUNDLED_CHANGE):网站 1.35.43(入口哈希核过,书桌清单 84 本含新五本)· 书桌 App 1.0.1 (202612131637) · 观象 App 1.35.43 (73),两个 App 都在 TestFlight、未送审
- [ ] 读法包(Claude)· 概念卡扩卜筮 / 紫微(要等探原详注齐、词表人审)
- [x] 千里命稿原文(12-13 owner 给 PDF):sf280.com 电子本,`private/mingli/qianli/convert.mjs` 转成 source.txt,32 章(序 + 上集 29 节 + 下集 2 节)4530 段;夹今人「沂水易士注」260 处(自带标记照留)、下集实例系后出《命学讲义新编》表式、「事业」节后半有未标今人增补、录入错字照录——都写进 meta 的 note。只在本机,上线要发一次网站
- 待 owner:命理探原要不要找 1916 初版扫描补全;神峰录入讹字另批订正

### 余下三项的估算(12-13 晚盘,等 owner 开口)

口径:Claude 周额度点按本周实测(命理探原详注那轮工作流 650 万 token ≈ 2 点,即 1 点 ≈ 300 万);书桌原生批次按第 5a / 5b 批实测(每批约 1.5 点)。

| 项 | 内容 | 谁 | 估 token | 估周额度点 |
|---|---|---|---|---|
| 读法包 · 新五本 | 命理类只跑书级一步(说明卡 / 结构),逐章件已机算(第 4 批做过各书的形);五本 × 一个代理 + 主会话收、改、接卜筮 / 紫微的分支、出网站读法页 | Claude | 150–300 万 | 0.5–1 |
| 紫微十二宫安星 · 书桌 | 卷二《安身命例》一章:安命身 → 五虎遁定宫干 → 纳音定五行局 → 局与日安紫微 → 南北斗十四主星 → 时系 / 月系 / 年系诸星与四化 → 长生 / 博士 / 大小限;约 30 条规则逐条挂原文 kw + 闸;Swift 引擎 + 单测(夹具用书中自举之例)+ 十二宫盘与分步界面 + 模拟器走查。只安星、不论命 | Claude(Opus 一大批) | 750–1200 万 | 2.5–4 |
| (可选)紫微 · 网站同款件 | JS 引擎 + widget + 与 Swift 同一批夹具对拍;概念卡里要写「可算」的紫微句子也靠它验 | Claude | 450–750 万 | 1.5–2.5 |
| 概念卡 · 卜筮 / 紫微 ① 词表 | 从 14 本详注备料(机算)→ 拟新增 60–75 个概念(六爻约 30、梅花约 10、紫微约 25–30)及前置关系;owner 过目后才写卡 | Claude 起草,owner 审 | 150–300 万 | 0.5–1 |
| 概念卡 ② 写卡 | 每张 Sonnet 起草 + Opus 核查(4.5–6.4 万 / 张),六爻可算句接现有八宫纳甲引擎验 | Claude | 270–480 万 | 1–2 |
| 发版 | 网站 + 书桌 App + 观象 App(千里命稿随网站一起上) | Claude | — | 0.2–0.3 |
| **合计** | 不含网站紫微 / 含 | | | **4.7–8.3 / 6.2–10.8** |

Codex 替代:概念卡写卡约 13 个 Codex 点(1 点 ≈ 35 万),词表约 1 点;Codex 到 90% 已停,12-19 21:04 重置。

### 12-13 晚 owner「自己直接做完,上线网站,打 TestFlight」——执行记录
- [x] 读法包新五本:study-codex H 类加五本 → `study-claude <书> shape prep` → 五个 Opus 代理写 shape → collect → book 步自动落空 → study-apply → 主会话通读转正 `scripts/authored/desk-study/<书>.json`(已提交)
- [x] 紫微安星网站版 d38ea931(规则 38 条,通行法 4 条:按局安紫微、天府、火铃顺数、大限起岁;歌诀核对土局「十居辰上」不合;魁钺「丙丁猪狗位」照书排钺在戌,待 owner 定)。原记:代理在做「规则表 `src/data/mingli/ziwei-anxing.json` + 引擎 `src/features/shared/ziwei/` + vitest + 夹具 `apps/desk/DeskTests/Fixtures/ziwei-fixtures.json`(脚本 `scripts/desk/study/derive-ziwei-fixtures.mjs`)+ 闸 `scripts/lib/check-ziwei-anxing.mjs` + 网站页 `/mingli/ziwei/anxing`」,本地提交不推;之后另起代理照引擎与夹具写书桌 Swift 版(ZiweiRules + 十二宫盘 + 分步 + DeskTests 对拍 + 模拟器走查,别用 iPad Pro 11)
- [ ] 概念卡(12-13 深夜 owner「先停,不起新批」时停在这里):词表已审定合并 → `scripts/.desk-concepts/mingli/table.json` 272 个(原 207 + 增补 65:六爻 28、梅花 6、紫微 28、八字 3;旧表备份 `table.r1.json`;terms 已按 --top 4000 重备)。**下一步**从 `concepts-claude mingli prep` 起。原记:`concepts-prep mingli --top 600` 已重跑(旧 terms / table 备份为 `*.r1.json`);增补词表代理读 `scripts/.desk-concepts/mingli/add/in.json` 写 `add/out.json` → 主会话审 → 与 table.json 合并(existing 在前过 `sanitizeTable`)→ `concepts-claude mingli prep`(只备未核过的新卡)→ Workflow `scripts/desk/concepts-wf.js` → collect → `concepts-apply mingli`
- [ ] 发版:`ALLOW_BUNDLED_CHANGE=1 scripts/desk/notes-release.sh`(若内置六本包又变)→ `apps/desk/ship.sh` → `./ship-ios.sh`;千里命稿随网站上(build 时 build-private-assets 自动出)

### 12-13 深夜停后的剩余(owner 叫停时列)
| 项 | 估 token | 周额度点 |
|---|---|---|
| 概念卡写卡 65 张(Sonnet 起草 + Opus 核查 → collect → apply) | 290–420 万 | 1–1.5 |
| 书桌紫微 Swift 版(移植引擎 + 十二宫盘 / 分步 + 606 例对拍 + 挂第 57 章 + 模拟器走查) | 450–750 万 | 1.5–2.5 |
| 网站紫微页小修(回放中改日子、深色高亮、夹具瘦身、design-v24 补说明) | 60–120 万 | 0.2–0.4 |
| 发版(网站 + 书桌 + 观象 TestFlight,千里命稿随网站) | — | 0.2–0.3 |
| 合计 | | 2.9–4.7 |

### 12-13 深夜 owner「都做完,上线网站,书桌 App 打 TestFlight」(观象 App 这次不打)——在跑
- 概念卡写卡:Workflow `concepts-wf.js`(args `{argsFile: scripts/.desk-concepts/mingli/claude/args.json}`)58 张(7 张无原文段不做:liuyaoyongshen dongyaojihao liuyaojintui taiyangziwei taiyinziwei qishaziwei wuxingju)→ 完成后 `concepts-claude mingli collect` → `concepts-apply mingli` → check-data → 提交
- 书桌紫微 Swift:代理在做(ZiweiRules / ZiweiKit / 606 例对拍 / 夹具瘦身 / 第 57 章入口),本地提交不推
- 网站紫微页小修:代理在做(回放中改日子、深色高亮、design-v24 补节)
- 都回来后:`ALLOW_BUNDLED_CHANGE` 视闸而定(内置六本若未变不必带)跑 `scripts/desk/notes-release.sh` → `apps/desk/ship.sh`;魁钺照书留着(owner 未回)
- [x] 12-13 晚第二轮上线:读法包新五本、概念卡 +58(mingli 265 张;7 个无原文段不写)、紫微十二宫安星(网站 `/mingli/ziwei/anxing` + 书桌原生 606/606 对拍)→ 网站 1.35.44(入口 index-DKx-31vw.js)· 书桌 1.0.1 (202612132005) VALID 进内部测试组;观象 App 这轮按 owner 未打包;千里命稿随网站上(管理员可读)
- 待 owner:魁钺「丙丁猪狗位」照书排钺在戌(他本作酉,疑讹);土局「十居辰上」与算法不合;书桌 iPhone 半屏盘只露上半截、杂星字小
- 12-13 深夜 owner「两处粗糙排个打磨方案、加进 Todo、后面的活带 token 展开」→ 已并入 `docs/todo.md`「〇b · 观数扩书收尾」(A 书桌紫微打磨 / B 小件 / C 未做的层 / D 白话全铺只列),本文件此后只记执行流水
- [x] 12-14 owner「ABC 全开」第三轮上线(网站 1.35.45):
  - 神峰通考录入讹字 548 处据本书内证改正(找错 + 独立复核两道代理,清单 `scripts/corpus/shenfeng-typos.json`,下游锚注 / 详注 / 白话 / 导读 / 衍义 / 书桌辟谬同步,约 600 处讹字说明改写)
  - 家级导读分支机制 `school-<支>.json` → `/mingli/school/bushi`「卦从书里走出来以后」、`/mingli/school/ziwei`「这张盘是用旧零件拼起来的」(各经独立事实核对,改 24 / 15 处)
  - 紫微安星:魁钺「他本」开关(默认照本书)、土局「十居辰上」与算法不合的交代(网站 + 书桌同步,闸加三项);书桌手机整张打开 / 回放条钉底 / 杂星一层 / 四行等高
  - 概念卡 +7(mingli 272)、命理探原版本流变
  - 未做:命理探原补全(缺 1916 底本,须 owner 取得扫描)
