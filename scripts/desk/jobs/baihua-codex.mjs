#!/usr/bin/env node
// baihua-codex:观数缺的白话(紫微斗数全书、命理探原)交给 Codex 写(owner 2026-12-16:紫微第 38 章试写两稿后拍板「让 CodeX 写起来」)。
// 写法照第 38 章第二稿(加厚版):在 gen-baihua-wf.mjs 原提示语上加四条改法(说人话 / 免责集中说 / 放回全书讲透 / 只用「」),
// 图 5–8 张,全书原文拷进 Codex 工作目录让它自己找互见材料。产物只进暂存,Claude 抽读后再装配。
//
//   node scripts/gen-baihua-wf.mjs mingli ziwei && node scripts/gen-baihua-wf.mjs mingli tanyuan   # 先生成提示语(只含缺章)
//   node scripts/desk/jobs/baihua-codex.mjs prep
//   CODEX_MODEL=gpt-6-astra CODEX_EFFORT=xhigh CODEX_TIMEOUT_MIN=45 CODEX_QUOTA_LINE=97 \
//     node scripts/desk/jobs/baihua-codex.mjs run [--concurrency 2] [--limit N] [--dry-run]
//   node scripts/desk/jobs/baihua-codex.mjs stats                  # 每章字数 / 图数 / 免责句数 / 比喻提示
//   node scripts/desk/jobs/baihua-codex.mjs collect [书] [--from N --to M]  # → result-*.json,交 assemble-baihua.mjs
//
// 账号可用模型(2026-12-15 实测):gpt-6-astra、gpt-6.1-sol;6.2-sol / 6.2-astra / 6.3-astra 服务端拒(ChatGPT 账号不开放)。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { ROOT, jobDir, rj, wj, len, runUnits, cliOpts } from './jobs-lib.mjs'

const JOB = process.env.BAIHUA_JOB || 'baihua-codex'   // 另起一批用别的名,互不清空(12-24 新 14 部用 baihua-new)
const DIR = jobDir(JOB)
const NEWB = { chuanxilu: ['xin', '传习录'], changduanjing: ['moulue', '长短经'], liji: ['ru', '礼记'], baiyujing: ['fo', '百喻经'], xiangshan: ['xin', '象山语录'], guanzi: ['fa', '管子'], baopuzi: ['dao', '抱朴子内篇'], sanzijing: ['meng', '三字经'], baijiaxing: ['meng', '百家姓'], qianziwen: ['meng', '千字文'], dizigui: ['meng', '弟子规'], zengguang: ['meng', '增广贤文'], shenglvqimeng: ['meng', '声律启蒙'], liwengduiyun: ['meng', '笠翁对韵'], youxueqionglin: ['meng', '幼学琼林'], longwenbianying: ['meng', '龙文鞭影'] }
const BOOKS = process.env.BAIHUA_BOOKS ? process.env.BAIHUA_BOOKS.split(',') : ['ziwei', 'tanyuan', 'nanjing', 'sanming']   // 次序即跑的次序
const CORPUS = { nanjing: 'zhongyi', ...Object.fromEntries(Object.entries(NEWB).map(([k, v]) => [k, v[0]])) }
const corpusOf = (b) => CORPUS[b] || 'mingli'
const TITLE = { ziwei: '紫微斗数全书', tanyuan: '命理探原', nanjing: '难经', sanming: '三命通会', wuxingdayi: '五行大义', ...Object.fromEntries(Object.entries(NEWB).map(([k, v]) => [k, v[1]])) }

const pubOf = (book) => { const f = path.join(ROOT, `src/data/${corpusOf(book)}/baihua/${book}.json`); return fs.existsSync(f) ? rj(f) : {} }
function parseWf(book) {
  const s = fs.readFileSync(path.join(ROOT, `scripts/.baihua-${corpusOf(book)}-${book}-wf.js`), 'utf8')
  const grab = (k) => JSON.parse(new RegExp(`const ${k} = (.*)\\n`).exec(s)[1])
  const schemaLit = /const SCHEMA = (\{[\s\S]*?\n\})\n/.exec(s)[1].replace(/\/\/[^\n]*/g, '')
  const schema = new Function(`return ${schemaLit}`)()
  return { units: grab('UNITS'), text: grab('TEXT'), draft: grab('DRAFT'), schema }
}

function prep() {
  fs.rmSync(path.join(DIR, 'in'), { recursive: true, force: true })
  let n = 0
  for (const book of BOOKS) {
    if (!fs.existsSync(path.join(ROOT, `scripts/.baihua-${corpusOf(book)}-${book}-wf.js`))) continue
    const wf = parseWf(book)
    const have = new Set(Object.keys(pubOf(book)))
    const cls = rj(path.join(ROOT, `src/data/${corpusOf(book)}/classics/${book}.json`))
    // 全书原文 + 站内译文(瘦身版),供 Codex 自己检索互见材料
    wj(path.join(DIR, 'book', `${book}.json`), { title: cls.title, chapters: cls.chapters.map((c) => ({ no: c.no, title: c.title, paragraphs: c.paragraphs.map((p) => ({ original: p.original, translation: p.translation || '' })) })) })
    for (const u of wf.units) {
      if (have.has(String(u.no))) continue
      const name = `${book}-${String(u.no).padStart(3, '0')}`
      const draft = wf.draft[u.no].split('__CHTEXT__').join(wf.text[u.no] || '')
      wj(path.join(DIR, 'in', name + '.json'), { name, book, no: u.no, title: u.title, chars: u.chars, draft, schema: wf.schema })
      n++
    }
  }
  console.log(`→ ${n} 个单元`)
}

// 三命卷六有几十条一两句话的格局(最短 16 字),照 6000 字写只会注水:另设两档短的
const band = (c, book) => book === 'wuxingdayi' && c < 60 ? { words: '约 1500–2500 字(原文只有一句分段目录:讲清这一章为什么这样分、各段各管什么、先后次序的道理,与后面几章怎样接上;宁短勿注水)', min: 1200, figs: '1–2 张(其中一张画出本章的分段)', minFig: 1 }
  : book === 'sanming' && c < 60 ? { words: '约 2200–3200 字(原文只有一两句:讲清这个格怎么成立、为什么取这个名、与邻近哪几格同类或相对即可,宁短勿注水)', min: 1700, figs: '2–3 张', minFig: 2 }
  : book === 'sanming' && c < 150 ? { words: '约 3500–5000 字(原文很短,宁短勿注水)', min: 2700, figs: '3–4 张', minFig: 3 }
  : book === 'changduanjing' ? (c < 1500 ? { words: '约 4500–6500 字(与同书已有各篇相当,宁短勿注水)', min: 3600, figs: '3–5 张', minFig: 3 } : { words: '约 6000–8500 字(分几段,每段挑关键句深读,次要句并讲带过,不必逐句翻全篇)', min: 4800, figs: '4–6 张', minFig: 4 })
  : book === 'chuanxilu' ? { words: '约 2800–4200 字(与同书已有的分条各篇相当:一条讲透一两个意思,宁短勿注水)', min: 2300, figs: '3–4 张', minFig: 3 }
  : corpusOf(book) === 'meng' ? { words: '约 3500–5500 字(原文是给孩子念的短句:讲清典故、教法与时代,宁短勿注水)', min: 2600, figs: '3–5 张', minFig: 3 }
  : book === 'baiyujing' ? { words: '约 2800–4200 字(一则短故事:讲清故事、笑点在哪、它说的是哪一种糊涂、今天在哪里还会遇见,宁短勿注水)', min: 2200, figs: '2–4 张', minFig: 2 }
  : c < 150 ? { words: '约 6000–8500 字', min: 4500, figs: '5–7 张', minFig: 4 }
  : c < 1500 ? { words: '约 8000–11000 字', min: 6000, figs: '6–8 张', minFig: 5 }
  : { words: '约 9000–12000 字(长章:分几段,每段挑关键句深读,次要句并讲带过,不必逐句翻全篇)', min: 6500, figs: '6–8 张', minFig: 5 }

// 第 38 章第二稿用过的四段语气样本(Claude 写的《问陀罗》,已上线)
const STYLE = `> 玩过角色扮演游戏的人都见过角色卡。最上面一栏是基础属性：「力量高，防御低，行动迟缓」；下面一栏写着「与某某同队时触发某效果」；再往下是「在山地加成，在水域减益」；最后还有一行小字：「职业为战士时额外加成，职业为法师时持续掉血」。同一个角色，放进不同队伍、不同地图、配上不同职业，打法和结局就全不一样。没有哪个老玩家会因为卡上写着「防御低」就断定这个角色没用，因为大家都知道，卡上的每一行都是带条件的。

> 细看会发现，这四句彼此打架：又刚又猛，却又暗地里常流泪；又威猛，做事却又进退不定。照现代人的直觉，一个人要么硬，要么软，怎么能硬软同时出现？可书的脑回路恰恰在这里。它写的不是一种单纯的「凶」，而是一种拧巴的质地：外面硬，里头拧；力气不小，却总有什么东西拽着，冲不出去，也收不回来。

> 「横」是「横财」「横祸」的那个横，意思是不按常理、突然而来。前一句讲性情，这一句讲轨迹。书里的推理是一条直线：性子刚，敢冲，所以能「横成」；做事进退不定，守不住，所以又「横破」；起落都快，人就落不了地，于是「飘荡不定」。`

const DOMAIN = {
  chuanxilu: '心学这一条要讲透:谁在问、他卡在哪、阳明怎样把问题翻过来答;这一条用到的话头(心即理、知行合一、格物、致良知、诚意、事上磨)在全书别的条里怎么说;所驳的朱子或时人之说照两边的话讲,不判输赢;不作鸡汤、不作成功学。篇内人物只写站内原文和通行小传写到的。',
  changduanjing: '长短经这一层要讲透:这一节史事是谁对谁、为什么此时说这番话 / 做这件事、结果如何;赵蕤为什么把它放进《七雄略》(封建与郡县)或《三国权》(险与德)这条线里,他的用意落在哪一句;他用的是旧史删节本,与《史记》《三国志》《战国策》通行说法有出入的地方如实点明,他书只可概述、不编造原句。守思想史与史论视角:不影射现代政治,不当权术教程;原文长的只挑关键句深读。',
  wuxingdayi: '五行大义这一层要讲透:萧吉怎样给这一门学问分科,分出来的每一段在后面哪一章展开(到 book.json 里找原话),这个次序说明他怎么看五行;它是隋代的总结之书,不背书、不教推算。',
  nanjing: '难经这一层要讲透:这一难问的是什么、答案怎样推出来(脉、藏府、经络、荣卫、五输、补泻哪一层),与《素问》《灵枢》相关说法的同异(他书只可概述,不要编造他书原句),在八十一难的分组里居什么位置、与前后哪几难相接。守「研习不诊疗」:只讲古人的说理与医学史,不述疗效、不教诊脉用针、不作养生建议。',
  liji: '礼记这一层要讲透:本篇讲的是哪一类礼(仪节、丧祭、制度、通论),那套仪节实际怎样做、背后的道理是什么、谁在问谁在答;成篇年代与归属有几说的如实讲;不作现代礼仪教程。',
  baiyujing: '譬喻这一层要讲透:故事好笑在哪、寓意段把它比作什么、佛家原来要说的那个意思;不劝信、不讲果报,也不写成励志故事。',
  xiangshan: '心学这一层要讲透:本录里反复出现的几个意思(先立其大、发明本心、辨志、减担)各由哪一条说出;与朱熹的分歧照两边的话讲,不判输赢;不作鸡汤。本篇很长,挑关键的几组条目深读。',
  guanzi: '管子这一层要讲透:本篇主张什么、靠什么道理推出来、放在当时解决什么问题;它在书里属哪一家的话(法、道、阴阳、轻重),成篇年代的诸说;不影射现代政治、不当权术教程。',
  baopuzi: '抱朴子这一层要讲透:葛洪在跟谁辩、对方的理由是什么、他怎样驳;方术记载按科技史与宗教史讲,涉铅汞砷的写明有毒,不述做法、剂量与功效,不下成仙长生断语。',
  ...Object.fromEntries(['sanzijing', 'baijiaxing', 'qianziwen', 'dizigui', 'zengguang', 'shenglvqimeng', 'liwengduiyun', 'youxueqionglin', 'longwenbianying'].map((k) => [k, '蒙学这一层要讲透:这一节教学童什么、怎么教(识字、对仗、典故、规矩),关键典故各讲清是谁的什么事、见于何书;旧规矩与旧观念照实说明时代,不美化、不劝人照做;拿不准的出处写待考,不编。'])),
  sanming: '三命这一层要讲透:本篇的术语 / 格局 / 神煞在八字体系里属哪一层(干支五行、纳音、十神、格局、神煞、古法禄命),万民英引了哪些前人歌诀与说法、怎样取舍,书里自举的例造怎样印证(只照书里说的讲,不替例主下断语),与本书别篇相同或相对的格。底本有异体与误字,释义以站内译文为准。',
  ziwei: '斗数这一层要讲透:星曜在体系里的归类(北斗 / 南斗、主星 / 助星 / 煞星)、与谁成对、被谁制化、庙旺与会照怎样改写本章的断语;赋论里的格局名若本书没有,只能说「后世常称」。',
  tanyuan: '子平这一层要讲透:本篇讲的术语在八字体系里的位置(干支五行、十神、格局、用神、神煞、纳音等哪一层),袁树珊引了谁、按语怎样取舍前人,与本书别篇及《渊海子平》《三命通会》《子平真诠》《滴天髓》的异同(他书只可概述,不要编造他书原句)。',
}

// 免责 callout 里那一句,按书换(命理各书与难经沿用原句)
const DISCLAIM = {
  chuanxilu: '本站照录原书,放回宋明理学的争论里读,不当励志语录',
  changduanjing: '本站照录原书,当史论来读,不影射今天、不当权术教程',
  liji: '本站照录原书,讲古代礼制与思想,旧时的尊卑男女之别照实说明时代,不当现代礼仪教程',
  baiyujing: '本站照录原书,当譬喻文学与佛教文献来读,不劝信、不讲果报',
  xiangshan: '本站照录原书,放回宋代理学的争论里读,不当励志语录',
  guanzi: '本站照录原书,放回战国的语境里读,不影射今天、不当权术教程',
  baopuzi: '本站照录原书,当宗教史与科技史文献来读;书中丹药多含铅、汞、砷,有毒,不可仿制、不可服食',
  ...Object.fromEntries(Object.entries(NEWB).filter(([, v]) => v[0] === 'meng').map(([k]) => [k, '本站照录原书,当教育史文献来读,旧时的规矩与观念说明时代,不劝人照做'])),
}
const MING = (b) => !NEWB[b]
const BASICS = {
  chuanxilu: '王守仁其人与龙场悟道、《传习录》三卷由谁分录、心即理 / 知行合一 / 致良知各是什么意思(三卷总说与 1-1 至 3-11 各条已写过)——',
  changduanjing: '赵蕤其人与《长短经》的编法、书名「长短」的意思、《七雄略》《三国权》两卷各自的总纲(第六、第七卷总说已写过)——',
  wuxingdayi: '萧吉其人与《五行大义》在隋代成书、在中国久佚而由日本传回的经过、五行生克入门——',
  liji: '《礼记》是什么书、大小戴之分、三礼是哪三部、郑玄注与孔颖达疏、本站只选了若干篇——',
  baiyujing: '《百喻经》旧题僧伽斯那撰、求那毗地译,故事加寓意的两段体例、「痴华鬘」的书名——',
  xiangshan: '陆九渊其人、鹅湖之会、朱陆异同的大略、语录由几位门人分录——',
  guanzi: '《管子》旧题管仲而实非一人一时之作、稷下学派、经言外言内言等分组、本站只选了若干篇——',
  baopuzi: '葛洪其人、内篇外篇之分、丹药有毒的提醒、「抱朴子」是自号——',
  ...Object.fromEntries(Object.entries(NEWB).filter(([, v]) => v[0] === 'meng').map(([k, v]) => [k, `蒙学是什么、《${v[1]}》的编者与年代、它的句式体例——`])),
  nanjing: '寸口脉与寸关尺、三焦命门之争、《难经》旧题秦越人与问答体例、五行配五藏的基础表、与《内经》的关系——',
  sanming: '万民英其人与本书的汇辑体例、四库本的来历、干支五行与纳音入门、十神总表、古法以年为主与子平以日为主之别——',
  ziwei: '三方四正(本宫 + 两三合宫 + 对宫)、十二宫是什么、庙旺利陷是什么、斗数与子平八字的区别、南斗 / 北斗与主星 / 助星 / 煞星的分类、旧题陈抟实为明清间成书——',
  tanyuan: '袁树珊其人与本书的汇辑体例、1937 订正本、干支五行与生克的入门、十神的总表、子平与斗数之别——',
}
function siblings(inp) {
  const rows = []
  const add = (no, d) => d?.subtitle && no !== inp.no && rows.push(`- 第 ${no} 篇:${d.subtitle}`)
  const pub = pubOf(inp.book)
  for (const [no, d] of Object.entries(pub)) add(/^\d+$/.test(no) ? Number(no) : no, d)
  const od = path.join(DIR, 'out')
  if (fs.existsSync(od)) for (const f of fs.readdirSync(od).filter((x) => x.startsWith(inp.book + '-'))) { const o = rj(path.join(od, f)); if (!pub[String(o.no)]) add(o.no, o.data) }
  return rows.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).join('\n')
}

const instruction = (u) => {
  const inp = rj(path.join(DIR, 'in', u.name + '.json'))
  const b = band(inp.chars, inp.book)
  const bookTitle = TITLE[inp.book]
  let p = inp.draft
  p = p.replace(/配图\(每章 2–4 张,/, `配图(**本篇为加厚版:${b.figs}**,`)
  p = p.replace(/篇幅:[^\n]*/, `篇幅:**加厚版,${b.words}**。`)
  p = p.replace(/存到你的 scratchpad 目录下\(文件名带上「[^」]*」以免与别的代理撞车\)/, '存到当前工作目录的 result.json(命令里写它的绝对路径)')
  p = p.replace(/\*\*存文件只是为了自查[\s\S]*$/, '').replace(/\n只返回结构化结果。\s*$/, '')
  return `${p}

━━━━━━━━━━━━━━━━━━━━
【加厚版写法——同组已上线的一篇试写稿被人工审读挑出四个毛病,本篇一开始就避开】

一 · 要「白话」,别写成研究笔记。不要「观念结构」「形象资源」「文本内部的技术尺度」这类论文腔。每个抽象处落一个具体比喻或生活场景(各管一处,别一个比喻贯到底,也别堆砌);多写「书的脑回路是这样的:……所以……于是……」式的推理链;句子短,少用「其」「之」「此」与长定语。下面是本站已上线同类篇的几段,**学语气与讲法,不抄内容**:

${STYLE}

二 · 免责话、防御句集中说一次,正文别「护着自己写」。红线照守,但开头立骨架处用一个 callout(tone 取 mute 或 warn)交代「${DISCLAIM[inp.book] || '本站照录原书、不背书、不教排盘论命'}」,落地处再收一次,其余段落正常讲书。对${MING(inp.book) ? '女命、僧道、贵贱等' : ''}旧时偏见的批判保留,讲一次讲透即可。
同组上一篇自动稿的毛病是满篇防御句:「不能」18 处、「并不」10 处,而本站同类好稿全篇只有 2–5 处。下面这类句子**一句都不要写**:
  ✗「不能据此把这些话都坐实为陈抟亲授。」  ✗「这里并没有细说……因而也不必替它编出一段性格成长史。」
  ✗「不过,比方到这一步就该停:……」  ✗「把接不上的地方留在眼前。」  ✗「相邻篇章能补充词义,也要各守自己的说话范围。」
  ✗「不能径直换成现代医学上的疾病名」「并不是把人说成别的物种」(读者本来就不会这么想,不必预先辩解)
要讲分歧就正面讲「这里有两种读法:一是……二是……,原文没交代哪种对」,一处说清,不要每段都退半步。
**硬指标:正文(quote 与 figure 以外)里「不能 / 不宜 / 不该 / 不必 / 并不 / 并非 / 不等于 / 不代表 / 不意味 / 不证明」合计 ≤ 10 处;交稿前自己数一遍**(例:\`node -e 'const t=JSON.stringify(require("./result.json").blocks.filter(b=>b.type!=="quote"&&b.type!=="figure"));console.log((t.match(/不能|不宜|不该|不必|并不|并非|不等于|不代表|不意味|不证明/g)||[]).length)'\`),超了就把句子改成正面陈述。
比喻要真用起来:全篇至少 5 处具体比喻或生活场景(「像……」「好比……」「打个比方」),每个比喻展开两三句讲到位,别一提就收。

三 · 放回全书讲透。${DOMAIN[inp.book]}当前目录的 book.json 是《${bookTitle}》全书原文与站内译文(chapters[].no / title / paragraphs[].original / translation),**自己检索**与本章相关的别篇(同一${MING(inp.book) ? '星曜 / 术语 / 格局 / 人物' : '话题 / 术语 / 人物 / 典故'}),挑 6–15 句原话作互见材料。引别篇时:只能在 p 段里用「」行内引述并注明篇名(如「本书《某某》说……」),**不标段号**;quote 块只引本章原文;「站内第 N 段」只指本章。书里没有的具体${MING(inp.book) ? '规则(庙旺宫位、安星细节、格局成立条件)' : '事实(年代、出处、人物事迹、仪节或名物细节)拿不准的'}不要自己补,宁可多用书里的原话。

四 · 引号一律用直角「」,引号里再套用『』,全文不出现 “ ” ‘ ’。

五 · 别和同书别章撞车。读者会一章接一章往下读,同一套开场、同一张基础图连看几十遍就成了套路。
${BASICS[inp.book]}${NEWB[inp.book] && inp.no === 1 ? '本篇是全书第一篇,这些基础就在这里交代:开头用一小节讲清,后面各篇不再重讲;仍以本篇原文为主。' : '这些基础' + (NEWB[inp.book] ? '由第一篇' : '前面各章已经') + '讲过:正文一两句带过即可(可说「本书' + (NEWB[inp.book] ? '第一篇' : '前面几篇') + '已讲过」),**不要再为它们画图、不要再单开一节讲**。'}
每张图都要画**本章独有**的东西(本章的条目、句式、${MING(inp.book) ? '星曜 / 宫位 / 人物' : '人物、器物、场景'}、本章自己的分组与对照)——把章名换掉还成立的图不算数。
开头的共情场景与全篇框架也要换新:下面是本书已写好各章的副题,**别再用相近的立意与比喻**(尤其「转弯」「截图」「名片」「角色卡」这几个已经用滥了):
${siblings(inp) || '(同书各篇正同时在写,看不到彼此的副题:开头的场景、贯穿的比喻与副题,一律从本篇独有的人物、器物或那一句话里长出来;「刷手机」「朋友圈」「开会」「点外卖」「老板」这类谁都会先想到的场景不用。)'}

另外:图要「能直观看到的东西」——${b.figs},类型散开(关系图、对照表、流程 / 条件分支、分组表、时间或次序示意等,金句卡必出 1 张),每张有实际信息量;SVG 文字不重叠不出框,连线别被方框盖住,颜色只用 CSS 变量。refs 与正文里不要出现任何写作过程的说法(「题供」「quote 块」「本稿」「提示」「book.json」之类),读者只看得到文章。
━━━━━━━━━━━━━━━━━━━━

交付方式:完整文章(与下面 schema 同形的一个 JSON 对象 {title, subtitle, centralIdea, blocks})写入当前工作目录的 result.json,用上面的自查命令跑到「✓ 硬项全过」为止;只读当前目录与自查命令,不要改仓库里任何文件。最后一条消息只回一句「已写入」。

schema:
${JSON.stringify(inp.schema)}`
}

const JARGON = /题供|quote ?块|本稿|第[一二]稿|提示语|book\.json|result\.json|schema/
const CURLY = /[“”‘’]/
const NEG = /不能|不宜|不该|不必|并不|并非|不等于|不代表|不意味|不证明/g
const textOf = (d) => JSON.stringify(d.blocks.filter((x) => x.type !== 'figure').map((x) => [x.text, x.items, x.original, x.translation, x.caption, x.steps]))

function validate(u, r) {
  const inp = rj(path.join(DIR, 'in', u.name + '.json'))
  if (!r || !Array.isArray(r.blocks) || !r.title) return { ok: false, why: '缺 title / blocks' }
  const tmp = path.join(DIR, 'tmp', u.name + '.json')
  wj(tmp, r)
  let out = ''
  try { out = execFileSync('node', ['scripts/check-baihua-draft.mjs', corpusOf(inp.book), inp.book, String(inp.no), tmp], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) { out = String(e.stdout || '') + String(e.stderr || '') }
  if (!/✓ 硬项全过/.test(out)) return { ok: false, why: '自查未过:' + out.trim().split('\n').slice(-3).join(' / ').slice(0, 300) }
  const words = Number(/正文约 (\d+) 字/.exec(out)?.[1] || 0), figs = Number(/(\d+) 图/.exec(out)?.[1] || 0), wid = Number(/(\d+) 件/.exec(out)?.[1] || 0)
  const all = JSON.stringify(r)
  if (CURLY.test(all)) return { ok: false, why: '有弯引号' }
  const jg = JARGON.exec(textOf(r)); if (jg) return { ok: false, why: `漏出写作过程用语「${jg[0]}」` }
  const b = band(inp.chars, inp.book)
  if (words < b.min) return { ok: false, why: `正文 ${words} 字,不足 ${b.min}` }
  if (figs + wid < b.minFig) return { ok: false, why: `图 ${figs}+件 ${wid},不足 ${b.minFig}` }
  if (r.featured || r.hero) { delete r.featured; delete r.hero }
  const body = JSON.stringify(r.blocks.filter((x) => x.type !== 'figure' && x.type !== 'quote'))
  const neg = (body.match(NEG) || []).length
  if (neg > 14) return { ok: false, why: `防御句 ${neg} 处(限 10,宽容到 14)` }
  return { ok: true, out: { book: inp.book, no: inp.no, words, figs, widgets: wid, neg, data: r } }
}

function units() {
  const d = path.join(DIR, 'in')
  if (!fs.existsSync(d)) return []
  const order = (f) => BOOKS.indexOf(f.split('-')[0]) * 1000 + Number(f.split('-')[1].slice(0, 3))
  return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort((a, b) => order(a) - order(b)).map((f) => ({ name: f.slice(0, -5) }))
}

function stats() {
  const d = path.join(DIR, 'out')
  const rows = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort() : []
  for (const f of rows) {
    const o = rj(path.join(d, f))
    console.log(`${o.unit.padEnd(12)} ${String(o.words).padStart(6)} 字 · ${o.figs} 图 ${o.widgets} 件 · 免责 ${o.neg} · ${o.tokens} token · ${o.sec}s${o.assembled ? ' · 已装' : ''}`)
  }
  console.log(`共 ${rows.length} 章`)
}

function collect(argv) {
  const book = argv.find((a) => BOOKS.includes(a))
  const num = (k) => { const i = argv.indexOf(k); return i >= 0 ? Number(argv[i + 1]) : null }
  const from = num('--from'), to = num('--to')
  const d = path.join(DIR, 'out')
  const pick = fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => rj(path.join(d, f)))
    .filter((o) => !o.assembled && (!book || o.book === book) && (from == null || o.no >= from) && (to == null || o.no <= to))
  const res = pick.map((o) => ({ corpus: corpusOf(o.book), book: o.book, no: o.no, featured: false, data: o.data }))
  const f = path.join(DIR, `result-${book || 'all'}-${pick.map((o) => o.no).join('_').slice(0, 60)}.json`)
  wj(f, res)
  console.log(`→ ${res.length} 章 → ${path.relative(ROOT, f)}\n装:node scripts/assemble-baihua.mjs ${path.relative(ROOT, f)} && node scripts/desk/jobs/baihua-codex.mjs mark ${path.relative(ROOT, f)}`)
}
function mark(f) { // 装配后把这些章在 out 里标为已装,collect 不再取
  for (const r of rj(path.resolve(ROOT, f))) {
    const p = path.join(DIR, 'out', `${r.book}-${String(r.no).padStart(3, '0')}.json`)
    const o = rj(p); o.assembled = true; wj(p, o)
  }
}


// ── Opus 版(owner 2026-12-16:「用 Opus 把剩下的白话都写掉」,Claude 周额度 60% 为线)──
// 同一份提示语,改成写到固定工作目录;一个 Claude 代理一章,读 prompt.md 照做、写 result.json、自查;
// opus-check 用同一套 validate 收进 out/(格式与 Codex 产物一致,collect / mark 照用)。
const OPUS = path.join(ROOT, 'scripts/.desk-jobs', process.env.BAIHUA_JOB ? process.env.BAIHUA_JOB + '-opus' : 'baihua-opus')
function opusPrep() {
  const done = new Set(fs.existsSync(path.join(DIR, 'out')) ? fs.readdirSync(path.join(DIR, 'out')).map((f) => f.slice(0, -5)) : [])
  const names = []
  for (const u of units()) {
    if (done.has(u.name)) continue
    const wd = path.join(OPUS, u.name)
    fs.mkdirSync(wd, { recursive: true })
    fs.copyFileSync(path.join(DIR, 'book', u.name.split('-')[0] + '.json'), path.join(wd, 'book.json'))
    let p = instruction(u)
      .replace('只读当前目录与自查命令,不要改仓库里任何文件。', `只写 ${wd}/result.json 这一个文件,仓库里别的文件一概不改。`)
      .split('require("./result.json")').join(`require("${wd}/result.json")`)
      .split('当前工作目录的 result.json').join(`${wd}/result.json`)
      .split('当前目录的 book.json').join(`${wd}/book.json`)
      .split('当前工作目录').join(wd)
    fs.writeFileSync(path.join(wd, 'prompt.md'), p)
    names.push(u.name)
  }
  wj(path.join(OPUS, 'names.json'), names)
  console.log(`→ ${names.length} 章:${names.join(' ')}`)
}
function opusCheck() {
  if (!fs.existsSync(OPUS)) return
  let ok = 0
  for (const name of fs.readdirSync(OPUS).filter((x) => /^\w+-(\d{3}|\d+-\d+)$/.test(x)).sort()) {
    const outp = path.join(DIR, 'out', name + '.json')
    if (fs.existsSync(outp)) continue
    const rp = path.join(OPUS, name, 'result.json')
    if (!fs.existsSync(rp)) continue
    let r; try { r = rj(rp) } catch (e) { console.log(`✗ ${name} result.json 解析失败`); continue }
    const v = validate({ name }, r)
    if (!v.ok) { console.log(`✗ ${name} ${v.why}`); continue }
    wj(outp, { unit: name, ...v.out, tokens: 0, sec: 0, by: 'opus' })
    ok++; console.log(`✓ ${name} ${v.out.words} 字 · ${v.out.figs} 图 · 免责 ${v.out.neg}`)
  }
  console.log(`收进 ${ok} 章`)
}

const o = cliOpts()
const argv = process.argv.slice(2)
if (o.cmd === 'prep') prep()
else if (o.cmd === 'stats') stats()
else if (o.cmd === 'collect') collect(argv)
else if (o.cmd === 'mark') mark(argv[1])
else if (o.cmd === 'opus-prep') opusPrep()
else if (o.cmd === 'opus-check') opusCheck()
else {
  const us = units()
  if (!us.length) { console.log('还没 prep'); process.exit(o.dryRun ? 1 : 0) }
  const rc = await runUnits({
    job: JOB, units: us, instruction, conc: o.conc, dryRun: o.dryRun, limit: o.limit, validate,
    files: (u) => { const b = u.name.split('-')[0]; return [[path.join(DIR, 'book', b + '.json'), 'book.json']] },
    chars: (u) => rj(path.join(DIR, 'in', u.name + '.json')).chars * 40,
    outChars: (u) => 12000,
  })
  process.exit(rc)
}
