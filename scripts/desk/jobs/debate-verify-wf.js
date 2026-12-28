export const meta = {
  name: 'debate-facts-verify',
  description: '百家争鸣 88 场与讲它的长文:核查补丁的独立复验',
  phases: [{ title: '补丁复验' }],
}
// 每个代理验一片补丁,只交不成立的;合并由 debate-facts.mjs 做。
const ROOT = '/Users/gavin/work/hexagram', DIR = ROOT + '/scripts/.desk-jobs/around/zm'
const S = { type: 'object', required: ['n', 'note'], properties: { n: { type: 'number' }, note: { type: 'string' } } }
const res = await parallel(args.ids.map((id) => () => agent(`「百家争鸣」网页与 App 的文章被人逐句核过,交了一批「原句 → 改句」的补丁。你独立验这些补丁成不成立;你没参与,既不护原文也不护补丁。
补丁:${DIR}/${id}.json(数组,下标从 0;file 在 ${ROOT}/src/data/debates/ 下,目前还是改前的样子)。书的原文在 ${ROOT}/public/desk/v1(manifest.json → books[].file;segs[].o 原文、.t 译文),自己写脚本一次把补丁与它在文件里的前后文、why 里提到的原文列出来看。
逐条问:① why 说的依据查得到吗、说的对吗;② 改句对原文是不是真的更准,有没有带进新错、说过头、把话说漏;③ 放回上下文接得上吗(前后句、同一场别处的说法、图里的字、发言的口气);④ 只是换个说法、原句本来不错的,改了无害就放过,改差了就否。
只交有问题的,写 ${DIR}/../zm-veto/${id}.json :[ { "i": 下标, "new": "可用更好的改句就写,标点全角半角照原文件;整条不该改就不写这个字段", "why": "为什么" } ],都成立写 []。new 里不动引文、不换行、** 成对。
写完跑 node ${ROOT}/scripts/desk/jobs/debate-facts.mjs check ${id} ,改到 OK。不改仓库里别的文件,不跑 git,临时脚本只写在 ${DIR}/tmp-v-${id}/(自己建),不许删或移动任何目录,不许写 /tmp 下的公用文件名。
n 填否掉或另改的条数,note 写最要紧的两处(二百字内)。`, { label: '验 ' + id, phase: '补丁复验', schema: S, model: 'opus' })))
return { of: args.ids.length, bad: args.ids.filter((_, i) => !res[i]), n: res.filter(Boolean).reduce((a, x) => a + x.n, 0) }
