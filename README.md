# hexagram · 观象

一个人做的古籍研读站：<https://hexa.gavin.pub>。原文、白话译注、字词注释、每章延伸，多数章节另有一篇白话长文与图解。收书见站内书架与 [llms.txt](https://hexa.gavin.pub/llms.txt)，这里只列各组：

- **易道**——易经研习（六十四卦与十翼全文译注、八宫纳甲、推演工作台、学堂、春秋筮例）／ 道藏研读（道德经、庄子、列子、文子与丹道诸经）
- **儒 · 释 · 心学**——诗经、四书、孝经、荀子、颜氏家训、近思录 ／ 心经、金刚经、坛经、维摩诘经等 ／ 传习录、大学问
- **诸子**——法家、墨家、兵家（武经七书）、纵横家
- **集部**——唐诗三百首、宋词三百首、元曲选、古文观止与课本古文补编
- **中医典籍**——黄帝内经（选篇）、伤寒论、金匮要略、神农本草经、难经。**研习不诊疗**
- **谋略杂纂**——长短经、菜根谭、围炉夜话、小窗幽记；另有《天下无谋》五部，⚠ 学界多判为**托名或现代伪作**，取文献批判视角
- **命理典籍**——渊海子平、子平真诠、滴天髓阐微、三命通会、紫微斗数全书等。**研习不断命**：排盘台与安星页只照书中规则排结构，不作断语

横贯全站的还有名句集、人物志、时间轴、义理专题、百家争鸣、划线与札记。同源的 iOS App 有两个：**观象**（本站的打包版，离线可读）与 **观象 · 书桌**（`apps/desk`，SwiftUI 原生，专为一本书精读）。

译文、注疏、延伸与白话主要由大模型起草，经程序校验引文、站主审校；仅供研习参考。

平台是**配置驱动的分站**：加站在 `src/sites/registry.js` 登记，平台代码不动。

前端为 React 19 + Vite，经文数据构建期生成，个人研习数据默认存 localStorage（可导出导入），登录后可云同步；Cloudflare Pages Functions（Hono）+ D1 承载可选账号与云同步、评论、匿名阅读统计，接口不可用时不影响阅读。支持静态/PWA 资源托管与首访后离线阅读。

## 快速开始

```bash
npm install
npm run dev
```

## 常用命令

```bash
npm run dev            # 开发服务器
npm run build          # 生产构建
npm test               # vitest(推演引擎单测)
npm run data:fetch     # 易经管线:维基文库《周易》抓取生成
npm run data:fetch-dao # 道藏管线:六部经典抓取生成
npm run check-data     # 数据校验(结构/繁简哨兵/译注覆盖/注疏锚点),数据变更后必须通过
```

## 文档与数据

- 设计稿(唯一规格,按期增量):[一期](docs/yijing-design.md) · [二期](docs/yijing-design-v2.md) · [三期](docs/yijing-design-v3.md) · [四期](docs/design-v4.md) · [五期](docs/design-v5.md) · [六期](docs/design-v6.md) · [七期](docs/design-v7.md) · [八期](docs/design-v8.md) · [九期](docs/design-v9.md) · [十期](docs/design-v10.md) · [十一期](docs/design-v11.md) · [十二期](docs/design-v12.md) · [十三期](docs/design-v13.md) · [十四期](docs/design-v14.md) · [十五期](docs/design-v15.md) · [十六期](docs/design-v16.md) · [十七期](docs/design-v17.md) · [十八期·诸子](docs/design-v18.md) · [十九期·中医](docs/design-v19.md)
- 实现者指引:[CLAUDE.md](CLAUDE.md)
- 经文原文一律来自数据管线(维基文库,繁转简),不可手改;白话译文与注疏为人工内容,存于 `scripts/authored/` 与 `src/data/*/zhushi*`。

## 授权范围

本仓库**分两层授权**：

- **源代码** —— [MIT](./LICENSE)（`src/**/*.{js,jsx,css}`、`scripts/`、`ios/`、根目录配置）
- **原创文字与图** —— [CC BY-NC 4.0](./LICENSE-CONTENT)（白话、导读、译注、延伸、辩题、观书文章等）

`hexagrams.json`、`classics/*.json` 等管线数据中的**公版古籍原文本身属于公共领域**，不在任何一层的授权范围内；其录入与校点来自维基文库，按 CC BY-SA 使用。若文件同时包含古籍原文与原创译注，只有原创部分受协议覆盖。

各类素材的权利人、许可与来源依据，见 [COPYRIGHT.md](./COPYRIGHT.md)。

## 目录

```
docs/                       设计稿(v1–v7)
scripts/                    数据管线(fetch-data/fetch-dao/check-data)与共享库
scripts/authored/           人工内容(译文、拼音、提要、卦主)
functions/api/              Cloudflare Pages Functions(Hono)接口
schema.sql                  D1 六表初始化 DDL
src/data/yijing/            易经生成数据(64 卦/经传)+ 注释与注疏(人工)
src/data/dao/               道藏生成数据(六部)+ 注疏(人工)
src/features/yijing/        易经模块页面/组件/推演引擎(纯函数+单测)
src/features/dao/           道藏模块页面与装载
```

## 部署

默认按根路径托管(Vercel/Netlify/Cloudflare Pages 直接可用);GitHub Pages 子路径需同时设 vite.config.js 的 `base` 与 Router 的 `basename`。
