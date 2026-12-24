// 观象 · 书桌 —— 观数组「进阶书各自的形」(docs/desk-mingli-interactive-design.md §5,第 4 批;格式 docs/desk-reading-spec.md §6.11)。
//   xing:读法包新根键(机算 / 少量策展,真源里不许写)。一本书至多一份,kind 分三种:
//     peishu  五行大义 · 五行配属总图(当目录):
//       { kind, title, note, cols: ['木','火','土','金','水'], rows: [{ key, title, ch }], cells: { '<行键>|<五行>': { v, at: { ch, seg, k }, alt? } } }
//         v 原书里那一格的字(「东方」「角」「肝」);k 原文子串,须含 v 的每个汉字与这一列的五行字;
//         alt 原书并陈的另一说 { v, k, who }(五常:郑玄以土为智、水为信),同样回查。行的 ch 是讲这一类的那一章(点行名进章)。
//     jiazi   李虚中命书 · 卷上六十甲子逐条(甲子轮当目录):{ kind, ch, items: { '<干支>': { seg, k } } },k = 那一条的头一句(以干支起)。
//     gejue   渊海子平 · 地支藏遁歌(歌诀卡,与网站 YuanhaiGejuePage 同一口径):
//       { kind, at: { ch, seg }, lines: [{ zhi, gans, k }] },十二句;gans = 句里出现的天干(照句序),闸与引擎藏干表逐支互校(集合相等)。
//   子平真诠的取格四步(MingliGeju)、穷通的调候矩阵(组包 tiaohou)、三命的日时表(outline matrix)都用现成数据,不进 xing。
// build-base 写 scripts/.cache/desk-base/<书>.xing.json,build-study 并进读法包;闸 checkXing 在 build-base 与 check-desk-study 两处。
import { GAN, ZHI, JIAZI, WUXING, cangGan } from '../../src/features/shared/ganzhi/index.js'

const HAN = /\p{Script=Han}/u
const segText = (pack, ch, seg) => {
  const s = (pack?.chapters || []).find((c) => c.no === ch)?.segs?.[seg]
  return typeof s?.o === 'string' ? s.o : null
}

// ───────────────────────── 五行大义 · 配属(策展,每格挂原文) ─────────────────────────
// 行 = 原书讲配属的那几段;列 = 木火土金水。字照原书(「火音徵」的「徵」底本作「徴」,2026-12-24 随全站归正)。
const PEISHU_ROWS = [
  { key: 'fang', title: '方位', ch: 16, cells: { 木: ['东方', '木也。位在东方'], 火: ['南方', '火也。位在南方'], 土: ['中央', '土也。位在中央'], 金: ['西方', '金也。位在西方'], 水: ['北方', '水也。位在北方'] } },
  { key: 'shi', title: '四时', ch: 15, cells: { 木: ['春', '春则木王'], 火: ['夏', '夏则火王'], 土: ['六月', '六月则土王'], 金: ['秋', '秋则金王'], 水: ['冬', '冬则水王'] } },
  { key: 'ganzhi', title: '干支', ch: 16, cells: { 木: ['甲乙寅卯', '甲乙寅卯。木也'], 火: ['丙丁巳午', '丙丁巳午。火也'], 土: ['戊己辰戌丑未', '戊己辰戌丑未。土也'], 金: ['庚辛申酉', '庚辛申酉。金也'], 水: ['壬癸亥子', '壬癸亥子。水也'] } },
  { key: 'shu', title: '生成数', ch: 8, cells: { 木: ['三八', '木。在天为三。在地为八'], 火: ['七二', '火。在天为七。在地为二'], 土: ['五十', '土。在天为五。在地为十'], 金: ['九四', '金。在天为九。在地为四'], 水: ['一六', '水。在天为一。在地为六'] } },
  { key: 'se', title: '五色', ch: 29, cells: { 木: ['苍', '东方木为苍色'], 火: ['赤', '南方火为赤色'], 土: ['黄', '中央土黄色'], 金: ['白', '西方金色白'], 水: ['黑', '北方水色黑'] } },
  { key: 'yin', title: '五音', ch: 30, cells: { 木: ['角', '木音角'], 火: ['徵', '火音徵'], 土: ['宫', '土音宫'], 金: ['商', '金音商'], 水: ['羽', '水音羽'] } },
  { key: 'wei', title: '五味', ch: 31, cells: { 木: ['酸', '木所以酸者'], 火: ['苦', '火所以苦者'], 土: ['甘', '土味所以甘者'], 金: ['辛', '西方金之气象此。味辛'], 水: ['醎', '其味醎。其臭朽。朽者。水之气也'] } },
  { key: 'zang', title: '五藏', ch: 32, cells: { 木: ['肝', '肝以配木'], 火: ['心', '心以配火'], 土: ['脾', '脾以配土'], 金: ['肺', '肺以配金'], 水: ['肾', '肾以配水'] } },
  { key: 'chang', title: '五常', ch: 33, cells: { 木: ['仁', '木神则仁'], 火: ['礼', '火神则礼'], 土: ['信', '皆以土为信', { v: '智', k: '土神则智', who: '郑玄注《中庸》、诗纬' }], 金: ['义', '金神则义'], 水: ['智', '水为智', { v: '信', k: '水神则信', who: '郑玄注《中庸》、诗纬' }] } },
  { key: 'shi5', title: '五事', ch: 34, cells: { 木: ['貌', '貌。以配木'], 火: ['视', '视。以配火'], 土: ['思', '思。以配土'], 金: ['言', '言。以配金'], 水: ['听', '听。以配水'] } },
  { key: 'xing', title: '五星', ch: 36, cells: { 木: ['岁星', '岁星。木之精'], 火: ['荧惑', '荧惑。火之精'], 土: ['镇星', '镇星。土之精'], 金: ['太白', '太白。金之精'], 水: ['辰星', '辰星。水之精'] } },
  { key: 'di', title: '五帝', ch: 41, cells: { 木: ['青帝', '东方青帝。灵威仰。木帝也'], 火: ['赤帝', '南方赤帝。赤熛怒。火帝也'], 土: ['黄帝', '中央黄帝。含枢纽。土帝也'], 金: ['白帝', '西方白帝。白招拒。金帝也'], 水: ['黑帝', '北方黑帝。叶光纪。水帝也'] } },
]

/** 在这一章里找 k 所在的段(五行大义多是一章一段;论合等长章逐段找)。 */
function locate(pack, ch, k) {
  const c = (pack?.chapters || []).find((x) => x.no === ch)
  const seg = (c?.segs || []).findIndex((s) => typeof s.o === 'string' && s.o.includes(k))
  return seg < 0 ? null : { ch, seg, k }
}

export function derivePeishu(pack, notes = []) {
  const rows = [], cells = {}
  for (const r of PEISHU_ROWS) {
    rows.push({ key: r.key, title: r.title, ch: r.ch })
    for (const [wx, [v, k, alt]] of Object.entries(r.cells)) {
      const at = locate(pack, r.ch, k)
      if (!at) { notes.push(`配属「${r.title}·${wx}」:「${k}」在第 ${r.ch} 章里找不到,不收`); continue }
      const cell = { v, at }
      if (alt) {
        const aat = locate(pack, r.ch, alt.k)
        if (aat) cell.alt = { v: alt.v, at: aat, who: alt.who }
        else notes.push(`配属「${r.title}·${wx}」的另一说「${alt.k}」找不到,不收`)
      }
      cells[`${r.key}|${wx}`] = cell
    }
  }
  return { kind: 'peishu', title: '五行配属', note: '原书讲配属的几段排成一张表；每格是原书的字，点格看原文', cols: [...WUXING], rows, cells }
}

// ───────────────────────── 李虚中命书 · 卷上六十甲子 ─────────────────────────
/** 卷上(第 1 章)逐条:以干支起头的段,头一句作 k。六十条须齐、次序须是六十甲子之序。 */
export function deriveJiaziIndex(pack, ch = 1) {
  const c = (pack?.chapters || []).find((x) => x.no === ch)
  const items = {}
  ;(c?.segs || []).forEach((s, i) => {
    const o = String(s.o || '')
    const gz = o.slice(0, 2)
    if (!JIAZI.includes(gz) || items[gz]) return
    const head = o.split(/[，。；]/)[0]
    if (head.length < 3 || head.length > 12) return
    items[gz] = { seg: i, k: head }
  })
  return { kind: 'jiazi', ch, items }
}

// ───────────────────────── 渊海子平 · 地支藏遁歌 ─────────────────────────
/** 歌诀原文 → 十二句(照句序):句中第一个地支字、句中出现的天干(去重照序)、这一句原文。与站内 gejue.js parseCangdunGe 同一口径。 */
export function parseCangdun(text) {
  return String(text || '').split(/[，；。]/).map((x) => x.trim()).filter(Boolean).map((line) => {
    let zhi = null
    const gans = []
    for (const ch of line) {
      if (!zhi && ZHI.includes(ch)) zhi = ch
      if (GAN.includes(ch) && !gans.includes(ch)) gans.push(ch)
    }
    return { zhi, gans, k: line }
  })
}
export function deriveGejueCard(pack, ch = 3, seg = 0) {
  const o = segText(pack, ch, seg)
  return o == null ? null : { kind: 'gejue', at: { ch, seg }, lines: parseCangdun(o) }
}

/** 一本书的 xing(没有就 null)。 */
export function deriveXing(id, pack, notes = []) {
  if (id === 'wuxingdayi') return derivePeishu(pack, notes)
  if (id === 'lixuzhong') return deriveJiaziIndex(pack)
  if (id === 'yuanhai') return deriveGejueCard(pack)
  return null
}

// ───────────────────────── 闸 ─────────────────────────
const hanOf = (s) => [...String(s || '')].filter((c) => HAN.test(c))
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x))

export function checkXing(x, pack, id) {
  const errs = []
  if (x == null) return errs
  if (typeof x !== 'object' || Array.isArray(x)) return ['xing 须是对象']
  const where = (ch, seg) => `第 ${ch} 章第 ${seg} 段`
  const at = (w, a, needK = true) => {
    if (!a || !Number.isInteger(a.ch) || !Number.isInteger(a.seg)) { errs.push(`${w}:落点 at 须有 ch、seg`); return null }
    const o = segText(pack, a.ch, a.seg)
    if (o == null) { errs.push(`${w}:${where(a.ch, a.seg)}不在`); return null }
    if (needK && (!a.k || !o.includes(a.k))) errs.push(`${w}:「${a.k}」不是${where(a.ch, a.seg)}原文的子串`)
    return o
  }
  if (x.kind === 'peishu') {
    if (id && id !== 'wuxingdayi') errs.push(`peishu 只给《五行大义》用`)
    if (!Array.isArray(x.cols) || !sameSet(x.cols, WUXING) || x.cols.join('') !== WUXING.join('')) errs.push('peishu.cols 须是木火土金水')
    const rows = new Map()
    for (const [i, r] of (x.rows || []).entries()) {
      if (!r?.key || !r?.title || rows.has(r.key)) { errs.push(`peishu.rows[${i}]:须有 key、title,且 key 不重`); continue }
      if (!(pack?.chapters || []).some((c) => c.no === r.ch)) errs.push(`peishu.rows[${i}]「${r.title}」:没有第 ${r.ch} 章`)
      rows.set(r.key, r)
    }
    if (rows.size < 5) errs.push(`peishu 只有 ${rows.size} 行`)
    for (const [ck, c] of Object.entries(x.cells || {})) {
      const [rk, wx, extra] = ck.split('|')
      const w = `peishu.cells「${ck}」`
      if (extra != null || !rows.has(rk) || !WUXING.includes(wx)) { errs.push(`${w}:格键须是「行键|五行」`); continue }
      const check = (cw, v, a) => {
        if (typeof v !== 'string' || !v) { errs.push(`${cw}:缺 v`); return }
        at(cw, a)
        if (a?.ch !== rows.get(rk).ch) errs.push(`${cw}:落点不在这一行的第 ${rows.get(rk).ch} 章`)
        const k = String(a?.k || '')
        if (!hanOf(v).every((h) => k.includes(h))) errs.push(`${cw}:k「${k}」里没有「${v}」的字`)
        if (!k.includes(wx)) errs.push(`${cw}:k「${k}」里没有「${wx}」字(配属须是原书明说的)`)
      }
      check(w, c.v, c.at)
      if (c.alt != null) {
        check(`${w}.alt`, c.alt.v, c.alt.at)
        if (typeof c.alt.who !== 'string' || !c.alt.who) errs.push(`${w}.alt:缺 who(谁的说法)`)
      }
    }
    for (const rk of rows.keys()) for (const wx of WUXING) if (!x.cells?.[`${rk}|${wx}`]) errs.push(`peishu:「${rows.get(rk).title}·${wx}」缺格`)
  } else if (x.kind === 'jiazi') {
    if (id && id !== 'lixuzhong') errs.push(`jiazi 目录只给《李虚中命书》用`)
    const items = Object.entries(x.items || {})
    if (items.length !== 60) errs.push(`jiazi:${items.length} 条,应为 60`)
    let prev = -1
    for (const [gz, it] of items) {
      const w = `jiazi.items「${gz}」`
      if (!JIAZI.includes(gz)) { errs.push(`${w}:不是六十甲子`); continue }
      const o = at(w, { ch: x.ch, seg: it.seg, k: it.k })
      if (o != null && (!o.startsWith(it.k) || !it.k.startsWith(gz))) errs.push(`${w}:k 须是这一段的开头、且以「${gz}」起`)
      if (it.seg <= prev) errs.push(`${w}:段次须照六十甲子之序递增`)
      prev = it.seg
    }
    if (items.map(([g]) => g).join('') !== JIAZI.join('')) errs.push('jiazi:条目次序须是六十甲子之序')
  } else if (x.kind === 'gejue') {
    if (id && id !== 'yuanhai') errs.push(`gejue 只给《渊海子平》用`)
    const o = at('gejue.at', x.at, false)
    const lines = x.lines || []
    if (lines.length !== 12) errs.push(`gejue:${lines.length} 句,应为 12`)
    if (new Set(lines.map((l) => l.zhi)).size !== 12 || !lines.every((l) => ZHI.includes(l.zhi))) errs.push('gejue:十二句须各讲一支、十二支齐')
    for (const [i, l] of lines.entries()) {
      const w = `gejue.lines[${i}](${l.zhi})`
      if (o != null && !o.includes(l.k)) errs.push(`${w}:「${l.k}」不是歌诀原文的子串`)
      if (!Array.isArray(l.gans) || !l.gans.every((g) => GAN.includes(g) && l.k.includes(g))) errs.push(`${w}:gans 须是句里出现的天干`)
      // 互校:歌诀的天干与引擎藏干表(《渊海子平》藏干歌所本)集合相等
      else if (!sameSet(l.gans, cangGan(l.zhi) || [])) errs.push(`${w}:句里的「${l.gans.join('')}」与藏干表「${(cangGan(l.zhi) || []).join('')}」对不上`)
    }
  } else errs.push(`xing.kind「${x.kind}」不认识(只认 peishu / jiazi / gejue)`)
  return errs
}
