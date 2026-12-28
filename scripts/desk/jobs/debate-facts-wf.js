export const meta = {
  name: 'debate-facts',
  description: '百家争鸣 88 场与讲它的长文:逐场对原文、核史实',
  phases: [{ title: '争鸣核查' }],
}
// 每个代理核两场,只交「原句 → 改句」的补丁;合并由 scripts/desk/jobs/debate-facts.mjs 逐条核对后写回 src/data/debates/。
const ROOT = '/Users/gavin/work/hexagram', DIR = ROOT + '/scripts/.desk-jobs/around/zm'
const S = { type: 'object', required: ['n', 'note'], properties: { n: { type: 'number' }, note: { type: 'string' } } }
const run = (ids) => agent(`「百家争鸣」:同一个问题,几家各引自己的书说话,不评输赢。你独立核 ${ids.length} 场:${ids.join('、')}。读者是没学过的普通人。
每场两个文件:${ROOT}/src/data/debates/<id>.json(发言 point、点评 gloss、引文 cite、开场 framing、结尾 coda、导读 guide)与 ${ROOT}/src/data/debates/articles/<id>.json(长文,含图里的字)。
书的原文在 ${ROOT}/public/desk/v1(manifest.json → books[].file;segs[].o 原文、.t 译文),自己写脚本翻。逐句核:
1. 引文放回上下文:是不是这家的主张,还是它要驳的、别人说的;point / gloss / 长文对它的解释有没有说反、说绝、断章取义。
2. 史实与出处:人物、年代、谁先谁后、典故情节、数字、「某书某篇说过」,查得到原文的翻原文;拿不准的外部史实只有确知错了才改。
3. 发言替古人编的话,是不是那家书里真有的意思;有没有判了输赢;佛道不劝信,法家纵横不教人用。
4. 外行看不懂的硬词、半文言,影响理解的才改。说得对的一个字不动。
只交补丁,不改仓库里任何文件:写 ${DIR}/${ids[0]}.json ,格式 [ { "file": "wuwei.json 或 articles/wuwei.json", "old": "原文件里某个字符串值中的一段原话(足够长,在该文件里只出现一次,不含换行)", "new": "改成", "why": "错在哪,依据哪本书哪一段" } ]。引文 cite.quote、长文 quote 块的 o 不许动;加粗记号 ** 成对保留;标点跟原文件一致(用的半角就半角);字数与原句相近(图里的字不要变长)。没有错就写 []。
写完跑 node ${ROOT}/scripts/desk/jobs/debate-facts.mjs check ${ids[0]} ,有错改到 OK。临时脚本只写在 ${DIR}/tmp-${ids[0]}/(自己建),不许删或移动任何目录,不许写 /tmp 下的公用文件名,不跑 git。
n 填补丁条数,note 写最要紧的两处(二百字内)。`, { label: '争鸣 ' + ids.join('/'), phase: '争鸣核查', schema: S, model: 'opus' })
const res = await parallel(args.jobs.map((ids) => () => run(ids)))
return { of: res.length, bad: args.jobs.filter((_, i) => !res[i]).map((x) => x[0]), n: res.filter(Boolean).reduce((a, x) => a + x.n, 0) }
