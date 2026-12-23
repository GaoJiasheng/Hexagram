import ScriptureShelf from '../../reader/ScriptureShelf.jsx'
import texts from '../../../data/meng/texts.json'

// 蒙学书架——九部童蒙读物,按用处分「识字 / 伦常 / 声律 / 故实」四区(分区数据在 src/data/reading-home.json 的 meng)。
// 红线:守教育史与文献视角,不作国学鸡汤、不劝人照做;旧观念如实注出其时代,不美化。
// registry 标 portalHidden:译注齐之前不从门户露出。
export default function MengHomePage() {
  return (
    <ScriptureShelf
      corpus="meng"
      texts={texts}
      title="蒙学研读"
      subtitle="旧时塾中的识字课本、塾规俗谚、对韵与典故读本，九部并收，按用处分区。"
      disclaimer="本站取教育史与文献的视角：讲这些书怎么编成、教什么、怎么教，不作励志文章，也不劝人照做。书里的三纲之说、对女子的要求、棍棒管教，都是那个时代的观念，照录照注，不作美化。"
      basePath="/meng"
      brand="观蒙"
    />
  )
}
