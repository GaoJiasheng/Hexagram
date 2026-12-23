#!/usr/bin/env node
// 观象 · 书桌 —— 照原图画的图(svg-art.mjs / SvgArt.swift)与浏览器画的同一张 SVG 对照。三步,中间一步在模拟器里跑:
//   ① node scripts/desk/svg-art-compare.mjs prep <目录> [张数=40|all] 全部没有结构化记录的图写进 <目录>/in.json,另挑 N 张标 png(每本书都有,偏挑带箭头 / 旋转 / 虚线 / 路径 / 字距 / tspan 的)
//      all = 每一张都出图,但只出 iPad 宽浅色一种(全量过像素用,sheet 脚本加 --diff 只列差得多的)
//   ② SIMCTL_CHILD_DESK_DEMO=svgdump SIMCTL_CHILD_DESK_SVGDUMP=<目录> xcrun simctl launch <UDID> pub.gavin.hexa.desk      App 出 PNG 与每处字的位置
//   ③ PLAYWRIGHT=<playwright 包目录> node scripts/desk/svg-art-compare.mjs browser <目录>     浏览器出同尺寸 PNG、量同一批字,逐处比;打印差得多的
//   ④ python3 scripts/desk/svg-art-sheet.py <目录> <成品目录>        左浏览器、右 App 拼对照图
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DESK_BOOKS } from './books.mjs'
import { figKey } from './fig-gate.mjs'
import { parseSvg, svgArt } from './svg-art.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const [step, dir, n = '40'] = process.argv.slice(2)
if (!['prep', 'browser'].includes(step) || !dir) { console.error('用法见文件头'); process.exit(1) }

// 全部照原图画的图:站内 <组>/<书>#<章> 第 i 块
function allDrawn() {
  const out = []
  const theme = new Map(fs.existsSync(path.join(ROOT, 'public/desk/v1/manifest.json')) ? read('public/desk/v1/manifest.json').books.map((b) => [b.id, b]) : [])
  for (const g of fs.readdirSync(path.join(ROOT, 'src/data'))) {
    const d = `src/data/${g}/baihua`
    if (!fs.existsSync(path.join(ROOT, d))) continue
    for (const f of fs.readdirSync(path.join(ROOT, d)).filter((x) => x.endsWith('.json'))) {
      const slug = f.slice(0, -5)
      const book = DESK_BOOKS.find((b) => b.id === slug) ? slug : null
      if (!book) continue
      const figs = fs.existsSync(path.join(ROOT, `scripts/authored/desk-figs/${book}.json`)) ? read(`scripts/authored/desk-figs/${book}.json`) : {}
      for (const [ch, c] of Object.entries(read(`${d}/${f}`))) {
        const sib = (c.blocks || []).map((b) => b.svg).filter(Boolean)
        ;(c.blocks || []).forEach((b, i) => {
          if (b.type !== 'figure' || !b.svg || figs[figKey(b.svg)]) return
          const t = theme.get(book)
          out.push({ name: `${book}-${ch}-${i}`, book, title: t?.title || book, ch, i, cap: b.caption || '', svg: b.svg, sib, accent: t?.theme.accent, paper: t?.theme.paper, chTitle: c.title || '' })
        })
      }
    }
  }
  return out
}

const boxOf = (x) => parseSvg(x.svg).at.viewBox.trim().split(/[\s,]+/).map(Number)

// 挑样张:越少见的写法分越高;每本书至少一张,其余按还没见过的写法贪心补
const FEATURES = {
  marker: /marker-(end|start)/, 'start-marker': /marker-start/, rotate: /rotate\(/, scale: /scale\(/, matrix: /matrix\(/, dash: /stroke-dasharray/, arc: / d="[^"]*[Aa]/, smooth: / d="[^"]*[TtSs]/,
  path: /<path/, spacing: /letter-spacing[:=]"?[1-9]/, tspan: /<tspan/, clip: /clip-path/, pattern: /<pattern/, ellipse: /<ellipse/, polyline: /<polyline/, opacity: /[^-]opacity/, 'g-opacity': /<g [^>]*[^-]opacity/,
  'dup-attr': /text-anchor="[^"]*"[^>]*text-anchor="/, 'undef-var': /var\(--c\)/, wash: /cinnabar-bg/, 'paper-fill': /var\(--paper\)/, ochre: /ochre/, azure: /azure/, seal: /cinnabar-pure/, gua: /[\u4dc0-\u4dff\u2630-\u2637]/, end: /text-anchor[:=]"?end/,
}
function choose(all, want) {
  const freq = {}
  for (const x of all) { x.f = Object.keys(FEATURES).filter((k) => FEATURES[k].test(x.svg)); for (const k of x.f) freq[k] = (freq[k] || 0) + 1 }
  const seen = {}, out = []
  const score = (x) => x.f.reduce((s, k) => s + 1 / Math.sqrt(freq[k]) / (1 + (seen[k] || 0)) ** 2 + 0.02 / (1 + (seen[k] || 0)), 0) + x.svg.length / 4e6
  const take = (pool) => { const b = pool.filter((x) => !out.includes(x)).sort((p, q) => score(q) - score(p))[0]; if (b) { out.push(b); for (const k of b.f) seen[k] = (seen[k] || 0) + 1 } }
  for (const id of new Set(all.map((x) => x.book))) take(all.filter((x) => x.book === id))
  for (const k of ['marker', 'rotate', 'spacing', 'tspan', 'dash']) while (out.filter((x) => x.f.includes(k)).length < 5 && out.length < want) take(all.filter((x) => x.f.includes(k)))
  while (out.length < Math.min(want, all.length)) take(all)
  return out
}

const all = allDrawn()
if (step === 'prep') {
  fs.mkdirSync(dir, { recursive: true })
  const pick = new Set(n === 'all' ? all : choose(all, Number(n)))
  fs.writeFileSync(path.join(dir, 'in.json'), JSON.stringify(all.map((x) => ({ name: x.name, ...svgArt(x.svg, x.sib).draw, accent: x.accent, paper: x.paper, ...(pick.has(x) ? { png: n === 'all' ? 'one' : true } : {}) }))))
  fs.writeFileSync(path.join(dir, 'picked.json'), JSON.stringify([...pick].map((x) => ({ name: x.name, book: x.book, title: x.title, ch: x.ch, chTitle: x.chTitle, block: x.i, cap: x.cap, feats: x.f || [], ...(n === 'all' ? { one: true } : {}) })), null, 1))
  console.log(`${all.length} 张,挑出 ${pick.size} 张 → ${dir}/in.json`)
} else {
  const { chromium } = await import(pathToFileURL(path.join(process.env.PLAYWRIGHT || '', 'index.mjs')).href)
  const list = JSON.parse(fs.readFileSync(path.join(dir, 'picked.json'), 'utf8'))
  const picked = new Set(list.map((x) => x.name))
  const sizes = list[0]?.one ? [[680, false]] : [[360, false], [680, false], [680, true]]
  const app = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8'))
  const font = (f) => pathToFileURL(path.join(ROOT, 'apps/desk/Desk/Fonts', f)).href
  // 字体用 App 带的那几个文件,颜色用 App 的那套:比的是画法,不是两边的配色
  const vars = (x, dark) => {
    const lift = (h) => { const v = h.match(/\w\w/g).map((c) => parseInt(c, 16)); return dark ? `rgb(${v.map((c) => Math.round(c + (255 - c) * 0.32)).join(' ')})` : h }
    const a = lift(x.accent), p = (l, d) => (dark ? d : l)
    return `--ink:${p('#2A2623', '#EAE3D7')};--ink-soft:${p('#5A5349', '#B8B0A3')};--ink-faint:${p('#736A5F', '#948C80')};--cinnabar:${a};--cinnabar-bg:color-mix(in srgb,${a} ${dark ? 14 : 9}%,transparent);--cinnabar-pure:${p('#C8472F', '#E0654A')};--line:${p('#E9E2D6', '#34302B')};--paper-raised:${p('#FFFFFF', '#24211E')};--paper:${p(x.paper, '#171513')};--ochre:${p('#8F6511', '#DDAA3F')};--azure:${p('#2D5E9E', '#7AA9E6')};fill:${p('#2A2623', '#EAE3D7')}`
  }
  const page0 = (body) => `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:N;font-weight:400;src:url(${font('NotoSerifSC-Regular.ttf')})}@font-face{font-family:N;font-weight:700;src:url(${font('NotoSerifSC-Bold.ttf')})}@font-face{font-family:X;src:url(${font('GuanxiangDeskExt-Regular.ttf')})}
:root{--font-serif:N,X,'Songti SC',serif}body{margin:0}svg{display:block}</style>${body}`
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
  const page = await (await browser.newContext({ deviceScaleFactor: 2 })).newPage()
  const file = path.join(dir, 'page.html')
  let nText = 0, skipped = 0
  const bad = [], incomplete = Object.entries(app).filter(([, v]) => !v.ok).map(([k]) => k)
  for (let i = 0; i < all.length; i += 250) {
    const part = all.slice(i, i + 250)
    // 这里只量字,箭头 id 跨图撞上无妨
    fs.writeFileSync(file, page0(part.map((x) => `<div data-n="${x.name}">${x.svg}</div>`).join('\n')))
    await page.goto(pathToFileURL(file).href)
    await page.evaluate(() => document.fonts.ready)
    const got = await page.evaluate(() => [...document.querySelectorAll('div[data-n]')].map((d) => [d.dataset.n, [...d.querySelectorAll('text')].filter((t) => /[^ \t\r\n]/.test(t.textContent)).map((t) => {
      const multi = [...t.querySelectorAll('tspan')].some((s) => s.hasAttribute('x') || s.hasAttribute('y'))
      const p = t.getStartPositionOfChar(0)
      // 只有平移的变换并进坐标(App 那边也是并进去的);转过的留在自己的坐标里比
      const m = d.querySelector('svg').getScreenCTM().inverse().multiply(t.getScreenCTM()), flat = Math.abs(m.a - 1) < 1e-4 && Math.abs(m.b) < 1e-4 && Math.abs(m.d - 1) < 1e-4
      return { t: t.textContent.trim(), multi, x: p.x + (flat ? m.e : 0), y: p.y + (flat ? m.f : 0), w: t.getComputedTextLength() }
    })]))
    const vb = new Map(part.map((x) => [x.name, boxOf(x)]))
    for (const [name, ts] of got) {
      const mine = app[name]?.texts
      if (!mine) { bad.push([999, name, 'App 没有']); continue }
      if (ts.some((t) => t.multi)) { skipped += ts.length; continue }
      if (ts.length !== mine.length) { bad.push([999, name, `字 ${ts.length} 处,App ${mine.length} 处`]); continue }
      ts.forEach((t, k) => {
        nText++
        const [l, y, w] = mine[k], v = vb.get(name)
        const e = Math.max(Math.abs(t.w - w), Math.abs(t.x - v[0] - l), Math.abs(t.y - v[1] - y))
        if (e > 1) bad.push([e, name, `「${t.t.slice(0, 30)}」 浏览器 左${t.x.toFixed(1)} 基线${t.y.toFixed(1)} 宽${t.w.toFixed(1)} · App 左${l.toFixed(1)} 基线${y.toFixed(1)} 宽${w.toFixed(1)}`])
      })
    }
  }
  bad.sort((a, b) => b[0] - a[0])
  fs.writeFileSync(path.join(dir, 'diff.txt'), bad.map((b) => `${b[0].toFixed(2)}\t${b[1]}\t${b[2]}`).join('\n'))
  console.log(`比了 ${nText} 处字(另有分块 tspan 的图 ${skipped} 处不比);差 1 个单位以上的 ${bad.length} 处 → diff.txt;App 没读完的 ${incomplete.length} 张 ${incomplete.slice(0, 5).join(' ')}`)
  for (const b of bad.slice(0, 25)) console.log(`  ${b[0].toFixed(1)}  ${b[1]}  ${b[2]}`)
  for (const x of all.filter((y) => picked.has(y.name))) for (const [w, dark] of sizes) {
    const v = boxOf(x), h = Math.round((w * v[3]) / v[2])
    // 箭头定义写在邻图里的:把邻图也放进页里(不显示)
    fs.writeFileSync(file, page0(`<style>body{background:${dark ? '#171513' : x.paper};${vars(x, dark)}}</style><div style="width:${w}px;height:${h}px">${x.svg}</div><div style="position:absolute;left:-9999px;top:0;width:640px">${x.sib.filter((s) => s !== x.svg && /<marker/.test(s)).join('')}</div>`))
    await page.setViewportSize({ width: w, height: h })
    await page.goto(pathToFileURL(file).href)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: path.join(dir, `${x.name}-${w}-${dark ? 'dark' : 'light'}.web.png`) })
  }
  await browser.close()
}
