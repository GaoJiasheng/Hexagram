// 易经自查的常设闸(2027-01-01 读者来信指出「太极生八卦」排反后立)。两道:
//   ① 文字里算得出来的说法(爻题阴阳 / 卦序 / 错综互 / 上下卦 / 之卦 / 八宫 / 四象生八卦)逐条由卦画推算回查 —— yijing-claims.mjs
//      范围:易经全部数据与学堂页面,外加别组里讲到卦的文字(命理六爻 / 梅花、道藏、争鸣、书桌真源)
//   ② 白话配图里画的卦,与图上写的是不是同一卦;上下卦分界线是不是在三、四爻之间 —— yijing-figs.mjs
// 河图 / 洛书 / 八卦方位 / 消息卦环 / 太极树的图由引擎数据推出,另有 vitest。
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { makeChecker } from './yijing-claims.mjs'
import { checkFigure, badDividers, badCompass } from './yijing-figs.mjs'

// 人眼看过、不是在画某一卦的示意图(按图上第一行字认)。新图被拦下,先看图,确是示意才加进来
const SKETCH = [
  '屯卦六爻 · 一句话主旨', '大壮六爻 · 一句话主旨', // 爻题前的色块,不是卦画
  '三才两之 · 六画成卦', '六位分阴阳 · 当位与不当位', '六爻 = 三才', '错综其数', '周 流 六 虚', '六爻位置图', '蓍 · 卦 · 爻', '兼三才而两之',
]
// 分界线另有所指的图:观卦二阳(被观)与四阴(仰观)
const DIVIDER_OK = ['观 · 六爻身份']
// 引的是别书原话,不是说卦:《李虚中命书》「水火未济」
const CLAIM_OK = [/水火未济，多智多伤/]

const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\*\*/g, '')
const firstText = (svg) => (/<text[^>]*>([\s\S]*?)<\/text>/.exec(svg)?.[1] || '').replace(/<[^>]+>/g, '').trim()

export default function check({ ROOT, err, info }) {
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/hexagrams.json'), 'utf8'))
  const hexagrams = src.hexagrams || src
  const run = makeChecker(hexagrams)
  const files = execFileSync('git', ['ls-files', 'src/data/yijing', 'src/features/yijing', 'src/data/debates', 'src/data/dao', 'src/data/mingli', 'scripts/authored'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 })
    .split('\n').filter((f) => /\.(json|jsx|js)$/.test(f) && !/\.test\.jsx?$/.test(f) && !/\/classics\//.test(f) && fs.existsSync(path.join(ROOT, f)))
  for (const f of files) {
    const raw = fs.readFileSync(path.join(ROOT, f), 'utf8')
    const report = (text, where, home) => {
      for (const r of run(strip(text), where, home)) if (!CLAIM_OK.some((re) => re.test(r.text))) err(`易经推算 · ${r.rule}: ${r.where}「${r.text}」—— ${r.want}`)
    }
    if (!f.endsWith('.json')) { if (/[卦爻]/.test(raw)) report(raw, f); continue }
    const yj = /yijing/.test(f)
    const byChapter = /hexagrams\.json$|desk-(study|base)\/yijing/.test(f)
    const walk = (x, p, home) => {
      if (typeof x === 'string') { if (x.length > 3 && (yj || /[卦爻]/.test(x))) report(x, f + p, home); return }
      if (!x || typeof x !== 'object') return
      for (const k of Object.keys(x)) walk(x[k], `${p}/${k}`, byChapter && !Array.isArray(x) && /^\d+$/.test(k) && p.split('/').length <= 2 ? hexagrams.find((h) => h.id === +k) : home)
    }
    walk(JSON.parse(raw), '', null)
  }

  let figs = 0; let seen = 0
  for (const f of fs.readdirSync(path.join(ROOT, 'src/data/yijing/baihua'))) {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/yijing/baihua', f), 'utf8'))
    for (const [ch, c] of Object.entries(d.chapters || d)) {
      const home = f === 'hexagrams.json' ? hexagrams.find((h) => h.id === +ch) : null
      c.blocks?.forEach((b, i) => {
        if (!b.svg) return
        figs++
        const at = `易经配图 · ${f} 第 ${ch} 章 [${i}]`
        const title = firstText(b.svg)
        const rs = checkFigure(b.svg, hexagrams, home)
        seen += rs.length
        if (!SKETCH.some((t) => title.includes(t))) for (const r of rs) if (!r.ok) err(`${at}: 画出来的是「${r.name}」(自下而上 ${r.binary}),与图上写的${r.near ? `「${r.near}」` : ''}对不上`)
        for (const r of badCompass(b.svg)) err(`${at}: 八卦方位既不合先天也不合后天(从正上方起顺时针读作「${r}」;图一律上南下北、左东右西)`)
        if (!DIVIDER_OK.some((t) => title.includes(t))) for (const q of badDividers(b.svg)) err(`${at}: 上下卦分界线画错,线上面有 ${q.above} 爻(应为 3)`)
      })
    }
  }
  // 书桌的图解记录 / 原文旁的图:环形图里若齐八卦,方位同样须合先天或后天;标了方位字的,字与位置须一致
  const AT = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']
  const CN = { 南: 'S', 西南: 'SW', 西: 'W', 西北: 'NW', 北: 'N', 东北: 'NE', 东: 'E', 东南: 'SE' }
  let rings = 0
  const ringOf = (x, at) => {
    if (!x || typeof x !== 'object') return
    if (x.kind === 'ring' && Array.isArray(x.items)) {
      const got = AT.map((a) => x.items.filter((it) => it.at === a).map((it) => /[乾兑离震巽坎艮坤]/.exec(it.head || '')?.[0] || '').join(''))
      if (got.every((v) => v.length === 1) && new Set(got).size === 8) {
        rings++
        if (!['乾巽坎艮坤震离兑', '离坤兑乾坎艮震巽'].includes(got.join(''))) err(`${at}: 八卦方位既不合先天也不合后天(自南起顺时针「${got.join('')}」)`)
      }
      for (const it of x.items) {
        const d = /[·\s]([东西]?[南北]|[东西])$/.exec(`${it.head || ''}`)?.[1] || (CN[it.body] ? it.body : '')
        if (d && CN[d] && it.at && AT.includes(it.at) && CN[d] !== it.at) err(`${at}: 「${it.head}」标的是${d},却放在 ${it.at}`)
      }
    }
    for (const k of Object.keys(x)) ringOf(x[k], `${at}/${k}`)
  }
  for (const dir of ['desk-figs', 'desk-tu']) {
    const abs = path.join(ROOT, 'scripts/authored', dir)
    for (const f of fs.readdirSync(abs)) if (f.endsWith('.json')) ringOf(JSON.parse(fs.readFileSync(path.join(abs, f), 'utf8')), `书桌图解 ${dir}/${f}`)
  }

  // ③ 给程序看的字样不许漏给读者(全站白话):文件路径、字段名
  const LEAK = /src\/data|\.json\b|\.mjs\b|(?<![A-Za-z])(?:binary|trigrams?|hexagrams?|upperTrigram|lowerTrigram|guazhu|corpus|slug|quote\.original)(?![A-Za-z])/i
  for (const g of fs.readdirSync(path.join(ROOT, 'src/data'))) {
    const dir = path.join(ROOT, 'src/data', g, 'baihua')
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir)) {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
      for (const [ch, c] of Object.entries(d.chapters || d)) c.blocks?.forEach((b, i) => {
        for (const t of [b.text, b.caption, b.source, b.label, ...(Array.isArray(b.items) ? b.items : []), b.svg && strip(b.svg)]) {
          const m = typeof t === 'string' && LEAK.exec(t)
          if (m) err(`白话 ${g}/${f} 第 ${ch} 章 [${i}]: 漏出给程序看的字样「${m[0]}」`)
        }
        // ④ 条目写在不渲染 items 的块里,页面上整段不显示
        if (['p', 'h2', 'lead', 'quote'].includes(b.type) && b.items?.length) err(`白话 ${g}/${f} 第 ${ch} 章 [${i}]: ${b.type} 块带了 items,页面不会显示,应另起 list`)
      })
    }
  }
  info(`易经自查: 推算得出的说法 ${run.checked.n} 处 · 配图 ${figs} 张(认出卦画 ${seen} 个)· 书桌八卦环 ${rings} 幅`)
}
