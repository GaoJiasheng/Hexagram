# 观象 · 唯一 TODO

> **这是全站唯一的待办清单。** 后续所有进度更新只改这一份 —— 别再新开 TODO 文档。
> 其他 `docs/*.md` 只负责「**怎么做**」(作业标准、设计稿、上架文案),不负责「**还剩什么**」。
> 哪份管什么见 §六 文档地图。
>
> **别信本文的数字**(会过时)—— 先跑 §0 的脚本对现状。
> 最后通盘整理:**2026-12-06**(顶上「当前待办」重理,只剩没做完的;上一版搬去归档)。更早的整理记录见归档。

---

## ▶ 当前待办(2026-12-06 深夜重理:只列没做完的;12-01 那一版连同 12-02 至 12-06 的现场流水原样搬到 `todo-archive.md`「2026-12-01 重理的当前待办」)

**现状(12-06 深夜核过;商店状态经 App Store Connect API 查)**
- 网站 **v1.35.41** 在线(12-06 晚)。**之后本地已提交、还没上线的**:内丹「日月」与周易「勿用」两张新卡、占辞与内丹的别称、五行藏象表 5 行挂卡、周易图解补 4 张、《易学的来路》蔡墨一句订正(f0d41489 ad84421d a3d7543d 42aaad2e)——要随下次发网站、重出内容包才进书桌。
- 观象 App:**1.35.40 (71) 已过审在售**。网站 1.35.41 带的读法进阅读页、章首前置条等还没进 App,要打 1.35.4x 才有。
- 观象 · 书桌:在售 **1.0.0**;**1.0.1 (202612061753) 在 TestFlight**,没送审。之后又改了三处、**未打包**:「学过」一律 3 分钟(f4dbe17b)、拨一拨顶出弹层与 AX5 搜索框(0db0fdf2)、仿真折页改成整屏一起翻 + 白话深读 iPad 横屏正文给目录让位(a35909ed)。
- 额度:Claude 周额度 58%(12-07 17:00 重置;红线 95%,12-07 凌晨 owner 定,下周沿用除非另说);Codex 到 90% 守卫已停,**12-10 约 15:46 重置**。
- 内容全量:详注 86 本全覆盖;**读法包 79 / 79 全成**(第二轮 22 本 12-07 凌晨改由 Claude 起草、通读、改定后转正,通读汇总 `docs/review/staged-2026-12-07/README.md`);概念卡十六组;典故 3364 条;各组来路小史与十课已齐。
- **12-06 深夜至 12-07 凌晨又做完、未发版的**(周额度 58→72%):周易十翼读法层(7bd01535)· 书桌性能 P 类 10 项与四个小毛病 + 跨章「接上」(0611185c 等 16 个提交)· 白话半角残余 124 处(9987f019 等)· 第二轮读法 22 本(工具 `scripts/desk/study-claude.mjs`,转正 84d64792 等;新闸「同书同 id 异名」,第一轮六本列为旧账只提示)· 原文订正:伤寒 ch8 混入的君臣佐使串、尊经阁记错简、琵琶行缺字、五处导读事实(60f3cd07 87888f01 e14ec86f a67b5d51)· 书桌「轻点看译文」放不下就出译文卡(324b6fc5)· **书桌新模块「温故」**(札记总览 + 间隔温习,设计稿 `docs/desk-notes-review-design.md`,d015f204 35b00467 c7b9ac0d 607b58e1)。DeskTests 175 全过。
- **12-07 凌晨第二波(owner「把 token 用一下」,红线 95%;周额度 72→78%)全部做完、未发版**:第一轮读法说话人错挂六本清完 + 「述」「言」头段旨 63 条改写并入全局闸(37fff764 b8d575f6 ae8583ad)· 原文零星:金匮两处校记、宋词 179 题、元曲「禾黎」→「禾黍」(bf2d61a0;宋词 20 首「小序略」与庄辛论幸臣节选只记)· 书桌旧走查十条了结、学习记录超限改归档、iPad 目录加高、**温故二期**(本周学过的章、别处没会的)与 **owner 定做的温故三件**:名字「温故」、一级导航(书桌 · 温故 · 统计;iPhone 系统底栏、iPad 自绘左栏)、**温习进度入云**(服务端与网站 `DATA_KEYS` 加 `reviews`,9450978c;书桌 58aa0d29;只在本地后台验过)——**发版顺序硬约束:网站(含 functions)先上线,再发 58aa0d29 之后的书桌包** · 全站导读外部事实核查 95 篇约 800 处(55302e0f…4d7f29a3,汇总 `docs/review/daodu-check-2026-12-07/README.md`)+ 同源说法、「禅门四偈」名目去掉、天隐子「砼」据《道枢》《说郛》校作「气」(2a331f14)。DeskTests 188、npm test 1132 全过。
- **这一轮留下的(不急)**:《河中石兽》《琵琶行》课本版做不到无损(要重跑译注,归 Codex);宋词 20 首「小序略」补序(补内容,另开一批);宋词补遗几句要对《词综》原书;小窗幽记徽标改为「旧讹陈继儒作·实为陆绍珩辑」(不要可退 `moulue/texts.json` 一行);天隐子校改若要更稳可再核《正统道藏》影印;超大章展开全部译文仍约 7.7 秒(另有代理在做);同步整表回传已改增量(见「〇」0.5)。

### 〇 · 等 owner 的

0. **温故三件已做(12-07,本地提交、未发版)**:名字「温故」、一级导航(iPhone 底栏 / iPad 自绘左栏)、温习进度入云(同步键 `reviews`)。**发版顺序硬约束:网站(Pages,含服务端 `reviews` 键 9450978c)必须先于会同步 reviews 的书桌版本(58aa0d29 之后的包)上线**——书桌只在回包里见到 `reviews` 才推,老服务端不会整包 400,但服务端不先上,温习进度就一直只在本机。另:旧走查「没修的十条」逐条核完(见「二」)。
0.5 **云同步增量回传已做(12-07,本地提交、未发版;设计 `docs/sync-delta.md`)**:请求带 `since` 的新客户端只收变动部分(走查 P-8 服务端那一半),不带的老客户端回包逐字不变。**发版顺序:① 远端 D1 先执行迁移 `migrations/0009-sync-meta.sql`(`npx wrangler d1 execute hexagram-db --remote --file=migrations/0009-sync-meta.sql`,只加一列可空的 `user_data.sync_meta`)→ ② 发网站(含 functions)→ ③ 发书桌。** 顺序错了不坏事:没迁移时新服务端退回整表、书桌遇老服务端也自动整表,只是没有增量。
1. **发不发**:回「发」= 重出内容包 → 发网站(内置六本核心包若改名会再要 `ALLOW_BUNDLED_CHANGE=1`,到时问)→ 核入口哈希 → 打书桌新 TestFlight 包;回「只打包」= 只打书桌包,网站下次再发。
2. **真机看书桌**(上一条的新包或现在的 202612061753),定 1.0.1 送不送审。观象 App 要不要随下次发版打 1.35.4x 送审,一并定。
3. **挑图**:6 张典籍封面重画候选(围炉夜话、宋词三百首、维摩诘经、阿弥陀经、慎子、传习录;`scripts/.cache/desk-art/<书>/cover.png`,旧图 `cover.old.png`);九个新概念组的「来路」题图候选 36 张(`scripts/.cache/desk-art/base/base-<组>-<i>.png`)。挑完我导出入库。
4. ✅ **12-06 深夜 owner:「都按默认」**——下列各条一律维持现状、不改(印章用代理定的字;道站入口次序不动;典故闸不放宽;长短经照底本;单字隐语 / 单字占辞维持;十翼「子曰」标孔子维持)。原条:九组题名印章(代理定的默认字)· 道站入口内丹在前还是老庄在前 · 典故闸扫词前抹掉原典照录字(为放行「百发百中」)· 长短经 4 段原文引号不闭合(默认照底本不动)· 内丹单字隐语(坎离铅汞龙虎)不按字面查、占辞单字利 / 贞 / 吉归大卡(默认维持)。
5. **抽看内容**(都过了闸、主会话抽读过,但量大):概念卡(Claude 写的理学 115、内丹 86 + 今晚补的;Codex 写的九组 453)、典故故事、各组小史、十课。
6. 早先留下、还没回的:六张读法卡过目(`desk-reading-spec.md` §3);难经维持没有白话和插画;手机上要不要「本篇 N 节」入口;两批插画样图意见(`docs/review/art-2026-11-23*/`);deskbook skill 装不装;商店文案(`desk-appstore.md` §1);旧走查报告 `docs/desk-audit-2026-11-26.md` 里没修的几条挑不挑(见「二」)。
7. Sign in with Apple 三个 secret(`APPLE_TEAM_ID` / `APPLE_KEY_ID` / `APPLE_PRIVATE_KEY`,步骤在 `desk-backend-notes.md`)。没配的后果:用户注销账号时不会通知 Apple 撤销授权。

### 一 · 下一步的活(按时间排)

**12-07 17:00 Claude 重置后(红线 95%;下面合计约 6–9 个点,富余很多)**
1. ~~周易卦页与十翼的读法层~~ **十翼已做(12-06 深夜,本地提交未上线)**:`derive-yijing-shiyi.mjs` → `derived/yijing/shiyi.json`,节 22 · 骨架 4 章 20 步 · 段旨 54 · 「子曰」30 处(含乾文言 6 处,只在书桌卦页),网站十翼阅读页与书桌两边都叠出来了(规格 desk-reading-spec §7.2)。卦页:网站照 §7.2 不出;书桌卦页已有经传分层与爻辞 / 文言两种节,只补了「子曰」。要随下次发网站、重出内容包 / 打书桌包才到线上。
2. ~~书桌性能余项~~ **已做(12-06 深夜,本地提交、未打包)**:走查报告 P-3/4/5/6/10–14 已修,P-8 只修客户端一半(同步回来的整表后台解、主线程只并入;服务端整表回传没动),P-15 修了宋体缓存与学完列表、`ArtStore.version` 全局刷新不修。前后数字与提交号见 `docs/desk-audit-2026-11-26.md` 末节「12-06 深夜处理记录」。
3. ~~书桌小口子~~ **已做(同上)**:卡上滚露字(只在 iPad,iOS 26 浮动表单沿外一圈重画贴边内容 → 表单内容上下沿淡出)· 分页差一页(查明:组包晚到时阅读页不重排、少一条章首前置条 → 组包一到即重排)· 折页背面镜像页脚(背面只截底子与正文)· 页脚 UIHostingController(量过复用宿主不降耗,改为趁空先建好下一页,折页起手 约 8 → 0.05 ms)。另加读法节跨章时的「接上 · 节名」。**真机翻页手感仍待 owner 看**。
4. 发版(owner 开口后):每次约 0.3–0.5 点。

**12-10 Codex 重置后**
5. `job study2`:第二轮读法 22 本(F 诗词曲 / G 条文与表 / I 古文 / H 命理 / D 战国策 / A 参同契;规格 §8,底本 `scripts/desk/jobs/study2.sh`),约 460 万 token ≈ Codex 7–9 点;先放一本看结果再放量。
6. Claude 人审转正这 22 本 → 入 `scripts/authored/desk-study/` → 网站读法页与书桌自动跟上(约 2–4 个 Claude 点)。
7. 可选:Codex 对 study2 成稿通读(3–5 点;`dufa.mjs` 指向 `data/out/`,先跑一个单元看结果)。
8. 之后 Codex 没有排定的大活;剩余额度给什么等 owner 定。

**长期 / 不急**
- 2027 年 4 月起上传须用 iOS 27 SDK(Xcode 27),到时升级工具链。
- 书桌 1.0.1 送审若被问 4.3 重复 App,对策在 `desk-appstore.md` §3,我起草回复。
- ~~白话正文半角标点约 3.2 万处没动~~ 已做:主体早在 9f6065cd(12-06 凌晨)转完,12-06 深夜复查只剩残余 124 处 / 182 字符位 / 32 文件,已转(9987f019 615f1a0b b4732ef5 d653d6cb;代码路径括号 58、不成对的「1)」序号 14、英文引号 1 处照旧不动;quote.original 里 39 处半角只报未改)。

**做这些时的规矩(12-01 至 12-06 踩出来的)**
- 一次只跑一个 Workflow;Codex 并发高了会 429,起大批前先读 `scripts/desk/codex-quota.sh` 算够不够(1 个点约 50–65 万 token)。
- Claude 代理写的卡半角标点多:`concepts-claude.mjs collect` 之后先跑 `concepts-fullwidth.mjs <组>` 再 apply。
- 卡 / 典故故事里不许指着材料说话(「详注指出」「注里说」),`storyCheck` 已拦。
- 条目名不见于原文的概念(爻位、荥穴)出不了卡:在审订脚本的 `ALSO` 里补原文里的并称词(手改 `table.json` 重跑审订会丢)。
- 一本书只能挂一个组包:概念组优先,别组落在它上面的典故构建时并入。新加一组后看一眼清单里各书的 `base` 有没有挂上。
- **`concepts-apply.mjs` 与 `figs-apply.mjs` 会把 `out/` 里的旧稿整份写回真源**:补几张卡 / 图时只并新键与表驱动的 `aliases` / `needs`,并完先 `git diff` 看真源有没有别的改动。
- 内置六本的核心包改名要带 `ALLOW_BUNDLED_CHANGE=1`(每次问 owner);书桌 build 5 及更早会打不开改名的书。
- `apps/desk/build.sh` 只编不装;`build-study.mjs` 带书 id 时只出点名的那几本;`ship.sh` 上传后自动经 API 等 VALID(书桌内部组自动包含全部构建)。
- 重抓 moulue 会把长短经「蔿」漂成「蒍」,要还原。

### 二 · 书桌旧走查报告里没修的(`docs/desk-audit-2026-11-26.md`,要 owner 挑)

~~展开全部译文时超大章仍要几秒;每翻一页整份重写学习记录并重算统计;同步每轮把整张表拉回来;学习记录上限悄悄丢早年的;划线一滑就删;插画内存不回落;切换译文会跳回上一页;长章只显示 12 个页点;取消导入后卡片又弹出来;iPad 竖屏的目录弹窗偏矮~~ **12-07 逐条核完**:七条早已修掉(补标);U-7 后半(裁掉的时长折进本机归档,e97b271f)、iPad 竖屏目录(76a09643 c6ca0450)这次修;超大章展开译文的总时长与同步整表回传(服务端协议)不再动,理由见报告末节「12-07 处理记录」。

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
