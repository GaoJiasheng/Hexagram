// 太极 → 两仪 → 四象 → 八卦(邵雍、朱熹《易学启蒙》的先天次序),由卦画推出,不手写对应关系。
// 卦画 binary 自下而上:初画定两仪,初二两画定四象,三画定卦。
//   阳:老阳(⚌)→ 乾兑,少阴(下阳上阴)→ 离震;阴:少阳(下阴上阳)→ 巽坎,老阴(⚏)→ 艮坤。
// 2027-01-01 读者来信指出旧图把老阴排在乾兑之上(两仪四象从阴排起、八卦从乾排起,两头对不上)。

export const LIANGYI = { 1: '阳', 0: '阴' }
export const SIXIANG = { 11: '老阳', 10: '少阴', '01': '少阳', '00': '老阴' }

// trigrams 须按先天次序(乾一至坤八)给;返回四层标签,第 d 层第 i 个节点的子节点是下一层的 2i、2i+1
export function baguaLevels(trigrams) {
  return [
    ['太极'],
    [0, 4].map((i) => LIANGYI[trigrams[i].binary[0]]),
    [0, 2, 4, 6].map((i) => SIXIANG[trigrams[i].binary.slice(0, 2)]),
    trigrams.map((t) => t.name),
  ]
}

// 圆图方位 → 角度(SVG 坐标,上南下北、左东右西)
export const DIRECTION_ANGLE = { 南: -90, 西南: -45, 西: 0, 西北: 45, 北: 90, 东北: 135, 东: 180, 东南: -135 }
