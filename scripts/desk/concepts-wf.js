// 书桌概念卡 · Claude 工作流跑法(Codex 额度不够、owner 明确放行时用;文件头见 scripts/desk/concepts-claude.mjs)。
//   1. node scripts/desk/concepts-claude.mjs <组> prep        → scripts/.desk-concepts/<组>/claude/args.json
//   2. Workflow({scriptPath: 'scripts/desk/concepts-wf.js', args: <args.json 的内容>})
//        单元多(一百来张)时分段、串行地跑:args 里加 from / to(下标,含 from 不含 to),如 {...args, from: 0, to: 25}
//   3. node scripts/desk/concepts-claude.mjs <组> collect     → 再 node scripts/desk/concepts-apply.mjs <组>
// 每张卡:Sonnet 起草(写 unit.draft)→ Opus 核查(读起草稿与输入,把整张卡写 unit.out)。代理只读输入、只写这两处,自查走 concepts-claude.mjs check。
export const meta = {
  name: 'desk-concepts',
  description: '书桌概念卡:每张卡 Sonnet 起草 → Opus 核查(落点子串、红线、白话讲清)',
  phases: [{ title: 'Draft', detail: 'sonnet:读输入分片,写起草稿' }, { title: 'Verify', detail: 'opus:逐条核,把整张卡写到核查稿' }],
}

const SCHEMA_D = { type: 'object', additionalProperties: false, required: ['note'], properties: { note: { type: 'string' } } }
const SCHEMA_V = { type: 'object', additionalProperties: false, required: ['note'], properties: { changed: { type: 'integer' }, note: { type: 'string' } } }

const DRAFT = (a, u) => `你在给古籍学习 App「观象 · 书桌」写一张概念卡:${u.name}(id:${u.id},tier:${u.tier})。
先用 Read 读 ${a.draftMd},照里面的指令做。
输入文件:${u.in}
输出写到(用 Write 写这一个文件,内容是一张卡的 JSON):${u.draft}
除这两个文件与 DRAFT.md,不读仓库里别的文件(运行自查命令除外);不委派。写完按 DRAFT.md 末尾的办法自查(命令里的 <id> 是 ${u.id})。
最后只回一行:写了哪些节、自查结果。`

const VERIFY = (a, u) => `你是概念卡「${u.name}」(id:${u.id})的核查者。
先用 Read 读 ${a.verifyMd},照里面的指令做。
依据(输入文件):${u.in}
起草稿(只读,不要改):${u.draft}
把核查后的整张卡写到(用 Write,内容是一张卡的 JSON):${u.out}
除这些文件与 VERIFY.md,不读仓库里别的文件(运行自查命令除外);不委派。写完按 VERIFY.md 末尾的办法自查(命令里的 <id> 是 ${u.id})。
最后只回几行:改了几处、各是什么(一句一条)、仍拿不准而没改的。`

// 参数也可以只给 {argsFile, from?, to?}:单元多时 args.json 有几十 KB,由一个小代理读进来,省得主会话把整份贴进参数
if (args && args.argsFile && !args.units) {
  const loaded = await agent(`读 JSON 文件 ${args.argsFile},把它的内容原样作为结果交回(group、draftMd、verifyMd 三个字符串与 units 数组,units 每项的 id、name、tier、in、draft、out 六个键一个不落、一字不改)。不要做别的事。`, {
    label: 'load-args', phase: 'Draft', model: 'sonnet',
    schema: { type: 'object', required: ['group', 'units', 'draftMd', 'verifyMd'], properties: { group: { type: 'string' }, draftMd: { type: 'string' }, verifyMd: { type: 'string' },
      units: { type: 'array', items: { type: 'object', required: ['id', 'in', 'draft', 'out'], properties: { id: { type: 'string' }, name: { type: 'string' }, tier: { type: 'string' }, in: { type: 'string' }, draft: { type: 'string' }, out: { type: 'string' } } } } } },
  })
  if (!loaded) return { group: null, done: [], failed: ['load-args'] }
  Object.assign(args, loaded)
}
const all = args.units || []
const units = all.slice(args.from ?? 0, args.to ?? all.length)
log(`概念卡 ${args.group}:本次 ${units.length} 张(共 ${all.length})`)
const results = await pipeline(
  units,
  (u) => agent(DRAFT(args, u), { label: `draft:${u.id}`, phase: 'Draft', schema: SCHEMA_D, model: 'sonnet' }),
  (draft, u) => (draft ? agent(VERIFY(args, u), { label: `verify:${u.id}`, phase: 'Verify', schema: SCHEMA_V, model: 'opus' }).then((v) => ({ id: u.id, draft: draft.note, verify: v ? { changed: v.changed ?? null, note: v.note } : null })) : null),
)
const done = [], failed = []
results.forEach((r, i) => { if (r && r.verify) done.push(r); else failed.push({ id: units[i].id, stage: r ? 'verify' : 'draft' }) })
log(`完成 ${done.length}/${units.length} · 失败 ${failed.length}${failed.length ? ':' + failed.map((f) => `${f.id}(${f.stage})`).join(' ') : ''}`)
return { group: args.group, done, failed }
