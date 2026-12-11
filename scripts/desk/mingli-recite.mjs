// 观象 · 书桌 —— 观数组的背诵只收韵语(docs/desk-mingli-interactive-design.md §4 第 4 条,第 3 批)。
//   审计(desk-mingli-audit §2.5、§3 问题 8):各书的「歌诀」组是 isGejue(句式整齐)机取的,真诠、穷通取出来的是散文句,还把断语句拿去背。
//   规则(机筛):
//     · 韵文判定 isRhymedVerse:四句以上、每句 4–7 字、句长至多两种,且偶数句的句末字有两处同韵部(平水韵或词林正韵任一相合)——
//       押不上韵的整齐散文句(「财格佩印，运喜官乡，身弱逢之，最喜印旺」)不收;
//     · 断语词表 VERDICT_RE:吉凶贵贱富贫寿夭祸福、科甲功名、僧道孤贫……我方挑来背的句子里不许有;
//       真韵语书(VERSE_BOOKS:渊海子平、滴天髓阐微、珞琭子、玉照定真经)的韵语照录不筛断语(歌诀本身就是原典,照录不评);
//       玉照定真经四六言短句押韵难机判,取经文层(偶数段、≤ 30 字,同 machine-extras 的 yuzhaoLayers)整层可背;
//     · 滴天髓「原文歌诀」一组(原文层,京图撰的歌诀本文)整组保留。
//   用处:build-study 对属观数组包的书重取「歌诀」组(全书逐段机筛、按章摊开取至多 60 条,不足 8 条就不出这一组、连同点名它的「接下句」自测);
//         machine-extras 的 extrasH 用同一把尺子(以后重出读法包也一样);check-desk-study 对观数组的书逐条复核。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { rhymePart } from '../../src/features/reader/prosody.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const HAN = /\p{Script=Han}/u
export const VERSE_BOOKS = new Set(['yuanhai', 'ditiansui', 'luoluzi', 'yuzhao'])
/** 整组保留的组(原文层本身就是歌诀)。 */
export const KEEP_GROUPS = new Set(['原文歌诀'])
export const RECITE_MAX = 60
export const RECITE_MIN = 8
/** 断语用字与断语套话(粗筛;原典里照录,我方挑去背的不收)。 */
export const VERDICT_RE = /[吉凶贵贱富贫寿夭祸福殃]|科甲|功名|僧道|孤贫|破家|衣衿|荣华|恩荣|发达|不久|非贫即|白丁|下流|残疾|废人/

let books = null
const rhymeBooks = () => (books ??= Object.fromEntries(['pingshui', 'cilin'].map((s) => [s, JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/rhyme/${s}.json`), 'utf8'))])))

/** 一字的韵部键(平水韵;多音字几部都收)。wide:另收词林正韵的部(赋体押韵宽,珞琭子用)。 */
function rhymeKeys(c, wide = false) {
  const b = rhymeBooks()
  const out = new Set((rhymePart(c, 'pingshui', b.pingshui)?.parts || []).map((p) => p.key))
  if (wide) for (const p of rhymePart(c, 'cilin', b.cilin)?.parts || []) out.add(p.key)
  return out
}
/** 赋体:押韵宽、换韵勤(珞琭子三命消息赋),偶数句句末只要有两处同韵(平水韵或词林正韵)就算。 */
export const WIDE_BOOKS = new Set(['luoluzi'])

/** 句子(按 ，。；！？ 切)→ 每句的汉字。 */
const clausesOf = (t) => t.split(/[，。；！？、：]/).map((x) => [...x].filter((c) => HAN.test(c))).filter((x) => x.length)

/** 是不是押韵的韵语:四句以上、每句 4–7 字、句长至多两种,偶数句句末字过半同属平水韵一部(至少两处)。 */
export function isRhymedVerse(o, wide = false) {
  const t = String(o || '').trim()
  if (!t || /[曰云「」“”]/.test(t) || [...t].length > 96) return false
  const cl = clausesOf(t)
  if (cl.length < 4 || cl.length > 12) return false
  if (!cl.every((x) => x.length >= 4 && x.length <= 7) || new Set(cl.map((x) => x.length)).size > 2) return false
  const ends = cl.filter((_, i) => i % 2 === 1).map((x) => rhymeKeys(x.at(-1), wide))
  if (wide) { for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) if ([...ends[i]].some((k) => ends[j].has(k))) return true; return false }
  const count = new Map()
  for (const e of ends) for (const k of e) count.set(k, (count.get(k) || 0) + 1)
  const best = Math.max(0, ...count.values())
  return best >= 2 && best * 2 > ends.length
}

/** 玉照定真经的经文层(偶数段、≤ 30 字;同 machine-extras 的 yuzhaoLayers):四六言相间的经文本身就是韵语,整层可背。 */
const yuzhaoJing = (seg, o) => seg % 2 === 0 && typeof o === 'string' && [...o].length <= 30 && clausesOf(o).length >= 2

/** 这一段能不能进观数组某本书的背诵(seg:段下标,玉照分经注两层要用)。 */
export function reciteOk(book, o, seg) {
  if (book === 'yuzhao') return yuzhaoJing(seg, o)
  return isRhymedVerse(o, WIDE_BOOKS.has(book)) && (VERSE_BOOKS.has(book) || !VERDICT_RE.test(String(o)))
}

/** 按章摊开取至多 max 条(各章轮流取,保持书序)。 */
export function spread(items, max) {
  if (items.length <= max) return items
  const byCh = new Map()
  for (const it of items) { if (!byCh.has(it.ch)) byCh.set(it.ch, []); byCh.get(it.ch).push(it) }
  const pick = new Set()
  for (let r = 0; pick.size < max; r++) {
    let any = false
    for (const arr of byCh.values()) if (r < arr.length && pick.size < max) { pick.add(arr[r]); any = true }
    if (!any) break
  }
  return items.filter((x) => pick.has(x))
}

/** 一本书全书逐段机筛出的「歌诀」组;不足 RECITE_MIN 条返回 null。 */
export function deriveGejue(id, pack) {
  const cand = []
  for (const c of pack.chapters || []) (c.segs || []).forEach((s, i) => { if (reciteOk(id, s.o, i)) cand.push({ ch: c.no, seg: i }) })
  if (cand.length < RECITE_MIN) return { group: null, n: cand.length }
  return { group: { title: '歌诀', note: `押韵的韵语，全书 ${cand.length} 条里摊开取`, items: spread(cand, RECITE_MAX) }, n: cand.length }
}

/**
 * 读法包的 recite / quiz 按观数组的尺子重排:原文歌诀整组保留;「歌诀」组重取;别的组逐条筛,筛空就去掉;
 * 点名了被去掉的组的「接下句」自测一并去掉。返回 { recite, quiz, notes }。
 */
export function applyMingliRecite(id, out, pack) {
  const notes = []
  const recite = []
  for (const g of out.recite || []) {
    if (KEEP_GROUPS.has(g.title)) { recite.push(g); continue }
    if (g.title === '歌诀') {
      const { group, n } = deriveGejue(id, pack)
      const before = (g.items || []).length
      if (group) { recite.push(group); notes.push(`歌诀 ${before} → ${group.items.length} 条(全书押韵的 ${n} 条)`) }
      else notes.push(`歌诀 ${before} → 0(全书押韵的只有 ${n} 条,不出这一组)`)
      continue
    }
    const items = (g.items || []).filter((it) => reciteOk(id, pack.chapters.find((c) => c.no === it.ch)?.segs?.[it.seg]?.o, it.seg))
    if (items.length) recite.push({ ...g, items })
    notes.push(`${g.title} ${(g.items || []).length} → ${items.length} 条`)
  }
  const titles = new Set(recite.map((g) => g.title))
  const quiz = (out.quiz || []).filter((q) => q.kind !== 'next-line' || (q.recite == null ? recite.length > 0 : titles.has(q.recite)))
  return { recite, quiz, notes }
}

/** 闸:观数组的书,背诵里每一条都过得了 reciteOk(原文歌诀整组除外)。 */
export function checkMingliRecite(id, recite, pack) {
  const errs = []
  for (const [i, g] of (recite || []).entries()) {
    if (KEEP_GROUPS.has(g.title)) continue
    for (const [j, it] of (g.items || []).entries()) {
      const o = pack.chapters.find((c) => c.no === it.ch)?.segs?.[it.seg]?.o
      const t = it.k && o?.includes(it.k) ? it.k : o
      if (id === 'yuzhao') { if (!yuzhaoJing(it.seg, t)) errs.push(`recite[${i}]「${g.title}」.items[${j}]:第 ${it.ch} 章第 ${it.seg} 段不是经文层(玉照背诵只收经文)`); continue }
      if (!isRhymedVerse(t, WIDE_BOOKS.has(id))) errs.push(`recite[${i}]「${g.title}」.items[${j}]:第 ${it.ch} 章第 ${it.seg} 段不是押韵的韵语(观数组背诵只收韵语)`)
      else if (!VERSE_BOOKS.has(id) && VERDICT_RE.test(t)) errs.push(`recite[${i}]「${g.title}」.items[${j}]:第 ${it.ch} 章第 ${it.seg} 段含断语用字(观数组背诵不收断语句)`)
    }
  }
  return errs
}
