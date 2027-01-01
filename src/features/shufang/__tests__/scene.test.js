import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SCENE_ALT, lineOfDay, sceneOf } from '../scene.js'

describe('书房页头', () => {
  it('按钟点换景,深色主题总用夜景', () => {
    expect([0, 4, 5, 8, 9, 15, 16, 18, 19, 23].map((h) => sceneOf(h, false))).toEqual(['ye', 'ye', 'chen', 'chen', 'zhou', 'zhou', 'mu', 'mu', 'ye', 'ye'])
    expect(sceneOf(12, true)).toBe('ye')
    for (const k of Object.keys(SCENE_ALT)) expect(fs.existsSync(`public/scene/shufang-${k}.webp`)).toBe(true)
  })
  it('案头一句只出自书单里的书,没有就不出', () => {
    const all = [{ q: '甲', corpus: 'ru', slug: 'lunyu' }, { q: '乙', corpus: 'dao', slug: 'daodejing' }]
    for (let d = 0; d < 5; d += 1) expect(lineOfDay(all, new Set(['ru:lunyu']), d).q).toBe('甲')
    expect(lineOfDay(all, new Set(['mo:mozi']), 3)).toBe(null)
  })
})
