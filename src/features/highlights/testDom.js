// 单测用的极小 DOM(仓库没装 jsdom,也不为此加依赖):只实现 hlDom.js 用到的那几样——
// 元素 / 文本节点、closest / contains / querySelector(All)(简单选择器:标签、.类、[属性]、[属性="值"],逗号并列)、
// dataset、createTreeWalker(SHOW_TEXT)、createRange(setStart / setEnd / collapse / comparePoint / intersectsNode / toString)。
// 边界点比较按「文档序编号」:进元素记一个号、每个字一个号、出元素记一个号。不进产物(只有 *.test.js(x) 引它)。
// fromHtml:把 renderToStaticMarkup 的产物(标签配平、属性一律双引号)读成这套 DOM,单测据此核「页面上的字」。

class N {
  constructor(doc) { this.ownerDocument = doc; this.parentNode = null; this.childNodes = [] }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null }
  contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false }
}
class T extends N {
  constructor(doc, v) { super(doc); this.nodeType = 3; this.nodeValue = v }
}
function parseSel(sel) {
  return sel.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const parts = []
    const re = /([a-zA-Z][\w-]*)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g
    for (let r = re.exec(s); r; r = re.exec(s)) {
      const m = r
      if (m[1]) parts.push((e) => e.tag === m[1].toLowerCase())
      else if (m[2]) parts.push((e) => e.classes().includes(m[2]))
      else parts.push((e) => (m[4] === undefined ? m[3] in e.attrs : e.attrs[m[3]] === m[4]))
    }
    return (e) => parts.every((p) => p(e))
  })
}
class E extends N {
  constructor(doc, tag, attrs = {}) { super(doc); this.nodeType = 1; this.tag = tag; this.attrs = { ...attrs } }
  classes() { return String(this.attrs.class || '').split(/\s+/).filter(Boolean) }
  get dataset() {
    const o = {}
    for (const [k, v] of Object.entries(this.attrs)) if (k.startsWith('data-')) o[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v
    return o
  }
  matches(sel) { return parseSel(sel).some((f) => f(this)) }
  closest(sel) { for (let x = this; x && x.nodeType === 1; x = x.parentNode) if (x.matches(sel)) return x; return null }
  append(...kids) { for (const k of kids) { const n = typeof k === 'string' ? new T(this.ownerDocument, k) : k; n.parentNode = this; this.childNodes.push(n) } return this }
  *walk() { for (const c of this.childNodes) { yield c; if (c.nodeType === 1) yield* c.walk() } }
  querySelectorAll(sel) { const fs = parseSel(sel); return [...this.walk()].filter((n) => n.nodeType === 1 && fs.some((f) => f(n))) }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null }
}

export function makeDoc() {
  const doc = {}
  doc.body = new E(doc, 'body')
  const number = () => {
    const pos = new Map()
    let k = 0
    const visit = (n) => {
      if (n.nodeType === 3) { pos.set(n, [k, k + n.nodeValue.length]); k += n.nodeValue.length + 1; return }
      const s = k++
      for (const c of n.childNodes) visit(c)
      pos.set(n, [s, k++])
    }
    visit(doc.body)
    return pos
  }
  const at = (pos, node, off) => {
    const [s, e] = pos.get(node)
    if (node.nodeType === 3) return s + off
    return off < node.childNodes.length ? pos.get(node.childNodes[off])[0] - 0.5 : e - 0.5
  }
  doc.createTreeWalker = (root) => {
    const list = [...root.walk()].filter((n) => n.nodeType === 3)
    let i = -1
    return { nextNode: () => (++i < list.length ? list[i] : null) }
  }
  doc.createRange = () => {
    const r = {
      startContainer: doc.body, startOffset: 0, endContainer: doc.body, endOffset: 0,
      setStart(n, o) { if (n.nodeType === 3 && o > n.nodeValue.length) throw new Error('IndexSizeError'); this.startContainer = n; this.startOffset = o },
      setEnd(n, o) { this.endContainer = n; this.endOffset = o },
      collapse(toStart) { if (toStart) { this.endContainer = this.startContainer; this.endOffset = this.startOffset } else { this.startContainer = this.endContainer; this.startOffset = this.endOffset } },
      get collapsed() { const p = number(); return at(p, this.startContainer, this.startOffset) === at(p, this.endContainer, this.endOffset) },
      get commonAncestorContainer() { let a = this.startContainer; while (a && !a.contains(this.endContainer)) a = a.parentNode; return a },
      comparePoint(n, o) {
        const p = number(), x = at(p, n, o)
        if (x < at(p, this.startContainer, this.startOffset)) return -1
        if (x > at(p, this.endContainer, this.endOffset)) return 1
        return 0
      },
      intersectsNode(n) {
        const p = number(), [s, e] = p.get(n)
        return s - 0.5 < at(p, this.endContainer, this.endOffset) && e + 0.5 > at(p, this.startContainer, this.startOffset)
      },
      toString() {
        const p = number(), a = at(p, this.startContainer, this.startOffset), b = at(p, this.endContainer, this.endOffset)
        let out = ''
        for (const n of doc.body.walk()) {
          if (n.nodeType !== 3) continue
          const [s] = p.get(n)
          for (let i = 0; i < n.nodeValue.length; i++) if (s + i >= a && s + i < b) out += n.nodeValue[i]
        }
        return out
      },
      getClientRects() { return [] },
    }
    return r
  }
  doc.el = (tag, attrs, ...kids) => new E(doc, tag, attrs).append(...kids)
  return doc
}

const VOID = new Set(['br', 'img', 'input', 'hr', 'meta', 'link', 'source', 'col', 'wbr'])
const unesc = (s) => s.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|(\w+));/g, (m, h, d, n) => {
  if (h) return String.fromCodePoint(parseInt(h, 16))
  if (d) return String.fromCodePoint(+d)
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n] ?? m
})
/** React 静态标记 → doc.body 下的节点;返回 doc。 */
export function fromHtml(html) {
  const doc = makeDoc()
  let cur = doc.body
  const re = /<!--[\s\S]*?-->|<\/([\w-]+)>|<([\w-]+)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g
  let last = 0
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (m.index !== last) throw new Error(`fromHtml:读不懂「${html.slice(last, last + 60)}」`)
    last = re.lastIndex
    if (m[1]) {
      if (cur.tag !== m[1].toLowerCase()) throw new Error(`fromHtml:</${m[1]}> 与 <${cur.tag}> 不配`)
      cur = cur.parentNode
    } else if (m[2]) {
      const attrs = {}
      for (const a of m[3].matchAll(/([^\s=>/]+)(?:="([^"]*)")?/g)) attrs[a[1]] = unesc(a[2] ?? '')
      const el = new E(doc, m[2].toLowerCase(), attrs)
      cur.append(el)
      if (!m[4] && !VOID.has(el.tag)) cur = el
    } else if (m[5]) cur.append(unesc(m[5]))
  }
  if (last !== html.length || cur !== doc.body) throw new Error('fromHtml:没读完')
  return doc
}
