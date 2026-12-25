export const meta = { name: 'daodu-shi', description: '史部两篇导读:《史记》书级 + 家级来路,各一人写一人核', phases: [{ title: '写' }, { title: '核' }] }
const ROOT = '/Users/gavin/work/hexagram', OUT = ROOT + '/scripts/.desk-jobs/daodu-shi'
const RED = '史学与文献视角:讲书怎么写成、怎么流传、怎么被读;不作现代政治影射、不作权术与成功学发挥、不作史学颂。史公受刑、褚少孙补书、十篇有录无书等有争议处,各说并陈,不裁断。本站是选本(二十四篇),选了哪些、没选哪些要说清。'
const BOOKS = [
  { k: 'shiji', t: '《史记》的书级导读「前世今生」', std: 'docs/daodu-production-standard.md', chk: 'node scripts/check-daodu-draft.mjs shi shiji', ref: `体例参照 ${ROOT}/src/data/fa/daodu/hanfeizi.json 与 ${ROOT}/src/data/guwen/daodu/guwenguanzhi.json`, extra: '重点:司马谈到司马迁两代人的书;五体怎么搭;太史公曰;宣布流传与十篇之缺、褚少孙;三家注的合刻与通行本;怎么读这二十四篇(同一件事分在几篇里写)。' },
  { k: 'school', t: '史部的家级导读「一家之来路」', std: 'docs/school-intro-standard.md', chk: 'node scripts/check-school-draft.mjs', ref: `体例参照 ${ROOT}/src/data/guwen/school.json(同属 C 类)`, extra: 'C 类,题目定为「给人立传这件事是怎么来的」(可自拟更好的标题,意思不变):史官与编年(春秋、左传)→ 国别与说辞(国语、战国策)→ 太史公书以人为纲 → 断代与官修(汉书以下)→ 后人怎么读史传(三家注、评点、古文选本)。与书级导读分工:书级讲《史记》这一部书自身,这一篇只讲史书的写法怎么一步步变,太史公只占其中一节,不要重复他的生平与三家注细目。引文除《史记》外可引站内《战国策》(zong/zhanguoce)、《古文观止》(guwen/guwenguanzhi)里收录的左传国语汉书篇目,按标准写明出处形状。底线 9000 字。' },
]
const S = { type: 'object', properties: { ok: { type: 'boolean' }, note: { type: 'string' } }, required: ['ok', 'note'] }
const base = `站内材料:原文与译文 ${ROOT}/src/data/shi/classics/shiji.json;各篇延伸 ${ROOT}/src/data/shi/yanyi.json;书目小传 ${ROOT}/src/data/shi/texts.json;底本说明 ${ROOT}/scripts/corpus/shi.config.mjs。`
const WRITE = (b) => `给古籍研习站写${b.t}。先通读作业标准 ${ROOT}/${b.std},严格照它的体例、笔法、引文规矩与数据形状写;${b.ref}。
${base}
${b.extra}
红线:${RED}
史实只写站内材料已有的、或你十分确定的通行说法;拿不准的年代、卷数、版本、逸事不写,或明说「待考 / 一说」。他书原话不能确证逐字无误就转述。引文(quote 块)只引站内收录的原文,逐字照抄。全文用直角引号「」『』,全角标点,说大白话,不注水。
写到 ${OUT}/${b.k}.json,跑 cd ${ROOT} && ${b.chk} ${OUT}/${b.k}.json${b.k === 'school' ? ' --floor 9000' : ''} 直到「✓ 硬项全过」。只写这一个文件。按 schema 交回:ok = 自查是否全过,note = 拿不准而写进去的史实(没有就空串)。`
const CHECK = (b, d) => `你是${b.t}的核查者,稿子是另一个人写的:${OUT}/${b.k}.json。规矩见 ${ROOT}/${b.std}。${base}
红线:${RED}
机器查不出事实错,这正是你的活。逐句核:① 人名、年代、官职、书名卷数、版本源流、谁说过什么——与站内材料矛盾的改;站内没有、你也不十分确定的,删掉或改成「一说 / 待考」;② 对原文的概括与原文是否相符(「共几篇讲 Y」这类断言自己搜一遍);③ 图与表里的字同样核;④ 有没有违反红线、空话鸡汤;⑤ 弯引号换直角引号。写得对的不动。
作者自报拿不准处:${d && d.note || '无'}
直接就地改那个文件,改完再跑 cd ${ROOT} && ${b.chk} ${OUT}/${b.k}.json${b.k === 'school' ? ' --floor 9000' : ''},须「✓ 硬项全过」。只改这一个文件。按 schema 交回:ok = 是否全过,note = 改了哪些事实、还有哪些存疑。`
const r = await pipeline(BOOKS,
  (b) => agent(WRITE(b), { label: '写:' + b.k, phase: '写', schema: S, model: 'opus' }),
  (d, b) => agent(CHECK(b, d), { label: '核:' + b.k, phase: '核', schema: S, model: 'opus' }).then((x) => x && { b: b.k, ...x }))
return { done: r.filter((x) => x && x.ok).length, of: BOOKS.length, notes: r.filter(Boolean).map((x) => x.b + ' ' + x.note) }
