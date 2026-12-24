# 观象 · 唯一 TODO

> **这是全站唯一的待办清单。** 后续所有进度更新只改这一份 —— 别再新开 TODO 文档。
> 其他 `docs/*.md` 只负责「**怎么做**」(作业标准、设计稿、上架文案),不负责「**还剩什么**」。
> 哪份管什么见 §六 文档地图。
>
> **别信本文的数字**(会过时)—— 先跑 §0 的脚本对现状。
> 最后通盘整理:**2026-12-07**(顶上「当前待办」重理,只剩没做完的;上一版搬去归档)。更早的整理记录见归档。

---

## ▶ 当前待办(2026-12-07 上午发版后重理:只列没做完的;12-06 深夜那一版连同 12-06 深夜至 12-07 上午的现场流水原样搬到 `todo-archive.md`「2026-12-06 深夜重理的当前待办」)

**现状(12-07 上午核过)**
- 网站 **v1.35.42** 在线(入口哈希核过;D1 迁移 0009 `user_data.sync_meta` 已上远端)。此前做完的全部上线:读法 79 / 79(第二轮 22 本由 Claude 起草、通读、走查)、导读事实核查约 800 处、原文订正、温故入云 `reviews`、同步增量回传。
- 观象 App:在售 **1.35.40 (71)**;**1.35.42 (72) 在 TestFlight**,没送审。
- 观象 · 书桌:在售 **1.0.0**;**1.0.1 (202612070704) 在 TestFlight**(温故、一级导航、温习入云、增量同步、译文卡、性能与走查全部修复),没送审。
- 额度:Claude 周额度约 81%(12-07 17:00 重置;红线 95%,owner 12-07 定,沿用);Codex 到 90% 已停,**12-10 约 15:46 重置**。

- **12-07 下午至晚(owner「红线取消、一直跑」)做完、未发版**:读法第二轮转正后的两轮真数据走查(网站 531 页 × 4 外形、书桌 79 本)与全部修正;书桌手势(`docs/desk-gestures.md`)、观书交互打磨(`docs/books-interaction-polish.md`)、温故二期;网站背诵 / 自测 / 筛读 / 分行读 / 摊开,`drillRecs` 入云(网站 + 书桌,诗经按首成卡);译文疑误 1056 条(改 773)+ 5 块整块错位挪回;古文观止换标层 117 篇;宋词补小序 17 首;琵琶行课本版;三命纳音合段;墨子回声段、菜根谭编号段、知北游英文注、乾文言「乾乎」;全站用字(乾→干、异体、鬬、︰、延伸半角 1.1 万处);管线重抓逐字复现;测试稳定。npm test 1207、DeskTests 226 全过。**发版顺序**:网站(含 functions:reviews、drillRecs、增量同步)→ 书桌 → 观象 App;D1 无新迁移。
- **这一轮留下的**:观书封面排法要服务端书目带 `coverStyle`(D1 迁移 + 重传书架,动线上,等 owner);网站要不要接划线 / 札记;围炉夜话约 16 句断段(合段不无损,只记);菜根谭几处疑录入错(无旁证);商君书白话 11 张图「彊」已改「强」(12-16 7b1b79b2);《河中石兽》不换(不在现行统编版);菜根谭段号前移致读者旧阅读位置错一段(无法迁移)。

### 〇f · 12-23 大工程(owner 12-23 晚放行,全开;Codex 留 5%、Claude 跑到完,先榨干 Codex)

| | 事 | 谁 | 怎么跑 / 状态 |
|---|---|---|---|
| A | 全站译文 / 锚注 / 延伸独立核查(90 本 296 万字、1446 单元;命理探原已核过除外) | Codex gpt-6.3-astra high → Claude 审提案再改真源 | `scripts/desk/jobs/site-check.mjs`(prep / run / report);守跑 `keep.sh site-check 14`;12-23 21:31 起。12-27 09:17 Codex 重置,没跑完的接着跑 |
| B | 观数新五本白话复核 649 章 | Claude(`baihua-review-*`,批名 ml1223) | 12-23 21:33 起,跑完 `baihua-review-apply.mjs ml1223 <.output>` |
| C | 新书五部:礼记选 · 抱朴子内篇 · 管子选 · 百喻经 · 象山语录 | 底本 + 译注延 Claude;详注、白话 Codex | 底本已接(分支 `worktree-agent-a183a2b40add3383c`,5dd346d4;礼记 24 篇 / 百喻经 98 则 / 象山 7 录 / 管子 23 篇 / 抱朴子 20 卷),两个 App 打完包后合并;定:百喻经一则一章、三处缺文留缺;礼记不收缁衣(源页是竹简异文);象山先断句再译;未译完前 status=pending。下一步译注延 |
| D | 新组:蒙学(三字经 百家姓 千字文 弟子规 增广贤文 声律启蒙 笠翁对韵 幼学琼林 龙文鞭影)先做;史(史记 / 通鉴选篇)随后 | 同上 | 蒙学底本与外壳已接(分支 `worktree-agent-aef46d896363d43a9`,421e853b;九部 145 章 2366 段 4.8 万字,`portalHidden`);定:三字经用长本、后加句在延伸注明;龙文鞭影脱句照缺;增广贤文不并段。合并后做译注延,做齐再放出;撰人小传译前要核 |
| E / F | 三命通会白话补满 339 章 + 难经 81 章(owner 12-23 放行,原封关) | Claude(Codex 一个窗口连 A 都跑不完:1 点≈33 万 token,A 要约 106 点) | 样稿 3 篇(Codex)已收在 `baihua-codex/out`;其余 417 篇排在 B 之后:`Workflow scripts/.baihua-opus-wf.js` → `baihua-codex.mjs opus-check` → `collect` → `assemble-baihua` → `mark`。三命短格另设短档 |
| 抽检 | 段旨 926 条错 26(命理 3%、其余 1%)已改;逐句译文 3527 句错 5 | Codex | `jobs/qc-recheck.mjs` 复查命理段旨 1.5 万条 + 可疑切点 1561 处,跑完 apply |
| 12-23 深夜进度 | — | — | **两个 App 已送审**(观象 1.35.48 build 76、书桌 1.0.1 build 202612232155,均 WAITING_FOR_REVIEW,过审自动上架;备注与商店描述照实写了起卦 / 排盘 / 安星);**B 已合并**(649 章改 543 章 3055 处,站内译文疑误 256 条在 `docs/baihua-review-ml1223-2026-12-23.md` 末,待核改);**命理段旨复查已合并**(约 2600 条);**新书五部与蒙学九部底本已合入 main**(未译完不上架、不进书桌);6 张封面维持现用、9 张来路题图已选定;全站介绍文案理过一遍。以上网站侧**未发生产**。E / F 在跑:workflow wf_65b479f0-2d0(`scripts/.baihua-opus-wf.js`) |
| **发版口径** | owner 12-23 深夜:**全做完才发一版**,中途不发网站 / 内容包 / 新包 | — | 盘点(按数据数):旧 85 部译注延、详注、导读无缺(无译的段都是诗题 / 篇题 / 干支表);白话缺 三命 339 + 难经 81(在写);新 14 部(新书五部 + 蒙学九部)译注延 4793 段、详注、白话、导读、读法、题图、时间轴 / 人物志全缺;段旨薄:近思录 颜氏家训 孟子 围炉夜话 小窗幽记 元曲选(诗经是一首一句、本草经定过不做) |
| **Codex 到线后** | owner 12-23 深夜:Codex 到 95% 停,**剩下的一律由 Claude 接着做,不等 12-27 重置**;Claude 周额度跑到用完为止,打满后告诉 owner,他手里有一次重置可点 | Claude | A 没核完的单元:`site-check.mjs claude-prep` → Workflow `scripts/.site-check-claude-wf.js` → `claude-check`(同一套题目与校验,收进同一个 out/);原派给 Codex 的新 14 部详注、段旨补薄也归 Claude。工作流仍一次一个,接在白话之后 |
| **G 书桌命理交互打磨** | owner 12-23 深夜:单开一条线,把书桌 App 里命理学的交互深度打磨一下 | Claude(独立代理,隔离工作树) | 先真机式走一遍现状,再按书补深、把各件连起来;产出 `docs/desk-mingli-depth-2026-12.md`;合并后随这一版一起发 |
| **夜间接力(12-24 凌晨,owner 去睡,「不要卡住,争取用完」)** | owner 12-23 23:52 让 Claude 并发拉高:**两三个工作流并行**(单个上限 16),出现服务端限流就退回一个;前一个完立刻接下一个,中途不发版、不等 owner | Claude | ① 白话 wf_65b479f0-2d0 收尾:`baihua-codex.mjs opus-check` → `collect` → `assemble-baihua` → `mark` → check-data,抽读两篇再提交;② 新 14 部译注 三份脚本 `.new5a`(礼记 百喻经 象山,wf_3a77dba4-10c)/ `.meng`(wf_ef9ad361-adb)/ `.new5b`(管子 抱朴子,wf_d2939410-8ff)`-translate-wf.js`,三份都已起。**礼记 / 百喻经 / 象山(065bb407)、管子 / 抱朴子(87dd22ce)与蒙学九部(977d7084)全部装配提交,14 部译注延收官**;五部的白话 172 篇已起 wf_69c79ca8-1e1(`BAIHUA_JOB=baihua-new BAIHUA_BOOKS=liji,baiyujing,xiangshan,guanzi,baopuzi` 跑 `baihua-codex.mjs opus-check` → collect → assemble-baihua → mark;蒙学 145 篇另起一批,`BAIHUA_JOB=baihua-meng BAIHUA_BOOKS=<九部 slug>`,脚本 scripts/.baihua-meng-wf.js,wf_463411c3-b4c);五部详注 240 单元已起 wf_62b3d530-599(收:逐本 `notes-check` → `notes-apply.mjs`);蒙学九部详注 58 单元已起 wf_88542387-782;14 部导读已起(`scripts/desk/jobs/daodu14-wf.js`,产物 scripts/.desk-jobs/daodu14/<slug>.json,收:逐部 check-daodu-draft → 拷进 src/data/<组>/daodu/ → check-data);其余两份照做:`assemble-newtexts.mjs <.output>` → `normalize-new-quotes.mjs 组/书…` → `fetch-corpus.mjs <组>`(抱朴子走 fetch-dao;维基缓存已并入主目录,不用联网)→ check-data → 提交,共 173 份→ `assemble-newtexts.mjs` → 重跑 fetch(象山 xin-punct、baopuzi 走 fetch-dao)→ check-data;③ 接手核查(Codex 00:08 停在 95%,核完 823/1446;余 623 单元 wf_9eb7abe6-75f 已起)`site-check.mjs claude-prep` → `scripts/.site-check-claude-wf.js` → `claude-check`;④ 审提案(**首批 76 本已审完落站 1de979b3**,③ 已全部收齐(1446/1446);命理 13 本 + 素问 2626 条分 88 片 b2 已审完落站;滴天髓失效校语已清零;256 条疑误 + 己巳误字并成 `yiwu.mjs` 16 片已起(收:`yiwu.mjs apply --dry` → apply → site-check-audit verify → check-data);代理报的底本疑字在 docs/site-check-audit-notes-2026-12-24.md):首批 76 本 9645 条已分 279 片(b1),等译注腾出并发即起 `site-check-audit-wf.js` args {dir: …/site-check/audit, batch: 'b1', n: 279};命理十三本与素问等 ③ 完再 prep;⑤ 新 14 部白话、详注、导读、读法;⑥ 256 条疑误、段旨补薄。命理图代理交活后:主会话再逐类抽核「图意与原文一致」再合并(画法 owner 已认可)。额度打满就停在断点,等 owner 点重置后 resume |
| 12-24 01 时 | 全站核查两批(12271 条提案)与零碎疑误全部落站;译文 / 锚注 / 白话引文 / 详注标点归正(`scripts/widen-translations-punct.mjs --write`,新内容合并后各跑一次);蒙学详注已并;导读八部已入站 | Claude | **读法**:`study14-wf.js`,头八部 wf_fd09d810-8c4(礼记 管子 抱朴子 象山 百家姓 千字文 增广 幼学),第二批五部 wf_99f2bfea-feb(百喻经 三字经 弟子规 笠翁对韵 龙文鞭影;导读已入站),**只剩声律启蒙**等导读核完再入站、起读法;命令都要带 `DESK_INCLUDE_HIDDEN=1`(先 `DESK_INCLUDE_HIDDEN=1 node scripts/build-desk-packs.mjs` 出本地包,**发布前必须不带它重打**);产物在 `scripts/.desk-study/_staged/`,审后拷进 `scripts/authored/desk-study/`。段旨补薄 1964 段已入库。**命理图**:分支 `worktree-agent-addf576aedd7d1bfa` 未合并,主会话抽核 56 张 + 机器核 731 条线,定改两处——穷通 1·8「折到中间」tilt 改 0.5(「高」沉下去了)、滴天髓 7·29 丙→甲的线加 `t:"焚"`;弯引号 96 处归正;全量独立复核已完(241 条:134 错 / 107 存疑),**已交回代理 addf576aedd7d1bfa 逐条裁、改、重渲**,它交工后主会话再抽核 → 合并;意见在 `/private/tmp/claude-501/s/856634131729/scratchpad/tu-review/out/NN.json`(id = 书#真源下标),逐条看过再改 → `check-desk-study` → 合并(注意 ReaderModel / ChapterLayout 的回位改动影响全部书)→ 重出 `mingli-tu-doc` |
| 12-24 11:00 | 新 14 部译注独立核查落 83 条;《传习录》余下 62 条白话写完、站外史实核改 19 处(三卷 967 段逐条都有讲读,共 96 条);五音「徵」误作「征」全站归正(原文 44 处,规则进 `scripts/lib/char-forms.mjs`);书桌逐句对照再补 22 段(三命 5 段年柱 / 月柱两串合译,配不了,退回整段译文)。白话图图注点了「朱色 / 红框」的改用真朱红(`reader/figureZhu.js`)。**已发**:网站 1.35.49 + 书桌内容包上生产;TestFlight 观象 1.35.49 (77)、书桌 1.0.2 (202612241107)。App Store 已上架 观象 1.35.48、书桌 1.0.1。新 14 部题图、分享卡等 Codex 12-27 09:17 |
| 审 A 的提案 | 每本核完即审 | Claude | `site-check-audit.mjs prep` → `site-check-audit-wf.js` → `check` → `apply --dry` → `apply` → `verify` |
| 1–7 | **12-23 晚:网站 v1.35.48 已上线**(D1 迁移 0010、153 本封面排法一并);两个 TestFlight 在打;**送审前要 owner 点头**:旧审核备注说「没有占卜 / 排盘」不属实(推演工作台、八字排盘台、紫微安星),新备注已照实写并更正,书桌商店描述也要改。原列:发版 · 抽检段旨与逐句译文 · 易经卦页划线 · 分行读划线 · 周易 6 条站外引文 · 两个 App 送审 · 观书封面排法 | Claude | 先抽检再发版;送审在发版之后 |

安卓 APK 仍等 keystore。观书不做「一本书一种读法」(同日定)。

### 〇e · 12-20 已做完:沉浸阅读内容补齐 + 网站划线札记(待发版)

- 段旨 19 本 16722 条(e63f1804,本草经 FORCE_OFF 不写);逐句译文切点 72 本 2997 段(ebf082a4,8 段句子对不上留整段);工具 `scripts/desk/gist-fill.mjs` / `zen-align.mjs`。
- 网站划线与札记(0a6d48a2):读经页选字划线 / 批注、`/zhaji` 札记页,与书桌同一份 `highlights`。没做:易经卦页内划线;「分行读」下不可划。观象 App 随网站,下次 TestFlight 带上。
- 观数译文缺口核过无真缺口;小尾巴已在 c8e4c053 做过,只补隐语表出处列表居中。
- **待 owner 开口发版**:网站 + 观象 TF + 书桌 TF(随包 6 本核心包因段旨 / ta 变了,发书桌要 `ALLOW_BUNDLED_CHANGE=1`)。

### 〇c · 12-14 理过的总账(12-14 晚重理)(带 token;口径:Claude 周额度 1 点 ≈ 300 万 token,Codex 1 点 ≈ 50–65 万)

> 下面是 〇b / 〇 / 一 三节去掉已做完的之后的合账,细节仍看各节原文。已划掉的旧账:drillRecs 入云(网站部分已随 1.35.44/45 上线,书桌未接、按原计划不急);
> Codex 队列其实**没起来**(`scripts/.desk-jobs/cq.log` 停在 12-07「等到 12-10 16:05」,两个任务目录都没有产物)。

| # | 事 | 估算 | 状态 |
|---|---|---|---|
| 1a | 命理探原 1937 本全量转录 + 二录 + 裁定(310 页) | 实耗 2176 万(周额度 78%→93%,约 15 点) | **12-14 已成**:定稿 310 页、汉字 111567、存疑 275、□ 6;对出差异 2306 处,改 362、未决 211,记节本讹误 918 条;产物 `private/mingli/tanyuan/1937/{final,adj,A,B}/`(gitignore) |
| 1b | 命理探原换底本(159 篇):结构挪层 fad38238/9fc88fbc/dfcde308 · 补新式标点 318d5656 · 新增 81 篇译注延 122bc257 · 旧篇译文补修 283 段 60c09203 · 新增篇筛读路径 + 起例引文对回 3d106bf9 · 延伸旧字形 2287216a | 实耗约 1100 万 | **12-14 已成**;详注 159 篇补齐 50308ae1(Codex 起草 41 单元到 97% 被守卫停,余 19 单元 Claude 起草,60 单元 opus 全核,新增 8654 条);网站读法页「歌诀」背诵 12-16 改为 32 条(7b1b79b2) |
| 2 | ~~神峰存疑二审~~ | — | **12-14 已做**(348c9a03,+25 处,合计 572;已上 1.35.46) |
| 3 | ~~紫微魁钺默认改酉~~ | — | **12-14 已做**(7a401dbc,已上 1.35.46) |
| 4 | ~~书桌紫微两处小粗糙~~ | — | **12-14 已做**(7a401dbc);书桌 TestFlight 未打 |
| 5–7、9 | ~~古文顿号 / 三命纳音 / 小尾巴 / 网站读法六样~~ | — | 都是 12-07 已做的旧账 |
| 8 | 两个 App 送审:更新说明 + 书桌商店截图重拍 | 150–300 万(0.5–1 点) | 等 owner 真机看完 |
| 10 | ~~Codex:宋词补小序 / 站内译文疑误~~ | — | **12-07 已由 Claude 做完**(c954dcda 补 17 首,余 3 首各本不载序;译文疑误按组核改 f4792db8…0fbb87dd);Codex 定时已撤 |
| 11a | 白话 神峰通考 缺 106 章(原文 8.4 万字) | 实耗约 2600 万 | **12-14 已成**(136/136) |
| 11b | 白话 增删卜易 缺 106 章(7.1 万字) | 实耗约 2600 万 | **12-14 已成**(142/142) |
| 11c | 白话 梅花易数 缺 101 章(2.7 万字) | 实耗约 2400 万 | **12-14 已成**(122/122) |
| 11d | 白话 命理探原缺 74 篇(紫微斗数全书 **12-16 已铺满 90/90**;均由 Codex 写,owner 12-16 拍板) | Opus 代理一章一个,约 17–20 万 token / 章 | 12-16 一夜:紫微 52 章 + 探原 81 篇入库(探原 85/159),Codex 到 90% 线停。**12-16 晚 owner 改由 Opus 写完余下 74 篇,全书 159/159(f4207935),周额度 45%→约 52%**。(原 Codex 续跑办法留作参考:`rm scripts/.cache/codex-guard-stopped`,起守卫 `nohup bash scripts/desk/codex-quota.sh --guard 90 >> scripts/.desk-jobs/guard.log 2>&1 &`,再 `CODEX_MODEL=gpt-6-astra CODEX_EFFORT=xhigh CODEX_TIMEOUT_MIN=45 CODEX_QUOTA_LINE=90 nohup node scripts/desk/jobs/baihua-codex.mjs run --concurrency 2 > scripts/.desk-jobs/baihua-codex/run.log 2>&1 &`(跳过已有 out/,不必重 prep;第 76 篇被守卫中途停,会重写)。每批 `stats` → 渲染查图(`scripts/.desk-jobs/baihua-trial/render.mjs`)→ 抽读 → `collect tanyuan` → `assemble-baihua.mjs` → `mark` → check-data → commit) |
| 11e | 白话 命理探原 换底本后约 150 篇(已有 25 篇要按新底本复核) | 约 4000 万 | **12-16 已成**(随 11d 全书 159/159) |
| 12 | 命理探原整本 Codex 独立核查提案待审(12-15) **12-16 已审已落**(f4207935:采纳全部「改」、拒 4 条、9 处删节本旧句删除,存疑 41 条不改;决定 `scripts/.desk-jobs/tanyuan-check/decisions.json`) | 审:Claude 主会话约 0.3–0.5 点 | Codex 已跑完(`scripts/desk/jobs/tanyuan-check.mjs`,76 单元约 200 万 token):改 297 · 存疑 41(译文 195 / 锚注 102 / 延伸 41),报告 `scripts/.desk-jobs/tanyuan-check/report.md`;试跑两单元抓到真错(序「醉醒」指醉醒子)。周额度 40% 线停审,12-21 重置后逐条审 → 译文改 `scripts/authored/mingli-translations.json` + fetch-corpus mingli(只许 tanyuan translation 变)、锚注改 `zhushi-anchored/tanyuan.json`、延伸改 `yanyi.json` → check-data |
| 13 | ~~观数新五本典故~~ | — | **12-15 已做**(4b19218b:Codex 归并 + 写故事 + 复核,主会话审改;新 34 条、旧卡挂用处 6 处,a367–a400;新五本有了典故页) |
| 12-24 01:16 | 新五部白话 172、蒙学白话 145、导读 14 部、读法 13 部(差声律启蒙 wf_b56b7a09-8ea)、六本段旨、时间轴、人物志 12 人**都已入库**。在跑:三命白话 wf_65b479f0-2d0、新五部详注 wf_62b3d530-599、**新书白话站外史实核查 wf_b9b3389e-1b2**(58 片,产物 `scripts/.desk-jobs/facts/out/`,收完 `node scripts/desk/jobs/facts.mjs apply` 先 dry 看落空、抽读、再 `--write`)、命理图代理按 241 条改图。之后:详注逐书 `notes-apply` → 五部 status 改 done、蒙学 partial 改 done 并删 portalHidden、reading-home 补礼记 / 百喻经 / 管子 / 抱朴子、GROUP_ORDER 加 meng、gen-book-sizes、名句、og 卡;题图等 Codex。本地 `public/desk/v1` 是带隐藏书打的包,zhajiMap.test 因此有 1 条失败,上架后重打即好 |
| 12-24 01:40 | 已入库:命理图 1012 张合并、新书史实核改 214 处、译注疑误裁定 114 条、三命白话。在跑:三命 / 难经史实核查 wf_25dadbff-4f6(`FACTS_JOB=facts-2`)、**加做**老书史实核查 365 篇 wf_cbb93fad-324(`FACTS_JOB=facts-3`,args `{n:83,job:"facts-3"}`;易经 道德经 四书 庄子 孙子 心经 金刚经 坛经 传习录 古文课本)。收完各自 dry → 过目 → `--write` → check-data → 提交。之后:题图与分享卡(Codex,12-27 09:17 恢复)、总验收、发一版 | Claude | 额度打满就停,告诉 owner 点重置,再用 resumeFromRunId 续 |
| 12-24 01:50 | 已入库:三命 / 难经史实 349 处(7ad117a7)、「覆」误转「复」根治、白话图记录补 38 张(`scripts/desk/figs-rekey.mjs <旧提交> --write`:**白话图里改过字之后都要跑一次**)。在跑:老书史实 wf_cbb93fad-324(`FACTS_JOB=facts-3`,83 片)、古文观止史实 wf_2de7cb85-e2f(`FACTS_JOB=facts-4`,45 片)、**书桌 App 直接画白话原图**(隔离工作树代理;6959 张没有 desk-figs 记录的图此前只显示图注)。史实批收完:dry → 过目 → `--write` → `figs-rekey` → check-data → 提交;合并图代理后重出包、跑全套单测。根目录 q.mjs / s.mjs 是核查代理落下的,全部跑完后删 | Claude | 同上 |
| 12-24 02:15 | 已入库:老书史实 809 处(ac068b11)、论语四处与墓门一处改回通行本(ac057cfe)。在跑:古文观止史实 wf_2de7cb85-e2f(`FACTS_JOB=facts-4`)、唐诗三百首史实 wf_8addf679-d59(`FACTS_JOB=facts-5`,64 片;额度打满就等 owner 重置后续跑)、书桌画白话原图(代理)、金刚经底本名目核定(代理,改 fo 目录,主会话验后提交)。之后:总验收 → 等 owner 早上定「等题图还是先发」 | Claude | 同上 |
| 12-24 02:20 | 站外史实核查全部落库:三命 / 难经 349、老书 809、古文观止 332、唐诗 1148 处;金刚经底本说明改成实情(01e9d47d)。唐诗手改尾巴已收(白话 176 处、字词注 16、详注 17 条、译文 1 句)。在跑:书桌画白话原图已合并(fa06a3fa;放大页的手感要真机看)。之后:重出包 → 全套单测与构建 → 等 owner 定「等题图还是先发」。宋词、元曲 1610 处已收(0ebf447b),手改尾巴 479 处也收了。荀子、列子 118 处与尾巴已收,史实核查这一轮到此为止。韩非 / 墨 / 战国策 / 鬼谷的尾巴也收了(白话 64、注 11、详注 31、延伸 22、译文 4)。**留下轮**:四部延伸里约百章「陈奇猷 / 王先慎 / 孙诒让 / 许富宏……考辨甚详」一类套话没有坐实(清点:韩 / 墨 / 荀 / 商君书 / 鬼谷延伸 248 句已清,只剩核到依据的 15 句;文库《墨子閒詁》只有白文、无孙注,王先慎《集解》文库没有)。同五部书的注 / 详注 / 白话 135 处也清了(fb36dbf1)。总验收:校验、出包、读法 / 组包回查、vitest 1384、正式构建、坏链都已过,书桌单测 iPhone / iPad 各 337 过。额度还有余,又接一批史实核查:商君书、慎子、尹文子、吴子、司马法、尉缭子、三略、问对 71 篇,wf_d6435a7b-6cb(`FACTS_JOB=facts-11`,17 片)报 210 处已落,尾巴也收了;兵书延伸里归给施子美 / 曹操等的135 句也清了(依据文库《十一家注孫子》《孫子略解》);04a71db9 之后已再出包、整套复验全过。再接六韬 60 篇,报 156 处已落(facts-13),尾巴也收了,包已重出、整套复验。**owner 12-24 08:40 定**:尉缭子换四库全书本、六韬 48 补一问一答、余下没写的白话(中医除外,含先前定过不做的)这一轮全做,Claude 周额度 **60%** 为线。① 尉缭子 / 六韬:**已合并**(尉缭子 20 篇 4747 字 → 24 篇 9219 字,多伍制令 / 分塞令 / 束伍令 / 经卒令;六韬 48 补 50 字;各层同步);② 白话 45 篇(长短经 6-2…6-35、7-2…7-5,篇键由 `6-s1` 改成接在 6-1 后的数字;五行大义 7 章段目短篇):wf_69761f7b-a8e(`scripts/.baihua-rest-wf.js`,`BAIHUA_JOB=baihua-rest BAIHUA_BOOKS=changduanjing,wuxingdayi`),写完 `baihua-codex.mjs opus-check` → `collect` → `assemble-baihua` → `mark` → check-data → 抽读 → 再过一遍史实核查。**45 篇已入库**(a2081493),史实核查已落 79 处(facts-18)。12-24 08:30 owner 重置额度后接着开:余下没查过的 1409 篇全部开跑,四批并行——14 道佛与新书余篇 52 片(**已落 469 处**,尾巴收了) · 15 谋略中医 51 片(**已落 905 处**,尾巴收了;长短经原书《文上》才是卷一,站内把序算第 1,页面单位改成不冒充卷数) · 16 子平一系 86 片 wf_6c052ed9-b7a (**已落 1101 处**,尾巴收了)· 17 观数其余 120 片(**已落 941 处**,尾巴收了)(`FACTS_JOB=facts-14…17`,用 facts2-wf.js);落完再出包、整套复验。再接孝经、颜氏、近思录 52 篇,报 171 处已落,尾巴也收了;近思录底本两处误字(刑恕→邢恕、淳初到→焞初到)核到四库本与茅星来集注,走 inlineFixes 改正。**已换四库足本(12-24)**:尉缭子旧底本(文库「全覽」)是节文,战威 / 攻权 / 治本 / 战权 / 勒卒令 / 将令等篇都有删节,文库另有四库全书本可换,换则要补译注、详注与白话。诗经国风 531 处已收(1fa25011),雅颂 556 处已收,两批的尾巴也收了(白话 216 处、注 6、详注 8、延伸 2)。韩非子、墨子、战国策、鬼谷子 429 处已收,尾巴也收了。**12-24 上午收口**:① 全站白话的站外史实已查遍;② 底本疑误按见证本归正——谋略中医 12、滴天髓穷通真诠 7、三命神峰渊海 21、梅花 12、增删 13 与今人掺入的白话 7 处(文富堂藏板本)、探原对 1937 扫描页改转录错 48 与印本误字 63、李虚中 / 珞琭子 / 玉照 9,依据都在各书 inlineFixes 与 SOURCES.md;③ 尉缭子换本后另派代理复核,改 24 条;④ 书桌沉浸阅读的逐句切点:`zen-align.mjs remap`(新命令,译文小改后把旧切点挪过去)挪好 1104 段,wf_044904bf-5d7 补切 537 段,27 段原文译文对不上句、保持整段译文。译文改过以后先跑 `remap`,剩下的再 `prep`。**留下轮**:真诠第 7 章与探原 138 章的多出句、渊海 65 / 66 分章、黄庭第 4 章首句疑衍、紫微斗数无见证本、元曲补张可久《卖花声·怀古》、新 14 部译注的独立核查、史部立项 | Claude | 同上 |

白话现状(12-14 核):除新五本外,全站白话只缺两处,都是定过的——三命通会精选 75 篇(定稿即精选)、五行大义 41/48(跳过 7 个表 / 段目章)、难经封关。
**合计**:在跑 + 必做的 1a、1b、8 ≈ 12–13 点;之后白话 11 分批铺、每周拉到 95% 为止(owner 12-14 定);本周额度 79%,12-14 17:00 重置,1a 跨重置跑完。
**不花 token、等 owner 的**:真机看两个 TestFlight 包;挑图(6 张封面 + 36 张来路题图);抽看概念卡 / 典故 / 读法;六张读法卡;Apple 登录三个 secret;琵琶行课本页图。

### 〇d · 命理探原换 1937 订正本(12-14 owner 定:开跑,额度到 95% 为线)

- 扫描:`private/mingli/tanyuan/mingli-tanyuan-1937-nlc.pdf`(国图 NLC 扫描,321 页,民国二十六年星相研究社订正本;gitignore)。
- 试转产物 `scripts/sources/mingli/tanyuan-1937/`:`toc.json`(182 条,含页码与节本篇号对应)、三页照录 `pilot-p*.txt`、比对 / 拼图脚本。
- 结构:目录 p24–31;卷上 p32 起(本原 13、起例 17、强弱 4、宜忌 19、用神 18),卷下 p146 起(化合冲刑 5、评断 13、六亲 3、妇幼 3、杂说 16、先贤名论 24、润德堂存稿 45 造、星家十要 10、星命丛谭 31+24 则);p318–319 两跋,p320 版权页。节本 83 篇 82 篇对得上(「论相神紧要」待核);约 26 篇疑为增订新加。
- 试转结果:三页与节本比,代理认错 0 处,反查出节本漏 28 字、讹十来处;1937 本通写「幹 / 枝」。
- 做法定为:一代理 8–10 页、四块 400dpi 裁图;节本覆盖的部分拿节本作第二见证比对,节本没有的约 55% 另派代理独立再录一遍做差异裁定;圈点人工抽核。版式坑:命例表(p66–74、存稿 p223–283)、手掌图(p52、p76 前后)、双行夹注、目录两栏、戌 / 戊 / 巳 / 已 / 己。
- 已定(owner 12-14):简体层「幹 / 枝」归「干支」(BOOK_FORMS 只对本书、限干支语境)。
- 12-14 起全量转录 workflow(run `wf_b36d005a-078`):35 批 × 9 页(p2–23、p32–319),节本未收 127 页独立二录,每批一裁定人对扫描逐处定稿;产物 scratchpad `tanyuan/out/{A,B,final,adj}/`,落库前搬进 `private/mingli/tanyuan/1937/`(定稿再决定入库范围)。
- 新预算(按试转实测每页约 5 万 token):转录约 1400 万 + 独立二录约 800 万 + 裁定 200 万 ≈ 2400 万(约 8 点);换底本挪层 + 新增约 7 万字译注延 / 详注 / 读法约 900–1200 万(3–4 点);合计约 11–12 点,比 〇c 估的 5–7 点高一倍。
- 12-14 凌晨另有一批没发:紫微魁钺默认他本 + 书桌两处(7a401dbc)、神峰二审 +25 处(348c9a03)——发版命令被自动模式拦下,等 owner 开口。

### 〇b · 观数扩书收尾(2026-12-13 深夜列;12-14 owner「ABC 全开」,除第 10 条外全成)

> **12-14 进展**:网站 1.35.45 已上(神峰讹字 548 处、卜筮 / 紫微两支来路 `/mingli/school/bushi|ziwei`、紫微安星「魁钺从他本」开关 + 土局交代、概念卡 +7、命理探原版本流变);
> 书桌 A 打磨已提交(da151a3b / f89e28cc,截图 `docs/review/desk-ziwei-polish-2026-12-14/`)并发 TestFlight;观象 App 随发。
> 剩:**第 10 条命理探原补全卡在底本**——网上找到的线索是 1937 年星相研究社重印本 PDF(guji520.com 站),来源不可信、未下载,须 owner 自行取得 1916 初版或该重印本扫描;
> 神峰讹字存疑 226 条照录(`scripts/.shenfeng-typo/report.json`),已知仍留三处见 SOURCES.md;紫微魁钺默认仍照本书戌,owner 若定改酉只需翻默认值。
> 书桌两处小粗糙(代理自报):步骤卡来历签用他本时仍写「本书」(签下有说明句);回放早期格子空时四行按最小高 108 排、中宫显空。

> 现状:网站 1.35.44、书桌 1.0.1 (202612132005) 已上;观象 App 停在 1.35.43 (73)。来龙去脉见 `docs/mingli-expansion-2026-12.md`。
> 估算口径:Claude 周额度 1 点 ≈ 300 万 token(本周实测);12-13 深夜读数 72%,**12-14 09:00 重置**。

**A · 书桌十二宫安星打磨(owner 12-13 点名的两处粗糙)**——一批做完,一个 Opus 代理改 Swift + 模拟器走查,约 100–180 万 token(0.3–0.6 点)
1. **iPhone 半屏只露盘的上半截**
   - 从阅读页的「安星」签、章末入口、书首页进来时,紫微这一件在手机上直接开到大档(`StudyBrowser` 的 `startDetent` 按 form 取 `.large`);iPad 照旧。
   - 盘上面那段说明收成一行「怎么安 ›」,点开再看全文,让盘紧跟标题。
   - 手机上回放条(⏮ ‹ 自动走 › 看全盘 + 进度条)贴底常驻(`safeAreaInset(.bottom)`),盘往下滚时控制不跑。
   - 从段签带规则号进来时,落在盘上并直接回放到那一步。
2. **杂星字小、各宫高矮不齐**
   - 手机格内分级:主星 13.5 宋体加粗,辅星、煞 12。杂星不再在格里逐颗列,改成宫角一枚「杂 N」小签,点宫看详情(详情已有全量)。
   - 层开关加「杂星」:手机默认收,iPad 默认开。回放走到安杂星那几步时,临时展开这一步新安的那几颗。
   - 长生、博士、小限从 9 号调到 10.5,大限数字从 9.5 调到 11,仍随系统字号放大。
   - 外圈四行改成统一行高(杂星收起后差距本就小),中宫多出来的高度不再撑开中间两行,改在中宫内部排。
   - 验收:iPhone SE(第三代)、16、16 Pro Max × 浅 / 深 × 默认 / 大一档字号,iPad mini 不能退步(别用 iPad Pro 11)。截图放 `docs/review/desk-ziwei-polish-<日期>/`。DeskTests 全过,606 例对拍不受影响(只动排版、不动规则)。
3. 发书桌 TestFlight(随 A 一起;要发须 owner 开口):约 0.1 点。

**B · 等 owner 一句话就能做的小件**
4. 魁钺「丙丁猪狗位」:照书,丙丁年天钺在戌;他本作「猪鸡」,在酉,疑讹。owner 定改酉,就改规则表 + 重导网站、书桌两边的夹具 + 重跑对拍。约 20–40 万(≈0.1 点)。
5. 土局「十居辰上」与算法不合:不改算法,只在网站和书桌两处说明里如实标出「歌诀此句与通行算法不合」。约 10 万。
6. 观象 App 打 1.35.44 的 TestFlight(带上读法新五本、概念卡 +58、紫微安星页):约 0.1 点。
7. 七个没出卡的概念(liuyaoyongshen 六爻用神、dongyaojihao、liuyaojintui、taiyangziwei、taiyinziwei、qishaziwei、wuxingju 五行局):在审订脚本 `ALSO` 里补并称词或换落点,再 Sonnet 起草 + Opus 核查。约 50–80 万(0.2–0.3 点)。找不到原文段的照旧不写。

**C · 原计划里还没做的层(要做须 owner 点头)**
8. **家级导读补两条来路**(原计划第 4 层):现有那篇只讲子平八字,卜筮(纳甲六爻 / 梅花)、紫微各补一篇,走 SOP 的 C 类,每篇约 8000–11000 字。Opus 起草 + 事实核查 + 主会话通读。约 300–600 万(1–2 点)。
9. **神峰通考录入讹字订正**(原「待 owner」):136 章分片,代理只报疑处 + 独立代理复核,定下的走书配置 `inlineFixes` + 下游各层同步。约 300–500 万(1–1.7 点)。
10. **命理探原补全**:现用殆知阁节本 83 篇,要补得先有 1916 初版扫描(owner 找)。补上缺的部分后,原文对校 + 译注延 + 详注 + 读法同步。粗估 400–700 万(1.3–2.3 点),视缺多少而定。
11. 版本流变(可选):只有命理探原(初版 / 增订)有站得住的流传线,其余四本不做。约 30–60 万(0.1–0.2 点)。

**D · 大件,只列不建议现在做**
12. 新五本白话全铺:现为精选 137 章,全铺还差约 436 章(神峰 106、增删 106、梅花 101、紫微 65、探原 58),按古文那轮实测每章约 27 万,合约 1.2 亿 token(≈40 点,四周以上),而且观数先例本就是长书精选。

**合计**:A + B ≈ 0.8–1.3 点;再加 C ≈ 4.2–7.5 点(其中 9、10 视 owner 定)。Codex 这一节没有活(不用出图)。

### 〇 · 等 owner 的

1. **真机看两个 TestFlight 包,定送不送审**:书桌(折页手感、温故整条流程、底栏 / 左栏、译文卡、iPad 表单边缘淡出)、观象 App(阅读页读法层)。说「送审」我起草更新说明并提交。
2. **两件内容活要不要做**(都建议做,放在 17:00 额度重置后):
   - 古文观止第 36–174 篇里 117 篇通篇用「、」代替逗号(课本篇除外):另存断句层、代理报位置 + 独立复核、脚本同步下游各层,约 400–600 万 token(4–12 点)+ 主会话半天。方案在 `docs/desk-walkthrough-2026-12-07.md` 交接节与提交说明。
   - 三命通会第 10 篇纳音约 52 处「乙丑金。」与说明分段:`joinParas` 合段 + 各层重排,约 30–50 万 token;或轻做只标小题。
3. **挑图**:6 张典籍封面重画候选(围炉夜话、宋词三百首、维摩诘经、阿弥陀经、慎子、传习录;`scripts/.cache/desk-art/<书>/cover.png`,旧图 `cover.old.png`);九个新概念组「来路」题图候选 36 张(`scripts/.cache/desk-art/base/base-<组>-<i>.png`)。挑完我导出入库。
4. **抽看内容**(都过了闸、主会话抽读过):概念卡(Claude 写的理学 115、内丹 86 等;Codex 写的九组 453)、典故故事、小史、十课;第二轮读法 22 本(通读汇总 `docs/review/staged-2026-12-07/README.md`);导读核查汇总 `docs/review/daodu-check-2026-12-07/README.md`。
5. 早先没回的:六张读法卡过目(`desk-reading-spec.md` §3);难经维持没有白话和插画;手机上要不要「本篇 N 节」入口;两批插画样图意见(`docs/review/art-2026-11-23*/`);deskbook skill 装不装;商店文案(`desk-appstore.md` §1);~~观书 153 本要不要也按「一本书一种读法」重做~~(owner 12-23 定:**不做**,读法只给古籍;84 本已全有)。
6. Sign in with Apple 三个 secret(`APPLE_TEAM_ID` / `APPLE_KEY_ID` / `APPLE_PRIVATE_KEY`,步骤在 `desk-backend-notes.md`)。没配的后果:用户注销账号时不会通知 Apple 撤销授权。
7. **背诵 / 自测记录入云 `drillRecs`(12-07,本地已提交、未发)**:发版顺序——**网站(含 functions)先发**,书桌以后若接这个键(评估与做法在 `docs/sync-delta.md`「drillRecs」节,这次没接),书桌包必须晚于网站且按回包 `keys` 判断再推。不需要 D1 迁移。同批还有背诵触屏手势、分行读对句两栏、「这是谁说的」长段按书拆片。

### 一 · 下一步的活

**Claude(owner 点头即做)**
1. 送审:两个 App 的更新说明、书桌商店截图重拍(温故与底栏进来后)——约 0.5–1 点。
2. 古文观止断句层、三命纳音合段(见〇-2)。
3. ~~网站阅读页比书桌少的几样~~——12-07 已做完并上线(规格 §7.2「第二批」);12-14 复核走查通过。
4. 小尾巴:子平真诠第 4 章第 3 段一处半角「, 」;iPad 横屏第二目录 / 汇读表单默认中档只露三四行;隐语表拉到大档只占左半;手机深色书首页「关闭」钮偏淡(iOS 26 系统样式)。

**Codex(owner 12-07「做起来」;任务已备在 `scripts/desk/jobs/`,说明见其 README;`start-at.sh` 已在后台等到 12-10 16:05 自动起队列,日志 `scripts/.desk-jobs/cq.log`)**
5. 队列里:① `songci-xu` 宋词补小序 19 首(约 0.9 点;《霓裳中序第一》没找到源页;多数只有无标点白文,Codex 另交加标点本)→ ② `yiwen-fix` 站内译文疑误 1028 条只出改法提案(约 6.5 点;来源是 11-18 白话复核五批末节,**观数那 111 章 10-01 已做完**,旧账划掉)。产物进 `scripts/.desk-jobs/` 暂存,`node scripts/desk/jobs/<名>.mjs report` 出报告,Claude 审后并真源。
6. 暂缓 · 缺料:《琵琶行》课本版——可无损(只在本首 46 段内逐段 `fixes`,段数不变),但本机没有课本页图(高中必修上);《河中石兽》——10-05 对校时已判**不在现行统编版**(七下是 2017 旧版的说法),按「现行统编版才依课本」本不该换,要换须 owner 改口并同意取页图。
7. 观书加新书(owner 另排)。
8. 可选:宋词三百首 1924 初编原刻目录核《赤壁怀古》收否;天隐子对《正统道藏》影印原页。

**长期 / 不急**
- 2027 年 4 月起上传须用 iOS 27 SDK(Xcode 27),到时升级工具链。
- 书桌送审若被问 4.3 重复 App,对策在 `desk-appstore.md` §3,我起草回复。
- 全站人眼通校、观数五部备选书(O11)、安卓 APK(等 keystore)。

**做这些时的规矩(12-01 至 12-07 踩出来的)**
- 一次只跑一个 Workflow;Codex 并发高了会 429,起大批前先读 `scripts/desk/codex-quota.sh` 算够不够(1 个点约 50–65 万 token)。
- Claude 起草读法走 `scripts/desk/study-claude.mjs`(prep → 代理写 → check → collect → `study-apply`);一个代理只写一个单元;第二轮实测每单元约 0.03 个周额度点。
- 段旨 / 步旨套话头全局拦(`GIST_HEAD_BANNED`),**但「原文谓 / 原文判 / 原文论」放行**——伤寒、金匮的治则禁忌必须带它(研习不诊疗),12-07 一轮误删 39 条后定。
- Claude 代理写的卡半角标点多:`concepts-claude.mjs collect` 之后先跑 `concepts-fullwidth.mjs <组>` 再 apply。
- 卡 / 典故故事里不许指着材料说话(「详注指出」「注里说」),`storyCheck` 已拦。
- 条目名不见于原文的概念出不了卡:在审订脚本的 `ALSO` 里补并称词(手改 `table.json` 重跑会丢)。
- **`concepts-apply.mjs` 与 `figs-apply.mjs` 会把 `out/` 里的旧稿整份写回真源**:只并新键,并完先 `git diff`。
- 读法真源改了以后,工作区单元稿(`scripts/.desk-study/<书>/data/out`)要同步,否则 `collect --force` 会盖回旧句;`npm test` 的 `books.test.js` 校验本地 `public/desk/v1`,真源改后先 `npm run desk:packs`。
- 书桌加新文件后必须 `xcodegen` 再测,否则新测试不进工程(12-07 少跑 5 条才发现);测试执行数要与 `func test` 总数一致。
- 发版顺序:有 D1 迁移先上远端 → 网站(`scripts/desk/notes-release.sh`,含内容包、测试、部署、哈希核对)→ 书桌 `apps/desk/ship.sh` → 观象 `./ship-ios.sh`;内置六本核心包改名要带 `ALLOW_BUNDLED_CHANGE=1`(每次问 owner)。
- 重抓 moulue 会把长短经「蔿」漂成「蒍」;重抓 dao 会把悟真篇序带出「熙宁乙卯」——逐书 `git diff` 还原无关漂移。

### 三 · 观象网站与 App

**A · 要 owner 看**
1. 白话复核结果 `reports/baihua-review-2026-11.html`(可筛选):最该抽的是标了「外部依据」的条目;哪批不放心可按批单独撤。
2. 收录:`docs/indexing-check-2026-11-16.md` 文末三处(Search Console 的「网页」和「站点地图」、Bing 的站点地图);可对首页点一次「请求编入索引」。
3. 九月底 review 摘要还没回的两节(`docs/review-2026-09-30-digest.md` 第二、三节)。
4. 观数三份代理复核汇报抽看(`docs/mingli-baihua-review-2026-10-01.md` 及 `-translation-review-`、`-doubt-review-`);11-17 导读订正的依据在 `docs/daodu-fixes-2026-11-17.md`。
5. App 外壳二、三档的真机手感(转场、返回回原位、标签记位、触感、外接键盘),在售的 1.35.40 就能走。

**C · 只有 owner 能做的外部事**
1. **百度**:搜索资源平台验证站点,推送 token 写进 `.baidu.env`(`BAIDU_PUSH_TOKEN=…`)。12-06 发版时仍因没有 token 跳过。
2. **四个平台首发帖**(V2EX / 即刻 / 豆瓣 / 知乎),稿在 `docs/promotion-drafts.md`;书桌已上架,可以带下载链接了。
3. **谷歌周报接入**:建服务账号、启用 Search Console API,密钥存 `.search-console.json`(步骤在 `scripts/weekly-report.mjs` 头注释)。
4. **T1** 大陆 4G 实测(含微信内置浏览器登录、验证码邮件是否进垃圾箱)。
5. **A5** 用手机在生产上走一遍注册和评论。
6. **T3** 关 Cloudflare Web Analytics。
7. **O7** 安卓 keystore:生成并备份到本机之外,我就出 release APK。
8. **O8** ICP 备案:先电话问清护照持有人怎么做人脸核验。

**D · 等数据 / 可选 / 长期(我做,不急)**
- 大陆登录与邮件体验第二批,等 T1 的结果。
- 安卓 APK,等 O7。
- O11 观数备选书目(神峰通考等五部),可选。
- §三质量债和全站人眼通校:长期,读到哪改到哪。
- 已定不做的(别再当待办):复核留下的存疑 1741 / 译文疑误 1056、诗词曲三组白话复核、两个导航站、难经白话。

**发版口径**:详注每批入库后三处上线是长期授权;别的发版、送审都等 owner 开口。每周一 9:00 定时任务「观象 · 每周流量周报」照常;谷歌那块要等 C3 接入后才有数。

---

## 2026-10-01 N 表收口后重列(留作记录)

> 已归档(95 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 0. 先跑这个:确认现状

```bash
cd /Users/gavin/work/hexagram
python3 - <<'EOF'
import json, glob, os
NEW={'list','callout','pull','steps'}
gap=[]
for f in glob.glob('src/data/*/classics/*.json'):
    c,s=f.split('/')[2], os.path.basename(f)[:-5]
    if not os.path.exists(f'src/data/{c}/baihua/{s}.json'):
        gap.append(f'{c}/{s}({len(json.load(open(f))["chapters"])}章)')
bh=rich=0
for f in glob.glob('src/data/*/baihua/*.json'):
    for ch in json.load(open(f)).values():
        bh+=1
        if any(b.get('type') in NEW for b in ch.get('blocks',[])): rich+=1
ba=br=0
for f in glob.glob('src/data/books/*/overview.json')+glob.glob('src/data/books/*/articles/*.json'):
    ba+=1
    if any(b.get('type') in NEW for b in json.load(open(f)).get('blocks',[])): br+=1
print(f'典籍 {len(glob.glob("src/data/*/classics/*.json"))} 部 · 白话 {bh} 章(富文本 {rich})')
print(f'观书 {len(glob.glob("src/data/books/*/"))} 本 {ba} 篇(富文本 {br})')
print(f'争鸣 {len(json.load(open("src/data/debates/index.json"))["topics"])} 辩 · 书级导读 {len(glob.glob("src/data/*/daodu/*.json"))} 篇')
print(f'家级导读 {len(glob.glob("src/data/*/school.json"))} 篇(目标 10,易经不做)')
print('无白话的书:', gap or '无')
EOF
npm run check-data
```

**2026-08-16 快照**:典籍 **74 部** · 白话 **2031 章** · 观书 **146 本 / 1287 篇** ·
争鸣 **88 辩** · 书级导读 **69 篇** · 家级导读 **13 篇** · 名句集 **1236 句**(14 组全覆盖)·
概念聚类 **8 组** ·
iOS **build 51** / 版本 **1.33.0 —— 2026-08-19 已提交审核(WAITING_FOR_REVIEW)**;
1.32.0 已于 2026-08-18 上架(READY_FOR_SALE)。生产 `hexa.gavin.pub`(Cloudflare Pages),
**2026-08-19 已发线上,内容与代码追平**。

> ✅ **2026-08-08 已发线上,内容追平**(此前线上停在 08-02、落后 124 个提交:
> 整整三个组〔唐诗/宋词/元曲〕与道藏修心三种线上根本不存在)。
> 线上白话 1337 → **2031 章**。同批上线的还有 sitemap/robots/RSS/章末牌记/四屏首页。
> **以后内容做完记得发** —— 不发等于没做,读者看不到。

> 脚本现在只会报**一本**「无白话」:`zhongyi/nanjing`(81章)——
> **那是 owner 定的不做,不是缺口**。除它之外,**站内每一本该有白话的书都满了**。
> (脚本只判「文件在不在」、不判满没满;满没满另跑 §2.2 那张表。)

## 0.1 🆕 观数(命理学)+ 全站交互化 · **全量 TODO**(2026-09-19 owner 定:列全 → 我一路做成成品 → 他统一 review)

> 已归档(166 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 0.15 ⏳ 1.34.0 **已提交审核**(2026-08-21)

> 已归档(13 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 0.2 ✅ 1.33.0 **已上架**(2026-08-21)—— 一次过,没被拒

> 已归档(28 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 0.3 ✅ 评论功能修复三连(2026-08-16)—— **它此前从来没成功过一次**

> 已归档(33 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 0.4 ✅ 观书已改为管理员专属(2026-08-13 完成并上线)

> 已归档(24 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 0.5 队列 —— **2026-08-21 重整:进入沉淀期**

> 已归档(73 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

# 一、还卡着的(全是要你本人去外部控制台点的)

> 代码与内容都齐了。这一节里我替不了的部分已标「**你做**」。

## 1.1 App Store 上架 · 海外区(队列 #2)

> 已归档(119 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 1.2 邮件:以 `hexa@` 发信 + 评论通知(队列 #3 #4)

> 已归档(33 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 1.3 中国大陆区 —— **App 不上陆区了(owner 2026-08-08)**;网站 ICP 保留(队列 #5)

### ~~APP 备案 / 陆区上架 D1–D4~~ —— **作废,别再捡回来**

owner 2026-08-08 定:**iOS 不上中国大陆区**。原 D1–D4(拿 APP 备案号 → 收敛陆区文案
→ ASC 填备案号 → 勾回大陆)全部取消。销售范围保持已排除大陆的状态。

### 站点自身的**个人 ICP 备案** —— 保留,这是队列 #5

**与上面那条是两回事,别一起砍掉。** 这条是给**网站**用的:生产在 Cloudflare Pages,
大陆访问时快时慢,是 CF 免费版在大陆的常态、调不好。要稳只有备案 + 大陆 CDN 回源。

路线 [platform-upgrade-plan.md §3](./platform-upgrade-plan.md) 已定案,不必再决策:
选一家大陆云厂商作接入商 → 提交**个人**备案(身份证实名)→ 批下来给静态资源接大陆 CDN,
**API 仍留 Workers/D1,架构不动**。owner 已拍板:不注册企业/个体工商户、微信登录彻底放弃。

**审批以周计,建议早交、边等边做别的。**

**参考**:[appstore-china-icp.md](./appstore-china-icp.md)(其中 App 备案部分已作废,只看 ICP 部分)

---

## 1.4 安卓端(队列 #6)—— **2026-08-17 已立计划**

**执行计划:[android-plan.md](./android-plan.md)**(现状盘点 / 三个要写代码的地方 /
分阶段 / 安卓与 iOS 的差异清单)。总规划仍在 [mobile-app-plan.md](./mobile-app-plan.md)。

owner 拍板两条边界:**① 只做到「可安装的 APK」,不上 Google Play**;
**② 先走模拟器**,真机过两天到手再补一轮。

⚠️ **订正**:此前这里写「需本机装 Java + Android SDK」—— **SDK 那半是错的**,
`~/Library/Android/sdk` 早已装好(platforms 35/36、build-tools 35/36、cmdline-tools)。
**唯一缺的是 JDK 21**(`brew install openjdk@21`;Android SDK 不含 JDK,两回事)。

三个真正要写代码的地方(不是把 iOS 抄一遍):
1. **硬件返回键** —— 现在代码里一行没有,不处理就是按一下直接退出 App;
   且浮层(白话抽屉/搜索/设置/每日一辩)都 portal 到 body,返回键默认不认它们。
2. **观书隐藏入口** —— `appShortcuts.js:7` 写死 `!== 'ios'` 直接返回,安卓没有。优先级低。
3. **签名 keystore** —— **丢了不可恢复**(iOS 证书能重签,安卓不能),必须备份到
   本机之外,且 `.gitignore` 先加 `*.keystore`/`*.jks` —— **本仓库是 PUBLIC 的**。

> Google Play 若日后要上:个人账号需 **12 测试员 × 连续 14 天**封闭测试才能申请正式发布
>(政策改过几次,届时先在 Play Console 确认)。**出 APK 几天,上 Play 至少两周起。**

---

# 二、内容 —— **没有缺口了**

> 本章已归档 → [`todo-archive.md`](./todo-archive.md)(标题同名)。

## 2.0 三处封关(owner 2026-08-03 拍板,**别再当待办**)

> 已归档(13 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 2.4 把已有内容连起来 —— ✅ **两件都已完成(2026-08-08)**

> 已归档(24 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 2.3 2026-08-08 这一波新书 —— 三层已成,**只欠白话**

> 已归档(33 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 2.2 诗词曲三组 —— ✅ **四层全成(2026-08-07 收官)**

> 已归档(76 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 2.1 下次再产内容时记住的(经验留档,不是待办)

完整手册在 [batch-production-playbook.md](agent-specs/batch-production-playbook.md),这里只留最贵的几条:

- **机器校验一条事实错误都抓不到。** 引文子串/块型/字数全绿,不代表内容对。
  家级导读那批:兵篇自查揪出 8 处硬伤;谋略篇反过来纠正了派工里两处凭记忆写的托名对象
  (权谋术托张居正非岳飞、韬晦术托杨慎与苏轼无涉)。**扩这一层务必人读一遍。**
- **事实一律回站内核、引文一律脚本切片。** 争鸣那批救了三次:异体字「为**髙**必因丘陵」、
  底本作「茍得」非「苟」、『予子冠履』用双角引号 —— 手打全错。
- **派工必写「不许委派、交付即文件落盘」。** 踩过:agent 把活派给下级后提前返回,磁盘上只留空目录。
- **续写优于重跑。** agent 逐章落盘,撞额度只丢正在写的那一章;
  续写派工要写明「哪些文件已完成、一个字都不要改、只写缺的那几章」。
- **共享文件一律不让 agent 碰。** 观书用 `scripts/merge-books.mjs` 统一并入 index.json 并做落库体检;
  封面母题改外挂目录 `src/features/books/motifs/`(glob 自动收录),加书不再改共享文件。

---

# 二·五、我能自己推进的(不等 owner)

> 本章已归档 → [`todo-archive.md`](./todo-archive.md)(标题同名)。

# 三、质量债(机器产出,未经人眼通校)

内容由并发 workflow 产出 + 程序化装配,经第二代理校验但**未人眼通读**,横跨 67 部书。
**没有 deadline,是长期活。** 改完跑 `fetch-corpus <key>` / `data:fetch` + `check-data`。

> **2026-08-08 新加了两道机器闸门**,人眼通校时不必再管这两类:
> ① **全层覆盖审计** —— 逐部书查 原文/译文/注疏/延伸/白话/书级导读 六层,缺哪层报哪层
>    (译文比例低时直接提示「装配后是否忘了重跑 fetch-dao / fetch-corpus?」)。
> ② **导读「第 N 篇〈名〉」序号自核** —— 见 §3.7。

- **3.1 译文抽查校订** ★ —— 纠错译/漏译/臆增/生硬。重点:论语·孟子(歧解)、坛经(公案偈颂)、
  韩非子·墨经(名辩)、传习录(语录)。儒合朱熹《四书章句集注》、佛守字面直译、诸子守思想史立场。
- **3.2 注疏勘误与增补** ★ —— ① 训诂准确性、梵汉对音(佛);② **装配时被弃的锚**复看:
  儒 15 / 佛 2 / 诸子 14+1 / 新经 5(term 非原文子串);佛 22 条 note 曾在句读处被机器截断;
  ③ 选注非每段都有(墨子 491/585、传习录 635/967),关键未注段可补。
- **3.3 延伸质量复核** —— 脱锚分级(共识直写/考据标出处/存疑明示)是否到位,有无空泛说教。
- **3.4 铁律深度复核** —— 人读一遍:佛(不宣化/不下果报吉凶)· 诸子(不政治影射/不作权术教程)·
  中医(不诊疗)· 谋略伪书(不为伪书张目)。机器扫描已 0 真违规,人眼再确认潜伏表述。
- **3.5 注音抽查** —— 异读/破音字拼音。
- **3.7 事实性主张的机器化**(2026-08-08 起,已做成一条、验废一条)——
  机器校验一向只管「引文是不是原文子串」,管不了**事实主张**。已证明可行的是
  **有锚点的**那类:`check-data` 的「导读『第 N 篇〈名〉』序号自核」——序数后紧跟真实章题时可核,
  全站 349 处候选零误报,逮到跨两篇文档的同一个错。**已验废的**是无锚点的那类:
  「全书 N 篇」总数自核,claim 里的单位常与站内章单位不是一回事(长短经 64 篇归 10 卷、
  金匮 3 卷即 25 篇),噪声太大。**判据:主张里有没有一个能对回站内数据的锚。**
- **3.6 「注疏训释 vs 译文用词」冲突批扫** —— **需换思路,暂不做**。写过一版启发式
  (注疏核心训释词不见于译文即报),跑出 **9635 条候选、几乎全噪声** —— 正常换词意译也会命中。
  《匏有苦叶》`軓` 那处的真问题是**注疏与译文指了两样不同实物**,不是用词不同,这个启发式抓不住。

> **不算债**:富文本未命中的篇(白话约 29 章 / 观书约 101 篇)。规则找不到可转的结构就不转,
> 这是规格明写的分寸(「一整章一个新块都不加也正常」),**不要为了铺满而硬拆**。

---

# 四、零散增强

> 本章已归档 → [`todo-archive.md`](./todo-archive.md)(标题同名)。

## 4.1 待做

> 已归档(3 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 4.2 已完成 · 2026-08-08(独立站四件 + 首页)

> 已归档(21 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 4.3 已完成 · 2026-08-03

> 已归档(39 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 4.4 已完成 · 2026-08-02

> 已归档(20 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

## 4.5 已废弃(**别再捡回来**)

> 已归档(15 行)→ [`todo-archive.md`](./todo-archive.md) 同名小节。

# 五、工程上会重复踩的坑

> 只列**跨会话仍会再踩**的。一次性的坑写在上面对应条目里。

- **原生壳是「第二个 origin」,不是同源。** 2026-08-11 因此被 App Store 拒。
  代码里当时写着「前端与 API 同源,不需要 CORS」—— 那句话**只对网页成立**:
  壳里页面从本地包加载,origin 是 `capacitor://localhost`,调生产 API 属跨源,
  带 `X-Client`/JSON body 必触发 OPTIONS 预检,而预检没人应答就是 404 →
  fetch 在真正发出前就失败,界面只显示「Load failed」。
  **后果是 App 内登录/注册/评论/同步自上线起从没通过**,而阅读走本地包,所以自测永远发现不了。
  ⚠️ **凡是「只有装进壳才复现」的缺陷,一律补测试钉住**(`functions/api/cors.test.js`)。
- **`max-width` 不配 `margin:auto` 等于没居中。** 父元素若是普通 block,不会替子元素居中。
  更要命的是**验证方法会骗自己**:我当时比的是「各段之间左右边界是否一致」,
  它们全都一致 —— 但整块偏了 166px。
  **验居中一律拿 `documentElement.clientWidth / 2` 作参照**(要扣掉滚动条),别拿段与段互比。
- **给容器加 `align-self: stretch` 会掀翻既有的 `align-items: center` 布局。**
  同理,**把一批元素多包一层 `<div>`,它们就脱离了原父级 flex 的居中与 gap**。
  改布局前先问:这些元素原本**靠什么**在对齐?

- **配置错了却只回一句「请重试」,等于把 bug 藏两周。** 评论功能自上线起一直 403
  (Turnstile secret 配错),但界面上永远是那句「人机验证未通过,请重试」——
  访客以为自己没验过,站长以为没人评论。**凡是第三方校验,一定要把对方给的
  `error-codes` 分流成不同的话**:哪些是访客重试能好的、哪些是站长要去改配置的。
  同理,**失败后要重置控件**:Turnstile token 一次性、约 5 分钟过期,只在成功分支
  reset 会让控件一直显示绿色「成功!」而 token 早已作废,重试永远撞同一堵墙。
- **邮件/通知这类「拼出来的东西」,必须真渲染一遍再信。** 今天两条会点开 404 的死链
  (`/classics/hexagrams/1`、`/fo/xinjing/all`)都长得人模人样,**读代码看不出来**,
  是把邮件正文打印出来才发现的。凡是拼 URL / 拼文案,写个五行脚本把成品打出来看。
- **查 App Store 审核状态别靠翻邮件** —— 08-12 重交后又被拒,躺了 4 天没人知道。
  直接问 ASC API(`.ios-ship.env` 里的 key 就能查,注意账号下有多个 app,
  要按 `bundleId === 'pub.gavin.hexa'` 筛):
  `appStoreVersions` 的 `appStoreState` 与 `reviewSubmissions` 的 `state`
  ——`REJECTED` / `UNRESOLVED_ISSUES` 就是被拒了。**被拒原文在解决中心,API 取不到。**
- **`_redirects` 的 SPA 回退让任何不存在的路径都返回 200 的 HTML** ——
  拿 HTTP 码判断「部署成功了没」会被骗,**必须 grep 文件内容才作数**。
- **Cloudflare 边缘有传播延迟** —— 部署后第一次查自定义域可能还是旧 chunk,
  等一分钟再查;先用 `wrangler pages deployment list` 确认环境确实是 Production。
- **发 CF 前确认 `dist/sw.js` 在** —— `build:cap` 产出的是禁掉 service worker 的版本。
- **`wrangler pages secret put` 第一个参数是变量名不是值**,且**变量名不加密**。
- **wrangler 的 OAuth 登录态会过期**,过期后非交互环境直接报「需要 CLOUDFLARE_API_TOKEN」。
- **iOS 独有的显示问题在浏览器里一个都看不见** —— `env(safe-area-inset-*)` 恒为 0、
  `hover: none` 不匹配、`<button>` 的 UA 默认字色不同。**改动涉及这三样,必须上模拟器验。**
- **装配完译注延,必须 re-run `fetch-dao` / `fetch-corpus`** —— 译文的真源在
  `scripts/authored/*-translations.json`,不重跑就不会并进 `classics/*.json`,
  **页面上译文开关点开是空的**(道藏修心三种踩过,数据在库里躺着、一个字没显示)。
  `check-data` 现有「全层覆盖审计」会报这一条(译文比例低即提示)。
- **「手写 import + 手写映射表」的注册表会静默漏挂** —— `daoAnchored.js` 就这么把悟真篇
  漏了一整波:332 条注疏躺在数据里,**页面上一条都没渲染过**,加新书时才发现。
  **不报错、不报警、check-data 也管不着**(数据是齐的,只是没人 import)。
  已改 `import.meta.glob` 自动收录。**再见到这种「加东西要记得在某处登记一行」的地方,
  优先改成 glob**;改不了就在 check-data 里加一条「数据目录 ⊆ 注册表」的校验。
- **测试里写死内容数量,每加一本书就红一次** —— `booksIndex.test.js` 断言「道藏 12 部」,
  加三本道书即失败。**数量一律用下界 + 点名抽查关键条目**,别写等号。
- **`?p=` 分屏参数是 1 起不是 0 起**(`ClassicReader` 的 `part` 默认 1、取 `parts[part-1]`)。
  外部拼深链时按 0 起算会静默落到上一屏——名句集深链踩过。
- 其余通用坑(rAF 节流 / Hook 顺序 / `content-visibility` 裁剪 / SVG `var()` /
  繁简顺序 / 大小写不敏感 / 改真源不改生成物)见 **CLAUDE.md「工程上踩过的坑」**。

---

# 六、文档地图:哪份管什么

> **待办只记在本文。** 下面这些是「怎么做」的规格与留档,**不要在里面记进度**。
> 已完成的旧段落在 [todo-archive.md](./todo-archive.md)(2026-11-16 从本文原样搬出);更早的里程碑细节在 [status-archive.md](./status-archive.md)。

### 作业标准(动手前必读)
| 文档 | 管什么 |
|---|---|
| [school-intro-standard.md](./school-intro-standard.md) | **家级导读** SOP |
| [daodu-production-standard.md](./daodu-production-standard.md) | **书级导读** SOP |
| [books-production-standard.md](./books-production-standard.md) | **观书** SOP(十步清单 + 版权红线) |
| [agent-specs/batch-production-playbook.md](agent-specs/batch-production-playbook.md) | **批量并发生产**手册:编排 / 合并校验 / 内容质量 / 红线守法 |
| [richtext-rollout.md](./richtext-rollout.md) | 富文本块规格 + `reblock-auto` 用法 |
| [design-v22.md](./design-v22.md) | 白话模块 canonical 规格(§3.3b 块结构) |

### 上线与平台
| 文档 | 管什么 |
|---|---|
| [appstore-listing.md](./appstore-listing.md) | 上架**文案**(可直接粘贴);§三/四/五 已按 build 48+ 重写 |
| [appstore-runbook.md](./appstore-runbook.md) | 上架**逐步操作** + 被拒应对附录 |
| [appstore-china-icp.md](./appstore-china-icp.md) | 陆区 APP 备案 |
| [platform-upgrade-plan.md](./platform-upgrade-plan.md) | 登录 / 评论 / 统计的总规划 |
| [auth-comments-design.md](./auth-comments-design.md) | 登录 + 评论的分批实施细节 |
| [mobile-app-plan.md](./mobile-app-plan.md) | Capacitor / 安卓 |

### 选题与方法
| 文档 | 管什么 |
|---|---|
| [debates-roadmap.md](./debates-roadmap.md) | 争鸣选题铁律 · 概念索引法 · **已否决清单**(别再提)。代码也引它 |
| [books-roadmap.md](./books-roadmap.md) | 观书选书法(留作方法留档) |
| [expansion-ideas.md](./expansion-ideas.md) | 典籍拓展(Wave 1–8 已收官) |

### 历史报告 / 设计稿(**不是待办**)
- **审查报告**(所列各项均已实施):`product-ux-review.md` · `ux-review.md` · `ux-opportunities.md` ·
  `baihua-review-yidao.md`(被 `scripts/gen-polish-wf.mjs` 引用)
- **旧 plan**:`baihua-plan-next.md`(白话铺开的总 plan,已收官;CLAUDE.md 的历史条目引它)
- **设计稿** `design-v4..v22` / `yijing-design*` —— 里面的 `[ ]` 是当年的里程碑清单,
  **均已落地**,别误当待办

### 2026-08-02 已删除(内容全部收官且无处引用,git 历史可查)
`baihua-todo.md` · `todo-followup.md` · `baihua-richmedia-handoff.md` ·
`baihua-fine-grained.md` · `optimize-rufo.md` · `copy-review.md` · `content-qa.md`

---

_维护约定:改完任何一项,回来更新本文对应行。新开的活也写进这里,不要另起清单。_
