#!/usr/bin/env node
// 读法包 · Codex 起草稿人审时的批量修整(B 语录、C 论证两类;2026-12-05)。改的是上游工作目录 scripts/.desk-study/<书>/,
// 改完再 `node scripts/desk/study-apply.mjs <书>` 重装进暂存。幂等:同一本反复跑,结果不变。
//   node scripts/desk/study/review-codex-bc.mjs <书id…> [--dry]
//
// 通则(各书都做):
//   1 说话人改名:引书(《诗》《大要》、古语、经文……)标 kind:'book'、去书名号(同手写包的「诗」「书」「传」);
//     名字里的括注(「问者(万物同体)」「天子(设言)」)去掉,括注若是人名(「薛公(田文)」)挪进 aliases。shape 与各单元的 newSpeakers 都改。
//   2 段旨:原文 ≤ 20 字的段不要段旨(段旨等于把原文译一遍)。
//   3 骨架:B 类(问答体)整章若没有一组列举、七成以上的步都是「一步一整段」(不带 k、同段没有别的步),整章骨架不要
//     (短问短答不开骨架;步旨与段旨只是换个说法)。带列举的章留着——「摊开」是骨架真正有用的地方。
//     步上的 gist 不删(网站读法页的骨架先读步旨,没有才回落到起头那一段的段旨,2026-12-05 起)。
//   4 shape.assemble:personMin 3(按人汇读不足 3 条不成组)、conceptMax 12(概念汇读只取段旨点到的段,每章先一处,至多 12 条)。
//   5 结构图:单章节点没有 note 的,取该章骨架论点的第一小句补上(≤ 40 字)。
// 各书另有的(补别称、不出「只看某人」、个别改动)写在 BOOKS 里。
import fs from 'node:fs'
import path from 'node:path'
import { makeBookGetter } from '../check-desk-study.mjs'
import { ROOT } from '../concepts-lib.mjs'
import { CLASS_OF, workDir } from '../study-codex.mjs'

const len = (s) => [...String(s ?? '')].length
const BOOKISH = /^《|（引文）|（引语）|（未具经名）|^(经文|未具名经文|古语|俗语|谚|谚语|语|传|先王之书|商夏诗书|儒者之礼|周《诗》|召公《执令》|易|诗|书)$/
const ROLE_NOTE = /设|引|泛|示|未|问|辞|喻|例|论|称|命|经/

/** 说话人名字规整:{name, kind?, aliases?}。 */
export function normSpeaker(s) {
  const out = { ...s }
  const n = s.name || ''
  if (BOOKISH.test(n) || s.kind === 'book') {
    out.kind = 'book'
    out.name = n.replace(/（[^）]*）/g, '').replace(/[《》]/g, '')
    return out
  }
  const paren = [...n.matchAll(/（([^）]*)）/g)].map((m) => m[1])
  const bare = n.replace(/（[^）]*）/g, '').trim()
  if (bare && bare !== n) {
    out.name = bare
    const extra = paren.filter((p) => !ROLE_NOTE.test(p)).flatMap((p) => p.split(/[、，,]/)).map((x) => x.trim()).filter(Boolean)
    if (extra.length) out.aliases = [...new Set([...(s.aliases || []), ...extra])]
  }
  return out
}

// 各书另做的:aliases 补别称(只用于核「这人的名字在那段里」,也随汇读显示);noPath 不出「只看某人」;personMin 覆盖通则;
// dropSays 去掉某些人的开口标记;mapSays / mapRange 把开口改归到另一个 id;assemble 并进 shape.assemble(noSet 不成按人汇读等,见 study-codex 的 assemblePack)。
export const BOOKS = {
  tanjing: {
    aliases: { hongren: ['祖'], xuance: ['策'], xuanjue: ['觉'], shenxiu: ['秀'], weiqu: ['韦公', '使君', '刺史'], zhicheng: ['诚'], yinzong: ['宗'], zhiche: ['彻'], zhichang: ['常'], zhangriyong: ['别驾'] },
    mapSays: { biejia: 'zhangriyong' },
  },
  chuanxilu: {
    aliases: { wangshouren: ['师'], lucheng: ['原静'], zhuxi: ['晦庵', '朱子', '晦翁'], liangrifu: ['日孚'], xiaohui: ['惠'], qiandehong: ['洪'], xuai: ['曰仁'] },
    speakers: { chongyi: { name: '欧阳德', short: '崇一', aliases: ['崇一'] }, gudongqiao: { name: '顾东桥', aliases: ['东桥'] } },
    mapSays: { ouyangde: 'chongyi' },
    // 卷中「来书云」按书信归到写信的人(答顾东桥书 1–69、答陆原静书 82–121;道通、崇一两封已归对)
    mapRange: [{ ch: 2, from: 1, to: 69, who: 'laishuzhe', to_who: 'gudongqiao' }, { ch: 2, from: 82, to: 121, who: 'laishuzhe', to_who: 'lucheng' }],
    // 孔孟程朱是答语里引来的话,不是在场问学的人:标开口照旧(可着色、可出题),不出「只看某人」
    assemble: { noPath: ['kongzi', 'mengzi', 'chengzi', 'chengyi', 'chenghao', 'zhuxi'], noSet: ['xianru'] },
  },
  hanfeizi: {
    aliases: { jinwengong: ['文公'], qihuangong: ['桓公'], qijinggong: ['景公'], qinzhaoxiangwang: ['昭襄王', '昭王'], wuzixu: ['子胥'], luaigong: ['哀公'], guanzhong: ['管子', '仲父'], hanfei: ['韩子'] },
    mapSays: { nanzhe: 'huoyuezhe' },
    speakers: { huoyuezhe: { name: '难者' } },   // 四难里「或曰」领起的驳辞,不是一个人:名字不在段里,便不成按人汇读
    // 故事人物四百来位,按人汇读只给开口 ≥ 5 处的(网站读法页分片也须 ≤ 400 KB)
    assemble: { personMin: 5 },
  },
  mozi: {
    speakers: { kongqiu: { name: '孔子', aliases: ['孔丘', '孔某', '仲尼'] } },
    mapSays: { kongzi: 'kongqiu', zhiwuguizhe: 'wuguizhe' },
    // 设辞、泛称里的「说话人」不是一个人,不成按人汇读(开口标记照旧)
    assemble: { noSet: ['tianxiazhiren', 'feijianzhe', 'wuguizhe', 'ruzhe'] },
  },
}

const readJ = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const writeJ = (f, x) => fs.writeFileSync(f, JSON.stringify(x, null, 2) + '\n')

export function reviewBook(id, { book, dry = false } = {}) {
  const work = workDir(id)
  const cls = CLASS_OF[id]
  const cfg = BOOKS[id] || {}
  const log = []
  const shapeF = path.join(work, 'shape.json')
  const shape = readJ(shapeF)
  const chs = new Map(book.chapters.map((c) => [c.no, c.segs.map((s) => s.o || '')]))

  // 1 说话人(shape)
  let nRen = 0
  for (const [k, s] of Object.entries(shape.speakers || {})) {
    const t = normSpeaker(s)
    if (cfg.aliases?.[k]) t.aliases = [...new Set([...(t.aliases || []), ...cfg.aliases[k]])]
    if (JSON.stringify(t) !== JSON.stringify(s)) { shape.speakers[k] = t; nRen++ }
  }
  for (const [k, extra] of Object.entries(cfg.speakers || {})) { shape.speakers ??= {}; shape.speakers[k] = { ...(shape.speakers[k] || {}), ...extra } }

  // 单元
  const outDir = path.join(work, 'data/out')
  const files = fs.readdirSync(outDir).filter((f) => /^\d+\.json$/.test(f)).sort()
  const units = files.map((f) => [f, readJ(path.join(outDir, f))])
  let nGist = 0, nSk = 0, nSays = 0
  // 合并视图:章 → 骨架步(跨单元)
  const stepsOf = new Map()
  for (const [, u] of units) for (const [ch, r] of Object.entries(u.chapters || {})) if (r.skeleton) { if (!stepsOf.has(ch)) stepsOf.set(ch, []); stepsOf.get(ch).push(...r.skeleton.steps) }
  // B 类:整章骨架不要的章
  const dropSk = new Set(cfg.dropSkeleton || [])
  if (cls === 'B') for (const [ch, steps] of stepsOf) {
    const hasList = steps.some((s) => (s.lists || []).length)
    const one = steps.filter((s) => s.from === s.to && !s.k && !steps.some((o) => o !== s && o.from === s.from)).length
    if (!hasList && steps.length >= 2 && one / steps.length >= 0.7) dropSk.add(ch)
  }
  for (const [f, u] of units) {
    for (const [k, s] of Object.entries(u.newSpeakers || {})) {
      const t = normSpeaker(s)
      if (cfg.aliases?.[k]) t.aliases = [...new Set([...(t.aliases || []), ...cfg.aliases[k]])]
      if (JSON.stringify(t) !== JSON.stringify(s)) { u.newSpeakers[k] = t; nRen++ }
    }
    for (const [ch, r] of Object.entries(u.chapters || {})) {
      const segs = chs.get(Number(ch))
      for (const [seg, m] of Object.entries(r.marks || {})) {
        // 2 短段不要段旨
        if (m.gist && len(segs[seg]) <= 20) { delete m.gist; nGist++ }
        for (const [s2, g] of Object.entries(cfg.gist?.[ch] || {})) if (s2 === seg) { if (g) m.gist = g; else delete m.gist }
        if (m.says && cfg.dropSays) { const before = m.says.length; m.says = m.says.filter((sy) => !cfg.dropSays.includes(sy.who)); nSays += before - m.says.length; if (!m.says.length) delete m.says }
        if (m.says && cfg.mapSays) for (const sy of m.says) if (cfg.mapSays[sy.who]) { sy.who = cfg.mapSays[sy.who]; nSays++ }
        for (const r2 of cfg.mapRange || []) if (m.says && r2.ch === Number(ch) && Number(seg) >= r2.from && Number(seg) <= r2.to) for (const sy of m.says) if (sy.who === r2.who) { sy.who = r2.to_who; nSays++ }
        if (!Object.keys(m).length) delete r.marks[seg]
      }
      if (r.skeleton) {
        if (dropSk.has(ch)) { delete r.skeleton; nSk++; continue }
      }
    }
    if (!dry) writeJ(path.join(outDir, f), u)
  }
  // 4 拼包选项
  shape.assemble = { personMin: 3, conceptMax: 12, ...(shape.assemble || {}), ...(cfg.assemble || {}) }
  // 5 结构图补 note(取骨架论点首句)
  const thesis = {}
  for (const [, u] of units) for (const [ch, r] of Object.entries(u.chapters || {})) if (r.skeleton?.thesis) thesis[ch] = r.skeleton.thesis
  const bookOut = fs.existsSync(path.join(work, 'book/out.json')) ? readJ(path.join(work, 'book/out.json')) : null
  Object.assign(thesis, Object.fromEntries(Object.entries(bookOut?.thesis || {}).filter(([k]) => !thesis[k])))
  let nNote = 0
  const fill = (ns) => (ns || []).forEach((n) => {
    if (!n.note && n.from != null && n.from === n.to && thesis[n.from]) {
      let t = thesis[n.from].replace(/^(本篇|诸则|此篇|全篇)/, '')
      const cut = t.split(/[，；。]/)[0]
      if (len(cut) >= 6 && len(cut) <= 40) { n.note = cut; nNote++ }
    }
    fill(n.children)
  })
  if (shape.pack?.outline) fill(shape.pack.outline.nodes)
  if (cfg.outline) shape.pack.outline = cfg.outline
  if (cfg.shape) cfg.shape(shape)
  if (!dry) writeJ(shapeF, shape)
  log.push(`说话人规整 ${nRen} · 短段段旨去 ${nGist} · 整章骨架去 ${nSk}(${[...dropSk].join(',') || '无'}) · 开口改 ${nSays} · 结构图补 note ${nNote}`)
  return log
}

const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
if (IS_MAIN) {
  const argv = process.argv.slice(2)
  const dry = argv.includes('--dry')
  const books = makeBookGetter()
  for (const id of argv.filter((a) => !a.startsWith('--'))) {
    if (!['B', 'C'].includes(CLASS_OF[id])) { console.error(`✗ ${id} 不是 B / C 类`); continue }
    for (const l of reviewBook(id, { book: books(id), dry })) console.log(`${id} · ${l}`)
  }
  if (dry) console.log('[--dry 未写]')
  void ROOT
}
