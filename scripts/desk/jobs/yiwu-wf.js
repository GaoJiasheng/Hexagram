export const meta = { name: 'yiwu', description: '命理译文零碎疑误:逐段对原文判断,只改真错', phases: [{ title: '核' }] }
const S = { type: 'object', properties: { edits: { type: 'number' }, note: { type: 'string' } }, required: ['edits', 'note'] }
const N = Array.from({ length: args.n }, (_, i) => String(i + 1).padStart(3, '0'))
const P = (n) => `核命理古籍的站内译文。读 ${args.dir}/in/${n}.json(数组):每段有原文 original、译文 translation、hints(别人报的疑点,可能不对)。
逐段对着原文独立判断:
1. hints 里的提案:现行译文确实错才改,站得住(只是措辞轻重不同、旧注有此一说)就不改;提案改法不好可自拟。
2. 天干「己」、地支「巳」、副词「已」:底本刻本常互混,译文照抄成误字的一律在译文里改对(戊己土、巳酉丑、己丑己卯己巳己未己酉己亥等按六十甲子与文意定;「寅申巳亥」「巳亥」这类地支并举本来就对,别动)。把整段从头到尾查一遍,不只查提示处。译文里特意用括号说明「底本作巳」的地方保留说明。
3. 其他译文问题不必找,顺眼看到明显错译可一并改。
不改原文;断语照译,不加我方判断;全角标点、直角引号。
写到 ${args.dir}/out/${n}.json(临时文件名带 yiwu-${n}):[{"id":"…","edits":[{"from":"现行译文里恰好出现一次的一段原字(可带前后几个字保证唯一)","to":"改后","why":"几个字"}]}],每段一条,不改的 edits 给空数组;同段多处改动的 from 互不重叠,前一处改完后一处仍能找到。写完用脚本自查:id 齐、每个 from 按次序替换时恰好命中一次。只读这个输入、只写这个输出。按 schema 交回:edits = 改动总数,note = 值得主会话知道的(没有就空串)。`
phase('核')
const r = await parallel(N.map((n) => () => agent(P(n), { label: n, phase: '核', schema: S, model: 'opus' }).then((x) => x && { n, ...x })))
return { done: r.filter(Boolean).length, of: N.length, edits: r.filter(Boolean).reduce((a, x) => a + x.edits, 0), notes: r.filter((x) => x && x.note).map((x) => x.n + ' ' + x.note) }
