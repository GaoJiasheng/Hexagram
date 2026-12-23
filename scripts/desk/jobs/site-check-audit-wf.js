export const meta = {
  name: 'site-check-audit',
  description: '全站译注核查:逐条审 Codex 提案(收 / 驳 / 另改),一片一个代理',
  phases: [{ title: '审' }],
}
const names = Array.from({ length: args.n }, (_, i) => `${args.batch}-${String(i + 1).padStart(3, '0')}`)
const S = { type: 'object', properties: { accept: { type: 'number' }, reject: { type: 'number' }, custom: { type: 'number' }, note: { type: 'string', description: '值得主会话知道的事,没有就空串' } }, required: ['accept', 'reject', 'custom', 'note'] }
const P = (n) => `你审古籍站译文、锚注、延伸的改动提案。读 ${args.dir}/in/${n}.json(数组):每条有原文 original、现行文字 current、提案把 from 换成 to、理由 why;proposal 为 doubt 的是提案人自己也拿不准的。original / current 写「(同上一条)」的沿用上一条。

逐条对着原文独立判断,别被理由牵着走:
- accept:现行文字确实错了,而且改法对、接得上上下文。proposal=doubt 的不能 accept,要改就用 custom。
- reject:现行译法站得住(历来有这一说、或只是措辞不同)、理由不成立、或改了反而错 / 更拗口。拿不准就 reject。
- custom:现行确实错,但改法不好——自己给 from(current 里只出现一次的一段原字)与 to(只动错处,平实直译,全角标点,直角引号;锚注改后全条 ≤ 40 字)。
儒典以朱熹集注一系为主;佛道不宣化;中医不述疗效;命理照译断语、我方文字不下断语。原文以给出的为准,不改原文。

全部条目都要裁决,写到 ${args.dir}/out/${n}.json(先写到 ${args.dir}/out/${n}.tmp 自查是合法 JSON、条数齐、custom 的 from 在 current 里恰好一次,再改名):
[{"id":"…","d":"accept|reject|custom","from":"custom 才写","to":"custom 才写","why":"reject / custom 一句话说明"}]
只读这一个输入、只写这一个输出,不读仓库、不联网。同时有别的代理在用同一个临时目录:要写脚本或临时文件,文件名一律带上 ${n},别用 a.py、a.txt 这类通用名。`
phase('审')
const r = await parallel(names.map((n) => () => agent(P(n), { label: n, phase: '审', schema: S, model: 'opus' }).then((x) => x && { n, ...x })))
return { done: r.filter(Boolean).length, of: names.length, notes: r.filter((x) => x && x.note).map((x) => `${x.n} ${x.note}`) }
