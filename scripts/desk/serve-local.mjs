#!/usr/bin/env node
// 观象 · 书桌 —— 本机内容包服务(调试版 App 的 Library.base = http://localhost:8765/desk/v1/,组包、读法包、白话、插画都从这里取)。
//   node scripts/desk/serve-local.mjs [--port 8765]      根目录 public/(与线上 /desk/v1/ 同一层级)
// 代替原来的 `cd public && python3 -m http.server 8765`:
//   · 同时听 127.0.0.1 与 ::1——模拟器解析 localhost 先走 IPv6,python 那条只绑 IPv4,每个请求都先在 ::1 上失败一次再退回;
//   · 不是 200 的请求逐条打出来(哪个包 404 一眼看得到,不用猜);
//   · manifest.json 不让缓存(清单换了 App 马上取到新的),包文件按内容哈希命名,照常缓存。
// 只在本机回环口上听,不对外;不碰线上。2026-12-11 书桌观数组第 2 批。
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PUB = path.join(ROOT, 'public')
const port = Number(process.argv[process.argv.indexOf('--port') + 1]) || Number(process.env.PORT) || 8765
const TYPES = { '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.zip': 'application/zip', '.deskbook': 'application/vnd.deskbook+zip', '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8' }

function handle(req, res) {
  const t0 = Date.now()
  let rel
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { rel = '/' }
  const file = path.join(PUB, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''))
  const done = (code, extra = '') => { if (code !== 200 && code !== 304) console.log(`${new Date().toISOString().slice(11, 19)} ${code} ${req.method} ${rel}${extra}`); else if (process.env.VERBOSE) console.log(`${code} ${rel} ${Date.now() - t0}ms`) }
  if (!file.startsWith(PUB)) { res.writeHead(403).end(); return done(403) }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return done(405) }
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found')
      // 清单不在多半是 build-desk-packs 正在跑或没过闸(它现在先写新包、过闸后才换清单,不该再出现)
      return done(404, rel.endsWith('manifest.json') ? '  ← 清单不在:看 public/desk/v1/ 与 build-desk-packs 的输出' : '')
    }
    const etag = `"${st.size}-${st.mtimeMs}"`
    const headers = { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, etag,
      'cache-control': path.basename(file) === 'manifest.json' ? 'no-cache' : 'public, max-age=60' }
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers).end(); return done(304) }
    res.writeHead(200, headers)
    if (req.method === 'HEAD') { res.end(); return done(200) }
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res)
    done(200)
  })
}

let up = 0
for (const host of ['127.0.0.1', '::1']) {
  const s = http.createServer(handle)
  s.on('error', (e) => { console.error(`✗ ${host}:${port} ${e.code === 'EADDRINUSE' ? '已被占用(先停掉原来的 python http.server)' : e.message}`); if (++up === 2) process.exit(1) })
  s.listen(port, host, () => console.log(`✓ http://${host.includes(':') ? `[${host}]` : host}:${port}/desk/v1/manifest.json  ← ${path.relative(ROOT, PUB)}/`))
}
