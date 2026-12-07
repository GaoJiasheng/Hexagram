# 云同步增量回传(2026-12-07)

走查报告 `docs/desk-audit-2026-11-26.md` P-8 的服务端那一半:`POST /api/sync` 每轮把每个键合并后的整张表回传(划线可到 1MB、时长两千多条),书桌只推改过的条目却每轮收整表。现在改成**增量回传**,向后兼容两个方向。

代码:`server/sync-delta.js`(纯函数)、`functions/api/[[route]].js` 的 `/sync`、`migrations/0009-sync-meta.sql`;网站 `src/features/auth/sync.js` + `storage.js` 的 `applySyncDelta`;书桌 `apps/desk/Desk/Model/Sync.swift`。测试:`server/sync-delta.test.js`、`src/features/auth/sync.test.js`、`apps/desk/DeskTests/SyncDeltaTests.swift`。

## 协议

请求体照旧 `{data}`,**多带一个 `since`**:

| since | 含义 |
|---|---|
| 不带 | 老客户端。回包与改动前逐字相同:`{ok, data}`,每个键都在、整表。 |
| `null` | 新客户端、没有游标(刚登录、或网页这种每轮交整份快照的)。 |
| 数字 | 上一轮回包的 `cursor`(服务端毫秒)。不合法、在未来 5 分钟以外、或早于 60 天前,一律当 `null`。 |

带了 since 的,回包是 `{ok, data, delta: true, cursor, keys}`:

- `cursor`:这一轮的服务端时刻,下一轮原样带回。
- `keys`:服务端认的全部键(书桌据此判断服务端认不认 `reviews`,不再靠「回包里有没有这个键」)。
- `data` 只放客户端需要知道的:
  - **客户端这一轮交上来的**条目 / 键:合并结果与它交的**相同就不回**,不同(云端更新、时间被夹过)才回。键序不计(书桌发来的字典键序是乱的)。
  - **客户端没交的**:`since` 为 null → 全回;否则只回服务端在 `since − 2 分钟` 之后改过的。
  - MAP 类键(`corpusMarks corpusNotes bookmarks readDays highlights finished reviews drillRecs`)按条挑,`value` 是**部分表**,客户端逐条并入(本来的并入规则就是逐条比 `at`,不用改)。SCALAR(`settings quoteTheme reading readPos recentHexagrams notes`)整值有变才回,连 `at` 一起比;`divinations` / `progress` 整值合并,值变了才回、只比值。
  - 回包里没有的键:本机那份就是对的,不动(**不是**「云端为空」)。

两分钟回看窗口:请求是「先读、合并、再写」,两个并发请求里,后读的那个可能看不到先发起、晚提交的写;各边缘节点时钟也有毫秒级差。回看两分钟盖住这两样,代价是近两分钟内改过的条目可能多回一次(并入是幂等的)。

### 删除

沿用现有约定:MAP 类删除一律是墓碑 `{deleted:true, at}`(网站书签 / 收藏 / 批注、书桌划线 / 学完都已如此),墓碑也是一条记录,改了照样带新时刻、照样增量回传。服务端**从不清墓碑**;日后若要清,只清比 60 天(游标最长有效期)更老的,超龄游标自动整表重来,删除不会漏传。
不走墓碑的硬删只有两处,都与增量无关:网页本机 `readDays` 超 400 天的修剪(本就不该再拉回来——老协议每轮整表反倒把它们送回来再被修掉)、`DELETE /api/me/reading` 删整行(关掉「计入账号」,客户端本就不再收 readDays)。

## 服务端怎么知道「什么时候改过」

`user_data` 加一列 `sync_meta TEXT`(迁移 0009,只做加法),JSON:

```
{ u: 写入时的 updated_at, c: 整值最后变化的服务端时刻, b: MAP 各条的基线时刻, r: { 条目键: 该条最后变化的服务端时刻 } }
```

- 新行:`b = c = 写入时刻`,`r` 空(不逐条记)。之后哪条合并结果与云端原来那条不是同一个对象(新增 / 客户端那条更新),就 `r[键] = 本轮时刻`。
- 条目的改动时刻 = `r[键] ?? b`。
- **护栏 `u`**:只有新代码会写 sync_meta。若哪天回滚到旧代码、它只改 `value / updated_at`,`updated_at` 就对不上 `u`,这一行的 sync_meta 作废,退回保守估计:MAP / 集合键(旧代码写的 `updated_at` 本是服务端时刻)全表按 `updated_at` 算;SCALAR(`updated_at` 是客户端时刻)当「刚改过」回一次,并顺手补写 sync_meta(补记成「回看窗口之前一点」,本客户端下一轮不重复收,游标更早的别的客户端照样拿到)。迁移前就有的行(sync_meta 为 NULL)同此处理。
- 远端**还没跑迁移**时:`SELECT … sync_meta` 报 no such column → 退回老查询、整表回传、不写 sync_meta;新客户端见回包没有 `delta` 自会整表处理。所以先发代码不会弄坏同步,只是那段时间没有增量。
- 老客户端照常能写;它写的改动同样记进 sync_meta,新客户端按游标拿得到。

不清理 `r`:每条约多 30–50 字节(时长 2500 条约 100KB),D1 单行上限 2MB,划线单键上限 1MB,够用。

## 客户端

- **网站**:每轮交的就是整份快照,所以**固定带 `since: null`、不记游标**——服务端回的恰是「与这份快照不同的」,一次过算准,没有游标漂移、换账号、导入备份之类的状态问题。回包 `delta: true` → `applySyncDelta`(MAP 键逐条盖进本机那份,其余整值替换,没回的键不动);没有 delta 标记(老服务端)→ 原来的 `applySyncSnapshot` 整表替换。在途期间本机有改动就丢弃回包,照旧。
- **书桌**:只推改过的条目,所以要游标。`Meta.cursor`(可选,老版本存的 Meta 解得出);登录 / 登出 `meta = Meta()` 即清,下一轮带 `null` 整表。
  - 回包 `delta: true` 且三张逐条表都并进去了 → 记下 `cursor`;某张表一时读不出(`held`,云端的没并)→ 游标不前进,下一轮从旧游标再取。
  - 回包没有 `delta`(老服务端)→ 游标作废,整表照旧。
  - 整值键 `readPos` / `settings`:书桌推它们时要拿云端那份做底(只改自己那几项),增量回包里没变就不回,所以本机缓存云端那份(`Meta.cloud`,JSON 的 `{value, at}`)。回了就更新缓存;第二轮交上去的、回包里没有 = 合并结果就是交上去的,缓存记交上去的那份;老服务端整表 → 照回包重建。每轮拿缓存补齐「云端视图」再走原来的并入与进度冲突检测(内容包没下完的书下一轮还会再看到)。
  - 第二轮(推 readPos / settings)也带同一个游标,否则就成了老客户端、整表回传;这一轮回包里的逐条表不并,游标也不动,下一轮会再取到。

## drillRecs:背诵与自测记录(2026-12-07 加键)

网站读法页「背诵与自测」的「会了 / 再来」记录(949be18e 起只在本机)入云。MAP 类,与 `highlights` 一样逐条按 `at` 新者胜、走增量。

- **形状**:平铺一层 `「<组>#<条>」→ { n 会了几次, last? 最近会了, again? 最近再来, at }`,删除走墓碑 `{deleted:true, at}`(眼下两端都没有删除入口,读时跳过墓碑)。
  - 组 = 网站 `reciteKey` / `quizKey`:背诵 `<书桌书 id>|recite|<背诵组名>`,自测 `<书桌书 id>|<题型>[|<背诵组名>]`(接下句带组名);条 = 记录键(`章.段[.k]`、`章`、`章.列举名`、卦序……),与书桌同一套。分隔用 `#`(组名、记录键里都没有;解析时按**第一个** `#` 切)。
  - `last` / `again` 是 **Unix 秒**(可带小数),字段与单位同书桌 `ReciteStore.Rec`,书桌日后解码不用换算;`at` = `max(last, again)` 的 ISO——记录本身就带「最后一次动它」的时刻,所以「较晚的一次会了 / 再来」胜出。代价:两台设备在同一条上都点了「会了」,`n` 只记较晚那台的(`n` 页面只用来判 `> 0`,不影响「会不会」)。
  - 949be18e 那一版本机存的是两层 `{组: {条: Rec}}`、毫秒:`getDrillRecs` / `markDrill` 读到即摊平换秒写回;`getSyncSnapshot` 交之前也先摊平(没打开过背诵的老数据不会把「组」当一条记录推上去)。
- **上限**:单键 1MB(一条约 120 字节,上万条也够);整包上限随之 5MB → 6MB。
- **兼容**:老网页客户端不交这个键,服务端保住云端那份;回包多一个键老网页 / 老书桌都不认、不受影响(书桌 `RemoteTables` 只取自己认的键)。**新网页客户端遇到没有这个键的老服务端会整包 400**——所以服务端必须先上(网站静态与 functions 同一次 Pages 部署,天然同时)。
- **书桌接不接(评估,暂不接)**:键形态对得上——书桌 UserDefaults 的 `desk.recite.<书>|<组>` ↔ 云端组 `<书>|recite|<组>`,`desk.quiz.<书>|<题型>[|<组>]` ↔ `<书>|<题型>[|<组>]`(命理底座 `desk.quiz.mingli|<题型>` ↔ `mingli|<题型>`,网站不读,原样保住),`Rec` 直接解码。组名网站侧过了 `webWording`(「书桌」→「本站」),80 本读法包的背诵组名与接下句组名里都没有会被改写的词,眼下一致;日后若有,书桌那边要用同一套改写再拼键。
  这次没接,因为改动出不了 `Model/Sync*.swift`:`ReciteStore`(`Screens/ReciteScreen.swift`)与 `QuizStore`(`Model/Quiz.swift`)各持一份私有的内存缓存 `groups`、`mark()` 不记「改过哪条」。同步层若绕过它们直接写 UserDefaults,下一次 `mark()` 会拿旧缓存把整组写回、把刚并进来的别处记录抹掉;要推「只改过的条目」也得在 `mark()` 里打脏标。接的时候要做三件:① 两个 store 各加 `applyRemote`(更新缓存 + UserDefaults + 通知界面)和脏标(仿 `ReviewStore.dirty`);② `Sync.swift` 加一张 `drillRecs` 表(wire / parseRemote / applyRemote,仿 `reviews`);③ 仿 `reviewsOK`,回包 `keys` 里有 `drillRecs` 才推。这几处与书桌代理正在改的界面文件重叠,留给书桌那边一起做。

- **验证(12-07 下午)**:vitest——服务端逐条合并 / 墓碑 / 单键 1MB / 三大键顶格仍在整包上限内(`server/desk-backend.test.js`)、两台设备按游标只拿到新改的那条(`server/sync-delta.test.js`)、网站本机平铺与旧形状摊平(`src/features/yijing/storage-sync.test.js`)、增量回包逐条并入不动本机别的条(`src/features/auth/sync.test.js`)。本机后台实测:干净 worktree(HEAD)`npm run build` → `wrangler pages dev dist --port 8790`(本地 D1)+ 本次新建的本地测试账号,另一端是只连 127.0.0.1 的小脚本(Bearer):另一端交一条「再来」→ 网站登录后首轮回包 `delta:true`、本机有了;网站本机预置一条旧两层形状的记录 → 交上去的是摊平的、秒制的;网站上滑判「会了」→「立即同步」→ 另一端拉到;另一端打墓碑 → 网站同步后本机那条变墓碑、`getDrillRecs` 不再算它;老形态请求(不带 since)回包 16 键整表。没对远端 D1、线上站点发过任何请求。

## 发版顺序

1. **远端 D1 执行迁移 0009**:`npx wrangler d1 execute hexagram-db --remote --file=migrations/0009-sync-meta.sql`。执行前可先 `SELECT sql FROM sqlite_master WHERE name='user_data'` 核一下是五列(`user_id key value updated_at` + 主键 / 外键)。
2. **发网站(含 functions)**。即使 1 没做,新代码也会退回整表,不报错——但做了 1 才有增量。
3. **发书桌**。书桌遇老服务端自动整表,所以顺序反了也不坏事,只是没有增量。
4. **drillRecs(12-07 加键)**:网站(含 functions)先于任何会同步这个键的书桌包上线;书桌包自己也要按回包 `keys` 判断服务端认不认再推(同 `reviews`),否则遇老服务端整包 400。网站自身静态与 functions 同一次部署,不存在「新网页 + 老服务端」;不需要 D1 迁移。

## 验证情况

- vitest:纯函数(readSince / sameJson / readMeta / nextMeta / selectDelta)、接口(老客户端回包形状不变 · 两台设备改 → 只拿到那条 → 墓碑 → 再拉为空 · 交上来的旧条目被盖 · SCALAR 有变才回 · 老客户端写的新客户端拿得到 · 回滚护栏与自愈 · 迁移前的行 · 没迁移时退回整表 · 迁移 0009 在现有结构上跑通)、网站客户端(增量逐条并入、老服务端退回整表)。
- 书桌单测:回包读法与整值缓存(老服务端整表 / 增量补缓存 / 交上去的被省略)、部分表并入不丢本机条目。
- 书桌全套 DeskTests 192 执行 192 过(干净工作树:HEAD + 本次改动)。
- **本机后台实测(12-07 凌晨)**:`wrangler pages dev dist --port 8788` + 本地 D1(`--local` 跑了 0009)+ 本次新建的本地测试账号,「另一端」是一个只连 localhost 的原生形态小脚本(Bearer、带游标)。没对远端 D1、线上站点发过任何请求。
  - 网站:登录后首轮回包 `delta:true`;另一端交一条划线 → 网站「立即同步」,回包 data 里**只有那一条**,本机 highlights 有了;网站在卦页点「收藏此卦」→ 同步 → 另一端拉到 `bookmarks.1`;点「取消收藏」→ 同步 → 另一端拉到墓碑;另一端把那条划线打墓碑 → 网站同步后本机那条变墓碑。老形态请求(不带 since)回包仍是 `{ok, data}` 15 键整表。
  - 书桌(iPad A16 模拟器,`DESK_LOGIN` 登本机账号):登录首轮 `pull① delta=true`,本机原有 49 条划线、309 条时长推上去,另一端拉得到;另一端新加一条划线 → 书桌回前台拉到,本机有了;另一端打墓碑 → 书桌再拉,本机那条变删除;第一轮回包里见 `keys` 含 reviews,第二轮即推温习卡。书桌那头**发起删除**没在模拟器上点(本会话拿不到模拟器操作权限);删除推上去走的仍是原来的「只推改过的条目」路径,未改动,服务端一侧有单测。
  - 看到的一个特性:客户端自己交的条目,下一轮仍会被回一次(它的改动时刻落在下一轮游标的两分钟回看窗口里);再下一轮就没有了。幂等,量只是上一轮改过的那几条。
