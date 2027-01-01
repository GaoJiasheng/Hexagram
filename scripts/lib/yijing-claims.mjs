// 易经文字里「算得出来」的说法逐条回查:爻题阴阳、卦序、上下卦、错综互、之卦、八宫世次、四象生八卦。
// 2027-01-01 读者来信指出学堂「太极生八卦」排反后加:凡能由卦画推出的话,不靠人眼。
// 只抓把握大的句式,宁漏勿滥;返回 [{ where, rule, text, want }]。
import { getBianGua, getHuGua, getCuoGua, getZongGua } from '../../src/features/yijing/engine/transforms.js'
import { getPalace } from '../../src/features/yijing/engine/bagong.js'

const T = { 乾: '111', 兑: '110', 离: '101', 震: '100', 巽: '011', 坎: '010', 艮: '001', 坤: '000' }
const NATURE = { 天: '111', 泽: '110', 火: '101', 雷: '100', 风: '011', 水: '010', 山: '001', 地: '000' }
const TRI = { ...T, ...NATURE }
const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
export const cnNum = (n) => (n < 10 ? CN[n] : n < 20 ? '十' + CN[n - 10] : CN[Math.floor(n / 10)] + '十' + CN[n % 10])
const SIXIANG = { 老阳: '11', 太阳: '11', 少阴: '10', 少阳: '01', 老阴: '00', 太阴: '00' }

export function makeChecker(hexagrams) {
  const byName = new Map(hexagrams.map((h) => [h.name, h]))
  for (const [a, b] of [['遁', '遯'], ['遯', '遁'], ['无妄', '無妄']]) if (byName.has(b) && !byName.has(a)) byName.set(a, byName.get(b))
  const byBin = new Map(hexagrams.map((h) => [h.binary, h]))
  const byNum = new Map(hexagrams.flatMap((h) => [[String(h.id), h], [cnNum(h.id), h]]))
  const N = [...byName.keys()].sort((a, b) => b.length - a.length).join('|')
  const Q = '[「《『“]?', P = '[」》』”]?'
  const same = (a, h) => a && h && a.binary === h.binary
  const posOf = { 初: 1, 二: 2, 三: 3, 四: 4, 五: 5, 上: 6 }

  // home:这段文字所属的卦(白话 / 注疏按卦分章时给),用于「本卦的错卦是 X」一类省略主语的话
  const checked = { n: 0 }
  const run = function (text, where, home) {
    const out = []
    const bad = (rule, m, want) => out.push({ where, rule, text: text.slice(Math.max(0, m.index - 12), m.index + m[0].length + 14).replace(/\s+/g, ' '), want })
    const each = (src, fn) => { for (const m of text.matchAll(new RegExp(src, 'g'))) fn(m) }

    // ① 卦名紧跟爻题:屯六二、谦卦九三、《大壮》六五
    each(`(${N})${P}卦?(?:的|之|[··])?${Q}(初九|初六|上九|上六|[九六][二三四五])`, (m) => {
      const h = byName.get(m[1]); const pos = posOf[m[2][0]] ?? posOf[m[2][1]]; const yang = m[2].includes('九')
      // 「离九二隔得远」「比九四的好咬」:离、比是动词,光秃秃跟在句子里的不算卦名
      if ((m[1] === '离' || m[1] === '比') && !/[卦》」]/.test(m[0])) return
      if (/[一-龥]/.test(text[m.index - 1] || '') && m[1].length === 1 && !/[卦》」]/.test(m[0])) return
      checked.n++
      if ((h.binary[pos - 1] === '1') !== yang) bad('爻题阴阳', m, `${m[1]}第 ${pos} 爻是${yang ? '阴' : '阳'}爻`)
    })
    // ② 卦序
    each(`(${N})${P}(?:卦)?[((,, ]{0,2}第\\s?([0-9]{1,2}|[一二三四五六七八九十]{1,3})\\s?卦`, (m) => { const h = byNum.get(m[2]); if (h && !same(byName.get(m[1]), h)) bad('卦序', m, `第 ${m[2]} 卦是${h.name}`) })
    each(`第\\s?([0-9]{1,2}|[一二三四五六七八九十]{1,3})\\s?卦(?:是|为|就是|——|·|:|:)?\\s?${Q}(${N})${P}(?=[卦(,。,」》((]|$)`, (m) => { const h = byNum.get(m[1]); if (h && !same(byName.get(m[2]), h)) bad('卦序', m, `第 ${m[1]} 卦是${h.name}`) })
    // ③ 错综互:「X 的综卦是 Y」;省略主语时按本章的卦
    const DER = { 错: getCuoGua, 综: getZongGua, 互: getHuGua, 旁通: getCuoGua, 覆: getZongGua }
    each(`(?:(${N})${P}卦?(?:的|之)?)?(错|综|互|旁通|覆)卦(?:就|便|正|恰|也|又)?(?:是|为|即|得|成)(?:卦)?(?:水|火|山|泽|天|地|风|雷){0,2}${Q}(${N})(?![一-龥])`, (m) => {
      const h = m[1] ? byName.get(m[1]) : home; const y = byName.get(m[3]); if (!h || (T[m[3]] && m[2] === '互')) return
      if (/(错|综|互)$/.test(text.slice(0, m.index)) || text.includes('综卦为' + m[1] + '错卦')) return
      checked.n++
      const w = byBin.get(DER[m[2]](h.binary)); if (!same(w, y)) bad(m[2] + '卦', m, `${h.name}的${m[2]}卦是${w.name}`)
    })
    // ④ 上下卦:「坎上震下(屯)」「下震上坎」;后面 12 字内报出卦名的才核
    const TR = Object.keys(TRI).join('')
    const pair = (m, up, lo, name) => { checked.n++; if (/[卦是为]$/.test(text.slice(0, m.index)) && !m[0].startsWith(name)) return; if (text.slice(m.index, m.index + m[0].length + 4).includes('互见')) return; if (text.slice(Math.max(0, m.index - 14), m.index).includes('互') || (text.slice(0, m.index + m[0].length).includes('互') && /[((]/.test(text[m.index - 1] || ''))) return;  const w = byBin.get(TRI[lo] + TRI[up]); if (!same(w, byName.get(name))) bad('上下卦', m, `上${up}下${lo}是${w.name}`) }
    each(`([${TR}])上([${TR}])下[,,、::((为是——成即 ]{0,3}${Q}(${N})(?=[卦」》』))。,,;;]|$)`, (m) => pair(m, m[1], m[2], m[3]))
    each(`上([${TR}])下([${TR}])[,,、::((为是——成即 ]{0,3}${Q}(${N})(?=[卦」》』))。,,;;]|$)`, (m) => pair(m, m[1], m[2], m[3]))
    each(`下([${TR}])上([${TR}])[,,、::((为是——成即 ]{0,3}${Q}(${N})(?=[卦」》』))。,,;;]|$)`, (m) => pair(m, m[2], m[1], m[3]))
    each(`(${N})${P}卦?[,,、::((是为——]{1,3}(?:即)?([${TR}])上([${TR}])下(?![${TR}])`, (m) => pair(m, m[2], m[3], m[1]))
    each(`(${N})${P}卦?[,,、::((是为——]{1,3}(?:即)?上([${TR}])下([${TR}])(?![${TR}])`, (m) => pair(m, m[2], m[3], m[1]))
    each(`(${N})${P}卦?[,,、::((是为——]{1,3}(?:即)?下([${TR}])上([${TR}])(?![${TR}])`, (m) => pair(m, m[3], m[2], m[1]))
    // 自然物连称:水雷屯、山水蒙
    each(`([天泽火雷风水山地])([天泽火雷风水山地])(${N})(?![一-龥])`, (m) => {
      if (T[m[3]] || m[1] + m[2] === '天地') return   // 「天地睽」「天地解」是彖传原话,不是说上天下地
      if (/[一-龥]/.test(text[m.index - 1] || '') && !/[是为叫即名]/.test(text[m.index - 1])) return
      pair(m, m[1], m[2], m[3]) })
    // ⑤ 之卦:「屯之比」后面点明哪一爻动
    each(`(${N})之(${N})[^。;]{0,12}?(初|二|三|四|五|上)爻(?:动|变|一变|一动)`, (m) => {
      if (/[、三两二四五六]/.test(text[m.index + m[0].length - 4] || '') || /[一-龥]/.test(text[m.index - 1] || '') || /卦图/.test(m[0])) return
      checked.n++
      const h = byName.get(m[1]); const w = byBin.get(getBianGua(h.binary, [posOf[m[3]]])); if (!same(w, byName.get(m[2]))) bad('之卦', m, `${m[1]}第 ${posOf[m[3]]} 爻变成${w.name}`)
    })
    // ⑥ 八宫:「震宫二世」
    each(`(${N})${P}卦?(?:属|在|为|是|归)?([乾兑离震巽坎艮坤])宫(?:的)?(一世|二世|三世|四世|五世|游魂|归魂|本宫)`, (m) => {
      const p = getPalace(byName.get(m[1]).binary); if (p.palaceName !== m[2] + '宫' || p.generation !== m[3]) bad('八宫', m, `${m[1]}是${p.palaceName}${p.generation}`)
    })
    // ⑦ 四象生八卦
    each(`(老阳|太阳|少阴|少阳|老阴|太阴)(?:生|分出|再分为?|之上)(?:出|得)?([乾兑离震巽坎艮坤])[、和与]?([乾兑离震巽坎艮坤])`, (m) => {
      for (const t of [m[2], m[3]]) if (T[t].slice(0, 2) !== SIXIANG[m[1]]) bad('四象生八卦', m, `${t}的初二两画不是${m[1]}`)
    })
    return out
  }
  run.checked = checked
  return run
}
