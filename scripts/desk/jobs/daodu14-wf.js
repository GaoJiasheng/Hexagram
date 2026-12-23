export const meta = { name: 'daodu14', description: '新 14 部书级导读:一部一人写,另一人核史实与引文', phases: [{ title: '写' }, { title: '核' }] }
const ROOT = '/Users/gavin/work/hexagram', OUT = ROOT + '/scripts/.desk-jobs/daodu14'
const RED = {
  ru: '讲古代礼制与思想史,不作现代礼仪教程;旧时尊卑男女之别照实说明时代。本站是选本,选了哪些、没选哪些要说清。',
  fo: '当譬喻文学与佛教文献讲,不劝信、不讲果报。',
  xin: '放回宋代理学的争论里讲,朱陆两边的话都讲,不判输赢,不作鸡汤。',
  fa: '《管子》非一人一时之作,诸篇的年代与归属如实并陈;不影射现代政治、不当权术教程。本站是选本,要说清。',
  dao: '按宗教史与科技史讲葛洪;丹药含铅汞砷、有毒,写明,不述做法剂量功效;不下成仙长生断语。',
  meng: '教育史与文献视角:编者、年代、版本、塾中怎么用、哪些句子进了俗语;撰人有异说的如实说;不作国学鸡汤、不劝人照做,旧规矩注出时代。',
}
const BOOKS = [['ru', 'liji', '礼记（选）'], ['fo', 'baiyujing', '百喻经'], ['xin', 'xiangshan', '象山语录'], ['fa', 'guanzi', '管子（选）'], ['dao', 'baopuzi', '抱朴子内篇'], ['meng', 'sanzijing', '三字经'], ['meng', 'baijiaxing', '百家姓'], ['meng', 'qianziwen', '千字文'], ['meng', 'dizigui', '弟子规'], ['meng', 'zengguang', '增广贤文'], ['meng', 'shenglvqimeng', '声律启蒙'], ['meng', 'liwengduiyun', '笠翁对韵'], ['meng', 'youxueqionglin', '幼学琼林'], ['meng', 'longwenbianying', '龙文鞭影']]
const S = { type: 'object', properties: { ok: { type: 'boolean' }, note: { type: 'string' } }, required: ['ok', 'note'] }
const base = (c, s) => `站内材料:原文与译文 ${ROOT}/src/data/${c}/classics/${s}.json;各章延伸在 ${ROOT}/src/data/${c}/yanyi.json 的 "${s}" 键;书目小传在 ${ROOT}/src/data/${c}/texts.json 里 slug 为 ${s} 的一条;底本说明 ${ROOT}/scripts/corpus/${c}.config.mjs(${c === 'dao' ? '抱朴子的在 ' + ROOT + '/scripts/fetch-dao.mjs' : '搜 ' + s});同组已有导读在 ${ROOT}/src/data/${c}/daodu/(有就读一两篇学体例;没有就读 ${ROOT}/src/data/fa/daodu/shenzi.json)。`
const WRITE = ([c, s, t]) => `给古籍研习站写《${t}》的书级导读「前世今生」。先通读作业标准 ${ROOT}/docs/daodu-production-standard.md,严格照它的体例、笔法、引文规矩与数据形状写。
${base(c, s)}
本组红线:${RED[c]}
史实只写站内材料已有的、或你十分确定的通行说法;拿不准的年代、卷数、版本、逸事不写,或明说「待考 / 一说」。他书原话不能确证逐字无误就转述。引文(quote 块)只引站内收录的原文,逐字照抄。全文用直角引号「」『』,全角标点,说大白话。短书(百家姓、千字文、弟子规、三字经这类)也要够 4000 字底线,但不要注水:多讲来历、版本、怎么用、影响与争议。
写到 ${OUT}/${s}.json,跑 cd ${ROOT} && node scripts/check-daodu-draft.mjs ${c} ${s} ${OUT}/${s}.json 直到「✓ 硬项全过」。只写这一个文件;临时文件名带上 ${s}。按 schema 交回:ok = 自查是否全过,note = 拿不准而写进去的史实(没有就空串)。`
const CHECK = ([c, s, t], d) => `你是《${t}》导读的核查者,稿子是另一个人写的:${OUT}/${s}.json。规矩见 ${ROOT}/docs/daodu-production-standard.md。${base(c, s)}
本组红线:${RED[c]}
机器查不出事实错,这正是你的活。逐句核:① 人名、年代、官职、书名卷数、版本源流、谁说过什么——与站内材料矛盾的改;站内没有、你也不十分确定的,删掉或改成「一说 / 待考」;② 对原文的概括与原文是否相符(说「全书没有 X」「共几章讲 Y」这类断言,自己搜一遍原文);③ 图与表里的字同样核;④ 有没有违反红线、有没有空话鸡汤;⑤ 弯引号换直角引号。写得对的不动。
作者自报拿不准处:${d && d.note || '无'}
直接就地改那个文件,改完再跑 cd ${ROOT} && node scripts/check-daodu-draft.mjs ${c} ${s} ${OUT}/${s}.json,须「✓ 硬项全过」。只改这一个文件;临时文件名带上 ${s}。按 schema 交回:ok = 是否全过,note = 改了哪些事实、还有哪些存疑。`
const r = await pipeline(BOOKS,
  (b) => agent(WRITE(b), { label: '写:' + b[2], phase: '写', schema: S, model: 'opus' }),
  (d, b) => agent(CHECK(b, d), { label: '核:' + b[2], phase: '核', schema: S, model: 'opus' }).then((x) => x && { b: b[1], ...x }))
return { done: r.filter((x) => x && x.ok).length, of: BOOKS.length, notes: r.filter(Boolean).map((x) => x.b + ' ' + x.note) }
