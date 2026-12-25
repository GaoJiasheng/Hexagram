import SingleBookHome from '../../reader/SingleBookHome.jsx'
import texts from '../../../data/shi/texts.json'

// 史部首页(2026-12-25)。这一组目前只有《史记》选本,首页直接展开目录。
export default function ShiHomePage() {
  return (
    <SingleBookHome
      corpus="shi"
      slug="shiji"
      texts={texts}
      title="史部研读"
      subtitle="《史记》二十四篇——原文、白话译注与每篇延伸。所选为本站所定，不是古人的选本。"
      basePath="/shi"
      brand="观史"
    />
  )
}
