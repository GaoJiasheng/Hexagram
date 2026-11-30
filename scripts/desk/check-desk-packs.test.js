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
