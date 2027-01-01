import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import PAINTINGS from './avatarPaintings.json'
import { AVATAR_SEED_RE } from './avatarArt.js'
import { BATCH, deal, shuffle } from './avatarDeck.js'

describe('可选头像', () => {
  it('每张都有图、键过得了后端的格式、不重名', () => {
    expect(new Set(PAINTINGS.map((p) => p.key)).size).toBe(PAINTINGS.length)
    for (const p of PAINTINGS) {
      expect(AVATAR_SEED_RE.test(`p:${p.key}`)).toBe(true)
      expect(fs.existsSync(`public/avatars/${p.key}.webp`)).toBe(true)
      expect(p.label).toBeTruthy()
    }
  })
  it('一副发完之前不重样,发完重洗仍是满的一批', () => {
    const all = shuffle(PAINTINGS.map((p) => p.key))
    let s = deal(all, 0)
    const seen = [...s.hand]
    while (s.at + BATCH <= s.deck.length) { s = deal(s.deck, s.at); seen.push(...s.hand) }
    expect(new Set(seen).size).toBe(seen.length)
    s = deal(s.deck, s.at)
    expect(new Set(s.hand).size).toBe(BATCH)
    expect(new Set(s.deck).size).toBe(all.length)
  })
})
