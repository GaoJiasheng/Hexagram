// 我的书房能选的书:全站书目,易经作一部(六十四卦 + 系辞、说卦、序卦、杂卦)。
// 书单的键 = 'corpus:slug';易经用 'yijing:hexagrams'(书桌那边同一写法)。
import { ALL_BOOKS, chapterHref } from '../reader/booksIndex.js'
import { SITE_MAP, SITES } from '../../sites/registry.js'

export const YIJING_KEY = 'yijing:hexagrams'
const YIJING_SECTIONS = [['hexagrams', '六十四卦'], ['xici-shang', '系辞上'], ['xici-xia', '系辞下'], ['shuogua', '说卦'], ['xugua', '序卦'], ['zagua', '杂卦']]

export const siteLabel = (key) => (SITE_MAP[key]?.portalTitle || key).replace(/(研读|研习|典籍|杂纂)$/, '')
export const accentVar = (key) => { const a = SITE_MAP[key]?.accent; return !a || a === 'cinnabar' ? 'var(--cinnabar-pure)' : `var(--${a})` }

export const STUDY_BOOKS = ALL_BOOKS
  .filter((b) => b.status !== 'pending' && !SITE_MAP[b.siteKey]?.portalHidden)
  .map((b) => (b.corpus === 'yijing'
    ? { key: YIJING_KEY, corpus: 'yijing', title: '周易', unit: '章', href: '/yijing', sections: YIJING_SECTIONS.map(([slug, label]) => ({ corpus: 'yijing', slug, label })) }
    : { key: `${b.corpus}:${b.slug}`, corpus: b.corpus, title: b.title, unit: b.sectionUnit || '章', href: b.href, index: b, sections: [{ corpus: b.corpus, slug: b.slug }] }))

const BY_KEY = new Map(STUDY_BOOKS.map((b) => [b.key, b]))
const BY_SECTION = new Map(STUDY_BOOKS.flatMap((b) => b.sections.map((s) => [`${s.corpus}:${s.slug}`, b])))
export const studyBook = (key) => BY_KEY.get(key) || null
export const bookOfSection = (corpus, slug) => BY_SECTION.get(`${corpus}:${slug}`) || null

/** 按站分组(站的次序同门户) */
export const STUDY_GROUPS = SITES.map((s) => ({ key: s.key, label: siteLabel(s.key), books: STUDY_BOOKS.filter((b) => b.corpus === s.key) })).filter((g) => g.books.length)

/** 某一章的地址与叫法 */
export function placeOf(corpus, slug, ch) {
  const book = bookOfSection(corpus, slug)
  if (!book) return null
  if (corpus === 'yijing') {
    if (slug === 'hexagrams') return { book, href: `/hexagram/${ch}`, label: `第 ${ch} 卦` }
    return { book, href: `/classics/${slug}/${ch}`, label: `${YIJING_SECTIONS.find(([k]) => k === slug)[1]}第 ${ch} 章` }
  }
  return { book, href: chapterHref(book.index, ch), label: `第 ${ch} ${book.unit}` }
}
