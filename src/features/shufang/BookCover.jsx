import { accentVar } from './books.js'

// 一册线装书的封面:书衣用本组的颜色,左上题签,右边订线,右下角是这本书的题图(遮罩染成纸色)。
// 丝带书签的长短 = 读到几成;读完的盖一枚「毕」。
export default function BookCover({ book, f = 0, finished = false, small = false }) {
  const art = book.index?.art ? `url("/book-art/${book.corpus}/${book.index.art}")` : null
  return (
    <span className={`cover ${small ? 'cover--small' : ''}`} style={{ '--accent': accentVar(book.corpus) }} aria-hidden="true">
      {art ? <i className="cover__art" style={{ WebkitMaskImage: art, maskImage: art }} />
        : <i className="cover__gua">{[1, 0, 1, 0, 1, 0].map((y, i) => <b key={i} className={y ? '' : 'is-yin'} />)}</i>}
      <i className="cover__thread" />
      <span className={`cover__slip ${book.title.length > 5 ? 'cover__slip--long' : ''}`}>{book.title}</span>
      {f > 0 && !finished && <i className="cover__ribbon" style={{ '--f': Math.max(f, 0.06) }} />}
      {finished && <i className="cover__seal">毕</i>}
    </span>
  )
}
