import ScriptureShelf from '../../reader/ScriptureShelf.jsx'
import texts from '../../../data/fo/texts.json'

// 释典首页。立意取「佛教与中国思想」,研习不宣化。名相索引、传灯图在页底「这一家的门道」。
export default function FoHomePage() {
  return (
    <ScriptureShelf
      corpus="fo"
      texts={texts}
      title="释典研读"
      subtitle="心经、金刚经、坛经、维摩诘经、百喻经等十一部——原文、白话译注、每章延伸俱全。研习不宣化。"
      basePath="/fo"
      brand="观空"
    />
  )
}
