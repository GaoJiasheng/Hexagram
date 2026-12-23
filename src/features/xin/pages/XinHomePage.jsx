import ScriptureShelf from '../../reader/ScriptureShelf.jsx'
import texts from '../../../data/xin/texts.json'
import LineageEntry from '../../ru/LineageEntry.jsx'

// 心学(阳明)书架——从儒学拆出的独立组,研习其义理与思想史(知行合一、致良知)。
export default function XinHomePage() {
  return (
    <ScriptureShelf
      corpus="xin"
      texts={texts}
      title="阳明心学"
      subtitle={<>《传习录》《大学问》：心即理、知行合一、致良知；另收《象山语录》，看早三百年的陆九渊怎么讲本心。<LineageEntry /></>}
      basePath="/xin"
      brand="观心"
    />
  )
}
