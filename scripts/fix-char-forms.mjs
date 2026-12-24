// 全站用字订正(一次性订正脚本,2026-12-07;网站走查「交主会话」第 1、2 条)
//
// 用法:node scripts/fix-char-forms.mjs [--dry] [--skip-dirty] [文件…]
//
// 规则表在 scripts/lib/char-forms.mjs,t2s() 末尾调用同一张表,重抓得同样结果:
//   ① 「乾」读 gān 的词按语境转「干」(泪始乾 / 乾姜 / 口乾 / 命理书里作天干的「乾」……),卦名与专名照留;
//   ② OpenCC 不转的异体残留(衞 鬭 鬬 鬪 鄕 呉 黒 凖 囘 戸 脗 旡 曁)归规范简体(「鬬」同日补入);竖排冒号「︰」→「：」同日补入;
//   ③ 五音的「徵」被繁转简误成「征」的,按语境转回「徵」(2026-12-24)。这一类**连白话图(svg)一起改**——图里的音名就是要读的字;
//      改完须跑 node scripts/desk/figs-rekey.mjs <旧提交> --write(desk-figs 以 svg 哈希为键,由它搬字换键,故此处不碰 desk-figs)。
// 为什么不重抓:CLAUDE.md「工程上踩过的坑」——整站重抓会把管线后来的改动一并带进旧书,**改字一类的全局订正走映射脚本直接改生成物**。
//
// 作用范围:原文生成物(src/data/<组>/classics)与引它的各层一并改——锚注 term、详注 k、白话引文、读法 k、组包 k、名句、
// 争鸣 cite、导读引文、版本流变、断句 / 换标层(scripts/authored/*-punct.json)、课本正文(scripts/sources/guwen/textbook.json)、
// 古文换标前底本快照(scripts/sources/guwen/punct-base.json,guwen-punct-sync 拿它与生成物比对,须同步)、
// 书桌内置读法包(apps/desk/Desk/Study)。规则只认读 gān 的词与异体字,站内自写的文字里出现同样的词也一并归正。
// 不动:易经组(src/data/yijing、scripts/authored/translations.json——表中词在易经原文里一条都没有,这里也不扫)、
// 韵书(src/data/rhyme:字表按字收,异体是独立条目)、观书(src/data/books)、管线配置里的维基页名(繁体原样)、docs。
// 直接改文件原文(不经 JSON 重排),缩进键序不变;幂等,可重复跑。
// --skip-dirty:跳过工作区里有未提交改动的文件(别的代理正在改的),等它们提交后再跑一遍补上。

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { ganForm, variantForm, zhiForm, VARIANT_FIX } from './lib/char-forms.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const SKIP_DIRTY = args.includes('--skip-dirty')
const explicit = args.filter((a) => !a.startsWith('--'))

const walk = (dir) => fs.existsSync(dir)
  ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name)
    return d.isDirectory() ? walk(p) : d.name.endsWith('.json') ? [p] : []
  })
  : []

const rel = (p) => path.relative(ROOT, p)
const EXCLUDE = [
  /^src\/data\/yijing\//, /^src\/data\/rhyme\//, /^src\/data\/books\//,
  /^scripts\/authored\/translations\.json$/, /^scripts\/authored\/hexagram-meta\.json$/,
  /^scripts\/authored\/desk-study\/drafts\//,
]
const targets = explicit.length
  ? explicit.map((f) => path.resolve(ROOT, f))
  : [
    ...walk(path.join(ROOT, 'src/data')),
    ...walk(path.join(ROOT, 'scripts/authored')),
    path.join(ROOT, 'scripts/sources/guwen/textbook.json'),
    path.join(ROOT, 'scripts/sources/guwen/punct-base.json'),
    ...walk(path.join(ROOT, 'apps/desk/Desk/Study')),
  ].filter((p) => !EXCLUDE.some((re) => re.test(rel(p))))

const dirty = new Set()
if (SKIP_DIRTY) {
  const out = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' })
  for (const line of out.split('\n')) if (line.trim()) dirty.add(line.slice(3))
}

// 讲版本异文的句子照录旧字形(说的就是那个本子怎么写),不归正:
const PROTECT = [
  '坤阴乾明',                        // 梅花易数读法段旨:乾卦主晴明,不是「阴干」
  '「钩心斗角」的「斗」作「鬭」',   // 古文观止白话·阿房宫赋:吴本旧字形
  '吴本作「簷」「鬭」',              // 古文观止延伸·阿房宫赋:课本 / 吴本对校
  '古书写作「乾呕」，「乾」同「干」', // 中医组包·干呕
  '"aliases": [\n        "乾呕"\n      ]', // 中医组包·干呕卡的别称:旧写法作检索别名
]
// 白话 figure 的 svg 串整串护住:书桌 desk-figs 以 svg 的哈希为键,svg 一改就脱钩(2026-12-07 补)
const SVG_RE = /"svg": "(?:[^"\\]|\\.)*"/g
let svgs = []
const shield = (s) => {
  svgs = []
  const t = s.replace(SVG_RE, (m) => { svgs.push(m); return `\u0001${svgs.length - 1}\u0001` })
  return PROTECT.reduce((x, p, i) => x.replaceAll(p, `\u0000${i}\u0000`), t)
}
const unshield = (s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => PROTECT[i]).replace(/\u0001(\d+)\u0001/g, (_, i) => svgs[i])
const VAR_CHARS = [...VARIANT_FIX.keys()]
const ZHI_SKIP = /^scripts\/authored\/desk-figs\// // 由 figs-rekey 随 svg 一起搬
let nGan = 0, nVar = 0, nZhi = 0, nFiles = 0
const skipped = []
for (const fp of targets) {
  const r = rel(fp)
  const raw = fs.readFileSync(fp, 'utf8')
  const g = ganForm(shield(raw))
  const mid = unshield(variantForm(g))
  const next = ZHI_SKIP.test(r) ? mid : zhiForm(mid)
  if (next === raw) continue
  if (dirty.has(r)) { skipped.push(r); continue }
  let gan = 0
  const sh = shield(raw)
  for (let i = 0; i < sh.length; i++) if (sh[i] === '乾' && g[i] === '干') gan++
  const byChar = {}
  for (const c of sh) if (VAR_CHARS.includes(c)) byChar[c] = (byChar[c] || 0) + 1
  const v = Object.values(byChar).reduce((a, b) => a + b, 0)
  let zhi = 0
  for (let i = 0; i < mid.length; i++) if (mid[i] !== next[i]) zhi++
  nGan += gan; nVar += v; nZhi += zhi; nFiles++
  console.log(`${r}  乾→干 ${gan}  征→徵 ${zhi}  异体 ${v}${v ? ' ' + Object.entries(byChar).map(([c, n]) => `${c}${VARIANT_FIX.get(c)}×${n}`).join(' ') : ''}`)
  if (!DRY) fs.writeFileSync(fp, next)
}
console.log(`\n${DRY ? '(--dry)' : ''}${nFiles} 个文件,乾→干 ${nGan} 处,征→徵 ${nZhi} 处,异体 ${nVar} 处`)
if (skipped.length) console.log(`跳过(工作区有未提交改动,提交后再跑):\n  ${skipped.join('\n  ')}`)
