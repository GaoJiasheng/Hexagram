export const meta = { name: 'study14', description: '新 14 部读法:一本一条线,定形 → 逐章 → 通观拼包(进暂存,主会话审后转正)', phases: [{ title: '定形' }, { title: '逐章' }, { title: '通观' }] }
const R = '/Users/gavin/work/hexagram'
const CMD = (id, step, act, x = '') => `cd ${R} && DESK_INCLUDE_HIDDEN=1 node scripts/desk/study-claude.mjs ${id} ${step} ${act}${x}`
const RULE = (id) => `只许写 scripts/.desk-study/${id}/ 之下的文件(由命令或你自己写)和自己的临时文件(文件名带 ${id});不改仓库别处,不碰 git,不联网。引号用「」『』,标点全角。`
const S1 = { type: 'object', properties: { units: { type: 'array', items: { type: 'number' } }, note: { type: 'string' } }, required: ['units', 'note'] }
const S2 = { type: 'object', properties: { ok: { type: 'boolean' }, note: { type: 'string' } }, required: ['ok', 'note'] }
const out = await pipeline(args.books,
  (b) => agent(`给《${b.title}》定「读法」的形(书 id:${b.id})。
1. 跑 ${CMD(b.id, 'shape', 'prep')} ,读它写出的提示 scripts/.desk-study/${b.id}/claude/shape.md,照提示读输入、写输出、自查到退出码 0。
   这本书的提醒:${b.hint}
2. 跑 ${CMD(b.id, 'shape', 'collect')} 收下。
3. 跑 ${CMD(b.id, 'data', 'prep')} ,从它写的 scripts/.desk-study/${b.id}/claude/todo.json 里取待写单元号(tag data-NN 的 NN),按 schema 交回 units(没有逐章步就空数组),note 写你定的形(两三句)。不要自己写逐章数据。
${RULE(b.id)}`, { label: b.id + ' 形', phase: '定形', schema: S1, model: 'opus' }),
  async (s, b) => {
    if (!s) return null
    const r = await parallel(s.units.map((u) => () => agent(`写《${b.title}》读法的逐章数据,单元 ${u}(书 id:${b.id})。读提示 ${R}/scripts/.desk-study/${b.id}/claude/data-${String(u).padStart(2, '0')}.md,照它读输入、写输出、按末尾命令自查到退出码 0(命令前加 DESK_INCLUDE_HIDDEN=1,在 ${R} 下跑)。
这本书的提醒:${b.hint}
段旨要让人看了就知道这一段在讲什么,用平白的话,不是把原文缩写成半文半白。只写这一个单元,不要 collect。
${RULE(b.id)}`, { label: `${b.id} ${u}`, phase: '逐章', schema: S2, model: 'opus' })))
    return { shape: s.note, units: s.units, bad: s.units.filter((u, i) => !r[i] || !r[i].ok), notes: r.filter((x) => x && x.note).map((x) => x.note) }
  },
  (d, b) => d && agent(`收《${b.title}》的读法并拼包(书 id:${b.id})。
1. ${d.units.length ? CMD(b.id, 'data', 'collect') + ' ;有单元没过的,看原因,能修的直接修 claude/out/ 里那份再收。' : '这本没有逐章步,跳过收逐章。'}
2. 跑 ${CMD(b.id, 'book', 'prep')} ;若写出了提示 claude/book.md,就照它写、自查、再跑 ${CMD(b.id, 'book', 'collect')} ;没有就跳过。
3. 跑 cd ${R} && DESK_INCLUDE_HIDDEN=1 node scripts/desk/study-apply.mjs ${b.id} 拼包进暂存 scripts/.desk-study/_staged/。报错就修到过闸。
4. 通读拼好的包一遍:书级卡与论点说得对不对、段旨有没有把意思讲反、汇读有没有收错。发现的错改在 claude/out/ 的单元稿里,重新 collect --force 再 apply。
note 写:段旨 / 骨架 / 说话人 / 汇读 / 卡 / 互指各多少,改了什么,有什么拿不准。
${RULE(b.id)}`, { label: b.id + ' 拼', phase: '通观', schema: S2, model: 'opus' }).then((x) => ({ id: b.id, units: d.units.length, bad: d.bad, shape: d.shape, ...(x || { ok: false, note: '没交' }) })))
return out
