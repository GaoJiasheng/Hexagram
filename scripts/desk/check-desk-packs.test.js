// 清单里的 study 条目的闸(checkStudyEntry):文件在、字节数对、哈希对、内容过读法包的闸。
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { checkStudyEntry } from './check-desk-packs.mjs'

const CORE = { id: 'fake', chapters: [{ no: 1, segs: [{ o: '学而时习之' }] }] }
function setup(pack) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-study-'))
  fs.writeFileSync(path.join(dir, 'fake.aaaaaaaaaa.json'), JSON.stringify(CORE))
  const json = JSON.stringify(pack)
  const file = `fake.study.${crypto.createHash('sha1').update(json).digest('hex').slice(0, 10)}.json`
  fs.writeFileSync(path.join(dir, file), json)
  return { dir, b: { id: 'fake', file: 'fake.aaaaaaaaaa.json', study: { file, bytes: Buffer.byteLength(json) } } }
}

describe('清单 study 条目', () => {
  it('齐全的过', () => {
    const { dir, b } = setup({ book: 'fake', v: 1 })
    expect(checkStudyEntry(b, dir)).toEqual([])
  })
  it('字节数 / 哈希 / 缺文件 / 内容不过闸都报', () => {
    const { dir, b } = setup({ book: 'fake', v: 1 })
    expect(checkStudyEntry({ ...b, study: { ...b.study, bytes: 1 } }, dir).join()).toMatch(/字节数/)
    fs.appendFileSync(path.join(dir, b.study.file), ' ')
    expect(checkStudyEntry({ ...b, study: { ...b.study, bytes: b.study.bytes + 1 } }, dir).join()).toMatch(/哈希/)
    expect(checkStudyEntry({ ...b, study: { file: 'fake.study.0000000000.json', bytes: 1 } }, dir).join()).toMatch(/缺读法包/)
    const bad = setup({ book: 'fake', v: 1, xrefs: [{ kind: 'echo', from: { ch: 9, seg: 0 }, to: { ch: 1 } }] })
    expect(checkStudyEntry(bad.b, bad.dir).join()).toMatch(/没有第 9 章/)
  })
})

// 清单 base 条目的闸(checkBaseEntry)与同组一致、读法包 base 键对照(checkManifest)
import { checkBaseEntry, checkManifest } from './check-desk-packs.mjs'
describe('清单 base 条目', () => {
  function mk(group = { group: 'g', v: 1, books: ['fake'], concepts: {} }) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-base-'))
    const json = JSON.stringify(group)
    const file = `g.base.${crypto.createHash('sha1').update(json).digest('hex').slice(0, 10)}.json`
    fs.writeFileSync(path.join(dir, file), json)
    return { dir, b: { id: 'fake', base: { group: 'g', file, bytes: Buffer.byteLength(json) } } }
  }
  it('齐全的过', () => { const { dir, b } = mk(); expect(checkBaseEntry(b, dir)).toEqual([]) })
  it('字节 / 哈希 / 缺文件 / 组名 / 不在 books 都报', () => {
    const { dir, b } = mk()
    expect(checkBaseEntry({ ...b, base: { ...b.base, bytes: 1 } }, dir).join()).toMatch(/字节数/)
    expect(checkBaseEntry({ ...b, base: { ...b.base, file: 'g.base.0000000000.json' } }, dir).join()).toMatch(/缺组包/)
    expect(checkBaseEntry({ ...b, base: { ...b.base, group: 'h' } }, dir).join()).toMatch(/形态不对/)
    expect(checkBaseEntry({ ...b, id: 'other' }, dir).join()).toMatch(/不在组包「g」的 books/)
    fs.appendFileSync(path.join(dir, b.base.file), ' ')
    expect(checkBaseEntry({ ...b, base: { ...b.base, bytes: b.base.bytes + 1 } }, dir).join()).toMatch(/哈希/)
  })
  it('清单级:同组各书须指向同一个文件;读法包的 base 键与清单对得上', () => {
    const { dir, b } = mk({ group: 'g', v: 1, books: ['fake', 'fake2'], concepts: {} })
    const core = (id) => { const f = `${id}.aaaaaaaaaa.json`; fs.writeFileSync(path.join(dir, f), JSON.stringify({ id, chapters: [{ no: 1, segs: [{ o: '学' }] }] })); return f }
    const study = (id, pk) => { const j = JSON.stringify(pk); const f = `${id}.study.${crypto.createHash('sha1').update(j).digest('hex').slice(0, 10)}.json`; fs.writeFileSync(path.join(dir, f), j); return { file: f, bytes: Buffer.byteLength(j) } }
    const entry = (id, pk, base) => ({ id, file: core(id), category: '命理', study: study(id, pk), base })
    const m = (books) => fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ v: 1, categories: ['命理'], books }))
    const run = () => checkManifest(dir, { strictList: false }).filter((x) => !/随 App 带的应是首发六本/.test(x))
    m([entry('fake', { book: 'fake', v: 1, base: 'g' }, b.base), entry('fake2', { book: 'fake2', v: 1, base: 'g' }, b.base)])
    expect(run()).toEqual([])
    m([entry('fake', { book: 'fake', v: 1, base: 'g' }, b.base), entry('fake2', { book: 'fake2', v: 1, base: 'g' }, { ...b.base, file: 'g.base.1111111111.json' })])
    expect(run().join('\n')).toMatch(/不同的组包文件/)
    m([entry('fake', { book: 'fake', v: 1 }, b.base)])
    expect(run().join('\n')).toMatch(/读法包里没有 base 键/)
  })
})
