// 用法: node tosimp.mjs <繁体录文> —— 去掉 # 注行与 [?…] 疑注,转简体打印
import { readFileSync } from 'node:fs'
import { t2s } from '../../../../lib/wikisource.mjs'
const s = readFileSync(process.argv[2], 'utf8').split('\n').filter(l => !l.startsWith('#')).join('\n').replace(/\[\?[^\]]*\]/g, '')
process.stdout.write(t2s(s))
