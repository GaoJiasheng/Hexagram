import { describe, expect, it } from 'vitest'
import { AVATAR_SEED_RE, artForSeed } from './avatarArt.js'
import { markForSeed, paintingForSeed } from './SchoolAvatar.jsx'

describe('avatarArt', () => {
  it('同一种子画出同一张图', () => {
    expect(artForSeed('g:abc123xyz')).toEqual(artForSeed('g:abc123xyz'))
  })
  it('三种种子都合乎服务端形态', () => {
    for (const ok of ['p:crane', 'g:abc123xyz', 'm:dao']) expect(AVATAR_SEED_RE.test(ok)).toBe(true)
  })
  it('p: 指到画好的头像,清单里没有的落回印记', () => {
    expect(paintingForSeed('p:crane').label).toBe('仙鹤')
    expect(paintingForSeed('p:nosuch')).toBe(null)
    expect(paintingForSeed('seed-1')).toBe(null)
  })
  it('拒收上传式 / 超长 / 怪字符种子', () => {
    for (const bad of ['', 'g:', 'g:ABC123', 'data:image/png;base64,xx', 'http://x', `g:${'a'.repeat(30)}`, 'm:Yi-jing', 'p:../x', 'p:Crane']) {
      expect(AVATAR_SEED_RE.test(bad)).toBe(false)
    }
  })
  it('一批图案彼此有差别', () => {
    const shapes = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(artForSeed(`g:seed${i}abc`))))
    expect(shapes.size).toBeGreaterThan(25)
  })
  it('m: 指定印记,老 UUID 种子照旧散列', () => {
    expect(markForSeed('m:dao').key).toBe('dao')
    expect(markForSeed('m:nosuch').key).toBe(markForSeed('m:nosuch').key)
    expect(markForSeed('seed-1')).toBe(markForSeed('seed-1'))
  })
})
