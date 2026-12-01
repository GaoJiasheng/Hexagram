// 阅读页里开卡的抽屉状态(一处全局,BaseDrawerHost 挂在 App 里读它)。
// stack:抽屉里从一张卡点到另一张(前置 / 用到它的)就压一层,「‹」退回上一张。
import { useSyncExternalStore } from 'react'

let state = { stack: [], here: null }
const listeners = new Set()
const set = (s) => { state = s; listeners.forEach((f) => f()) }

/** item: { kind:'concept'|'allusion', g, id };here: 打开时所在的阅读位置 { corpus, slug, ch, seg }(可省) */
export function openBase(item, here = null) { set({ stack: [item], here }) }
export function pushBase(item) { set({ ...state, stack: [...state.stack, item] }) }
export function popBase() { set({ ...state, stack: state.stack.slice(0, -1) }) }
export function closeBase() { if (state.stack.length) set({ stack: [], here: null }) }

export function useBaseStore() {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, () => state, () => state)
}
