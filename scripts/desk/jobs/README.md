# Codex 排队活 · 起法与清单(2026-12-07 备,12-10 重置后起)

分工照旧:Codex 写译文 / 注 / 提案,产物**只进暂存** `scripts/.desk-jobs/<名>/`(gitignore);Claude 人审后才并真源。
每件活 = `<名>.mjs`(prep / run / report)+ `<名>.sh`(队列调用)。共用底座 `jobs-lib.mjs`:跳过已有 `out/`、每 5 单元查一次额度、
守卫停了或周额度 ≥ 90% 退出码 3、单元失败带 Codex 日志落 `fail/`、限流或连续三单元失败退出码 3(队列等 90 秒、探通再来)。

## 清单(2026-12-07 状态)

| 活 | 状态 | 单元 | 估价 | 样例 |
|---|---|---|---|---|
| `songci-xu` 宋词 20 首补小序 | **已做完(2026-12-07,owner 改由 Claude 做,不再排 Codex)**:17 首补回;李元膺《洞仙歌》、吴文英《惜黄花慢》、周密《曲游春》三首维基文库各本均不载序,仍作「（小序略）」 | — | — | 见下「跑完之后」songci-xu 一节 |
| `yiwen-fix` 站内译文疑误提案 | 就绪 | 108 单元 / 1028 条 | 约 380 万 token ≈ 6.5 点 | `scripts/.desk-jobs/yiwen-fix/sample/bing--liutao-01.prompt.md` |
| `hezhongshishou` 河中石兽课本版 | **暂缓(缺料 + 口径待定)** | — | 料到后 Codex ≈ 0.3 点 | — |
| `pipaxing` 琵琶行课本版 | **暂缓(缺料;无损方案可行)** | — | 料到后 ≈ 0.1–0.3 点 | — |

估价口径:每会话约 1.8 万 token 的底 + 输入汉字 × 1.6 + 输出;1 点 ≈ 58 万 token。实际以 `run` 打印的 tokens 为准。

## 起法(12-10 约 15:46 之后)

```bash
cd /Users/gavin/work/hexagram
bash scripts/desk/codex-quota.sh                 # 重置后应是低值;没有近 30 分钟的会话时读作 ?(按没到线算)
rm scripts/.cache/codex-guard-stopped            # 守卫上次到线留下的停止标记,不删队列一起就收工
echo 2 > scripts/.desk-jobs/cq.conc              # 并发(下一项生效);Codex 并发高了会 429
nohup bash scripts/desk/jobs/wd.sh >> scripts/.desk-jobs/cq.log 2>&1 &   # 看门狗:自己起守卫(90%)与队列 cq.sh
tail -f scripts/.desk-jobs/cq.log                # 进度;各活明细在 scripts/.desk-jobs/logs/<名>.log
```

- 只想先试一下:`LIMIT=3 bash scripts/desk/jobs/yiwen-fix.sh 2`(只跑前 3 个待跑单元),看 `scripts/.desk-jobs/yiwen-fix/report.md` 再放量。
  yiwen-fix 是大活(≈ 6.5 点),**按规矩先报总成本、owner 说跑再跑**;不想放量就在起队列前把 `queue-2026-12-10.todo` 里那行删掉,或起后删 `scripts/.desk-jobs/queue.todo` 里那行。
- 加活:往运行副本 `scripts/.desk-jobs/queue.todo` 里 `END` 之前加一行 `job <名>`。
- 停:`pkill -f 'desk/jobs/wd[.]sh'; pkill -f 'desk/jobs/cq[.]sh'; pkill -f 'node scripts/desk/jobs/'`(守卫到线也会把它们一并停掉)。
- dry-run(不调 Codex):`node scripts/desk/jobs/<名>.mjs run --dry-run`。

## 跑完之后(Claude 的活)

**songci-xu**(2026-12-07 已照下面做完:一首一个 Claude 代理起草 + 一首一个独立代理复核,复核的必改项逐条采纳;prep 漏掉的 3 首〔念奴娇·闹红一舸、霓裳中序第一、月下笛〕补抓作者词集整卷后认出。
四庫扫描页的 `{{SKchar}}` 缺字要还原——庆宫春序「玉峰重疉䕶云衣」的「疉」prep 时被吞,管线加 `skchar` 选项;序跨两张 Page: 的用 `pages[]`,写在 header notes 里的用 `fromNotes`):
`node scripts/desk/jobs/songci-xu.mjs report` → 读 `report.md`,逐首核序文出处与译注。采纳的:
1. `fetch-corpus.mjs` 的 `prefaceExcerpts` 加两个选项:`replaceFirst: '（小序略）'`——命中时**顶替第 0 段**(序多段则并成一段),不前插,段号不动;
   `unwrapStar: true`——单篇页把序包在 `{{*|…}}` / `{{-|…}}` 里(揚州慢、暗香、翠樓吟),管线的 stripStarTemplates 会整段剔掉,须先解包;序写在 header `notes` 里的(永遇樂·璧月初晴)另取。
2. `scripts/corpus/songci.config.mjs` 的 songci300 加 `prefaceExcerpts: [{ no, title, page, start, end, replaceFirst }]`(page/start/end 取 out 里的 pick)。
   pick 是四库 / 丛刊卷页(转嵌壳)的,page 要写成具体的 `Page:<djvu>/<n>`(prep 把壳展开后拼起来找的,卷页本身抓不到正文);
   这类是无标点白文,out 里另有 `punctuated`(去标点后已逐字核过):songci300 设 `punctLayer: true`,写进 `scripts/authored/songci-punct.json` 第 0 段。
   白文里有扫描本的异体与讹字(如「波上一绿丝」衍「一」、丛刊本「发口」脱「沔」),一律照原样,异文写进详注 / variants,不在原文里改;
3. `node scripts/fetch-corpus.mjs songci`,逐书 `git diff` 只许这 20 章第 0 段变(重抓有漂移就按 HEAD 还回,见 CLAUDE.md「整站重抓」坑);
4. 译文真源 `scripts/authored/songci-translations.json` 第 0 段、`zhushi-anchored` / `xiangzhu` 第 0 段整体换新(旧的都是「小序略」说明);
5. 白话里讲「此本略去小序」的说法改口(`grep 小序 src/data/songci/baihua/songci300.json`,约百处,多在这 20 章);读法包 `desk-study/songci300.json` 无「小序」字样,不涉;
6. `npm run check-data`。

**yiwen-fix**:`node scripts/desk/jobs/yiwen-fix.mjs report` → `report.md` + `proposals.json`(每条带 `after` = 改后整段)。人审采纳的改真源
`scripts/authored/<组>-translations.json`(道藏、易经各走自己的真源)→ 各组 `fetch-corpus`,逐书 diff 只许 translation 变 → check-data。
另有 28 条在易经卦页(不在 classics)、未进单元,见 `scripts/.desk-jobs/yiwen-fix/manual.json`,人读。

## 暂缓两件的方案

**hezhongshishou《河中石兽》(课本古文补编第 9 篇)**
- 缺料:本机没有课本页图缓存(10-05 那轮用的是国家中小学智慧教育平台公开页图,未落盘);维基文库不收统编课本,只有阅微草堂底本(即现正文)。
- 口径冲突:10-05 对校时核定《河中石兽》**不在现行统编版**(与滕王阁序等共 12 篇,见 `docs/todo-archive.md` 10-05 条);`docs/guwen-textbook-list.md` 记的「七下」是 2017 旧版。
  按 CLAUDE.md「凡**现行**统编版课本收录的篇目,正文依课本」,它本不该换。要换须 owner 改口「依旧版七下」,并由主会话(经 owner 同意下载)取旧版七下该课页图。
- 料到后的做法:代理对页图只报差异写 `scripts/sources/guwen/textbook-diffs/diff-kewen-9.json` + 独立代理复核 → `gen-guwen-textbook.mjs` → `fetch-corpus guwen`;
  课本分段与现段不同 → 译文 / 锚注 4 / 详注 41 / 白话 / 读法 k 按新段重挂,其中译文与注的重写交 Codex(仿本目录 songci-xu 的 prep/run/validate 再写一件,约 0.3 点)。

**pipaxing《琵琶行》(唐诗三百首第 2 章「七言古诗」第 66–111 段(0 起下标))**
- 评估:**能做到无损**。站内这首是「诗题 1 段 + 序 1 段 + 一联一段」共 46 段,课本的自然段只是在若干联之间换段;
  一联一段的切法不必跟课本走,课本的字句 / 标点差异用 `scripts/corpus/tangshi.config.mjs` 已有的整段 `fixes`({from,to})逐段替换即可,
  段数不变、其后各诗段号不挪。课本分段若要体现,可另加元数据(如章上 `textbookBreaks`),不动段。下游只有「字变了的那几段」的译文 / 锚注 / 详注 / 白话引文要随改,量很小,Claude 或 Codex 都行(≈ 0.1–0.3 点)。
  做不到的只有「课本整章替换」那一路(textbookOverride 是整章级,会挪段号)——不走它。
- 缺料:课本页图本机没有(统编高中语文必修上册第三单元)。需主会话经 owner 同意取页图 → 代理只报差异 + 独立复核 → 写成 fixes。
