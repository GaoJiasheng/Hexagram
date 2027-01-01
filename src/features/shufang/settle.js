// 「读过」的落盘:够条件的章记进 chapterMarks。阅读时长只留最近四百天,记下来的「读过」不会跟着老日子一起丢。
// 手动标过的(包括手动划掉的)不动。每结一笔阅读时间跑一次,打开「我的书房」与目录页时也跑一次(认回老记录与书桌那边的)。
import sizes from '../../data/chapterSizes.json'
import { getChapterMarks, getFinished, getReadDays, saveChapterMarks } from '../yijing/storage.js'
import { collect, sectionStates, settleable } from './progress.js'

/** 算进度要的全部东西。够条件的章顺手落盘;页面在渲染时就会来取,所以写盘放到这一拍之后 */
export function progressContext() {
  const recs = collect(getReadDays())
  const marks = getChapterMarks()
  const fresh = settleable(sizes, recs, marks)
  for (const [k, done, at] of fresh) marks[k] = { done, at }
  if (fresh.length) queueMicrotask(() => saveChapterMarks(fresh))
  return { sizes, recs, marks, finished: getFinished() }
}
export const settle = () => { progressContext() }

/** 目录页用:这本书读过的章号(字符串)集合 */
export function readSet(corpus, slug) {
  return new Set(sectionStates(corpus, slug, progressContext()).flatMap((v, i) => (v === 1 ? [String(i + 1)] : [])))
}
