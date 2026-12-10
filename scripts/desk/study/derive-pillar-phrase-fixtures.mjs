// 命例盘「书里的话」联动的对拍夹具(docs/desk-mingli-interactive-design.md §3 第 3 条):
//   node scripts/desk/study/derive-pillar-phrase-fixtures.mjs  → apps/desk/DeskTests/Fixtures/pillar-phrases.json
// 从九本命理书命例后的评语里(读法包 pillars 的 case 各处、四柱后 300 字)取真实出现的关系说法——三合 / 三会 / 六合 / 半合 / 冲 / 刑 / 害 /
// 天干五合 / 透 / 通根——按书、按类抽样;每条的「应识别成什么」由这里的一份独立实现 + 站内规则表(src/features/shared/ganzhi)算出,
// Swift 的 PillarPhrase 对着它逐条对拍(DeskTests/PillarRelationsTests)。另收几条规则上不成立的说法(子午卯酉、丙丁合、寅合卯),须识别为空。
// 夹具入库前人眼过一遍(这里打印每条的上下文)。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GAN, ZHI, GAN_HE, ZHI_LIUHE, ZHI_SANHE, ZHI_SANHUI, ZHI_LIUCHONG, ZHI_LIUHAI, analyzePillars } from '../../../src/features/shared/ganzhi/index.js'
import { gejuLens, tiaohouLens } from '../../../src/features/mingli/lenses.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const BOOKS = ['yuanhai', 'zhenquan', 'ditiansui', 'qiongtong', 'sanming', 'wuxingdayi', 'lixuzhong', 'luoluzi', 'yuzhao']
// 三刑的方向(《三命通会·论三刑》,与 GanzhiRules.xingArrows 同)
const XING = [['寅', '巳'], ['巳', '申'], ['申', '寅'], ['丑', '戌'], ['戌', '未'], ['未', '丑'], ['子', '卯'], ['卯', '子']]
const SELF_XING = ['辰', '午', '酉', '亥']
const isZ = (c) => ZHI.includes(c), isG = (c) => GAN.includes(c), isW = (c) => '木火土金水'.includes(c)
const samePair = (p, a, b) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a)

/** 一段文字里的关系说法 → [{at, len, key}]。key:sanhe:巳酉丑 · sanhui:寅卯辰 · liuhe:巳申 · banhe:巳丑 · chong:子午 · xing:寅巳 · hai:寅巳 · ganhe:甲己 · tou:丙 · gen:己>丑 */
export function parsePhrases(text) {
  const cs = [...text]
  const out = []
  let i = 0
  const at = (k) => cs[k] ?? ''
  while (i < cs.length) {
    let hit = null
    // 1. 三支成局 / 成方(次序不拘)
    // 前后紧挨着还有地支的(「辰巳午未」「子丑寅卯……」一长串)是列举,不算
    if (isZ(at(i)) && isZ(at(i + 1)) && isZ(at(i + 2)) && !isZ(at(i - 1)) && !isZ(at(i + 3))) {
      const tri = [at(i), at(i + 1), at(i + 2)]
      const sh = ZHI_SANHE.find((g) => g.zhi.every((z) => tri.includes(z)) && new Set(tri).size === 3)
      const sv = ZHI_SANHUI.find((g) => g.zhi.every((z) => tri.includes(z)) && new Set(tri).size === 3)
      if (sh || sv) {
        let n = 3
        if (at(i + n) === '三' && ['合', '会'].includes(at(i + n + 1))) n += 2
        else if (['会', '合', '全'].includes(at(i + n))) n += 1
        if (isW(at(i + n))) n += 1
        if (['局', '方'].includes(at(i + n))) n += 1
        hit = { len: n, key: sh ? `sanhe:${sh.zhi.join('')}` : `sanhui:${sv.zhi.join('')}` }
      }
    }
    // 2. 两支 + 冲 / 合 / 刑 / 害
    if (!hit && isZ(at(i))) {
      let a = at(i), b = null, rel = null, n = 0, half = false
      if (isZ(at(i + 1))) {
        b = at(i + 1); let k = i + 2
        if (at(k) === '半' && ['合', '会'].includes(at(k + 1))) { rel = '合'; half = true; n = k + 2 - i }
        else { if (at(k) === '相') k++; if ('冲合刑害'.includes(at(k)) && at(k)) { rel = at(k); n = k + 1 - i } }
      } else if ('冲合刑害'.includes(at(i + 1)) && at(i + 1) && isZ(at(i + 2))) { rel = at(i + 1); b = at(i + 2); n = 3 }
      else if (at(i + 1) === '与' && isZ(at(i + 2))) {
        b = at(i + 2); let k = i + 3
        if (at(k) === '相') k++
        if ('冲合刑害'.includes(at(k)) && at(k)) { rel = at(k); n = k + 1 - i }
      }
      if (rel && b) {
        let key = null
        if (rel === '冲' && ZHI_LIUCHONG.some((p) => samePair(p, a, b))) key = `chong:${ZHI_LIUCHONG.find((p) => samePair(p, a, b)).join('')}`
        else if (rel === '害' && ZHI_LIUHAI.some((p) => samePair(p, a, b))) key = `hai:${ZHI_LIUHAI.find((p) => samePair(p, a, b)).join('')}`
        else if (rel === '刑') {
          const ar = XING.find((p) => p[0] === a && p[1] === b) || XING.find((p) => p[0] === b && p[1] === a)
          if (ar) key = `xing:${ar.join('')}`
          else if (a === b && SELF_XING.includes(a)) key = `xing:${a}${a}`
        } else if (rel === '合') {
          const lh = ZHI_LIUHE.find((h) => samePair(h.pair, a, b))
          const sh = ZHI_SANHE.find((g) => g.zhi.includes(a) && g.zhi.includes(b) && a !== b)
          if (lh && !half) key = `liuhe:${lh.pair.join('')}`
          else if (sh) key = `banhe:${sh.zhi.filter((z) => z === a || z === b).join('')}`
        }
        if (key) hit = { len: n, key }
      }
    }
    // 3. 天干五合
    if (!hit && isG(at(i))) {
      let a = at(i), b = null, n = 0
      if (isG(at(i + 1))) { let k = i + 2; if (at(k) === '相') k++; if (at(k) === '合') { b = at(i + 1); n = k + 1 - i } }
      else if (at(i + 1) === '合' && isG(at(i + 2))) { b = at(i + 2); n = 3 }
      else if (at(i + 1) === '与' && isG(at(i + 2))) { let k = i + 3; if (at(k) === '相') k++; if (at(k) === '合') { b = at(i + 2); n = k + 1 - i } }
      const h = b && GAN_HE.find((x) => samePair(x.pair, a, b))
      if (h) hit = { len: n, key: `ganhe:${h.pair.join('')}` }
    }
    // 4. 通根(干在前)
    if (!hit && isG(at(i))) {
      let k = i + 1
      if (isW(at(k))) k++
      const w = at(k) + at(k + 1)
      if (['通根', '有根', '得根'].includes(w)) {
        k += 2
        if (['于', '在'].includes(at(k))) k++
        const zs = []
        while (isZ(at(k)) && zs.length < 2) { zs.push(at(k)); k++ }
        hit = { len: k - i, key: `gen:${at(i)}>${zs.join('')}` }
      }
    }
    // 5. 透(干在前:甲透 / 丙火透 / 透出)
    if (!hit && isG(at(i))) {
      let k = i + 1
      if (isW(at(k))) k++
      if (at(k) === '透') { k++; if (at(k) === '出') k++; hit = { len: k - i, key: `tou:${at(i)}` } }
    }
    // 6. 透在前:透丙 / 透出辛
    if (!hit && at(i) === '透') {
      let k = i + 1
      if (at(k) === '出') k++
      if (isG(at(k))) hit = { len: k + 1 - i, key: `tou:${at(k)}` }
    }
    // 7. 通根在前、干不在跟前:通根于亥 → 往前 10 字内最近的一个天干(没有记 ?)
    if (!hit && at(i) + at(i + 1) === '通根') {
      let k = i + 2
      if (['于', '在'].includes(at(k))) k++
      const zs = []
      while (isZ(at(k)) && zs.length < 2) { zs.push(at(k)); k++ }
      if (zs.length) {
        let g = '?'
        for (let j = i - 1; j >= Math.max(0, i - 10); j--) if (isG(at(j))) { g = at(j); break }
        hit = { len: k - i, key: `gen:${g}>${zs.join('')}` }
      }
    }
    if (hit) { out.push({ at: i, len: hit.len, s: cs.slice(i, i + hit.len).join(''), key: hit.key }); i += hit.len } else i++
  }
  return out
}

/** 一条说法在这一盘上缺哪几个字(干看天干、支看地支;透要天干有且某支藏着;通根要干在天干、所指之支在地支)。 */
export function missing(key, pillars) {
  const gans = pillars.map((p) => p[0]), zhis = pillars.map((p) => p[1])
  const [kind, body] = key.split(':')
  if (kind === 'tou') return gans.includes(body) ? [] : [body]
  if (kind === 'gen') {
    const [g, zs] = body.split('>')
    const g0 = g === '?' ? pillars[2][0] : g
    return [...(gans.includes(g0) ? [] : [g0]), ...[...zs].filter((z) => !zhis.includes(z))]
  }
  const chars = [...body]
  const pool = kind === 'ganhe' ? gans : zhis
  if (kind === 'xing' && chars[0] === chars[1]) return zhis.filter((z) => z === chars[0]).length >= 2 ? [] : [chars[0]]
  return chars.filter((c) => !pool.includes(c))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/desk/v1/manifest.json'), 'utf8'))
  const pool = []
  for (const id of BOOKS) {
    const b = m.books.find((x) => x.id === id)
    const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/desk/v1', b.file), 'utf8'))
    const st = JSON.parse(fs.readFileSync(path.join(ROOT, `scripts/.cache/desk-study/${id}.study.json`), 'utf8'))
    for (const p of st.pillars || []) {
      if (p.kind !== 'case') continue
      const ch = core.chapters.find((c) => c.no === p.ch)
      let t = ch.segs[p.seg].o.slice(p.at + p.raw.length, p.at + p.raw.length + 300)
      if (t.replace(/[\s甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥、，]/g, '').length < 5) t += (ch.segs[p.seg + 1]?.o || '').slice(0, 400)
      for (const h of parsePhrases(t)) {
        // 上下文:前后各取到句读(至多 14 字),保留真实写法
        const cs = [...t]
        let a = h.at, z = h.at + h.len
        while (a > 0 && h.at - a < 14 && !'。；，'.includes(cs[a - 1])) a--
        while (z < cs.length && z - (h.at + h.len) < 10 && !'。；，'.includes(cs[z])) z++
        const text = cs.slice(a, z).join('')
        pool.push({ book: id, ch: p.ch, seg: p.seg, pillars: p.pillars, text, phrase: h.s, key: h.key })
      }
    }
    // 命例少或没有命例的书(五行大义、李虚中、玉照……):全书原文里的说法也收几条(不配盘,只核识别)
    if (!pool.some((x) => x.book === id)) {
      for (const c of core.chapters) for (const [si, sg] of (c.segs || []).entries()) {
        const t = typeof sg.o === 'string' ? sg.o : ''
        for (const h of parsePhrases(t)) {
          const cs = [...t]
          let a = h.at, z = h.at + h.len
          while (a > 0 && h.at - a < 14 && !'。；，'.includes(cs[a - 1])) a--
          while (z < cs.length && z - (h.at + h.len) < 10 && !'。；，'.includes(cs[z])) z++
          pool.push({ book: id, ch: c.no, seg: si, pillars: null, text: cs.slice(a, z).join(''), phrase: h.s, key: h.key })
        }
      }
    }
  }
  // 按书 × 类抽样:每格至多 4 条(去掉同一句重复的),保证各类都在
  const seen = new Set(), picked = [], per = {}
  for (const x of pool) {
    const kind = x.key.split(':')[0]
    const cell = `${x.book}|${kind}`
    if (seen.has(x.text) || (per[cell] || 0) >= 4) continue
    seen.add(x.text); per[cell] = (per[cell] || 0) + 1
    picked.push(x)
  }
  // 规则上不成立的说法:识别为空(真实原文片段)
  const neg = [
    { book: 'ditiansui', text: '地支子午卯酉，又配', pillars: ['辛卯', '丁酉', '庚午', '丙子'] },
    { book: 'sanming', text: '字不旺，再有丙丁合尅', pillars: ['壬寅', '辛亥', '乙未', '丙子'] },
    { book: 'ditiansui', text: '午运拱寅合卯，采梁栋', pillars: ['丙辰', '庚寅', '乙卯', '丁亥'] },
    { book: 'sanming', text: '巳申酉皆金局', pillars: ['壬午', '己酉', '己巳', '壬申'] },
    { book: 'sanming', text: '柱中辰巳午未乃水墓衰绝之地', pillars: ['辛未', '壬辰', '丙午', '癸巳'] },
    { book: 'yuzhao', text: '子丑寅夘辰巳午未申酉戌亥也', pillars: null },
  ]
  const items = [
    ...picked.map((x) => {
      const keys = parsePhrases(x.text).map((h) => h.key)
      return { book: x.book, ch: x.ch, seg: x.seg, text: x.text, pillars: x.pillars, expect: keys, missing: x.pillars ? Object.fromEntries(keys.map((k) => [k, missing(k, x.pillars)])) : {} }
    }),
    ...neg.map((x) => ({ ...x, pillars: x.pillars ?? null, expect: parsePhrases(x.text).map((h) => h.key), missing: {} })),
  ]
  for (const x of items) console.log(`${x.book.padEnd(9)} ${(x.pillars || ['(不配盘)']).join(' ')}  「${x.text}」 → ${x.expect.join(' ') || '(无)'}  缺 ${JSON.stringify(Object.fromEntries(Object.entries(x.missing).filter(([, v]) => v.length)))}`)
  const kinds = {}
  for (const x of items) for (const k of x.expect) kinds[k.split(':')[0]] = (kinds[k.split(':')[0]] || 0) + 1
  console.log(`共 ${items.length} 条(其中反例 ${neg.length});各类:${JSON.stringify(kinds)};取自 ${new Set(items.map((x) => x.book)).size} 本书;全部候选 ${pool.length}`)
  const f = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/pillar-phrases.json')
  fs.writeFileSync(f, JSON.stringify({ note: '命例盘评语关系词识别对拍夹具,scripts/desk/study/derive-pillar-phrase-fixtures.mjs 生成', items }, null, 1) + '\n')
  console.log('→ ' + path.relative(ROOT, f))
  // 三派镜头的对拍(站内 lenses.js):格局镜头(透干 → 以谁论 → 格名)、调候镜头(查站内调候矩阵)、五行计数(站内 analyzePillars)
  const matrix = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/mingli/matrix/qiongtong.json'), 'utf8'))
  const charts = [...new Map(pool.filter((x) => x.pillars).map((x) => [x.pillars.join(''), x.pillars])).values()]
  const lens = charts.map((p) => {
    const g = gejuLens(p), t = tiaohouLens(p, matrix, null, null)
    return { pillars: p, geju: g.geju.name, ch: g.geju.ch, main: g.main.gan, tou: g.tou, tiaohou: t ? t.yong : null, unsure: !!t?.unsure, count: analyzePillars(p).wuxingCount }
  })
  const lf = path.join(ROOT, 'apps/desk/DeskTests/Fixtures/pillar-lens.json')
  fs.writeFileSync(lf, JSON.stringify({ note: '三派镜头对拍夹具(站内 src/features/mingli/lenses.js),同上脚本生成', items: lens }, null, 1) + '\n')
  console.log(`→ ${path.relative(ROOT, lf)}(${lens.length} 盘)`)
}
