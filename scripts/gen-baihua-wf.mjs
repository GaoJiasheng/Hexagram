// 生成「白话模块」并发 workflow 脚本(design-v22 §5 / A4)。
// 用法: node scripts/gen-baihua-wf.mjs <corpus> <slug> [chFrom] [chTo]
//   读 src/data/<corpus>/classics/<slug>.json,为 [chFrom,chTo] 各章建一个单元;
//   产出 scripts/.baihua-<corpus>-<slug>-wf.js,再用 Workflow({scriptPath}) 跑;
//   workflow 输出单元 shape {corpus, book, no, featured, data} 交 assemble-baihua.mjs 装配。
// 流水:起草 agent(读真原文,按白话规范成文 + 内联 SVG 图) → 校对 agent(核引文逐字/红线/篇幅/图色)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MOULUE_REAL_BOOKS, redlines } from './lib/baihua-redlines.mjs'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// 位置参数只取不带 -- 的(--verify-model= / --chapters= / --skip= 等旗标可放任意位置)
const POS = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const corpus = POS[0]
const slug = POS[1]
const chFrom = POS[2] ? Number(POS[2]) : null
const chTo = POS[3] ? Number(POS[3]) : null
if (!corpus || !slug) { console.error('用法: node scripts/gen-baihua-wf.mjs <corpus> <slug> [chFrom] [chTo] [--chapters=1,9,11] [--skip=2,6]'); process.exit(1) }
// 可选(2026-09-25,为三命通会精选白话 / 五行大义跳段目章而加;只作用于 corpus 分章书,不影响易经与诗级粒度):
//   --chapters=1,9,11  只为这几章生成(精选选目;与 from/to 可并用,取交集)
//   --skip=2,6,12      这几章不生成(段目章、查表章等不值得写的)
const pickArg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3)
const CH_ONLY = pickArg('chapters') ? new Set(pickArg('chapters').split(',').map((x) => x.trim()).filter(Boolean)) : null
const CH_SKIP = new Set(pickArg('skip').split(',').map((x) => x.trim()).filter(Boolean))

const IS_YIJING = corpus === 'yijing'
const IS_HEX = IS_YIJING && slug === 'hexagrams'   // 64 卦(hexagrams.json,形态特殊),走整卦加厚支线
const IS_JZ = IS_YIJING && slug !== 'hexagrams'    // 经传/十翼(classics/<slug>.json,与 corpus 同构),走经传加厚支线

// 一卦的全部经传原文(供 chars 估算 + 引文子串校验池):卦辞+彖+大象+爻辞+小象+用九六+文言+序卦杂卦
function hexAllOriginal(q) {
  const parts = [q.judgment?.original, q.tuan?.original, q.daxiang?.original]
  for (const l of q.lines || []) { parts.push(l.original, l.xiaoxiang?.original) }
  if (q.extra?.use) { parts.push(q.extra.use.original, q.extra.use.xiaoxiang?.original) }
  for (const w of q.extra?.wenyan || []) parts.push(w.original)
  parts.push(q.xugua, q.zagua)
  return parts.filter(Boolean).join('')
}

let bookTitle, unit, units
if (IS_HEX) {
  bookTitle = '易经'; unit = '卦'
  const hexes = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/hexagrams.json'), 'utf8'))
  const existPath = path.join(ROOT, 'src/data/yijing/baihua/hexagrams.json')
  const done = fs.existsSync(existPath) ? new Set(Object.keys(JSON.parse(fs.readFileSync(existPath, 'utf8')))) : new Set()
  units = hexes
    .filter((q) => (chFrom == null || q.id >= chFrom) && (chTo == null || q.id <= chTo))
    .filter((q) => !done.has(String(q.id)))
    .map((q) => ({
      corpus: 'yijing', book: 'hexagrams', no: q.id,
      title: `${q.name}（${q.fullName}）`,
      chars: hexAllOriginal(q).length,
      featured: q.id === 1,            // 乾为全书总纲,给 hero
    }))
} else if (IS_JZ) {
  // 易经经传/十翼:classics/<slug>.json(章/段结构,与 corpus 同构)
  unit = '章'
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/yijing/classics/${slug}.json`), 'utf8'))
  bookTitle = `易经·${book.title}`
  const firstNo = book.chapters[0]?.no
  const existPath = path.join(ROOT, `src/data/yijing/baihua/${slug}.json`)
  const done = fs.existsSync(existPath) ? new Set(Object.keys(JSON.parse(fs.readFileSync(existPath, 'utf8')))) : new Set()
  units = book.chapters
    .filter((c) => (chFrom == null || c.no >= chFrom) && (chTo == null || c.no <= chTo))
    .filter((c) => !done.has(String(c.no)))
    .map((c) => ({
      corpus: 'yijing', book: slug, no: c.no,
      title: c.title || `第${c.no}章`,
      chars: c.paragraphs.map((p) => p.original).join('').length,
      featured: slug === 'xici-shang' && c.no === firstNo,   // 系辞上首章 = 十翼义理总纲,给 hero
    }))
} else {
  const texts = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/${corpus}/texts.json`), 'utf8'))
  const meta = texts.find((t) => t.slug === slug)
  if (!meta) { console.error(`texts.json 无 slug=${slug}`); process.exit(1) }
  const book = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/${corpus}/classics/${slug}.json`), 'utf8'))
  bookTitle = meta.title
  unit = meta.sectionUnit || '章'
  const firstNo = book.chapters[0]?.no
  // 已有白话的章跳过(断点续跑/补缺只生成缺章,不重做)
  const existPath = path.join(ROOT, `src/data/${corpus}/baihua/${slug}.json`)
  const done = fs.existsSync(existPath) ? new Set(Object.keys(JSON.parse(fs.readFileSync(existPath, 'utf8')))) : new Set()
  if (meta.poemTitles && !(meta.pieces && CH_ONLY)) {   // 长短经两样都有:点名要篇键时走下面的 pieces
    // 诗级粒度(唐诗/诗经一路):一章含十几首独立的诗,故白话下沉到「一首一篇」,
    // 键作「组-序」(如 1-1 = 五言古诗第一首)。check-data 的 chapterText 遇此键
    // 会把引文校验池收窄到那一首 —— 拿邻首的句子当引文过不了。
    const isTitle = (p) => /^《[^》]+》$/.test(p.original.trim())
    units = []
    for (const c of book.chapters) {
      if ((chFrom != null && c.no < chFrom) || (chTo != null && c.no > chTo)) continue
      const heads = c.paragraphs.map((p, i) => (isTitle(p) ? i : -1)).filter((i) => i >= 0)
      heads.forEach((h, i) => {
        const key = `${c.no}-${i + 1}`
        if (done.has(key)) return
        const end = heads[i + 1] ?? c.paragraphs.length
        const body = c.paragraphs.slice(h, end)
        units.push({
          corpus, book: slug, no: key,
          title: `${c.title} · ${body[0].original.trim().replace(/^《|》$/g, '')}`,
          chars: body.map((p) => p.original).join('').length,
          featured: c.no === firstNo && i === 0,
        })
      })
    }
  } else if (meta.pieces) {
    // 人工策展的细粒度(传习录 / 李虚中命书一类:一章几百段连续问答,无标题段可认):
    // texts.json 显式列 pieces:[{key:'1-1',ch:1,from,to,title}](from 含、to 不含、下标 0 起,可不连续),一篇一单元。
    // 键与 check-data / assemble-baihua / check-baihua-draft 共用一套规则(scripts/lib/sub-chapter.mjs)。
    // --chapters= 可给篇键(1-3)或整章号(1 = 该章全部篇);原文内联时段下标用**章内绝对下标**,与阅读器段号一致。
    units = []
    for (const pc of meta.pieces) {
      const c = book.chapters.find((x) => x.no === pc.ch)
      if (!c) { console.warn(`pieces ${pc.key}: 无第 ${pc.ch} 章,跳过`); continue }
      if ((chFrom != null && pc.ch < chFrom) || (chTo != null && pc.ch > chTo)) continue
      if (CH_ONLY && !CH_ONLY.has(pc.key) && !CH_ONLY.has(String(pc.ch))) continue
      if (CH_SKIP.has(pc.key) || done.has(pc.key)) continue
      const body = c.paragraphs.slice(pc.from, pc.to)
      if (!body.length) { console.warn(`pieces ${pc.key}: 区间 [${pc.from},${pc.to}) 为空,跳过`); continue }
      units.push({
        corpus, book: slug, no: pc.key,
        title: `${c.title ? c.title + ' · ' : ''}${pc.title}`,
        chars: body.map((p) => p.original).join('').length,
        featured: pc === meta.pieces[0] && c.no === firstNo,   // 全书第一篇 = 总纲,给 hero
        text: inlineText({ paragraphs: body }, pc.from),
      })
    }
    // 只有几篇长的才分条的书(史记选):没分条的篇整篇一单元
    const pieced = new Set(meta.pieces.map((x) => x.ch))
    if (pieced.size < book.chapters.length) {
      for (const c of book.chapters) {
        if (pieced.has(c.no) || (chFrom != null && c.no < chFrom) || (chTo != null && c.no > chTo)) continue
        if ((CH_ONLY && !CH_ONLY.has(String(c.no))) || CH_SKIP.has(String(c.no)) || done.has(String(c.no))) continue
        units.push({ corpus, book: slug, no: c.no, title: c.title || `第${c.no}${unit}`, chars: c.paragraphs.map((p) => p.original).join('').length, featured: c.no === firstNo, text: inlineText(c) })
      }
      // 首篇是项羽本纪,不是全书总纲
      if (corpus === 'shi') units.forEach((u) => { u.featured = false })
    }
  } else {
  units = book.chapters
    .filter((c) => (chFrom == null || c.no >= chFrom) && (chTo == null || c.no <= chTo))
    .filter((c) => !CH_ONLY || CH_ONLY.has(String(c.no)))
    .filter((c) => !CH_SKIP.has(String(c.no)))
    .filter((c) => !done.has(String(c.no)))
    .map((c) => ({
      corpus, book: slug, no: c.no,
      title: c.title || `第${c.no}${unit}`,
      chars: c.paragraphs.map((p) => p.original).join('').length,
      featured: c.no === firstNo,        // 书首章 = 总纲,给 hero
      text: inlineText(c),
    }))
  }
}
if (!units.length) { console.log(`${bookTitle}:[${chFrom ?? 1}–${chTo ?? '末'}] 该范围已全有白话,无需生成。`); process.exit(0) }

// ── 各组红线(design-v22 §3.6)──
const RED = redlines(slug)
const FILE = (c, b) => `${ROOT}/src/data/${c}/classics/${b}.json`

// 把一章的原文与站内译文直接排进提示语(2026-09-19)。此前让代理自己去 Read 整本书的 classics json
// (渊海 600KB、滴天髓 1.1MB、三命通会 1.8MB):一章要二十多次工具调用、上下文反复重发,实测每章 ~37 万 token,
// 一个下午两次打满账号用量上限。内嵌后代理拿到的就是这一章,不必翻大文件。
// 超长章(>2.4 万字符)不内嵌,退回「自己去读」的老路,免得提示语过大。
function inlineText(c, offset = 0) {   // offset:pieces 切片时给章内绝对下标
  const lines = c.paragraphs.map((p, i) => {
    const tag = p.pillars ? '〔命例·四柱 ' + p.pillars.join(' ') + (p.dayun?.length ? ' · 大运 ' + p.dayun.join(' ') : '') + '〕' : ''
    // 段号从 1 起算,与阅读页显示的段号一致(2026-10-01 前按 0 起算,玉照白话因此 55 处差 1——见 todo A2)
    return `[${i + offset + 1}] ${p.original}${tag}` + (p.translation ? `\n    译:${p.translation}` : '')
  })
  const t = lines.join('\n')
  return t.length <= 24000 ? t : null
}

const SPEC = [
  '这是为古籍研习站写的「白话」深读 —— **首先是一篇公众号文章,不是逐句翻译作业**。',
  '灵魂:大白话把中心思想讲透 + 人人(下里巴人)跟得上的「脑回路」(把古人的思路翻成现代推理链)+ 接地气的比喻。逐句走读只是其中一环、为中心思想服务,绝不喧宾夺主、不能沦为「一句原文一句翻译」清单。',
  '脊柱(必备,顺序):①导语 hook ②共情入口(一个谁都遇到过的现代瞬间)③立骨架(出处/在全书位置/关键句/生僻字音,复用站内题解/注疏)④逐句走读(穿插,引原文句→大白话→脑回路/比喻讲透,讲不出新意的并讲带过)⑤中心思想贯通(重头戏)⑥落地(1–3 条可用启发,守红线不鸡汤)⑦收束(首尾呼应)⑧原文出处与参考(refs)。',
  '可选纵深层(有料才加,不强凑):源流/版本、注释分野、时代背景、当代回响/跨典互见、比喻系统。',
  '语言:大白话第一;引经据典克制(每条短、为论点服务);脑回路与比喻是魂(抽象处必有比喻落地)。',
  '诚实:引文必须逐字取站内原文(quote.original 须为该章某原文段的精确连续子串);白话与站内译文一致;出处到章;异解如实标分歧不替读者拍板;不杜撰史实。',
].join('\n')

const FIGSPEC = [
  '配图(每章 2–4 张,流程/对比/列举优先,图比文更直观处才出;纯叙述不硬塞):',
  '- 类型 ftype 取:金句卡 / 对比 / 古今义对比 / 结构图 / 列举 / 时间线 等。**金句卡每章必出 1 张**;结构/列举按内容;时间线仅当该章确有版本流变/历史脉络才出(没有就不出,不编造)。',
  '- 一律内联 SVG(不用栅格图):<svg viewBox=... style="width:100%;height:auto;font-family:var(--font-serif)">…;文字/线条颜色一律用 CSS 变量,**只能写 style="fill:var(--ink)" / style="stroke:var(--line)" / style="fill:var(--cinnabar)"(强调)等,绝不写死 #hex 颜色**(否则不随明暗/组色自适应);text-anchor 居中排版;可用 var(--ink-soft)/var(--ink-faint)/var(--paper-raised)。',
  '- 每图配 caption(讲清它在说什么 + 出处)。',
].join('\n')

// ── 富文本块(v22.1,参照 owner 提供的科普 PDF 排版;规格见 docs/richtext-rollout.md §2)──
// 三条 draft 支线(易经卦/易经经传/通用 corpus)共用,verify 也复述一遍。
const RICHSPEC = [
  '富文本块(v22.1,除 lead/h2/p/quote/figure/refs 外还可用这四种,让长文有节奏、不是一色的段落墙):',
  '- list —— 并列要点。{ "type":"list", "ordered":true, "items":["…","…"] };ordered 出编号,否则出圆点。**项内不要再写「一、」「第一，」这类行首序号**(编号由排版出)。',
  '- callout —— 提示框。{ "type":"callout", "tone":"note|warn|mute", "label":"可选短签", "items":["…"] }。',
  '  tone:note(青)放比方/举例/补充;warn(赭)纠正误读、划清界限(「这不等于…」);mute(灰)旁注、版本存疑、免责。',
  '  **label 只在正文没自报家门时才挂**:正文若已是「打个比方：」「举个例子：」开头,再挂个「一个比方」纯属重复,此时 label 留空。',
  '  要挂就挂 ≤8 字短签且对得上正文语气,如:留意用字 / 留意句式 / 放到今天 / 设想一下 / 一处澄清 / 一处提醒 / 容易读岔 / 全章转折。',
  '- pull —— 全章最该被记住的那一句。{ "type":"pull", "text":"…" };**一章至多一处,宁缺毋滥**。',
  '- steps —— 有明确先后的过程/阶段。{ "type":"steps", "steps":[{ "title":"…", "text":"…", "state":"done|now|todo", "badge":"可选" }] }。',
  '**分寸(最重要):不是每篇都要用满。** 结构服从内容——该并列才用 list、真有比方才用 callout、确有先后才用 steps;',
  '一整章一个新块都不加也正常,**绝不为了用新块而硬拆段落**。',
].join('\n')

// 观数专用:富文本里「活的块」(design-v23 §5)。管线只写参数不画图——省 token、明暗自适应、
// 参数错了装配时机器查得出(死 SVG 画错了谁也查不出)。**讲到命例一律用 sizhu 件,不许手画四柱 SVG。**
const WIDGETSPEC = corpus !== 'mingli' ? '' : [
  '活的块 widget(本组专用,**优先于手画 SVG**):{ "type":"widget", "kind":"…", "props":{…}, "caption":"一句话:让读者动什么、看什么" }',
  '- sizhu 四柱图 —— props { "pillars":["丙子","己亥","乙亥","丙子"], "focus":["丙"] }。pillars 为 年月日时 四个干支,**必须逐字取自本章原文里的那个命例**(不许自编命例);',
  '  focus 是希望读者先看的干/支单字(须在这八个字之内)。读者可点任何一个字看它的十神、藏干。**凡讲到书里的命例,用它,不要手画四柱。**',
  '- wuxing 五行生克图 —— props { "center":"木", "mode":"sheng|ke|both" }(都可省)。讲生克制化时用。',
  '- shishen 十神盘 —— props { "dayGan":"甲" }。讲「同一个字对不同日主是不同十神」时用。',
  '- dizhi 十二支盘 —— props { "show":["chong","sanhe"], "focus":["子","午"] }(show 取 liuhe/sanhe/sanhui/chong/xing/hai)。讲合冲刑害时用。',
  '- jiazi 六十甲子盘 —— props { "highlight":["甲子","乙丑"] }。',
  slug === 'zhenquan' ? '- geju 格局判定流程 —— props { "dayGan":"辛", "monthZhi":"寅", "tou":["丙"] }(tou 须是该月支的藏干)。讲原书某个取格之例(如「辛生寅月,逢丙而化财为官」)时用,让读者亲手走一遍。' : '',
  '分寸:一章 0–3 个 widget,**与 figure 合计仍须满足本档的图数要求**(widget 算一张图);caption 必写;件本身不出任何判断,你的 caption 也不要下断语。',
  '除上述情形外(时间线、对照、结构、金句卡)照常用 figure + SVG。',
].filter(Boolean).join('\n')

// ── corpus 加厚档(owner:佛经按易经标准——更厚、更多图、更多生活场景;短章逐句、长章摘录精华)──
const THICK = new Set([])   // 整组走加厚档的 corpus(空:当前无整组加厚;按书加厚见 THICK_BOOKS)
// 按「书」加厚(只某 corpus 里的部分书走加厚,其余书普通档)——owner 2026-06-22:道只道德经、纵横只鬼谷子(战国策选普通档)
// 逐书补充的写法约束(在组红线之外,针对该书特有的坑)。键为 <corpus>/<slug>。
const BOOK_STYLE = {
  'shi/shiji': [
    '【本书特有】《史记》选二十四篇,史传不是格言集:',
    '- 主线是**把事情讲清楚**:谁、在哪一年、什么处境、怎么走到这一步;人物一多先给一张人物关系图或地名形势图,年代一多给时间线(时间线这本书常用得上)。',
    '- 再讲史公怎么写:详略、对话、细节、互见(同一件事在别篇怎么写,只提站内收的篇或确有把握的)、「太史公曰」说了什么没说什么。',
    '- 站内译文已逐段译过,**不必逐段复述**;挑三到六处关键段落细读,其余用几句话带过,但不能漏掉改变局势的环节。',
    '- 年份换算、官职、今地、兵数里程,以原文与站内注疏为准;原文没有、你又不十分确定的一律不写。《史记》与《左传》《战国策》《汉书》有出入处可讲,拿不准写「一说」。',
    '- 共情入口用日常处境即可,**不写职场、管理、成功学**;不替历史人物下道德总评,不影射当代。',
    '- 《滑稽列传》「褚先生曰」以下是褚少孙补的,《太史公自序》里的小序一条说一篇,可归类讲、不必条条讲。',
  ].join('\n'),
  'dao/wuzhenpian': [
    '【本书特有】《悟真篇》是**内丹**诗词集,通篇「铅汞、龙虎、鼎炉、抽添、火候、金丹」全是隐语:',
    '- 隐语一律**照字面直译 + 说明它是丹家术语**,再讲这套比喻在说什么样的身心工夫理路;',
    '  **绝不写成可照做的步骤**(几时行火、如何搬运、坐向时辰一律不写)——道组红线「不演内丹工法」在本书最吃紧。',
    '- 不下「成仙/长生/得道」的承诺性断语;张伯端讲的「金丹」当作思想史与比喻系统来读。',
    '- 底本如实:本站只取**张伯端本人所著六部分**(序 + 七言四韵 + 七言绝句六十四首 + 西江月 + 绝句五首 + 读周易参同契);',
    '  后人注家(翁葆光注本)所附「丹房宝鉴之图」等不在其内,不要引。',
    '- 诗词体:一首一首讲,别把六十四首拉成流水账;挑得住话的深讲,其余并讲带过。',
  ].join('\n'),
  // 修心三种(2026-08-08):道组红线在这三部比丹经更贴身 —— 丹经的隐语读者本就看不懂、
  // 不会照做;这三部句句像「可以照着试试」,故要单独把尺子写死。
  'dao/zuowanglun': [
    '【本书特有】《坐忘论》是唐代司马承祯讲「怎么把心收住」的七阶次第(信敬/断缘/收心/简事/真观/泰定/得道)。',
    '- **不演工法**:「学道之初,要须安坐,收心离境」这类入手指示,讲它是这一系统的主张即可,',
    '  **怎么坐、坐多久、如何离境一律不写,也不建议读者依此行事**。',
    '- 「坐忘」二字出自《庄子·大宗师》,但**司马承祯把庄子一句话的境界改成了一道可循的楼梯**',
    '  ——这个改造是全书最值得讲的地方;两书文字互有异文(离形去知/去智等),如实点出。',
    '- 「得道」章的形神合一、尸解等,是这部书自身的主张与许诺:**不下断语,也不反过来嘲弄**。',
    '- 《真观》里的业报、厌斥女色诸段,标为唐代道书吸纳佛教业报说的实例与中古出家语境,如实存之,不据以论断祸福。',
    '- **不比附现代心理技术**(不讲成正念/冥想/减压),不许诺任何效用。',
  ].join('\n'),
  'dao/tianyinzi': [
    '【本书特有】《天隐子》核心是「渐门」——修真达性不能顿悟,须循斋戒/安处/存想/坐忘/神解五级而进。',
    '- **作者如实存疑**:旧题司马承祯撰,一说他只作序,历来有异说,不替它拍板。',
    '- **《斋戒》《安处》两章是全书最像养生手册的地方**(节食调中、摩擦畅外、南向而坐东首而寝):',
    '  一律用「其说以为…」的间接体作学说陈述,**几时吃、怎么坐、屋子朝哪个方向一律不演**,',
    '  并明写不构成饮食起居的指导。顺带可点出它自己反对绝食求长生,是难得的节制之语。',
    '- 「存想」是上清派存思术之名:止于「谓存思身中之神与形,本书以收心复性释之」,**不写存思什么、怎么存**;',
    '  可讲这是唐代道教由「存思」向「心性」偏移的显例。',
    '- 「渐门」与禅宗顿渐之争恰成对照(站内佛组有《坛经》与「顿与渐」一辩),可点出这层对读,**但不作优劣判断**。',
  ].join('\n'),
  'dao/dingguanjing': [
    '【本书特有】《洞玄灵宝定观经》是唐代论「定」的短经,托言灵宝天尊告左玄真人,撰人不详(如实标)。',
    '- 全经眼目是那组对举:「唯灭动心,不灭照心;但凝空心,不凝住心」——讲透它。',
    '- **「若束心太急,又则成病,气发狂颠」值得专门点出**:一部教人修定的经,自己先说了用力过猛会出事。',
    '  但这一句**不涉任何医学判断或健康提示**,只作经文自身的节制之语来读。',
    '- 「得道七候」直到「延数万岁,名曰仙人」:通篇冠「其说以为」作品位名目的陈述,**不下长生成仙断语,也不嘲弄**;',
    '  并可点出七候在经文里的真正功能是一道**防伪条款**(经文紧接着否定「身无一候而自云慧觉、又称成道者」)。',
    '- 定慧对举、「慧而不用,实智若愚」与佛家止观、《坛经》定慧品互见,作**三教交涉的实例陈述**,不作高下判断。',
    '- **不比附现代心理技术**(不讲成正念/冥想/减压),不许诺任何效用。',
  ].join('\n'),
  'mingli/yuanhai': [
    '【本书特有】《渊海子平》多歌诀赋体(四言/七言韵语夹散论),白话时把韵语按义群拆开讲,',
    '**不勉强凑成顺口的白话韵文**,讲透字面义与命理逻辑即可。十神(比肩/劫财/食神/伤官等)、',
    '十二长生(长生/沐浴/冠带/临官/帝旺/衰/病/死/墓/绝/胎/养)等术语首见须讲清含义,后文再出可简引。',
  ].join('\n'),
  'mingli/zhenquan': [
    '【本书特有】《子平真诠》为论说体,设问自答、层层递进(「何谓成」「何谓败」…),',
    '白话时把这层论证结构讲清楚,不要拆散成孤立要点。格局/用神/相神/月令等术语全篇统一译法与解释,',
    '不同章节不得随文换用不同说法。书中数十处命造实例(如「甲午、乙酉、丙戌、丁亥,某参政命」)属沈孝瞻',
    '原文举证,照实讲解;不得引入徐乐吾等民国以后人的评注或例证。',
  ].join('\n'),
  'mingli/ditiansui': [
    '【本书特有】《滴天髓阐微》逐章分四类段落:①原文纲领(简短韵语)②原注(旧题刘基注)',
    '③任氏曰(任铁樵阐发)④命例——命例段已由管线结构化合并(kind:"mingli",original 为四柱与大运',
    '干支以空格相连,pillars/dayun 为结构化字段),**白话讲某个命例时,直接引用该段的四柱/大运干支',
    '(可用 quote 原样呈现),把紧随其后任氏的分析文字讲透即可,不要把干支串本身当成需要「翻译」的散文**。',
    '全书命例逾五百处,白话不必逐例讲,挑该章最能说明论点的一两个命例深入讲、其余点到为止。',
  ].join('\n'),
  // 观数余下五书(2026-09-29,三命通会精选 + 四部源头书白话开工时加)
  'mingli/sanming': [
    '【本书特有】《三命通会》是明万民英辑撰的类书,一章常是「引旧说 + 万氏按语」,白话要分清哪些是万氏所引前人(《珞琭子》《渊海》歌赋等)、哪些是他自己的话;',
    '万氏自己存疑处(「试思之」「年月日时多不足凭」)要点明,不替他拍板。卷十至十二的歌赋(消息赋/明通赋/喜忌篇/继善篇等)与站内《珞琭子》同赋者,写「同一篇赋万氏怎么解」,',
    '引文只引本章原文。长章(论女命、玉井奥诀万余字)分段摘录精华句。书中命例涉明季人物为后来坊刻所搀(四库提要语),照实讲不必当真;涉及具体人物的断语只作文本读,不评验否。',
  ].join('\n'),
  'mingli/wuxingdayi': [
    '【本书特有】《五行大义》是隋萧吉的五行学总论,**不是命书**——白话讲的是五行学说本身(名义、体性、数、生克、支干配合、刑害冲破、律吕七政、脏腑情性、治政诸神)及其汉魏六朝的经纬来源,',
    '**不要把它讲成命理入门、不要往八字上套**;与命理的关系只在「后来命书用了这套元件」这一层点到为止。书中大量称引纬书与今已亡佚的典籍,引用处如实说是萧吉转引、原书今不可见。',
  ].join('\n'),
  'mingli/lixuzhong': [
    '【本书特有】《李虚中命书》旧题鬼谷子撰、唐李虚中注,四库馆臣考为宋人依托——开头一句交代清楚,后文称「本书」「注文」,不说「李虚中说」。',
    '卷上六十甲子逐条(每条一段本文 + 一句断语)是纳音禄命之说,白话讲清每条在说什么(纳音属性、喜忌),可归类讲、不必六十条逐条平铺;卷中卷下赋文与注文相间,本文与注要分清。',
    '此书是唐宋间由三柱向四柱过渡的标本,可点这一层文献史意义;断语照译、不作套用。',
  ].join('\n'),
  'mingli/luoluzi': [
    '【本书特有】《珞琭子三命消息赋》赋文一段、徐子平注一段相间,白话**先讲赋文本句在说什么,再讲注文怎么解**,两层分清,不把注文当赋文;',
    '赋是禄命家最早的总纲,后世命书反复称引,可点到它与《三命通会》所引文字有异(四库提要语)。撰人不详、今本非原貌,一句交代即可。术语(禄/命/身、三元、天元人元支元)首见讲清。',
  ].join('\n'),
  'mingli/yuzhao': [
    '【本书特有·红线最严】《玉照定真经》经文是四言六言短句断语、逐句系注,内容多涉寿夭、疾病、灾咎、六亲刑克。白话**只讲体例、词汇与来路**:',
    '这类断语是怎么组织的(干支天将、生气刑克、门户主象),用的什么术语系统,它在元明星命书里怎么流传——**绝不逐条解释「某干支主某病某灾」如何套用**,不给任何可拿去比对自身的指引;',
    '引断语只为说明文本形态,能少引就少引。旧题郭璞撰、张顒注,四库考为依托、经注疑出一手,开头交代。',
  ].join('\n'),
  'mingli/qiongtong': [
    '【本书特有】《穷通宝鉴》以「五行总论」开篇,其后十干各章内含「三春甲木总论」「三春甲木」等',
    '原书自身的小节题行(白话讲解时可当小标题用,不必逐字翻译这几个字本身)。',
    '核心是**调候**:「先用某,次用某」的取用次序须原样讲清先后(先取谁调候、次取谁辅佐),',
    '不可颠倒或只讲结论不讲次序;十干喜某忌某的判断照原书语气讲,不夸大为「必定」之类原文没有的断语。',
  ].join('\n'),
  // 2026-12 扩书五本(docs/mingli-expansion-2026-12.md)
  'mingli/shenfeng': [
    '【本书特有】《神峰通考》(明张楠)以「辟谬」为宗:先驳五星、旧子平、神煞诸说,再立动静、盖头、六亲、病药诸说,后逐格评断。白话**分清三层**:张楠引来要驳的旧说(「旧书云」「俗以为」)、张楠自己的驳论与主张(「楠曰」)、后人补入的「补曰」「诗释」等;',
    '病药说是全书最著名的立论,讲清「病」「药」各指什么、与《子平真诠》相神、《滴天髓》中和之说的异同,并陈不裁断。书中张楠自述「十无一二有验」「得八九」之类是书中自述、无从验证;他与亲属的八字只讲批语体例,不评验否。底本录入讹字多,引文照底本,必要处点「疑为某之讹」。',
  ].join('\n'),
  'mingli/tanyuan': [
    '【本书特有】《命理探原》(民国袁树珊)是汇辑体:先引古书(《五行大义》《协纪辨方》《渊海子平》《三命通会》《子平真诠》等),再以「按：」附袁氏己见。白话**分清「所引古书」与「袁氏按语」**,讲他怎样取舍前人;',
    '本书即袁树珊原书,可如实称他的话;但不得引用徐乐吾、韦千里等他人评注。底本是 1937 年星相研究社订正本(卷上、卷下,以门统篇,全书俱在),称篇位时用「卷上 / 卷下」与门名(本原、起例……杂说、先贤名论),不要用节本时代的「卷一」至「卷八」。袁氏转述的传闻(如东海闰鱼)、时人命造照实讲,标为书中所载、不评验否。',
  ].join('\n'),
  'mingli/zengshan': [
    '【本书特有·研习不断卦】《增删卜易》(野鹤老人著、李文辉增删)讲六爻纳甲筮法:装卦、世应、六亲、用神元神忌神、旺衰、动变、旬空月破、六冲六合……再按门类论占,每章多附「例：某月某日占某事得某卦之某卦」的卦例。',
    '白话讲清**法则本身怎么运作**(装卦怎么排、用神怎么取、旬空月破怎么算),卦例挑一两个讲「书里怎样从这张卦推到那句断语」,**装卦表(「父母未土⚋世……」那种六行一段)可用 quote 原样呈现,不当散文翻译**;卦中应验一律标「书中所载」,不评灵否。',
    '分清野鹤之论、李我平评语(「李我平曰」)、觉子按语(「觉子曰」)与被驳的旧书(《黄金策》《易冒》《卜筮正宗》等)。**绝不教读者起卦断事、不给「遇事可如此一占」的指引**。第 42 章《增删黄金策千金赋》沿用维基录文,其第 7、113、120、178 段是今人白话改写,**不得引用这四段**。',
  ].join('\n'),
  'mingli/meihua': [
    '【本书特有·研习不断卦】《梅花易数》旧题邵雍、一般认为明人编集,开头交代托名;序中击鼠枕破、观梅等事是书中所载传说,不当史实。',
    '白话讲清**以数起卦的算法**(先天八卦数、除八取卦、除六取动爻、本卦互卦变卦、体用生克)——书中占例给的数可以照算一遍演示「数怎样变成卦」,但只演示书里的数,不教读者拿自己的事去起卦;占例的断语照讲,标「书中所载」,不评灵否。与六爻纳甲(《增删卜易》)的不同可点到。',
  ].join('\n'),
  'mingli/ziwei': [
    '【本书特有】《紫微斗数全书》旧题陈抟(希夷)、实为明清间成书,开头交代托名;书前罗洪先序归属待考。这是与子平八字不同的体系:不用四柱干支论生克,而以生年月日时安命身宫、定五行局、安诸星入十二宫,论庙旺利陷与会照。',
    '白话讲清**星曜、宫位、格局名目的体系怎么组织**,赋论按义群拆讲、不凑白话韵文;断语照讲但不背书,**绝不教读者排盘论命**,不给可拿去比对自身的指引。卷二几幅安星图底本缺失,不臆补。',
  ].join('\n'),
}

// 可选:--verify-model=sonnet(校对是核对型的活,大批量时分摊用量;默认两段都 opus)
const VERIFY_MODEL = (process.argv.find((a) => a.startsWith('--verify-model=')) || '').slice('--verify-model='.length) || 'opus'
const THICK_BOOKS = new Set(['dao/daodejing', 'zong/guiguzi', 'xin/chuanxilu', 'xin/daxuewen', 'fo/xinjing', 'fo/tanjing', 'fo/jingangjing'])
const IS_THICK = THICK.has(corpus) || THICK_BOOKS.has(`${corpus}/${slug}`)
const THICK_EXTRA = [
  '【加厚要求(本书按易经白话标准)】白话占比再提高、讲得更厚:',
  '- 每一处义理都落到一个今人日常场景或实例(通勤/加班/还房贷/带孩子/考试/和人相处/独处…)+ 一个接地气比喻,讲到完全没读过的人也秒懂;共情入口要强。',
  '- 纵深层尽量都铺(源流/版本/比喻系统/当代回响/跨典互见),有料就展开。守本组红线不变。',
].join('\n')
const FIGSPEC_THICK = [
  '配图(本章按加厚标准,每章 5–8 张,远多于常规;图比文直观处就上):',
  '- 金句卡每章必出 1 张;对比/古今义对比/结构图/列举按内容多上;时间线仅当确有版本流变/历史脉络才出(没有不编)。',
  '- 一律内联 SVG:颜色只用 style="fill:var(--ink)"/"stroke:var(--line)"/"fill:var(--cinnabar)" 等 CSS 变量,**绝不写死 #hex**;viewBox + text-anchor 居中 + 每图 caption(讲清+出处)。',
].join('\n')

// ── 易经加厚支线(owner:一卦一厚文 + 三传必含 + 周边关联成网 + 更白更多生活实例,每卦 5–8 图)──
const Y_FILE = `${ROOT}/src/data/yijing/hexagrams.json`
const SPEC_Y = [
  '这是为易经研习站写的整卦「白话」深读 —— **首先是一篇能让小白读懂的公众号文章,不是逐句翻译作业**。',
  '灵魂:大白话把这一卦讲透 + 人人跟得上的「脑回路」(把古人对处境的思路翻成现代推理链)+ 接地气的比喻。',
  '**关键(易经最易写成术语堆砌,务必避免)**:每一处抽象义理(爻位、当位、中正、刚柔、进退、盈亏、应比承乘…)都要落到一个**今人日常的场景或实例**(职场进退、攒钱花钱、熬夜、排队、考试、家庭关系、新人入职、创业守成…)+ 一个**接地气的比喻**,把卦象/爻义讲到「下里巴人也秒懂」。判准:一个没读过易经、不懂阴阳爻的普通人,读完能用大白话复述这一卦在讲什么、并联系到自己生活里的某件事。',
  '语言:大白话第一;术语(初九/中正/应)出现即随手用一句人话解释;比喻是魂(抽象处必有比喻落地)。',
  '诚实:引文必须逐字取站内经传原文(quote.original 须为本卦某段经传原文的精确连续子串);白话与站内译文一致;象数只讲能稳妥推出的,异解如实标分歧;不杜撰史实、不编卦名/纳甲。',
].join('\n')
const FIGSPEC_Y = [
  '配图(每卦 5–8 张,远多于一般章;卦本身可视化潜力大,图比文直观处就上):',
  '- 必出:① **卦画六爻图**(六条爻自下而上:阳爻画一条实心长横、阴爻画中间断开的两段短横,初爻在最下、上爻在最上,爻旁可标爻题如「初九」);② **上下经卦分解**(上卦/下卦各是八经卦之一,标卦名与取象,如 ☰ 乾为天、☷ 坤为地);③ **金句卡**(卦辞或彖传题眼,1 张)。',
  '- 按内容出:④ **爻位身份图**(六爻位置 + 标当位/中正/与谁相应);⑤ **错综/卦变图**(若正文讲了错卦综卦);⑥ **六爻爻义一览**(列举:每爻一句大白话主旨)。涉方位/消息卦才加,拿不准不画。',
  '- 一律内联 SVG:<svg viewBox=... style="width:100%;height:auto;font-family:var(--font-serif)">…;颜色只用 style="fill:var(--ink)"/"stroke:var(--line)"/"fill:var(--cinnabar)"(强调)等 CSS 变量,**绝不写死 #hex**;text-anchor 居中;每图配 caption(讲清它在说什么+出处)。',
].join('\n')
const yijingDraft = (u) => {
  const band = u.no <= 2
    ? '约 9000–14000 字(乾/坤含文言传,须最厚;文言传不可略)'
    : '约 7000–11000 字(一卦一厚文,逐爻铺 + 周边关联;宁详勿凑数)'
  return `你在为「观象」易经研习站写《易经·${u.title}》整卦「白话」深读。${RED.yijing}\n\n` +
    `【取数据 —— 务必逐个 Read/Grep,以站内原文为底】\n` +
    `1. Read ${Y_FILE},找到数组里 id===${u.no} 的那一卦。字段:name/fullName(卦名)、binary(六位,下标0=初爻,自下而上)、upperTrigram/lowerTrigram(上下经卦)、summary/imagery(卦象提要)、judgment(卦辞{original,translation})、tuan(彖传)、daxiang(大象传)、lines[6](六爻,每爻{title如「初九」,original 爻辞,translation,xiaoxiang 小象{original,translation}})、extra.use(乾坤的用九/用六)、extra.wenyan(文言传,仅乾坤有,逐段{original,translation})、xugua(序卦传引文)、zagua(杂卦传引文)、guazhu(卦主{line,note})。\n` +
    `2. 周边关联(有则带、无则略,自然穿插不堆砌、勿编造):\n` +
    `   - 筮例:Grep ${ROOT}/src/data/yijing/shili.json 找提到本卦的左传/国语占筮故事,讲「古人怎么用这一卦」。\n` +
    `   - 史事:Grep ${ROOT}/src/data/yijing/shishi.json 找本卦爻辞背后的商周史事。\n` +
    `   - 错综卦:错卦=六爻阴阳全反、综卦=整体上下颠倒;可在 hexagrams.json 里按 binary 找出对应卦名,点出本卦与哪些卦相反相成(拿不准只讲卦象本身,勿编卦名)。\n` +
    `   - 卦序:用 xugua/zagua 讲此卦为何排在第 ${u.no} 位、与前后卦怎样承接。\n` +
    `   - 成语典故:由本卦/爻生出的成语(确有才写,如乾「飞龙在天/亢龙有悔」、谦「谦谦君子」),勾连今天语用。八宫/纳甲拿不准不要写。\n\n` +
    SPEC_Y + '\n\n' + FIGSPEC_Y + '\n\n' + RICHSPEC + (WIDGETSPEC ? '\n\n' + WIDGETSPEC : '') + '\n\n' +
    `篇幅:${band}。\n\n按 schema 产出文章:\n` +
    `- title:"白话易经 · ${u.title}";subtitle:一句副题;centralIdea:一句话中心思想。\n` +
    `- 块类型:lead/h2/p/quote/figure/refs + 富文本块 list/callout/pull/steps(见上「富文本块」,按分寸用,不硬凑)。\n` +
    `- blocks 顺序(脊柱):①lead 导语 hook + 共情入口(一个谁都遇到过的现代瞬间)②卦名与卦象(上下两经卦取象 + 大象传「君子以…」修身落点;配卦画六爻图、上下经卦分解图)③卦辞 + 彖传(整卦主旨;配金句卡)④**六爻逐爻走读**——每爻一段:引爻辞(quote)→大白话→该爻小象(quote)怎么补充→爻位身份(初/二/三/四/五/上,当位/中正/应比/承乘,随手用人话解释)→**落到一个今人日常场景或比喻**;用九/用六若有也讲(配爻位身份图、六爻爻义一览图)⑤(仅乾坤)文言传逐节白话,把文言整段织进⑥周边关联(卦序/错综/卦主/筮例/史事/成语,有则带)⑦中心思想贯通(重头戏)⑧落地启发(1–3 条,守不算命红线、不宿命预言)⑨收束首尾呼应⑩refs 出处与参考。\n` +
    `- quote{original,translation}:original 必为本卦经传原文(卦辞/爻辞/彖/大象/小象/用九六/文言/序卦/杂卦)的精确连续子串,translation 与站内译文一致。\n` +
    (u.featured ? `- 这是全书开篇总纲(乾卦):额外给 featured:true 和 hero:{badge:"开篇 · 易之门户",headline:本卦关键句(如「天行健,君子以自强不息」),tagline:一句题词}。\n` : `- **不要**输出 featured 或 hero 字段。\n`) +
    `\n只返回结构化结果。`
}
const yijingVerify = (u, draft) => `校对修正《易经·${u.title}》整卦白话草稿,返回修正后完整结构。${RED.yijing}\n\n` +
  `先 Read ${Y_FILE} 中 id===${u.no} 的卦核对经传原文。草稿:\n${draft}\n\n` +
  `逐项改正:\n- 每个 quote.original 必须是本卦经传原文(卦辞/爻辞/彖/大象/小象/用九六/文言/序卦/杂卦)的精确连续子串,否则改对或删;translation 与站内译文一致。\n` +
  `- 守不算命红线:吉凶悔吝只作古人对处境的判语训读,删去任何「对读者命运的预言/占卜趋避/宿命」措辞;象数(错综/卦变/纳甲/八宫)凡无据或编造一律删。\n` +
  `- 三传齐:确认彖传、大象、每爻小象都讲到了;乾坤须含文言传逐节。六爻须逐爻铺、每爻有现代场景或比喻,不沦为逐字翻译清单。\n` +
  `- 每张 figure 的 svg:颜色只用 var(--…),不得写死 #hex;有 viewBox 与 caption;卦画图阴阳爻按本卦 binary(自下而上)画对。每卦应有 5–8 图。\n` +
  `- 富文本块:list 项内不留「一、」这类行首序号;callout 的 label 只在正文没自报家门时才留(正文已是「打个比方：」就删签)、且 ≤8 字;pull 每章至多 1 处;空的 list/callout/steps 一律删。**不许为了用新块而硬拆段落**,该不用就不用。\n` +
  `- 周边关联(卦序/错综/卦主/筮例/史事/成语)有则保留、错则删;末尾保留 refs 块。\n\n只返回修正后的结构化结果。`

// ── 易经经传(十翼)加厚支线:义理散论/取象/卦序,非卦爻;系辞/说卦/序卦/杂卦各配专图 ──
const JZ_FILE = (b) => `${ROOT}/src/data/yijing/classics/${b}.json`
const JZ_FIG = {
  'xici-shang': '系辞上配图:太极生两仪→四象→八卦的衍生树图、大衍之数(大衍之数五十/其用四十有九/分二挂一揲四)推演图、阴阳刚柔对比、「易有圣人之道四焉」(辞变象占)列举、金句卡——按本章内容出 5–8 张。',
  'xici-xia': '系辞下配图:八卦取象造物(结绳→网罟、刳木→舟楫…「制器尚象」)列举图、刚柔相推/阴阳消息结构图、忧患九卦阶梯、金句卡——按本章内容出 5–8 张。',
  'shuogua': '说卦配图:**八卦取象图**(☰乾·天/父、☷坤·地/母、☳震·雷、☴巽·风、☵坎·水、☲离·火、☶艮·山、☱兑·泽——卦符 + 所象之物列举)、**先天(伏羲)八卦方位图**、**后天(文王)八卦方位图**、金句卡——取象章配图要足,5–8 张。',
  'xugua': '序卦配图:**卦序流程图**(本章涉及的若干卦依「物极必反/相因相生」首尾相衔成链,标卦名 + 承接之由)、金句卡——按内容出。',
  'zagua': '杂卦配图:**卦义对比图**(成对卦相反相成,如乾刚坤柔、比乐师忧、临观之义「或与或求」)列举/对照、金句卡——按内容出。',
}
const jzDraft = (u) => {
  const longCh = u.chars >= 1500   // 序卦/杂卦整篇为一章(卦序长链)→分段摘录;系辞/说卦短章→逐句
  const band = longCh
    ? '约 7000–10000 字(加厚·长章:把卦序/卦义按卦群分组,逐组摘关键句深读,不必逐句翻全篇)'
    : '约 6000–9000 字(加厚·短章:全文逐句展开;义理总纲章宁详勿凑)'
  const approach = longCh
    ? '\n\n【本章较长——分段摘录】把本章按卦群/义理**分成几组**,每组挑关键句(quote)深读;次要重复处并讲带过,引文仍须精确子串。'
    : '\n\n【本章较短——全文逐句】**全文逐句展开**:每个原文句子都引(quote)讲透,不漏句。'
  return `你在为「观象」易经研习站写《${bookTitle}·${u.title}》的「白话」整章加厚深读 —— 这是易经「十翼」之经传(义理散论/取象/卦序),不是某一卦的卦爻。${RED.yijing}\n\n` +
    `第一步:用 Read 读 ${JZ_FILE(slug)},找到 chapters 里 no===${u.no} 的那一章(paragraphs 为原文段,每段含 original 与 translation)。以这章原文为底成文。\n` +
    (slug !== 'xici-shang' && slug !== 'xici-xia' ? `如需卦名/卦象/取象/卦序,可 Grep ${Y_FILE} 查证(name/binary/upperTrigram/lowerTrigram/xugua/zagua),八卦符号与卦名务必与原文一致,勿凭记忆编造。\n` : '') +
    `\n${SPEC}\n${THICK_EXTRA}\n\n${FIGSPEC_THICK}\n${JZ_FIG[slug] || ''}\n\n${RICHSPEC}${WIDGETSPEC ? '\n\n' + WIDGETSPEC : ''}${approach}\n\n` +
    `篇幅:${band}。\n\n按 schema 产出文章:\n` +
    `- title:"白话${bookTitle} · ${u.title}";subtitle:一句副题;centralIdea:一句话中心思想。\n` +
    `- blocks:lead/p/h2/quote{original,translation}/figure{ftype,svg,caption}/refs,外加富文本块 list/callout/pull/steps(见上,按分寸用)。quote.original 必为该章原文段精确连续子串、translation 与站内译文一致。脊柱顺序铺;走读用 quote+p 穿插;金句卡每章必出;末尾一个 refs 块。\n` +
    (u.featured ? `- 这是系辞开篇(全经传义理总纲):额外给 featured:true 和 hero:{badge:"十翼 · 义理总纲",headline:本章关键句(如「天尊地卑,乾坤定矣」),tagline:一句题词}。\n` : `- 本章非开篇,**不要**输出 featured 或 hero 字段。\n`) +
    `\n只返回结构化结果。`
}
const jzVerify = (u, draft) => `校对修正《${bookTitle}·${u.title}》白话草稿,返回修正后完整结构。${RED.yijing}\n\n` +
  `先 Read ${JZ_FILE(slug)} 中 no===${u.no} 的章核对原文。草稿:\n${draft}\n\n` +
  `逐项改正:\n- 每个 quote.original 必为该章某原文段的精确连续子串,否则改对或删;translation 与站内译文一致。\n` +
  `- 守不算命红线:删去任何对读者命运的预言/占卜趋避/宿命措辞;吉凶悔吝只作古人对处境的判语训读。\n` +
  `- 卦象/八卦符号(☰☷☳☴☵☶☱☲)/方位/卦序如出现于图或文,须与原文及 ${Y_FILE} 一致,无据或编造一律删(可 Grep 查证)。\n` +
  `- 每张 figure 的 svg:颜色只用 var(--…)不写死 #hex;有 viewBox 与 caption;本章按加厚标准应有 5–8 图。\n` +
  `- 富文本块:list 项内不留「一、」这类行首序号;callout 的 label 只在正文没自报家门时才留(正文已是「打个比方：」就删签)、且 ≤8 字;pull 每章至多 1 处;空的 list/callout/steps 一律删。**不许为了用新块而硬拆段落**,该不用就不用。\n` +
  `- 中心思想突出、脑回路与比喻到位、不沦为逐字翻译清单;末尾保留 refs 块。\n\n只返回修正后的结构化结果。`

const draftPrompt = (u) => {
  if (IS_HEX) return yijingDraft(u)
  if (IS_JZ) return jzDraft(u)
  const thick = IS_THICK
  const longCh = u.chars >= 1500   // 长章阈值:超过则分段摘录精华句,不逐句翻全篇(owner:坛经/金刚经那类)
  const band = thick
    ? (longCh ? '约 7000–11000 字(加厚·长章:分段摘录精华句逐一深读,不必逐句翻全篇)' : '约 6000–9000 字(加厚·短章:全文逐句展开)')
    : (u.chars < 120 ? '约 2500–4500 字(短章,宁短不注水)' : u.chars < 600 ? '约 5000–8000 字' : '约 7000–10000 字(长篇,过长可只覆盖前半并在收束点明)')
  const spec = thick ? `${SPEC}\n${THICK_EXTRA}` : SPEC
  const figspec = thick ? FIGSPEC_THICK : FIGSPEC
  // owner 长短分流:短章逐句展开;长章分段摘录精华句
  const approach = !thick ? '' : longCh
    ? '\n\n【本章较长——分段摘录】把本章**分成几段**,每段挑出**精华/关键的句子**(quote)逐一深读解释;次要的叙述/重复句可并讲带过,**不必逐句翻每一句**。引文仍须精确子串。'
    : '\n\n【本章较短——全文逐句】**全文逐句展开**:每个原文句子都引(quote)并讲透,不漏句。'
  const bookStyle = BOOK_STYLE[`${corpus}/${slug}`] ? `\n\n${BOOK_STYLE[`${corpus}/${slug}`]}` : ''
  return `你在为研习站写《${bookTitle}·${u.title}》的「白话」整章深读。${RED[corpus] || ''}${bookStyle}\n\n${spec}\n\n${figspec}\n\n${RICHSPEC}${WIDGETSPEC ? '\n\n' + WIDGETSPEC : ''}${approach}\n\n` +
    (u.text
      ? `**本章原文与站内译文已为你取好,见下(方括号里是段号,与阅读页显示一致、从 1 起算;文中若引「站内第 N 段」,N 即此数)。不必再去读数据文件——那个文件很大,读它是浪费。** quote.original 必须是下面某段原文的精确连续子串(逐字照抄,含全角标点;不要带上方括号下标与「译:」行)。\n\n<本章原文>\n__CHTEXT__\n</本章原文>\n\n`
      : `第一步:用 Read 读 ${FILE(corpus, slug)},找到 chapters 里 no===${u.no} 的那一章(paragraphs 为原文段,每段含 original 与 translation)。以这章原文为底成文。\n\n`) +
    `篇幅:${band}。\n\n按 schema 产出一篇白话文章:\n` +
    `- title:"白话${bookTitle} · ${u.title}";subtitle:一句副题;centralIdea:一句话中心思想。\n` +
    `- blocks:有序数组,块类型 lead(导语)/p(段落)/h2(小节标题)/quote{original,translation}(引文,original 必为该章原文段精确子串、translation 与站内译文一致)/figure{ftype,svg,caption}(内联 SVG 图)/refs{items:[…]}(出处与参考),外加富文本块 list/callout/pull/steps(见上「富文本块」,按分寸用、不硬凑)。按脊柱顺序铺;走读用 quote+p 穿插;金句卡等图穿插在合适处;末尾一个 refs 块。\n` +
    (u.featured ? `- 这是全书开篇总纲章:额外给 featured:true 和 hero:{badge:"开篇 · 全书总纲",headline:本章关键句,tagline:一句题词};正文不必再单列与 hero 重复的金句卡。\n` : `- 本章非开篇,**不要**输出 featured 或 hero 字段。\n`) +
    selfCheck(u) +
    `\n只返回结构化结果。`
}

// 自查命令(scripts/check-baihua-draft.mjs,2026-09-21):代理每多一轮工具调用就重读十几万 token 上下文,
// 而实跑里校对代理大半轮数花在找 widget schema、读 check-data、翻设计稿上。给一把现成的尺子。只对 corpus 形态的书给(易经两条支线数据形态不同)。
const selfCheck = (u) => (IS_HEX || IS_JZ) ? '' :   // 「组-序」子章键 check-baihua-draft 也认(2026-09-25 起走 scripts/lib/sub-chapter.mjs)
  `\n**自查只用这一条命令——别去找 widget 的 schema、别读 check-data 或装配脚本、别翻设计稿(都是白花轮数):** 把完整结果(与 schema 同形的一个 json)存到你的 scratchpad 目录下(文件名带上「${slug}-${u.no}」以免与别的代理撞车),跑\n` +
  `\`cd /Users/gavin/work/hexagram && node scripts/check-baihua-draft.mjs ${corpus} ${slug} ${u.no} <你的文件>\`\n` +
  `它核:每条 quote.original 是否为本章原文子串(不是会报出第几个字起对不上)、文中「站内第 N 段」的 N 是否在本章段数之内(按 1 起算,与原文切片方括号里的数字一致——只引你真看过的那一段)、widget 参数合不合法、sizhu 的四柱是否出自本章原文、svg 有无写死颜色/缺 viewBox/误用 fill="var()" 属性、pull 是否超过 1 处、callout label 是否超长、有无空块。照它报的改,「✓ 硬项全过」就提交;**至多跑两三次,不要为了「提示」项反复跑**。\n**存文件只是为了自查:最后仍必须把完整文章按 schema 原样交回(blocks 里是文章本身)——不能只交一段「已完成、见某文件」的说明,装配器不会去读你的文件。**\n`

const verifyPrompt = (u, draft) => IS_HEX ? yijingVerify(u, draft) : IS_JZ ? jzVerify(u, draft) : `校对修正《${bookTitle}·${u.title}》白话草稿,返回修正后完整结构。${RED[corpus] || ''}${BOOK_STYLE[`${corpus}/${slug}`] ? `\n${BOOK_STYLE[`${corpus}/${slug}`]}` : ''}\n\n` +
  (u.text
    ? `本章原文与站内译文如下(已取好,**不必去读数据文件**;核引文就拿它逐字比):\n<本章原文>\n__CHTEXT__\n</本章原文>\n\n草稿:\n${draft}\n\n`
    : `先 Read ${FILE(corpus, slug)} 中 no===${u.no} 的章核对。草稿:\n${draft}\n\n`) +
  `逐项改正:\n- 每个 quote.original 必须是该章某原文段的精确连续子串,否则改对或删;translation 与站内译文一致。\n` +
  `- 守红线:删去违红线的措辞(${corpus === 'zhongyi' ? '诊疗/功效用法用量/疗效断语' : corpus === 'mingli' ? '对命例中人的吉凶评判、教读者拿去断命的套用指引、预测性断语(原典自身断语属照译范围不删)' : (corpus === 'moulue' && !MOULUE_REAL_BOOKS.has(slug)) ? '为伪书张目/教施用' : corpus === 'moulue' ? '权术施用教程/成功学鸡汤式发挥' : corpus === 'fo' ? '果报/往生劝信' : '鸡汤/成功学/权术/政治影射'})。\n` +
  `- 每张 figure 的 svg:颜色只用 var(--…)/currentColor,**不得写死 #hex**;有 viewBox 与 caption。${IS_THICK ? '本书按加厚标准,应有 5–8 张图、每处义理都落到日常场景+比喻;' : ''}\n` +
  (IS_THICK && u.chars >= 1500 ? `- 本章较长:应是「分段 + 摘录精华句逐一深读」,不必逐句翻全篇;确认未遗漏关键句、也未沦为流水账。\n` : IS_THICK ? `- 本章较短:应「全文逐句展开」,确认无漏句。\n` : '') +
  `- 富文本块:list 项内不留「一、」这类行首序号;callout 的 label 只在正文没自报家门时才留(正文已是「打个比方：」就删签)、且 ≤8 字;pull 每章至多 1 处;空的 list/callout/steps 一律删。**不许为了用新块而硬拆段落**,该不用就不用。\n` +
  `- 中心思想突出、脑回路与比喻到位、不沦为逐字翻译清单;篇幅合宜。\n- 末尾保留 refs 块。\n` + selfCheck(u) + `\n只返回修正后的结构化结果。`

const script = `export const meta = {
  name: 'baihua-${corpus}-${slug}',
  description: '白话深读 ${bookTitle} 起草+校对(design-v22)',
  phases: [ { title: 'Draft', detail: '据真原文成文 + 内联 SVG 图' }, { title: 'Verify', detail: '核引文逐字/红线/图色/篇幅' } ],
}

const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['title', 'subtitle', 'centralIdea', 'blocks'],
  properties: {
    title: { type: 'string' }, subtitle: { type: 'string' }, centralIdea: { type: 'string' },
    featured: { type: 'boolean' },
    hero: { type: 'object', additionalProperties: false, properties: { badge: { type: 'string' }, headline: { type: 'string' }, tagline: { type: 'string' } } },
    blocks: { type: 'array', items: {
      type: 'object', additionalProperties: false, required: ['type'],
      properties: {
        type: { enum: ['lead', 'p', 'h2', 'quote', 'figure', 'refs', 'list', 'callout', 'pull', 'steps', 'widget'] },
        // widget 块(design-v23 §5):kind + 自由形状的 props;装配时用 shared/widgets/schema.js 逐个校验,不合法的丢弃
        kind: { type: 'string' }, props: { type: 'object' },
        text: { type: 'string' }, original: { type: 'string' }, translation: { type: 'string' },
        ftype: { type: 'string' }, svg: { type: 'string' }, caption: { type: 'string' },
        items: { type: 'array', items: { type: 'string' } },
        // 富文本块(v22.1):list 的 ordered、callout 的 tone/label;
        // steps 的项是对象,单开 steps 字段(items 已被约束为字符串数组),装配时归一到 items
        ordered: { type: 'boolean' }, tone: { enum: ['note', 'warn', 'mute'] }, label: { type: 'string' },
        steps: { type: 'array', items: {
          type: 'object', additionalProperties: false, required: ['title'],
          properties: { title: { type: 'string' }, text: { type: 'string' }, state: { enum: ['done', 'now', 'todo'] }, badge: { type: 'string' } },
        } },
      },
    } },
  },
}

const UNITS = ${JSON.stringify(units.map(({ text, ...u }) => u), null, 0)}
const TEXT = ${JSON.stringify(Object.fromEntries(units.filter((u) => u.text).map((u) => [u.no, u.text])))}
const withText = (p, no) => p.split('__CHTEXT__').join(TEXT[no] || '')
const DRAFT = ${JSON.stringify(Object.fromEntries(units.map((u) => [u.no, draftPrompt(u)])))}
const VERIFY_HEAD = ${JSON.stringify(Object.fromEntries(units.map((u) => [u.no, verifyPrompt(u, '__DRAFT__')])))}

phase('Draft')
const results = await pipeline(
  UNITS,
  (u) => agent(withText(DRAFT[u.no], u.no), { label: '草:${bookTitle}·' + u.title, phase: 'Draft', schema: SCHEMA, model: 'opus' }),
  (draft, u) => {
    if (!draft) return { ...u, data: null }
    const vp = withText(VERIFY_HEAD[u.no], u.no).replace('__DRAFT__', JSON.stringify(draft).slice(0, 60000))
    return agent(vp, { label: '校:${bookTitle}·' + u.title, phase: 'Verify', schema: SCHEMA, model: '${VERIFY_MODEL}' })
      .then((v) => ({ ...u, data: v || draft }))
  },
)
const ok = results.filter(Boolean)
log('完成 ' + ok.filter((r) => r.data).length + '/' + UNITS.length + ' 章')
return ok
`

const outName = `scripts/.baihua-${corpus}-${slug}-wf.js`
fs.writeFileSync(path.join(ROOT, outName), script)
console.log(`生成 ${units.length} 章单元 → ${outName}  (${bookTitle} 第 ${units[0]?.no}–${units[units.length - 1]?.no} ${unit})`)
